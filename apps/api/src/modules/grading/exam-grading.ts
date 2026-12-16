import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { id, now } from "../../core/learning/learning.shared.js";
import type {
  ExamAttempt,
  ExamAttemptReview,
} from "../../shared/types/learning.types.js";
import type { LearningServiceContext } from "../../core/learning/learning.context.js";

/** Trả đầy đủ đề, bài làm và điểm từng câu sau khi xác minh phạm vi giảng viên. */
export async function getAttemptReview(
  serviceContext: LearningServiceContext,
  attemptId: string,
  actorId: string,
): Promise<ExamAttemptReview> {
  const prisma = serviceContext.database();
  if (prisma) {
    const row = await prisma.examAttempt.findFirst({
      where: {
        id: attemptId,
        exam: { class: { instructors: { some: { instructorId: actorId } } } },
      },
      include: {
        learner: { select: { displayName: true, email: true } },
        answers: true,
        exam: {
          include: {
            questions: {
              include: { question: true },
              orderBy: { position: "asc" },
            },
          },
        },
      },
    });
    if (!row)
      throw new NotFoundException("Không tìm thấy bài làm được phép xem.");
    return {
      attempt: serviceContext.mapAttempt(row),
      exam: {
        id: row.exam.id,
        classId: row.exam.classId,
        title: row.exam.title,
        totalScore: Number(row.exam.totalScore),
      },
      learner: {
        id: row.learnerId,
        name: row.learner.displayName,
        email: row.learner.email,
      },
      questions: row.exam.questions.map((examQuestion) => {
        const answer = row.answers.find(
          (item) => item.questionId === examQuestion.questionId,
        );
        const question = serviceContext.mapQuestion(examQuestion.question);
        return {
          questionId: examQuestion.questionId,
          type: question.type,
          content: question.content,
          imageUrl: question.imageUrl,
          submittedAnswers: serviceContext.toStringArray(
            answer?.answerData ?? [],
          ),
          awardedScore: Number(answer?.score ?? 0),
          maxScore: Number(examQuestion.score),
          requiresManualGrade: ["SHORT_ANSWER", "ESSAY"].includes(
            question.type,
          ),
        };
      }),
    };
  }
  const attempt = serviceContext.findAttempt(attemptId);
  const exam = serviceContext.findExam(attempt.examId);
  if (!serviceContext.findClass(exam.classId).instructorIds.includes(actorId))
    throw new NotFoundException("Không tìm thấy bài làm được phép xem.");
  return {
    attempt: { ...attempt, answers: structuredClone(attempt.answers) },
    exam: {
      id: exam.id,
      classId: exam.classId,
      title: exam.title,
      totalScore: exam.totalScore,
    },
    learner: { id: attempt.learnerId },
    questions: exam.questionIds.map((questionId) => {
      const question = serviceContext.questions.find(
        (item) => item.id === questionId,
      )!;
      return {
        questionId,
        type: question.type,
        content: question.content,
        imageUrl: question.imageUrl,
        submittedAnswers: [...(attempt.answers[questionId] ?? [])],
        awardedScore: 0,
        maxScore: serviceContext.examQuestionScore(exam, questionId),
        requiresManualGrade: ["SHORT_ANSWER", "ESSAY"].includes(question.type),
      };
    }),
  };
}

/** Từ chối điểm tổng không phải số hữu hạn hoặc âm trước khi chạm vào dữ liệu. */
function assertGradeValue(score: number): void {
  if (!Number.isFinite(score) || score < 0)
    throw new BadRequestException("Điểm không được âm hoặc vượt tổng điểm của đề.");
}

/** Từ chối điểm từng câu không phải số hữu hạn hoặc âm. */
function assertQuestionGradeValue(score: number): void {
  if (!Number.isFinite(score) || score < 0)
    throw new BadRequestException("Điểm từng câu phải nằm trong thang điểm của câu hỏi.");
}

/** Làm tròn điểm về tối đa 2 chữ số thập phân để tránh sai số dấu phẩy động khi cộng và so sánh. */
function roundScore(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Ghi điểm thủ công/hiệu chỉnh, bắt buộc lý do khi đổi điểm và cập nhật điểm hiện hành. */
export async function gradeAttempt(
  serviceContext: LearningServiceContext,
  attemptId: string,
  score: number,
  feedback: string,
  correctionReason: string | undefined,
  graderId: string,
  questionScores?: Array<{ questionId: string; score: number }>,
): Promise<ExamAttempt> {
  assertGradeValue(score);
  for (const item of questionScores ?? []) assertQuestionGradeValue(item.score);
  const prisma = serviceContext.database();
  if (prisma) {
    return prisma.$transaction(async (transaction) => {
      // Khóa dòng bài làm trước khi đọc để ngăn hai giảng viên chấm đồng thời ghi đè điểm của nhau.
      await transaction.$queryRaw`SELECT id FROM exam_attempts WHERE id = ${attemptId} FOR UPDATE`;
      const attempt = await transaction.examAttempt.findFirst({
        where: {
          id: attemptId,
          exam: {
            class: { instructors: { some: { instructorId: graderId } } },
          },
        },
        include: {
          answers: true,
          exam: {
            include: {
              class: true,
              questions: { include: { question: true } },
            },
          },
        },
      });
      if (!attempt)
        throw new NotFoundException(
          "Không tìm thấy lượt làm bài được phép chấm.",
        );
      if (attempt.exam.class.status === "CLOSED")
        throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
      if (attempt.status === "IN_PROGRESS")
        throw new BadRequestException("Chỉ chấm được lượt làm bài đã nộp.");
      let nextScore = roundScore(score);
      if (questionScores) {
        const manualQuestions = attempt.exam.questions.filter((item) =>
          ["SHORT_ANSWER", "ESSAY"].includes(item.question.type),
        );
        if (
          questionScores.length !== manualQuestions.length ||
          new Set(questionScores.map((item) => item.questionId)).size !==
            manualQuestions.length
        )
          throw new BadRequestException(
            "Cần nhập đúng một điểm cho từng câu tự luận hoặc trả lời ngắn.",
          );
        for (const item of questionScores) {
          const question = manualQuestions.find(
            (candidate) => candidate.questionId === item.questionId,
          );
          if (!question || roundScore(item.score) > roundScore(Number(question.score)))
            throw new BadRequestException(
              "Điểm từng câu phải nằm trong thang điểm của câu hỏi.",
            );
        }
        const objectiveQuestionIds = new Set(
          attempt.exam.questions
            .filter(
              (item) => !["SHORT_ANSWER", "ESSAY"].includes(item.question.type),
            )
            .map((item) => item.questionId),
        );
        const objectiveScore = attempt.answers
          .filter((item) => objectiveQuestionIds.has(item.questionId))
          .reduce((total, item) => total + Number(item.score ?? 0), 0);
        nextScore = roundScore(
          objectiveScore +
            questionScores.reduce((total, item) => total + roundScore(item.score), 0),
        );
      }
      if (nextScore > roundScore(Number(attempt.exam.totalScore)))
        throw new BadRequestException("Điểm không được vượt tổng điểm của đề.");
      const isFirstPublishedGrade =
        attempt.status === "SUBMITTED" && attempt.gradePublishedAt === null;
      const reason = isFirstPublishedGrade
        ? "Chấm lần đầu"
        : (correctionReason?.trim() || "Cập nhật điểm");
      if (questionScores?.length) {
        // Gộp điểm trên cùng transaction; khi xung đột chỉ đổi điểm, giữ nguyên bài làm.
        const questionIds = questionScores.map((item) => item.questionId);
        const scores = questionScores.map((item) => roundScore(item.score));
        await transaction.$executeRaw`
          INSERT INTO attempt_answers (attempt_id, question_id, answer_data, score, updated_at)
          SELECT ${attemptId}, graded.question_id, '[]'::jsonb, graded.score, CURRENT_TIMESTAMP
          FROM unnest(${questionIds}::text[], ${scores}::numeric[]) AS graded(question_id, score)
          ON CONFLICT (attempt_id, question_id)
          DO UPDATE SET score = EXCLUDED.score, updated_at = EXCLUDED.updated_at
        `;
      }
      const updatedAttempt = await transaction.examAttempt.update({
        where: { id: attemptId },
        data: {
          score: nextScore,
          feedback: feedback.trim(),
          status: "GRADED",
          gradePublishedAt: new Date(),
        },
        include: { answers: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId: graderId,
          action: isFirstPublishedGrade ? "EXAM_ATTEMPT_GRADED" : "EXAM_GRADE_CORRECTED",
          entityType: "exam_attempt",
          entityId: attemptId,
          context: {
            examId: attempt.examId,
            learnerId: attempt.learnerId,
            previousScore: attempt.score !== null ? Number(attempt.score) : null,
            score: nextScore,
            reason,
          },
        },
      });
      await transaction.notification.upsert({
        where: { dedupKey: `exam-grade:${attemptId}` },
        update: {
          type: isFirstPublishedGrade ? "EXAM_GRADED" : "EXAM_GRADE_CORRECTED",
          title: isFirstPublishedGrade
            ? `Đã có điểm bài kiểm tra: ${attempt.exam.title}`
            : `Điểm bài kiểm tra ${attempt.exam.title} đã được cập nhật`,
          readAt: null,
          createdAt: new Date(),
        },
        create: {
          id: id("notification"),
          recipientId: attempt.learnerId,
          type: isFirstPublishedGrade ? "EXAM_GRADED" : "EXAM_GRADE_CORRECTED",
          title: isFirstPublishedGrade
            ? `Đã có điểm bài kiểm tra: ${attempt.exam.title}`
            : `Điểm bài kiểm tra ${attempt.exam.title} đã được cập nhật`,
          entityType: "EXAM_ATTEMPT",
          entityId: attemptId,
          dedupKey: `exam-grade:${attemptId}`,
        },
      });
      return serviceContext.mapAttempt(updatedAttempt);
    });
  }
  const item = serviceContext.findAttempt(attemptId);
  const exam = serviceContext.findExam(item.examId);
  const classItem = serviceContext.findClass(exam.classId);
  if (!classItem.instructorIds.includes(graderId))
    throw new NotFoundException("Không tìm thấy lượt làm bài được phép chấm.");
  if (classItem.status === "CLOSED")
    throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
  if (item.status === "IN_PROGRESS")
    throw new BadRequestException("Chỉ chấm được lượt làm bài đã nộp.");
  let nextScore = roundScore(score);
  if (questionScores) {
    const manualQuestions = exam.questionIds
      .map(
        (questionId) =>
          serviceContext.questions.find(
            (question) => question.id === questionId,
          )!,
      )
      .filter((question) => ["SHORT_ANSWER", "ESSAY"].includes(question.type));
    if (
      questionScores.length !== manualQuestions.length ||
      new Set(questionScores.map((entry) => entry.questionId)).size !==
        manualQuestions.length
    )
      throw new BadRequestException(
        "Cần nhập đúng một điểm cho từng câu tự luận hoặc trả lời ngắn.",
      );
    for (const entry of questionScores)
      if (
        !manualQuestions.some((question) => question.id === entry.questionId) ||
        roundScore(entry.score) > roundScore(serviceContext.examQuestionScore(exam, entry.questionId))
      )
        throw new BadRequestException(
          "Điểm từng câu phải nằm trong thang điểm của câu hỏi.",
        );
    const objectiveScore = exam.questionIds
      .filter(
        (questionId) =>
          !manualQuestions.some((question) => question.id === questionId) &&
          serviceContext.isMemoryAnswerCorrect(
            questionId,
            item.answers[questionId] ?? [],
          ),
      )
      .reduce(
        (total, questionId) =>
          total + serviceContext.examQuestionScore(exam, questionId),
        0,
      );
    nextScore = roundScore(
      objectiveScore +
        questionScores.reduce((total, entry) => total + roundScore(entry.score), 0),
    );
  }
  if (nextScore > roundScore(exam.totalScore))
    throw new BadRequestException("Điểm không được vượt tổng điểm của đề.");
  const isFirstPublishedGrade =
    item.status === "SUBMITTED" && !item.gradePublishedAt;
  item.score = nextScore;
  item.feedback = feedback.trim();
  item.status = "GRADED";
  item.gradePublishedAt = now();
  serviceContext.notifications.unshift({
    id: id("notification"),
    recipientId: item.learnerId,
    type: isFirstPublishedGrade ? "EXAM_GRADED" : "EXAM_GRADE_CORRECTED",
    title: isFirstPublishedGrade
      ? `Đã có điểm bài kiểm tra: ${exam.title}`
      : `Điểm bài kiểm tra ${exam.title} đã được cập nhật`,
    entityType: "EXAM_ATTEMPT",
    entityId: attemptId,
    createdAt: now(),
  });
  return { ...item, answers: { ...item.answers } };
}

/** Liệt kê lượt thi trong phạm vi lớp giảng viên phụ trách. */
export async function listAttempts(
  serviceContext: LearningServiceContext,
  examId: string | undefined,
  actorId: string,
): Promise<ExamAttempt[]> {
  const prisma = serviceContext.database();
  if (prisma) {
    const rows = await prisma.examAttempt.findMany({
      where: {
        examId: examId || undefined,
        exam: { class: { instructors: { some: { instructorId: actorId } } } },
      },
      include: { answers: true },
      orderBy: { startedAt: "desc" },
    });
    return rows.map((row) => serviceContext.mapAttempt(row));
  }
  return serviceContext.attempts
    .filter(
      (item) =>
        (!examId || item.examId === examId) &&
        serviceContext
          .findClass(serviceContext.findExam(item.examId).classId)
          .instructorIds.includes(actorId),
    )
    .map((item) => ({ ...item, answers: { ...item.answers } }));
}

