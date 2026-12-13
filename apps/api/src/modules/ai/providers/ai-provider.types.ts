export type AiProviderType = "GEMINI" | "NVIDIA_NIM" | "OPENAI" | "ELEVENLABS" | "CUSTOM";
export type AiProviderHealth = "UNKNOWN" | "HEALTHY" | "ERROR";
export type ExamLanguage = "VI" | "EN" | "BILINGUAL";
export type AiTask =
  | "SCAN_IMAGE"
  | "GENERATE_EXAM"
  | "DOCUMENT_CONTEXT"
  | "DOCUMENT_QA"
  | "LECTURE_QA"
  | "LECTURE_VIDEO"
  | "LECTURE_TTS"
  | "GRADING_ASSIST"
  | "TUTOR_ASSIST";
export type AiTaskConfig = { providerId: string; model: string; contextProviderId?: string };

export interface RawTutorFollowUpOption {
  label: string;
  prompt: string;
}

export interface AiInlineImage {
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64Data: string;
}

export interface ExamTutorPromptInput {
  questionType: ScannedQuestionDraft["type"];
  questionContent: string;
  optionTexts: string[];
  history: Array<{ userPrompt: string; aiReply: string }>;
  studentPrompt: string;
  studentDraftAnswer?: string;
  isPresetSharedCache?: boolean;
  language?: ExamLanguage;
  image?: AiInlineImage;
}

export type AiModelOption = { value: string; label: string; description: string };

export interface AiApiKeySlotView {
  id: string;
  label: string;
  maskedKey: string;
}

export interface AiApiKeySlotInput {
  id?: string;
  label?: string;
  apiKey?: string;
}

export interface StoredAiApiKeySlot {
  id: string;
  label: string;
  encryptedKey: string;
  suffix: string;
}

export interface AiProviderConfig {
  id: string;
  provider: AiProviderType;
  name: string;
  model: string;
  baseUrl?: string;
  enabled: boolean;
  isDefault: boolean;
  healthStatus: AiProviderHealth;
  hasApiKey: boolean;
  maskedApiKey: string;
  apiKeyCount?: number;
  apiKeySlots?: AiApiKeySlotView[];
  lastCheckedAt?: string;
  updatedAt: string;
}

export interface StoredAiProvider
  extends Omit<AiProviderConfig, "hasApiKey" | "maskedApiKey" | "apiKeyCount" | "apiKeySlots"> {
  encryptedApiKey: string;
  apiKeySuffix: string;
  apiKeySlots?: StoredAiApiKeySlot[];
}

export interface ScannedQuestionDraft {
  answerSource?: string;
  type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER" | "ESSAY";
  content: string;
  options: string[];
  correctAnswers: string[];
  difficulty: 1 | 2 | 3;
  tags: string[];
  confidence: number;
  warnings: string[];
}

export interface QuestionScanResult {
  providerId: string;
  provider: AiProviderType;
  model: string;
  sourceName: string;
  questions: ScannedQuestionDraft[];
  warnings: string[];
}

export interface ExamSourceFile {
  id: string;
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export interface GeneratedExamDraft {
  providerId: string;
  provider: "GEMINI" | "OPENAI" | "CUSTOM";
  model: string;
  questions: ScannedQuestionDraft[];
  context: {
    mode: "COURSE_MATERIALS" | "WEB_SEARCH";
    materialIds: string[];
    materialNames: string[];
    sources: Array<{ title: string; url: string }>;
  };
  warnings: string[];
}
