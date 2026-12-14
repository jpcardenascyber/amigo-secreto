// Prueba la función SQL real public.sortear contra un Postgres local.
// Uso: TEST_DATABASE_URL=postgres://postgres@localhost:54329/amigo_test npm test
// (la base se borra y se recrea; NUNCA apuntes esto a producción)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { randInt } from '../src/sorteo.js';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && 'define TEST_DATABASE_URL para correr los tests de SQL' };
let db;

before(async () => {
  if (!url) return;
  db = new pg.Client(url);
  await db.connect();
  await db.query('drop schema if exists secreto cascade');
  await db.query(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
});
after(async () => db && db.end());

async function preparar(n) {
  await db.query('truncate secreto.participantes');
  await db.query(
    `insert into secreto.participantes (id, nombre, nombre_completo, pin)
     select g, 'P' || g, 'P' || g, 'PIN' || g from generate_series(1, $1) g`, [n]);
}

async function verificar(n) {
  const { rows } = await db.query('select id, le_regala_a from secreto.participantes');
  assert.equal(rows.length, n);
  const recibidos = new Set();
  for (const r of rows) {
    assert.notEqual(r.le_regala_a, null, `${r.id} sin asignación`);
    assert.notEqual(r.id, r.le_regala_a, `${r.id} se sacó a sí mismo`);
    assert.ok(!recibidos.has(r.le_regala_a), `${r.le_regala_a} repetido`);
    recibidos.add(r.le_regala_a);
  }
}

const sortear = (c, id) => c.query('select public.sortear($1, $2) as r', [id, 'pin' + id]).then((x) => x.rows[0].r);

test('SQL: 2.000 sorteos secuenciales, 2 a 20 personas, orden aleatorio: 0 fallos', opts, async () => {
  let fallos = 0;
  for (let s = 0; s < 2000; s++) {
    const n = 2 + randInt(19);
    await preparar(n);
    const orden = Array.from({ length: n }, (_, i) => i + 1).sort(() => randInt(3) - 1);
    try {
      for (const id of orden) { const r = await sortear(db, id); if (!r.ok) throw new Error(r.error); }
      await verificar(n);
    } catch (e) { fallos++; console.error(e.message); }
  }
  assert.equal(fallos, 0);
});

test('SQL: 18 personas sortean AL MISMO TIEMPO (100 rondas): nunca se repite un nombre', opts, async () => {
  const conns = await Promise.all(Array.from({ length: 18 }, async () => { const c = new pg.Client(url); await c.connect(); return c; }));
  try {
    for (let ronda = 0; ronda < 100; ronda++) {
      await preparar(18);
      const res = await Promise.all(conns.map((c, i) => sortear(c, i + 1)));
      assert.ok(res.every((r) => r.ok), 'algún sorteo falló');
      await verificar(18);
    }
  } finally { await Promise.all(conns.map((c) => c.end())); }
});

test('SQL: PIN incorrecto no sortea; repetir sorteo da el mismo nombre; nadie ve quién le regala', opts, async () => {
  await preparar(5);
  assert.equal((await db.query("select public.sortear(1, 'MAL') r")).rows[0].r.ok, false);
  const a = await sortear(db, 1);
  const b = await sortear(db, 1);
  assert.equal(a.sorteo.nombre, b.sorteo.nombre);
  const txt = JSON.stringify(await sortear(db, 2));
  assert.ok(!txt.includes('le_regala_a') && !txt.includes('"pin"'));
});

test('SQL: Reiniciar libera a la persona y a quien le tocó, y luego se puede completar', opts, async () => {
  await preparar(6);
  await db.query("insert into secreto.config values (1, extensions.crypt('k', extensions.gen_salt('bf'))) on conflict (id) do update set admin_hash = excluded.admin_hash");
  for (const id of [1, 2, 3, 4]) await sortear(db, id);
  const antes = (await db.query('select le_regala_a from secreto.participantes where id = 2')).rows[0].le_regala_a;
  const r = (await db.query("select public.admin_reiniciar('k', 2) r")).rows[0].r;
  assert.equal(r.ok, true);
  const { rows } = await db.query('select count(*)::int c from secreto.participantes where le_regala_a = $1', [antes]);
  assert.equal(rows[0].c, 0);
  for (const id of [5, 2, 6]) await sortear(db, id);
  await verificar(6);
  assert.equal((await db.query("select public.admin_reiniciar('mala', 2) r")).rows[0].r.ok, false);
});
