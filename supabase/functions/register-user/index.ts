// supabase/functions/register-user/index.ts
// Deploy: npx supabase@latest functions deploy register-user --no-verify-jwt
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST,OPTIONS",
  "access-control-allow-headers": "*",
  "content-type": "application/json",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers });
}

serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return json(200, "ok");
    if (req.method !== "POST")  return json(405, { error: "method_not_allowed" });

    // Пытаемся распарсить JSON безопасно
    let body: any = {};
    try {
      body = await req.json();
    } catch {
      return json(400, { error: "invalid_json", message: "Body must be JSON" });
    }

    const username  = (body?.username   ?? "").trim();
    const password  = (body?.password   ?? "").trim();
    const promoCode = (body?.promo_code ?? "").trim();
    if (!username || !password || !promoCode) {
      return json(400, { error: "validation_error", message: "username, password, promo_code — обязательны" });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Проверка промокода (если у тебя есть таблица promo_codes)
    const { data: promoRow, error: promoErr } = await supabase
      .from("promo_codes").select("code").eq("code", promoCode).maybeSingle();
    if (promoErr)  return json(500, { error: "promo_lookup_failed", message: promoErr.message });
    if (!promoRow) return json(400, { error: "invalid_promo", message: "Такого промокода не существует" });

    const email = username.includes("@") ? username : `${username}@local.gm`;

    // Пред-проверка дублей + опциональное авто-удаление
    const AUTO_RECREATE = (Deno.env.get("ALLOW_RECREATE") ?? "").toLowerCase() === "true";
    const { data: page1, error: listErr } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (listErr) return json(500, { error: "list_users_failed", message: listErr.message });
    const existing = (page1?.users ?? []).find((u: any) => (u.email ?? "").toLowerCase() === email.toLowerCase());
    if (existing) {
      if (AUTO_RECREATE) {
        const { error: delErr } = await supabase.auth.admin.deleteUser(existing.id);
        if (delErr) return json(500, { error: "delete_existing_failed", message: delErr.message });
      } else {
        return json(409, { error: "user_exists", message: "Пользователь с таким логином уже существует" });
      }
    }

    // Создание пользователя
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username },
    });
    if (createErr) return json(500, { error: "auth_create_failed", message: createErr.message });
    const user = created?.user;
    if (!user)   return json(500, { error: "auth_create_failed", message: "user is null" });

    // Профиль
    const { error: upsertErr } = await supabase.from("profiles").upsert({
      id: user.id,
      username,
      role: "user",
      approved: false,
      balance: 0,
      promo_code: promoCode,
      created_date: new Date().toISOString(),
      updated_date: new Date().toISOString(),
    }, { onConflict: "id" });
    if (upsertErr) return json(500, { error: "profile_upsert_failed", message: upsertErr.message });

    return json(200, { success: true, pending: true });
  } catch (e) {
    // Даже в случае непойманной ошибки — вернём JSON
    return json(500, { error: "server_error", message: e?.message ?? String(e) });
  }
});
