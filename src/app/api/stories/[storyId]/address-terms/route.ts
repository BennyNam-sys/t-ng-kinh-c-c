import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { addressTermSchema } from "@/lib/validators";
export async function GET(_request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.from("address_terms").select("*").eq("story_id", storyId).order("from_char", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ terms: data });
}
export async function POST(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const supabase = await createClient();
  try {
    const body = await request.json();
    if (Array.isArray(body.terms)) {
      const validRows = [];
      for (const item of body.terms) {
        const parsed = addressTermSchema.safeParse(item);
        if (parsed.success) validRows.push({ story_id: storyId, ...parsed.data });
      }
      if (validRows.length === 0) return NextResponse.json({ error: "Không có mục xưng hô hợp lệ." }, { status: 400 });
      const { data, error } = await supabase.from("address_terms").insert(validRows).select();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ terms: data, imported: data?.length || 0 }, { status: 201 });
    }
    const parsed = addressTermSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" }, { status: 400 });
    const { data, error } = await supabase.from("address_terms").insert({ story_id: storyId, ...parsed.data }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ term: data }, { status: 201 });
  } catch { return NextResponse.json({ error: "Lỗi xử lý dữ liệu xưng hô" }, { status: 400 }); }
}
export async function DELETE(request: Request) {
  const supabase = await createClient();
  const { searchParams } = new URL(request.url);
  const termId = searchParams.get("id");
  if (!termId) return NextResponse.json({ error: "Thiếu ID mục cần xóa" }, { status: 400 });
  const { error } = await supabase.from("address_terms").delete().eq("id", termId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
