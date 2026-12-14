import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

async function rpc(fn, args = {}) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      body: JSON.stringify(args),
    });
  } catch {
    throw new Error('Sin conexión. Revisa tu internet e inténtalo otra vez.');
  }
  if (!res.ok) throw new Error('El servidor no respondió bien. Inténtalo en un momento.');
  const data = await res.json();
  if (data && data.ok === false) throw new Error(data.error || 'Error');
  return data;
}

export const api = {
  participantes: () => rpc('participantes'),
  entrar: (id, pin) => rpc('entrar', { p_id: id, p_pin: pin }),
  sortear: (id, pin) => rpc('sortear', { p_id: id, p_pin: pin }),
  guardarDeseos: (id, pin, d) =>
    rpc('guardar_deseos', { p_id: id, p_pin: pin, p_idea1: d.idea1, p_idea2: d.idea2, p_idea3: d.idea3, p_nota: d.nota }),
  adminPanel: (clave) => rpc('admin_panel', { p_clave: clave }),
  adminReiniciar: (clave, id) => rpc('admin_reiniciar', { p_clave: clave, p_id: id }),
  adminCambiarClave: (clave, nueva) => rpc('admin_cambiar_clave', { p_clave: clave, p_nueva: nueva }),
};
