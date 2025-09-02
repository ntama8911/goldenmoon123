// Deploy: npx supabase@latest functions deploy custom-login --no-verify-jwt
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import bcrypt from "https://esm.sh/bcryptjs@2.4.3";
import { create, getNumericDate } from "https://deno.land/x/djwt@v2.9/mod.ts";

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
const SERVICE_KEY  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const JWT_SECRET   = Deno.env.get("JWT_SECRET")!; // строка из Settings→API→JWT secret

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

// 🔧 добавь эту функцию
async function importHmacKey(secret: string): Promise<CryptoKey> {
  const raw = new TextEncoder().encode(secret);
  return await crypto.subtle.importKey(
    "raw",
    raw,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") return json(200, "ok");
  if (req.method !== "POST")   return json(405, { error: "method_not_allowed" });

  try {
    const body = await req.json().catch(() => ({}));
    const username = (body?.username ?? "").trim();
    const password = (body?.password ?? "").trim();
    if (!username || !password) return json(400, { error: "validation_error", message: "username и password обязательны" });

    const { data: user } = await supabase
      .from("profiles")
      .select("id, username, password_hash, approved, role")
      .ilike("username", username)
      .maybeSingle();

    if (!user) return json(400, { error: "invalid_credentials", message: "Неверный логин или пароль" });
    if (!bcrypt.compareSync(password, user.password_hash)) {
      return json(400, { error: "invalid_credentials", message: "Неверный логин или пароль" });
    }
    if (!user.approved) return json(403, { error: "not_approved", message: "Аккаунт ещё не одобрен администратором" });

    // ✅ импортируем секрет как CryptoKey и подписываем HS256
    const key = await importHmacKey(JWT_SECRET);
    const payload = {
      sub: user.id,
      role: "authenticated",
      role_name: user.role,
      exp: getNumericDate(60 * 60 * 24 * 7), // 7 дней
    };
    const token = await create({ alg: "HS256", typ: "JWT" }, payload, key);

    return json(200, {
      access_token: token,
      token_type: "bearer",
      expires_in: 60 * 60 * 24 * 7,
      user: { id: user.id, username: user.username, role: user.role },
    });
  } catch (e) {
    return json(500, { error: "server_error", message: e?.message ?? String(e) });
  }
});