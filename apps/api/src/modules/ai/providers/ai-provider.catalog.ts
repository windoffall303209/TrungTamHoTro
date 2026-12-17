import { BadRequestException, HttpException, ServiceUnavailableException } from "@nestjs/common";
import { assertSafeProviderUrl } from "../../../infrastructure/http/safe-provider-fetch.js";
import type {
  AiModelOption,
  AiProviderConfig,
  AiProviderType,
  StoredAiApiKeySlot,
  StoredAiProvider,
} from "./ai-provider.types.js";

export const providerCatalog: Record<Exclude<AiProviderType, "CUSTOM">, AiModelOption[]> = {
  GEMINI: [
    { value: "hydro", label: "Hydro", description: "Mô hình Gemini Hydro." },
    { value: "gemini-3.7-flash", label: "Gemini 3.7 Flash", description: "Ổn định · cân bằng chất lượng và tốc độ." },
    { value: "gemini-3.6-flash", label: "Gemini 3.6 Flash", description: "Ổn định · phù hợp tác vụ đa phương thức hằng ngày." },
    { value: "gemini-3.5-flash", label: "Gemini 3.5 Flash", description: "Thông lượng cao cho tác vụ phổ thông." },
    { value: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", description: "Nhanh và tiết kiệm cho khối lượng lớn." },
    { value: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite", description: "Nhẹ, độ trễ thấp và hỗ trợ đa phương thức." },
    { value: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro Preview", description: "Preview · suy luận sâu cho đề phức tạp." },
    { value: "gemini-3-flash-preview", label: "Gemini 3 Flash Preview", description: "Preview · nhanh, hỗ trợ ảnh và công cụ." },
    { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash", description: "Tương thích · nhanh, hỗ trợ ảnh và JSON có cấu trúc." },
    { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro", description: "Suy luận sâu cho đề phức tạp." },
    { value: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite", description: "Chi phí thấp cho ảnh rõ, bố cục đơn giản." },
    { value: "gemini-2.5-flash-preview-tts", label: "Gemini 2.5 Flash TTS", description: "TTS · giọng đọc tự nhiên đa ngôn ngữ cho video bài giảng." },
    { value: "gemini-2.5-pro-preview-tts", label: "Gemini 2.5 Pro TTS", description: "TTS · chất lượng giọng đọc cao cấp, biểu cảm sâu." },
  ],
  NVIDIA_NIM: [
    { value: "nvidia/nemotron-nano-12b-v2-vl", label: "Nemotron Nano 12B VL", description: "Đa phương thức gọn nhẹ cho OCR, đọc ảnh và hiểu tài liệu." },
    { value: "meta/llama-4-maverick-17b-128e-instruct", label: "Llama 4 Maverick 17B", description: "Đa phương thức chất lượng cao cho suy luận và đọc ảnh." },
    { value: "meta/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout 17B", description: "Cân bằng tốc độ, ngữ cảnh dài và khả năng đọc ảnh." },
    { value: "meta/llama-3.3-70b-instruct", label: "Llama 3.3 70B Instruct", description: "Suy luận văn bản và trả lời có cấu trúc ổn định." },
    { value: "qwen/qwen2.5-vl-7b-instruct", label: "Qwen 2.5 VL 7B", description: "OCR và đọc công thức, bảng biểu trên ảnh nhanh." },
    { value: "nvidia/llama-3.3-nemotron-super-49b-v1.5", label: "Llama 3.3 Nemotron Super 49B", description: "Mô hình suy luận sâu của NVIDIA cho bài tập phức tạp." },
  ],
  OPENAI: [
    { value: "gpt-6-astra", label: "GPT-6 Astra", description: "Mạnh nhất cho công việc phức tạp; quyền truy cập có thể giới hạn." },
    { value: "gpt-5.6-sol", label: "GPT-5.6 Sol", description: "Flagship cho suy luận và công việc chuyên môn." },
    { value: "gpt-5.6-luna", label: "GPT-5.6 Luna", description: "Tiết kiệm cho khối lượng lớn." },
    { value: "gpt-5.5", label: "GPT-5.5", description: "Thế hệ trước ổn định cho tác vụ tổng quát." },
    { value: "gpt-5.4", label: "GPT-5.4", description: "Chất lượng cao cho đề nhiều tầng thông tin." },
    { value: "gpt-5.4-mini", label: "GPT-5.4 mini", description: "Nhanh, hỗ trợ ảnh và đầu ra có cấu trúc." },
    { value: "gpt-5.2", label: "GPT-5.2", description: "Model chuyên môn thế hệ trước." },
    { value: "gpt-5", label: "GPT-5", description: "Suy luận tổng quát và hỗ trợ ảnh." },
    { value: "gpt-5-mini", label: "GPT-5 mini", description: "Nhanh và tiết kiệm cho tác vụ vừa." },
    { value: "gpt-5-nano", label: "GPT-5 nano", description: "Độ trễ thấp cho tác vụ đơn giản." },
    { value: "gpt-4.1", label: "GPT-4.1", description: "Model không reasoning, hiểu ảnh tốt." },
    { value: "gpt-4.1-mini", label: "GPT-4.1 mini", description: "Lựa chọn tương thích, chi phí cân bằng." },
    { value: "gpt-4o", label: "GPT-4o", description: "Đa phương thức thế hệ trước." },
    { value: "gpt-4o-mini", label: "GPT-4o mini", description: "Đa phương thức nhỏ, nhanh và tiết kiệm." },
    { value: "gpt-4o-mini-tts", label: "GPT-4o mini TTS", description: "TTS · giọng đọc tự nhiên, kiểm soát ngữ điệu tốt." },
    { value: "tts-1", label: "OpenAI TTS-1", description: "TTS · độ trễ thấp, phù hợp tạo bài giảng nhanh." },
    { value: "tts-1-hd", label: "OpenAI TTS-1 HD", description: "TTS · âm thanh độ nét cao cho bài giảng." },
  ],
  ELEVENLABS: [
    { value: "eleven_v3", label: "Eleven v3", description: "Biểu cảm tự nhiên nhất, hỗ trợ tiếng Việt và 70+ ngôn ngữ." },
    { value: "eleven_multilingual_v2", label: "Eleven Multilingual v2", description: "Ổn định, giọng tiếng Việt mượt và rõ ràng cho bài giảng." },
    { value: "eleven_flash_v2_5", label: "Eleven Flash v2.5", description: "Độ trễ siêu thấp (~75ms), tiết kiệm 50% credit, hỗ trợ tiếng Việt." },
    { value: "eleven_turbo_v2_5", label: "Eleven Turbo v2.5", description: "Cân bằng tốc độ cao và chất lượng đa ngôn ngữ." },
  ],
};

// Model mặc định phải là ID có thật trên API của nhà cung cấp (tên hư cấu trả 404 ngay lần gọi đầu);
// admin vẫn có thể chọn model khác hoặc tải danh sách model thực tế từ tài khoản provider.
export const defaultProviderProfiles: Record<
  Exclude<AiProviderType, "CUSTOM">,
  { name: string; model: string; baseUrl: string }
> = {
  GEMINI: {
    name: "Google Gemini",
    model: "gemini-2.5-flash",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  },
  NVIDIA_NIM: {
    name: "NVIDIA NIM",
    model: "nvidia/nemotron-nano-12b-v2-vl",
    baseUrl: "https://integrate.api.nvidia.com/v1/chat/completions",
  },
  OPENAI: {
    name: "OpenAI",
    model: "gpt-4o-mini",
    baseUrl: "https://api.openai.com/v1/chat/completions",
  },
  ELEVENLABS: {
    name: "ElevenLabs",
    model: "eleven_multilingual_v2",
    baseUrl: "https://api.elevenlabs.io/v1",
  },
};

export const MAX_PROVIDER_MODEL_RESPONSE_BYTES = 2 * 1024 * 1024;
export const KEY_COOLDOWN_MS = 60_000;

/** Tạo cấu hình mặc định chưa có secret cho provider tích hợp sẵn. */
export function createEmptyBuiltInProvider(
  provider: Exclude<AiProviderType, "CUSTOM">,
): StoredAiProvider {
  return {
    id: `ai-${provider.toLowerCase()}`,
    provider,
    ...defaultProviderProfiles[provider],
    enabled: false,
    isDefault: false,
    healthStatus: "UNKNOWN",
    encryptedApiKey: "",
    apiKeySuffix: "",
    updatedAt: new Date(0).toISOString(),
  };
}

/** Chuẩn hóa danh sách API key đã mã hóa, tự động tương thích ngược với cấu hình một khóa cũ. */
export function resolveStoredApiKeySlots(item: StoredAiProvider): StoredAiApiKeySlot[] {
  if (Array.isArray(item.apiKeySlots) && item.apiKeySlots.length > 0) {
    return item.apiKeySlots.filter((slot) => Boolean(slot?.encryptedKey));
  }
  if (item.encryptedApiKey) {
    return [
      {
        id: "key-1",
        label: "Key 1",
        encryptedKey: item.encryptedApiKey,
        suffix: item.apiKeySuffix,
      },
    ];
  }
  return [];
}

/** Loại ciphertext khỏi cấu hình trước khi trả qua API, đồng thời trả danh sách key đã che. */
export function toPublicProviderView(item: StoredAiProvider): AiProviderConfig {
  const slots = resolveStoredApiKeySlots(item);
  const { encryptedApiKey, apiKeySuffix, apiKeySlots: rawSlots, ...safe } = item;
  void rawSlots;
  const hasKey = slots.length > 0 || Boolean(encryptedApiKey);
  const primarySuffix = slots[0]?.suffix ?? apiKeySuffix;
  return {
    ...safe,
    hasApiKey: hasKey,
    maskedApiKey: hasKey ? `••••••••${primarySuffix}` : "Chưa cấu hình",
    apiKeyCount: slots.length,
    apiKeySlots: slots.map((slot, idx) => ({
      id: slot.id,
      label: slot.label || `Key ${idx + 1}`,
      maskedKey: `••••••••${slot.suffix}`,
    })),
  };
}

/** Trả origin (scheme + host + port) của endpoint để phát hiện việc đổi máy chủ nhận API key. */
export function getEndpointOrigin(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
}

/** Chỉ cho endpoint custom HTTP(S), chặn URL thiếu hoặc không hợp lệ. */
export function validateCustomProviderUrl(value?: string): string {
  if (!value?.trim()) {
    throw new BadRequestException("Nhà cung cấp tùy chỉnh cần endpoint chat completions.");
  }
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new BadRequestException("Endpoint tùy chỉnh không hợp lệ.");
  }
  if (
    parsed.protocol !== "https:" &&
    !(parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname))
  ) {
    throw new BadRequestException("Endpoint tùy chỉnh phải dùng HTTPS; chỉ localhost được dùng HTTP.");
  }
  try {
    assertSafeProviderUrl(parsed.toString());
  } catch (error) {
    throw new BadRequestException(error instanceof Error ? error.message : "Endpoint AI không an toàn.");
  }
  return parsed.toString();
}

/** Suy ra endpoint OpenAI v1 an toàn từ host provider đã cấu hình. */
export function buildOpenAiResourceUrl(
  provider: StoredAiProvider,
  resource: "responses" | "files",
): string {
  const base = new URL(provider.baseUrl ?? "https://api.openai.com/v1");
  return new URL(`/v1/${resource}`, `${base.protocol}//${base.host}`).toString();
}

/** Suy ra endpoint /models từ URL Chat Completions mà không thay đổi host hoặc tiền tố phiên bản. */
export function buildModelsUrl(baseUrl: string): string {
  const parsed = new URL(baseUrl);
  parsed.pathname = /\/chat\/completions\/?$/i.test(parsed.pathname)
    ? parsed.pathname.replace(/\/chat\/completions\/?$/i, "/models")
    : `${parsed.pathname.replace(/\/$/, "")}/models`;
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString();
}

/** Chuẩn hóa endpoint Chat Completions cho provider OpenAI-compatible (tự bổ sung /chat/completions nếu chỉ nhập /v1). */
export function buildChatCompletionsUrl(baseUrl: string): string {
  const parsed = new URL(baseUrl);
  if (!/\/(?:chat\/completions|responses)\/?$/i.test(parsed.pathname)) {
    parsed.pathname = `${parsed.pathname.replace(/\/$/, "")}/chat/completions`;
  }
  return parsed.toString();
}

/** Suy ra endpoint models.list Gemini và yêu cầu kích thước trang tối đa được tài liệu chính thức hỗ trợ. */
export function buildGeminiModelsUrl(baseUrl: string): string {
  const parsed = new URL(baseUrl);
  parsed.pathname = `${parsed.pathname.replace(/\/$/, "")}/models`;
  parsed.search = "";
  parsed.searchParams.set("pageSize", "1000");
  parsed.hash = "";
  return parsed.toString();
}

const NVIDIA_NON_CHAT_MODEL_PATTERN =
  /(?:^|\/|-)(?:embed|nv-embed|rerank|bge-|e5-|parakeet|whisper|canary|fastpitch|hifigan|magpie|riva|tts|asr|speech|stable-diffusion|sdxl|flux|edify|trellis|alphafold|evo2|esm2|diffdock|molmim|openfold|protein|vista3d|maisi|corrdiff|fourcastnet|cosmos-predict|cosmos-transfer|streampetr|bevformer|sparsedrive|nemoretriever-parse|paddleocr|ocdrnet|deplot|paligemma|grounding-dino|nvclip|nv-dinov2|radiov2)/i;

/** Chuẩn hóa model từ Gemini hoặc OpenAI-compatible, loại model không hỗ trợ sinh văn bản/chat. */
export function normalizeDiscoveredModel(
  item: unknown,
  provider: AiProviderType,
  curated: Map<string, AiModelOption>,
): AiModelOption | undefined {
  if (typeof item === "string") item = { id: item };
  if (!item || typeof item !== "object" || Array.isArray(item)) return undefined;
  const record = item as Record<string, unknown>;
  const methods = Array.isArray(record.supportedGenerationMethods)
    ? record.supportedGenerationMethods
    : Array.isArray(record.supportedActions)
      ? record.supportedActions
      : undefined;
  if (provider === "GEMINI" && methods && !methods.includes("generateContent")) return undefined;
  const rawId = record.id ?? record.name;
  if (typeof rawId !== "string") return undefined;
  const value = rawId.trim().replace(/^models\//, "");
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/.test(value)) return undefined;
  if (provider === "NVIDIA_NIM" && NVIDIA_NON_CHAT_MODEL_PATTERN.test(value)) return undefined;
  const fallback = curated.get(value);
  const displayName = typeof record.displayName === "string" ? record.displayName.trim() : "";
  const upstreamDescription = typeof record.description === "string" ? record.description.trim() : "";
  const owner = typeof record.owned_by === "string" ? record.owned_by.trim() : "";
  return {
    value,
    label: (displayName || fallback?.label || value).slice(0, 200),
    description: (
      upstreamDescription ||
      fallback?.description ||
      (owner ? `Provider owner: ${owner}` : "Model do endpoint nhà cung cấp công bố.")
    ).slice(0, 500),
  };
}

/** Đọc JSON danh sách model theo luồng có giới hạn để endpoint lỗi không làm chiếm bộ nhớ tùy ý. */
export async function readProviderModelPayload(
  response: Response,
): Promise<{ data?: unknown; models?: unknown } | undefined> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PROVIDER_MODEL_RESPONSE_BYTES) {
    await response.body?.cancel().catch(() => undefined);
    throw new ServiceUnavailableException("Danh sách model từ nhà cung cấp vượt giới hạn an toàn.");
  }
  if (!response.body) return undefined;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_PROVIDER_MODEL_RESPONSE_BYTES) {
        await reader.cancel();
        throw new ServiceUnavailableException("Danh sách model từ nhà cung cấp vượt giới hạn an toàn.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as { data?: unknown; models?: unknown };
  } catch {
    return undefined;
  }
}

/** Chấp nhận model mới do provider công bố nhưng chặn ID rỗng, traversal và nhầm rõ model OpenAI vào Gemini. */
export function assertModelIdentifier(provider: AiProviderType, model: string): void {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/.test(model) ||
    model.includes("..") ||
    (provider === "GEMINI" && !/^(gemini-|gemma-|hydro$)/i.test(model))
  ) {
    throw new BadRequestException("Định danh model không hợp lệ cho nhà cung cấp đã chọn.");
  }
}

/** Nhận diện trường hợp nhà cung cấp (đặc biệt Gemini) trả HTTP 400 cho lỗi API key không hợp lệ hoặc đã hết hạn. */
export function isInvalidApiKeyPayload(payload?: Record<string, unknown>): boolean {
  if (!payload || typeof payload !== "object") return false;
  const serialized = JSON.stringify(payload);
  return /API_KEY_INVALID|API_KEY_EXPIRED|API key not valid|API key expired|invalid_api_key/i.test(
    serialized,
  );
}

/** Chuyển mã lỗi upstream thành trạng thái API rõ nguyên nhân. */
export function throwProviderHttpError(
  status: number,
  operation: string,
  payload?: Record<string, unknown>,
): never {
  if (status === 401 || status === 403 || (status === 400 && isInvalidApiKeyPayload(payload))) {
    throw new BadRequestException(`Provider từ chối API key hoặc quyền truy cập khi ${operation} (${status}).`);
  }
  if (status === 400) {
    throw new BadRequestException(`Provider từ chối dữ liệu khi ${operation} (400). Kiểm tra model và định dạng request.`);
  }
  if (status === 404) {
    throw new BadRequestException(`Không tìm thấy endpoint hoặc model khi ${operation} (404).`);
  }
  if (status === 410) {
    throw new BadRequestException(`Model đã ngừng phục vụ khi ${operation} (410). Hãy tải lại danh sách model từ nhà cung cấp và chọn model khác.`);
  }
  if (status === 429) {
    throw new HttpException(`Provider đã hết hạn mức khi ${operation} (429). Hãy thử lại sau hoặc đổi model.`, 429);
  }
  throw new ServiceUnavailableException(`Provider tạm thời không phục vụ khi ${operation} (${status}).`);
}

/** Kiểm tra lỗi có thể chuyển dự phòng sang API key tiếp theo của cùng nhà cung cấp hay không. */
export function isFailoverEligibleError(error: unknown): boolean {
  if (!(error instanceof HttpException)) return false;
  const status = error.getStatus();
  if (status === 429 || status >= 500) return true;
  if (status === 400) {
    const msg = error.message || "";
    return (
      msg.includes("(401)") ||
      msg.includes("(403)") ||
      msg.includes("(404)") ||
      msg.includes("từ chối API key")
    );
  }
  return false;
}

/** Kiểm tra lỗi thuộc nhóm khóa hết hạn mức, bị từ chối hoặc không có quyền gọi model (404) để đặt thời gian tạm nghỉ cho khóa đó. */
export function shouldCooldownSlot(error: unknown): boolean {
  if (!(error instanceof HttpException)) return false;
  const status = error.getStatus();
  if (status === 429) return true;
  if (status === 400) {
    const msg = error.message || "";
    return (
      msg.includes("(401)") ||
      msg.includes("(403)") ||
      msg.includes("(404)") ||
      msg.includes("từ chối API key")
    );
  }
  return false;
}
