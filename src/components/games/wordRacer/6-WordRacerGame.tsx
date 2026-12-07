import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../GameShell';
import type { ContentItem } from '../../../types';
import { tr } from '../../../i18n/tr';
import { useNavigate } from 'react-router-dom';
import { sfx } from './sfx';

const BASE = `${import.meta.env.BASE_URL}word-racer/`;
const THEMES = [
  { id: 'forest', label: 'Bamboo Forest', icon: '🎋' },
  { id: 'city', label: 'Toy City', icon: '🏙️' },
  { id: 'space', label: 'Space', icon: '🪐' },
  { id: 'egypt', label: 'Egypt Pyramids', icon: '🏺' },
  { id: 'saudi', label: 'Saudi Desert', icon: '🐪' },
  { id: 'candy', label: 'Candy Land', icon: '🍭' },
  { id: 'snow', label: 'Snowy Alps', icon: '🏔️' },
  { id: 'beach', label: 'Red Sea Coast', icon: '🏖️' },
] as const;
const CARS = [
  { id: 'blue', scale: 1 },
  { id: 'red', scale: 1 },
  { id: 'green', scale: 1 },
  { id: 'coupe', scale: 1.05 },
  { id: 'tuktuk', scale: 0.8 },
  { id: 'bus', scale: 0.9 },
  { id: 'truck', scale: 1 },
] as const;
const TRAFFIC = ['car-red', 'car-green', 'car-coupe', 'car-tuktuk', 'car-bus', 'car-truck'];
const MAX_Q = 10;
const FLAT_GROUND: string[] = ['saudi', 'candy'];
// new tracks: a dark road that clearly runs away from the car, plus roadside scenery that streams past
const ROADS: Record<string, { road: string; edge: string; hz: number; row: number }> = {
  egypt: { road: '#4d453d', edge: '#f2e6c4', hz: 230, row: 510 },
  saudi: { road: '#4a4540', edge: '#f4ead0', hz: 212, row: 480 },
  candy: { road: '#6a3d28', edge: '#ffd6ea', hz: 240, row: 520 },
  snow: { road: '#4a5364', edge: '#ffffff', hz: 248, row: 540 },
  beach: { road: '#4f4a46', edge: '#f6efd8', hz: 248, row: 540 },
}; // tracks whose bottom edge is busy: use one flat road colour
// Files in public/word-racer carry a numeric prefix (added by the GitHub uploader).
const FILE_NO: Record<string, number> = { 'bg-city': 1, 'bg-forest': 2, 'bg-space': 3, 'car-blue': 4, 'car-red': 5, 'car-green': 6, 'turbo': 7, 'crash': 8, 'finish': 9, 'board': 10, 'beam': 11, 'pillar': 12, 'bg-egypt': 1, 'bg-saudi': 2, 'bg-candy': 3, 'bg-snow': 4, 'bg-beach': 5, 'car-coupe': 6, 'car-tuktuk': 7, 'car-bus': 8, 'car-truck': 9 };

const CRUISE = 0.5; // rolling speed with no pedal
const TOP_SPEED = 2.1;
const STATION_GAP = 800; // meters between fuel stations
const RS_IMGS = ['bld-brick', 'bld-beige', 'bld-yellow', 'bld-shops', 'palm', 'palm']; // roadside scenery pool
const FUEL_PER_M = 100 / 950; // a full tank outlasts one gap, barely
const Q_PER_STOP = 3;

type ThemeId = (typeof THEMES)[number]['id'];
type CarId = (typeof CARS)[number]['id'];
type CamView = 'out' | 'in';
interface Opt { label: string; ok: boolean }
interface Q { clue: string; opts: Opt[] }

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
function shuffle<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

function buildQuestions(items: ContentItem[], max = MAX_Q): Q[] {
  return shuffle(items).slice(0, Math.min(max, items.length)).map((item) => {
    const seen = new Set([norm(item.term)]);
    const wrong: string[] = [];
    for (const w of item.wrong ?? []) { const k = norm(w); if (k && !seen.has(k) && wrong.length < 2) { seen.add(k); wrong.push(w.trim()); } }
    for (const o of shuffle(items)) {
      if (wrong.length >= 2) break;
      const k = norm(o.term); if (!k || seen.has(k)) continue; seen.add(k); wrong.push(o.term.trim());
    }
    const opts = shuffle<Opt>([{ label: item.term.trim().split(/\s*[/|]\s*/)[0], ok: true }, ...wrong.map((label) => ({ label, ok: false }))]);
    return { clue: item.clue, opts };
  });
}


function useFullscreen() {
  const boxRef = useRef<HTMLDivElement>(null);
  const [native, setNative] = useState(false);
  const [pseudo, setPseudo] = useState(false);
  useEffect(() => {
    const on = () => setNative(!!(document.fullscreenElement || (document as any).webkitFullscreenElement));
    document.addEventListener('fullscreenchange', on); document.addEventListener('webkitfullscreenchange', on);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPseudo(false); };
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('fullscreenchange', on); document.removeEventListener('webkitfullscreenchange', on); window.removeEventListener('keydown', key); };
  }, []);
  const enter = async () => {
    const el = boxRef.current as any;
    try {
      if (el?.requestFullscreen) { await el.requestFullscreen({ navigationUI: 'hide' }); try { await (screen.orientation as any)?.lock?.('portrait'); } catch { /* optional */ } return; }
      if (el?.webkitRequestFullscreen) { el.webkitRequestFullscreen(); return; }
    } catch { /* fall through to the in-page full screen */ }
    setPseudo(true); // iOS Safari and others: fill the whole page instead
  };
  const exit = async () => {
    setPseudo(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen(); else if ((document as any).webkitFullscreenElement) (document as any).webkitExitFullscreen();
    } catch { /* ignore */ }
  };
  const isFs = native || pseudo;
  return { boxRef, isFs, enter, exit };
}

type FsApi = ReturnType<typeof useFullscreen>;
function FsShell({ fs, children }: { fs: FsApi; children: React.ReactNode }) {
  const [dismissed, setDismissed] = useState(false);
  return (
    <div ref={fs.boxRef} style={fs.isFs ? { position: 'fixed', inset: 0, zIndex: 99999, overflow: 'auto', background: '#f7f3ee', padding: 'max(10px, env(safe-area-inset-top)) 10px max(10px, env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', justifyContent: 'center' } : undefined}>
      {fs.isFs && (
        <button type="button" onClick={fs.exit} aria-label="Exit full screen" style={{ position: 'fixed', top: 'max(10px, env(safe-area-inset-top))', right: 10, zIndex: 100000, border: 0, borderRadius: 999, padding: '8px 14px', background: 'rgba(40,24,10,0.85)', color: '#fff', fontWeight: 700, fontSize: 14 }}>✕ {tr('Exit full screen')}</button>
      )}
      {!fs.isFs && !dismissed && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, padding: '10px 12px', borderRadius: 14, background: '#fff4d6', border: '1px solid #e0a458', color: '#3b2410', fontSize: 14, fontWeight: 600 }}>
          <span style={{ flex: 1 }}>📱 {tr('Play Word Racer full screen for the best view!')}</span>
          <button type="button" onClick={fs.enter} style={{ border: 0, borderRadius: 10, padding: '8px 12px', background: '#2f6bff', color: '#fff', fontWeight: 800, whiteSpace: 'nowrap' }}>{tr('Full screen')}</button>
          <button type="button" onClick={() => setDismissed(true)} aria-label={tr('Not now')} style={{ border: 0, background: 'transparent', fontSize: 18, lineHeight: 1, padding: 4, color: '#3b2410' }}>✕</button>
        </div>
      )}
      {children}
    </div>
  );
}

function loadImg(name: string): Promise<HTMLImageElement> {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i); i.onerror = () => res(i);
    // Optional art without a numeric prefix (e.g. the owner's fuel-station drawing)
    // loads by its plain name; a missing file just leaves naturalWidth 0.
    i.src = FILE_NO[name] ? `${BASE}${FILE_NO[name]}-${name}.webp` : `${BASE}${name}.webp`;
  });
}

export function WordRacerGame({ items, onFinish, maxQuestions }: GameProps) {
  const fs = useFullscreen();
  const navigate = useNavigate();
  const exitGame = () => { if (fs.isFs) fs.exit(); if (window.history.length > 1) navigate(-1); else navigate('/library'); };
  const [phase, setPhase] = useState<'menu' | 'play'>('menu');
  const [theme, setTheme] = useState<ThemeId>('forest');
  const [car, setCar] = useState<CarId>('blue');
  const [view, setView] = useState<CamView>('out');
  const [ready, setReady] = useState(false);
  const imgs = useRef<Record<string, HTMLImageElement>>({});
  const questions = useMemo(() => buildQuestions(items, maxQuestions), [items, maxQuestions]);

  useEffect(() => {
    const names = ['bg-forest', 'bg-city', 'bg-space', 'bg-egypt', 'bg-saudi', 'bg-candy', 'bg-snow', 'bg-beach', 'car-blue', 'car-red', 'car-green', 'car-coupe', 'car-tuktuk', 'car-bus', 'car-truck', 'board', 'beam', 'pillar', 'turbo', 'crash', 'finish', 'station', 'palm', 'bld-yellow', 'bld-shops', 'bld-beige', 'bld-brick'];
    Promise.all(names.map(loadImg)).then((arr) => { names.forEach((n, i) => (imgs.current[n] = arr[i])); setReady(true); });
  }, []);

  if (phase === 'menu') {
    return (
      <FsShell fs={fs}>
      <div className="card-surface p-6 text-center">
        <div className="text-5xl">🏎️</div>
        <h2 className="mt-2 font-display text-2xl font-bold text-primary">{tr('Word Racer')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{tr('Hold GAS to speed up, dodge traffic, and answer questions at fuel stations!')}</p>
        <p className="mt-5 text-sm font-semibold text-primary">{tr('Choose your track')}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {THEMES.map((t) => (
            <button key={t.id} onClick={() => setTheme(t.id)} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${theme === t.id ? 'border-secondary bg-secondary/15 text-primary' : 'border-border text-muted-foreground'}`}>
              <span className="mr-1">{t.icon}</span>{tr(t.label)}
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm font-semibold text-primary">{tr('Choose your car')}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {CARS.map((c) => (
            <button key={c.id} onClick={() => setCar(c.id)} className={`rounded-xl border p-2 ${car === c.id ? 'border-secondary bg-secondary/15' : 'border-border'}`} aria-label={c.id}>
              <img src={`${BASE}${FILE_NO[`car-${c.id}`]}-car-${c.id}.webp`} alt="" className="h-12 w-auto max-w-[72px] object-contain" />
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm font-semibold text-primary">{tr('Camera')}</p>
        <div className="mt-2 flex justify-center gap-2">
          {([['out', `🚗 ${tr('Outside view')}`], ['in', `🛞 ${tr('Inside view')}`]] as const).map(([v, label]) => (
            <button key={v} onClick={() => setView(v)} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${view === v ? 'border-secondary bg-secondary/15 text-primary' : 'border-border text-muted-foreground'}`}>
              {label}
            </button>
          ))}
        </div>
        <button disabled={!ready} onClick={() => { sfx.unlock(); setPhase('play'); }} className="mt-6 w-full rounded-lg bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-40">
          {ready ? tr('Start race') : tr('Loading game...')}
        </button>
        <button type="button" onClick={exitGame} className="mt-2 w-full rounded-lg border border-border py-2 text-sm font-semibold text-primary">{tr('Exit game')}</button>
      </div>
      </FsShell>
    );
  }
  return <FsShell fs={fs}><Race fs={fs} onExit={exitGame} questions={questions} theme={theme} car={car} view0={view} imgs={imgs.current} onFinish={onFinish} /></FsShell>;
}

interface TrafficCar { lane: number; z: number; spd: number; img: string }
interface Roadside { img: string; side: number; z: number; off: number; scl: number }

function Race({ fs, onExit, questions, theme, car, view0, imgs, onFinish }: { fs: FsApi; onExit: () => void; questions: Q[]; theme: ThemeId; car: CarId; view0: CamView; imgs: Record<string, HTMLImageElement>; onFinish: GameProps['onFinish'] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState({ kmh: 0, fuel: 100, score: 0, st: STATION_GAP, msg: '', ok: true });
  const [muted, setMuted] = useState(sfx.muted);
  const [view, setView] = useState<CamView>(view0);
  const viewRef = useRef(view); viewRef.current = view;
  const [quizQ, setQuizQ] = useState<Q | null>(null);
  const [quizFb, setQuizFb] = useState(-1);
  const g = useRef({
    lane: 1, laneTap: -1, speed: CRUISE, fuel: 100, dist: 0, nextSt: STATION_GAP, finishAt: 0,
    qi: 0, score: 0, gas: false, brake: false, steer: 0,
    shake: 0, boost: 0, crashT: 0, msgT: 0, warned: false,
    phase: 'drive' as 'drive' | 'pullin' | 'fueling' | 'driveout' | 'finish',
    phaseT: 0, quizShown: false, spawnT: 1.2, traffic: [] as TrafficCar[], done: false,
    roadside: [] as Roadside[], nextRsL: 10, nextRsR: 28,
  });
  const [mutedTick, setMutedTick] = useState(0); void mutedTick;
  const finishRef = useRef(onFinish); finishRef.current = onFinish;
  const quizOpenRef = useRef<() => void>(() => {});
  quizOpenRef.current = () => {
    const s = g.current; const q = questions[s.qi];
    if (q) { setQuizQ(q); setQuizFb(-1); }
  };

  const answer = (i: number) => {
    const s = g.current;
    if (quizFb >= 0 || !quizQ) return;
    const ok = quizQ.opts[i].ok;
    if (ok) { s.score++; sfx.play('turbo'); } else sfx.play('crash');
    s.fuel = Math.min(100, s.fuel + (ok ? 34 : 12));
    setQuizFb(i);
    setTimeout(() => {
      s.qi++;
      const stopDone = s.qi % Q_PER_STOP === 0 || s.qi >= questions.length;
      if (stopDone) {
        setQuizQ(null);
        s.phase = 'driveout'; s.phaseT = 0; s.quizShown = false; s.boost = 1; s.fuel = 100; s.warned = false;
        sfx.play('whoosh');
        if (s.qi >= questions.length) s.finishAt = s.dist + 400;
      } else {
        setQuizQ(questions[s.qi]); setQuizFb(-1);
      }
    }, 800);
  };

  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext('2d')!;
    const W = 720, H = 960; cv.width = W; cv.height = H;
    let flat: string | null = null;
    sfx.unlock(); sfx.play('start');
    const s = g.current; let raf = 0; let last = performance.now();
    const HY = H * 0.36; // top of the ground band
    const HR = ROADS[theme]?.hz ?? HY; const road = (z: number) => { const t = 1 - Math.pow(1 - z, 2.0); const y = HR + (H * 0.98 - HR) * t; const half = W * ((ROADS[theme] ? 0.004 : 0.1) + (ROADS[theme] ? 0.556 : 0.46) * t); return { y, t, half }; };
    const tapLane = (n: number) => { s.laneTap = n; };
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'ArrowLeft') s.steer = -1; else if (e.key === 'ArrowRight') s.steer = 1;
      else if (e.key === 'ArrowUp') s.gas = true; else if (e.key === 'ArrowDown') s.brake = true;
    };
    const keyUp = (e: KeyboardEvent) => {
      if ((e.key === 'ArrowLeft' && s.steer === -1) || (e.key === 'ArrowRight' && s.steer === 1)) s.steer = 0;
      if (e.key === 'ArrowUp') s.gas = false; if (e.key === 'ArrowDown') s.brake = false;
    };
    const down = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width; tapLane(x < 1 / 3 ? 0 : x < 2 / 3 ? 1 : 2); if (s.phase === 'drive') sfx.play('squeal'); };
    window.addEventListener('keydown', key); window.addEventListener('keyup', keyUp); cv.addEventListener('pointerdown', down);

    const outlined = (t: string, x: number, y: number, fill = '#fff', stroke = '#3b2410', lw = 6) => { ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(t, x, y); ctx.fillStyle = fill; ctx.fillText(t, x, y); };

    // The fuel station, drawn with shapes so the game works before the owner's art lands;
    // when public/word-racer/station.webp exists it is used instead.
    const drawStation = (z: number) => {
      const img = imgs['station'];
      const p = road(Math.min(1, z));
      const sc = 0.25 + z * 1.15;
      if (img && img.naturalWidth) {
        const w = 340 * sc, h = w * (img.naturalHeight / img.naturalWidth);
        ctx.drawImage(img, W / 2 + p.half * 1.1 - w / 2, p.y + 46 * z - h, w, h);
        return;
      }
      const x = W / 2 + p.half * 1.1, base = p.y + 46 * z;
      ctx.save(); ctx.translate(x, base); ctx.scale(sc, sc);
      // canopy
      ctx.fillStyle = '#e63b30'; ctx.beginPath(); ctx.roundRect(-130, -190, 260, 34, 10); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-130, -172, 260, 8);
      // pillars
      ctx.fillStyle = '#8d98a4'; ctx.fillRect(-104, -156, 14, 156); ctx.fillRect(90, -156, 14, 156);
      // pumps
      for (const px of [-70, 30]) {
        ctx.fillStyle = '#e63b30'; ctx.beginPath(); ctx.roundRect(px, -92, 44, 92, 8); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(px + 7, -80, 30, 22);
        ctx.fillStyle = '#3d4650'; ctx.fillRect(px + 36, -70, 8, 40);
      }
      // round sign with a pump glyph
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -226, 34, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 7; ctx.strokeStyle = '#e63b30'; ctx.stroke();
      ctx.fillStyle = '#3d4650'; ctx.fillRect(-12, -240, 18, 24); ctx.fillRect(6, -236, 10, 6); ctx.fillRect(-9, -216, 12, 4);
      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      // ---- physics ----
      if (s.phase === 'drive') {
        if (s.gas) s.speed = Math.min(TOP_SPEED, s.speed + dt * 1.1);
        else if (s.brake) s.speed = Math.max(0.12, s.speed - dt * 2.2);
        else s.speed += (CRUISE - s.speed) * dt * 0.4;
        if (s.boost > 0) s.speed = Math.min(TOP_SPEED, s.speed + dt * 0.8);
        if (s.steer !== 0) { s.lane = Math.max(-0.05, Math.min(2.05, s.lane + s.steer * dt * 2.4)); s.laneTap = -1; }
        else if (s.laneTap >= 0) { s.lane += (s.laneTap - s.lane) * Math.min(1, dt * 8); if (Math.abs(s.laneTap - s.lane) < 0.05) s.laneTap = -1; }
        s.dist += s.speed * dt * 10;
        s.fuel = Math.max(0, s.fuel - s.speed * dt * 10 * FUEL_PER_M);
        if (s.fuel <= 20 && !s.warned) { s.warned = true; setHud((h) => ({ ...h, msg: `⛽ ${tr('Low fuel!')}`, ok: false })); s.msgT = 1.4; }
        if (s.fuel <= 0.5 && s.dist < s.nextSt - 8) s.nextSt = s.dist + 6; // out of fuel: coast into the next bay
        if (s.dist >= s.nextSt - 6) { s.phase = 'pullin'; s.phaseT = 0; s.gas = false; s.brake = false; }
        if (s.finishAt && s.dist >= s.finishAt) { s.phase = 'finish'; s.phaseT = 0; sfx.play('finish'); sfx.engineOff(); s.done = true; setTimeout(() => finishRef.current(Math.round((s.score / questions.length) * 100)), 1200); }
        // traffic
        s.spawnT -= dt;
        if (s.spawnT <= 0 && s.traffic.length < 4) {
          s.traffic.push({ lane: Math.floor(Math.random() * 3), z: 0.04, spd: 0.3 + Math.random() * 0.35, img: TRAFFIC[Math.floor(Math.random() * TRAFFIC.length)] });
          s.spawnT = 0.9 + Math.random() * 1.7;
        }
        for (const t of s.traffic) t.z += (s.speed - t.spd) * dt * 0.16;
        s.traffic = s.traffic.filter((t) => t.z < 1.25 && t.z > -0.05);
        // plant buildings/palms on both roadsides, staggered so the two sides don't mirror
        if (s.dist >= s.nextRsL) {
          s.roadside.push({ img: RS_IMGS[Math.floor(Math.random() * RS_IMGS.length)], side: -1, z: 0, off: Math.random() * 0.3, scl: 0.85 + Math.random() * 0.4 });
          s.nextRsL = s.dist + 18 + Math.random() * 22;
        }
        if (s.dist >= s.nextRsR) {
          s.roadside.push({ img: RS_IMGS[Math.floor(Math.random() * RS_IMGS.length)], side: 1, z: 0, off: Math.random() * 0.3, scl: 0.85 + Math.random() * 0.4 });
          s.nextRsR = s.dist + 18 + Math.random() * 22;
        }
        if (s.crashT <= 0) {
          const hit = s.traffic.find((t) => t.z > 0.9 && t.z < 1.08 && Math.abs(t.lane - s.lane) < 0.42);
          if (hit) {
            s.traffic = s.traffic.filter((t) => t !== hit);
            s.crashT = 1; s.shake = 1; s.speed = Math.max(0.12, s.speed * 0.35); s.fuel = Math.max(0, s.fuel - 4);
            sfx.play('crash'); setHud((h) => ({ ...h, msg: tr('Watch out!'), ok: false })); s.msgT = 1.1;
          }
        }
      } else if (s.phase === 'pullin') {
        s.speed += (0 - s.speed) * Math.min(1, dt * 2.2);
        s.lane += (2.32 - s.lane) * Math.min(1, dt * 2);
        s.dist += s.speed * dt * 10;
        s.phaseT += dt;
        if (s.phaseT > 1.35) { s.phase = 'fueling'; s.phaseT = 0; sfx.engineOff(); }
      } else if (s.phase === 'fueling') {
        s.speed = 0;
        if (!s.quizShown) { s.quizShown = true; quizOpenRef.current(); }
      } else if (s.phase === 'driveout') {
        s.lane += (1 - s.lane) * Math.min(1, dt * 2);
        s.speed = Math.min(CRUISE * 1.4, s.speed + dt * 0.8);
        s.dist += s.speed * dt * 10;
        s.phaseT += dt;
        if (s.phaseT > 1.2) { s.phase = 'drive'; s.nextSt = s.dist + STATION_GAP; }
      } else if (s.phase === 'finish') {
        s.speed += (0.3 - s.speed) * Math.min(1, dt * 1.5);
        s.dist += s.speed * dt * 10;
      }
      if (s.phase === 'drive' || s.phase === 'driveout') sfx.engine(s.speed);
      // roadside scenery advances at the same world speed as the road, in every moving phase
      for (const r of s.roadside) r.z += s.speed * dt * 0.16;
      s.roadside = s.roadside.filter((r) => r.z < 1.15);
      s.shake = Math.max(0, s.shake - dt * 3); s.boost = Math.max(0, s.boost - dt * 1.4); s.crashT = Math.max(0, s.crashT - dt * 1.2); s.msgT = Math.max(0, s.msgT - dt);

      // ---- HUD (throttled) ----
      const kmh = Math.round(s.speed * 95);
      const stLeft = s.finishAt ? Math.max(0, Math.round(s.finishAt - s.dist)) : Math.max(0, Math.round(s.nextSt - s.dist));
      setHud((h) => (h.kmh === kmh && h.fuel === Math.round(s.fuel) && h.st === stLeft && h.score === s.score ? h : { ...h, kmh, fuel: Math.round(s.fuel), st: stLeft, score: s.score }));

      // ---- draw ----
      ctx.save();
      if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 18 * s.shake, (Math.random() - 0.5) * 18 * s.shake);
      const inCar = viewRef.current === 'in';
      // background
      const bg = imgs[`bg-${theme}`];
      if (bg && bg.naturalWidth) { const sc = Math.max(W / bg.naturalWidth, (H * 0.5) / bg.naturalHeight); const bw = bg.naturalWidth * sc, bh = bg.naturalHeight * sc; const zoom = 1 + 0.015 * Math.sin(s.dist * 6) + s.boost * 0.04; ctx.drawImage(bg, (W - bw * zoom) / 2 - (s.lane - 1) * 22, HY - bh * zoom + 40, bw * zoom, bh * zoom); }
      // ground: stretch the bottom row of the background art so the road is the same colour as the picture
      if (bg && bg.naturalWidth && (FLAT_GROUND.includes(theme) || ROADS[theme])) {
        if (!flat) { const c = document.createElement('canvas'); c.width = 1; c.height = 1; const g2 = c.getContext('2d')!; g2.drawImage(bg, bg.naturalWidth * 0.3, bg.naturalHeight * (ROADS[theme] ? ROADS[theme].row / 714 : 0.76), bg.naturalWidth * 0.4, 12, 0, 0, 1, 1); const d = g2.getImageData(0, 0, 1, 1).data; flat = `rgb(${d[0]},${d[1]},${d[2]})`; }
        ctx.fillStyle = flat; ctx.fillRect(0, ROADS[theme] ? HR : HY + 39, W, H);
      } else
      if (bg && bg.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.rect(0, HY + 39, W, H); ctx.clip(); ctx.filter = 'blur(14px)'; ctx.drawImage(bg, 0, bg.naturalHeight - 3, bg.naturalWidth, 3, -30, HY + 20, W + 60, H - HY + 40); ctx.restore(); }
      // scrolling road bands: the ground visibly streams toward the player
      ctx.save(); ctx.beginPath(); ctx.rect(0, HY + 39, W, H); ctx.clip();
      for (let i = 0; i < 14 && !ROADS[theme]; i++) { const z0 = ((i / 14) + (s.dist * 0.9) % (1 / 7)) % 1; const z1 = Math.min(1, z0 + 0.035); if (i % 2) continue; ctx.fillStyle = 'rgba(60,30,10,0.10)'; ctx.fillRect(0, road(z0).y, W, road(z1).y - road(z0).y); }
      ctx.restore();
      const RD = ROADS[theme];
      if (RD) {
        const r0 = road(0), r1 = road(1);
        ctx.save(); ctx.beginPath(); ctx.rect(0, HR, W, H); ctx.clip();
        ctx.fillStyle = RD.road; ctx.beginPath(); ctx.moveTo(W / 2 - r0.half, r0.y); ctx.lineTo(W / 2 + r0.half, r0.y); ctx.lineTo(W / 2 + r1.half, r1.y); ctx.lineTo(W / 2 - r1.half, r1.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = RD.edge;
        for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(W / 2 + sd * r0.half, r0.y); ctx.lineTo(W / 2 + sd * r0.half * 1.07, r0.y); ctx.lineTo(W / 2 + sd * r1.half * 1.07, r1.y); ctx.lineTo(W / 2 + sd * r1.half, r1.y); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 12; i++) { const z = ((i / 12) + (s.dist * 0.7) % (1 / 12)) % 1; const a = road(z), b = road(Math.min(1, z + 0.03)); for (const k of [-1 / 3, 1 / 3]) { ctx.lineWidth = 3 + a.t * 9; ctx.beginPath(); ctx.moveTo(W / 2 + a.half * k, a.y); ctx.lineTo(W / 2 + b.half * k, b.y); ctx.stroke(); } }
      // roadside buildings & palms (far first), planted just outside both road edges
      for (const r of [...s.roadside].sort((a, b) => a.z - b.z)) {
        const ri = imgs[r.img];
        if (!ri || !ri.naturalWidth) continue;
        const p = road(Math.min(1, r.z));
        const bw = 300 * (0.22 + r.z * 1.1) * r.scl;
        const x = W / 2 + r.side * p.half * (1.14 + r.off);
        ctx.drawImage(ri, x - bw / 2, p.y + 44 * r.z - bw * (ri.naturalHeight / ri.naturalWidth), bw, bw * (ri.naturalHeight / ri.naturalWidth));
      }
      // speed lines (road-speed feel)
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) { const z = (((i * 0.137) % 1) + s.dist * 1.6) % 1; const r = road(z); const rx = ((i * 0.618) % 1) * 2 - 1; const x = W / 2 + rx * r.half * 1.15; ctx.lineWidth = 1 + r.t * 4; ctx.globalAlpha = 0.15 + r.t * 0.35; ctx.beginPath(); ctx.moveTo(x, r.y); ctx.lineTo(x + rx * r.t * 10, r.y + 10 + r.t * 70 * Math.min(1.6, s.speed + 0.4)); ctx.stroke(); }
      ctx.restore();
      // traffic cars (far first)
      for (const t of [...s.traffic].sort((a, b) => a.z - b.z)) {
        const p = road(Math.min(1, Math.max(0, t.z)));
        const ti = imgs[t.img];
        if (!ti || !ti.naturalWidth) continue;
        const sc = 0.2 + t.z * 1.0;
        const cw2 = 200 * sc;
        const x = W / 2 + (t.lane - 1) * p.half * 0.64;
        ctx.drawImage(ti, x - cw2 / 2, p.y + 44 * t.z - cw2 * (ti.naturalHeight / ti.naturalWidth), cw2, cw2 * (ti.naturalHeight / ti.naturalWidth));
      }
      // fuel station near the stop (and while parked)
      const stZ = s.phase === 'pullin' || s.phase === 'fueling' || s.phase === 'driveout' ? 0.85 : s.nextSt - s.dist < 260 ? 1 - (s.nextSt - s.dist) / 260 : -1;
      if (stZ >= 0) drawStation(stZ);
      // finish banner
      if (s.finishAt && s.finishAt - s.dist < 260) {
        const z = s.phase === 'finish' ? 0.9 : 1 - (s.finishAt - s.dist) / 260;
        const f = imgs['finish'];
        if (f && f.naturalWidth) { const p = road(Math.min(1, z)); const fw = 300 * (0.3 + z); ctx.drawImage(f, W / 2 - fw / 2, p.y - fw * 0.7, fw, fw * (f.naturalHeight / f.naturalWidth)); }
      }
      // the player's car stays fixed (only lane changes); the road scrolls under it
      const cw = 200 * (CARS.find((c) => c.id === car)?.scale ?? 1);
      const cx = W / 2 + (s.lane - 1) * (W * 0.3);
      const cy = H * 0.85 + Math.sin(now / 95) * 3;
      const ci = imgs[`car-${car}`];
      if (!inCar) {
        ctx.save(); ctx.translate(cx, cy);
        ctx.rotate(s.steer * 0.09 + (s.laneTap >= 0 ? (s.laneTap - s.lane) * 0.12 : 0) + Math.sin(now / 240) * 0.014);
        if (s.boost > 0) { const t = imgs['turbo']; if (t && t.naturalWidth) { ctx.globalAlpha = Math.min(1, s.boost * 1.5); ctx.save(); ctx.translate(0, 20); ctx.scale(1, -1); ctx.drawImage(t, -cw * 0.55, 0, cw * 1.1, cw * 1.1 * (0.85 + 0.15 * Math.sin(now / 40))); ctx.restore(); ctx.globalAlpha = 1; } }
        if (ci && ci.naturalWidth) ctx.drawImage(ci, -cw / 2, -cw * (ci.naturalHeight / ci.naturalWidth), cw, cw * (ci.naturalHeight / ci.naturalWidth));
        ctx.restore();
      }
      if (s.crashT > 0) { const c = imgs['crash']; if (c && c.naturalWidth) { ctx.globalAlpha = Math.min(1, s.crashT * 1.5); const sc = (260 + (1 - s.crashT) * 60) * 1.3; ctx.drawImage(c, cx - sc / 2, cy - cw * 0.9 - sc * 0.3, sc, sc); ctx.globalAlpha = 1; } }
      // cockpit overlay
      if (inCar) {
        ctx.save();
        ctx.fillStyle = '#20242c';
        ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H * 0.78); ctx.quadraticCurveTo(W / 2, H * 0.7, W, H * 0.78); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#10131a'; ctx.lineWidth = 10; ctx.stroke();
        // windshield pillars
        ctx.fillStyle = '#20242c';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(70, 0); ctx.lineTo(36, H * 0.72); ctx.lineTo(0, H * 0.78); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 70, 0); ctx.lineTo(W - 36, H * 0.72); ctx.lineTo(W, H * 0.78); ctx.closePath(); ctx.fill();
        // steering wheel
        const wx = W / 2, wy = H * 1.0, wr = 150;
        ctx.translate(wx, wy); ctx.rotate(s.steer * 0.5 + (s.laneTap >= 0 ? (s.laneTap - s.lane) * 0.4 : 0));
        ctx.strokeStyle = '#3a4150'; ctx.lineWidth = 26; ctx.beginPath(); ctx.arc(0, 0, wr, Math.PI, 0); ctx.stroke();
        ctx.strokeStyle = '#4c5568'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-wr, 0); ctx.moveTo(0, 0); ctx.lineTo(wr, 0); ctx.stroke();
        ctx.fillStyle = '#4c5568'; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // toast message
      if (s.msgT > 0) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = Math.min(1, s.msgT * 2); let mf = 58; ctx.font = `900 ${mf}px system-ui, sans-serif`; while (mf > 24 && ctx.measureText(hudRef.current.msg).width > W * 0.9) { mf -= 4; ctx.font = `900 ${mf}px system-ui, sans-serif`; } outlined(hudRef.current.msg, W / 2, H * 0.5, hudRef.current.ok ? '#ffe45c' : '#ff8d8d', '#3b2410', 10); ctx.globalAlpha = 1; }
      ctx.restore();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { sfx.engineOff(); cancelAnimationFrame(raf); window.removeEventListener('keydown', key); window.removeEventListener('keyup', keyUp); cv.removeEventListener('pointerdown', down); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const hudRef = useRef(hud); hudRef.current = hud;

  const holdBtn = (set: (v: boolean) => void) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); sfx.unlock(); set(true); },
    onPointerUp: () => set(false), onPointerLeave: () => set(false), onPointerCancel: () => set(false),
  });
  const s = g.current;
  const ctlStyle: React.CSSProperties = { border: 0, borderRadius: 999, width: 54, height: 54, fontSize: 21, fontWeight: 900, color: '#fff', touchAction: 'none', userSelect: 'none', boxShadow: '0 3px 8px rgba(0,0,0,0.35)' };

  return (
    <div className="card-surface p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 whitespace-nowrap text-sm font-semibold text-primary">
        <span>🏎️ {hud.kmh} {tr('km/h')}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          ⛽
          <span style={{ width: 70, height: 12, borderRadius: 999, background: '#e5e0d8', overflow: 'hidden', display: 'inline-block' }}>
            <span style={{ display: 'block', height: '100%', width: `${hud.fuel}%`, background: hud.fuel > 40 ? '#37b24d' : hud.fuel > 18 ? '#f59f00' : '#e63b30', transition: 'width 0.3s' }} />
          </span>
        </span>
        <span>{s.finishAt ? `🏁 ${hud.st} m` : `⛽ ${hud.st} m`}</span>
        <span>⭐ {hud.score}/{questions.length}</span>
        <span style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={() => setView(view === 'out' ? 'in' : 'out')} aria-label={tr('Camera')} style={{ border: 0, background: 'transparent', fontSize: 20, lineHeight: 1 }}>🎥</button>
          <button type="button" onClick={() => { sfx.unlock(); sfx.horn(car); }} aria-label="Horn" style={{ border: 0, background: 'transparent', fontSize: 20, lineHeight: 1 }}>📣</button>
          <button type="button" onClick={() => { sfx.unlock(); sfx.setMuted(!muted); setMuted(!muted); setMutedTick((t) => t + 1); }} aria-label={muted ? 'Sound off' : 'Sound on'} style={{ border: 0, background: 'transparent', fontSize: 20, lineHeight: 1 }}>{muted ? '🔇' : '🔊'}</button>
        </span>
        <button type="button" onClick={() => { if (window.confirm(tr('Exit the game?'))) onExit(); }} aria-label={tr('Exit game')} style={{ borderRadius: 8, fontSize: 14, fontWeight: 800, lineHeight: 1, padding: '8px 12px', whiteSpace: 'nowrap', background: 'rgba(255,255,255,0.85)', color: '#7a1f1f', border: '2px solid #7a1f1f' }}>{tr('Exit game')}</button>
        {!fs.isFs && <button type="button" onClick={fs.enter} aria-label={tr('Full screen')} style={{ border: 0, background: 'transparent', fontSize: 18, lineHeight: 1 }}>⛶</button>}
      </div>
      <div style={{ position: 'relative' }}>
        <canvas ref={ref} className="mx-auto block w-full max-w-md touch-none select-none rounded-xl" style={fs.isFs ? { aspectRatio: '3 / 4', width: 'min(100%, calc((100dvh - 120px) * 0.75))', maxWidth: 'none' } : { aspectRatio: '3 / 4' }} />
        {/* steering */}
        <div style={{ position: 'absolute', left: 8, bottom: 12, display: 'flex', gap: 10 }}>
          <button type="button" {...holdBtn((v) => { s.steer = v ? -1 : s.steer === -1 ? 0 : s.steer; })} aria-label={tr('Steer left')} style={{ ...ctlStyle, background: 'rgba(40,60,90,0.75)' }}>◀</button>
          <button type="button" {...holdBtn((v) => { s.steer = v ? 1 : s.steer === 1 ? 0 : s.steer; })} aria-label={tr('Steer right')} style={{ ...ctlStyle, background: 'rgba(40,60,90,0.75)' }}>▶</button>
        </div>
        {/* pedals */}
        <div style={{ position: 'absolute', right: 8, bottom: 12, display: 'flex', gap: 10, alignItems: 'flex-end' }}>
          <button type="button" {...holdBtn((v) => { s.brake = v; })} aria-label={tr('BRAKE')} style={{ ...ctlStyle, width: 50, height: 50, fontSize: 12, background: 'rgba(200,40,40,0.85)' }}>{tr('BRAKE')}</button>
          <button type="button" {...holdBtn((v) => { s.gas = v; })} aria-label={tr('GAS')} style={{ ...ctlStyle, width: 62, height: 62, fontSize: 14, background: 'rgba(46,160,67,0.9)' }}>{tr('GAS')}</button>
        </div>
        {/* refuel quiz */}
        {quizQ && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(20,14,6,0.55)', borderRadius: 12 }}>
            <div style={{ width: '88%', maxWidth: 380, background: '#fffaf2', borderRadius: 18, border: '3px solid #e0a458', padding: '16px 14px', textAlign: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.4)' }}>
              <div style={{ fontSize: 30 }}>⛽</div>
              <div style={{ fontWeight: 900, fontSize: 18, color: '#7a4a12' }}>{tr('Refuel stop')}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#8a6a3a', marginTop: 2 }}>{tr('Answer to fill the tank!')}</div>
              <div style={{ margin: '10px 0', height: 12, borderRadius: 999, background: '#eee4d2', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.round(g.current.fuel)}%`, background: '#37b24d', transition: 'width 0.4s' }} />
              </div>
              <p style={{ fontWeight: 800, fontSize: 16, color: '#3b2410', margin: '6px 0 12px' }}>{quizQ.clue}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {quizQ.opts.map((o, i) => {
                  const picked = quizFb === i;
                  const showOk = quizFb >= 0 && o.ok;
                  const bg = picked ? (o.ok ? '#b6ffb0' : '#ffb0b0') : showOk ? '#b6ffb0' : '#fff';
                  return (
                    <button key={i} type="button" disabled={quizFb >= 0} onClick={() => answer(i)}
                      style={{ border: '2px solid #d8c9a8', borderRadius: 12, padding: '10px 12px', fontWeight: 800, fontSize: 15, color: '#3b2410', background: bg }}>
                      {o.label}
                    </button>
                  );
                })}
              </div>
              {quizFb >= 0 && !quizQ.opts[quizFb].ok && (
                <p style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: '#a03030' }}>{tr('Correct answer:')} {quizQ.opts.find((o) => o.ok)?.label}</p>
              )}
            </div>
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">{tr('Tap a lane, or hold the steering, GAS and BRAKE')}</p>
    </div>
  );
}
