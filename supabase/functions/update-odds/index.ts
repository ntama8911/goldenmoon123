// supabase/functions/update-odds/index.ts
// Deploy: supabase functions deploy update-odds --no-verify-jwt
// Secrets required: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ODDS_API_KEY
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);
const ODDS_API_KEY = Deno.env.get("ODDS_API_KEY")!;

const isValid = (v: unknown) => v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) > 0;
const headers = { "access-control-allow-origin": "*", "content-type": "application/json" };

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  try {
    const sport = new URL(req.url).searchParams.get("sport") ?? "mma_mixed_martial_arts";
    const oddsUrl = `https://api.the-odds-api.com/v4/sports/${sport}/odds/?regions=eu&markets=h2h,spreads,totals&oddsFormat=decimal&apiKey=${ODDS_API_KEY}`;

    const resp = await fetch(oddsUrl);
    if (!resp.ok) {
      const text = await resp.text();
      return new Response(JSON.stringify({ error: "odds_api_failed", status: resp.status, body: text }), { status: 500, headers });
    }
    const raw = await resp.json();

    const events = (Array.isArray(raw) ? raw : []).map((e: any) => {
      const home = e?.home_team ?? e?.teams?.[0] ?? "";
      const away = e?.away_team ?? e?.teams?.[1] ?? "";

      let home_odds=null, draw_odds=null, away_odds=null;
      let spreads_home_odds=null, spreads_away_odds=null, spreads_home_point=null, spreads_away_point=null;
      let totals_over_odds=null, totals_under_odds=null, totals_point=null;

      for (const b of e?.bookmakers ?? []) for (const m of b?.markets ?? []) {
        if (m.key==="h2h") for (const o of m?.outcomes ?? []) {
          const n=(o?.name ?? "").toLowerCase();
          if (home && n.includes(home.toLowerCase())) home_odds = Number(o.price);
          else if (n==="draw") draw_odds = Number(o.price);
          else if (away && n.includes(away.toLowerCase())) away_odds = Number(o.price);
        }
        if (m.key==="spreads") for (const o of m?.outcomes ?? []) {
          const n=(o?.name ?? "").toLowerCase();
          if (home && n.includes(home.toLowerCase())) { spreads_home_odds = Number(o.price); spreads_home_point = Number(o.point); }
          if (away && n.includes(away.toLowerCase())) { spreads_away_odds = Number(o.price); spreads_away_point = Number(o.point); }
        }
        if (m.key==="totals") for (const o of m?.outcomes ?? []) {
          const n=(o?.name ?? "").toLowerCase();
          if (n==="over")  { totals_over_odds  = Number(o.price); totals_point = Number(o.point); }
          if (n==="under") { totals_under_odds = Number(o.price); totals_point = Number(o.point); }
        }
      }

      const norm=(v:any)=>isValid(v)?Number(v):null;
      return {
        source_id: String(e?.id ?? crypto.randomUUID()),
        sport: e?.sport_title ?? e?.sport_key ?? null,
        league: e?.sport_title ?? e?.sport_key ?? null,
        home_team: home || null,
        away_team: away || null,
        commence_time: e?.commence_time ?? null,
        status: "scheduled",
        home_odds: norm(home_odds), draw_odds: norm(draw_odds), away_odds: norm(away_odds),
        spreads_home_odds: norm(spreads_home_odds), spreads_away_odds: norm(spreads_away_odds),
        spreads_home_point: norm(spreads_home_point), spreads_away_point: norm(spreads_away_point),
        totals_over_odds: norm(totals_over_odds), totals_under_odds: norm(totals_under_odds), totals_point: norm(totals_point),
      };
    }).filter(ev =>
      [ev.home_odds, ev.draw_odds, ev.away_odds, ev.spreads_home_odds, ev.spreads_away_odds, ev.totals_over_odds, ev.totals_under_odds]
        .some(x => x !== null)
    );

    const { error } = await supabase.rpc("upsert_events", { p_events: events });
    if (error) {
      return new Response(JSON.stringify({ error: "rpc_failed", message: error.message }), { status: 500, headers });
    }

    return new Response(JSON.stringify({ events, inserted: events.length }), { status: 200, headers });
  } catch (e) {
    return new Response(JSON.stringify({ error: "server_error", message: e?.message ?? String(e) }), { status: 500, headers });
  }
});
