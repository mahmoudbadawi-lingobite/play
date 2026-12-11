import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SPECIES_ANIM } from '../world/monsterSprites';

export type BattleSide = 'player' | 'opp';
export type AttackCue = { side: BattleSide; target: BattleSide; move: string; tick: number; started: number };
type Key = readonly [number, number, number, number, number, number, number?];
const roster=[
['flamora','Flamora','Flame tail sweep','swipe','flame','#ff652d'],['drakko','Drakko','Wobbly swoop','dive','puff','#aef4ff'],['leafy','Leafy','Leaf flick','cast','leaf','#82de36'],['furron','Furron','Fluffy shoulder bump','bump','fluff','#ffdeb5'],['phantix','Phantix','Wisp cast','drift','wisp','#c45aff'],['pingu','Pingu','Belly slide','skid','ice','#d2fdff'],['rockzor','Rockzor','Ground slam','slam','floor','#cda06a'],['zappy','Electro','X-ray zap','zap','bolt','#ffed64'],
['pixie','Pixie','Flutter dash','zip','sparkle','#ffa1f0'],['aero','Aero','Wing sweep','bank','gust','#def7ff'],['turtley','Turtle','Shell bump','tuck','shell','#9ec951'],['wooly','Wooly','Horn-first headbutt','horn','horn','#fff0b1'],['bugsy','Bugsy','Low scuttle','scuttle','skid','#e49b54'],['jellio','Jellio','Tentacle flick','whip','splash','#76dcff'],['spiksy','Spiksy','Spiked roll','curl','grit','#93e5c7'],['frosti','Frosti','Ice glide','glide','crystal','#a4dbff'],
['mysti','Mysti','Crystal pounce','pounce','claws','#d6b5ff'],['foxy','Foxy','Tail swipe','swipe','tail','#ffb361'],['slimo','Slimo','Squash and spring','spring','ripple','#69c7ff'],['dinozy','Dinozy','Shoulder check','stomp','scuff','#d1bb6f'],['skyro','Skyro','Talon dive','dive','talon','#ffe5ab'],['twinss','Twinss','Double feint','feint','double','#dd9bff'],['rokki','Rokki','Crystal burst','brace','spires','#92ddff'],['puffy','Puffy','Air shove','inflate','air','#fff2fc'],
['cacty','Cacty','Prickle fan','stretch','needles','#a3e449'],['shado','Shado','Blink swat','blink','shade','#ab8afd'],['rexi','Rexi','Roar','roar','roar','#ffd089'],['aquos','Aquos','Tail slap','whip','water','#79f2ff'],['flora','Flora','Petal fan','bloom','petals','#ff91c8'],['vampi','Vampi','Hanging swoop','hang','bat','#af88e8'],['froggy','Froggy','Croak hop','hop','croak','#bfd971'],['starry','Starry','Star spin','spin','star','#ffe76a'],
['unicorny','Unicorny','Horn charge','rear','glint','#e8dcff'],['lavaro','Lavaro','Molten punch','punch','embers','#ff7139'],['buzzy','Buzzy','Buzz bump','buzz','buzz','#d2f760'],['owly','Owly','Wing-assisted strike','wing','feather','#eed5ff'],['sharki','Sharki','Dart and snap','snap','chomp','#8eeaff'],['stormy','Stormy','Thunder roll','gather','thunder','#b4c7ff'],['crabby','Crabby','Side-step pinch','pinch','pinch','#ffd0ab'],['zeezy','Zeezy','Zigzag dash','zig','ticks','#85f0e6']];
// x and y offsets as fighter-width percentages; angle, x/y scale, optional opacity.
const move:Record<string,Key[]>={
slam:[[13,2,0,0,1.09,.88],[35,27,-39,0,.96,1.06],[55,44,0,0,1.13,.86],[64,42,0,0,.99,1.02],[74,40,0,0,1,1]],
pounce:[[22,-5,0,0,1.10,.82],[42,43,-24,7,.94,1.08],[53,58,0,0,1.10,.87],[68,54,0,0,1,1]],
zap:[[15,0,0,0,1,1],[29,27,-4,0,1,1],[45,27,-4,0,1,1],[58,0,0,0,1,1]],
punch:[[18,0,0,0,1,1],[33,-12,2,-6,.98,.96],[42,48,-4,4,1.02,1.02],[48,58,-8,3,1.02,1.02],[58,55,-8,1,1,1],[76,0,0,0,1,1]],
 swipe:[[16,-7,0,-14,1.04,.94],[57,40,0,15,1.11,.96]],dive:[[19,0,-46,-12,1,.95],[58,52,-10,24,1.05,.92]],cast:[[20,-8,0,-13,.94,1.07],[57,10,0,8,1.1,.89]],bump:[[20,-12,1,-8,1.05,.91],[58,52,0,11,1.06,.98]],drift:[[20,-6,-16,-7,1,1],[58,24,-17,12,1.08,.95]],skid:[[20,-5,0,-5,1,.93],[58,52,9,24,1.07,.82]],zip:[[15,-4,-19,-14,1,.93],[30,16,-33,8,.94,1],[58,59,-14,16,1.09,.9]],bank:[[20,-9,-16,-25,1,1],[58,49,-17,18,1.08,.93]],tuck:[[20,-5,0,-7,.94,.87],[39,6,0,3,.98,.96],[58,65,-8,15,1.02,.91]],horn:[[18,4,-6,-4,1,.98],[31,-4,0,-8,.96,1],[58,52,6,19,1.02,.94]],scuttle:[[15,-5,3,-2,1,.95],[31,15,1,3,1,.95],[58,58,5,8,1.07,.85]],whip:[[22,-7,-2,-12,.96,1.05],[58,31,-5,14,1.12,.93]],curl:[[19,-7,0,-7,.96,.88],[58,50,1,12,.92,.87]],glide:[[21,0,-10,-6,1,.97],[58,51,0,8,1.08,.88]],spring:[[23,-4,6,0,1.23,.69],[45,33,-23,11,.86,1.16],[58,50,1,8,1.1,.91]],stomp:[[15,-1,-8,-5,1,.98],[31,15,2,4,1.02,.93],[58,49,0,11,1.02,.94]],feint:[[17,11,-4,11,.99,1],[30,-6,0,-13,1,.96],[47,23,-2,9,1,1],[58,38,1,13,1.08,.93]],brace:[[22,0,3,-3,1.1,.83],[58,11,0,0,1.06,1.02]],inflate:[[23,-5,-4,-4,1.22,1.23],[58,15,-1,8,.98,.96]],stretch:[[20,0,-5,0,.91,1.19],[58,9,1,10,1.09,.95]],blink:[[18,-5,-5,0,.98,1,.07],[43,35,-5,0,1,1,.08],[58,54,-10,14,1.06,.96,1]],roar:[[20,-7,-1,-11,1,1.05],[58,18,0,9,1.14,.99]],bloom:[[24,-3,-1,3,1.18,1.13],[58,14,0,2,1.03,1]],hang:[[20,-2,-31,-15,1,1],[37,11,-48,-22,1,1],[58,52,-14,21,1,.94]],hop:[[20,-1,4,-5,1.1,.75],[41,25,-44,9,.94,1.13],[58,47,0,10,1.04,.9]],spin:[[19,9,-4,-48,.9,.9],[41,27,-12,-210,1,1],[58,52,0,-355,1.04,.98],[88,0,0,-360,1,1]],rear:[[21,-3,-3,-20,.96,1.01],[58,57,-3,14,1.07,.97]],buzz:[[17,2,-5,-10,1,.87],[29,-5,-8,-5,1,.97],[58,42,-13,15,1.08,1]],wing:[[21,-6,-12,-8,1.11,1.02],[58,42,-10,10,1.14,1]],snap:[[20,-7,-2,-4,.95,1],[58,61,-3,7,1.10,.92]],gather:[[22,-3,8,0,1.17,.87],[58,12,3,4,1.05,1.02]],pinch:[[17,8,-6,0,1,.99],[31,21,1,-9,1,.98],[58,50,0,7,1.08,.92]],zig:[[15,6,-10,-7,1,1],[28,17,3,9,1,.95],[42,37,-19,-11,.96,1],[58,62,-8,5,1.04,.97]]};

const battleMoves = Object.fromEntries(roster.map(([id, , , motion, effect, color]) => [id, { keys: move[motion], effect, color, motion }]));
const source = `${import.meta.env.BASE_URL}monster-quest/1-battle-art.mqpack`;
const loadedArt: Record<string,string> = {};
let artPromise: Promise<boolean> | undefined;
export const battleArt = (key:string) => loadedArt[key];
export function prepareBattleArt() {
  return artPromise ??= fetch(source).then(async res => {
    if(!res.ok) throw Error('Battle art could not load');
    const bytes = await res.arrayBuffer();
    const start = 4+new DataView(bytes).getUint32(0);
    const index = JSON.parse(new TextDecoder().decode(bytes.slice(4,start))) as Record<string,[number,number]>;
    if(Object.keys(index).length!==91 || !index['pose-crabby-0'] || !index['shock-zappy']) throw Error('Incomplete battle art');
    for(const [name,[a,b]] of Object.entries(index)) {
      if(a<0 || b<=a || start+b>bytes.byteLength) throw Error('Invalid battle art');
      loadedArt[name] = URL.createObjectURL(new Blob([bytes.slice(start+a,start+b)],{type:'image/webp'}));
    }
    return true;
  }).catch(() => { artPromise=undefined; return false; });
}
export function battleMoveFor(id: string, sprite?: string | null) {
  const slug = sprite?.split(/[?#]/)[0].split('/').pop()?.replace(/\.\w+$/, '') ?? '';
  return [slug, id, SPECIES_ANIM[id]].find((key) => key && Object.prototype.hasOwnProperty.call(battleMoves, key)) ?? '';
}
export const cueDuration = (key: string) => key === 'zappy' ? 2160 : 1190;
export const cueImpact = (key: string) => key === 'zappy' ? .26 : .58;
export const ease = (t: number, a: number, b: number) => { const u = Math.max(0, Math.min(1, (t-a)/(b-a))); return u*u*(3-2*u); };
function sample(t: number, keys: readonly Key[]) {
  const i = keys.findIndex(([p]) => p >= t);
  const x = keys[Math.max(0, i < 0 ? keys.length - 1 : i - 1)];
  const y = keys[i < 0 ? keys.length - 1 : i]; const f = x === y ? 0 : ease(t, x[0], y[0]);
  return Array.from({length:6}, (_, j) => (x[j+1] ?? 1) + ((y[j+1] ?? 1) - (x[j+1] ?? 1))*f);
}
export function attackFrame(key: string, t: number, side: BattleSide) {
  const cfg = battleMoves[key]; if (!cfg) return undefined;
  let active = t >= .32 && t <= .77;
  if(key==='rockzor') active=t>=.25&&t<=.54;
  if(key==='zappy') active=t>=.21&&t<=.57;
  if(key==='mysti') active=t>=.38&&t<=.64;
  if(key==='lavaro') active=t>=.40&&t<=.58;
  const keys: Key[] = [[0,0,0,0,1,1], ...cfg.keys.map(([p,x,y,r,sx,sy,o]): Key=>[p/100,x,y,r,sx,sy,o]), [1,0,0,cfg.motion==='spin'?-360:0,1,1]];
  let [x,y,r,sx,sy,opacity] = sample(t,keys);
  if(key==='puffy') [x,y,r,sx,sy] = sample(t,[[0,0,0,0,1,1],[.20,-3,0,-2,1.09,1.10],[.33,-4,-1,-2,1.12,1.13],[.42,2,0,0,1.02,1.02],[.56,10,0,2,1.03,.99],[.73,5,0,0,1,1],[1,0,0,0,1,1]]);
  if(key==='spiksy') {
    const scalar=(seq:[number,number][])=>sample(t,seq.map(([p,v]):Key=>[p,v,0,0,1,1]))[0];
    x=scalar([[0,0],[.19,-7],[.32,-4],[.57,86],[.77,34],[1,0]]);r=active?scalar([[.32,0],[.57,304],[.77,360]]):0;sx=1;sy=active?1:scalar([[0,1],[.23,.88],[.32,1]]);y=0;
  }
  if(key==='pingu'&&active) {x=sample(t,[[0,0,0,0,1,1],[.32,9,0,0,1,1],[.58,63,0,0,1,1],[.77,48,0,0,1,1],[1,0,0,0,1,1]])[0];y=0;r=1;sx=1.03;sy=.94;}
  const dir=side==='player'?1:-1;
  return {transform:`translate(${dir*x}%,${y}%) rotate(${dir*r}deg) scale(${sx},${sy})`, opacity, shadow:x*dir*1.19,
    origin:key==='spiksy'&&active?'50% 58.4%':key==='starry'?'50% 53%':'50% 95%',
    pose:active?(key==='crabby'?`pose-crabby-${t>=.575&&t<.714?1:0}`:`pose-${key}`):null};
}
export function impactFor(key: string) { return battleMoves[key]; }


export function useAttackProgress(cue: AttackCue | null) {
  const [state,set] = useState({ tick:-1, progress:0 });
  useEffect(() => {
    if (!cue) return;
    let id = 0;
    const draw = (now:number) => {
      const progress = Math.max(0, Math.min(1, (now-cue.started)/cueDuration(cue.move)));
      set({tick:cue.tick, progress});
      if(progress<1) id=requestAnimationFrame(draw);
    };
    id=requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [cue]);
  return cue?.tick===state.tick ? state.progress : 0;
}

export function battleFighterFrame(cue: AttackCue | null, side: BattleSide, t:number) {
  const isActor = cue?.side === side;
  const isTarget = cue?.target === side;
  const direction = cue?.side === 'opp' ? -1 : 1;
  const attack = isActor && cue ? attackFrame(cue.move,t,side):undefined;
  const shock = cue?.move==='zappy' && isTarget ? ease(t,.23,.283)*(1-ease(t,.53,.632)):0;
  const reaction = isTarget && cue?.move!=='zappy' ? ease(t,.58,.66)*(1-ease(t,.66,1)):0;
  const motion:CSSProperties|undefined = attack?{transform:attack.transform,transformOrigin:attack.origin,opacity:attack.opacity,transition:'none'}:reaction?{transform:`translate(${reaction*direction*15}%,${-6*reaction}%) rotate(${7*reaction*direction}deg)`,transition:'none'}:undefined;
  return {attack,shock,motion};
}

const painted:Record<string,number[]>={flame:[.42,.78,114,198,86,222,192,111,24],wisp:[.39,.83,102,182,54,245,194,79,-4],ice:[.37,.85,87,238,94,172,236,122,-4],water:[.50,.835,177,212,76,243,190,101,12],spires:[.56,.87,231,241,47,247,242,69,0],petals:[.42,.82,111,176,51,232,202,89,17],shade:[.22,.60,92,206,59,131,204,83,10],thunder:[.49,.90,191,144,91,251,141,117,3]};
const simplePaths:Record<string,string>={leaf:'M-7 4Q-9-8 9-6Q7 5-7 4Z',crystal:'M-9 5Q-3 4-7-1Q4-9 10 0Q6 7-9 5Z',feather:'M-9 5Q-6-10 11-8Q9 2-9 5Z',bat:'M-11-4Q-3-4 0 1Q4-4 11-4Q7 1 7 6Q4 1 0 5Q-4 1-7 6Q-7 1-11-4Z',chomp:'M-8-5 9-3 2 3-3 1ZM-8 5 9 3 2-2-3 0Z',pinch:'M-8-6Q-1-11 9-2M-8 6Q-1 11 9 2',talon:'M-9 8 2-9M-2 8 8-9',shell:'M-9 1Q-2-5 7 0M-5 6Q3 2 10 5',grit:'M-4 2-1-3 3-2 4 3Z',ticks:'M-10 2 2-4M-6 7 6 1',needles:'M-8 1 8-1 3 2Z',splash:'M-2-7Q8 1 4 6Q-4 9-4 2Z',glint:'M-11 0 11 0M0-8 0 8',star:'M0-9 2-2 9 0 2 2 0 9-2 2-9 0-2-2Z'};
const arcs = new Set(['tail','gust','air','water','roar','ripple','croak','buzz','double']);
const floor = new Set(['ice','skid','shell','grit','scuff','spires','ripple','croak']);

export const BATTLE_ART_STYLE='/* Reviewed species poses and hit overlays are separate from the facing and motion wrappers. */\n.mq-battle-mouth { position:absolute; top:50.2%; width:0; height:0; }\n.mq-battle-idle-art, .mq-battle-idle-art > span, .mq-battle-idle-art .mon,\n.mq-fighter-body > .mq-battle-pose, .mq-fighter-body > .mq-battle-shock { position:absolute; inset:0; display:block; width:100% !important; height:100% !important; object-fit:contain; }\n.mq-fighter-body > .mq-battle-shock { filter:drop-shadow(0 0 2px #fff3c5); }\n.mq-battle-attack-art { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }\n@media (prefers-reduced-motion: reduce) { .mq-battle-idle-art .mon, .mq-fighter-lift { animation:none; } }\n';

export function BattleAttackArt({ cue, progress:t }: {cue:AttackCue | null;progress:number}) {
  const ref=useRef<SVGSVGElement>(null);
  const [anchors, setAnchors]=useState({mouthX:114,mouthY:191,targetX:248,targetY:188});
  useLayoutEffect(()=>{
    if(!cue || !ref.current || !['puffy','zappy','crabby'].includes(cue.move)) return;
    const svg=ref.current, stage=svg.parentElement, r=svg.getBoundingClientRect();
    const target=stage?.querySelector(`.mq-fighter-${cue.target} .mq-fighter-body`)?.getBoundingClientRect();
    const mouth=stage?.querySelector(`.mq-fighter-${cue.side} .mq-battle-mouth`)?.getBoundingClientRect();
    if(!target || !r.width || !r.height) return;
    const x=(v:number)=>{const n=(v-r.left)*354/r.width;return cue.side==='opp'?354-n:n;};
    const y=(v:number)=>(v-r.top)*344/r.height;
    const next={mouthX:mouth?x(mouth.x):114,mouthY:mouth?y(mouth.y):191,targetX:x(target.x+target.width*.5),targetY:y(target.y+target.height*.58)};
    setAnchors(a=>Math.abs(a.mouthX-next.mouthX)+Math.abs(a.mouthY-next.mouthY)+Math.abs(a.targetX-next.targetX)+Math.abs(a.targetY-next.targetY)<.08?a:next);
  },[cue,t]);
  if(!cue) return null;
  const cfg=impactFor(cue.move);
  if(!cfg) return null;
  const {effect:type,color}=cfg;
  const {mouthX,mouthY,targetX,targetY}=anchors;
  let image:ReactNode=null;
  if(cue.move==='zappy') {
    const bolt=ease(t,.23,.26)*(1-ease(t,.34,.49));
    const mark=.94*ease(t,.412,.47)*(1-ease(t,.72,1));
    image=<>{bolt>0&&<path transform={`translate(${targetX-257} ${targetY-164})`} d="M262 104 234 154H252L243 185 279 149H261L272 104Z" fill="#ffe55a" stroke="white" strokeWidth="3" strokeLinejoin="round" opacity={bolt}/>}<image href={battleArt('fx-scorch')} x={targetX-38} y={targetY+30} width="76" height="34" opacity={mark}/></>;
  } else if(cue.move==='rockzor'&&t>=.55&&t<.98) {
    const a=.9*ease(t,.55,.59)*(1-ease(t,.79,.98)), k=(t-.55)/.43;
    image=<><image href={battleArt('fx-crack')} x="110" y="210" width="160" height="91" opacity={a}/><ellipse cx="190" cy="249" rx={14+k*98} ry={4+k*16} fill="none" stroke="#a36d48" strokeWidth="3" opacity={a*(1-k)}/></>;
  } else if(cue.move==='puffy'&&t>=.38&&t<.83) {
    const q=Math.min(1,(t-.38)/.28), fade=1-Math.max(0,(t-.63)/.20), size=2.8+q*9, px=mouthX+(targetX-mouthX)*q, py=mouthY+(targetY-mouthY)*q-q*4, x0=Math.max(mouthX,px-54), p0=mouthY+(targetY-mouthY)*Math.max(0,q-.5);
    image=<g opacity={fade}><g fill="none" strokeLinecap="round"><path d={`M${x0} ${p0}Q${(x0+px)/2} ${py-size*.63} ${px} ${py}`} stroke="#7cb6cc" strokeWidth={2.3+q*.6}/><path d={`M${x0} ${p0}Q${(x0+px)/2} ${py-size*.78} ${px} ${py}`} stroke="#fffdf2" strokeWidth={1.7+q*.6}/><path d={`M${x0} ${p0+1}Q${(x0+px)/2} ${py+size*.7} ${px-3} ${py+size*.34}`} stroke="#e7fbff" strokeWidth="1.3"/></g><g transform={`translate(${px} ${py})`} fill="#eeffff" stroke="#9cd2dd" strokeWidth=".9"><ellipse rx={size} ry={size*.65}/><circle cx={-size*.37} cy={-size*.26} r={size*.57}/><circle cx={size*.48} cy={-size*.23} r={size*.57}/><ellipse cx={-size*.15} cy={size*.33} rx={size*.74} ry={size*.43} fill="#f8ffff" stroke="none"/></g></g>;
  } else if(cue.move==='mysti'&&t>=.53&&t<.89) {
    image=<g transform={`translate(${214+(t-.53)/.36*25} 164)`} opacity={ease(t,.53,.59)*(1-ease(t,.74,.89))}><path fill="#eadbff" stroke="#aa83ff" strokeWidth=".6" d="M1 31 37 1 28 18 7 39ZM13 42 51 8 39 29 22 46ZM29 46 63 19 53 36 37 47Z"/></g>;
  } else if(cue.move==='lavaro'&&t>=.47&&t<.69) {
    const e=(t-.47)/.22;
    image=[-57,-36,-14,8,28,55].map((deg,i)=>{const r=deg*Math.PI/180,L=7+e*(29+i*2),x=212+Math.cos(r)*L,y=190+Math.sin(r)*L+(i%2)*e*8;return <path key={i} d={`M${x-6*Math.cos(r)} ${y-6*Math.sin(r)}L${x+4*Math.cos(r)} ${y+4*Math.sin(r)}`} stroke={i%2?'#fff1a3':'#ff6d34'} strokeWidth={2.7-e*1.5} strokeLinecap="round" opacity={1-e}/>});
  } else if(painted[type]) {
    const [start,end,x0,y0,w0,x1,y1,w1,r]=painted[type];
    if(t>start&&t<end){const q=(t-start)/(end-start),p=Math.min(q*1.42,1),op=Math.min(1,q*9,(1-q)*4.7)*(type==='shade'?.52:1),w=w0+(w1-w0)*p,x=x0+(x1-x0)*p,y=y0+(y1-y0)*p,h=w*(type==='spires'?.95:type==='ice'?.36:type==='shade'?1:.80); image=<image href={battleArt(`fx-${type}`)} x={x-w/2} y={type==='spires'?y-h:y-h*.56} width={w} height={h} opacity={op} transform={`rotate(${r*(p-.35)} ${x} ${y})`}/>;}
  } else if(t>=.58&&t<=.88) {
    const q=(t-.58)/.30,v=1-q,g=floor.has(type),x=type==='pinch'?targetX-18+19*q:229+19*q,y=type==='pinch'?targetY: type==='shell'?220:g?233:188;
    image=arcs.has(type)?Array.from({length:type==='double'?2:3},(_,i)=>{const r=9+24*q+7*i;return <ellipse key={i} cx={x+i*4} cy={y-i*4} rx={r} ry={r*(g?.31:.61)} fill="none" stroke={color} strokeWidth={2.5-i*.35} opacity={v*(1-i*.21)} transform={`rotate(${g?0:type==='tail'?-22:12} ${x} ${y})`}/>;}):Array.from({length:type==='glint'?1:5},(_,i)=>{const ty=y+(i-2)*(4+q*3)-(g?q*8:0),tx=x+(g?-1:1)*((i%3)*5+q*i*5),d=simplePaths[type==='sparkle'?'star':type];const stroke=['pinch','talon','shell','ticks','glint'].includes(type);return <g key={i} transform={`translate(${tx} ${ty}) scale(${1.12+q*.42}) rotate(${i*19-28})`} opacity={v}>{d?<path d={d} fill={stroke?'none':color} stroke={stroke?color:undefined} strokeLinecap="round" strokeWidth="2.2"/>:<circle r={type==='fluff'?5:3+i%3} fill={color}/>}</g>});
  }
  return <svg ref={ref} className="mq-battle-attack-art" viewBox="0 0 354 344" preserveAspectRatio="none" aria-hidden="true"><g transform={cue.side==='opp'?'translate(354 0) scale(-1 1)':undefined}>{image}</g></svg>;
}