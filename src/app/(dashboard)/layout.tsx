"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, LogOut, Settings } from "lucide-react";
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }
  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900">
      <header className="sticky top-0 z-30 bg-white border-b border-stone-200">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold text-stone-900">
            <BookOpen className="w-5 h-5 text-amber-700" />
            <span>Tàng Kinh Các</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/settings" className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 transition">
              <Settings className="w-4 h-4" />
              <span>Cài đặt Prompt</span>
            </Link>
            <button onClick={handleLogout} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:bg-red-50 hover:text-red-700 transition">
              <LogOut className="w-4 h-4" />
              <span>Thoát</span>
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
