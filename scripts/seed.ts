import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, "utf-8").split("\n").forEach((line) => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      const idx = trimmed.indexOf("=");
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
        if (!process.env[key]) process.env[key] = val;
      }
    }
  });
}
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) { console.error("Thiếu env"); process.exit(1); }
const supabase = createClient(supabaseUrl, serviceRoleKey);
async function seed() {
  const promptContent = fs.readFileSync(path.resolve(process.cwd(), "prompts/translate-system.md"), "utf-8").trim();
  await supabase.from("app_settings").upsert({ key: "translate_system_prompt", value: promptContent, updated_at: new Date().toISOString() }, { onConflict: "key" });
  await supabase.from("app_settings").upsert({ key: "translate_system_prompt_default", value: promptContent, updated_at: new Date().toISOString() }, { onConflict: "key" });
  console.log("Seed thanh cong!");
}
seed();
