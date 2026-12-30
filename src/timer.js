// Temporizador (tiempo del servidor, igual en todos los dispositivos)
import { st, say } from './state.js';
import { h } from './dom.js';
import { admin, take } from './api.js';
import { tick } from './sound.js';

const now = () => Date.now() + st.offset;
const elapsed = () => (st.T.running ? st.T.base + now() - st.T.t0 : st.T.base);
const mmss = s => String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0') + ':' + String(Math.max(0, s) % 60).padStart(2, '0');

function timerView() {
  const T = st.T, e = elapsed();
  if (!T.running && e === 0) return null;
  const P = (T.p == null ? 10 : T.p) * 1000;
  if (e < P) return { t: String(Math.ceil((P - e) / 1000)), c: 'prep', s: 'Preparados', r: P - e };
  const x = e - P, A = Math.max(1, T.a) * 1000;
  if (T.mode === 'up') {
    const cap = (T.cap || 0) * 1000;
    return cap && x >= cap ? { t: mmss(T.cap), c: 'end', s: 'Fin' } : { t: mmss(Math.floor(x / 1000)), c: 'work', s: 'Cronómetro', r: cap ? cap - x : null };
  }
  if (T.mode === 'seg') {
    const sg = T.segs || [];
    let at = 0;
    for (let i = 0; i < sg.length; i++) {
      const w = sg[i][0] * 1000, r = sg[i][1] * 1000, n = sg[i][2] || 1;
      for (let k = 0; k < n; k++) {
        const lb = 'Bloque ' + (i + 1) + '/' + sg.length + (n > 1 ? ' · Ronda ' + (k + 1) + '/' + n : '');
        if (x < at + w) return { t: mmss(Math.ceil((at + w - x) / 1000)), c: 'work', s: lb + ' · Trabajo', r: at + w - x };
        at += w;
        if (x < at + r) return { t: mmss(Math.ceil((at + r - x) / 1000)), c: 'rest', s: lb + ' · Descanso', r: at + r - x };
        at += r;
      }
    }
    return { t: '00:00', c: 'end', s: 'Fin' };
  }
  if (T.mode === 'down') {
    const r = A - x;
    return r <= 0 ? { t: '00:00', c: 'end', s: 'Fin' } : { t: mmss(Math.ceil(r / 1000)), c: 'work', s: 'Cuenta atrás', r };
  }
  const cy = A + T.b * 1000, k = Math.floor(x / cy), w = x % cy;
  if (k >= T.r) return { t: '00:00', c: 'end', s: 'Fin' };
  const lb = 'Ronda ' + (k + 1) + '/' + T.r;
  return w < A
    ? { t: mmss(Math.ceil((A - w) / 1000)), c: 'work', s: lb + ' · Trabajo', r: A - w }
    : { t: mmss(Math.ceil((cy - w) / 1000)), c: 'rest', s: lb + ' · Descanso', r: cy - w };
}

export function mkClock() {
  const c = h('div', 'clk');
  c.hidden = true;
  c.append(h('span', 't'), h('span', 's'));
  return c;
}

// Botón único Iniciar / Pausar / Reanudar según el estado del reloj.
export function ctl(v = timerView()) {
  if (st.T.running && !(v && v.c === 'end')) return { k: 'pause', l: 'Pausar' };
  if (!st.T.running && st.T.base > 0) return { k: 'go', l: '▶ Reanudar' };
  return { k: 'go', l: '▶ Iniciar' };
}

export function paint() {
  const v = timerView();
  tick(v, st.T.running, st.S.beep);
  const c0 = ctl(v);
  document.querySelectorAll('.tgl').forEach(b => {
    b.textContent = c0.l; b.dataset.k = c0.k;
    b.classList.toggle('go', c0.k === 'go');
  });
  document.querySelectorAll('.net').forEach(n => {
    n.textContent = st.online ? 'Conectado' : 'Sin conexión';
    n.classList.toggle('off', !st.online);
  });
  document.querySelectorAll('.clk').forEach(c => {
    c.hidden = !v;
    if (v) {
      c.className = 'clk ' + v.c;
      c.firstChild.textContent = v.t;
      c.lastChild.textContent = v.s;
    }
  });
}
setInterval(paint, 200);

let queue = Promise.resolve();
function sendTimer(body) {
  st.seq++; st.pend++;
  queue = queue.then(async () => {
    try {
      const d = await admin({ action: 'timer', ...body });
      st.pend--;
      if (!st.pend) { take(d, false); paint(); }
    } catch (e) {
      st.pend--;
      if (e.status !== 401) say('No se pudo enviar al servidor.');
    }
  });
  return queue;
}
// No se cambia la configuración con el reloj en marcha (o terminado sin reiniciar).
export function locked() {
  if (!st.T.running) return false;
  const v = timerView();
  if (v && v.c === 'end') return false; // terminado: se puede cambiar sin reiniciar
  say('Pausa o reinicia el reloj antes de cambiar la configuración.');
  return true;
}
export const act = k => sendTimer({ cmd: k });
export const cfg = () => sendTimer({ cmd: 'config', mode: st.T.mode, a: st.T.a, b: st.T.b, r: st.T.r, cap: st.T.cap || 0, p: st.T.p == null ? 10 : st.T.p, segs: st.T.segs });
