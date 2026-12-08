"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Download,
  Play,
  Pause,
  Plus,
  Trash2,
  Upload,
  Copy,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import {
  ALLOWED_SOURCE_ORIGINS,
  buildBookmarkletCode,
  isAllowedSourceUrl,
  parseChapterHtmlInBrowser,
  type ParsedSourceChapter,
} from "@/lib/chapter-url-parser";

interface DiagnosticLog {
  id: number;
  time: string;
  level: "info" | "ok" | "error";
  text: string;
}

const DEFAULT_SAMPLE_URL =
  "https://metruyenchu.com.vn/toan-dan-hai-dao-cau-sinh-ta-co-the-nghe-duoc-van-vat-tieng-long/chuong-1-E1cQVZhJ0hxz";

const emptySubscribe = () => () => {};

export default function TestBookmarkletPage() {
  const appOrigin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ""
  );
  const [sourceUrl, setSourceUrl] = useState(DEFAULT_SAMPLE_URL);
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [verifiedOrigin, setVerifiedOrigin] = useState("");
  const [sessionToken, setSessionToken] = useState("");
  const [isTestingSeq, setIsTestingSeq] = useState(false);
  const [previewChapters, setPreviewChapters] = useState<ParsedSourceChapter[]>([]);
  const [logs, setLogs] = useState<DiagnosticLog[]>([]);
  const [copied, setCopied] = useState(false);

  const sourceWindowRef = useRef<Window | null>(null);
  const sessionTokenRef = useRef("");
  const pauseRef = useRef(false);
  const pendingFetchRef = useRef<{
    url: string;
    resolve: (res: { status: number; html: string; url: string }) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const logSeqRef = useRef(1);

  function addLog(level: DiagnosticLog["level"], text: string) {
    const id = logSeqRef.current++;
    const time = new Date().toLocaleTimeString("vi-VN");
    setLogs((prev) => [{ id, time, level, text }, ...prev].slice(0, 60));
  }

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (!ALLOWED_SOURCE_ORIGINS.includes(event.origin as (typeof ALLOWED_SOURCE_ORIGINS)[number])) {
        return;
      }

      if (sourceWindowRef.current && event.source !== sourceWindowRef.current) {
        return;
      }

      const data = event.data;
      if (!data || typeof data !== "object") return;

      if (data.type === "TKC_BRIDGE_HELLO") {
        const token = sessionTokenRef.current;
        if (!token) {
          addLog("error", "Nhận TKC_BRIDGE_HELLO nhưng chưa có sessionToken.");
          return;
        }
        setBridgeConnected(true);
        setVerifiedOrigin(event.origin);
        addLog(
          "ok",
          `Nhận TKC_BRIDGE_HELLO từ origin=${event.origin} (window.opener hoạt động, không bị COOP chặn). Đang gửi sessionToken xác thực...`
        );
        try {
          (event.source as Window).postMessage(
            { type: "TKC_SESSION_ACK", sessionToken: token },
            event.origin
          );
        } catch (err) {
          addLog(
            "error",
            "Lỗi gửi TKC_SESSION_ACK: " +
              (err instanceof Error ? err.message : String(err))
          );
        }
        return;
      }

      if (data.sessionToken !== sessionTokenRef.current) {
        addLog("error", `Từ chối message sai sessionToken từ ${event.origin}.`);
        return;
      }

      if (data.type === "TKC_PONG") {
        addLog("ok", `PONG hợp lệ: origin=${data.origin}, url=${data.url}`);
        return;
      }

      if (data.type === "TKC_CHAPTER_HTML") {
        const pending = pendingFetchRef.current;
        if (pending && pending.url === data.url) {
          clearTimeout(pending.timer);
          pendingFetchRef.current = null;
          pending.resolve({
            status: Number(data.status),
            html: String(data.html || ""),
            url: String(data.url),
          });
        }
        return;
      }

      if (data.type === "TKC_FETCH_ERROR") {
        const pending = pendingFetchRef.current;
        if (pending && pending.url === data.url) {
          clearTimeout(pending.timer);
          pendingFetchRef.current = null;
          pending.reject(new Error(String(data.error || "Lỗi fetch từ tab nguồn")));
        }
      }
    }

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, []);

  const bookmarkletCode = appOrigin ? buildBookmarkletCode(appOrigin) : "";

  function handleOpenSourceTab() {
    const trimmed = sourceUrl.trim();
    if (!isAllowedSourceUrl(trimmed)) {
      addLog("error", "URL không hợp lệ hoặc không thuộc metruyenchu.com.vn / metruyenchuvn.com.");
      return;
    }

    const token =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2) + Date.now().toString(36);

    sessionTokenRef.current = token;
    setSessionToken(token);
    setBridgeConnected(false);
    setVerifiedOrigin("");

    // Không dùng noopener để Tab B giữ được window.opener trỏ về Tab A
    const win = window.open(trimmed, "_blank");
    if (!win) {
      addLog("error", "Trình duyệt đã chặn popup window.open. Hãy cho phép popup cho trang này.");
      return;
    }

    sourceWindowRef.current = win;
    addLog(
      "info",
      `Đã mở tab nguồn với sessionToken=${token.slice(0, 8)}... Hãy chuyển sang tab nguồn và bấm Bookmarklet 1 lần.`
    );
  }

  function handlePingBridge() {
    if (!sourceWindowRef.current || sourceWindowRef.current.closed) {
      addLog("error", "Tab nguồn đã đóng hoặc chưa mở.");
      return;
    }
    sourceWindowRef.current.postMessage(
      { type: "TKC_PING", sessionToken: sessionTokenRef.current },
      verifiedOrigin || "*"
    );
    addLog("info", "Đã gửi TKC_PING tới tab nguồn...");
  }

  function fetchViaBridge(url: string): Promise<{ status: number; html: string; url: string }> {
    return new Promise((resolve, reject) => {
      const targetWin = sourceWindowRef.current;
      if (!targetWin || targetWin.closed) {
        reject(new Error("Tab nguồn đã đóng."));
        return;
      }
      if (pendingFetchRef.current) {
        reject(new Error("Đang có một yêu cầu fetch khác chưa hoàn tất."));
        return;
      }

      const timer = setTimeout(() => {
        pendingFetchRef.current = null;
        reject(new Error("Quá thời gian chờ phản hồi từ Bookmarklet (15s)."));
      }, 15000);

      pendingFetchRef.current = { url, resolve, reject, timer };
      targetWin.postMessage(
        {
          type: "TKC_FETCH_CHAPTER",
          sessionToken: sessionTokenRef.current,
          url,
        },
        verifiedOrigin
      );
    });
  }

  async function runSequenceTest(maxChapters: number) {
    if (!bridgeConnected || !verifiedOrigin) {
      addLog("error", "Cầu nối chưa sẵn sàng. Hãy mở tab nguồn và bấm Bookmarklet trước.");
      return;
    }

    setIsTestingSeq(true);
    pauseRef.current = false;
    setPreviewChapters([]);

    let currentUrl: string | null = sourceUrl.trim();
    const visited = new Set<string>();

    try {
      for (let i = 0; i < maxChapters; i++) {
        if (pauseRef.current) {
          addLog("info", `Đã tạm dừng thử nghiệm sau ${i} chương.`);
          break;
        }
        if (!currentUrl || visited.has(currentUrl)) break;
        visited.add(currentUrl);

        addLog("info", `[${i + 1}/${maxChapters}] Đang gửi lệnh fetch qua Bookmarklet: ${currentUrl}`);
        const res = await fetchViaBridge(currentUrl);

        if (res.status !== 200) {
          throw new Error(`Website nguồn trả về HTTP ${res.status}.`);
        }

        const parsed = parseChapterHtmlInBrowser(res.html, res.url);
        setPreviewChapters((prev) => [...prev, parsed]);
        addLog(
          "ok",
          `Đọc thành công Chương ${parsed.number}: "${parsed.title_source}" (${parsed.source_text.length} ký tự). nextUrl=${parsed.nextUrl ? "có" : "không"}`
        );

        currentUrl = parsed.nextUrl;
        if (!currentUrl) {
          addLog("info", "Đã tới chương cuối (không còn nextUrl).");
          break;
        }

        if (i < maxChapters - 1) {
          await new Promise((r) => setTimeout(r, 500));
        }
      }
    } catch (err) {
      addLog(
        "error",
        err instanceof Error ? err.message : "Lỗi trong quá trình chạy thử nghiệm."
      );
    } finally {
      setIsTestingSeq(false);
    }
  }

  async function handleCopyBookmarklet() {
    if (
      !bookmarkletCode ||
      !bookmarkletCode.startsWith("javascript:(function") ||
      bookmarkletCode.includes("React has blocked")
    ) {
      addLog("error", "Mã Bookmarklet chưa sẵn sàng hoặc không hợp lệ.");
      return;
    }
    await navigator.clipboard.writeText(bookmarkletCode);
    setCopied(true);
    addLog("ok", "Đã sao chép mã Bookmarklet hợp lệ vào clipboard.");
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay lại tủ truyện
          </Link>
          <h1 className="text-xl font-bold text-stone-900">
            Thử nghiệm độc lập: Cầu nối Bookmarklet 2 Tab (Giai đoạn 2)
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            Trang này chỉ kiểm tra đọc nội dung công khai qua trình duyệt (không ghi database, không sửa giao diện chính, không đụng hệ thống dịch).
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-stone-900">
            Bước 1: Sao chép mã Bookmarklet và dán vào thanh dấu trang Chrome
          </h2>
          <span className="text-[11px] text-stone-500">
            Origin ứng dụng: <code>{appOrigin || "..."}</code>
          </span>
        </div>

        <textarea
          readOnly
          rows={4}
          value={bookmarkletCode || "Đang tạo mã Bookmarklet..."}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full p-3 rounded-lg border border-stone-300 bg-stone-50 font-mono text-[11px] text-stone-800 break-all"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!bookmarkletCode}
            onClick={handleCopyBookmarklet}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium disabled:opacity-40"
          >
            <Copy className="w-3.5 h-3.5" />
            {copied ? "Đã sao chép mã Bookmarklet" : "Sao chép mã Bookmarklet"}
          </button>
        </div>

        <ol className="list-decimal list-inside text-xs text-stone-600 space-y-1 bg-stone-50 p-3 rounded-lg border border-stone-200">
          <li>Nhấn nút <strong>Sao chép mã Bookmarklet</strong> ở trên (hoặc click vào ô mã để tự chọn toàn bộ và nhấn Ctrl+C).</li>
          <li>Trên Chrome, chuột phải vào thanh dấu trang và chọn <strong>Thêm trang...</strong> (hoặc nhấn <code>Ctrl+Shift+O</code> → chuột phải → <strong>Thêm dấu trang mới</strong>).</li>
          <li>Ô <strong>Tên</strong>: nhập <code>TKC Test Bridge</code>.</li>
          <li>Ô <strong>URL</strong>: xóa trống, dán (<code>Ctrl+V</code>) đoạn mã bắt đầu bằng <code>javascript:(function...</code> vào → bấm <strong>Lưu</strong>.</li>
        </ol>
      </div>

      <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-stone-900">
          Bước 2: Mở tab nguồn & Kiểm tra window.opener / postMessage / origin / sessionToken
        </h2>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://metruyenchu.com.vn/..."
            className="flex-1 px-3 py-2 rounded-lg border border-stone-300 text-xs"
          />
          <button
            type="button"
            onClick={handleOpenSourceTab}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-medium hover:bg-stone-800"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Mở Tab Nguồn (window.open)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
          <span
            className={
              bridgeConnected
                ? "inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium"
                : "inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-stone-100 text-stone-600"
            }
          >
            {bridgeConnected ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Đã kết nối ({verifiedOrigin})
              </>
            ) : (
              "Chưa kết nối Bookmarklet"
            )}
          </span>
          {sessionToken && (
            <span className="inline-flex items-center gap-1 text-stone-500">
              <ShieldCheck className="w-3.5 h-3.5" />
              Token: <code>{sessionToken.slice(0, 8)}...</code>
            </span>
          )}
          <button
            type="button"
            disabled={!bridgeConnected}
            onClick={handlePingBridge}
            className="px-3 py-1 rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-50 disabled:opacity-40"
          >
            Gửi PING kiểm tra
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
          <button
            type="button"
            disabled={!bridgeConnected || isTestingSeq}
            onClick={() => runSequenceTest(1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-700 text-white text-xs font-medium disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5" />
            Đọc thử 1 chương
          </button>
          <button
            type="button"
            disabled={!bridgeConnected || isTestingSeq}
            onClick={() => runSequenceTest(3)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-900 text-white text-xs font-medium disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5" />
            Chạy thử tuần tự 3 chương (Không lưu DB)
          </button>
          {isTestingSeq && (
            <button
              type="button"
              onClick={() => {
                pauseRef.current = true;
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-medium"
            >
              <Pause className="w-3.5 h-3.5" />
              Tạm dừng
            </button>
          )}
        </div>
      </div>

      {previewChapters.length > 0 && (
        <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-stone-900">
            Kết quả parse DOMParser ({previewChapters.length} chương — chỉ xem trước, chưa lưu DB)
          </h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {previewChapters.map((ch) => (
              <div
                key={ch.number}
                className="p-3 rounded-lg border border-stone-200 bg-stone-50 text-xs space-y-1"
              >
                <div className="font-semibold text-stone-900">
                  Chương {ch.number}: {ch.title_source}
                </div>
                <div className="text-[11px] text-stone-500">
                  Độ dài: {ch.source_text.length} ký tự | nextUrl:{" "}
                  <code>{ch.nextUrl || "(hết)"}</code>
                </div>
                <p className="text-stone-600 whitespace-pre-line line-clamp-4 pt-1">
                  {ch.source_text.slice(0, 400)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-stone-900 text-stone-100 rounded-xl p-4 space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span>Nhật ký kiểm tra kỹ thuật</span>
          <button
            type="button"
            onClick={() => setLogs([])}
            className="text-stone-400 hover:text-white"
          >
            Xóa log
          </button>
        </div>
        <div className="max-h-56 overflow-y-auto space-y-1 font-mono text-[11px]">
          {logs.length === 0 ? (
            <div className="text-stone-500">Chưa có sự kiện nào.</div>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className={
                  log.level === "error"
                    ? "text-red-300"
                    : log.level === "ok"
                      ? "text-emerald-300"
                      : "text-stone-300"
                }
              >
                [{log.time}] {log.text}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
