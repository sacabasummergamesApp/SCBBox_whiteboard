// Panel de control (móvil) y login
import { D, AB, N, NB, root, st, hooks, norm, shown, say, openDays, isOpen, monday, weekLabel } from './state.js';
import qrcode from 'qrcode-generator';
import { LOGO } from './logo.js';
import { h, chips } from './dom.js';
import { call, admin, take } from './api.js';
import { mkClock, paint, act, cfg, locked } from './timer.js';
import { soundBtn } from './sound.js';

function parseWeek(txt) {
  const out = D.map(() => N.map(() => ''));
  let d = -1, s = 0, found = false;
  const rd = /^\s*(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b\s*[:\-–]?\s*(.*)$/i;
  const rs = /^\s*(cross|endurance|gimn[^\s:\-–]*|halter[^\s:\-–]*|h[ií]brid[^\s:\-–]*)\s*(?:[:\-–]\s*(.*))?$/i;
  txt.split(/\r?\n/).forEach(l => {
    let m = l.match(rd);
    if (m) {
      found = true;
      d = D.findIndex(x => norm(x) === norm(m[1]));
      s = 0;
      if (d >= 0 && m[2]) out[d][s] += m[2] + '\n';
      return;
    }
    if (d < 0) return;
    m = l.match(rs);
    if (m) {
      const w = norm(m[1]);
      s = w === 'cross' ? 0 : w === 'endurance' ? 1 : w.startsWith('gim') ? 2 : w.startsWith('halt') ? 3 : 4;
      if (m[2]) out[d][s] += m[2] + '\n';
      return;
    }
    out[d][s] += l + '\n';
  });
  return found ? out.map(a => a.map(x => x.trim())) : null;
}

let uid = 0;
// Campo numérico con etiqueta asociada. hide = etiqueta solo para lectores de pantalla.
function num(label, val, fn, hide) {
  const w = h('label', 'fld');
  const t = h('span', hide ? 'sr' : null, label);
  const i = h('input');
  i.type = 'number'; i.inputMode = 'numeric'; i.min = '0'; i.value = Math.round(val);
  i.id = 'f' + ++uid;
  i.onchange = () => {
    if (locked()) { i.value = Math.round(val); return; }
    fn(Math.max(0, parseInt(i.value) || 0)); cfg();
  };
  w.append(t, i);
  return w;
}

function segRows() {
  const T = st.T;
  if (!Array.isArray(T.segs) || !T.segs.length) T.segs = [[180, 120, 1]];
  const box = h('div', 'segs');
  const hd = h('div', 'seg head');
  ['#', 'Trabajo (min)', 'Descanso (min)', 'Rondas', ''].forEach(x => hd.append(h('span', null, x)));
  hd.setAttribute('aria-hidden', 'true');
  box.append(hd);
  T.segs.forEach((sg, i) => {
    const row = h('div', 'seg'), n = 'bloque ' + (i + 1);
    row.append(h('span', 'n', String(i + 1)),
      num('Trabajo (min), ' + n, sg[0] / 60, v => { st.T.segs[i][0] = v * 60; }, true),
      num('Descanso (min), ' + n, sg[1] / 60, v => { st.T.segs[i][1] = v * 60; }, true),
      num('Rondas, ' + n, sg[2] || 1, v => { st.T.segs[i][2] = Math.max(1, v); }, true));
    const d = h('button', 'del', '✕');
    d.type = 'button';
    d.setAttribute('aria-label', 'Borrar ' + n);
    d.disabled = T.segs.length < 2;
    d.onclick = () => { if (locked()) return; st.T.segs.splice(i, 1); cfg(); renderPanel(); };
    row.append(d);
    box.append(row);
  });
  const add = h('button', 'btn', '+ Añadir bloque');
  add.disabled = T.segs.length >= 20;
  add.onclick = () => { if (locked()) return; const g = st.T.segs || (st.T.segs = [[180, 120, 1]]), l = g[g.length - 1]; g.push([l[0], l[1], l[2] || 1]); cfg(); renderPanel(); };
  const tot = T.segs.reduce((a, x) => a + (x[0] + x[1]) * (x[2] || 1), 0);
  box.append(add, h('p', 'msg', 'Total: ' + Math.round(tot / 60) + ' min (más 10 s de preparados)'));
  return box;
}

const goToBoard = () => { location.hash = ''; };

export function loginView(err) {
  root.textContent = '';
  const p = h('div', 'panel');
  p.append(h('h2', null, 'Panel del box'), h('p', 'msg', 'Introduce la clave del propietario.'));
  const i = h('input');
  i.type = 'password'; i.placeholder = 'Clave'; i.autocomplete = 'current-password'; i.style.marginTop = '.8rem';
  const b = h('button', 'btn pub', 'Entrar'), m = h('p', 'msg', err || '');
  m.setAttribute('role', 'alert');
  b.disabled = true;
  i.setAttribute('aria-label', 'Clave');
  i.oninput = () => { b.disabled = !i.value; m.textContent = ''; };
  const go = async () => {
    if (!i.value || b.dataset.busy) return;
    b.dataset.busy = '1'; b.disabled = true; b.textContent = 'Entrando…';
    try {
      const d = await call('POST', { clave: i.value, action: 'verify' });
      st.clave = i.value;
      try { localStorage.setItem('clave', st.clave); } catch (e) {}
      take(d, false);
      hooks.render();
    } catch (e) {
      m.textContent = e.status === 401 ? 'Clave incorrecta.' : e.status === 429 ? 'Demasiados intentos. Espera un minuto.' : 'No se pudo conectar. Inténtalo de nuevo.';
      delete b.dataset.busy; b.textContent = 'Entrar'; b.disabled = !i.value;
      i.focus(); i.select();
    }
  };
  b.onclick = go;
  i.onkeydown = e => { if (e.key === 'Enter') go(); };
  const v = h('button', 'link', 'Ver la pizarra');
  v.onclick = goToBoard;
  p.append(i, b, m, v);
  root.append(p);
  i.focus();
}

let pubBtn = null, pubNote = null;
function markDirty() { st.dirty = true; updBar(); }
function updBar() {
  if (pubBtn) pubBtn.disabled = !st.dirty;
  if (pubNote) pubNote.textContent = st.dirty ? 'Cambios sin publicar' : 'Todo publicado';
  if (pubNote) pubNote.classList.toggle('warn', st.dirty);
  document.querySelectorAll('.tab[data-dirty]').forEach(t => t.classList.toggle('dot', st.dirty));
}
addEventListener('beforeunload', e => { if (st.dirty && st.clave) { e.preventDefault(); e.returnValue = ''; } });

async function save() {
  if (!st.dirty) return;
  say('Publicando…');
  if (pubBtn) pubBtn.disabled = true;
  try {
    const S = st.S;
    const d = await admin({ action: 'save', data: { box: S.box, week: S.week, sel: S.sel, ses: S.ses, days: S.days, open: S.open, font: S.font, beep: S.beep, flip: S.flip || 0 } });
    take(d, true);
    st.dirty = false;
    say('Publicado ✓ La TV se actualiza en unos segundos.');
  } catch (e) {
    if (e.status !== 401) say('No se pudo publicar. Inténtalo de nuevo.');
  }
  updBar();
}

const TABS = [['wod', 'Entreno'], ['timer', 'Temporizador'], ['cfg', 'Ajustes']];
const setTab = t => { st.tab = t; try { localStorage.setItem('tab', t); } catch (e) {} renderPanel(); scrollTo(0, 0); };
const hasDay = i => st.S.days[i].some(x => x.trim());

function wodTab(p) {
  const od = openDays();
  if (!isOpen(st.editDay)) st.editDay = od[0];
  p.append(h('h3', null, 'Mostrar en la TV'));
  p.append(chips([['Auto (hoy)', 'auto'], ...od.map(i => [AB[i], i, hasDay(i)])], v => st.S.sel === v, v => { st.S.sel = v; markDirty(); renderPanel(); }));
  p.append(chips([['Todos', 'all'], ...NB.map((a, i) => [a, i])], v => st.S.ses === v, v => { st.S.ses = v; markDirty(); renderPanel(); }));
  p.append(h('p', 'msg', 'Ahora: ' + D[Math.min(shown(), D.length - 1)] + (st.S.sel === 'auto' ? ' (auto)' : '') + ' · ' + (st.S.ses === 'all' ? 'todos los entrenos' : N[st.S.ses])));
  p.append(h('h3', null, 'Editar entreno'));
  p.append(h('p', 'sub', 'Día de la semana'));
  const dc = chips(od.map(i => [AB[i], i, hasDay(i)]), v => st.editDay === v, v => { st.editDay = v; renderPanel(); });
  dc.classList.add('row7');
  dc.style.gridTemplateColumns = 'repeat(' + od.length + ',1fr)';
  [...dc.children].forEach((b, k) => { b.setAttribute('aria-label', D[od[k]]); b.title = D[od[k]]; });
  p.append(dc);
  p.append(h('p', 'sub', 'Tipo de entreno'));
  p.append(chips(N.map((a, i) => [a, i, !!st.S.days[st.editDay][i].trim()]), v => st.editSes === v, v => { st.editSes = v; renderPanel(); }));
  const ta = h('textarea');
  ta.value = st.S.days[st.editDay][st.editSes];
  ta.placeholder = N[st.editSes] + ' · ' + D[st.editDay] + '…';
  ta.setAttribute('aria-label', 'Entreno ' + N[st.editSes] + ', ' + D[st.editDay]);
  ta.oninput = () => {
    st.S.days[st.editDay][st.editSes] = ta.value; markDirty();
    // punto de contenido en los chips seleccionados, sin repintar (no se pierde el foco)
    document.querySelectorAll('.tabbody .chips').forEach((c, ci) => {
      const pos = od.indexOf(st.editDay);
      const ix = ci === 0 ? 1 + pos : ci === 2 ? pos : ci === 3 ? st.editSes : -1;
      const el = c.children[ix];
      if (el) el.classList.toggle('has', ci === 3 ? !!ta.value.trim() : hasDay(st.editDay));
    });
  };
  p.append(ta, h('p', 'msg hint', 'El punto en un día o entreno indica que ya tiene contenido.'));
  const dt = h('details');
  dt.append(h('summary', null, 'Pegar semana completa'));
  const wa = h('textarea');
  wa.placeholder = 'Lunes\nCross\n…\nHaltero\n…\n\nMartes\n…'; wa.style.marginTop = '.6rem';
  wa.setAttribute('aria-label', 'Semana completa');
  const lb = h('button', 'btn', 'Cargar semana');
  lb.onclick = () => {
    const r = parseWeek(wa.value);
    if (!r) { say('No encuentro días: empieza cada día con «Lunes», «Martes», etc.'); return; }
    if (st.S.days.some(d => d.some(x => x.trim())) && !confirm('Esto sustituye todos los entrenos de la semana. ¿Continuar?')) return;
    st.S.days = r; markDirty(); renderPanel();
    say('Semana cargada. Revisa y pulsa «Publicar en la TV».');
  };
  dt.append(wa, lb);
  p.append(dt);
}

function loadPreset(x) {
  if (locked()) return;
  Object.assign(st.T, { mode: x.mode, a: x.a, b: x.b, r: x.r, cap: x.cap || 0, segs: x.segs && x.segs.length ? x.segs.map(s => s.slice()) : st.T.segs });
  cfg(); renderPanel();
  say('Cargado «' + x.name + '».');
}
async function sendLogo(body, msg) {
  say('Subiendo…');
  try {
    const d = await admin({ action: 'logo', ...body });
    take(d, false);
    say(msg);
  } catch (e) {
    if (e.status !== 401) say(e.status === 400 ? e.message : 'No se pudo guardar el logo. ¿Está actualizado el servidor?');
  }
}
function uploadLogo(f) {
  const type = f.type || (/\.svg$/i.test(f.name) ? 'image/svg+xml' : /\.png$/i.test(f.name) ? 'image/png' : '');
  if (type !== 'image/svg+xml' && type !== 'image/png') { say('Usa un archivo SVG o PNG.'); return; }
  if (f.size > 200 * 1024) { say('El logo pesa ' + Math.round(f.size / 1024) + ' KB. Máximo 200 KB.'); return; }
  const r = new FileReader();
  r.onload = () => sendLogo({ type, data: String(r.result).split(',')[1] || '' }, 'Logo actualizado. La TV lo muestra en unos segundos.');
  r.onerror = () => say('No se pudo leer el archivo.');
  r.readAsDataURL(f);
}
async function savePresets(list, msg) {
  try {
    const d = await admin({ action: 'presets', list });
    take(d, false);
    say(msg);
  } catch (e) {
    if (e.status !== 401) say('No se pudo guardar. ¿Está actualizado el servidor?');
  }
  renderPanel();
}
function savePreset() {
  if (st.presets.length >= 20) { say('Máximo 20 temporizadores rápidos. Borra alguno en Ajustes.'); return; }
  const name = (prompt('Nombre del temporizador rápido (ej. EMOM 10, Tabata):') || '').trim().slice(0, 30);
  if (!name) return;
  const T = st.T;
  const x = { name, mode: T.mode, a: T.a, b: T.b, r: T.r, cap: T.cap || 0, segs: T.mode === 'seg' ? T.segs : [] };
  const list = st.presets.filter(p => p.name !== name).concat([x]);
  savePresets(list, 'Guardado «' + name + '».');
}

function timerTab(p) {
  if (st.presets.length) {
    p.append(h('h3', null, 'Rápidos'));
    const pc = chips(st.presets.map((x, i) => [x.name, i]), () => false, i => loadPreset(st.presets[i]));
    p.append(pc);
  }
  p.append(h('h3', null, 'Tipo'));
  p.append(chips([['Cuenta atrás', 'down'], ['Cronómetro', 'up'], ['Intervalos', 'int'], ['Personalizado', 'seg']], v => st.T.mode === v, v => { if (locked()) return; st.T.mode = v; cfg(); renderPanel(); }));
  p.append(h('h3', null, 'Configuración'));
  const f = h('div', 'fields');
  if (st.T.mode === 'down') f.append(num('Duración (min)', Math.round(st.T.a / 60), v => { st.T.a = v * 60; }));
  if (st.T.mode === 'up') f.append(num('Tope (min, 0 = sin tope)', (st.T.cap || 0) / 60, v => { st.T.cap = v * 60; }));
  if (st.T.mode === 'int') f.append(num('Trabajo (min)', st.T.a / 60, v => { st.T.a = v * 60; }), num('Descanso (min)', st.T.b / 60, v => { st.T.b = v * 60; }), num('Rondas', st.T.r, v => { st.T.r = v; }));
  if (f.children.length) p.append(f);
  if (st.T.mode === 'seg') p.append(segRows());
  const sp = h('button', 'btn', 'Guardar como temporizador rápido');
  sp.onclick = savePreset;
  p.append(sp, soundBtn('on-pn'));
  p.append(h('p', 'msg', 'Al iniciar hay ' + (st.T.p == null ? 10 : st.T.p) + ' s de «preparados» (cámbialo en Ajustes). La TV recibe los cambios en 2–5 s.'));
}

function cfgTab(p) {
  p.append(h('h3', null, 'Logo'));
  const pv = h('div', 'logopv');
  if (st.logoSrc) { const im = h('img'); im.src = st.logoSrc; im.alt = 'Logo actual'; pv.append(im); }
  else pv.innerHTML = LOGO;
  const fi = h('input');
  fi.type = 'file'; fi.accept = '.svg,.png,image/svg+xml,image/png'; fi.hidden = true;
  fi.onchange = () => { const f = fi.files && fi.files[0]; fi.value = ''; if (f) uploadLogo(f); };
  const lr2 = h('div', 'btn2');
  const up = h('button', 'btn', st.logoSrc ? 'Cambiar logo' : 'Subir logo');
  up.onclick = () => fi.click();
  const rm = h('button', 'btn', 'Quitar');
  rm.disabled = !st.logoSrc;
  rm.onclick = () => { if (confirm('¿Quitar el logo y volver al de SCB Box?')) sendLogo({ remove: true }, 'Logo quitado.'); };
  lr2.append(up, rm);
  p.append(pv, fi, lr2, h('p', 'msg hint', 'SVG o PNG de 200 KB como máximo. Usa un logo claro o con fondo transparente: la TV es oscura. Se aplica al momento.'));

  p.append(h('h3', null, 'Pizarra'));
  p.append(h('p', 'sub', 'Semana que se muestra en la TV'));
  const wk = h('select');
  wk.setAttribute('aria-label', 'Semana');
  const opt = (v, l) => { const o = h('option', null, l); o.value = v; wk.append(o); return o; };
  opt('auto', 'Automática (siempre la actual: ' + weekLabel(monday()) + ')');
  const known = new Set(['auto', '']);
  for (let k = -1; k <= 4; k++) {
    const l = weekLabel(monday(k));
    known.add(l);
    opt(l, l + (k === -1 ? ' (anterior)' : k === 0 ? ' (esta)' : k === 1 ? ' (próxima)' : ''));
  }
  if (!known.has(st.S.week)) opt(st.S.week, st.S.week + ' (guardada)');
  opt('', 'No mostrar semana');
  wk.value = st.S.week;
  wk.onchange = () => { st.S.week = wk.value; markDirty(); };
  p.append(wk);
  p.append(h('p', 'sub', 'Días con clase'));
  const oc = chips(AB.map((a, i) => [a, i]), i => isOpen(i), i => {
    const o = st.S.open.slice(); o[i] = o[i] ? 0 : 1;
    if (!o.some(Boolean)) { say('Tiene que quedar al menos un día con clase.'); return; }
    st.S.open = o;
    if (st.S.sel !== 'auto' && !o[st.S.sel]) st.S.sel = 'auto';
    markDirty(); renderPanel();
  });
  oc.classList.add('row7');
  [...oc.children].forEach((b, i) => { b.setAttribute('aria-label', D[i]); b.title = D[i]; });
  p.append(oc, h('p', 'msg hint', 'Los días sin clase no salen en el panel; en «Auto» la TV pasa al siguiente día con clase.'));
  p.append(h('p', 'sub', 'Pasar al día siguiente a las'));
  const fl = h('select');
  fl.setAttribute('aria-label', 'Hora de cambio al día siguiente');
  [0, ...Array.from({ length: 12 }, (_, k) => 12 + k)].forEach(hh => {
    const o = h('option', null, hh ? String(hh).padStart(2, '0') + ':00' : '00:00 (medianoche)');
    o.value = String(hh); fl.append(o);
  });
  fl.value = String(st.S.flip || 0);
  fl.onchange = () => { st.S.flip = parseInt(fl.value, 10) || 0; markDirty(); };
  p.append(fl, h('p', 'msg hint', 'Ej.: con 20:00, a partir de las 20:00 la pizarra ya muestra el entreno de mañana. Solo afecta a «Auto (hoy)».'));
  p.append(h('p', 'sub', 'Tamaño de letra en la TV'));
  p.append(chips([['Pequeña', 's'], ['Normal', 'm'], ['Grande', 'l']], v => st.S.font === v, v => { st.S.font = v; markDirty(); renderPanel(); }));
  p.append(h('p', 'sub', 'Pitidos'));
  p.append(chips([['3-2-1 y final', 'full'], ['Solo final', 'end']], v => st.S.beep === v, v => { st.S.beep = v; markDirty(); renderPanel(); }));
  p.append(h('p', 'msg hint', 'Estos ajustes de la pizarra se aplican al pulsar «Publicar en la TV».'));

  p.append(h('h3', null, 'Semana'));
  const clr = h('button', 'btn danger', 'Vaciar la semana');
  clr.onclick = () => {
    if (!st.S.days.some(d => d.some(x => x.trim()))) { say('La semana ya está vacía.'); return; }
    if (!confirm('¿Borrar todos los entrenos de la semana? Se aplica al publicar.')) return;
    st.S.days = D.map(() => N.map(() => ''));
    markDirty();
    say('Semana vacía. Pulsa «Publicar en la TV» para aplicarlo.');
  };
  p.append(clr);

  p.append(h('h3', null, 'Temporizador'));
  p.append(h('p', 'sub', 'Segundos de «preparados»'));
  p.append(chips([['0', 0], ['5', 5], ['10', 10], ['15', 15]], v => (st.T.p == null ? 10 : st.T.p) === v, v => { if (locked()) return; st.T.p = v; cfg(); renderPanel(); }));
  if (st.presets.length) {
    p.append(h('p', 'sub', 'Temporizadores rápidos'));
    const ul = h('div', 'plist');
    st.presets.forEach((x, i) => {
      const row = h('div', 'prow');
      row.append(h('span', null, x.name));
      const d = h('button', 'del', '✕');
      d.type = 'button';
      d.setAttribute('aria-label', 'Borrar ' + x.name);
      d.onclick = () => { if (confirm('¿Borrar «' + x.name + '»?')) savePresets(st.presets.filter((_, k) => k !== i), 'Borrado «' + x.name + '».'); };
      row.append(d);
      ul.append(row);
    });
    p.append(ul);
  }

  p.append(h('h3', null, 'Enlaces y QR'));
  p.append(h('p', 'msg hint', 'Para una TV por zona o un QR por clase. El filtro del enlace manda sobre «Mostrar en la TV» en esa pantalla.'));
  p.append(chips([['General', -1], ...NB.map((a, i) => [a, i])], v => st.link === v, v => { st.link = v; renderPanel(); }));
  const url = location.origin + '/' + (st.link >= 0 ? '?ses=' + norm(NB[st.link]) : '');
  const lr = h('div', 'linkrow');
  const ui = h('input');
  ui.readOnly = true; ui.value = url; ui.setAttribute('aria-label', 'Enlace');
  ui.onfocus = () => ui.select();
  const cp = h('button', 'btn', 'Copiar');
  cp.onclick = async () => {
    try { await navigator.clipboard.writeText(url); say('Enlace copiado.'); }
    catch (e) { ui.focus(); ui.select(); say('Copia el enlace seleccionado.'); }
  };
  lr.append(ui, cp);
  const q = qrcode(0, 'M');
  q.addData(url); q.make();
  const qr = h('div', 'qr');
  qr.innerHTML = q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
  qr.firstChild.setAttribute('role', 'img');
  qr.firstChild.setAttribute('aria-label', 'Código QR de ' + url);
  p.append(lr, qr, h('p', 'msg hint', 'Haz una captura o imprímelo para colocarlo en la zona.'));

  p.append(h('h3', null, 'Sonido de este dispositivo'), soundBtn('on-pn'));
  p.append(h('h3', null, 'Sesión'));
  const so = h('button', 'btn danger', 'Salir del panel');
  so.onclick = () => {
    if (!confirm('¿Salir? Tendrás que volver a escribir la clave.')) return;
    st.clave = '';
    try { localStorage.removeItem('clave'); } catch (e) {}
    hooks.render();
  };
  p.append(so, h('p', 'msg hint', 'Olvida la clave en este dispositivo. Tendrás que volver a escribirla.'));
}

export function renderPanel() {
  root.textContent = '';
  if (!TABS.some(t => t[0] === st.tab)) st.tab = 'wod';
  const p = h('div', 'panel ' + st.tab);
  const top = h('div', 'ptop');
  top.append(h('h2', null, 'Pizarra del box'), h('span', 'net'));
  p.append(top);
  const nav = h('div', 'tabs');
  nav.setAttribute('role', 'tablist');
  TABS.forEach(([k, l]) => {
    const b = h('button', 'tab' + (st.tab === k ? ' on' : ''), l);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(st.tab === k));
    if (k !== 'timer') b.dataset.dirty = '1';
    b.onclick = () => setTab(k);
    nav.append(b);
  });
  p.append(nav);
  const body = h('div', 'tabbody');
  body.setAttribute('role', 'tabpanel');
  ({ wod: wodTab, timer: timerTab, cfg: cfgTab })[st.tab](body);
  p.append(body);

  const bar = h('div', 'bar');
  if (st.tab === 'timer') {
    bar.classList.add('tbar');
    bar.append(mkClock());
    const bt = h('div', 'btn2');
    const tg = h('button', 'btn tgl');
    tg.onclick = () => act(tg.dataset.k || 'go');
    const rs = h('button', 'btn', 'Reiniciar');
    rs.onclick = () => act('reset');
    const vb = h('button', 'btn view', 'Pizarra');
    vb.setAttribute('aria-label', 'Ver pizarra');
    vb.onclick = goToBoard;
    bt.append(tg, rs, vb);
    bar.append(bt);
    pubBtn = pubNote = null;
  } else {
    pubNote = h('p', 'pubnote');
    pubBtn = h('button', 'btn pub', 'Publicar en la TV');
    pubBtn.onclick = save;
    const vb = h('button', 'btn view', 'Ver pizarra');
    vb.onclick = goToBoard;
    const row = h('div', 'pubrow');
    row.append(pubBtn, vb);
    bar.append(pubNote, row);
  }
  root.append(p, bar);
  updBar();
  paint();
}
