"use client";

export type LearnerSubTab =
  | "feed"
  | "schedule"
  | "members"
  | "assignments"
  | "lectures"
  | "materials"
  | "gradebook";

export interface AttemptRecord {
  id: string;
  attemptNo: number;
  score?: number;
  maxScore: number;
  submittedAt?: string;
  feedback?: string;
  answers?: Array<{
    questionId: string;
    questionTitle?: string;
    submittedAnswers?: string[];
    correctAnswers?: string[];
    awardedScore?: number;
    maxScore?: number;
  }>;
}

export interface LearnerAssignmentItem {
  id: string;
  title: string;
  type: "EXAM" | "ESSAY";
  durationMinutes?: number;
  dueAt?: string;
  status: "PENDING" | "SUBMITTED" | "GRADED";
  score?: number;
  maxScore?: number;
  totalQuestions?: number;
  remainingAttempts?: number | null;
  attemptLimit?: number;
  completedAttempts?: number;
  folder?: string;
  subtypeText?: string;
  scoringMethod?: string;
  createdAt?: string;
  aiTutorEnabled?: boolean;
  showAnswersAfterSubmit?: boolean;
  latestAttempt?: AttemptRecord;
}

export interface LearnerLectureItem {
  id: string;
  title: string;
  fileType: "mp4" | "mp3" | "pptx" | "pdf" | "other";
  mimeType?: string;
  sizeBytes?: number;
  platform?: "YOUTUBE" | "FACEBOOK" | "DRIVE" | "DIRECT" | "INVALID";
  duration?: string;
  teacher: string;
  uploadedAt: string;
  folder?: string;
  progressPercent?: number;
  viewsCount?: number;
  sourceUrl?: string;
  youtubeId?: string;
  attachedWorkIds?: string[];
  attachedExamId?: string;
  attachedExamTitle?: string;
}

export interface LearnerMaterialItem {
  id: string;
  title: string;
  fileType: string;
  mimeType?: string;
  sizeBytes?: number;
  size?: string;
  uploadedAt: string;
  folder?: string;
  pageCount?: number;
  downloadsCount?: number;
}

/** Xác định màu sắc trạng thái điểm số học viên theo ngưỡng đạt và xuất sắc. */
export function getScoreTheme(score?: number | null) {
  if (score === undefined || score === null) {
    return {
      badgeBg: "bg-slate-700 text-slate-200 border border-slate-600",
      barColor: "bg-slate-400",
      textColor: "text-slate-500 dark:text-slate-400",
      label: "Chưa làm bài",
      isGraded: false,
    };
  }
  if (score < 5.0) {
    return {
      badgeBg: "bg-rose-600 text-white shadow-rose-950/30 shadow-md ring-1 ring-rose-500",
      barColor: "bg-rose-600",
      textColor: "text-rose-600 dark:text-rose-400 font-bold",
      label: `${score.toFixed(1)} điểm`,
      isGraded: true,
    };
  }
  if (score >= 8.5) {
    return {
      badgeBg: "bg-emerald-600 text-white shadow-emerald-950/30 shadow-md ring-1 ring-emerald-500",
      barColor: "bg-emerald-500",
      textColor: "text-emerald-600 dark:text-emerald-400 font-bold",
      label: `${score.toFixed(1)} điểm`,
      isGraded: true,
    };
  }
  return {
    badgeBg: "bg-sky-500 text-white shadow-sky-950/30 shadow-md ring-1 ring-sky-400",
    barColor: "bg-sky-500",
    textColor: "text-sky-600 dark:text-sky-400 font-bold",
    label: `${score.toFixed(1)} điểm`,
    isGraded: true,
  };
}
