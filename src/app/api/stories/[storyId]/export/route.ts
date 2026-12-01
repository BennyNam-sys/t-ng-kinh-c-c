import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateTxtBuffer } from "@/lib/export/txt";
import { generateDocxBuffer } from "@/lib/export/docx";
import { generateEpubBuffer } from "@/lib/export/epub";
function sanitizeFileName(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
}
export async function GET(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const { searchParams } = new URL(request.url);
  const format = (searchParams.get("format") || "txt").toLowerCase();
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  if (!["txt", "docx", "epub"].includes(format)) return NextResponse.json({ error: "Định dạng xuất không hỗ trợ" }, { status: 400 });
  const supabase = await createClient();
  const { data: story, error: storyErr } = await supabase.from("stories").select("id, title, description").eq("id", storyId).single();
  if (storyErr || !story) return NextResponse.json({ error: "Không tìm thấy bộ truyện" }, { status: 404 });
  let query = supabase.from("chapters").select("number, title_source, title_vi, translated_text").eq("story_id", storyId).order("number", { ascending: true });
  const fromNum = fromParam ? parseInt(fromParam, 10) : null;
  const toNum = toParam ? parseInt(toParam, 10) : null;
  if (fromNum && !isNaN(fromNum)) query = query.gte("number", fromNum);
  if (toNum && !isNaN(toNum)) query = query.lte("number", toNum);
  const { data: chapters, error: chErr } = await query;
  if (chErr || !chapters || chapters.length === 0) return NextResponse.json({ error: "Không có chương nào để xuất." }, { status: 404 });
  const minCh = chapters[0].number, maxCh = chapters[chapters.length - 1].number;
  const rangeLabel = minCh === maxCh ? "Chuong_" + minCh : "Chuong_" + minCh + "_den_" + maxCh;
  const fileName = (sanitizeFileName(story.title) || "Truyen") + "_" + rangeLabel + "." + format;
  if (format === "txt") {
    return new Response(new Uint8Array(generateTxtBuffer(story.title, chapters)), { headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": 'attachment; filename="' + fileName + '"' } });
  }
  if (format === "docx") {
    return new Response(new Uint8Array(await generateDocxBuffer(story.title, chapters)), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": 'attachment; filename="' + fileName + '"' } });
  }
  return new Response(new Uint8Array(await generateEpubBuffer(story.title, story.description || "", chapters)), { headers: { "Content-Type": "application/epub+zip", "Content-Disposition": 'attachment; filename="' + fileName + '"' } });
}
