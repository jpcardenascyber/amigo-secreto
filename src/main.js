import { api } from './api.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ───────── estado ─────────
const S = {
  nombres: [],                                                     // [{id, nombre}]
  sesion: JSON.parse(localStorage.getItem('as_sesion') || 'null'), // {id, pin}
  yo: null,                                                        // respuesta de entrar/sortear
  clave: sessionStorage.getItem('as_clave') || '',
  admin: null,
  mostrarAsignaciones: false,
};

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('ver');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('ver'), 2600);
}

// ───────── tema claro/oscuro ─────────
function aplicarTema(t) {
  document.documentElement.dataset.tema = t;
  $('#tema').textContent = t === 'oscuro' ? '☀️' : '🌙';
}
aplicarTema(localStorage.getItem('as_tema') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro'));
$('#tema').onclick = () => {
  const t = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro';
  localStorage.setItem('as_tema', t);
  aplicarTema(t);
};

// ───────── pestañas ─────────
function irA(tab) {
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  document.querySelectorAll('.panel').forEach((p) => (p.hidden = p.id !== `tab-${tab}`));
  if (tab === 'sorteo') pintarSorteo();
  if (tab === 'deseos') pintarDeseos();
  if (tab === 'admin') pintarAdmin();
  scrollTo(0, 0);
}
document.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => irA(b.dataset.tab)));

// ───────── ingreso del participante ─────────
function formEntrar(destino) {
  const opciones = S.nombres.map((n) => `<option value="${n.id}">${esc(n.nombre)}</option>`).join('');
  destino.innerHTML = `
    <div class="card">
      <h2>¡Hola! 👋</h2>
      <p class="suave">Elige tu nombre y escribe el PIN que te dio el organizador.</p>
      <form id="f-entrar">
        <label for="sel-nombre">Tu nombre</label>
        <select id="sel-nombre" required><option value="">— Elige tu nombre —</option>${opciones}</select>
        <label for="in-pin">Tu PIN</label>
        <input id="in-pin" class="pin" maxlength="6" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" required placeholder="••••••" />
        <div class="error" id="err-entrar"></div>
        <button class="btn" type="submit">Entrar</button>
      </form>
    </div>`;
  $('#f-entrar', destino).onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', destino);
    btn.disabled = true;
    $('#err-entrar').textContent = '';
    try {
      await entrar(Number($('#sel-nombre').value), $('#in-pin').value.trim().toUpperCase());
    } catch (err) {
      $('#err-entrar').textContent = err.message === 'PIN incorrecto' ? 'Ese PIN no corresponde a ese nombre.' : err.message;
      btn.disabled = false;
    }
  };
}

async function entrar(id, pin) {
  S.yo = await api.entrar(id, pin);
  S.sesion = { id, pin };
  localStorage.setItem('as_sesion', JSON.stringify(S.sesion));
  pintarSorteo();
  pintarDeseos();
}

function salir() {
  S.sesion = null;
  S.yo = null;
  localStorage.removeItem('as_sesion');
  pintarSorteo();
  pintarDeseos();
}

// Convierte los enlaces http(s) de un texto en botones "🔗 Ver producto". Todo lo demás se escapa.
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
function conEnlaces(texto) {
  const t = String(texto ?? '');
  let html = '';
  let ultimo = 0;
  for (const m of t.matchAll(URL_RE)) {
    let url = m[0].replace(/[.,;:!?)\]]+$/, '');          // quitar puntuación pegada al final
    html += esc(t.slice(ultimo, m.index));
    ultimo = m.index + url.length;
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    let sitio = '';
    try { sitio = new URL(href).hostname.replace(/^www\./, ''); } catch { html += esc(url); continue; }
    html += `<a class="enlace" href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow">🔗 Ver producto <span class="sitio">(${esc(sitio)})</span></a>`;
  }
  return html + esc(t.slice(ultimo));
}

const listaDeseos = (d) => {
  const ideas = [d?.idea1, d?.idea2, d?.idea3].filter(Boolean);
  if (!ideas.length && !d?.nota) return '<p class="suave">Todavía no dejó su lista de deseos. Vuelve a mirar más adelante 😉</p>';
  return `<ul class="deseos-lista">${ideas.map((i) => `<li>${conEnlaces(i)}</li>`).join('')}</ul>
    ${d?.nota ? `<p class="nota">📌 ${conEnlaces(d.nota)}</p>` : ''}`;
};

// ───────── pestaña "Mi sorteo" ─────────
function pintarSorteo() {
  const el = $('#tab-sorteo');
  if (!S.yo) return formEntrar(el);
  const yo = S.yo;
  if (!yo.sorteo) {
    el.innerHTML = `
      <div class="card centro">
        <h2>Hola, ${esc(yo.nombre)} 🎅</h2>
        <p class="suave">Cuando estés listo, pulsa el botón. Te tocará alguien al azar (nunca tú mismo).</p>
        <div class="ruleta" id="ruleta"><div class="reel" id="reel"><div class="nombre">🎁 ¿Quién será?</div></div></div>
        <div class="error" id="err-sortear"></div>
        <button class="btn rojo grande" id="b-sortear">🎲 Sortear</button>
        <button class="link" id="b-salir">No soy ${esc(yo.nombre)}</button>
      </div>
      ${tarjetaInvitarDeseos()}`;
    $('#b-sortear').onclick = sortear;
    $('#b-salir').onclick = salir;
    $('#ir-deseos')?.addEventListener('click', () => irA('deseos'));
    return;
  }
  el.innerHTML = `
    <div class="card resultado">
      <p class="suave">${esc(yo.nombre)}, tu amigo secreto es…</p>
      <div class="nieve">🎁</div>
      <div class="grande-nombre">${esc(yo.sorteo.nombre)}</div>
      <p class="suave">${esc(yo.sorteo.nombre_completo)}</p>
    </div>
    <div class="card">
      <h3>Su lista de deseos</h3>
      ${listaDeseos(yo.sorteo.deseos)}
    </div>
    <div class="card centro">
      <p class="suave">🤫 ¡Guarda el secreto! Puedes volver a este enlace cuando quieras para ver sus deseos actualizados.</p>
      <button class="btn borde" id="b-refrescar">Actualizar deseos</button>
      <button class="link" id="b-salir">Cerrar sesión</button>
    </div>
    ${tarjetaInvitarDeseos()}`;
  $('#b-salir').onclick = salir;
  $('#ir-deseos')?.addEventListener('click', () => irA('deseos'));
  $('#b-refrescar').onclick = async () => {
    try { S.yo = await api.entrar(S.sesion.id, S.sesion.pin); pintarSorteo(); toast('Actualizado ✔'); } catch (e) { toast(e.message); }
  };
}

function tarjetaInvitarDeseos() {
  const d = S.yo?.deseos;
  if (d && (d.idea1 || d.idea2 || d.idea3 || d.nota)) return '';
  return `<div class="card centro"><p>📝 Aún no dejaste tu lista de deseos. ¡Ayuda a quien te regala!</p>
    <button class="btn borde" id="ir-deseos">Escribir mis deseos</button></div>`;
}

async function sortear() {
  const btn = $('#b-sortear');
  btn.disabled = true;
  btn.textContent = 'Sorteando…';
  $('#err-sortear').textContent = '';
  let res;
  try {
    res = await api.sortear(S.sesion.id, S.sesion.pin);
  } catch (e) {
    $('#err-sortear').textContent = e.message;
    btn.disabled = false;
    btn.textContent = '🎲 Sortear';
    return;
  }
  await animarRuleta(res.sorteo.nombre);
  S.yo = res;
  pintarSorteo();
  $('.resultado')?.classList.add('aparece');
}

// La ruleta es solo visual: el resultado ya lo decidió el servidor.
async function animarRuleta(final) {
  const otros = S.nombres.map((n) => n.nombre).filter((n) => n !== S.yo.nombre && n !== final);
  const vueltas = [];
  for (let i = 0; i < 26; i++) vueltas.push(otros.length ? otros[Math.floor(Math.random() * otros.length)] : '🎁');
  vueltas.push(final);
  const reel = $('#reel');
  reel.innerHTML = vueltas.map((n) => `<div class="nombre">${esc(n)}</div>`).join('');
  const alto = reel.firstElementChild.getBoundingClientRect().height;
  reel.style.transform = 'translateY(0)';
  reel.getBoundingClientRect();
  reel.style.transition = 'transform 3.4s cubic-bezier(.12,.72,.18,1)';
  reel.style.transform = `translateY(${-(vueltas.length - 1) * alto + 3}px)`;
  if (navigator.vibrate) navigator.vibrate([20, 60, 20, 60, 20]);
  await sleep(3700);
}

// ───────── pestaña "Mis deseos" ─────────
function pintarDeseos() {
  const el = $('#tab-deseos');
  if (!S.yo) return formEntrar(el);
  const d = S.yo.deseos || {};
  el.innerHTML = `
    <div class="card">
      <h2>Mis deseos 📝</h2>
      <p class="suave">Hasta 3 ideas de regalo. Las verá solo quien te regala (y tú no sabrás quién es).</p>
      <p class="suave">💡 Puedes pegar el enlace del producto (Falabella, Mercado Libre, etc.) junto a tu idea; a quien te regala le aparecerá como botón.</p>
      <form id="f-deseos">
        <label for="d1">Idea 1</label><input id="d1" maxlength="600" value="${esc(d.idea1)}" placeholder="Ej.: Taza térmica" />
        <label for="d2">Idea 2</label><input id="d2" maxlength="600" value="${esc(d.idea2)}" placeholder="Ej.: Audífonos https://…" />
        <label for="d3">Idea 3</label><input id="d3" maxlength="600" value="${esc(d.idea3)}" placeholder="Ej.: Polo talla M" />
        <label for="dn">Nota (opcional)</label>
        <textarea id="dn" maxlength="1000" placeholder="Gustos, colores, tallas, alergias…">${esc(d.nota)}</textarea>
        <button class="btn" type="submit">Guardar mis deseos</button>
      </form>
    </div>`;
  $('#f-deseos').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#f-deseos button');
    btn.disabled = true;
    try {
      S.yo = await api.guardarDeseos(S.sesion.id, S.sesion.pin, {
        idea1: $('#d1').value, idea2: $('#d2').value, idea3: $('#d3').value, nota: $('#dn').value,
      });
      toast('¡Deseos guardados! 🎄');
    } catch (err) {
      toast(err.message);
    }
    btn.disabled = false;
  };
}

// ───────── pestaña "Organizador" ─────────
const enlacePersonal = (p) => `${location.origin}${location.pathname}#p=${p.id}&pin=${p.pin}`;
const enlaceGrupo = () => `${location.origin}${location.pathname}`;
const estadoDe = (p) => (p.sorteo_at ? 'Ya sorteó' : p.entro_at ? 'Entró, falta sortear' : 'No ha entrado');
const deseosTexto = (d) =>
  [d?.idea1, d?.idea2, d?.idea3].filter(Boolean).join(' · ') + (d?.nota ? `${d.idea1 || d.idea2 || d.idea3 ? ' — ' : ''}Nota: ${d.nota}` : '');

function pintarAdmin() {
  const el = $('#tab-admin');
  if (!S.admin) {
    el.innerHTML = `
      <div class="card">
        <h2>Panel del organizador 🔒</h2>
        <form id="f-admin">
          <label for="in-clave">Clave de organizador</label>
          <input id="in-clave" type="password" autocomplete="current-password" required value="${esc(S.clave)}" />
          <div class="error" id="err-admin"></div>
          <button class="btn" type="submit">Entrar al panel</button>
        </form>
      </div>`;
    $('#f-admin').onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#f-admin button');
      btn.disabled = true;
      try {
        S.clave = $('#in-clave').value;
        S.admin = await api.adminPanel(S.clave);
        sessionStorage.setItem('as_clave', S.clave);
        pintarAdmin();
      } catch (err) {
        $('#err-admin').textContent = err.message;
        btn.disabled = false;
      }
    };
    return;
  }

  const ps = S.admin.participantes;
  const total = ps.length;
  const entraron = ps.filter((p) => p.entro_at).length;
  const sortearon = ps.filter((p) => p.sorteo_at).length;
  const conDeseos = ps.filter((p) => deseosTexto(p.deseos)).length;
  const oc = S.mostrarAsignaciones ? '' : 'oculto';

  el.innerHTML = `
    <div class="card">
      <div class="fila"><h2>Progreso</h2><button class="btn borde chico" id="b-act">↻ Actualizar</button></div>
      <div class="progreso" aria-label="Progreso del sorteo"><div style="width:${total ? (100 * sortearon) / total : 0}%"></div></div>
      <div class="stats">
        <div class="stat"><b>${entraron}/${total}</b><span class="suave">entraron</span></div>
        <div class="stat"><b>${sortearon}/${total}</b><span class="suave">sortearon</span></div>
        <div class="stat"><b>${conDeseos}</b><span class="suave">con deseos</span></div>
      </div>
      <button class="btn" id="b-excel">⬇️ Descargar Excel</button>
      <button class="btn borde" id="b-grupo">📋 Copiar enlace para el grupo</button>
    </div>

    <div class="card">
      <div class="fila"><h2>Participantes</h2></div>
      <label class="switch"><input type="checkbox" id="chk-ver" ${S.mostrarAsignaciones ? 'checked' : ''}/> Mostrar a quién le regala cada uno</label>
      <p class="suave">Envía a cada persona su enlace personal (ya incluye su PIN) por WhatsApp privado.</p>
      ${ps.map((p) => `
        <div class="persona">
          <div class="fila"><b>${esc(p.nombre)}</b>
            <span class="chip ${p.sorteo_at ? 'ok' : p.entro_at ? 'medio' : 'no'}">${estadoDe(p)}</span></div>
          <div class="suave">PIN: <span class="codigo">${esc(p.pin)}</span></div>
          ${p.le_regala_a ? `<div>🎁 Le regala a: <b class="${oc}">${esc(p.le_regala_a)}</b></div>` : ''}
          ${deseosTexto(p.deseos) ? `<div class="suave">📝 ${esc(deseosTexto(p.deseos))}</div>` : ''}
          <div>
            <button class="btn borde chico" data-wa="${p.id}">💬 WhatsApp</button>
            <button class="btn borde chico" data-copiar="${p.id}">🔗 Copiar enlace</button>
            ${p.entro_at || p.sorteo_at ? `<button class="btn rojo chico" data-reset="${p.id}">↺ Reiniciar</button>` : ''}
          </div>
        </div>`).join('')}
    </div>

    <div class="card">
      <h3>Cambiar clave de organizador</h3>
      <form id="f-clave">
        <input id="in-nueva" type="password" minlength="8" autocomplete="new-password" placeholder="Nueva clave (mín. 8 caracteres)" required />
        <button class="btn borde" type="submit">Cambiar clave</button>
      </form>
      <button class="link" id="b-salir-admin">Salir del panel</button>
    </div>`;

  const porId = Object.fromEntries(ps.map((p) => [p.id, p]));
  $('#b-act').onclick = recargarAdmin;
  $('#chk-ver').onchange = (e) => { S.mostrarAsignaciones = e.target.checked; pintarAdmin(); };
  $('#b-grupo').onclick = () => copiar(enlaceGrupo(), 'Enlace del grupo copiado');
  $('#b-excel').onclick = () => import('./excel.js').then((m) => m.descargarExcel(ps, enlacePersonal)).catch((e) => toast('No se pudo generar el Excel: ' + e.message));
  el.querySelectorAll('[data-copiar]').forEach((b) => (b.onclick = () => copiar(enlacePersonal(porId[b.dataset.copiar]), 'Enlace copiado')));
  el.querySelectorAll('[data-wa]').forEach((b) => (b.onclick = () => {
    const p = porId[b.dataset.wa];
    const txt = `🎁 *Amigo Secreto C&A Steel Group*\nHola ${p.nombre}, este es tu enlace personal para sortear a tu amigo secreto:\n${enlacePersonal(p)}\n\nTu PIN es: *${p.pin}*\n¡No lo compartas! 🤫`;
    open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank');
  }));
  el.querySelectorAll('[data-reset]').forEach((b) => (b.onclick = async () => {
    const p = porId[b.dataset.reset];
    if (!confirm(`¿Reiniciar a ${p.nombre}?\n\nSe borra su sorteo${p.le_regala_a ? ' y ' + (S.mostrarAsignaciones ? p.le_regala_a : 'la persona que le tocó') + ' vuelve a quedar libre' : ''}. Sus deseos se conservan.`)) return;
    try { S.admin = await api.adminReiniciar(S.clave, p.id); pintarAdmin(); toast(`${p.nombre} reiniciado`); } catch (e) { toast(e.message); }
  }));
  $('#f-clave').onsubmit = async (e) => {
    e.preventDefault();
    const nueva = $('#in-nueva').value;
    try {
      await api.adminCambiarClave(S.clave, nueva);
      S.clave = nueva;
      sessionStorage.setItem('as_clave', nueva);
      $('#in-nueva').value = '';
      toast('Clave cambiada ✔ Guárdala bien');
    } catch (err) { toast(err.message); }
  };
  $('#b-salir-admin').onclick = () => { S.admin = null; S.clave = ''; sessionStorage.removeItem('as_clave'); pintarAdmin(); };
}

async function recargarAdmin() {
  try { S.admin = await api.adminPanel(S.clave); pintarAdmin(); toast('Actualizado ✔'); } catch (e) { toast(e.message); }
}

async function copiar(texto, msg) {
  try { await navigator.clipboard.writeText(texto); toast(msg); } catch { prompt('Copia este texto:', texto); }
}

// ───────── arranque ─────────
async function iniciar() {
  $('#tab-sorteo').innerHTML = '<div class="card centro"><p class="suave">Cargando… 🎄</p></div>';
  try {
    S.nombres = await api.participantes();
  } catch (e) {
    $('#tab-sorteo').innerHTML = `<div class="card centro"><p class="error">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Reintentar</button></div>`;
    return;
  }

  await leerEnlace();
  addEventListener('hashchange', leerEnlace);
}

// Enlace personal: #p=ID&pin=XXXXXX  (lo que va tras el # no viaja al servidor). #admin abre el panel.
async function leerEnlace() {
  const tab = location.hash === '#admin' ? 'admin' : 'sorteo';
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('p') && h.get('pin')) {
    history.replaceState(null, '', location.pathname + location.search);
    S.sesion = { id: Number(h.get('p')), pin: h.get('pin').toUpperCase() };
  }
  if (S.sesion) {
    try { await entrar(S.sesion.id, S.sesion.pin); } catch (e) { if (e.message === 'PIN incorrecto') salir(); else toast(e.message); }
  }
  irA(tab);
}
iniciar();
