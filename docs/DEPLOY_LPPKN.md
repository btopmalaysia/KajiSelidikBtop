# Panduan Deploy Percuma Portal Kaji Selidik LPPKN

Gabungan ini percuma tanpa kad kredit dan tidak auto-pause apabila lama tidak digunakan:
- Frontend: **GitHub Pages** atau **Cloudflare Pages**
- Backend dan pangkalan data: **Google Sheets + Google Apps Script** (`backend/apps-script.js`)

## Status Semasa: Mod KIV / Tempatan

Selagi `LPPKN_WEB_APP_URL` dalam `assets/js/lppkn.js` masih kosong (`""`), sistem berjalan sepenuhnya dalam mod tempatan (`localStorage`):
- `index.html` berfungsi untuk ujian dan demo tanpa sambungan pelayan.
- `admin.html` dibuka menggunakan kod laluan lalai `LPPKN2026`.
- Semua data program, kaji selidik, dan rekod jawapan disimpan dalam pelayar tersebut sahaja.

Anda boleh meneruskan bina soalan di Mod Pembina atau biarkan KIV dahulu sebelum menyambung ke Google Sheets.

## Langkah 1: Sediakan Google Sheets dan Apps Script

1. Cipta satu fail **Google Sheets** baharu (contoh: `LPPKN Kaji Selidik Data`).
2. Buka menu **Extensions > Apps Script**.
3. Padam kod lalai `Code.gs`, kemudian tampal keseluruhan kandungan fail `backend/apps-script.js`.
4. Klik ikon **Save** (`Ctrl+S`).
5. Klik **Deploy > New deployment**.
6. Pada ikon gear sebelah *Select type*, pilih **Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
7. Klik **Deploy**, berikan kebenaran akses Google apabila diminta, dan salin URL yang berakhir dengan `/exec`.

Nota: Dua tab (`Config` dan `Responses`) akan dicipta secara automatik apabila sistem mula membaca atau menulis data.

## Langkah 2: Sambungkan URL ke `assets/js/lppkn.js`

1. Buka fail `assets/js/lppkn.js`.
2. Pada bahagian atas fail, tampal URL `/exec` tadi ke pemboleh ubah `LPPKN_WEB_APP_URL`:

```js
const LPPKN_WEB_APP_URL = "https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec";
```

3. Simpan fail `assets/js/lppkn.js` dan push ke repositori.
4. Setelah URL diisi, `index.html` akan memuatkan program yang diterbitkan sahaja (`status !== "draft"`), dan `admin.html` akan mengesahkan kod laluan terus di pelayan Google.

## Langkah 3: Deploy Percuma (GitHub Pages atau Cloudflare Pages)

### Pilihan A: GitHub Pages
1. Push keseluruhan repositori ini ke GitHub (`main` branch).
2. Buka **Settings > Pages**.
3. Di bawah *Build and deployment*, pilih **Deploy from a branch** (`main` / `/ (root)`), kemudian klik **Save**.

### Pilihan B: Cloudflare Pages (Drag & Drop)
1. Daftar akaun percuma di Cloudflare Pages.
2. Pilih **Workers & Pages > Create > Pages > Upload assets** (atau sambung terus ke repositori GitHub).
3. Muat naik folder projek ini (`index.html`, `admin.html`, dan folder `assets/`), kemudian klik **Deploy site**.

### Dua Pautan yang Terhasil
- Pautan responden (untuk QR/WhatsApp): `https://<nama-laman-anda>/` (membuka `index.html`)
- Pautan pentadbir sahaja: `https://<nama-laman-anda>/admin.html`

Jangan kongsikan pautan `admin.html` kepada responden awam.

## Langkah 4: Kemas Kini Kod Laluan Pentadbir

1. Buka `https://<nama-laman-anda>/admin.html`.
2. Log masuk dengan kod lalai `LPPKN2026`.
3. Jika Google Sheets masih kosong, tekan **Simpan** pada salah satu program atau kaji selidik supaya templat awal disimpan ke tab `Config`.
4. Klik **Tukar Kod Laluan** pada bar atas dan tetapkan kod laluan baharu yang lebih kukuh (sekurang-kurangnya 4 aksara). Kod ini disimpan dalam `ScriptProperties` Google Apps Script.

## Nota Penyelenggaraan

- Jika anda menyunting `backend/apps-script.js` kemudian, gunakan **Deploy > Manage deployments > ikon pensel > Version: New version > Deploy**. Jika tidak, URL `/exec` akan terus menjalankan versi lama.
- Anda boleh menekan butang **Muat Semula** di `admin.html` untuk mengambil rekod jawapan dan perubahan terkini dari Google Sheets.
- Rekod jawapan dalam tab `Responses` dilindungi daripada formula Excel/Sheets (`=`, `+`, `-`, `@`) dan mengekalkan angka sifar di hadapan nombor telefon.
