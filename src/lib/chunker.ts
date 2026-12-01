export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
function hasUnclosedDialogue(text: string): boolean {
  if ((text.match(/"/g) || []).length % 2 !== 0) return true;
  if ((text.match(/“/g) || []).length > (text.match(/”/g) || []).length) return true;
  if ((text.match(/「/g) || []).length > (text.match(/」/g) || []).length) return true;
  return false;
}
export function splitTextIntoChunks(sourceText: string, targetMinWords = 1200, targetMaxWords = 1900): string[] {
  const normalized = sourceText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  const paragraphs = normalized.split(/\n+/).map((p) => p.trim()).filter((p) => p.length > 0);
  const chunks: string[] = [];
  let currentParagraphs: string[] = [];
  let currentWordCount = 0;
  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const pWords = countWords(p);
    if (currentParagraphs.length > 0 && currentWordCount + pWords > targetMaxWords && currentWordCount >= targetMinWords) {
      const candidateText = currentParagraphs.join("\n\n");
      if (!hasUnclosedDialogue(candidateText)) {
        chunks.push(candidateText);
        currentParagraphs = [p];
        currentWordCount = pWords;
        continue;
      }
    }
    currentParagraphs.push(p);
    currentWordCount += pWords;
    if (currentWordCount >= Math.floor((targetMinWords + targetMaxWords) / 2) && !hasUnclosedDialogue(currentParagraphs.join("\n\n"))) {
      chunks.push(currentParagraphs.join("\n\n"));
      currentParagraphs = [];
      currentWordCount = 0;
    }
  }
  if (currentParagraphs.length > 0) {
    const remainingText = currentParagraphs.join("\n\n");
    if (chunks.length > 0 && countWords(remainingText) < 400) {
      chunks[chunks.length - 1] = chunks[chunks.length - 1] + "\n\n" + remainingText;
    } else {
      chunks.push(remainingText);
    }
  }
  return chunks;
}
