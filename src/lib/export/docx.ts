import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { ExportChapterData } from "./txt";
function parseInlineFormattingToRuns(paragraphText: string): TextRun[] {
  const runs: TextRun[] = [];
  const parts = paragraphText.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      runs.push(new TextRun({ text: part.slice(2, -2), bold: true, size: 24, font: "Times New Roman" }));
    } else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      runs.push(new TextRun({ text: part.slice(1, -1), italics: true, size: 24, font: "Times New Roman" }));
    } else {
      runs.push(new TextRun({ text: part, size: 24, font: "Times New Roman" }));
    }
  }
  return runs;
}
export async function generateDocxBuffer(storyTitle: string, chapters: ExportChapterData[]): Promise<Buffer> {
  const children: Paragraph[] = [new Paragraph({ text: storyTitle, heading: HeadingLevel.TITLE, spacing: { after: 400 } })];
  for (const ch of chapters) {
    const title = ch.title_vi?.trim() || ch.title_source?.trim() || ("Chương " + ch.number);
    children.push(new Paragraph({ text: title, heading: HeadingLevel.HEADING_1, spacing: { before: 360, after: 200 }, pageBreakBefore: children.length > 1 }));
    const paragraphs = (ch.translated_text || "(Chưa có bản dịch)").replace(/\r\n/g, "\n").split(/\n+/).map((p) => p.trim()).filter(Boolean);
    for (const p of paragraphs) {
      children.push(new Paragraph({ children: parseInlineFormattingToRuns(p), spacing: { after: 180, line: 340 } }));
    }
  }
  const doc = new Document({ sections: [{ properties: {}, children }] });
  return await Packer.toBuffer(doc);
}
