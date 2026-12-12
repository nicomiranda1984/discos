// Baja la colección de Discogs a data/collection.json y las carátulas a covers/.
// Se ejecuta en GitHub Actions con el secreto DISCOGS_TOKEN.
// Solo pide el detalle (canciones, país, edición) de los discos nuevos.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const USER = process.env.DISCOGS_USER || 'nicomiranda';
const TOKEN = process.env.DISCOGS_TOKEN;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'collection.json');
const COVERS = path.join(ROOT, 'covers');
const API = 'https://api.discogs.com';
const UA = 'DiscosNicoMiranda/1.0 +https://nicomiranda.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));

if (!TOKEN) {
  console.warn('Falta el secreto DISCOGS_TOKEN: se publica la colección sin actualizar.');
  process.exit(0);
}

async function get(url, tries = 0) {
  const r = await fetch(url.startsWith('http') ? url : API + url, {
    headers: { 'User-Agent': UA, Authorization: `Discogs token=${TOKEN}` }
  });
  if (r.status === 429 && tries < 5) {
    console.log('Límite de Discogs alcanzado, esperando 60 s…');
    await sleep(60000);
    return get(url, tries + 1);
  }
  if (!r.ok) throw new Error(`Discogs respondió ${r.status} en ${url}`);
  const left = Number(r.headers.get('x-discogs-ratelimit-remaining') ?? 60);
  await sleep(left < 5 ? 5000 : 1100);
  return r.json();
}

const clean = s => (s || '').replace(/\s\(\d+\)$/, '').trim();
const artists = list => (list || [])
  .map(a => clean(a.anv || a.name) + (a.join ? (a.join === ',' ? ', ' : ` ${a.join} `) : ''))
  .join('').trim();
const notes = s => (s || '')
  .replace(/\[url=[^\]]+\]([^[]*)\[\/url\]/g, '$1')
  .replace(/\[[almr]=([^\]]+)\]/g, '$1')
  .replace(/\[[almr]\d+\]/g, '')
  .replace(/\[\/?[biu]\]/g, '')
  .trim();
const exists = p => fs.access(p).then(() => true, () => false);

async function cover(id, url) {
  if (!url || url.includes('spacer.gif')) return null;
  const file = path.join(COVERS, `${id}.jpg`);
  if (await exists(file)) return `covers/${id}.jpg`;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(String(r.status));
    await fs.writeFile(file, Buffer.from(await r.arrayBuffer()));
    await sleep(250);
    return `covers/${id}.jpg`;
  } catch (e) {
    console.warn(`Sin carátula para ${id}: ${e.message}`);
    return null;
  }
}

function formatText(fmts) {
  return (fmts || []).map(x => [
    Number(x.qty) > 1 ? `${x.qty} × ${x.name}` : x.name,
    ...(x.descriptions || []),
    x.text
  ].filter(Boolean).join(', ')).join(' + ');
}

async function main() {
  await fs.mkdir(COVERS, { recursive: true });
  await fs.mkdir(path.dirname(OUT), { recursive: true });

  const prev = {};
  try {
    for (const r of JSON.parse(await fs.readFile(OUT, 'utf8')).items || []) if (r.full) prev[r.id] = r;
  } catch {}

  const folders = {};
  for (const f of (await get(`/users/${USER}/collection/folders`)).folders || []) folders[f.id] = f.name;

  const raw = [];
  for (let p = 1; ; p++) {
    const j = await get(`/users/${USER}/collection/folders/0/releases?per_page=100&page=${p}&sort=added&sort_order=desc`);
    raw.push(...(j.releases || []));
    console.log(`Página ${p} de ${j.pagination.pages}`);
    if (p >= j.pagination.pages) break;
  }

  const items = [];
  let fresh = 0;
  for (const it of raw) {
    const b = it.basic_information;
    let rec = prev[b.id] ? { ...prev[b.id] } : null;
    if (!rec) {
      fresh++;
      console.log(`Nuevo ${fresh}: ${artists(b.artists)} — ${b.title}`);
      let d = null;
      try { d = await get(`/releases/${b.id}`); } catch (e) { console.warn(e.message); }
      const fmts = d?.formats || b.formats || [];
      rec = {
        id: b.id,
        title: b.title,
        artist: artists(d?.artists || b.artists),
        year: d?.year || b.year || null,
        released: d?.released || '',
        country: d?.country || '',
        format: fmts[0]?.name || 'Otro',
        formatText: formatText(fmts),
        labels: (d?.labels || b.labels || []).map(l => ({ name: clean(l.name), catno: l.catno })),
        genres: d?.genres || b.genres || [],
        styles: d?.styles || b.styles || [],
        tracks: (d?.tracklist || []).map(t => {
          const x = { pos: t.position, title: t.title, dur: t.duration };
          if (t.type_ === 'heading') x.h = 1;
          return x;
        }),
        notes: notes(d?.notes),
        url: d?.uri || `https://www.discogs.com/release/${b.id}`,
        full: !!d,
        cover: await cover(b.id, d?.images?.find(i => i.type === 'primary')?.uri || d?.images?.[0]?.uri || b.cover_image)
      };
    } else if (!rec.cover) {
      rec.cover = await cover(b.id, b.cover_image);
    }
    rec.added = it.date_added;
    rec.folder = folders[it.folder_id] || '';
    rec.rating = it.rating || 0;
    items.push(rec);
  }

  const keep = new Set(items.map(r => `${r.id}.jpg`));
  for (const f of await fs.readdir(COVERS)) {
    if (f.endsWith('.jpg') && !keep.has(f)) await fs.unlink(path.join(COVERS, f));
  }

  await fs.writeFile(OUT, JSON.stringify({ user: USER, updated: new Date().toISOString(), items }));
  console.log(`Listo: ${items.length} discos (${fresh} nuevos).`);
}

main().catch(e => { console.error(e); process.exit(1); });
