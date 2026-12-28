const L = window.L;
const $ = (id) => document.getElementById(id);
const el = (tag, teks) => { const e = document.createElement(tag); if (teks !== undefined) e.textContent = teks; return e; };
const angka = (n, d = 1) => n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const rapi = (s) => s.charAt(0) + s.slice(1).toLowerCase();

const BIRU = '#2F7FE0', SATELIT = '#FF5FD2';
const WARNA = {
  kondisi: ['#2FA84F', '#F2C81E', '#E0362C', '#9AA0A6'],
  perkerasan: ['#2F7FE0', '#8E5BD0', '#A8703A', '#E3B23C', '#2B2B2B', '#9AA0A6'],
};

// Koordinat disimpan sebagai selisih (derajat x 100.000), urutan lintang lalu bujur.
function buka(d) {
  const t = []; let a = 0, b = 0;
  for (let i = 0; i < d.length; i += 2) { a += d[i]; b += d[i + 1]; t.push([a / 1e5, b / 1e5]); }
  return t;
}

const kanvas = L.canvas({ padding: 0.3, tolerance: 8 });
const peta = L.map('peta', { renderer: kanvas, zoomControl: true, maxZoom: 19 }).setView([-7.15, 112.55], 10);
peta.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
const citra = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 18, attribution: 'Citra: Esri, Maxar, Earthstar Geographics' });
const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
citra.addTo(peta);
L.control.layers({ 'Citra satelit': citra, 'Peta jalan': osm }).addTo(peta);
L.control.scale({ imperial: false }).addTo(peta);

const ambil = async (n) => { const r = await fetch(`data/${n}.json?v=1`); if (!r.ok) throw new Error(n); return r.json(); };

try {
  const [kec, survei, satelit] = await Promise.all([ambil('kecamatan'), ambil('survei'), ambil('satelit')]);
  mulai(kec, survei, satelit);
} catch (e) {
  console.error(e);
  $('status').textContent = 'Data jalan gagal dimuat. Periksa koneksi, lalu muat ulang halaman.';
  $('status').classList.add('buruk');
}

function mulai({ info, batas }, survei, satelit) {
  const lBatas = batas.map((b) => L.polygon(b.map((p) => p.map(buka)), { color: '#fff', weight: 1.5, opacity: 0.9, fill: false, interactive: false }));
  const lSatelit = satelit.map((s) => L.polyline(s.map(buka), { color: SATELIT, weight: 2.5, interactive: false }));
  const lSurvei = info.map(() => []);
  for (const r of survei.ruas) {
    const g = L.polyline(r.slice(8).map(buka), { color: BIRU, weight: 3 });
    g.r = r; g.on('click', bukaInfo); lSurvei[r[0]].push(g);
  }
  L.layerGroup(lBatas).addTo(peta);
  const gSatelit = L.layerGroup().addTo(peta), gSurvei = L.layerGroup().addTo(peta);
  // Tampilan awal: daratan Gresik saja, Bawean dipilih lewat menu kecamatan.
  const semua = L.featureGroup(lBatas.filter((_, j) => !['Sangkapura', 'Tambak'].includes(info[j].n))).getBounds();

  function bukaInfo(e) {
    const [k, d, nama, m, lebar, p, q, th] = e.target.r;
    const w = el('div');
    w.append(el('b', nama || 'Ruas tanpa nama'));
    const baris = [`${survei.desa[d]}, ${info[k].n}`, `Panjang ${angka(m, 0)} m` + (lebar ? `, lebar ${angka(lebar)} m` : ''),
      `Perkerasan: ${rapi(survei.perkerasan[p])}`, `Kondisi: ${rapi(survei.kondisi[q])}`];
    if (th) baris.push(`Tahun data: ${th}`);
    for (const b of baris) w.append(el('br'), b);
    L.popup().setLatLng(e.latlng).setContent(w).openOn(peta);
  }

  const total = (f, i) => info.reduce((t, x, j) => t + (i === '' || +i === j ? x[f] : 0), 0);

  function legenda() {
    const mode = $('warna').value, isi = [];
    if ($('c-survei').checked) {
      if (mode === 'sumber') isi.push([BIRU, 'Jalan survei']);
      else survei[mode].forEach((n, i) => isi.push([WARNA[mode][i], rapi(n)]));
    }
    if ($('c-satelit').checked) isi.push([SATELIT, 'Belum terdata (satelit)']);
    $('legenda').replaceChildren(...isi.map(([w, n]) => { const li = el('li'), i = el('i'); i.style.background = w; li.append(i, n); return li; }));
  }

  function gambar() {
    const i = $('kec').value;
    gSurvei.clearLayers(); gSatelit.clearLayers();
    info.forEach((_, j) => {
      if (i !== '' && +i !== j) return;
      if ($('c-satelit').checked) gSatelit.addLayer(lSatelit[j]);
      if ($('c-survei').checked) for (const g of lSurvei[j]) gSurvei.addLayer(g);
    });
    lBatas.forEach((b, j) => b.setStyle({ weight: i !== '' && +i === j ? 3.5 : 1.5 }));
    const a = i === '' ? 'Semua kecamatan' : `Kecamatan ${info[i].n}`, s = total('survei', i);
    $('status').textContent = `${a}: ` + (s ? `${angka(s)} km jalan survei` : 'data survei belum ada') + `, ${angka(total('satelit', i))} km belum terdata.`;
    legenda();
  }

  function warnai() {
    const mode = $('warna').value;
    for (const g of lSurvei.flat()) g.options.color = mode === 'sumber' ? BIRU : WARNA[mode][g.r[mode === 'kondisi' ? 6 : 5]];
    gambar();
  }

  const fokus = () => { const i = $('kec').value; peta.closePopup(); peta.fitBounds(i === '' ? semua : lBatas[i].getBounds(), { padding: [12, 12] }); };

  info.forEach((x, j) => {
    const o = el('option', x.n); o.value = j; $('kec').append(o);
    const tr = el('tr'), td = el('td'), b = el('button', x.n);
    b.type = 'button'; b.className = 'pilih';
    b.onclick = () => { $('kec').value = j; gambar(); fokus(); $('peta').scrollIntoView({ block: 'center' }); };
    td.append(b);
    tr.append(td, el('td', x.survei ? angka(x.survei) : 'belum ada'), el('td', angka(x.satelit)), el('td', x.cakup === null ? '-' : `${x.cakup}%`));
    $('tabel').append(tr);
  });
  const tt = el('tr'); tt.append(el('td', 'Jumlah'), el('td', angka(total('survei', ''))), el('td', angka(total('satelit', ''))), el('td', '')); $('total').append(tt);

  $('kec').onchange = () => { gambar(); fokus(); };
  $('warna').onchange = warnai;
  $('c-survei').onchange = $('c-satelit').onchange = gambar;

  let titik;
  $('lokasi').onclick = () => { $('status').textContent = 'Mencari lokasi Anda...'; peta.locate({ setView: true, maxZoom: 17, enableHighAccuracy: true }); };
  peta.on('locationfound', (e) => {
    titik?.remove();
    titik = L.circleMarker(e.latlng, { radius: 8, color: '#fff', weight: 3, fillColor: '#00A5C8', fillOpacity: 1 }).addTo(peta);
    gambar(); titik.bringToFront();
  });
  peta.on('locationerror', () => { $('status').textContent = 'Lokasi tidak bisa dibaca. Izinkan akses lokasi di browser, lalu coba lagi.'; });

  gambar(); fokus();
}
