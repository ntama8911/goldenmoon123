# Supabase Edge-only setup

## 1) Place these folders at your project root
./supabase/functions/register-user/index.ts
./supabase/functions/update-odds/index.ts

## 2) Set project-level secrets (once)
supabase secrets set \  SUPABASE_URL=https://<project-ref>.supabase.co \  SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY> \  ODDS_API_KEY=<THE_ODDS_API_KEY>

Check: `supabase secrets list`

## 3) Deploy functions
supabase functions deploy register-user --no-verify-jwt
supabase functions deploy update-odds   --no-verify-jwt

The public endpoints will be:
https://<project-ref>.functions.supabase.co/register-user
https://<project-ref>.functions.supabase.co/update-odds

## 4) Frontend .env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<ANON_KEY>
VITE_REGISTER_URL=https://<project-ref>.functions.supabase.co/register-user
VITE_UPDATE_ODDS_URL=https://<project-ref>.functions.supabase.co/update-odds

## 5) Quick tests
curl -i -X POST "$VITE_REGISTER_URL" -H "content-type: application/json" -d '{"username":"test1","password":"StrongPass1!","promo_code":"ABC"}'
curl -i -X POST "$VITE_UPDATE_ODDS_URL"

## Notes
- Both endpoints include permissive CORS ("*") for easy testing.
- `register-user` uses Service Role -> do NOT expose the key on the frontend; it's stored in Supabase Function secrets.
- Ensure you already created the SQL RPC `public.upsert_events(jsonb)` and RLS/policies we set up earlier.
