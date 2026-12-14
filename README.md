# Amigo Secreto · C&A Steel Group

App web para el sorteo del Amigo Secreto (18 personas). Página estática + Supabase.

- `supabase/schema.sql`: tablas y funciones. El sorteo se hace en `public.sortear`, con lock en el servidor.
- `supabase/seed.sql`: **lista de participantes** (edítala aquí). Los PIN se generan en la base de datos.
- `src/`: interfaz (Vite, JS sin framework). `src/sorteo.js` es la versión JS del algoritmo usada en los tests.
- `tests/`: `npm test` simula 15.000 sorteos en JS. Con `TEST_DATABASE_URL` apuntando a un Postgres **local**, además prueba el SQL real (2.000 sorteos y 18 personas sorteando a la vez).

## Desarrollo
```
npm install
VITE_SUPABASE_URL=https://<proyecto>.supabase.co VITE_SUPABASE_KEY=<publishable key> npm run build
```

## Enlaces
- Grupo: la URL de la página.
- Enlace personal: `URL#p=<id>&pin=<PIN>` (el panel del organizador los genera y los envía por WhatsApp).
- Organizador: `URL#admin`, o la pestaña "Organizador".
