import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { glossaryEntrySchema } from "@/lib/validators";
export async function GET(_request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.from("glossary_entries").select("*").eq("story_id", storyId).order("source_name", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ entries: data });
}
export async function POST(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const supabase = await createClient();
  try {
    const body = await request.json();
    if (Array.isArray(body.entries)) {
      const validRows = [];
      for (const item of body.entries) {
        const parsed = glossaryEntrySchema.safeParse(item);
        if (parsed.success) validRows.push({ story_id: storyId, ...parsed.data });
      }
      if (validRows.length === 0) return NextResponse.json({ error: "Không có mục hợp lệ trong JSON." }, { status: 400 });
      const { data, error } = await supabase.from("glossary_entries").upsert(validRows, { onConflict: "story_id,source_name" }).select();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ entries: data, imported: data?.length || 0 }, { status: 201 });
    }
    const parsed = glossaryEntrySchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" }, { status: 400 });
    const { data, error } = await supabase.from("glossary_entries").upsert({ story_id: storyId, ...parsed.data }, { onConflict: "story_id,source_name" }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ entry: data }, { status: 201 });
  } catch { return NextResponse.json({ error: "Lỗi xử lý dữ liệu bảng tên" }, { status: 400 }); }
}
export async function DELETE(request: Request) {
  const supabase = await createClient();
  const { searchParams } = new URL(request.url);
  const entryId = searchParams.get("id");
  if (!entryId) return NextResponse.json({ error: "Thiếu ID mục cần xóa" }, { status: 400 });
  const { error } = await supabase.from("glossary_entries").delete().eq("id", entryId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
