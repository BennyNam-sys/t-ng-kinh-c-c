"use client";
import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Check, Pause, Play, RotateCcw, Save, Sparkles } from "lucide-react";

interface ChunkItem { id: string; idx: number; source_text: string; translated_text: string; status: "pending" | "done" | "error"; error_message: string | null; }

export default function ChapterTranslateEditPage({ params }: { params: Promise<{ storyId: string; chapterId: string }> }) {
  const { storyId, chapterId } = use(params);
  const [chapter, setChapter] = useState<any>(null);
  const [chunks, setChunks] = useState<ChunkItem[]>([]);
  const [titleVi, setTitleVi] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [isTranslating, setIsTranslating] = useState(false);
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(null);
  const [streamingBuffer, setStreamingBuffer] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const stopSignalRef = useRef(false);

  async function fetchChapterData() {
    const res = await fetch("/api/stories/" + storyId + "/chapters/" + chapterId);
    if (res.ok) {
      const data = await res.json();
      setChapter(data.chapter); setChunks(data.chunks || []);
      setTitleVi(data.chapter.title_vi || ""); setTranslatedText(data.chapter.translated_text || "");
    }
  }
  useEffect(() => { fetchChapterData(); }, [storyId, chapterId]);

  async function translateSingleChunk(chunk: ChunkItem): Promise<boolean> {
    setActiveChunkIdx(chunk.idx); setStreamingBuffer("");
    const response = await fetch("/api/translate/chunk", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chunkId: chunk.id }),
    });
    if (!response.ok || !response.body) { setStatusMsg("Lỗi kết nối khi dịch Phần " + (chunk.idx + 1) + "."); return false; }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullStreamed = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      fullStreamed += decoder.decode(value, { stream: true });
      setStreamingBuffer(fullStreamed);
    }
    await fetchChapterData();
    return !fullStreamed.includes("[__CHUNK_ERROR__]");
  }

  async function startTranslation(forceReset = false) {
    if (isTranslating) return;
    setIsTranslating(true); stopSignalRef.current = false; setStatusMsg("Đang chuẩn bị chia đoạn văn bản...");
    const prepRes = await fetch("/api/stories/" + storyId + "/chapters/" + chapterId + "/prepare", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ forceReset }),
    });
    if (!prepRes.ok) { setIsTranslating(false); setStatusMsg("Lỗi khi chia đoạn văn bản."); return; }
    const { chunks: preparedChunks } = await prepRes.json();
    setChunks(preparedChunks);
    for (let i = 0; i < preparedChunks.length; i++) {
      if (stopSignalRef.current) { setStatusMsg("Đã tạm dừng dịch."); break; }
      const current = preparedChunks[i];
      if (current.status === "done") continue;
      setStatusMsg("Đang dịch Phần " + (i + 1) + "/" + preparedChunks.length + "...");
      const ok = await translateSingleChunk(current);
      if (!ok) setStatusMsg("Phần " + (i + 1) + " gặp lỗi. Bạn có thể bấm Dịch lại ở phần đó.");
    }
    if (!stopSignalRef.current) {
      setStatusMsg("Đang ghép bản dịch hoàn chỉnh...");
      await fetch("/api/stories/" + storyId + "/chapters/" + chapterId + "/merge", { method: "POST" });
      await fetchChapterData();
      setStatusMsg("Hoàn tất dịch chương!");
    }
    setActiveChunkIdx(null); setStreamingBuffer(""); setIsTranslating(false);
  }

  function handleStop() { stopSignalRef.current = true; setStatusMsg("Đang dừng sau khi hoàn tất phần hiện tại..."); }

  async function handleRetryChunk(chunk: ChunkItem) {
    if (isTranslating) return;
    setIsTranslating(true); setStatusMsg("Đang dịch lại Phần " + (chunk.idx + 1) + "...");
    const ok = await translateSingleChunk(chunk);
    if (ok) {
      await fetch("/api/stories/" + storyId + "/chapters/" + chapterId + "/merge", { method: "POST" });
      await fetchChapterData();
      setStatusMsg("Đã dịch lại xong Phần " + (chunk.idx + 1) + "!");
    }
    setActiveChunkIdx(null); setStreamingBuffer(""); setIsTranslating(false);
  }

  async function handleManualSave() {
    const res = await fetch("/api/stories/" + storyId + "/chapters/" + chapterId, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title_vi: titleVi, translated_text: translatedText, status: translatedText.trim() ? "done" : chapter.status }),
    });
    if (res.ok) { setStatusMsg("Đã lưu chỉnh sửa bản dịch!"); fetchChapterData(); }
  }

  async function approveSuggestedName(item: any) {
    const res = await fetch("/api/stories/" + storyId + "/glossary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(item) });
    if (res.ok) {
      const remainingNames = (chapter.suggestions?.names || []).filter((n: any) => n.source_name !== item.source_name);
      await fetch("/api/stories/" + storyId + "/chapters/" + chapterId, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suggestions: { names: remainingNames, address_terms: chapter.suggestions?.address_terms || [] } }),
      });
      fetchChapterData();
    }
  }

  async function approveSuggestedAddress(term: any) {
    const res = await fetch("/api/stories/" + storyId + "/address-terms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(term) });
    if (res.ok) {
      const remainingTerms = (chapter.suggestions?.address_terms || []).filter((t: any) => !(t.from_char === term.from_char && t.to_char === term.to_char));
      await fetch("/api/stories/" + storyId + "/chapters/" + chapterId, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suggestions: { names: chapter.suggestions?.names || [], address_terms: remainingTerms } }),
      });
      fetchChapterData();
    }
  }

  if (!chapter) return <div className="py-12 text-center text-sm text-stone-400">Đang tải chương...</div>;
  const suggestedNames: any[] = chapter.suggestions?.names || [];
  const suggestedTerms: any[] = chapter.suggestions?.address_terms || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={"/stories/" + storyId} className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 mb-1"><ArrowLeft className="w-3.5 h-3.5" />Quay lại danh sách chương</Link>
          <h1 className="text-lg font-bold text-stone-900">Chương {chapter.number}: {chapter.title_source || "Biên dịch chương"}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={"/read/" + storyId + "/" + chapter.number} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium hover:bg-stone-50"><BookOpen className="w-3.5 h-3.5" />Xem trang đọc</Link>
          {!isTranslating ? (
            <>
              <button onClick={() => startTranslation(false)} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium"><Play className="w-3.5 h-3.5" />{chunks.some((c) => c.status === "done") ? "Tiếp tục dịch" : "Dịch chương"}</button>
              {chunks.length > 0 && <button onClick={() => startTranslation(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-800 text-xs font-medium"><RotateCcw className="w-3.5 h-3.5" />Dịch lại từ đầu</button>}
            </>
          ) : (
            <button onClick={handleStop} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"><Pause className="w-3.5 h-3.5" />Dừng dịch</button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-stone-900 text-white text-xs font-medium flex items-center justify-between">
          <span>{statusMsg}</span>
          {activeChunkIdx !== null && <span className="text-amber-300">Phần {activeChunkIdx + 1}/{chunks.length}</span>}
        </div>
      )}

      {isTranslating && streamingBuffer && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-amber-900 mb-2">Luồng dịch trực tiếp (Phần {(activeChunkIdx ?? 0) + 1}):</div>
          <pre className="whitespace-pre-wrap font-sans text-xs text-stone-800 max-h-48 overflow-y-auto leading-relaxed">{streamingBuffer}</pre>
        </div>
      )}

      {chunks.length > 0 && (
        <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-3">
          <div className="text-xs font-semibold text-stone-700">Tiến độ từng phần ({chunks.filter((c) => c.status === "done").length}/{chunks.length} hoàn tất)</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
            {chunks.map((c) => (
              <div key={c.id} className={"p-2.5 rounded-lg border text-xs flex items-center justify-between " + (c.status === "done" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : c.status === "error" ? "bg-red-50 border-red-200 text-red-900" : "bg-stone-50 border-stone-200 text-stone-600")}>
                <div><div className="font-semibold">Phần {c.idx + 1}</div><div className="text-[11px] opacity-80">{c.status === "done" ? "Đã xong" : c.status === "error" ? "Lỗi" : "Chờ dịch"}</div></div>
                {c.status === "error" && <button onClick={() => handleRetryChunk(c)} disabled={isTranslating} className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-medium">Dịch lại</button>}
              </div>
            ))}
          </div>
          {chunks.some((c) => c.error_message) && <div className="space-y-1">{chunks.filter((c) => c.error_message).map((c) => (<p key={c.id} className="text-xs text-red-600">• Phần {c.idx + 1}: {c.error_message}</p>))}</div>}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white p-5 rounded-xl border border-stone-200 space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Tiêu đề chương tiếng Việt</label>
            <input type="text" value={titleVi} onChange={(e) => setTitleVi(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-medium" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-stone-700">Bản dịch hoàn chỉnh (sửa tay trực tiếp)</label>
              <button onClick={handleManualSave} className="flex items-center gap-1 px-3 py-1 rounded-md bg-stone-900 text-white text-xs font-medium hover:bg-stone-800"><Save className="w-3.5 h-3.5" />Lưu chỉnh sửa</button>
            </div>
            <textarea rows={20} value={translatedText} onChange={(e) => setTranslatedText(e.target.value)} className="w-full p-3.5 rounded-lg border border-stone-300 text-sm leading-relaxed font-serif" />
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-xs text-stone-900"><Sparkles className="w-4 h-4 text-amber-600" /><span>Gợi ý [TÊN MỚI] ({suggestedNames.length})</span></div>
            {suggestedNames.length === 0 ? <p className="text-xs text-stone-400">Không có gợi ý tên mới.</p> : (
              <div className="space-y-2">
                {suggestedNames.map((n, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-xs flex items-center justify-between gap-2">
                    <div><div className="font-semibold">{n.source_name} → <span className="text-amber-800">{n.target_name}</span></div><div className="text-[11px] text-stone-500">Loại: {n.type}</div></div>
                    <button onClick={() => approveSuggestedName(n)} className="shrink-0 flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 text-white text-[11px] font-medium"><Check className="w-3 h-3" />Thêm</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-xs text-stone-900"><Sparkles className="w-4 h-4 text-amber-600" /><span>Gợi ý [XƯNG HÔ MỚI] ({suggestedTerms.length})</span></div>
            {suggestedTerms.length === 0 ? <p className="text-xs text-stone-400">Không có gợi ý xưng hô mới.</p> : (
              <div className="space-y-2">
                {suggestedTerms.map((t, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-xs flex items-center justify-between gap-2">
                    <div><div className="font-semibold">{t.from_char} → {t.to_char}</div><div className="text-[11px] text-amber-800">{t.form}</div></div>
                    <button onClick={() => approveSuggestedAddress(t)} className="shrink-0 flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 text-white text-[11px] font-medium"><Check className="w-3 h-3" />Thêm</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
