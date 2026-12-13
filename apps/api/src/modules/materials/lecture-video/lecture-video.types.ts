import type { LearningMaterial } from "../../../shared/types/learning.types.js";

export type LectureVideoTheme = "dark" | "light" | "chalkboard";
export type LectureVideoVoice =
  | "vi-VN-HoaiMyNeural"
  | "vi-VN-NamMinhNeural"
  | "en-US-AriaNeural"
  | "en-US-GuyNeural";
export type LectureVideoDetailLevel = "CONCISE" | "DETAILED";
export type LectureVideoLanguage = "VI" | "EN";
export type LectureVideoJobStatus = "QUEUED" | "RENDERING" | "SAVING" | "COMPLETED" | "FAILED";

export type LectureVideoVisualType = "FLOW" | "CARDS" | "COMPARE" | "STATS" | "NONE";

export interface LectureVideoVisualItem {
  label: string;
  detail?: string;
}

export interface LectureVideoVisual {
  type: LectureVideoVisualType;
  title?: string;
  items: LectureVideoVisualItem[];
}

export interface LectureVideoSlide {
  heading: string;
  formula: string;
  bullets: string[];
  narration: string;
  visual?: LectureVideoVisual;
  htmlContent?: string;
}

export interface LectureVideoScriptResult {
  title: string;
  summary: string;
  slides: LectureVideoSlide[];
  model: string;
  sourceFileName: string;
  warnings: string[];
}

export interface LectureVideoJobView {
  jobId: string;
  classId: string;
  status: LectureVideoJobStatus;
  stage: string;
  percent: number;
  message: string;
  durationSec?: number;
  material?: LearningMaterial;
  error?: string;
  createdAt: string;
  updatedAt: string;
}
