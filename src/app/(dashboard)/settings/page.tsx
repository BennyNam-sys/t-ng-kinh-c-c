"use client";
import { useEffect, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
export default function SettingsPage() {
  const [systemPrompt, setSystemPrompt] = useState("");
  const [defaultPrompt, setDefaultPrompt] = useState("");
  const [modelName, setModelName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    async function loadSettings() {
      const res = await fetch("/api/settings");
      if (res.ok) { const data = await res.json(); setSystemPrompt(data.systemPrompt || ""); setDefaultPrompt(data.defaultSystemPrompt || ""); setModelName(data.modelName || ""); }
      setLoading(false);
    }
    loadSettings();
  }, []);
  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    const res = await fetch("/api/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ systemPrompt }) });
    setSaving(false);
    if (res.ok) setMessage("Đã lưu System Prompt thành công!");
    else { const err = await res.json(); setMessage(err.error || "Lỗi khi lưu cài đặt."); }
  }
  function handleRestoreDefault() {
    if (defaultPrompt) { setSystemPrompt(defaultPrompt); setMessage("Đã khôi phục nội dung mặc định (hãy bấm Lưu để áp dụng)."); }
  }
  if (loading) return <div className="py-12 text-center text-sm text-stone-400">Đang tải cài đặt...</div>;
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-900">Cài đặt Hệ thống Dịch</h1>
        <p className="text-xs text-stone-500 mt-1">Model Gemini hiện tại: <code className="px-2 py-0.5 rounded bg-stone-200 text-stone-900 font-mono">{modelName}</code></p>
      </div>
      {message && <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">{message}</div>}
      <form onSubmit={handleSave} className="bg-white p-6 rounded-xl border border-stone-200 space-y-4">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-stone-800 uppercase tracking-wider">System Prompt Dịch Truyện</label>
          {defaultPrompt && (
            <button type="button" onClick={handleRestoreDefault} className="flex items-center gap-1 text-xs text-stone-600 hover:text-stone-900"><RotateCcw className="w-3.5 h-3.5" />Khôi phục mặc định</button>
          )}
        </div>
        <textarea rows={16} required value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} className="w-full p-3.5 rounded-lg border border-stone-300 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-stone-800" />
        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium disabled:opacity-50"><Save className="w-4 h-4" />{saving ? "Đang lưu..." : "Lưu System Prompt"}</button>
        </div>
      </form>
    </div>
  );
}
