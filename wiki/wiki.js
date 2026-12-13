// Wiki pública en columnas: familia → género → especie → letrero, de izquierda a derecha.
// Lee el catálogo estático que exporta scripts/exportar-wiki.mjs y navega por hash
// (#/familia/3, #/genero/1, #/especie/4, #/ejemplar/120, #/buscar?q=agave). Nunca llama al API.
// Los textos vienen de la base de datos, así que todo se pinta con textContent, nunca con innerHTML.
const vista = document.getElementById('vista');
const COLECCIONES = ['Agave', 'Pinus', 'Quercus'];   // las colecciones temáticas del JEJ son géneros
const PENDIENTE = 'Sin determinar';

const h = (tag, props = {}, ...hijos) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') { if (v) el.className = v; } else if (v != null && v !== false) el.setAttribute(k, v);
  }
  for (const c of hijos.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
};
const n = x => x === 1 ? '1 ejemplar' : `${x} ejemplares`;
const nombre = (t, cursiva) => cursiva ? h('i', {}, t) : t;
const etiqueta = (titulo, filas, cursiva) => h('div', { class: 'etiqueta' },
  h('b', { class: cursiva ? 'cientifico' : null }, titulo),
  h('dl', {}, filas.filter(([, v]) => v != null && v !== '').map(([t, v]) => [h('dt', {}, t), h('dd', {}, v)])));
const parrafo = t => t ? h('p', { class: 'wiki-desc' }, t) : null;
const fotos = (ids, alt) => ids?.length ? h('div', { class: 'wiki-fotos' }, ids.map(id =>
  h('img', { src: `fotos/${id}.webp`, alt, loading: 'lazy', width: 1000, height: 750 }))) : null;

let C;
const porId = arr => new Map(arr.map(x => [x.id, x]));
const ordenar = (arr, k) => [...arr].sort((a, b) => (a[k] || '').localeCompare(b[k] || '', 'es'));

// Una columna: título con su cifra y filas enlazadas; la elegida va en tinta (aria-current).
function columna(titulo, filas, vacio, actual) {
  const cuerpo = filas
    ? h('ul', {}, filas.map(f => h('li', {}, h('a', { href: f.href, 'aria-current': f.sel ? 'true' : null, class: f.pend ? 'pendiente' : null },
        h('span', {}, nombre(f.texto, f.cursiva)), h('b', {}, f.cifra)))))
    : h('p', { class: 'col-vacia' }, vacio);
  return h('section', { class: `col${actual ? ' actual' : ''}`, 'aria-label': titulo }, h('h2', {}, titulo), cuerpo);
}

function ficha({ f, g, s, e }) {
  if (e || s) {
    const ej = C.ejemplares.filter(x => x.especieId === s.id).sort((a, b) => a.id - b.id);
    return [
      etiqueta(e ? (e.cientifico || s.cientifico) : s.cientifico, [
        e && ['Ejemplar', `Núm. ${e.id}`],
        ['Nombre común', (e && e.comun) || s.comun],
        ['Familia', f?.nombre], ['Género', g && h('i', {}, g.nombre)],
        ['En el jardín', n(s.ejemplares)],
      ].filter(Boolean), true),
      parrafo((e && e.descripcion) || s.descripcion),
      fotos(e ? e.fotos : s.fotos, e ? `Fotografía del ejemplar ${e.id}` : `Fotografía de ${s.cientifico} en el jardín`),
      ej.length ? [h('h3', { class: 'ficha-sub' }, `Ejemplares (${ej.length})`),
        h('ul', { class: 'ejemplares', 'aria-label': 'Números de ejemplar' }, ej.map(x => h('li', {}, h('a', { href: `#/ejemplar/${x.id}`, 'aria-current': e && x.id === e.id ? 'true' : null }, x.id))))] : null,
    ];
  }
  if (g) return [etiqueta(g.nombre, [['Rango', 'Género'], ['Familia', f?.nombre], ['En el jardín', n(g.ejemplares)]], true), parrafo(g.descripcion),
    h('p', { class: 'col-vacia' }, 'Elige una especie para ver su ficha y sus ejemplares.')];
  if (f) return [etiqueta(f.nombre === PENDIENTE ? 'Por identificar' : f.nombre, [['Rango', 'Familia'], ['En el jardín', n(f.ejemplares)]]), parrafo(f.descripcion),
    h('p', { class: 'col-vacia' }, 'Elige un género.')];
  const cols = COLECCIONES.map(x => C.generos.find(y => y.nombre === x)).filter(Boolean);
  return [h('h3', { class: 'ficha-sub' }, 'Colecciones del jardín'),
    h('ul', { class: 'indice-lista' }, cols.map(x => h('li', {}, h('a', { href: `#/genero/${x.id}` }, h('span', {}, h('i', {}, x.nombre)), h('b', {}, n(x.ejemplares)))))),
    h('p', { class: 'col-vacia' }, 'O elige una familia en la primera columna.')];
}

function arbol(sel) {
  const { f, g, s } = sel;
  const det = ordenar(C.familias.filter(x => x.nombre !== PENDIENTE), 'nombre');
  const fams = [...det, ...C.familias.filter(x => x.nombre === PENDIENTE)];
  const gens = f && ordenar(C.generos.filter(x => x.familiaId === f.id), 'nombre');
  const esps = g && ordenar(C.especies.filter(x => x.generoId === g.id), 'cientifico');
  // En el teléfono solo se ve una columna: la siguiente elección, o la ficha al final.
  const nivel = s ? 3 : g ? 2 : f ? 1 : 0;
  return h('div', { class: 'columnas' },
    columna(`Familia · ${det.length}`, fams.map(x => ({ href: `#/familia/${x.id}`, texto: x.nombre === PENDIENTE ? 'Por identificar' : x.nombre, cifra: x.ejemplares, sel: x === f, pend: x.nombre === PENDIENTE })), '', nivel === 0),
    columna(gens ? `Género · ${gens.length}` : 'Género', gens?.map(x => ({ href: `#/genero/${x.id}`, texto: x.nombre, cifra: x.ejemplares, cursiva: true, sel: x === g })), 'Elige una familia.', nivel === 1),
    columna(esps ? `Especie · ${esps.length}` : 'Especie', esps?.map(x => ({ href: `#/especie/${x.id}`, texto: x.cientifico, cifra: x.ejemplares, cursiva: true, sel: x === s })), 'Elige un género.', nivel === 2),
    h('section', { class: `wiki-ficha${nivel === 3 ? ' actual' : ''}`, 'aria-label': 'Ficha' }, ficha(sel)));
}

function buscar(q) {
  const quita = x => (x || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');
  const t = quita(q.trim());
  const hallado = t ? ordenar(C.especies.filter(s => quita(s.cientifico).includes(t) || quita(s.comun).includes(t)), 'cientifico') : [];
  return h('div', { class: 'resultados' },
    h('h2', { class: 'sec-tit' }, hallado.length ? `${hallado.length} especies para «${q}»` : `Sin resultados para «${q}»`),
    hallado.length
      ? h('ul', { class: 'indice-lista' }, hallado.map(s => h('li', {}, h('a', { href: `#/especie/${s.id}` },
          h('span', {}, h('i', {}, s.cientifico), s.comun ? ` · ${s.comun}` : ''), h('b', {}, n(s.ejemplares))))))
      : h('p', { class: 'wiki-aviso' }, 'Prueba con el nombre del género, por ejemplo «Agave», o con un nombre común como «encino».'));
}

function migas(pasos) {
  document.getElementById('migas').replaceChildren(...[h('a', { href: '#/' }, 'Plantas'),
    ...pasos.filter(Boolean).map(([t, href, cursiva]) => [' / ', href ? h('a', { href }, nombre(t, cursiva)) : h('span', {}, nombre(t, cursiva))])].flat(Infinity));
}

function pinta() {
  const [, tipo = '', resto = ''] = location.hash.match(/^#\/([a-z]*)\/?([^?]*)/) || [];
  const id = Number(resto);
  const q = new URLSearchParams(location.hash.split('?')[1] || '').get('q') || '';
  document.getElementById('q').value = q;
  if (tipo === 'buscar') { migas([[`Búsqueda: ${q}`]]); vista.replaceChildren(buscar(q)); return; }
  // Del nivel más hondo se deduce el resto del árbol.
  const e = tipo === 'ejemplar' ? C.E.get(id) : null;
  const s = e ? C.S.get(e.especieId) : tipo === 'especie' ? C.S.get(id) : null;
  const g = s ? C.G.get(s.generoId) : tipo === 'genero' ? C.G.get(id) : null;
  const f = g ? C.F.get(g.familiaId) : tipo === 'familia' ? C.F.get(id) : null;
  if (tipo && !(f || g || s || e)) {
    migas([['No encontrado']]);
    vista.replaceChildren(h('p', { class: 'wiki-aviso' }, 'Ese registro no existe o ya no está en el catálogo.'));
    return;
  }
  migas([f && [f.nombre === PENDIENTE ? 'Por identificar' : f.nombre, g || e ? `#/familia/${f.id}` : null],
    g && [g.nombre, s ? `#/genero/${g.id}` : null, true], s && [s.cientifico, e ? `#/especie/${s.id}` : null, true], e && [`Ejemplar ${e.id}`]]);
  vista.replaceChildren(arbol({ f, g, s, e }));
  // La fila elegida queda a la vista dentro de su columna, sin mover la página.
  vista.querySelectorAll('.col [aria-current="true"]').forEach(a => {
    const ul = a.closest('ul');
    const li = a.parentElement;
    if (li.offsetTop - ul.offsetTop > ul.clientHeight - li.offsetHeight) ul.scrollTop = li.offsetTop - ul.offsetTop - ul.clientHeight / 3;
  });
}

document.querySelector('.buscador').addEventListener('submit', ev => {
  ev.preventDefault();
  location.hash = `#/buscar?q=${encodeURIComponent(document.getElementById('q').value)}`;
});

// Sin JS, el buscador de la portada llega como wiki/?q=…: se convierte en la ruta de búsqueda.
const qInicial = new URLSearchParams(location.search).get('q');
if (qInicial && !location.hash) history.replaceState(null, '', `./#/buscar?q=${encodeURIComponent(qInicial)}`);

fetch('datos/catalogo.json')
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(datos => {
    document.getElementById('resumen').textContent =
      `${datos.ejemplares.length} ejemplares · ${datos.especies.length} especies · ${datos.familias.filter(f => f.nombre !== PENDIENTE).length} familias`;
    C = { ...datos, F: porId(datos.familias), G: porId(datos.generos), S: porId(datos.especies), E: porId(datos.ejemplares) };
    addEventListener('hashchange', () => {
      pinta();
      // En el teléfono cada paso es una pantalla nueva: se vuelve arriba. En escritorio la página no se mueve.
      if (matchMedia('(max-width: 48rem)').matches) scrollTo({ top: 0 });
    });
    pinta();
  })
  .catch(() => vista.replaceChildren(h('p', { class: 'wiki-aviso' }, 'El catálogo todavía no está disponible. Vuelve a intentarlo más tarde.')));
