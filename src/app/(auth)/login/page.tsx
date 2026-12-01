"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) { setErrorMsg("Email hoặc mật khẩu không chính xác."); setLoading(false); return; }
    router.push("/");
    router.refresh();
  }
  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-stone-100">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
        <div className="mb-6 text-center">
          <h1 className="text-xl font-bold text-stone-900">Dịch Truyện Convert</h1>
          <p className="text-xs text-stone-500 mt-1">Đăng nhập không gian lưu trữ cá nhân</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-4">
          {errorMsg && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{errorMsg}</div>}
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@example.com" className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-stone-800" />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Mật khẩu</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-stone-800" />
          </div>
          <button type="submit" disabled={loading} className="w-full py-2.5 px-4 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-sm font-medium transition">
            {loading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>
      </div>
    </div>
  );
}
