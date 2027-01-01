// Login Google di alat Pendukung, hanya untuk pencatatan. Terpisah dari akun BK Mantap.
// Setiap pembukaan alat dicatat. Akun diingat sampai peramban ditutup (cookie sesi).
(function () {
  var SERVER = 'https://script.google.com/macros/s/AKfycbxNYi4QU_hW-1sqJ9BHIyZBIpM86zOVX7fRpj_fum2ORTrWacU3_eBl5OMPgO8HxEtY/exec';
  var CLIENT_ID = '591381393465-j76vreg0hd9gupap0hbg9h3249ou47sc.apps.googleusercontent.com';
  var alat = document.currentScript.getAttribute('data-alat');
  var isi = document.querySelector('[data-isi]') || document.querySelector('.isi');
  var KUE = 'tiket_pendukung', gagal = 0, siapGoogle = false;

  function buat(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks) e.textContent = teks;
    return e;
  }
  function tiket() { var m = document.cookie.match(/(?:^|; )tiket_pendukung=([^;]+)/); return m ? m[1] : ''; }
  function simpan(t) {
    document.cookie = KUE + '=' + t + '; path=/pendukung/; SameSite=Strict' + (location.protocol === 'https:' ? '; Secure' : '') + (t ? '' : '; max-age=0');
  }
  function perangkat() {
    var u = navigator.userAgent;
    var os = /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Lainnya';
    var p = /Edg/.test(u) ? 'Edge' : /OPR/.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Lainnya';
    return (/Android|iPhone|iPad|Mobile/i.test(u) ? 'HP' : 'Komputer') + ' - ' + os + ' - ' + p;
  }

  // Tampilannya ada di /gaya.css.
  var gerbang = buat('section', 'gerbang-layar'), lebar = buat('div', 'isi sempit'), kotak = buat('div', 'card gerbang'), pesan = buat('p'), google = buat('div', 'google'), ulang = buat('button', 'btn', 'Coba lagi');
  gerbang.setAttribute('aria-label', 'Masuk dengan Google');
  pesan.setAttribute('aria-live', 'polite');
  ulang.type = 'button';
  var atas = buat('div', 'atas'), kembali = buat('a');
  kembali.href = '/pendukung/';
  kembali.innerHTML = '<svg class="ik" aria-hidden="true"><use href="/ikon.svg#back"/></svg>Pendukung';
  atas.append(kembali);
  var judul = buat('div', 'judul'), nama = buat('h2', '', document.title.replace(' - BK Mantap', ''));
  nama.style.cssText = 'font-size:32px;line-height:40px';
  judul.append(nama, buat('p', 'redup', 'Masuk dengan akun Google untuk membuka alat ini.'));
  kotak.append(pesan, google, ulang,
    buat('p', 'kecil', 'Hanya untuk mencatat siapa yang memakai alat ini: nama, email, waktu, dan jenis perangkat. Tidak perlu akun BK Mantap. Catatan dihapus setelah 1 tahun.'));
  lebar.append(atas, judul, kotak);
  gerbang.append(lebar);
  document.body.append(gerbang);

  var pemakai = buat('div', 'pemakai'), siapa = buat('span'), ganti = buat('button', 'tautan', 'Ganti akun');
  ganti.type = 'button';
  pemakai.hidden = true;
  pemakai.append(siapa, ganti);
  // Halaman peta menaruh keterangan akun di panel rekap, halaman lain di bawah isinya.
  (document.getElementById('tempat-akun') || isi).append(pemakai);

  function tampil(teks, galat, tombol) {
    gerbang.hidden = false;
    isi.inert = true;
    pesan.textContent = teks;
    pesan.className = galat ? 'galat' : '';
    google.hidden = tombol !== 'google';
    ulang.hidden = tombol !== 'ulang';
  }
  function buka() { gerbang.hidden = true; isi.inert = false; }

  function mintaLogin(teks, galat) {
    pemakai.hidden = true;
    if (siapGoogle) return tampil(teks || 'Pilih akun Google Anda untuk membuka alat ini.', galat, 'google');
    tampil('Menyiapkan tombol Google...');
    var s = buat('script');
    s.src = 'https://accounts.google.com/gsi/client?hl=id';
    s.onload = function () {
      window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: function (r) { kirim({ token: r.credential }); } });
      window.google.accounts.id.renderButton(google, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', locale: 'id', width: 280 });
      siapGoogle = true;
      mintaLogin(teks, galat);
    };
    s.onerror = function () {
      s.remove();
      tampil('Tombol Google tidak bisa dimuat. Periksa internet Anda, atau buka halaman ini di Chrome.', true, 'ulang');
      ulang.onclick = function () { mintaLogin(teks, galat); };
    };
    document.head.append(s);
  }

  function kirim(bukti) {
    var pakaiTiket = !!bukti.tiket;
    // Akun yang masih diingat langsung bisa bekerja; pencatatannya berjalan di belakang.
    if (pakaiTiket) buka(); else tampil('Mencatat akses...');
    var batal = new AbortController(), batas = setTimeout(function () { batal.abort(); }, 25000);
    var data = Object.assign({ aksi: 'pendukung', alat: alat, perangkat: perangkat() }, bukti);
    fetch(SERVER, { method: 'POST', credentials: 'omit', body: JSON.stringify(data), signal: batal.signal })
      .then(function (r) { return r.json(); })
      .then(function (h) {
        clearTimeout(batas);
        if (h.ok) {
          gagal = 0;
          simpan(h.tiket);
          siapa.textContent = 'Tercatat sebagai ' + h.nama + ' (' + h.email + ')';
          pemakai.hidden = false;
          return buka();
        }
        if (!h.login) throw new Error(h.pesan);
        simpan('');
        mintaLogin(pakaiTiket ? 'Sesi Anda sudah habis. Silakan pilih akun Google lagi.' : 'Akun belum bisa diperiksa. Silakan coba lagi.', !pakaiTiket);
      })
      .catch(function () {
        clearTimeout(batas);
        gagal++;
        // Gangguan pencatatan tidak boleh menghentikan pekerjaan: percobaan kedua tetap membuka alat.
        if (gagal > 1) return buka();
        tampil('Akses belum tercatat karena gangguan jaringan.', true, 'ulang');
        ulang.onclick = function () { kirim(bukti); };
      });
  }

  ganti.onclick = function () {
    simpan('');
    if (siapGoogle) window.google.accounts.id.disableAutoSelect();
    mintaLogin();
  };
  function mulai() { gagal = 0; var t = tiket(); if (t) kirim({ tiket: t }); else mintaLogin(); }
  // Kembali lewat tombol Back memakai halaman tersimpan, tetap dihitung sebagai satu pembukaan.
  window.addEventListener('pageshow', function (e) { if (e.persisted) mulai(); });
  mulai();
})();
