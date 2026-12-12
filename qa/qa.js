// ================= 量子演算法：狀態向量模擬器與數學工具 =================
// 慣例：qubit 0 是最低位元（LSB），基底 |q(n-1) ... q1 q0⟩ 的索引 = Σ q_k · 2^k
(() => {
  const QA = window.QA = window.QA || {};
  const S2 = Math.SQRT1_2;
  // 2×2 複數矩陣 [ar, ai, br, bi, cr, ci, dr, di] 代表 [[a, b], [c, d]]
  const G = {
    I: [1, 0, 0, 0, 0, 0, 1, 0],
    X: [0, 0, 1, 0, 1, 0, 0, 0],
    Y: [0, 0, 0, -1, 0, 1, 0, 0],
    Z: [1, 0, 0, 0, 0, 0, -1, 0],
    H: [S2, 0, S2, 0, S2, 0, -S2, 0],
    S: [1, 0, 0, 0, 0, 0, 0, 1],
    Sdg: [1, 0, 0, 0, 0, 0, 0, -1],
    T: [1, 0, 0, 0, 0, 0, S2, S2],
    Tdg: [1, 0, 0, 0, 0, 0, S2, -S2]
  };
  const P = phi => [1, 0, 0, 0, 0, 0, Math.cos(phi), Math.sin(phi)];
  const RX = th => { const c = Math.cos(th / 2), s = Math.sin(th / 2); return [c, 0, 0, -s, 0, -s, c, 0]; };
  const RY = th => { const c = Math.cos(th / 2), s = Math.sin(th / 2); return [c, 0, -s, 0, s, 0, c, 0]; };
  const RZ = th => { const c = Math.cos(th / 2), s = Math.sin(th / 2); return [c, -s, 0, 0, 0, 0, c, s]; };
  QA.G = G; QA.P = P; QA.RX = RX; QA.RY = RY; QA.RZ = RZ;

  class Sim {
    constructor(n) { this.n = n; this.N = 1 << n; this.re = new Float64Array(this.N); this.im = new Float64Array(this.N); this.re[0] = 1; }
    clone() { const s = new Sim(this.n); s.re.set(this.re); s.im.set(this.im); return s; }
    setBasis(x) { this.re.fill(0); this.im.fill(0); this.re[x] = 1; return this; }
    // 對 qubit t 套用 2×2 矩陣 m；ctrls 為控制 qubit 陣列（全部為 1 才作用）
    apply(t, m, ctrls = []) {
      const bt = 1 << t; let cm = 0; for (const c of ctrls) cm |= 1 << c;
      const { re, im, N } = this;
      for (let i = 0; i < N; i++) {
        if (i & bt || (i & cm) !== cm) continue;
        const j = i | bt, xr = re[i], xi = im[i], yr = re[j], yi = im[j];
        re[i] = m[0] * xr - m[1] * xi + m[2] * yr - m[3] * yi;
        im[i] = m[0] * xi + m[1] * xr + m[2] * yi + m[3] * yr;
        re[j] = m[4] * xr - m[5] * xi + m[6] * yr - m[7] * yi;
        im[j] = m[4] * xi + m[5] * xr + m[6] * yi + m[7] * yr;
      }
      return this;
    }
    swap(a, b) {
      if (a === b) return this; const ba = 1 << a, bb = 1 << b, { re, im, N } = this;
      for (let i = 0; i < N; i++) if ((i & ba) && !(i & bb)) { const j = (i ^ ba) | bb; [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
      return this;
    }
    // QFT：作用在 qubits = [q0 (LSB), q1, ...]；|x⟩ → 1/√M Σ_y e^{±2πi·x·y/M} |y⟩
    qft(qubits, inverse = false) {
      const q = qubits || [...Array(this.n).keys()], m = q.length, sg = inverse ? -1 : 1;
      if (!inverse) {
        for (let j = m - 1; j >= 0; j--) {
          this.apply(q[j], G.H);
          for (let k = j - 1; k >= 0; k--) this.apply(q[j], P(sg * Math.PI / (1 << (j - k))), [q[k]]);
        }
        for (let i = 0; i < m >> 1; i++) this.swap(q[i], q[m - 1 - i]);
      } else {
        for (let i = 0; i < m >> 1; i++) this.swap(q[i], q[m - 1 - i]);
        for (let j = 0; j < m; j++) {
          for (let k = 0; k < j; k++) this.apply(q[j], P(sg * Math.PI / (1 << (j - k))), [q[k]]);
          this.apply(q[j], G.H);
        }
      }
      return this;
    }
    probs() { const p = new Float64Array(this.N); for (let i = 0; i < this.N; i++) p[i] = this.re[i] * this.re[i] + this.im[i] * this.im[i]; return p; }
    // 單一 qubit 的 Bloch 向量（其他 qubit 取部分跡）
    bloch(t = 0) {
      const bt = 1 << t, { re, im, N } = this; let r00 = 0, r11 = 0, r01r = 0, r01i = 0;
      for (let i = 0; i < N; i++) {
        if (i & bt) continue; const j = i | bt;
        r00 += re[i] * re[i] + im[i] * im[i]; r11 += re[j] * re[j] + im[j] * im[j];
        r01r += re[i] * re[j] + im[i] * im[j]; r01i += im[i] * re[j] - re[i] * im[j];   // ρ01 = a·conj(b)
      }
      return { x: 2 * r01r, y: -2 * r01i, z: r00 - r11 };
    }
  }
  QA.Sim = Sim;

  // 依機率抽樣
  QA.sample = (p, shots, rnd = Math.random) => {
    const cdf = new Float64Array(p.length); let s = 0; for (let i = 0; i < p.length; i++) cdf[i] = s += p[i];
    const out = new Uint32Array(p.length);
    for (let k = 0; k < shots; k++) { const r = rnd() * s; let lo = 0, hi = p.length - 1; while (lo < hi) { const md = (lo + hi) >> 1; if (cdf[md] < r) lo = md + 1; else hi = md; } out[lo]++; }
    return out;
  };
  QA.pick = p => QA.sample(p, 1).findIndex(v => v > 0);

  // 古典 DFT（和 QFT 相同的正規化與符號），用來驗證
  QA.dft = (re, im, inverse = false) => {
    const N = re.length, sg = inverse ? -1 : 1, oR = new Float64Array(N), oI = new Float64Array(N), k = 1 / Math.sqrt(N);
    for (let y = 0; y < N; y++) { let sr = 0, si = 0; for (let x = 0; x < N; x++) { const a = sg * 2 * Math.PI * ((x * y) % N) / N, c = Math.cos(a), s = Math.sin(a); sr += re[x] * c - im[x] * s; si += re[x] * s + im[x] * c; } oR[y] = sr * k; oI[y] = si * k; }
    return [oR, oI];
  };

  // ---------- 數論工具 ----------
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const modpow = (a, e, m) => { let r = 1n, b = BigInt(a) % BigInt(m), E = BigInt(e), M = BigInt(m); while (E > 0n) { if (E & 1n) r = r * b % M; b = b * b % M; E >>= 1n; } return Number(r); };
  QA.gcd = gcd; QA.modpow = modpow;
  QA.order = (a, N) => { if (gcd(a, N) !== 1) return 0; let x = a % N, r = 1; while (x !== 1) { x = x * a % N; r++; if (r > N) return 0; } return r; };
  QA.isPrime = n => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
  QA.isPrimePower = n => { for (let b = 2; b * b <= n; b++) { let m = b; while (m < n) m *= b; if (m === n) return true; } return false; };
  // y/Q 的連分數與漸近分數
  QA.contFrac = (y, Q, maxDen = Infinity) => {
    const a = [], conv = []; let num = y, den = Q, h1 = 1, h2 = 0, k1 = 0, k2 = 1;
    while (den) {
      const q = Math.floor(num / den); a.push(q);
      const h = q * h1 + h2, k = q * k1 + k2; if (k > maxDen) break;
      conv.push([h, k]); h2 = h1; h1 = h; k2 = k1; k1 = k;
      [num, den] = [den, num - q * den];
    }
    return { a, conv };
  };

  // ---------- Shor：計數暫存器的測量機率 ----------
  // 狀態 1/√Q Σ_x |x⟩|a^x mod N⟩ → 對計數暫存器做 QFT → P(y) = Σ_v |1/Q Σ_{x: f(x)=v} e^{2πi·x·y/Q}|²
  QA.shorProbs = (N, a, t) => {
    const Q = 1 << t, f = new Int32Array(Q); let v = 1;
    for (let x = 0; x < Q; x++) { f[x] = v; v = v * a % N; }
    const cs = new Float64Array(Q), sn = new Float64Array(Q);
    for (let k = 0; k < Q; k++) { cs[k] = Math.cos(2 * Math.PI * k / Q); sn[k] = Math.sin(2 * Math.PI * k / Q); }
    const vals = [...new Set(f)], groups = vals.map(u => { const g = []; for (let x = 0; x < Q; x++) if (f[x] === u) g.push(x); return g; });
    const p = new Float64Array(Q);
    for (let y = 0; y < Q; y++) {
      let tot = 0;
      for (const g of groups) { let sr = 0, si = 0; for (const x of g) { const k = (x * y) & (Q - 1); sr += cs[k]; si += sn[k]; } tot += sr * sr + si * si; }
      p[y] = tot / (Q * Q);
    }
    return { p, Q, f };
  };
  // 由測量值 y 推出週期候選 r
  QA.shorPost = (y, Q, N, a) => {
    if (y === 0) return { r: 0, cf: QA.contFrac(0, Q, N), ok: false, why: 'y = 0，得不到資訊' };
    const cf = QA.contFrac(y, Q, N);
    for (const [, k] of cf.conv) {
      for (let m = 1; m * k <= N; m++) if (k && QA.modpow(a, k * m, N) === 1) return { r: k * m, base: k, cf, ok: true };
    }
    return { r: 0, cf, ok: false, why: '漸近分數的分母都不是週期' };
  };
})();
// ================= 量子演算法：主題內容 =================
// 簡易標記：= 重點句  > 提示  ! 注意  - 清單  1. 編號  | 表格  ≡ 公式區塊  ## 小標題  **粗體**  «行內符號»
(() => {
  const QA = window.QA = window.QA || {};
  const T = QA.TOPICS = [];
  const add = (sec, id, title, h, demo) => T.push({ sec, id, title, h, demo });

  // ============ 量子基礎 ============
  add('basic', 'qubit', '量子位元與疊加', String.raw`
= 古典位元只能是 0 或 1；**量子位元（qubit）**的狀態是兩個基底的**疊加** «|ψ⟩ = α|0⟩ + β|1⟩»，其中 α、β 是**複數振幅**，且 «|α|² + |β|² = 1»。測量時以機率 |α|² 得到 0、以機率 |β|² 得到 1，測量後狀態就**坍縮**成量到的那個基底。

## 振幅、機率與相位
- **振幅是複數**，可以有正負與相位；**機率是振幅的絕對值平方**。
- 兩個振幅之間的**相對相位**會影響後續的干涉結果（這是量子計算的關鍵）；整體乘上一個 e^{iγ} 的**全域相位**則不可觀測，沒有物理意義。
- 例如 «|+⟩ = (|0⟩ + |1⟩)/√2» 與 «|−⟩ = (|0⟩ − |1⟩)/√2» 直接測量的機率都是 50/50，但經過 H 閘後一個變成 |0⟩、一個變成 |1⟩，差別就在相對相位。

## Bloch 球
去掉全域相位後，單一 qubit 的狀態可以寫成：
≡ |ψ⟩ = cos(θ/2) |0⟩ + e^{iφ} sin(θ/2) |1⟩
- θ 決定 0 / 1 的機率（北極 |0⟩、南極 |1⟩），φ 是相對相位（繞 z 軸的角度）。
- 赤道上的點是等機率疊加：«|+⟩、|−⟩（x 軸）»、«|+i⟩、|−i⟩（y 軸）»。
- 單一 qubit 的量子閘就是 Bloch 球上的**旋轉**。

## n 個 qubit
- n 個 qubit 的狀態需要 **2^n 個複數振幅**描述：«|ψ⟩ = Σ c_x |x⟩»，x 從 0 到 2^n − 1。
- 這就是量子系統「難以用古典電腦模擬」的原因：50 個 qubit 就需要 2^50 個複數（以每個 16 bytes 計約 18 PB）。
- 但**測量只能得到 n 個 bit**，並不能把 2^n 個振幅讀出來——量子演算法的設計重點，是讓正確答案的振幅在測量前**互相加強**。

> 用數位 IC 的角度理解：狀態向量就像一個長度 2^n 的複數暫存器陣列，量子閘是作用在它上面的**么正（unitary）矩陣**，測量是依機率抽樣一個索引。
`, 'bloch');

  add('basic', 'gates', '量子閘與 Bloch 球上的旋轉', String.raw`
= 量子閘是**么正矩陣（unitary，U†U = I）**，所以一定**可逆**、保持總機率為 1。單一 qubit 閘是 2×2 矩陣，作用在 Bloch 球上就是一個旋轉。

| 閘 | 矩陣 | 作用 |
| X（NOT） | [[0, 1], [1, 0]] | |0⟩ ↔ |1⟩，繞 x 軸轉 180° |
| Z | [[1, 0], [0, −1]] | |1⟩ 加上負號（相位翻轉），繞 z 軸轉 180° |
| Y | [[0, −i], [i, 0]] | 繞 y 軸轉 180° |
| H（Hadamard） | (1/√2)[[1, 1], [1, −1]] | |0⟩ → |+⟩、|1⟩ → |−⟩，建立疊加 |
| S | [[1, 0], [0, i]] | 相位 +90°（Z 的平方根） |
| T | [[1, 0], [0, e^{iπ/4}]] | 相位 +45°（S 的平方根） |
| Rx(θ)、Ry(θ)、Rz(θ) | 旋轉矩陣 | 繞對應軸旋轉 θ |
| P(φ) | [[1, 0], [0, e^{iφ}]] | 一般相位閘，QFT 中的 R_k 就是 P(2π/2^k) |

重點：
- **H 是最重要的閘**：把 |0⟩ 變成 |+⟩，n 個 qubit 各做一次 H 就得到所有 2^n 個基底的等權重疊加。
- **HZH = X、HXH = Z**：H 把 x 軸與 z 軸互換，「位元翻轉」和「相位翻轉」可以互相轉換。
- **通用閘集合**：{H, T, CNOT} 就能以任意精度近似任何量子運算（類似 NAND 是古典的通用閘）。
- 量子閘必須可逆，所以古典的 AND、OR 不能直接當量子閘使用；要用 **Toffoli（CCNOT）** 等可逆閘加上輔助 qubit 來實現。

> 在下方的操作區按下不同的閘，觀察 Bloch 向量怎麼旋轉；試試 H → Z → H 是否等於 X。
`, 'gates');

  add('basic', 'entangle', '多量子位元、CNOT 與糾纏', String.raw`
= 多個 qubit 的狀態是各 qubit 的**張量積（⊗）**：«|a⟩ ⊗ |b⟩»。兩個 qubit 有 4 個基底 |00⟩、|01⟩、|10⟩、|11⟩。**CNOT（受控 NOT）**在控制位元為 1 時翻轉目標位元。H 加上 CNOT 就能產生**糾纏態**——無法寫成兩個單一 qubit 狀態相乘的狀態。

## Bell 態
≡ |00⟩ ─H(q0)→ (|00⟩ + |01⟩)/√2 ─CNOT(q0→q1)→ (|00⟩ + |11⟩)/√2
- 測量結果只會是 00 或 11（各 50%），兩個 qubit 的結果**完全相關**。
- 這個狀態無法分解成 «(α|0⟩ + β|1⟩) ⊗ (γ|0⟩ + δ|1⟩)»，所以是糾纏的。
- 對兩個 qubit 的純態 «c00|00⟩ + c01|01⟩ + c10|10⟩ + c11|11⟩»，**concurrence C = 2|c00·c11 − c01·c10|**：0 表示沒有糾纏，1 表示最大糾纏。

## 常見的兩個 qubit 閘
| 閘 | 作用 |
| CNOT | 控制為 1 時對目標做 X |
| CZ | 兩者都為 1 時加上負號（對稱，不分控制與目標） |
| SWAP | 交換兩個 qubit（等於 3 個 CNOT） |
| 受控相位 CP(φ) | 兩者都為 1 時加上相位 e^{iφ}，QFT 的核心元件 |

## 糾纏的意義
- 糾纏是量子計算比古典計算更強的資源之一：沒有糾纏的電路可以有效率地用古典電腦模擬。
- 糾纏**不能用來超光速傳遞訊息**：單獨看任一個 qubit 都是隨機的，要和另一邊的結果比對才看得出相關性。

> 本頁的位元順序：qubit 0 是最低位元，基底寫成 |q(n−1) … q1 q0⟩。在操作區試試「Bell 態」與「GHZ 態」，再自己加上閘看看機率怎麼變。
`, 'circuit');

  add('basic', 'measure', '測量、坍縮與不可複製定理', String.raw`
= 測量遵守**Born 規則**：得到基底 |x⟩ 的機率是 |c_x|²，測量後狀態坍縮成 |x⟩。因為每次只能得到一個結果，要知道機率分布就必須**準備同樣的狀態很多次（shots）**並統計。量子演算法的輸出通常也是這樣：多跑幾次，再用古典運算檢查答案。

## 部分測量
- 只測量其中一部分 qubit 時，其餘 qubit 會坍縮到「和測量結果一致」的子空間並重新正規化。
- 例如 Bell 態 (|00⟩ + |11⟩)/√2 量到 q0 = 1，q1 必定也是 1。
- Shor 演算法中，量測工作暫存器後，計數暫存器會變成「週期性的疊加」，這是找週期的關鍵（實際上不量也可以，結果相同）。

## 不可複製定理（No-cloning theorem）
- **不存在任何量子操作可以複製一個未知的量子狀態**：«|ψ⟩|0⟩ → |ψ⟩|ψ⟩» 對所有 |ψ⟩ 都成立是不可能的（違反線性）。
- 影響：量子資訊不能像古典資料一樣備份，所以**量子錯誤更正**要用糾纏把一個邏輯 qubit 分散到多個實體 qubit 上。
- 正面用途：**量子金鑰分發（QKD）**的安全性就建立在竊聽者無法複製量子狀態、測量一定會留下擾動。

## 常見誤解
! 「量子電腦同時計算所有答案，所以一次就能得到全部結果」——錯。疊加讓運算同時作用在所有基底上，但測量只會得到一個結果；必須靠**干涉**讓正確答案的機率變大。

> 在操作區調整 θ，用不同的 shots 數量測量，觀察統計頻率怎麼收斂到理論機率（誤差約 1/√shots）。
`, 'measure');

  add('basic', 'dj', '干涉與 Deutsch–Jozsa 演算法', String.raw`
= Deutsch–Jozsa 是第一個展示「量子查詢比古典少很多」的演算法：給一個函數 f:{0,1}^n → {0,1}，保證它要嘛是**常數**（全部輸出相同），要嘛是**平衡**（一半 0、一半 1）。古典確定性演算法最壞要查詢 2^(n−1) + 1 次；量子只要**查詢 1 次**。

## 步驟
1. n 個輸入 qubit 全部做 H → 所有 x 的等權重疊加。
2. 查詢一次 **相位 oracle**：«|x⟩ → (−1)^{f(x)} |x⟩»（把 f 的值放進相位；實作上是用一個處於 |−⟩ 的輔助 qubit 做 phase kickback）。
3. 再對每個 qubit 做 H。
4. 測量：**全部為 0 的機率 = |(1/2^n) Σ (−1)^{f(x)}|²**。常數函數時所有項同號 → 機率 1；平衡函數時正負完全抵消 → 機率 0。

## 這個例子教我們什麼
- **疊加**讓一次查詢同時作用在所有輸入上；**干涉**（第二次 H）把「全域性質」轉換成可以測量的結果。
- 但它解的是「有保證」的人工問題，而且允許少量錯誤的古典隨機演算法也只需要幾次查詢，所以實用價值不高；**真正的指數加速要等到 Shor 演算法**，關鍵工具則是下一節的量子傅立葉轉換。

## Phase kickback
≡ U_f |x⟩|y⟩ = |x⟩|y ⊕ f(x)⟩，取 |y⟩ = |−⟩ 時 → (−1)^{f(x)} |x⟩|−⟩
- 目標 qubit 沒變，相位「踢回」控制暫存器。相位估計（QPE）與 Shor 演算法都用同樣的技巧。
`, 'dj');

  add('basic', 'limits', '量子計算的能力與限制', String.raw`
= 量子電腦不是「什麼都更快」的電腦。它對**具有特定數學結構**的問題有明顯加速：**因數分解與離散對數（指數級加速，Shor）**、**量子系統模擬**；對一般的**非結構化搜尋只有平方加速（Grover）**；目前**沒有證據顯示它能有效解 NP-complete 問題**。

| 問題 | 最佳古典 | 量子 | 加速 |
| 因數分解（RSA） | 次指數（GNFS） | 多項式（Shor） | 指數級 |
| 離散對數（DH、ECC） | 指數或次指數 | 多項式（Shor） | 指數級 |
| 無結構搜尋 N 筆 | O(N) | O(√N)（Grover） | 平方 |
| 量子化學、材料模擬 | 指數 | 多項式（特定問題） | 指數級（依問題） |
| 一般 NP-complete | 指數 | 目前已知仍為指數 | 不明顯 |

## 硬體現況的關鍵概念
- **雜訊與退相干（decoherence）**：qubit 很快失去量子特性，閘操作也有錯誤率；目前的機器屬於 **NISQ（含雜訊的中等規模）**時代。
- **量子錯誤更正**：用許多**實體 qubit** 編碼一個**邏輯 qubit**（例如 surface code），錯誤率要低於門檻才有效；一個邏輯 qubit 可能需要數百到上千個實體 qubit。
- 因此「多少 qubit 才能破解 RSA」要分清楚是**邏輯 qubit**還是**實體 qubit**，以及錯誤率與執行時間的假設。

## 和數位 IC 的對照
| 量子 | 數位 IC 類比 |
| qubit | 位元（但狀態是連續的複數向量） |
| 量子閘（unitary） | 可逆邏輯閘 |
| 量子電路深度 | 邏輯深度 / 關鍵路徑 |
| 錯誤更正碼 | ECC（但不能直接複製與讀取） |
| 控制電子學（低溫 CMOS） | 實際的數位 / 混訊 IC 工作 |

> 量子電腦需要大量**古典控制與即時解碼電路**（產生微波脈衝、即時解錯誤更正症狀），這也是數位 IC 工程師可以切入的領域。
`, '');

  // ============ 量子傅立葉 ============
  add('qft', 'dft2qft', '從 DFT 到量子傅立葉轉換（QFT）', String.raw`
= **QFT 就是作用在振幅上的離散傅立葉轉換**。對 N = 2^n：
≡ QFT |x⟩ = (1/√N) Σ_{y=0}^{N−1} e^{2πi·x·y/N} |y⟩
也就是把狀態向量 (c_0, …, c_{N−1}) 轉成它的 DFT（使用 1/√N 的對稱正規化，所以是么正的）。

## 為什麼它有用
- 古典 FFT 對長度 N = 2^n 的向量需要 O(n·2^n) 次運算；QFT 只需要 **O(n²) 個量子閘**——指數級更少。
- 但 QFT 的輸出存在**振幅**裡，**無法直接讀出全部 2^n 個係數**；它只有在演算法中「把週期或相位資訊集中成少數尖峰」時才有用（相位估計、找週期、Shor）。

## 乘積形式（推導電路的關鍵）
把 x 寫成二進位 x = x_{n−1}…x_1x_0，QFT 的結果可以拆成每個 qubit 各自的狀態相乘：
≡ QFT |x⟩ = ⊗_{l=1}^{n} (|0⟩ + e^{2πi·x/2^l} |1⟩) / √2
- 第 l 個輸出 qubit 的相位只和 x 的最低 l 個位元有關（«0.x_{l−1}…x_0» 的二進位小數）。
- 所以每個輸出 qubit 只需要一個 H 加上幾個「由較低位元控制的相位旋轉」，這就是下一節的電路。

## 基底輸入的例子
- QFT|0⟩ = 所有基底的等權重疊加（和 H^n|0⟩ 一樣）。
- QFT|x⟩ 的每個振幅大小都相同（1/√N），資訊全部在**相位**裡：相位隨 y 線性增加，斜率由 x 決定。

> 在操作區選擇輸入向量，比較「量子電路模擬的 QFT」與「古典 DFT」的結果，兩者應該完全一致（誤差在 1e−15 等級）。
`, 'dft');

  add('qft', 'qftcircuit', 'QFT 電路：H、受控相位與 SWAP', String.raw`
= n 個 qubit 的 QFT 電路由三種元件組成：**H 閘**、**受控相位旋轉 R_k = P(2π/2^k)**、最後的**SWAP（反轉位元順序）**。從最高位 qubit 開始：先做 H，再依序加上由較低位 qubit 控制的 R_2、R_3、…；接著處理下一個 qubit。

## 閘數量
- H：n 個；受控相位：n(n−1)/2 個；SWAP：⌊n/2⌋ 個 → **O(n²)**。
- 例如 n = 3：3 個 H、3 個受控相位（R_2、R_3、R_2）、1 個 SWAP。

## 近似 QFT（Approximate QFT）
- R_k 的旋轉角度 2π/2^k 隨 k 指數變小，k 很大時幾乎等於恆等運算。
- **只保留 k ≤ m 的旋轉**（m 約 log₂n 加幾位），閘數降到 **O(n log n)**，誤差很小；實際的大型電路（例如 Shor）都使用近似 QFT。
- 這和硬體設計中「捨棄貢獻很小的低位元」以換取面積的想法相同。

## 反 QFT
- 把電路**整個倒過來、角度取負號**（因為么正矩陣的反矩陣是共軛轉置）。
- 相位估計和 Shor 用的是反 QFT，把「相位中的資訊」轉回「可測量的基底」。

## 和 FFT 蝴蝶結構的對照
| FFT | QFT |
| 蝴蝶運算 | H 閘 |
| 旋轉因子（twiddle factor） | 受控相位 R_k |
| 位元反轉（bit reversal） | 最後的 SWAP |

> 在操作區改變 qubit 數與近似程度，觀察電路圖、閘數以及近似 QFT 與精確 QFT 的保真度（fidelity）。
`, 'qftc');

  add('qft', 'qpe', '量子相位估計（QPE）', String.raw`
= 給一個么正運算 U 和它的特徵向量 |u⟩，«U|u⟩ = e^{2πiφ}|u⟩»，QPE 用 t 個計數 qubit 估計相位 φ 的前 t 個二進位位數。它是 Shor 演算法、量子化學模擬等許多演算法的核心。

## 步驟
1. t 個計數 qubit 做 H，工作暫存器準備成 |u⟩。
2. 第 k 個計數 qubit 控制 **U^{2^k}**：因為 phase kickback，計數暫存器變成
≡ (1/√2^t) Σ_{y} e^{2πi·φ·y} |y⟩ |u⟩
3. 對計數暫存器做**反 QFT**，若 φ = y₀/2^t 剛好是 t 位二進位小數，就會得到 |y₀⟩。
4. 測量得到 y，估計 «φ ≈ y / 2^t»。

## 精度與成功機率
- φ 不是剛好 t 位小數時，結果會集中在最接近的 y 附近；**得到最接近值的機率至少 4/π² ≈ 40.5%**，誤差在 1 個 LSB 內的機率約 81% 以上。
- 想要 n 位精度且成功機率 ≥ 1 − ε，需要約 «t = n + ⌈log₂(2 + 1/(2ε))⌉» 個計數 qubit。
- 成本主要在 **受控 U^{2^k}**：若沒有辦法有效率地實作 U 的高次方，QPE 就不實用。Shor 演算法剛好可以用**重複平方**有效率地做模指數運算。

> 在操作區調整 φ 與計數 qubit 數 t：φ 剛好是 k/2^t 時會得到單一尖峰，否則分布在最接近的幾個值。
`, 'qpe');

  add('qft', 'period', '用 QFT 找週期', String.raw`
= 若一個疊加狀態在計數暫存器中**以週期 r 重複**：«Σ_j |x₀ + j·r⟩»，做 QFT 之後，機率會集中在 **Q/r 的整數倍**附近（Q = 2^t）。測量得到 y，就能從 «y/Q ≈ s/r» 推出週期 r。**這正是 Shor 演算法的量子部分要做的事**。

## 為什麼會出現尖峰
- 週期為 r 的序列做傅立葉轉換，頻譜只在 Q/r 的倍數有值（和訊號處理中週期訊號的頻譜是離散譜線一樣）。
- 起點 x₀ 只影響**相位**，不影響各尖峰的**機率**，所以不管工作暫存器坍縮到哪個值都沒關係。
- 若 r 整除 Q，尖峰剛好在 y = s·Q/r，每個機率 1/r；若 r 不整除 Q，尖峰會稍微散開，但仍集中在 s·Q/r 附近，需要用**連分數**還原 r（見 Shor 章節）。

## 和古典方法比較
- 古典要找週期，一般需要計算很多個 f(x) 才能發現重複（對大數幾乎不可能）。
- 量子只需要「同時計算所有 x 的 f(x)」一次，再用 QFT 把週期資訊集中成尖峰。

> 在操作區改變週期 r 與起點：r 整除 64 時尖峰很尖銳；r = 3、5、6、7 時尖峰會散開，但仍在 Q/r 的倍數附近。
`, 'period');

  // ============ Shor ============
  add('shor', 'rsa', 'RSA 與因數分解為什麼難', String.raw`
= RSA 的安全性建立在：**給 n = p·q（兩個大質數的乘積），很難找出 p、q**。公鑰 (n, e) 公開，私鑰 d 滿足 «e·d ≡ 1 (mod φ(n))»，其中 «φ(n) = (p−1)(q−1)»。**只要知道 p、q，就能算出 φ(n) 和 d**——所以「能因數分解 n」就等於「能破解 RSA」。

## RSA 流程
1. 選兩個大質數 p、q，計算 n = p·q、φ(n) = (p−1)(q−1)。
2. 選 e（常用 65537），計算 d = e⁻¹ mod φ(n)。
3. 加密：«c = m^e mod n»；解密：«m = c^d mod n»。
4. 簽章則是用 d「加密」、用 e 驗證。

## 古典因數分解有多難
- 試除法要試到 √n，對 2048-bit 的 n 完全不可能。
- 最好的古典演算法是**一般數域篩法（GNFS）**，複雜度是**次指數**：約 «exp(c·(ln n)^{1/3}·(ln ln n)^{2/3})»。
- 公開紀錄：2020 年用大量運算資源分解了 RSA-250（829 bit）；2048-bit 遠遠超出古典能力。

## Shor 改變了什麼
- Shor（1994）的量子演算法能在**多項式時間**內分解 n：主要成本是約 O((log n)³) 的模指數運算。
- 同樣的方法也能解**離散對數**，所以 **Diffie–Hellman、DSA、ECC（ECDH、ECDSA）都會被破解**。

> 在操作區用小質數產生 RSA 金鑰並加解密，體會「知道 p、q 就能算出 d」。
`, 'rsa');

  add('shor', 'order', '從因數分解到找週期（order finding）', String.raw`
= Shor 的核心觀察：**因數分解可以化約成「找週期」**。隨機選 a（和 N 互質），函數 «f(x) = a^x mod N» 是週期函數，最小週期 r 稱為 a 的**階（order）**：«a^r ≡ 1 (mod N)»。找到 r 之後，若 r 是偶數且 «a^{r/2} ≢ −1 (mod N)»，那麼 «gcd(a^{r/2} ± 1, N)» 就是 N 的非平凡因數。

## 為什麼成立
≡ a^r − 1 = (a^{r/2} − 1)(a^{r/2} + 1) ≡ 0 (mod N)
- N 整除這個乘積，但（在上述條件下）不整除其中任何一個因子，所以 N 的質因數一定分散在兩個因子中，用 gcd 就能取出。

## 完整的古典外框
1. 若 N 是偶數 → 因數 2。若 N 是質數的次方 → 用古典方法處理。
2. 隨機選 1 < a < N。若 gcd(a, N) > 1，運氣好直接得到因數。
3. **用量子電腦找出 a 的階 r**（唯一需要量子的步驟）。
4. 若 r 是奇數，或 a^{r/2} ≡ −1 (mod N)，換一個 a 重來。
5. 否則輸出 gcd(a^{r/2} − 1, N) 和 gcd(a^{r/2} + 1, N)。

## 成功機率
- 對於有至少兩個不同奇質因數的 N，隨機選的 a 有**至少 1/2 的機率**滿足條件，所以平均試幾次就會成功。

## 為什麼古典找週期很難
- 週期 r 可能和 N 一樣大（數百位數），逐一計算 a^x mod N 直到回到 1 需要指數時間。
- 量子電腦用疊加一次計算所有 x 的 a^x mod N，再用 QFT 找出週期。

> 在操作區輸入 N 和 a，看看 a^x mod N 的週期以及 gcd 怎麼得到因數。這裡用古典方法逐一計算（只適合小數字）。
`, 'order');

  add('shor', 'shorq', 'Shor 演算法的量子電路與完整模擬', String.raw`
= 量子部分做的事：**用相位估計找 a 的階 r**。兩組暫存器：**計數暫存器 t ≈ 2n 個 qubit**（n = N 的位元數），**工作暫存器 n 個 qubit**（存 a^x mod N）。

## 步驟
1. 計數暫存器全部 H → «(1/√Q) Σ_x |x⟩|1⟩»，Q = 2^t。
2. **受控模指數**：«|x⟩|1⟩ → |x⟩|a^x mod N⟩»。用重複平方：第 k 個計數 qubit 控制「乘上 a^{2^k} mod N」。
3. （可以測量工作暫存器，得到某個值 v；計數暫存器坍縮成所有滿足 a^x ≡ v 的 x，間隔正好是 r。）
4. 對計數暫存器做**反 QFT**（或 QFT，差別只是符號），機率集中在 **s·Q/r** 附近。
5. 測量得到 y，用**連分數**從 y/Q 找出 s/r 的分母 r，再用古典電腦驗證 a^r ≡ 1。

## 為什麼 t 要約 2n
- 要從 y/Q 唯一還原分母 r ≤ N，需要 |y/Q − s/r| < 1/(2r²)，因此 Q 至少要約 N²，也就是 t ≈ 2n。

## 資源（教科書版本）
- 邏輯 qubit：約 **2n 到 3n**（例如 Beauregard 電路用 2n + 3 個）。
- 閘數主要來自模指數運算：約 **O(n³)**（用較快的乘法可以降低）。
- 對 RSA-2048，n = 2048：數千個邏輯 qubit、數十億以上的閘操作，必須有量子錯誤更正，所以實體 qubit 數量遠大於邏輯 qubit。

## 關於本頁的模擬
- 用完整的狀態向量模擬：計數暫存器 t = 2n 個 qubit，直接計算反 QFT 之後每個 y 的機率。
- 只能模擬很小的 N（例如 15、21、35、55），因為狀態大小隨 qubit 數指數成長——這正說明了為什麼需要真正的量子電腦。

> 在操作區選擇 N 與 a，觀察機率分布的尖峰位置（Q/r 的倍數），按「測量」抽一個 y，跟著連分數與 gcd 的步驟得到因數。
`, 'shor');

  add('shor', 'contfrac', '連分數與後處理', String.raw`
= 測量得到 y 後，我們知道 «y/Q ≈ s/r»（s 是未知的整數）。**連分數展開**可以找出所有「分母不超過 N、又最接近 y/Q」的分數，其中一個的分母就是 r（或 r 的因數）。

## 連分數展開
≡ y/Q = a₀ + 1/(a₁ + 1/(a₂ + …))
- 依序取前幾項得到**漸近分數（convergents）** h_k/k_k，遞迴：«h_k = a_k·h_{k−1} + h_{k−2}»、«k_k = a_k·k_{k−1} + k_{k−2}»。
- 定理：若 |y/Q − s/r| < 1/(2r²)，則 s/r 一定是 y/Q 的漸近分數之一。

## 後處理的細節
1. 對每個分母 ≤ N 的漸近分數，檢查 a^{分母} ≡ 1 (mod N)。
2. 若 s 和 r 有公因數，分母只會是 r 的因數 → 試試分母的小倍數，或多量幾次取**最小公倍數**。
3. y = 0 不提供資訊，重新測量。
4. 得到 r 後再檢查 r 是否偶數、a^{r/2} ≢ −1。

## 例子：N = 15、a = 7
- 階 r = 4，取 t = 8（Q = 256），測量只會得到 0、64、128、192。
- y = 64 → 64/256 = 1/4 → r = 4 ✓；y = 192 → 3/4 → r = 4 ✓。
- y = 128 → 1/2 → 分母 2，但 7² mod 15 = 4 ≠ 1 → 試倍數 4 ✓。
- r = 4：7² = 49 ≡ 4，gcd(4 − 1, 15) = 3、gcd(4 + 1, 15) = 5 → 15 = 3 × 5。

> 在操作區輸入 y、Q 與上限 N，看連分數展開與每個漸近分數。
`, 'cf');

  add('shor', 'crack', '實戰：Shor 如何破解 RSA', String.raw`
= 攻擊者只知道**公鑰 (n, e)** 與**密文 c**。破解流程：**(1) 用 Shor 演算法分解 n = p·q** → **(2) 算出 φ(n) = (p−1)(q−1)** → **(3) 算出私鑰 d = e⁻¹ mod φ(n)** → **(4) 解密 m = c^d mod n**。整個流程中只有第 (1) 步需要量子電腦，其餘都是古典的快速運算。

## 逐步說明
1. **取得公開資訊**：憑證或通訊中的 n、e，以及截獲的密文 c（例如 TLS 握手中用 RSA 加密的 pre-master secret，或用 RSA 簽章的資料）。
2. **Shor 分解 n**：
   - 隨機選 a，量子電腦執行「找 a 的階 r」：H → 受控模指數 → 反 QFT → 測量 → 連分數。
   - 若 r 為偶數且 a^{r/2} ≢ −1 (mod n)，計算 gcd(a^{r/2} ± 1, n) 得到 p、q；否則換一個 a。
3. **重建私鑰**：φ(n) = (p−1)(q−1)，用延伸歐幾里得演算法求 d = e⁻¹ mod φ(n)。
4. **解密或偽造簽章**：有了 d，就能解開所有用這把公鑰加密的資料，也能偽造簽章。

## 對 RSA-2048 的意義
- 古典：GNFS 次指數時間，實際上不可行。
- 量子：多項式時間，但需要**大規模、具錯誤更正的量子電腦**。2025 年 Gidney 發表的估計認為，在特定的硬體假設下，用**少於一百萬個含雜訊的實體 qubit、約一週以內**就可能分解 RSA-2048；目前的量子硬體距離這個規模還很遠，但估計值一直在下降。
- **「先收集、後解密」（harvest now, decrypt later）**：攻擊者現在就可以儲存加密流量，等未來量子電腦成熟再解密；需要長期保密的資料**現在就應該遷移到 PQC**。

## 為什麼加大金鑰沒有用
- Shor 的成本只隨 n 的位元數**多項式成長**，把 RSA 從 2048 加大到 4096 bit 只增加幾倍的資源，不能根本解決問題。
- 真正的解法是換成**不依賴因數分解與離散對數**的演算法：ML-KEM、ML-DSA、SLH-DSA 等後量子密碼（見 PQC 頁面）。

> 操作區會用小質數產生 RSA 金鑰、加密一個訊息，然後**只用公鑰與密文**，透過模擬的 Shor 演算法分解 n、算出 d 並成功解密。
`, 'crack');

  add('shor', 'impact', '對密碼學的衝擊與後量子密碼（PQC）', String.raw`
= Shor 演算法破解所有**基於因數分解或離散對數**的公鑰密碼：**RSA、Diffie–Hellman、DSA、ECDH、ECDSA、EdDSA**。對稱式密碼與雜湊受到的是 **Grover 演算法的平方加速**，只要把金鑰 / 輸出長度加倍即可（例如 AES-256、SHA-384 以上）。

| 類型 | 演算法 | 量子威脅 | 對策 |
| 公鑰加密 / 金鑰交換 | RSA、DH、ECDH | Shor：完全破解 | 換成 ML-KEM（FIPS 203） |
| 數位簽章 | RSA、ECDSA、EdDSA | Shor：完全破解 | 換成 ML-DSA（FIPS 204）、SLH-DSA（FIPS 205） |
| 對稱加密 | AES | Grover：有效金鑰長度減半 | 使用 AES-256 |
| 雜湊 | SHA-2、SHA-3 | Grover / BHT：安全性下降 | 使用較長輸出 |

## 為什麼 ECC 比 RSA 更早受威脅
- 同等古典安全強度下，ECC 的金鑰短很多（256-bit ECC 約等於 3072-bit RSA），而 Shor 的資源和金鑰位元數有關，所以**破解 ECC-256 需要的邏輯 qubit 比 RSA-2048 少**。

## 遷移重點
- NIST 已於 2024 年發布 **FIPS 203（ML-KEM）、FIPS 204（ML-DSA）、FIPS 205（SLH-DSA）**。
- **混合模式（hybrid）**：過渡期同時使用傳統演算法與 PQC（例如 X25519 + ML-KEM），任一個沒被破解就安全。
- **Crypto agility**：系統要能更換演算法，不要把演算法寫死在硬體或協定中。
- 長期需要保密的資料（政府、醫療、金融、韌體簽章金鑰）優先遷移。

## 對安全晶片 / 加解密 IP 設計者
- **Secure boot 的簽章驗證**要支援 PQC（或至少保留升級路徑），因為 BootROM 無法事後修改。
- **硬體加速器**：ML-KEM / ML-DSA 需要 NTT、Keccak（SHAKE）、多項式運算單元；SLH-DSA 主要是大量雜湊運算。
- **側通道防護**：PQC 的 masking 與常數時間實作仍是研究重點。

> 本網站的「PQC 後量子密碼」頁面有 ML-KEM、ML-DSA、SLH-DSA 的完整介紹與線上運算。
`, 'impact');
})();
// ================= 量子演算法：介面與互動操作 =================
(() => {
  const root = document.getElementById('qaRoot');
  if (!root || !window.QA || !QA.TOPICS) return;
  const { Sim, G } = QA;
  const SECS = [['basic', '量子基礎'], ['qft', '量子傅立葉'], ['shor', 'Shor 演算法']];
  const T = QA.TOPICS;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $q = id => document.getElementById(id);
  const f3 = v => (Math.abs(v) < 5e-10 ? 0 : v).toFixed(3);
  const cstr = (r, i) => { const a = f3(r), b = Math.abs(i) < 5e-10 ? 0 : i; return (b === 0 ? a : (Math.abs(r) < 5e-10 ? '' : a) + (b >= 0 && Math.abs(r) >= 5e-10 ? '+' : (b < 0 ? '−' : '')) + Math.abs(b).toFixed(3) + 'i').replace(/^-/, '−'); };
  const ket = (x, n) => '|' + x.toString(2).padStart(n, '0') + '⟩';

  // ---------- 簡易標記 ----------
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/«(.+?)»/g, '<code>$1</code>').replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>').replace(/_\{([^}]+)\}/g, '<sub>$1</sub>');
  function md(src) {
    const L = String(src).replace(/^\n+|\s+$/g, '').split('\n'), out = []; let i = 0;
    const take = re => { const a = []; while (i < L.length && re.test(L[i])) a.push(L[i++].replace(re, '')); return a; };
    while (i < L.length) {
      const s = L[i];
      if (!s.trim()) { i++; continue; }
      if (/^## /.test(s)) { out.push('<h3>' + inline(s.slice(3)) + '</h3>'); i++; continue; }
      if (/^= /.test(s)) { out.push('<div class="qa-one">' + take(/^= /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^≡ /.test(s)) { out.push('<div class="qa-eq">' + take(/^≡ /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^> /.test(s)) { out.push('<div class="qa-tip">' + take(/^> /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^! /.test(s)) { out.push('<div class="qa-warn">' + take(/^! /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^\s*- /.test(s)) { out.push('<ul>' + take(/^\s*- /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>'); continue; }
      if (/^\d+\. /.test(s)) {
        const items = []; while (i < L.length && (/^\d+\. /.test(L[i]) || /^\s+- /.test(L[i]))) {
          if (/^\d+\. /.test(L[i])) items.push([L[i++].replace(/^\d+\. /, ''), []]); else items[items.length - 1][1].push(L[i++].replace(/^\s+- /, ''));
        }
        out.push('<ol>' + items.map(([t, sub]) => '<li>' + inline(t) + (sub.length ? '<ul>' + sub.map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>' : '') + '</li>').join('') + '</ol>'); continue;
      }
      if (/^\|/.test(s)) {
        const rows = take(/^(?=\|)/).map(r => r.replace(/^\||\|\s*$/g, '').split(' | ').map(c => c.trim()));
        out.push('<div class="qa-tblw"><table class="qa-t"><tr>' + rows[0].map(c => '<th>' + inline(c) + '</th>').join('') + '</tr>' + rows.slice(1).map(r => '<tr>' + r.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</table></div>'); continue;
      }
      const p = []; while (i < L.length && L[i].trim() && !/^(## |= |≡ |> |! |\s*- |\d+\. |\|)/.test(L[i])) p.push(L[i++]);
      out.push('<p>' + p.map(inline).join('<br>') + '</p>');
    }
    return out.join('');
  }

  // ---------- 繪圖工具 ----------
  function blochSVG(v, label = '') {
    const cx = 110, cy = 112, R = 82, P = (x, y, z) => [cx + R * (y * 0.95 - x * 0.42), cy + R * (x * 0.3 - z * 0.95)];
    const ring = f => { const pts = []; for (let k = 0; k <= 72; k++) { const a = k / 72 * 2 * Math.PI; pts.push(P(...f(a)).map(n => n.toFixed(1)).join(',')); } return pts.join(' '); };
    const [px, py] = P(v.x, v.y, v.z), [ox, oy] = P(0, 0, 0), len = Math.hypot(v.x, v.y, v.z);
    const ax = (x, y, z, t) => { const [a, b] = P(x, y, z); return `<text x="${a.toFixed(1)}" y="${b.toFixed(1)}" class="qa-ax">${t}</text>`; };
    const line = (a, b) => { const [x1, y1] = P(...a), [x2, y2] = P(...b); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="qa-axl"/>`; };
    return `<svg viewBox="0 0 220 228" class="qa-bloch" role="img" aria-label="Bloch 球">
<polyline points="${ring(a => [Math.cos(a), Math.sin(a), 0])}" class="qa-ring"/>
<polyline points="${ring(a => [0, Math.sin(a), Math.cos(a)])}" class="qa-ring2"/>
<polyline points="${ring(a => [Math.sin(a), 0, Math.cos(a)])}" class="qa-ring2"/>
${line([-1, 0, 0], [1, 0, 0])}${line([0, -1, 0], [0, 1, 0])}${line([0, 0, -1], [0, 0, 1])}
${ax(0, 0, 1.12, '|0⟩')}${ax(0, 0, -1.22, '|1⟩')}${ax(1.25, 0, 0, '|+⟩')}${ax(0, 1.18, 0, '|+i⟩')}${ax(-1.2, 0, 0, '|−⟩')}
<line x1="${ox}" y1="${oy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" class="qa-vec"/><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${len > 0.02 ? 5 : 3}" class="qa-dot"/>
${label ? `<text x="110" y="224" class="qa-ax" text-anchor="middle">${esc(label)}</text>` : ''}</svg>`;
  }
  // 機率長條（少量基底，含標籤）
  function bars(p, n, opt = {}) {
    const rows = []; for (let x = 0; x < p.length; x++) {
      if (opt.skipZero && p[x] < 1e-9) continue;
      const w = (p[x] * 100).toFixed(1);
      rows.push(`<div class="qa-bar${opt.hi && opt.hi.has(x) ? ' hi' : ''}"><span class="lb">${opt.label ? opt.label(x) : ket(x, n)}</span><span class="tr"><i style="width:${w}%"></i></span><span class="v">${(p[x] * 100).toFixed(opt.dp ?? 1)}%</span></div>`);
    }
    return `<div class="qa-bars">${rows.join('')}</div>`;
  }
  // 大量基底的機率分布（SVG）
  function spectrum(p, opt = {}) {
    const W = 640, H = 170, n = p.length, mx = Math.max(...p, 1e-12), bw = W / n;
    let d = ''; for (let i = 0; i < n; i++) { if (p[i] < mx * 1e-4) continue; const h = p[i] / mx * (H - 24); d += `M${(i * bw + bw / 2).toFixed(2)} ${H - 16}v${(-h).toFixed(1)}`; }
    const marks = (opt.marks || []).map(m => `<line x1="${((m + 0.5) * bw).toFixed(1)}" y1="4" x2="${((m + 0.5) * bw).toFixed(1)}" y2="${H - 16}" class="qa-mk"/>`).join('');
    const sel = opt.sel != null ? `<circle cx="${((opt.sel + 0.5) * bw).toFixed(1)}" cy="${H - 16 - p[opt.sel] / mx * (H - 24)}" r="5" class="qa-sel"/>` : '';
    const ticks = [0, n / 4, n / 2, 3 * n / 4, n - 1].map(t => `<text x="${((t + 0.5) * bw).toFixed(1)}" y="${H - 2}" class="qa-ax" text-anchor="middle">${Math.round(t)}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="qa-spec" preserveAspectRatio="none" role="img" aria-label="機率分布">${marks}<path d="${d}" class="qa-sp" style="stroke-width:${Math.max(1.2, Math.min(bw * 0.8, 14)).toFixed(1)}"/>${sel}${ticks}</svg>`;
  }
  // 振幅表
  function ampTable(s, opt = {}) {
    const rows = []; for (let x = 0; x < s.N; x++) {
      const pr = s.re[x] ** 2 + s.im[x] ** 2; if (opt.skipZero && pr < 1e-12) continue;
      const ph = Math.atan2(s.im[x], s.re[x]) * 180 / Math.PI;
      rows.push(`<tr><td>${ket(x, s.n)}</td><td>${cstr(s.re[x], s.im[x])}</td><td>${(pr * 100).toFixed(1)}%</td><td>${pr < 1e-12 ? '—' : (Math.abs(ph) < 0.05 ? 0 : ph).toFixed(1) + '°'}</td></tr>`);
    }
    return `<div class="qa-tblw"><table class="qa-t qa-num"><tr><th>基底</th><th>振幅</th><th>機率</th><th>相位</th></tr>${rows.join('')}</table></div>`;
  }

  // ---------- 各主題的操作區 ----------
  const D = {};

  D.bloch = el => {
    el.innerHTML = `<div class="qa-row"><label>θ <input type="range" id="qbT" min="0" max="180" value="60"></label><span id="qbTv"></span>
<label>φ <input type="range" id="qbP" min="0" max="360" value="45"></label><span id="qbPv"></span></div>
<div class="qa-row">${[['|0⟩', 0, 0], ['|1⟩', 180, 0], ['|+⟩', 90, 0], ['|−⟩', 90, 180], ['|+i⟩', 90, 90], ['|−i⟩', 90, 270]].map(([n, t, p]) => `<button type="button" class="b sm" data-t="${t}" data-p="${p}">${n}</button>`).join('')}</div>
<div class="qa-split"><div id="qbS"></div><div id="qbI"></div></div>`;
    const up = () => {
      const th = +$q('qbT').value * Math.PI / 180, ph = +$q('qbP').value * Math.PI / 180;
      $q('qbTv').textContent = $q('qbT').value + '°'; $q('qbPv').textContent = $q('qbP').value + '°';
      const s = new Sim(1); s.re[0] = Math.cos(th / 2); s.re[1] = Math.cos(ph) * Math.sin(th / 2); s.im[1] = Math.sin(ph) * Math.sin(th / 2);
      $q('qbS').innerHTML = blochSVG(s.bloch(0));
      $q('qbI').innerHTML = `<p class="qa-st">|ψ⟩ = ${cstr(s.re[0], 0)} |0⟩ + (${cstr(s.re[1], s.im[1])}) |1⟩</p>` + bars(s.probs(), 1) + ampTable(s);
    };
    el.addEventListener('input', up);
    el.addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (!b) return; $q('qbT').value = b.dataset.t; $q('qbP').value = b.dataset.p; up(); });
    up();
  };

  D.gates = el => {
    const NAMES = { X: 'X', Y: 'Y', Z: 'Z', H: 'H', S: 'S', Sdg: 'S†', T: 'T', Tdg: 'T†' };
    let s = new Sim(1), seq = [], last = null;
    el.innerHTML = `<div class="qa-row">${Object.entries(NAMES).map(([k, n]) => `<button type="button" class="b sm" data-g="${k}">${n}</button>`).join('')}
<button type="button" class="b sm" data-r="x">Rx(π/4)</button><button type="button" class="b sm" data-r="y">Ry(π/4)</button><button type="button" class="b sm" data-r="z">Rz(π/4)</button>
<button type="button" class="b sm ghost" data-reset="1">重設為 |0⟩</button></div>
<p class="qa-st" id="qgSeq"></p><div class="qa-split"><div id="qgS"></div><div id="qgI"></div></div>`;
    const matStr = m => `[[${cstr(m[0], m[1])}, ${cstr(m[2], m[3])}], [${cstr(m[4], m[5])}, ${cstr(m[6], m[7])}]]`;
    const up = () => {
      $q('qgSeq').innerHTML = '電路：|0⟩ ' + (seq.length ? '→ ' + seq.map(esc).join(' → ') : '') + (last ? `　｜　最後一個閘的矩陣：<code>${matStr(last)}</code>` : '');
      $q('qgS').innerHTML = blochSVG(s.bloch(0)); $q('qgI').innerHTML = bars(s.probs(), 1) + ampTable(s);
    };
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.reset) { s = new Sim(1); seq = []; last = null; }
      else if (b.dataset.g) { last = G[b.dataset.g]; s.apply(0, last); seq.push(NAMES[b.dataset.g]); }
      else if (b.dataset.r) { last = { x: QA.RX, y: QA.RY, z: QA.RZ }[b.dataset.r](Math.PI / 4); s.apply(0, last); seq.push('R' + b.dataset.r + '(π/4)'); }
      up();
    });
    up();
  };

  D.circuit = el => {
    let n = 2, ops = [];
    const PRESET = {
      bell: [2, [['H', 0], ['CNOT', 1, 0]]], ghz: [3, [['H', 0], ['CNOT', 1, 0], ['CNOT', 2, 1]]],
      uni: [3, [['H', 0], ['H', 1], ['H', 2]]], bm: [2, [['X', 0], ['H', 0], ['CNOT', 1, 0]]]
    };
    el.innerHTML = `<div class="qa-row"><span>預設電路：</span><button type="button" class="b sm" data-p="bell">Bell 態</button><button type="button" class="b sm" data-p="bm">Bell 態 (|00⟩−|11⟩)</button><button type="button" class="b sm" data-p="ghz">GHZ 態（3 qubit）</button><button type="button" class="b sm" data-p="uni">均勻疊加（3 qubit）</button></div>
<div class="qa-row"><label>qubit 數 <select id="qcN"><option>2</option><option>3</option></select></label>
<label>閘 <select id="qcG">${['H', 'X', 'Y', 'Z', 'S', 'T', 'CNOT', 'CZ', 'SWAP'].map(g => `<option>${g}</option>`).join('')}</select></label>
<label>目標 <select id="qcT"></select></label><label id="qcCl">控制 <select id="qcC"></select></label>
<button type="button" class="b sm pri" id="qcAdd">加入</button><button type="button" class="b sm" id="qcUndo">復原</button><button type="button" class="b sm ghost" id="qcClr">清除</button></div>
<div id="qcDiag"></div><div class="qa-split"><div id="qcP"></div><div id="qcA"></div></div>
<div class="qa-row"><button type="button" class="b sm" id="qcShot">測量 1000 次</button><span id="qcShotR" class="qa-st"></span></div>`;
    const fillSel = () => { const o = [...Array(n).keys()].map(i => `<option value="${i}">q${i}</option>`).join(''); $q('qcT').innerHTML = o; $q('qcC').innerHTML = o; $q('qcC').value = n > 1 ? 1 : 0; $q('qcN').value = n; };
    const run = () => { const s = new Sim(n); for (const [g, t, c] of ops) { if (g === 'CNOT') s.apply(t, G.X, [c]); else if (g === 'CZ') s.apply(t, G.Z, [c]); else if (g === 'SWAP') s.swap(t, c); else s.apply(t, G[g]); } return s; };
    const diag = () => {
      const col = ops.map(([g, t, c]) => { const cells = Array(n).fill('─'); if (g === 'SWAP') { cells[t] = '×'; cells[c] = '×'; } else if (g === 'CNOT') { cells[c] = '●'; cells[t] = '⊕'; } else if (g === 'CZ') { cells[c] = '●'; cells[t] = '●'; } else cells[t] = g; return cells; });
      const rows = []; for (let q = n - 1; q >= 0; q--) rows.push(`<tr><th>q${q}</th><td>|0⟩</td>${col.map(c => `<td class="${c[q] === '─' ? 'w' : 'g'}">${c[q]}</td>`).join('')}<td class="w">─</td></tr>`);
      return `<div class="qa-tblw"><table class="qa-circ">${rows.join('')}</table></div>`;
    };
    const up = () => {
      const s = run(); $q('qcDiag').innerHTML = diag();
      let ent = ''; if (n === 2) { const a = (x, y) => [s.re[x], s.im[x]]; const [r0, i0] = a(0), [r3, i3] = a(3), [r1, i1] = a(1), [r2, i2] = a(2); const cr = (r0 * r3 - i0 * i3) - (r1 * r2 - i1 * i2), ci = (r0 * i3 + i0 * r3) - (r1 * i2 + i1 * r2); ent = `<p class="qa-st">糾纏程度（concurrence）C = ${(2 * Math.hypot(cr, ci)).toFixed(3)}${2 * Math.hypot(cr, ci) > 0.999 ? '（最大糾纏）' : 2 * Math.hypot(cr, ci) < 1e-6 ? '（沒有糾纏，可分解）' : ''}</p>`; }
      $q('qcP').innerHTML = bars(s.probs(), n) + ent; $q('qcA').innerHTML = ampTable(s, { skipZero: true }); $q('qcShotR').textContent = '';
      $q('qcCl').style.display = ['CNOT', 'CZ', 'SWAP'].includes($q('qcG').value) ? '' : 'none';
    };
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.p) { [n, ops] = [PRESET[b.dataset.p][0], PRESET[b.dataset.p][1].map(o => [...o])]; fillSel(); }
      else if (b.id === 'qcAdd') { const g = $q('qcG').value, t = +$q('qcT').value, c = +$q('qcC').value; if (['CNOT', 'CZ', 'SWAP'].includes(g) && t === c) { $q('qcShotR').textContent = '控制與目標不能是同一個 qubit'; return; } ops.push(['CNOT', 'CZ', 'SWAP'].includes(g) ? [g, t, c] : [g, t]); }
      else if (b.id === 'qcUndo') ops.pop(); else if (b.id === 'qcClr') ops = [];
      else if (b.id === 'qcShot') { const cnt = QA.sample(run().probs(), 1000); $q('qcShotR').textContent = '結果：' + [...cnt].map((c, x) => c ? ket(x, n) + ' × ' + c : '').filter(Boolean).join('、'); return; }
      else return;
      up();
    });
    $q('qcN').addEventListener('change', () => { n = +$q('qcN').value; ops = ops.filter(o => o.slice(1).every(q => q < n)); fillSel(); up(); });
    $q('qcG').addEventListener('change', up);
    fillSel(); [n, ops] = [2, PRESET.bell[1].map(o => [...o])]; fillSel(); up();
  };

  D.measure = el => {
    el.innerHTML = `<div class="qa-row"><label>θ（決定 P(1) = sin²(θ/2)）<input type="range" id="qmT" min="0" max="180" value="60"></label><span id="qmTv"></span></div>
<div class="qa-row">${[1, 10, 100, 1000, 10000, 100000].map(k => `<button type="button" class="b sm" data-k="${k}">測量 ${k.toLocaleString()} 次</button>`).join('')}</div>
<div id="qmR"></div><h4>部分測量：Bell 態 (|00⟩ + |11⟩)/√2</h4><div class="qa-row"><button type="button" class="b sm" id="qmB">只量 q0 一次</button><span id="qmBr" class="qa-st"></span></div>`;
    const p1 = () => Math.sin(+$q('qmT').value * Math.PI / 360) ** 2;
    const up = k => {
      $q('qmTv').textContent = $q('qmT').value + '°，理論 P(0) = ' + ((1 - p1()) * 100).toFixed(1) + '%、P(1) = ' + (p1() * 100).toFixed(1) + '%';
      if (!k) { $q('qmR').innerHTML = ''; return; }
      const c = QA.sample([1 - p1(), p1()], k), f1 = c[1] / k;
      $q('qmR').innerHTML = (k === 1 ? `<p class="qa-st">量到 <b>${c[1] ? 1 : 0}</b>，狀態坍縮成 ${c[1] ? '|1⟩' : '|0⟩'}；再量一次一定得到同樣結果。</p>` : '') +
        bars([c[0] / k, c[1] / k], 1, { dp: 2 }) + `<p class="qa-st">統計頻率 P(1) = ${(f1 * 100).toFixed(2)}%，和理論差 ${((f1 - p1()) * 100).toFixed(2)}%（預期誤差約 ±${(100 * Math.sqrt(p1() * (1 - p1()) / k)).toFixed(2)}%）</p>`;
    };
    el.addEventListener('input', () => up(0));
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.k) up(+b.dataset.k);
      if (b.id === 'qmB') { const r = Math.random() < 0.5 ? 0 : 1; $q('qmBr').textContent = `q0 量到 ${r} → 狀態坍縮成 |${r}${r}⟩，q1 不必量就確定是 ${r}`; }
    });
    up(0);
  };

  D.dj = el => {
    const n = 3, FN = {
      c0: ['常數 f(x) = 0', x => 0], c1: ['常數 f(x) = 1', x => 1], b0: ['平衡 f(x) = x₀', x => x & 1],
      bx: ['平衡 f(x) = x₀ ⊕ x₁ ⊕ x₂', x => (x ^ x >> 1 ^ x >> 2) & 1], br: ['平衡（隨機）', null]
    };
    let rnd = null;
    el.innerHTML = `<div class="qa-row"><label>函數 <select id="qdF">${Object.entries(FN).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select></label><button type="button" class="b sm" id="qdR">重新產生隨機平衡函數</button></div><div id="qdO"></div>`;
    const mkRand = () => { const xs = [...Array(8).keys()].sort(() => Math.random() - 0.5).slice(0, 4); rnd = x => xs.includes(x) ? 1 : 0; };
    const up = () => {
      const k = $q('qdF').value, f = k === 'br' ? rnd : FN[k][1];
      const s = new Sim(n); for (let q = 0; q < n; q++) s.apply(q, G.H);
      for (let x = 0; x < 8; x++) if (f(x)) { s.re[x] = -s.re[x]; s.im[x] = -s.im[x]; }
      const mid = s.clone(); for (let q = 0; q < n; q++) s.apply(q, G.H);
      const p = s.probs();
      $q('qdO').innerHTML = `<p class="qa-st">真值表：${[...Array(8).keys()].map(x => x.toString(2).padStart(3, '0') + '→' + f(x)).join('　')}</p>
<h4>查詢 oracle 之後（相位帶有 f）</h4>${ampTable(mid)}<h4>再做 H 之後的測量機率</h4>${bars(p, n)}
<div class="${p[0] > 0.5 ? 'qa-tip' : 'qa-warn'}">P(|000⟩) = ${(p[0] * 100).toFixed(1)}% → 判定為<b>${p[0] > 0.5 ? '常數' : '平衡'}</b>函數（只查詢 1 次）</div>`;
    };
    $q('qdF').addEventListener('change', up); $q('qdR').addEventListener('click', () => { mkRand(); $q('qdF').value = 'br'; up(); });
    mkRand(); up();
  };

  D.dft = el => {
    el.innerHTML = `<div class="qa-row"><label>qubit 數 <select id="qtN"><option>3</option><option selected>4</option><option>5</option></select></label>
<label>輸入 <select id="qtK"><option value="basis">基底 |x⟩</option><option value="per">週期性疊加</option><option value="rand">隨機狀態</option></select></label>
<label id="qtXl">x / 週期 <input type="number" id="qtX" value="3" min="0" style="width:5em"></label></div><div id="qtO"></div>`;
    const phase = (r, i) => { const pr = Math.hypot(r, i); if (pr < 1e-9) return ''; const a = Math.atan2(i, r); return `<svg viewBox="-12 -12 24 24" class="qa-ph"><circle r="10" class="qa-ring2"/><line x1="0" y1="0" x2="${(10 * Math.cos(a)).toFixed(2)}" y2="${(-10 * Math.sin(a)).toFixed(2)}" class="qa-vec"/></svg>`; };
    const up = () => {
      const n = +$q('qtN').value, N = 1 << n, k = $q('qtK').value, v = Math.max(0, Math.min(N - 1, Math.floor(+$q('qtX').value) || 0));
      const s = new Sim(n);
      if (k === 'basis') s.setBasis(v);
      else if (k === 'per') { const r = Math.max(1, v || 1); s.re.fill(0); let c = 0; for (let x = 0; x < N; x += r) { s.re[x] = 1; c++; } for (let x = 0; x < N; x++) s.re[x] /= Math.sqrt(c); }
      else { let t = 0; for (let x = 0; x < N; x++) { s.re[x] = Math.random() - 0.5; s.im[x] = Math.random() - 0.5; t += s.re[x] ** 2 + s.im[x] ** 2; } t = Math.sqrt(t); for (let x = 0; x < N; x++) { s.re[x] /= t; s.im[x] /= t; } }
      const [dr, di] = QA.dft(s.re, s.im), out = s.clone().qft();
      let err = 0; for (let y = 0; y < N; y++) err = Math.max(err, Math.abs(dr[y] - out.re[y]), Math.abs(di[y] - out.im[y]));
      const rows = []; for (let y = 0; y < N; y++) rows.push(`<tr><td>${ket(y, n)}</td><td>${cstr(s.re[y], s.im[y])}</td><td>${cstr(out.re[y], out.im[y])}</td><td>${phase(out.re[y], out.im[y])}</td><td>${cstr(dr[y], di[y])}</td></tr>`);
      $q('qtO').innerHTML = `<div class="qa-tblw"><table class="qa-t qa-num"><tr><th>基底</th><th>輸入振幅</th><th>QFT 電路輸出</th><th>相位</th><th>古典 DFT</th></tr>${rows.join('')}</table></div>
<p class="qa-st">QFT 電路（${n} 個 H、${n * (n - 1) / 2} 個受控相位、${n >> 1} 個 SWAP）與古典 DFT 的最大差異：${err.toExponential(2)}</p>`;
    };
    el.addEventListener('input', up); el.addEventListener('change', up); up();
  };

  D.qftc = el => {
    el.innerHTML = `<div class="qa-row"><label>qubit 數 n <select id="qcn">${[2, 3, 4, 5, 6, 8].map(v => `<option${v === 4 ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
<label>近似：只保留 R_k，k ≤ <select id="qcm"><option value="99">全部（精確）</option>${[2, 3, 4, 5].map(v => `<option>${v}</option>`).join('')}</select></label></div><div id="qcO"></div>`;
    const draw = (n, m) => {
      const gates = []; for (let j = n - 1; j >= 0; j--) { gates.push(['H', j]); for (let k = j - 1; k >= 0; k--) { const kk = j - k + 1; if (kk <= m) gates.push(['R', j, k, kk]); } }
      for (let i = 0; i < n >> 1; i++) gates.push(['SW', i, n - 1 - i]);
      const dx = 46, W = 60 + gates.length * dx + 30, H = 30 + n * 40, y = q => 20 + (n - 1 - q) * 40;
      let g = ''; for (let q = 0; q < n; q++) g += `<line x1="40" y1="${y(q)}" x2="${W - 10}" y2="${y(q)}" class="qa-wire"/><text x="4" y="${y(q) + 4}" class="qa-ax">q${q}</text>`;
      gates.forEach((gt, i) => {
        const x = 60 + i * dx;
        if (gt[0] === 'H') g += `<rect x="${x - 13}" y="${y(gt[1]) - 13}" width="26" height="26" rx="4" class="qa-gate"/><text x="${x}" y="${y(gt[1]) + 5}" class="qa-gt">H</text>`;
        else if (gt[0] === 'R') g += `<line x1="${x}" y1="${y(gt[2])}" x2="${x}" y2="${y(gt[1])}" class="qa-ctl"/><circle cx="${x}" cy="${y(gt[2])}" r="4" class="qa-cd"/><rect x="${x - 15}" y="${y(gt[1]) - 13}" width="30" height="26" rx="4" class="qa-gate r"/><text x="${x}" y="${y(gt[1]) + 5}" class="qa-gt">R${gt[3]}</text>`;
        else g += `<line x1="${x}" y1="${y(gt[1])}" x2="${x}" y2="${y(gt[2])}" class="qa-ctl"/><text x="${x}" y="${y(gt[1]) + 5}" class="qa-gt">×</text><text x="${x}" y="${y(gt[2]) + 5}" class="qa-gt">×</text>`;
      });
      return [`<div class="qa-svgw"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="qa-cirsvg">${g}</svg></div>`, gates];
    };
    const up = () => {
      const n = +$q('qcn').value, m = +$q('qcm').value, [svg, gates] = draw(n, m);
      const nr = gates.filter(g => g[0] === 'R').length;
      // 保真度：隨機輸入，精確 vs 近似
      let fid = 1;
      if (m < 99) {
        let tot = 0; const trials = 5;
        for (let t = 0; t < trials; t++) {
          const s = new Sim(n); let z = 0; for (let x = 0; x < s.N; x++) { s.re[x] = Math.random() - 0.5; s.im[x] = Math.random() - 0.5; z += s.re[x] ** 2 + s.im[x] ** 2; } z = Math.sqrt(z); for (let x = 0; x < s.N; x++) { s.re[x] /= z; s.im[x] /= z; }
          const a = s.clone().qft(), b = s.clone();
          for (let j = n - 1; j >= 0; j--) { b.apply(j, G.H); for (let k = j - 1; k >= 0; k--) if (j - k + 1 <= m) b.apply(j, QA.P(Math.PI / (1 << (j - k))), [k]); }
          for (let i = 0; i < n >> 1; i++) b.swap(i, n - 1 - i);
          let ir = 0, ii = 0; for (let x = 0; x < s.N; x++) { ir += a.re[x] * b.re[x] + a.im[x] * b.im[x]; ii += a.re[x] * b.im[x] - a.im[x] * b.re[x]; }
          tot += ir * ir + ii * ii;
        }
        fid = tot / trials;
      }
      $q('qcO').innerHTML = svg + `<p class="qa-st">H：${n} 個　受控相位：${nr} 個（精確版 ${n * (n - 1) / 2} 個）　SWAP：${n >> 1} 個　｜　${m < 99 ? `近似 QFT 與精確 QFT 的平均保真度：${(fid * 100).toFixed(4)}%` : '精確 QFT'}</p>
<p class="qa-st">R_k = P(2π/2^k)：R2 = 90°、R3 = 45°、R4 = 22.5°…；畫面上方是最高位 qubit。</p>`;
    };
    el.addEventListener('change', up); up();
  };

  D.qpe = el => {
    el.innerHTML = `<div class="qa-row"><label>真實相位 φ <input type="range" id="qpP" min="0" max="1000" value="333"></label><span id="qpPv"></span>
<label>計數 qubit t <select id="qpT">${[3, 4, 5, 6, 7, 8, 9].map(v => `<option${v === 5 ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
<button type="button" class="b sm" id="qpX">設成 5/32（剛好 5 位）</button></div><div id="qpO"></div>`;
    const up = () => {
      const phi = +$q('qpP').value / 1000, t = +$q('qpT').value, Q = 1 << t, p = new Float64Array(Q);
      for (let y = 0; y < Q; y++) { const d = phi - y / Q; let sr = 0, si = 0; for (let k = 0; k < Q; k++) { sr += Math.cos(2 * Math.PI * k * d); si += Math.sin(2 * Math.PI * k * d); } p[y] = (sr * sr + si * si) / (Q * Q); }
      const best = p.indexOf(Math.max(...p)), near = Math.round(phi * Q) % Q;
      $q('qpPv').textContent = 'φ = ' + phi.toFixed(3) + '（二進位 0.' + Math.floor(phi * 2 ** 12).toString(2).padStart(12, '0') + '…）';
      $q('qpO').innerHTML = (Q <= 64 ? bars(p, t, { label: y => `${y}（${(y / Q).toFixed(4)}）`, hi: new Set([best]) }) : spectrum(p, { sel: best })) +
        `<p class="qa-st">最可能的測量值 y = ${best} → 估計 φ ≈ ${best}/${Q} = ${(best / Q).toFixed(5)}（真實 ${phi.toFixed(5)}，誤差 ${Math.abs(best / Q - phi).toFixed(5)}，解析度 1/${Q} = ${(1 / Q).toFixed(5)}）；得到最接近值的機率 ${(p[near] * 100).toFixed(1)}%（理論下限 4/π² ≈ 40.5%）</p>`;
    };
    el.addEventListener('input', up); el.addEventListener('change', up);
    $q('qpX').addEventListener('click', () => { $q('qpT').value = 5; $q('qpP').value = Math.round(5 / 32 * 1000); up(); });
    up();
  };

  D.period = el => {
    el.innerHTML = `<div class="qa-row"><label>週期 r <select id="qrR">${[2, 3, 4, 5, 6, 7, 8, 10, 12, 16].map(v => `<option${v === 4 ? ' selected' : ''}>${v}</option>`).join('')}</select></label><label>起點 x₀ <input type="number" id="qrX" value="1" min="0" style="width:4em"></label><span class="qa-st">計數暫存器 6 個 qubit（Q = 64）</span></div><div id="qrO"></div>`;
    const up = () => {
      const r = +$q('qrR').value, x0 = Math.max(0, Math.min(r - 1, Math.floor(+$q('qrX').value) || 0)), n = 6, Q = 64, s = new Sim(n);
      s.re.fill(0); let c = 0; for (let x = x0; x < Q; x += r) { s.re[x] = 1; c++; } for (let x = 0; x < Q; x++) s.re[x] /= Math.sqrt(c);
      const inP = s.probs(); s.qft(); const p = s.probs();
      const marks = []; for (let k = 0; k < r; k++) marks.push(Math.round(k * Q / r));
      $q('qrO').innerHTML = `<h4>QFT 前：|x₀⟩、|x₀+r⟩、|x₀+2r⟩… 的等權重疊加</h4>${spectrum(inP)}<h4>QFT 後：機率集中在 Q/r = ${(Q / r).toFixed(2)} 的倍數附近（虛線）</h4>${spectrum(p, { marks })}
<p class="qa-st">${Q % r === 0 ? `r 整除 64：只在 ${marks.join('、')} 出現尖峰，每個約 ${(100 / r).toFixed(1)}%` : `r 不整除 64：尖峰散開在 ${marks.join('、')} 附近，需要用連分數還原 r`}。起點 x₀ 只影響相位，不影響這張機率圖。</p>`;
    };
    el.addEventListener('input', up); el.addEventListener('change', up); up();
  };

  // ---------- RSA / Shor ----------
  const PR = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31];
  const modinv = (e, m) => { let [a, b, x0, x1] = [BigInt(e), BigInt(m), 0n, 1n]; const M = BigInt(m); if (M === 1n) return 0n; while (a > 1n) { if (b === 0n) return null; const q = a / b; [a, b] = [b, a % b]; [x0, x1] = [x1 - q * x0, x0]; } return ((x1 % M) + M) % M; };
  const bpow = (b, e, m) => { let r = 1n; b = BigInt(b) % BigInt(m); e = BigInt(e); const M = BigInt(m); while (e > 0n) { if (e & 1n) r = r * b % M; b = b * b % M; e >>= 1n; } return r; };
  const pickE = phi => { for (const e of [3, 5, 7, 11, 13, 17, 19, 23, 65537]) if (e < phi && QA.gcd(e, phi) === 1) return e; return 0; };

  D.rsa = el => {
    el.innerHTML = `<div class="qa-row"><label>p <select id="raP">${PR.map(v => `<option${v === 11 ? ' selected' : ''}>${v}</option>`).join('')}</select></label><label>q <select id="raQ">${PR.map(v => `<option${v === 23 ? ' selected' : ''}>${v}</option>`).join('')}</select></label><label>明文 m <input type="number" id="raM" value="42" min="0" style="width:6em"></label></div><div id="raO"></div>`;
    const up = () => {
      const p = +$q('raP').value, q = +$q('raQ').value;
      if (p === q) { $q('raO').innerHTML = '<div class="qa-warn">p 和 q 必須是不同的質數</div>'; return; }
      const n = p * q, phi = (p - 1) * (q - 1), e = pickE(phi), d = Number(modinv(e, phi)), m = Math.max(0, Math.min(n - 1, Math.floor(+$q('raM').value) || 0));
      const c = Number(bpow(m, e, n)), m2 = Number(bpow(c, d, n));
      $q('raO').innerHTML = `<div class="qa-tblw"><table class="qa-t"><tr><th>步驟</th><th>計算</th><th>結果</th></tr>
<tr><td>模數</td><td>n = p × q = ${p} × ${q}</td><td><b>${n}</b>（公開）</td></tr><tr><td>φ(n)</td><td>(p−1)(q−1) = ${p - 1} × ${q - 1}</td><td>${phi}（秘密）</td></tr>
<tr><td>公鑰指數</td><td>和 φ(n) 互質的 e</td><td><b>e = ${e}</b>（公開）</td></tr><tr><td>私鑰</td><td>d = e⁻¹ mod φ(n)</td><td><b>d = ${d}</b>（e·d mod φ = ${e * d % phi}）</td></tr>
<tr><td>加密</td><td>c = m^e mod n = ${m}^${e} mod ${n}</td><td><b>c = ${c}</b></td></tr><tr><td>解密</td><td>m = c^d mod n = ${c}^${d} mod ${n}</td><td><b>${m2}</b>${m2 === m ? ' ✓' : ' ✗'}</td></tr></table></div>
<p class="qa-st">攻擊者只看得到 n = ${n} 和 e = ${e}。這裡的 n 很小，試除法馬上就能分解；真實的 RSA-2048 中 n 有 617 位十進位數字，古典電腦無法分解——但 Shor 演算法可以。</p>`;
    };
    el.addEventListener('input', up); el.addEventListener('change', up); up();
  };

  D.order = el => {
    el.innerHTML = `<div class="qa-row"><label>N <input type="number" id="qoN" value="21" min="4" style="width:6em"></label><label>a <input type="number" id="qoA" value="2" min="2" style="width:6em"></label></div><div id="qoO"></div>`;
    const up = () => {
      const N = Math.floor(+$q('qoN').value), a = Math.floor(+$q('qoA').value);
      if (!(N >= 4 && N <= 100000 && a >= 2 && a < N)) { $q('qoO').innerHTML = '<div class="qa-warn">請輸入 4 ≤ N ≤ 100000、2 ≤ a < N</div>'; return; }
      const g = QA.gcd(a, N); if (g > 1) { $q('qoO').innerHTML = `<div class="qa-tip">gcd(${a}, ${N}) = ${g}，運氣很好：直接得到因數 ${g} × ${N / g}（不需要量子步驟）</div>`; return; }
      const r = QA.order(a, N), show = Math.min(r + 2, 40), vals = []; let v = 1; for (let x = 0; x < show; x++) { vals.push(v); v = v * a % N; }
      let res = `<div class="qa-tblw"><table class="qa-t qa-num"><tr><th>x</th>${vals.map((_, x) => `<td>${x}</td>`).join('')}</tr><tr><th>${a}^x mod ${N}</th>${vals.map((u, x) => `<td${x > 0 && u === 1 ? ' class="hi"' : ''}>${u}</td>`).join('')}</tr></table></div><p class="qa-st">a = ${a} 的階 r = <b>${r}</b>（a^r ≡ 1 mod N）${r > 38 ? '，表格只顯示前 40 項' : ''}</p>`;
      if (r % 2) res += `<div class="qa-warn">r 是奇數，無法使用 a^(r/2)，換一個 a 重試</div>`;
      else {
        const h = QA.modpow(a, r / 2, N);
        if (h === N - 1) res += `<div class="qa-warn">a^(r/2) = ${h} ≡ −1 (mod ${N})，只會得到平凡因數，換一個 a 重試</div>`;
        else { const p = QA.gcd(h - 1, N), q = QA.gcd(h + 1, N); res += `<div class="qa-tip">a^(r/2) mod N = ${a}^${r / 2} mod ${N} = ${h}<br>gcd(${h} − 1, ${N}) = <b>${p}</b>，gcd(${h} + 1, ${N}) = <b>${q}</b> → ${N} = ${p} × ${N / p}</div>`; }
      }
      $q('qoO').innerHTML = res;
    };
    el.addEventListener('input', up); up();
  };

  // 完整 Shor 流程（給 shor 與 crack 共用）
  function shorRun(N, a, y) {
    const n = Math.ceil(Math.log2(N + 1)), t = 2 * n, { p, Q } = QA.shorProbs(N, a, t);
    if (y == null) y = QA.pick(p);
    const post = QA.shorPost(y, Q, N, a); let fac = null, why = post.why || '';
    if (post.ok) {
      const r = post.r;
      if (r % 2) why = `r = ${r} 是奇數，需換一個 a`;
      else { const h = QA.modpow(a, r / 2, N); if (h === N - 1) why = `a^(r/2) ≡ −1 (mod N)，需換一個 a`; else { const f1 = QA.gcd(h - 1, N), f2 = QA.gcd(h + 1, N); if (f1 > 1 && f1 < N) fac = [f1, N / f1, h]; else if (f2 > 1 && f2 < N) fac = [f2, N / f2, h]; else why = '只得到平凡因數'; } }
    }
    return { n, t, Q, p, y, post, fac, why };
  }
  const shorSteps = (N, a, R) => {
    const cf = R.post.cf.conv.map(([h, k]) => `${h}/${k}`).join('、') || '—';
    return `<ol class="qa-steps"><li>量測計數暫存器得到 <b>y = ${R.y}</b>，y/Q = ${R.y}/${R.Q} = ${(R.y / R.Q).toFixed(5)}</li>
<li>連分數展開 [${R.post.cf.a.join(', ')}]，漸近分數：${cf}</li>
<li>${R.post.ok ? `找到週期 <b>r = ${R.post.r}</b>（${a}^${R.post.r} mod ${N} = 1 ✓${R.post.base !== R.post.r ? `；分母 ${R.post.base} 不是週期，取它的倍數` : ''}）` : `沒有得到週期：${esc(R.why)}`}</li>
${R.fac ? `<li>a^(r/2) mod N = ${a}^${R.post.r / 2} mod ${N} = ${R.fac[2]}，gcd(${R.fac[2]} ± 1, ${N}) → <b>${N} = ${R.fac[0]} × ${R.fac[1]}</b> ✓</li>` : R.post.ok ? `<li>${esc(R.why)}</li>` : ''}</ol>`;
  };
  const NS = [15, 21, 33, 35, 39, 51, 55, 57];

  D.shor = el => {
    el.innerHTML = `<div class="qa-row"><label>N <select id="qsN">${NS.map(v => `<option>${v}</option>`).join('')}</select></label><label>a <select id="qsA"></select></label><button type="button" class="b sm pri" id="qsM">測量一次</button><span class="qa-st" id="qsI"></span></div><div id="qsO"></div><div id="qsR"></div>`;
    let R = null;
    const fillA = () => { const N = +$q('qsN').value, as = []; for (let a = 2; a < N - 1; a++) if (QA.gcd(a, N) === 1) as.push(a); $q('qsA').innerHTML = as.map(a => `<option>${a}</option>`).join(''); $q('qsA').value = N === 15 ? 7 : as[0]; };
    const up = () => {
      const N = +$q('qsN').value, a = +$q('qsA').value, n = Math.ceil(Math.log2(N + 1)), t = 2 * n;
      R = shorRun(N, a, 0); const r = QA.order(a, N), marks = []; for (let k = 0; k < r; k++) marks.push(Math.round(k * R.Q / r));
      $q('qsI').textContent = `工作暫存器 ${n} qubit、計數暫存器 t = ${t} qubit（Q = ${R.Q}），共 ${n + t} qubit；（答案：a 的階 r = ${r}）`;
      $q('qsO').innerHTML = `<h4>反 QFT 後計數暫存器的機率分布（虛線為 s·Q/r）</h4>${spectrum(R.p, { marks })}`;
      $q('qsR').innerHTML = '';
    };
    $q('qsN').addEventListener('change', () => { fillA(); up(); }); $q('qsA').addEventListener('change', up);
    $q('qsM').addEventListener('click', () => { const N = +$q('qsN').value, a = +$q('qsA').value; R = shorRun(N, a); const r = QA.order(a, N), marks = []; for (let k = 0; k < r; k++) marks.push(Math.round(k * R.Q / r)); $q('qsO').innerHTML = `<h4>反 QFT 後計數暫存器的機率分布（虛線為 s·Q/r，圓點為這次量到的 y）</h4>${spectrum(R.p, { marks, sel: R.y })}`; $q('qsR').innerHTML = shorSteps(N, a, R); });
    fillA(); up();
  };

  D.cf = el => {
    el.innerHTML = `<div class="qa-row"><label>y <input type="number" id="qfY" value="85" style="width:6em"></label><label>Q <input type="number" id="qfQ" value="256" style="width:6em"></label><label>分母上限 N <input type="number" id="qfN" value="21" style="width:6em"></label></div><div id="qfO"></div>`;
    const up = () => {
      const y = Math.floor(+$q('qfY').value), Q = Math.floor(+$q('qfQ').value), N = Math.floor(+$q('qfN').value);
      if (!(Q > 0 && y >= 0 && y < Q && N > 0)) { $q('qfO').innerHTML = '<div class="qa-warn">請輸入 0 ≤ y < Q</div>'; return; }
      const { a, conv } = QA.contFrac(y, Q, Infinity);
      $q('qfO').innerHTML = `<p class="qa-st">${y}/${Q} = ${(y / Q).toFixed(6)} = [${a.join('; ')}]</p><div class="qa-tblw"><table class="qa-t qa-num"><tr><th>k</th><th>a_k</th><th>漸近分數</th><th>數值</th><th>分母 ≤ ${N}？</th></tr>${conv.map(([h, k], i) => `<tr><td>${i}</td><td>${a[i]}</td><td>${h}/${k}</td><td>${(h / k).toFixed(6)}</td><td>${k <= N ? '是' : '否'}</td></tr>`).join('')}</table></div>
<p class="qa-st">分母不超過 N 的最後一個漸近分數，就是 r 的最佳候選；再用 a^r mod N = 1 驗證。</p>`;
    };
    el.addEventListener('input', up); up();
  };

  D.crack = el => {
    const PAIRS = [[3, 5], [3, 7], [3, 11], [5, 7], [3, 13], [3, 17], [5, 11], [3, 19]];
    el.innerHTML = `<div class="qa-row"><label>受害者的金鑰（p × q）<select id="ckP">${PAIRS.map(([p, q], i) => `<option value="${i}"${i === 6 ? ' selected' : ''}>${p} × ${q} = ${p * q}</option>`).join('')}</select></label>
<label>秘密訊息 m <input type="number" id="ckM" value="42" min="0" style="width:5em"></label><button type="button" class="b sm pri" id="ckGo">開始攻擊</button></div><div id="ckK"></div><div id="ckO"></div>`;
    const keys = () => {
      const [p, q] = PAIRS[+$q('ckP').value], n = p * q, phi = (p - 1) * (q - 1), e = pickE(phi), d = Number(modinv(e, phi));
      const m = Math.max(0, Math.min(n - 1, Math.floor(+$q('ckM').value) || 0)), c = Number(bpow(m, e, n));
      return { p, q, n, phi, e, d, m, c };
    };
    const showKeys = () => { const k = keys(); $q('ckK').innerHTML = `<div class="qa-split2"><div class="qa-box"><b>受害者（秘密）</b><br>p = ${k.p}、q = ${k.q}、d = ${k.d}<br>訊息 m = ${k.m}</div><div class="qa-box pub"><b>攻擊者看得到的（公開）</b><br>公鑰 n = ${k.n}、e = ${k.e}<br>截獲的密文 c = ${k.c}</div></div>`; $q('ckO').innerHTML = ''; };
    $q('ckGo').addEventListener('click', () => {
      const k = keys(), N = k.n, log = []; let fac = null, tries = 0;
      const as = []; for (let a = 2; a < N - 1; a++) if (QA.gcd(a, N) === 1) as.push(a);   // 只選互質的 a，一定走量子步驟
      while (!fac && tries < 12) {
        tries++; const a = as[Math.floor(Math.random() * as.length)], g = QA.gcd(a, N);
        if (g > 1) { log.push(`<li>第 ${tries} 次：隨機選 a = ${a}，gcd(${a}, ${N}) = ${g}，直接得到因數（運氣好，不需要量子步驟）</li>`); fac = [g, N / g]; break; }
        const R = shorRun(N, a);
        log.push(`<li>第 ${tries} 次：隨機選 a = ${a}，執行量子找週期（${R.n + R.t} qubit）${shorSteps(N, a, R)}</li>`);
        if (R.fac) fac = [R.fac[0], R.fac[1]];
      }
      if (!fac) { $q('ckO').innerHTML = `<ol class="qa-steps">${log.join('')}</ol><div class="qa-warn">12 次都沒成功（機率很低），請再按一次</div>`; return; }
      const [p, q] = fac, phi = (p - 1) * (q - 1), d = Number(modinv(k.e, phi)), m2 = Number(bpow(k.c, d, N));
      $q('ckO').innerHTML = `<h4>步驟 1：用 Shor 演算法分解 n = ${N}</h4><ol class="qa-steps">${log.join('')}</ol>
<h4>步驟 2～4：重建私鑰並解密</h4><div class="qa-tblw"><table class="qa-t"><tr><td>分解結果</td><td>n = ${N} = ${p} × ${q}</td></tr><tr><td>φ(n)</td><td>(${p} − 1)(${q} − 1) = ${phi}</td></tr>
<tr><td>私鑰</td><td>d = e⁻¹ mod φ(n) = ${k.e}⁻¹ mod ${phi} = <b>${d}</b>${d === k.d ? '（和受害者的 d 相同 ✓）' : ''}</td></tr><tr><td>解密</td><td>m = c^d mod n = ${k.c}^${d} mod ${N} = <b>${m2}</b></td></tr></table></div>
<div class="${m2 === k.m ? 'qa-tip' : 'qa-warn'}">${m2 === k.m ? `破解成功：只用公鑰 (n, e) 和密文 c，就還原出秘密訊息 m = ${m2}。` : '解密結果不符'}</div>`;
    });
    el.addEventListener('change', showKeys); el.addEventListener('input', e => { if (e.target.id === 'ckM') showKeys(); });
    showKeys();
  };

  D.impact = el => { el.innerHTML = `<div class="qa-row"><a class="b sm pri" href="#pqc" data-view="pqc">前往 PQC 後量子密碼頁面 →</a></div>`; };

  // ---------- 樣式 ----------
  const css = document.createElement('style');
  css.textContent = `
#qaRoot { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 900px) { #qaRoot { grid-template-columns: minmax(0, 1fr); } .qa-side { display: none !important; } }
.qa-side { position: sticky; top: 12px; max-height: calc(100vh - 24px); overflow-y: auto; padding: 8px !important; gap: 2px !important; }
.qa-side h4 { margin: 10px 6px 4px; font: 600 0.72rem var(--sans); color: var(--muted); }
.qa-side button { display: block; width: 100%; text-align: left; background: none; border: 0; border-radius: 6px; padding: 6px 8px; font: 0.86rem/1.35 var(--sans); color: var(--fg); cursor: pointer; }
.qa-side button:hover { background: var(--well); }
.qa-side button[aria-current="true"] { background: var(--accent); color: var(--accent-ink); }
.qa-pick { display: none; } @media (max-width: 900px) { .qa-pick { display: block; width: 100%; } }
.qa-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.qa-body { font-size: 0.95rem; line-height: 1.8; gap: 6px !important; }
.qa-body h2 { margin: 0; font: 600 1.25rem/1.4 var(--sans); } .qa-body .sec { font: 0.75rem var(--sans); color: var(--muted); }
.qa-body h3 { margin: 14px 0 2px; font: 600 1.02rem var(--sans); }
.qa-body p { margin: 0 0 8px; } .qa-body ul, .qa-body ol { margin: 0 0 8px; padding-left: 1.4em; }
.qa-body code, .qa-demo code { font: 0.88em var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; overflow-wrap: anywhere; }
.qa-one { background: var(--well); border: 1px solid var(--line); border-left: 4px solid var(--accent); border-radius: 6px; padding: 10px 14px; margin: 4px 0 10px; }
.qa-eq { font: 0.95rem/1.9 var(--mono); background: var(--well); border-radius: 6px; padding: 8px 14px; margin: 6px 0 10px; overflow-x: auto; white-space: nowrap; }
.qa-tip, .qa-warn { border-radius: 6px; padding: 8px 12px; margin: 8px 0; font-size: 0.9rem; }
.qa-tip { background: var(--ok-bg); border-left: 3px solid var(--ok); } .qa-warn { background: var(--err-bg); border-left: 3px solid var(--err); }
.qa-tblw { overflow-x: auto; margin: 6px 0 10px; }
table.qa-t { border-collapse: collapse; font-size: 0.86rem; min-width: 100%; }
table.qa-t th, table.qa-t td { border: 1px solid var(--line); padding: 4px 8px; text-align: left; vertical-align: top; }
table.qa-t th { background: var(--well); font-weight: 600; white-space: nowrap; }
table.qa-num td { font-family: var(--mono); white-space: nowrap; } table.qa-t td.hi { background: var(--ok-bg); font-weight: 600; }
.qa-demo { gap: 10px !important; } .qa-demo h4 { margin: 8px 0 2px; font: 600 0.88rem var(--sans); color: var(--muted); }
.qa-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } .qa-row label { display: flex; gap: 6px; align-items: center; font-size: 0.88rem; }
.qa-row input[type=range] { width: 160px; }
.qa-st { margin: 0; font-size: 0.86rem; color: var(--muted); } .qa-st b { color: var(--fg); }
.qa-split { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 640px) { .qa-split { grid-template-columns: minmax(0, 1fr); } }
.qa-split2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } @media (max-width: 640px) { .qa-split2 { grid-template-columns: 1fr; } }
.qa-box { border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; font-size: 0.9rem; line-height: 1.7; background: var(--well); } .qa-box.pub { border-color: var(--accent); }
.qa-bloch { width: 100%; max-width: 240px; } .qa-ring { fill: none; stroke: var(--muted); stroke-width: 1; } .qa-ring2 { fill: none; stroke: var(--line); stroke-width: 1; }
.qa-axl { stroke: var(--line); stroke-dasharray: 3 3; } .qa-ax { font: 11px var(--mono); fill: var(--muted); }
.qa-vec { stroke: var(--accent); stroke-width: 2.5; } .qa-dot { fill: var(--accent); }
.qa-bars { display: flex; flex-direction: column; gap: 3px; font: 0.8rem var(--mono); }
.qa-bar { display: grid; grid-template-columns: minmax(70px, auto) 1fr 60px; gap: 8px; align-items: center; }
.qa-bar .tr { height: 12px; background: var(--well); border-radius: 3px; overflow: hidden; } .qa-bar .tr i { display: block; height: 100%; background: var(--accent); }
.qa-bar.hi .tr i { background: var(--ok); } .qa-bar .v { text-align: right; }
.qa-spec { width: 100%; height: 170px; display: block; background: var(--well); border-radius: 6px; }
.qa-sp { stroke: var(--accent); fill: none; } .qa-mk { stroke: var(--ok); stroke-dasharray: 4 4; opacity: .7; } .qa-sel { fill: var(--err); }
.qa-ph { width: 22px; height: 22px; }
table.qa-circ { border-collapse: collapse; font: 0.9rem var(--mono); } table.qa-circ th { padding: 2px 8px; color: var(--muted); font-weight: 400; }
table.qa-circ td { padding: 2px 6px; text-align: center; min-width: 26px; } table.qa-circ td.g { color: var(--accent); font-weight: 700; } table.qa-circ td.w { color: var(--line); }
.qa-svgw { overflow-x: auto; } .qa-cirsvg { max-width: none; display: block; }
.qa-wire { stroke: var(--muted); } .qa-gate { fill: var(--panel); stroke: var(--accent); stroke-width: 1.5; } .qa-gate.r { stroke: var(--ok); }
.qa-gt { font: 600 11px var(--mono); fill: var(--fg); text-anchor: middle; } .qa-ctl { stroke: var(--ok); stroke-width: 1.5; } .qa-cd { fill: var(--ok); }
.qa-steps { margin: 4px 0 8px; padding-left: 1.4em; font-size: 0.88rem; line-height: 1.7; } .qa-steps .qa-steps { margin: 2px 0; }
`;
  document.head.appendChild(css);

  // ---------- 版面 ----------
  root.innerHTML = `<div class="card qa-side" id="qaSide">${SECS.map(([s, n]) => `<h4>${n}</h4>` + T.filter(t => t.sec === s).map(t => `<button type="button" data-id="${t.id}">${T.indexOf(t) + 1}. ${esc(t.title)}</button>`).join('')).join('')}</div>
<div class="qa-main"><select class="qa-pick" id="qaPick" aria-label="主題">${SECS.map(([s, n]) => `<optgroup label="${n}">${T.filter(t => t.sec === s).map(t => `<option value="${t.id}">${T.indexOf(t) + 1}. ${esc(t.title)}</option>`).join('')}</optgroup>`).join('')}</select>
<div class="card qa-body" id="qaBody"></div><div class="card qa-demo" id="qaDemo"></div>
<div class="qa-row"><button type="button" class="b sm" id="qaPrev">← 上一個主題</button><span style="flex:1"></span><button type="button" class="b sm" id="qaNext">下一個主題 →</button></div></div>`;
  let cur = 0; try { const k = T.findIndex(t => t.id === localStorage.getItem('hexlab-qa-topic')); if (k >= 0) cur = k; } catch (e) {}
  function show(i, scroll) {
    cur = Math.max(0, Math.min(T.length - 1, i)); const t = T[cur]; try { localStorage.setItem('hexlab-qa-topic', t.id); } catch (e) {}
    document.querySelectorAll('#qaSide button').forEach(b => b.setAttribute('aria-current', b.dataset.id === t.id));
    $q('qaPick').value = t.id;
    $q('qaBody').innerHTML = `<span class="sec">${SECS.find(s => s[0] === t.sec)[1]} · ${cur + 1} / ${T.length}</span><h2>${esc(t.title)}</h2>` + md(t.h);
    const dm = $q('qaDemo'), fresh = dm.cloneNode(false); dm.replaceWith(fresh);
    if (t.demo && D[t.demo]) { fresh.hidden = false; fresh.innerHTML = '<h3 style="margin:0">動手試試</h3><div></div>'; try { D[t.demo](fresh.lastChild); } catch (e) { fresh.lastChild.innerHTML = '<div class="qa-warn">操作區發生錯誤：' + esc(e.message) + '</div>'; } }
    else fresh.hidden = true;
    $q('qaPrev').disabled = cur === 0; $q('qaNext').disabled = cur === T.length - 1;
    if (scroll) root.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  $q('qaSide').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) show(T.findIndex(t => t.id === b.dataset.id), true); });
  $q('qaPick').addEventListener('change', e => show(T.findIndex(t => t.id === e.target.value), true));
  $q('qaPrev').addEventListener('click', () => show(cur - 1, true)); $q('qaNext').addEventListener('click', () => show(cur + 1, true));
  show(cur);
})();
