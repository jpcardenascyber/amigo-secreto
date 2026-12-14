// Servidor de prueba local: imita /rest/v1/rpc/<fn> de Supabase sobre un Postgres local y sirve dist/.
// Uso: DATABASE_URL=postgres://... node scripts/servidor-local.mjs   (luego abre http://localhost:8080)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const FN = new Set(['participantes', 'entrar', 'sortear', 'guardar_deseos', 'admin_panel', 'admin_reiniciar', 'admin_cambiar_clave']);
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  const m = req.url.match(/^\/rest\/v1\/rpc\/(\w+)$/);
  if (m && req.method === 'POST' && FN.has(m[1])) {
    let body = '';
    for await (const c of req) body += c;
    const args = JSON.parse(body || '{}');
    const keys = Object.keys(args);
    const sql = `select public.${m[1]}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
    const c = await pool.connect();
    try {
      await c.query('set role anon');
      const r = await c.query(sql, keys.map((k) => args[k]));
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(r.rows[0].r));
    } catch (e) { res.writeHead(400).end(JSON.stringify({ message: e.message })); }
    finally { await c.query('reset role'); c.release(); }
    return;
  }
  const path = req.url.split(/[?#]/)[0];
  try {
    const f = join('dist', path === '/' ? 'index.html' : path);
    res.writeHead(200, { 'content-type': tipos[extname(f)] || 'application/octet-stream' }).end(await readFile(f));
  } catch { res.writeHead(404).end(); }
}).listen(8080, () => console.log('http://localhost:8080'));
