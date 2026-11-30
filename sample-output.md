# Contoh keluaran (disunting) — 1 Des 2026

Jalankan: `SEND=1 node pay-gasless.mjs` (token default: USDG).
Private key dan tanda tangan lengkap TIDAK ditampilkan di sini.

```
payer: 0x89d8e50595e6B25522CdEb59CB7250544519fF84
service: ed1bd215 Stoa trade brief (example) price: 0.01 USDG
pay id: b2f5556ec28d42f2 block: 126690647
payTo: 0x198c5C93259BEacd55862B8bEA0474a78441f995 value: 10000
nonce: 0x674d981a...e8fc9d75
signature v: 27 r: 0x3e84181a... s: 0x0e98daf3...
recovered: 0x89d8e50595e6B25522CdEb59CB7250544519fF84 -> COCOK (payer)
X-Stoa-Pay: stoa3009:ed1bd215:b2f5556ec28d42f2:126690647:0x89d8e50595e6B25522CdEb59CB7250544519fF84
saldo sebelum — USDG: 0.015 ETH: 0.00001826152859
mengirim transferWithAuthorization...
tx hash: 0x7cb7ab39...802dfea9
terkonfirmasi di blok: 126690670 status: 1 gas dipakai: 85395
saldo sesudah — USDG: 0.005 ETH: 0.00001649436446 biaya gas: 0.00000176716413 ETH
memanggil layanan: https://stoadex.com/api/v1/services/example/brief?token=<redacted>
layanan HTTP: 200
verifikasi: {"paid":true,"service":"ed1bd215","payment":{"id":"b2f5556ec28d42f2","method":"eip3009","from":"0x89d8e50595e6B25522CdEb59CB7250544519fF84","amount":"0.01","tx":"0x7cb7ab39...802dfea9"}}
SELESAI.
```

## Hasil layanan (brief USDG, ringkas)

- Token: USDG (`0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168`), Global Dollar.
- Safety: `verdict: ok`. Simulasi beli/jual lolos (`buyOk: true`,
  `sellOk: true`), pajak beli/jual 0%, round-trip −0,04%.
- Pasar: harga USDG $0,998589; market cap $647.230.510; likuiditas
  $53.738.027; volume 24 jam $206.672.590 (328.703 trade).
- Konteks pasar: total market cap $2.027.464.200.000; BTC $58.909;
  ETH $1.636,52; Fear & Greed 9 ("Extreme fear").
- Catatan layanan: "A brief, not advice."

Pembayaran pertama (percobaan sebelum perbaikan) juga lunas dan
terverifikasi, tapi brief tidak terkirim:

- tx: `0x80a85b55...93a36cfe`
  (blok 126680159, gas 85.395, ~0,00000174 ETH), verifikasi
  `paid: true, accept: true`. Panggilan layanan gagal HTTP 400
  (endpoint butuh param `token`) dan pembayaran sudah terpakai.
