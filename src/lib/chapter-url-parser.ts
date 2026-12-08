export const ALLOWED_SOURCE_ORIGINS = [
"https://metruyenchu.com.vn",
"https://www.metruyenchu.com.vn",
"https://metruyenchuvn.com",
"https://www.metruyenchuvn.com",
] as const;

export const ALLOWED_SOURCE_HOSTS = new Set([
"metruyenchu.com.vn",
"www.metruyenchu.com.vn",
"metruyenchuvn.com",
"www.metruyenchuvn.com",
]);

export interface ParsedSourceChapter {
number: number;
title_source: string;
source_text: string;
nextUrl: string | null;
}

export function isAllowedSourceUrl(rawUrl: string): boolean {
try {
  const parsed = new URL(rawUrl);
  return (
    parsed.protocol === "https:" &&
    ALLOWED_SOURCE_HOSTS.has(parsed.hostname.toLowerCase())
  );
} catch {
  return false;
}
}

export function normalizeNextUrlForOrigin(
rawNextHref: string,
pageUrl: string
): string | null {
try {
  const current = new URL(pageUrl);
  const resolved = new URL(rawNextHref.trim(), current);

  if (
    resolved.protocol !== "https:" ||
    !ALLOWED_SOURCE_HOSTS.has(resolved.hostname.toLowerCase())
  ) {
    return null;
  }

  // Chuẩn hóa www / non-www về đúng origin của tab nguồn để đảm bảo fetch là same-origin (không dính CORS)
  const stripWww = (host: string) => host.toLowerCase().replace(/^www\./, "");
  if (stripWww(resolved.hostname) === stripWww(current.hostname)) {
    resolved.hostname = current.hostname;
  }

  return resolved.toString();
} catch {
  return null;
}
}

function cleanExtractedText(raw: string): string {
return raw
  .replace(/\u00a0/g, " ")
  .replace(/\r/g, "")
  .replace(/[ \t]+\n/g, "\n")
  .replace(/\n[ \t]+/g, "\n")
  .replace(/\n{3,}/g, "\n\n")
  .trim();
}

function extractParagraphTextFromElement(container: HTMLElement): string {
const clone = container.cloneNode(true) as HTMLElement;

// Loại bỏ các thẻ script/style/quảng cáo nếu có lồng trong vùng nội dung
clone
  .querySelectorAll(
    "script, style, noscript, iframe, ins, .ads, [class*='ads-'], [id*='ads']"
  )
  .forEach((node) => node.remove());

clone.querySelectorAll("br").forEach((br) => {
  br.replaceWith("\n");
});

clone.querySelectorAll("p, div, li").forEach((block) => {
  block.append("\n\n");
});

return cleanExtractedText(clone.textContent || "");
}

export function parseChapterHtmlInBrowser(
html: string,
pageUrl: string
): ParsedSourceChapter {
if (typeof DOMParser === "undefined") {
  throw new Error("Trình duyệt không hỗ trợ DOMParser.");
}

// DOMParser tạo document tách biệt, không thực thi <script> bên trong HTML
const parser = new DOMParser();
const doc = parser.parseFromString(html, "text/html");

const titleEl = doc.querySelector("h2.current-chapter");
const contentEl = doc.querySelector(".truyen");

if (!titleEl || !contentEl) {
  throw new Error(
    "Không tìm thấy tiêu đề (h2.current-chapter) hoặc nội dung (.truyen)."
  );
}

const title_source = cleanExtractedText(titleEl.textContent || "");
const source_text = extractParagraphTextFromElement(contentEl as HTMLElement);

const titleNumMatch = title_source.match(/Chương\s*(\d+)/i);
const urlNumMatch = pageUrl.match(/\/chuong-(\d+)/i);
const number = titleNumMatch
  ? Number(titleNumMatch[1])
  : urlNumMatch
    ? Number(urlNumMatch[1])
    : NaN;

if (!Number.isInteger(number) || number < 1 || !source_text) {
  throw new Error("Không đọc được số chương hoặc nội dung chương.");
}

const nextAnchor = doc.querySelector("a.next");
const nextHref = nextAnchor?.getAttribute("href") || "";
const nextUrl = nextHref
  ? normalizeNextUrlForOrigin(nextHref, pageUrl)
  : null;

return {
  number,
  title_source,
  source_text,
  nextUrl,
};
}

function toAsciiEscaped(input: string): string {
return input.replace(/[^\x00-\x7f]/g, (ch) => {
  const code = ch.charCodeAt(0);
  return "\\u" + code.toString(16).padStart(4, "0");
});
}

export function buildBookmarkletCode(appOrigin: string): string {
const safeAppOrigin = JSON.stringify(appOrigin);

const fnBody = `
(function () {
var APP_ORIGIN = ${safeAppOrigin};
if (!window.opener) {
  alert("Tàng Kinh Các: Không tìm thấy tab gốc (window.opener = null). Hãy mở trang này từ nút trong ứng dụng Tàng Kinh Các.");
  return;
}

var badgeId = "__tkc_bridge_badge";
var badge = document.getElementById(badgeId);
if (!badge) {
  badge = document.createElement("div");
  badge.id = badgeId;
  badge.style.cssText = "position:fixed;bottom:14px;right:14px;z-index:2147483647;background:rgb(28,25,23);color:rgb(254,243,199);padding:8px 12px;border-radius:8px;font:12px/1.4 sans-serif;box-shadow:0 4px 12px rgba(0,0,0,0.3);max-width:280px;";
  document.body.appendChild(badge);
}
function setBadge(msg) {
  badge.textContent = "Tàng Kinh Các: " + msg;
}

var activeToken = null;

if (window.__tkcBridgeListener) {
  window.removeEventListener("message", window.__tkcBridgeListener);
}

window.__tkcBridgeListener = async function (event) {
  if (event.origin !== APP_ORIGIN || event.source !== window.opener) return;
  var msg = event.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "TKC_SESSION_ACK" && typeof msg.sessionToken === "string") {
    activeToken = msg.sessionToken;
    setBadge("Đã kết nối an toàn với tab chính.");
    return;
  }

  if (!activeToken || msg.sessionToken !== activeToken) return;

  if (msg.type === "TKC_PING") {
    window.opener.postMessage(
      {
        type: "TKC_PONG",
        sessionToken: activeToken,
        origin: location.origin,
        url: location.href,
      },
      APP_ORIGIN
    );
    return;
  }

  if (msg.type === "TKC_FETCH_CHAPTER" && typeof msg.url === "string") {
    try {
      var target = new URL(msg.url, location.href);
      if (target.origin !== location.origin) {
        throw new Error("URL khác origin hiện tại (" + target.origin + " != " + location.origin + ")");
      }
      setBadge("Đang đọc " + target.pathname.slice(-30));
      var res = await fetch(target.toString(), {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      var html = await res.text();
      window.opener.postMessage(
        {
          type: "TKC_CHAPTER_HTML",
          sessionToken: activeToken,
          url: target.toString(),
          status: res.status,
          html: html,
        },
        APP_ORIGIN
      );
    } catch (err) {
      window.opener.postMessage(
        {
          type: "TKC_FETCH_ERROR",
          sessionToken: activeToken,
          url: msg.url,
          error: err && err.message ? err.message : "Lỗi fetch từ trình duyệt",
        },
        APP_ORIGIN
      );
    }
  }
};

window.addEventListener("message", window.__tkcBridgeListener);
setBadge("Đang gửi tín hiệu kết nối...");
window.opener.postMessage(
  {
    type: "TKC_BRIDGE_HELLO",
    origin: location.origin,
    url: location.href,
  },
  APP_ORIGIN
);
})();
`.trim();

const singleLineAscii = toAsciiEscaped(fnBody.replace(/\s*\n\s*/g, " "));
return "javascript:" + singleLineAscii;
}
