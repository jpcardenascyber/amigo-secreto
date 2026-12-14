-- ════════════════════════════════════════════════════════════════
--  PARTICIPANTES — edita esta lista y vuelve a ejecutar este archivo.
--  (número, nombre que se muestra, nombre completo)
--  Los PIN se generan solos en la base de datos; no se guardan aquí.
--  Volver a ejecutarlo NO cambia PINs ni sorteos ya hechos.
-- ════════════════════════════════════════════════════════════════
do $$
declare
  lista text[][] := array[
    ['1',  'Luis Cardenas',        'Luis Enrique Cardenas Escobar'],
    ['2',  'Isidro Almeida',       'Isidro Almeida Quispe'],
    ['3',  'Jean Pierre Cardenas', 'Jean Pierre Cardenas Chirhuana'],
    ['4',  'Dany Nuñez',           'Dany Maribi Nuñez Vasquez'],
    ['5',  'Katherine Cardenas',   'Katherine Milagros Cardenas Chirhuana'],
    ['6',  'Ingrid Guerra',        'Ingrid Yomira Guerra Cabanillas'],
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
begin
  for i in 1 .. array_length(lista, 1) loop
    insert into secreto.participantes (id, nombre, nombre_completo, pin)
    values (lista[i][1]::int, lista[i][2], lista[i][3], secreto.nuevo_pin())
    on conflict (id) do update set nombre = excluded.nombre, nombre_completo = excluded.nombre_completo;
  end loop;
end $$;
