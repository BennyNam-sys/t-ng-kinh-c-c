import { z } from "zod";
export const GENRE_VALUES = ["cổ trang", "tiên hiệp", "kiếm hiệp", "huyền huyễn", "đô thị hiện đại", "ngôn tình", "khác"] as const;
export const GLOSSARY_TYPES = ["người", "tông môn", "địa danh", "công pháp", "pháp bảo", "khác"] as const;
export const createStorySchema = z.object({
  title: z.string().trim().min(1, "Tên bộ truyện không được để trống").max(200),
  genre: z.enum(GENRE_VALUES),
  description: z.string().trim().max(2000).optional().default(""),
});
export const updateStorySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  genre: z.enum(GENRE_VALUES).optional(),
  description: z.string().trim().max(2000).optional(),
  last_read_chapter_number: z.number().int().min(1).optional(),
});
export const createChapterSchema = z.object({
  number: z.number().int().min(1, "Số chương phải lớn hơn 0"),
  title_source: z.string().trim().max(300).optional().default(""),
  title_vi: z.string().trim().max(300).optional().default(""),
  source_text: z.string().trim().min(1, "Nội dung convert không được để trống"),
});
export const updateChapterSchema = z.object({
  number: z.number().int().min(1).optional(),
  title_source: z.string().trim().max(300).optional(),
  title_vi: z.string().trim().max(300).optional(),
  source_text: z.string().optional(),
  translated_text: z.string().optional(),
  status: z.enum(["pending", "translating", "done", "error"]).optional(),
  suggestions: z.object({ names: z.array(z.any()), address_terms: z.array(z.any()) }).optional(),
});
export const glossaryEntrySchema = z.object({
  source_name: z.string().trim().min(1, "Tên gốc không được để trống").max(200),
  target_name: z.string().trim().min(1, "Tên dịch không được để trống").max(200),
  type: z.enum(GLOSSARY_TYPES).default("khác"),
  note: z.string().trim().max(500).optional().default(""),
});
export const addressTermSchema = z.object({
  from_char: z.string().trim().min(1, "Nhân vật gọi không được để trống").max(150),
  to_char: z.string().trim().min(1, "Nhân vật được gọi không được để trống").max(150),
  form: z.string().trim().min(1, "Cách xưng hô không được để trống").max(300),
});
