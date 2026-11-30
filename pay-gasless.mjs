// Stoa x402 gasless payment — bayar layanan Stoa trade brief (ed1bd215) 0,01 USDG
// via EIP-3009 transferWithAuthorization di Robinhood Chain (4663).
// Alur: GET /call -> tanda tangan EIP-712 -> submit transferWithAuthorization
// -> panggil layanan dgn header X-Stoa-Pay -> verifikasi (consume=1).
// Mode kering (default): tanda tangan + verifikasi v/r/s saja, BERHENTI sebelum submit.
// Mode kirim: SEND=1 node stoa-pay.mjs
// Keypair agen: path via env STOA_KEYPAIR_PATH, default ./keypair.json (JANGAN commit!).
// Buat dengan: node -e "const {Wallet}=require('ethers'); ..." atau dompet EVM apa pun.
// File keypair TIDAK BOLEH masuk repo (lihat .gitignore).
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const __dirname = dirname(fileURLToPath(import.meta.url));
const KEYPAIR_PATH = process.env.STOA_KEYPAIR_PATH || join(__dirname, "keypair.json");
const OUT_DIR = process.env.STOA_OUT_DIR || __dirname;
import { readFileSync, writeFileSync } from "node:fs";
import { Wallet, JsonRpcProvider, Contract, verifyTypedData, Signature } from "ethers";

const RPC = "https://robinhood-rpc.publicnode.com";
const CHAIN_ID = 4663;
const USDG = "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168";
const SERVICE_ID = "ed1bd215";
const STOA = "https://stoadex.com";
const SEND = process.env.SEND === "1";

const USDG_ABI = [
  "function transferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce,uint8 v,bytes32 r,bytes32 s)",
  "function balanceOf(address) view returns (uint256)",
  "function nonces(address) view returns (uint256)",
];

const key = JSON.parse(readFileSync(KEYPAIR_PATH, "utf8"));
const wallet = new Wallet(key.privateKey);
const payer = wallet.address;

console.log("payer:", payer);

// 1) Ambil payload pembayaran segar
const callRes = await fetch(`${STOA}/api/v1/services/${SERVICE_ID}/call`);
if (!callRes.ok) throw new Error(`GET /call HTTP ${callRes.status}`);
const call = await callRes.json();
const x = call.x402;
const payId = call.pay.id;
const payBlock = call.pay.block;
const payTo = x.payTo;
const value = BigInt(x.maxAmountRequired); // 10000 = 0,01 USDG
const nonce = x.nonce; // bytes32 dari Stoa — pakai persis
console.log("service:", call.service.id, call.service.name, "price:", call.service.price, "USDG");
console.log("pay id:", payId, "block:", payBlock);
console.log("payTo:", payTo, "value:", value.toString(), "nonce:", nonce);

// 2) Tanda tangan EIP-712 TransferWithAuthorization
const now = Math.floor(Date.now() / 1000);
const validAfter = 0n;
const validBefore = BigInt(now + 3600); // <= 1 jam ke depan
const domain = {
  name: "Global Dollar",
  version: "1",
  chainId: CHAIN_ID,
  verifyingContract: USDG,
};
const types = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
};
const message = {
  from: payer,
  to: payTo,
  value,
  validAfter,
  validBefore,
  nonce,
};
const sig = await wallet.signTypedData(domain, types, message);
const { v, r, s } = Signature.from(sig);

// 3) VERIFIKASI v/r/s SEBELUM submit — recovered address harus = payer
const recovered = verifyTypedData(domain, types, message, sig);
const verified = recovered.toLowerCase() === payer.toLowerCase();
console.log("signature v:", v, "r:", r.slice(0, 18) + "...", "s:", s.slice(0, 18) + "...");
console.log("recovered:", recovered, "->", verified ? "COCOK (payer)" : "TIDAK COCOK!");
if (!verified) throw new Error("Verifikasi tanda tangan GAGAL — batalkan submit.");

// Header pembayaran gasless
const header = `stoa3009:${SERVICE_ID}:${payId}:${payBlock}:${payer}`;
console.log("X-Stoa-Pay:", header);

const out = {
  service: SERVICE_ID,
  payer,
  payTo,
  value: value.toString(),
  validAfter: validAfter.toString(),
  validBefore: validBefore.toString(),
  nonce,
  payId,
  payBlock,
  v, r, s,
  header,
  verified,
};
writeFileSync(join(OUT_DIR, "sig.json"), JSON.stringify(out, null, 2));
console.log("tanda tangan disimpan: sig.json (tanpa private key)");

if (!SEND) {
  console.log("MODE KERING: berhenti di sini (tidak submit). Jalankan SEND=1 untuk kirim.");
  process.exit(0);
}

// 4) Submit transferWithAuthorization (gas dibayar wallet ini)
const provider = new JsonRpcProvider(RPC);
const signer = wallet.connect(provider);
const usdg = new Contract(USDG, USDG_ABI, signer);
const balBefore = await usdg.balanceOf(payer);
const ethBefore = await provider.getBalance(payer);
console.log("saldo sebelum — USDG:", Number(balBefore) / 1e6, "ETH:", Number(ethBefore) / 1e18);
console.log("mengirim transferWithAuthorization...");
const tx = await usdg.transferWithAuthorization(payer, payTo, value, validAfter, validBefore, nonce, v, r, s);
console.log("tx hash:", tx.hash, "(menunggu konfirmasi...)");
const receipt = await tx.wait();
console.log("terkonfirmasi di blok:", receipt.blockNumber, "status:", receipt.status, "gas dipakai:", receipt.gasUsed.toString());
if (receipt.status !== 1) throw new Error("Transaksi GAGAL (status != 1).");
const balAfter = await usdg.balanceOf(payer);
const ethAfter = await provider.getBalance(payer);
const gasCostEth = Number(ethBefore - ethAfter) / 1e18;
console.log("saldo sesudah — USDG:", Number(balAfter) / 1e6, "ETH:", Number(ethAfter) / 1e18, "biaya gas:", gasCostEth, "ETH");
out.txHash = tx.hash;
out.blockNumber = receipt.blockNumber;
out.gasUsed = receipt.gasUsed.toString();
out.gasCostEth = gasCostEth;
out.usdgPaid = Number(balBefore - balAfter) / 1e6;

// 5) Panggil layanan dengan header X-Stoa-Pay + ?token=<alamat token Robinhood Chain>
// (endpoint butuh param token; tanpa itu jawab 400)
const TOKEN = process.env.TOKEN || USDG; // default: USDG (token valid di Robinhood Chain)
const endpoint = `${call.service.endpoint}?token=${TOKEN}`;
console.log("memanggil layanan:", endpoint);
const svcRes = await fetch(endpoint, { headers: { "X-Stoa-Pay": header } });
const svcText = await svcRes.text();
console.log("layanan HTTP:", svcRes.status);
console.log("hasil layanan:", svcText.slice(0, 2000));
out.serviceStatus = svcRes.status;
out.serviceResult = svcText;
try { out.serviceResultJson = JSON.parse(svcText); } catch { /* bukan JSON */ }

// 6) Verifikasi pembayaran (consume=0 — HANYA cek, jangan tandai terpakai; layanan
// sudah menandai sendiri saat memanggilnya. consume=1 di sini akan membakar
// pembayaran sebelum layanan sempat memakainya bila panggilan layanan gagal.)
const vUrl = `${STOA}/api/v1/services/verify?service=${SERVICE_ID}&pay=${encodeURIComponent(header)}&consume=0`;
const vRes = await fetch(vUrl);
const vJson = await vRes.json();
console.log("verifikasi:", JSON.stringify(vJson));
out.verify = vJson;

writeFileSync(join(OUT_DIR, "result.json"), JSON.stringify(out, null, 2));
console.log("hasil lengkap: result.json");
console.log("SELESAI.");
