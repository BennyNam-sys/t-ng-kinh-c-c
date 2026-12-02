"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Edit3, Plus, Trash2 } from "lucide-react";
import { GENRE_VALUES } from "@/lib/validators";
interface StoryItem {
  id: string; title: string; genre: string; description: string;
  last_read_chapter_number: number; chapters?: Array<{ count: number }>;
}
export default function HomePage() {
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStory, setEditingStory] = useState<StoryItem | null>(null);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState<string>("tiên hiệp");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  async function fetchStories() {
    setLoading(true);
    const res = await fetch("/api/stories");
    if (res.ok) { const data = await res.json(); setStories(data.stories || []); }
    setLoading(false);
  }
  useEffect(() => { fetchStories(); }, []);
  function openCreateModal() { setEditingStory(null); setTitle(""); setGenre("tiên hiệp"); setDescription(""); setModalOpen(true); }
  function openEditModal(story: StoryItem) { setEditingStory(story); setTitle(story.title); setGenre(story.genre); setDescription(story.description || ""); setModalOpen(true); }
  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const url = editingStory ? "/api/stories/" + editingStory.id : "/api/stories";
    const method = editingStory ? "PATCH" : "POST";
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, genre, description }) });
    setSaving(false);
    if (res.ok) { setModalOpen(false); fetchStories(); }
  }
  async function handleDelete(story: StoryItem) {
    const res = await fetch("/api/stories/" + story.id, { method: "DELETE" });
    if (res.ok) fetchStories();
  }
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-stone-900">Tủ Truyện Cá Nhân</h1>
          <p className="text-xs text-stone-500 mt-0.5">Quản lý các bộ truyện convert, từ điển tên riêng và đọc bản dịch mượt</p>
        </div>
        <button onClick={openCreateModal} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium transition">
          <Plus className="w-4 h-4" /><span>Thêm bộ truyện</span>
        </button>
      </div>
      {loading ? <div className="text-center py-16 text-sm text-stone-400">Đang tải danh sách truyện...</div> : stories.length === 0 ? (
        <div className="bg-white rounded-xl border border-stone-200 p-12 text-center space-y-3">
          <p className="text-sm text-stone-600">Chưa có bộ truyện nào trong tủ.</p>
          <button onClick={openCreateModal} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 text-white text-xs font-medium"><Plus className="w-4 h-4" />Tạo bộ truyện đầu tiên</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {stories.map((story) => {
            const chapterCount = story.chapters?.[0]?.count ?? 0;
            return (
              <div key={story.id} className="bg-white rounded-xl border border-stone-200 p-5 flex flex-col justify-between gap-4 hover:border-stone-300 transition">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link href={"/stories/" + story.id} className="font-bold text-base text-stone-900 hover:text-amber-700 transition line-clamp-1">{story.title}</Link>
                    <span className="shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">{story.genre}</span>
                  </div>
                  <p className="text-xs text-stone-500 mt-2 line-clamp-2">{story.description || "Chưa có mô tả cho bộ truyện này."}</p>
                </div>
                <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                  <span className="text-stone-500">{chapterCount} chương</span>
                  <div className="flex items-center gap-2">
                    {chapterCount > 0 && (
                      <Link href={"/read/" + story.id + "/" + (story.last_read_chapter_number || 1)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-700 hover:bg-amber-800 text-white font-medium transition">
                        <BookOpen className="w-3.5 h-3.5" /><span>Đọc tiếp (C.{story.last_read_chapter_number || 1})</span>
                      </Link>
                    )}
                    <Link href={"/stories/" + story.id} className="px-2.5 py-1.5 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-800 font-medium transition">Quản lý</Link>
                    <button onClick={() => openEditModal(story)} className="p-1.5 rounded-md text-stone-500 hover:bg-stone-100" title="Sửa"><Edit3 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => handleDelete(story)} className="p-1.5 rounded-md text-stone-400 hover:text-red-600 hover:bg-red-50" title="Xóa"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-stone-200">
            <h2 className="font-bold text-base text-stone-900 mb-4">{editingStory ? "Chỉnh sửa bộ truyện" : "Thêm bộ truyện mới"}</h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Tên truyện</label>
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" placeholder="VD: Phàm Nhân Tu Tiên" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Thể loại</label>
                <select value={genre} onChange={(e) => setGenre(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm bg-white">
                  {GENRE_VALUES.map((g) => (<option key={g} value={g}>{g}</option>))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Mô tả ngắn (tùy chọn)</label>
                <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100">Hủy</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-medium disabled:opacity-50">{saving ? "Đang lưu..." : "Lưu bộ truyện"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
