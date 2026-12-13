// Exporta el catálogo de CuFlora a archivos estáticos para la wiki pública (wiki/).
// La llave de API solo vive aquí (variable de entorno, secreto de GitHub): el navegador
// del visitante descarga wiki/datos/catalogo.json y wiki/fotos/*.webp, nunca llama al API.
//
//   CUFLORA_API_KEY=cuf_… [CUFLORA_API_URL=https://cuflora.kawi.page] node scripts/exportar-wiki.mjs
//
// Solo se copia una lista cerrada de campos (ADR-0025): nada de ubicación, reportes ni personas.
import { mkdir, writeFile, readdir, rm, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', 'wiki');
const API = (process.env.CUFLORA_API_URL || 'https://cuflora.kawi.page').replace(/\/$/, '');
const LLAVE = process.env.CUFLORA_API_KEY;
if (!LLAVE?.startsWith('cuf_')) {
  console.error('Falta CUFLORA_API_KEY (una llave de solo lectura que empieza con cuf_).');
  process.exit(1);
}
// Cloudflare bloquea agentes genéricos; el nombre propio también deja rastro claro en la bitácora.
const CABECERAS = { authorization: `Bearer ${LLAVE}`, 'user-agent': 'cuflora-wiki-export/1.0' };

async function pide(ruta, conLlave = true) {
  for (let intento = 1; ; intento++) {
    const r = await fetch(API + ruta, { headers: conLlave ? CABECERAS : { 'user-agent': CABECERAS['user-agent'] } });
    if (r.ok) return r;
    // Nunca se imprime la llave ni las cabeceras: solo la ruta y el estado.
    if (intento === 3 || r.status < 500) throw new Error(`${r.status} en ${ruta}`);
    await new Promise(res => setTimeout(res, 2000 * intento));
  }
}

async function todos(recurso, incluye = []) {
  const fuera = [];
  const extra = incluye.map(i => `&in.${i}=true`).join('');
  for (let pagina = 1; ; pagina++) {
    const { data, pagination } = await (await pide(`/${recurso}?pageSize=100&pageNumber=${pagina}${extra}`)).json();
    fuera.push(...data);
    if (!pagination?.hasNextPage) return fuera;
  }
}

const texto = v => (typeof v === 'string' && v.trim() ? v.trim() : null);
// En la base hay nombres comunes de relleno («x»): se tratan como vacíos.
const comun = v => { const t = texto(v); return t && t.length > 1 ? t : null; };

const [familias, generos, especies, plantas] = await Promise.all([
  todos('family'),
  todos('genus', ['family']),
  todos('species', ['genus']),
  todos('plants', ['species', 'images']),
]);

const ejemplares = plantas
  .filter(p => p.enabled !== false && p.species)
  .map(p => ({
    id: p.id,
    especieId: p.species.id,
    cientifico: texto(p.scientificName),
    comun: comun(p.commonName),
    descripcion: texto(p.description),
    fotos: (p.images || []).map(i => i.imageId).filter(Number.isInteger),
  }));

const fotosDe = new Map();
for (const e of ejemplares) for (const f of e.fotos) (fotosDe.get(e.especieId) ?? fotosDe.set(e.especieId, []).get(e.especieId)).push(f);

const catalogo = {
  familias: familias.filter(f => f.enabled !== false).map(f => ({
    id: f.id, nombre: texto(f.name), descripcion: texto(f.description), ejemplares: f.plantCount ?? 0,
  })),
  generos: generos.filter(g => g.enabled !== false && g.family).map(g => ({
    id: g.id, familiaId: g.family.id, nombre: texto(g.name), descripcion: texto(g.description), ejemplares: g.plantCount ?? 0,
  })),
  especies: especies.filter(s => s.enabled !== false && s.genus).map(s => ({
    id: s.id, generoId: s.genus.id, cientifico: texto(s.scientificName), comun: comun(s.commonName),
    descripcion: texto(s.description), ejemplares: s.plantCount ?? 0, fotos: (fotosDe.get(s.id) || []).slice(0, 6),
  })),
  ejemplares,
};

// Fotos: reducidas a 1000 px en WebP y sin metadatos (el EXIF puede traer coordenadas GPS).
const DIR_FOTOS = join(RAIZ, 'fotos');
await mkdir(DIR_FOTOS, { recursive: true });
const usadas = new Set(ejemplares.flatMap(e => e.fotos));
const conversor = ['magick', 'convert'].find(c => { try { execFileSync(c, ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } });
if (!conversor) throw new Error('Se necesita ImageMagick (magick o convert) para reducir las fotos.');
const existe = p => access(p).then(() => true, () => false);
for (const id of usadas) {
  const destino = join(DIR_FOTOS, `${id}.webp`);
  if (await existe(destino)) continue;            // ya exportada: las imágenes no cambian de contenido
  const original = Buffer.from(await (await pide(`/images/${id}`, false)).arrayBuffer());
  const tmp = join(DIR_FOTOS, `${id}.orig`);
  await writeFile(tmp, original);
  execFileSync(conversor, [tmp, '-auto-orient', '-strip', '-resize', '1000x1000>', '-quality', '72', destino]);
  await rm(tmp);
}
for (const f of await readdir(DIR_FOTOS)) {           // borra fotos que ya nadie usa
  if (!usadas.has(Number(f.split('.')[0]))) await rm(join(DIR_FOTOS, f));
}

await mkdir(join(RAIZ, 'datos'), { recursive: true });
await writeFile(join(RAIZ, 'datos', 'catalogo.json'), JSON.stringify(catalogo));
console.log(`Wiki exportada: ${catalogo.familias.length} familias, ${catalogo.generos.length} géneros, ` +
  `${catalogo.especies.length} especies, ${ejemplares.length} ejemplares, ${usadas.size} fotos.`);
