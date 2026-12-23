// Schedule anggaran: sheet Schedule Nominal dan Schedule Persen, per bulan dan triwulan, per kode rekening.
// Dua arah, dipilih saat membuat file (satu sel tidak bisa sekaligus isian dan rumus):
// - isi persen : persen bawaan -> persen tiap kode rekening -> nominal -> persen gabungan induk.
// - isi nominal: nominal tiap kode rekening diketik -> semua persen dihitung.
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const TW = ['Triwulan I', 'Triwulan II', 'Triwulan III', 'Triwulan IV'];
// Bawaan dibagi rata: tiap triwulan 25%.
const BAWAAN = [8, 8, 9, 8, 8, 9, 8, 8, 9, 8, 8, 9].map((x) => x / 100);
const KB = ['D', 'E', 'F', 'H', 'I', 'J', 'L', 'M', 'N', 'P', 'Q', 'R'], KT = ['G', 'K', 'O', 'S'];
const TOTAL = 'T', CEK = 'U', SEMUA = 'DEFGHIJKLMNOPQRST'.split('');
const jumlah = (a) => a.reduce((x, y) => x + y, 0);

export const NOMINAL = 'Schedule Nominal', PERSEN = 'Schedule Persen';

// `alat` berisi pembantu dan gaya dari excel.mjs, `sumber` = { baris jumlah RKA, kolom jumlah RKA, total }.
export function isiSchedule({ n, p, rka, sumber, alat, dariNominal }) {
  const { tulis, rumus, isi, barisTeks, G, RP, WARNA, digit } = alat;
  const akun = rka.rincian.filter((r) => r.jenis === 'akun'), k = rka.totalHitung.length - 1;
  const H = 7, awal = H + 1, T = awal + akun.length, KUM = T + 1, B = 5;
  akun.forEach((r, i) => { r.jadwal = awal + i; r.subAkun = r.anak.filter((a) => a.jenis === 'akun'); });
  const contoh = akun.find((r) => !r.subAkun.length).jadwal;
  const f10 = 10 ** digit, bulat = (x) => Math.round(x * f10 + 1e-6) / f10;

  // ---- Nilai untuk disimpan bersama rumus
  const bagi = (total) => { if (dariNominal) return BAWAAN.map(() => 0); let kum = 0, lalu = 0; return BAWAAN.map((x) => { kum += x; const s = bulat(total * kum), v = s - lalu; lalu = s; return v; }); };
  const nilai = (r) => (r.nilaiJadwal ||= r.subAkun.length ? r.subAkun.map(nilai).reduce((a, b) => a.map((x, i) => x + b[i])) : bagi(r.sisi[k].nilai));
  const nTotal = rka.akar.map(nilai).reduce((a, b) => a.map((x, i) => x + b[i]));
  const lebar17 = (v) => [0, 1, 2, 3].flatMap((t) => { const b = v.slice(t * 3, t * 3 + 3); return [...b, jumlah(b)]; }).concat(jumlah(v));

  const kepala = (ws, judul, ket, akhir) => {
    ws.columns = [21, 46, 19, ...SEMUA.map((c) => (ws === n ? (c === TOTAL ? 19 : 17) : c === TOTAL ? 11 : 10.5)), 16].map((width) => ({ width }));
    tulis(ws, 'A1', judul, G.JUDUL, G.POLOS);
    tulis(ws, 'A2', [rka.sub, rka.judul].filter(Boolean).join(' | '), G.BIASA, G.POLOS);
    tulis(ws, 'A3', ket, G.KECIL, G.POLOS);
    const o = { kotak: 1, fill: G.KEPALA };
    [['A', 'Kode Rekening'], ['B', 'Uraian'], ['C', rka.perubahan ? 'Anggaran sesudah (Rp)' : 'Anggaran (Rp)'], [TOTAL, 'Total'], [CEK, akhir]].forEach(([c, x]) => tulis(ws, c + H, x, G.PUTIH, G.TENGAH, o));
    KB.forEach((c, i) => tulis(ws, c + H, BULAN[i], G.PUTIH, G.TENGAH, o));
    KT.forEach((c, i) => tulis(ws, c + H, TW[i], G.PUTIH, G.TENGAH, { kotak: 1, fill: G.ABU }));
    ws.getRow(H).height = 30;
    ws.pageSetup.printTitlesRow = `${H}:${H}`;
  };
  if (dariNominal) {
    kepala(n, 'Schedule anggaran - nominal (Rp)', 'Isi nominal di sel kuning sampai kolom Sisa menjadi nol. Persennya dihitung otomatis di sheet Schedule Persen. Untuk mengisi dengan persen di satu sel, ketik misalnya =$C' + contoh + '*25%.', 'Sisa (Rp)');
    kepala(p, 'Schedule anggaran - persentase', 'Semua angka di sheet ini rumus: nominal dari sheet Schedule Nominal dibagi anggaran. Ubah nominalnya, bukan persennya.', 'Cek');
  } else {
    kepala(n, 'Schedule anggaran - nominal (Rp)', 'Semua angka di sheet ini rumus: anggaran dari sheet RKA dikali persen dari sheet Schedule Persen. Ubah persennya, bukan nominalnya.', 'Selisih (Rp)');
    kepala(p, 'Schedule anggaran - persentase', 'Ubah hanya sel kuning. "Persen bawaan" berlaku untuk semua kode rekening; untuk yang tertentu, ketik di barisnya. Untuk mengisi dengan nominal di satu sel, ketik misalnya =5000000/$C' + contoh + '.', 'Cek');
  }

  const twRumus = (c, b) => { const i = KT.indexOf(c); return `SUM(${KB[i * 3]}${b}:${KB[i * 3 + 2]}${b})`; };
  const totRumus = (b) => KT.map((c) => c + b).join('+');
  // Jumlah persen sampai bulan ke-i: triwulan yang sudah lewat ditambah bulan dalam triwulan berjalan.
  const sampai = (i, awalan, b, denganIni) => {
    const t = Math.floor(i / 3), a = KT.slice(0, t).map((c) => awalan + c + b);
    for (let j = t * 3; j < i + (denganIni ? 1 : 0); j++) a.push(awalan + KB[j] + b);
    return a.join('+');
  };
  const P = `'${PERSEN}'!`, N = `'${NOMINAL}'!`, KUNING = isi('FFFF99');
  const cekPersen = (b) => dariNominal
    ? rumus(`IF(ABS(${N}${CEK}${b})<1,"OK",IF(${N}${CEK}${b}>0,"Kurang ","Lebih ")&ROUND(ABS(${TOTAL}${b}-1)*100,2)&"%")`, b === B ? 'OK' : hasilCek[b])
    : rumus(`IF(ABS(${TOTAL}${b}-1)<0.00001,"OK",IF(${TOTAL}${b}<1,"Kurang ","Lebih ")&ROUND(ABS(${TOTAL}${b}-1)*100,2)&"%")`, 'OK');

  const hasilCek = {};
  akun.forEach((r) => { hasilCek[r.jadwal] = dariNominal && Math.abs(r.sisi[k].nilai) >= 1 ? 'Kurang 100%' : 'OK'; });

  // ---- Persen bawaan (hanya bila diisi dari persen)
  const pB = lebar17(BAWAAN);
  if (!dariNominal) {
    tulis(p, 'B' + B, 'Persen bawaan (semua kode rekening)', G.TEBAL, G.KIRI, { kotak: 1, fill: G.MUDA });
    tulis(p, 'C' + B, null, G.TEBAL, G.KIRI, { kotak: 1, fill: G.MUDA });
    SEMUA.forEach((c, i) => {
      const bln = KB.includes(c);
      tulis(p, c + B, bln ? pB[i] : rumus(c === TOTAL ? totRumus(B) : twRumus(c, B), pB[i]), bln ? G.INPUT : G.TEBAL, G.KANAN, { kotak: 1, fmt: '0.00%', fill: bln ? KUNING : G.MUDA });
    });
    tulis(p, CEK + B, cekPersen(B), G.TEBAL, G.TENGAH, { kotak: 1 });
  }

  // ---- Baris kode rekening
  for (const r of [...akun, null]) {
    const b = r ? r.jadwal : T, daun = r && !r.subAkun.length, fill = isi(r ? WARNA[Math.min(r.tingkat - 1, 5)] : '8EA9DB');
    const total = r ? r.sisi[k].nilai : rka.totalHitung[k], v = lebar17(r ? nilai(r) : nTotal), anak = r ? r.subAkun : rka.akar;
    const font = daun ? G.BIASA : G.TEBAL, o = { kotak: 1, ...(daun ? {} : { fill }) };
    for (const ws of [n, p]) {
      tulis(ws, 'A' + b, r ? r.kode : null, font, G.KIRI, { ...o, fmt: '@' });
      tulis(ws, 'B' + b, r ? r.uraian : 'Jumlah', font, G.KIRI, o);
      ws.getRow(b).height = r && barisTeks(r.uraian, 42) > 1 ? 14 * barisTeks(r.uraian, 42) + 2 : 18;
    }
    tulis(n, 'C' + b, rumus(`'RKA'!${sumber.kolom}${r ? r.brs : sumber.brsTotal}`, total), daun ? G.LINK : G.LINKTEBAL, G.KANAN, { ...o, fmt: RP });
    tulis(p, 'C' + b, rumus(`${N}C${b}`, total), daun ? G.LINK : G.LINKTEBAL, G.KANAN, { ...o, fmt: RP });
    SEMUA.forEach((c, i) => {
      const m = KB.indexOf(c), turunan = c === TOTAL ? totRumus(b) : twRumus(c, b), abu = m < 0 ? { fill: daun ? G.MUDA : fill } : {};
      // Pembulatan dihitung kumulatif supaya jumlah 12 bulan tetap sama dengan anggaran.
      const lalu = m > 0 ? '-(' + sampai(m, '', b, false) + ')' : '';
      const fn = m < 0 ? turunan : daun ? `ROUND($C${b}*(${sampai(m, P, b, true)}),${digit})${lalu}` : anak.map((a) => c + a.jadwal).join('+');
      const isian = daun && m >= 0;
      if (isian && dariNominal) tulis(n, c + b, null, G.INPUT, G.KANAN, { ...o, fill: KUNING, fmt: RP });
      else tulis(n, c + b, rumus(fn, v[i]), m < 0 ? G.TEBAL : font, G.KANAN, { ...o, ...abu, fmt: RP });
      const ketikPersen = daun && !dariNominal;
      const fp = m < 0 ? turunan : ketikPersen ? `${c}$${B}` : `IF($C${b}=0,0,${N}${c}${b}/$C${b})`;
      tulis(p, c + b, rumus(fp, ketikPersen ? pB[i] : total ? v[i] / total : 0), m < 0 ? G.TEBAL : ketikPersen ? G.INPUT : font, G.KANAN, { ...o, ...abu, ...(ketikPersen && m >= 0 ? { fill: KUNING } : {}), fmt: '0.00%' });
    });
    tulis(n, CEK + b, rumus(`ROUND(C${b}-${TOTAL}${b},2)`, bulat(total - v[16]) || 0), font, G.KANAN, { ...o, fmt: RP });
    tulis(p, CEK + b, daun ? cekPersen(b) : null, font, G.TENGAH, o);
  }

  // ---- Kumulatif
  let kum = 0;
  for (const ws of [n, p]) {
    tulis(ws, 'A' + KUM, null, G.TEBAL, G.KIRI, { kotak: 1 }); tulis(ws, 'B' + KUM, 'Kumulatif', G.TEBAL, G.KIRI, { kotak: 1 }); tulis(ws, 'C' + KUM, null, G.TEBAL, G.KIRI, { kotak: 1 });
    ws.getRow(KUM).height = 18;
  }
  const totalRka = rka.totalHitung[k];
  SEMUA.forEach((c) => {
    if (c === TOTAL) { for (const ws of [n, p]) tulis(ws, c + KUM, null, G.TEBAL, G.KANAN, { kotak: 1 }); return; }
    const m = KB.indexOf(c), t = KT.indexOf(c);
    if (m >= 0) kum += nTotal[m];
    const f = m >= 0 ? sampai(m, '', T, true) : KT.slice(0, t + 1).map((x) => x + T).join('+'), o = { kotak: 1, ...(m < 0 ? { fill: G.MUDA } : {}) };
    tulis(n, c + KUM, rumus(f, kum), G.TEBAL, G.KANAN, { ...o, fmt: RP });
    tulis(p, c + KUM, rumus(f, totalRka ? kum / totalRka : 0), G.TEBAL, G.KANAN, { ...o, fmt: '0.00%' });
  });
  for (const ws of [n, p]) tulis(ws, CEK + KUM, null, G.TEBAL, G.KANAN, { kotak: 1 });

  // ---- Status di atas tabel
  const daun = akun.filter((r) => !r.subAkun.length), kosong = dariNominal && Math.abs(totalRka) >= 1;
  const OKP = 'OK - persen semua kode rekening 100%', OKN = 'OK - total schedule sama dengan total RKA';
  const XP = dariNominal ? 'BELUM SELESAI - ada kode rekening yang belum 100%, lihat kolom Cek' : 'PERIKSA - ada kode rekening yang persennya belum 100%, lihat kolom Cek';
  const XN = dariNominal ? 'BELUM SELESAI - ada kode rekening yang sisanya belum nol, lihat kolom Sisa' : 'PERIKSA - ada kode rekening yang belum terbagi habis, lihat kolom Selisih';
  tulis(p, 'A4', rumus(`IF(COUNTIF(${CEK}${awal}:${CEK}${T - 1},"OK")=${daun.length},"${OKP}","${XP}")`, kosong ? XP : OKP), G.TEBAL, G.POLOS);
  tulis(n, 'A4', rumus(`IF(SUMPRODUCT(--(ABS(${CEK}${awal}:${CEK}${T})>=1))=0,"${OKN}","${XN}")`, kosong ? XN : OKN), G.TEBAL, G.POLOS);
  for (const ws of [n, p]) ws.addConditionalFormatting({ ref: 'A4', rules: ['=', '<>'].map((op, i) => ({ type: 'expression', priority: i + 1, formulae: [`LEFT($A$4,2)${op}"OK"`], style: { font: { color: { argb: i ? 'FFC00000' : 'FF008000' } } } })) });
  const merah = { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFF8CBAD' } } };
  p.addConditionalFormatting({ ref: `${CEK}${B}:${CEK}${T - 1}`, rules: [{ type: 'expression', priority: 3, formulae: [`AND(${CEK}${B}<>"",${CEK}${B}<>"OK",ROW()<>${H})`], style: merah }] });
  n.addConditionalFormatting({ ref: `${CEK}${awal}:${CEK}${T}`, rules: [{ type: 'expression', priority: 3, formulae: [`ABS(${CEK}${awal})>=1`], style: merah }] });
  // Letak dan nilai yang dirujuk rekap per bulan dan triwulan.
  return { T, KB, KT, BULAN, TW, TOTAL, nilai, nTotal };
}
