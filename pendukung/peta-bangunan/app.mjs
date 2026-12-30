// Data di folder data/ terenkripsi (AES-GCM). Kuncinya hanya diberikan server penjaga kepada akun yang terdaftar.
// Daftar akun ada di Apps Script, bukan di sini.
// Kosong berarti server penjaga belum dipasang.
const PENJAGA = '';
const CLIENT_ID = '591381393465-j76vreg0hd9gupap0hbg9h3249ou47sc.apps.googleusercontent.com';
const L = window.L;
const $ = (id) => document.getElementById(id);
const el = (tag, teks) => { const e = document.createElement(tag); if (teks !== undefined) e.textContent = teks; return e; };
const angka = (n, d = 0) => n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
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
    const data = await bukaJson('peta.bin');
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

async function bukaJson(nama) {
  return new Response(new Blob([await buka(nama)]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

// Koordinat disimpan sebagai selisih (derajat x 100.000), urutan lintang lalu bujur.
function garis(d) {
  const t = []; let a = 0, b = 0;
  for (let i = 0; i < d.length; i += 2) { a += d[i]; b += d[i + 1]; t.push([a / 1e5, b / 1e5]); }
  return t;
}
const bidang = (g, gaya) => L.polygon(g.map((p) => p.map(garis)), gaya);

function mulai({ catatan, kec, rumah, desa, batas, batasKec }) {
  const peta = L.map('peta', { renderer: L.canvas({ padding: 0.3, tolerance: 4 }), maxZoom: 20 }).setView([-7.15, 112.55], 10);
  peta.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  const citra = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 18, attribution: 'Citra: Esri, Maxar, Earthstar Geographics' });
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
  citra.addTo(peta);
  peta.attributionControl.addAttribution('Bangunan: Google Open Buildings');
  L.control.layers({ 'Citra satelit': citra, 'Peta jalan': osm }).addTo(peta);
  L.control.scale({ imperial: false }).addTo(peta);

  // desa: [nama, kecamatan, bangunan 30-400 m2, di bawah 30 m2, di atas 400 m2, KK 2020]
  const KELAS = [[500, '#FFF3B0', 'Di bawah 500'], [1000, '#FDC75B', '500-999'], [2000, '#F58B3C', '1.000-1.999'], [4000, '#D1495B', '2.000-3.999'], [Infinity, '#7A1F5C', '4.000 atau lebih']];
  const warna = (n) => KELAS.find(([x]) => n < x)[1];
  const tempat = (j) => `${desa[j][0]}, ${kec[desa[j][1]]}`;
  const lDesa = batas.map((b, j) => bidang(b, { color: '#fff', weight: 0.6, opacity: 0.8, fillColor: warna(desa[j][2]) }).bindTooltip(tempat(j), { sticky: true }).on('click', () => { if ($('desa').value !== String(j)) pilihDesa(j); }));
  const lKec = batasKec.map((b) => bidang(b, { color: '#fff', weight: 1.8, fill: false, interactive: false }));
  const gDesa = L.layerGroup().addTo(peta), gKec = L.layerGroup(lKec).addTo(peta), gBangunan = L.layerGroup().addTo(peta);
  const semua = L.featureGroup(lKec.filter((_, i) => !['Sangkapura', 'Tambak'].includes(kec[i]))).getBounds();
  const jumlah = (js, i) => js.reduce((a, j) => a + desa[j][i], 0);
  const sel = (n) => el('td', angka(n));

  let urutan = 0;
  // Garis bangunan dimuat hanya untuk desa yang dipilih.
  async function muatBangunan(j) {
    const nomor = ++urutan;
    gBangunan.clearLayers();
    if (j === '') return;
    const teks = $('status').textContent;
    $('status').textContent = `${teks} Memuat garis bangunan...`;
    let isi;
    try { isi = await bukaJson(`b/${j}.bin`); } catch (e) {
      console.error(e);
      if (nomor === urutan) $('status').textContent = `${teks} Garis bangunan gagal dimuat, pilih desa ini sekali lagi.`;
      return;
    }
    if (nomor !== urutan) return;
    let a = 0, b = 0;
    for (const [luas, ...d] of isi) {
      a += d[0]; b += d[1];
      const t = [[a / 1e6, b / 1e6]]; let y = a, x = b;
      for (let i = 2; i < d.length; i += 2) { y += d[i]; x += d[i + 1]; t.push([y / 1e6, x / 1e6]); }
      gBangunan.addLayer(L.polygon(t, { color: '#00E5FF', weight: 1.3, fillOpacity: 0.12 }).on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        const w = el('div'), m = el('a', 'Buka di Google Maps'), p = `${t[0][0].toFixed(6)},${t[0][1].toFixed(6)}`;
        m.href = `https://www.google.com/maps/search/?api=1&query=${p}`; m.target = '_blank'; m.rel = 'noopener';
        w.append(el('b', 'Bangunan'), el('br'), `Luas atap sekitar ${angka(luas)} m²`, el('br'), tempat(j), el('br'), m);
        L.popup().setLatLng(e.latlng).setContent(w).openOn(peta);
      }));
    }
    $('status').textContent = teks;
  }

  function gambar() {
    const k = $('kec').value, d = $('desa').value;
    const cocok = (j) => (d !== '' ? +d === j : k === '' || desa[j][1] === +k);
    peta.closePopup();
    gDesa.clearLayers();
    const isi = $('c-warna').checked && d === '' ? 0.55 : 0;
    lDesa.forEach((x, j) => { if (cocok(j)) gDesa.addLayer(x.setStyle({ weight: d !== '' ? 3.5 : k !== '' ? 1.2 : 0.6, fillOpacity: isi })); });
    lKec.forEach((x, i) => x.setStyle({ weight: k !== '' && +k === i ? 3.5 : 1.8 }));
    const legenda = d !== '' ? [['#00E5FF', 'Bangunan 30-400 m²']] : isi ? KELAS.map(([, w, t]) => [w, `${t} bangunan`]) : [];
    $('legenda').replaceChildren(...legenda.map(([w, t]) => { const s = el('span'), i = el('i'); s.className = 'k'; i.style.background = w; s.append(i, t); return s; }));

    const js = desa.flatMap((_, j) => (cocok(j) ? [j] : []));
    const r = d !== '' ? null : k !== '' ? rumah[k] : rumah.reduce((a, b) => a + b, 0);
    $('status').textContent = `${d !== '' ? tempat(+d) : k !== '' ? `Kecamatan ${kec[k]}` : 'Semua kecamatan'}: ${angka(jumlah(js, 2))} bangunan 30-400 m²` +
      (r === null ? `, ${angka(jumlah(js, 3))} lebih kecil dan ${angka(jumlah(js, 4))} lebih besar.` : `, perkiraan ${angka(Math.round(r / 100) * 100)} rumah.`);
    const perDesa = k !== '';
    $('judul-tabel').textContent = perDesa ? `Rekap per desa, ${kec[k]}` : 'Rekap per kecamatan';
    $('kolom').textContent = perDesa ? 'Desa/kelurahan' : 'Kecamatan';
    $('kolom-rumah').hidden = perDesa;
    const baris = perDesa ? desa.flatMap((x, j) => (x[1] === +k ? [[x[0], [j], () => pilihDesa(j)]] : [])) : kec.map((n, i) => [n, desa.flatMap((x, j) => (x[1] === i ? [j] : [])), () => pilihKec(i), rumah[i]]);
    const kolom = (tr, isi, rmh) => { tr.append(sel(jumlah(isi, 2))); if (!perDesa) tr.append(sel(Math.round(rmh / 100) * 100)); tr.append(sel(jumlah(isi, 5))); return tr; };
    $('tabel').replaceChildren(...baris.map(([n, isi2, klik, rmh]) => {
      const tr = el('tr'), td = el('td'), t = el('button', n);
      t.type = 'button'; t.className = 'pilih'; t.onclick = () => { klik(); $('peta').scrollIntoView({ block: 'center' }); };
      td.append(t); tr.append(td); return kolom(tr, isi2, rmh);
    }));
    const tt = el('tr'); tt.append(el('td', 'Jumlah'));
    $('total').replaceChildren(kolom(tt, baris.flatMap((x) => x[1]), rumah.reduce((a, b) => a + b, 0)));
    muatBangunan(d);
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
  $('c-warna').onchange = gambar;

  for (const [teks, nama, berkas, tipe] of [['Unduh peta kabupaten (JPG)', 'jpg.bin', 'Peta_Bangunan_Kabupaten_Gresik.jpg', 'image/jpeg'], ['Unduh rekap dan cek ulang (Excel)', 'xlsx.bin', 'Cek_Ulang_Bangunan_Gresik.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']]) {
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
  $('catatan').append(...catatan.map(([tebal, teks]) => { const li = el('li'); if (tebal) li.append(el('b', tebal), ' '); li.append(teks); return li; }));
  isiDesa(); gambar(); fokus();
}

if (PENJAGA) mintaLogin(); else tampil('Akses untuk halaman ini belum disiapkan.');
