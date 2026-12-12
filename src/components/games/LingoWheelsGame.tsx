import { useEffect, useMemo, useRef } from 'react';
import type { GameProps } from './GameShell';

const clean = (s: string) => s.normalize('NFKC').trim().toLowerCase();
const imageDependent = /\b(?:picture|image|photo)\b|^(?:i can see|this is|these are|it is|there (?:is|are))(?:\s+an?)?\s+[_…\.\s]+[?!.]?$/i;
function pictureURL(raw?: string) {
  if (!raw?.trim()) return undefined;
  try {
    const url = new URL(raw, location.href);
    return url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === location.origin) ? url.href : undefined;
  } catch { return undefined; }
}
export function fuelRunQuestions(items: GameProps['items']) {
  const candidates = [...new Map(items.filter(i => i.term?.trim() && i.clue?.trim()).map(i => [clean(i.term), i])).values()];
  const clueCounts = new Map<string, number>();
  for (const i of candidates) clueCounts.set(clean(i.clue), (clueCounts.get(clean(i.clue)) ?? 0) + 1);
  const requiresPicture = (i: typeof candidates[number]) => imageDependent.test(i.clue.trim()) ||
    ((clueCounts.get(clean(i.clue)) ?? 0) > 1 && !i.clue.includes('['));
  const textOnly = candidates.filter(i => !requiresPicture(i));
  const picked = candidates.slice(0, 6);
  const used = new Set(picked.map(i => clean(i.term)));
  const reserves = textOnly.filter(i => !used.has(clean(i.term)));
  function choices(item: typeof candidates[number], index: number, prompt: string) {
    const answer = item.term.trim();
    const wrong = [...new Map([...(Array.isArray(item.wrong) ? item.wrong : []), ...candidates.map(i => i.term)]
      .filter(x => typeof x === 'string' && clean(x) && clean(x) !== clean(answer)).map(x => [clean(x), x.trim()])).values()].slice(0, 3);
    const correct = index % (wrong.length + 1);
    const options = wrong.slice();
import type { GameProps } from './GameShell';

const clean = (s: string) => s.normalize('NFKC').trim().toLowerCase();
const imageDependent = /\b(?:picture|image|photo)\b|^(?:i can see|this is|these are|it is|there (?:is|are))(?:\s+an?)?\s+[_…\.\s]+[?!.]?$/i;
function pictureURL(raw?: string) {
  if (!raw?.trim()) return undefined;
  try {
    const url = new URL(raw, location.href);
    return url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === location.origin) ? url.href : undefined;
  } catch { return undefined; }
}
export function fuelRunQuestions(items: GameProps['items']) {
  const candidates = [...new Map(items.filter(i => i.term?.trim() && i.clue?.trim()).map(i => [clean(i.term), i])).values()];
  const clueCounts = new Map<string, number>();
  for (const i of candidates) clueCounts.set(clean(i.clue), (clueCounts.get(clean(i.clue)) ?? 0) + 1);
  const requiresPicture = (i: typeof candidates[number]) => imageDependent.test(i.clue.trim()) ||
    ((clueCounts.get(clean(i.clue)) ?? 0) > 1 && !i.clue.includes('['));
  const textOnly = candidates.filter(i => !requiresPicture(i));
  const picked = candidates.slice(0, 6);
  const used = new Set(picked.map(i => clean(i.term)));
  const reserves = textOnly.filter(i => !used.has(clean(i.term)));
  function choices(item: typeof candidates[number], index: number, prompt: string) {
    const answer = item.term.trim();
    const wrong = [...new Map([...(Array.isArray(item.wrong) ? item.wrong : []), ...candidates.map(i => i.term)]
      .filter(x => typeof x === 'string' && clean(x) && clean(x) !== clean(answer)).map(x => [clean(x), x.trim()])).values()].slice(0, 3);
    const correct = index % (wrong.length + 1);
    const options = wrong.slice();
    options.splice(correct, 0, answer);
    return { prompt, options, correct };
  }
  return picked.map((item, index) => {
    const id = `q-${index + 1}`;
    const imageUrl = pictureURL(item.imageUrl);
    if (!imageUrl && !item.imageUrl && !requiresPicture(item)) return { id, ...choices(item, index, item.clue.trim()) };
    const reserve = reserves.shift();
    // An all-picture set may have no spare text clue. Use a letter-completion variant with
    // the same word and one correct answer, rather than showing an unanswerable picture prompt.
    const word = Array.from(item.term.trim());
    const blank = word.findIndex(ch => /\p{L}/u.test(ch));
    let fallback;
    if (!requiresPicture(item)) fallback = choices(item, index, item.clue.trim());
    else if (reserve) fallback = choices(reserve, index, reserve.clue.trim());
    else if (blank < 0 || word.length < 3) fallback = choices(item, index, `Match this entry: ${item.term.trim()}`);
    else {
      const letter = word[blank];
      word[blank] = '_';
      const options = [...'zxqv'].filter(ch => clean(ch) !== clean(letter)).slice(0, 3);
      const correct = index % (options.length + 1);
      options.splice(correct, 0, letter);
      // The visible word removes ambiguity even when multiple spellings could fit this blank.
      fallback = { prompt: `Which letter completes “${word.join('')}” to match “${item.term.trim()}”?`, options, correct };
    }
    return imageUrl ? { id, ...choices(item, index, item.clue.trim()), imageUrl, fallback } : { id, ...fallback };
  });
}

export function LingoWheelsGame({ items, skill, onFinish }: GameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const sent = useRef(false);
  const finish = useRef(onFinish);
  finish.current = onFinish;
  const questions = useMemo(() => fuelRunQuestions(items), [items]);
  const supported = skill !== 'reading' && skill !== 'spelling' && questions.length >= 4;
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (!supported || event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      const data = event.data;
      if (data?.type === 'lingo-wheels:finish' && !sent.current && data.total === questions.length &&
          Number.isInteger(data.correct) && data.correct >= 0 && data.correct <= data.total) {
        sent.current = true;
        finish.current(Math.round(100 * data.correct / data.total));
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [questions, supported]);
  if (!supported) return <p role="status">Fuel Run needs at least four different questions from a vocabulary or grammar set.</p>;
  return <iframe ref={frame} title="Lingo Wheels: Fuel Run"
    src={`${import.meta.env.BASE_URL}2-4-2-lingo-wheels.html?v=79`}
    allow="fullscreen; autoplay" allowFullScreen
    className="block w-full rounded-xl border border-border bg-black" style={{ height: 'min(82dvh, 660px)', minHeight: 285 }}
    onLoad={() => frame.current?.contentWindow?.postMessage({ type: 'lingo-wheels:init', questions }, location.origin)} />;
}
