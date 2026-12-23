// PDF SIPD versi 2 dicetak lewat browser: tabelnya berupa garis tipis, bukan satu kotak per sel.
// Modul ini menyusun sel dari garis, lalu menghasilkan baris dengan bentuk yang sama seperti versi 1.

const kali = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

// Garis tabel dalam koordinat halaman (pt).
export function bacaGaris(ops, OPS) {
  let m = [1, 0, 0, 1, 0, 0];
  const tumpuk = [], datar = [], tegak = [];
  ops.fnArray.forEach((fn, i) => {
    const a = ops.argsArray[i];
    if (fn === OPS.save) tumpuk.push(m);
    else if (fn === OPS.restore) m = tumpuk.pop() || m;
    else if (fn === OPS.transform) m = kali(m, a);
    else if (fn === OPS.constructPath && a[0].length === 1 && a[0][0] === OPS.rectangle) {
      const [x, y, w, h] = a[1];
      const px = [m[0] * x + m[4], m[0] * (x + w) + m[4]].sort((p, q) => p - q), py = [m[3] * y + m[5], m[3] * (y + h) + m[5]].sort((p, q) => p - q);
      const lw = px[1] - px[0], lh = py[1] - py[0];
      if (lh < 1.6 && lw > 5) datar.push({ y: (py[0] + py[1]) / 2, x1: px[0], x2: px[1] });
      else if (lw < 1.6 && lh > 5) tegak.push({ x: (px[0] + px[1]) / 2, y1: py[0], y2: py[1] });
    }
  });
  return { datar, tegak };
}

const satukan = (v) => v.sort((a, b) => a - b).reduce((o, x) => { if (!o.length || x - o[o.length - 1] > 1.6) o.push(x); return o; }, []);

// Baris halaman dari atas ke bawah: baris tabel ({ sel }) dan teks di luar tabel ({ potong }).
export function barisVersi2({ garis, teks }) {
  const ys = satukan(garis.datar.map((g) => g.y)).reverse(), pita = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const atas = ys[i], bawah = ys[i + 1], tengah = (atas + bawah) / 2;
    if (atas - bawah < 6) continue;
    const xs = satukan(garis.tegak.filter((g) => g.y1 < tengah && g.y2 > tengah).map((g) => g.x));
    if (xs.length < 2) continue;
    pita.push({ atas, bawah, sel: xs.slice(1).map((x, k) => ({ x: xs[k], y: bawah, w: x - xs[k], h: atas - bawah, baris: [] })) });
  }
  const luar = [];
  for (const t of teks) {
    const p = pita.find((b) => t.y > b.bawah && t.y <= b.atas), s = p && p.sel.find((c) => t.x >= c.x - 1 && t.x < c.x + c.w);
    if (s) { s.baris.push(t); continue; }
    const b = luar.find((l) => Math.abs(l.atas - t.y) <= 2);
    if (b) b.potong.push(t); else luar.push({ atas: t.y, potong: [t] });
  }
  luar.forEach((l) => l.potong.sort((a, b) => a.x - b.x));
  return [...pita, ...luar].sort((a, b) => b.atas - a.atas);
}

const isiSel = (s) => s.baris.map((b) => b.str).join(' ').trim();
const nomorKolom = (b) => (b.sel ? b.sel.map(isiSel).join('|') : '');
const urut = (n) => Array.from({ length: n }, (_, i) => i + 1).join('|');
export const jumlahKolomVersi2 = (halaman) => {
  for (const h of halaman) for (const b of h) { const n = b.sel ? b.sel.length : 0; if (n > 4 && nomorKolom(b) === urut(n)) return n; }
  return 0;
};

// Mengubah menjadi deretan { hal, sel } seperti versi 1.
export function samakanVersi2(halaman, sel7) {
  const hasil = [], sel = (baris, w = 0) => ({ x: 0, y: 0, w, h: 0, baris });
  const kepala = ['Kode Rekening', 'Uraian', 'Rincian Perhitungan', 'Jumlah'].map((str) => sel([{ str, w: 0 }]));
  let akhir = false, ttd = [], kv = null;
  halaman.forEach((baris, i) => {
    const hal = i + 1, nomor = baris.findIndex((b) => nomorKolom(b) === urut(7));
    // Kepala tabel (dua pita di atas nomor kolom) diganti satu baris baku.
    if (nomor >= 0) {
      const nama = baris.slice(0, nomor).flatMap((b) => (b.sel || []).map(isiSel)).filter(Boolean);
      if (!sel7.every((k) => nama.includes(k))) throw new Error('KOLOM');
      baris = [...baris.slice(0, nomor).filter((b) => !b.sel), { kepala: true }, ...baris.slice(nomor + 1)];
    }
    for (const b of baris) {
      if (b.kepala) { kv = null; hasil.push({ hal, sel: kepala }); continue; }
      if (b.sel) {
        kv = null;
        if (b.sel.length === 2 && /^Jumlah/.test(isiSel(b.sel[0]))) akhir = true;
        // Baris kode rekening dan kelompok: kolom 3-6 kosong.
        hasil.push({ hal, sel: b.sel.length === 7 && b.sel.slice(2, 6).every((s) => !s.baris.length) ? [b.sel[0], b.sel[1], b.sel[6]] : b.sel });
        continue;
      }
      const p = b.potong, s = p.map((x) => x.str).join(' ');
      if (/^SIPD-RI/.test(s) || /^Halaman \d+$/.test(s)) continue;
      if (akhir) {
        if (/^Tim Anggaran/.test(s)) hasil.push({ hal, sel: [sel(p)] });
        else { ttd.push({ str: s, w: 0 }); if (/^NIP/.test(s)) { hasil.push({ hal, sel: [sel(ttd)] }); ttd = []; } }
        continue;
      }
      const t = p.findIndex((x) => x.str === ':');
      if (t > 0) { kv = sel(p.slice(t + 1)); hasil.push({ hal, sel: [sel(p.slice(0, t)), kv] }); }
      else if (/^(Rincian Anggaran|Indikator dan)/.test(s)) { kv = null; hasil.push({ hal, sel: [sel(p)] }); }
      else if (kv) kv.baris.push(...p); // sambungan nilai yang terlipat
      else throw new Error('ASING:' + s);
    }
  });
  return hasil;
}
