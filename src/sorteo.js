// Algoritmo del sorteo (versión de referencia en JS).
// El sorteo REAL corre en el servidor (public.sortear en supabase/schema.sql) con la misma lógica;
// este módulo existe para poder simularlo miles de veces en los tests.

export function randInt(n) {
  // entero aleatorio en [0, n) sin sesgo, con crypto.getRandomValues
  const lim = 2 ** 32 - (2 ** 32 % n);
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= lim);
  return buf[0] % n;
}

/**
 * @param {Map<any, any|null>} asignaciones  persona -> a quién le regala (null si no sorteó)
 * @param {any} yo  quien sortea
 * @returns candidatos válidos
 */
export function candidatos(asignaciones, yo) {
  const tomados = new Set([...asignaciones.values()].filter((v) => v != null));
  const givers = [...asignaciones.keys()].filter((p) => asignaciones.get(p) == null);
  const receivers = [...asignaciones.keys()].filter((p) => !tomados.has(p));
  const gRest = givers.filter((g) => g !== yo);
  return receivers.filter((r) => {
    if (r === yo) return false;
    const rRest = receivers.filter((x) => x !== r);
    return !(gRest.length === 1 && rRest.length === 1 && gRest[0] === rRest[0]);
  });
}

export function sortear(asignaciones, yo) {
  if (asignaciones.get(yo) != null) return asignaciones.get(yo);
  const c = candidatos(asignaciones, yo);
  if (c.length === 0) throw new Error('sin candidatos');
  const elegido = c[randInt(c.length)];
  asignaciones.set(yo, elegido);
  return elegido;
}
