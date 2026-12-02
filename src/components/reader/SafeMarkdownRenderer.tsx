"use client";
import React from "react";
export function SafeMarkdownRenderer({ content }: { content: string }) {
  if (!content || !content.trim()) return <p className="italic opacity-60 text-center py-12">Chương này chưa có bản dịch tiếng Việt.</p>;
  const paragraphs = content.normalize("NFC").replace(/\r\n/g, "\n").split(/\n+/).map((p) => p.trim()).filter(Boolean);
  function renderInline(text: string) {
    return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={idx}>{part.slice(2, -2)}</strong>;
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={idx}>{part.slice(1, -1)}</em>;
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  }
  return (
    <div className="space-y-5">
      {paragraphs.map((p, index) => {
        const isSystemBox = p.startsWith(">") || (/^\[.+\]$/.test(p) && p.length > 10) || /^【.+】$/.test(p);
        if (isSystemBox) {
          return <div key={index} className="my-4 p-4 rounded-xl border border-current/20 bg-current/[0.04] font-mono text-[0.9em] leading-relaxed">{renderInline(p.replace(/^>\s*/, ""))}</div>;
        }
        return <p key={index} className="indent-7">{renderInline(p)}</p>;
      })}
    </div>
  );
}
