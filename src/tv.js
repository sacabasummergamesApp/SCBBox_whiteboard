// Pizarra (TV)
import { D, N, NB, root, st, shown, isHead, norm, weekText } from './state.js';
import { h, chips } from './dom.js';
import { LOGO } from './logo.js';
import { mkClock, paint } from './timer.js';
import { soundBtn } from './sound.js';

// Filtro fijo por URL (?ses=hal, ?ses=cross, ?ses=todos): para una TV por zona o un QR por clase.
const KEYS = NB.map(x => norm(x));
function urlSes() {
  const v = new URLSearchParams(location.search).get('ses');
  if (v == null) return null;
  const k = norm(v).slice(0, 3);
  if (k === 'tod' || k === 'all') return 'all';
  const i = KEYS.indexOf(k);
  return i >= 0 ? i : null;
}
const FIXED = urlSes();
// Filtro personal en el móvil: solo afecta a este dispositivo. null = lo mismo que la TV.
let mine = null;
try { const v = localStorage.getItem('myses'); mine = v === 'all' ? 'all' : v != null && v !== '' ? int(v) : null; } catch (e) {}
function int(v) { const n = parseInt(v, 10); return n >= 0 && n < N.length ? n : null; }
function setMine(v) {
  mine = v;
  try { v == null ? localStorage.removeItem('myses') : localStorage.setItem('myses', String(v)); } catch (e) {}
  renderTv();
}
const narrow = () => matchMedia('(max-width: 700px)').matches;

export function fit() {
  if (narrow()) { document.querySelectorAll('.body').forEach(b => { b.style.fontSize = ''; }); return; }
  const n = document.querySelectorAll('.cell').length;
  document.querySelectorAll('.body').forEach(b => {
    const k = { s: .8, m: 1, l: 1.25 }[st.S.font] || 1;
    let s = k * Math.min(innerHeight * (n > 3 ? .04 : n > 1 ? .055 : .065), innerWidth * (n > 2 ? .022 : n > 1 ? .03 : .05));
    b.style.fontSize = s + 'px';
    while (b.scrollHeight > b.clientHeight && s > 12) { s -= 1; b.style.fontSize = s + 'px'; }
  });
}

export function renderTv() {
  const S = st.S;
  root.textContent = '';
  const i = Math.min(shown(), D.length - 1);
  const ses = FIXED != null ? FIXED : mine != null ? mine : S.ses;
  const sess = (ses === 'all' ? N.map((_, k) => k) : [ses]).filter(k => ses !== 'all' || (S.days[i][k] || '').trim());
  const m = h('main', 'tv'), top = h('div', 'top'), lg = h('div', 'logo');
  if (st.logoSrc) {
    const im = h('img');
    im.src = st.logoSrc; im.alt = 'Logo';
    lg.append(im);
  } else lg.innerHTML = LOGO;
  top.append(lg, h('span', null, weekText(S.week)));
  const row = h('div', 'row');
  row.append(h('h1', 'day', D[i]), mkClock());
  const g = h('div', 'grid'), n = sess.length;
  g.style.gridTemplateColumns = ['1fr', '1fr', '1fr 1fr', '1fr 1fr 1fr', '1fr 1fr', 'repeat(6,1fr)'][n] || '1fr';
  g.style.gridTemplateRows = n > 3 ? '1fr 1fr' : '1fr';
  if (!n) {
    const c = h('div', 'cell');
    c.append(h('div', 'body empty', st.loaded ? 'Sin entreno cargado para hoy' : 'Conectando…'));
    g.append(c);
  }
  sess.forEach((k, idx) => {
    const c = h('div', 'cell');
    if (n === 5) c.style.gridColumn = idx < 3 ? 'span 2' : 'span 3';
    c.append(h('h2', null, N[k]));
    const b = h('div', 'body'), t = S.days[i][k].trim();
    if (!t) b.append(h('div', 'ln empty', '—'));
    else t.split('\n').forEach(l => b.append(h('div', isHead(l) ? 'hd' : 'ln', l || '\u00a0')));
    c.append(b);
    g.append(c);
  });
  const gb = h('button', 'gear', '⚙');
  gb.setAttribute('aria-label', 'Abrir panel de control');
  gb.onclick = () => { location.hash = '#panel'; };
  m.append(top, row);
  if (FIXED == null) {
    const has = N.map((_, k) => !!(S.days[i][k] || '').trim());
    const items = [['Como la TV', 'tv'], ['Todos', 'all'], ...NB.map((a, k) => [a, k]).filter(([, k]) => has[k] || mine === k)];
    const f = chips(items, v => (v === 'tv' ? mine == null : mine === v), v => setMine(v === 'tv' ? null : v));
    f.classList.add('myf');
    f.setAttribute('aria-label', 'Filtrar entreno en este dispositivo');
    m.append(f);
  }
  m.append(g);
  root.append(m, gb, soundBtn('on-tv'));
  fit();
  paint();
}
