{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FMT = {Vinyl:'Vinilo', CD:'CD', Cassette:'Casete'};
const FMT_PL = {Vinyl:'Vinilos', CD:'CDs', Cassette:'Casetes'};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const stage = $('#stage'), scrub = $('#scrub'), detail = $('#detail');
const nodes = new Map();
let all = [], list = [], pos = 0, target = 0, raf = 0, S = 300;
let view = 'flow', fmt = 'all', sort = 'artist', q = '', cur = -1;

const sortKey = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^(the|los|las|el|la|les|le)\s+/, '');
const fmtName = r => FMT[r.format] || r.format || '';
const coverHTML = r => r.cover
  ? `<img src="${esc(r.cover)}" alt="" loading="lazy" decoding="async" draggable="false">`
  : `<span class="ph">${esc(r.title)}</span>`;

function apply(keepId) {
  const qq = sortKey(q.trim());
  list = all.filter(r => (fmt === 'all' || r.format === fmt) &&
    (!qq || sortKey([r.artist, r.title, ...(r.labels || []).map(l => l.name)].join(' ')).includes(qq)));
  const by = {
    artist: (a, b) => sortKey(a.artist).localeCompare(sortKey(b.artist), 'es') || (a.year || 0) - (b.year || 0),
    year: (a, b) => (a.year || 9999) - (b.year || 9999) || sortKey(a.artist).localeCompare(sortKey(b.artist), 'es'),
    added: (a, b) => (b.added || '').localeCompare(a.added || '')
  };
  list.sort(by[sort]);
  let i = keepId != null ? list.findIndex(r => r.id === keepId) : -1;
  pos = target = Math.max(0, i);
  for (const n of nodes.values()) n.remove();
  nodes.clear();
  scrub.max = Math.max(0, list.length - 1);
  scrub.value = target;
  $('#empty').hidden = list.length > 0;
  $('#flow').hidden = view !== 'flow' || !list.length;
  $('#gridv').hidden = view !== 'grid' || !list.length;
  $('#statsv').hidden = view !== 'stats' || !list.length;
  if (view === 'flow') { measure(); render(); }
  else if (view === 'grid') grid();
  else stats();
  caption();
}

/* ---------- Cover Flow ---------- */
function measure() {
  S = Math.round(Math.min(stage.clientWidth * 0.44, stage.clientHeight * 0.6));
  stage.style.setProperty('--s', S + 'px');
}
function node(i) {
  let el = nodes.get(i);
  if (el) return el;
  const r = list[i];
  el = document.createElement('div');
  el.className = 'cv';
  el.dataset.i = i;
  el.innerHTML = `<div class="art">${coverHTML(r)}</div><div class="refl" aria-hidden="true">${coverHTML(r)}</div>`;
  stage.appendChild(el);
  nodes.set(i, el);
  return el;
}
function render() {
  if (!list.length) return;
  const span = Math.ceil(stage.clientWidth / (S * 0.2) / 2) + 2;
  const lo = Math.max(0, Math.floor(pos) - span), hi = Math.min(list.length - 1, Math.ceil(pos) + span);
  for (const [i, el] of nodes) if (i < lo || i > hi) { el.remove(); nodes.delete(i); }
  for (let i = lo; i <= hi; i++) {
    const d = i - pos, a = Math.abs(d), s = Math.sign(d), t = Math.min(a, 1);
    const x = s * (t * S * 0.6 + Math.max(0, a - 1) * S * 0.2);
    const el = node(i);
    el.style.transform = `translateX(${x.toFixed(1)}px) translateZ(${(-t * S * 0.55).toFixed(1)}px) rotateY(${(-s * t * 70).toFixed(2)}deg)`;
    el.style.zIndex = 1000 - Math.round(a * 10);
  }
}
function tick() {
  const d = target - pos;
  if (reduce || Math.abs(d) < 0.002) pos = target; else pos += d * 0.16;
  render();
  raf = pos !== target ? requestAnimationFrame(tick) : 0;
}
function go(i) {
  if (!list.length) return;
  target = Math.max(0, Math.min(list.length - 1, Math.round(i)));
  scrub.value = target;
  caption();
  if (!raf) raf = requestAnimationFrame(tick);
}
function caption(i = target) {
  const r = list[Math.round(i)];
  $('#n-title').textContent = r ? r.title : '';
  $('#n-artist').textContent = r ? r.artist : '';
  $('#n-meta').textContent = r ? [r.year, fmtName(r), r.country].filter(Boolean).join(' · ') : '';
}

let drag = null, wheelAcc = 0;
stage.addEventListener('pointerdown', e => {
  if (!list.length || e.button > 0) return;
  drag = {x: e.clientX, p: pos, moved: false, id: e.pointerId};
});
stage.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (!drag.moved && Math.abs(dx) > 6) { drag.moved = true; stage.setPointerCapture(drag.id); }
  if (!drag.moved) return;
  pos = target = Math.max(0, Math.min(list.length - 1, drag.p - dx / (S * 0.32)));
  render();
  caption(pos);
});
const endDrag = e => {
  if (!drag) return;
  const moved = drag.moved;
  drag = null;
  if (moved) { go(pos); return; }
  const el = e.target.closest && e.target.closest('.cv');
  if (!el) return;
  const i = +el.dataset.i;
  if (i === target) open(i); else go(i);
};
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', () => { if (drag) { drag = null; go(pos); } });
stage.addEventListener('wheel', e => {
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (!d) return;
  e.preventDefault();
  wheelAcc += d;
  if (Math.abs(wheelAcc) > 45) { go(target + Math.sign(wheelAcc)); wheelAcc = 0; }
}, {passive: false});
scrub.addEventListener('input', () => go(+scrub.value));
new ResizeObserver(() => { if (view === 'flow' && list.length) { measure(); render(); } }).observe(stage);

/* ---------- Grilla ---------- */
function grid() {
  $('#grid').innerHTML = list.map((r, i) =>
    `<button type="button" class="gi" data-i="${i}"><span class="art">${coverHTML(r)}</span><span class="gt">${esc(r.title)}</span><span class="ga">${esc(r.artist)}</span></button>`).join('');
}
$('#grid').addEventListener('click', e => {
  const b = e.target.closest('.gi');
  if (b) open(+b.dataset.i);
});

/* ---------- Stats ---------- */
const count = arr => { const m = {}; for (const k of arr) if (k) m[k] = (m[k] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const durOf = r => (r.tracks || []).filter(t => !t.h).reduce((a, t) => a + toSec(t.dur), 0);
const num = n => n.toLocaleString('es-CL');
function bars(rows, opts = {}) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return rows.map(([k, v]) => {
    const inner = `<span class="bl">${esc(k)}</span><span class="bt"><i style="width:${(v / max * 100).toFixed(1)}%"></i></span><span class="bn">${v}</span>`;
    return opts.click ? `<button type="button" class="bar" data-q="${esc(k)}">${inner}</button>` : `<div class="bar">${inner}</div>`;
  }).join('');
}
function stats() {
  const L = list, ft = r => r.formatText || '';
  const withDur = L.filter(r => durOf(r) > 0);
  const avg = withDur.length ? withDur.reduce((a, r) => a + durOf(r), 0) / withDur.length : 0;
  const hours = Math.round(avg * L.length / 3600);
  const tracks = L.reduce((a, r) => a + (r.tracks || []).filter(t => !t.h).length, 0);
  const fm = count(L.map(r => r.format));
  const kpis = [[L.length, 'discos'], ...fm.map(([k, v]) => [v, (FMT_PL[k] || k).toLowerCase()]),
    [new Set(L.map(r => r.artist)).size, 'artistas'], [num(tracks), 'canciones'], [hours, 'horas de música (aprox.)']];
  const decades = count(L.map(r => r.year ? Math.floor(r.year / 10) * 10 + 's' : '')).sort((a, b) => a[0].localeCompare(b[0]));
  const ed = [
    ['Reediciones', L.filter(r => /Reissue/.test(ft(r))).length],
    ['Remasterizados', L.filter(r => /Remaster/.test(ft(r))).length],
    ['180 g', L.filter(r => /180/.test(ft(r))).length],
    ['Ediciones limitadas', L.filter(r => /Limited/.test(ft(r))).length],
    ['Vinilos de color', L.filter(r => /\b(Red|Blue|White|Clear|Silver|Turquoise|Green|Yellow|Orange|Pink|Purple|Gold|Marbled|Splatter|Transparent)\b/.test(ft(r))).length],
    ['Dobles o más', L.filter(r => /^\d+ ×/.test(ft(r))).length],
    ['Compilados', L.filter(r => /Compilation/.test(ft(r))).length],
    ['Singles y EPs', L.filter(r => /\b(Single|EP)\b/.test(ft(r))).length]
  ].filter(x => x[1]);
  const idx = r => list.indexOf(r);
  const mini = arr => `<div class="mini">${arr.map(r => `<button type="button" data-i="${idx(r)}"><span class="art">${coverHTML(r)}</span><span class="gt">${esc(r.title)}</span><span class="ga">${esc(r.artist)} · ${esc(r.year || '')}</span></button>`).join('')}</div>`;
  const dated = L.filter(r => r.year);
  const oldest = [...dated].sort((a, b) => a.year - b.year).slice(0, 3);
  const recent = [...L].sort((a, b) => (b.added || '').localeCompare(a.added || '')).slice(0, 3);
  $('#statsv').innerHTML = `
    <div class="kpis">${kpis.map(([v, l]) => `<div class="kpi"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>
    <div class="sgrid">
      <div class="sbox"><h3>Artistas con más discos</h3>${bars(count(L.map(r => r.artist)).slice(0, 10), {click: true})}</div>
      <div class="sbox"><h3>Géneros</h3>${bars(count(L.flatMap(r => r.genres || [])).slice(0, 10))}</div>
      <div class="sbox"><h3>Estilos</h3>${bars(count(L.flatMap(r => r.styles || [])).slice(0, 12))}</div>
      <div class="sbox"><h3>País del prensaje</h3>${bars(count(L.map(r => r.country)).slice(0, 10))}</div>
      <div class="sbox"><h3>Sellos</h3>${bars(count(L.flatMap(r => [...new Set((r.labels || []).map(l => l.name))])).slice(0, 10), {click: true})}</div>
      <div class="sbox"><h3>Década del prensaje</h3>${bars(decades)}<p class="note">Año de la edición que tienes, no del lanzamiento original.${L.length - dated.length ? ` ${L.length - dated.length} sin año en Discogs.` : ''}</p></div>
      <div class="sbox"><h3>Ediciones</h3><div class="chips">${ed.map(([k, v]) => `<span class="chip"><b>${v}</b>${esc(k)}</span>`).join('')}</div></div>
      <div class="sbox"><h3>Prensajes más antiguos</h3>${mini(oldest)}</div>
      <div class="sbox"><h3>Últimos agregados</h3>${mini(recent)}</div>
    </div>`;
}
$('#statsv').addEventListener('click', e => {
  const b = e.target.closest('button.bar');
  if (b) {
    q = b.dataset.q; $('#q').value = q; view = 'grid';
    for (const x of $('#view').children) x.setAttribute('aria-pressed', x.dataset.v === 'grid');
    apply(); scrollTo(0, 0); return;
  }
  const m = e.target.closest('.mini button');
  if (m) open(+m.dataset.i);
});

/* ---------- Ficha ---------- */
const toSec = d => { const p = (d || '').split(':').map(Number); return p.some(isNaN) || !d ? 0 : p.reduce((a, b) => a * 60 + b, 0); };
const fmtSec = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };

function open(i) {
  const r = list[i];
  if (!r) return;
  cur = i;
  $('#d-cover').innerHTML = coverHTML(r);
  $('#d-artist').textContent = r.artist;
  $('#d-title').textContent = r.title;
  const genres = [...(r.genres || []), ...(r.styles || [])].join(', ');
  const added = r.added ? new Date(r.added).toLocaleDateString('es-CL', {day: 'numeric', month: 'long', year: 'numeric'}) : '';
  const rows = [
    ['Año', r.year || ''],
    ['Lanzamiento', r.released && String(r.released) !== String(r.year) ? r.released : ''],
    ['País', r.country],
    ['Sello', (r.labels || []).map(l => l.catno && l.catno !== 'none' ? `${l.name} — ${l.catno}` : l.name).join('\n')],
    ['Edición', r.formatText || fmtName(r)],
    ['Género', genres],
    ['En la colección', added]
  ].filter(x => x[1]);
  $('#d-meta').innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v).replace(/\n/g, '<br>')}</dd>`).join('');

  const tracks = r.tracks || [];
  const hasHeads = tracks.some(t => t.h);
  let side = '', html = '', total = 0, allDur = tracks.length > 0;
  for (const t of tracks) {
    if (t.h) { html += `<li class="h">${esc(t.title)}</li>`; continue; }
    const m = /^([A-Z])\d/.exec(t.pos || '');
    if (!hasHeads && r.format === 'Vinyl' && m && m[1] !== side) { side = m[1]; html += `<li class="h">Lado ${esc(side)}</li>`; }
    const s = toSec(t.dur);
    if (s) total += s; else allDur = false;
    html += `<li><span class="p">${esc(t.pos)}</span><span>${esc(t.title)}</span><span class="t">${esc(t.dur)}</span></li>`;
  }
  $('#d-tracks').innerHTML = html;
  $('#d-total').textContent = allDur && total ? `${tracks.filter(t => !t.h).length} temas · ${fmtSec(total)}` : '';
  $('#d-trackbox').hidden = !tracks.length;
  $('#d-notes').textContent = r.notes || '';
  $('#d-notesbox').hidden = !r.notes;
  $('#d-notesbox').open = false;
  const link = $('#d-link');
  link.href = r.url || '#';
  link.hidden = !r.url;
  $('#d-prev').disabled = i <= 0;
  $('#d-next').disabled = i >= list.length - 1;
  detail.hidden = false;
  detail.scrollTop = 0;
  document.body.classList.add('lock');
  try { history.replaceState(null, '', '#disco-' + r.id); } catch {}
  $('#d-close').focus({preventScroll: true});
}
function close() {
  detail.hidden = true;
  document.body.classList.remove('lock');
  try { history.replaceState(null, '', location.pathname + location.search); } catch {}
  if (view === 'flow') { go(cur); stage.focus({preventScroll: true}); }
}
$('#d-close').addEventListener('click', close);
$('#d-prev').addEventListener('click', () => open(cur - 1));
$('#d-next').addEventListener('click', () => open(cur + 1));
detail.addEventListener('click', e => { if (e.target === detail) close(); });

document.addEventListener('keydown', e => {
  if (!detail.hidden) {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft' && cur > 0) open(cur - 1);
    else if (e.key === 'ArrowRight' && cur < list.length - 1) open(cur + 1);
    return;
  }
  if (view !== 'flow' || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  const k = {ArrowLeft: -1, ArrowRight: 1}[e.key];
  if (k) { e.preventDefault(); go(target + k); }
  else if (e.key === 'Enter') { e.preventDefault(); open(target); }
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(list.length - 1);
});

/* ---------- Controles ---------- */
function setFormats() {
  const counts = {};
  for (const r of all) counts[r.format] = (counts[r.format] || 0) + 1;
  const keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const btns = [['all', 'Todos']].concat(keys.map(k => [k, FMT_PL[k] || k]));
  $('#fmt').innerHTML = btns.map(([k, l]) => `<button type="button" data-f="${esc(k)}" aria-pressed="${k === fmt}">${esc(l)}</button>`).join('');
  $('#fmt').hidden = keys.length < 2;
  $('#count').textContent = `${all.length} discos` + (keys.length > 1 ? ' · ' + keys.map(k => `${counts[k]} ${(FMT_PL[k] || k).toLowerCase()}`).join(' · ') : '');
}
$('#fmt').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  fmt = b.dataset.f;
  for (const x of $('#fmt').children) x.setAttribute('aria-pressed', x === b);
  apply(list[target]?.id);
});
$('#view').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.dataset.v === view) return;
  view = b.dataset.v;
  for (const x of $('#view').children) x.setAttribute('aria-pressed', x === b);
  try { localStorage.setItem('discos-vista', view); } catch {}
  apply(list[target]?.id);
});
$('#sort').addEventListener('change', e => { sort = e.target.value; apply(list[target]?.id); });
let qt;
$('#q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { q = e.target.value; apply(); }, 120); });

/* ---------- Carga ---------- */
fetch('data/collection.json', {cache: 'no-cache'})
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(data => {
    all = data.items || [];
    $('#loading').hidden = true;
    try { const v = localStorage.getItem('discos-vista'); if (v === 'grid' || v === 'flow' || v === 'stats') view = v; } catch {}
    for (const x of $('#view').children) x.setAttribute('aria-pressed', x.dataset.v === view);
    setFormats();
    if (data.updated) {
      const d = new Date(data.updated).toLocaleDateString('es-CL', {day: 'numeric', month: 'long', year: 'numeric'});
      $('#upd').textContent = data.sample ? 'Vista previa con discos de ejemplo' : `Actualizado el ${d} desde Discogs`;
    }
    if (!all.length) { $('#empty').textContent = 'La colección todavía no se ha sincronizado con Discogs.'; }
    apply();
    const m = /^#disco-(\d+)$/.exec(location.hash);
    if (m) { const i = list.findIndex(r => String(r.id) === m[1]); if (i >= 0) { go(i); pos = target; render(); open(i); } }
  })
  .catch(() => { $('#loading').textContent = 'No se pudo cargar la colección.'; });
}
