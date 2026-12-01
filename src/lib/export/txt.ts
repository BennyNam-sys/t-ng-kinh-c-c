export interface ExportChapterData { number: number; title_source: string; title_vi: string; translated_text: string; }
export function generateTxtBuffer(storyTitle: string, chapters: ExportChapterData[]): Buffer {
  const lines: string[] = [storyTitle.toUpperCase(), "=".repeat(40), ""];
  for (const ch of chapters) {
    const title = ch.title_vi?.trim() || ch.title_source?.trim() || ("Chương " + ch.number);
    lines.push(title, "-".repeat(20), "", ch.translated_text.trim() || "(Chưa có bản dịch)", "", "");
  }
  return Buffer.from(lines.join("\n"), "utf-8");
}
