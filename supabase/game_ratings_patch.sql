-- Game star ratings (LingoBite Play). Run once in the Supabase SQL editor.
-- Students tap 1-5 stars after a round; the average shows on the home cards,
-- the game picker and inside each game. Free tier only: one tiny table + one view.
-- One rating per user per game, no changes: signed-in players are enforced by a
-- unique index, guests by a device lock in the app (see src/lib/ratings.ts).
-- Undo: drop view public.game_rating_stats; drop table public.game_ratings;

create table if not exists public.game_ratings (
  id bigint generated always as identity primary key,
  game_key text not null,
  stars smallint not null check (stars between 1 and 5),
  user_id text,                 -- signed-in player's uid; null for guests
  created_at timestamptz not null default now()
);

alter table public.game_ratings enable row level security;

-- Anyone playing (guests included) can add a rating. There is deliberately no
-- update or delete policy: a cast rating cannot be changed or removed by clients.
create policy "anyone can rate"
  on public.game_ratings for insert
  to anon, authenticated
  with check (stars between 1 and 5 and char_length(game_key) between 1 and 40);

-- Signed-in players can read back only their own rating (so the app knows not
-- to ask again on a new device). Nobody can read other people's rows.
create policy "players read their own rating"
  on public.game_ratings for select
  to authenticated
  using (user_id = auth.uid()::text);

-- One rating per signed-in user per game; a second insert is rejected.
create unique index if not exists game_ratings_one_per_user
  on public.game_ratings (game_key, user_id) where user_id is not null;

-- Averages only, per game. The client reads this view, never the raw rows.
create or replace view public.game_rating_stats as
  select game_key, count(*)::int as ratings, round(avg(stars)::numeric, 1) as avg
  from public.game_ratings
  group by game_key;

grant select on public.game_rating_stats to anon, authenticated;
