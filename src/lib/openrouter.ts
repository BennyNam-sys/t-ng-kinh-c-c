
import type { BuildPromptParams } from "./gemini";
import { buildUserPrompt } from "./gemini";

export async function* streamTranslateWithOpenRouter(
  params: BuildPromptParams
): AsyncGenerator<string, void, unknown> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL || "openrouter/free";

  if (!apiKey) {
    throw new Error("Thiếu OPENROUTER_API_KEY trong .env.local");
  }

  const response = await fetch(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Tang Kinh Cac",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: buildUserPrompt(params) },
        ],
        temperature: 0.7,
        stream: true,
      }),
      signal: AbortSignal.timeout(55000),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenRouter API ${response.status}: ${errorText}`);
  }

  if (!response.body) {
    throw new Error("OpenRouter không trả về dữ liệu streaming.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let yieldedAny = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;

        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") continue;

        const parsed = JSON.parse(data);
        const content = parsed.choices?.[0]?.delta?.content;

        if (typeof content === "string" && content.length > 0) {
          yieldedAny = true;
          yield content;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!yieldedAny) {
    throw new Error("OpenRouter trả về nội dung rỗng.");
  }
}
