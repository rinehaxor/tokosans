# Astro Starter Kit: Minimal

## Top Up Digiflazz

1. Jalankan [migrasi top up](supabase/migrations/digiflazz-topup.sql) di Supabase SQL Editor. Migrasi ini bisa dijalankan ulang untuk menambahkan kolom yang baru.
2. Isi `DIGIFLAZZ_USERNAME` dan `DIGIFLAZZ_API_KEY` di konfigurasi server. Daftarkan IP keluar server di pengaturan koneksi Digiflazz Buyer. Untuk uji coba, pakai Development Key dan `DIGIFLAZZ_TESTING=true`. Pakai Production Key dan `DIGIFLAZZ_TESTING=false` saat siap produksi. [Persiapan Buyer](https://developer.digiflazz.com/api/buyer/persiapan/) · [Skenario uji](https://developer.digiflazz.com/api/buyer/test-case/).
3. Isi `DIGIFLAZZ_WEBHOOK_SECRET` di server dan masukkan nilai yang sama di panel Digiflazz. Daftarkan callback `https://domain-toko/api/payments/digiflazz/webhook` untuk event transaksi. Konfigurasi lama dengan `?token=...` tetap dapat digunakan selama secret belum diatur. [Dokumentasi webhook](https://developer.digiflazz.com/api/buyer/webhook/).
4. Dari `/dashboard/digiflazz`, buka daftar produk prabayar dan pilih **Katalog** untuk mengisi SKU. Atur harga jual dan label ID atau nomor tujuan di paket, lalu aktifkan produk dan paketnya. Harga publik mengikuti harga jual yang tersimpan di katalog.

Pembeli membayar dengan QRIS Tokopay. Setelah lunas, server meneruskan top up ke Digiflazz. Pembeli bisa mengecek status pembayaran dan top up di halaman pesanan. Admin bisa melihat nomor serial yang tersedia di detail pesanan.

Checkout mendeteksi Mobile Legends dan Free Fire dari nama produk, paket, atau SKU yang dikenali. Mobile Legends meminta User ID dan Zone ID, lalu menggabungkannya saat membuat pesanan. Free Fire meminta Player ID. Admin bisa memilih **Format tujuan** per paket setelah menjalankan migrasi Digiflazz. Produk lain memakai format umum dengan label tujuan yang dapat disesuaikan.

```sh
npm create astro@latest -- --template minimal
```

> 🧑‍🚀 **Seasoned astronaut?** Delete this file. Have fun!

## 🚀 Project Structure

Inside of your Astro project, you'll see the following folders and files:

```text
/
├── public/
├── src/
│   └── pages/
│       └── index.astro
└── package.json
```

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put any Astro/React/Vue/Svelte/Preact components.

Any static assets, like images, can be placed in the `public/` directory.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

## 👀 Want to learn more?

Feel free to check [our documentation](https://docs.astro.build) or jump into our [Discord server](https://astro.build/chat).
