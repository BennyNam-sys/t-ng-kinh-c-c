"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Columns, Edit3, List, SlidersHorizontal, X } from "lucide-react";
import { SafeMarkdownRenderer } from "@/components/reader/SafeMarkdownRenderer";

interface ReaderPrefs { fontSize: number; fontFamily: "serif" | "sans"; lineHeight: number; maxWidth: "narrow" | "medium" | "wide"; theme: "light" | "sepia" | "dark"; }
const DEFAULT_PREFS: ReaderPrefs = { fontSize: 19, fontFamily: "serif", lineHeight: 1.85, maxWidth: "medium", theme: "sepia" };

export default function ReaderPage({ params }: { params: Promise<{ storyId: string; chapterNumber: string }> }) {
  const { storyId, chapterNumber } = use(params);
  const currentNum = parseInt(chapterNumber, 10) || 1;
  const router = useRouter();

  const [story, setStory] = useState<any>(null);
  const [chaptersList, setChaptersList] = useState<any[]>([]);
  const [chapter, setChapter] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefs] = useState<ReaderPrefs>(DEFAULT_PREFS);
  const [showSettings, setShowSettings] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    try { const saved = localStorage.getItem("reader_prefs_v1"); if (saved) setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(saved) }); } catch {}
  }, []);

  function updatePref<K extends keyof ReaderPrefs>(key: K, value: ReaderPrefs[K]) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try { localStorage.setItem("reader_prefs_v1", JSON.stringify(next)); } catch {}
  }

  useEffect(() => {
    async function loadReaderData() {
      setLoading(true);
      const [sRes, listRes] = await Promise.all([fetch("/api/stories/" + storyId), fetch("/api/stories/" + storyId + "/chapters")]);
      if (sRes.ok) setStory((await sRes.json()).story);
      if (listRes.ok) {
        const list = (await listRes.json()).chapters || [];
        setChaptersList(list);
        const targetMeta = list.find((c: any) => c.number === currentNum);
        if (targetMeta) {
          const chRes = await fetch("/api/stories/" + storyId + "/chapters/" + targetMeta.id);
          if (chRes.ok) setChapter((await chRes.json()).chapter);
          fetch("/api/stories/" + storyId, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ last_read_chapter_number: currentNum }) });
        } else setChapter(null);
      }
      setLoading(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    loadReaderData();
  }, [storyId, currentNum]);

  const currentIndex = chaptersList.findIndex((c) => c.number === currentNum);
  const prevChapter = currentIndex > 0 ? chaptersList[currentIndex - 1] : null;
  const nextChapter = currentIndex >= 0 && currentIndex < chaptersList.length - 1 ? chaptersList[currentIndex + 1] : null;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft" && prevChapter) router.push("/read/" + storyId + "/" + prevChapter.number);
      else if (e.key === "ArrowRight" && nextChapter) router.push("/read/" + storyId + "/" + nextChapter.number);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [prevChapter, nextChapter, storyId, router]);

  const themeClasses: Record<ReaderPrefs["theme"], string> = { light: "bg-white text-stone-900", sepia: "bg-[#f4ecd8] text-[#3b2f23]", dark: "bg-[#18181b] text-[#d4d4d8]" };
  const widthClasses: Record<ReaderPrefs["maxWidth"], string> = { narrow: "max-w-[58ch]", medium: "max-w-[68ch]", wide: "max-w-[78ch]" };

  return (
    <div className={"min-h-screen transition-colors duration-200 " + themeClasses[prefs.theme]}>
      <header className="sticky top-0 z-30 backdrop-blur-md bg-inherit/90 border-b border-current/10">
        <div className="max-w-4xl mx-auto px-4 h-13 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link href={"/stories/" + storyId} className="p-1.5 rounded-lg hover:bg-current/10 transition shrink-0"><ArrowLeft className="w-4 h-4" /></Link>
            <span className="text-xs font-semibold truncate opacity-80">{story?.title || "Đang tải..."}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={() => setShowSource(!showSource)} className={"flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition " + (showSource ? "bg-amber-700 text-white" : "hover:bg-current/10")}><Columns className="w-3.5 h-3.5" /><span className="hidden sm:inline">Bản gốc</span></button>
            <button onClick={() => setShowDrawer(true)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:bg-current/10 transition"><List className="w-4 h-4" /><span className="hidden sm:inline">Mục lục</span></button>
            <button onClick={() => setShowSettings(!showSettings)} className={"p-1.5 rounded-lg transition " + (showSettings ? "bg-current/15" : "hover:bg-current/10")}><SlidersHorizontal className="w-4 h-4" /></button>
            {chapter && <Link href={"/stories/" + storyId + "/chapters/" + chapter.id + "/edit"} className="p-1.5 rounded-lg hover:bg-current/10 transition"><Edit3 className="w-4 h-4" /></Link>}
          </div>
        </div>
        {showSettings && (
          <div className="border-t border-current/10 bg-inherit px-4 py-4">
            <div className="max-w-xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="opacity-70 mb-1.5 font-medium">Chủ đề màu</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[{ id: "light", label: "Sáng" }, { id: "sepia", label: "Sepia" }, { id: "dark", label: "Tối" }].map((t) => (
                    <button key={t.id} onClick={() => updatePref("theme", t.id as any)} className={"py-1.5 rounded-md border font-medium " + (prefs.theme === t.id ? "border-amber-600 bg-amber-600/15" : "border-current/20 opacity-75")}>{t.label}</button>
                  ))}
                </div>
              </div>
              <div>
                <div className="opacity-70 mb-1.5 font-medium">Kiểu chữ</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button onClick={() => updatePref("fontFamily", "serif")} className={"py-1.5 rounded-md border font-serif " + (prefs.fontFamily === "serif" ? "border-amber-600 bg-amber-600/15 font-semibold" : "border-current/20 opacity-75")}>Có chân (Serif)</button>
                  <button onClick={() => updatePref("fontFamily", "sans")} className={"py-1.5 rounded-md border font-sans " + (prefs.fontFamily === "sans" ? "border-amber-600 bg-amber-600/15 font-semibold" : "border-current/20 opacity-75")}>Không chân (Sans)</button>
                </div>
              </div>
              <div>
                <div className="opacity-70 mb-1.5 font-medium">Cỡ chữ: {prefs.fontSize}px</div>
                <div className="flex items-center gap-2">
                  <button onClick={() => updatePref("fontSize", Math.max(14, prefs.fontSize - 1))} className="px-3 py-1 rounded border border-current/20">A-</button>
                  <input type="range" min={14} max={28} value={prefs.fontSize} onChange={(e) => updatePref("fontSize", Number(e.target.value))} className="flex-1" />
                  <button onClick={() => updatePref("fontSize", Math.min(28, prefs.fontSize + 1))} className="px-3 py-1 rounded border border-current/20">A+</button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="opacity-70 mb-1.5 font-medium">Giãn dòng</div>
                  <select value={prefs.lineHeight} onChange={(e) => updatePref("lineHeight", Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-current/20 bg-transparent">
                    <option value={1.6} className="text-black">Gọn (1.6)</option>
                    <option value={1.85} className="text-black">Thoáng (1.85)</option>
                    <option value={2.1} className="text-black">Rộng (2.1)</option>
                  </select>
                </div>
                <div>
                  <div className="opacity-70 mb-1.5 font-medium">Độ rộng cột</div>
                  <select value={prefs.maxWidth} onChange={(e) => updatePref("maxWidth", e.target.value as any)} className="w-full px-2 py-1.5 rounded border border-current/20 bg-transparent">
                    <option value="narrow" className="text-black">Hẹp</option>
                    <option value="medium" className="text-black">Vừa chuẩn</option>
                    <option value="wide" className="text-black">Rộng</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="px-4 py-8">
        {loading ? <div className="text-center py-20 text-sm opacity-60">Đang mở chương truyện...</div> : !chapter ? <div className="text-center py-20 text-sm opacity-70">Không tìm thấy Chương {currentNum}.</div> : (
          <div className={"mx-auto " + (showSource ? "max-w-5xl" : widthClasses[prefs.maxWidth])}>
            <div className="flex items-center justify-between text-xs mb-6">
              {prevChapter ? <Link href={"/read/" + storyId + "/" + prevChapter.number} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-current/20 hover:bg-current/10 transition"><ChevronLeft className="w-4 h-4" /><span>Chương trước</span></Link> : <span />}
              <button onClick={() => setShowDrawer(true)} className="opacity-70 hover:opacity-100 underline">Chương {chapter.number} / {chaptersList.length}</button>
              {nextChapter ? <Link href={"/read/" + storyId + "/" + nextChapter.number} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-current/20 hover:bg-current/10 transition"><span>Chương sau</span><ChevronRight className="w-4 h-4" /></Link> : <span />}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-center mb-8 leading-snug font-serif">{chapter.title_vi || chapter.title_source || ("Chương " + chapter.number)}</h1>
            <div className={showSource ? "grid grid-cols-1 md:grid-cols-2 gap-8" : ""}>
              {showSource && (
                <div className="p-5 rounded-xl border border-current/15 bg-current/[0.03] space-y-4 text-sm leading-relaxed opacity-85">
                  <div className="text-xs font-bold uppercase tracking-wider opacity-60 pb-2 border-b border-current/10">Bản Convert Gốc</div>
                  {chapter.source_text.split(/\n+/).filter(Boolean).map((line: string, i: number) => (<p key={i}>{line}</p>))}
                </div>
              )}
              <article style={{ fontSize: prefs.fontSize + "px", lineHeight: prefs.lineHeight }} className={prefs.fontFamily === "serif" ? "font-serif" : "font-sans"}>
                <SafeMarkdownRenderer content={chapter.translated_text} />
              </article>
            </div>
            <div className="mt-12 pt-6 border-t border-current/15 flex items-center justify-between text-xs">
              {prevChapter ? <Link href={"/read/" + storyId + "/" + prevChapter.number} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-current/20 hover:bg-current/10 font-medium transition"><ChevronLeft className="w-4 h-4" /><span>Chương trước</span></Link> : <span className="opacity-40 px-4 py-2.5">Đầu truyện</span>}
              <button onClick={() => setShowDrawer(true)} className="px-4 py-2.5 rounded-xl border border-current/20 hover:bg-current/10 font-medium">Danh sách chương</button>
              {nextChapter ? <Link href={"/read/" + storyId + "/" + nextChapter.number} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-700 text-white hover:bg-amber-800 font-medium transition"><span>Chương sau</span><ChevronRight className="w-4 h-4" /></Link> : <span className="opacity-40 px-4 py-2.5">Hết chương mới</span>}
            </div>
          </div>
        )}
      </main>

      {showDrawer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="w-80 max-w-[85vw] bg-white text-stone-900 h-full flex flex-col shadow-2xl">
            <div className="p-4 border-b border-stone-200 flex items-center justify-between">
              <span className="font-bold text-sm">Mục lục ({chaptersList.length} chương)</span>
              <button onClick={() => setShowDrawer(false)} className="p-1 rounded hover:bg-stone-100"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
              {chaptersList.map((c) => {
                const isCurrent = c.number === currentNum;
                return (
                  <Link key={c.id} href={"/read/" + storyId + "/" + c.number} onClick={() => setShowDrawer(false)} className={"block px-4 py-3 text-xs transition " + (isCurrent ? "bg-amber-50 text-amber-900 font-bold border-l-4 border-amber-700" : "hover:bg-stone-50 text-stone-700")}>
                    <div className="line-clamp-1">{c.title_vi || c.title_source || ("Chương " + c.number)}</div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
