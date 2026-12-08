import { GoogleGenAI, HarmBlockThreshold, HarmCategory } from "@google/genai";
export interface GlossaryItemInput { source_name: string; target_name: string; type: string; note?: string; }
export interface AddressTermInput { from_char: string; to_char: string; form: string; }
export interface BuildPromptParams {
  systemPrompt: string; genre: string; glossary: GlossaryItemInput[];
  addressTerms: AddressTermInput[]; previousContext?: string; sourceChunk: string;
}
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Thiếu cấu hình GEMINI_API_KEY trên máy chủ.");
  return new GoogleGenAI({ apiKey });
}
export function getGeminiModelName(): string {
  const model = process.env.GEMINI_MODEL;
  if (!model) throw new Error("Thiếu cấu hình GEMINI_MODEL trong biến môi trường.");
  return model;
}
const PERMISSIVE_SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
];
export function buildUserPrompt(params: BuildPromptParams): string {
  const blocks: string[] = [];
  blocks.push("[THỂ LOẠI]\n" + params.genre);
  if (params.glossary.length > 0) {
    blocks.push("[BẢNG TÊN ĐÃ CHỐT]\n" + params.glossary.map((g) => "- " + g.source_name + " = " + g.target_name + " (" + g.type + ")" + (g.note ? " : " + g.note : "")).join("\n"));
  } else {
    blocks.push("[BẢNG TÊN ĐÃ CHỐT]\n(Chưa có)");
  }
  if (params.addressTerms.length > 0) {
    blocks.push("[BẢNG XƯNG HÔ]\n" + params.addressTerms.map((a) => "- " + a.from_char + " -> " + a.to_char + ": " + a.form).join("\n"));
  } else {
    blocks.push("[BẢNG XƯNG HÔ]\n(Chưa có)");
  }
  if (params.previousContext && params.previousContext.trim().length > 0) {
    blocks.push("[NGỮ CẢNH ĐOẠN TRƯỚC (CHỈ THAM KHẢO MẠCH VĂN, TUYỆT ĐỐI KHÔNG DỊCH LẠI)]\n" + params.previousContext.trim());
  }
  blocks.push("[VĂN BẢN]\n" + params.sourceChunk.trim());
  return blocks.join("\n\n");
}
function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("429") || msg.includes("500") || msg.includes("502") || msg.includes("503") || msg.includes("504") ||
    msg.toLowerCase().includes("rate limit") || msg.toLowerCase().includes("overloaded") || msg.toLowerCase().includes("fetch failed");
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));


export async function* streamTranslateChunk(
  params: BuildPromptParams,
  maxRetries = 3
): AsyncGenerator<string, void, unknown> {
  const ai = getGeminiClient();
  const primaryModel = getGeminiModelName();

  // Model chính và model dự phòng
  const models = [
    ...new Set([
      primaryModel,
      "gemini-3.1-flash-lite",
    ]),
  ];

  const userContent = buildUserPrompt(params);
  const errors: string[] = [];

  for (const model of models) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const responseStream = await ai.models.generateContentStream({
          model,
          contents: userContent,
          config: {
            systemInstruction: params.systemPrompt,
            safetySettings: PERMISSIVE_SAFETY_SETTINGS,
            temperature: 0.7,
          },
        });

        let attemptOutput = "";

        for await (const chunk of responseStream) {
          const finishReason = chunk.candidates?.[0]?.finishReason;

          if (
            finishReason === "SAFETY" ||
            finishReason === "PROHIBITED_CONTENT"
          ) {
            throw new Error(
              "Nội dung bị bộ lọc an toàn của Gemini chặn (" +
                finishReason +
                ")."
            );
          }

          if (chunk.text) {
            attemptOutput += chunk.text;
          }
        }

        if (!attemptOutput.trim()) {
          throw new Error("Gemini trả về phản hồi rỗng.");
        }

        yield attemptOutput;
        return;
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : "Lỗi không xác định từ Gemini API";

        if (
          msg.includes("bộ lọc an toàn") ||
          msg.includes("SAFETY") ||
          msg.includes("PROHIBITED_CONTENT")
        ) {
          throw error;
        }

        if (!isRetryableError(error)) {
          throw new Error(
            "Model " + model + " gặp lỗi không thể thử lại: " + msg
          );
        }

        errors.push(model + " (lần " + attempt + "): " + msg);

        if (attempt < maxRetries) {
          const waitTime = 3000 * Math.pow(2, attempt - 1);
          await sleep(waitTime);
        }
      }
    }
  }

  throw new Error(
    "Tất cả model Gemini đều không thể dịch sau khi thử lại. " +
      errors.join(" | ")
  );
}

