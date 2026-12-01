import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export async function POST(_request: Request, { params }: { params: Promise<{ storyId: string; chapterId: string }> }) {
  const { storyId, chapterId } = await params;
  const supabase = await createClient();
  const { data: chunks, error } = await supabase.from("chunks").select("*").eq("chapter_id", chapterId).order("idx", { ascending: true });
  if (error || !chunks || chunks.length === 0) return NextResponse.json({ error: "Không tìm thấy dữ liệu các phần đã dịch." }, { status: 400 });
  const hasError = chunks.some((c) => c.status === "error");
  const allDone = chunks.every((c) => c.status === "done");
  const mergedText = chunks.map((c) => c.translated_text.trim()).filter(Boolean).join("\n\n");
  const nextStatus = allDone ? "done" : hasError ? "error" : "translating";
  const { data: updatedChapter, error: updError } = await supabase.from("chapters").update({ translated_text: mergedText, status: nextStatus }).eq("id", chapterId).eq("story_id", storyId).select().single();
  if (updError) return NextResponse.json({ error: updError.message }, { status: 500 });
  return NextResponse.json({ chapter: updatedChapter });
}
