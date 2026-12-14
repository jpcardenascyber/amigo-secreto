-- ════════════════════════════════════════════════════════════════
--  PARTICIPANTES — edita esta lista y vuelve a ejecutar este archivo.
--  (número, nombre que se muestra, nombre completo)
--  Los PIN se generan solos en la base de datos; no se guardan aquí.
--  Volver a ejecutarlo NO cambia PINs ni sorteos ya hechos.
--  Quien no esté en la lista se retira, salvo que ya participe en un sorteo hecho
--  (en ese caso usa primero "Reiniciar" en el panel).
--  Jean Pierre Cardenas (3) fue retirado a pedido del organizador.
--  Bryan Leon (7) y Abdias Cumapa (18) se agregaron después, cuando 12 ya habían sorteado.
-- ════════════════════════════════════════════════════════════════
do $$
declare
  lista text[][] := array[
    ['1',  'Luis Cardenas',        'Luis Enrique Cardenas Escobar'],
    ['2',  'Isidro Almeida',       'Isidro Almeida Quispe'],
    ['4',  'Dany Nuñez',           'Dany Maribi Nuñez Vasquez'],
    ['5',  'Katherine Cardenas',   'Katherine Milagros Cardenas Chirhuana'],
    ['6',  'Ingrid Guerra',        'Ingrid Yomira Guerra Cabanillas'],
    ['7',  'Bryan Leon',           'Bryan Alexandro Leon Reyes'],
    ['8',  'Julio Huerta',         'Julio Orlando Huerta Baldeon'],
    ['10', 'Jorge Moreno',         'Jorge Luis Moreno Juan De Dios'],
    ['11', 'Darwin Tangoa',        'Darwin Yonathan Tangoa More'],
    ['12', 'Christian Munguia',    'Christian David Munguia Torres'],
    ['13', 'Yadira Pampamallco',   'Yadira Eveling Pampamallco Antay'],
    ['14', 'Angel Atuncar',        'Angel Aldair Atuncar Munayco'],
    ['15', 'Anthony Meza',         'Anthony Omar Meza Vera'],
    ['16', 'Luis Quispe',          'Luis Alexander Quispe Diaz'],
    ['17', 'Yeison Castañeda',     'Yeison Smit Castañeda Castro'],
    ['18', 'Abdias Cumapa',        'Abdias Manuel Cumapa Ocumbe'],
    ['19', 'Cristhiam Tangoa',     'Cristhiam Anthony Tangoa More'],
    ['20', 'Juan Carlos More',     'Juan Carlos More Vilchez']
  ];
  i int;
  ids int[] := '{}';
begin
  for i in 1 .. array_length(lista, 1) loop
    ids := ids || lista[i][1]::int;
    insert into secreto.participantes (id, nombre, nombre_completo, pin)
    values (lista[i][1]::int, lista[i][2], lista[i][3], secreto.nuevo_pin())
    on conflict (id) do update set nombre = excluded.nombre, nombre_completo = excluded.nombre_completo;
  end loop;
  delete from secreto.participantes p
   where p.id <> all (ids)
     and p.le_regala_a is null
     and not exists (select 1 from secreto.participantes q where q.le_regala_a = p.id);
end $$;
