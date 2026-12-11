import { useEffect, useRef, useState } from 'react';
import type { GameProps } from '../GameShell';
import { tr } from '../../../i18n/tr';

/**
 * Car Arena. The arena itself is a static page served from /car-arena/ (same origin). It is shown in an iframe and talks to
 * this wrapper with postMessage: it announces itself, receives the set's items and the round length, and reports the score
 * when the round ends. The wrapper turns that into the usual onFinish(accuracy) so results are recorded like any other game.
 */
export function CarArenaGame({ items, allItems, maxQuestions, onFinish }: GameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const sent = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const [nativeFull, setNativeFull] = useState(false);
  const [fallback, setFallback] = useState(false);
  const full = nativeFull || fallback;
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');

  useEffect(() => {
    const strip = (list: GameProps['items']) => list.map((i) => ({ term: i.term, clue: i.clue, wrong: i.wrong, image: i.imageUrl || '' }));
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const d = e.data as { type?: string; correct?: number; total?: number } | null;
      if (!d || typeof d.type !== 'string') return;
      if (d.type === 'car-arena:ready') {
        frame.current?.contentWindow?.postMessage(
          { type: 'car-arena:init', items: strip(items), pool: strip(allItems ?? items), n: maxQuestions ?? items.length },
          window.location.origin,
        );
      } else if ((d.type === 'car-arena:end' || d.type === 'car-arena:finish') && !sent.current) {
        // 'end' = round over (score is final); 'finish' = player tapped Finish. Results open on Finish, or 12 s after the end card.
        const go = () => {
          if (sent.current) return;
          sent.current = true;
          const total = Number(d.total) || 0;
          finishRef.current(total > 0 ? Math.round((100 * (Number(d.correct) || 0)) / total) : 0);
        };
        if (d.type === 'car-arena:finish') go();
        else timer.current = window.setTimeout(go, 12000);
      }
    };
    window.addEventListener('message', onMsg);
    return () => { window.removeEventListener('message', onMsg); window.clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const doc = document as Document & { webkitFullscreenElement?: Element };
    const sync = () => { const active = (doc.fullscreenElement ?? doc.webkitFullscreenElement) === shell.current; setNativeFull(active); if (active) setFallback(false); };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => { document.removeEventListener('fullscreenchange', sync); document.removeEventListener('webkitfullscreenchange', sync); };
  }, []);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFallback(false); };
    window.addEventListener('keydown', onKey);
    document.documentElement.classList.add('game-fs');
    return () => { window.removeEventListener('keydown', onKey); document.documentElement.classList.remove('game-fs'); };
  }, [full]);

  const toggleFull = async () => {
    const node = shell.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    if (!node) return;
    if (fallback) { setFallback(false); return; }
    const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
    if ((doc.fullscreenElement ?? doc.webkitFullscreenElement) === node) {
      try { if (doc.exitFullscreen) await doc.exitFullscreen(); else doc.webkitExitFullscreen?.(); } catch { /* browser stayed in fullscreen */ }
      return;
    }
    try {
      if (node.requestFullscreen) { await node.requestFullscreen({ navigationUI: 'hide' }); return; }
      if (node.webkitRequestFullscreen) { node.webkitRequestFullscreen(); if (doc.webkitFullscreenElement === node) return; }
    } catch { /* blocked in some browsers and embedded webviews */ }
    setFallback(true);
  };

  return (
    <div ref={shell} className={full ? 'fixed inset-0 z-[100] flex flex-col bg-black' : 'relative flex flex-col overflow-hidden rounded-2xl border border-border bg-black'} style={full ? undefined : { height: 'min(70vh, 560px)' }}>
      <div className="flex shrink-0 items-center justify-between gap-2 bg-[#2a2057] px-3 py-1 text-sm font-bold text-white">
        <span>Car Arena</span>
        <button type="button" onClick={() => void toggleFull()} aria-pressed={full}
          className="min-h-11 shrink-0 whitespace-nowrap rounded-lg bg-white px-3 text-[#29215e]"
          aria-label={full ? tr('Exit full screen') : tr('Full screen')}>
          {full ? `✕ ${tr('Exit full screen')}` : `⛶ ${tr('Full screen')}`}
        </button>
      </div>
      <iframe ref={frame} title="Car Arena" src={`${base}/car-arena/index.html?embed=1&v=solo-controls`}
        className="min-h-0 w-full flex-1 border-0" allow="fullscreen; autoplay" />
      {fallback && <p role="status" className="pointer-events-none absolute left-1/2 top-12 z-10 w-max -translate-x-1/2 max-w-[19rem] rounded-lg bg-black/80 px-3 py-2 text-xs text-white" dir="auto">{document.documentElement.lang === 'ar' ? 'اللعبة هتملى الصفحة بس في المتصفح ده. جرّب تفتحها في Chrome.' : 'Fills the page only in this browser. Try opening it in Chrome.'}</p>}
    </div>
  );
}
