import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateChapterSchema } from "@/lib/validators";
export async function GET(_request: Request, { params }: { params: Promise<{ storyId: string; chapterId: string }> }) {
  const { storyId, chapterId } = await params;
  const supabase = await createClient();
  const [{ data: chapter, error }, { data: chunks }] = await Promise.all([
    supabase.from("chapters").select("*").eq("id", chapterId).eq("story_id", storyId).single(),
    supabase.from("chunks").select("*").eq("chapter_id", chapterId).order("idx", { ascending: true }),
  ]);
  if (error || !chapter) return NextResponse.json({ error: "Không tìm thấy chương truyện" }, { status: 404 });
  return NextResponse.json({ chapter, chunks: chunks || [] });
}
export async function PATCH(request: Request, { params }: { params: Promise<{ storyId: string; chapterId: string }> }) {
  const { storyId, chapterId } = await params;
  const supabase = await createClient();
  try {
    const body = await request.json();
    const parsed = updateChapterSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" }, { status: 400 });
    const { data, error } = await supabase.from("chapters").update(parsed.data).eq("id", chapterId).eq("story_id", storyId).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ chapter: data });
  } catch { return NextResponse.json({ error: "Lỗi cập nhật chương" }, { status: 400 }); }
}
export async function DELETE(_request: Request, { params }: { params: Promise<{ storyId: string; chapterId: string }> }) {
  const { storyId, chapterId } = await params;
  const supabase = await createClient();
  const { error } = await supabase.from("chapters").delete().eq("id", chapterId).eq("story_id", storyId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
