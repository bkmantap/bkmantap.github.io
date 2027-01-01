import { latarPeta, tepi, ringkas, rincian, tutupRincian, tutup, pencarian } from '../peta-ui.mjs?v=1';
const L = window.L;
const $ = (id) => document.getElementById(id);
const el = (tag, teks) => { const e = document.createElement(tag); if (teks !== undefined) e.textContent = teks; return e; };
const angka = (n, d = 1) => n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const rapi = (s) => s.charAt(0) + s.slice(1).toLowerCase();

const ABU = '#C4C8CC';
// Jalan yang belum terdata, urutannya sama dengan satelit.json. Yang bertanda survei menjadi sasaran survei.
const BELUM = [
  { n: 'Permukiman dan jalan lokal', w: '#FF5FD2', survei: true },
  { n: 'Jalan besar', w: '#5CE1F2' },
  { n: 'Tol', w: '#FF8A1F' },
  { n: 'Kawasan pabrik', w: '#9C6B4A' },
  { n: 'Di luar permukiman', w: '#FFC2EE', survei: true },
  { n: 'Rel kereta', w: '#1F1F1F' },
].map((x) => ({ ...x, tampil: !!x.survei }));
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
const peta = L.map('peta', { renderer: kanvas, zoomControl: false, maxZoom: 19 }).setView([-7.15, 112.55], 10);
peta.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
const citra = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 18, attribution: 'Citra: Esri, Maxar, Earthstar Geographics' });
const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
latarPeta(peta, citra, osm);

const ambil = async (n) => { const r = await fetch(`data/${n}.json?v=4`); if (!r.ok) throw new Error(n); return r.json(); };

try {
  const [kec, wilayah, survei, resmi, satelit] = await Promise.all([ambil('kecamatan'), ambil('desa'), ambil('survei'), ambil('resmi'), ambil('satelit')]);
  mulai(kec, wilayah, survei, resmi, satelit);
} catch (e) {
  console.error(e);
  ringkas('Peta Jalan Gresik', 'Data jalan gagal dimuat. Periksa koneksi, lalu muat ulang halaman.', true);
}

function mulai({ status, info, batas }, { desa, batas: batasDesa }, survei, resmi, satelit) {
  const lBatas = batas.map((b) => L.polygon(b.map((p) => p.map(buka)), { color: '#fff', weight: 1.5, opacity: 0.9, fill: false, interactive: false }));
  const lDesa = batasDesa.map((b) => L.polygon(b.map((p) => p.map(buka)), { color: '#fff', weight: 1, opacity: 0.8, dashArray: '4 4', fill: false, interactive: false }));
  // Satelit disimpan per desa dan golongan: panjang (km), lalu garis-garisnya.
  const lSatelit = satelit.map((s) => s.map((x, i) => x && L.polyline(x.slice(1).map(buka), { color: BELUM[i].w, weight: 2.5, interactive: false })));
  // Ruas terdata: garis, desa, panjang (m), dan golongannya di tiap pilihan warna.
  const ruas = [];
  for (const r of survei.ruas) {
    const g = L.polyline(r.slice(9).map(buka), { weight: 3 });
    g.r = r; g.on('click', bukaInfo);
    ruas.push({ g, desa: r[1], m: r[3], gol: { status: r[8], kondisi: r[6], perkerasan: r[5] } });
  }
  // Potongan jalan resmi yang tidak ada di SHP survei, dipotong di batas desa.
  const luar = { kondisi: survei.kondisi.length, perkerasan: survei.perkerasan.length };
  for (const p of resmi.potong) {
    const g = L.polyline(buka(p.slice(3)), { weight: 3 });
    g.jalan = resmi.jalan[p[0]]; g.desa = p[1]; g.on('click', bukaResmi);
    ruas.push({ g, desa: p[1], m: p[2], gol: { status: g.jalan[2], ...luar } });
  }
  // Isi filter di tiap pilihan warna: nama, warna, dan sedang ditampilkan atau tidak.
  const buat = (nama, warna) => nama.map((n, i) => ({ n, w: warna[i], tampil: true }));
  const golongan = {
    status: buat(status, WARNA.status),
    kondisi: buat([...survei.kondisi.map(rapi), 'Di luar survei'], [...WARNA.kondisi, ABU]),
    perkerasan: buat([...survei.perkerasan.map(rapi), 'Di luar survei'], [...WARNA.perkerasan, ABU]),
  };
  L.layerGroup(lBatas).addTo(peta);
  const gDesa = L.layerGroup().addTo(peta), gSatelit = L.layerGroup().addTo(peta), gTerdata = L.layerGroup().addTo(peta);
  // Tampilan awal: daratan Gresik saja, Bawean dipilih lewat menu kecamatan.
  const semua = L.featureGroup(lBatas.filter((_, j) => !['Sangkapura', 'Tambak'].includes(info[j].n))).getBounds();

  function bukaInfo(e) {
    const [k, d, nama, m, lebar, p, q, th, st] = e.target.r;
    const baris = [['Lokasi', `${desa[d][0]}, ${info[k].n}`], ['Status', status[st]], ['Panjang', `${angka(m, 0)} m`]];
    if (lebar) baris.push(['Lebar', `${angka(lebar)} m`]);
    baris.push(['Perkerasan', rapi(survei.perkerasan[p])], ['Kondisi', rapi(survei.kondisi[q])]);
    if (th) baris.push(['Tahun data', String(th)]);
    popup(e, nama || 'Ruas tanpa nama', baris);
  }

  function bukaResmi(e) {
    const [nama, no, st, fungsi, m, tabel, cek] = e.target.jalan;
    const baris = [['Lokasi', tempat(e.target.desa)], ['Status', status[st]], ['Nomor ruas', String(no)], ['Fungsi', String(fungsi)], ['Panjang seluruh ruas', `${angka(m, 0)} m`]];
    if (cek === 1) baris.push(`Perlu dicek: di tabel tertulis ${angka(tabel, 0)} m, nama atau nomornya mungkin tertukar.`);
    if (cek === 2) baris.push('Perlu dicek: garisnya bertumpuk dengan ruas lain.');
    popup(e, nama || 'Ruas tanpa nama', baris);
  }

  const tempat = (d) => `${desa[d][0]}, ${info[desa[d][1]].n}`;

  function popup(e, judul, baris) {
    L.DomEvent.stopPropagation(e);
    rincian(e.latlng, judul, baris);
  }

  const jumlah = (a) => a.reduce((t, x) => t + x, 0);

  function gambar() {
    const k = $('kec').value, d = $('desa').value, mode = $('warna').value, gol = golongan[mode];
    const cocok = (j) => d !== '' ? +d === j : k === '' || desa[j][1] === +k;
    const km = gol.map(() => 0);
    gTerdata.clearLayers(); gSatelit.clearLayers(); gDesa.clearLayers();
    const kmBelum = BELUM.map(() => 0);
    desa.forEach((_, j) => {
      if (!cocok(j)) return;
      BELUM.forEach((x, i) => {
        if (!satelit[j][i]) return;
        kmBelum[i] += satelit[j][i][0];
        if (x.tampil && $('c-satelit').checked) gSatelit.addLayer(lSatelit[j][i]);
      });
    });
    for (const r of ruas) {
      if (!cocok(r.desa)) continue;
      const x = r.gol[mode];
      km[x] += r.m / 1000;
      if (!gol[x].tampil || !$('c-terdata').checked) continue;
      r.g.options.color = gol[x].w;
      gTerdata.addLayer(r.g);
    }
    if (k !== '') desa.forEach((x, j) => { if (x[1] === +k && +d !== j) gDesa.addLayer(lDesa[j].setStyle({ weight: 1, dashArray: '4 4' })); });
    if (d !== '') gDesa.addLayer(lDesa[d].setStyle({ weight: 3.5, dashArray: null }));
    lBatas.forEach((b, j) => b.setStyle({ weight: k !== '' && +k === j ? 3.5 : 1.5 }));

    const a = d !== '' ? tempat(d) : k !== '' ? `Kecamatan ${info[k].n}` : 'Semua kecamatan';
    const aktif = gol.filter((x) => x.tampil), total = jumlah(km), tampil = jumlah(km.filter((_, i) => gol[i].tampil));
    ringkas(a, `${angka(total)} km terdata` + (aktif.length < gol.length ? ` (${angka(tampil)} km sesuai filter)` : '') + `, ${angka(jumlah(kmBelum.filter((_, i) => BELUM[i].survei)))} km belum terdata`);
    const judul = $('warna').selectedOptions[0].textContent.toLowerCase();
    $('judul-status').textContent = `Panjang menurut ${judul}, ${d !== '' ? desa[d][0] : k !== '' ? info[k].n : 'semua kecamatan'}`;
    $('kolom-status').textContent = $('warna').selectedOptions[0].textContent;
    $('tabel-status').replaceChildren(...gol.flatMap((x, i) => { if (!x.tampil) return []; const tr = el('tr'); tr.append(el('td', x.n), el('td', angka(km[i]))); return [tr]; }));
    gol.forEach((x, i) => { x.km.textContent = `${angka(km[i])} km`; });
    BELUM.forEach((x, i) => { x.km.textContent = `${angka(kmBelum[i])} km`; });
    $('saring-belum').hidden = !$('c-satelit').checked;
    $('semua').textContent = aktif.length < gol.length ? 'Tampilkan semua' : 'Kosongkan pilihan';
  }

  // Susun kotak centang untuk satu daftar golongan.
  const kotak = (gol) => gol.map((x) => {
    const l = el('label'), c = el('input'), i = el('i');
    c.type = 'checkbox'; c.checked = x.tampil; i.style.background = x.w; x.km = el('small');
    c.onchange = () => { x.tampil = c.checked; gambar(); };
    const s = el('span', x.n); s.append(' ', x.km);
    l.append(i, s, c);
    return l;
  });

  function susunFilter() {
    $('judul-filter').textContent = `Filter ${$('warna').selectedOptions[0].textContent.toLowerCase()}`;
    $('filter').replaceChildren(...kotak(golongan[$('warna').value]));
  }

  function isiDesa() {
    const k = $('kec').value;
    const pilihan = (j) => { const o = el('option', desa[j][0]); o.value = j; return o; };
    const milik = (n) => desa.flatMap((x, j) => (x[1] === n ? [pilihan(j)] : []));
    const awal = el('option', 'Semua desa'); awal.value = '';
    $('desa').replaceChildren(awal, ...(k !== '' ? milik(+k) : info.map((x, n) => { const g = el('optgroup'); g.label = x.n; g.append(...milik(n)); return g; })));
  }

  function fokus() {
    const k = $('kec').value, d = $('desa').value;
    tutupRincian();
    peta.fitBounds(d !== '' ? lDesa[d].getBounds() : k !== '' ? lBatas[k].getBounds() : semua, { ...tepi(), animate: false });
  }
  const pilihKec = (k) => { $('kec').value = k; isiDesa(); gambar(); fokus(); };

  info.forEach((x, j) => {
    const o = el('option', x.n); o.value = j; $('kec').append(o);
    const tr = el('tr'), td = el('td'), b = el('button', x.n);
    b.type = 'button'; b.className = 'pilih';
    b.onclick = () => { tutup(); pilihKec(j); };
    td.append(b);
    tr.append(td, el('td', angka(jumlah(x.status))), el('td', angka(x.satelit)), el('td', `${x.cakup}%`));
    $('tabel').append(tr);
  });
  const tt = el('tr'); tt.append(el('td', 'Jumlah'), el('td', angka(jumlah(info.map((x) => jumlah(x.status))))), el('td', angka(jumlah(info.map((x) => x.satelit)))), el('td', '')); $('total').append(tt);

  $('kec').onchange = () => pilihKec($('kec').value);
  $('desa').onchange = () => {
    const d = $('desa').value;
    // Desa dipilih dari daftar semua kecamatan: kecamatannya ikut terpilih.
    if (d !== '' && $('kec').value === '') { $('kec').value = desa[d][1]; isiDesa(); $('desa').value = d; }
    gambar(); fokus();
  };
  $('warna').onchange = () => { susunFilter(); gambar(); };
  $('semua').onclick = () => {
    const gol = golongan[$('warna').value], penuh = gol.every((x) => x.tampil);
    for (const x of gol) x.tampil = !penuh;
    susunFilter(); gambar();
  };
  $('c-terdata').onchange = $('c-satelit').onchange = gambar;

  let titik;
  $('lokasi').onclick = () => { tutupRincian(); $('status').textContent = 'Mencari lokasi Anda...'; peta.locate({ setView: true, maxZoom: 17, enableHighAccuracy: true }); };
  peta.on('locationfound', (e) => {
    titik?.remove();
    titik = L.circleMarker(e.latlng, { radius: 8, color: '#fff', weight: 3, fillColor: '#00A5C8', fillOpacity: 1 }).addTo(peta);
    gambar(); titik.bringToFront();
  });
  peta.on('locationerror', () => { $('status').textContent = 'Lokasi tidak bisa dibaca. Izinkan akses lokasi di browser, lalu coba lagi.'; });

  $('filter-belum').replaceChildren(...kotak(BELUM));
  isiDesa(); susunFilter(); gambar(); fokus();

  // Pencarian: kecamatan, desa, lalu nama ruas. Ruas yang terpotong batas desa cukup muncul sekali.
  const pilihDesa = (j) => { $('kec').value = desa[j][1]; isiDesa(); $('desa').value = j; gambar(); fokus(); };
  const daftarRuas = new Map();
  for (const { g, desa: d } of ruas) {
    const nama = g.r ? g.r[2] : g.jalan[0], kunci = g.r ? `${nama}|${d}` : `resmi|${nama}|${g.jalan[1]}`;
    if (!nama) continue;
    if (!daftarRuas.has(kunci)) daftarRuas.set(kunci, { nama, ket: g.r ? `Ruas, ${tempat(d)}` : `Ruas ${status[g.jalan[2]]}, nomor ${g.jalan[1]}`, garis: [] });
    daftarRuas.get(kunci).garis.push(g);
  }
  pencarian([
    ...info.map((x, j) => ({ nama: x.n, ket: 'Kecamatan', pilih: () => pilihKec(j) })),
    ...desa.map((x, j) => ({ nama: x[0], ket: `Desa/kelurahan, ${info[x[1]].n}`, pilih: () => pilihDesa(j) })),
    ...[...daftarRuas.values()].map((x) => ({ nama: x.nama, ket: x.ket, pilih: () => {
      const g = x.garis[0], t = g.getLatLngs(), latlng = t[t.length >> 1];
      $('kec').value = ''; isiDesa(); $('c-terdata').checked = true; gambar();
      peta.fitBounds(L.featureGroup(x.garis).getBounds(), { ...tepi(), maxZoom: 17, animate: false });
      (g.r ? bukaInfo : bukaResmi)({ target: g, latlng });
    } })),
  ]);
}
