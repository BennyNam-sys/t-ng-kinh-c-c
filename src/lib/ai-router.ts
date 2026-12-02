
import type { BuildPromptParams } from "./gemini";
import { streamTranslateChunk } from "./gemini";

export type AIProvider = "Gemini";

export async function* streamTranslateAuto(
  params: BuildPromptParams
): AsyncGenerator<string, void, unknown> {
  let output = "";

  try {
    for await (const delta of streamTranslateChunk(params)) {
      output += delta;
    }

    if (!output.trim()) {
      throw new Error("Gemini trả về nội dung rỗng.");
    }

    yield output;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi không xác định";

    throw new Error("Gemini không thể dịch: " + message);
  }
}
