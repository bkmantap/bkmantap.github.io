import * as pdfjs from './vendor/pdf.min.mjs';
import { bacaRka } from './baca.mjs?v=6';
import { buatWorkbook, namaFile } from './excel.mjs?v=6';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
const $ = (id) => document.getElementById(id);
const rp = (n) => (n < 0 ? '-' : '') + 'Rp ' + Math.abs(n).toLocaleString('id-ID', { minimumFractionDigits: Math.abs(n - Math.round(n)) < 0.005 ? 0 : 2, maximumFractionDigits: 2 });
const el = (tag, kelas, teks) => { const e = document.createElement(tag); if (kelas) e.className = kelas; if (teks !== undefined) e.textContent = teks; return e; };
const siap = [];

function unduh({ blob, nama }) {
  const a = el('a'); a.href = URL.createObjectURL(blob); a.download = nama;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

function namaUnik(nama) {
  let n = nama, i = 2;
  while (siap.some((s) => s.nama === n)) n = nama.replace(/\.xlsx$/, ` (${i++}).xlsx`);
  return n;
}

function tampilkan(kartu, rka, hasil) {
  kartu.replaceChildren();
  kartu.append(el('h2', '', rka.sub || hasil.asal), el('p', 'asal', `SIPD versi ${rka.versi} - ${rka.perubahan ? 'P-APBD (sebelum dan sesudah)' : 'APBD'}` + ' - ' + hasil.asal));
  const cocok = !rka.beda.length && !rka.bedaTotal;
  kartu.append(el('p', 'status ' + (cocok ? 'baik' : 'buruk'), cocok
    ? `Semua ${rka.rincian.length} baris sama dengan PDF.`
    : `${rka.beda.length || 1} jumlah berbeda dari PDF. Periksa kolom Selisih di sheet Banding PDF sebelum dipakai.`));
  const dl = el('dl');
  const baris = (k, v) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); dl.append(d); };
  const total = rka.totalHitung[rka.totalHitung.length - 1];
  if (rka.perubahan) {
    const u = total - rka.totalHitung[0];
    baris('Total sebelum', rp(rka.totalHitung[0])); baris('Total sesudah', rp(total));
    baris(u < 0 ? 'Berkurang' : 'Bertambah', rp(Math.abs(u)));
  } else baris('Total rincian', rp(total));
  if (rka.pagu !== null) {
    const s = total - rka.pagu;
    baris('Pagu ' + rka.tahun, rp(rka.pagu));
    baris('Total dibanding pagu', Math.abs(s) < 1 ? 'Sama' : (s > 0 ? 'Lebih ' : 'Kurang ') + rp(Math.abs(s)));
  }
  baris('Schedule diisi dari', hasil.dariNominal ? 'Nominal' : 'Persen');
  kartu.append(dl);
  const cek = [
    ...rka.dobel.map((x) => `Mungkin dobel: ${x.nama}, ${rp(x.nilai)}, pada ${x.kelompok} (halaman ${x.hal}).`),
    ...rka.satuanBeda.map((x) => `Satuan berbeda untuk barang dan harga yang sama: ${x.nama}, ${rp(x.harga)}, tertulis ${x.satuan.map((s) => `"${s}"`).join(' dan ')}.`),
  ];
  if (cek.length) {
    const box = el('div', 'cek'); box.append(el('h3', '', 'Perlu dicek di RKA'));
    const ul = el('ul'); cek.forEach((c) => ul.append(el('li', '', c))); box.append(ul); kartu.append(box);
  }
  const t = el('button', 'btn btn-utama penuh', 'Unduh Excel'); t.type = 'button'; t.addEventListener('click', () => unduh(hasil));
  kartu.append(t);
}

async function proses(file, pilihanVersi, dariNominal) {
  const kartu = el('section', 'card hasil'); kartu.append(el('h2', '', file.name), el('p', 'status', 'Membaca PDF...'));
  $('hasil').append(kartu);
  try {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new Error('File ini bukan PDF.');
    const rka = await bacaRka(new Uint8Array(await file.arrayBuffer()), pdfjs, pilihanVersi);
    const buf = await buatWorkbook(rka, window.ExcelJS, { dariNominal }).xlsx.writeBuffer();
    const hasil = { asal: file.name, dariNominal, nama: namaUnik(namaFile(rka, { dariNominal })), blob: new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) };
    siap.push(hasil);
    tampilkan(kartu, rka, hasil);
  } catch (e) {
    console.error(e);
    // Galat dari baca.mjs sudah berupa kalimat untuk pengguna; galat program tidak.
    const pesan = e && e.constructor === Error ? e.message : 'PDF ini gagal diproses. Coba cetak ulang dari SIPD.';
    kartu.replaceChildren(el('h2', '', file.name), el('p', 'status buruk', pesan));
  }
  $('semua').hidden = siap.length < 2;
}

let antre = Promise.resolve();
const terima = (files) => {
  const versi = Number(document.querySelector('input[name=versi]:checked').value);
  const dariNominal = document.querySelector('input[name=isi]:checked').value === 'nominal';
  for (const f of [...files]) antre = antre.then(() => proses(f, versi, dariNominal));
};
const zona = $('zona'), input = $('file');
input.addEventListener('change', () => { terima(input.files); input.value = ''; });
['dragenter', 'dragover'].forEach((n) => zona.addEventListener(n, () => zona.classList.add('aktif')));
['dragleave', 'drop'].forEach((n) => zona.addEventListener(n, () => zona.classList.remove('aktif')));
zona.addEventListener('drop', (e) => terima(e.dataTransfer.files));
// File yang meleset dari kotak tidak boleh membuka PDF dan menutup halaman ini.
['dragover', 'drop'].forEach((n) => window.addEventListener(n, (e) => e.preventDefault()));
$('semua').addEventListener('click', async () => { for (const s of siap) { unduh(s); await new Promise((r) => setTimeout(r, 400)); } });
document.documentElement.dataset.siap = '1';
