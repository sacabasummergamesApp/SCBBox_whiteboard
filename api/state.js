// Estado compartido de la pizarra (contenido + temporizador) guardado en Upstash Redis.
// GET  -> público (la TV y los móviles leen).  POST -> solo con la clave del propietario.
const crypto = require('crypto');
const RURL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const RTOK = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const KEY = 'pizarra:board';
const TKEY = 'pizarra:timer';
const PKEY = 'pizarra:presets';
const LKEY = 'pizarra:logo', LVKEY = 'pizarra:logov'; // logo aparte: la TV solo lo descarga cuando cambia la versión
const MAX_LOGO = 200 * 1024;
const MAX_FAILS = 5, WINDOW_S = 60, MAX_SEGS = 20, MAX_PRESETS = 20;
const PREPS = [0, 5, 10, 15];

async function redis(cmd) {
  const r = await fetch(RURL, { method: 'POST', headers: { Authorization: 'Bearer ' + RTOK, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const emptyTimer = () => ({ mode: 'down', a: 720, b: 0, r: 8, cap: 0, p: 10, segs: [[180, 120, 1], [300, 180, 1]], running: false, base: 0, t0: 0 });
const empty = () => ({ box: '', week: '', sel: 'auto', ses: 'all', days: Array.from({ length: 7 }, () => ['', '', '', '', '']), open: [1, 1, 1, 1, 1, 1, 1], font: 'm', beep: 'full', flip: 0, rev: 0 });
const parse = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
// Contenido y temporizador viven en claves distintas: publicar no pisa el reloj ni al revés.
async function loadBoard() {
  const raw = parse(await redis(['GET', KEY]));
  const d = { ...empty(), ...(raw || {}) };
  delete d.timer;
  d.days = Array.from({ length: 7 }, (_, i) => Array.from({ length: 5 }, (_, k) => str(d.days && d.days[i] && d.days[i][k], 4000)));
  if (d.sel !== 'auto') d.sel = int(d.sel, 0, 6, 'auto');
  if (d.ses !== 'all') d.ses = int(d.ses, 0, 4, 'all');
  opts(d, d);
  return { d, legacyTimer: raw && raw.timer };
}
async function loadTimer(legacy) {
  const t = parse(await redis(['GET', TKEY]));
  return { ...emptyTimer(), ...(t || legacy || {}) };
}
async function loadPresets() {
  const p = parse(await redis(['GET', PKEY]));
  return Array.isArray(p) ? p : [];
}
async function loadAll() {
  const { d, legacyTimer } = await loadBoard();
  d.timer = await loadTimer(legacyTimer);
  d.presets = await loadPresets();
  d.logoV = Number(await redis(['GET', LVKEY])) || 0;
  return d;
}
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const claveOk = (p) => process.env.CLAVE_PROPIETARIO && crypto.timingSafeEqual(sha(p), sha(process.env.CLAVE_PROPIETARIO));
const ipOf = (req) => String(req.headers['x-real-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim().slice(0, 64);
async function blocked(ip) { return Number(await redis(['GET', 'pizarra:rl:' + ip])) >= MAX_FAILS; }
async function fail(ip) { const k = 'pizarra:rl:' + ip; if ((await redis(['INCR', k])) === 1) await redis(['EXPIRE', k, WINDOW_S]); }
const str = (s, n) => String(s == null ? '' : s).slice(0, n);
const int = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

function save(d, x) {
  d.box = str(x.box, 60); d.week = str(x.week, 60);
  d.sel = x.sel === 'auto' ? 'auto' : int(x.sel, 0, 6, 'auto');
  d.ses = x.ses === 'all' ? 'all' : int(x.ses, 0, 4, 'all');
  d.days = Array.from({ length: 7 }, (_, i) => Array.from({ length: 5 }, (_, k) => str(x.days && x.days[i] && x.days[i][k], 4000)));
  opts(d, x);
  d.rev = (d.rev || 0) + 1;
}
// Ajustes de la pizarra: días con clase, tamaño de letra y tipo de pitido.
function opts(d, x) {
  const o = Array.isArray(x.open) && x.open.length === 7 ? x.open.map(v => (v ? 1 : 0)) : [1, 1, 1, 1, 1, 1, 1];
  d.open = o.some(Boolean) ? o : [1, 1, 1, 1, 1, 1, 1];
  d.font = ['s', 'm', 'l'].includes(x.font) ? x.font : 'm';
  d.beep = ['full', 'end'].includes(x.beep) ? x.beep : 'full';
  d.flip = int(x.flip, 0, 23, 0); // hora a la que la pizarra pasa al día siguiente (0 = medianoche)
}
const cleanSegs = (v) => (Array.isArray(v) ? v.slice(0, MAX_SEGS).map(x => [int(x && x[0], 0, 36000, 0), int(x && x[1], 0, 36000, 0), int(x && x[2], 1, 99, 1)]) : []);
// Logo: solo SVG o PNG, máx. 200 KB. Se muestra con <img>, así que un SVG nunca ejecuta scripts.
function cleanLogo(x) {
  const type = x && x.type, data = String((x && x.data) || '');
  if (!['image/svg+xml', 'image/png'].includes(type) || !/^[A-Za-z0-9+/=]+$/.test(data)) return null;
  const buf = Buffer.from(data, 'base64');
  if (!buf.length || buf.length > MAX_LOGO) return null;
  if (type === 'image/png' && buf.readUInt32BE(0) !== 0x89504e47) return null;
  if (type === 'image/svg+xml' && !/<svg[\s>]/i.test(buf.toString('utf8', 0, Math.min(buf.length, 4096)))) return null;
  return { type, data: buf.toString('base64') };
}
function cleanPresets(list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_PRESETS).map(p => ({
    name: str(p && p.name, 30).trim() || 'Sin nombre',
    mode: ['down', 'up', 'int', 'seg'].includes(p && p.mode) ? p.mode : 'down',
    a: int(p && p.a, 0, 36000, 720), b: int(p && p.b, 0, 36000, 0), r: int(p && p.r, 1, 999, 8),
    cap: int(p && p.cap, 0, 36000, 0), segs: cleanSegs(p && p.segs),
  }));
}
const prepMs = (t) => (PREPS.includes(t.p) ? t.p : 10) * 1000;
// Duración total (ms, con los segundos de preparados). Infinity = cronómetro sin tope.
function total(t) {
  const m = t.mode === 'up' ? (t.cap ? t.cap : Infinity)
    : t.mode === 'int' ? (Math.max(1, t.a) + t.b) * t.r
    : t.mode === 'seg' ? (t.segs || []).reduce((a, x) => a + (x[0] + x[1]) * (x[2] || 1), 0)
    : Math.max(1, t.a);
  return prepMs(t) + m * 1000;
}
function timer(d, b) {
  const t = d.timer, now = Date.now();
  // Reloj terminado: se trata como reiniciado (cambiar de modo o volver a iniciar sin pulsar Reiniciar).
  if (t.running && t.base + now - t.t0 >= total(t) && (b.cmd === 'config' || b.cmd === 'go')) { t.running = false; t.base = 0; }
  if (b.cmd === 'config' && !t.running) {
    t.mode = ['down', 'up', 'int', 'seg'].includes(b.mode) ? b.mode : 'down';
    t.a = int(b.a, 0, 36000, 720); t.b = int(b.b, 0, 36000, 0); t.r = int(b.r, 1, 999, 8);
    t.cap = int(b.cap, 0, 36000, 0);
    t.p = PREPS.includes(Number(b.p)) ? Number(b.p) : 10;
    t.base = 0; // un reloj nuevo empieza en 0
    if (Array.isArray(b.segs)) {
      const sg = cleanSegs(b.segs);
      t.segs = sg.length ? sg : emptyTimer().segs;
    }
  } else if (b.cmd === 'go' && !t.running) { t.running = true; t.t0 = now; }
  else if (b.cmd === 'pause' && t.running) { t.base += now - t.t0; t.running = false; }
  else if (b.cmd === 'reset') { t.running = false; t.base = 0; }
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (!RURL || !RTOK) return res.status(500).json({ error: 'Falta conectar la base de datos (Upstash Redis).' });
  try {
    if (req.method === 'GET' && /[?&]logo=1/.test(req.url || '')) {
      const l = parse(await redis(['GET', LKEY]));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); // la URL lleva la versión
      return res.status(200).json(l || { type: null, data: null });
    }
    if (req.method === 'GET') return res.status(200).json({ ...(await loadAll()), now: Date.now() });
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
    if (!process.env.CLAVE_PROPIETARIO) return res.status(500).json({ error: 'Falta la variable CLAVE_PROPIETARIO.' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const ip = ipOf(req);
    if (await blocked(ip)) { res.setHeader('Retry-After', String(WINDOW_S)); return res.status(429).json({ error: 'Demasiados intentos' }); }
    if (!claveOk(b.clave)) { await fail(ip); return res.status(401).json({ error: 'Clave incorrecta' }); }
    if (b.action === 'save') {
      const { d, legacyTimer } = await loadBoard();
      save(d, b.data || {});
      await redis(['SET', KEY, JSON.stringify(d)]);
      d.timer = await loadTimer(legacyTimer);
      return res.status(200).json({ ...d, now: Date.now() });
    }
    if (b.action === 'timer') {
      const { d, legacyTimer } = await loadBoard();
      d.timer = await loadTimer(legacyTimer);
      timer(d, b);
      await redis(['SET', TKEY, JSON.stringify(d.timer)]);
      return res.status(200).json({ ...d, now: Date.now() });
    }
    if (b.action === 'logo') {
      if (b.remove) await redis(['SET', LKEY, 'null']);
      else {
        const l = cleanLogo(b);
        if (!l) return res.status(400).json({ error: 'Logo no válido: usa SVG o PNG de 200 KB como máximo.' });
        await redis(['SET', LKEY, JSON.stringify(l)]);
      }
      await redis(['INCR', LVKEY]);
      return res.status(200).json({ ...(await loadAll()), now: Date.now() });
    }
    if (b.action === 'presets') {
      await redis(['SET', PKEY, JSON.stringify(cleanPresets(b.list))]);
      return res.status(200).json({ ...(await loadAll()), now: Date.now() });
    }
    if (b.action === 'verify') return res.status(200).json({ ...(await loadAll()), now: Date.now() });
    return res.status(400).json({ error: 'Acción no válida' });
  } catch (e) {
    console.error('api/state error:', e && e.message);
    return res.status(500).json({ error: 'Error del servidor' });
  }
};
