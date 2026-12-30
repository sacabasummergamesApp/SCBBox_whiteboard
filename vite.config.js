import { defineConfig, loadEnv } from 'vite';
import { createRequire } from 'node:module';

// Desarrollo: Vite sirve api/state.js en local (lee .env.local). No hace falta `vercel dev`.
// Para usar un backend ya desplegado:  API_TARGET=https://mi-app.vercel.app npm run dev
// Sin credenciales de Upstash en .env.local: Redis falso en memoria (se pierde al parar Vite) y clave "local".
function memRedis(server) {
  const db = new Map();
  server.middlewares.use('/__memredis', (req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const [cmd, k, v] = JSON.parse(Buffer.concat(chunks).toString() || '[]');
      let result = null;
      if (cmd === 'GET') result = db.has(k) ? db.get(k) : null;
      else if (cmd === 'SET') { db.set(k, String(v)); result = 'OK'; }
      else if (cmd === 'INCR') { result = Number(db.get(k) || 0) + 1; db.set(k, String(result)); }
      else if (cmd === 'EXPIRE') { setTimeout(() => db.delete(k), Number(v) * 1000).unref(); result = 1; }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ result }));
    });
  });
}

function localApi(env) {
  return {
    name: 'local-api',
    configureServer(server) {
      Object.assign(process.env, env);
      const hasRedis = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL) && (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN);
      if (!hasRedis) {
        memRedis(server);
        server.httpServer?.once('listening', () => {
          const { port } = server.httpServer.address();
          process.env.UPSTASH_REDIS_REST_URL = `http://localhost:${port}/__memredis`;
          process.env.UPSTASH_REDIS_REST_TOKEN = 'local';
        });
        if (!process.env.CLAVE_PROPIETARIO) process.env.CLAVE_PROPIETARIO = 'local';
        console.log('\n  [api] Sin Upstash en .env.local: datos en memoria. Clave del panel: ' + (env.CLAVE_PROPIETARIO ? '(la de .env.local)' : '"local"') + '\n');
      }
      const require = createRequire(import.meta.url);
      server.middlewares.use('/api/state', (req, res) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          req.body = Buffer.concat(chunks).toString();
          res.status = (c) => { res.statusCode = c; return res; };
          res.json = (o) => res.end(JSON.stringify(o));
          delete require.cache[require.resolve('./api/state.js')]; // recarga el handler en cada petición
          require('./api/state.js')(req, res).catch((e) => { console.error(e); res.statusCode = 500; res.end('{}'); });
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const remote = process.env.API_TARGET;
  return {
    plugins: remote ? [] : [localApi(env)],
    server: remote ? { proxy: { '/api': { target: remote, changeOrigin: true } } } : {},
    build: { outDir: 'dist' },
  };
});
