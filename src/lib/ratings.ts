import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/** Star ratings. One row per tap in `game_ratings`; averages come from the
    `game_rating_stats` view (see supabase/game_ratings_patch.sql). Free-tier
    Supabase only, and the same project the rest of Play already uses.
    One rating per user per game: for signed-in players a unique index rejects
    a second vote and a cast vote cannot be changed (no update/delete policy);
    for guests a device lock in localStorage is the only guard. */
export interface GameRatingStat { n: number; avg: number }

/** An average is shown only once this many students rated the game, so a
    couple of taps cannot paint a game as 1-star or 5-star. */
export const RATING_MIN_COUNT = 10;

/** Local preview builds (VITE_RATINGS_DEMO=1) show made-up numbers so the UI
    can be checked before the table exists. Never set in production. */
const DEMO = import.meta.env.VITE_RATINGS_DEMO === '1';
const DEMO_STATS: Record<string, GameRatingStat> = {
  'treasure-hunt': { n: 23, avg: 4.6 },
  'block-quest': { n: 41, avg: 4.2 },
  'word-racer': { n: 12, avg: 4.9 },
  'car-arena': { n: 18, avg: 4.7 },
  'memory-match': { n: 5, avg: 3.5 }, // under RATING_MIN_COUNT: stays hidden
};

export async function getRatingStats(): Promise<Record<string, GameRatingStat>> {
  if (DEMO) return DEMO_STATS;
  try {
    const { data, error } = await supabase.from('game_rating_stats').select('game_key,ratings,avg');
    if (error || !data) return {};
    const out: Record<string, GameRatingStat> = {};
    for (const r of data as { game_key: string; ratings: number; avg: number }[]) {
      out[r.game_key] = { n: Number(r.ratings), avg: Number(r.avg) };
    }
    return out;
  } catch {
    return {}; // offline or the table not created yet: no pills, nothing breaks
  }
}

/** Fetch the per-game averages once for a page. Empty object until loaded. */
export function useRatingStats(): Record<string, GameRatingStat> {
  const [stats, setStats] = useState<Record<string, GameRatingStat>>({});
  useEffect(() => {
    let on = true;
    getRatingStats().then((s) => { if (on) setStats(s); });
    return () => { on = false; };
  }, []);
  return stats;
}

const ratedKey = (gameKey: string) => `lingobite:rated:${gameKey}`;

/** The stars this device gave the game (0 = not rated on this device). */
export function alreadyRated(gameKey: string): number {
  try { return Number(localStorage.getItem(ratedKey(gameKey))) || 0; } catch { return 0; }
}

/** Whether the prompt was settled on this device: rated or dismissed. This is
    the guest lock, and a cache for signed-in players. */
export function hasSettledRating(gameKey: string): boolean {
  try { return localStorage.getItem(ratedKey(gameKey)) !== null; } catch { return false; }
}

/** "Not now": no vote is stored, but the prompt stays quiet on this device. */
export function dismissRating(gameKey: string): void {
  try { localStorage.setItem(ratedKey(gameKey), 'dismissed'); } catch { /* storage blocked */ }
}

/** A signed-in player's own rating from the server (0 = none). Lets the app
    stay quiet on a new device after they rated somewhere else. */
export async function getMyRating(gameKey: string, userId: string): Promise<number> {
  if (DEMO) return 0;
  try {
    const { data, error } = await supabase.from('game_ratings').select('stars').eq('game_key', gameKey).eq('user_id', userId).limit(1);
    if (error || !data || !data.length) return 0;
    return Number(data[0].stars) || 0;
  } catch {
    return 0;
  }
}

/** Store one rating. The device lock is set first so a flaky network never
    nags the student twice; a rejected duplicate (signed-in, rated before) and
    a failed insert are both silent by design. */
export async function submitRating(gameKey: string, stars: number, userId?: string): Promise<void> {
  try { localStorage.setItem(ratedKey(gameKey), String(stars)); } catch { /* storage blocked */ }
  if (DEMO) return;
  try {
    await supabase.from('game_ratings').insert({ game_key: gameKey, stars, user_id: userId ?? null });
  } catch { /* offline */ }
}

/** Whether the ratings backend exists (someone ran supabase/game_ratings_patch.sql).
    Until then every rating UI stays hidden so the app looks unchanged. */
export async function ratingsAvailable(): Promise<boolean> {
  if (DEMO) return true;
  try {
    const { error } = await supabase.from('game_rating_stats').select('game_key', { count: 'exact', head: true });
    return !error;
  } catch {
    return false;
  }
}
