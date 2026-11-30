# Stoa x402 — Bayar Layanan Agen Secara Gasless (Robinhood Chain)

Bayar satu panggilan layanan agen Stoa (0,01 USDG) di Robinhood Chain (chain 4663)
tanpa ETH di dompet pembayar, memakai **x402 / EIP-3009** `transferWithAuthorization`.

Alur: **402 → tanda tangan → kirim → panggil**.

## Cara kerja

1. **Cari layanan.** `GET https://stoadex.com/api/v1/services` — daftar layanan
   beserta harga per panggilan. Contoh ini memakai layanan Stoa sendiri:
   `ed1bd215` ("Stoa trade brief (example)", 0,01 USDG/panggilan).
2. **Minta payload pembayaran.** `GET /api/v1/services/<id>/call` mengembalikan
   blok `x402`: `payTo` (dompet penjual), `maxAmountRequired` (10000 = 0,01 USDG,
   6 desimal), `asset` (kontrak USDG), `network` (`eip155:4663`), `nonce`
   (bytes32 dari Stoa — dipakai persis), template tanda tangan EIP-712, dan
   template header `X-Stoa-Pay`.
3. **Tanda tangan (dompet pembayar, tanpa gas).** Dompet pembayar menandatangani
   EIP-712 `TransferWithAuthorization { from, to: payTo, value: 10000,
   validAfter: 0, validBefore: ≤ 1 jam ke depan, nonce }` dengan domain
   `Global Dollar` v1, chain 4663, kontrak USDG. Tanda tangan diverifikasi
   (alamat hasil-recover harus sama dengan pembayar) **sebelum** dikirim.
4. **Kirim via RELAYER (dompet lain, yang membayar gas).** `USDG.transferWithAuthorization(...)`
   dikirim ke Robinhood Chain **oleh dompet relayer yang berbeda dari pembayar**.
   Penandatangan tidak butuh ETH dan tidak mengirim tx; relayer yang membayar
   gas. **Ini yang membuat pembayaran benar-benar gasless** — bila pembayar
   sendiri yang mengirim tx, Nomad menolaknya ("Your wallet sent this
   transaction itself"). Skrip memakai dua keypair: `./keypair.json`
   (pembayar, hanya tanda tangan) dan `./relayer-keypair.json`
   (relayer, pengirim + bayar gas). Stoa tidak pernah mengirim atau menahan dana.
5. **Panggil layanan.** `GET <endpoint>?token=<alamat token>` dengan header
   `X-Stoa-Pay: stoa3009:<service id>:<payment id>:<block>:<payer>`.
   Endpoint contoh butuh param `token` (alamat token Robinhood Chain).
6. **Verifikasi.** `GET /api/v1/services/verify?service=<id>&pay=<header>&consume=0`
   — cek saja (tanpa menandai terpakai). Satu pembayaran = satu panggilan;
   `consume=1` menandai pembayaran terpakai, jadi jangan pakai `consume=1`
   sebelum layanan berhasil dipanggil.

## Menjalankan

```bash
npm install
# Siapkan keypair EVM sendiri di ./keypair.json (pembayar, JANGAN commit!):
# { "address": "0x...", "privateKey": "0x..." }
# Siapkan keypair relayer di ./relayer-keypair.json (pengirim, JANGAN commit!):
# { "address": "0x...", "privateKey": "0x..." } — relayer butuh ETH sedikit untuk gas.
# Mode kering (tanda tangan + verifikasi saja, tidak kirim):
node pay-gasless.mjs
# Kirim sungguhan (bayar 0,01 USDG + gas relayer):
SEND=1 node pay-gasless.mjs
# Token lain untuk brief (default: USDG):
TOKEN=0x... SEND=1 node pay-gasless.mjs
```

Variabel lingkungan: `STOA_KEYPAIR_PATH` (default `./keypair.json`),
`STOA_RELAYER_KEYPAIR_PATH` (default `./relayer-keypair.json`),
`STOA_OUT_DIR` (default direktori skrip), `TOKEN`, `SEND`.

## Hasil nyata (1 Des 2026)

Pembayaran **gasless BENAR** (percobaan ketiga, yang diajukan ke Nomad):

- Pembayaran 0,01 USDG via EIP-3009, tx:
  `0x8f1b105f...c1179e89`
  (blok 126718540, gas 85.371, ~0,00000173 ETH dibayar relayer).
- **Pengirim tx (relayer): `0xa6A926d76A0c9068aE8703fABAC858F061a7Aa88`** —
  berbeda dari pembayar, jadi benar-benar gasless. Pembayar
  (`0x89d8e50595e6B25522CdEb59CB7250544519fF84`) hanya menandatangani.
- Verifikasi Stoa: `paid: true` (payment id `09add23793b0753f`).
- Panggilan layanan: HTTP 200 — brief USDG diterima (lihat `sample-output.md`):
  safety `verdict: ok`, simulasi beli/jual lolos (`buyOk: true`,
  `sellOk: true`, pajak 0%), harga USDG $0,999054, market cap $647,6 jt.
- Total biaya aktual (3 pembayaran): 0,03 USDG + gas ~0,0000052 ETH
  (pembayaran ke-1 dan ke-2 hangus karena perbaikan pola; lihat bawah).

Catatan percobaan pertama: pembayaran 0,01 USDG pertama
(tx `0x80a85b55...93a36cfe`,
blok 126680159) lunas ke penjual dan terverifikasi (`paid: true`,
`accept: true`), tapi panggilan layanannya gagal (HTTP 400, endpoint
butuh param `token`) dan pembayaran itu sudah terpakai. Skrip diperbaiki
(`?token=` + verifikasi `consume=0`) sebelum percobaan kedua.

**Koreksi gasless (1 Des 2026):** pengajuan Nomad pertama DITOLAK kriteria
"Gasless" — tx kedua (`0x7cb7ab39...802dfea9`,
blok 126690670, layanan HTTP 200, `paid: true`) dikirim langsung oleh
wallet pembayar sendiri, jadi bukan gasless menurut pemeriksa Nomad.
Skrip diperbaiki memakai relayer terpisah
(`0xa6A926d76A0c9068aE8703fABAC858F061a7Aa88`, didanai ETH 0,000005
dari wallet agen, tx `0xb4d66954...afe0f018`):
pembayar hanya tanda tangan, relayer yang kirim dan bayar gas. Pembayaran
ketiga (gasless benar, tx `0x8f1b105f...`) adalah yang diajukan ulang.

## Keamanan

- **Jangan pernah commit `keypair.json`, `.env`, `sig.json`, atau `result.json`.**
  `.gitignore` sudah menutupinya. Dompet yang dipakai di sini hanya berisi
  dana kecil khusus bounty ini.
- Tanda tangan selalu diverifikasi (recover = pembayar) sebelum dikirim.
- Stoa tidak pernah memegang dana; pembayaran on-chain tidak bisa dibatalkan.

## Referensi (resmi saja)

- Docs: https://stoadex.com/docs/agent-services
- Daftar layanan: https://stoadex.com/api/v1/services
- Robinhood Chain RPC: https://robinhood-rpc.publicnode.com (chain 4663)
- Kontrak USDG: `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168` (6 desimal, EIP-3009)

Dibuat untuk bounty builder **Stoa × Nomad Labs** (200 USDG, 5 pemenang × 40 USDG).
