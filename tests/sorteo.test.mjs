import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortear, randInt } from '../src/sorteo.js';

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function verificar(asig) {
  const recibidos = new Set();
  for (const [g, r] of asig) {
    assert.notEqual(r, null, `${g} no tiene asignación`);
    assert.notEqual(g, r, `${g} se sacó a sí mismo`);
    assert.ok(!recibidos.has(r), `${r} recibe dos regalos`);
    recibidos.add(r);
  }
  assert.equal(recibidos.size, asig.size);
}

test('10.000 sorteos completos, 2 a 20 personas, orden aleatorio: 0 fallos', () => {
  let fallos = 0;
  for (let s = 0; s < 10000; s++) {
    const n = 2 + randInt(19);
    const personas = Array.from({ length: n }, (_, i) => i);
    const asig = new Map(personas.map((p) => [p, null]));
    try {
      for (const p of shuffle([...personas])) sortear(asig, p);
      verificar(asig);
    } catch { fallos++; }
  }
  assert.equal(fallos, 0);
});

test('5.000 sorteos con "Reiniciar" aleatorios a mitad de camino: 0 fallos', () => {
  let fallos = 0;
  for (let s = 0; s < 5000; s++) {
    const n = 2 + randInt(19);
    const personas = Array.from({ length: n }, (_, i) => i);
    const asig = new Map(personas.map((p) => [p, null]));
    try {
      let pendientes = shuffle([...personas]);
      let reinicios = 0;
      while (pendientes.length) {
        sortear(asig, pendientes.shift());
        if (reinicios < 3 && randInt(5) === 0) {        // el organizador reinicia a alguien que ya sorteó
          const hechos = personas.filter((p) => asig.get(p) != null);
          const x = hechos[randInt(hechos.length)];
          asig.set(x, null);
          pendientes.splice(randInt(pendientes.length + 1), 0, x);
          reinicios++;
        }
      }
      verificar(asig);
    } catch { fallos++; }
  }
  assert.equal(fallos, 0);
});

test('sortear dos veces devuelve la misma persona', () => {
  const asig = new Map([[1, null], [2, null], [3, null]]);
  const a = sortear(asig, 1);
  assert.equal(sortear(asig, 1), a);
});
