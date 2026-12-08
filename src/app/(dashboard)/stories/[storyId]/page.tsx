"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Download,
  Play,
  Plus,
  Trash2,
  Upload,
  Copy,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { GLOSSARY_TYPES } from "@/lib/validators";

interface ChapterRow { id: string; number: number; title_source: string; title_vi: string; status: "pending" | "translating" | "done" | "error"; }
interface GlossaryEntry { id: string; source_name: string; target_name: string; type: string; note: string; }
interface AddressTerm { id: string; from_char: string; to_char: string; form: string; }

export default function StoryDetailPage({ params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = use(params);
  const [story, setStory] = useState<any>(null);
  const [chapters, setChapters] = useState<ChapterRow[]>([]);
  const [glossary, setGlossary] = useState<GlossaryEntry[]>([]);
  const [addressTerms, setAddressTerms] = useState<AddressTerm[]>([]);
  const [glossaryLoaded, setGlossaryLoaded] = useState(false);
const [addressTermsLoaded, setAddressTermsLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<"chapters" | "glossary" | "address" | "export">("chapters");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchStatus, setBatchStatus] = useState<string>("");
  const [isBatchRunning, setIsBatchRunning] = useState(false);
const [translatingChapterId, setTranslatingChapterId] = useState<string | null>(null);
  const [addMode, setAddMode] = useState<"none" | "single" | "batch" | "url">("none");

const [urlInput, setUrlInput] = useState("");
const [urlCount, setUrlCount] = useState(10);
const [urlLoading, setUrlLoading] = useState(false);
const [urlImporting, setUrlImporting] = useState(false);
const [urlPreview, setUrlPreview] = useState<
  { number: number; title_source: string; source_text: string }[]
>([]);

// Quản lý quá trình nhập nhiều chương từ URL
const [urlNextUrl, setUrlNextUrl] = useState<string | null>(null);
const [urlDone, setUrlDone] = useState(false);
const [urlProgress, setUrlProgress] = useState({
  fetched: 0,
  imported: 0,
  skipped: 0,
});
const [urlImportError, setUrlImportError] = useState("");

type ImportJob = {
  id: string;
  start_url: string;
  next_url: string | null;
  target_count: number;
  fetched_count: number;
  imported_count: number;
  skipped_count: number;
  status: "pending" | "running" | "paused" | "completed" | "error";
  error_message: string | null;
};

const [urlImportJob, setUrlImportJob] = useState<ImportJob | null>(null);
const [urlJobLoading, setUrlJobLoading] = useState(false);
  const [chNum, setChNum] = useState(1);
  const [chTitleSrc, setChTitleSrc] = useState("");
  const [chSourceText, setChSourceText] = useState("");
  const [batchText, setBatchText] = useState("");
  const [batchStartNum, setBatchStartNum] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState("");

  const [gSrc, setGSrc] = useState("");
  const [gTgt, setGTgt] = useState("");
  const [gType, setGType] = useState<string>("người");
  const [gNote, setGNote] = useState("");

  const [aFrom, setAFrom] = useState("");
  const [aTo, setATo] = useState("");
  const [aForm, setAForm] = useState("");

  const [exportFormat, setExportFormat] = useState<"txt" | "docx" | "epub">("epub");
  const [exportFrom, setExportFrom] = useState<string>("");
  const [exportTo, setExportTo] = useState<string>("");

  async function loadAll() {
    const [sRes, cRes, gRes, aRes] = await Promise.all([
      fetch("/api/stories/" + storyId),
      fetch("/api/stories/" + storyId + "/chapters"),
      fetch("/api/stories/" + storyId + "/glossary"),
      fetch("/api/stories/" + storyId + "/address-terms"),
    ]);
    if (sRes.ok) setStory((await sRes.json()).story);
    if (cRes.ok) {
      const chList = (await cRes.json()).chapters || [];
      setChapters(chList);
      const nextNum = chList.length > 0 ? Math.max(...chList.map((c: any) => c.number)) + 1 : 1;
      setChNum(nextNum);
      setBatchStartNum(nextNum);
    }
    if (gRes.ok) setGlossary((await gRes.json()).entries || []);
    if (aRes.ok) setAddressTerms((await aRes.json()).terms || []);
  }

  useEffect(() => {
  async function loadInitialData() {
    const [sRes, cRes, jobRes] = await Promise.all([
      fetch("/api/stories/" + storyId),
      fetch("/api/stories/" + storyId + "/chapters"),
      fetch("/api/stories/" + storyId + "/chapters/import-jobs"),
    ]);

    if (sRes.ok) setStory((await sRes.json()).story);

    if (cRes.ok) {
      const chList = (await cRes.json()).chapters || [];
      setChapters(chList);

      const nextNum = chList.length > 0
        ? Math.max(...chList.map((c: ChapterRow) => c.number)) + 1
        : 1;

      setChNum(nextNum);
      setBatchStartNum(nextNum);
    }
        if (jobRes.ok) {
      const jobData = await jobRes.json();

      if (jobData.job) {
        setUrlImportJob(jobData.job);
        setUrlProgress({
          fetched: jobData.job.fetched_count,
          imported: jobData.job.imported_count,
          skipped: jobData.job.skipped_count,
        });

        if (jobData.job.next_url) {
          setUrlInput(jobData.job.next_url);
        }

        if (jobData.job.status === "completed") {
          setUrlDone(true);
        }
      }
    }
  }

  loadInitialData();
}, [storyId]);
async function handleTabChange(tabId: "chapters" | "glossary" | "address" | "export") {
  setActiveTab(tabId);

  if (tabId === "glossary" && !glossaryLoaded) {
    const res = await fetch("/api/stories/" + storyId + "/glossary");
    if (res.ok) {
      setGlossary((await res.json()).entries || []);
      setGlossaryLoaded(true);
    }
  }

  if (tabId === "address" && !addressTermsLoaded) {
    const res = await fetch("/api/stories/" + storyId + "/address-terms");
    if (res.ok) {
      setAddressTerms((await res.json()).terms || []);
      setAddressTermsLoaded(true);
    }
  }
}
  async function handleAddSingleChapter(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedbackMsg("");
    const res = await fetch("/api/stories/" + storyId + "/chapters", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: Number(chNum), title_source: chTitleSrc, source_text: chSourceText }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) { setFeedbackMsg(data.error || "Lỗi thêm chương"); return; }
    setChTitleSrc(""); setChSourceText(""); setAddMode("none"); loadAll();
  }

  async function handleBatchUpload(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedbackMsg("");
    const res = await fetch("/api/stories/" + storyId + "/chapters", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "batch", raw_text: batchText, start_number: Number(batchStartNum) }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) { setFeedbackMsg(data.error || "Lỗi tách chương hàng loạt"); return; }
    setBatchText(""); setAddMode("none");
    setFeedbackMsg("Đã nhập thành công " + data.insertedCount + " chương!");
    loadAll();
  }


async function handleFetchFromUrl(e: React.FormEvent) {
  e.preventDefault();

  setUrlLoading(true);
  setUrlPreview([]);
  setUrlNextUrl(null);
  setUrlDone(false);
  setUrlProgress({
    fetched: 0,
    imported: 0,
    skipped: 0,
  });
  setUrlImportError("");
  setFeedbackMsg("");

  try {
    const requestedCount = Number(urlCount);

    if (!Number.isInteger(requestedCount) || requestedCount < 1) {
      throw new Error("Số chương cần lấy phải lớn hơn 0.");
    }

    const res = await fetch(
      "/api/stories/" + storyId + "/chapters/import-url",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: urlInput.trim(),
          count: Math.min(requestedCount, 10),
        }),
      }
    );

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Không lấy được chương.");
    }

    const fetchedChapters = data.chapters || [];

    setUrlPreview(fetchedChapters);
    setUrlNextUrl(data.nextUrl || null);
    setUrlDone(data.done === true);

    setUrlProgress({
      fetched: fetchedChapters.length,
      imported: 0,
      skipped: 0,
    });

    setFeedbackMsg(
      "Đã lấy xem trước " +
        fetchedChapters.length +
        " chương. Hãy kiểm tra trước khi nhập."
    );
  } catch (error) {
    setUrlImportError(
      error instanceof Error ? error.message : "Có lỗi khi lấy chương."
    );

    setFeedbackMsg(
      error instanceof Error ? error.message : "Có lỗi khi lấy chương."
    );
  } finally {
    setUrlLoading(false);
  }
}


async function handleImportUrlChapters() {
  if (urlImporting) return;

  const existingJob =
    urlImportJob && urlImportJob.status !== "completed"
      ? urlImportJob
      : null;

  if (urlPreview.length === 0 && !existingJob?.next_url) return;

  setUrlImporting(true);
  setUrlImportError("");
  setFeedbackMsg("");

  let jobId: string | null = existingJob?.id || null;
  let fetched = existingJob?.fetched_count || 0;
  let imported = existingJob?.imported_count || 0;
  let skipped = existingJob?.skipped_count || 0;

  const targetCount = existingJob?.target_count || Number(urlCount);

  let batch = urlPreview;
  let nextUrl = existingJob?.next_url || urlNextUrl;
  let followingUrl: string | null =
    urlPreview.length > 0 ? urlNextUrl : null;
  let done = false;

  async function saveJobProgress(
    status: "running" | "paused" | "completed" | "error",
    errorMessage: string | null = null
  ) {
    if (!jobId) return;

    const res = await fetch(
      "/api/stories/" + storyId + "/chapters/import-jobs",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: jobId,
          next_url: nextUrl,
          fetched_count: fetched,
          imported_count: imported,
          skipped_count: skipped,
          status,
          error_message: errorMessage,
        }),
      }
    );

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Không lưu được tiến độ nhập.");
    }

    setUrlImportJob(data.job);
  }

  try {
    if (!jobId) {
      const startUrl = urlInput.trim();

      if (!startUrl) {
        throw new Error("Bạn chưa nhập link chương.");
      }

      const createRes = await fetch(
        "/api/stories/" + storyId + "/chapters/import-jobs",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            start_url: startUrl,
            next_url: startUrl,
            target_count: targetCount,
          }),
        }
      );

      const createData = await createRes.json();

      if (!createRes.ok) {
        throw new Error(createData.error || "Không tạo được tác vụ nhập.");
      }

      jobId = createData.job.id;
      setUrlImportJob(createData.job);

      nextUrl = startUrl;
      followingUrl = urlNextUrl;
    }

    await saveJobProgress("running");

    if (fetched >= targetCount) {
      nextUrl = null;
      await saveJobProgress("completed");

      setUrlPreview([]);
      setUrlNextUrl(null);
      setUrlDone(true);
      setFeedbackMsg("Đã hoàn tất nhập " + fetched + " chương.");
      setAddMode("none");
      await loadAll();
      return;
    }

    if (batch.length === 0 && nextUrl) {
      const res = await fetch(
        "/api/stories/" + storyId + "/chapters/import-url",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: nextUrl,
            count: Math.min(10, targetCount - fetched),
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Không lấy lại được đợt chương đang dở.");
      }

      batch = data.chapters || [];
      followingUrl = data.nextUrl || null;
      done = data.done === true;

      setUrlPreview(batch);
      setUrlNextUrl(followingUrl);
      setUrlDone(done);
    }

    while (batch.length > 0) {
      const saveRes = await fetch(
        "/api/stories/" + storyId + "/chapters",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "import_structured",
            chapters: batch,
          }),
        }
      );

      const saveData = await saveRes.json();

      if (!saveRes.ok) {
        throw new Error(saveData.error || "Không lưu được chương.");
      }

      fetched += batch.length;
      imported += Number(saveData.insertedCount || 0);
      skipped += Number(saveData.skippedCount || 0);

      nextUrl = followingUrl;

      setUrlProgress({ fetched, imported, skipped });

      await saveJobProgress("running");

      setFeedbackMsg(
        "Đã xử lý " +
          fetched +
          " chương — thêm mới: " +
          imported +
          ", bỏ qua: " +
          skipped +
          "."
      );

      if (done || !nextUrl || fetched >= targetCount) {
        break;
      }

      const currentFetchUrl = nextUrl;

      const res = await fetch(
        "/api/stories/" + storyId + "/chapters/import-url",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: currentFetchUrl,
            count: Math.min(10, targetCount - fetched),
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Không lấy được đợt chương tiếp theo.");
      }

      batch = data.chapters || [];
      followingUrl = data.nextUrl || null;
      done = data.done === true;

      setUrlPreview(batch);
      setUrlNextUrl(followingUrl);
      setUrlDone(done);

      if (batch.length === 0) {
        nextUrl = followingUrl;
        break;
      }
    }

    const finalStatus =
      done || !nextUrl || fetched >= targetCount
        ? "completed"
        : "paused";

    await saveJobProgress(finalStatus);

    setUrlPreview([]);
    setUrlNextUrl(nextUrl);
    setUrlDone(finalStatus === "completed");

    if (finalStatus === "paused" && nextUrl) {
      setUrlInput(nextUrl);
      setFeedbackMsg(
        "Đã xử lý " +
          fetched +
          " chương, thêm mới " +
          imported +
          ", bỏ qua " +
          skipped +
          ". Đã lưu tiến độ, bạn có thể tiếp tục sau."
      );
    } else {
      setUrlInput("");
      setFeedbackMsg(
        "Hoàn tất! Đã xử lý " +
          fetched +
          " chương, thêm mới " +
          imported +
          ", bỏ qua " +
          skipped +
          "."
      );
    }

    setAddMode("none");
    await loadAll();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Có lỗi khi nhập chương.";

    setUrlImportError(message);

    try {
      await saveJobProgress("error", message);
    } catch {}

    setFeedbackMsg(
      "Đã dừng nhập. " +
        message +
        " Đã xử lý " +
        fetched +
        " chương; thêm mới " +
        imported +
        ", bỏ qua " +
        skipped +
        "."
    );

    await loadAll();
  } finally {
    setUrlImporting(false);
  }
}






  function handleTxtFileSelect(e: React.ChangeEvent<HTMLInputElement>, target: "single" | "batch") {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || "");
      if (target === "single") setChSourceText(content);
      else setBatchText(content);
    };
    reader.readAsText(file, "utf-8");
  }

  async function handleDeleteChapter(chapterId: string) {
    await fetch("/api/stories/" + storyId + "/chapters/" + chapterId, { method: "DELETE" });
    loadAll();
  }

async function translateOneChapter(ch: ChapterRow): Promise<boolean> {
  setTranslatingChapterId(ch.id);
  setChapters((prev) =>
    prev.map((item) =>
      item.id === ch.id ? { ...item, status: "translating" } : item
    )
  );

  try {
    const prepRes = await fetch(
      "/api/stories/" + storyId + "/chapters/" + ch.id + "/prepare",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forceReset: false }),
      }
    );

    if (!prepRes.ok) {
      throw new Error("Không thể chuẩn bị chương để dịch.");
    }

    const { chunks, translationContext } = await prepRes.json();

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];

      if (chunk.status === "done") continue;

      setBatchStatus(
        "Đang dịch Chương " + ch.number +
        " - Phần " + (i + 1) + "/" + chunks.length
      );

      const streamRes = await fetch("/api/translate/chunk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chunkId: chunk.id,
          translationContext,
        }),
      });

      if (!streamRes.ok) {
        throw new Error("Lỗi khi gửi yêu cầu dịch.");
      }

      const result = await streamRes.text();

      if (result.includes("[__CHUNK_ERROR__]")) {
        throw new Error(
          result.split("[__CHUNK_ERROR__]")[1] || "Lỗi dịch nội dung."
        );
      }
    }

    const mergeRes = await fetch(
      "/api/stories/" + storyId + "/chapters/" + ch.id + "/merge",
      { method: "POST" }
    );

    if (!mergeRes.ok) {
      throw new Error("Không thể ghép nội dung đã dịch.");
    }

    const mergeData = await mergeRes.json();

    setChapters((prev) =>
      prev.map((item) =>
        item.id === ch.id
          ? { ...item, status: mergeData.chapter.status }
          : item
      )
    );

    return mergeData.chapter.status === "done";
  } catch (error) {
    await fetch(
      "/api/stories/" + storyId + "/chapters/" + ch.id + "/merge",
      { method: "POST" }
    );

    setChapters((prev) =>
      prev.map((item) =>
        item.id === ch.id ? { ...item, status: "error" } : item
      )
    );

    setFeedbackMsg(
      "Lỗi dịch Chương " + ch.number + ": " +
      (error instanceof Error ? error.message : "Lỗi không xác định")
    );

    return false;
  } finally {
    setTranslatingChapterId(null);
    setBatchStatus("");
  }
}


  async function handleBatchTranslateSelected() {
  if (selectedIds.length === 0 || isBatchRunning) return;

  setIsBatchRunning(true);

  const ordered = chapters.filter((c) => selectedIds.includes(c.id));
  let successCount = 0;
  let errorCount = 0;

  try {
    for (let i = 0; i < ordered.length; i++) {
      const ch = ordered[i];

      setBatchStatus(
        "Đang dịch Chương " + ch.number +
        " (" + (i + 1) + "/" + ordered.length + ")..."
      );

      const success = await translateOneChapter(ch);

      if (success) successCount++;
      else errorCount++;
    }

    setBatchStatus(
      "Hoàn tất! Thành công: " + successCount +
      " chương, lỗi: " + errorCount + " chương."
    );

    setSelectedIds([]);
  } finally {
    setIsBatchRunning(false);
    setTranslatingChapterId(null);
  }
}

  async function handleAddGlossary(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/stories/" + storyId + "/glossary", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_name: gSrc, target_name: gTgt, type: gType, note: gNote }),
    });
    if (res.ok) { setGSrc(""); setGTgt(""); setGNote(""); loadAll(); }
  }

  async function handleDeleteGlossary(id: string) {
    await fetch("/api/stories/" + storyId + "/glossary?id=" + id, { method: "DELETE" });
    loadAll();
  }

  function handleExportJson(data: any, filename: string) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportJson(e: React.ChangeEvent<HTMLInputElement>, endpoint: "glossary" | "address-terms", keyName: "entries" | "terms") {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || "[]"));
        const payload = Array.isArray(parsed) ? { [keyName]: parsed } : parsed;
        const res = await fetch("/api/stories/" + storyId + "/" + endpoint, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
        });
        if (res.ok) loadAll();
      } catch { setFeedbackMsg("File JSON không đúng định dạng."); }
    };
    reader.readAsText(file, "utf-8");
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/stories/" + storyId + "/address-terms", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from_char: aFrom, to_char: aTo, form: aForm }),
    });
    if (res.ok) { setAFrom(""); setATo(""); setAForm(""); loadAll(); }
  }

  async function handleDeleteAddress(id: string) {
    await fetch("/api/stories/" + storyId + "/address-terms?id=" + id, { method: "DELETE" });
    loadAll();
  }

  if (!story) return <div className="py-12 text-center text-sm text-stone-400">Đang tải thông tin truyện...</div>;

  const statusLabels: Record<string, { text: string; cls: string }> = {
    pending: { text: "Chưa dịch", cls: "bg-stone-100 text-stone-600" },
    translating: { text: "Đang dịch", cls: "bg-amber-100 text-amber-800" },
    done: { text: "Đã xong", cls: "bg-emerald-100 text-emerald-800" },
    error: { text: "Có lỗi", cls: "bg-red-100 text-red-700" },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link href="/" className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" />Quay lại tủ truyện
          </Link>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-stone-900">{story.title}</h1>
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">{story.genre}</span>
          </div>
        </div>
        {chapters.length > 0 && (
          <Link href={"/read/" + storyId + "/" + (story.last_read_chapter_number || chapters[0].number)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium self-start">
            <BookOpen className="w-4 h-4" />Đọc truyện ngay
          </Link>
        )}
      </div>

      {feedbackMsg && <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">{feedbackMsg}</div>}

      <div className="flex border-b border-stone-200 gap-6 text-sm">
        {[
          { id: "chapters", label: "Danh sách chương (" + chapters.length + ")" },
          { id: "glossary", label: "Bảng tên (" + glossary.length + ")" },
          { id: "address", label: "Xưng hô (" + addressTerms.length + ")" },
          { id: "export", label: "Xuất file" },
        ].map((tab) => (
          <button key={tab.id} onClick={() => handleTabChange(tab.id as "chapters" | "glossary" | "address" | "export")} className={"pb-2.5 font-medium border-b-2 transition " + (activeTab === tab.id ? "border-stone-900 text-stone-900" : "border-transparent text-stone-500 hover:text-stone-800")}>
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "chapters" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button onClick={() => setAddMode(addMode === "single" ? "none" : "single")} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-900 text-white text-xs font-medium"><Plus className="w-3.5 h-3.5" />Thêm 1 chương</button>
              <button onClick={() => setAddMode(addMode === "batch" ? "none" : "batch")} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-stone-300 text-stone-800 text-xs font-medium hover:bg-stone-50"><Upload className="w-3.5 h-3.5" />Thêm hàng loạt (.txt)</button>
            <button
  onClick={() => {
    setAddMode(addMode === "url" ? "none" : "url");
    setUrlPreview([]);
    setFeedbackMsg("");
  }}
  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium hover:bg-amber-100"
>
  <Download className="w-3.5 h-3.5" />
  Nhập từ URL
</button>
            </div>
            {selectedIds.length > 0 && (
              <button onClick={handleBatchTranslateSelected} disabled={isBatchRunning} className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white text-xs font-medium"><Play className="w-3.5 h-3.5" />Dịch các chương đã chọn ({selectedIds.length})</button>
            )}
          </div>

          {batchStatus && <div className="p-3 rounded-lg bg-stone-900 text-white text-xs font-medium">{batchStatus}</div>}

          {addMode === "single" && (
            <form onSubmit={handleAddSingleChapter} className="bg-white p-4 rounded-xl border border-stone-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Số chương</label>
                  <input type="number" required min={1} value={chNum} onChange={(e) => setChNum(Number(e.target.value))} className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Tiêu đề convert</label>
                  <input type="text" value={chTitleSrc} onChange={(e) => setChTitleSrc(e.target.value)} placeholder="VD: Chương 1: Khởi đầu" className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-sm" />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium">Nội dung convert gốc</label>
                  <label className="text-xs text-amber-700 hover:underline cursor-pointer">Nạp từ file .txt<input type="file" accept=".txt" className="hidden" onChange={(e) => handleTxtFileSelect(e, "single")} /></label>
                </div>
                <textarea rows={8} required value={chSourceText} onChange={(e) => setChSourceText(e.target.value)} placeholder="Dán nội dung chương convert vào đây..." className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-mono" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAddMode("none")} className="px-3 py-1.5 text-xs text-stone-600">Đóng</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-medium">{submitting ? "Đang lưu..." : "Lưu chương"}</button>
              </div>
            </form>
          )}

          {addMode === "batch" && (
            <form onSubmit={handleBatchUpload} className="bg-white p-4 rounded-xl border border-stone-200 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-stone-600">Hệ thống tự tách chương theo dòng tiêu đề dạng <b>Chương N</b> hoặc <b>第N章</b>.</p>
                <label className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium cursor-pointer">Chọn file .txt<input type="file" accept=".txt" className="hidden" onChange={(e) => handleTxtFileSelect(e, "batch")} /></label>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Số chương bắt đầu</label>
                <input type="number" min={1} value={batchStartNum} onChange={(e) => setBatchStartNum(Number(e.target.value))} className="w-32 px-3 py-1.5 rounded-lg border border-stone-300 text-sm" />
              </div>
              <textarea rows={8} required value={batchText} onChange={(e) => setBatchText(e.target.value)} placeholder="Dán toàn bộ văn bản nhiều chương hoặc chọn file .txt ở trên..." className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs font-mono" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAddMode("none")} className="px-3 py-1.5 text-xs text-stone-600">Đóng</button>
                <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-medium">{submitting ? "Đang tách & lưu..." : "Tách chương và lưu"}</button>
              </div>
            </form>
          )}

{addMode === "url" && (
  <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-3">
    <div>
      <h3 className="text-sm font-semibold text-stone-900">
        Nhập chương từ website
      </h3>
      <p className="text-xs text-stone-500 mt-1">
        Dán link một chương công khai. Hệ thống sẽ lần theo liên kết chương tiếp theo.
      </p>
    </div>

    <form onSubmit={handleFetchFromUrl} className="space-y-3">
      <div>
        <label className="block text-xs font-medium mb-1">
          Link chương đầu tiên
        </label>
        <input
          type="url"
          required
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://metruyenchu.com.vn/..."
          className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
        />
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">
          Số chương muốn lấy
        </label>
        <input
          type="number"
          min={1}
          max={2000}
          required
          value={urlCount}
          onChange={(e) => setUrlCount(Number(e.target.value))}
          className="w-28 px-3 py-2 rounded-lg border border-stone-300 text-sm"
        />
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setAddMode("none");
            setUrlPreview([]);
          }}
          className="px-3 py-1.5 text-xs text-stone-600"
        >
          Đóng
        </button>
        <button
          type="submit"
          disabled={urlLoading}
          className="px-4 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-medium disabled:opacity-50"
        >
          {urlLoading ? "Đang lấy chương..." : "Lấy chương xem trước"}
        </button>
      </div>
    </form>

    {urlImportJob && urlImportJob.status !== "completed" && (
  <div className="border border-blue-200 bg-blue-50 rounded-lg p-4 space-y-3">
    <p className="text-sm font-semibold text-blue-900">
      Có tác vụ nhập chương chưa hoàn tất
    </p>

    <p className="text-xs text-blue-800">
      Đã xử lý {urlImportJob.fetched_count}/{urlImportJob.target_count} chương.
      Thêm mới: {urlImportJob.imported_count}, bỏ qua: {urlImportJob.skipped_count}.
    </p>

    {urlImportJob.error_message && (
      <p className="text-xs text-red-600">
        Lỗi lần trước: {urlImportJob.error_message}
      </p>
    )}

    <button
      type="button"
      onClick={handleImportUrlChapters}
      disabled={urlImporting || urlJobLoading}
      className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
    >
      {urlImporting ? "Đang tiếp tục..." : "Tiếp tục nhập chương"}
    </button>
  </div>
)}
    {urlPreview.length > 0 && (
      <div className="border-t border-stone-200 pt-3 space-y-3">
        <p className="text-xs font-semibold text-stone-800">
          Đã tìm thấy {urlPreview.length} chương
        </p>

        <div className="max-h-72 overflow-y-auto space-y-2">
          {urlPreview.map((ch) => {
            const exists = chapters.some((item) => item.number === ch.number);

            return (
              <div
                key={ch.number}
                className="p-3 rounded-lg border border-stone-200 bg-stone-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-stone-900">
                    Chương {ch.number}: {ch.title_source}
                  </p>
                  <span className={
                    exists
                      ? "text-[10px] text-stone-500 bg-stone-200 px-2 py-1 rounded"
                      : "text-[10px] text-emerald-700 bg-emerald-50 px-2 py-1 rounded"
                  }>
                    {exists ? "Đã tồn tại" : "Chương mới"}
                  </span>
                </div>
                <p className="text-xs text-stone-500 mt-2 whitespace-pre-line line-clamp-3">
                  {ch.source_text.slice(0, 350)}
                </p>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleImportUrlChapters}
            disabled={urlImporting || urlPreview.every((ch) =>
              chapters.some((item) => item.number === ch.number)
            )}
            className="px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-medium disabled:opacity-50"
          >
            {urlImporting ? "Đang nhập..." : "Nhập các chương mới"}
          </button>
        </div>
      </div>
    )}
  </div>
)}

          <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
            {chapters.length === 0 ? <div className="p-8 text-center text-xs text-stone-400">Chưa có chương nào.</div> : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-[11px] uppercase text-stone-500">
                    <th className="p-3 w-8"><input type="checkbox" checked={selectedIds.length === chapters.length && chapters.length > 0} onChange={(e) => setSelectedIds(e.target.checked ? chapters.map((c) => c.id) : [])} /></th>
                    <th className="p-3 w-20">Chương</th>
                    <th className="p-3">Tiêu đề</th>
                    <th className="p-3 w-28">Trạng thái</th>
                    <th className="p-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-xs">
                  {chapters.map((ch) => {
                    const st = statusLabels[ch.status] || statusLabels.pending;
                    return (
                      <tr key={ch.id} className="hover:bg-stone-50">
                        <td className="p-3"><input type="checkbox" checked={selectedIds.includes(ch.id)} onChange={(e) => { if (e.target.checked) setSelectedIds([...selectedIds, ch.id]); else setSelectedIds(selectedIds.filter((id) => id !== ch.id)); }} /></td>
                        <td className="p-3 font-semibold text-stone-800">#{ch.number}</td>
                        <td className="p-3">
                          <div className="font-medium text-stone-900">{ch.title_vi || ch.title_source || ("Chương " + ch.number)}</div>
                          {ch.title_vi && ch.title_source && <div className="text-[11px] text-stone-400">{ch.title_source}</div>}
                        </td>
                        <td className="p-3"><span className={"px-2 py-0.5 rounded-full text-[11px] font-medium " + st.cls}>{st.text}</span></td>
                        <td className="p-3 text-right space-x-2">
                          <Link href={"/read/" + storyId + "/" + ch.number} className="inline-block px-2.5 py-1 rounded bg-stone-100 hover:bg-stone-200 text-stone-800 font-medium">Đọc</Link>
                         <button
  onClick={() => translateOneChapter(ch)}
  disabled={isBatchRunning || translatingChapterId !== null || ch.status === "done"}
  className="inline-block px-2.5 py-1 rounded bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white font-medium"
>
  {translatingChapterId === ch.id
    ? "Đang dịch..."
    : ch.status === "done"
      ? "Đã dịch"
      : "Dịch ngay"}
</button>
                          <Link href={"/stories/" + storyId + "/chapters/" + ch.id + "/edit"} className="inline-block px-2.5 py-1 rounded bg-stone-900 hover:bg-stone-800 text-white font-medium">Dịch / Sửa</Link>
                          <button onClick={() => handleDeleteChapter(ch.id)} className="p-1 text-stone-400 hover:text-red-600 align-middle"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {activeTab === "glossary" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-4 rounded-xl border border-stone-200">
            <form onSubmit={handleAddGlossary} className="flex flex-wrap items-center gap-2 flex-1">
              <input type="text" required value={gSrc} onChange={(e) => setGSrc(e.target.value)} placeholder="Tên convert" className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs" />
              <input type="text" required value={gTgt} onChange={(e) => setGTgt(e.target.value)} placeholder="Tên dịch chuẩn" className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs" />
              <select value={gType} onChange={(e) => setGType(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs bg-white">
                {GLOSSARY_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
              </select>
              <input type="text" value={gNote} onChange={(e) => setGNote(e.target.value)} placeholder="Ghi chú" className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs" />
              <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-medium">+ Thêm</button>
            </form>
            <div className="flex items-center gap-2">
              <label className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium cursor-pointer hover:bg-stone-50">Nhập JSON<input type="file" accept=".json" className="hidden" onChange={(e) => handleImportJson(e, "glossary", "entries")} /></label>
              <button onClick={() => handleExportJson(glossary, "glossary_" + storyId + ".json")} className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-50">Xuất JSON</button>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead><tr className="border-b border-stone-200 bg-stone-50 text-stone-500 uppercase text-[11px]"><th className="p-3">Tên gốc</th><th className="p-3">Tên dịch</th><th className="p-3">Loại</th><th className="p-3">Ghi chú</th><th className="p-3 text-right">Xóa</th></tr></thead>
              <tbody className="divide-y divide-stone-100">
                {glossary.map((g) => (
                  <tr key={g.id}><td className="p-3 font-medium">{g.source_name}</td><td className="p-3 text-amber-800 font-semibold">{g.target_name}</td><td className="p-3">{g.type}</td><td className="p-3 text-stone-500">{g.note}</td><td className="p-3 text-right"><button onClick={() => handleDeleteGlossary(g.id)} className="text-stone-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "address" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-4 rounded-xl border border-stone-200">
            <form onSubmit={handleAddAddress} className="flex flex-wrap items-center gap-2 flex-1">
              <input type="text" required value={aFrom} onChange={(e) => setAFrom(e.target.value)} placeholder="Người gọi" className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs" />
              <input type="text" required value={aTo} onChange={(e) => setATo(e.target.value)} placeholder="Người được gọi" className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs" />
              <input type="text" required value={aForm} onChange={(e) => setAForm(e.target.value)} placeholder="Cách xưng hô" className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs w-64" />
              <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-medium">+ Thêm</button>
            </form>
            <div className="flex items-center gap-2">
              <label className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium cursor-pointer hover:bg-stone-50">Nhập JSON<input type="file" accept=".json" className="hidden" onChange={(e) => handleImportJson(e, "address-terms", "terms")} /></label>
              <button onClick={() => handleExportJson(addressTerms, "xungho_" + storyId + ".json")} className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-50">Xuất JSON</button>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead><tr className="border-b border-stone-200 bg-stone-50 text-stone-500 uppercase text-[11px]"><th className="p-3">Người gọi</th><th className="p-3">Người được gọi</th><th className="p-3">Quy tắc xưng hô</th><th className="p-3 text-right">Xóa</th></tr></thead>
              <tbody className="divide-y divide-stone-100">
                {addressTerms.map((t) => (
                  <tr key={t.id}><td className="p-3 font-medium">{t.from_char}</td><td className="p-3 font-medium">{t.to_char}</td><td className="p-3 text-amber-800">{t.form}</td><td className="p-3 text-right"><button onClick={() => handleDeleteAddress(t.id)} className="text-stone-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "export" && (
        <div className="bg-white p-6 rounded-xl border border-stone-200 max-w-lg space-y-4">
          <h2 className="font-bold text-sm text-stone-900">Xuất file truyện đã dịch</h2>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-medium mb-1">Từ chương số</label><input type="number" min={1} value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} placeholder="Tất cả" className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-sm" /></div>
            <div><label className="block text-xs font-medium mb-1">Đến chương số</label><input type="number" min={1} value={exportTo} onChange={(e) => setExportTo(e.target.value)} placeholder="Tất cả" className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-sm" /></div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(["epub", "docx", "txt"] as const).map((fmt) => (
              <button key={fmt} type="button" onClick={() => setExportFormat(fmt)} className={"py-2 rounded-lg border text-xs font-semibold uppercase transition " + (exportFormat === fmt ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 text-stone-700 hover:bg-stone-50")}>.{fmt}</button>
            ))}
          </div>
          <a href={"/api/stories/" + storyId + "/export?format=" + exportFormat + (exportFrom ? "&from=" + exportFrom : "") + (exportTo ? "&to=" + exportTo : "")} className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium transition">
            <Download className="w-4 h-4" />Tải xuống file .{exportFormat.toUpperCase()}
          </a>
        </div>
      )}
    </div>
  );
}
