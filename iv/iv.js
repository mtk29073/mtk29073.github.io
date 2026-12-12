// ================= 數位 IC 面試題庫：AFIFO、AXI =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- AFIFO ----------------
Q('afifo', 3, 1, '什麼時候需要非同步 FIFO（AFIFO）？它解決什麼問題？', String.raw`
= 當資料要在**兩個不相關（asynchronous）的時脈域**之間連續傳遞，而且兩邊速度不同、需要緩衝時，就用 AFIFO。它同時解決「跨時脈的亞穩態」和「速率不匹配」兩件事。

典型場景：
- 加解密 IP 的 core 跑在自己的高速時脈（例如 400 MHz），bus 介面跑在 SoC 的 bus clock（例如 200 MHz），資料區塊要在兩邊搬運。
- 感測器／ADC／SerDes 的取樣時脈和系統時脈不同。
- 不同 power/clock domain 的子系統之間串流資料。

為什麼不能只用兩級同步器？
- 兩級同步器只適合**單一 bit、變化慢**的控制訊號。多 bit 資料各 bit 到達時間不同，同步後可能拿到「新舊混合」的錯誤值。
- 另外兩邊速度不同，需要一塊記憶體當緩衝，否則快的一邊會蓋掉慢的一邊還沒讀走的資料。

> 面試開頭可以先說「單 bit 用同步器、多 bit 控制用 handshake、連續資料流用 AFIFO」，表現出你知道三種 CDC 方法的使用時機。
? 如果資料量很少（偶爾一筆 32-bit 設定值），你會用 AFIFO 嗎？→ 通常用 req/ack handshake 或 MCP（multi-cycle path）+ 同步 enable 就好，面積小很多。
? AFIFO 和 handshake 的吞吐量差多少？→ handshake 每筆要來回同步，約 4–6 個慢時脈才傳一筆；AFIFO 可以每拍一筆。
`);

Q('afifo', 3, 2, '請畫出／描述 AFIFO 的架構，每個方塊的功能是什麼？', String.raw`
= AFIFO = 一塊雙埠記憶體 + 寫端指標邏輯（wclk 域）+ 讀端指標邏輯（rclk 域）+ 兩組格雷碼指標同步器。寫端用「同步過來的讀指標」判斷 full，讀端用「同步過來的寫指標」判斷 empty。

各方塊：
1. **雙埠記憶體（DPRAM 或 FF 陣列）**：寫埠在 wclk、讀埠在 rclk，用 binary 位址存取。
2. **寫指標邏輯（wclk）**：winc 且非 full 時 wbin+1，同時產生 wgray；用 wgray 和同步來的讀指標比較產生 **wfull**。
3. **讀指標邏輯（rclk）**：rinc 且非 empty 時 rbin+1，產生 rgray；和同步來的寫指標比較產生 **rempty**。
4. **sync_r2w**：把 rgray 用兩級 FF 同步到 wclk 域（wq2_rgray）。
5. **sync_w2r**：把 wgray 用兩級 FF 同步到 rclk 域（rq2_wgray）。

關鍵設計原則：
- 跨時脈的只有**格雷碼指標**，資料本身不經過同步器；資料由記憶體保存，等指標「確認寫完了」對面才去讀，所以資料一定是穩定的。
- 指標比位址多 1 bit，用來區分 full 和 empty。
- full 只在寫端產生、empty 只在讀端產生，因為各自需要在自己的時脈立刻反應。
`, String.raw`
          wclk domain                         rclk domain
  wdata ─────────►┌──────────────┐────────► rdata
  winc ──►[wptr & full]─waddr─►│  DPRAM   │◄─raddr─[rptr & empty]◄── rinc
                │  ▲           └──────────────┘          │  ▲
          wgray │  │ wq2_rgray                   rgray   │  │ rq2_wgray
                │  └──[2-FF sync_r2w]◄─────────────────┘  │
                └───────►[2-FF sync_w2r]───────────────────┘
  wfull ◄─┘                                               └─► rempty
`, 'txt');

Q('afifo', 3, 2, 'AFIFO 的指標為什麼要轉成格雷碼（Gray code）再跨時脈？', String.raw`
= 因為格雷碼相鄰兩個值**只差 1 個 bit**。指標每次 +1 時只有一個 bit 在變，同步器就算剛好在變化時取樣，結果也只會是「舊值或新值」其中一個，不會出現不存在的中間值。

用 binary 會怎樣？
- 例如指標從 «0111» 變 «1000»，4 個 bit 同時翻轉。各 bit 走線延遲不同、亞穩態解析方向也不同，另一端可能取到 «1111»、«0000» 等任意組合。
- 拿到錯的寫指標，讀端可能誤以為 FIFO 有資料（讀到垃圾），或誤以為滿了，功能直接錯。

格雷碼取樣到舊值或新值都安全：
- 取到舊值：empty/full 判斷比較「保守」，只是晚一兩拍知道狀態改變，不會出錯。
- 取到新值：就是正確值。

> 格雷碼安全的前提：**來源端每個來源時脈最多只變 1 次**（指標每次最多 +1），並且各 bit 之間的走線 skew 小於一個目的時脈週期（STA 要約束）。
! 如果在來源端用組合邏輯產生 gray 再送去同步，組合邏輯可能有 glitch（多個 bit 短暫變化），所以**gray 指標一定要從 FF 直接輸出**再進同步器。
? 慢時脈去取樣快時脈的 gray 指標，中間可能跳過好幾個值，還安全嗎？→ 安全。每一個取樣瞬間最多只有 1 bit 正在變化，取到的一定是某個「真實出現過」的指標值，只是落後而已。
`);

Q('afifo', 3, 1, 'Binary 和 Gray code 如何互轉？請寫出 RTL。', String.raw`
= Binary→Gray：«gray = bin ^ (bin >> 1)»，只要一層 XOR。Gray→Binary：從 MSB 往下累積 XOR，«bin[i] = ^gray[N-1:i]»，是一條 XOR 鏈。

推導：
- Binary→Gray：«g[N-1] = b[N-1]»，«g[i] = b[i+1] ^ b[i]»。
- Gray→Binary：«b[N-1] = g[N-1]»，«b[i] = b[i+1] ^ g[i]»，所以 b[i] 等於 g 從 MSB 到 i 所有 bit 的 XOR。

在 AFIFO 中的用法：
- 寫端通常**同時維護 binary 和 gray 兩組暫存器**：binary 給記憶體當位址、gray 給同步器。這樣不需要把同步過來的 gray 轉回 binary。
- 若要算「FIFO 裡有幾筆資料」（水位），才需要把同步過來的 gray 轉回 binary 再相減。

> Gray→Binary 的 XOR 鏈深度是 N 級，指標很寬時是時序瓶頸之一，可以考慮管線化或改用 «^gray[N-1:i]» 讓合成器做成樹狀。
`, String.raw`
// Binary -> Gray
assign gray = bin ^ (bin >> 1);

// Gray -> Binary（參數化寫法）
function automatic [N-1:0] gray2bin(input [N-1:0] g);
  integer i;
  begin
    gray2bin[N-1] = g[N-1];
    for (i = N-2; i >= 0; i = i - 1)
      gray2bin[i] = gray2bin[i+1] ^ g[i];
  end
endfunction
`);

Q('afifo', 3, 2, 'AFIFO 讀寫指標為什麼要比位址多 1 個 bit？', String.raw`
= 多出來的 MSB 用來分辨「繞了幾圈」。讀寫指標完全相等 = **empty**；低位相同但 MSB 不同 = 寫指標比讀指標多繞一圈 = **full**。

以深度 8 為例：位址 3 bit，指標 4 bit。
- 一開始 wptr = rptr = «0000»，empty。
- 連寫 8 筆，wptr = «1000»，rptr = «0000»：低 3 bit 相同、MSB 不同 → full。
- 如果指標只有 3 bit，寫滿後 wptr 又回到 «000»，和 rptr 一樣，就分不出是空還是滿。

其他做法與比較：
- 用一個計數器記錄資料筆數：同步 FIFO 可以，但 AFIFO 的計數器要被兩個時脈同時加減，不能這樣做。
- 犧牲一個位置（永遠留一格不用）：也能分辨滿空，但浪費一個 entry，業界 AFIFO 多採用多 1 bit 的做法。

! 轉成格雷碼之後，full 的判斷**不是**「MSB 不同其餘相同」，而是**最高兩個 bit 都相反、其餘相同**（下一題詳述），這是最常考的陷阱。
`);

Q('afifo', 3, 2, 'AFIFO 的 full 和 empty 用格雷碼要怎麼判斷？', String.raw`
= **empty**：讀端的下一個 rgray == 同步過來的 wgray（完全相等）。**full**：寫端的下一個 wgray == 同步過來的 rgray 的**最高兩 bit 取反、其餘 bit 相同**。

為什麼 full 要反最高兩個 bit？
- binary 的 full 條件是「MSB 不同、其餘相同」，也就是 wbin = rbin + 2^N（多繞一圈）。
- 格雷碼的特性：binary 的 MSB 翻轉時，gray 的 MSB 會翻轉，而且因為 «g[N-2] = b[N-1]^b[N-2]»，次高位也會跟著翻轉；其餘位元相同。
- 所以 gray 的 full 判斷 = «wgray_next == {~wq2_rgray[N:N-1], wq2_rgray[N-2:0]}»。

為什麼用「next」值比較，並且 full/empty 做成暫存器輸出？
- 用下一拍的指標比較，可以在指標更新的同一拍就把旗標暫存起來，full/empty 是 FF 輸出，沒有組合邏輯 glitch、時序也乾淨。
- 如果用目前值比較，旗標會晚一拍，可能在最後一筆寫入的同一拍還允許再寫一次，造成 overflow。

> 這就是 Cliff Cummings 經典論文《Simulation and Synthesis Techniques for Asynchronous FIFO Design》的寫法，面試提到這篇會加分。
`, String.raw`
// 讀端：empty
assign rbinnext  = rbin + (rinc & ~rempty);
assign rgraynext = (rbinnext >> 1) ^ rbinnext;
always @(posedge rclk or negedge rrst_n)
  if (!rrst_n) rempty <= 1'b1;
  else         rempty <= (rgraynext == rq2_wgray);

// 寫端：full（最高兩 bit 相反，其餘相同）
assign wbinnext  = wbin + (winc & ~wfull);
assign wgraynext = (wbinnext >> 1) ^ wbinnext;
always @(posedge wclk or negedge wrst_n)
  if (!wrst_n) wfull <= 1'b0;
  else         wfull <= (wgraynext == {~wq2_rgray[ASIZE:ASIZE-1], wq2_rgray[ASIZE-2:0]});
`);

Q('afifo', 3, 3, '請完整寫出一個參數化的 AFIFO RTL。', String.raw`
= 拆成四塊：記憶體、寫指標＋full、讀指標＋empty、兩個 2-FF 同步器。面試時邊寫邊講「哪個訊號在哪個時脈域」最重要。

寫的時候注意：
- 記憶體寫入用 «winc & ~wfull» 保護，讀取直接用 raddr 組合輸出（或依 SRAM 特性加一拍）。
- gray 指標從 FF 直接輸出給對面的同步器。
- 兩個時脈域各自有 reset，reset 釋放要各自同步（reset synchronizer）。
- 同步器 FF 可加 «(* ASYNC_REG = "TRUE" *)» 或公司的 sync cell，讓工具擺在一起、不做 retiming。

> 下面是精簡但可合成的版本。實務上會把同步器換成 library 提供的 synchronizer cell，並加 SVA 檢查 «!(winc && wfull)»、«!(rinc && rempty)»。
? 如果 rdata 要 registered output 怎麼改？→ 讀記憶體多一拍，empty 也要配合延後，或做成 FWFT 加一級輸出暫存器。
`, String.raw`
module afifo #(parameter DSIZE = 32, ASIZE = 4) (   // 深度 = 2**ASIZE
  input              wclk, wrst_n, winc,
  input  [DSIZE-1:0] wdata,
  output reg         wfull,
  input              rclk, rrst_n, rinc,
  output [DSIZE-1:0] rdata,
  output reg         rempty
);
  reg  [DSIZE-1:0] mem [0:(1<<ASIZE)-1];
  reg  [ASIZE:0]   wbin, wgray, rbin, rgray;
  (* ASYNC_REG = "TRUE" *) reg [ASIZE:0] wq1_rgray, wq2_rgray;
  (* ASYNC_REG = "TRUE" *) reg [ASIZE:0] rq1_wgray, rq2_wgray;
  wire [ASIZE:0]   wbinnext  = wbin + (winc & ~wfull);
  wire [ASIZE:0]   wgraynext = (wbinnext >> 1) ^ wbinnext;
  wire [ASIZE:0]   rbinnext  = rbin + (rinc & ~rempty);
  wire [ASIZE:0]   rgraynext = (rbinnext >> 1) ^ rbinnext;

  // 記憶體
  always @(posedge wclk)
    if (winc && !wfull) mem[wbin[ASIZE-1:0]] <= wdata;
  assign rdata = mem[rbin[ASIZE-1:0]];

  // 寫端（wclk 域）
  always @(posedge wclk or negedge wrst_n)
    if (!wrst_n) {wbin, wgray, wfull} <= 0;
    else begin
      {wbin, wgray} <= {wbinnext, wgraynext};
      wfull <= (wgraynext == {~wq2_rgray[ASIZE:ASIZE-1], wq2_rgray[ASIZE-2:0]});
    end
  always @(posedge wclk or negedge wrst_n)           // 讀指標同步到寫端
    if (!wrst_n) {wq2_rgray, wq1_rgray} <= 0;
    else         {wq2_rgray, wq1_rgray} <= {wq1_rgray, rgray};

  // 讀端（rclk 域）
  always @(posedge rclk or negedge rrst_n)
    if (!rrst_n) begin {rbin, rgray} <= 0; rempty <= 1'b1; end
    else begin
      {rbin, rgray} <= {rbinnext, rgraynext};
      rempty <= (rgraynext == rq2_wgray);
    end
  always @(posedge rclk or negedge rrst_n)           // 寫指標同步到讀端
    if (!rrst_n) {rq2_wgray, rq1_wgray} <= 0;
    else         {rq2_wgray, rq1_wgray} <= {rq1_wgray, wgray};
endmodule
`);

Q('afifo', 3, 2, 'AFIFO 的 full/empty 為什麼說是「保守的（pessimistic）」？會造成什麼影響？', String.raw`
= 因為對面的指標要經過兩級同步器才看得到，寫端看到的讀指標永遠是「幾拍前」的舊值，讀端看到的寫指標也是舊值。所以 full 會**比真實情況晚解除**、empty 也會**晚解除**，但**永遠不會誤判成不滿或不空**，因此安全。

詳細說明：
- **full 提早成立、晚解除**：讀端已經讀走資料，但寫端要 2–3 個 wclk 後才知道，這段期間仍顯示 full，寫端只是多等幾拍。
- **empty 晚解除**：寫端已寫入資料，讀端要 2–3 個 rclk 後才看到非空。
- full/empty 的**成立**是即時的（因為是自己這端的指標更新造成），所以不會 overflow/underflow。

影響：
- 有效深度在吞吐上會略少於實體深度，深度計算時通常要額外加上同步延遲造成的「看不見」的幾格。
- 小深度 FIFO（例如 4 深）在兩邊都滿速時可能吞吐不足，因為來回同步延遲吃掉了緩衝。

> 回答時強調一句：「保守是故意的，換來的是絕對不會 overflow 或 underflow。」
? 那深度至少要多少才能滿速？→ 要能涵蓋「指標來回同步」的 round-trip 延遲，大約 wclk 側 2–3 拍 + rclk 側 2–3 拍換算成資料量，一般 8 深以上才不會因同步延遲限速。
`);

Q('afifo', 3, 2, 'FIFO 深度怎麼計算？例：寫 100 MHz、讀 50 MHz，一次 burst 寫 120 筆，讀端每拍都能讀。', String.raw`
= 核心公式：**深度 ≥ burst 長度 − burst 期間讀走的筆數**。burst 寫 120 筆要 120 / 100 MHz = 1.2 µs，這段時間讀端讀走 1.2 µs × 50 MHz = 60 筆，所以至少要 **120 − 60 = 60 深**，實作取 64（2 的冪次），再視同步延遲加一點餘量。

解題步驟（面試時照這個順序講）：
1. 找出「最壞情況的 burst」：一次最多連續寫多少筆、寫入速率多少。
2. 算 burst 持續時間 T = burst / 寫入速率。
3. 算 T 內最少讀走多少：讀取速率 × T（要考慮讀端的 idle 比例）。
4. 深度 = burst − 讀走數，向上取到合理值。

前提假設要說清楚：
- **長期平均**讀取速率必須 ≥ 寫入速率，否則 FIFO 再深也會滿，這時要靠反壓（backpressure）而不是深度。
- 兩個 burst 之間要有足夠 idle 讓 FIFO 排空。

> 進階：加上同步延遲（2–3 個 rclk 讀端才看到 non-empty），讀端開始讀的時間會晚幾拍，保守做法是再加 2–4 深。
`);

Q('afifo', 2, 2, 'FIFO 深度計算（含 idle）：寫端 80 MHz，每 100 拍中有 80 拍寫；讀端 50 MHz，每 10 拍讀 8 拍。最小深度？', String.raw`
= 先找最壞的「背靠背 burst」：寫端可能前一個 100 拍的最後 80 拍連著下一個 100 拍的前 80 拍，連續寫 **160 筆**。這 160 筆花 160/80 MHz = 2 µs，讀端每秒讀 50 MHz × 0.8 = 40 M 筆，2 µs 讀走 80 筆，深度 ≥ 160 − 80 = **80**。

步驟：
1. 先檢查長期平均：寫 80 MHz × 0.8 = 64 M 筆/秒，讀 50 MHz × 0.8 = 40 M 筆/秒。寫 > 讀，**長期會溢位**！
2. 所以這題要注意：如果條件是持續的，深度算不出來，必須有反壓或寫端 burst 之間有更長的 idle。面試官常故意出這種題看你會不會先檢查平均速率。
3. 若題目改成「每 100 拍寫 80 筆，但只寫一個 burst 區段」：才用上面背靠背 160 筆的方法算。

> 回答時先說「我先檢查平均速率，再找最壞 burst」，展現系統性思考比算對數字更重要。
! 常見錯誤：只拿 80 筆當 burst，忽略兩個區段可能背靠背；或把讀端 idle 忽略而低估深度。
`);

Q('afifo', 2, 3, 'AFIFO 深度不是 2 的冪次（例如 6、10）時，格雷碼要怎麼處理？', String.raw`
= 一般格雷碼繞回時（從最大值回到 0）不只變 1 bit，非 2 冪次深度會破壞「每次只變 1 bit」。常見解法：**使用以 2 的冪次為中心、對稱截取的格雷碼序列**，或乾脆**把深度做成 2 的冪次**、用水位（almost_full）限制實際使用量。

方法比較：
1. **對稱截取格雷碼**：格雷碼有鏡像對稱性。深度 2M 時，從序列中取「中間對稱的 2M 個碼」，例如深度 6 在 3-bit gray（8 個碼）中取 index 1~6，繞回點（6→1）恰好也只差 1 bit。指標加 1 時也要用對應的跳躍邏輯。只適用偶數深度。
2. **做成 2 的冪次 + 可程式水位**：最常見、最安全。例如需要 10 深就做 16 深，full 門檻可用 almost_full 設在 10。多花面積但邏輯簡單。
3. **用 handshake 傳 binary 指標**：例如 req/ack 每次傳一個穩定的 binary 計數值，適合低吞吐。
4. **Johnson / one-hot 指標**：小深度時每次也只變 1 bit，但位元數多。

> 面試時先講方法 2（業界最常用），再提方法 1 展現深度。
`);

Q('afifo', 2, 2, '同步器為什麼用兩級 FF？什麼時候要用三級？MTBF 怎麼算？', String.raw`
= 第一級 FF 可能進入亞穩態，給它一整個時脈週期去解析（resolve）成 0 或 1，第二級再取樣穩定值。兩級讓失敗機率降到可接受範圍；**時脈很快、製程很先進或可靠度要求極高**（車用、安全）時用三級。

MTBF 公式：
- «MTBF = e^(tr/τ) / (T0 × fclk × fdata)»
- tr：給亞穩態解析的時間（大約一個時脈週期減去 setup 與 clk-to-q）
- τ、T0：製程與 FF 的特性常數（由 library 提供）
- fclk：取樣時脈頻率；fdata：資料變化頻率

重點觀念：
- MTBF 對 tr 是**指數關係**，多一級 FF 就多一個週期的解析時間，MTBF 增加好幾個數量級。
- 時脈越快，tr 越小，MTBF 下降，這就是高頻設計考慮三級的原因。
- 同步器兩級 FF 要擺得很近、中間不能有組合邏輯，否則 tr 被吃掉。

> 實務：用 foundry/library 的 **synchronizer cell**（專門設計 τ 小的 FF），並在 CDC 工具中標記；STA 上同步器第一級到第二級要確保足夠 slack。
? 同步器能消除亞穩態嗎？→ 不能「消除」，只能把傳到後面邏輯的機率降到極低。
`);

Q('afifo', 2, 2, '可以直接把 binary 指標用兩級同步器跨時脈嗎？有沒有用 binary 指標的 AFIFO 做法？', String.raw`
= **不能直接同步 binary 指標**，因為多 bit 同時翻轉會被取到錯誤組合。但可以用 **handshake 方式傳 binary 指標**：來源端把指標暫存住保持不變，送一個 req（單 bit 同步），對面收到後取樣穩定的 binary 值，再回 ack。

兩種方案比較：
| 項目 | Gray 指標同步 | Binary 指標 + handshake |
| 每次更新 | 每拍都可更新 | 要等 req/ack 來回 |
| 延遲 | 2–3 拍 | 4–6 拍以上 |
| 優點 | 吞吐高、經典做法 | 深度可任意（不受 2 冪次限制）、算水位方便 |
| 缺點 | 非 2 冪次深度麻煩 | 對面看到的指標更舊，full/empty 更保守 |

為什麼 handshake 可以安全傳多 bit？
- 因為在對面取樣時，binary 值已經**穩定一段時間**（req 同步過去的時間內不變），所以不會取到中間值；這是 MCP（multi-cycle path）的概念，STA 要設多週期或 max delay 約束。

> 補充：也有人在來源端把 binary 轉 gray 後同步，對面再轉回 binary 做水位計算，這是最常見的混合做法。
`);

Q('afifo', 2, 2, '格雷碼指標經過同步器後，會不會同步到「錯的值」？', String.raw`
= 不會錯，只會**延遲**。因為每次只有 1 bit 改變，同步器取樣時要嘛取到舊值、要嘛取到新值，兩者都是指標曾經真實出現過的值。

需要滿足的條件：
1. 來源端 gray 指標必須是 **FF 直接輸出**，不能有組合邏輯 glitch。
2. 指標每個來源時脈**最多只前進 1**（不能一次 +2）。
3. 指標各 bit 從來源 FF 到同步器第一級的**走線 skew 要小於一個目的時脈週期**，否則慢的那一端可能取樣到「前一次變化的 bit 還沒到、下一次的 bit 已經到」的混合值。所以 STA 要加 max delay / skew 約束。

延遲多久？
- 目的端 2 拍同步 + 1 拍比較暫存，大約 2–3 個目的時脈後才反映。

> 第 3 點是區分「背過答案」和「真的懂」的關鍵，很多人忘記 bus skew 也會讓格雷碼失效。
`);

Q('afifo', 2, 2, 'almost_full / almost_empty（水位旗標）怎麼做？用在哪裡？', String.raw`
= 把「同步過來的對面指標」轉回 binary，和自己的 binary 指標相減得到**目前資料量（水位）**，再和可程式門檻比較。寫端產生 almost_full，讀端產生 almost_empty。

計算方式：
- 寫端：«wcount = wbin − gray2bin(wq2_rgray)»（多 1 bit 的指標相減，自動處理繞圈），«almost_full = (wcount >= AF_TH)»。
- 讀端：«rcount = gray2bin(rq2_wgray) − rbin»，«almost_empty = (rcount <= AE_TH)»。

用途：
- **提前反壓**：上游有管線延遲（例如 3 拍後才停得下來），收到 full 才停會 overflow；用 almost_full 提前通知。
- **burst 讀取**：DMA 要等 FIFO 至少有 16 筆才發起一次 burst，用水位判斷。
- 加解密 IP：AES 一個 block 是 128-bit，可以等 FIFO 湊滿一個 block 才啟動運算。

! 水位同樣是保守的（看到的對面指標較舊），寫端算出的資料量會偏多、讀端算出的會偏少，方向都安全。
`);

Q('afifo', 2, 2, 'FWFT（First-Word Fall-Through）FIFO 和標準 FIFO 差在哪？', String.raw`
= **標準 FIFO**：rd_en 拉起後下一拍 dout 才出現資料（讀取有一拍延遲）。**FWFT**：第一筆資料一進來就自動「掉」到輸出端，dout 上一直放著下一筆資料，rd_en 代表「我拿走了」，像 valid/ready 介面。

差異：
| 項目 | 標準 FIFO | FWFT |
| dout 時機 | rd_en 後一拍 | 有資料就已經在 dout |
| 旗標 | empty | 常用 valid（= !empty） |
| 好處 | 邏輯簡單 | 少一拍延遲、容易接 AXI-Stream |
| 代價 | 讀端要多一拍等待 | 要額外輸出暫存器與預取邏輯 |

實作 FWFT：
- 在標準 FIFO 後面加一級輸出暫存器（或兩級 skid），當輸出暫存器空或被讀走時就自動從 RAM 預取下一筆。
- 若 RAM 有一拍讀延遲，需要 prefetch 狀態機處理「RAM 讀出中」的情況。

> 面試加分：「FWFT 的介面語意等同 AXI-Stream 的 TVALID/TREADY，所以接 stream 介面時我會選 FWFT。」
`);

Q('afifo', 2, 2, 'AFIFO 的記憶體用 Flip-Flop 還是 SRAM？用 SRAM 時要注意什麼？', String.raw`
= 深度小（約 < 32 筆）或寬度窄時用 FF 陣列；深度大時用**雙埠 SRAM（two-port / dual-port）**省面積。用 SRAM 要處理**讀延遲**、**同位址同時讀寫**、以及 **SRAM 的 DFT（MBIST）**。

FF 陣列：
- 優點：讀出是組合邏輯、沒有延遲；不需要 MBIST；時序好控制。
- 缺點：每 bit 面積大、功耗高。

SRAM 要注意：
- **讀延遲**：SRAM 讀出通常要一個時脈，empty 旗標和 rdata 的對齊要調整，或做成 FWFT 預取。
- **兩個不同時脈的埠**：要用 two-port（一讀一寫，各自時脈）SRAM，確認 macro 支援非同步雙時脈。
- **同位址讀寫衝突**：AFIFO 的 full/empty 邏輯保證「正在寫的位址不會同時被讀」，所以一般不會衝突，但仍要看 SRAM 的 collision 規格。
- **DFT**：SRAM 需要 MBIST；功能 scan 時 SRAM 輸出要有 bypass 或 shadow logic。
- **低功耗**：SRAM 有 retention/shutdown mode，FIFO 空的時候可以關。

> 加解密 IP 實務：安全相關的 FIFO（裝 key 或明文）通常要求 **清除（zeroize）** 功能，SRAM 清除要花多拍時間逐筆寫 0，FF 可一拍清除，這也是選型考量。
`);

Q('afifo', 2, 3, 'AFIFO 的兩個時脈域 reset 要怎麼處理？只 reset 一邊會怎樣？', String.raw`
= 兩個時脈域**各自有 reset synchronizer**（非同步 assert、同步 deassert），而且最好**兩邊同時 reset**。只 reset 一邊會讓兩邊的指標不一致，FIFO 狀態錯亂（例如讀端以為有資料而讀出垃圾）。

處理方式：
1. 一個全域 reset 來源，分別經過 wclk 和 rclk 的 reset synchronizer 產生 wrst_n、rrst_n。
2. reset 期間兩邊指標都歸零，full=0、empty=1。
3. reset 釋放的時間點兩邊不同，在釋放前後要**禁止 winc/rinc**（例如外部邏輯在 reset 後等幾拍才開始讀寫）。

只 reset 一邊的問題：
- 寫端 reset 後 wptr=0，但讀端 rptr 還是舊值（例如 5），讀端看到同步過來的 wptr=0 ≠ rptr，以為 FIFO 有資料 → 讀出錯誤資料，甚至 full/empty 永遠錯。

若系統需要「單邊軟體 reset / flush」：
- 用 handshake 機制同時清兩邊：發起端送 flush req 到對面，兩邊在確認後各自把指標清零，期間擋住讀寫。

> 加分：「reset 本身也是 CDC，要放進 CDC 檢查（reset domain crossing, RDC）。」
`);

Q('afifo', 3, 3, 'AFIFO 要下哪些 STA / CDC 約束？可以直接 set_false_path 嗎？', String.raw`
= 不建議對格雷碼指標直接 «set_false_path»。應該用 «set_max_delay -datapath_only»（或 SDC 等價方式）限制指標從來源 FF 到同步器第一級的延遲，並限制各 bit 之間的 skew，**通常約束成小於一個目的（或較快）時脈週期**。

為什麼不能 false path？
- false path 讓工具完全不管這些路徑，P&R 可能把某個 bit 繞很遠，造成 bit 之間 skew 超過一個時脈週期，格雷碼「只差 1 bit」的保證就失效（見前面「bus skew」那題）。

常見約束：
- «set_max_delay -datapath_only <min(Tw, Tr)> -from [wgray_reg] -to [rq1_wgray_reg]»
- 讀指標方向同理。
- 部分流程用 «set_bus_skew»（Xilinx）或公司 CDC 方法學中的 skew 約束。
- 資料路徑（記憶體 → 讀端）：記憶體讀出是在讀端時脈內，屬於 rclk 同步路徑，正常時序檢查。
- 記憶體寫入到讀出之間的「跨時脈」：因為指標保證寫入完成數拍後才讀，可以設 max delay 或 false path（依方法學）。

> CDC 工具（Spyglass CDC、Questa CDC、Meridian）會辨識 AFIFO 結構，要宣告同步器 cell、clock group，並 review 所有 unsynchronized crossing。
`);

Q('afifo', 2, 3, '兩邊時脈頻率差很多（例如寫 10 MHz、讀 500 MHz）時，AFIFO 還安全嗎？要注意什麼？', String.raw`
= 功能上仍然安全，因為格雷碼取樣只會拿到舊值或新值。但要注意：**快時脈端的同步器 MTBF**、**慢時脈端看到的指標延遲很長**（以快時脈計算），以及**bus skew 約束要以快時脈週期為準**。

細節：
- **讀端 500 MHz**：同步器取樣頻率高，tr 短，MTBF 下降 → 可能要三級同步器。
- **寫端 10 MHz 看讀指標**：讀端前進很快，寫端每拍可能看到讀指標一次跳好幾格，這沒問題（取到的都是有效值），只是 full 解除更晚。
- **skew 約束**：gray bus 的 skew 要小於**快的那個時脈週期**（2 ns），比用慢時脈 100 ns 嚴格很多。
- **最小深度**：慢端要好幾個慢週期才知道快端狀態改變，若要維持吞吐，深度要能涵蓋這段延遲。

極端情況：頻率比很大且資料量少時，也可以考慮 handshake 或 pulse synchronizer，不一定非要 AFIFO。

> 另一個極端：兩邊時脈「同源但相位不定（例如同頻不同 PLL）」，仍要當非同步處理。
`);

Q('afifo', 3, 1, '同步 FIFO 怎麼設計？和非同步 FIFO 差在哪？', String.raw`
= 同步 FIFO 讀寫同一個時脈，可以直接用**計數器**或**多 1 bit 的 binary 指標**判斷 full/empty，不需要格雷碼和同步器。

兩種寫法：
1. **計數器法**：count 在寫入且沒讀出時 +1、讀出且沒寫入時 −1，full = (count == DEPTH)，empty = (count == 0)。簡單直觀，水位直接可用。
2. **指標多 1 bit 法**：和 AFIFO 一樣的判斷，但不用 gray，比較用 binary。

| 項目 | 同步 FIFO | 非同步 FIFO |
| 時脈 | 一個 | 讀寫各一個 |
| 指標 | binary | gray + 同步器 |
| full/empty | 即時、精確 | 保守、有延遲 |
| 深度 | 任意 | 一般 2 的冪次 |
| 用途 | 管線緩衝、速率調整 | 跨時脈 |
`, String.raw`
module sync_fifo #(parameter W = 32, D = 16, AW = $clog2(D)) (
  input              clk, rst_n, wr_en, rd_en,
  input  [W-1:0]     din,
  output reg [W-1:0] dout,
  output             full, empty
);
  reg [W-1:0]  mem [0:D-1];
  reg [AW-1:0] wp, rp;
  reg [AW:0]   cnt;
  wire do_wr = wr_en & ~full, do_rd = rd_en & ~empty;
  assign full  = (cnt == D);
  assign empty = (cnt == 0);
  always @(posedge clk or negedge rst_n)
    if (!rst_n) begin wp <= 0; rp <= 0; cnt <= 0; end
    else begin
      if (do_wr) begin mem[wp] <= din; wp <= (wp == D-1) ? 0 : wp + 1; end
      if (do_rd) begin dout <= mem[rp]; rp <= (rp == D-1) ? 0 : rp + 1; end
      cnt <= cnt + do_wr - do_rd;
    end
endmodule
`);

Q('afifo', 2, 2, 'AFIFO 要怎麼驗證？要測哪些情境？', String.raw`
= 驗證分三層：**功能（資料完整、順序正確、不 overflow/underflow）**、**CDC 結構（靜態 CDC 工具）**、**時脈比例與隨機延遲（動態模擬）**。

功能測試情境：
- 寫滿、讀空、邊界（剛好滿 / 剛好空時同時讀寫）。
- 寫快讀慢、寫慢讀快、頻率相近、頻率是整數倍與非整數倍。
- 隨機 winc/rinc，長時間跑，用 scoreboard（佇列模型）比對資料。
- 指標繞圈多次（測試 MSB 翻轉）。
- reset 在中途發生。

斷言（SVA）：
- «assert property (@(posedge wclk) disable iff(!wrst_n) !(winc && wfull));»（上層不應在 full 時寫，或檢查 FIFO 保護有效）
- gray 指標每拍最多變 1 bit：«$countones(wgray ^ $past(wgray)) <= 1»
- empty 時不能讀、full 時不能寫。

動態 CDC 模擬：
- 用模擬工具的 metastability injection（亞穩態注入）在同步器第一級隨機延後一拍，確認功能仍正確。

> 加解密 IP 實務：也要驗證 FIFO 的 zeroize/flush 功能，以及錯誤注入時資料不會洩漏到輸出。
`, String.raw`
// 格雷碼指標每次最多改變 1 bit
property p_gray_onehot_change;
  @(posedge wclk) disable iff (!wrst_n)
  $countones(wgray ^ $past(wgray)) <= 1;
endproperty
assert property (p_gray_onehot_change);

// 不可在 empty 時讀
assert property (@(posedge rclk) disable iff (!rrst_n) rempty |-> !(rinc_accepted));
`);

Q('afifo', 2, 2, 'AFIFO 從寫入到讀端看到資料，延遲大約幾拍？', String.raw`
= 大約 **1 個 wclk（寫指標更新）+ 2 個 rclk（同步器）+ 1 個 rclk（empty 暫存器更新）**，也就是寫入後約 3～4 個 rclk 讀端才看到 empty 解除，再加讀資料本身的延遲。

拆解：
1. wclk 上升沿：資料寫入記憶體，同時 wgray 更新（FF 輸出）。
2. rclk 第 1 拍：rq1_wgray 取樣（可能亞穩態）。
3. rclk 第 2 拍：rq2_wgray 穩定。
4. rclk 第 3 拍：rempty 暫存器根據新的 rq2_wgray 更新為 0。
5. 讀端發 rinc，標準 FIFO 再一拍出資料（FWFT 則已在 dout）。

另外還有取樣相位的不確定性：wgray 更新後到下一個 rclk 上升沿之間的時間是不定的，所以延遲是「3～4 拍之間抖動」。

> 對系統效能有影響的場景：低延遲需求（例如中斷、控制訊號）就不適合用 AFIFO；高吞吐串流則延遲影響不大。
`);

Q('afifo', 1, 2, '在加解密 IP 中，你會在哪裡用到 AFIFO？要注意什麼安全問題？', String.raw`
= 常見在 **bus 介面時脈（AXI/AHB）與 crypto core 時脈之間**搬運資料區塊（明文、密文、IV），或在 **DMA 與 crypto engine** 之間做串流緩衝。安全上要注意 **敏感資料殘留（需要 zeroize）**、**錯誤時不能吐出部分結果**、以及 **FIFO 內容不能被 debug/scan 直接讀到**。

應用例：
- AES/SM4 engine 跑在獨立的 crypto clock（可能為了抗側通道加入時脈抖動或隨機時脈），輸入輸出各一個 AFIFO 接 bus。
- Hash engine（SHA-2/SHA-3）接 DMA 串流資料。
- TRNG 熵源以自己的振盪器時脈產生資料，透過 AFIFO 送到系統時脈。

安全考量：
- **Zeroize**：運算結束或 abort 時要清除 FIFO 中的金鑰／明文，SRAM 清除要多拍，設計時要考慮。
- **錯誤處理**：tag 驗證失敗（如 AES-GCM）時，不能把已解密的資料輸出給軟體，FIFO 要能丟棄（flush）。
- **DFT**：scan chain 可能把 FIFO 內容移出，安全 IP 通常要求 scan 進入時先清除敏感暫存器，或安全區域不進 scan。
- **Glitch/fault**：攻擊者可能針對 full/empty 旗標注入故障造成 overflow，關鍵狀態可加 parity 或冗餘。

> 這題是展現你專業領域的機會，可以帶出你做過的實際案例。
`);

Q('afifo', 3, 2, 'CDC 時要選 AFIFO、handshake 還是 pulse synchronizer？判斷依據是什麼？', String.raw`
= 依**訊號型態與吞吐量**選：單 bit 準位 → 2-FF 同步器；單 bit 脈衝 → pulse synchronizer（toggle 同步）；多 bit 偶爾更新 → handshake 或 MCP；多 bit 連續高吞吐 → AFIFO。

| 訊號型態 | 方法 | 說明 |
| 單 bit、慢變化準位 | 2-FF 同步器 | 例如 enable、mode |
| 單 bit 脈衝 | Pulse sync（toggle + 2FF + edge detect） | 快→慢時不會漏脈衝，但脈衝間隔要夠長 |
| 多 bit 設定值、偶爾變 | Handshake / MCP | 資料先穩定，再同步 enable/req |
| 多 bit 計數器 | Gray code + 2FF | 只限每次 ±1 的計數 |
| 多 bit 連續資料流 | AFIFO | 高吞吐、有緩衝 |

判斷要點：
- 資料是否「每次只變 1 bit」？→ 可以 gray。
- 來源端能否保持資料穩定直到對面收到？→ 可以 handshake/MCP。
- 需要每拍傳一筆？→ AFIFO。
- 快到慢的脈衝會不會被漏掉？→ 要用 toggle 或 handshake，不能直接 2FF。

> 面試回答時舉自己 IP 的例子：例如「中斷用 pulse sync、key 長度設定用 MCP、資料用 AFIFO」。
`);

// ---------------- AXI ----------------
Q('axi', 3, 1, 'AXI 有哪五個通道？各自的方向與用途？', String.raw`
= 五個獨立通道：**寫位址 AW、寫資料 W、寫回應 B、讀位址 AR、讀資料 R**。AW/W/AR 由 master 送到 slave，B/R 由 slave 回到 master。每個通道都有自己的 VALID/READY 握手。

| 通道 | 方向 | 主要訊號 |
| AW（Write Address） | M → S | AWADDR、AWLEN、AWSIZE、AWBURST、AWID、AWPROT、AWCACHE |
| W（Write Data） | M → S | WDATA、WSTRB、WLAST |
| B（Write Response） | S → M | BRESP、BID |
| AR（Read Address） | M → S | ARADDR、ARLEN、ARSIZE、ARBURST、ARID |
| R（Read Data） | S → M | RDATA、RRESP、RLAST、RID |

為什麼分開成五個通道？
- **讀寫完全獨立**，可以同時進行。
- **位址和資料分離**，可以先送多個位址（outstanding），資料再陸續傳，提高效率。
- 每個通道單向、只有 VALID/READY，容易插 register slice 切管線，適合高頻。

> 寫沒有獨立的 write data ID（AXI4 拿掉了 WID），讀有 RID，這和 interleaving 規則有關，常被追問。
`);

Q('axi', 3, 2, 'AXI 的 VALID / READY 握手規則是什麼？為什麼 VALID 不能等 READY？', String.raw`
= 傳輸在 **VALID 和 READY 同時為 1 的時脈上升沿**完成。規則：**來源端一旦拉起 VALID，必須保持 VALID 和資料不變直到握手完成**；**VALID 不能依賴 READY**（不能等 READY 才拉 VALID），但 **READY 可以等 VALID**。

三種時序都合法：
1. VALID 先、READY 後：資料等待接收端。
2. READY 先、VALID 後：接收端已經準備好。
3. 同一拍同時拉起。

為什麼 VALID 不能等 READY？
- 如果來源等 READY 才給 VALID，而接收端又等 VALID 才給 READY，雙方互等就 **deadlock**。規格強制來源端先表態，打破循環。

其他規則：
- READY 可以在 VALID 之前拉起，也可以在 VALID 拉起後撤回（只要還沒握手）。
- VALID 拉起後**不能撤回**、資料不能改，直到握手。
- 從 VALID/READY 到輸出不能有組合迴路（不能形成 combinational loop）。

> 這是 AXI 最基礎也最常考的題目，建議能畫出三種波形。
`, String.raw`
            ___     ___     ___     ___     ___
 ACLK   ___|   |___|   |___|   |___|   |___|
             _______________
 VALID  ____|               |______________
                     _______
 READY  ____________|       |______________
             _______________
 DATA   ----X___D0__________X--------------
                            ^ 這個上升沿 VALID & READY = 1，傳輸完成
`, 'txt');

Q('axi', 3, 2, 'AXI 寫入時，W 通道的資料可以比 AW 位址先送嗎？slave 要怎麼處理？', String.raw`
= **可以**。AXI 規格允許寫資料比寫位址先到（AXI3 和 AXI4 都允許），slave 必須能處理「W 先到、AW 後到」的情況。但 **B 回應必須在該筆寫入的 AW 和最後一筆 W（WLAST）都握手完成後**才能送出。

slave 的設計選擇：
1. **等 AW 到了才收 W**：WREADY 依 AW 是否已收到決定（READY 可以等 VALID，合法），最簡單，很多 AXI4-Lite slave 這樣做。
2. **先收 W 存在 buffer**：吞吐量較好，但要有 W buffer 並記錄順序。

AXI4-Lite 常見做法：
- 等 AWVALID 和 WVALID 都到了，同時給 AWREADY 和 WREADY，一拍完成寫入，再回 B。

規格中的依賴關係（dependency）：
- slave 可以等 AWVALID 和 WVALID 都為 1 才拉 AWREADY 或 WREADY（AXI4 允許）。
- master 不能等 AWREADY 才送 WVALID（不然可能 deadlock）。

! 常見 bug：slave 設計成必須先收到 AW 才拉 WREADY，而 master 又設計成先等 AWREADY 才送 W → 這本身沒問題；但如果 interconnect 或 master 是「先送 W」的實作而 slave 只收 AW 時才收 W，就要確認 AWVALID 一定會出現，否則卡住。
? 如果多筆 outstanding 寫入，W 資料的順序怎麼對應 AW？→ AXI4 中 W 資料必須照 AW 的發出順序送（沒有 WID），所以 slave 依序配對。
`);

Q('axi', 3, 1, 'AXI 的三種 burst 類型（FIXED、INCR、WRAP）是什麼？各用在哪裡？', String.raw`
= **FIXED**：每拍位址都一樣，用於存取 FIFO／週邊資料埠。**INCR**：位址依 AxSIZE 遞增，用於一般記憶體連續存取。**WRAP**：遞增到邊界後繞回起點，用於 cache line fill（先抓 critical word）。

| AxBURST | 類型 | 位址變化 | 典型用途 |
| 2'b00 | FIXED | 不變 | FIFO、週邊資料暫存器 |
| 2'b01 | INCR | 每拍 + 2^AxSIZE | DMA、記憶體搬移 |
| 2'b10 | WRAP | 遞增，到 wrap 邊界回頭 | Cache line fill |
| 2'b11 | Reserved | — | — |

WRAP 的限制：
- 長度只能是 **2、4、8、16** 拍。
- 起始位址必須**對齊 AxSIZE**。
- wrap 邊界 = 總傳輸大小（拍數 × 每拍 bytes）對齊的位址。

INCR 的限制：
- AXI4 INCR 最長 256 拍（AxLEN 8 bit），AXI3 最長 16 拍。
- 不能跨 4KB 邊界。

> 加解密 IP 中，crypto engine 的資料輸入埠如果是 FIFO 型態，DMA 常用 FIXED burst 寫入同一個位址；若映射成記憶體區塊則用 INCR。
`);

Q('axi', 3, 1, 'AxLEN、AxSIZE 怎麼計算 burst 長度與每拍大小？AXI3 和 AXI4 的最大 burst 差在哪？', String.raw`
= **拍數 = AxLEN + 1**，**每拍 bytes = 2^AxSIZE**。AXI4 的 AxLEN 是 8 bit，INCR 最多 **256 拍**；AXI3 的 AxLEN 是 4 bit，最多 **16 拍**。FIXED/WRAP 在 AXI4 仍限 16 拍（WRAP 只能 2/4/8/16）。

範例：
- AWLEN = 8'd15、AWSIZE = 3'b011（8 bytes）→ 16 拍 × 8 bytes = 128 bytes。
- AxSIZE 不能大於資料匯流排寬度：64-bit bus 最大 AxSIZE = 3。

| AxSIZE | bytes/拍 |
| 000 | 1 |
| 001 | 2 |
| 010 | 4 |
| 011 | 8 |
| 100 | 16 |
| 101 | 32 |
| 110 | 64 |
| 111 | 128 |

總傳輸量 = (AxLEN+1) × 2^AxSIZE，且不能跨 4KB。

> AxSIZE 小於 bus 寬度時就是 narrow transfer，每拍只用部分 byte lane，見 narrow transfer 那題。
`);

Q('axi', 3, 2, 'AXI 為什麼規定 burst 不能跨 4KB 邊界？', String.raw`
= 因為 **4KB 是最小的 page / slave 位址區間單位**。系統中 slave 的位址映射和 MMU page 都以 4KB 為最小粒度，規定 burst 不跨 4KB，可以保證**一個 burst 只會落在一個 slave（或一個 page）**，interconnect 不需要拆 burst。

好處：
- interconnect 只要看 burst 起始位址就能決定送到哪個 slave，不需要拆分。
- slave 不用處理「burst 中途位址超出自己範圍」的情況。
- MMU/SMMU 轉址時一個 burst 只需要一次 page 查詢。

實作影響：
- DMA master 發起 burst 前要檢查：«(start_addr & 12'hFFF) + total_bytes <= 4096»，否則要切成兩個 burst。
- 計算方式：剩餘到邊界的 bytes = «4096 − (addr & 12'hFFF)»，burst 長度取 min(想要的長度, 剩餘可傳拍數)。

> AHB 的對應規則是 **1KB 邊界**（INCR burst 不能跨 1KB），一起記。
! WRAP burst 本身不會跨邊界（因為會繞回），但 INCR 要特別檢查。
`, String.raw`
// DMA 計算本次 burst 拍數（每拍 BYTES 個 byte，最多 256 拍）
wire [12:0] to_4k   = 13'd4096 - {1'b0, addr[11:0]};
wire [12:0] beats4k = to_4k >> $clog2(BYTES);         // 到 4KB 邊界還能傳幾拍
wire [8:0]  beats   = (remain_beats < beats4k) ? remain_beats : beats4k;
wire [8:0]  nbeats  = (beats > 9'd256) ? 9'd256 : beats;
assign awlen = nbeats - 1;
`);

Q('axi', 2, 2, 'WRAP burst 的位址怎麼計算？例：ARADDR = 0x34、ARSIZE = 4 bytes、ARLEN = 3（4 拍）。', String.raw`
= 總大小 = 4 拍 × 4 bytes = 16 bytes，wrap 邊界 = 位址對齊 16 → 下界 0x30、上界 0x40。從 0x34 開始：**0x34 → 0x38 → 0x3C → 0x30**（到 0x40 就繞回 0x30）。

公式：
- «Wrap_Boundary = (Start_Address / (Number_Bytes × Burst_Length)) × (Number_Bytes × Burst_Length)»
- 位址每拍 + Number_Bytes，當位址 = Wrap_Boundary + 總大小時，回到 Wrap_Boundary。

用途：cache line fill
- CPU 讀 miss 的那個 word（critical word）在 0x34，WRAP burst 從 0x34 開始讀，CPU 第一拍就拿到需要的資料，同時把整條 cache line（0x30~0x3F）填滿。

條件檢查：
- 起始位址必須對齊 ARSIZE（0x34 對齊 4，OK）。
- ARLEN+1 必須是 2、4、8、16。

> 面試時可以順便說：「如果起始位址剛好對齊 wrap 邊界（例如 0x30），WRAP 和 INCR 的位址序列完全一樣。」
`);

Q('axi', 3, 2, 'AXI 如何處理非對齊（unaligned）傳輸？WSTRB 的作用是什麼？', String.raw`
= AXI 允許起始位址不對齊 AxSIZE，**第一拍用 WSTRB 標示有效的 byte lane**，後續拍對齊。WSTRB 每 bit 對應 WDATA 的一個 byte，1 表示該 byte 有效要寫入。

範例：32-bit bus（4 byte lanes），AWADDR = 0x01，AWSIZE = 4 bytes，2 拍：
- 第 1 拍：位址 0x01，有效 byte 是 0x01~0x03 → WSTRB = 4'b1110。
- 第 2 拍：位址 0x04（對齊），WSTRB = 4'b1111。

WSTRB 的其他用途：
- 寫單一 byte / half-word（narrow 寫入）。
- 稀疏寫入：中間某些 byte 不寫（WSTRB 可以任意組合，例如 4'b1001）。
- 讀取沒有 strobe，讀回整個 bus 寬度，由 master 自己取需要的 byte。

slave 設計：
- 寫暫存器時要**依 WSTRB 逐 byte 更新**，不能整個 word 覆蓋，否則 byte 寫入會破壞其他 byte。

! 常見 bug：AXI4-Lite 暫存器 slave 忽略 WSTRB，軟體用 8-bit 寫入時把同一個 word 其他 byte 清掉。
`, String.raw`
// 依 WSTRB 逐 byte 更新暫存器
integer b;
always @(posedge aclk)
  if (wr_en)
    for (b = 0; b < 4; b = b + 1)
      if (wstrb[b]) ctrl_reg[b*8 +: 8] <= wdata[b*8 +: 8];
`);

Q('axi', 3, 2, '什麼是 outstanding transaction？ID 的作用與順序規則是什麼？', String.raw`
= **Outstanding**：master 不等前一筆完成，就連續送出多個位址請求，讓多筆交易同時「在路上」，隱藏延遲、提升頻寬。**ID** 用來區分交易：**同一個 ID 的回應必須照請求順序回來；不同 ID 可以亂序（out-of-order）完成。**

例子：
- master 送 AR(ID=0, addr A)、AR(ID=1, addr B)、AR(ID=0, addr C)。
- slave 可以先回 B（ID=1），但 ID=0 的 A 必須比 C 先回。

為什麼需要亂序？
- 不同 slave 延遲不同（例如 DDR vs SRAM），允許快的先回來，避免被慢的擋住（head-of-line blocking）。

master 端設計：
- 需要追蹤表（每個 ID 的 outstanding 數量）與重排序 buffer（若上層需要依序）。
- outstanding 上限由 master 能記錄多少筆決定（例如 8 或 16）。

interconnect：
- 多個 master 共用 slave 時，interconnect 會在 ID 前面加上 master 編號，所以 slave 看到的 ID 會變寬，slave 要完整回傳收到的 ID。

> 加分：用 Little's Law 估計需要的 outstanding 數：«outstanding = 頻寬 × 延遲 / 每筆資料量»（見頻寬那題）。
`);

Q('axi', 3, 2, 'AXI 的 out-of-order 和 interleaving 是什麼？AXI3 和 AXI4 有什麼差別？', String.raw`
= **Out-of-order**：不同 ID 的交易可以不依請求順序完成。**Interleaving**：不同 ID 的資料「拍」可以穿插在一起傳（一個 burst 還沒傳完就插入另一個 ID 的資料）。**AXI4 拿掉了寫資料 interleaving（移除 WID）**，但**讀資料仍可 interleave**。

| 項目 | AXI3 | AXI4 |
| 讀 out-of-order | 可 | 可 |
| 讀資料 interleaving | 可（依 RID） | 可（依 RID） |
| 寫 out-of-order 回應 | 可（依 BID） | 可（依 BID） |
| 寫資料 interleaving | 可（有 WID） | **不可**（沒有 WID，W 依 AW 順序） |

為什麼 AXI4 拿掉寫 interleaving？
- 實務上幾乎沒人用，卻讓 slave 和 interconnect 變得非常複雜（要依 WID 拆分重組）。
- 拿掉後 W 資料一定照 AW 順序，slave 簡單很多。

read interleaving：
- 很多 slave 選擇不 interleave（read data interleaving depth = 1），master 仍需支援 interleave 才能接所有 slave。

> 回答時強調「ID 是亂序的單位，同 ID 一定保序」。
`);

Q('axi', 3, 1, 'AXI3 和 AXI4 主要差異有哪些？', String.raw`
= AXI4 主要改進：**INCR burst 最長 256 拍**、**移除寫資料 interleaving（WID）**、**新增 QoS、REGION、USER 訊號**、**AxLOCK 簡化成 1 bit（拿掉 locked transfer）**，並且定義了 **AXI4-Lite** 和 **AXI4-Stream**。

| 項目 | AXI3 | AXI4 |
| AxLEN | 4 bit（最多 16 拍） | 8 bit（INCR 最多 256） |
| WID | 有 | 移除 |
| AxLOCK | 2 bit（normal/exclusive/locked） | 1 bit（normal/exclusive） |
| AxQOS | 無 | 4 bit |
| AxREGION | 無 | 4 bit |
| xUSER | 無 | 有（使用者自訂） |
| AxCACHE | 定義較模糊 | 重新定義 modifiable 等語意 |
| 寫回應依賴 | B 只需在 W 最後一筆後 | B 需在 AW 和 WLAST 都完成後 |

AXI5（AMBA 5）再加入：
- 原子操作（atomic transactions）、poison、data check（parity）、untranslated transactions、MTE 標籤等，安全與 RAS 相關功能增加。

> 如果面試官問 ACE / CHI：ACE 是 AXI 加上 cache coherency（snoop 通道），CHI 是 packet-based 的一致性協定，用於多核高效能 SoC。
`);

Q('axi', 3, 1, 'AXI4-Lite 有哪些限制？適合用在哪裡？', String.raw`
= AXI4-Lite 是**單拍、無 burst** 的精簡版：burst 長度固定 1、資料寬度只能 **32 或 64 bit**、**沒有 ID（不支援亂序）**、不支援 exclusive access、所有交易視為 non-modifiable、non-bufferable。適合**控制/狀態暫存器（CSR）**存取。

保留的訊號：
- AW：AWADDR、AWPROT、AWVALID/READY
- W：WDATA、WSTRB、WVALID/READY
- B：BRESP、BVALID/READY
- AR：ARADDR、ARPROT、ARVALID/READY
- R：RDATA、RRESP、RVALID/READY

沒有的：AxLEN、AxSIZE、AxBURST、AxID、xLAST、AxCACHE、AxLOCK、AxQOS 等。

典型用途：
- IP 的設定暫存器介面（例如 AES 的 key、mode、start、status 暫存器）。
- 軟體用 load/store 存取，不需要高頻寬。

> 一個 IP 常同時有 **AXI4-Lite slave（設定）+ AXI4 master（DMA 搬資料）**，或 **AXI4-Stream（資料流）**，面試可以這樣描述你的加解密 IP 介面。
`);

Q('axi', 2, 1, 'AXI4-Stream 的主要訊號有哪些？TLAST、TKEEP、TSTRB 是做什麼的？', String.raw`
= AXI4-Stream 只有一個資料通道，沒有位址，用於**點對點串流資料**。主要訊號：TVALID/TREADY（握手）、TDATA（資料）、**TLAST（封包最後一拍）**、**TKEEP（該 byte 是否屬於串流）**、**TSTRB（該 byte 是資料還是位置佔位）**、TID/TDEST（路由）、TUSER（自訂側資訊）。

細節：
- **TLAST**：標示 packet 結束，例如一個 AES-GCM 訊息的最後一個 block、一個網路封包的最後一拍。
- **TKEEP**：為 0 的 byte 是 null byte，可以直接丟掉。常用在最後一拍不滿 bus 寬度時標示有效 byte。
- **TSTRB**：為 0 時是 position byte（位置佔位，保留位置但值無意義），實務上很少用，多半 TSTRB = TKEEP。
- **TID / TDEST**：多串流共用時用來分辨來源與目的。
- **TUSER**：例如帶 SOP、error 旗標、crypto 的 key index。

握手規則同 AXI：TVALID 不能等 TREADY。

> 加解密 IP 的資料路徑常用 AXI4-Stream：DMA → AXIS → crypto core → AXIS → DMA，TLAST 標記訊息結尾，觸發 padding 或 tag 計算。
`);

Q('axi', 2, 1, 'AXI 的 BRESP / RRESP 有哪幾種？分別代表什麼？', String.raw`
= 2-bit 回應碼：**OKAY（00）** 正常、**EXOKAY（01）** exclusive access 成功、**SLVERR（10）** slave 收到了但處理錯誤、**DECERR（11）** 位址解碼不到任何 slave（通常由 interconnect 的 default slave 回）。

| 值 | 名稱 | 意義 | 例子 |
| 00 | OKAY | 正常完成，或 exclusive 失敗 | 一般讀寫 |
| 01 | EXOKAY | exclusive access 成功 | LDREX/STREX 成功 |
| 10 | SLVERR | slave 錯誤 | 寫唯讀暫存器、FIFO overflow、權限不足 |
| 11 | DECERR | 解碼錯誤 | 存取不存在的位址 |

注意事項：
- 讀 burst 每一拍都有 RRESP，可以不同。寫只有一個 BRESP 代表整個 burst。
- **出錯時仍要完成整個 burst**：讀錯誤時仍要回傳 ARLEN+1 拍（資料無意義）並給 RLAST；寫錯誤時仍要接收所有 W 拍。
- 安全應用：Secure 資源被 Non-secure 存取時，TrustZone 防火牆（TZASC/TZPC）通常回 **SLVERR 或 DECERR**，或回 OKAY 但讀回 0（依系統設計，避免洩漏存在與否）。

> AXI5 增加了 **TRANSFAULT、UNSUPPORTED** 等更細的回應（在部分延伸中），一般面試知道四種即可。
`);

Q('axi', 2, 3, 'AXI 的 exclusive access 是怎麼運作的？', String.raw`
= Exclusive access 用來實現**多 master 的原子性 read-modify-write**（例如 spinlock）。流程：master 用 **AxLOCK=1** 做 exclusive read，slave（或 exclusive monitor）記錄該 master ID 和位址；之後 exclusive write 時，如果這段期間**沒有其他 master 寫過該位址**，寫入成功並回 **EXOKAY**，否則**不寫入**並回 **OKAY**（代表失敗）。

步驟：
1. Exclusive read（ARLOCK=1）：monitor 記錄（ID, 位址, 大小）。slave 若支援 exclusive，回 EXOKAY；若不支援回 OKAY，master 就知道不能用 exclusive。
2. master 計算新值。
3. Exclusive write（AWLOCK=1，同 ID、同位址、同大小）：
   - monitor 仍有效 → 寫入，BRESP=EXOKAY。
   - 中間被別人寫過 → 不寫，BRESP=OKAY，軟體重試。

對應軟體：
- ARM 的 LDREX/STREX（ARMv7）、LDXR/STXR（ARMv8）。

限制：
- 位址要對齊傳輸大小，總大小是 2 的冪次，最多 128 bytes。
- AXI4-Lite 不支援。
- AXI3 的 locked transfer（鎖住 bus）在 AXI4 被移除，因為會大幅降低效能。

> AMBA 5 增加了 **atomic transactions**（AtomicStore/Load/Swap/Compare），直接在 slave 端完成原子操作，比 exclusive 更有效率。
`);

Q('axi', 3, 2, 'AxPROT 三個 bit 代表什麼？和 TrustZone 有什麼關係？', String.raw`
= AxPROT[2:0]：**bit0 = Privileged（1 特權 / 0 非特權）**、**bit1 = Non-secure（1 非安全 / 0 安全）**、**bit2 = Instruction（1 指令 / 0 資料）**。其中 **AxPROT[1] 就是 TrustZone 的 NS bit**，整個 SoC 用它分辨 Secure world 和 Normal world 的存取。

| bit | 名稱 | 0 | 1 |
| [0] | Privileged | 非特權（user） | 特權（kernel/EL1 以上） |
| [1] | Non-secure | Secure | Non-secure |
| [2] | Instruction | Data | Instruction |

TrustZone 系統中的用法：
- CPU 在 Secure state 發出的存取 AxPROT[1]=0，Normal world 為 1。
- **TZASC**（TrustZone Address Space Controller）擋在 DDR 前面，依位址區段與 NS bit 決定放行。
- **TZPC / 週邊防火牆**：設定某些週邊（例如 crypto engine、OTP、key storage）只允許 Secure 存取。
- 加解密 IP 的 slave 可以依 AxPROT[1] 決定：Secure 存取才能讀寫 key 暫存器，Non-secure 存取只能操作資料或回錯誤。
- DMA master 要正確驅動 AxPROT：Secure DMA channel 發 Secure 存取，Non-secure channel 不能偽造 Secure。

! 安全重點：**Non-secure master 必須不能把 AxPROT[1] 設成 0**，這在 SoC 層面由硬體保證（例如 NS master 的 PROT[1] 綁死為 1 或經過 SMMU/防火牆改寫）。
? 你的 crypto IP 如何依 NS bit 保護金鑰？→ 可延伸到 key slot 權限、Secure-only 暫存器 bank、錯誤回應策略。
`);

Q('axi', 2, 3, 'AxCACHE 四個 bit 代表什麼？Bufferable 和 Modifiable 的意義？', String.raw`
= AxCACHE[3:0]（AXI4 定義）：**[0] Bufferable**、**[1] Modifiable**、**[2] Read-Allocate / Other Allocate**、**[3] Write-Allocate / Allocate**。描述交易能被系統如何處理，例如能否被 buffer 提早回應、能否被合併拆分、是否要配置 cache。

各 bit：
- **Bufferable（[0]）**：寫入可以被中間的 buffer 提早回 B（不用等最終目的地完成），對 device 暫存器要設 0 才能確保寫入真的到達。
- **Modifiable（[1]）**：交易可以被拆分、合併、改變 burst 大小、預取（normal memory）。設 0 時（non-modifiable，例如 device）必須原封不動傳到 slave。
- **Allocate bits（[2][3]）**：給 cache 的提示，要不要配置 cache line。

常見組合：
| AxCACHE | 類型 |
| 0000 | Device Non-bufferable |
| 0001 | Device Bufferable |
| 0010 | Normal Non-cacheable Non-bufferable |
| 0011 | Normal Non-cacheable Bufferable |
| 1111 / 0111 等 | Write-back cacheable |

實務：
- 存取 IP 的控制暫存器要用 Device（non-modifiable），避免寫入被合併或重排。
- DMA 搬資料到 DDR 用 normal memory 屬性提升效率。

> 加解密 IP 如果 DMA 讀寫 key 或敏感資料，通常用 non-cacheable，避免資料殘留在 system cache 中被其他 world 存取。
`);

Q('axi', 1, 2, 'AxLOCK、AxQOS、AxREGION、xUSER 這些訊號的用途？', String.raw`
= **AxLOCK**：normal 或 exclusive access。**AxQOS**：4-bit 服務品質優先級，給 interconnect 仲裁參考。**AxREGION**：4-bit 區域識別，讓一個 slave 介面可以對應多個邏輯區域（省去 slave 自己再解碼）。**xUSER**：使用者自訂側訊號，規格不定義意義。

細節：
- **AxQOS**：值越大通常優先級越高（由系統定義）。例如 display controller 有即時性需求，QoS 給高；背景 DMA 給低。
- **AxREGION**：interconnect 依位址解碼出 region 編號傳給 slave，slave 不需要重新做位址比較。例如一個 slave 同時有暫存器區和記憶體區。
- **xUSER（AWUSER、WUSER、BUSER、ARUSER、RUSER）**：常見用法如傳遞 security ID、stream ID、parity、debug 資訊、crypto 的 key index。

> 加解密場景：有些 SoC 用 AxUSER 傳 **master 身分或 domain ID**，讓 crypto engine 判斷哪個 master 可以用哪組 key（比只靠 NS bit 更細的權限控制）。
`);

Q('axi', 2, 2, '為什麼 AXI 寫入需要 B（寫回應）通道？slave 什麼時候可以送 BVALID？', String.raw`
= B 通道告訴 master **整個寫 burst 已經完成（或錯誤）**，master 才能釋放資源、確認資料已寫入（ordering、同步需求）。**AXI4 規定 slave 必須在 AW 握手且 WLAST 那拍握手完成之後**，才能拉 BVALID。

為什麼不能省略 B？
- master 需要知道寫入結果（OKAY / SLVERR / DECERR / EXOKAY）。
- 軟體的 memory barrier（DSB）需要確認之前的寫入完成。
- 追蹤 outstanding 寫入數量，B 回來才能把該筆 ID 的計數減一。

Bufferable 的影響：
- 若 AWCACHE[0]=1，中間的 buffer 可以在資料寫到 buffer 時就提早回 B（early response），實際寫入目的地之後才發生。
- 對 device 暫存器（如啟動 crypto 運算的 start 暫存器）要用 non-bufferable，確保 B 回來時寫入真的生效。

! 常見 bug：slave 在收到 AW 後、還沒收到 WLAST 就送 B，違反規格；或錯誤時沒有吃完所有 W 拍。
`);

Q('axi', 1, 1, 'RLAST 和 WLAST 有什麼用？slave 一定要用 WLAST 嗎？', String.raw`
= xLAST 標示 **burst 的最後一拍**。master 用 RLAST 知道讀 burst 結束；slave 可以用 WLAST 判斷寫 burst 結束（也可以自己用 AWLEN 計數）。

細節：
- **RLAST**：slave 必須正確驅動，master 靠它判斷每個 ID 的讀交易完成（尤其 interleaving 時）。
- **WLAST**：master 必須正確驅動。slave 可以選擇只靠 AWLEN 計數而不看 WLAST，但很多 slave 用 WLAST 來簡化邏輯。
- 協定檢查：WLAST 必須出現在第 AWLEN+1 拍，不能早也不能晚。

> 設計 slave 時建議同時檢查 WLAST 與內部計數是否一致，不一致時可以回 SLVERR 並記錄錯誤，對 debug 很有幫助。
`);

Q('axi', 3, 3, '什麼是 register slice / skid buffer？請寫出 valid-ready 的 pipeline 暫存器。', String.raw`
= Register slice 是插在 VALID/READY 通道中的**管線暫存器**，把長路徑切斷以提升頻率。若 READY 也要被暫存（切斷 READY 的組合路徑），就需要 **skid buffer（兩個 entry）**，否則會掉資料或吞吐減半。

三種常見型態：
1. **Forward register（只暫存 VALID/DATA）**：READY 仍是組合路徑直通。1 個 entry、滿速。
2. **Backward register（只暫存 READY）**：需要 skid buffer。
3. **Full register slice（雙向都暫存）**：2 個 entry 的 skid buffer，切斷所有組合路徑、仍能每拍傳一筆。

為什麼要 2 個 entry？
- 下游 READY 撤下的那一拍，上游看到的 s_ready 是「上一拍」的暫存值，仍為 1，可能再送一筆進來，需要一個額外位置（skid）把它接住。
- s_ready 只看 skid 是否為空（FF 輸出），所以 READY 方向也沒有組合路徑。

> 下面是常見的 2-entry skid buffer 寫法，面試時要能講出「s_ready 是暫存器輸出」以及「主暫存器與 skid 暫存器」的運作。
`, String.raw`
module skid_buf #(parameter W = 32) (
  input              clk, rst_n,
  input              s_valid, output     s_ready, input [W-1:0] s_data,
  output reg         m_valid, input      m_ready, output reg [W-1:0] m_data
);
  reg         sk_valid;                 // skid 暫存器有資料
  reg [W-1:0] sk_data;
  assign s_ready = !sk_valid;           // 直接來自 FF，切斷 READY 的組合路徑

  // 下游塞住、上游又送進一筆 → 存進 skid；下游一接收就清掉
  always @(posedge clk or negedge rst_n)
    if (!rst_n)                                        sk_valid <= 1'b0;
    else if (s_valid && s_ready && m_valid && !m_ready) sk_valid <= 1'b1;
    else if (m_ready)                                  sk_valid <= 1'b0;
  always @(posedge clk)
    if (s_ready) sk_data <= s_data;

  // 輸出暫存器：空的或被接收時，優先載入 skid 的資料
  always @(posedge clk or negedge rst_n)
    if (!rst_n)                 m_valid <= 1'b0;
    else if (!m_valid || m_ready) m_valid <= s_valid || sk_valid;
  always @(posedge clk)
    if (!m_valid || m_ready)    m_data <= sk_valid ? sk_data : s_data;
endmodule
`);

Q('axi', 2, 3, '如何估算 AXI 的頻寬與需要的 outstanding 數量？', String.raw`
= 理論頻寬 = **bus 寬度 × 時脈頻率**（每拍都傳時）。要達到理論頻寬，需要的 outstanding 數量由 **Little's Law** 決定：**outstanding 筆數 ≥ 延遲 × 每拍請求率**，也就是能同時「在路上」的資料量要涵蓋整個往返延遲。

範例：
- 128-bit AXI @ 500 MHz → 理論頻寬 = 16 B × 500 M = 8 GB/s。
- DDR 讀延遲 200 ns = 100 個時脈。
- 每個 burst 16 拍（256 B），要滿速需要 100 拍 / 16 拍 ≈ **7 個 outstanding burst**，實務取 8 以上。

實際頻寬折損來源：
- 讀寫轉換、DDR bank conflict / refresh。
- 非對齊、narrow transfer、小 burst。
- interconnect 仲裁、多 master 競爭。
- ID 數量限制（同 ID 保序造成阻塞）。

> 加解密 IP 場景：AES-GCM 引擎吞吐 16 B/cycle @ 400 MHz = 6.4 GB/s，DMA 必須有足夠 outstanding 和 burst 長度才餵得飽 engine，否則 engine 會閒置。
`);

Q('axi', 2, 3, 'AXI interconnect（crossbar）內部包含哪些功能？', String.raw`
= 主要功能：**位址解碼（decoder）**、**仲裁（arbiter）**、**ID 擴展與回應路由**、**寬度轉換（upsizer/downsizer）**、**時脈轉換（async bridge）**、**協定轉換（AXI→AHB/APB）**、**register slice**、以及 **default slave**（回 DECERR）。

詳細：
- **Decoder**：依 AxADDR 決定送到哪個 slave port；不在任何區間的送 default slave 回 DECERR。
- **Arbiter**：多個 master 同時存取同一 slave 時決定先後，常見 round-robin、固定優先、QoS-based。
- **ID 擴展**：在 master 的 ID 前加上 master port 編號，回應回來時依高位 ID 路由回正確 master。
- **順序保證**：同一 master、同一 ID 的交易若送往不同 slave，interconnect 要確保回應仍依序（例如擋住後一筆直到前一筆完成，「single-slave per ID」規則）。
- **Width converter**：64-bit master 接 32-bit slave 要拆分 burst。
- **Clock/power domain crossing**：AXI async bridge 內部用 AFIFO。
- **Security**：可以整合 TrustZone 防火牆，依 AxPROT 擋存取。

> 常見 IP：ARM NIC-400、CCI/CCN、Synopsys DW AXI interconnect、Xilinx SmartConnect。
`);

Q('axi', 2, 3, 'AXI 系統可能出現哪些 deadlock？怎麼避免？', String.raw`
= 常見 deadlock：**VALID 依賴 READY 形成互等**、**寫資料與寫位址的循環依賴**、**同 ID 跨不同 slave 的保序造成交叉等待**、以及 **讀寫通道共用資源造成的依賴環**。

情境與避免方法：
1. **握手互等**：來源等 READY 才給 VALID、接收端等 VALID 才給 READY → 規格要求 VALID 不能依賴 READY。
2. **AW/W 依賴**：slave 等 W 才收 AW、interconnect 卻等 AW 才轉送 W → 依照規格的依賴規則設計，W 資料要依 AW 順序，interconnect 先決定路由再轉送 W。
3. **同 ID 多 slave**：master 同一 ID 先送 slave A 再送 slave B，B 先回但要等 A，同時 A 又被其他交易擋住 → interconnect 限制「同一 ID 的 outstanding 只能指向同一個 slave」。
4. **讀寫互鎖**：slave 內部讀和寫共用 buffer，讀回應被 master 擋住（master 等寫完成才收讀資料）→ master 必須能無條件接收 R 和 B（或至少不依賴對方通道）。
5. **Bridge 迴圈**：A 透過 bridge 存取 B、B 同時存取 A，兩邊 buffer 都滿 → 避免環狀拓樸或保留獨立資源。

> 面試時可以補充：「我會用 AXI protocol checker（ARM AXI VIP / SVA）和 formal 的 deadlock/liveness 檢查來確認。」
`);

Q('axi', 3, 2, '請設計一個 AXI4-Lite slave 的暫存器介面（寫與讀）。', String.raw`
= 寫入：同時等到 AWVALID 和 WVALID，一起拉 AWREADY/WREADY，依 WSTRB 寫入暫存器，再拉 BVALID 直到 BREADY。讀取：ARVALID 時拉 ARREADY、取資料到 RDATA、拉 RVALID 直到 RREADY。

設計要點：
- 每次只處理一筆（BVALID 或 RVALID 未完成時不接新請求），簡單穩定。
- READY 依 VALID 產生（合法），VALID 拉起後保持到握手完成。
- 依 WSTRB 逐 byte 寫入。
- 不存在的位址回 SLVERR（或 OKAY 讀 0，依規範）。
- 若有安全需求，依 AxPROT[1] 擋 Non-secure 存取 key 暫存器。

> 下面是精簡範例（4 個暫存器）。實務上常用暫存器產生工具（例如 IP-XACT、SystemRDL → RTL）。
`, String.raw`
module axil_regs (
  input             aclk, aresetn,
  input      [3:0]  awaddr, input awvalid, output reg awready, input [2:0] awprot,
  input      [31:0] wdata,  input [3:0] wstrb, input wvalid, output reg wready,
  output reg [1:0]  bresp,  output reg bvalid, input bready,
  input      [3:0]  araddr, input arvalid, output reg arready, input [2:0] arprot,
  output reg [31:0] rdata,  output reg [1:0] rresp, output reg rvalid, input rready
);
  reg [31:0] r [0:3];
  wire wr_go = awvalid && wvalid && !bvalid && !awready;
  integer b;
  always @(posedge aclk) begin
    if (!aresetn) begin awready <= 0; wready <= 0; bvalid <= 0; end
    else begin
      awready <= wr_go; wready <= wr_go;
      if (wr_go) begin
        // reg3 = 金鑰暫存器：只允許 Secure（awprot[1]==0）寫入
        if (awaddr[3:2] == 2'd3 && awprot[1]) bresp <= 2'b10;   // SLVERR
        else begin
          for (b = 0; b < 4; b = b + 1)
            if (wstrb[b]) r[awaddr[3:2]][b*8 +: 8] <= wdata[b*8 +: 8];
          bresp <= 2'b00;
        end
        bvalid <= 1;
      end else if (bvalid && bready) bvalid <= 0;
    end
  end
  always @(posedge aclk) begin
    if (!aresetn) begin arready <= 0; rvalid <= 0; end
    else begin
      arready <= arvalid && !rvalid && !arready;
      if (arvalid && !rvalid && !arready) begin
        rvalid <= 1;
        if (araddr[3:2] == 2'd3) begin rdata <= 32'd0; rresp <= 2'b10; end  // 金鑰不可讀回
        else begin rdata <= r[araddr[3:2]]; rresp <= 2'b00; end
      end else if (rvalid && rready) rvalid <= 0;
    end
  end
endmodule
`);

Q('axi', 2, 3, '設計一個 AXI DMA master，要考慮哪些事情？', String.raw`
= 重點：**burst 切割（4KB、最大長度、對齊）**、**outstanding 管理與 ID 策略**、**讀寫資料 buffer**、**錯誤處理（SLVERR/DECERR）**、**描述子（descriptor）與中斷**、以及**安全屬性（AxPROT、AxCACHE）**。

設計清單：
1. **位址產生**：依起始位址、總長度、bus 寬度切成多個 burst；第一個 burst 處理非對齊（WSTRB），不跨 4KB，長度不超過 256 拍。
2. **Outstanding**：讀通道可發多筆 AR 隱藏 DDR 延遲；記錄每筆的長度與目的 buffer 位置。
3. **ID 策略**：全部用同一 ID 最簡單（保序）；用多 ID 可亂序但需要重排序。
4. **資料緩衝**：讀資料進 FIFO，再由寫通道送出；FIFO 深度需涵蓋 outstanding 的資料量，避免讀回資料沒地方放（讀資料必須能被接收，否則塞住 interconnect）。
5. **寫入**：AW/W 分別產生，W 依 AW 順序，最後一拍 WLAST；追蹤 B 回應計數完成。
6. **錯誤**：任一 RRESP/BRESP 錯誤要記錄位址、中止或繼續，回報中斷。
7. **Scatter-gather**：描述子鏈結串列，DMA 自己讀描述子。
8. **安全**：Secure channel 與 Non-secure channel 的 AxPROT 必須由硬體或安全暫存器控制，不能讓 NS 軟體設定成 Secure。

> 加解密 IP 常內建 DMA：讀明文 → crypto engine → 寫密文，還要處理 IV/tag 讀寫與完成中斷。
`);

Q('axi', 3, 1, 'AXI、AHB、APB 三者有什麼差別？各適合用在哪？', String.raw`
= **AXI**：高效能、通道分離、支援 outstanding 和亂序，用在 CPU、DDR、DMA、GPU 等高頻寬元件。**AHB**：單一位址/資料管線、支援 burst，用於中低階 MCU 系統匯流排。**APB**：最簡單、無管線、低功耗，用在低速週邊暫存器（UART、GPIO、Timer）。

| 項目 | AXI | AHB | APB |
| 通道 | 5 個獨立通道 | 共用位址/資料匯流排（讀寫資料分開） | 單一 |
| 管線 | 位址資料分離、outstanding | 位址/資料兩級管線 | 無（2 拍：setup + access） |
| Burst | 最多 256 拍 | 最多 16 拍（或不定長 INCR） | 無 |
| 亂序 | 支援（ID） | 不支援 | 不支援 |
| 讀寫同時 | 可 | 不可 | 不可 |
| 複雜度/面積 | 高 | 中 | 低 |
| 典型用途 | 高頻寬 | MCU 系統匯流排 | 週邊設定 |

典型 SoC 階層：
- CPU/DMA/DDR ─ AXI interconnect ─ AXI2AHB / AXI2APB bridge ─ 低速週邊。

> 加解密 IP 常見組合：APB 或 AXI4-Lite 接設定暫存器，AXI master 做 DMA，或 AHB 接在 MCU 等級系統。
`);

Q('axi', 2, 2, '什麼是 narrow transfer？slave / master 如何處理？', String.raw`
= Narrow transfer 是 **AxSIZE 小於資料匯流排寬度**的傳輸，每拍只使用部分 byte lane，而且**使用的 lane 會隨位址移動**。例如 64-bit bus、AxSIZE = 4 bytes，位址 0x0 用 lane 0~3，位址 0x4 用 lane 4~7。

範例：64-bit bus，AWADDR = 0x0，AWSIZE = 2（4 bytes），INCR 4 拍：
| 拍 | 位址 | 使用的 byte lane | WSTRB |
| 1 | 0x0 | 0–3 | 0x0F |
| 2 | 0x4 | 4–7 | 0xF0 |
| 3 | 0x8 | 0–3 | 0x0F |
| 4 | 0xC | 4–7 | 0xF0 |

處理重點：
- master 要依位址把資料放在正確的 lane（data steering）。
- slave 要依位址與 AxSIZE 取對應 lane；寫入看 WSTRB。
- interconnect 的 width converter（upsizer/downsizer）要正確處理 narrow burst，這是常見 bug 來源。

> 效率：narrow transfer 浪費頻寬，DMA 會盡量用全寬度傳輸；只有頭尾非對齊時用 WSTRB 處理。
`);

Q('axi', 2, 2, 'AXI 轉 APB 的 bridge 要做哪些事？', String.raw`
= AXI2APB bridge 要把 AXI 的**多通道、burst、outstanding** 轉成 APB 的**單筆、兩階段（SETUP/ACCESS）傳輸**：接收 AXI 請求、**拆 burst 為多筆 APB 存取**、仲裁讀寫、產生 PSEL/PENABLE、處理 PREADY 等待、把 PSLVERR 轉成 SLVERR，最後回 B 或 R。

功能清單：
1. **協定轉換**：AXI 交易 → APB SETUP（PSEL=1, PENABLE=0）→ ACCESS（PENABLE=1，等 PREADY）。
2. **讀寫仲裁**：APB 一次只能做一筆，AXI 讀寫同時進來要排序（例如 round-robin）。
3. **Burst 拆解**：AXI burst 拆成多筆 APB 單筆存取（或只支援單拍，burst 回錯誤）。
4. **位址解碼**：產生多個 PSELx 給不同週邊。
5. **寬度轉換**：AXI 64-bit 轉 APB 32-bit 時要處理 lane 選擇。
6. **回應轉換**：PSLVERR → SLVERR；未解碼位址 → DECERR。
7. **PPROT / PSTRB（APB4）**：從 AxPROT、WSTRB 帶過去，安全週邊才能判斷 Secure 存取。
8. **時脈**：APB 常跑較慢時脈（同步分頻或非同步），可能要 CDC。

> 安全角度：APB 週邊（例如 OTP 控制器、crypto 設定）依 **PPROT[1]** 判斷 Secure，bridge 必須正確傳遞，不能遺失。
`);

Q('axi', 2, 2, 'AXI 驗證或除錯時，常見的 protocol bug 有哪些？', String.raw`
= 常見 bug：**VALID 撤回或資料在握手前改變**、**VALID 依賴 READY 導致 deadlock**、**WLAST/RLAST 位置錯誤**、**B 回應早於 WLAST**、**跨 4KB**、**同 ID 回應亂序**、**錯誤時沒有完成整個 burst**、**WSTRB 處理錯誤**、**reset 期間 VALID 不為 0**。

逐項：
1. VALID 拉起後在 READY 之前撤回 → 違反規格。
2. 握手前改變 ADDR/DATA → 接收端可能取到錯值。
3. WLAST 不在第 AWLEN+1 拍，或 RLAST 位置錯誤。
4. B 在 AW 或 WLAST 握手之前送出。
5. INCR 跨 4KB、WRAP 長度不是 2/4/8/16、WRAP 起始位址未對齊。
6. 同 ID 的讀/寫回應順序不符。
7. SLVERR 時 slave 少回 R 拍或少收 W 拍。
8. 忽略 WSTRB 造成 byte 寫入錯誤；narrow transfer lane 錯誤。
9. reset 期間或剛釋放時 xVALID 不是 0（規格要求 reset 期間 VALID 為 low）。
10. 輸出到輸入有組合迴路（READY → VALID 的組合依賴）。

工具：
- ARM AMBA SVA / VIP（Synopsys、Cadence）、formal 的 AXI property（例如 JasperGold AXI ABVIP）。

> 面試加分：說出自己 debug 過的真實案例，例如「DMA 跨 4KB 沒切 burst，DECERR 只在某些 buffer 位址出現」。
`);
})();
// ================= 數位 IC 面試題庫：APB、AHB、CDC =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- APB ----------------
Q('apb', 3, 1, 'APB 的一筆傳輸怎麼進行？SETUP 和 ACCESS phase 各做什麼？', String.raw`
= APB 每筆傳輸至少 **2 個時脈**：**SETUP phase**（PSEL=1、PENABLE=0，放好 PADDR/PWRITE/PWDATA）→ **ACCESS phase**（PENABLE=1），在 ACCESS 期間 **PREADY=1 的那拍完成傳輸**；PREADY=0 時停在 ACCESS 插入等待。

狀態機（master/bridge 端）：
- **IDLE**：PSEL=0。
- **SETUP**：有傳輸要做時進入，PSEL=1、PENABLE=0，只停一拍。
- **ACCESS**：PENABLE=1，位址、控制、寫資料保持不變。PREADY=1 時完成：若還有下一筆就回 SETUP，沒有就回 IDLE。

訊號穩定性規則：
- SETUP 到 ACCESS 結束之間 PADDR、PWRITE、PWDATA、PSEL 不能變。
- 讀資料 PRDATA 在 ACCESS 的最後一拍（PREADY=1）被取樣。

> 背靠背傳輸也一定要經過 SETUP，所以 APB 最快 2 拍一筆，換來的是極簡的 slave 設計和低功耗。
`, String.raw`
            __    __    __    __    __    __
 PCLK    __|  |__|  |__|  |__|  |__|  |__|  |
 PADDR   ----X===A1===========X----------
 PWRITE  ----X===1============X----------
                 __________________
 PSEL    _______|                  |_______
                       ____________
 PENABLE _____________|            |_______
                             ______
 PREADY  ___________________|      |_______   (插入 1 拍等待)
          IDLE | SETUP | ACCESS(wait)|ACCESS| IDLE
`, 'txt');

Q('apb', 3, 1, 'APB2、APB3、APB4、APB5 各新增了什麼訊號？', String.raw`
= **APB2**：最基本（PSEL、PENABLE、PADDR、PWRITE、PWDATA、PRDATA），固定兩拍。**APB3** 加 **PREADY（等待）**和 **PSLVERR（錯誤）**。**APB4** 加 **PPROT（保護屬性）**和 **PSTRB（寫入 byte strobe）**。**APB5** 加 **PWAKEUP**、**User 訊號（PAUSER 等）**、**parity 保護**等。

| 版本 | 新增 | 用途 |
| APB2（AMBA 2） | — | 固定 2 拍 |
| APB3（AMBA 3） | PREADY、PSLVERR | 慢週邊等待、錯誤回報 |
| APB4（AMBA 4） | PPROT[2:0]、PSTRB | TrustZone/特權保護、部分 byte 寫入 |
| APB5（AMBA 5） | PWAKEUP、PAUSER/PWUSER/PRUSER/PBUSER、parity 訊號 | 低功耗喚醒、自訂側資訊、功能安全 |

> 安全 IP 必提：**PPROT[1] = Non-secure**，週邊靠它判斷是不是 Secure world 存取（和 AxPROT 相同定義）。
`);

Q('apb', 2, 1, 'PREADY 的作用是什麼？slave 什麼時候需要拉低 PREADY？', String.raw`
= PREADY 讓 slave **延長 ACCESS phase（插入 wait state）**。slave 還沒準備好資料或還沒完成寫入時拉低 PREADY，master 會停在 ACCESS 直到 PREADY=1 才完成。

需要 wait state 的情況：
- 存取慢速記憶體（例如 OTP、eFuse、flash 控制器暫存器）。
- 暫存器實際位在另一個時脈域，要經過 handshake 才能讀寫。
- 加解密 IP 的某些狀態要等運算結束才能讀（不過通常設計成 status 輪詢，而不是長時間拉低 PREADY，以免卡住 bus）。

注意：
- PREADY 只在 ACCESS phase（PSEL & PENABLE）才有意義；SETUP 時的值被忽略。
- 不需要等待的 slave 可以把 PREADY 綁 1。
- 長時間不放 PREADY 會讓整條 APB 甚至上游 bridge 被卡住，系統最好有 timeout 機制。
`);

Q('apb', 2, 2, 'PSLVERR 什麼時候有效？slave 回錯誤時 master 要怎麼處理？', String.raw`
= PSLVERR **只在傳輸最後一拍有效**：PSEL=1、PENABLE=1、PREADY=1 的那拍。其他時候的值沒有意義（規格建議但不強制保持 0）。回錯誤時，**寫入可能已經或沒有改變暫存器（規格不保證）**，讀回的 PRDATA 無效。

錯誤來源：
- 存取不存在的位址。
- 寫唯讀暫存器、權限不足（例如 Non-secure 寫 Secure-only 暫存器）。
- 週邊內部錯誤（例如 FIFO overflow）。

master/bridge 處理：
- AXI2APB bridge 把 PSLVERR 轉成 AXI 的 **SLVERR**（BRESP/RRESP = 2'b10）。
- 系統可產生 bus error 中斷，讓軟體記錄錯誤位址。

> 安全考量：有些設計對 Non-secure 存取 Secure 暫存器「回 OKAY 但寫無效、讀回 0」，避免攻擊者藉錯誤回應探測暫存器是否存在；也有設計回 PSLVERR 讓錯誤可追蹤。兩者是安全策略取捨。
`);

Q('apb', 2, 1, '為什麼 APB 適合低速、低功耗週邊？', String.raw`
= APB **沒有管線、沒有 burst、只有一組控制訊號**，slave 介面極為簡單，**閘數少**；而且**只有被選到的 slave（PSEL）訊號會切換**，PENABLE 在每筆傳輸只切換一次，**切換活動少、功耗低**。

具體原因：
- slave 只需要「解碼 + 暫存器」邏輯，不需要 FIFO 或位址管線。
- PADDR/PWDATA 在傳輸期間保持不變，訊號翻轉少。
- 時脈可以降頻或在沒有傳輸時 clock gating。
- APB5 的 PWAKEUP 可以讓週邊在無傳輸時關掉時脈，有傳輸前才喚醒。

適用週邊：UART、SPI、I2C、GPIO、Timer、Watchdog、PWM，以及各 IP 的設定/狀態暫存器。
`);

Q('apb', 3, 2, '請寫一個 APB slave 的暫存器 RTL（支援 PREADY、PSLVERR、PSTRB）。', String.raw`
= 寫入在 **PSEL & PENABLE & PWRITE（& PREADY）** 那拍依 PSTRB 更新暫存器；讀取用 PADDR 組合選出 PRDATA；無效位址回 PSLVERR。不需要等待時 PREADY 綁 1。

設計要點：
- 寫入時機選在 ACCESS phase（PENABLE=1），確保位址和資料穩定。
- PRDATA 可以組合輸出（在 ACCESS 被取樣），或在 SETUP 時先暫存（時序較好）。
- 依 PPROT[1] 保護 Secure 暫存器。
- 讀可清除（read-to-clear）暫存器要用「讀取完成那拍」去清，不能在 SETUP 就清。
`, String.raw`
module apb_regs (
  input             pclk, presetn,
  input             psel, penable, pwrite,
  input      [7:0]  paddr,
  input      [31:0] pwdata,
  input      [3:0]  pstrb,
  input      [2:0]  pprot,
  output     [31:0] prdata,
  output            pready,
  output            pslverr
);
  reg  [31:0] ctrl, key0;
  wire        acc     = psel & penable;              // ACCESS phase
  wire        hit_c   = (paddr == 8'h00);
  wire        hit_k   = (paddr == 8'h10);
  wire        ns      = pprot[1];
  wire        bad     = !(hit_c || hit_k) || (hit_k && ns);   // NS 不能碰 key
  assign pready  = 1'b1;
  assign pslverr = acc & bad;
  integer b;
  always @(posedge pclk or negedge presetn)
    if (!presetn) begin ctrl <= 0; key0 <= 0; end
    else if (acc && pwrite && !bad)
      for (b = 0; b < 4; b = b + 1) if (pstrb[b]) begin
        if (hit_c) ctrl[b*8 +: 8] <= pwdata[b*8 +: 8];
        if (hit_k) key0[b*8 +: 8] <= pwdata[b*8 +: 8];
      end
  assign prdata = hit_c ? ctrl : 32'd0;              // key 永遠讀回 0
endmodule
`);

Q('apb', 2, 2, '請寫出 APB master（或 bridge）的狀態機。', String.raw`
= 三個狀態：**IDLE → SETUP → ACCESS**。有請求就進 SETUP（PSEL=1、PENABLE=0）；下一拍一定進 ACCESS（PENABLE=1）；ACCESS 中 PREADY=1 時完成，有下一筆回 SETUP，沒有回 IDLE；PREADY=0 停留在 ACCESS。

注意：
- SETUP 只停一拍，這是規格固定的。
- 位址、寫資料在進入 SETUP 時鎖存，直到 ACCESS 完成都不能改。
- PSEL 依位址解碼成多個 PSELx。
`, String.raw`
localparam IDLE = 2'd0, SETUP = 2'd1, ACCESS = 2'd2;
reg [1:0] st;
always @(posedge pclk or negedge presetn)
  if (!presetn) st <= IDLE;
  else case (st)
    IDLE:   if (req) st <= SETUP;
    SETUP:  st <= ACCESS;
    ACCESS: if (pready) st <= req_next ? SETUP : IDLE;
    default: st <= IDLE;
  endcase
always @(posedge pclk)
  if ((st == IDLE && req) || (st == ACCESS && pready && req_next)) begin
    paddr <= req_addr; pwrite <= req_wr; pwdata <= req_wdata;   // 進入 SETUP 時鎖存
  end
assign psel    = (st != IDLE);
assign penable = (st == ACCESS);
assign done    = (st == ACCESS) && pready;     // prdata / pslverr 在這拍取樣
`);

Q('apb', 2, 1, 'APB 連續兩筆傳輸，最少需要幾個時脈？可以省掉 SETUP 嗎？', String.raw`
= 每筆最少 **2 個時脈**，連續兩筆最少 4 個時脈。**不能省掉 SETUP**：每筆傳輸都必須先經過 PENABLE=0 的 SETUP phase。但連續傳輸時 **PSEL 可以一直保持為 1**（不必回 IDLE），只有 PENABLE 每筆從 0 變 1。

背靠背時序：SETUP1 → ACCESS1 → SETUP2 → ACCESS2。

這也是 APB 頻寬低的原因：
- 32-bit APB @ 100 MHz，最高 4 B × 50 M 筆/秒 = 200 MB/s，加上 wait state 更低。
- 所以大量資料（加解密的資料區塊）不走 APB，只走設定暫存器；資料用 AXI/AHB DMA 或 stream 介面。
`);

Q('apb', 2, 2, 'PPROT 在系統安全中怎麼用？什麼是 TZPC？', String.raw`
= PPROT[2:0] 與 AxPROT 定義相同：[0] 特權、[1] **Non-secure**、[2] 指令。APB 週邊依 PPROT[1] 判斷存取者是不是 Secure world。**TZPC（TrustZone Protection Controller）**是一組 Secure-only 的設定暫存器，用來**設定每個週邊是 Secure 或 Non-secure**，控制 bridge/防火牆是否放行 Non-secure 存取。

運作方式：
- Secure 開機程式（例如 BL1/BL2）設定 TZPC，把 crypto engine、key storage、OTP 控制器、Secure timer 等設成 Secure-only。
- Non-secure 存取這些週邊時，APB bridge 或週邊本身回 PSLVERR（或讀 0 寫忽略）。
- 週邊內部也可以更細：同一個 crypto IP 中，key 暫存器 Secure-only，資料與 status 暫存器 Non-secure 可存取。

設計重點：
- PPROT 必須一路從 CPU（AxPROT）經 interconnect、AXI2APB bridge 正確傳到週邊，任何一層弄丟都會造成安全漏洞。
- TZPC 自己的暫存器只能被 Secure 寫入，可以加上 lock bit，設定完後鎖住直到 reset。

> 這題很適合帶出你的 REE/TEE 經驗：「我們的 crypto IP 在 Secure 與 Non-secure 各有一組 context，key slot 只在 Secure 可見。」
`);

Q('apb', 1, 2, 'APB4 的 PSTRB 在讀取時應該是什麼值？為什麼？', String.raw`
= **讀取時 PSTRB 必須全部為 0**（規格要求）。PSTRB 只用於寫入，表示哪些 byte lane 有效；讀取一律回傳整個 PRDATA 寬度。

原因與實作：
- 讀取沒有部分讀的概念，slave 回整個 word，master 自己選需要的 byte。
- bridge 把 AXI 讀轉 APB 時要把 PSTRB 設 0；寫時從 WSTRB 帶過來。
- slave 寫入邏輯要用 PWRITE 和 PSTRB 一起判斷。

! 常見錯誤：slave 只看 PSTRB 不看 PWRITE，如果 master 不小心在讀取時帶了非零 PSTRB，就可能誤寫。
`);

Q('apb', 2, 2, 'APB 跑在比 AXI 慢的時脈上，bridge 要怎麼處理？', String.raw`
= 兩種情況：**同步分頻（例如 PCLK = HCLK/2，邊沿對齊）**，bridge 可用 **PCLKEN（clock enable）**對齊，不需要同步器；**非同步時脈**，bridge 內部要用 **AFIFO 或 handshake** 做 CDC。

同步分頻做法：
- 整個 bridge 跑在快時脈，用一個 enable 訊號表示「這拍是 PCLK 的上升沿」，APB 訊號只在 enable 時變化。
- 時序上 APB 路徑可以設 multicycle path。

非同步做法：
- AXI 端把請求（位址、資料、讀寫）放進 AFIFO 或用 req/ack handshake 傳到 PCLK 域。
- APB 完成後把回應（PRDATA、PSLVERR）再送回 AXI 時脈域。
- 每筆延遲增加數個時脈，但 APB 本來就是低速存取，影響不大。

> 低功耗設計中，APB 子系統常在不同 power domain，閒置時可以關時脈或關電，bridge 要處理「目標 domain 沒電」時回錯誤，不能讓 bus 卡死。
`);

Q('apb', 3, 2, '暫存器有哪些常見存取型態（RW、RO、W1C、RC…）？中斷狀態暫存器怎麼設計？', String.raw`
= 常見型態：**RW**（可讀寫）、**RO**（唯讀，反映硬體狀態）、**WO**（只寫，例如 command）、**W1C**（寫 1 清除，常用於中斷狀態）、**W1S**（寫 1 設定）、**RC**（讀取後清除）、**W1P / self-clear**（寫 1 產生一拍脈衝，例如 start）。中斷狀態通常是 **raw status（W1C）+ enable mask + masked status**。

中斷暫存器設計：
- **INT_RAW**：硬體事件發生時設 1，軟體寫 1 清除（W1C）。同一拍「硬體設定」與「軟體清除」同時發生時，**硬體設定優先**，避免漏掉事件。
- **INT_EN**：RW，軟體決定哪些中斷要送出。
- **INT_STATUS**：RO，= INT_RAW & INT_EN。
- 中斷輸出 = |INT_STATUS（level 型）。

為什麼不用 RC（讀清除）？
- 讀清除有副作用：debugger 讀一下就把中斷清掉、預取或推測讀取會造成錯誤。W1C 比較安全，也支援只清除特定 bit。

> 加解密 IP：運算完成（done）、錯誤（tag mismatch、key 無效、DMA error）通常各一個中斷 bit，W1C 設計。
`, String.raw`
// W1C 中斷狀態：硬體設定優先於軟體清除
always @(posedge clk or negedge rst_n)
  if (!rst_n) int_raw <= 0;
  else        int_raw <= (int_raw & ~(wr_int_raw ? wdata[N-1:0] : {N{1'b0}})) | hw_event;
assign int_status = int_raw & int_en;
assign irq        = |int_status;

// self-clear 的 start 脈衝
always @(posedge clk) start_pulse <= wr_ctrl && wdata[0];
`);

// ---------------- AHB ----------------
Q('ahb', 3, 1, 'AHB 的位址相（address phase）和資料相（data phase）是什麼？為什麼叫管線？', String.raw`
= AHB 每筆傳輸分兩相：**位址相**放 HADDR、HTRANS、HWRITE、HSIZE、HBURST 等控制訊號；**資料相**在下一拍傳 HWDATA/HRDATA。**下一筆的位址相和這一筆的資料相重疊**，所以是兩級管線，每拍都能完成一筆傳輸。

時序（無等待）：
- 第 1 拍：A 的位址相。
- 第 2 拍：A 的資料相 + B 的位址相。
- 第 3 拍：B 的資料相 + C 的位址相。

HREADY 延長資料相：
- slave 拉低 HREADYOUT 時，目前的資料相延長，**同時下一筆的位址相也必須保持不變**（管線停住）。

> 設計 slave 的關鍵：**在位址相（HSEL & HREADY & HTRANS 有效）時把位址與控制訊號鎖存起來**，到資料相再用；因為資料相時 HADDR 已經是下一筆的位址。
`, String.raw`
          __    __    __    __    __
 HCLK  __|  |__|  |__|  |__|  |__|  |
 HADDR ===A====X===B====X===C====X====
 HWDATA -------X===dA===X===dB===X===dC
 HREADY ‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾
        | A addr | A data | B data |
                 | B addr | C addr |
`, 'txt');

Q('ahb', 3, 1, 'HTRANS 有哪四種？BUSY 和 IDLE 的差別？', String.raw`
= **IDLE（00）**：沒有要傳輸。**BUSY（01）**：burst 進行中，master 暫時沒準備好下一拍，但 burst 還沒結束。**NONSEQ（10）**：單筆傳輸或 burst 的第一拍。**SEQ（11）**：burst 的後續拍，位址與前一拍相關。

| HTRANS | 名稱 | slave 回應 |
| 00 | IDLE | 立即 OKAY、零等待，忽略傳輸 |
| 01 | BUSY | 立即 OKAY、零等待，忽略傳輸，但 burst 仍持續 |
| 10 | NONSEQ | 正常處理 |
| 11 | SEQ | 正常處理，位址 = 前一拍 + size（或 wrap） |

IDLE vs BUSY：
- IDLE 代表沒有傳輸或 burst 已結束；BUSY 只能出現在 burst 中間，代表「burst 還在，但這拍我插空」。
- BUSY 時位址要是下一拍的位址（AHB 規格），而 burst 中間插 BUSY 不會打斷 burst 類型。
- 不定長 INCR burst 可以用 BUSY 結束最後一拍（規格允許的一種特例）。

> slave 判斷有效傳輸：«HSEL && HREADY && HTRANS[1]»（NONSEQ 或 SEQ）。
`);

Q('ahb', 3, 1, 'HBURST 有哪些類型？', String.raw`
= 8 種：**SINGLE**、**INCR（不定長遞增）**、**WRAP4 / INCR4**、**WRAP8 / INCR8**、**WRAP16 / INCR16**。固定長度的有 4、8、16 拍，WRAP 會在對齊邊界繞回，INCR 不定長由 master 決定何時結束。

| HBURST | 類型 |
| 000 | SINGLE |
| 001 | INCR（不定長） |
| 010 | WRAP4 |
| 011 | INCR4 |
| 100 | WRAP8 |
| 101 | INCR8 |
| 110 | WRAP16 |
| 111 | INCR16 |

注意：
- 每拍大小由 HSIZE 決定，burst 不能跨 1KB 邊界。
- WRAP 的繞回邊界 = 拍數 × 每拍大小。例如 WRAP4、word（4 bytes），邊界 16 bytes：0x38 → 0x3C → 0x30 → 0x34。
- slave 可以不使用 HBURST（只看 HTRANS SEQ 和位址），HBURST 主要給記憶體控制器做預取優化。
`);

Q('ahb', 2, 2, 'AHB burst 為什麼不能跨 1KB 邊界？和 AXI 的 4KB 比較？', String.raw`
= AHB 規定 **burst 不能跨 1KB 位址邊界**，原因和 AXI 4KB 類似：**AHB 系統中 slave 的最小位址區間是 1KB**，限制 burst 不跨邊界，可以保證一個 burst 只對應一個 slave，decoder 不需要在 burst 中途切換 HSEL。

比較：
| 項目 | AHB | AXI |
| 邊界 | 1KB | 4KB |
| 原因 | slave 最小區間 1KB | 最小 page / slave 區間 4KB |
| 最長 burst | 16 拍（INCR 不定長） | 256 拍（INCR） |

實務：
- master（DMA）在 1KB 邊界前要結束 burst，下一拍重新用 NONSEQ 開始新 burst。
- 不定長 INCR 也必須遵守，跨邊界時重新發 NONSEQ。
`);

Q('ahb', 3, 2, 'HREADY 和 HREADYOUT 的差別是什麼？slave 為什麼要同時看 HREADY？', String.raw`
= **HREADYOUT** 是**每個 slave 自己輸出**的「我這筆資料相完成了」；**HREADY** 是**經過 multiplexor 選出的、目前資料相那個 slave 的 HREADYOUT**，廣播給 master 和所有 slave。slave 必須用 HREADY（不是自己的 HREADYOUT）來判斷**位址相是否被接受**。

為什麼？
- 假設 slave B 的位址相出現在 bus 上時，前一筆是 slave A 的資料相，A 正在插 wait state（HREADY=0）。
- 這時 B 雖然看到 HSEL_B=1，但這個位址相其實還沒被接受（管線停住），B 必須等 **HREADY=1** 那拍才鎖存位址。
- 如果 B 只看自己的 HSEL 就開始動作，會在錯誤的時間點處理，甚至處理兩次。

slave 的取樣條件：
«addr_valid = HSEL & HREADY & HTRANS[1];»

> AHB-Lite 中，slave 介面有輸入 HREADY 和輸出 HREADYOUT，由 interconnect 的 mux 選擇；單一 slave 系統則把 HREADYOUT 接回 HREADY。
`);

Q('ahb', 2, 2, 'AHB 的 ERROR 回應為什麼要兩個時脈？', String.raw`
= slave 回 ERROR 時，**第一拍 HRESP=ERROR 且 HREADY=0**，**第二拍 HRESP=ERROR 且 HREADY=1**。因為管線中下一筆的位址相已經在 bus 上，**第一拍讓 master 有時間看到錯誤並取消下一筆傳輸**（把 HTRANS 改成 IDLE），第二拍才完成。

流程：
1. 第 1 拍：HREADY=0（停住管線）、HRESP=ERROR，master 看到錯誤。
2. master 在同一拍可以把下一筆位址相改為 IDLE（取消剩下的 burst）。
3. 第 2 拍：HREADY=1、HRESP=ERROR，錯誤傳輸完成。

為什麼不一拍？
- 如果一拍完成，下一筆傳輸的位址相在同一拍被接受，master 來不及取消，錯誤後的傳輸還會繼續執行。

> AHB（非 Lite）的 SPLIT、RETRY 也都是兩拍回應；AHB-Lite 只有 OKAY 和 ERROR。
`);

Q('ahb', 2, 1, 'AHB 和 AHB-Lite 有什麼不同？', String.raw`
= **AHB-Lite 是單一 master 的 AHB 子集**：沒有仲裁器（HBUSREQ/HGRANT）、沒有 SPLIT 和 RETRY 回應、HRESP 只有 1 bit（OKAY/ERROR）。多個 master 時用 **multi-layer AHB（bus matrix）**，每個 master 各自是一個 AHB-Lite layer。

| 項目 | AHB（AMBA 2） | AHB-Lite | AHB5 |
| master 數 | 多個（共用仲裁） | 單一 | 單一（多 master 用 matrix） |
| 仲裁訊號 | HBUSREQ、HGRANT、HLOCK | 無 | 無 |
| 回應 | OKAY/ERROR/RETRY/SPLIT | OKAY/ERROR | OKAY/ERROR（+ exclusive） |
| 安全 | 只有 HPROT | HPROT | **HNONSEC** 等 |

為什麼大家用 AHB-Lite？
- SPLIT/RETRY 讓 slave 和仲裁器都很複雜，實務很少用。
- 現代 MCU（Cortex-M）都是 AHB-Lite 或 AHB5 介面，多 master 交給 bus matrix。
`);

Q('ahb', 1, 2, '多 master 的 AHB 如何仲裁？什麼時候可以切換 bus 擁有權？', String.raw`
= 傳統 AHB（AMBA 2）中，master 用 **HBUSREQ** 請求，仲裁器用 **HGRANT** 授權；授權在 **HREADY=1 的時脈邊沿**生效，新的 master 從下一個位址相開始驅動。仲裁器一般在 **burst 結束** 才切換（固定長度 burst 不可被打斷，除非提早終止），**HLOCK** 可鎖住 bus 完成不可分割的操作。

重點：
- **HMASTER**：仲裁器輸出目前擁有位址相的 master 編號，slave（支援 SPLIT 者）會用到。
- 授權切換時，資料相仍屬於前一個 master，位址相才換新 master（管線交接）。
- 仲裁演算法：固定優先、round-robin 或混合。
- **Default master**：沒有人請求時授權給某個 master，由它送 IDLE。

現代做法：
- 改用 **multi-layer AHB / bus matrix**：每個 master 一條 layer，在每個 slave 前面做仲裁，不同 master 可以同時存取不同 slave，吞吐大幅提升。
`);

Q('ahb', 2, 2, 'AHB 的 BUSY 傳輸用在什麼場景？slave 要怎麼處理？', String.raw`
= BUSY 讓 master **在 burst 中間暫停一拍**（例如 master 內部資料還沒準備好），但**不結束 burst**。slave 收到 BUSY 要**立即回 OKAY、零等待**，並**忽略這一拍**；之後 master 會用 SEQ 繼續 burst。

規則：
- BUSY 只能出現在 burst 中間（不能出現在 SINGLE 或 burst 第一拍）。
- BUSY 期間位址/控制訊號反映「下一個 SEQ 的位址」。
- slave 不能把 BUSY 當成傳輸執行，例如不能寫入記憶體、不能推進 FIFO 讀指標。
- 不定長 INCR 的最後可以用 BUSY 後接 IDLE/NONSEQ 結束。

! 常見 bug：slave 只檢查 «HTRANS != IDLE» 就當作有效傳輸，把 BUSY 也處理了。正確應檢查 «HTRANS[1]»（NONSEQ/SEQ）。
`);

Q('ahb', 2, 1, 'HSIZE 和 byte lane 怎麼對應？AHB 的寫入資料怎麼對齊？', String.raw`
= HSIZE 指定每拍大小（000=byte、001=half-word、010=word、011=double-word…）。AHB 要求**位址必須對齊 HSIZE**，資料放在對應的 **byte lane**（由位址低位決定）。AHB-Lite 沒有 write strobe（AHB5 才新增 HWSTRB），slave 要用 **HSIZE + HADDR 低位**自己算出要寫哪些 byte。

32-bit bus（little-endian）例：
| HSIZE | HADDR[1:0] | 有效 lane |
| byte | 00/01/10/11 | lane 0/1/2/3 |
| half | 00 / 10 | lane 0–1 / lane 2–3 |
| word | 00 | lane 0–3 |

slave 產生 byte enable：
«be = (HSIZE==0) ? (4'b0001 << addr[1:0]) : (HSIZE==1) ? (4'b0011 << {addr[1],1'b0}) : 4'b1111;»

> AHB 不允許非對齊傳輸（不像 AXI 有 WSTRB 處理非對齊），非對齊要由 master 拆成多筆。
`);

Q('ahb', 2, 2, 'HPROT 各 bit 的意義？AHB 怎麼支援 TrustZone？', String.raw`
= AHB-Lite 的 HPROT[3:0]：**[0] Data/Opcode**、**[1] Privileged**、**[2] Bufferable**、**[3] Cacheable**。**AHB-Lite 本身沒有 Secure 訊號**，TrustZone 是在 **AHB5 加入 HNONSEC**（1 = Non-secure）。舊系統常把 NS 資訊放在 sideband 訊號（例如 HPROT 擴充或 HAUSER）。

| bit | 0 | 1 |
| HPROT[0] | Opcode fetch | Data access |
| HPROT[1] | User | Privileged |
| HPROT[2] | Non-bufferable | Bufferable |
| HPROT[3] | Non-cacheable | Cacheable |

AHB5 擴充 HPROT 為 7 bit（加入 Modifiable、Lookup、Allocate、Shareable 等 memory type）以及 **HNONSEC**。

Cortex-M23/M33（Armv8-M）的 AHB5 介面就會輸出 HNONSEC，系統用 **MPC（Memory Protection Controller）** 和 **PPC（Peripheral Protection Controller）**依 HNONSEC 過濾存取。

> 注意 AHB 的 HPROT[0]=0 代表 opcode，和 AXI AxPROT[2]=1 代表 instruction 的極性不同，面試別搞混。
`);

Q('ahb', 1, 2, 'AHB5 相較 AHB-Lite 新增了什麼？', String.raw`
= AHB5（AMBA 5 AHB）主要新增：**HNONSEC（TrustZone 安全屬性）**、**HEXCL / HEXOKAY（exclusive access）**、**HMASTER（master 識別）**、**擴充的 HPROT memory type**、**HWSTRB（寫入 strobe）**、**User 訊號（HAUSER 等）**、**多個 slave select 的明確定義**、以及**可選的 parity 保護**。

用途：
- **HNONSEC**：Armv8-M 安全擴充（TrustZone for Cortex-M）。
- **Exclusive**：多核 Cortex-M 或 DMA 共享記憶體的同步（LDREX/STREX）。
- **HMASTER**：exclusive monitor 需要知道是哪個 master。
- **HWSTRB**：稀疏寫入。
- **Parity / 安全相關訊號**：功能安全（ISO 26262）需求。

> 若你面的是 MCU / IoT 安全晶片，AHB5 + TrustZone-M + MPC/PPC 是常見架構，值得準備。
`);

Q('ahb', 3, 2, '請寫一個 AHB-Lite slave（暫存器），並說明要注意的地方。', String.raw`
= 關鍵在**位址相取樣、資料相動作**：在 «HSEL & HREADY & HTRANS[1]» 時鎖存位址、寫入旗標、大小；下一拍（資料相）用鎖存的位址寫入 HWDATA。讀資料在資料相輸出 HRDATA。不需要等待時 HREADYOUT=1、HRESP=0。

要注意：
- **不能用資料相當下的 HADDR**，那已經是下一筆的位址。
- 判斷有效傳輸要用 **HREADY**（全域）而非自己的 HREADYOUT。
- **HTRANS[1]** 過濾 IDLE 和 BUSY。
- 讀取可以在位址相就先算好 HRDATA（用 HADDR 組合選擇再暫存），或在資料相用鎖存位址組合輸出。
- 錯誤回應要做兩拍 ERROR。
`, String.raw`
module ahbl_regs (
  input             hclk, hresetn,
  input             hsel, hready, hwrite,
  input      [1:0]  htrans,
  input      [2:0]  hsize,
  input      [7:0]  haddr,
  input      [31:0] hwdata,
  output reg [31:0] hrdata,
  output            hreadyout,
  output            hresp
);
  reg [31:0] r0, r1;
  reg        wr_d;            // 資料相：是否為寫
  reg [7:0]  addr_d;
  wire       valid = hsel & hready & htrans[1];   // 位址相被接受
  always @(posedge hclk or negedge hresetn)
    if (!hresetn) begin wr_d <= 0; addr_d <= 0; end
    else if (hready) begin             // 管線前進時才更新
      wr_d   <= valid & hwrite;
      addr_d <= haddr;
    end
  always @(posedge hclk or negedge hresetn)          // 資料相寫入
    if (!hresetn) begin r0 <= 0; r1 <= 0; end
    else if (wr_d) case (addr_d[3:2])
      2'd0: r0 <= hwdata;
      2'd1: r1 <= hwdata;
    endcase
  always @(posedge hclk)                             // 位址相就準備讀資料
    if (valid && !hwrite) hrdata <= (haddr[3:2] == 2'd0) ? r0 : r1;
  assign hreadyout = 1'b1;
  assign hresp     = 1'b0;
endmodule
`);

Q('ahb', 2, 2, 'AHB slave 插入 wait state 時，master 和其他 slave 會受到什麼影響？', String.raw`
= slave 拉低 HREADYOUT 時，HREADY=0 廣播到整個 bus：**master 必須保持下一筆的位址相不變**、**寫資料保持不變**，**所有 slave 都不能接受新的位址相**。整條管線停住，直到 HREADY=1。

影響：
- 單層 AHB 中，一個慢 slave 會拖住整條 bus，其他 master 也無法使用（這也是 multi-layer matrix 的動機）。
- 寫傳輸：HWDATA 在 wait 期間必須維持。
- 讀傳輸：HRDATA 只在 HREADY=1 那拍有效。

設計建議：
- 慢速 slave（例如 flash）用預取 buffer 減少 wait。
- 長時間等待的操作（例如 crypto 運算）**不要用 wait state 等結果**，改用 status 輪詢或中斷，避免 bus 被卡住。
- 規格建議 slave 不要插入過多 wait state（一般 < 16 拍），否則影響系統延遲與中斷反應。
`);

Q('ahb', 1, 3, '什麼是 AHB burst 的提早終止（early burst termination）？slave 要怎麼處理？', String.raw`
= 固定長度 burst（例如 INCR8）在尚未傳完時被結束，常見原因是**多 master AHB 中 master 失去仲裁（HGRANT 被收回）**或 **slave 回 ERROR 後 master 取消剩餘傳輸**。slave 必須能接受「burst 中途變成 IDLE 或 NONSEQ」，**不能假設一定會收到完整的 N 拍**。

slave 端注意：
- 不要依賴 HBURST 預先鎖定資源或預取固定數量資料；以每拍的 HTRANS 判斷是否繼續。
- 偵測到 IDLE 或 NONSEQ 時結束目前 burst 的狀態機。
- 若 master 之後要完成剩下的拍數，會用新的 burst（通常 INCR 或 SINGLE）從斷點繼續。

AHB-Lite（單 master）：
- 不會因仲裁被打斷，但仍可能因 ERROR 被 master 取消。
`);

Q('ahb', 2, 2, 'AHB 轉 APB bridge 的設計重點是什麼？', String.raw`
= AHB2APB bridge 是 **AHB 的 slave、APB 的 master**：在 AHB 位址相鎖存位址與控制，**插入 wait state（HREADYOUT=0）** 直到 APB 的 SETUP + ACCESS（含 PREADY 等待）完成，再把 PRDATA 回傳、PSLVERR 轉成兩拍 ERROR。

設計要點：
1. **位址鎖存**：AHB 位址相有效時鎖存 HADDR、HWRITE、HPROT。
2. **寫資料**：HWDATA 在資料相才出現，所以寫入要等到資料相才能進 APB SETUP（多一拍），或者先暫存 HWDATA。
3. **Wait state**：APB 至少兩拍，bridge 要在資料相拉低 HREADYOUT 直到 APB 完成。
4. **錯誤**：PSLVERR → HRESP ERROR 兩拍回應。
5. **PSEL 解碼**：依位址產生多個 PSELx。
6. **保護屬性**：HPROT / HNONSEC → PPROT。
7. **時脈**：APB 若是分頻時脈，用 PCLKEN 對齊。

> 效能：每筆 APB 存取在 AHB 上至少佔 3 拍以上，所以頻繁的暫存器存取放在 APB 會拖慢 CPU。
`);

Q('ahb', 1, 3, '什麼是 multi-layer AHB / AHB bus matrix？有什麼好處？', String.raw`
= Multi-layer AHB 讓**每個 master 有自己的 AHB-Lite layer**，透過 **bus matrix（interconnect）**連到各 slave；**仲裁在每個 slave 的入口處進行**。不同 master 存取不同 slave 時可以**同時進行**，總頻寬隨 master 數增加。

架構：
- 每個 master 端：input stage（暫存位址相，當 master 無法立即取得 slave 時讓 master 等待）。
- 每個 slave 端：arbiter + mux，選擇哪個 master 的傳輸進入該 slave。
- decoder：依位址決定 master 要去哪個 slave port。

好處：
- 平行存取：CPU 讀 flash 同時 DMA 寫 SRAM。
- 每個 master 介面都是簡單的 AHB-Lite（不需要 HBUSREQ/HGRANT）。
- 可以只連需要的路徑（sparse matrix）省面積。

> 例：Cortex-M 系統的 I-code、D-code、System bus 加上 DMA，都透過 bus matrix 連到 flash、SRAM banks、週邊 bridge。
`);

Q('ahb', 2, 2, '設計 AHB slave 常見的錯誤有哪些？', String.raw`
= 最常見：**在資料相使用 HADDR**、**沒有用 HREADY 判斷位址相是否被接受**、**把 BUSY 當有效傳輸**、**沒有處理 IDLE 時 HSEL=1**、**ERROR 只回一拍**、**wait state 期間改變 HRDATA 或 HRESP**、**忽略 HSIZE 導致 byte 寫入錯誤**。

逐項說明：
1. 資料相用 HADDR → 寫到下一筆的位址。
2. 只看 HSEL 不看 HREADY → 前一筆 wait 時重複取樣。
3. HTRANS 只判斷「非 IDLE」→ BUSY 被執行。
4. HSEL=1 且 HTRANS=IDLE 時 slave 還在動作 → 必須回零等待 OKAY 且不做任何事。
5. ERROR 一拍完成 → 違反規格，master 無法取消後續傳輸。
6. 忽略 HSIZE → byte/half-word 寫入覆蓋整個 word。
7. reset 後 HREADYOUT 不是 1 → 規格要求 reset 期間 HREADYOUT 為高。

> 面試時可以說：「我會用 AHB VIP 或 SVA 做 protocol check，例如 ERROR 必須兩拍、HREADYOUT 為 0 時 HRESP 不能變。」
`);

// ---------------- CDC / Reset / Clock ----------------
Q('cdc', 3, 1, '什麼是亞穩態（metastability）？為什麼會發生？', String.raw`
= 當 FF 的輸入資料在**時脈邊沿附近的 setup/hold 時間窗內變化**，FF 內部的回授電路可能停在 0 和 1 之間的中間電壓，需要**不確定的時間**才會解析成 0 或 1，這段期間輸出可能振盪或是中間值，就是亞穩態。

為什麼跨時脈一定會遇到？
- 非同步時脈之間沒有固定相位關係，資料變化的時間點相對於目的時脈是隨機的，**一定有機率落在 setup/hold 窗內**，無法用 STA 避免。

亞穩態的後果：
- 後級邏輯可能看到不同的值（有些看到 0、有些看到 1），造成狀態機進入非法狀態、計數錯誤。
- 解析時間長於時脈週期時，錯誤會往後傳。

解法：
- **不能消除，只能降低機率**：用同步器（2~3 級 FF）給足夠解析時間，讓錯誤機率（1/MTBF）小到可忽略。
- 多 bit 跨時脈要用 gray、handshake、AFIFO 等結構。

> 答題時說出「setup/hold window、解析時間、MTBF 指數關係」三個關鍵字。
`);

Q('cdc', 3, 1, '兩級 FF 同步器怎麼寫？有什麼要注意的？', String.raw`
= 目的時脈下串接兩個 FF：«sync1 <= async_in; sync2 <= sync1;»，後級只能用 sync2。注意：**來源訊號要是 FF 輸出（不能有組合邏輯 glitch）**、**兩級中間不能有任何組合邏輯**、**只適用單 bit 準位訊號**、**同步器 FF 要擺在一起**、**用 library 的 sync cell 或加 ASYNC_REG 屬性**。

詳細：
- **來源要暫存**：組合邏輯輸出可能有 glitch，同步器可能剛好取到 glitch，產生假脈衝。
- **單 bit**：多 bit 各自同步會有不同延遲，可能取到不一致的組合。
- **訊號寬度**：來源訊號要至少維持目的時脈 1.5～2 個週期以上（慢到快沒問題，快到慢可能被漏掉）。
- **不要 fanout 第一級**：只有第二級（或第三級）可以送到後面的邏輯。
- **實體**：兩級 FF 放近，P&R 不能 retime 或複製同步器 FF。
`, String.raw`
module sync2 #(parameter RST_VAL = 1'b0) (
  input  clk, rst_n, d,
  output q
);
  (* ASYNC_REG = "TRUE" *) reg s1, s2;
  always @(posedge clk or negedge rst_n)
    if (!rst_n) {s2, s1} <= {2{RST_VAL}};
    else        {s2, s1} <= {s1, d};
  assign q = s2;
endmodule
`);

Q('cdc', 3, 2, '脈衝訊號要跨時脈（特別是快到慢），要怎麼做？請寫 pulse synchronizer。', String.raw`
= 快時脈的單拍脈衝可能比慢時脈週期還短，直接同步會**漏掉**。標準做法是 **toggle 同步器**：來源端每來一個脈衝就**翻轉一個 toggle FF**（把脈衝轉成準位變化），目的端用 2-FF 同步 toggle 訊號，再用**邊沿偵測（XOR 前後值）**還原成目的端的一拍脈衝。

限制：
- 兩個脈衝之間的間隔必須大於「目的端同步 + 偵測」所需時間（約 2～3 個目的時脈），否則 toggle 翻兩次會被看成沒變，漏脈衝。
- 若脈衝可能很密集，要改用 handshake（有 busy 回授）或 AFIFO / 計數器同步。

> 加分：加入 ack 回授做成 handshake pulse sync，來源端有 busy 旗標，可以保證不漏。
`, String.raw`
// 來源端（clk_a）：脈衝 -> toggle
always @(posedge clk_a or negedge rst_a_n)
  if (!rst_a_n)    tog <= 1'b0;
  else if (pulse_a) tog <= ~tog;

// 目的端（clk_b）：同步 + 邊沿偵測
(* ASYNC_REG = "TRUE" *) reg s1, s2;
reg s3;
always @(posedge clk_b or negedge rst_b_n)
  if (!rst_b_n) {s3, s2, s1} <= 3'b0;
  else          {s3, s2, s1} <= {s2, s1, tog};
assign pulse_b = s2 ^ s3;     // 每次 toggle 改變產生一拍脈衝
`);

Q('cdc', 3, 2, '請說明 req/ack handshake 跨時脈的做法，四相（4-phase）和二相（2-phase）有什麼不同？', String.raw`
= Handshake 用來安全傳遞**多 bit 資料**：來源端先把資料放好並**保持穩定**，再送出 req（單 bit 同步過去）；目的端看到 req 時取樣資料（此時資料已穩定），回 ack（同步回來）；來源端看到 ack 才能換下一筆。**四相**：req 拉高 → ack 拉高 → req 拉低 → ack 拉低，一筆來回四次同步。**二相**：req/ack 都用 toggle 表示事件，一筆只需來回兩次同步，比較快但邏輯稍複雜。

比較：
| 項目 | 四相 | 二相 |
| 一筆需要的同步次數 | 4（req↑、ack↑、req↓、ack↓） | 2（req toggle、ack toggle） |
| 延遲 | 較長 | 較短 |
| 邏輯 | 準位判斷，直觀 | 需要邊沿偵測（XOR） |
| reset 恢復 | 容易 | 兩邊 toggle 狀態要一致 |

為什麼資料不用同步？
- 資料在 req 被目的端看到之前就已經穩定，且直到 ack 回來前都不變，所以目的端取樣時不會遇到變化 → 資料路徑可視為 multicycle / max delay 約束。
`, String.raw`
// 四相 handshake（來源 clk_a）
always @(posedge clk_a or negedge rst_a_n)
  if (!rst_a_n) begin req <= 0; busy <= 0; end
  else if (!busy && send) begin data_hold <= data_in; req <= 1; busy <= 1; end
  else if (req && ack_sync)    req  <= 0;     // 看到 ack 高，放下 req
  else if (!req && !ack_sync)  busy <= 0;     // ack 也回到 0，一筆完成

// 目的 clk_b
always @(posedge clk_b or negedge rst_b_n)
  if (!rst_b_n) ack <= 0;
  else if (req_sync && !ack) begin data_out <= data_hold; valid_b <= 1; ack <= 1; end
  else begin valid_b <= 0; if (!req_sync) ack <= 0; end
`);

Q('cdc', 2, 2, '什麼是 MCP（Multi-Cycle Path）formulation 的 CDC 方法？', String.raw`
= MCP 方法：**多 bit 資料直接跨時脈、不經同步器**，但**另外送一個同步過的 enable/load 訊號**；資料保持穩定至少數個目的時脈，目的端在 enable 那拍才取樣資料。因為取樣時資料早已穩定，所以不會有亞穩態，資料路徑在 STA 上當作多週期路徑處理。

做法：
1. 來源端更新資料暫存器，並 toggle 一個 load 訊號。
2. load 經 2-FF 同步 + 邊沿偵測產生目的端 enable。
3. 目的端在 enable 時把資料暫存器載入。
4. 來源端保證在目的端取樣前不再改變資料（通常加 ack 回授 → 就是 handshake）。

常見 recirculation mux 寫法：
- «dst_data <= en ? src_data : dst_data;»（MUX 回授保持）。CDC 工具能辨識這種「MUX synchronizer」結構。

> MCP 和 handshake 的差別：MCP 有時只是單向（靠系統保證資料夠久才變），handshake 有 ack 回授確保安全。
`);

Q('cdc', 3, 2, '快時脈的訊號傳到慢時脈，和慢傳到快有什麼不同？要怎麼確保不漏掉？', String.raw`
= **慢到快**：來源訊號持續時間至少一個慢週期，一定比快時脈週期長，2-FF 同步一定取得到。**快到慢**：來源訊號可能只維持一個快週期，比慢時脈週期短，**可能在兩個慢時脈邊沿之間出現又消失，被完全漏掉**。

快到慢的解法：
1. **延長訊號（pulse stretching）**：來源端把訊號延長到至少 **1.5 倍目的時脈週期**（常用規則：至少跨過 3 個目的時脈邊沿，以涵蓋亞穩態加上相位不確定）。
2. **Toggle 同步器**：把事件轉成準位變化，不會漏（只要事件不太密集）。
3. **Handshake**：來源保持直到收到 ack。
4. **AFIFO / 計數器**：事件很多時，用格雷碼計數器同步事件數量。

「三邊沿規則」：
- 為了保證被取樣到，訊號寬度要 ≥ 1.5 × 目的週期；保守做法要求能被目的時脈的連續三個邊沿看到。

> 面試時強調：「CDC 工具會檢查 fast-to-slow 的脈衝寬度，但最好在設計上就用 toggle 或 handshake 結構。」
`);

Q('cdc', 2, 3, '什麼是 reconvergence（再匯聚）問題？怎麼避免？', String.raw`
= 多個訊號**各自經過同步器**跨到同一個時脈域後，又在目的端**組合在一起使用**（例如兩個控制 bit 各自同步後去決定狀態機），因為各同步器的延遲可能差一拍（亞穩態解析不同），目的端會看到**來源端從未出現過的組合**，造成錯誤。

例子：
- 來源端同時把 a、b 從 00 改成 11。
- a 的同步器解析快、b 慢一拍，目的端短暫看到 10 → 狀態機進入錯誤分支。

避免方法：
- **多 bit 相關訊號不要分開同步**：用 gray code（每次只變 1 bit）、handshake、AFIFO、或「資料 + 單一 enable」的 MCP。
- 把多個控制訊號編碼成一個（例如先在來源端產生一個狀態，再只同步一個 enable）。
- **散布在不同模組的同步器**也可能匯聚，CDC 工具的 reconvergence 檢查要 review。

> Reconvergence 也包括「同一個訊號同步兩次（兩個同步器）」後在下游比較，兩份可能差一拍。所以一個 CDC 訊號只同步一次，同步後再 fanout。
`);

Q('cdc', 2, 2, '為什麼組合邏輯的輸出不能直接送進同步器？', String.raw`
= 組合邏輯在輸入變化時可能產生 **glitch（短暫的錯誤脈衝）**。在同一時脈域內，STA 保證 glitch 在取樣前就消失；但跨時脈時目的時脈的取樣時間是任意的，**可能剛好取到 glitch**，產生來源端根本沒有的事件。

例子：
- «assign flag = a & ~b;»，a、b 同時從 0→1 變成 1→0 時，flag 理論上一直為 0，但因為路徑延遲不同可能出現一個極短的 1。
- 目的端同步器取到這個 1 → 誤觸發中斷或狀態轉換。

正確做法：
- 跨時脈前一定要**先用來源時脈的 FF 暫存**（registered output），再進同步器。

> CDC 工具的「combinational logic before synchronizer」規則就是在檢查這個問題。
`);

Q('cdc', 2, 2, 'CDC 檢查工具（如 Spyglass CDC）會檢查哪些東西？你怎麼處理違規？', String.raw`
= CDC 工具做**結構性靜態分析**：找出所有跨時脈路徑，檢查是否有**正確的同步結構**。常見檢查項：**未同步的跨越**、**組合邏輯在同步器前**、**多 bit 未用 gray/handshake**、**reconvergence**、**快到慢脈衝寬度**、**同步器 fanout 錯誤**、**reset 同步**、**clock gating / clock mux glitch**。

流程：
1. **設定**：定義 clock（含產生時脈）、clock group（哪些非同步）、reset、輸入輸出埠所屬時脈、黑盒子模組。
2. **Setup check**：確認所有 FF 都有時脈、沒有未定義時脈。
3. **結構檢查**：找出同步器（2-FF、MUX、FIFO、handshake）並分類跨越路徑。
4. **功能檢查（部分工具）**：用 formal 驗證 gray code、handshake 協定正確、資料穩定。
5. **Review violation**：
   - 真的錯 → 修 RTL。
   - 設計上安全（例如靜態設定暫存器，只在 IP 停止時改）→ 寫 **waiver** 並附理由，請 reviewer 簽核。

> 面試加分：提到「準靜態訊號（quasi-static）」如 mode 設定，通常用約束宣告並在文件註明「只能在 idle 時改」，搭配 SVA 檢查這個假設。
`);

Q('cdc', 3, 1, '同步 reset 和非同步 reset 各有什麼優缺點？', String.raw`
= **非同步 reset**：不需要時脈就能立即 reset、不佔用資料路徑；缺點是 **reset 釋放（deassert）若靠近時脈邊沿會造成亞穩態**，需要 reset synchronizer，且對 reset 線上的 glitch 敏感。**同步 reset**：reset 當成一般資料輸入，時序由 STA 檢查、可濾掉 glitch；缺點是 **需要時脈才能 reset**、**reset 邏輯在資料路徑上**（增加延遲與面積）、reset 脈衝要夠長。

| 項目 | 非同步 reset | 同步 reset |
| 需要時脈 | 不需要 | 需要 |
| 資料路徑 | 不影響 | 多一層邏輯 |
| 釋放時序 | 需 recovery/removal 檢查與同步器 | STA 一般 setup/hold |
| glitch | 敏感 | 可濾除（被時脈取樣） |
| 面積 | FF 帶 reset 腳 | 多 AND/MUX 閘 |
| 適用 | 上電、時脈可能停 | ASIC 部分流程、FPGA 偏好 |

業界常見做法：**非同步 assert、同步 deassert**（reset synchronizer），兼顧兩者優點。

> 加分：大量資料路徑的 FF（例如 datapath pipeline）可以不 reset，節省面積與 reset 網路負載，只 reset 控制路徑（valid、FSM）。安全 IP 中，**存放 key 的暫存器反而要明確 reset/zeroize**。
`);

Q('cdc', 3, 2, '請寫出 reset synchronizer（非同步 assert、同步 deassert）並說明原理。', String.raw`
= 用兩級 FF，**D 端接 1、非同步 reset 腳接外部 reset**：reset 拉低時兩級 FF **立即**清 0（非同步 assert）；reset 放開後，1 要經過兩個時脈才傳到輸出（同步 deassert），輸出的 reset 放開邊沿和時脈對齊，避免 recovery/removal 違規。

原理：
- **Assert**：rst_n_in=0 → 兩個 FF 立刻被清 0 → rst_n_out=0，不需要時脈。
- **Deassert**：rst_n_in 從 0 變 1 時可能靠近時脈邊沿，第一級 FF 的 D=1 可能產生亞穩態，第二級給解析時間，輸出在時脈邊沿後乾淨地變成 1。

注意：
- 每個時脈域各自需要一個 reset synchronizer。
- 有多個時脈域時，可能需要 **reset sequencing**（例如先放開 bus 時脈域，再放開 core）。
- DFT 模式下 reset 要能被 scan 控制（加 test mux）。
`, String.raw`
module rst_sync (
  input  clk, rst_n_in, test_mode, test_rst_n,
  output rst_n_out
);
  (* ASYNC_REG = "TRUE" *) reg r1, r2;
  always @(posedge clk or negedge rst_n_in)
    if (!rst_n_in) {r2, r1} <= 2'b00;      // 非同步 assert
    else           {r2, r1} <= {r1, 1'b1}; // 同步 deassert
  assign rst_n_out = test_mode ? test_rst_n : r2;   // DFT 時由 scan 控制
endmodule
`);

Q('cdc', 2, 2, '什麼是 recovery time 和 removal time？', String.raw`
= 它們是**非同步 reset（或 set）釋放**的時序要求，類似 setup/hold：**Recovery time**：reset 釋放必須在時脈邊沿**之前**至少多久完成（像 setup）。**Removal time**：reset 釋放必須在時脈邊沿**之後**至少多久才能發生（像 hold）。違反會讓 FF 不確定是否已離開 reset，產生亞穩態。

STA 檢查：
- 從 reset synchronizer 輸出到各 FF 的 reset 腳，工具會做 recovery/removal 檢查，和 setup/hold 一樣要 timing closure。
- reset 網路 fanout 大，常需要 reset tree（類似 clock tree）緩衝。

為什麼同步 deassert 能解決？
- reset synchronizer 的輸出在時脈邊沿後變化，到下一個邊沿有接近一個週期的時間，因此 recovery/removal 可以被 STA 檢查並滿足。

> 外部 reset 腳直接接到 FF（沒經同步器）會出現無法分析的 recovery/removal 違規，這是 CDC / RDC 的常見問題。
`);

Q('cdc', 1, 3, '什麼是 Reset Domain Crossing（RDC）？會造成什麼問題？', String.raw`
= RDC 是**同一個時脈域中，不同 reset 來源的 FF 之間的路徑**。當來源 FF 被 reset（非同步 assert）時，它的輸出會**在任意時間點改變**，即使和目的 FF 同一個時脈，目的 FF 仍可能在 setup/hold 窗內取到變化 → 亞穩態。

例子：
- 軟體可以單獨 reset 某個子模組（soft reset），該模組輸出到另一個沒有被 reset 的模組。
- soft reset assert 時輸出非同步跳變，目的端取樣可能出錯。

解法：
- **在 reset 前先隔離（isolation / clock gating）**：例如 reset 前先停止目的端取樣，或在目的端加 enable 擋住。
- **目的端也一起 reset**。
- 讓來源 reset 和目的時脈同步（同步 reset 或 reset 對齊）。
- 使用 RDC 工具（Spyglass RDC、Questa RDC）檢查。

> 安全 IP 常有「錯誤時自我 reset / zeroize」的機制，要特別注意 RDC：清除時輸出到 bus 的訊號不能產生亂碼或假 valid。
`);

Q('cdc', 3, 3, '什麼是 clock gating？為什麼不能直接用 AND 閘做 gating？ICG cell 怎麼運作？', String.raw`
= Clock gating 是在模組閒置時**關掉時脈**以省動態功耗。直接用 «gclk = clk & en» 的問題是：**en 在 clk 高準位期間變化會產生 glitch（截斷的脈衝）**，造成 FF 誤觸發。**ICG（Integrated Clock Gating）cell** 內含一個 **latch（低準位透明）+ AND**：en 只在 clk 為低時被鎖存，clk 為高時 en 不能改變 AND 的輸入，因此輸出沒有 glitch。

ICG 結構：
- latch 在 clk=0 時透明、clk=1 時保持 → en_latched 只在 clk 低準位時更新。
- gclk = clk & en_latched。
- 通常還有 **test enable（TE/SE）** 輸入：«en_latched = en | test_en»，scan 模式時強迫時脈開啟。

為什麼用 latch 不用 FF？
- latch 在整個低準位都能取到 en，時序更寬鬆；FF 只在邊沿取樣，會多一拍延遲。

實務：
- 合成工具可自動插入 ICG（«if (en) q <= d;» 的 enable FF 可轉成 clock gating）。
- 時序：en 到 ICG latch 有 clock gating setup/hold 檢查。
`, String.raw`
// ICG 行為模型（實作請用 library 的 ICG cell）
module icg (input clk, en, te, output gclk);
  reg en_l;
  always @(clk or en or te)
    if (!clk) en_l = en | te;      // clk 為低時透明
  assign gclk = clk & en_l;
endmodule
`);

Q('cdc', 3, 2, '如何設計除頻器？請寫一個除 3 且 duty cycle 50% 的除頻電路。', String.raw`
= 偶數除頻用計數器 toggle 即可得到 50%；**奇數除頻要得到 50%**，常見做法是用**上升沿計數器產生一個 duty 1/3 的波形，再用下降沿產生一個延遲半週期的版本，兩者 OR（或 AND）**，就得到 50% 的 duty。

除 3 做法：
- 上升沿計數 0→1→2→0，產生 clk_p：在計數 0 時為 1（高 1 個週期、低 2 個週期）。
- 下降沿把 clk_p 再取樣一次得到 clk_n（延遲半個週期）。
- «clk_div3 = clk_p | clk_n» → 高 1.5 週期、低 1.5 週期。

注意：
- **ASIC 中盡量不要用邏輯產生時脈**，而是用 PLL 或 clock divider cell，並在 SDC 用 «create_generated_clock» 定義。
- 產生的時脈要從 FF 輸出（或像上面由兩個 FF 的 OR，但 OR 本身可能造成 glitch 疑慮，需要確認時序關係），且要建 clock tree。
- 更常見的設計是**用 clock enable** 取代除頻時脈，整個電路仍跑在原時脈，只在 enable 時動作。
`, String.raw`
module div3_50 (input clk, rst_n, output clk_out);
  reg [1:0] cnt;
  reg       p, n;
  always @(posedge clk or negedge rst_n)
    if (!rst_n) cnt <= 0;
    else        cnt <= (cnt == 2) ? 0 : cnt + 1;
  always @(posedge clk or negedge rst_n)
    if (!rst_n) p <= 0;
    else        p <= (cnt == 2);          // 高 1 個週期
  always @(negedge clk or negedge rst_n)
    if (!rst_n) n <= 0;
    else        n <= p;                    // 延遲半個週期
  assign clk_out = p | n;                  // 高 1.5、低 1.5 週期
endmodule
`);

Q('cdc', 2, 2, '兩個時脈「同頻但不同源」或「由同一 PLL 分頻」，要當同步還是非同步處理？', String.raw`
= 判斷依據是**相位關係是否固定且可被 STA 分析**：**同一個來源（同一 PLL）產生的整數倍/分頻時脈**，相位固定 → **同步時脈**，可以直接做 STA（必要時設 multicycle）。**不同來源的時脈**（不同 PLL、外部晶振、恢復時脈）即使**標稱同頻**，也會因頻率誤差（ppm）而相位漂移 → **非同步**，必須用 CDC 結構。

SDC 對應：
- 同步：«create_generated_clock» 定義分頻時脈，工具自動分析跨時脈路徑。
- 非同步：«set_clock_groups -asynchronous -group {clkA} -group {clkB}»，同時設計上必須有同步器。
- 互斥（同一時間只有一個存在，例如 clock mux 的兩個輸入）：«set_clock_groups -physically_exclusive / -logically_exclusive»。

> 陷阱題：「同頻不同源，可以不加同步器嗎？」→ 不行。ppm 誤差讓相位慢慢漂移，總有時刻會進入 setup/hold 窗。
`);

Q('cdc', 2, 2, 'CDC 路徑在 STA 中要怎麼處理？可以全部 set_false_path 嗎？', String.raw`
= 非同步時脈之間通常用 «set_clock_groups -asynchronous» 讓 STA 不檢查跨時脈的 setup/hold（因為無意義）。**但不能讓這些路徑完全不受約束**：格雷碼 bus、handshake 資料、MCP 資料等**多 bit 路徑要用 «set_max_delay -datapath_only»** 限制延遲與 skew，否則 P&R 可能把某些 bit 繞得很遠，破壞 CDC 結構的前提。

原則：
- **單 bit 同步器輸入**：false path / clock group 通常可接受，但最好也給 max delay 讓同步器第一級前的延遲不要太誇張。
- **Gray code 指標**：max delay ≤ 目的（或較快）時脈週期，保證 bit 間 skew。
- **Handshake / MCP 資料**：max delay ≤ 同步所需時間（例如 2 個目的週期），保證取樣時資料已到。
- **同步器內部（第一級到第二級）**：同一時脈域，一般 STA 會檢查，要保留足夠 slack 給亞穩態解析。

> 面試回答：「clock group 讓 STA 忽略無意義的檢查，但我會對 CDC 資料路徑加 max delay datapath_only，CDC 正確性由 CDC 工具保證。」
`);

Q('cdc', 2, 2, '多 bit 資料加上一個 enable 跨時脈（MUX recirculation synchronizer）怎麼做？', String.raw`
= 來源端把多 bit 資料放在暫存器中保持不變，**只同步一個單 bit 的 enable（或 toggle）**；目的端用同步後的 enable 控制 **MUX**：enable 時載入資料，否則保持原值（recirculation）。因為資料在 enable 被看到之前已經穩定，取樣不會出錯。

條件：
- 來源資料在目的端取樣完成之前不能改變（由系統或 ack 保證）。
- enable 是 FF 輸出，經過 2-FF 同步，必要時邊沿偵測成單拍。
- 資料路徑 max delay 小於 enable 的同步延遲。

這和 handshake/MCP 的關係：
- 這就是 MCP 的具體電路；加上 ack 回授就成為 handshake。
- CDC 工具通常能自動辨識這種 MUX synchronizer 結構。
`, String.raw`
// 目的端（clk_b）
always @(posedge clk_b or negedge rst_b_n)
  if (!rst_b_n) {en_s3, en_s2, en_s1} <= 3'b0;
  else          {en_s3, en_s2, en_s1} <= {en_s2, en_s1, tog_a};   // tog_a 在來源端每次換資料就翻轉
wire load_b = en_s2 ^ en_s3;
always @(posedge clk_b)
  if (load_b) data_b <= data_a;    // data_a 早已穩定，max delay 約束
`);

Q('cdc', 2, 1, '計數器的值要跨時脈怎麼傳？', String.raw`
= 如果計數器**每次只 +1 或 −1**，把它以 **gray code 計數**（或 binary 轉 gray 後暫存），再用 2-FF 同步，目的端再轉回 binary。因為每次只變 1 bit，取樣結果只會是舊值或新值。若計數器會**一次跳多個值或任意載入**，就要改用 **handshake** 傳快照。

步驟：
1. 來源端：«cnt_gray <= bin2gray(cnt_bin_next);»（從 FF 輸出）。
2. 目的端：2-FF 同步 cnt_gray。
3. 目的端：«cnt_bin_b = gray2bin(cnt_gray_sync);»。

應用：
- AFIFO 指標（最經典）。
- 事件計數器（例如從 crypto core 時脈域把「已處理 block 數」傳到 bus 時脈域給軟體讀）。
- 時間戳記（timestamp）跨域。

! 陷阱：計數器 reset 到某值、或軟體可寫入任意值時，會一次變多 bit，gray 保證失效，要在那個時間點擋住目的端取樣。
`);

Q('cdc', 1, 3, '什麼是動態 CDC 驗證（metastability injection）？為什麼靜態 CDC 檢查還不夠？', String.raw`
= 靜態 CDC 工具只檢查**結構**是否正確（有沒有同步器），但無法保證**功能上能容忍同步器多一拍或少一拍的延遲**。**亞穩態注入**是在模擬中，於同步器第一級**隨機改變取樣結果（延遲一拍或提前）**，模擬真實硬體亞穩態解析的不確定性，檢查設計功能是否仍正確。

為什麼需要？
- RTL 模擬中同步器永遠是確定的 2 拍延遲，掩蓋了 reconvergence、handshake 協定錯誤、對延遲過度假設的 bug。
- 例如兩個分開同步的訊號，模擬時永遠同時到，實際晶片可能差一拍。

做法：
- 工具：Questa CDC-FX、VCS 的 CDC 模擬功能、或自己用 SV 寫 random delay 的同步器模型（在模擬時取代 sync cell）。
- 搭配 SVA 和 scoreboard 長時間隨機跑。

> 安全晶片、車用晶片常把動態 CDC 驗證列為 sign-off 項目之一。
`);

Q('cdc', 3, 3, '如何設計一個沒有 glitch 的 clock mux（時脈切換電路）？', String.raw`
= 直接用 MUX 切換兩個時脈，切換瞬間可能截斷時脈脈衝產生 glitch。**Glitch-free clock mux** 的做法：每個時脈各有一組 **enable FF（在該時脈的下降沿取樣）**，並且**交叉回授**：要開啟新時脈之前，必須先確認舊時脈已經關閉。對非同步時脈，enable 路徑上還要加**同步器**。

運作順序（從 clk0 切到 clk1）：
1. sel 改變 → clk0 的 enable 在 clk0 下降沿關閉（clk0 在低準位時被關掉，不會截斷高脈衝）。
2. clk0 已關閉的資訊交叉傳到 clk1 那邊（經同步），clk1 的 enable 在 clk1 下降沿開啟。
3. 輸出 = (clk0 & en0) | (clk1 & en1)，任一時刻只有一個 enable 為 1，且開關都發生在低準位。

注意：
- 切換時舊時脈必須還在跑，否則 enable 關不掉（時脈停止時會卡住）→ 需要特殊處理（例如 failsafe）。
- 實務上用 library 提供的 clock mux cell 或 glitch-free clock switch IP，並在 SDC 定義 clock 互斥。
`, String.raw`
// 非同步時脈的 glitch-free 切換（每邊兩級同步 + 下降沿 enable）
always @(posedge clk0 or negedge rst_n) if (!rst_n) {a1, a0} <= 0; else {a1, a0} <= {a0, ~sel & ~b2};
always @(negedge clk0 or negedge rst_n) if (!rst_n) a2 <= 0; else a2 <= a1;
always @(posedge clk1 or negedge rst_n) if (!rst_n) {b1, b0} <= 0; else {b1, b0} <= {b0,  sel & ~a2};
always @(negedge clk1 or negedge rst_n) if (!rst_n) b2 <= 0; else b2 <= b1;
assign clk_out = (clk0 & a2) | (clk1 & b2);
`);

Q('cdc', 1, 2, '一顆 SoC 有很多時脈域，你會怎麼規劃 CDC 策略？', String.raw`
= 從**架構階段**就規劃：盡量**減少時脈域數量與跨越點**、**統一使用經過驗證的 CDC library 元件**（sync cell、pulse sync、handshake、AFIFO）、**在模組邊界集中處理跨時脈**、並建立**CDC sign-off 流程**（靜態 CDC 工具 + waiver review + 動態驗證）。

具體做法：
1. **時脈架構文件**：列出所有時脈、來源、頻率、彼此關係（同步/非同步/互斥）。
2. **邊界原則**：每個 IP 只在介面處跨時脈（例如 bus 介面用 async bridge），內部單一時脈。
3. **標準元件庫**：團隊共用的 CDC module，已通過 formal/驗證，CDC 工具可辨識。
4. **命名與註解**：同步器實例命名規則（例如 u_sync_*），方便 review。
5. **約束**：SDC 的 clock group、max delay 與 CDC 工具設定一致。
6. **Sign-off**：每次 RTL 釋出跑 CDC/RDC，violation 清零或 waiver 經 review。
7. **Reset 規劃**：每個時脈域的 reset synchronizer、reset 順序。

> 這題偏經驗，帶入你在加解密 IP 中處理 bus clock / crypto clock / TRNG 振盪器時脈的實例最有說服力。
`);
})();
// ================= 數位 IC 面試題庫：RTL / Verilog / SV、STA =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- RTL ----------------
Q('rtl', 3, 1, 'Blocking（=）和 non-blocking（<=）有什麼差別？什麼時候用哪個？', String.raw`
= **Blocking（=）**：依序執行，後面的敘述立刻看得到新值，用於**組合邏輯**（always @* / always_comb）。**Non-blocking（<=）**：右邊在時間步開始時一起取值，時間步結束時才一起更新，用於**循序邏輯**（always @(posedge clk)）。混用會造成模擬與硬體不一致或 race condition。

例子：交換兩個暫存器
- «a <= b; b <= a;» → 正確交換（兩個 FF）。
- «a = b; b = a;» → a、b 都變成 b 的值。

移位暫存器：
- «q1 <= d; q2 <= q1; q3 <= q2;» → 三級 shift register。
- 若用 blocking 且順序寫成 «q1 = d; q2 = q1; q3 = q2;» → 合成可能只剩一級，三個都等於 d。

Cummings 的準則：
1. 循序邏輯用 «<=»。
2. 組合邏輯用 «=»。
3. 同一個 always 不要混用。
4. 同一個變數不要在多個 always 中賦值。
`);

Q('rtl', 3, 1, 'Latch 是怎麼被合成出來的？怎麼避免？', String.raw`
= 在**組合邏輯 always 區塊**中，某些條件分支**沒有給輸出賦值**（if 沒有 else、case 沒有 default 且沒列完），輸出需要「保持舊值」，合成器只好推論出 **latch**。避免方法：**在 always 開頭給預設值**、**if 一定有 else**、**case 有 default**，並使用 always_comb 讓工具報錯。

例子：
- «always @* if (en) y = a;» → en=0 時 y 要保持 → latch。
- 修正：«always @* begin y = 1'b0; if (en) y = a; end»

Latch 的壞處：
- 時序分析困難（time borrowing）、容易有 glitch。
- DFT 難處理（latch 不在 scan chain 上）。
- 多數情況是 bug 而非刻意設計。

檢查：
- 合成 log 搜尋 «Latch inferred»。
- Lint 工具（Spyglass、Verilator）規則。
- SV «always_comb» 若推論出 latch 會警告。

> 刻意使用 latch 的例子：ICG cell 內部、某些高速或低功耗設計的 latch-based pipeline。
`);

Q('rtl', 3, 1, 'Moore 機和 Mealy 機有什麼差別？各有什麼優缺點？', String.raw`
= **Moore**：輸出**只由目前狀態**決定。**Mealy**：輸出由**目前狀態和目前輸入**決定。Mealy 反應快一拍、狀態數較少，但輸出可能有 glitch、且輸入到輸出形成組合路徑；Moore 輸出穩定、時序乾淨，但常要多一個狀態、反應慢一拍。

| 項目 | Moore | Mealy |
| 輸出依據 | 狀態 | 狀態 + 輸入 |
| 反應速度 | 慢一拍 | 同一拍 |
| 狀態數 | 較多 | 較少 |
| glitch | 少（可直接用暫存器輸出） | 輸入 glitch 直接傳到輸出 |
| 時序 | 輸出路徑短 | 輸入→輸出組合路徑 |

實務：
- 輸出送到其他模組或晶片外部時，偏好 Moore 或「暫存輸出（registered output）」的 Mealy。
- 對反應速度要求高時用 Mealy，但最好把輸出暫存一拍。

> 序列偵測題（例如偵測 1011）面試官常要求你各用 Moore 和 Mealy 畫狀態圖，比較狀態數。
`);

Q('rtl', 3, 2, 'FSM 的狀態編碼（binary、one-hot、gray）怎麼選？', String.raw`
= **Binary**：用最少的 FF（log2 N），面積小，但下一狀態解碼邏輯較複雜。**One-hot**：每個狀態一個 FF，下一狀態邏輯簡單、速度快，適合 FPGA 和高速設計，但 FF 數多。**Gray**：相鄰狀態只差 1 bit，適合循序轉換的狀態機以減少切換功耗與 glitch。

| 編碼 | FF 數 | 速度 | 面積 | 適用 |
| Binary | log2 N | 中 | 小 | ASIC、狀態多 |
| One-hot | N | 快 | 大（FF） | FPGA、高頻 |
| Gray | log2 N | 中 | 小 | 順序狀態、低功耗 |
| Johnson | N/2 | 快 | 中 | 計數型狀態 |

安全設計的考量（加分）：
- **故障注入攻擊**可以讓狀態暫存器翻 bit，跳過驗證狀態（例如直接跳到「已驗證」狀態）。
- 安全 IP 常用**高漢明距離編碼**（任兩個合法狀態差多個 bit），並且**偵測非法狀態**後進入錯誤/鎖定狀態，而不是預設回 IDLE。
- 合成工具可能自動重新編碼狀態機，安全 FSM 要**關閉 FSM 自動最佳化**（例如設定 fsm_extract 關閉或使用 keep 屬性）。
`);

Q('rtl', 2, 1, 'FSM 的一段式、兩段式、三段式寫法有什麼差別？', String.raw`
= **一段式**：狀態轉移與輸出都寫在一個 clocked always。**兩段式**：一個 always 暫存 state（循序），一個 always 算 next_state 和輸出（組合）。**三段式**：狀態暫存、次態邏輯、輸出邏輯（通常暫存）分三塊。業界最常用的是**兩段式或三段式**，結構清楚、合成結果可預期。

比較：
- 一段式：輸出自然是暫存的，但次態與輸出邏輯混在一起，不易閱讀。
- 兩段式：組合輸出（Mealy/Moore 皆可），要注意 latch（給預設值）。
- 三段式：輸出用暫存器輸出，沒有 glitch，時序最好，常用於重要控制訊號。
`, String.raw`
// 三段式 FSM
typedef enum logic [1:0] {IDLE, LOAD, RUN, DONE} st_t;
st_t st, nx;
always_ff @(posedge clk or negedge rst_n)        // 1. 狀態暫存
  if (!rst_n) st <= IDLE; else st <= nx;
always_comb begin                                // 2. 次態邏輯
  nx = st;
  case (st)
    IDLE: if (start)     nx = LOAD;
    LOAD:                nx = RUN;
    RUN:  if (last_rnd)  nx = DONE;
    DONE:                nx = IDLE;
    default:             nx = IDLE;
  endcase
end
always_ff @(posedge clk or negedge rst_n)        // 3. 暫存輸出
  if (!rst_n) busy <= 1'b0; else busy <= (nx == LOAD) || (nx == RUN);
`);

Q('rtl', 3, 2, '設計一個序列偵測器，偵測輸入串流中的「1011」（可重疊）。', String.raw`
= 用 FSM 記錄「目前已比對到的前綴長度」：S0（無）、S1（1）、S2（10）、S3（101）。在 S3 收到 1 時輸出偵測成功（Mealy），並因為可重疊，跳到「1011」的最長可用後綴「1」對應的狀態 S1。

狀態轉移（Mealy）：
| 狀態 | in=0 | in=1 |
| S0 | S0 | S1 |
| S1（1） | S2 | S1 |
| S2（10） | S0 | S3 |
| S3（101） | S2 | S1，輸出 1 |

說明：
- S3 收到 0：「1010」的最長後綴前綴是「10」→ S2。
- S3 收到 1：「1011」完成，後綴「1」→ S1。

Moore 版需要多一個 S4（偵測到）狀態，輸出晚一拍。

另一種解法：用 4-bit shift register，«found = (sh == 4'b1011)»，簡單但不適合很長的樣式。
`, String.raw`
module det1011 (input clk, rst_n, din, output reg found);
  localparam S0 = 2'd0, S1 = 2'd1, S2 = 2'd2, S3 = 2'd3;
  reg [1:0] st, nx;
  always @(posedge clk or negedge rst_n)
    if (!rst_n) st <= S0; else st <= nx;
  always @* begin
    nx = S0; found = 1'b0;
    case (st)
      S0: nx = din ? S1 : S0;
      S1: nx = din ? S1 : S2;
      S2: nx = din ? S3 : S0;
      S3: begin nx = din ? S1 : S2; found = din; end   // Mealy 輸出
    endcase
  end
endmodule
`);

Q('rtl', 2, 1, '如何偵測訊號的上升沿、下降沿？', String.raw`
= 用一個 FF 存前一拍的值，**上升沿 = 現在為 1 且前一拍為 0**：«rise = sig & ~sig_d»；**下降沿**：«fall = ~sig & sig_d»；**任一邊沿**：«edge = sig ^ sig_d»。

注意：
- 如果 sig 來自其他時脈域，要**先同步**（2-FF）再做邊沿偵測，而且邊沿偵測要用同步後的訊號（同步器第二級和第三級比較）。
- 輸出是一拍寬的脈衝，可以直接當 enable。
`, String.raw`
reg sig_d;
always @(posedge clk or negedge rst_n)
  if (!rst_n) sig_d <= 1'b0; else sig_d <= sig;
assign rise = sig & ~sig_d;
assign fall = ~sig & sig_d;
assign any  = sig ^ sig_d;
`);

Q('rtl', 3, 3, '請設計一個 round-robin arbiter（N 個 request）。', String.raw`
= Round-robin：每次授權後，**上次被授權者的優先權降到最低**，下一個 requester 優先。常見實作是**雙倍寬度 mask 技巧**：把 request 依目前優先指標遮罩，先在「優先指標之後」的 request 中找第一個，找不到再從全部 request 中找第一個。

做法（mask 法）：
1. pointer 記錄目前最高優先的位置（上一次 grant 的下一個）。
2. «masked_req = req & mask»，mask 是 pointer 以上的 bit 為 1。
3. 用固定優先（找最低位的 1：«x & -x»）在 masked_req 中選出 grant；若 masked_req 為 0，則在原始 req 中選。
4. 有 grant 時更新 pointer 為 grant 的下一位。

特性：
- 公平、不會 starvation。
- 組合邏輯深度 O(N)，大 N 時可用樹狀或分層仲裁。

> 延伸：加權 round-robin（WRR）、配合 AXI QoS 的優先權仲裁、仲裁結果是否要 lock（burst 期間不切換）。
`, String.raw`
module rr_arb #(parameter N = 4) (
  input              clk, rst_n,
  input  [N-1:0]     req,
  output [N-1:0]     gnt
);
  reg  [N-1:0] mask;                      // 1 = 這些位置目前有較高優先
  wire [N-1:0] req_m  = req & mask;
  wire [N-1:0] gnt_m  = req_m & (~req_m + 1'b1);   // 取最低位的 1
  wire [N-1:0] gnt_u  = req   & (~req   + 1'b1);
  assign gnt = (|req_m) ? gnt_m : gnt_u;
  // 更新 mask：grant 的位置之上（不含自己）為 1
  always @(posedge clk or negedge rst_n)
    if (!rst_n)    mask <= {N{1'b1}};
    else if (|gnt) mask <= ~((gnt - 1'b1) | gnt);  // grant 位置以上（不含自己）設為 1
endmodule
`);

Q('rtl', 2, 2, '如何設計 priority encoder 和 leading-zero counter？', String.raw`
= **Priority encoder**：輸出最高（或最低）優先權有效 bit 的位置編號，用**由低到高的 for 迴圈覆蓋**（最後覆蓋的最高位勝出）或 casez。**Leading-zero counter（LZC）**：從 MSB 數有幾個連續的 0，常用於浮點正規化、除法；大寬度時用**樹狀結構**（分成兩半遞迴：左半全 0 時看右半）以降低邏輯深度。

寫法重點：
- for 迴圈在 always_comb 中會展開成優先權鏈，寬度大時路徑長。
- 樹狀 LZC：深度 O(log N)，例如 32-bit 分成 16+16、再 8+8……

找最低位的 1（one-hot）：«x & (~x + 1)»，很常用於仲裁。
`, String.raw`
// 最高位優先的 priority encoder
always_comb begin
  idx   = '0;
  valid = |req;
  for (int i = 0; i < N; i++)
    if (req[i]) idx = i;          // 越後面（越高位）越優先
end

// 32-bit leading zero count（簡單迴圈版）
always_comb begin
  lzc = 6'd32;
  for (int i = 0; i < 32; i++)
    if (x[i]) lzc = 31 - i;       // 最後一次覆蓋 = 最高位的 1
end
`);

Q('rtl', 2, 2, 'case、casez、casex 有什麼差別？unique 和 priority 關鍵字的作用？', String.raw`
= **case**：完全比對（包含 x、z）。**casez**：把 **z 和 ?** 當成 don't care。**casex**：把 **x、z、?** 都當 don't care。**建議用 casez（或 case inside）**，避免 casex 在模擬時把未知值 x 也當 don't care，掩蓋 bug。

casex 的危險：
- 若選擇訊號本身是 x（未初始化），casex 會把它當成匹配，模擬看起來正常，實際硬體結果不同（sim-synth mismatch）。

SV 的 unique / priority：
- **unique case**：宣告各分支互斥且涵蓋所有情況，模擬時若有重疊或沒匹配會警告；合成可做平行 MUX（parallel_case + full_case 的安全版）。
- **priority case**：宣告依順序優先，且一定有一個分支匹配，沒匹配時警告。
- 以前的 «// synopsys full_case parallel_case» 註解只影響合成不影響模擬，容易造成 mismatch，現在用 unique/priority 取代。

SV «case inside» 支援範圍與 wildcard，推薦用於新設計。
`);

Q('rtl', 2, 1, 'SystemVerilog 的 logic、always_ff、always_comb 有什麼好處？', String.raw`
= **logic** 取代 reg/wire 的混淆（可以被 assign 也可以在 always 中賦值，但單一驅動）。**always_ff** 明確表示循序邏輯，工具會檢查只能有時脈邊沿、不能推論組合邏輯。**always_comb** 表示組合邏輯：自動推論敏感列表、在時間 0 執行一次、推論出 latch 會警告、不允許其他 always 對同一變數賦值。

好處：
- 設計意圖明確，lint 和合成可以檢查錯誤。
- 避免敏感列表漏寫造成 sim-synth mismatch。
- always_latch 明確表示刻意的 latch。

其他實用 SV 設計功能：
- **enum**：狀態機易讀，模擬波形顯示名稱。
- **struct / packed struct**：把相關訊號打包（例如 AXI 通道）。
- **interface / modport**：簡化大量連線。
- **package**：共用參數、型別、function。
`);

Q('rtl', 2, 1, 'Verilog 中哪些語法不可合成？', String.raw`
= 不可合成（只能用在 testbench）：**initial 區塊（ASIC）**、**# 延遲**、**$display 等系統任務**、**fork/join**、**wait**、**force/release**、**real 型別運算**、**動態記憶體/class**、**無法在編譯時決定次數的迴圈**、**檔案 I/O**。

細節：
- **initial**：FPGA 可以用來設定暫存器初值，ASIC 不行（ASIC 要用 reset）。
- **#delay**：合成器直接忽略，所以 RTL 中加延遲會造成模擬與硬體不一致。
- **for 迴圈**：次數固定才能合成（展開成硬體）。
- **除法 / 取餘數**：除以 2 的冪次可以（移位）；一般除法某些工具可合成組合除法器但面積很大、時序差，實務上自行設計多週期除法器。
- **===、!==**：x/z 比較，不可合成。

> 面試延伸：「for 迴圈在 RTL 中代表什麼？」→ 代表**平行展開的硬體**，不是依序執行的程式。
`);

Q('rtl', 2, 2, '什麼情況會造成「模擬與合成結果不一致」（sim-synth mismatch）？', String.raw`
= 常見原因：**敏感列表不完整**、**casex / x 值處理**、**full_case / parallel_case 註解**、**initial 與 # 延遲**、**blocking/non-blocking 用錯**、**未初始化暫存器**、**組合迴路**、**多驅動**。

逐項：
1. **敏感列表漏寫**：«always @(a) y = a & b;» 模擬時 b 變化不更新 y，合成卻是 AND 閘。→ 用 «@*» 或 always_comb。
2. **casex / if (x)**：x 在模擬中的處理（if 中 x 當 false）和硬體不同，可能掩蓋 bug（X-optimism）。
3. **synopsys full_case/parallel_case**：只影響合成。
4. **# 延遲**：合成忽略。
5. **blocking 用在循序邏輯**：模擬順序相依，合成結果不同。
6. **函式中的靜態變數**、**未定義的位寬截斷**。

> 加分：提到 **X-propagation**：RTL 模擬的 X-optimism 會隱藏 reset 不完整等 bug，可以用 X-prop 模擬模式或 formal 檢查；gate-level simulation（GLS）可以抓到部分問題。
`);

Q('rtl', 2, 2, 'Verilog 模擬中的 race condition 是什麼？怎麼避免？', String.raw`
= 同一個模擬時間步中，多個 process 的執行順序由模擬器決定（不保證），如果結果依賴順序就是 race。常見情況：**多個 always 用 blocking 讀寫同一變數**、**testbench 在時脈邊沿用 blocking 驅動 DUT 輸入**。

例子：
- «always @(posedge clk) a = b;» 和 «always @(posedge clk) b = a;» → 結果取決於哪個先執行。
- testbench：«@(posedge clk) din = 1;»，DUT 在同一個邊沿取樣 din，可能取到新值或舊值。

避免：
- RTL 循序邏輯一律用 non-blocking。
- testbench 在時脈的**另一個邊沿或加小延遲**驅動訊號，或使用 SV 的 **clocking block**（定義 input/output skew）、**program block**。
- UVM driver 用 clocking block / 在 negedge 驅動。

> SV 事件排程區域（Active、Inactive、NBA、Observed、Reactive、Postponed）是延伸題，知道 NBA 區域是 non-blocking 更新、Reactive 是 program/assertion 動作即可。
`);

Q('rtl', 2, 2, 'Verilog 有號數（signed）運算要注意什麼？', String.raw`
= Verilog 中**只要運算式中有一個運算元是 unsigned，整個運算就變成 unsigned**；位寬擴展時 unsigned 補 0、signed 補符號位。常見錯誤：**signed 和 unsigned 混算**、**拼接 {} 的結果一定是 unsigned**、**部分選取（a[7:0]）結果是 unsigned**、**常數沒標 signed**。

例子：
- «wire signed [7:0] a = -8'd1; wire [7:0] b = 8'd1;» «a + b» 會被當成 unsigned 運算。
- «$signed()» / «$unsigned()» 轉型。
- 乘法：«signed [7:0] × signed [7:0]» 結果要 16 bit，宣告 «signed [15:0]»。
- 右移：«>>>» 是算術右移（signed 才會補符號位），«>>» 是邏輯右移。

位寬規則：
- 運算式位寬取最大運算元與目標的最大值（context-determined），中間結果可能被截斷，例如 «sum = (a + b) >> 1» 的進位可能遺失，要先擴展位寬。

> 在密碼運算中大多是無號數（模運算、GF(2^n)），但 DSP 或濾波器設計中 signed 錯誤很常見。
`);

Q('rtl', 2, 3, '硬體乘法器與除法器有哪些實作方式？', String.raw`
= **乘法器**：陣列乘法器（array）、**Booth 編碼**（減少部分積數量）、**Wallace / Dadda tree**（用 CSA 壓縮部分積，降低深度），最後用快速加法器相加；也可做成**多週期或管線**乘法器。**除法器**：常用**多週期迭代**（restoring / non-restoring，每拍算 1 bit 或 radix-4 每拍 2 bit）、SRT 除法，或用 Newton-Raphson 逼近倒數。

乘法器：
- **Radix-4 Booth**：部分積減半，處理 signed 方便。
- **CSA tree**：把多個部分積壓縮成兩個數（sum + carry），深度 O(log N)。
- **管線化**：大位寬（例如 RSA/ECC 的大數乘法）必須分段。

大數乘法（密碼學）：
- RSA-2048 不可能做單拍乘法器，通常用 **Montgomery 乘法**搭配 word-serial 架構（例如 64-bit × 64-bit 乘法器反覆運算）。
- Karatsuba 減少乘法次數。

除法：
- 每拍產生一個商 bit，N bit 需要 N 拍；面積小、時序好。
- 密碼學中避免除法：模約減用 Montgomery 或 Barrett reduction。

> 安全考量：乘法器/除法器的**執行時間不能依賴秘密資料**（例如提早結束），否則有 timing side channel。
`);

Q('rtl', 3, 2, '什麼是 pipelining？插入管線的好處與代價？', String.raw`
= Pipelining 是把長的組合邏輯路徑**切成多段，每段之間插入暫存器**，讓每段只需在一個時脈內完成，因此可以**提高時脈頻率與吞吐量**（每拍完成一筆）。代價是**延遲（latency）增加**、**面積/功耗增加（多了暫存器）**、以及**控制複雜度（stall、flush、hazard）**。

量化：
- 原本一段 10 ns → 最高 100 MHz，每 10 ns 一筆。
- 切成 4 段各 2.5 ns + 暫存器開銷 → 約 350 MHz，吞吐量約 3.5 倍，但每筆延遲變成 4 拍（約 11.4 ns）。

需要注意：
- 切割點要平衡各段延遲，最慢的一段決定頻率。
- 有回授（反饋）的運算（例如 CBC 模式、累加器）無法直接管線化提升吞吐，因為下一筆依賴上一筆結果。
- 背壓（ready=0）時整條管線要能停住或有 skid buffer。

> AES 例子：AES 回合可以完全展開成 10/14 級管線（一個 block 一拍輸出），適合 CTR/GCM 等可平行模式；但 **CBC 加密**因為串聯依賴，只能靠多個獨立串流交錯（interleave）才能填滿管線。
`);

Q('rtl', 3, 3, '多級 valid/ready 管線遇到下游 backpressure 時要怎麼處理？', String.raw`
= 兩種常見策略：**全域 stall**（ready 組合地往上游傳，所有級一起停）或**每級加 skid buffer／彈性管線**（ready 暫存，切斷組合路徑）。關鍵規則：**每一級在「自己是空的或下游會接收」時才能接收新資料**：«ready_i = !valid_i || ready_{i+1}»。

全域 stall 的問題：
- ready 從最後一級組合地傳到第一級，管線很長時 ready 路徑變成時序瓶頸。

解法：
1. **Bubble-collapsing 管線**：«ready_i = !valid_i || ready_{i+1}»，空的級可以補上，但 ready 仍是組合鏈。
2. **每隔幾級插 skid buffer**：把 ready 路徑切斷，代價是面積與延遲。
3. **Credit-based**：上游持有 credit 數，下游消耗後回傳 credit，適合長距離或跨時脈。
4. **FIFO 在管線末端**：管線本身不 stall，靠下游 FIFO 吸收，上游根據 FIFO 水位（almost_full）提前停止送入（需預留管線深度的空間）。

> 加解密 engine 常用方法 4：AES 管線 N 級，輸出 FIFO 深度 ≥ N，當 FIFO 剩餘空間 < N 時停止輸入新 block，管線本身不需要 stall 邏輯。
`, String.raw`
// 單級 pipeline register（bubble-collapsing）
assign in_ready = !out_valid || out_ready;
always @(posedge clk or negedge rst_n)
  if (!rst_n)        out_valid <= 1'b0;
  else if (in_ready) out_valid <= in_valid;
always @(posedge clk)
  if (in_ready && in_valid) out_data <= f(in_data);   // 這一級的運算
`);

Q('rtl', 2, 2, '面積和速度如何取捨？什麼是資源共用（resource sharing）與平行展開？', String.raw`
= **平行展開（unrolling）**：複製多份運算單元同時處理，速度/吞吐高，面積大。**資源共用（folding / iterative）**：一份運算單元多拍重複使用，面積小，但需要多個時脈完成。選擇依據**吞吐量需求、時脈頻率、面積預算、功耗**。

AES 為例（128-bit block，10 回合）：
| 架構 | 每 block 拍數 | 面積 | 用途 |
| 8-bit 串列（共用 1 個 S-box） | 數百拍 | 極小 | 智慧卡、IoT |
| 32-bit 欄位（4 S-box） | ~40–50 | 小 | MCU |
| 128-bit 迭代（16 S-box） | ~10–11 | 中 | 一般 SoC |
| 全展開管線 | 每拍 1 block | 很大 | 網通、儲存高吞吐 |

其他技巧：
- 合成工具的 resource sharing：同一 always 中互斥條件下的運算子可以共用。
- 時間多工（time multiplexing）。

> 面試回答要先問需求：「目標吞吐量是多少 Gbps、時脈多少、面積限制」，再推導架構，這是系統思考的展現。
`);

Q('rtl', 2, 1, 'parameter、localparam、generate 怎麼使用？', String.raw`
= **parameter**：模組參數，可以在實例化時覆寫，用於寬度、深度等可配置項。**localparam**：模組內部常數，不能被覆寫，通常由 parameter 推導（例如 «localparam AW = $clog2(DEPTH)»）。**generate**：根據參數**在編譯期產生不同的硬體結構**（for 迴圈複製、if 條件選擇）。

用法：
- generate for：複製 N 個實例（例如 16 個 S-box、多 channel）。
- generate if：依參數選擇不同實作（例如 «if (SECURE) ... else ...»）。
- 每個 generate 區塊要命名（label），方便階層引用和波形查看。
`, String.raw`
module xor_tree #(parameter N = 8, W = 32) (input [N*W-1:0] din, output [W-1:0] dout);
  genvar i;
  wire [W-1:0] lane [0:N-1];
  generate
    for (i = 0; i < N; i = i + 1) begin : g_lane
      assign lane[i] = din[i*W +: W];
    end
  endgenerate
  // 簡單版：迴圈 XOR
  integer k;
  reg [W-1:0] acc;
  always @* begin acc = 0; for (k = 0; k < N; k = k + 1) acc = acc ^ lane[k]; end
  assign dout = acc;
endmodule
`);

Q('rtl', 1, 2, 'RTL 中的記憶體（RAM）是怎麼被推論或實作的？ASIC 和 FPGA 有什麼不同？', String.raw`
= **FPGA**：用特定寫法（同步讀寫的陣列）讓合成工具推論成 Block RAM / Distributed RAM。**ASIC**：工具不會自動產生 SRAM，必須用 **memory compiler 產生 SRAM macro** 並在 RTL 中實例化（通常包一層 wrapper），小容量才用 FF 陣列（register file）。

ASIC 實務：
- RTL 用 wrapper（例如 «sram_1p_256x32»），模擬用行為模型，合成時換成 macro。
- 需要考慮：讀延遲（通常 1 拍）、單 port/雙 port、bit write enable、低功耗模式（retention、shutdown）、MBIST 介面、ECC。
- 小容量（< 幾百 bit）、需要每拍多埠存取時用 FF 或 latch-based register file。

FPGA 推論範例：同步讀（registered address 或 registered output）才能推論成 BRAM；非同步讀推論成 LUTRAM。

> 安全 IP：存 key 的記憶體通常用 FF 而非 SRAM（可立即清除、可加 parity、不受 SRAM 資料殘留/冷開機攻擊影響）。
`);

Q('rtl', 2, 2, '雙埠 RAM 同時讀寫同一個位址會怎樣？什麼是 read-during-write？', String.raw`
= 同一個位址同時讀寫時，讀出的值依 RAM 架構與設定不同：**read-first（old data）**、**write-first（new data / write-through）**、或**不確定（undefined / X）**。設計時要查 SRAM datasheet，必要時在 RTL 中加 **bypass（forwarding）邏輯**。

情況：
- **單 port RAM**：同一拍只能讀或寫。
- **Two-port（1R1W）**：讀寫不同 port，同位址衝突時的行為依 macro 而定，很多 ASIC SRAM 是 undefined。
- **True dual-port（2RW）**：兩個 port 都能讀寫，兩邊同時寫同位址是衝突（結果未定義）。

Bypass 邏輯：
- 若讀位址 == 寫位址且寫有效，直接把寫資料送到讀出（write-first 語意），避免讀到舊值或 X。

> FIFO 設計中，full/empty 邏輯保證不會同時讀寫同一位址；但 register file、cache 這類就要處理。
`);

Q('rtl', 2, 2, '如何設計 LFSR？LFSR 在晶片中有哪些用途？', String.raw`
= LFSR（線性回授移位暫存器）用 XOR 回授產生**偽隨機序列**；選用**本原多項式（primitive polynomial）**時，N bit LFSR 會走過 2^N − 1 個非零狀態。用途：**BIST 的測試向量產生（PRPG）與響應壓縮（MISR）**、**CRC**、**擾頻（scrambler）**、**簡單計數器**、**側通道防護的遮罩（masking）亂數來源**（但不能當密碼學安全亂數）。

兩種架構：
- **Fibonacci（外部 XOR）**：多個 tap XOR 後回到輸入，XOR 鏈可能較長。
- **Galois（內部 XOR）**：XOR 分散在各級之間，每級只一個 XOR，速度較快。

注意：
- 全 0 狀態（XOR 型）會卡死，初始值（seed）不能為 0。
- **LFSR 是線性的，不是密碼學安全的 PRNG**：觀察 2N 個輸出 bit 就能用 Berlekamp–Massey 推出整個序列。密碼用途需要 TRNG + DRBG（例如 CTR_DRBG）。
`, String.raw`
// 16-bit Galois LFSR，多項式 x^16 + x^14 + x^13 + x^11 + 1
always @(posedge clk or negedge rst_n)
  if (!rst_n)  lfsr <= 16'hACE1;                // 非零 seed
  else if (en) lfsr <= {1'b0, lfsr[15:1]} ^ (lfsr[0] ? 16'hB400 : 16'h0000);
`);

Q('rtl', 2, 2, 'CRC 的硬體怎麼實作？如何做成每拍處理多 bit 的平行 CRC？', String.raw`
= 串列 CRC 就是一個**以生成多項式為回授的 LFSR**，每拍處理 1 bit。**平行 CRC** 把串列運算**展開 W 次**（W = 每拍資料寬度），得到「下一個 CRC 狀態 = 目前狀態與 W bit 資料的 XOR 組合」，因為 CRC 是線性運算，所以展開後仍只是一堆 XOR，可用 for 迴圈在 RTL 中讓合成器展開。

做法：
- 在 always_comb 中用 for 迴圈跑 W 次串列更新，合成器會化簡成 XOR 樹。
- 也可以用矩陣法預先算出 XOR 方程式（工具或腳本產生）。

注意：
- 初始值（例如 CRC-32 用 0xFFFFFFFF）、輸入/輸出位元反轉（reflect）、最終 XOR 值要符合標準。
- 最後一拍資料不滿 W 時要依有效 byte 數處理（多組平行電路或 byte-wise）。

> CRC 只能偵測意外錯誤，**不能防止惡意竄改**（攻擊者可以重算 CRC），安全完整性要用 MAC（例如 HMAC、CMAC、GMAC）。
`, String.raw`
// 平行 CRC-32（每拍 32 bit 資料，多項式 0x04C11DB7，MSB first）
function automatic [31:0] crc32_step(input [31:0] crc, input [31:0] d);
  integer i;
  reg fb;
  begin
    crc32_step = crc;
    for (i = 31; i >= 0; i = i - 1) begin
      fb = crc32_step[31] ^ d[i];
      crc32_step = {crc32_step[30:0], 1'b0} ^ (fb ? 32'h04C11DB7 : 32'h0);
    end
  end
endfunction
always @(posedge clk) if (vld) crc <= crc32_step(crc, data);
`);

Q('rtl', 1, 3, 'ECC（Hamming / SECDED）是怎麼運作的？用在哪裡？', String.raw`
= ECC 在資料旁加上**檢查位元（parity bits）**，每個檢查位元涵蓋資料的特定位元組合。讀出時重新計算得到 **syndrome**：為 0 表示無錯；非 0 時 syndrome 的值**指出錯誤位置**，可以修正 1 bit。**SECDED**（Single Error Correct, Double Error Detect）再加一個整體 parity，可以**修正 1 bit、偵測 2 bit 錯誤**。

位元數：
- 64-bit 資料 + 8 bit ECC = 72 bit（SECDED，業界標準 DRAM/SRAM 寬度）。
- 32-bit 資料 + 7 bit。
- Hamming 檢查位元數 r 滿足 2^r ≥ m + r + 1。

用途：
- SRAM、DRAM、cache、OTP/eFuse、flash 的軟錯誤（soft error，例如粒子撞擊）保護。
- 車用功能安全（ISO 26262）要求記憶體 ECC。

安全晶片延伸：
- ECC/parity 也能偵測**故障注入**造成的位元翻轉，但 ECC 是線性碼，攻擊者若能同時翻轉多 bit 可能繞過；高安全等級會用**雙軌（dual-rail）、冗餘計算、帶 key 的 MAC** 等方式。
`);

Q('rtl', 2, 1, '二補數加減法如何判斷溢位（overflow）？無號數的進位和有號數的溢位有什麼不同？', String.raw`
= **無號數**：看最高位的**進位輸出（carry out）**，有進位就超出範圍。**有號數（二補數）**：**兩個同號數相加，結果符號卻不同**就是溢位；等價判斷為「進入最高位的進位 XOR 最高位進位輸出」。

公式（有號加法 s = a + b）：
- «overflow = (a[N-1] == b[N-1]) && (s[N-1] != a[N-1])»
- 或 «overflow = c_in_msb ^ c_out»

減法 a − b = a + (~b) + 1，判斷方式類似：a、b 異號且結果符號和 a 不同就溢位。

範例（8-bit 有號）：
- 100 + 50 = 150 → 超過 127，結果變成 −106 → 溢位。
- 8-bit 無號 200 + 100 = 300 → carry out = 1。

> 處理溢位：飽和運算（saturation）或擴展位寬，詳見飽和運算那題。
`);

Q('rtl', 1, 2, '什麼是飽和運算（saturation）？怎麼寫？', String.raw`
= 飽和運算：結果超出可表示範圍時，**夾在最大值或最小值**，而不是讓它溢位繞回。常用於 DSP、影像、音訊（避免爆音或亮點變暗點）。

做法：
1. 先用多 1 bit 的寬度計算，避免中間溢位。
2. 依結果是否超過範圍選擇最大/最小值。

有號 8-bit 加法飽和：
- 超過 127 → 127；小於 −128 → −128。
`, String.raw`
wire signed [8:0] sum9 = a + b;                    // a, b: signed [7:0]
assign sat = (sum9 >  9'sd127)  ? 8'sd127  :
             (sum9 < -9'sd128)  ? -8'sd128 : sum9[7:0];
`);

Q('rtl', 2, 2, '寫 RTL 時怎麼讓時序（timing）更好？', String.raw`
= 核心是**減少關鍵路徑上的邏輯層數與 fanout**：**暫存輸出**、**把複雜運算拆成多拍（管線）**、**把晚到的訊號放在邏輯靠後的位置**、**避免長的優先權 if-else 鏈改用平行 case / one-hot mux**、**預先計算（precompute）**、**複製高 fanout 暫存器**、**狀態機用 one-hot**。

技巧：
1. **Late-arriving signal**：«y = late ? f(a,b) : g(a,b);» 把 f、g 先算好，late 只控制最後的 MUX。
2. **if-else 鏈**：長的優先權鏈變成 N 級 MUX；若條件互斥，改 case（unique）或 AND-OR 結構。
3. **比較器/加法器**：大位寬比較可預先算好部分結果或用下一拍的值比較（例如 FIFO 用 next pointer 比較並暫存旗標）。
4. **Fanout**：一個 enable 驅動上千個 FF，複製暫存器或讓工具 buffer。
5. **避免在時脈路徑上放邏輯**、避免 latch。
6. **Retiming**：讓工具移動暫存器平衡管線（但同步器、安全相關暫存器要禁止）。

> 回答時舉實例：「我在 AES 的 MixColumns + AddRoundKey 後面插一級管線，把頻率從 X 提到 Y」。
`);

Q('rtl', 1, 2, '資料路徑的暫存器需要 reset 嗎？哪些一定要 reset？', String.raw`
= **控制路徑一定要 reset**（valid、狀態機、計數器、旗標），確保上電後行為確定。**純資料路徑**（受 valid 控制的 data 暫存器、管線中的資料）**可以不 reset**，因為無效資料不會被使用；這樣能**減少面積、reset 網路負載與功耗**。

但安全 IP 是例外：
- **存放 key、明文、中間值的暫存器**要能**清除（zeroize）**，因為上一個使用者的資料不能洩漏給下一個使用者（或 debug/scan）。
- 清除可以用 reset 或專門的 clear 訊號。
- 有些安全規範要求錯誤或 tamper 事件時在固定時間內清除所有敏感資料。

注意：
- 不 reset 的暫存器在模擬中是 X，要確認 X 不會傳到控制邏輯（X-propagation 檢查）。
- Lint 工具可能報 «register without reset»，需要 waiver 說明。
`);

Q('rtl', 1, 2, 'SystemVerilog 的 struct、interface、package 在設計中有什麼好處？', String.raw`
= **package**：集中定義參數、typedef、function，各模組 import 共用，避免重複定義不一致。**struct（packed）**：把相關訊號打包成一個型別（例如 AXI AW 通道），連線與管線暫存都變簡單。**interface + modport**：把一組匯流排訊號封裝成一個連接埠，減少大量 port 宣告錯誤，modport 定義方向。

例子：
- «typedef struct packed { logic [31:0] addr; logic [7:0] len; logic [2:0] prot; } aw_t;»
- 管線暫存：«aw_t aw_q; always_ff @(posedge clk) if (en) aw_q <= aw_d;»

注意事項：
- 部分舊工具對 interface 的合成支援不完整（尤其跨階層的 interface 與 parameterized interface），團隊要有 coding guideline。
- packed struct 的 bit 順序：第一個欄位在 MSB。

> 很多開源專案（例如 OpenTitan、PULP）大量使用 package + struct 管理匯流排與暫存器，可以舉例。
`);

Q('rtl', 2, 1, 'Glitch 是怎麼產生的？在同步設計中為什麼通常不用擔心？什麼時候要擔心？', String.raw`
= Glitch 是組合邏輯輸入變化時，**不同路徑延遲不同**，輸出在穩定前短暫出現錯誤值。在**同步設計**中，STA 保證所有路徑在下一個時脈邊沿前穩定，FF 只在邊沿取樣，所以 glitch 不影響功能。

要擔心的情況：
1. **組合邏輯輸出跨時脈**（進同步器）→ 可能被取樣成假事件。
2. **組合邏輯產生時脈或 reset**（gated clock、async reset）→ glitch 會誤觸發 FF。
3. **晶片輸出腳**（直接驅動外部）→ 外部電路可能看到 glitch。
4. **功耗**：glitch 造成額外切換，增加動態功耗。
5. **安全**：glitch 造成的功耗變化可能洩漏資訊（**glitch 是 masking 防護失效的重要原因**，見側通道題）。

解法：關鍵輸出用 FF 暫存後再輸出。
`);

// ---------------- STA ----------------
Q('sta', 3, 1, 'Setup time 和 hold time 是什麼？請寫出 setup / hold 的檢查公式。', String.raw`
= **Setup time**：資料必須在時脈邊沿**之前**穩定的最短時間。**Hold time**：資料在時脈邊沿**之後**必須維持的最短時間。Setup 檢查「資料夠不夠快到」（下一個邊沿），hold 檢查「新資料會不會太快到」（同一個邊沿）。

Setup 檢查（launch 邊沿到下一個 capture 邊沿）：
- «Tclk_launch + Tclk2q + Tcomb_max ≤ T + Tclk_capture − Tsetup − Tuncertainty»
- slack = 右邊 − 左邊 ≥ 0

Hold 檢查（同一個邊沿）：
- «Tclk_launch + Tclk2q + Tcomb_min ≥ Tclk_capture + Thold»
- slack = 左邊 − 右邊 ≥ 0

其中 Tclk_launch、Tclk_capture 是時脈到 launch FF 和 capture FF 的延遲（skew = capture − launch）。

> 關鍵觀念：setup 和時脈週期 T 有關，hold 和 T 無關。
`);

Q('sta', 3, 2, 'Setup violation 有哪些修正方法？', String.raw`
= Setup 違規代表資料路徑太慢。方法分 **RTL 層**、**合成/實體層**、**規格層**：減少邏輯層數、插入管線、換更快的 cell（upsizing、低 Vt）、改善繞線與擺放、利用有用的 skew、或降低頻率。

RTL 層：
- 插入管線暫存器、重新安排邏輯（late signal 放後面）、改用 one-hot 狀態機、預先計算、複製高 fanout 暫存器。
- 若功能允許，設定 multicycle path（例如設定暫存器每 2 拍才被用一次）。

合成/P&R 層：
- **Cell upsizing**（更大驅動力）、**Vt swap**（換 LVT/ULVT，代價是漏電）。
- **Buffer insertion** 解決長線/高 fanout。
- **Logic restructuring**、**retiming**。
- **Placement**：把關鍵路徑的 cell 放近。
- **Useful skew**：延後 capture 時脈（但會吃掉下一級的 setup）。
- 繞線：避免繞遠、使用較寬或較高層金屬（低電阻）。

規格層：
- 降低頻率、提高電壓（DVFS）。

> 面試時依「先看是哪種路徑（邏輯太深、線太長、fanout 太大、時脈 skew）」再選方法，展現分析能力。
`);

Q('sta', 3, 2, 'Hold violation 有哪些修正方法？為什麼 hold violation 比 setup 更嚴重？', String.raw`
= Hold 違規代表資料路徑太快，**修正方法是在資料路徑上插入延遲（delay cell / buffer）**、**換成較慢的 cell（HVT、小尺寸）**、或**調整時脈 skew**。Hold 更嚴重是因為**和頻率無關**：晶片做出來有 hold 違規，**降頻也救不了**，只能改版（或極少數情況靠提高電壓/溫度）。

修正：
- 在資料路徑插 buffer/delay cell（最常見，P&R 階段做）。
- 換 HVT cell 讓路徑變慢。
- 減少 capture 時脈延遲（或增加 launch 時脈延遲）：調整 skew，但可能影響其他路徑 setup。
- 注意不要因修 hold 而打壞 setup（同一條路徑 min/max 都要看）。

常見 hold 違規來源：
- 兩個 FF 直接相連（shift register、scan chain），中間沒有邏輯。
- 時脈 skew 大：capture 時脈比 launch 晚很多。
- Scan chain：shift 模式下 FF 直接串接，hold 特別容易違規。

> Hold 檢查一般在 **fast corner**（FF 製程、高電壓、低溫或依溫度反轉而定）最嚴格。
`);

Q('sta', 3, 2, 'Clock skew 是什麼？正 skew 和負 skew 對 setup、hold 有什麼影響？', String.raw`
= Clock skew = **capture FF 的時脈到達時間 − launch FF 的時脈到達時間**。**正 skew**（capture 較晚到）：**幫助 setup**（多了時間）、**傷害 hold**。**負 skew**（capture 較早到）：**傷害 setup**、**幫助 hold**。

公式回顧：
- Setup：«Tclk2q + Tcomb ≤ T + skew − Tsetup»，skew 越大越容易滿足。
- Hold：«Tclk2q + Tcomb ≥ skew + Thold»，skew 越大越難滿足。

延伸：
- **Global skew**：整個 clock tree 最大最小延遲差；**local skew**：有路徑連接的兩個 FF 之間的 skew（STA 真正關心的）。
- CTS（clock tree synthesis）目標是讓 local skew 小，或刻意使用 useful skew。
- 環狀路徑（A→B→A）時，skew 幫一邊就害另一邊，不能無限利用。
`);

Q('sta', 2, 2, 'Clock jitter 和 clock uncertainty 是什麼？在 STA 中如何處理？', String.raw`
= **Jitter**：時脈邊沿相對理想位置的**隨機時間偏移**（來自 PLL 雜訊、電源雜訊）。常見有 cycle-to-cycle jitter、period jitter。**Clock uncertainty** 是 STA 中的一個保守餘量，包含 **jitter + 尚未建 clock tree 時的 skew 估計 + 額外 margin**，用 «set_clock_uncertainty» 設定。

處理：
- **Setup**：uncertainty 從可用時間扣除（減少可用週期）。
- **Hold**：通常只計入 skew 相關的 uncertainty，jitter 對同一邊沿的 hold 影響較小（同一個邊沿 launch 和 capture，cycle jitter 抵消），但仍會設一個小 margin。
- **Pre-CTS**：uncertainty 包含預估 skew（例如 100 ps）+ jitter + margin。
- **Post-CTS**：skew 已是實際值（propagated clock），uncertainty 只保留 jitter + margin。

> 加分：PLL 規格會給 period jitter（例如 ±30 ps），系統設計時把它納入 uncertainty。
`);

Q('sta', 2, 3, '什麼是 OCV、AOCV、POCV？什麼是 CRPR？', String.raw`
= **OCV（On-Chip Variation）**：同一顆晶片上不同位置的 cell 延遲會有差異（製程、電壓、溫度局部變化），STA 對 launch 和 capture 路徑套用不同的 **derate**（例如 launch 路徑 ×1.05、capture 路徑 ×0.95）做悲觀分析。**AOCV**：derate 依**路徑深度與距離**調整（越深的路徑隨機變異互相抵消，derate 較小）。**POCV / SOCV**：用**統計方式**（每個 cell 有平均值和標準差）計算，更準確、悲觀度較低。**CRPR（Clock Reconvergence Pessimism Removal）**：launch 和 capture 時脈**共用的那一段 clock tree**，不可能同時又快又慢，要把這段 derate 造成的悲觀量移除。

CRPR 例子：
- clock root 到 buffer X 是共用段，延遲 1 ns，OCV 下 launch 算 1.05 ns、capture 算 0.95 ns，差 0.1 ns 是不真實的悲觀量。
- CRPR 把這 0.1 ns 加回 slack。

先進製程（7 nm 以下）普遍用 POCV/LVF（Liberty Variation Format）。
`);

Q('sta', 3, 2, 'PVT corner 是什麼？setup 和 hold 分別在哪個 corner 最嚴格？', String.raw`
= PVT = **Process（製程：SS/TT/FF/SF/FS）、Voltage（電壓）、Temperature（溫度）**。STA 要在多個 corner 簽核（MCMM：multi-corner multi-mode）。**Setup** 通常在**慢 corner（SS、低電壓、高溫或低溫）**最嚴格；**Hold** 在**快 corner（FF、高電壓）**最嚴格。

溫度反轉（temperature inversion）：
- 先進製程低電壓下，**低溫反而比高溫慢**，所以 setup 的最差 corner 可能是 SS + 低電壓 + **低溫（−40°C）**，不再只是高溫。

常見 sign-off corner：
| Corner | 用途 |
| SS / 0.9×VDD / −40°C 與 125°C | Setup（取最差） |
| FF / 1.1×VDD / −40°C 與 125°C | Hold |
| TT / VDD / 25°C | 典型功耗、參考 |

另外加上 **RC corner**（Cworst、Cbest、RCworst、RCbest）和 **模式**（functional、scan shift、scan capture、低功耗模式）的組合。

> 車用晶片溫度範圍到 150°C，corner 更多。
`);

Q('sta', 3, 2, 'Multicycle path 是什麼？怎麼設定？為什麼 hold 也要一起調整？', String.raw`
= Multicycle path：資料路徑**設計上允許超過一個時脈週期**才被取樣（例如只在每 N 拍的 enable 才取樣）。用 «set_multicycle_path N -setup» 放寬 setup 為 N 個週期。**設了 setup N 之後，hold 檢查邊沿預設也會往後移 N−1 拍，變得過度嚴格**，所以要再加 «set_multicycle_path N-1 -hold» 把 hold 拉回原本的邊沿。

範例（每 2 拍取樣一次）：
- «set_multicycle_path 2 -setup -from [get_pins src_reg/CK] -to [get_pins dst_reg/D]»
- «set_multicycle_path 1 -hold -from ... -to ...»

為什麼 hold 要調？
- 預設 hold 檢查在 setup capture 邊沿的前一個邊沿。setup 移到第 2 個邊沿，hold 就變成檢查第 1 個邊沿，要求資料到第 1 個邊沿後還不能變，這是不必要的限制。

使用條件：
- **RTL 必須真的保證**資料在 N 拍內不被取樣或穩定（例如 enable 控制），否則晶片會出錯。最好加 SVA 驗證這個假設。

> 不同頻率的同步時脈之間（例如 2:1 分頻）也常需要 multicycle 設定。
`);

Q('sta', 2, 1, 'False path 是什麼？什麼情況下設定 false path？', String.raw`
= False path 是**實際上不會發生、或時序不需要被檢查的路徑**，用 «set_false_path» 讓 STA 忽略。常見情況：**非同步時脈之間（更建議用 set_clock_groups）**、**靜態設定訊號（上電設定後不變）**、**邏輯上不可能同時成立的路徑（互斥 MUX）**、**測試模式專用路徑在功能模式中**。

注意：
- 設錯 false path 會讓真的路徑不被檢查，晶片出錯 → **例外約束要 review**，越少越好。
- CDC 的多 bit 路徑不要用 false path，改用 max delay（見 CDC 題）。
- 準靜態設定暫存器（例如加密模式）設 false path 前，要確保硬體只在 IP idle 時允許改（可加 SVA 或硬體鎖）。

> 業界有工具（例如 Timing constraint verification、Fishtail、PrimeTime 的 check_timing）可以驗證 false path / multicycle 是否合理。
`);

Q('sta', 2, 1, 'create_clock 和 create_generated_clock 有什麼差別？', String.raw`
= **create_clock** 定義**主要時脈來源**（晶片輸入腳或 PLL 輸出），指定週期和波形。**create_generated_clock** 定義**由主時脈衍生的時脈**（除頻器、clock mux 輸出、gated clock），指定來源時脈與分頻/倍頻關係，讓 STA 知道兩者的相位關係並正確計算延遲。

範例：
- «create_clock -name clk_core -period 2.5 [get_ports clk_in]»
- «create_generated_clock -name clk_div2 -source [get_ports clk_in] -divide_by 2 [get_pins u_div/q_reg/Q]»

為什麼不能把分頻時脈也用 create_clock？
- create_clock 會把它當成獨立的新時脈，**時脈延遲從該點重新算起**，丟失「從 source 到分頻器」的延遲，跨兩個時脈的路徑分析會錯。

其他相關：
- «set_clock_latency»（pre-CTS 估計）、«set_propagated_clock»（post-CTS 使用實際延遲）。
- «set_clock_groups»：定義非同步或互斥時脈。
`);

Q('sta', 2, 2, 'set_input_delay 和 set_output_delay 代表什麼？怎麼決定數值？', String.raw`
= 它們描述**晶片（或模組）外部的時序**：**input delay** = 外部元件從時脈邊沿到資料到達本晶片輸入腳的時間（外部 clk2q + 外部邏輯 + 板線）；**output delay** = 資料從本晶片輸出腳到外部接收元件所需的時間（板線 + 外部 setup）。STA 用它們計算 I/O 路徑在晶片內部可用的預算。

計算：
- 輸入路徑內部可用時間 ≈ T − input_delay − 內部 setup。
- 輸出路徑內部可用時間 ≈ T − output_delay − 內部 clk2q。

決定數值：
- 晶片層級：依外部元件 datasheet 和板子走線。
- **模組/IP 層級**（block-level 合成）：常用 **時間預算（budgeting）**，例如 input delay 設為 40%~60% 週期，表示上游模組會用掉這麼多時間。

也要設 min delay 給 hold 檢查：«set_input_delay -min»。
`);

Q('sta', 3, 1, '給定 Tclk2q = 0.3 ns、Tcomb = 3.2 ns、Tsetup = 0.2 ns、skew = 0，最高頻率是多少？如果 capture 時脈晚到 0.3 ns 呢？', String.raw`
= 最小週期 = Tclk2q + Tcomb + Tsetup = 0.3 + 3.2 + 0.2 = **3.7 ns**，最高頻率 ≈ **270 MHz**。若 capture 時脈晚到 0.3 ns（正 skew），最小週期 = 3.7 − 0.3 = **3.4 ns**，約 **294 MHz**，但 hold 會更緊。

推導：
- «T ≥ Tclk2q + Tcomb_max + Tsetup − skew»
- 若還有 uncertainty 0.1 ns，要再加上：T ≥ 3.8 ns（無 skew）。

延伸問 hold：
- 若 Tcomb_min = 0.1 ns、Thold = 0.1 ns、skew = 0.3 ns：
- «Tclk2q + Tcomb_min = 0.4 ≥ skew + Thold = 0.4» → slack 剛好為 0，很危險，要插延遲。

> 這種計算題面試很常見，一定要能熟練套公式並說出 skew 的雙面效果。
`);

Q('sta', 1, 3, 'Latch 的 time borrowing 是什麼？', String.raw`
= Latch 在致能（透明）期間資料可以直接通過，所以**前一級的邏輯如果太慢，可以「借用」latch 透明期間的時間**繼續傳遞，只要在 latch 關閉前（加上 setup）到達即可。這讓 latch-based 設計能**自動平衡各級的延遲**。

說明：
- FF 設計：每級都必須在固定邊沿前完成，最慢的一級決定週期。
- Latch 設計：某一級慢了，可以借下一級的時間；只要總體平均符合即可。

STA 處理：
- 工具會計算 time borrowing 量，並檢查借用後下一級是否仍滿足。
- 可設定最大可借用量（«set_max_time_borrow»）。

缺點：
- 時序分析與驗證更複雜、DFT 困難、對時脈 duty cycle 敏感。
- 現代 ASIC 多用 FF，latch 主要用在高效能處理器的關鍵路徑或 ICG。
`);

Q('sta', 1, 2, '什麼是 clock gating check？', String.raw`
= 當一個**資料訊號（enable）和時脈一起進入閘（AND/OR）**時，STA 會做 clock gating check：確保 **enable 在時脈的「非控制準位」期間才變化**，避免截斷時脈或產生 glitch。對 AND 閘，enable 必須在時脈**高準位之前**穩定（setup）且在時脈回到低準位之後才能變（hold）。

細節：
- AND 型 gating：時脈低準位時 enable 可以變化。
- OR 型 gating：時脈高準位時 enable 可以變化。
- 使用 ICG cell 時，檢查的是 enable 到 ICG 內部 latch 的 setup/hold（library 定義）。
- 工具會自動推論 gating check，也可用 «set_clock_gating_check» 調整 margin。

> 若 RTL 直接寫 AND 做 clock gating，除了這個檢查外，DFT 和 glitch 問題也很多，應使用 ICG。
`);

Q('sta', 1, 3, '什麼是 useful skew？什麼時候會用？', String.raw`
= Useful skew 是**刻意調整某些 FF 的時脈延遲**，把時間從有餘裕的路徑**借給**時序吃緊的路徑。例如延後 capture FF 的時脈，給前一級更多 setup 時間；代價是這個 FF 作為 launch 時，下一級的時間變少、hold 更緊。

使用時機：
- 某些路徑很難再優化邏輯，但相鄰級有很大 slack。
- 現代 P&R 工具（CCOpt 等）會自動做 concurrent clock and data optimization。

注意：
- 迴圈路徑上的總 skew 為零，不能無限借。
- 增加 hold 修正負擔、增加 clock tree 複雜度與功耗。
- 安全或同步器相關的 FF 通常不希望被做 useful skew。
`);

Q('sta', 2, 2, 'max transition、max capacitance、max fanout 這些 DRV 違規是什麼？怎麼修？', String.raw`
= DRV（Design Rule Violation）是 library 或設計規則對**電氣特性**的限制：**max transition**（訊號上升/下降時間不能太慢）、**max capacitance**（一個輸出驅動的負載電容上限）、**max fanout**（驅動的輸入數量上限）。違反會導致**延遲計算不準（超出 library 表格範圍）**、**功耗增加**、**訊號完整性與可靠度問題**。

修正：
- **Buffer insertion / buffer tree**：把大負載分給多個 buffer。
- **Upsizing**：加大驅動 cell。
- **拆分網路**：複製驅動暫存器（RTL 或工具做）。
- 縮短長線（改善 placement）。

為什麼重要？
- slow transition 會讓下一級 cell 的延遲與短路電流變大，也更容易受雜訊影響。
- 超過 library 表格的延遲是外插值，STA 結果不可信。

> Sign-off 時 DRV 通常要清零，和 setup/hold 一樣重要。
`);

Q('sta', 2, 1, '為什麼 hold time 的檢查和時脈頻率無關？', String.raw`
= 因為 hold 檢查的是**同一個時脈邊沿**：launch FF 在這個邊沿送出新資料，capture FF 在**同一個邊沿**取樣舊資料，新資料不能太快到達而覆蓋舊資料。整個比較都發生在同一個邊沿附近，**和下一個邊沿什麼時候來（週期）無關**。

公式：
- «Tclk2q + Tcomb_min ≥ Thold + skew»
- 公式中沒有週期 T。

推論：
- 晶片有 hold 違規時，**降頻無法修正**，這就是 hold 違規在 tape-out 前必須清零的原因。
- 例外：half-cycle path（launch 在 posedge、capture 在 negedge）的 hold 會和 duty cycle 有關。
`);

Q('sta', 2, 2, 'Half-cycle path（例如 negedge 送、posedge 收）的時序要怎麼看？', String.raw`
= 當 launch 和 capture 用**相反的時脈邊沿**時，**setup 可用的時間只有半個週期**（T/2），時序更緊；**hold 則變得寬鬆**（多了半個週期的餘裕）。設計中混用正負邊沿要特別注意。

計算（50% duty）：
- posedge launch → negedge capture：setup 可用 T/2。
- negedge launch → posedge capture：setup 可用 T/2。
- Duty cycle 不是 50% 時，可用時間依實際高/低準位寬度決定，duty cycle distortion 也要考慮。

使用場景：
- DDR 介面（雙邊沿取樣）、某些除頻電路（例如 50% 奇數除頻）、降低延遲的特殊設計。
- DFT：負邊沿 FF 在 scan chain 中要特別處理（lockup latch）。

> 一般 ASIC 設計建議只用單一邊沿，除非有明確需要。
`);

Q('sta', 1, 2, '時序例外（timing exception）設太多有什麼風險？', String.raw`
= 例外（false path、multicycle、max delay、case analysis）會讓 STA **少檢查或放寬某些路徑**，一旦設錯，**真實存在的時序問題不會被報出來**，晶片回來功能錯誤且很難 debug。另外過多例外會讓 STA 執行變慢、約束難以維護。

管理原則：
- 例外越少越好，優先修設計而不是加例外。
- 每個例外都要有**文件與理由**，經過 review。
- 用具體的 -from/-to（pin 或暫存器），避免萬用字元誤傷其他路徑。
- 用約束驗證工具或 «report_exceptions» 檢查哪些例外沒作用（ignored）或範圍過大。
- 在 RTL 中用 SVA 驗證例外背後的假設（例如 multicycle 的資料穩定性）。

> 實務經驗分享：「曾經因為一條萬用字元 false path 把 bus 的關鍵路徑也排除了，FPGA 原型才發現。」這種故事很加分。
`);

Q('sta', 2, 2, 'Pre-layout 和 post-layout 的時序分析有什麼差別？什麼是 wire load model 和 SDF？', String.raw`
= **Pre-layout（合成後）**：線延遲用 **wire load model（依 fanout 估計）** 或 **physical-aware 合成的估計**，時脈視為理想（ideal clock + uncertainty）。**Post-layout**：用**實際萃取的寄生參數（SPEF）**計算線延遲、時脈使用**實際 clock tree（propagated）**，結果才可以 sign-off。**SDF（Standard Delay Format）**是把計算好的 cell 與線延遲寫成檔案，給 **gate-level simulation** 反標用。

流程：
1. 合成 → 用 WLM 或 topographical mode 做初步 STA。
2. Placement → 粗略線長估計。
3. CTS → propagated clock，開始修 hold。
4. Route → 萃取 SPEF → sign-off STA（PrimeTime / Tempus）+ SI 分析。
5. 產生 SDF → GLS with timing。

> 先進製程中 WLM 已幾乎不用，改用 physical-aware synthesis（DC-Topographical / Genus iSpatial）以縮小合成與佈局之間的差距。
`);

Q('sta', 1, 3, 'Crosstalk（串擾）怎麼影響時序？', String.raw`
= 相鄰兩條線之間有**耦合電容**，當 aggressor 線切換時，會影響 victim 線：**同方向切換**時 victim 變快（**speed-up，影響 hold**），**反方向切換**時 victim 變慢（**slow-down，影響 setup**）；victim 靜止時則可能出現 **glitch（雜訊）**，若傳到 FF 或時脈上會造成功能錯誤。

處理：
- SI-aware STA（PrimeTime SI）計算 crosstalk delta delay。
- 修正：**加大線距（spacing）**、**shielding（在敏感線旁放電源/地線）**、**縮短平行長度**、**加大驅動或插 buffer**、**換層繞線**。
- 時脈網路通常會做 shielding 或 NDR（non-default rule：較寬、較大間距）。

> 安全角度：crosstalk 也是側通道與 fault 的研究主題之一（例如相鄰線的耦合可能洩漏資訊），但面試一般聚焦在時序影響。
`);

Q('sta', 1, 3, '什麼是 retiming？什麼情況不能讓工具做 retiming？', String.raw`
= Retiming 是合成工具**移動暫存器在組合邏輯中的位置**（不改變功能與 I/O 延遲），讓各管線級的延遲更平均，提升頻率。例如把暫存器從乘法器後面移到乘法器中間。

不能 retiming 的情況：
- **同步器 FF**（2-FF synchronizer）：移動後中間可能出現組合邏輯，破壞 CDC 結構。
- **有 reset 值且行為可觀察的暫存器**、**輸出到晶片外部的暫存器**（介面時序要求）。
- **安全相關暫存器**：例如 masking 設計中的暫存器（移動可能讓不同 share 在同一級組合邏輯中結合，造成側通道洩漏）、冗餘暫存器（被合併後失去故障偵測能力）。
- **Debug/觀察點**：移動後無法對應 RTL 名稱。

設定方式：
- 對特定暫存器加 dont_retime / dont_touch / keep 屬性。
`);

Q('sta', 2, 2, '你如何進行一個 block 的時序收斂（timing closure）？', String.raw`
= 流程：**正確的約束 → 合成階段修主要違規 → 分析關鍵路徑類型 → 依類型修 RTL 或調整實體 → CTS 後修 hold → route 後 SI 與 sign-off**。關鍵是**及早發現 RTL 架構問題**，不要全部丟給後端。

步驟：
1. **約束檢查**：時脈、I/O delay、例外完整且正確（check_timing、無 unconstrained path）。
2. **合成**：看 WNS/TNS、關鍵路徑分類：
   - 邏輯太深 → 改 RTL（管線、重構）。
   - 高 fanout → 複製暫存器。
   - 跨模組路徑 → 調整 budget 或在邊界暫存。
3. **Placement**：看擁擠度（congestion）、長線、macro 擺放。
4. **CTS**：控制 skew、修 hold。
5. **Route + SI**：crosstalk、IR drop 影響。
6. **ECO**：小修用 metal ECO 或 cell swap。
7. **Sign-off**：多 corner、多 mode 全部通過。

> 最好準備一個實例：「AES 的 S-box 路徑在 7nm @ 1GHz 違規，我把 S-box 從 LUT 改成 composite field 實作並插一級管線，WNS 從 −80 ps 到 +20 ps」。
`);

Q('sta', 3, 2, '計算題：Tclk2q = 0.2、Tcomb_max = 2.5、Tcomb_min = 0.3、Tsetup = 0.15、Thold = 0.1、launch 時脈延遲 0.8、capture 時脈延遲 1.1、uncertainty 0.1、週期 3.0（單位 ns）。setup / hold slack 各是多少？', String.raw`
= **Setup slack = 0.35 ns**、**Hold slack = 0.1 ns**，兩者都通過。關鍵是分別算出 arrival time 和 required time 再相減。

Setup：
- 資料到達時間（arrival）= launch 時脈延遲 + Tclk2q + Tcomb_max = 0.8 + 0.2 + 2.5 = **3.5**
- 要求時間（required）= T + capture 時脈延遲 − Tsetup − uncertainty = 3.0 + 1.1 − 0.15 − 0.1 = **3.85**
- slack = 3.85 − 3.5 = **0.35 ns**

Hold：
- arrival = launch 延遲 + Tclk2q + Tcomb_min = 0.8 + 0.2 + 0.3 = **1.3**
- required = capture 延遲 + Thold = 1.1 + 0.1 = **1.2**（若有 hold uncertainty 也要加上）
- slack = 1.3 − 1.2 = **0.1 ns**

觀察：skew = 1.1 − 0.8 = +0.3 ns（capture 較晚），它給了 setup 0.3 ns 的餘裕，同時吃掉 hold 0.3 ns 的餘裕。

> 面試時一定要**一步一步寫出 arrival 和 required**，直接心算 slack 很容易出錯。
`);

Q('sta', 1, 3, '什麼是溫度反轉（temperature inversion）？對時序簽核有什麼影響？', String.raw`
= 傳統上溫度越高，載子遷移率下降，電晶體越慢。但在**先進製程、低供電電壓**下，臨界電壓（Vt）隨溫度升高而下降的效應更顯著，**低溫時 Vt 較高、反而更慢**，這就是溫度反轉。

影響：
- **Setup 最差 corner 可能是低溫**（例如 SS / 低電壓 / −40°C），而不是高溫。
- 必須同時簽核高溫與低溫 corner，corner 數量增加。
- 低溫下漏電較小，高溫下漏電最大（功耗簽核仍看高溫）。
- 不同 Vt 類型的 cell 反轉點不同（HVT 更明顯）。

> 面試回答時點出「所以 sign-off 不能只看 SS 125°C」就到位了。
`);
})();
// ================= 數位 IC 面試題庫：低功耗、密碼演算法硬體 =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- 低功耗 ----------------
Q('lp', 3, 1, '晶片功耗由哪些部分組成？動態功耗的公式是什麼？', String.raw`
= 總功耗 = **動態功耗（切換功耗 + 短路功耗）+ 靜態功耗（漏電）**。動態切換功耗 **P = α · C · V² · f**（α 切換率、C 負載電容、V 電壓、f 頻率）。靜態功耗主要來自**次臨界漏電、閘極漏電、接面漏電**，先進製程中佔比越來越高。

各項降低方法：
| 參數 | 方法 |
| α（切換率） | clock gating、operand isolation、資料編碼、避免 glitch |
| C（電容） | 縮短線長、較小 cell、減少 fanout |
| V（電壓，平方關係） | DVFS、多電壓域、近臨界電壓操作 |
| f（頻率） | DVFS、只在需要時高頻 |
| 漏電 | multi-Vt、power gating、body bias、降低溫度 |

> 電壓是平方項，所以降電壓最有效；但降電壓會變慢，通常要配合降頻（DVFS）。
`);

Q('lp', 3, 1, 'Clock gating 為什麼能省電？合成工具如何自動插入？', String.raw`
= 時脈網路是晶片中**切換最頻繁（α=1）且負載最大**的網路，常佔動態功耗的 30%~50%。Clock gating 在暫存器不需要更新時**關掉時脈**，讓時脈樹末端和 FF 內部都不切換。合成工具會把 RTL 中**「if (en) q <= d;」這種 enable 暫存器**辨識出來，用 **ICG cell** 取代 enable MUX。

細節：
- 一個 ICG 通常帶一組（例如 ≥ 3~4 個 bit）暫存器才划算，工具有最小 bit 數設定。
- 可以做多層 gating：模組層級（整個 IP 閒置時關掉）+ 暫存器層級（細粒度）。
- 除了省電，也省掉 enable MUX 的面積。

注意：
- ICG 的 enable 時序（clock gating check）要滿足。
- DFT：ICG 的 TE（test enable）要接 scan enable 或 test mode，確保 scan 時時脈打開。
- 過度 gating 會增加 clock tree 的 skew 與 ICG 面積。

> 加分：提到「架構層級 gating」最有效，例如 crypto engine 沒有工作時整個 core 時脈關掉，由 bus 介面的 always-on 部分喚醒。
`);

Q('lp', 2, 1, '什麼是 multi-Vt 設計？HVT、SVT、LVT 怎麼選？', String.raw`
= 同一製程提供不同**臨界電壓（Vt）**的 cell：**HVT**（高 Vt）漏電小但慢；**LVT / ULVT**（低 Vt）快但漏電大（可能高出十倍以上）；**SVT/RVT** 介於中間。設計時**預設用 HVT/SVT 以降低漏電**，**只在時序關鍵路徑換成 LVT**。

流程：
- 合成或 P&R 時設定 Vt 使用比例或限制（例如 LVT 不超過 10%）。
- 時序收斂時工具做 Vt swap：違規路徑換 LVT，有餘裕的路徑換 HVT 回收漏電。
- 修 hold 時可以反過來用 HVT 讓路徑變慢。

> 也有 channel length 變化（long channel cell）用來進一步降低漏電，概念類似。
`);

Q('lp', 3, 2, '什麼是 power gating？需要哪些特殊 cell？', String.raw`
= Power gating 是用**電源開關（power switch / header 或 footer）**把閒置區塊的**電源整個切斷**，消除該區塊的漏電。需要的 cell：**power switch**、**isolation cell**（關電區塊的輸出給固定值）、**retention register**（關電前保存狀態）、**always-on buffer**、必要時 **level shifter**。

流程（關電）：
1. 停止該區塊活動、關時脈。
2. 啟動 isolation（輸出鉗位成 0 或 1）。
3. 若需保存狀態：retention save。
4. 關閉 power switch。

開電：
1. 打開 power switch（分階段開啟，避免浪湧電流 rush current 造成 IR drop）。
2. retention restore。
3. 解除 isolation。
4. 放開 reset、開時脈。

代價：
- 開關電需要時間與能量，閒置時間要夠長才划算（break-even time）。
- 面積增加（switch、isolation、retention）、驗證複雜（power-aware simulation）。

> 安全 IP：關電時存 key 的暫存器內容會消失，這其實是好事（自然清除），但若用 retention register 保存 key，就要考慮 retention 期間的安全性。
`);

Q('lp', 2, 2, 'Isolation cell 的作用是什麼？放在哪裡？clamp 值怎麼決定？', String.raw`
= 被關電的區塊輸出會變成**浮動（不確定）**，可能造成接收端產生大電流或錯誤邏輯。**Isolation cell 在關電期間把輸出鉗位成固定值（0 或 1）**。通常放在**關電區塊的輸出、接到常開區塊的那一側**（由常開電源供電）。

clamp 值決定：
- 依接收端「安全的預設值」：例如 valid、interrupt、req 鉗位 0（不會誤觸發），低有效的 reset 或 busy 可能鉗位 1。
- 安全相關訊號要特別小心：例如「key_valid」「unlock」「secure_ok」鉗位必須是**不授權**的值。

類型：
- AND 型（clamp 0）、OR 型（clamp 1）、latch 型（保持最後的值）。
- isolation enable 由 power controller 控制，在關電前啟動、開電後解除。

> UPF 中用 «set_isolation» 指定 isolation 策略，工具自動插入並檢查。
`);

Q('lp', 2, 2, '什麼時候需要 level shifter？', String.raw`
= 當訊號在**不同電壓的電源域之間**傳遞時需要 level shifter。**低電壓 → 高電壓**一定要：低電壓的高準位可能不足以讓高電壓域的電晶體完全關斷，造成漏電甚至邏輯錯誤。**高電壓 → 低電壓**有時也需要（保護閘氧化層或滿足時序/可靠度），依製程而定。

細節：
- Level shifter 有延遲，跨電壓域的路徑時序要考慮。
- 若接收端可能關電，常用**帶 isolation 功能的 level shifter（ELS, enable level shifter）**。
- DVFS 中電壓動態改變的區塊，介面要有 level shifter 支援所有電壓組合。

> UPF «set_level_shifter» 指定策略。
`);

Q('lp', 2, 2, 'UPF（或 CPF）是什麼？裡面描述哪些東西？', String.raw`
= **UPF（Unified Power Format, IEEE 1801）**是描述**晶片電源意圖（power intent）**的標準格式，和 RTL 分開撰寫，給模擬、合成、P&R、驗證工具共用。內容包括：**電源域（power domain）**、**電源網路與開關**、**電源狀態表（power state table）**、**isolation / level shifter / retention 策略**。

常見指令：
- «create_power_domain PD_CRYPTO -elements {u_crypto}»
- «create_supply_net / create_supply_port / connect_supply_net»
- «create_power_switch»
- «set_isolation iso_crypto -domain PD_CRYPTO -clamp_value 0 -applies_to outputs»
- «set_retention ret_crypto -domain PD_CRYPTO»
- «add_power_state» / power state table：定義各域在不同模式下的開關與電壓。

流程用途：
- Power-aware simulation（模擬關電時訊號變 X、isolation 是否正確）。
- 合成/P&R 自動插入特殊 cell。
- 靜態檢查（Synopsys VC LP、Cadence Conformal LP）。

> CPF 是 Cadence 早期的格式，現在業界以 UPF 為主。
`);

Q('lp', 2, 2, '什麼是 DVFS？硬體上需要哪些支援？', String.raw`
= **DVFS（Dynamic Voltage and Frequency Scaling）**依工作負載**動態調整電壓與頻率**：負載低時降頻降壓省電，負載高時升壓升頻。因為動態功耗 ∝ V²f，降壓效果非常顯著。

硬體支援：
- **可調的電源（PMIC / 晶片上 LDO / buck）**與 **PLL / clock divider**。
- **電壓與頻率對應表（OPP, operating performance points）**，每個點都要通過時序簽核。
- 切換順序：**升頻前先升壓**，**降壓前先降頻**，避免時序違規。
- 跨電壓域的 **level shifter**、跨頻率的 CDC 處理。
- 軟體（OS governor）或硬體控制器決定何時切換。

延伸：
- **AVS（Adaptive Voltage Scaling）**：用晶片上監測電路（ring oscillator、critical path monitor）依實際製程與溫度微調電壓。

> 安全角度：攻擊者若能控制 DVFS（例如軟體可寫的電壓暫存器），可以把電壓調到時序極限造成故障（**CLKSCREW、Plundervolt** 攻擊），所以 DVFS 控制介面必須受 Secure world 保護或有硬體限制。
`);

Q('lp', 1, 2, '什麼是 operand isolation？', String.raw`
= 當一個運算單元（例如乘法器、加法器）的**結果沒有被使用**時，它的輸入如果還在變化，運算單元仍會產生大量無用的切換。**Operand isolation 在輸入端加上 AND 閘（或 latch），在不使用時把輸入固定**，避免無用的翻轉。

例子：
- «result = sel ? (a * b) : c;» 當 sel=0 時乘法結果不用，但 a、b 若持續變化，乘法器仍在耗電。
- 修正：«wire [N-1:0] a_iso = a & {N{sel}};»（或用暫存器 enable 保持輸入不變）。

注意：
- 加了 AND 閘會增加延遲與面積，只在大運算單元且閒置比例高時划算。
- 合成工具可自動做（例如 DC 的 operand isolation）。
- 如果輸入來自有 enable 的暫存器，閒置時本來就不變，就不需要額外 isolation。
`);

Q('lp', 1, 2, 'SRAM 有哪些低功耗模式？', String.raw`
= 常見模式：**Light sleep**（關閉週邊電路、陣列維持電壓，資料保留，喚醒快）、**Deep sleep / retention**（陣列降低電壓到保持資料的最低電壓，週邊關閉，資料保留）、**Shutdown**（整個關電，資料遺失，漏電最小）。

選擇：
- 短暫閒置：light sleep（喚醒幾拍）。
- 長時間閒置但需保留資料：retention。
- 不需要資料：shutdown。

設計注意：
- 進出模式的時序要求（喚醒時間、進入前不能存取）。
- 控制訊號通常由 power controller 管理。
- **安全**：shutdown 會清除資料（但 SRAM 斷電後資料可能殘留一段時間 → 冷開機攻擊 cold boot），存敏感資料的 SRAM 應該**主動清除**而不是只靠斷電。
`);

Q('lp', 3, 2, 'RTL 設計階段有哪些降低功耗的技巧？', String.raw`
= 主要從**減少不必要的切換**著手：**clock gating（細粒度與模組級）**、**資料路徑不 reset、不必要時不更新**、**operand isolation**、**避免 glitch（暫存關鍵輸出）**、**狀態機用 gray / 低切換編碼**、**匯流排編碼（bus invert）**、**記憶體存取最小化**、**只在需要時啟動運算**。

具體：
1. **暫存器 enable**：只有 valid 時才更新資料暫存器，讓合成插入 ICG。
2. **閒置時保持輸入穩定**：管線閒置時不要讓資料繼續流動。
3. **Memory**：合併存取、使用 bank 只開需要的 bank、用 FF cache 減少 SRAM 存取。
4. **Counter**：用 gray code 計數器減少切換。
5. **架構**：較低頻率 + 較寬資料路徑，可能比高頻窄路徑更省電（可以降電壓）。
6. **Early termination**：結果已確定就停止運算（但**安全 IP 不能這樣做**，會造成 timing/power 側通道）。

> 安全 IP 的特殊性：省電技巧常和抗側通道衝突，例如 clock gating 讓「有沒有在運算」在功耗上很明顯、資料相依的提早結束洩漏時間資訊，需要權衡。
`);

Q('lp', 1, 3, '多電源域的 SoC 中，always-on domain 要放哪些東西？', String.raw`
= Always-on domain 放**控制開關電的邏輯**和**必須持續運作的功能**：**power management controller（PMU）**、**喚醒來源（RTC、GPIO 中斷、wake-up timer）**、**isolation 控制**、**retention 控制**、**reset 控制**、部分**安全監控（tamper 偵測）**、以及關電區塊的 **isolation cell**。

設計原則：
- always-on 區塊要盡量小（它的漏電永遠存在），通常跑在低頻時脈（32 kHz RTC）。
- 跨入 always-on 的訊號都要有 isolation。
- 喚醒流程是一個硬體狀態機，不能依賴被關掉的 CPU。

安全相關：
- **Tamper 偵測電路**（電壓/溫度/時脈異常偵測、外殼開啟偵測）常在 always-on，即使主系統關電也要能觸發 **key zeroize**。
- **Battery-backed key storage**（BBRAM）：靠電池保存 key，偵測到 tamper 時立即清除。
`);

Q('lp', 1, 2, '什麼是 IR drop 和 EM（electromigration）？對設計有什麼影響？', String.raw`
= **IR drop**：電流流過電源網路的電阻造成電壓下降，cell 實際拿到的電壓變低 → **變慢（時序違規）**、嚴重時功能錯誤。分**靜態 IR drop**（平均電流）和**動態 IR drop**（瞬間大量切換）。**EM（電遷移）**：長時間大電流密度讓金屬原子遷移，導線**變細或斷開**，影響可靠度與壽命。

對策：
- 電源網路（power grid）加寬、加密、多打 via。
- 加 **decap（去耦電容）** 抑制動態壓降。
- 避免大量暫存器同時切換（例如 clock gating 同時打開大區塊 → 錯開時間）。
- power switch 分段開啟避免 rush current。
- 信號線與電源線依 EM 規則設定寬度。

> 安全角度：動態 IR drop 與功耗波形相關，也是**電壓故障注入（voltage glitch）**的攻擊面；有些安全晶片加入電壓偵測器（voltage glitch detector）。
`);

Q('lp', 2, 2, '晶片的功耗要怎麼分析與估算？', String.raw`
= 不同階段用不同方法：**架構階段**用試算表估計；**RTL 階段**用 RTL power 工具（PowerArtist、Joules、SpyGlass Power）搭配**模擬產生的切換活動（SAIF/FSDB）**；**Gate-level / post-layout** 用 PrimePower / Voltus 做精確分析（含寄生、時脈樹）。**切換活動資料的品質決定準確度**。

重點：
- **Vectorless**：假設固定切換率（例如 10%），快但不準。
- **Vector-based**：用實際工作負載的模擬波形（SAIF 平均、或 FSDB 逐時間的峰值功耗）。
- 要分析的情境：典型工作負載、峰值（最壞）功耗（給電源網路與封裝設計）、待機漏電。
- 分項：時脈樹、記憶體、組合邏輯、I/O、漏電。

> 安全 IP 的特殊用途：**功耗分析工具也可以用來做 pre-silicon 側通道評估**（模擬功耗波形，用 TVLA 等方法檢查是否有資料相依的洩漏）。
`);

Q('lp', 1, 3, '低功耗設計和硬體安全之間有什麼衝突？要怎麼權衡？', String.raw`
= 很多低功耗技巧會**讓功耗或時間和資料/操作產生關聯**，增加側通道洩漏或攻擊面：**clock gating 讓運算活動在功耗上很明顯**、**資料相依的提早結束（early termination）洩漏時間資訊**、**DVFS 介面可被濫用做故障注入**、**retention 保存的敏感資料可能被攻擊**、**power gating 開關時序可能被利用**。

衝突與對策：
| 低功耗技巧 | 安全風險 | 對策 |
| 細粒度 clock gating | 功耗與資料/操作相關 | 安全 core 內部不做資料相依 gating，只做整體 gating |
| Early termination | timing side channel | 固定時間運算（constant-time） |
| DVFS | CLKSCREW/Plundervolt 類故障攻擊 | 電壓/頻率設定只允許 Secure 存取、硬體限制範圍、glitch detector |
| Retention | 保存 key 的暫存器在低功耗模式被攻擊 | 關電前清除 key 或加密保存 |
| 關電 | 資料殘留 | 主動 zeroize |

另外，抗側通道的對策（masking、隨機延遲、雜訊產生器、雙軌邏輯）本身會**增加面積與功耗**（例如 masking 可能讓面積變 2~4 倍）。

> 面試回答重點：「依產品的安全等級（例如 CC EAL5+、FIPS 140-3 Level 3）決定要做多少防護，在需求階段就和系統架構師一起權衡。」
`);

// ---------------- 密碼演算法硬體 ----------------
Q('cry', 3, 1, 'AES 演算法的結構是什麼？每個回合做哪些運算？', String.raw`
= AES 是 **128-bit 區塊**的 SPN（替換－排列網路）密碼，金鑰 128/192/256 bit 分別做 **10/12/14 回合**。開始先做一次 **AddRoundKey**，每回合依序：**SubBytes → ShiftRows → MixColumns → AddRoundKey**，**最後一回合不做 MixColumns**。

各步驟（狀態是 4×4 bytes 矩陣）：
- **SubBytes**：每個 byte 過 S-box（GF(2^8) 的乘法反元素 + 仿射轉換），唯一的非線性運算。
- **ShiftRows**：第 r 列循環左移 r 個 byte（硬體上只是接線，不佔邏輯）。
- **MixColumns**：每一欄乘上固定矩陣（GF(2^8) 乘 2、乘 3 的 XOR 組合）。
- **AddRoundKey**：和回合金鑰 XOR。

金鑰擴展（key schedule）：
- 由原始金鑰產生 Nr+1 個 128-bit 回合金鑰，用到 RotWord、SubWord（S-box）、Rcon。

> 硬體重點：SubBytes 是面積與時序的主要來源（16 個 S-box 做 128-bit 一拍一回合，key schedule 還要額外 4 個）。
`);

Q('cry', 3, 2, 'AES 硬體有哪些架構？怎麼依需求選擇？', String.raw`
= 依**資料路徑寬度與展開程度**分：**8-bit 串列**（極小面積）、**32-bit 欄位架構**、**128-bit 迭代（每拍一回合）**、**多回合展開**、**全管線展開（每拍一個 block）**。選擇依據**吞吐量、面積、功耗、加密模式是否可平行**、以及**抗側通道需求**。

| 架構 | S-box 數 | 每 block 時脈 | 吞吐量（@ f） | 適用 |
| 8-bit | 1–2 | ~ 200+ | 很低 | 智慧卡、RFID |
| 32-bit | 4（+1 給 key） | ~ 44–50 | 中 | MCU、低功耗 |
| 128-bit 迭代 | 16（+4） | 10–11 | 128 × f / 11 | 一般 SoC |
| 全展開管線 | 160+ | 1 | 128 × f | 網通、儲存加密 |

吞吐量計算例：128-bit 迭代 @ 500 MHz，11 拍一個 block → 128 × 500M / 11 ≈ **5.8 Gbps**。

模式影響：
- **CTR / GCM / XTS / ECB**：各 block 獨立，可以充分利用管線。
- **CBC 加密、CFB、OFB**：前後 block 有依賴，管線填不滿，除非同時處理多個獨立串流。

> 回答技巧：先問「需要多少 Gbps？什麼模式？面積限制？」再推薦架構。
`);

Q('cry', 3, 3, 'AES 的 S-box 在硬體上有哪些實作方式？各有什麼優缺點？', String.raw`
= 主要三種：**查表（LUT / case 敘述，合成成組合邏輯 ROM）**、**Composite field（複合體）運算**（把 GF(2^8) 反元素分解成 GF((2^4)^2) 或 GF(((2^2)^2)^2) 的運算）、以及**最佳化的布林電路（例如 Boyar–Peralta 深度/閘數最佳化版本）**。

| 方式 | 面積 | 速度 | 抗側通道（masking） |
| LUT（256×8） | 中 | 快（取決於合成） | 難做 masking |
| Composite field | 最小 | 較慢（較深） | 容易套用 masking（運算式） |
| 最佳化布林電路 | 小 | 快 | 可套 masking |

細節：
- **LUT**：寫成 case 讓合成器最佳化，速度快但面積較大；加密與解密需要兩張表（S-box 和 inverse S-box）。
- **Composite field（Canright 等）**：加密解密可共用反元素電路，只差仿射轉換，面積最小，是低面積與 masked AES 的主流。
- **Masking**：側通道防護要讓 S-box 運算在隨機遮罩下進行，composite field 結構可以轉成 masked 乘法（例如 DOM、TI）。

> 面試展現深度：提到「LUT 在 masking 下需要重新計算遮罩表（table recomputation），硬體上不實用，所以 masked AES 多用 composite field + DOM 乘法器」。
`);

Q('cry', 3, 2, 'AES 的 key expansion 要預先算好存起來，還是邊算邊用（on-the-fly）？解密時有什麼問題？', String.raw`
= **預先計算**：一次算出所有回合金鑰存在暫存器/記憶體（AES-256 要 15 × 128 bit），每次加密直接讀，速度快、key 換得少時適合，但面積大且**敏感資料存放時間長**。**On-the-fly**：每回合和資料運算同步算出下一回合金鑰，面積小，但**解密需要反向順序**的回合金鑰。

解密的問題與解法：
- 解密第一回合需要**最後一個回合金鑰**。
- 方法 1：先跑一遍 key expansion 得到最後一個回合金鑰（加 10~14 拍延遲），存起來當解密起點，然後**反向 key schedule** 逐回合往回算。
- 方法 2：預先計算並存全部回合金鑰。
- 很多 IP 提供「解密金鑰預備」步驟（例如 key 設定後做一次 key expansion，存下 last round key）。

安全考量：
- 回合金鑰和原始金鑰一樣敏感（AES-128 的任一回合金鑰都可反推原始金鑰），必須受同樣保護（清除、不可讀出）。
- Key schedule 也會洩漏側通道資訊，高安全實作也要對 key schedule 做 masking。
`);

Q('cry', 2, 3, 'AES 解密硬體要怎麼設計？什麼是 equivalent inverse cipher？', String.raw`
= 直接的解密順序是 **InvShiftRows → InvSubBytes → AddRoundKey → InvMixColumns**，順序和加密不同，不容易和加密共用資料路徑。**Equivalent inverse cipher** 利用運算的交換性，把解密改成**和加密相同的運算順序**（InvSubBytes → InvShiftRows → InvMixColumns → AddRoundKey），代價是**回合金鑰要先經過 InvMixColumns 處理**。

共用加解密硬體的技巧：
- S-box：composite field 實作中加密/解密共用 GF 反元素電路，只切換前後的仿射轉換。
- MixColumns 與 InvMixColumns：InvMixColumns 可以分解為「先做一個簡單矩陣運算，再做 MixColumns」，共用 MixColumns 電路。
- ShiftRows：只是接線，用 MUX 選擇方向。

面積取捨：
- 如果模式只需要加密方向（**CTR、GCM、CCM、CFB、OFB、CMAC 都只用到 AES 加密**），可以**完全省掉解密硬體**。
- 只有 ECB、CBC、XTS 解密需要 AES 解密電路。

> 這個「GCM/CTR 只需要加密方向」的觀念面試很常追問，代表你懂模式與硬體面積的關係。
`);

Q('cry', 3, 2, 'ECB、CBC、CTR、GCM、XTS 這些模式有什麼差別？硬體實作上要注意什麼？', String.raw`
= **ECB**：每個 block 獨立加密，相同明文得到相同密文，不安全（洩漏模式）。**CBC**：前一個密文 XOR 下一個明文再加密，加密無法平行。**CTR**：加密計數器得到 keystream 再 XOR，完全可平行、只需加密方向。**GCM**：CTR 加密 + **GHASH 認證**（AEAD），提供機密性與完整性。**XTS**：儲存加密專用，以磁區位置為 tweak，可平行。

| 模式 | 可平行（加密/解密） | 需要 AES 解密 | 認證 | 用途 |
| ECB | 是/是 | 是 | 無 | 只用於加密單一 key 等 |
| CBC | 否/是 | 是 | 無 | 舊協定、TLS 1.2 |
| CTR | 是/是 | 否 | 無 | 串流加密 |
| GCM | 是/是 | 否 | 有（GMAC） | TLS 1.3、IPsec、MACsec |
| CCM | 否（CBC-MAC）/ | 否 | 有 | IoT、Wi-Fi |
| XTS | 是/是 | 是 | 無 | 磁碟/SSD 加密 |

硬體注意：
- **CBC 加密**：迭代架構時 latency 決定吞吐量。
- **CTR/GCM**：IV/nonce 絕對不能重複（重複會洩漏明文 XOR 與 GHASH key）。硬體要確保計數器不溢位繞回。
- **最後一個不完整 block**：CTR/GCM 直接截斷 keystream；CBC 需要 padding；XTS 用 ciphertext stealing。
- **GCM 解密**：tag 驗證失敗前不應釋放明文。
`);

Q('cry', 3, 3, 'AES-GCM 的 GHASH 在硬體上怎麼實作？', String.raw`
= GHASH 是在 **GF(2^128)** 上的多項式求值：«X_i = (X_{i-1} ⊕ C_i) · H»，其中 **H = AES_K(0^128)**，約化多項式為 **x^128 + x^7 + x^2 + x + 1**。核心是 **128×128-bit 的 GF 乘法器**（無進位乘法 + 模約化）。要達到每拍一個 block 的吞吐量，常用**預先計算 H 的冪次（H², H³, H⁴…）做 aggregated/平行 GHASH**。

實作選項：
- **全平行乘法器**（Karatsuba 降低 AND/XOR 數）：一拍一次乘法，面積大（數萬閘）。
- **Digit-serial**：每拍處理 d bit，多拍完成一次乘法，面積小。
- **平行化**：因為 GHASH 是 Horner 形式串列依賴，要用 «X = (C1·H^4 ⊕ C2·H^3 ⊕ C3·H^2 ⊕ C4·H)» 的方式同時處理 4 個 block，需要 4 個乘法器 + H 冪次表。

GCM 完整流程：
1. H = AES(0)；J0 = IV || 0^31 || 1（96-bit IV 時）。
2. 密文 = 明文 ⊕ AES(J0+1), AES(J0+2)…
3. GHASH(AAD, C, len(A)||len(C))。
4. Tag = GHASH 結果 ⊕ AES(J0)。

安全：
- H 是秘密值（洩漏會讓攻擊者偽造 tag），GHASH 乘法器也要考慮側通道。
- Tag 比對要 **constant-time**。
`);

Q('cry', 2, 2, 'AES-XTS 是什麼？為什麼儲存加密用 XTS？', String.raw`
= XTS（XEX-based Tweaked-codebook with ciphertext Stealing，IEEE 1619）用**兩把 key**：K2 加密磁區編號得到初始 tweak T，之後每個 block 的 tweak 乘上 GF(2^128) 的 α（左移 1 + 條件 XOR 0x87），資料做 **C = AES_K1(P ⊕ T) ⊕ T**。最後不足 16 bytes 時用 **ciphertext stealing** 讓密文長度等於明文。

為什麼適合儲存？
- **長度不變**：磁區 512/4096 bytes 加密後大小相同，沒有地方放 IV 或 tag。
- **隨機存取**：每個磁區可獨立加解密（tweak 由磁區號決定），可平行。
- **相同資料不同位置密文不同**（tweak 不同），避免 ECB 的模式洩漏。

限制：
- **沒有完整性保護**：攻擊者可以替換或回放舊的密文（只是無法讀懂），所以 XTS 提供「機密性」而非「認證」。
- 同一位置寫入相同資料會得到相同密文（確定性加密），可被觀察到某磁區是否改變。

硬體：
- 需要 AES 加密與解密。
- tweak 的 α 乘法很簡單（移位 + XOR），可以和 AES 管線平行計算。
- SSD 控制器中常見全管線 AES-XTS 達到數 GB/s。
`);

Q('cry', 3, 2, 'SHA-256 的硬體架構是什麼？關鍵路徑在哪？', String.raw`
= SHA-256 以 **512-bit 訊息區塊**為單位，維護 8 個 32-bit 工作變數（A~H），做 **64 回合**的壓縮函數。每回合用 **message schedule 產生的 W_t** 與常數 K_t，計算 **T1 = H + Σ1(E) + Ch(E,F,G) + K_t + W_t**、**T2 = Σ0(A) + Maj(A,B,C)**，再更新 A~H。

硬體：
- 基本迭代架構：每拍一回合，64 拍一個 block（加上前後處理約 65~66 拍）。
- **關鍵路徑**：A 的更新需要 T1 + T2，也就是多個 32-bit 加法串聯（約 6~7 個運算元相加）。
- 最佳化：
  - **CSA（carry-save adder）**把多運算元加法壓成兩個再做一次進位加法。
  - **預先計算（precomputation）**：H + K_t + W_t 可以在前一拍先算好（因為 H 下一拍就是 G）。
  - **展開兩回合**（每拍 2 回合）提高吞吐量但延長路徑。
- Message schedule：用 16 個 32-bit 暫存器的移位結構產生 W_t。

吞吐量例：500 MHz、每 block 65 拍 → 512 × 500M / 65 ≈ 3.9 Gbps。

> SHA-512：1024-bit block、80 回合、64-bit 字組，運算結構類似；在 64-bit 資料路徑下吞吐量反而比 SHA-256 高。
`);

Q('cry', 2, 2, 'SHA-3（Keccak）的硬體結構和 SHA-2 有什麼不同？', String.raw`
= SHA-3 使用 **sponge（海綿）結構**，核心是 **Keccak-f[1600] 置換**：1600-bit 狀態（5×5×64），每回合 5 個步驟 **θ、ρ、π、χ、ι**，共 **24 回合**。和 SHA-2 不同，Keccak **只有 XOR、AND、NOT、旋轉，沒有加法**，所以**沒有進位鏈，硬體非常快**，非常適合硬體。

Sponge：
- 狀態分 **rate（r）** 和 **capacity（c）**：SHA3-256 的 r = 1088 bit、c = 512 bit。
- 吸收（absorb）：每次把 r bit 訊息 XOR 進狀態再做 Keccak-f。
- 擠出（squeeze）：輸出 r bit，可產生任意長度（SHAKE128/256 是 XOF）。

硬體：
- 每拍一回合：24 拍處理 1088 bit，吞吐量比 SHA-256 高很多。
- 面積主要是 1600-bit 狀態暫存器。
- χ 是唯一的非線性運算（AND），masking 時只需要保護它（度數 2），比 AES 容易做 masking。

> PQC 相關：**ML-KEM 與 ML-DSA 大量使用 SHAKE128/256** 產生矩陣與取樣，所以 PQC 加速器通常要搭配高速 Keccak core。
`);

Q('cry', 2, 2, 'HMAC 的原理是什麼？硬體怎麼實作？', String.raw`
= «HMAC(K, m) = H((K ⊕ opad) || H((K ⊕ ipad) || m))»，用雜湊函數加上金鑰產生訊息認證碼。ipad = 0x36 重複、opad = 0x5C 重複，K 先補到區塊大小（太長先雜湊）。共需要**兩次雜湊**：內層雜湊訊息、外層雜湊內層結果。

硬體實作：
- 共用一個 SHA 核心：先處理 (K⊕ipad)，再處理訊息，得到內層 hash；再處理 (K⊕opad) 和內層 hash。
- **預先計算優化**：(K⊕ipad) 和 (K⊕opad) 各自經過一次壓縮函數後的中間狀態可以預先算好並存起來，之後每則訊息少做兩次壓縮（對短訊息效益很大，例如 TLS 封包）。
- 金鑰處理要防止從 hash 中間狀態推出金鑰（中間狀態也是敏感值，需同等保護）。

為什麼不直接用 H(K || m)？
- 對 SHA-2 這種 Merkle–Damgård 結構有 **length extension attack**：知道 H(K||m) 就能算出 H(K||m||pad||m') 而不知道 K。HMAC 的雙層結構避免此問題。SHA-3 則沒有此弱點（可直接用 KMAC）。

驗證：
- Tag 比對要 constant-time。
`);

Q('cry', 3, 3, 'RSA 的硬體加速器怎麼設計？模指數運算怎麼做？', String.raw`
= RSA 核心是**模指數 «c = m^e mod N»**，用**平方乘（square-and-multiply）**或 **Montgomery ladder** 把指數拆成一連串**模乘**；模乘用 **Montgomery multiplication** 避免除法。大數（2048~4096 bit）用 **word-serial 架構**：例如 64-bit 乘法器搭配控制器反覆運算，運算元存在 SRAM 或暫存器檔。

設計重點：
- **Montgomery domain**：先把運算元轉入 Montgomery 形式（乘 R mod N），全程用 Montgomery 乘法，最後轉回。
- **CRT（中國餘數定理）**：私鑰運算用 p、q 分開做兩個 1024-bit 模指數再合併，速度約快 4 倍。
- **乘法器寬度與管線**：決定效能/面積；也可做 radix-2^k 或 systolic array。
- 指令/微碼架構：很多 PKA（public key accelerator）做成可程式的大數運算單元，同時支援 RSA、ECC、DH。

安全（非常重要）：
- **Timing / SPA**：平方乘中「指數 bit = 1 才乘」會洩漏指數 → 用 **Montgomery ladder 或 always-multiply**（但要防 safe-error attack）。
- **DPA/CPA**：指數盲化（e' = d + k·φ(N)）、訊息盲化（m' = m·r^e）。
- **Fault attack（Bellcore attack）**：CRT 運算中注入一個錯誤就能分解 N → 必須**驗證簽章結果**（用公鑰驗算）或使用抗故障 CRT 演算法。
- Montgomery 最後的**條件減法（final subtraction）**會洩漏時間資訊 → 改用無條件減法或擴展範圍避免分支。
`);

Q('cry', 2, 3, 'Montgomery 乘法的原理是什麼？為什麼硬體愛用它？', String.raw`
= Montgomery 乘法計算 **«a · b · R^(-1) mod N»**（R = 2^k > N，N 為奇數），**用「加上 N 的倍數讓低位變 0，再右移」取代除法**。因為右移在硬體上只是接線，所以整個模乘只需要**乘法、加法、移位**，非常適合硬體與大數的逐字運算。

演算法（逐位元版本）：
- 對 a 的每個 bit：«T = T + a_i·b»；若 T 為奇數則 «T = T + N»（讓 T 變偶數）；«T = T / 2»。
- 做完 k 次後 T < 2N，必要時減一次 N（final subtraction）。

逐字（word-level，CIOS）：
- 每次處理一個 w-bit word：«q = (T_0 · N') mod 2^w»，«T = (T + a_i·b + q·N) / 2^w»，其中 N' = −N^(-1) mod 2^w 是預先算好的常數。

使用方式：
- 轉入：«ã = a·R mod N»（用 Montgomery 乘 a 與 R² mod N）。
- Montgomery 乘法保持在 Montgomery domain：«MonMul(ã, b̃) = (ab)~»。
- 最後轉出：«MonMul(x̃, 1)»。

> 安全：final subtraction 是否發生和資料相關 → timing leak；常見對策是讓結果保持在 [0, 2N) 不做條件減法，或總是做減法再選擇（constant-time 選擇）。
`);

Q('cry', 3, 3, 'ECC（橢圓曲線）硬體加速器的架構是什麼？純量乘法怎麼做？', String.raw`
= ECC 的核心是**純量乘法 Q = k·P**，分三層：**底層有限體運算**（模加減、模乘、模反元素）、**中層點運算**（點加法、點倍增）、**上層純量乘法演算法**（double-and-add、**Montgomery ladder**、windowed/NAF）。為避免每次點運算都要模反元素（很慢），使用**射影座標或 Jacobian 座標**，最後才做一次反元素轉回仿射座標。

硬體：
- **模乘器**是核心（256-bit 等級）：專用曲線（P-256、Curve25519）可用特殊模數的快速約化；通用曲線用 Montgomery 乘法。
- 架構：一個或多個模乘器 + 模加減器 + 暫存器檔 + 微碼控制器（可程式支援多曲線）。
- 模反元素：費馬小定理 «a^(p−2) mod p»（用同一個模乘器做指數，constant-time）。

安全：
- **SPA**：double-and-add 中「bit=1 才 add」洩漏 k → 用 **Montgomery ladder**（每個 bit 都做一次 add 和一次 double）或 complete formulas + always-add。
- **DPA**：**射影座標隨機化**（Z 乘隨機數）、**純量盲化**（k' = k + r·n）、基點盲化。
- **Fault**：**invalid curve attack**（注入讓點不在曲線上）→ 運算前後**檢查點是否在曲線上**；k 的錯誤也要偵測。
- 純量 k（ECDSA 的 nonce）洩漏少數 bit 就可能用 lattice attack 恢復私鑰。
`);

Q('cry', 2, 2, 'ECDSA 簽章流程是什麼？為什麼 nonce k 這麼重要？', String.raw`
= 簽章：1) 計算 e = H(m)；2) 產生隨機 **k ∈ [1, n−1]**；3) (x1, y1) = k·G，r = x1 mod n；4) **s = k^(-1)·(e + r·d) mod n**（d 為私鑰）；簽章為 (r, s)。驗證：計算 u1 = e·s^(-1)、u2 = r·s^(-1)，檢查 (u1·G + u2·Q).x mod n == r。

k 的重要性：
- **k 重複使用**：兩個簽章 s1、s2 用同一個 k，可直接解出 k 再算出私鑰 d（Sony PS3 事件）。
- **k 可預測或有偏差**：即使每次只洩漏幾個 bit，蒐集足夠簽章後可用 **lattice（HNP）攻擊**恢復私鑰（Minerva、TPM-FAIL 等研究）。
- 所以 k 必須來自高品質的 DRBG，或用 **RFC 6979 確定性 nonce**（由私鑰和訊息雜湊導出 k）。

硬體設計重點：
- k·G 的純量乘法必須 constant-time、抗 SPA/DPA。
- k^(-1) mod n 的模反元素也要 constant-time。
- 簽章後可以驗證簽章（防故障注入造成錯誤簽章洩漏資訊）。

> 這題結合 TRNG、DRBG、側通道，是展現系統安全觀念的好題目。
`);

Q('cry', 1, 2, 'Ed25519 / X25519 和 NIST P-256 有什麼差別？', String.raw`
= **Curve25519**（X25519 用於金鑰交換、Ed25519 用於簽章）由 Bernstein 設計，特點是**容易寫出安全實作**：模數 p = 2^255 − 19（快速約化）、X25519 用 **Montgomery ladder 只需 x 座標**、Ed25519 用 **twisted Edwards 曲線的完整加法公式**（沒有特殊情況分支）、**簽章是確定性的**（不需要隨機 nonce）。**P-256** 是 NIST 標準曲線，在政府/金融標準（FIPS）中廣泛要求。

比較：
| 項目 | P-256 | Curve25519 |
| 標準 | NIST FIPS 186 | RFC 7748 / 8032（FIPS 186-5 也已納入 Ed25519） |
| 曲線形式 | Weierstrass | Montgomery / twisted Edwards |
| 簽章 nonce | 隨機（或 RFC 6979） | 確定性（由私鑰與訊息雜湊） |
| 實作陷阱 | 加法公式特殊情況、需檢查點有效性 | 較少，但要注意 cofactor（8） |
| 硬體 | 通用 Montgomery 乘法或特殊約化 | 2^255−19 特殊約化很快 |

> 硬體 PKA 常同時支援兩者：TLS 1.3 常用 X25519，車用與政府市場要求 P-256/P-384。
`);

Q('cry', 3, 2, 'TRNG（真亂數產生器）的硬體架構是什麼？', String.raw`
= TRNG = **熵源（entropy source）+ 數位化取樣 + 健康測試（health test）+ 後處理（conditioning）**，輸出通常再餵給 **DRBG** 產生大量亂數。常見熵源：**ring oscillator 的 jitter**（多個 RO 用另一個時脈取樣）、**亞穩態**、**電阻熱雜訊**等。

架構：
1. **熵源**：例如多個 free-running ring oscillator，jitter 累積後用系統時脈取樣，XOR 合併。
2. **數位化**：取樣得到原始位元（raw bits），熵通常 < 1 bit/bit。
3. **健康測試**：持續監測熵源是否失效（見下一題）。
4. **Conditioning**：用雜湊（SHA-256）或 CBC-MAC 壓縮，提高每 bit 熵（例如把 2 倍以上的原始熵壓成全熵輸出）。
5. **DRBG**：用 TRNG 輸出當 seed，產生高速亂數（例如 AES CTR_DRBG）。

設計挑戰：
- **熵評估**：需要隨機過程模型（stochastic model）證明熵下限（AIS-31 要求）。
- **攻擊**：頻率注入（EM 注入讓 RO 鎖相 → 熵大幅下降）、溫度電壓極端條件 → 健康測試要能偵測。
- **驗證**：模擬時無法產生真實隨機性，要用模型 + 矽後量測（統計測試 NIST SP 800-22、熵估計 SP 800-90B）。
- 實體佈局：RO 不能被工具最佳化掉（dont_touch）、避免和其他時脈耦合。
`);

Q('cry', 2, 3, 'TRNG 的健康測試要做什麼？NIST SP 800-90B 定義了哪些測試？', String.raw`
= 健康測試持續檢查熵源是否故障或被攻擊。SP 800-90B 要求：**啟動測試（startup test）**、**連續測試（continuous test）**，以及**需求時測試（on-demand）**。兩個強制的連續測試是 **Repetition Count Test（RCT）** 和 **Adaptive Proportion Test（APT）**。

- **RCT**：偵測同一個值**連續重複太多次**（熵源卡住）。門檻 C = 1 + ⌈20 / H⌉（H 為每個樣本的宣告熵，假陽性率 2^-20）。
- **APT**：在一個視窗（例如 512 或 1024 個樣本）中，計算第一個樣本值**出現的次數**，超過門檻表示分布嚴重偏差。

其他常見測試（AIS-31 或廠商自訂）：
- 0/1 比例（monobit）、runs test、autocorrelation。

失效處理：
- 偵測到失效時**停止輸出**、標記錯誤、通知軟體，並可能重新啟動熵源。
- 測試門檻要權衡誤報率（false alarm）與偵測能力。

> 硬體實作很小（幾個計數器與比較器），但對 FIPS 140-3 認證是必要項目。
`);

Q('cry', 2, 2, 'DRBG 是什麼？為什麼有了 TRNG 還需要 DRBG？', String.raw`
= **DRBG（Deterministic Random Bit Generator）**是用 seed 產生**密碼學安全的偽亂數**的演算法，SP 800-90A 定義 **CTR_DRBG（基於 AES）**、**Hash_DRBG**、**HMAC_DRBG**。TRNG 速度慢（可能只有每秒數 Mbit 以下）且品質受環境影響，DRBG 能**高速產生**大量亂數，並在數學上提供**前向/後向安全性**。

流程：
1. **Instantiate**：用 TRNG 的熵 + nonce + personalization string 初始化內部狀態。
2. **Generate**：產生輸出，並更新內部狀態（backtracking resistance）。
3. **Reseed**：定期或請求次數達上限時，重新用 TRNG 熵更新（prediction resistance）。

CTR_DRBG（AES-256）：
- 內部狀態 = Key（256 bit）+ V（128 bit）。
- Generate：輸出 AES_Key(V+1), AES_Key(V+2)...，結束後 Update 狀態。
- 每次 Generate 最多 2^19 bits，reseed 間隔最多 2^48 次（規格上限，實務會更短）。

> 硬體 crypto 子系統常把 TRNG + CTR_DRBG 做在一起，共用 AES core；DRBG 內部狀態是敏感資料，要保護。
`);

Q('cry', 1, 2, 'SM2、SM3、SM4 是什麼？和國際演算法對應關係？', String.raw`
= 中國國密標準：**SM2**：橢圓曲線公鑰演算法（256-bit 曲線，簽章/金鑰交換/加密），對應 ECDSA/ECDH。**SM3**：雜湊函數，輸出 256 bit，結構類似 SHA-256（Merkle–Damgård、64 回合）。**SM4**：分組密碼，**128-bit block、128-bit key、32 回合**的非平衡 Feistel 結構，對應 AES。

硬體觀點：
- **SM4**：每回合用 4 個 S-box（8-bit）+ 線性轉換 L；加解密結構相同、只差回合金鑰順序反向，硬體共用容易。32 回合比 AES-128 多，迭代架構約 32 拍/block。
- **SM3**：結構和 SHA-256 相似，關鍵路徑也是多運算元加法；message expansion 產生 68 + 64 個字。
- **SM2**：和 ECC 硬體共用 PKA（模乘、點運算），只是曲線參數不同；簽章流程包含使用者身分雜湊 ZA。

> 若產品要銷往中國市場（例如手機、支付、車用），crypto IP 通常要同時支援國際與國密演算法，面試提到這點能展現產品經驗。
`);

Q('cry', 2, 3, '後量子密碼（ML-KEM / ML-DSA）在硬體實作上有什麼挑戰？', String.raw`
= ML-KEM（FIPS 203，Kyber）和 ML-DSA（FIPS 204，Dilithium）是**基於格（lattice）**的演算法，核心運算是**多項式乘法（用 NTT 加速）**、**大量 SHAKE 雜湊（矩陣產生與取樣）**、**取樣與壓縮/解壓縮**。硬體挑戰：**NTT 架構與記憶體頻寬**、**Keccak 吞吐量**、**金鑰與密文尺寸大**、**拒絕取樣造成時間不固定（ML-DSA）**、以及**側通道防護（masking 成本高）**。

參數：
- ML-KEM：n = 256、q = 3329，模組維度 k = 2/3/4（512/768/1024）。
- ML-DSA：n = 256、q = 8380417，簽章需要 rejection sampling 迴圈（次數隨機）。

硬體設計：
- **NTT 單元**：butterfly（模乘 + 加減），用 Cooley-Tukey/Gentleman-Sande，記憶體存取樣式要避免 bank conflict。
- **模約化**：q 很小（12 或 23 bit），可用 Barrett / Montgomery，或針對 q 的特殊結構。
- **Keccak core**：常是瓶頸，要高速。
- **記憶體**：公鑰 800~1600 bytes、ML-DSA 簽章 2.4~4.6 KB，比 ECC 大得多，影響 SRAM 與傳輸。
- **共用**：ML-KEM 與 ML-DSA 共用 NTT + Keccak 是常見做法。

安全：
- **Masking**：格密碼的 masking 需要 boolean ↔ arithmetic masking 轉換，成本高。
- **Fault**：ML-DSA 的確定性簽章可能受 fault 攻擊；ML-KEM 解封裝的 FO transform 要 constant-time 比較。
- **混合模式（hybrid）**：過渡期 ECDH + ML-KEM 並用。
`);

Q('cry', 3, 2, 'Key ladder（金鑰階梯）是什麼？硬體上怎麼設計才安全？', String.raw`
= Key ladder 是**多層金鑰推導/解密的硬體機制**：**根金鑰（root key，例如 OTP 中的晶片唯一金鑰）**只存在硬體內，用它**解密或推導下一層金鑰**，一層一層往下，最後得到用來解密內容的**工作金鑰（content key）**。**所有中間金鑰都只存在硬體 key slot 中，軟體永遠看不到明文金鑰**，只能下指令「用 slot X 的金鑰解密資料到 slot Y」。

典型（例如付費電視 CAS、DRM）：
- Level 1：Root key（OTP）解密 E(K1) → K1（存在硬體）。
- Level 2：K1 解密 E(K2) → K2。
- Level 3：K2 解密 E(CW) → Control Word，直接送到 descrambler（不經過軟體）。

安全設計要點：
1. **Key slot 不可讀回**：只能寫入（或由 ladder 產生）、只能被指定的 crypto engine 使用。
2. **金鑰用途綁定（key usage policy）**：每個 slot 有屬性（可用演算法、可加密/解密、可匯出與否、可用於推導下一層），防止把金鑰當資料解密出來（例如用 K1 去「加密」K1 本身再讀出）。
3. **層級規則**：只能由上層推導下層，不能跳層或回推。
4. **Root key 存取**：只有 ladder 硬體可用，CPU 無路徑。
5. **抗側通道與故障注入**：ladder 的解密運算是 DPA 的主要目標（攻擊者可以反覆送入 E(K)），必須有防護；也要防止 fault 讓 key slot 屬性失效。
6. **清除**：模式切換、錯誤、debug 啟動時清除 key slot。

> 你的 Key Ladder 實務經驗可以在這裡展開，例如每層用的演算法（AES-ECB/TDES）、slot 數量、規格（例如 ETSI、DVB）。
`);

Q('cry', 2, 2, '晶片中的金鑰要存在哪裡？OTP/eFuse、PUF、BBRAM 有什麼差別？', String.raw`
= 常見選項：**OTP / eFuse**（一次燒錄，永久保存，例如晶片唯一金鑰、安全開機公鑰雜湊）、**PUF（Physical Unclonable Function）**（利用製程變異產生晶片獨有的金鑰，**不儲存金鑰本身**）、**BBRAM（Battery-Backed RAM）**（靠電池保存，可快速清除）、以及**外部 flash（加密後存放）**。

| 方式 | 優點 | 缺點 |
| eFuse | 便宜、成熟 | 可被物理攻擊（顯微鏡看熔斷狀態）、只能燒一次 |
| Anti-fuse OTP | 物理上較難讀取 | 面積與成本較高 |
| PUF（SRAM PUF、RO PUF） | 金鑰不存在（斷電即無）、抗物理讀取 | 需要 helper data + ECC，受環境/老化影響 |
| BBRAM | tamper 時可立即清除 | 需要電池 |
| 外部 flash（wrapped key） | 容量大 | 需要上層金鑰保護 |

設計要點：
- OTP 讀取要有**存取控制**（只有 key ladder 或 secure boot 硬體能讀），讀出後直接送到 key slot。
- OTP 要有**完整性保護**（ECC 或冗餘位元），防止攻擊者燒更多 bit 改變值（例如把 secure boot 關閉 bit 燒成 1）→ 安全旗標要設計成「燒錄只能讓系統更安全」。
- **Key wrapping**：用晶片根金鑰把其他金鑰加密後存在外部 flash。
`);

Q('cry', 1, 2, 'CMAC、CCM 是什麼？AEAD 的概念？', String.raw`
= **CMAC**（AES-CMAC）是基於 block cipher 的 MAC：CBC-MAC 加上**子金鑰（K1、K2，由 AES_K(0) 推導）**處理最後一個 block，修正了原始 CBC-MAC 對不同長度訊息不安全的問題。**CCM** = **CTR 加密 + CBC-MAC 認證**，是 AEAD 模式。**AEAD（Authenticated Encryption with Associated Data）**同時提供**機密性**與**完整性/真實性**，並可認證不加密的附加資料（AAD，例如封包標頭）。

常見 AEAD：
| 模式 | 結構 | 特性 |
| AES-GCM | CTR + GHASH | 可平行、高速，主流 |
| AES-CCM | CTR + CBC-MAC | 認證部分無法平行，IoT/BLE/Wi-Fi 常用 |
| ChaCha20-Poly1305 | ARX 串流 + Poly1305 | 軟體快，無 AES 硬體時常用 |

硬體：
- CCM 需要對每個 block 做兩次 AES（一次 CTR、一次 CBC-MAC），單一 AES core 吞吐量減半，或用兩個 core。
- CMAC/CCM 都只用 AES 加密方向。

> 安全要求：「先驗證再解密釋出」—— AEAD 解密時 tag 驗證失敗，絕不能把明文交給上層。
`);

Q('cry', 1, 2, 'ChaCha20-Poly1305 的硬體特性是什麼？', String.raw`
= **ChaCha20** 是串流密碼：512-bit 狀態（16 個 32-bit 字），做 **20 回合（10 個 double round）**，每回合是 **quarter round 的 ARX 運算（Add、Rotate、XOR）**，產生 512-bit keystream。**Poly1305** 是在 **模 2^130 − 5** 上的多項式 MAC。兩者組合成 AEAD（RFC 8439）。

硬體特性：
- ChaCha20 沒有 S-box，**只有 32-bit 加法、XOR、旋轉**，天然 constant-time，軟體在沒有 AES-NI 的 CPU 上很快。
- 硬體中 32-bit 加法鏈是關鍵路徑；4 個 quarter round 可平行。
- Poly1305 需要 130-bit × 128-bit 的模乘，類似 GHASH 但是是整數模運算（有進位）。

用途：
- TLS 1.3、WireGuard、行動裝置（無 AES 加速時）。

> 面試回答時可以比較：「AES-GCM 在有硬體加速時最快；ChaCha20 在純軟體、低階 CPU 上更快且天然抗 cache-timing 攻擊。」
`);

Q('cry', 2, 2, '如何計算加解密 IP 的吞吐量（throughput）與延遲（latency）？', String.raw`
= **吞吐量 = 每次處理的位元數 × 時脈頻率 ÷ 每次所需時脈數**（再乘上平行 core 數）。**延遲 = 一個 block 從輸入到輸出所需時脈數 ÷ 頻率**。系統層級還要考慮**DMA 頻寬、設定開銷（key expansion、IV 載入）、匯流排效率**。

例子：
- AES-128 迭代 core（11 拍/block）@ 400 MHz：128 × 400M / 11 ≈ **4.65 Gbps**，延遲 11 × 2.5 ns = 27.5 ns。
- 全管線 AES（每拍 1 block）@ 400 MHz：128 × 400M = **51.2 Gbps**，延遲約 11~14 拍。
- SHA-256（65 拍/512-bit）@ 400 MHz：512 × 400M / 65 ≈ **3.15 Gbps**。

系統瓶頸：
- 64-bit AXI @ 400 MHz 理論 25.6 Gbps，讀寫各一半 → 若要同時讀明文寫密文，每方向 12.8 Gbps。
- 短封包時 key/IV 設定、描述子處理的固定開銷佔比高，有效吞吐量下降 → 需要「每封包設定時間」也納入計算。

> 面試時可以反問「封包大小分布」，展現你知道小封包效能才是真正的挑戰。
`);

Q('cry', 3, 2, '加解密 IP 要怎麼驗證？', String.raw`
= 驗證三大來源：**標準測試向量（NIST CAVP / ACVP、RFC 範例）**、**軟體參考模型（C/Python 模型，例如 OpenSSL）比對隨機測試**、**協定與系統情境（DMA、中斷、錯誤處理、權限控制）**。另外要做**安全驗證**：key 不可讀出、錯誤時清除、權限檢查、側通道/故障注入評估。

功能驗證：
- **Known Answer Test（KAT）**：每種演算法與模式用標準向量。
- **隨機測試**：UVM 隨機產生 key、IV、資料長度（包含 0 長度、非 block 對齊、極大長度），用 C model（DPI-C 呼叫 OpenSSL）產生預期結果。
- **邊界**：GCM 的 AAD 長度、IV 非 96 bit、CTR 計數器溢位、XTS ciphertext stealing。
- **錯誤**：tag 不符、非法設定組合、DMA 錯誤、中途 abort。

安全驗證：
- 用 **formal（例如 JasperGold Security Path Verification）** 證明 key 暫存器的值不會傳到可讀的暫存器或 bus。
- 權限：Non-secure 存取 Secure 資源被拒。
- 清除：錯誤或 abort 後所有敏感暫存器為 0。
- Debug/scan 模式下 key 不可見。

矽前/矽後：
- FPGA 原型跑 OpenSSL 測試、FIPS 140-3 認證需要 CAVP 證書。
- 側通道：模擬功耗或矽後 TVLA 測試。
`);

Q('cry', 2, 2, '一個完整的 crypto engine（例如 SoC 中的安全子系統）通常包含哪些模組？', String.raw`
= 常見組成：**匯流排介面（設定用 APB/AXI-Lite + 資料用 AXI master DMA）**、**描述子/指令佇列**、**對稱加密核心（AES、SM4、ChaCha20）**、**雜湊核心（SHA-2、SHA-3、SM3）**、**公鑰加速器 PKA（RSA/ECC/PQC）**、**TRNG + DRBG**、**Key 管理（key slot、key ladder、OTP 介面）**、**存取控制與防火牆**、**錯誤與中斷控制**、**安全監控（tamper、glitch 偵測）**。

資料流：
- 軟體建立描述子（來源位址、目的位址、長度、演算法、key slot 編號、IV 位址）→ DMA 讀取資料 → engine 運算 → DMA 寫回 → 完成中斷。
- 鏈結描述子：一次處理多個封包；或「hash + cipher 串接」（例如 encrypt-then-MAC 一次完成）。

架構選擇：
- **Look-aside**（CPU 交給 engine 處理後再取回）vs **Inline**（在資料路徑上直接加解密，例如 storage、network 線速）。
- 多 context/多 channel：同時服務 Secure 與 Non-secure 使用者，context 之間隔離。

> 面試時畫出這個方塊圖，並指出你負責的部分與介面，是最好的「自我介紹」素材。
`);

Q('cry', 2, 2, '什麼是 constant-time 硬體設計？哪些設計會造成 timing leakage？', String.raw`
= Constant-time 指**運算所需時間（時脈數）與秘密資料（key、明文、私鑰）無關**。造成 timing leakage 的常見設計：**資料相依的提早結束**、**資料相依的條件運算（例如 RSA 條件減法、double-and-add）**、**資料相依的記憶體存取（cache、bank conflict）**、**比對時找到第一個不同就停止（tag/password 比對）**、**資料相依的 stall 或仲裁**。

例子與修正：
| 問題 | 修正 |
| 平方乘：bit=1 才多做一次乘 | Montgomery ladder / always multiply |
| Montgomery final subtraction | 總是計算並用 constant-time MUX 選擇 |
| 迴圈除法的提早結束 | 固定迭代次數 |
| Tag 比較逐 byte 提早失敗 | 全部比完：«diff |= a[i] ^ b[i]» |
| 零值跳過（零乘法捷徑） | 移除最佳化 |

硬體中的細節：
- 時間 constant 不代表功耗 constant；功耗仍可能洩漏（需 masking 等）。
- 軟體看得到的「完成中斷時間」「status busy 持續時間」也是 timing 通道。
- 驗證：用 formal 或模擬證明完成時間不依賴秘密輸入（例如 information flow / 2-safety 檢查）。
`);

Q('cry', 2, 2, '加解密 IP 遇到錯誤（例如 GCM tag 驗證失敗、key 無效、DMA 錯誤）時應該怎麼處理？', String.raw`
= 原則：**不釋出不可信的結果**、**清除敏感中間值**、**提供足夠但不過多的錯誤資訊**、**不能讓錯誤處理本身成為側通道**。

具體做法：
1. **Tag 驗證失敗（AEAD 解密）**：輸出緩衝中的明文要丟棄或清除；若是 inline/streaming 已經寫出部分明文，系統層要確保上層不會使用（例如寫到暫存區，驗證通過才移交）。
2. **Key 無效 / 權限不符**：拒絕操作、回 bus 錯誤或設定錯誤狀態，不能用預設 key（例如全 0）偷偷完成。
3. **DMA 錯誤**：停止該通道、記錄錯誤位址、清除內部狀態。
4. **故障偵測（fault detected）**：例如冗餘計算不一致、FSM 非法狀態 → 清除 key、鎖定 engine、通報安全監控（可能需要 reset 才能恢復）。
5. **錯誤資訊**：status 暫存器提供錯誤類型；但不提供可被用來做 oracle 的細節（例如 padding oracle）。
6. **時間**：錯誤檢查的時間不應依賴秘密資料（例如 tag 比較 constant-time）。

> Padding oracle（CBC）、Bleichenbacher（RSA PKCS#1 v1.5）都是「錯誤資訊洩漏」造成的經典攻擊，可以舉例。
`);
})();
// ================= 數位 IC 面試題庫：側通道與故障注入、TEE / Secure Boot / 金鑰、Arm CPU Security =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- 側通道・故障注入 ----------------
Q('sca', 3, 1, '側通道攻擊（side-channel attack）有哪些種類？', String.raw`
= 側通道攻擊不破解演算法本身，而是**觀察實作的物理特徵**推測秘密：**時間（timing）**、**功耗（power：SPA/DPA/CPA）**、**電磁輻射（EM）**、**cache / 微架構狀態**、**聲音、光（photon emission）**等。另一類相關的是**主動攻擊：故障注入（fault injection）**。

分類：
| 類型 | 觀察 / 手段 | 代表攻擊 |
| Timing | 執行時間 | RSA timing、tag 比對時間 |
| Power | 功耗波形 | SPA、DPA、CPA、template |
| EM | 電磁場（可局部量測） | EM-DPA、局部探頭定位 |
| Microarchitectural | cache、分支預測、TLB | Flush+Reload、Spectre |
| Fault（主動） | 電壓/時脈 glitch、雷射、EM 脈衝 | DFA、Bellcore、繞過 secure boot |

攻擊者模型：
- **非侵入式**（不打開晶片，量功耗/EM/時間）、**半侵入式**（去封裝但不接觸電路，雷射、EM）、**侵入式**（探針、FIB 修改電路）。

> 加解密 IP 工程師要能說出「我們的威脅模型是哪一類攻擊者」，因為防護等級差很多。
`);

Q('sca', 3, 2, 'SPA 和 DPA 有什麼不同？', String.raw`
= **SPA（Simple Power Analysis）**：直接**觀察一條或少數幾條功耗波形**，從波形形狀辨識運算序列（例如 RSA 的平方與乘法形狀不同，可以直接讀出指數 bit）。**DPA（Differential Power Analysis）**：蒐集**大量波形**，對猜測的 key 部分計算中間值，用**統計方法（差分平均、相關係數）**找出和實際功耗最相關的猜測，即使雜訊很大也能萃取微小的資料相依洩漏。

比較：
| 項目 | SPA | DPA |
| 波形數 | 1~少量 | 數百到數百萬 |
| 利用的洩漏 | 運算序列/控制流程差異 | 資料值相依的微小功耗差 |
| 典型目標 | RSA/ECC 指數或純量的條件分支 | AES 第一/最後回合 S-box 輸出 |
| 對策 | 規則化運算（constant flow） | masking、hiding |

> SPA 的對策和 timing 很像（消除秘密相依的控制流程），DPA 的對策則必須處理資料本身的洩漏。
`);

Q('sca', 3, 3, 'CPA（Correlation Power Analysis）攻擊 AES 的流程是什麼？', String.raw`
= CPA 對 AES 第一回合：**每次只猜 key 的一個 byte（256 種可能）**，對每個明文計算假設中間值 **S-box(p ⊕ k_guess)**，套用**功耗模型（Hamming weight 或 Hamming distance）**得到預測功耗，再和**實際量測波形的每個時間點計算皮爾森相關係數**。正確的 key guess 會在 S-box 運算的時間點出現明顯的相關峰值。16 個 byte 各自獨立攻擊，複雜度只有 16 × 256。

步驟：
1. 蒐集 N 條波形與對應明文（或密文，攻擊最後一回合）。
2. 選中間值：S-box 輸出（非線性，相關性好）。
3. 功耗模型：
   - **HW**：適合預充電匯流排、軟體實作。
   - **HD**：暫存器從舊值變新值的翻轉數，**硬體 AES 通常用最後一回合的暫存器 HD**（state 暫存器前後回合的差異）。
4. 計算每個 key guess 在每個時間點的相關係數，取最大。
5. 需要的波形數 ∝ 1/ρ²（ρ 為真實相關性），雜訊越大需要越多。

為什麼「分而治之」可行？
- 中間值只依賴一個 key byte，把 2^128 的搜尋拆成 16 × 2^8。

> 硬體迭代 AES 常見攻擊點：**最後一回合**（沒有 MixColumns），用密文與最後回合 key byte 推算前一回合 state 暫存器的 HD。
`);

Q('sca', 2, 3, '什麼是 TVLA？怎麼用來評估側通道洩漏？', String.raw`
= **TVLA（Test Vector Leakage Assessment）**是**不需要實際攻擊**的洩漏檢測方法：用 **Welch's t-test** 比較兩組波形（例如 **固定輸入 vs 隨機輸入**，fixed-vs-random），若某個時間點 **|t| > 4.5**，表示功耗在統計上與資料相關（存在洩漏），信心水準約 99.999%。

流程：
1. 用相同 key，交錯量測「固定明文」與「隨機明文」兩組波形（各數十萬到數百萬條）。
2. 每個時間點計算 t 值：«t = (μ1 − μ2) / sqrt(s1²/n1 + s2²/n2)»。
3. 檢查是否有 |t| > 4.5；masked 設計要測**高階 t-test**（先對波形做中心化與次方，偵測二階、三階洩漏）。

優缺點：
- 優點：與演算法、攻擊模型無關，適合當作「pass/fail」的驗收工具，也可用在**矽前模擬功耗**。
- 缺點：有洩漏不代表能被實際利用（可能高估）；沒有偵測到也不保證安全（量測數不夠、波形對齊問題）。

> 設計流程中，可以在 RTL/gate-level 模擬的功耗或 toggle 資料上做 TVLA，早期發現洩漏。
`);

Q('sca', 3, 3, 'Masking（遮罩）是怎麼防禦 DPA 的？', String.raw`
= Masking 把每個敏感中間值 x **拆成多個隨機份額（shares）**：例如一階布林遮罩 **x = x0 ⊕ x1**，其中 x1 是每次運算都重新產生的隨機數。所有運算都在 shares 上進行，**任一個 share 單獨看都是均勻隨機、和 x 無關**，所以功耗與單一中間值的相關性消失。攻擊者必須同時結合 d+1 個點（**高階 DPA**），所需波形數隨雜訊呈指數增加。

線性與非線性運算：
- **線性運算（XOR、ShiftRows、MixColumns）**：對每個 share 分別運算即可。
- **非線性運算（S-box 中的 AND / GF 乘法）**：shares 之間必須交叉相乘，需要**額外的隨機數（refresh）**防止重新組合，這是成本與難度所在。

成本：
- 面積：一階 masked AES 常為原本的 2~4 倍，高階更多。
- 隨機數：每個 S-box 每回合需要數十 bit 新鮮亂數 → 需要高速 PRNG（通常由 TRNG seed 的輕量 PRNG）。
- 時序：額外管線級。

算術遮罩：
- RSA/ECC 用算術遮罩（x = x0 + x1 mod n）或盲化；PQC 需要 boolean 與 arithmetic 之間轉換。
`);

Q('sca', 2, 3, '硬體實作 masking 時為什麼會因為 glitch 而失效？什麼是 Threshold Implementation 和 DOM？', String.raw`
= 理論上 masking 假設每個運算的功耗只依賴它的輸入 shares；但在 CMOS 硬體中，**組合邏輯的 glitch 會讓訊號短暫地同時依賴多個 shares**（例如 AND(x0, y1) 和 AND(x1, y0) 的結果在 XOR 前互相作用），**瞬間的功耗可能與未遮罩的值相關**，使一階 masking 在硬體上仍被一階 DPA 攻破。**Threshold Implementation（TI）**和 **Domain-Oriented Masking（DOM）**是**考慮 glitch 的 masking 設計方法**。

TI（Nikova 等人）：
- 要求 **non-completeness**：每個組合邏輯函數只能使用**部分 shares**（不能看到全部），因此 glitch 也無法組合出秘密。
- 需要**暫存器切開**各段，並滿足 uniformity（輸出 shares 均勻分布）。
- 一階 TI 對度數 2 的函數至少需要 3 shares。

DOM（Groß 等人）：
- shares 分成「domain」，跨 domain 的乘積項**加上新鮮亂數後先暫存**，再和同 domain 項合併。
- d 階安全只需要 d+1 shares，面積比 TI 小。

實作要點：
- 暫存器位置不能被合成工具 retiming 或合併；shares 的組合邏輯不能被最佳化合併 → 要用 keep/dont_touch。
- 隨機數品質與時機重要。
- 驗證：用 **glitch-extended probing model** 的工具（例如 SILVER、maskVerif、PROLEAD）做形式驗證或模擬評估。
`);

Q('sca', 3, 2, '除了 masking，還有哪些 hiding 類的側通道對策？', String.raw`
= Hiding 的目標是**降低訊號雜訊比（SNR）**，讓洩漏淹沒在雜訊或時間不確定性中：**時間上隨機化**（隨機延遲、dummy rounds、shuffling 運算順序、隨機時脈/jitter）、**振幅上**（雜訊產生器、平衡功耗的 dual-rail 邏輯如 WDDL、低洩漏電源濾波）。

常見方法：
| 方法 | 原理 | 成本/限制 |
| Random delay / dummy cycles | 讓攻擊點在時間上錯位 | 降吞吐；可被對齊技術削弱 |
| Shuffling | 隨機改變 16 個 S-box 的處理順序 | 只適用串列架構 |
| Random clock / clock jitter | 波形無法對齊 | 時序設計複雜 |
| Noise generator | 平行產生隨機切換 | 功耗增加 |
| Dual-rail precharge（WDDL、SABL） | 每個 bit 同時有正反兩條線，切換數固定 | 面積 2~3 倍，需嚴格對稱繞線 |
| On-chip voltage regulator / 電流平坦化 | 外部看不到內部電流變化 | 類比設計 |

原則：
- Hiding 只能**增加所需波形數（通常線性或多項式倍數）**，不像 masking 能讓難度指數增加；高安全等級通常 **masking + hiding 一起用**。
- 對 EM 局部量測，全域雜訊效果有限。
`);

Q('sca', 1, 2, 'EM（電磁）側通道攻擊和功耗分析有什麼不同？', String.raw`
= EM 攻擊用**磁場探頭貼近晶片表面**量測電磁輻射。和功耗不同，EM 可以**局部量測**：探頭放在特定電路（例如 crypto core）上方，**避開其他電路的雜訊**，SNR 往往比全晶片功耗高；而且**不需要改動電路板**（不用插入量測電阻）。

影響：
- 全域的雜訊產生器或其他電路活動對 EM 局部量測的遮蔽效果較差。
- 晶片佈局（floorplan）會影響洩漏：敏感電路集中、上方有大面積電源網路可降低洩漏。
- 對策：masking 仍然有效；metal shield 層、隨機化實體位置（少見）。

EM 也用於**主動攻擊（EMFI，電磁故障注入）**：用強脈衝在局部誘發故障。
`);

Q('sca', 3, 2, '故障注入（fault injection）攻擊有哪些手段？攻擊者的目標是什麼？', String.raw`
= 手段：**電壓 glitch**（瞬間降低或拉高電源）、**時脈 glitch**（插入過短的時脈週期造成 setup 違規）、**EM 脈衝（EMFI）**、**雷射/光注入**（可精準到單一電晶體或暫存器）、**溫度極端**、**body bias injection**，以及軟體觸發的 **Rowhammer、CLKSCREW/Plundervolt（濫用 DVFS）**。

攻擊目標：
1. **跳過指令或檢查**：例如 secure boot 的簽章驗證分支、debug lock 檢查 → 直接取得控制權。
2. **錯誤運算結果做差分分析（DFA）**：從正確與錯誤密文推出 key（AES DFA、RSA-CRT Bellcore）。
3. **改變安全狀態**：讓 FSM 跳到「已授權」、讓 lifecycle 讀成開發模式。
4. **讓 TRNG 失效或使亂數可預測**。
5. **繞過記憶體保護**（MPU/防火牆設定被錯誤載入）。

> 故障注入對 secure boot、key ladder、PIN 驗證等「決策點」威脅最大，是安全晶片認證（CC、EMVCo）的必測項目。
`);

Q('sca', 2, 3, 'AES 的差分故障分析（DFA）怎麼運作？', String.raw`
= 經典 DFA：在 **AES 第 8 或第 9 回合（MixColumns 之前）注入單一 byte 錯誤**，因為 MixColumns 會把一個 byte 的錯誤擴散到一整欄（4 bytes），比較**正確密文與錯誤密文**的差異，對最後回合 key 的 4 個 byte 建立方程式，可以大幅縮小候選。Piret–Quisquater 的方法在第 8 回合注入一次故障，加上少量窮舉，就能恢復 AES-128 key。

要點：
- 錯誤擴散規律（MixColumns 的線性結構）提供差分方程式。
- 攻擊者需要**同一明文的正確與錯誤密文**。
- 也可攻擊 key schedule、最後回合 S-box 等。

對策：
- **偵測**：冗餘計算（重算一次或用解密驗證）、雙路徑比較、錯誤偵測碼（parity per byte，AES 可用 parity 預測）。
- **偵測到故障時不輸出密文**（或輸出隨機/全 0），並清除 key、計數錯誤次數（達上限鎖定）。
- **感測器**：電壓、時脈、光感測器在注入當下就觸發警報。
- **Infective countermeasure**：讓錯誤結果被隨機化，使攻擊者拿不到可用的差分資訊。
`);

Q('sca', 3, 2, '硬體上有哪些抵抗故障注入的對策？', String.raw`
= 分**偵測**和**容錯/冗餘**兩大類，並搭配**感測器**和**安全的錯誤反應**：時間冗餘（重算比較）、空間冗餘（雙核/雙路徑 lockstep）、資訊冗餘（parity、ECC、高漢明距離編碼）、控制流程保護（安全 FSM、double check）、環境感測器（電壓、時脈、溫度、光、EM、active shield）。

詳細：
| 類型 | 做法 | 例子 |
| 時間冗餘 | 同一運算做兩次比較，或加密後再解密驗證 | AES encrypt + decrypt check |
| 空間冗餘 | 兩套硬體同時運算比較（可一個反相） | lockstep CPU、雙 AES core |
| 資訊冗餘 | parity、ECC、AN code | 暫存器 parity、計數器冗餘 |
| 安全 FSM | 狀態高漢明距離、非法狀態偵測 | 見安全 FSM 題 |
| 關鍵決策雙重確認 | 多 bit 編碼的 enable（例如 8 bit 特定值才算 true） | «unlock == 8'hA5» |
| 感測器 | voltage glitch detector、clock frequency monitor、light sensor、temp sensor | 觸發 alert |

錯誤反應：
- 清除金鑰、重置 engine、記錄事件、累計次數達上限永久鎖定（lifecycle → terminated）。

> 注意冗餘可能被**同時對兩條路徑注入相同錯誤**繞過 → 讓兩條路徑時間錯開或資料表示不同（例如一個存反相值）。
`);

Q('sca', 2, 2, '晶片上的 glitch detector / 感測器怎麼設計？', String.raw`
= 常見感測器：**電壓偵測器**（比較器偵測 VDD 超出範圍、快速偵測瞬間下衝）、**時脈監測器**（偵測頻率過高/過低或缺脈衝，例如用獨立 RC 振盪器計數比較）、**延遲線感測器（timing-based glitch detector）**（一條比關鍵路徑稍長的延遲線，若 glitch 造成延遲變化/setup 違規就先於功能電路觸發）、**光感測器**、**溫度感測器**、**active shield**（頂層金屬網格，被切斷或短路即觸發）。

設計要點：
- **靈敏度 vs 誤報**：太敏感會在正常電源雜訊下誤觸發，需要依 PVT 與工作模式校準。
- **覆蓋**：感測器要分布在晶片各處（EM/雷射是局部攻擊）。
- **反應速度**：要在故障影響功能前偵測並阻擋（例如 gating 關鍵輸出）。
- **自我測試**：感測器本身可能被攻擊或失效，要有 BIST 確認在運作。
- **數位實作**：timing-based detector（例如把 FF 的 D 端接一條可調延遲線）可以用標準 cell 實作、隨製程自動追蹤。

> 和 DVFS 相關攻擊（CLKSCREW）結合：軟體調整頻率/電壓也應由硬體限制在安全範圍。
`);

Q('sca', 2, 2, '安全的 FSM（狀態機）要怎麼設計才能抵抗故障注入？', String.raw`
= 原則：**狀態編碼使用大漢明距離（例如任兩個合法狀態至少差 3~5 bit）**、**非法狀態一律進入 ERROR/LOCK 而非 IDLE**、**關鍵轉移（例如進入「已授權」狀態）需要多個條件同時成立**、**關閉合成工具的 FSM 重新編碼與最佳化**、**必要時用冗餘狀態暫存器比對**。

為什麼？
- 一般 binary 編碼下，翻 1 bit 就可能從「驗證中」跳到「驗證成功」。
- 大漢明距離讓單一或少數 bit 的故障只會落到非法狀態，被偵測。
- 非法狀態回到 IDLE 等於「重試機會」，攻擊者可以反覆嘗試；進入 LOCK 則需要 reset 並可累計次數。

搭配：
- 授權結果用**多 bit 編碼的布林值**（例如 «TRUE = 8'h96, FALSE = 8'h69»），其他值都當錯誤。
- 重要判斷做兩次（double check），兩次之間插入隨機延遲。
`, String.raw`
// 大漢明距離狀態編碼（任兩個狀態差 ≥ 4 bit）
localparam [7:0] S_IDLE   = 8'b0011_1010,
                 S_VERIFY = 8'b1100_0110,
                 S_GRANT  = 8'b0101_1101,
                 S_LOCK   = 8'b1010_0001;
(* fsm_encoding = "none", keep = "true" *) reg [7:0] st;
always @(posedge clk or negedge rst_n)
  if (!rst_n) st <= S_IDLE;
  else case (st)
    S_IDLE:   st <= start ? S_VERIFY : S_IDLE;
    S_VERIFY: st <= (sig_ok == 8'h96 && sig_ok_dup == 8'h96) ? S_GRANT :
                    (sig_ok == 8'h69) ? S_IDLE : S_LOCK;   // 非預期值 → LOCK
    S_GRANT:  st <= S_GRANT;
    S_LOCK:   st <= S_LOCK;                                 // 只能 reset 離開
    default:  st <= S_LOCK;                                 // 非法狀態 → LOCK
  endcase
assign alert = (st == S_LOCK);
`);

Q('sca', 1, 3, '什麼是 template attack？深度學習側通道攻擊又是什麼？', String.raw`
= **Template attack** 是最強的**剖析型（profiling）攻擊**：攻擊者先在**一顆可控制的相同裝置**上（可以設定 key），為每個中間值建立功耗的**多變量常態分布模板（平均值 + 共變異矩陣）**；再對目標裝置量測少量波形，用最大似然估計判斷最可能的 key。**深度學習 SCA**用 CNN/MLP 取代高斯模板，**能自動處理波形錯位（對抗隨機延遲/jitter）與非線性洩漏**，對 hiding 類防護特別有效。

意義：
- 剖析型攻擊在最壞情況下可能**只需要極少條波形**（甚至單條）。
- 評估標準（例如 CC 的 AVA_VAN.5）會假設攻擊者有剖析裝置的能力。

對設計的啟示：
- 不能只依賴 hiding（隨機延遲可被 CNN 學習對齊）。
- masking 仍是主要防線，但隨機數品質不佳或 masking 有缺陷時，深度學習能找出洩漏。
`);

Q('sca', 1, 3, '如何在矽前（pre-silicon）評估側通道洩漏？', String.raw`
= 矽前評估方法：**RTL/gate-level 模擬產生 toggle 或功耗波形 + TVLA**、**用功耗分析工具（PrimePower/Voltus）產生逐時脈功耗做統計測試**、**masking 正確性的形式化驗證（maskVerif、SILVER、Coco、PROLEAD）**、**EDA 安全簽核工具（例如 Ansys RedHawk-SC Security、Synopsys/Cadence 安全分析流程）**。

流程範例：
1. 對 masked AES 的 gate-level netlist 做數萬次模擬（隨機 vs 固定輸入），產生每拍的 toggle count 或 Hamming distance。
2. 計算 t-test，定位洩漏的時間點與 cell。
3. 回溯到 RTL 修正（例如 share 被合併、缺少暫存器、隨機數重用）。
4. Post-layout 再驗一次（佈局後 glitch 與耦合可能改變洩漏）。

優點：
- 不需要等晶片回來，修正成本低。
- 可以看到「哪一個 net」洩漏，矽後只看得到整體波形。

限制：
- 模擬量有限（百萬條波形的 gate-level 模擬很貴）、功耗模型與真實晶片仍有差距。
`);

Q('sca', 2, 2, '安全晶片常見的認證標準有哪些？FIPS 140-3 和 Common Criteria 有什麼不同？', String.raw`
= **FIPS 140-3**（美國 NIST/CMVP）：認證**密碼模組**的正確性與安全要求，分 **Level 1~4**（Level 3 起要求實體防篡改、身分認證、金鑰清除；Level 4 要求環境故障防護）；演算法須通過 **CAVP**，熵源要符合 SP 800-90B。**Common Criteria（ISO/IEC 15408）**：依**Protection Profile（PP）**評估產品安全功能，保證等級 **EAL1~7**，智慧卡/安全晶片常要求 **EAL5+ 且 AVA_VAN.5（高攻擊潛力）**，包含側通道與故障注入的實驗室攻擊測試。

其他：
- **SESIP / PSA Certified**：IoT 晶片的輕量安全認證（PSA Level 1~3，Level 3 包含物理攻擊）。
- **EMVCo**：支付晶片（信用卡）。
- **ISO/SAE 21434**：車用網路安全（流程）；功能安全則是 ISO 26262。
- **GlobalPlatform TEE certification**：TEE 實作。
- **AIS-31**：德國 BSI 的亂數產生器評估。

> 面試時說出你的 IP 曾配合哪個認證（例如 FIPS 140-3 Level 3、CC EAL5+），以及你做了哪些設計來滿足要求，非常有說服力。
`);

Q('sca', 1, 2, '什麼是硬體木馬（hardware Trojan）？如何防範？', String.raw`
= 硬體木馬是**惡意植入晶片中的電路**，在特定觸發條件下（罕見輸入組合、計數器到某值、外部訊號）啟動**惡意功能（payload）**：洩漏金鑰、停用安全功能、讓晶片失效。可能在設計（第三方 IP、內部人員）、EDA 工具或製造（不受信任的晶圓廠）階段植入。

防範：
- **設計階段**：第三方 IP 審查、程式碼審查、版本控管與簽核、**formal 驗證（安全屬性、資訊流不可洩漏 key）**、覆蓋率分析找出「從未被觸發的邏輯」（可疑）。
- **製造階段**：信任的 foundry、split manufacturing。
- **矽後**：功能測試、旁路分析（功耗/時延指紋比對 golden chip）、逆向工程抽檢。
- **執行時**：監控電路、冗餘比對。

> 和 crypto IP 相關：用 information flow（例如 JasperGold SPV）證明「key 只會流到 crypto core、不會流到任何輸出」，同時能防範設計錯誤與部分木馬。
`);

Q('sca', 1, 2, '侵入式（invasive）攻擊有哪些？晶片如何防護？', String.raw`
= 侵入式攻擊需要**去封裝並直接接觸電路**：**微探針（microprobing）**在金屬線上讀取 bus 資料、**FIB（Focused Ion Beam）**切斷或連接線路（例如接通被熔斷的 debug fuse、移除感測器）、**逆向工程**（去層拍照還原電路與 ROM 內容）、**讀取記憶體內容**（OTP/eFuse 用顯微鏡或 SEM 觀察）。

防護：
- **Active shield**：頂層金屬佈滿隨機訊號網格，偵測被切斷或短路。
- **Bus encryption / scrambling**：內部匯流排與記憶體加密，探針讀到的是密文。
- **Glue logic / 混淆佈局**：避免規則的標準結構便於辨識。
- **感測器**：光感測器偵測去封裝、溫度/電壓感測器。
- **金鑰不以明文長期存放**：PUF 取代 OTP、key 只在使用時解出。
- **ROM 加密或用 via-ROM 混淆**。

成本：
- 侵入式攻擊設備昂貴（FIB 數十萬美元以上），但攻擊高價值目標（付費電視、支付卡）時會被使用，所以高安全等級產品必須防護。
`);

// ---------------- TEE・Secure Boot・金鑰 ----------------
Q('sec', 3, 1, 'REE 和 TEE 是什麼？為什麼需要 TEE？', String.raw`
= **REE（Rich Execution Environment）**：一般作業系統（Android、Linux）與應用程式執行的環境，功能豐富但攻擊面大。**TEE（Trusted Execution Environment）**：與 REE **硬體隔離**的安全執行環境，執行小型可信的 OS（如 OP-TEE、Trusty、QSEE）與 **Trusted Applications（TA）**，處理金鑰、指紋/臉部辨識、DRM、支付等敏感工作。即使 REE 的 kernel 被攻破，TEE 中的資料仍受保護。

為什麼需要：
- 大型 OS 程式碼數千萬行，漏洞不可避免；把敏感功能移到小而可驗證的 TEE，縮小 TCB（Trusted Computing Base）。
- 硬體（TrustZone）保證 REE 無法讀取 TEE 的記憶體、週邊與金鑰。

GlobalPlatform 定義了 TEE 的標準 API：
- **TEE Client API**（REE 端呼叫 TEE）、**TEE Internal Core API**（TA 使用的 API，含 crypto）。

> 對加解密 IP 的意義：同一個 crypto engine 可能同時被 REE（一般加密，如檔案系統）和 TEE（金鑰、DRM）使用，硬體要能區分並隔離。
`);

Q('sec', 3, 2, 'TrustZone 在 SoC 硬體上是怎麼實現隔離的？需要哪些元件？', String.raw`
= 核心是**一個貫穿整個系統的安全屬性位元（NS bit）**：CPU 依目前 world 在每筆存取上標記 NS（AXI 的 AxPROT[1]），**interconnect、防火牆、週邊、記憶體控制器、cache、TLB、中斷控制器**都依此屬性做判斷。主要元件：**TrustZone-aware CPU**、**TZASC**（記憶體區段控制）、**TZPC / 週邊防火牆**、**TrustZone-aware GIC**（安全中斷）、**TZMA**（內部 SRAM 切分）、以及**Secure-aware DMA/master**。

各元件：
| 元件 | 功能 |
| CPU | Secure/Non-secure state，EL3 monitor 切換；cache line、TLB 帶 NS tag |
| TZASC（例如 TZC-400） | 擋在 DDR 前，依位址區段設定 S/NS 讀寫權限 |
| TZPC / PPC | 設定每個週邊的安全屬性 |
| GIC | 中斷分組（Group 0 / Secure Group 1 / Non-secure Group 1） |
| TZMA | 片上 SRAM 切成 Secure 與 Non-secure 區 |
| DMA / 其他 master | 必須正確產生 NS 屬性，NS 軟體不能設定成 Secure |
| SMMU | 對 DMA master 做位址轉換與安全屬性控制 |

設計重點：
- **NS 屬性不能遺失或被竄改**：每個 bridge、width converter、async bridge 都要正確傳遞 AxPROT。
- 所有防火牆設定暫存器本身必須 Secure-only，可以 lock。
- Debug 也要分安全等級（SPIDEN 等）。
`);

Q('sec', 3, 2, 'Secure Boot 的流程是什麼？Chain of Trust 怎麼建立？', String.raw`
= Secure boot 從**不可改變的 Root of Trust（晶片內 BootROM + OTP 中的公鑰雜湊）**開始，**每一階段在執行下一階段之前先驗證它的數位簽章**，形成**信任鏈（chain of trust）**：BootROM → 第一階段 bootloader → TF-A / trusted firmware → TEE OS → REE bootloader → OS kernel。任何一環驗證失敗就停止開機（或進入 recovery）。

典型步驟：
1. 晶片 reset，CPU 從 **BootROM** 執行（ROM 無法被修改）。
2. BootROM 從 flash 讀取 BL2 映像與其**簽章、公鑰**。
3. 計算公鑰的 hash，和 **OTP 中燒錄的 ROTPK hash** 比對（公鑰本身可以放 flash，節省 OTP）。
4. 用公鑰驗證 BL2 簽章（RSA-PSS / ECDSA，通常用 crypto 加速器 + SHA 引擎）。
5. 檢查**版本號 ≥ OTP 中的最小版本（anti-rollback）**。
6. 可選：解密映像（firmware 加密，保護 IP）。
7. 跳到 BL2 執行，BL2 再以同樣方式驗證下一階段。

硬體需求：
- BootROM、OTP（ROTPK hash、anti-rollback counter、lifecycle、secure boot enable fuse）、SHA/PKA 加速、安全 SRAM（驗證時映像放在 TEE 可控記憶體，避免 TOCTOU）。

> 補充：**Secure boot（驗證，失敗就停止）** 和 **Measured boot（量測並記錄，供遠端證明）** 不同。
`);

Q('sec', 3, 2, 'Root of Trust 是什麼？為什麼 BootROM 和 OTP 是信任根？', String.raw`
= Root of Trust（RoT）是系統中**被無條件信任、無法被軟體修改**的最底層元件，所有安全性都從它延伸。**BootROM**（光罩 ROM，製造時固定）提供**不可改變的初始程式碼**；**OTP / eFuse** 提供**不可改變的初始金鑰或公鑰雜湊與安全設定**。兩者結合讓晶片一上電就執行可信的驗證程式。

RoT 的要求：
- **不可變（immutable）**：ROM 程式碼與 OTP 值無法被改寫。
- **正確（correct）**：BootROM 的 bug 無法修補（例如 iPhone checkm8 漏洞），所以 BootROM 必須極度精簡並大量驗證（包括 fault injection 測試）。
- **受保護**：OTP 中的金鑰只能被特定硬體讀取。

延伸概念：
- **Hardware RoT 子系統**：如 Google OpenTitan、Microsoft Pluton、Caliptra（DICE + measurement），用獨立的安全處理器當 RoT。
- **RoT for Measurement / Reporting / Storage**（TCG 的分類）。

> BootROM 在故障注入下是主要目標（跳過簽章驗證分支），所以 ROM 程式通常會做**多次驗證、隨機延遲、驗證結果用多 bit 魔術值**等軟體層對策。
`);

Q('sec', 2, 2, 'Anti-rollback（防降版）是什麼？硬體怎麼實作？', String.raw`
= Anti-rollback 防止攻擊者**把韌體降回舊版（已知有漏洞但簽章仍有效）**。做法是在映像中帶**安全版本號（security version）**，硬體中維護**單調遞增的最小可接受版本（monotonic counter）**，開機時要求「映像版本 ≥ 計數器」，更新成功後把計數器往上推。

計數器的實作：
- **OTP / eFuse 位元**：每次升級燒一個 bit（thermometer code），燒了不能回復，真正單調；缺點是次數有限（例如 64 次）。
- **RPMB（eMMC/UFS 的 Replay Protected Memory Block）**：以 HMAC 保護的可寫區塊，有寫入計數器防重放，TEE 用來存版本號，次數不受限。
- **安全元件（SE）或 TPM 的 NV counter**。

注意：
- 不是每次版本更新都要提升 security version，只在修正安全漏洞時提升，以節省 fuse。
- 更新流程要確保新版能正常開機後才燒 fuse（避免變磚）。
`);

Q('sec', 3, 2, 'JTAG / debug 介面要怎麼做安全保護？', String.raw`
= Debug 介面能讀寫任意記憶體與暫存器，必須依**產品生命週期（lifecycle）**與**認證**控制：**開發階段開放**、**量產後關閉或需要認證才開啟（authenticated debug，challenge-response）**、**Secure world 的 debug 與 Non-secure 分開控制（SPIDEN/DBGEN）**、**開啟 debug 時清除或隔離金鑰**。

常見機制：
1. **Fuse 永久關閉**：量產燒 fuse 關閉 JTAG（簡單但退貨分析困難）。
2. **Authenticated debug**：晶片產生 nonce，debugger 用廠商私鑰簽 debug certificate（含允許等級、綁定晶片 ID），晶片驗證後才開啟對應等級的 debug。
3. **分級**：只開 Non-secure debug（DBGEN）而不開 Secure debug（SPIDEN）。
4. **Debug 開啟時的連帶效果**：切換到 debug key（不同於量產 key）、清除 key slot、禁用 key ladder 或 OTP 金鑰讀取。
5. **Scan chain 保護**：scan 模式進入時清除敏感暫存器、或敏感暫存器不在 scan chain、或 scan 輸出加密。

> 經典漏洞：量產晶片忘記關 JTAG、debug 開啟時 key 仍可用、scan chain 洩漏 AES key（scan-based attack）。
`);

Q('sec', 2, 2, '晶片的 lifecycle state（生命週期狀態）是什麼？通常有哪些狀態？', String.raw`
= Lifecycle 用 OTP 記錄晶片在**製造到報廢**中的階段，每個階段開放不同功能（debug、測試、金鑰注入、secure boot 強制與否）。典型：**RAW / TEST（晶圓測試）→ DEV（開發）→ PROD（量產、安全功能全開、debug 關閉）→ RMA（退貨分析，清除客戶秘密後重新開啟 debug）→ SCRAP / TERMINATED（報廢）**。

設計原則：
- **只能單向前進**（OTP 燒錄），不能從 PROD 回到 DEV。
- 每個狀態的編碼要**抗故障注入**（多 bit、高漢明距離），讀出值若不是合法狀態就當作最嚴格的狀態。
- 狀態轉換需要授權（例如 token 或簽章），防止任意轉換。
- **RMA 轉換時必須先清除客戶金鑰**（或使金鑰無法再被存取），才能開放 debug。

例子：
- OpenTitan 定義了 RAW、TEST_UNLOCKED、DEV、PROD、PROD_END、RMA、SCRAP 等狀態，並用多層 token 控制。

> 加解密 IP 依 lifecycle 決定行為：例如 DEV 狀態使用測試 key、PROD 才能使用正式 root key。
`);

Q('sec', 2, 2, '金鑰階層（key hierarchy）和 KDF 是什麼？為什麼不直接用根金鑰？', String.raw`
= 金鑰階層是**由少數根金鑰推導出多把用途不同的子金鑰**：根金鑰（HUK、OTP key）→ 用 **KDF（Key Derivation Function）** 加上**用途標籤（label/context）**推導 → 儲存加密金鑰、DRM 金鑰、attestation 金鑰、各 TA 的金鑰。**不直接使用根金鑰**是為了**限制暴露、用途分離、可撤換**。

原因：
- **用途分離**：同一把 key 用在不同用途可能互相攻擊（例如同時用於加密與 MAC）。
- **減少暴露**：根金鑰越少被使用，側通道與誤用風險越低。
- **可撤換與隔離**：某一子金鑰洩漏不影響其他；可以用新的 context 重新推導。
- **綁定**：KDF 輸入可以包含裝置 ID、韌體版本、TA UUID，達到金鑰綁定特定環境。

常見 KDF：
- **NIST SP 800-108**（KBKDF，基於 HMAC 或 CMAC 的計數器模式）。
- **HKDF**（RFC 5869，extract-then-expand）。

硬體：
- KDF 在 key ladder/crypto engine 內完成，推導出的 key 直接進 key slot，不給軟體看。
`);

Q('sec', 2, 2, '什麼是 HUK（Hardware Unique Key）？怎麼產生與使用？', String.raw`
= HUK 是**每顆晶片唯一、只有硬體可存取的對稱金鑰**，作為該晶片金鑰階層的根，用來推導**裝置綁定的金鑰**（例如安全儲存加密金鑰），讓加密的資料**只能在這顆晶片上解密**。

產生方式：
- **製造時注入**：測試階段由 TRNG 產生並燒入 OTP（晶片內產生，不離開晶片最佳），或由產線 HSM 產生後注入。
- **PUF**：每次開機由製程變異重建，不需要儲存。

使用原則：
- CPU 無法讀取 HUK；只能透過 crypto engine 的 KDF 用它推導子金鑰，或直接用於 key wrapping。
- 推導時加入 context：例如 «KDF(HUK, "storage", TA_UUID)»，每個 TA 得到不同金鑰。
- 在 debug/RMA 狀態下 HUK 應不可用，或改用不同的推導（避免開發者推導出量產金鑰）。

> OP-TEE 的 secure storage 使用 HUK 推導 SSK（Secure Storage Key），平台需要實作 «tee_otp_get_hw_unique_key()»，理想情況是由硬體 key slot 提供而不讓軟體看到明文。
`);

Q('sec', 1, 2, 'TEE 的安全儲存（secure storage）怎麼實作？RPMB 是什麼？', String.raw`
= TEE 安全儲存的資料最終仍存在 REE 可存取的 flash/檔案系統中，所以要**用裝置綁定的金鑰加密並做完整性保護**；而且要防止**回放攻擊（rollback：把舊的檔案放回去）**，這就需要 **RPMB（Replay Protected Memory Block）**：eMMC/UFS 中的特殊分區，**每次寫入都要帶 HMAC（用和 TEE 共享的 RPMB key）與寫入計數器**，裝置會拒絕計數器不正確或 HMAC 錯誤的寫入。

運作：
- RPMB key 在產線或首次使用時一次性寫入儲存裝置（只能寫一次），TEE 由 HUK 推導出同一把 key。
- TEE 透過 REE 的驅動送出 RPMB 請求（REE 只能轉送，無法偽造 HMAC）。
- 用途：存放 anti-rollback 計數器、安全儲存的 hash tree 根、PIN 錯誤次數。

> 若系統沒有 RPMB，也可以用 OTP 計數器或外部安全元件提供回放保護。
`);

Q('sec', 2, 3, 'Measured boot 和 remote attestation（遠端證明）是什麼？', String.raw`
= **Measured boot**：開機時每一階段在執行下一階段前，**計算其雜湊（measurement）並累積記錄**到防竄改的暫存器（例如 TPM 的 PCR：«PCR_new = H(PCR_old || measurement)»），**不會阻止開機**，只是誠實記錄。**Remote attestation**：裝置用**只在硬體中的 attestation 私鑰**對這些量測值簽章，送給遠端驗證者，證明「我正在執行的軟體是什麼」，驗證者再決定是否信任（例如發放金鑰或允許連線）。

與 secure boot 的比較：
| 項目 | Secure boot | Measured boot + attestation |
| 動作 | 驗證失敗就停止 | 記錄所有量測 |
| 決策者 | 本機 | 遠端驗證者 |
| 彈性 | 只能跑簽章過的映像 | 可跑任何映像，但會被如實回報 |

實作：
- TPM（獨立晶片或 fTPM 在 TEE 中）、**DICE（Device Identifier Composition Engine）**：每層由上一層的秘密與本層量測推導出身分金鑰，適合沒有 TPM 的小晶片。
- Arm CCA 的 Realm attestation、Intel SGX/TDX 的 quote。
`);

Q('sec', 2, 2, 'REE 的程式如何呼叫 TEE？SMC 與 OP-TEE 的運作流程？', String.raw`
= REE 的 client application 透過 **TEE Client API** → REE kernel 的 **TEE driver** → 執行 **SMC（Secure Monitor Call）指令** 進入 **EL3 的 Secure Monitor（TF-A BL31）** → monitor 保存 Non-secure context、切換到 Secure world → **TEE OS（OP-TEE，S-EL1）** 把請求分派給對應的 **Trusted Application（S-EL0）** → 結果沿原路返回。

細節：
- 參數透過**共享記憶體（Non-secure 記憶體中的 shared buffer）**傳遞，TEE 必須**檢查並複製**參數，避免 TOCTOU 與指標指向 Secure 記憶體的攻擊。
- **SMC Calling Convention（SMCCC）**：定義 function ID、暫存器使用。
- Secure 中斷：在 REE 執行時發生的 Secure 中斷（FIQ）會路由到 EL3，再交給 TEE 處理。
- **FF-A（Firmware Framework for Arm A-profile）**：較新的標準化介面，配合 S-EL2 的 SPM 管理多個 secure partition。

> 硬體工程師關心的部分：SMC 切換的開銷、Secure 與 Non-secure 中斷路由、TEE 如何直接控制 crypto engine 的 Secure context。
`);

Q('sec', 3, 3, '一個 crypto engine 要同時給 REE 和 TEE 使用，硬體要怎麼設計才安全？', String.raw`
= 核心原則：**以 NS 屬性與（或）master/domain ID 區分使用者**，**Secure 資源（金鑰、context、設定）對 Non-secure 完全不可見**，**共用的運算單元在切換使用者時清除狀態**，並且**仲裁與排程不能被 Non-secure 濫用來阻斷 Secure 服務（DoS）或觀察 Secure 運算（側通道）**。

設計細節：
1. **多 context / channel**：至少一個 Secure channel、數個 Non-secure channel；每個 channel 有獨立的設定暫存器、描述子佇列、狀態與中斷。
2. **暫存器存取控制**：依 AxPROT[1] 決定可存取的暫存器 bank；Secure-only 暫存器對 NS 存取回錯誤或讀 0。
3. **Key slot 屬性**：每個 slot 標記擁有者（Secure / Non-secure / 特定 domain）、允許的演算法與用途；NS channel 不能引用 Secure slot。
4. **DMA 屬性**：Secure channel 的 DMA 發 Secure 存取，NS channel 只能發 NS 存取（由硬體依 channel 決定，而不是讓軟體在描述子中設定）。
5. **Context switch 清除**：運算單元在兩個不同安全等級的工作之間清除內部 state 與管線。
6. **中斷**：Secure channel 的中斷設成 Secure（Group 0 / Group 1S），NS channel 的中斷是 NS。
7. **優先權與 DoS**：Secure 工作有保留的處理能力或可搶佔；NS 不能讓 engine 卡死（timeout、abort 機制）。
8. **錯誤隔離**：NS 工作的錯誤不影響 Secure 工作。
9. **側通道**：NS 使用者可以觀察完成時間或共享資源（例如 DMA 頻寬），Secure 運算要 constant-time。

> 這題非常貼近你的背景，建議準備一個自己設計過的 channel/context 架構圖來講。
`);

Q('sec', 2, 2, 'DMA 攻擊是什麼？SoC 如何防止 DMA master 存取不該存取的記憶體？', String.raw`
= DMA master（GPU、網卡、USB、PCIe 外接裝置、甚至被控制的週邊）可以**繞過 CPU 的 MMU 直接存取實體記憶體**，若沒有限制，攻擊者控制的 DMA 就能讀寫 TEE 記憶體或 kernel 記憶體（例如 Thunderbolt/PCIe DMA 攻擊）。防護：**SMMU/IOMMU 位址轉換與權限**、**master 的 NS 屬性固定**、**TZASC/記憶體防火牆**、**依 master ID 的存取控制**。

措施：
- **SMMU（Arm）/ IOMMU（x86 VT-d）**：每個 DMA master（StreamID）都有自己的頁表，只能存取 OS/TEE 允許的頁面。
- **NS 屬性**：Non-secure master 的 AxPROT[1] 由硬體綁定為 1（不能被軟體設定成 Secure）。
- **TZASC**：DDR 中的 Secure 區對 NS 存取一律拒絕。
- **MPU / 防火牆依 master ID**：例如只有 crypto engine 的 Secure channel 能存取 key buffer 區域。
- **開機早期**：SMMU 預設應「全部阻擋」，避免開機過程中 DMA 未受保護的空窗期。

> Crypto engine 本身就是 DMA master，它的 DMA 屬性設計錯誤（例如讓 NS 軟體在描述子中指定 Secure 屬性）就會變成攻擊工具（confused deputy）。
`);

Q('sec', 2, 2, 'SoC 中的 firewall / MPU 是什麼？和 TrustZone 有什麼關係？', String.raw`
= SoC firewall（或稱 bus firewall、memory/peripheral protection unit）是**放在 interconnect 中，依存取屬性（位址、讀/寫、NS、特權、master ID/domain）決定是否放行**的硬體。TrustZone 只區分 Secure / Non-secure 兩種，firewall 可以做**更細的隔離**：例如多個 VM、多個子系統（modem、DSP、安全島）、多個 Secure 分區之間互相隔離。

設計要點：
- 規則表（region base、size、權限、允許的 master ID）。
- 違規時回 bus error（SLVERR/DECERR）並記錄違規資訊、產生中斷。
- 設定暫存器只能由更高權限設定（例如 Secure 或專門的安全處理器），可 lock 直到 reset。
- 低延遲：防火牆在關鍵路徑上，查表要快（通常比較器平行比對）。

相關：
- Arm 的 TZC-400、NIC-400 中的 TrustZone 擴充；Cortex-M 的 MPC/PPC；RISC-V 的 PMP/IOPMP；各家 SoC 自有的 XPU/RDC 設計。
- Arm CCA 的 GPC（Granule Protection Check）可視為更進一步的四 world 實體位址防火牆。
`);

Q('sec', 2, 3, '什麼是 inline memory encryption？為什麼需要它？', String.raw`
= Inline memory encryption 在**記憶體控制器（或 interconnect 到 DDR 的路徑）**上**即時加解密所有寫入 DRAM 的資料**，讓 DRAM 晶片與匯流排上看到的都是密文。防禦：**冷開機攻擊（cold boot）**、**DRAM 匯流排探測（bus snooping/interposer）**、**實體讀取 DRAM 晶片**。常用 **AES-XTS**，以實體位址當 tweak。

設計重點：
- **延遲**：加解密在記憶體存取關鍵路徑上，需要低延遲管線（AES-XTS 可以先根據位址算 tweak，資料一到就 XOR）。
- **吞吐量**：必須匹配 DDR 頻寬（數十 GB/s）→ 多個平行 AES core。
- **完整性**：只加密不能防止**回放或竄改**（攻擊者可以替換密文區塊），高安全需求需要加上 **MAC + 計數器（integrity tree，例如 SGX 的 MEE）**，代價是額外的記憶體與頻寬。
- **金鑰管理**：每次開機產生新的 key（由 TRNG），存在硬體中；多金鑰（multi-key）時可以讓不同 VM / Realm 使用不同 key（Intel MKTME/TDX、AMD SEV、Arm CCA 的 MEC）。

> 近年 CXL / 機密運算（confidential computing）都要求這類記憶體加密，是加解密 IP 工程師的熱門方向。
`);

Q('sec', 2, 1, 'Secure Element、TEE、HSM、TPM 有什麼不同？', String.raw`
= **Secure Element（SE）**：獨立的防篡改安全晶片（或 SoC 內的獨立安全子系統 iSE），有自己的 CPU、記憶體與 crypto，抵抗物理攻擊，用於支付、SIM、身分證。**TEE**：在主處理器上以 TrustZone 等機制隔離出的安全環境，共享 CPU 與記憶體，**防軟體攻擊為主**，物理攻擊防護有限。**HSM**：資料中心/伺服器用的高效能金鑰管理設備（PCIe 卡或網路設備），FIPS 140-3 Level 3/4。**TPM**：TCG 標準的安全晶片（或韌體 TPM），主要用於量測開機、平台身分與金鑰保護。

| 項目 | SE | TEE | TPM | HSM |
| 隔離 | 物理獨立晶片 | 同一 CPU、硬體隔離 | 獨立晶片或韌體 | 獨立設備 |
| 物理攻擊防護 | 高（CC EAL5+） | 低~中 | 中 | 高 |
| 效能 | 低 | 高（主 CPU） | 低 | 很高 |
| 用途 | 支付、身分、金鑰 | 生物辨識、DRM、keystore | 量測開機、平台身分 | 雲端金鑰、CA |

> 現代手機常見組合：TEE（處理大部分安全功能）+ SE/StrongBox（存最重要的金鑰）。
`);

Q('sec', 1, 3, '什麼是 DICE？它如何建立裝置身分？', String.raw`
= **DICE（Device Identifier Composition Engine，TCG 標準）**是給**資源有限、沒有 TPM 的裝置**建立硬體信任根與身分的方法。開機時由硬體使用**唯一裝置秘密（UDS，只在開機最早期可讀）**與**第一層韌體的量測值**計算出 **CDI（Compound Device Identifier）**：«CDI = KDF(UDS, H(Layer0))»，然後**鎖住 UDS 不再可讀**。每一層再依序推導下一層的 CDI 與身分金鑰。

特性：
- **韌體一改變，CDI 就改變**：由 CDI 推導的金鑰與身分自動改變，舊的身分憑證失效 → 被竄改的韌體無法冒用原來的身分。
- 每一層只能拿到自己的 CDI，看不到上一層的秘密。
- 可以為每一層產生非對稱金鑰對與憑證，形成憑證鏈，用於遠端證明。

硬體需求：
- 極小：一個 UDS 儲存（OTP/PUF）、一個 hash/KDF 引擎、一個「開機後鎖定 UDS 的 latch」。
- 應用：Caliptra（資料中心 RoT）、Microsoft Azure Sphere、Open Profile for DICE（Android）。
`);

Q('sec', 2, 2, '韌體更新（firmware update / OTA）要考慮哪些安全問題？', String.raw`
= 要確保：**更新映像的真實性（簽章驗證）**、**防降版（anti-rollback）**、**機密性（必要時加密映像）**、**更新過程中斷不會變磚（A/B slot 或 recovery）**、**驗證與安裝之間不被替換（TOCTOU）**、**更新權限控制（誰可以觸發更新）**。

流程範例（A/B）：
1. 下載新映像到非使用中的 slot B。
2. 驗證簽章與版本（≥ 最小版本）。
3. 標記 slot B 為下次開機，設定試用旗標。
4. 從 B 開機，secure boot 再驗證一次。
5. 開機成功並自我檢查通過 → 標記 B 為正式，提升 anti-rollback counter。
6. 失敗 → 自動退回 A。

硬體相關：
- Secure boot 的驗證邏輯與 ROTPK（可能需要支援多把公鑰與撤銷：key revocation fuse）。
- 加密映像需要裝置金鑰（或群組金鑰）在 key ladder 中解密。
- Anti-rollback 計數器（OTP/RPMB）。
`);

Q('sec', 2, 2, '設計安全 IP 前，如何做威脅建模（threat modeling）？', String.raw`
= 威脅建模步驟：**界定資產（要保護什麼：金鑰、明文、韌體、使用權）**→ **界定攻擊者能力與攻擊面（軟體、debug、物理、供應鏈）**→ **列舉威脅（例如用 STRIDE）**→ **評估風險（可能性 × 影響）**→ **制定對策與安全需求**→ **驗證與殘餘風險接受**。

STRIDE 例子（套用在 crypto engine）：
| 威脅 | 例子 | 對策 |
| Spoofing | NS 軟體冒充 Secure 使用者 | 硬體依 AxPROT 判斷，不信任軟體欄位 |
| Tampering | 竄改描述子或 key slot 屬性 | 屬性 Secure-only、lock |
| Repudiation | 無法追蹤誰用了 key | 使用紀錄、錯誤 log |
| Information disclosure | 讀出 key、側通道 | 不可讀回、masking、清除 |
| Denial of service | NS 佔滿 engine | 仲裁保留、timeout |
| Elevation of privilege | 透過 DMA 存取 Secure 記憶體 | DMA 屬性綁定 channel |

> 面試時用一個具體 IP 跑一遍這個流程，展現「安全需求來自威脅模型，不是想到什麼做什麼」。
`);

Q('sec', 2, 2, 'Zeroization（金鑰清除）要怎麼設計？', String.raw`
= Zeroization 是在**特定事件時把所有敏感資料（金鑰、中間值、明文）確實清除**：事件包括**操作完成、錯誤或故障偵測、tamper 警報、debug/scan 模式啟動、lifecycle 轉換、軟體命令、低功耗關電前**。設計要點：**涵蓋所有存放位置**、**清除要能被確認（readback 或狀態旗標）**、**清除本身不能被中斷或繞過**、**時間要可預測**。

位置清單（容易遺漏）：
- Key slot、回合金鑰暫存器、AES state、GHASH 的 H 與累積值、SHA 中間狀態、PKA 的大數 SRAM、DMA buffer、輸入輸出 FIFO、TRNG/DRBG 狀態、管線暫存器。

實作：
- FF 可一拍清除（同步 clear）；SRAM 需要逐 word 寫 0（多拍）或用支援快速清除的 macro。
- 清除完成前 engine 狀態為 busy，不接受新命令。
- 為對抗故障注入，清除後可驗證（讀回比對）或寫入隨機值再寫 0。
- **關電清除**：電源意外中斷時資料可能殘留在 SRAM，若有 tamper 需求要確保在斷電前完成（例如備用電容）。

> FIPS 140-3 對 SSP（敏感安全參數）的 zeroization 有明確要求，是認證的重點檢查項目。
`);

Q('sec', 2, 3, 'Secure boot 會遭遇哪些故障注入攻擊？BootROM 和硬體怎麼防護？', String.raw`
= 攻擊者會在**簽章驗證比對、hash 比對、分支判斷（if verify_ok）**、**讀取 OTP 設定（secure boot enable、lifecycle）**、**拷貝映像的長度檢查**等時間點注入 glitch，讓檢查被跳過或讀到錯誤值，進而執行未簽章的程式碼。實例：多款 MCU 與手機 SoC 曾被電壓 glitch 繞過 secure boot。

軟體（BootROM）對策：
- 關鍵判斷**重複多次**、驗證結果用**多 bit 魔術值**而不是 0/1、**反向檢查**（成功與失敗路徑都檢查）。
- **隨機延遲**讓攻擊者難以抓時間點。
- **控制流程完整性**檢查（例如累加步驟計數器，最後確認每一步都走過）。
- 預設失敗（fail-secure）：任何異常都進入錯誤處理。

硬體對策：
- OTP 讀取有**冗餘與 ECC**，安全旗標用多 bit 編碼且「燒成 1 = 更安全」。
- **Glitch 感測器**與時脈監測器在 BootROM 執行期間啟用。
- **硬體化的驗證**：例如由硬體狀態機完成 hash 比對並直接控制 CPU 是否能解除 reset 或跳轉。
- **Lockstep CPU**（雙核比對）執行 BootROM。
`);

Q('sec', 1, 2, 'PSA Certified 和 SESIP 是什麼？', String.raw`
= **PSA Certified**（Arm 與多家實驗室推動）是 **IoT 裝置與晶片的安全認證框架**，基於 **PSA 安全模型（10 個安全目標）**：Level 1（問卷 + 實驗室審查）、Level 2（實驗室對軟體攻擊的滲透測試，聚焦 PSA-RoT）、Level 3（加入物理攻擊與側通道評估）。另有 **PSA Certified Crypto API / Functional API** 認證。**SESIP（Security Evaluation Standard for IoT Platforms，GlobalPlatform）**是一套可重用的評估方法，定義安全功能需求並對應到 CC 的保證等級，PSA Certified 也採用 SESIP 作為評估方法之一。

和晶片設計的關係：
- PSA-RoT 需要：secure boot、隔離（TrustZone-M/A）、安全儲存、attestation、crypto 服務、安全更新、lifecycle。
- 硬體上要提供 HUK、TRNG、crypto 加速、OTP、debug 保護等基礎能力。
- TF-M（Trusted Firmware-M）是 Cortex-M 的參考實作。
`);

Q('sec', 1, 2, '晶片的金鑰在產線上怎麼注入（key provisioning）？要注意什麼？', String.raw`
= 方式：**晶片內產生（on-chip generation）**：用 TRNG 在晶片內產生私鑰或 HUK，只輸出公鑰給產線簽發憑證（私鑰永不離開晶片）；**外部注入**：產線 HSM 產生金鑰，透過**加密通道（用晶片的傳輸金鑰包裝）**寫入 OTP；**PUF 註冊（enrollment）**：產生 helper data。注意：**產線不可信假設**、**注入通道加密與認證**、**注入後鎖定**、**記錄與稽核**。

要點：
- 最佳實務是**私鑰在晶片內產生**，產線只處理公鑰與憑證，即使產線被入侵也不會洩漏私鑰。
- 外部注入時，以晶片內的 transport key（例如由晶片唯一的公鑰加密）保護，防止測試機台上看到明文。
- 注入完成後燒錄 lock fuse，並推進 lifecycle。
- OTP 燒錄要驗證（讀回比對 ECC）。
- 測試模式（ATE）的 scan、BIST 不能存取已注入的金鑰。

> 這題顯示你理解「安全不只在晶片設計，也在供應鏈」。
`);

Q('sec', 2, 2, '安全 IP 的暫存器設計有哪些原則？', String.raw`
= 原則：**最小權限（Secure-only、特權-only 分級）**、**敏感值不可讀回（write-only key 暫存器）**、**關鍵設定可鎖定（lock bit，鎖定後直到 reset 才能改）**、**sticky 錯誤旗標（只能由更高權限或 reset 清除）**、**非法設定組合要拒絕**、**命令與設定分離（在 busy 時拒絕修改設定）**、**錯誤回應策略一致**。

細節：
1. **Lock bit**：例如防火牆規則、key slot 屬性、debug 設定，設定完後寫 lock=1，之後任何寫入無效（且 lock 自己也不能清除）。
2. **Write-only / write-once**：key 寫入暫存器讀回 0；某些設定只允許寫一次。
3. **Busy 保護**：engine 運算中修改 key 或模式會造成混合結果 → busy 時寫入被忽略並記錄錯誤。
4. **Shadow register + 雙寫確認**：關鍵設定需要寫兩次相反值（例如寫 X 再寫 ~X）才生效，抵抗意外寫入與故障。
5. **錯誤與警報暫存器 sticky**：避免攻擊者清除證據後重試。
6. **不要用暫存器值控制安全屬性**的時候允許 NS 軟體修改（例如 DMA 的 Secure 屬性）。

> OpenTitan 的 register tool 支援 REGWEN（register write enable）、shadow register 等安全機制，可以當例子。
`);

// ---------------- Arm CPU Security ----------------
Q('arm', 3, 1, 'Armv8-A 的 Exception Level（EL0～EL3）和 Security state 是什麼？', String.raw`
= Armv8-A 有四個特權等級：**EL0（應用程式）**、**EL1（OS kernel）**、**EL2（Hypervisor）**、**EL3（Secure Monitor，最高權限）**。另外有兩個 **Security state：Secure 與 Non-secure**（Armv9 RME 再加入 Realm 與 Root）。組合起來：Non-secure 有 NS-EL0/1/2；Secure 有 S-EL0（Trusted App）、S-EL1（TEE OS）、S-EL2（Secure Partition Manager，Armv8.4 起）；EL3 永遠屬於 Secure（RME 中屬 Root）。

重點：
- 例外（exception）只能讓 EL 往上或不變，**ERET 才能往下**。
- **EL3 負責切換 Secure / Non-secure**（SCR_EL3.NS bit），透過 **SMC** 進入。
- 每個 EL 有自己的系統暫存器（例如 SCTLR_EL1、TTBR0_EL1、VBAR_EL3）。
- 記憶體存取的 NS 屬性由目前 Security state 和頁表的 NS bit 決定，送到 bus 變成 AxPROT[1]。

| 等級 | Non-secure | Secure |
| EL0 | Apps | Trusted Apps |
| EL1 | Linux/Android kernel | TEE OS（OP-TEE） |
| EL2 | Hypervisor（KVM） | SPM（Hafnium，可選） |
| EL3 | — | Secure Monitor（TF-A BL31） |
`);

Q('arm', 3, 2, 'TrustZone-A 中，Normal world 和 Secure world 是怎麼切換的？', String.raw`
= 切換一定經過 **EL3 的 Secure Monitor**：Normal world 執行 **SMC 指令**（或發生路由到 EL3 的中斷/例外）→ CPU 進入 EL3 → monitor **保存目前 world 的暫存器 context**、**修改 SCR_EL3.NS**、**恢復另一個 world 的 context** → **ERET** 進入目標 world 的 EL1/EL2。

細節：
- **SCR_EL3.NS**：0 = Secure、1 = Non-secure，決定 EL3 以下的 security state。
- **context 保存**：一般暫存器、系統暫存器（每個 world 各自一套 EL1 系統暫存器，monitor 需要 save/restore），NEON/FP 暫存器（可延遲保存）。
- **SCR_EL3 其他控制**：IRQ/FIQ/EA 是否路由到 EL3、是否允許 SMC、是否允許 Non-secure 執行 HVC 等。
- **cache 與 TLB**：entry 帶有 NS tag，切換 world 不需要 flush（硬體保證 Non-secure 存取不會命中 Secure 的 cache line 資料）。

效能考量：
- world 切換開銷約數百到數千 cycle，TEE 呼叫不宜過於頻繁；crypto 操作若需要大量 world 切換，通常改為批次處理或讓 TEE 直接控制硬體 engine。
`);

Q('arm', 3, 2, 'Trusted Firmware-A（TF-A）的開機階段 BL1、BL2、BL31、BL32、BL33 各是什麼？', String.raw`
= TF-A 是 Arm A-profile 的參考 secure firmware。開機階段：**BL1**（AP Trusted ROM，通常在 BootROM，EL3）→ **BL2**（Trusted Boot Firmware，載入並驗證後續映像）→ **BL31**（EL3 Runtime Firmware，常駐的 Secure Monitor）→ **BL32**（Secure-EL1 Payload，例如 OP-TEE）→ **BL33**（Non-trusted firmware，例如 U-Boot 或 UEFI，再載入 Linux）。

各階段職責：
| 階段 | 位置/EL | 功能 |
| BL1 | ROM，EL3 | 最早的初始化，驗證並載入 BL2（信任根） |
| BL2 | Trusted SRAM，S-EL1 或 EL3 | 初始化 DDR 等平台、驗證並載入 BL31/BL32/BL33 |
| BL31 | EL3 常駐 | SMC 處理、world 切換、PSCI（電源管理）、中斷路由 |
| BL32 | S-EL1 | TEE OS |
| BL33 | NS-EL2/EL1 | 一般 bootloader，載入 kernel |

信任鏈：
- **Trusted Board Boot（TBB）**：用 X.509 憑證鏈（含 ROTPK、各映像 hash）驗證每個映像；anti-rollback 用 NV counter。
- 有些平台用 SoC 自己的 BootROM 取代 BL1。

> 硬體工程師的接觸點：BL1/BootROM 用到的 crypto engine、OTP、安全 SRAM；BL31 的 PSCI 與電源控制器、GIC 設定。
`);

Q('arm', 2, 2, 'TrustZone for Armv8-M（Cortex-M）和 TrustZone-A 有什麼不同？', String.raw`
= **TrustZone-M 沒有 Secure Monitor 模式**，Secure/Non-secure 的切換由**硬體在函式呼叫邊界自動完成**，延遲低，適合即時控制。安全屬性由**記憶體位址**決定：**SAU（Security Attribution Unit）+ IDAU（Implementation Defined Attribution Unit）**把位址空間劃分為 **Secure、Non-secure、Non-secure Callable（NSC）**。

關鍵機制：
- **NSC 區域**：Non-secure 程式只能跳到 NSC 區中的 **SG（Secure Gateway）指令**進入 Secure，這是唯一合法入口（避免跳到 Secure 函式中間）。
- **BXNS / BLXNS**：Secure 程式呼叫或返回 Non-secure 時使用，硬體自動清理狀態。
- **Banked 暫存器**：Secure 與 Non-secure 各有一套 stack pointer（MSP_S/PSP_S、MSP_NS/PSP_NS）、MPU、SysTick、VTOR 等。
- **中斷**：每個中斷可設定為 Secure 或 Non-secure（NVIC ITNS），進入 Non-secure 中斷時硬體會**自動保存並清除 Secure 暫存器**避免洩漏。

| 項目 | TrustZone-A | TrustZone-M |
| 切換方式 | SMC → EL3 monitor（軟體） | 函式呼叫經 SG（硬體） |
| 延遲 | 較大 | 很小（數個 cycle） |
| 屬性來源 | CPU security state | 位址（SAU/IDAU） |
| 系統元件 | TZASC、TZPC | MPC、PPC（AHB5 HNONSEC） |
`);

Q('arm', 2, 3, 'GIC 中的中斷分組（Group 0、Secure Group 1、Non-secure Group 1）是什麼？', String.raw`
= GICv3/v4 把中斷分三組：**Group 0**（最高安全，通常給 EL3 的 firmware，以 FIQ 送出）、**Secure Group 1**（給 Secure EL1/EL2 的 TEE OS）、**Non-secure Group 1**（給 Normal world 的 OS / hypervisor）。結合 CPU 目前的 Security state 與 EL，GIC 會把中斷以 **IRQ 或 FIQ** 送到 CPU，再由 **SCR_EL3** 的路由設定決定是否先進 EL3。

路由原則（典型 TF-A 設定）：
- 執行 Non-secure 時，Secure 中斷以 FIQ 送出 → 路由到 EL3 → monitor 切到 Secure world 處理。
- 執行 Secure 時，Non-secure 中斷以 FIQ/IRQ 送出 → 可能先讓 TEE 結束目前工作再切回 Normal world。
- **Non-secure 軟體不能修改 Secure 中斷的設定**（GIC 暫存器有 Secure/Non-secure 存取控制，GICD_CTLR.DS=0 時啟用兩種安全狀態）。

和 IP 設計的關係：
- crypto engine 的 Secure channel 中斷應設為 Secure Group 1（或 Group 0），NS channel 設為 NS Group 1。
- **GICD_CTLR.DS（Disable Security）** 必須保持 0，否則失去安全中斷的隔離。
`);

Q('arm', 2, 2, 'SMMU 是什麼？它和 CPU 的 MMU 有什麼關係？', String.raw`
= **SMMU（System MMU，Arm 的 IOMMU）**為**非 CPU 的 bus master（DMA、GPU、加速器、PCIe 裝置）**提供**位址轉換與存取權限檢查**，和 CPU MMU 使用**相同格式的頁表**，因此 OS/hypervisor 可以讓裝置使用虛擬位址、並把裝置限制在指定的記憶體範圍內。每個 master 以 **StreamID** 識別（PCIe 還有 SubstreamID/PASID 對應 process）。

功能：
- **Stage 1 轉換**（VA → IPA，給 OS）與 **Stage 2 轉換**（IPA → PA，給 hypervisor）。
- **安全**：Secure 與 Non-secure 的 stream 分開設定；Non-secure master 不能產生 Secure 存取；DMA 被限制在允許的頁面（防 DMA 攻擊）。
- **虛擬化**：裝置直通（pass-through）給 VM 時，SMMU 確保它只能存取該 VM 的記憶體。
- **錯誤**：轉換失敗產生 fault event，給軟體處理（例如 PCIe ATS/PRI 的 page fault）。

設計考量：
- TLB 命中率與 page table walk 延遲影響 DMA 效能（加速器要有足夠的 outstanding 以隱藏 walk 延遲）。
- 開機時 SMMU 預設要 abort 所有未設定的 stream（避免開機空窗期的 DMA 攻擊）。
`);

Q('arm', 2, 3, 'Armv8 頁表中的 NS bit 和 Stage-2 轉換在安全上扮演什麼角色？', String.raw`
= **頁表描述子中的 NS bit**：在 **Secure world 的頁表**中，可以把某些頁標記為 NS=1，讓 Secure 軟體存取 Non-secure 記憶體（例如共享 buffer）；Non-secure world 的頁表中 NS bit 被忽略（永遠是 Non-secure 存取）。**Stage-2 轉換（EL2 控制）**讓 hypervisor 對每個 VM 的「實體位址（IPA）」再做一次轉換與權限控制，**VM 的 kernel 即使被攻破也無法存取其他 VM 或 hypervisor 的記憶體**。

細節：
- 最終送到 bus 的 NS 屬性 = 目前 security state 與頁表 NS bit 的組合（Secure state 時才看頁表 NS）。
- Secure world 存取 NS 記憶體時，cache line 也以 NS tag 存放，與 Secure line 分開。
- Stage 2 權限（S2AP）、memory type 可以覆蓋 stage 1 設定（例如強制裝置記憶體不可快取）。
- **pKVM（Android protected KVM）**利用 stage-2 讓 hypervisor 保護 VM（甚至對 host kernel 隱藏 VM 記憶體）。
- Armv8.4 的 **Secure EL2** 讓 Secure world 也能用 stage-2 隔離多個 secure partition。
`);

Q('arm', 3, 2, 'Pointer Authentication（PAC）是什麼？如何防禦攻擊？', String.raw`
= PAC（Armv8.3-A）在指標**未使用的高位元**中加入**密碼學簽章（PAC）**，簽章由**指標值 + context（通常是 SP）+ CPU 中的秘密金鑰**計算（演算法實作定義，常見 QARMA）。使用指標前先**驗證 PAC**，若被竄改則驗證失敗（變成無效位址，或 FEAT_FPAC 下直接產生例外）。主要防禦 **ROP（Return-Oriented Programming）** 與函式指標/資料指標竄改。

用法：
- 函式開頭 «PACIASP»（用 APIAKey、以 SP 為 context 簽 LR），結尾 «AUTIASP» 驗證 LR 再 «RET»（或合併的 «RETAA»）。
- 五把金鑰：APIAKey、APIBKey（指令指標）、APDAKey、APDBKey（資料指標）、APGAKey（通用 MAC），存在 EL1 以上可存取的系統暫存器，EL0 無法讀取。
- 編譯器選項：«-mbranch-protection=pac-ret»。

限制：
- PAC 位元數有限（依 VA 大小約 3~31 bit，常見 7~16 bit），可能被暴力猜測（例如利用推測執行的 **PACMAN** 攻擊在不觸發崩潰的情況下猜 PAC）。
- 若攻擊者能取得「簽章 oracle」（讓程式替他簽任意指標）也能繞過。

> 硬體實作：PAC 計算要低延遲（在函式呼叫路徑上），QARMA 等輕量 tweakable block cipher 就是為此設計。
`);

Q('arm', 2, 2, 'BTI（Branch Target Identification）是什麼？', String.raw`
= BTI（Armv8.5-A）防禦 **JOP（Jump-Oriented Programming）**：在被標記為 **guarded page（頁表 GP bit）** 的程式碼中，**間接分支（BR/BLR）只能跳到 BTI 指令（landing pad）**，跳到其他指令會產生 Branch Target Exception。編譯器在每個可能被間接呼叫的函式開頭插入 «BTI c»（給 BLR）或 «BTI j»（給 BR）等。

運作：
- CPU 在執行間接分支時設定 PSTATE.BTYPE，目標指令若不是相容的 BTI 就觸發例外。
- 與 PAC 互補：PAC 保護返回位址（ROP），BTI 限制間接跳躍的目標（JOP）。
- «PACIASP» 本身也被當作合法的 landing pad，所以啟用 PAC 的函式開頭不用再加 BTI。

> 編譯器選項：«-mbranch-protection=standard»（同時啟用 PAC-ret 與 BTI）。
`);

Q('arm', 2, 2, 'MTE（Memory Tagging Extension）是什麼？它能防什麼？', String.raw`
= MTE（Armv8.5-A）為**每 16 bytes 記憶體（granule）**加上 **4-bit 的 allocation tag**，同時在**指標的高位元（bit 59:56）**放 **logical tag**。每次 load/store 時硬體比對兩者，**不一致就回報錯誤**。可以偵測 **buffer overflow、use-after-free** 等記憶體安全漏洞（這類漏洞約佔重大安全漏洞的七成）。

運作：
- malloc 配置記憶體時隨機選一個 tag，同時設定記憶體的 tag 和回傳指標的 tag；free 時把記憶體 tag 改掉 → 舊指標再用就不一致。
- 溢位到相鄰 buffer：相鄰配置使用不同 tag → 偵測到。

模式：
- **同步（sync）**：錯誤時精確觸發例外，方便除錯，效能較差。
- **非同步（async）**：錯誤記錄在暫存器，之後才報告，效能好。
- **非對稱（asymmetric，Armv8.7）**：讀同步、寫非同步。

硬體成本：
- tag 儲存：記憶體的 1/32（4 bit / 16 byte），需要記憶體控制器與 cache 支援 tag 儲存與傳遞（AXI5/CHI 的 tag 訊號）。
- 4-bit tag 只有 16 種值，是**機率性**偵測（約 15/16）。

> Google Pixel 8 起在 Android 中提供 MTE 選項，可以舉例。
`);

Q('arm', 2, 3, 'Arm CCA（Confidential Compute Architecture）和 RME 是什麼？', String.raw`
= **Arm CCA**（Armv9-A）讓應用程式/VM 在 **Realm** 中執行，**連 hypervisor 和 Normal world OS 都無法存取 Realm 的記憶體與暫存器**，實現機密運算。硬體基礎是 **RME（Realm Management Extension）**：把系統擴充成**四個 world：Non-secure、Secure、Realm、Root**，並用 **GPT（Granule Protection Table）** 對每個實體記憶體 granule（例如 4KB）指定所屬的 world，由 **GPC（Granule Protection Check）** 在 CPU 與 SMMU 的存取路徑上強制檢查。

元件：
- **Root world（EL3）**：Monitor，管理 GPT。
- **RMM（Realm Management Monitor，R-EL2）**：管理 Realm 的頁表與 context，提供 RMI 介面給 Normal world hypervisor、RSI 給 Realm。
- **Normal world hypervisor**：仍然負責排程與資源配置，但**不能讀寫 Realm 記憶體**（存取時 GPC fault）。
- **Attestation**：Realm 可以取得包含平台與 Realm 量測的證明報告。
- **記憶體加密**：搭配 MEC（Memory Encryption Contexts）或 inline encryption 防實體攻擊。

和 TrustZone 的差別：
- TrustZone 的 Secure world 是給**晶片廠/OEM 的可信軟體**；Realm 是給**任何使用者的工作負載**動態建立，不需要信任雲端供應商的 hypervisor。
- 類似技術：Intel TDX、AMD SEV-SNP。
`);

Q('arm', 3, 2, '請說明 Spectre 和 Meltdown 的原理。', String.raw`
= 兩者都利用**推測執行（speculative execution）**：CPU 在確定之前先執行指令，錯了再回滾**架構狀態**，但**微架構狀態（cache）沒有回滾**，攻擊者再用 **cache timing（Flush+Reload）**把推測期間存取的秘密讀出來。**Spectre** 誘導**受害者程式自己**在推測中存取秘密（例如**分支預測錯誤繞過邊界檢查 v1**、**污染間接分支預測 v2**）。**Meltdown** 是**權限檢查延遲**：推測執行中讀取 kernel 記憶體的值已經被送到後續指令使用，之後才因權限錯誤回滾。

Spectre v1（bounds check bypass）：
- «if (x < len) { y = array2[array1[x] * 4096]; }»
- 先訓練分支預測器為 taken，再給超出範圍的 x → 推測讀取 array1[x]（秘密），並以它為索引存取 array2 → 秘密留在 cache 的哪一行上。

Meltdown（v3）：
- 使用者程式直接讀 kernel 位址，例外發生前推測執行已經用該值存取了 probe array。
- 影響部分 Arm 核心（例如 Cortex-A75）與多數當時的 Intel CPU；對策 KPTI（kernel page table isolation）。

> 其他變種：Spectre v4（Speculative Store Bypass）、Foreshadow/L1TF（影響 SGX）、BHB（Branch History Injection）等。
`);

Q('arm', 1, 3, 'Arm 在硬體與指令層面有哪些 Spectre 緩解措施？', String.raw`
= 主要措施：**CSDB / SB 等推測屏障指令**、**FEAT_CSV2（分支預測器以 context 隔離，防止跨 context 訓練）**、**FEAT_CSV3（防 Meltdown 類資料推測洩漏）**、**FEAT_SSBS（控制 Speculative Store Bypass，v4）**、**BHB 清除（CLRBHB 指令／軟體序列）**，以及軟體層面的 **KPTI、retpoline 類技巧（Arm 上較少用）、陣列索引遮罩**。

細節：
- **CSDB（Consumption of Speculative Data Barrier）**：搭配條件選擇指令讓推測期間不使用預測的值（Linux 的 array_index_nospec）。
- **SB（Speculation Barrier，Armv8.5）**：阻止後續指令在之前的指令完成前被推測執行。
- **CSV2**：分支預測不會被其他 context（不同 ASID/VMID/EL/security state）訓練影響。
- **CSV3**：不會推測性地把權限不足的資料轉送給後續指令。
- **DIT（Data Independent Timing，Armv8.4）**：設定後，特定指令的執行時間不依賴資料值，對 constant-time 密碼程式很重要。

> 加解密相關：TEE 中的 crypto 程式除了 constant-time，也要考慮 Spectre（例如 Normal world 能否透過共享預測器影響 Secure world 的推測執行）。
`);

Q('arm', 2, 2, 'Cache 側通道攻擊（Flush+Reload、Prime+Probe）對 TEE 有什麼威脅？', String.raw`
= Normal world 雖然不能讀取 Secure 記憶體，但 **cache 是共享資源**，Secure world 的存取會改變 cache 狀態。**Prime+Probe**：攻擊者先填滿某些 cache set，讓受害者（TEE 中的 AES T-table 實作）執行，再量測自己的資料是否被逐出，推出受害者存取了哪些 set，進而推出 key。**Flush+Reload** 需要共享記憶體（例如共享函式庫），在 TrustZone 間較少見，但同一 world 內常見。研究已證實可以從 Normal world 攻擊 TrustZone 中的密碼實作（例如 TruSpy、ARMageddon 的變體）。

對策：
- **使用硬體 crypto engine 或 Armv8 crypto extension 指令**（AES/SHA 指令不需要查表）。
- 軟體實作必須 constant-time 且**不使用秘密相依的記憶體存取**（避免 T-table）。
- cache 分割（way partitioning、page coloring）、world 切換時清除特定 cache（成本高）。
- 降低攻擊者計時能力（限制 Normal world 存取高解析度計時器，效果有限）。

> 這也是「為什麼 TEE 裡的 crypto 要交給硬體 IP」的有力論點。
`);

Q('arm', 2, 2, 'PAN、PXN、UXN、WXN 這些記憶體保護功能是什麼？', String.raw`
= 它們是防止**特權程式誤用使用者記憶體**或**執行不該執行的記憶體**的硬體保護：**PXN（Privileged eXecute Never）**：特權等級不能執行該頁（防止 kernel 跳到使用者空間的程式碼，即 ret2usr）。**UXN**：EL0 不能執行該頁。**WXN（Write implies eXecute Never）**：可寫的頁自動不可執行（W^X）。**PAN（Privileged Access Never，Armv8.1）**：kernel **不能直接存取（讀寫）使用者空間的記憶體**，必須用特定指令（LDTR/STTR）或暫時關閉 PAN。

用途對應：
| 功能 | 防禦 |
| PXN | kernel 執行使用者提供的 shellcode |
| UXN | 使用者程式執行資料區 |
| WXN | 寫入後執行（code injection） |
| PAN | kernel 被誘導解參考使用者空間指標（類似 x86 SMAP） |

> 這些都是 MMU 頁表屬性或 PSTATE/SCTLR 的位元，搭配 PAC、BTI、MTE 形成 Arm 的多層防禦。
`);

Q('arm', 2, 2, 'Arm 的 debug 授權訊號（DBGEN、NIDEN、SPIDEN、SPNIDEN）是什麼？', String.raw`
= 這些是 SoC 提供給 CPU/CoreSight 的**debug 授權輸入**：**DBGEN**（Non-secure invasive debug 允許，例如中斷 CPU、單步）、**NIDEN**（Non-secure non-invasive debug，例如 trace、performance monitor）、**SPIDEN**（Secure invasive debug）、**SPNIDEN**（Secure non-invasive debug）。SoC 應依 **lifecycle 與 debug 認證結果**驅動這些訊號，例如量產後只在認證通過時開 DBGEN，SPIDEN 幾乎永遠關閉。

設計要點：
- 訊號由安全控制邏輯（OTP + authenticated debug 模組）產生，**不能讓 Non-secure 軟體控制**。
- 打開 Secure debug 時，應同時讓金鑰不可用（例如切換到 debug key 或清除 key slot）。
- trace（ETM/ETE）也會洩漏 Secure 執行流程與資料，由 SPNIDEN 控制。
- Armv9 / RME 增加了 Realm 與 Root 的 debug 控制（RLPIDEN 等），授權模型更細。

> 經典錯誤：SoC 把 SPIDEN 綁成 1 方便開發，量產忘記改 → Secure world 可被 JTAG 任意讀取。
`);

Q('arm', 1, 3, 'Secure EL2（S-EL2）和 Secure Partition Manager（SPM）是什麼？', String.raw`
= **S-EL2**（Armv8.4-A）讓 **Secure world 也有 hypervisor 等級**，可以用 **stage-2 轉換隔離多個 secure partition**（例如 TEE OS、DRM 服務、安全儲存服務各自獨立），避免單一 TEE OS 被攻破就影響所有安全服務。**SPM（Secure Partition Manager）**在 S-EL2 執行（參考實作 **Hafnium**），依 **FF-A（Firmware Framework for Arm A-profile）** 標準管理 partition 的記憶體、訊息傳遞與排程。

好處：
- **最小權限**：第三方 TA/服務不再和 TEE OS 共享同一個特權空間。
- **多 TEE**：不同廠商的安全服務（晶片廠、OEM、DRM 供應商）可以互不信任地共存。
- **標準化介面**：FF-A 讓 Normal world 與 secure partition 的通訊不依賴特定 TEE 實作。

> 與 Normal world 的 pKVM、Realm 的 RMM 一起，構成 Arm「以虛擬化做隔離」的趨勢。
`);

Q('arm', 1, 2, 'Cortex-M（Armv8-M）有哪些安全相關功能？', String.raw`
= 主要：**TrustZone-M（SAU/IDAU、NSC + SG）**、**MPU（Secure 與 Non-secure 各一套）**、**特權/非特權模式**、**Stack limit 暫存器（MSPLIM/PSPLIM，偵測 stack overflow）**、**例外處理時自動清除 Secure 暫存器**、**Armv8.1-M 的 PACBTI（Pointer Authentication 與 Branch Target Identification for M-profile）**、以及搭配系統的 **MPC/PPC**、**TRNG/crypto 加速器**、**secure debug**。

重點：
- Cortex-M23/M33/M35P/M55/M85 支援 TrustZone-M；**M35P** 另外強化物理攻擊防護（抗側通道與故障注入）。
- **TF-M（Trusted Firmware-M）**是參考實作，提供 PSA 安全服務（crypto、storage、attestation）。
- Secure 的 exception 進入 Non-secure handler 前，硬體會把 Secure callee-saved 暫存器存到 Secure stack 並清零，防止資料洩漏。
- Stack sealing（在 Secure stack 頂端放特殊值）防止偽造的 exception return 攻擊。
`);

Q('arm', 2, 2, 'Armv8 Crypto Extension（AES/SHA 指令）和獨立的 crypto engine 有什麼差別？各適合什麼場景？', String.raw`
= **Crypto Extension** 是 CPU 的 **NEON/SIMD 指令**（AESE/AESD/AESMC/AESIMC、SHA1/SHA256/SHA512/SHA3/SM3/SM4 指令、PMULL 給 GHASH），由 CPU 執行，**延遲低、沒有驅動與 DMA 開銷，適合小封包與一般用途（TLS、檔案系統）**，但**金鑰在 CPU 暫存器與記憶體中**，安全性依賴軟體。**獨立 crypto engine** 由硬體 DMA 處理資料，**卸載 CPU、適合大量資料與線速**，並能**提供硬體金鑰保護（key slot、key ladder、不可讀出的金鑰）**與**側通道防護**。

比較：
| 項目 | CPU crypto 指令 | 獨立 crypto engine |
| 小封包延遲 | 很低 | 有設定與中斷開銷 |
| 大量資料 | 佔用 CPU | 卸載 CPU、可線速 |
| 金鑰保護 | 金鑰在記憶體/暫存器 | 硬體 key slot，軟體看不到 |
| 側通道防護 | constant-time，但無 masking | 可做 masking/hiding |
| 認證需求（FIPS L3、CC） | 不易 | 容易 |

結論：
- 一般加解密給 CPU 指令；**需要保護金鑰（硬體綁定金鑰、DRM、key ladder）或大量線速**時用 engine。
- 很多 SoC 兩者都有：Linux kernel 依情況選擇 driver。
`);

Q('arm', 2, 1, 'Armv9 帶來了哪些主要的安全功能？', String.raw`
= Armv9-A 的安全重點：**Realm Management Extension（RME）/ Arm CCA**（機密運算）、**MTE 成為主流配置**（記憶體安全）、**PAC 與 BTI 成為基線**（控制流程完整性）、以及持續強化的 **Spectre 類防護**。此外 Armv9 也包含 **SVE2** 與 **TME（交易記憶體）**等非安全功能。

整理：
| 功能 | 源自 | 目的 |
| PAC | Armv8.3 | 防 ROP，保護指標 |
| BTI | Armv8.5 | 防 JOP |
| MTE | Armv8.5 | 偵測記憶體安全錯誤 |
| S-EL2 | Armv8.4 | Secure world 虛擬化 |
| RME / CCA | Armv9.2 | 機密運算、四個 world |
| FEAT_FPAC | Armv8.3 擴充 | PAC 驗證失敗立即例外 |
| DIT | Armv8.4 | 資料無關的執行時間 |

> 面試時用一句話串起來：「Arm 的方向是從『隔離（TrustZone）』走向『記憶體安全（MTE）+ 控制流程完整性（PAC/BTI）+ 機密運算（CCA）』的多層防禦。」
`);

Q('arm', 2, 2, '有哪些著名的 TrustZone / TEE 攻擊案例？從中學到什麼設計教訓？', String.raw`
= 代表案例：**CLKSCREW（2017）**：Normal world 軟體透過 DVFS 驅動讓 CPU 超頻/降壓，在 TrustZone 執行 RSA 驗證時注入故障，繞過 TEE 載入簽章檢查並取出 AES key。**TEE OS / TA 軟體漏洞**：例如 Qualcomm QSEE、Huawei TEE、Samsung TEEGRIS 中的 TA 漏洞，讓攻擊者在 Secure world 執行程式碼。**Cache 側通道**從 Normal world 攻擊 TEE 中的 AES/ECDSA（TruSpy 等）。**Rowhammer**：從 Normal world 翻轉 DRAM 中的位元影響 Secure 資料。**降版攻擊**：載入舊版有漏洞但簽章有效的 TA（缺少 anti-rollback）。

教訓：
1. **電源與時脈控制本身是安全資源**：DVFS 暫存器必須 Secure-only 或硬體限制範圍（CLKSCREW）。
2. **TCB 要小**：TA 和 TEE OS 的漏洞仍然存在，需要 S-EL2 等隔離、最小權限。
3. **共享微架構資源會洩漏**：TEE 中的 crypto 要用 constant-time 或硬體 engine。
4. **記憶體完整性**：DRAM 需要 ECC/完整性保護或把秘密放在晶片內 SRAM。
5. **版本控管**：TA 與 firmware 都要有 anti-rollback。
6. **介面檢查**：共享記憶體參數要複製再檢查（TOCTOU、指標驗證）。

> 能舉出 1~2 個案例並連到自己的設計決策（例如「所以我們的 crypto IP 的電壓/時脈監測警報會觸發 key 清除」）會非常加分。
`);

Q('arm', 3, 2, '從 IP 設計者的角度，一個週邊（例如 crypto IP）要怎麼「支援 TrustZone」？', String.raw`
= 「支援 TrustZone」不是一個開關，而是一組設計要求：**正確接收並使用 AxPROT/PPROT 的 NS 屬性**、**對 Secure 資源做存取控制**、**master 介面正確產生 NS 屬性且不可被 NS 軟體偽造**、**中斷依安全等級分開**、**debug/scan 下保護 Secure 資料**、**整合系統防火牆/TZPC 的設定**。

清單：
1. **Slave 介面**：依 AxPROT[1]/PPROT[1] 區分 Secure 與 NS 存取；Secure-only 暫存器對 NS 回錯誤或 RAZ/WI（read-as-zero / write-ignored）。
2. **資源屬性**：key slot、channel、記憶體區塊各有 Secure/NS 屬性，設定只能由 Secure 改，並可 lock。
3. **Master 介面（DMA）**：每個 channel 的 AxPROT 由硬體依 channel 安全屬性產生；NS channel 永遠發 NS 存取。
4. **中斷**：Secure 與 NS 事件分開中斷線（或分開的 status 與 mask），避免 NS 從中斷推測 Secure 活動。
5. **狀態隔離**：NS 不能讀到 Secure 工作的 status、錯誤細節、計數器（避免資訊洩漏）。
6. **共用資源清除**：Secure 與 NS 工作之間清除運算單元狀態。
7. **Debug / DFT**：SPIDEN=0 時 Secure 暫存器不可透過 debug 存取；scan 進入時清除。
8. **驗證**：formal 證明 NS 存取無法讀到 Secure 資料（information flow）、UVM 測試所有 NS/Secure 組合、SVA 檢查 AxPROT 輸出正確。
9. **文件**：清楚定義哪些暫存器/功能是 Secure-only，給 TEE 與 REE 驅動開發者。

> 這題是把前面 AXI、APB、TEE、Arm 知識串起來的總結題，建議準備成 2～3 分鐘的完整回答。
`);
})();
// ================= 數位 IC 面試題庫：綜合・DFT・後段、驗證、行為面 =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- 綜合・DFT・後段 ----------------
Q('flow', 3, 1, '請描述數位 IC 從規格到 tape-out 的設計流程。', String.raw`
= **規格與架構 → RTL 設計 → 功能驗證 → 合成（Synthesis）→ DFT 插入 → 形式等價檢查（LEC）→ 佈局（Floorplan、Placement、CTS、Routing）→ 簽核（STA、功耗、IR/EM、DRC/LVS）→ Tape-out**，之後是製造、封裝、測試與矽後驗證。

各階段：
1. **規格/架構**：功能、效能、面積、功耗、安全需求；架構模型（C/SystemC）。
2. **RTL**：Verilog/SV，Lint、CDC 檢查。
3. **驗證**：UVM、formal、覆蓋率、FPGA 原型/emulation。
4. **合成**：RTL → gate-level netlist（DC、Genus），套用 SDC 時序約束。
5. **DFT**：scan chain、MBIST、ATPG。
6. **LEC**：RTL 與 netlist 功能等價（Formality、Conformal）。
7. **P&R**：floorplan、power plan、placement、CTS、route（ICC2、Innovus）。
8. **Sign-off**：STA（PrimeTime/Tempus）、功耗、IR drop/EM（RedHawk/Voltus）、DRC/LVS（Calibre）、ERC、antenna。
9. **Tape-out**：交 GDSII/OASIS 給 foundry。

> 面試時說明「我主要負責哪幾段、和哪些團隊交接什麼檔案（RTL、SDC、UPF、netlist、SDF）」。
`);

Q('flow', 3, 1, '邏輯合成（synthesis）在做什麼？需要哪些輸入、會產生哪些輸出？', String.raw`
= 合成把 **RTL 轉譯（translate）成通用邏輯、最佳化（optimize），再對應（map）到目標製程的標準元件庫（standard cell）**，產生滿足時序、面積、功耗約束的 **gate-level netlist**。

輸入：
- RTL 原始碼、**標準元件庫（.lib / .db：時序、功耗、面積）**、**SDC 約束**（時脈、I/O delay、例外）、UPF（低功耗意圖）、DFT 設定、物理資訊（physical-aware 合成時的 floorplan/DEF）。

輸出：
- Gate-level netlist、合成後 SDC、時序/面積/功耗報告、DFT 資訊（scan 設定）、給 LEC 的 SVF（設計變更紀錄）。

重點步驟：
- **Elaboration**：推論 FF、latch、MUX、運算子；這階段要檢查 latch 警告與未連接訊號。
- **最佳化**：邏輯化簡、resource sharing、retiming、clock gating 插入、Vt 選擇。
- **報告檢查**：WNS/TNS、DRV、未約束路徑、面積組成。

> 常見面試追問：「合成出來時序不過，你第一步看什麼？」→ 看 report_timing 的關鍵路徑起訖點與邏輯層數，判斷是 RTL 架構、約束錯誤、還是 fanout/線長問題。
`);

Q('flow', 2, 1, 'Lint 檢查在檢查什麼？為什麼重要？', String.raw`
= Lint 是 **RTL 的靜態規則檢查**，在模擬與合成前找出**語法上合法但可能有問題的寫法**：**latch 推論**、**多驅動**、**位寬不匹配**、**未使用/未驅動訊號**、**敏感列表不完整**、**blocking/non-blocking 混用**、**組合迴路**、**非同步 reset 用法錯誤**、**case 不完整**、**命名規則**等。

為什麼重要：
- 便宜且快速，越早發現 bug 成本越低。
- 許多 sim-synth mismatch 和硬體 bug 都能在 lint 階段抓到。
- 團隊 coding guideline 的自動化執行。

工具：Spyglass Lint、Ascent Lint（Real Intent）、Verilator --lint-only、Synopsys VC SpyGlass。

流程：
- 每次提交 RTL 都跑 lint（CI），violation 修正或 waiver（附理由並 review）。
`);

Q('flow', 2, 2, '什麼是 LEC（Logic Equivalence Check）？什麼時候要跑？', String.raw`
= LEC 用**形式化方法**證明**兩個設計在功能上等價**（不需要測試向量），常見比對：**RTL vs 合成後 netlist**、**netlist vs DFT 插入後 netlist**、**netlist vs P&R 後 netlist**、**ECO 前後**。它把設計切成**比對點（key points：暫存器、輸出埠）**，證明每個比對點的組合邏輯函數相同。

要跑的時機：
- 合成後、DFT 插入後、P&R 後、每次 ECO 後。

常見難題：
- **Retiming / 暫存器合併 / 複製**：比對點無法一一對應，需要 SVF（合成器的變更記錄）或設定。
- **Clock gating 插入**、**DFT 模式**：要設定 constraint（例如 scan enable = 0）。
- **Datapath 最佳化**（乘法器重構）：可能需要較長時間或額外提示。
- **安全設計**：冗餘暫存器被合成器合併（LEC 仍會過，因為功能等價！）→ 這種「功能等價但安全性改變」的問題 LEC 抓不到，要用 dont_touch 並另外檢查。

> 工具：Synopsys Formality、Cadence Conformal LEC。
`);

Q('flow', 3, 2, 'Scan chain 的原理是什麼？為什麼需要 DFT？', String.raw`
= 製造過程可能產生缺陷（短路、斷路），需要在出貨前測試每顆晶片。**Scan 設計把電路中的 FF 換成 scan FF（多一個 MUX：SI 與 SE）**，測試時**把所有 FF 串成移位暫存器（scan chain）**：**Shift**：由 scan in 移入測試向量（設定所有 FF 的值）；**Capture**：切回功能模式一個時脈，讓組合邏輯運算結果被 FF 擷取；**Shift out**：移出結果與預期值比較。這樣**循序電路的測試問題變成組合電路的測試問題**，ATPG 工具可以自動產生向量。

細節：
- **SE（scan enable）**：1 = shift、0 = capture/功能。
- 多條 chain 平行縮短測試時間；**scan compression（例如 DFTMAX、EDT）**用解壓縮/壓縮器減少測試資料與時間。
- **At-speed test**：用 launch-on-capture / launch-on-shift 在實際頻率下測 transition fault（延遲缺陷）。

設計上的影響：
- 每個 FF 多一個 MUX（面積、時序）。
- 時脈與 reset 在 scan 模式下要可控（test mode MUX、ICG 的 TE）。
- 非 scan 的元件（latch、memory、類比）要處理（bypass、wrapper）。
`);

Q('flow', 2, 2, '什麼是 stuck-at fault 和 transition fault？測試覆蓋率怎麼計算？', String.raw`
= **Stuck-at fault**：假設某個節點永遠卡在 0（SA0）或 1（SA1），測試要能讓該節點被驅動成相反值並把結果傳到可觀察點。**Transition fault**：節點從 0→1 或 1→0 **轉換太慢**（延遲缺陷），需要 **at-speed** 的兩拍測試（launch + capture）。**Fault coverage = 偵測到的 fault 數 / 總 fault 數**；**Test coverage** 會排除不可測的 fault（untestable）。

目標：
- 量產通常要求 stuck-at coverage > 98~99%、transition > 90%（依產品，車用更高）。
- 先進製程還有 **cell-aware fault**、**path delay**、**bridging fault**。

提高覆蓋率：
- 增加控制點/觀察點（test point insertion）。
- 處理 black box（memory wrapper）、非 scan FF。
- 避免 X 來源（未初始化的記憶體、類比輸出）污染壓縮器。

> 車用（ISO 26262）還需要 **in-field test（LBIST）**，在使用中定期自我測試。
`);

Q('flow', 2, 3, 'Scan chain 會造成什麼安全問題？安全晶片怎麼防護？', String.raw`
= **Scan attack**：攻擊者在晶片正常運作（例如 AES 已經載入 key 或運算到一半）時**切換到 scan 模式**，把所有 FF 的內容**移出**，就能讀到 key 暫存器或中間狀態；或者**移入**特定值改變安全狀態（例如 lifecycle、lock bit）。研究已證明可透過 scan 在少量操作內取出 AES/DES 金鑰。

防護：
1. **進入 test mode 時清除敏感暫存器**（或整個晶片 reset），功能模式與測試模式之間的切換必須伴隨清除。
2. **量產後鎖定 scan**：依 lifecycle 燒 fuse 關閉，或需要認證（challenge-response）才能開啟。
3. **敏感暫存器排除在 scan chain 外**（代價是測試覆蓋率下降，需用 BIST 或功能測試彌補）。
4. **Scan chain 加密/混淆**：輸出經過加密或隨機順序（secure scan）。
5. **鏡像暫存器（mirror key register）**：scan 時讀到的是 dummy 值。
6. **測試模式下停用 key 來源**：OTP 金鑰在 test mode 不載入。

> 這題完美結合 DFT 與你的安全 IP 背景，值得準備實例：「我們的 key slot 在 SE 拉起時同步清零，並在 RMA 前要求認證」。
`);

Q('flow', 2, 2, 'MBIST 和 LBIST 是什麼？', String.raw`
= **MBIST（Memory BIST）**：在晶片中加入**記憶體自我測試電路**，用 **March 演算法**（例如 March C−）對 SRAM 寫入/讀取特定樣式，偵測 stuck-at、transition、coupling、address decoder 等記憶體特有缺陷，並可搭配 **redundancy repair（備用列/行）**。**LBIST（Logic BIST）**：用 **PRPG（LFSR）產生偽隨機向量**送入 scan chain、用 **MISR 壓縮輸出** 得到簽章，和預期值比對，不需要外部測試機，常用於**車用 in-field 測試**。

比較：
| 項目 | MBIST | LBIST |
| 目標 | SRAM/ROM | 邏輯（經 scan chain） |
| 向量 | 確定性 March 樣式 | 偽隨機 |
| 覆蓋率 | 高（記憶體專用 fault model） | 中（需 test point 提升） |
| 用途 | 製造測試、開機自測、修復 | 現場自我測試（ISO 26262） |

設計注意：
- MBIST 控制器多由工具（Tessent、SMS）產生；SRAM 要有 BIST 介面。
- LBIST 需要電路「X-clean」（不能有未知值進 MISR）。
- 安全：MBIST 會寫入/讀出整個記憶體，必須確保存放金鑰的 SRAM 在 BIST 期間內容不可被觀察或事先清除。
`);

Q('flow', 1, 1, 'JTAG（IEEE 1149.1）和 boundary scan 是做什麼的？', String.raw`
= JTAG 是**標準的測試存取埠（TAP）**：TCK、TMS、TDI、TDO（可選 TRST），內部有 **TAP controller（16 狀態 FSM）**、**instruction register** 與多個 **data register**。最初用途是 **boundary scan**：在每個 I/O 腳旁加入 boundary scan cell，可以在不需要探針的情況下**測試 PCB 上晶片間的連線（短路、斷路）**。現在 JTAG 也被廣泛用作**晶片除錯介面**（CPU debug、CoreSight DAP）與**內部測試存取**（IEEE 1687 IJTAG）。

常見指令：
- EXTEST（測外部連線）、SAMPLE/PRELOAD、BYPASS、IDCODE。
- 廠商自訂指令：存取 debug、MBIST、fuse 燒錄等。

> 安全：JTAG 是最常見的攻擊入口之一，必須依 lifecycle 鎖定與認證（見 secure debug 題）。
`);

Q('flow', 2, 1, 'P&R（Place & Route）的主要步驟是什麼？', String.raw`
= **Floorplan**（決定晶片/區塊大小、macro 位置、I/O 與電源規劃）→ **Power planning**（電源環、電源網格）→ **Placement**（擺放 standard cell，最佳化時序與擁擠度）→ **CTS（Clock Tree Synthesis）**（建立平衡的時脈樹）→ **Routing**（全域與細部繞線）→ **最佳化與 ECO**（修 setup/hold、DRV、SI）→ **填充（filler、decap）**→ **簽核**。

各步驟重點：
- **Floorplan**：macro（SRAM）放在邊緣、方向一致，留出繞線通道；power domain 區域劃分。
- **Placement**：timing-driven、congestion-driven；scan chain reorder。
- **CTS**：控制 skew、latency、transition，時脈線用 NDR（加寬、加大間距）。
- **Route**：先繞時脈與關鍵訊號，處理 antenna、crosstalk。
- **Post-route opt**：修 hold（插 buffer）、修 SI。

安全相關（加分）：
- 敏感電路（crypto core、key 存放）在 floorplan 上集中並置於 active shield 下方。
- 雙軌邏輯（dual-rail）需要對稱繞線。
- 冗餘電路刻意分開擺放（避免一次雷射同時打到兩份）。
`);

Q('flow', 2, 2, 'CTS（Clock Tree Synthesis）的目標是什麼？', String.raw`
= 把一個時脈源**分配到成千上萬個 FF**，目標是：**skew 小（或達到指定的 useful skew）**、**insertion delay（latency）合理**、**transition 符合規範**、**功耗與面積小**、**對 OCV 與雜訊不敏感**。

方法與結構：
- **H-tree / mesh / 多源 CTS（multi-source）**：高效能設計用 clock mesh 降低 skew 但功耗大。
- **Buffer/inverter 樹**：工具自動平衡。
- **NDR（non-default routing rule）**：時脈線加寬、加大間距或 shielding，降低 RC 與 crosstalk。
- **Clock gating**：ICG 的位置影響 skew 與功耗（靠近 root 省更多電，但 skew 控制較難）。

CTS 後：
- 時序改用 propagated clock 分析。
- hold 違規開始需要修（CTS 前 hold 通常不修）。

> 時脈網路通常佔動態功耗的很大比例，CTS 品質直接影響功耗。
`);

Q('flow', 2, 2, '什麼是 ECO？functional ECO 和 metal-only ECO 有什麼不同？', String.raw`
= **ECO（Engineering Change Order）**是在設計後期（甚至 tape-out 後）**對 netlist 做小幅修改**，避免重跑完整流程。**Functional ECO**：修正功能 bug（例如少一個條件判斷），在 netlist 中增刪閘。**Timing ECO**：修時序（cell sizing、插 buffer）。**Metal-only ECO**：晶片已經做出底層（base layers），只改**金屬層與 via**，利用預先放置的 **spare cells** 實現修改，可以**節省光罩成本與時間**。

流程：
1. 在 RTL 修改並驗證。
2. 用 ECO 工具（Conformal ECO、Formality ECO）比對新 RTL 與舊 netlist，自動產生最小修改的 patch。
3. P&R 工具實作 patch（metal-only 時只能用 spare cells 或 gate array filler）。
4. 重新簽核（STA、LEC、DRC/LVS）。

> 面試經驗題：「描述一次 ECO 經驗」，準備一個例子：bug 是什麼、為何 RTL 階段沒抓到、ECO 用了幾個 spare cell、如何驗證。
`);

Q('flow', 2, 2, 'RTL 模擬都過了，為什麼還需要 gate-level simulation（GLS）？', String.raw`
= GLS 用**合成或 P&R 後的 netlist（可帶 SDF 時序）**做模擬，能抓到 RTL 模擬看不到的問題：**sim-synth mismatch（X-optimism、敏感列表、casex）**、**reset 與初始化問題（X 傳播）**、**DFT 插入後的功能（scan 模式、test mode MUX）**、**時序約束錯誤造成的實際時序問題（帶 SDF）**、**非同步介面與 CDC 行為**、**低功耗模式（power-aware GLS）**。

做法：
- **Zero-delay GLS**：驗證功能與 X 傳播，較快。
- **SDF 反標 GLS**：驗證時序（特別是 false path / multicycle 設定是否正確、非同步路徑）。
- 只跑代表性測試（開機、reset 序列、各模式切換），因為 GLS 很慢。

> 現在很多團隊用 formal（LEC、X-prop 分析）與 STA 取代大部分 GLS，但 reset 序列、低功耗、DFT 模式通常仍要求 GLS。
`);

Q('flow', 1, 1, 'DRC、LVS、antenna check 是什麼？', String.raw`
= 這些是**實體驗證（physical verification）**：**DRC（Design Rule Check）**：檢查佈局是否符合 foundry 的製造規則（最小線寬、間距、包覆、密度等）。**LVS（Layout vs Schematic）**：從佈局萃取電路，和 netlist 比對是否一致（沒有短路、斷路、元件錯誤）。**Antenna check**：製造過程中長金屬線會收集電荷，可能擊穿連接的閘極氧化層，檢查並用 **diode 或跳層繞線**修正。

其他：
- **ERC（Electrical Rule Check）**：浮接、電源連接錯誤。
- **Density / fill**：金屬密度要均勻（CMP 化學機械研磨需求），插入 dummy fill。
- **DFM**：可製造性最佳化（double via、線端延伸）。

工具：Siemens Calibre、Synopsys IC Validator、Cadence Pegasus。
`);

Q('flow', 2, 2, 'Tape-out 前有哪些 sign-off 檢查項目？', String.raw`
= 主要清單：**功能（驗證覆蓋率、regression 全過、GLS）**、**時序（所有 corner/mode 的 STA、SI）**、**功耗與電源完整性（IR drop、EM）**、**實體（DRC、LVS、ERC、antenna、density）**、**等價（LEC 全過）**、**CDC/RDC**、**DFT（覆蓋率、ATPG pattern 模擬）**、**低功耗（UPF 靜態檢查、power-aware 模擬）**、**可靠度（ESD、latch-up、老化）**、**安全審查**。

安全晶片額外：
- 安全功能驗證（formal information flow、secure debug、lifecycle 轉換）。
- 側通道與故障注入的 pre-silicon 評估結果。
- 敏感電路的實體保護（shield、感測器位置）確認。
- OTP 映射與燒錄流程確認。

> 回答時可以說「我負責的區塊在 tape-out 前要交出的 sign-off 文件有…」。
`);

Q('flow', 2, 1, 'FPGA 原型（prototyping）和 emulation 有什麼差別？各適合做什麼？', String.raw`
= **FPGA 原型**：把 RTL 實現在 FPGA 板上，跑到接近即時的速度（數十 MHz），適合**軟體開發、系統整合、長時間測試、接真實週邊**，但**可觀察性低**（只能看少量訊號）、修改後要重新編譯（數小時）。**Emulation**（Palladium、Veloce、ZeBu）：專用硬體加速平台，速度約 MHz 級，**可觀察性高（可抓全波形）**、編譯較快、容量大，適合**大型 SoC 的硬體驗證與軟硬體協同除錯**，但成本很高。

比較：
| 項目 | 模擬 | Emulation | FPGA 原型 |
| 速度 | Hz~kHz | ~1 MHz | 10~100 MHz |
| 可觀察性 | 完整 | 高 | 低 |
| 編譯時間 | 分鐘 | 小時 | 小時~天 |
| 成本 | 低 | 很高 | 中 |
| 用途 | 單元驗證 | SoC 驗證、開機 OS | 軟體開發、系統測試 |

> 加解密 IP：用 FPGA 跑 Linux 的 crypto 驅動 + OpenSSL 測試、長時間 stress test，可以找出模擬找不到的 DMA 或中斷競爭問題。
`);

Q('flow', 2, 1, 'SDC 中常用的指令有哪些？', String.raw`
= 時脈：«create_clock»、«create_generated_clock»、«set_clock_uncertainty»、«set_clock_latency»、«set_clock_transition»、«set_clock_groups»。I/O：«set_input_delay»、«set_output_delay»、«set_driving_cell»、«set_load»。例外：«set_false_path»、«set_multicycle_path»、«set_max_delay»、«set_min_delay»、«set_case_analysis»（固定模式訊號）。設計規則：«set_max_transition»、«set_max_capacitance»、«set_max_fanout»。

使用重點：
- 每個模式（functional、scan shift、scan capture）可能有不同的 SDC（MCMM）。
- «set_case_analysis» 常用來固定 test_mode=0 分析功能模式。
- 約束要和 CDC 工具、RTL 設計意圖一致，並經過 review。
`);

Q('flow', 1, 2, '安全相關的邏輯在合成與 P&R 時要注意什麼？', String.raw`
= 合成與實體工具的目標是**功能等價下最小化面積與時序**，但安全設計常需要**刻意保留「看似多餘」的邏輯**：冗餘暫存器、masking 的 shares、FSM 編碼、感測器、dummy 運算。必須用 **dont_touch / keep / preserve / no_retime** 等屬性保護，並在合成後**檢查它們確實存在**。

常見陷阱：
- **冗餘暫存器被合併**（兩個暫存器值相同 → 工具合併成一個 → 故障偵測失效）。
- **FSM 被重新編碼**（高漢明距離編碼變成 one-hot 或 binary）。
- **Masking 被最佳化**：工具發現 «(x ^ r) ^ r» 等於 x，把遮罩消掉；或把不同 share 的邏輯合併到同一個 cell。
- **Retiming 移動暫存器**：破壞 masking 的暫存器邊界。
- **感測器/ring oscillator 被移除**（輸出看似未使用或是組合迴路）。
- **常數傳播**：安全旗標若綁成常數會被優化掉相關邏輯。

驗證：
- 合成後 netlist 檢查特定 instance 存在、LEC 之外加「結構檢查」腳本。
- Gate-level 的側通道評估。
`);

Q('flow', 1, 2, '什麼是 spare cells？為什麼要放？', String.raw`
= Spare cells 是在 P&R 時**預先散佈在晶片各處、但沒有連接功能的邏輯閘與 FF**（輸入接固定準位）。當 tape-out 後發現 bug，可以用 **metal-only ECO** 把這些 spare cells 接上來實現修正，只需要改金屬層光罩，**省下數百萬美元的全光罩費用與數週時間**。

設計考量：
- 種類：常用閘（NAND、NOR、INV、MUX、FF、buffer）混合。
- 分布：平均分散，確保任何位置附近都有可用的 spare cell。
- 數量：通常占面積幾個百分比。
- 另一種方式：**gate array filler（ECO filler）**，可以在金屬層改成任意邏輯，更有彈性。

> 面試加分：說明自己做過的 metal ECO，用了哪些 spare cell。
`);

Q('flow', 2, 2, '晶片回來後（silicon bring-up），你會怎麼進行驗證與除錯？', String.raw`
= 步驟：**基本健康檢查（電源、時脈、reset、JTAG 連線）**→ **開機（BootROM、secure boot）**→ **逐一驗證各 IP 功能（用矽前的測試程式在真實晶片上跑）**→ **效能與功耗量測**→ **corner 測試（電壓、溫度、頻率 shmoo）**→ **長時間 stress test**→ **問題追查（重現、縮小範圍、與模擬比對）**。

除錯手段：
- **Debug 存取**：JTAG/SWD 讀寫暫存器、記憶體；CoreSight trace。
- **內部可觀察性**：debug bus/mux、效能計數器、錯誤 log 暫存器（設計時就要預留！）。
- **Shmoo plot**：電壓 vs 頻率的 pass/fail 圖，找出時序邊界。
- **與模擬比對**：在模擬或 emulation 重現相同情境。
- **FIB / 光發射分析**：嚴重時做物理分析。

加解密 IP：
- 用 NIST 測試向量確認每個模式；長時間隨機加解密比對軟體結果；量測 TRNG 熵（SP 800-90B 工具）；必要時做 TVLA 側通道量測。

> 建議準備一個真實 bring-up 案例（例如某個 corner 下 GCM tag 偶發錯誤，最後追到 hold time / CDC 問題）。
`);

// ---------------- 驗證 ----------------
Q('ver', 3, 1, 'UVM testbench 的架構包含哪些元件？', String.raw`
= 典型 UVM 架構：**test**（選擇設定與 sequence）→ **env**（容器）→ 多個 **agent**（每個介面一個，包含 **sequencer、driver、monitor**）、**scoreboard**（比對預期與實際）、**reference model**、**coverage collector**、**register model（RAL）**；以及 **sequence / sequence item**（交易）、**virtual sequencer / virtual sequence**（協調多個介面）。

各元件職責：
| 元件 | 職責 |
| sequence item | 一筆交易的資料（例如一筆 AXI 讀寫） |
| sequence | 產生一連串交易（隨機或定向） |
| sequencer | 仲裁並把交易交給 driver |
| driver | 把交易轉成介面訊號（pin wiggling） |
| monitor | 被動觀察介面，重建交易，透過 analysis port 廣播 |
| agent | 包裝 sequencer/driver/monitor，可設 active/passive |
| scoreboard | 收集輸入輸出交易，和參考模型比對 |
| env | 組合 agent、scoreboard、coverage |
| test | 設定 env、選擇要跑的 sequence |

> 設計工程師也常被問 UVM，至少要能畫出這張圖並說出資料流（sequence → sequencer → driver → DUT → monitor → scoreboard）。
`);

Q('ver', 3, 1, '什麼是 constrained random verification 和 coverage-driven verification？', String.raw`
= **Constrained random**：用 **rand 變數 + constraint** 讓工具在合法範圍內**隨機產生激勵**，可以觸及人想不到的組合。**Coverage-driven**：用 **functional coverage**（covergroup、coverpoint、cross）定義「需要驗證的情境」，跑隨機測試並收集覆蓋率，**依覆蓋率缺口調整 constraint 或補 directed test**，直到達到目標。

流程：
1. 驗證計畫列出功能點 → 轉成 coverage model。
2. 寫隨機 sequence + constraint。
3. 大量 regression（不同 seed）。
4. 分析覆蓋率缺口 → 調整權重（dist）、新增 constraint 或 directed test。
5. 覆蓋率與 bug 收斂趨勢達標 → sign-off。

例子（crypto IP）：
- coverpoint：演算法 × 模式 × key 長度 × 資料長度（0、1、15、16、17、大量、非對齊）× AAD 長度 × 錯誤注入類型。
- cross：mode × 資料長度邊界。
`, String.raw`
class crypto_req extends uvm_sequence_item;
  rand alg_e    alg;
  rand mode_e   mode;
  rand int      len;
  rand bit[1:0] keylen;
  constraint c_len  { len inside {[0:4096]}; len dist { 0 := 2, [1:15] := 10, 16 := 5, [17:4096] := 83 }; }
  constraint c_mode { alg == SM4 -> keylen == 0; }      // SM4 只有 128-bit key
  ...
endclass
`);

Q('ver', 3, 1, 'Code coverage 和 functional coverage 有什麼差別？只看 code coverage 夠嗎？', String.raw`
= **Code coverage**：工具自動量測 **RTL 程式碼被執行的程度**（line、branch/condition、toggle、FSM state/transition、expression）。**Functional coverage**：由驗證工程師**根據規格定義的情境**（covergroup），量測「規格中的功能是否被測到」。**只看 code coverage 不夠**：它只證明程式碼被走過，不代表功能組合被驗證，也**無法發現「沒有寫出來的功能」（缺漏的需求）**。

例子：
- code coverage 100%，但從未測試「GCM tag 錯誤 + DMA 錯誤同時發生」的組合。
- RTL 漏寫了某個錯誤處理分支 → code coverage 不會顯示（因為根本沒有那段程式碼），functional coverage 若有定義該情境就會發現沒有被涵蓋或結果錯誤。

搭配：
- 兩者都要達到目標（例如 code > 95% 並 review 未覆蓋處、functional 100%）。
- 未覆蓋的 code 要分析：是測試不足還是 dead code（不可達的邏輯可能是 bug 或可移除）。
`);

Q('ver', 3, 2, 'SVA（SystemVerilog Assertion）的 immediate assertion 和 concurrent assertion 有什麼不同？請舉例。', String.raw`
= **Immediate assertion**：在程序區塊中（always/initial）**立即**檢查一個布林條件，像 if 判斷，沒有時序概念。**Concurrent assertion**：以**時脈為基礎**、描述**跨多個時脈的時序行為（sequence/property）**，可以放在 module 中持續檢查，也能用於 formal verification。

常用語法：
- «|->»：overlapping implication（同一拍開始檢查後件）。
- «|=>»：non-overlapping（下一拍開始）。
- «##[1:3]»：延遲 1~3 拍。
- «$rose、$fell、$stable、$past»。
- «disable iff (!rst_n)»：reset 期間不檢查。

常見設計斷言：
- valid 拉起後在 ready 之前保持穩定。
- FIFO 不能 overflow/underflow。
- 狀態機不能進入非法狀態。
- one-hot 訊號。
`, String.raw`
// Immediate
always_comb assert (!(wr_en && full)) else $error("write when full");

// Concurrent：VALID 拉起後在 READY 之前，VALID 與 DATA 必須保持
property p_valid_stable;
  @(posedge clk) disable iff (!rst_n)
  (valid && !ready) |=> (valid && $stable(data));
endproperty
assert property (p_valid_stable);

// 狀態必須是 one-hot
assert property (@(posedge clk) disable iff (!rst_n) $onehot(state));
`);

Q('ver', 3, 2, '請寫 SVA：req 拉起後，ack 必須在 1～3 拍內出現；且在 ack 出現前 req 必須保持為 1。', String.raw`
= 用 **implication + 有界延遲**：«$rose(req) |-> ##[1:3] ack»；保持條件用 **intersect 或 until**：«$rose(req) |-> req until_with ack»（或 «req throughout (##[1:3] ack)» 的組合）。

解析：
- «$rose(req)»：只在 req 上升時觸發，避免 req 持續為高時每拍都產生新的檢查。
- «##[1:3] ack»：1~3 拍內至少一拍 ack 為 1。
- «req throughout seq»：在 seq 進行期間 req 必須一直為 1。
- «until_with»：直到 ack 那拍（含）為止 req 都要成立。

延伸：
- 若要求 ack 只能出現一次脈衝：再加 «ack |=> !ack»。
- formal 驗證時，同樣的 property 可以被證明或找出反例。
`, String.raw`
property p_req_ack;
  @(posedge clk) disable iff (!rst_n)
  $rose(req) |-> req throughout (##[1:3] ack);
endproperty
assert property (p_req_ack) else $error("ack not received within 1~3 cycles or req dropped");

// 也可以分成兩個 property
assert property (@(posedge clk) disable iff (!rst_n) $rose(req) |-> ##[1:3] ack);
assert property (@(posedge clk) disable iff (!rst_n) (req && !ack) |=> req);
`);

Q('ver', 2, 2, 'Formal verification 可以用在哪些地方？和模擬比起來有什麼優缺點？', String.raw`
= Formal 用**數學方法窮舉所有可能的輸入與狀態**證明 property 成立或找出反例。常用在：**控制邏輯的 assertion 證明（FPV）**、**協定合規（AXI/APB ABVIP）**、**等價檢查（LEC、sequential equivalence）**、**CDC/X-prop**、**連線檢查（connectivity）**、**安全性（資訊流：key 不會流到輸出）**、**deadlock/liveness**、**unreachable coverage 分析**。

優點：
- 完整：證明「所有情況」，能找到極罕見的 corner case。
- 不需要寫 testbench 激勵，早期（RTL 剛寫好）就能用。
- 反例很短，容易 debug。

缺點：
- **狀態爆炸**：大型資料路徑（乘法器、AES 全展開、深 FIFO）難以完整證明，需要抽象化、case split、黑盒。
- 結果可能是 **bounded proof**（只證明到某個深度）。
- 需要正確的 **constraint（assume）**，過度約束會掩蓋 bug。

> 實務：控制路徑用 formal、資料路徑用模擬 + 參考模型，兩者互補。加解密 IP 中，formal 很適合驗證 key 存取控制與 FSM 安全性。
`);

Q('ver', 2, 2, 'Scoreboard 和 reference model 怎麼設計？如何用 DPI-C 接 C 模型？', String.raw`
= **Scoreboard** 從 monitor 收集**輸入交易**與**輸出交易**，用 **reference model** 計算預期輸出並比對，處理**順序（in-order / out-of-order）**與**延遲**。**Reference model** 可以用 SV 寫，或透過 **DPI-C 呼叫 C/C++ 函式**（例如 OpenSSL、演算法團隊的 C 模型），直接重用已驗證的軟體實作。

設計要點：
- 輸入側：把請求放進 queue（依 ID 或順序）。
- 輸出側：依對應關係從 queue 取出預期值比對。
- 亂序：用 associative array 以 ID 為 key。
- 結束時檢查 queue 為空（沒有遺失的交易）。

DPI-C：
- SV 中 «import "DPI-C" function void aes_ref(...)»，C 端實作。
- 資料傳遞：用 «byte unsigned» 陣列或 «svOpenArrayHandle»。
`, String.raw`
// SV 端
import "DPI-C" function void ref_aes_gcm(
  input  byte unsigned key[32], input int keylen,
  input  byte unsigned iv[12],
  input  byte unsigned pt[], input int len,
  output byte unsigned ct[], output byte unsigned tag[16]);

// C 端（呼叫 OpenSSL EVP API）
// void ref_aes_gcm(const svOpenArrayHandle key, int keylen, ...) { EVP_EncryptInit_ex(...); ... }
`);

Q('ver', 2, 2, '驗證計畫（verification plan）要包含哪些內容？', String.raw`
= 驗證計畫把**規格轉換成可量測的驗證目標**：**功能點清單（feature list）**與對應的**驗證方法（模擬、formal、FPGA）**、**測試情境（directed/random）**、**coverage model**、**assertion 清單**、**testbench 架構**、**參考模型**、**完成標準（sign-off criteria）**、**時程與資源**、**風險與未驗證項目**。

格式：
- 通常是可追蹤的表格（feature → test / coverage / assertion → 狀態），工具如 vManager、Verdi Planner 可以自動回填覆蓋率。

加解密 IP 的計畫範例：
| 功能 | 方法 | 完成條件 |
| AES 所有模式 KAT | directed（NIST 向量） | 全部通過 |
| 隨機加解密 | random + C model | 覆蓋率 100%、10 萬筆無錯 |
| Key slot 權限 | formal + random | 所有 property proven |
| 錯誤處理 | directed + error injection | 每種錯誤類型覆蓋 |
| 低功耗/clock gating | power-aware sim | 進出各模式正確 |
| CDC | 靜態 CDC 工具 | violation 清零或 waiver |
`);

Q('ver', 2, 2, '怎麼判斷驗證「做完了」？', String.raw`
= 沒有絕對的完成，但業界用多個指標綜合判斷：**驗證計畫中的功能點全部完成**、**functional coverage 達標（通常 100%，例外需 review）**、**code coverage 達標並 review 未覆蓋處**、**assertion 全部通過且 formal property 已證明**、**regression 長時間穩定通過**、**bug 發現率收斂（bug curve 趨平）**、**所有已知 bug 已修正或接受**、**設計/驗證/架構三方 review 簽核**。

細節：
- **Bug rate**：每週新發現 bug 數趨近於零。
- **Regression 穩定**：多個 seed、多個版本都通過。
- **Coverage closure 過程中的排除項**要有書面理由（例如不可達、不支援的模式）。
- 矽前無法驗證的部分（類比、TRNG 熵）要有矽後驗證計畫。

> 面試時強調「coverage 是必要條件不是充分條件」，以及「覆蓋率的品質取決於 coverage model 是否完整反映規格」。
`);

Q('ver', 1, 2, '什麼是 virtual sequence？什麼時候需要？', String.raw`
= Virtual sequence 是**不直接產生交易、而是協調多個 sequencer 上的 sequence** 的高階 sequence，透過 **virtual sequencer**（持有各 agent sequencer 的參考）在多個介面之間安排順序與同步。當 DUT 有**多個介面需要配合**時使用：例如先用 APB 設定 crypto IP 的 key 與模式，再透過 AXI-Stream 送資料，同時監看中斷。

例子：
- 步驟 1：在 APB sequencer 上跑 «cfg_seq»（設定 key、IV、mode）。
- 步驟 2：在 AXIS sequencer 上跑 «data_seq»（送明文），同時 fork 另一個 sequence 在中途注入 abort。
- 步驟 3：等待中斷，讀 status。

好處：
- test 只需要啟動一個 virtual sequence，情境可重用與組合。
`);

Q('ver', 2, 2, 'UVM RAL（Register Abstraction Layer）是什麼？有什麼好處？', String.raw`
= RAL 是**以模型方式描述 DUT 暫存器**（register block、register、field、存取型態、reset 值、位址），測試可以用**高階 API（«reg.write()»、«reg.read()»、«reg.mirror()»）**存取暫存器，不用關心底層是 APB 還是 AXI（透過 **adapter** 轉成匯流排交易）。RAL 同時維護**預期值（mirror）**，可以自動檢查讀回值。

好處：
- **與匯流排無關**：同一套 test 換匯流排只要換 adapter。
- **自動產生**：從 IP-XACT、SystemRDL、Excel 產生 RAL 模型與 RTL，規格、設計、驗證一致。
- **內建 sequence**：reset 值檢查（uvm_reg_hw_reset_seq）、讀寫測試（uvm_reg_bit_bash_seq）、存取測試。
- **Predictor**：monitor 看到的匯流排交易自動更新 mirror，被動追蹤 DUT 狀態。

安全 IP 注意：
- write-only key 暫存器、W1C、lock bit、Secure-only 暫存器的特殊行為要在 RAL 中正確描述（或排除於 bit_bash 等自動測試之外，另寫測試）。
`);

Q('ver', 1, 1, 'Directed test 和 random test 各有什麼用途？', String.raw`
= **Directed test**：人為設計特定輸入與預期結果，適合**基本功能、特定邊界、規格範例（例如 NIST 向量）、bring-up 初期、重現 bug**。**Random test**：大量隨機組合，適合**探索未預期的組合與 corner case**，搭配覆蓋率收斂。兩者互補：先 directed 確認基本功能，再 random 擴大範圍，最後用 directed 補覆蓋缺口。

比較：
| 項目 | Directed | Random |
| 撰寫成本 | 每個情境都要寫 | testbench 成本高，但可產生大量情境 |
| 可預測 | 高 | 需要參考模型自動檢查 |
| 找未知 bug | 低 | 高 |
| debug | 容易 | 需要 seed 重現 |
`);

Q('ver', 2, 2, '你如何進行 regression 與 debug？遇到隨機測試偶發失敗怎麼處理？', String.raw`
= **Regression**：每晚/每次提交自動跑一組測試（不同 seed），收集 pass/fail、覆蓋率，並追蹤趨勢。**偶發失敗的處理**：**記錄 seed 與環境以便重現**、**縮小範圍（減少交易數、固定部分隨機）**、**看 assertion/scoreboard 第一個報錯點**、**比對波形與參考模型**、**判斷是 DUT bug、testbench bug 還是規格不清**，修正後**把該 seed 加入回歸測試**。

技巧：
- 失敗訊息要清楚（交易 ID、時間、預期 vs 實際）。
- 用 assertion 讓錯誤在發生點就報出，而不是很久之後在 scoreboard 才發現。
- 波形工具（Verdi、SimVision）的 trace 功能追 X 或錯誤值來源。
- 對於和時序相關（CDC、仲裁）的偶發問題，嘗試改變時脈比例或加入隨機延遲重現。

> 舉一個你親自追過的偶發 bug，說明你怎麼縮小範圍，這是面試官最想聽的。
`);

Q('ver', 1, 3, '什麼是 X-propagation 問題？如何檢查？', String.raw`
= RTL 模擬中 X（未知值）的處理是**樂觀的（X-optimism）**：例如 «if (x_sel) a else b» 會選 else 分支，case 不匹配就走 default，使得**真實硬體中可能出錯的不確定狀態在模擬中被掩蓋**；也可能**悲觀**（X 被過度傳播）。常見來源：**未 reset 的暫存器、未初始化的記憶體、多驅動、out-of-range 存取**。

檢查方法：
- **X-propagation 模擬模式**（VCS Xprop、Xcelium X-prop）：讓 if/case 在條件為 X 時更悲觀地傳播 X，暴露問題。
- **Formal X 分析**（例如 JasperGold X-prop app）：證明控制訊號在 reset 後不會是 X。
- **Gate-level simulation**：netlist 的 X 行為更接近硬體。
- Lint：檢查哪些暫存器沒有 reset、是否被控制邏輯使用。
- SVA：«assert property (@(posedge clk) disable iff(!rst_n) !$isunknown(valid));»

> 「資料路徑不 reset」的設計更需要確認 X 不會傳到控制路徑。
`);

Q('ver', 1, 2, 'Clocking block 是什麼？為什麼 testbench 要用它？', String.raw`
= Clocking block 定義**相對於某個時脈的取樣與驅動時間點**（input skew、output skew），讓 testbench 存取 DUT 訊號時**避免 race condition**：輸入在時脈邊沿前（例如 #1step）取樣、輸出在時脈邊沿後的 skew 才驅動，行為就像真實的同步電路。

例子：
- «clocking cb @(posedge clk); default input #1step output #1; input ready; output valid, data; endclocking»
- driver 用 «vif.cb.valid <= 1;»、«@(vif.cb);» 等待下一個時脈。

好處：
- 消除 testbench 與 DUT 在同一個時間步互相讀寫造成的不確定性。
- 時序語意清楚，搭配 modport 限制方向。
`);

Q('ver', 2, 2, 'UVM 的 factory 和 config_db 有什麼作用？', String.raw`
= **Factory**：所有元件與物件都透過 «type_id::create()» 建立，test 可以用 **override**（«set_type_override_by_type» / by instance）**替換成子類別**，不需要修改 env 原始碼，就能注入錯誤、換 driver 行為、改 sequence item 的 constraint。**config_db**：一個**階層式的設定資料庫**，用來在 test 與元件之間傳遞**設定物件、virtual interface、參數**（«uvm_config_db#(T)::set/get»）。

例子：
- 錯誤注入：建立 «err_driver extends my_driver»，在特定 test 用 factory override 替換，原本的 env 完全不用改。
- 傳 virtual interface：top module «uvm_config_db#(virtual axi_if)::set(null, "uvm_test_top.env.agt*", "vif", axi_if0);»，driver 在 build_phase «get»。

注意：
- 路徑字串與型別要完全匹配，否則 get 失敗（常見 bug）。
- 大量使用 config_db 會影響效能與可讀性，建議用 config object 集中設定。
`);

Q('ver', 2, 1, 'UVM 有哪些 phase？執行順序是什麼？', String.raw`
= 主要 phase：**build_phase**（建立元件，由上往下）→ **connect_phase**（連接 TLM port，由下往上）→ **end_of_elaboration_phase** → **start_of_simulation_phase** → **run_phase**（task，消耗時間，所有元件平行執行；另有 reset/configure/main/shutdown 等 12 個子 phase）→ **extract_phase** → **check_phase** → **report_phase** → **final_phase**。

重點：
- **build_phase 由上而下**：父元件先 build，才能設定子元件的 config。
- **connect 及之後的 function phase 由下而上**。
- **run_phase 是唯一（與其子 phase）會消耗模擬時間的 phase**，用 **objection**（raise/drop）控制何時結束。
- check_phase 常用來確認 scoreboard 的 queue 是否清空。
`);

Q('ver', 2, 3, '如何驗證一個安全 IP 的「安全屬性」（例如金鑰不會洩漏）？', String.raw`
= 安全屬性多半是「**某件事永遠不會發生**」（negative property），一般模擬很難證明，常用：**formal 資訊流分析（information flow / taint tracking）**：證明 key 暫存器的值**不會流到**任何軟體可讀的暫存器、bus 輸出、debug 介面（JasperGold SPV、Cadence/Synopsys 的安全 app、Cycuity Radix）；**存取控制的 formal property**；**負面測試（negative test）**：模擬攻擊者行為（NS 存取 Secure 資源、非法設定、debug 開啟時嘗試使用 key）；**錯誤注入模擬**；以及**側通道/故障注入評估**。

具體 property：
- 「NS 存取任何 Secure 暫存器的讀回值恆為 0」。
- 「key slot 內容只會流到 crypto core 的 key 輸入」。
- 「SE（scan enable）上升後一拍，所有 key 暫存器為 0」。
- 「lifecycle 不是 PROD 時，正式 root key 不會被載入」。
- 「錯誤發生後，輸出 FIFO 不會送出 valid 資料」。

模擬層面：
- 在 scoreboard 中額外檢查「任何讀回值都不等於任何曾使用過的 key」。
- 隨機化攻擊時機（例如在運算中途切換 debug/scan）。

> 這是加解密 IP 工程師的核心能力之一，面試時講出 information flow 和具體 property 會讓面試官印象深刻。
`);

Q('ver', 1, 2, 'Emulation / hardware acceleration 在驗證流程中的角色是什麼？', String.raw`
= 當 SoC 太大、需要跑**大量週期（開機 OS、跑完整韌體、長時間壓力測試、效能/功耗分析）**時，RTL 模擬太慢，改用 **emulator** 或 **simulation acceleration**（testbench 仍在模擬器、DUT 放在 emulator 上，透過 transactor 交換資料）。可以在 tape-out 前**驗證軟體與硬體的整合**（driver、boot flow、secure boot）。

用途：
- 跑 Linux 開機、TEE 初始化、crypto driver 與 OpenSSL engine。
- 系統層級效能（頻寬、延遲）與功耗估計（產生真實工作負載的 switching activity）。
- 長時間隨機測試找罕見 bug。

限制：
- 成本高、資源排隊、編譯時間長。
- 類比、某些非同步行為無法準確模擬。
`);

Q('ver', 2, 1, '身為設計工程師，你怎麼和驗證工程師合作？設計時能做什麼讓驗證更容易？', String.raw`
= 設計端可以：**寫清楚的設計文件（介面時序、暫存器、錯誤處理、限制）**、**在 RTL 中加入 SVA（介面假設與內部不變量）**、**提供可觀察性（debug 訊號、狀態暫存器、計數器）**、**模組化與標準介面（valid/ready、標準 bus）**、**早期提供可模擬的 RTL 版本**、**參與驗證計畫 review**、**快速回應 bug 並分析根因**。

合作方式：
- 規格定案前一起 review，避免雙方理解不同。
- Designer 寫「白箱」assertion（內部 FIFO 不溢位、FSM 合法），驗證寫「黑箱」檢查。
- Bug 討論以規格為準，規格不清時共同修正文件。
- 設計變更時通知驗證並說明影響範圍。

> 面試官想聽到「我視驗證為夥伴，而不是對手」，並有具體作法（例如自己寫 formal 檢查 FIFO、在 RTL 加 coverage point）。
`);

// ---------------- 行為面・專案題 ----------------
Q('beh', 3, 1, '請做一個自我介紹（數位 IC 設計，5 年經驗，加解密 IP 領域）。', String.raw`
= 結構：**你是誰（年資與定位）→ 核心專長（2～3 項）→ 代表專案與成果（量化）→ 和這個職缺的連結**。控制在 **1.5～2 分鐘**，用具體名詞（演算法、介面、製程、認證），避免空泛形容詞。

範本（依自己經歷修改）：
「我是 ○○○，有 5 年數位 IC 設計經驗，主要負責**安全子系統中的加解密 IP**。

我的專長有三塊：
1. **密碼演算法硬體架構**：設計過 AES（ECB/CBC/CTR/GCM/XTS）、SHA-2、Key Ladder，從架構、RTL 到時序收斂；
2. **SoC 安全整合**：IP 透過 AXI/APB 介面整合進 SoC，支援 **TrustZone 的 REE/TEE 隔離**、key slot 權限與 secure debug；
3. **跨團隊流程**：和驗證團隊一起完成 UVM + formal 驗證，參與過 X 次 tape-out 與矽後 bring-up。

最近的一個專案是 ○○，我把 AES-GCM 的吞吐量從 X Gbps 提升到 Y Gbps，同時面積只增加 Z%，並通過 ○○ 認證。

我對貴公司的 ○○ 產品（例如安全晶片／車用 SoC／PQC）很有興趣，希望能把加解密與安全架構的經驗應用在…」

> 準備中、英文兩個版本；外商面試常要求英文自我介紹。
`);

Q('beh', 3, 2, '請介紹一個你最有成就感的專案（用 STAR 方式）。', String.raw`
= 用 **STAR：Situation（背景）、Task（你的任務）、Action（你具體做了什麼）、Result（量化成果）**。重點放在 **Action（你個人的技術決策與貢獻）**和**可量化的 Result**，並準備好面試官深入追問的技術細節。

範本骨架：
- **S**：產品需要支援 ○○（例如 TEE 與 REE 同時使用 crypto engine），原架構只有單一 context，軟體要靠鎖排隊，效能和安全都有問題。
- **T**：我負責設計多 channel 架構，目標是在面積增加不超過 15% 的前提下支援 4 個 channel，並滿足 TrustZone 隔離。
- **A**：
  - 分析使用情境，定義 Secure/Non-secure channel 與 key slot 屬性；
  - 設計 channel 仲裁與 context 切換清除機制；
  - 修改 DMA 讓 AxPROT 由 channel 屬性決定；
  - 和驗證一起定義 formal 安全 property，找到 2 個權限 bug；
  - 時序收斂時把 ○○ 路徑切管線。
- **R**：吞吐量提升 ○○%、軟體延遲降低 ○○、通過 ○○ 認證、零矽後 bug。

追問準備：
- 為什麼選這個架構而不是其他方案？
- 最大的技術困難是什麼？
- 如果重來會怎麼改進？
`);

Q('beh', 3, 2, '你遇過最難的 bug 是什麼？你怎麼找到並解決它？', String.raw`
= 好的回答展現**系統化除錯能力**：**現象 → 重現 → 縮小範圍 → 假設與驗證 → 根因 → 修正 → 預防（流程改善）**。選一個**有技術深度、最後找到根因、並帶來改善**的案例，避免「最後不知道為什麼就好了」。

範本骨架（舉例類型）：
- **現象**：FPGA 上 AES-GCM 每幾千萬筆偶發一次 tag 錯誤，模擬從未出現。
- **重現**：固定資料與 key 仍偶發 → 懷疑和時序/CDC 有關；改變 bus clock 與 crypto clock 的頻率比例後發生率改變。
- **縮小範圍**：加入 debug 計數器與 ILA，發現錯誤時 GHASH 的 AAD 長度暫存器值異常。
- **根因**：長度設定暫存器從 bus clock 域直接被 crypto clock 域使用（假設為準靜態），但軟體在前一筆運算結束前就寫入下一筆的設定，形成 CDC 問題。
- **修正**：改為 shadow register + handshake，在每筆開始時同步載入；加 SVA 檢查「busy 時不得改變」。
- **預防**：把該模式加入 CDC 工具規則與 waiver review checklist，並新增隨機時脈比例的模擬。

> 準備 2 個案例：一個 RTL/功能類、一個時序/CDC/矽後類。
`);

Q('beh', 2, 1, '你如何和驗證、後端、軟體團隊合作？遇過意見衝突嗎？', String.raw`
= 強調**以規格與數據溝通**、**主動提供資訊**、**早期介入**，並舉例說明**一次衝突如何解決**（重點是過程與結果，不批評他人）。

可以提到的做法：
- **驗證**：一起 review 規格與驗證計畫；bug 討論以規格為準；自己寫 assertion 協助。
- **後端**：提供清楚的 SDC 與時序例外說明；時序困難時從 RTL 端主動改善，而不是全部丟給後端。
- **軟體**：提供 programming guide、暫存器說明與範例程式；了解 driver 使用方式，避免設計出難用的介面。

衝突範例骨架：
- 狀況：後端認為某條路徑無法在目標頻率收斂，要求降頻；產品需求不能降頻。
- 做法：一起分析關鍵路徑，我提出在 RTL 插一級管線的方案，評估對延遲與功能的影響，和架構師確認可接受。
- 結果：一週內收斂，頻率維持。
- 學到：問題要用資料溝通，並提出可行方案而不只是陳述困難。
`);

Q('beh', 2, 2, 'Tape-out 前一週發現一個 bug，你會怎麼處理？', String.raw`
= 步驟：**評估嚴重度與影響範圍 → 確認根因與修正方案 → 評估修改風險（功能、時序、時程）→ 和主管/專案團隊溝通決策（修、不修用軟體繞過、或 ECO）→ 修改後完整驗證（相關 regression、LEC、STA）→ 文件記錄**。

決策考量：
| 選項 | 適用情況 |
| 立即修正（RTL → 重跑流程或 ECO） | 嚴重功能/安全 bug、修改範圍小、時間允許 |
| Metal ECO（tape-out 後） | 底層已固定，可用 spare cells |
| 軟體 workaround | bug 有安全的繞過方式（例如限制使用某模式），並記錄在 errata |
| 延後 tape-out | 安全或核心功能 bug，無法繞過 |

重點：
- **安全相關 bug 通常不能只靠軟體繞過**（攻擊者不會遵守軟體限制）。
- 修改後的驗證不能省略，否則可能引入新 bug。
- 透明溝通，讓決策者有足夠資訊。

> 面試官在看你的判斷力、溝通與風險管理，而不只是技術。
`);

Q('beh', 3, 1, '為什麼想換工作？為什麼選擇我們公司？', String.raw`
= **正面、往前看**：說明你想追求的成長（技術深度、產品範圍、影響力），**不批評前公司**；再把你的經驗和**對方公司的產品、技術方向**具體連結。事前研究公司產品、近期新聞、職缺描述。

回答結構：
1. **肯定過去**：「在目前公司 5 年，我從 IP 設計做到參與 SoC 安全架構，學到很多。」
2. **想要的成長**：「我希望能接觸更完整的安全子系統 / 更先進的製程 / PQC 等新技術 / 更大的系統層級責任。」
3. **連結對方**：「貴公司在 ○○（例如車用安全晶片、資料中心 RoT、手機 SoC）的產品，正好需要 ○○ 能力，我在 ○○ 的經驗可以直接貢獻。」

避免：
- 只談薪資、抱怨主管或加班、說不出對公司的了解。
`);

Q('beh', 2, 1, '你的缺點或需要改進的地方是什麼？', String.raw`
= 選一個**真實但不影響核心職能**的缺點，並說明**你已經採取的改善行動與成效**。避免假缺點（「我太追求完美」）或致命缺點（「我不太會寫 RTL」）。

範例方向：
- **過去較少主導跨部門溝通** → 主動爭取主持設計 review、練習用數據與圖表溝通，現在能帶領 IP 整合會議。
- **對後端流程了解不夠深** → 自學 STA 與 P&R 基礎、和後端工程師定期討論，現在能在 RTL 階段預先避免時序問題。
- **文件撰寫習慣** → 建立模板與 checklist，每個功能完成就同步更新文件。

結構：「缺點 → 意識到的契機 → 改善行動 → 目前成果」。
`);

Q('beh', 2, 1, '你如何學習新技術？例如後量子密碼（PQC）。', String.raw`
= 展現**有方法的自學能力**：**從標準與原始文件開始（例如 FIPS 203/204/205）→ 參考實作（C 參考碼、開源硬體）→ 動手做小專案（例如實作 NTT 模組或模型）→ 跟進研究論文與研討會（CHES、TCHES）→ 與同事分享或寫筆記**。

範例回答：
「以 PQC 為例：
1. 先讀 NIST FIPS 203（ML-KEM）、204（ML-DSA）了解演算法與參數；
2. 用 Python 實作 NTT 與 Kyber 的 KeyGen/Encaps/Decaps，確認對演算法的理解；
3. 研究開源硬體實作與論文，了解 NTT 架構、Keccak 瓶頸、masking 成本；
4. 在 FPGA 上實作一個小型 NTT 單元，估算面積與吞吐量；
5. 在團隊內部分享，討論未來 crypto engine 支援 PQC 的架構選項。」

> 能展示自己做的學習專案（例如個人網站、GitHub）會很加分。
`);

Q('beh', 2, 2, '你有帶新人或領導專案的經驗嗎？', String.raw`
= 即使沒有正式主管頭銜，也可以談**技術領導（technical leadership）**：帶新人、負責子系統、主導設計 review、制定 coding guideline、協調跨團隊問題。用 STAR 說明**你如何讓別人或團隊變好**。

可以提到：
- **帶新人**：準備 onboarding 文件與練習（例如從 APB 暫存器模組開始）、code review 時解釋原因而不只指出錯誤、逐步給更大的任務。
- **技術主導**：負責 crypto engine 的某個子模組，定義介面與時程，協調 2~3 位工程師。
- **流程改善**：引入 lint/CDC 自動化、建立 SVA library、整理常見 bug 檢查表。

範例結果：
- 新人在 ○ 個月內能獨立負責模組。
- 導入 CDC checklist 後，矽後 CDC 相關問題歸零。
`);

Q('beh', 3, 1, '面試最後，你會反問面試官什麼問題？', String.raw`
= 反問是**展現興趣與判斷工作適合度**的機會。問**團隊、技術、產品、成長**相關的具體問題，避免一開始就問薪資福利或可在官網查到的資訊。

好的問題：
- 這個職位目前團隊負責哪些 IP / 子系統？規模多大？
- 團隊目前最大的技術挑戰是什麼？（例如 PQC、側通道認證、先進製程時序）
- 設計與驗證、後端的分工方式？設計工程師是否參與 formal / 時序收斂？
- 產品需要通過哪些安全認證（FIPS 140-3、CC、PSA）？
- 新進工程師前 3~6 個月的期待是什麼？
- 團隊如何評估與培養工程師的成長（技術路線 vs 管理路線）？
- 這次面試中，您覺得我還有哪些地方需要補充說明？

> 最後一題可以讓你有機會補強表現不好的部分。
`);
})();
// ================= 數位 IC 面試題庫：經典電路題（level/pulse、仲裁器、奇偶校驗、line buffer、邊緣/序列檢測、SRAM、LFSR） =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------- Level ↔ Pulse ----------
Q('ckt', 3, 1, 'Level 轉 pulse：輸入是一個持續多拍的準位訊號，如何產生只有一拍的脈衝？', String.raw`
= 用一個 FF 存前一拍的值，做**邊沿偵測**：上升沿脈衝 «pulse = level & ~level_d»。不論 level 維持多少拍，輸出都只有在它由 0 變 1 的那一拍為 1。若要在下降沿或任一邊沿產生脈衝，改成 «~level & level_d» 或 «level ^ level_d»。

注意：
- level 若來自**別的時脈域或晶片外部（按鍵、GPIO）**，要**先過 2-FF 同步器**，再用同步後的第二、第三級做比較，否則亞穩態會造成多個或錯誤的脈衝。
- 按鍵類機械訊號還有彈跳（bounce），要先做 debounce（見毛刺濾除題）。
- 輸出是同步於本時脈的一拍脈衝，可直接當 enable 或 start。
`, String.raw`
module lvl2pulse (input clk, rst_n, level, output pulse);
  reg level_d;
  always @(posedge clk or negedge rst_n)
    if (!rst_n) level_d <= 1'b0;
    else        level_d <= level;
  assign pulse = level & ~level_d;      // 上升沿一拍脈衝
endmodule
`);

Q('ckt', 3, 1, 'Pulse 轉 level：輸入是一拍的脈衝，如何轉成持續的準位？', String.raw`
= 兩種常見語意：**(1) Toggle**：每來一個脈衝輸出翻轉一次（«lvl <= lvl ^ pulse»），常用於跨時脈傳事件；**(2) Set / Clear（sticky）**：脈衝把輸出設為 1，直到另一個 clear 訊號（例如軟體寫 1 清除、或對方回 ack）才清為 0，常用於中斷狀態、busy 旗標。

選擇：
| 方式 | 用途 | 注意 |
| Toggle | 跨時脈傳事件（toggle synchronizer） | 接收端用 XOR 邊沿偵測還原脈衝 |
| Set/Clear | 中斷 raw status、handshake 的 req | 同時 set 和 clear 時誰優先要定義（通常 set 優先，避免漏事件） |
| 計數展寬 | 把脈衝延長成固定 N 拍 | 見脈衝展寬題 |
`, String.raw`
// (1) Toggle
always @(posedge clk or negedge rst_n)
  if (!rst_n) tog <= 1'b0;
  else if (pulse) tog <= ~tog;

// (2) Set / Clear，set 優先
always @(posedge clk or negedge rst_n)
  if (!rst_n)     flag <= 1'b0;
  else if (pulse) flag <= 1'b1;
  else if (clr)   flag <= 1'b0;
`);

Q('ckt', 2, 2, '在 clkA 的單拍脈衝要變成 clkB 的準位（或 clkB 的單拍脈衝），完整電路怎麼設計？', String.raw`
= 標準組合是 **pulse → level（toggle，在 clkA）→ 2-FF 同步（到 clkB）→ level → pulse（XOR 邊沿偵測，在 clkB）**。如果 clkB 需要的是「持續準位直到處理完」，則在 clkB 端再用 set/clear 暫存器保持，處理完清除；若需要告知來源端已收到，加上 ack 回傳就成為 handshake。

步驟：
1. clkA：«tog_a <= tog_a ^ pulse_a»（脈衝變成準位變化，不怕 clkB 太慢漏掉）。
2. clkB：«s1 <= tog_a; s2 <= s1; s3 <= s2;»。
3. clkB：«pulse_b = s2 ^ s3»（每次 toggle 產生一拍）。
4. 需要準位：«if (pulse_b) lvl_b <= 1; else if (done_b) lvl_b <= 0;»。

限制：
- 兩個脈衝間隔要大於「clkB 同步 + 偵測」所需時間，約 2～3 個 clkB 週期 + 1 個 clkA 週期；更密集要用 handshake（帶 busy）或 AFIFO / 計數器。
`, String.raw`
// clkA 域
always @(posedge clk_a or negedge rst_a_n) if (!rst_a_n) tog <= 0; else if (pulse_a) tog <= ~tog;
// clkB 域
always @(posedge clk_b or negedge rst_b_n)
  if (!rst_b_n) {s3, s2, s1} <= 3'b0; else {s3, s2, s1} <= {s2, s1, tog};
assign pulse_b = s2 ^ s3;
always @(posedge clk_b or negedge rst_b_n)
  if (!rst_b_n) lvl_b <= 1'b0; else if (pulse_b) lvl_b <= 1'b1; else if (done_b) lvl_b <= 1'b0;
`);

Q('ckt', 2, 1, '如何把一個一拍的脈衝展寬成 N 拍（pulse stretching）？', String.raw`
= 用**計數器**：脈衝到來時把計數器載入 N（或歸零開始計數），計數未結束前輸出維持 1。也可以用 **N 級 shift register 的 OR**（N 小時簡單）。常用於**快時脈到慢時脈的單 bit 訊號**，讓脈衝寬度至少涵蓋慢時脈 1.5～2 個週期，或用來驅動需要最小脈寬的外部元件。

注意：
- 展寬期間若再來一個脈衝，要定義行為（重新計數或忽略）。
- 跨時脈時，展寬後的寬度要以**目的時脈最慢情況**計算；但頻率比不固定時，toggle 或 handshake 更可靠。
`, String.raw`
module pulse_stretch #(parameter N = 4) (input clk, rst_n, pin, output pout);
  reg [$clog2(N+1)-1:0] cnt;
  always @(posedge clk or negedge rst_n)
    if (!rst_n)       cnt <= 0;
    else if (pin)     cnt <= N;          // 重新計數
    else if (cnt != 0) cnt <= cnt - 1;
  assign pout = (cnt != 0);              // pin 後下一拍起維持 N 拍
endmodule
`);

Q('ckt', 2, 1, '雙邊沿偵測和輸入毛刺濾除（debounce / glitch filter）怎麼設計？', String.raw`
= **雙邊沿偵測**：«edge = s2 ^ s3»（同步後兩級比較），上升或下降都產生一拍脈衝。**毛刺濾除**：輸入必須**連續穩定 N 拍**才承認改變，常見做法是**計數器（輸入與目前輸出不同就計數，達到 N 才更新輸出，中途變回就歸零）**，或用 N 級 shift register 判斷「全 1 才輸出 1、全 0 才輸出 0」。

應用：
- 按鍵（彈跳時間約數 ms，用慢時脈或大計數器）。
- 外部感測器、tamper 偵測輸入（避免雜訊誤觸發 key 清除，但濾波時間也不能長到讓攻擊者有時間）。
`, String.raw`
module debounce #(parameter N = 16) (input clk, rst_n, din_async, output reg dout);
  reg s1, s2;
  reg [$clog2(N)-1:0] cnt;
  always @(posedge clk or negedge rst_n)
    if (!rst_n) {s2, s1} <= 2'b0; else {s2, s1} <= {s1, din_async};   // 先同步
  always @(posedge clk or negedge rst_n)
    if (!rst_n) begin cnt <= 0; dout <= 1'b0; end
    else if (s2 == dout) cnt <= 0;
    else if (cnt == N-1) begin dout <= s2; cnt <= 0; end            // 連續 N 拍不同才翻轉
    else cnt <= cnt + 1;
endmodule
`);

// ---------- 仲裁器 Arbiter ----------
Q('ckt', 3, 1, '請設計一個固定優先權仲裁器（fixed priority arbiter）。', String.raw`
= 固定優先權：**bit 0（或指定的一端）優先權最高**，grant 給「最低位的有效 request」。最簡潔的寫法是**二補數技巧 «gnt = req & (~req + 1)»**，取出最低位的 1；也可以用 for 迴圈或 casez。輸出為 one-hot。

說明：
- «~req + 1» 等於 «-req»，和 req AND 之後只保留最低位的 1。
- 例：req = 4'b0110 → -req = 4'b1010 → AND = 4'b0010（grant bit1）。
- 優點：電路簡單、延遲低；缺點：**低優先的 requester 可能永遠拿不到（starvation）**。

若要 bit N-1 最高優先：先把 req 反轉位元順序，或用 for 迴圈從高位找。
`, String.raw`
module fixed_arb #(parameter N = 4) (input [N-1:0] req, output [N-1:0] gnt);
  assign gnt = req & (~req + 1'b1);     // bit0 最高優先
endmodule

// for 迴圈寫法（bit0 最高優先）
always @* begin
  gnt = '0;
  for (int i = N-1; i >= 0; i--) if (req[i]) begin gnt = '0; gnt[i] = 1'b1; end   // 最後覆蓋的是最低位
end
`);

Q('ckt', 2, 3, '什麼是 matrix arbiter？如何實作「最近最少被授權（LRU）」的公平仲裁？', String.raw`
= Matrix arbiter 用一個 **N×N 的優先權矩陣 W**：«W[i][j] = 1» 表示 i 的優先權高於 j。requester i 被授權的條件是「**沒有任何比它優先的 j 也在 request**」。i 被授權後，**把第 i 列清 0、第 i 行設 1**，讓 i 變成最低優先 → 實現 **LRU（least recently granted）**。只需要存上三角 N(N−1)/2 個 bit。

特性：
- 比 round-robin 更「公平」：優先權依實際被授權的歷史排序。
- 組合邏輯為一層 AND/OR，延遲小，適合 N 不大（≤ 8~16）。
- N 大時 bit 數 O(N²)，面積增加。
`, String.raw`
module matrix_arb #(parameter N = 4) (
  input clk, rst_n, input [N-1:0] req, output reg [N-1:0] gnt);
  reg [N-1:0] w [0:N-1];                 // w[i][j]=1：i 優先於 j
  integer i, j;
  always @* begin
    for (i = 0; i < N; i = i + 1) begin
      gnt[i] = req[i];
      for (j = 0; j < N; j = j + 1)
        if (j != i && req[j] && w[j][i]) gnt[i] = 1'b0;   // 有更優先者在 request
    end
  end
  always @(posedge clk or negedge rst_n)
    if (!rst_n) begin
      for (i = 0; i < N; i = i + 1) for (j = 0; j < N; j = j + 1) w[i][j] <= (i < j);  // 初始：編號小者優先
    end else if (|gnt) begin
      for (i = 0; i < N; i = i + 1)
        if (gnt[i]) for (j = 0; j < N; j = j + 1) if (j != i) begin
          w[i][j] <= 1'b0;               // 被授權者變最低優先
          w[j][i] <= 1'b1;
        end
    end
endmodule
`);

Q('ckt', 2, 3, '什麼是 weighted round-robin（WRR）仲裁？怎麼實作？', String.raw`
= WRR 讓不同 requester 依**權重**分配頻寬：例如權重 4:2:1，代表一輪中 A 最多連續得到 4 次、B 2 次、C 1 次。常見實作：**每個 requester 有一個 credit 計數器**，被授權就扣 1，**用完 credit 就把輪轉指標移到下一個**；所有有 request 者的 credit 都用完（或一輪結束）時重新載入權重。

變形：
- **Deficit round-robin（DRR）**：以「位元組數」計 credit，適合不同長度的封包。
- **Interleaved WRR**：把權重分散在一輪內交錯，避免某個 requester 一次佔太久（降低其他人的延遲抖動）。
- **QoS 仲裁**：AXI 的 AxQOS 搭配 WRR 或嚴格優先 + 老化（aging）防止飢餓。

設計要點：
- 沒有 request 的 requester 不應保留 credit 導致頻寬浪費（work-conserving）。
- 權重通常是可程式的暫存器（例如給 Secure channel 較高權重）。
`);

Q('ckt', 2, 2, '仲裁器設計要考慮哪些問題？什麼是 starvation、lock、grant 保持？', String.raw`
= 主要考量：**公平性與飢餓（starvation）**、**延遲（組合路徑長度）**、**grant 是否需要在整個交易期間保持（lock）**、**仲裁時機（每拍 vs 交易結束）**、**優先權可程式化**、**work-conserving（有人要就不能閒置）**。

說明：
- **Starvation**：固定優先時低優先者可能永遠得不到 → 用 round-robin、matrix、或「老化（aging）」：等太久的 request 優先權逐漸提高。
- **Lock / hold**：匯流排 burst 傳輸中不能換 master，grant 要一直保持到交易結束（例如 «last» 訊號或計數器）才重新仲裁。
- **何時更新優先權**：round-robin 指標通常在「交易完成」時更新，而不是 grant 發出時，避免 grant 了但沒真的傳輸。
- **時序**：N 大時 grant 路徑長，可用 **兩級仲裁（分組）** 或 **暫存 grant**（多一拍延遲）。
- **安全**：Secure 與 Non-secure requester 共用資源時，仲裁不能讓 NS 阻斷 Secure（DoS），也要注意仲裁延遲可能成為 timing side channel。
`);

// ---------- 奇偶校驗 ----------
Q('ckt', 3, 1, '奇偶校驗（parity）是什麼？如何產生與檢查？奇校驗和偶校驗差在哪？', String.raw`
= Parity 在資料後面加 1 個 bit，讓**整體 1 的個數**為偶數（**偶校驗 even parity**）或奇數（**奇校驗 odd parity**）。產生只需要 **XOR reduction**：偶校驗 «p = ^data»，奇校驗 «p = ~^data»。檢查時把資料與 parity 一起 XOR：偶校驗正確時結果為 0、奇校驗正確時結果為 1，否則表示有錯。

例子（8-bit 資料 1011_0010，有 4 個 1）：
- 偶校驗 p = 0（總共 4 個 1，偶數）。
- 奇校驗 p = 1（總共 5 個 1，奇數）。

奇校驗的好處：
- **全 0 的資料加上 parity 不會是全 0**，可以偵測「整條線卡在 0 / 斷線」的情況。

硬體：
- XOR 樹深度 log2(N)，32-bit 只需約 5 級 XOR。
`, String.raw`
assign par_even = ^data;          // 偶校驗：產生的 parity bit
assign par_odd  = ~^data;         // 奇校驗
// 檢查
assign err_even = ^{data, par_even};        // 1 = 錯誤
assign err_odd  = ~(^{data, par_odd});      // 1 = 錯誤
// 每個 byte 一個 parity（32-bit → 4 bit）
genvar i;
generate for (i = 0; i < 4; i = i + 1) begin : g_bp
  assign bpar[i] = ^data[i*8 +: 8];
end endgenerate
`);

Q('ckt', 2, 2, 'Parity 能偵測幾個 bit 的錯誤？和 ECC 相比如何選擇？', String.raw`
= 單一 parity bit **只能偵測奇數個 bit 錯誤**（1、3、5…），**偶數個 bit 同時錯就偵測不到**，而且**無法知道哪個 bit 錯、不能修正**。**ECC（SECDED）**多花幾個 bit，可以**修正 1 bit、偵測 2 bit**。

選擇：
| 需求 | 選擇 |
| 低成本、只需偵測（可重新讀取或重傳） | Parity（例如 cache tag、bus、暫存器） |
| 需要自動修正軟錯誤 | ECC（SRAM、DRAM、OTP） |
| 多 bit 錯誤常見（相鄰 bit 同時翻轉） | 交錯（interleave）parity / ECC，或 byte parity |

延伸：
- **Byte parity**（每 8 bit 一個 parity）可以偵測不同 byte 中各一個 bit 的錯誤，也方便配合 byte write。
- 記憶體中相鄰 bit 被同一粒子打中會同時翻轉 → 實體上把同一 ECC word 的 bit 交錯擺放。
`);

Q('ckt', 1, 2, 'Parity 在匯流排、記憶體與安全設計中有哪些應用？', String.raw`
= 應用：**匯流排完整性**（AMBA 5 的 parity 訊號用於功能安全，偵測傳輸中的 bit 翻轉）、**記憶體與 cache 的錯誤偵測**、**UART 等序列傳輸**、**暫存器保護**（關鍵設定暫存器加 parity，被改變就警報）、**故障注入偵測**（加解密 datapath 的 parity 預測：AES 每個 byte 的 parity 可以在運算中預測並比對）。

安全設計中的注意：
- parity 是**線性**的，攻擊者若能精準翻轉**偶數個 bit**就能繞過，所以高安全等級會用更強的編碼或冗餘。
- parity 錯誤要觸發安全反應（例如清除 key、鎖定），而不是只記錄。
- 功能安全（ISO 26262）中，parity/ECC 錯誤會回報給 safety manager 以達成 ASIL 要求的診斷覆蓋率。
`);

// ---------- Line buffer ----------
Q('ckt', 3, 2, '什麼是 line buffer？在影像處理中如何用它產生 3×3 視窗？', String.raw`
= 影像以**逐行掃描（raster scan）**的方式一個像素一個像素輸入，但 3×3 濾波（例如 Sobel、高斯模糊、中值濾波）需要**上下三行同一位置附近的像素**。**Line buffer 把前幾行的像素暫存起來（每行一個 buffer，深度 = 影像寬度）**，配合一個 **3×3 的暫存器視窗（window register）**，每來一個新像素就能輸出一組 3×3 像素，達到**每拍處理一個像素**而不需要存整張影像。

結構（3×3 需要 2 條 line buffer）：
- 新像素 p 進來時，line buffer 0 輸出「上一行同一列」的像素，line buffer 1 輸出「上上行同一列」的像素。
- 這三個值（上上行、上一行、本行）同時移入 3×3 視窗的最右一欄，視窗整體左移一欄。
- 同時把 p 寫入 line buffer 0、把 line buffer 0 讀出的值寫入 line buffer 1（行往上推）。

記憶體需求：
- K×K 視窗需要 **(K−1) 條 line buffer**，每條 **W × 像素位寬**。例如 1920 寬、8-bit、3×3 → 2 × 1920 × 8 = 約 30 Kbit。
- 遠小於整張影像（1920×1080×8 ≈ 16 Mbit）。

邊界處理：
- 影像最上/下兩行、最左/右兩列的視窗不完整 → 補 0、複製邊界像素（replicate）或鏡像（mirror），需要額外控制邏輯與行列計數器。
`, String.raw`
// 3x3 視窗產生器（W = 影像寬度，像素 8-bit），line buffer 用單埠 RAM 以「先讀後寫」實作
module win3x3 #(parameter W = 640) (
  input            clk, rst_n, vin,
  input      [7:0] pin,
  output reg [7:0] w00, w01, w02, w10, w11, w12, w20, w21, w22,   // w2x = 最新一行
  output reg       vout
);
  reg [7:0] lb0 [0:W-1], lb1 [0:W-1];
  reg [$clog2(W)-1:0] col;
  wire [7:0] up1 = lb0[col];          // 上一行同一列
  wire [7:0] up2 = lb1[col];          // 上上行同一列
  always @(posedge clk or negedge rst_n)
    if (!rst_n) begin col <= 0; vout <= 0; end
    else begin
      vout <= vin;
      if (vin) begin
        lb0[col] <= pin;  lb1[col] <= up1;            // 行往上推
        col <= (col == W-1) ? 0 : col + 1;
        {w00, w01, w02} <= {w01, w02, up2};           // 視窗左移，新的一欄從右邊進來
        {w10, w11, w12} <= {w11, w12, up1};
        {w20, w21, w22} <= {w21, w22, pin};
      end
    end
endmodule
`);

Q('ckt', 2, 2, 'Line buffer 要用 shift register 還是 SRAM 實作？還有哪些設計考量？', String.raw`
= **影像寬度小**（例如 < 64）可以用 shift register；**寬度大**（640～4K）一定用 **SRAM**，以**環形位址（circular buffer）**存取：同一個位址「先讀出舊值、再寫入新值」。考量點：**讀寫同時發生（需要 1R1W 或用 2 個單埠 RAM 輪流/寬度加倍）**、**SRAM 讀延遲對齊**、**多條 line buffer 可合併成一個寬 SRAM**、**邊界處理**、**多像素並行（每拍 2/4 個像素）**。

細節：
- **讀寫衝突**：每拍要讀 1 次、寫 1 次同一位址 → 用 two-port SRAM，或把資料寬度加倍、每兩拍讀寫一次（2 個像素打包）來用單埠 SRAM。
- **合併**：K−1 條 line buffer 共用位址，可以把它們的資料拼成一個寬 word 放在同一個 SRAM（省 SRAM 週邊電路面積）。
- **延遲**：SRAM 讀出晚一拍，視窗暫存器要對齊延遲（pin 也延遲一拍）。
- **吞吐**：4K@60fps 約 500M 像素/秒，常需要每拍處理 2～4 像素 → line buffer 寬度與視窗電路都要平行化。
- **省 SRAM**：只存需要的位元（例如 Bayer raw 10-bit），或對 line buffer 做壓縮。

> 面試延伸：「如果要做 5×5 濾波需要幾條 line buffer？」→ 4 條。
`);

// ---------- 序列檢測、邊緣檢測（補充） ----------
Q('ckt', 2, 2, '序列檢測：偵測「10010」，分別說明可重疊與不可重疊的狀態轉移有何不同。', String.raw`
= 用 FSM 記錄已比對的前綴長度：S0（無）、S1「1」、S2「10」、S3「100」、S4「1001」。在 S4 收到 0 時偵測成功。**可重疊**：成功後跳到「10010」最長的「後綴＝前綴」狀態，也就是「10」對應的 **S2**；**不可重疊**：成功後回到 **S0** 重新開始。

狀態轉移（可重疊，Mealy 輸出）：
| 狀態 | in=0 | in=1 |
| S0 | S0 | S1 |
| S1「1」 | S2 | S1 |
| S2「10」 | S3 | S1 |
| S3「100」 | S0 | S4 |
| S4「1001」 | **S2，輸出 1** | S1 |

推導技巧（KMP 失敗函數概念）：
- 失配時，跳到「目前已讀序列的最長後綴，同時也是目標序列前綴」的狀態。例如 S2「10」收到 1 → 「101」的最長可用後綴是「1」→ S1。
- S3「100」收到 0 → 「1000」沒有可用前綴 → S0。

另一種寫法：**5-bit shift register 比較** «found = (sh == 5'b10010)»，天然是可重疊的；不可重疊則在偵測後清空 shift register（或加計數器）。
`, String.raw`
// shift register 版（可重疊）
always @(posedge clk or negedge rst_n)
  if (!rst_n) sh <= 5'b0; else sh <= {sh[3:0], din};
assign found = (sh == 5'b10010);

// 不可重疊：偵測到後清除
always @(posedge clk or negedge rst_n)
  if (!rst_n) sh <= 5'b0;
  else        sh <= found_r ? {4'b0, din} : {sh[3:0], din};
`);

Q('ckt', 2, 2, '用 FSM 寫序列檢測和用 shift register 寫，各有什麼優缺點？', String.raw`
= **Shift register**：直觀、天然支援可重疊、改目標序列只要改比較常數；但需要 **N 個 FF**（N = 序列長度），長序列或需要「可程式序列」時很方便。**FSM**：狀態數 ≈ 序列長度 + 1，但只需要 **log2(狀態數) 個 FF**，長序列時 FF 較少；狀態轉移要正確推導（失配跳轉容易寫錯）。

比較：
| 項目 | Shift register | FSM |
| FF 數 | N | log2(N+1) |
| 正確性 | 容易 | 失配轉移易錯 |
| 可程式序列 | 容易（比較暫存器） | 難 |
| 擴充（多序列） | 多個比較器 | 狀態機變複雜 |
| 典型用途 | 短序列、同步字偵測（sync word） | 面試題、協定狀態機 |

> 面試時兩種都寫出來，並說明可重疊/不可重疊的差別，最能展現完整度。
`);

// ---------- SRAM ----------
Q('ckt', 2, 2, 'SRAM 6T 單元的結構與讀寫原理是什麼？', String.raw`
= 6T SRAM cell = **兩個交叉耦合的反相器（4 個電晶體，形成雙穩態儲存 Q 與 QB）**+ **兩個存取電晶體（access transistor，由 word line 控制）**連到 **bit line（BL）與 BLB**。**讀**：先把 BL/BLB 預充到高電位，打開 word line，存 0 的一側會把對應 bit line 放電，**sense amplifier** 偵測 BL 與 BLB 的微小電壓差並放大。**寫**：write driver 把 BL/BLB 強制驅動成目標值，打開 word line 後覆蓋 cell 內原本的狀態。

設計考量：
- **Read stability（SNM）**：讀取時不能把 cell 翻轉（pull-down 要比 access 強）。
- **Writability**：寫入時 access 要能壓過 pull-up。
- 先進製程用輔助電路（read/write assist）、8T cell（讀寫分離）提升低電壓操作。
- **漏電**：大量 cell 的漏電是 SRAM 靜態功耗主因 → retention 降壓、shutdown。

數位設計者需要知道的：
- SRAM 由 memory compiler 產生，讀取有固定延遲（通常 1 拍），有 CEN、WEN、bit write mask、低功耗腳位、測試腳位（BIST、redundancy）。
`);

Q('ckt', 2, 1, 'SRAM、register file、DRAM、ROM 有什麼差別？設計中怎麼選？', String.raw`
= **SRAM**：6T cell、速度快、不需要刷新、密度中等，用於 cache、片上緩衝。**Register file（FF/latch 陣列或多埠 SRAM）**：多讀寫埠、延遲最低、面積最大，用於 CPU 暫存器、小容量多埠存取。**DRAM**：1T1C、密度最高、需要刷新、存取延遲長，通常在晶片外（DDR/LPDDR/HBM）。**ROM**：唯讀，用於 BootROM、查表。

選擇（容量 × 埠數 × 延遲）：
| 需求 | 選擇 |
| 幾十～幾百 bit、多埠、要立即讀出 | FF 陣列 |
| KB～MB、1~2 埠 | SRAM macro |
| GB 級 | 外部 DRAM |
| 固定內容（開機程式、S-box 可用邏輯取代） | ROM |

安全面：
- 金鑰傾向存在 FF（可立即清除、不受 SRAM 資料殘留影響）。
- BootROM 程式碼是信任根，內容不可修改，但 bug 也無法修補。
`);

Q('ckt', 2, 2, '什麼是 ping-pong buffer（乒乓緩衝）？如何用兩塊 SRAM 實作？', String.raw`
= Ping-pong buffer 用**兩塊（或兩半）記憶體輪流使用**：一塊被**寫入（生產者填資料）**的同時，另一塊被**讀出（消費者處理資料）**；兩邊都完成後**交換角色**。可以讓生產與消費**同時進行**，常用於**影像一個 frame/區塊的處理、DMA 雙緩衝、加解密 block 的輸入輸出緩衝**。

控制：
- 一個 «sel» 位元決定哪塊給寫端、哪塊給讀端。
- 寫端填滿（buf_full）且讀端處理完（buf_done）時翻轉 sel。
- 若一端比較快，需要等待另一端（或用三塊緩衝 triple buffering 進一步解耦）。

比較 FIFO：
- FIFO 以「筆」為單位連續流動；ping-pong 以「整塊」為單位交換，適合需要**隨機存取一整塊資料**（例如轉置、重排、整個 block 的 hash padding）的處理。
`, String.raw`
// 簡化的乒乓控制
always @(posedge clk or negedge rst_n)
  if (!rst_n) sel <= 1'b0;
  else if (wr_block_done && rd_block_done) sel <= ~sel;   // 兩邊都完成才交換
assign ram0_we = wr_en & (sel == 1'b0);
assign ram1_we = wr_en & (sel == 1'b1);
assign rdata   = (sel == 1'b0) ? ram1_q : ram0_q;         // 讀另一塊
`);

// ---------- LFSR ----------
Q('ckt', 3, 2, 'LFSR（線性回授移位暫存器）的原理是什麼？Fibonacci 和 Galois 架構有什麼差別？如何得到最大長度序列？', String.raw`
= LFSR 由 **N 個 FF 的移位暫存器 + XOR 回授**組成，回授的 tap 位置由**特徵多項式**決定。若多項式是 **本原多項式（primitive polynomial）**，LFSR 會走過所有 **2^N − 1 個非零狀態**才重複（**最大長度序列 m-sequence**）。**全 0 是鎖死狀態**（XOR 型），所以 seed 不能為 0。

兩種架構：
| 項目 | Fibonacci（外部 XOR） | Galois（內部 XOR） |
| 結構 | 多個 tap XOR 後送回輸入端 | 輸出 bit 回授到多個位置分別 XOR |
| 關鍵路徑 | 多輸入 XOR 樹（tap 多時較長） | 每級只有一個 2 輸入 XOR，速度快 |
| 序列 | 兩者可產生相同的 m-sequence（狀態排列不同） | |

常用多項式（PRBS 標準）：
| 名稱 | 多項式 | 週期 |
| PRBS7 | x^7 + x^6 + 1 | 127 |
| PRBS15 | x^15 + x^14 + 1 | 32767 |
| PRBS23 | x^23 + x^18 + 1 | 2^23 − 1 |
| PRBS31 | x^31 + x^28 + 1 | 2^31 − 1 |

統計特性（m-sequence）：
- 一個週期中 1 比 0 多一個（2^(N−1) 個 1、2^(N−1) − 1 個 0）。
- 自相關函數接近理想（只有在對齊時為峰值），所以適合做展頻與測試向量。
`, String.raw`
// PRBS7（x^7 + x^6 + 1），Fibonacci 架構
always @(posedge clk or negedge rst_n)
  if (!rst_n)  prbs <= 7'h7F;                              // 非零 seed
  else if (en) prbs <= {prbs[5:0], prbs[6] ^ prbs[5]};
assign bit_out = prbs[6];

// 同一多項式的 Galois 架構（每級最多一個 XOR）
always @(posedge clk or negedge rst_n)
  if (!rst_n)  g <= 7'h7F;
  else if (en) g <= {g[5:0], 1'b0} ^ (g[6] ? 7'b100_0001 : 7'b0);   // x^6 與 x^0 位置的回授
`);

Q('ckt', 2, 2, 'LFSR 在晶片中有哪些應用？', String.raw`
= 主要應用：**PRBS 測試圖樣（SerDes、高速介面的 BER 測試）**、**擾頻器（scrambler，讓資料有足夠的轉換並平衡直流）**、**BIST（PRPG 產生測試向量、MISR 壓縮輸出簽章）**、**CRC 計算**、**偽亂數（遮罩亂數、dithering、隨機延遲）**、**高速計數器（取代 binary counter）**、**展頻（spread spectrum clocking、CDMA）**。

各應用重點：
| 應用 | 說明 |
| PRBS / BER test | 發送端產生 PRBS7/15/31，接收端用同一 LFSR 自同步並比對，計算誤碼率 |
| Scrambler | PCIe（Gen3 起 x^23 多項式）、USB、Ethernet 64b/66b（x^58 + x^39 + 1 自同步擾頻器） |
| BIST | PRPG 餵 scan chain、MISR 壓縮多條 scan 輸出成簽章 |
| CRC | 本質是以生成多項式為回授的 LFSR，對資料做多項式除法 |
| 計數器 | 只要比較終值，不需要進位鏈，速度快（例如 FIFO 指標、timeout） |
| 側通道防護 | 產生 masking 或隨機延遲用的亂數（由 TRNG 定期 reseed） |

! **LFSR 是線性的，不是密碼學安全的亂數**：只要觀察 2N 個連續輸出 bit，就能用 Berlekamp–Massey 演算法推出多項式與狀態，預測之後所有輸出。金鑰、nonce、ECDSA k 必須用 TRNG + DRBG；masking 用的 PRNG 也要用非線性結構或頻繁 reseed。
`);

Q('ckt', 1, 3, 'LFSR 怎麼產生包含全 0 的 2^N 個狀態？如何快速前進多步或做平行輸出？', String.raw`
= **包含全 0（de Bruijn 序列）**：在 LFSR 的回授中加入一個修正項，當除了某一位以外其餘位元全為 0 時翻轉回授值，就能把「全 0」插入序列中，得到週期 **2^N**（常用於需要完整計數的場合）。**多步前進 / 平行輸出**：LFSR 是線性的，下一狀態 = 轉移矩陣 M × 目前狀態，**前進 k 步就是乘上 M^k**，可以預先算出 XOR 方程式，讓 LFSR **每拍前進 k 步並輸出 k 個 bit**（例如每拍產生 32 bit 的 PRBS 或平行擾頻），作法和平行 CRC 相同（在 always_comb 中用 for 迴圈展開 k 次）。

用途：
- 高速 SerDes：資料路徑 32/64 bit 寬，PRBS 與 scrambler 需要每拍處理整個寬度。
- BIST 中快速跳到某個狀態。

> 平行展開後關鍵路徑是 XOR 樹，k 越大 XOR 深度越深，但仍只有 XOR，時序通常不難。
`, String.raw`
// PRBS7 每拍輸出 8 bit（前進 8 步）
function automatic [6:0] prbs7_step(input [6:0] s);
  prbs7_step = {s[5:0], s[6] ^ s[5]};
endfunction
reg [6:0] s_nx; reg [7:0] o_nx; integer i;
always @* begin                // 組合邏輯展開 8 步
  s_nx = state;
  for (i = 0; i < 8; i = i + 1) begin
    o_nx[7-i] = s_nx[6];       // 依序取出 8 個輸出 bit
    s_nx = prbs7_step(s_nx);
  end
end
always @(posedge clk or negedge rst_n)
  if (!rst_n) begin state <= 7'h7F; dout <= 8'h0; end
  else        begin state <= s_nx;  dout <= o_nx; end
`);
})();
// ================= 數位 IC 面試題庫：SDC 約束教學、AFIFO set_data_check、Ring oscillator / Delay line =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- SDC 教學 ----------------
Q('sdc', 3, 1, 'SDC 是什麼？一份 block-level SDC 的基本骨架長什麼樣子？', String.raw`
= SDC（Synopsys Design Constraints）是用 Tcl 語法描述**時序意圖**的標準格式，合成（DC/Genus）、P&R（ICC2/Innovus）、STA（PrimeTime/Tempus）都讀同一份。一份 block-level SDC 依序包含：**時脈定義 → 產生時脈 → 時脈品質（uncertainty/latency/transition）→ 時脈關係（clock groups）→ I/O 約束 → 環境（driving cell / load）→ 例外（false path / multicycle / max delay）→ 模式（case analysis）→ 設計規則（DRV）**。

撰寫原則：
1. **先時脈，後 I/O，最後例外**：例外越少越好，每條都要有理由（寫註解）。
2. **用具體的物件**：«get_ports»、«get_pins»、«get_cells»，避免萬用字元誤傷。
3. **每個模式一份或用 case analysis 區分**（功能、scan shift、scan capture）。
4. 寫完一定要跑 «check_timing»、«report_clocks»、«report_exceptions» 確認沒有未約束路徑或無效約束。

> 下面是一份常見的範本（單位 ns），面試時能從頭講一遍每一行的意義，就代表 SDC 基本功到位。
`, String.raw`
# ===== 1. 時脈 =====
create_clock -name CLK_SYS -period 2.5 [get_ports clk_sys]          ;# 400 MHz
create_clock -name CLK_CRY -period 2.0 [get_ports clk_crypto]       ;# 500 MHz
create_generated_clock -name CLK_SYS_DIV2 -source [get_ports clk_sys] \
    -divide_by 2 [get_pins u_cg/div2_reg/Q]

# ===== 2. 時脈品質（pre-CTS） =====
set_clock_uncertainty -setup 0.15 [all_clocks]
set_clock_uncertainty -hold  0.05 [all_clocks]
set_clock_transition 0.08 [all_clocks]
set_clock_latency    0.5  [all_clocks]          ;# CTS 前的估計值

# ===== 3. 時脈關係 =====
set_clock_groups -asynchronous -group {CLK_SYS CLK_SYS_DIV2} -group {CLK_CRY}

# ===== 4. I/O =====
set_input_delay  -max 1.0 -clock CLK_SYS [remove_from_collection [all_inputs] [get_ports {clk_* rst_n}]]
set_input_delay  -min 0.2 -clock CLK_SYS [remove_from_collection [all_inputs] [get_ports {clk_* rst_n}]]
set_output_delay -max 1.0 -clock CLK_SYS [all_outputs]
set_output_delay -min 0.0 -clock CLK_SYS [all_outputs]

# ===== 5. 環境 =====
set_driving_cell -lib_cell BUFX4 [remove_from_collection [all_inputs] [get_ports clk_*]]
set_load 0.01 [all_outputs]

# ===== 6. 例外 =====
set_false_path -from [get_ports rst_n]                                  ;# 非同步 reset 由 reset sync 處理
set_multicycle_path 2 -setup -from [get_cells u_cfg/mode_reg*] -to [get_cells u_core/*]
set_multicycle_path 1 -hold  -from [get_cells u_cfg/mode_reg*] -to [get_cells u_core/*]

# ===== 7. 模式 =====
set_case_analysis 0 [get_ports test_mode]

# ===== 8. 設計規則 =====
set_max_transition 0.15 [current_design]
set_max_fanout     32   [current_design]
`);

Q('sdc', 3, 1, 'create_clock 的參數怎麼用？什麼是 virtual clock？', String.raw`
= «create_clock -name 名稱 -period 週期 [-waveform {上升 下降}] 來源物件»。**-period** 是週期；**-waveform** 指定一個週期內上升與下降沿的時間（預設 {0 period/2}，即 50% duty）；來源通常是**輸入 port 或 PLL 輸出 pin**。**Virtual clock** 是**沒有來源物件**的時脈，用來代表**晶片外部元件的時脈**，給 I/O delay 參考，讓 I/O 路徑和內部時脈之間有正確的關係與 uncertainty。

範例：
- 一般：«create_clock -name CLK -period 5 [get_ports clk]»
- 非 50% duty：«create_clock -name CLK -period 10 -waveform {0 4} [get_ports clk]»（高 4 ns、低 6 ns）
- 同一個 port 兩個互斥時脈（clock mux 前的情境）：加 «-add»：«create_clock -name CLK_B -period 8 -add [get_ports clk]»，再用 clock groups 設成互斥。
- Virtual clock：«create_clock -name VCLK_EXT -period 10»（沒有物件）

為什麼要 virtual clock？
- 外部元件的時脈和晶片內部時脈可能有不同的 latency 與 uncertainty；用 virtual clock 做 I/O delay 的參考，內部時脈可以獨立做 CTS（propagated），I/O 預算比較清楚。

! 陷阱：把 create_clock 放在內部 pin（例如除頻器輸出）會讓工具把它當成**新的時脈源**，延遲從那裡重新開始算，失去和來源時脈的相位關係 → 衍生時脈要用 create_generated_clock。
`);

Q('sdc', 3, 2, 'create_generated_clock 怎麼寫？除頻、倍頻、clock mux、gated clock 各怎麼處理？', String.raw`
= «create_generated_clock -name 名稱 -source 主時脈的來源pin -divide_by N | -multiply_by N | -edges {...} 產生點»。**-source 指的是主時脈進入產生電路的 pin（或 port）**，產生點是產生出時脈的 pin（例如除頻 FF 的 Q）。工具據此計算產生時脈的波形與延遲（含 source latency）。

常見情境：
| 情境 | 寫法 |
| 除 2 | «-divide_by 2» |
| PLL 倍頻 | «-multiply_by 4»（PLL 輸出 pin） |
| 非 50% 或奇數除頻 | «-edges {1 3 7}»（以 source 邊沿編號描述上升/下降/上升） |
| 反相時脈 | «-divide_by 1 -invert» |
| clock mux 兩個輸入 | 在 mux 輸出建兩個 generated clock（各自 -master_clock，並 «-add»），再設 «-physically_exclusive» 或 «-logically_exclusive» |
| ICG（clock gating） | **不需要**建 generated clock，時脈會穿過 ICG（工具自動處理） |
| 組合邏輯產生時脈 | «-combinational»（例如 XOR 做的時脈） |

注意：
- 產生點後面若還有 buffer，工具會自動往下傳。
- 用 «report_clocks» 確認波形與 master clock 正確。
`, String.raw`
# 除 3（50% duty，下降沿做的）可以用 -edges 描述：上升=第1個邊、下降=第4個、下一個上升=第7個
create_generated_clock -name CLK_DIV3 -source [get_pins u_div3/clk] \
    -edges {1 4 7} [get_pins u_div3/clk_out]

# clock mux：clk_a / clk_b 選一個
create_generated_clock -name CLK_MUX_A -source [get_pins u_mux/I0] -divide_by 1 \
    -master_clock CLK_A -add [get_pins u_mux/Z]
create_generated_clock -name CLK_MUX_B -source [get_pins u_mux/I1] -divide_by 1 \
    -master_clock CLK_B -add [get_pins u_mux/Z]
set_clock_groups -physically_exclusive -group CLK_MUX_A -group CLK_MUX_B
`);

Q('sdc', 2, 2, 'set_clock_uncertainty、set_clock_latency、set_clock_transition 在 CTS 前後怎麼設？', String.raw`
= **CTS 前（合成/placement）**：時脈還是理想的，要用 **latency** 估計時脈樹延遲、**transition** 估計時脈邊沿斜率、**uncertainty = jitter + 預估 skew + margin**。**CTS 後**：改用 «set_propagated_clock [all_clocks]» 讓工具用真實 clock tree 計算 latency/skew/transition，**uncertainty 只留 jitter + margin**，並移除 latency / transition 的估計值。

指令說明：
- «set_clock_uncertainty -setup 0.15 [get_clocks CLK]»：setup 檢查時扣掉的保守量。
- «set_clock_uncertainty -hold 0.05»：hold 的 margin（不含 cycle jitter）。
- 跨時脈：«set_clock_uncertainty -from CLK_A -to CLK_B 0.2»（同步但不同源的時脈之間）。
- «set_clock_latency -source 0.3»：**source latency**（時脈源到定義點之前，例如 PLL 到晶片內），CTS 後仍保留。
- «set_clock_latency 0.5»：**network latency**（定義點到 FF 的時脈樹），CTS 後由真實值取代。
- «set_clock_transition 0.08»：理想時脈的轉換時間，影響 FF 的 clk-to-q 與 setup/hold 查表。

> 面試追問：「為什麼 CTS 前 hold 通常不修？」→ 因為理想時脈下 skew 不準，修了也可能白修，CTS 後再修比較有效。
`);

Q('sdc', 3, 2, 'set_input_delay / set_output_delay 怎麼計算？-max、-min、-clock_fall、-add_delay 的用途？', String.raw`
= **input delay** = 外部從時脈邊沿到資料到達本模組輸入 port 的時間；**output delay** = 資料從本模組輸出 port 出去後，外部還需要的時間（外部路徑 + 外部 setup）。**-max 用於 setup 檢查、-min 用於 hold 檢查**。**-clock_fall** 表示參考時脈的下降沿；**-add_delay** 讓同一個 port 可以有多個時脈的約束（不覆蓋前一條）。

計算（晶片層級，外部元件 A → 本晶片）：
- input delay max = Tclk2q_A(max) + 板線延遲(max) + 外部時脈 skew 影響
- input delay min = Tclk2q_A(min) + 板線延遲(min)
- output delay max = 板線延遲(max) + Tsetup_B
- output delay min = 板線延遲(min) − Thold_B

Block 層級（時間預算）：
- 常見做法：input delay 設 50%～70% 週期，output delay 設 30%～50% 週期，表示上下游各用掉多少時間；頂層整合時再用實際值或 budgeting 工具調整。

範例：
- «set_input_delay -max 1.2 -clock CLK [get_ports din*]»
- «set_input_delay -min 0.3 -clock CLK [get_ports din*]»
- DDR 輸入（雙邊沿）：
  - «set_input_delay -max 0.8 -clock DQS [get_ports dq*]»
  - «set_input_delay -max 0.8 -clock DQS -clock_fall -add_delay [get_ports dq*]»

! 陷阱：不要把 input delay 加在時脈 port 上；也不要忘記 -min（否則 hold 用 0 或 max 值，結果不準）。
`);

Q('sdc', 2, 1, 'set_driving_cell、set_input_transition、set_load 是做什麼的？', String.raw`
= 它們描述**模組邊界的電氣環境**，讓工具正確計算 I/O 路徑的延遲與 DRV：**set_driving_cell**：假設輸入 port 由某個 library cell 驅動（工具用它算輸入 transition 與驅動能力）；**set_input_transition**：直接指定輸入訊號的轉換時間（不指定 cell 時用）；**set_load**：輸出 port 上的負載電容（或用 «set_load [load_of lib/BUF/A]» 指定為某 cell 的輸入電容）。

為什麼重要？
- 沒設 driving cell 時，工具假設**理想驅動（transition = 0）**，輸入路徑會被低估延遲。
- 沒設 load，輸出 port 的負載為 0，輸出路徑延遲與 DRV 都不準。

範例：
- «set_driving_cell -lib_cell BUFX4 -pin Y [remove_from_collection [all_inputs] [get_ports clk*]]»
- «set_load [expr 4 * [load_of mylib/BUFX2/A]] [all_outputs]»
- 時脈 port 不設 driving cell（用 set_clock_transition 描述）。
`);

Q('sdc', 3, 2, 'set_clock_groups 的 -asynchronous、-logically_exclusive、-physically_exclusive 有什麼差別？', String.raw`
= 三者都會讓 STA **不檢查兩組時脈之間的路徑**，差別在**語意與 SI（crosstalk）分析**：**-asynchronous**：兩組時脈同時存在但沒有相位關係（例如不同 PLL、外部時脈），**crosstalk 分析時仍會考慮兩者之間的耦合**（因為可以同時切換）。**-logically_exclusive**：兩個時脈在邏輯上不會同時被用到（例如 clock mux 的兩個輸入在 mux 之後的部分），但實體上可能同時存在。**-physically_exclusive**：兩個時脈**物理上不可能同時存在**（例如同一個 port 上定義的兩個不同頻率時脈、mux 輸出上的兩個 generated clock），SI 分析時也不考慮兩者之間的耦合。

使用時機：
| 情境 | 選擇 |
| 兩個獨立 PLL / 外部晶振 | -asynchronous |
| clock mux 前後，兩個來源時脈本身都在跑 | -logically_exclusive（mux 前的時脈之間） |
| 同一條線上只會出現其中一個（mux 輸出、同 port 多定義） | -physically_exclusive |

! 陷阱：
- 設成 asynchronous 只是告訴 STA「不要檢查」，**設計上必須真的有 CDC 同步結構**，否則晶片會出錯。
- clock groups 比一條條 false path 乾淨，而且是雙向的。
`);

Q('sdc', 3, 2, 'set_false_path 和 set_multicycle_path 的正確寫法？-start / -end 是什麼？常見錯誤有哪些？', String.raw`
= **false path**：«set_false_path -from A -to B»（也可 -through），讓 STA 完全不檢查。**multicycle**：«set_multicycle_path N -setup» 搭配 «set_multicycle_path N-1 -hold»。**-start / -end** 決定週期數以 **launch 時脈（-start）** 還是 **capture 時脈（-end）** 計算，在**兩個不同頻率的同步時脈之間**特別重要；**setup 預設 -end、hold 預設 -start**。

不同頻率例子（快時脈 launch、慢時脈 capture，例如 CLK 到 CLK/2）：
- 若要放寬到「慢時脈的 2 個週期」：«set_multicycle_path 2 -setup -end -from CLK -to CLK_DIV2»
- 若要以快時脈計算：«-start»。
- 用 «report_timing» 確認實際 launch/capture 邊沿是否如預期。

常見錯誤：
1. **只設 -setup 忘了 -hold**：hold 被推到錯誤的邊沿，變成過度嚴格的 hold 檢查，P&R 插一大堆 buffer。
2. **用萬用字元**：«-from [get_cells *cfg*]» 可能抓到不該抓的暫存器。
3. **-through 打錯 pin**：例外沒有生效，卻以為生效（用 report_exceptions -ignored 檢查）。
4. **把 CDC 多 bit 路徑設成 false path**：應改用 max delay（見下一題）。
5. **RTL 沒有保證多週期**：例如設定暫存器其實可以在運算中被改，multicycle 假設不成立 → 加 SVA 或硬體鎖。
`, String.raw`
# 每 2 拍才取樣的資料路徑（同一個時脈）
set_multicycle_path 2 -setup -from [get_cells u_mac/acc_reg*] -to [get_cells u_mac/out_reg*]
set_multicycle_path 1 -hold  -from [get_cells u_mac/acc_reg*] -to [get_cells u_mac/out_reg*]

# 檢查例外是否真的套用、有沒有被忽略
report_exceptions -ignored
report_timing -from [get_cells u_mac/acc_reg[0]] -to [get_cells u_mac/out_reg[0]] -delay_type min
`);

Q('sdc', 2, 3, 'set_max_delay -datapath_only 是什麼？CDC 路徑為什麼要用它而不是 false path？', String.raw`
= «set_max_delay» 直接限制一段路徑的最大延遲；加上 **-datapath_only** 時，**只計算資料路徑本身（不計時脈 latency 與 skew）**，正好適合**非同步時脈之間**（時脈關係無意義，但仍要限制資料線不能太慢、bit 之間不能差太多）。CDC 的**多 bit 結構**（gray 指標、handshake 資料、MUX synchronizer 資料）都依賴「資料在某段時間內到齊」，用 false path 會讓 P&R 可能把某些 bit 繞得很遠，破壞 CDC 設計的前提。

常見約束值：
| CDC 結構 | max delay 值 |
| AFIFO gray 指標 | ≤ 較快時脈週期（常取目的端或兩者較小值），讓 bit 間 skew 小於一個週期 |
| Handshake / MCP 資料 | ≤ 同步 req 所需時間（例如 2 個目的時脈週期）減掉 margin |
| 單 bit 同步器輸入 | 可給一個寬鬆的 max delay（例如 1 個目的週期），避免繞線過長吃掉 MTBF |

注意：
- PrimeTime 的 «-datapath_only» 讓 hold 不被檢查；若需要 min 限制另外寫 «set_min_delay»。
- 部分流程（Vivado）用 «set_max_delay -datapath_only» 搭配 «set_bus_skew»；ASIC 流程可以搭配 «set_data_check» 或自訂 skew 報告檢查 bit 之間的差異（見 AFIFO set_data_check 題）。
- 若同時有 «set_clock_groups -asynchronous»，要確認工具中 max delay 的優先權（一般 max delay 比 clock groups 優先，但不同工具版本規則不同，要用 report_timing 確認路徑有被約束）。
`, String.raw`
# AFIFO：寫指標（wclk 域）→ 讀端同步器第一級（rclk 域）
set_max_delay -datapath_only 2.0 \
    -from [get_cells u_afifo/wgray_reg*] -to [get_cells u_afifo/rq1_wgray_reg*]
set_max_delay -datapath_only 2.0 \
    -from [get_cells u_afifo/rgray_reg*] -to [get_cells u_afifo/wq1_rgray_reg*]
`);

Q('sdc', 2, 2, 'set_case_analysis 是什麼？功能模式和 scan 模式的 SDC 怎麼分？', String.raw`
= «set_case_analysis 0|1 物件» 把某個 port 或 pin **固定成常數**，STA 會做常數傳播，**關掉因此不可能發生的路徑**，用來分析特定**模式（mode）**。最常見的是 **test_mode / scan_enable**：功能模式設 test_mode=0，scan shift 模式設 scan_enable=1，scan capture 模式設 scan_enable=0 + test_mode=1。

各模式的 SDC 差異：
| 模式 | case analysis | 時脈 |
| Functional | test_mode=0、scan_en=0 | 功能時脈（高頻） |
| Scan shift | test_mode=1、scan_en=1 | 測試時脈（低頻，例如 50~100 MHz），主要擔心 hold |
| Scan capture（at-speed） | test_mode=1、scan_en=0 | 功能頻率或 ATE 提供的 at-speed 時脈 |

MCMM：
- P&R 與 sign-off 同時分析多個 mode × corner（multi-corner multi-mode），每個 mode 一份 SDC 或用 «set_mode»/scenario 管理。

其他用途：
- 固定組態腳位（例如 boot mode strap）、關掉某個 clock mux 的分支來分析單一時脈。

! 陷阱：case analysis 設錯會讓真實路徑消失（例如把 functional 的 mux select 設錯），STA 漂亮但晶片錯誤。用 «report_case_analysis» 檢查。
`);

Q('sdc', 2, 3, 'set_data_check 是什麼？什麼時候會用到？', String.raw`
= «set_data_check» 定義**兩個資料訊號之間的時序檢查**（data-to-data check），而不是一般的「資料對時脈」檢查：指定一個 **related pin（參考訊號）** 和一個 **constrained pin（被檢查訊號）**，要求被檢查訊號相對參考訊號滿足 **setup / hold 形式的時間關係**。用於**沒有時脈、但兩個訊號之間有先後要求**的情境。

語法（PrimeTime / DC）：
- «set_data_check -from 參考pin -to 被檢查pin -setup 值»：被檢查訊號必須比參考訊號的變化**早至少「值」**到達。
- «set_data_check -from 參考pin -to 被檢查pin -hold 值»：被檢查訊號必須在參考訊號變化**後至少「值」**才變。
- 也可用 «-rise_from / -fall_from / -rise_to / -fall_to» 指定邊沿。

常見用途：
1. **非同步介面的資料與 strobe/enable**：例如資料必須比 enable 早到、晚離開（類 setup/hold），而 enable 不是 STA 中的時脈。
2. **SRAM/類比巨集的控制訊號間時序**（例如位址要比某個控制訊號早穩定）。
3. **多 bit CDC bus 的 skew 控制**：以其中一個 bit 為參考，限制其他 bit 相對它的到達時間差（見 AFIFO 題）。
4. **自定時序（self-timed）電路**、**handshake 協定**中 req 與 data 的先後關係（bundled data）。

注意：
- 參考訊號與被檢查訊號都必須有時序弧可追溯（通常來自暫存器），工具會用它們的 arrival time 計算。
- 不同工具語意細節可能不同，用 «report_timing -to 被檢查pin» 確認檢查確實存在。
`);

Q('sdc', 1, 2, 'set_disable_timing、set_dont_touch、set_ideal_network 各用在哪？', String.raw`
= **set_disable_timing**：**切斷 cell 的某個時序弧**（例如 ring oscillator 的組合迴路、bidirectional pad 的某個方向），讓 STA 不沿著它分析。**set_dont_touch**：告訴合成/P&R **不要修改或最佳化**某個 cell 或 net（保留冗餘邏輯、安全電路、手動實例化的特殊 cell）。**set_ideal_network**：把某個高 fanout 的 net（例如合成階段的 reset、scan enable）當成**理想網路**，不在此階段 buffer 或計算其延遲，留給 P&R（類似 CTS）處理。

使用情境：
| 指令 | 例子 |
| set_disable_timing | RO 的迴路、clock mux 不使用的輸入弧、測試用路徑 |
| set_dont_touch | 同步器 FF、masking 的 shares、冗餘暫存器、感測器、hand-instantiated delay cell |
| set_ideal_network | 合成階段的 reset tree、scan enable、high-fanout 控制訊號 |

! 陷阱：
- disable timing 會讓真實路徑消失，必須確認只在預期位置。
- dont_touch 過多會讓工具無法修時序與 DRV。
`);

Q('sdc', 2, 2, '寫完 SDC 要怎麼檢查？有哪些常見錯誤？', String.raw`
= 必跑的檢查：**«check_timing»**（未約束的 endpoint、沒有時脈的 FF、組合迴路、生成時脈問題、沒有 input/output delay 的 port）、**«report_clocks»**（時脈波形、周期、master clock 是否正確）、**«report_clock -skew / report_clock_timing»**、**«report_exceptions» / «report_exceptions -ignored»**（例外是否被套用或被忽略）、**«report_case_analysis»**、**«report_disable_timing»**，以及用 **SDC lint 工具**（例如 Spyglass Constraints、Fishtail）檢查約束一致性。

常見錯誤：
1. **漏約束**：某些輸入輸出沒有 delay、某些 FF 沒時脈 → 路徑沒被檢查。
2. **generated clock 用 create_clock**：丟失相位關係。
3. **clock groups 遺漏**：非同步時脈被當同步檢查，出現大量假違規；或反過來，同步時脈被設成非同步，真違規被藏起來。
4. **例外萬用字元過寬**。
5. **multicycle 只設 setup**。
6. **SDC 與 RTL 改名後不同步**：例外指向的物件不存在，工具只給 warning。
7. **不同工具（合成 vs STA）讀到的 SDC 不一致**。
8. **單位錯誤**：library 時間單位是 ns 還是 ps。

> 經驗分享：「我們把 SDC 放進版本控管，並在 CI 中對每次 RTL 改版跑 check_timing，任何新增的 unconstrained endpoint 都會被擋下。」
`);

Q('sdc', 1, 3, '源同步（source-synchronous）輸出介面（例如 DDR 或 forwarded clock）的 SDC 怎麼寫？', String.raw`
= 源同步介面中，**晶片同時送出資料與時脈（forwarded clock）**，接收端用這個時脈取樣資料。約束重點是**資料相對於「輸出時脈 pin」的關係**：在輸出時脈 port 上建立 **generated clock**（來源是內部時脈），再用 **set_output_delay 以這個 generated clock 為參考**描述接收端的 setup/hold 需求。

步驟：
1. 在輸出時脈 port 建立 generated clock：«create_generated_clock -name FWD_CLK -source [get_pins u_oddr_clk/CK] -divide_by 1 [get_ports clk_out]»。
2. 資料以 FWD_CLK 為參考：
   - «set_output_delay -max (Tsetup_rx + 走線差) -clock FWD_CLK [get_ports dout*]»
   - «set_output_delay -min (−Thold_rx + 走線差) -clock FWD_CLK [get_ports dout*]»
3. DDR（雙邊沿）再加 «-clock_fall -add_delay» 的一組。
4. 若時脈有刻意延遲 90° 置中（center-aligned），要在 generated clock 用 «-edges» 或 «-edge_shift» 描述相位。

重點觀念：
- 因為資料與時脈走相似路徑，**晶片內部的時脈延遲會同時影響資料與時脈**，以 generated clock 為參考才能正確抵消。
- 這類約束常和 I/O cell（ODDR、DLL）以及板子走線長度匹配一起設計。
`);

// ---------------- AFIFO：set_data_check ----------------
Q('afifo', 3, 3, 'AFIFO 的 SDC 至少要寫哪些？格雷碼指標的 bus skew 怎麼用 set_data_check（或 max delay）約束？', String.raw`
= AFIFO 至少要有：**(1) 兩個時脈與 «set_clock_groups -asynchronous»**、**(2) 格雷碼指標到對面同步器第一級的 «set_max_delay -datapath_only»**（限制最大延遲）、**(3) 指標各 bit 之間的 skew 限制**（用 **«set_data_check»** 以其中一個 bit 為參考檢查其他 bit，或用工具的 bus skew 指令，或用 max/min delay 夾出範圍）、**(4) 記憶體讀出路徑的處理**（讀端時脈內正常檢查；寫入到讀出的跨時脈路徑依方法學設 max delay 或 false path）。

為什麼要限制 skew？
- 格雷碼保證「每次只有 1 bit 在變」，但若 P&R 讓某個 bit 比其他 bit 晚超過**一個目的時脈週期**才到，接收端可能同時看到「上一次變化還沒到的 bit」和「下一次變化已經到的 bit」，取到一個從未出現過的值 → full/empty 誤判。
- «max_delay» 只限制「最大延遲」，若所有 bit 都很快但差異仍可能存在；加上 skew 檢查（或同時加 min delay）才能完整保證。

set_data_check 的做法：
- 以 gray[0] 為參考（related），其他每個 bit 為被檢查對象：要求它們相對 gray[0] 的到達時間差在 ±X 以內（X 通常取目的時脈週期的一部分，例如 0.5～0.8 個週期）。
- data check 的 setup 值是「被檢查訊號必須比參考**早**多少」，所以要允許「最多晚 X」就寫 **«-setup −X»**；hold 值是「參考變化後被檢查訊號至少要**晚**多少才變」，允許「最多早 X」就寫 **«-hold −X»**。兩個負值一起夾出 ±X 的視窗。
- 不同工具對負值與邊沿的處理細節不同，寫完一定要用 «report_timing -to» 被檢查的 pin 確認檢查存在且數值符合預期。
- 也有團隊用 STA script 直接報告每個 bit 的 arrival time 最大差值，作為 sign-off 檢查。

> 面試回答要點：「clock group 讓 STA 不做無意義的檢查；max delay 限制延遲；skew 檢查保證 gray code 的前提成立；同步器第一級到第二級是同時脈路徑，要保留 slack 給 MTBF。」
`, String.raw`
# ---- AFIFO 最小 SDC（wclk 400 MHz、rclk 250 MHz，單位 ns） ----
create_clock -name WCLK -period 2.5 [get_ports wclk]
create_clock -name RCLK -period 4.0 [get_ports rclk]
set_clock_groups -asynchronous -group WCLK -group RCLK

# 1) 格雷碼指標最大延遲（取較快時脈週期以內）
set_max_delay -datapath_only 2.0 -from [get_cells u_afifo/wgray_reg*] -to [get_cells u_afifo/rq1_wgray_reg*]
set_max_delay -datapath_only 2.0 -from [get_cells u_afifo/rgray_reg*] -to [get_cells u_afifo/wq1_rgray_reg*]

# 2) 指標各 bit 之間的 skew：以 bit0 為參考，其他 bit 到達時間差限制在 ±1.0 ns
#    （負的 setup / hold 值 = 允許晚到 / 早到最多 1.0 ns；請用 report_timing 確認工具語意）
foreach i {1 2 3 4} {
  set_data_check -from [get_pins u_afifo/rq1_wgray_reg[0]/D] -to [get_pins u_afifo/rq1_wgray_reg[$i]/D] -setup -1.0
  set_data_check -from [get_pins u_afifo/rq1_wgray_reg[0]/D] -to [get_pins u_afifo/rq1_wgray_reg[$i]/D] -hold  -1.0
  set_data_check -from [get_pins u_afifo/wq1_rgray_reg[0]/D] -to [get_pins u_afifo/wq1_rgray_reg[$i]/D] -setup -1.0
  set_data_check -from [get_pins u_afifo/wq1_rgray_reg[0]/D] -to [get_pins u_afifo/wq1_rgray_reg[$i]/D] -hold  -1.0
}

# 3) 記憶體：寫入（wclk）到讀出（rclk）的跨時脈資料，指標保證資料穩定後才讀
set_max_delay -datapath_only 4.0 -from [get_cells u_afifo/mem_reg*] -to [get_clocks RCLK]

# 4) 同步器：不要被 retime / 合併
set_dont_touch [get_cells {u_afifo/rq1_wgray_reg* u_afifo/rq2_wgray_reg* u_afifo/wq1_rgray_reg* u_afifo/wq2_rgray_reg*}]
`);

// ---------------- Ring oscillator / Delay line ----------------
Q('ckt', 2, 2, 'Ring oscillator（環形振盪器）的原理是什麼？頻率怎麼算？在晶片中有什麼用途？', String.raw`
= Ring oscillator 由**奇數個反相器首尾相接**組成：因為奇數次反相，迴路沒有穩定狀態，訊號會一直繞圈翻轉而振盪。振盪頻率 **f = 1 / (2 × N × t_d)**（N 為反相器級數、t_d 為每級延遲），因為訊號要繞兩圈才完成一個完整週期（先翻成 1 再翻回 0）。常加一個 **NAND 當 enable**（NAND 也算一級反相）控制啟停。

例子：
- 5 級、每級 20 ps → f = 1 / (2 × 5 × 20 ps) = 5 GHz（實際還要加上線延遲與負載）。

用途：
| 用途 | 說明 |
| **製程/PVT 監測（process monitor）** | 量測 RO 頻率得知晶片是快角還是慢角，用於 AVS（自適應電壓調整）與分 bin |
| **溫度/電壓感測** | 頻率隨溫度、電壓變化 |
| **TRNG 熵源** | 自由振盪 RO 的 jitter 累積，用另一個時脈取樣得到隨機位元 |
| **PUF（RO-PUF）** | 兩個「相同設計」的 RO 因製程變異頻率不同，比較大小得到晶片唯一位元 |
| **低精度時脈** | 晶片內部 always-on 或 watchdog 的備用時脈（精度差） |
| **老化監測** | 長期頻率下降反映 NBTI/HCI 老化 |

> 加解密 IP 相關：RO 在 TRNG、PUF、glitch/頻率偵測器中都是核心元件，面試可以連結到你的安全背景。
`, String.raw`
// 行為模型（只能模擬用；實作要手動實例化 library cell 並 dont_touch）
module ro5 (input en, output osc);
  wire n0, n1, n2, n3, n4;
  assign #20 n0 = ~(en & n4);    // NAND 當第一級，en=0 時停止
  assign #20 n1 = ~n0;
  assign #20 n2 = ~n1;
  assign #20 n3 = ~n2;
  assign #20 n4 = ~n3;
  assign osc = n4;
endmodule
`);

Q('ckt', 1, 3, '數位流程中實作 ring oscillator 要注意什麼？STA、合成、DFT 怎麼處理？', String.raw`
= RO 是**組合迴路**，標準數位流程預設會報錯或把它最佳化掉。要點：**手動實例化 library cell（不要用 RTL 推論）並設 «dont_touch»**；**STA 中用 «set_disable_timing» 切斷迴路**，並在 RO 輸出用 **«create_clock»**（或 generated clock）定義一個時脈，讓下游取樣邏輯有時序參考；**DFT：RO 不能進 scan、測試模式下要關閉 enable**（避免干擾 ATPG 與功耗）；**實體佈局**：放在一起、繞線對稱、避免與敏感時脈耦合（TRNG 用途尤其要注意被外部注入鎖頻）。

細節：
1. **合成**：RO 放在獨立的 hard macro 或 «dont_touch» 的 module，避免反相器被合併成一個（偶數個反相器會被化簡掉）。
2. **Lint/CDC**：RO 輸出對系統時脈是非同步的，取樣要用同步器（除非 TRNG 刻意取樣亞穩態，此時要和 CDC 團隊說明並 waiver）。
3. **STA**：«set_disable_timing» 切在 enable NAND 的某個 pin；«create_clock -period 估計值 [get_pins u_ro/osc]»；和系統時脈設 asynchronous。
4. **模擬**：RTL 模擬需要 #delay 的行為模型，gate-level 模擬靠 SDF；也可以在模擬中用 behavior model 代替。
5. **功耗**：RO 一直振盪很耗電，不用時要關閉。
6. **頻率量測**：用計數器在固定時間窗內計數 RO 週期（參考時脈 gate），結果送暫存器。
`);

Q('ckt', 2, 3, '什麼是 delay line（延遲鏈）？tapped delay line、TDC、DLL 和 glitch 偵測器怎麼利用它？', String.raw`
= Delay line 是**一串 buffer / 反相器（或可調延遲單元）**，讓訊號延遲一段時間；**tapped delay line** 在每一級拉出 tap，可以觀察訊號傳到哪一級。用途：**TDC（Time-to-Digital Converter）**：用延遲鏈 + 一排 FF 在某個時間點同時取樣，數出訊號跑了幾級 → 把時間量化成數字（解析度 = 單級延遲）；**DLL（Delay-Locked Loop）**：用可調延遲鏈把時脈延遲到和參考對齊（例如 DDR 的 90° 相位）；**延遲型 glitch/時序偵測器**：用一條比關鍵路徑稍長的延遲鏈當 canary，電壓或時脈 glitch 導致延遲變慢/週期變短時，canary 先違規而觸發警報；**on-chip 速度監測（critical path monitor）**用於 AVS。

Glitch 偵測器（安全晶片常見）：
- 每個時脈把一個 toggle 訊號送進延遲鏈，鏈尾端接 FF 取樣。
- 延遲鏈長度調成「略小於一個時脈週期」：正常時 FF 取到正確值；若有人注入時脈 glitch（週期變短）或降低電壓（延遲變長），FF 取到錯誤值 → 觸發 alert、清除 key。
- 常做成多段 tap，可校準靈敏度並偵測「接近邊界」。

實作注意：
- 延遲鏈 cell 要 «dont_touch»，避免合成器刪除（buffer 鏈在邏輯上等價於一條線）。
- 延遲隨 PVT 變化很大（可能 ±30% 以上），需要校準（calibration）或用比例方式設計。
- 取樣 FF 會遇到亞穩態（TDC 本質上就在取樣邊沿附近）→ 用 thermometer code 加泡泡修正（bubble correction）。
`, String.raw`
// 延遲型 glitch 偵測器（概念）：tog 經過延遲鏈到 FF，正常時應取到與 tog_d 相同的值
always @(posedge clk) tog <= ~tog;
// u_dly：手動實例化的 buffer 鏈（dont_touch），延遲約 0.8 個時脈週期
DLY_CHAIN #(.N(40)) u_dly (.i(tog), .o(tog_dly));
always @(posedge clk) begin
  tog_d   <= tog;
  smp     <= tog_dly;               // 若延遲變長或週期變短，取到舊值
  glitch  <= (smp != tog_d);         // 不一致 → 警報
end
`);

Q('ckt', 1, 3, '用 ring oscillator 做 TRNG 或 PUF 有什麼要注意的？', String.raw`
= **RO-TRNG**：利用 RO 週期的 **jitter（熱雜訊造成）累積**，用較慢的系統時脈取樣 RO 輸出（或多個 RO XOR）。要點：**取樣間隔要讓 jitter 累積足夠**（累積 jitter 的標準差要接近 RO 週期的一部分才有足夠熵）、**RO 之間避免鎖相（同頻耦合）**、**外部頻率注入攻擊**（EM 或電源注入讓 RO 鎖到攻擊者的頻率，熵大幅下降）、**必須搭配健康測試與熵評估模型**。**RO-PUF**：比較兩個 RO 的頻率大小產生 1 bit，要點：**選頻率差夠大的配對（可靠度）**、**溫度電壓變化會讓某些配對翻轉 → 需要 ECC / helper data**、**避免配對間相關（熵不足）**、**防止建模攻擊**。

TRNG 注意清單：
- 熵源設計要有**隨機模型（stochastic model）**證明熵下限（AIS-31 要求）。
- 多個 RO 的頻率要錯開、佈局分開，避免耦合。
- 健康測試（RCT、APT）偵測失效或被注入。
- 後處理（conditioning）把原始位元壓縮成全熵輸出。

PUF 注意清單：
- 註冊（enrollment）時產生 helper data，之後重建金鑰。
- 老化與環境變化會增加錯誤率，ECC 強度要涵蓋最壞情況。
- RO-PUF 面積較大、功耗較高；SRAM PUF 是另一種常見選擇。
`);

// ---------------- RMA mode ----------------
Q('sec', 3, 2, '什麼是 RMA mode（安全晶片的 RMA 生命週期狀態）？進入 RMA 時要做哪些事？', String.raw`
= **RMA（Return Material Authorization）mode** 是晶片**被客戶退回、需要廠商做失效分析（FA）**時進入的生命週期狀態。因為分析需要**重新開啟 debug / scan / 測試模式**，而量產晶片中有**客戶的秘密（金鑰、憑證、使用者資料）**，所以進入 RMA 的核心原則是：**先讓所有客戶與裝置秘密永久不可用，才開放除錯能力**，而且轉換必須**經過授權、不可逆**。

進入 RMA 的典型流程：
1. **授權**：廠商提供 RMA token 或對晶片 challenge 簽章（綁定該顆晶片 ID），防止任何人都能把晶片切到 RMA。
2. **清除秘密**：
   - 抹除或使無效：OTP 中客戶區的金鑰（燒成全 1 / 設 invalid 旗標）、HUK 推導路徑改變、PUF helper data 刪除、安全儲存的加密金鑰失效。
   - 清除 flash / SRAM 中的敏感資料。
3. **推進 lifecycle**：OTP 燒錄成 RMA 狀態（單向，不能回到 PROD）。
4. **開放能力**：重新允許 JTAG/scan/測試模式，但通常**只用廠商測試金鑰**，正式 root key 不再載入。

設計要點：
- **清除必須在開放 debug 之前完成且可驗證**（硬體狀態機控制順序，不能只靠軟體）。
- RMA 狀態的編碼要抗故障注入（例如多 bit、多份冗餘），讀到非法值時當作最嚴格狀態。
- **RMA 晶片不能再回到市場**：狀態不可逆，並在 boot 時顯示為 RMA，防止被當成新品出貨。
- 若客戶有些資料需要保留（例如分析用的 log），要先由客戶匯出或加密後交給廠商。

> OpenTitan 的 lifecycle 就有 RMA 狀態：轉入 RMA 需要 RMA unlock token，並會觸發 flash 中 secret 分區的清除；可以當例子。
`);

Q('sec', 2, 2, 'RMA 和 secure debug / authenticated debug 有什麼不同？RMA 有哪些安全風險？', String.raw`
= **Authenticated debug** 是**在不破壞秘密的前提下，暫時開啟有限的 debug 權限**（例如只開 Non-secure debug），適合開發與現場問題；**RMA** 是**永久性的狀態轉換**，為了做完整的失效分析，會**銷毀客戶秘密後開放幾乎全部的測試與除錯能力**。

| 項目 | Authenticated debug | RMA |
| 可逆 | 是（重開機或撤銷後關閉） | 否（單向 lifecycle） |
| 客戶秘密 | 保留（但 Secure debug 通常不開） | 必須先銷毀 |
| 權限 | 依憑證分級 | 接近完整（scan、測試模式、JTAG） |
| 使用時機 | 開發、現場除錯 | 退貨失效分析 |

RMA 的安全風險與對策：
1. **偽造 RMA 轉換**：攻擊者想把晶片切到 RMA 以取得 debug → 需要強認證（token / 簽章綁定 chip ID）。
2. **清除不完整**：漏掉某些金鑰副本（例如 retention SRAM、key cache、DRBG 狀態）→ 列出所有 secret 位置並驗證清除。
3. **轉換過程被打斷或注入故障**：在「已開 debug、尚未清除」的瞬間停下 → 清除先於開放、硬體強制順序、轉換中斷後下次開機繼續清除。
4. **RMA 晶片回流市場**：被當新品賣 → 狀態不可逆且可被查詢。
5. **廠商端金鑰外洩**：RMA token 或簽章金鑰外洩會影響所有晶片 → 每顆晶片唯一 token、HSM 保護。
`);
})();
// ================= 數位 IC 面試題庫：Makefile 語法細節 =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

Q('mk', 3, 1, 'Makefile 的基本結構是什麼？target、prerequisite、recipe 各是什麼？為什麼一定要用 TAB？', String.raw`
= 一條規則（rule）＝ **target: prerequisites** 加上下面的 **recipe（命令）**。make 比較 target 與 prerequisites 的**修改時間**：target 不存在或比任何一個 prerequisite 舊，才執行 recipe。**recipe 每一行必須以 TAB 字元開頭**（不能是空白），這是 make 分辨「命令」與「規則」的方式，用空白會出現 «missing separator» 錯誤。

執行方式：
- «make» 執行第一個 target（default goal）；«make sim» 執行指定 target。
- make 會先遞迴確保所有 prerequisites 是最新的，再決定是否執行本 target 的 recipe。

細節：
- **每一行 recipe 是一個獨立的 shell**：«cd dir» 在下一行不會生效，要寫成 «cd dir && run» 或用 «\\» 接成同一行。
- 可以用 «.RECIPEPREFIX = >» 改掉 TAB 規定（GNU make 3.82 以上），但團隊專案很少這樣做。
`, String.raw`
# target: prerequisites
#<TAB>recipe
sim: simv
	./simv +UVM_TESTNAME=$(TEST) -l sim.log

simv: $(RTL) $(TB)
	vcs -sverilog -full64 -f filelist.f -o simv
`, 'txt');

Q('mk', 3, 1, 'Makefile 變數的 =、:=、?=、+= 有什麼差別？', String.raw`
= **=（遞迴展開 recursively expanded）**：定義時不展開，**每次使用時才展開**，右邊引用的變數以「使用當下」的值為準。**:=（簡單展開 simply expanded）**：**定義當下立即展開**，之後不再變。**?=**：**只有在變數尚未定義時才賦值**（常用來提供預設值，可被命令列或環境變數覆蓋）。**+=**：在原值後面**附加**（保持原變數的展開方式）。

例子：
- «A = $(B)»、«B = 1»、之後 «B = 2» → 使用 $(A) 得到 2（使用時才展開）。
- «A := $(B)»（此時 B=1）→ 之後 B 改成 2，$(A) 仍是 1。
- «SEED ?= 1» → «make SEED=123» 時用 123，否則 1。
- «VCS_OPTS += +define+ASSERT_ON»。

選擇：
- 呼叫 «$(shell ...)» 或昂貴運算時用 «:=»，避免每次使用都重新執行。
- 需要「之後才定義的變數」時用 «=»。
- «=» 遞迴引用自己（«A = $(A) x»）會造成無窮遞迴錯誤，要用 «+=» 或 «:=»。

命令列優先順序：
- «make VAR=x» 的值會覆蓋 Makefile 中的一般賦值（除非 Makefile 用 «override VAR = ...»）。
`, String.raw`
B      = 1
A_rec  = $(B)       # 使用時才展開
A_imm := $(B)       # 立即展開，= 1
B      = 2
SEED  ?= 1          # make SEED=99 可覆蓋
OPTS   = -sverilog
OPTS  += -timescale=1ns/1ps

show:
	@echo A_rec=$(A_rec) A_imm=$(A_imm) SEED=$(SEED) OPTS=$(OPTS)
# 輸出：A_rec=2 A_imm=1 SEED=1 OPTS=-sverilog -timescale=1ns/1ps
`, 'txt');

Q('mk', 3, 1, 'Makefile 的自動變數 $@、$<、$^、$?、$* 分別代表什麼？', String.raw`
= 自動變數只能在 recipe 中使用：**$@** = 目前的 target；**$<** = 第一個 prerequisite；**$^** = 所有 prerequisites（去除重複）；**$+** = 所有 prerequisites（保留重複，連結 library 時有用）；**$?** = 比 target 新的 prerequisites；**$*** = pattern rule 中 % 匹配到的部分（stem）；**$(@D) / $(@F)** = target 的目錄 / 檔名部分。

例子：«build/aes.o: src/aes.c inc/aes.h»
| 變數 | 值 |
| $@ | build/aes.o |
| $< | src/aes.c |
| $^ | src/aes.c inc/aes.h |
| $(@D) | build |
| $(@F) | aes.o |

在 pattern rule «%.o: %.c» 中，處理 «aes.o» 時 $* = «aes»。
`, String.raw`
build/%.o: src/%.c
	@mkdir -p $(@D)
	$(CC) $(CFLAGS) -c $< -o $@

# 模擬：每個 test 一個 log
logs/%.log: simv
	@mkdir -p $(@D)
	./simv +UVM_TESTNAME=$* -l $@
`, 'txt');

Q('mk', 2, 2, 'Pattern rule、static pattern rule 和隱含規則（implicit rule）有什麼差別？', String.raw`
= **Pattern rule**：«%.o: %.c» 用 % 當萬用字元，適用於任何符合樣式的 target。**Static pattern rule**：«$(OBJS): %.o: %.c» 只套用在**指定清單**中的 target，範圍明確、比較不會誤觸發。**隱含規則**：make 內建的規則（例如 .c → .o 用 $(CC)），沒寫規則時也可能被套用，可以用 «make -r»（或 «MAKEFLAGS += -r»）關閉，避免意外行為。

例子：
- Pattern：«%.log: %.cfg»
- Static pattern：«$(TESTS:%=logs/%.log): logs/%.log: simv»

選擇：
- 大專案建議用 static pattern rule 明確限定範圍。
- debug 時用 «make -d» 或 «make -p» 看 make 實際套用了哪條規則（內建規則常是意外來源）。
`, String.raw`
TESTS := smoke aes_ecb aes_gcm sha256
LOGS  := $(TESTS:%=logs/%.log)          # 替換引用：smoke -> logs/smoke.log

$(LOGS): logs/%.log: simv               # static pattern rule
	@mkdir -p logs
	./simv +UVM_TESTNAME=$* +ntb_random_seed=$(SEED) -l $@

regress: $(LOGS)
`, 'txt');

Q('mk', 3, 1, '.PHONY 是什麼？什麼情況一定要寫？', String.raw`
= «.PHONY: clean sim» 宣告這些 target **不是真正的檔案**，make 每次都會執行它們的 recipe，**不管同名檔案是否存在或是否較新**。若不宣告，而目錄中剛好有一個叫 «clean» 的檔案（或資料夾，例如 «sim/»），make 會認為 target 已經是最新的而**不執行**。

一定要寫的情況：
- 動作型 target：«all clean sim regress wave lint help»。
- target 名稱和目錄名稱相同（例如 «sim» 目標同時有 «sim/» 資料夾）。

其他好處：
- make 不會為 phony target 去搜尋隱含規則，稍微快一點。
`, String.raw`
.PHONY: all compile sim regress clean wave

clean:
	rm -rf simv* csrc *.log *.vpd *.fsdb ucli.key DVEfiles verdiLog logs
`, 'txt');

Q('mk', 2, 2, 'Makefile 常用函式有哪些？（wildcard、patsubst、subst、filter、foreach、shell、dir、notdir、basename…）', String.raw`
= 函式語法 «$(函式名 參數1,參數2,...)»（逗號後不要隨便加空白，空白會變成參數的一部分）。常用：**$(wildcard pattern)** 展開符合的檔案；**$(patsubst %.c,%.o,list)** 樣式替換（簡寫 «$(var:%.c=%.o)»）；**$(subst from,to,text)** 字串替換；**$(filter pat,list)** / **$(filter-out pat,list)** 篩選；**$(foreach v,list,text)** 迴圈；**$(shell cmd)** 執行 shell 取輸出；**$(dir names)** / **$(notdir names)** / **$(basename names)** / **$(suffix names)** 路徑處理；**$(addprefix p,list)** / **$(addsuffix s,list)**；**$(sort list)**（排序並去重）；**$(info …) / $(warning …) / $(error …)** 印訊息或中止。

例子：
- «SRCS := $(wildcard rtl/*.sv)»
- «OBJS := $(patsubst rtl/%.sv,build/%.o,$(SRCS))»
- «TOP_TESTS := $(filter aes_%,$(TESTS))»
- «INCS := $(addprefix +incdir+,$(INC_DIRS))»
- «GIT_REV := $(shell git rev-parse --short HEAD)»
- «$(if $(TEST),,$(error 請指定 TEST=...))»

! 陷阱：«$(shell ...)» 搭配 «=» 時每次使用都重新執行一次 shell，建議用 «:=»。
`, String.raw`
RTL_DIRS := rtl/core rtl/bus rtl/crypto
SRCS     := $(foreach d,$(RTL_DIRS),$(wildcard $(d)/*.sv))
INCS     := $(addprefix +incdir+,$(RTL_DIRS) tb/include)
TESTS    := $(notdir $(basename $(wildcard tb/tests/*.sv)))
DATE     := $(shell date +%Y%m%d)

ifeq ($(strip $(SRCS)),)
  $(error 找不到 RTL 原始檔)
endif
`, 'txt');

Q('mk', 2, 2, 'Makefile 的條件判斷、命令前綴（@、-、+）與多行命令要注意什麼？', String.raw`
= **條件**：«ifeq ($(A),b)» / «ifneq» / «ifdef VAR» / «ifndef» … «else» … «endif»，在 make **讀檔解析階段**判斷（不是執行 recipe 時），所以不能拿 recipe 中產生的結果來判斷。**命令前綴**：«@» 不印出命令本身；«-» 忽略該行錯誤繼續執行；«+» 即使在 «make -n»（dry run）也執行。**多行**：每行獨立 shell → 用 «&&»、«;» 或行尾 «\\» 串成同一個 shell；recipe 中的 shell 變數要寫 **«$$var»**（因為 «$» 會先被 make 解析）。

例子：
- shell 迴圈：«for t in $(TESTS); do ./simv +UVM_TESTNAME=$$t; done»
- 讓整個 recipe 在同一個 shell：GNU make 的 «.ONESHELL:»。
- 在 recipe 中判斷（shell 層級）：«if [ -f simv ]; then ...; fi»。

! 常見錯誤：
- 寫 «cd build» 下一行再 «make» → 第二行還在原目錄。
- shell 變數只寫一個 «$» → 被 make 當成 make 變數展開成空字串。
- 在條件式的 ifeq 前面用 TAB 縮排 → 會被當成 recipe。
`, String.raw`
SIM ?= vcs
ifeq ($(SIM),vcs)
  COMPILE = vcs -full64 -sverilog -f filelist.f -o simv
  RUN     = ./simv
else ifeq ($(SIM),xrun)
  COMPILE = xrun -elaborate -sv -f filelist.f
  RUN     = xrun -R
else
  $(error 不支援的 SIM=$(SIM))
endif

regress: compile
	@pass=0; fail=0; \
	for t in $(TESTS); do \
	  $(RUN) +UVM_TESTNAME=$$t -l logs/$$t.log > /dev/null; \
	  if grep -q "UVM_ERROR :    0" logs/$$t.log; then pass=$$((pass+1)); else fail=$$((fail+1)); echo "FAIL $$t"; fi; \
	done; \
	echo "PASS=$$pass FAIL=$$fail"
`, 'txt');

Q('mk', 3, 2, '請寫一個數位 IC 驗證用的 Makefile（compile、sim、regression、波形、清除）。', String.raw`
= 好的驗證 Makefile 要能：**參數化（TEST、SEED、SIM、WAVE、COV 可從命令列覆蓋）**、**增量編譯（RTL/TB 有改才重新編譯）**、**單一測試與 regression**、**可選的波形與覆蓋率**、**log 集中管理**、**help 說明**。

設計要點：
- compile 依賴 filelist 和所有原始檔，避免每次都重編。
- SEED 預設隨機（用 shell 產生），並寫進 log 檔名方便重現。
- regression 用 «make -j8 regress» 平行跑（每個 test 一個 target）。
- 波形只在需要時開（FSDB 很大）。
- 結果判斷以 log 中的 UVM 統計或自訂 PASS 字串為準，並產生摘要。
`, String.raw`
# ===== 參數（可由命令列覆蓋：make sim TEST=aes_gcm_test SEED=123 WAVE=1） =====
TOP      ?= tb_top
TEST     ?= smoke_test
SEED     ?= $(shell date +%s)
WAVE     ?= 0
COV      ?= 0
TESTS    ?= smoke_test aes_ecb_test aes_gcm_test sha256_test key_slot_test
FILELIST := filelist.f
SRCS     := $(shell sed -e '/^\s*\/\//d' -e '/^\s*+/d' $(FILELIST))

VCS_OPTS := -full64 -sverilog -timescale=1ns/1ps -ntb_opts uvm-1.2 -debug_access+all -lca -kdb
SIM_OPTS := +UVM_TESTNAME=$(TEST) +ntb_random_seed=$(SEED) +UVM_VERBOSITY=UVM_LOW
ifeq ($(COV),1)
  VCS_OPTS += -cm line+cond+fsm+tgl+branch+assert
  SIM_OPTS += -cm line+cond+fsm+tgl+branch+assert -cm_name $(TEST)_$(SEED)
endif
ifeq ($(WAVE),1)
  SIM_OPTS += +fsdb+all +fsdbfile+waves/$(TEST)_$(SEED).fsdb
endif

.PHONY: all compile sim regress wave cov clean help
all: sim

# ===== 增量編譯：原始檔或 filelist 改了才重編 =====
simv: $(FILELIST) $(SRCS)
	vcs $(VCS_OPTS) -top $(TOP) -f $(FILELIST) -o simv -l logs/compile.log
compile: | logs waves
compile: simv

# ===== 單一測試 =====
sim: compile
	./simv $(SIM_OPTS) -l logs/$(TEST)_$(SEED).log
	@grep -E "UVM_(ERROR|FATAL) :" logs/$(TEST)_$(SEED).log

# ===== Regression（make -j8 regress） =====
REG_LOGS := $(TESTS:%=logs/reg_%.log)
$(REG_LOGS): logs/reg_%.log: simv
	./simv +UVM_TESTNAME=$* +ntb_random_seed=$(SEED) -l $@ > /dev/null
regress: $(REG_LOGS)
	@for f in $^; do \
	  if grep -q "UVM_ERROR :    0" $$f && grep -q "UVM_FATAL :    0" $$f; then echo "PASS $$f"; else echo "FAIL $$f"; fi; \
	done

wave:
	verdi -ssf waves/$(TEST)_$(SEED).fsdb &
cov:
	urg -dir simv.vdb -report cov_report

logs waves:
	mkdir -p $@

clean:
	rm -rf simv simv.daidir simv.vdb csrc ucli.key logs waves cov_report verdiLog novas.*

help:
	@echo "make sim TEST=<test> [SEED=n] [WAVE=1] [COV=1]"
	@echo "make -j8 regress [TESTS='a b c']"
`, 'txt');

Q('mk', 1, 2, '什麼是 order-only prerequisite？遞迴 make、include、-j 平行要注意什麼？', String.raw`
= **Order-only prerequisite**：寫在 «|» 右邊（«target: normal | order-only»），只要求它**存在且先建立**，但**它的時間戳記改變不會讓 target 重建**。典型用途是**輸出目錄**（目錄的 mtime 每次加檔案都會變，若當成一般依賴會導致不必要的重建）。

其他：
- **include**：«include common.mk»；«-include deps.d» 檔案不存在也不報錯（常用於自動產生的依賴檔）。
- **遞迴 make**：«$(MAKE) -C subdir»，要用 «$(MAKE)» 而不是 «make»，才能傳遞 «-j»、«-n» 等旗標；用 «export VAR» 把變數傳給子 make。
- **-j 平行**：依賴關係要寫完整，否則會出現「還沒產生就被使用」的競爭；共用同一個輸出檔的 target（例如多個 test 寫同一個 coverage 資料庫）要分開檔名或序列化（«.NOTPARALLEL» 或合併 target）。
- **自動依賴**：C/C++ 用 «gcc -MMD -MP» 產生 .d 檔並 include；SystemVerilog 通常靠模擬器的增量編譯或把所有原始檔列為依賴。
`, String.raw`
logs/%.log: simv | logs        # logs 目錄只需存在，時間改變不觸發重跑
	./simv +UVM_TESTNAME=$* -l $@
logs:
	mkdir -p $@

sub:
	$(MAKE) -C sw/firmware CROSS=arm-none-eabi-
`, 'txt');

Q('mk', 2, 1, '寫 Makefile 常見的錯誤與 debug 方法有哪些？', String.raw`
= 常見錯誤：**recipe 用空白而不是 TAB（missing separator）**、**忘了 .PHONY**、**shell 變數只寫一個 $**、**以為多行 recipe 在同一個 shell**、**«=» 遞迴引用自己**、**函式參數逗號後多了空白**、**依賴不完整導致改了檔案卻沒重編，或 -j 時順序錯亂**、**變數名稱打錯（make 不會報錯，只會展開成空字串）**。

Debug 方法：
| 指令 | 用途 |
| «make -n» | 只印出將要執行的命令，不真的執行（dry run） |
| «make -p» | 印出所有變數與規則（含內建） |
| «make -d» / «--debug=b» | 顯示 make 如何判斷要不要重建 |
| «make --warn-undefined-variables» | 使用未定義變數時警告（抓打錯字） |
| «$(info VAR=$(VAR))» | 在解析時印出變數值 |
| «make print-VAR» 技巧 | 定義 «print-%: ; @echo $*=$($*)» |

> 面試回答時可以補充：「我們把 Makefile 當作專案的一部分做 code review，並提供 make help，讓新人不用讀整份 Makefile 就能跑模擬。」
`, String.raw`
# 任意變數印出小工具：make print-SRCS
print-%:
	@echo '$*=$($*)'
`, 'txt');
})();
// ================= 數位 IC 面試題庫：RMA（Return Material Analysis）與失效分析 =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

Q('rma', 3, 1, 'RMA（Return Material Analysis / Authorization）在 IC 設計公司是什麼？流程通常怎麼走？', String.raw`
= 當**客戶懷疑 IC 異常**（產線不良、客訴、現場故障）時，把可疑晶片退回原廠做分析的流程，通常由 **FAE 或 QA 工程師主導**，必要時拉設計、測試、封裝、晶圓廠一起找原因。目標是回答三件事：**問題是不是真的在 IC 上？根因是什麼（設計、製程、封裝、測試漏網、客戶使用）？要怎麼改善與防止再發？**最後通常以 **8D report** 回覆客戶。

典型流程：
1. **收集資訊**：失效現象、發生率（DPPM）、批號（lot / date code）、使用條件（電壓、溫度、韌體版本）、板子是否有其他異常。
2. **客戶端初步確認**：**ABA swap**（見下一題），確認問題跟著 IC 走。
3. **退件與登錄**：RMA 編號、樣品數量、好品對照樣本（golden sample）。
4. **非破壞性分析**：外觀檢查、X-ray、SAT/C-SAM（封裝分層、空洞）、電性 IV curve（open/short、漏電）。
5. **電性重測**：ATE 量產測試程式重測、bench 測試重現、shmoo（電壓 × 頻率）、溫度測試。
6. **破壞性分析（若需要）**：開封（decap）、EMMI / OBIRCH 熱點定位、FIB、去層、SEM/TEM 觀察。
7. **根因判定與分類**（見失效分類題）。
8. **改善與回覆**：8D report、corrective action（設計 ECO、測試程式加強、製程改善、應用指南修改）。
`);

Q('rma', 3, 1, '什麼是 ABA swap（交換驗證）？為什麼是 RMA 最常見的第一步？', String.raw`
= **ABA swap**：把**疑似故障的 IC（A）**從故障板拆下，換上**良品 IC（B）**，確認板子恢復正常；再把 **A 焊到一塊原本正常的板子**上，確認問題重現；最後（可選）把 B 換回原板確認仍正常。如果**問題跟著 IC 走**，才能說是 IC 的問題；如果**問題留在板子上**，就是板子、周邊元件、焊接或系統設計的問題。

為什麼重要：
- 很多客訴其實不是 IC 本身的問題（電源設計、焊接不良、周邊元件、韌體、靜電），ABA 用最低成本**先排除非 IC 因素**，避免原廠花大量時間做無謂的分析。
- 也能確認**是否可重現**（重現性是後續分析的關鍵）。

注意事項：
- 拆焊過程可能造成**熱應力或 ESD 二次損傷**，要記錄並小心操作（溫度曲線、ESD 防護）。
- 交換後問題消失也可能是「重焊時修好了焊點」→ 要檢查原焊點（X-ray、切片）。
- 間歇性問題需要足夠的測試時間與條件（溫度循環、電壓邊界）才能判斷。

> 結果分類：**跟著 IC 走（IC-related）**／**留在板子（board-related）**／**都無法重現（NDF，No Defect Found / NTF）**。
`);

Q('rma', 2, 2, 'RMA 的失效原因通常分哪幾類？EOS/ESD、製程缺陷、設計問題、NDF 怎麼分辨？', String.raw`
= 常見分類：**EOS/ESD（電性過應力 / 靜電損傷）**、**製程缺陷（wafer / 封裝）**、**測試漏網（test escape）**、**設計問題（design bug / marginality）**、**應用問題（客戶使用條件超出規格）**、**NDF / NTF（無法重現）**。分辨依據是**失效現象、發生率、批次分布、電性特徵與物理分析結果**。

| 類型 | 常見特徵 | 分析手段 |
| EOS / ESD | 腳位漏電、燒熔痕跡、特定腳位 IV 異常；通常與客戶製程或板子事件相關 | IV curve、EMMI 熱點、開封看燒熔 |
| 晶圓製程缺陷 | 集中在特定 lot / wafer / 位置；ATE 某項目 fail | 對照 wafer map、FA 去層找缺陷 |
| 封裝問題 | 分層、打線斷裂、空洞，常和溫度循環、濕氣有關 | X-ray、C-SAM、切片 |
| 測試漏網 | 量產測試沒涵蓋的條件或向量 | 重測 + 加嚴測試、改善覆蓋率 |
| 設計問題 | 特定韌體/操作序列/溫度電壓下所有晶片都有機率出現；可在其他批次重現 | bench 重現、模擬/emulation 對照、shmoo、scan diagnosis |
| 應用問題 | 超出 datasheet 規格（電壓、時序、上電順序） | 檢查客戶線路與量測波形 |
| NDF | 退回後一切正常 | 檢查系統端因素、長時間或極端條件測試 |

> 數位設計工程師最常被拉進來的是「設計問題」或「邊界時序（marginality）」：例如某個 corner 下的時序違規、CDC 問題、未初始化狀態、上電順序造成的 reset 問題。
`);

Q('rma', 2, 2, '身為數位 IC 設計工程師，RMA 時你可以怎麼協助分析？設計階段又能做什麼讓 RMA 更容易？', String.raw`
= 協助分析：**提供可疑功能的設計細節與可能失效模式**、**依現象推測 RTL 中的可能路徑（狀態機、CDC、reset、時序邊界）**、**透過 debug 介面讀取狀態暫存器與錯誤 log**、**在模擬/FPGA/emulation 重現客戶序列**、**協助 ATE/scan diagnosis 定位故障節點**、**判斷是否需要 ECO 或軟體 workaround**。設計階段：**加入可觀察性（debug bus、狀態與錯誤計數器、sticky error log、效能計數器）**、**保留 spare cells**、**完整的 DFT（scan、MBIST、LBIST）**、**文件化已知限制（errata）**。

分析技巧：
- **Shmoo plot**：在不同電壓/頻率/溫度下找 pass/fail 邊界，判斷是時序 marginality 還是功能 bug。
- **Scan diagnosis**：ATE 失敗向量回推到可疑的 net 或 cell，給 FA 縮小物理定位範圍。
- **比對 golden sample**：同批好品與壞品的電流、頻率（ring oscillator monitor）差異。
- **重現序列**：取得客戶韌體與操作步驟，在實驗室或模擬中重現。

安全晶片的特殊考量：
- RMA 分析需要開 debug/scan，但晶片內有客戶金鑰 → 要先走 **RMA lifecycle 轉換（清除秘密後才開放除錯）**，這就是「RMA mode」的由來（見 TEE・Secure Boot 分類中的 RMA mode 題）。
- 分析報告中不能洩漏客戶的安全資訊。
`);

Q('rma', 2, 1, '什麼是 8D report？RMA 回覆客戶時要包含哪些內容？', String.raw`
= **8D（Eight Disciplines）** 是業界標準的問題解決與回覆格式：**D1 成立團隊**、**D2 描述問題**、**D3 臨時圍堵措施（containment）**、**D4 根因分析（root cause，含發生原因與流出原因）**、**D5 選擇永久對策**、**D6 實施與驗證對策**、**D7 預防再發（修改流程、規格、測試、設計規範）**、**D8 結案與表揚團隊**。

重點：
- **D3 圍堵**要快：例如加嚴測試篩選、隔離同批庫存、提供軟體 workaround。
- **D4 要同時回答兩個問題**：為什麼會發生（occurrence）？為什麼沒被抓到、流到客戶端（escape）？
- **D6 驗證**要有數據（例如加嚴測試後 DPPM 下降、ECO 後重現測試通過）。
- **D7** 是長期價值：把教訓寫進 design checklist、DFT 規則、測試程式、驗證計畫。

常用分析工具：魚骨圖（Ishikawa）、5 Why、FMEA、Pareto 圖。

> 面試若被問「你處理過 RMA 嗎？」可以用 8D 的結構講一個案例：現象 → ABA 確認 → 分析 → 根因（例如某個 CDC 路徑在低溫高頻下出錯）→ 對策（ECO / 韌體 workaround / 測試加嚴）→ 預防（加入 CDC sign-off 規則）。
`);
})();
// ================= 數位 IC 面試題庫：PrimeTime 語法 =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

Q('pt', 3, 1, '請寫出 PrimeTime 做 STA 的基本流程 script。', String.raw`
= 流程：**設定 library（search_path / link_path）→ 讀 netlist（read_verilog）→ link_design → 讀寄生參數（read_parasitics，post-layout）→ 讀 SDC（read_sdc）→ 設定分析模式（OCV / CRPR / SI）→ update_timing → 檢查約束（check_timing）→ 產生報告（report_timing、report_constraint、report_qor）→ 存檔（save_session / write_sdf）**。

各步驟重點：
- **link_path** 要包含 «*»（代表記憶體中已讀入的設計）加上 .db library。
- **read_parasitics** 讀 SPEF；用 «report_annotated_parasitics» 確認所有 net 都有反標，未反標的 net 會用估計值。
- **check_timing** 一定要看：unconstrained endpoints、no clock、loops、generated clock 問題。
- **update_timing** 會在第一個 report 時自動執行，大設計可以先明確呼叫並計時。
`, String.raw`
# ===== 1. library =====
set_app_var search_path ". ./lib ./netlist"
set_app_var link_path   "* std_ss0p72v125c.db sram_ss0p72v125c.db"

# ===== 2. netlist =====
read_verilog  top.pg.v.gz
current_design top
link_design

# ===== 3. parasitics / constraints =====
read_parasitics -format SPEF top.spef.gz
report_annotated_parasitics -check
read_sdc      top_func.sdc

# ===== 4. 分析設定 =====
set_app_var timing_remove_clock_reconvergence_pessimism true   ;# CRPR
set_operating_conditions -analysis_type on_chip_variation
set_app_var si_enable_analysis true                            ;# crosstalk（需 SI license）

# ===== 5. 分析與報告 =====
update_timing -full
check_timing -verbose                  > rpt/check_timing.rpt
report_timing -delay_type max -max_paths 100 -nworst 1 > rpt/setup.rpt
report_timing -delay_type min -max_paths 100 -nworst 1 > rpt/hold.rpt
report_constraint -all_violators       > rpt/violators.rpt
report_qor                             > rpt/qor.rpt

# ===== 6. 存檔 =====
save_session session_func_ss
write_sdf -version 3.0 top.sdf
`, 'txt');

Q('pt', 3, 2, 'report_timing 有哪些常用選項？怎麼讀懂一條 timing path 報告？', String.raw`
= 常用選項：**-from / -to / -through**（指定起點、終點、經過點）、**-delay_type max|min**（setup / hold）、**-max_paths N -nworst M**（最多 N 條、每個 endpoint 最多 M 條）、**-path_type full_clock_expanded**（展開時脈路徑，看 skew / CRPR）、**-input_pins**（顯示 cell 的輸入 pin）、**-nets -capacitance -transition_time -crosstalk_delta**（顯示 fanout、電容、slew、SI 延遲）、**-group**（指定 path group）、**-slack_lesser_than 0**（只看違規）、**-significant_digits 3**。

讀報告的順序：
1. **Startpoint / Endpoint**：起訖暫存器或 port，以及各自的時脈（clocked by ...）。
2. **Path Group / Path Type**：max = setup、min = hold。
3. **Data arrival time**：launch 時脈邊沿 + 時脈網路延遲 + clk-to-q + 每一級 cell 與 net 延遲。
4. **Data required time**：capture 時脈邊沿 + 時脈網路延遲 − library setup（或 + hold）− uncertainty + CRPR。
5. **Slack** = required − arrival（setup）或 arrival − required（hold），負值為違規。

分析技巧：
- 看哪一段延遲最大：**單一 cell 很慢（transition 大、驅動不足）**、**net 很長（佈局）**、**邏輯層數多（RTL 架構）**、**時脈 skew 不利**。
- «-path_type full_clock_expanded» 檢查 launch 與 capture 時脈路徑是否在共同點之後差很多。
`, String.raw`
report_timing -from [get_cells u_aes/state_reg*] -to [get_cells u_aes/out_reg*] \
    -delay_type max -max_paths 5 -nworst 1 \
    -path_type full_clock_expanded -input_pins -nets -transition_time -capacitance \
    -crosstalk_delta -significant_digits 3

# 只列出違規的 hold 路徑
report_timing -delay_type min -slack_lesser_than 0 -max_paths 50
`, 'txt');

Q('pt', 3, 2, 'PrimeTime 的 collection 與 get_* 指令怎麼用？filter、-of_objects、foreach_in_collection 是什麼？', String.raw`
= PrimeTime 的物件（cell、pin、net、port、clock、timing path）以 **collection** 表示（不是 Tcl list，不能直接用 lindex/foreach）。取得物件用 **get_cells / get_pins / get_nets / get_ports / get_clocks / get_lib_cells / get_timing_paths**；用 **-hierarchical** 搜尋所有階層、**-filter** 依屬性篩選、**-of_objects** 取得關聯物件；走訪要用 **foreach_in_collection**，取屬性用 **get_attribute**（或 «get_object_name»）。

常用操作：
| 指令 | 用途 |
| «get_cells -hier -filter "ref_name =~ *DFF*"» | 找所有 FF |
| «get_pins -of_objects [get_cells u_a/b] -filter "direction==out"» | 取 cell 的輸出 pin |
| «all_fanout -from pin -endpoints_only» / «all_fanin -to pin -startpoints_only» | 追 fanout / fanin |
| «sizeof_collection $c» | 數量 |
| «add_to_collection / remove_from_collection» | 合併 / 移除 |
| «filter_collection $c "is_sequential==true"» | 再篩選 |
| «sort_collection $c slack» | 依屬性排序 |
| «get_object_name $c» | 轉成名字字串 |

! 陷阱：«foreach c [get_cells ...]» 會出錯或得到 collection handle，必須用 «foreach_in_collection»。
`, String.raw`
# 列出所有名稱含 key 的暫存器與其時脈
set regs [get_cells -hier -filter "is_sequential==true && full_name =~ *key*"]
echo "count = [sizeof_collection $regs]"
foreach_in_collection r $regs {
  set ck [get_pins -of_objects $r -filter "is_clock_pin==true"]
  echo "[get_object_name $r]  clock=[get_object_name [get_attribute $ck clocks]]"
}
`, 'txt');

Q('pt', 2, 2, 'report_constraint、report_qor、report_global_timing、report_analysis_coverage 各看什麼？', String.raw`
= **report_constraint -all_violators**：列出**所有違反約束**的項目（setup、hold、max_transition、max_capacitance、max_fanout、recovery/removal、clock gating check…），是 sign-off 前的總清單。**report_qor**：各 path group 的 **WNS / TNS / 違規路徑數**、面積與 cell 數摘要。**report_global_timing**：依 setup/hold 分類的 WNS、TNS、違規數（可分 reg2reg、in2reg 等），快速看整體狀況。**report_analysis_coverage**：統計**有多少時序檢查被分析、多少因未約束或例外而沒被分析**，用來確認約束的完整度。

使用時機：
- 每次 ECO / 新 netlist 先看 report_global_timing 或 report_qor 掌握全局。
- 用 report_constraint -all_violators 逐項處理（包含 DRV）。
- report_analysis_coverage 若出現大量 «untested»，代表 SDC 有漏洞（未約束的 endpoint、被 false path 掉太多）。
`, String.raw`
report_global_timing -separate_all_groups
report_qor -summary
report_constraint -all_violators -max_transition -max_capacitance
report_analysis_coverage -status_details {untested} -sort_by slack
`, 'txt');

Q('pt', 2, 2, '在 PrimeTime 中怎麼檢查時脈與約束是否正確？', String.raw`
= 核心指令：**check_timing -verbose**（未約束、無時脈、迴路、多時脈驅動、generated clock 問題、ideal clock 等）、**report_clocks**（時脈定義與波形）、**report_clock -attributes / -skew**、**report_clock_timing -type skew / latency**（實際時脈樹的 skew 與 latency）、**report_exceptions -ignored**（無效的例外）、**report_case_analysis**、**report_disable_timing**、**report_port -verbose**（I/O 約束與環境）。

常見發現：
- «unconstrained_endpoints»：某些 FF 沒有時脈或輸出 port 沒有 output delay。
- «generated_clocks»：generated clock 的 source 找不到主時脈。
- «loops»：組合迴路（例如 ring oscillator）需要 set_disable_timing。
- «ignored exceptions»：例外指向的物件不存在（RTL 改名後忘了改 SDC）。
`, String.raw`
check_timing -verbose -include {data_check_multiple_clock clock_crossing}
report_clocks
report_clock_timing -type skew -clock [all_clocks] -nworst 10
report_exceptions -ignored
report_case_analysis
report_disable_timing
`, 'txt');

Q('pt', 2, 3, 'PrimeTime 的 OCV / AOCV / POCV 和 CRPR 要怎麼設定？', String.raw`
= **OCV（flat derate）**：用 «set_timing_derate» 對 launch/capture 路徑套固定倍率，例如 data late 1.05、clock early 0.95。**AOCV**：讀入 AOCV 表（依路徑深度、距離決定 derate），«set_app_var timing_aocvm_enable_analysis true» + «read_ocvm»。**POCV / LVF**：library 內含每個 cell 的變異（LVF）或讀入 POCV 係數，«set_app_var timing_pocvm_enable_analysis true»，以統計方式計算（常用 3σ）。**CRPR**：«set_app_var timing_remove_clock_reconvergence_pessimism true»，移除 launch/capture 共用時脈路徑的悲觀量。

設定範例與說明：
- «set_timing_derate -late 1.05 -cell_delay -data»：資料路徑晚到的 derate（setup 用）。
- «set_timing_derate -early 0.95 -cell_delay -clock»：時脈 early（影響 capture）。
- «set_timing_derate -net_delay» 也可分開設線延遲 derate。
- POCV 報告可用 «report_timing -variation» 看 mean / sigma。

> 先進製程（7 nm 以下）sign-off 通常要求 POCV + LVF；設定的 derate 值來自 foundry 的 sign-off 規範，不是自己隨意設定。
`, String.raw`
set_operating_conditions -analysis_type on_chip_variation
set_timing_derate -late  1.05 -cell_delay -data
set_timing_derate -early 0.95 -cell_delay -clock
set_app_var timing_remove_clock_reconvergence_pessimism true

# POCV（library 內有 LVF）
set_app_var timing_pocvm_enable_analysis true
set_app_var timing_pocvm_corner_sigma 3
report_timing -variation -max_paths 5
`, 'txt');

Q('pt', 1, 3, 'PrimeTime 的 MCMM / DMSA 是什麼？', String.raw`
= Sign-off 要在**多個 corner（PVT + RC）× 多個 mode（func、scan shift、scan capture、低功耗模式）**下都通過，組合數可能幾十個。**DMSA（Distributed Multi-Scenario Analysis）**讓 PrimeTime 用一個 **master** 管理多個 **scenario**（每個 scenario = 一組 library + SPEF + SDC + 設定），分散到多台機器平行分析，並在 master 端**合併報告**、甚至做**跨 scenario 的 ECO**（修一個 scenario 時不打壞其他 scenario）。

基本概念：
- «create_scenario -name func_ss -common_data ... -specific_data ...»
- «current_session / current_scenario»
- «remote_execute { report_timing }» 在各 scenario 執行。
- «report_timing» 在 master 端可彙整所有 scenario 中最差的路徑。

> 面試時知道「為什麼需要多 scenario、怎麼避免 ECO 修好 A 壞了 B」比背指令更重要。
`);

Q('pt', 1, 3, 'PrimeTime SI（crosstalk）分析怎麼開？怎麼看 crosstalk 造成的延遲與 noise？', String.raw`
= 開啟：«set_app_var si_enable_analysis true»（需要讀入含耦合電容的 SPEF：«read_parasitics -keep_capacitive_coupling»）。PT 會計算 **crosstalk delta delay**（aggressor 同向/反向切換造成 victim 變快或變慢）並併入 setup/hold 分析；**noise（glitch）**用 «update_noise» + «report_noise» 檢查靜止 victim 上的雜訊是否會讓接收端誤翻轉。

常用報告：
- «report_timing -crosstalk_delta»：每個 net 的 delta delay。
- «report_si_bottleneck»：列出 crosstalk 影響最大的 net，作為修正優先順序。
- «report_noise -all_violators»：雜訊違規。
- «report_si_double_switching»：雙重切換（時脈網路上特別危險）。

修正方式（回 P&R）：加大間距、shielding、縮短平行長度、升級驅動、換層。
`, String.raw`
set_app_var si_enable_analysis true
read_parasitics -keep_capacitive_coupling top.spef.gz
update_timing -full
report_si_bottleneck -cost_type delta_delay -max_nets 50 > rpt/si_bottleneck.rpt
update_noise
report_noise -all_violators > rpt/noise.rpt
`, 'txt');

Q('pt', 2, 3, '怎麼在 PrimeTime 做 timing ECO？fix_eco_timing、fix_eco_drc 怎麼用？', String.raw`
= PrimeTime 可以在 sign-off 環境直接**產生 ECO 修改**：«fix_eco_drc»（修 max_transition / capacitance / fanout）、«fix_eco_timing -type setup»（cell sizing、Vt swap、插 buffer）、«fix_eco_timing -type hold»（插 delay buffer），並考慮所有 scenario（DMSA）避免互相打壞；最後用 «write_changes» 輸出 ECO 指令檔給 P&R 工具（ICC2 / Innovus）實作，再重新萃取、回到 PT 驗證。

順序建議：
1. 先修 DRC（transition/cap），因為它影響延遲計算。
2. 再修 setup（sizing / Vt swap，避免大量插 buffer）。
3. 最後修 hold（插 buffer 可能影響 setup，要確認 setup margin）。
4. 可選：«fix_eco_leakage»、«fix_eco_power» 把有 slack 的 cell 換 HVT 回收漏電。

常用選項：
- «-methods {size_cell insert_buffer}»
- «-buffer_list {BUFX2 DLY1X1}»
- «-physical_mode occupied_site»（考慮實體擺放空間，physically-aware ECO）

> Metal-only ECO 階段要限制只能用 spare cells 或 ECO filler。
`, String.raw`
fix_eco_drc -type max_transition -buffer_list {BUFX2 BUFX4} -physical_mode occupied_site
fix_eco_timing -type setup -methods {size_cell} -physical_mode occupied_site
fix_eco_timing -type hold  -methods {insert_buffer} -buffer_list {DLY1X1 DLY2X1} -physical_mode occupied_site
write_changes -format icc2tcl -output eco_changes.tcl
`, 'txt');

Q('pt', 2, 2, '請用 PrimeTime Tcl 寫一個小工具：列出所有 setup 違規的 endpoint、slack 與時脈。', String.raw`
= 用 **get_timing_paths** 取得路徑 collection，搭配 **get_attribute** 讀出 endpoint、slack、capture clock，再用 **foreach_in_collection** 輸出；常再依 slack 排序或依模組分組統計，用於追蹤 timing closure 進度。

重點：
- «get_timing_paths -delay_type max -max_paths 10000 -slack_lesser_than 0 -nworst 1» 每個 endpoint 取最差一條。
- 路徑屬性：«endpoint»、«startpoint»、«slack»、«endpoint_clock»、«startpoint_clock»、«points»。
- 大量輸出時寫檔（«open / puts / close»），避免洗版。
`, String.raw`
set fp [open rpt/setup_viol.csv w]
puts $fp "endpoint,slack,clock,module"
set paths [get_timing_paths -delay_type max -max_paths 100000 -nworst 1 -slack_lesser_than 0]
foreach_in_collection p [sort_collection $paths slack] {
  set ep  [get_object_name [get_attribute $p endpoint]]
  set sl  [get_attribute $p slack]
  set ck  [get_object_name [get_attribute $p endpoint_clock]]
  set mod [lindex [split $ep /] 0]
  puts $fp "$ep,$sl,$ck,$mod"
}
close $fp
echo "violating endpoints: [sizeof_collection $paths]"
`, 'txt');

Q('pt', 1, 2, 'group_path 是什麼？為什麼要把路徑分組？', String.raw`
= «group_path -name 名稱 -from ... -to ...» 把路徑分到不同的 **path group**。報告（report_qor、report_timing -group）與最佳化工具會**各組分別計算 WNS/TNS**，避免某一類很差的路徑（例如 I/O 路徑）遮蔽其他類別的問題，也方便分配責任（block 內部 vs 介面）。

常見分組：
- **reg2reg**（暫存器到暫存器）、**in2reg**、**reg2out**、**in2out**。
- 依時脈分組（預設每個 capture clock 一組）。
- 依重要模組分組（例如 crypto core 的關鍵路徑）。

範例：
- «group_path -name REG2REG -from [all_registers] -to [all_registers]»
- «group_path -name IN2REG -from [all_inputs] -to [all_registers]»
- 合成工具中也可給權重（-weight）讓最佳化優先處理某組。
`);

Q('pt', 1, 2, 'PrimeTime 中 save_session、write_sdf、report_annotated_parasitics 各用在哪？', String.raw`
= **save_session / restore_session**：把整個分析狀態（設計、反標、約束、結果）存起來，之後**快速還原**做 debug 或產生報告，不用重跑讀檔與 update_timing（大設計可省數小時）。**write_sdf**：輸出含 cell 與 net 延遲的 **SDF** 檔，給 **gate-level simulation 反標時序**使用（要注意指定 min/typ/max、版本、是否包含 timing check）。**report_annotated_parasitics**：檢查 SPEF 反標的**完整度**，列出沒有反標寄生參數的 net（這些 net 會用估計值，結果不準）。

注意：
- SDF 是單一 corner 的結果，GLS 通常用 worst（max）與 best（min）兩份分別跑。
- 反標率應接近 100%，未反標的 net 要追查（例如 SPEF 與 netlist 名稱不一致、遺漏的 hierarchy）。
`, String.raw`
report_annotated_parasitics -check -list_not_annotated -max_nets 100
write_sdf -version 3.0 -context verilog -significant_digits 4 top_ss.sdf
save_session sess_func_ss0p72v125c
# 之後：
# restore_session sess_func_ss0p72v125c
`, 'txt');
})();
// ================= 數位 IC 面試題庫：Debug Bus、CPU 監控（CPUM）、D-Bus =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

Q('dbg', 2, 2, '晶片內部的 Debug Bus 是什麼？架構怎麼設計？', String.raw`
= Debug bus 是把**晶片內部各模組的關鍵訊號（狀態機、FIFO 水位、握手訊號、錯誤旗標）**透過**多層 MUX 選擇**，送到**晶片外部測試腳位（給邏輯分析儀）**、**內部 trace buffer / ILA** 或 **可讀暫存器**，讓工程師在**矽後即時觀察內部狀態**，是 bring-up 與 RMA 分析的重要工具。

典型架構：
1. **模組層**：每個 IP 提供一組 debug 訊號（例如 32 bit × 若干 group），由 IP 內部的 select 暫存器選一組輸出。
2. **子系統層 / 頂層**：再用 MUX tree 選擇哪個 IP 的 debug 輸出，最後送到 debug port（例如 16/32 bit）。
3. **輸出**：GPIO 腳位（搭配 debug clock）、片上 trace buffer（觸發後擷取一段時間的波形）、或給 CPU 讀的 snapshot 暫存器。
4. **觸發（trigger）**：比較器偵測特定值或事件，開始/停止擷取，或產生中斷。

設計重點：
- **輸出要暫存（registered）**：每一層 MUX 後加暫存器，避免長組合路徑與 glitch；不同模組延遲不同時要在文件註明 latency。
- **時脈域**：不同模組在不同時脈域，跨域要同步或標記為「僅作觀察、非同步取樣」；也可以帶出各自的時脈。
- **低功耗**：不用時關閉（select = 0 時輸出固定），避免持續切換耗電。
- **可擴充**：用一致的 group 編號規則與文件（debug bus map），bring-up 時才找得到訊號。
`, String.raw`
// 模組層 debug mux（輸出暫存，sel=0 時關閉以省電）
always @(posedge clk or negedge rst_n)
  if (!rst_n) dbg_out <= 32'd0;
  else case (dbg_sel)
    4'd1: dbg_out <= {fsm_st, fifo_lvl, wr_ptr, rd_ptr};
    4'd2: dbg_out <= {axi_awvalid, axi_awready, axi_wvalid, axi_wready, outstanding_cnt, 20'd0};
    4'd3: dbg_out <= {err_flags, 16'd0};
    default: dbg_out <= 32'd0;
  endcase
`);

Q('dbg', 2, 2, '設計 Debug Bus 要注意哪些安全問題？量產晶片要怎麼處理？', String.raw`
= Debug bus 能把內部訊號直接送到腳位，是**資訊洩漏的高風險通道**。原則：**金鑰、明文、中間值等敏感訊號絕對不能接到 debug bus**；**debug bus 的開啟要受 lifecycle 與 debug 授權控制**（量產後關閉或需要認證）；**Secure 子系統的 debug 輸出要和 Non-secure 分開控制**；**select 暫存器本身也要有存取權限**。

具體做法：
- 設計 review 時列出每個 debug group 的訊號清單，安全團隊簽核「不含秘密」。
- 加解密 IP 只輸出**控制狀態**（FSM、計數器、錯誤碼），不輸出 datapath。
- 量產（PROD）lifecycle 下硬體強制關閉 debug mux（select 被 gate 成 0），RMA 狀態在清除秘密後才可開啟。
- 輸出到腳位前的最後一級由安全控制訊號 gate。
- 即使只輸出控制訊號，也要注意**時間與功耗側通道**（例如 FSM 狀態變化時間可能洩漏運算時間）。

> 經典漏洞：量產晶片的 debug mux 仍可被軟體開啟，且其中一組接到 key register 的低位元。
`);

Q('dbg', 2, 2, 'Arm CoreSight 是什麼？DAP、ETM、CTI、ATB、ETB/ETR 各是什麼？', String.raw`
= CoreSight 是 Arm 的**晶片除錯與追蹤（debug & trace）架構**：**DAP（Debug Access Port）**：外部 JTAG/SWD 進入晶片的入口，透過 AP（APB-AP、AXI-AP）存取 debug 暫存器與系統記憶體；**ETM / ETE（Embedded Trace Macrocell / Extension）**：即時記錄 CPU 執行的指令流（程式追蹤）；**ATB（AMBA Trace Bus）**：傳送 trace 資料的匯流排；**Funnel / Replicator**：合併或複製多個 trace 來源；**ETB / ETF / ETR**：把 trace 存在片上 buffer 或寫到系統記憶體；**TPIU**：把 trace 送到外部腳位；**CTI / CTM（Cross Trigger Interface / Matrix）**：在多個核心與模組之間傳遞觸發事件（例如一個核心停下時讓其他核心也停下）。

用途：
- 非侵入式觀察 CPU 執行流程（找 hang、效能問題、偶發錯誤）。
- 多核同步停止與觸發。
- **STM（System Trace Macrocell）**：讓軟體或硬體事件輸出成 trace（類似高速 printf）。

安全：
- Trace 會洩漏 Secure world 的執行流程 → 由 **SPNIDEN / NIDEN** 等授權訊號控制；量產晶片依 lifecycle 關閉或需認證。
`);

Q('dbg', 2, 2, '硬體上怎麼監控 CPU 是否當機（hang）？watchdog 怎麼設計？', String.raw`
= 常見機制：**Watchdog timer（WDT）**：軟體必須定期「餵狗（kick）」，計數器逾時就產生中斷或重置系統；**Bus timeout 監控**：某筆匯流排交易太久沒有回應（slave 卡住）時強制回錯誤，避免 CPU 永遠等待；**Heartbeat / 心跳暫存器**：CPU 定期更新，另一個監控者（例如安全處理器或另一顆核心）檢查；**Lockup 偵測**：Cortex-M 有 LOCKUP 輸出訊號（例如在 HardFault 中再發生錯誤），系統可用它觸發重置。

Watchdog 設計要點：
- **兩階段**：第一次逾時產生中斷（讓軟體記錄狀態），第二次逾時才重置。
- **Window watchdog**：太早餵狗也算錯誤（防止程式跑飛卻剛好在迴圈中不斷餵狗）。
- **餵狗序列**：需要寫入特定的 key 序列（例如 0x5555 再 0xAAAA）才算有效，避免誤寫。
- **獨立時脈**：WDT 用獨立的低速振盪器，主時脈停掉時仍能運作。
- **設定鎖定**：啟動後不能被關閉或改長逾時（lock bit），防止惡意軟體停掉 watchdog。
- **Secure watchdog**：TrustZone 系統中 Secure world 有自己的 watchdog，Non-secure 無法停用。
- **重置原因記錄**：reset 後保留暫存器標示是 watchdog reset，方便除錯。
`, String.raw`
// 簡化 watchdog：key 序列餵狗、兩階段逾時、lock
always @(posedge clk_lp or negedge por_n)
  if (!por_n) begin cnt <= 0; stage <= 0; armed <= 0; end
  else if (kick_ok) begin cnt <= 0; stage <= 0; end        // 收到 0x5555 → 0xAAAA 序列
  else if (en) begin
    if (cnt == tmo) begin cnt <= 0; stage <= stage + 1; end
    else cnt <= cnt + 1;
  end
assign wdt_irq   = en && (stage == 1);                     // 第一次逾時：中斷
assign wdt_reset = en && (stage == 2);                     // 第二次逾時：重置
// en / tmo 寫入後由 lock bit 鎖定，直到 power-on reset
`);

Q('dbg', 1, 2, 'CPU 的效能監控（PMU）與溫度/頻率監控在硬體上怎麼做？', String.raw`
= **PMU（Performance Monitoring Unit）**：CPU 內建一組**事件計數器**（cycles、instructions retired、cache miss、branch mispredict、stall cycles…），軟體選擇事件並讀取計數，用於效能分析（Linux «perf»）。系統層也常有**匯流排/記憶體控制器的頻寬與延遲計數器**。**溫度與頻率監控**：晶片內放**溫度感測器（thermal sensor）**與**製程/電壓監測（ring oscillator、critical path monitor）**，超過門檻時觸發中斷或**硬體自動降頻（thermal throttling）**，保護晶片並配合 DVFS。

設計要點：
- PMU 計數器要能溢位中斷、可由特權等級控制存取（避免使用者程式利用 PMU 做側通道攻擊，例如精確計時 cache 行為）。
- 熱保護要有**軟體無法關閉的硬體最後防線**（例如 thermal trip 直接關電或重置）。
- 溫度感測器的取樣與平均、遲滯（hysteresis）避免頻繁切換。

> 安全角度：Secure world 執行期間的 PMU 事件不應被 Non-secure 觀察（Arm 有相關控制位，例如禁止在 Secure state 計數）。
`);

Q('dbg', 1, 1, '軟體的 D-Bus 是什麼？在嵌入式 Linux / OpenBMC 中扮演什麼角色？', String.raw`
= **D-Bus** 是 Linux 上的**行程間通訊（IPC）系統**：各個 daemon 透過一個訊息匯流排（bus daemon 或 systemd 內建）以**物件（object path）、介面（interface）、方法（method）、訊號（signal）、屬性（property）**的模型互相呼叫與通知。分 **system bus**（系統服務）和 **session bus**（使用者工作階段）。在 **OpenBMC**（伺服器的基板管理控制器韌體）中，**幾乎所有硬體資訊都透過 D-Bus 交換**：感測器（溫度、電壓、風扇）、電源狀態、CPU 狀態、事件與錯誤 log 都以 D-Bus 物件呈現，Redfish / IPMI 介面再從 D-Bus 讀取。

常用除錯工具：
- «busctl tree <service>»：列出服務的物件樹。
- «busctl introspect <service> <path>»：看介面、方法、屬性。
- «busctl get-property / set-property / call»：讀寫屬性、呼叫方法。
- «dbus-monitor --system»：監看匯流排上所有訊息（找誰發了什麼訊號）。

> 對數位 IC 工程師的關聯：伺服器/BMC 晶片的硬體感測器、錯誤暫存器最後會被這些軟體讀取並發布到 D-Bus，設計暫存器與中斷時要考慮軟體如何輪詢與通報。
`, String.raw`
busctl tree xyz.openbmc_project.HwmonTempSensor
busctl introspect xyz.openbmc_project.HwmonTempSensor /xyz/openbmc_project/sensors/temperature/CPU0_Temp
busctl get-property xyz.openbmc_project.HwmonTempSensor \
    /xyz/openbmc_project/sensors/temperature/CPU0_Temp xyz.openbmc_project.Sensor.Value Value
dbus-monitor --system "type='signal',interface='org.freedesktop.DBus.Properties'"
`, 'txt');

Q('dbg', 1, 2, '在伺服器 / BMC 系統中，CPU 監控（CPUM）通常監控哪些東西？硬體上怎麼取得這些資訊？', String.raw`
= BMC 上的 CPU 監控通常追蹤：**CPU 溫度（含各核心與 package）**、**功耗與電壓**、**CPU 是否在位與型號**、**錯誤事件（MCE / machine check、IERR、CATERR）**、**當機偵測（POST code 停住、heartbeat 消失）**、**降頻狀態（thermal throttling、PROCHOT）**。硬體取得方式：**PECI（Intel Platform Environment Control Interface）** 或廠商的 sideband 介面讀取 CPU 內部溫度與錯誤、**I2C/SMBus 的 VR（電壓調節器）與溫度感測器**、**GPIO（PROCHOT#、CATERR#、THERMTRIP# 等訊號）**、**POST code port**、以及 **eSPI / LPC** 等主機介面。

資料流（OpenBMC 為例）：
- 硬體 → kernel driver（hwmon、peci、gpio）→ 監控 daemon 讀取 → 以 D-Bus 物件發布 → Redfish / IPMI / Web UI 呈現，並觸發風扇控制或事件紀錄。

對 SoC 設計者的啟示：
- 晶片要提供**可被外部管理控制器讀取的 sideband 介面**（溫度、錯誤狀態、重置原因），且不依賴主 CPU 正常運作。
- 錯誤暫存器要 **sticky**（重置後仍保留，或保存在 always-on 區），才能事後分析。
`);

// ---------------- 硬體亂數產生（總整理） ----------------
Q('cry', 3, 2, '硬體怎麼產生亂數？請從熵源到輸出完整說明（TRNG、PRNG、DRBG 的關係）。', String.raw`
= 硬體亂數分兩大類：**TRNG（真亂數，來自物理隨機現象）**和 **PRNG / DRBG（偽亂數，用演算法從 seed 展開）**。安全晶片的標準架構是：**物理熵源 → 數位化取樣 → 健康測試 → 後處理（conditioning）→ 用它當 seed 餵給 DRBG → 輸出**。TRNG 提供「不可預測性」，DRBG 提供「速度與統計品質」，兩者缺一不可。

**1. 熵源（entropy source）常見種類**
| 熵源 | 原理 | 特點 |
| Ring oscillator jitter | 自由振盪 RO 的週期抖動（熱雜訊）累積，用另一個時脈取樣 | 全數位、可用標準 cell，最常見；要防頻率注入鎖相 |
| 亞穩態（metastability） | 讓 FF 或交叉耦合電路在不確定狀態解析成 0/1 | 速度快；需要校準偏差（bias） |
| 熱雜訊 / 電阻雜訊 + 比較器 | 放大類比雜訊再比較 | 類比電路，品質好但設計難 |
| SRAM 上電狀態 | SRAM cell 上電時隨機落在 0 或 1 | 只適合一次性取熵（開機 seed）或 PUF |
| 振盪器取樣振盪器 | 快振盪器被慢、抖動大的振盪器取樣 | 經典做法 |

**2. 數位化取樣**：把熵源輸出用系統時脈取樣成原始位元（raw bits），通常有偏差、相關性，**每 bit 的熵 < 1**。

**3. 健康測試（health tests）**：持續監測熵源是否故障或被攻擊（SP 800-90B 的 **Repetition Count Test、Adaptive Proportion Test**，加上啟動測試）。失效就停止輸出並告警。

**4. 後處理（conditioning）**：用 **SHA-256、AES-CBC-MAC** 等把多倍的原始熵壓縮成「全熵（full entropy）」輸出；簡單的 **von Neumann 校正**或 XOR 只能去偏差，不足以應付相關性。

**5. DRBG（SP 800-90A）**：**CTR_DRBG（AES）、Hash_DRBG、HMAC_DRBG**。用 TRNG 輸出當 seed，高速產生密碼學安全亂數，並定期 **reseed**；具備前向/後向安全性。

**6. 不能當密碼學亂數的**：**LFSR / 線性 PRNG**（觀察 2N bit 就能預測）、**計數器、時間戳記**。LFSR 只適合 BIST、擾頻、低安全需求的雜訊或在 masking 中當「由 TRNG 頻繁 reseed 的輕量 PRNG」。

**評估與認證**：
- **SP 800-90B** 熵估計（min-entropy）、**AIS-31**（需要隨機模型證明熵下限）、統計測試（SP 800-22、Dieharder）只能當輔助——通過統計測試不代表不可預測。
- 攻擊面：頻率/EM 注入讓 RO 鎖相、極端溫度電壓降低熵、故障注入讓 DRBG 狀態固定 → 靠健康測試、環境感測器與冗餘偵測。

> 面試回答節奏：「熵源 → 取樣 → 健康測試 → conditioning → DRBG」五步驟講清楚，再補一句「LFSR 不是密碼學亂數」，就是完整答案。
`, String.raw`
// RO-based 原始位元產生（概念；RO 需手動實例化並 dont_touch）
// 多個不同長度的 RO XOR 後，用系統時脈取樣，再經同步與分頻
wire ro_mix = ro0 ^ ro1 ^ ro2 ^ ro3;            // 各 RO 頻率不同、彼此不相關
reg  s1, s2;                                     // 取樣（刻意的非同步取樣，CDC waiver）
always @(posedge clk) begin s1 <= ro_mix; s2 <= s1; end
// 每隔 DIV 個時脈取一個 bit，讓 jitter 有時間累積
always @(posedge clk or negedge rst_n)
  if (!rst_n) begin div_cnt <= 0; raw_vld <= 0; end
  else begin
    div_cnt <= div_cnt + 1;
    raw_vld <= (div_cnt == 0);
    if (div_cnt == 0) raw_bit <= s2;
  end
// raw_bit → 健康測試（RCT/APT）→ conditioning（SHA-256）→ CTR_DRBG seed
`);

Q('cry', 1, 3, '亞穩態型 TRNG 與 SRAM 上電亂數怎麼運作？各有什麼限制？', String.raw`
= **亞穩態型 TRNG**：把一個雙穩態電路（例如交叉耦合反相器，或讓 FF 的資料與時脈同時變化）**強迫進入中間狀態後釋放**，由熱雜訊決定它解析成 0 或 1。速度可以很高（每個時脈一個 bit），但**製程不對稱會造成強烈偏差（bias）**，需要**回授校準**（例如可調延遲或負載，讓 0/1 機率接近 50%）。**SRAM 上電亂數**：SRAM cell 上電時，兩個反相器的微小不匹配與雜訊決定它停在 0 或 1；**大部分 cell 每次上電結果固定（可當 PUF 指紋），只有少數 cell 是隨機的**，可以從中萃取開機 seed。

比較與限制：
| 項目 | 亞穩態 TRNG | SRAM 上電 |
| 產生速度 | 高（持續產生） | 只在上電一次 |
| 主要問題 | bias、對 PVT 敏感、需要校準 | 熵很少（大部分 bit 穩定）、上電條件可被控制（溫度、上電斜率） |
| 用途 | 主要熵源 | 開機早期 seed、PUF |

共同要求：
- 都需要**健康測試與 conditioning**，不能直接使用原始位元。
- 都要防止攻擊者操控環境（溫度、電壓、電源上升時間）降低熵。
`);
})();
// ================= 數位 IC 面試題庫：0-In（Questa）CDC 錯誤種類與報告解讀 =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

Q('cdc', 2, 2, '0-In CDC（Questa CDC）是什麼？完整的分析流程是什麼？', String.raw`
= **0-In CDC** 是 Mentor（現 Siemens EDA）的 CDC 驗證工具，後來整合成 **Questa CDC**（同系列還有 Questa RDC、動態的 **CDC-FX** 亞穩態注入模擬）。它對 RTL 做**靜態結構分析**：找出所有跨時脈路徑、辨識同步結構（scheme），把每條 crossing 分類成**違規（Violation）、注意（Caution）、評估/已辨識（Evaluation）**等，並可對 handshake / FIFO / gray 等結構產生 **protocol assertion** 做 formal 或模擬驗證。

典型流程：
1. **準備**：filelist、top、黑盒子（SRAM、類比 IP 用 model 或宣告 black box）。
2. **Setup / 約束（directives）**：宣告時脈（哪些是同一群、哪些非同步）、reset、輸入輸出埠屬於哪個時脈域、常數（test_mode=0）、準靜態訊號。
3. **編譯與分析**：工具推論時脈樹、reset 樹，辨識每條 crossing 的 scheme。
4. **先看 setup 問題**：未定義時脈、推論出來的意外時脈、port 沒有時脈域、組合迴路 → 先修約束，否則後面的報告都不可信。
5. **Review 報告**：逐條處理 Violation → Caution → 確認 Evaluation 的 scheme 是否符合設計意圖。
6. **修 RTL 或寫 waiver**（附理由、經 review）。
7. **Protocol / formal**：驗證 handshake、FIFO 指標 gray 性質、資料穩定等假設。
8. **CDC-FX**：動態亞穩態注入模擬（見動態 CDC 題）。

> 面試時強調「**先清 setup，再看 violation**」，因為時脈或約束錯了，crossing 分類全部失真。
`);

Q('cdc', 3, 2, '0-In / Questa CDC 報告中常見的錯誤種類有哪些？各代表什麼、怎麼修？', String.raw`
= 常見類別（名稱以 Questa CDC 為例，實際名稱與嚴重度依版本與設定）：**缺少同步器（no_sync）**、**多 bit 用單 bit 同步器（multi_bits / bus 用 two_dff）**、**同步器前有組合邏輯（combo_logic）**、**再匯聚（reconvergence）**、**重複同步（redundant / series_redundant）**、**非同步 reset 未同步（async_reset_no_sync）**、**快到慢脈衝可能遺失（pulse 寬度）**、**clock gating / clock mux glitch** 相關，以及被辨識為正確結構的 **two_dff、dmux、pulse_sync、handshake、fifo** 等（通常歸在 Evaluation）。

| 類別（常見名稱） | 意義 | 常見修法 |
| no_sync | 訊號跨時脈卻沒有任何同步結構 | 加 2-FF / pulse sync / handshake；若是準靜態設定訊號，宣告 stable 並寫 waiver |
| multi_bits | 多個相關 bit 各自用 2-FF 同步，可能取到不一致組合 | 改 gray code、MUX/enable 同步、handshake、AFIFO |
| combo_logic | 來源 FF 與同步器之間有組合邏輯（glitch 風險） | 先在來源時脈暫存再同步 |
| reconvergence | 分別同步的訊號在目的端再組合使用 | 合併成單一同步訊號或用 gray/handshake |
| redundant | 同一來源訊號被同步多次 | 同步一次再 fanout |
| series_redundant | 已同步的訊號又被同步一次 | 移除多餘同步器（或確認是刻意的三級同步） |
| async_reset_no_sync | 非同步 reset 釋放沒有經過 reset synchronizer | 加 reset synchronizer（非同步 assert、同步 deassert） |
| 脈衝寬度（fast-to-slow） | 快時脈的單拍訊號送到慢時脈可能被漏掉 | toggle 同步、pulse stretch、handshake |
| dmux / two_dff / pulse_sync / handshake / fifo | 工具辨識到的同步結構（通常 Evaluation） | 確認符合設計意圖，必要時跑 protocol 檢查 |

判斷要點：
- **Violation 不一定是 bug**（例如準靜態訊號），**Evaluation 也不一定安全**（例如工具把資料路徑誤判為 dmux，但 enable 時序其實不保證資料穩定）。
- 每一條 waiver 都要能說出「**為什麼這條路徑在功能上安全**」。
`);

Q('cdc', 3, 2, '拿到一份 0-In / Questa CDC 的 rpt，要怎麼閱讀與處理？', String.raw`
= 閱讀順序：**(1) 設計與時脈摘要**（時脈群組、推論出的時脈、reset、未約束 port）→ **(2) Setup 問題**（未定義/意外時脈、port domain 缺漏、黑盒子）→ **(3) Crossing 統計表**（各類別數量，依 Violation / Caution / Evaluation 分）→ **(4) 逐條明細**：每條 crossing 會列出 **傳送端時脈與訊號（Tx）、接收端時脈與訊號（Rx）、辨識出的 scheme / 違規類型、所在階層與路徑**。處理時**依類別批次分析**，在 GUI（或 Visualizer）中**追 schematic 路徑**確認，最後修 RTL 或寫 waiver。

逐條判讀的問題清單：
1. Tx 時脈和 Rx 時脈真的是非同步嗎？（若其實同源，應修約束而不是 waive。）
2. 訊號是單 bit 控制、多 bit 資料，還是準靜態設定？
3. 路徑上有沒有組合邏輯、MUX、reconvergence？
4. 若是多 bit：有沒有 enable/req 保證資料穩定？enable 本身有沒有正確同步？
5. 設計文件是否說明這條 crossing 的使用限制（例如「只在 idle 時寫入」）？

處理策略：
- **數量很多時先找共同根因**：例如一個 port 沒宣告時脈域，可能造成數百條 no_sync。
- **一類一類處理**，不要逐條亂看。
- **Waiver 要精確**：指定到訊號或模組實例，不要用萬用字元大範圍 waive；附理由、reviewer、日期。
- **每次 RTL 改版重跑並比較差異**（新增的 crossing 要特別 review）。
- 最終 sign-off：Violation 為 0（或全部有核准的 waiver），Caution 全部 review，Evaluation 中的資料同步結構有 protocol 檢查。
`);

Q('cdc', 2, 3, 'CDC 工具常見的誤報（false violation）有哪些？要用約束還是 waiver 處理？', String.raw`
= 常見誤報來源：**時脈關係宣告錯誤**（同源時脈被當成非同步、或工具自己推論出意外的時脈）、**準靜態（quasi-static）設定訊號**（上電或 idle 時設定、運作中不變）、**測試模式路徑**（scan / BIST 在功能模式不會發生）、**黑盒子或類比介面的時脈域不明**、**工具無法辨識的自訂同步結構**。原則：**能用約束（directive）描述事實的，就不要用 waiver**；waiver 用於「結構上確實不符規則，但經分析功能安全」的少數情況。

處理方式：
| 情況 | 建議 |
| 同源分頻時脈被報非同步 | 修正時脈宣告（同一群組 / generated clock） |
| test_mode 相關路徑 | 宣告常數（例如 test_mode = 0）讓工具排除 |
| 準靜態設定暫存器 | 宣告為 stable / static 訊號（語法依工具，例如 Questa 的 cdc signal 類 directive），並在 RTL 加 SVA 檢查「運作中不變」或用硬體鎖 |
| port 時脈域不明 | 宣告 port 所屬時脈 |
| 自訂同步器 | 宣告為 synchronizer cell / 自訂 scheme，或改用團隊標準元件 |
| 確實不符規則但安全 | Waiver（精確範圍 + 理由 + review） |

! 陷阱：用 waiver 掩蓋真正的 multi_bits 或 reconvergence 問題，晶片回來才發現偶發錯誤。**準靜態的假設一定要有驗證或硬體保證**，不能只靠口頭約定。
`);
})();
// ================= 數位 IC 面試題庫：gvim 進階技巧 =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

Q('vim', 3, 1, 'Vim 有哪些高效率的移動與文字物件（text object）操作？', String.raw`
= 核心概念是 **「操作符 + 動作/文字物件」**：例如 «d»（刪）、«c»（改）、«y»（複製）、«v»（選取）搭配 **動作**（«w»、«e»、«f»、«t»、«%»、«}»）或 **文字物件**（«iw»、«aw»、«i(»、«a"»、«it»、«ip»）。文字物件以「游標所在的整個單元」為範圍，不用先移到開頭，是 vim 最省時間的功能。

常用動作：
| 指令 | 作用 |
| «f(» / «t(» | 移到本行下一個 ( 上 / 前一格；«;» «,» 重複 |
| «%» | 在配對括號、begin/end（需 matchit）之間跳躍 |
| «*» / «#» | 向下 / 向上搜尋游標下的單字 |
| «gd» | 跳到變數的區域定義 |
| «{» «}» | 段落移動 |
| «H» «M» «L» | 跳到畫面上/中/下 |
| «Ctrl-o» / «Ctrl-i» | 跳回 / 跳前（jump list） |
| «''» | 回到上一次跳躍的位置 |
| «ma» / «'a» | 設定標記 a / 跳回標記所在行 |

常用文字物件：
| 指令 | 作用 |
| «ciw» | 改掉游標所在的單字 |
| «di(» / «da(» | 刪掉括號內 / 含括號 |
| «ci"» | 改掉引號內字串 |
| «yip» | 複製整個段落 |
| «vi[» | 選取中括號內（例如位寬 [31:0]） |

> Verilog 例：游標在 «data_in[7:0]» 的 7 上，«ci[» 直接改位寬；在 port 名稱上 «*» 找所有使用處。
`);

Q('vim', 3, 2, 'Vim 的進階搜尋取代怎麼寫？（群組、\\v、範圍、:g 全域命令）', String.raw`
= 基本 «:[範圍]s/樣式/取代/[旗標]»；進階技巧：**群組 «\(...\)» 與 «\1»** 重排內容、**«\v»（very magic）** 讓正規式少寫反斜線、**«&»** 代表整個匹配、**«\=»** 用運算式產生取代結果（例如遞增編號）、**範圍**（«%»、«'<,'>»、«10,20»、«.,+5»、«/start/,/end/»）、**旗標**（«g» 全部、«c» 逐一確認、«i» 不分大小寫）；**«:g/樣式/命令»** 對所有匹配行執行命令，**«:v/樣式/命令»** 對不匹配的行執行。

實用例子：
| 需求 | 指令 |
| 把 «input wire [7:0] a,» 改成 «.a(a),» | «:%s/\v^\s*(input|output|inout)\s+(wire|reg|logic)?\s*(\[[^]]*\])?\s*(\w+).*/    .\4(\4),/» |
| 刪除所有註解行 | «:g/^\s*\/\//d» |
| 刪除空白行 | «:g/^\s*$/d» |
| 只保留含 assert 的行 | «:v/assert/d» |
| 把所有 reg 改 logic（確認） | «:%s/\<reg\>/logic/gc» |
| 行尾空白清除 | «:%s/\s\+$//e» |
| 每行加遞增編號 | «:let i=0 | g/^/s/^/\=printf("%03d ", i)/ | let i+=1» |
| 交換 a 和 b 的位置 | «:%s/\v(\w+)\s*\=\s*(\w+)/\2 = \1/» |

小技巧：
- 先用 «/樣式» 測試匹配，再用 «:%s//取代/g»（空樣式代表上一次搜尋）。
- «\<word\>» 匹配完整單字，避免改到 «reg_a»。
- 加 «e» 旗標避免沒匹配時報錯（在巨集中很有用）。
`);

Q('vim', 3, 2, 'Vim 巨集（macro）怎麼錄製與套用？有哪些進階用法？', String.raw`
= «q{暫存器}» 開始錄製、操作、«q» 結束；«@{暫存器}» 執行、«@@» 重複上一次、«10@a» 執行 10 次。進階：**對選取範圍每行執行巨集 «:'<,'>normal @a»**、**對符合樣式的行執行 «:g/樣式/normal @a»**、**遞迴巨集**（巨集最後呼叫自己，直到搜尋失敗停止）、**直接編輯巨集內容**（巨集存在暫存器中，可以 «"ap» 貼出來修改再 «"ay$» 存回）。

寫好巨集的原則：
1. **從固定位置開始**（例如 «0» 或 «^» 回到行首），結束時**移到下一個要處理的位置**（例如 «j»）。
2. 用**相對動作**（«w»、«f,»、«t)»）而非固定欄位，適應每行長度不同。
3. 搜尋失敗會讓巨集停止，可以利用這點讓遞迴巨集自動結束。

例子：把一列 «signal_a,» 轉成 «assign signal_a_q = signal_a;»
- 錄製：«qa0iassign <Esc>wyiwA_q = <Esc>pA;<Esc>xjq»（依實際內容調整）
- 套用到 50 行：«50@a» 或選取後 «:'<,'>normal @a»。
`);

Q('vim', 3, 1, '區塊選取（Ctrl-v）和欄位編輯有哪些技巧？如何快速產生遞增編號？', String.raw`
= **«Ctrl-v»** 進入**矩形區塊選取**，可以對多行同一欄位一起操作：**«I»** 在區塊前插入、**«A»** 在區塊後附加（«$A» 在每行行尾附加）、**«c»** 改掉區塊內容、**«r»** 全部替換成某字元、**«>»/«<»** 縮排、**«o»** 切換選取的角落。**遞增編號**：先在多行產生相同數字，選取後 **«g Ctrl-a»** 會產生 1、2、3… 遞增序列（«Ctrl-a» 是全部加 1）。

常見用法：
| 需求 | 操作 |
| 多行開頭加 «// » | «Ctrl-v» 選行 → «I// <Esc>» |
| 多行行尾加 «,» | «Ctrl-v» 選行 → «$A,<Esc>» |
| 刪除一個欄位 | «Ctrl-v» 選欄 → «d» |
| 產生 «data[0]..data[15]» | 寫一行 «data[0]»，複製 15 行，選取數字欄 → «g Ctrl-a» |
| 改多個 instance 的同一參數 | 選欄 → «c» 新值 |
| 數字 +8（位址遞增） | 選取 → «8 g Ctrl-a» |

> 注意：在 gvim 的 Windows 版本中 «Ctrl-v» 可能被對應成貼上，這時用 «Ctrl-q» 進入區塊選取。
`);

Q('vim', 2, 2, 'Vim 的暫存器（register）怎麼用？插入模式下怎麼貼上？', String.raw`
= Vim 有多個暫存器：**«"»** 預設（unnamed）、**«"0»** 最近一次 yank（不會被刪除覆蓋）、**«"1»~«"9»** 最近的刪除歷史、**«"a»~«"z»** 具名暫存器（大寫 «"A» 是附加）、**«"+»** 系統剪貼簿（gvim）、**«"*»** 選取區（X11 primary）、**«"/»** 上次搜尋、**«":»** 上次命令、**«"_»** 黑洞（刪除但不影響其他暫存器）。用 **«:reg»** 查看內容；**插入模式下 «Ctrl-r {暫存器}»** 直接貼上。

常見情境：
- 複製後又刪了別的東西，想貼原本複製的：«"0p»。
- 收集多段文字：«"ayy» 再 «"Ayy» 附加。
- 和其他程式交換：«"+y» 複製到系統剪貼簿、«"+p» 貼上。
- 刪除但不覆蓋剪貼內容：«"_d»。
- 在命令列貼上游標下的字：«:» 後按 «Ctrl-r Ctrl-w»。
- 重複上一條 ex 命令：«@:»。
`);

Q('vim', 2, 1, 'Vim 怎麼同時看多個檔案、比較檔案差異（vimdiff）？', String.raw`
= **分割視窗**：«:sp 檔名»（水平）、«:vsp 檔名»（垂直），«Ctrl-w h/j/k/l» 切換、«Ctrl-w =» 平均大小、«Ctrl-w o» 只留目前視窗。**Buffer**：«:ls» 列出、«:b 名稱/編號» 切換、«:bn»/«:bp» 前後。**Tab**：«:tabnew»、«gt»/«gT»。**比較差異**：«gvim -d a.v b.v»（或 «vimdiff»），在 diff 模式中 **«]c»/«[c»** 跳到下一個/上一個差異、**«do»**（diff obtain）從對面取得、**«dp»**（diff put）推到對面、«:diffupdate» 重新比較。

實用情境：
- 比較 RTL 修改前後、比較兩版 SDC、比較 golden log 與失敗 log。
- «:windo set scrollbind» 讓多個視窗同步捲動（比對兩份報告）。
- 不同目錄的同名檔：«:vert diffsplit ../old/aes_core.v»。
- 忽略空白差異：«:set diffopt+=iwhite»。
`);

Q('vim', 2, 2, '寫 Verilog 時，怎麼用 ctags、quickfix 和 :make 提高效率？', String.raw`
= **ctags**：«ctags -R --languages=Verilog,SystemVerilog .» 產生 tags 檔，在 vim 中 **«Ctrl-]»** 跳到 module / 訊號定義、**«Ctrl-t»** 跳回、**«:tag 名稱»** 直接跳、**«g]»** 列出多個同名定義。**Quickfix**：設定 «makeprg» 為編譯/lint 指令，執行 **«:make»** 後，錯誤會進 quickfix list，**«:copen»** 開清單、**«:cn»/«:cp»** 在錯誤之間跳轉，直接定位到檔案與行號。**«:vimgrep»** 或外部 grep 也能把結果放進 quickfix。

設定例：
- «set makeprg=vlog\ -sv\ -f\ filelist.f»（Questa 編譯）或 «verilator\ --lint-only\ -f\ filelist.f»。
- «errorformat» 要配合工具輸出格式，例如 Verilator：«set errorformat=%%%trror-%.%#:\ %f:%l:%c:\ %m,%%%tarning-%.%#:\ %f:%l:%c:\ %m»。
- «:vimgrep /u_aes_core/ **/*.sv» 再 «:copen» 看所有 instance 位置。

其他：
- **matchit**（«:packadd matchit»）讓 «%» 能在 begin/end、module/endmodule、case/endcase 之間跳。
- 語法高亮與縮排外掛（例如 verilog_systemverilog.vim）。
`, String.raw`
" ~/.vimrc 片段
set tags=./tags;,tags
packadd! matchit
set makeprg=verilator\ --lint-only\ -Wall\ -f\ filelist.f
nnoremap <F5> :make<CR>:copen<CR>
nnoremap <F6> :cn<CR>
nnoremap <F7> :cp<CR>
`, 'txt');

Q('vim', 2, 1, '有哪些推薦的 .vimrc 設定與自訂快捷鍵？', String.raw`
= 常用設定：**行號與相對行號**（number、relativenumber）、**搜尋高亮與遞增搜尋**（hlsearch、incsearch、ignorecase + smartcase）、**縮排**（expandtab、shiftwidth、tabstop、autoindent）、**顯示不可見字元**（list、listchars，抓 TAB 和行尾空白）、**語法高亮**、**持久化 undo**（undofile），以及**自訂映射（map）**把常用操作綁到快捷鍵。

範例中的映射說明：
- «<leader>w» 存檔、«<leader>h» 取消搜尋高亮。
- F2 切換貼上模式（避免貼上時自動縮排亂掉）。
- 一鍵清除行尾空白、一鍵產生 Verilog always 樣板（abbreviation / iabbrev）。

> 團隊分享 .vimrc 時注意：不要覆寫別人習慣的預設鍵，個人化映射放在 «<leader>» 底下。
`, String.raw`
syntax on
filetype plugin indent on
set number relativenumber
set hlsearch incsearch ignorecase smartcase
set expandtab shiftwidth=2 tabstop=2 autoindent
set list listchars=tab:>-,trail:~
set undofile undodir=~/.vim/undo
set cursorline colorcolumn=120
let mapleader=","
nnoremap <leader>w :w<CR>
nnoremap <leader>h :nohlsearch<CR>
nnoremap <leader>s :%s/\s\+$//e<CR>
set pastetoggle=<F2>
" 輸入 alwaysff 後按空白展開成 always_ff 樣板
iabbrev alwaysff always_ff @(posedge clk or negedge rst_n)<CR>if (!rst_n) begin<CR>end else begin<CR>end
`, 'txt');

Q('vim', 2, 2, '怎麼在 Vim 裡呼叫外部命令處理文字？（排序、對齊、讀入命令輸出）', String.raw`
= **«:{範圍}!命令»** 把選取的文字當作外部命令的輸入，並用輸出**取代**原文字（filter）；**«:r !命令»** 把命令輸出**插入**到游標下方；**«:!命令»** 只執行不改文字。搭配 Unix 工具可以快速**排序、去重、對齊欄位、計算**。

實用例子：
| 需求 | 指令 |
| 排序並去重選取行 | «:'<,'>!sort -u»（或 vim 內建 «:sort u»） |
| 對齊 port 宣告欄位 | «:'<,'>!column -t» |
| 插入目前日期 | «:r !date» |
| 插入檔案清單到 filelist | «:r !ls rtl/*.sv» |
| 把選取的 hex 轉成十進位 | «:'<,'>!awk '{printf "%d\n", strtonum("0x"$1)}'» |
| 數 assert 的行數 | «:!grep -c assert %»（«%» 代表目前檔名） |

注意：
- Windows 版 gvim 沒有 Unix 工具時，可以安裝 Git for Windows / Cygwin 的工具，或用 vim 內建功能（«:sort»、«:s»、vim script）。
- 用 «u» 可以還原 filter 的結果。
`);

Q('vim', 2, 2, '怎麼用 Vim 快速把 module 的 port 宣告轉成 instance 的連線？', String.raw`
= 做法：**複製 port 宣告區 → 用 «:s» 加群組把每行轉成 «.name (name),» → 處理最後一行的逗號 → 用 «column -t» 或區塊選取對齊**。也可以錄巨集，或用外掛（例如 Emacs verilog-mode 的 AUTOINST 功能在 Vim 中也有類似外掛/腳本）。

步驟：
1. 用 «yi(» 複製 module 括號內的 port 清單，貼到 instance 位置。
2. 套用取代（very magic）：
   «:'<,'>s/\v^\s*(input|output|inout)\s+(wire|reg|logic)?\s*(signed)?\s*(\[[^]]*\])?\s*(\w+)\s*,?.*/    .\5 (\5),/»
3. 最後一行去掉逗號：«$x»。
4. 對齊：«:'<,'>!column -t» 或用 Tabular / vim-easy-align 外掛以 «(» 對齊。

延伸：
- 同樣的技巧可以產生 testbench 的訊號宣告（«input» → «logic»）、UVM interface 的訊號清單、SDC 的 port 清單。
- 把這些取代指令存成 vimrc 中的自訂命令（«command! Port2Inst ...»），日後一鍵使用。
`);
})();
// ================= 數位 IC 面試題庫：DFT 架構（OCC、Scan 壓縮、階層式 DFT） =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

Q('flow', 3, 2, '什麼是 OCC（On-Chip Clock Controller）？為什麼 at-speed scan test 需要它？', String.raw`
= **OCC** 是放在 **PLL / 時脈源與功能電路之間**的測試時脈控制器。**Scan shift** 時用 ATE 提供的**慢速 shift clock**（測試機頻率有限，且要控制 shift 功耗）；**capture** 時切換到**晶片內 PLL 的高速時脈**，並**精確送出指定數量的脈衝**（例如 launch-on-capture 需要 2 個 at-speed 脈衝：launch + capture），以測試 **transition / path delay fault**。ATE 本身無法提供 GHz 級且相位精準的時脈，所以要靠 OCC。

OCC 的典型組成：
1. **Glitch-free clock MUX**：在 functional clock、shift clock、PLL capture clock 之間切換。
2. **Clock chain（控制位元暫存器）**：串在 scan chain 中，由 ATPG 載入「這次 capture 要發幾個脈衝、哪幾個 domain 要發」。
3. **同步器**：把 scan_enable 的下降（shift → capture）同步到 PLL 時脈域，作為觸發。
4. **Pulse 產生器 / 計數器**：在觸發後送出 N 個 PLL 脈衝再關閉，確保脈衝完整無 glitch。
5. **Bypass / functional mode**：功能模式下 OCC 透明，時脈直通。

流程（launch-on-capture）：
- Shift：scan_en=1，慢速 shift clock 載入向量與 clock chain。
- scan_en 拉低 → OCC 同步後送出 2 個 PLL 脈衝（launch、capture）。
- 再拉高 scan_en，慢速 shift 出結果。

> 工具：Siemens Tessent OCC、Synopsys DFTMAX 的 OCC controller；大廠通常每個主要 clock domain 一個 OCC，由 ATPG 工具（Tessent / TetraMAX）自動處理 clock chain 的設定。
`);

Q('flow', 2, 3, '多個時脈域的 at-speed capture 要怎麼處理？為什麼要每個 domain 一個 OCC？', String.raw`
= 不同 clock domain 的頻率、相位不同，若 capture 時**同時對兩個非同步 domain 發 at-speed 脈衝**，跨 domain 的路徑會出現**無法預測的時序**（ATPG 不知道結果），造成大量 X 或錯誤比較。做法：**每個 domain（或 domain group）各自一個 OCC**，由 ATPG 依向量決定**哪些 domain 這次發脈衝**；跨非同步 domain 的路徑在 at-speed 時**屏蔽（mask）或只在 stuck-at 模式下測**。

常見策略：
- **獨立 capture**：每個向量只讓一組彼此同步的 domain 發 at-speed 脈衝，其他 domain 保持不動。
- **Staggered capture**：多個 domain 依序發脈衝（例如先 domain A 再 domain B），可以同時測，但跨 domain 路徑需要時序約束或 masking。
- **同步 domain（同一 PLL 的整數倍分頻）**：可以一起測，OCC 要保留相位關係。
- **跨域路徑**：ATPG 宣告為 false path / 加 X-masking；或在 stuck-at（慢速）模式中測試其邏輯功能。

相關設定：
- ATPG 時 OCC 的 clock chain 屬於 scan 的一部分，ATPG 工具需要知道每個 OCC 的位置與脈衝控制方式（工具會自動產生 procedure / clock control 定義）。
- STA 也要有 **scan capture mode 的 SDC**，確認 at-speed 下的時序。
`);

Q('flow', 3, 2, 'Scan 壓縮（scan compression）是什麼？EDT / DFTMAX 的架構原理？', String.raw`
= 現代 SoC 有上百萬個 FF，若直接用 ATE 腳位餵 scan chain，測試資料量與測試時間都太大。**Scan 壓縮**在晶片內加入 **decompressor（解壓縮器）** 和 **compactor（壓縮器）**：ATE 只透過**少數 scan channel**（例如 8 對）輸入壓縮後的資料，decompressor（常用 **LFSR / ring generator + phase shifter**）展開成**數百到數千條短的內部 scan chain**；輸出經 **XOR 樹 compactor** 壓回少數通道。壓縮比常見 **50～200 倍**，大幅降低測試資料量與時間。

關鍵概念：
- **ATPG 向量大多數 bit 是 don't care**（只有少數 care bit 需要特定值），所以可以用線性解壓縮器以少量 seed 產生。
- **X-masking**：未知值（X，例如來自未初始化記憶體、類比、跨域）進入 XOR compactor 會污染其他鏈的結果，需要 **X 遮罩邏輯** 或設計上消除 X 來源。
- **Low-power shift**：內部鏈很多同時移位功耗很大，可以用 X-fill 策略或 shift gating 降低切換。

工具：
- **Siemens Tessent TestKompress（EDT）**、**Synopsys DFTMAX / DFTMAX Ultra**、**Cadence Modus**。

> 面試加分：說出「壓縮比受 care bit 密度、X 數量、channel 數限制；設計端要減少 X 來源（記憶體 bypass、類比 wrapper）」。
`);

Q('flow', 2, 3, '大廠常見的階層式 DFT（hierarchical DFT）架構是什麼？IEEE 1500 wrapper、IEEE 1687（IJTAG）、SSN 各扮演什麼角色？', String.raw`
= 大型 SoC 由許多 core / 子系統組成，若整顆晶片一次做 ATPG，執行時間與記憶體都爆炸，且無法重複使用。**階層式 DFT**：**每個 core 先獨立插入 DFT（scan、壓縮、OCC、MBIST）並產生自己的 ATPG 向量**，用 **wrapper** 把 core 邊界隔離；在 SoC 頂層**把 core 層級的向量重新定位（pattern retargeting）**到晶片腳位，並可**同時測多個 core**。

各標準 / 技術：
| 技術 | 角色 |
| **IEEE 1500 core wrapper** | 在 core 邊界加 wrapper cell，提供 INTEST（測 core 內部，邊界由 wrapper 控制）、EXTEST（測 core 之間的連線）、bypass 等模式，讓 core 可獨立測試 |
| **IEEE 1687（IJTAG）** | 用標準化的網路（SIB、TDR）與描述語言（ICL / PDL）存取晶片內各種「儀器」：MBIST 控制器、感測器、PLL 設定、OCC 設定，可重用、可自動 retarget |
| **IEEE 1149.1（JTAG）** | 晶片層級的 TAP，常作為 IJTAG 網路的入口 |
| **SSN（Streaming Scan Network，Tessent）** | 以**封包化（packetized）匯流排**把 scan 資料串流送到各 core，不再為每個 core 綁定固定腳位，可彈性分配頻寬、同時測多個 core |
| **Pattern retargeting** | core 層級產生的向量自動轉成頂層向量，core 設計變動時只需重跑該 core |

好處：
- ATPG 規模變小、可平行、設計與 DFT 可同時進行（shift-left）。
- 同一 core 在多顆晶片重複使用（硬核複用）。
- 測試時間可透過並行測試多個 core 降低。

測試模式：
- **Internal mode**：測 core 內部（wrapper 隔離）。
- **External mode**：測 core 之間的互連與 glue logic。
- **Bypass mode**：跳過不測的 core。
`);

Q('flow', 2, 2, '一顆大型 SoC 的完整 DFT 架構通常包含哪些部分？', String.raw`
= 典型組成：**Scan（含 OCC 與壓縮）**、**MBIST（記憶體自我測試與修復）**、**LBIST（車用/現場測試）**、**Boundary scan（IEEE 1149.1 / 1149.6 for 高速差動 I/O）**、**IJTAG 網路（存取各種測試儀器）**、**階層式 wrapper（IEEE 1500）**、**類比/混訊 IP 的測試介面（PLL、SerDes 的 BIST / loopback）**、**DFT 控制器與測試模式解碼（test mode decoder）**、**熔絲 / repair 資訊（MBIST repair 結果燒入 eFuse）**，以及 **安全機制（量產後鎖 scan、secure test access）**。

架構要點：
- **測試模式控制**：由 TAP 或專用測試腳位進入不同模式（scan、MBIST、boundary scan、PLL bypass…），test mode decoder 確保功能模式下測試邏輯關閉。
- **Clock 架構**：每個主要 domain 有 OCC；scan shift 時脈由 ATE 提供；ICG 的 test enable 接 scan_en / test_mode。
- **Reset**：測試模式下 reset 由測試控制（避免 scan 時被非同步 reset 打亂）。
- **記憶體**：MBIST 控制器依位置分群共用；記憶體在 scan 模式有 bypass 或 shadow logic 減少 X。
- **功耗**：shift 降頻、分群測試、低功耗 ATPG（避免 IR drop 造成誤判）。
- **安全**：scan 進入時清除金鑰、lifecycle 控制 scan 開放、secure scan（加密或認證）。

> 面試時畫出「TAP → IJTAG 網路 → 各 core（wrapper + EDT + OCC + MBIST）、SSN 或 scan channel 到頂層腳位」的方塊圖，就是大廠的典型 DFT 架構。
`);

Q('flow', 2, 2, '設計工程師在 RTL 階段要怎麼配合 DFT？（DFT-friendly design）', String.raw`
= RTL 階段就要避免**不可控制或不可觀察**的結構：**時脈與 reset 在測試模式下必須可由測試控制**（加 test mux、ICG 用 test_en）、**避免組合迴路與 latch**（或在測試模式打斷）、**避免內部產生的時脈/reset 沒有 bypass**、**非 scan 元件（記憶體、類比、黑盒子）要有 wrapper 或 bypass 以減少 X**、**非同步介面在測試時可固定**、**三態匯流排避免衝突**、**安全相關暫存器的 scan 策略事先規劃**。

DFT 規則檢查（DRC）常見違規：
| 違規 | 原因 | 修正 |
| Clock 不可控 | 內部除頻/gated clock 在 scan 時不受控 | 加 test clock mux、使用 ICG 的 TE |
| Async reset 不可控 | 內部產生的 reset 在 shift 時觸發 | 測試模式下 reset 由測試腳位控制 |
| 組合迴路 | RO、回授邏輯 | 測試模式打斷迴路 |
| X 來源 | 未初始化記憶體、類比輸出 | bypass / 固定值 / wrapper |
| Latch 不透明 | latch 在 scan 時阻擋 | 測試模式下讓 latch 透明或轉成 FF |
| 多驅動 / 三態衝突 | bus 衝突 | 測試模式下單一驅動 |

> 加解密 IP 額外注意：scan 進入時 key 暫存器清除、敏感暫存器是否排除在 scan chain 外、RO-TRNG 在測試模式關閉。
`);
})();
// ================= 數位 IC 面試題庫：常見名詞 100 =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const T = (n, d, k, f, l) => A.push({ c: 'term', f, l, t: n + '：是什麼？', h: '= ' + d + '\n\n> ' + k });
T('Setup time', '資料必須在時脈邊沿「之前」穩定的最短時間。', '違反 → 取到錯值；靠降頻、切管線、加快路徑修正。', 3, 1);
T('Hold time', '資料在時脈邊沿「之後」必須維持的最短時間。', '與頻率無關，晶片做出來違反就無法靠降頻救，必須在 tape-out 前修好（插 delay cell）。', 3, 1);
T('Slack', 'Required time − Arrival time，正值代表有餘裕、負值代表違規。', 'setup slack 與 hold slack 分開計算。', 3, 1);
T('WNS / TNS', 'WNS（Worst Negative Slack）最差的一條負 slack；TNS（Total Negative Slack）所有違規 slack 的總和。', 'WNS 看最難修的路徑，TNS 看違規的規模。', 2, 1);
T('Clock skew', '同一時脈到達兩個 FF 的時間差（capture − launch）。', '正 skew 幫 setup、害 hold；負 skew 相反。', 3, 1);
T('Clock jitter', '時脈邊沿相對理想位置的隨機抖動（PLL、電源雜訊造成）。', '在 STA 以 clock uncertainty 涵蓋。', 2, 1);
T('Clock uncertainty', 'STA 中扣除的保守時間，包含 jitter、CTS 前的預估 skew 與 margin。', 'CTS 前後設定不同（CTS 後移除預估 skew）。', 2, 2);
T('Clock latency', '時脈從來源到 FF 時脈腳的延遲，分 source latency 與 network latency。', 'CTS 前用估計值，CTS 後用 propagated clock 的實際值。', 2, 2);
T('OCV', 'On-Chip Variation：同一晶片不同位置的製程、電壓、溫度差異，STA 對 launch/capture 路徑套不同 derate。', '讓分析更保守，避免晶片內變異造成違規。', 3, 2);
T('AOCV', 'Advanced OCV：derate 依路徑深度與距離調整（深路徑的隨機變異會互相抵消）。', '比 flat OCV 悲觀度低。', 2, 3);
T('POCV / LVF', 'Parametric OCV：每個 cell 帶平均值與標準差，統計計算路徑延遲；LVF 是 library 中描述變異的格式。', '先進製程 sign-off 主流。', 2, 3);
T('CRPR', 'Clock Reconvergence Pessimism Removal：移除 launch 與 capture 共用時脈路徑上不真實的 OCV 悲觀量。', '不開 CRPR 會多出假違規。', 2, 3);
T('PVT corner', 'Process（SS/TT/FF）、Voltage、Temperature 的組合，sign-off 要涵蓋最差情況。', 'setup 看慢 corner、hold 看快 corner；先進製程有溫度反轉。', 3, 1);
T('MCMM', 'Multi-Corner Multi-Mode：同時分析多個 corner 與多個操作模式（功能、scan、低功耗）。', 'P&R 與 sign-off 都要 MCMM。', 2, 2);
T('Multicycle path', '設計上允許多個時脈週期才被取樣的路徑，用 set_multicycle_path 放寬。', 'setup 設 N 時 hold 要設 N−1。', 3, 2);
T('False path', '不會發生或不需要檢查的路徑，用 set_false_path 讓 STA 忽略。', '設錯會藏住真違規；CDC 多 bit 路徑應改用 max delay。', 3, 1);
T('Time borrowing', 'Latch 透明期間，前一級太慢可以借用後一級的時間。', 'latch-based 設計可自動平衡各級延遲。', 1, 3);
T('Useful skew', '刻意調整時脈延遲，把有餘裕路徑的時間借給緊的路徑。', '會讓下一級變緊、hold 更難修。', 1, 3);
T('Crosstalk / SI', '相鄰導線耦合電容造成的延遲變化（delta delay）與雜訊 glitch。', '同向切換變快（害 hold）、反向變慢（害 setup）；用 spacing/shielding 修。', 2, 3);
T('Temperature inversion', '先進製程低電壓下，低溫反而比高溫慢的現象。', 'setup 最差 corner 可能是低溫，要多簽核 corner。', 1, 3);
T('IR drop', '電流流過電源網路電阻造成的電壓下降，分靜態與動態。', 'cell 變慢、時序違規甚至功能錯誤；加寬 power grid、加 decap。', 3, 2);
T('EM（Electromigration）', '大電流密度長時間作用讓金屬原子遷移，導線變細或斷開。', '影響可靠度與壽命；依 EM 規則設定線寬。', 2, 2);
T('Decap', '去耦電容，放在電源與地之間，提供瞬間電流、抑制動態 IR drop。', '通常和 filler 一起擺放。', 1, 2);
T('Antenna effect', '製造時長金屬線收集電荷，可能擊穿連接的閘極氧化層。', '用 antenna diode 或跳層繞線修正。', 1, 2);
T('DRC', 'Design Rule Check：檢查佈局是否符合 foundry 製造規則（線寬、間距、密度）。', 'tape-out 前必須清零。', 2, 1);
T('LVS', 'Layout vs Schematic：從佈局萃取電路和 netlist 比對是否一致。', '抓短路、斷路、元件錯誤。', 2, 1);
T('Floorplan', '決定晶片/區塊大小、macro 位置、I/O 與電源規劃。', '影響後續擁擠度與時序最深。', 2, 1);
T('CTS', 'Clock Tree Synthesis：建立平衡的時脈樹，控制 skew、latency、transition。', 'CTS 後才開始修 hold。', 3, 1);
T('NDR', 'Non-Default Rule：特殊繞線規則（加寬、加大間距），常用於時脈網路。', '降低 RC 與 crosstalk。', 1, 2);
T('Congestion', '繞線資源不足的區域，導致繞不通或繞遠變慢。', '調整 floorplan、cell 密度、邏輯結構。', 2, 2);
T('Metal fill / density', '在空白處填入 dummy 金屬，讓密度均勻以利 CMP 研磨。', 'density 不均會造成製造問題。', 1, 2);
T('ECO', 'Engineering Change Order：後期對 netlist 小幅修改（功能或時序）。', 'metal-only ECO 只改金屬層，用 spare cells。', 2, 2);
T('Spare cell', '預先散佈在晶片中、未連接的閘與 FF，供 metal ECO 使用。', '省下全光罩費用。', 1, 2);
T('Tape-out', '把最終佈局資料（GDSII/OASIS）交給晶圓廠製造。', '之前要完成所有 sign-off。', 2, 1);
T('GDSII / OASIS', '晶片佈局資料的標準檔案格式。', 'OASIS 檔案較小，先進製程常用。', 1, 1);
T('Clock gating / ICG', '不需要更新時關掉時脈省動態功耗；ICG 是內含 latch + AND 的無 glitch gating cell。', '合成工具可自動把 enable 暫存器轉成 ICG。', 3, 1);
T('Power gating', '用電源開關切斷閒置區塊的電源，消除漏電。', '需要 isolation、retention、power switch。', 3, 2);
T('Isolation cell', '關電區塊的輸出在關電期間鉗位成固定值。', 'clamp 值要選安全的預設值（例如 valid=0）。', 2, 2);
T('Level shifter', '不同電壓域之間轉換訊號準位的 cell。', '低到高一定需要。', 2, 2);
T('Retention register', '關電期間用常開電源保存狀態的暫存器。', '開電後可快速恢復狀態。', 2, 2);
T('UPF', 'Unified Power Format（IEEE 1801）：描述電源意圖的標準格式。', '定義 power domain、isolation、retention、power state。', 2, 2);
T('DVFS', 'Dynamic Voltage and Frequency Scaling：依負載動態調整電壓與頻率。', '升頻前先升壓、降壓前先降頻。', 2, 2);
T('Multi-Vt', '同製程提供 HVT/SVT/LVT 等不同臨界電壓的 cell。', '關鍵路徑用 LVT、其餘用 HVT 省漏電。', 2, 1);
T('Metastability（亞穩態）', 'FF 在 setup/hold 窗內取樣到變化的資料，輸出停在不確定電位一段時間。', '跨時脈無法避免，只能用同步器降低機率。', 3, 1);
T('MTBF', 'Mean Time Between Failures：同步器平均多久失敗一次，MTBF = e^(tr/τ) / (T0·fclk·fdata)。', '與解析時間 tr 呈指數關係；多一級 FF 大幅提升 MTBF。', 3, 2);
T('Synchronizer（2-FF）', '目的時脈下串接兩個 FF，給亞穩態解析時間。', '只適用單 bit 準位訊號。', 3, 1);
T('Gray code', '相鄰值只差 1 bit 的編碼。', 'AFIFO 指標跨時脈的基礎。', 3, 1);
T('Recovery / Removal', '非同步 reset 釋放相對時脈邊沿的時序要求（類似 setup / hold）。', '用 reset synchronizer 同步釋放。', 2, 2);
T('RDC', 'Reset Domain Crossing：不同 reset 來源的 FF 之間的路徑，reset 時可能造成亞穩態。', '用 RDC 工具檢查。', 1, 3);
T('Glitch', '組合邏輯因路徑延遲不同產生的短暫錯誤脈衝。', '跨時脈、時脈、reset 路徑上要避免。', 2, 1);
T('Reconvergence', '分別同步的訊號在目的端再組合，可能看到不存在的組合。', '多 bit 相關訊號要用 gray/handshake。', 2, 3);
T('Scan chain', '把 FF 換成 scan FF 串成移位暫存器，讓內部狀態可控可觀察。', '把循序電路測試轉成組合電路測試。', 3, 2);
T('ATPG', 'Automatic Test Pattern Generation：自動產生測試向量的工具與流程。', 'Tessent、TetraMAX、Modus。', 2, 2);
T('Stuck-at fault', '節點永遠卡在 0 或 1 的故障模型。', '量產覆蓋率常要求 > 98%。', 2, 2);
T('Transition fault', '節點轉換太慢的延遲故障模型。', '需要 at-speed 測試（OCC）。', 2, 2);
T('Fault coverage', '偵測到的故障數 ÷ 總故障數。', 'test coverage 會排除不可測故障。', 2, 2);
T('OCC', 'On-Chip Clock Controller：at-speed scan 時產生精確的高速 capture 脈衝。', 'shift 用慢時脈、capture 用 PLL 時脈。', 2, 2);
T('Scan compression（EDT）', '用晶片內解壓縮器/壓縮器，以少數通道驅動大量短 scan chain。', '壓縮比 50～200 倍，降低測試時間與資料量。', 2, 2);
T('MBIST', 'Memory BIST：晶片內記憶體自我測試電路，常用 March 演算法。', '可搭配 repair。', 2, 2);
T('LBIST', 'Logic BIST：用 LFSR 產生向量、MISR 壓縮輸出做邏輯自我測試。', '車用 in-field 測試常用。', 1, 2);
T('JTAG / Boundary scan', 'IEEE 1149.1 測試存取埠，最初用於測板上連線，現在也是 debug 入口。', '量產後要鎖定或認證。', 2, 1);
T('UVM', 'Universal Verification Methodology：SystemVerilog 的標準驗證方法學與類別庫。', 'agent、sequence、scoreboard 架構。', 3, 1);
T('Constrained random', '在約束範圍內隨機產生激勵。', '找出人想不到的 corner case。', 2, 1);
T('Functional coverage', '依規格定義的功能情境覆蓋率（covergroup）。', '衡量規格是否被測到。', 3, 1);
T('Code coverage', '工具量測 RTL 程式碼被執行的程度（line、branch、toggle、FSM）。', '無法發現沒寫出來的功能。', 2, 1);
T('SVA', 'SystemVerilog Assertion：描述時序行為的斷言。', '可用於模擬與 formal。', 3, 2);
T('Formal verification', '用數學方法窮舉所有狀態證明 property。', '適合控制邏輯、安全屬性、協定。', 2, 2);
T('LEC', 'Logic Equivalence Check：形式化證明兩個設計（RTL vs netlist）功能等價。', '每次合成、DFT、ECO 後都要跑。', 2, 2);
T('GLS', 'Gate-Level Simulation：用 netlist（可帶 SDF）模擬。', '抓 X、reset、DFT 模式問題。', 2, 2);
T('X-propagation', '模擬中未知值 X 的傳播；RTL 的 X-optimism 可能掩蓋 bug。', '用 X-prop 模擬或 formal 檢查。', 1, 3);
T('Emulation', '用專用硬體平台加速大型設計的驗證（Palladium、Veloce、ZeBu）。', '可跑 OS 開機與軟硬體協同。', 1, 2);
T('Latch inference', '組合 always 中部分分支沒賦值，合成推論出 latch。', '給預設值、補 else/default。', 3, 1);
T('FSM（Moore / Mealy）', 'Moore 輸出只看狀態，Mealy 輸出看狀態加輸入。', 'Mealy 快一拍但可能 glitch。', 3, 1);
T('Pipelining', '把長組合路徑切成多段插入暫存器，提高頻率與吞吐。', '代價是延遲與面積。', 3, 2);
T('Retiming', '合成工具移動暫存器位置平衡管線延遲。', '同步器與安全相關暫存器要禁止。', 1, 3);
T('Skid buffer', '兩個 entry 的 valid/ready 暫存器，切斷 ready 組合路徑仍維持滿速。', 'register slice 的核心。', 2, 3);
T('Backpressure', '下游 ready=0 時要求上游停止送資料。', '管線要正確 stall 或靠 FIFO 吸收。', 2, 2);
T('Arbiter', '多個 requester 爭用資源時決定誰先使用的電路。', 'fixed priority、round-robin、matrix、WRR。', 3, 2);
T('LFSR', '線性回授移位暫存器，產生偽隨機序列。', 'BIST、CRC、擾頻；不是密碼學安全亂數。', 2, 2);
T('ECC / SECDED', '錯誤更正碼；SECDED 可修正 1 bit、偵測 2 bit 錯誤。', '記憶體軟錯誤保護。', 2, 2);
T('AXI outstanding', 'master 不等前一筆完成就送出多筆請求，隱藏延遲。', '同 ID 保序、不同 ID 可亂序。', 3, 2);
T('4KB boundary', 'AXI burst 不能跨 4KB 位址邊界（AHB 為 1KB）。', '保證一個 burst 只落在一個 slave。', 3, 1);
T('Burst（FIXED/INCR/WRAP）', '一次位址請求連續傳多拍資料。', 'WRAP 用於 cache line fill。', 3, 1);
T('VALID / READY handshake', 'AXI 的握手：兩者同時為 1 時傳輸完成；VALID 不能等 READY。', '避免 deadlock。', 3, 1);
T('AHB pipeline', 'AHB 位址相與資料相重疊的兩級管線。', 'slave 要在位址相鎖存位址。', 2, 1);
T('APB', '簡單的低速週邊匯流排，每筆至少 2 拍（SETUP + ACCESS）。', 'PREADY 插等待、PSLVERR 回錯誤。', 2, 1);
T('TrustZone', 'Arm 的硬體隔離技術，以 NS bit 區分 Secure 與 Non-secure world。', '需要 CPU、bus、防火牆、週邊一起支援。', 3, 2);
T('TEE / REE', 'TEE 是隔離的可信執行環境（OP-TEE），REE 是一般 OS 環境（Android/Linux）。', '敏感功能放 TEE，縮小 TCB。', 3, 1);
T('Secure boot', '開機時每一階段驗證下一階段的簽章，建立信任鏈。', '起點是 BootROM + OTP 公鑰雜湊。', 3, 2);
T('Root of Trust', '系統中無條件信任、不可修改的最底層元件。', 'BootROM、OTP、硬體 RoT 子系統。', 2, 2);
T('OTP / eFuse', '一次性燒錄記憶體，存金鑰雜湊、安全設定、lifecycle。', '燒錄後不可回復。', 2, 1);
T('PUF', '利用製程變異產生晶片唯一金鑰，不需要儲存金鑰。', '需要 helper data 與 ECC。', 2, 2);
T('TRNG', '真亂數產生器，以物理熵源（RO jitter、亞穩態、熱雜訊）產生亂數。', '要健康測試與 conditioning。', 3, 2);
T('DRBG', '以 seed 產生密碼學安全偽亂數的演算法（CTR_DRBG 等，SP 800-90A）。', '由 TRNG 定期 reseed。', 2, 2);
T('Side-channel / DPA', '從功耗、時間、電磁等物理特徵推測秘密；DPA 用統計分析大量功耗波形。', '對策：masking、hiding、constant-time。', 3, 2);
T('Masking', '把敏感值拆成多個隨機 share 運算，切斷功耗與秘密的關聯。', '硬體要考慮 glitch（TI、DOM）。', 2, 3);
T('Fault injection / DFA', '用電壓/時脈 glitch、雷射、EM 注入錯誤；DFA 用正確與錯誤輸出推出金鑰。', '對策：冗餘偵測、感測器、安全 FSM。', 3, 2);
T('Zeroization', '在錯誤、tamper、debug 等事件時確實清除所有敏感資料。', 'FIPS 140-3 重點要求。', 2, 2);
T('Key ladder', '以硬體根金鑰逐層解密/推導下一層金鑰，軟體看不到明文金鑰。', 'key slot 不可讀回、用途綁定。', 3, 2);
T('Lifecycle / RMA', '晶片生命週期狀態（TEST、DEV、PROD、RMA…）；RMA 狀態要先清除客戶秘密才開放 debug。', '狀態只能單向前進。', 2, 2);
})();
// ================= 數位 IC 面試題庫：ATPG、MBIST =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- ATPG ----------------
Q('dft', 3, 2, 'ATPG 的完整流程是什麼？需要哪些輸入、產生哪些輸出？', String.raw`
= 流程：**讀入 scan 插入後的 netlist + library 模型 → 設定測試協定（test procedure：scan 時脈、scan enable、OCC、壓縮設定）→ DRC（設計規則檢查：時脈/reset 可控、scan chain 可追蹤、X 來源）→ 建立故障清單（fault list）→ 產生向量（含壓縮）→ 故障模擬與覆蓋率報告 → 輸出測試向量（STIL / WGL）與模擬用 testbench → 向量模擬驗證（zero-delay 與帶時序）→ 交給 ATE**。

輸入：
- Gate-level netlist（含 scan 與壓縮）、cell library 的 ATPG 模型、test procedure / protocol 檔（SPF 或 Tessent 的 dofile / procedure）、DFT 插入資訊（scan chain、EDT、OCC 定義）。

輸出：
- 測試向量（STIL、WGL）、覆蓋率報告（stuck-at、transition…）、ATPG untestable / redundant fault 清單、向量驗證用的 Verilog testbench。

常見故障模型與向量集：
| 向量集 | 目的 |
| Stuck-at | 製造缺陷（短路斷路）基本篩選 |
| Transition（at-speed） | 延遲缺陷 |
| Path delay | 特定關鍵路徑的延遲 |
| Cell-aware | cell 內部缺陷 |
| Bridging | 相鄰線短路 |
| IDDQ | 靜態電流異常 |

> 工具：Siemens Tessent、Synopsys TetraMAX / TestMAX ATPG、Cadence Modus。
`);

Q('dft', 2, 3, 'ATPG 是怎麼產生一個測試向量的？什麼是 controllability、observability、D-algorithm / PODEM？', String.raw`
= 要偵測一個故障（例如節點 n stuck-at-0），向量必須做兩件事：**激發（activation / justification）**：讓 n 在正常電路中為 1（和故障值相反）；**傳遞（propagation）**：讓 n 上的差異經過後面的邏輯傳到**可觀察點**（scan FF 或輸出腳）。**Controllability** 是把節點設成特定值的難易度，**Observability** 是把節點值傳到輸出的難易度。**D-algorithm** 用 D（正常 1 / 故障 0）、D'（正常 0 / 故障 1）符號在電路中傳遞差異；**PODEM** 只在**主要輸入（含 scan FF）**上做決策並回溯，搜尋效率較好，是現代 ATPG 的基礎（加上 FAN 等改進）。

概念：
- **Sensitize path**：傳遞路徑上其他輸入要設成非控制值（例如 AND 的其他輸入為 1）。
- **Backtrack**：決策衝突時回溯嘗試其他值。
- **Untestable**：無論怎麼設都無法激發或傳遞 → 可能是冗餘邏輯（redundant）或受限於測試約束（constraint）。
- **Fault simulation**：產生一個向量後模擬它能順便偵測哪些其他故障，從清單移除，減少向量數。
- **Compaction**：合併多個向量的 care bit，降低向量數。

> 設計啟示：controllability / observability 差的節點（深層邏輯、大扇入比較器、加密 datapath 中間值）會拉低覆蓋率，可插入 **test point** 改善。
`);

Q('dft', 3, 2, 'Launch-on-Capture（LOC）和 Launch-on-Shift（LOS）有什麼不同？各有什麼優缺點？', String.raw`
= 兩者都是 **transition fault（at-speed）測試**的方法，差別在**「launch 轉換」由哪一個時脈產生**：**LOC（broadside）**：shift 完後切到功能模式，用**兩個 at-speed capture 脈衝**：第一個 launch（產生轉換）、第二個 capture。**LOS（skewed-load）**：**最後一個 shift 脈衝就當 launch**，接著 scan_enable 必須在一個 at-speed 週期內從 1 切到 0，再用一個 capture 脈衝擷取。

比較：
| 項目 | LOC | LOS |
| launch 方式 | 第一個功能時脈 | 最後一個 shift |
| scan_enable 要求 | 慢速切換即可 | 必須 at-speed 切換（SE 要像時脈一樣做樹、時序很緊） |
| 覆蓋率 | 較低（launch 值受功能邏輯限制） | 較高（launch 值可直接由 scan 控制） |
| 向量數 | 較多 | 較少 |
| 實務採用 | 最常見（配合 OCC） | 較少（SE 時序難） |

> 業界大多用 **LOC + OCC**，必要時加少量 LOS 或混合方法提升覆蓋率。
`);

Q('dft', 3, 2, 'ATPG 覆蓋率不高時，可能原因有哪些？怎麼改善？', String.raw`
= 常見原因：**X 來源太多**（未初始化記憶體、類比輸出、黑盒子、跨時脈）、**時脈/reset 不可控**、**非 scan FF 或 latch**、**測試約束**（固定的 test mode 訊號擋住某些邏輯）、**冗餘邏輯（redundant fault，本來就測不到）**、**低 controllability / observability 的深層邏輯**、**壓縮造成的 X-masking 損失**、**跨 clock domain 的 at-speed 路徑被 mask**。

改善方法：
1. **分析 untestable 原因**：ATPG 工具會分類（ATPG untestable、tied、blocked、redundant、uncontrollable），先看最大宗。
2. **消除 X 來源**：記憶體 bypass / shadow logic、黑盒子加 wrapper、類比輸出在測試模式固定。
3. **Test point insertion**：在難控制處加 control point、難觀察處加 observe point（需要面積）。
4. **修 DRC 違規**：時脈與 reset 可控、內部時脈加 bypass。
5. **調整壓縮設定**：增加 channel、改善 X 處理。
6. **多個 capture 模式 / 多時脈 capture 組合**，涵蓋跨域與不同 clock group。
7. **冗餘邏輯**：確認是真冗餘後從分母排除（test coverage），或移除冗餘邏輯。

> 安全 IP 中，被刻意排除在 scan 之外的 key 暫存器、TRNG、感測器會降低覆蓋率，需要用 BIST 或功能測試補償，並在文件中說明。
`);

Q('dft', 2, 2, 'ATPG 向量產生後要怎麼驗證？ATE 上 fail 時怎麼分析？', String.raw`
= 向量驗證：**zero-delay 序列/平行模擬**（確認向量邏輯正確、scan chain 移位正常）、**帶 SDF 的時序模擬**（確認 at-speed capture 在實際延遲下正確，特別是 OCC 與 scan_enable 時序）、**和 STA 的 scan mode SDC 一致性確認**。ATE fail 分析：先判斷是**系統性（所有晶片都 fail，向量或時序問題）**還是**個別晶片（製造缺陷）**；個別缺陷用 **scan diagnosis** 把 fail 的 scan cell 與向量回推到可疑的 net/cell，給 FA（物理分析）定位。

常見系統性問題：
- **Shift 失敗**：scan chain 斷鏈、hold 違規（shift 模式 FF 直接相連）、時脈 skew → 先跑 chain test（flush pattern）。
- **Capture 失敗**：at-speed 時序太緊（STA 沒涵蓋 scan capture mode）、OCC 設定錯誤、IR drop（測試時大量同時切換造成壓降，比功能模式嚴重）。
- **X 處理錯誤**：模擬中是 X、ATE 上是確定值造成比對錯誤。

量產上：
- 用 **shmoo**（電壓 × 頻率）找邊界。
- 降低 shift 頻率、分區測試、低功耗向量減少 IR drop 誤殺。
`);

Q('dft', 1, 3, '什麼是 scan diagnosis 和 yield learning？什麼是 cell-aware test 與 small delay defect？', String.raw`
= **Scan diagnosis**：利用 ATE 上 fail 的 scan cell 位置與向量，透過故障模擬**推回最可能的缺陷位置**（net、cell、甚至 layout 上的區域），交給 FA 做物理分析。**Yield learning**：統計大量晶片的 diagnosis 結果，找出**系統性的製程或設計弱點**（某種 cell、某種 via、某個佈局樣式），回饋給製程與設計，提升良率。**Cell-aware test**：依 cell 內部的電晶體級缺陷（短路、斷路）建立故障模型，產生傳統 stuck-at 抓不到的向量。**Small delay defect（SDD）**：只造成小延遲的缺陷，ATPG 選擇**通過該節點最長的路徑**來測試（timing-aware ATPG），以偵測微小延遲。

意義：
- 先進製程中，傳統 stuck-at + transition 已不足以達到低 DPPM（車用要求個位數 DPPM），需要 cell-aware、SDD、IDDQ 等額外向量。
- 設計端提供完整的 library 與 layout 資訊，診斷才能精準到物理位置。
`);

// ---------------- MBIST ----------------
Q('dft', 3, 2, 'MBIST 的 March 演算法是什麼？March C- 怎麼寫？能偵測哪些記憶體故障？', String.raw`
= March 演算法對**每個位址依序（遞增 ⇑ 或遞減 ⇓）**執行一組讀寫操作（march element），整個記憶體跑完一輪再進行下一個 element。**March C-**：**{⇕(w0); ⇑(r0,w1); ⇑(r1,w0); ⇓(r0,w1); ⇓(r1,w0); ⇕(r0)}**，複雜度 **10N**（N 為位址數）。能偵測 **stuck-at（SAF）、transition（TF）、位址解碼故障（AF）、多數 coupling fault（CF）**。

記號說明：
- «⇑» 位址遞增、«⇓» 遞減、«⇕» 任意順序。
- «w0» 寫 0、«r1» 讀並期望 1。
- 每個 element 內的操作在**同一個位址**上連續執行，再移到下一個位址。

記憶體故障模型：
| 故障 | 說明 |
| SAF（stuck-at） | cell 卡在 0 或 1 |
| TF（transition） | cell 無法從 0→1 或 1→0 |
| CF（coupling） | 寫某個 cell 影響另一個 cell（inversion、idempotent、state coupling） |
| AF（address decoder） | 位址解碼錯誤，存取到錯的 cell 或多個 cell |
| DRF（data retention） | 一段時間後資料流失（需要加入等待時間的 retention test） |
| Read disturb / write disturb | 讀寫干擾 |

其他常用演算法：
- **MATS+**（5N，基本 SAF/AF）、**March B**、**March SS / March LR**（更完整的 coupling 與動態故障）。
- **Checkerboard**（相鄰 cell 交錯 0/1，抓鄰近干擾）。
- 實際演算法由 MBIST 工具依記憶體類型與 foundry 建議選擇。
`);

Q('dft', 2, 2, 'MBIST 的硬體架構是什麼？大型 SoC 如何規劃 MBIST？', String.raw`
= 架構：**MBIST controller**（產生位址、資料、讀寫序列，執行 March 演算法）→ **記憶體介面 / collar**（在記憶體與功能邏輯之間的 MUX，測試模式下由 BIST 控制記憶體）→ **比較器（comparator）**（比較讀出值與期望值，記錄 fail）→ **狀態與診斷暫存器**（pass/fail、fail 位址、bitmap）→ 透過 **JTAG / IJTAG** 啟動與讀取結果。

大型 SoC 規劃：
1. **分群共用**：一個 controller 服務多個記憶體（依位置、時脈域、power domain 分群），降低面積。
2. **排程（scheduling）**：同時測太多記憶體會造成功耗與 IR drop 過大，要分批或限制同時啟動數。
3. **時脈**：在記憶體的功能時脈（at-speed）下測試，才能抓到速度相關缺陷。
4. **Power domain**：關電區域的記憶體測試前要先開電、處理 isolation。
5. **與 repair 整合**：有冗餘列/行的記憶體需要 BIRA（Built-In Redundancy Analysis）。
6. **現場測試**：車用在開機或運作中週期性執行（in-field MBIST），要能不破壞現有資料或在可接受時段執行。

工具：Siemens Tessent MemoryBIST、Synopsys STAR Memory System / SMS、Cadence Modus 的記憶體測試。
`);

Q('dft', 2, 3, '記憶體修復（memory repair）怎麼做？什麼是 BIRA、soft repair、hard repair？', String.raw`
= 大型 SRAM 常內建**冗餘列（redundant rows）/ 冗餘行（redundant columns）**。MBIST 找到故障 cell 後，**BIRA（Built-In Redundancy Analysis）** 計算**最佳的替換方案**（用哪些冗餘列/行替換故障位置），產生 **repair signature**。**Hard repair**：把 repair 資訊**燒入 eFuse**，之後每次開機自動載入並套用。**Soft repair**：每次開機時執行 MBIST + BIRA，把結果存在暫存器（不燒 fuse），適合現場或老化後新增的缺陷。

流程（量產）：
1. ATE 上執行 MBIST，收集所有記憶體的故障資訊。
2. BIRA 計算 repair 方案。
3. 燒入 eFuse（通常集中在一個 fuse box，用壓縮格式存放）。
4. 再跑一次 MBIST 驗證修復後通過。
5. 開機時 fuse controller 把 repair 資訊經 repair chain 載入各記憶體。

意義：
- 大型晶片中 SRAM 佔面積比例很高，修復可大幅提升良率。
- 冗餘數量是面積與良率的權衡。
`);

Q('dft', 1, 3, 'ROM、register file 和 retention 要怎麼測？MBIST 和功能時序有什麼關係？', String.raw`
= **ROM**：無法寫入，用 MBIST 讀出全部內容並以 **MISR 壓縮成 signature**（或 CRC），和預期值比對。**Register file / 小型 FF 陣列**：若由 FF 組成可以走 scan；若是 latch-based 或 custom array 則需要專用 BIST。**Retention（資料保持）測試**：寫入特定圖樣後**等待一段時間**（或在低電壓 retention 模式下）再讀出，檢查資料是否流失。**At-speed MBIST**：用記憶體的功能時脈執行，才能抓到讀寫速度相關的缺陷；MBIST 介面（collar 的 MUX）會進入記憶體的功能時序路徑，必須在 STA 中確認功能模式與 MBIST 模式的時序都滿足。

設計注意：
- collar MUX 增加記憶體輸入路徑延遲，關鍵路徑上的記憶體可能需要特殊處理（例如把 MUX 放在暫存器之前）。
- MBIST 模式也需要自己的 SDC（MBIST 時脈、控制訊號）。
- 低電壓 retention 測試配合 UPF 的 retention 模式驗證。
`);

Q('dft', 1, 2, 'MBIST 和 DFT 對安全晶片有什麼影響？存放金鑰的記憶體要怎麼處理？', String.raw`
= MBIST 會**寫入並讀出整個記憶體**，scan 則能**移出所有 FF 的內容**，兩者都是潛在的**秘密洩漏通道**。處理原則：**測試模式進入前清除敏感記憶體與暫存器**、**依 lifecycle 限制 MBIST / scan 的存取**（量產後只允許 pass/fail 結果，不允許讀出內容或 bitmap）、**存放金鑰的記憶體可用 FF 實作或排除在可讀出的診斷路徑外**、**MBIST 結果只輸出 pass/fail 與 fail 位址，而非資料內容**。

細節：
- 進入 MBIST 會破壞記憶體原內容（寫入測試圖樣），對 key RAM 等於一種清除，但要確保**測試前不能讀出原內容**（例如診斷模式下的 bitmap dump）。
- 現場（in-field）MBIST 在系統運作中執行時，要確保不會在測試期間讓 Non-secure 軟體看到 Secure 記憶體的測試結果細節。
- 測試存取網路（IJTAG）中，安全相關的 instrument（例如 key RAM 的 BIST、OTP 控制）要放在受保護的區段，需要認證才能存取。

> 這題結合你的加解密 IP 背景：說明「我們的 key RAM 進入 test mode 時硬體先清除，MBIST 只回報 pass/fail」。
`);
})();
// ================= 數位 IC 面試題庫：PTPX（PrimePower）功耗分析流程、UPF 詳解 =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- PTPX ----------------
Q('lp', 3, 2, 'PTPX（PrimeTime PX，現為 PrimePower）是什麼？功耗分析的完整流程是什麼？', String.raw`
= **PTPX** 是在 PrimeTime 環境中做**閘級（gate-level）功耗分析**的工具（新版名稱 **PrimePower**），沿用 STA 的 netlist、library、寄生參數與時脈資訊，再加上**切換活動（switching activity）**計算**動態功耗（switching + internal）與漏電功耗（leakage）**。流程：**開啟功耗分析 → 讀 library / netlist / link → 讀 SDC 與 SPEF → （可選）讀 UPF → 讀入切換活動（SAIF / VCD / FSDB，或 vectorless 設定）→ check_power → update_power → report_power**。

兩種分析模式：
| 模式 | 輸入 | 結果 | 用途 |
| **Averaged** | SAIF（平均 toggle rate 與 static probability）或 vectorless | 平均功耗 | 整體功耗預算、各模組比例 |
| **Time-based** | VCD / FSDB（逐時間波形） | 功耗隨時間變化的波形、峰值功耗 | 峰值電流、IR drop 情境、側通道評估 |

功耗組成（report_power 會分項列出）：
- **Switching power**：充放電 net 負載電容（和 net 電容、toggle rate、電壓平方相關）。
- **Internal power**：cell 內部的短路電流與內部節點充放電（由 library 表格查得）。
- **Leakage power**：靜態漏電（依 cell 的 Vt、狀態、溫度）。
- 也可以分 clock network、register、combinational、memory、IO 等群組。

> 準確度關鍵是**切換活動的品質**（是否來自真實工作負載、反標率高不高）與**寄生參數**（post-layout SPEF 比 WLM 準確很多）。
`, String.raw`
set_app_var power_enable_analysis true
set_app_var power_analysis_mode averaged          ;# 或 time_based
set_app_var search_path ". ./lib"
set_app_var link_path   "* std_tt0p8v25c.db sram_tt0p8v25c.db"
read_verilog top.pg.v.gz
current_design top
link_design
read_sdc     top_func.sdc
read_parasitics top.spef.gz
# load_upf top.upf                                 ;# 多電源域設計
read_saif -strip_path tb_top/u_dut top_aes_gcm.saif
report_switching_activity -list_not_annotated > rpt/not_annotated.rpt
check_power
update_power
report_power -hierarchy -levels 3 > rpt/power_hier.rpt
report_power -groups {clock_network register combinational memory} > rpt/power_group.rpt
`, 'txt');

Q('lp', 2, 2, 'PTPX 的切換活動（SAIF / VCD / FSDB）怎麼產生與使用？反標率不足怎麼辦？', String.raw`
= 切換活動來自**模擬**：RTL 或 gate-level 模擬時傾印 **SAIF**（每個 net 的 toggle count、T0/T1 時間，檔案小）或 **VCD / FSDB**（完整波形，檔案大但可做 time-based 分析）。讀入時用 **«-strip_path»** 去掉 testbench 階層前綴，讓名稱對上 netlist。**反標率（annotation coverage）**要高：沒有對上的 net 會用**預設 toggle rate 或由 PTPX 依輸入推估（propagation）**，結果較不準。

RTL vs gate-level 的活動：
- **Gate-level 模擬的 SAIF/FSDB**：名稱完全對應 netlist，最準確，但模擬慢。
- **RTL 模擬的 SAIF**：只有暫存器與 port 名稱對得上（合成後名稱可能改變，需要 name mapping，例如合成產生的 SVF / name map），組合邏輯的活動由 PTPX **向後傳遞推估**。

提高準確度：
- 用 «report_switching_activity -list_not_annotated» 找出沒對上的 net，檢查 strip_path、階層名稱、合成改名。
- 選擇**代表性工作負載**（例如 AES-GCM 連續加密、閒置、峰值），分別分析。
- 時脈網路通常用 propagated clock 計算，不依賴模擬活動。

Vectorless（沒有模擬資料時）：
- «set_switching_activity -toggle_rate 0.2 -static_probability 0.5 -base_clock CLK [all_inputs]»
- «infer_switching_activity» 等指令依設計推估，適合早期估計，但誤差大。
`);

Q('lp', 2, 3, 'Time-based 功耗分析怎麼做？峰值功耗和平均功耗分別用在哪？', String.raw`
= 設定 «power_analysis_mode time_based»，讀入 **VCD / FSDB**，PTPX 會計算**每個時間點（或每個時脈週期）的功耗**，輸出**功耗波形（可在 Verdi 等工具看）**與**峰值功耗及發生時間**。**平均功耗**用於**電池壽命、散熱與功耗預算**；**峰值功耗（瞬間電流）**用於**電源網路設計、封裝與 PDN、動態 IR drop 分析、決定 decap 數量**，以及檢查**測試模式（scan shift）**是否超出電源能力。

常用設定：
- «set_power_analysis_options -waveform_format fsdb -waveform_output pwr_wave»
- «set_power_analysis_options -cycle_accurate_clock CLK»（以時脈週期為單位計算）
- «report_power» 會列出 peak power 與時間點。

應用場景：
- **晶片啟動 / 模式切換 / clock gating 大區塊同時打開**時的電流突波（di/dt）。
- **Scan shift 功耗**：測試時大量 FF 同時翻轉，常比功能模式更高，需要限制 shift 頻率或分群。
- **安全晶片**：time-based 功耗波形可以做**矽前側通道評估**（例如對 AES 不同輸入做 TVLA），找出資料相依的洩漏時間點與模組。
`);

Q('lp', 1, 2, 'PTPX 分析多電源域（UPF）或低功耗模式時要注意什麼？', String.raw`
= 多電源域設計要**讀入 UPF（load_upf）**，讓 PTPX 知道每個 cell 屬於哪個 supply、各電源域在該情境下的**電壓與開關狀態**；**關電的電源域漏電為 0（或只剩 power switch 漏電）**、**retention register 只計保持電源的漏電**、**不同電壓域用對應電壓的 library**（多電壓 library 或 «set_voltage»）。

注意事項：
- **每個功耗模式（power state）分開分析**：例如 active、idle（clock gated）、sleep（部分關電）、deep sleep（只剩 always-on）。
- **電壓設定**：確認每個 supply net 的電壓與 library corner 一致（«report_power_domain»、«report_supply_net»）。
- **Power switch 與 isolation、level shifter 的功耗**也要計入。
- **漏電與溫度高度相關**：待機功耗通常要看高溫 corner（漏電最大）。
- 模擬波形要包含對應的低功耗序列（power-aware simulation 產生的 FSDB），才能反映 isolation、retention 等行為。
`);

// ---------------- UPF ----------------
Q('lp', 3, 2, '請寫一份典型的 UPF，並說明每個區段的意義（power domain、supply、switch、isolation、retention、level shifter、power state）。', String.raw`
= 一份 UPF 通常依序：**(1) 建立 power domain** → **(2) 定義 supply port / supply net 並連接（或用 supply set）** → **(3) 建立 power switch** → **(4) 設定 isolation 策略** → **(5) 設定 retention 策略** → **(6) 設定 level shifter 策略** → **(7) 定義 power state（power state table）**。UPF 是 **IEEE 1801**，和 RTL 分開撰寫，模擬、合成、P&R、靜態檢查、功耗分析共用同一份。

區段說明：
- **create_power_domain**：把哪些實例歸屬於哪個電源域（頂層通常是 always-on 的 PD_TOP）。
- **supply port / net / set**：描述電源與地的連接；UPF 2.0 以後常用 **supply set**（把 power、ground 打包）。
- **create_power_switch**：可關電域的開關，定義控制訊號與開/關條件。
- **set_isolation**：關電域的輸出在關電時鉗位成固定值（«-clamp_value»），由 «-isolation_signal / -isolation_sense» 控制，«-location» 指定放在 domain 內或外（parent）。
- **set_retention**：需要保存的暫存器（«-elements»），«-save_signal / -restore_signal» 指定保存/恢復控制。
- **set_level_shifter**：跨不同電壓域的訊號，«-rule low_to_high / high_to_low / both»。
- **Power state**：用 «add_power_state»（UPF 2.1+）或早期的 «create_pst / add_pst_state» 描述各電源域在每個系統模式下的開關與電壓組合；工具依此判斷哪些路徑需要 isolation / level shifter。
`, String.raw`
# ===== 1. Power domains =====
create_power_domain PD_TOP
create_power_domain PD_CRY -elements {u_crypto}           ;# 可關電的 crypto 子系統

# ===== 2. Supplies =====
create_supply_port VDD      ; create_supply_net VDD      -domain PD_TOP
create_supply_port VSS      ; create_supply_net VSS      -domain PD_TOP
create_supply_net  VDD_CRY  -domain PD_CRY
connect_supply_net VDD -ports VDD
connect_supply_net VSS -ports VSS
set_domain_supply_net PD_TOP -primary_power_net VDD     -primary_ground_net VSS
set_domain_supply_net PD_CRY -primary_power_net VDD_CRY -primary_ground_net VSS

# ===== 3. Power switch =====
create_power_switch SW_CRY -domain PD_CRY \
    -input_supply_port  {vin  VDD} \
    -output_supply_port {vout VDD_CRY} \
    -control_port       {sw_en u_pmu/cry_pwr_en} \
    -on_state           {on_st vin {sw_en}} \
    -off_state          {off_st {!sw_en}}

# ===== 4. Isolation：crypto 關電時輸出鉗位 0（例如 valid、irq、key_ready 都要是不授權值） =====
set_isolation iso_cry -domain PD_CRY -applies_to outputs -clamp_value 0 \
    -isolation_power_net VDD -isolation_ground_net VSS \
    -isolation_signal u_pmu/cry_iso_en -isolation_sense high -location parent

# ===== 5. Retention：只保存設定暫存器（金鑰不保存，關電即清除） =====
set_retention ret_cry -domain PD_CRY -elements {u_crypto/u_cfg} \
    -retention_power_net VDD -retention_ground_net VSS
set_retention_control ret_cry -domain PD_CRY \
    -save_signal {u_pmu/cry_save high} -restore_signal {u_pmu/cry_restore high}

# ===== 6. Level shifter（若 PD_CRY 電壓不同） =====
# set_level_shifter ls_cry -domain PD_CRY -applies_to both -rule both -location parent

# ===== 7. Power states =====
add_port_state VDD     -state {ON 0.80}
add_port_state VDD_CRY -state {ON 0.80} -state {OFF off}
create_pst sys_pst -supplies {VDD VDD_CRY}
add_pst_state ACTIVE -pst sys_pst -state {ON ON}
add_pst_state CRY_OFF -pst sys_pst -state {ON OFF}
`, 'txt');

Q('lp', 2, 2, 'UPF 在整個設計流程中怎麼被使用？power-aware simulation 會檢查什麼？', String.raw`
= 同一份 UPF 貫穿流程：**RTL power-aware simulation**（VCS NLP / Xcelium LP / Questa PA）→ **靜態低功耗檢查**（VC LP、Conformal LP：檢查缺少 isolation / level shifter、控制訊號來自錯誤的電源域等）→ **合成**（依 UPF 插入 isolation、level shifter、retention FF，輸出更新後的 UPF）→ **P&R**（建立電源域區域、power switch 擺放與繞線、always-on buffer）→ **LEC / power-aware LEC** → **STA 與功耗分析（PTPX）** → **sign-off 低功耗檢查**。

Power-aware simulation 檢查：
- **關電域的訊號被破壞（corruption）成 X**：確認下游有 isolation，X 不會傳到 always-on 區域。
- **Isolation 時序**：關電前先啟動 isolation、開電後再解除。
- **Retention save/restore 序列**：關電前 save、開電後 restore，狀態正確恢復。
- **Power switch 控制序列**、**reset 序列**（開電後要 reset 未保存的暫存器）。
- **控制訊號本身不能來自會關電的電源域**（否則關電時控制訊號也變 X）。

> 安全 IP 的額外檢查：關電與開電過程中，**key_valid、access_granted 等安全訊號的 isolation 鉗位值必須是「不授權」**；開電後 key 暫存器必須是清除狀態（不在 retention 中）。
`);

Q('lp', 2, 2, 'UPF 中 isolation 的 -location、-isolation_sense、clamp 值要怎麼決定？常見的 UPF 錯誤有哪些？', String.raw`
= **-location**：isolation cell 放在**被關電域內（self）**或**接收端/父域（parent / fanout）**；因為 isolation cell 必須在關電時仍有電，放在 parent（always-on）側最常見，若放在 self 則需要 always-on 的供電（isolation_power_net）。**-isolation_sense**：控制訊號為 high 或 low 時啟動 isolation。**clamp 值**：選擇**接收端的安全預設值**（0、1 或 latch 保持），例如 valid/irq/req 為 0，低有效訊號為 1。

常見 UPF 錯誤：
1. **漏掉 isolation**：關電域輸出直接進 always-on 邏輯 → 關電時 X 傳播。
2. **isolation 控制訊號來自關電域**：關電時控制訊號本身無效。
3. **clamp 值選錯**：例如把 «busy» 鉗位成 0，讓系統以為 IP 閒置而開始送資料；或把安全訊號鉗成「授權」值。
4. **漏掉 level shifter**（電壓不同的域之間）。
5. **Power state 不完整**：沒有描述某個模式，工具不知道需要處理哪些跨域路徑。
6. **Retention 範圍錯誤**：保存了不該保存的（例如金鑰）或漏掉必要的設定。
7. **UPF 與 RTL 階層名稱不一致**：RTL 改名後 UPF 的 «-elements» 指向不存在的實例。

> 面試加分：說出「我會跑靜態 LP 檢查與 power-aware simulation，並把 power state 和系統的 power management 規格對照 review」。
`);

Q('lp', 1, 2, 'UPF 有哪些版本？supply set 和 add_power_state 帶來什麼改變？', String.raw`
= UPF 標準為 **IEEE 1801**：**UPF 1.0（Accellera）**、**IEEE 1801-2009（UPF 2.0）**、**1801-2013（UPF 2.1）**、**1801-2015（UPF 3.0）**、**1801-2018（UPF 3.1）**，之後持續改版。主要演進：**supply set（把 power/ground 等相關供電打包成一個抽象物件）**、**add_power_state（以物件為中心描述電源狀態，取代早期的 PST）**、**successive refinement（逐步細化：IP 供應商提供約束 UPF，整合者再加上實作細節）**、**power model / 階層式 UPF**、**更精確的 isolation / retention 語意**。

差異：
| 舊寫法 | 新寫法 | 好處 |
| create_supply_net + set_domain_supply_net | supply set（«-supply {primary ...}»） | 抽象化，IP 可攜 |
| create_pst / add_pst_state | add_power_state | 以 domain / supply set 為中心，可描述更複雜的狀態與轉換 |
| 一份 UPF 從頭寫到尾 | successive refinement | IP 與 SoC 分工、重用 |

> 實務上不同工具支援的 UPF 版本與語法細節略有差異，團隊通常會固定一個版本與寫法規範。
`);
})();
// 低功耗補充：Retention Flip-Flop（RTFF / RFF）
(function(){
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({c, f, l, t, h, k, kt});

Q('lp', 3, 2, 'Retention flip-flop（RTFF / RFF）是什麼？內部結構長怎樣？', String.raw`
= Retention FF 是**在主電源關閉時仍能保存狀態**的正反器：在一般 FF 旁邊多一個**接 always-on 電源（VDDC / VRET）的保存單元**，關電前把狀態存進去（save），開電後再寫回（restore）。它讓 power gating 後**不用重新設定暫存器**就能快速恢復運作。

常見結構：
- **Balloon latch（氣球栓鎖）型**：主 FF 用可關的 VDD，旁邊另接一個用常開電源的小 latch。SAVE 時把 slave 的值複製到 balloon；RESTORE 時寫回 slave。
- **Live-slave（slave 常開）型**：master 接可關電源，**slave latch 直接接常開電源**，關電期間 slave 本身保持資料，不需要額外的 balloon。控制通常只有一支 RET（或 SLEEP）。

電源接法：
- 一顆 RTFF 有**兩組電源 pin**：主電源（switchable VDD）與保持電源（always-on VDDC）。
- P&R 要把 VDDC 繞到每顆 RTFF（secondary PG pin 的繞線），這是面積與繞線的主要成本。

> 面試一句話：「RTFF = 一般 FF + 一個常開電源的保存 latch，用 save/restore（或單一 retain）控制，代價是面積約多 20%～50%、需要額外電源繞線與控制序列。」
`, String.raw`
 Balloon-latch 型 RTFF（雙控制 SAVE / NRESTORE）

            VDD（可關）                         VDDC（常開）
   ┌──────────────────────────────┐      ┌──────────────────┐
 D─┤ master latch ──► slave latch ├──┬──►│  balloon latch   │
CK─┤                    ▲         │  │   │ （保存單元）     │
   └────────────────────┼─────────┘  │   └────────┬─────────┘
                        │ restore    │ SAVE 時    │
                        └────────────┼────────────┘
                                     │  NRESTORE 時寫回 slave
                                     ▼
                                     Q

 Live-slave 型 RTFF（單控制 RET）
   master latch（VDD，可關） ──► slave latch（VDDC，常開）──► Q
   RET=1：切斷 master→slave、時脈隔離，slave 自己保持資料
`, 'txt');

Q('lp', 3, 2, '請畫出 power gating + retention 的系統架構，說明每個方塊的角色。', String.raw`
= 一個可關電的電源域（例如 PD_CRY）需要：**power switch（header/footer）**把 VDD 切成可關的 VDD_SW；**RTFF** 同時接 VDD_SW 與常開的 VDDC；**isolation cell** 擋在關電域的輸出端，關電時把輸出鉗位成安全值；**PMU（在 always-on 域）**依序產生 clock gate、SAVE、ISO、PWR_EN、RESTORE 等控制；**always-on buffer** 讓控制訊號能穿過關電域。跨電壓時再加 **level shifter**。

各方塊角色：
| 方塊 | 所在電源 | 功能 |
| PMU / power controller | Always-on | 產生控制序列，等 power switch 的 ack |
| Power switch（header） | VDD → VDD_SW | 關掉域內電源，消除漏電；分段開啟避免 inrush current |
| RTFF | VDD_SW + VDDC | 關電期間保存設定狀態 |
| 一般 FF | VDD_SW | 關電後遺失，開電後靠 reset |
| Isolation cell | 常開（或接收端電源） | 關電時把輸出鉗位為 0/1，避免浮接傳到其他域 |
| Always-on buffer | VDDC | 讓 SAVE/RESTORE 等控制線穿過關電區 |
| Level shifter | 兩邊電壓 | 不同電壓域之間的訊號轉換 |

面試要點：
- 控制線（SAVE、RESTORE、ISO、PWR_EN）**全部來自 always-on 域**。
- Power switch 回傳 **ack**，PMU 要等 ack 才 restore，避免電源還沒穩就寫回。
- 安全 IP：isolation 鉗位值要是「不授權」（例如 key_valid=0），而且 key 暫存器不使用 RTFF。
`, String.raw`
                Always-on domain (VDDC)
   ┌───────────────────────────────────────────┐
   │  PMU: clk_en  SAVE  ISO  PWR_EN  NRESTORE │◄──── pwr_ack
   └───┬─────────┬─────┬─────┬────────┬───────┘          ▲
       │         │     │     │        │                  │
       │         │     │     ▼        │                  │
       │         │     │  ┌────────────────┐             │
  VDD ─┼─────────┼─────┼─►│ power switch   │─────────────┘
       │         │     │  └───────┬────────┘
       │         │     │          │ VDD_SW
       ▼         ▼     │  ┌───────▼─────────────────────────┐
     [ICG]──► RTFF (VDD_SW + VDDC) ── 一般 FF ── 組合邏輯 ──┐ │
       │       ▲ NRESTORE                                 │ │
       │       │             PD_CRY（可關電域）           │ │
       │       └──────────────────────────────────────────┼─┘
       │                                                  ▼
       │                                         [isolation cell]──► 其他電源域
       │                                               ▲ ISO
       └───────────────────────────────────────────────┘
`, 'txt');

Q('lp', 2, 2, '單控制（single-pin RET）和雙控制（SAVE / RESTORE 兩支）retention FF 有什麼差別？各自的序列？', String.raw`
= **雙控制型（SAVE、NRESTORE 分開）**：關電前拉 SAVE 一個脈波把狀態存入 balloon，開電穩定後拉 RESTORE 寫回；**時序控制彈性大**，但需要兩條控制線，PMU 序列較複雜。**單控制型（RET / RETN 一支）**：RET 有效時 FF **凍結（hold）在保存狀態並與時脈隔離**，RET 解除時自動恢復；**控制簡單、面積小**，但 RET 有效期間時脈一定要停、而且 RET 的邊沿與 clock 的關係要滿足時序。

雙控制型的序列：
1. 停時脈（clock gating）。
2. 拉 SAVE（存入）。
3. 打開 isolation。
4. 關電（power switch off）。
5. ……休眠……
6. 開電並等電源穩定（ack）。
7. 拉 RESTORE（寫回）。
8. 解除 isolation。
9. 開時脈。

單控制型的序列：
1. 停時脈。
2. RET = 1。
3. isolation on。
4. 關電。
5. 開電。
6. RET = 0。
7. isolation off。
8. 開時脈。

常見錯誤：
- **restore 前時脈已開**：FF 先抓到亂值或 reset 值。
- **reset 與 restore 衝突**：開電時 reset 先生效，把要 restore 的值蓋掉。因此 retention FF 的 reset 要定義優先權，或在 restore 期間不讓 reset 生效。
- **SAVE 時 clock 還在跑**：存到的不是穩定值。
`);

Q('lp', 2, 2, 'UPF 怎麼描述 retention？«set_retention» 和 «set_retention_control» 的重點參數？', String.raw`
= «set_retention» 指定**哪個電源域裡、哪些暫存器（«-elements»）**要做 retention，以及**保持電源**（«-retention_power_net» / «-retention_supply»）；«set_retention_control» 指定 **save / restore（或單一 retain）控制訊號與有效極性**。合成工具依此把一般 FF **換成 library 中對應型別的 RTFF**（«map_retention_cell» 可指定 cell 或 lib_cell_type）。

重點：
- **«-elements»**：只列要保存的暫存器。沒列到的 FF 關電後會遺失，開電後要靠 reset 回到初始值。
- **«-save_signal {sig high}» / «-restore_signal {sig low}»**：雙控制型；單控制型用 retention 控制的 «-retention_signal» 寫法（依 UPF 版本）。
- **控制訊號必須來自 always-on 電源域**，否則關電時控制本身也消失。
- **«-save_condition» / «-restore_condition»**：附加條件（例如時脈必須為 0）。
- 靜態檢查（VC LP、Conformal LP）會檢查：控制訊號是否 always-on、RTFF 是否有接 VDDC、未保存的 FF 是否有 reset。
`, String.raw`
# 只保存 PD_CRY 的設定暫存器；金鑰不保存（關電即清除）
set_retention ret_cfg -domain PD_CRY \
    -elements {u_crypto/u_cfg_regs} \
    -retention_power_net VDD_AON -retention_ground_net VSS

set_retention_control ret_cfg -domain PD_CRY \
    -save_signal    {u_pmu/cry_save    high} \
    -restore_signal {u_pmu/cry_restore_n low}

map_retention_cell ret_cfg -domain PD_CRY -lib_cell_type RET_DFF
`, 'txt');

Q('lp', 2, 3, 'Retention FF 對時序、DFT、驗證各有什麼影響？', String.raw`
= **時序**：RTFF 的 setup/hold、clk→Q 通常比一般 FF 差，save/restore 控制線是**高扇出的 always-on 網路**，要像 reset 一樣做 buffer tree 並檢查 recovery/removal 類時序。**DFT**：RTFF 一樣要進 scan chain，但 retention 本身的「save→斷電→restore」功能**一般 scan 測不到**，需要專門的 retention test（掃入圖樣→save→關電→開電→restore→掃出比對）。**驗證**：需要 power-aware simulation 才看得到關電時 FF 變 X、restore 後恢復；一般 RTL 模擬不會反映。

時序細節：
- save/restore 控制與 clock 的關係要有約束：save 前 clock 必須已停在固定準位。
- 保持電源 VDDC 的 IR drop 也要分析（RTFF 數量多時）。

DFT 細節：
- scan 模式下 RET/SAVE 要被固定在不干擾的值（類似 reset 在 scan 下的處理）。
- retention test 需要 PMU 可由 test mode 控制。

驗證細節：
- power-aware simulation 驗證：關電後未保存的 FF 變 X，保存的 FF restore 後值正確。
- 用 assertion 檢查序列順序：clock off → save → iso on → power off；power on → restore → iso off → clock on。
`);

Q('lp', 2, 2, 'Retention 要保存哪些暫存器？全部都用 RTFF 可以嗎？', String.raw`
= **不建議全部用 RTFF**：RTFF 面積大、保持電源有漏電、繞線成本高。只保存**開電後無法快速重建、或重建代價高的狀態**：設定暫存器、控制 FSM 的關鍵狀態、計數器、少量 context。**資料路徑、pipeline 暫存器、可由軟體重新設定的內容**通常不保存，開電後用 reset 清掉即可。

另一種選擇：
- **軟體保存（software save/restore）**：關電前由 CPU 讀出設定存到 always-on SRAM，開電後再寫回。硬體成本低但恢復時間長。
- **部分 retention + reset**：只保存少數關鍵狀態，其他用 reset。

取捨表：
| 方式 | 面積 | 恢復時間 | 漏電 |
| 全部 RTFF | 最大 | 最快 | 保持電源漏電較大 |
| 部分 RTFF | 中 | 快 | 中 |
| 軟體保存 | 最小 | 慢 | 只有 always-on SRAM |
`);

Q('lp', 3, 3, '安全 IP 能不能用 retention FF 保存金鑰？為什麼？', String.raw`
= 一般**不建議**。金鑰放在 RTFF 裡，表示**主電源關閉後金鑰仍在 always-on 電源上存活**，攻擊面變大：休眠期間可能被**探測、故障注入或冷開機類攻擊**，而且違反「關電即清除」的安全假設。業界常見做法是**設定暫存器用 retention，金鑰不保存**；開電後由安全韌體或 key ladder **重新導出或重新載入金鑰**。

如果真的必須保存：
- 用**加密或遮罩後的形式**保存（例如保存 masked share，或用常開區的 wrapping key 加密）。
- 保存區要有 **tamper 偵測**，偵測到異常時清除。
- 開電 restore 後要做**完整性檢查**（例如 CRC/MAC），確認沒有被竄改。
- 安全審查（威脅模型）要把休眠狀態列入。

> 回答要點：「功耗優化不能凌駕安全假設；key 預設關電清除，若要 retention 必須加密保存並驗證完整性。」
`);

})();
// ================= 數位 IC 面試題庫：白板 / 手寫 Verilog 常考電路（補充） =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

Q('ckt', 3, 1, '常考電路清單：面試白板 / 手寫 Verilog 最常出哪些題？', String.raw`
= 各家公司反覆出現的電路題可以分成八類：**分頻（偶數、奇數 50%、半整數、小數）**、**邊沿偵測與 level/pulse 互轉**、**序列偵測 / 序列產生**、**FIFO（同步、非同步）與 CDC 同步電路（2FF、pulse sync、handshake）**、**計數器（加減、Johnson、ring、Gray）**、**FSM（自動販賣機、紅綠燈、看波形寫 RTL）**、**資料格式轉換（串轉並、並轉串、位寬轉換）**、**運算電路（加法器、乘法器、除法、取絕對值、整除判斷）**，加上用 MUX / NAND / NOR 拼邏輯閘的觀念題。

本題庫對應位置：
| 類型 | 在哪裡 |
| 邊沿偵測、level ↔ pulse、毛刺濾除 | 經典電路題（前段） |
| 序列偵測 1011 / 10010 | RTL、經典電路題 |
| 同步 / 非同步 FIFO、Gray code | AFIFO 分類 |
| 仲裁器、奇偶校驗、line buffer、LFSR、SRAM | 經典電路題 |
| 分頻、clock switch、deglitch、整除、輪胎差、拼閘 | 本組新增題 |
| 自動販賣機、紅綠燈、串並轉換、位寬轉換、序列產生 | 本組新增題 |

> 準備方式：每題都要能**邊講邊寫**，寫完主動說明「延遲幾拍、reset 值、邊界情況、如何驗證」，這是面試官評分的重點。
`);

Q('ckt', 3, 1, '偶數分頻怎麼做？除 2 為什麼可以不用計數器？', String.raw`
= **除 2**：一顆 DFF 把 «~Q» 接回 D，每個上升沿翻轉一次，輸出就是 50% duty 的 f/2，不需要計數器。**除 2N（偶數）**：計數器從 0 數到 N−1，每數滿一輪就把輸出翻轉一次，自然得到 50% duty。

重點：
- 除 4 也可以串兩級除 2（ripple divider），但每級多一個 clk-to-Q，輸出相位會累積延遲；同步計數器版本相位較好控制。
- 分頻產生的時脈在 SDC 要用 «create_generated_clock -divide_by»。
- ASIC 中能用「時脈致能（clock enable）」就不要真的產生新時脈：電路仍在原時脈下，只在每 N 拍做一次事，CTS 與 STA 都簡單很多。
`, String.raw`
// 除 2：Q 反相回授
always @(posedge clk or negedge rst_n)
  if (!rst_n) clk_div2 <= 1'b0;
  else        clk_div2 <= ~clk_div2;

// 除 2N（50% duty），N = 4 時為除 8
localparam N = 4;
reg [$clog2(N)-1:0] cnt;
always @(posedge clk or negedge rst_n)
  if (!rst_n) begin cnt <= 0; clk_div <= 1'b0; end
  else if (cnt == N-1) begin cnt <= 0; clk_div <= ~clk_div; end
  else cnt <= cnt + 1'b1;
`);

Q('ckt', 3, 2, '奇數分頻（例如除 3）要怎麼做出 50% duty cycle？', String.raw`
= 只用上升沿做除 3，高準位只能是 1 個或 2 個週期（33% 或 67%）。要 50% 必須**同時用上升沿與下降沿**：用上升沿的計數器產生一個「高 1 個週期」的訊號 a，再用**下降沿**把 a 延遲半個週期得到 b，輸出 «a | b» 就是高 1.5 個週期、低 1.5 個週期的 50% 除 3。

推廣到除 (2N+1)：
- 上升沿計數 0..2N，產生高 N 個週期的 a。
- 下降沿把 a 打一拍得到 b，輸出 a | b → 高 N+0.5、低 N+0.5。

注意：
- a 與 b 有半週期重疊，OR 之後不會產生 glitch。
- 用到下降沿與組合邏輯產生時脈，ASIC 中要特別約束（generated clock 用 «-edges»），也要和後端確認 duty 與 skew；很多公司規範禁止用邏輯產生時脈，改由 PLL 或時脈產生器提供。
`, String.raw`
reg [1:0] cnt;
reg a, b;
always @(posedge clk or negedge rst_n)
  if (!rst_n) cnt <= 2'd0;
  else        cnt <= (cnt == 2'd2) ? 2'd0 : cnt + 2'd1;
always @(posedge clk or negedge rst_n)
  if (!rst_n) a <= 1'b0;
  else        a <= (cnt == 2'd1);          // 每 3 拍高 1 拍
always @(negedge clk or negedge rst_n)
  if (!rst_n) b <= 1'b0;
  else        b <= a;                      // 延遲半個週期
assign clk_div3 = a | b;                   // 高 1.5T、低 1.5T
`);

Q('ckt', 2, 3, '半整數分頻：怎麼做除 1.5（輸出頻率 = 輸入 / 1.5）？', String.raw`
= 除 1.5 代表**每 3 個輸入週期要產生 2 個輸出週期**，輸出週期 = 1.5T。輸出的每個邊沿必須落在輸入的上升沿或下降沿上（解析度 0.5T），所以 **duty 無法做到 50%（需要 0.75T 的邊沿）**，常見答案是 duty 1/3 或 2/3。做法：用上升沿與下降沿各一個「每 3 個邊沿翻轉 2 次」的 toggle 訊號 a、b，輸出 «a ^ b»；兩者變化的時間點錯開，XOR 不會有 glitch。

推導（以半週期為單位，輸出波形 100100…，週期 3 個半週期）：
- 輸出邊沿出現在第 0、1、3、4 個半週期 → 上升沿上有 2 次、下降沿上有 2 次（每 6 個半週期）。
- 所以上升沿的 toggle 每 3 個上升沿翻 2 次、下降沿的 toggle 每 3 個下降沿翻 2 次，再 XOR。

延伸：
- **一般化的小數分頻（例如除 2.5、除 N.M）**：用累加器（相位累加 / sigma-delta）在除 N 與除 N+1 之間切換，平均頻率正確但有週期抖動；PLL 的 fractional-N 也是同樣概念。
`, String.raw`
// 除 1.5：上升沿計數 0,1,2；a 在 3 個上升沿中翻 2 次，b 在 3 個下降沿中翻 2 次
reg [1:0] c;
reg a, b;
always @(posedge clk or negedge rst_n)
  if (!rst_n) begin c <= 2'd0; a <= 1'b0; end
  else begin
    c <= (c == 2'd2) ? 2'd0 : c + 2'd1;
    if (c != 2'd1) a <= ~a;
  end
always @(negedge clk or negedge rst_n)
  if (!rst_n) b <= 1'b0;
  else if (c != 2'd0) b <= ~b;
assign clk_div1p5 = a ^ b;     // 週期 1.5T，高 0.5T、低 1T
`);

Q('ckt', 3, 2, 'Glitch-free clock switch（無毛刺時脈切換）怎麼設計？', String.raw`
= 直接用 MUX 切換兩個時脈，切換瞬間可能截出很窄的脈衝（glitch），讓後面的 FF 誤動作。標準做法：**每個時脈各有一個 enable 暫存器，在該時脈的下降沿更新**；某一路的 enable 必須等**另一路的 enable 已經關掉**（互鎖，交叉回授）才能打開。流程是「先在舊時脈的低準位把舊時脈關掉 → 再在新時脈的低準位把新時脈打開」，所以輸出不會被截斷。

兩個時脈**非同步**時：
- 回授到對方的 enable 要先經過對方時脈域的**同步器**（例如兩級 FF，最後一級用下降沿），避免亞穩態。

為什麼用下降沿？
- 在時脈為低時改變 enable，AND gate 輸出本來就是 0，enable 變化不會截斷高脈衝。

實務：
- 大部分 library 有專用的 glitch-free clock mux cell 或 IP，優先使用。
- 切換前兩個時脈都必須在跑，否則 enable 卡住（舊時脈已停時要有 bypass / 強制切換機制）。
`, String.raw`
// 兩個非同步時脈的 glitch-free 切換（sel = 1 選 clk1）
reg [1:0] s0, s1;                 // s0: clk0 域, s1: clk1 域
always @(posedge clk0 or negedge rst_n) if (!rst_n) s0[0] <= 1'b0; else s0[0] <= ~sel & ~s1[1];
always @(negedge clk0 or negedge rst_n) if (!rst_n) s0[1] <= 1'b0; else s0[1] <= s0[0];
always @(posedge clk1 or negedge rst_n) if (!rst_n) s1[0] <= 1'b0; else s1[0] <=  sel & ~s0[1];
always @(negedge clk1 or negedge rst_n) if (!rst_n) s1[1] <= 1'b0; else s1[1] <= s1[0];
assign clk_out = (clk0 & s0[1]) | (clk1 & s1[1]);
`);

Q('ckt', 3, 2, 'Deglitch filter：濾掉 1 cycle 和 2 cycle 的 pulse，只讓 3 cycle 以上的 pulse 通過，請寫 Verilog。', String.raw`
= 用 3 級 shift register 記錄最近 3 拍的輸入：**連續 3 拍都是 1 才把輸出拉高、連續 3 拍都是 0 才把輸出拉低，其餘情況保持原值**。這是對稱的遲滯濾波器：短於 3 拍的高脈衝（和短於 3 拍的低 glitch）都被濾掉，通過的脈衝**寬度保持不變**，只是固定延遲幾拍。

驗證時要講的情況：
- 1、2 拍的脈衝 → 輸出不變。
- 剛好 3 拍 → 輸出 3 拍寬的脈衝（延遲固定）。
- 長脈衝中間夾 1 拍的 0 → 不會被切斷（對稱濾波的好處）。
- 輸入若來自其他時脈域，要先過 2FF 同步器再進濾波器。

延伸：
- 要濾掉 N 拍以下：shift register 改成 N 級，或用計數器（輸入和輸出不同就計數，連續 N 拍才翻轉，中途回去就歸零），N 很大時計數器較省面積。
`, String.raw`
module deglitch3 (input clk, rst_n, din, output reg dout);
  reg [2:0] sh;                                   // sh[0] 最新
  always @(posedge clk or negedge rst_n)
    if (!rst_n) sh <= 3'b000;
    else        sh <= {sh[1:0], din};
  always @(posedge clk or negedge rst_n)
    if (!rst_n)              dout <= 1'b0;
    else if (sh == 3'b111)   dout <= 1'b1;        // 連續 3 拍為 1
    else if (sh == 3'b000)   dout <= 1'b0;        // 連續 3 拍為 0
endmodule
`);

Q('ckt', 2, 2, '左右輪胎每轉一圈各發一個脈衝，兩邊圈數相差大於 4 時，指出比較慢的那一邊（slow），請寫 Verilog。', String.raw`
= 不需要分別記錄兩邊的總圈數（會溢位），只要記錄**差值 diff = 左圈數 − 右圈數**：左來一個脈衝 +1、右來一個 −1、同一拍兩邊都來則不變。«diff > 4» → 右輪慢，«diff < −4» → 左輪慢。差值計數器用**有號數**，並加上**飽和**，避免長時間單邊打滑時溢位翻轉。

要和面試官確認的規格：
- 脈衝是否已同步到本時脈、寬度是否只有一拍（不是的話先做同步 + 邊沿偵測）。
- 「大於 4」是 >4 還是 ≥4。
- slow 是持續輸出狀態，還是只在超過時發一拍脈衝；是否需要清除（例如轉向時重新計算）。
`, String.raw`
module wheel_cmp (input clk, rst_n, l_pulse, r_pulse, output l_slow, r_slow);
  reg signed [4:0] diff;                           // 範圍 -16 ~ 15，飽和在 ±15
  wire inc = l_pulse & ~r_pulse;
  wire dec = r_pulse & ~l_pulse;
  always @(posedge clk or negedge rst_n)
    if (!rst_n)                           diff <= 5'sd0;
    else if (inc && diff != 5'sd15)       diff <= diff + 5'sd1;
    else if (dec && diff != -5'sd15)      diff <= diff - 5'sd1;
  assign r_slow = (diff >  5'sd4);                 // 左轉得多 → 右輪慢
  assign l_slow = (diff < -5'sd4);
endmodule
`);

Q('ckt', 2, 3, '資料每拍進來 1 個 bit（從 LSB 開始），任意時刻停止時要立刻知道目前的數是否能被 7 整除，怎麼設計？', String.raw`
= 不必存整個數，只要追蹤**餘數**。因為從 LSB 進來，第 i 個 bit 的權重是 2^i，所以維護兩個 3-bit 狀態：**r = 目前數值 mod 7**、**p = 2^i mod 7**（序列 1、2、4、1、2、4…）。每來一個 bit：«r = (r + bit·p) mod 7»、«p = (2·p) mod 7»。任何時刻 «r == 0» 就代表可以被 7 整除（0 也算整除）。

為什麼 p 只有 1、2、4 三種？
- 2^3 = 8 ≡ 1 (mod 7)，所以權重的餘數每 3 個 bit 循環一次，p 可以用 3 個狀態的 one-hot 或計數器表示。

如果改成 **MSB 先進來**：
- 每來一個 bit：«r = (2·r + bit) mod 7»，不需要 p，是一個 7 狀態的 FSM。

延伸：
- 被 3 整除（LSB 先進）：權重 mod 3 是 1、2 交替。
- 這類題目考的是「用餘數狀態機取代大數運算」，同樣的想法可以用在 CRC、模運算硬體。
`, String.raw`
module div7_lsb (input clk, rst_n, vld, bit_in, output div7);
  reg [2:0] r, p;                                  // r = 值 mod 7, p = 2^i mod 7
  wire [3:0] sum = r + (bit_in ? p : 3'd0);        // 最大 6 + 4 = 10
  wire [2:0] r_nx = (sum >= 4'd7) ? sum - 4'd7 : sum[2:0];
  always @(posedge clk or negedge rst_n)
    if (!rst_n) begin r <= 3'd0; p <= 3'd1; end
    else if (vld) begin
      r <= r_nx;
      p <= (p == 3'd4) ? 3'd1 : {p[1:0], 1'b0};    // 1 → 2 → 4 → 1
    end
  assign div7 = (r == 3'd0);
endmodule
`);

Q('ckt', 2, 2, '一顆 D flip-flop 和一個 XNOR：FF 的輸出 Q 和 clk 一起接到 XNOR，XNOR 的輸出接回 D。Q 的頻率和 clk 的比例是多少？', String.raw`
= «D = ~(clk ^ Q)»。FF 在上升沿取樣的是**上升沿之前一瞬間**的 D，那時 clk = 0，所以 «D = ~(0 ^ Q) = ~Q»，每個上升沿 Q 都翻轉一次 → **Q 的頻率是 clk 的 1/2**（就是一個除 2 電路）。

面試官想聽的延伸：
- **時序風險**：clk 本身進入了資料路徑。上升沿一到，clk 變 1，XNOR 的輸出會立刻跟著變（變成 Q），這個變化經過 XNOR 延遲就到 D，**很容易違反 hold time**。實際電路是否正確取決於 XNOR 延遲是否大於 hold time，所以這是不好的設計寫法。
- **STA 角度**：時脈訊號當資料用，工具會報 clock-as-data，需要特別處理。
- 正確的除 2 寫法應該是 «D = ~Q»，不要讓 clk 進入組合邏輯。

> 若題目改成 XNOR 輸出接到 FF 的 **clock**、D 接 ~Q，就變成「clock 由組合邏輯產生」，會有 glitch 與自我觸發問題，要能說出為什麼這是禁止的寫法。
`);

Q('ckt', 2, 2, '如何用兩個 latch 組成一顆 D flip-flop？', String.raw`
= **Master–slave 結構**：第一個 latch（master）在 **clk = 0 時透明**，第二個 latch（slave）在 **clk = 1 時透明**。clk 為低時 master 跟著 D 走、slave 保持；clk 上升的瞬間 master 關閉、把當下的 D 鎖住，slave 打開把它送到 Q → 整體行為就是**上升沿觸發的 DFF**。兩個 latch 的致能相反，任何時刻只有一個透明，資料不會直接穿過。

延伸：
- 互換致能極性就是下降沿觸發 DFF。
- **Setup time** 來自 master 要在時脈邊沿前穩定鎖住資料；**hold time** 來自時脈邊沿後 master 的輸入傳輸閘需要一點時間才完全關閉。
- Scan chain 中的 **lockup latch** 就是利用 latch 在不同時脈域之間借半個週期、修正 hold 問題。
`, String.raw`
// 行為描述（概念用）
always @* if (!clk) m = d;     // master：clk = 0 透明
always @* if ( clk) q = m;     // slave ：clk = 1 透明  → 上升沿觸發
`);

Q('ckt', 3, 1, '如何只用 2 對 1 MUX（加上常數 0、1）做出 NOT、AND、OR、XOR、NAND？', String.raw`
= 2:1 MUX 寫成 «y = s ? i1 : i0»，把變數接到 select、把另一個變數或常數接到資料端，就能做出任何邏輯閘（MUX 是**功能完備**的）。

| 閘 | MUX 接法 | 數量 |
| NOT a | «a ? 0 : 1» | 1 |
| AND(a,b) | «a ? b : 0» | 1 |
| OR(a,b) | «a ? 1 : b» | 1 |
| XOR(a,b) | 先做 «nb = b ? 0 : 1»，再 «a ? nb : b» | 2 |
| XNOR(a,b) | 先做 nb，再 «a ? b : nb» | 2 |
| NAND(a,b) | 先做 nb，再 «a ? nb : 1» | 2 |
| NOR(a,b) | 先做 nb，再 «a ? 0 : nb» | 2 |

相關變形：
- **用 inverter + MUX 做 XOR**：«a ? ~b : b»（1 個 INV + 1 個 MUX）。
- **用 MUX 做全加器**：«p = a ^ b»（用 MUX 做），«sum = p ? ~cin : cin»，«cout = p ? cin : a»。
- **用 MUX 做乘法器**：每個部分積 «b[i] ? a : 0» 就是一排 AND（或 MUX），再移位相加。
`);

Q('ckt', 3, 1, '用 NAND 拼出 OR、用 NOR 拼出 AND、用 NAND 拼出 XOR，各需要幾個閘？', String.raw`
= 由 De Morgan：**OR(a,b) = NAND(~a, ~b)**，而 «~a = NAND(a,a)» → **3 個 NAND**。**AND(a,b) = NOR(~a, ~b)**，«~a = NOR(a,a)» → **3 個 NOR**。**XOR 用 4 個 NAND**：«n = NAND(a,b)»，«y = NAND(NAND(a,n), NAND(b,n))»。NAND 和 NOR 都是**功能完備（universal）**的閘。

常見組合：
| 目標 | 用 NAND | 用 NOR |
| NOT | 1 | 1 |
| AND | 2（NAND + NOT） | 3 |
| OR | 3 | 2（NOR + NOT） |
| XOR | 4 | 5 |
| XNOR | 5 | 4 |

> CMOS 中 NAND 比 NOR 常用：NAND 的 NMOS 串聯、PMOS 並聯，因為 PMOS 遷移率較低，讓 PMOS 並聯比較省面積、速度較好。
`);

Q('ckt', 2, 1, '用 PMOS / NMOS 畫出 INV 和 NAND，並說明原理。', String.raw`
= **INV**：一顆 PMOS 接 VDD、一顆 NMOS 接 GND，閘極接輸入、汲極接在一起當輸出。輸入 0 時 PMOS 導通 → 輸出 1；輸入 1 時 NMOS 導通 → 輸出 0。**2 輸入 NAND**：**兩顆 PMOS 並聯**接 VDD，**兩顆 NMOS 串聯**接 GND。只有 a、b 都為 1 時串聯的 NMOS 才全部導通、輸出拉到 0；任一輸入為 0 時對應 PMOS 導通、輸出為 1。

規則（互補 CMOS）：
- Pull-down（NMOS）網路實現 «~Y» 的條件：AND 關係用串聯、OR 關係用並聯。
- Pull-up（PMOS）網路是 pull-down 的對偶：串聯 ↔ 並聯互換。
- NOR：NMOS 並聯、PMOS 串聯。

延伸追問：
- 為什麼 PMOS 通常比 NMOS 寬？→ 電洞遷移率較低，要加寬才能有相近的驅動力。
- 為什麼 NAND 比 NOR 好？→ NOR 的 PMOS 串聯，速度慢、面積大。
`, String.raw`
            VDD                         VDD      VDD
             |                           |        |
           |[ PMOS ←─ A              A ─]|  B ─]| PMOS（並聯）
             |                           |________|
   A ───────┤├──── Y                              |──── Y
             |                                    |
           |[ NMOS ←─ A                   A ─]| NMOS
             |                                    |      （串聯）
            GND                           B ─]| NMOS
                                                  |
        INV                                      GND
                                              2-input NAND
`, 'txt');

Q('ckt', 2, 2, 'RCA（ripple carry adder）和 CLA（carry lookahead adder）有什麼差別？合成時怎麼決定用哪一種？', String.raw`
= **RCA**：全加器串接，進位一級一級傳，延遲 O(N)、面積最小。**CLA**：先算每一位的 **generate «g = a·b»** 與 **propagate «p = a ⊕ b»**，用 «c(i+1) = g(i) + p(i)·c(i)» 展開，平行算出各位的進位，延遲 O(log N)，面積與繞線較大。還有 carry-select、carry-skip、Kogge-Stone / Brent-Kung 等 prefix adder，在面積與速度之間取捨。

合成時怎麼選？
- 一般寫 «a + b» 就好，**合成工具（DC 的 DesignWare）會依時序約束自動挑實作**：時序寬鬆用 RCA 類（省面積），時序緊就換成 CLA / parallel-prefix 類。
- 所以「下什麼 constraint」的答案是：**用 clock period（以及 I/O delay）決定時序壓力**；想強制某種實作，可以直接實例化 DesignWare 元件並指定 implementation，或用工具指令限定可用的架構（依工具版本）。
- 要省面積：放寬時序、設定 area 目標、避免過緊的約束。

| 架構 | 延遲 | 面積 |
| RCA | O(N) | 最小 |
| Carry-select | O(√N) | 中 |
| CLA / prefix | O(log N) | 大 |
`);

Q('ckt', 2, 2, '取絕對值的電路怎麼設計？二補數的 −1 除以 2 等於多少？', String.raw`
= **絕對值**：«abs = x[N-1] ? (~x + 1) : x»（負數就取二補數）。要注意**最小負數 −2^(N−1) 沒有對應的正數**，結果會溢位成自己，常見處理是輸出多 1 bit 或飽和到最大正數。**−1 / 2**：看實作方式——**算術右移 «>>> 1» 得到 −1**（往負無限大取整，floor）；**C 語言的整數除法得到 0**（往 0 取整）。硬體若要和軟體一致，負數要先加 1（加 2^k − 1）再右移。

例子（8-bit）：
- −1 = 8'hFF，«>>> 1» → 8'hFF = −1。
- −3 «>>> 1» → −2；C 的 −3/2 → −1。

延伸：
- 硬體中常用「右移」代替除以 2 的冪次，**取整方式不同是常見的 bug 來源**（DSP、影像縮放）。
- 四捨五入：先加 2^(k−1) 再右移。
`, String.raw`
// 絕對值（輸出多 1 bit 避免 -128 溢位）
wire [N:0] abs_x = x[N-1] ? ({1'b0, ~x} + 1'b1) : {1'b0, x};

// 有號數除以 2^k，往 0 取整（和 C 一致）
wire signed [N-1:0] q = (x + (x[N-1] ? ((1 << k) - 1) : 0)) >>> k;
`);

Q('ckt', 1, 3, '硬體怎麼實作「除以 5」？', String.raw`
= 除以常數**不要用通用除法器**。常見做法：**乘以倒數再右移**：«x / 5 ≈ (x × M) >> s»，M = round(2^s / 5)，選夠大的 s 讓整個輸入範圍都精確（例如 16-bit 無號數：«(x × 52429) >> 18» 對所有 16-bit 值都精確）；乘以常數可以再拆成**移位加法**。若可以多拍完成，用**restoring / non-restoring 迭代除法**每拍算 1 bit 商；若輸入位寬很小，直接用**查表**。

比較：
| 方法 | 延遲 | 面積 |
| 常數乘法 + 移位 | 1 拍（可管線） | 中（一個常數乘法器） |
| 迭代除法 | N 拍 | 小 |
| 查表 | 1 拍 | 位寬小時最小 |

延伸：
- 只要判斷能否被 5 整除：可以用餘數狀態機（同「被 7 整除」那題的想法）。
- 驗證：寫 testbench 窮舉所有輸入和軟體結果比對，證明常數選得夠精確。
`);

Q('ckt', 2, 1, '各種計數器：加減計數器、Johnson counter、ring counter、Gray counter 有什麼差別？', String.raw`
= **Binary 加/減計數器**：最省 FF（log2 N），但多 bit 同時翻轉、有進位鏈。**Ring counter**：N 個 FF 循環移動一個 1（one-hot），N 個狀態，解碼最簡單但 FF 最多。**Johnson counter（扭環）**：最後一級反相回授，N 個 FF 有 2N 個狀態，每次只變 1 bit，解碼只需 2 輸入閘，無 glitch。**Gray counter**：每次只變 1 bit，用於跨時脈（AFIFO 指標）、低功耗。

| 類型 | FF 數（M 個狀態） | 每次變化 bit 數 | 用途 |
| Binary | log2 M | 可能多個 | 一般計數 |
| Ring | M | 2 | 簡單解碼、序列控制 |
| Johnson | M/2 | 1 | 無 glitch 解碼、分頻 |
| Gray | log2 M | 1 | CDC 指標、低功耗 |

常見追問：
- 「計數器從 input 到 output 要幾個 cycle？」→ 輸入在第 1 拍被取樣、輸出是暫存器時在下一拍可見，要依是否有輸入暫存、輸出暫存逐拍數清楚。
- 「Johnson counter 的非法狀態怎麼辦？」→ 上電可能落入非法循環，要加自我修正邏輯或可靠的 reset。
`, String.raw`
// 4-bit Johnson counter：0000→1000→1100→1110→1111→0111→0011→0001→0000
always @(posedge clk or negedge rst_n)
  if (!rst_n) j <= 4'b0000;
  else        j <= {~j[0], j[3:1]};
`);

Q('ckt', 2, 2, '序列產生器：重複輸出指定序列（例如 001011），有哪些寫法？', String.raw`
= 三種常見寫法：**(1) 移位暫存器循環**：把序列放進 N-bit 暫存器，每拍循環移位、輸出最高位，最直觀；**(2) 計數器 + 查表（case）**：計數 0..N−1，用 case 輸出對應 bit；**(3) FSM**：每個狀態輸出一個 bit。若是**偽隨機序列**則用 LFSR。

比較：
- 移位循環：N 個 FF，改序列只要改初始值，最常用。
- 計數器 + case：log2 N 個 FF + 組合邏輯，序列長時較省。
- 能否用更少 FF 產生？→ 找出能用最少位元表示「下一個狀態」的回授函數（序列產生器的最小狀態設計），面試偶爾會問。
`, String.raw`
// 循環輸出 001011
reg [5:0] sh;
always @(posedge clk or negedge rst_n)
  if (!rst_n) sh <= 6'b001011;
  else        sh <= {sh[4:0], sh[5]};
assign seq_out = sh[5];
`);

Q('ckt', 2, 2, '自動販賣機 FSM：可投 5 元與 10 元，商品 15 元，需要找零，怎麼設計？', String.raw`
= 用狀態記錄**目前已投入金額**：S0（0 元）、S5、S10。投 5 元或 10 元時轉移狀態，累計 ≥ 15 時**出貨並回到 S0**，超過 15（投到 20）時**同時找零 5 元**。輸出用 Mealy（同一拍出貨）或 Moore（多一個出貨狀態、晚一拍）。

狀態轉移（Mealy）：
| 目前 | 投 5 | 投 10 |
| S0 | S5 | S10 |
| S5 | S10 | S0，出貨 |
| S10 | S0，出貨 | S0，出貨 + 找 5 元 |

要主動說明的點：
- 同一拍同時投 5 和 10 是否可能（通常規格排除，或定義優先順序）。
- 投幣訊號是否只有一拍（機械訊號要先 debounce + 邊沿偵測）。
- 出貨與找零訊號要用暫存器輸出，避免 glitch 驅動外部馬達。
`, String.raw`
localparam S0 = 2'd0, S5 = 2'd1, S10 = 2'd2;
always @(posedge clk or negedge rst_n)
  if (!rst_n) begin st <= S0; vend <= 0; change <= 0; end
  else begin
    vend <= 0; change <= 0;
    case (st)
      S0 : if (c5) st <= S5; else if (c10) st <= S10;
      S5 : if (c5) st <= S10; else if (c10) begin st <= S0; vend <= 1; end
      S10: if (c5) begin st <= S0; vend <= 1; end
           else if (c10) begin st <= S0; vend <= 1; change <= 1; end
      default: st <= S0;
    endcase
  end
`);

Q('ckt', 2, 1, '紅綠燈控制器 FSM 怎麼設計？', String.raw`
= 狀態依照燈號循環：**綠 → 黃 → 紅 → 綠**（雙向路口則是 南北綠/東西紅 → 南北黃 → 東西綠/南北紅 → 東西黃）。每個狀態搭配一個**計時器**，計數到該狀態的持續時間才轉移；行人按鈕、夜間閃黃燈等是額外輸入。

設計重點：
- **FSM + 計數器分離**：狀態決定目前要數多久，計數器數完產生 «timeout» 讓狀態前進。
- 秒級時間要先用**分頻或 tick 產生器**（例如每 1 秒一個 enable 脈衝），不要用超大計數器直接數系統時脈。
- 輸出（燈號）用暫存器輸出；非法狀態回到安全狀態（全紅）。
- 面試加分：講出「安全狀態優先」——異常時進入全紅或閃黃，而不是隨便回到某個綠燈。
`, String.raw`
localparam NS_G = 2'd0, NS_Y = 2'd1, EW_G = 2'd2, EW_Y = 2'd3;
wire [7:0] dur = (st == NS_G || st == EW_G) ? 8'd30 : 8'd3;   // 綠 30 秒、黃 3 秒
always @(posedge clk or negedge rst_n)
  if (!rst_n) begin st <= NS_G; t <= 0; end
  else if (tick_1s) begin
    if (t == dur - 1) begin t <= 0; st <= st + 2'd1; end      // 4 個狀態循環
    else t <= t + 1'b1;
  end
`);

Q('ckt', 3, 2, '串轉並、並轉串電路怎麼寫？要注意什麼？', String.raw`
= **串轉並（serial-to-parallel）**：每拍把一個 bit 移入 shift register，同時計數，收滿 N bit 時把結果鎖到輸出暫存器並發出一拍 «valid»。**並轉串（parallel-to-serial）**：«load» 時把整筆資料載入 shift register，之後每拍移出一個 bit，計數到 N 時拉 «done» 或接受下一筆。

要說明的細節：
- **bit 順序**：MSB first 還是 LSB first。
- **對齊**：串列資料從哪一拍開始算第 0 bit（通常有 start / frame 訊號）。
- **連續傳輸**：並轉串在最後一個 bit 送出的同一拍就能載入下一筆，才能做到無間隙（back-to-back）。
- 輸出用暫存器、valid 只有一拍。
`, String.raw`
// 串轉並：MSB first，收滿 8 bit 輸出一次
reg [2:0] cnt; reg [7:0] sh;
always @(posedge clk or negedge rst_n)
  if (!rst_n) begin cnt <= 0; vld <= 0; end
  else begin
    vld <= 0;
    if (din_vld) begin
      sh  <= {sh[6:0], din};
      cnt <= cnt + 1'b1;
      if (cnt == 3'd7) begin dout <= {sh[6:0], din}; vld <= 1'b1; end
    end
  end

// 並轉串：load 後依序送出 MSB
always @(posedge clk or negedge rst_n)
  if (!rst_n) begin busy <= 0; k <= 0; end
  else if (load && !busy) begin ps <= pdata; busy <= 1; k <= 0; end
  else if (busy) begin ps <= {ps[6:0], 1'b0}; k <= k + 1'b1; if (k == 3'd7) busy <= 0; end
assign sout = ps[7];
`);

Q('ckt', 2, 3, '資料位寬轉換：8-bit 輸入轉成 12-bit 輸出（非整數倍），怎麼設計？', String.raw`
= 用一個**夠寬的緩衝暫存器 + 目前有效位元數計數**：每來一筆 8-bit 就併入緩衝區，有效位元數 +8；只要有效位元數 **≥ 12** 就輸出最前面的 12 bit、有效位元數 −12。8 和 12 的最小公倍數是 24，所以**每 3 筆輸入產生 2 筆輸出**，緩衝區最多需要 8 + 12 − 1 = 19 bit（取 20 或 24 bit）。

設計要點：
- 先定義 bit 順序（先到的放高位還是低位）。
- 輸入輸出若都有 valid/ready，要處理**反壓**：緩衝區快滿時拉低輸入 ready。
- 整數倍轉換（例如 8→32）就是收滿 4 筆輸出一次的串並轉換特例；反向（32→8）則是一筆拆 4 拍。
- 驗證：寫參考模型把輸入串成 bit stream，再每 12 bit 切一次比對。
`, String.raw`
// 8 → 12：buf 低位是較晚到的資料，有效位元靠高位對齊
reg  [23:0] buff;                                 // 有效位元靠高位對齊
reg  [4:0]  n;                                    // 目前有效位元數（0~11）
wire [23:0] merged = in_vld ? (buff | ({16'd0, din} << (5'd16 - n))) : buff;
wire [4:0]  n_in   = n + (in_vld ? 5'd8 : 5'd0);
always @(posedge clk or negedge rst_n)
  if (!rst_n) begin buff <= 0; n <= 0; out_vld <= 0; end
  else if (n_in >= 5'd12) begin                   // 湊滿 12 bit：輸出最高的 12 bit
    dout    <= merged[23:12];
    out_vld <= 1'b1;
    buff    <= merged << 12;
    n       <= n_in - 5'd12;
  end else begin
    out_vld <= 1'b0;
    buff    <= merged;
    n       <= n_in;
  end
`);

Q('ckt', 3, 2, '慢時脈的資料傳到快時脈，快時脈會重複取到同一筆資料，怎麼解決？請畫出電路。', String.raw`
= 慢時脈的一個訊號會在快時脈維持好幾拍，若直接使用，快時脈會把同一筆資料**處理很多次**。解法：讓來源端提供一個「資料更新」的指示，快時脈端用**同步器 + 邊沿偵測**把它變成**只有一拍的 enable**，只在那一拍取樣資料。

電路（以 valid 準位或 toggle 為例）：
1. 慢時脈端：每有一筆新資料，資料暫存器更新，同時把 «tog» 翻轉（或拉 valid）。
2. 快時脈端：«tog» 經過兩級 FF 同步（s1、s2），再多一級 s3。
3. «pulse = s2 ^ s3»（toggle 版本）或 «s2 & ~s3»（valid 上升沿版本）→ 只有一拍。
4. 在 pulse 那一拍取樣慢時脈的資料匯流排；因為資料在慢時脈中已經穩定好幾拍，多 bit 資料此時是安全的（這就是 **MCP / 資料保持型同步**）。

面試追問：
- 為什麼資料不用逐 bit 同步？→ 資料比控制訊號早穩定、且在快時脈取樣期間保持不變，只有控制訊號需要同步。
- 如果慢時脈端每拍都有新資料？→ 慢到快時，快時脈至少要比慢時脈快到能完成「同步 + 偵測」（約 2～3 個快時脈週期），否則要改用 AFIFO。
`, String.raw`
 慢時脈域                     │        快時脈域
 data_reg ════════════════════╪══════════════════════╗
                              │                      ▼
 tog ──────────────────────►[FF s1]─►[FF s2]─►[FF s3] [capture reg] ← en
                              │          │       │        ▲
                              │          └──►(XOR)◄┘      │
                              │                 └── pulse ┘
`, 'txt');

Q('ckt', 2, 2, '「給你一張波形圖，寫出對應的 Verilog」這類題目怎麼解？', String.raw`
= 步驟：**(1) 先標出時脈邊沿，逐拍列出每個訊號的值**；**(2) 判斷輸出是暫存器輸出（邊沿後才變）還是組合輸出（和輸入同時變）**；**(3) 找出因果關係**：哪個輸入在哪一拍造成輸出改變，延遲幾拍；**(4) 判斷是否需要狀態（計數器、FSM）**；**(5) 寫出 RTL 後，用同一張波形逐拍驗證一次**。

常見波形類型：
- 邊沿偵測（輸出一拍脈衝）。
- 計數器 / 分頻（固定週期翻轉）。
- 握手（req/ack、valid/ready）。
- 延遲線、移位、序列偵測。
- 脈衝展寬、debounce。

技巧：
- 輸出比輸入晚一拍改變 → 通常是一級暫存器。
- 輸出和輸入同一拍改變 → 組合邏輯或 Mealy 輸出。
- 寫完主動說明 reset 值、邊界情況，並提議用 testbench 模擬確認（很多主管會請你回家模擬後寄波形）。
`);

Q('ckt', 1, 2, '給 8 個數字，找出相加等於 29 的組合，不要用暴力解，你怎麼想？', String.raw`
= 這是**子集合和（subset sum）**問題。暴力解要試 2^8 = 256 種組合；較好的做法是**動態規劃**：建立「可達成的總和」集合，依序加入每個數字，記錄每個總和是由哪些數組成，最後看 29 是否可達並回溯出組合，複雜度 O(N × 目標值)。在硬體中可以用**一個 bit vector 表示可達總和**：每處理一個數字 x，«reach = reach | (reach << x)»，一拍處理一個數字。

面試官在看的是：
- 能不能先釐清題意（數字是否可重複使用、是否有負數、要一組解還是所有解）。
- 能不能把問題轉成已知的演算法並估計複雜度。
- 能不能想到硬體友善的平行做法（bit-vector 位移 OR）。

延伸：
- 排序後用**剪枝回溯**（目前總和超過 29 就停止）也比單純暴力快。
- 若是「選兩個數相加等於 29」就是 two-sum：用排序 + 雙指標或 hash。
`, String.raw`
// 硬體版：reach[s] = 1 代表總和 s 可以由目前處理過的數字組成
reg [63:0] reach;
always @(posedge clk or negedge rst_n)
  if (!rst_n)      reach <= 64'd1;                 // 只有總和 0 可達
  else if (x_vld)  reach <= reach | (reach << x);  // 加入數字 x
assign found = reach[29];
`);

})();
// ================= 數位 IC 面試題庫：面試心得補充觀念題（各公司實際考過） =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- RTL / 數位邏輯觀念 ----------------
Q('rtl', 3, 1, 'always @(posedge clk or negedge rst) 裡有寫 negedge rst 和沒寫有什麼差別？', String.raw`
= **有寫**：rst 在敏感列表中，是**非同步 reset**——rst 一拉低，FF 立刻清除，不必等時脈；合成成**帶 async clear/set 腳位的 FF**。**沒寫**（只有 posedge clk，裡面用 if(!rst)）：是**同步 reset**——要等下一個時脈上升沿才清除；合成成**一般 FF + D 端前面的 AND/MUX 邏輯**。

比較：
| 項目 | 非同步 reset | 同步 reset |
| 生效 | 立即，不需時脈 | 要有時脈邊沿 |
| 電路 | 帶 CLR 的 FF | D 端多一層邏輯 |
| 時序 | 釋放時要滿足 recovery/removal | reset 路徑和一般資料路徑一起做 STA |
| 風險 | 釋放不同步 → 亞穩態 | reset 脈衝太短可能被漏掉；時脈停時無法 reset |

業界常用：**非同步 assert、同步 de-assert**（reset synchronizer）。

! 陷阱：敏感列表寫了 «negedge rst»，裡面卻寫 «if (rst)»（極性寫反），或同一個 always 混用兩種 reset，會造成模擬與合成不一致。
`);

Q('rtl', 3, 1, '給一段 Verilog，怎麼判斷它是組合邏輯還是循序邏輯？', String.raw`
= 看**輸出是否需要「記住」過去的值**：**有時脈邊沿（posedge / negedge）的 always** → 循序邏輯（FF）；**always @* / always_comb 且所有路徑都對輸出賦值** → 組合邏輯；**always @* 但某些路徑沒有賦值**（if 缺 else、case 不完整）→ 會推論出 **latch**（電位觸發的循序元件）；**assign** → 組合邏輯。

常見追問：
- «reg» 一定是暫存器嗎？→ **不是**。reg 只是 Verilog 的變數型別，在完整賦值的組合 always 中，reg 一樣是組合邏輯；硬體種類由寫法決定，不由型別名稱決定。
- 時序 always 中 if 沒有 else 會產生 latch 嗎？→ **不會**，那只是 FF 保持原值（enable FF）。意外的 latch 只來自**組合**過程的漏賦值。
- case 條件沒寫滿會合成出什麼？→ 組合 always 中會產生 latch；補 default 或在開頭給預設值就會變回 MUX。
`);

Q('rtl', 3, 2, 'if-else、三元運算子 ?: 和 case 合成出來的電路有什麼差異？', String.raw`
= **if-else if 鏈**：有**優先權**，合成成串接的 2:1 MUX（priority MUX），越前面的條件越靠近輸出、延遲越短。**?: 三元運算子**：一個就是一個 2:1 MUX；巢狀的 ?: 一樣是優先權鏈。**case**：各分支在語意上是**平行比對**，若條件互斥，可以合成成**平行 MUX（AND-OR 結構）**，延遲較平均。實際上合成工具會做最佳化，條件互斥時三者結果常常相同；差異主要在**優先權語意與 latch 風險**。

| 寫法 | 電路傾向 | 注意 |
| if / else if | 優先權 MUX 鏈 | 條件多時關鍵路徑長；晚到的訊號放前面 |
| ?: | 2:1 MUX | 適合 assign，不會產生 latch |
| case | 平行 MUX / 解碼 | 沒寫滿且無 default → latch；可用 unique / priority 表達意圖 |

> 時序技巧：把**最晚到的訊號放在最後一級 MUX 的 select**（最靠近輸出），可以縮短關鍵路徑。
`);

Q('rtl', 2, 1, 'Register（flip-flop）和 latch 有什麼差別？edge-triggered 和 level-sensitive 是什麼意思？', String.raw`
= **Flip-flop 是邊沿觸發（edge-triggered）**：只在時脈的上升（或下降）沿那一瞬間取樣 D，其他時間輸出不變。**Latch 是電位觸發（level-sensitive）**：enable 為有效準位期間是**透明**的（輸出跟著輸入走），enable 無效時才鎖住。

| 項目 | Flip-flop | Latch |
| 觸發方式 | 邊沿 | 準位 |
| 面積 | 約兩個 latch | 較小 |
| 時序分析 | 簡單 | 有 time borrowing，較複雜 |
| glitch | 只在邊沿取樣，較不受影響 | 透明期間 glitch 會直接穿過 |
| 用途 | 一般同步設計 | ICG 內部、高效能 pipeline、lockup latch |

> 一顆 DFF = 兩個相反致能的 latch（master–slave）。
`);

Q('rtl', 2, 1, 'Glitch 產生的原因是什麼？什麼情況下會出問題？', String.raw`
= Glitch 來自**同一個輸入變化經過不同延遲的路徑**到達同一個閘（**reconvergent fanout**）：例如 «y = a & ~a» 理論上永遠為 0，但 ~a 比 a 慢一點，就會在 a 上升時出現一個很窄的 1。多個輸入同時變化、各自延遲不同也會造成。在**同步設計中只要 STA 通過就沒關係**，因為 FF 只在邊沿取樣穩定值。

會出問題的地方：
- **時脈、非同步 reset、latch enable** 被組合邏輯驅動 → glitch 直接觸發電路。
- **跨時脈訊號**在同步器前有組合邏輯 → glitch 可能被對方時脈取樣成真事件。
- **晶片輸出腳**直接由組合邏輯驅動。
- 功耗（額外切換）、側通道洩漏（masking 失效）。

解法：關鍵訊號用暫存器輸出；時脈 gating 用 ICG；CDC 前先在來源時脈暫存。
`);

Q('rtl', 2, 2, '寫 RTL 時 MUX 要放在哪裡才能省面積或改善時序？什麼是 operator sharing？', String.raw`
= **省面積**：把 MUX **放在運算子前面**，讓多個互斥的運算共用同一個運算單元。例如 «y = sel ? (a + b) : (c + d)» 需要兩個加法器，改寫成 «y = (sel ? a : c) + (sel ? b : d)» 只要一個加法器（resource sharing）。**改善時序**：反過來，把運算放在 MUX 前面平行計算、**晚到的 select 訊號只控制最後一級 MUX**，關鍵路徑變短但面積變大。

取捨：
| 寫法 | 面積 | 時序 |
| 先選再算（共用運算子） | 小 | select 要經過運算子，路徑長 |
| 先算再選（複製運算子） | 大 | select 只過一級 MUX，路徑短 |

> 合成工具也會自動做 resource sharing，但前提是寫法讓它看得出運算互斥；關鍵路徑上的訊號要自己安排位置。
`);

Q('rtl', 2, 3, '假設時序寬鬆（例如週期從 1T 放寬到 10T），已經選了最小面積的加法器和乘法器，還能怎麼做出面積最小的電路？', String.raw`
= 核心是**用時間換面積（folding / time-multiplexing）**：既然有 10 拍才需要一個結果，就**把運算拆成多拍、重複使用同一個小運算單元**。

具體手法：
1. **資源共用**：多個加法 / 乘法共用一個運算單元，用 FSM 控制每拍做哪一步。
2. **Bit-serial / digit-serial 運算**：例如 16×16 乘法改成每拍處理 1～4 bit 的**移位相加乘法器**，加法器寬度變小。
3. **降低位寬**：分析實際需要的精度，裁掉多餘位元。
4. **用 SRAM / register file 取代大量 FF**（資料量大時 SRAM 每 bit 面積小很多）。
5. **減少 reset FF**：資料路徑不需要 reset 的暫存器拿掉 reset（reset FF 面積較大）。
6. **演算法層面**：用移位加法取代常數乘法、用查表取代複雜函數、把乘法改成 shift-and-add。
7. **使用 multicycle constraint**：讓工具知道路徑有多個週期可用，就能選最小的 cell。

> 回答時要主動說「代價是 latency 和控制邏輯變複雜」，並估計需要幾拍，展現面積–時間取捨的思考。
`);

Q('rtl', 2, 2, 'Fixed point 和 floating point 有什麼差別？怎麼評估需要多少 bit 才夠精準？', String.raw`
= **Fixed point**：小數點位置固定（例如 Q8.8），硬體就是整數運算，面積小、速度快，但**動態範圍有限**、需要自己管理溢位與縮放。**Floating point**：符號 + 指數 + 尾數（IEEE 754），動態範圍大、精度相對固定，但加法要對齊指數、正規化，**硬體面積與延遲大很多**。

評估位寬的方法：
1. **先做浮點參考模型**（MATLAB / Python / C）當作黃金結果。
2. **分析動態範圍**：每個中間訊號的最大值決定整數位數，避免溢位（或加飽和）。
3. **分析精度需求**：小數位數決定量化誤差；每多 1 bit，量化雜訊 SQNR 約提升 6 dB。
4. **Bit-true 模擬**：用定點模型跑大量真實資料，量測 SNR / BER / PSNR / 分類準確率等系統指標，逐步減少位寬，直到剛好滿足規格。
5. 考慮**累加器位寬成長**（N 個數相加要多 log2 N bit）與乘法結果加倍的位寬。

> 面試加分：「我會先決定系統級指標（例如 SNR ≥ 60 dB），再用 bit-true 模型掃位寬，找出每個節點最小的位數」。
`);

Q('rtl', 2, 2, 'SystemVerilog 的陣列有哪些種類？fork-join、join_any、join_none 有什麼差別？', String.raw`
= **陣列**：**fixed-size array**（大小固定，分 packed / unpacked）、**dynamic array**（«int d[]»，用 «new[n]» 配置）、**associative array**（«int a[string]»，用 key 存取，適合稀疏資料如記憶體模型）、**queue**（«int q[$]»，可 push / pop，最常用在 scoreboard）。**fork-join**：等**所有**子執行緒結束才繼續；**join_any**：**任一個**結束就繼續（其他仍在跑）；**join_none**：**不等待**，立刻繼續。搭配 «disable fork»（停掉子執行緒）與 «wait fork»（等所有子執行緒結束）。

常用方法：
| 類型 | 方法 |
| dynamic array | new[]、size()、delete() |
| associative | num()、exists()、delete()、first()/next() |
| queue | push_back()、pop_front()、insert()、size() |
| 所有陣列 | sort()、unique()、find_first()、sum() 等 locator / reduction |

常見用途：
- join_any + disable fork：實作 **timeout**（等事件或等逾時，先到者勝）。
- join_none：在 run_phase 中同時啟動多個背景任務（monitor、watchdog）。

> 三星、AMD 等 DV 職缺常考筆試：陣列操作、fork-join 的執行順序、class 的 handle 與 copy。
`, String.raw`
// timeout 寫法
fork
  begin wait (done); end
  begin #10us; $error("timeout"); end
join_any
disable fork;
`);

Q('ver', 2, 2, '驗證常見的編碼陷阱：handle 複製、!= vs !==、randomize 失敗、|-> vs |=> 各是什麼？', String.raw`
= 四個高頻陷阱：**(1) 複製到 handle 而不是物件**：«b = a» 只複製 handle，monitor 若重複使用同一個 transaction 物件，scoreboard 佇列裡的每一筆都會指向最後的內容 → 每筆都要 «new» 或 «clone / copy»。**(2) 比較用 «!==»**：«!=» 遇到 X/Z 會得到 X，if(X) 不會進入真分支而**漏報錯誤**；«!==» 是四態比較，結果一定是 0/1。**(3) randomize() 失敗要檢查**：約束衝突時回傳 0，物件保持舊值，若不檢查會以為拿到新的隨機值 → «if (!tr.randomize())» 時立刻用 uvm_error 報錯。**(4) SVA 蘊含**：«|->» 後件從**前件結束的同一拍**開始檢查，«|=>» 從**下一拍**開始。

補充：
- inline constraint（«randomize() with {...}»）會和 class 內啟用的約束**同時生效**，兩者矛盾就會失敗。
- functional coverage 與 code coverage 都要看，而且**兩者都不保證結果正確**，必須搭配 scoreboard 與 assertion。
- objection 忘記 raise → run_phase 在時間 0 就結束，測試「通過」但其實什麼都沒跑。
`);

Q('ver', 2, 2, 'MCDF（多通道資料整形器）的仲裁怎麼做？驗證時要列哪些測試點？', String.raw`
= MCDF 是常見的驗證練習設計（Arm、IC 驗證課程常以它為例）：**多個 channel 各有一個 FIFO 收資料**，**arbiter 依暫存器設定的優先權選擇 channel**，**formatter 把資料打包成固定長度的封包輸出**，**暫存器介面**設定各 channel 的 enable、優先權與封包長度。仲裁一般是**依優先權選最高者**，**同優先權時依固定規則（例如 channel ID 小的先，或 round-robin，依規格版本）**，並且**一個封包傳完才換 channel**。

測試點（test points）整理：
| 類別 | 測試點 |
| 暫存器 | 預設值、讀寫、唯讀欄位、非法位址、保留位 |
| channel | 單 channel 送資料、channel enable/disable、FIFO 滿時反壓、FIFO 水位暫存器 |
| 仲裁 | 不同優先權、同優先權的順序、所有 channel 同時請求、優先權動態修改、無飢餓 |
| formatter | 各種封包長度、封包邊界、下游 ready 反壓、資料完整性與順序 |
| reset / 異常 | 傳輸中 reset、非法設定、FIFO overflow/underflow |
| 覆蓋率 | channel × 優先權 × 封包長度的 cross coverage |

> 面試時如果你沒做過 MCDF，可以把它類比成「多個 DMA channel 經過仲裁送到一個輸出介面」，用同樣的架構分析測試點。
`);

// ---------------- STA / 時序 ----------------
Q('sta', 3, 1, 'STA 和 DTA（動態時序分析 / 帶 SDF 的模擬）有什麼差別？', String.raw`
= **STA（Static Timing Analysis）**：不用測試向量，把電路拆成時序路徑，用 library 延遲**窮舉檢查所有路徑**是否滿足約束；快、完整，但**不檢查功能、不分析非同步 CDC、完全依賴約束正確**。**DTA（Dynamic Timing Analysis）**：用 **gate-level netlist + SDF 延遲反標**跑模擬，能看到真實的功能行為與時序，但**只能驗證向量有涵蓋到的路徑**，速度很慢。

| 項目 | STA | DTA（timing simulation） |
| 需要向量 | 否 | 是 |
| 完整性 | 所有路徑 | 只有被激發的路徑 |
| 速度 | 快 | 非常慢 |
| 功能檢查 | 無 | 有 |
| 用途 | 時序 sign-off | 檢查 reset、X、非同步介面、DFT 模式、STA 例外是否合理 |

STA 的四種路徑：**in→reg、reg→reg、reg→out、in→out**。

> 兩者互補：STA 負責時序 sign-off，帶 SDF 的模擬用來抓 STA 管不到的問題（錯誤的 false path、非同步行為、初始化）。
`);

Q('sta', 2, 2, 'Setup / hold time 可以是負的嗎？hold time 可以是 0 嗎？cell library 中 FF 的 hold time 有什麼特色？', String.raw`
= **可以是負的**。Library 中的 setup / hold 是相對 FF **時脈腳位**量測的；FF 內部資料路徑和時脈路徑各有延遲，若內部時脈路徑比資料路徑慢，資料可以在時脈腳位邊沿**之後**才到（負 setup），或在邊沿**之前**就變（負 hold）。**但 setup + hold 構成的取樣窗口寬度一定是正的**。Hold 為 0 或負值是可能的，而且 FF 通常**刻意設計成 hold ≈ 0 或負值**，讓兩個 FF 直接相連（shift register、scan chain）不容易出現 hold 違規。

延伸：
- library 的 setup/hold 是**查表**得到的，依 data transition 與 clock transition 而變。
- 負 hold 讓修 hold 的 buffer 變少；但 clock skew 大時仍會違規。
- 同一個 cell 在不同 corner 的值不同，hold 要在快 corner 簽核。
`);

Q('sta', 2, 2, 'SDF 檔案裡面有什麼？前模擬（pre-sim）、gate-level sim、post-layout sim 有什麼差別？', String.raw`
= **SDF（Standard Delay Format）**：由 STA 工具（«write_sdf»）產生，內容包含 **header**（版本、設計名稱、時間單位）、每個 cell instance 的 **IOPATH 延遲**（輸入到輸出的 rise/fall，常為 min:typ:max）、**INTERCONNECT 線延遲**、以及 **TIMINGCHECK**（SETUP、HOLD、RECOVERY、REMOVAL、WIDTH、PERIOD）。模擬器讀入後把延遲反標到 netlist 上，時序檢查違反時會報 timing violation 並產生 X。

模擬層級比較：
| 模擬 | 用的檔案 | 檢查什麼 |
| Pre-sim（RTL） | RTL | 功能 |
| Gate-level（zero / unit delay） | 合成後 netlist | 合成結果功能正確、X 傳播、reset、DFT 插入後的功能 |
| Post-synthesis with SDF | netlist + 合成 SDF（線延遲估計） | 初步時序 |
| Post-layout sim | APR 後 netlist + SPEF 萃取後的 SDF | 真實延遲下的功能與時序（含時脈樹） |

> 「post layout simulation 和 gate simulation 差在哪？」→ 都是 gate-level，差在**延遲資訊**：post-layout 的 SDF 含真實的繞線 RC 與 clock tree，最接近晶片實際行為。
`);

Q('sta', 2, 1, '合成時怎麼決定 PVT corner？合成需要準備哪些檔案、會產生哪些輸出？', String.raw`
= 合成通常用**最慢的 corner（SS、低電壓、最差溫度）的 .db library** 當 target library，確保 setup 能滿足；hold 一般留到 CTS 之後再處理。指令層面就是設定 «target_library / link_library» 指向該 corner 的 .db，必要時用 «set_operating_conditions» 指定操作條件。先進製程會同時看多個 corner（MCMM 合成）。

合成的輸入：
| 檔案 | 用途 |
| RTL（.v / .sv）與 filelist | 設計本身 |
| Standard cell / SRAM / IP 的 .db | 時序、面積、功耗模型 |
| SDC | 時脈、I/O delay、例外、DRV |
| （physical-aware）tech file、TLU+ / QRC、floorplan DEF、LEF | 估計繞線延遲與擁擠度 |
| UPF（多電源域） | 插入 isolation / level shifter / retention |
| DesignWare library、script | 運算元件、流程 |

合成的輸出：**gate-level netlist**、**更新後的 SDC**、**SDF**、**SVF（給 LEC 的對應資訊）**、時序 / 面積 / 功耗報告、DFT 插入後的 scan 資訊。
`);

// ---------------- CDC ----------------
Q('cdc', 3, 2, '只要打兩級 FF 就能解決所有 CDC 問題嗎？CDC 路徑上有組合邏輯會怎樣？', String.raw`
= **不能**。2FF 同步器只適用於**單 bit、變化夠慢的準位訊號**。以下情況 2FF 都不夠：**多 bit 相關訊號**（各 bit 延遲不同會取到新舊混合值 → gray、handshake、AFIFO）、**快到慢的單拍脈衝**（可能被漏掉 → toggle / 展寬 / handshake）、**分別同步後又在目的端組合（reconvergence）**、**非同步 reset 的釋放**（要 reset synchronizer）。**同步器前若有組合邏輯**：組合邏輯的 glitch 可能剛好被目的時脈取樣成一個假事件，而且多個來源訊號同時變化時組合輸出不是單調變化 → 規定**跨時脈訊號必須從來源時脈的 FF 直接輸出**。

CDC 方法選擇速記：
| 訊號 | 方法 |
| 單 bit 準位 | 2FF（高頻 / 高可靠度用 3FF） |
| 單 bit 脈衝（快→慢） | toggle synchronizer、脈衝展寬 + 回授 |
| 多 bit 計數指標 | Gray code + 2FF |
| 多 bit 任意資料 | handshake（req/ack）、MCP、AFIFO |
| reset | 非同步 assert、同步 de-assert |

> 「為什麼 clkB 需要第二級 FF？」→ 第一級可能亞穩，第二級給它約一個週期解析，MTBF 才夠大。
`);

Q('cdc', 2, 2, '一顆晶片上有很多同步器時，MTBF 怎麼算？頻率提高會怎樣？', String.raw`
= 同步器的失效是獨立的隨機事件，**N 個同步器的整體 MTBF ≈ 單一 MTBF ÷ N**。例如單一同步器 MTBF 5000 年看起來很安全，晶片上有 1000 個就剩 5 年，再乘上出貨量，現場一定會出現失效。**頻率提高時 MTBF 呈指數下降**：MTBF ∝ e^(Tr/τ)，Tr（可用的解析時間）約等於週期減去 clk-to-q 與 setup，頻率從 500 MHz 提高到 2 GHz，Tr 大幅縮短，MTBF 可能從天文數字掉到秒級。

因應：
- 高頻、先進製程、高可靠度（車用）用 **3 級同步器**或 library 的專用 **synchronizer cell**（τ 較小）。
- 同步器之間不要有組合邏輯、擺放靠近，保留完整的 Tr。
- 降低資料變化頻率（fdata）：例如只同步「有變化時」的控制訊號。

> MTBF 很大不代表不會發生，它只是平均間隔；要用「整顆晶片 × 出貨量 × 產品壽命」來評估。
`);

// ---------------- 低功耗 ----------------
Q('lp', 3, 1, 'Clock gating 怎麼做？除了 clock gating，大型設計還能怎麼省電？', String.raw`
= **Clock gating**：暫存器不需要更新時把它的時脈關掉，省下時脈樹與 FF 的動態功耗。做法是使用 **ICG（integrated clock gating）cell**：內部是 **latch + AND**，latch 在時脈低準位時鎖住 enable，避免 enable 在時脈高準位變化而產生 glitch；合成工具能把「有 enable 的暫存器群」自動轉成 ICG。

除了 clock gating：
| 層級 | 手法 |
| 架構 | 降低不必要的運算、資料重用、適當的平行度以降壓降頻 |
| 時脈 | 多層 clock gating（模組級、子系統級）、降頻、關閉不用的 PLL |
| 電壓 | **DVFS**、**多電壓域（multi-VDD）** |
| 電源 | **Power gating**（關電 + isolation + retention） |
| 製程 / cell | **Multi-Vt**（非關鍵路徑用 HVT 降漏電）、長通道 cell |
| 資料路徑 | **Operand isolation / data gating**（不用時把運算輸入固定，避免無效切換） |
| 記憶體 | SRAM 的 light sleep / deep sleep / shutdown、存取次數最佳化 |
| 編碼 | Gray code、bus invert 減少切換 |

> 面試回答「data gating、不同 block 給不同電壓」其實是正確方向，再補上 power gating、DVFS、multi-Vt 就完整了。
`);

// ---------------- 匯流排 ----------------
Q('ahb', 3, 1, '面試快答：AHB 怎麼完成 burst 傳輸？APB 和 AHB 的握手各是什麼？', String.raw`
= **AHB burst**：master 在第一拍送出 **HTRANS = NONSEQ** 與起始位址，之後每拍送 **HTRANS = SEQ** 和遞增（或 wrap）的位址；**HBURST** 指定類型（SINGLE、INCR、WRAP4/INCR4、WRAP8/INCR8、WRAP16/INCR16），**HSIZE** 指定每拍大小；master 暫時沒資料可插 **BUSY**。因為是**位址 / 資料兩級管線**，第 N 拍的資料相位和第 N+1 拍的位址相位重疊；INCR burst 不能跨 **1KB 邊界**。**握手**：AHB 用 **HREADY**（slave 拉低就延長資料相位，整條管線停住）和 **HRESP**（OKAY / ERROR，ERROR 是兩拍回應）；APB 用 **PSEL → PENABLE → PREADY**：SETUP 相 PSEL=1、PENABLE=0，ACCESS 相 PENABLE=1，**PSEL & PENABLE & PREADY 同時為 1 的那個沿完成傳輸**，PREADY=0 可插等待，PSLVERR 回錯誤。

| 協定 | 管線 | burst | 等待 | 錯誤 |
| APB | 無（每筆至少 2 拍） | 無 | PREADY | PSLVERR |
| AHB | 位址 / 資料兩級 | 有（HBURST） | HREADY | HRESP |
| AXI | 5 個獨立通道 | 有（AxLEN、最多 256 拍） | 各通道 VALID/READY | xRESP |

> 詳細內容見 APB、AHB、AXI 分類；這題是面試時 1 分鐘內要講完的版本。
`);

Q('axi', 2, 2, 'AXI 的讀寫通道之間有順序保證嗎？先寫後讀同一個位址會讀到舊值嗎？', String.raw`
= **沒有保證**。AXI 的讀通道和寫通道完全獨立，**同 ID 的讀之間、同 ID 的寫之間各自保序，但讀和寫之間沒有順序關係**。所以 master 若先發一筆寫、緊接著讀同一個位址，**讀可能比寫先到 slave，讀回舊值**。要保證讀到新值，master 必須**等寫回應（B 通道）回來之後再發讀**。

相關規則：
- 同 ID 的回應必須保序；不同 ID 可以亂序。
- AXI4 的讀資料可以在不同 ID 之間 interleave，**寫資料 W 不能 interleave**，必須依 AW 順序。
- 軟體層面對應的是 memory barrier（例如 Arm 的 DMB / DSB），硬體層面由 interconnect 和 master 的追蹤邏輯保證。

> 這題常考 DV：驗證環境的 scoreboard 若假設「寫完就能讀到」，在 AXI 系統上會誤報。
`);

// ---------------- 系統 / 架構 ----------------
Q('rtl', 2, 1, 'DMA（Direct Memory Access）的運作原理是什麼？', String.raw`
= DMA 是一個**能自己當 bus master 搬資料的硬體**：CPU 只要設定好**來源位址、目的位址、長度、傳輸模式**（或建立一串 descriptor），DMA 就會自行發出讀寫交易把資料從來源搬到目的地，**完成後發中斷通知 CPU**。CPU 在搬運期間可以做別的事，不必逐筆 load/store。

運作流程：
1. CPU 設定 DMA channel 暫存器（或 descriptor 鏈結串列）。
2. DMA 向匯流排仲裁取得使用權，依 burst 大小發出讀交易，資料暫存在內部 FIFO。
3. 再發出寫交易寫到目的地。
4. 長度用完或遇到錯誤時發出中斷、更新狀態暫存器。

常見模式：
- **Memory-to-memory**、**memory-to-peripheral**（例如送資料給 UART、crypto engine）、**peripheral-to-memory**（ADC 取樣）。
- **Scatter-gather**：用 descriptor 處理不連續的記憶體區塊。
- **Handshake**：週邊用 request 訊號告訴 DMA 何時有空間 / 有資料。

設計要點：4KB 邊界切 burst、outstanding 與 FIFO 深度、cache 一致性（搬運前後 flush / invalidate）、安全屬性（AxPROT，避免 NS DMA 存取 Secure 記憶體）。
`);

Q('rtl', 2, 1, 'Cache 如何加速 CPU？', String.raw`
= CPU 比主記憶體（DRAM）快很多，每次存取 DRAM 要幾十到上百個週期。Cache 是**靠近 CPU 的小而快的 SRAM**，利用程式的**時間區域性（剛用過的資料很快會再用）**與**空間區域性（附近的資料很快會被用到）**，把常用的資料暫存起來；命中（hit）時只要幾個週期，大幅降低平均存取時間。

關鍵概念：
- **平均存取時間 AMAT = hit time + miss rate × miss penalty**。
- **多層 cache**：L1（最小最快，分 I-cache / D-cache）、L2、L3（共享）。
- **Cache line**：一次搬一整塊（例如 64 bytes），利用空間區域性；AXI 的 WRAP burst 就是為 cache line fill 設計。
- **映射方式**：direct-mapped、set-associative、fully-associative；替換策略 LRU 等。
- **寫入策略**：write-through / write-back，write-allocate。
- **一致性**：多核或 DMA 存取時要維持 coherence（snooping、ACE / CHI 協定）。

> 安全延伸：cache 的命中與否會造成時間差，是 cache timing side channel（例如 Spectre 類攻擊）的根源。
`);

Q('flow', 2, 1, 'FPGA 和 ASIC 有什麼差別？各自的優缺點？', String.raw`
= **FPGA**：可重新程式化的晶片，由 LUT、FF、block RAM、DSP、可程式繞線組成；**開發快、可修改、沒有光罩費用**，但**單位成本高、功耗高、速度較慢**。**ASIC**：為特定功能客製化的晶片；**效能最高、功耗最低、量大時單價最低**，但**開發週期長、NRE（光罩、設計）成本極高、做完不能改**。

| 項目 | FPGA | ASIC |
| NRE 成本 | 低 | 極高（先進製程光罩數千萬美元等級） |
| 單價（大量） | 高 | 低 |
| 效能 / 功耗 | 較差 | 最佳 |
| 上市時間 | 快 | 慢 |
| 修改 | 可重燒 | 需改版（ECO / 重新流片） |
| 用途 | 原型驗證、小量產品、需要現場更新的系統 | 大量消費性產品、高效能晶片 |

延伸追問：
- FPGA 的時序約束：一樣用 SDC 類語法（Vivado 是 XDC），要注意時脈資源（BUFG）、IO 約束、跨時脈。
- FPGA 原型驗證的限制：時脈頻率較低、記憶體與類比 IP 要用替代模型、gated clock 要轉換成 clock enable。
`);

Q('flow', 2, 2, 'GAA 和 FinFET 有什麼差異？對數位設計有什麼影響？', String.raw`
= **FinFET**：通道做成立起來的**鰭（fin）**，閘極包住鰭的**三面**，比平面電晶體更能控制通道、降低漏電；電晶體寬度只能用**整數個 fin** 調整（寬度量化）。**GAA（Gate-All-Around，奈米片 nanosheet）**：通道是**水平堆疊的奈米片**，閘極**四面完全包覆**，閘極控制力更好、漏電更低、可以在更低電壓操作；奈米片**寬度可以調整**，驅動力的選擇比 fin 更有彈性。GAA 是 3nm / 2nm 世代的主流結構（各家名稱如 nanosheet、MBCFET、RibbonFET）。

對設計的影響：
- **更低的工作電壓與漏電** → 低功耗設計空間更大，但低電壓下**溫度反轉、變異（variation）**更明顯，sign-off corner 更多。
- **Cell library 與寄生參數改變**：cell 高度更小、繞線更密，**繞線電阻與 IR drop** 更嚴重；部分製程搭配 **背面供電（backside power delivery）** 改善供電。
- **POCV / LVF** 等統計時序分析成為必要。

> 面試回答抓三點：閘極包覆面數（3 vs 4）、寬度可調、低電壓與漏電優勢，再補一句對時序 / 功耗簽核的影響。
`);

Q('flow', 2, 1, '請說明完整的 IC design flow，以及每個階段用的工具。', String.raw`
= **規格與架構 → RTL 設計 → 功能驗證 → 合成 → DFT 插入 → 形式驗證（LEC）→ 實體設計（floorplan、placement、CTS、route）→ 寄生萃取 → 時序 / 功耗 / IR / EM sign-off → 實體驗證（DRC / LVS）→ tape-out → 晶圓製造 → 測試（CP / FT）→ 矽後驗證與量產**。

| 階段 | 主要工具（Synopsys / Cadence / Siemens） |
| RTL lint / CDC | Spyglass、VC SpyGlass、Questa CDC、Conformal |
| 模擬 / 驗證 | VCS、Xcelium、Questa；Verdi 看波形；formal：JasperGold、VC Formal |
| 合成 | Design Compiler / Fusion Compiler、Genus |
| DFT / ATPG | DFTMAX / TestMAX、Tessent、Modus |
| 等價檢查 | Formality、Conformal LEC |
| APR | ICC2 / Fusion Compiler、Innovus |
| 萃取 | StarRC、Quantus |
| STA / 功耗 | PrimeTime / PrimePower、Tempus / Voltus |
| IR / EM | RedHawk、Voltus |
| DRC / LVS | Calibre、ICV、Pegasus |

> 被問「用過哪些工具」時，誠實說出自己實際操作過的工具與做過的事（例如「用 DC 寫過合成 script、看過 timing report、修過 setup」），比列一長串更有說服力。
`);

})();
// ================= 數位 IC 面試題庫：後段 APR・Power・IR/EM・Signoff・物理驗證・CTS =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- 設計導入 ----------------
Q('pr', 3, 1, 'APR 導入設計（import design）需要哪些檔案？完成後要做哪些檢查？', String.raw`
= 需要：**gate-level netlist**、**tech LEF（或 tech file）**、**標準元件 / macro / IO 的 LEF**、**timing library（.lib / .db，各 corner）**、**RC 萃取模型（QRC tech、captable、TLU+）**、**SDC（各 mode）**、**MMMC 設定（view 定義）**、**UPF / CPF（多電源域）**、**floorplan / IO 排列檔或 DEF**，以及 **dont_use 清單與設計規範**。

導入後的檢查：
1. **check_design**：未連接的 pin、multi-driven net、assign、未定義的 cell、floating input。
2. **library 一致性**：每個 netlist 中的 cell 在 LEF 與 lib 都找得到；LEF 的 pin 和 lib 的 pin 一致。
3. **check_timing / report_clocks**：時脈定義正確、沒有 unconstrained endpoint。
4. **零線負載時序（zero wire load）**：先看邏輯本身是否已經違規，若是就回頭改 RTL / 合成。
5. **電源意圖**：UPF 載入成功、power domain 與 netlist 對應。
6. **dont_use / dont_touch** 是否套用正確（例如 delay cell、弱驅動 cell 不給工具亂用）。
`);

Q('pr', 2, 2, 'Tech LEF 和標準元件 LEF 各是什麼？為什麼 APR 不直接用標準元件的 GDS？', String.raw`
= **Tech LEF**：描述製程的**金屬層與 via 定義**（層名、方向、pitch、寬度、間距、電阻電容參數、via 規則）、**site** 定義、繞線規則。**Cell LEF**：每個標準元件 / macro 的**抽象圖（abstract）**：大小、pin 的位置與所在層、**obstruction（OBS，禁止繞線區）**、對稱性與 site。APR 只需要知道「元件多大、pin 在哪、哪裡不能走線」，**不需要電晶體層級的完整圖形**。

為什麼不用 GDS？
- GDS 包含所有製程層（擴散、多晶矽、井…），資料量極大，APR 用不到。
- APR 只處理擺放與金屬繞線，抽象化後速度快、記憶體小。
- 最後 **stream out** 時再把標準元件與 IP 的 GDS **merge** 進來，用 Calibre 做完整的 DRC / LVS。
`);

Q('pr', 2, 2, '什麼是 site？什麼是 track？', String.raw`
= **Site**：標準元件擺放的**最小單位格子**（寬度通常等於一個或兩個 poly pitch、高度等於 cell row 高度）；所有標準元件的寬度都是 site 的整數倍，placement 必須對齊 site。**Track**：每一層金屬上**可以走線的格線**，間距等於該層的 routing pitch；繞線器沿著 track 走線，pin 也要盡量落在 track 上才好接。

延伸：
- **Row**：一排 site 組成 cell row，相鄰 row 通常上下翻轉（flip）以共用電源軌（VDD / VSS rail）。
- 先進製程有多種 cell 高度（例如 multi-height、不同 track 數的 library：7.5T、6T），track 數越少 cell 越小，但繞線資源也越少。
`);

Q('pr', 2, 1, '請解釋 hierarchy、module、instance、block、pad 這幾個名詞。', String.raw`
= **Module**：RTL / netlist 中的**設計定義**（像類別）。**Instance**：module 被**實例化**後的實體（像物件），同一個 module 可以有多個 instance，名稱如 «u_core/u_alu»。**Hierarchy**：instance 一層包一層形成的**階層樹**；APR 時可以保留或打平（flatten）。**Block**：實體設計中**獨立做 APR 的區塊**（例如一個 CPU core、一個 crypto 子系統），做完後在頂層當成 hard macro 使用（hierarchical flow）。**Pad**：晶片邊緣的 **IO cell**（訊號、電源、地、corner、filler），負責 ESD 保護、電位轉換與驅動晶片外部。

延伸：
- 階層式設計（hierarchical PR）：各 block 平行做，頂層只處理 block 之間的連線與 floorplan，適合大晶片。
- Block 的 pin 位置、形狀、出 pin 層要和頂層協調（pin assignment）。
`);

Q('pr', 2, 2, 'APR 工具是怎麼計算 cell delay 和 net delay 的？', String.raw`
= **Cell delay**：查 library 的**延遲表（NLDM）**或**電流源模型（CCS / ECSM）**，輸入是**輸入轉換時間（input transition）**與**輸出負載電容（output load）**，用二維查表內插得到延遲與輸出 transition。**Net delay**：依繞線的 **RC 寄生參數**計算，常用 **Elmore delay** 或更準確的 **AWE / Arnoldi** 模型；**繞線前**用估計（虛擬繞線 trial route / global route 的長度乘上每單位 RC），**繞線後**用萃取出來的真實 RC（signoff 再用 StarRC / Quantus 萃取的 SPEF）。

注意：
- 先進製程的 wire resistance 很大，net delay 佔比提高，RC 模型的準確度很重要。
- CCS 模型能更準確地處理大負載與長線（輸出波形非線性）。
- PR 內建延遲計算與 signoff 工具的差異就是 **PR–PT correlation** 問題的來源。
`);

Q('pr', 3, 2, '什麼是 MMMC？由哪些部分組成？', String.raw`
= **MMMC（Multi-Mode Multi-Corner）**讓 APR 與 STA **同時在多個工作模式與多個製程角落下分析與最佳化**。在 Innovus 的設定檔中通常由下列物件組成：**library set**（某個 PVT 的 .lib 集合）、**RC corner**（QRC tech / captable + 溫度，例如 Cworst、RCworst、Cbest、RCbest、typical）、**delay corner**（library set + RC corner 的組合）、**constraint mode**（某個工作模式的 SDC，例如 func、scan shift、scan capture）、**analysis view**（delay corner + constraint mode），最後指定哪些 view 是 **setup view**、哪些是 **hold view**。

範例：
| analysis view | delay corner | mode | 用途 |
| func_ss_cworst | SS 0.72V -40C + Cworst | func | setup |
| func_ss_rcworst | SS 0.72V 125C + RCworst | func | setup |
| func_ff_cbest | FF 0.88V -40C + Cbest | func | hold |
| scan_ff_cbest | FF 0.88V + Cbest | scan shift | hold |

> view 太多會拖慢執行時間，常見做法是 placement 階段用少數主要 view，CTS / route 後再加上所有 sign-off view。
`);

Q('pr', 2, 2, 'Sign-off 頻率 1 GHz 是在哪些 corner 簽核？為什麼選這些 corner？', String.raw`
= Setup 在**慢 corner**簽核：**SS（或 SSG）製程 + 低電壓（例如額定 −10%）+ 高溫（125°C）與低溫（−40°C，溫度反轉）**，搭配 **Cworst / RCworst** 萃取角落；Hold 在**快 corner**簽核：**FF（或 FFG）+ 高電壓 + 低溫（與高溫）**，搭配 **Cbest / RCbest**，而且**hold 也要在慢 corner 檢查**（時脈樹延遲大時 skew 也大）。另外每個 mode（func、scan shift、scan capture）都要檢查。

回答時要講出的觀念：
- **為什麼 setup 看慢、hold 看快**：setup 怕資料太慢，hold 怕資料太快。
- **溫度反轉**：先進製程低電壓下低溫更慢，所以 setup 必須同時看 −40°C 與 125°C。
- **RC corner**：Cworst（電容最大）對短線 / 耦合主導的路徑最差，RCworst（電阻電容乘積最大）對長線最差。
- **Typical corner** 用於功耗估計，不用於時序簽核。

> 「你的專案」類問題：要能說出你實際用的 corner 名稱、電壓、溫度和 RC corner，以及選擇理由（foundry sign-off guideline + 產品規格）。
`);

Q('pr', 1, 3, '溫度反轉效應對 APR 與 timing sign-off 有什麼影響？', String.raw`
= 先進製程在低供電電壓下，**溫度降低使臨界電壓（Vt）上升的效應，超過遷移率提升的效應**，所以**低溫反而比高溫慢**。影響：**setup 的最差 corner 可能是低溫**，sign-off 必須同時檢查 −40°C 與 125°C 的慢 corner；**hold 的最差情況也可能出現在高溫快 corner**；corner 數量變多，MMMC view 增加，執行時間變長。

APR 如何因應：
- 在 MMMC 中同時加入高溫與低溫的 setup view，讓最佳化同時滿足。
- 不同 Vt 的 cell 反轉程度不同（HVT 更明顯），Vt swap 時要在兩個溫度都檢查。
- 漏電 / 功耗仍以高溫為最差。
`);

// ---------------- Floorplan / Power plan / Physical cells ----------------
Q('pr', 3, 1, '常見的 physical-only cell 有哪些？各自的作用是什麼？', String.raw`
= Physical-only cell 不出現在邏輯功能（netlist 的功能）中，只為了製造與可靠度而加入：

| Cell | 作用 |
| **Well tap（tap cell）** | 把 N-well 接 VDD、P-substrate 接 VSS，防止 **latch-up** |
| **Endcap / boundary cell** | 放在 row 的兩端與 macro 周圍，讓井與擴散層在邊界有完整的結構，避免製程效應（WPE、LOD）與 DRC |
| **Decap cell** | 電源與地之間的電容，提供瞬間電流、抑制動態 IR drop |
| **Filler cell** | 填滿 row 中的空隙，讓井、擴散、電源軌連續，滿足 DRC 與密度 |
| **Tie-high / tie-low** | 提供常數 1 / 0，避免閘極直接接電源（ESD 與 gate oxide 保護） |
| **Antenna diode** | 釋放製程中累積在長金屬上的電荷，修 antenna violation |
| **Spare cell** | 預先散布的閒置邏輯閘，供 metal-only ECO 使用 |
| **IO filler / corner cell** | 填滿 IO ring，讓 IO 的電源環連續 |

> Tie cell 雖然出現在 netlist 中，但面試常把它和 physical cell 一起問。
`);

Q('pr', 2, 2, 'Decap cell 的作用是什麼？是不是放越多越好？', String.raw`
= Decap 是放在 VDD 與 VSS 之間的**電容**，當大量 cell 同時切換、瞬間需要大電流時，由附近的 decap **就近供應電荷**，降低**動態 IR drop** 與電源雜訊；也能平滑電源網路的高頻雜訊。**不是越多越好**：decap 本身是 MOS 電容，**有閘極漏電（增加 leakage）**、**佔面積**（擠壓擺放與繞線資源），過多的電容與封裝電感也可能造成**電源網路共振**。

正確用法：
- 先做動態 IR 分析，在 **hot spot（高切換區域，例如時脈樹附近、大型 datapath）**附近補 decap。
- 用 filler 位置放 decap filler（decap + filler 二合一），不額外增加面積。
- 選低漏電的 decap 型號；低功耗設計的關電域中 decap 的漏電也要考慮。
`);

Q('pr', 2, 2, 'Tap cell 的間距怎麼決定？怎麼檢查 tap cell 擺放是否足夠？', String.raw`
= Tap cell 間距由 **foundry 的 latch-up 規則**決定：規則會規定**井（well）或基底中任一點到最近 tap 的最大距離**。APR 通常用**棋盤式（checkerboard）交錯擺放**，相鄰 row 錯開，所以實際設定的間距大約是規則距離的兩倍（依規則定義是「到最近 tap 的距離」還是「兩個 tap 之間的距離」而定，要看 design rule manual）。

檢查方法：
- APR 工具內建檢查（例如 Innovus 的 «verifyWellTap»、ICC2 的 well tap 檢查）確認每個位置都在規定距離內。
- macro 周圍、row 斷開處、power domain 邊界、不同電壓的 well 要特別檢查。
- 最終以 **Calibre DRC 的 latch-up 規則**簽核。
- 放置 tap 後要做 legalize 與 DRC，確認沒有和其他 cell 重疊或造成間距違規。
`);

Q('pr', 1, 3, 'IO port 處出現 min area DRC，怎麼避免與修復？', String.raw`
= Min area 規則要求**每一塊獨立的金屬圖形面積不能小於某個值**。IO pin（block 的 port）常被做成很小的矩形、又只有一小段連線，就容易違規。**預防**：pin 規劃時就設定**足夠的 pin 寬度與長度**（符合該層的 min area 與 min width），選擇合適的出 pin 層、讓 pin 對齊 track；**修復**：把 pin 形狀**加長 / 加寬**、在 pin 上**補一塊金屬（patch）**、改到最小面積要求較小的金屬層，或讓繞線從 pin 延伸足夠長度。

注意：
- 修改 block pin 形狀要同步更新頂層使用的 LEF / abstract，避免頂層與 block 不一致。
- 修完重新跑 DRC 確認沒有引入 spacing 違規。
`);

Q('pr', 3, 2, '什麼是 power switch cell？為什麼要加？common N-well 與 two N-well 兩種有什麼差別？', String.raw`
= Power switch 是**串在電源路徑上的大電晶體**（header 是接 VDD 的 PMOS，footer 是接 VSS 的 NMOS），用來在區塊閒置時**切斷電源**，把該區塊的**漏電幾乎降為零**。**好處**：大幅降低待機漏電。**代價**：**面積**、**switch 本身的電阻造成 IR drop**、**喚醒時間與 inrush current（開電瞬間大電流）**、需要 isolation / retention / always-on 控制，驗證與實作都更複雜。

開電控制：
- 常把 switch 串成 **daisy chain**，控制訊號一顆一顆傳，分批打開；也常分成 **trickle（小，先開）** 與 **hammer（大，後開）** 兩種，先小電流充電再全開，避免 inrush current 拉垮其他電源域。
- 最後一顆回傳 **ack** 給 PMU，代表電源已穩定。

Common N-well 與 two N-well（依 library 文件為準）：
- **Common N-well**：switch 輸入端（常開 VDD）與輸出端（switched VDD）的 PMOS 共用同一個 N-well，N-well 接到**常開電源**；擺放較簡單、面積較小，但同一列旁邊的標準元件 N-well 偏壓也來自常開電源，要符合 library 的井連接規則。
- **Two N-well**：輸入與輸出側各有獨立的 N-well，**switched domain 的井可以跟著關電**；適用於 domain 內元件的 N-well 接 switched VDD 的情況，擺放時要注意兩種井之間的**間距規則**與不能共用 row 的限制。

> 回答「你的專案怎麼供電」：說明常開 VDD 從頂層 stripe 經 switch 進入 domain 內的 VDD_SW stripe，switch 以陣列或 column 方式均勻擺放，數量由 IR drop 與喚醒時間決定。
`);

Q('pr', 2, 2, 'Metal stack 怎麼選？Power plan 怎麼規劃？', String.raw`
= **Metal stack**（例如 1P9M、1P11M）決定有幾層金屬、各層厚度與 pitch：**下層薄而密**（給標準元件 local 繞線），**中層**給一般訊號，**上層厚而寬**（電阻小）給**電源網路、時脈與長距離訊號**。選擇依據：設計的繞線需求（cell 密度、macro 數量）、電源需求、成本（層數越多越貴）、IP（SRAM、IO）支援的 stack。

**Power plan** 常見結構：
1. **Power ring**：core 周圍（以及 macro 周圍）的電源環。
2. **Stripes（mesh）**：上層厚金屬水平與垂直交錯的網格，寬度與間距由 **IR drop 與 EM 預算**決定。
3. **Follow pins / rails**：M1（或 M0）上沿 cell row 的 VDD / VSS 軌。
4. **Via stack**：從上層 stripe 一路打 via 到 rail，via 數量要足夠。
5. **Macro 供電**：SRAM 的 pin 接到網格、周圍加 ring 或 strap。
6. **多電源域**：每個 domain 各自的電源網格、power switch 擺放、always-on 電源的繞線。

> 規劃完先做**早期 IR 分析（early rail analysis）**，再決定 stripe 的寬度 / pitch 是否足夠，避免後期大改。
`);

Q('pr', 2, 2, 'Guide、region、fence 是什麼？各用在什麼情況？', String.raw`
= 三者都是**限制 placement 範圍**的方式，嚴格程度不同：**Guide（soft guide）**：建議某群 cell 放在某區域附近，**工具可以違反**，用於引導相關邏輯靠近；**Region**：指定的 cell **必須放在區域內**，但**區域內也可以放其他 cell**；**Fence**：指定的 cell 必須放在區域內，而且**其他 cell 不能放進來**（最嚴格）。

應用場景：
| 類型 | 例子 |
| Guide | 讓某個 datapath 或與某 macro 相關的邏輯靠近 macro，改善時序 |
| Region | 把高速介面邏輯限制在 IO 附近，但允許其他邏輯填空 |
| Fence | Power domain（關電區域）、需要隔離的安全電路、多電壓區域 |

> 過度使用 region / fence 會造成局部密度過高與繞線擁擠，要搭配 utilization 檢查。
`);

Q('pr', 2, 2, 'Utilization（利用率）做到多高合理？太高或太低有什麼影響？局部 density 太高有什麼風險？', String.raw`
= Utilization = **標準元件面積 ÷ 可擺放面積**。常見起始值約 **60%～75%**（依製程、繞線層數、macro 數量而定），最後完成後通常 70%～85%。**太高**：繞線擁擠（congestion）、DRC 難收斂、沒有空間給時序最佳化與 ECO buffer、局部 IR drop 與溫度高。**太低**：晶片面積浪費、線變長導致時序與功耗變差。

局部 density 太高的風險：
- **擁擠 → 繞不通或繞遠** → 時序變差、DRC 違規。
- **動態 IR drop hot spot**、局部發熱。
- **Crosstalk** 增加。

規避方法：
- **Placement blockage**（hard / soft / partial）限制某區域的密度（例如 partial 50%）。
- **Cell padding**（在高 pin 密度的 cell 周圍留空間）。
- 調整 floorplan（macro 位置、通道寬度）、使用 congestion-driven placement。
`);

Q('pr', 1, 2, '什麼是 tie cell？為什麼不能直接把閘極接到 VDD / VSS？', String.raw`
= Tie-high / tie-low cell 提供**常數 1 或 0** 給需要固定值的輸入。**不能直接接電源**的原因：**ESD 與電源突波**會直接打到閘極氧化層造成損壞；tie cell 內部用一個電晶體隔開，讓閘極透過電晶體的通道接到電源，提供**保護與阻抗**。另外直接接電源在 LVS / ERC 也常被視為違規。

實務：
- 合成後 netlist 中的 1'b0 / 1'b1 在 APR 時由工具插入 tie cell（設定最大 fanout 與距離）。
- 一個 tie cell 驅動的 pin 數與距離要限制，避免長線。
`);

// ---------------- Placement ----------------
Q('pr', 2, 2, 'refinePlace / legalize 的作用是什麼？和 ecoPlace 有什麼差別？checkPlace 會檢查什麼？', String.raw`
= **refinePlace / legalize_placement**：把 cell **移到合法位置**——對齊 site 與 row、不重疊、方向正確、符合 placement blockage 與 region 規則，並在移動量最小的前提下做局部最佳化。**ecoPlace**：只擺放 **ECO 新增或尚未擺放的 cell**，盡量不動已擺好的 cell（用在 ECO 之後）。**checkPlace / check_legality**：檢查所有 cell 是否合法擺放。

checkPlace 常見違規：
| 違規 | 說明 |
| Overlap | cell 互相重疊 |
| Off-site / off-row | 沒有對齊 site 或 row |
| Unplaced | 有 cell 沒有被擺放 |
| Orientation | 方向錯誤（row 翻轉不符） |
| Placement blockage / fence 違規 | cell 放在禁止區域或不屬於該 fence |
| Spacing / edge rule | 先進製程 cell 之間的 edge spacing 規則（例如特定 cell 不能相鄰） |
`);

Q('pr', 2, 2, '什麼是 scan chain reorder？為什麼要做？利弊是什麼？', String.raw`
= 合成時插入的 scan chain 順序是依邏輯而定，**不考慮實體位置**，相鄰的 scan FF 可能放在晶片兩端，scan 連線又長又亂。**Scan reorder** 在 placement 之後依**實際位置**重新排列 chain 內 FF 的連接順序（同一條 chain、同一時脈域內），讓 scan 連線變短。

好處：
- 大幅減少 scan 繞線長度與擁擠度。
- 降低功耗與面積（buffer 減少）。

代價 / 注意：
- 必須輸出新的 **scandef**，並更新 ATPG 所需的 scan chain 資訊，否則 ATPG 向量與實際 chain 不符。
- 只能在允許的範圍內重排（同一時脈 / 同一 edge / 同一 power domain），跨時脈域需要 lockup latch。
- Scan 路徑變短，**hold 違規可能變多**（FF 直接相連），需要修 hold。
`);

Q('pr', 2, 2, '為什麼 ICG 的 enable 腳位容易有 setup violation？', String.raw`
= ICG 通常擺在 **clock tree 的上游**（靠近時脈源），所以 ICG 的**時脈到達時間比下游 FF 早**；而 enable 訊號來自一般暫存器，launch 時脈經過完整的 clock tree 才到。對 enable 路徑來說，**capture 時脈（ICG 的 clock pin）早到、launch 時脈晚到**，等於**負的 skew**，setup 可用時間變少。另外 enable 的邏輯常常很深（很多條件組合），而且一個 ICG 的 enable 可能**扇出到很多 FF 的條件**。

改善方法：
- **把 ICG 往下游放**（靠近它驅動的 FF，clone ICG），減少 skew 差。
- **Early clock flow / CCOpt**：CTS 時把 ICG 的時脈延後（useful skew）。
- RTL 層面：**enable 邏輯提早一拍計算**（pipeline the enable）、簡化 enable 邏輯。
- 合成時設定 clock gating 的 setup margin，讓工具在合成階段就預留時間。
`);

Q('pr', 1, 3, '什麼是 early clock flow（trial clock tree）？', String.raw`
= 傳統流程在 placement 階段把時脈視為**理想時脈**，等到 CTS 才知道真實的 skew 與 latency，常常 CTS 後時序大幅變差（尤其 ICG enable、跨大面積的路徑）。**Early clock flow** 在 **placement 階段就建立一個快速的試驗時脈樹**，用接近真實的時脈延遲來做 placement 最佳化，讓 placement 與 clock 同時考慮（concurrent clock and data），減少 CTS 前後的時序落差。

好處：
- CTS 前就能看到時脈相關的時序問題（ICG enable、時脈不平衡）。
- 可以搭配 useful skew 在早期就調整。

代價：
- placement 執行時間增加；試驗時脈樹和最終時脈樹仍有差異，要在 CTS 後確認。
`);

Q('pr', 2, 2, '什麼是 useful skew？預設開啟 useful skew 有什麼風險？', String.raw`
= Useful skew 是**刻意調整個別 FF 的時脈延遲**，把有餘裕路徑的時間借給時序緊的路徑：延後 capture FF 的時脈，讓前一級多出 setup 時間。好處是**不加邏輯就能改善 setup**、減少為了時序而插入的 buffer 與 upsizing。

風險：
- **下一級變緊**：被延後的 FF 作為 launch 時，下一級的時間變少。
- **Hold 變差**：時脈延後會讓 hold 更難滿足，需要更多 hold buffer。
- **Clock tree 變複雜**：功耗與面積增加、時脈網路的 OCV 悲觀量變大。
- **跨 corner 不一致**：在某個 corner 借時間，可能在另一個 corner 不成立（MCMM 下要全部檢查）。
- **安全 / 同步器路徑**不希望被調整，要排除。
`);

Q('pr', 2, 2, '什麼是 group path？為什麼要用？', String.raw`
= «group_path» 把時序路徑分成不同的**群組**（例如 reg2reg、in2reg、reg2out、in2out，或依關鍵模組分組），最佳化工具**各群組分別計算 WNS / TNS 並分別最佳化**。如果不分組，某一類很難修的路徑（例如 IO 路徑、約束還不準的介面）會**佔掉工具的最佳化資源**，讓內部 reg2reg 路徑得不到改善。

用法：
- «group_path -name reg2reg -from [all_registers] -to [all_registers]»
- «group_path -name in2reg -from [all_inputs] -to [all_registers]»
- 可以設定 **weight**，讓工具優先處理重要群組。
- 報告時用 «report_timing -group» 分別看各群組的狀況。
`);

Q('pr', 2, 2, '為什麼 APR 每個階段都要設定 clock uncertainty？它怎麼影響 setup 和 hold？', String.raw`
= Uncertainty 用來涵蓋**尚未確定或無法精確建模的時脈誤差**：**jitter**、**CTS 前尚未知道的 skew**、以及**額外 margin**（給 PR 與 sign-off 工具之間的差異、OCV 估計不足等）。**Setup**：uncertainty 直接從可用時間扣除；**Hold**：uncertainty 加在 hold 要求上（同一個邊沿的 jitter 可以抵消，所以 hold 通常只放 skew 與 margin，數值比 setup 小）。

各階段設定：
| 階段 | setup uncertainty 包含 |
| Placement（理想時脈） | jitter + 預估 skew + margin（較大） |
| Post-CTS（propagated clock） | jitter + margin（skew 已是真實值，所以比 place 階段小） |
| Post-route / sign-off | jitter + 規定的 sign-off margin |

> 「PostCTS 的 uncertainty 和 place 階段有何不同？」→ 拿掉預估 skew 的部分；若沒有調整，CTS 後會雙重計算 skew，過度悲觀。
`);

// ---------------- CTS ----------------
Q('pr', 3, 2, 'Clock tree synthesis（CTS）包含哪些步驟？CTS spec 要設定哪些內容？', String.raw`
= CTS 的主要步驟：**(1) 讀入時脈定義與 CTS spec** → **(2) 分析時脈結構**（找出 root、sink、ICG、clock mux、generated clock、exclude pin）→ **(3) clustering**（依位置把 sink 分群）→ **(4) 插入 clock buffer / inverter 建樹** → **(5) balancing**（平衡各 sink 的 latency，達到 skew 目標）→ **(6) clock net 繞線**（使用 NDR）→ **(7) post-CTS 最佳化**（修 setup / hold、DRV）。

CTS spec 常見內容：
| 項目 | 說明 |
| Target skew / latency | 目標 skew 與最大插入延遲 |
| Max transition / capacitance / fanout | 時脈網路的 DRV 限制（通常比資料網路嚴格） |
| Buffer / inverter cell list | 允許使用的 clock cell |
| NDR | 時脈線的寬度、間距、shielding |
| Skew group | 哪些 sink 要互相平衡 |
| Exclude / ignore / stop pin | 哪些 pin 不平衡或停止往下長樹 |
| Routing layer | 時脈使用的金屬層（trunk 用上層、leaf 用下層） |
`);

Q('pr', 2, 2, '長 clock tree 用 clock buffer 還是 clock inverter？為什麼不用一般的 buffer / inverter？', String.raw`
= 主流是用 **clock inverter**（或成對使用）：inverter 只有一級，**延遲小、面積小**，而且上升 / 下降延遲比較對稱，成對使用時可以抵消 **duty cycle 失真**。**Clock cell 與一般 cell 的差別**：clock cell 經過特別設計與特性化，**上升與下降時間平衡**（避免 duty cycle 失真累積）、**驅動力強、輸入電容與延遲穩定**、對 PVT 變異較不敏感，library 也提供更完整的時脈相關特性；一般 buffer 的 rise / fall 不對稱，經過多級後 duty cycle 會明顯偏移，影響半週期路徑與 min pulse width。

Clock gating cell 的選擇：
- 選驅動力適中的 ICG，避免太弱造成 transition 違規或太強浪費功耗。
- ICG 的位置影響 enable 的 setup（見 ICG 那題）與 clock tree 的平衡。
`);

Q('pr', 2, 2, '怎麼檢查 clock tree 是否做平（balance）？沒平怎麼修？CTS 跑不出來怎麼 debug？', String.raw`
= **檢查**：看 CTS 報告中各 skew group 的 **latency（min / max）**、**skew** 是否達到目標，用 «report_clock_tree / report_ccopt_skew_groups»（依工具）查看，並高亮最長與最短的 clock path 看是否合理。標準是**達到 CTS spec 的 skew 目標，且 post-CTS 的 setup / hold 可以收斂**（skew 本身不是最終目的，時序才是）。

沒平的常見原因與修法：
| 原因 | 修法 |
| 某些 sink 被 macro / blockage 擋住，繞很遠 | 調整 floorplan、開通道、移動 ICG |
| 某個 sink 群特別遠（例如 IO 附近） | 設定獨立 skew group 或放寬該群目標 |
| clock mux / 分頻器造成結構不對稱 | 檢查 generated clock、設定 through / stop pin |
| 時脈 cell 驅動不足 | 放寬或調整 cell list、加大驅動 |
| 錯誤的 exclude / ignore pin | 修正 CTS spec |

CTS 跑不出來（常卡在 balance）：
- 檢查 **CTS spec 是否不可能達成**（skew 目標太嚴、latency 上限太小）。
- 檢查**時脈結構**：多個時脈在同一 sink 會合、clock loop、無法辨識的 clock gating、SDC 沒定義的時脈。
- 看 log 中卡住的 skew group，針對它放寬目標或修正結構。
`);

Q('pr', 2, 2, '怎麼從 CTS 報告看 latency、skew 和 clock tree 級數？級數多代表什麼？什麼是 no_sdc_clock？', String.raw`
= CTS 報告（或 «report_clock_tree / report_ccopt_clock_trees»）會列出每個時脈 / skew group 的 **最大與最小 latency、skew、sink 數量、buffer / inverter 數量、最大級數（depth）**。**級數多**代表：**latency 大、OCV 悲觀量大**（時脈路徑越長，derate 造成的不確定越大）、時脈功耗高、受雜訊影響多；通常表示時脈需要跨很長距離、或 fanout 結構不佳。

no_sdc_clock：
- 工具在時脈網路上發現**沒有對應 SDC 時脈定義**的分支（例如某個 generated clock 漏定義、或時脈經過工具看不懂的邏輯）。
- 風險是那一段**沒被當成時脈處理，可能漏長樹或 latency 錯誤**。
- 處理：補上 SDC 的 create_clock / create_generated_clock，或確認該分支確實不需要長樹；最後檢查所有 sink 都有被 CTS 覆蓋（report 中沒有 unbuffered / ideal 的 sink）。
`);

Q('pr', 2, 2, 'Clock tree 上的 trunk、leaf 是哪一段？為什麼 clock net 要設 NDR？', String.raw`
= **Trunk（樹幹）**：從時脈源到各區域的**上層主幹**，線長、負載大；**Leaf（樹葉）**：最後一級 buffer 到 **FF 時脈腳位**的那一段。**NDR（Non-Default Rule）**：時脈線使用**加寬、加大間距、甚至 shielding** 的特殊繞線規則。原因：**降低電阻（線寬）**、**降低耦合電容與 crosstalk（間距 / shielding）**、**改善 EM**（時脈切換最頻繁）、讓 latency 更穩定。

常見設定：
- Trunk：2W2S（兩倍寬、兩倍間距）甚至 shielding，走上層金屬。
- Leaf：預設寬度或 1W2S，避免繞線資源吃太多（leaf 數量龐大）。
- 時脈網路的 max transition 通常比資料網路更嚴格。
`);

Q('pr', 2, 2, '什麼是 common clock path？common path 上的 crosstalk 對 setup / hold 有什麼影響？', String.raw`
= **Launch clock path**：時脈源到 **launch FF** 時脈腳位的路徑；**capture clock path**：時脈源到 **capture FF** 的路徑。兩者**共用的那一段**是 **common clock path**，分岔之後是 **uncommon path**。CRPR 會移除 common path 上 OCV 造成的悲觀量（同一段線不可能同時又快又慢）。

Common path 上的 crosstalk：
- **Setup 檢查**是 launch 邊沿與**下一個** capture 邊沿，兩次經過 common path 的時間不同，crosstalk 可能讓兩次延遲不同，所以**不能完全移除**，一般 CRPR 對 SI delta 會保守處理。
- **Hold 檢查**是**同一個**邊沿，common path 上的延遲（包含 crosstalk）對 launch 與 capture 完全相同，**可以抵消**。

> 所以時脈網路要做 NDR / shielding，降低 common path 上的 crosstalk 對 setup 的影響。
`);

Q('pr', 2, 2, 'CTS 之後還要看 setup 嗎？PostCTS 有哪些最佳化方法？setup 變差 150 ps 怎麼分析？', String.raw`
= **要看**。CTS 前用理想時脈，CTS 後時脈有真實的 **latency、skew、transition 與 OCV**，setup 一定會改變（通常變差），而且 hold 從這時候開始才真正需要修。

PostCTS 最佳化手法：
- Setup：cell upsizing、Vt swap、buffer 插入 / 移除、邏輯重組、移動 cell 縮短路徑、useful skew 調整時脈。
- Hold：插入 delay buffer、downsizing、使用 HVT。
- DRV：transition / cap / fanout 修正。

setup 變差 150 ps 的分析思路：
1. **看 skew**：是不是 capture 時脈比 launch 早（負 skew），例如 ICG enable 路徑、跨長距離的路徑。
2. **看 uncertainty**：PostCTS 是否還保留了預估 skew 的 uncertainty（雙重計算）。
3. **看 OCV**：時脈路徑變長後，derate 造成的悲觀量增加（latency 越大影響越大）。
4. **看時脈 transition**：時脈 transition 變大會讓 FF 的 clk-to-q 與 setup 變大。
5. **看 placement 擾動**：CTS 插入 buffer 後 legalize 讓資料路徑的 cell 被移動。
6. 對症處理：調整 CTS 目標、ICG 位置、useful skew、uncertainty 設定，再做 postCTS 最佳化。
`);

Q('pr', 2, 1, 'PostCTS 完成後的 checklist 有哪些？', String.raw`
= 1. **時脈品質**：各 skew group 的 latency、skew、級數、時脈 transition 是否符合 CTS spec；沒有漏長樹的 sink。2. **時序**：所有 setup / hold view 的 WNS、TNS、違規數；特別看 ICG enable、IO 路徑。3. **DRV**：max transition、max cap、max fanout（時脈與資料網路都要）。4. **擺放**：checkPlace 合法、利用率與局部密度、congestion map。5. **Clock net**：是否有 NDR、是否已繞線（或 pre-route）、時脈 cell 是否用了 dont_use 以外的型號。6. **功耗**：時脈樹功耗、buffer 數量是否異常。7. **Log 檢查**：error / warning（no_sdc_clock、無法平衡的 skew group、未擺放的 cell）。
`);

Q('pr', 2, 2, 'Setup violation 和 hold violation 各容易出現在哪些地方？', String.raw`
= **Setup 容易出現**：**邏輯很深的路徑**（大比較器、乘法器、優先權鏈）、**長距離連線**（跨 macro、跨晶片的路徑、IO 路徑）、**高 fanout 網路**、**ICG enable 路徑**（負 skew）、**SRAM 讀出路徑**（macro 的 clk-to-q 大）、**擁擠區域繞遠的線**。**Hold 容易出現**：**FF 直接相連**（shift register、scan chain、同步器）、**時脈 skew 大的路徑**（capture 時脈比 launch 晚很多）、**跨時脈樹不同分支的路徑**、**macro 輸出直接進 FF**、**快 corner 下的短路徑**。

> 回答時加上修法方向：setup 從邏輯與實體兩方面修；hold 主要插 delay cell，但要注意不要打壞 setup，並在所有 corner 檢查。
`);

Q('pr', 1, 2, '什麼是 min pulse width？什麼是 latch-up 和 antenna effect？', String.raw`
= **Min pulse width**：FF、latch、SRAM 的時脈（或 reset）腳位要求**高準位與低準位都至少維持某個時間**，否則內部無法正確動作；時脈經過不對稱的 buffer 造成 duty cycle 失真、或時脈頻率很高時容易違規，STA 會檢查。**Latch-up**：CMOS 中寄生的 **PNPN（SCR）結構**被觸發後形成低阻抗路徑，電源到地大電流導通，可能燒毀晶片；預防靠 **well tap**（降低井與基底電阻）、guard ring、IO 的 ESD 設計。**Antenna effect**：製造時（電漿蝕刻）長金屬線會累積電荷，若只連到閘極（還沒連到可放電的擴散區），電荷可能**擊穿閘極氧化層**；修正靠**跳層繞線（jumper，換到上層）**、**插 antenna diode**、或縮短線長。
`);

// ---------------- Timing signoff / ECO ----------------
Q('pr', 3, 2, 'PT timing ECO 是怎麼做回設計中的？需要多次迭代嗎？DMSA 修完還有 hold violation 怎麼手動修？', String.raw`
= 流程：**PT（DMSA，多 scenario）分析 → «fix_eco_timing / fix_eco_drc» 產生修改 → «write_changes» 輸出 ECO 指令檔（APR 工具格式）→ 在 APR 中執行 ECO 指令並 «ecoPlace / ecoRoute» → 重新萃取 SPEF → 回到 PT 重新分析**。通常**需要迭代**：ECO 會移動 cell、改變繞線與耦合，可能產生新的違規，一般迭代 2～3 次收斂。

手動修 hold：
1. 從報告找出違規路徑，確認 setup 是否有餘裕（在所有 setup corner）。
2. 在**靠近 capture FF 的 D 腳位**插入 delay buffer（或 downsize 前一級），避免影響其他共用路徑的 endpoint。
3. 檢查插入位置有空間（physical-aware）、不造成 DRV。
4. 把修改寫成 ECO script（例如 «insert_buffer» / «size_cell» 指令，或 PT 的 «write_changes» 格式），交給 APR 執行，再回 PT 確認。
`, String.raw`
# PrimeTime 手動 ECO 範例
insert_buffer [get_pins u_core/u_reg_12/D] DLY2X1 -new_cell_names hold_eco_1
size_cell     u_core/U1234 BUFX2
write_changes -format icc2tcl -output eco_hold.tcl
`, 'txt');

Q('pr', 2, 3, 'PT 報 setup 有 100 ps 違規，但 APR 工具裡沒有違規，可能是什麼原因？怎麼改善？', String.raw`
= 這是 **PR–PT correlation（相關性）**問題，常見原因：**(1) 寄生參數不同**：APR 用內建萃取（較快、較粗略），PT 用 StarRC / Quantus 的 sign-off 萃取；**(2) SI（crosstalk）**：APR 沒開 SI 或計算方式不同，PT 加上 crosstalk delta delay；**(3) OCV / derate 設定不同**（flat OCV vs AOCV / POCV、derate 值不同）；**(4) corner / library 版本不同**；**(5) SDC 或 uncertainty 不同**；**(6) CRPR、時脈 propagated 設定不同**；**(7) 延遲計算模型不同**（NLDM vs CCS）。

改善方法：
- **對齊設定**：同樣的 library、corner、SDC、derate、CRPR、SI 設定。
- APR 使用 **sign-off 品質的萃取與 SI 分析**（或至少開啟 SI-aware 最佳化）。
- 在 APR 階段**多留 margin**（加大 setup uncertainty）來吸收差異。
- 定期做**相關性分析**：比較兩邊同一批路徑的 slack 差異，找出系統性偏差。
- 最後以 PT 為準做 ECO 修正。
`);

Q('pr', 2, 2, 'Max transition / max cap 違規怎麼修？driver 已經是最大驅動還是違規怎麼辦？DRV 包含哪些？修正順序？', String.raw`
= **DRV（Design Rule Violation）**包含 **max transition、max capacitance、max fanout**（有時加上 max length）。一般修法是 upsizing driver、插 buffer、縮短線長。**Driver 已經最大還違規**：代表**負載太重或線太長**，要**切分負載**：插 buffer 建成 buffer tree、**複製 driver（cloning）**分擔 fanout、**移動 cell 縮短線長**、改走**上層低電阻金屬**或用 NDR（加寬）、必要時回 RTL / 合成降低 fanout。

修正順序（業界常見）：
1. **DRV（transition / cap / fanout）**：先修，因為 transition 會影響延遲計算，不修好時序數字不可信。
2. **Setup**。
3. **Hold**（插 buffer 可能影響 setup，所以放在 setup 之後，並保留 setup margin）。
4. **Leakage / power recovery**（把有餘裕的 cell 換成 HVT 或縮小），最後做，避免回收後又破壞時序。
`);

Q('pr', 2, 2, 'Crosstalk 和 noise 有什麼不同？noise violation 容易出現在哪些路徑？怎麼修？', String.raw`
= **Crosstalk delay**：aggressor 切換時讓**正在切換的 victim** 變快或變慢，影響的是**時序**（setup / hold）。**Noise（glitch）**：aggressor 切換時在**靜止的 victim** 上耦合出**突波**，若突波超過接收端的雜訊容限，會讓 FF 或 latch **取到錯誤值**，影響的是**功能**。

容易出現 noise violation 的地方：
- **長的平行走線**、**弱驅動的 victim**（driver 小、線長）。
- **靠近時脈或高頻切換網路**的訊號。
- **高阻抗節點**、latch 的 enable、非同步 reset、時脈網路本身。

修正方法：
- 加大間距、**shielding**、換層減少平行長度。
- **加強 victim 的驅動**（upsize）、插 buffer 切短線。
- 降低 aggressor 的轉換速率（downsize aggressor）。
`);

Q('pr', 2, 2, '什麼是 pre-mask ECO 和 post-mask ECO？', String.raw`
= **Pre-mask ECO**：光罩**尚未製作**前的修改，所有層都還能改，可以**新增任何 cell**、重新擺放與繞線（常稱 all-layer ECO）。**Post-mask ECO（metal-only ECO）**：base layer（電晶體相關的層）的光罩已經做好或晶片已經流片，只能**修改金屬層與 via**，用**預先擺好的 spare cell**（或可程式化的 ECO GA cell / filler）改接線來實現功能修改，大幅節省光罩費用與時間。

重點：
- 設計時要預留足夠且分散的 **spare cell**（各種常用閘與 FF）。
- Metal ECO 要盡量只改少數金屬層，改的層越少越省成本。
- 修改後一樣要做 LEC、STA、DRC / LVS 完整驗證。
`);

Q('pr', 1, 2, 'Timing sign-off 的 OCV derate 怎麼設定？', String.raw`
= Derate 值通常來自 **foundry 的 sign-off guideline**，不是自行決定。常見方式：**flat OCV**（例如 data late 1.05～1.08、clock early 0.95）、**AOCV**（依路徑深度與距離查表）、**POCV / LVF**（library 內含每個 cell 的變異 σ，以統計方式計算，常用 3σ）。另外會加上 **電壓 / 溫度的局部變化 derate**、**線延遲 derate**，以及公司內部要求的額外 margin。

設定重點：
- setup 檢查：launch clock + data 用 late，capture clock 用 early；hold 相反。
- 開啟 **CRPR** 移除 common path 的悲觀量。
- 先進製程以 POCV + LVF 為主流，flat OCV 過於悲觀。
`);

// ---------------- IR drop / EM ----------------
Q('pr', 3, 2, 'IR drop 分析（RedHawk / Voltus）需要哪些輸入？主要檢查哪些項目？', String.raw`
= **輸入**：**LEF / DEF**（擺放與繞線）、**tech file 與金屬層 RC 資訊**、**library（.lib，含功耗資訊）**與 **cell 的電流 / 電容模型**（例如 RedHawk 的 APL）、**SPEF**（訊號網路寄生）、**STA timing window**（切換時間點）、**切換活動**（VCD / FSDB 或預設 toggle rate）、**電源 pad / bump 位置與封裝模型**、**電壓與頻率設定**、**macro 的電源模型**。

主要檢查：
| 類型 | 說明 |
| **Static IR drop** | 平均電流下的壓降，檢查電源網路的整體強度 |
| **Dynamic IR drop** | 實際切換時的瞬間壓降（vectorless 或 vector-based） |
| **EM** | 電源網路與訊號線的電流密度 |
| **Grid check / weakness** | 電源網路連接性：斷開、缺 via、浮接的圖形 |
| **Min resistance path** | 從電源 pad 到每個 instance 的最小電阻路徑 |
`);

Q('pr', 2, 2, 'IR drop 的 sign-off 標準是多少？靜態與動態各要求多少？', String.raw`
= 標準**依 foundry、公司與產品而定**，常見的經驗值：**Static IR drop 約 VDD 的 2%～5% 以內**（很多公司要求 3% 左右），**Dynamic IR drop 約 VDD 的 5%～10% 以內**（依頻率與時序餘裕而定）。更精確的做法是把 IR drop 納入時序：用 **IR-aware STA**（依每個 instance 的實際電壓計算延遲）確認時序仍然滿足。

面試回答重點：
- 說出「依公司 / foundry 規範」並給出常見數字範圍。
- 說明 IR drop 會讓 cell 變慢，所以 sign-off 時的低電壓 corner 要涵蓋 IR drop 預算（例如 corner 用 0.9 VDD，其中一部分就是 IR 預算）。
- 動態 IR 也要看**最差的時間窗**（例如時脈邊沿後大量切換）。
`);

Q('pr', 2, 2, 'IR drop 的 grid check 和 minimum resistance path tracing 在檢查什麼？IR drop checklist 有哪些？', String.raw`
= **Grid check（weakness check）**：檢查電源網路的**完整性與連接性**——是否有**沒有連到電源的 instance**、**浮接的金屬圖形**、**缺少 via**、stripe 斷開、macro 電源 pin 沒接好。**Minimum resistance path tracing**：計算從電源 pad / bump 到每個 instance 電源腳位的**最小電阻路徑**，電阻特別大的 instance 代表**電源網路在該處很弱**（via 不足、stripe 太細或太遠、繞了很遠才接上），是靜態與動態 IR 的潛在熱點。

IR drop checklist：
1. 所有 instance 與 macro 都連接到正確的電源 / 地（含多電源域）。
2. Grid check 無斷開、無缺 via。
3. 最大電阻路徑在合理範圍內。
4. Static IR 在規範內。
5. Dynamic IR 在規範內（含各種工作情境、時脈邊沿）。
6. EM（電源網路與訊號）通過。
7. Power switch 開啟時的 IR 與 inrush 分析（若有 power gating）。
8. IR-aware timing 確認。
`);

Q('pr', 3, 2, 'Static / dynamic IR drop 有哪些修法？發現 IR drop 問題時你怎麼 debug？', String.raw`
= **Static IR 修法**：**加寬或加密 power stripe**、**增加 via 數量**、**增加電源 pad / bump**、改善電源從 pad 到 core 的路徑。**Dynamic IR 修法**：**在 hot spot 附近補 decap**、**分散高切換密度的 cell**（降低局部密度、cell padding）、**錯開同時切換**（clock gating 分群、時脈樹分段）、**加強局部電源網格**、改用驅動較小的 cell 降低峰值電流。

Debug 思路：
1. **先看 grid check 與 min resistance**：若是連接問題（缺 via、斷開），先修結構。
2. **看 IR map 的分布**：問題是**全面性**（電源網路整體太弱 → 調整 power plan）還是**局部 hot spot**（某區域切換太密集或網格太弱）。
3. **分析 hot spot 內的 instance**：是哪些 cell 造成大電流（時脈 buffer、大型 datapath、SRAM 周邊）。
4. **看時間點**（dynamic）：壓降發生在哪個時間窗，是否和時脈邊沿或特定運作情境有關。
5. **對症修正**：結構問題補網格與 via；切換密度問題補 decap、分散擺放。
6. **重跑分析並確認時序**（IR-aware STA），避免修正後產生新的時序或 DRC 問題。
`);

Q('pr', 2, 2, 'EM（electromigration）是什麼？signal EM 和 PG EM 有什麼不同？違規怎麼修？', String.raw`
= **EM**：導線中**電流密度過大**時，電子撞擊讓金屬原子逐漸遷移，長時間後導線**變細、形成空洞（open）或凸起（short）**，影響可靠度與壽命。**PG EM（電源 / 地）**：電流主要是**單一方向的直流平均電流**，最容易造成原子遷移，看**平均電流密度**。**Signal EM**：訊號線的電流是**雙向（充電、放電）**，有部分自我修復效果，主要看 **RMS 電流（發熱）與峰值電流**；高頻、大負載的訊號（尤其時脈網路）風險最高。

修正方法：
- **加寬金屬線**（或使用 NDR）、**增加 via 數量**（via 也有 EM 限制）。
- **降低電流**：切分負載（插 buffer）、縮小 driver、降低切換頻率。
- 電源網路：增加 stripe、分散電流路徑。
- 改到較厚的金屬層。
`);

// ---------------- 物理驗證 ----------------
Q('pr', 3, 1, '數位 IC 的實體驗證（physical verification）包含哪些內容？為什麼 APR 檢查過 DRC 還要用 Calibre 再檢查？', String.raw`
= 實體驗證包含：**DRC**（設計規則：寬度、間距、面積、密度、enclosure、antenna 等）、**LVS**（版圖與電路是否一致）、**ERC**（電氣規則：浮接閘極、電源短路、井的連接）、**Antenna check**、**Density / fill**、**ESD / latch-up 規則**，以及 **DFM** 相關檢查。**為什麼還要 Calibre**：APR 工具內建的 DRC **只檢查它看得到的抽象層（LEF 的金屬與 via）與簡化過的規則**；Calibre 用 **foundry 正式的 sign-off rule deck**，對 **merge 了所有標準元件 / IP 的完整 GDS** 做檢查，涵蓋所有製程層與複雜規則，才是 tape-out 的依據。

為什麼 DRC 前要先 merge：
- APR 輸出的 GDS 中標準元件與 IP 只是參考（或抽象），要把它們真正的 GDS **合併進來**，才能檢查元件內部與元件和繞線之間的規則。

Calibre DRC 的步驟：
1. Stream out GDS 並 merge 標準元件、IP、IO 的 GDS。
2. 準備 rule deck 與設定（top cell 名稱、layer map、需要跑的規則選項）。
3. 執行 DRC，產生結果資料庫。
4. 用 **RVE** 檢視錯誤、高亮位置（可以 cross-probe 回 APR 工具）。
5. 修正後重跑直到乾淨，或對 foundry 同意的項目做 waiver。
`);

Q('pr', 2, 2, 'Calibre 跑完 DRC，你在哪裡修？為什麼？', String.raw`
= **大多數在 APR 工具中修**：修改後資料庫、時序、繞線都能同步更新，而且 APR 能自動重新繞線並重新檢查；常用方式是把 Calibre 的錯誤結果**讀回 APR 工具標示位置**（例如匯入 marker），用 ECO route 或手動修正。**少數情況在版圖工具（Virtuoso / Calibre DESIGNrev）修**：例如**頂層整合、IP 邊界、fill 相關或 APR 看不到的層**的問題，但要記得**回寫或同步到 APR 資料庫**，否則下一次 stream out 又會出現。

原則：
- 能在 APR 修就在 APR 修，保持單一資料來源（single source of truth）。
- 手動修改要記錄，並確認不影響時序與 LVS。
`);

Q('pr', 3, 2, 'LVS 要準備哪些資料？V2LVS 做什麼？LVS 和 formal（LEC）有什麼不同？', String.raw`
= **LVS 資料**：**完整 GDS**（merge 後）、**源電路網表**（APR 輸出的 Verilog netlist 轉成 SPICE / CDL）、**標準元件與 IP 的 CDL / SPICE 網表**、**LVS rule deck**、**layer map 與 text（label）設定**、電源 / 地的名稱設定。**V2LVS**：把 **Verilog gate-level netlist 轉成 SPICE 格式**，並引用各標準元件的 SPICE 子電路，讓 LVS 可以拿來和版圖萃取出的電路比較。

LVS vs LEC：
| 項目 | LVS | LEC（formal equivalence） |
| 比較對象 | 版圖（layout）vs 電路網表（schematic / netlist） | RTL vs netlist，或 netlist vs netlist |
| 檢查內容 | 元件與連接是否一致（短路、斷路、元件類型與參數） | 邏輯功能是否等價 |
| 層級 | 電晶體 / 元件 | 邏輯 |
| 在流程中的角色 | 確認做出來的版圖就是 netlist | 確認合成、DFT、ECO 沒改變功能 |

> 兩者都要通過：LEC 保證 netlist 功能正確，LVS 保證版圖等於該 netlist。
`);

Q('pr', 2, 2, 'LVS 常見錯誤有哪些？結果有哪幾種？先看哪個 report？為什麼要打 text？', String.raw`
= **常見錯誤**：**short**（不同 net 接在一起，例如兩條訊號或 VDD/VSS 短路）、**open**（同一條 net 斷開）、**text 標錯或缺少**（pin 名稱不符）、**元件不符**（cell 被替換、參數不同）、**電源 / 地沒接**（井或基底連接錯誤、tie cell 問題）、**port 不符**。**結果分類**：**CORRECT（一致）**、**INCORRECT（不一致，有 net 或 device 錯誤）**、以及 extraction 階段就失敗或有警告（例如 stamping / text 問題）。

先看哪個 report：
- 先看 **extraction（ERC / 萃取）報告**：若萃取階段就有 short、text 衝突、stamping 錯誤，後面的比對結果都不可信。
- 再看 **LVS 比對報告（summary → 不符的 net / device / port）**。

為什麼打 text：
- Text（label）告訴萃取工具「這塊金屬是哪個 port / net」，讓**版圖的 net 名稱能對應到 netlist**，比對才有起點；沒有 text 時工具只能靠拓樸猜，難以定位錯誤，頂層 port 也會不符。
`);

Q('pr', 2, 2, 'LVS 錯誤怎麼 debug？short 和 open 怎麼快速定位？HCell 有什麼好處？', String.raw`
= **Debug 思路**：先修**萃取階段的問題**（text、short）→ 再看**數量最少、最明確的錯誤**（例如某個 port 不符）→ 從**有名字的 net** 開始追（text 處）→ 用 **RVE 高亮**對照版圖與網表 → 一次修一類錯誤後重跑（很多錯誤是同一個根因引起的連鎖反應）。

快速定位：
- **Short**：Calibre 的 **short isolation** 功能會找出把兩個 net 連在一起的**最短路徑 / 關鍵圖形**；也可以在 APR 工具中跑 «verify_connectivity» 類檢查先抓短路。
- **Open**：看同一個 net 被拆成幾個片段，高亮各片段，找出中間缺的 via 或斷掉的線；APR 的 connectivity check 也能找出 open。

HCell（hierarchical cell）：
- 指定**標準元件 / IP 作為階層單位**，版圖與網表中相同的 cell 只比對一次，**大幅加快速度**，而且錯誤可以**定位到 cell 層級**，debug 更清楚。
- HCell 清單通常是「同時出現在版圖與網表中、名稱對應的 cell」，可以由工具自動產生或手動寫成一個 cell 名稱對照檔。

只做 layout 萃取（不比對）：
- Calibre 可以只執行萃取（例如用 «-spice» 輸出版圖萃取出的網表），用來檢查萃取結果或給後續寄生萃取 / 模擬使用。
`);

Q('pr', 2, 2, '一個 block（例如 CPU core）的形狀、大小、IO port 位置和出 pin 層怎麼決定？', String.raw`
= **大小**：由**標準元件面積 ÷ 目標利用率**，加上 **macro（SRAM）面積**、power switch、通道與 halo 空間估算；**形狀**：依頂層 floorplan 給的空間、macro 的擺放需求（長寬比）、以及與相鄰 block 的連線方向決定，常用矩形或 L 形（rectilinear）。**IO port 位置**：依**頂層與哪些 block 相連**決定，讓連線最短；匯流排 pin 依位元順序排在同一邊、時序關鍵的 pin 放在離對方最近的邊。**出 pin 層**：依頂層繞線方向與資源協調（水平邊用垂直層、垂直邊用水平層），避開頂層電源網格使用的層。

延伸：
- 這些都是頂層與 block 團隊共同協商的結果（pin assignment / budgeting），會反覆迭代。
- Block 的時序預算（input / output delay）也一起決定。
`);

Q('pr', 2, 2, '怎麼 trace 設計的時脈結構？為什麼 CTS 後要高亮最長和最短的 clock path？clock tree 太長怎麼辦？', String.raw`
= **Trace 時脈結構**：用工具指令（例如 «report_clock_tree»、«report_clocks»、PT 的 «report_transitive_fanout -clock_tree»）或 GUI 的 clock tree browser，從**時脈源**往下追：經過哪些 **clock mux、ICG、分頻器、generated clock**，最後到哪些 **sink**；確認每個分支都有對應的 SDC 時脈。**高亮最長 / 最短的 clock path**：這是**延遲（latency）上**最長與最短的路徑，決定 skew；它們不一定是**實體距離**最長或最短的，因為延遲還受 buffer 級數、負載、繞線層、ICG 等影響。高亮後可以看出**延遲差異的原因**（繞路、級數過多、某個 ICG 位置不佳）。

Clock tree 太長（latency 太大）時：
1. 檢查**時脈源（PLL / clock root）的位置**是否太偏，必要時移動或增加分配點（例如 H-tree / clock mesh / multi-source CTS）。
2. 檢查**macro、blockage 造成的繞路**，調整 floorplan 開通道。
3. 檢查**不必要的平衡**：不相關的 sink 被放在同一個 skew group，被迫一起延遲 → 拆分 skew group。
4. 檢查 **CTS cell list 與 NDR**：驅動太弱或時脈繞在高電阻層。
5. 減少不必要的時脈元件層級（例如多餘的 clock gating 層級）。
`);

})();
// ================= 數位 IC 面試題庫：各公司考古題整理、面試技巧（行為面補充） =================
(() => {
const A = window.IV_Q = window.IV_Q || [];
const Q = (c, f, l, t, h, k, kt) => A.push({ c, f, l, t, h, k, kt });

// ---------------- 各公司考古題 ----------------
Q('co', 3, 1, '總整理：各家數位 IC 面試「幾乎必考」的題目是哪些？', String.raw`
= 綜合多篇面試心得，**每場幾乎都會出現**的是：**(1) setup / hold 定義、不等式、violation 修法（與 skew 的關係）**、**(2) CDC：亞穩態、2FF / 3FF、多 bit 怎麼傳、快到慢脈衝、AFIFO**、**(3) 同步 / 非同步 reset**、**(4) blocking / non-blocking**、**(5) 除頻電路（除 2、除 3、除 1.5）**、**(6) IC design flow 與用過的工具**、**(7) false path / multicycle path**、**(8) input / output delay**，加上**針對履歷與碩論 / 專案的深入追問**。

準備優先順序：
1. 自我介紹與專案簡報（每間都會考，佔分最多）。
2. Setup / hold + CDC（必考，要能畫圖講解）。
3. 除頻、deglitch、邊沿偵測、FSM 等手寫 Verilog。
4. STA 例外、I/O delay、合成流程。
5. 依職缺補強：DV 補 SV / UVM；後端補 APR / DFT；SoC 補匯流排與低功耗。

> 各分類對應：時序 → STA、SDC；CDC → CDC、AFIFO；電路 → 經典電路題；流程 → 綜合・DFT・後段、後段 APR。
`);

Q('co', 3, 1, '聯發科（MTK）常考什麼？', String.raw`
= 面試形式：**先報告自己的投影片（專案 / 碩論）**，再針對專案追問，最後主管介紹部門；不同部門差異很大，有的只問履歷，有的會考技術題。常見技術題：**setup / hold 計算、CDC（multi-bit）、false path 與 multicycle 的差異和設定值、input / output delay、同步與非同步差異、Gray code、看波形寫 RTL、IC design flow、SystemVerilog、用 MUX 組出加法器與乘法器、async FIFO、用 NAND 拼出 OR、除 3 電路、pre / post sim 差異、合成需要哪些檔案、除 1.5 電路、cache 如何加速 CPU、clock gating、clock skew 對 setup / hold 的影響、FPGA 與 ASIC 差異、post-layout sim 與 gate sim 差異**。

心得重點：
- **對自己的專案要熟到每個細節**：例如電路用了幾顆電晶體、cycle time 跑多少、為什麼選這個架構。主管可能盯著你最簡單的專案問「為什麼這麼簡單」，要準備好說明當時的目標與限制。
- 可能被要求看成績單、問修過的課與學習動機。
- 部分部門會被問領域知識（例如通訊部門問 OFDM），投遞前先了解部門產品。
`);

Q('co', 3, 1, '瑞昱（RTK）常考什麼？', String.raw`
= 部分部門（例如網通 switch）**一上來就是白板題**：給邏輯求最小面積設計、產生特定頻率的時脈、純 RTL 設計，過程中會和主管討論；也有部門要求**分享螢幕直接寫 Verilog**、或**看波形寫出對應的 Verilog**。常見題目：**blocking / non-blocking、除頻電路、critical path 計算、用兩個 latch 組出 DFF、low power design、反向計數器、clock skew 對 setup / hold 的影響、setup / hold violation 解決方法、什麼寫法會產生 latch、用 MUX 設計 NAND、IC design flow、合成時 clock timing 怎麼決定、hold time 可以為 0 嗎、pipeline、multicycle 值怎麼設、PVT violation、CDC（1 bit 與 FIFO）、Verilog code 合成出來的電路型態**。

心得重點：
- 白板題重點是**思路清楚、和主管討論**，卡住時主動說出目前的想法，主管常會給提示。
- 有主管會請你**回家模擬後寄波形**，並和你討論怎麼優化 → 準備好隨時能跑模擬的環境。
`);

Q('co', 2, 1, '聯詠（NTK）常考什麼？', String.raw`
= 常有**線上英文 / 人格測驗**與**現場考卷**（難度偏高、範圍廣），主管會依考卷內容深入追問。常見題目：**除 2 電路（不要用計數器）、給 RTL 畫出合成電路、解釋 metastability、input / output delay 的作用與設值、pipeline、fault coverage、用 set max / min delay 處理 violation、非同步 reset 的問題、blocking / non-blocking、用 NAND / NOR 組出組合電路、setup / hold 為負值的情況、為什麼 hold time 和時脈頻率無關、full adder、進制轉換**。DV 部門的主管經驗豐富，會深入問驗證流程。

心得重點：
- 台南聯詠建議**請認識的人內推到指定部門**，否則履歷可能被分到不相關的部門。
- 如果某部門進入二面，可能就收不到其他部門的一面，盡量一次面多個部門。
`);

Q('co', 2, 1, '群聯（Phison）、慧榮（SMI）常考什麼？', String.raw`
= **群聯**：常見**人資先請你自介，再由多位工程師面試**，問碩論與基本觀念：**FPGA timing constraint、CDC（含 async FIFO）、同步 / 非同步 reset（畫圖）、blocking / non-blocking（畫圖 + 寫 code）、STA、false path / multicycle（畫電路佐證）、依時序圖寫 Verilog、ECC 記憶體、DFT / scan mode、setup / hold 不等式、clock gating、除頻、用 PMOS / NMOS 組 NAND 與 INV、metastability、XOR 真值表、用 MUX 設計 XOR、計數器從輸入到輸出要幾個 cycle、critical path、如何避免 clock skew / latch、cell library 的 hold time 特色、SystemVerilog 的作用**。也有面試者分享被**嚴格檢視成績單**的經驗。**慧榮**：**CDC、FSM、用 AND / OR 畫 MUX、low power design、timing violation 處理、IC design flow、SDF 內容、latch / DFF 差異、glitch 產生原因、用 NOR 拼 AND、input / output delay、說明 timing report、打兩級 DFF 能否解決所有 CDC、畫出 setup / hold 的 clock / data path、MUX 怎麼擺才省面積、用 INV 和 MUX 組 XOR、除 3 電路、edge / level trigger**。

> 儲存控制器公司很重視 **ECC、DFT、基本邏輯閘與時序**，建議把「拼閘題」和「timing report 解讀」練熟。
`);

Q('co', 2, 1, '創意電子（GUC）後段 / DFT 部門常考什麼？', String.raw`
= 後段與 DFT 部門會問實體設計與測試的完整知識：**APR flow、power ring、CTS 的作用、IR drop、scan chain、test coverage 與 fault coverage 的差異、scan reorder、lockup latch、BIST、stuck-at fault、transition delay fault、crosstalk、electromigration、畫出 scan FF（SDFF）、boundary scan、為什麼需要 DFT、DRC / LVS、ATPG、如何確認 APR 後的功能和 RTL 相同（LEC）、APR 指令、先進製程在後段會遇到的問題、LEF 和 DB 檔內容、wire load model**。

準備建議：
- 「後段 APR・Signoff」分類涵蓋 APR、power plan、IR / EM、CTS、物理驗證；「ATPG・MBIST」與「綜合・DFT・後段」涵蓋 DFT。
- 能畫出 **SDFF（D 端前面一個 MUX，scan_en 選 D 或 SI）** 與說明 **lockup latch 的用途**（不同時脈域的 scan chain 交界借半個週期修 hold）。
`);

Q('co', 2, 1, '外商與 DV 職缺（Google、AMD、三星、晶心、Arm、高通）常考什麼？', String.raw`
= **Google**：英文面試，題目可以和面試官討論；過來人建議**與其用 SV 刷 LeetCode，不如把 SystemVerilog 與 UVM 的規格讀熟**。**AMD**：問 SV 觀念、**現場寫程式**，約一半時間問專案經驗。**三星（竹北，OLED DDI）**：面談前有 **30 分鐘 SystemVerilog 筆試**，重點是 **array 操作、fork-join** 等基礎；之後問專案（被評為「偏維護經驗」可能不錄取 → 要強調自己主導設計 / 建環境的部分）。**晶心科技**：SoC 團隊問 **SV 與 UVM（各 component 之間的關係）**，CPU 團隊問 **cache**。**Arm（驗證一面）**：**AHB burst、APB / AHB 握手、同步 FIFO 空滿、MCDF 的仲裁與測試點、暫存器與鎖存器差別、setup / hold、跨時脈處理**。**高通**：畫 **flow chart、寫簡單 FSM、setup / hold 與 violation 修法、不可合成語法、Mealy / Moore 差別**。

> DV 方向的準備重點：SV 資料型別與陣列、class / handle / copy、fork-join、constraint / randomize、covergroup、SVA、UVM phase / factory / config_db / sequence / TLM，以及「如何證明驗證完成」。
`);

Q('co', 2, 1, '工研院、台達電、創未來等公司常考什麼？', String.raw`
= **工研院**：組合與循序電路差異、FF 與 latch 差異、是否設計過 ALU、MCU 中 pipeline 的目的、CDC 處理、cache 的功能、合成要準備哪些檔案、timing violation 時 slack 是正還是負、setup / hold 定義、timing violation 處理、合成時怎麼定義 PVT condition。**台達電**：**二補數 −1 除以 2 等於多少**、**取絕對值的電路**、setup / hold 畫圖解釋、timing violation 會發生什麼事、CDC 處理、**CDC 路徑上有組合電路的影響**、**為什麼 clkB 需要第二級 FF**、多 bit CDC 有哪些方法、design flow、為何想做數位 IC、怎麼評估自己已經準備好、期望待遇。**創未來**：投影片報告 15 分鐘並追問專案、**floating point 與 fixed point 差別、怎麼評估需要多少 bit、如何用硬體實作除以 5**。

其他常見（綜合各篇）：
- GAA 與 FinFET 差異、always 敏感列表有沒有 negedge rst 的差異、case 沒寫滿合成出什麼、判斷組合 / 循序、STA 與 DTA 差異、合成 constraint、input / output delay 怎麼設、**給一頁 paper 閱讀後說明重點**、Linux 指令熟悉度。
- 低頻傳到高頻的重複取樣、DMA 原理、**DFF + XNOR 的頻率比**、deglitch filter、輪胎圈數差、**串列 LSB-first 判斷能否被 7 整除**、8 個數字相加等於 29。

> 以上題目大多已收錄在對應分類，可以用搜尋框直接找關鍵字（例如「除 1.5」「XNOR」「被 7 整除」）。
`);

// ---------------- 行為面補充 ----------------
Q('beh', 3, 1, '面試用的自我介紹 / 專案投影片怎麼做？報告時要注意什麼？', String.raw`
= 投影片的目標是**在很短時間內讓面試官知道：你做了什麼、你的能力邊界在哪裡、你的貢獻是什麼**。結構建議：**自我介紹（1 頁）→ 技能總覽（1 頁）→ 2～3 個代表專案（每個 2～3 頁：背景與目標、架構圖、你的設計決策與取捨、量化結果、遇到的問題與解法）→ 總結與想做的方向（1 頁）**，總長控制在 10～15 分鐘。

講解技巧：
- **突出設計動機、方案取舍與難點**：為什麼這樣做、比較過哪些方案、最後的 PPA 數字。
- **難點要選「你能說清楚怎麼解決」的**，不要丟出自己也講不清楚的問題，否則追問時會被問倒。
- **主動引導**：在投影片放「我熟悉的技術」（例如 CDC、STA、低功耗），面試官常會順著問 → 把問題引導到自己擅長的範圍。
- 沒做過的事情可以**先打預防針**（例如「AFIFO 只在課程中學過，實作是用 2FF」），再說明自己理解的部分。
- 每一頁都可能被追問細節：數字、架構選擇、為什麼不用另一種方法。

專案常見追問（事先準備好答案）：
1. 這個地方為什麼要這樣做？目的是什麼？
2. 事前有沒有做分析，如何保證效能一定提升？
3. 如果重做一次，你會改進哪些地方？
4. 你在這個專案的主要貢獻是什麼？
5. 面積 / 功耗還能怎麼優化？新增功能後 timing 怎麼處理？如何確認模擬結果正確？
`);

Q('beh', 3, 1, '軟實力題怎麼準備？（領導力、學習力、團隊合作、抗壓性、面對挫折）', String.raw`
= 每一種準備**一個具體故事**，用 **STAR（情境、任務、行動、結果）**回答，結果盡量量化，並說出**學到什麼**。同一個故事可以從不同角度回答多題，但至少準備 3～4 個不同的故事。

| 能力 | 故事方向 |
| 領導力 | 帶新人、主導某個子模組或流程改善、協調多人完成時程 |
| 學習力 | 短時間學會新技術並應用（例如新協定、新工具、PQC） |
| 團隊合作 | 和驗證 / 後端 / 軟體一起解決問題，衝突怎麼處理 |
| 抗壓性 | tape-out 前的時程壓力、同時處理多個專案，如何排序 |
| 面對挫折 | 某個設計失敗或 bug 很久找不到，如何調整方法、最後怎麼解決 |

> 「合作經驗幾乎必考」：沒有正式專案合作經驗時，社團、系隊、課程分組也可以，但要講出你的角色與具體貢獻。
`);

Q('beh', 2, 1, '人資面試常問什麼？期望待遇、「你怎麼證明自己準備好了」怎麼回答？', String.raw`
= 人資面試常問：**為什麼離職 / 為什麼想來、職涯規劃、優缺點、能接受的工時與地點、期望待遇、可到職日、是否有其他 offer**。**期望待遇**：先了解市場行情（同年資、同職務、同地區），給一個**有根據的範圍**，並說明「整體考量職務內容與發展」，避免一開始就給死數字或過低。**「怎麼評估你已經準備好了？」**：用**具體證據**回答——做過哪些相關專案與流程（RTL、合成、STA、驗證）、能獨立完成哪些工作、正在補強哪些部分，以及你的學習方式。

其他提醒：
- 回答要和技術面試的內容一致（例如說熟悉 STA，技術面就要能回答 STA 問題）。
- 被問到現職公司細節時，注意**保密**，只談自己的角色與公開資訊。
- 主動表達對部門產品的了解，展現動機。
`);

Q('beh', 2, 2, '面試中遇到不會的題目或被追問到答不出來，要怎麼應對？', String.raw`
= 原則：**誠實、展現思考過程、給出你能推導的部分**。先**確認題目**（重述你的理解、問清楚條件），再**說出你知道的相關觀念**，嘗試**一步一步推導**；真的不知道就說「這部分我沒有實際經驗，我的理解是……，如果要做，我會先去查 / 用模擬驗證……」。**不要硬掰**，面試官通常比你更熟，硬掰比不會更扣分。

實用技巧：
- 白板題卡住時**說出目前的想法**，很多主管會給提示，看你能否接著往下做。
- 題目超出範圍時（例如問到通訊、類比），說明自己的背景，並連結到你熟悉的部分。
- 面試後把不會的題目記下來補強；有些主管會在面試後寄來說明，也可以主動回信討論。

> 很多主管在意的是「解題態度與學習能力」：能清楚講出思路、接受提示並修正答案，比一開始就答對更有參考價值。
`);

})();
// ================= 數位 IC 面試題庫：介面 =================
// 題目資料：window.IV_Q = [{ c: 分類, f: 頻率 1–3, l: 難度 1–3, t: 題目, h: 講解（簡易標記）, k: 程式碼, kt: 'txt' 表示純文字圖 }]
// 講解的簡易標記：
//   = 開頭：一句話答案（面試時先講這句）     - 開頭：項目清單     1. 開頭：編號清單
//   > 開頭：重點提示   ! 開頭：常見錯誤／陷阱   ? 開頭：面試官常見追問
//   | 開頭：表格（第一列是表頭）   **粗體**   «行內程式碼»   空行分段
(() => {
  const root = document.getElementById('ivRoot');
  if (!root || !window.IV_Q) return;
  const CATS = [
    ['名詞速查', [['term', '常見名詞 100']]],
    ['匯流排與介面', [['afifo', 'AFIFO 非同步 FIFO'], ['axi', 'AXI'], ['apb', 'APB'], ['ahb', 'AHB']]],
    ['設計基本功', [['cdc', 'CDC・同步器・Reset'], ['rtl', 'RTL・Verilog・SV'], ['sta', 'STA・時序收斂'], ['sdc', 'SDC 約束教學'], ['pt', 'PrimeTime 語法'], ['lp', '低功耗設計']]],
    ['經典電路題', [['ckt', '經典電路題']]],
    ['安全 IP 專區', [['cry', '密碼演算法硬體'], ['sca', '側通道・故障注入'], ['sec', 'TEE・Secure Boot・金鑰'], ['arm', 'Arm CPU Security']]],
    ['流程與驗證', [['flow', '綜合・DFT・後段'], ['dft', 'ATPG・MBIST'], ['ver', '驗證'], ['mk', 'Makefile 語法'], ['dbg', 'Debug Bus・CPU 監控'], ['vim', 'gvim 進階技巧'], ['rma', 'RMA・失效分析'], ['pr', '後段 APR・Signoff']]],
    ['面試實戰', [['co', '各公司考古題'], ['beh', '行為面・專案題']]]
  ];
  const CNAME = Object.fromEntries(CATS.flatMap(([, cs]) => cs));
  const ORDER = CATS.flatMap(([, cs]) => cs.map(c => c[0]));
  // 每題給固定編號：分類代碼-順序（之後加題目只會往後排，已存的自評不會亂掉）
  const cnt = {};
  const D = window.IV_Q.map(q => ({ ...q, id: q.c + '-' + String(cnt[q.c] = (cnt[q.c] || 0) + 1).padStart(3, '0') }))
    .sort((a, b) => ORDER.indexOf(a.c) - ORDER.indexOf(b.c));
  D.forEach((q, i) => { q.n = i + 1; });
  const BYID = Object.fromEntries(D.map(q => [q.id, q]));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LV = ['', '初階', '中階', '進階'];
  const RATE = ['', '會', '不熟', '不會'];
  const SKEY = 'hexlab-iv-st';
  let ST = {}; try { ST = JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch (e) {}
  const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(ST)); } catch (e) {} };

  // ---------- 簡易標記轉 HTML ----------
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/«(.+?)»/g, '<code>$1</code>');
  function md(src) {
    const L = String(src).replace(/^\n+|\s+$/g, '').split('\n'), out = [];
    let i = 0;
    const take = re => { const a = []; while (i < L.length && re.test(L[i])) a.push(L[i++].replace(re, '')); return a; };
    while (i < L.length) {
      const s = L[i];
      if (!s.trim()) { i++; continue; }
      if (/^= /.test(s)) { out.push('<div class="iv-one">' + take(/^= /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^> /.test(s)) { out.push('<div class="iv-tip">' + take(/^> /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^! /.test(s)) { out.push('<div class="iv-warn"><b>陷阱</b>　' + take(/^! /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^\? /.test(s)) { out.push('<div class="iv-fu"><b>面試官可能追問</b><ul>' + take(/^\? /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ul></div>'); continue; }
      if (/^- /.test(s)) { out.push('<ul>' + take(/^- /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>'); continue; }
      if (/^\d+\. /.test(s)) { out.push('<ol>' + take(/^\d+\. /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ol>'); continue; }
      if (/^\|/.test(s)) {
        const rows = take(/^(?=\|)/).map(r => r.replace(/^\||\|\s*$/g, '').split('|').map(c => c.trim()));
        out.push('<div class="iv-tblw"><table class="iv-t"><tr>' + rows[0].map(c => '<th>' + inline(c) + '</th>').join('') + '</tr>' +
          rows.slice(1).map(r => '<tr>' + r.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</table></div>');
        continue;
      }
      const p = []; while (i < L.length && L[i].trim() && !/^(= |> |! |\? |- |\d+\. |\|)/.test(L[i])) p.push(L[i++]);
      out.push('<p>' + p.map(inline).join('<br>') + '</p>');
    }
    return out.join('');
  }

  // ---------- 語法上色（Verilog / SystemVerilog） ----------
  const KW = new Set(('module endmodule input output inout wire reg logic always always_ff always_comb always_latch assign begin end if else case casez casex endcase default ' +
    'for generate endgenerate genvar parameter localparam function endfunction task endtask posedge negedge or and initial forever repeat while integer ' +
    'interface endinterface modport typedef enum struct packed unique priority property endproperty sequence endsequence assert assume cover disable iff ' +
    'class endclass extends virtual rand constraint new return import package endpackage bit int byte signed unsigned').split(' '));
  function hl(code) {
    const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*")|(`\w+)|(\$\w+)|(\b\d*'[sS]?[bodhBODH][0-9a-fA-F_xXzZ?]+|\b\d+\b)|([A-Za-z_]\w*)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index)); last = re.lastIndex;
      const [tok, cmt, str, mac, sys, num, id] = m;
      if (cmt) out += `<span class="c">${esc(tok)}</span>`;
      else if (str) out += `<span class="s">${esc(tok)}</span>`;
      else if (mac) out += `<span class="m">${esc(tok)}</span>`;
      else if (sys) out += `<span class="f">${esc(tok)}</span>`;
      else if (num) out += `<span class="n">${esc(tok)}</span>`;
      else if (KW.has(id)) out += `<span class="k">${id}</span>`;
      else out += esc(id);
    }
    out += esc(code.slice(last));
    let inC = false;
    return out.split('\n').map(line => {
      const opens = (line.match(/<span class="[a-z]">/g) || []).length, closes = (line.match(/<\/span>/g) || []).length;
      const pre = inC ? '<span class="c">' : ''; inC = opens - closes + (inC ? 1 : 0) > 0;
      return pre + line + (inC ? '</span>' : '');
    }).join('\n');
  }
  const BT = s => String(s).replace(/§/g, '`');
  const codeHtml = q => q.k ? `<pre class="iv-code">${q.kt === 'txt' ? esc(BT(q.k).replace(/^\n+|\s+$/g, '')) : hl(BT(q.k).replace(/^\n+|\s+$/g, ''))}</pre>` : '';

  // ---------- 樣式 ----------
  const css = document.createElement('style');
  css.textContent = `
#ivRoot { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 900px) { #ivRoot { grid-template-columns: minmax(0, 1fr); } .iv-side { display: none !important; } }
.iv-side { position: sticky; top: 12px; max-height: calc(100vh - 24px); overflow-y: auto; padding: 8px !important; gap: 2px !important; scrollbar-width: thin; }
.iv-side h4 { margin: 10px 6px 4px; font: 600 0.72rem var(--sans); color: var(--muted); letter-spacing: .04em; }
.iv-side h4:first-of-type { margin-top: 4px; }
.iv-side button { display: flex; gap: 8px; align-items: center; width: 100%; text-align: left; background: none; border: 0; border-radius: 6px; padding: 6px 8px; font: 0.86rem/1.3 var(--sans); color: var(--fg); cursor: pointer; }
.iv-side button:hover { background: var(--well); }
.iv-side button[aria-current="true"] { background: var(--accent); color: var(--accent-ink); }
.iv-side button span { flex: 1; min-width: 0; }
.iv-side button small { font: 0.7rem var(--mono); opacity: .75; white-space: nowrap; }
.iv-side .iv-bar { display: block; height: 3px; border-radius: 2px; background: var(--well); margin: 0 8px 4px; overflow: hidden; }
.iv-side .iv-bar i { display: block; height: 100%; background: var(--ok); }
.iv-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.iv-tools { gap: 10px !important; }
.iv-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.iv-row input[type=search] { flex: 1 1 220px; min-width: 0; }
.iv-row select { flex: 1 1 130px; width: auto; min-width: 0; }
.iv-pick { display: none; }
.iv-row #ivQ { flex: 1 1 100%; }
@media (max-width: 900px) { .iv-pick { display: block; flex: 1 1 100%; } }
.iv-sum { font: 0.8rem var(--sans); color: var(--muted); display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
.iv-sum b { color: var(--fg); }
.iv-sum .d1 { color: var(--ok); } .iv-sum .d2 { color: var(--c-t, #e07800); } .iv-sum .d3 { color: var(--err); }
.iv-list { display: flex; flex-direction: column; gap: 10px; }
.iv-q { padding: 12px 14px !important; gap: 8px !important; border-left: 4px solid transparent; }
.iv-q[data-r="1"] { border-left-color: var(--ok); } .iv-q[data-r="2"] { border-left-color: var(--c-t, #e07800); } .iv-q[data-r="3"] { border-left-color: var(--err); }
.iv-qh { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font: 0.74rem var(--sans); color: var(--muted); }
.iv-qh .no { font-family: var(--mono); }
.iv-chip { border: 1px solid var(--line); background: var(--well); border-radius: 999px; padding: 0 8px; white-space: nowrap; }
.iv-star { color: #e0a000; letter-spacing: 1px; white-space: nowrap; }
.iv-lv1 { color: var(--ok); } .iv-lv2 { color: var(--c-t, #e07800); } .iv-lv3 { color: var(--err); }
.iv-qt { margin: 0; font: 600 1rem/1.5 var(--sans); color: var(--fg); cursor: pointer; }
.iv-acts { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.iv-acts .sp { flex: 1; }
.iv-rate button { border: 1px solid var(--line); background: var(--bg, transparent); color: var(--fg); border-radius: 999px; padding: 3px 12px; font: 0.8rem var(--sans); cursor: pointer; }
.iv-rate button[data-v="1"][aria-pressed="true"] { background: var(--ok); border-color: var(--ok); color: #fff; }
.iv-rate button[data-v="2"][aria-pressed="true"] { background: var(--c-t, #e07800); border-color: var(--c-t, #e07800); color: #fff; }
.iv-rate button[data-v="3"][aria-pressed="true"] { background: var(--err); border-color: var(--err); color: #fff; }
.iv-ans { border-top: 1px dashed var(--line); padding-top: 10px; font-size: 0.94rem; line-height: 1.75; }
.iv-ans p { margin: 0 0 10px; }
.iv-ans ul, .iv-ans ol { margin: 0 0 10px; padding-left: 1.4em; }
.iv-ans li { margin: 2px 0; }
.iv-ans code { font: 0.86em var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; overflow-wrap: anywhere; }
.iv-one { background: var(--well); border: 1px solid var(--line); border-left: 4px solid var(--accent); border-radius: 6px; padding: 8px 12px; margin: 0 0 10px; font-weight: 600; }
.iv-tip, .iv-warn, .iv-fu { border-radius: 6px; padding: 8px 12px; margin: 8px 0 10px; font-size: 0.9rem; }
.iv-tip { background: var(--ok-bg); border-left: 3px solid var(--ok); }
.iv-warn { background: var(--err-bg); border-left: 3px solid var(--err); }
.iv-fu { background: var(--well); border-left: 3px solid var(--c-d, #8b44d6); }
.iv-fu ul { margin: 4px 0 0 !important; }
.iv-tblw { overflow-x: auto; margin: 6px 0 10px; }
table.iv-t { border-collapse: collapse; font-size: 0.86rem; min-width: 100%; }
table.iv-t th, table.iv-t td { border: 1px solid var(--line); padding: 5px 8px; text-align: left; vertical-align: top; }
table.iv-t th { background: var(--well); font-weight: 600; white-space: nowrap; }
.iv-code { margin: 4px 0 10px; font: 0.8rem/1.55 var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; overflow: auto; max-height: 70vh; tab-size: 2; white-space: pre; }
.iv-code .k { color: var(--accent); font-weight: 600; } .iv-code .c { color: var(--muted); font-style: italic; } .iv-code .s { color: var(--ok); }
.iv-code .m { color: var(--c-t, #e07800); font-weight: 600; } .iv-code .n { color: var(--c-d, #8b44d6); } .iv-code .f { color: var(--ma20, #d6336c); }
.iv-more { align-self: center; }
.iv-empty { color: var(--muted); text-align: center; padding: 24px; }
.iv-mock { gap: 12px !important; }
.iv-mock .iv-mh { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; font: 0.85rem var(--mono); color: var(--muted); }
.iv-mock .iv-mh b { color: var(--fg); font-family: var(--sans); }
.iv-mock .iv-timer { margin-left: auto; font: 600 1.1rem var(--mono); color: var(--fg); }
.iv-mock .iv-timer.over { color: var(--err); }
.iv-mock .iv-qt { font-size: 1.15rem; cursor: default; }
.iv-mres { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
.iv-mres td { border-bottom: 1px solid var(--line); padding: 6px 4px; vertical-align: top; }
.iv-mres td:first-child { white-space: nowrap; font-family: var(--mono); color: var(--muted); }
`;
  document.head.appendChild(css);

  // ---------- 版面 ----------
  const opt = (v, t) => `<option value="${v}">${esc(t)}</option>`;
  root.innerHTML = `<div class="card iv-side" id="ivSide"></div>
<div class="iv-main">
  <div class="card iv-tools">
    <div class="iv-row">
      <select class="iv-pick" id="ivPick" aria-label="分類">${opt('', '全部分類')}${CATS.map(([g, cs]) => `<optgroup label="${esc(g)}">${cs.map(([c, n]) => opt(c, n)).join('')}</optgroup>`).join('')}</select>
      <input type="search" id="ivQ" placeholder="搜尋題目或答案關鍵字，例如 gray code、4KB、DPA" aria-label="搜尋">
    </div>
    <div class="iv-row">
      <select id="ivLv" aria-label="難度">${opt('', '全部難度')}${opt('1', '初階')}${opt('2', '中階')}${opt('3', '進階')}</select>
      <select id="ivFq" aria-label="頻率">${opt('', '全部頻率')}${opt('3', '★★★ 必考')}${opt('2', '★★ 常考')}${opt('1', '★ 偶爾')}</select>
      <select id="ivSt" aria-label="自評">${opt('', '全部狀態')}${opt('0', '還沒自評')}${opt('1', '會')}${opt('2', '不熟')}${opt('3', '不會')}${opt('23', '不熟＋不會')}</select>
      <button type="button" class="b sm" id="ivOpenAll">全部顯示答案</button>
      <button type="button" class="b sm pri" id="ivMockBtn">🎲 模擬面試</button>
    </div>
    <div class="iv-sum" id="ivSum"></div>
  </div>
  <div class="card iv-mock" id="ivMock" hidden></div>
  <div class="iv-list" id="ivList"></div>
</div>`;
  const $q = id => document.getElementById(id);
  let cat = '', shown = 40, openAll = false;
  try { cat = localStorage.getItem('hexlab-iv-cat') || ''; if (cat && !CNAME[cat]) cat = ''; } catch (e) {}

  function side() {
    const all = D.length, ok = D.filter(q => ST[q.id] === 1).length;
    const btn = (c, name, list) => {
      const n = list.length, k = list.filter(q => ST[q.id] === 1).length;
      return `<button type="button" data-c="${c}" aria-current="${cat === c}"><span>${esc(name)}</span><small>${k}/${n}</small></button><span class="iv-bar"><i style="width:${n ? k / n * 100 : 0}%"></i></span>`;
    };
    $q('ivSide').innerHTML = btn('', '全部題目', D) + CATS.map(([g, cs]) => `<h4>${esc(g)}</h4>` + cs.map(([c, n]) => btn(c, n, D.filter(q => q.c === c))).join('')).join('');
    $q('ivPick').value = cat;
    void all; void ok;
  }
  function filtered() {
    const kw = $q('ivQ').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const lv = $q('ivLv').value, fq = $q('ivFq').value, st = $q('ivSt').value;
    return D.filter(q => (!cat || q.c === cat) && (!lv || q.l === +lv) && (!fq || q.f === +fq) &&
      (!st || (st === '0' ? !ST[q.id] : st === '23' ? ST[q.id] >= 2 : ST[q.id] === +st)) &&
      (!kw.length || kw.every(w => (q.t + '\n' + q.h + '\n' + (q.k || '')).toLowerCase().includes(w))));
  }
  const stars = f => '★'.repeat(f) + '<span style="opacity:.25">' + '★'.repeat(3 - f) + '</span>';
  const head = q => `<div class="iv-qh"><span class="no">#${q.n}</span><span class="iv-chip">${esc(CNAME[q.c])}</span><span class="iv-star" title="出現頻率">${stars(q.f)}</span><span class="iv-lv${q.l}">${LV[q.l]}</span></div>`;
  const rateBtns = q => `<span class="iv-rate">${[1, 2, 3].map(v => `<button type="button" data-v="${v}" aria-pressed="${ST[q.id] === v}">${RATE[v]}</button>`).join(' ')}</span>`;
  const answer = q => `<div class="iv-ans">${md(q.h)}${codeHtml(q)}</div>`;
  function card(q) {
    return `<div class="card iv-q" data-id="${q.id}" data-r="${ST[q.id] || 0}">${head(q)}<h3 class="iv-qt">${esc(q.t)}</h3>
<div class="iv-acts"><button type="button" class="b sm" data-a="tog">${openAll ? '收起答案' : '顯示答案'}</button><span class="sp"></span>${rateBtns(q)}</div>${openAll ? answer(q) : ''}</div>`;
  }
  function render() {
    const L = filtered(), r = s => L.filter(q => ST[q.id] === s).length;
    $q('ivSum').innerHTML = `<span>共 <b>${L.length}</b> 題</span><span class="d1">會 ${r(1)}</span><span class="d2">不熟 ${r(2)}</span><span class="d3">不會 ${r(3)}</span><span>還沒自評 ${L.filter(q => !ST[q.id]).length}</span>`;
    $q('ivList').innerHTML = L.length ? L.slice(0, shown).map(card).join('') + (L.length > shown ? `<button type="button" class="b iv-more" id="ivMore">再顯示 ${Math.min(40, L.length - shown)} 題（還有 ${L.length - shown} 題）</button>` : '')
      : '<div class="card iv-empty">沒有符合條件的題目</div>';
    $q('ivOpenAll').textContent = openAll ? '全部收起答案' : '全部顯示答案';
  }
  function rate(id, v, el) {
    ST[id] = ST[id] === v ? 0 : v; if (!ST[id]) delete ST[id]; save();
    el.dataset.r = ST[id] || 0;
    el.querySelectorAll('.iv-rate button').forEach(b => b.setAttribute('aria-pressed', ST[id] === +b.dataset.v));
    side();
  }
  const reset = () => { shown = 40; render(); };
  $q('ivSide').addEventListener('click', e => { const b = e.target.closest('button[data-c]'); if (!b) return; cat = b.dataset.c; try { localStorage.setItem('hexlab-iv-cat', cat); } catch (er) {} side(); reset(); });
  $q('ivPick').addEventListener('change', e => { cat = e.target.value; try { localStorage.setItem('hexlab-iv-cat', cat); } catch (er) {} side(); reset(); });
  let tq = 0; $q('ivQ').addEventListener('input', () => { clearTimeout(tq); tq = setTimeout(reset, 200); });
  for (const id of ['ivLv', 'ivFq', 'ivSt']) $q(id).addEventListener('change', reset);
  $q('ivOpenAll').addEventListener('click', () => { openAll = !openAll; render(); });
  $q('ivList').addEventListener('click', e => {
    if (e.target.id === 'ivMore') { shown += 40; render(); return; }
    const c = e.target.closest('.iv-q'); if (!c) return;
    const q = BYID[c.dataset.id], rb = e.target.closest('.iv-rate button');
    if (rb) return rate(q.id, +rb.dataset.v, c);
    if (e.target.closest('[data-a="tog"]') || e.target.closest('.iv-qt')) {
      const a = c.querySelector('.iv-ans'), tb = c.querySelector('[data-a="tog"]');
      if (a) { a.remove(); tb.textContent = '顯示答案'; } else { c.insertAdjacentHTML('beforeend', answer(q)); tb.textContent = '收起答案'; }
    }
  });

  // ---------- 模擬面試 ----------
  let M = null, timer = 0;
  const mock = $q('ivMock');
  function mockSetup() {
    mock.hidden = false;
    mock.innerHTML = `<h2>🎲 模擬面試</h2>
<p class="st">隨機抽題，一題一題回答。建議先<b>開口講出來</b>（或寫在紙上）再看答案，最後自評。每題計時，目標 2–3 分鐘講完。</p>
<div class="iv-row"><select id="ivMc">${opt('', '全部分類')}${CATS.map(([g, cs]) => `<optgroup label="${esc(g)}">${cs.map(([c, n]) => opt(c, n)).join('')}</optgroup>`).join('')}</select>
<select id="ivMn">${opt('5', '5 題')}${opt('10', '10 題')}${opt('20', '20 題')}</select>
<select id="ivMw">${opt('mix', '高頻題優先')}${opt('weak', '不熟／不會優先')}${opt('rand', '完全隨機')}</select>
<button type="button" class="b pri" id="ivMgo">開始</button><button type="button" class="b ghost" id="ivMx">關閉</button></div>`;
    $q('ivMc').value = cat; $q('ivMn').value = '10';
    mock.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function mockStart() {
    const c = $q('ivMc').value, n = +$q('ivMn').value, w = $q('ivMw').value;
    const pool = D.filter(q => !c || q.c === c);
    const weight = q => w === 'rand' ? 1 : w === 'weak' ? (ST[q.id] === 3 ? 6 : ST[q.id] === 2 ? 4 : !ST[q.id] ? 2 : 0.5) : q.f * q.f;
    const pick = [], P = pool.slice();
    while (pick.length < n && P.length) {
      const tot = P.reduce((s, q) => s + weight(q), 0); let r = Math.random() * tot, k = 0;
      for (; k < P.length - 1; k++) { r -= weight(P[k]); if (r <= 0) break; }
      pick.push(P.splice(k, 1)[0]);
    }
    M = { list: pick, i: 0, res: [], t0: 0 };
    mockShow();
  }
  function mockShow() {
    clearInterval(timer);
    if (M.i >= M.list.length) return mockEnd();
    const q = M.list[M.i]; M.t0 = Date.now(); M.open = false;
    mock.innerHTML = `<div class="iv-mh"><b>模擬面試</b><span>第 ${M.i + 1} / ${M.list.length} 題</span><span class="iv-timer" id="ivTm">0:00</span></div>
${head(q)}<h3 class="iv-qt">${esc(q.t)}</h3>
<div class="iv-acts"><button type="button" class="b pri" id="ivMshow">講完了，看答案</button><span class="sp"></span><button type="button" class="b ghost sm" id="ivMx">結束</button></div><div id="ivMa"></div>`;
    timer = setInterval(() => { const s = Math.floor((Date.now() - M.t0) / 1000), el = $q('ivTm'); if (!el) return clearInterval(timer); el.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); el.classList.toggle('over', s > 180); }, 500);
  }
  function mockReveal() {
    const q = M.list[M.i]; clearInterval(timer); M.sec = Math.floor((Date.now() - M.t0) / 1000);
    $q('ivMshow').remove();
    $q('ivMa').innerHTML = answer(q) + `<div class="iv-acts"><span>自評：</span><span class="iv-rate" id="ivMr">${[1, 2, 3].map(v => `<button type="button" data-v="${v}" aria-pressed="false">${RATE[v]}</button>`).join(' ')}</span></div>`;
  }
  function mockEnd() {
    clearInterval(timer);
    const k = v => M.res.filter(r => r.v === v).length;
    mock.innerHTML = `<h2>模擬面試結果</h2><div class="iv-sum"><span class="d1">會 ${k(1)}</span><span class="d2">不熟 ${k(2)}</span><span class="d3">不會 ${k(3)}</span><span>總時間 ${Math.round(M.res.reduce((s, r) => s + r.sec, 0) / 60)} 分鐘</span></div>
<table class="iv-mres">${M.res.map(r => `<tr><td>#${r.q.n}</td><td>${esc(r.q.t)}</td><td style="white-space:nowrap">${RATE[r.v]}　${Math.floor(r.sec / 60)}:${String(r.sec % 60).padStart(2, '0')}</td></tr>`).join('')}</table>
<div class="iv-acts"><button type="button" class="b pri" id="ivMagain">再來一輪</button><button type="button" class="b ghost" id="ivMx">關閉</button></div>`;
    side(); render();
  }
  $q('ivMockBtn').addEventListener('click', mockSetup);
  mock.addEventListener('click', e => {
    const id = e.target.id;
    if (id === 'ivMx') { clearInterval(timer); mock.hidden = true; mock.innerHTML = ''; M = null; return; }
    if (id === 'ivMgo') return mockStart();
    if (id === 'ivMagain') return mockSetup();
    if (id === 'ivMshow') return mockReveal();
    const rb = e.target.closest('#ivMr button');
    if (rb && M) { const q = M.list[M.i], v = +rb.dataset.v; ST[q.id] = v; save(); M.res.push({ q, v, sec: M.sec }); M.i++; mockShow(); mock.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });

  side(); render();
  window.IV_RENDER = () => { side(); render(); };
})();
