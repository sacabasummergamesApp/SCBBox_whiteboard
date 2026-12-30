// Pitidos del temporizador (Web Audio, sin archivos). 3-2-1 cortos y uno largo al cambiar de fase.
// Los navegadores no dejan sonar hasta que el usuario toca la página: se desbloquea con el primer toque o tecla.
let ctx = null, firstAt = 0;
let muted = false;
try { muted = localStorage.getItem('mute') === '1'; } catch (e) {}
const subs = new Set();
const notify = () => subs.forEach(f => f());

function unlock() {
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.onstatechange = notify; }
    if (ctx.state === 'suspended') { firstAt = Date.now(); ctx.resume().then(notify, () => {}); }
    notify();
  } catch (e) {}
}
['pointerdown', 'keydown', 'touchend'].forEach(ev => addEventListener(ev, unlock, { capture: true }));
// Intenta arrancar sin toque: algunos navegadores lo permiten (kiosko, TV, sitio ya usado).
try {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  ctx.onstatechange = notify;
  if (ctx.state !== 'running') ctx.resume().then(notify, () => {});
} catch (e) { ctx = null; }

export const soundReady = () => !!ctx && ctx.state === 'running';
export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  try { localStorage.setItem('mute', v ? '1' : '0'); } catch (e) {}
  notify();
}
export const onSound = f => { subs.add(f); return () => subs.delete(f); };

function beep(long) {
  if (muted || !soundReady()) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  const d = long ? 0.6 : 0.15;
  o.type = 'square';
  o.frequency.value = long ? 1320 : 880;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
  g.gain.setValueAtTime(0.4, t + d - 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + d + 0.02);
}

// Se llama en cada repintado (~200 ms). Recuerda la fase y el segundo para no repetir.
let prev = null, last = '';
export function tick(v, running, style) {
  const id = v ? v.c + '|' + v.s : '';
  const sec = v && v.r != null ? Math.ceil(v.r / 1000) : null;
  const t = Date.now();
  // Solo con el reloj en marcha y repintados seguidos (evita pitar al cargar o al volver de segundo plano).
  const live = running && prev && t - prev.t < 1500;
  if (live && id !== prev.id && prev.sec != null && prev.sec <= 1) beep(true);
  else if (live && style !== 'end' && sec != null && sec >= 1 && sec <= 3 && last !== id + sec) beep(false);
  if (sec != null && sec <= 3) last = id + sec;
  prev = { id, sec, t };
}

// Botón de sonido: "Activar sonido" hasta el primer toque; después alterna silencio.
const ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none"/></svg>';
const OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="m16 9 6 6M22 9l-6 6" fill="none"/></svg>';
export function soundBtn(cls) {
  const b = document.createElement('button');
  b.className = 'snd ' + (cls || '');
  const upd = () => {
    if (!b.isConnected && b.dataset.init) { off(); return; }
    b.dataset.init = '1';
    const ready = soundReady(), on = ready && !muted;
    b.innerHTML = (on ? ON : OFF) + '<span>' + (!ready ? 'Activar sonido' : muted ? 'Sonido apagado' : 'Sonido activado') + '</span>';
    b.classList.toggle('pending', !ready);
    b.setAttribute('aria-pressed', String(on));
  };
  const off = onSound(upd);
  // el primer toque ya desbloquea (listener global): ese toque activa, no silencia
  b.onclick = () => { if (Date.now() - firstAt < 1500 || !soundReady()) { unlock(); setMuted(false); } else setMuted(!muted); };
  upd();
  return b;
}
