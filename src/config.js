// Datos públicos del proyecto Supabase (la "publishable key" es pública por diseño:
// solo permite llamar a las funciones RPC, que validan PIN o clave de organizador).
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'http://localhost:54321';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'local';
