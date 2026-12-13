// Wiki pública: lee el catálogo estático que exporta scripts/exportar-wiki.mjs y navega por hash
// (#/familia/3, #/genero/1, #/especie/4, #/ejemplar/120, #/buscar?q=agave). Nunca llama al API.
// Los textos vienen de la base de datos, así que todo se pinta con textContent, nunca con innerHTML.
const vista = document.getElementById('vista');
const COLECCIONES = ['Agave', 'Pinus', 'Quercus'];   // las colecciones temáticas del JEJ son géneros

const h = (tag, props = {}, ...hijos) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v; else if (v != null) el.setAttribute(k, v);
  }
  for (const c of hijos.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
};
const n = x => x === 1 ? '1 ejemplar' : `${x} ejemplares`;
const fila = (href, texto, cifra, cursiva) => h('li', {}, h('a', { href }, h('span', {}, cursiva ? h('i', {}, texto) : texto), h('b', {}, cifra)));
const lista = filas => filas.length ? h('ul', { class: 'indice-lista' }, filas) : h('p', { class: 'wiki-aviso' }, 'No hay registros todavía.');
const migas = (...pasos) => h('nav', { class: 'migas', 'aria-label': 'Ruta' }, h('a', { href: '#/' }, 'Wiki'), pasos.map(([t, href]) => [' / ', href ? h('a', { href }, t) : h('span', {}, t)]));
const etiqueta = (nombre, filas, cursiva) => h('div', { class: 'etiqueta' },
  h('b', {}, cursiva ? h('i', {}, nombre) : nombre),
  h('dl', {}, filas.filter(([, v]) => v != null && v !== '').map(([t, v]) => [h('dt', {}, t), h('dd', {}, v)])));
const fotos = (ids, alt) => ids.length ? h('div', { class: 'wiki-fotos' }, ids.map(id =>
  h('img', { src: `fotos/${id}.webp`, alt, loading: 'lazy', width: 1000, height: 750 }))) : null;
const parrafo = t => t ? h('p', { class: 'wiki-desc' }, t) : null;

let C;
const porId = arr => new Map(arr.map(x => [x.id, x]));
const ordenar = (arr, k) => [...arr].sort((a, b) => (a[k] || '').localeCompare(b[k] || '', 'es'));

function inicio() {
  const det = C.familias.filter(f => f.nombre !== 'Sin determinar'), pend = C.familias.filter(f => f.nombre === 'Sin determinar');
  const cols = COLECCIONES.map(g => C.generos.find(x => x.nombre === g)).filter(Boolean);
  return [
    cols.length ? [h('h2', { class: 'sec-tit' }, 'Colecciones'), lista(cols.map(g => fila(`#/genero/${g.id}`, g.nombre, n(g.ejemplares), true)))] : null,
    h('h2', { class: 'sec-tit' }, `Familias (${det.length})`),
    // «Sin determinar» agrupa los ejemplares que aún no se identifican: va al final y se dice así.
    lista([...ordenar(det, 'nombre').map(f => fila(`#/familia/${f.id}`, f.nombre, n(f.ejemplares))),
      ...pend.map(f => { const li = fila(`#/familia/${f.id}`, 'Sin determinar (por identificar)', n(f.ejemplares)); li.firstChild.classList.add('pendiente'); return li; })]),
  ];
}

function familia(id) {
  const f = C.F.get(id); if (!f) return null;
  const gs = ordenar(C.generos.filter(g => g.familiaId === id), 'nombre');
  return [migas([f.nombre]), etiqueta(f.nombre, [['Rango', 'Familia'], ['En el jardín', n(f.ejemplares)], ['Géneros', gs.length]]),
    parrafo(f.descripcion), h('h2', { class: 'sec-tit' }, 'Géneros'), lista(gs.map(g => fila(`#/genero/${g.id}`, g.nombre, n(g.ejemplares), true)))];
}

function genero(id) {
  const g = C.G.get(id); if (!g) return null;
  const f = C.F.get(g.familiaId);
  const ss = ordenar(C.especies.filter(s => s.generoId === id), 'cientifico');
  return [migas([f?.nombre, `#/familia/${f?.id}`], [g.nombre]), etiqueta(g.nombre, [['Rango', 'Género'], ['Familia', f?.nombre], ['En el jardín', n(g.ejemplares)]], true),
    parrafo(g.descripcion), h('h2', { class: 'sec-tit' }, 'Especies'), lista(ss.map(s => fila(`#/especie/${s.id}`, s.cientifico, n(s.ejemplares), true)))];
}

function especie(id) {
  const s = C.S.get(id); if (!s) return null;
  const g = C.G.get(s.generoId), f = g && C.F.get(g.familiaId);
  return [migas([f?.nombre, `#/familia/${f?.id}`], [g?.nombre, `#/genero/${g?.id}`], [s.cientifico]),
    etiqueta(s.cientifico, [['Nombre común', s.comun], ['Familia', f?.nombre], ['Género', g?.nombre], ['En el jardín', n(s.ejemplares)]], true),
    parrafo(s.descripcion), fotos(s.fotos, `Fotografía de ${s.cientifico} en el jardín`)];
}

function ejemplar(id) {
  const e = C.E.get(id); if (!e) return null;
  const s = C.S.get(e.especieId), g = s && C.G.get(s.generoId), f = g && C.F.get(g.familiaId);
  return [migas([f?.nombre, `#/familia/${f?.id}`], [s?.cientifico, `#/especie/${s?.id}`], [`Ejemplar ${e.id}`]),
    etiqueta(e.cientifico || s?.cientifico, [['Ejemplar', `Núm. ${e.id}`], ['Nombre común', e.comun || s?.comun], ['Especie', s && h('a', { href: `#/especie/${s.id}` }, h('i', {}, s.cientifico))], ['Familia', f?.nombre]], true),
    parrafo(e.descripcion || s?.descripcion), fotos(e.fotos, `Fotografía del ejemplar ${e.id}`)];
}

function buscar(q) {
  const t = q.trim().toLocaleLowerCase('es');
  const quita = x => (x || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');
  const hallado = t ? C.especies.filter(s => quita(s.cientifico).includes(quita(t)) || quita(s.comun).includes(quita(t))) : [];
  return [migas([`Búsqueda: ${q}`]), h('h2', { class: 'sec-tit' }, hallado.length ? `${hallado.length} especies` : 'Sin resultados'),
    hallado.length ? lista(ordenar(hallado, 'cientifico').map(s => fila(`#/especie/${s.id}`, s.comun ? `${s.cientifico} · ${s.comun}` : s.cientifico, n(s.ejemplares)))) : h('p', { class: 'wiki-aviso' }, 'Prueba con el nombre del género, por ejemplo «Agave».')];
}

function pinta() {
  const [, tipo = '', resto = ''] = location.hash.match(/^#\/([a-z]*)\/?(.*)$/) || [];
  const id = Number(resto);
  const q = new URLSearchParams(location.hash.split('?')[1] || '').get('q') || '';
  const vistas = { '': inicio, familia: () => familia(id), genero: () => genero(id), especie: () => especie(id), ejemplar: () => ejemplar(id), buscar: () => buscar(q) };
  const cont = (vistas[tipo] || inicio)() || [migas(['No encontrado']), h('p', { class: 'wiki-aviso' }, 'Ese registro no existe o ya no está en el catálogo.')];
  vista.replaceChildren(...[cont].flat(3).filter(Boolean));
  document.getElementById('q').value = q;
  if (tipo) document.getElementById('wiki').focus({ preventScroll: true });
}

document.querySelector('.buscador').addEventListener('submit', e => {
  e.preventDefault();
  location.hash = `#/buscar?q=${encodeURIComponent(document.getElementById('q').value)}`;
});

// Sin JS, el buscador de la portada llega como wiki/?q=…: se convierte en la ruta de búsqueda.
const qInicial = new URLSearchParams(location.search).get('q');
if (qInicial && !location.hash) history.replaceState(null, '', `./#/buscar?q=${encodeURIComponent(qInicial)}`);

fetch('datos/catalogo.json')
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(datos => {
    document.getElementById('resumen').textContent =
      `${datos.ejemplares.length} ejemplares · ${datos.especies.length} especies · ${datos.familias.filter(f => f.nombre !== 'Sin determinar').length} familias`;
    C = { ...datos, F: porId(datos.familias), G: porId(datos.generos), S: porId(datos.especies), E: porId(datos.ejemplares) };
    addEventListener('hashchange', () => { pinta(); scrollTo({ top: 0 }); });
    pinta();
  })
  .catch(() => vista.replaceChildren(h('p', { class: 'wiki-aviso' }, 'El catálogo todavía no está disponible. Vuelve a intentarlo más tarde.')));
