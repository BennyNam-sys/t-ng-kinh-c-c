
import type { BuildPromptParams } from "./gemini";
import { buildUserPrompt } from "./gemini";

const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export async function* streamTranslateWithGroq(
  params: BuildPromptParams
): AsyncGenerator<string, void, unknown> {
  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL;

  if (!apiKey) {
    throw new Error("Thiếu GROQ_API_KEY trong .env.local");
  }

  if (!model) {
    throw new Error("Thiếu GROQ_MODEL trong .env.local");
  }

  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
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
    throw new Error(`Groq API ${response.status}: ${errorText}`);
  }

  if (!response.body) {
    throw new Error("Groq không trả về dữ liệu streaming.");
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
    throw new Error("Groq trả về nội dung rỗng.");
  }
}
