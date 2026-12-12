"use client";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api-client";
import type { ExamAttemptTutorState, ExamTutorAskResult } from "@/lib/learning-types";
import { QuestionAiTutorPanel } from "@/roles/learner/class/question-ai-tutor-panel";
import { AccessDenied } from "@/shared/auth/access-denied";
import { PageHeader } from "@/shared/ui/page-header";
import { RequestError } from "@/shared/ui/request-error";
import { QuestionImage } from "@/features/questions/question-image";
import { SectionState } from "@/shared/ui/section-state";
import {
  Button,
  Field,
  inputClass,
  Modal,
  Pagination,
  RichText,
  StatusBadge,
  Tabs,
} from "@/shared/ui/ui";
import { activeLocale } from "@/i18n/runtime";
import {
  Bot,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  Pencil,
  Play,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react";
import { ExamEditorDialog } from "./exam-editor-dialog";
import { ExamPreviewDialog } from "./exam-preview-dialog";
import { useExamsModel } from "./use-exams-model";

/** Lắp ghép màn hình đề thi từ trạng thái, hành động và các thành phần nghiệp vụ. */
export default function ExamsScreen() {
  const model = useExamsModel();
  const {
    allowed,
    instructor,
    learner,
    canReview,
    visibleItems,
    pagination,
    classes,
    attemptQuestions,
    attempt,
    activeExam,
    answerDrafts,
    setAnswerDrafts,
    results,
    learnerView,
    setLearnerView,
    setSelectedResult,
    regradeOpen,
    setRegradeOpen,
    regradeReason,
    setRegradeReason,
    remainingSeconds,
    autosaveStatus,
    loading,
    saving,
    openEdit,
    preview,
    toggleExamVisibility,
    deleteExam,
    start,
    answer,
    saveTextAnswer,
    submit,
    requestRegrade,
  } = model;

  const [tutorState, setTutorState] = useState<ExamAttemptTutorState | null>(null);
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const [openTutorQuestions, setOpenTutorQuestions] = useState<Record<string, boolean>>({});
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const activeAttemptId = attempt?.status === "IN_PROGRESS" ? attempt.id : null;
  const tutorEnabled = Boolean(activeExam?.aiTutorEnabled && activeAttemptId);
  const answeredQuestionCount = attemptQuestions.filter(
    (question) =>
      (attempt?.answers[question.id]?.length ?? 0) > 0 ||
      Boolean(answerDrafts[question.id]?.trim()),
  ).length;

  useEffect(() => {
    if (!activeAttemptId) setConfirmSubmitOpen(false);
  }, [activeAttemptId]);

  /** Tải lịch sử hỏi đáp và hạn mức gia sư AI cho lượt thi đang mở trên trang đề thi. */
  const loadAttemptTutor = useCallback(async (targetAttemptId: string) => {
    setTutorLoading(true);
    setTutorError(null);
    try {
      const data = await apiRequest<ExamAttemptTutorState>(
        `/learner/exam-attempts/${encodeURIComponent(targetAttemptId)}/ai-tutor`,
      );
      setTutorState(data);
    } catch (error) {
      setTutorError(
        error instanceof Error ? error.message : "Không tải được khung hỏi đáp gia sư AI.",
      );
    } finally {
      setTutorLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!tutorEnabled || !activeAttemptId) {
      setTutorState(null);
      setTutorError(null);
      setOpenTutorQuestions({});
      return;
    }
    void loadAttemptTutor(activeAttemptId);
  }, [activeAttemptId, loadAttemptTutor, tutorEnabled]);

  /** Đồng bộ lượt hỏi đáp mới nhất và hạn mức còn lại vào trạng thái gia sư AI của bài làm. */
  const handleTutorTurnCompleted = useCallback((result: ExamTutorAskResult) => {
    setTutorState((prev) => {
      const existingThread = prev?.threads[result.turn.questionId] ?? [];
      const alreadyPresent = existingThread.some((item) => item.id === result.turn.id);
      return {
        enabled: true,
        presets: prev?.presets ?? [],
        quota: result.quota,
        threads: {
          ...(prev?.threads ?? {}),
          [result.turn.questionId]: alreadyPresent
            ? existingThread
            : [...existingThread, result.turn],
        },
      };
    });
  }, []);

  if (!allowed) return <AccessDenied />;
  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Đề thi & kết quả"
        description={
          learner
            ? "Làm các đề đã được công bố và theo dõi kết quả học tập của bạn."
            : "Tạo, xem, chỉnh sửa và theo dõi kết quả đánh giá của lớp."
        }
        actions={undefined}
      />
      <RequestError message={model.loadError} retry={() => void model.reload()} />
      {attempt ? (
        <section className="mb-6 rounded-xl border border-sky-200 bg-sky-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-sky-700">
                Lượt làm bài đang mở
              </p>
              <p className="mt-1 font-bold">Mã lượt: {attempt.id}</p>
              <p className="mt-1 text-sm text-slate-600">
                Trạng thái: {attempt.status}
                {attempt.score !== undefined ? ` · Điểm ${attempt.score}` : ""}
              </p>
              {attempt.status === "IN_PROGRESS" ? (
                <p className="mt-2 text-sm font-extrabold text-rose-700">
                  <Clock3 className="mr-1 inline" size={15} />
                  Còn{" "}
                  {Math.floor(remainingSeconds / 60)
                    .toString()
                    .padStart(2, "0")}
                  :{(remainingSeconds % 60).toString().padStart(2, "0")} ·
                  Autosave{" "}
                  {autosaveStatus === "SAVING"
                    ? "đang lưu"
                    : autosaveStatus === "SAVED"
                      ? attempt.lastSavedAt || attempt.serverTime
                        ? `đã lưu lúc ${new Date(attempt.lastSavedAt ?? attempt.serverTime!).toLocaleTimeString(activeLocale())}`
                        : "đã lưu"
                      : autosaveStatus === "ERROR"
                        ? "lỗi — câu trả lời vẫn hiển thị để thử lại"
                        : "sẵn sàng"}
                </p>
              ) : null}
              {attempt.submissionReceipt ? (
                <p className="mt-2 text-xs font-bold text-emerald-700">
                  Biên nhận nộp bài: {attempt.submissionReceipt}
                  {attempt.submittedAt || attempt.serverTime
                    ? ` · ${new Date(attempt.submittedAt ?? attempt.serverTime!).toLocaleString(activeLocale())}`
                    : ""}
                </p>
              ) : null}
            </div>
            {attempt.status === "IN_PROGRESS" ? (
              <Button onClick={() => setConfirmSubmitOpen(true)}>
                <Send size={16} />
                Nộp bài
              </Button>
            ) : (
              <CheckCircle2 className="text-emerald-600" size={28} />
            )}
          </div>
          {attempt.status === "IN_PROGRESS" ? (
            <div className="mt-5 space-y-4 border-t border-sky-200 pt-5">
              {attemptQuestions.map((question, index) => (
                <fieldset
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs"
                  key={question.id}
                >
                  <legend className="px-1 text-sm font-extrabold">
                    Câu {index + 1}
                  </legend>
                  <RichText className="mt-2 font-semibold">
                    {question.content}
                  </RichText>
                  <QuestionImage
                    className="mt-4"
                    imageUrl={question.imageUrl}
                  />
                  {question.options.length ? (
                    <div className="mt-4 grid gap-2">
                      {question.options.map((option) => {
                        const checked =
                          attempt.answers[question.id]?.includes(option) ??
                          false;
                        return (
                          <label
                            className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm hover:border-sky-400"
                            key={option}
                          >
                            <input
                              checked={checked}
                              className="mt-1 size-4 shrink-0"
                              name={question.id}
                              onChange={() =>
                                void answer(
                                  question.id,
                                  question.type === "MULTIPLE_CHOICE"
                                    ? checked
                                      ? (
                                          attempt.answers[question.id] ?? []
                                        ).filter(
                                          (answerValue) =>
                                            answerValue !== option,
                                        )
                                      : [
                                          ...(attempt.answers[question.id] ??
                                            []),
                                          option,
                                        ]
                                    : [option],
                                )
                              }
                              type={
                                question.type === "MULTIPLE_CHOICE"
                                  ? "checkbox"
                                  : "radio"
                              }
                            />
                            <RichText className="min-w-0">{option}</RichText>
                          </label>
                        );
                      })}
                    </div>
                  ) : question.type === "SHORT_ANSWER" ? (
                    <input
                      aria-label={`Câu trả lời câu ${index + 1}`}
                      className={`${inputClass} mt-4`}
                      onBlur={() => saveTextAnswer(question.id)}
                      onChange={(event) =>
                        setAnswerDrafts({
                          ...answerDrafts,
                          [question.id]: event.target.value,
                        })
                      }
                      placeholder="Nhập câu trả lời ngắn…"
                      value={answerDrafts[question.id] ?? ""}
                    />
                  ) : (
                    <textarea
                      aria-label={`Bài làm câu ${index + 1}`}
                      className={`${inputClass} mt-4`}
                      onBlur={() => saveTextAnswer(question.id)}
                      onChange={(event) =>
                        setAnswerDrafts({
                          ...answerDrafts,
                          [question.id]: event.target.value,
                        })
                      }
                      placeholder="Nhập bài làm tự luận…"
                      rows={6}
                      value={answerDrafts[question.id] ?? ""}
                    />
                  )}
                  {tutorEnabled ? (
                    <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenTutorQuestions((prev) => ({
                            ...prev,
                            [question.id]: !prev[question.id],
                          }))
                        }
                        className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-3 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-500/20 transition-colors cursor-pointer"
                      >
                        <Bot className="size-3.5" />
                        <span>
                          {openTutorQuestions[question.id]
                            ? `Thu gọn gia sư AI câu ${index + 1}`
                            : `Hỏi gia sư AI dẫn dắt câu ${index + 1}`}
                        </span>
                        {(tutorState?.quota.questionUsedById[question.id] ?? 0) > 0 ? (
                          <span className="rounded-md bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[10px] font-extrabold text-indigo-600 dark:text-indigo-300">
                            Đã hỏi {tutorState?.quota.questionUsedById[question.id]}/{tutorState?.quota.maxPerQuestion ?? 3}
                          </span>
                        ) : null}
                      </button>
                      {openTutorQuestions[question.id] ? (
                        <div className="mt-3">
                          <QuestionAiTutorPanel
                            attemptId={activeAttemptId}
                            questionId={question.id}
                            questionNumber={index + 1}
                            enabled
                            draftAnswer={
                              (attempt.answers[question.id] ?? []).join(", ") ||
                              (answerDrafts[question.id] ?? "")
                            }
                            tutorState={tutorState}
                            loadingState={tutorLoading}
                            loadStateError={tutorError}
                            onRetryLoadState={
                              activeAttemptId
                                ? () => void loadAttemptTutor(activeAttemptId)
                                : undefined
                            }
                            onTurnCompleted={handleTutorTurnCompleted}
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </fieldset>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
      {learner ? (
        <Tabs
          className="mt-3.5 mb-3"
          items={[
            { value: "exams", label: "Đề thi", count: visibleItems.length },
            { value: "results", label: "Kết quả", count: results.length },
          ]}
          label="Chọn đề thi hoặc kết quả"
          onChange={setLearnerView}
          value={learnerView}
        />
      ) : null}
      {!learner || learnerView === "exams" ? (
        <>
          <SectionState
            loading={loading}
            empty={visibleItems.length === 0}
            emptyTitle={
              learner
                ? "Chưa có đề được công bố"
                : "Chưa có đề thi trong phạm vi này"
            }
            emptyDescription={
              learner
                ? "Đề thi sẽ xuất hiện khi giảng viên công bố cho lớp của bạn."
                : instructor
                  ? "Đề thi sẽ xuất hiện ngay sau khi tạo để xem hoặc chỉnh sửa."
                  : "Đề thi của các lớp sẽ xuất hiện tại đây để theo dõi."
            }
          >
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-slate-50/80 dark:bg-slate-800/50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5">Đề thi</th>
                      <th className="px-3.5 py-2.5">Lớp học</th>
                      <th className="px-3 py-2.5 text-center">Số câu</th>
                      <th className="px-3 py-2.5 text-center">Thời lượng</th>
                      <th className="px-3 py-2.5 text-center">{learner ? "Lượt còn lại" : "Thang điểm"}</th>
                      <th className="px-3.5 py-2.5">Thời gian mở</th>
                      <th className="px-3.5 py-2.5 text-center">Trạng thái</th>
                      <th className="w-[150px] px-3 py-2.5 text-center">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {pagination.pageItems.map((item) => {
                      const classItem = classes.find((c) => c.id === item.classId);
                      return (
                        <tr
                          key={item.id}
                          id={`exam-${item.id}`}
                          className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-4 py-2.5">
                            <strong className="font-semibold text-slate-900 dark:text-slate-100 truncate block max-w-xs" title={item.title}>
                              {item.title}
                            </strong>
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <span className="inline-flex items-center rounded-md bg-sky-50 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800/60 px-2 py-0.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                              {classItem?.code ?? item.classId}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center text-xs whitespace-nowrap tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                            {item.questionCount ?? item.questionIds.length}
                          </td>
                          <td className="px-3 py-2.5 text-center text-xs whitespace-nowrap tabular-nums text-slate-700 dark:text-slate-300">
                            {item.durationMinutes} phút
                          </td>
                          <td className="px-3 py-2.5 text-center text-xs whitespace-nowrap tabular-nums font-bold text-sky-600 dark:text-sky-400">
                            {learner ? (item.remainingAttempts ?? 0) : item.totalScore}
                          </td>
                          <td className="px-3.5 py-2.5 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            <p>{new Date(item.openAt).toLocaleDateString(activeLocale())} {new Date(item.openAt).toLocaleTimeString(activeLocale(), { hour: "2-digit", minute: "2-digit" })}</p>
                            <p className="text-[10px] text-slate-400">đến {new Date(item.closeAt).toLocaleDateString(activeLocale())} {new Date(item.closeAt).toLocaleTimeString(activeLocale(), { hour: "2-digit", minute: "2-digit" })}</p>
                          </td>
                          <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                            <StatusBadge status={learner ? (item.availabilityStatus ?? item.status) : item.hidden ? "HIDDEN" : item.status} />
                          </td>
                          <td className="w-[185px] px-3 py-2.5 align-middle">
                            <div className="flex flex-wrap items-center justify-center gap-1">
                              {instructor || canReview ? (
                                <Button disabled={!instructor && item.hidden} aria-label="Xem đề" title="Xem đề" onClick={() => void preview(item)} variant="ghost" className="h-8 px-2 text-xs">
                                  <Eye size={14} />
                                </Button>
                              ) : null}
                              {instructor ? (
                                <>
                                  <Button aria-label="Sửa đề" title="Sửa đề" onClick={() => openEdit(item)} variant="ghost" className="h-8 px-2 text-xs">
                                    <Pencil size={14} />
                                  </Button>
                                  <Button
                                    aria-label={item.hidden ? "Hiện đề" : "Ẩn đề"}
                                    title={item.hidden ? "Hiện đề" : "Ẩn đề"}
                                    onClick={() => void toggleExamVisibility(item)}
                                    variant="ghost"
                                    className="h-8 px-2 text-xs"
                                  >
                                    {item.hidden ? <Eye size={14} /> : <EyeOff size={14} />}
                                  </Button>
                                  <Button
                                    aria-label="Xóa đề"
                                    title="Xóa đề"
                                    onClick={() => void deleteExam(item)}
                                    variant="ghost"
                                    className="h-8 px-2 text-xs text-rose-600 hover:text-rose-700"
                                  >
                                    <Trash2 size={14} />
                                  </Button>
                                </>
                              ) : null}
                              {learner && ["AVAILABLE", "IN_PROGRESS"].includes(item.availabilityStatus ?? "") ? (
                                <Button aria-label={item.availabilityStatus === "IN_PROGRESS" ? "Tiếp tục làm bài" : "Bắt đầu làm bài"} title={item.availabilityStatus === "IN_PROGRESS" ? "Tiếp tục làm bài" : "Bắt đầu làm bài"} onClick={() => void start(item)} className="h-8 px-2 text-xs font-semibold">
                                  <Play size={13} />
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </SectionState>
          <Pagination
            itemLabel="đề thi"
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            page={pagination.page}
            pageSize={pagination.pageSize}
            totalItems={pagination.totalItems}
          />
        </>
      ) : null}
      {learner && learnerView === "results" ? (
        <section className="mt-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Kết quả đã công bố ({results.length})
            </h2>
          </div>
          {results.length ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-slate-50/80 dark:bg-slate-800/50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5">Đề thi</th>
                      <th className="px-3.5 py-2.5 text-center">Điểm số</th>
                      <th className="px-4 py-2.5">Điểm từng câu</th>
                      <th className="px-3.5 py-2.5 text-center">Trạng thái</th>
                      <th className="px-4 py-2.5 text-center">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {results.map((result) => (
                      <tr
                        key={result.attempt.id}
                        id={`exam-${result.attempt.id}`}
                        className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-4 py-2.5">
                          <strong className="font-semibold text-slate-900 dark:text-slate-100 block truncate max-w-xs" title={result.exam.title}>
                            {result.exam.title}
                          </strong>
                          <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 line-clamp-1">
                            {result.attempt.feedback ?? "Chưa có nhận xét bổ sung."}
                          </p>
                        </td>
                        <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                          <span className="text-sm font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                            {result.attempt.score ?? 0}
                          </span>
                          <span className="text-xs text-slate-400">/{result.exam.totalScore}</span>
                        </td>
                        <td className="px-4 py-2.5">
                          {result.breakdownVisibleAt ? (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">Điểm từng câu hiển thị sau khi đề đóng</p>
                          ) : (
                            <div className="flex flex-wrap gap-1 text-[11px]">
                              {result.answerBreakdown.map((answer, index) => (
                                <span
                                  key={answer.questionId}
                                  className="inline-flex items-center rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-medium text-slate-600 dark:text-slate-300"
                                >
                                  C{index + 1}: <strong className="ml-0.5 text-sky-600 dark:text-sky-400">{answer.awardedScore ?? "—"}</strong>/{answer.maxScore}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                          <StatusBadge status={result.regradeRequest?.status ?? "PUBLISHED"} />
                        </td>
                        <td className="px-4 py-2.5 text-center whitespace-nowrap">
                          {!result.regradeRequest ? (
                            <Button
                              onClick={() => {
                                setSelectedResult(result);
                                setRegradeOpen(true);
                              }}
                              variant="secondary"
                              className="h-8 px-2.5 text-xs font-semibold"
                              aria-label="Yêu cầu phúc khảo"
                              title="Yêu cầu phúc khảo"
                            >
                              <RotateCcw size={13} />
                            </Button>
                          ) : (
                            <span className="inline-flex items-center justify-center text-emerald-600" role="status" title="Đã gửi phúc khảo" aria-label="Đã gửi phúc khảo"><CheckCircle2 size={16} /></span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 py-14 text-center">
              <p className="font-bold text-slate-800 dark:text-slate-200">
                Chưa có kết quả được công bố
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Bài tự luận sẽ xuất hiện tại đây sau khi giảng viên chấm và công bố điểm.
              </p>
              <Button
                className="mt-4"
                onClick={() => setLearnerView("exams")}
                variant="secondary"
              >
                Quay lại đề thi
              </Button>
            </div>
          )}
        </section>
      ) : null}
      <ExamEditorDialog model={model} />
      <Modal
        open={regradeOpen}
        onClose={() => setRegradeOpen(false)}
        title="Yêu cầu phúc khảo"
        description="Yêu cầu hợp lệ trong 7 ngày từ lúc công bố điểm; mỗi bài chỉ có một yêu cầu đang xử lý."
      >
        <form
          className="space-y-4"
          onSubmit={(event) => void requestRegrade(event)}
        >
          <Field label="Lý do cần kiểm tra lại">
            <textarea
              className={inputClass}
              minLength={10}
              required
              rows={5}
              value={regradeReason}
              onChange={(event) => setRegradeReason(event.target.value)}
            />
          </Field>
          <Button loading={saving} type="submit">
            Gửi yêu cầu
          </Button>
        </form>
      </Modal>
      <ExamPreviewDialog model={model} />
      <Modal
        open={confirmSubmitOpen && Boolean(activeAttemptId)}
        onClose={() => {
          if (!saving) setConfirmSubmitOpen(false);
        }}
        title="Xác nhận nộp bài"
        description="Kiểm tra kỹ câu trả lời trước khi xác nhận nộp bài."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Bạn đã hoàn thành <strong>{answeredQuestionCount}/{attemptQuestions.length}</strong> câu hỏi. Bạn có chắc chắn muốn nộp bài không?
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sau khi nộp bài bạn không thể chỉnh sửa lại câu trả lời.
          </p>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              disabled={saving}
              onClick={() => setConfirmSubmitOpen(false)}
              type="button"
              variant="secondary"
            >
              Kiểm tra lại
            </Button>
            <Button
              loading={saving}
              onClick={async () => {
                await submit();
                setConfirmSubmitOpen(false);
              }}
              type="button"
            >
              <Send size={15} />
              Xác nhận nộp bài
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
