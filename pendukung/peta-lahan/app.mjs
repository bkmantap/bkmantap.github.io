// Data di folder data/ terenkripsi (AES-GCM). Kuncinya hanya diberikan server penjaga kepada akun yang terdaftar.
// Daftar akun ada di Apps Script, bukan di sini.
const PENJAGA = 'https://script.google.com/macros/s/AKfycbyFbCvc0r4U0oy9jHkBxGlh59PPJGOwFGTNMxcPswYyJqihjwKfItx5jKl-HLbfFF4kKg/exec';
const CLIENT_ID = '591381393465-j76vreg0hd9gupap0hbg9h3249ou47sc.apps.googleusercontent.com';
const L = window.L;
const $ = (id) => document.getElementById(id);
const el = (tag, teks) => { const e = document.createElement(tag); if (teks !== undefined) e.textContent = teks; return e; };
const angka = (n, d = 1) => n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
let kunci, siapGoogle = false;

function tampil(teks, { galat = false, google = false, ulang } = {}) {
  $('pesan').textContent = teks;
  $('pesan').className = galat ? 'buruk' : '';
  $('google').hidden = !google;
  $('ulang').hidden = !ulang;
  $('ulang').onclick = ulang || null;
}

function mintaLogin(teks = 'Pilih akun Google yang sudah diberi akses.', galat = false) {
  if (siapGoogle) return tampil(teks, { galat, google: true });
  tampil('Menyiapkan tombol Google...');
  const s = el('script');
  s.src = 'https://accounts.google.com/gsi/client?hl=id';
  s.onload = () => {
    window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => masuk(r.credential) });
    window.google.accounts.id.renderButton($('google'), { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', locale: 'id', width: 280 });
    siapGoogle = true;
    mintaLogin(teks, galat);
  };
  s.onerror = () => { s.remove(); tampil('Tombol Google tidak bisa dimuat. Periksa internet Anda, atau buka halaman ini di Chrome.', { galat: true, ulang: () => mintaLogin() }); };
  document.head.append(s);
}

async function masuk(token) {
  tampil('Memeriksa akun...');
  let h;
  try {
    const r = await fetch(PENJAGA, { method: 'POST', credentials: 'omit', body: JSON.stringify({ token }), signal: AbortSignal.timeout(25000) });
    h = await r.json();
  } catch { return tampil('Akun belum bisa diperiksa karena gangguan jaringan.', { galat: true, ulang: () => masuk(token) }); }
  if (h.tolak) return mintaLogin(`Akun ${h.email} tidak punya akses. Pilih akun lain, atau hubungi pengelola.`, true);
  if (!h.ok) return mintaLogin(h.pesan, true);
  try {
    tampil('Memuat peta...');
    kunci = await crypto.subtle.importKey('raw', Uint8Array.from(atob(h.kunci), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
    const isi = new Blob([await buka('peta.bin')]).stream().pipeThrough(new DecompressionStream('gzip'));
    const data = await new Response(isi).json();
    $('gerbang').hidden = true; $('alat').hidden = false;
    mulai(data);
  } catch (e) {
    console.error(e);
    $('gerbang').hidden = false; $('alat').hidden = true;
    tampil('Peta gagal dimuat. Periksa koneksi, lalu muat ulang halaman.', { galat: true, ulang: () => location.reload() });
  }
}

async function buka(nama) {
  const r = await fetch(`data/${nama}?v=1`);
  if (!r.ok) throw new Error(nama);
  const b = new Uint8Array(await r.arrayBuffer());
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: new TextEncoder().encode(nama) }, kunci, b.slice(12));
}

// Koordinat disimpan sebagai selisih (derajat x 100.000), urutan lintang lalu bujur.
function garis(d) {
  const t = []; let a = 0, b = 0;
  for (let i = 0; i < d.length; i += 2) { a += d[i]; b += d[i + 1]; t.push([a / 1e5, b / 1e5]); }
  return t;
}
const bidang = (g, gaya) => L.polygon(g.map((p) => p.map(garis)), gaya);

function mulai({ kec, desa, batas, batasKec, alih, banjir, elevasi }) {
  const peta = L.map('peta', { renderer: L.canvas({ padding: 0.3, tolerance: 6 }), maxZoom: 19 }).setView([-7.15, 112.55], 10);
  peta.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  const citra = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 18, attribution: 'Citra: Esri, Maxar, Earthstar Geographics' });
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
  citra.addTo(peta);
  L.control.layers({ 'Citra satelit': citra, 'Peta jalan': osm }).addTo(peta);
  L.control.scale({ imperial: false }).addTo(peta);

  const png = new Blob([Uint8Array.from(atob(elevasi.png), (c) => c.charCodeAt(0))], { type: 'image/png' });
  const lElevasi = L.imageOverlay(URL.createObjectURL(png), elevasi.batas, { opacity: 0.6 });
  const tempat = (j) => `${desa[j][0]}, ${kec[desa[j][1]]}`;
  const ha = (n) => (n === null ? '-' : `${angka(n)} ha`);
  function popup(e, judul, baris) {
    L.DomEvent.stopPropagation(e);
    const w = el('div'); w.append(el('b', judul));
    for (const b of baris) w.append(el('br'), b);
    L.popup().setLatLng(e.latlng).setContent(w).openOn(peta);
  }

  const lDesa = batas.map((b, j) => bidang(b, { color: '#fff', weight: 0.6, opacity: 0.7, fillOpacity: 0 }).on('click', (e) => {
    const [, , awal, akhir, a, el0, rendah, bj, kali] = desa[j];
    popup(e, tempat(j), [`Terbangun: ${ha(awal)} (2017-2019), ${ha(akhir)} (2021-2023)`, `Jadi bangunan: ${ha(a)}`,
      `Elevasi tengah: ${el0 === null ? '-' : `${angka(el0)} m`}, daratan 3 m atau kurang: ${ha(rendah)}`,
      bj === null ? 'Genangan: tidak dianalisis' : `Pernah tergenang: ${ha(bj)}, pada ${kali} dari 5 tanggal`]);
  }));
  const lKec = batasKec.map((b) => bidang(b, { color: '#fff', weight: 1.8, fill: false, interactive: false }));
  const CEK = { benar: 'Sudah dicek di citra: benar', urugan: 'Sudah dicek di citra: baru urugan', 'salah deteksi': 'Sudah dicek di citra: salah deteksi', 'belum dicek': 'Belum dicek' };
  const lAlih = alih.map(([j, asal, luas, cek, g]) => bidang(g, { color: '#E0362C', weight: 1.5, fillOpacity: 0.55 }).on('click', (e) => popup(e, 'Jadi bangunan', [tempat(j), `Luas ${angka(luas, 2)} ha, semula ${asal.toLowerCase()}`, CEK[cek]])));
  const lBanjir = banjir.map(([j, kali, luas, g]) => bidang(g, { color: kali > 1 ? '#0B3FA8' : '#23B5E8', weight: 1.5, fillOpacity: 0.6 }).on('click', (e) => popup(e, 'Genangan', [tempat(j), `Tergenang pada ${kali} dari 5 tanggal, luas ${angka(luas, 2)} ha`])));
  const gDesa = L.layerGroup().addTo(peta), gKec = L.layerGroup(lKec).addTo(peta), gAlih = L.layerGroup().addTo(peta), gBanjir = L.layerGroup().addTo(peta);
  const semua = L.featureGroup(lKec.filter((_, i) => !['Sangkapura', 'Tambak'].includes(kec[i]))).getBounds();

  const LEGENDA = [['c-alih', '#E0362C', 'Jadi bangunan'], ['c-banjir', '#23B5E8', 'Tergenang 1 kali'], ['c-banjir', '#0B3FA8', 'Tergenang 2 kali atau lebih'],
    ...[['#2c5f8a', 'Sampai 1 m'], ['#6fa8c9', '1-3 m'], ['#bcd9d6', '3-5 m'], ['#e8e3b8', '5-10 m'], ['#d9b77e', '10-25 m'], ['#b07a4a', '25-50 m'], ['#6f4424', 'Di atas 50 m']].map((x) => ['c-elevasi', ...x])];
  // Kolom yang tidak dianalisis di semua desanya tetap kosong.
  const jumlah = (js, i) => { const v = js.map((j) => desa[j][i]).filter((x) => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const sel = (n) => el('td', n === null ? '-' : angka(n));
  const KOLOM = [4, 7, 6];

  function gambar() {
    const k = $('kec').value, d = $('desa').value;
    const cocok = (j) => (d !== '' ? +d === j : k === '' || desa[j][1] === +k);
    peta.closePopup();
    gDesa.clearLayers(); gAlih.clearLayers(); gBanjir.clearLayers();
    lDesa.forEach((x, j) => { if (cocok(j)) gDesa.addLayer(x.setStyle({ weight: d !== '' ? 3.5 : k !== '' ? 1.2 : 0.6 })); });
    if ($('c-alih').checked) lAlih.forEach((x, i) => { if (cocok(alih[i][0])) gAlih.addLayer(x); });
    if ($('c-banjir').checked) lBanjir.forEach((x, i) => { if (cocok(banjir[i][0])) gBanjir.addLayer(x); });
    if ($('c-elevasi').checked) lElevasi.addTo(peta); else lElevasi.remove();
    lKec.forEach((x, i) => x.setStyle({ weight: k !== '' && +k === i ? 3.5 : 1.8 }));
    $('legenda').replaceChildren(...LEGENDA.filter(([c]) => $(c).checked).map(([, w, t]) => { const s = el('span'), i = el('i'); s.className = 'k'; i.style.background = w; s.append(i, t); return s; }));

    const js = desa.flatMap((_, j) => (cocok(j) ? [j] : []));
    const a = jumlah(js, 4), b = jumlah(js, 7);
    $('status').textContent = `${d !== '' ? tempat(+d) : k !== '' ? `Kecamatan ${kec[k]}` : 'Semua kecamatan'}: ${angka(a)} ha terdeteksi jadi bangunan` + (b === null ? ', genangan tidak dianalisis.' : `, ${angka(b)} ha pernah tergenang menurut radar.`);
    const perDesa = k !== '';
    $('judul-tabel').textContent = perDesa ? `Rekap per desa, ${kec[k]}` : 'Rekap per kecamatan';
    $('kolom').textContent = perDesa ? 'Desa/kelurahan' : 'Kecamatan';
    const baris = perDesa ? desa.flatMap((x, j) => (x[1] === +k ? [[x[0], [j], () => pilihDesa(j)]] : [])) : kec.map((n, i) => [n, desa.flatMap((x, j) => (x[1] === i ? [j] : [])), () => pilihKec(i)]);
    $('tabel').replaceChildren(...baris.map(([n, isi, klik]) => {
      const tr = el('tr'), td = el('td'), t = el('button', n);
      t.type = 'button'; t.className = 'pilih'; t.onclick = () => { klik(); $('peta').scrollIntoView({ block: 'center' }); };
      td.append(t); tr.append(td, ...KOLOM.map((i) => sel(jumlah(isi, i)))); return tr;
    }));
    const tt = el('tr'), sj = baris.flatMap((x) => x[1]);
    tt.append(el('td', 'Jumlah'), ...KOLOM.map((i) => sel(jumlah(sj, i)))); $('total').replaceChildren(tt);
  }
  function isiDesa() {
    const k = $('kec').value, awal = el('option', 'Semua desa'); awal.value = '';
    const milik = (n) => desa.flatMap((x, j) => { if (x[1] !== n) return []; const o = el('option', x[0]); o.value = j; return [o]; });
    $('desa').replaceChildren(awal, ...(k !== '' ? milik(+k) : kec.map((x, n) => { const g = el('optgroup'); g.label = x; g.append(...milik(n)); return g; })));
  }
  function fokus() {
    const k = $('kec').value, d = $('desa').value;
    peta.fitBounds(d !== '' ? lDesa[d].getBounds() : k !== '' ? lKec[k].getBounds() : semua, { padding: [12, 12], animate: false });
  }
  function pilihKec(k) { $('kec').value = k; isiDesa(); gambar(); fokus(); }
  function pilihDesa(j) { $('kec').value = desa[j][1]; isiDesa(); $('desa').value = j; gambar(); fokus(); }
  kec.forEach((x, i) => { const o = el('option', x); o.value = i; $('kec').append(o); });
  $('kec').onchange = () => pilihKec($('kec').value);
  $('desa').onchange = () => { const d = $('desa').value; if (d !== '') pilihDesa(+d); else { gambar(); fokus(); } };
  for (const c of ['c-alih', 'c-banjir', 'c-elevasi']) $(c).onchange = gambar;

  for (const [teks, nama, berkas, tipe] of [['Unduh peta lahan (JPG)', 'alih.bin', 'Peta_Alih_Fungsi_Lahan_Gresik.jpg', 'image/jpeg'], ['Unduh peta banjir (JPG)', 'banjir.bin', 'Peta_Banjir_Elevasi_Gresik.jpg', 'image/jpeg'], ['Unduh SHP (ZIP)', 'shp.bin', 'SHP_Gresik_Lahan_Banjir.zip', 'application/zip']]) {
    const b = el('button', teks); b.type = 'button'; b.className = 'btn';
    b.onclick = async () => {
      b.disabled = true; b.textContent = 'Menyiapkan...';
      try {
        const a = el('a'), u = URL.createObjectURL(new Blob([await buka(nama)], { type: tipe }));
        a.href = u; a.download = berkas; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
        b.textContent = teks;
      } catch { b.textContent = 'Gagal, coba lagi'; }
      b.disabled = false;
    };
    $('unduh').append(b);
  }
  isiDesa(); gambar(); fokus();
}

mintaLogin();
