import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Dịch Truyện Convert - Không Gian Dịch & Đọc Cá Nhân",
  description: "Ứng dụng dịch truyện convert Hán Việt bằng Gemini AI và đọc truyện tối ưu",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="bg-stone-50 text-stone-900 antialiased min-h-screen">{children}</body>
    </html>
  );
}
