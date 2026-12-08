
import { NextResponse } from "next/server";
import { load } from "cheerio";

const ALLOWED_HOSTS = new Set([
  "metruyenchu.com.vn",
  "www.metruyenchu.com.vn",
  "metruyenchuvn.com",
  "www.metruyenchuvn.com",
]);

const MAX_CHAPTERS_PER_REQUEST = 10;
const REQUEST_TIMEOUT_MS = 15000;
const REQUEST_DELAY_MS = 500;
const MAX_HTML_LENGTH = 5_000_000;

class ImportError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string
  ) {
    super(message);
    this.name = "ImportError";
  }
}

function validateSourceUrl(rawUrl: string): URL {
  let url: URL;

  try {
    url = new URL(rawUrl);
  } catch {
    throw new ImportError("URL không hợp lệ.", 400, "INVALID_URL");
  }

  if (
    url.protocol !== "https:" ||
    !ALLOWED_HOSTS.has(url.hostname.toLowerCase()) ||
    url.username ||
    url.password
  ) {
    throw new ImportError(
      "Chỉ hỗ trợ URL HTTPS thuộc Mê Truyện Chữ.",
      400,
      "UNALLOWED_URL"
    );
  }

  return url;
}

function extractChapter(html: string, pageUrl: string) {
  if (html.length > MAX_HTML_LENGTH) {
    throw new ImportError(
      "Trang nguồn vượt quá dung lượng cho phép.",
      413,
      "HTML_TOO_LARGE"
    );
  }

  const $ = load(html);

  const title = $("h2.current-chapter").first().text().trim();
  const content = $(".truyen").first().clone();

  if (!title || content.length === 0) {
    throw new ImportError(
      "Không tìm thấy tiêu đề hoặc nội dung chương.",
      422,
      "CHAPTER_NOT_FOUND"
    );
  }

  content
    .find(
      "script, style, noscript, iframe, ins, .ads, [class*='ads-'], [id*='ads']"
    )
    .remove();

  content.find("br").replaceWith("\n");

  content.find("p, div, li").each((_, element) => {
    $(element).append("\n\n");
  });

  const sourceText = (content.text() || "")
    .replace(/\u00a0/g, " ")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const titleNumber = title.match(/Chương\s*(\d+)/i);
  const urlNumber = pageUrl.match(/\/chuong-(\d+)/i);

  const number = titleNumber
    ? Number(titleNumber[1])
    : urlNumber
      ? Number(urlNumber[1])
      : NaN;

  if (!Number.isInteger(number) || number < 1 || !sourceText) {
    throw new ImportError(
      "Không đọc được số chương hoặc nội dung chương.",
      422,
      "INVALID_CHAPTER"
    );
  }

  const nextHref = $("a.next")
    .first()
    .attr("href");

  let nextUrl: string | null = null;

  if (nextHref) {
    try {
      const resolved = new URL(nextHref, pageUrl);
      validateSourceUrl(resolved.toString());
      nextUrl = resolved.toString();
    } catch {
      throw new ImportError(
        "Link chương tiếp theo không hợp lệ hoặc thuộc domain không được hỗ trợ.",
        422,
        "INVALID_NEXT_URL"
      );
    }
  }

  return {
    number,
    title_source: title,
    source_text: sourceText,
    nextUrl,
  };
}

async function fetchChapterPage(url: URL): Promise<string> {
  let response: Response;

  try {
    response = await fetch(url.toString(), {
      redirect: "manual",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8",
        Referer: "https://metruyenchu.com.vn/",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "TimeoutError"
    ) {
      throw new ImportError(
        "Website nguồn phản hồi quá lâu.",
        504,
        "SOURCE_TIMEOUT"
      );
    }

    throw new ImportError(
      "Không thể kết nối tới website nguồn.",
      502,
      "SOURCE_NETWORK_ERROR"
    );
  }

  if (response.status >= 300 && response.status < 400) {
    throw new ImportError(
      "Website nguồn chuyển hướng. Đã dừng để kiểm tra an toàn.",
      502,
      "SOURCE_REDIRECT"
    );
  }

  if (response.status === 403) {
    throw new ImportError(
      "Website nguồn từ chối truy cập (403). Có thể chuyển sang Bookmarklet nếu trang công khai truy cập được trong trình duyệt.",
      403,
      "SOURCE_FORBIDDEN"
    );
  }

  if (response.status === 429) {
    throw new ImportError(
      "Website nguồn đang giới hạn tần suất truy cập (429).",
      429,
      "SOURCE_RATE_LIMITED"
    );
  }

  if (response.status >= 500) {
    throw new ImportError(
      `Website nguồn gặp lỗi máy chủ (${response.status}).`,
      502,
      "SOURCE_SERVER_ERROR"
    );
  }

  if (!response.ok) {
    throw new ImportError(
      `Không tải được trang chương (${response.status}).`,
      502,
      "SOURCE_HTTP_ERROR"
    );
  }

  const finalUrl = response.url
    ? validateSourceUrl(response.url)
    : url;

  if (finalUrl.origin !== url.origin) {
    throw new ImportError(
      "URL phản hồi đã đổi origin. Đã dừng để đảm bảo an toàn.",
      502,
      "SOURCE_ORIGIN_CHANGED"
    );
  }

  const html = await response.text();

  if (!html.trim()) {
    throw new ImportError(
      "Website nguồn trả về nội dung trống.",
      502,
      "EMPTY_RESPONSE"
    );
  }

  return html;
}

export async function POST(request: Request) {
  try {
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      throw new ImportError(
        "Dữ liệu yêu cầu không hợp lệ.",
        400,
        "INVALID_BODY"
      );
    }

    if (!body || typeof body !== "object") {
      throw new ImportError(
        "Dữ liệu yêu cầu không hợp lệ.",
        400,
        "INVALID_BODY"
      );
    }

    const input = body as Record<string, unknown>;
    const count = Number(input.count);

    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > MAX_CHAPTERS_PER_REQUEST
    ) {
      throw new ImportError(
        "Mỗi lần chỉ được lấy từ 1 đến 10 chương.",
        400,
        "INVALID_COUNT"
      );
    }

    if (typeof input.url !== "string" || !input.url.trim()) {
      throw new ImportError(
        "Bạn chưa nhập link chương.",
        400,
        "MISSING_URL"
      );
    }

    let currentUrl = validateSourceUrl(input.url.trim()).toString();

    const chapters: {
      number: number;
      title_source: string;
      source_text: string;
    }[] = [];

    const visited = new Set<string>();
    let nextUrl: string | null = null;

    for (let i = 0; i < count; i++) {
      const parsedUrl = validateSourceUrl(currentUrl);
      const normalizedUrl = parsedUrl.toString();

      if (visited.has(normalizedUrl)) {
        throw new ImportError(
          "Phát hiện vòng lặp link chương. Đã dừng nhập.",
          422,
          "CHAPTER_LOOP"
        );
      }

      visited.add(normalizedUrl);

      const html = await fetchChapterPage(parsedUrl);
      const chapter = extractChapter(html, normalizedUrl);

      chapters.push({
        number: chapter.number,
        title_source: chapter.title_source,
        source_text: chapter.source_text,
      });

      nextUrl = chapter.nextUrl;

      if (!nextUrl || i === count - 1) {
        break;
      }

      currentUrl = nextUrl;

      await new Promise((resolve) =>
        setTimeout(resolve, REQUEST_DELAY_MS)
      );
    }

    return NextResponse.json({
      chapters,
      nextUrl,
      done: nextUrl === null,
    });
  } catch (error) {
    if (error instanceof ImportError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
        },
        { status: error.status }
      );
    }

    return NextResponse.json(
      {
        error: "Có lỗi không xác định khi lấy nội dung chương.",
        code: "UNKNOWN_ERROR",
      },
      { status: 500 }
    );
  }
}
