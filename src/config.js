// Datos públicos del proyecto Supabase "amigo-secreto". La publishable key es pública por diseño:
// solo permite llamar a las funciones RPC, que validan PIN o clave de organizador.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://xpwdoogslyblltmedraw.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_M2q-HQ7cy3R7r1WPQAJ_AQ_7tG-1nCk';
