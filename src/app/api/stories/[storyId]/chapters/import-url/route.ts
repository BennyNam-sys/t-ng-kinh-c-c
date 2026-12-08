
import { NextResponse } from "next/server";

function decodeHtml(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, num) =>
      String.fromCodePoint(parseInt(num, 10))
    )
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function extractText(html: string) {
  return decodeHtml(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p\s*>/gi, "\n\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
  )
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractChapter(html: string, pageUrl: string) {
  const titleMatch = html.match(
    /<h2[^>]*class=["'][^"']*current-chapter[^"']*["'][^>]*>([\s\S]*?)<\/h2>/i
  );

  const contentMatch = html.match(
    /<div[^>]*class=["'][^"']*\btruyen\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
  );

  const nextAnchor = html.match(/<a\b[^>]*>/gi)?.find((tag) =>
  /\bclass=["'][^"']*\bnext\b[^"']*["']/i.test(tag)
);

const nextHref = nextAnchor?.match(/\bhref=["']([^"']+)["']/i)?.[1];

  if (!titleMatch || !contentMatch) {
    throw new Error("Không tìm thấy tiêu đề hoặc nội dung chương.");
  }

  const title = extractText(titleMatch[1]);
  const sourceText = extractText(contentMatch[1]);
  const numberMatch = title.match(/Chương\s*(\d+)/i);

  if (!numberMatch || !sourceText) {
    throw new Error("Không đọc được số chương hoặc nội dung chương.");
  }

  return {
    number: Number(numberMatch[1]),
    title_source: title,
    source_text: sourceText,
    nextUrl: nextHref
  ? new URL(decodeHtml(nextHref), pageUrl).toString()
  : null,
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const count = Number(body.count);
    let currentUrl = String(body.url || "").trim();

    if (!currentUrl) {
      return NextResponse.json(
        { error: "Bạn chưa nhập link chương." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(count) || count < 1 || count > 50) {
      return NextResponse.json(
        { error: "Số chương cần lấy phải từ 1 đến 50." },
        { status: 400 }
      );
    }

    const chapters = [];
    const visited = new Set<string>();

    for (let i = 0; i < count; i++) {
      const parsedUrl = new URL(currentUrl);

      if (
        parsedUrl.protocol !== "https:" ||
        !["metruyenchu.com.vn", "metruyenchuvn.com"].includes(
          parsedUrl.hostname
        )
      ) {
        throw new Error("Chỉ hỗ trợ link từ Mê Truyện Chữ.");
      }

      if (visited.has(currentUrl)) {
        break;
      }
      visited.add(currentUrl);

      const response = await fetch(currentUrl, {
        headers: {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
  Referer: "https://metruyenchu.com.vn/",
},
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`Không tải được trang chương (${response.status}).`);
      }

      const html = await response.text();
      const chapter = extractChapter(html, currentUrl);

      chapters.push({
        number: chapter.number,
        title_source: chapter.title_source,
        source_text: chapter.source_text,
      });

      if (!chapter.nextUrl || i === count - 1) break;
      currentUrl = chapter.nextUrl;

      await new Promise((resolve) => setTimeout(resolve, 400));
    }

    if (chapters.length === 0) {
      throw new Error("Không lấy được chương nào.");
    }

    return NextResponse.json({ chapters });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Có lỗi khi lấy nội dung chương.",
      },
      { status: 400 }
    );
  }
}
