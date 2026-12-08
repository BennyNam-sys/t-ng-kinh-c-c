
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const createJobSchema = z.object({
  start_url: z.string().url(),
  next_url: z.string().url().nullable().optional(),
  target_count: z.number().int().min(1).max(2000),
});

const updateJobSchema = z.object({
  id: z.string().uuid(),
  next_url: z.string().url().nullable().optional(),
  fetched_count: z.number().int().min(0).optional(),
  imported_count: z.number().int().min(0).optional(),
  skipped_count: z.number().int().min(0).optional(),
  status: z.enum([
    "pending",
    "running",
    "paused",
    "completed",
    "error",
  ]).optional(),
  error_message: z.string().max(2000).nullable().optional(),
});

type RouteContext = {
  params: Promise<{ storyId: string }>;
};

// Lấy tác vụ nhập gần nhất của truyện
export async function GET(
  _request: Request,
  { params }: RouteContext
) {
  const { storyId } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("chapter_import_jobs")
    .select("*")
    .eq("story_id", storyId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ job: data });
}

// Tạo tác vụ nhập mới
export async function POST(
  request: Request,
  { params }: RouteContext
) {
  const { storyId } = await params;
  const supabase = await createClient();

  try {
    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập." },
        { status: 401 }
      );
    }

    const parsed = createJobSchema.safeParse(
      await request.json()
    );

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("chapter_import_jobs")
      .insert({
        story_id: storyId,
        user_id: authData.user.id,
        start_url: parsed.data.start_url,
        next_url: parsed.data.next_url ?? parsed.data.start_url,
        target_count: parsed.data.target_count,
        status: "pending",
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ job: data }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Không thể tạo tác vụ nhập chương." },
      { status: 400 }
    );
  }
}

// Cập nhật tiến độ sau mỗi đợt nhập
export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  const { storyId } = await params;
  const supabase = await createClient();

  try {
    const parsed = updateJobSchema.safeParse(
      await request.json()
    );

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
        { status: 400 }
      );
    }

    const { id, ...updates } = parsed.data;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "Không có thông tin cần cập nhật." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("chapter_import_jobs")
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("story_id", storyId)
      .select()
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Không tìm thấy tác vụ hoặc bạn không có quyền truy cập." },
        { status: 404 }
      );
    }

    return NextResponse.json({ job: data });
  } catch {
    return NextResponse.json(
      { error: "Không thể cập nhật tiến độ nhập chương." },
      { status: 400 }
    );
  }
}
