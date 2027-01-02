{
// Contenido de Tomás Decurnex. Los datos salen de datos.json, que arma recolectar.py.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ok = v => v != null && isFinite(v);
const num = v => ok(v) ? Math.round(v).toLocaleString('es-AR') : '–';
const dec = (v, d = 1) => ok(v) ? v.toLocaleString('es-AR', {minimumFractionDigits: d, maximumFractionDigits: d}) : '–';
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fcorta = d => `${d.getDate()} ${MESES[d.getMonth()]}`;
const flarga = d => `${fcorta(d)} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
let D, MED = {}, periodo = 28, filtro = 'todas', orden = {k: 'publicado', asc: false}, busca = '', limite = 150, grupo = 'follower_demographics';

const CLASES = {reel: 'Reel', trial: 'Trial', carrusel: 'Carrusel', foto: 'Foto', video: 'Video', historia: 'Historia'};
const PLURAL = {reel: 'Reels', trial: 'Trials', carrusel: 'Carruseles', foto: 'Fotos', video: 'Videos', historia: 'Historias'};
// las columnas de la tabla y lo que significa cada una (sale en "Qué mide cada número")
const COLS = {
  views: {n: 'Vistas', f: num, a: 'Veces que se reprodujo o se mostró. Cuenta las repeticiones.'},
  reach: {n: 'Alcance', f: num, a: 'Cuentas distintas que lo vieron al menos una vez.'},
  ret: {n: 'Retención', f: v => dec(v, 0) + '\u00a0%', a: 'Tiempo medio de visualización sobre el largo del video. Es la que permite comparar reels de distinto largo: más de 100 % quiere decir que lo vieron más de una vez.'},
  salteo: {n: 'Salteo', f: v => dec(v, 0) + '\u00a0%', menos: true, a: 'De cada 100 que lo vieron, cuántos lo pasaron en los primeros segundos. Mide el gancho: cuanto más bajo, mejor.'},
  tmedio: {n: 'T. medio', f: v => dec(v, 1) + '\u00a0s', a: 'Segundos que lo miró cada persona, en promedio.'},
  shares: {n: 'Compartidos', f: num, a: 'Veces que lo mandaron por mensaje o lo subieron a su historia. La señal más fuerte de que llegue a gente nueva.'},
  saved: {n: 'Guardados', f: num, a: 'Veces que lo guardaron para volver a verlo. Mide valor.'},
  interPct: {n: 'Interacción', f: v => dec(v, 1) + '\u00a0%', a: 'Me gusta, comentarios, compartidos y guardados, sobre el alcance.'},
};
// las que solo aparecen en el detalle
const EXTRA = {
  likes: ['Me gusta', num], comments: ['Comentarios', num], horas: ['Horas vistas', v => dec(v, 1)],
  shareMil: ['Compartidos cada mil vistas', v => dec(v, 1)], saveMil: ['Guardados cada mil vistas', v => dec(v, 1)],
  perfil: ['Visitas al perfil', num], follows: ['Lo siguieron desde acá', num], replies: ['Respuestas', num],
  porPersona: ['Vistas por persona', v => dec(v, 2)],
};
const fmt = (k, v) => !ok(v) ? '–' : (COLS[k] ? COLS[k].f(v) : EXTRA[k][1](v));
// LinkedIn: los números salen de la API una vez por día; la lista de publicaciones y el público, del export semanal (ver linkedin.py)
const COLS_LI = {
  impresiones: {n: 'Impresiones', f: num, a: 'Veces que la publicación apareció en la pantalla de alguien.'},
  alcance: {n: 'Alcance', f: num, a: 'Personas distintas que la vieron.'},
  reacciones: {n: 'Reacciones', f: num, a: 'Recomendar, celebrar, interesante y las demás.'},
  comentarios: {n: 'Comentarios', f: num},
  compartidos: {n: 'Compartidos', f: num, a: 'Veces que la volvieron a publicar.'},
  guardados: {n: 'Guardados', f: num, a: 'Veces que la guardaron para leerla después. Mide valor.'},
  seguidores_ganados: {n: 'Seguidores que trajo', f: num, a: 'Gente que empezó a seguirte desde esta publicación.'},
  visitas_perfil: {n: 'Visitas al perfil', f: num, a: 'Veces que entraron a tu perfil desde esta publicación.'},
  interPct: {n: 'Interacción', f: v => dec(v, 1) + ' %', a: 'Interacciones (reacciones, comentarios, compartidos y clics) sobre impresiones.'},
};
let ordenLI = {k: 'fecha', asc: false}, grupoLI = 'seguidores';

// ------------------------------------------------------------------ datos
async function cargar() {
  try {
    const r = await fetch('datos.json', {cache: 'no-store'});
    if (!r.ok) throw new Error(`datos.json contestó ${r.status}`);
    D = await r.json();
  } catch (e) {
    $('#act').textContent = '';
    $('#app').innerHTML = `<div class="aviso"><h1>No se pudieron cargar los datos</h1><p>${esc(e.message || e)}</p></div>`;
    return;
  }
  preparar();
  ir();
}

// ------------------------------------------------------------------ cálculos
const mediana = a => { if (!a.length) return null; a = [...a].sort((x, y) => x - y); const i = a.length >> 1; return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2; };
// trial = reel que no se comparte al feed (verificado: los 26 de la cola dan en_feed falso)
const clase = it => it.tipo === 'STORY' ? 'historia' : it.tipo === 'REELS' ? (it.prueba || it.en_feed === false ? 'trial' : 'reel')
  : it.formato === 'CAROUSEL_ALBUM' ? 'carrusel' : it.formato === 'VIDEO' ? 'video' : 'foto';

function preparar() {
  for (const it of D.items) {
    const m = (it.medidas || []).at(-1) || {};
    const tm = ok(m.ig_reels_avg_watch_time) ? m.ig_reels_avg_watch_time / 1000 : null;
    it.c = clase(it);
    it.fecha = new Date(it.publicado.replace('+0000', 'Z'));
    it.d = {
      views: m.views, reach: m.reach, likes: m.likes, comments: m.comments, shares: m.shares, saved: m.saved,
      tmedio: tm, ret: tm != null && it.largo ? tm / it.largo * 100 : null, salteo: m.reels_skip_rate,
      interPct: m.reach ? m.total_interactions / m.reach * 100 : null,
      shareMil: m.views ? m.shares / m.views * 1000 : null, saveMil: m.views ? m.saved / m.views * 1000 : null,
      horas: ok(m.ig_reels_video_view_total_time) ? m.ig_reels_video_view_total_time / 3.6e6 : null,
      perfil: m.profile_visits, follows: m.follows, replies: m.replies,
      porPersona: m.reach ? m.views / m.reach : null,
    };
  }
  // La vara de cada formato: la mediana de los últimos 90 días. Los trials
  // penalizados (0 vistas) quedan afuera porque rompen cualquier promedio.
  const desde = Date.now() - 90 * 864e5;
  for (const c of Object.keys(CLASES)) {
    // en reels, los de menos de 40 vistas tampoco: Instagram casi no los mostró y bajan la vara
    const g = D.items.filter(i => i.c === c && i.fecha >= desde && i.d.views > (i.tipo === 'REELS' ? 39 : 0));
    MED[c] = {n: g.length};
    for (const k of [...Object.keys(COLS), ...Object.keys(EXTRA)]) MED[c][k] = mediana(g.map(i => i.d[k]).filter(ok));
    MED[c].largo = mediana(g.map(i => i.largo).filter(ok));
  }
  // rendimiento: vistas sobre la mediana de su formato. Así un trial (solo
  // gente que no te sigue) y un reel del feed se comparan en la misma vara.
  for (const it of D.items) it.perf = it.d.views > 0 && MED[it.c]?.views ? it.d.views / MED[it.c].views : null;
  const L = D.linkedin;
  if (L) {
    for (const p of L.posts) {
      p.f = new Date(p.fecha + 'T12:00:00');
      p.interPct = p.impresiones && ok(p.interacciones) ? p.interacciones / p.impresiones * 100 : null;
      if (p.texto) p.titulo = recorte(p.texto.split('\n')[0].trim(), 110);
    }
    const g = L.posts.filter(comparableLI);
    MED.li = {n: g.length};
    // sin 5 publicaciones con ese número la mediana es ruido: no se pinta
    for (const k of Object.keys(COLS_LI)) { const v = g.map(p => p[k]).filter(ok); MED.li[k] = v.length >= 5 ? mediana(v) : null; }
  }
}

// la línea de arriba cambia según se mire Instagram o LinkedIn
function cabecera(plat) {
  const p = D.perfil || {}, L = D.linkedin;
  if (plat === 'li') {
    $('#perfil').textContent = L ? `LinkedIn · ${num(L.seguidores)} seguidores` : 'LinkedIn';
    $('#act').textContent = L?.api?.medido ? `actualizado el ${fcorta(new Date(L.api.medido + 'T12:00:00'))}` : L ? `export del ${fcorta(new Date(L.hasta + 'T12:00:00'))}` : '';
    return;
  }
  $('#perfil').textContent = `@${p.username} · ${num(p.followers_count)} seguidores`;
  const h = (Date.now() - new Date(D.generado)) / 36e5;
  $('#act').textContent = h < 1 ? 'actualizado hace menos de una hora' : h < 48 ? `actualizado hace ${Math.round(h)} h` : `datos del ${fcorta(new Date(D.generado))}`;
}

// relación contra la mediana de su formato: "alto", "bajo" o nada
function nivel(it, k) {
  const md = MED[it.c]?.[k], v = it.d[k];
  if (!ok(v) || !md || MED[it.c].n < 5) return '';
  const r = (COLS[k]?.menos ? md / v : v / md);
  return r >= 1.4 ? 'alto' : r <= 0.7 ? 'bajo' : '';
}

const foto = it => it.mini ? `<img src="m/${esc(it.id)}.jpg" alt="" loading="lazy">` : '';

// ------------------------------------------------------------------ resumen
function delta(a, b, menos) {
  if (!ok(a) || !ok(b) || !b) return '';
  const p = (a - b) / b * 100;
  if (Math.abs(p) < 1) return 'igual que antes';
  return `<span class="${(p > 0) !== !!menos ? 'sube' : 'baja'}">${p > 0 ? '+' : ''}${dec(p, 0)}&nbsp;%</span> vs los ${periodo} días anteriores`;
}

// 7 y 28 días los da Instagram; 90 se suma de los días. El alcance no se suma (la misma persona cuenta cada día): queda en –
function totalIG(n) {
  const P = D.cuenta?.periodos;
  if (!P) return [null, {}];
  if (P[n]) return [P[n], P[`${n}_antes`] || {}];
  const desde = diaAR(new Date(Date.now() - n * 864e5)), dias = Object.entries(D.cuenta.dias || {}).filter(([f]) => f > desde).map(([, v]) => v);
  if (!dias.length) return [null, {}];
  const T = {reach: null};
  for (const v of dias) for (const [k, x] of Object.entries(v)) {
    if (k === 'reach' || k === 't' || k.startsWith('reach_')) continue;
    if (typeof x === 'number') T[k] = (T[k] || 0) + x;
    else if (x && typeof x === 'object') { T[k] ||= {}; for (const [kk, xx] of Object.entries(x)) T[k][kk] = (T[k][kk] || 0) + (xx || 0); }
  }
  return [T, {}];
}
// cómo leer un gráfico: una «i» con tooltip al lado del título, para que la explicación no tape el gráfico
const info = t => ` <button type="button" class="info" aria-label="Cómo leerlo: ${esc(t)}" data-tip="${esc(t)}">i</button>`;

function cuenta() {
  const [P, A] = totalIG(periodo);
  if (!P) return `<p>Todavía no hay totales de la cuenta: aparecen después de la primera corrida completa.</p>`;
  const vf = P.views_por_follow_type || {}, ff = P.follows_and_unfollows_por_follow_type || {}, fa = A.follows_and_unfollows_por_follow_type || {};
  const nuevos = ff.FOLLOWER, dejaron = ff.NON_FOLLOWER, neto = ok(nuevos) ? nuevos - (dejaron || 0) : null;
  const pctNo = P.views ? (vf.NON_FOLLOWER || 0) / P.views * 100 : null;
  const k = [
    ['Vistas', num(P.views), delta(P.views, A.views)],
    ['Cuentas alcanzadas', num(P.reach), ok(P.reach) ? delta(P.reach, A.reach) : 'Instagram no lo da para 90 días'],
    ['Seguidores', (neto > 0 ? '+' : '') + num(neto), ok(nuevos) ? `${num(nuevos)} nuevos, ${num(dejaron || 0)} se fueron` : ''],
    ['Interacciones', num(P.total_interactions), delta(P.total_interactions, A.total_interactions)],
    ['Visitas al perfil', num(P.profile_views), delta(P.profile_views, A.profile_views)],
  ].map(([t, v, d]) => `<div class="kpi"><h3>${t}</h3><div class="v">${v}</div><div class="d">${d || '&nbsp;'}</div></div>`).join('');

  const desde = Date.now() - periodo * 864e5;
  const mejores = D.items.filter(i => i.c !== 'historia' && i.fecha >= desde && i.d.views > 0).sort((a, b) => b.d.views - a.d.views).slice(0, 6);
  const tira = mejores.map((it, i) => `<button class="cuadro" data-abrir="${esc(it.id)}"><div class="ph">${foto(it)}<span class="rk">${i + 1}</span>${it.perf != null && Date.now() - it.fecha > 48 * 36e5 ? `<span class="xn ${it.perf >= 1.25 ? 'bien' : it.perf <= 0.8 ? 'mal' : ''}">${veces(it.perf)}</span>` : ''}</div>
    <b>${num(it.d.views)}</b><span>vistas · ${CLASES[it.c]} del ${fcorta(it.fecha)}</span>
    ${ok(it.d.ret) ? `<div class="barra-r" title="Retención ${dec(it.d.ret, 0)} %"><i style="width:${Math.min(100, it.d.ret)}%"></i></div><span>retención ${dec(it.d.ret, 0)}&nbsp;%</span>` : ''}</button>`).join('');

  const filas = Object.entries(CLASES).filter(([c]) => MED[c].n).map(([c, n]) =>
    `<tr><td>${n}</td><td>${MED[c].n}</td>${['views', 'reach', 'ret', 'salteo', 'interPct', 'shareMil', 'saveMil'].map(k => `<td>${fmt(k, MED[c][k])}</td>`).join('')}</tr>`).join('');

  return `<div class="fila"><div><p class="nota" style="margin:0 0 6px">Números de la cuenta</p><h2 class="titulo" style="margin:0">En ${periodo} días, ${num(P.views)} vistas: ${dec(pctNo, 0)}&nbsp;% de gente que no te sigue</h2></div></div>
   <div class="kpis">${k}</div>
   <h2>Vistas por día, según de dónde salen${info('Siempre muestra 90 días: los días se completan solos hacia atrás. Los anuncios son las vistas pagas que trajo la publicidad.')}</h2>
   <div class="leyenda">${ORIGEN.map(o => `<span><i style="background:var(${o.v})"></i>${o.n}</span>`).join('')}<span><i style="background:var(--c-reel);border-radius:50%;box-shadow:0 0 0 2px #fff,0 0 0 3px var(--regla)"></i>Lo que publicaste ese día (tocá el punto)</span></div>
   <div class="fig" id="g-dias"><svg role="img" aria-label="Vistas por día, apiladas por formato"></svg></div>
   <h2>Lo más visto publicado en estos ${periodo} días</h2>
   ${tira ? `<div class="tira">${tira}</div>` : '<p class="nota">No hubo publicaciones (sin contar historias) en estos días.</p>'}
   <h2>La vara de cada formato${info('La mediana de lo publicado en los últimos 90 días. En Publicaciones, el fondo verde de una celda es que está arriba de esta vara; el rojo, abajo.')}</h2>
   <div class="scroll"><table><thead><tr><th>Formato</th><th>Cuántas</th><th>Vistas</th><th>Alcance</th><th>Retención</th><th>Salteo</th><th>Interacción</th><th>Compart. c/mil</th><th>Guard. c/mil</th></tr></thead><tbody>${filas}</tbody></table></div>`;
}

const ORIGEN = [
  {k: ['REEL'], n: 'Reels', v: '--c-reel'}, {k: ['STORY'], n: 'Historias', v: '--c-historia'},
  {k: ['CAROUSEL_CONTAINER', 'POST'], n: 'Carruseles y fotos', v: '--c-carrusel'}, {k: ['AD'], n: 'Anuncios', v: '--c-anuncio'},
];

function graficoDias() {
  const s = $('#g-dias svg');
  if (!s) return;
  const dias = Object.entries(D.cuenta?.dias || {}).filter(([, v]) => !v.sin_datos).sort(([a], [b]) => a < b ? -1 : 1).slice(-90);
  barrasDia(s, dias.map(([d, v]) => {
    const por = v.views_por_media_product_type || {}, partes = ORIGEN.map(o => o.k.reduce((t, k) => t + (por[k] || 0), 0));
    return {d, partes, total: v.views || 0, tit: `${num(v.views || 0)} vistas — ${ORIGEN.map((g, j) => `${g.n} ${num(partes[j])}`).join(', ')}`};
  }), ORIGEN.map(o => o.v), marcasIG());
}
// barras por día, apiladas. pila: [{d: 'AAAA-MM-DD', partes: [n, ...], total, tit}]; colores: una variable CSS por parte
function barrasDia(s, pila, colores, marcas) {
  const W = s.clientWidth, H = s.clientHeight, izq = 46, abajo = 24, n = pila.length, arriba = marcas ? 30 : 8;
  if (!n || !W) { s.innerHTML = ''; return; }
  const max = Math.max(1, ...pila.map(p => Math.max(p.total || 0, p.partes.reduce((a, b) => a + b, 0))));
  const paso = Math.pow(10, Math.floor(Math.log10(max))), tope = Math.ceil(max / paso) * paso;
  const y = v => (H - abajo) - v / tope * (H - abajo - arriba), bw = (W - izq) / n;
  let o = '';
  for (let i = 0; i <= 2; i++) {
    const v = tope * i / 2;
    o += `<line x1="${izq}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--regla)"/><text x="${izq - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--ink2)">${num(v)}</text>`;
  }
  const cada = Math.max(1, Math.ceil(n / (W < 520 ? 4 : 8)));
  pila.forEach((p, i) => {
    let base = 0;
    const w = Math.min(24, Math.max(1, bw * .76)), x = izq + i * bw + (bw - w) / 2;
    const f = new Date(p.d + 'T12:00:00');
    o += `<g><title>${fcorta(f)}: ${p.tit}</title>`;
    p.partes.forEach((v, j) => { if (v > 0) { o += `<rect x="${x}" y="${y(base + v)}" width="${w}" height="${y(base) - y(base + v)}" fill="var(${colores[j]})"/>`; base += v; } });
    o += `<rect x="${izq + i * bw}" y="0" width="${bw}" height="${H - abajo}" fill="transparent"/></g>`;
    (marcas?.[p.d] || []).slice(0, 2).forEach((k, j) => { o += `<g${k.id ? ` data-abrir="${esc(k.id)}" style="cursor:pointer"` : ''}><title>${esc(k.t)}</title><circle cx="${x + w / 2}" cy="${9 + j * 11}" r="9" fill="transparent"/><circle cx="${x + w / 2}" cy="${9 + j * 11}" r="4.5" fill="var(${k.c})" stroke="#fff" stroke-width="2"/></g>`; });
    if (i % cada === 0) o += `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--ink2)">${fcorta(f)}</text>`;
  });
  s.innerHTML = o;
}
const ro = new ResizeObserver(() => { graficoDias(); graficoLI(); curva(); dispersion(); graficoPub(); graficoSeg(); graficoBloques(); });

// ------------------------------------------------------------------ reels: qué funciona y por qué
// La portada. Cada reel se mide contra lo normal de su formato (perf); los
// patrones comparan los reels que comparten un rasgo contra los que no.
const pct = v => dec(v, 0) + ' %';
const horaAR = d => (d.getUTCHours() + 21) % 24;
const primera = it => (it.caption || '').replace(/@\w+/g, '').trim().split('\n')[0].trim();
// el título: la primera línea del texto (en los trials es el título en pantalla). Si es
// un «comentá…» o está vacío, lo que dice al arrancar.
const dicho = it => { const t = primera(it); return t && !/^\W*(coment|seguime)/i.test(t) ? t : it.habla?.gancho || t; };
const veces = v => `${dec(v, v < 10 ? 1 : 0)}×`;

// Tomás (9-dic): "máximo 90 días", y las conclusiones todas juntas, sin elegir período.
const VENTANA = 90;
function reelsVentana() {
  const desde = Date.now() - VENTANA * 864e5, ya = Date.now() - 48 * 36e5;
  const todos = D.items.filter(i => i.tipo === 'REELS' && i.fecha >= desde).sort((a, b) => b.fecha - a.fecha);
  return {
    todos,
    nuevos: todos.filter(i => i.fecha > ya),
    // menos de 40 vistas: Instagram casi no lo mostró (suele ser contenido repetido); no dice nada del reel
    frenados: todos.filter(i => i.fecha <= ya && !(i.d.views >= 40)),
    lista: todos.filter(i => i.fecha <= ya && i.d.views >= 40 && i.perf != null).sort((a, b) => b.perf - a.perf),
  };
}

// Lo que dice el guion, leído de la transcripción. Whisper se equivoca en
// palabras sueltas, por eso se buscan frases cortas y comunes.
const RX = {
  lista: /\b(primero|los mejores|las mejores|ranking|(dos|tres|cuatro|cinco|seis|siete|\d+) (cosas|pasos|errores|horrores|formas|canales))\b/i,
  caso: /\b(mi cliente|nuestro cliente|vendimos|vendi[oó]|facturad\w*|d[oó]lares|usd)\b/i,
  escena: /\b(son las|che,? tom\w*|mi cliente|te escribe|entra una consulta|imagin[aá]te)\b|\b\d{1,2}[:.]\d{2}\b/i,
  promesa: /\b(qu[eé]date|te cuento|te muestro|te explico|te voy a decir)\b/i,
  fuerte: /\b(mierda|boludos?|carajo|al pedo|pute\w*|cag[aá]\w*|pelotud\w*|quilombo)\b/i,
  ia: /(inteligencia artificial|\bia\b|\bbots?\b|\bagentes?\b)/i,
  portales: /(mercado ?libre|marketplace|portal)/i,
  modelo: /\b(hilux|amarok|corolla|208|bora|gle|ranger|cronos|toyota|mercedes|peugeot|volkswagen|byd|v6)\b/i,
  vende: /\b(clase|coment[aá]|te mando|nuestro agente|lo hacemos)\b/i,
};
const primeras = (t, n) => (t || '').split(/\s+/).slice(0, n).join(' ');

// lo que tiene cada reel, en palabras: de acá salen los patrones
function rasgos(it, vel) {
  const r = {}, h = it.habla, e = it.etq || {}, g = h?.gancho || '', tx = h?.texto || '';
  if (it.largo) r.dur = it.largo < 45 ? 'el reel dura menos de 45 segundos' : it.largo <= 70 ? 'el reel dura entre 45 y 70 segundos' : 'el reel dura más de 70 segundos';
  const hr = horaAR(it.fecha), dia = new Date(it.fecha - 3 * 36e5).getUTCDay();
  r.hora = hr >= 6 && hr < 12 ? 'publicás a la mañana' : hr >= 12 && hr < 19 ? 'publicás a la tarde' : 'publicás a la noche';
  r.dia = dia === 0 || dia === 6 ? 'publicás el fin de semana' : 'publicás entre semana';
  r.cta = /coment[aá]/i.test(it.caption || '') ? 'en el texto pedís que comenten una palabra' : 'en el texto no pedís que comenten';
  if (h) r.voz = ok(h.desde) && h.desde <= 0.6 ? 'hablás desde el primer segundo' : 'tardás en arrancar a hablar';
  if (g) {
    r.preg = /[?¿]/.test(g) ? 'arrancás hablando con una pregunta' : 'arrancás hablando con una afirmación';
    r.num = /\d|%|\b(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|cien|mil|millones?)\b/i.test(g) ? 'decís un número en los primeros 3 segundos' : 'no decís ningún número en los primeros 3 segundos';
    r.cli = /concesionari|agencia|vendedor|due[ñn]o|cliente/i.test(g) ? 'nombrás al concesionario, al dueño o al vendedor en los primeros 3 segundos' : 'no nombrás a quién le hablás en los primeros 3 segundos';
  }
  if (it.c === 'trial') {
    const t = primera(it);
    if (t) {
      r.tpreg = /[?¿]/.test(t) ? 'el título del trial es una pregunta' : 'el título del trial es una afirmación';
      r.tnum = /\d/.test(t) ? 'el título del trial tiene un número' : 'el título del trial no tiene números';
      r.tlargo = t.length > 45 ? 'el título del trial es largo (más de 45 letras)' : 'el título del trial es corto';
    }
  }
  if (tx) {
    r.lista = RX.lista.test(tx) ? 'armás el guion como una lista o un ranking' : 'contás de corrido, sin lista';
    r.caso = RX.caso.test(tx) ? 'mostrás un caso real con resultados' : 'no mostrás un caso real';
    r.escena = RX.escena.test(primeras(tx, 15)) ? 'arrancás con una escena concreta (una hora, un cliente, un mensaje)' : 'arrancás con una idea, sin escena';
    r.promesa = RX.promesa.test(primeras(tx, 40)) ? 'al principio prometés algo («quedate que te cuento»)' : 'no prometés nada al principio';
    r.fuerte = RX.fuerte.test(tx) ? 'usás malas palabras' : 'no usás malas palabras';
    r.ia = RX.ia.test(tx) ? 'hablás de IA, bots o agentes' : 'no hablás de IA';
    r.portales = RX.portales.test(tx) ? 'hablás de Mercado Libre, Marketplace o portales' : 'no hablás de portales';
    r.modelo = RX.modelo.test(tx) ? 'nombrás un auto o una marca concreta' : 'no nombrás ningún auto';
    r.vende = RX.vende.test(tx) ? 'en el video ofrecés algo (una clase, «comentá», «te mando»)' : 'en el video no ofrecés nada';
    r.cifras = (tx.match(/\d+|\b(mil|millones|cien)\b/gi) || []).length >= 4 ? 'das varios números concretos (4 o más)' : 'casi no das números';
  }
  if (ok(h?.pps) && vel) r.vel = h.pps >= vel[1] ? `hablás rápido (más de ${dec(vel[1], 1)} palabras por segundo)` : h.pps <= vel[0] ? `hablás pausado (menos de ${dec(vel[0], 1)} palabras por segundo)` : 'hablás a velocidad media';
  if (e.ropa) r.ropa = `tenés puesta ${e.ropa}`.replace('puesta el ', 'puesto el ');
  if (e.color) r.color = `vestís ${e.color}`;
  if (e.lugar) r.lugar = `grabás ${e.lugar}`;
  if (e.formato) r.formato = e.formato;
  if (e.angulo) r.angulo = `el tema es «${e.angulo}»`;
  return r;
}
const tercios = a => { a = [...a].sort((x, y) => x - y); return a.length >= 6 ? [a[Math.floor(a.length / 3)], a[Math.floor(a.length * 2 / 3)]] : null; };

const CAT = {preg: 'gancho', num: 'gancho', cli: 'gancho', voz: 'gancho', escena: 'gancho', promesa: 'gancho', tpreg: 'gancho', tnum: 'gancho', tlargo: 'gancho',
  lista: 'guion', caso: 'guion', fuerte: 'guion', ia: 'guion', portales: 'guion', modelo: 'guion', vende: 'guion', cifras: 'guion', angulo: 'guion',
  dur: 'ritmo', vel: 'ritmo', ropa: 'imagen', color: 'imagen', lugar: 'imagen', formato: 'imagen', hora: 'publicacion', dia: 'publicacion', cta: 'publicacion'};
const CATN = {gancho: 'El arranque', guion: 'Qué decís en el guion', ritmo: 'Duración y ritmo', imagen: 'Cómo te ves y dónde grabás', publicacion: 'Cuándo y cómo publicás'};

// Las variantes de un video comparten todo menos el título: para los rasgos del
// video cuentan como uno solo, con su mediana. Si no, cuatro variantes de un
// mismo video inventan un patrón.
const DEL_VIDEO = new Set(['dur', 'voz', 'vel', 'ropa', 'color', 'lugar', 'formato', 'angulo', 'lista', 'caso', 'escena', 'promesa', 'fuerte', 'ia', 'portales', 'modelo', 'vende', 'cifras']);
function porVideo(lista, k, f) {
  const u = {};
  for (const i of lista) { const v = f(i); if (ok(v)) (u[DEL_VIDEO.has(k) ? i.grupo || i.id : i.id] ||= []).push(v); }
  return Object.values(u).map(mediana);
}
// Tres varas por rasgo: vistas (contra lo normal de su tipo), cuánta gente pasa
// los 3 primeros segundos y cuánto lo miran, en puntos sobre lo normal de su tipo.
const MEDIDAS = {
  perf: i => i.perf,
  gancho: i => ok(i.d.salteo) && ok(MED[i.c]?.salteo) ? MED[i.c].salteo - i.d.salteo : null,
  ret: i => ok(i.d.ret) && ok(MED[i.c]?.ret) ? i.d.ret - MED[i.c].ret : null,
};
function patrones(lista) {
  const vel = tercios(lista.map(i => i.habla?.pps).filter(ok));
  const R = lista.map(it => [it, rasgos(it, vel)]), out = [];
  for (const k of new Set(R.flatMap(([, r]) => Object.keys(r)))) {
    const con = R.filter(([, r]) => r[k]);
    for (const [met, f] of Object.entries(MEDIDAS)) {
      let mejor = null;
      for (const v of new Set(con.map(([, r]) => r[k]))) {
        const a = con.filter(([, r]) => r[k] === v).map(([i]) => i), b = con.filter(([, r]) => r[k] !== v).map(([i]) => i);
        const pa = porVideo(a, k, f), pb = porVideo(b, k, f);
        if (pa.length < 3 || pb.length < 3) continue;     // con menos de 3 por lado es ruido
        const val = met === 'perf' ? mediana(pa) / mediana(pb) : mediana(pa) - mediana(pb);
        if (met === 'perf' && !(val > 0)) continue;
        const fz = met === 'perf' ? Math.abs(Math.log(val)) : Math.abs(val) / (met === 'gancho' ? 25 : 12), pos = met === 'perf' ? val > 1 : val > 0;
        // entre dos caras casi iguales del mismo rasgo, se cuenta la positiva
        if (!mejor || fz > mejor.fz * 1.1 || (fz > mejor.fz * 0.9 && pos && !mejor.pos)) mejor = {k, v, met, val, fz, pos, a, na: pa.length, nb: pb.length, cat: CAT[k] || 'guion'};
      }
      if (!mejor) continue;
      // Tomás pidió más conclusiones: la vara para mostrar es baja, y cada una dice si es clara o una pista
      const v = mejor.val, chico = Math.min(mejor.na, mejor.nb);
      if (met === 'perf' ? v < 1.15 && v > 0.87 : Math.abs(v) < (met === 'gancho' ? 3 : 2)) continue;
      mejor.clara = chico >= 4 && (met === 'perf' ? v >= 1.4 || v <= 0.7 : Math.abs(v) >= (met === 'gancho' ? 6 : 4));
      out.push(mejor);
    }
  }
  return out.sort((x, y) => y.fz - x.fz);
}
// frases sustantivas: se pueden encadenar con «y» y van después de «te da»
const signo = v => (v > 0 ? '+' : '−') + dec(Math.abs(v), 0);

// Por qué le fue bien o mal a un reel: contra lo normal de su tipo y contra el
// tercio de arriba. Cada cosa lleva un código para después juntarlas.
const GENERAL = {
  'g+': 'el gancho frenó el scroll', 'g-': 'el gancho no frenó el scroll', 'r+': 'lo miraron más tiempo que lo normal', 'r-': 'se fueron antes de tiempo',
  largo: 'eran más largos que tus mejores reels', justo: 'duraban lo justo', lento: 'hablaste más lento que en tus mejores', 's+': 'los compartieron más de lo normal',
  s0: 'nadie los compartió', 'v+': 'los guardaron más de lo normal',
};
function diag(it, lista) {
  const M = MED[it.c] || {}, d = it.d, o = {bien: [], mal: [], probar: [], c: []}, de = it.c === 'trial' ? 'tus trials' : 'tus reels';
  const add = (l, c, t) => { o[l].push(t); if (c) o.c.push(c); };
  const top = lista.filter(i => i.c === it.c).slice(0, Math.max(3, Math.ceil(lista.filter(i => i.c === it.c).length / 3)));
  const durTop = mediana(top.map(i => i.largo).filter(ok)), ppsTop = mediana(top.map(i => i.habla?.pps).filter(ok));
  if (ok(d.salteo) && ok(M.salteo)) {
    const g = 100 - d.salteo, gm = 100 - M.salteo;
    if (g >= gm + 5) add('bien', 'g+', `El arranque frenó: pasó los 3 s el ${pct(g)} (lo normal, ${pct(gm)}).`);
    else if (g <= gm - 5) {
      add('mal', 'g-', `El arranque no frenó: pasó los 3 s el ${pct(g)} (lo normal, ${pct(gm)}).`);
      const mg = top.find(i => i !== it && dicho(i));
      add('probar', '', mg ? `Otro arranque, como el de tu mejor ${it.c === 'trial' ? 'trial' : 'reel'}: «${recorte(dicho(mg), 60)}».` : 'Que en 3 segundos se entienda a quién le hablás.');
    }
  }
  if (ok(d.ret) && ok(M.ret)) {
    if (d.ret >= M.ret * 1.2) add('bien', 'r+', `Lo miraron más: vieron el ${pct(d.ret)} del video (lo normal, ${pct(M.ret)}).`);
    else if (d.ret <= M.ret * 0.8) {
      add('mal', 'r-', `Se fueron antes: vieron el ${pct(d.ret)} del video (lo normal, ${pct(M.ret)}).`);
      add('probar', '', 'Andá al punto en los primeros 10 segundos.');
    }
  }
  if (it.largo && durTop && it.largo > durTop * 1.3) {
    add('mal', 'largo', `Largo: ${dec(it.largo, 0)} s, y ${de} que mejor rinden duran ${dec(durTop, 0)}.`);
    add('probar', '', `Recortalo a ${dec(durTop, 0)} s o menos.`);
  } else if (it.largo && durTop && it.largo <= durTop * 1.1 && d.ret >= (M.ret || 0)) add('bien', 'justo', `Duración justa: ${dec(it.largo, 0)} s.`);
  if (ok(it.habla?.pps) && ok(ppsTop) && it !== top[0] && it.habla.pps < ppsTop * 0.85)
    add('mal', 'lento', `Hablaste lento: ${dec(it.habla.pps, 1)} palabras por segundo contra ${dec(ppsTop, 1)} en tus mejores.`);
  if (ok(d.shareMil) && M.shareMil > 0) {
    if (d.shareMil >= M.shareMil * 1.6 && d.shares >= 2) add('bien', 's+', `Lo compartieron ${num(d.shares)} veces (${dec(d.shareMil / M.shareMil, 1)}× lo normal).`);
    else if (d.shares === 0 && M.shareMil >= 1) add('mal', 's0', 'Nadie lo compartió.');
  }
  if (ok(d.saveMil) && M.saveMil > 0 && d.saveMil >= M.saveMil * 1.6 && d.saved >= 3) add('bien', 'v+', `Lo guardaron ${num(d.saved)} veces.`);
  return o;
}

// el formato siempre con su color, igual en todas las pestañas
const tipoChip = it => `<span class="tipo ${it.c}"><i aria-hidden="true"></i>${CLASES[it.c]}</span>`;
function veredicto(it, E) {
  if (E.nuevos.includes(it)) { const h = Math.max(1, Math.round((Date.now() - it.fecha) / 36e5)); return ['nuevo', `Recién publicado: hace ${h} hora${h > 1 ? 's' : ''}`]; }
  if (E.frenados.includes(it)) return ['frenado', 'Instagram casi no lo mostró'];
  if (it.perf >= 1.25) return ['bien', `Funcionó: ${veces(it.perf)} lo normal`];
  if (it.perf <= 0.8) return ['mal', `No funcionó: ${veces(it.perf)} lo normal`];
  return ['normal', `Normal: ${veces(it.perf)} lo normal`];
}
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;

// la comparación entre reels la usan la portada y el detalle de cada reel
let VC = null;
function comparacion() {
  if (VC?.g !== D.generado) { const E = reelsVentana(), L = E.lista; VC = {g: D.generado, E, P: L.length >= 6 ? patrones(L) : [], vel: tercios(L.map(i => i.habla?.pps).filter(ok))}; }
  return VC;
}

// lo puntual de un reel (qué funcionó, qué no, qué probar): va en su detalle
function analisis(it) {
  const {E, P, vel} = comparacion(), comparable = E.lista.includes(it), [cls, ver] = veredicto(it, E);
  const dg = comparable ? diag(it, E.lista) : {bien: [], mal: [], probar: []};
  // lo general que este reel tiene (o le falta), un rasgo por línea aunque tenga varias varas
  const r = rasgos(it, vel);
  const junta = pos => juntar(P.filter(p => p.pos === pos && r[p.k] === p.v)).slice(0, 2).map(g => { const m = principal(g); return `${cap(g.v)}: suele dar ${CHIP[m.met](m.val)}.`; });
  dg.bien.push(...junta(true)); dg.mal.push(...junta(false));
  if (comparable && it.perf < 1) {
    const falta = P.filter(p => p.pos && r[p.k] && r[p.k] !== p.v);
    const f = ['gancho', 'guion', 'ritmo', 'imagen'].map(c => falta.find(p => p.cat === c)).find(Boolean);
    if (f) dg.probar.push(`Probá esto: ${f.v} (suele dar ${CHIP[f.met](f.val)}).`);
  }
  const sib = it.grupo ? D.items.filter(i => i.grupo === it.grupo && i !== it && i.perf != null).sort((a, b) => b.perf - a.perf) : [];
  const li = a => a.slice(0, 3).map(t => `<li>${esc(t)}</li>`).join('');
  return `<div class="analisis"><p class="arriba">${tipoChip(it)} <span>${it.c === 'trial' ? 'Lo ve solo gente que no te sigue' : 'Sale en tu feed y lo ven tus seguidores'}</span></p>
    <h3 class="gancho">«${esc(dicho(it))}»</h3>
    ${it.habla?.gancho && it.habla.gancho !== dicho(it) ? `<p class="dice">Arranca diciendo: «${esc(it.habla.gancho)}»</p>` : ''}
    <p class="ver ${cls}">${esc(ver)}</p>
    ${dg.bien.length || dg.mal.length ? `<div class="dos">${dg.bien.length ? `<div class="si"><h4>Qué funcionó</h4><ul>${li(dg.bien)}</ul></div>` : ''}${dg.mal.length ? `<div class="no"><h4>Qué no funcionó</h4><ul>${li(dg.mal)}</ul></div>` : ''}</div>`
      : comparable ? '<p class="nota">Anduvo en lo normal en todo.</p>' : ''}
    ${dg.probar.length ? `<div class="probar"><h4>Para mejorar</h4><ul>${li(dg.probar)}</ul></div>` : ''}
    ${it.etq?.nota ? (([a, ...b]) => `<p class="lectura"><b>Lectura del guion.</b> ${esc(a)}${b.length ? ` <details class="mas-l"><summary>Leer más</summary>${esc(b.join(' '))}</details>` : ''}</p>`)(it.etq.nota.match(/[^.!?]+[.!?]*(\s|$)/g).map(x => x.trim())) : ''}
    ${sib.length ? `<div class="hermanos"><h4>El mismo video con otro título</h4>${sib.slice(0, 3).map(s => `<button data-abrir="${esc(s.id)}">«${esc(dicho(s))}» <b>${veces(s.perf)}</b></button>`).join('')}</div>` : ''}</div>`;
}

// la escala de veces: 2× y ½× quedan a la misma distancia del 1×
function escalaVeces(perfs) {
  const L2 = Math.log2(Math.min(8, Math.max(4, ...perfs.map(v => Math.max(v, 1 / v)))));
  const x = v => Math.max(-1, Math.min(1, Math.log2(v) / L2)) * 50;
  const ticks = [1 / 8, 1 / 4, 1 / 2, 1, 2, 4, 8].filter(v => Math.abs(Math.log2(v)) <= L2 + 1e-9);
  const et = v => v >= 1 ? `${v}×` : `${{0.5: '½', 0.25: '¼', 0.125: '⅛'}[v]}×`;
  return {
    eje: `<span class="tr">${ticks.map(v => `<em style="left:${50 + x(v)}%">${et(v)}</em>`).join('')}</span>`,
    barra: v => {
      const w = x(v), bar = w >= 0 ? `left:50%;width:${w}%` : `left:${50 + w}%;width:${-w}%`, lab = w >= 0 ? `left:calc(${50 + w}% + 6px)` : `right:calc(${50 - w}% + 6px)`;
      return `<span class="tr"><i class="${claseVeces(v)}${w < 0 ? ' izq' : ''}" style="${bar}"></i><em style="${lab}">${veces(v)}</em></span>`;
    },
  };
}
// cada reel contra lo normal de su tipo
function barrasPerf(c, E) {
  const l = E.lista.filter(i => i.c === c), fuera = E.todos.filter(i => i.c === c && !E.lista.includes(i));
  if (!l.length) return '<p class="nota">Todavía no hay para comparar.</p>';
  const {eje, barra} = escalaVeces(l.map(i => i.perf));
  const fila = it => `<button class="hb" data-abrir="${esc(it.id)}" title="«${esc(dicho(it))}» · ${veces(it.perf)} lo normal · ${num(it.d.views)} vistas · ${fcorta(it.fecha)}">
      <span class="mini">${foto(it)}</span><span class="q">${esc(recorte(dicho(it), 70))}<small>${fcorta(it.fecha)} · ${num(it.d.views)} vistas</small></span>
      ${barra(it.perf)}</button>`;
  return `<div class="hb eje" aria-hidden="true"><span></span><span></span>${eje}</div>
    <div class="hbs">${l.map(fila).join('')}</div>
    ${fuera.length ? `<p class="nota fuera">Sin comparar todavía (recién publicados o que Instagram casi no mostró): ${minis(fuera)}</p>` : ''}`;
}

// el arranque contra la retención, los dos en puntos sobre lo normal de su tipo
const CUADRANTES = [['Frena y sostiene', 1, 1], ['No frena, pero sostiene', -1, 1], ['Frena, pero no sostiene', 1, -1], ['Ni frena ni sostiene', -1, -1]];
function dispersion() {
  const s = $('#g-disp svg');
  if (!s) return;
  const pts = comparacion().E.lista.filter(i => i.d.tmedio && ok(MEDIDAS.gancho(i)) && ok(MEDIDAS.ret(i))).map(it => ({it, x: MEDIDAS.gancho(it), y: MEDIDAS.ret(it)}));
  const W = s.clientWidth, H = s.clientHeight, m = {l: 44, r: 12, t: 12, b: 34};
  if (!W || !pts.length) { s.innerHTML = ''; return; }
  const redondo = v => { const p = v > 20 ? 10 : 5; return Math.ceil(v / p) * p; };
  const mx = redondo(Math.max(10, ...pts.map(p => Math.abs(p.x)))), my = redondo(Math.max(5, ...pts.map(p => Math.abs(p.y))));
  const X = v => m.l + (v + mx) / (2 * mx) * (W - m.l - m.r), Y = v => m.t + (my - v) / (2 * my) * (H - m.t - m.b);
  const cx = X(0), cy = Y(0);
  let o = `<rect x="${cx}" y="${m.t}" width="${X(mx) - cx}" height="${cy - m.t}" fill="var(--sube-bg)"/><rect x="${m.l}" y="${cy}" width="${cx - m.l}" height="${Y(-my) - cy}" fill="var(--baja-bg)"/>`;
  for (const v of [-mx, -mx / 2, mx / 2, mx]) o += `<line x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}" stroke="var(--regla)"/><text x="${X(v)}" y="${H - m.b + 16}" text-anchor="middle" font-size="12" fill="var(--ink2)">${signo(v)}</text>`;
  for (const v of [-my, -my / 2, my / 2, my]) o += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--regla)"/><text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--ink2)">${signo(v)}</text>`;
  o += `<line x1="${cx}" x2="${cx}" y1="${m.t}" y2="${H - m.b}" stroke="var(--ink3)"/><line x1="${m.l}" x2="${W - m.r}" y1="${cy}" y2="${cy}" stroke="var(--ink3)"/>`;
  o += `<text x="${W - m.r}" y="${H - 4}" text-anchor="end" font-size="12" fill="var(--ink2)">Pasan los 3 s, puntos sobre lo normal →</text>`;
  o += `<text transform="translate(12 ${m.t}) rotate(-90)" text-anchor="end" font-size="12" fill="var(--ink2)">Retención, puntos sobre lo normal →</text>`;
  for (const [n, sx, sy] of CUADRANTES) {
    const k = pts.filter(p => Math.sign(p.x || 1e-9) === sx && Math.sign(p.y || 1e-9) === sy).length;
    o += `<text x="${sx > 0 ? W - m.r - 8 : m.l + 8}" y="${sy > 0 ? m.t + 18 : H - m.b - 10}" text-anchor="${sx > 0 ? 'end' : 'start'}" font-size="13" font-weight="600" fill="var(--ink)">${n} · ${k}</text>`;
  }
  for (const {it, x, y} of pts) o += `<g data-abrir="${esc(it.id)}" style="cursor:pointer"><title>«${dicho(it).replace(/[<&]/g, '')}» · ${CLASES[it.c]} · pasan 3 s ${signo(x)} pts · retención ${signo(y)} pts</title>
    <circle cx="${X(x)}" cy="${Y(y)}" r="12" fill="transparent"/><circle cx="${X(x)}" cy="${Y(y)}" r="5.5" fill="var(--c-${it.c})" stroke="#fff" stroke-width="2"/></g>`;
  s.innerHTML = o;
}

// de rasgo a consejo: [si funciona, si no funciona]. Lo que no está acá usa «más/menos videos en los que…»
const CONSEJO = {
  'el título del trial tiene un número': ['Poné un número en el título del trial', 'Sacá los números del título del trial'],
  'el título del trial no tiene números': ['Títulos de trial sin números', 'Poné un número en el título del trial'],
  'el título del trial es una pregunta': ['Títulos de trial en forma de pregunta', 'Títulos de trial que afirmen, no que pregunten'],
  'el título del trial es una afirmación': ['Títulos de trial que afirmen, no que pregunten', 'Títulos de trial en forma de pregunta'],
  'el título del trial es corto': ['Títulos de trial cortos', 'Títulos de trial más largos'],
  'el título del trial es largo (más de 45 letras)': ['Títulos de trial más largos (más de 45 letras)', 'Títulos de trial cortos'],
  'no nombrás a quién le hablás en los primeros 3 segundos': ['Arrancá por la situación, no nombrando al concesionario', 'Nombrá a quién le hablás en los primeros 3 segundos'],
  'nombrás al concesionario, al dueño o al vendedor en los primeros 3 segundos': ['Nombrá al dueño o al vendedor de entrada', 'Arrancá por la situación, no nombrando al concesionario'],
  'en el video no ofrecés nada': ['No vendas en el video: la oferta, en el texto', 'Ofrecé algo en el video'],
  'en el video ofrecés algo (una clase, «comentá», «te mando»)': ['Ofrecé algo en el video', 'No vendas en el video: la oferta, en el texto'],
  'en el texto pedís que comenten una palabra': ['Pedí que comenten una palabra', 'No pidas que comenten una palabra'],
  'en el texto no pedís que comenten': ['No pidas que comenten una palabra', 'Pedí que comenten una palabra'],
  'el reel dura menos de 45 segundos': ['Menos de 45 segundos', 'Animate a más de 45 segundos'],
  'el reel dura más de 70 segundos': ['Animate a más de 70 segundos', 'No pases los 70 segundos'],
  'es una animación, sin tu cara': ['Más animaciones', 'Menos animaciones sin tu cara'],
  'usás una tabla o gráficos en pantalla': ['Poné una tabla o gráficos en pantalla', 'Sacá las tablas y gráficos'],
  'publicás a la mañana': ['Publicá a la mañana', 'No publiques a la mañana'], 'publicás a la tarde': ['Publicá a la tarde', 'No publiques a la tarde'],
  'publicás a la noche': ['Publicá a la noche', 'No publiques a la noche'], 'publicás el fin de semana': ['Publicá el fin de semana', 'No publiques el fin de semana'],
  'publicás entre semana': ['Publicá entre semana', 'Publicá el fin de semana'],
};
const consejo = p => {
  const c = CONSEJO[p.v]?.[p.pos ? 0 : 1];
  if (c) return c;
  if (p.k === 'ropa') return `${p.pos ? 'Grabá con' : 'No grabes con'} ${p.v.replace(/^tenés puest[oa] /, '')}`;
  if (p.k === 'color') return `${p.pos ? 'Usá' : 'Evitá la'} ${p.v.replace(/^vestís /, '')}`;
  if (p.k === 'lugar') return `${p.pos ? 'Grabá' : 'No grabes'} ${p.v.replace(/^grabás /, '')}`;
  if (p.k === 'angulo') return `${p.pos ? 'Hablá más de' : 'Hablá menos de'} ${p.v.replace(/^el tema es /, '')}`;
  return `${p.pos ? 'Más' : 'Menos'} videos en los que ${p.v}`;
};
// lo que se repite en los reels que no funcionaron, como consejo
const ARREGLO = {
  'g-': 'Cambiá el arranque: que en 3 segundos se entienda de qué va y por qué quedarse',
  'r-': 'Andá al punto antes: lo que promete el arranque, en los primeros 10 segundos',
  largo: 'Recortá: tus reels que mejor rinden son más cortos',
  lento: 'Hablá con más ritmo: en tus mejores hablás más rápido',
  s0: 'Dejá algo que den ganas de mandarle a otro: un dato, una lista, un ejemplo',
};
// un mismo rasgo medido con varias varas (vistas, arranque, retención) es una sola cosa
function juntar(ps) {
  const u = new Map();
  for (const p of ps) {
    const k = `${p.k}|${p.v}|${p.pos}`;
    if (!u.has(k)) u.set(k, {...p, mets: []});
    const g = u.get(k); g.mets.push(p); g.clara ||= p.clara; g.fz = Math.max(g.fz, p.fz);
  }
  return [...u.values()];
}
// el número grande de cada vara: [valor, qué es]
const MET = {
  perf: v => v > 1 ? [veces(v), 'las vistas'] : [`−${pct((1 - v) * 100)}`, 'de vistas'],
  gancho: v => [`${signo(v)} pts`, 'de gente que pasa los 3 s'],
  ret: v => [`${signo(v)} pts`, 'de retención'],
  // LinkedIn
  imp: v => v > 1 ? [veces(v), 'las impresiones'] : [`−${pct((1 - v) * 100)}`, 'de impresiones'],
  visitas: v => v > 1 ? [veces(v), 'las visitas al perfil'] : [`−${pct((1 - v) * 100)}`, 'de visitas al perfil'],
  inter: v => v > 1 ? [veces(v), 'la interacción'] : [`−${pct((1 - v) * 100)}`, 'de interacción'],
};
// manda la vara de las vistas; si no está, la más fuerte
const principal = g => g.mets.find(p => p.met === 'perf') || g.mets.reduce((a, b) => b.fz > a.fz ? b : a);
const chipsMet = (g, m) => g.mets.filter(x => x !== m).map(x => `<span class="cm">${MET[x.met](x.val).join(' ')}</span>`).join('');
const fuerza = clara => clara ? '<span class="fz clara">✓ Clara</span>' : '<span class="fz">Pista</span>';
// «4 trials», «3 reels y 2 trials»
const cuantos = a => { const r = a.filter(i => i.c === 'reel').length, t = a.length - r; return [r && `${r} reel${r > 1 ? 's' : ''}`, t && `${t} trial${t > 1 ? 's' : ''}`].filter(Boolean).join(' y '); };
// contra qué se compara: los rasgos del título solo existen en los trials
const contra = g => g.a.every(i => i.c === 'trial') && /^t(preg|num|largo)$/.test(g.k) ? 'trials' : DEL_VIDEO.has(g.k) ? 'videos' : 'publicaciones';
const recorte = (t, n = 42) => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;

// qué hacer con un reel que funcionó
function consejoPieza(it) {
  const {E, P, vel} = comparacion(), c = diag(it, E.lista).c, r = rasgos(it, vel);
  const p = juntar(P.filter(p => p.pos)).find(p => r[p.k] === p.v);
  if (c.includes('g+')) return `Arrancá el próximo parecido a este: «${recorte(it.c === 'trial' ? dicho(it) : it.habla?.gancho || dicho(it), 60)}»`;
  if (c.includes('r+')) return 'Repetí la estructura: lo miraron más tiempo que a los demás';
  if (c.includes('s+')) return 'Volvé sobre este tema: lo compartieron';
  return p ? consejo(p) : 'Hacé otra versión con otro título';
}

// los números de la cuenta, chicos y siempre con lo que los trajo
const diaAR = d => new Date(d - 3 * 36e5).toISOString().slice(0, 10);
function franja() {
  const [T] = totalIG(periodo);
  if (!T) return '';
  const desde = diaAR(new Date(Date.now() - periodo * 864e5)), dias = Object.entries(D.cuenta.dias || {}).filter(([f]) => f > desde);
  // el día con más de algo y lo que se publicó ese día o el anterior
  const pico = f => {
    let m = null;
    for (const [d, v] of dias) if ((f(v) || 0) > (m?.[1] || 0)) m = [d, f(v)];
    if (!m) return '';
    const ayer = diaAR(new Date(new Date(m[0] + 'T15:00:00Z') - 864e5));
    const it = D.items.filter(i => i.c !== 'historia' && [m[0], ayer].includes(diaAR(i.fecha))).sort((a, b) => (b.d.views || 0) - (a.d.views || 0))[0];
    return `pico el ${fcorta(new Date(m[0] + 'T12:00:00'))}${it ? `, cuando salió «${esc(recorte(dicho(it)))}»` : ''}`;
  };
  const vm = T.views_por_media_product_type || {}, tot = T.views || 1;
  const src = [['reels', vm.REEL], ['historias', vm.STORY], ['anuncios', vm.AD], ['carruseles y fotos', (vm.CAROUSEL_CONTAINER || 0) + (vm.POST || 0)]]
    .filter(([, v]) => v).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, v]) => `${pct(v / tot * 100)} ${n}`).join(', ');
  const ff = T.follows_and_unfollows_por_follow_type || {}, neto = (ff.FOLLOWER || 0) - (ff.NON_FOLLOWER || 0);
  const c = [
    ['Vistas', num(T.views), `${src}`],
    ['Alcance', num(T.reach), pico(v => v.reach)],
    ['Seguidores', (neto > 0 ? '+' : '') + num(neto), pico(v => v.follows_and_unfollows_por_follow_type?.FOLLOWER)],
    ['Interacciones', num(T.total_interactions), pico(v => v.total_interactions)],
    ['Visitas al perfil', num(T.profile_views), pico(v => v.profile_views)],
  ];
  return `<p class="franja-t">La cuenta en los últimos ${periodo} días</p><div class="franja">${c.map(([t, v, s]) => `<div><small>${t}</small><b>${v}</b><span>${s}</span></div>`).join('')}</div>`;
}

function sugerencias(E, P, usados) {
  const L = E.lista, deMejor = a => [...a].sort((x, y) => y.perf - x.perf), dePeor = a => [...a].sort((x, y) => x.perf - y.perf);
  const pats = juntar(P).filter(g => !usados.has(`${g.k}|${g.v}|${g.pos}`)).map(g => {
    const m = principal(g), [big, sub] = MET[m.met](m.val);
    return {tipo: g.pos ? 'si' : 'no', fz: g.clara, t: consejo(g), big, sub, extra: chipsMet(g, m),
      por: `Cuando ${g.v}. Sale de ${g.na} ${contra(g)} así contra ${g.nb} que no.`, ej: g.pos ? deMejor(g.a) : dePeor(g.a)};
  });
  const malos = L.filter(i => i.perf <= 0.8), rep = {};
  for (const it of malos) for (const x of new Set(diag(it, L).c)) if (ARREGLO[x]) (rep[x] ||= []).push(it);
  const reps = Object.entries(rep).filter(([, a]) => a.length >= 2).sort((a, b) => b[1].length - a[1].length)
    .map(([x, a]) => ({tipo: 'mejora', big: `${a.length} de ${malos.length}`, sub: 'de los que no funcionaron', t: ARREGLO[x], por: `En esos reels, ${GENERAL[x]}.`, ej: dePeor(a)}));
  const gu = (D.lecciones?.guion || []).filter(l => l.t).map(l => ({tipo: 'guion', t: l.t, por: l.por, ej: (l.ej || []).map(id => D.items.find(i => i.id === id)).filter(Boolean)}));
  // primero lo más firme; las pistas al final y no todas
  return [...pats.filter(s => s.fz), ...reps, ...gu, ...pats.filter(s => !s.fz).slice(0, 4)];
}

const minis = a => `<span class="minis">${a.slice(0, 5).map(i => `<button class="mini" data-abrir="${esc(i.id)}" aria-label="Ver el ${CLASES[i.c].toLowerCase()} del ${fcorta(i.fecha)}">${foto(i)}</button>`).join('')}</span>`;

// todos los patrones como gráfico de impacto: una fila por patrón, la barra es el efecto
let patMet = 'perf', patFz = 'todas';
const plegadas = new Set();
const CHIP = {perf: v => v > 1 ? `${veces(v)} vistas` : `−${pct((1 - v) * 100)} vistas`, gancho: v => `${signo(v)} pts en 3 s`, ret: v => `${signo(v)} pts retención`};
function patronesG(P, n) {
  const ps = P.filter(p => p.met === patMet && (patFz === 'todas' || (patFz === 'clara') === !!p.clara));
  const mag = p => patMet === 'perf' ? Math.abs(Math.log2(p.val)) : Math.abs(p.val), mx = Math.max(1e-9, ...ps.map(mag));
  const fila = p => {
    const w = mag(p) / mx * 50, bar = p.pos ? `left:50%;width:${w}%` : `left:${50 - w}%;width:${w}%`;
    return `<div class="pr"><span class="pn">Cuando ${esc(p.v)}<small>${p.na} ${contra({...p, a: p.a})} así contra ${p.nb} que no</small></span>
      <span class="tr2" aria-hidden="true"><i class="${p.pos ? 'bien' : 'mal izq'}" style="${bar}"></i></span>
      <span class="cm ${p.pos ? '' : 'neg'}">${CHIP[p.met](p.val)}</span>${fuerza(p.clara)}${minis([...p.a].sort((x, y) => p.pos ? y.perf - x.perf : x.perf - y.perf).slice(0, 3))}</div>`;
  };
  const porCat = Object.keys(CATN).map(c => [c, ps.filter(p => p.cat === c).sort((a, b) => mag(b) - mag(a))]).filter(([, l]) => l.length);
  const seg = (attr, cur, ops, nom) => `<div class="seg" role="group" aria-label="${nom}">${ops.map(([k, t]) => `<button data-${attr}="${k}" aria-pressed="${k === cur}">${t}</button>`).join('')}</div>`;
  return `<h2>Todos los patrones${info(`Lo que se repite al comparar tus últimos ${n} reels entre sí. Cada barra es cuánto cambia el resultado cuando el reel tiene eso: verde a la derecha suma, rojo a la izquierda resta.`)}</h2>
    <div class="herr filtros">${seg('pm', patMet, [['perf', 'Vistas'], ['gancho', 'Pasan los 3 s'], ['ret', 'Retención']], 'Métrica')}${seg('pf', patFz, [['todas', 'Todas'], ['clara', 'Claras'], ['pista', 'Pistas']], 'Fuerza')}</div>
    ${porCat.map(([c, l]) => `<details class="cat" data-cat="${c}"${plegadas.has(c) ? '' : ' open'}><summary>${CATN[c]} <small>${l.length}</small></summary><div class="prs">${l.map(fila).join('')}</div></details>`).join('')
      || '<p class="nota">Nada con este filtro.</p>'}`;
}

// las 4 métricas grandes de una publicación, cada una contra lo normal de su formato (la raya)
function cuatro(it) {
  const sinT = it.tipo === 'REELS' && !it.d.tmedio, M = MED[it.c] || {};
  const G4 = it.tipo === 'REELS' ? [['views', 'Vistas'], ['pasan', 'Pasan los 3 s'], ['ret', 'Retención'], ['shares', 'Compartidos']]
    : it.c === 'historia' ? [['views', 'Vistas'], ['reach', 'Alcance'], ['replies', 'Respuestas'], ['shares', 'Compartidos']]
    : [['views', 'Vistas'], ['reach', 'Alcance'], ['interPct', 'Interacción'], ['saved', 'Guardados']];
  return [G4, G4.map(([k, n]) => {
    const v = k === 'pasan' ? (ok(it.d.salteo) && !sinT ? 100 - it.d.salteo : null) : k === 'ret' && sinT ? null : it.d[k];
    const md = k === 'pasan' ? (ok(M.salteo) ? 100 - M.salteo : null) : M[k], r = ok(v) && md && M.n >= 5 ? v / md : null;
    const cls = r == null ? '' : r >= 1.25 ? 'bien' : r <= 0.8 ? 'mal' : 'normal';
    return `<div class="g4"><small>${n}</small><b>${k === 'pasan' ? (ok(v) ? pct(v) : '–') : fmt(k, v)}</b>${r != null ? `<span class="mb" title="La raya es lo normal de su formato"><i class="${cls}" style="width:${Math.min(100, r * 50)}%"></i><u></u></span>
      <em>${veces(r)} lo normal</em>` : '<em>sin comparar</em>'}</div>`;
  }).join('')];
}

// ------------------------------------------------------------------ la primera pantalla: un bloque por formato
// gráficos a la izquierda, el video vertical pasando solo a la derecha y abajo qué hacer, con sus números
const BLOQUES = [['reel', 'Reels', 'Salen en tu feed y los ven tus seguidores'], ['trial', 'Trials', 'Los ve solo gente que no te sigue']];
const claseVeces = v => v >= 1.25 ? 'bien' : v <= 0.8 ? 'mal' : 'normal';

// lo que funcionó en este formato: primero los patrones claros, después el que más rindió, después las pistas
function deFormato(c, E, P) {
  const pats = juntar(P.filter(p => p.pos)).filter(g => g.a.filter(i => i.c === c).length * 2 > g.a.length).sort((x, y) => (y.clara - x.clara) || (y.fz - x.fz));
  const pieza = E.lista.find(i => i.c === c && i.perf >= 1.25);
  return [...pats.filter(g => g.clara).map(g => ({g})), ...(pieza ? [{it: pieza}] : []), ...pats.filter(g => !g.clara).map(g => ({g}))].slice(0, 3);
}
function tarjetaBq({g, it}) {
  if (g) {
    const m = principal(g), [v, que] = MET[m.met](m.val), x = chipsMet(g, m);
    return `<article class="sug si"><p class="eti"><span>Patrón</span>${fuerza(g.clara)}</p><p class="big"><b>${v}</b><span>${que}</span></p>${x ? `<p class="cms">${x}</p>` : ''}
      <h3>${esc(consejo(g))}</h3><p>${cap(cuantos(g.a))} con esto, contra ${g.nb} ${contra(g)} sin esto.</p>${minis([...g.a].sort((a, b) => b.perf - a.perf))}</article>`;
  }
  return `<article class="sug si"><p class="eti"><span>El que más rindió</span></p><p class="big"><b>${veces(it.perf)}</b><span>lo normal</span></p>
    <h3>${esc(consejoPieza(it).split(':')[0])}</h3><p>«${esc(recorte(dicho(it), 70))}», ${num(it.d.views)} vistas.</p>${minis([it])}</article>`;
}

// los números de la izquierda son los del video que está pasando a la derecha: cambian con él
function statsReel(it, E, j) {
  const [cls] = veredicto(it, E), dg = diag(it, E.lista);
  return `<div class="bq-st${j ? '' : ' on'}" data-id="${esc(it.id)}">
    <div class="bq-hero"><b class="${cls}">${veces(it.perf)}</b><div><span>lo normal de un ${it.c === 'trial' ? 'trial' : 'reel'}</span><p>«${esc(recorte(dicho(it), 90))}» · ${fcorta(it.fecha)}</p><button class="bq-ver" data-abrir="${esc(it.id)}">Ver el análisis completo →</button></div></div>
    <div class="g4s">${cuatro(it)[1]}</div>
    ${dg.bien[0] || dg.mal[0] ? `<ul class="bq-dg">${dg.bien[0] ? `<li class="si">${esc(dg.bien[0])}</li>` : ''}${dg.mal[0] ? `<li class="no">${esc(dg.mal[0])}</li>` : ''}</ul>` : ''}</div>`;
}
function statsBq(c, E) {
  const l = E.lista.filter(i => i.c === c);
  if (!l.length) return '<p class="nota">Todavía no hay para comparar.</p>';
  return `<div class="bq-sts" aria-live="polite">${l.slice(0, 10).map((it, j) => statsReel(it, E, j)).join('')}</div>
    <div class="bq-fig-h"><span>Cada ${c === 'trial' ? 'trial' : 'reel'} contra lo normal, en orden de fecha${info('Arriba de la raya del 1× rindió más que lo normal de su tipo; abajo, menos. El que está pasando a la derecha queda marcado. Tocá una barra para ver su análisis.')}</span></div>
    <div class="fig bq-fig" id="g-bq-${c}"><svg role="img" aria-label="Cada ${c} contra lo normal, en orden de fecha"></svg></div>`;
}

// el video vertical que pasa solo: de los que más rindieron a los que menos
function slideBq(it, on) {
  const st = (n, v) => `<span><small>${n}</small>${v}</span>`;
  return `<button class="bq-slide${on ? ' on' : ''}" data-elegir="${it.c}" data-id="${esc(it.id)}"${on ? '' : ' tabindex="-1"'} aria-label="«${esc(dicho(it))}». Tocá para elegir entre todos tus ${PLURAL[it.c].toLowerCase()}">
      <span class="ph">${foto(it)}</span><span class="ov"><em class="${claseVeces(it.perf)}">${veces(it.perf)} lo normal</em><b>«${esc(recorte(dicho(it), 80))}»</b>
      <span class="st">${st('Vistas', num(it.d.views))}${st('Pasan 3 s', ok(it.d.salteo) ? pct(100 - it.d.salteo) : '–')}${st('Retención', ok(it.d.ret) ? pct(it.d.ret) : '–')}</span></span></button>`;
}
function videoBq(c, E) {
  const l = E.lista.filter(i => i.c === c).slice(0, 10);
  if (!l.length) return '';
  return `<div class="bq-video" data-c="${c}" data-i="0" role="region" aria-roledescription="carrusel" aria-label="${c === 'trial' ? 'Trials' : 'Reels'}, de los que más rindieron a los que menos">
    <div class="seg-p" aria-hidden="true">${l.map((_, j) => `<i${j ? '' : ' class="act"'}></i>`).join('')}</div>
    <button class="bq-todos" data-elegir="${c}">Todos los ${PLURAL[c].toLowerCase()} ▾</button>
    ${l.map((it, j) => slideBq(it, !j)).join('')}
    <button class="bq-flecha izq" data-pasar="-1" aria-label="Anterior">‹</button><button class="bq-flecha der" data-pasar="1" aria-label="Siguiente">›</button></div>`;
}
function pasar(v, d) {
  const sl = [...(v?.querySelectorAll('.bq-slide') || [])], n = sl.length;
  if (n < 2) return;
  const i = ((+v.dataset.i + d) % n + n) % n;
  v.dataset.i = i;
  sl.forEach((s, j) => { s.classList.toggle('on', j === i); s.tabIndex = j === i ? 0 : -1; });
  v.querySelectorAll('.seg-p i').forEach((s, j) => { s.className = j < i ? 'lleno' : j === i ? 'act' : ''; });
  marcarActual();
}
// los números y la barra del gráfico del video que está pasando
function marcarActual() {
  for (const v of document.querySelectorAll('.bq-video')) {
    const id = v.querySelector('.bq-slide.on')?.dataset.id, f = $(`#g-bq-${v.dataset.c}`);
    for (const st of v.closest('.bloque')?.querySelectorAll('.bq-st') || []) st.classList.toggle('on', st.dataset.id === id);
    if (!f) continue;
    let hay = false;
    for (const g of f.querySelectorAll('[data-col]')) hay = g.classList.toggle('on', g.dataset.col === id) || hay;
    f.classList.toggle('sel', hay);
  }
}
// una barra vertical desde la base hasta y1, con la punta redondeada
const barraV = (x, w, y0, y1) => { const r = Math.min(4, w / 2, Math.abs(y1 - y0)), s = y1 < y0 ? 1 : -1; return `M${x},${y0}V${y1 + s * r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + s * r}V${y0}Z`; };
function graficoBloques() {
  const {E} = comparacion();
  for (const [c] of BLOQUES) {
    const s = $(`#g-bq-${c} svg`);
    if (!s) continue;
    const l = E.lista.filter(i => i.c === c).sort((a, b) => a.fecha - b.fecha), W = s.clientWidth, H = s.clientHeight, izq = 34, abajo = 22, arriba = 8;
    if (!W || !l.length) { s.innerHTML = ''; continue; }
    const tope = Math.min(3, Math.max(1, 1.05 * Math.max(...l.map(i => Math.abs(Math.log2(i.perf)))))), h2 = (H - arriba - abajo) / 2, y0 = arriba + h2;
    const y = v => y0 - Math.max(-1, Math.min(1, Math.log2(v) / tope)) * h2, bw = (W - izq) / l.length, w = Math.min(22, Math.max(3, bw * .62));
    let o = '';
    for (let k = -Math.floor(tope); k <= Math.floor(tope); k++) {
      const yy = y(2 ** k), et = k >= 0 ? `${2 ** k}×` : `${['½', '¼', '⅛'][-k - 1]}×`;
      o += `<line x1="${izq}" x2="${W}" y1="${yy}" y2="${yy}" stroke="${k ? 'var(--regla)' : 'var(--ink3)'}"/><text x="${izq - 6}" y="${yy + 4}" text-anchor="end" font-size="11.5" fill="var(--ink2)">${et}</text>`;
    }
    const cada = Math.max(1, Math.ceil(l.length / (W < 520 ? 4 : 7)));
    let ult = '';
    l.forEach((it, i) => {
      const x = izq + i * bw + (bw - w) / 2, y1 = y(it.perf), y1b = Math.abs(y1 - y0) < 3 ? y0 - 3 : y1;
      o += `<g data-col="${esc(it.id)}" data-abrir="${esc(it.id)}" style="cursor:pointer"><title>«${dicho(it).replace(/[<&]/g, '')}» · ${veces(it.perf)} lo normal · ${num(it.d.views)} vistas · ${fcorta(it.fecha)}</title>
        <rect x="${izq + i * bw}" y="${arriba}" width="${bw}" height="${H - arriba - abajo}" fill="transparent"/><path class="${claseVeces(it.perf)}" d="${barraV(x, w, y0, y1b)}"/></g>`;
      if (i % cada === 0 && fcorta(it.fecha) !== ult) { ult = fcorta(it.fecha); o += `<text x="${x + w / 2}" y="${H - 5}" text-anchor="middle" font-size="11.5" fill="var(--ink2)">${ult}</text>`; }
    });
    s.innerHTML = o;
  }
  marcarActual();
}
function bloque([c, t, sub], E, sugs) {
  return `<section class="bloque" aria-label="${t}"><header>${tipoChip({c})}<h2>${t}</h2><p>${sub} · 1× = ${num(MED[c]?.views)} vistas</p></header>
    <div class="bq-grid"><div class="bq-stats">${statsBq(c, E)}</div>${videoBq(c, E)}</div>
    ${sugs.length ? `<h3 class="bq-t">Qué hacer en el próximo ${c === 'trial' ? 'trial' : 'reel'}</h3><div class="sugs-g">${sugs.map(tarjetaBq).join('')}</div>` : ''}</section>`;
}

function resumenIG() {
  const {E, P} = comparacion(), L = E.lista;
  if (!E.todos.length) return '<h2 class="titulo">Todavía no hay reels para comparar</h2>';
  const por = BLOQUES.map(([c]) => deFormato(c, E, P));
  const S = sugerencias(E, P, new Set(por.flat().filter(x => x.g).map(({g}) => `${g.k}|${g.v}|${g.pos}`))), ETI = {si: 'Funciona', no: 'No funciona', mejora: 'En los que fallaron', guion: 'Del guion'};
  const sugs = S.length ? `<h2>Te sugiero</h2><p class="nota">Lo que más se repite en lo que funcionó y en lo que no. Tocá una miniatura para ver ese reel.</p>
    <div class="sugs-g">${S.map(s => `<article class="sug ${s.tipo}"><p class="eti"><span>${ETI[s.tipo]}</span>${s.tipo === 'si' || s.tipo === 'no' ? fuerza(s.fz) : ''}</p>
      ${s.big ? `<p class="big"><b>${s.big}</b><span>${s.sub}</span></p>${s.extra ? `<p class="cms">${s.extra}</p>` : ''}` : ''}
      <h3>${esc(s.t)}</h3><p>${esc(s.por)}</p>${s.ej.length ? minis(s.ej) : ''}</article>`).join('')}</div>
    <p class="nota">${fuerza(true)}${info('Clara: diferencia grande y al menos 4 videos por lado.')} ${fuerza(false)}${info('Pista: vale probarlo, todavía no alcanza para asegurarlo.')}</p>` : '';

  return `<p class="sobre">Instagram · reels y trials</p><h2 class="titulo" style="margin:0">Lo que está funcionando</h2>
    <p class="bajada">Reels arriba y trials abajo: cómo rindieron, el video de cada uno pasando solo y qué hacer en el próximo.</p>
    ${BLOQUES.map((b, i) => bloque(b, E, por[i])).join('')}
    ${franja()}${sugs}
    <h2>Reel por reel${info('Cada uno contra lo normal de su tipo: a la derecha del 1× rindió más, a la izquierda menos. Tocá cualquiera para ver su análisis.')}</h2>
    <div class="leyenda"><span><i style="background:var(--bien)"></i>Funcionó (1,25× o más)</span><span><i style="background:var(--normal)"></i>Normal</span><span><i style="background:var(--mal)"></i>No funcionó (0,8× o menos)</span></div>
    <div class="paneles">${[['reel', 'Reels', 'Salen en tu feed'], ['trial', 'Trials', 'Los ve solo gente que no te sigue']].map(([c, t, sub]) => `<section class="panel-g" aria-label="${t}">
      <h3>${tipoChip({c})} ${t}</h3><p class="nota">${sub}. 1× = ${num(MED[c]?.views)} vistas.</p>${barrasPerf(c, E)}</section>`).join('')}</div>
    <h2>El arranque y la retención${info('Cada punto es un reel. A la derecha, más gente que lo normal pasó los 3 primeros segundos (el gancho frena); arriba, lo miraron más tiempo que lo normal (sostiene).')}</h2>
    <div class="leyenda"><span><i style="background:var(--c-reel);border-radius:50%"></i>Reel</span><span><i style="background:var(--c-trial);border-radius:50%"></i>Trial</span></div>
    <div class="fig disp" id="g-disp"><svg role="img" aria-label="Dispersión: gente que pasa los 3 segundos contra retención, cada reel en puntos sobre lo normal"></svg></div>
    ${P.length ? patronesG(P, L.length) : ''}${liMini()}`;
}

// LinkedIn va abajo y chico: el resumen es de Instagram
function liMini() {
  const L = D.linkedin;
  if (!L) return '';
  const imp = Object.entries(L.dias).sort(([a], [b]) => a < b ? -1 : 1).slice(-7).reduce((s, [, v]) => s + (v[0] || 0), 0);
  const ult = [...L.posts].sort((a, b) => b.f - a.f)[0];
  return `<section class="li-mini"><h2>LinkedIn</h2><p>${num(L.seguidores)} seguidores · ${num(imp)} impresiones en la última semana${ult ? ` · última publicación el ${fcorta(ult.f)}` : ''}. <a href="#li/resumen">Ver qué funciona en LinkedIn →</a></p>${avisoLI()}</section>`;
}

// LinkedIn por API desde el 10-dic: que se vea si falló, si el permiso vence o si falta el export con lo publicado
function avisoLI() {
  const L = D.linkedin, a = L?.api;
  if (!a) return '';
  const f = d => new Date(d + 'T12:00:00'), faltan = (f(a.vence) - Date.now()) / 864e5, m = [];
  if (a.error) m.push(`LinkedIn no se pudo actualizar${a.medido ? `: los números son del ${fcorta(f(a.medido))}` : ''}. <small>${esc(a.error)}</small>`);
  if (faltan < 30) m.push(`El permiso de LinkedIn ${faltan < 0 ? 'venció' : 'vence'} el ${fcorta(f(a.vence))}${faltan < 0 ? ' y dejó de actualizarse' : ''}. Pedile a Claude que lo renueve: vos solo tocás «Allow».`);
  if ((Date.now() - f(L.export_hasta)) / 864e5 > 10) m.push(`El último export de LinkedIn es del ${fcorta(f(L.export_hasta))}: lo publicado después no aparece. Subí uno nuevo a contenido/linkedin/.`);
  return m.length ? `<div class="aviso-li" role="alert">${m.map(x => `<p>${x}</p>`).join('')}</div>` : '';
}

// ------------------------------------------------------------------ publicaciones
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function lista() {
  const q = norm(busca);
  let a = D.items.filter(i => (filtro === 'todas' || i.c === filtro) && (!q || norm(i.caption + ' ' + (i.guion || '')).includes(q)));
  const k = orden.k, s = orden.asc ? 1 : -1;
  a.sort((x, y) => {
    const vx = k === 'publicado' ? x.fecha : x.d[k], vy = k === 'publicado' ? y.fecha : y.d[k];
    if (!ok(+vx)) return 1;
    if (!ok(+vy)) return -1;
    return (vx - vy) * s;
  });
  return a;
}

// fondo de celda según qué tan lejos está de lo normal: verde arriba, rojo abajo, más fuerte cuanto más lejos
function calor(v, md, menos) {
  if (!ok(v) || !md) return '';
  const r = v > 0 ? (menos ? md / v : v / md) : (menos ? 4 : 1 / 4), a = Math.min(1, Math.abs(Math.log2(Math.max(r, 1 / 4))) / 2);
  return a < 0.16 ? '' : ` style="background:rgb(${r > 1 ? '47 125 92' : '180 68 60'} / ${(0.07 + a * 0.33).toFixed(2)})"`;
}
// la barrita dentro de la celda de vistas o impresiones, del color de su formato
const barrita = (v, max, color) => ok(v) && max ? `<span class="bt"><i style="width:${Math.max(2, v / max * 100)}%;background:var(${color})"></i></span>` : '';
let vistaPub = 'tabla';

function publicaciones() {
  const cuenta = c => D.items.filter(i => c === 'todas' || i.c === c).length;
  const chips = ['todas', ...Object.keys(CLASES)].filter(c => cuenta(c)).map(c =>
    `<button data-f="${c}" aria-pressed="${c === filtro}">${c === 'todas' ? 'Todas' : `<i class="pt" style="background:var(--c-${c})"></i>${PLURAL[c]}`} · ${cuenta(c)}</button>`).join('');
  const th = (k, n) => `<th${orden.k === k ? ` aria-sort="${orden.asc ? 'ascending' : 'descending'}"` : ''}><button data-o="${k}">${n}${orden.k === k ? (orden.asc ? ' ↑' : ' ↓') : ''}</button></th>`;
  const todas = lista(), vis = todas.slice(0, limite), mxv = Math.max(0, ...vis.map(i => i.d.views || 0));
  const filas = vis.map(it => {
    const M = MED[it.c] || {}, comp = M.n >= 5;
    return `<tr tabindex="0" data-abrir="${esc(it.id)}"><td><div class="pub"><span class="mini">${foto(it)}</span><div>${fcorta(it.fecha)} ${it.fecha.getFullYear() !== new Date().getFullYear() ? it.fecha.getFullYear() : ''}<small>${tipoChip(it)}${it.vencida ? ' vencida' : ''}</small></div></div></td>
      <td class="txt"><div>${esc(dicho(it) || (it.guion || '').split('\n')[0])}</div></td>
      ${Object.keys(COLS).map(k => `<td${comp ? calor(it.d[k], M[k], COLS[k].menos) : ''}>${fmt(k, it.d[k])}${k === 'views' ? barrita(it.d.views, mxv, `--c-${it.c}`) : ''}</td>`).join('')}</tr>`;
  }).join('');
  const feed = vis.map(it => `<button class="fd" data-abrir="${esc(it.id)}" title="${esc(dicho(it))}"><span class="ph">${foto(it)}</span><span class="ov">${tipoChip(it)}
    <b>${num(it.d.views)}</b>${it.perf != null && Date.now() - it.fecha > 48 * 36e5 ? `<em class="${it.perf >= 1.25 ? 'bien' : it.perf <= 0.8 ? 'mal' : ''}">${veces(it.perf)}</em>` : ''}</span></button>`).join('');
  return `<h2 class="titulo" style="margin:0">Todo lo publicado${info(`Cada barra es una publicación de los últimos ${periodo} días, del color de su formato. La raya es la mediana de lo que se ve. Tocá una barra para ver el detalle.`)}</h2>
   <div class="herr"><div class="chips fila" role="group" aria-label="Formato">${chips}</div></div>
   <div class="fig" id="g-pub"><svg role="img" aria-label="Vistas de cada publicación en el tiempo, por formato"></svg></div>
   <div class="herr"><div class="seg" role="group" aria-label="Cómo verlas" style="margin-left:0">${[['tabla', 'Tabla'], ['grilla', 'Grilla']].map(([k, n]) => `<button data-vp="${k}" aria-pressed="${k === vistaPub}">${n}</button>`).join('')}</div>
    <input type="search" id="busca" placeholder="Buscar en el texto o el guion" value="${esc(busca)}" aria-label="Buscar"></div>
   ${vistaPub === 'grilla' ? `<div class="feed">${feed || '<p class="nota">Nada coincide con el filtro.</p>'}</div>`
   : `<p class="nota">Tocá una fila para ver el detalle.${info('El fondo dice qué tan lejos está de la mediana de su formato: verde arriba, rojo abajo, más fuerte cuanto más lejos (en el salteo, al revés).')}</p>
   <div class="scroll tabla"><table><thead><tr>${th('publicado', 'Publicación')}<th class="txt">Texto</th>${Object.entries(COLS).map(([k, c]) => th(k, c.n)).join('')}</tr></thead>
   <tbody>${filas || `<tr><td colspan="10">Nada coincide con el filtro.</td></tr>`}</tbody></table></div>`}
   ${todas.length > limite ? `<button class="mas" id="mas">Ver ${Math.min(150, todas.length - limite)} más (${todas.length - limite} sin mostrar)</button>` : ''}
   <details><summary>Qué mide cada número</summary><dl class="def">${Object.values(COLS).map(c => `<dt>${c.n}</dt><dd>${esc(c.a)}</dd>`).join('')}
    <dt>Vistas por persona</dt><dd>Vistas sobre alcance: cuántas veces lo vio cada uno.</dd>
    <dt>Lo que no existe</dt><dd>Instagram no dice cuántos seguidores trajo un reel, ni el porcentaje de no seguidores de cada publicación: eso solo lo da para la cuenta entera (en Cuenta).</dd></dl></details>`;
}

// una barra por publicación, en orden de fecha, con la mediana de lo que se ve
function graficoPub() {
  const s = $('#g-pub svg');
  if (!s) return;
  const desde = Date.now() - periodo * 864e5;
  const a = D.items.filter(i => (filtro === 'todas' || i.c === filtro) && i.fecha >= desde && ok(i.d.views)).sort((x, y) => x.fecha - y.fecha);
  const W = s.clientWidth, H = s.clientHeight, izq = 46, abajo = 24;
  if (!W) return;
  if (!a.length) { s.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="14" fill="var(--ink2)">Nada publicado en estos días con este filtro.</text>`; return; }
  const max = Math.max(1, ...a.map(i => i.d.views)), paso = Math.pow(10, Math.floor(Math.log10(max))), tope = Math.ceil(max / paso) * paso;
  const y = v => (H - abajo) - v / tope * (H - abajo - 8), bw = (W - izq) / a.length, w = Math.min(24, Math.max(2, bw - 2)), md = mediana(a.map(i => i.d.views));
  let o = '';
  for (let i = 0; i <= 2; i++) { const v = tope * i / 2; o += `<line x1="${izq}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--regla)"/><text x="${izq - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--ink2)">${num(v)}</text>`; }
  const cada = Math.max(1, Math.ceil(a.length / (W < 520 ? 4 : 8)));
  a.forEach((it, i) => {
    const x = izq + i * bw + (bw - w) / 2, h = Math.max(1, y(0) - y(it.d.views));
    o += `<g data-abrir="${esc(it.id)}" style="cursor:pointer"><title>${fcorta(it.fecha)} · ${CLASES[it.c]} · ${num(it.d.views)} vistas · ${dicho(it).replace(/[<&]/g, '')}</title>
      <rect x="${izq + i * bw}" y="0" width="${bw}" height="${H - abajo}" fill="transparent"/><rect x="${x}" y="${y(0) - h}" width="${w}" height="${h}" rx="${Math.min(3, w / 2)}" fill="var(--c-${it.c})"/></g>`;
    if (i % cada === 0) o += `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--ink2)">${fcorta(it.fecha)}</text>`;
  });
  o += `<line x1="${izq}" x2="${W}" y1="${y(md)}" y2="${y(md)}" stroke="var(--ink)" stroke-width="1.5"/><text x="${W - 4}" y="${y(md) - 6}" text-anchor="end" font-size="12" font-weight="600" fill="var(--ink)">mediana ${num(md)}</text>`;
  s.innerHTML = o;
}

// ------------------------------------------------------------------ detalle
let abierto = null;
function detalle(id) {
  const it = D.items.find(i => i.id === id);
  if (!it) return;
  abierto = it;
  const claves = it.c === 'historia' ? ['views', 'reach', 'replies', 'shares', 'perfil', 'follows']
    : it.tipo === 'REELS' ? ['views', 'reach', 'ret', 'salteo', 'tmedio', 'horas', 'likes', 'comments', 'shares', 'saved', 'interPct', 'shareMil', 'saveMil', 'porPersona']
    : ['views', 'reach', 'likes', 'comments', 'shares', 'saved', 'interPct', 'perfil', 'follows', 'porPersona'];
  // arriba, 4 grandes contra lo normal de su formato; el resto, en «más métricas»
  const [G4, grandes] = cuatro(it);
  const met = claves.filter(k => !G4.some(([g]) => g === k || (g === 'pasan' && k === 'salteo'))).map(k => {
    const md = MED[it.c]?.[k], v = it.d[k], n = nivel(it, k);
    const vs = ok(v) && ok(md) && md && MED[it.c].n >= 5 ? `<em class="${n === 'alto' ? 'sube' : n === 'bajo' ? 'baja' : ''}">${dec(v / md, 1)} × la mediana</em>` : '';
    return `<div><small>${COLS[k]?.n || EXTRA[k][0]}</small><b>${fmt(k, v)}</b>${vs}</div>`;
  }).join('');
  const nav = (it.medidas || []).at(-1)?.navegacion;
  const navTxt = nav ? `<h3 style="margin-top:20px">Cómo se movieron en la historia</h3><div class="met">${[['tap_forward', 'Adelantaron'], ['tap_back', 'Volvieron'], ['tap_exit', 'Salieron'], ['swipe_forward', 'Pasaron a otra cuenta']].map(([k, n]) => `<div><small>${n}</small><b>${num(nav[k])}</b></div>`).join('')}</div>` : '';
  const chips = [CLASES[it.c], it.formato_ed, it.angulo, it.etq?.ropa, it.etq?.lugar, it.largo ? `${dec(it.largo, 0)} s` : '', it.slides ? `${it.slides} slides` : '', it.vencida ? 'vencida' : '']
    .filter(Boolean).map(c => `<span class="chip${c === 'Trial' ? ' t' : ''}">${esc(c)}</span>`).join('');
  const link = /^https:\/\//.test(it.link || '') ? `<p><a href="${esc(it.link)}" target="_blank" rel="noopener">Abrir en Instagram</a></p>` : '';
  $('#detalle').innerHTML = `<button class="cerrar" id="cerrar" aria-label="Cerrar">×</button>
   <div class="cab"><div class="ph">${foto(it)}</div><div><h2 style="margin:0">${CLASES[it.c]} del ${flarga(it.fecha)}</h2><p>${chips}</p>${link}
    <p class="nota">Medido por última vez el ${flarga(new Date(it.revisado || D.generado))}.</p></div></div>
   <div class="g4s">${grandes}</div>
   ${it.tipo === 'REELS' && (it.perf != null || comparacion().E.todos.includes(it)) ? analisis(it) : ''}
   <details class="mas-m"><summary>Más métricas</summary><div class="met">${met}</div>${navTxt}</details>
   ${it.habla?.texto ? `<h3>Lo que dice</h3><p class="nota">${num(it.habla.palabras)} palabras, ${dec(it.habla.pps, 1)} por segundo. Marcado: los 3 primeros segundos.</p><p class="texto"><mark>${esc(it.habla.gancho)}</mark>${esc(it.habla.texto.slice(it.habla.gancho.length))}</p>` : ''}
   <h3>Cómo crecieron las vistas</h3>${(it.medidas || []).length > 1 ? '<div class="curva" id="curva"><svg role="img" aria-label="Vistas acumuladas desde que se publicó"></svg></div>'
     : '<p class="nota">Todavía hay una sola medición. La curva se arma sola: cada 4 horas los primeros 3 días, después una vez por día y más adelante una por semana. Lo publicado antes del 9 de diciembre de 2026 se empezó a medir ese día.</p>'}
   ${it.caption ? `<h3>Texto</h3><p class="texto">${esc(it.caption)}</p>` : ''}
   ${it.guion && !it.habla ? `<h3>Guion</h3><p class="texto">${esc(it.guion)}</p>` : ''}`;
  $('#detalle').hidden = $('#velo').hidden = false;
  if (!history.state?.d) history.pushState({d: id}, '');
  $('#cerrar').focus();
  if ($('#curva')) ro.observe($('#curva'));
}
function cerrar(desdeHistoria) {
  if (!abierto) return;
  $('#detalle').hidden = $('#velo').hidden = true;
  abierto = null;
  if (!desdeHistoria && history.state?.d) history.back();
}
function curva() {
  const box = $('#curva'), s = box?.querySelector('svg');
  if (!s || !abierto) return;
  const pts = (abierto.medidas || []).filter(m => ok(m.views)).map(m => [(new Date(m.t) - abierto.fecha) / 36e5, m.views]);
  if (pts.length < 2) return;
  const W = s.clientWidth, H = s.clientHeight, izq = 46, abajo = 24;
  const xmax = Math.max(...pts.map(p => p[0])), ymax = Math.max(...pts.map(p => p[1])) * 1.08 || 1;
  const x = h => izq + h / xmax * (W - izq - 10), y = v => (H - abajo) - v / ymax * (H - abajo - 8);
  const et = h => h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`;
  s.innerHTML = [0, .5, 1].map(f => `<line x1="${izq}" x2="${W}" y1="${y(ymax * f)}" y2="${y(ymax * f)}" stroke="var(--regla)"/><text x="${izq - 8}" y="${y(ymax * f) + 4}" text-anchor="end" font-size="12" fill="var(--ink2)">${num(ymax * f)}</text>`).join('')
    + `<polyline fill="none" stroke="var(--c-reel)" stroke-width="2.5" points="${pts.map(p => `${x(p[0])},${y(p[1])}`).join(' ')}"/>`
    + pts.map(p => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="3" fill="var(--c-reel)"><title>${et(p[0])}: ${num(p[1])} vistas</title></circle>`).join('')
    + `<text x="${izq}" y="${H - 6}" font-size="12" fill="var(--ink2)">publicado</text><text x="${W - 10}" y="${H - 6}" text-anchor="end" font-size="12" fill="var(--ink2)">${et(xmax)} después</text>`;
}

// ------------------------------------------------------------------ audiencia
const PAIS = (() => { try { return new Intl.DisplayNames(['es'], {type: 'region'}); } catch (_) { return null; } })();
function barras(obj, nombre, max = 8, ordenar = true) {
  const e = Object.entries(obj || {});
  if (!e.length) return '<p class="nota">Sin datos.</p>';
  const tot = e.reduce((t, [, v]) => t + v, 0);
  const filas = (ordenar ? e.sort((a, b) => b[1] - a[1]) : e.sort((a, b) => a[0] < b[0] ? -1 : 1)).slice(0, max);
  const mx = Math.max(...filas.map(f => f[1])) || 1;
  return filas.map(([k, v]) => `<div class="bar"><span>${esc(nombre(k))}</span><span class="t"><i style="width:${v / mx * 100}%"></i></span><span>${dec(v / tot * 100, 0)}&nbsp;%</span></div>`).join('');
}
// las publicaciones de cada día, para marcarlas arriba de los gráficos diarios
function marcasIG() {
  const m = {};
  for (const it of D.items) if (it.c !== 'historia') (m[diaAR(it.fecha)] ||= []).push({c: `--c-${it.c}`, id: it.id, t: `${CLASES[it.c]} · «${dicho(it)}» · ${num(it.d.views)} vistas`});
  return m;
}
const GEN = [['M', 'Hombres', '--g-h'], ['F', 'Mujeres', '--g-m'], ['U', 'Sin dato', '--g-u']];
function audiencia() {
  const A = D.cuenta?.audiencia || {}, g = A[grupo] || {};
  const GR = {follower_demographics: 'Seguidores', reached_audience_demographics: 'Alcanzados este mes', engaged_audience_demographics: 'Interactuaron este mes'};
  // género: una barra al 100 % por grupo, una abajo de la otra, para compararlos de un vistazo
  const genero = Object.entries(GR).map(([k, n]) => {
    const x = A[k]?.gender || {}, tot = GEN.reduce((s, [c]) => s + (x[c] || 0), 0);
    if (!tot) return '';
    return `<div class="sg"><span>${n}</span><span class="sb" role="img" aria-label="${n}: ${GEN.map(([c, t]) => `${t} ${pct((x[c] || 0) / tot * 100)}`).join(', ')}">${GEN.map(([c, t, v]) => x[c] ? `<i class="${c}" style="flex:${x[c]};background:var(${v})" title="${t}: ${pct(x[c] / tot * 100)}">${x[c] / tot >= 0.09 ? pct(x[c] / tot * 100) : ''}</i>` : '').join('')}</span></div>`;
  }).join('');
  return `<h2 class="titulo" style="margin:0">Quiénes te siguen y quiénes te ven</h2>
   <p class="nota">Actualizado el ${A.t ? flarga(new Date(A.t)) : '–'}. Instagram solo da estos datos para grupos de más de 100 cuentas.</p>
   <h2>Género</h2><div class="leyenda">${GEN.map(([, t, v]) => `<span><i style="background:var(${v})"></i>${t}</span>`).join('')}</div>
   <div class="sgs">${genero || '<p class="nota">Sin datos.</p>'}</div>
   <div class="fila" style="margin-top:clamp(36px,5vw,56px)"><h2 style="margin:0">Edad, ciudades y países</h2>
    <div class="seg" role="group" aria-label="Grupo">${Object.entries(GR).map(([k, n]) => `<button data-g="${k}" aria-pressed="${k === grupo}">${n}</button>`).join('')}</div></div>
   <div class="aud"><div><h2>Edad</h2>${barras(g.age, k => k, 8, false)}</div>
    <div><h2>Ciudades</h2>${barras(g.city, k => k.split(',')[0])}</div>
    <div><h2>Países</h2>${barras(g.country, k => (PAIS && PAIS.of(k)) || k)}</div></div>
   <h2>Seguidores que llegaron y que se fueron, en ${periodo} días${info('Arriba en verde los que llegaron, abajo en rojo los que se fueron; la línea es el neto. Los puntos de arriba son los reels de ese día: tocalos para ver cuál.')}</h2>
   <div class="leyenda"><span><i style="background:var(--bien)"></i>Llegaron</span><span><i style="background:var(--mal)"></i>Se fueron</span><span><i style="background:var(--ink);height:2px;vertical-align:3px"></i>Neto</span><span><i style="background:var(--c-reel);border-radius:50%"></i>Reel</span><span><i style="background:var(--c-trial);border-radius:50%"></i>Trial</span></div>
   <div class="fig" id="g-seg"><svg role="img" aria-label="Seguidores ganados y perdidos por día, con el neto"></svg></div>`;
}
function graficoSeg() {
  const s = $('#g-seg svg');
  if (!s) return;
  const dias = Object.entries(D.cuenta?.dias || {}).filter(([, v]) => v.follows_and_unfollows_por_follow_type).sort(([a], [b]) => a < b ? -1 : 1).slice(-periodo)
    .map(([d, v]) => { const f = v.follows_and_unfollows_por_follow_type; return {d, g: f.FOLLOWER || 0, l: f.NON_FOLLOWER || 0}; });
  const W = s.clientWidth, H = s.clientHeight, izq = 40, abajo = 24, top = 30, n = dias.length;
  if (!W || !n) { s.innerHTML = ''; return; }
  const mg = Math.max(1, ...dias.map(x => x.g)), ml = Math.max(1, ...dias.map(x => x.l)), alto = H - abajo - top;
  const y0 = top + alto * mg / (mg + ml), y = v => y0 - v / (mg + ml) * alto, bw = (W - izq) / n, w = Math.min(24, Math.max(2, bw * .7));
  const reels = {};
  for (const it of D.items) if (it.tipo === 'REELS') (reels[diaAR(it.fecha)] ||= []).push(it);
  let o = `<line x1="${izq}" x2="${W}" y1="${y(mg)}" y2="${y(mg)}" stroke="var(--regla)"/><text x="${izq - 8}" y="${y(mg) + 4}" text-anchor="end" font-size="12" fill="var(--ink2)">+${mg}</text>
    <text x="${izq - 8}" y="${y(-ml) + 4}" text-anchor="end" font-size="12" fill="var(--ink2)">−${ml}</text><line x1="${izq}" x2="${W}" y1="${y(-ml)}" y2="${y(-ml)}" stroke="var(--regla)"/>`;
  const cada = Math.max(1, Math.ceil(n / (W < 520 ? 4 : 8)));
  dias.forEach((x, i) => {
    const cx = izq + i * bw + bw / 2, f = new Date(x.d + 'T12:00:00');
    o += `<g><title>${fcorta(f)}: llegaron ${x.g}, se fueron ${x.l}, neto ${signo(x.g - x.l).replace('−0', '0')}</title><rect x="${izq + i * bw}" y="${top}" width="${bw}" height="${alto}" fill="transparent"/>
      ${x.g ? `<rect x="${cx - w / 2}" y="${y(x.g)}" width="${w}" height="${y0 - y(x.g)}" rx="${Math.min(3, w / 2)}" fill="var(--bien)"/>` : ''}${x.l ? `<rect x="${cx - w / 2}" y="${y0 + 1}" width="${w}" height="${y(-x.l) - y0 - 1}" rx="${Math.min(3, w / 2)}" fill="var(--mal)"/>` : ''}</g>`;
    (reels[x.d] || []).slice(0, 2).forEach((it, j) => { o += `<g data-abrir="${esc(it.id)}" style="cursor:pointer"><title>${CLASES[it.c]} · «${dicho(it).replace(/[<&]/g, '')}»</title><circle cx="${cx}" cy="${9 + j * 11}" r="9" fill="transparent"/><circle cx="${cx}" cy="${9 + j * 11}" r="4.5" fill="var(--c-${it.c})" stroke="#fff" stroke-width="2"/></g>`; });
    if (i % cada === 0) o += `<text x="${cx}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--ink2)">${fcorta(f)}</text>`;
  });
  o += `<line x1="${izq}" x2="${W}" y1="${y0}" y2="${y0}" stroke="var(--ink3)"/>`;
  o += `<polyline fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${dias.map((x, i) => `${izq + i * bw + bw / 2},${y(x.g - x.l)}`).join(' ')}"/>`;
  s.innerHTML = o;
}

// ------------------------------------------------------------------ linkedin
function nivelLI(p, k) {
  const md = MED.li?.[k], v = p[k];
  // con menos de 7 días al exportar todavía está juntando impresiones: no se compara
  if (!ok(v) || !md || new Date(p.medido + 'T12:00:00') - p.f < 7 * 864e5) return null;
  return v / md >= 1.4 ? 'alto' : v / md <= 0.7 ? 'bajo' : '';
}

const SIN_LI = `<h2 class="titulo">Todavía no hay datos de LinkedIn</h2><p class="bajada">Aparecen cuando se sube el primer export de Analytics a contenido/linkedin/.</p>`;
// el color de cada formato de LinkedIn, el mismo que en Instagram (foto y documento ámbar, video azul)
const TIPO_LI = {Imagen: '--c-foto', Documento: '--c-carrusel', Video: '--c-video'};
// × lo normal de un post: impresiones contra la mediana; con menos de 7 días todavía junta, no se compara
const maduroLI = p => new Date(p.medido + 'T12:00:00') - p.f >= 7 * 864e5;
const vecesLI = p => MED.li?.impresiones && ok(p.impresiones) && maduroLI(p) ? p.impresiones / MED.li.impresiones : null;
// lo normal y los patrones salen de los últimos 180 días: publica una o dos veces por semana y en 90 no alcanza para comparar
const VENTANA_LI = 180;
const comparableLI = p => ok(p.impresiones) && maduroLI(p) && Date.now() - p.f <= VENTANA_LI * 864e5;

// Lo que tiene cada posteo, leído del texto (sale de su página pública, ver leer_paginas en linkedin.py).
// Solo lo que está: «no cita a nadie» no le dice a Tomás qué hacer.
const palabra = t => new RegExp(`(?<!\\p{L})(?:${t})(?!\\p{L})`, 'iu');   // \b no entiende de acentos
const RXLI = {
  evento: palabra('evento|lanzamiento|expo|test drives?|invitación|invitaron|invitó|presentación'),
  yo: palabra('me|nos|yo|estuv[eo]|estuvimos|fui|fuimos|vi|vimos|hice|hicimos|tuve|arranqué|confirmé|generé|aprendí|conocí'),
  conc: /concesionari|agencia/i, ia: palabra('IA|inteligencia artificial'), gracias: palabra('gracias|felicitaciones'),
};
const DIAS_LI = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function rasgosLI(p) {
  const par = p.texto.split('\n').map(x => x.trim()).filter(Boolean), f = new Date(p.publicado);
  return {
    evento: RXLI.evento.test(p.texto) && 'contás un evento al que fuiste',
    yo: RXLI.yo.test(par[0]) && 'en la primera línea contás algo que viviste',
    conc: RXLI.conc.test(par.slice(0, 2).join(' ')) && 'arrancás hablando del concesionario',
    cierre: par.slice(-2).some(x => x.endsWith('?')) && 'cerrás con una pregunta',
    ia: RXLI.ia.test(p.texto) && 'hablás de IA',
    gracias: RXLI.gracias.test(p.texto) && 'agradecés o felicitás a alguien',
    fotos: p.fotos >= 4 ? 'subís 4 fotos o más' : p.fotos ? 'subís entre 1 y 3 fotos' : p.tipo === 'Texto' && 'va sin fotos',
    largo: p.texto.split(/\s+/).length > 200 ? 'el texto pasa las 200 palabras' : 'el texto tiene 200 palabras o menos',
    dia: `publicás un ${DIAS_LI[new Date(f - 3 * 36e5).getUTCDay()]}`,
    hora: horaAR(f) < 12 ? 'publicás a la mañana' : 'publicás después del mediodía',
  };
}
const CONSEJO_LI = {
  evento: ['Contá cada evento al que vas', 'Menos posteos de eventos'],
  yo: ['Abrí con algo que te pasó a vos', 'Abrí con el tema, no con vos'],
  conc: ['Abrí hablando del concesionario', 'Abrí con una historia y llegá al concesionario después'],
  cierre: ['Cerrá con una pregunta', 'Probá uno sin la pregunta del final'],
  ia: ['Hablá más de IA', 'Hablá menos de IA'],
  gracias: ['Agradecé y nombrá a quien te invitó', 'Sacá los agradecimientos'],
  'subís 4 fotos o más': ['Subí 4 fotos o más', 'Subí menos de 4 fotos'],
  'subís entre 1 y 3 fotos': ['Subí entre 1 y 3 fotos', 'No te quedes en una sola foto'],
  'va sin fotos': ['Probá más posteos de texto solo', 'Sumale fotos'],
  'el texto pasa las 200 palabras': ['Escribí más de 200 palabras', 'Escribí 200 palabras o menos'],
  'el texto tiene 200 palabras o menos': ['Escribí 200 palabras o menos', 'Escribí más de 200 palabras'],
};
const VARAS_LI = {imp: p => p.impresiones, visitas: p => p.visitas_perfil, inter: p => p.interPct};
// Cada rasgo contra los posteos que no lo tienen. Son pocos y uno solo mueve la mediana: además de la diferencia
// se pide que gane (o pierda) de a pares, con al menos 4 por lado. Clara = gana 8 de cada 10 comparaciones.
function patronesLI(posts) {
  const R = posts.map(p => [p, rasgosLI(p)]), out = [];
  for (const k of Object.keys(R[0]?.[1] || {})) {
    const caras = [...new Set(R.map(([, r]) => r[k]).filter(Boolean))].map(v => {
      const a = R.filter(([, r]) => r[k] === v).map(([p]) => p), b = R.filter(([, r]) => r[k] !== v).map(([p]) => p);
      return Object.entries(VARAS_LI).flatMap(([met, f]) => {
        const x = a.map(f).filter(ok), y = b.map(f).filter(ok);
        if (x.length < 4 || y.length < 4 || !mediana(y) || !mediana(x)) return [];
        const val = mediana(x) / mediana(y), gana = x.reduce((s, i) => s + y.reduce((t, j) => t + (i > j ? 1 : i === j ? .5 : 0), 0), 0) / (x.length * y.length);
        if (val > 1 ? val < 1.25 || gana < .65 : val > .8 || gana > .35) return [];
        return [{k, v, met, val, fz: Math.abs(Math.log(val)), pos: val > 1, a, na: a.length, nb: b.length, clara: gana >= .8 || gana <= .2}];
      });
    }).filter(c => c.length);
    // de un mismo rasgo (el día, el largo), una sola cara: la que más se despega y, si empatan, la que suma
    const tope = c => Math.round(Math.max(...c.map(p => p.fz)) * 1e6);
    out.push(...(caras.sort((x, y) => tope(y) - tope(x) || y[0].pos - x[0].pos)[0] || []));
  }
  const gs = juntar(out).sort((x, y) => (y.clara - x.clara) || (y.mets.length - x.mets.length) || (y.fz - x.fz));
  // si casi todos tienen además otra cosa que empuja para el mismo lado, no se sabe cuál pesa: la tarjeta lo dice
  for (const g of gs) {
    const [h, n] = gs.filter(h => h !== g && h.pos === g.pos).map(h => [h, g.a.filter(p => h.a.includes(p)).length]).sort((x, y) => y[1] - x[1])[0] || [];
    if (n >= .75 * g.na) g.junto = `En ${n === g.na ? `los ${n}` : `${n} de los ${g.na}`} también ${h.v}: no se sabe cuál de las dos pesa.`;
  }
  return gs;
}
const enlaceLI = p => /^https:\/\/www\.linkedin\.com\//.test(p.url) ? esc(p.url) : '#';
function tarjetaLI(g) {
  const m = principal(g), [big, sub] = MET[m.met](m.val), x = chipsMet(g, m), orden = [...g.a].sort((p, q) => g.pos ? q.impresiones - p.impresiones : p.impresiones - q.impresiones);
  let t = (CONSEJO_LI[g.v] || CONSEJO_LI[g.k])?.[g.pos ? 0 : 1] || `${g.pos ? 'Publicá' : 'Evitá publicar'} ${g.v.replace('publicás ', '')}`;
  let por = `Cuando ${g.v}: ${g.na} posteos así contra ${g.nb} que no.`;
  // el día y la hora van juntos: si todos los de ese día salieron a la tarde, lo que falta probar es la mañana
  if (g.k === 'dia' && !g.pos && g.a.every(p => horaAR(new Date(p.publicado)) >= 12)) {
    t = `Probá el ${g.v.replace('publicás un ', '')} a la mañana`;
    por += ` Los ${g.na} salieron después del mediodía.`;
  }
  if (g.junto) por += ` ${g.junto}`;
  return `<article class="sug ${g.pos ? 'si' : 'no'}"><p class="eti"><span>${g.pos ? 'Funciona' : 'No funciona'}</span>${fuerza(g.clara)}</p><p class="big"><b>${big}</b><span>${sub}</span></p>${x ? `<p class="cms">${x}</p>` : ''}
    <h3>${esc(t)}</h3><p>${esc(por)}</p>${ejLI(orden)}</article>`;
}
const cuenta1 = (n, uno, varios = uno + 's') => `${num(n)} ${n === 1 ? uno : varios}`;
const ejLI = a => `<ul class="ej-li">${a.slice(0, 2).map(p => `<li><a href="${enlaceLI(p)}" target="_blank" rel="noopener">${esc(recorte(p.titulo, 52))}</a> <b>${num(p.impresiones)}</b></li>`).join('')}</ul>`;
// qué parte de las impresiones de la primera semana llega en los 2 primeros días, en las semanas con un solo posteo
function vidaLI(L) {
  const dia = (f, k) => new Date(Date.parse(f + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10), fs = new Set(L.posts.map(p => p.fecha));
  const v = [...new Set(L.posts.filter(comparableLI).map(p => p.fecha))].filter(f => ![1, 2, 3, 4, 5, 6].some(k => fs.has(dia(f, k)))).map(f => {
    const s = [0, 1, 2, 3, 4, 5, 6].map(k => L.dias[dia(f, k)]?.[0]);
    return s.every(ok) ? (s[0] + s[1]) / s.reduce((x, y) => x + y, 0) * 100 : null;
  }).filter(ok);
  return v.length >= 4 ? {p: mediana(v), n: v.length} : null;
}
function resumenLI() {
  const L = D.linkedin;
  if (!L) return SIN_LI;
  const C = L.posts.filter(comparableLI).sort((a, b) => b.impresiones - a.impresiones), con = C.filter(p => p.texto), G = con.length >= 6 ? patronesLI(con) : [], nuevos = L.posts.filter(p => !maduroLI(p));
  if (!C.length) return '<h2 class="titulo">Todavía no hay posteos para comparar</h2>';
  const si = G.filter(g => g.pos).slice(0, 3), no = G.filter(g => !g.pos).slice(0, 3), vida = vidaLI(L), {eje, barra} = escalaVeces(C.map(vecesLI));
  const guion = (D.lecciones?.linkedin || []).map(l => ({...l, ej: (l.ej || []).map(id => L.posts.find(p => p.id === id)).filter(Boolean)}));
  const grupo = (t, l) => l.length ? `<h2>${t}</h2><div class="sugs-g">${l.map(tarjetaLI).join('')}</div>` : '';
  return `<p class="sobre">LinkedIn · tus posteos</p><h2 class="titulo" style="margin:0">Qué hacer en el próximo posteo</h2>
    <p class="bajada">Sale de comparar entre sí tus ${con.length} posteos de los últimos 6 meses. 1× = ${num(MED.li.impresiones)} impresiones.</p>
    ${grupo('Lo que está funcionando', si)}${grupo('Lo que no está funcionando', no)}
    ${G.length ? `<p class="nota">${fuerza(true)}${info('Clara: si comparás de a dos un posteo con esto y uno sin esto, gana (o pierde) 8 de cada 10 veces.')} ${fuerza(false)}${info('Pista: vale probarlo, todavía son pocos posteos para asegurarlo.')}</p>` : '<p class="nota">Todavía no hay una diferencia que se repita.</p>'}
    ${guion.length || vida ? `<h2>Te sugiero</h2><div class="sugs-g">${guion.map(l => `<article class="sug guion"><p class="eti"><span>Del texto</span></p><h3>${esc(l.t)}</h3><p>${esc(l.por)}</p>${ejLI(l.ej)}</article>`).join('')}
      ${vida ? `<article class="sug guion"><p class="eti"><span>Después de publicar</span></p><p class="big"><b>${pct(vida.p)}</b><span>de las impresiones de la semana</span></p><h3>Contestá los comentarios en los primeros 2 días</h3><p>Ahí llega más de la mitad de lo que junta en 7 días. Medido en ${vida.n} semanas con un solo posteo.</p></article>` : ''}</div>` : ''}
    <h2>Posteo por posteo${info('Cada uno contra lo normal: a la derecha del 1× tuvo más impresiones, a la izquierda menos. Tocá cualquiera para abrirlo en LinkedIn.')}</h2>
    <div class="leyenda"><span><i style="background:var(--bien)"></i>Funcionó (1,25× o más)</span><span><i style="background:var(--normal)"></i>Normal</span><span><i style="background:var(--mal)"></i>No funcionó (0,8× o menos)</span></div>
    <div class="hbs li"><div class="hb eje" aria-hidden="true"><span></span>${eje}</div>${C.map(p => `<a class="hb" href="${enlaceLI(p)}" target="_blank" rel="noopener"><span class="q">${esc(recorte(p.titulo, 80))}<small>${fcorta(p.f)} · ${num(p.impresiones)} impresiones · ${cuenta1(p.visitas_perfil, 'visita')} al perfil${p.seguidores_ganados ? ` · ${cuenta1(p.seguidores_ganados, 'seguidor', 'seguidores')}` : ''}</small></span>${barra(vecesLI(p))}</a>`).join('')}</div>
    ${nuevos.length ? `<p class="nota">Sin comparar todavía (menos de 7 días): ${nuevos.map(p => `«${esc(recorte(p.titulo, 60))}», ${num(p.impresiones)} impresiones`).join('; ')}.</p>` : ''}
    ${con.length < C.length ? `<p class="nota">Faltan leer ${C.length - con.length} posteos: LinkedIn no dio el texto y se reintenta cada 4 horas.</p>` : ''}`;
}

function liResumen() {
  const L = D.linkedin;
  if (!L) return SIN_LI;
  const dias = Object.entries(L.dias).sort(([a], [b]) => a < b ? -1 : 1);
  const tramo = (a, b) => { const t = dias.slice(a, b); return [0, 1, 2].map(i => t.reduce((s, [, v]) => s + (v[i] || 0), 0)); };
  const [imp, inter, nuevos] = tramo(-periodo), [impA, interA] = tramo(-2 * periodo, -periodo);
  const hasta = new Date(L.hasta + 'T12:00:00'), desde = hasta - periodo * 864e5;
  const k = [
    ['Impresiones', num(imp), delta(imp, impA)],
    ['Interacciones', num(inter), delta(inter, interA)],
    ['Interacción', imp ? dec(inter / imp * 100, 1) + '&nbsp;%' : '–', imp && impA ? delta(inter / imp, interA / impA) : ''],
    ['Seguidores', num(L.seguidores), `+${num(nuevos)} en estos ${periodo} días`],
    ['Publicaciones', num(L.posts.filter(p => p.f > desde).length), ''],
  ].map(([t, v, d]) => `<div class="kpi"><h3>${t}</h3><div class="v">${v}</div><div class="d">${d || '&nbsp;'}</div></div>`).join('');
  const top = L.posts.filter(p => p.f > desde && ok(p.impresiones)).sort((a, b) => b.impresiones - a.impresiones).slice(0, 6).map((p, i) => {
    const r = vecesLI(p);
    return `<li><span class="rk">${i + 1}</span><div><a href="${enlaceLI(p)}" target="_blank" rel="noopener">${esc(p.titulo)}</a><small>${esc(p.tipo || 'Publicación')} del ${fcorta(p.f)}</small></div>
      <b>${num(p.impresiones)}<small>impresiones</small></b>${r != null ? `<span class="xn ${r >= 1.25 ? 'bien' : r <= 0.8 ? 'mal' : ''}">${veces(r)}</span>` : '<span class="xn nuevo" title="Con menos de 7 días todavía junta impresiones">nuevo</span>'}</li>`;
  }).join('');
  return `<div class="fila"><h2 class="titulo" style="margin:0">En ${periodo} días, ${num(imp)} impresiones en LinkedIn</h2></div>
   <p class="bajada">Hasta el ${fcorta(hasta)}. En el último año: ${num(L.impresiones)} impresiones y ${num(L.alcance)} personas alcanzadas.</p>
   <div class="kpis">${k}</div>
   <h2>Impresiones por día</h2>
   <div class="leyenda"><span><i style="background:var(--barra)"></i>Impresiones</span>${[...new Set(L.posts.map(p => p.tipo))].filter(Boolean).map(t => `<span><i style="background:var(${TIPO_LI[t] || '--ink'});border-radius:50%"></i>${esc(t)} publicado ese día</span>`).join('')}</div>
   <div class="fig" id="g-li"><svg role="img" aria-label="Impresiones de LinkedIn por día, con lo publicado"></svg></div>
   <h2>Lo más visto publicado en estos ${periodo} días</h2>
   ${top ? `<ol class="top-li">${top}</ol><p class="nota">El «×» es contra la mediana de impresiones de tus publicaciones.</p>` : '<p class="nota">No hubo publicaciones en estos días.</p>'}`;
}

function liPublicaciones() {
  const L = D.linkedin;
  if (!L) return SIN_LI;
  const kk = ordenLI.k, s = ordenLI.asc ? 1 : -1;
  const ps = [...L.posts].sort((x, y) => {
    const vx = kk === 'fecha' ? x.f : x[kk], vy = kk === 'fecha' ? y.f : y[kk];
    if (!ok(+vx)) return 1;
    if (!ok(+vy)) return -1;
    return (vx - vy) * s;
  });
  // lo de 2024 queda plegado: es de antes de empezar en serio
  const nuevas = ps.filter(p => p.f.getFullYear() >= 2025), viejas = ps.filter(p => p.f.getFullYear() < 2025);
  const mx = Math.max(0, ...nuevas.map(p => p.impresiones || 0));
  // una columna con menos de la mitad de datos se atenúa: LinkedIn solo la da para lo de la última semana
  const rala = c => nuevas.filter(p => ok(p[c])).length < nuevas.length / 2;
  const th = (c, n) => `<th${ordenLI.k === c ? ` aria-sort="${ordenLI.asc ? 'ascending' : 'descending'}"` : ''}${rala(c) ? ' class="rala" title="LinkedIn solo da este número para lo publicado en la semana de cada export"' : ''}><button data-ol="${c}">${n}${ordenLI.k === c ? (ordenLI.asc ? ' ↑' : ' ↓') : ''}</button></th>`;
  const fila = p => `<tr><td><div class="pub"><div>${fcorta(p.f)} ${p.f.getFullYear() !== new Date().getFullYear() ? p.f.getFullYear() : ''}${p.tipo ? `<small><span class="tipo"><i aria-hidden="true" style="background:var(${TIPO_LI[p.tipo] || '--ink'})"></i>${esc(p.tipo)}</span></small>` : ''}</div></div></td>
    <td class="txt"><div>${/^https:\/\/www\.linkedin\.com\//.test(p.url) ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.titulo)}</a>` : esc(p.titulo)}</div></td>
    ${Object.keys(COLS_LI).map(c => `<td${!ok(p[c]) ? ' class="sd"' : nivelLI(p, c) !== null ? calor(p[c], MED.li?.[c]) : ''}>${ok(p[c]) ? COLS_LI[c].f(p[c]) : '–'}${c === 'impresiones' ? barrita(p.impresiones, mx, '--barra') : ''}</td>`).join('')}</tr>`;
  const tabla = l => `<div class="scroll tabla"><table><thead><tr>${th('fecha', 'Publicación')}<th class="txt">Título</th>${Object.entries(COLS_LI).map(([c, x]) => th(c, x.n)).join('')}</tr></thead>
   <tbody>${l.map(fila).join('')}</tbody></table></div>`;
  return `<h2 class="titulo">Tus publicaciones de LinkedIn</h2>
   <p class="bajada">Cada una con su primera línea.${info('El fondo dice qué tan lejos está de la mediana de tus publicaciones: verde arriba, rojo abajo, más fuerte cuanto más lejos.')}</p>
   ${tabla(nuevas)}
   ${viejas.length ? `<details><summary>Publicaciones de 2024 (${viejas.length})</summary>${tabla(viejas)}</details>` : ''}
   <details><summary>Qué mide cada número y por qué hay guiones</summary><dl class="def">${Object.values(COLS_LI).filter(c => c.a).map(c => `<dt>${c.n}</dt><dd>${esc(c.a)}</dd>`).join('')}
    <dt>Los guiones</dt><dd>LinkedIn no da reacciones, comentarios ni compartidos de lo publicado hace más de 400 días.</dd>
    <dt>De dónde sale</dt><dd>Los números, de la API de LinkedIn, una vez por día. La lista de publicaciones, de ${num(L.exports)} export${L.exports > 1 ? 's' : ''} de LinkedIn Analytics: lo que publicás aparece cuando se sube el export siguiente. El texto y la hora, de la página pública de cada una.</dd></dl></details>`;
}

// tu cliente ideal: dueños, fundadores, directores y gerentes comerciales, y el sector automotor
const ICP = {Cargo: [/fundador|gerente comercial/i, 'fundadores y gerentes comerciales'], 'Nivel de responsabilidad': [/^(propietario|director)$/i, 'propietarios y directores'], Sector: [/veh[ií]culos de motor|automotr/i, 'del sector automotor']};
const tamano = n => +(n.replace(/\./g, '').match(/\d+/) || [0])[0];
function liAudiencia() {
  const L = D.linkedin;
  if (!L) return SIN_LI;
  const G = {seguidores: 'Tus seguidores', contenido: 'Quienes vieron tus publicaciones'}, pub = L.publico?.[grupoLI] || {};
  const pctICP = cat => (pub[cat] || []).filter(([n]) => ICP[cat][0].test(n)).reduce((s, [, v]) => s + (v || 0), 0);
  const bloque = cat => {
    let l = [...(pub[cat] || [])];
    if (cat === 'Tamaño de la empresa') l.sort((a, b) => tamano(a[0]) - tamano(b[0]));
    else l = [...l.slice(0, 8), ...(ICP[cat] ? l.slice(8).filter(([n]) => ICP[cat][0].test(n)) : [])];
    const mx = Math.max(...l.map(f => f[1] || 0)) || 1;
    return `<div><h2>${esc(cat)}${cat === 'Tamaño de la empresa' ? ' <small class="nota">(empleados)</small>' : ''}${ICP[cat] ? ` <span class="icp-t">${pct(pctICP(cat))} ICP</span>` : ''}</h2>${l.map(([n, v, t]) => {
      const es = ICP[cat]?.[0].test(n);
      return `<div class="bar${es ? ' icp' : ''}"><span>${esc(n.replace(/ empleados$/, ''))}</span><span class="t"><i style="width:${(v || 0) / mx * 100}%"></i></span><span>${esc(t)}</span></div>`;
    }).join('') || '<p class="nota">Sin datos.</p>'}</div>`;
  };
  const icp = Object.entries(ICP).map(([cat, [, n]]) => `<div><b>${pct(pctICP(cat))}</b><span>${n}</span><small>por ${cat === 'Nivel de responsabilidad' ? 'nivel' : cat.toLowerCase()}</small></div>`).join('');
  return `<div class="fila"><h2 class="titulo" style="margin:0">Quiénes son</h2>
    <div class="seg" role="group" aria-label="Grupo">${Object.entries(G).map(([g, n]) => `<button data-gl="${g}" aria-pressed="${g === grupoLI}">${n}</button>`).join('')}</div></div>
   <p class="bajada">Del export del ${fcorta(new Date((L.export_hasta || L.hasta) + 'T12:00:00'))}. Marcado en verde, tu cliente ideal (ICP).</p>
   <div class="icps">${icp}</div><p class="nota">No se suman entre sí.${info('Cada número es de una lista distinta de LinkedIn: una misma persona puede ser fundador y del sector automotor.')}</p>
   <div class="aud dos">${['Cargo', 'Nivel de responsabilidad', 'Sector', 'Tamaño de la empresa', 'Empresa', 'Ubicación'].map(bloque).join('')}</div>`;
}

function graficoLI() {
  const s = $('#g-li svg');
  if (!s || !D.linkedin) return;
  const marcas = {};
  for (const p of D.linkedin.posts) (marcas[p.fecha] ||= []).push({c: TIPO_LI[p.tipo] || '--ink', t: `${p.tipo || 'Publicación'} · «${p.titulo}» · ${num(p.impresiones)} impresiones`});
  const dias = Object.entries(D.linkedin.dias).sort(([a], [b]) => a < b ? -1 : 1).slice(-90);
  barrasDia(s, dias.map(([d, v]) => ({d, partes: [v[0] || 0], tit: `${num(v[0])} impresiones, ${num(v[1])} interacciones, ${num(v[2])} seguidores nuevos`})), ['--barra'], marcas);
}

// ------------------------------------------------------------------ navegación
const VISTAS = {
  ig: {n: 'Instagram', subs: {resumen: ['Resumen', resumenIG], publicaciones: ['Publicaciones', publicaciones], audiencia: ['Audiencia', audiencia], cuenta: ['Cuenta', cuenta]}},
  li: {n: 'LinkedIn', subs: {resumen: ['Resumen', resumenLI], cuenta: ['Cuenta', liResumen], publicaciones: ['Publicaciones', liPublicaciones], audiencia: ['Audiencia', liAudiencia]}},
};
// links viejos: el resumen era la cuenta, después los reels
const VIEJAS = {resumen: 'ig/resumen', reels: 'ig/resumen', 'ig/reels': 'ig/resumen', publicaciones: 'ig/publicaciones', audiencia: 'ig/audiencia', linkedin: 'li/resumen'};
function ruta() {
  const h = location.hash.slice(1);
  let [p, s] = (VIEJAS[h] || h).split('/');
  if (!Object.hasOwn(VISTAS, p)) p = 'ig';
  if (!Object.hasOwn(VISTAS[p].subs, s || '')) s = Object.keys(VISTAS[p].subs)[0];
  return [p, s];
}
function ir() {
  if (!D) return;
  const [p, s] = ruta(), cur = c => c ? ' aria-current="page"' : '';
  $('#plat').innerHTML = Object.entries(VISTAS).map(([k, v]) => `<a href="#${k}/${Object.keys(v.subs)[0]}"${cur(k === p)}>${v.n}</a>`).join('');
  $('#sub').innerHTML = Object.entries(VISTAS[p].subs).map(([k, [n]]) => `<a href="#${p}/${k}"${cur(k === s)}>${n}</a>`).join('');
  cabecera(p);
  $('#per').innerHTML = p === 'ig' || s === 'cuenta' ? `<div class="seg" role="group" aria-label="Período">${[7, 28, 90].map(n => `<button data-p="${n}" aria-pressed="${n === periodo}">${n} días</button>`).join('')}</div>` : '';
  $('#app').innerHTML = `<section class="band"><div class="ancho" id="vista">${p === 'li' ? avisoLI() : ''}${VISTAS[p].subs[s][1]()}</div></section>`;
  const g = $('#g-dias') || $('#g-li') || $('#g-disp') || $('#g-pub') || $('#g-seg');
  if (g) { ro.observe(g); graficoDias(); graficoLI(); dispersion(); graficoPub(); graficoSeg(); graficoBloques(); }
}
function repintarTabla() {
  const pos = $('#busca')?.selectionStart;
  ir();
  const b = $('#busca');
  if (b && pos != null && document.activeElement !== b) { b.focus(); b.setSelectionRange(pos, pos); }
}

window.addEventListener('hashchange', () => { cerrar(true); ir(); });
// el detalle es un paso más en el historial: "atrás" (o el gesto del celular) lo cierra
window.addEventListener('popstate', () => { if (abierto && !history.state?.d) cerrar(true); });
document.addEventListener('click', e => {
  if (e.target.id === 'elige') return cerrarEl();
  const t = e.target.closest('[data-elegir],[data-ver],[data-cerrar-el],[data-q],#chat-b,#chat-x,[data-pasar],[data-vp],[data-pm],[data-pf],[data-p],[data-f],[data-o],[data-g],[data-ol],[data-gl],[data-abrir],#mas,#cerrar,#velo');
  if (!t) return;
  if (t.dataset.elegir) elegir(t.dataset.elegir);
  else if (t.dataset.ver) ver(t.dataset.c, t.dataset.ver);
  else if ('cerrarEl' in t.dataset) cerrarEl();
  else if (t.dataset.q) preguntar(t.dataset.q);
  else if (t.id === 'chat-b') abrirChat($('#chat').hidden);
  else if (t.id === 'chat-x') abrirChat(false);
  else if (t.dataset.pasar) { const v = t.closest('.bq-video'); v.classList.remove('fijo'); pasar(v, +t.dataset.pasar); }
  else if (t.dataset.vp) { vistaPub = t.dataset.vp; ir(); }
  else if (t.dataset.pm) { patMet = t.dataset.pm; ir(); }
  else if (t.dataset.pf) { patFz = t.dataset.pf; ir(); }
  else if (t.dataset.p) { periodo = +t.dataset.p; ir(); }
  else if (t.dataset.ol) { ordenLI = {k: t.dataset.ol, asc: ordenLI.k === t.dataset.ol ? !ordenLI.asc : false}; ir(); }
  else if (t.dataset.gl) { grupoLI = t.dataset.gl; ir(); }
  else if (t.dataset.f) { filtro = t.dataset.f; limite = 150; ir(); }
  else if (t.dataset.o) { orden = {k: t.dataset.o, asc: orden.k === t.dataset.o ? !orden.asc : !!COLS[t.dataset.o]?.menos}; ir(); }
  else if (t.dataset.g) { grupo = t.dataset.g; ir(); }
  else if (t.id === 'mas') { limite += 150; ir(); }
  else if (t.id === 'cerrar' || t.id === 'velo') cerrar();
  else if (t.dataset.abrir) detalle(t.dataset.abrir);
});
// las categorías plegadas de los patrones siguen plegadas al cambiar el filtro
document.addEventListener('toggle', e => { const c = e.target.dataset?.cat; if (c) e.target.open ? plegadas.delete(c) : plegadas.add(c); }, true);
// el video de cada bloque pasa cuando se llena su rayita (frena con el mouse encima)
document.addEventListener('animationend', e => { if (e.animationName === 'llenar') pasar(e.target.closest('.bq-video'), 1); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#elige').hidden) cerrarEl();
  else if (e.key === 'Escape' && abierto) cerrar();
  else if (e.key === 'Escape' && !$('#chat').hidden) abrirChat(false);
  if (e.key === 'Enter' && e.target.matches('tr[data-abrir]')) detalle(e.target.dataset.abrir);
});
document.addEventListener('input', e => { if (e.target.id === 'busca') { busca = e.target.value; limite = 150; repintarTabla(); } });

// ------------------------------------------------------------------ todos los reels o trials, por semana, para elegir cuál ver
// Tomás (9-dic): tocar el video abre todos los que subiste, no solo los 10 del carrusel.
const lunes = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return +x; };
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
function semanas(l) {
  const sem = [];
  for (const it of l) { const k = lunes(it.fecha); if (sem.at(-1)?.[0] !== k) sem.push([k, []]); sem.at(-1)[1].push(it); }
  return sem;
}
function nombreSemana(k) {
  const d = new Date(k), año = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  return k === lunes(new Date()) ? 'Esta semana' : k === lunes(Date.now() - 7 * 864e5) ? 'La semana pasada' : `Semana del ${fcorta(d)}${año}`;
}
function elegir(c) {
  const actual = $(`.bq-video[data-c="${c}"] .bq-slide.on`)?.dataset.id;
  const l = D.items.filter(i => i.c === c).sort((a, b) => b.fecha - a.fecha), uno = CLASES[c].toLowerCase(), varios = PLURAL[c].toLowerCase();
  $('#elige').innerHTML = `<div class="el-p" role="dialog" aria-modal="true" aria-label="Todos tus ${varios}">
    <header><div><small>${PLURAL[c]} · ${num(l.length)} en total</small><h2>Elegí cuál ver</h2></div><button class="x" data-cerrar-el aria-label="Cerrar">×</button></header>
    ${semanas(l).map(([k, a]) => `<section><h3>${nombreSemana(k)} <span>${a.length} ${a.length > 1 ? varios : uno}</span></h3><div class="el-grid">${a.map(it => `<button class="el-r${it.id === actual ? ' on' : ''}" data-ver="${esc(it.id)}" data-c="${c}"${it.id === actual ? ' aria-current="true"' : ''}>
      <span class="ph">${foto(it)}${it.perf != null ? `<em class="${claseVeces(it.perf)}">${veces(it.perf)}</em>` : ''}</span><b>${esc(recorte(dicho(it), 70))}</b><small>${DIAS[it.fecha.getDay()]} ${fcorta(it.fecha)} · ${num(it.d.views)} vistas</small></button>`).join('')}</div></section>`).join('')}
  </div>`;
  $('#elige').hidden = false;
  const on = $('#elige .el-r.on') || $('#elige .el-r');
  on?.scrollIntoView({block: 'center'});
  on?.focus({preventScroll: true});
}
function cerrarEl() {
  $('#elige').hidden = true;
}
// el elegido se ve a la derecha con sus números a la izquierda, y el carrusel se queda quieto en él
function ver(c, id) {
  const v = $(`.bq-video[data-c="${c}"]`), b = v.closest('.bloque'), it = D.items.find(i => i.id === id);
  cerrarEl();
  if (!it) return;
  let k = [...v.querySelectorAll('.bq-slide')].findIndex(s => s.dataset.id === id);
  if (k < 0) {
    // si no está entre los 10, ocupa un lugar extra al final: siempre uno solo
    for (const x of b.querySelectorAll('[data-extra]')) x.remove();
    v.querySelector('.bq-flecha').insertAdjacentHTML('beforebegin', slideBq(it, false).replace('<button ', '<button data-extra '));
    v.querySelector('.seg-p').insertAdjacentHTML('beforeend', '<i data-extra></i>');
    b.querySelector('.bq-sts').insertAdjacentHTML('beforeend', statsReel(it, comparacion().E, 1).replace('<div ', '<div data-extra '));
    k = v.querySelectorAll('.bq-slide').length - 1;
  }
  v.classList.add('fijo');
  pasar(v, k - v.dataset.i);
  v.querySelector('.bq-slide.on').focus({preventScroll: true});
}

// ------------------------------------------------------------------ chat: preguntas a tus números, sin IA
// Reconoce las preguntas típicas por palabras clave y responde en una oración con los datos de la página.
const SUGERIDAS = ['¿Qué reel me funcionó mejor?', '¿Qué trial rindió peor?', '¿Qué me funciona?', '¿Qué no me funciona?', '¿Qué hace que retengan más?', '¿Qué arranque frena el scroll?', '¿Cuánto tienen que durar?', '¿A qué hora conviene publicar?', '¿Cuántos seguidores gané?', '¿Cómo me fue en LinkedIn?'];
const quien = q => /trial/.test(q) ? 'trial' : /\breels?\b/.test(q) ? 'reel' : null;
const tipoDe = (c, it) => (c || it.c) === 'trial' ? 'trial' : 'reel';
const tit = it => `«${esc(recorte(dicho(it), 70))}»`;
const deUno = c => comparacion().E.lista.filter(i => !c || i.c === c);
const sinDatos = {t: 'Todavía no hay suficientes publicaciones para decirlo.'};

function rRanking(c, mejor, vistas) {
  let l = deUno(c);
  if (!l.length) return sinDatos;
  l = vistas ? [...l].sort((a, b) => b.d.views - a.d.views) : mejor ? l : [...l].reverse();
  const it = l[0], dg = diag(it, comparacion().E.lista), por = (mejor ? dg.bien : dg.mal)[0];
  return {t: `Tu ${vistas ? `${tipoDe(c, it)} más visto` : `${mejor ? 'mejor' : 'peor'} ${tipoDe(c, it)}`} es ${tit(it)}: ${veces(it.perf)} lo normal, con ${num(it.d.views)} vistas.${por ? ' ' + esc(por) : ''}`, ej: l.slice(0, 5)};
}
function rPatrones(pos, met) {
  const {P} = comparacion(), g = juntar(P.filter(p => p.pos === pos && (!met || p.met === met))).sort((x, y) => (y.clara - x.clara) || (y.fz - x.fz)).slice(0, 3);
  if (!g.length) return sinDatos;
  return {t: pos ? 'Lo que más te funciona:' : 'Lo que no te funciona:', l: g.map(x => { const m = met ? x.mets.find(p => p.met === met) : principal(x); return `${esc(consejo(x))} (${CHIP[m.met](m.val)}${x.clara ? ', clara' : ''}).`; }), ej: [...g[0].a].sort((a, b) => pos ? b.perf - a.perf : a.perf - b.perf)};
}
function rMedida(met, c) {
  const l = deUno(c).filter(i => ok(MEDIDAS[met](i))).sort((a, b) => MEDIDAS[met](b) - MEDIDAS[met](a));
  if (!l.length) return sinDatos;
  const it = l[0], v = met === 'ret' ? `vieron el ${pct(it.d.ret)} del video (lo normal, ${pct(MED[it.c].ret)})` : `pasó los 3 s el ${pct(100 - it.d.salteo)} (lo normal, ${pct(100 - MED[it.c].salteo)})`;
  const p = rPatrones(true, met);
  return {t: `El que más ${met === 'ret' ? 'retuvo' : 'frenó el scroll'} es ${tit(it)}: ${v}.`, l: p.l?.slice(0, 2), ej: l.slice(0, 5)};
}
function rDuracion(c) {
  const l = deUno(c || 'reel').filter(i => ok(i.largo)), n = Math.ceil(l.length / 3);
  if (l.length < 6) return sinDatos;
  const a = mediana(l.slice(0, n).map(i => i.largo)), b = mediana(l.slice(n).map(i => i.largo));
  return {t: `Tus ${c === 'trial' ? 'trials' : 'reels'} que mejor rinden duran unos ${dec(a, 0)} segundos; los demás, ${dec(b, 0)}.`, ej: l.slice(0, 5)};
}
function rHorario() {
  const l = deUno(), grupo = (f, nombres) => Object.entries(l.reduce((o, i) => ((o[f(i)] ||= []).push(i.perf), o), {})).filter(([, v]) => v.length >= 3)
    .map(([k, v]) => [nombres[k] || k, mediana(v)]).sort((a, b) => b[1] - a[1]);
  const h = grupo(i => { const x = horaAR(i.fecha); return x >= 6 && x < 12 ? 'm' : x >= 12 && x < 19 ? 't' : 'n'; }, {m: 'a la mañana', t: 'a la tarde (12 a 19 h)', n: 'a la noche'});
  const d = grupo(i => new Date(i.fecha - 3 * 36e5).getUTCDay(), ['el domingo', 'el lunes', 'el martes', 'el miércoles', 'el jueves', 'el viernes', 'el sábado']);
  if (!h.length) return sinDatos;
  return {t: `Lo que publicaste ${h[0][0]} rindió mejor (${veces(h[0][1])} lo normal)${d.length ? `, y el mejor día fue ${d[0][0]} (${veces(d[0][1])})` : ''}.`};
}
function rCompartidos(q) {
  const k = /guard/.test(q) ? 'saved' : 'shares', l = deUno(quien(q)).filter(i => i.d[k] > 0).sort((a, b) => b.d[k] - a.d[k]);
  if (!l.length) return {t: `Ninguno de tus últimos videos fue ${k === 'saved' ? 'guardado' : 'compartido'} todavía.`};
  return {t: `El más ${k === 'saved' ? 'guardado' : 'compartido'} es ${tit(l[0])}: ${num(l[0].d[k])} veces.`, ej: l.slice(0, 5)};
}
function rSeguidores() {
  const [T] = totalIG(periodo), ff = T?.follows_and_unfollows_por_follow_type;
  if (!ff) return sinDatos;
  const desde = diaAR(new Date(Date.now() - periodo * 864e5));
  const [dia] = Object.entries(D.cuenta.dias || {}).filter(([f]) => f > desde).sort((a, b) => (b[1].follows_and_unfollows_por_follow_type?.FOLLOWER || 0) - (a[1].follows_and_unfollows_por_follow_type?.FOLLOWER || 0))[0] || [];
  const ayer = dia && diaAR(new Date(new Date(dia + 'T15:00:00Z') - 864e5));
  const it = dia && D.items.filter(i => i.c !== 'historia' && [dia, ayer].includes(diaAR(i.fecha))).sort((a, b) => (b.d.views || 0) - (a.d.views || 0))[0];
  const neto = (ff.FOLLOWER || 0) - (ff.NON_FOLLOWER || 0);
  return {t: `En los últimos ${periodo} días llegaron ${num(ff.FOLLOWER || 0)} y se fueron ${num(ff.NON_FOLLOWER || 0)} (neto ${neto > 0 ? '+' : ''}${num(neto)})${dia ? `; el día que más llegaron fue el ${fcorta(new Date(dia + 'T12:00:00'))}${it ? `, cuando salió ${tit(it)}` : ''}` : ''}.`, ej: it ? [it] : []};
}
function rCuenta() {
  const [T] = totalIG(periodo);
  if (!T) return sinDatos;
  return {t: `En los últimos ${periodo} días: ${num(T.views)} vistas, ${ok(T.reach) ? `${num(T.reach)} cuentas alcanzadas, ` : ''}${num(T.total_interactions)} interacciones y ${num(T.profile_views)} visitas al perfil.`};
}
function rNormal(c) {
  return {t: (c ? [c] : ['reel', 'trial']).filter(k => MED[k]?.n).map(k => `Lo normal en un ${k}: ${num(MED[k].views)} vistas, pasa los 3 s el ${pct(100 - MED[k].salteo)} y ven el ${pct(MED[k].ret)} del video.`).join(' ') || sinDatos.t};
}
function rUltimo(c) {
  const {E} = comparacion(), it = E.todos.find(i => !c || i.c === c);
  if (!it) return sinDatos;
  return {t: `Tu último ${tipoDe(c, it)} es ${tit(it)}, del ${fcorta(it.fecha)}: ${esc(veredicto(it, E)[1])}, ${num(it.d.views)} vistas.`, ej: [it]};
}
function rCuantos() {
  const desde = Date.now() - periodo * 864e5, n = c => D.items.filter(i => i.c === c && i.fecha >= desde).length;
  const l = ['reel', 'trial', 'carrusel', 'historia'].filter(n).map(c => `${n(c)} ${n(c) > 1 ? PLURAL[c].toLowerCase() : CLASES[c].toLowerCase()}`);
  return {t: l.length ? `En los últimos ${periodo} días publicaste ${l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l.at(-1) : l[0]}.` : `No publicaste nada en los últimos ${periodo} días.`};
}
function rTema() {
  const {P} = comparacion(), g = juntar(P.filter(p => p.k === 'angulo' || p.k === 'formato')).sort((x, y) => (y.pos - x.pos) || (y.fz - x.fz));
  if (!g.length) return {t: 'Todavía no hay un tema que se despegue de los demás.'};
  return {t: 'Por tema y formato:', l: g.slice(0, 3).map(x => { const m = principal(x); return `${esc(cap(x.v))}: ${CHIP[m.met](m.val)}.`; }), ej: [...g[0].a].sort((a, b) => b.perf - a.perf)};
}
function rLinkedIn() {
  const L = D.linkedin;
  if (!L) return {t: 'Todavía no hay datos de LinkedIn.'};
  const desde = new Date(L.hasta + 'T12:00:00') - periodo * 864e5, p = L.posts.filter(x => x.f > desde && ok(x.impresiones)).sort((a, b) => b.impresiones - a.impresiones)[0], r = p && vecesLI(p), g = patronesLI(L.posts.filter(x => comparableLI(x) && x.texto)).find(x => x.pos);
  return {t: `En LinkedIn tenés ${num(L.seguidores)} seguidores${p ? `; lo más visto de los últimos ${periodo} días es «${esc(recorte(p.titulo, 60))}», con ${num(p.impresiones)} impresiones${r ? ` (${veces(r)} lo normal)` : ''}` : ''}.${g ? ` Lo que mejor te funciona: ${g.v}.` : ''} <a href="#li/resumen">Ver qué hacer en el próximo →</a>`};
}
// «cómo le fue al de marketplace»: busca el video por palabras de su título o de lo que dice
function rBuscar(q) {
  const pal = q.split(/[^a-zñ0-9]+/).filter(w => w.length >= 5 && !/^(como|cuanto|cuantos|video|reels?|trials?|funciono|rindio|habla|sobre|tengo|tiene|donde|cuales?|porque)$/.test(w));
  if (!pal.length) return null;
  const sc = comparacion().E.todos.map(it => [it, pal.filter(w => norm(`${dicho(it)} ${it.caption || ''} ${it.habla?.gancho || ''}`).includes(w)).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  if (!sc.length) return null;
  const it = sc[0][0], E = comparacion().E, dg = E.lista.includes(it) ? diag(it, E.lista) : {bien: [], mal: []};
  return {t: `${tit(it)} (${tipoDe(null, it)} del ${fcorta(it.fecha)}): ${esc(veredicto(it, E)[1])}, ${num(it.d.views)} vistas.${dg.bien[0] ? ' ✓ ' + esc(dg.bien[0]) : ''}${dg.mal[0] ? ' ✗ ' + esc(dg.mal[0]) : ''}`, ej: sc.slice(0, 4).map(([i]) => i)};
}
const INTENCIONES = [
  [/linkedin/, () => rLinkedIn()],
  [/seguidor|me sigu|follow/, () => rSeguidores()],
  [/hora|horario|que dia|cuando (publico|publicar|subo|subir)|dia de la semana/, () => rHorario()],
  [/dur(a|ar|en|acion)|largo|cuanto tiempo|segundos (tiene|deben|tienen)/, q => rDuracion(quien(q))],
  [/retenc|reten|sostien|miran mas|abandon/, q => rMedida('ret', quien(q))],
  [/arranque|gancho|3 s|tres segundos|primeros segundos|scroll|frena/, q => rMedida('gancho', quien(q))],
  [/compart|guard/, q => rCompartidos(q)],
  [/tema|de que hablo|de que hablar|formato/, () => rTema()],
  [/no (me )?(funcion|anda|sirve)|evitar|dejar de/, () => rPatrones(false)],
  [/peor|menos (vistas|funciono|rindio)|flop/, q => rRanking(quien(q), false)],
  [/mejor|mas (funciono|rindio|vistas|visto)|\btop\b|pego/, q => rRanking(quien(q), true, /mas (vistas|visto)/.test(q))],
  [/funciona|patron|que hace que|conviene|consejo|suger|que hago|proximo/, () => rPatrones(true)],
  [/ultimo|reciente/, q => rUltimo(quien(q))],
  [/cuant(os|as) (reels|trials|videos|publica|subi)/, () => rCuantos()],
  [/normal|promedio|mediana/, q => rNormal(quien(q))],
  [/vistas|alcance|interacc|visitas|como (me fue|vengo|voy)/, () => rCuenta()],
];
function responder(pregunta) {
  const q = norm(pregunta);
  for (const [rx, f] of INTENCIONES) if (rx.test(q)) return f(q);
  return rBuscar(q) || {t: 'No te entendí. Probá con alguna de estas, o nombrá palabras del título de un video:', mas: SUGERIDAS.slice(0, 4)};
}

function burbuja(quien, html) {
  const log = $('#chat-log');
  log.insertAdjacentHTML('beforeend', `<div class="msg ${quien}">${html}</div>`);
  log.scrollTop = log.scrollHeight;
}
function preguntar(texto) {
  if (!texto.trim() || !D) return;
  burbuja('yo', esc(texto));
  let r;
  try { r = responder(texto); } catch (e) { console.error(e); r = {t: 'Esa no la pude calcular. Probá con otra.'}; }
  burbuja('bot', `<p>${r.t}</p>${r.l?.length ? `<ul>${r.l.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}${r.ej?.length ? minis(r.ej) : ''}${r.mas ? `<p class="chips-q">${r.mas.map(s => `<button data-q="${esc(s)}">${esc(s)}</button>`).join('')}</p>` : ''}`);
}
function abrirChat(abrir) {
  const c = $('#chat');
  c.hidden = !abrir;
  $('#chat-b').setAttribute('aria-expanded', abrir);
  if (abrir) {
    if (!$('#chat-log').children.length) burbuja('bot', `<p>Preguntame por tus reels y tus números. Por ejemplo:</p><p class="chips-q">${SUGERIDAS.map(s => `<button data-q="${esc(s)}">${esc(s)}</button>`).join('')}</p>`);
    $('#chat-in').focus();
  } else $('#chat-b').focus();
}
document.addEventListener('submit', e => { if (e.target.id === 'chat-f') { e.preventDefault(); preguntar($('#chat-in').value); $('#chat-in').value = ''; } });

cargar();
}
