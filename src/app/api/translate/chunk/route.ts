import { createClient } from "@/lib/supabase/server";
import { streamTranslateAuto } from "@/lib/ai-router";
import { parseGeminiOutput } from "@/lib/parser";
export const maxDuration = 60;
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(JSON.stringify({ error: "ChÆ°a Ä‘Äƒng nháº­p" }), { status: 401 });
  const body = await request.json().catch(() => null);
  const chunkId = body?.chunkId;
  if (!chunkId || typeof chunkId !== "string") return new Response(JSON.stringify({ error: "Thiáº¿u chunkId há»£p lá»‡" }), { status: 400 });
  const { data: chunk, error: chunkErr } = await supabase.from("chunks").select("*, chapters!inner(id, story_id, suggestions, stories!inner(id, genre))").eq("id", chunkId).single();
  if (chunkErr || !chunk) return new Response(JSON.stringify({ error: "KhÃ´ng tÃ¬m tháº¥y pháº§n vÄƒn báº£n cáº§n dá»‹ch" }), { status: 404 });
  const chapterData = Array.isArray(chunk.chapters) ? chunk.chapters[0] : chunk.chapters;
  const storyData = Array.isArray(chapterData.stories) ? chapterData.stories[0] : chapterData.stories;
  const [settingsRes, glossaryRes, addressRes, prevChunkRes] = await Promise.all([
    supabase.from("app_settings").select("value").eq("key", "translate_system_prompt").maybeSingle(),
    supabase.from("glossary_entries").select("source_name, target_name, type, note").eq("story_id", storyData.id),
    supabase.from("address_terms").select("from_char, to_char, form").eq("story_id", storyData.id),
    chunk.idx > 0 ? supabase.from("chunks").select("translated_text").eq("chapter_id", chapterData.id).eq("idx", chunk.idx - 1).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const systemPrompt = settingsRes.data?.value || "Báº¡n lÃ  dá»‹ch giáº£ tiá»ƒu thuyáº¿t máº¡ng Trung Quá»‘c sang tiáº¿ng Viá»‡t mÆ°á»£t mÃ , chuáº©n xÃ¡c.";
  let previousContext = "";
  if (prevChunkRes.data?.translated_text) {
    previousContext = prevChunkRes.data.translated_text.split(/\n+/).map((p: string) => p.trim()).filter(Boolean).slice(-3).join("\n\n");
  }
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let fullRawOutput = "";
      try {
        for await (const delta of streamTranslateAuto({
          systemPrompt, genre: storyData.genre, glossary: glossaryRes.data || [], addressTerms: addressRes.data || [], previousContext, sourceChunk: chunk.source_text,
        })) {
          fullRawOutput += delta;
          controller.enqueue(encoder.encode(delta));
        }
        const parsed = parseGeminiOutput(fullRawOutput);
        await supabase.from("chunks").update({ translated_text: parsed.translatedText, status: "done", error_message: null }).eq("id", chunk.id);
        if (parsed.newNames.length > 0 || parsed.newAddressTerms.length > 0) {
          const currentSuggestions = chapterData.suggestions || { names: [], address_terms: [] };
          const mergedNames = [...(Array.isArray(currentSuggestions.names) ? currentSuggestions.names : [])];
          for (const item of parsed.newNames) {
            if (!mergedNames.some((n) => n.source_name === item.source_name)) mergedNames.push(item);
          }
          const mergedTerms = [...(Array.isArray(currentSuggestions.address_terms) ? currentSuggestions.address_terms : [])];
          for (const term of parsed.newAddressTerms) {
            if (!mergedTerms.some((t) => t.from_char === term.from_char && t.to_char === term.to_char)) mergedTerms.push(term);
          }
          await supabase.from("chapters").update({ suggestions: { names: mergedNames, address_terms: mergedTerms } }).eq("id", chapterData.id);
        }
        controller.close();
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Lá»—i khÃ´ng xÃ¡c Ä‘á»‹nh khi dá»‹ch pháº§n nÃ y.";
        await supabase.from("chunks").update({ status: "error", error_message: errorMessage }).eq("id", chunk.id);
        controller.enqueue(encoder.encode("\n\n[__CHUNK_ERROR__]" + errorMessage));
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache, no-transform" } });
}


