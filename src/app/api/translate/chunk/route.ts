
import { createClient } from "@/lib/supabase/server";
import { streamTranslateAuto } from "@/lib/ai-router";
import { parseGeminiOutput } from "@/lib/parser";

export const maxDuration = 60;

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response(
      JSON.stringify({ error: "Chưa đăng nhập" }),
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => null);
  const chunkId = body?.chunkId;
  const suppliedContext = body?.translationContext;

  if (!chunkId || typeof chunkId !== "string") {
    return new Response(
      JSON.stringify({ error: "Thiếu chunkId hợp lệ" }),
      { status: 400 }
    );
  }

  const { data: chunk, error: chunkErr } = await supabase
    .from("chunks")
    .select(
      "*, chapters!inner(id, story_id, suggestions, stories!inner(id, genre))"
    )
    .eq("id", chunkId)
    .single();

  if (chunkErr || !chunk) {
    return new Response(
      JSON.stringify({ error: "Không tìm thấy phần văn bản cần dịch" }),
      { status: 404 }
    );
  }

  const chapterData = Array.isArray(chunk.chapters)
    ? chunk.chapters[0]
    : chunk.chapters;

  const storyData = Array.isArray(chapterData.stories)
    ? chapterData.stories[0]
    : chapterData.stories;

  let systemPrompt: string;
  let genre: string;
  let glossary: {
    source_name: string;
    target_name: string;
    type: string;
    note?: string;
  }[];
  let addressTerms: {
    from_char: string;
    to_char: string;
    form: string;
  }[];

  if (
    suppliedContext &&
    typeof suppliedContext.systemPrompt === "string" &&
    Array.isArray(suppliedContext.glossary) &&
    Array.isArray(suppliedContext.addressTerms)
  ) {
    systemPrompt = suppliedContext.systemPrompt;
    genre = suppliedContext.genre || storyData.genre || "";
    glossary = suppliedContext.glossary.map((item: any) => ({
  ...item,
  note: item.note ?? undefined,
}));
    addressTerms = suppliedContext.addressTerms;
  } else {
    const [settingsRes, glossaryRes, addressRes] = await Promise.all([
      supabase
        .from("app_settings")
        .select("value")
        .eq("key", "translate_system_prompt")
        .maybeSingle(),

      supabase
        .from("glossary_entries")
        .select("source_name, target_name, type, note")
        .eq("story_id", storyData.id),

      supabase
        .from("address_terms")
        .select("from_char, to_char, form")
        .eq("story_id", storyData.id),
    ]);

    systemPrompt =
      settingsRes.data?.value ||
      "Bạn là dịch giả tiểu thuyết mạng Trung Quốc sang tiếng Việt mượt mà, chuẩn xác.";

    genre = storyData.genre || "";
    glossary = (glossaryRes.data || []).map((item) => ({
  ...item,
  note: item.note ?? undefined,
}));
    addressTerms = addressRes.data || [];
  }

  const prevChunkRes =
    chunk.idx > 0
      ? await supabase
          .from("chunks")
          .select("translated_text")
          .eq("chapter_id", chapterData.id)
          .eq("idx", chunk.idx - 1)
          .maybeSingle()
      : { data: null };

  let previousContext = "";

  if (prevChunkRes.data?.translated_text) {
    previousContext = prevChunkRes.data.translated_text
      .split(/\n+/)
      .map((p: string) => p.trim())
      .filter(Boolean)
      .slice(-3)
      .join("\n\n");
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let fullRawOutput = "";

      try {
        for await (const delta of streamTranslateAuto({
          systemPrompt,
          genre,
          glossary,
          addressTerms,
          previousContext,
          sourceChunk: chunk.source_text,
        })) {
          fullRawOutput += delta;
          controller.enqueue(encoder.encode(delta));
        }

        const parsed = parseGeminiOutput(fullRawOutput);

        await supabase
          .from("chunks")
          .update({
            translated_text: parsed.translatedText,
            status: "done",
            error_message: null,
          })
          .eq("id", chunk.id);

        if (
          parsed.newNames.length > 0 ||
          parsed.newAddressTerms.length > 0
        ) {
          const currentSuggestions = chapterData.suggestions || {
            names: [],
            address_terms: [],
          };

          const mergedNames = [
            ...(Array.isArray(currentSuggestions.names)
              ? currentSuggestions.names
              : []),
          ];

          for (const item of parsed.newNames) {
            if (
              !mergedNames.some(
                (n: { source_name: string }) =>
                  n.source_name === item.source_name
              )
            ) {
              mergedNames.push(item);
            }
          }

          const mergedTerms = [
            ...(Array.isArray(currentSuggestions.address_terms)
              ? currentSuggestions.address_terms
              : []),
          ];

          for (const term of parsed.newAddressTerms) {
            if (
              !mergedTerms.some(
                (t: { from_char: string; to_char: string }) =>
                  t.from_char === term.from_char &&
                  t.to_char === term.to_char
              )
            ) {
              mergedTerms.push(term);
            }
          }

          await supabase
            .from("chapters")
            .update({
              suggestions: {
                names: mergedNames,
                address_terms: mergedTerms,
              },
            })
            .eq("id", chapterData.id);
        }

        controller.close();
      } catch (err) {
        const errorMessage =
          err instanceof Error
            ? err.message
            : "Lỗi không xác định khi dịch phần này.";

        await supabase
          .from("chunks")
          .update({
            status: "error",
            error_message: errorMessage,
          })
          .eq("id", chunk.id);

        controller.enqueue(
          encoder.encode("\n\n[__CHUNK_ERROR__]" + errorMessage)
        );

        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
