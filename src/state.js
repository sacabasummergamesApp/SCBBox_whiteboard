// Constantes y estado compartido. Los módulos mutan `st` en lugar de reasignar variables importadas.
export const D = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const AB = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const N = ['Cross', 'Endurance', 'Gimnástico', 'Haltero', 'Híbrido'];
export const NB = ['CRO', 'END', 'GIM', 'HAL', 'HÍB'];

export const root = document.getElementById('root');

export const blank = () => ({ box: '', week: '', sel: 'auto', ses: 'all', days: D.map(() => N.map(() => '')), open: D.map(() => 1), font: 'm', beep: 'full', flip: 0 });

export const st = {
  S: blank(),
  T: { mode: 'down', a: 720, b: 0, r: 8, cap: 0, p: 10, running: false, base: 0, t0: 0 },
  presets: [],
  logoV: 0,
  logoSrc: '',
  offset: 0,
  rev: -1,
  dirty: false,
  editDay: 0,
  editSes: 0,
  tab: 'wod',
  link: -1,
  online: true,
  loaded: false,
  clave: '',
  pend: 0, // envíos del temporizador en curso
  seq: 0,  // contador de envíos (descarta lecturas antiguas)
};
try { st.clave = localStorage.getItem('clave') || ''; st.tab = localStorage.getItem('tab') || 'wod'; } catch (e) {}

// Rompe dependencias circulares: main.js asigna estas funciones al arrancar.
export const hooks = { render: () => {}, login: () => {} };

export const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const isOpen = i => !st.S.open || !!st.S.open[i];
export const openDays = () => D.map((_, i) => i).filter(isOpen);
// hoy; si el box está cerrado ese día, el siguiente día con clase
// Fecha "de pizarra": a partir de la hora de cambio (flip) ya cuenta como el día siguiente.
export const boardNow = () => {
  const f = st.S.flip || 0;
  return new Date(Date.now() + (f ? (24 - f) * 3600000 : 0));
};
export const today = () => {
  const g = boardNow().getDay(), t = g === 0 ? 6 : g - 1;
  for (let k = 0; k < 7; k++) if (isOpen((t + k) % 7)) return (t + k) % 7;
  return t;
};
export const shown = () => (st.S.sel === 'auto' ? today() : st.S.sel);
export const isPanel = () => location.hash === '#panel';
export const isHead = l => /:\s*$/.test(l);
// Aviso flotante (toast), visible esté donde esté el scroll.
let toastEl = null, toastT = 0;
export const say = t => {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    document.body.append(toastEl);
  }
  toastEl.textContent = t;
  toastEl.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('show'), 4000);
};
export const cfgKey = T => JSON.stringify([T.mode, T.a, T.b, T.r, T.cap || 0, T.p, T.segs]);

// Semana: 'auto' = la semana actual, calculada en cada pantalla. Si no, texto fijo.
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monday = (off = 0) => {
  const d = boardNow(); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + off * 7);
  return d;
};
// del lunes al último día con clase de esa semana
export function weekLabel(mon) {
  let last = 6;
  while (last > 0 && !isOpen(last)) last--;
  const e = new Date(mon); e.setDate(mon.getDate() + last);
  return mon.getMonth() === e.getMonth()
    ? mon.getDate() + ' – ' + e.getDate() + ' ' + MES[e.getMonth()]
    : mon.getDate() + ' ' + MES[mon.getMonth()] + ' – ' + e.getDate() + ' ' + MES[e.getMonth()];
}
export const weekText = w => (w === 'auto' ? weekLabel(monday()) : w || '');
