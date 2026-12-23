// Menyusun workbook Excel berumus dari hasil baca.mjs.
// Sheet: RKA (halaman depan + rincian), Schedule Nominal dan Schedule Persen (schedule.mjs), Rekap (per kode rekening, triwulan, bulan), Banding PDF (disembunyikan bila semua cocok).
import { angka, kali } from './baca.mjs?v=6';
import { isiSchedule, NOMINAL, PERSEN } from './schedule.mjs?v=6';

const garis = { style: 'thin', color: { argb: 'FF999999' } };
const KOTAK = { top: garis, left: garis, bottom: garis, right: garis };
const isi = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } });
const huruf = (o = {}) => { const { warna, ...x } = o; return { name: 'Arial', size: 10, ...x, ...(warna ? { color: { argb: 'FF' + warna } } : {}) }; };
const BIASA = huruf(), TEBAL = huruf({ bold: true }), INPUT = huruf({ warna: '0000FF' }), PUTIH = huruf({ bold: true, warna: 'FFFFFF' });
const LINK = huruf({ warna: '008000' }), LINKTEBAL = huruf({ warna: '008000', bold: true });
const KECIL = huruf({ size: 9, italic: true, warna: '595959' }), JUDUL = huruf({ size: 13, bold: true });
const TENGAH = { horizontal: 'center', vertical: 'middle', wrapText: true }, KANAN = { horizontal: 'right', vertical: 'middle' };
const KIRI = { horizontal: 'left', vertical: 'middle', wrapText: true }, POLOS = { vertical: 'middle' };
const KEPALA = isi('1F3864'), ABU = isi('595959'), MUDA = isi('D9E1F2');
const WARNA = ['8EA9DB', 'B4C6E7', 'D9E1F2', 'D9E1F2', 'EDF1F9', 'F2F2F2'];
const RKA = 'RKA', REKAP = 'Rekap', BANDING = 'Banding PDF';
const SISI = ['Sebelum', 'Sesudah'];

export function namaFile(rka, { dariNominal = false } = {}) {
  const s = `RKA ${rka.perubahan ? 'Perubahan ' : ''}${rka.tahun} - ${rka.sub || 'Rincian Belanja'}`.replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return s.slice(0, 120).trim() + (dariNominal ? ' - isi nominal' : '') + '.xlsx';
}

export function buatWorkbook(rka, ExcelJS, { dariNominal = false } = {}) {
  const dua = rka.perubahan, sisi = dua ? [0, 1] : [0], akhir = sisi.length - 1;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BK Mantap'; wb.calcProperties.fullCalcOnLoad = true;
  const lembar = (n, kertas) => wb.addWorksheet(n, { views: [{ showGridLines: false }],
    pageSetup: { paperSize: kertas, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } } });
  const w = lembar(RKA, dua ? 8 : 9), kn = lembar(NOMINAL, 8), kp = lembar(PERSEN, 8), e = lembar(REKAP, 9), q = lembar(BANDING, 9);
  const tulis = (ws, a, v, font = BIASA, alignment = KIRI, o = {}) => {
    const c = ws.getCell(a);
    if (v !== null && v !== undefined && v !== '') c.value = v;
    c.font = font; c.alignment = alignment;
    if (o.kotak) c.border = KOTAK;
    if (o.fill) c.fill = o.fill;
    if (o.fmt) c.numFmt = o.fmt;
    return c;
  };
  const rumus = (formula, result) => ({ formula, result });
  const sen = rka.rincian.some((r) => r.sisi.some((s) => Math.abs(s.pdf - Math.round(s.pdf)) > 0.001 || !Number.isInteger(s.harga || 0)));
  const ANGKA = sen ? '#,##0.00' : '#,##0', RP = `${ANGKA};[Red]-${ANGKA};"-"`;

  // ---- Susunan kolom sheet RKA: A Kode, B Uraian, lalu satu blok per sisi, lalu Bertambah/(Berkurang).
  const nVol = Math.max(3, ...rka.rincian.flatMap((r) => r.sisi.map((s) => (s.vol ? s.vol.length : 0))));
  const kol = (n) => w.getColumn(n).letter;
  // Desimal panjang (661,157024793388) ditampilkan 4 angka; nilai lengkapnya tetap di sel.
  const fmtVol = (n, satuan = '') => (Math.abs(n * 1e4 - Math.round(n * 1e4)) > 1e-6 ? '0.0000' : 'General') + (satuan ? `" ${satuan.replace(/"/g, '')}"` : '');
  const panjang = (v) => String(Math.round(v.n * 1e4) / 1e4).length + v.satuan.length + 3;
  const lebarVol = Math.min(24, Math.max(8, ...rka.rincian.flatMap((r) => r.sisi.flatMap((s) => (s.vol || []).map(panjang)))));
  const lebar = [21, 60], blok = [];
  for (const k of sisi) {
    const m = lebar.length + 1;
    blok[k] = { m, V: Array.from({ length: nVol }, (_, i) => kol(m + i)), K: kol(m + nVol), S: kol(m + nVol + 1), H: kol(m + nVol + 2), P: kol(m + nVol + 3), J: kol(m + nVol + 4), a: m + nVol + 4 };
    lebar.push(...Array(nVol).fill(lebarVol), 13, dua ? 14 : 18, 16, 7, 20);
  }
  if (dua) lebar.push(20);
  const nKol = lebar.length, Z = kol(nKol), D = Z;
  lebar.forEach((x, i) => { w.getColumn(i + 1).width = x; });
  const gabungSel = (b, a1, a2) => { if (a1 !== a2) w.mergeCells(b, a1, b, a2); };
  const muat = (a1, a2) => lebar.slice(a1 - 1, a2).reduce((x, y) => x + y, 0) * 1.05;
  const barisTeks = (s, l) => String(s).split('\n').reduce((n, x) => n + Math.max(1, Math.ceil(x.length / l)), 0);

  // ---- Bagian depan
  const spans = dua
    ? [[1, 1], [2, blok[0].m + nVol + 1], [blok[0].m + nVol + 2, blok[0].a], [blok[1].m, blok[1].m + 1], [blok[1].m + 2, blok[1].a - 1], [blok[1].a, nKol]]
    : [[1, 1], [2, nKol - 2], [nKol - 1, nKol]];
  const seBaris = (b, rent, nilai, f, al, o) => rent.forEach(([a1, a2], i) => {
    gabungSel(b, a1, a2);
    for (let c = a1; c <= a2; c++) w.getCell(b, c).border = KOTAK;
    tulis(w, kol(a1) + b, nilai[i], f, Array.isArray(al) ? al[i] : al, { kotak: 1, ...o });
  });
  gabungSel(1, 1, nKol); tulis(w, 'A1', 'RENCANA KERJA DAN ANGGARAN SATUAN KERJA PERANGKAT DAERAH', JUDUL, TENGAH);
  gabungSel(2, 1, nKol); tulis(w, 'A2', 'Formulir RKA-BELANJA SKPD | ' + rka.judul, BIASA, TENGAH);
  let b = 4, selPagu = null;
  for (const bag of rka.info) {
    seBaris(b, [[1, nKol]], [bag.judul], PUTIH, TENGAH, { fill: KEPALA }); w.getRow(b).height = 20; b++;
    for (const r of bag.baris) {
      let tinggi = 1;
      if (r.length === 2 && r.join('|') === 'Sebelum|Sesudah') {
        seBaris(b, [[1, blok[0].a], [blok[1].m, nKol]], r, TEBAL, TENGAH, { fill: MUDA });
      } else if (r.length === 2) {
        const n = /^Rp/.test(r[1]) ? angka(r[1]) : NaN, uang = !Number.isNaN(n);
        seBaris(b, [[1, 1], [2, nKol]], [r[0], uang ? n : r[1]], BIASA, KIRI);
        if (uang) { const c = w.getCell('B' + b); c.font = INPUT; c.numFmt = `"Rp" ${ANGKA}`; if (r[0] === 'Alokasi ' + rka.tahun && !selPagu) selPagu = 'B' + b; }
        tinggi = barisTeks(r[1], muat(2, nKol));
      } else {
        const kepala = r[0] === 'Indikator';
        seBaris(b, spans, r.map((x, i) => (i % 3 === 2 && !kepala ? null : x)), kepala ? TEBAL : BIASA, r.map((_, i) => (kepala || i % 3 === 2 ? TENGAH : KIRI)), kepala ? { fill: MUDA } : {});
        if (!kepala) r.forEach((x, i) => {
          if (i % 3 !== 2) return;
          const a = kol(spans[i][0]) + b, n = /^Rp/.test(x) ? angka(x) : NaN, persen = x.match(/^([\d.,]+)\s*%$/);
          if (!Number.isNaN(n)) {
            const kait = selPagu && n === rka.pagu && i === r.length - 1;
            tulis(w, a, kait ? rumus(selPagu, n) : n, kait ? BIASA : INPUT, TENGAH, { fmt: `"Rp" ${ANGKA}` });
          } else if (persen) tulis(w, a, Number(persen[1].replace(',', '.')) / 100, INPUT, TENGAH, { fmt: '0.00%' });
          else tulis(w, a, x, BIASA, TENGAH);
        });
        tinggi = Math.max(...r.map((x, i) => barisTeks(x, muat(...spans[i]))));
      }
      w.getRow(b).height = tinggi > 1 ? 13.5 * tinggi + 4 : 18;
      b++;
    }
    b++;
  }
  w.getRow(b - 1).addPageBreak();

  // ---- Ringkasan kecil di atas tabel rincian
  tulis(w, 'A' + b, `Ubah hanya angka biru (Vol 1-${nVol}, Harga, PPN). Angka hitam adalah rumus. Tambah rincian: salin satu baris rincian, sisipkan di bawah rincian terakhir kelompoknya.`, KECIL, POLOS);
  b++;
  const R = b, J = (k) => blok[k].J, brsPagu = R, brsTotal = R + 1, brsSelisih = R + 2;
  const H = R + 4 + (dua ? 1 : 0), awal = H + 1, T = awal + rka.rincian.length;
  const OK = 'OK - semua rincian masuk ke total', SALAH = 'PERIKSA - ada baris rincian yang belum masuk ke subtotal';
  tulis(w, 'A' + R, 'Cek jumlah berjenjang', TEBAL, POLOS);
  const lolos = sisi.map((k) => `ABS(SUMIF(${blok[k].H}${awal}:${blok[k].H}${T},">=0",${J(k)}${awal}:${J(k)}${T})-${J(k)}${T})<1`);
  tulis(w, 'B' + R, rumus(`IF(${lolos.length > 1 ? `AND(${lolos.join(',')})` : lolos[0]},"${OK}","${SALAH}")`, OK), TEBAL, POLOS);
  w.addConditionalFormatting({ ref: 'B' + R, rules: ['=', '<>'].map((op, i) => ({ type: 'expression', priority: i + 1, formulae: [`LEFT($B$${R},2)${op}"OK"`], style: { font: { color: { argb: i ? 'FFC00000' : 'FF008000' } } } })) });
  const ringkas = (brs, label, k, v, f) => { tulis(w, blok[k].H + brs, label, TEBAL, POLOS); tulis(w, J(k) + brs, v, f, KANAN, { kotak: 1, fmt: RP }); };
  if (selPagu) ringkas(brsPagu, `Pagu (Alokasi ${rka.tahun})`, akhir, rumus(selPagu, rka.pagu), TEBAL);
  for (const k of sisi) ringkas(brsTotal, dua ? 'Total ' + SISI[k].toLowerCase() : 'Total rincian', k, rumus(J(k) + T, rka.totalHitung[k]), TEBAL);
  if (selPagu) ringkas(brsSelisih, 'Selisih (Total - Pagu)', akhir, rumus(`${J(akhir)}${brsTotal}-${J(akhir)}${brsPagu}`, rka.totalHitung[akhir] - rka.pagu), TEBAL);

  // ---- Tabel rincian
  const kepalaSel = (a, v, fill = KEPALA) => tulis(w, a, v, PUTIH, TENGAH, { kotak: 1, fill });
  if (dua) {
    ['A', 'B', D].forEach((c) => w.mergeCells(`${c}${H - 1}:${c}${H}`));
    kepalaSel('A' + (H - 1), 'Kode Rekening'); kepalaSel('B' + (H - 1), 'Uraian'); kepalaSel(D + (H - 1), 'Bertambah /\n(Berkurang) (Rp)');
    for (const k of sisi) { gabungSel(H - 1, blok[k].m, blok[k].a); kepalaSel(kol(blok[k].m) + (H - 1), 'Rincian Perhitungan ' + SISI[k], k ? KEPALA : ABU); }
    w.getRow(H - 1).height = 18;
  } else { kepalaSel('A' + H, 'Kode Rekening'); kepalaSel('B' + H, 'Uraian'); }
  for (const k of sisi) {
    ['Koefisien\n(hasil kali Vol)', 'Satuan', 'Harga (Rp)', 'PPN', 'Jumlah (Rp)'].reduce((c, x) => { kepalaSel(kol(c) + H, x, dua && !k ? ABU : KEPALA); return c + 1; }, blok[k].m + nVol);
    blok[k].V.forEach((c, i) => kepalaSel(c + H, 'Vol ' + (i + 1), dua && !k ? ABU : KEPALA));
  }
  w.getRow(H).height = 30;
  rka.rincian.forEach((r, i) => { r.brs = awal + i; });
  // Batas akhir memakai OFFSET dari baris sesudahnya, supaya baris yang disisipkan di ujung kelompok ikut terjumlah.
  const rumusJumlah = (r, k) => {
    const c = blok[k].J, bagian = [];
    for (let i = 0; i < r.anak.length; i++) {
      if (r.anak[i].jenis !== 'item') { bagian.push(c + r.anak[i].brs); continue; }
      let j = i; while (r.anak[j + 1] && r.anak[j + 1].jenis === 'item') j++;
      bagian.push(`SUM(${c}${r.anak[i].brs}:OFFSET(${blok[k].P}${r.anak[j].brs + 1},-1,1))`); i = j;
    }
    return bagian.join('+') || '0';
  };
  const selisih = (n, v) => { if (dua) tulis(w, D + n, rumus(`${J(1)}${n}-${J(0)}${n}`, v[1] - v[0]), w.getCell('B' + n).font, KANAN, { kotak: 1, fmt: RP }); };
  for (const r of rka.rincian) {
    const n = r.brs, item = r.jenis === 'item', f = item ? BIASA : TEBAL;
    const warna = r.jenis === '#' ? 'FFF2CC' : r.jenis === '-' ? 'FFFBEB' : WARNA[Math.min(r.tingkat - 1, 5)];
    for (let c = 1; c <= nKol; c++) { const s = w.getCell(n, c); s.border = KOTAK; s.font = f; if (!item) s.fill = isi(warna); }
    tulis(w, 'A' + n, r.kode, f, KIRI, { fmt: '@' });
    tulis(w, 'B' + n, r.uraian, f, { vertical: 'middle', wrapText: item || r.jenis === '#', indent: item ? 2 : 0 });
    for (const k of sisi) {
      const s = r.sisi[k], B = blok[k];
      if (!item) { tulis(w, B.J + n, rumus(rumusJumlah(r, k), s.nilai), TEBAL, KANAN, { fmt: RP }); continue; }
      // Satuan tiap volume ditaruh di format angka ("40 Orang"), jadi selnya tetap angka.
      B.V.forEach((c, i) => tulis(w, c + n, s.vol[i] ? s.vol[i].n : null, INPUT, TENGAH, { fmt: s.vol[i] ? fmtVol(s.vol[i].n, s.vol[i].satuan) : 'General' }));
      tulis(w, B.K + n, rumus(`PRODUCT(${B.V[0]}${n}:${B.V[nVol - 1]}${n})`, kali(s.vol)), BIASA, TENGAH, { fmt: fmtVol(kali(s.vol)) });
      tulis(w, B.S + n, s.satuan, BIASA, KIRI);
      tulis(w, B.H + n, s.harga, INPUT, KANAN, { fmt: Number.isInteger(s.harga) ? '#,##0' : '#,##0.00' });
      tulis(w, B.P + n, s.ppn, INPUT, TENGAH, { fmt: Number.isInteger(Math.round(s.ppn * 1e6) / 1e4) ? '0%' : '0.0#%' });
      tulis(w, B.J + n, rumus(`${B.K}${n}*${B.H}${n}*(1+${B.P}${n})`, s.nilai), BIASA, KANAN, { fmt: RP });
    }
    selisih(n, r.sisi.map((s) => s.nilai));
    w.getRow(n).height = item ? Math.max(28, 13.5 * barisTeks(r.uraian, 54) + 4) : r.uraian.includes('\n') ? 29 : 17;
  }
  for (let c = 1; c <= nKol; c++) { const s = w.getCell(T, c); s.border = KOTAK; s.fill = isi('8EA9DB'); s.font = TEBAL; }
  for (const k of sisi) {
    tulis(w, blok[k].P + T, dua ? null : 'Jumlah', TEBAL, KANAN);
    if (dua) tulis(w, blok[k].H + T, 'Jumlah ' + SISI[k].toLowerCase(), TEBAL, KANAN);
    tulis(w, J(k) + T, rumus(rka.akar.map((r) => J(k) + r.brs).join('+'), rka.totalHitung[k]), TEBAL, KANAN, { fmt: RP });
  }
  selisih(T, rka.totalHitung); w.getRow(T).height = 20;

  // ---- Tanda tangan, pembahasan, tim anggaran
  let s = T + 2;
  if (rka.ttd.length) w.getRow(T + 1).addPageBreak();
  const U = blok[akhir];
  if (rka.ttd.length) {
    const i = rka.ttd.findIndex((x) => /^NIP/.test(x)), a1 = U.m + nVol;
    [rka.ttd[0], rka.ttd.slice(1, i - 1).join(' '), '', '', '', rka.ttd[i - 1], rka.ttd[i]].forEach((t, k) => { gabungSel(s + k, a1, nKol); tulis(w, kol(a1) + (s + k), t, BIASA, TENGAH); });
    w.getRow(s + 1).height = 28; s += 9;
  }
  for (const [a, v] of rka.catatan) { seBaris(s, [[1, 1], [2, nKol]], [a, v], BIASA, KIRI); s++; }
  if (rka.tim.length) {
    s++; seBaris(s, [[1, nKol]], ['Tim Anggaran Pemerintahan Daerah'], TEBAL, TENGAH);
    const x = blok[0], rent = [[1, 1], [2, 2], [x.m, x.m + nVol], [x.m + nVol + 1, x.m + nVol + 2], [x.m + nVol + 3, dua ? blok[1].m + 1 : nKol]];
    [['No', 'Nama', 'NIP', 'Jabatan', 'Tanda Tangan'], ...rka.tim].forEach((r, k) => { s++; seBaris(s, rent, r, k ? BIASA : TEBAL, TENGAH); w.getRow(s).height = k ? 24 : 18; });
  }
  if (rka.sumber) { s += 2; tulis(w, 'A' + s, 'Sumber: ' + rka.sumber, KECIL, POLOS); }
  w.pageSetup.printTitlesRow = `${dua ? H - 1 : H}:${H}`; w.pageSetup.printArea = `A1:${Z}${s}`;

  const jadwal = isiSchedule({ n: kn, p: kp, rka, dariNominal, sumber: { kolom: J(akhir), brsTotal: T },
    alat: { tulis, rumus, isi, barisTeks, RP, WARNA, digit: sen ? 2 : 0, G: { BIASA, TEBAL, INPUT, PUTIH, LINK, LINKTEBAL, KECIL, JUDUL, TENGAH, KANAN, KIRI, POLOS, KEPALA, ABU, MUDA } } });

  // ---- Rekap per kode rekening
  const akun = rka.rincian.filter((r) => r.jenis === 'akun');
  tulis(e, 'A1', 'Rekap per kode rekening', JUDUL, POLOS);
  tulis(e, 'A2', [rka.sub, rka.judul].filter(Boolean).join(' | '), BIASA, POLOS);
  const judulE = dua ? ['Kode Rekening', 'Uraian', 'Sebelum (Rp)', 'Sesudah (Rp)', 'Bertambah /\n(Berkurang) (Rp)', 'Perubahan'] : ['Kode Rekening', 'Uraian', 'Jumlah (Rp)', 'Porsi'];
  judulE.forEach((x, i) => tulis(e, 'ABCDEF'[i] + 4, x, PUTIH, TENGAH, { kotak: 1, fill: KEPALA }));
  e.getRow(4).height = dua ? 30 : 20;
  // Kolom rekap schedule: jenis belanja (5.1, 5.2, ...) lalu total, persen, kumulatif.
  const jenis = rka.akar.flatMap((r) => (r.subAkun.length ? r.subAkun : [r])), pisah = jenis.length > 1 ? jenis : [];
  e.columns = [21, 85, ...Array(Math.max(4, pisah.length + 4)).fill(20)].map((x) => ({ width: x }));
  const barisE = (n, kode, uraian, brs, v, fill, tot) => {
    const o = { kotak: 1, fill };
    tulis(e, 'A' + n, kode, TEBAL, KIRI, { ...o, fmt: '@' }); tulis(e, 'B' + n, uraian, TEBAL, KIRI, o);
    sisi.forEach((k) => tulis(e, 'CD'[k] + n, rumus(`'${RKA}'!${J(k)}${brs}`, v[k]), LINKTEBAL, KANAN, { ...o, fmt: RP }));
    if (dua) {
      tulis(e, 'E' + n, rumus(`D${n}-C${n}`, v[1] - v[0]), TEBAL, KANAN, { ...o, fmt: RP });
      tulis(e, 'F' + n, rumus(`IF(C${n}=0,IF(D${n}=0,"-","Baru"),E${n}/C${n})`, v[0] === 0 ? (v[1] === 0 ? '-' : 'Baru') : (v[1] - v[0]) / v[0]), TEBAL, KANAN, { ...o, fmt: '0.0%;[Red]-0.0%;"-"' });
    } else tulis(e, 'D' + n, rumus(`IF(C$${tot}=0,0,C${n}/C$${tot})`, rka.totalHitung[0] ? v[0] / rka.totalHitung[0] : 0), TEBAL, KANAN, { ...o, fmt: '0.0%' });
    e.getRow(n).height = barisTeks(uraian, 78) > 1 ? 28 : 17;
  };
  const TE = 5 + akun.length;
  akun.forEach((r, i) => barisE(5 + i, r.kode, r.uraian, r.brs, r.sisi.map((x) => x.nilai), isi(WARNA[Math.min(r.tingkat - 1, 5)]), TE));
  barisE(TE, '', 'Jumlah', T, rka.totalHitung, isi('8EA9DB'), TE);
  if (selPagu) {
    const c = 'CD'[akhir];
    tulis(e, 'B' + (TE + 2), `Pagu (Alokasi ${rka.tahun})`, TEBAL, KANAN); tulis(e, c + (TE + 2), rumus(`'${RKA}'!${selPagu}`, rka.pagu), LINKTEBAL, KANAN, { kotak: 1, fmt: RP });
    tulis(e, 'B' + (TE + 3), 'Selisih (Total - Pagu)', TEBAL, KANAN); tulis(e, c + (TE + 3), rumus(`${c}${TE}-${c}${TE + 2}`, rka.totalHitung[akhir] - rka.pagu), TEBAL, KANAN, { kotak: 1, fmt: RP });
  }

  // ---- Rekap schedule per triwulan dan per bulan
  const KE = 'CDEFGHIJKLMNOP'.split(''), cT = KE[pisah.length], cP = KE[pisah.length + 1], cK = KE[pisah.length + 2], cKP = KE[pisah.length + 3];
  const anggaran = `$${'CD'[akhir]}$${TE}`, totalA = rka.totalHitung[akhir], S = `'${NOMINAL}'!`;
  const rekapWaktu = (b0, judul, label, nama, kolomS, ambil) => {
    tulis(e, 'A' + b0, judul, JUDUL, POLOS);
    const h = b0 + 1, a = h + 1, z = h + nama.length, o = { kotak: 1 };
    e.mergeCells(`A${h}:B${h}`);
    [['A', label], ...pisah.map((r, i) => [KE[i], r.uraian + ' (Rp)']), [cT, 'Total (Rp)'], [cP, 'Persen'], [cK, 'Kumulatif (Rp)'], [cKP, 'Kumulatif (%)']].forEach(([c, x]) => tulis(e, c + h, x, PUTIH, TENGAH, { kotak: 1, fill: KEPALA }));
    e.getCell('B' + h).border = KOTAK; e.getRow(h).height = 30;
    let kum = 0;
    const nTot = ambil(jadwal.nTotal), bagi = (x) => (totalA ? x / totalA : 0);
    nama.forEach((x, i) => {
      const b = a + i; kum += nTot[i];
      e.mergeCells(`A${b}:B${b}`); tulis(e, 'A' + b, x, BIASA, KIRI, o); e.getCell('B' + b).border = KOTAK; e.getRow(b).height = 17;
      pisah.forEach((r, j) => tulis(e, KE[j] + b, rumus(`${S}${kolomS[i]}${r.jadwal}`, ambil(jadwal.nilai(r))[i]), LINK, KANAN, { ...o, fmt: RP }));
      tulis(e, cT + b, rumus(`${S}${kolomS[i]}${jadwal.T}`, nTot[i]), LINKTEBAL, KANAN, { ...o, fmt: RP });
      tulis(e, cP + b, rumus(`IF(${anggaran}=0,0,${cT}${b}/${anggaran})`, bagi(nTot[i])), BIASA, KANAN, { ...o, fmt: '0.00%' });
      tulis(e, cK + b, rumus(i ? `${cK}${b - 1}+${cT}${b}` : `${cT}${b}`, kum), BIASA, KANAN, { ...o, fmt: RP });
      tulis(e, cKP + b, rumus(`IF(${anggaran}=0,0,${cK}${b}/${anggaran})`, bagi(kum)), BIASA, KANAN, { ...o, fmt: '0.00%' });
    });
    const J1 = z + 1, J2 = z + 2, tebal = { kotak: 1, fill: isi('8EA9DB') };
    for (const [b, x] of [[J1, 'Jumlah'], [J2, 'Belum terjadwal']]) {
      const g = b === J1 ? tebal : o;
      e.mergeCells(`A${b}:B${b}`); tulis(e, 'A' + b, x, TEBAL, KIRI, g); e.getCell('B' + b).border = KOTAK; e.getRow(b).height = 17;
      [cK, cKP].forEach((c) => tulis(e, c + b, null, TEBAL, KANAN, g));
    }
    [...pisah.map((r, j) => [KE[j], jadwal.nilai(r), `${S}C${r.jadwal}`]), [cT, jadwal.nTotal, anggaran]].forEach(([c, v, ref], j) => {
      const jml = v.reduce((p, x) => p + x, 0), ang = j < pisah.length ? pisah[j].sisi[akhir].nilai : totalA;
      tulis(e, c + J1, rumus(`SUM(${c}${a}:${c}${z})`, jml), TEBAL, KANAN, { ...tebal, fmt: RP });
      tulis(e, c + J2, rumus(`ROUND(${ref}-${c}${J1},2)`, Math.round((ang - jml) * 100) / 100 || 0), TEBAL, KANAN, { ...o, fmt: RP });
    });
    [[J1, tebal], [J2, o]].forEach(([b, g]) => tulis(e, cP + b, rumus(`IF(${anggaran}=0,0,${cT}${b}/${anggaran})`, bagi(b === J1 ? kum : Math.round((totalA - kum) * 100) / 100 || 0)), TEBAL, KANAN, { ...g, fmt: '0.00%' }));
    return J2;
  };
  const perTw = (v) => [0, 3, 6, 9].map((i) => v[i] + v[i + 1] + v[i + 2]);
  const bT = TE + (selPagu ? 3 : 0) + 3;
  e.getRow(bT - 1).addPageBreak();
  const bB = rekapWaktu(bT, 'Rekap schedule per triwulan', 'Triwulan', jadwal.TW.map((x, i) => `${x} (${jadwal.BULAN[i * 3]} - ${jadwal.BULAN[i * 3 + 2]})`), jadwal.KT, perTw) + 3;
  rekapWaktu(bB, 'Rekap schedule per bulan', 'Bulan', jadwal.BULAN, jadwal.KB, (v) => v);


  // ---- Banding PDF
  tulis(q, 'A1', 'Perbandingan nilai PDF dengan nilai Excel', JUDUL, POLOS);
  tulis(q, 'A2', 'Nilai PDF = angka tercetak SIPD (tetap). Nilai Excel mengikuti sheet RKA, jadi kolom Selisih menunjukkan dampak setiap perubahan Anda.', KECIL, POLOS);
  q.columns = [21, 95, ...sisi.flatMap(() => [18, 18, 18])].map((x) => ({ width: x }));
  tulis(q, 'A4', 'Kode Rekening', PUTIH, TENGAH, { kotak: 1, fill: KEPALA }); tulis(q, 'B4', 'Uraian', PUTIH, TENGAH, { kotak: 1, fill: KEPALA });
  for (const k of sisi) ['Nilai PDF', 'Nilai Excel', 'Selisih'].forEach((x, i) => tulis(q, 'CDEFGH'[k * 3 + i] + 4, x + (dua ? '\n' + SISI[k].toLowerCase() : '') + ' (Rp)', PUTIH, TENGAH, { kotak: 1, fill: dua && !k ? ABU : KEPALA }));
  q.getRow(4).height = dua ? 30 : 18;
  rka.rincian.forEach((r, i) => {
    const n = 5 + i, item = r.jenis === 'item', f = item ? BIASA : TEBAL;
    tulis(q, 'A' + n, r.kode, f, KIRI, { kotak: 1, fmt: '@' });
    tulis(q, 'B' + n, r.uraian.split('\n')[0], f, { vertical: 'middle', indent: item ? 2 : 0 }, { kotak: 1 });
    for (const k of sisi) {
      const [p, x, d] = [0, 1, 2].map((z) => 'CDEFGH'[k * 3 + z] + n), v = r.sisi[k];
      tulis(q, p, v.pdf, INPUT, KANAN, { kotak: 1, fmt: RP });
      tulis(q, x, rumus(`'${RKA}'!${J(k)}${r.brs}`, v.nilai), LINK, KANAN, { kotak: 1, fmt: RP });
      tulis(q, d, rumus(`ROUND(${x}-${p},2)`, Math.round((v.nilai - v.pdf) * 100) / 100 || 0), f, KANAN, { kotak: 1, fmt: RP });
    }
  });
  sisi.forEach((k) => { const c = 'EH'[k]; q.addConditionalFormatting({ ref: `${c}5:${c}${4 + rka.rincian.length}`, rules: [{ type: 'cellIs', operator: 'notEqual', priority: k + 1, formulae: ['0'], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFF8CBAD' } } } }] }); });
  q.pageSetup.printTitlesRow = '4:4';
  // Tidak ada yang perlu diperiksa bila semua nilai cocok; tetap bisa dimunculkan lewat Unhide.
  if (!rka.beda.length && !rka.bedaTotal) q.state = 'hidden';
  wb.views = [{ activeTab: 0, firstSheet: 0, visibility: 'visible' }];
  return wb;
}
