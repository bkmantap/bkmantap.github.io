const L = window.L;
const $ = (id) => document.getElementById(id);
const el = (tag, teks) => { const e = document.createElement(tag); if (teks !== undefined) e.textContent = teks; return e; };
const angka = (n, d = 1) => n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const rapi = (s) => s.charAt(0) + s.slice(1).toLowerCase();

const SATELIT = '#FF5FD2', ABU = '#C4C8CC';
const WARNA = {
  // Urutan sama dengan daftar status di kecamatan.json.
  status: ['#E0362C', '#F2C81E', '#2FA84F', '#A974FF', '#FFFFFF', '#2F7FE0'],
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

const ambil = async (n) => { const r = await fetch(`data/${n}.json?v=2`); if (!r.ok) throw new Error(n); return r.json(); };

try {
  const [kec, survei, resmi, satelit] = await Promise.all([ambil('kecamatan'), ambil('survei'), ambil('resmi'), ambil('satelit')]);
  mulai(kec, survei, resmi, satelit);
} catch (e) {
  console.error(e);
  $('status').textContent = 'Data jalan gagal dimuat. Periksa koneksi, lalu muat ulang halaman.';
  $('status').classList.add('buruk');
}

function mulai({ status, info, batas }, survei, resmi, satelit) {
  const lBatas = batas.map((b) => L.polygon(b.map((p) => p.map(buka)), { color: '#fff', weight: 1.5, opacity: 0.9, fill: false, interactive: false }));
  const lSatelit = satelit.map((s) => L.polyline(s.map(buka), { color: SATELIT, weight: 2.5, interactive: false }));
  const lSurvei = info.map(() => []);
  for (const r of survei.ruas) {
    const g = L.polyline(r.slice(9).map(buka), { color: WARNA.status[r[8]], weight: 3 });
    g.r = r; g.on('click', bukaInfo); lSurvei[r[0]].push(g);
  }
  // Potongan jalan resmi yang tidak ada di SHP survei.
  const lResmi = info.map(() => []);
  for (const p of resmi.potong) {
    const g = L.polyline(buka(p.slice(3)), { color: WARNA.status[resmi.jalan[p[0]][2]], weight: 3 });
    g.jalan = resmi.jalan[p[0]]; g.kec = p[1]; g.on('click', bukaResmi); lResmi[p[1]].push(g);
  }
  L.layerGroup(lBatas).addTo(peta);
  const gSatelit = L.layerGroup().addTo(peta), gTerdata = L.layerGroup().addTo(peta);
  // Tampilan awal: daratan Gresik saja, Bawean dipilih lewat menu kecamatan.
  const semua = L.featureGroup(lBatas.filter((_, j) => !['Sangkapura', 'Tambak'].includes(info[j].n))).getBounds();

  function bukaInfo(e) {
    const [k, d, nama, m, lebar, p, q, th, st] = e.target.r;
    const baris = [`${survei.desa[d]}, ${info[k].n}`, `Status: ${status[st]}`, `Panjang ${angka(m, 0)} m` + (lebar ? `, lebar ${angka(lebar)} m` : ''),
      `Perkerasan: ${rapi(survei.perkerasan[p])}`, `Kondisi: ${rapi(survei.kondisi[q])}`];
    if (th) baris.push(`Tahun data: ${th}`);
    popup(e, nama || 'Ruas tanpa nama', baris);
  }

  function bukaResmi(e) {
    const [nama, no, st, fungsi, m, tabel, cek] = e.target.jalan;
    const baris = [`Kecamatan ${info[e.target.kec].n}`, `Status: ${status[st]}`, `Nomor ruas ${no}, fungsi ${fungsi}`, `Panjang seluruh ruas ${angka(m, 0)} m`];
    if (cek === 1) baris.push(`Perlu dicek: di tabel tertulis ${angka(tabel, 0)} m, nama atau nomornya mungkin tertukar.`);
    if (cek === 2) baris.push('Perlu dicek: garisnya bertumpuk dengan ruas lain.');
    popup(e, nama || 'Ruas tanpa nama', baris);
  }

  function popup(e, judul, baris) {
    const w = el('div'); w.append(el('b', judul));
    for (const b of baris) w.append(el('br'), b);
    L.popup().setLatLng(e.latlng).setContent(w).openOn(peta);
  }

  const dipilih = (i) => info.filter((_, j) => i === '' || +i === j);
  const satelitKm = (i) => dipilih(i).reduce((t, x) => t + x.satelit, 0);
  const statusKm = (i) => status.map((_, k) => dipilih(i).reduce((t, x) => t + x.status[k], 0));
  const jumlah = (a) => a.reduce((t, x) => t + x, 0);

  function legenda() {
    const mode = $('warna').value, isi = [];
    if ($('c-terdata').checked) {
      if (mode === 'status') status.forEach((n, i) => isi.push([WARNA.status[i], n]));
      else { survei[mode].forEach((n, i) => isi.push([WARNA[mode][i], rapi(n)])); isi.push([ABU, 'Di luar survei']); }
    }
    if ($('c-satelit').checked) isi.push([SATELIT, 'Belum terdata (satelit)']);
    $('legenda').replaceChildren(...isi.map(([w, n]) => { const li = el('li'), i = el('i'); i.style.background = w; li.append(i, n); return li; }));
  }

  function gambar() {
    const i = $('kec').value;
    gTerdata.clearLayers(); gSatelit.clearLayers();
    info.forEach((_, j) => {
      if (i !== '' && +i !== j) return;
      if ($('c-satelit').checked) gSatelit.addLayer(lSatelit[j]);
      if ($('c-terdata').checked) for (const g of lResmi[j].concat(lSurvei[j])) gTerdata.addLayer(g);
    });
    lBatas.forEach((b, j) => b.setStyle({ weight: i !== '' && +i === j ? 3.5 : 1.5 }));
    const a = i === '' ? 'Semua kecamatan' : `Kecamatan ${info[i].n}`, s = statusKm(i);
    $('status').textContent = `${a}: ${angka(jumlah(s))} km jalan terdata, ${angka(satelitKm(i))} km belum terdata.`;
    $('judul-status').textContent = `Panjang menurut status, ${i === '' ? 'semua kecamatan' : info[i].n}`;
    $('tabel-status').replaceChildren(...s.map((v, k) => { const tr = el('tr'); tr.append(el('td', status[k]), el('td', angka(v))); return tr; }));
    legenda();
  }

  function warnai() {
    const mode = $('warna').value;
    for (const g of lSurvei.flat()) g.options.color = WARNA[mode][g.r[{ status: 8, kondisi: 6, perkerasan: 5 }[mode]]];
    for (const g of lResmi.flat()) g.options.color = mode === 'status' ? WARNA.status[g.jalan[2]] : ABU;
    gambar();
  }

  const fokus = () => { const i = $('kec').value; peta.closePopup(); peta.fitBounds(i === '' ? semua : lBatas[i].getBounds(), { padding: [12, 12] }); };

  info.forEach((x, j) => {
    const o = el('option', x.n); o.value = j; $('kec').append(o);
    const tr = el('tr'), td = el('td'), b = el('button', x.n);
    b.type = 'button'; b.className = 'pilih';
    b.onclick = () => { $('kec').value = j; gambar(); fokus(); $('peta').scrollIntoView({ block: 'center' }); };
    td.append(b);
    tr.append(td, el('td', angka(jumlah(x.status))), el('td', angka(x.satelit)), el('td', `${x.cakup}%`));
    $('tabel').append(tr);
  });
  const tt = el('tr'); tt.append(el('td', 'Jumlah'), el('td', angka(jumlah(statusKm('')))), el('td', angka(satelitKm(''))), el('td', '')); $('total').append(tt);

  $('kec').onchange = () => { gambar(); fokus(); };
  $('warna').onchange = warnai;
  $('c-terdata').onchange = $('c-satelit').onchange = gambar;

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
