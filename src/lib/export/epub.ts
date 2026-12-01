import epub from "epub-gen-memory";
import { ExportChapterData } from "./txt";
const escapeHtml = (str: string) => str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function markdownParagraphsToHtml(text: string): string {
  const paragraphs = (text || "(Chưa có bản dịch)").replace(/\r\n/g, "\n").split(/\n+/).map((p) => p.trim()).filter(Boolean);
  return paragraphs.map((p) => {
    let safe = escapeHtml(p).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>");
    return '<p style="text-indent: 1.5em; margin-bottom: 0.9em; line-height: 1.7;">' + safe + "</p>";
  }).join("\n");
}
export async function generateEpubBuffer(storyTitle: string, description: string, chapters: ExportChapterData[]): Promise<Buffer> {
  const epubChapters = chapters.map((ch) => ({
    title: ch.title_vi?.trim() || ch.title_source?.trim() || ("Chương " + ch.number),
    content: markdownParagraphsToHtml(ch.translated_text),
  }));
  const buffer = await epub({ title: storyTitle, author: "Bản Dịch Cá Nhân", description: description || storyTitle, lang: "vi", tocTitle: "Mục Lục" }, epubChapters);
  return Buffer.from(buffer);
}
