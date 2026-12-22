// Membaca PDF RKA Rincian Belanja cetakan SIPD-RI.
// Tiap sel tabel di PDF digambar sebagai satu kotak, jadi teks cukup dikelompokkan per kotak.

export const angka = (s) => {
  const t = String(s).replace(/Rp\.?/i, '').replace(/\s/g, '');
  const m = t.match(/^(\(|-)?([\d.]+)(?:,(\d+))?\)?$/);
  if (!m) return NaN;
  return (m[1] ? -1 : 1) * Number(m[2].replace(/\./g, '') + '.' + (m[3] || '0'));
};
const rapikan = (s) => s.replace(/\s+/g, ' ').trim();
const gabung = (sel) => rapikan(sel.baris.map((b) => b.str).join(' '));

// "Eksempl" + "ar Kali" adalah satu kata yang terpotong lebar kolom, bukan dua kata.
function gabungSatuan(sel) {
  let hasil = '';
  sel.baris.forEach((b, i) => {
    const prev = sel.baris[i - 1];
    const potong = prev && !/\s/.test(prev.str) && /^[a-z]/.test(b.str) && prev.w + 5 > sel.w - 10;
    hasil += (i && !potong ? ' ' : '') + b.str;
  });
  return rapikan(hasil);
}

async function barisHalaman(page, OPS) {
  const kotak = [];
  const ops = await page.getOperatorList();
  ops.fnArray.forEach((fn, i) => {
    if (fn !== OPS.constructPath) return;
    const [jenis, k] = ops.argsArray[i];
    if (jenis.length !== 1 || jenis[0] !== OPS.rectangle) return;
    const [x, y, w, h] = k;
    const r = { x: Math.min(x, x + w), y: Math.min(y, y + h), w: Math.abs(w), h: Math.abs(h), baris: [] };
    if (r.w > 5 && r.h > 5) kotak.push(r);
  });
  const isi = await page.getTextContent();
  const lepas = [];
  for (const t of isi.items) {
    if (!t.str || !t.str.trim()) continue;
    const x = t.transform[4], y = t.transform[5] + 2;
    let c = null;
    for (const r of kotak) {
      if (x >= r.x - 1 && x <= r.x + r.w && y >= r.y && y <= r.y + r.h && (!c || r.w * r.h < c.w * c.h)) c = r;
    }
    (c ? c.baris : lepas).push({ str: t.str.trim(), x, y, w: t.width });
  }
  for (const r of kotak) {
    // Potongan teks pada garis yang sama disatukan dulu.
    r.baris.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? b.y - a.y : a.x - b.x));
    r.baris = r.baris.reduce((o, b) => {
      const p = o[o.length - 1];
      if (p && Math.abs(p.y - b.y) <= 2) { p.str += ' ' + b.str; p.w = b.x + b.w - p.x; } else o.push({ ...b });
      return o;
    }, []);
  }
  kotak.sort((a, b) => b.y + b.h - (a.y + a.h) || a.x - b.x);
  const baris = [];
  for (const r of kotak) {
    const atas = r.y + r.h, p = baris[baris.length - 1];
    if (p && Math.abs(p.atas - atas) < 1.5) p.sel.push(r); else baris.push({ atas, sel: [r] });
  }
  baris.forEach((b) => b.sel.sort((a, c) => a.x - c.x));
  return { baris, lepas: lepas.map((l) => l.str), adaTeks: isi.items.some((t) => t.str && t.str.trim()) };
}

function bacaKoefisien(teks, harga, ppn, jumlah) {
  const bagian = teks.split(/\s*[xX×]\s*/).map((b) => (b.match(/^[\d.,]+/) || [''])[0]);
  if (!bagian.length || bagian.some((b) => !b)) return null;
  const desimal = bagian.map((b) => Number(b.replace(',', '.')));
  const ribuan = bagian.map((b) => Number(b.replace(/\./g, '').replace(',', '.')));
  const cocok = (v) => Math.abs(v.reduce((a, b) => a * b, 1) * harga * (1 + ppn) - jumlah) < 1;
  // "1.000" bisa berarti 1 atau 1000; yang dipakai adalah yang hasil kalinya sama dengan Jumlah di PDF.
  if (cocok(ribuan)) return ribuan;
  return desimal.some(Number.isNaN) ? (ribuan.some(Number.isNaN) ? null : ribuan) : desimal;
}

export async function bacaRka(data, pdfjs) {
  let doc;
  try {
    doc = await pdfjs.getDocument({ data, isEvalSupported: false, verbosity: 0 }).promise;
  } catch (e) {
    throw new Error(e && e.name === 'PasswordException' ? 'PDF ini memakai kata sandi. Buka kuncinya dulu.' : 'File ini tidak bisa dibuka sebagai PDF.');
  }
  const semua = [], lepas = [];
  let adaTeks = false;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const h = await barisHalaman(await doc.getPage(n), pdfjs.OPS);
      adaTeks = adaTeks || h.adaTeks;
      h.baris.forEach((b) => semua.push({ hal: n, sel: b.sel }));
      lepas.push(...h.lepas);
    }
  } finally {
    await doc.destroy();
  }
  if (!adaTeks) throw new Error('PDF ini hasil scan atau foto, jadi angkanya tidak bisa dibaca. Pakai PDF yang dicetak langsung dari SIPD.');

  const rka = { judul: '', tahun: '', info: [], rincian: [], total: null, ttd: [], catatan: [], tim: [],
    sumber: lepas.find((l) => /^SIPD/i.test(l)) || '' };
  let mode = 'depan', bagian = null, jumlahTotal = 0;
  const asing = [];

  for (const { hal, sel } of semua) {
    const t = sel.map(gabung);
    if (t[0] === 'Kode Rekening') {
      if (t.length !== 4 || t[1] !== 'Uraian' || !/^Jumlah/.test(t[3])) throw new Error('Susunan kolom rincian berbeda dari RKA Rincian Belanja SIPD, jadi belum bisa diubah.');
      mode = 'rinci'; continue;
    }
    if (mode === 'rinci') {
      if (t[0] === 'Koefisien') {
        if (t.join('|') !== 'Koefisien|Satuan|Harga|PPN') throw new Error('Susunan kolom rincian berbeda dari RKA Rincian Belanja SIPD, jadi belum bisa diubah.');
        continue;
      }
      if (sel.length === 1 && /^Rincian Anggaran/.test(t[0])) continue;
      if (/^Jumlah/.test(t[0]) && sel.length === 2) { rka.total = angka(t[1]); jumlahTotal++; mode = 'akhir'; continue; }
      const jml = angka(t[t.length - 1]);
      if (sel.length === 3 && !Number.isNaN(jml)) {
        const L = sel[1].baris.map((b) => b.str);
        if (/^[\d.]+$/.test(t[0].replace(/\s/g, ''))) {
          const kode = t[0].replace(/\s/g, '');
          rka.rincian.push({ jenis: 'akun', tingkat: kode.split('.').length, kode, uraian: t[1], pdf: jml, hal });
          continue;
        }
        const m = t[1].match(/^\[\s*([#-])\s*\]/);
        if (!t[0] && m) {
          const i = L.findIndex((l) => /^Sumber Dana/.test(l));
          const uraian = i > 0 ? rapikan(L.slice(0, i).join(' ')) + '\n      ' + rapikan(L.slice(i).join(' ')) : t[1];
          rka.rincian.push({ jenis: m[1], tingkat: m[1] === '#' ? 50 : 51, kode: '', uraian, pdf: jml, hal });
          continue;
        }
      }
      if (sel.length === 7 && !Number.isNaN(jml)) {
        const harga = angka(t[4]);
        const ppn = Number(t[5].replace('%', '').replace(',', '.').trim() || 0) / 100;
        const vol = bacaKoefisien(t[2], harga, ppn, jml);
        if (vol && !Number.isNaN(harga) && !Number.isNaN(ppn)) {
          const L = sel[1].baris.map((b) => b.str);
          const i = L.findIndex((l) => /^Spesifikasi/.test(l));
          const nama = rapikan((i < 0 ? L : L.slice(0, i)).join(' '));
          const spek = i < 0 ? '' : rapikan(L.slice(i).join(' '));
          rka.rincian.push({ jenis: 'item', tingkat: 99, kode: t[0], uraian: [nama, spek].filter(Boolean).join('\n'),
            vol, satuan: gabungSatuan(sel[3]), harga, ppn, pdf: jml, hal });
          continue;
        }
      }
      asing.push(`halaman ${hal}: "${t.filter(Boolean).join(' | ').slice(0, 90)}"`);
      continue;
    }
    if (mode === 'depan') {
      const th = t.join(' ').match(/Tahun Anggaran (\d{4})/);
      if (th && !rka.tahun) { rka.tahun = th[1]; rka.judul = t[0]; continue; }
      if (sel.length === 1) { bagian = { judul: t[0], baris: [] }; rka.info.push(bagian); continue; }
      if (!bagian) continue;
      if (sel.length === 2) bagian.baris.push([t[0], t[1].replace(/^:\s*/, '')]);
      else if (sel.length === 3) {
        const [a, b, c] = sel.map((s) => s.baris.map((x) => x.str));
        if (b.length === c.length && c.length > 1) b.forEach((x, i) => bagian.baris.push([i ? '' : t[0], x, c[i]]));
        else bagian.baris.push(t);
      }
      continue;
    }
    // Setelah baris Jumlah: tanda tangan, catatan pembahasan, tim anggaran.
    const s = sel.find((x) => /NIP\./.test(gabung(x)) && x.baris.length > 2);
    if (s) rka.ttd = s.baris.map((b) => b.str);
    else if (/^Tim Anggaran/.test(t[0])) mode = 'tim';
    else if (mode === 'tim') { if (t[0] !== 'No' && t.some(Boolean)) rka.tim.push(t); }
    else if (t[0]) rka.catatan.push([t[0], t.slice(1).filter((x) => x && x !== ':').join(' ')]);
  }

  if (!rka.rincian.length) throw new Error('Tabel rincian belanja tidak ditemukan. Pastikan ini PDF RKA Rincian Belanja dari SIPD.');
  if (jumlahTotal > 1) throw new Error('PDF ini memuat lebih dari satu sub kegiatan. Cetak satu PDF untuk tiap sub kegiatan.');
  if (jumlahTotal === 0) throw new Error('Baris "Jumlah" di akhir rincian tidak ditemukan. Mungkin PDF-nya tidak lengkap.');
  if (asing.length) throw new Error(`Ada ${asing.length} baris yang tidak dikenali, jadi file tidak dibuat supaya tidak ada rincian yang hilang (${asing.slice(0, 2).join('; ')}).`);

  rka.info = rka.info.filter((b) => b.baris.length);
  susun(rka);
  periksa(rka);
  return rka;
}

// Menyusun induk-anak dan menghitung ulang semua jumlah.
function susun(rka) {
  const akar = { anak: [], tingkat: 0 }, tumpuk = [akar];
  for (const r of rka.rincian) {
    r.anak = [];
    while (tumpuk[tumpuk.length - 1].tingkat >= r.tingkat) tumpuk.pop();
    r.induk = tumpuk[tumpuk.length - 1];
    r.induk.anak.push(r);
    if (r.jenis !== 'item') tumpuk.push(r);
  }
  rka.akar = akar.anak;
  if (rka.akar.some((r) => r.jenis !== 'akun')) throw new Error('Rincian tidak diawali kode rekening. Mungkin ada halaman PDF yang hilang.');
  const hitung = (r) => {
    r.nilai = r.jenis === 'item' ? r.vol.reduce((a, b) => a * b, 1) * r.harga * (1 + r.ppn) : r.anak.reduce((a, b) => a + hitung(b), 0);
    return r.nilai;
  };
  rka.totalHitung = akar.anak.reduce((a, r) => a + hitung(r), 0);
}

function periksa(rka) {
  rka.beda = rka.rincian.filter((r) => Math.abs(r.nilai - r.pdf) >= 1);
  rka.bedaTotal = Math.abs(rka.totalHitung - rka.total) >= 1;
  const cari = (k) => { for (const b of rka.info) for (const r of b.baris) if (r.length === 2 && r[0] === k) return r[1]; return ''; };
  rka.sub = cari('Sub Kegiatan');
  const p = angka(cari('Alokasi ' + rka.tahun));
  rka.pagu = Number.isNaN(p) ? null : p;
  const item = rka.rincian.filter((r) => r.jenis === 'item');
  rka.jumlahItem = item.length;
  const nama = (r) => r.uraian.split('\n')[0];
  rka.dobel = []; rka.satuanBeda = [];
  const lihat = new Map(), sat = new Map();
  for (const r of item) {
    const kel = r.induk.uraian.split('\n')[0];
    if (!lihat.has(r.induk)) lihat.set(r.induk, new Map());
    const kunci = [r.uraian, r.vol, r.satuan, r.harga].join('|'), m = lihat.get(r.induk);
    if (m.has(kunci)) rka.dobel.push({ nama: nama(r), kelompok: kel, nilai: r.pdf, hal: r.hal });
    m.set(kunci, r);
    const k2 = r.uraian + '|' + r.harga;
    if (!sat.has(k2)) sat.set(k2, { nama: nama(r), harga: r.harga, satuan: new Set() });
    sat.get(k2).satuan.add(r.satuan);
  }
  for (const v of sat.values()) if (v.satuan.size > 1) rka.satuanBeda.push({ ...v, satuan: [...v.satuan] });
}
