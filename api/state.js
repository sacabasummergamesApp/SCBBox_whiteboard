// Estado compartido de la pizarra (contenido + temporizador) guardado en Upstash Redis.
// GET  -> público (la TV y los móviles leen).  POST -> solo con la clave del propietario.
const crypto = require('crypto');
const RURL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const RTOK = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const KEY = 'pizarra:board';

async function redis(cmd) {
  const r = await fetch(RURL, { method: 'POST', headers: { Authorization: 'Bearer ' + RTOK, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const empty = () => ({ box: '', week: '', sel: 'auto', ses: 'all', days: Array.from({ length: 6 }, () => ['', '', '', '', '']),
  timer: { mode: 'down', a: 720, b: 0, r: 8, running: false, base: 0, t0: 0 }, rev: 0 });
async function load() {
  const v = await redis(['GET', KEY]);
  if (!v) return empty();
  try {
    const d = { ...empty(), ...JSON.parse(v) };
    d.days = Array.from({ length: 6 }, (_, i) => Array.from({ length: 5 }, (_, k) => str(d.days && d.days[i] && d.days[i][k], 4000)));
    if (d.sel !== 'auto') d.sel = int(d.sel, 0, 5, 'auto');
    if (d.ses !== 'all') d.ses = int(d.ses, 0, 4, 'all');
    return d;
  } catch { return empty(); }
}
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const claveOk = (p) => process.env.CLAVE_PROPIETARIO && crypto.timingSafeEqual(sha(p), sha(process.env.CLAVE_PROPIETARIO));
const str = (s, n) => String(s == null ? '' : s).slice(0, n);
const int = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

function save(d, x) {
  d.box = str(x.box, 60); d.week = str(x.week, 60);
  d.sel = x.sel === 'auto' ? 'auto' : int(x.sel, 0, 5, 'auto');
  d.ses = x.ses === 'all' ? 'all' : int(x.ses, 0, 4, 'all');
  d.days = Array.from({ length: 6 }, (_, i) => Array.from({ length: 5 }, (_, k) => str(x.days && x.days[i] && x.days[i][k], 4000)));
  d.rev = (d.rev || 0) + 1;
}
function timer(d, b) {
  const t = d.timer, now = Date.now();
  if (b.cmd === 'config' && !t.running) {
    t.mode = ['down', 'up', 'int'].includes(b.mode) ? b.mode : 'down';
    t.a = int(b.a, 0, 36000, 720); t.b = int(b.b, 0, 36000, 0); t.r = int(b.r, 1, 999, 8);
  } else if (b.cmd === 'go' && !t.running) { t.running = true; t.t0 = now; }
  else if (b.cmd === 'pause' && t.running) { t.base += now - t.t0; t.running = false; }
  else if (b.cmd === 'reset') { t.running = false; t.base = 0; }
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (!RURL || !RTOK) return res.status(500).json({ error: 'Falta conectar la base de datos (Upstash Redis).' });
  try {
    if (req.method === 'GET') return res.status(200).json({ ...(await load()), now: Date.now() });
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
    if (!process.env.CLAVE_PROPIETARIO) return res.status(500).json({ error: 'Falta la variable CLAVE_PROPIETARIO.' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (!claveOk(b.clave)) return res.status(401).json({ error: 'Clave incorrecta' });
    const d = await load();
    if (b.action === 'save') save(d, b.data || {});
    else if (b.action === 'timer') timer(d, b);
    else if (b.action !== 'verify') return res.status(400).json({ error: 'Acción no válida' });
    if (b.action !== 'verify') await redis(['SET', KEY, JSON.stringify(d)]);
    return res.status(200).json({ ...d, now: Date.now() });
  } catch (e) {
    return res.status(500).json({ error: 'Error del servidor' });
  }
};
