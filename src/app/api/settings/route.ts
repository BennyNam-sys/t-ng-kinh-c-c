import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGeminiModelName } from "@/lib/gemini";
export async function GET() {
  const supabase = await createClient();
  const [{ data: current }, { data: defaultSetting }] = await Promise.all([
    supabase.from("app_settings").select("value").eq("key", "translate_system_prompt").maybeSingle(),
    supabase.from("app_settings").select("value").eq("key", "translate_system_prompt_default").maybeSingle(),
  ]);
  let modelName = "ChÆ°a cáº¥u hÃ¬nh GEMINI_MODEL";
  try { modelName = getGeminiModelName(); } catch {}
  return NextResponse.json({ systemPrompt: current?.value || "", defaultSystemPrompt: defaultSetting?.value || "", modelName });
}
export async function PATCH(request: Request) {
  const supabase = await createClient();
  try {
    const body = await request.json();
    const value = String(body.systemPrompt ?? "").trim();
    if (!value) return NextResponse.json({ error: "System prompt khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng" }, { status: 400 });
    const { error } = await supabase.from("app_settings").upsert({ key: "translate_system_prompt", value, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: "Lá»—i lÆ°u cÃ i Ä‘áº·t" }, { status: 400 }); }
}


