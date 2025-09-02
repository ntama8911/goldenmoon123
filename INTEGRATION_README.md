# Golden Moon — сборка (фильтрация + вход с одобрением + админка)

## ENV (.env)
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
VITE_UPDATE_ODDS_URL=https://<project>.functions.supabase.co/update-odds

## Edge function
supabase/functions/update-odds/index.ts
Деплой:
  supabase functions deploy update-odds --no-verify-jwt
  supabase secrets set ODDS_API_KEY=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=...

## SQL
- supabase/sql/schema_app.sql — индексы/вьюхи/RLS для events/bets
- supabase/sql/approval_policies.sql — approved + политики + триггер

## Особенности
- Фильтры событий динамические, скрываются исходы без коэффициента.
- Купон: суммы на каждый исход + итого.
- Регистрация: username/password/repeat/promoCode (все обязательны), approved=false → вход закрыт до решения админа.
- Админка: Users + DataManagement (update odds / process results).


## Регистрация через Edge
Функция: `supabase/functions/register-user/index.ts` (публичная, работает с Service Role).
Деплой:
  supabase functions deploy register-user --no-verify-jwt
Секреты (общие с update-odds):
  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

Фронт ожидает:
  VITE_REGISTER_URL=https://<project>.functions.supabase.co/register-user
