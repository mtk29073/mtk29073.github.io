// ================= Crypto IP 硬體資安深挖：內容（總覽 + TrustZone + Root of Trust） =================
// T(章節, id, 標題, 視角, 講解, 範例[[標題, 程式, 語言 sv|c|py|txt]], 互動)
(() => {
  const H = window.HSL = window.HSL || {};
  const TT = H.TOPICS = H.TOPICS || [];
  const T = (sec, id, title, role, h, code = [], demo = '') => TT.push({ sec, id, title, role, h, code, demo });

  T('ov', 'ov', '總覽：Crypto Engine Owner 的安全地圖', '全部', String.raw`
= 一顆 Crypto IP 功能正確只是起點。它真正的規格是：**在「攻擊者能做到的所有事」之下，金鑰仍然不會外流、安全檢查仍然不會被繞過。**所以每個設計決定都要先問：「攻擊者是誰？他碰得到什麼？」

## 先定義攻擊者（Threat Model）
| 攻擊者等級 | 碰得到什麼 | 典型手段 | 硬體要擋什麼 |
| 遠端軟體 | 網路、App | 漏洞利用取得 Linux 權限 | 匯流排權限、暫存器隔離、DMA 檢查 |
| 本機特權軟體 | Linux Kernel、驅動 | 亂下暫存器、改 DMA descriptor、TOCTOU | NS bit 過濾、Lock bit、Fetch-and-validate |
| 板級攻擊者 | PCB、示波器、探針 | 量功耗 / EM、電壓毛刺、攔截 SPI / DRAM | 側通道防護、故障偵測、匯流排加密 |
| 半侵入 / 侵入式 | 去蓋晶片、雷射、FIB | 雷射翻 bit、探針直接量金屬線 | 主動防護網、感測器、冗餘、遮罩 |
| 測試介面 | JTAG、Scan、測試腳位 | 進測試模式傾印正反器 | Lifecycle 門控、Secure Scan、零化 |

## 八個領域與 Crypto IP 的關係
| 領域 | 你在 IP 裡要做的事 |
| 1. TrustZone 架構 | 看懂 AxPROT[1]，暫存器依安全屬性分區，支援 context save / restore |
| 2. Root of Trust | 開機第一個被呼叫的就是你；OTP 金鑰路徑、Lifecycle 門控 |
| 3. Crypto 核心微架構 | Key port、Key ladder、TRNG、AES-GCM、PKA、PQC、零化——**主場** |
| 4. 側通道與故障 | 功耗 / 時序 / EM 洩漏、遮罩、隱藏、DMR、警報 |
| 5. SoC 匯流排與除錯 | AXI / APB 安全過濾、Lock bit、Crypto DMA、Scan / JTAG |
| 6. TEE 與軟體 | OP-TEE 怎麼用你的 IP、共享記憶體、RPMB、快取一致性 |
| 7. 應用場景 | DRM、生物辨識、Trusted UI、遠端證明對你的硬體需求 |
| 8. 認證與驗證 | FIPS 140-3、PSA / SESIP、KAT / MCT、Formal、TVLA |

## 三條貫穿全部的硬體設計原則
1. **預設拒絕（Default Deny / Fail-Secure）**：重置值、非法狀態、錯誤路徑，一律落在「最安全」的狀態。軟體還沒來得及設定的那幾個 cycle，也必須是安全的。
2. **不要相信軟體**：金鑰不經過軟體可讀的路徑；安全屬性由硬體強制附加，不由 descriptor 欄位決定；警報直接觸發零化，不等軟體處理中斷。
3. **時間、功耗、錯誤行為與秘密無關**：done 的 cycle 數、比較結果出現的時間、功耗波形，都不能隨金鑰或明文變化。

> 本頁每個主題都從「**硬體為什麼要這樣做**」出發，附上 RTL / SVA 範例與 sign-off 檢查清單。可以按「✓ 已掌握」記錄進度。標有「動手玩」的主題有互動示範（CPA 攻擊、TRNG 健康測試、Bellcore 故障攻擊、TVLA、時序攻擊）。
`);

  // ================= 1. TrustZone =================
  T('c1', 'tz', 'ARM TrustZone：一個 NS bit 如何切開整顆 SoC', 'SoC Bus', String.raw`
= TrustZone 的本質是：**把「安全屬性」變成每一筆匯流排交易都帶著走的一個實體訊號（NS bit）**，讓每個 slave、防火牆、快取都能用硬體邏輯做決定，而不是靠軟體自律。

## 為什麼要做在匯流排上，而不是軟體檢查
- 軟體檢查可以被繞過（漏洞、DMA、別的 master）；**匯流排訊號是每個 master 發出交易時由硬體決定的**，Linux 再怎麼被攻破，CPU 在 Non-secure 狀態發出的交易 AxPROT[1] 就是 1。
- 一顆 Cortex-A 分時跑兩個世界，不必另外放一顆安全 CPU，面積與功耗都省；代價是兩個世界共用快取、TLB、分支預測器，**所有共用的微架構狀態都要帶 NS 標籤**。

## NS bit 一路走過哪些地方
| 位置 | 帶著 NS 的形式 | 做什麼檢查 |
| CPU | SCR_EL3.NS、頁表 NS 屬性 | 決定發出交易的 AxPROT[1] |
| 快取 / TLB | Tag 裡多一個 NS bit | Secure 與 Non-secure 同位址視為不同 line，避免別名洩漏 |
| AXI 互連 | AWPROT[1] / ARPROT[1] | 依 slave 屬性路由或擋下 |
| TZASC（DRAM 防火牆） | 依區域表比對 | 擋下非法存取，回 SLVERR / DECERR |
| TZPC / APB bridge | PPROT[1] 或邊帶訊號 | 周邊 IP 歸屬 |
| 你的 crypto_eng | 從 AxPROT / PPROT 取得 | 暫存器級、key slot 級權限 |

## 對 Crypto IP 的具體要求
1. **暫存器分成三類**：Secure only（金鑰設定、Key ladder、lock）、Non-secure 可用（自己的通道、狀態）、公開（版本號）。在 register spec 裡逐欄位標屬性。
2. **非法存取零副作用**：NS 讀取 Secure 的 FIFO 不能 pop；NS 寫 W1C 不能清 Secure 中斷；NS 讀 status 不能觸發 clear-on-read。讀寫解碼必須先過權限，再產生任何 side-effect 的 strobe。
3. **你的 IP 若有 master（DMA）**，它發出的 AxPROT[1] 是你決定的——這是最常被忽略的提權路徑（見「Crypto DMA」）。

! 經典錯誤：CPU 隔離做好了，但某個 Non-secure 可程式的 DMA 可以發出 NS=0 的交易，直接把 Secure SRAM 的金鑰搬出去。**每一個 master 的 AxPROT 來源都要追到底。**
`, [
    ['先檢查權限，再產生副作用 strobe', String.raw`// 權限檢查放在所有 side-effect 之前
wire is_secure_txn = ~arprot_q[1];                 // AxPROT[1]=0 → Secure
wire reg_is_sec    = (rd_addr[11:8] == 4'h0);      // 0x000~0x0FF：Secure only
wire rd_allowed    = is_secure_txn | ~reg_is_sec;

// FIFO pop、clear-on-read 只在 allowed 時發生
assign fifo_pop   = rd_fire & rd_allowed & (rd_addr == ADDR_DOUT);
assign irq_clr_cr = rd_fire & rd_allowed & (rd_addr == ADDR_IRQ_STAT_COR);

// 回應：不允許就回 SLVERR，資料為 0，不洩漏任何位元
assign rresp = rd_allowed ? 2'b00 : 2'b10;
assign rdata = rd_allowed ? rdata_mux : 32'h0;`, 'sv'],
    ['SVA：Non-secure 讀取不得改變任何 Secure 狀態', String.raw`// 被拒絕的讀取不得 pop FIFO
property p_ns_no_pop;
  @(posedge clk) disable iff (!rst_n)
    (rd_fire && !rd_allowed) |-> !fifo_pop;
endproperty
assert property (p_ns_no_pop);

// 被拒絕的寫入不得改變任何 Secure 暫存器
property p_ns_no_write;
  @(posedge clk) disable iff (!rst_n)
    (wr_fire && awprot_q[1] && wr_addr[11:8] == 4'h0) |=> $stable(sec_regs);
endproperty
assert property (p_ns_no_write);`, 'sv']
  ]);

  T('c1', 'smc', 'SMC 與 World Switch：硬體要提供什麼讓切換安全', 'TEE/FW', String.raw`
= SMC 是 Non-secure 進入 Secure 的唯一合法門。軟體切換流程在 EL3 完成，但**硬體必須讓「切換時不留下秘密」以及「中斷可以打斷 TEE」這兩件事可行**。

## 切換流程（硬體看得到的部分）
1. REE 把 Function ID 與參數放在 X0~X7，執行 SMC → 同步例外進 EL3。
2. EL3（TF-A BL31）保存 Non-secure 的 GPR、系統暫存器、**FP / SIMD 暫存器**，改 SCR_EL3.NS = 0，ERET 進 Secure EL1。
3. TEE 用完 crypto_eng，再 SMC 回 EL3，切回 NS。

## 從硬體角度看三個重點
| 重點 | 為什麼 | 對 crypto_eng 的影響 |
| 暫存器殘留 | TEE 用 NEON / AES 指令算過的輪金鑰留在 V0~V31 | CPU 側問題，但提醒你：**IP 內部的暫存器也要在交還前清掉** |
| 中斷可打斷 TEE | Linux 的 timer IRQ 不能等 TEE 算完 4 MB SHA | 你的長運算要能被 **暫停 / 保存 / 還原**，否則 TEE 只能關中斷硬算 |
| 多核併發 | 一顆核在 Secure，另一顆在 Non-secure，同時打你的 IP | 需要硬體 channel 隔離或 mutex / ownership 暫存器 |

## 中斷路由要和系統架構師對齊
- 你的 done / error 中斷要接到 **Secure FIQ / Group 0**（給 TEE）還是 **Non-secure IRQ / Group 1NS**（給 Linux）？
- 若同一顆 IP 同時服務兩個世界，**每個世界要有自己的中斷線與狀態暫存器**，否則 NS 驅動看得到 Secure 工作何時完成（時序資訊洩漏），甚至能清掉它。

> 實作建議：提供「Secure channel」與「Non-secure channel」兩組完全獨立的命令佇列、中斷、狀態，底層共用運算核心，由硬體仲裁並在切換 channel 時清除內部暫存資料。
`, [
    ['每個世界獨立的中斷與狀態', String.raw`// 兩組完全獨立的完成旗標，NS 看不到 Secure 的完成時間點
always_ff @(posedge clk or negedge rst_n)
  if (!rst_n) begin
    s_done  <= 1'b0;
    ns_done <= 1'b0;
  end else begin
    if (core_done &&  cur_owner_sec) s_done  <= 1'b1;
    if (core_done && !cur_owner_sec) ns_done <= 1'b1;
    if (s_w1c_done)  s_done  <= 1'b0;     // 只有 Secure 寫入能清 s_done
    if (ns_w1c_done) ns_done <= 1'b0;
  end

assign irq_sec = s_done  & s_irq_en;      // → GIC Group 0（FIQ）
assign irq_ns  = ns_done & ns_irq_en;     // → GIC Group 1 NS（IRQ）`, 'sv']
  ]);

  T('c1', 'el', 'Exception Level 與 Crypto IP 的位址規劃', 'TEE/FW', String.raw`
= EL0~EL3 加上 Secure / Non-secure，構成縱深防禦。對 IP 設計者最直接的影響是：**MMU 的保護粒度是 4 KB 頁，所以你的暫存器位址怎麼排，決定軟體能多精細地分權。**

## 層級一覽
| 層級 | Non-secure | Secure |
| EL0 | App | Trusted Application（TA） |
| EL1 | Linux Kernel | Trusted OS（OP-TEE） |
| EL2 | Hypervisor（KVM） | Secure EL2（ARMv8.4，SPM / 分區） |
| EL3 | — | Secure Monitor（BL31） |

## 為什麼要 4 KB 對齊
- Trusted OS 把某個 channel 的暫存器映射給某個 TA 直接操作（user-mode direct access）時，**只能以頁為單位**。如果 channel 0 和 channel 1 的暫存器擠在同一頁，給了 TA-A 就等於也給了它 channel 1。
- Hypervisor 把某個 channel 直通（pass-through）給 VM 時也是一樣（stage-2 頁表）。
- 上層 bridge 可以只看位址 bit[12] 就決定 Secure / Non-secure，邏輯最簡單、最不容易錯。

## 建議的位址規劃
| 位址區段 | 內容 | 屬性 |
| 0x0000~0x0FFF | 全域設定、Key ladder、Lock、Lifecycle 狀態 | Secure only |
| 0x1000~0x1FFF | Secure channel 0 | Secure |
| 0x2000~0x2FFF | Non-secure channel 1 | NS 可用 |
| 0x3000~0x3FFF | Non-secure channel 2（可給 VM） | NS 可用 |
| 0x4000~0x4FFF | 公開資訊：版本、能力暫存器 | 全部可讀 |

! 不要把「進了 Secure 世界就安全」當成設計前提。TA 跑在 EL0S，TA 被攻破時，你的 IP 還要靠 key slot 屬性（例如綁定 TA UUID、Master ID）把損害限制在那個 TA 自己的金鑰。
`);

  T('c1', 'optee', 'OP-TEE 的執行模型：為什麼你的引擎必須支援 Context Save / Restore', 'TEE/FW', String.raw`
= OP-TEE 沒有自己的時脈中斷排程器，它借用 Linux 透過 SMC 給的 CPU 時間。Linux 的中斷一來，TEE 的執行緒就被暫停、切回 Linux。**如果你的 SHA / AES 一旦開始就必須算完，TEE 就只能關中斷硬算，或讓別的請求排隊卡死。**

## 中斷打斷時，引擎裡有什麼必須保存
| 演算法 | 必須保存的中間狀態 | 大小 |
| SHA-256 | H0~H7、已處理位元長度、未滿一個 block 的殘餘資料 | 32 B + 8 B + 最多 64 B |
| SHA-512 | H0~H7（64-bit）、長度（128-bit）、殘餘 | 64 B + 16 B + 最多 128 B |
| AES-CBC | 目前 IV（上一個密文區塊） | 16 B |
| AES-CTR / GCM | 計數器、GHASH 累積值 Y、AAD 與資料長度、殘餘 | 約 64 B |
| HMAC | inner hash 狀態 + outer hash 狀態（或 K⊕opad） | 約 2 × SHA 狀態 |
| CMAC | 累積值、K1 / K2 子金鑰狀態 | 約 48 B |

## 硬體設計選項
1. **可讀寫的 context 暫存器**：最簡單，但 context 裡可能含有與金鑰相關的資料（例如 HMAC 的 inner state 等同金鑰衍生物），**只能開放給 Secure 讀寫**，或保存前用內部金鑰加密（wrapped context）。
2. **多組硬體 context bank**：引擎內放 N 組 context，軟體用 context ID 切換，不必搬出來。面積換延遲。
3. **以 block 為單位可暫停**：每處理完一個 block 檢查 pause 請求，停在乾淨的邊界上。

## Context 安全性要點
- GHASH 的 H = AES_K(0^128) 是認證金鑰，**絕不可出現在可讀的 context 中**，要在還原時重算。
- 還原的 context 要做完整性檢查（例如 context 內附 MAC），否則攻擊者可以餵入自己構造的中間狀態，做長度延伸或狀態操控攻擊。
`, [
    ['以 block 邊界暫停、context 只開放 Secure', String.raw`typedef enum logic [2:0] {IDLE, RUN, PAUSE_REQ, PAUSED, RESTORE} st_e;

always_ff @(posedge clk or negedge rst_n)
  if (!rst_n) st <= IDLE;
  else unique case (st)
    RUN:       if (pause_req)         st <= PAUSE_REQ;
    PAUSE_REQ: if (block_boundary)    st <= PAUSED;      // 只在 block 邊界停
    PAUSED:    if (resume)            st <= RESTORE;
    RESTORE:   if (ctx_mac_ok)        st <= RUN;
               else                   st <= IDLE;        // context 被竄改 → 丟棄
    default:                          st <= IDLE;
  endcase

// context 視窗：Secure 才能讀寫，NS 讀到 0
assign ctx_rd_ok = ~arprot_q[1] && (st == PAUSED);`, 'sv']
  ]);

  T('c1', 'shm', 'REE ↔ TEE 共享記憶體、Confused Deputy 與 TOCTOU', 'TEE/FW', String.raw`
= REE 把大量資料放在 Non-secure DRAM 的共享緩衝區，TEE 來讀。兩個經典漏洞都和「**誰的權限在搬資料**」以及「**資料在檢查後還會不會變**」有關，而這兩件事在 Crypto DMA 上都是硬體問題。

## Confused Deputy（困惑代理人）
- 惡意 REE 在參數裡填一個 **Secure DRAM 的實體位址**，請 TEE「幫我加密這塊資料，結果寫到這裡」。
- TEE 本身有 Secure 權限，如果它直接把位址交給 crypto DMA，DMA 用 NS=0 去讀寫——**等於 REE 借 TEE 的權限讀寫了 Secure 記憶體**。
- 硬體解法：DMA 的安全屬性依「資料屬於哪個世界」決定，不是依「誰下的命令」。替 REE 搬資料的 DMA 交易**強制 NS=1**，即使 TEE 下命令也一樣；TZASC 會擋下 NS=1 對 Secure 區域的存取。

## TOCTOU（檢查時間 ≠ 使用時間）
- 共享記憶體在 Non-secure DRAM，另一顆核心上的 Linux 執行緒可以**同時**修改它。
- TEE 檢查了 length = 64，DMA 開始搬時 length 已經被改成 4096 → 越界。
- 解法：所有安全相關欄位（長度、位址、header）**先複製到 Secure 記憶體或 IP 內部暫存器，再檢查，之後只使用副本**。硬體層的對應是 DMA descriptor 的 fetch-and-validate（只讀一次）。

## 給 crypto_eng 的設計清單
| 項目 | 做法 |
| DMA 屬性 | channel 由哪個世界配置，就用那個世界的 NS 發交易；跨域模式只能由 Secure 開啟 |
| 參數快照 | 開始運算時把 src、dst、len 鎖進內部暫存器，運算中軟體寫入無效 |
| 長度檢查 | len 為 0、非 block 倍數、src / dst 重疊、位址回繞（addr + len 溢位）都要定義行為 |
| 錯誤時 | 不寫出任何部分結果，回報錯誤碼 |
`, [
    ['運算開始時鎖存參數，執行中拒絕修改', String.raw`always_ff @(posedge clk or negedge rst_n)
  if (!rst_n) begin
    src_q <= '0; dst_q <= '0; len_q <= '0;
  end else if (start && !busy) begin
    src_q <= src_reg;          // 快照：之後只用 _q
    dst_q <= dst_reg;
    len_q <= len_reg;
  end

// 運算中寫參數暫存器 → 回 SLVERR 且不生效
assign param_wr_err = wr_fire & busy & (wr_addr inside {ADDR_SRC, ADDR_DST, ADDR_LEN});

// 位址回繞檢查：src + len 不得超過 2^ADDR_W
wire [ADDR_W:0] src_end = {1'b0, src_q} + len_q;
assign range_err = src_end[ADDR_W] | (len_q == 0 && !allow_zero_len);`, 'sv']
  ]);

  T('c1', 'cca', 'Arm CCA 與 Realm：從兩個世界到四個實體位址空間', 'SoC Bus', String.raw`
= Armv9 的 RME（Realm Management Extension）在 NS 之外多加一個 NSE bit，組成四個實體位址空間（PAS）：Secure、Non-secure、Realm、Root。**連 Hypervisor 都看不到 Realm VM 的記憶體**，這是為雲端機密運算設計的。

## 四個 PAS
| PAS | NSE | NS | 誰 |
| Secure | 0 | 0 | TEE |
| Non-secure | 0 | 1 | Host OS、Hypervisor、一般 VM |
| Root | 1 | 0 | EL3 Monitor |
| Realm | 1 | 1 | Realm VM（由 R-EL2 的 RMM 管理） |

## GPT：動態的頁歸屬表
- TrustZone 時代的 TZASC 是「開機時切好幾個大區域」。Realm VM 會動態建立與銷毀，記憶體歸屬必須**以 4 KB 頁為單位動態改變**。
- **GPT（Granule Protection Table）** 記錄每一頁屬於哪個 PAS，由 MMU / SMMU 內的 GPC（Granule Protection Check）在每次存取時檢查。
- 頁從 Realm 還給 Non-secure 之前，RMM 必須清除內容（或改用新的記憶體加密金鑰）。

## 對 Crypto IP 的影響
1. **匯流排屬性變成 2 bit**：在 CHI 等協定上需要攜帶 NSE + NS；你的 slave 介面要能辨識四種空間，key slot 也要能標記屬於哪個 PAS。
2. **你的 DMA 必須經過 SMMU（含 GPC）**：DMA 若直接打 DRAM、不經 GPC 檢查，就會破壞 Realm 隔離——這是 CCA 平台上 IP 整合的硬性要求。
3. **多租戶金鑰**：雲端場景一顆引擎服務多個 VM / Realm，key slot 要綁定 StreamID / PASID / Realm ID，切換租戶時清除內部狀態。
4. **記憶體加密引擎（MEC）**：部分平台以每個 Realm 不同的金鑰做 DRAM 線上加密，金鑰由 RMM 透過專用路徑設定，不能經過可讀暫存器。
`);

  // ================= 2. Root of Trust =================
  T('c2', 'rom', 'Boot ROM：不可變信任根，第一個呼叫你的程式', 'SoC Bus', String.raw`
= Boot ROM 在 tape-out 時就變成金屬層，**改不了，也修不了**。它是信任鏈的起點，也通常是 crypto_eng 上電後的第一個使用者——在最惡劣的條件下使用你的 IP。

## Boot ROM 階段的硬體環境
| 條件 | 對 crypto_eng 的要求 |
| PLL 可能還沒鎖定，跑在 XTAL / 內部 RC 低頻 | 不能假設高頻，時序與 timeout 計數要以 cycle 而非微秒寫死 |
| 沒有中斷、沒有 OS | 要能純 polling：status 有明確的 busy / done / error |
| DRAM 未初始化 | 資料在 SRAM，DMA 只能打 SRAM；或用 PIO 推資料 |
| 程式碼極小（數十 KB） | 驅動流程要短、暫存器要好寫；硬體自檢（KAT）最好內建 |
| ROM bug 無法修補 | **IP 行為要保守、可預測**；任何「偶發卡住」都是災難 |

## 為什麼 ROM 要盡可能把工作交給硬體
- ROM 的軟體驗章（SHA + RSA / ECDSA）若用純軟體寫，程式碼大、慢、容易有實作漏洞且無法修。用 crypto_eng 硬體做 hash 與驗章，ROM 只剩流程控制。
- 但**驗章結果的判斷不要只看一個 bit**：故障注入最愛打「if (verify_ok)」那一刻（見「故障注入」）。硬體可以提供多 bit 編碼的結果（例如 0x5A5A_A5A5 代表通過）並要求軟體重複檢查。

## ROM 結束時的收尾
- 用完 crypto_eng 後，清除所有金鑰槽、狀態、殘餘資料，下一階段才開始。
- **ROM lockout**：跳到下一階段前，用硬體鎖位元讓 ROM 區域不可讀，減少 ROP gadget 與逆向工程素材。
- 鎖定 ROM 用過的特權資源（例如只有 ROM 能用的 OTP 讀取權限），交接後關閉。

! iPhone 的 checkm8 是 Boot ROM USB DFU 處理的 use-after-free，整個世代無法修補。ROM 程式碼與它依賴的硬體行為必須做最嚴格的驗證，包括所有錯誤路徑。
`, [
    ['多 bit 編碼的驗章結果，抵抗單點故障', String.raw`localparam logic [31:0] VERIFY_PASS = 32'h5A5A_A5A5;
localparam logic [31:0] VERIFY_FAIL = 32'hA5A5_5A5A;   // 彼此漢明距離 32

// 結果暫存器只有兩個合法值，其他值一律視為失敗並發出警報
always_ff @(posedge clk or negedge rst_n)
  if (!rst_n)            verify_res <= VERIFY_FAIL;
  else if (pka_done)     verify_res <= (sig_ok_a & sig_ok_b) ? VERIFY_PASS : VERIFY_FAIL;

assign verify_alarm = (verify_res != VERIFY_PASS) && (verify_res != VERIFY_FAIL);
// sig_ok_a / sig_ok_b：兩條獨立路徑（例如正反邏輯）計算的比較結果`, 'sv']
  ]);

  T('c2', 'sboot', 'Secure Boot 多階段驗證：硬體要支援的 Hash 與驗章流程', 'TEE/FW', String.raw`
= Secure Boot 的原則是「**先驗證、後執行**」。每一階段在跳轉前驗證下一階段的簽章。crypto_eng 在這裡的角色是**高吞吐的 hash 引擎與驗章加速器**，設計要配合 bootloader 的實際搬資料方式。

## 典型流程（TF-A / TBBR）
| 階段 | 位置 | 驗證什麼 |
| BL1（ROM） | 晶片內 | 用 OTP 中的 Root Key Hash 驗證 BL2 的憑證與映像 |
| BL2 | SRAM | 初始化 DRAM、設定 TZASC / TZPC，驗證 BL31 / BL32 / BL33 |
| BL31 | Secure DRAM / SRAM | EL3 Monitor，常駐 |
| BL32 | Secure DRAM | OP-TEE |
| BL33 | Non-secure DRAM | U-Boot / UEFI → Linux |

## 硬體需要支援的能力
1. **分段 hash（init / update / final）**：映像數 MB，SRAM 只有幾百 KB；BL2 從 Flash 一段段搬進來、一段段餵進 hash。引擎要能保留中間狀態跨多次 update。
2. **Copy-then-verify**：先把映像複製到晶片內 SRAM 或受 TZASC 保護的 DRAM，再 hash 與驗章，最後從同一份副本執行。**直接 hash 外部 Flash 再從 Flash 執行**，攻擊者可以在 hash 之後換掉內容（TOCTOU，常見手法是在 SPI Flash 上用 FPGA 模擬，第一次讀回正版、第二次讀回惡意版本）。
3. **Hash + 驗章串接**：DMA 一邊搬資料進 SRAM，一邊同時餵給 hash（in-line hash），省下一次讀取。
4. **憑證鏈**：Root Key 只簽 Key Certificate，再由子金鑰簽 Content Certificate，讓不同團隊獨立簽章並可輪換。硬體只需要信任 OTP 裡的 Root Key Hash。

## 時間窗口
! 設定好 TZASC 保護 BL31 / BL32 之前，**不能讓任何 Non-secure master（DMA、PCIe、USB）啟動**。否則在「驗章完成」到「記憶體上鎖」之間，外部 master 可以改掉剛驗證過的程式碼。硬體上，這些 master 的預設狀態應該是被防火牆擋住（Default Deny）。
`, [
    ['分段 hash 的驅動流程（Boot 階段 polling）', String.raw`/* BL2：把映像一段段從 Flash 搬進 SRAM，同時餵給硬體 SHA-256 */
sha_init(CE, SHA256);
for (off = 0; off < img_len; off += CHUNK) {
    n = MIN(CHUNK, img_len - off);
    flash_read(sram_buf, img_base + off, n);   /* copy-then-verify：先搬進晶片內 */
    memcpy(dst_secure + off, sram_buf, n);     /* 之後從這份副本執行 */
    sha_update(CE, sram_buf, n);               /* 引擎保留中間狀態 */
}
sha_final(CE, digest);
if (pka_ecdsa_verify(CE, pubkey, digest, sig) != VERIFY_PASS) panic();
if (pka_ecdsa_verify(CE, pubkey, digest, sig) != VERIFY_PASS) panic(); /* 重複檢查，抵抗單次 glitch */
jump_to(dst_secure);`, 'c']
  ]);

  T('c2', 'otp', 'PKI 金鑰階層與 eFuse / OTP：物理特性決定設計', 'IP Core', String.raw`
= OTP 每個 bit 都很貴（面積、燒錄時間、良率），而且**只能從 0 變 1**。所以存的是 Root Public Key 的 hash（256 bit）而不是公鑰本身（RSA-3072 要 3072 bit），讀出來的值也必須當成「可能出錯」來設計。

## 兩種 OTP 的物理原理
| 種類 | 原理 | 特性 |
| eFuse | 大電流熔斷多晶矽或金屬，電阻變大 | 面積大、製程通用；燒斷後的痕跡在顯微鏡下可能看得出來 |
| Antifuse | 高壓擊穿薄氧化層形成導通 | 面積小、難以光學判讀，安全性較好；需要高壓電路 |

## 為什麼讀出值要冗餘
- 燒錄不完全、溫度、老化會讓 sense amplifier 的讀取 margin 變小，**某個 bit 偶爾讀錯**。
- 對一般資料是良率問題；對安全資料是**攻擊面**——故障注入可以讓「JTAG 關閉」那個 bit 讀成 0。
- 做法：關鍵欄位用 ECC（SEC-DED）、多數決（三份取二）、或「值與其反碼都要正確」的編碼；讀出不一致直接當成最嚴格的狀態處理（Fail-Secure）。

## 分區規劃
| 分區 | 內容 | 讀取路徑 |
| 秘密區 | HUK、UDS、RPMB 金鑰種子 | **只走硬體 key bus 進 crypto_eng**，CPU 位址空間不可見 |
| 公開信任區 | Root Key Hash、Chip UID | CPU 可讀 |
| 計數區 | Anti-rollback 版本（溫度計碼） | CPU 可讀，寫入受控 |
| 控制區 | Lifecycle、JTAG disable、Secure boot enable | 硬體直接解碼 |

## 上電時序：最容易出事的幾個 cycle
- POR 釋放後 OTP 控制器自動讀取（auto-sense）把值載入 shadow register，這需要數百到數千 cycle。
- 這段時間 crypto_eng 若被啟動，key bus 上是**全 0 或未定值**——用全 0 金鑰加密的結果可被任何人解開。
- 解法：OTP 輸出 key_valid / otp_ready，crypto_eng 在 ready 之前拒絕所有使用 HUK 的命令（回錯誤，而不是等待或用 0 算）。
`, [
    ['等 OTP 就緒才允許使用 HUK，未就緒一律拒絕', String.raw`// key bus 介面：值 + valid + 完整性（ECC 已在 OTP 控制器內校正）
input  logic         otp_huk_valid;
input  logic [255:0] otp_huk;
input  logic         otp_huk_ecc_err;

wire huk_usable = otp_huk_valid & ~otp_huk_ecc_err & lc_prod;

always_comb begin
  cmd_reject = 1'b0;
  if (cmd_start && key_sel == KEY_HUK && !huk_usable)
    cmd_reject = 1'b1;           // 回 ERR_KEY_NOT_READY，不得用 0 或殘值運算
end

// 全 0 金鑰偵測（額外防線）
wire huk_all_zero = ~|otp_huk;
assign key_alarm = cmd_start & (key_sel == KEY_HUK) & huk_all_zero & otp_huk_valid;`, 'sv']
  ]);

  T('c2', 'arb', 'Anti-Rollback：用溫度計碼做硬體單調計數器', 'IP Core', String.raw`
= 攻擊者不需要偽造簽章，只要灌回「**有漏洞的舊版正版韌體**」就能攻破系統。防降版靠一個只能增加的計數器：映像的 SVN（Security Version Number）必須 ≥ 晶片記錄的最低版本。

## 為什麼用溫度計碼（Thermometer Code）
- OTP 只能 0 → 1。二進位計數 3（011）→ 4（100）需要把 1 變回 0，做不到。
- 溫度計碼：版本 n 就是燒了 n 個 1（0000_0111 = 3）。**每次升版只多燒 1 個 bit，天生單調**，也不需要進位邏輯。
- 代價：64 bit 只能記 64 次升版。所以 **SVN 只在修安全漏洞時才遞增**，一般功能更新不動它。

## 讀取時的安全細節
| 問題 | 做法 |
| 中間有洞（0011_0111）是故障或攻擊 | 硬體檢查必須是連續的 1，否則視為錯誤 |
| 雷射把高位讀成 0 → 版本變小 | 搭配冗餘副本或 ECC；取兩份中較大的版本 |
| 燒錄中斷電 | 燒錄流程先燒、再讀回驗證，失敗保留舊值 |

## 兩階段提交
- 新映像 SVN 比計數器大時，**先允許開機**，等 OS 確認新版正常（例如連續開機成功、核心服務起來）才燒 OTP 推進計數器。
- 否則新版有 bug 會變成「升級變磚又不能退」。

## 和 Key Ladder 綁定
- 把目前的 SVN 混入金鑰衍生（KDF context），舊版韌體即使被灌回，也**衍生不出新版的金鑰**，讀不到新版加密的資料。這是純硬體就能做到的第二道防線。

! 不要把開機次數、build number 這種高頻變動的值放進 OTP 計數器，幾天就燒滿。高頻計數用 RPMB 或有磨損均衡的 NV 儲存。
`, [
    ['溫度計碼解碼與合法性檢查', String.raw`// 64-bit 溫度計碼 → 版本號，並檢查是否為連續的 1
function automatic logic [6:0] therm2bin(input logic [63:0] t);
  therm2bin = '0;
  for (int i = 0; i < 64; i++) therm2bin += t[i];
endfunction

wire [63:0] t_a = otp_svn_a, t_b = otp_svn_b;          // 兩份冗餘副本
wire valid_a = ((t_a + 64'd1) & t_a) == 64'd0;          // 形如 0..01..1
wire valid_b = ((t_b + 64'd1) & t_b) == 64'd0;
wire [6:0] svn_a = therm2bin(t_a), svn_b = therm2bin(t_b);

assign min_svn   = (svn_a > svn_b) ? svn_a : svn_b;       // 取較大者，故障只會讓版本「變嚴」
assign svn_alarm = ~valid_a | ~valid_b | (svn_a != svn_b);`, 'sv']
  ]);

  T('c2', 'dice', 'Measured Boot 與 DICE：用 Hash 鏈衍生裝置身分', 'TEE/FW', String.raw`
= Secure Boot 是「不合格就不准執行」；Measured Boot 是「**每一段都留下不可偽造的指紋**」。DICE 再往前一步：把指紋直接混進金鑰，**跑的程式不同，算出來的身分金鑰就不同**。

## Hash Extend
= PCR_new = SHA-256( PCR_old ‖ SHA-256(下一階段映像) )

只能往前延伸，不能設定成任意值。因為 hash 抗碰撞，任何一段被改過，最終值就完全不同，遠端伺服器一看就知道。

## DICE 的層層衍生
| 層 | 輸入 | 輸出 |
| 硬體（ROM + crypto_eng） | UDS（OTP 中的唯一秘密）+ Hash(Layer 0 韌體) | CDI_0 = KDF(UDS, H(L0)) |
| Layer 0 | CDI_0 + Hash(Layer 1) | CDI_1 = KDF(CDI_0, H(L1)) |
| …… | | 每層再由 CDI 衍生非對稱金鑰對，簽發下一層的憑證 |

## 為什麼這是硬體問題
1. **UDS 必須在 Layer 0 執行前鎖死**：計算完 CDI_0 後，硬體讀取 UDS 的路徑要關閉（sticky lock，只有 POR 才解開）。Layer 0 被攻破也拿不到 UDS。
2. **CDI 的計算要由不可變的程式碼完成**：通常是 ROM + crypto_eng 的 HMAC 引擎，直接把 UDS 從 OTP 的 key bus 當作 HMAC key。
3. **crypto_eng 要支援「key 來自 key bus、data 來自軟體」的 HMAC / HKDF**，並能把結果寫到「下一層可讀，但上一層秘密已鎖」的地方。

## 和 Secure Boot 的分工
| | Secure Boot | Measured Boot / DICE |
| 未授權程式 | 拒絕執行 | 可以執行，但身分金鑰不同 |
| 適合 | 防止被植入 | 遠端證明、韌體更新後金鑰自動輪換 |
| 失敗時 | 裝置不開機 | 裝置開機但無法通過遠端證明 |
`, [
    ['DICE 第一層衍生的硬體流程', String.raw`// ROM 呼叫：CDI_0 = HMAC-SHA256(key = UDS(key bus), msg = H(L0))
// UDS 只能透過 key_sel = KEY_UDS 使用，且只在 uds_lock 之前
always_ff @(posedge clk or negedge por_n)     // 只有 POR 能解鎖
  if (!por_n)                 uds_lock <= 1'b0;
  else if (uds_lock_set)      uds_lock <= 1'b1;   // ROM 算完 CDI_0 後寫 1

wire uds_usable = ~uds_lock & otp_uds_valid;
assign cmd_reject_uds = cmd_start & (key_sel == KEY_UDS) & ~uds_usable;

// CDI 輸出寫入 key slot（標記 KDF_ONLY），而不是直接給軟體讀
assign cdi_to_slot = hmac_done & (dst_sel == DST_KEY_SLOT);`, 'sv']
  ]);

  T('c2', 'lc', '晶片生命週期狀態機：用編碼距離對抗故障注入', 'SoC Bus', String.raw`
= Lifecycle 決定「這顆晶片現在是測試品還是量產品」，直接控制 JTAG、Scan、金鑰路徑。**它是整顆晶片權限最高的一組 bit**，所以編碼方式本身就是安全設計。

## 典型狀態
| 狀態 | JTAG / Scan | 金鑰 | 說明 |
| TEST / DFT | 全開 | 固定測試金鑰 | 晶圓測試 |
| PROVISIONING | 受限 | 可燒錄 HUK | 產線佈建 |
| PRODUCTION | 關閉（需認證解鎖） | 真實 HUK | 量產 |
| RMA | 重新開放 | **真實金鑰已零化** | 失效分析 |
| SCRAP / INVALID | 全關 | 全部不可用 | 終止 |

## 為什麼不能用單一 bit
- 「0 = TEST、1 = PROD」：電壓毛刺或雷射讓那個 bit 的 sense amp 讀成 0，量產晶片就變回測試模式。
- 做法：每個狀態用一個多 bit 的「魔術碼」，彼此的**漢明距離 ≥ 4（甚至更多）**；並設計成「從安全狀態往不安全狀態需要把 1 變 0」——**OTP 物理上做不到**。
- 所有不屬於合法碼的值 → 解碼成 INVALID（最嚴格），而不是預設成某個合法狀態。

## 狀態轉移要單向
- PROD → RMA 需要原廠簽章的 challenge-response，而且進入 RMA 的瞬間**硬體自動零化所有客戶金鑰與 HUK 路徑**，然後才開 JTAG。
- 轉移靠燒 OTP 實現，所以天生不可逆。

## 狀態訊號怎麼分發
- 解碼結果不要只輸出 1 bit 的 lc_prod 給各模組。用多 bit 編碼的 enable（例如 4 bit 的 lc_tx_t，只有 4'b1010 代表 ON），每個接收端自己檢查，**單點翻轉無法把 OFF 變成 ON**。
- crypto_eng 的 key mux：不在 PROD 就選測試金鑰或全 0（並標記為不可用於正式用途）。

## 動手玩
下方互動示範可以輸入自己的狀態編碼，計算兩兩漢明距離，看單一 bit 錯誤會不會讓某個狀態變成另一個合法狀態。
`, [
    ['多 bit 編碼的 enable 訊號與 Fail-Secure 解碼', String.raw`// 參考 OpenTitan 的 lc_tx_t 概念：只有特定 4-bit 值代表 ON
typedef enum logic [3:0] { LC_ON = 4'b1010, LC_OFF = 4'b0101 } lc_tx_e;

// 在 crypto_eng 內部再次檢查，只有完全等於 LC_ON 才算開啟
wire lc_prod_on = (lc_prod_en_i == LC_ON);
wire lc_tx_bad  = (lc_prod_en_i != LC_ON) && (lc_prod_en_i != LC_OFF);

always_comb begin
  unique case (1'b1)
    lc_prod_on: key_mux_sel = KEY_REAL_HUK;
    default:    key_mux_sel = KEY_TEST_CONST;   // 任何非 ON 值都走測試金鑰
  endcase
end
assign lc_alarm = lc_tx_bad;                    // 非法編碼 → 警報 + 零化`, 'sv']
  ], 'lcham');
})();
// ================= 硬體安全：內容（Crypto IP 核心微架構） =================
(() => {
  const H = window.HSL = window.HSL || {};
  const TT = H.TOPICS = H.TOPICS || [];
  const T = (sec, id, title, role, h, code = [], demo = '') => TT.push({ sec, id, title, role, h, code, demo });

  T('c2', 'otpctl', 'OTP / eFuse 控制器電路設計：燒錄、讀取、鎖定', 'IP Core', String.raw`
= OTP 控制器是信任根的「硬體驅動程式」：它決定**怎麼燒、怎麼讀、讀出來的值給誰**。設計得不好，再好的金鑰也會從這裡漏出去，或被故障注入改掉。

## 控制器的組成
| 區塊 | 功能 | 安全重點 |
| 燒錄時序產生器 | 產生 program pulse（寬度、電流 / 高壓）、逐 bit 燒錄 | 燒錄只能在特定 Lifecycle 狀態與解鎖後進行 |
| 高壓 / 電流源 | eFuse 需大電流；antifuse 需高壓（charge pump） | 平時關閉；燒錄致能要多重條件 |
| Sense amplifier | 讀取時比較 bit cell 與參考電阻 | 提供 normal / margin read 兩種門檻 |
| Shadow register | 上電 auto-sense 後把值存在正反器 | 秘密欄位的 shadow 只連到 key bus |
| ECC / 冗餘 | SEC-DED 或多數決 | 錯誤要回報；不可修正錯誤 → Fail-Secure |
| 存取控制 | 每個分區的讀 / 寫 / 鎖定屬性 | 寫鎖、讀鎖都只能由 POR 清除 |

## 為什麼要有 margin read
- 燒錄不完全的 bit，常溫正常讀取是 1，但高溫或老化後可能讀成 0。
- 燒錄後用**更嚴格的門檻（margin read）讀回驗證**，不通過就補燒或標記失敗。量產測試也用 margin read 篩掉邊緣晶片。
- 攻擊角度：攻擊者也可以利用低溫 / 低壓讓 margin 不足的 bit 翻轉，所以燒錄驗證要嚴格。

## 上電讀取流程（auto-sense）
1. POR 釋放 → 控制器依序讀取所有需要的分區到 shadow register（數百至數千 cycle）。
2. 每個分區讀完做 ECC / 完整性檢查，產生 valid 與 error。
3. 全部完成才拉高 otp_ready；**在此之前所有依賴 OTP 的模組（Lifecycle、crypto_eng、debug 控制）都必須保持在最嚴格的狀態**。

## 燒錄的安全條件
- 燒錄介面受 Lifecycle 控制：PROD 後只開放 anti-rollback 計數區等少數欄位。
- 寫鎖位元（per-partition write lock）燒下去後，控制器在硬體上**擋掉 program pulse**，不只是軟體不呼叫。
- 燒錄過程斷電或被打斷：每個欄位燒完讀回比對，失敗要能偵測，不能留下半燒狀態被當成合法值。

! 秘密分區（HUK、UDS）的 shadow register 輸出若經過 APB 讀取 mux，即使 mux 選擇訊號在正常情況下不會選到它，故障注入或 debug 模式也可能讓它被選中。**秘密值的正反器輸出，在網表上就不應該有到 CPU 讀取路徑的連線。**
`, [
    ['分區存取控制與 Fail-Secure 的 ready 訊號', String.raw`// 每個分區：讀鎖、寫鎖、是否為秘密（秘密分區永不接 APB 讀取）
typedef struct packed { logic secret; logic rd_lock; logic wr_lock; } part_attr_t;

// APB 讀取 mux 只連接非秘密分區（在 generate 階段就排除秘密分區）
for (genvar p = 0; p < NUM_PART; p++) begin : g_rd
  if (!PART_SECRET[p]) assign apb_rd_vec[p] = part_shadow[p] & {32{~rd_lock[p]}};
  else                 assign apb_rd_vec[p] = '0;      // 網表上沒有連線
end

// 程式燒錄脈衝的硬體閘門：寫鎖、Lifecycle、解鎖序列全部成立才能出脈衝
assign prog_pulse_en = prog_req & ~wr_lock[prog_part] & lc_allow_prog[prog_part] & prog_unlocked;

// ready：所有分區讀完且無不可修正錯誤
assign otp_ready = sense_done & ~|part_uncorr_err;`, 'sv']
  ]);

  // ================= 3. Crypto IP 核心 =================
  T('c3', 'keyport', '硬體金鑰路徑隔離：Key Port、Key Slot 與用途屬性', 'IP Core', String.raw`
= 最根本的原則：**金鑰的值永遠不出現在軟體可讀的位置**。金鑰從 OTP / Key Ladder 經專用的硬體連線進入 key slot，軟體只能說「用 slot 3 做 AES 解密」，看不到 slot 3 的內容。

## Key Slot 的組成
| 欄位 | 說明 |
| value | 金鑰值（128~512 bit），只連到運算核心 |
| valid | 是否已載入 |
| usage | 允許的用途：ENC / DEC / MAC / KDF_ONLY / 可否匯出（wrap） |
| owner | Secure / Non-secure、Master ID、TA / VM ID |
| origin | 來源：HUK 衍生 / 軟體寫入 / 隨機產生 |
| lock | 鎖定後屬性不可改，只能清除 |

## 為什麼用途屬性要由硬體強制
- **KDF_ONLY**：根金鑰只能拿來衍生，不能直接加密資料。否則攻擊者可以拿它加密已知明文，再對結果做離線分析或側通道攻擊（大量已知明文的 DPA 樣本）。
- **ENC 與 DEC 分開**：只允許解密的內容金鑰（DRM），不能被拿去加密任意資料偽造內容。
- **不可匯出**：禁止把 slot 用來加密另一個 slot 再讀出（key wrap 也要檢查目標屬性）。
- 屬性檢查在 FSM 啟動前完成，**不符合就不開始運算**，也不留下任何部分結果。

## 實體層的隔離
1. RTL：key slot 正反器的 Q 只接到 AES 的 AddRoundKey / key schedule，**沒有任何 mux 回到 prdata / rdata**。
2. DFT：key slot 不進一般 scan chain，或在 scan mode 時強制清零（見「DFT / JTAG」）。
3. Formal：用 Security Path Verification 證明從 key slot 到任何匯流排輸出都沒有路徑（見「形式驗證」）。
4. 軟體寫入的金鑰槽：Write-only，讀取回 0；寫入時要在同一個 cycle 寫完或有原子性（避免一半新一半舊的金鑰被使用）。

! 開發時為了 debug 留下的「key readback」暫存器，是 tape-out 前最常被遺漏的後門。用 lint 規則或 formal 檢查來擋，不要靠人記得刪。
`, [
    ['用途屬性在啟動前檢查', String.raw`typedef struct packed {
  logic valid, lock, sec_only;
  logic u_enc, u_dec, u_mac, u_kdf;   // 用途
  logic exportable;
} key_attr_t;

key_attr_t a;
assign a = slot_attr[cmd_slot];

always_comb begin
  attr_ok = a.valid;
  unique case (cmd_op)
    OP_AES_ENC: attr_ok &= a.u_enc & ~a.u_kdf_only;
    OP_AES_DEC: attr_ok &= a.u_dec & ~a.u_kdf_only;
    OP_HMAC:    attr_ok &= a.u_mac;
    OP_KDF:     attr_ok &= a.u_kdf;
    OP_WRAP:    attr_ok &= slot_attr[cmd_src_slot].exportable;   // 被包裝的那把要可匯出
    default:    attr_ok  = 1'b0;
  endcase
  if (a.sec_only && cmd_is_ns) attr_ok = 1'b0;                    // NS 不能用 Secure 金鑰
end
assign fsm_start = cmd_start & attr_ok;
assign err_attr  = cmd_start & ~attr_ok;`, 'sv']
  ]);

  T('c3', 'ladder', '硬體 Key Ladder：多層衍生、身分綁定與目標鎖定', 'IP Core', String.raw`
= Key Ladder 是純硬體的狀態機：從 HUK 開始一層層衍生（HUK → device key → … → session key），**每一層的中間金鑰都只存在硬體暫存器裡**，最後的金鑰也只能送到指定的運算單元。

## 為什麼要分層
| 理由 | 說明 |
| 單向性 | 用 KDF（SP 800-108、HKDF）衍生，子金鑰洩漏也推不回父金鑰 |
| 隔離 | 不同用途（儲存、DRM、RPMB、TA）衍生不同的金鑰，一個被破不影響其他 |
| 減少根金鑰暴露 | HUK 只參與少數次運算，DPA 能收集的波形很少 |
| 換金鑰不換晶片 | 改變衍生輸入（版本、用途）就能換一組金鑰 |

## 衍生輸入裡一定要有「硬體決定的欄位」
衍生資料（diversification / context）分兩部分：
- **軟體提供**：用途標籤、檔案 ID、session nonce。
- **硬體強制混入**：呼叫者的安全屬性（NS bit）、Master ID / TA ID、目前 SVN、Lifecycle 狀態。

! 如果衍生資料完全由軟體提供，Non-secure 軟體只要傳入和 Secure 相同的參數，就能**在自己的 slot 裡算出一模一樣的金鑰**。硬體欄位是防止這件事的唯一方法。

## SP 800-108 Counter Mode 的輸入格式
= K_out = PRF( K_in, [i] ‖ Label ‖ 0x00 ‖ Context ‖ [L] )

- Label 標示用途、0x00 分隔、Context 綁定身分、L 是輸出長度——格式固定才能避免「不同用途的輸入剛好拼成同一個字串」。

## 狀態機的安全行為
1. 每一層都檢查前一層的屬性（例如目標用途是否允許）。
2. 中途錯誤、重置、權限不符 → **所有中間層 slot 立即清零**。
3. 最後一層可以設定目的地綁定：例如只能送到內部 AES 解密器的影片通道（DRM），軟體連「拿來加密」都做不到。
4. 已鎖定的層級不可再被覆寫，直到 POR。

> 本站「加密測試台」裡有 Key Ladder 計算器，可以用 hex 實際算各層的衍生結果。
`, [
    ['衍生輸入中硬體強制混入身分', String.raw`// Context 由硬體組合：軟體只能決定 label 與 sw_ctx
wire [7:0]   hw_world = cmd_is_ns ? 8'h4E : 8'h53;       // 'N' / 'S'
wire [15:0]  hw_mid   = axi_master_id_q;
wire [7:0]   hw_svn   = min_svn;
wire [7:0]   hw_lc    = lc_state_code;

// SP 800-108 counter mode：i || Label || 0x00 || Context || L
assign kdf_msg = { 32'd1, sw_label, 8'h00,
                   hw_world, hw_mid, hw_svn, hw_lc, sw_ctx,   // 硬體欄位在前，軟體無法覆蓋
                   32'd256 };

// 任一層失敗 → 清除所有中間層
always_ff @(posedge clk or negedge rst_n)
  if (!rst_n || ladder_abort) for (int l = 0; l < LVL; l++) lvl_key[l] <= '0;
  else if (lvl_done)          lvl_key[cur_lvl] <= cmac_out;`, 'sv']
  ]);

  T('c3', 'trng', 'TRNG：熵源、線上健康測試與 DRBG', 'IP Core', String.raw`
= 所有金鑰、IV、ECDSA 的 k、遮罩用的亂數都來自 TRNG。**亂數一壞，所有密碼學都失效**——ECDSA 的 k 只要有幾個 bit 可預測，用格攻擊（lattice）就能解出私鑰。

## 架構三層
| 層 | 做什麼 | 為什麼 |
| 熵源（Noise Source） | 自由振盪的環形振盪器（RO）互相取樣，靠熱雜訊造成的相位抖動產生不確定性 | 物理不可預測性的唯一來源 |
| 健康測試（SP 800-90B） | 即時監看原始位元：RCT、APT | 偵測熵源失效、被攻擊（凍結、注入鎖定） |
| 調理 + DRBG（SP 800-90A） | 把低熵、有偏的原始位元壓縮成全熵種子，再用 CTR_DRBG / HASH_DRBG 擴展 | 速度快、輸出統計均勻；定期 reseed |

## 兩個必做的線上健康測試
- **RCT（Repetition Count Test）**：同一個值連續出現 C 次就警報。C = 1 + ⌈20 / H⌉（α = 2^{-20}，H 是每個樣本的估計最小熵）。H = 1 時 C = 21。
- **APT（Adaptive Proportion Test）**：在視窗 W 個樣本中，第一個樣本的值出現次數 ≥ C 就警報。二元熵源 W = 1024；H = 1 時 C = 589，H = 0.5 時 C = 793。
- 測試失敗：停止輸出、清除 DRBG 狀態、回報錯誤，等待重新初始化。

## 硬體實作的坑
1. **合成會把 RO 優化掉**：RO 是反相器接成環，工具會認為是組合迴路或無用邏輯。要 dont_touch、固定 cell，並在 STA 中設成 false path。
2. **注入鎖定（injection locking）**：多個 RO 頻率接近、電源共用時會互相拉住，或被外部注入的訊號鎖頻，抖動大幅下降。要不同長度、不同位置、獨立濾波的電源。
3. **環境攻擊**：低溫、低壓、超頻會讓熵下降。健康測試要能抓到，必要時加溫度 / 電壓感測器。
4. **開機時**：首次健康測試與 DRBG 初始播種完成前，讀亂數暫存器必須回錯誤（不是回固定值或 0）。

## 動手玩
下方示範模擬一個 RO 熵源，可以加入偏差、卡住、週期性鎖定，看 RCT 與 APT 何時觸發。
`, [
    ['RCT 與 APT 的硬體實作（二元熵源）', String.raw`// RCT：連續相同值的計數
always_ff @(posedge clk or negedge rst_n)
  if (!rst_n)            begin rct_cnt <= 1; prev <= 1'b0; end
  else if (sample_vld)   begin
    if (bit_in == prev)  rct_cnt <= rct_cnt + 1;
    else                 rct_cnt <= 1;
    prev <= bit_in;
  end
assign rct_fail = sample_vld & (rct_cnt >= RCT_C - 1) & (bit_in == prev);  // RCT_C = 21

// APT：視窗 1024，計數第一個樣本值出現的次數
always_ff @(posedge clk or negedge rst_n)
  if (!rst_n) begin apt_idx <= '0; apt_cnt <= '0; end
  else if (sample_vld) begin
    if (apt_idx == 0) begin apt_ref <= bit_in; apt_cnt <= 1; end
    else if (bit_in == apt_ref) apt_cnt <= apt_cnt + 1;
    apt_idx <= (apt_idx == 1023) ? '0 : apt_idx + 1;
  end
assign apt_fail = (apt_cnt >= APT_C);      // APT_C = 589（H = 1）

assign trng_alarm = rct_fail | apt_fail;   // → 停止輸出、清 DRBG、通知 Secure`, 'sv']
  ], 'trng');

  T('c3', 'aead', 'AES-GCM / CCM 硬體：吞吐、IV 管理與明文釋放時機', 'IP Core', String.raw`
= AEAD 同時提供機密性與完整性。硬體設計的難點不只是速度，而是三個「密碼學正確但硬體容易做錯」的地方：**IV 不可重複、計數器不可回繞、驗證失敗的明文不可外流**。

## GCM 的資料路徑
| 單元 | 運算 | 硬體 |
| AES-CTR | 加密計數器得到 keystream，與資料 XOR | AES 核心（輪迭代或流水線） |
| GHASH | 在 GF(2^{128}) 上累積 Y = (Y ⊕ X) · H | 128 × 128 有限域乘法器（Karatsuba 或多 cycle） |
| H | H = AES_K(0^{128}) | 一次運算，存在內部，**不可讀出** |
| Tag | T = GHASH 結果 ⊕ AES_K(J0) | 最後一次 AES |

吞吐量取決於 AES 與 GHASH 誰慢。全展開 AES（10 輪流水線）每 cycle 一個 block 時，GHASH 也要每 cycle 完成一次乘法；面積不夠時用 4 個 H 的冪次（H、H^{2}、H^{3}、H^{4}）做聚合，平行處理。

## 三個安全要點
1. **Nonce 重用 = 災難**：同一把金鑰、同一個 IV 加密兩則訊息，keystream 相同（明文 XOR 洩漏），而且可以解出 GHASH 金鑰 H，之後任意偽造 tag。硬體可以內建 IV 產生器（DRBG 或計數器），或至少偵測同一 key slot 連續使用相同 IV。
2. **32-bit 區塊計數器**：GCM 的 inc32 只遞增低 32 bit，單一訊息最多 2^{32} − 2 個 block（約 64 GiB）。硬體要在溢位前報錯，不能讓計數器回繞重複 keystream。
3. **驗證失敗的明文**：GCM 解密是串流的，明文會在 tag 驗證完成**之前**就產生。

## 明文釋放策略（硬體選擇）
| 策略 | 做法 | 代價 |
| 先驗後放 | 解密結果暫存在內部或 Secure buffer，tag 通過才寫出 | 需要緩衝區，大訊息不可行 |
| 寫到安全目的地 | 明文寫到 Secure-only 緩衝區，驗證失敗就清除該區 | 需要 Secure 記憶體與清除機制 |
| 兩次掃描 | 第一次只算 GHASH 驗證，第二次才解密輸出 | 頻寬加倍 |
| 串流 + 失敗中斷 | 照常輸出，失敗時通知軟體丟棄 | 最快，但依賴軟體正確處理 |

## Tag 比對要常數時間
計算出的 tag 與預期 tag 要**全部 128 bit 一次 XOR 再 OR 歸約**，一個 cycle 得出結果；不可逐 byte 比較並提早結束（見「時序側通道」的動手玩）。
`, [
    ['常數時間 tag 比對與計數器溢位保護', String.raw`// 128-bit 一次比較：結果出現的時間與哪個 byte 不同無關
wire tag_mismatch = |(calc_tag ^ exp_tag);

always_ff @(posedge clk)
  if (tag_cmp_en) begin
    tag_ok  <= ~tag_mismatch;
    err_tag <=  tag_mismatch;
  end

// GCM inc32：低 32 bit 遞增，到 0xFFFF_FFFF 前就報錯
wire ctr_will_wrap = (ctr_q[31:0] == 32'hFFFF_FFFF);
always_ff @(posedge clk or negedge rst_n)
  if (!rst_n)                  ctr_q <= '0;
  else if (blk_fire) begin
    if (ctr_will_wrap)         err_ctr_ovf <= 1'b1;     // 停止並報錯，不回繞
    else                       ctr_q[31:0] <= ctr_q[31:0] + 1;
  end

// 解密：tag 未通過前，明文只寫入 Secure staging buffer
assign out_dst_sel = (mode == GCM_DEC && !tag_ok) ? DST_STAGING : DST_USER;`, 'sv']
  ], 'timing');

  T('c3', 'pka', 'PKA：Montgomery 模乘、常數時間階梯與輸入驗證', 'IP Core', String.raw`
= RSA 與 ECC 的核心都是大數模運算。PKA 硬體的設計目標有兩個互相拉扯的方向：**快**（模乘越快越好）與**和秘密無關**（每個 bit 的運算時間、功耗都一樣）。

## Montgomery 模乘：為什麼硬體愛用
- 一般模乘 a·b mod N 需要大數除法（試商），硬體昂貴又難以常數時間。
- Montgomery 把數字轉到 R = 2^{k} 的域：MontMul(a, b) = a·b·R^{-1} mod N。**除以 R 只是右移**，約減只需要「加上 N 的某個倍數讓最低位為 0」。
- 硬體實作成以 w-bit 字組（例如 64 bit）為單位的迭代或脈動陣列（systolic array）：每一步一個 w × w 乘加，非常規則，適合流水線。
- 最後的條件減法（結果 ≥ N 時減 N）是**資料相依的分支**——要改成「一律計算減法，再用 mux 選擇」，或使用不需最終減法的變形（把 R 放大一點，讓中間值永遠 < 2N）。

## 演算法層的常數時間
| 演算法 | 危險版本 | 安全版本 |
| RSA 模冪 | Square-and-Multiply：bit = 1 才乘 | Montgomery Ladder 或固定視窗 + 每次都乘（dummy 也算） |
| ECC 純量乘 | Double-and-Add：bit = 1 才加 | Montgomery Ladder：每個 bit 都做一次 add 與一次 double |
| 點運算公式 | 遇到特殊點（無窮遠點、P = Q）走不同公式 | 完整加法公式（complete formulas），沒有特殊情況 |

## 抗 DPA 的隨機化
- **射影座標隨機化**：(x, y) → (λX, λY, λZ)，λ 隨機，中間值每次都不同。
- **純量盲化**：k' = k + r·n（n 是曲線階），結果相同但每次運算的 bit 序列不同。
- **RSA 指數盲化 / 訊息盲化**：d' = d + r·φ(N)、m' = m·r^{e}。

## 輸入驗證（Invalid Curve Attack）
ECDH 收到對方公鑰點 P 時，若不檢查 P 是否在曲線上，攻擊者可以送一個在「弱曲線」上的點，運算結果洩漏私鑰在小群中的值，多次收集後用中國剩餘定理還原私鑰。硬體 / 韌體必須檢查：
1. P 不是無窮遠點；2. 0 ≤ x, y < p；3. y^{2} ≡ x^{3} + ax + b (mod p)；4. （必要時）n·P = O。

> 故障防護：RSA-CRT 簽章後一定要驗算（見「故障注入」的 Bellcore 動手玩）；ECDSA 簽章後驗章，或檢查點運算結果仍在曲線上。
`, [
    ['Montgomery Ladder：每個 bit 的運算完全一樣', String.raw`// ECC 純量乘：R0 = O, R1 = P；從最高位往下
// 每一步都做一次 add 與一次 double，只有「交換」依 bit 決定，且用條件交換（cswap）
for (i = KBITS-1; i >= 0; i--) begin
  b = k[i];
  cswap(R0, R1, b);        // 以 mask 實作：t = (R0 ^ R1) & {W{b}}; R0 ^= t; R1 ^= t;
  R1 = point_add(R0, R1);  // 一定執行
  R0 = point_dbl(R0);      // 一定執行
  cswap(R0, R1, b);
end
// 結果 R0 = k·P；每一輪的運算序列、cycle 數與 k 無關`, 'txt']
  ]);

  T('c3', 'pqc', 'PQC 硬體：ML-KEM / ML-DSA 的 NTT、Keccak 與記憶體', 'IP Core', String.raw`
= NIST 已於 2024 年發布 FIPS 203（ML-KEM，原 Kyber）與 FIPS 204（ML-DSA，原 Dilithium）。它們是格密碼，硬體的工作重心從「大數模乘」轉成「**很多小係數的多項式運算 + 大量 SHAKE 雜湊**」。

## 參數一覽
| 演算法 | 模數 q | 多項式次數 n | 公鑰 / 密文或簽章 |
| ML-KEM-768 | 3329（12 bit） | 256 | 公鑰 1184 B、密文 1088 B |
| ML-DSA-65 | 8380417（23 bit） | 256 | 公鑰 1952 B、簽章 3309 B |
| 對照：ECDSA P-256 | 256-bit 大數 | — | 公鑰 64 B、簽章 64 B |

## 硬體三大區塊
1. **NTT 蝶形單元**：把多項式乘法從 O(n^{2}) 降到 O(n log n)。Cooley-Tukey（正轉換）與 Gentleman-Sande（逆轉換）蝶形，可共用同一個單元。係數只有 12 / 23 bit，乘法器很小，可以並排很多個。ML-KEM 的 q = 3329 只支援到 7 層 NTT（不完整 NTT），最後一步是 2 次多項式的「基底乘法」。
2. **模約減**：Barrett 或 Montgomery 約減，常數時間。
3. **Keccak（SHAKE128 / 256）**：用來展開公開矩陣 A、產生雜訊、計算 hash；在很多實作中佔了一半以上的時間。一個 Keccak-f[1600] 每 1~2 cycle 完成一輪，24 輪一次排列。

## 記憶體才是瓶頸
- 每個多項式 256 個係數；ML-DSA-65 的矩陣 A 有 6 × 5 個多項式。
- 多個蝶形單元同時讀寫，**位址衝突**會讓單元閒置。要用多 bank SRAM + 位址交錯（bank = f(index)），讓每一層 NTT 的存取模式都無衝突。
- 公鑰、簽章是 KB 等級：DMA burst、內部緩衝區要能處理，不能沿用 ECC 時代「64 byte 放暫存器」的思維。

## 側通道重點
- **ML-KEM 解封裝的隱式拒絕（implicit rejection）**：重新加密比對失敗時，要輸出由秘密值 z 衍生的偽隨機金鑰，而且**成功與失敗兩條路徑的時間與功耗不能有差異**（FO 轉換的側通道攻擊就是利用這個差異）。比較要常數時間、選擇用 mux。
- **ML-DSA 的拒絕取樣**：簽章會重試直到通過範圍檢查，重試次數本身是公開的，但被拒絕的中間值不能洩漏。
- 秘密多項式的 NTT 要考慮遮罩（算術遮罩，模 q）。
`, [
    ['NTT 蝶形單元（Cooley-Tukey）與 Barrett 約減示意', String.raw`// a' = a + w·b,  b' = a - w·b  (mod q)，q = 3329
module ct_butterfly #(parameter Q = 3329) (
  input  logic [11:0] a, b, w,
  output logic [11:0] a_o, b_o
);
  logic [23:0] t;
  logic [11:0] wb;
  assign t  = b * w;
  // Barrett：wb = t - floor(t * m / 2^k) * q，再做一次常數時間條件減法
  localparam int K = 24;
  localparam logic [24:0] M = (1 << K) / Q;      // 預先計算
  logic [48:0] prod;
  logic [24:0] qest;
  logic [24:0] r;
  assign prod = t * M;
  assign qest = prod >> K;
  assign r    = t - qest * Q;
  assign wb   = (r >= Q) ? r - Q : r;            // 合成為 mux，兩邊都計算
  assign a_o  = (a + wb >= Q) ? a + wb - Q : a + wb;
  assign b_o  = (a >= wb) ? a - wb : a + Q - wb;
endmodule`, 'sv']
  ]);

  T('c3', 'zero', '金鑰零化與安全錯誤狀態機：Clock Gating 是最大陷阱', 'IP Core', String.raw`
= 零化（Zeroization）要做到：**任何時候、任何條件下，一個訊號就能讓所有秘密消失**。看起來簡單，但低功耗設計、狀態機編碼、重置架構都可能讓它失效。

## 什麼要被零化
| 類別 | 項目 |
| 金鑰 | 所有 key slot、Key ladder 中間層、輪金鑰（展開後的 key schedule） |
| 運算狀態 | AES state、GHASH Y 與 H、SHA 中間值、PKA 運算暫存器（含私鑰相關的大數） |
| 資料緩衝 | 輸入 / 輸出 FIFO、DMA residue buffer、context bank |
| 亂數 | DRBG 內部狀態（V、Key）、遮罩亂數暫存器 |
| SRAM | PKA / PQC 用的大型 SRAM：需要逐字清除，需要多個 cycle |

## 正反器 vs SRAM
- **正反器**：可以單 cycle 清除。用同步清除（需要 clock）或非同步清除（不需要 clock，但要注意 reset 樹的時序）。
- **SRAM**：無法單 cycle 清，需要一個清除 FSM 逐位址寫 0（或隨機值後再寫 0），完成前標記 SRAM 不可用，並拒絕讀取。

## Clock Gating 陷阱
- 低功耗設計常讓 key register 只在載入時才有 clock（ICG enable = key_load）。
- 警報觸發同步零化時，**ICG 沒開，清除訊號打不進正反器**，金鑰原封不動。
- 解法：ICG 的 enable 要 OR 上 zeroize；或零化使用非同步清除路徑；並在 formal / gate-level 模擬中驗證。

## 安全的錯誤狀態機
1. **編碼**：關鍵 FSM 用高漢明距離編碼（≥ 3 或更多）或 one-hot + 合法性檢查，單 bit 翻轉不會跳到另一個合法狀態。
2. **default 分支**：任何非法狀態 → 警報 + 零化 + 鎖死（只能 POR 解除）。注意合成工具可能把「不可達」的 default 優化掉，要設定 FSM 保留編碼（例如關閉 FSM 重新編碼、使用 safe FSM 選項）。
3. **Fail-Secure 而不是 Fail-Open**：錯誤時輸出全 0、拉低 done 以外的所有致能訊號，不能停在「已授權」狀態。
4. **警報不依賴軟體**：中斷可以通知軟體，但零化必須由硬體直接觸發。
`, [
    ['零化：ICG 致能必須包含 zeroize', String.raw`// 錯誤寫法：零化時 clock 被關，清不掉
//   icg u_icg (.en(key_load),            .clk(clk), .gclk(key_gclk));

// 正確：zeroize 強制打開 clock
icg u_icg (.en(key_load | zeroize), .clk(clk), .gclk(key_gclk));

always_ff @(posedge key_gclk or negedge rst_n)
  if (!rst_n)        key_q <= '0;
  else if (zeroize)  key_q <= '0;          // 值本身清除，不只是 valid
  else if (key_load) key_q <= key_d;

// SVA：zeroize 後下一個 cycle，所有金鑰暫存器必為 0
assert property (@(posedge clk) zeroize |=> (key_q == '0) && (rk_q == '0) && (state_q == '0));

// FSM：非法狀態 → 鎖死，只能 POR 解除
always_ff @(posedge clk or negedge por_n)
  if (!por_n) st <= ST_IDLE;
  else if (!(st inside {LEGAL_STATES})) st <= ST_LOCKUP;   // 合成需保留此檢查`, 'sv']
  ]);
})();
// ================= 硬體安全：內容（側通道與故障 + SoC 匯流排與除錯） =================
(() => {
  const H = window.HSL = window.HSL || {};
  const TT = H.TOPICS = H.TOPICS || [];
  const T = (sec, id, title, role, h, code = [], demo = '') => TT.push({ sec, id, title, role, h, code, demo });

  // ================= 4. 側通道與故障 =================
  T('c4', 'sca', '功耗與電磁側通道：為什麼 CMOS 會洩漏金鑰', 'SCA/FI', String.raw`
= CMOS 的動態功耗來自電容充放電：**P ≈ α · C · V^{2} · f**，其中 α 是翻轉率。暫存器從值 A 變成值 B 時，翻轉的 bit 數是 HD(A, B)（漢明距離）。**資料不同，翻轉數不同，電流就不同**——這就是功耗側通道的物理根源。

## 三種分析方法
| 方法 | 需要的波形 | 原理 |
| SPA（簡單功耗分析） | 1 條到數條 | 直接看波形形狀，例如 RSA 的 square 和 multiply 長得不一樣 |
| DPA（差分功耗分析） | 數百到數萬條 | 依金鑰猜測把波形分兩組，比較平均值差異 |
| CPA（相關性功耗分析） | 數百到數萬條 | 對每個金鑰猜測計算預測功耗，和實測波形算皮爾森相關係數，正確的猜測相關性最高 |

## 硬體 AES 的洩漏模型：為什麼攻擊最後一輪
- 軟體 AES 常用「S-box 輸出的漢明重量」模型。
- **輪迭代的硬體 AES**，state register 每個 cycle 被新的一輪結果覆寫，洩漏最強的是 **HD(第 9 輪結果, 密文)**。
- 最後一輪沒有 MixColumns，密文的每個 byte 只和一個 key byte 有關：猜 k10 的一個 byte g，計算 InvSbox(c ⊕ g) 得到第 9 輪的對應 byte，就能預測 HD。256 個猜測 × 16 個 byte，分開攻擊。
- 無防護的硬體 AES-128，CPA 常常幾千條波形就能還原全部金鑰（依量測雜訊而定）。

## EM 比功耗更危險
- 近場磁探針貼在去蓋晶片表面，可以只量 crypto_eng 那一小塊的輻射，**其他模組的雜訊被空間濾掉**，SNR 比量整顆晶片的 VDD 高很多。
- 對策包含 floorplan：不要讓 S-box 或 key register 位於容易探測的位置、上層金屬覆蓋（shield）、與高雜訊模組交錯放置。

## 對 IP 設計的直接影響
- 架構規劃時就決定目標等級（例如 PSA Level 3、SESIP 3、FIPS 140-3 Level 3 的非侵入式攻擊緩解），**預留遮罩、隱藏所需的面積與亂數頻寬**——事後補很困難。
- 暫存器重用方式會改變洩漏：同一個暫存器連續存放兩個秘密相關值，HD 直接洩漏兩者的 XOR。

## 動手玩
下方示範模擬硬體 AES 最後一輪的 HD 洩漏，你可以調整雜訊與波形數，看 CPA 需要多少條波形才能從 256 個猜測中找出正確的 key byte。
`, [
    ['CPA 的核心計算（對一個 key byte）', String.raw`import numpy as np

# traces: (N, T) 實測波形；ct: (N,) 密文某個 byte
def cpa_last_round(traces, ct, inv_sbox):
    HW = np.array([bin(x).count("1") for x in range(256)])
    t = traces - traces.mean(0)
    best = []
    for g in range(256):
        prev = inv_sbox[ct ^ g]                 # 猜測的第 9 輪 state byte
        hyp = HW[prev ^ ct].astype(float)       # HD(第 9 輪, 密文)
        h = hyp - hyp.mean()
        corr = (h @ t) / (np.linalg.norm(h) * np.linalg.norm(t, axis=0) + 1e-12)
        best.append(np.max(np.abs(corr)))
    return int(np.argmax(best)), best           # 相關性最高的猜測就是 key byte`, 'py']
  ], 'cpa');

  T('c4', 'mask', '硬體遮罩：Boolean、Arithmetic 與 DOM', 'SCA/FI', String.raw`
= 遮罩的想法：把秘密 x 拆成隨機的份額（shares），例如 x = x0 ⊕ x1，x0 是隨機值。**電路中任何單一條線上的值都和 x 統計無關**，一階 DPA 就失效。

## 線性 vs 非線性
| 運算 | 對份額怎麼做 | 成本 |
| XOR、ShiftRows、MixColumns、AddRoundKey | 每個份額各自做 | 面積約 ×2（一階） |
| S-box（GF(2^{8}) 求逆） | 交叉項 x_i·y_j 需要特別處理，加入新鮮亂數重新遮罩 | 面積、亂數、延遲都大幅增加 |
| 模加（SHA-2）、模乘（PQC） | 算術遮罩 x = (x0 + x1) mod 2^{n} | 需要 A2B / B2A 轉換 |

## 硬體的頭號敵人：Glitch
- 數學上安全的遮罩，在 CMOS 上可能失效：組合邏輯在穩定之前，不同路徑延遲不同，**訊號會短暫出現「同時看到兩個份額」的中間值**，功耗就和未遮罩的 x 相關。
- **Threshold Implementation（TI）**與 **DOM（Domain-Oriented Masking）**的核心：把運算切成多個 domain，跨 domain 的乘積項先**加新鮮亂數，再進暫存器**，暫存器擋住 glitch 往下傳。
- DOM 一階 AES S-box：每個 S-box 每次運算需要約 18 bit 新鮮亂數，並增加數個 cycle 的 latency。16 個 S-box 平行就是每 cycle 數百 bit 亂數——**需要專用的高頻寬 PRNG（例如由 TRNG 播種的輕量 PRNG）**。

## 實作上一定要做的事
1. **合成不能合併份額**：份額邏輯放在獨立階層，設定 dont_touch、關閉跨邊界最佳化；否則工具會把 x0 ⊕ x1 先算出來（看起來更省面積），遮罩直接被破壞。
2. **暫存器不要依序存兩個份額**：同一個暫存器先存 x0 再存 x1，HD = x0 ⊕ x1 = x，等於把秘密寫在功耗上。
3. **份額的初始化**：金鑰載入時就要以遮罩形式進入，不能先在暫存器裡存未遮罩的值。
4. **亂數品質與時序**：遮罩亂數若可預測或重複使用，遮罩形同虛設；亂數不足時要停下來等，而不是重用。
5. **驗證**：在 gate-level（含 SDF 延遲）做 TVLA，RTL 模擬看不到 glitch 洩漏。
`, [
    ['DOM 一階 AND 閘（domain-oriented masking）', String.raw`// z = x & y，x = x0 ^ x1，y = y0 ^ y1，r 為新鮮亂數
// 同 domain 項直接算；跨 domain 項先加 r 再進暫存器（擋 glitch）
module dom_and (
  input  logic clk,
  input  logic x0, x1, y0, y1, r,
  output logic z0, z1
);
  logic c01_q, c10_q, i0_q, i1_q;
  always_ff @(posedge clk) begin
    i0_q  <= x0 & y0;            // domain 0 內部項
    i1_q  <= x1 & y1;            // domain 1 內部項
    c01_q <= (x0 & y1) ^ r;      // 跨 domain：先遮罩、再進暫存器
    c10_q <= (x1 & y0) ^ r;
  end
  assign z0 = i0_q ^ c01_q;
  assign z1 = i1_q ^ c10_q;     // z0 ^ z1 = x & y
endmodule
// 合成：set_dont_touch [get_cells u_dom_and*]；份額不可跨階層最佳化`, 'sv']
  ], 'tvla');

  T('c4', 'hide', '隱藏對策：雙軌邏輯、亂序與時脈抖動', 'SCA/FI', String.raw`
= 遮罩是讓洩漏「統計上無關」；隱藏（hiding）是讓洩漏「**看不清楚**」——降低每條波形的訊噪比，或讓不同波形在時間上對不齊，攻擊者需要的波形數就大幅增加。

## 三類做法
| 做法 | 原理 | 代價 | 弱點 |
| 雙軌預充電邏輯（WDDL、SABL） | 每個訊號用 (a, ā) 兩條線；預充電階段都歸 0，求值階段恰好一條變 1，每 cycle 翻轉數固定 | 面積約 ×2~3、速度減半 | 兩條線的負載電容不平衡就會洩漏（繞線要對稱） |
| 亂序（shuffling） | 16 個 S-box 的處理順序每次隨機 | 少量控制邏輯、需要亂數 | 平行硬體（16 個 S-box 同時算）本身沒有順序可打亂 |
| 假運算（dummy rounds） | 在真運算前後隨機插入假輪 | 吞吐下降 | 假輪若和真輪可區分（例如用固定金鑰）就無效 |
| 時脈抖動 / 隨機延遲 | 內部時脈隨機抖動、隨機插入等待 cycle | 吞吐下降、時序收斂麻煩 | 波形對齊演算法（DTW、深度學習）能部分還原 |
| 雜訊產生器 | 在旁邊跑隨機翻轉的邏輯增加雜訊 | 功耗 | 攻擊者用 EM 局部量測可以避開 |

## 硬體上的關鍵考量
- **平行度本身就是一種隱藏**：16 個 S-box 同時運算時，攻擊一個 byte，其他 15 個 byte 的翻轉都是雜訊（演算法雜訊）。展開與平行化會提升安全性但增加面積。
- **假運算要和真運算不可區分**：用隨機金鑰、隨機資料、同樣的資料路徑，否則攻擊者可以在波形上辨識並剔除。
- **不能單靠隱藏**：現代對齊與深度學習側通道（DL-SCA）能大幅抵銷抖動與亂序。高等級產品是**遮罩 + 隱藏**同時使用：遮罩讓一階洩漏消失，隱藏讓高階攻擊需要的波形數暴增。

! WDDL 在 P&R 時必須要求差動對等長、相鄰、同層繞線，並做寄生參數萃取後的功耗模擬確認。只有 RTL 是雙軌，實體上不平衡，效果會大打折扣。
`);

  T('c4', 'timing', '時序側通道：常數時間 RTL 的設計規則', 'SCA/FI', String.raw`
= 時序攻擊不需要示波器，只需要計時——**遠端軟體就能做**。只要 done 出現的 cycle 數、或中斷觸發的時間和秘密有關，就會洩漏。

## RTL 層的規則
| 規則 | 違反時的例子 |
| FSM 的轉移條件不依賴秘密 | 遇到 key bit = 0 就跳過一個狀態 |
| 迴圈次數不依賴秘密 | 從私鑰最高的非零 bit 開始算（洩漏私鑰長度） |
| 比較器全寬度、單 cycle | 逐 byte 比較 tag，第一個不同就結束 |
| 算術單元固定延遲 | 偵測高位為 0 就提早結束的乘法 / 除法器 |
| 記憶體存取模式固定 | 查表時遇到某些值就跳過讀取，或位址依秘密決定（快取時序） |
| 錯誤回報時間一致 | padding 錯誤與 MAC 錯誤在不同時間點回報（Lucky13、padding oracle） |

## 「公開」與「秘密」的界線
- 可以依賴的：演算法模式、金鑰長度、資料長度（通常是公開的）。
- 不可依賴的：金鑰值、明文 / 密文內容、中間結果、驗證結果。
- 灰色地帶：PQC 的拒絕取樣次數是公開的；但 ML-KEM 解封裝的成功 / 失敗不可以有時間差。

## 驗證方法
1. **cycle 數 assertion**：在 UVM 中對同一模式、同一長度，灌入上千組不同的金鑰與資料，檢查 start 到 done 的 cycle 數**完全相同**。
2. **Formal**：證明 done 訊號的時間只與公開輸入有關（non-interference 性質），可用 2-safety（兩份設計、公開輸入相同、秘密不同，done 時間必須相同）。
3. **檢查第三方 IP**：商用 DesignWare 類的乘法器、除法器有「可變延遲」選項，用在秘密資料上前要確認配置。

## 動手玩
下方示範比較「逐 byte 提早結束」與「全寬度一次比較」兩種 tag 比對：攻擊者只靠量測 cycle 數，就能一個 byte 一個 byte 猜出正確的 tag。
`, [
    ['2-safety 的 formal 檢查：秘密不同，done 時間必須相同', String.raw`// 兩份相同設計：公開輸入相同、秘密（key）任意不同
crypto_core u_a (.clk, .rst_n, .start, .mode, .len, .key(key_a), .done(done_a), ...);
crypto_core u_b (.clk, .rst_n, .start, .mode, .len, .key(key_b), .done(done_b), ...);

// 性質：done 在兩份設計中永遠同時出現
assert property (@(posedge clk) disable iff (!rst_n) done_a == done_b);

// 同理可檢查 err 訊號、中斷、匯流排 ready 時間：
assert property (@(posedge clk) disable iff (!rst_n) (irq_a == irq_b) && (busy_a == busy_b));`, 'sv']
  ], 'timing');

  T('c4', 'fi', '故障注入：Glitch、EMFI、雷射與 Bellcore 攻擊', 'SCA/FI', String.raw`
= 故障注入是讓晶片「算錯」或「跳過」。數位電路的弱點在**時序**：正反器只在 setup / hold 時間內被滿足時才採樣正確，攻擊者讓路徑變慢或讓時脈提早，就能控制採樣結果。

## 注入手段與物理原理
| 手段 | 物理效應 | 精準度 | 成本 |
| 電壓毛刺（Crowbar） | VDD 瞬間下降 → 閘延遲增加 → setup 違規 | 時間精準、空間不精準 | 低（ChipWhisperer 等開源工具） |
| 時脈毛刺 | 插入一個很短的時脈週期 → 關鍵路徑來不及 | 時間精準 | 低（需要能控制外部時脈） |
| EMFI | 線圈產生強磁脈衝，在局部金屬線感應電流 | 數百微米 | 中 |
| 雷射（紅外線，從背面打） | 光電流讓特定電晶體導通，可翻轉單一正反器 | 單一 cell 等級 | 高 |
| 溫度 / 過壓 | 讓整體行為偏離規格 | 低 | 低 |

## 攻擊目標
1. **跳過檢查**：在「if (signature_ok)」的比較那一刻注入，讓結果變成通過——Secure Boot 最常見的攻擊。
2. **改變金鑰或資料**：讓 OTP 讀值、key slot 某個 bit 翻轉。
3. **差分故障分析（DFA）**：在 AES 第 8~9 輪注入單 byte 故障，比較正確與錯誤密文，數對樣本就能解出金鑰。
4. **Bellcore（RSA-CRT）**：CRT 加速簽章時分別計算 s_p = m^{d_p} mod p、s_q = m^{d_q} mod q 再合併。只要其中一個算錯，**gcd(S − S′, N)** 或 **gcd(S′^{e} − m, N)** 就等於 p 或 q——一條錯誤簽章就分解 N。

## 為什麼這對硬體設計是根本問題
- 軟體可以「檢查兩次」，但硬體的比較器、狀態機、OTP 讀值，都是單一時間點的單一訊號。**任何單點都可能被翻轉**，所以安全關鍵的判斷要多 bit 編碼、冗餘計算、事後驗算。
- RSA-CRT 簽章後一定要驗算（S^{e} mod N == m）或用不同的方式重算，不一致就不輸出並發出警報。

## 動手玩
下方示範用小質數模擬 RSA-CRT 簽章，在 s_p 注入故障，然後只用公開資訊和錯誤簽章分解 N。
`, [
    ['簽章後驗算（Verify-after-Sign）', String.raw`// RSA-CRT 簽章完成後，用公鑰驗算；不一致就不輸出並觸發警報
SIGN_CRT:   if (crt_done)               st <= VERIFY;
VERIFY:     begin                          // 以 e（通常 65537）做模冪，速度快
              if (verify_done) begin
                if (s_pow_e_mod_n == msg_rep) st <= OUTPUT;
                else begin
                  fault_alarm <= 1'b1;     // 不輸出 S′，清除 S′ 與中間值
                  st <= ZEROIZE;
                end
              end
            end
// 進一步：比較時用兩條獨立路徑（正邏輯與反邏輯），任何一條不一致就警報`, 'sv']
  ], 'bellcore');

  T('c4', 'fiprot', '抗故障硬體：DMR、時間冗餘、感測器與警報架構', 'SCA/FI', String.raw`
= 抗故障的思路是：**偵測到不一致就不輸出，並且由硬體直接進入安全狀態**。不一致可以來自空間冗餘（兩份電路）、時間冗餘（算兩次）、或物理感測器。

## 三類偵測
| 類型 | 做法 | 能抓到 | 抓不到 |
| 空間冗餘（DMR / TMR） | 兩份（或三份）邏輯同時運算比較 | 單點故障 | 同時打中兩份的共模故障（例如整體電壓毛刺） |
| 時間冗餘 | 同一硬體算兩次比較；第二次可用反相資料或不同遮罩 | 瞬時故障 | 永久故障、兩次都被打中 |
| 感測器 | 電壓毛刺偵測器、時脈頻率監測、溫度、光感測、主動屏蔽網 | 環境異常（在故障發生前） | 局部的雷射 / EM 若沒有觸發感測器 |
| 編碼 | FSM 高漢明距離、資料加同位 / ECC | 單 bit 翻轉 | 多 bit 精準翻轉 |

## 讓冗餘真正有效的細節
1. **兩份要不一樣**：第二份用反相邏輯（存 ~x、算 ~f），共模故障會讓兩份往同一方向錯，比較時就能發現。
2. **合成不能合併**：兩份放在不同階層並設定 dont_touch，否則工具會發現它們一樣而只留一份。
3. **實體上要分開**：placement 時保持距離，避免一發雷射或一個 EM 探針同時影響兩份。
4. **比較器本身也是單點**：比較結果用雙軌（一致 = 2'b01、不一致 = 2'b10，其他值也是警報）。

## 警報架構
- 警報要**不可被軟體遮蔽**，直接觸發：停止輸出 → 零化金鑰 → 鎖死引擎（或整顆晶片重置）。
- 中斷只是通知。如果只發 IRQ，攻擊者可以再打一次毛刺跳過中斷處理。
- 警報訊號本身用多 bit 編碼（避免被打成「沒有警報」），並可設定為 sticky，計數多次警報後永久停用（例如寫入 OTP 標記）。
- 誤報要考慮：感測器門檻太敏感會在正常電源雜訊下誤觸發，需要在各個 PVT corner 校正。
`, [
    ['DMR + 反相副本 + 雙軌比較', String.raw`// 副本 B 用反相資料運算：b_in = ~in，結果應為 ~out_a
aes_round u_a (.clk, .in(st_q),  .rk(rk_q),  .out(out_a));
aes_round_inv u_b (.clk, .in(~st_q), .rk(~rk_q), .out(out_b_n));  // 內部以反相邏輯實作

// 雙軌比較：一致 → 2'b01；不一致 → 2'b10
wire [1:0] cmp = (out_a == ~out_b_n) ? 2'b01 : 2'b10;
always_ff @(posedge clk or negedge por_n)
  if (!por_n)            alarm_q <= 1'b0;
  else if (cmp != 2'b01) alarm_q <= 1'b1;          // sticky，只有 POR 清除

assign zeroize_req = alarm_q | glitch_det | clk_mon_err;   // 直接進零化，不經軟體
// 合成：u_a、u_b 不同階層 + set_dont_touch；P&R：placement 分區隔開`, 'sv']
  ]);

  // ================= 5. SoC 匯流排與除錯 =================
  T('c5', 'axi', 'TrustZone-Aware AXI Slave：AxPROT、Master ID 與錯誤回應', 'SoC Bus', String.raw`
= AXI 把安全屬性放在位址通道：**AWPROT[1] / ARPROT[1]，0 = Secure、1 = Non-secure**。你的 slave 要在位址通道就決定這筆交易能不能做，並且在不能做的時候**乾淨地完成握手、回錯誤**。

## AxPROT[2:0]
| bit | 0 | 1 |
| [0] | Unprivileged | Privileged |
| [1] | **Secure** | **Non-secure** |
| [2] | Data | Instruction |

## 設計重點
1. **讀寫通道分開**：AW 和 AR 是獨立通道，可以同時有一筆 Secure 寫和一筆 Non-secure 讀進行中，權限檢查邏輯要各自一套。
2. **Burst 要鎖存屬性**：AxPROT 只在位址階段出現一次。寫 burst 的 W 資料拍沒有 PROT 資訊，必須用位址階段鎖存的結果，直到 WLAST / RLAST。多筆 outstanding 時，要依 ID 或 FIFO 順序對應。
3. **錯誤回應要完整走完握手**：拒絕的寫入仍要接收所有 W 拍（WREADY = 1）並回 BRESP = SLVERR（2'b10）；拒絕的讀取要回滿 ARLEN + 1 拍 RVALID，RRESP = SLVERR、RDATA = 0、最後一拍 RLAST。**卡住不拉 READY 會讓整條互連掛死**——這本身就是一種 DoS 攻擊。
4. **Master ID / AxUSER**：同為 Secure，仍可能需要區分是 CPU 的 TEE 還是安全協處理器（例如 iSE）。互連會把 master 身分放在 AxID 高位或 AxUSER，key slot 可以綁定特定 master。

## SLVERR 還是 DECERR
| 回應 | 意義 | 何時用 |
| SLVERR（2'b10） | slave 收到但拒絕 | 位址存在但權限不足 |
| DECERR（2'b11） | 沒有 slave 對應 | 互連 / 防火牆擋下，或位址空洞 |

! 寫入被拒絕時，不只是「不寫入暫存器」，也不能觸發任何副作用（例如寫 START 暫存器啟動運算、W1C 清中斷、FIFO push）。
`, [
    ['讀取 burst 被拒絕時仍完整回應', String.raw`// AR 階段鎖存權限，之後的每一拍都用這個結果
always_ff @(posedge clk or negedge rst_n)
  if (!rst_n) begin rd_deny <= 1'b0; beats_left <= '0; end
  else if (arvalid && arready) begin
    rd_deny    <= arprot[1] & addr_is_secure(araddr);   // NS 存取 Secure 區
    beats_left <= arlen;
  end else if (rvalid && rready && beats_left != 0)
    beats_left <= beats_left - 1;

assign rresp = rd_deny ? 2'b10 : 2'b00;          // SLVERR
assign rdata = rd_deny ? '0    : rdata_int;       // 不帶出任何資料
assign rlast = rvalid & (beats_left == 0);        // 一定要回滿 ARLEN+1 拍，不能卡住

// 被拒絕的讀取：不得 pop FIFO、不得 clear-on-read
assign fifo_pop = rvalid & rready & ~rd_deny & (rd_addr_q == ADDR_DOUT);`, 'sv']
  ]);

  T('c5', 'apb', 'Secure APB 介面：PPROT、RAZ/WI 與 W1C 陷阱', 'SoC Bus', String.raw`
= 控制暫存器多半在 APB 上。APB4 加入 **PPROT[1]（0 = Secure、1 = Non-secure）**，你的 register file 可以做到「每個暫存器、甚至每個 bit field 有不同的安全屬性」。

## 兩種拒絕方式
| 方式 | 行為 | 適用 |
| Error（PSLVERR = 1） | 讀寫都觸發匯流排錯誤，CPU 收到 abort | 高安全、希望非法存取立刻被發現 |
| RAZ / WI | 讀回 0、寫入被忽略、沒有錯誤 | 相容性：驅動程式掃描所有暫存器時不會當掉 |

選擇要寫進 spec，並與軟體團隊一致。很多設計是：Secure-only 暫存器對 NS 採 RAZ/WI，但會記錄一個 Secure 可讀的「違規計數 / 位址」供稽核。

## 欄位級屬性與自動產生
- 在 register spec（SystemRDL、IP-XACT）中為每個欄位標記屬性，例如 RW_S、RO_NS、WO_S，再用工具產生 RTL 與 UVM RAL。
- 手寫解碼最容易在某個新加的暫存器忘記檢查。

## W1C、W1S、Clear-on-Read 的陷阱
- 中斷狀態常用 W1C：寫 1 清除。**如果 Secure 的中斷旗標和 Non-secure 的放在同一個暫存器**，NS 寫 0xFFFF_FFFF 就能把 Secure 的旗標也清掉——Secure 端錯過事件（DoS）。
- 解法：分開暫存器；或寫入時用遮罩，NS 寫入只影響 NS 欄位。
- Clear-on-read 的計數器、FIFO 資料暫存器：NS 讀取被拒絕時不得清除 / pop。

## 4 KB 分頁對齊
把 Secure 與 Non-secure 暫存器分在不同 4 KB 頁，上游 bridge 或 MMU 可以整頁授權，IP 內部也只需要看一個位址 bit。
`, [
    ['欄位級寫入遮罩：NS 只能動 NS 欄位', String.raw`// IRQ_STAT：bit[15:0] 屬於 Secure，bit[31:16] 屬於 Non-secure（W1C）
localparam logic [31:0] NS_MASK = 32'hFFFF_0000;

wire        apb_wr  = psel & penable & pwrite;
wire        is_ns   = pprot[1];
wire [31:0] wmask   = is_ns ? NS_MASK : 32'hFFFF_FFFF;

always_ff @(posedge pclk or negedge presetn)
  if (!presetn) irq_stat <= '0;
  else          irq_stat <= (irq_stat | irq_set) & ~((apb_wr && paddr == ADDR_IRQ_STAT) ? (pwdata & wmask) : 32'h0);

// 讀取：NS 只看得到自己的欄位（RAZ）
assign prdata_irq = irq_stat & (is_ns ? NS_MASK : 32'hFFFF_FFFF);
assign pslverr    = apb_wr & is_ns & paddr_is_secure_only;   // 或依 spec 改為 0（WI）`, 'sv']
  ]);

  T('c5', 'lock', '暫存器鎖定：Write-Once、Lock Bit 與 SW_RESET 陷阱', 'IP Core', String.raw`
= 開機早期由可信韌體設定安全政策（DMA 白名單、Key ladder 權限、TRNG 門檻），然後**鎖起來直到下次上電**。之後就算 OS 被攻破，也改不了這些設定。

## 三種鎖
| 類型 | 行為 |
| 自鎖（write-once） | 同一次寫入可以寫值並設 LOCK = 1；之後該暫存器（含 LOCK）都不可寫 |
| 群組鎖 | 一個 SEC_CFG_LOCK 控制整組設定，避免設定到一半被改 |
| 硬連線鎖 | 與 Lifecycle 連動，PROD 狀態下直接視為鎖定 |

## 最經典的陷阱：軟體重置解開鎖
- 驅動程式需要 SW_RESET 來救回卡住的引擎。
- 如果 SW_RESET 把**安全設定暫存器與 LOCK bit 一起重置成預設值（未鎖定）**，攻擊者只要觸發一次軟體重置，Bootloader 設定好的安全邊界就消失了。
- 正確的重置分域：
| 重置來源 | 清除什麼 |
| POR / Cold reset | 全部，包括 LOCK 與安全設定 |
| SW_RESET（IP 內部） | 只清資料路徑、FIFO、FSM、**以及金鑰與運算狀態（零化）**；**不清 LOCK 與已鎖定的設定** |
| Warm reset（系統） | 依 SoC 政策，通常不解鎖安全設定 |

## 鎖定後的寫入行為
- 寫入被忽略並回錯誤（或 WI），並且記錄違規事件供 Secure 讀取。
- LOCK 本身只能 0 → 1。

## 驗證
- SVA：lock == 1 之後直到 POR，設定暫存器 $stable。
- 負向測試：鎖定後依序嘗試 NS 寫、Secure 寫、SW_RESET、warm reset，確認設定不變。
`, [
    ['LOCK 只由 POR 清除；SW_RESET 不碰安全設定', String.raw`// 兩個重置網域：por_n（冷重置）與 sw_rst（IP 軟體重置）
always_ff @(posedge clk or negedge por_n)
  if (!por_n) begin
    sec_cfg      <= SEC_CFG_DEFAULT;     // 預設值本身也要是最嚴格的
    sec_cfg_lock <= 1'b0;
  end else if (cfg_wr && !sec_cfg_lock && is_secure) begin
    sec_cfg      <= wdata[30:0];
    sec_cfg_lock <= wdata[31];           // 可在同一次寫入就鎖定
  end
// 注意：這個 always 區塊裡完全沒有 sw_rst

// SVA：鎖定後到 POR 前，設定永不改變
assert property (@(posedge clk) disable iff (!por_n) sec_cfg_lock |=> $stable(sec_cfg) && sec_cfg_lock);`, 'sv']
  ]);

  T('c5', 'dma', 'Crypto DMA：安全屬性、Descriptor 竄改與殘留資料', 'SoC Bus', String.raw`
= Crypto DMA 是你的 IP 唯一會「主動發出」匯流排交易的部分。它發出的 AxPROT 是什麼、讀到的 descriptor 能不能信任、內部緩衝區有沒有殘留——**都由你的 RTL 決定，SoC 防火牆只能擋它最後發出的交易**。

## 安全屬性的決定規則
| 情境 | 讀（ARPROT[1]） | 寫（AWPROT[1]） | 誰可以設定 |
| Non-secure channel | 1（強制） | 1（強制） | NS 軟體 |
| Secure channel | 0 | 0 | Secure 軟體 |
| 跨域（DRM：NS 讀密文 → Secure 寫明文） | 1 | 0 | **只有 Secure 能開啟** |
| 反向（Secure 讀 → NS 寫） | 0 | 1 | 原則上禁止（等於把秘密搬出去），除非是加密輸出 |

**屬性由 channel 的擁有者決定，不由 descriptor 欄位決定。** NS 軟體在 descriptor 裡填什麼都不能讓 DMA 發出 NS = 0 的交易。

## Descriptor：Fetch-and-Validate
- Scatter-gather 的 descriptor 放在 DRAM，軟體（或攻擊者的另一顆核心）可以隨時改。
- DMA 要**一次把整個 descriptor 讀進內部暫存器**，檢查（長度、對齊、位址範圍、是否與 descriptor 自己重疊、addr + len 是否溢位），之後只使用內部副本，不再回去讀。
- 鏈結指標也要檢查，避免形成迴圈（設定最大 descriptor 數或偵測重複）。

## 殘留資料（Residue）
- AES 以 16 byte 為單位、SHA 以 64 byte 為單位。DMA 搬的資料不是 block 的倍數時，尾巴暫存在 residue buffer。
- **切換 channel 或任務時沒清掉 residue**，下一個任務（可能是 NS）的輸出就混入上一個 Secure 任務的幾個 byte。
- 同樣的問題出現在：輸出 FIFO、AES state、對齊用的 shift register。任務結束與 channel 切換時全部清除。

## 和 SMMU / IOMMU 的關係
- 有 SMMU 時，DMA 發出的是 IOVA，SMMU 依 StreamID 轉換並檢查權限；你的 DMA 要正確帶上 StreamID / SubstreamID（PASID），Secure 與 NS channel 用不同的 StreamID。
- 支援 I/O coherency（ACE-Lite）時，資料可直接從 CPU cache 取得；不支援時，軟體必須做 cache clean / invalidate（見「Linux TEE Driver」）。
`, [
    ['AxPROT 由 channel 擁有者強制決定', String.raw`// ch_owner_sec 由 Secure 寫入的 channel 設定決定（且可被 lock）
// descriptor 中的 prot 欄位只能「更嚴格」，不能放寬
always_comb begin
  if (!ch_owner_sec[ch]) begin
    m_arprot = {1'b0, 1'b1, desc_priv};      // NS channel：讀寫都強制 NS=1
    m_awprot = {1'b0, 1'b1, desc_priv};
  end else if (ch_xdomain_en[ch]) begin       // 只有 Secure 能開啟的跨域模式
    m_arprot = {1'b0, 1'b1, desc_priv};      // 讀 NS 密文
    m_awprot = {1'b0, 1'b0, desc_priv};      // 寫 Secure 明文
  end else begin
    m_arprot = {1'b0, 1'b0, desc_priv};
    m_awprot = {1'b0, 1'b0, desc_priv};
  end
end

// 任務結束或 channel 切換：清除所有殘留
assign residue_clr = task_done | ch_switch | zeroize;`, 'sv']
  ]);

  T('c5', 'tzasc', 'TEE 開機記憶體隔離：TZASC 與 TZPC', 'SoC Bus', String.raw`
= TZASC 在 DRAM 控制器前面依區域表過濾交易；TZPC 決定每個周邊 IP 屬於 Secure 還是 Non-secure。兩者的設定由開機韌體（BL2）完成，**設定順序和重置預設值，決定了開機過程有沒有空窗**。

## TZASC：DRAM 的防火牆
| 設定項 | 說明 |
| Region base / size | 區域範圍（通常要求對齊） |
| 權限 | S_RD、S_WR、NS_RD、NS_WR 四個 bit 的組合 |
| 子區域停用 | 把大區域切小 |
| 預設區域（region 0） | 沒有命中任何區域時的權限 |

常見配置：OP-TEE 程式與資料 → 只允許 Secure；安全視訊緩衝區 → Secure 寫、Secure 讀（VPU 以 Secure 身分讀）；NS 寫密文、只有 Secure 讀的輸入區 → NS_WR + S_RD。

## TZPC：周邊的歸屬
- 輸出一組 decode-protection 訊號（TZPCDECPROT），控制 APB / AXI 周邊是 Secure 還是 Non-secure。
- 例如指紋感測器的 SPI 控制器、Secure timer、你的 crypto_eng 的設定介面 → 設為 Secure。

## 開機時的隔離順序（BL2）
1. 上電時 TZASC / TZPC 的**重置值必須是「預設拒絕」**：DRAM 只允許 Secure、周邊預設 Secure。
2. BL2 初始化 DRAM，設定 TZASC：先劃出 Secure 區（BL31、BL32 的目的地）。
3. 載入並驗證 BL31、BL32 到 Secure 區。
4. 設定 TZPC 與其他 master 的防火牆。
5. **鎖定 TZASC / TZPC 設定**（lock bit），之後只能 POR 解除。
6. 才開放 Non-secure 區域給 BL33 與 Linux，並允許 NS master（USB、PCIe、GPU）開始運作。

! 若重置預設值是「全部開放」，期待軟體上電後再關起來，那麼重置後到設定完成之間的微秒窗口，外部可以發起 DMA 的介面（PCIe、Thunderbolt、某些除錯埠）就能存取任何記憶體。**所有防火牆的重置值都要是 Default Deny。**

## 與 crypto_eng 的整合確認
- 你的 IP 是直接解析 AxPROT（TrustZone-aware），還是掛在 TZPC 控制的 bridge 後面（整個 IP 只有一種屬性）？
- 若是後者，無法同時服務兩個世界的 channel；需要和系統架構師討論拆成兩個介面。
`);

  T('c5', 'dft', 'DFT / Scan / JTAG：測試後門的安全管控', 'SoC Bus', String.raw`
= Scan chain 的目的是讓測試機可以**讀寫晶片裡每一個正反器**——這正是攻擊者最想要的能力。量產晶片必須在不犧牲測試覆蓋率的前提下，讓 scan 與 JTAG 無法被用來讀出秘密。

## Scan 攻擊怎麼做
1. 正常模式下載入已知明文，讓 AES 跑 1 個 cycle（AddRoundKey + 第一輪）。
2. 切到 scan mode，把所有正反器移位輸出。
3. state register 的值 = f(明文 ⊕ 金鑰)，已知明文 → 直接算出金鑰。

## 防護層次
| 層次 | 做法 |
| Lifecycle 門控 | PROD 狀態下 scan_enable 被硬體切斷（需認證解鎖） |
| 進入 scan 即清除 | 偵測 scan mode 進入（test_mode 上升）→ 先零化所有秘密正反器，再允許 scan |
| 秘密正反器不進一般 chain | key slot、state 等放在獨立的 secure scan chain，由額外的認證或 Lifecycle 控制；或排除在 scan 之外（以 BIST / 功能測試覆蓋） |
| Scan 輸出遮蔽 | test_mode 時秘密暫存器的 scan-out 被強制為 0 |
| 防止模式切換攻擊 | scan mode 與 functional mode 的切換本身要能被偵測（例如 scan_en 在非測試狀態出現 → 警報） |

## JTAG / CoreSight 除錯權限
| 訊號 | 意義 |
| DBGEN | Non-secure 侵入式除錯（停 CPU、讀寫暫存器） |
| NIDEN | Non-secure 非侵入式（trace） |
| SPIDEN | Secure 侵入式除錯 |
| SPNIDEN | Secure 非侵入式 |

量產時全部為 0。需要除錯時用 **challenge-response 認證解鎖**：晶片產生隨機 challenge（TRNG）+ UID → 原廠 HSM 簽章 → 晶片驗章（ROM 或安全子系統用 crypto_eng 驗）→ 只在這次開機期間拉高對應訊號，斷電即失效。解鎖 Secure debug 時，一般也要先零化客戶金鑰。

## 和 DFT 工程師要對齊的事
- crypto_eng 的哪些正反器是「秘密」，需要特別處理（列成清單交給 DFT）。
- scan 插入後重新跑 formal：秘密到 scan_out 的路徑只能在允許的 Lifecycle 狀態存在。
- MBIST：PKA / PQC 的 SRAM 在 MBIST 時內容會被讀寫；進入 MBIST 前先清除，或 MBIST 結果只回報 pass / fail。
`, [
    ['進入 scan mode 時先零化，scan-out 遮蔽', String.raw`// test_mode 上升緣 → 先清除秘密正反器
always_ff @(posedge clk or negedge por_n)
  if (!por_n) test_mode_q <= 1'b0;
  else        test_mode_q <= test_mode;
wire enter_test = test_mode & ~test_mode_q;

assign zeroize_req = alarm | enter_test | (scan_en & ~lc_allow_scan);

// 秘密暫存器的 scan-out：非允許狀態下強制為 0
assign key_scan_out = (test_mode && lc_allow_secure_scan) ? key_chain_so : 1'b0;

// 量產狀態下出現 scan_en → 警報（可能是故障注入或腳位攻擊）
assign scan_alarm = scan_en & lc_prod_on & ~dbg_auth_ok;`, 'sv']
  ]);
})();
// ================= 硬體安全：內容（TEE 軟體協作 + 應用場景 + 認證與驗證） =================
(() => {
  const H = window.HSL = window.HSL || {};
  const TT = H.TOPICS = H.TOPICS || [];
  const T = (sec, id, title, role, h, code = [], demo = '') => TT.push({ sec, id, title, role, h, code, demo });

  // ================= 6. TEE 與軟體 =================
  T('c6', 'ta', 'Trusted Application：隔離、簽章載入與金鑰綁定', 'TEE/FW', String.raw`
= TA 是跑在 Secure EL0 的應用程式，各自有獨立頁表。從 IP 的角度，重點是：**TA 被攻破時，硬體能不能把損害限制在那個 TA**。

## TA 的生命週期
1. TA 檔案（含簽章，可選加密）放在 Linux 檔案系統。
2. Client App 開 session 時，OP-TEE 透過 tee-supplicant 讀入檔案到 Secure DRAM。
3. OP-TEE 驗章（用 crypto_eng 的 hash + RSA / ECDSA）、檢查版本，建立頁表（W^X：可寫不可執行、可執行不可寫）。
4. TA 透過系統呼叫使用 OP-TEE 的 crypto 服務，OP-TEE 再驅動你的硬體。

## 對硬體的需求
| 需求 | 為什麼 |
| 金鑰衍生綁定 TA UUID | 每個 TA 的儲存金鑰不同；第三方 TA 被攻破也算不出 Keymaster TA 的金鑰 |
| Key slot 擁有者標記 | slot 由哪個 TA 建立，只有它（透過 OP-TEE）能用；OP-TEE 在 slot 屬性中記錄 owner |
| 多 session 併發 | 多個 TA 輪流使用引擎，需要 context save / restore 或多個 context bank |
| 驗章加速 | TA 載入在使用者等待路徑上，驗章延遲直接影響體驗 |

## 綁定 TA 身分的兩種方式
- **軟體綁定**：OP-TEE 把 TA UUID 放進 KDF context。安全性依賴 OP-TEE 核心沒被攻破。
- **硬體輔助綁定**：OP-TEE 在切換 TA 時寫入一個只有 Secure EL1 能寫的「目前 TA ID」暫存器，Key ladder 自動混入。TA 自己（EL0S）無法修改這個值。

! TA 的單例 / 多 session 設定與全域變數保護不當，多個 Linux 執行緒同時呼叫時會發生狀態錯亂。這是軟體問題，但會表現成「硬體引擎偶發錯誤」，debug 時要先排除。
`);

  T('c6', 'gp', 'GlobalPlatform TEE API：IP 要原生支援哪些模式', 'TEE/FW', String.raw`
= GlobalPlatform 定義了兩組標準 API：REE 端的 **Client API**（呼叫 TA）與 TA 端的 **Internal Core API**（使用密碼、儲存、時間等服務）。Internal Core API 列出的演算法與模式，就是你的 crypto_eng 最好能原生支援的清單。

## Client API 的五個步驟
1. TEEC_InitializeContext：連到 TEE 驅動（/dev/tee0）
2. TEEC_OpenSession：指定 TA 的 UUID
3. TEEC_InvokeCommand：命令 ID + 最多 4 個參數（VALUE 或 MEMREF）
4. TEEC_CloseSession
5. TEEC_FinalizeContext

## Internal Core API 的密碼操作流程
TEE_AllocateOperation（選演算法與模式）→ TEE_SetOperationKey → TEE_CipherInit / TEE_CipherUpdate / TEE_CipherDoFinal（或 TEE_AEInit…、TEE_AsymmetricSignDigest）。
**Update 可以呼叫很多次**，正好對應硬體的分段處理與 context 保存。

## 常用演算法對照：硬體做還是軟體補
| 類別 | GP 常用 | 硬體建議 |
| 對稱 | AES-ECB / CBC / CTR / CTS / XTS / GCM / CCM | 全部硬體；CTS、XTS 的尾端處理最容易被軟體補錯 |
| MAC | HMAC-SHA1/224/256/384/512、AES-CMAC | 硬體，且 HMAC key 可來自 key slot |
| 雜湊 | SHA-1、SHA-2 全系列（SM3 依市場） | 硬體，支援分段 |
| RSA | PKCS#1 v1.5、OAEP、PSS | 模冪硬體；padding 由韌體，但 OAEP 解碼要常數時間 |
| ECC | ECDSA / ECDH P-256、P-384、P-521，Ed25519 / X25519 | 點乘硬體；曲線驗證可韌體 |

## 參數安全
- 每個入口第一時間用 TEE_PARAM_TYPES 檢查 4 個參數型別。
- MEMREF 的長度欄位在共享記憶體中，**執行期間可能被 REE 改掉**：入口就複製到區域變數，之後只用副本（與 DMA 的 fetch-and-validate 同理）。
`);

  T('c6', 'ss', 'Secure Storage：金鑰階層、區塊加密與 Hash Tree', 'TEE/FW', String.raw`
= Secure Storage 讓 TA 把資料加密後存在一般 Flash。它要達到三件事：**別人讀不懂（機密）、改了會被發現（完整）、不能換回舊版（新鮮）**。前兩件靠 crypto_eng，第三件要靠 RPMB。

## 金鑰階層
| 金鑰 | 由誰衍生 | 綁定 |
| HUK | OTP（硬體） | 這顆晶片 |
| SSK（Secure Storage Key） | KDF(HUK, "storage") | 晶片 |
| TSK（TA Storage Key） | KDF(SSK, TA_UUID) | 晶片 + TA |
| FEK（File Encryption Key） | 每個檔案隨機產生，用 TSK 包裝後存在檔頭 | 檔案 |

換晶片解不開（綁 HUK）、換 TA 解不開（綁 UUID）、每個檔案獨立金鑰。**理想上 HUK → SSK → TSK 都在 Key ladder 裡完成，TSK 不出現在軟體記憶體中**，只把「用 TSK 解包 FEK、FEK 留在 slot」交給硬體。

## 區塊加密與 Hash Tree
- 檔案切成固定大小區塊（例如 4 KB），每塊用 AES-GCM（獨立 IV）加密並得到 tag。
- 所有區塊的 hash / tag 組成 Merkle tree，根值存在檔頭並受保護。
- 好處：改一個區塊只需更新一條路徑；攻擊者把 A 版本的第 3 塊換成 B 版本的第 3 塊也會被發現。

## 硬體效能需求
- 一次寫入要做：解包 FEK、多塊 AES-GCM、hash tree 更新、RPMB 的 HMAC。**小區塊、多次呼叫**，所以每次命令的啟動延遲（setup overhead）比峰值吞吐更重要。
- Key ladder 支援「解包後直接留在 slot」可以省下大量軟體與匯流排往返。

! 沒有 RPMB 時，加密檔案存在 REE 檔案系統：攻擊者讀不懂也改不了，但可以**整份換回舊版**（例如花錢前的錢包餘額）。完整性 ≠ 新鮮度。
`);

  T('c6', 'rpmb', 'RPMB：用共享金鑰與寫入計數器防重放', 'TEE/FW', String.raw`
= RPMB 是 eMMC / UFS 內的一塊特殊分區。它的厲害之處是：**傳輸路徑完全不可信（Linux 驅動在搬封包），仍然能保證寫入真實且不可重放**——靠的是 TEE 與儲存晶片共享的一把金鑰和一個只會增加的計數器。

## 協定要素
| 要素 | 說明 |
| Authentication Key（256 bit） | 產線寫入儲存晶片一次（之後不可讀、不可改）；TEE 側由 HUK 衍生 |
| Write Counter | 儲存晶片內部，每次成功寫入 +1，不可減少 |
| HMAC-SHA256 | 每個寫入封包：MAC(資料 ‖ 位址 ‖ counter)；回應也帶 MAC |
| Nonce | 讀取時 TEE 給隨機數，儲存晶片在回應中一起 MAC，防止舊回應被重放 |

## 寫入流程
1. TEE 讀取目前 counter（帶 nonce，驗證回應 MAC）。
2. TEE 組封包：資料 + 位址 + counter，用金鑰算 HMAC。
3. Linux 驅動把封包送到儲存晶片（只是郵差）。
4. 儲存晶片驗證 MAC 與 counter 相符才寫入，counter + 1，回傳帶 MAC 的結果。
5. TEE 驗證結果 MAC。

## 對 crypto_eng 的需求
- **HMAC-SHA256 用 key slot 中的 RPMB 金鑰**：金鑰由 Key ladder 從 HUK 衍生，不出現在軟體記憶體。
- **TRNG 產生 nonce**。
- 每次寫入 2~3 次 HMAC，封包小（512 byte 資料框），一樣是**啟動延遲**比吞吐重要。

! RPMB 金鑰若是全廠共用或固定測試值，一旦外洩，任何裝置的 RPMB 都能被偽造寫入，防降版與 Secure Storage 的新鮮度全部失效。金鑰必須每顆裝置不同（由 HUK 衍生），且佈建流程要受控。
`, [
    ['RPMB 封包 MAC 的計算範圍（示意）', String.raw`RPMB 資料框（512 byte）：
  [Stuff 196B][Key/MAC 32B][Data 256B][Nonce 16B][Write Counter 4B]
  [Address 2B][Block Count 2B][Result 2B][Req/Resp Type 2B]

MAC = HMAC-SHA256( K_rpmb, Data ‖ Nonce ‖ WriteCounter ‖ Address ‖ BlockCount ‖ Result ‖ ReqResp )
      （涵蓋 Data 之後的 284 byte；多個 frame 時串接計算）

K_rpmb = KDF( HUK, "rpmb" ‖ device_id )   ← 在 Key ladder 中衍生，存於 MAC_ONLY 的 key slot`, 'txt']
  ]);

  T('c6', 'drv', 'Linux TEE Driver：ioctl、mmap 共享記憶體與 Cache 一致性', 'TEE/FW', String.raw`
= Linux 端的 TEE 驅動把 User Space 的請求轉成 SMC，並管理共享記憶體。你的 IP 不直接碰它，但**DMA 與快取一致性的規格**會直接決定驅動與 OP-TEE 要怎麼寫。

## 驅動的介面
| 介面 | 用途 |
| /dev/tee0 | 一般 Client App：TEE_IOC_OPEN_SESSION、TEE_IOC_INVOKE 等 ioctl |
| /dev/teepriv0 | 只給 tee-supplicant：接收 TEE 的反向 RPC（讀檔、RPMB 存取） |
| TEE_IOC_SHM_ALLOC + mmap | 由驅動配置共享記憶體，User Space mmap 進來直接讀寫 |
| TEE_IOC_SHM_REGISTER | 把 User Space 既有的緩衝區註冊成共享記憶體（pin 住頁面） |

## 共享記憶體的兩種來源
1. **驅動配置 + mmap**：實體連續或由驅動管理，簡單。
2. **註冊使用者頁面**：pin_user_pages 鎖住頁面（不被換出、不被搬移），把實體頁框清單（scatter-gather）透過 SMC 交給 OP-TEE。零拷貝，但頁面不連續——你的 DMA 若只支援連續位址，就必須拷貝一次。**支援 scatter-gather 的 DMA 能省下這次拷貝。**

## Cache 一致性
| 你的 DMA | 軟體要做的事 |
| 支援 I/O coherency（ACE-Lite / CHI，snoop CPU cache） | 不需要手動維護 |
| 不支援 | DMA 讀之前：clean D-cache（把 CPU 寫的資料推到 DRAM）；DMA 寫之後：invalidate D-cache（避免 CPU 讀到舊資料） |

不支援 coherency 卻沒寫清楚規格，會出現「偶發資料錯誤」，而且只在特定負載下發生，非常難 debug。**IP 的整合指南要明確寫出 coherency 能力與軟體責任。**

## 程序崩潰時
User Space 在 InvokeCommand 還沒返回時被 kill，驅動要等 TEE 那邊結束 session 才釋放頁面；否則 TEE 仍在寫的實體頁可能已被分配給別的程序。對硬體的意義：**引擎要能被安全地中止（abort），中止後保證不再發出任何 DMA 寫入**。
`, [
    ['驅動配置共享記憶體並 mmap（User Space 視角）', String.raw`#include <linux/tee.h>
#include <sys/ioctl.h>
#include <sys/mman.h>

int fd = open("/dev/tee0", O_RDWR);

struct tee_ioctl_shm_alloc_data shm = { .size = 4096 };
int shm_fd = ioctl(fd, TEE_IOC_SHM_ALLOC, &shm);          /* 回傳一個 dma-buf 風格的 fd */
void *buf = mmap(NULL, shm.size, PROT_READ | PROT_WRITE, MAP_SHARED, shm_fd, 0);

memcpy(buf, plaintext, len);                              /* 放資料進共享記憶體 */
/* 接著以 TEE_IOC_INVOKE 呼叫 TA，參數型別為 MEMREF，指向 shm.id */
/* 一般應用通常使用 libteec（TEEC_AllocateSharedMemory）包裝這些細節 */`, 'c']
  ]);

  // ================= 7. 應用場景 =================
  T('c7', 'se', 'Secure Element vs TEE：安全等級差在哪裡', 'SCA/FI', String.raw`
= SE（Secure Element）是**為了抵抗實體攻擊而設計的獨立晶片**；TEE 是主 SoC 上的一個安全執行環境，**算力強但實體防護較弱**。兩者是互補，不是取代。

## 比較
| 項目 | SE / eSIM / UICC | TEE（TrustZone） | iSE（整合式安全子系統） |
| 實體 | 獨立晶片 | 主 CPU 分時 | SoC 內獨立的安全 MCU + 專用記憶體 |
| 認證 | CC EAL5+ / EAL6+ | 通常 GP TEE PP、PSA L2 | 可達 EAL5+ / PSA L3 |
| 實體防護 | 主動屏蔽網、感測器、全面遮罩 | 有限 | 接近 SE |
| 算力 / 頻寬 | MHz 等級、介面數 Mbps、RAM 數十 KB | GHz 多核、DRAM、高速 crypto_eng | 中等 |
| 適合 | 支付憑證、SIM 金鑰、車鑰匙根金鑰 | 生物辨識、DRM、大量資料加解密 | 兼顧兩者，取代外部 SE |

## SE 的硬體防護有哪些
- **主動屏蔽網（active shield）**：最上層金屬鋪滿蛇形走線，持續送隨機訊號並檢查，探針或 FIB 切斷就觸發零化。
- 電壓、頻率、溫度、光感測器；全面的遮罩與隱藏；匯流排與記憶體加密。
- 這些也是 iSE 與高階 crypto_eng 往 PSA L3 / EAL5 前進時要補的能力。

## 協同架構（行動支付）
1. 使用者在 TEE 完成指紋 / 人臉驗證（需要算力與感測器介面）。
2. TEE 透過**加密通道（GP SCP03）**授權 SE。
3. SE 用內部憑證完成 EMV 交易簽章。

! TEE 與外部 SE 之間的 SPI / I2C 若明文傳送「驗證通過」，在 PCB 上攔截重放就能盜刷。通道必須有加密、MAC 與防重放（SCP03 有計數器與 session key）。
`);

  T('c7', 'bio', '生物辨識：感測器路徑隔離與 AuthToken', 'SoC Bus', String.raw`
= 生物辨識的安全性不在「比對演算法」，而在**原始影像從感測器到比對程式的整條路徑都不經過 Linux**，以及**比對結果直接控制金鑰使用權**。

## 安全路徑
| 環節 | 硬體做法 |
| 感測器介面（SPI / MIPI） | TZPC 設為 Secure；中斷線路由到 Secure |
| 資料緩衝 | DMA 目的地在 TZASC 保護的 Secure DRAM；DMA 發出 AWPROT[1] = 0 |
| 比對 | Biometric TA 在 TEE 執行 |
| 模板儲存 | 用裝置金鑰加密後存在 Secure Storage |
| 結果 | 產生 HMAC 簽章的 AuthToken，不是回傳 true / false |

## AuthToken 的硬體意義
- 比對成功後，Biometric TA 用與 KeyMint TA 共享的 HMAC 金鑰簽一個 token（含時間、challenge、使用者 ID）。
- KeyMint 要使用「綁定生物辨識」的金鑰前，先驗證 token。
- **這把共享 HMAC 金鑰最好由 Key ladder 衍生並存在 MAC_ONLY 的 slot**，兩個 TA 都只能透過硬體算 / 驗 MAC，誰也讀不出金鑰。

## 對 crypto_eng 的需求
- HMAC 引擎 + key slot 的用途限制（MAC_ONLY）。
- 模板加密的 AES-GCM。
- 感測器 DMA 若由你的 IP 提供，必須能以 Secure 身分寫入。

! 若最終只是把 true / false 回傳給 Android framework，Frida、Xposed 之類的 hook 改一下回傳值就繞過了。驗證結果必須在 TEE 內部和「金鑰能不能用」直接綁在一起。
`);

  T('c7', 'drm', 'DRM / Widevine L1：Secure Video Path 對 Crypto IP 的需求', 'SoC Bus', String.raw`
= Widevine L1 要求**內容金鑰處理、解密、解碼全程在硬體保護之下**，解密後的影片資料從不出現在 Non-secure 可讀的記憶體。這是對 crypto_eng 的 DMA 與 Key ladder 最嚴苛的應用之一。

## 安全等級
| 等級 | 要求 | 內容提供者通常允許 |
| L1 | 金鑰與解密在 TEE / 硬體，Secure Video Path | 高畫質（HD / 4K HDR，依服務政策） |
| L3 | 純軟體 | 通常限制在標清 |

## 資料流
1. 加密的影片封包（CENC）在 Non-secure DRAM（Linux 從網路收到）。
2. **crypto_eng 以 NS 身分讀密文、以 Secure 身分寫明文**到 TZASC 保護的 Secure buffer（跨域 DMA，只有 Secure 能開啟）。
3. VPU 以 Secure 身分讀取、解碼，輸出到 Secure framebuffer。
4. DPU 顯示；外接螢幕時啟用 HDCP 2.2 / 2.3 鏈路加密。

## 子樣本加密（Sub-sample Encryption）
- CENC 中 NAL 單元的 header 是明文（解碼器需要解析），只有 payload 加密。
- 每個樣本附一個 (clear bytes, encrypted bytes) 清單。
- crypto_eng 要支援依清單**跳過明文區段、只解密加密區段，並保持 CTR 計數器 / CBC 鏈的連續**（cbcs 模式還有 pattern：例如每 10 個 block 加密 1 個）。用軟體切成很多小命令，效能會差很多。

## 金鑰路徑
- 內容金鑰由授權伺服器加密傳來，在 TEE 內用 Key ladder 解包，**直接留在只能解密、目的地綁定 SVP 的 slot**。
- 軟體連用它加密任意資料都做不到，更讀不出來。

! 若允許 Non-secure 的 GPU 讀解碼後的 YUV 做後處理、或截圖服務讀該圖層，就違反 L1 要求，該型號的 L1 認證可能被撤銷。
`);

  T('c7', 'tui', 'Secure Display 與 Secure Camera：畫面與影像的安全路徑', 'SoC Bus', String.raw`
= 支付時輸入 PIN、人臉解鎖時的原始影像——**輸入和輸出畫面本身就是秘密**。Trusted UI 與 Secure Camera 的做法，是讓顯示控制器、觸控、相機在那段時間由 TEE 接管。

## Trusted UI
| 元件 | TUI 模式下 |
| 觸控控制器（I2C / SPI） | TZPC 切成 Secure，中斷給 TEE |
| DPU 圖層 | 最上層 overlay 指向 Secure framebuffer，REE 無法覆蓋或讀取 |
| 指示燈 / 安全指示 | 只有 TEE 能控制的提示（防止 REE 偽造 TUI 畫面騙使用者） |

**離開 TUI 前必須清除 Secure framebuffer**，否則下一個拿到這塊記憶體的 App 可能看到 PIN 鍵盤的殘影。清除大塊記憶體可以由 DMA 或 crypto_eng 的 fill 功能加速。

## Framebuffer 加密
- 部分 SoC 在 GPU / DPU 寫出 framebuffer 時即時加密，即使 DRAM 匯流排被實體探測也看不到畫面。
- 這需要低延遲、高吞吐的線上加密（通常是 AES-XTS 或 CTR 的變形），金鑰不經軟體。

## Secure Camera（ISP Secure Path）
- 人臉辨識的紅外線 / 結構光影像經 MIPI CSI-2 進 ISP，ISP 切換安全模式，輸出直接寫 Secure DRAM，Face TA 處理。
- 不經過 Linux 的 V4L2，Root 後的 Linux 也拿不到影像。

## 對 crypto_eng 的需求
- 若參與 framebuffer 或影像加解密：**持續高吞吐、延遲可預期**（掉幀就是使用者看得到的問題），通常需要獨立的串流介面而不是一般命令佇列。
- 安全模式切換時的清除（zeroize / fill）能力。
`);

  T('c7', 'att', '遠端證明：Boot Measurement、TEE 證明與 Keybox', 'TEE/FW', String.raw`
= 遠端證明讓伺服器能確認：**這是真的硬體、bootloader 是鎖定的、跑的是未被竄改的系統**。它把前面的 Secure Boot、Measured Boot、Key ladder、TRNG 全部串起來。

## 兩種證明的來源
| 類型 | 證明什麼 | 機制 |
| Boot measurement（TPM PCR / DICE） | 開機各階段的程式碼 | Hash extend；DICE 由硬體衍生出的身分金鑰簽章 |
| TEE-based（Android KeyMint / Keymaster） | 金鑰在 TEE 中產生、裝置狀態 | 證明私鑰簽發 X.509 憑證，擴充欄位含裝置狀態 |

## KeyMint 證明流程
1. 伺服器產生隨機 challenge。
2. App 請 KeyMint 產生金鑰對並附上 challenge。
3. KeyMint 用**裝置證明私鑰**簽發一張憑證：公鑰 + 擴充欄位（verified boot 狀態 Green / Yellow / Orange、bootloader 鎖定、OS patch level、challenge）。
4. 伺服器驗證憑證鏈到原廠根憑證，並檢查欄位。

## 硬體在其中的角色
| 環節 | crypto_eng 提供 |
| 新金鑰對 | TRNG + ECC / RSA 產生；FIPS 要求做 pairwise consistency test |
| 簽發憑證 | ECDSA P-256 / P-384 或 RSA 簽章；**k 必須來自健康的 TRNG** |
| 證明私鑰保護 | 以 HUK 衍生的金鑰包裝，只在硬體中解開使用 |
| 裝置狀態可信 | verified boot 狀態來自 ROM / BL 的硬體記錄，TEE 只讀 |

## Keybox 外流問題
- 早期做法是在產線把一組證明私鑰與憑證鏈（keybox）寫進裝置。keybox 一旦外流，可以刷進已 root 的裝置偽造通過證明。
- 改進方向：證明金鑰綁定 HUK（從 HUK 衍生或由 HUK 包裝，搬到別的晶片就無法使用），搭配**遠端金鑰佈建（RKP）**：裝置用硬體身分向伺服器線上申請短效證明憑證，外流可以吊銷。
`);

  // ================= 8. 認證與驗證 =================
  T('c8', 'fips', 'FIPS 140-3：自檢、零化與錯誤狀態的硬體要求', 'Verification', String.raw`
= FIPS 140-3（基於 ISO/IEC 19790）是密碼模組最常被要求的認證。它對硬體的影響集中在：**上電自檢、條件自檢、零化、錯誤狀態下不得輸出**。這些都比事後用韌體補更適合直接做進 IP。

## 自檢
| 測試 | 時機 | 內容 |
| 上電自檢（pre-operational） | 上電後、提供服務之前 | 韌體完整性測試；各演算法的已知答案測試（KAT） |
| 條件自檢：演算法 KAT | 首次使用某演算法前（或上電時一次跑完） | 固定輸入，比對固定輸出 |
| 條件自檢：PCT | 每次產生非對稱金鑰對 | 用新金鑰簽 / 驗或加 / 解一次 |
| 條件自檢：熵源健康測試 | 持續 | SP 800-90B 的 RCT、APT |

## 硬體內建 KAT 狀態機的價值
- 自檢完成前，**外部介面不得使用任何密碼功能、不得輸出任何金鑰相關資料**。由硬體強制最容易向實驗室證明。
- 內建一組精簡測試向量（ROM 或 hard-coded 常數），上電後自動跑 AES / SHA / HMAC / DRBG，數百到數千 cycle 完成，拉高 kat_pass。
- KAT 失敗 → 錯誤狀態：停止所有服務，只能重新上電或依政策處理。

## 等級差異（與硬體有關的部分）
| 等級 | 重點 |
| Level 1 | 演算法正確、基本自檢 |
| Level 2 | 角色認證、防竄改證據（封條、塗層） |
| Level 3 | 身分認證、**防竄改偵測與回應（零化）**、CSP 的輸入輸出需加密或經可信通道、非侵入式攻擊的緩解需文件化 |
| Level 4 | 完整的環境失效保護（電壓 / 溫度超出範圍即零化）、更嚴格的實體防護 |

! 實驗室會要求證據：「自檢完成前外部介面無法使用密碼功能」。如果軟體可以繞過自檢直接下命令，就無法通過。
`, [
    ['自檢完成前封鎖所有服務', String.raw`typedef enum logic [2:0] { ST_POST, ST_READY, ST_ERROR } svc_e;

always_ff @(posedge clk or negedge por_n)
  if (!por_n)                     svc <= ST_POST;
  else unique case (svc)
    ST_POST:  if (kat_done)       svc <= kat_all_pass ? ST_READY : ST_ERROR;
    ST_READY: if (cond_fail)      svc <= ST_ERROR;     // PCT 或熵源健康測試失敗
    ST_ERROR:                     svc <= ST_ERROR;     // 只有 POR 能離開
    default:                      svc <= ST_ERROR;
  endcase

assign cmd_accept = cmd_valid & (svc == ST_READY);
assign data_out_en = (svc == ST_READY);               // POST / ERROR 狀態下輸出為 0
assign zeroize_req = (svc == ST_ERROR);`, 'sv']
  ]);

  T('c8', 'psa', 'PSA Certified 與 SESIP：IP 要交付的不只是 RTL', 'Verification', String.raw`
= PSA Certified 與 SESIP 鼓勵「**元件先認證、系統組合時重用**」。對 IP 團隊，這代表交付物除了功能正確的 RTL，還要有**清楚的安全邊界與整合假設**——否則客戶整合錯了，認證實驗室攻破的是你的 IP。

## PSA Certified 等級
| 等級 | 評估方式 | 重點 |
| Level 1 | 問卷 + 文件審查 | 符合 PSA 安全目標（唯一身分、安全開機、安全更新、防降版、隔離、安全儲存、密碼服務……） |
| Level 2 | 實驗室軟體攻擊測試 | PSA-RoT 的隔離與軟體可攻擊面 |
| Level 3 | 實驗室實體攻擊 | **側通道（DPA / EM）、故障注入**等實體攻擊 |

## SESIP
- 基於 Common Criteria 方法學的簡化版，適合 IoT 平台與元件。
- 用「安全功能需求」描述元件能提供什麼（例如安全儲存、密碼服務），以及**假設環境提供什麼**。

## IP 交付時的《安全整合指南》應該寫什麼
| 項目 | 例子 |
| 安全邊界 | 哪些訊號、暫存器、記憶體屬於安全資產 |
| 整合假設 | AXI 介面需經 TrustZone 過濾；OTP key bus 必須直連；Lifecycle 訊號來源 |
| 時脈與重置 | POR 與 SW_RESET 的分域；零化需要的 clock 條件 |
| 類比需求 | TRNG 電源濾波、感測器校正 |
| 實體設計 | 哪些模組需要 dont_touch、DMR 副本的 placement 分隔 |
| DFT | 哪些正反器需排除或放入 secure scan chain |
| 軟體責任 | Cache 維護、context 保存流程、錯誤處理 |
| 已知限制 | 例如：只有一階遮罩；未防護雷射故障注入 |

! 很多 IP 在 Level 3 測試中被攻破的原因不是 IP 本身，而是整合時把 TRNG 電源接到雜訊大的 domain、或把 key bus 經過可觀測的 debug mux。文件寫清楚，就能把責任與檢查點交代清楚。
`);

  T('c8', 'verif', 'Crypto IP 驗證：KAT、MCT 與負向安全測試', 'Verification', String.raw`
= Crypto IP 的驗證有兩條線：**功能正確**（每個演算法、模式、長度都對）與**安全行為正確**（攻擊者能做的每件事都被擋下、且沒有副作用）。後者常被忽略，卻是認證與實際攻擊的重點。

## 功能驗證
| 方法 | 抓什麼 |
| NIST CAVP / ACVP 向量 | 標準答案：各金鑰長度、空訊息、非 byte 對齊（bit-oriented）的 SHA |
| MCT（Monte Carlo Test） | 上一輪輸出當下一輪輸入 / 金鑰，連續數千次：抓 pipeline 殘留、控制位元未清 |
| 參考模型比對 | UVM scoreboard 連到 C / Python 參考模型（例如 OpenSSL），隨機大量比對 |
| 分段組合 | 同一則訊息用不同的 update 切法（1 byte、15 byte、一次全部）結果必須相同 |

## 最常漏測的邊界
- **長度 0**：SHA256("")、HMAC 空訊息、AES-GCM 只有 AAD 沒有資料、只有資料沒有 AAD。
- 非 block 倍數的尾端、剛好一個 block、block − 1、block + 1。
- 最大長度、計數器接近溢位。
- 背壓（back-pressure）：輸出端長時間不接收、輸入斷斷續續。

## 負向安全測試
1. 運算中（BUSY）修改金鑰、IV、長度暫存器。
2. AxPROT[1] = 1 的交易讀寫 Secure 暫存器、key slot。
3. 運算一半觸發 zeroize、SW_RESET、abort。
4. 非法公鑰點、非法參數、非法模式組合。
5. 鎖定後寫入；SW_RESET 後檢查鎖定仍在。
6. 用途不符的 key slot（KDF_ONLY 拿去加密）。

## Security Coverage Group
在 functional coverage 中獨立建立安全覆蓋群組，100% 覆蓋：所有 key slot 的載入 / 使用 / 零化、所有錯誤碼的觸發與清除、所有被拒絕的存取類型、lock 後的拒絕、零長度輸入。
`, [
    ['UVM 序列：運算中竄改金鑰暫存器（負向測試）', String.raw`class busy_tamper_seq extends uvm_sequence #(apb_item);
  task body();
    start_aes_gcm(.key_slot(3), .len(4096));          // 啟動一個長運算
    wait_cycles($urandom_range(10, 200));              // 在運算途中
    apb_write(ADDR_KEY_SLOT3_DATA0, 32'hDEAD_BEEF, .prot(SECURE));
    apb_write(ADDR_IV0,              32'h1234_5678, .prot(SECURE));
    apb_write(ADDR_LEN,              32'd16,        .prot(SECURE));
    wait_done();
    // 期望：三筆寫入都回 SLVERR，且輸出與未竄改的參考模型完全一致
    §uvm_info("TAMPER", "checked by scoreboard", UVM_LOW)
  endtask
endclass`, 'sv']
  ]);

  T('c8', 'formal', '形式驗證與資訊流追蹤：證明金鑰流不出去', 'Verification', String.raw`
= 模擬只能證明「我測到的情況沒問題」；形式驗證可以證明「**任何輸入序列下都不可能**」。對於「金鑰會不會流到匯流排」這種問題，窮舉模擬不可能，形式方法是唯一能給出證明的工具。

## 三條核心安全性質
| 性質 | 表述 | 方法 |
| 機密性 | HUK、key slot 的值不會影響 prdata / rdata / debug 匯流排 | 安全路徑驗證（SPV）、資訊流追蹤 |
| 完整性 | Non-secure 交易無法改變任何 Secure 暫存器 | SVA + formal |
| 零化完整性 | zeroize 後下一個 cycle，所有秘密暫存器為 0 | SVA + formal |

## 安全路徑驗證（SPV）
- 指定來源（source）：otp_huk、key_slot_q、state_q。
- 指定觀察點（destination）：prdata、rdata、debug bus、scan_out（依模式）。
- 工具檢查是否存在任何一條路徑，使來源的值改變會讓觀察點的值改變。找到就給出反例波形。
- 可以設定「合法的淨化點」：例如密文輸出是 key 的函數，但經過 AES 是允許的。

## 資訊流追蹤（IFT / GLIFT）
- 在每個訊號旁加一個「污點（taint）」位元，邏輯閘依規則傳播污點。
- GLIFT 在閘級精確到每個閘的真值表，能抓到隱蔽通道（例如秘密影響 done 的時間 → 時序通道）。

## 避免假的 Pass
- **過度約束（over-constraint）**：assume 寫太緊，把攻擊者會用的序列排除了，證明就沒有意義。定期檢查約束、做覆蓋分析（cover 攻擊序列能否到達）。
- 證明的界限：bounded proof 只證明 N 個 cycle 內；要確認 N 足夠覆蓋完整的運算。
- scan 插入、ECO 後的網表要重新驗證。
`, [
    ['用 SVA 表達完整性與零化', String.raw`// 完整性：NS 寫入不改變任何 Secure 暫存器
property p_ns_cannot_modify;
  @(posedge clk) disable iff (!por_n)
    (apb_wr && pprot[1]) |=> $stable(sec_reg_bank);
endproperty
assert property (p_ns_cannot_modify);

// 鎖定：lock 後永遠不變
assert property (@(posedge clk) disable iff (!por_n) cfg_lock |=> $stable(cfg) && cfg_lock);

// 零化完整性
assert property (@(posedge clk) disable iff (!por_n)
  zeroize |=> (key_slot_q == '0) && (rk_q == '0) && (aes_state_q == '0) && (ghash_h_q == '0));

// 覆蓋：確認攻擊序列在 formal 環境中是可達的（避免過度約束）
cover property (@(posedge clk) busy && apb_wr && pprot[1] && paddr == ADDR_KEY_SLOT0);`, 'sv']
  ]);

  T('c8', 'tvlapre', '前矽 TVLA 與故障模擬：tape-out 前量化洩漏', 'SCA/FI', String.raw`
= 晶片做出來才發現 DPA 洩漏，改版代價是數月與數百萬美元。**前矽評估**用網表模擬功耗與故障，在 tape-out 前就找出洩漏點與防護弱點。

## TVLA（Welch's t-test）
1. 準備兩組輸入：**固定明文組**（同一筆明文重複）與**隨機明文組**，交錯執行。
2. 每次執行收集一條功耗軌跡（前矽：由網表 + 開關活動模擬出逐 cycle 或逐時間點的功耗）。
3. 每個時間點計算兩組平均的差異：t = (μ_F − μ_R) / √(s_F^{2}/n_F + s_R^{2}/n_R)。
4. **|t| > 4.5**（約 99.999% 信心）就判定該時間點有洩漏。
- 一階 t-test 抓一階洩漏；遮罩設計要再做二階（對中心化後的平方）確認一階遮罩沒有被破壞，以及高階洩漏的程度。

## 為什麼一定要用 gate-level + 時序
- RTL 模擬每個 cycle 只有一個穩定值，**看不到 glitch**。
- 遮罩設計的洩漏大多來自 glitch：要用合成後或 P&R 後網表搭配 SDF 延遲反標，才能看到真實的翻轉次數。
- 可以先用 RTL 做快速初篩（暫存器 HD 洩漏），再用 gate-level 確認。

## TVLA 告訴你什麼、不告訴你什麼
| 能 | 不能 |
| 有沒有統計上可偵測的洩漏 | 洩漏能不能被實際利用、需要多少波形 |
| 洩漏發生在哪個時間點 | 是哪個模組造成（需要搭配模組級功耗拆解） |
| 修改前後的比較 | 證明「安全」（沒洩漏 ≠ 無法攻擊，只是在這個樣本數下測不到） |

## 前矽故障模擬
- 在網表的正反器與控制訊號注入單 bit / 多 bit 翻轉、stuck-at。
- 統計每次注入的結果：被偵測（警報）、無影響、**靜默錯誤（輸出錯誤但沒警報）**、**安全違規（例如跳過檢查）**。
- 目標是後兩類趨近於零；結果可以用來決定哪些暫存器需要冗餘或編碼。

## 動手玩
「硬體遮罩」主題中的互動示範，可以比較無防護與一階遮罩設計的 t 值曲線。
`);
})();
// ================= 硬體安全：一圖看懂（逐步動畫圖解引擎） =================
// 圖資料：V.add(id, { h: 高, n: {節點: [x, y, w, h, '文字\n第二行', 種類]}, e: [[起, 迄, '標籤', {bend, lo:[dx,dy]}]], s: [{ c: 說明, on, ok, bad, set, pk: [['a>b', '標籤', 色, {stop, rev, dl}]] }] })
// 種類：sec 安全 / ns 非安全 / hw 硬體 / key 金鑰 / atk 攻擊 / mem 記憶體 / plain；封包色：s d k a h m
(() => {
  const V = window.HSVIZ = window.HSVIZ || {};
  const D = V.D = V.D || {};
  V.add = (id, sp) => { D[id] = sp; };
  const COL = { sec: '#16a34a', ns: '#2563eb', hw: '#7c3aed', key: '#d97706', atk: '#dc2626', mem: '#0891b2', plain: '#64748b' };
  const PKC = { s: '#16a34a', d: '#2563eb', k: '#d97706', a: '#dc2626', h: '#7c3aed', m: '#0891b2' };
  const SVG = 'http://www.w3.org/2000/svg';
  const mk = (tag, at, par) => { const e = document.createElementNS(SVG, tag); for (const k in at) e.setAttribute(k, at[k]); if (par) par.appendChild(e); return e; };
  const f1 = p => p.map(v => v.toFixed(1)).join(',');
  const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // 從節點中心往目標點射線，取與矩形邊界（外擴 4px）的交點
  function clip(n, tx, ty) {
    const cx = n[0] + n[2] / 2, cy = n[1] + n[3] / 2, dx = tx - cx, dy = ty - cy;
    if (!dx && !dy) return [cx, cy];
    const sx = dx ? (n[2] / 2 + 4) / Math.abs(dx) : Infinity, sy = dy ? (n[3] / 2 + 4) / Math.abs(dy) : Infinity, s = Math.min(sx, sy);
    return [cx + dx * s, cy + dy * s];
  }
  function geo(sp, e) {
    const A = sp.n[e[0]], B = sp.n[e[1]], o = e[3] || {};
    const ac = [A[0] + A[2] / 2, A[1] + A[3] / 2], bc = [B[0] + B[2] / 2, B[1] + B[3] / 2];
    let c = null;
    if (o.bend) { const dx = bc[0] - ac[0], dy = bc[1] - ac[1], L = Math.hypot(dx, dy) || 1; c = [(ac[0] + bc[0]) / 2 - dy / L * o.bend, (ac[1] + bc[1]) / 2 + dx / L * o.bend]; }
    const p1 = clip(A, ...(c || bc)), p2 = clip(B, ...(c || ac));
    const d = c ? `M${f1(p1)} Q${f1(c)} ${f1(p2)}` : `M${f1(p1)} L${f1(p2)}`;
    const lp = c ? [0.25 * p1[0] + 0.5 * c[0] + 0.25 * p2[0], 0.25 * p1[1] + 0.5 * c[1] + 0.25 * p2[1]] : [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    if (o.lo) { lp[0] += o.lo[0]; lp[1] += o.lo[1]; }
    return { d, lp };
  }
  function setText(te, x, cy, str) {
    te.textContent = '';
    const L = String(str).split('\n');
    L.forEach((s, i) => { const t = mk('tspan', { x, y: (cy + (i - (L.length - 1) / 2) * 16).toFixed(1) }, te); t.textContent = s; });
  }

  let UID = 0;
  V.render = (host, id0, store) => {
    const sp = (store || D)[id0]; if (!sp) return false;
    const id = 'u' + (++UID);
    const W = sp.w || 640, H = sp.h || 280, S = sp.s;
    host.innerHTML = `<div class="hv"><div class="hv-wrap"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="逐步動畫圖解"></svg></div><div class="hv-hint">← 圖較寬，可左右滑動 →</div>
<div class="hv-cap" aria-live="polite"></div>
<div class="hv-ctl"><button type="button" class="b sm" data-a="prev">◀ 上一步</button><button type="button" class="b sm hv-play" data-a="play">▶ 播放</button><button type="button" class="b sm" data-a="next">下一步 ▶</button><span class="hv-dots">${S.map((_, i) => `<button type="button" data-i="${i}" aria-label="第 ${i + 1} 步"></button>`).join('')}</span></div></div>`;
    const svg = host.querySelector('svg'), cap = host.querySelector('.hv-cap'), playB = host.querySelector('.hv-play');
    const defs = mk('defs', {}, svg);
    [['n', 'var(--muted)'], ['on', 'var(--accent)'], ['bad', '#dc2626']].forEach(([k, c]) => {
      const m = mk('marker', { id: `hvm-${id}-${k}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
      mk('path', { d: 'M0,0 L10,5 L0,10 z', style: `fill:${c}` }, m);
    });
    const gE = mk('g', {}, svg), gN = mk('g', {}, svg), gP = mk('g', {}, svg);
    const EL = {}, NL = {}, EG = {};
    (sp.e || []).forEach(e => {
      const key = e[0] + '>' + e[1], g = geo(sp, e), o = e[3] || {};
      const grp = mk('g', { class: 'eg' + (o.dash ? ' dash' : '') }, gE);
      const p = mk('path', { d: g.d, 'marker-end': `url(#hvm-${id}-n)`, 'data-m': `hvm-${id}` }, grp);
      if (o.both) p.setAttribute('marker-start', `url(#hvm-${id}-n)`);
      if (e[2]) { const t = mk('text', { x: g.lp[0].toFixed(1), y: g.lp[1].toFixed(1) }, grp); t.textContent = e[2]; }
      EL[key] = grp; EG[key] = p;
    });
    for (const k in sp.n) {
      const n = sp.n[k], c = COL[n[5]] || COL.plain;
      const grp = mk('g', { class: 'nd', style: `--c:${c}` }, gN);
      const box = n[6] === 'top';   // 容器：標籤放左上角
      if (box) grp.classList.add('box');
      mk('rect', { x: n[0], y: n[1], width: n[2], height: n[3], rx: 6, fill: c, 'fill-opacity': box ? 0.05 : 0.13, stroke: c, class: 'b' }, grp);
      const te = mk('text', {}, grp); grp._t = te; grp._s = null;
      NL[k] = grp;
    }
    let i = 0, playing = false, timer = 0, raf = 0;
    const alive = () => host.isConnected && svg.isConnected;
    function stop() { playing = false; clearTimeout(timer); playB.textContent = '▶ 播放'; }
    function packets(list) {
      cancelAnimationFrame(raf); gP.textContent = '';
      if (!list || !list.length) return;
      const R = reduce(), dur = 1100, t0 = performance.now();
      const items = list.map(([ek, lab, col, o = {}]) => {
        const path = EG[ek]; if (!path) return null;
        const L = path.getTotalLength(), c = PKC[col || 'h'] || col;
        const g = mk('g', { class: 'pk' }, gP);
        mk('circle', { r: 6.5, fill: c }, g);
        const t = mk('text', { y: -13 }, g); t.textContent = lab || '';
        return { g, path, L, o, end: o.stop ?? 1, x: null };
      }).filter(Boolean);
      function frame(now) {
        if (!alive()) return;
        let more = false;
        items.forEach(it => {
          let u = R ? 1 : Math.max(0, Math.min(1, (now - t0 - (it.o.dl || 0)) / dur));
          if (u < 1) more = true;
          const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          let s = e * it.end; if (it.o.rev) s = 1 - s;
          const P = it.path.getPointAtLength(s * it.L);
          it.g.setAttribute('transform', `translate(${P.x.toFixed(1)},${P.y.toFixed(1)})`);
          it.g.style.opacity = (now - t0 - (it.o.dl || 0)) < 0 && !R ? 0 : 1;
          if (u >= 1 && it.end < 1 && !it.x) { it.x = mk('text', { class: 'pkx', x: P.x.toFixed(1), y: (P.y + 1).toFixed(1) }, gP); it.x.textContent = '✕'; }
        });
        if (more) raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
    }
    function go(k, auto) {
      if (!alive()) return stop();
      i = Math.max(0, Math.min(S.length - 1, k)); const st = S[i];
      const lab = {}; for (const kk in sp.n) lab[kk] = sp.n[kk][4];
      for (let j = 0; j <= i; j++) Object.assign(lab, S[j].set || {});
      const has = (arr, kk) => !!(arr && arr.includes(kk));
      for (const kk in NL) {
        const g = NL[kk], n = sp.n[kk];
        g.classList.toggle('on', has(st.on, kk)); g.classList.toggle('ok', has(st.ok, kk)); g.classList.toggle('bad', has(st.bad, kk));
        if (g._s !== lab[kk]) { if (n[6] === 'top') setText(g._t, n[0] + 10, n[1] + 14, lab[kk]); else setText(g._t, n[0] + n[2] / 2, n[1] + n[3] / 2, lab[kk]); g._s = lab[kk]; }
      }
      const pkE = new Set((st.pk || []).map(p => p[0]));
      for (const kk in EL) {
        const on = has(st.on, kk) || pkE.has(kk), bad = has(st.bad, kk);
        EL[kk].classList.toggle('on', on); EL[kk].classList.toggle('bad', bad);
        EG[kk].setAttribute('marker-end', `url(#hvm-${id}-${bad ? 'bad' : on ? 'on' : 'n'})`);
        if (EG[kk].hasAttribute('marker-start')) EG[kk].setAttribute('marker-start', `url(#hvm-${id}-${bad ? 'bad' : on ? 'on' : 'n'})`);
      }
      cap.innerHTML = `<b class="hv-n">${i + 1} / ${S.length}</b>${st.c}`;
      host.querySelectorAll('.hv-dots button').forEach((b, j) => b.classList.toggle('on', j === i));
      host.querySelector('[data-a=prev]').disabled = i === 0; host.querySelector('[data-a=next]').disabled = i === S.length - 1;
      packets(st.pk);
      const wrap = host.querySelector('.hv-wrap');
      if (wrap.scrollWidth > wrap.clientWidth + 4) {   // 窄螢幕：把這一步的重點捲進畫面
        let fk = [].concat(st.bad || [], st.ok || [], st.on || []).find(x => sp.n[x]);
        if (!fk && st.pk && st.pk[0]) { const pr = st.pk[st.pk.length - 1]; const ab = pr[0].split('>'); fk = pr[3] && pr[3].rev ? ab[0] : ab[1]; }
        if (fk) { const n = sp.n[fk], sc = svg.clientWidth / W; wrap.scrollTo({ left: (n[0] + n[2] / 2) * sc - wrap.clientWidth / 2, behavior: reduce() ? 'auto' : 'smooth' }); }
      }
      clearTimeout(timer);
      if (playing) { if (i < S.length - 1) timer = setTimeout(() => go(i + 1, true), sp.dt || 3800); else timer = setTimeout(stop, 1600); }
    }
    host.querySelector('.hv-ctl').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.i != null) { stop(); go(+b.dataset.i); return; }
      const a = b.dataset.a;
      if (a === 'prev') { stop(); go(i - 1); }
      else if (a === 'next') { stop(); go(i + 1); }
      else if (a === 'play') { if (playing) stop(); else { playing = true; playB.textContent = '⏸ 暫停'; go(i === S.length - 1 ? 0 : i + 1); } }
    });
    go(0);
    return true;
  };

  if (document.getElementById('hv-css')) return;
  const css = document.createElement('style'); css.id = 'hv-css';
  css.textContent = `
:is(#hsRoot, #aiRoot, #uvmRoot) .hv { display: flex; flex-direction: column; gap: 6px; width: 70%; margin: 6px auto 10px; border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; background: var(--panel); }
@media (max-width: 900px) { :is(#hsRoot, #aiRoot, #uvmRoot) .hv { width: 100%; } }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-t { margin: 0; font: 600 0.88rem var(--sans); justify-content: center; display: flex; gap: 8px; align-items: center; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-t span { font: 0.75rem var(--sans); color: var(--muted); font-weight: 400; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-wrap { overflow-x: auto; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-hint { display: none; font-size: 0.75rem; color: var(--muted); text-align: center; margin-top: -4px; }
@media (max-width: 600px) { :is(#hsRoot, #aiRoot, #uvmRoot) .hv-hint { display: block; } :is(#hsRoot, #aiRoot, #uvmRoot) .hv svg { min-width: 500px; } }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv svg { display: block; width: 100%; min-width: 540px; height: auto; font-family: var(--sans); }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .nd rect { stroke-width: 1.2; transition: stroke-width .25s, filter .25s; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .nd text { fill: var(--fg); font-size: 13px; text-anchor: middle; dominant-baseline: central; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .nd.box text { text-anchor: start; font-weight: 600; font-size: 12px; fill: var(--muted); }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .nd.box rect { stroke-dasharray: 5 4; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .nd.on rect { stroke-width: 2.2; filter: drop-shadow(0 0 4px var(--c)); }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .nd.ok rect { stroke: #16a34a; stroke-width: 2.2; filter: drop-shadow(0 0 4px #16a34a); }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .nd.bad rect { stroke: #dc2626; stroke-width: 2.2; filter: drop-shadow(0 0 4px #dc2626); }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .nd.bad text { font-weight: 600; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .eg path { fill: none; stroke: var(--muted); stroke-width: 1.2; opacity: .5; transition: opacity .25s; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .eg.dash path { stroke-dasharray: 5 4; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .eg.on path { stroke: var(--accent); stroke-width: 2; opacity: 1; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .eg.bad path { stroke: #dc2626; stroke-width: 2; opacity: 1; stroke-dasharray: 6 4; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .eg text, :is(#hsRoot, #aiRoot, #uvmRoot) .hv .pk text { font-size: 11.5px; text-anchor: middle; dominant-baseline: central; paint-order: stroke; stroke: var(--panel); stroke-width: 4px; stroke-linejoin: round; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .eg text { fill: var(--muted); }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .eg.on text { fill: var(--fg); font-weight: 600; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .pk circle { stroke: var(--panel); stroke-width: 2; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .pk text { fill: var(--fg); font-weight: 600; font-size: 12px; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv .pkx { fill: #dc2626; font: 700 22px var(--sans); text-anchor: middle; dominant-baseline: central; paint-order: stroke; stroke: var(--panel); stroke-width: 4px; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-cap { min-height: 3.2em; font-size: 0.84rem; line-height: 1.6; padding: 6px 10px; border-left: 3px solid var(--accent); background: var(--well); border-radius: 6px; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-cap .hv-n { display: inline-block; margin-right: 8px; font: 600 0.75rem var(--mono); color: var(--accent); }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-cap code { font: 0.86em var(--mono); background: var(--panel); border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-ctl { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-ctl .b { font-size: 0.78rem; padding: 2px 8px; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-dots { display: flex; gap: 5px; margin-left: auto; flex-wrap: wrap; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-dots button { width: 9px; height: 9px; border-radius: 50%; border: 1px solid var(--line); background: var(--well); padding: 0; cursor: pointer; }
:is(#hsRoot, #aiRoot, #uvmRoot) .hv-dots button.on { background: var(--accent); border-color: var(--accent); }
@media (prefers-reduced-motion: reduce) { :is(#hsRoot, #aiRoot, #uvmRoot) .hv .nd rect, :is(#hsRoot, #aiRoot, #uvmRoot) .hv .eg path { transition: none; } }
`;
  document.head.appendChild(css);
})();
// ================= 硬體安全：一圖看懂（圖資料 1：TrustZone / 開機 / 金鑰） =================
(() => {
  const A = window.HSVIZ.add;

  A('tz', { h: 290, n: {
    cs: [20, 30, 130, 50, 'CPU\nSecure 狀態', 'sec'], cn: [20, 120, 130, 50, 'CPU\nNon-secure (Linux)', 'ns'], dma: [20, 210, 130, 50, 'DMA / GPU\n(NS master)', 'ns'],
    bus: [215, 95, 150, 100, 'AXI Interconnect\n每筆交易帶\nAxPROT[1] = NS', 'hw'],
    ip: [440, 15, 180, 50, 'Crypto IP\n安全暫存器', 'sec'], ks: [440, 88, 180, 38, 'Key Slot', 'key'], sr: [440, 140, 180, 45, 'Secure SRAM', 'sec'], dr: [440, 205, 180, 55, 'DRAM\nSecure 區 / NS 區', 'mem'] },
  e: [['cs', 'bus'], ['cn', 'bus'], ['dma', 'bus'], ['bus', 'ip'], ['bus', 'sr'], ['bus', 'dr'], ['ip', 'ks', '', { dash: 1 }]],
  s: [
    { c: 'TrustZone 不是另一顆 CPU，而是在<b>每一筆匯流排交易</b>上多帶 1 個位元：<code>AxPROT[1]</code>（NS bit）。0 = Secure、1 = Non-secure。', on: ['bus'] },
    { c: 'Secure world 發出的交易 NS=0，Crypto IP 的 slave 端檢查後放行，可以設定安全暫存器。', on: ['cs', 'ip'], pk: [['cs>bus', 'NS=0', 's'], ['bus>ip', 'NS=0', 's', { dl: 700 }]] },
    { c: 'Linux 被攻破後嘗試存取同一個暫存器：交易帶 NS=1，<b>Crypto IP 自己</b>回 SLVERR 或 RAZ/WI。保護做在硬體 slave 端，不靠軟體自律。', bad: ['bus>ip'], pk: [['cn>bus', 'NS=1', 'd'], ['bus>ip', 'NS=1', 'a', { dl: 700, stop: 0.75 }]] },
    { c: 'NS bit 由 master 的<b>硬體屬性</b>決定，軟體無法偽造。NS 的 DMA 想搬 Secure SRAM，一樣被擋。', bad: ['bus>sr'], pk: [['dma>bus', 'NS=1', 'd'], ['bus>sr', 'NS=1', 'a', { dl: 700, stop: 0.75 }]] },
    { c: 'DRAM 很大，由 TZASC 把位址切成 Secure / NS 區域；Linux 存取 NS 區正常放行。', ok: ['dr'], pk: [['cn>bus', 'NS=1', 'd'], ['bus>dr', 'NS 區', 'd', { dl: 700 }]] },
    { c: '對 Crypto IP Owner 的意義：每個暫存器都要定義安全屬性，金鑰相關的一律只收 NS=0；<b>Key Slot 的值永遠不能經匯流排讀回</b>。', on: ['ip', 'ks'], set: { ks: 'Key Slot（永不可讀回）' } }] });

  A('smc', { h: 290, n: {
    app: [20, 25, 140, 45, 'Linux App', 'ns'], drv: [20, 115, 140, 50, 'Linux Kernel\nTEE driver', 'ns'],
    mon: [250, 115, 140, 50, 'EL3 Monitor\n(TF-A)', 'hw'], ctx: [250, 215, 140, 50, 'Context 存檔\n(NS 暫存器)', 'mem'],
    tee: [480, 115, 140, 50, 'OP-TEE OS\n(S-EL1)', 'sec'], ta: [480, 25, 140, 45, 'Trusted App', 'sec'], ip: [480, 215, 140, 50, 'Crypto IP', 'sec'] },
  e: [['app', 'drv', 'ioctl'], ['drv', 'mon', 'SMC'], ['mon', 'tee', 'ERET'], ['mon', 'ctx', 'save / restore', { lo: [48, 0] }], ['tee', 'ta'], ['tee', 'ip', 'NS=0', { lo: [26, 0] }]],
  s: [
    { c: 'App 透過 <code>ioctl</code> 呼叫 TEE driver，要求某個 TA 做加密。', on: ['app', 'drv'], pk: [['app>drv', 'ioctl', 'd']] },
    { c: 'Driver 執行 <b>SMC</b> 指令，CPU 陷入 EL3 Secure Monitor。這是 Normal → Secure 唯一的合法入口。', on: ['mon'], pk: [['drv>mon', 'SMC', 'd']] },
    { c: 'Monitor 存下 Normal world 的暫存器、<b>不帶過去不該帶的值</b>，再把 <code>SCR_EL3.NS</code> 設成 0。', on: ['ctx'], pk: [['mon>ctx', 'x0–x30…', 'm']], set: { ctx: 'Context 存檔\n(已保存 NS 狀態)' } },
    { c: 'ERET 跳到 S-EL1：從這一刻起 CPU 發出的交易 NS=0。', on: ['tee'], pk: [['mon>tee', 'ERET', 's']] },
    { c: 'OP-TEE 排程 TA，TA 經驅動操作 Crypto IP（NS=0 交易）。', on: ['ta', 'ip'], pk: [['tee>ta', 'cmd', 's'], ['tee>ip', 'NS=0', 's', { dl: 500 }]] },
    { c: '做完再 SMC 回 Monitor：還原 NS context，並<b>清掉 Secure 暫存器殘值</b>後 ERET 回 Linux。', pk: [['mon>tee', 'SMC', 's', { rev: 1 }], ['mon>ctx', 'restore', 'm', { rev: 1, dl: 600 }], ['drv>mon', 'ERET', 'd', { rev: 1, dl: 1200 }]] },
    { c: '硬體要提供什麼：切換時引擎可能還在跑 → 需要 <b>busy / abort</b>、context save，以及 Secure 專用的中斷路由（FIQ），NS 端看不到 Secure 的中斷。', on: ['ip'] }] });

  A('optee', { h: 270, n: {
    a: [20, 35, 130, 50, 'TA-A\n(DRM 解密)', 'sec'], b: [20, 175, 130, 50, 'TA-B\n(Keystore)', 'sec'], os: [205, 105, 140, 55, 'OP-TEE 排程器', 'sec'],
    ip: [420, 25, 200, 80, 'Crypto IP\n狀態：閒置', 'hw'], sv: [420, 175, 200, 60, 'Context Save Area\n(Secure SRAM)', 'mem'] },
  e: [['a', 'os'], ['b', 'os'], ['os', 'ip'], ['ip', 'sv', 'save / restore', { lo: [55, 0] }]],
  s: [
    { c: 'TA-A 開始用 AES-GCM 加密 1 MB 資料。引擎內部有 GHASH 累加器、counter、key 等中間狀態。', pk: [['a>os', 'GCM 1MB', 's'], ['os>ip', 'start', 's', { dl: 600 }]], set: { ip: 'Crypto IP\nGHASH / CTR = A 的\nKey = slot A' } },
    { c: '時間片到，或更高優先權的 TA-B 要用引擎。<b>OP-TEE 是多工的，引擎卻只有一顆。</b>', on: ['b', 'os'], pk: [['b>os', '急件', 's']] },
    { c: '沒有 Context Save 只能等 A 做完或丟掉重來。硬體要能匯出中間狀態——而且匯出的東西<b>只能放 Secure SRAM 或加密後再放</b>。', on: ['sv'], pk: [['ip>sv', 'GHASH, CTR', 'm']], set: { sv: 'A 的中間狀態\n(加密 + 完整性)' } },
    { c: '金鑰本身<b>不匯出</b>，只記錄 key slot 編號。換上 TA-B 的 slot 開始工作。', on: ['ip'], pk: [['os>ip', 'B', 's']], set: { ip: 'Crypto IP\n正在處理 B\nKey = slot B' } },
    { c: 'B 做完後還原 A 繼續。<b>還原時要驗證完整性</b>，否則攻擊者可以注入偽造的 GHASH 狀態。', ok: ['ip'], pk: [['ip>sv', 'restore', 'm', { rev: 1 }]], set: { ip: 'Crypto IP\nGHASH / CTR = A 的\n接續處理' } }] });

  A('shm', { h: 280, n: {
    ree: [20, 30, 150, 55, 'Linux (REE)\n可能已被攻破', 'atk'], buf: [245, 115, 150, 60, '共享記憶體 (NS)\nlen = 16', 'mem'],
    ta: [470, 30, 150, 55, 'Trusted App', 'sec'], pv: [470, 200, 150, 55, 'TA 私有緩衝\n16 bytes', 'sec'] },
  e: [['ree', 'buf', '隨時可寫'], ['ta', 'buf', '讀參數'], ['ta', 'pv', 'memcpy', { lo: [34, 0] }]],
  s: [
    { c: 'REE 與 TEE 用一塊 NS 共享記憶體交換參數。<b>這塊記憶體 REE 隨時都能改。</b>', on: ['buf'] },
    { c: 'TA 第一次讀 <code>len = 16</code>，檢查 ≤ 16 → 通過。（Time of Check）', on: ['ta'], pk: [['ta>buf', 'len=16', 'm', { rev: 1 }]] },
    { c: '就在檢查與使用之間，另一顆 CPU 上的攻擊者把 len 改成 4096。', bad: ['buf'], pk: [['ree>buf', 'len=4096', 'a']], set: { buf: '共享記憶體 (NS)\nlen = 4096 !' } },
    { c: 'TA 第二次讀 len 拿去 memcpy → <b>溢位</b>。（Time of Use）', bad: ['pv'], pk: [['ta>buf', 'len=4096', 'a', { rev: 1 }], ['ta>pv', '4096 B', 'a', { dl: 800 }]], set: { pv: 'TA 私有緩衝\n溢位！' } },
    { c: '正解：<b>只讀一次</b>——先整塊複製到私有記憶體，再檢查、再使用。硬體的 DMA descriptor 同理：引擎要先鎖存再驗證。', ok: ['pv'], pk: [['ta>buf', 'copy once', 's', { rev: 1 }]], set: { buf: '共享記憶體 (NS)\nlen = ?', pv: 'TA 私有副本\nlen = 16 (固定)' } }] });

  A('rom', { h: 290, n: {
    por: [20, 115, 100, 50, '上電重置', 'plain'], rom: [150, 115, 130, 50, 'Boot ROM\n(光罩，不可改)', 'sec'], otp: [150, 220, 130, 50, 'OTP\nROTPK Hash', 'key'],
    fl: [320, 20, 140, 50, 'Flash\nBL2 映像 + 簽章', 'mem'], cr: [320, 115, 140, 50, 'Crypto IP\nSHA-256 / ECDSA', 'hw'],
    sr: [500, 115, 120, 50, 'Secure SRAM\n執行 BL2', 'sec'], no: [500, 220, 120, 50, '停機 / 復原', 'atk'] },
  e: [['por', 'rom'], ['rom', 'fl', '載入', { lo: [-14, -8] }], ['fl', 'cr'], ['otp', 'cr', 'ROTPK hash', { lo: [6, 12] }], ['cr', 'sr', '通過'], ['cr', 'no', '失敗', { lo: [-8, 10] }]],
  s: [
    { c: '上電後 CPU 從固定位址執行 Boot ROM。ROM 是光罩做的、<b>不可修改</b>，所以它是整條信任鏈的根。', on: ['rom'], pk: [['por>rom', 'PC=0x0', 'h']] },
    { c: 'ROM 把下一階段 BL2 從 Flash 複製進 Secure SRAM 再驗（不在 Flash 上直接驗——防 TOCTOU）。', on: ['fl'], pk: [['rom>fl', 'read', 'h'], ['fl>cr', 'BL2 + sig', 'm', { dl: 700 }]] },
    { c: '映像附帶的公鑰先算 Hash，跟 OTP 裡燒死的 ROTPK Hash 比對：確認這把公鑰是自己人。', on: ['otp', 'cr'], pk: [['otp>cr', 'H(PubKey)', 'k']] },
    { c: '再用這把公鑰驗映像簽章。ROM 會呼叫你的 Hash / PKA 引擎——<b>這是你的 IP 第一次被使用</b>。', on: ['cr'], set: { cr: 'Crypto IP\nVerify(sig) ✓' } },
    { c: '驗證通過才跳到 BL2 執行。', ok: ['sr'], pk: [['cr>sr', 'jump', 's']] },
    { c: '任何一步失敗就停機或進復原，<b>預設拒絕</b>。ROM 的 bug 無法修補 → ROM 越小越好，驗章路徑也要抗故障注入。', bad: ['no'], pk: [['cr>no', 'fail', 'a']], set: { cr: 'Crypto IP\nVerify(sig) ✗' } }] });

  A('sboot', { h: 270, n: {
    rom: [10, 110, 88, 50, 'Boot ROM', 'sec'], bl2: [116, 110, 88, 50, 'BL2', 'sec'], bl31: [222, 110, 88, 50, 'BL31\n(EL3)', 'sec'],
    tee: [328, 110, 88, 50, 'OP-TEE', 'sec'], ub: [434, 110, 88, 50, 'U-Boot', 'ns'], lx: [540, 110, 88, 50, 'Linux', 'ns'],
    otp: [10, 205, 200, 45, 'OTP：ROTPK Hash', 'key'], cr: [220, 20, 305, 45, 'Crypto IP：SHA-256 + RSA / ECDSA 驗章', 'hw'] },
  e: [['otp', 'rom'], ['rom', 'bl2'], ['bl2', 'bl31'], ['bl31', 'tee'], ['tee', 'ub'], ['ub', 'lx']],
  s: [
    { c: '每一階段在跳過去之前，<b>先驗下一階段的簽章</b>——信任一節一節往外傳遞。起點是 OTP 裡的 ROTPK。', on: ['rom', 'cr'], pk: [['otp>rom', 'ROTPK', 'k'], ['rom>bl2', 'verify ✓', 's', { dl: 700 }]] },
    { c: 'BL2 驗 BL31 與 OP-TEE。憑證鏈：ROTPK → Trusted Key → 各映像的 Content Certificate。', on: ['bl2'], pk: [['bl2>bl31', '✓', 's'], ['bl31>tee', '✓', 's', { dl: 700 }]] },
    { c: '再驗 Normal world 的 U-Boot 與 Kernel。整條鏈都靠同一個根。', pk: [['tee>ub', '✓', 's'], ['ub>lx', '✓', 's', { dl: 700 }]] },
    { c: '任一映像被竄改，Hash 對不上 → 停止開機。', bad: ['ub'], pk: [['tee>ub', 'verify ✗', 'a', { stop: 0.8 }]], set: { ub: '被改的\nU-Boot' } },
    { c: '硬體重點：開機時間 ≈ 各階段 Hash 吞吐；大映像要 DMA 串流 Hash；驗章與「比較結果」要<b>抗故障</b>——跳過一個比較，整條鏈就失守。', on: ['cr'], set: { ub: 'U-Boot' } }] });

  A('arb', { h: 290, n: {
    fu: [220, 20, 200, 55, 'OTP 計數器（溫度計碼）\n■■■□□□□□  = 3', 'key'],
    nw: [20, 120, 150, 50, '新映像\nversion = 4', 'ns'], od: [20, 215, 150, 50, '舊映像（有漏洞）\nversion = 2', 'atk'],
    cm: [245, 150, 150, 60, '比較器\nver ≥ counter ?', 'hw'], ok: [480, 115, 140, 50, '允許開機', 'sec'], no: [480, 215, 140, 50, '拒絕', 'atk'] },
  e: [['fu', 'cm', 'counter'], ['nw', 'cm'], ['od', 'cm'], ['cm', 'ok'], ['cm', 'no']],
  s: [
    { c: '版本號存在 OTP 裡，用<b>溫度計碼</b>：多燒一根 fuse = +1。fuse 只能 0→1，所以計數器<b>只能往上</b>。', on: ['fu'] },
    { c: '新映像 v4 ≥ 3 → 允許開機。', ok: ['ok'], pk: [['nw>cm', 'v4', 'd'], ['fu>cm', '3', 'k'], ['cm>ok', '4 ≥ 3', 's', { dl: 800 }]] },
    { c: '確認新版開機成功後才燒下一根 fuse（先燒再開機，萬一新版起不來就變磚）。', on: ['fu'], set: { fu: 'OTP 計數器（溫度計碼）\n■■■■□□□□  = 4' } },
    { c: '攻擊者刷回有漏洞的舊版 v2：2 < 4 → 拒絕。這就是 <b>Anti-Rollback</b>。', bad: ['no'], pk: [['od>cm', 'v2', 'a'], ['cm>no', '2 < 4', 'a', { dl: 800 }]] },
    { c: '為什麼不用二進位？3 (011) → 4 (100) 要把 1 改回 0，OTP 做不到。溫度計碼每次只多燒一根，讀取時取「最高位的 1」並做冗餘比對，也較抗故障注入。', on: ['fu', 'cm'] }] });

  A('dice', { h: 300, n: {
    uds: [20, 120, 120, 50, 'UDS\n(OTP 秘密)', 'key'], lt: [20, 225, 120, 50, 'UDS 讀取鎖\n(Latch)', 'hw'],
    l0: [180, 120, 120, 50, 'DICE 核心\n(ROM)', 'sec'], m1: [180, 25, 120, 45, 'Hash(L1 程式)', 'mem'],
    c1: [340, 120, 110, 50, 'CDI₁', 'key'], m2: [340, 25, 110, 45, 'Hash(L2 程式)', 'mem'],
    c2: [500, 120, 120, 50, 'CDI₂', 'key'], id: [340, 225, 280, 50, '裝置身分金鑰對（DeviceID / Alias）', 'sec'] },
  e: [['uds', 'l0'], ['m1', 'l0'], ['l0', 'c1', 'KDF'], ['lt', 'uds', 'lock'], ['c1', 'c2', 'KDF'], ['m2', 'c2'], ['c1', 'id', '衍生', { lo: [24, 0] }]],
  s: [
    { c: 'DICE：每一層的秘密 = KDF(上一層秘密, 下一層程式碼的 Hash)。起點是 OTP 裡的 UDS（Unique Device Secret）。', on: ['uds'] },
    { c: 'ROM 讀 UDS、量測 L1 程式碼的 Hash，衍生出 CDI₁。', on: ['l0'], pk: [['uds>l0', 'UDS', 'k'], ['m1>l0', 'H(L1)', 'm'], ['l0>c1', 'CDI₁', 'k', { dl: 900 }]] },
    { c: '接著<b>硬體把 UDS 鎖住</b>直到下次重開機——後面的程式碼永遠讀不到 UDS。', bad: ['uds'], pk: [['lt>uds', 'lock', 'h']], set: { uds: 'UDS\n(已鎖，讀不到)' } },
    { c: 'L1 再對 L2 做同樣的事，形成一條 Hash 鏈。', pk: [['c1>c2', 'CDI₁', 'k'], ['m2>c2', 'H(L2)', 'm']] },
    { c: '由 CDI 衍生非對稱金鑰對當作裝置身分，可以對外做證明。', ok: ['id'], pk: [['c1>id', 'seed', 'k']] },
    { c: '若 L1 被竄改：Hash 不同 → CDI 全變 → 身分金鑰變了，遠端驗證立刻發現。<b>不用停機也能偵測竄改</b>。', bad: ['m1', 'c1', 'c2', 'id'], set: { m1: 'Hash(L1′) 被改', c1: 'CDI₁′', c2: 'CDI₂′', id: '身分金鑰不同 → 證明失敗' } }] });

  A('keyport', { h: 290, n: {
    cpu: [20, 30, 130, 50, 'CPU（軟體）', 'ns'], otp: [20, 210, 130, 50, 'OTP\nHUK', 'key'],
    rg: [220, 30, 160, 50, 'APB 暫存器\nCTRL / STATUS', 'hw'], ks: [220, 190, 160, 70, 'Key Slot 0..7\n+ 用途屬性', 'key'],
    co: [455, 110, 165, 55, 'AES Core', 'sec'], out: [455, 220, 165, 45, '資料輸出', 'mem'] },
  e: [['cpu', 'rg', 'APB'], ['otp', 'ks', '專用 key port'], ['rg', 'ks', 'slot index', { lo: [36, 0] }], ['ks', 'co', 'key bus'], ['co', 'out'], ['cpu', 'ks', '', { bend: -30, dash: 1 }]],
  s: [
    { c: '軟體只能透過暫存器下命令（選 slot、選模式），<b>看不到金鑰本身</b>。', on: ['cpu', 'rg'] },
    { c: 'OTP 的 HUK 經<b>專用硬體線路</b>直接進 Key Slot，不經過系統匯流排，CPU 永遠摸不到。', on: ['ks'], pk: [['otp>ks', 'HUK', 'k']] },
    { c: '加密時只傳 slot 編號；key 從 slot 走內部 key bus 進 AES core。', on: ['co'], pk: [['cpu>rg', 'slot=2, ENC', 'd'], ['rg>ks', 'idx 2', 'h', { dl: 600 }], ['ks>co', 'key', 'k', { dl: 1200 }]] },
    { c: '嘗試讀 Key Slot：硬體<b>根本沒有讀回的接線</b>（RAZ），不是靠權限檢查。', bad: ['ks'], pk: [['cpu>ks', 'read?', 'a', { stop: 0.7 }]] },
    { c: '每個 slot 帶用途屬性（只加密 / 只解密 / 只 KDF / 只 Secure）。用錯用途直接拒絕，避免「拿解密金鑰去加密選擇的明文」這類濫用。', bad: ['rg>ks'], pk: [['cpu>rg', 'ENC slot2', 'a'], ['rg>ks', '✗', 'a', { dl: 600, stop: 0.6 }]], set: { ks: 'Key Slot 2\n屬性：只能解密' } },
    { c: '輸出也要管：KDF 衍生出的 key 只能寫回另一個 slot，不能輸出到記憶體。', ok: ['out'], pk: [['co>out', '密文', 'm']], set: { ks: 'Key Slot 0..7\n+ 用途屬性' } }] });

  A('ladder', { h: 290, n: {
    rk: [20, 115, 130, 55, 'Root Key\n(OTP，硬體專用)', 'key'], e1: [180, 25, 130, 45, 'E₁ = 加密的 K1', 'mem'], l1: [180, 115, 130, 55, 'AES 解密\nLevel 1', 'hw'],
    e2: [340, 25, 130, 45, 'E₂ = 加密的 CW', 'mem'], l2: [340, 115, 130, 55, 'AES 解密\nLevel 2', 'hw'],
    sl: [500, 115, 120, 55, 'Key Slot\n(目標鎖定)', 'key'], ds: [500, 220, 120, 50, 'Descrambler\n只能解影片', 'sec'] },
  e: [['rk', 'l1'], ['e1', 'l1'], ['l1', 'l2', 'K1'], ['e2', 'l2'], ['l2', 'sl', 'CW'], ['sl', 'ds']],
  s: [
    { c: 'Key Ladder：每一層用上一層的 key 解開下一層「被加密的 key」。<b>中間結果只存在引擎內部暫存器</b>。', on: ['rk', 'l1', 'l2'] },
    { c: 'Level 1：Root Key 解 E₁ 得到 K1。', on: ['l1'], pk: [['rk>l1', 'Root', 'k'], ['e1>l1', 'E₁', 'm']] },
    { c: 'K1 不出引擎，直接當 Level 2 的 key。', on: ['l2'], pk: [['l1>l2', 'K1（內部）', 'k']] },
    { c: '解出 Content Key（CW）寫進 Key Slot。', on: ['sl'], pk: [['e2>l2', 'E₂', 'm'], ['l2>sl', 'CW', 'k', { dl: 700 }]] },
    { c: '這個 slot 被<b>目標鎖定</b>給 Descrambler：只能拿來解影片串流，不能當通用 AES 解任意資料。', ok: ['ds'], pk: [['sl>ds', 'CW', 'k']] },
    { c: '軟體能碰的只有密文 E₁ / E₂ 與命令；Linux 就算被攻破也拿不到 K1 或 CW。換一台機器 Root Key 不同，同樣的 E₁ 解出來是垃圾——這就是<b>身分綁定</b>。', on: ['e1', 'e2'] }] });
})();
// ================= 硬體安全：一圖看懂（圖資料 2：引擎 / 側通道 / 匯流排 / 應用） =================
(() => {
  const A = window.HSVIZ.add;

  A('aead', { h: 280, n: {
    in: [20, 115, 120, 55, '密文 + Tag', 'mem'], ct: [180, 40, 130, 50, 'AES-CTR\n解密', 'hw'], gh: [180, 190, 130, 50, 'GHASH\n累加', 'hw'],
    bf: [350, 40, 130, 50, '內部緩衝\n(暫存明文)', 'sec'], cm: [350, 190, 130, 50, 'Tag 比對\n(常數時間)', 'hw'],
    out: [520, 40, 100, 50, '輸出明文', 'ns'], dr: [520, 190, 100, 50, '清零\n回報錯誤', 'atk'] },
  e: [['in', 'ct'], ['in', 'gh'], ['ct', 'bf'], ['gh', 'cm'], ['bf', 'out'], ['cm', 'dr'], ['cm', 'bf', '放行?', { lo: [26, 0] }]],
  s: [
    { c: 'GCM 解密 = CTR 解密 + GHASH 驗證，兩條路平行進行。', on: ['ct', 'gh'] },
    { c: '密文同時送進 AES-CTR 與 GHASH。', pk: [['in>ct', 'C', 'm'], ['in>gh', 'C', 'm']] },
    { c: '解出的明文先放內部緩衝，<b>不要馬上吐出去</b>。', on: ['bf'], pk: [['ct>bf', 'P', 'h']] },
    { c: '全部資料進完、算出 Tag 後，與收到的 Tag 做<b>常數時間</b>比對。', on: ['cm'], pk: [['gh>cm', "Tag'", 'h']] },
    { c: 'Tag 正確才釋放明文。', ok: ['out'], pk: [['cm>bf', 'OK', 's'], ['bf>out', 'P', 's', { dl: 700 }]] },
    { c: 'Tag 錯誤 → 明文清零、不輸出。若先吐明文再驗，攻擊者就拿到<b>未驗證的明文</b>（RUP）。大封包無法整包緩衝時，要靠上層分段或改用 SIV 類模式。', bad: ['dr'], pk: [['cm>dr', 'FAIL', 'a']], set: { bf: '緩衝已清零' } },
    { c: '另一個硬體重點：同一把 key 的 <b>IV 絕不能重複</b>。可在硬體內建 IV counter，讓軟體無法自己指定 IV。', on: ['ct'], set: { bf: '內部緩衝\n(暫存明文)', ct: 'AES-CTR\nIV = 硬體計數器' } }] });

  A('zero', { h: 300, n: {
    al: [20, 35, 140, 55, '警報\n(毛刺 / 拆封)', 'atk'], fsm: [230, 35, 160, 55, '安全錯誤 FSM', 'hw'], cg: [230, 140, 160, 50, 'Clock Gate', 'plain'],
    st: [230, 235, 160, 50, 'ERROR 狀態\n只有 POR 能離開', 'atk'],
    k: [460, 35, 160, 55, 'Key 暫存器\n0xA5C3 91E0…', 'key'], sr: [460, 140, 160, 50, 'Key SRAM\n(金鑰表)', 'key'] },
  e: [['al', 'fsm'], ['fsm', 'k', 'zeroize'], ['fsm', 'sr', 'zeroize', { lo: [6, -12] }], ['fsm', 'cg'], ['cg', 'k', 'clk', { lo: [-6, 14] }], ['cg', 'sr', 'clk'], ['fsm', 'st', '', { bend: 60 }]],
  s: [
    { c: '感測器偵測到電壓毛刺，送警報給安全錯誤 FSM。', on: ['fsm'], pk: [['al>fsm', 'alarm', 'a']] },
    { c: '常見陷阱：省電邏輯在錯誤時順手把 clock 關掉 → 正反器沒有 clock，<b>零化根本沒發生</b>，金鑰還在裡面！', bad: ['cg', 'k'], pk: [['fsm>cg', 'gate', 'a']], set: { cg: 'Clock Gate（已關）' } },
    { c: '正解：錯誤狀態<b>強制開 clock</b>，先零化再關；或用非同步清除。SRAM 要逐字寫 0（或先寫隨機再寫 0）。', ok: ['k', 'sr'], pk: [['fsm>k', '0', 's'], ['fsm>sr', '0', 's']], set: { cg: 'Clock Gate（強制開）', k: 'Key 暫存器\n0x0000 0000…', sr: 'Key SRAM\n全部為 0' } },
    { c: '零化後要<b>讀回確認</b>（FIPS 要求），並用 sticky 狀態位回報完成。', on: ['k', 'sr'] },
    { c: '進入 ERROR 後只能靠 POR 離開，軟體清不掉——讓攻擊者無法快速重試。', bad: ['st'], pk: [['fsm>st', 'latch', 'a']] }] });

  A('sca', { h: 290, n: {
    k: [20, 35, 120, 45, '金鑰 k（秘密）', 'key'], p: [20, 125, 120, 45, '明文 p（已知）', 'ns'],
    sb: [180, 70, 150, 60, 'S-box(p ⊕ k)\n寫進暫存器', 'hw'], hd: [375, 70, 120, 60, '翻轉位元數\nHW / HD', 'plain'],
    pw: [530, 70, 90, 60, '功耗 / EM\n波形', 'atk'], gs: [375, 200, 245, 60, '猜 256 種 k\n算預測值與波形的相關', 'atk'] },
  e: [['k', 'sb'], ['p', 'sb'], ['sb', 'hd'], ['hd', 'pw'], ['pw', 'gs', 'traces'], ['p', 'gs', '已知 p', { bend: 50 }]],
  s: [
    { c: 'CMOS 的功耗主要來自<b>充放電</b>：位元 0→1 或 1→0 才耗電。所以功耗 ≈ 翻轉的位元數。', on: ['hd'] },
    { c: '硬體 AES 把 S-box(p ⊕ k) 寫進暫存器。', on: ['sb'], pk: [['k>sb', 'k', 'k'], ['p>sb', 'p', 'd']] },
    { c: '暫存器從舊值變新值，翻轉幾個位元就多耗多少電——<b>功耗跟資料值相關</b>。', pk: [['sb>hd', 'Δ', 'h'], ['hd>pw', '5 bits', 'a', { dl: 700 }]], set: { hd: '翻轉 5 bits\n→ 多耗電' } },
    { c: '攻擊者錄幾千條波形，對每個猜測的 k 預測 HW(S-box(p ⊕ k))，算與波形的相關係數。', on: ['gs'], pk: [['pw>gs', 'traces', 'a'], ['p>gs', 'p', 'd']] },
    { c: '正確的猜測相關係數明顯突出。每次只猜 8 bits：256 × 16 次運算就拿回整把 AES key。', bad: ['gs'], set: { gs: '正確 k 相關最高\n→ 金鑰外流' } },
    { c: '對策方向：讓功耗與資料無關——<b>遮罩</b>（隨機化中間值）或<b>隱藏</b>（等化、加雜訊、亂序）。下方 CPA 實驗可以親手試。', on: ['sb'] }] });

  A('mask', { h: 300, n: {
    x: [20, 95, 110, 50, '秘密 x', 'key'], r: [20, 205, 110, 50, 'TRNG\n隨機 m', 'hw'],
    s0: [175, 40, 150, 45, 'Share₀ = x ⊕ m', 'sec'], s1: [175, 160, 150, 45, 'Share₁ = m', 'sec'],
    f0: [370, 40, 140, 45, '運算 Share₀', 'hw'], f1: [370, 160, 140, 45, '運算 Share₁', 'hw'],
    dom: [175, 245, 335, 45, 'DOM 非線性閘：交叉項 + 新隨機 → 先過暫存器', 'hw'], out: [545, 95, 75, 55, '重組\ny₀ ⊕ y₁', 'key'] },
  e: [['x', 's0'], ['r', 's0'], ['r', 's1'], ['s0', 'f0'], ['s1', 'f1'], ['f0', 'out'], ['f1', 'out'], ['s1', 'dom', '', { dash: 1 }]],
  s: [
    { c: '遮罩：把秘密 x 拆成兩份隨機的分享（share），<b>任何單獨一份都與 x 無關</b>。', on: ['x'] },
    { c: 'Share₀ = x ⊕ m、Share₁ = m，m 每次都是新的隨機數。', pk: [['x>s0', 'x', 'k'], ['r>s0', 'm', 'h'], ['r>s1', 'm', 'h']] },
    { c: '線性運算（XOR、ShiftRows、MixColumns）可以對每份<b>分開</b>做。功耗只看得到隨機的 share。', on: ['f0', 'f1'], pk: [['s0>f0', '', 's'], ['s1>f1', '', 's']] },
    { c: 'S-box 是非線性，兩份必須互相運算 → 用 DOM 閘：交叉項先加入新的隨機數，<b>再過暫存器</b>才合併。', on: ['dom'], pk: [['s1>dom', 'cross', 'h']] },
    { c: '硬體陷阱：<b>glitch</b>。組合邏輯中兩份訊號不同時抵達，瞬間的組合會洩漏 x。所以合併前一定要用暫存器隔開。', bad: ['dom'] },
    { c: '最後才重組結果。d 階保護需要 d+1 份 share，面積與隨機數需求隨之上升。', ok: ['out'], pk: [['f0>out', 'y₀', 's'], ['f1>out', 'y₁', 's']] }] });

  A('fiprot', { h: 300, n: {
    in: [20, 115, 100, 50, '輸入', 'ns'], a: [160, 40, 140, 50, 'AES Core A', 'hw'], b: [160, 190, 140, 50, 'AES Core B\n(冗餘)', 'hw'],
    cm: [345, 115, 110, 50, '比較器', 'hw'], out: [500, 40, 120, 50, '輸出', 'sec'], al: [500, 160, 120, 60, '警報\n→ 零化 + 鎖死', 'atk'],
    sn: [345, 235, 150, 50, '感測器\n電壓 / 時脈 / 光', 'plain'] },
  e: [['in', 'a'], ['in', 'b'], ['a', 'cm'], ['b', 'cm'], ['cm', 'out'], ['cm', 'al'], ['sn', 'al']],
  s: [
    { c: '故障注入的目標：讓運算出錯（例如 Bellcore 攻擊 RSA-CRT）或跳過安全檢查。對策一：<b>空間冗餘 DMR</b>。', on: ['a', 'b'] },
    { c: '兩份相同電路同時計算。', pk: [['in>a', 'x', 'd'], ['in>b', 'x', 'd'], ['a>cm', 'y', 'h', { dl: 700 }], ['b>cm', 'y', 'h', { dl: 700 }]] },
    { c: '結果一致才輸出。', ok: ['out'], pk: [['cm>out', 'y', 's']] },
    { c: '局部雷射 / EMFI 只打到其中一顆 → 結果不同 → <b>不輸出錯誤結果</b>（錯誤結果正是攻擊者要的），觸發警報。', bad: ['a', 'al'], pk: [['a>cm', "y'", 'a'], ['b>cm', 'y', 'h'], ['cm>al', '≠', 'a', { dl: 900 }]], set: { a: 'AES Core A\n⚡ 被打錯' } },
    { c: '缺點：全域毛刺可能讓兩份<b>錯得一樣</b>。所以兩份要用不同編碼或錯開時間（時間冗餘、反相資料），再加上感測器。', on: ['cm'], set: { a: 'AES Core A' } },
    { c: '感測器在故障當下就偵測，與 DMR 互補。警報要 fail-secure：<b>零化 + 鎖死</b>，不能只設一個軟體可清的 flag。', bad: ['al'], pk: [['sn>al', 'glitch!', 'a']] }] });

  A('axi', { h: 280, n: {
    m1: [20, 25, 140, 45, 'CPU (Secure)', 'sec'], m2: [20, 105, 140, 45, 'CPU (Linux)', 'ns'], m3: [20, 185, 140, 50, 'DMA\nMaster ID = 5', 'ns'],
    ic: [205, 95, 100, 60, 'Interconnect', 'hw'], fl: [345, 60, 140, 130, 'Slave 前端檢查\nAxPROT[1]\nMaster ID\n位址範圍', 'hw'],
    rg: [520, 40, 100, 50, 'Crypto\n暫存器', 'sec'], er: [520, 160, 100, 50, 'SLVERR\n/ RAZ-WI', 'atk'] },
  e: [['m1', 'ic'], ['m2', 'ic'], ['m3', 'ic'], ['ic', 'fl'], ['fl', 'rg', '放行'], ['fl', 'er', '拒絕']],
  s: [
    { c: 'Crypto IP 的 AXI slave 不能只解碼位址，還要檢查<b>交易屬性</b>。', on: ['fl'] },
    { c: 'Secure CPU 寫金鑰相關暫存器：NS=0 → 放行。', ok: ['rg'], pk: [['m1>ic', 'NS=0', 's'], ['ic>fl', 'NS=0', 's', { dl: 600 }], ['fl>rg', 'W', 's', { dl: 1200 }]] },
    { c: 'Linux 寫同一個位址：NS=1 → 依政策回 SLVERR（方便除錯）或 RAZ/WI（不透露暫存器存在）。', bad: ['er'], pk: [['m2>ic', 'NS=1', 'd'], ['ic>fl', 'NS=1', 'd', { dl: 600 }], ['fl>er', '✗', 'a', { dl: 1200 }]] },
    { c: 'Master ID 過濾：只允許指定 master（例如 Secure DMA）碰資料埠，其他 master 一律拒絕。', bad: ['er'], pk: [['m3>ic', 'ID=5', 'd'], ['ic>fl', 'ID=5', 'd', { dl: 600 }], ['fl>er', '✗', 'a', { dl: 1200 }]] },
    { c: '硬體細節：讀、寫通道（AR / AW）<b>各自檢查</b>；burst 跨 Secure / NS 邊界整筆拒絕；被拒的寫入<b>不能有任何副作用</b>（不能先寫了一半）。', on: ['fl'] },
    { c: '錯誤回應本身也會洩漏：「存在但被拒」vs「不存在」。對未授權者一律回同一種回應最安全。', on: ['er'] }] });

  A('lock', { h: 290, n: {
    sw: [20, 115, 110, 55, '軟體', 'ns'], cf: [200, 25, 170, 55, 'CFG 暫存器\nKEY_SEL = 2', 'hw'], lk: [200, 125, 170, 50, 'LOCK bit = 0', 'key'],
    rs: [200, 220, 170, 50, 'SW_RESET', 'plain'], por: [450, 220, 170, 50, 'POR（上電重置）', 'sec'], nt: [450, 25, 170, 55, '鎖住後：\n寫入一律忽略', 'plain'] },
  e: [['sw', 'cf', 'write'], ['sw', 'lk', 'set'], ['sw', 'rs'], ['lk', 'cf', 'gate', { lo: [24, 0] }], ['rs', 'lk', 'clear?', { lo: [30, 0] }], ['por', 'lk', 'clear', { lo: [10, -10] }], ['cf', 'nt', '', { dash: 1 }]],
  s: [
    { c: '開機時 Secure FW 先把組態設好。', on: ['cf'], pk: [['sw>cf', 'KEY_SEL=2', 'd']] },
    { c: '接著寫 LOCK=1。LOCK 是 <b>write-once / sticky</b>：只能 0→1。', on: ['lk'], pk: [['sw>lk', 'LOCK=1', 'd']], set: { lk: 'LOCK bit = 1' } },
    { c: '之後任何人（包括被攻破的 Secure 軟體）想改 CFG，都被硬體忽略。', on: ['nt'], pk: [['sw>cf', 'KEY_SEL=0', 'a', { stop: 0.7 }]] },
    { c: '陷阱：SW_RESET 把整個 IP 連同 LOCK 一起清掉 → 攻擊者先觸發軟體重置再改設定，<b>鎖形同虛設</b>。', bad: ['lk', 'rs>lk'], pk: [['sw>rs', 'reset', 'a'], ['rs>lk', 'clear', 'a', { dl: 700 }]], set: { lk: 'LOCK bit = 0 ！' } },
    { c: '正解：LOCK 只接 <b>POR</b>（或 lifecycle 重置），不接 SW_RESET。SW_RESET 只清資料路徑，並同時零化金鑰。', ok: ['lk'], pk: [['rs>lk', '無效', 'a', { stop: 0.5 }], ['por>lk', 'only POR', 's', { dl: 600 }]], set: { lk: 'LOCK bit = 1' } }] });

  A('dma', { h: 300, n: {
    dv: [20, 25, 150, 50, 'Linux 驅動', 'ns'], ds: [20, 145, 150, 70, 'DMA Descriptor\n(放在 DRAM)\nsrc / dst / len', 'mem'],
    dm: [245, 100, 140, 60, 'Crypto DMA', 'hw'], ae: [460, 25, 160, 45, 'AES 引擎', 'sec'], sm: [460, 125, 160, 50, 'Secure 記憶體', 'sec'], nm: [460, 225, 160, 50, 'NS 記憶體', 'ns'] },
  e: [['dv', 'ds', 'write'], ['dm', 'ds', 'fetch'], ['dm', 'ae'], ['dm', 'sm'], ['dm', 'nm']],
  s: [
    { c: '驅動在 DRAM 寫好 descriptor，DMA 自己去讀。', on: ['ds'], pk: [['dv>ds', 'src,dst,len', 'd']] },
    { c: 'Crypto DMA 抓 descriptor。危險在於：如果 DMA <b>用自己的 Secure 身分</b>（NS=0）去搬資料……', on: ['dm'], pk: [['dm>ds', 'desc', 'm', { rev: 1 }]], set: { dm: 'Crypto DMA\n(用 NS=0 存取)' } },
    { c: '……NS 軟體只要把 dst 指向 Secure 記憶體，就能借 DMA 之手寫進去——典型的 <b>Confused Deputy</b>。', bad: ['sm'], pk: [['dm>sm', 'NS=0 寫入', 'a']] },
    { c: '正解：DMA 發出的交易繼承<b>發起者</b>的安全屬性；NS 的工作只能碰 NS 記憶體。', ok: ['nm'], pk: [['dm>sm', 'NS=1', 'a', { stop: 0.6 }], ['dm>nm', 'NS=1', 'd', { dl: 400 }]], set: { dm: 'Crypto DMA\n(繼承 NS=1)' } },
    { c: 'Descriptor 放在 DRAM，執行中可被竄改（TOCTOU）→ DMA 要<b>一次讀進內部、鎖存後</b>才驗證與使用。', bad: ['ds'], set: { ds: 'DMA Descriptor\nlen 被偷改' } },
    { c: '工作結束或中止時清除內部 FIFO 與緩衝，避免下一個工作（可能是 NS）讀到上一個 Secure 工作的<b>殘留資料</b>。', on: ['dm'], set: { ds: 'DMA Descriptor\n(放在 DRAM)\nsrc / dst / len', dm: 'Crypto DMA\nFIFO 已清除' } }] });

  A('tzasc', { h: 300, n: {
    bl: [20, 230, 130, 55, 'BL2 開機設定', 'key'], cpu: [20, 105, 130, 55, 'CPU / Masters', 'hw'],
    za: [210, 40, 140, 60, 'TZASC\nDRAM region 表', 'hw'], zp: [210, 175, 140, 60, 'TZPC\n周邊安全屬性', 'hw'],
    ds: [410, 20, 210, 50, 'DRAM Region 1 (Secure)\nOP-TEE', 'sec'], dn: [410, 85, 210, 45, 'DRAM Region 0 (NS)：Linux', 'ns'],
    ua: [410, 180, 95, 50, 'UART\n(NS)', 'ns'], cr: [525, 180, 95, 50, 'Crypto IP\n(Secure)', 'sec'] },
  e: [['bl', 'za', '設定', { lo: [-14, 0] }], ['bl', 'zp', '設定'], ['cpu', 'za'], ['cpu', 'zp'], ['za', 'ds'], ['za', 'dn'], ['zp', 'ua'], ['zp', 'cr']],
  s: [
    { c: '開機早期由 Secure FW 設定：<b>TZASC</b> 把 DRAM 切成多個 region，<b>TZPC</b> 決定每個周邊是 Secure 還是 NS。', on: ['bl'], pk: [['bl>za', 'regions', 'k'], ['bl>zp', 'S / NS', 'k']] },
    { c: '設完立刻<b>上鎖</b>（lockdown），之後連 Secure 軟體出 bug 都改不動。', on: ['za', 'zp'], set: { bl: 'BL2 設定完成\n已上鎖' } },
    { c: 'Linux 存取 NS region：放行。', ok: ['dn'], pk: [['cpu>za', 'NS=1', 'd'], ['za>dn', 'NS=1', 'd', { dl: 600 }]] },
    { c: 'Linux 存取 OP-TEE 所在的 Secure region：TZASC 擋下並回錯誤 / 發中斷。', bad: ['ds'], pk: [['cpu>za', 'NS=1', 'd'], ['za>ds', '✗', 'a', { dl: 600, stop: 0.6 }]] },
    { c: 'TZPC 把 Crypto IP 設成 Secure 周邊，NS 交易進不去。IP 自己的 slave 檢查是第二道防線——<b>縱深防禦</b>。', bad: ['cr'], pk: [['cpu>zp', 'NS=1', 'd'], ['zp>cr', '✗', 'a', { dl: 600, stop: 0.6 }]] }] });

  A('dft', { h: 290, n: {
    t: [20, 115, 130, 55, '測試機 / JTAG', 'atk'], lc: [205, 20, 150, 50, 'Lifecycle 狀態', 'key'], gt: [205, 115, 150, 60, '測試存取閘\n(依狀態 + 認證)', 'hw'],
    sc: [420, 25, 200, 55, 'Scan Chain\n(含金鑰暫存器)', 'key'], zr: [420, 120, 200, 50, '切換前先零化', 'sec'], db: [420, 215, 200, 50, 'Debug Port (CPU)', 'ns'] },
  e: [['t', 'gt'], ['lc', 'gt'], ['gt', 'sc'], ['gt', 'zr'], ['gt', 'db']],
  s: [
    { c: 'Scan 把所有正反器串成移位暫存器，測試機可以<b>移入 / 移出全部狀態</b>——包含金鑰暫存器。這是天生的後門。', on: ['sc'] },
    { c: '工廠測試階段需要 scan，而此時晶片裡還沒有秘密。', ok: ['sc'], pk: [['t>gt', 'scan_en', 'h'], ['gt>sc', 'shift', 'h', { dl: 700 }]], set: { lc: 'Lifecycle：TEST' } },
    { c: '出貨後 lifecycle 進 PROD，硬體閘門關閉 scan 與 JTAG。', bad: ['gt>sc'], pk: [['t>gt', 'scan_en', 'a'], ['gt>sc', '✗', 'a', { dl: 700, stop: 0.6 }]], set: { lc: 'Lifecycle：PROD' } },
    { c: '就算能進測試模式（例如 RMA 退貨分析），硬體也要在<b>切換瞬間先零化</b>金鑰暫存器，並讓 OTP 秘密不可讀。', ok: ['zr'], pk: [['gt>zr', 'zeroize', 's']], set: { lc: 'Lifecycle：RMA' } },
    { c: 'Debug 埠用挑戰-回應認證開啟，且預設只開 NS debug；Secure debug 需要更高權限。', on: ['db'], pk: [['t>gt', 'auth token', 'h'], ['gt>db', 'NS debug', 'd', { dl: 700 }]], set: { lc: 'Lifecycle：PROD' } }] });

  A('rpmb', { h: 260, n: {
    tee: [20, 40, 150, 55, 'TEE\n(持有 RPMB Key)', 'sec'], ree: [240, 40, 150, 55, 'Linux 轉送\n(不可信)', 'ns'],
    em: [460, 25, 160, 85, 'eMMC RPMB\n同一把 Key\n寫入計數器 = 7', 'mem'], at: [240, 180, 150, 55, '攻擊者\n錄下舊封包', 'atk'] },
  e: [['tee', 'ree'], ['ree', 'em'], ['at', 'em', '重放']],
  s: [
    { c: 'RPMB：eMMC 裡的特殊分區，與 TEE 共享一把 HMAC key（產線寫入一次），並有<b>只增不減的寫入計數器</b>。', on: ['em'] },
    { c: 'TEE 寫入時把資料 + 目前計數值一起算 HMAC。Linux 只負責轉送：看得到，改不了。', pk: [['tee>ree', 'data+cnt7+MAC', 's'], ['ree>em', 'data+cnt7+MAC', 'd', { dl: 800 }]] },
    { c: 'eMMC 驗 MAC 與計數值正確 → 寫入並把計數器 +1。', ok: ['em'], set: { em: 'eMMC RPMB\n寫入成功\n寫入計數器 = 8' } },
    { c: '攻擊者重放舊的寫入封包：計數器已是 8，封包裡的 7 對不上 → <b>拒絕</b>。', bad: ['at>em'], pk: [['at>em', 'cnt7（舊）', 'a', { stop: 0.8 }]] },
    { c: '讀取時 TEE 帶 nonce，eMMC 的回應也帶 MAC → Linux 無法拿舊資料冒充。Crypto IP 要提供 HMAC-SHA256，且 RPMB key 最好放在 key slot 不出引擎。', pk: [['tee>ree', 'nonce', 's'], ['ree>em', 'nonce', 'd', { dl: 700 }], ['ree>em', 'data+MAC', 'm', { rev: 1, dl: 1600 }]] }] });

  A('drm', { h: 290, n: {
    cdm: [20, 20, 150, 50, 'Widevine CDM\n(TA)', 'sec'], kl: [220, 20, 140, 50, 'Key Ladder\n→ Key Slot', 'key'],
    net: [20, 120, 150, 50, '加密影片\n(CENC)', 'ns'], de: [220, 120, 140, 50, '解密引擎', 'sec'],
    sb: [405, 115, 110, 60, 'Secure Buffer\n(TZASC 保護)', 'sec'], vd: [545, 115, 80, 60, 'Decoder\n→ 螢幕', 'sec'],
    lx: [405, 225, 110, 50, 'Linux', 'atk'] },
  e: [['net', 'de', '密文'], ['cdm', 'kl', 'license'], ['kl', 'de', 'key'], ['de', 'sb', '明文'], ['sb', 'vd'], ['lx', 'sb']],
  s: [
    { c: '影片在 Linux 這一側從頭到尾都是<b>密文</b>。', pk: [['net>de', 'encrypted', 'd']] },
    { c: 'CDM 在 TEE 裡驗證授權，經 Key Ladder 把 content key 放進 key slot。', on: ['cdm', 'kl'], pk: [['cdm>kl', 'license', 's'], ['kl>de', 'key', 'k', { dl: 700 }]] },
    { c: '解密後的明文<b>直接寫進 Secure Buffer</b>，不回到 NS 記憶體。', on: ['sb'], pk: [['de>sb', 'frame', 's']] },
    { c: 'Decoder 與 Display 是 Secure master，直接讀 Secure Buffer。', ok: ['vd'], pk: [['sb>vd', 'frame', 's']] },
    { c: 'Linux 想截取明文影格：TZASC 擋下。<b>Widevine L1</b> = 解密 + 解碼都在硬體保護路徑內。', bad: ['lx>sb'], pk: [['lx>sb', 'read', 'a', { stop: 0.65 }]] },
    { c: 'HDMI 輸出還要 HDCP。對 Crypto IP 的需求：CTR / CBCS 模式、subsample 加密、高吞吐、<b>輸出只能寫 Secure 位址</b>。', on: ['de'] }] });

  A('att', { h: 290, n: {
    bm: [20, 30, 150, 55, '開機量測\n(Hash 值 / DICE)', 'sec'], ak: [20, 140, 150, 55, '證明私鑰\n(Keybox / 衍生)', 'key'],
    te: [220, 80, 140, 65, 'TEE\n簽署 Quote', 'sec'], sv: [430, 80, 190, 65, '驗證伺服器\n(製造商憑證鏈)', 'hw'],
    ok: [430, 215, 90, 50, '放行', 'sec'], no: [530, 215, 90, 50, '拒絕', 'atk'] },
  e: [['bm', 'te'], ['ak', 'te'], ['te', 'sv', '經 Linux 轉送', { bend: -28 }], ['sv', 'te', '', { bend: -28 }], ['sv', 'ok'], ['sv', 'no']],
  s: [
    { c: '伺服器先送一個隨機 <b>nonce</b>（防止重放舊報告）。', on: ['sv'], pk: [['sv>te', 'nonce', 'h']] },
    { c: 'TEE 收集開機量測值，用<b>只在 TEE 內可用</b>的證明私鑰簽署（量測 + nonce）。', on: ['te'], pk: [['bm>te', 'hashes', 'm'], ['ak>te', 'sign', 'k']] },
    { c: '簽好的 Quote 經 Linux 轉送給伺服器——Linux 改不了內容。', pk: [['te>sv', 'Quote', 's']] },
    { c: '伺服器用製造商憑證鏈驗簽，比對量測值是否為已知良好版本 → 放行（例如發 DRM 授權）。', ok: ['ok'], pk: [['sv>ok', '✓', 's']] },
    { c: '韌體被改 → 量測值不同 → 拒絕。這也是為何證明私鑰必須硬體保護：<b>私鑰外流 = 任何人都能偽造好看的報告</b>。', bad: ['bm', 'no'], pk: [['sv>no', '✗', 'a']], set: { bm: '開機量測\n(韌體被改過)' } }] });
})();
// ================= 硬體安全：介面 =================
(() => {
  const root = document.getElementById('hsRoot');
  if (!root || !window.HSL || !HSL.TOPICS) return;
  const T = HSL.TOPICS;
  const SECS = [['ov', '總覽'], ['c1', '1. TrustZone 核心架構'], ['c2', '2. Root of Trust 與安全啟動'], ['c3', '3. Crypto IP 核心微架構'], ['c4', '4. 側通道與故障防護'], ['c5', '5. SoC 匯流排、DMA 與除錯'], ['c6', '6. TEE 與系統軟體'], ['c7', '7. 安全應用場景'], ['c8', '8. 認證與 IP 驗證']];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $q = id => document.getElementById(id);

  // ---------- 簡易標記 ----------
  const BT = s => String(s).replace(/§/g, '\x60');   // § 代表反引號（原始內容不能直接放反引號）
  const inline = s => esc(BT(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/«(.+?)»/g, '<code>$1</code>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  function md(src) {
    const L = String(src).replace(/^\n+|\s+$/g, '').split('\n'), out = []; let i = 0;
    const take = re => { const a = []; while (i < L.length && re.test(L[i])) a.push(L[i++].replace(re, '')); return a; };
    while (i < L.length) {
      const s = L[i];
      if (!s.trim()) { i++; continue; }
      if (/^## /.test(s)) { out.push('<h3>' + inline(s.slice(3)) + '</h3>'); i++; continue; }
      if (/^= /.test(s)) { out.push('<div class="hs-one">' + take(/^= /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^> /.test(s)) { out.push('<div class="hs-tip">' + take(/^> /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^! /.test(s)) { out.push('<div class="hs-warn">' + take(/^! /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^\s*- /.test(s)) { out.push('<ul>' + take(/^\s*- /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>'); continue; }
      if (/^\d+\. /.test(s)) { out.push('<ol>' + take(/^\d+\. /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ol>'); continue; }
      if (/^\|/.test(s)) {
        // 以「 | 」分欄，但 «...» 內的 | 不分欄
        const split = r => { const cells = []; let cur = '', inCode = false; const t = r.replace(/^\|\s?|\s?\|\s*$/g, ''); for (let k = 0; k < t.length; k++) { const ch = t[k]; if (ch === '«') inCode = true; if (ch === '»') inCode = false; if (!inCode && t.startsWith(' | ', k)) { cells.push(cur); cur = ''; k += 2; continue; } cur += ch; } cells.push(cur); return cells.map(c => c.trim()); };
        const rows = take(/^(?=\|)/).map(split);
        out.push('<div class="hs-tblw"><table class="hs-t"><tr>' + rows[0].map(c => '<th>' + inline(c) + '</th>').join('') + '</tr>' + rows.slice(1).map(r => '<tr>' + r.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</table></div>'); continue;
      }
      const p = []; while (i < L.length && L[i].trim() && !/^(## |= |> |! |\s*- |\d+\. |\|)/.test(L[i])) p.push(L[i++]);
      out.push('<p>' + p.map(inline).join('<br>') + '</p>');
    }
    return out.join('');
  }

  // ---------- 程式碼上色（sh / py） ----------
  const PYKW = new Set('False None True and as assert break class continue def del elif else except finally for from global if import in is lambda not or pass raise return try while with yield'.split(' '));
  const SHKW = new Set('if then else endif foreach end while set setenv unsetenv alias unalias source echo printf cd exit'.split(' '));
  const SVKW = new Set('module endmodule input output inout logic wire reg assign always always_ff always_comb begin end if else case unique endcase default for genvar generate endgenerate localparam parameter typedef enum struct packed function endfunction automatic return int posedge negedge or and not property endproperty assert cover assume disable iff inside class extends endclass task endtask virtual'.split(' '));
  const CKW = new Set('int char void return if else for while do struct sizeof const unsigned static include define'.split(' '));
  function hl(code, lang) {
    code = BT(code);
    if (lang === 'txt') return esc(code);
    let re, kw;
    if (lang === 'py') { re = /(#[^\n]*)|("""[\s\S]*?"""|[rfb]?"(?:\\.|[^"\\\n])*"|[rfb]?'(?:\\.|[^'\\\n])*')|(\b\d+\b)|([A-Za-z_]\w*)/g; kw = PYKW; }
    else { re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*")|(\b\d*'[sS]?[bodhBODH][0-9a-fA-F_xXzZ?]+|\b0[xX][0-9a-fA-F]+\b|\b\d+\b)|([A-Za-z_$][\w$]*)/g; kw = lang === 'c' ? CKW : SVKW; }
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index)); last = re.lastIndex;
      const t = esc(m[0]);
      if (m[1]) out += '<i class="hc">' + t + '</i>';
      else if (m[2]) out += '<i class="hs">' + t + '</i>';
      else if (m[3]) out += '<i class="hn">' + t + '</i>';
      else if (kw.has(m[4])) out += '<i class="hk">' + t + '</i>';
      else if (/^\$/.test(m[4])) out += '<i class="hp">' + t + '</i>';
      else out += t;
    }
    return out + esc(code.slice(last));
  }
  function codeBox(title, code, lang) {
    const w = document.createElement('div'); w.className = 'hs-cb';
    w.innerHTML = `<div class="hs-cbh"><span>${esc(title)}</span><span class="hs-lang">${{ sv: 'SystemVerilog', c: 'C', py: 'Python', txt: '文字' }[lang] || ''}</span><span style="flex:1"></span><button type="button" class="b sm">複製</button></div><pre class="hs-code">${hl(code, lang)}</pre>`;
    const b = w.querySelector('button');
    b.addEventListener('click', () => {
      const done = () => { b.textContent = '已複製'; setTimeout(() => (b.textContent = '複製'), 1200); };
      if (navigator.clipboard) navigator.clipboard.writeText(BT(code)).then(done, () => {});
      else { const ta = document.createElement('textarea'); ta.value = BT(code); document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); }
    });
    return w;
  }

    // ---------- 共用小工具 ----------
  const rnd = n => Math.floor(Math.random() * n);
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const HW8 = Array.from({ length: 256 }, (_, x) => { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; });
  const popc = x => { let c = 0; while (x) { c += x & 1; x >>>= 1; } return c; };
  // AES S-box 與反 S-box（由 GF(2^8) 計算產生）
  const SBOX = (() => {
    const s = new Array(256); let p = 1, q = 1;
    do {
      p = p ^ ((p << 1) & 0xff) ^ (p & 0x80 ? 0x1b : 0);
      q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 0xff; if (q & 0x80) q ^= 0x09;
      const x = q ^ ((q << 1 | q >> 7) & 0xff) ^ ((q << 2 | q >> 6) & 0xff) ^ ((q << 3 | q >> 5) & 0xff) ^ ((q << 4 | q >> 4) & 0xff);
      s[p] = (x ^ 0x63) & 0xff;
    } while (p !== 1);
    s[0] = 0x63; return s;
  })();
  const INV = (() => { const r = new Array(256); SBOX.forEach((v, i) => (r[v] = i)); return r; })();
  // 簡易 SVG 折線 / 長條
  function svgLine(series, o) {
    const W = o.w || 640, Hh = o.h || 200, P = 34, ymin = o.ymin, ymax = o.ymax;
    const X = i => P + i * (W - P - 8) / Math.max(1, (series[0].pts.length - 1)), Y = v => Hh - 22 - (Math.min(ymax, Math.max(ymin, v)) - ymin) / (ymax - ymin) * (Hh - 34);
    let s = `<svg class="hs-svg" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" role="img" aria-label="${esc(o.label || '')}">`;
    (o.hl || []).forEach(v => { s += `<line x1="${P}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" class="hs-thr"/>`; });
    s += `<line x1="${P}" x2="${W - 8}" y1="${Y(Math.max(ymin, 0))}" y2="${Y(Math.max(ymin, 0))}" class="hs-axis"/>`;
    [ymin, (ymin + ymax) / 2, ymax].forEach(v => { s += `<text x="${P - 4}" y="${Y(v) + 4}" class="hs-tick" text-anchor="end">${+v.toFixed(2)}</text>`; });
    series.forEach(sr => { s += `<polyline fill="none" stroke="${sr.c}" stroke-width="${sr.w || 1.6}" points="${sr.pts.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ')}"/>`; });
    if (o.xl) s += `<text x="${W / 2}" y="${Hh - 4}" class="hs-tick" text-anchor="middle">${esc(o.xl)}</text>`;
    return s + '</svg>';
  }
  function svgBars(vals, o) {
    const W = o.w || 640, Hh = o.h || 160, n = vals.length, bw = (W - 10) / n, mx = o.max || Math.max(...vals, 1e-9);
    let s = `<svg class="hs-svg" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" role="img" aria-label="${esc(o.label || '')}">`;
    if (o.thr != null) { const y = Hh - 16 - o.thr / mx * (Hh - 24); s += `<line x1="5" x2="${W - 5}" y1="${y}" y2="${y}" class="hs-thr"/>`; }
    vals.forEach((v, i) => { const h = Math.max(1, v / mx * (Hh - 24)); s += `<rect x="${(5 + i * bw).toFixed(1)}" y="${(Hh - 16 - h).toFixed(1)}" width="${Math.max(1, bw - (n > 64 ? 0.3 : 2)).toFixed(1)}" height="${h.toFixed(1)}" fill="${(o.color && o.color(i, v)) || 'var(--muted)'}"/>`; });
    if (o.xl) s += `<text x="${W / 2}" y="${Hh - 3}" class="hs-tick" text-anchor="middle">${esc(o.xl)}</text>`;
    return s + '</svg>';
  }
  const C_ACC = 'var(--accent)', C_ERR = 'var(--err)', C_OK = 'var(--ok)';

  // ---------- 互動：Lifecycle 編碼距離 ----------
  function lchamDemo(el) {
    const GOOD = 'TEST 0x00F0\nPROV 0x0FF0\nPROD 0xFFF0\nRMA 0xFFFF', BAD = 'TEST 0x0000\nPROD 0x0001';
    el.innerHTML = `<p class="hs-st">每行一個狀態：名稱與 16 進位編碼（OTP 只能 0 → 1）。</p>
<div class="hs-row"><textarea id="lhT" rows="5" style="flex:1;min-width:220px;font-family:var(--mono)">${GOOD}</textarea>
<div style="display:flex;flex-direction:column;gap:6px"><button type="button" class="b sm" id="lhG">載入：高漢明距離範例</button><button type="button" class="b sm" id="lhB">載入：單 bit 範例（危險）</button></div></div><div id="lhO"></div>`;
    const up = () => {
      const st = $q('lhT').value.split('\n').map(l => l.trim().split(/\s+/)).filter(a => a.length >= 2 && /^(0x)?[0-9a-f]+$/i.test(a[1])).map(([n, v]) => [n, parseInt(v, 16) >>> 0]);
      if (st.length < 2) { $q('lhO').innerHTML = '<p class="hs-st">至少需要兩個狀態</p>'; return; }
      let minD = 99;
      const rows = st.map(([n, a], i) => `<tr><th>${esc(n)}</th>${st.map(([m, b], j) => { if (i === j) return '<td>—</td>'; const d = popc(a ^ b); minD = Math.min(minD, d); const fwd = (a & ~b) === 0; return `<td class="${d < 3 ? 'bad' : ''}">${d}<br><small>${fwd ? '可 0→1 到達' : '需 1→0（OTP 做不到）'}</small></td>`; }).join('')}</tr>`).join('');
      const one = st.map(([n, a]) => { let flips = 0; for (let b = 0; b < 32; b++) { const x = (a ^ (1 << b)) >>> 0; if (st.some(([, v]) => v === x)) flips++; } return [n, flips]; });
      $q('lhO').innerHTML = `<div class="hs-tblw"><table class="hs-t hs-mx"><tr><th>從 ＼ 到</th>${st.map(([n]) => `<th>${esc(n)}</th>`).join('')}</tr>${rows}</table></div>
<div class="${minD >= 3 ? 'hs-tip' : 'hs-warn'}">最小漢明距離 <b>${minD}</b>。${one.some(x => x[1]) ? `單一 bit 翻轉就能從 ${one.filter(x => x[1]).map(x => esc(x[0])).join('、')} 變成另一個合法狀態——故障注入的目標。` : '任何單一 bit 翻轉都不會變成另一個合法狀態，會被解碼成 INVALID。'} ${minD >= 4 ? '距離 ≥ 4：可偵測最多 3 個 bit 錯誤。' : ''}</div>
<p class="hs-st">表中「需 1→0」代表 OTP 物理上無法往回走，這就是「從安全狀態退回不安全狀態」必須做不到的設計方式。</p>`;
    };
    $q('lhG').onclick = () => { $q('lhT').value = GOOD; up(); }; $q('lhB').onclick = () => { $q('lhT').value = BAD; up(); };
    $q('lhT').addEventListener('input', up); up();
  }

  // ---------- 互動：TRNG 健康測試 ----------
  function critBinom(W, p, alpha) {      // 最小 k 使 CDF(k) >= 1 - alpha
    let lp = W * Math.log(1 - p), cdf = 0;
    for (let k = 0; k <= W; k++) { if (k > 0) lp += Math.log((W - k + 1) / k) + Math.log(p / (1 - p)); cdf += Math.exp(lp); if (cdf >= 1 - alpha) return k; }
    return W;
  }
  function trngDemo(el) {
    el.innerHTML = `<div class="hs-row"><label>估計熵 H <select id="tgH"><option value="1">1.0</option><option value="0.8">0.8</option><option value="0.5">0.5</option></select></label>
<label>偏差 P(1) <input type="range" id="tgP" min="0.3" max="0.7" step="0.01" value="0.5"><b id="tgPv"></b></label>
<label>故障 <select id="tgF"><option value="none">正常</option><option value="stuck">樣本 6000 起卡在 1</option><option value="lock">樣本 6000 起注入鎖定（週期性 + 少量抖動）</option><option value="cold">低溫：抖動下降（強偏差）</option></select></label>
<button type="button" class="b sm pri" id="tgGo">重新產生 20000 個樣本</button></div>
<div id="tgO"></div>`;
    const run = () => {
      const Hh = +$q('tgH').value, p = +$q('tgP').value, f = $q('tgF').value; $q('tgPv').textContent = p.toFixed(2);
      const RCT_C = 1 + Math.ceil(20 / Hh), W = 1024, APT_C = 1 + critBinom(W, Math.pow(2, -Hh), Math.pow(2, -20));
      const N = 20000, bits = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        let pp = p; if (f === 'cold') pp = 0.78;
        let b = Math.random() < pp ? 1 : 0;
        if (i >= 6000 && f === 'stuck') b = 1;
        if (i >= 6000 && f === 'lock') b = (i % 6 < 3 ? 1 : 0) ^ (Math.random() < 0.02 ? 1 : 0);
        bits[i] = b;
      }
      let run1 = 1, rctFirst = -1, rctMax = 1; for (let i = 1; i < N; i++) { run1 = bits[i] === bits[i - 1] ? run1 + 1 : 1; rctMax = Math.max(rctMax, run1); if (run1 >= RCT_C && rctFirst < 0) rctFirst = i; }
      const apt = [], aptFail = []; for (let w = 0; w + W <= N; w += W) { const ref = bits[w]; let c = 0; for (let i = w; i < w + W; i++) c += bits[i] === ref; apt.push(c); aptFail.push(c >= APT_C); }
      const firstApt = aptFail.indexOf(true);
      const strip = Array.from(bits.slice(5600, 6400)).map(b => b ? '█' : '·').join('');
      $q('tgO').innerHTML = `<div class="hs-stats"><span>RCT 門檻 C = <b>${RCT_C}</b></span><span>APT 視窗 W = 1024，門檻 C = <b>${APT_C}</b></span><span>最長連續 <b>${rctMax}</b></span></div>
<h4 class="hs-mini">APT：每個視窗中「第一個樣本值」出現次數（紅線為門檻）</h4>
${svgBars(apt, { h: 150, max: W, thr: APT_C, color: (i, v) => v >= APT_C ? C_ERR : C_ACC, label: 'APT 計數', xl: '視窗編號（每個 1024 樣本）' })}
<div class="${rctFirst >= 0 || firstApt >= 0 ? 'hs-warn' : 'hs-tip'}">${rctFirst >= 0 ? `RCT 在第 <b>${rctFirst}</b> 個樣本觸發。` : 'RCT 未觸發。'} ${firstApt >= 0 ? `APT 在第 <b>${firstApt}</b> 個視窗觸發。` : 'APT 未觸發。'} ${rctFirst >= 0 || firstApt >= 0 ? '→ 硬體應停止輸出、清除 DRBG 狀態並通知 Secure 端。' : '熵源看起來健康（健康測試只抓明顯失效，不等於證明熵足夠）。'}</div>
<h4 class="hs-mini">原始位元（樣本 5600~6400，故障從 6000 開始）</h4><div class="hs-bits">${strip}</div>
<p class="hs-st">注意「注入鎖定」：輸出仍然 0 / 1 各半、看起來均勻，APT 不一定抓得到；RCT 只在連續相同值過長時觸發。這就是為什麼除了 SP 800-90B 的必要測試，設計上還要防止鎖定（不同長度的 RO、獨立電源濾波），並在認證時提交熵源的實際評估。</p>`;
    };
    $q('tgGo').onclick = run; el.querySelectorAll('select,input').forEach(x => x.addEventListener('change', run)); $q('tgP').addEventListener('input', run); run();
  }

  // ---------- 互動：時序攻擊（tag 比對） ----------
  function timingDemo(el) {
    el.innerHTML = `<div class="hs-row"><label>比對方式 <select id="tmM"><option value="early">逐 byte 比較，第一個不同就結束（危險）</option><option value="ct">128 bit 一次比較（常數時間）</option></select></label>
<label>量測雜訊（cycle） <select id="tmN"><option value="0">0</option><option value="0.4">±0.4</option><option value="1">±1（需多次平均）</option></select></label>
<button type="button" class="b sm pri" id="tmGo">開始攻擊</button></div>
<div class="hs-stats" id="tmS"></div><div id="tmC"></div><div id="tmO"></div>`;
    let timer = null;
    const hex = a => a.map(x => x.toString(16).padStart(2, '0')).join(' ');
    $q('tmGo').onclick = () => {
      clearInterval(timer);
      const mode = $q('tmM').value, noise = +$q('tmN').value, reps = noise >= 1 ? 16 : noise ? 4 : 1;
      const secret = Array.from({ length: 16 }, () => rnd(256)), known = [];
      let tries = 0;
      const cycles = g => {               // 硬體回應 cycle 數
        if (mode === 'ct') return 20;
        let i = 0; while (i < 16 && g[i] === secret[i]) i++;
        return 4 + i;               // 比到第幾個 byte 才結束
      };
      timer = setInterval(() => {
        if (!document.body.contains(el)) { clearInterval(timer); return; }
        const pos = known.length; if (pos >= 16) { clearInterval(timer); return; }
        const t = new Array(256).fill(0);
        for (let g = 0; g < 256; g++) {
          const guess = known.concat([g], new Array(15 - pos).fill(0));
          for (let r = 0; r < reps; r++) t[g] += cycles(guess) + (noise ? (Math.random() * 2 - 1) * noise : 0);
          tries += reps; t[g] /= reps;
        }
        const best = t.indexOf(Math.max(...t)); known.push(best);
        const right = known.filter((v, i) => v === secret[i]).length;
        $q('tmS').innerHTML = `<span>猜測次數 <b>${tries.toLocaleString()}</b></span><span>已猜 <b>${known.length}</b> / 16 byte</span><span>正確 <b>${right}</b></span><span>暴力破解需要約 <b>2^128</b> 次</span>`;
        $q('tmC').innerHTML = `<h4 class="hs-mini">第 ${pos} 個 byte：256 個猜測的平均回應 cycle 數</h4>` + svgBars(t, { h: 120, color: i => i === secret[pos] ? C_ERR : C_ACC, label: 'cycle 數', xl: '猜測值 0x00 ~ 0xFF（紅色是正確值）' });
        $q('tmO').innerHTML = `<div class="hs-code-line">真正的 tag：${hex(secret)}<br>攻擊者猜到：${hex(known.map((v, i) => v))}${'<span class="hs-dim"> ??</span>'.repeat(16 - known.length)}</div>` +
          (known.length === 16 ? (mode === 'early' ? `<div class="hs-warn">只用約 ${tries.toLocaleString()} 次查詢就猜出 ${right} / 16 個 byte${right === 16 ? '，偽造出正確的 tag' : '（雜訊太大時可增加重複量測次數）'}——AES-GCM 的完整性保護被時序洩漏瓦解。</div>` : `<div class="hs-tip">常數時間比較：每個猜測的回應時間都一樣，攻擊者猜到的只是隨機值（正確 ${right} / 16，與亂猜相同）。</div>`) : '');
      }, 260);
    };
    $q('tmGo').click();
  }

  // ---------- 互動：CPA 攻擊硬體 AES 最後一輪 ----------
  function cpaDemo(el) {
    el.innerHTML = `<div class="hs-row"><label>正確 key byte（k10[0]） <input id="cpK" value="0x3C" style="width:5em"></label>
<label>雜訊 σ <select id="cpS"><option value="1">1（實驗室探針）</option><option value="2" selected>2</option><option value="4">4（整顆晶片電源）</option><option value="8">8（有隱藏對策）</option></select></label>
<label>波形數 <select id="cpN"><option>100</option><option>300</option><option selected>1000</option><option>3000</option><option>10000</option></select></label>
<button type="button" class="b sm pri" id="cpGo">重新量測並攻擊</button></div><div id="cpO"></div>`;
    const run = () => {
      const k = parseInt($q('cpK').value, 16) & 0xff, sig = +$q('cpS').value, N = +$q('cpN').value;
      const ct = new Uint8Array(N), tr = new Float64Array(N);
      for (let i = 0; i < N; i++) { const c = rnd(256); ct[i] = c; const prev = INV[c ^ k]; tr[i] = HW8[prev ^ c] + 8 + sig * gauss() + 2 * gauss(); /* 2*gauss：其他 15 個 byte 的演算法雜訊 */ }
      const corrAt = n => { let mt = 0; for (let i = 0; i < n; i++) mt += tr[i]; mt /= n; let st = 0; for (let i = 0; i < n; i++) st += (tr[i] - mt) ** 2;
        const out = new Float64Array(256); for (let g = 0; g < 256; g++) { let mh = 0; const h = new Float64Array(n); for (let i = 0; i < n; i++) { h[i] = HW8[INV[ct[i] ^ g] ^ ct[i]]; mh += h[i]; } mh /= n; let sh = 0, sx = 0; for (let i = 0; i < n; i++) { const a = h[i] - mh; sh += a * a; sx += a * (tr[i] - mt); } out[g] = Math.abs(sx / Math.sqrt(sh * st + 1e-12)); } return out; };
      const c = corrAt(N), best = c.indexOf(Math.max(...c)), rank = 1 + Array.from(c).filter(v => v > c[k]).length;
      const cps = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].filter(x => x <= N), ranks = cps.map(n => { const cc = corrAt(n); return 1 + Array.from(cc).filter(v => v > cc[k]).length; });
      const need = cps.find((n, i) => ranks.slice(i).every(r => r === 1));
      $q('cpO').innerHTML = `<h4 class="hs-mini">256 個金鑰猜測的 |相關係數|（紅色為正確值 0x${k.toString(16).padStart(2, '0')}）</h4>
${svgBars(Array.from(c), { h: 140, color: i => i === k ? C_ERR : C_ACC, label: '相關係數', xl: '猜測 0x00 ~ 0xFF' })}
<div class="${best === k ? 'hs-warn' : 'hs-tip'}">${best === k ? `攻擊成功：最高相關的猜測就是正確的 key byte 0x${best.toString(16).padStart(2, '0')}（|ρ| = ${c[best].toFixed(3)}）。對 16 個 byte 各做一次，就得到完整的第 10 輪金鑰，再反推 AES 原始金鑰。` : `目前 ${N} 條波形還不夠：正確值排名第 ${rank}。增加波形數試試看。`}</div>
<div class="hs-tblw"><table class="hs-t"><tr><th>波形數</th>${cps.map(n => `<th>${n}</th>`).join('')}</tr><tr><td>正確 key 的排名</td>${ranks.map(r => `<td class="${r === 1 ? 'good' : ''}">${r}</td>`).join('')}</tr></table></div>
<p class="hs-st">${need ? `約 ${need} 條波形後正確值穩定排第 1。` : ''}模型：輪迭代硬體 AES，state register 從第 9 輪結果被覆寫成密文，洩漏 = HD(InvSbox(c ⊕ k), c) + 雜訊；雜訊包含量測雜訊 σ 與同時翻轉的其他 15 個 byte。雜訊加倍，需要的波形數約變 4 倍（∝ 1/ρ²）。</p>`;
    };
    $q('cpGo').onclick = run; el.querySelectorAll('select').forEach(x => x.addEventListener('change', run)); $q('cpK').addEventListener('change', run); run();
  }

  // ---------- 互動：TVLA ----------
  function tvlaDemo(el) {
    el.innerHTML = `<div class="hs-row"><label>設計 <select id="tvD"><option value="plain">無防護</option><option value="mask">一階遮罩（理想，無 glitch）</option><option value="glitch">一階遮罩 + 組合邏輯 glitch</option></select></label>
<label>檢定 <select id="tvO"><option value="1">一階 t-test</option><option value="2">二階（中心化乘積）</option></select></label>
<label>波形數 <select id="tvN"><option>2000</option><option selected>10000</option><option>40000</option></select></label>
<button type="button" class="b sm pri" id="tvGo">重新模擬</button></div><div id="tvO2"></div>`;
    const run = () => {
      const D = $q('tvD').value, ord = +$q('tvO').value, N = +$q('tvN').value, T = 40, key = 0x2B, p0 = 0x00;
      const sum = [[new Float64Array(T), new Float64Array(T)], [new Float64Array(T), new Float64Array(T)]], cnt = [0, 0], tr = [[], []];
      for (let n = 0; n < N; n++) {
        const g = n & 1, p = g ? rnd(256) : p0, x = SBOX[p ^ key], m = rnd(256), t = new Float64Array(T);
        for (let i = 0; i < T; i++) t[i] = 2 * gauss();
        if (D === 'plain') { t[15] += HW8[x]; t[16] += HW8[x] * 0.6; }
        else { t[15] += HW8[x ^ m]; t[22] += HW8[m]; if (D === 'glitch') t[15] += 0.35 * HW8[x]; }
        tr[g].push(t);
      }
      // 二階：把 15 與 22 兩點中心化後相乘，放到第 15 個位置；其他點維持一階
      const stat = traces => { const n = traces.length, mu = new Float64Array(T); traces.forEach(t => t.forEach((v, i) => (mu[i] += v / n))); return mu; };
      let A = tr[0], B = tr[1];
      if (ord === 2) {
        const mA = stat(A), mB = stat(B);
        const tf = (trs, mu) => trs.map(t => { const u = Float64Array.from(t, (v, i) => (v - mu[i]) ** 2); u[15] = (t[15] - mu[15]) * (t[22] - mu[22]); return u; });
        A = tf(A, mA); B = tf(B, mB);
      }
      const ms = trs => { const n = trs.length, mu = new Float64Array(T), v = new Float64Array(T); trs.forEach(t => t.forEach((x, i) => (mu[i] += x / n))); trs.forEach(t => t.forEach((x, i) => (v[i] += (x - mu[i]) ** 2 / (n - 1)))); return [mu, v, n]; };
      const [ma, va, na] = ms(A), [mb, vb, nb] = ms(B), tv = Array.from({ length: T }, (_, i) => (ma[i] - mb[i]) / Math.sqrt(va[i] / na + vb[i] / nb));
      const mx = Math.max(...tv.map(Math.abs)), leak = mx > 4.5, lim = Math.max(8, Math.ceil(mx + 1));
      $q('tvO2').innerHTML = svgLine([{ pts: tv, c: leak ? 'var(--err)' : 'var(--accent)' }], { ymin: -lim, ymax: lim, hl: [4.5, -4.5], h: 200, label: 't 值', xl: '時間點（第 15 點：S-box 輸出寫入暫存器；第 22 點：遮罩值）' }) +
        `<div class="${leak ? 'hs-warn' : 'hs-tip'}">最大 |t| = <b>${mx.toFixed(1)}</b> ${leak ? '> 4.5：偵測到洩漏。' : '≤ 4.5：在這個波形數下沒有偵測到洩漏。'}</div>
<p class="hs-st">${{ plain: '無防護：S-box 輸出直接寫入暫存器，一階 t-test 立刻超過門檻。', mask: '理想一階遮罩：每個時間點只看到 x ⊕ m 或 m，一階檢定測不到；但切到二階（把兩個時間點相乘）就會出現洩漏——一階遮罩只保證一階安全。', glitch: '有 glitch 的遮罩：組合邏輯在穩定前短暫同時看到兩個份額，產生少量一階洩漏。波形數夠多時一階 t-test 就會超過 4.5——這是 RTL 模擬看不到、必須用 gate-level + SDF 評估的原因。' }[D]}</p>`;
    };
    $q('tvGo').onclick = run; el.querySelectorAll('select').forEach(x => x.addEventListener('change', run)); run();
  }

  // ---------- 互動：Bellcore 攻擊 ----------
  function bellcoreDemo(el) {
    el.innerHTML = `<div class="hs-row"><label>訊息 m <input id="blM" value="123456789" style="width:10em"></label><label>在 s_p 翻轉第 <input id="blB" type="number" min="0" max="16" value="3" style="width:4em"> 個 bit</label>
<label><input type="checkbox" id="blV"> 啟用簽章後驗算（Verify-after-Sign）</label></div><div id="blO"></div>`;
    const mod = (a, n) => ((a % n) + n) % n;
    const pw = (b, e, n) => { let r = 1n; b = mod(b, n); while (e > 0n) { if (e & 1n) r = r * b % n; b = b * b % n; e >>= 1n; } return r; };
    const egcd = (a, b) => { let [r0, r1, s0, s1] = [a, b, 1n, 0n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; } return [r0, s0]; };
    const inv = (a, n) => mod(egcd(mod(a, n), n)[1], n), gcd = (a, b) => { a = a < 0n ? -a : a; while (b) [a, b] = [b, a % b]; return a; };
    const p = 104729n, q = 1299709n, N = p * q, e = 65537n, d = inv(e, (p - 1n) * (q - 1n)), dp = d % (p - 1n), dq = d % (q - 1n), qinv = inv(q, p);
    const up = () => {
      let m; try { m = mod(BigInt($q('blM').value.replace(/\D/g, '') || '1'), N); } catch (er) { m = 1n; }
      const bit = BigInt(Math.max(0, Math.min(16, +$q('blB').value || 0))), ver = $q('blV').checked;
      const crt = (sp, sq) => sq + q * mod(qinv * (sp - sq), p);
      const sp = pw(m, dp, p), sq = pw(m, dq, q), S = crt(sp, sq), spf = sp ^ (1n << bit), Sf = crt(spf, sq);
      const ok = pw(Sf, e, N) === m, g1 = gcd(S - Sf, N), g2 = gcd(mod(pw(Sf, e, N) - m, N), N);
      $q('blO').innerHTML = `<div class="hs-tblw"><table class="hs-t"><tr><th>項目</th><th>值</th></tr>
<tr><td>公開：N = p · q、e</td><td><code>N = ${N}</code>、<code>e = ${e}</code></td></tr>
<tr><td>秘密：p、q（攻擊者不知道）</td><td><code>p = ${p}</code>、<code>q = ${q}</code></td></tr>
<tr><td>正確的 s_p = m^d_p mod p</td><td><code>${sp}</code></td></tr><tr><td>被故障的 s_p′（翻轉 bit ${bit}）</td><td><code>${spf}</code></td></tr>
<tr><td>正確簽章 S</td><td><code>${S}</code></td></tr><tr><td>錯誤簽章 S′</td><td><code>${Sf}</code></td></tr>
<tr><td>S′^e mod N == m ?</td><td>${ok ? '是' : '<b>否：簽章錯誤</b>'}</td></tr></table></div>` +
        (ver ? `<div class="hs-tip">簽章後驗算發現 S′^e ≠ m → 硬體不輸出 S′、觸發 fault_alarm 並零化。攻擊者拿不到錯誤簽章，攻擊失效。</div>`
          : `<div class="hs-warn">攻擊者只用公開資訊與一條錯誤簽章：<br>gcd(S − S′, N) = <b>${g1}</b>（需要另一條正確簽章）<br>gcd(S′^e − m, N) = <b>${g2}</b>（只需要錯誤簽章與 m）<br>${g2 === q ? `= q，N 已被分解：p = N / q = ${N / q}，私鑰 d 隨之算出。` : ''}</div>`) +
        `<p class="hs-st">原理：故障只發生在 mod p 的那一半，所以 S′ 在 mod q 下仍然正確（S′ ≡ S mod q）、在 mod p 下錯誤。S′^e − m 是 q 的倍數但不是 p 的倍數，和 N 取最大公因數就得到 q。實際 RSA-2048 的計算一樣簡單。</p>`;
    };
    el.addEventListener('input', up); el.addEventListener('change', up); up();
  }
  const DEMOS = { lcham: lchamDemo, trng: trngDemo, timing: timingDemo, cpa: cpaDemo, tvla: tvlaDemo, bellcore: bellcoreDemo };
  const DEMO_T = { lcham: '動手玩：Lifecycle 狀態編碼的漢明距離', trng: '動手玩：TRNG 線上健康測試（RCT / APT）', timing: '動手玩：Tag 比對的時序攻擊', cpa: '動手玩：CPA 攻擊硬體 AES 最後一輪', tvla: '動手玩：TVLA 洩漏評估（無防護 vs 遮罩）', bellcore: '動手玩：Bellcore 故障攻擊 RSA-CRT' };

  // ---------- 樣式 ----------
  const css = document.createElement('style');
  css.textContent = `
#hsRoot { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 900px) { #hsRoot { grid-template-columns: minmax(0, 1fr); } .hs-side { display: none !important; } }
.hs-side { position: sticky; top: 12px; max-height: calc(100vh - 24px); overflow-y: auto; padding: 8px !important; gap: 2px !important; }
.hs-side input { margin: 2px 2px 4px; }
.hs-side h4 { margin: 10px 6px 4px; font: 600 0.72rem var(--sans); color: var(--muted); }
.hs-side button { display: block; width: 100%; text-align: left; background: none; border: 0; border-radius: 6px; padding: 6px 8px; font: 0.85rem/1.35 var(--sans); color: var(--fg); cursor: pointer; }
.hs-side button:hover { background: var(--well); }
.hs-side button[aria-current="true"] { background: var(--accent); color: var(--accent-ink); }
.hs-side button[hidden] { display: none; } .hs-vz { margin-left: 4px; font-size: 0.65rem; color: var(--accent); vertical-align: 1px; } .hs-side button[aria-current="true"] .hs-vz { color: inherit; }
.hs-pick { display: none; } @media (max-width: 900px) { .hs-pick { display: block; width: 100%; } }
.hs-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.hs-body { font-size: 0.95rem; line-height: 1.8; gap: 6px !important; }
#hsRoot .hs-body h2 { margin: 0; font: 600 1.25rem/1.4 var(--sans); text-transform: none; letter-spacing: 0; color: var(--fg); } .hs-body .sec { font: 0.75rem var(--sans); color: var(--muted); }
.hs-body h3 { margin: 14px 0 2px; font: 600 1.02rem var(--sans); }
.hs-body p { margin: 0 0 8px; } .hs-body ul, .hs-body ol { margin: 0 0 8px; padding-left: 1.4em; }
.hs-body code, .hs-demo code { font: 0.86em var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; overflow-wrap: anywhere; }
.hs-one { background: var(--well); border: 1px solid var(--line); border-left: 4px solid var(--accent); border-radius: 6px; padding: 10px 14px; margin: 4px 0 10px; }
.hs-tip, .hs-warn { border-radius: 6px; padding: 8px 12px; margin: 8px 0; font-size: 0.9rem; }
.hs-tip { background: var(--ok-bg); border-left: 3px solid var(--ok); } .hs-warn { background: var(--err-bg); border-left: 3px solid var(--err); }
.hs-tblw { overflow-x: auto; margin: 6px 0 10px; }
table.hs-t { border-collapse: collapse; font-size: 0.86rem; min-width: 100%; }
table.hs-t th, table.hs-t td { border: 1px solid var(--line); padding: 4px 8px; text-align: left; vertical-align: top; }
table.hs-t th { background: var(--well); font-weight: 600; white-space: nowrap; }
.hs-sech { margin: 0; font: 600 1rem var(--sans); }
.hs-cb { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.hs-cbh { display: flex; gap: 8px; align-items: center; padding: 6px 8px; background: var(--well); border-bottom: 1px solid var(--line); font: 600 0.85rem var(--sans); }
.hs-lang { font: 0.72rem var(--mono); color: var(--muted); border: 1px solid var(--line); border-radius: 4px; padding: 0 5px; }
.hs-code { margin: 0; padding: 10px 12px; font: 0.82rem/1.55 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; color: var(--fg); background: var(--panel); }
.hs-code i { font-style: normal; } .hs-code i.hc { color: var(--muted); font-style: italic; } .hs-code i.hs { color: #2f8a3c; } .hs-code i.hk { color: #c0408f; font-weight: 600; }
.hs-code i.hn { color: #b5651d; } .hs-code i.hv { color: #b5651d; } .hs-code i.hp { color: #2a6fc9; font-weight: 600; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .hs-code i.hs { color: #7fd38a; } :root:not([data-theme="light"]) .hs-code i.hk { color: #f07ac0; } :root:not([data-theme="light"]) .hs-code i.hn, :root:not([data-theme="light"]) .hs-code i.hv { color: #f0a868; } :root:not([data-theme="light"]) .hs-code i.hp { color: #79b0ff; } }
:root[data-theme="dark"] .hs-code i.hs { color: #7fd38a; } :root[data-theme="dark"] .hs-code i.hk { color: #f07ac0; } :root[data-theme="dark"] .hs-code i.hn, :root[data-theme="dark"] .hs-code i.hv { color: #f0a868; } :root[data-theme="dark"] .hs-code i.hp { color: #79b0ff; }
.hs-demo { gap: 10px !important; }
.hs-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } .hs-row label { display: flex; gap: 6px; align-items: center; font-size: 0.88rem; } .hs-row label[hidden] { display: none; }
.hs-row input { max-width: 100%; }
.hs-st { margin: 0; font-size: 0.84rem; color: var(--muted); }
.hs-spec { font-size: 1.05rem; margin: 4px 0; } .hs-spec code { font-size: 1.05rem !important; padding: 2px 8px !important; }
.hs-tags { display: flex; flex-wrap: wrap; gap: 4px; }
code.hs-copy { cursor: pointer; } code.hs-copy:hover { border-color: var(--accent); } code.hs-copy.ok { background: var(--ok-bg); border-color: var(--ok); }
.hs-body a { color: var(--accent); }
.hs-mini { margin: 6px 0 2px; font: 600 0.88rem var(--sans); }
.hs-stats { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 0.86rem; }
.hs-tk { font: 0.95rem/2.1 var(--mono); word-break: break-all; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; padding: 6px 8px; }
.hs-tk span { border-radius: 3px; padding: 1px 1px; margin-right: 1px; white-space: pre; }
.hs-tk .c0 { background: rgba(107,127,215,.28); } .hs-tk .c1 { background: rgba(58,158,111,.28); } .hs-tk .c2 { background: rgba(201,133,59,.30); }
.hs-tk .c3 { background: rgba(181,83,138,.26); } .hs-tk .c4 { background: rgba(60,160,190,.28); } .hs-tk .c5 { background: rgba(170,160,40,.30); }
.hs-chips { display: flex; flex-wrap: wrap; gap: 4px; max-height: 160px; overflow-y: auto; }
.hs-chips span { font: 0.78rem var(--mono); border: 1px solid var(--line); border-radius: 4px; padding: 1px 6px; background: var(--well); white-space: pre; }
.hs-chips i { color: var(--muted); font-style: normal; }
.hs-bars { display: flex; flex-direction: column; gap: 4px; margin: 4px 0; }
.hs-bar { display: grid; grid-template-columns: 6.5em minmax(60px, 1fr) minmax(0, 1.3fr); gap: 8px; align-items: center; font-size: 0.86rem; }
.hs-bar .w { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hs-bar .tr { height: 14px; background: var(--well); border: 1px solid var(--line); border-radius: 4px; overflow: hidden; }
.hs-bar .tr i { display: block; height: 100%; background: var(--accent); }
.hs-bar.off .tr i { background: var(--muted); opacity: .45; } .hs-bar.off .w { color: var(--muted); }
.hs-bar .v { font: 0.8rem var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
table.hs-heat { border-collapse: collapse; font: 0.8rem var(--mono); }
table.hs-heat th, table.hs-heat td { border: 1px solid var(--line); padding: 4px 6px; text-align: center; min-width: 2.6em; }
table.hs-heat th { background: var(--well); font-family: var(--sans); }
table.hs-heat td.mask { color: var(--muted); background: repeating-linear-gradient(45deg, transparent 0 4px, var(--well) 4px 8px); }
table.hs-heat tr[data-i] { cursor: pointer; } table.hs-heat tr.sel th { background: var(--accent); color: var(--accent-ink); }
.hs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; }
.hs-grid label { display: flex; flex-direction: column; gap: 3px; font-size: 0.84rem; }
.hs-stack { display: flex; height: 22px; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; margin: 10px 0 6px; background: var(--well); }
.hs-stack i { display: block; height: 100%; } .hs-stack i.free, .hs-legend i.free { background: var(--well); }
.hs-legend { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 0.82rem; }
.hs-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; border: 1px solid var(--line); vertical-align: -1px; }
.hs-bar.hit .w { color: var(--accent); }
.hs-row input[type=checkbox] { width: auto; flex: none; margin: 0; } .hs-row label:has(input[type=checkbox]) { flex-wrap: nowrap; }
table.hs-t code, table.hs-heat td { white-space: nowrap; }
@media (max-width: 600px) { .hs-bar { grid-template-columns: 5em minmax(40px, 1fr) minmax(0, 1fr); } }.hs-svg { width: 100%; height: auto; display: block; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; margin: 4px 0; }
.hs-svg .hs-thr { stroke: var(--err); stroke-dasharray: 4 3; stroke-width: 1.2; } .hs-svg .hs-axis { stroke: var(--line); }
.hs-svg .hs-tick { fill: var(--muted); font: 10px var(--mono); }
.hs-bits { font: 0.6rem/1.1 var(--mono); word-break: break-all; color: var(--muted); background: var(--well); border-radius: 6px; padding: 6px 8px; max-height: 90px; overflow: hidden; }
.hs-code-line { font: 0.84rem/1.7 var(--mono); background: var(--well); border-radius: 6px; padding: 6px 10px; overflow-wrap: anywhere; } .hs-dim { color: var(--muted); }
table.hs-t td.bad { background: var(--err-bg); color: var(--err); font-weight: 700; } table.hs-t td.good { background: var(--ok-bg); color: var(--ok); font-weight: 700; }
table.hs-mx td { text-align: center; } table.hs-mx small { font-size: 0.68rem; color: var(--muted); font-weight: 400; }
.hs-role { display: inline-block; font: 600 0.72rem var(--sans); border: 1px solid var(--line); border-radius: 999px; padding: 1px 9px; color: var(--muted); margin-left: 8px; }
.hs-bhead { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; } .hs-bhead .sec { flex: 1; }
.hs-done-btn[aria-pressed="true"] { background: var(--ok-bg) !important; border-color: var(--ok) !important; color: var(--ok) !important; }
.hs-side button.done::after { content: " ✓"; color: var(--ok); font-weight: 700; }
.hs-prog { font: 0.78rem var(--sans); color: var(--muted); margin: 2px 6px 4px; } .hs-prog i { display: block; height: 4px; border-radius: 2px; background: var(--well); margin-top: 4px; overflow: hidden; } .hs-prog i b { display: block; height: 100%; background: var(--ok); }

`;
  document.head.appendChild(css);

  // ---------- 版面 ----------
  root.innerHTML = `<div class="card hs-side" id="hsSide"><input type="search" id="hsFind" placeholder="搜尋內容…" aria-label="搜尋主題內容"><div class="hs-prog" id="hsProg"></div>${SECS.map(([s, n]) => `<h4>${n}</h4>` + T.filter(t => t.sec === s).map(t => `<button type="button" data-id="${t.id}">${T.indexOf(t) + 1}. ${esc(t.title)}${window.HSVIZ && HSVIZ.D && HSVIZ.D[t.id] ? '<span class="hs-vz" title="有動畫圖解">▶</span>' : ''}</button>`).join('')).join('')}</div>
<div class="hs-main"><select class="hs-pick" id="hsPick" aria-label="主題">${SECS.map(([s, n]) => `<optgroup label="${n}">${T.filter(t => t.sec === s).map(t => `<option value="${t.id}">${T.indexOf(t) + 1}. ${esc(t.title)}</option>`).join('')}</optgroup>`).join('')}</select>
<div class="card hs-body" id="hsBody"></div><div class="card hs-demo" id="hsDemo" hidden></div><div class="card" id="hsCode"></div>
<div class="hs-row"><button type="button" class="b sm" id="hsPrev">← 上一個主題</button><span style="flex:1"></span><button type="button" class="b sm" id="hsNext">下一個主題 →</button></div></div>`;
  let cur = 0; try { const k = T.findIndex(t => t.id === localStorage.getItem('hexlab-hs-topic')); if (k >= 0) cur = k; } catch (e) {}
  const DONE = new Set(); try { JSON.parse(localStorage.getItem('hexlab-hs-done') || '[]').forEach(x => DONE.add(x)); } catch (e) {}
  function paintDone() {
    document.querySelectorAll('#hsSide button[data-id]').forEach(b => b.classList.toggle('done', DONE.has(b.dataset.id)));
    const n = T.filter(t => DONE.has(t.id)).length; $q('hsProg').innerHTML = `已掌握 ${n} / ${T.length}<i><b style="width:${(n / T.length * 100).toFixed(1)}%"></b></i>`;
  }
  function show(i, scroll) {
    cur = Math.max(0, Math.min(T.length - 1, i)); const t = T[cur]; try { localStorage.setItem('hexlab-hs-topic', t.id); } catch (e) {}
    document.querySelectorAll('#hsSide button').forEach(b => b.setAttribute('aria-current', b.dataset.id === t.id));
    $q('hsPick').value = t.id;
    $q('hsBody').innerHTML = `<div class="hs-bhead"><span class="sec">${SECS.find(s => s[0] === t.sec)[1]} · ${cur + 1} / ${T.length}<span class="hs-role">視角：${esc(t.role)}</span></span><button type="button" class="b sm hs-done-btn" id="hsDone" aria-pressed="${DONE.has(t.id)}">${DONE.has(t.id) ? '✓ 已掌握' : '標記為已掌握'}</button></div><h2>${esc(t.title)}</h2>` + md(t.h);
    if (window.HSVIZ && HSVIZ.D && HSVIZ.D[t.id]) { const h2 = $q('hsBody').querySelector('h2'); h2.insertAdjacentHTML('afterend', '<h3 class="hv-t">一圖看懂<span>逐步動畫，可播放或一步步看</span></h3><div class="hv-host"></div>'); HSVIZ.render($q('hsBody').querySelector('.hv-host'), t.id); }
    $q('hsDone').onclick = () => { if (DONE.has(t.id)) DONE.delete(t.id); else DONE.add(t.id); try { localStorage.setItem('hexlab-hs-done', JSON.stringify([...DONE])); } catch (e) {} paintDone(); const b = $q('hsDone'); b.setAttribute('aria-pressed', DONE.has(t.id)); b.textContent = DONE.has(t.id) ? '✓ 已掌握' : '標記為已掌握'; };
    const dm = $q('hsDemo'), fresh = dm.cloneNode(false); dm.replaceWith(fresh);
    if (t.demo && DEMOS[t.demo]) { fresh.hidden = false; fresh.innerHTML = `<h3 class="hs-sech">${DEMO_T[t.demo]}</h3><div></div>`; DEMOS[t.demo](fresh.lastChild); }
    else fresh.hidden = true;
    const cd = $q('hsCode'); cd.innerHTML = '';
    if (t.code.length) { cd.hidden = false; cd.insertAdjacentHTML('beforeend', '<h3 class="hs-sech">範例與程式碼</h3>'); t.code.forEach(([ti, c, lang]) => cd.appendChild(codeBox(ti, c, lang))); }
    else cd.hidden = true;
    $q('hsPrev').disabled = cur === 0; $q('hsNext').disabled = cur === T.length - 1;
    if (scroll) root.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  $q('hsSide').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) show(T.findIndex(t => t.id === b.dataset.id), true); });
  $q('hsPick').addEventListener('change', e => show(T.findIndex(t => t.id === e.target.value), true));
  $q('hsPrev').addEventListener('click', () => show(cur - 1, true)); $q('hsNext').addEventListener('click', () => show(cur + 1, true));
  $q('hsFind').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#hsSide button[data-id]').forEach(b => { const t = T.find(x => x.id === b.dataset.id); b.hidden = !!q && !BT(t.title + t.h + t.code.map(c => c[0] + c[1]).join('')).toLowerCase().includes(q); });
  });
  paintDone();
  show(cur);
})();
