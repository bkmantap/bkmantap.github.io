// Membaca PDF RKA Rincian Belanja cetakan SIPD-RI.
// SIPD versi 1: tiap sel tabel digambar sebagai satu kotak, jadi teks cukup dikelompokkan per kotak.
// SIPD versi 2: lihat versi2.mjs.
import { bacaGaris, barisVersi2, jumlahKolomVersi2, samakanVersi2 } from './versi2.mjs?v=5';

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

// "661.1570" + "2479338" + "8 M2" adalah satu angka yang terpotong lebar kolom.
const gabungAngka = (sel) => rapikan(sel.baris.reduce((h, b) => h + (/[\d.,]$/.test(h) && /^[\d.,]/.test(b.str) ? '' : ' ') + b.str, ''));

// Membedakan baris baru sungguhan dari teks panjang yang hanya terlipat:
// kalau kata berikutnya sebenarnya masih muat, berarti memang baris baru.
function pecahBaris(sel) {
  const hasil = [];
  sel.baris.forEach((b, i) => {
    const prev = sel.baris[i - 1];
    if (prev) {
      const kata = b.str.split(/\s/)[0].length + 1;
      if (prev.w + kata * (b.w / b.str.length) > sel.w - 12) { hasil[hasil.length - 1] += ' ' + b.str; return; }
    }
    hasil.push(b.str);
  });
  return hasil.map(rapikan);
}
const buangTitikDua = (s) => s.replace(/^:\s*/, '');

// Potongan teks pada garis yang sama disatukan.
function satukanGaris(sel) {
  sel.baris.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? b.y - a.y : a.x - b.x));
  sel.baris = sel.baris.reduce((o, b) => {
    const p = o[o.length - 1];
    if (p && Math.abs(p.y - b.y) <= 2) { p.str += ' ' + b.str; p.w = b.x + b.w - p.x; } else o.push({ ...b });
    return o;
  }, []);
}

async function muatHalaman(page) {
  const ops = await page.getOperatorList(), isi = await page.getTextContent();
  const teks = isi.items.filter((t) => t.str && t.str.trim()).map((t) => ({ str: t.str.trim(), x: t.transform[4], y: t.transform[5] + 2, w: t.width }));
  return { ops, teks };
}

function barisVersi1({ ops, teks }, OPS) {
  const kotak = [];
  ops.fnArray.forEach((fn, i) => {
    if (fn !== OPS.constructPath) return;
    const [jenis, k] = ops.argsArray[i];
    if (jenis.length !== 1 || jenis[0] !== OPS.rectangle) return;
    const [x, y, w, h] = k;
    const r = { x: Math.min(x, x + w), y: Math.min(y, y + h), w: Math.abs(w), h: Math.abs(h), baris: [] };
    if (r.w > 5 && r.h > 5) kotak.push(r);
  });
  const lepas = [];
  for (const t of teks) {
    const { x, y } = t;
    let c = null;
    for (const r of kotak) {
      if (x >= r.x - 1 && x <= r.x + r.w && y >= r.y && y <= r.y + r.h && (!c || r.w * r.h < c.w * c.h)) c = r;
    }
    (c ? c.baris : lepas).push(t);
  }
  kotak.forEach(satukanGaris);
  kotak.sort((a, b) => b.y + b.h - (a.y + a.h) || a.x - b.x);
  const baris = [];
  for (const r of kotak) {
    const atas = r.y + r.h, p = baris[baris.length - 1];
    if (p && Math.abs(p.atas - atas) < 1.5) p.sel.push(r); else baris.push({ atas, sel: [r] });
  }
  baris.forEach((b) => b.sel.sort((a, c) => a.x - c.x));
  return { baris, lepas: lepas.map((l) => l.str) };
}

// "40 Orang x 2 Kali" -> [{ n: 40, satuan: 'Orang' }, { n: 2, satuan: 'Kali' }]; "-" -> []
function bacaKoefisien(teks, harga, ppn, jumlah) {
  if (/^-?$/.test(teks)) return [];
  const bagian = teks.split(/\s*[xX×]\s*(?=\d)/).map((b) => b.match(/^(\d[\d.,]*)\s*(.*)$/));
  if (bagian.some((b) => !b)) return null;
  const jadi = (f) => bagian.map((b) => ({ n: f(b[1]), satuan: b[2].trim() }));
  const desimal = jadi((x) => Number(x.replace(',', '.'))), ribuan = jadi((x) => Number(x.replace(/\./g, '').replace(',', '.')));
  const sah = (v) => v.every((x) => !Number.isNaN(x.n));
  const cocok = (v) => sah(v) && Math.abs(kali(v) * harga * (1 + ppn) - jumlah) < 1;
  // SIPD memakai titik sebagai desimal di koefisien. Dibaca sebagai ribuan hanya bila itu yang cocok dengan Jumlah.
  if (!cocok(desimal) && cocok(ribuan)) return ribuan;
  return sah(desimal) ? desimal : sah(ribuan) ? ribuan : null;
}
// Sama dengan PRODUCT di Excel: tanpa angka hasilnya 0.
export const kali = (vol) => (vol.length ? vol.reduce((a, v) => a * v.n, 1) : 0);

const KOLOM = 'Koefisien|Satuan|Harga|PPN';
const BEDA_KOLOM = 'Susunan kolom rincian berbeda dari RKA Rincian Belanja SIPD, jadi belum bisa diubah.';

function bacaSisi(sel, jumlahSel) {
  const pdf = angka(gabung(jumlahSel)), harga = angka(gabung(sel[2])), p = gabung(sel[3]).replace('%', '').replace(',', '.').trim();
  const ppn = p === '' || p === '-' ? 0 : Number(p) / 100;
  if ([pdf, harga, ppn].some(Number.isNaN)) return null;
  const vol = bacaKoefisien(gabungAngka(sel[0]), harga, ppn, pdf);
  return vol && { vol, satuan: gabungSatuan(sel[1]), harga, ppn, pdf };
}

// `pilihan`: 0 = kenali otomatis, 1 atau 2 = versi SIPD yang dipilih pengguna.
export async function bacaRka(data, pdfjs, pilihan = 0) {
  let doc;
  try {
    doc = await pdfjs.getDocument({ data, isEvalSupported: false, verbosity: 0 }).promise;
  } catch (e) {
    throw new Error(e && e.name === 'PasswordException' ? 'PDF ini memakai kata sandi. Buka kuncinya dulu.' : 'File ini tidak bisa dibuka sebagai PDF.');
  }
  const halaman = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) halaman.push(await muatHalaman(await doc.getPage(n)));
  } finally {
    await doc.destroy();
  }
  if (!halaman.some((h) => h.teks.length)) throw new Error('PDF ini hasil scan atau foto, jadi angkanya tidak bisa dibaca. Pakai PDF yang dicetak langsung dari SIPD.');

  const hal2 = halaman.map((h) => {
    const baris = barisVersi2({ garis: bacaGaris(h.ops, pdfjs.OPS), teks: h.teks });
    baris.forEach((b) => (b.sel || []).forEach(satukanGaris));
    return baris;
  });
  const kolom2 = jumlahKolomVersi2(hal2), versi = kolom2 ? 2 : 1;
  let semua = [], lepas = [];
  if (versi === 1) {
    halaman.forEach((h, i) => { const x = barisVersi1(h, pdfjs.OPS); x.baris.forEach((b) => semua.push({ hal: i + 1, sel: b.sel })); lepas.push(...x.lepas); });
    if (!semua.some((b) => gabung(b.sel[0]) === 'Kode Rekening')) throw new Error('Tabel rincian belanja tidak ditemukan. Pastikan ini PDF RKA Rincian Belanja dari SIPD.');
  }
  if (pilihan && pilihan !== versi) throw new Error(`Ini PDF SIPD versi ${versi}, sedangkan yang dipilih versi ${pilihan}. Ganti pilihannya ke versi ${versi} atau Otomatis, lalu pilih PDF ini lagi.`);
  if (versi === 2) {
    if (kolom2 !== 7) throw new Error('PDF SIPD versi 2 dengan susunan kolom ini belum bisa diubah. Untuk versi 2 baru didukung RKA APBD, belum P-APBD.');
    lepas = halaman.flatMap((h) => h.teks.map((t) => t.str));
    try {
      semua = samakanVersi2(hal2, ['Koefisien', 'Satuan', 'Harga (Rp)', 'PPN']);
    } catch (e) {
      if (e.message === 'KOLOM') throw new Error(BEDA_KOLOM);
      if (e.message.startsWith('ASING:')) throw new Error(`Ada teks yang tidak dikenali di PDF ini: "${e.message.slice(6, 96)}".`);
      throw e;
    }
  }

  // perubahan: PDF P-APBD atau pergeseran, dengan kolom Sebelum dan Sesudah.
  const rka = { versi, judul: '', tahun: '', perubahan: false, info: [], rincian: [], total: null, ttd: [], catatan: [], tim: [],
    sumber: lepas.find((l) => /^SIPD/i.test(l)) || '' };
  let mode = 'depan', bagian = null, jumlahTotal = 0, bentuk = null;
  const asing = [];

  for (const { hal, sel } of semua) {
    const t = sel.map(gabung);
    if (t[0] === 'Kode Rekening') {
      const murni = t.length === 4 && t[1] === 'Uraian' && /^Jumlah/.test(t[3]);
      const ubah = t.length === 5 && t[1] === 'Uraian' && /Sebelum$/.test(t[2]) && /Sesudah$/.test(t[3]) && /^Bertambah/.test(t[4]);
      if ((!murni && !ubah) || (bentuk !== null && bentuk !== ubah)) throw new Error(BEDA_KOLOM);
      bentuk = rka.perubahan = ubah; mode = 'rinci'; continue;
    }
    if (mode === 'rinci') {
      const dua = rka.perubahan;
      if (t[0] === 'Koefisien') {
        const k = t.map((x) => x.replace(/\s*\(Rp\)/, '')).join('|');
        if (k !== (dua ? `${KOLOM}|Jumlah|${KOLOM}|Jumlah` : KOLOM)) throw new Error(BEDA_KOLOM);
        continue;
      }
      if (sel.length === 1 && /^Rincian Anggaran/.test(t[0])) continue;
      if (/^Jumlah/.test(t[0]) && sel.length === (dua ? 5 : 2)) {
        rka.total = dua ? [angka(t[1]), angka(t[3])] : [angka(t[1])]; jumlahTotal++; mode = 'akhir'; continue;
      }
      if (sel.length === (dua ? 6 : 3)) {
        const sisi = (dua ? [t[2], t[4]] : [t[2]]).map((x) => ({ pdf: angka(x) }));
        const selisihPdf = dua ? angka(t[5]) : null;
        if (sisi.every((x) => !Number.isNaN(x.pdf)) && !Number.isNaN(selisihPdf)) {
          const kode = t[0].replace(/\s/g, ''), L = sel[1].baris.map((b) => b.str);
          if (/^\d[\d.]*$/.test(kode)) {
            rka.rincian.push({ jenis: 'akun', tingkat: kode.split('.').length, kode, uraian: t[1], sisi, selisihPdf, hal });
            continue;
          }
          const m = t[1].match(/^\[\s*([#-])\s*\]/);
          if (!t[0] && m) {
            const i = L.findIndex((l) => /^Sumber Dana/.test(l));
            const uraian = i > 0 ? rapikan(L.slice(0, i).join(' ')) + '\n      ' + rapikan(L.slice(i).join(' ')) : t[1];
            rka.rincian.push({ jenis: m[1], tingkat: m[1] === '#' ? 50 : 51, kode: '', uraian, sisi, selisihPdf, hal });
            continue;
          }
        }
      }
      if (sel.length === (dua ? 13 : 7)) {
        const sisi = [bacaSisi(sel.slice(2, 6), sel[6])];
        if (dua) sisi.push(bacaSisi(sel.slice(7, 11), sel[11]));
        const selisihPdf = dua ? angka(t[12]) : null;
        if (sisi.every(Boolean) && !Number.isNaN(selisihPdf)) {
          const L = sel[1].baris.map((b) => b.str), i = L.findIndex((l) => /^Spesifikasi/.test(l));
          const nama = rapikan((i < 0 ? L : L.slice(0, i)).join(' ')), spek = i < 0 ? '' : rapikan(L.slice(i).join(' '));
          rka.rincian.push({ jenis: 'item', tingkat: 99, kode: t[0], uraian: [nama, spek].filter(Boolean).join('\n'), sisi, selisihPdf, hal });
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
      const P = sel.map((s) => pecahBaris(s).map(buangTitikDua));
      if (sel.length === 2) bagian.baris.push([t[0], P[1].join('\n')]);
      else if (sel.length === 3 || sel.length === 6) {
        const n = P[1].length;
        const rata = n > 1 && P.every((x, i) => (i % 3 ? x.length === n : true));
        for (let i = 0; i < (rata ? n : 1); i++) bagian.baris.push(P.map((x, k) => (k % 3 === 0 ? (i ? '' : x.join(' ')) : rata ? x[i] : x.join('\n'))));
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
  const hitung = (r, k) => {
    const s = r.sisi[k];
    s.nilai = r.jenis === 'item' ? kali(s.vol) * s.harga * (1 + s.ppn) : r.anak.reduce((a, b) => a + hitung(b, k), 0);
    return s.nilai;
  };
  rka.totalHitung = rka.total.map((_, k) => akar.anak.reduce((a, r) => a + hitung(r, k), 0));
}

function periksa(rka) {
  const beda = (a, b) => Math.abs(a - b) >= 1;
  rka.beda = rka.rincian.filter((r) => r.sisi.some((s) => beda(s.nilai, s.pdf)) || (rka.perubahan && beda(r.sisi[1].nilai - r.sisi[0].nilai, r.selisihPdf)));
  rka.bedaTotal = rka.totalHitung.some((v, k) => beda(v, rka.total[k]));
  const cari = (k) => { for (const b of rka.info) for (const r of b.baris) if (r.length === 2 && r[0] === k) return r[1]; return ''; };
  rka.sub = cari('Sub Kegiatan');
  const p = angka(cari('Alokasi ' + rka.tahun));
  rka.pagu = Number.isNaN(p) ? null : p;
  // Untuk RKA perubahan yang diperiksa adalah kolom Sesudah. Baris bernilai nol dilewati.
  const item = rka.rincian.filter((r) => r.jenis === 'item').map((r) => ({ r, s: r.sisi[r.sisi.length - 1] })).filter((x) => x.s.pdf > 0);
  const nama = (r) => r.uraian.split('\n')[0];
  rka.dobel = []; rka.satuanBeda = [];
  const lihat = new Map(), sat = new Map();
  for (const { r, s } of item) {
    if (!lihat.has(r.induk)) lihat.set(r.induk, new Set());
    const kunci = JSON.stringify([r.uraian, s.vol, s.satuan, s.harga]), m = lihat.get(r.induk);
    if (m.has(kunci)) rka.dobel.push({ nama: nama(r), kelompok: nama(r.induk), nilai: s.pdf, hal: r.hal });
    m.add(kunci);
    const k2 = r.uraian + '|' + s.harga;
    if (!sat.has(k2)) sat.set(k2, { nama: nama(r), harga: s.harga, satuan: new Set() });
    sat.get(k2).satuan.add(s.satuan);
  }
  for (const v of sat.values()) if (v.satuan.size > 1) rka.satuanBeda.push({ ...v, satuan: [...v.satuan] });
}
