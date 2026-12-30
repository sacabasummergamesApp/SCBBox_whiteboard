import { D, N, st, hooks, isPanel, cfgKey } from './state.js';

export async function call(method, body) {
  const r = await fetch('/api/state' + (method === 'GET' ? '?fresh=1' : ''), {
    method,
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
  let d = {};
  try { d = await r.json(); } catch (e) {}
  if (!r.ok) throw Object.assign(new Error(d.error || 'Error'), { status: r.status });
  return d;
}

export function take(d, content, skipTimer) {
  st.offset = d.now - Date.now();
  if (!skipTimer) {
    const prev = st.T;
    st.T = { cap: 0, p: 10, ...d.timer };
    // un servidor sin actualizar no devuelve los bloques: conserva los locales
    if (!Array.isArray(st.T.segs) || !st.T.segs.length) st.T.segs = Array.isArray(prev.segs) && prev.segs.length ? prev.segs : [[180, 120, 1], [300, 180, 1]];
  }
  if (Array.isArray(d.presets)) st.presets = d.presets;
  if (typeof d.logoV === 'number' && d.logoV !== st.logoV) loadLogo(d.logoV);
  if (content) {
    st.S = {
      box: d.box, week: d.week, sel: d.sel, ses: d.ses,
      days: D.map((_, i) => N.map((_, k) => (d.days[i] && d.days[i][k]) || '')),
      open: Array.isArray(d.open) && d.open.length === 7 ? d.open : D.map(() => 1),
      font: d.font || 'm', beep: d.beep || 'full', flip: d.flip || 0,
    };
    st.rev = d.rev;
  }
}

// Descarga el logo solo cuando cambia su versión (la respuesta se cachea por versión).
async function loadLogo(v) {
  st.logoV = v;
  let src = '';
  if (v) {
    try {
      const r = await fetch('/api/state?logo=1&v=' + v);
      const l = await r.json();
      if (l && l.data && (l.type === 'image/svg+xml' || l.type === 'image/png')) src = 'data:' + l.type + ';base64,' + l.data;
    } catch (e) { st.logoV = -1; return; } // reintenta en el siguiente refresco
  }
  if (src !== st.logoSrc && st.logoV === v) {
    st.logoSrc = src;
    const a = document.activeElement;
    if (!(isPanel() && a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) hooks.render();
  }
}

export async function poll() {
  try {
    const s0 = st.seq;
    const d = await call('GET');
    // si el usuario envió algo mientras tanto, esta lectura del reloj ya es antigua
    const stale = st.pend > 0 || st.seq !== s0;
    st.online = true;
    if (d.rev !== st.rev && !(isPanel() && st.dirty)) {
      take(d, true, stale);
      st.loaded = true;
      hooks.render();
    } else {
      const k0 = cfgKey(st.T);
      take(d, false, stale);
      // otro móvil cambió el temporizador: repinta el panel si no se está escribiendo
      const a = document.activeElement;
      if (isPanel() && k0 !== cfgKey(st.T) && !(a && /^(INPUT|TEXTAREA)$/.test(a.tagName))) hooks.render();
    }
  } catch (e) {
    st.online = false;
  }
  setTimeout(poll, st.T.running ? 2000 : 5000);
}

export async function admin(body) {
  try {
    return await call('POST', { clave: st.clave, ...body });
  } catch (e) {
    if (e.status === 401) {
      st.clave = '';
      try { localStorage.removeItem('clave'); } catch (x) {}
      hooks.login('La clave ya no es válida.');
    }
    throw e;
  }
}
