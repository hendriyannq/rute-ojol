# RuteOjol — Aplikasi Navigasi Multi-Titik, Kasir & Dompet Ojol

Aplikasi Android (tema cerah, nyaman di bawah sinar matahari) untuk membantu driver ojol / kurir jastip:
- **Input Banyak Tujuan + Rumah Pelanggan + Lokasi Pulang** (cari alamat, pilih langsung di peta, atau tempel link/koordinat Google Maps dari WhatsApp).
- **Urutan Rute Terdekat Otomatis** dari posisi GPS saat ini menuju semua titik belanja, lanjut ke **Rumah Pelanggan**, lalu diakhiri ke **Lokasi Pulang** beserta total kilometer & estimasi waktu.
- **Navigasi Penuh di Dalam App** menggunakan MapLibre GL + OSRM (peta 3D mengikuti arah laju, instruksi belokan Bahasa Indonesia, suara TTS opsional, dan auto-reroute).
- **Pesanan & Catatan per Lokasi**: isi daftar barang, catatan khusus, dan input cepat total harga saat selesai belanja di masing-masing titik.
- **Kasir Totalan & Kalkulator Kembalian**: saat tiba di Rumah Pelanggan, tampil rincian belanja per lokasi + ongkir + biaya lainnya + opsi **Uang Pas / Kembalian** (`Uang Pelanggan - Total Keseluruhan`).
- **Dompet & Bensin**: ongkir otomatis masuk saldo, bisa dikurangi kapan saja untuk beli bensin atau pengeluaran lain.

---

## Cara Build File `.apk` 100% Gratis (via GitHub Actions)

Tidak perlu install Android Studio di laptop. Cukup upload folder ini ke GitHub (akun gratis):

1. Buat repository baru di [GitHub](https://github.com/new) (boleh **Private** atau **Public**).
2. Di folder `c:\Users\HYPE\Downloads\maps ojek`, jalankan perintah berikut di terminal:
   ```bash
   git init
   git add .
   git commit -m "Initial RuteOjol Android app"
   git branch -M main
   git remote add origin https://github.com/USERNAME_KAMU/rute-ojol.git
   git push -u origin main
   ```
3. Buka tab **Actions** di repository GitHub kamu -> workflow **Build Android APK** akan berjalan otomatis (~2–3 menit).
4. Setelah statusnya hijau (centang), klik workflow tersebut -> scroll ke bagian **Artifacts** -> klik **RuteOjol-APK** untuk mengunduh file `app-debug.apk`.
5. Kirim file `.apk` ke HP Android kamu dan install.

## Menjalankan Preview di Laptop

```bash
npm install
npm run dev
```
Lalu buka URL yang muncul di browser (bisa pakai mode tampilan HP di Chrome DevTools).
