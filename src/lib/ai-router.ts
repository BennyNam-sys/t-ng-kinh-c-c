
import type { BuildPromptParams } from "./gemini";
import { streamTranslateChunk } from "./gemini";
import { streamTranslateWithGroq } from "./groq";
import { streamTranslateWithOpenRouter } from "./openrouter";

export type AIProvider = "Gemini" | "Groq" | "OpenRouter";

const providers: {
  name: AIProvider;
  run: (params: BuildPromptParams) => AsyncGenerator<string, void, unknown>;
}[] = [
  { name: "Gemini", run: streamTranslateChunk },
  { name: "Groq", run: streamTranslateWithGroq },
  { name: "OpenRouter", run: streamTranslateWithOpenRouter },
];

function isFallbackError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

  if (
    message.includes("safety") ||
    message.includes("bộ lọc an toàn") ||
    message.includes("prohibited_content")
  ) {
    return false;
  }

  return true;
}

export async function* streamTranslateAuto(
  params: BuildPromptParams
): AsyncGenerator<string, void, unknown> {
  const errors: string[] = [];

  for (const provider of providers) {
    let output = "";

    try {
      for await (const delta of provider.run(params)) {
        output += delta;
      }

      if (!output.trim()) {
        throw new Error("AI trả về nội dung rỗng.");
      }

      // Chỉ xuất bản dịch sau khi nhà cung cấp hoàn thành thành công.
      yield output;
      return;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Lỗi không xác định";

      errors.push(`${provider.name}: ${message}`);

      if (!isFallbackError(error)) {
        throw error;
      }
    }
  }

  throw new Error(
    "Tất cả AI đều không thể dịch:\n" + errors.join("\n")
  );
}
