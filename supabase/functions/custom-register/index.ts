// Deploy: npx supabase@latest functions deploy custom-register --no-verify-jwt
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import bcrypt from "https://esm.sh/bcryptjs@2.4.3";
import { create, getNumericDate, Header, Payload } from "https://deno.land/x/djwt@v2.9/mod.ts";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST,OPTIONS",
  "access-control-allow-headers": "*",
  "content-type": "application/json",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers });
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!; // только для работы с БД
const JWT_SECRET   = Deno.env.get("JWT_SECRET")!; // возьми из Settings → API → JWT secret

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

serve(async (req) => {
  if (req.method === "OPTIONS") return json(200, "ok");
  if (req.method !== "POST")   return json(405, { error: "method_not_allowed" });

  try {
    const body = await req.json().catch(() => ({}));
    const username  = (body?.username   ?? "").trim();
    const password  = (body?.password   ?? "").trim();
    const promoCode = (body?.promo_code ?? "").trim();

    if (!username || !password || !promoCode) {
      return json(400, { error: "validation_error", message: "username, password, promo_code обязательны" });
    }

    // есть ли запись промокода
    const { data: promo } = await supabase.from("promo_codes").select("code").eq("code", promoCode).maybeSingle();
    if (!promo) return json(400, { error: "invalid_promo", message: "Промокод не найден" });

    // проверка на дубликат логина
    const { data: existing } = await supabase
      .from("profiles")
      .select("id")
      .ilike("username", username)
      .maybeSingle();
    if (existing) return json(409, { error: "user_exists", message: "Логин уже занят" });

    // создаём профиль: id — UUID, approved=false
    const id = crypto.randomUUID();
    const password_hash = bcrypt.hashSync(password, 10);

    const { error: insErr } = await supabase.from("profiles").insert({
      id, username, password_hash, approved: false, role: "user",
      promo_code: promoCode, created_date: new Date().toISOString(), updated_date: new Date().toISOString()
    });
    if (insErr) return json(500, { error: "insert_failed", message: insErr.message });

    // выдаём "заявка принята" без токена
    return json(200, { success: true, pending: true });
  } catch (e) {
    return json(500, { error: "server_error", message: e?.message ?? String(e) });
  }
});
