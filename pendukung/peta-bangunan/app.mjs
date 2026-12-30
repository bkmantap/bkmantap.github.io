// Data di folder data/ terenkripsi (AES-GCM). Kuncinya hanya diberikan server penjaga kepada akun yang terdaftar.
// Daftar akun ada di Apps Script, bukan di sini.
const PENJAGA = 'https://script.google.com/macros/s/AKfycbwF9sK1od0f14RCtWMNZQGX_Ha9L0JfFYOn5xjPHl52E9IywQoxsmEd59vs_deBif-Beg/exec';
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
  const r = await fetch(`data/${nama}?v=2`);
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

// Mulai tingkat zoom ini garis tiap bangunan digambar; di bawahnya cukup titik.
const ZOOM_GARIS = 14;

function mulai({ titik, catatan, kec, rumah, desa, batas, batasKec }) {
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
  const lDesa = batas.map((b, j) => bidang(b, { color: '#fff', weight: 0.6, opacity: 0.8, fillColor: warna(desa[j][2]) }).bindTooltip(tempat(j), { sticky: true }).on('click', (e) => { if (peta.getZoom() < ZOOM_GARIS) { L.DomEvent.stopPropagation(e); pilihDesa(j); } }));
  const lKec = batasKec.map((b) => bidang(b, { color: '#fff', weight: 1.8, fill: false, interactive: false }));
  const gDesa = L.layerGroup().addTo(peta), gKec = L.layerGroup(lKec).addTo(peta);
  const semua = L.featureGroup(lKec.filter((_, i) => !['Sangkapura', 'Tambak'].includes(kec[i]))).getBounds();
  const jumlah = (js, i) => js.reduce((a, j) => a + desa[j][i], 0);
  const sel = (n) => el('td', angka(n));

  // Titik dan garis bangunan ada di atas batas desa, tetapi tidak menghalangi ketukan.
  Object.assign(peta.createPane('bangunan').style, { zIndex: 450, pointerEvents: 'none' });
  // Dua ketajaman: yang kedua lebih tebal, untuk peta yang diperkecil sampai se-kabupaten.
  const buatTitik = (dua, zIndex) => dua.map((g) => L.layerGroup(g.map((x) => L.imageOverlay(URL.createObjectURL(new Blob([Uint8Array.from(atob(x.png), (c) => c.charCodeAt(0))], { type: 'image/png' })), x.batas, { pane: 'bangunan', zIndex }))));
  const lTitik = { b: buatTitik(titik, 1) };
  // Kelompok bangunan menurut luas atap. Yang kecil dan besar baru dimuat saat dinyalakan.
  // [folder data, warna garis, warna isi, nama, kotak centang]
  const JENIS = [['b', '#00E5FF', 'rgba(0,229,255,.14)', 'Bangunan 30-400 m²'], ['k', '#FFD400', 'rgba(255,212,0,.14)', 'Di bawah 30 m²', 'c-kecil'], ['l', '#FF4FA3', 'rgba(255,79,163,.18)', 'Di atas 400 m²', 'c-besar']];
  const aktif = () => JENIS.filter((x) => !x[4] || $(x[4]).checked);

  const simpanan = new Map(), kotak = lDesa.map((x) => x.getBounds().pad(0.02));
  // Koordinat disimpan sebagai posisi Mercator 0..1 supaya cepat digambar di semua tingkat zoom.
  function muat(j, jenis = 'b') {
    const nama = `${jenis}/${j}.bin`;
    if (!simpanan.has(nama)) {
      simpanan.set(nama, bukaJson(nama).then((isi) => {
        let a = 0, b = 0;
        return isi.map(([luas, ...d]) => {
          a += d[0]; b += d[1];
          const p = []; let y = a, x = b, x0 = 1, x1 = 0, y0 = 1, y1 = 0;
          for (let i = 0; i < d.length; i += 2) {
            if (i) { y += d[i]; x += d[i + 1]; }
            const mx = x / 36e7 + 0.5, my = (1 - Math.asinh(Math.tan(y / 1e6 * Math.PI / 180)) / Math.PI) / 2;
            p.push(mx, my);
            x0 = Math.min(x0, mx); x1 = Math.max(x1, mx); y0 = Math.min(y0, my); y1 = Math.max(y1, my);
          }
          return { luas, p, x0, x1, y0, y1 };
        });
      }).catch((e) => { simpanan.delete(nama); throw e; }));
    }
    return simpanan.get(nama);
  }
  const keMercator = (ll) => [ll.lng / 360 + 0.5, (1 - Math.asinh(Math.tan(ll.lat * Math.PI / 180)) / Math.PI) / 2];
  let memuat = false, galat = false;
  const Garis = L.GridLayer.extend({
    createTile(c, selesai) {
      const kanvas = el('canvas'), s = this.getTileSize().x, dpr = Math.min(window.devicePixelRatio || 1, 2);
      kanvas.width = kanvas.height = s * dpr;
      const n = 2 ** c.z, batasPetak = this._tileCoordsToBounds(c), pilihan = $('desa').value, tampil = aktif();
      const js = kotak.flatMap((b, j) => (b.intersects(batasPetak) ? [j] : []));
      const g = kanvas.getContext('2d'), k = n * s;
      g.scale(dpr, dpr); g.lineWidth = c.z > 15 ? 1.5 : 1;
      const lukis = (j) => Promise.all(tampil.map(async ([jenis, warnaGaris, warnaIsi]) => {
        const isi = await muat(j, jenis);
        if (kanvas.batal) return;
        g.strokeStyle = warnaGaris; g.fillStyle = warnaIsi;
        g.globalAlpha = pilihan === '' || +pilihan === j ? 1 : 0.4;
        g.beginPath();
        for (const { p, x0, x1, y0, y1 } of isi) {
          if (x1 * n < c.x || x0 * n > c.x + 1 || y1 * n < c.y || y0 * n > c.y + 1) continue;
          for (let q = 0; q < p.length; q += 2) g[q ? 'lineTo' : 'moveTo'](p[q] * k - c.x * s, p[q + 1] * k - c.y * s);
          g.closePath();
        }
        g.fill(); g.stroke();
      }));
      // Desa yang dipilih tampil lebih dulu; data desa tetangga baru dimuat sesudahnya.
      (async () => {
        if (pilihan !== '') {
          await muat(+pilihan);
          if (js.includes(+pilihan)) { await lukis(+pilihan); selesai(null, kanvas); }
          await new Promise((r) => setTimeout(r, 150));
          if (kanvas.batal) return;
        }
        await Promise.all(js.filter((j) => pilihan === '' || j !== +pilihan).map(lukis));
        selesai(null, kanvas);
      })().catch((e) => { console.error(e); galat = true; selesai(e, kanvas); segarkan(); });
      return kanvas;
    },
  });
  const lGaris = new Garis({ pane: 'bangunan', minZoom: ZOOM_GARIS, maxZoom: 20 }).on('tileunload', (e) => { e.tile.batal = true; });

  // Ketuk bangunan untuk melihat luasnya.
  peta.on('click', async (e) => {
    if (peta.getZoom() < ZOOM_GARIS) return;
    const [x, y] = keMercator(e.latlng);
    // Kalau ketukan tidak tepat kena, pakai bangunan terdekat dalam jarak seujung jari.
    let dekatnya = null, jarak = 10 / (256 * 2 ** peta.getZoom());
    for (const j of kotak.flatMap((b, i) => (b.contains(e.latlng) ? [i] : []))) {
      const isi = (await Promise.all(aktif().map(([jenis]) => muat(j, jenis).catch(() => [])))).flat();
      for (const b of isi) {
        const { p, x0, x1, y0, y1 } = b, luar = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
        if (luar >= jarak) continue;
        let dalam = false;
        for (let a = 0, c = p.length - 2; a < p.length; c = a, a += 2) if ((p[a + 1] > y) !== (p[c + 1] > y) && x < (p[c] - p[a]) * (y - p[a + 1]) / (p[c + 1] - p[a + 1]) + p[a]) dalam = !dalam;
        // Di dalam kotak pembatas tetapi di luar garisnya: dihitung dekat, bukan kena.
        const n = dalam ? 0 : Math.max(luar, jarak / 2);
        if (n < jarak) { jarak = n; dekatnya = [b, j]; }
      }
    }
    if (dekatnya) {
      const [kena, j] = dekatnya;
      const w = el('div'), m = el('a', 'Buka di Google Maps');
      m.href = `https://www.google.com/maps/search/?api=1&query=${e.latlng.lat.toFixed(6)},${e.latlng.lng.toFixed(6)}`; m.target = '_blank'; m.rel = 'noopener';
      w.append(el('b', 'Bangunan'), el('br'), `Luas atap sekitar ${angka(kena.luas)} m²`, el('br'), tempat(j), el('br'), m);
      return L.popup().setLatLng(e.latlng).setContent(w).openOn(peta);
    }
  });

  // Petunjuk di dalam peta mengikuti tingkat zoom.
  const petunjuk = L.control({ position: 'bottomleft' }), teksPetunjuk = el('span'), dekat = el('button', 'Lihat rumah dari dekat');
  petunjuk.onAdd = () => { const w = el('div'); w.className = 'petunjuk'; dekat.type = 'button'; w.append(teksPetunjuk, dekat); L.DomEvent.disableClickPropagation(w); return w; };
  petunjuk.addTo(peta);
  function segarkan() {
    const jauh = peta.getZoom() < ZOOM_GARIS, berwarna = $('c-warna').checked;
    const tebal = peta.getZoom() < 12;
    const tampil = aktif().map((x) => x[0]), biru = tampil.length > 1 ? '' : ' biru';
    // Titik kecil dan besar selalu memakai yang tipis, supaya tidak menutupi yang biru.
    for (const [jenis, dua] of Object.entries(lTitik)) dua.forEach((x, i) => { if (jauh && tampil.includes(jenis) && !(berwarna && jenis === 'b') && (tebal && jenis === 'b') === !!i) x.addTo(peta); else x.remove(); });
    dekat.hidden = !jauh;
    teksPetunjuk.textContent = jauh ? (berwarna ? 'Perbesar peta untuk melihat bangunan.' : tampil.length > 1 ? `Biru = 30-400 m²${tampil.includes('k') ? ', kuning = kecil' : ''}${tampil.includes('l') ? ', merah muda = besar' : ''}. Perbesar peta supaya warnanya jelas.` : `Titik biru = bangunan. Perbesar peta untuk melihat garisnya.`)
      : memuat ? 'Memuat garis bangunan...' : galat ? 'Sebagian garis gagal dimuat. Geser peta untuk mencoba lagi.' : `Kotak${biru} = bangunan. Ketuk untuk melihat luasnya.`;
  }
  peta.on('zoomend', segarkan);
  lGaris.on('loading', () => { memuat = true; galat = false; segarkan(); }).on('tileerror', () => { galat = true; }).on('load', () => { memuat = false; segarkan(); });
  async function keBangunan(j, zoom) {
    const isi = await muat(j).catch(() => []);
    if (!isi.length) return peta.setView(lDesa[j].getBounds().getCenter(), zoom);
    const tengah = (i) => isi.map((x) => x.p[i]).sort((a, b) => a - b)[isi.length >> 1];
    const x = tengah(0), y = tengah(1), d2 = ({ p }) => (p[0] - x) ** 2 + (p[1] - y) ** 2;
    const [mx, my] = isi.reduce((a, b) => (d2(b) < d2(a) ? b : a)).p;
    peta.setView([Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180 / Math.PI, mx * 360 - 180], zoom);
  }
  // Tombol membuka desa dengan bangunan terbanyak di wilayah yang sedang dipilih.
  dekat.onclick = () => {
    const k = $('kec').value, d = $('desa').value;
    const js = d !== '' ? [+d] : desa.flatMap((x, j) => (k === '' || x[1] === +k ? [j] : []));
    keBangunan(js.reduce((a, b) => (desa[b][2] > desa[a][2] ? b : a)), 17);
  };

  function gambar() {
    const k = $('kec').value, d = $('desa').value;
    const cocok = (j) => (d !== '' ? +d === j : k === '' || desa[j][1] === +k);
    peta.closePopup();
    gDesa.clearLayers();
    const isi = $('c-warna').checked && d === '' ? 0.55 : 0;
    lDesa.forEach((x, j) => { if (cocok(j)) gDesa.addLayer(x.setStyle({ weight: d !== '' ? 3.5 : k !== '' ? 1.2 : 0.6, opacity: d !== '' ? 0.9 : k !== '' || isi ? 0.7 : 0.35, fillOpacity: isi })); });
    lKec.forEach((x, i) => x.setStyle({ weight: k !== '' && +k === i ? 3.5 : 1.8 }));
    const legenda = [...aktif().map((x) => [x[1], x[3]]), ...(isi ? KELAS.map(([, w, t]) => [w, `${t} per desa`]) : [])];
    $('legenda').replaceChildren(...legenda.map(([w, t]) => { const s = el('span'), i = el('i'); s.className = 'k'; i.style.background = w; s.append(i, t); return s; }));

    const js = desa.flatMap((_, j) => (cocok(j) ? [j] : []));
    const r = d !== '' ? null : k !== '' ? rumah[k] : rumah.reduce((a, b) => a + b, 0);
    $('status').textContent = `${d !== '' ? tempat(+d) : k !== '' ? `Kecamatan ${kec[k]}` : 'Semua kecamatan'}: ${angka(jumlah(js, 2))} bangunan 30-400 m²` +
      (r === null ? `, ${angka(jumlah(js, 3))} lebih kecil dan ${angka(jumlah(js, 4))} lebih besar.` : `, perkiraan ${angka(Math.round(r / 100) * 100)} rumah${$('c-kecil').checked ? `, ${angka(jumlah(js, 3))} bangunan lebih kecil` : ''}${$('c-besar').checked ? `, ${angka(jumlah(js, 4))} bangunan lebih besar` : ''}.`);
    const perDesa = k !== '';
    $('judul-tabel').textContent = perDesa ? `Rekap per desa, ${kec[k]}` : 'Rekap per kecamatan';
    $('kolom').textContent = perDesa ? 'Desa/kelurahan' : 'Kecamatan';
    $('kolom-rumah').hidden = perDesa;
    // Kolom bangunan kecil dan besar mengikuti pilihan yang dicentang; perkiraan rumah tidak terpengaruh.
    const tambahan = [['c-kecil', 'kolom-kecil', 3], ['c-besar', 'kolom-besar', 4]].filter(([c, th]) => { $(th).hidden = !$(c).checked; return $(c).checked; });
    const baris = perDesa ? desa.flatMap((x, j) => (x[1] === +k ? [[x[0], [j], () => pilihDesa(j)]] : [])) : kec.map((n, i) => [n, desa.flatMap((x, j) => (x[1] === i ? [j] : [])), () => pilihKec(i), rumah[i]]);
    const kolom = (tr, isi, rmh) => { tr.append(sel(jumlah(isi, 2)), ...tambahan.map((x) => sel(jumlah(isi, x[2])))); if (!perDesa) tr.append(sel(Math.round(rmh / 100) * 100)); tr.append(sel(jumlah(isi, 5))); return tr; };
    $('tabel').replaceChildren(...baris.map(([n, isi2, klik, rmh]) => {
      const tr = el('tr'), td = el('td'), t = el('button', n);
      t.type = 'button'; t.className = 'pilih'; t.onclick = () => { klik(); $('peta').scrollIntoView({ block: 'center' }); };
      td.append(t); tr.append(td); return kolom(tr, isi2, rmh);
    }));
    const tt = el('tr'); tt.append(el('td', 'Jumlah'));
    $('total').replaceChildren(kolom(tt, baris.flatMap((x) => x[1]), rumah.reduce((a, b) => a + b, 0)));
    segarkan();
  }
  function isiDesa() {
    const k = $('kec').value, awal = el('option', 'Semua desa'); awal.value = '';
    const milik = (n) => desa.flatMap((x, j) => { if (x[1] !== n) return []; const o = el('option', x[0]); o.value = j; return [o]; });
    $('desa').replaceChildren(awal, ...(k !== '' ? milik(+k) : kec.map((x, n) => { const g = el('optgroup'); g.label = x; g.append(...milik(n)); return g; })));
  }
  function fokus() {
    const k = $('kec').value, d = $('desa').value;
    // Desa yang luas dibuka di permukimannya, supaya garis bangunan langsung terlihat.
    if (d !== '' && peta.getBoundsZoom(lDesa[d].getBounds()) < ZOOM_GARIS) return keBangunan(+d, ZOOM_GARIS);
    peta.fitBounds(d !== '' ? lDesa[d].getBounds() : k !== '' ? lKec[k].getBounds() : semua, { paddingTopLeft: [12, 12], paddingBottomRight: [12, peta.getSize().x < 600 ? petunjuk.getContainer().offsetHeight + 44 : 12], animate: false });
  }
  // Garis dilepas dulu dan dipasang lagi setelah peta pindah, jadi hanya digambar sekali di tempat baru.
  // Jangan pakai lGaris.redraw(): ia mengabaikan minZoom, sehingga data semua desa ikut terunduh saat peta masih jauh.
  async function tampilkan() { lGaris.remove(); gambar(); await fokus(); lGaris.addTo(peta); segarkan(); }
  function pilihKec(k) { $('kec').value = k; isiDesa(); tampilkan(); }
  function pilihDesa(j) { $('kec').value = desa[j][1]; isiDesa(); $('desa').value = j; tampilkan(); }
  kec.forEach((x, i) => { const o = el('option', x); o.value = i; $('kec').append(o); });
  $('kec').onchange = () => pilihKec($('kec').value);
  $('desa').onchange = () => { const d = $('desa').value; if (d !== '') pilihDesa(+d); else tampilkan(); };
  $('c-warna').onchange = gambar;
  for (const [jenis, , , , id] of JENIS.slice(1)) $(id).onchange = async () => {
    lGaris.remove(); gambar(); lGaris.addTo(peta);
    if (!$(id).checked || lTitik[jenis]) return;
    try { const isi = buatTitik(await bukaJson(`titik-${jenis}.bin`), jenis === 'k' ? 2 : 3); lTitik[jenis] ??= isi; segarkan(); }
    catch (e) { console.error(e); $(id).checked = false; lGaris.remove(); gambar(); lGaris.addTo(peta); $('status').textContent = 'Data gagal dimuat. Periksa internet, lalu centang lagi.'; }
  };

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
  isiDesa(); tampilkan();
}

mintaLogin();
