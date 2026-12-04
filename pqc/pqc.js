// ================= PQC 核心：Keccak/SHAKE、ML-KEM (FIPS 203)、ML-DSA (FIPS 204)、SLH-DSA-SHAKE (FIPS 205) =================
// 純 JavaScript 教學實作，已用 NIST ACVP 測試向量驗證結果正確；但瀏覽器 JS 不是常數時間環境，請勿用來保護真實資料。
const PQ = (() => {
  // ---------- 小工具 ----------
  const hex = u => Array.from(u, b => b.toString(16).padStart(2, '0')).join('');
  const unhex = s => { s = String(s).replace(/[^0-9a-fA-F]/g, ''); if (s.length % 2) throw new Error('hex 長度必須是偶數'); const u = new Uint8Array(s.length / 2); for (let i = 0; i < u.length; i++) u[i] = parseInt(s.substr(i * 2, 2), 16); return u; };
  const cat = (...a) => { let n = 0; for (const x of a) n += x.length; const o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const rand = n => { const u = new Uint8Array(n); crypto.getRandomValues(u); return u; };
  const eq = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
  const utf8 = s => new TextEncoder().encode(s);

  // ---------- Keccak-f[1600]：每個 64-bit lane 用兩個 32-bit 整數（hi, lo）表示 ----------
  const RC = [ // 24 輪的 round constant（hi, lo）
    0, 1, 0, 0x8082, 0x80000000, 0x808a, 0x80000000, 0x80008000, 0, 0x808b, 0, 0x80000001, 0x80000000, 0x80008081, 0x80000000, 0x8009,
    0, 0x8a, 0, 0x88, 0, 0x80008009, 0, 0x8000000a, 0, 0x8000808b, 0x80000000, 0x8b, 0x80000000, 0x8089, 0x80000000, 0x8003,
    0x80000000, 0x8002, 0x80000000, 0x80, 0, 0x800a, 0x80000000, 0x8000000a, 0x80000000, 0x80008081, 0x80000000, 0x8080, 0, 0x80000001, 0x80000000, 0x80008008];
  const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14]; // ρ 位移量，索引 x + 5y
  const PI = new Int32Array(25); for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) PI[x + 5 * y] = y + 5 * ((2 * x + 3 * y) % 5); // π：(x,y) → (y, 2x+3y)
  const C = new Uint32Array(10), B = new Uint32Array(50);
  let permCount = 0; const ctr = { ntt: 0, intt: 0, basemul: 0, pointwise: 0, sampleNTT: 0, cbd: 0 };
  function keccakF(s) { // s: Uint32Array(50)，lane i 的 lo 在 s[2i]、hi 在 s[2i+1]
    permCount++;
    for (let r = 0; r < 24; r++) {
      for (let x = 0; x < 5; x++) { C[2 * x] = s[2 * x] ^ s[2 * x + 10] ^ s[2 * x + 20] ^ s[2 * x + 30] ^ s[2 * x + 40]; C[2 * x + 1] = s[2 * x + 1] ^ s[2 * x + 11] ^ s[2 * x + 21] ^ s[2 * x + 31] ^ s[2 * x + 41]; }
      for (let x = 0; x < 5; x++) {
        const a = (x + 4) % 5, b = (x + 1) % 5, lo = C[2 * b], hi = C[2 * b + 1];
        const dl = C[2 * a] ^ ((lo << 1) | (hi >>> 31)), dh = C[2 * a + 1] ^ ((hi << 1) | (lo >>> 31));
        for (let y = 0; y < 25; y += 5) { s[2 * (x + y)] ^= dl; s[2 * (x + y) + 1] ^= dh; }
      }
      for (let i = 0; i < 25; i++) { // ρ + π
        const n = ROT[i], lo = s[2 * i], hi = s[2 * i + 1], j = PI[i];
        if (n === 0) { B[2 * j] = lo; B[2 * j + 1] = hi; }
        else if (n < 32) { B[2 * j] = (lo << n) | (hi >>> (32 - n)); B[2 * j + 1] = (hi << n) | (lo >>> (32 - n)); }
        else if (n === 32) { B[2 * j] = hi; B[2 * j + 1] = lo; }
        else { const m = n - 32; B[2 * j] = (hi << m) | (lo >>> (32 - m)); B[2 * j + 1] = (lo << m) | (hi >>> (32 - m)); }
      }
      for (let y = 0; y < 25; y += 5) for (let x = 0; x < 5; x++) { // χ
        const i = x + y, i1 = (x + 1) % 5 + y, i2 = (x + 2) % 5 + y;
        s[2 * i] = B[2 * i] ^ (~B[2 * i1] & B[2 * i2]); s[2 * i + 1] = B[2 * i + 1] ^ (~B[2 * i1 + 1] & B[2 * i2 + 1]);
      }
      s[0] ^= RC[2 * r + 1]; s[1] ^= RC[2 * r]; // ι
    }
  }
  class Keccak { // 海綿結構：rate 位元組、domain separation 位元組（SHA3 = 0x06、SHAKE = 0x1f）
    constructor(rate, ds) { this.rate = rate; this.ds = ds; this.s = new Uint32Array(50); this.pos = 0; this.sq = false; this.u8 = new Uint8Array(this.s.buffer); }
    update(d) {
      const u8 = this.u8, rate = this.rate;
      for (let i = 0; i < d.length; i++) { u8[this.pos++] ^= d[i]; if (this.pos === rate) { keccakF(this.s); this.pos = 0; } }
      return this;
    }
    pad() { this.u8[this.pos] ^= this.ds; this.u8[this.rate - 1] ^= 0x80; keccakF(this.s); this.pos = 0; this.sq = true; }
    read(n) {
      if (!this.sq) this.pad();
      const o = new Uint8Array(n), u8 = this.u8;
      for (let i = 0; i < n; i++) { if (this.pos === this.rate) { keccakF(this.s); this.pos = 0; } o[i] = u8[this.pos++]; }
      return o;
    }
  }
  // 注意：Uint32Array 的位元組順序跟隨平台（幾乎都是 little-endian），lane 的 lo 字放前面正好就是 Keccak 規定的 little-endian lane。
  const shake128 = (d, n) => new Keccak(168, 0x1f).update(d).read(n);
  const shake256 = (d, n) => new Keccak(136, 0x1f).update(d).read(n);
  const sha3_256 = d => new Keccak(136, 0x06).update(d).read(32);
  const sha3_512 = d => new Keccak(72, 0x06).update(d).read(64);

  // 教學用：BigInt 版 Keccak-f，記錄第一輪（或指定輪）每一步後的狀態
  function keccakTrace(state25, rounds = 24) {
    const M = (1n << 64n) - 1n, rot = (v, n) => n === 0 ? v : ((v << BigInt(n)) | (v >> BigInt(64 - n))) & M;
    const rc = i => (BigInt(RC[2 * i]) << 32n) | BigInt(RC[2 * i + 1]);
    let A = state25.slice(); const steps = [];
    for (let r = 0; r < rounds; r++) {
      const Cc = [0, 1, 2, 3, 4].map(x => A[x] ^ A[x + 5] ^ A[x + 10] ^ A[x + 15] ^ A[x + 20]);
      const D = [0, 1, 2, 3, 4].map(x => Cc[(x + 4) % 5] ^ rot(Cc[(x + 1) % 5], 1));
      A = A.map((v, i) => v ^ D[i % 5]); steps.push({ r, step: 'θ', A: A.slice() });
      const Bb = new Array(25);
      for (let i = 0; i < 25; i++) Bb[PI[i]] = rot(A[i], ROT[i]);
      A = A.map((_, i) => rot(A[i], ROT[i])); steps.push({ r, step: 'ρ', A: A.slice() });
      A = Bb; steps.push({ r, step: 'π', A: A.slice() });
      const X = A.slice();
      for (let y = 0; y < 25; y += 5) for (let x = 0; x < 5; x++) A[x + y] = X[x + y] ^ ((~X[(x + 1) % 5 + y] & M) & X[(x + 2) % 5 + y]);
      steps.push({ r, step: 'χ', A: A.slice() });
      A[0] ^= rc(r); steps.push({ r, step: 'ι', A: A.slice() });
    }
    return steps;
  }

  // ---------- 共用數學 ----------
  const mod = (a, q) => { a %= q; return a < 0 ? a + q : a; };
  const powmod = (b, e, q) => { let r = 1; b = mod(b, q); while (e > 0) { if (e & 1) r = r * b % q; b = b * b % q; e >>= 1; } return r; };
  const brv = (x, bits) => { let r = 0; for (let i = 0; i < bits; i++) r |= ((x >> i) & 1) << (bits - 1 - i); return r; };
  const modc = (a, q) => { a = mod(a, q); return a > (q - 1) / 2 ? a - q : a; }; // 置中代表元
  const mulmod = (a, b, q) => { // a,b < 2^23 時乘積 < 2^46，Number 仍精確；一般化：超過 2^53 改用 BigInt
    const p = a * b; return Number.isSafeInteger(p) ? p % q : Number((BigInt(a) * BigInt(b)) % BigInt(q));
  };

  // =================================================================================
  //  ML-KEM（FIPS 203）
  // =================================================================================
  const KQ = 3329, KN = 256;
  const KZETA = Array.from({ length: 128 }, (_, i) => powmod(17, brv(i, 7), KQ));
  const KGAMMA = Array.from({ length: 128 }, (_, i) => powmod(17, 2 * brv(i, 7) + 1, KQ));
  function kNTT(f, trace) {
    ctr.ntt++; f = Int32Array.from(f); let k = 1;
    for (let len = 128; len >= 2; len >>= 1) {
      for (let st = 0; st < 256; st += 2 * len) {
        const z = KZETA[k++];
        for (let j = st; j < st + len; j++) { const t = z * f[j + len] % KQ; f[j + len] = (f[j] - t + KQ) % KQ; f[j] = (f[j] + t) % KQ; }
      }
      if (trace) trace.push({ len, f: Array.from(f) });
    }
    return f;
  }
  function kINTT(f, trace) {
    ctr.intt++; f = Int32Array.from(f); let k = 127;
    for (let len = 2; len <= 128; len <<= 1) {
      for (let st = 0; st < 256; st += 2 * len) {
        const z = KZETA[k--];
        for (let j = st; j < st + len; j++) { const t = f[j]; f[j] = (t + f[j + len]) % KQ; f[j + len] = z * ((f[j + len] - t + KQ) % KQ) % KQ; }
      }
      if (trace) trace.push({ len, f: Array.from(f) });
    }
    for (let i = 0; i < 256; i++) f[i] = f[i] * 3303 % KQ;
    return f;
  }
  function kMulNTT(f, g) {
    ctr.basemul += 128; const h = new Int32Array(256);
    for (let i = 0; i < 128; i++) {
      const a0 = f[2 * i], a1 = f[2 * i + 1], b0 = g[2 * i], b1 = g[2 * i + 1], gm = KGAMMA[i];
      h[2 * i] = (a0 * b0 + (a1 * b1 % KQ) * gm) % KQ; h[2 * i + 1] = (a0 * b1 + a1 * b0) % KQ;
    }
    return h;
  }
  const kAdd = (a, b) => a.map((x, i) => (x + b[i]) % KQ);
  const kSub = (a, b) => a.map((x, i) => (x - b[i] + KQ) % KQ);
  function byteEncode(F, d) { // FIPS 203 Alg 5
    const out = new Uint8Array(32 * d); let acc = 0, bits = 0, p = 0;
    for (let i = 0; i < 256; i++) { acc += F[i] * 2 ** bits; bits += d; while (bits >= 8) { out[p++] = acc & 255; acc = Math.floor(acc / 256); bits -= 8; } }
    return out;
  }
  function byteDecode(B, d) { // FIPS 203 Alg 6
    const m = d < 12 ? 2 ** d : KQ, F = new Int32Array(256); let acc = 0, bits = 0, p = 0;
    for (let i = 0; i < 256; i++) { while (bits < d) { acc += B[p++] * 2 ** bits; bits += 8; } F[i] = (acc % 2 ** d) % m; acc = Math.floor(acc / 2 ** d); bits -= d; }
    return F;
  }
  const compress = (x, d) => Math.floor((x * 2 ** (d + 1) + KQ) / (2 * KQ)) % 2 ** d;
  const decompress = (y, d) => Math.floor((KQ * y * 2 + 2 ** d) / 2 ** (d + 1));
  function sampleNTT(B34, stats) { // Alg 7：從 SHAKE128 取 3 bytes → 兩個 12-bit 候選，< q 才接受
    ctr.sampleNTT++; const x = new Keccak(168, 0x1f).update(B34), a = new Int32Array(256); let j = 0, tried = 0, rej = 0;
    while (j < 256) {
      const C = x.read(3), d1 = C[0] + 256 * (C[1] & 15), d2 = (C[1] >> 4) + 16 * C[2]; tried += 2;
      if (d1 < KQ) a[j++] = d1; else rej++;
      if (j < 256) { if (d2 < KQ) a[j++] = d2; else rej++; } else tried--;
    }
    if (stats) { stats.tried += tried; stats.rejected += rej; }
    return a;
  }
  function cbd(B, eta) { // Alg 8：中心二項分佈
    ctr.cbd++; const f = new Int32Array(256);
    for (let i = 0; i < 256; i++) {
      let x = 0, y = 0;
      for (let j = 0; j < eta; j++) { const b1 = 2 * i * eta + j, b2 = 2 * i * eta + eta + j; x += (B[b1 >> 3] >> (b1 & 7)) & 1; y += (B[b2 >> 3] >> (b2 & 7)) & 1; }
      f[i] = (x - y + KQ) % KQ;
    }
    return f;
  }
  const KEMP = {
    'ML-KEM-512': { k: 2, eta1: 3, eta2: 2, du: 10, dv: 4 },
    'ML-KEM-768': { k: 3, eta1: 2, eta2: 2, du: 10, dv: 4 },
    'ML-KEM-1024': { k: 4, eta1: 2, eta2: 2, du: 11, dv: 5 },
  };
  const prf = (eta, s, b) => shake256(cat(s, [b]), 64 * eta);
  function genA(rho, k, transpose, stats) {
    const A = [];
    for (let i = 0; i < k; i++) { A.push([]); for (let j = 0; j < k; j++) A[i].push(transpose ? sampleNTT(cat(rho, [i, j]), stats) : sampleNTT(cat(rho, [j, i]), stats)); }
    return A;
  }
  function pkeKeyGen(P, d, log) {
    const k = P.k, g = sha3_512(cat(d, [k])), rho = g.slice(0, 32), sigma = g.slice(32);
    const stats = { tried: 0, rejected: 0 }, A = genA(rho, k, false, stats);
    let N = 0; const s = [], e = [];
    for (let i = 0; i < k; i++) s.push(cbd(prf(P.eta1, sigma, N++), P.eta1));
    for (let i = 0; i < k; i++) e.push(cbd(prf(P.eta1, sigma, N++), P.eta1));
    const sh = s.map(x => kNTT(x)), eh = e.map(x => kNTT(x));
    const th = [];
    for (let i = 0; i < k; i++) { let acc = new Int32Array(256); for (let j = 0; j < k; j++) acc = kAdd(acc, kMulNTT(A[i][j], sh[j])); th.push(kAdd(acc, eh[i])); }
    if (log) Object.assign(log, { rho, sigma, s, e, A, stats });
    return { ek: cat(...th.map(t => byteEncode(t, 12)), rho), dk: cat(...sh.map(t => byteEncode(t, 12))) };
  }
  function pkeEncrypt(P, ek, m, r, log) {
    const k = P.k; let N = 0;
    const th = []; for (let i = 0; i < k; i++) th.push(byteDecode(ek.slice(384 * i, 384 * i + 384), 12));
    const rho = ek.slice(384 * k), A = genA(rho, k, false);
    const y = [], e1 = [];
    for (let i = 0; i < k; i++) y.push(cbd(prf(P.eta1, r, N++), P.eta1));
    for (let i = 0; i < k; i++) e1.push(cbd(prf(P.eta2, r, N++), P.eta2));
    const e2 = cbd(prf(P.eta2, r, N), P.eta2), yh = y.map(x => kNTT(x));
    const u = [];
    for (let i = 0; i < k; i++) { let acc = new Int32Array(256); for (let j = 0; j < k; j++) acc = kAdd(acc, kMulNTT(A[j][i], yh[j])); u.push(kAdd(kINTT(acc), e1[i])); }
    const mu = byteDecode(m, 1).map(b => decompress(b, 1));
    let acc = new Int32Array(256); for (let j = 0; j < k; j++) acc = kAdd(acc, kMulNTT(th[j], yh[j]));
    const v = kAdd(kAdd(kINTT(acc), e2), mu);
    if (log) Object.assign(log, { y, e1, e2, u, v, mu });
    return cat(...u.map(x => byteEncode(x.map(c => compress(c, P.du)), P.du)), byteEncode(v.map(c => compress(c, P.dv)), P.dv));
  }
  function pkeDecrypt(P, dk, c, log) {
    const k = P.k, u = [];
    for (let i = 0; i < k; i++) u.push(byteDecode(c.slice(32 * P.du * i, 32 * P.du * (i + 1)), P.du).map(x => decompress(x, P.du)));
    const v = byteDecode(c.slice(32 * P.du * k), P.dv).map(x => decompress(x, P.dv));
    let acc = new Int32Array(256);
    for (let i = 0; i < k; i++) acc = kAdd(acc, kMulNTT(byteDecode(dk.slice(384 * i, 384 * i + 384), 12), kNTT(u[i])));
    const w = kSub(v, kINTT(acc));
    if (log) log.w = w;
    return byteEncode(w.map(x => compress(x, 1)), 1);
  }
  const mlkem = {
    params: KEMP,
    keygen(name, d = rand(32), z = rand(32), log) {
      const P = KEMP[name], { ek, dk } = pkeKeyGen(P, d, log);
      return { ek, dk: cat(dk, ek, sha3_256(ek), z) };
    },
    encaps(name, ek, m = rand(32), log) {
      const P = KEMP[name], k = P.k;
      if (ek.length !== 384 * k + 32) throw new Error(`封裝金鑰長度應為 ${384 * k + 32} bytes`);
      for (let i = 0; i < k; i++) { const s = ek.slice(384 * i, 384 * i + 384); if (!eq(byteEncode(byteDecode(s, 12), 12), s)) throw new Error('封裝金鑰檢查失敗：係數超出 q（modulus check）'); }
      const g = sha3_512(cat(m, sha3_256(ek))), K = g.slice(0, 32), r = g.slice(32);
      return { K, c: pkeEncrypt(P, ek, m, r, log), m };
    },
    decaps(name, dk, c, log) {
      const P = KEMP[name], k = P.k;
      if (dk.length !== 768 * k + 96) throw new Error(`解封裝金鑰長度應為 ${768 * k + 96} bytes`);
      if (c.length !== 32 * (P.du * k + P.dv)) throw new Error(`密文長度應為 ${32 * (P.du * k + P.dv)} bytes`);
      const dkp = dk.slice(0, 384 * k), ekp = dk.slice(384 * k, 768 * k + 32), h = dk.slice(768 * k + 32, 768 * k + 64), z = dk.slice(768 * k + 64);
      const m2 = pkeDecrypt(P, dkp, c, log), g = sha3_512(cat(m2, h)), K2 = g.slice(0, 32), r2 = g.slice(32);
      const Kbar = shake256(cat(z, c), 32), c2 = pkeEncrypt(P, ekp, m2, r2);
      const ok = eq(c, c2);
      if (log) Object.assign(log, { m2, Kbar, reencOk: ok });
      return ok ? K2 : Kbar;
    },
    sizes(name) { const P = KEMP[name]; return { ek: 384 * P.k + 32, dk: 768 * P.k + 96, c: 32 * (P.du * P.k + P.dv), K: 32 }; },
  };

  // =================================================================================
  //  ML-DSA（FIPS 204）
  // =================================================================================
  const DQ = 8380417, DD = 13;
  const DZETA = Array.from({ length: 256 }, (_, i) => powmod(1753, brv(i, 8), DQ));
  function dNTT(w) {
    ctr.ntt++; w = Float64Array.from(w); let m = 0;
    for (let len = 128; len >= 1; len >>= 1) for (let st = 0; st < 256; st += 2 * len) {
      const z = DZETA[++m];
      for (let j = st; j < st + len; j++) { const t = z * w[j + len] % DQ; w[j + len] = (w[j] - t + DQ) % DQ; w[j] = (w[j] + t) % DQ; }
    }
    return w;
  }
  function dINTT(w) {
    ctr.intt++; w = Float64Array.from(w); let m = 256;
    for (let len = 1; len < 256; len <<= 1) for (let st = 0; st < 256; st += 2 * len) {
      const z = DQ - DZETA[--m];
      for (let j = st; j < st + len; j++) { const t = w[j]; w[j] = (t + w[j + len]) % DQ; w[j + len] = z * ((t - w[j + len] + DQ) % DQ) % DQ; }
    }
    for (let i = 0; i < 256; i++) w[i] = w[i] * 8347681 % DQ;
    return w;
  }
  const dMul = (a, b) => (ctr.pointwise += 256, a.map((x, i) => x * b[i] % DQ));
  const dAdd = (a, b) => a.map((x, i) => (x + b[i]) % DQ);
  const dSub = (a, b) => a.map((x, i) => (x - b[i] + DQ) % DQ);
  const DSAP = {
    'ML-DSA-44': { k: 4, l: 4, eta: 2, tau: 39, beta: 78, g1: 2 ** 17, g2: (DQ - 1) / 88, omega: 80, lam: 128 },
    'ML-DSA-65': { k: 6, l: 5, eta: 4, tau: 49, beta: 196, g1: 2 ** 19, g2: (DQ - 1) / 32, omega: 55, lam: 192 },
    'ML-DSA-87': { k: 8, l: 7, eta: 2, tau: 60, beta: 120, g1: 2 ** 19, g2: (DQ - 1) / 32, omega: 75, lam: 256 },
  };
  const bitlen = x => x === 0 ? 0 : Math.floor(Math.log2(x)) + 1;
  function bitPack(w, a, b) { // 每個係數存 b - w，用 bitlen(a+b) 位元
    const bl = bitlen(a + b), out = new Uint8Array(32 * bl); let acc = 0, bits = 0, p = 0;
    for (let i = 0; i < 256; i++) { acc += (b - w[i]) * 2 ** bits; bits += bl; while (bits >= 8) { out[p++] = acc & 255; acc = Math.floor(acc / 256); bits -= 8; } }
    return out;
  }
  function bitUnpack(v, a, b) {
    const bl = bitlen(a + b), w = new Float64Array(256); let acc = 0, bits = 0, p = 0;
    for (let i = 0; i < 256; i++) { while (bits < bl) { acc += v[p++] * 2 ** bits; bits += 8; } w[i] = b - (acc % 2 ** bl); acc = Math.floor(acc / 2 ** bl); bits -= bl; }
    return w;
  }
  const simplePack = (w, b) => bitPack(w.map(x => -x), b, 0); // SimpleBitPack：直接存 w（b - (-w) 的寫法借用 bitPack）
  const simpleUnpack = (v, b) => bitUnpack(v, b, 0).map(x => -x);
  function rejNTTPoly(seed, stats) {
    const x = new Keccak(168, 0x1f).update(seed), a = new Float64Array(256); let j = 0;
    while (j < 256) { const c = x.read(3), t = c[0] + 256 * c[1] + 65536 * (c[2] & 127); if (stats) stats.tried++; if (t < DQ) a[j++] = t; else if (stats) stats.rejected++; }
    return a;
  }
  function rejBounded(seed, eta) {
    const x = new Keccak(136, 0x1f).update(seed), a = new Float64Array(256); let j = 0;
    const f = b => eta === 2 ? (b < 15 ? 2 - (b % 5) : null) : (b < 9 ? 4 - b : null);
    while (j < 256) {
      const z = x.read(1)[0], z0 = f(z & 15), z1 = f(z >> 4);
      if (z0 !== null) a[j++] = mod(z0, DQ);
      if (z1 !== null && j < 256) a[j++] = mod(z1, DQ);
    }
    return a;
  }
  function expandA(rho, P, stats) { const A = []; for (let r = 0; r < P.k; r++) { A.push([]); for (let s = 0; s < P.l; s++) A[r].push(rejNTTPoly(cat(rho, [s, r]), stats)); } return A; }
  function expandS(rp, P) {
    const s1 = [], s2 = [];
    for (let r = 0; r < P.l; r++) s1.push(rejBounded(cat(rp, [r & 255, r >> 8]), P.eta));
    for (let r = 0; r < P.k; r++) s2.push(rejBounded(cat(rp, [(r + P.l) & 255, (r + P.l) >> 8]), P.eta));
    return { s1, s2 };
  }
  function expandMask(rho, kappa, P) {
    const c = 1 + bitlen(P.g1 - 1), y = [];
    for (let r = 0; r < P.l; r++) { const n = kappa + r; y.push(bitUnpack(shake256(cat(rho, [n & 255, n >> 8]), 32 * c), P.g1 - 1, P.g1).map(v => mod(v, DQ))); }
    return y;
  }
  function sampleInBall(rho, tau) {
    const x = new Keccak(136, 0x1f).update(rho), s = x.read(8), c = new Float64Array(256);
    for (let i = 256 - tau; i < 256; i++) {
      let j; do { j = x.read(1)[0]; } while (j > i);
      c[i] = c[j]; const bit = i + tau - 256, sign = (s[bit >> 3] >> (bit & 7)) & 1; c[j] = sign ? DQ - 1 : 1;
    }
    return c;
  }
  function power2Round(r) { const rp = mod(r, DQ), r0 = modc2(rp, 2 ** DD); return [(rp - r0) / 2 ** DD, r0]; }
  function modc2(a, m) { a = mod(a, m); return a > m / 2 ? a - m : a; } // mod±，m 為偶數時 (−m/2, m/2]
  function decompose(r, g2) { const rp = mod(r, DQ); let r0 = modc2(rp, 2 * g2); let r1; if (rp - r0 === DQ - 1) { r1 = 0; r0 -= 1; } else r1 = (rp - r0) / (2 * g2); return [r1, r0]; }
  const highBits = (r, g2) => decompose(r, g2)[0], lowBits = (r, g2) => decompose(r, g2)[1];
  const makeHint = (z, r, g2) => highBits(r, g2) !== highBits(r + z, g2) ? 1 : 0;
  function useHint(h, r, g2) { const m = (DQ - 1) / (2 * g2), [r1, r0] = decompose(r, g2); if (h === 1 && r0 > 0) return (r1 + 1) % m; if (h === 1 && r0 <= 0) return mod(r1 - 1, m); return r1; }
  const infNorm = p => { let m = 0; for (const x of p) { const v = Math.abs(modc(x, DQ)); if (v > m) m = v; } return m; };
  const w1Encode = (w1, P) => cat(...w1.map(p => simplePack(p, (DQ - 1) / (2 * P.g2) - 1)));
  function pkEncode(rho, t1) { return cat(rho, ...t1.map(p => simplePack(p, 2 ** (bitlen(DQ - 1) - DD) - 1))); }
  function pkDecode(pk, P) { const rho = pk.slice(0, 32), t1 = []; for (let i = 0; i < P.k; i++) t1.push(simpleUnpack(pk.slice(32 + 320 * i, 32 + 320 * (i + 1)), 1023)); return { rho, t1 }; }
  function skEncode(rho, K, tr, s1, s2, t0, P) {
    return cat(rho, K, tr, ...s1.map(p => bitPack(p.map(x => modc(x, DQ)), P.eta, P.eta)), ...s2.map(p => bitPack(p.map(x => modc(x, DQ)), P.eta, P.eta)), ...t0.map(p => bitPack(p, 2 ** (DD - 1) - 1, 2 ** (DD - 1))));
  }
  function skDecode(sk, P) {
    const el = 32 * bitlen(2 * P.eta); let p = 128;
    const rho = sk.slice(0, 32), K = sk.slice(32, 64), tr = sk.slice(64, 128), s1 = [], s2 = [], t0 = [];
    for (let i = 0; i < P.l; i++, p += el) s1.push(bitUnpack(sk.slice(p, p + el), P.eta, P.eta).map(x => mod(x, DQ)));
    for (let i = 0; i < P.k; i++, p += el) s2.push(bitUnpack(sk.slice(p, p + el), P.eta, P.eta).map(x => mod(x, DQ)));
    for (let i = 0; i < P.k; i++, p += 416) t0.push(bitUnpack(sk.slice(p, p + 416), 2 ** (DD - 1) - 1, 2 ** (DD - 1)).map(x => mod(x, DQ)));
    return { rho, K, tr, s1, s2, t0 };
  }
  function sigEncode(ct, z, h, P) {
    const y = new Uint8Array(P.omega + P.k); let idx = 0;
    for (let i = 0; i < P.k; i++) { for (let j = 0; j < 256; j++) if (h[i][j]) y[idx++] = j; y[P.omega + i] = idx; }
    return cat(ct, ...z.map(p => bitPack(p.map(x => modc(x, DQ)), P.g1 - 1, P.g1)), y);
  }
  function sigDecode(sig, P) {
    const cl = P.lam / 4, zl = 32 * (1 + bitlen(P.g1 - 1));
    if (sig.length !== cl + P.l * zl + P.omega + P.k) return null;
    const ct = sig.slice(0, cl), z = [];
    for (let i = 0; i < P.l; i++) z.push(bitUnpack(sig.slice(cl + zl * i, cl + zl * (i + 1)), P.g1 - 1, P.g1).map(x => mod(x, DQ)));
    const y = sig.slice(cl + P.l * zl), h = []; let idx = 0;
    for (let i = 0; i < P.k; i++) {
      h.push(new Uint8Array(256));
      if (y[P.omega + i] < idx || y[P.omega + i] > P.omega) return null;
      const first = idx;
      while (idx < y[P.omega + i]) { if (idx > first && y[idx - 1] >= y[idx]) return null; h[i][y[idx]] = 1; idx++; }
    }
    for (let i = idx; i < P.omega; i++) if (y[i] !== 0) return null;
    return { ct, z, h };
  }
  const matVec = (A, v) => A.map(row => { let acc = new Float64Array(256); row.forEach((a, j) => { acc = dAdd(acc, dMul(a, v[j])); }); return acc; });
  const mldsa = {
    params: DSAP,
    keygen(name, xi = rand(32), log) {
      const P = DSAP[name], g = shake256(cat(xi, [P.k, P.l]), 128), rho = g.slice(0, 32), rp = g.slice(32, 96), K = g.slice(96);
      const stats = { tried: 0, rejected: 0 }, A = expandA(rho, P, stats), { s1, s2 } = expandS(rp, P);
      const t = matVec(A, s1.map(dNTT)).map((p, i) => dAdd(dINTT(p), s2[i]));
      const t1 = [], t0 = [];
      for (const p of t) { const a = new Float64Array(256), b = new Float64Array(256); p.forEach((x, i) => { const [u, v] = power2Round(x); a[i] = u; b[i] = v; }); t1.push(a); t0.push(b); }
      const pk = pkEncode(rho, t1), tr = shake256(pk, 64), sk = skEncode(rho, K, tr, s1, s2, t0, P);
      if (log) Object.assign(log, { rho, rhoPrime: rp, K, s1, s2, t, t1, t0, stats });
      return { pk, sk };
    },
    signInternal(name, sk, Mp, rnd, log, isMu) {
      const P = DSAP[name], { rho, K, tr, s1, s2, t0 } = skDecode(sk, P);
      const s1h = s1.map(dNTT), s2h = s2.map(dNTT), t0h = t0.map(dNTT), A = expandA(rho, P);
      const mu = isMu ? Mp : shake256(cat(tr, Mp), 64), rpp = shake256(cat(K, rnd, mu), 64);
      let kappa = 0, tries = 0; const reasons = [];
      for (;;) {
        tries++;
        const y = expandMask(rpp, kappa, P), w = matVec(A, y.map(dNTT)).map(dINTT);
        const w1 = w.map(p => p.map(x => highBits(x, P.g2)));
        const ct = shake256(cat(mu, w1Encode(w1, P)), P.lam / 4), c = sampleInBall(ct, P.tau), ch = dNTT(c);
        const cs1 = s1h.map(p => dINTT(dMul(ch, p))), cs2 = s2h.map(p => dINTT(dMul(ch, p)));
        const z = y.map((p, i) => dAdd(p, cs1[i])), wm = w.map((p, i) => dSub(p, cs2[i]));
        const r0 = wm.map(p => p.map(x => lowBits(x, P.g2)));
        kappa += P.l;
        const zn = Math.max(...z.map(infNorm)), rn = Math.max(...r0.map(p => Math.max(...p.map(Math.abs))));
        if (zn >= P.g1 - P.beta) { reasons.push(`‖z‖∞=${zn} ≥ γ1−β`); continue; }
        if (rn >= P.g2 - P.beta) { reasons.push(`‖r0‖∞=${rn} ≥ γ2−β`); continue; }
        const ct0 = t0h.map(p => dINTT(dMul(ch, p)));
        const h = ct0.map((p, i) => Uint8Array.from(p, (x, j) => makeHint(mod(-x, DQ), (wm[i][j] + x) % DQ, P.g2)));
        const ones = h.reduce((s, p) => s + p.reduce((a, b) => a + b, 0), 0), cn = Math.max(...ct0.map(infNorm));
        if (cn >= P.g2) { reasons.push(`‖ct0‖∞=${cn} ≥ γ2`); continue; }
        if (ones > P.omega) { reasons.push(`hint 個數 ${ones} > ω`); continue; }
        if (log) Object.assign(log, { mu, tries, reasons, zNorm: zn, hints: ones, c });
        return sigEncode(ct, z, h, P);
      }
    },
    verifyInternal(name, pk, Mp, sig, log, isMu) {
      const P = DSAP[name], { rho, t1 } = pkDecode(pk, P), d = sigDecode(sig, P);
      if (!d) { if (log) log.why = '簽章格式錯誤（長度或 hint 編碼不合法）'; return false; }
      const A = expandA(rho, P), tr = shake256(pk, 64), mu = isMu ? Mp : shake256(cat(tr, Mp), 64), c = sampleInBall(d.ct, P.tau), ch = dNTT(c);
      const Az = matVec(A, d.z.map(dNTT)), w = Az.map((p, i) => dINTT(dSub(p, dMul(ch, dNTT(t1[i].map(x => x * 2 ** DD % DQ))))));
      const w1 = w.map((p, i) => p.map((x, j) => useHint(d.h[i][j], x, P.g2)));
      const ct2 = shake256(cat(mu, w1Encode(w1, P)), P.lam / 4), zn = Math.max(...d.z.map(infNorm));
      const ok = zn < P.g1 - P.beta && eq(d.ct, ct2);
      if (log) log.why = ok ? '' : (zn >= P.g1 - P.beta ? '‖z‖∞ 超過界線' : '重算的挑戰值 c̃ 不相符');
      return ok;
    },
    msgPrime: (M, ctx = new Uint8Array(0)) => { if (ctx.length > 255) throw new Error('context 最多 255 bytes'); return cat([0, ctx.length], ctx, M); },
    sign(name, sk, M, ctx, deterministic, log) { return this.signInternal(name, sk, this.msgPrime(M, ctx), deterministic ? new Uint8Array(32) : rand(32), log); },
    verify(name, pk, M, sig, ctx, log) { return this.verifyInternal(name, pk, this.msgPrime(M, ctx), sig, log); },
    sizes(name) { const P = DSAP[name]; return { pk: 32 + 320 * P.k, sk: 128 + 32 * bitlen(2 * P.eta) * (P.k + P.l) + 416 * P.k, sig: P.lam / 4 + P.l * 32 * (1 + bitlen(P.g1 - 1)) + P.omega + P.k }; },
  };

  // =================================================================================
  //  SLH-DSA（FIPS 205），只實作 SHAKE 系列
  // =================================================================================
  const SLHP = {
    'SLH-DSA-SHAKE-128s': { n: 16, h: 63, d: 7, hp: 9, a: 12, k: 14, m: 30 },
    'SLH-DSA-SHAKE-128f': { n: 16, h: 66, d: 22, hp: 3, a: 6, k: 33, m: 34 },
    'SLH-DSA-SHAKE-192s': { n: 24, h: 63, d: 7, hp: 9, a: 14, k: 17, m: 39 },
    'SLH-DSA-SHAKE-192f': { n: 24, h: 66, d: 22, hp: 3, a: 8, k: 33, m: 42 },
    'SLH-DSA-SHAKE-256s': { n: 32, h: 64, d: 8, hp: 8, a: 14, k: 22, m: 47 },
    'SLH-DSA-SHAKE-256f': { n: 32, h: 68, d: 17, hp: 4, a: 9, k: 35, m: 49 },
  };
  const WOTS_HASH = 0, WOTS_PK = 1, TREE = 2, FORS_TREE = 3, FORS_ROOTS = 4, WOTS_PRF = 5, FORS_PRF = 6;
  class Adrs {
    constructor(b) { this.b = b ? b.slice() : new Uint8Array(32); }
    copy() { return new Adrs(this.b); }
    w(off, v) { this.b[off] = v >>> 24; this.b[off + 1] = (v >>> 16) & 255; this.b[off + 2] = (v >>> 8) & 255; this.b[off + 3] = v & 255; }
    r(off) { return ((this.b[off] << 24) | (this.b[off + 1] << 16) | (this.b[off + 2] << 8) | this.b[off + 3]) >>> 0; }
    layer(v) { this.w(0, v); }
    tree(t) { t = BigInt(t); for (let i = 15; i >= 4; i--) { this.b[i] = Number(t & 255n); t >>= 8n; } }
    type(v) { this.w(16, v); this.b.fill(0, 20); }
    kp(v) { this.w(20, v); } getKp() { return this.r(20); }
    chain(v) { this.w(24, v); } height(v) { this.w(24, v); }
    hash(v) { this.w(28, v); } index(v) { this.w(28, v); } getIndex() { return this.r(28); }
  }
  function slhCtx(P) {
    const n = P.n, len1 = 2 * n, len2 = 3, len = len1 + len2, ctx = { n, len, hashes: 0 };
    const tweak = (seed, adrs, ...m) => { ctx.hashes++; const x = new Keccak(136, 0x1f); x.update(seed).update(adrs.b); for (const p of m) x.update(p); return x.read(n); };
    const F = tweak, Hh = tweak, T = tweak;
    const PRF = (pkS, skS, adrs) => { ctx.hashes++; return new Keccak(136, 0x1f).update(pkS).update(adrs.b).update(skS).read(n); };
    const base2b = (X, b, outLen) => { let i = 0, bits = 0, total = 0; const o = []; for (let j = 0; j < outLen; j++) { while (bits < b) { total = ((total << 8) | X[i++]) & 0xffffff; bits += 8; } bits -= b; o.push((total >>> bits) & ((1 << b) - 1)); } return o; };
    const chain = (X, i, s, pkS, adrs) => { let t = X; for (let j = i; j < i + s; j++) { adrs.hash(j); t = F(pkS, adrs, t); } return t; };
    const msgDigits = M => { const msg = base2b(M, 4, len1); let csum = 0; for (const d of msg) csum += 15 - d; csum <<= 4; return msg.concat(base2b([(csum >> 8) & 255, csum & 255], 4, len2)); };
    const wotsPk = (skS, pkS, adrs) => {
      const ska = adrs.copy(); ska.type(WOTS_PRF); ska.kp(adrs.getKp()); const tmp = [];
      for (let i = 0; i < len; i++) { ska.chain(i); const sk = PRF(pkS, skS, ska); adrs.chain(i); tmp.push(chain(sk, 0, 15, pkS, adrs)); }
      const pa = adrs.copy(); pa.type(WOTS_PK); pa.kp(adrs.getKp()); return T(pkS, pa, ...tmp);
    };
    const wotsSign = (M, skS, pkS, adrs) => {
      const msg = msgDigits(M), ska = adrs.copy(); ska.type(WOTS_PRF); ska.kp(adrs.getKp()); const sig = [];
      for (let i = 0; i < len; i++) { ska.chain(i); const sk = PRF(pkS, skS, ska); adrs.chain(i); sig.push(chain(sk, 0, msg[i], pkS, adrs)); }
      return sig;
    };
    const wotsPkFromSig = (sig, M, pkS, adrs) => {
      const msg = msgDigits(M), tmp = [];
      for (let i = 0; i < len; i++) { adrs.chain(i); tmp.push(chain(sig[i], msg[i], 15 - msg[i], pkS, adrs)); }
      const pa = adrs.copy(); pa.type(WOTS_PK); pa.kp(adrs.getKp()); return T(pkS, pa, ...tmp);
    };
    const xmssNode = (skS, i, z, pkS, adrs) => {
      if (z === 0) { adrs.type(WOTS_HASH); adrs.kp(i); return wotsPk(skS, pkS, adrs); }
      const l = xmssNode(skS, 2 * i, z - 1, pkS, adrs), r = xmssNode(skS, 2 * i + 1, z - 1, pkS, adrs);
      adrs.type(TREE); adrs.height(z); adrs.index(i); return Hh(pkS, adrs, l, r);
    };
    const xmssSign = (M, skS, idx, pkS, adrs) => {
      const auth = []; for (let j = 0; j < P.hp; j++) auth.push(xmssNode(skS, Math.floor(idx / 2 ** j) ^ 1, j, pkS, adrs));
      adrs.type(WOTS_HASH); adrs.kp(idx); return { sig: wotsSign(M, skS, pkS, adrs), auth };
    };
    const xmssPkFromSig = (idx, S, M, pkS, adrs) => {
      adrs.type(WOTS_HASH); adrs.kp(idx); let node = wotsPkFromSig(S.sig, M, pkS, adrs);
      adrs.type(TREE); adrs.index(idx);
      for (let k = 0; k < P.hp; k++) {
        adrs.height(k + 1);
        if (Math.floor(idx / 2 ** k) % 2 === 0) { adrs.index(adrs.getIndex() / 2); node = Hh(pkS, adrs, node, S.auth[k]); }
        else { adrs.index((adrs.getIndex() - 1) / 2); node = Hh(pkS, adrs, S.auth[k], node); }
      }
      return node;
    };
    const htSign = (M, skS, pkS, idxTree, idxLeaf) => {
      const adrs = new Adrs(); adrs.tree(idxTree);
      let S = xmssSign(M, skS, idxLeaf, pkS, adrs); const out = [S];
      let root = xmssPkFromSig(idxLeaf, S, M, pkS, adrs);
      for (let j = 1; j < P.d; j++) {
        idxLeaf = Number(idxTree & BigInt(2 ** P.hp - 1)); idxTree >>= BigInt(P.hp);
        adrs.layer(j); adrs.tree(idxTree); S = xmssSign(root, skS, idxLeaf, pkS, adrs); out.push(S);
        if (j < P.d - 1) root = xmssPkFromSig(idxLeaf, S, root, pkS, adrs);
      }
      return out;
    };
    const htVerify = (M, sigs, pkS, idxTree, idxLeaf, pkRoot) => {
      const adrs = new Adrs(); adrs.tree(idxTree);
      let node = xmssPkFromSig(idxLeaf, sigs[0], M, pkS, adrs);
      for (let j = 1; j < P.d; j++) {
        idxLeaf = Number(idxTree & BigInt(2 ** P.hp - 1)); idxTree >>= BigInt(P.hp);
        adrs.layer(j); adrs.tree(idxTree); node = xmssPkFromSig(idxLeaf, sigs[j], node, pkS, adrs);
      }
      return eq(node, pkRoot);
    };
    const forsSk = (skS, pkS, adrs, idx) => { const s = adrs.copy(); s.type(FORS_PRF); s.kp(adrs.getKp()); s.index(idx); return PRF(pkS, skS, s); };
    const forsNode = (skS, i, z, pkS, adrs) => {
      if (z === 0) { const sk = forsSk(skS, pkS, adrs, i); adrs.height(0); adrs.index(i); return F(pkS, adrs, sk); }
      const l = forsNode(skS, 2 * i, z - 1, pkS, adrs), r = forsNode(skS, 2 * i + 1, z - 1, pkS, adrs);
      adrs.height(z); adrs.index(i); return Hh(pkS, adrs, l, r);
    };
    const forsSign = (md, skS, pkS, adrs) => {
      const ind = base2b(md, P.a, P.k), out = [];
      for (let i = 0; i < P.k; i++) {
        const sk = forsSk(skS, pkS, adrs, i * 2 ** P.a + ind[i]), auth = [];
        for (let j = 0; j < P.a; j++) { const s = Math.floor(ind[i] / 2 ** j) ^ 1; auth.push(forsNode(skS, i * 2 ** (P.a - j) + s, j, pkS, adrs)); }
        out.push({ sk, auth });
      }
      return out;
    };
    const forsPkFromSig = (S, md, pkS, adrs) => {
      const ind = base2b(md, P.a, P.k), roots = [];
      for (let i = 0; i < P.k; i++) {
        adrs.height(0); adrs.index(i * 2 ** P.a + ind[i]); let node = F(pkS, adrs, S[i].sk);
        for (let j = 0; j < P.a; j++) {
          adrs.height(j + 1);
          if (Math.floor(ind[i] / 2 ** j) % 2 === 0) { adrs.index(adrs.getIndex() / 2); node = Hh(pkS, adrs, node, S[i].auth[j]); }
          else { adrs.index((adrs.getIndex() - 1) / 2); node = Hh(pkS, adrs, S[i].auth[j], node); }
        }
        roots.push(node);
      }
      const pa = adrs.copy(); pa.type(FORS_ROOTS); pa.kp(adrs.getKp()); return T(pkS, pa, ...roots);
    };
    const toInt = b => { let x = 0n; for (const v of b) x = (x << 8n) | BigInt(v); return x; };
    const split = digest => {
      const mdl = Math.ceil(P.k * P.a / 8), tl = Math.ceil((P.h - P.h / P.d) / 8), ll = Math.ceil(P.h / (8 * P.d));
      const md = digest.slice(0, mdl), idxTree = toInt(digest.slice(mdl, mdl + tl)) & ((1n << BigInt(P.h - P.h / P.d)) - 1n);
      const idxLeaf = Number(toInt(digest.slice(mdl + tl, mdl + tl + ll)) & BigInt(2 ** (P.h / P.d) - 1));
      return { md, idxTree, idxLeaf };
    };
    Object.assign(ctx, { xmssNode, forsSign, forsPkFromSig, htSign, htVerify, split, base2b });
    return ctx;
  }
  const slhdsa = {
    params: SLHP,
    sizes(name) { const P = SLHP[name], len = 2 * P.n + 3; return { pk: 2 * P.n, sk: 4 * P.n, sig: P.n * (1 + P.k * (1 + P.a) + P.h + P.d * len) }; },
    keygen(name, skSeed = rand(SLHP[name].n), skPrf = rand(SLHP[name].n), pkSeed = rand(SLHP[name].n), log) {
      const P = SLHP[name], c = slhCtx(P), adrs = new Adrs(); adrs.layer(P.d - 1);
      const root = c.xmssNode(skSeed, 0, P.hp, pkSeed, adrs);
      if (log) log.hashes = c.hashes;
      return { sk: cat(skSeed, skPrf, pkSeed, root), pk: cat(pkSeed, root) };
    },
    signInternal(name, M, sk, addrnd, log) {
      const P = SLHP[name], n = P.n, c = slhCtx(P);
      const skSeed = sk.slice(0, n), skPrf = sk.slice(n, 2 * n), pkSeed = sk.slice(2 * n, 3 * n), pkRoot = sk.slice(3 * n);
      const R = new Keccak(136, 0x1f).update(skPrf).update(addrnd || pkSeed).update(M).read(n);
      const digest = new Keccak(136, 0x1f).update(R).update(pkSeed).update(pkRoot).update(M).read(P.m);
      const { md, idxTree, idxLeaf } = c.split(digest), adrs = new Adrs();
      adrs.tree(idxTree); adrs.type(FORS_TREE); adrs.kp(idxLeaf);
      const fs = c.forsSign(md, skSeed, pkSeed, adrs), pkF = c.forsPkFromSig(fs, md, pkSeed, adrs);
      const ht = c.htSign(pkF, skSeed, pkSeed, idxTree, idxLeaf);
      if (log) Object.assign(log, { hashes: c.hashes, idxTree, idxLeaf, md });
      return cat(R, ...fs.flatMap(f => [f.sk, ...f.auth]), ...ht.flatMap(s => [...s.sig, ...s.auth]));
    },
    verifyInternal(name, M, sig, pk, log) {
      const P = SLHP[name], n = P.n, c = slhCtx(P), len = 2 * n + 3;
      if (sig.length !== this.sizes(name).sig || pk.length !== 2 * n) return false;
      const pkSeed = pk.slice(0, n), pkRoot = pk.slice(n); let p = 0; const take = () => sig.slice(p, p += n);
      const R = take(), fs = [];
      for (let i = 0; i < P.k; i++) { const sk = take(), auth = []; for (let j = 0; j < P.a; j++) auth.push(take()); fs.push({ sk, auth }); }
      const ht = []; for (let j = 0; j < P.d; j++) { const s = []; for (let i = 0; i < len; i++) s.push(take()); const auth = []; for (let i = 0; i < P.hp; i++) auth.push(take()); ht.push({ sig: s, auth }); }
      const digest = new Keccak(136, 0x1f).update(R).update(pkSeed).update(pkRoot).update(M).read(P.m);
      const { md, idxTree, idxLeaf } = c.split(digest), adrs = new Adrs();
      adrs.tree(idxTree); adrs.type(FORS_TREE); adrs.kp(idxLeaf);
      const pkF = c.forsPkFromSig(fs, md, pkSeed, adrs), ok = c.htVerify(pkF, ht, pkSeed, idxTree, idxLeaf, pkRoot);
      if (log) log.hashes = c.hashes;
      return ok;
    },
    msgPrime: (M, ctx = new Uint8Array(0)) => { if (ctx.length > 255) throw new Error('context 最多 255 bytes'); return cat([0, ctx.length], ctx, M); },
    sign(name, sk, M, ctx, deterministic, log) { return this.signInternal(name, this.msgPrime(M, ctx), sk, deterministic ? null : rand(SLHP[name].n), log); },
    verify(name, pk, M, sig, ctx, log) { return this.verifyInternal(name, this.msgPrime(M, ctx), sig, pk, log); },
  };

  return {
    hex, unhex, cat, rand, eq, utf8, mod, modc, powmod, brv, mulmod,
    Keccak, keccakF, keccakTrace, shake128, shake256, sha3_256, sha3_512, get permCount() { return permCount; }, ctr, resetCtr() { permCount = 0; for (const k in ctr) ctr[k] = 0; },
    kyber: { q: KQ, zetas: KZETA, gammas: KGAMMA, ntt: kNTT, intt: kINTT, mulNTT: kMulNTT, byteEncode, byteDecode, compress, decompress, sampleNTT, cbd },
    dil: { q: DQ, zetas: DZETA, ntt: dNTT, intt: dINTT, rejNTTPoly, rejBounded, sampleInBall, decompose, power2Round },
    mlkem, mldsa, slhdsa,
  };
})();
if (typeof module !== 'undefined') module.exports = PQ;

// ================= PQC 介面：20 個主題，每個主題 = 詳細介紹 + 線上運算 =================
// 這個檔案在網頁和 Web Worker 兩種環境都會載入：Worker 裡只負責跑耗時的運算（SLH-DSA、基準測試）。
if (typeof window === 'undefined' && typeof self !== 'undefined') {
  self.onmessage = e => {
    const { id, op, args } = e.data;
    try {
      const t0 = performance.now(), log = {}; PQ.resetCtr();
      let r;
      if (op === 'slh-keygen') r = PQ.slhdsa.keygen(args.name, args.skSeed, args.skPrf, args.pkSeed, log);
      else if (op === 'slh-sign') r = PQ.slhdsa.sign(args.name, args.sk, args.M, args.ctx, args.det, log);
      else if (op === 'slh-verify') r = PQ.slhdsa.verify(args.name, args.pk, args.M, args.sig, args.ctx, log);
      else throw new Error('unknown op');
      self.postMessage({ id, ok: true, r, log, ms: performance.now() - t0, perm: PQ.permCount });
    } catch (err) { self.postMessage({ id, ok: false, err: String(err && err.message || err) }); }
  };
} else (() => {
  const SRC = document.currentScript && document.currentScript.src;
  const root = document.getElementById('pqcRoot');
  if (!root) return;
  const { hex, unhex, utf8, rand } = PQ;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Number(n).toLocaleString('en-US');
  const ms = t => t < 10 ? t.toFixed(2) + ' ms' : t < 1000 ? t.toFixed(0) + ' ms' : (t / 1000).toFixed(2) + ' s';
  const sleep = () => new Promise(r => setTimeout(r, 20));

  // ---------- Web Worker：耗時運算不卡住畫面；開不起來（例如 file://）就在主執行緒跑 ----------
  let worker = null, wid = 0; const pend = new Map();
  function getWorker() {
    if (worker !== null) return worker;
    try { worker = new Worker(SRC); worker.onmessage = e => { const p = pend.get(e.data.id); pend.delete(e.data.id); if (p) e.data.ok ? p.ok(e.data) : p.no(new Error(e.data.err)); }; worker.onerror = () => { worker = false; for (const p of pend.values()) p.no(new Error('worker')); pend.clear(); }; }
    catch (e) { worker = false; }
    return worker;
  }
  async function heavy(op, args) {
    const w = getWorker();
    if (w) { try { return await new Promise((ok, no) => { const id = ++wid; pend.set(id, { ok, no }); w.postMessage({ id, op, args }); }); } catch (e) { if (e.message !== 'worker') throw e; } }
    await sleep(); const t0 = performance.now(), log = {}; PQ.resetCtr(); let r;
    if (op === 'slh-keygen') r = PQ.slhdsa.keygen(args.name, args.skSeed, args.skPrf, args.pkSeed, log);
    else if (op === 'slh-sign') r = PQ.slhdsa.sign(args.name, args.sk, args.M, args.ctx, args.det, log);
    else r = PQ.slhdsa.verify(args.name, args.pk, args.M, args.sig, args.ctx, log);
    return { r, log, ms: performance.now() - t0, perm: PQ.permCount };
  }

  // ---------- 樣式（只在這一頁用到，跟著程式一起載入） ----------
  const css = document.createElement('style');
  css.textContent = `
#pqcRoot { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 900px) { #pqcRoot { grid-template-columns: minmax(0, 1fr); } .pq-side { display: none; } }
.pq-side { position: sticky; top: 12px; max-height: calc(100dvh - 40px); overflow-y: auto; padding: 10px; gap: 2px; }
.pq-side h3 { font: 600 0.72rem var(--sans); letter-spacing: .06em; color: var(--muted); margin: 10px 6px 4px; text-transform: uppercase; }
.pq-side h3:first-child { margin-top: 2px; }
.pq-side button { display: flex; gap: 8px; align-items: baseline; width: 100%; text-align: left; background: none; border: 0; border-radius: 6px; padding: 6px 8px; font: 0.86rem var(--sans); color: var(--fg); cursor: pointer; }
.pq-side button small { font: 0.7rem var(--mono); color: var(--muted); min-width: 1.6em; }
.pq-side button:hover { background: var(--well); }
.pq-side button[aria-current="true"] { background: var(--accent); color: var(--accent-ink); }
.pq-side button[aria-current="true"] small { color: inherit; opacity: .8; }
.pq-pick { display: none; }
@media (max-width: 900px) { .pq-pick { display: block; } }
#pqcRoot textarea { overflow-y: auto; max-height: 14em; }
.pq-main { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.pq-intro { line-height: 1.7; font-size: 0.92rem; }
.pq-intro h2 { margin-bottom: -4px; }
.pq-intro h4 { margin: 14px 0 4px; font-size: 0.95rem; }
.pq-intro p, .pq-intro ul, .pq-intro ol { margin: 4px 0; }
.pq-intro ul, .pq-intro ol { padding-left: 1.3em; }
.pq-intro li { margin: 2px 0; }
.pq-intro code, .pq-out code { font: 0.84rem var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; }
.pq-intro .fm { font: 0.86rem var(--mono); background: var(--well); border-left: 3px solid var(--accent); padding: 8px 10px; margin: 8px 0; white-space: pre-wrap; overflow-x: auto; border-radius: 0 6px 6px 0; }
.pq-intro .tip { background: var(--ok-bg); color: var(--fg); border-radius: 6px; padding: 8px 10px; margin: 8px 0; }
.pq-intro .warn { background: var(--err-bg); color: var(--fg); border-radius: 6px; padding: 8px 10px; margin: 8px 0; }
table.pq { width: 100%; border-collapse: collapse; font-size: 0.84rem; margin: 6px 0; }
@media (max-width: 900px) { table.pq { display: block; overflow-x: auto; } }
table.pq th { text-align: left; color: var(--muted); font-weight: 600; padding: 5px 8px; border-bottom: 1px solid var(--line); white-space: nowrap; }
table.pq td { padding: 5px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
table.pq td.n { font-family: var(--mono); font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
table.pq td.m { font-family: var(--mono); word-break: break-all; }
.pq-scroll { overflow-x: auto; }
.pq-out { font: 0.84rem/1.55 var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 6px; padding: 8px 10px; white-space: pre-wrap; word-break: break-all; max-height: 420px; overflow: auto; margin: 0; }
.pq-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.pq-kv { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 14px; font-size: 0.86rem; }
.pq-kv b { color: var(--muted); font-weight: 500; }
.pq-kv span { font-family: var(--mono); word-break: break-all; }
.pq-cells { display: flex; flex-wrap: wrap; gap: 3px; font: 0.74rem var(--mono); }
.pq-cells span { min-width: 3.2em; text-align: center; padding: 2px 3px; border-radius: 4px; background: var(--well); border: 1px solid var(--line); }
.pq-cells span.y { background: var(--ok-bg); color: var(--ok); border-color: transparent; }
.pq-cells span.n { background: var(--err-bg); color: var(--err); border-color: transparent; text-decoration: line-through; }
.pq-cells span.h { outline: 2px solid var(--accent); }
.pq-bar { display: flex; align-items: center; gap: 8px; font: 0.78rem var(--mono); }
.pq-bar i { display: block; height: 12px; background: var(--accent); border-radius: 3px; min-width: 1px; }
.pq-bar i.alt { background: var(--muted); opacity: .45; }
.pq-bar i.win { background: var(--ok); }
.pq-bar b { width: 4em; text-align: right; font-weight: 500; flex: none; }
.pq-canvas { width: 100%; max-width: 560px; aspect-ratio: 1; background: var(--well); border: 1px solid var(--line); border-radius: 8px; touch-action: none; cursor: crosshair; }
.pq-state { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 3px; font: 0.7rem var(--mono); }
.pq-state div { padding: 4px 2px; text-align: center; background: var(--well); border: 1px solid var(--line); border-radius: 4px; word-break: break-all; }
.pq-state div.c { background: var(--ok-bg); border-color: var(--ok); }
.pq-gantt { display: grid; gap: 2px; font: 0.68rem var(--mono); }
.pq-gantt div { height: 20px; display: flex; align-items: center; justify-content: center; border-radius: 3px; }
.pq-gantt .hd { color: var(--muted); }
.pq-gantt .st { background: var(--accent); color: var(--accent-ink); }
.pq-gantt .bub { background: var(--err-bg); color: var(--err); }
.pq-gantt .em { background: var(--well); }
.pq-bank td.cf { background: var(--err-bg); color: var(--err); font-weight: 600; }
.pq-bank td.okc { background: var(--ok-bg); }
.pq-bank td { text-align: center; font: 0.72rem var(--mono); padding: 3px 4px; border: 1px solid var(--line); }
.pq-svg text { font: 12px var(--mono); fill: var(--fg); }
.pq-svg .mut { fill: var(--muted); }
.pq-svg line, .pq-svg path { stroke: var(--muted); fill: none; stroke-width: 1.5; }
.pq-svg circle { fill: var(--panel); stroke: var(--accent); stroke-width: 2; }
.pq-svg rect { fill: var(--well); stroke: var(--line); }
.pq-ok { color: var(--ok); font-weight: 600; } .pq-bad { color: var(--err); font-weight: 600; }
`;
  document.head.appendChild(css);

  // ---------- 共用介面小工具 ----------
  const ui = {
    btn: (id, t, pri) => `<button type="button" class="b${pri ? ' pri' : ''}" id="${id}">${t}</button>`,
    inp: (id, label, val = '', attrs = '') => `<div class="f"><label for="${id}">${label}</label><input id="${id}" value="${esc(val)}" ${attrs}></div>`,
    area: (id, label, val = '', rows = 2, ro = false) => `<div class="f"><label for="${id}">${label} <span class="len" id="${id}_n"></span></label><textarea id="${id}" rows="${rows}" spellcheck="false" ${ro ? 'readonly' : ''}>${esc(val)}</textarea></div>`,
    sel: (id, label, opts, val) => `<div class="f"><label for="${id}">${label}</label><select id="${id}">${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v == val ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`,
    chk: (id, label, on) => `<label style="display:flex;gap:6px;align-items:center;font-size:.86rem"><input type="checkbox" id="${id}" style="width:auto"${on ? ' checked' : ''}>${label}</label>`,
  };
  const $q = id => document.getElementById(id);
  const val = id => $q(id).value;
  const setOut = (id, v) => { const e = $q(id); e.value = v; const n = $q(id + '_n'); if (n) n.textContent = /^[0-9a-f]*$/i.test(v) && v.length % 2 === 0 && v ? `${v.length / 2} bytes` : ''; };
  const status = (id, t, cls) => { const e = $q(id); if (!e) return; e.className = 'st' + (cls ? ' ' + cls : ''); e.innerHTML = t; };
  const onClick = (id, fn) => $q(id).addEventListener('click', async () => { const b = $q(id); b.disabled = true; try { await fn(); } catch (err) { console.error(err); const s = b.closest('.card').querySelector('.st'); if (s) { s.className = 'st err'; s.textContent = '錯誤：' + err.message; } } finally { b.disabled = false; } });
  const msgBytes = (txt, isHex) => isHex ? unhex(txt) : utf8(txt);
  const head = (a, n = 16) => Array.from(a.slice(0, n), x => x).join(', ') + (a.length > n ? ', …' : '');
  const centered = (x, q) => { x = ((x % q) + q) % q; return x > (q - 1) / 2 ? x - q : x; };
  function bars(items, max, cls) { return items.map(([lab, v, c]) => `<div class="pq-bar"><b>${esc(lab)}</b><i class="${c || cls || ''}" style="width:${Math.max(0.3, v / (max || 1) * 100) * 0.8}%"></i><span>${typeof v === 'number' ? (Number.isInteger(v) ? fmt(v) : v.toFixed(3)) : v}</span></div>`).join(''); }
  function hist(values, lo, hi) { const c = {}; for (let v = lo; v <= hi; v++) c[v] = 0; for (const v of values) c[v] = (c[v] || 0) + 1; return c; }

  // =================================================================================
  //  主題
  // =================================================================================
  const T = [];
  const topic = (id, group, title, en, intro, tool) => T.push({ id, group, title, en, intro, tool });

  // ---------------------------------------------------------------- 1. PQC 總覽
  topic('pqc', '總覽', 'PQC 後量子密碼', 'Post-Quantum Cryptography', `
<p><b>後量子密碼（Post-Quantum Cryptography, PQC）</b>是指在<b>傳統電腦上執行</b>、但即使攻擊者擁有大型量子電腦也無法破解的公開金鑰密碼。它不需要量子硬體，跑在一般的 CPU、手機、MCU 或晶片的硬體加速器上即可；重點是它所依賴的數學難題，目前不知道有任何量子演算法能有效解決。</p>
<h4>為什麼需要：量子電腦對現有密碼的衝擊</h4>
<ul>
<li><b>Shor 演算法</b>能在多項式時間內分解大整數、解離散對數，因此 <b>RSA、Diffie-Hellman、ECDH、ECDSA、EdDSA</b> 這些現今網路上所有的公開金鑰密碼都會被完全破解。</li>
<li><b>Grover 演算法</b>只能把暴力搜尋從 2<sup>n</sup> 降到約 2<sup>n/2</sup>，對 AES、SHA-2/SHA-3 這類對稱式演算法只是「安全強度減半」，換成 AES-256、SHA-384 以上就能應對。</li>
<li><b>「先收集、後解密」（Harvest Now, Decrypt Later）</b>：攻擊者現在就可以錄下加密流量，等量子電腦成熟後再解開。所以長期保密的資料（醫療、國防、晶片設計、金融）<b>現在</b>就需要換成 PQC 的金鑰交換。</li>
</ul>
<h4>NIST 標準化結果</h4>
<table class="pq"><tr><th>標準</th><th>演算法</th><th>原名</th><th>用途</th><th>數學基礎</th></tr>
<tr><td>FIPS 203（2024/08）</td><td><b>ML-KEM</b></td><td>CRYSTALS-Kyber</td><td>金鑰封裝（取代 ECDH/RSA 加密）</td><td>Module-LWE 格</td></tr>
<tr><td>FIPS 204（2024/08）</td><td><b>ML-DSA</b></td><td>CRYSTALS-Dilithium</td><td>數位簽章（取代 ECDSA/RSA 簽章）</td><td>Module-LWE / SIS 格</td></tr>
<tr><td>FIPS 205（2024/08）</td><td><b>SLH-DSA</b></td><td>SPHINCS+</td><td>數位簽章（保守備案）</td><td>只依賴雜湊函數</td></tr>
<tr><td>FIPS 206（草案）</td><td>FN-DSA</td><td>Falcon</td><td>簽章（簽章較小）</td><td>NTRU 格 + 浮點運算</td></tr>
<tr><td>2025 選定</td><td>HQC</td><td>HQC</td><td>KEM 備案（非格的設計）</td><td>編碼理論</td></tr></table>
<h4>安全等級（NIST Security Category）</h4>
<p>等級 1 / 3 / 5 分別相當於破解 AES-128 / AES-192 / AES-256 所需的計算量；等級 2 / 4 相當於找 SHA-256 / SHA-384 的碰撞。ML-KEM-512/768/1024 對應 1/3/5，ML-DSA-44/65/87 對應 2/3/5，SLH-DSA-128/192/256 對應 1/3/5。</p>
<h4>和現有演算法比較的代價</h4>
<p>PQC 的運算速度其實很快（ML-KEM 比 ECDH 還快），真正的代價是<b>金鑰和密文/簽章變大</b>：X25519 的公鑰 32 bytes，ML-KEM-768 的封裝金鑰要 1,184 bytes；ECDSA P-256 簽章 64 bytes，ML-DSA-65 簽章要 3,309 bytes。這會影響 TLS 握手封包、憑證鏈長度、晶片的記憶體與匯流排頻寬。</p>
<h4>過渡期策略</h4>
<ul>
<li><b>混合（Hybrid）金鑰交換</b>：同時做 X25519 與 ML-KEM-768，兩者都被破解才會失守。Chrome、Cloudflare、OpenSSH 已經預設使用 X25519MLKEM768。</li>
<li><b>密碼敏捷性（Crypto Agility）</b>：系統設計上讓演算法可以替換，而不是寫死在硬體或協定裡。</li>
<li><b>時程</b>：NIST IR 8547 規劃 2030 年後淘汰、2035 年後不再允許 RSA / ECC 這類量子脆弱的演算法；美國 NSA 的 CNSA 2.0 要求國安系統在 2030 年代前全面改用 ML-KEM-1024、ML-DSA-87。</li>
</ul>
<div class="tip">這一頁的 ML-KEM、ML-DSA、SLH-DSA 都是在你的瀏覽器裡用 JavaScript 從頭實作，並且用 NIST ACVP 官方測試向量驗證過結果完全正確。不過瀏覽器 JavaScript 無法保證常數時間執行，請只用在學習與測試。</div>`,
  el => {
    el.innerHTML = `<p class="note">在你的瀏覽器裡實際執行每個演算法，量測時間並比較金鑰大小。SLH-DSA 的 s 版本很慢，所以基準測試只跑 f 版本。</p>
<div class="btns">${ui.btn('pqBench', '執行基準測試', true)}</div><p class="st" id="pqBenchSt">尚未執行</p><div id="pqBenchOut"></div>`;
    onClick('pqBench', async () => {
      const rows = [], S = (s) => status('pqBenchSt', s);
      for (const n of Object.keys(PQ.mlkem.params)) {
        S(`執行 ${n}…`); await sleep();
        let t = performance.now(); const k = PQ.mlkem.keygen(n); const tk = performance.now() - t;
        t = performance.now(); const e = PQ.mlkem.encaps(n, k.ek); const te = performance.now() - t;
        t = performance.now(); const K = PQ.mlkem.decaps(n, k.dk, e.c); const td = performance.now() - t;
        const z = PQ.mlkem.sizes(n); rows.push([n, 'KEM', tk, te, td, z.ek, z.dk, z.c, PQ.eq(K, e.K)]);
      }
      for (const n of Object.keys(PQ.mldsa.params)) {
        S(`執行 ${n}…`); await sleep();
        let t = performance.now(); const k = PQ.mldsa.keygen(n); const tk = performance.now() - t; const M = utf8('benchmark');
        t = performance.now(); const s = PQ.mldsa.sign(n, k.sk, M); const ts = performance.now() - t;
        t = performance.now(); const v = PQ.mldsa.verify(n, k.pk, M, s); const tv = performance.now() - t;
        const z = PQ.mldsa.sizes(n); rows.push([n, '簽章', tk, ts, tv, z.pk, z.sk, z.sig, v]);
      }
      for (const n of ['SLH-DSA-SHAKE-128f', 'SLH-DSA-SHAKE-192f']) {
        S(`執行 ${n}（約數秒）…`);
        const k = await heavy('slh-keygen', { name: n }), M = utf8('benchmark');
        const s = await heavy('slh-sign', { name: n, sk: k.r.sk, M, det: false }), v = await heavy('slh-verify', { name: n, pk: k.r.pk, M, sig: s.r });
        const z = PQ.slhdsa.sizes(n); rows.push([n, '簽章', k.ms, s.ms, v.ms, z.pk, z.sk, z.sig, v.r]);
      }
      S('完成。第 3、4 欄：KEM 是「封裝 / 解封裝」，簽章是「簽章 / 驗證」。'); $q('pqBenchSt').className = 'st ok';
      $q('pqBenchOut').innerHTML = `<div class="pq-scroll"><table class="pq"><tr><th>演算法</th><th>類型</th><th>產生金鑰</th><th>封裝 / 簽章</th><th>解封裝 / 驗證</th><th>公鑰</th><th>私鑰</th><th>密文 / 簽章</th><th>正確</th></tr>
${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="n">${ms(r[2])}</td><td class="n">${ms(r[3])}</td><td class="n">${ms(r[4])}</td><td class="n">${fmt(r[5])}</td><td class="n">${fmt(r[6])}</td><td class="n">${fmt(r[7])}</td><td>${r[8] ? '<span class="pq-ok">✓</span>' : '<span class="pq-bad">✗</span>'}</td></tr>`).join('')}
<tr><td colspan="9" class="note">對照（傳統演算法，bytes）：X25519 公鑰 32、共享值 32｜ECDSA P-256 公鑰 64、簽章 64｜RSA-2048 公鑰約 256、簽章 256</td></tr></table></div>`;
    });
  });

  // ---------------------------------------------------------------- 2. ML-KEM
  topic('mlkem', '標準演算法', 'ML-KEM', 'Kyber · FIPS 203', `
<p><b>ML-KEM（Module-Lattice-Based Key-Encapsulation Mechanism）</b>是 NIST 選定的後量子<b>金鑰封裝機制</b>，前身是 CRYSTALS-Kyber。它的用途是讓雙方安全地得到同一把 32-byte 的共享金鑰（之後再拿去給 AES-GCM 等對稱加密使用），角色相當於 TLS 裡的 ECDH。</p>
<h4>三個函式</h4>
<ol><li><b>KeyGen</b> → 封裝金鑰 <code>ek</code>（公開）、解封裝金鑰 <code>dk</code>（私密）</li>
<li><b>Encaps(ek)</b> → 共享金鑰 <code>K</code> 與密文 <code>c</code>（傳給對方）</li>
<li><b>Decaps(dk, c)</b> → 同一把共享金鑰 <code>K</code></li></ol>
<h4>核心數學：Module-LWE</h4>
<p>所有運算都在多項式環 <code>R<sub>q</sub> = Z<sub>q</sub>[X]/(X<sup>256</sup>+1)</code>、<code>q = 3329</code> 上進行。公開矩陣 <b>A</b>（k×k 個多項式）由 32-byte 種子 ρ 用 SHAKE128 展開；私鑰 <b>s</b> 和雜訊 <b>e</b> 是係數很小（−η…η）的多項式向量。公鑰是：</p>
<div class="fm">t = A·s + e   (mod q)</div>
<p>從 (A, t) 回推 s 就是 Module-LWE 問題；如果沒有雜訊 e，這只是解線性方程組，加了雜訊之後連量子電腦都沒有已知的有效解法。</p>
<h4>加密與解密的直覺</h4>
<div class="fm">Encrypt: u = Aᵀ·y + e1,   v = tᵀ·y + e2 + ⌈q/2⌉·m
Decrypt: w = v − sᵀ·u = ⌈q/2⌉·m + (eᵀy + e2 − sᵀe1)   ← 小雜訊
         每個係數靠近 0 → 位元 0；靠近 q/2 ≈ 1665 → 位元 1</div>
<p>雜訊夠小就能正確解出 m，解錯的機率在 ML-KEM-768 約 2<sup>−164</sup>。密文會再經過 <b>Compress</b>（只保留高位元，d<sub>u</sub> = 10 或 11、d<sub>v</sub> = 4 或 5 bits）來縮小體積，壓縮誤差也被當成雜訊的一部分。</p>
<h4>Fujisaki–Okamoto（FO）轉換：從 CPA 到 CCA 安全</h4>
<p>上面的 K-PKE 只對被動攻擊安全。ML-KEM 在外面包了一層 FO 轉換：封裝時用 <code>(K, r) = G(m ‖ H(ek))</code> 決定性地產生加密亂數；解封裝時解出 m′ 後<b>重新加密一次</b>，比對算出的 c′ 是否等於收到的 c。若不相同就回傳 <code>K̄ = J(z ‖ c)</code>（<b>隱式拒絕</b>，implicit rejection），攻擊者分辨不出解密失敗，也就無法用竄改密文來探測私鑰。</p>
<h4>參數</h4>
<table class="pq"><tr><th>參數組</th><th>k</th><th>η1</th><th>η2</th><th>du / dv</th><th>ek</th><th>dk</th><th>密文</th><th>安全等級</th></tr>
<tr><td>ML-KEM-512</td><td>2</td><td>3</td><td>2</td><td>10 / 4</td><td class="n">800</td><td class="n">1,632</td><td class="n">768</td><td>1</td></tr>
<tr><td>ML-KEM-768</td><td>3</td><td>2</td><td>2</td><td>10 / 4</td><td class="n">1,184</td><td class="n">2,400</td><td class="n">1,088</td><td>3（建議預設）</td></tr>
<tr><td>ML-KEM-1024</td><td>4</td><td>2</td><td>2</td><td>11 / 5</td><td class="n">1,568</td><td class="n">3,168</td><td class="n">1,568</td><td>5</td></tr></table>
<h4>用到的建構元件（本頁其他主題）</h4>
<p>NTT/INTT 與 Butterfly（多項式乘法）、SHAKE128 + 拒絕取樣（產生 A）、SHAKE256 + CBD（產生 s、e）、SHA3-256/512（H、G）、Compress/Decompress 與 ByteEncode。解封裝最後的比對與選擇必須是<b>常數時間</b>。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.sel('kmP', '參數組', Object.keys(PQ.mlkem.params), 'ML-KEM-768')}</div>
<div class="row">${ui.inp('kmD', '種子 d（32 bytes hex，留空則隨機）')}${ui.inp('kmZ', '種子 z（32 bytes hex，留空則隨機）')}</div>
<div class="btns">${ui.btn('kmGen', '1. 產生金鑰 KeyGen', true)}</div>
${ui.area('kmEk', '封裝金鑰 ek（公開）', '', 3, true)}${ui.area('kmDk', '解封裝金鑰 dk（私密）', '', 3, true)}
${ui.inp('kmM', '訊息 m（32 bytes hex，留空則隨機）')}
<div class="btns">${ui.btn('kmEnc', '2. 封裝 Encaps', true)}${ui.btn('kmDec', '3. 解封裝 Decaps', true)}${ui.btn('kmFlip', '竄改密文 1 bit 後解封裝')}</div>
${ui.area('kmC', '密文 c（可自行修改）', '', 3)}${ui.area('kmK', '共享金鑰 K（封裝端）', '', 1, true)}${ui.area('kmK2', '共享金鑰 K′（解封裝端）', '', 1, true)}
<p class="st" id="kmSt">按 1 → 2 → 3 依序執行</p><div id="kmLog"></div>`;
    let enc = null;
    onClick('kmGen', async () => {
      const n = val('kmP'), d = val('kmD') ? unhex(val('kmD')) : rand(32), z = val('kmZ') ? unhex(val('kmZ')) : rand(32);
      if (d.length !== 32 || z.length !== 32) throw new Error('d、z 都必須是 32 bytes');
      const log = {}, t = performance.now(), k = PQ.mlkem.keygen(n, d, z, log), dt = performance.now() - t;
      setOut('kmD', hex(d)); setOut('kmZ', hex(z)); setOut('kmEk', hex(k.ek)); setOut('kmDk', hex(k.dk)); setOut('kmC', ''); setOut('kmK', ''); setOut('kmK2', ''); enc = null;
      status('kmSt', `KeyGen 完成（${ms(dt)}）：ek ${k.ek.length} bytes、dk ${k.dk.length} bytes`, 'ok');
      $q('kmLog').innerHTML = `<h4 style="margin:10px 0 4px">KeyGen 內部</h4><div class="pq-kv">
<b>ρ（A 的種子）</b><span>${hex(log.rho)}</span><b>σ（雜訊種子）</b><span>${hex(log.sigma)}</span>
<b>s[0] 前 16 個係數</b><span>${head(Array.from(log.s[0], x => centered(x, 3329)))}</span>
<b>e[0] 前 16 個係數</b><span>${head(Array.from(log.e[0], x => centered(x, 3329)))}</span>
<b>Â[0][0]（NTT 域）前 8 個</b><span>${head(log.A[0][0], 8)}</span>
<b>產生 Â 的拒絕取樣</b><span>${fmt(log.stats.tried)} 個 12-bit 候選，拒絕 ${fmt(log.stats.rejected)} 個（${(log.stats.rejected / log.stats.tried * 100).toFixed(1)}%，理論 18.7%）</span></div>`;
    });
    onClick('kmEnc', async () => {
      const n = val('kmP'); if (!val('kmEk')) throw new Error('請先產生金鑰');
      const m = val('kmM') ? unhex(val('kmM')) : rand(32); if (m.length !== 32) throw new Error('m 必須是 32 bytes');
      const log = {}, t = performance.now(); enc = PQ.mlkem.encaps(n, unhex(val('kmEk')), m, log); const dt = performance.now() - t;
      setOut('kmM', hex(m)); setOut('kmC', hex(enc.c)); setOut('kmK', hex(enc.K)); setOut('kmK2', '');
      status('kmSt', `Encaps 完成（${ms(dt)}）：密文 ${enc.c.length} bytes，共享金鑰 32 bytes`, 'ok');
      $q('kmLog').innerHTML = `<h4 style="margin:10px 0 4px">Encaps 內部</h4><div class="pq-kv"><b>μ = Decompress₁(m) 前 16 個</b><span>${head(log.mu)}</span><b>y[0] 前 16 個</b><span>${head(Array.from(log.y[0], x => centered(x, 3329)))}</span><b>v（壓縮前）前 8 個</b><span>${head(log.v, 8)}</span></div>`;
    });
    async function dec(flip) {
      const n = val('kmP'); if (!val('kmDk')) throw new Error('請先產生金鑰');
      let c = unhex(val('kmC')); if (!c.length) throw new Error('請先封裝');
      if (flip) { c = c.slice(); const i = Math.floor(Math.random() * c.length * 8); c[i >> 3] ^= 1 << (i & 7); setOut('kmC', hex(c)); }
      const log = {}, t = performance.now(), K = PQ.mlkem.decaps(n, unhex(val('kmDk')), c, log), dt = performance.now() - t;
      setOut('kmK2', hex(K));
      const same = val('kmK') && val('kmK') === hex(K);
      if (log.reencOk) status('kmSt', `Decaps 完成（${ms(dt)}）：重新加密比對成功，${same ? 'K′ = K ✓ 兩邊得到同一把金鑰' : 'K′ 與上方的 K 不同（密文不是用目前這把 ek 產生的）'}`, same ? 'ok' : 'err');
      else status('kmSt', `Decaps（${ms(dt)}）：重新加密的 c′ ≠ c，觸發<b>隱式拒絕</b>，回傳 K̄ = J(z‖c)。看起來像一把正常的隨機金鑰，攻擊者無從得知解密失敗。`, 'err');
      const w = log.w, dist = Array.from(w, x => Math.min(Math.abs(centered(x, 3329)), Math.abs(centered(x - 1665, 3329))));
      const mx = Math.max(...dist), avg = dist.reduce((a, b) => a + b, 0) / 256;
      $q('kmLog').innerHTML = `<h4 style="margin:10px 0 4px">Decaps 內部：w = v − sᵀu 的雜訊餘裕</h4><p class="note">每個係數離 0 或 1665 的距離就是累積的雜訊；只要小於 832（q/4）就會解對。</p>
<div class="pq-kv"><b>解出的 m′</b><span>${hex(log.m2)}</span><b>最大雜訊</b><span>${mx}（上限 832，佔 ${(mx / 832 * 100).toFixed(1)}%）</span><b>平均雜訊</b><span>${avg.toFixed(1)}</span><b>重新加密比對</b><span>${log.reencOk ? '<span class="pq-ok">c′ = c</span>' : '<span class="pq-bad">c′ ≠ c → 隱式拒絕</span>'}</span></div>`;
    }
    onClick('kmDec', () => dec(false)); onClick('kmFlip', () => dec(true));
  });

  // ---------------------------------------------------------------- 3. ML-DSA
  topic('mldsa', '標準演算法', 'ML-DSA', 'Dilithium · FIPS 204', `
<p><b>ML-DSA（Module-Lattice-Based Digital Signature Algorithm）</b>是 NIST 主要推薦的後量子<b>數位簽章</b>，前身是 CRYSTALS-Dilithium，用來取代 RSA、ECDSA、EdDSA 簽章（憑證、韌體簽章、Secure Boot、軟體更新）。</p>
<h4>結構：Fiat–Shamir with Aborts</h4>
<p>它是一個「交互式身分認證」透過雜湊變成非交互式簽章，並加入<b>拒絕（abort）</b>機制避免洩漏私鑰：</p>
<div class="fm">公鑰：t = A·s1 + s2，拆成 t1（高位，公開）與 t0（低位，放在私鑰）
簽章：
  1. 取遮罩 y（係數在 ±γ1 內的隨機多項式向量）
  2. w = A·y，w1 = HighBits(w)
  3. 挑戰 c = SampleInBall(H(μ ‖ w1))   ← c 只有 τ 個 ±1，其餘為 0
  4. z = y + c·s1
  5. 若 ‖z‖∞ ≥ γ1−β 或 ‖LowBits(w − c·s2)‖∞ ≥ γ2−β → 丟棄，回到 1（重試）
  6. 計算 hint h，輸出 σ = (c̃, z, h)
驗證：w1′ = UseHint(h, A·z − c·t1·2^d)，檢查 H(μ ‖ w1′) = c̃ 且 ‖z‖∞ 夠小</div>
<p>第 5 步的拒絕很關鍵：z = y + c·s1 如果太靠近邊界，它的分佈就會帶有 s1 的資訊；只輸出落在安全範圍內的 z，就能讓 z 的分佈與私鑰無關。平均要重試約 4～5 次（ML-DSA-44 約 4.25 次、65 約 5.1 次、87 約 3.85 次）。</p>
<h4>壓縮技巧</h4>
<ul><li><b>Power2Round</b>：t 只公開高位 t1（每係數 10 bits），讓公鑰變小。</li>
<li><b>HighBits / LowBits / Decompose</b>：以 2γ2 為單位切分係數。</li>
<li><b>Hint</b>：驗證者看不到 t0，用最多 ω 個 hint 位元告訴驗證者哪些係數的進位不同。</li></ul>
<h4>確定性 vs. 對沖（hedged）簽章</h4>
<p>FIPS 204 預設使用 32-byte 隨機數 rnd（hedged），同時混合私鑰 K 與訊息 μ 產生遮罩種子 ρ″ = H(K ‖ rnd ‖ μ)。把 rnd 設成全 0 就是確定性簽章：同一訊息每次簽出一樣的結果。Hedged 版本對故障攻擊與側通道的抵抗力較好。</p>
<h4>Context 與 Pre-hash</h4>
<p>外部介面會把訊息包成 <code>M′ = 0x00 ‖ len(ctx) ‖ ctx ‖ M</code>，context 最多 255 bytes，用來做「領域分隔」，避免同一把金鑰在不同用途的簽章被混用。HashML-DSA 則是先對訊息做雜湊（前綴 0x01）。</p>
<h4>參數</h4>
<table class="pq"><tr><th>參數組</th><th>(k, l)</th><th>η</th><th>τ</th><th>γ1</th><th>公鑰</th><th>私鑰</th><th>簽章</th><th>等級</th></tr>
<tr><td>ML-DSA-44</td><td>(4, 4)</td><td>2</td><td>39</td><td>2¹⁷</td><td class="n">1,312</td><td class="n">2,560</td><td class="n">2,420</td><td>2</td></tr>
<tr><td>ML-DSA-65</td><td>(6, 5)</td><td>4</td><td>49</td><td>2¹⁹</td><td class="n">1,952</td><td class="n">4,032</td><td class="n">3,309</td><td>3</td></tr>
<tr><td>ML-DSA-87</td><td>(8, 7)</td><td>2</td><td>60</td><td>2¹⁹</td><td class="n">2,592</td><td class="n">4,896</td><td class="n">4,627</td><td>5</td></tr></table>
<p>ML-DSA 的模數是 <code>q = 8380417 = 2²³ − 2¹³ + 1</code>，n = 256，可以做完整的 8 層 NTT（ζ = 1753 是 512 次單位根），和 ML-KEM 的 7 層不完整 NTT 不同。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.sel('mdP', '參數組', Object.keys(PQ.mldsa.params), 'ML-DSA-65')}${ui.inp('mdXi', '種子 ξ（32 bytes hex，留空則隨機）')}</div>
<div class="btns">${ui.btn('mdGen', '1. 產生金鑰', true)}</div>
${ui.area('mdPk', '公鑰 pk', '', 3, true)}${ui.area('mdSk', '私鑰 sk', '', 3, true)}
<div class="f"><label for="mdM">訊息</label><textarea id="mdM" rows="2">Hello, post-quantum world!</textarea></div>
<div class="row">${ui.inp('mdCtx', 'context（UTF-8 文字，可留空）')}</div>
<div class="btns" style="align-items:center">${ui.chk('mdHex', '訊息是 hex', false)}${ui.chk('mdDet', '確定性簽章（rnd = 0）', false)}</div>
<div class="btns">${ui.btn('mdSign', '2. 簽章', true)}${ui.btn('mdVer', '3. 驗證', true)}${ui.btn('mdTamper', '改訊息最後一個字再驗證')}</div>
${ui.area('mdSig', '簽章 σ（可自行修改）', '', 4)}
<p class="st" id="mdSt">按 1 → 2 → 3 依序執行</p><div id="mdLog"></div>`;
    const M = () => msgBytes(val('mdM'), $q('mdHex').checked), CTX = () => utf8(val('mdCtx'));
    onClick('mdGen', async () => {
      const n = val('mdP'), xi = val('mdXi') ? unhex(val('mdXi')) : rand(32); if (xi.length !== 32) throw new Error('ξ 必須是 32 bytes');
      const log = {}, t = performance.now(), k = PQ.mldsa.keygen(n, xi, log), dt = performance.now() - t;
      setOut('mdXi', hex(xi)); setOut('mdPk', hex(k.pk)); setOut('mdSk', hex(k.sk)); setOut('mdSig', '');
      status('mdSt', `KeyGen 完成（${ms(dt)}）`, 'ok');
      $q('mdLog').innerHTML = `<h4 style="margin:10px 0 4px">KeyGen 內部</h4><div class="pq-kv"><b>ρ</b><span>${hex(log.rho)}</span>
<b>s1[0] 前 16 個係數</b><span>${head(Array.from(log.s1[0], x => centered(x, PQ.dil.q)))}</span>
<b>t[0] 前 6 個</b><span>${head(log.t[0], 6)}</span><b>t1[0]（高位）前 6 個</b><span>${head(log.t1[0], 6)}</span><b>t0[0]（低位）前 6 個</b><span>${head(log.t0[0], 6)}</span>
<b>ExpandA 拒絕取樣</b><span>${fmt(log.stats.tried)} 個 23-bit 候選，拒絕 ${log.stats.rejected} 個（理論 0.1%）</span></div>`;
    });
    async function verify(tamper) {
      const n = val('mdP'); if (!val('mdPk') || !val('mdSig')) throw new Error('請先產生金鑰並簽章');
      let m = M(); if (tamper) { m = m.slice(); if (!m.length) m = new Uint8Array(1); m[m.length - 1] ^= 1; }
      const log = {}, t = performance.now(), ok = PQ.mldsa.verify(n, unhex(val('mdPk')), m, unhex(val('mdSig')), CTX(), log), dt = performance.now() - t;
      status('mdSt', ok ? `驗證成功 ✓（${ms(dt)}）` : `驗證失敗 ✗（${ms(dt)}）${tamper ? '：訊息只改了 1 個位元' : ''}：${log.why}`, ok ? 'ok' : 'err');
    }
    onClick('mdSign', async () => {
      const n = val('mdP'); if (!val('mdSk')) throw new Error('請先產生金鑰');
      const log = {}, t = performance.now(), s = PQ.mldsa.sign(n, unhex(val('mdSk')), M(), CTX(), $q('mdDet').checked, log), dt = performance.now() - t;
      setOut('mdSig', hex(s));
      status('mdSt', `簽章完成（${ms(dt)}）：${s.length} bytes，共嘗試 ${log.tries} 次`, 'ok');
      $q('mdLog').innerHTML = `<h4 style="margin:10px 0 4px">簽章內部</h4><div class="pq-kv"><b>μ = H(tr ‖ M′)</b><span>${hex(log.mu)}</span>
<b>挑戰多項式 c</b><span>${PQ.mldsa.params[n].tau} 個非零係數（±1），位置：${Array.from(log.c).map((v, i) => v ? i + (v === 1 ? '(+)' : '(−)') : null).filter(Boolean).slice(0, 20).join(' ')}…</span>
<b>拒絕次數</b><span>${log.reasons.length} 次${log.reasons.length ? '：' + log.reasons.join('；') : ''}</span>
<b>‖z‖∞</b><span>${fmt(log.zNorm)}（上限 γ1−β = ${fmt(PQ.mldsa.params[n].g1 - PQ.mldsa.params[n].beta)}）</span><b>hint 個數</b><span>${log.hints}（上限 ω = ${PQ.mldsa.params[n].omega}）</span></div>`;
    });
    onClick('mdVer', () => verify(false)); onClick('mdTamper', () => verify(true));
  });

  // ---------------------------------------------------------------- 4. SLH-DSA
  topic('slhdsa', '標準演算法', 'SLH-DSA', 'SPHINCS+ · FIPS 205', `
<p><b>SLH-DSA（Stateless Hash-Based Digital Signature Algorithm）</b>的前身是 SPHINCS+。它的安全性<b>只依賴雜湊函數</b>（SHA-256 或 SHAKE256）的抗原像與抗第二原像性質，不用任何格或數論假設，是最保守的後量子簽章，常被當成 ML-DSA 的備案，或用在 Root CA、韌體這類長效金鑰。</p>
<h4>由下而上的四層結構</h4>
<ol>
<li><b>WOTS+（Winternitz One-Time Signature）</b>：把訊息切成 w = 16 進位的數字，每個數字 d 對應一條雜湊鏈，簽章是把私鑰沿鏈雜湊 d 次；驗證者再雜湊剩下的 15−d 次得到公鑰。加上 checksum 避免攻擊者「往後推」偽造。一把 WOTS+ 金鑰只能簽一次。</li>
<li><b>XMSS 樹</b>：把 2<sup>h′</sup> 個 WOTS+ 公鑰當葉子建成 Merkle 樹，樹根就是這棵樹的公鑰；簽章附上從葉子到根的認證路徑（auth path）。</li>
<li><b>Hypertree</b>：d 層 XMSS 樹疊起來，上層樹的葉子簽下層樹的根，總共 2<sup>h</sup> 個葉子，最上層的根就是 SLH-DSA 的公鑰 PK.root。</li>
<li><b>FORS（Forest of Random Subsets）</b>：k 棵高度 a 的 Merkle 樹組成的「少次簽章」，真正拿來簽訊息摘要；FORS 的公鑰再由 hypertree 的某片葉子簽起來。</li></ol>
<h4>為什麼叫 Stateless（無狀態）</h4>
<p>早期的 XMSS、LMS 需要記住「用過哪些葉子」，狀態一旦錯誤（例如備份還原）就會重複使用一次性金鑰而被破解。SLH-DSA 用訊息雜湊 <code>H_msg(R, PK, M)</code> 隨機挑選要用哪棵樹、哪片葉子，因為總葉子數極大（2<sup>63</sup>～2<sup>68</sup>）而且 FORS 可容許少量重複，所以不需要記錄任何狀態。</p>
<h4>位址（ADRS）與 tweakable hash</h4>
<p>每次雜湊都帶入 32-byte 的位址結構 ADRS（第幾層、第幾棵樹、哪種用途、第幾條鏈、第幾次雜湊），加上公開種子 PK.seed，讓每個位置的雜湊彼此獨立，避免多目標攻擊。SHAKE 版本：<code>F/H/T = SHAKE256(PK.seed ‖ ADRS ‖ M)</code>。</p>
<h4>s 與 f：體積和速度的取捨</h4>
<table class="pq"><tr><th>參數組</th><th>n</th><th>h / d</th><th>FORS k × a</th><th>公鑰</th><th>簽章</th><th>簽章速度</th></tr>
<tr><td>SLH-DSA-*-128s</td><td>16</td><td>63 / 7</td><td>14 × 12</td><td class="n">32</td><td class="n">7,856</td><td>慢（small）</td></tr>
<tr><td>SLH-DSA-*-128f</td><td>16</td><td>66 / 22</td><td>33 × 6</td><td class="n">32</td><td class="n">17,088</td><td>快（fast）</td></tr>
<tr><td>SLH-DSA-*-192s / f</td><td>24</td><td>63/7、66/22</td><td>17×14、33×8</td><td class="n">48</td><td class="n">16,224 / 35,664</td><td></td></tr>
<tr><td>SLH-DSA-*-256s / f</td><td>32</td><td>64/8、68/17</td><td>22×14、35×9</td><td class="n">64</td><td class="n">29,792 / 49,856</td><td></td></tr></table>
<p>特色是<b>公鑰極小</b>（32～64 bytes）但<b>簽章很大、簽章很慢</b>：128s 一次簽章要上百萬次 SHAKE 運算。硬體加速時幾乎全部的時間都花在 Keccak 上，所以 Keccak 核心的速度與數量決定了效能。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.sel('shP', '參數組（本頁實作 SHAKE 版）', Object.keys(PQ.slhdsa.params), 'SLH-DSA-SHAKE-128f')}</div>
<p class="note" id="shInfo"></p>
<div class="btns">${ui.btn('shGen', '1. 產生金鑰', true)}</div>
${ui.area('shPk', '公鑰 pk = PK.seed ‖ PK.root', '', 1, true)}${ui.area('shSk', '私鑰 sk = SK.seed ‖ SK.prf ‖ PK.seed ‖ PK.root', '', 2, true)}
<div class="f"><label for="shM">訊息</label><textarea id="shM" rows="2">Hash-based signatures only trust the hash.</textarea></div>
<div class="row">${ui.inp('shCtx', 'context（UTF-8 文字，可留空）')}</div>
<div class="btns" style="align-items:center">${ui.chk('shDet', '確定性簽章（opt_rand = PK.seed）', false)}</div>
<div class="btns">${ui.btn('shSign', '2. 簽章', true)}${ui.btn('shVer', '3. 驗證', true)}${ui.btn('shTamper', '改訊息後驗證')}</div>
${ui.area('shSig', '簽章（很長，只顯示前 2,000 個 hex 字元）', '', 3, true)}
<p class="st" id="shSt">按 1 → 2 → 3 依序執行。f 版本約 1～4 秒，s 版本約 20～40 秒（在背景執行，不會卡住畫面）。</p><div id="shLog"></div>`;
    let sig = null;
    const info = () => { const n = val('shP'), P = PQ.slhdsa.params[n], z = PQ.slhdsa.sizes(n), len = 2 * P.n + 3;
      $q('shInfo').innerHTML = `n = ${P.n}、hypertree ${P.d} 層 × 每層高度 ${P.hp}（共 2<sup>${P.h}</sup> 片葉子）、FORS ${P.k} 棵 × 高度 ${P.a}、WOTS+ 鏈數 len = ${len}｜簽章 ${fmt(z.sig)} bytes = R ${P.n} + FORS ${fmt(P.k * (P.a + 1) * P.n)} + HT ${fmt(P.d * (len + P.hp) * P.n)}`; };
    $q('shP').addEventListener('change', () => { info(); setOut('shPk', ''); setOut('shSk', ''); setOut('shSig', ''); sig = null; }); info();
    const M = () => utf8(val('shM')), CTX = () => utf8(val('shCtx'));
    onClick('shGen', async () => {
      status('shSt', '產生金鑰中…'); const n = val('shP'), r = await heavy('slh-keygen', { name: n });
      setOut('shPk', hex(r.r.pk)); setOut('shSk', hex(r.r.sk)); setOut('shSig', ''); sig = null;
      status('shSt', `KeyGen 完成（${ms(r.ms)}）：建了最上層的 XMSS 樹，${fmt(r.log.hashes)} 次 tweakable hash／PRF、${fmt(r.perm)} 次 Keccak-f 置換`, 'ok');
    });
    onClick('shSign', async () => {
      if (!val('shSk')) throw new Error('請先產生金鑰'); status('shSt', '簽章中…（' + (/s$/.test(val('shP')) ? '約 20～40 秒' : '約數秒') + '）');
      const r = await heavy('slh-sign', { name: val('shP'), sk: unhex(val('shSk')), M: M(), ctx: CTX(), det: $q('shDet').checked });
      sig = r.r; setOut('shSig', hex(sig).slice(0, 2000) + (sig.length > 1000 ? '…' : ''));
      $q('shSig_n').textContent = `${fmt(sig.length)} bytes`;
      status('shSt', `簽章完成（${ms(r.ms)}）：${fmt(sig.length)} bytes，${fmt(r.log.hashes)} 次雜湊、${fmt(r.perm)} 次 Keccak-f 置換`, 'ok');
      $q('shLog').innerHTML = `<div class="pq-kv"><b>訊息摘要決定的樹</b><span>idx_tree = ${r.log.idxTree.toString()}</span><b>葉子</b><span>idx_leaf = ${r.log.idxLeaf}</span><b>FORS 摘要 md</b><span>${hex(r.log.md)}</span></div>`;
    });
    async function ver(t) {
      if (!sig) throw new Error('請先簽章'); let m = M(); if (t) { m = m.slice(); m[m.length - 1] ^= 1; }
      status('shSt', '驗證中…'); const r = await heavy('slh-verify', { name: val('shP'), pk: unhex(val('shPk')), M: m, sig, ctx: CTX() });
      status('shSt', r.r ? `驗證成功 ✓（${ms(r.ms)}，${fmt(r.log.hashes)} 次雜湊）` : `驗證失敗 ✗（${ms(r.ms)}）${t ? '：訊息改了 1 個位元，H_msg 選到完全不同的樹與葉子' : ''}`, r.r ? 'ok' : 'err');
    }
    onClick('shVer', () => ver(false)); onClick('shTamper', () => ver(true));
  });

  // ---------------------------------------------------------------- 5. Lattice
  topic('lattice', '數學基礎', 'Lattice-Based Cryptography', '格密碼', `
<p><b>格（lattice）</b>是 n 維空間中，由一組線性獨立的<b>基底向量</b> b<sub>1</sub>…b<sub>n</sub> 的所有整數組合構成的離散點集：</p>
<div class="fm">L(B) = { x1·b1 + x2·b2 + … + xn·bn  |  xi ∈ Z }</div>
<p>同一個格可以有無限多組基底。「好基底」的向量短而且接近正交；「壞基底」的向量又長又幾乎平行。拿著好基底很容易解決格上的問題，拿著壞基底就非常困難，這就是格密碼「陷門」的直覺。</p>
<h4>困難問題</h4>
<ul><li><b>SVP（最短向量問題）</b>：找出格中最短的非零向量。</li>
<li><b>CVP（最近向量問題）</b>：給一個任意點 t，找出最靠近它的格點。在 2 維很簡單，但在數百維時，最好的演算法（BKZ、篩法）需要指數時間，量子電腦也只能提供很小的加速。</li>
<li><b>LWE（Learning With Errors，Regev 2005）</b>：給定很多組 (a<sub>i</sub>, b<sub>i</sub> = ⟨a<sub>i</sub>, s⟩ + e<sub>i</sub> mod q)，e<sub>i</sub> 是小雜訊，求秘密 s。可以證明它至少跟格上的最壞情況問題一樣難。</li>
<li><b>SIS（Short Integer Solution）</b>：找短向量 z 讓 A·z = 0 mod q，是簽章（ML-DSA）偽造難度的基礎。</li></ul>
<h4>從 LWE 到 Module-LWE</h4>
<p>原始 LWE 的公鑰是 n×n 的整數矩陣，太大。<b>Ring-LWE</b> 把向量換成多項式環 Z<sub>q</sub>[X]/(X<sup>n</sup>+1) 的元素，一個多項式就代表一整個「循環」矩陣，體積從 O(n²) 降到 O(n)，乘法還能用 NTT 加速。<b>Module-LWE</b>（ML-KEM、ML-DSA 採用）介於兩者之間：用 k×k 個 256 次多項式的小矩陣，只要改 k（2/3/4）就能調整安全等級，不必換一套多項式運算硬體。</p>
<h4>為什麼量子電腦破解不了</h4>
<p>Shor 演算法依賴「週期性」（群的結構）來找因數或離散對數；格問題的雜訊破壞了這種代數結構，目前已知的量子演算法對一般格問題最多只有多項式等級的加速。</p>
<h4>下方的兩個互動實驗</h4>
<ol><li><b>2 維格與 CVP</b>：切換好壞基底，點擊畫面選目標點，用 Babai 捨入法找最近格點。用壞基底時答案常常錯得很遠，用 Lagrange 約化之後就變準。</li>
<li><b>迷你 LWE 加密</b>：Regev 風格的單一位元加密。把雜訊範圍調大，就會看到解密錯誤，這就是 ML-KEM 參數必須精挑細選的原因。</li></ol>`,
  el => {
    el.innerHTML = `<h4 style="margin:0">實驗 1：2 維格與最近向量問題（CVP）</h4>
<div class="row">${ui.inp('ltB1', 'b1 = (x, y)', '5, 1')}${ui.inp('ltB2', 'b2 = (x, y)', '2, 7')}</div>
<div class="btns">${ui.btn('ltGood', '好基底')}${ui.btn('ltBad', '壞基底（同一個格）')}${ui.btn('ltRed', 'Lagrange 約化')}${ui.btn('ltDraw', '重畫', true)}</div>
<canvas id="ltCv" class="pq-canvas" width="560" height="560"></canvas>
<p class="st" id="ltSt">點畫面任一處當作目標點 t</p>
<h4 style="margin:12px 0 0">實驗 2：迷你 LWE 加密一個位元</h4>
<div class="row">${ui.inp('lwN', '維度 n', '8', 'type="number" min="2" max="64"')}${ui.inp('lwM', '樣本數 m', '24', 'type="number" min="2" max="200"')}${ui.inp('lwQ', '模數 q', '97', 'type="number" min="17"')}${ui.inp('lwE', '雜訊範圍 ±B', '1', 'type="number" min="0"')}</div>
<div class="btns">${ui.btn('lwRun', '加密 0 與 1 各 200 次', true)}</div><pre class="pq-out" id="lwOut">尚未執行</pre>`;
    const cv = $q('ltCv'), g = cv.getContext('2d'); let t = null;
    const vec = id => val(id).split(/[ ,]+/).map(Number);
    const draw = () => {
      const [b1, b2] = [vec('ltB1'), vec('ltB2')], W = cv.width, sc = 18, o = W / 2;
      const css = getComputedStyle(document.body), fg = css.getPropertyValue('--fg'), mut = css.getPropertyValue('--muted'), acc = css.getPropertyValue('--accent'), ok = css.getPropertyValue('--ok'), err = css.getPropertyValue('--err');
      g.clearRect(0, 0, W, W); g.fillStyle = mut;
      for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) { const x = i * b1[0] + j * b2[0], y = i * b1[1] + j * b2[1]; if (Math.abs(x) * sc < o && Math.abs(y) * sc < o) { g.beginPath(); g.arc(o + x * sc, o - y * sc, 2.6, 0, 7); g.fill(); } }
      const arrow = (v, c) => { g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath(); g.moveTo(o, o); g.lineTo(o + v[0] * sc, o - v[1] * sc); g.stroke(); };
      arrow(b1, acc); arrow(b2, acc);
      if (t) {
        const det = b1[0] * b2[1] - b1[1] * b2[0], c1 = Math.round((t[0] * b2[1] - t[1] * b2[0]) / det), c2 = Math.round((b1[0] * t[1] - b1[1] * t[0]) / det);
        const p = [c1 * b1[0] + c2 * b2[0], c1 * b1[1] + c2 * b2[1]];
        let best = null; for (let i = -60; i <= 60; i++) for (let j = -60; j <= 60; j++) { const x = i * b1[0] + j * b2[0], y = i * b1[1] + j * b2[1], d = Math.hypot(x - t[0], y - t[1]); if (!best || d < best.d) best = { x, y, d }; }
        g.fillStyle = err; g.beginPath(); g.arc(o + t[0] * sc, o - t[1] * sc, 5, 0, 7); g.fill();
        g.strokeStyle = ok; g.lineWidth = 2; g.beginPath(); g.arc(o + best.x * sc, o - best.y * sc, 9, 0, 7); g.stroke();
        g.strokeStyle = acc; g.beginPath(); g.arc(o + p[0] * sc, o - p[1] * sc, 13, 0, 7); g.stroke();
        const dp = Math.hypot(p[0] - t[0], p[1] - t[1]), hit = Math.abs(dp - best.d) < 1e-9;
        status('ltSt', `t = (${t[0].toFixed(2)}, ${t[1].toFixed(2)})｜Babai 捨入（藍圈）：(${p[0]}, ${p[1]})，距離 ${dp.toFixed(2)}｜真正最近格點（綠圈）：(${best.x}, ${best.y})，距離 ${best.d.toFixed(2)}｜${hit ? '找對了 ✓' : '找錯了 ✗（基底太差）'}`, hit ? 'ok' : 'err');
      }
      const det = Math.abs(b1[0] * b2[1] - b1[1] * b2[0]), ang = Math.acos((b1[0] * b2[0] + b1[1] * b2[1]) / Math.hypot(...b1) / Math.hypot(...b2)) * 180 / Math.PI;
      g.fillStyle = fg; g.font = '13px monospace'; g.fillText(`det = ${det}  |b1| = ${Math.hypot(...b1).toFixed(2)}  |b2| = ${Math.hypot(...b2).toFixed(2)}  夾角 ${ang.toFixed(1)}°`, 8, 18);
    };
    cv.addEventListener('pointerdown', e => { const r = cv.getBoundingClientRect(), k = cv.width / r.width, sc = 18, o = cv.width / 2; t = [((e.clientX - r.left) * k - o) / sc, (o - (e.clientY - r.top) * k) / sc]; draw(); });
    const setB = (a, b) => { $q('ltB1').value = a.join(', '); $q('ltB2').value = b.join(', '); draw(); };
    onClick('ltGood', () => setB([5, 1], [2, 7]));
    onClick('ltBad', () => setB([5 * 3 + 2 * 1, 1 * 3 + 7 * 1], [5 * 8 + 2 * 3, 1 * 8 + 7 * 3])); // 同一個格：乘上么模矩陣 [[3,1],[8,3]]
    onClick('ltRed', () => { let [a, b] = [vec('ltB1'), vec('ltB2')]; const n2 = v => v[0] * v[0] + v[1] * v[1];
      for (let i = 0; i < 100; i++) { if (n2(a) > n2(b)) [a, b] = [b, a]; const mu = Math.round((a[0] * b[0] + a[1] * b[1]) / n2(a)); if (mu === 0) break; b = [b[0] - mu * a[0], b[1] - mu * a[1]]; }
      setB(a, b); });
    onClick('ltDraw', draw); draw(); document.addEventListener('themechange', () => { if (cv.isConnected) draw(); });
    onClick('lwRun', () => {
      const n = +val('lwN'), m = +val('lwM'), q = +val('lwQ'), B = +val('lwE'), R = k => Math.floor(Math.random() * k);
      const s = Array.from({ length: n }, () => R(q)), A = Array.from({ length: m }, () => Array.from({ length: n }, () => R(q)));
      const e = Array.from({ length: m }, () => R(2 * B + 1) - B), b = A.map((row, i) => PQ.mod(row.reduce((a, x, j) => a + x * s[j], 0) + e[i], q));
      let err = 0, worst = 0; const ex = [];
      for (let trial = 0; trial < 400; trial++) {
        const bit = trial & 1, S = Array.from({ length: m }, () => R(2)); // 隨機挑一部分樣本相加
        const u = Array.from({ length: n }, (_, j) => PQ.mod(S.reduce((a, x, i) => a + x * A[i][j], 0), q));
        const v = PQ.mod(S.reduce((a, x, i) => a + x * b[i], 0) + bit * Math.floor(q / 2), q);
        const d = PQ.mod(v - u.reduce((a, x, j) => a + x * s[j], 0), q), noise = S.reduce((a, x, i) => a + x * e[i], 0);
        const got = Math.min(d, q - d) < q / 4 ? 0 : 1; if (got !== bit) err++; worst = Math.max(worst, Math.abs(noise));
        if (trial < 4) ex.push(`位元 ${bit} → v − ⟨u,s⟩ = ${d}（${got === bit ? '正確' : '錯誤'}，累積雜訊 ${noise}）`);
      }
      $q('lwOut').textContent = `秘密 s = [${s.join(', ')}]\n公鑰：A 是 ${m}×${n} 矩陣，b = A·s + e，e ∈ [−${B}, ${B}]\n\n加密：隨機選一部分樣本相加 u = Σ a_i，v = Σ b_i + 位元·⌊q/2⌋\n解密：v − ⟨u, s⟩ = 位元·⌊q/2⌋ + Σ e_i，靠近 0 判為 0，靠近 q/2 判為 1\n\n${ex.join('\n')}\n…\n400 次中解密錯誤 ${err} 次；最大累積雜訊 ${worst}，安全上限約 q/4 = ${(q / 4).toFixed(1)}\n${err ? '→ 雜訊太大，解密開始出錯。實際方案要讓錯誤率低於 2^−128 以下。' : '→ 雜訊夠小，全部解對。把 ±B 調大試試看。'}`;
    });
  });

  // ---------------------------------------------------------------- 6. Polynomial Ring
  topic('ring', '數學基礎', 'Polynomial Ring', '多項式環 Z_q[X]/(Xⁿ+1)', `
<p>ML-KEM 和 ML-DSA 的基本資料單位不是數字，而是<b>多項式</b>：</p>
<div class="fm">R_q = Z_q[X] / (X^n + 1)      ML-KEM：n = 256, q = 3329      ML-DSA：n = 256, q = 8380417</div>
<p>意思是：</p>
<ul><li>係數都在 0…q−1，每做一次運算就對 q 取餘數（<b>Z<sub>q</sub></b>）。</li>
<li>多項式最高到 X<sup>n−1</sup>；乘出來超過的部分，用 <b>X<sup>n</sup> = −1</b> 折回去，所以叫「<b>負循環</b>（negacyclic）」。例如 n = 4 時 X<sup>5</sup> = X·X<sup>4</sup> = −X。</li></ul>
<h4>為什麼選 X<sup>n</sup>+1</h4>
<ul><li>n 是 2 的冪次時，X<sup>n</sup>+1 是<b>分圓多項式</b>（2n 次分圓多項式），在 Z 上不可約，有良好的代數與安全性質。</li>
<li>對應的乘法是負循環卷積，可以用 NTT 在 O(n log n) 完成，而且不需要補零。</li>
<li>當 q ≡ 1 (mod 2n)，X<sup>n</sup>+1 在 Z<sub>q</sub> 上可以完全拆成一次因式（ML-DSA：8380417 ≡ 1 mod 512）；ML-KEM 的 3329 ≡ 1 mod 256 但不 ≡ 1 mod 512，所以只拆到二次因式（X<sup>2</sup> − γ），這就是 ML-KEM 的「不完整 NTT」。</li></ul>
<h4>一個乘法 = 一個矩陣</h4>
<p>在 R<sub>q</sub> 裡乘上 a(X)，等於乘上一個 n×n 的「負循環矩陣」：每一列是上一列往右旋轉一格、旋轉出去的係數變號。所以一個多項式就代表 n² 個矩陣元素，這就是 Ring/Module-LWE 讓金鑰變小的原因。</p>
<h4>Module：多項式組成的向量與矩陣</h4>
<p>Module-LWE 的 A 是 k×k 個多項式的矩陣、s 是 k 個多項式的向量，運算規則跟一般矩陣一樣，只是每個元素的乘法換成 R<sub>q</sub> 的多項式乘法。</p>
<p>下方計算器可以設定小的 n、q 直接驗算加法、乘法與 X<sup>n</sup> = −1 的折回過程。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.inp('rgN', 'n（多項式次數上限）', '4', 'type="number" min="1" max="64"')}${ui.inp('rgQ', '模數 q', '17', 'type="number" min="2"')}</div>
${ui.inp('rgA', 'a(X) 係數（由低次到高次，逗號分隔）', '1, 2, 3, 4')}${ui.inp('rgB', 'b(X) 係數', '5, 6, 7, 8')}
<div class="btns">${ui.btn('rgRun', '計算', true)}</div><pre class="pq-out" id="rgOut"></pre>`;
    const poly = (c, x = 'X') => { const t = c.map((v, i) => v ? `${v}${i ? x + (i > 1 ? '^' + i : '') : ''}` : '').filter(Boolean); return t.length ? t.join(' + ') : '0'; };
    onClick('rgRun', () => {
      const n = +val('rgN'), q = +val('rgQ'), pad = s => { const a = s.split(/[ ,]+/).filter(Boolean).map(Number); return Array.from({ length: n }, (_, i) => PQ.mod(a[i] || 0, q)); };
      const a = pad(val('rgA')), b = pad(val('rgB')), full = new Array(2 * n - 1).fill(0);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) full[i + j] += a[i] * b[j];
      const neg = new Array(n).fill(0), cyc = new Array(n).fill(0), steps = [];
      full.forEach((v, k) => { if (k < n) { neg[k] += v; cyc[k] += v; } else { neg[k - n] -= v; cyc[k - n] += v; steps.push(`${v}·X^${k} = ${v}·X^${k - n}·X^${n} → −${v}·X^${k - n}`); } });
      const M = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => { const k = r - c; return k >= 0 ? a[k] : PQ.mod(-a[k + n], q); }));
      $q('rgOut').textContent = `a(X) = ${poly(a)}\nb(X) = ${poly(b)}\n\na + b = ${poly(a.map((x, i) => PQ.mod(x + b[i], q)))}\na − b = ${poly(a.map((x, i) => PQ.mod(x - b[i], q)))}\n\n① 一般多項式乘法（還沒折回，${2 * n - 1} 個係數）：\n   ${poly(full)}\n② 用 X^${n} = −1 折回高次項：\n   ${steps.join('\n   ') || '（沒有超過的項）'}\n③ 取 mod ${q}：\n   a·b mod (X^${n}+1) = ${poly(neg.map(v => PQ.mod(v, q)))}   ← 負循環（ML-KEM/ML-DSA 用這個）\n   a·b mod (X^${n}−1) = ${poly(cyc.map(v => PQ.mod(v, q)))}   ← 對照：一般循環卷積\n\n乘上 a(X) 等同於乘上這個負循環矩陣（mod ${q}）：\n${M.map(r => '   [ ' + r.map(v => String(v).padStart(3)).join(' ') + ' ]').join('\n')}\n   · [${b.join(', ')}]ᵀ = [${M.map(r => PQ.mod(r.reduce((s, v, j) => s + v * b[j], 0), q)).join(', ')}]ᵀ`;
    });
    $q('rgRun').click();
  });

  // ---------------------------------------------------------------- 7. Modular Arithmetic
  topic('modular', '數學基礎', 'Modular Arithmetic', '模運算', `
<p><b>模運算</b>就是「只看除以 q 的餘數」。在 Z<sub>q</sub> 裡，加減乘之後都取 mod q，結果永遠落在 0…q−1。PQC 硬體每秒要做上百萬次這種運算，所以「如何又快又常數時間地取餘數」是整個實作的核心。</p>
<h4>基本性質</h4>
<div class="fm">(a + b) mod q,  (a · b) mod q,  a ≡ b (mod q) ⇔ q | (a − b)
模反元素：a·a⁻¹ ≡ 1 (mod q)，q 為質數時對所有 a ≠ 0 都存在（擴展歐幾里得或費馬小定理 a^(q−2)）</div>
<h4>兩種代表元</h4>
<ul><li><b>非負代表元</b> 0…q−1：存放與傳輸時使用。</li>
<li><b>置中代表元（mod±）</b> −(q−1)/2…(q−1)/2：判斷「係數是不是很小」（雜訊、‖z‖∞）時一定要用這個。例如在 q = 3329 下，3328 其實是 −1。</li></ul>
<h4>PQC 用到的兩個質數</h4>
<table class="pq"><tr><th></th><th>ML-KEM</th><th>ML-DSA</th></tr>
<tr><td>q</td><td class="n">3329 = 13·2⁸ + 1</td><td class="n">8380417 = 2²³ − 2¹³ + 1</td></tr>
<tr><td>位元數</td><td>12 bits（係數用 16-bit 存）</td><td>23 bits（係數用 32-bit 存）</td></tr>
<tr><td>單位根</td><td>ζ = 17，256 次單位根</td><td>ζ = 1753，512 次單位根</td></tr>
<tr><td>n⁻¹ / 正規化常數</td><td>128⁻¹ = 3303</td><td>256⁻¹ = 8347681</td></tr>
<tr><td>常用約化法</td><td>Montgomery（R = 2¹⁶）、Barrett</td><td>Montgomery（R = 2³²）、特殊形式約化</td></tr></table>
<h4>單位根（root of unity）</h4>
<p>NTT 需要一個元素 ζ 讓 ζ<sup>m</sup> = 1 且更小的次方都不等於 1（<b>原始 m 次單位根</b>）。這只有在 m | (q−1) 時存在，所以 q 的選擇要讓 q−1 有足夠多的 2 因子：3328 = 2⁸·13，8380416 = 2¹³·1023。</p>
<h4>硬體觀點</h4>
<p>乘法器輸出是 2·log₂q 位元，接著要「約化」回 log₂q 位元。直接用除法器又慢又不是常數時間，所以會用 <b>Montgomery</b> 或 <b>Barrett</b> 約化（見後面兩個主題），或者利用特殊形式的 q（例如 2²³ − 2¹³ + 1）只用移位和加減完成。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.inp('mdA', 'a', '1234')}${ui.inp('mdB2', 'b（指數或第二個運算元）', '17')}${ui.inp('mdQ', '模數 q', '3329')}</div>
<div class="btns">${ui.btn('maRun', '計算', true)}${ui.btn('maK', '套用 ML-KEM（q = 3329, a = 17）')}${ui.btn('maD', '套用 ML-DSA（q = 8380417, a = 1753）')}</div>
<pre class="pq-out" id="maOut"></pre>`;
    const B = BigInt, md = (a, q) => ((a % q) + q) % q;
    const pw = (b, e, q) => { let r = 1n; b = md(b, q); while (e > 0n) { if (e & 1n) r = r * b % q; b = b * b % q; e >>= 1n; } return r; };
    onClick('maRun', () => {
      const a = B(val('mdA')), b = B(val('mdB2')), q = B(val('mdQ')); if (q < 2n) throw new Error('q 必須 ≥ 2');
      let [r0, r1, s0, s1] = [md(a, q), q, 1n, 0n]; const rows = [];
      while (r1 !== 0n) { const k = r0 / r1; rows.push(`  ${r0} = ${k}·${r1} + ${r0 - k * r1}`); [r0, r1] = [r1, r0 - k * r1]; [s0, s1] = [s1, s0 - k * s1]; }
      const inv = r0 === 1n ? md(s0, q) : null;
      let ord = null; const ar = md(a, q);
      if (q < 20000000n && ar !== 0n) { let x = ar; for (let i = 1n; i <= q; i++) { if (x === 1n) { ord = i; break; } x = x * ar % q; } }
      const cen = x => { x = md(x, q); return x > (q - 1n) / 2n ? x - q : x; };
      $q('maOut').textContent = `a mod q = ${md(a, q)}（置中代表元 ${cen(a)}）\nb mod q = ${md(b, q)}（置中代表元 ${cen(b)}）\n\na + b ≡ ${md(a + b, q)}\na − b ≡ ${md(a - b, q)}\na · b ≡ ${md(a * b, q)}   （乘積 ${a * b} 需要 ${(a * b < 0n ? -a * b : a * b).toString(2).length} bits）\na ^ b ≡ ${b >= 0n ? pw(a, b, q) : '—'}\n\n擴展歐幾里得求 a⁻¹ mod q：\n${rows.slice(0, 12).join('\n')}${rows.length > 12 ? '\n  …' : ''}\n  gcd = ${r0}${inv !== null ? `\n  a⁻¹ ≡ ${inv}   檢查：a · a⁻¹ ≡ ${md(a * inv, q)}` : '\n  gcd ≠ 1，沒有反元素'}\n\na 的乘法階（order）：${ord === null ? '（q 太大，略過）' : ord}${ord ? `\n  → a 是原始 ${ord} 次單位根；a^${ord / 2n} ≡ ${pw(a, ord / 2n, q)}${pw(a, ord / 2n, q) === q - 1n ? '（= −1，可用於負循環 NTT）' : ''}` : ''}\n費馬小定理：a^(q−1) ≡ ${pw(a, q - 1n, q)}${pw(a, q - 1n, q) === 1n ? '（= 1，q 很可能是質數）' : '（≠ 1，q 不是質數）'}`;
    });
    onClick('maK', () => { $q('mdA').value = 17; $q('mdB2').value = 128; $q('mdQ').value = 3329; $q('maRun').click(); });
    onClick('maD', () => { $q('mdA').value = 1753; $q('mdB2').value = 256; $q('mdQ').value = 8380417; $q('maRun').click(); });
    $q('maRun').click();
  });

  // ---------------------------------------------------------------- 8. NTT / INTT
  topic('ntt', '快速運算', 'NTT / INTT', 'Number Theoretic Transform', `
<p><b>NTT（數論轉換）</b>是 FFT 在有限體 Z<sub>q</sub> 上的版本：把多項式從「係數表示」轉到「在單位根上的取值」表示。轉換後，原本 O(n²) 的多項式乘法變成逐點相乘（O(n)），整體乘法降到 <b>O(n log n)</b>。ML-KEM、ML-DSA 的運算量大部分都在 NTT 上。</p>
<h4>負循環 NTT</h4>
<p>要在 Z<sub>q</sub>[X]/(X<sup>n</sup>+1) 裡相乘，需要原始 2n 次單位根 ψ（ψ<sup>n</sup> = −1）。NTT 的每一層把一個模數拆成兩個：</p>
<div class="fm">X^(2m) − ζ²  =  (X^m − ζ)(X^m + ζ)       ← 中國剩餘定理（CRT）
f mod (X^m − ζ) = f_low + ζ·f_high
f mod (X^m + ζ) = f_low − ζ·f_high      ← 這正是一個 butterfly</div>
<p>從 X<sup>256</sup>+1 = X<sup>256</sup> − ζ<sup>128</sup> 開始，每層把每一塊對半拆，log₂n 層之後就拆成 n 個一次式（ML-DSA，8 層）。</p>
<h4>ML-KEM 的「不完整」NTT</h4>
<p>q = 3329 只有 256 次單位根（沒有 512 次），所以只做 <b>7 層</b>，停在 128 個二次式 X² − γ<sub>i</sub>（γ<sub>i</sub> = 17<sup>2·BitRev₇(i)+1</sup>）。最後的乘法是 128 組「一次多項式相乘再 mod (X² − γ)」（BaseCaseMultiply），每組 5 次乘法。</p>
<h4>位元反轉順序</h4>
<p>Cooley–Tukey 式的就地（in-place）NTT 輸入是正常順序、輸出是位元反轉（bit-reversed）順序；INTT 用 Gentleman–Sande 把順序還原。標準直接定義 NTT 的結果就是位元反轉順序，所以兩邊都不需要額外的重排步驟，硬體也省下重排電路。旋轉因子表 zetas[i] = ζ<sup>BitRev₇(i)</sup> 也是照這個順序存放，讓硬體可以循序讀取。</p>
<h4>INTT</h4>
<p>反轉換把每個 butterfly 反過來做，最後乘上 n⁻¹（ML-KEM 7 層所以乘 128⁻¹ = 3303；ML-DSA 乘 256⁻¹ = 8347681）。實作上常把這個常數併進 Montgomery 因子一起乘。</p>
<h4>運算量（每次 NTT）</h4>
<table class="pq"><tr><th></th><th>層數</th><th>每層 butterfly</th><th>總 butterfly</th><th>模乘次數</th></tr>
<tr><td>ML-KEM</td><td>7</td><td>128</td><td class="n">896</td><td class="n">896</td></tr>
<tr><td>ML-DSA</td><td>8</td><td>128</td><td class="n">1,024</td><td class="n">1,024</td></tr>
<tr><td>直接相乘（對照）</td><td>—</td><td>—</td><td>—</td><td class="n">65,536</td></tr></table>`,
  el => {
    el.innerHTML = `<h4 style="margin:0">ML-KEM NTT（n = 256, q = 3329）</h4>
<div class="row">${ui.sel('ntIn', '輸入多項式', [['x', 'f(X) = X'], ['one', 'f(X) = 1'], ['ramp', 'f = 0, 1, 2, …, 255'], ['rand', '隨機'], ['custom', '自訂（逗號分隔）']], 'x')}</div>
${ui.inp('ntCustom', '自訂係數（不足 256 個補 0）', '1, 2, 3')}
<div class="btns">${ui.btn('ntRun', 'NTT → INTT', true)}${ui.btn('ntZ', '顯示 zetas 表')}</div><pre class="pq-out" id="ntOut"></pre>
<h4 style="margin:12px 0 0">完整步驟追蹤：迷你負循環 NTT（n = 8, q = 17, ψ = 3）</h4>
${ui.inp('ntSmall', '8 個係數', '1, 2, 3, 4, 5, 6, 7, 8')}
<div class="btns">${ui.btn('ntSm', '逐步計算', true)}</div><pre class="pq-out" id="ntSmOut"></pre>`;
    onClick('ntRun', () => {
      let f; const k = val('ntIn');
      if (k === 'x') { f = new Array(256).fill(0); f[1] = 1; } else if (k === 'one') { f = new Array(256).fill(0); f[0] = 1; }
      else if (k === 'ramp') f = Array.from({ length: 256 }, (_, i) => i); else if (k === 'rand') f = Array.from({ length: 256 }, () => Math.floor(Math.random() * 3329));
      else { const a = val('ntCustom').split(/[ ,]+/).filter(Boolean).map(Number); f = Array.from({ length: 256 }, (_, i) => PQ.mod(a[i] || 0, 3329)); }
      const tr = [], tr2 = [], t0 = performance.now(), F = PQ.kyber.ntt(f, tr), t1 = performance.now(), g = PQ.kyber.intt(F, tr2), t2 = performance.now();
      const same = g.every((x, i) => x === f[i]);
      $q('ntOut').textContent = `輸入 f（前 16 個）：${head(f)}\n\n` + tr.map((s, i) => `第 ${i + 1} 層（len = ${s.len}，${256 / (2 * s.len)} 組 × ${s.len} 個 butterfly）\n  ${head(s.f, 12)}`).join('\n') +
        `\n\nNTT 結果 f̂（位元反轉順序，前 16 個）：${head(F)}\n  解讀：f̂[2i], f̂[2i+1] = f mod (X² − γ_i)，γ_0 = ${PQ.kyber.gammas[0]}、γ_1 = ${PQ.kyber.gammas[1]}\n\nINTT(f̂)（前 16 個）：${head(g)}\n乘上 128⁻¹ = 3303 後${same ? '與輸入完全相同 ✓' : '與輸入不同 ✗'}\n耗時：NTT ${ms(t1 - t0)}、INTT ${ms(t2 - t1)}（各 896 個 butterfly）`;
    });
    onClick('ntZ', () => { $q('ntOut').textContent = `zetas[i] = 17^BitRev₇(i) mod 3329，i = 0…127（NTT 依序使用 zetas[1…127]）\n\n` + Array.from({ length: 16 }, (_, r) => PQ.kyber.zetas.slice(r * 8, r * 8 + 8).map(v => String(v).padStart(5)).join(' ')).join('\n') + `\n\nγ_i = 17^(2·BitRev₇(i)+1)（BaseCaseMultiply 用），前 8 個：${PQ.kyber.gammas.slice(0, 8).join(', ')}`; });
    onClick('ntSm', () => {
      const q = 17, n = 8, psi = 3, a = val('ntSmall').split(/[ ,]+/).filter(Boolean).map(Number); const f = Array.from({ length: n }, (_, i) => PQ.mod(a[i] || 0, q));
      const z = Array.from({ length: n }, (_, i) => PQ.powmod(psi, PQ.brv(i, 3), q)), out = [`ψ = 3 是 mod 17 的原始 16 次單位根（3^8 ≡ ${PQ.powmod(3, 8, 17)} = −1）`, `zetas = ψ^BitRev₃(i) = [${z.join(', ')}]`, `輸入：[${f.join(', ')}]`, ''];
      let w = f.slice(), m = 0;
      for (let len = n / 2; len >= 1; len >>= 1) {
        out.push(`— len = ${len} —`);
        for (let st = 0; st < n; st += 2 * len) { const zz = z[++m]; for (let j = st; j < st + len; j++) { const t = zz * w[j + len] % q, A = w[j], Bv = w[j + len]; w[j + len] = PQ.mod(A - t, q); w[j] = (A + t) % q; out.push(`  butterfly(${j}, ${j + len})：ζ = ${zz}，t = ζ·${Bv} = ${t}，(${A} + ${t}, ${A} − ${t}) → (${w[j]}, ${w[j + len]})`); } }
        out.push(`  結果：[${w.join(', ')}]`);
      }
      const direct = Array.from({ length: n }, (_, i) => { const r = PQ.powmod(psi, 2 * PQ.brv(i, 3) + 1, q); let s = 0; for (let k = n - 1; k >= 0; k--) s = (s * r + f[k]) % q; return s; });
      out.push('', `驗證：f 在 ψ^(2·BitRev(i)+1) 的取值 = [${direct.join(', ')}] ${direct.every((v, i) => v === w[i]) ? '✓ 與 NTT 結果相同' : '✗'}`, '（NTT 結果的第 i 項，就是 f 在 X^8 + 1 第 i 個根上的值）');
      $q('ntSmOut').textContent = out.join('\n');
    });
    $q('ntRun').click(); $q('ntSm').click();
  });

  // ---------------------------------------------------------------- 9. Butterfly
  topic('butterfly', '快速運算', 'Butterfly Unit', '蝴蝶運算單元', `
<p><b>Butterfly（蝴蝶運算）</b>是 NTT 的最小運算單位：讀兩個係數、乘一個旋轉因子 ζ、輸出兩個係數。因為資料流程圖長得像蝴蝶翅膀而得名。NTT 加速器的核心就是一個或多個 <b>Butterfly Unit（BFU）</b>。</p>
<h4>兩種形式</h4>
<div class="fm">Cooley–Tukey（CT，用於 NTT，先乘後加減）：
  a′ = a + ζ·b
  b′ = a − ζ·b

Gentleman–Sande（GS，用於 INTT，先加減後乘）：
  a′ = a + b
  b′ = (a − b)·ζ</div>
<p>兩者都是 <b>1 個模乘 + 1 個模加 + 1 個模減</b>。CT 正向、GS 逆向可以互相抵消，讓 NTT 輸出的位元反轉順序被 INTT 自動還原。</p>
<h4>硬體架構</h4>
<ul><li><b>模乘器</b>：12×12（ML-KEM）或 23×23（ML-DSA）位元乘法器，接 Montgomery 或 Barrett 約化，是面積與關鍵路徑最大的部分，通常切成好幾級 pipeline。</li>
<li><b>模加 / 模減</b>：加完後若 ≥ q 就減 q（或減完 &lt; 0 就加 q），用一個比較器加多工器完成。</li>
<li><b>可重組（unified）BFU</b>：用多工器切換 CT / GS 資料路徑，同一顆硬體同時支援 NTT 與 INTT，甚至也能做 BaseCaseMultiply 與逐點乘法。</li>
<li><b>多模數支援</b>：同時支援 ML-KEM 與 ML-DSA 的晶片，會設計 24 位元的乘法器並讓約化電路可選 q。</li></ul>
<h4>吞吐量估算</h4>
<p>每層 n/2 個 butterfly，若有 P 個 BFU 而且每個時脈都能吃一組資料，一次 ML-KEM NTT 約需 <code>7 × 128 / P</code> 個時脈（另加 pipeline 填充時間）。P 增加時瓶頸會轉到記憶體頻寬（每個時脈要讀寫 4P 個係數），這就是記憶體分組（memory banking）要解決的問題。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.sel('bfMode', '模式', [['ct', 'Cooley–Tukey（NTT）'], ['gs', 'Gentleman–Sande（INTT）']], 'ct')}${ui.inp('bfQ', 'q', '3329')}</div>
<div class="row">${ui.inp('bfA', 'a', '1000')}${ui.inp('bfB', 'b', '2000')}${ui.inp('bfZ', 'ζ', '17')}</div>
<div class="btns">${ui.btn('bfRun', '計算', true)}${ui.btn('bfInv', '把輸出餵進反向 butterfly')}</div>
<div id="bfSvg"></div><pre class="pq-out" id="bfOut"></pre>`;
    let last = null;
    const run = (mode, a, b, z, q) => {
      const md = x => PQ.mod(x, q); let A, B, steps;
      if (mode === 'ct') { const t = md(z * b); A = md(a + t); B = md(a - t); steps = `t = ζ·b mod q = ${z}·${b} mod ${q} = ${t}\na′ = a + t = ${a} + ${t} ≡ ${A}\nb′ = a − t = ${a} − ${t} ≡ ${B}`; }
      else { const s = md(a + b), d = md(a - b); A = s; B = md(d * z); steps = `a′ = a + b = ${a} + ${b} ≡ ${A}\nd = a − b ≡ ${d}\nb′ = d·ζ = ${d}·${z} ≡ ${B}`; }
      last = { mode, A, B, z, q, a, b };
      const L = mode === 'ct' ? 'ζ·' : '', R = mode === 'gs' ? '·ζ' : '';
      $q('bfSvg').innerHTML = `<svg class="pq-svg" viewBox="0 0 520 170" width="100%" style="max-width:560px"><text x="8" y="44">a = ${a}</text><text x="8" y="134">b = ${b}</text>
<line x1="110" y1="40" x2="220" y2="40"/><line x1="110" y1="130" x2="220" y2="130"/><line x1="220" y1="40" x2="330" y2="130"/><line x1="220" y1="130" x2="330" y2="40"/><line x1="220" y1="40" x2="330" y2="40"/><line x1="220" y1="130" x2="330" y2="130"/>
${mode === 'ct' ? '<rect x="140" y="112" width="56" height="36" rx="6"/><text x="150" y="135">×ζ</text>' : '<rect x="360" y="112" width="56" height="36" rx="6"/><text x="370" y="135">×ζ</text>'}
<circle cx="330" cy="40" r="13"/><text x="324" y="45">+</text><circle cx="330" cy="130" r="13"/><text x="324" y="135">−</text>
<line x1="343" y1="40" x2="430" y2="40"/><line x1="343" y1="130" x2="${mode === 'gs' ? 360 : 430}" y2="130"/>${mode === 'gs' ? '<line x1="416" y1="130" x2="430" y2="130"/>' : ''}
<text x="436" y="44">a′ = ${A}</text><text x="436" y="134">b′ = ${B}</text><text class="mut" x="150" y="166">ζ = ${z}，q = ${q}</text></svg>`;
      $q('bfOut').textContent = `${mode === 'ct' ? 'Cooley–Tukey' : 'Gentleman–Sande'}：(a, b) → (a ${L ? '+ ζ·b' : '+ b'}, ${mode === 'ct' ? 'a − ζ·b' : '(a − b)·ζ'})\n${steps}`;
    };
    onClick('bfRun', () => run(val('bfMode'), +val('bfA'), +val('bfB'), +val('bfZ'), +val('bfQ')));
    onClick('bfInv', () => {
      if (!last) return; const { mode, A, B, z, q } = last;
      if (mode === 'ct') { // 反向：GS 用 ζ⁻¹，再乘 2⁻¹
        const zi = PQ.powmod(z, q - 2, q), h = PQ.powmod(2, q - 2, q), s = PQ.mod(A + B, q), d = PQ.mod((A - B) * zi, q);
        $q('bfOut').textContent += `\n\n反向（GS，用 ζ⁻¹ = ${zi}）：\n  a + b = ${A} + ${B} ≡ ${s}，(a − b)·ζ⁻¹ ≡ ${d}\n  再乘 2⁻¹ = ${h}：(${PQ.mod(s * h, q)}, ${PQ.mod(d * h, q)})  ← 還原成原本的 (a, b) = (${last.a}, ${last.b})\n  （完整 INTT 會把每層的 2⁻¹ 合併成最後一次乘 n⁻¹）`;
      } else $q('bfOut').textContent += '\n\n先切到 CT 模式再試反向。';
    });
    $q('bfRun').click();
  });

  // ---------------------------------------------------------------- 10. Polynomial Multiplier
  topic('polymul', '快速運算', 'Polynomial Multiplier', '多項式乘法器', `
<p>Module-LWE 方案裡最主要的運算是 <b>R<sub>q</sub> 上的多項式乘法</b>：ML-KEM-768 的一次封裝就要算 A<sup>T</sup>·y 與 t<sup>T</sup>·y，共 12 次 256 次多項式乘法。乘法器的設計直接決定了加速器的面積與速度。</p>
<h4>方法比較</h4>
<table class="pq"><tr><th>方法</th><th>複雜度</th><th>n = 256 時的模乘數</th><th>特點</th></tr>
<tr><td>Schoolbook（直接卷積）</td><td>O(n²)</td><td class="n">65,536</td><td>最簡單、任何 q 都能用；適合 Saber 這類 q = 2ᵏ 的方案（不能用 NTT）</td></tr>
<tr><td>Karatsuba / Toom-Cook</td><td>O(n^1.58) / O(n^1.46)</td><td class="n">約 6,500～10,000</td><td>遞迴拆半，適合非 NTT 友善的模數</td></tr>
<tr><td><b>NTT</b></td><td>O(n log n)</td><td class="n">3 次轉換 ≈ 2,700 + 逐點 640</td><td>ML-KEM、ML-DSA 的標準做法；轉換後的結果可以重複使用</td></tr></table>
<h4>NTT 的「轉換一次、用很多次」</h4>
<p>標準直接把 Â、t̂、ŝ 這些值<b>存在 NTT 域</b>，例如 ML-KEM 的公鑰 t̂ 和 Â 本來就是 NTT 域的值。一次矩陣-向量乘法 A·y 只需要對 y 的 k 個多項式做 NTT、k² 次逐點乘、累加後做 k 次 INTT，而不是 k² 次完整乘法。</p>
<div class="fm">ML-KEM 的乘法：c = INTT( Σ_j  Â[i][j] ∘ NTT(y[j]) )
∘ = BaseCaseMultiply：128 組 (a0 + a1·X)(b0 + b1·X) mod (X² − γ)
    c0 = a0·b0 + a1·b1·γ,  c1 = a0·b1 + a1·b0         （5 次模乘，用 Karatsuba 技巧可降成 4 次）</div>
<h4>硬體設計重點</h4>
<ul><li><b>共用 BFU</b>：NTT、INTT、BaseCaseMultiply 都在同一組 butterfly 單元上分時執行，只切換資料路徑。</li>
<li><b>累加</b>：矩陣乘法的 Σ 可以在逐點乘時直接累加（multiply-accumulate），省去中間結果的寫回。</li>
<li><b>延遲約化（lazy reduction）</b>：累加時先不取 mod，等最後再一次約化，省下約化電路的次數，但要確保中間值不溢位。</li>
<li><b>即時取樣</b>：Â 的元素由 SHAKE128 + 拒絕取樣串流產生，邊產生邊乘，不必把整個矩陣存起來。</li></ul>`,
  el => {
    el.innerHTML = `<p class="note">對兩個隨機的 ML-KEM 多項式（n = 256, q = 3329）分別用 schoolbook 和 NTT 相乘，比較結果與運算量。</p>
<div class="btns">${ui.btn('pmRun', '執行比較', true)}${ui.btn('pmMat', '模擬 ML-KEM-768 的 Aᵀ·y')}</div><div id="pmOut"></div>`;
    onClick('pmRun', () => {
      const q = 3329, R = () => Array.from({ length: 256 }, () => Math.floor(Math.random() * q)), a = R(), b = R();
      let t = performance.now(); const c = new Array(256).fill(0); let mul = 0;
      for (let i = 0; i < 256; i++) for (let j = 0; j < 256; j++) { const p = a[i] * b[j]; mul++; if (i + j < 256) c[i + j] += p; else c[i + j - 256] -= p; }
      const cs = c.map(x => PQ.mod(x, q)), t1 = performance.now() - t;
      t = performance.now(); const cn = PQ.kyber.intt(PQ.kyber.mulNTT(PQ.kyber.ntt(a), PQ.kyber.ntt(b))), t2 = performance.now() - t;
      const same = cs.every((x, i) => x === cn[i]), nttMul = 3 * 896 + 128 * 5 + 256;
      $q('pmOut').innerHTML = `<table class="pq"><tr><th>方法</th><th>模乘次數</th><th>JS 耗時</th></tr><tr><td>Schoolbook 負循環卷積</td><td class="n">${fmt(mul)}</td><td class="n">${ms(t1)}</td></tr><tr><td>NTT ×2 → BaseCaseMultiply → INTT</td><td class="n">${fmt(nttMul)}</td><td class="n">${ms(t2)}</td></tr></table>
${bars([['直接', mul], ['NTT', nttMul, 'win']], mul)}<p class="st ${same ? 'ok' : 'err'}">${same ? '兩種方法結果完全相同 ✓' : '結果不同 ✗'}；前 8 個係數：${head(cn, 8)}</p><p class="note">NTT 的模乘次數 = 3 次轉換 × 896 + 128 組 BaseCaseMultiply × 5 + INTT 結尾乘 3303 × 256。</p>`;
    });
    onClick('pmMat', () => {
      const k = 3; PQ.resetCtr(); const t = performance.now(); PQ.mlkem.encaps('ML-KEM-768', PQ.mlkem.keygen('ML-KEM-768').ek); const dt = performance.now() - t, c = PQ.ctr;
      $q('pmOut').innerHTML = `<p class="note">實際執行一次 ML-KEM-768 Encaps（${ms(dt)}），計數器結果：</p><table class="pq"><tr><th>運算</th><th>次數</th><th>說明</th></tr>
<tr><td>NTT</td><td class="n">${c.ntt}</td><td>y 的 ${k} 個多項式（公鑰 t̂ 與 Â 已在 NTT 域）</td></tr><tr><td>INTT</td><td class="n">${c.intt}</td><td>u 的 ${k} 個 + v 的 1 個</td></tr>
<tr><td>BaseCaseMultiply 組數</td><td class="n">${fmt(c.basemul)}</td><td>${k}×${k}（Aᵀ·y）+ ${k}（tᵀ·y）= ${k * k + k} 次多項式逐點乘 × 128 組</td></tr>
<tr><td>SampleNTT（產生 Â 的元素）</td><td class="n">${c.sampleNTT}</td><td>${k * k} 個多項式（Encaps 要重新展開 Â）</td></tr><tr><td>CBD 取樣</td><td class="n">${c.cbd}</td><td>y、e1（各 ${k} 個）與 e2</td></tr>
<tr><td>Keccak-f 置換</td><td class="n">${PQ.permCount}</td><td>SHAKE128/256、SHA3-256/512 全部加總</td></tr></table>
<p class="note">若改成 schoolbook，${k * k + k} 次多項式乘法需要 ${fmt((k * k + k) * 65536)} 次模乘；NTT 版本約 ${fmt((c.ntt + c.intt) * 896 + c.basemul * 5)} 次。</p>`;
    });
    $q('pmRun').click();
  });

  // ---------------------------------------------------------------- 11. Montgomery
  topic('montgomery', '快速運算', 'Montgomery Multiplication', 'Montgomery 模乘', `
<p><b>Montgomery 約化</b>把「除以 q 取餘數」換成「乘法、取低位、右移」，完全不需要除法器，而且很容易做成常數時間，是 ML-KEM / ML-DSA 參考實作與大多數硬體採用的方法。</p>
<h4>原理</h4>
<p>選 R = 2<sup>k</sup> &gt; q（ML-KEM：R = 2¹⁶；ML-DSA：R = 2³²），預先算好 q′ = −q⁻¹ mod R（或 q⁻¹ mod R）。對任意 a（|a| &lt; q·R）：</p>
<div class="fm">MontgomeryReduce(a):
  t = (a · q⁻¹) mod R             ← 只取低 k 位元（截斷，免費）
  u = (a − t·q) / R               ← a − t·q 的低 k 位元必為 0，所以除以 R 就是右移 k 位
  回傳 u ≡ a · R⁻¹ (mod q)，且 −q &lt; u &lt; q</div>
<p>結果多了一個 R⁻¹ 因子。解法是讓資料都放在 <b>Montgomery 域</b>（ã = a·R mod q）：ã·b̃ 經約化得到 (a·b)·R mod q，仍在 Montgomery 域，所以連續乘法不會累積額外因子；只在進出時各轉換一次。</p>
<h4>PQC 裡的技巧</h4>
<ul><li><b>旋轉因子預先乘 R</b>：zetas 表直接存 ζ·R mod q，NTT 裡每次 fqmul(ζ̃, b) 的結果自動是正常域的 ζ·b，資料本身不需要轉換。</li>
<li><b>INTT 的 n⁻¹ 合併</b>：最後乘的常數改成 n⁻¹·R² mod q（ML-KEM 參考實作的 f = 1441），一次乘法同時完成正規化與域轉換。</li>
<li><b>ML-KEM 參考實作</b>：<code>QINV = −3327</code>（q⁻¹ mod 2¹⁶ = 62209，視為帶號 16 位元），輸入 32 位元、輸出 16 位元。</li>
<li><b>硬體</b>：需要兩個乘法器（a·q⁻¹ 只需低半、t·q 只需高半），可以做成 2～3 級 pipeline；R 是 2 的冪次，所以取模與除法都只是接線。</li></ul>
<h4>與 Barrett 的比較</h4>
<p>Montgomery 的乘法器較窄、最適合「連續很多乘法」的 NTT；Barrett 不改變數值的域，適合偶爾一次的約化（例如加法累加之後）。很多實作兩者並用。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.sel('mtP', '參數', [['k', 'ML-KEM：q = 3329, R = 2¹⁶'], ['d', 'ML-DSA：q = 8380417, R = 2³²']], 'k')}${ui.inp('mtA', 'a', '1234')}${ui.inp('mtB', 'b', '2345')}</div>
<div class="btns">${ui.btn('mtRun', '計算', true)}${ui.btn('mtAll', '隨機測試 100,000 組')}</div><pre class="pq-out" id="mtOut"></pre>`;
    const P = p => p === 'k' ? { q: 3329n, k: 16n } : { q: 8380417n, k: 32n };
    const md = (a, m) => ((a % m) + m) % m;
    const inv = (a, m) => { let [r0, r1, s0, s1] = [md(a, m), m, 1n, 0n]; while (r1) { const k = r0 / r1; [r0, r1] = [r1, r0 - k * r1]; [s0, s1] = [s1, s0 - k * s1]; } return md(s0, m); };
    const sgn = (x, k) => { const R = 1n << k; x = md(x, R); return x >= R / 2n ? x - R : x; };
    function reduce(a, p) { const { q, k } = P(p), R = 1n << k, qi = sgn(inv(q, R), k), t = sgn(a * qi, k), u = (a - t * q) >> k; return { qi, t, u, R }; }
    onClick('mtRun', () => {
      const p = val('mtP'), { q, k } = P(p), R = 1n << k, a = BigInt(val('mtA')), b = BigInt(val('mtB')), Rm = md(R, q), R2 = md(R * R, q);
      const prod = a * b, r = reduce(prod, p), Rinv = inv(R, q);
      const am = reduce(a * R2, p).u, bm = reduce(b * R2, p).u, cm = reduce(am * bm, p).u, c = reduce(cm, p).u;
      $q('mtOut').textContent = `q = ${q}，R = 2^${k} = ${R}\nq⁻¹ mod R（帶號）= ${r.qi}     R mod q = ${Rm}     R² mod q = ${R2}     R⁻¹ mod q = ${Rinv}\n\n① 一次約化：MontgomeryReduce(a·b)\n   a·b = ${prod}\n   t = (a·b · q⁻¹) mod R（帶號） = ${r.t}\n   a·b − t·q = ${prod - r.t * q}   ← 低 ${k} 位元都是 0：${md(prod - r.t * q, R) === 0n ? '✓' : '✗'}\n   u = (a·b − t·q) / R = ${r.u}（範圍 −q < u < q）\n   檢查：u ≡ a·b·R⁻¹ (mod q)？ ${md(r.u, q)} vs ${md(prod * Rinv, q)} ${md(r.u - prod * Rinv, q) === 0n ? '✓' : '✗'}\n\n② 在 Montgomery 域連續相乘\n   ã = Reduce(a·R²) = ${am}（= a·R mod q = ${md(a * R, q)}，${md(am - a * R, q) === 0n ? '一致' : '不一致'}）\n   b̃ = ${bm}\n   Reduce(ã·b̃) = ${cm}  ← 仍在 Montgomery 域（= a·b·R）\n   轉回一般域 Reduce(…·1) = ${md(c, q)}\n   直接算 a·b mod q = ${md(prod, q)} ${md(c - prod, q) === 0n ? '✓' : '✗'}`;
    });
    onClick('mtAll', () => {
      const p = val('mtP'), { q, k } = P(p), R = 1n << k, Rinv = inv(R, q); let bad = 0, maxAbs = 0n;
      for (let i = 0; i < 100000; i++) { const a = BigInt(Math.floor(Math.random() * Number(q))) * BigInt(Math.floor(Math.random() * Number(q))) * (Math.random() < .5 ? -1n : 1n); const u = reduce(a, p).u; if (md(u - a * Rinv, q) !== 0n) bad++; const ab = u < 0n ? -u : u; if (ab > maxAbs) maxAbs = ab; }
      $q('mtOut').textContent = `100,000 組隨機 a（|a| < q²）：${bad ? bad + ' 組錯誤 ✗' : '全部正確 ✓'}\n輸出最大絕對值 ${maxAbs}（應 < q = ${q}）`;
    });
    $q('mtRun').click();
  });

  // ---------------------------------------------------------------- 12. Barrett
  topic('barrett', '快速運算', 'Barrett Reduction', 'Barrett 約化', `
<p><b>Barrett 約化</b>用「乘以預先算好的 1/q 近似值」來估計商數，再把多出來的部分減掉，同樣不需要除法器，而且結果直接是正常域的值，不像 Montgomery 會多一個 R⁻¹。</p>
<h4>原理</h4>
<div class="fm">預先計算：m = ⌊2^k / q⌋        （把 1/q 放大成整數）
約化 a：
  t = ⌊a · m / 2^k⌋                ← 估計商數 ⌊a/q⌋，最多少 1～2
  r = a − t·q                       ← 0 ≤ r < 2q（或 3q）
  若 r ≥ q 則 r −= q                ← 一兩次條件減法（硬體用比較器 + 多工器）</div>
<h4>ML-KEM 參考實作的版本</h4>
<div class="fm">int16_t barrett_reduce(int16_t a) {
  const int16_t v = ((1 &lt;&lt; 26) + KYBER_Q/2) / KYBER_Q;   // = 20159
  int16_t t = ((int32_t)v*a + (1 &lt;&lt; 25)) &gt;&gt; 26;          // 四捨五入的商
  t *= KYBER_Q;
  return a - t;                                            // 置中：−(q−1)/2 … (q−1)/2
}</div>
<p>因為用四捨五入估商，結果直接落在置中範圍，不需要條件減法，對所有 16 位元輸入都正確（下方可以窮舉驗證全部 65,536 個值）。</p>
<h4>何時用 Barrett</h4>
<ul><li>NTT 的加法分支：好幾層加法之後係數可能接近 16 位元上限，插入一次 Barrett 拉回範圍。</li>
<li>INTT 中段、多項式相加之後、壓縮/編碼之前的最終約化。</li>
<li>硬體：乘法器寬度 ≈ log₂a + k 位元，因為 q 是常數，可以把「乘 m」與「乘 q」化簡成幾個移位加法（例如 3329 = 2¹¹ + 2¹⁰ + 2⁸ + 1），省下乘法器面積。</li></ul>
<h4>常數時間</h4>
<p>最後的「若 r ≥ q 則減 q」不能寫成 if，要寫成：<code>r -= q; r += (r &gt;&gt; 31) &amp; q;</code>（減完若變負，右移得到全 1 遮罩，再把 q 加回來），整個過程沒有分支。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.inp('brA', 'a（ML-KEM 版：−32768 … 32767）', '30000')}</div>
<div class="btns">${ui.btn('brRun', 'ML-KEM barrett_reduce', true)}${ui.btn('brAll', '窮舉驗證全部 16 位元輸入')}</div><pre class="pq-out" id="brOut"></pre>
<h4 style="margin:10px 0 0">一般 Barrett（任意 q、k）</h4>
<div class="row">${ui.inp('brQ', 'q', '8380417')}${ui.inp('brK', 'k（2^k，需 ≥ 2·log₂q）', '48')}${ui.inp('brX', 'a（< q²）', '70000000000000')}</div>
<div class="btns">${ui.btn('brGen', '計算', true)}</div><pre class="pq-out" id="brOut2"></pre>`;
    const bar = a => { const v = 20159, t = Math.floor((v * a + (1 << 25)) / 2 ** 26); return { t, r: a - t * 3329 }; };
    onClick('brRun', () => { const a = +val('brA'); if (a < -32768 || a > 32767) throw new Error('a 必須是 16 位元帶號整數'); const { t, r } = bar(a);
      $q('brOut').textContent = `v = ((1<<26) + q/2) / q = 20159\nv·a + 2^25 = ${20159 * a + 2 ** 25}\nt = (v·a + 2^25) >> 26 = ${t}     ← 估計的商（a/q = ${(a / 3329).toFixed(4)}）\nt·q = ${t * 3329}\nr = a − t·q = ${r}\n\n檢查：r ≡ a (mod q)？ ${PQ.mod(r - a, 3329) === 0 ? '✓' : '✗'}   置中範圍 [−1664, 1664]？ ${Math.abs(r) <= 1664 ? '✓' : '✗'}`; });
    onClick('brAll', () => { let bad = 0, lo = 1e9, hi = -1e9; for (let a = -32768; a <= 32767; a++) { const { r } = bar(a); if (PQ.mod(r - a, 3329)) bad++; lo = Math.min(lo, r); hi = Math.max(hi, r); }
      $q('brOut').textContent = `窮舉 65,536 個輸入：${bad ? bad + ' 個錯誤 ✗' : '全部同餘正確 ✓'}\n輸出範圍：${lo} … ${hi}（理論 −1664 … 1664）`; });
    onClick('brGen', () => { const q = BigInt(val('brQ')), k = BigInt(val('brK')), a = BigInt(val('brX')), m = (1n << k) / q, t = (a * m) >> k; let r = a - t * q, sub = 0;
      const rows = []; while (r >= q) { r -= q; sub++; }
      rows.push(`m = ⌊2^${k} / q⌋ = ${m}`, `t = ⌊a·m / 2^${k}⌋ = ${t}（真正的商 ⌊a/q⌋ = ${a / q}，差 ${a / q - t}）`, `a − t·q = ${a - t * q}`, `條件減法 ${sub} 次 → r = ${r}`, `檢查 a mod q = ${a % q} ${r === a % q ? '✓' : '✗'}`);
      $q('brOut2').textContent = rows.join('\n'); });
    $q('brRun').click(); $q('brGen').click();
  });

  // ---------------------------------------------------------------- 13. Keccak / SHAKE
  topic('keccak', '雜湊與取樣', 'Keccak / SHAKE', 'SHA-3 · FIPS 202', `
<p><b>Keccak</b> 是 SHA-3 標準（FIPS 202）的核心，採用<b>海綿結構（sponge construction）</b>。三個 PQC 標準全部依賴它：ML-KEM 與 ML-DSA 用它產生矩陣、雜訊與雜湊；SLH-DSA 的 SHAKE 版本更是<b>每一步</b>都是 SHAKE256。實測上 Keccak 常常佔 PQC 運算時間的 50% 以上，所以硬體加速器幾乎一定會放 Keccak 核心。</p>
<h4>狀態與置換 Keccak-f[1600]</h4>
<p>狀態是 1600 位元，排成 5×5 個 64 位元的 lane。每次置換做 24 輪，每輪 5 步：</p>
<table class="pq"><tr><th>步驟</th><th>做什麼</th><th>作用</th></tr>
<tr><td>θ（theta）</td><td>每個 lane XOR 左右兩欄的同位元（其中一欄旋轉 1 位）</td><td>擴散：每個位元影響 11 個位元</td></tr>
<tr><td>ρ（rho）</td><td>25 個 lane 各自旋轉固定位數</td><td>lane 內的擴散</td></tr>
<tr><td>π（pi）</td><td>lane 換位置：(x, y) → (y, 2x+3y)</td><td>lane 之間的擴散</td></tr>
<tr><td>χ（chi）</td><td>a ⊕ (¬b ∧ c)，每列 5 個 lane</td><td>唯一的非線性步驟（相當於 S-box）</td></tr>
<tr><td>ι（iota）</td><td>lane[0,0] XOR 該輪的常數</td><td>打破各輪對稱性</td></tr></table>
<h4>海綿結構</h4>
<div class="fm">狀態 = r（rate，可讀寫）+ c（capacity，隱藏）= 1600 bits
吸收（absorb）：每 r 位元的輸入 XOR 進狀態，接著做一次 Keccak-f
填充：pad10*1，最前面加 domain 位元（SHA3 = 0x06、SHAKE = 0x1F）
擠出（squeeze）：讀出 r 位元，不夠就再做一次 Keccak-f，可無限輸出（XOF）</div>
<table class="pq"><tr><th>函數</th><th>rate（bytes）</th><th>安全強度</th><th>PQC 中的用途</th></tr>
<tr><td>SHA3-256</td><td class="n">136</td><td>128</td><td>ML-KEM 的 H（ek 雜湊）</td></tr>
<tr><td>SHA3-512</td><td class="n">72</td><td>256</td><td>ML-KEM 的 G（產生 K 與 r）</td></tr>
<tr><td>SHAKE128</td><td class="n">168</td><td>128</td><td>展開矩陣 A（SampleNTT、RejNTTPoly）</td></tr>
<tr><td>SHAKE256</td><td class="n">136</td><td>256</td><td>PRF、CBD 雜訊、ML-DSA 的 H、SLH-DSA 全部</td></tr></table>
<h4>硬體實作</h4>
<ul><li>一輪 = 純組合邏輯（XOR、AND、NOT、接線旋轉），沒有查表，非常適合硬體與常數時間實作。</li>
<li><b>每時脈 1 輪</b> → 24 時脈完成一次置換；也可以展開成每時脈 2、4 輪換取速度，或摺疊成 64/32 位元資料路徑換取面積。</li>
<li>ML-KEM 需要很多「短訊息、長輸出」的 SHAKE，SLH-DSA 需要極大量「短訊息、短輸出」的 SHAKE256，所以常會放多顆 Keccak 核心平行運算。</li></ul>`,
  el => {
    el.innerHTML = `<div class="row">${ui.sel('kcF', '函數', ['SHA3-256', 'SHA3-512', 'SHAKE128', 'SHAKE256'], 'SHAKE128')}${ui.inp('kcL', '輸出長度（bytes，只對 SHAKE 有效）', '64', 'type="number" min="1" max="4096"')}</div>
<div class="f"><label for="kcIn">輸入</label><textarea id="kcIn" rows="2">abc</textarea></div>
<div class="btns" style="align-items:center">${ui.chk('kcHex', '輸入是 hex', false)}${ui.btn('kcRun', '計算雜湊', true)}</div>
${ui.area('kcOut', '輸出', '', 2, true)}<p class="st" id="kcSt"></p>
<h4 style="margin:10px 0 0">觀察第一次 Keccak-f 置換的內部狀態</h4>
<div class="row">${ui.inp('kcR', '第幾輪（0–23）', '0', 'type="number" min="0" max="23"')}${ui.sel('kcS', '步驟', ['吸收後（置換前）', 'θ', 'ρ', 'π', 'χ', 'ι'], 'θ')}</div>
<div class="btns">${ui.btn('kcTr', '顯示狀態', true)}</div><p class="note" id="kcTrNote"></p><div class="pq-state" id="kcState"></div>`;
    const input = () => msgBytes(val('kcIn'), $q('kcHex').checked);
    onClick('kcRun', () => {
      const f = val('kcF'), m = input(), L = +val('kcL'); PQ.resetCtr();
      const o = f === 'SHA3-256' ? PQ.sha3_256(m) : f === 'SHA3-512' ? PQ.sha3_512(m) : f === 'SHAKE128' ? PQ.shake128(m, L) : PQ.shake256(m, L);
      setOut('kcOut', hex(o)); status('kcSt', `${f}：輸入 ${m.length} bytes → 輸出 ${o.length} bytes，共執行 ${PQ.permCount} 次 Keccak-f[1600]`, 'ok');
    });
    onClick('kcTr', () => {
      const f = val('kcF'), m = input(), rate = { 'SHA3-256': 136, 'SHA3-512': 72, SHAKE128: 168, SHAKE256: 136 }[f], ds = f.startsWith('SHA3') ? 0x06 : 0x1f;
      const blk = new Uint8Array(200), first = m.slice(0, rate); blk.set(first);
      if (m.length < rate) { blk[m.length] ^= ds; blk[rate - 1] ^= 0x80; }
      const lanes = Array.from({ length: 25 }, (_, i) => { let v = 0n; for (let b = 7; b >= 0; b--) v = (v << 8n) | BigInt(blk[i * 8 + b]); return v; });
      const r = Math.min(23, Math.max(0, +val('kcR'))), step = val('kcS');
      const tr = step === '吸收後（置換前）' ? null : PQ.keccakTrace(lanes, r + 1);
      const order = ['θ', 'ρ', 'π', 'χ', 'ι'], idx = tr ? r * 5 + order.indexOf(step) : -1;
      const cur = tr ? tr[idx].A : lanes, prev = idx > 0 ? tr[idx - 1].A : lanes;
      $q('kcTrNote').textContent = `${f} 的第一個區塊（${m.length < rate ? '已含填充 ' + (ds === 6 ? '0x06' : '0x1F') + '…0x80' : '前 ' + rate + ' bytes'}），rate = ${rate} bytes = ${rate / 8} 個 lane。下面是 5×5 lane（y 由上到下、x 由左到右），綠色表示這一步有改變的 lane。`;
      const grid = []; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { const i = x + 5 * y; grid.push(`<div class="${cur[i] !== prev[i] ? 'c' : ''}" title="lane[${x},${y}]">${cur[i].toString(16).padStart(16, '0')}</div>`); }
      $q('kcState').innerHTML = grid.join('');
    });
    $q('kcRun').click(); $q('kcTr').click();
  });

  // ---------------------------------------------------------------- 14. CBD
  topic('cbd', '雜湊與取樣', 'CBD Sampling', '中心二項分佈取樣', `
<p>LWE 的安全性來自<b>小雜訊</b>：私鑰 s、雜訊 e 的係數必須小、而且分佈要對。理論上最理想的是離散高斯分佈，但高斯取樣需要浮點運算或大表格，很難做到常數時間。ML-KEM 改用 <b>CBD（Centered Binomial Distribution，中心二項分佈）</b>，只要計算位元數就能產生近似高斯的雜訊。</p>
<h4>做法</h4>
<div class="fm">取 2η 個隨機位元 a1…aη, b1…bη
係數 = (a1 + … + aη) − (b1 + … + bη)        範圍 −η … η

η = 2：取值 −2, −1, 0, 1, 2，機率 1/16, 4/16, 6/16, 4/16, 1/16
η = 3：取值 −3…3，機率 1, 6, 15, 20, 15, 6, 1（/64）
變異數 = η/2</div>
<p>隨機位元來自 <code>PRF<sub>η</sub>(σ, N) = SHAKE256(σ ‖ N, 64·η bytes)</code>：每個多項式需要 256 × 2η 位元，σ 是 32-byte 種子，N 是每次加 1 的計數器，確保每個多項式的雜訊都不同。</p>
<h4>參數</h4>
<ul><li>ML-KEM-512：η<sub>1</sub> = 3（s、e、y）、η<sub>2</sub> = 2（e1、e2）。k 只有 2，所以用較大的雜訊補足安全強度。</li>
<li>ML-KEM-768/1024：η<sub>1</sub> = η<sub>2</sub> = 2。</li>
<li>ML-DSA 不用 CBD，而是用拒絕取樣產生 [−η, η] 的<b>均勻</b>分佈（RejBoundedPoly）。</li></ul>
<h4>為什麼適合硬體與常數時間</h4>
<ul><li>只需要「數 1 的個數」（popcount）和一次減法，沒有分支、沒有查表、沒有浮點。</li>
<li>每個係數固定消耗 2η 位元，輸出速度固定，不像拒絕取樣會變動。</li>
<li>硬體可以從 Keccak 輸出串流直接接一個 popcount 加減法電路，每時脈產生好幾個係數。</li></ul>`,
  el => {
    el.innerHTML = `<div class="row">${ui.sel('cbE', 'η', [['2', 'η = 2（ML-KEM-768/1024）'], ['3', 'η = 3（ML-KEM-512 的 η1）']], '2')}${ui.inp('cbS', '種子 σ（32 bytes hex，留空則隨機）')}${ui.inp('cbN', '計數器 N', '0', 'type="number" min="0" max="255"')}</div>
<div class="btns">${ui.btn('cbRun', '取樣一個多項式', true)}${ui.btn('cbMany', '取樣 100 個多項式看分佈')}</div><div id="cbOut"></div>`;
    const theory = eta => { const o = {}; for (let v = -eta; v <= eta; v++) { let c = 0; for (let x = 0; x <= eta; x++) { const y = x - v; if (y < 0 || y > eta) continue; c += binom(eta, x) * binom(eta, y); } o[v] = c / 4 ** eta; } return o; };
    const binom = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
    const show = (vals, eta, extra) => {
      const h = hist(vals, -eta, eta), th = theory(eta), N = vals.length, mean = vals.reduce((a, b) => a + b, 0) / N, vr = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / N;
      $q('cbOut').innerHTML = extra + `<h4 style="margin:10px 0 4px">${fmt(N)} 個係數的分佈（藍 = 實測、灰 = 理論）</h4>` + Object.keys(h).map(v => `<div class="pq-bar"><b>${v}</b><i style="width:${h[v] / N * 140}%"></i><span>${(h[v] / N * 100).toFixed(1)}%</span></div><div class="pq-bar"><b></b><i class="alt" style="width:${th[v] * 140}%"></i><span class="note">${(th[v] * 100).toFixed(1)}%</span></div>`).join('') + `<p class="note">平均 ${mean.toFixed(3)}（理論 0），變異數 ${vr.toFixed(3)}（理論 η/2 = ${eta / 2}）</p>`;
    };
    onClick('cbRun', () => {
      const eta = +val('cbE'), s = val('cbS') ? unhex(val('cbS')) : rand(32), N = +val('cbN'); setOut('cbS', hex(s));
      const B = PQ.shake256(PQ.cat(s, [N]), 64 * eta), f = Array.from(PQ.kyber.cbd(B, eta), x => centered(x, 3329));
      const bit = i => (B[i >> 3] >> (i & 7)) & 1, rows = [];
      for (let i = 0; i < 6; i++) { const a = [], b = []; for (let j = 0; j < eta; j++) { a.push(bit(2 * i * eta + j)); b.push(bit(2 * i * eta + eta + j)); } rows.push(`f[${i}]：a = ${a.join('')}（${a.reduce((x, y) => x + y)}）− b = ${b.join('')}（${b.reduce((x, y) => x + y)}）= ${f[i]}`); }
      show(f, eta, `<pre class="pq-out">PRF = SHAKE256(σ ‖ ${N}) 輸出 ${64 * eta} bytes，前 16 bytes：${hex(B.slice(0, 16))}\n每個係數用 ${2 * eta} 個位元：\n${rows.join('\n')}\n…\n全部 256 個係數：${f.join(' ')}</pre>`);
    });
    onClick('cbMany', () => { const eta = +val('cbE'), v = []; for (let i = 0; i < 100; i++) v.push(...Array.from(PQ.kyber.cbd(rand(64 * eta), eta), x => centered(x, 3329))); show(v, eta, ''); });
    $q('cbRun').click();
  });

  // ---------------------------------------------------------------- 15. Rejection Sampling
  topic('reject', '雜湊與取樣', 'Rejection Sampling', '拒絕取樣', `
<p><b>拒絕取樣</b>的想法很簡單：先產生一個比較容易產生的候選值，<b>不符合條件就丟掉重來</b>，最後留下的值就會精確符合想要的分佈。PQC 在三個地方用到它，目的各不相同。</p>
<h4>1. 均勻取樣 Z<sub>q</sub>：SampleNTT（ML-KEM）、RejNTTPoly（ML-DSA）</h4>
<div class="fm">ML-KEM：每 3 bytes → 兩個 12-bit 候選 d1, d2 ∈ [0, 4095]，只接受 &lt; 3329 的值
        接受率 3329/4096 = 81.3%，每個多項式平均需要約 315 個候選（約 473 bytes）
ML-DSA：每 3 bytes → 一個 23-bit 候選，只接受 &lt; 8380417
        接受率 8380417/2²³ = 99.9%</div>
<p>直接把 12 位元的值取 mod 3329 會讓小的數字出現機率比較高（模數偏差），所以必須用拒絕取樣才能得到<b>完全均勻</b>的係數。矩陣 Â 的每個元素都這樣從 SHAKE128 串流產生。</p>
<h4>2. 有界均勻取樣：RejBoundedPoly（ML-DSA 的 s1、s2）</h4>
<p>每個 4 位元半位元組：η = 2 時接受 0…14 再取 mod 5（得到 −2…2），η = 4 時接受 0…8（得到 −4…4）。</p>
<h4>3. 簽章的拒絕（Fiat–Shamir with Aborts，ML-DSA）</h4>
<p>這是最重要、也最有安全意義的一種：簽章候選 z = y + c·s1 若太靠近邊界就整組丟掉重算。被拒絕的次數平均 3.85～5.1 次，而且與私鑰無關；如果拒絕的<b>原因或時間</b>洩漏出去，就可能形成側通道。</p>
<h4>時間與常數時間的問題</h4>
<ul><li>拒絕取樣的執行時間會變動。對 SampleNTT 沒有關係，因為輸入 ρ 是公開的；但對秘密值的拒絕取樣，執行時間不能透露秘密資訊。</li>
<li>硬體通常讓 SHAKE 一直輸出、取樣器用 FIFO 接收並丟棄不合格的值，下游的 NTT/乘法器只看到穩定的係數串流。</li>
<li>設計時要考慮最壞情況：理論上可能需要很多個 SHAKE 區塊，實作會預留足夠的緩衝或允許多次擠出。</li></ul>`,
  el => {
    el.innerHTML = `<h4 style="margin:0">SampleNTT：從 SHAKE128(ρ ‖ j ‖ i) 產生 ML-KEM 矩陣 Â[i][j]</h4>
<div class="row">${ui.inp('rjR', 'ρ（32 bytes hex，留空則隨機）')}${ui.inp('rjI', 'i', '0', 'type="number" min="0" max="3"')}${ui.inp('rjJ', 'j', '0', 'type="number" min="0" max="3"')}</div>
<div class="btns">${ui.btn('rjRun', '取樣', true)}</div><div id="rjOut"></div>
<h4 style="margin:12px 0 0">ML-DSA 簽章重試次數分佈</h4>
<div class="row">${ui.sel('rjP', '參數組', Object.keys(PQ.mldsa.params), 'ML-DSA-44')}${ui.inp('rjK', '簽幾次', '40', 'type="number" min="5" max="400"')}</div>
<div class="btns">${ui.btn('rjSig', '執行', true)}</div><div id="rjSigOut"></div>`;
    onClick('rjRun', () => {
      const rho = val('rjR') ? unhex(val('rjR')) : rand(32), i = +val('rjI'), j = +val('rjJ'); setOut('rjR', hex(rho));
      const x = new PQ.Keccak(168, 0x1f).update(PQ.cat(rho, [j, i])), cells = []; let acc = 0, tried = 0, rej = 0;
      while (acc < 256) { const C = x.read(3), d = [C[0] + 256 * (C[1] & 15), (C[1] >> 4) + 16 * C[2]]; for (const v of d) { if (acc >= 256) break; tried++; const ok = v < 3329; if (ok) acc++; else rej++; if (cells.length < 120) cells.push(`<span class="${ok ? 'y' : 'n'}">${v}</span>`); } }
      const ref = PQ.kyber.sampleNTT(PQ.cat(rho, [j, i]));
      $q('rjOut').innerHTML = `<p class="note">前 120 個候選（綠 = 接受、紅 = ≥ 3329 被拒絕）：</p><div class="pq-cells">${cells.join('')}</div>
<div class="pq-kv" style="margin-top:8px"><b>總候選數</b><span>${tried}（消耗 ${Math.ceil(tried / 2) * 3} bytes ≈ ${Math.ceil(Math.ceil(tried / 2) * 3 / 168)} 個 SHAKE128 區塊）</span><b>拒絕</b><span>${rej}（${(rej / tried * 100).toFixed(1)}%，理論 18.7%）</span><b>Â[${i}][${j}] 前 12 個</b><span>${head(ref, 12)}</span></div>`;
    });
    onClick('rjSig', async () => {
      const n = val('rjP'), K = +val('rjK'), k = PQ.mldsa.keygen(n), tries = []; let reasons = {};
      for (let t = 0; t < K; t++) { const log = {}; PQ.mldsa.sign(n, k.sk, rand(16), undefined, false, log); tries.push(log.tries); for (const r of log.reasons) { const key = r.replace(/=.*?(≥|>)/, ' $1').replace(/[0-9]+/g, ''); reasons[key] = (reasons[key] || 0) + 1; } if (t % 10 === 9) { status('rjSt', `已簽 ${t + 1} 次…`); await sleep(); } }
      const h = {}; for (const v of tries) h[v] = (h[v] || 0) + 1; const mx = Math.max(...Object.values(h)), avg = tries.reduce((a, b) => a + b, 0) / K;
      const exp = { 'ML-DSA-44': 4.25, 'ML-DSA-65': 5.1, 'ML-DSA-87': 3.85 }[n];
      $q('rjSigOut').innerHTML = `<p class="st ok" id="rjSt">平均每個簽章嘗試 ${avg.toFixed(2)} 次（FIPS 204 預期約 ${exp} 次）</p>` + bars(Object.keys(h).sort((a, b) => a - b).map(v => [v + ' 次', h[v]]), mx) +
        `<p class="note">拒絕原因統計：${Object.entries(reasons).map(([r, c]) => `${esc(r)}：${c}`).join('；') || '無'}</p>`;
    });
    $q('rjRun').click();
  });

  // ---------------------------------------------------------------- 16. HW Accelerator
  topic('hwacc', '硬體設計', 'PQC Hardware Accelerator', 'PQC 硬體加速器', `
<p>PQC 在高階 CPU 上已經夠快，但在 <b>IoT、智慧卡、TPM、HSM、網通晶片、手機 SoC 的安全子系統</b>上，軟體實作往往太慢、太耗電，也很難抵抗側通道攻擊，因此需要專用的<b>硬體加速器</b>。</p>
<h4>典型架構</h4>
<div class="fm">┌──────── 控制器（FSM / 微碼 / 小型 RISC-V）────────┐
│  指令：NTT、INTT、PWM、ADD、SAMPLE、HASH、ENCODE…    │
└────┬───────────────┬──────────────────┬────────────┘
     │               │                  │
 Keccak 核心     多項式運算單元      取樣器 / 編碼器
 (SHAKE/SHA3)    P 個 Butterfly     CBD、拒絕取樣、
     │           + 模約化電路       Compress、BitPack
     └──────── 多組記憶體（Memory Banks）+ 位址產生器 ────────┘
                         │
                   匯流排介面（AXI / APB）</div>
<h4>設計取捨</h4>
<ul><li><b>軟硬體分工</b>：最常見的是只加速 NTT/多項式乘法與 Keccak（約佔 80～90% 時間），其餘交給 CPU；完整加速器則把整個 KeyGen/Encaps/Sign 都做在硬體裡，私鑰不離開加速器。</li>
<li><b>統一架構</b>：同一套 BFU 同時支援 ML-KEM（q = 3329、12 bits）與 ML-DSA（q = 8380417、23 bits），乘法器做成 24 bits、約化電路可切換。</li>
<li><b>平行度 P</b>：P 個 butterfly 讓 NTT 快 P 倍，但記憶體要能每時脈提供 2P 個讀取與 2P 個寫入。</li>
<li><b>Keccak 吞吐量</b>：ML-KEM 的 Â 展開與 ML-DSA 的 ExpandA 需要大量 SHAKE128 輸出，Keccak 常常變成瓶頸；SLH-DSA 則幾乎全部是 Keccak。</li>
<li><b>安全對策</b>：遮罩（masking）、隨機化運算順序（shuffling）、常數時間控制流程、故障偵測（重算或驗證），會增加面積與延遲。</li></ul>
<h4>常見效能指標</h4>
<p>面積（LUT/FF/DSP/BRAM 或 kGE）、最高頻率、每次運算的時脈數（cycles）、面積-時間乘積（ATP）、每次運算能耗。下方工具會<b>實際執行</b>演算法並計數各種運算，再依你設定的硬體參數估算時脈數。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.sel('hwA', '演算法 / 運算', ['ML-KEM-512 KeyGen', 'ML-KEM-768 KeyGen', 'ML-KEM-768 Encaps', 'ML-KEM-768 Decaps', 'ML-KEM-1024 Encaps', 'ML-DSA-44 Sign', 'ML-DSA-65 Sign', 'ML-DSA-87 Sign', 'ML-DSA-65 Verify'], 'ML-KEM-768 Encaps')}</div>
<div class="row">${ui.inp('hwP', 'Butterfly 數 P', '2', 'type="number" min="1" max="64"')}${ui.inp('hwD', 'BFU pipeline 深度', '4', 'type="number" min="1" max="20"')}${ui.inp('hwK', 'Keccak 每次置換時脈', '24', 'type="number" min="1" max="200"')}${ui.inp('hwKc', 'Keccak 核心數', '1', 'type="number" min="1" max="8"')}${ui.inp('hwF', '時脈 MHz', '200', 'type="number" min="1"')}</div>
<div class="btns">${ui.chk('hwOv', 'Keccak 與多項式運算可重疊執行', true)}${ui.btn('hwRun', '執行並估算', true)}</div><div id="hwOut"></div>`;
    onClick('hwRun', async () => {
      const [name, op] = val('hwA').split(' '), P = +val('hwP'), D = +val('hwD'), K = +val('hwK'), Kc = +val('hwKc'), F = +val('hwF');
      let pre = null; if (name.startsWith('ML-KEM')) { pre = PQ.mlkem.keygen(name); } else { pre = PQ.mldsa.keygen(name); }
      let pre2 = null; if (op === 'Decaps') pre2 = PQ.mlkem.encaps(name, pre.ek); if (op === 'Verify') pre2 = PQ.mldsa.sign(name, pre.sk, utf8('hw'));
      PQ.resetCtr(); const t = performance.now(); let log = {};
      if (op === 'KeyGen') PQ.mlkem.keygen(name); else if (op === 'Encaps') PQ.mlkem.encaps(name, pre.ek); else if (op === 'Decaps') PQ.mlkem.decaps(name, pre.dk, pre2.c);
      else if (op === 'Sign') PQ.mldsa.sign(name, pre.sk, utf8('hw'), undefined, false, log); else PQ.mldsa.verify(name, pre.pk, utf8('hw'), pre2);
      const js = performance.now() - t, c = { ...PQ.ctr }, perm = PQ.permCount;
      const layers = name.startsWith('ML-KEM') ? 7 : 8, nttCyc = Math.ceil(layers * 128 / P) + D * layers, pw = name.startsWith('ML-KEM') ? Math.ceil(c.basemul * 2 / P) : Math.ceil(c.pointwise / (2 * P));
      const polyCyc = (c.ntt + c.intt) * nttCyc + pw + D, hashCyc = Math.ceil(perm * K / Kc), total = $q('hwOv').checked ? Math.max(polyCyc, hashCyc) + Math.round(0.1 * Math.min(polyCyc, hashCyc)) : polyCyc + hashCyc;
      $q('hwOut').innerHTML = `<table class="pq"><tr><th>實際計數（JS 執行 ${ms(js)}${log.tries ? `，簽章嘗試 ${log.tries} 次` : ''}）</th><th>次數</th><th>估算時脈</th></tr>
<tr><td>NTT</td><td class="n">${c.ntt}</td><td class="n" rowspan="2">${fmt((c.ntt + c.intt) * nttCyc)}（每次約 ${fmt(nttCyc)}）</td></tr><tr><td>INTT</td><td class="n">${c.intt}</td></tr>
<tr><td>${name.startsWith('ML-KEM') ? 'BaseCaseMultiply 組數' : '逐點乘法（係數）'}</td><td class="n">${fmt(name.startsWith('ML-KEM') ? c.basemul : c.pointwise)}</td><td class="n">${fmt(pw)}</td></tr>
<tr><td>Keccak-f 置換</td><td class="n">${fmt(perm)}</td><td class="n">${fmt(hashCyc)}</td></tr>
<tr><td><b>總計（估算）</b></td><td></td><td class="n"><b>${fmt(total)} cycles</b> ≈ ${(total / F).toFixed(1)} µs @ ${F} MHz</td></tr></table>
${bars([['多項式', polyCyc], ['Keccak', hashCyc]], Math.max(polyCyc, hashCyc))}
<p class="note">${hashCyc > polyCyc ? `目前瓶頸在 <b>Keccak</b>：試著增加 Keccak 核心數，或讓每時脈做更多輪（把每次置換時脈調低）。` : `目前瓶頸在<b>多項式運算</b>：增加 Butterfly 數 P（但要確認記憶體頻寬跟得上）。`}這是粗略的一階模型，忽略編碼、壓縮、取樣與記憶體衝突，實際設計通常會再多 10～30%。</p>`;
    });
    $q('hwRun').click();
  });

  // ---------------------------------------------------------------- 17. Pipelined Architecture
  topic('pipeline', '硬體設計', 'Pipelined Architecture', '管線化架構', `
<p><b>管線化（pipelining）</b>是把一個長的組合邏輯路徑切成好幾級，每級之間放暫存器。單筆資料的延遲（latency）會變長一點，但每個時脈都能送進一筆新資料，<b>吞吐量（throughput）</b>大幅提高，最高頻率也能提升。</p>
<div class="fm">不管線化：N 筆資料 × S 級延遲 = N·S 個時脈
管線化：  S + (N − 1)·II 個時脈       II = 起始間隔（initiation interval），理想為 1
加速比 ≈ S（當 N ≫ S）</div>
<h4>在 PQC 加速器中</h4>
<ul><li><b>Butterfly 內部</b>：模乘器（例如 24×24 乘法 + Montgomery/Barrett 約化）是最長路徑，通常切成 3～6 級：乘法 → 約化第一個乘法 → 約化第二個乘法 → 修正 → 加減。</li>
<li><b>NTT 層與層之間</b>：下一層的輸入要等上一層全部寫回記憶體。若管線深度 D 很深，每層結尾都會出現「等待前一筆結果」的<b>氣泡（bubble）</b>；層數 7～8，所以總共會損失約 7D～8D 個時脈。對策是調整 butterfly 的執行順序，讓下一層一開始處理的資料已經寫回。</li>
<li><b>Keccak</b>：一輪做成一級，24 級完全展開就可以每時脈吃一個區塊（高吞吐但面積很大）；常見折衷是迭代式（每時脈 1 輪）。</li>
<li><b>運算之間的重疊</b>：Keccak 產生 Â 的同時，前面的係數已經可以送進乘法器（串流處理），讓取樣與乘法同時進行。</li></ul>
<h4>危障（hazard）</h4>
<ul><li><b>資料危障</b>：後一筆要讀前一筆尚未寫回的結果（NTT 跨層）。</li>
<li><b>結構危障</b>：兩筆資料同時要用同一個記憶體埠（記憶體分組要處理的問題）。</li>
<li><b>控制危障</b>：拒絕取樣或簽章重試讓下一步要做什麼變得不確定。</li></ul>
<p>下方可以模擬一個 S 級管線的時序圖，並計算 NTT 跨層氣泡的影響。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.inp('ppS', '管線級數 S', '4', 'type="number" min="1" max="12"')}${ui.inp('ppN', '資料筆數 N', '10', 'type="number" min="1" max="40"')}${ui.inp('ppII', '起始間隔 II', '1', 'type="number" min="1" max="6"')}</div>
<div class="btns">${ui.btn('ppRun', '畫時序圖', true)}</div><div id="ppOut"></div>
<h4 style="margin:12px 0 0">NTT 跨層氣泡</h4>
<div class="row">${ui.sel('ppAlg', 'NTT', [['7', 'ML-KEM（7 層）'], ['8', 'ML-DSA（8 層）']], '7')}${ui.inp('ppP', 'Butterfly 數 P', '2', 'type="number" min="1" max="64"')}${ui.inp('ppD', 'BFU 管線深度 D', '5', 'type="number" min="1" max="20"')}</div>
<div class="btns">${ui.btn('ppNtt', '計算', true)}</div><div id="ppNttOut"></div>`;
    onClick('ppRun', () => {
      const S = +val('ppS'), N = +val('ppN'), II = +val('ppII'), total = S + (N - 1) * II, show = Math.min(total, 40), rows = [];
      rows.push(`<div class="hd">時脈</div>` + Array.from({ length: show }, (_, c) => `<div class="hd">${c + 1}</div>`).join(''));
      for (let s = 0; s < S; s++) { let r = `<div class="hd">第 ${s + 1} 級</div>`; for (let c = 0; c < show; c++) { const k = c - s; const item = k >= 0 && k % II === 0 && k / II < N ? k / II + 1 : null; r += item ? `<div class="st">${item}</div>` : `<div class="${c >= s && c < S + (N - 1) * II ? 'bub' : 'em'}"></div>`; } rows.push(r); }
      $q('ppOut').innerHTML = `<div class="pq-scroll"><div class="pq-gantt" style="grid-template-columns:4.5em repeat(${show},minmax(18px,1fr));min-width:${show * 20 + 70}px">${rows.join('')}</div></div>
<div class="pq-kv" style="margin-top:8px"><b>管線化</b><span>${S} + (${N} − 1)·${II} = ${total} 個時脈</span><b>不管線化</b><span>${N} × ${S} = ${N * S} 個時脈</span><b>加速比</b><span>${(N * S / total).toFixed(2)}×（理論上限 ${(S / II).toFixed(1)}×）</span><b>使用率</b><span>${(N * S / (total * S) * 100).toFixed(1)}%（紅色格子是閒置的氣泡）</span></div>`;
    });
    onClick('ppNtt', () => {
      const L = +val('ppAlg'), P = +val('ppP'), D = +val('ppD'), per = Math.ceil(128 / P), naive = L * (per + D), ideal = L * per + D;
      $q('ppNttOut').innerHTML = `<table class="pq"><tr><th>排程方式</th><th>時脈</th><th>說明</th></tr>
<tr><td>理想（無資料相依）</td><td class="n">${fmt(ideal)}</td><td>${L} 層 × ${per} 個時脈 + 一次填充 ${D}</td></tr>
<tr><td>每層等上一層全部寫回</td><td class="n">${fmt(naive)}</td><td>每層都要排空管線：${L} × (${per} + ${D})</td></tr>
<tr><td>損失</td><td class="n">${fmt(naive - ideal)}</td><td>${((naive - ideal) / naive * 100).toFixed(1)}% 的時間是氣泡</td></tr></table>
${bars([['理想', ideal, 'win'], ['等待', naive]], naive)}<p class="note">P 越大，每層需要的時脈 ${per} 越少，管線深度 D 造成的氣泡比例就越高。這是為什麼高平行度的 NTT 設計，會刻意重排 butterfly 的順序，或採用 Pease / constant-geometry 等每層存取模式相同的 NTT。</p>`;
    });
    $q('ppRun').click(); $q('ppNtt').click();
  });

  // ---------------------------------------------------------------- 18. Memory Banking
  topic('banking', '硬體設計', 'Memory Banking', '記憶體分組', `
<p>一個 butterfly 每次要讀 2 個係數、寫回 2 個係數。P 個 butterfly 平行運算時，每個時脈需要 <b>2P 個讀取和 2P 個寫入</b>。單一 SRAM 通常只有 1～2 個埠，所以要把多項式的 256 個係數分散到 <b>B 個記憶體組（bank）</b>，讓同一個時脈的存取落在不同組，才能真正同時進行。</p>
<h4>問題：NTT 每層的存取跨距都不同</h4>
<p>第一層 butterfly 存取 (j, j+128)，第二層 (j, j+64)…最後一層 (j, j+1) 或 (j, j+2)。如果用最簡單的 <code>bank = 位址 mod B</code>，跨距是 B 倍數的那幾層，兩個運算元就會落在同一個 bank，形成<b>衝突（bank conflict）</b>，只好拆成兩個時脈，吞吐量減半。</p>
<h4>常見的對策</h4>
<ul><li><b>XOR / 同位元映射</b>：bank = 把位址各段位元相加（或 XOR）後 mod B。因為每層 butterfly 的兩個位址只差一個位元，這種映射保證它們落在不同 bank。</li>
<li><b>係數打包</b>：一個記憶體字存放多個係數（例如 2 或 4 個），讀一次就拿到好幾個，搭配交錯排列。</li>
<li><b>位址產生器（AGU）</b>：硬體依照目前層數、butterfly 編號即時算出 bank 和 bank 內位址。</li>
<li><b>雙緩衝 / ping-pong</b>：讀一組記憶體、寫另一組，避免讀寫衝突，代價是兩倍容量。</li>
<li><b>不同的 NTT 演算法</b>：constant-geometry NTT 每層的存取模式都一樣，簡化映射，但需要額外的資料重排。</li></ul>
<h4>容量估算</h4>
<p>ML-KEM-1024 需要同時存放 Â（16 個多項式，可即時產生不必存）、s、e、t、u 等數個長度 4 的向量；每個多項式 256 × 12 bits = 384 bytes。ML-DSA-87 的 Â 有 56 個多項式（每個 256 × 23 bits），所以多數設計會即時產生 Â 的元素而不存放。</p>
<p>下方模擬 n 點 NTT 在 P 個 butterfly、B 個 bank 下，每層在不同映射方式的衝突次數。</p>`,
  el => {
    el.innerHTML = `<div class="row">${ui.sel('bkN', 'n', ['16', '32', '64', '256'], '16')}${ui.sel('bkB', 'bank 數 B', ['2', '4', '8', '16'], '4')}${ui.sel('bkP', '平行 butterfly 數 P', ['1', '2', '4', '8'], '2')}${ui.sel('bkM', '映射方式', [['mod', 'bank = 位址 mod B'], ['hi', 'bank = 位址高位元'], ['xor', 'bank = 位址各段相加 mod B（XOR 式）']], 'mod')}</div>
<div class="btns">${ui.btn('bkRun', '模擬', true)}</div><div id="bkOut"></div>`;
    onClick('bkRun', () => {
      const n = +val('bkN'), B = +val('bkB'), P = +val('bkP'), m = val('bkM'), lb = Math.log2(B), ln = Math.log2(n);
      if (2 * P > B) { $q('bkOut').innerHTML = `<p class="st err">P 個 butterfly 每時脈要存取 2P = ${2 * P} 個係數，至少需要 ${2 * P} 個 bank。</p>`; return; }
      const bank = a => m === 'mod' ? a % B : m === 'hi' ? Math.floor(a / (n / B)) : (() => { let s = 0, x = a; while (x) { s += x % B; x = Math.floor(x / B); } return s % B; })();
      let html = `<table class="pq"><tr><th>層（跨距）</th><th>butterfly 組</th><th>衝突時脈</th><th>需要時脈</th></tr>`, tot = 0, ideal = 0, firstCf = null;
      for (let len = n / 2; len >= 1; len >>= 1) {
        const pairs = []; for (let st = 0; st < n; st += 2 * len) for (let j = st; j < st + len; j++) pairs.push([j, j + len]);
        let cyc = 0, cf = 0; const grid = [];
        for (let i = 0; i < pairs.length; i += P) { const grp = pairs.slice(i, i + P), bs = grp.flat().map(bank), dup = new Set(bs).size !== bs.length; if (dup) cf++; cyc += dup ? Math.max(...Object.values(bs.reduce((o, b) => (o[b] = (o[b] || 0) + 1, o), {}))) : 1; if (grid.length < 8) grid.push({ grp, bs, dup }); }
        if (cf && !firstCf) firstCf = { len, grid };
        tot += cyc; ideal += pairs.length / P;
        html += `<tr><td>跨距 ${len}</td><td class="n">${pairs.length / P}</td><td class="n ${cf ? 'pq-bad' : ''}">${cf}</td><td class="n">${cyc}</td></tr>`;
      }
      html += `<tr><td><b>合計</b></td><td class="n">${ideal}</td><td></td><td class="n"><b>${tot}</b>（效率 ${(ideal / tot * 100).toFixed(0)}%）</td></tr></table>`;
      const map = `<p class="note">位址 → bank 對照（前 ${Math.min(n, 32)} 個）：</p><div class="pq-scroll"><table class="pq-bank"><tr>${Array.from({ length: Math.min(n, 32) }, (_, a) => `<td>${a}</td>`).join('')}</tr><tr>${Array.from({ length: Math.min(n, 32) }, (_, a) => `<td class="okc">B${bank(a)}</td>`).join('')}</tr></table></div>`;
      const ex = firstCf ? `<p class="note">衝突範例（跨距 ${firstCf.len} 的前幾個時脈）：</p><div class="pq-scroll"><table class="pq-bank">${firstCf.grid.map(g => `<tr>${g.grp.map((p, k) => `<td class="${g.dup ? 'cf' : 'okc'}">(${p[0]}, ${p[1]}) → B${g.bs[2 * k]}, B${g.bs[2 * k + 1]}</td>`).join('')}</tr>`).join('')}</table></div>` : `<p class="st ok">所有層都沒有 bank 衝突 ✓</p>`;
      $q('bkOut').innerHTML = html + map + ex;
    });
    $q('bkRun').click();
  });

  // ---------------------------------------------------------------- 19. Side-Channel Attack
  topic('sca', '實作安全', 'Side-Channel Attack', '側通道攻擊', `
<p>數學上安全的演算法，實作出來仍可能被破解。<b>側通道攻擊</b>不攻擊演算法本身，而是觀察實作在執行時洩漏的物理資訊：<b>執行時間、功耗、電磁輻射、快取存取、聲音</b>，再用統計方法回推私鑰。PQC 晶片與嵌入式設備是主要目標，因為攻擊者可以實際拿到裝置量測。</p>
<h4>主要類型</h4>
<table class="pq"><tr><th>類型</th><th>觀察什麼</th><th>PQC 的例子</th></tr>
<tr><td>時間攻擊</td><td>不同輸入的執行時間差</td><td><b>KyberSlash</b>（2024）：參考實作在 Compress 用了除法，部分 CPU 的除法指令時間會隨數值不同，可以遠端回推 ML-KEM 私鑰</td></tr>
<tr><td>簡單功耗分析（SPA）</td><td>單條功耗曲線的形狀</td><td>從曲線看出 NTT、取樣的分支或拒絕次數</td></tr>
<tr><td>差分 / 相關功耗分析（DPA / CPA）</td><td>大量曲線與假設模型的統計相關</td><td>解封裝時 s·u 的乘法：猜測 s 的係數，計算 Hamming weight 與功耗的相關係數</td></tr>
<tr><td>模板攻擊、機器學習攻擊</td><td>先在相同裝置上建立模型</td><td>單條曲線就能回推 CBD 取樣或 NTT 中的係數</td></tr>
<tr><td>故障注入（FIA）</td><td>電壓毛刺、雷射讓運算出錯</td><td>跳過 FO 轉換的重新加密比對、讓 ML-DSA 的拒絕判斷失效而洩漏 s1</td></tr>
<tr><td>選擇密文攻擊 + 側通道</td><td>精心構造密文，看解密的中間值</td><td>對 ML-KEM 解封裝送入特製密文，從 FO 比對的洩漏逐位元取得訊息或私鑰</td></tr></table>
<h4>為什麼 PQC 特別需要注意</h4>
<ul><li>私鑰係數非常小（−2…2），可能值很少，攻擊者只要分辨 5 種情況。</li>
<li>FO 轉換在解封裝時會用私鑰重算一次加密，給了攻擊者大量可控制的運算。</li>
<li>ML-DSA 的拒絕取樣次數、hint 個數都和秘密有關，處理不當就會洩漏。</li></ul>
<h4>防禦方法</h4>
<ul><li><b>常數時間實作</b>：不依秘密分支、不用秘密當陣列索引、避免除法（見下一個主題）。</li>
<li><b>遮罩（Masking）</b>：把秘密 s 拆成隨機份額 s = s′ + s″（算術遮罩）或 s′ ⊕ s″（布林遮罩），每份單獨看都是隨機的。ML-KEM 的難點在於 Compress 與比對要在算術與布林遮罩間轉換。</li>
<li><b>洗牌（Shuffling）</b>：隨機打亂 NTT butterfly 或係數處理的順序，讓攻擊者對不齊時間點。</li>
<li><b>故障偵測</b>：重算、驗證簽章後再輸出、控制流程完整性檢查。</li></ul>
<p>下方兩個模擬實驗：時間攻擊與相關功耗分析（CPA）。</p>`,
  el => {
    el.innerHTML = `<h4 style="margin:0">實驗 1：比對函式的時間攻擊</h4><p class="note">伺服器用「遇到第一個不同的 byte 就提早結束」的方式比對 MAC，攻擊者逐 byte 猜測並觀察（模擬的）回應時間。</p>
<div class="row">${ui.inp('scSec', '秘密 MAC（hex，4～8 bytes）', 'a3f09c5e')}${ui.inp('scNs', '時間雜訊（標準差，單位：每 byte 比對時間）', '0.3', 'type="number" step="0.1" min="0"')}${ui.inp('scRep', '每個猜測量測幾次', '30', 'type="number" min="1" max="500"')}</div>
<div class="btns">${ui.btn('scTime', '提早結束版本：發動攻擊', true)}${ui.btn('scTimeCT', '常數時間版本：發動攻擊')}</div><pre class="pq-out" id="scTimeOut">尚未執行</pre>
<h4 style="margin:12px 0 0">實驗 2：相關功耗分析（CPA）回推 ML-KEM 私鑰係數</h4><p class="note">解封裝時晶片會計算 s·c mod q（s 是私鑰係數，−2…2；c 是攻擊者可以控制的密文係數）。模擬洩漏 = HW(s·c mod q) + 高斯雜訊。</p>
<div class="row">${ui.sel('scS', '秘密係數 s', ['-2', '-1', '0', '1', '2'], '1')}${ui.inp('scN', '功耗曲線數', '200', 'type="number" min="5" max="20000"')}${ui.inp('scSig', '雜訊標準差 σ', '2', 'type="number" step="0.5" min="0"')}</div>
<div class="btns">${ui.chk('scMask', '啟用一階遮罩（s = s′ + s″）', false)}${ui.btn('scCpa', '收集曲線並分析', true)}</div><div id="scCpaOut"></div>`;
    const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
    const hw = x => { let c = 0; while (x) { c += x & 1; x >>>= 1; } return c; };
    function attack(ct) {
      const sec = unhex(val('scSec')), ns = +val('scNs'), rep = +val('scRep'), got = [], out = [];
      if (sec.length < 2 || sec.length > 8) throw new Error('秘密請輸入 2～8 bytes');
      const measure = guess => { let t = 0; for (let r = 0; r < rep; r++) { let k = 0; if (ct) k = sec.length; else { while (k < sec.length && guess[k] === sec[k]) k++; k = Math.min(k + 1, sec.length); } t += k + gauss() * ns; } return t / rep; };
      for (let i = 0; i < sec.length; i++) {
        let best = -1, bt = -1e9, times = [];
        for (let b = 0; b < 256; b++) { const g = new Uint8Array(sec.length); g.set(got); g[i] = b; const t = measure(g); times.push(t); if (t > bt) { bt = t; best = b; } }
        const sorted = times.slice().sort((a, b) => b - a); got.push(best);
        out.push(`第 ${i + 1} byte：猜 0x${best.toString(16).padStart(2, '0')}（平均時間 ${bt.toFixed(2)}，第二名 ${sorted[1].toFixed(2)}）${best === sec[i] ? '✓' : '✗'}`);
      }
      const ok = got.every((b, i) => b === sec[i]);
      $q('scTimeOut').textContent = `${ct ? '常數時間比對：每次都比完全部 bytes' : '提早結束比對：猜對的 byte 越多，回應越慢'}\n總共量測 ${fmt(sec.length * 256 * rep)} 次\n\n${out.join('\n')}\n\n${ok ? `攻擊成功：回推出完整秘密 ${hex(Uint8Array.from(got))}。原本要猜 256^${sec.length} 次，時間洩漏讓它變成 256 × ${sec.length} 次。` : '攻擊失敗：時間不再透露任何資訊，猜測結果只是隨機雜訊。'}`;
    }
    onClick('scTime', () => attack(false)); onClick('scTimeCT', () => attack(true));
    onClick('scCpa', () => {
      const s = +val('scS'), N = +val('scN'), sg = +val('scSig'), mask = $q('scMask').checked, q = 3329;
      const cs = [], L = [];
      for (let i = 0; i < N; i++) { const c = Math.floor(Math.random() * q); cs.push(c); let leak;
        if (mask) { const s1 = Math.floor(Math.random() * q), s2 = PQ.mod(s - s1, q); leak = hw(PQ.mod(s1 * c, q)) + gauss() * sg; void s2; }
        else leak = hw(PQ.mod(s * c, q)) + gauss() * sg;
        L.push(leak); }
      const corr = (a, b) => { const n = a.length, ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n; let sab = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return sa && sb ? sab / Math.sqrt(sa * sb) : 0; };
      const res = [-2, -1, 0, 1, 2].map(g => [g, corr(cs.map(c => hw(PQ.mod(g * c, q))), L)]), best = res.reduce((a, b) => b[1] > a[1] ? b : a);
      $q('scCpaOut').innerHTML = `<p class="note">每個猜測 g 的相關係數 ρ(HW(g·c mod q), 功耗)：</p>` + res.map(([g, r]) => `<div class="pq-bar"><b>g = ${g}</b><i class="${g === best[0] ? 'win' : ''}" style="width:${Math.max(0, r) * 80}%"></i><span>${r.toFixed(3)}</span></div>`).join('') +
        `<p class="st ${best[0] === s && !mask ? 'err' : 'ok'}">${mask ? `啟用遮罩後，每次運算用的是隨機份額 s′，與真正的 s 無關，所有猜測的相關係數都接近 0：攻擊者猜 ${best[0]}，${best[0] === s ? '只是碰巧猜對' : '猜錯'}。` : best[0] === s ? `攻擊成功：相關係數最高的猜測 g = ${best[0]} 就是秘密係數（${N} 條曲線）。把曲線數減少或雜訊加大，看看需要多少條曲線才能穩定成功。` : `這次猜錯（${best[0]}）：曲線太少或雜訊太大，增加曲線數再試。`}</p><p class="note">s = 0 時 s·c 永遠是 0，功耗與 c 無關，相關係數無法計算，這時攻擊者可由「所有猜測都不相關」反推出 0。實際攻擊對 256 個係數逐一進行，ML-KEM-768 共 768 個係數。</p>`;
    });
  });

  // ---------------------------------------------------------------- 20. Constant-Time
  topic('ct', '實作安全', 'Constant-Time Implementation', '常數時間實作', `
<p><b>常數時間（constant-time）</b>是指程式的執行時間、記憶體存取位址、分支走向<b>都不依賴秘密資料</b>。它不是要求每次執行花一樣多奈秒，而是要求「觀察時間與存取模式，學不到任何秘密」。這是防禦時間攻擊與快取攻擊的基本要求，也是所有 PQC 實作規範（例如 FIPS 140-3 認證、PQClean）的必要條件。</p>
<h4>三條規則</h4>
<ol><li><b>不能依秘密分支</b>：<code>if (secret) …</code>、依秘密提早 <code>return</code> 或 <code>break</code>。</li>
<li><b>不能用秘密當記憶體索引</b>：<code>table[secret]</code> 會因為快取命中與否而洩漏時間（AES T-table 攻擊就是這樣）。</li>
<li><b>不能用執行時間可變的指令處理秘密</b>：除法、取餘數（KyberSlash）、某些平台的乘法、浮點運算（subnormal 數）。</li></ol>
<h4>常用技巧</h4>
<div class="fm">// 位元遮罩選擇：cond 為 0 或 1
mask = −cond                     // 0 → 0x00000000，1 → 0xFFFFFFFF
r    = (a &amp; mask) | (b &amp; ~mask)   // cond ? a : b，沒有分支

// 常數時間比對：一定比完全部 bytes
diff = 0; for i: diff |= x[i] ^ y[i]
equal = ((diff − 1) &gt;&gt; 8) &amp; 1

// 條件減法（模加法後）
r = a + b − q;  r += (r &gt;&gt; 31) &amp; q;   // r 為負時算術右移得到全 1

// 除以 q 改成乘法 + 移位（Barrett 式）
⌊x·2^d / q⌉ → (x·2^d + q/2) · ⌊2^k/q⌋ &gt;&gt; k</div>
<h4>在 PQC 中的關鍵位置</h4>
<ul><li><b>ML-KEM Decaps 的 FO 比對</b>：比較 c 與 c′ 必須常數時間，接著用 <b>cmov</b> 在 K′ 與 K̄ 之間選擇，絕不能寫 <code>if (c == c′) return K′</code>。</li>
<li><b>Compress / poly_tomsg</b>：KyberSlash 之後，參考實作把 <code>/ KYBER_Q</code> 改成乘法加移位。</li>
<li><b>CBD 取樣</b>：用 popcount 位元運算，不查表。</li>
<li><b>ML-DSA</b>：拒絕迴圈的次數本身是公開安全的，但每次迴圈內的判斷不能依秘密提早跳出，否則洩漏是哪個條件不通過。</li>
<li><b>編譯器陷阱</b>：編譯器可能把無分支的程式最佳化回條件跳躍。實務上要檢查組合語言，或用 ctgrind、dudect、TIMECOP 等工具驗證。</li></ul>
<div class="warn">JavaScript、Python 這類高階語言的 JIT 與記憶體管理沒有時間保證，本頁的實作只能用來學習。真正的產品請使用經過驗證的 C / Rust / 組合語言函式庫（例如 liboqs、PQClean、AWS-LC、BoringSSL）或硬體。</div>`,
  el => {
    el.innerHTML = `<h4 style="margin:0">提早結束 vs. 常數時間比對：實際執行的步數</h4>
<div class="row">${ui.inp('ctA', 'x（hex）', '00112233445566778899aabbccddeeff')}${ui.inp('ctB', 'y（hex）', '00112233445566778899aabbccddee00')}</div>
<div class="btns">${ui.btn('ctCmp', '比較', true)}${ui.btn('ctSweep', '掃描：不同位置出錯時的步數')}</div><div id="ctCmpOut"></div>
<h4 style="margin:12px 0 0">無分支選擇（cmov）：ML-KEM Decaps 的最後一步</h4>
<div class="row">${ui.inp('ctK1', 'K′（重新加密成功時）', '1111')}${ui.inp('ctK2', 'K̄（隱式拒絕時）', '2222')}${ui.sel('ctC', 'c == c′ ?', [['1', '是（cond = 1）'], ['0', '否（cond = 0）']], '1')}</div>
<div class="btns">${ui.btn('ctSel', '計算', true)}</div><pre class="pq-out" id="ctSelOut"></pre>`;
    const early = (x, y) => { let steps = 0; if (x.length !== y.length) return [false, 1]; for (let i = 0; i < x.length; i++) { steps++; if (x[i] !== y[i]) return [false, steps]; } return [true, steps]; };
    const ctcmp = (x, y) => { let d = 0, steps = 0; for (let i = 0; i < x.length; i++) { steps++; d |= x[i] ^ y[i]; } return [((d - 1) >> 8 & 1) === 1, steps]; };
    onClick('ctCmp', () => { const x = unhex(val('ctA')), y = unhex(val('ctB')); if (x.length !== y.length) throw new Error('兩個長度要相同'); const [e1, s1] = early(x, y), [e2, s2] = ctcmp(x, y);
      $q('ctCmpOut').innerHTML = `<table class="pq"><tr><th>寫法</th><th>結果</th><th>執行的迴圈次數</th></tr><tr><td><code>for … if (x[i] != y[i]) return false</code></td><td>${e1 ? '相同' : '不同'}</td><td class="n pq-bad">${s1}</td></tr><tr><td><code>diff |= x[i] ^ y[i]</code></td><td>${e2 ? '相同' : '不同'}</td><td class="n pq-ok">${s2}</td></tr></table><p class="note">提早結束的版本，步數直接告訴攻擊者「前 ${s1 - (e1 ? 0 : 1)} 個 byte 猜對了」。</p>`; });
    onClick('ctSweep', () => { const n = 16, x = rand(n), rows = [];
      for (let p = 0; p <= n; p++) { const y = x.slice(); if (p < n) y[p] ^= 1; rows.push([p < n ? `第 ${p} byte 錯` : '完全相同', early(x, y)[1], ctcmp(x, y)[1]]); }
      $q('ctCmpOut').innerHTML = `<p class="note">16 bytes 的比對，錯誤出現在不同位置時的步數（藍 = 提早結束、綠 = 常數時間）：</p>` + rows.map(([l, a, b]) => `<div class="pq-bar"><b style="width:7em">${l}</b><i style="width:${a / 16 * 40}%"></i><span>${a}</span></div><div class="pq-bar"><b style="width:7em"></b><i class="win" style="width:${b / 16 * 40}%"></i><span>${b}</span></div>`).join(''); });
    onClick('ctSel', () => { const a = parseInt(val('ctK1'), 16) >>> 0, b = parseInt(val('ctK2'), 16) >>> 0, c = +val('ctC'), mask = (-c) >>> 0, r = ((a & mask) | (b & ~mask)) >>> 0, bin = v => (v >>> 0).toString(2).padStart(32, '0').replace(/(.{8})/g, '$1 ').trim();
      $q('ctSelOut').textContent = `cond = ${c}\nmask = −cond     = ${bin(mask)}\nK′               = ${bin(a)}\nK̄                = ${bin(b)}\nK′ & mask        = ${bin(a & mask)}\nK̄ & ~mask        = ${bin(b & ~mask)}\n結果 = OR        = ${bin(r)}  (0x${r.toString(16)})\n\n→ 不管 cond 是多少，CPU 執行的指令完全一樣（一次取負、兩次 AND、一次 NOT、一次 OR），\n  只是結果不同。對 32 bytes 的金鑰逐 byte 重複這個操作即可。`; });
    $q('ctCmp').click(); $q('ctSel').click();
  });

  // =================================================================================
  //  版面：左側主題清單 + 右側介紹與運算
  // =================================================================================
  const groups = []; for (const t of T) if (!groups.includes(t.group)) groups.push(t.group);
  root.innerHTML = `<div class="card pq-side" id="pqSide">${groups.map(g => `<h3>${g}</h3>` + T.filter(t => t.group === g).map(t => `<button type="button" data-id="${t.id}"><small>${String(T.indexOf(t) + 1).padStart(2, '0')}</small><span>${t.title}</span></button>`).join('')).join('')}</div>
<div class="pq-main"><div class="pq-pick">${ui.sel('pqPick', '主題', T.map((t, i) => [t.id, `${String(i + 1).padStart(2, '0')}  ${t.title}`]), T[0].id)}</div>
<div class="card pq-intro" id="pqIntro"></div><div class="card" id="pqToolCard"><h2>線上運算測試</h2><div id="pqTool"></div></div></div>`;
  let cur = null;
  function open(id, push) {
    const t = T.find(x => x.id === id) || T[0]; if (cur === t.id) return; cur = t.id;
    $q('pqIntro').innerHTML = `<h2>${String(T.indexOf(t) + 1).padStart(2, '0')} · ${esc(t.group)}</h2><h3 style="margin:6px 0 2px;font-size:1.25rem">${esc(t.title)} <span class="note" style="font-size:.85rem">${esc(t.en)}</span></h3>` + t.intro;
    const tool = $q('pqTool'); tool.innerHTML = ''; try { t.tool(tool); } catch (e) { tool.innerHTML = `<p class="st err">${esc(e.message)}</p>`; console.error(e); }
    root.querySelectorAll('.pq-side button').forEach(b => b.setAttribute('aria-current', b.dataset.id === t.id));
    $q('pqPick').value = t.id;
    try { localStorage.setItem('hexlab-pqc-topic', t.id); } catch (e) {}
    if (push) window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $q('pqSide').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) open(b.dataset.id, true); });
  $q('pqPick').addEventListener('change', e => open(e.target.value, true));
  let start = 'pqc'; try { start = localStorage.getItem('hexlab-pqc-topic') || 'pqc'; } catch (e) {}
  open(start);
  window.PQC_OPEN = open;
})();
