export interface SuggestedName {
  source_name: string;
  target_name: string;
  type: "người" | "tông môn" | "địa danh" | "công pháp" | "pháp bảo" | "khác";
  note: string;
}
export interface SuggestedAddressTerm { from_char: string; to_char: string; form: string; }
export interface ParsedGeminiOutput { translatedText: string; newNames: SuggestedName[]; newAddressTerms: SuggestedAddressTerm[]; }
const VALID_TYPES = new Set(["người", "tông môn", "địa danh", "công pháp", "pháp bảo", "khác"]);
function cleanTextBlock(text: string): string {
  return text.replace(/^\`\`\`[a-z]*\n?/i, "").replace(/\n?\`\`\`$/i, "").trim();
}
export function parseGeminiOutput(rawOutput: string): ParsedGeminiOutput {
  const text = rawOutput.replace(/\r\n/g, "\n").trim();
  if (!text) return { translatedText: "", newNames: [], newAddressTerms: [] };
  const tagRegex = /(?:^|\n)\s*\**\s*\[(TÊN MỚI|XƯNG HÔ MỚI|BẢN DỊCH)\]\s*\**\s*:?\s*(?=\n|$)/gi;
  const matches = Array.from(text.matchAll(tagRegex));
  if (matches.length === 0) {
    const stripped = text.replace(/^(?:dưới đây là|sau đây là|bản dịch(?:\s+tiếng\s+việt)?)\s*:?\s*\n+/i, "");
    return { translatedText: cleanTextBlock(stripped), newNames: [], newAddressTerms: [] };
  }
  const sections: Record<string, string> = {};
  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const tagName = current[1].toUpperCase();
    const startIdx = (current.index ?? 0) + current[0].length;
    const endIdx = i + 1 < matches.length ? (matches[i + 1].index ?? text.length) : text.length;
    sections[tagName] = text.slice(startIdx, endIdx).trim();
  }
  const newNames: SuggestedName[] = [];
  if (sections["TÊN MỚI"]) {
    for (const rawLine of sections["TÊN MỚI"].split("\n")) {
      const line = rawLine.replace(/^[-*•\d.)\s]+/, "").trim();
      if (!line || /^(không có|none|trống|null)/i.test(line)) continue;
      const parts = line.split("|").map((p) => p.trim());
      const pairPart = parts[0];
      const rawType = (parts[1] || "khác").toLowerCase();
      const note = parts[2] || "";
      const pairMatch = pairPart.match(/^(.+?)\s*(?:=|->|=>|:)\s*(.+)$/);
      if (pairMatch) {
        const source_name = pairMatch[1].trim();
        let target_name = pairMatch[2].trim();
        let detectedType: SuggestedName["type"] = VALID_TYPES.has(rawType) ? (rawType as SuggestedName["type"]) : "khác";
        const parenMatch = target_name.match(/^(.+?)\s*\(([^)]+)\)$/);
        if (parenMatch) {
          target_name = parenMatch[1].trim();
          const inside = parenMatch[2].trim().toLowerCase();
          if (VALID_TYPES.has(inside)) detectedType = inside as SuggestedName["type"];
        }
        if (source_name && target_name) newNames.push({ source_name, target_name, type: detectedType, note });
      }
    }
  }
  const newAddressTerms: SuggestedAddressTerm[] = [];
  if (sections["XƯNG HÔ MỚI"]) {
    for (const rawLine of sections["XƯNG HÔ MỚI"].split("\n")) {
      const line = rawLine.replace(/^[-*•\d.)\s]+/, "").trim();
      if (!line || /^(không có|none|trống|null)/i.test(line)) continue;
      const pipeParts = line.split("|").map((p) => p.trim());
      if (pipeParts.length >= 3) {
        newAddressTerms.push({ from_char: pipeParts[0], to_char: pipeParts[1], form: pipeParts.slice(2).join("; ") });
        continue;
      }
      const arrowMatch = line.match(/^(.+?)\s*(?:->|=>|với|tới)\s*(.+?)\s*[:=]\s*(.+)$/i);
      if (arrowMatch) newAddressTerms.push({ from_char: arrowMatch[1].trim(), to_char: arrowMatch[2].trim(), form: arrowMatch[3].trim() });
    }
  }
  let translatedText = "";
  if (sections["BẢN DỊCH"] !== undefined) {
    translatedText = cleanTextBlock(sections["BẢN DỊCH"]);
  } else {
    const firstTagPos = matches[0].index ?? 0;
    const beforeFirstTag = text.slice(0, firstTagPos).trim();
    if (beforeFirstTag.length > 50) translatedText = cleanTextBlock(beforeFirstTag);
  }
  return { translatedText, newNames, newAddressTerms };
}
