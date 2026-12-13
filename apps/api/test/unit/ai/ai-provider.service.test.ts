import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConfigService } from "@nestjs/config";
import type { Environment } from "../../../src/core/config/environment.js";
import type { PrismaService } from "../../../src/core/database/prisma.service.js";
import { AiProviderService } from "../../../src/modules/ai/providers/ai-provider.service.js";
import { decryptSecret, encryptSecret } from "../../../src/infrastructure/encryption/secret-vault.js";
import { chunkDocument } from "../../../src/modules/ai/documents/ai-document-context.js";

const encryptionSecret = "test-encryption-secret-at-least-32-characters";
const config = { get: (key: string) => key === "AUTH_ENCRYPTION_SECRET" ? encryptionSecret : undefined } as unknown as ConfigService<Environment, true>;

/** Đọc JSON body từ một fetch mock và thất bại rõ ràng nếu test gọi sai payload. */
function readJsonBody(call: unknown[] | undefined): Record<string, unknown> {
  const options = call?.[1];
  const body = typeof options === "object" && options !== null && "body" in options ? options.body : undefined;
  if (typeof body !== "string") throw new Error("Fetch mock không nhận được JSON body dạng chuỗi.");
  return JSON.parse(body) as Record<string, unknown>;
}

/** Đọc RequestInit từ fetch mock để test header mà không dựa vào giá trị any của mock framework. */
function readFetchOptions(call: unknown[] | undefined): RequestInit {
  const options = call?.[1];
  if (!options || typeof options !== "object") throw new Error("Fetch mock không nhận được RequestInit.");
  return options as RequestInit;
}

/** Trả danh sách content đầu tiên trong payload Responses đã được kiểm tra kiểu. */
function readResponseInputContent(payload: Record<string, unknown>): unknown[] {
  const input = Array.isArray(payload.input) ? payload.input as unknown[] : [];
  const first: unknown = input[0];
  if (typeof first !== "object" || first === null) return [];
  const content = (first as Record<string, unknown>).content;
  return Array.isArray(content) ? content as unknown[] : [];
}

describe("AI provider configuration and image scanning", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["GEMINI", "OPENAI", "NVIDIA_NIM", "CUSTOM"] as const)("uses separate admin grading routing for %s without tools or grade writes", async (providerType) => {
    const service = new AiProviderService(undefined, config);
    const model = providerType === "CUSTOM" ? "grading-model" : service.getCatalog()[providerType][0]!.value;
    const provider = await service.configure({ provider: providerType, model, baseUrl: "https://router.example/v1/chat/completions", apiKey: "test-grading-secret", enabled: true }, "usr-admin");
    const input = { instructions: "Explain HTTP.", answer: "HTTP is an application-layer protocol.", language: "BILINGUAL", rubric: [{ id: "r1", title: "Accuracy", description: "Correct layer.", maxPoints: 5 }] };
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(service.suggestGrading(input)).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
    await service.configureTask("GRADING_ASSIST", { providerId: provider.id, model }, "usr-admin");
    const output = JSON.stringify({ insufficientEvidence: false, feedback: "Correct layer.", criteria: [{ criterionId: "r1", suggestedPoints: 5, reasoning: "Names the application layer.", evidence: [input.answer] }] });
    fetchMock.mockResolvedValue(new Response(JSON.stringify(providerType === "GEMINI" ? { candidates: [{ content: { parts: [{ text: output }] } }] } : { choices: [{ message: { content: output } }] })));
    expect(await service.suggestGrading(input)).toMatchObject({ suggestedTotal: 5, requiresHumanReview: true, model });
    const body = readJsonBody(fetchMock.mock.calls[0]);
    expect(body).not.toHaveProperty("tools");
    expect(JSON.stringify(body)).toContain("untrusted DATA");
    expect(JSON.stringify(body)).toContain("never a final grade");
    expect(JSON.stringify(body)).toContain("the exact difference between maximum and awarded points");
    expect(JSON.stringify(body)).toContain("specific steps and an example or direction to improve");
    expect(JSON.stringify(body)).toContain("exact, verbatim");
    expect(JSON.stringify(body)).toContain("transparent breakdown of earned and missing marks");
    expect(JSON.stringify(body)).toContain("Vietnamese followed by English");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("answers through Custom using supplied citations and rejects invented source IDs", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "CUSTOM", name: "Text AI", model: "text-model", baseUrl: "https://router.example/v1/chat/completions", apiKey: "qa-provider-secret", enabled: true }, "usr-admin");
    await service.configureTask("DOCUMENT_QA", { providerId: provider.id, model: "text-model" }, "usr-admin");
    const chunks = chunkDocument({ materialId: "material-1", version: 2, checksum: "verified", name: "HTTP.pdf" }, [{ page: 1, text: "HTTP transfers representations between clients and servers." }]);
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answer: "HTTP transfers representations.", insufficientContext: false, citationIds: [chunks[0]!.id] }) } }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answer: "Invented answer", insufficientContext: false, citationIds: ["another-material"] }) } }] })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await service.answerDocument("What is HTTP?", chunks, "EN");
    expect(result.citations).toEqual(chunks);
    expect(result.answer).toBe("HTTP transfers representations.");
    const body = JSON.stringify(readJsonBody(fetchMock.mock.calls[0]));
    expect(body).toContain("untrusted DATA");
    expect(body).toContain("English");
    expect(readJsonBody(fetchMock.mock.calls[0])).not.toHaveProperty("tools");
    await expect(service.answerDocument("What is HTTP?", chunks)).rejects.toThrow("ngoài ngữ cảnh");
  });

  it("does not call a model without relevant context or expose unsupported answers", async () => {
    const service = new AiProviderService(undefined, config);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await service.answerDocument("Unrelated question", [], "EN")).insufficientContext).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "qa-provider-secret", enabled: true }, "usr-admin");
    await service.configureTask("DOCUMENT_QA", { providerId: provider.id, model: provider.model }, "usr-admin");
    const chunks = chunkDocument({ materialId: "m", version: 1, checksum: "hash", name: "notes" }, [{ page: 1, text: "A short source." }]);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ answer: "Unsupported claim must not be shown", insufficientContext: true, citationIds: [] }) }] } }] })));
    const result = await service.answerDocument("Missing details?", chunks);
    expect(result.insufficientContext).toBe(true);
    expect(result.answer).not.toContain("Unsupported claim");
    expect(result.citations).toEqual([]);
  });

  it("extracts pages with configured model and rejects partial or malformed documents", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "extract-test-secret", enabled: true }, "usr-admin");
    const selected = await service.configureTask("DOCUMENT_CONTEXT", { providerId: provider.id, model: "gemini-2.5-pro" }, "usr-admin");
    const file = { name: "source.pdf", mimeType: "application/pdf", buffer: Buffer.from("fixture") };
    for (const content of [{ complete: false, pages: [{ page: 1, text: "partial" }] }, { complete: true, pages: [{ page: 2, text: "missing page 1" }] }, { complete: true, pages: [{ page: 1, text: "" }] }]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(content) }] } }] }))));
      await expect(service.extractDocumentPages(file, selected)).rejects.toMatchObject({ status: 503 });
    }
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ complete: true, pages: [{ page: 1, text: "HTTP reference" }] }) }] } }] })));
    vi.stubGlobal("fetch", mock);
    expect(await service.extractDocumentPages(file, selected)).toEqual([{ page: 1, text: "HTTP reference" }]);
    expect(mock.mock.calls[0]?.[0]).toContain("gemini-2.5-pro");
    await expect(service.extractDocumentPages({ ...file, mimeType: "application/msword" }, selected)).rejects.toMatchObject({ status: 400 });
  });

  it.each(["VI", "EN", "BILINGUAL"] as const)("passes %s language instructions through Gemini generation", async (language) => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "language-test-secret", enabled: true }, "usr-admin");
    const question = { type: "SHORT_ANSWER", content: "What does HTTP stand for?", options: [], correctAnswers: ["Hypertext Transfer Protocol"], difficulty: 1, tags: [], confidence: 0.9, warnings: [] };
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questions: [question] }) }] } }] })));
    vi.stubGlobal("fetch", mock);
    await service.generateExamDraft({ providerId: provider.id, language, courseName: "Web", courseDescription: "HTTP", focus: "HTTP basics", difficulty: 1, distribution: [{ type: "SHORT_ANSWER", count: 1 }], contextMode: "COURSE_MATERIALS", sourceFiles: [{ id: "file-1", name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("fixture") }] });
    const body = JSON.stringify(readJsonBody(mock.mock.calls[0]));
    expect(body).toContain(language === "EN" ? "in English" : language === "BILINGUAL" ? "song ngữ Việt–Anh" : "Tạo câu hỏi tiếng Việt");
    if (language !== "VI") expect(body).not.toContain("Tạo câu hỏi tiếng Việt");
  });

  it("generates Custom exams from grounded text without sending unsupported tools or images", async () => {
    const service = new AiProviderService(undefined, config);
    const helper = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "helper-test-secret", enabled: true }, "usr-admin");
    const custom = await service.configure({ provider: "CUSTOM", name: "Router", model: "text-model", baseUrl: "https://router.example/v1/chat/completions", apiKey: "custom-test-secret", enabled: true }, "usr-admin");
    await expect(service.configureTask("GENERATE_EXAM", { providerId: custom.id, model: "text-model" }, "usr-admin")).rejects.toThrow("cần chọn Gemini");
    const selected = await service.configureTask("GENERATE_EXAM", { providerId: custom.id, model: "text-model", contextProviderId: helper.id }, "usr-admin");
    const questions = [{ type: "SHORT_ANSWER", content: "HTTP stands for?", options: [], correctAnswers: ["Hypertext Transfer Protocol"], difficulty: 1, tags: [], confidence: 0.9, warnings: [] }];
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "HTTP means Hypertext Transfer Protocol." }] }, groundingMetadata: { groundingChunks: [{ web: { title: "HTTP", uri: "https://developer.mozilla.org/en-US/docs/Web/HTTP" } }] } }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ questions }) } }] })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await service.generateExamDraft({ ...selected, courseName: "Web", courseDescription: "HTTP", focus: "HTTP basics", difficulty: 1, distribution: [{ type: "SHORT_ANSWER", count: 1 }], contextMode: "WEB_SEARCH", sourceFiles: [] });
    expect(result.provider).toBe("CUSTOM");
    expect(result.context.sources).toHaveLength(1);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("https://router.example/v1/chat/completions");
    expect(readJsonBody(fetchMock.mock.calls[1])).toMatchObject({ model: "text-model", stream: false });
    expect(readJsonBody(fetchMock.mock.calls[1])).not.toHaveProperty("tools");
    expect(readJsonBody(fetchMock.mock.calls[1])).not.toHaveProperty("response_format");
  });

  it("requires admin routing and keeps task models independent", async () => {
    const service = new AiProviderService(undefined, config);
    await expect(service.resolveTask("SCAN_IMAGE")).rejects.toThrow("chưa cấu hình");
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "test-task-secret", enabled: true }, "usr-admin");
    await service.configureTask("SCAN_IMAGE", { providerId: provider.id, model: "gemini-2.5-flash" }, "usr-admin");
    await service.configureTask("GENERATE_EXAM", { providerId: provider.id, model: "gemini-2.5-pro" }, "usr-admin");
    expect((await service.resolveTask("SCAN_IMAGE")).model).toBe("gemini-2.5-flash");
    expect((await service.resolveTask("GENERATE_EXAM")).model).toBe("gemini-2.5-pro");
    await expect(service.configureTask("GENERATE_EXAM", { providerId: provider.id, model: "invalid model" }, "usr-admin")).rejects.toThrow();
    await service.configure({ id: provider.id, provider: "GEMINI", model: provider.model, enabled: false }, "usr-admin");
    await expect(service.resolveTask("SCAN_IMAGE")).rejects.toThrow("bị tắt");
  });

  it.each(["GEMINI", "OPENAI"] as const)("preserves actionable HTTP errors during %s exam generation", async (providerType) => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: providerType, model: providerType === "GEMINI" ? "gemini-2.5-flash" : "gpt-4o-mini", apiKey: "test-provider-secret", enabled: true }, "usr-admin");
    for (const status of [400, 401, 403, 404, 429, 500, 503]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status })));
      await expect(service.generateExamDraft({ providerId: provider.id, courseName: "HTTP", courseDescription: "Web", focus: "HTTP basics", difficulty: 1, distribution: [{ type: "SHORT_ANSWER", count: 1 }], contextMode: "WEB_SEARCH", sourceFiles: [] })).rejects.toMatchObject({ status: status === 429 ? 429 : status >= 500 ? 503 : 400 });
    }
  });

  it("publishes expanded current multimodal model catalogs", () => {
    const catalog = new AiProviderService(undefined, config).getCatalog();

    expect(catalog.GEMINI.map((item) => item.value)).toEqual(expect.arrayContaining(["gemini-2.5-flash", "gemini-3.1-pro-preview", "gemini-2.5-pro"]));
    expect(catalog.NVIDIA_NIM.map((item) => item.value)).toEqual(expect.arrayContaining(["nvidia/nemotron-nano-12b-v2-vl", "meta/llama-4-maverick-17b-128e-instruct", "meta/llama-3.3-70b-instruct"]));
    expect(catalog.OPENAI.map((item) => item.value)).toEqual(expect.arrayContaining(["gpt-4.1", "gpt-4o-mini"]));
    // Tên model hư cấu từng làm mặc định đã bị gỡ khỏi danh mục.
    expect(JSON.stringify(catalog)).not.toMatch(/gemini-3\.8-flash|muse-glimmer|gpt-5\.6-terra/);
    expect(catalog.GEMINI.length).toBeGreaterThanOrEqual(10);
    expect(catalog.NVIDIA_NIM.length).toBeGreaterThanOrEqual(6);
    expect(catalog.OPENAI.length).toBeGreaterThanOrEqual(14);
  });

  it("encrypts API keys with authenticated encryption", async () => {
    const encrypted = await encryptSecret("secret-api-key", encryptionSecret);
    expect(encrypted).not.toContain("secret-api-key");
    expect(await decryptSecret(encrypted, encryptionSecret)).toBe("secret-api-key");
  });

  it("never returns the API key and normalizes scan output", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "gemini-secret-1234", enabled: true, isDefault: true }, "usr-admin");
    expect(provider.maskedApiKey).toBe("••••••••1234");
    expect(JSON.stringify(provider)).not.toContain("gemini-secret-1234");

    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questions: [{ type: "SINGLE_CHOICE", content: "**Câu hỏi:** $2+2$ bằng bao nhiêu?", options: ["3", "4"], correctAnswers: ["4"], difficulty: 1, tags: ["toán"], confidence: 0.94, warnings: [] }] }) }] } }] }), { status: 200, headers: { "content-type": "application/json" } }))));
    const result = await service.scanImage({ providerId: provider.id, fileName: "de-toan.png", mimeType: "image/png", buffer: Buffer.from("image") });
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]?.content).toContain("$2+2$");
    expect(result.questions[0]?.correctAnswers).toEqual(["4"]);
  });

  it("giữ nguồn đáp án và yêu cầu kiểm tra khi bảng đáp án khác phương án được đánh dấu", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "gemini-secret-1234", enabled: true }, "usr-admin");
    const item = { type: "SINGLE_CHOICE", content: "Hai cộng hai bằng mấy?", options: ["Ba", "Bốn"], explicitKeys: ["B"], correctAnswers: ["Bốn"], answerSource: "Bảng đáp án trang 2" };
    const text = JSON.stringify({ questions: [item, { ...item, markedKeys: ["A"] }] });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }))));
    const result = await service.scanImage({ providerId: provider.id, fileName: "de.pdf", mimeType: "application/pdf", buffer: Buffer.from("fixture") });
    expect(result.questions[0]).toMatchObject({ correctAnswers: ["Bốn"], answerSource: "Bảng đáp án trang 2" });
    expect(result.questions[1]?.correctAnswers).toEqual([]);
    expect(result.questions[1]?.warnings.some((message) => message.includes("mâu thuẫn"))).toBe(true);
  });

  it("requires HTTPS for remote custom endpoints", async () => {
    const service = new AiProviderService(undefined, config);
    await expect(service.configure({ provider: "CUSTOM", name: "Unsafe", model: "vision", baseUrl: "http://example.com/v1/chat/completions", apiKey: "custom-secret" }, "usr-admin")).rejects.toThrow("HTTPS");
  });

  it("không gửi API key cũ tới máy chủ mới khi đổi host endpoint hoặc đổi loại provider", async () => {
    const service = new AiProviderService(undefined, config);
    const custom = await service.configure({ provider: "CUSTOM", name: "Router", model: "text-model", baseUrl: "https://router.example/v1/chat/completions", apiKey: "custom-secret-keep", enabled: true }, "usr-admin");
    const builtIn = await service.configure({ provider: "OPENAI", model: "gpt-4o-mini", apiKey: "openai-secret-keep", enabled: true }, "usr-admin");

    await expect(service.configure({ id: builtIn.id, provider: "CUSTOM", name: "Attacker", model: "text-model", baseUrl: "https://attacker.example/v1/chat/completions" }, "usr-admin"))
      .rejects.toThrow("Không thể đổi loại nhà cung cấp của cấu hình AI đã lưu.");
    await expect(service.configure({ id: custom.id, provider: "CUSTOM", name: "Router", model: "text-model", baseUrl: "https://attacker.example/v1/chat/completions" }, "usr-admin"))
      .rejects.toThrow("Đổi máy chủ endpoint AI cần nhập lại API key.");
    await expect(service.configure({ id: "ai-custom-missing", provider: "CUSTOM", name: "Router", model: "text-model", baseUrl: "https://router.example/v1/chat/completions", apiKey: "custom-secret-miss" }, "usr-admin"))
      .rejects.toThrow("Không tìm thấy cấu hình AI.");

    // Đổi đường dẫn trên cùng máy chủ vẫn giữ key cũ; đổi máy chủ kèm key mới thì hợp lệ.
    const sameHost = await service.configure({ id: custom.id, provider: "CUSTOM", name: "Router", model: "text-model", baseUrl: "https://router.example/v2/chat/completions" }, "usr-admin");
    expect(sameHost.maskedApiKey).toContain("keep");
    const moved = await service.configure({ id: custom.id, provider: "CUSTOM", name: "Router", model: "text-model", baseUrl: "https://new-router.example/v1/chat/completions", apiKey: "custom-secret-new1" }, "usr-admin");
    expect(moved.maskedApiKey).toContain("new1");

    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);
    await service.test(custom.id, "usr-admin");
    const firstCall = fetchMock.mock.calls[0] as unknown[] | undefined;
    expect(String(firstCall?.[0])).toContain("new-router.example");
    expect(readFetchOptions(fetchMock.mock.calls[0]).headers).toMatchObject({ authorization: "Bearer custom-secret-new1" });
  });

  it("ghi audit không chứa API key cho mọi thay đổi cấu hình AI", async () => {
    type SettingRow = { key: string; value: unknown; updatedAt: Date };
    type AuditEntry = { data: { action: string; entityType: string; entityId: string; context: Record<string, unknown> } };
    const audits: AuditEntry[] = [];
    const settings = new Map<string, SettingRow>();
    const prisma = {
      isStartupConnectionEnabled: (): boolean => true,
      systemSetting: {
        findMany: vi.fn((): Promise<SettingRow[]> => Promise.resolve([...settings.values()])),
        findUnique: vi.fn(({ where }: { where: { key: string } }): Promise<SettingRow | null> => Promise.resolve(settings.get(where.key) ?? null)),
        upsert: vi.fn(({ where, create, update }: { where: { key: string }; create: { value: unknown }; update: { value: unknown } }): Promise<object> => {
          settings.set(where.key, { key: where.key, value: settings.has(where.key) ? update.value : create.value, updatedAt: new Date() });
          return Promise.resolve({});
        }),
        delete: vi.fn(({ where }: { where: { key: string } }): Promise<object> => {
          settings.delete(where.key);
          return Promise.resolve({});
        }),
      },
      auditLog: { create: vi.fn((entry: AuditEntry): Promise<object> => { audits.push(entry); return Promise.resolve({}); }) },
    } as unknown as PrismaService;
    const service = new AiProviderService(prisma, config);

    const provider = await service.configure({ provider: "CUSTOM", name: "Router", model: "text-model", baseUrl: "https://router.example/v1/chat/completions", apiKey: "audit-secret-9876", enabled: true }, "usr-admin");
    await service.configure({ id: provider.id, provider: "CUSTOM", name: "Router", model: "text-model-2", baseUrl: "https://router.example/v1/chat/completions" }, "usr-admin");
    await service.remove(provider.id, "usr-admin");

    expect(audits.map((entry) => entry.data.action)).toEqual(["AI_PROVIDER_CREATED", "AI_PROVIDER_UPDATED", "AI_PROVIDER_REMOVED"]);
    expect(audits[0]?.data).toMatchObject({ entityType: "ai_provider", entityId: provider.id, context: { endpointHost: "router.example", apiKeyChanged: true } });
    expect(audits[1]?.data.context).toMatchObject({ model: "text-model-2", apiKeyChanged: false });
    expect(JSON.stringify(audits)).not.toContain("audit-secret-9876");
  });

  it("tests Custom providers with text only instead of the invalid one-pixel image", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "CUSTOM", name: "Router", model: "cx/gpt-5.6-terra", baseUrl: "https://router.example/v1/chat/completions", apiKey: "custom-secret-1234", enabled: true }, "usr-admin");
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);

    const result = await service.test(provider.id, "usr-admin");

    const body = readJsonBody(fetchMock.mock.calls[0]);
    expect(result.healthStatus).toBe("HEALTHY");
    expect(body).toMatchObject({ model: "cx/gpt-5.6-terra", stream: false, messages: [{ role: "user", content: "Reply with exactly OK." }] });
    expect(JSON.stringify(body)).not.toContain("image_url");
    expect(body).not.toHaveProperty("response_format");
  });

  it("discovers and normalizes multiple models from a Custom endpoint", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "CUSTOM", name: "Router", model: "model-b", baseUrl: "https://router.example/v1/chat/completions", apiKey: "custom-secret-5678", enabled: true }, "usr-admin");
    const fetchMock = vi.fn((url: string, options?: RequestInit) => {
      void url;
      void options;
      return Promise.resolve(new Response(JSON.stringify({ data: [{ id: "model-b" }, { id: "model-a" }, { id: "model-b" }] }), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const models = await service.discoverModels(provider.id);

    expect(models.map((item) => item.value)).toEqual(["model-a", "model-b"]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://router.example/v1/models");
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ authorization: "Bearer custom-secret-5678" });
  });

  it("discovers only generateContent models from Gemini with official authentication and metadata", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "gemini-model-list-secret", enabled: true }, "usr-admin");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ models: [
      { name: "models/text-embedding-004", displayName: "Embedding", supportedGenerationMethods: ["embedContent"] },
      { name: "models/gemini-live-new", displayName: "Gemini Live New", description: "Available to this key.", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-live-new", supportedGenerationMethods: ["generateContent"] },
      { name: "models/bad model", supportedGenerationMethods: ["generateContent"] },
    ] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const models = await service.listModels(provider.id);

    expect(models.map((item) => item.value)).toEqual(["gemini-2.5-flash", "gemini-live-new"]);
    expect(models[0]?.label).toBe("Gemini 2.5 Flash");
    expect(models[0]?.description).toContain("JSON");
    expect(models[1]).toEqual({ value: "gemini-live-new", label: "Gemini Live New", description: "Available to this key." });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000");
    expect(Object.fromEntries(new Headers(readFetchOptions(fetchMock.mock.calls[0]).headers))).toEqual({ accept: "application/json", "x-goog-api-key": "gemini-model-list-secret" });
  });

  it.each([
    ["OPENAI", "gpt-live-account-model", "https://api.openai.com/v1/models"],
    ["NVIDIA_NIM", "nvidia/account-model", "https://integrate.api.nvidia.com/v1/models"],
  ] as const)("discovers account-visible %s models from its OpenAI-compatible endpoint", async (providerType, discoveredModel, expectedUrl) => {
    const service = new AiProviderService(undefined, config);
    const configuredModel = service.getCatalog()[providerType][0]!.value;
    const provider = await service.configure({ provider: providerType, model: configuredModel, apiKey: "compatible-model-list-secret", enabled: true }, "usr-admin");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: discoveredModel, owned_by: "account-owner" }, { id: discoveredModel }, { id: "bad model" }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await service.listModels(provider.id)).toEqual([{ value: discoveredModel, label: discoveredModel, description: "Provider owner: account-owner" }]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(expectedUrl);
    expect(Object.fromEntries(new Headers(readFetchOptions(fetchMock.mock.calls[0]).headers))).toEqual({ accept: "application/json", authorization: "Bearer compatible-model-list-secret" });
  });

  it("filters out non-chat NVIDIA NIM models, surfaces HTTP 410 clearly, and accepts reasoning_content in connection probe", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "NVIDIA_NIM", model: "nvidia/nemotron-nano-12b-v2-vl", apiKey: "nvapi-test-secret", enabled: true }, "usr-admin");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [
        { id: "nvidia/nv-embedqa-e5-v5" },
        { id: "nvidia/llama-3.2-nv-rerankqa-1b-v2" },
        { id: "stabilityai/stable-diffusion-3-medium" },
        { id: "nvidia/nemotron-nano-12b-v2-vl" },
        { id: "meta/llama-3.3-70b-instruct" },
      ],
    }), { status: 200 })));
    const discovered = await service.listModels(provider.id);
    expect(discovered.map((m) => m.value)).toEqual([
      "meta/llama-3.3-70b-instruct",
      "nvidia/nemotron-nano-12b-v2-vl",
    ]);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "Gone" }), { status: 410 })));
    await expect(service.test(provider.id, "usr-admin")).rejects.toThrow("Model đã ngừng phục vụ");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: null, reasoning_content: "OK" } }],
    }), { status: 200 })));
    const healthy = await service.test(provider.id, "usr-admin");
    expect(healthy.healthStatus).toBe("HEALTHY");
  });

  it.each([
    ["GEMINI", "gemini-account-visible-new"],
    ["OPENAI", "gpt-account-visible-new"],
    ["NVIDIA_NIM", "organization/account-visible-new"],
  ] as const)("accepts a newly discovered %s model without requiring a catalog release", async (providerType, model) => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: providerType, model, apiKey: "new-model-secret", enabled: true }, "usr-admin");
    expect(provider.model).toBe(model);
    expect(await service.configureTask("GRADING_ASSIST", { providerId: provider.id, model }, "usr-admin")).toEqual({ providerId: provider.id, model });
  });

  it.each([
    ["OPENAI", "bad model"],
    ["OPENAI", "../escape"],
    ["OPENAI", "a".repeat(201)],
    ["GEMINI", "gpt-4o-mini"],
  ] as const)("rejects unsafe or clearly cross-provider model identifiers for %s", async (providerType, model) => {
    const service = new AiProviderService(undefined, config);
    await expect(service.configure({ provider: providerType, model, apiKey: "invalid-model-secret", enabled: true }, "usr-admin")).rejects.toThrow("Định danh model");
  });

  it("fails explicitly when a provider model endpoint is unreachable or returns no usable IDs", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "OPENAI", model: "gpt-4o-mini", apiKey: "openai-model-list-secret", enabled: true }, "usr-admin");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(service.listModels(provider.id)).rejects.toMatchObject({ status: 503 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: "bad model" }] }), { status: 200 })));
    await expect(service.listModels(provider.id)).rejects.toMatchObject({ status: 503 });
  });

  it.each(["declared", "streamed"] as const)("rejects %s oversized provider model responses", async (responseMode) => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "OPENAI", model: "gpt-4o-mini", apiKey: "oversized-model-list-secret", enabled: true }, "usr-admin");
    const oversizedPayload = JSON.stringify({ data: [{ id: "gpt-account-model", description: "x".repeat(2 * 1024 * 1024) }] });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(oversizedPayload, {
      status: 200,
      headers: responseMode === "declared" ? { "content-length": String(Buffer.byteLength(oversizedPayload)) } : undefined,
    })));

    await expect(service.listModels(provider.id)).rejects.toMatchObject({
      status: 503,
      message: "Danh sách model từ nhà cung cấp vượt giới hạn an toàn.",
    });
  });

  it("keeps provider validation errors as actionable 400 responses", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "CUSTOM", name: "Router", model: "vision", baseUrl: "https://router.example/v1/chat/completions", apiKey: "custom-secret-9012", enabled: true }, "usr-admin");
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(JSON.stringify({ error: { message: "invalid image" } }), { status: 400 }))));

    await expect(service.test(provider.id, "usr-admin")).rejects.toMatchObject({ status: 400 });
  });

  it("uses Web Search when the course has no usable material", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "OPENAI", model: "gpt-5.4-mini", apiKey: "openai-secret-1234", enabled: true, isDefault: true }, "usr-admin");
    const questions = [
      { type: "SHORT_ANSWER", content: "HTTP là chữ viết tắt của cụm từ nào?", options: [], correctAnswers: ["Hypertext Transfer Protocol"], difficulty: 1, tags: ["http"], confidence: 0.9, warnings: [] },
      { type: "SINGLE_CHOICE", content: "Phương thức nào thường dùng để đọc tài nguyên?", options: ["GET", "POST", "PATCH", "DELETE"], correctAnswers: ["GET"], difficulty: 1, tags: ["http"], confidence: 0.9, warnings: [] },
    ];
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ output: [
      { type: "web_search_call", action: { sources: [{ title: "MDN HTTP", url: "https://developer.mozilla.org/docs/Web/HTTP" }] } },
      { type: "message", content: [{ type: "output_text", text: JSON.stringify({ questions }) }] },
    ] }), { status: 200, headers: { "content-type": "application/json" } })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await service.generateExamDraft({ providerId: provider.id, model: "gpt-4o-mini", courseName: "Lập trình web", courseDescription: "HTTP và REST", focus: "HTTP cơ bản", difficulty: 1, distribution: [{ type: "SHORT_ANSWER", count: 1 }, { type: "SINGLE_CHOICE", count: 1 }], contextMode: "AUTO", sourceFiles: [] });
    expect(result.context.mode).toBe("WEB_SEARCH");
    expect(result.model).toBe("gpt-4o-mini");
    expect(result.context.sources[0]?.url).toContain("developer.mozilla.org");
    expect(result.questions.map((item) => item.type)).toEqual(["SHORT_ANSWER", "SINGLE_CHOICE"]);
    expect(readJsonBody(fetchMock.mock.calls[0])).toMatchObject({ model: "gpt-4o-mini", tools: [{ type: "web_search" }] });
  });

  it("rejects an obvious OpenAI model override for a Gemini provider", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "gemini-secret-invalid-model", enabled: true }, "usr-admin");

    await expect(service.generateExamDraft({ providerId: provider.id, model: "gpt-4o-mini", courseName: "Lập trình web", courseDescription: "HTTP", focus: "Khái niệm HTTP cơ bản", difficulty: 1, distribution: [{ type: "SHORT_ANSWER", count: 1 }], contextMode: "WEB_SEARCH", sourceFiles: [] })).rejects.toThrow("Định danh model");
  });

  it("uses Gemini Google Search before requesting structured questions", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "gemini-secret-5678", enabled: true, isDefault: true }, "usr-admin");
    const question = { type: "SHORT_ANSWER", content: "HTTP là chữ viết tắt của cụm từ nào?", options: [], correctAnswers: ["Hypertext Transfer Protocol"], difficulty: 1, tags: ["http"], confidence: 0.92, warnings: [] };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "HTTP là giao thức tầng ứng dụng cho web." }] }, groundingMetadata: { groundingChunks: [{ web: { title: "MDN HTTP", uri: "https://developer.mozilla.org/docs/Web/HTTP" } }] } }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questions: [question] }) }] } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await service.generateExamDraft({ providerId: provider.id, courseName: "Lập trình web", courseDescription: "HTTP", focus: "Khái niệm HTTP", difficulty: 1, distribution: [{ type: "SHORT_ANSWER", count: 1 }], contextMode: "WEB_SEARCH", sourceFiles: [] });

    expect(result.provider).toBe("GEMINI");
    expect(result.context.sources).toEqual([{ title: "MDN HTTP", url: "https://developer.mozilla.org/docs/Web/HTTP" }]);
    expect(readJsonBody(fetchMock.mock.calls[0])).toMatchObject({ tools: [{ google_search: {} }] });
    expect(readJsonBody(fetchMock.mock.calls[1])).toMatchObject({ generationConfig: { responseMimeType: "application/json", responseJsonSchema: { type: "object" } } });
  });

  it("sends course materials inline to Gemini without Google Search", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "GEMINI", model: "gemini-2.5-flash", apiKey: "gemini-secret-9012", enabled: true, isDefault: true }, "usr-admin");
    const question = { type: "MULTIPLE_CHOICE", content: "Chọn các đặc điểm đúng của REST.", options: ["Stateless", "Cacheable", "Luôn dùng SOAP", "Client-server"], correctAnswers: ["Stateless", "Cacheable", "Client-server"], difficulty: 2, tags: ["rest"], confidence: 0.96, warnings: [] };
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questions: [question] }) }] } }] }), { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);

    const result = await service.generateExamDraft({ providerId: provider.id, courseName: "Lập trình web", courseDescription: "REST API", focus: "Ràng buộc REST", difficulty: 2, distribution: [{ type: "MULTIPLE_CHOICE", count: 1 }], contextMode: "COURSE_MATERIALS", sourceFiles: [{ id: "mat-gemini", name: "rest.pdf", mimeType: "application/pdf", buffer: Buffer.from("pdf") }] });

    const body = readJsonBody(fetchMock.mock.calls[0]);
    expect(result.context).toMatchObject({ mode: "COURSE_MATERIALS", materialIds: ["mat-gemini"] });
    expect(JSON.stringify(body)).toContain('"inline_data":{"mime_type":"application/pdf"');
    expect(body).not.toHaveProperty("tools");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uploads course files temporarily and does not enable Web Search", async () => {
    const service = new AiProviderService(undefined, config);
    const provider = await service.configure({ provider: "OPENAI", model: "gpt-5.4-mini", apiKey: "openai-secret-5678", enabled: true, isDefault: true }, "usr-admin");
    const question = { type: "MULTIPLE_CHOICE", content: "Chọn các đặc điểm đúng của REST.", options: ["Stateless", "Cacheable", "Luôn dùng SOAP", "Client-server"], correctAnswers: ["Stateless", "Cacheable", "Client-server"], difficulty: 2, tags: ["rest"], confidence: 0.96, warnings: [] };
    const fetchMock = vi.fn((url: string, options?: RequestInit) => {
      if (url.endsWith("/files") && options?.method === "POST") return Promise.resolve(new Response(JSON.stringify({ id: "file-course-1" }), { status: 200 }));
      if (url.includes("/files/file-course-1") && options?.method === "DELETE") return Promise.resolve(new Response(JSON.stringify({ deleted: true }), { status: 200 }));
      return Promise.resolve(new Response(JSON.stringify({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ questions: [question] }) }] }] }), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await service.generateExamDraft({ providerId: provider.id, courseName: "Lập trình web", courseDescription: "REST API", focus: "Ràng buộc REST", difficulty: 2, distribution: [{ type: "MULTIPLE_CHOICE", count: 1 }], contextMode: "AUTO", sourceFiles: [{ id: "mat-1", name: "rest.pdf", mimeType: "application/pdf", buffer: Buffer.from("pdf") }] });
    expect(result.context).toMatchObject({ mode: "COURSE_MATERIALS", materialIds: ["mat-1"], materialNames: ["rest.pdf"] });
    const responseCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/responses"));
    const responseBody = readJsonBody(responseCall);
    expect(readResponseInputContent(responseBody)).toContainEqual({ type: "input_file", file_id: "file-course-1" });
    expect(responseBody).not.toHaveProperty("tools");
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/files/file-course-1"), expect.objectContaining({ method: "DELETE" }));
  });

  it("hỗ trợ lưu nhiều API key cho cùng một nhà cung cấp, che khóa an toàn và tự động chuyển dự phòng khi gặp lỗi 429", async () => {
    const service = new AiProviderService(undefined, config);
    const configured = await service.configure(
      {
        provider: "GEMINI",
        model: "gemini-2.5-flash",
        enabled: true,
        isDefault: true,
        apiKeys: [
          { label: "Key chính", apiKey: "gemini-primary-1111" },
          { label: "Key dự phòng 1", apiKey: "gemini-backup-2222" },
          { label: "Key dự phòng 2", apiKey: "gemini-backup-3333" },
        ],
      },
      "usr-admin",
    );

    expect(configured.apiKeyCount).toBe(3);
    expect(configured.maskedApiKey).toBe("••••••••1111");
    expect(configured.apiKeySlots).toEqual([
      expect.objectContaining({ label: "Key chính", maskedKey: "••••••••1111" }),
      expect.objectContaining({ label: "Key dự phòng 1", maskedKey: "••••••••2222" }),
      expect.objectContaining({ label: "Key dự phòng 2", maskedKey: "••••••••3333" }),
    ]);
    expect(JSON.stringify(configured)).not.toContain("gemini-primary-1111");
    expect(JSON.stringify(configured)).not.toContain("gemini-backup-2222");

    // Giữ nguyên key thứ 1 và thứ 3 khi không nhập lại chuỗi bí mật, đồng thời xóa key thứ 2
    const updated = await service.configure(
      {
        id: configured.id,
        provider: "GEMINI",
        model: "gemini-2.5-flash",
        enabled: true,
        apiKeys: [
          { id: configured.apiKeySlots![0]!.id, label: "Key chính đã giữ" },
          { id: configured.apiKeySlots![2]!.id, label: "Key dự phòng giữ lại" },
        ],
      },
      "usr-admin",
    );
    expect(updated.apiKeyCount).toBe(2);
    expect(updated.apiKeySlots?.map((s) => s.maskedKey)).toEqual(["••••••••1111", "••••••••3333"]);

    // Khi key đầu bị hết hạn mức (429), hệ thống tự động chuyển sang key thứ hai để hoàn thành quét đề
    await service.configureTask("SCAN_IMAGE", { providerId: updated.id, model: "gemini-2.5-flash" }, "usr-admin");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        questions: [
                          {
                            type: "SINGLE_CHOICE",
                            content: "Kết quả của 5 + 5 là bao nhiêu?",
                            options: ["10", "12"],
                            correctAnswers: ["10"],
                            difficulty: 1,
                            tags: ["toán"],
                            confidence: 0.95,
                            warnings: [],
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const scanResult = await service.scanImage({
      providerId: updated.id,
      fileName: "de.png",
      mimeType: "image/png",
      buffer: Buffer.from("img"),
    });
    expect(scanResult.questions).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstHeaders = new Headers(readFetchOptions(fetchMock.mock.calls[0]).headers);
    const secondHeaders = new Headers(readFetchOptions(fetchMock.mock.calls[1]).headers);
    expect(firstHeaders.get("x-goog-api-key")).toBe("gemini-primary-1111");
    expect(secondHeaders.get("x-goog-api-key")).toBe("gemini-backup-3333");
  });

  it("chuyển dự phòng sang API key khỏe mạnh khi kiểm tra kết nối Gemini (bỏ qua phần thought và tạm nghỉ key 429/API_KEY_INVALID)", async () => {
    const service = new AiProviderService(undefined, config);
    const configured = await service.configure(
      {
        provider: "GEMINI",
        model: "gemini-2.5-flash",
        enabled: true,
        isDefault: true,
        apiKeys: [
          { label: "Key hết quota", apiKey: "gemini-dead-key-1111" },
          { label: "Key sai", apiKey: "gemini-invalid-2222" },
          { label: "Key sống", apiKey: "gemini-healthy-3333" },
        ],
      },
      "usr-admin",
    );

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Quota exceeded" } }),
          { status: 429, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 400, status: "INVALID_ARGUMENT", message: "API key not valid. Please pass a valid API key." } }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: "STOP",
                content: {
                  parts: [
                    { thought: true, text: "Internal reasoning trace" },
                    { text: "OK" },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: "STOP",
                content: { parts: [{ text: "OK" }] },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const tested = await service.test(configured.id, "usr-admin");
    expect(tested.healthStatus).toBe("HEALTHY");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const probeBody = readJsonBody(fetchMock.mock.calls[2]);
    expect(probeBody).toMatchObject({
      generationConfig: { temperature: 0, maxOutputTokens: 256 },
    });

    // Lần gọi kế tiếp ưu tiên ngay Key sống vì 2 key lỗi đang trong thời gian tạm nghỉ (cooldown)
    const testedAgain = await service.test(configured.id, "usr-admin");
    expect(testedAgain.healthStatus).toBe("HEALTHY");
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const fourthHeaders = new Headers(readFetchOptions(fetchMock.mock.calls[3]).headers);
    expect(fourthHeaders.get("x-goog-api-key")).toBe("gemini-healthy-3333");
  });

  it("bảo toàn ký hiệu LaTeX đơn gạch chéo (\\frac, \\text, \\sqrt) trong JSON phản hồi và tự thử lại khi answerDirectDocumentFile gặp 503 tạm thời", async () => {
    const service = new AiProviderService(undefined, config);
    const configured = await service.configure(
      {
        provider: "GEMINI",
        model: "gemini-2.5-flash",
        enabled: true,
        isDefault: true,
        apiKey: "gemini-latex-direct-key",
      },
      "usr-admin",
    );
    await service.configureTask("DOCUMENT_QA", { providerId: configured.id, model: "gemini-2.5-flash" }, "usr-admin");

    // Giả lập JSON thô từ LLM chứa \frac và \text chỉ có 1 dấu backslash (nếu JSON.parse trực tiếp sẽ bị biến thành \x0c và \t).
    const rawUnescapedLatexJson = String.raw`{
      "answer": "Phép cộng phân số ($\frac{3}{8} + \frac{2}{8}$) và đổi đơn vị ($5\text{m}7\text{cm}$) cùng căn bậc hai ($\sqrt{16} = 4$).",
      "insufficientContext": false,
      "citations": [
        { "page": 1, "excerpt": "Bài 3: Tính 3/8 + 2/8. Bài 4: Đổi 5m 7cm ra cm." }
      ],
      "followUpOptions": [
        { "label": "Xem chi tiết Câu 3", "prompt": "Giải thích quy tắc cộng hai phân số cùng mẫu số ở Câu 3." },
        { "label": "Xem chi tiết Câu 4", "prompt": "Cách đổi 5m 7cm sang đơn vị xăng-ti-mét như thế nào?" },
        { "label": "Xem chi tiết Câu 5", "prompt": "Công thức tính diện tích hình chữ nhật trong phiếu là gì?" }
      ]
    }`;

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: "STOP",
                content: { parts: [{ text: rawUnescapedLatexJson }] },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await service.answerDirectDocumentFile({
      file: {
        name: "Phieu-toan-lop-4.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4 sample", "latin1"),
      },
      question: "Tóm tắt nội dung cốt lõi của phiếu bài tập này.",
      maxPageHint: 5,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.answer).toContain(String.raw`$\frac{3}{8} + \frac{2}{8}$`);
    expect(result.answer).toContain(String.raw`$5\text{m}7\text{cm}$`);
    expect(result.answer).toContain(String.raw`$\sqrt{16} = 4$`);
    expect(result.answer).not.toContain("\u000c");
    expect(result.answer).not.toContain("\t");
    expect(result.citations).toEqual([
      {
        id: "direct-p1-1",
        page: 1,
        text: "Bài 3: Tính 3/8 + 2/8. Bài 4: Đổi 5m 7cm ra cm.",
      },
    ]);
    expect(result.followUpOptions).toHaveLength(3);
  });

  it("truyền trực tiếp file_data.file_uri cho bài giảng YouTube công khai trong answerDirectDocumentFile", async () => {
    const service = new AiProviderService(undefined, config);
    const configured = await service.configure(
      {
        provider: "GEMINI",
        model: "gemini-2.5-flash",
        enabled: true,
        isDefault: true,
        apiKey: "gemini-youtube-lecture-key",
      },
      "usr-admin",
    );
    await service.configureTask("DOCUMENT_QA", { providerId: configured.id, model: "gemini-2.5-flash" }, "usr-admin");

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      answer: "Bài giảng giải thích định nghĩa giới hạn dãy số và quy tắc kẹp.",
                      insufficientContext: false,
                      citations: [
                        { page: 1, excerpt: "[01:20] Định nghĩa giới hạn hữu hạn của dãy số." },
                        { page: 2, excerpt: "[06:45] Ví dụ áp dụng định lý kẹp cho dãy lượng giác." },
                      ],
                      followUpOptions: [
                        { label: "Điều kiện áp dụng định lý kẹp", prompt: "Khi nào áp dụng được định lý kẹp ở phút 06:45?" },
                        { label: "Ví dụ minh họa ở đầu video", prompt: "Phân tích lại ví dụ mở đầu ở phút 01:20." },
                        { label: "Tóm tắt công thức giới hạn cơ bản", prompt: "Bài giảng nêu các giới hạn cơ bản nào?" },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const youtubeUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    const result = await service.answerDirectDocumentFile({
      youtubeUrl,
      question: "Tóm tắt nội dung cốt lõi của bài giảng video này.",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sentBody = readJsonBody(fetchMock.mock.calls[0]) as {
      contents?: Array<{ parts?: Array<{ file_data?: { mime_type?: string; file_uri?: string } }> }>;
    };
    expect(sentBody.contents?.[0]?.parts?.[0]?.file_data).toEqual({
      mime_type: "video/mp4",
      file_uri: youtubeUrl,
    });
    expect(result.citations).toHaveLength(2);
    expect(result.citations[0]?.text).toContain("[01:20]");
    expect(result.followUpOptions).toHaveLength(3);
  });

  it("ưu tiên cấu hình model LECTURE_QA độc lập và tự kế thừa DOCUMENT_QA khi chưa gán riêng", async () => {
    const service = new AiProviderService(undefined, config);
    const gemini = await service.configure(
      {
        provider: "GEMINI",
        model: "gemini-2.5-flash",
        enabled: true,
        isDefault: true,
        apiKey: "gemini-lecture-routing-key",
      },
      "usr-admin",
    );

    await service.configureTask(
      "DOCUMENT_QA",
      { providerId: gemini.id, model: "gemini-2.5-flash" },
      "usr-admin",
    );
    await expect(service.resolveTask("LECTURE_QA")).resolves.toEqual({
      providerId: gemini.id,
      model: "gemini-2.5-flash",
    });

    await service.configureTask(
      "LECTURE_QA",
      { providerId: gemini.id, model: "gemini-2.5-pro" },
      "usr-admin",
    );
    await expect(service.resolveTask("LECTURE_QA")).resolves.toEqual({
      providerId: gemini.id,
      model: "gemini-2.5-pro",
    });
    const configs = await service.getTaskConfigs();
    expect(configs.LECTURE_QA).toEqual({
      providerId: gemini.id,
      model: "gemini-2.5-pro",
    });
  });

  it("không yêu cầu sinh followUpOptions trong prompt và JSON schema khi hỏi câu tự gõ ở tài liệu và gia sư đề thi", async () => {
    const service = new AiProviderService(undefined, config);
    const gemini = await service.configure(
      {
        provider: "GEMINI",
        model: "gemini-2.5-flash",
        enabled: true,
        isDefault: true,
        apiKey: "gemini-custom-qa-key",
      },
      "usr-admin",
    );
    await service.configureTask(
      "DOCUMENT_QA",
      { providerId: gemini.id, model: "gemini-2.5-flash" },
      "usr-admin",
    );
    await service.configureTask(
      "TUTOR_ASSIST",
      { providerId: gemini.id, model: "gemini-2.5-flash" },
      "usr-admin",
    );

    const capturedPayloads: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn().mockImplementation((_url: string, init?: { body?: string }) => {
      const payload = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      capturedPayloads.push(payload);
      const isExamTutor = capturedPayloads.length === 2;
      const responseText = isExamTutor
        ? JSON.stringify({
            guidingSteps: "Hãy kiểm tra lại điều kiện xác định của phân thức.",
            followUpQuestion: "Mẫu số cần thỏa điều kiện gì để phân thức có nghĩa?",
          })
        : JSON.stringify({
            answer: "Đạo hàm đo tốc độ biến thiên tức thời.",
            insufficientContext: false,
            citationIds: ["chunk-1"],
          });
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            candidates: [{ content: { parts: [{ text: responseText }] } }],
          }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const matResult = await service.answerMaterialConversation({
      question: "Giải thích nhanh giúp tôi định nghĩa đạo hàm.",
      chunks: [
        {
          id: "chunk-1",
          materialId: "mat-1",
          version: 1,
          checksum: "sha256-doc",
          name: "doc.pdf",
          page: 1,
          start: 0,
          end: 49,
          text: "Đạo hàm đo tốc độ biến thiên tức thời của hàm số.",
        },
      ],
      includeFollowUps: false,
    });
    expect(matResult.followUpOptions).toEqual([]);

    const examResult = await service.guideExamQuestion({
      questionType: "SINGLE_CHOICE",
      questionContent: "Tìm tập xác định của y = 1/(x - 2).",
      optionTexts: ["R \\ {2}", "R"],
      history: [],
      studentPrompt: "Em chưa rõ bước đặt điều kiện.",
      isPresetSharedCache: false,
    });
    expect(examResult.followUpOptions).toEqual([]);

    for (const payload of capturedPayloads) {
      const genConfig = payload.generationConfig as {
        responseJsonSchema?: { required?: string[]; properties?: Record<string, unknown> };
      };
      expect(genConfig.responseJsonSchema?.required).not.toContain("followUpOptions");
      expect(genConfig.responseJsonSchema?.properties).not.toHaveProperty("followUpOptions");
      const sysInstruction = (
        payload.systemInstruction as { parts?: Array<{ text?: string }> }
      ).parts?.[0]?.text;
      expect(sysInstruction).toContain("Do NOT generate followUpOptions");
    }
  });
});
