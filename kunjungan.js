// Penghitung kunjungan anonim: satu hitungan per perangkat, per halaman, per hari.
// Tidak mengirim nama, alamat, atau penanda perangkat. Hasilnya: BK Mantap > Pengaturan > Log Akses.
(function () {
  try {
    var h = document.currentScript.getAttribute('data-halaman');
    if (location.hostname !== 'bkmantap.github.io' || navigator.webdriver) return;
    var d = new Date(), hari = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(), kunci = 'kunjungan_' + h;
    if (localStorage.getItem(kunci) === hari) return;
    localStorage.setItem(kunci, hari);
    var hp = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    fetch('https://script.google.com/macros/s/AKfycbxNYi4QU_hW-1sqJ9BHIyZBIpM86zOVX7fRpj_fum2ORTrWacU3_eBl5OMPgO8HxEtY/exec?aksi=kunjungan&h=' + h + '&p=' + (hp ? 'hp' : 'pc'),
      { mode: 'no-cors', credentials: 'omit', keepalive: true }).catch(function () {});
  } catch (e) { /* halaman tetap berjalan walau hitungan gagal */ }
})();
