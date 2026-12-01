import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateStorySchema } from "@/lib/validators";
export async function GET(_request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const supabase = await createClient();
  const { data: story, error } = await supabase.from("stories").select("*").eq("id", storyId).single();
  if (error || !story) return NextResponse.json({ error: "Không tìm thấy bộ truyện" }, { status: 404 });
  return NextResponse.json({ story });
}
export async function PATCH(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const supabase = await createClient();
  try {
    const body = await request.json();
    const parsed = updateStorySchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" }, { status: 400 });
    const { data, error } = await supabase.from("stories").update(parsed.data).eq("id", storyId).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ story: data });
  } catch { return NextResponse.json({ error: "Dữ liệu gửi lên không hợp lệ" }, { status: 400 }); }
}
export async function DELETE(_request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const supabase = await createClient();
  const { error } = await supabase.from("stories").delete().eq("id", storyId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
