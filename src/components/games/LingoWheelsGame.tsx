import { useEffect, useMemo, useRef } from 'react';
import type { GameProps } from './GameShell';

const clean = (s: string) => s.normalize('NFKC').trim().toLowerCase();
export function fuelRunQuestions(items: GameProps['items']) {
  const candidates = [...new Map(items.filter(i => i.term?.trim() && i.clue?.trim()).map(i => [clean(i.term), i])).values()];
  return candidates.slice(0, 6).map((item, index) => {
    const answer = item.term.trim();
    const wrong = [...new Map([...(Array.isArray(item.wrong) ? item.wrong : []), ...candidates.map(i => i.term)]
      .filter(x => typeof x === 'string' && clean(x) && clean(x) !== clean(answer)).map(x => [clean(x), x.trim()])).values()].slice(0, 3);
    const correct = index % 4;
    const options = wrong.slice();
    options.splice(correct, 0, answer);
    return { id: `q-${index + 1}`, prompt: item.clue.trim(), options, correct };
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
  if (!supported) return <p role="status">Fuel Run needs at least four different text questions from a vocabulary or grammar set.</p>;
  return <iframe ref={frame} title="Lingo Wheels: Fuel Run"
    src={`${import.meta.env.BASE_URL}1-lingo-wheels.html?v=75`}
    allow="fullscreen; autoplay" allowFullScreen
    className="block w-full rounded-xl border border-border bg-black" style={{ height: 'min(82dvh, 660px)', minHeight: 285 }}
    onLoad={() => frame.current?.contentWindow?.postMessage({ type: 'lingo-wheels:init', questions }, location.origin)} />;
}
