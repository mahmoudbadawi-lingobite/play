import { useEffect, useState } from 'react';
import { tr } from '../../i18n/tr';
import { RATING_MIN_COUNT, dismissRating, getMyRating, hasSettledRating, ratingsAvailable, submitRating, type GameRatingStat } from '../../lib/ratings';

/** The little average pill: "★ 4.6 (23)". Hidden until RATING_MIN_COUNT
    students rated the game, and hidden when stats have not loaded. */
export function RatingPill({ stat }: { stat?: GameRatingStat }) {
  if (!stat || stat.n < RATING_MIN_COUNT) return null;
  return (
    <span className="kg-rating" title={tr('{n} ratings', { n: stat.n })}>
      <Star filled className="kg-rating-star" /> {stat.avg.toFixed(1)} <span className="kg-rating-n">({stat.n})</span>
    </span>
  );
}

/** The star graphic: one inline SVG, gold when filled, slate when empty.
    Swapping the artwork later means changing this one component. */
export function Star({ filled, className = '' }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}
      fill={filled ? 'url(#kgstar-gold)' : '#cbd5e1'} stroke={filled ? '#f59e0b' : '#94a3b8'} strokeWidth="1.4"
      strokeLinejoin="round">
      {filled && (
        <defs>
          <linearGradient id="kgstar-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fef08a" />
            <stop offset="0.55" stopColor="#facc15" />
            <stop offset="1" stopColor="#eab308" />
          </linearGradient>
        </defs>
      )}
      <path d="M12 2.2l2.98 6.34 6.94.7-5.19 4.7 1.47 6.86L12 17.4l-6.2 3.4 1.47-6.86-5.19-4.7 6.94-.7z" />
    </svg>
  );
}

/** The after-round prompt: five big gold stars, one tap, done, floating on the
    results screen (no box). Shown only until the student rates once - for a
    signed-in player the server also rejects a second vote; for a guest the
    device lock is what hides it afterwards. */
export function RateGame({ gameKey, userId }: { gameKey: string; userId?: string }) {
  const [locked, setLocked] = useState(() => hasSettledRating(gameKey));
  const [stars, setStars] = useState(0);
  const [done, setDone] = useState(false);
  const [skip, setSkip] = useState(false);
  // Hidden until the ratings table exists (the SQL patch ran), so the app
  // looks unchanged before setup.
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let on = true;
    ratingsAvailable().then((ok) => { if (on) setAvailable(ok); });
    return () => { on = false; };
  }, []);

  useEffect(() => {
    if (!userId || locked) return;
    let on = true;
    getMyRating(gameKey, userId).then((s) => {
      if (on && s > 0) {
        try { localStorage.setItem(`lingobite:rated:${gameKey}`, String(s)); } catch { /* storage blocked */ }
        setLocked(true);
      }
    });
    return () => { on = false; };
  }, [gameKey, userId, locked]);

  if (!available || skip || (locked && !done)) return null;
  const onSkip = () => { dismissRating(gameKey); setSkip(true); };
  const pick = (s: number) => {
    setStars(s);
    setDone(true);
    setLocked(true);
    void submitRating(gameKey, s, userId);
  };
  return (
    <div className="mt-7">
      <p className="font-display text-lg font-bold text-primary">{done ? tr('Thanks for rating!') : tr('Rate this game')}</p>
      <div className="mt-2 flex justify-center gap-4" role="group" aria-label={tr('Rate this game')}>
        {[1, 2, 3, 4, 5].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => pick(s)}
            disabled={done}
            aria-label={tr('{n} stars', { n: s })}
            className={`transition-transform hover:scale-125 ${done && s === stars ? 'scale-125' : ''}`}
          >
            <Star filled={s <= stars}
              className={`h-9 w-9 drop-shadow-[0_2px_3px_rgba(0,0,0,0.3)] transition ${s <= stars ? '' : 'opacity-40'}`} />
          </button>
        ))}
      </div>
      {!done && (
        <button type="button" onClick={onSkip} className="mt-2 text-xs text-muted-foreground underline">
          {tr('Not now')}
        </button>
      )}
    </div>
  );
}
