import writeExcelFile from 'write-excel-file/browser';

const H = (value) => ({ value, fontWeight: 'bold', backgroundColor: '#E8F0E9' });
const T = (value) => ({ value: value || '', wrap: true });

export async function descargarExcel(ps, enlacePersonal) {
  const porId = Object.fromEntries(ps.map((p) => [p.id, p]));
  const deseos = (d) =>
    [d?.idea1, d?.idea2, d?.idea3].filter(Boolean).map((x, i) => `${i + 1}) ${x}`).join('\n') + (d?.nota ? `\nNota: ${d.nota}` : '');
  const estado = (p) => (p.sorteo_at ? 'Ya sorteó' : p.entro_at ? 'Entró, falta sortear' : 'No ha entrado');

  const asignaciones = [
    [H('Quién regala'), H('Le regala a'), H('Deseos de quien recibe'), H('Estado')],
    ...ps.map((p) => {
      const r = porId[p.le_regala_a_id];
      return [T(p.nombre_completo), T(r ? r.nombre_completo : '—'), T(r ? deseos(r.deseos) : ''), T(estado(p))];
    }),
  ];
  const listaDeseos = [
    [H('Participante'), H('Idea 1'), H('Idea 2'), H('Idea 3'), H('Nota')],
    ...ps.map((p) => [T(p.nombre_completo), T(p.deseos?.idea1), T(p.deseos?.idea2), T(p.deseos?.idea3), T(p.deseos?.nota)]),
  ];
  const pines = [
    [H('Participante'), H('Nombre en la app'), H('PIN'), H('Enlace personal')],
    ...ps.map((p) => [T(p.nombre_completo), T(p.nombre), { value: p.pin, fontWeight: 'bold' }, T(enlacePersonal(p))]),
  ];

  const fecha = new Date().toISOString().slice(0, 10);
  await writeExcelFile([
    { sheet: 'Asignaciones', data: asignaciones, columns: [{ width: 38 }, { width: 38 }, { width: 50 }, { width: 22 }] },
    { sheet: 'Lista de deseos', data: listaDeseos, columns: [{ width: 38 }, { width: 28 }, { width: 28 }, { width: 28 }, { width: 40 }] },
    { sheet: 'PINs', data: pines, columns: [{ width: 38 }, { width: 22 }, { width: 10 }, { width: 70 }] },
  ]).toFile(`amigo-secreto-${fecha}.xlsx`);
}
