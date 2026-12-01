import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createStorySchema } from "@/lib/validators";
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ChÆ°a Ä‘Äƒng nháº­p" }, { status: 401 });
  const { data, error } = await supabase.from("stories").select("*, chapters(count)").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ stories: data });
}
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "ChÆ°a Ä‘Äƒng nháº­p" }, { status: 401 });
  try {
    const body = await request.json();
    const parsed = createStorySchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dá»¯ liá»‡u khÃ´ng há»£p lá»‡" }, { status: 400 });
    const { data, error } = await supabase.from("stories").insert({
      user_id: user.id, title: parsed.data.title, genre: parsed.data.genre, description: parsed.data.description,
    }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ story: data }, { status: 201 });
  } catch { return NextResponse.json({ error: "Lá»—i xá»­ lÃ½ yÃªu cáº§u" }, { status: 400 }); }
}


