import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createChapterSchema } from "@/lib/validators";

const CHAPTERS_PAGE_SIZE = 1000;
const MAX_CHAPTER_PAGES = 50;

const importStructuredItemSchema = z.object({
  number: z.number().int().min(1, "Số chương phải lớn hơn 0"),
  title_source: z.string().trim().max(300).optional().default(""),
  source_text: z.string().trim().min(1, "Nội dung convert không được để trống"),
});

const importStructuredSchema = z.object({
  mode: z.literal("import_structured"),
  chapters: z
    .array(importStructuredItemSchema)
    .min(1, "Danh sách chương trống.")
    .max(50, "Mỗi lần lưu tối đa 50 chương."),
});

function parseBatchChapters(rawText: string, startingNumber = 1) {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const chapterHeaderRegex = /^\s*(?:chương\s+(\d+)|第\s*([0-9一二三四五六七八九十百千零〇两]+)\s*[章回节])\s*[:：\-–—.]?\s*(.*)$/i;
  const chapters: Array<{ number: number; title_source: string; source_text: string }> = [];
  let currentNumber = startingNumber, currentTitle = "", currentLines: string[] = [], foundAnyHeader = false;
  for (const line of lines) {
    const match = line.match(chapterHeaderRegex);
    if (match && line.trim().length <= 120) {
      if (foundAnyHeader && currentLines.join("\n").trim().length > 0) {
        chapters.push({ number: currentNumber, title_source: currentTitle, source_text: currentLines.join("\n").trim() });
      }
      foundAnyHeader = true;
      const parsedNum = match[1] ? parseInt(match[1], 10) : NaN;
      currentNumber = !isNaN(parsedNum) ? parsedNum : chapters.length > 0 ? chapters[chapters.length - 1].number + 1 : startingNumber;
      currentTitle = line.trim();
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }
  if (foundAnyHeader && currentLines.join("\n").trim().length > 0) {
    chapters.push({ number: currentNumber, title_source: currentTitle, source_text: currentLines.join("\n").trim() });
  }
  return chapters;
}
export async function GET(_request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const supabase = await createClient();
  const allChapters = [];

  for (let page = 0; page < MAX_CHAPTER_PAGES; page++) {
    const from = page * CHAPTERS_PAGE_SIZE;
    const to = from + CHAPTERS_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("chapters")
      .select("id, story_id, number, title_source, title_vi, status, created_at, updated_at")
      .eq("story_id", storyId)
      .order("number", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data || data.length === 0) break;

    allChapters.push(...data);
    if (data.length < CHAPTERS_PAGE_SIZE) break;
  }

  return NextResponse.json({ chapters: allChapters });
}
export async function POST(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const supabase = await createClient();
  try {
    const body = await request.json();
    if (body.mode === "import_structured") {
      const parsed = importStructuredSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Dữ liệu chương nhập vào không hợp lệ" },
          { status: 400 }
        );
      }

      const dedupedMap = new Map<
        number,
        { number: number; title_source: string; source_text: string }
      >();
      const payloadDuplicateNumbers: number[] = [];

      for (const item of parsed.data.chapters) {
        if (dedupedMap.has(item.number)) {
          payloadDuplicateNumbers.push(item.number);
        } else {
          dedupedMap.set(item.number, item);
        }
      }

      const uniqueItems = Array.from(dedupedMap.values());
      const uniqueNumbers = uniqueItems.map((ch) => ch.number);

      const { data: existingRows, error: existingErr } = await supabase
        .from("chapters")
        .select("number")
        .eq("story_id", storyId)
        .in("number", uniqueNumbers);

      if (existingErr) {
        return NextResponse.json({ error: existingErr.message }, { status: 500 });
      }

      const existingSet = new Set(
        (existingRows || []).map((row: { number: number }) => row.number)
      );
      const skippedNumbers = uniqueNumbers.filter((n) => existingSet.has(n));
      const toInsertItems = uniqueItems.filter((ch) => !existingSet.has(ch.number));

      if (toInsertItems.length === 0) {
        return NextResponse.json(
          {
            insertedCount: 0,
            skippedCount: skippedNumbers.length + payloadDuplicateNumbers.length,
            insertedNumbers: [],
            skippedNumbers,
            chapters: [],
          },
          { status: 200 }
        );
      }

      const rows = toInsertItems.map((ch) => ({
        story_id: storyId,
        number: ch.number,
        title_source: ch.title_source,
        title_vi: "",
        source_text: ch.source_text,
        status: "pending",
      }));

      const { data: insertedRows, error: insertErr } = await supabase
        .from("chapters")
        .upsert(rows, { onConflict: "story_id,number", ignoreDuplicates: true })
        .select("id, number, title_source, status");

      if (insertErr) {
        return NextResponse.json({ error: insertErr.message }, { status: 500 });
      }

      const insertedNumbers = (insertedRows || []).map(
        (row: { number: number }) => row.number
      );
      const insertedSet = new Set(insertedNumbers);
      const raceSkippedNumbers = toInsertItems
        .map((ch) => ch.number)
        .filter((n) => !insertedSet.has(n));
      const allSkippedNumbers = Array.from(
        new Set([...skippedNumbers, ...raceSkippedNumbers])
      );

      return NextResponse.json(
        {
          insertedCount: insertedNumbers.length,
          skippedCount: allSkippedNumbers.length + payloadDuplicateNumbers.length,
          insertedNumbers,
          skippedNumbers: allSkippedNumbers,
          chapters: insertedRows || [],
        },
        { status: 201 }
      );
    }
    if (body.mode === "batch") {
      const rawText = String(body.raw_text || "").trim();
      const startNum = Number(body.start_number) || 1;
      if (!rawText) return NextResponse.json({ error: "Nội dung file trống." }, { status: 400 });
      const extracted = parseBatchChapters(rawText, startNum);
      if (extracted.length === 0) return NextResponse.json({ error: 'Không tìm thấy dòng tiêu đề chương nào dạng "Chương N" hoặc "第N章".' }, { status: 400 });
      const rows = extracted.map((ch) => ({ story_id: storyId, number: ch.number, title_source: ch.title_source, title_vi: "", source_text: ch.source_text, status: "pending" }));
      const { data, error } = await supabase.from("chapters").upsert(rows, { onConflict: "story_id,number" }).select("id, number, title_source, status");
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ insertedCount: data?.length || 0, chapters: data }, { status: 201 });
    }
    const parsed = createChapterSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dữ liệu chương không hợp lệ" }, { status: 400 });
    const { data, error } = await supabase.from("chapters").insert({
      story_id: storyId, number: parsed.data.number, title_source: parsed.data.title_source, title_vi: parsed.data.title_vi, source_text: parsed.data.source_text, status: "pending",
    }).select().single();
    if (error) {
      if (error.code === "23505") return NextResponse.json({ error: "Chương " + parsed.data.number + " đã tồn tại." }, { status: 409 });
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ chapter: data }, { status: 201 });
  } catch { return NextResponse.json({ error: "Lỗi xử lý dữ liệu đầu vào" }, { status: 400 }); }
}
