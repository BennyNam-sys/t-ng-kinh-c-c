
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { splitTextIntoChunks } from "@/lib/chunker";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ storyId: string; chapterId: string }> }
) {
  const { storyId, chapterId } = await params;
  const supabase = await createClient();

  const body = await request.json().catch(() => ({}));
  const forceReset = Boolean(body.forceReset);

  const { data: chapter, error: chError } = await supabase
    .from("chapters")
    .select("id, source_text, stories!inner(id, genre)")
    .eq("id", chapterId)
    .eq("story_id", storyId)
    .single();

  if (chError || !chapter) {
    return NextResponse.json(
      { error: "Không tìm thấy chương" },
      { status: 404 }
    );
  }

  const storyData = Array.isArray(chapter.stories)
    ? chapter.stories[0]
    : chapter.stories;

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

  const translationContext = {
    systemPrompt:
      settingsRes.data?.value ||
      "Bạn là dịch giả tiểu thuyết mạng Trung Quốc sang tiếng Việt mượt mà, chuẩn xác.",
    genre: storyData.genre,
    glossary: glossaryRes.data || [],
    addressTerms: addressRes.data || [],
  };

  if (!forceReset) {
    const { data: existingChunks } = await supabase
      .from("chunks")
      .select("*")
      .eq("chapter_id", chapterId)
      .order("idx", { ascending: true });

    if (existingChunks && existingChunks.length > 0) {
      await supabase
        .from("chapters")
        .update({ status: "translating" })
        .eq("id", chapterId);

      return NextResponse.json({
        chunks: existingChunks,
        translationContext,
      });
    }
  }

  await supabase.from("chunks").delete().eq("chapter_id", chapterId);

  const pieces = splitTextIntoChunks(chapter.source_text);

  if (pieces.length === 0) {
    return NextResponse.json(
      { error: "Văn bản gốc trống." },
      { status: 400 }
    );
  }

  const chunkRows = pieces.map((text, index) => ({
    chapter_id: chapterId,
    idx: index,
    source_text: text,
    translated_text: "",
    status: "pending",
    error_message: null,
  }));

  const { data: insertedChunks, error: insError } = await supabase
    .from("chunks")
    .insert(chunkRows)
    .select()
    .order("idx", { ascending: true });

  if (insError) {
    return NextResponse.json(
      { error: insError.message },
      { status: 500 }
    );
  }

  await supabase
    .from("chapters")
    .update({
      status: "translating",
      suggestions: { names: [], address_terms: [] },
    })
    .eq("id", chapterId);

  return NextResponse.json({
    chunks: insertedChunks,
    translationContext,
  });
}
