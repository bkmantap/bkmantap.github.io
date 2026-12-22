// Menyusun workbook Excel berumus dari hasil baca.mjs.
import { angka } from './baca.mjs';

const garis = { style: 'thin', color: { argb: 'FF999999' } };
const KOTAK = { top: garis, left: garis, bottom: garis, right: garis };
const isi = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } });
const huruf = (o = {}) => { const { warna, ...x } = o; return { name: 'Arial', size: 10, ...x, ...(warna ? { color: { argb: 'FF' + warna } } : {}) }; };
const BIASA = huruf(), TEBAL = huruf({ bold: true }), INPUT = huruf({ warna: '0000FF' }), PUTIH = huruf({ bold: true, warna: 'FFFFFF' });
const KECIL = huruf({ size: 9, italic: true, warna: '595959' }), JUDUL = huruf({ size: 13, bold: true });
const TENGAH = { horizontal: 'center', vertical: 'middle', wrapText: true }, KANAN = { horizontal: 'right', vertical: 'middle' };
const KIRI = { horizontal: 'left', vertical: 'middle', wrapText: true }, POLOS = { vertical: 'middle' };
const RP = '#,##0;[Red]-#,##0;"-"', KEPALA = isi('1F3864');
const WARNA = ['8EA9DB', 'B4C6E7', 'D9E1F2', 'D9E1F2', 'EDF1F9', 'F2F2F2'];
const DEPAN = 'Halaman Depan', RINCI = 'Rincian Belanja', BANDING = 'Banding PDF';

export function namaFile(rka) {
  const s = `RKA ${rka.tahun} - ${rka.sub || 'Rincian Belanja'}`.replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return s.slice(0, 120).trim() + '.xlsx';
}

export function buatWorkbook(rka, ExcelJS) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BK Mantap'; wb.calcProperties.fullCalcOnLoad = true;
  const cetak = (o) => ({ paperSize: 9, orientation: o, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } });
  const lembar = (n, o, beku) => wb.addWorksheet(n, { pageSetup: cetak(o), views: [{ showGridLines: false, ...beku }] });
  const nVol = Math.max(3, ...rka.rincian.map((r) => (r.vol ? r.vol.length : 0)));
  const H = 9, awal = H + 1;
  const d = lembar(DEPAN, 'portrait', {});
  const w = lembar(RINCI, 'landscape', { state: 'frozen', xSplit: 2, ySplit: H });
  const q = lembar(BANDING, 'landscape', { state: 'frozen', ySplit: 4 });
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

  // ---- Halaman Depan
  d.columns = [{ width: 25 }, { width: 85 }, { width: 25 }];
  d.mergeCells('A1:C1'); tulis(d, 'A1', 'RENCANA KERJA DAN ANGGARAN SATUAN KERJA PERANGKAT DAERAH', JUDUL, TENGAH);
  d.mergeCells('A2:C2'); tulis(d, 'A2', 'Formulir RKA-BELANJA SKPD | ' + rka.judul, BIASA, TENGAH);
  let b = 4, selPagu = null;
  for (const bag of rka.info) {
    d.mergeCells(`A${b}:C${b}`); tulis(d, `A${b}`, bag.judul, PUTIH, TENGAH, { kotak: 1, fill: KEPALA }); d.getRow(b).height = 20; b++;
    for (const r of bag.baris) {
      const nilai = r[r.length - 1], n = /^Rp/.test(nilai) ? angka(nilai) : NaN;
      if (r.length === 2) {
        d.mergeCells(`B${b}:C${b}`);
        tulis(d, `A${b}`, r[0], BIASA, KIRI, { kotak: 1 });
        if (!Number.isNaN(n)) {
          tulis(d, `B${b}`, n, INPUT, KIRI, { kotak: 1, fmt: '"Rp" #,##0' });
          if (r[0] === 'Alokasi ' + rka.tahun && !selPagu) selPagu = `B${b}`;
        } else tulis(d, `B${b}`, nilai, BIASA, KIRI, { kotak: 1 });
        d.getRow(b).height = nilai.length > 105 ? 30 : 18;
      } else {
        const kepala = r[0] === 'Indikator', f = kepala ? TEBAL : BIASA, o = { kotak: 1, ...(kepala ? { fill: isi('D9E1F2') } : {}) };
        tulis(d, `A${b}`, r[0], f, kepala ? TENGAH : KIRI, o); tulis(d, `B${b}`, r[1], f, kepala ? TENGAH : KIRI, o);
        const persen = nilai.match(/^([\d.,]+)\s*%$/);
        if (!Number.isNaN(n)) tulis(d, `C${b}`, selPagu && n === rka.pagu ? rumus(selPagu, n) : n, selPagu && n === rka.pagu ? BIASA : INPUT, TENGAH, { ...o, fmt: '"Rp" #,##0' });
        else if (persen) tulis(d, `C${b}`, Number(persen[1].replace(',', '.')) / 100, INPUT, TENGAH, { ...o, fmt: '0.00%' });
        else tulis(d, `C${b}`, nilai, f, TENGAH, o);
        d.getRow(b).height = r[1].length > 85 ? 15 * Math.ceil(r[1].length / 85) + 2 : 18;
      }
      b++;
    }
    b++;
  }
  if (rka.sumber) tulis(d, `A${b}`, 'Sumber: ' + rka.sumber, KECIL, POLOS);

  // ---- Rincian Belanja
  const kol = (n) => w.getColumn(n).letter;
  const V1 = 3, VN = 2 + nVol, K = kol(VN + 1), S = kol(VN + 2), HG = kol(VN + 3), P = kol(VN + 4), J = kol(VN + 5), nKol = VN + 5;
  const lebar = [21, 60, ...Array(nVol).fill(8), 13, 18, 16, 7, 20];
  lebar.forEach((x, i) => { w.getColumn(i + 1).width = x; });
  tulis(w, 'A1', 'Rincian Anggaran Belanja Kegiatan - Satuan Kerja Perangkat Daerah', JUDUL, POLOS);
  tulis(w, 'A2', [rka.sub, rka.judul].filter(Boolean).join(' | '), BIASA, POLOS);
  tulis(w, 'A3', `Ubah hanya angka biru (Vol 1-${nVol}, Harga, PPN). Angka hitam adalah rumus. Tambah rincian: salin satu baris rincian, sisipkan di bawah rincian terakhir kelompoknya.`, KECIL, POLOS);
  const kepala = ['Kode Rekening', 'Uraian', ...Array.from({ length: nVol }, (_, i) => 'Vol ' + (i + 1)), 'Koefisien\n(hasil kali Vol)', 'Satuan', 'Harga (Rp)', 'PPN', 'Jumlah (Rp)'];
  kepala.forEach((x, i) => tulis(w, kol(i + 1) + H, x, PUTIH, TENGAH, { kotak: 1, fill: KEPALA }));
  w.getRow(H).height = 30;
  rka.rincian.forEach((r, i) => { r.brs = awal + i; });
  const T = awal + rka.rincian.length;
  // Batas akhir memakai OFFSET dari baris sesudahnya, supaya baris yang disisipkan di ujung kelompok ikut terjumlah.
  const rumusJumlah = (r) => {
    const bagian = [];
    for (let i = 0; i < r.anak.length; i++) {
      if (r.anak[i].jenis !== 'item') { bagian.push(J + r.anak[i].brs); continue; }
      let j = i; while (r.anak[j + 1] && r.anak[j + 1].jenis === 'item') j++;
      bagian.push(`SUM(${J}${r.anak[i].brs}:OFFSET(${P}${r.anak[j].brs + 1},-1,1))`); i = j;
    }
    return bagian.join('+') || '0';
  };
  for (const r of rka.rincian) {
    const n = r.brs, item = r.jenis === 'item', f = item ? BIASA : TEBAL;
    const warna = r.jenis === '#' ? 'FFF2CC' : r.jenis === '-' ? 'FFFBEB' : WARNA[Math.min(r.tingkat - 1, 5)];
    for (let c = 1; c <= nKol; c++) { const s = w.getCell(n, c); s.border = KOTAK; s.font = f; if (!item) s.fill = isi(warna); }
    tulis(w, 'A' + n, r.kode, f, KIRI, { fmt: '@' });
    tulis(w, 'B' + n, r.uraian, f, { vertical: 'middle', wrapText: item || r.jenis === '#', indent: item ? 2 : 0 });
    if (item) {
      for (let i = 0; i < nVol; i++) tulis(w, kol(V1 + i) + n, r.vol[i], INPUT, TENGAH, { fmt: Number.isInteger(r.vol[i] ?? 0) ? '#,##0' : '#,##0.00##' });
      const k = r.vol.reduce((a, x) => a * x, 1);
      tulis(w, K + n, rumus(`PRODUCT(${kol(V1)}${n}:${kol(VN)}${n})`, k), BIASA, TENGAH, { fmt: Number.isInteger(k) ? '#,##0' : '#,##0.00##' });
      tulis(w, S + n, r.satuan, BIASA, KIRI);
      tulis(w, HG + n, r.harga, INPUT, KANAN, { fmt: Number.isInteger(r.harga) ? '#,##0' : '#,##0.00' });
      tulis(w, P + n, r.ppn, INPUT, TENGAH, { fmt: Number.isInteger(Math.round(r.ppn * 1e6) / 1e4) ? '0%' : '0.0#%' });
      tulis(w, J + n, rumus(`${K}${n}*${HG}${n}*(1+${P}${n})`, r.nilai), BIASA, KANAN, { fmt: RP });
      const brs = r.uraian.split('\n').reduce((a, l) => a + Math.ceil((l.length + 2) / 56), 0);
      w.getRow(n).height = Math.max(28, 13.5 * brs + 4);
    } else {
      tulis(w, J + n, rumus(rumusJumlah(r), r.nilai), TEBAL, KANAN, { fmt: RP });
      w.getRow(n).height = r.uraian.includes('\n') ? 29 : 17;
    }
  }
  for (let c = 1; c <= nKol; c++) { const s = w.getCell(T, c); s.border = KOTAK; s.fill = isi('8EA9DB'); }
  tulis(w, P + T, 'Jumlah', TEBAL, KANAN); w.getRow(T).height = 20;
  tulis(w, J + T, rumus(rka.akar.map((r) => J + r.brs).join('+'), rka.totalHitung), TEBAL, KANAN, { fmt: RP });
  const atas = [];
  if (selPagu) atas.push([`Pagu (Alokasi ${rka.tahun})`, rumus(`'${DEPAN}'!${selPagu}`, rka.pagu), huruf({ bold: true, warna: '008000' })]);
  atas.push(['Total rincian', rumus(J + T, rka.totalHitung), TEBAL]);
  if (selPagu) atas.push(['Selisih (Total - Pagu)', rumus(`${J}6-${J}5`, rka.totalHitung - rka.pagu), TEBAL]);
  atas.forEach(([l, v, f], i) => { tulis(w, HG + (5 + i), l, TEBAL, POLOS); tulis(w, J + (5 + i), v, f, KANAN, { kotak: 1, fmt: RP }); });
  const OK = 'OK - semua rincian masuk ke total';
  tulis(w, 'A5', 'Cek jumlah berjenjang', TEBAL, POLOS);
  tulis(w, 'B5', rumus(`IF(ABS(SUMIF(${HG}${awal}:${HG}${T},"<>",${J}${awal}:${J}${T})-${J}${T})<1,"${OK}","PERIKSA - ada baris rincian yang belum masuk ke subtotal")`, OK), TEBAL, POLOS);
  w.addConditionalFormatting({ ref: 'B5', rules: [
    { type: 'expression', priority: 1, formulae: ['LEFT($B$5,2)="OK"'], style: { font: { color: { argb: 'FF008000' } } } },
    { type: 'expression', priority: 2, formulae: ['LEFT($B$5,2)<>"OK"'], style: { font: { color: { argb: 'FFC00000' } } } }] });

  let s = T + 2;
  if (rka.ttd.length) {
    const i = rka.ttd.findIndex((x) => /^NIP/.test(x));
    const kol1 = [rka.ttd[0], rka.ttd.slice(1, i - 1).join(' '), '', '', '', rka.ttd[i - 1], rka.ttd[i]];
    kol1.forEach((t, k) => { w.mergeCells(`${K}${s + k}:${J}${s + k}`); tulis(w, K + (s + k), t, BIASA, TENGAH); });
    w.getRow(s + 1).height = 28; s += 9;
  }
  for (const [a, v] of rka.catatan) {
    w.mergeCells(`B${s}:${J}${s}`); tulis(w, 'A' + s, a, BIASA, KIRI, { kotak: 1 }); tulis(w, 'B' + s, v, BIASA, KIRI, { kotak: 1 }); s++;
  }
  if (rka.tim.length) {
    s++; w.mergeCells(`A${s}:${J}${s}`); tulis(w, 'A' + s, 'Tim Anggaran Pemerintahan Daerah', TEBAL, TENGAH, { kotak: 1 });
    [['No', 'Nama', 'NIP', 'Jabatan', 'Tanda Tangan'], ...rka.tim].forEach((r, k) => {
      s++; w.mergeCells(`${kol(V1)}${s}:${K}${s}`); w.mergeCells(`${S}${s}:${HG}${s}`); w.mergeCells(`${P}${s}:${J}${s}`);
      ['A', 'B', kol(V1), S, P].forEach((c, i) => tulis(w, c + s, r[i], k ? BIASA : TEBAL, TENGAH, { kotak: 1 }));
      if (k) w.getRow(s).height = 28;
    });
  }
  w.pageSetup.printTitlesRow = `${H}:${H}`; w.pageSetup.printArea = `A1:${J}${s}`;

  // ---- Banding PDF
  q.columns = [{ width: 21 }, { width: 95 }, { width: 18 }, { width: 18 }, { width: 18 }];
  tulis(q, 'A1', 'Perbandingan nilai PDF dengan nilai Excel', JUDUL, POLOS);
  tulis(q, 'A2', 'Nilai PDF = angka tercetak SIPD (tetap). Nilai Excel mengikuti sheet Rincian Belanja, jadi kolom Selisih menunjukkan dampak setiap perubahan Anda.', KECIL, POLOS);
  ['Kode Rekening', 'Uraian', 'Nilai PDF (Rp)', 'Nilai Excel (Rp)', 'Selisih (Rp)'].forEach((x, i) => tulis(q, 'ABCDE'[i] + 4, x, PUTIH, TENGAH, { kotak: 1, fill: KEPALA }));
  rka.rincian.forEach((r, i) => {
    const n = 5 + i, item = r.jenis === 'item', f = item ? BIASA : TEBAL;
    tulis(q, 'A' + n, r.kode, f, KIRI, { kotak: 1, fmt: '@' });
    tulis(q, 'B' + n, r.uraian.split('\n')[0], f, { vertical: 'middle', indent: item ? 2 : 0 }, { kotak: 1 });
    tulis(q, 'C' + n, r.pdf, INPUT, KANAN, { kotak: 1, fmt: '#,##0' });
    tulis(q, 'D' + n, rumus(`'${RINCI}'!${J}${r.brs}`, r.nilai), huruf({ warna: '008000' }), KANAN, { kotak: 1, fmt: '#,##0' });
    tulis(q, 'E' + n, rumus(`ROUND(D${n}-C${n},2)`, Math.round((r.nilai - r.pdf) * 100) / 100), f, KANAN, { kotak: 1, fmt: RP });
  });
  q.addConditionalFormatting({ ref: `E5:E${4 + rka.rincian.length}`, rules: [{ type: 'cellIs', operator: 'notEqual', priority: 1, formulae: ['0'], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFF8CBAD' } } } }] });
  q.pageSetup.printTitlesRow = '4:4';
  wb.views = [{ activeTab: 1, firstSheet: 0, visibility: 'visible' }];
  return wb;
}
