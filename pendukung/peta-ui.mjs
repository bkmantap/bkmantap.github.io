// Kendali yang sama di semua peta: pencarian, lembar filter, panel rekap, dan kartu rincian.
const $ = (id) => document.getElementById(id);
const el = (tag, teks) => { const e = document.createElement(tag); if (teks !== undefined) e.textContent = teks; return e; };
const L = window.L;
let peta, tanda, pembuka;

export function latarPeta(p, citra, osm) {
  peta = p;
  citra.addTo(peta);
  for (const r of document.querySelectorAll('input[name=latar]')) r.onchange = () => { const [pakai, lepas] = r.value === 'osm' ? [osm, citra] : [citra, osm]; lepas.remove(); pakai.addTo(peta); };
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Perbesar', zoomOutTitle: 'Perkecil' }).addTo(peta);
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(peta);
  peta.on('click', () => { if (!$('saran').hidden) $('saran').hidden = true; });
  // Keterangan sumber peta selalu tepat di atas kartu bawah, berapa pun tinggi kartunya.
  new ResizeObserver(() => document.body.style.setProperty('--bawah', `${$('bawah').offsetHeight + 16}px`)).observe($('bawah'));
}

// Ruang yang tertutup kendali, supaya wilayah yang dipilih tidak jatuh di baliknya.
export function tepi() {
  if (window.matchMedia('(min-width:900px)').matches) return { paddingTopLeft: [440, 32], paddingBottomRight: [32, 32] };
  return { paddingTopLeft: [16, 144], paddingBottomRight: [16, Math.min($('kartu').offsetHeight + 64, 280)] };
}

export function ringkas(judul, teks, galat = false) {
  $('tempat').textContent = judul;
  $('status').textContent = teks;
  $('status').classList.toggle('buruk', galat);
}

// baris: [nama, nilai] menjadi satu baris data; teks biasa atau elemen menjadi paragraf.
export function rincian(latlng, judul, baris) {
  tutupLembar();
  tanda?.remove();
  tanda = L.circleMarker(latlng, { radius: 8, color: '#13201B', weight: 3, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(peta);
  $('rincian-judul').textContent = judul;
  const dl = el('dl'), lain = [];
  for (const b of baris) {
    if (Array.isArray(b)) { const d = el('div'); d.append(el('dt', b[0]), el('dd', b[1])); dl.append(d); } else { const p = el('p'); p.className = 'kecil redup'; p.style.padding = '8px'; p.append(b); lain.push(p); }
  }
  $('rincian-isi').replaceChildren(dl, ...lain);
  $('kartu').hidden = true; $('rincian').hidden = false;
}
export function tutupRincian() {
  tanda?.remove(); tanda = null;
  $('rincian').hidden = true;
  $('kartu').hidden = !$('lembar').hidden;
}
$('rincian-tutup').onclick = tutupRincian;

function tutupLembar() { $('lembar').hidden = true; if ($('rincian').hidden) $('kartu').hidden = false; }
function bukaBagian(id) {
  if (id === 'lembar' && !$('lembar').hidden) return tutup();
  tutupRincian();
  $(id).hidden = false;
  if (id === 'lembar') $('kartu').hidden = true;
  $(id).querySelector('[data-tutup]').focus({ preventScroll: true });
}
export function tutup() {
  tutupLembar();
  $('rekap').hidden = true;
  pembuka?.focus({ preventScroll: true }); pembuka = null;
}
for (const b of document.querySelectorAll('[data-buka]')) b.onclick = () => { pembuka = b; bukaBagian(b.dataset.buka); };
for (const b of document.querySelectorAll('[data-tutup]')) b.onclick = tutup;
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('saran').hidden) { $('saran').hidden = true; return; }
  if (!$('lembar').hidden || !$('rekap').hidden) return tutup();
  tutupRincian();
});

// daftar: [{ nama, ket, pilih }]. Yang diawali kata pencarian tampil lebih dulu.
export function pencarian(daftar) {
  const kunci = daftar.map((x) => x.nama.toLowerCase());
  const cari = () => {
    const q = $('cari').value.trim().toLowerCase();
    if (q.length < 2) { $('saran').hidden = true; return; }
    const kena = [];
    kunci.forEach((n, i) => { const p = n.indexOf(q); if (p >= 0) kena.push([p ? 1 : 0, i]); });
    kena.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    $('saran').replaceChildren(...kena.slice(0, 20).map(([, i]) => {
      const li = el('li'), b = el('button', daftar[i].nama), s = el('small', daftar[i].ket);
      b.type = 'button'; s.className = 'redup'; s.style.display = 'block'; b.append(s);
      b.onclick = () => { $('saran').hidden = true; $('cari').value = ''; $('cari').blur(); tutup(); daftar[i].pilih(); };
      li.append(b); return li;
    }));
    if (!kena.length) { const li = el('li', 'Tidak ditemukan. Coba nama lain.'); li.className = 'redup'; $('saran').append(li); }
    $('saran').hidden = false;
  };
  $('cari').oninput = $('cari').onfocus = cari;
  $('cari').onkeydown = (e) => { if (e.key === 'Enter') $('saran').querySelector('button')?.click(); };
}
