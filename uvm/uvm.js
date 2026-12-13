// ================= 100 天學 UVM：第 1–20 天（SystemVerilog 驗證基礎 → UVM 入門） =================
// 每天 = { t: 中文標題, en: 英文標題, h: 觀念講解（HTML）, c: 範例程式碼 }
// 程式碼裡的「§」在畫面上會換成反引號 `（UVM 巨集用的符號），避免和 JavaScript 字串衝突。
window.UVM_D = window.UVM_D || [];
window.UVM_D.push(
{ t: '驗證是什麼？UVM 在哪裡', en: 'Why Verification & UVM',
h: `<p>晶片設計（RTL）寫完之後，要證明它「照規格動作」，這就是<b>功能驗證（functional verification）</b>。在業界，驗證工程師的人數通常和設計工程師一樣多甚至更多，因為一顆晶片下線（tape-out）後發現 bug，修正成本是數百萬美元起跳。</p>
<p>早期的 testbench 是「直接寫波形」：在 <code>initial</code> 裡一行一行設定訊號、等幾個 clock、再比對輸出。這種 <b>directed test</b> 寫起來直覺，但規格一大就寫不完，也很難重複使用。</p>
<p>現代驗證的三個關鍵想法：</p>
<ul><li><b>受限隨機（constrained random）</b>：讓工具在合法範圍內亂數產生輸入，找到人想不到的角落情況。</li>
<li><b>自我檢查（self-checking）</b>：用參考模型（reference model）自動算出預期結果，由 scoreboard 比對，不用人看波形。</li>
<li><b>覆蓋率導向（coverage-driven）</b>：用 functional coverage 量化「測過了哪些情況」，決定什麼時候可以停。</li></ul>
<p><b>UVM（Universal Verification Methodology）</b>是 Accellera 制定、後來成為 IEEE 1800.2 標準的 SystemVerilog 類別函式庫，把上面這些想法變成一套<b>大家都看得懂的元件架構</b>：driver、monitor、sequencer、agent、scoreboard、env、test……。三大 EDA 廠（Synopsys VCS、Cadence Xcelium、Siemens Questa）都內建支援。</p>
<p>這 100 天的安排：</p>
<ul><li>第 1–15 天：SystemVerilog 的驗證語法（OOP、隨機化、interface、執行緒）。</li>
<li>第 16–35 天：UVM 基礎（factory、phase、config_db、report、object 方法）。</li>
<li>第 36–55 天：產生激勵（sequence、sequencer、driver、monitor、agent）。</li>
<li>第 56–70 天：TLM 與分析（analysis port、scoreboard、coverage、callback）。</li>
<li>第 71–85 天：暫存器模型 RAL。</li>
<li>第 86–100 天：進階技巧、除錯，最後完成一個 APB 驗證平台專案。</li></ul>
<div class="uv-tip">練習環境：沒有商用模擬器的話，可以到 <b>EDA Playground</b>（edaplayground.com）免費註冊，選 Synopsys VCS 或 Aldec Riviera-PRO，勾選 UVM 1.2 就能直接跑本頁的範例。</div>`,
c: String.raw`// 典型 UVM testbench 的分層架構（概念圖，用註解表示）
//
//  tb_top (module)
//   ├─ DUT（待測電路）
//   ├─ interface（接 DUT 的訊號）
//   └─ run_test()  ──►  uvm_test
//                         └─ uvm_env
//                              ├─ agent (active)
//                              │    ├─ sequencer ◄── sequence（產生交易）
//                              │    ├─ driver    ──► interface ──► DUT
//                              │    └─ monitor   ◄── interface ◄── DUT
//                              ├─ scoreboard ◄── monitor.analysis_port
//                              └─ coverage   ◄── monitor.analysis_port
//
// 對照：傳統 directed test 長這樣，每個情況都要手寫
module tb_directed;
  logic clk = 0, rst_n, wr;
  logic [7:0] addr, wdata;
  always #5 clk = ~clk;
  initial begin
    rst_n = 0; wr = 0;
    repeat (2) @(posedge clk);
    rst_n = 1;
    @(posedge clk); wr = 1; addr = 8'h10; wdata = 8'hA5;   // 寫一筆
    @(posedge clk); wr = 0;
    // ……再寫幾百行、還要自己看波形判斷對不對
    $finish;
  end
endmodule`},

{ t: '資料型別：logic、bit、enum、struct', en: 'SV Data Types',
h: `<p>SystemVerilog 的型別分成兩大類：</p>
<ul><li><b>4 態（4-state）</b>：每個位元可以是 0、1、X（未知）、Z（高阻抗）。代表：<code>logic</code>、<code>reg</code>、<code>integer</code>、<code>time</code>。接 DUT 的訊號一定用 4 態，才能看見 X 傳播（例如沒 reset 的暫存器）。</li>
<li><b>2 態（2-state）</b>：只有 0、1，模擬比較快、比較省記憶體。代表：<code>bit</code>、<code>byte</code>（8 位元有號）、<code>shortint</code>（16）、<code>int</code>（32）、<code>longint</code>（64）。testbench 內部的計數器、交易欄位常用。</li></ul>
<p>重要陷阱：把含 X/Z 的 4 態值指定給 2 態變數時，X/Z 會<b>默默變成 0</b>。所以 monitor 從 DUT 取樣時要先用 <code>$isunknown()</code> 檢查。</p>
<p><b>enum</b> 讓狀態有名字，除錯時可以用 <code>.name()</code> 印出字串，也有 <code>.first()</code>、<code>.next()</code>、<code>.num()</code> 等方法。在 UVM 交易裡，指令種類（READ/WRITE）幾乎都用 enum。</p>
<p><b>struct</b> 把多個欄位包在一起；加上 <code>packed</code> 後會變成一個連續的位元向量，可以直接當成匯流排資料切片、整體比較或指定。<b>typedef</b> 則替型別取別名，讓程式更好讀。</p>
<div class="uv-tip">習慣：介面訊號用 <code>logic</code>，交易欄位用 <code>bit</code> 或 <code>logic</code> 都可以（需要表示 X 時用 logic），迴圈索引用 <code>int</code>。</div>`,
c: String.raw`module types_demo;
  // 4 態 vs 2 態
  logic [7:0] a = 8'bxx01_zz10;
  bit   [7:0] b;

  // enum：命名狀態，可以印出名字
  typedef enum bit [1:0] { IDLE, READ, WRITE, ERR } cmd_e;
  cmd_e cmd;

  // packed struct：整個 struct 就是一個 16-bit 向量
  typedef struct packed {
    cmd_e       cmd;     // 2 bits
    bit  [5:0]  addr;    // 6 bits
    bit  [7:0]  data;    // 8 bits
  } pkt_s;
  pkt_s p;

  initial begin
    b = a;                                   // X/Z 被轉成 0！
    $display("a=%b  b=%b  unknown? %0d", a, b, $isunknown(a));

    cmd = cmd.first();
    repeat (cmd.num()) begin
      $display("cmd = %s (%0d)", cmd.name(), cmd);
      cmd = cmd.next();
    end

    p = '{cmd: WRITE, addr: 6'h12, data: 8'hA5};
    $display("pkt bits = %h, size = %0d bits", p, $bits(p));
    p = 16'hFFFF;                            // packed：可以直接指定整個向量
    $display("cmd=%s addr=%h data=%h", p.cmd.name(), p.addr, p.data);
  end
endmodule`},

{ t: '陣列家族：動態陣列、佇列、關聯陣列', en: 'Arrays & Queues',
h: `<p>驗證程式需要大量「裝東西」的容器。SystemVerilog 有四種：</p>
<ul><li><b>固定陣列</b> <code>int a[8];</code>：大小編譯時就決定。</li>
<li><b>動態陣列</b> <code>int d[];</code>：執行時用 <code>new[n]</code> 配置，可用 <code>new[n](d)</code> 保留舊資料重新配置。適合「封包長度隨機」的 payload。</li>
<li><b>佇列</b> <code>int q[$];</code>：兩端都能快速加入、取出（<code>push_back</code>、<code>pop_front</code>…），是 scoreboard 存放「預期結果」的標準容器。</li>
<li><b>關聯陣列</b> <code>int m[bit[31:0]];</code>：用任意型別當索引，只配置用到的元素。適合模擬大記憶體（4 GB 位址空間只存寫過的位址）。</li></ul>
<p>它們都支援內建方法：<code>size()</code>、<code>delete()</code>，以及陣列縮減方法 <code>sum()</code>、<code>min()</code>、<code>max()</code>，和搭配 <code>with</code> 的 <code>find()</code>、<code>find_index()</code>、<code>sort()</code>。關聯陣列用 <code>exists()</code>、<code>first()</code>、<code>next()</code> 走訪。</p>
<div class="uv-warn">讀取不存在的關聯陣列索引會回傳預設值並可能出警告；先用 <code>exists()</code> 檢查。</div>`,
c: String.raw`module array_demo;
  int fixed[4] = '{1, 2, 3, 4};
  byte payload[];                 // 動態陣列
  int  exp_q[$];                  // 佇列
  bit [7:0] mem[bit [31:0]];      // 關聯陣列：稀疏記憶體

  initial begin
    // 動態陣列
    payload = new[3];
    foreach (payload[i]) payload[i] = i * 16;
    payload = new[5](payload);    // 擴大成 5 個，保留前 3 個
    $display("payload size=%0d : %p", payload.size(), payload);

    // 佇列：scoreboard 常用的 FIFO 行為
    exp_q.push_back(10); exp_q.push_back(20); exp_q.push_front(5);
    $display("queue=%p, pop_front=%0d, left=%p", exp_q, exp_q.pop_front(), exp_q);

    // 陣列方法
    $display("sum=%0d max=%p", fixed.sum(), fixed.max());
    $display("偶數的索引 = %p", fixed.find_index(x) with (x % 2 == 0));

    // 關聯陣列：只存寫過的位址
    mem[32'h0000_1000] = 8'hAA;
    mem[32'hFFFF_0000] = 8'h55;
    if (!mem.exists(32'h0)) $display("addr 0 沒寫過");
    foreach (mem[addr]) $display("mem[%h] = %h", addr, mem[addr]);
    $display("實際存了 %0d 筆", mem.num());
  end
endmodule`},

{ t: 'task、function 與參數傳遞', en: 'Tasks, Functions & Arguments',
h: `<p><b>function</b> 不能消耗模擬時間（不能有 <code>#</code>、<code>@</code>、<code>wait</code>），可以回傳值；<code>void function</code> 則不回傳。<b>task</b> 可以消耗時間，例如 driver 的「把一筆交易送上匯流排」一定是 task。</p>
<p>參數方向：<code>input</code>（預設）、<code>output</code>、<code>inout</code>、<code>ref</code>。<b>ref</b> 傳的是參考而不是複本，大型陣列傳 ref 省下複製成本，而且在 task 裡可以「看到」呼叫者那邊的變數即時變化。只讀不改時寫 <code>const ref</code>。</p>
<p>參數可以有<b>預設值</b>，呼叫時也可以用名字指定：<code>send(.addr(8'h10), .data(5))</code>，UVM 很多 API 都這樣設計。</p>
<p><b>automatic vs static</b>：module 裡的 task/function 預設是 static，所有呼叫共用同一份區域變數，遞迴或平行呼叫會互相覆蓋。在 class 裡宣告的方法一律是 automatic，所以 UVM 程式很少踩到這個坑，但在 module/program 裡寫輔助 task 時要記得加 <code>automatic</code>。</p>`,
c: String.raw`module task_func_demo;
  logic clk = 0;
  always #5 clk = ~clk;

  // function：不耗時，回傳值；有預設參數
  function automatic int parity(bit [31:0] v, bit odd = 0);
    return (^v) ^ odd;
  endfunction

  // ref：直接改呼叫者的陣列，const ref：唯讀不複製
  function automatic void fill(ref byte arr[], input byte start);
    foreach (arr[i]) arr[i] = start + i;
  endfunction
  function automatic int total(const ref byte arr[]);
    foreach (arr[i]) total += arr[i];
  endfunction

  // task：可以等 clock
  task automatic wait_cycles(int n);
    repeat (n) @(posedge clk);
  endtask

  byte buf_[];
  initial begin
    $display("parity(7)=%0d  odd parity(7)=%0d", parity(7), parity(.v(7), .odd(1)));
    buf_ = new[4];
    fill(buf_, 8'd10);
    $display("buf=%p total=%0d", buf_, total(buf_));
    wait_cycles(3);
    $display("現在時間 %0t", $time);
    $finish;
  end
endmodule`},

{ t: 'class 與物件：handle 的觀念', en: 'Classes & Objects',
h: `<p>UVM 完全建立在<b>物件導向（OOP）</b>上。class 是藍圖，裡面有<b>屬性（property）</b>和<b>方法（method）</b>；用 <code>new()</code> 建立的實體叫<b>物件（object）</b>。</p>
<p>關鍵觀念：<b>變數裡裝的是 handle（類似指標），不是物件本身</b>。</p>
<ul><li>宣告 <code>packet p;</code> 只得到一個值為 <code>null</code> 的 handle，還沒有物件。呼叫 <code>p.addr</code> 會出現 null pointer 錯誤——這是 UVM 新手最常見的 crash。</li>
<li><code>p2 = p1;</code> 只複製 handle，兩個變數指向<b>同一個</b>物件，改 p2 也會改到 p1。</li>
<li>沒有任何 handle 指向的物件會被自動回收（garbage collection），不需要 delete。</li></ul>
<p><code>new()</code> 是建構子（constructor），可以帶參數設定初始值。<code>this</code> 代表目前物件，用來區分同名的參數和屬性。</p>
<p>存取控制：<code>local</code>（只有本類別可用）、<code>protected</code>（本類別和子類別可用），預設是 public。</p>`,
c: String.raw`class packet;
  bit [7:0]  addr;
  bit [31:0] data;
  static int count = 0;            // 所有物件共用（第 9 天細講）
  local  int id;                   // 外部不能直接存取

  function new(bit [7:0] addr = 0, bit [31:0] data = 0);
    this.addr = addr;              // this 區分屬性和參數
    this.data = data;
    id = count++;
  endfunction

  function void print();
    $display("[pkt #%0d] addr=%h data=%h", id, addr, data);
  endfunction
endclass

module class_demo;
  initial begin
    packet p1, p2, p3;
    if (p1 == null) $display("p1 還只是空的 handle");

    p1 = new(8'h10, 32'hDEAD_BEEF);
    p2 = p1;                       // 只複製 handle！
    p2.data = 32'h1234;
    p1.print();                    // data 也變成 1234

    p3 = new(8'h20);               // 這才是第二個物件
    p3.print();
    $display("總共建立 %0d 個 packet", packet::count);
  end
endmodule`},

{ t: '繼承與 super', en: 'Inheritance',
h: `<p><b>繼承（extends）</b>讓子類別自動擁有父類別的屬性和方法，再加上自己的東西。UVM 的每一個元件都是繼承來的：你的 driver <code>extends uvm_driver</code>，你的交易 <code>extends uvm_sequence_item</code>。</p>
<ul><li>子類別的 <code>new()</code> 第一行通常是 <code>super.new(...)</code>，先讓父類別完成初始化。UVM 元件的 <code>super.new(name, parent)</code> 一定要呼叫，否則元件不會掛到樹上。</li>
<li>子類別可以<b>覆寫（override）</b>同名方法；要在新方法裡沿用父類別的行為，用 <code>super.method()</code>。UVM 的 <code>build_phase</code> 裡常見 <code>super.build_phase(phase)</code> 就是這個用法。</li>
<li>子類別 handle 可以直接指定給父類別 handle（upcast）。反過來（downcast）必須用 <code>$cast()</code>，它會在執行時檢查型別是否相容。</li></ul>
<p>繼承也是「錯誤注入」的基礎：寫一個 <code>bad_packet extends packet</code> 故意產生錯誤 CRC，再用 UVM factory（第 19 天）把它換進去，不必改原本的 testbench。</p>`,
c: String.raw`class packet;
  bit [7:0] addr, data;
  function new(); endfunction
  function bit [7:0] crc(); return addr ^ data; endfunction
  function void print(); $display("addr=%h data=%h crc=%h", addr, data, crc()); endfunction
endclass

// 子類別：多一個欄位、覆寫 crc
class bad_packet extends packet;
  bit inject_err = 1;
  function new();
    super.new();                         // 先初始化父類別
  endfunction
  function bit [7:0] crc();
    crc = super.crc();                   // 沿用父類別算法
    if (inject_err) crc = ~crc;          // 再故意弄壞
  endfunction
endclass

module inherit_demo;
  initial begin
    packet p; bad_packet bp, bp2;
    bp = new(); bp.addr = 8'h0F; bp.data = 8'hF0;
    p = bp;                              // upcast：一定可以
    p.print();                           // 注意：crc() 不是 virtual → 呼叫的是 packet::crc（第 7 天解釋）
    if ($cast(bp2, p))                   // downcast：用 $cast 檢查
      $display("p 其實是 bad_packet，inject_err=%0d", bp2.inject_err);
  end
endmodule`},

{ t: '多型與 virtual 方法', en: 'Polymorphism & Virtual Methods',
h: `<p>昨天的範例有個怪現象：<code>p</code> 實際指向 <code>bad_packet</code>，但 <code>p.print()</code> 呼叫的卻是父類別的 <code>crc()</code>。原因是 <code>crc()</code> 沒有宣告成 <b>virtual</b>。</p>
<ul><li><b>非 virtual 方法</b>：依照「handle 的型別」決定呼叫誰（編譯時決定）。</li>
<li><b>virtual 方法</b>：依照「物件實際的型別」決定呼叫誰（執行時決定）。這就是<b>多型（polymorphism）</b>。</li></ul>
<p>多型是 UVM 能運作的核心：UVM 函式庫用 <code>uvm_component</code> 型別的 handle 去呼叫每個元件的 <code>build_phase()</code>、<code>run_phase()</code>，因為這些方法在父類別裡都是 virtual，實際執行的是<b>你寫的版本</b>。同樣地，factory 把 <code>packet</code> 換成 <code>bad_packet</code> 後，sequence 裡的程式完全不用改，就會使用新的行為。</p>
<p>規則：一旦父類別把方法宣告成 virtual，子類別的同名方法自動也是 virtual（寫不寫 virtual 都可以，但建議寫上增加可讀性）。覆寫時參數列表和回傳型別必須一致。</p>`,
c: String.raw`class shape;
  virtual function real area(); return 0; endfunction
  virtual function string name(); return "shape"; endfunction
endclass

class rect extends shape;
  real w, h;
  function new(real w, real h); this.w = w; this.h = h; endfunction
  virtual function real area(); return w * h; endfunction
  virtual function string name(); return "rect"; endfunction
endclass

class circle extends shape;
  real r;
  function new(real r); this.r = r; endfunction
  virtual function real area(); return 3.14159 * r * r; endfunction
  virtual function string name(); return "circle"; endfunction
endclass

module poly_demo;
  initial begin
    shape list[$];                       // 只用父類別 handle 存放
    rect   r = new(2, 3);
    circle c = new(1);
    list.push_back(r);
    list.push_back(c);
    // 同一行程式碼，依物件實際型別呼叫不同實作
    foreach (list[i])
      $display("%-6s area = %0.2f", list[i].name(), list[i].area());
  end
endmodule
// UVM 內部就是這樣做的：
//   foreach (all_components[i]) all_components[i].build_phase(phase);`},

{ t: '抽象類別與 pure virtual', en: 'Abstract Classes',
h: `<p>有些類別只是「規範」，本身不應該被建立。例如「匯流排 driver」這個概念：每個協定都要有 <code>drive()</code>，但父類別根本不知道怎麼 drive。這時用：</p>
<ul><li><b>virtual class</b>（抽象類別）：不能直接 <code>new()</code>，只能被繼承。</li>
<li><b>pure virtual</b> 方法：只有宣告沒有內容，子類別<b>必須</b>實作，否則子類別也還是抽象的，編譯會報錯。</li></ul>
<p>UVM 本身大量使用這個模式。例如 <code>uvm_object</code> 是 virtual class；暫存器 adapter 的 <code>uvm_reg_adapter</code> 規定你要實作 <code>reg2bus()</code> 和 <code>bus2reg()</code>（第 75 天）。</p>
<p>它的好處是：上層程式只依賴抽象介面（例如只呼叫 <code>drive()</code>），換協定時只要換掉子類別，上層不必修改，這就是驗證元件可重用的關鍵。</p>`,
c: String.raw`// 抽象類別：定義「所有 bus driver 都要有 drive()」
virtual class bus_driver_base;
  string name;
  function new(string name); this.name = name; endfunction
  pure virtual task drive(bit [31:0] addr, bit [31:0] data);
  // 一般方法可以呼叫尚未實作的 pure virtual 方法
  task write_burst(bit [31:0] addr, bit [31:0] d[$]);
    foreach (d[i]) drive(addr + 4 * i, d[i]);
  endtask
endclass

class apb_driver extends bus_driver_base;
  function new(string name); super.new(name); endfunction
  virtual task drive(bit [31:0] addr, bit [31:0] data);
    #10 $display("[%s] APB  write %h <= %h @%0t", name, addr, data, $time);
  endtask
endclass

class axi_driver extends bus_driver_base;
  function new(string name); super.new(name); endfunction
  virtual task drive(bit [31:0] addr, bit [31:0] data);
    #2 $display("[%s] AXI  write %h <= %h @%0t", name, addr, data, $time);
  endtask
endclass

module abstract_demo;
  initial begin
    bus_driver_base drv;
    // drv = new("x");          // 編譯錯誤：抽象類別不能 new
    drv = apb_driver::new("apb0");   // 也可以寫成先宣告子類別 handle 再 new
    drv.write_burst(32'h100, '{1, 2, 3});
    begin axi_driver a = new("axi0"); drv = a; end
    drv.write_burst(32'h200, '{4, 5});
  end
endmodule`},

{ t: 'static 成員與參數化類別', en: 'Static Members & Parameterized Classes',
h: `<p><b>static 屬性</b>屬於類別本身而不是某個物件，所有物件共用一份，常用來做「已建立幾個物件」的計數或全域設定。<b>static 方法</b>不需要物件就能呼叫，寫法是 <code>類別名::方法()</code>，而且只能存取 static 成員。</p>
<p>你在 UVM 裡天天會看到 static：</p>
<ul><li><code>my_driver::type_id::create(...)</code>：<code>type_id</code> 是類別內的 typedef，<code>create</code> 是 static 方法。</li>
<li><code>uvm_config_db#(int)::set(...)</code>：完全由 static 方法組成的工具類別。</li>
<li><code>uvm_factory::get()</code>、<code>uvm_root::get()</code>：單例（singleton）模式，用 static 方法取得唯一實體。</li></ul>
<p><b>參數化類別</b> <code>class fifo #(type T = int, int DEPTH = 8);</code> 讓同一份程式碼適用不同型別或大小。<code>uvm_config_db#(T)</code>、<code>uvm_sequencer#(REQ, RSP)</code>、<code>uvm_analysis_port#(T)</code> 全都是參數化類別。注意：不同參數產生的是<b>不同的型別</b>，彼此的 static 成員也各自獨立。</p>`,
c: String.raw`// 參數化 + static 的綜合範例：一個極簡的「型別專屬」設定資料庫
class my_db #(type T = int);
  static T store[string];                       // 每種 T 各有一份
  static function void set(string key, T val);
    store[key] = val;
  endfunction
  static function bit get(string key, output T val);
    if (!store.exists(key)) return 0;
    val = store[key];
    return 1;
  endfunction
endclass

// 單例（singleton）模式：全系統只有一個實體
class logger;
  local static logger inst;
  int lines;
  local function new(); endfunction            // 外部不能 new
  static function logger get();
    if (inst == null) inst = new();
    return inst;
  endfunction
  function void log(string s); lines++; $display("[LOG %0d] %s", lines, s); endfunction
endclass

module static_param_demo;
  initial begin
    int n; string s;
    my_db#(int)::set("num_pkts", 100);          // 和 uvm_config_db#(int)::set 同一個概念
    my_db#(string)::set("mode", "fast");
    if (my_db#(int)::get("num_pkts", n))   $display("num_pkts = %0d", n);
    if (my_db#(string)::get("mode", s))    $display("mode = %s", s);
    if (!my_db#(int)::get("mode", n))      $display("int 資料庫裡沒有 mode（型別不同就是不同的庫）");

    logger::get().log("hello");
    logger::get().log("同一個 logger 實體");
  end
endmodule`},

{ t: '物件複製：淺拷貝與深拷貝', en: 'Shallow vs Deep Copy',
h: `<p>第 5 天說過 <code>p2 = p1</code> 只複製 handle。真正要複製物件有兩種：</p>
<ul><li><b>淺拷貝（shallow copy）</b>：<code>p2 = new p1;</code> 建立新物件並逐一複製屬性。但如果屬性本身是另一個物件的 handle，複製到的只是 handle，兩個物件會<b>共用</b>內部的子物件。</li>
<li><b>深拷貝（deep copy）</b>：連內部的子物件也一起複製。SystemVerilog 沒有內建，要自己寫 <code>copy()</code> 方法。</li></ul>
<p>為什麼驗證特別在乎？monitor 把收到的交易透過 analysis port 送給 scoreboard 和 coverage。如果 monitor 一直重複使用同一個物件並修改它，scoreboard 佇列裡存的全部都會變成「最後一筆」。正確做法是每筆交易 <code>new</code> 一個新物件，或送出前先 <code>clone()</code>。</p>
<p>UVM 的 <code>uvm_object</code> 已經幫你定義好 <code>copy()</code>（複製到既有物件）和 <code>clone()</code>（建立新物件並複製，回傳 <code>uvm_object</code>，需要 <code>$cast</code>）。你只要實作 <code>do_copy()</code>（第 30 天）。</p>`,
c: String.raw`class header;
  bit [7:0] src, dst;
endclass

class frame;
  header     hdr;
  bit [7:0]  payload[];
  function new(); hdr = new(); endfunction

  // 深拷貝：子物件和動態陣列都重新建立
  function frame deep_copy();
    deep_copy = new();
    deep_copy.hdr.src = hdr.src;
    deep_copy.hdr.dst = hdr.dst;
    deep_copy.payload = payload;      // 陣列指定本來就是複製內容
  endfunction
endclass

module copy_demo;
  initial begin
    frame f1, f2, f3;
    f1 = new(); f1.hdr.src = 1; f1.payload = '{8'hAA};

    f2 = new f1;                      // 淺拷貝
    f2.hdr.src = 99;                  // 改的是共用的 hdr！
    $display("淺拷貝後 f1.hdr.src = %0d（被改到了）", f1.hdr.src);

    f1.hdr.src = 1;
    f3 = f1.deep_copy();
    f3.hdr.src = 77;
    f3.payload[0] = 8'h00;
    $display("深拷貝後 f1.hdr.src = %0d, f1.payload[0] = %h（不受影響）", f1.hdr.src, f1.payload[0]);
  end
endmodule`},

{ t: '隨機化：rand、randc、randomize()', en: 'Randomization',
h: `<p>受限隨機驗證的第一步：把交易的欄位宣告成隨機變數。</p>
<ul><li><code>rand</code>：每次 <code>randomize()</code> 都從合法範圍內獨立挑一個值，可能重複。</li>
<li><code>randc</code>（random-cyclic）：在所有可能值都出現過一輪之前不會重複，適合「每個位址都要打到」的小範圍欄位。</li></ul>
<p>呼叫 <code>obj.randomize()</code> 會回傳 1（成功）或 0（約束互相矛盾，解不出來）。<b>一定要檢查回傳值</b>，UVM 裡慣用寫法是：</p>
<p><code>if (!req.randomize()) §uvm_error("RAND", "randomize failed")</code>，或用巨集 <code>§uvm_rand_send</code>。</p>
<p>其他重要功能：</p>
<ul><li><code>randomize() with { ... }</code>：呼叫時臨時加上約束（inline constraint），test 用來產生特定情境。</li>
<li><code>pre_randomize()</code> / <code>post_randomize()</code>：自動被呼叫的掛勾，例如在 post_randomize 裡計算 CRC。</li>
<li><code>rand_mode(0)</code> 關閉某個欄位的隨機；<code>constraint_mode(0)</code> 關閉某條約束。</li>
<li><code>std::randomize(x) with {...}</code>：隨機化一般變數（不在 class 裡）。</li>
<li>亂數種子由模擬器指令設定（例如 VCS 的 <code>+ntb_random_seed</code>、Xcelium 的 <code>-svseed</code>），同樣的種子會得到同樣的結果，方便重現 bug。</li></ul>`,
c: String.raw`class bus_txn;
  rand  bit [7:0]  addr;
  rand  bit [31:0] data;
  randc bit [1:0]  id;           // 4 個值輪完才重複
  rand  bit        wr;
  bit   [7:0]      chk;          // 非隨機，由 post_randomize 計算

  constraint c_addr { addr < 8'h40; }

  function void post_randomize();
    chk = addr ^ data[7:0] ^ data[15:8] ^ data[23:16] ^ data[31:24];
  endfunction
  function string sprint();
    return $sformatf("%s addr=%h data=%h id=%0d chk=%h", wr ? "WR" : "RD", addr, data, id, chk);
  endfunction
endclass

module rand_demo;
  initial begin
    bus_txn t = new();
    int unsigned n;
    repeat (4) begin
      if (!t.randomize()) $fatal(1, "randomize failed");
      $display("%s", t.sprint());
    end
    // inline constraint：這次只要寫入、位址固定
    if (!t.randomize() with { wr == 1; addr == 8'h3C; }) $fatal(1, "fail");
    $display("inline: %s", t.sprint());

    // 關掉 addr 的隨機，手動指定
    t.addr.rand_mode(0); t.addr = 8'hFF;   // 注意：c_addr 會和 0xFF 矛盾
    if (!t.randomize()) $display("約束矛盾 → randomize() 回傳 0，一定要檢查！");

    if (std::randomize(n) with { n inside {[10:20]}; }) $display("std::randomize n=%0d", n);
  end
endmodule`},

{ t: 'constraint 進階：dist、inside、蘊含、soft', en: 'Advanced Constraints',
h: `<p>約束（constraint）是宣告式的：你描述「合法的值長什麼樣子」，由求解器（solver）找出滿足所有條件的解。常用語法：</p>
<ul><li><b>inside</b>：<code>addr inside {[0:15], 32, 64}</code>，可搭配 <code>!</code> 排除。</li>
<li><b>dist</b>：控制機率分布。<code>:=</code> 給範圍內每個值相同權重；<code>:/</code> 把權重平均分給整個範圍。例：<code>len dist {0 := 1, [1:10] :/ 8, 255 := 1}</code>。</li>
<li><b>蘊含（implication）</b>：<code>(wr == 0) -&gt; (data == 0);</code>，或用 <code>if/else</code> 寫在約束裡。</li>
<li><b>foreach</b>：對陣列每個元素加約束；也可以約束 <code>size()</code>。</li>
<li><b>solve ... before ...</b>：只影響機率分布不影響合法性。例如 <code>solve mode before len;</code> 讓 mode 先決定，避免少數 mode 幾乎抽不到。</li>
<li><b>soft</b>：預設值性質的約束，遇到衝突時會被讓步。在交易類別裡寫 soft 預設，test 用 inline constraint 覆蓋，非常常見。</li></ul>
<div class="uv-warn">避免在約束裡用 <code>$urandom</code> 或呼叫有副作用的函式；約束太複雜也會讓求解變慢。不同模擬器對 <code>solve before</code> 的分布可能略有差異。</div>`,
c: String.raw`class pkt;
  typedef enum {SHORT, LONG, JUMBO} kind_e;
  rand kind_e     kind;
  rand bit [15:0] len;
  rand bit [7:0]  payload[];
  rand bit [7:0]  dst;

  constraint c_kind  { kind dist { SHORT := 6, LONG := 3, JUMBO := 1 }; }
  constraint c_len   {
    if (kind == SHORT)      len inside {[1:64]};
    else if (kind == LONG)  len inside {[65:1500]};
    else                    len inside {[1501:9000]};
  }
  constraint c_size  { payload.size() == len; }
  constraint c_body  { foreach (payload[i]) (i == 0) -> payload[i] == 8'h7E; }  // 第一個 byte 是起始符號
  constraint c_dst   { soft dst == 8'hFF; }   // 預設廣播，可被覆蓋
  constraint c_order { solve kind before len; }
endclass

module constraint_demo;
  initial begin
    pkt p = new();
    int hist[pkt::kind_e];
    repeat (1000) begin
      void'(p.randomize());
      hist[p.kind]++;
    end
    foreach (hist[k]) $display("%-6s : %0d 次", k.name(), hist[k]);   // 約 600 / 300 / 100

    void'(p.randomize() with { kind == SHORT; dst == 8'h01; });          // soft 被覆蓋，不會失敗
    $display("kind=%s len=%0d size=%0d first=%h dst=%h",
             p.kind.name(), p.len, p.payload.size(), p.payload[0], p.dst);
  end
endmodule`},

{ t: 'interface、modport 與 clocking block', en: 'Interfaces & Clocking Blocks',
h: `<p><b>interface</b> 把一組訊號（例如整條 APB 匯流排）包成一個東西，接 DUT 時一個 port 就搞定，不必一條一條連線。它還可以包含 task、function、assertion。</p>
<p><b>modport</b> 定義不同使用者看到的方向：對 master 而言 <code>paddr</code> 是 output，對 slave 是 input。</p>
<p><b>clocking block</b> 是 testbench 正確取樣、驅動訊號的關鍵：</p>
<ul><li>它定義同步於哪個時脈邊緣，以及 <code>input</code> 的取樣偏移（skew）和 <code>output</code> 的驅動偏移。</li>
<li><code>input #1step</code>（預設）表示在時脈邊緣「之前」取樣，拿到的是穩定值，避免和 DUT 在同一個時間點產生<b>競爭（race condition）</b>。</li>
<li>透過 clocking block 驅動要用非阻塞的 <code>vif.cb.sig &lt;= val;</code>，等待時脈用 <code>@(vif.cb);</code>。</li></ul>
<p>建議做法：driver 用 driver 專用的 clocking block，monitor 用 monitor 專用的（只有 input），職責清楚，也不會不小心從 monitor 驅動訊號。</p>`,
c: String.raw`interface apb_if (input logic pclk, input logic presetn);
  logic        psel, penable, pwrite, pready, pslverr;
  logic [31:0] paddr, pwdata, prdata;

  // driver 用：output 在邊緣後 1ns 驅動、input 在邊緣前取樣
  clocking drv_cb @(posedge pclk);
    default input #1step output #1ns;
    output psel, penable, pwrite, paddr, pwdata;
    input  pready, prdata, pslverr;
  endclocking

  // monitor 用：全部都是 input
  clocking mon_cb @(posedge pclk);
    default input #1step;
    input psel, penable, pwrite, paddr, pwdata, pready, prdata, pslverr;
  endclocking

  modport DRV (clocking drv_cb, input presetn);
  modport MON (clocking mon_cb, input presetn);
  modport DUT (input psel, penable, pwrite, paddr, pwdata,
               output pready, prdata, pslverr, input pclk, presetn);

  // interface 裡也可以放 assertion（第 13 天的延伸）
  property p_penable_after_psel;
    @(posedge pclk) disable iff (!presetn) (psel && !penable) |=> (psel && penable);
  endproperty
  assert property (p_penable_after_psel) else $error("APB: PENABLE 沒有在 SETUP 之後拉起");
endinterface

// 使用方式（在 testbench 的 task 裡）：
//   @(vif.drv_cb);
//   vif.drv_cb.psel   <= 1;
//   vif.drv_cb.paddr  <= 32'h10;
//   @(vif.drv_cb);
//   vif.drv_cb.penable <= 1;
//   wait (vif.drv_cb.pready === 1);`},

{ t: 'virtual interface：class 怎麼摸到訊號', en: 'Virtual Interfaces',
h: `<p>interface 是靜態的（存在於 module 階層），class 是動態的（執行時才建立）。class 裡不能直接宣告 interface，必須用 <b>virtual interface</b>——它本質上是一個指向 interface 實體的 handle。</p>
<p>典型流程：</p>
<ol><li>在 top module 實體化 interface 並接上 DUT。</li>
<li>把 interface 的 handle 傳給 class。在 UVM 裡用 <code>uvm_config_db#(virtual apb_if)::set(null, "uvm_test_top.*", "vif", apb_if_inst);</code>（第 26 天）。</li>
<li>driver/monitor 在 <code>build_phase</code> 或 <code>connect_phase</code> 用 <code>get</code> 取回，存到 <code>virtual apb_if vif;</code> 成員，之後就能 <code>vif.drv_cb.psel &lt;= 1</code>。</li></ol>
<p>常見錯誤：</p>
<ul><li>忘了 set 或路徑寫錯 → vif 是 null，在 run_phase 第一次存取時 crash。好習慣是在 get 失敗時立刻 <code>§uvm_fatal</code>。</li>
<li>virtual interface 的型別要和實際 interface（含參數）完全一致，例如 <code>virtual apb_if#(32)</code>。</li></ul>`,
c: String.raw`// 不用 UVM 時的最小示範：把 virtual interface 交給 class
interface simple_if (input logic clk);
  logic       valid;
  logic [7:0] data;
  clocking cb @(posedge clk); output valid, data; endclocking
endinterface

class simple_driver;
  virtual simple_if vif;                      // 指向 interface 的 handle
  function new(virtual simple_if vif); this.vif = vif; endfunction
  task send(bit [7:0] d);
    @(vif.cb);
    vif.cb.valid <= 1;
    vif.cb.data  <= d;
    @(vif.cb);
    vif.cb.valid <= 0;
  endtask
endclass

module tb_top;
  logic clk = 0;
  always #5 clk = ~clk;
  simple_if sif (clk);                        // 實體 interface

  initial begin
    simple_driver drv = new(sif);             // 傳入實體 → 自動成為 virtual handle
    drv.send(8'h11);
    drv.send(8'h22);
    #20 $finish;
  end
  initial $monitor("%0t valid=%b data=%h", $time, sif.valid, sif.data);
endmodule

// UVM 的寫法（預告）：
//   tb_top:  uvm_config_db#(virtual simple_if)::set(null, "*", "vif", sif);
//   driver:  if (!uvm_config_db#(virtual simple_if)::get(this, "", "vif", vif))
//              §uvm_fatal("NOVIF", "virtual interface 沒有設定")`},

{ t: '執行緒與同步：fork/join、mailbox、semaphore、event', en: 'Threads & IPC',
h: `<p>testbench 裡同時有很多事情在跑：driver 送資料、monitor 收資料、scoreboard 比對、timeout 計時器……SystemVerilog 用 <b>fork</b> 產生平行執行緒：</p>
<ul><li><code>fork ... join</code>：等全部執行緒結束。</li>
<li><code>fork ... join_any</code>：任何一個結束就繼續（其他的仍在跑）。常用於「等結果或逾時」。</li>
<li><code>fork ... join_none</code>：不等，立刻繼續。在迴圈裡用時要注意迴圈變數，要用 <code>automatic</code> 變數複製一份。</li>
<li><code>disable fork</code>：結束目前執行緒產生的所有子執行緒；<code>wait fork</code>：等它們全部結束。</li></ul>
<p>執行緒之間的通訊（IPC）：</p>
<ul><li><b>mailbox</b>：執行緒安全的 FIFO，<code>put()</code> / <code>get()</code> 會在滿或空時阻塞。UVM 的 TLM FIFO 概念上就是它。</li>
<li><b>semaphore</b>：鑰匙計數器，用來保護共用資源（例如兩個 sequence 搶同一條匯流排）。</li>
<li><b>event</b>：一次性的通知，<code>-&gt;ev</code> 觸發、<code>@ev</code> 或 <code>wait(ev.triggered)</code> 等待。UVM 有更完整的 <code>uvm_event</code>（第 69 天）。</li></ul>`,
c: String.raw`module thread_demo;
  mailbox #(int) mbx = new(2);        // 容量 2
  semaphore      bus_key = new(1);
  event          done;

  task automatic producer();
    for (int i = 1; i <= 5; i++) begin
      mbx.put(i);                     // 滿了會等
      $display("%0t  put %0d", $time, i);
    end
    -> done;
  endtask

  task automatic consumer();
    int v;
    forever begin
      #10 mbx.get(v);
      $display("%0t        get %0d", $time, v);
    end
  endtask

  task automatic use_bus(string who);
    bus_key.get(1);                   // 拿鑰匙
    $display("%0t  %s 使用匯流排", $time, who);
    #7;
    bus_key.put(1);                   // 還鑰匙
  endtask

  initial begin
    fork
      producer();
      consumer();
    join_none

    // 等 producer 完成，或 200ns 逾時
    fork
      @done;
      #200 $display("TIMEOUT!");
    join_any
    disable fork;                     // 收掉 consumer 和逾時計時器
    $display("%0t  producer 完成", $time);

    // join_none 在迴圈裡：用 automatic 變數保存每圈的值
    for (int i = 0; i < 3; i++) begin
      automatic int k = i;
      fork use_bus($sformatf("master%0d", k)); join_none
    end
    wait fork;
    $finish;
  end
endmodule`},

{ t: 'Hello UVM：第一個 UVM 程式', en: 'Hello UVM',
h: `<p>從今天開始進入 UVM。使用 UVM 只需要兩行：</p>
<ul><li><code>§include "uvm_macros.svh"</code>：載入所有 <code>§uvm_*</code> 巨集。</li>
<li><code>import uvm_pkg::*;</code>：匯入所有 UVM 類別。</li></ul>
<p>最小的 UVM 程式由三部分組成：</p>
<ol><li>一個 <b>test 類別</b> <code>extends uvm_test</code>，用 <code>§uvm_component_utils</code> 註冊到 factory。</li>
<li>在 test 的 <code>run_phase</code> 裡做事，並用 <b>objection</b> 告訴 UVM「我還在忙，先別結束」。</li>
<li>top module 呼叫 <code>run_test()</code>。UVM 會依 <code>+UVM_TESTNAME=hello_test</code> 命令列參數，用 factory 建立對應的 test，然後執行所有 phase。</li></ol>
<p>執行後你會看到 UVM 的標準報表：<code>UVM_INFO</code> 訊息帶有檔名、行號、時間、元件路徑（<code>uvm_test_top</code> 是 test 的固定名稱）與 ID；結束時會印出 <b>Report Summary</b>，統計各等級訊息的數量。</p>
<div class="uv-tip">如果什麼都沒發生就結束，99% 是忘了 <code>raise_objection</code>：run_phase 一開始沒有任何 objection，UVM 會判定測試已經完成。</div>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class hello_test extends uvm_test;
  §uvm_component_utils(hello_test)            // 註冊到 factory

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual task run_phase(uvm_phase phase);
    phase.raise_objection(this);              // 「我還在忙」
    §uvm_info("HELLO", "Hello UVM!", UVM_LOW)
    #100;
    §uvm_info("HELLO", $sformatf("100ns 過去了，現在 %0t", $time), UVM_MEDIUM)
    phase.drop_objection(this);               // 「我做完了」
  endtask
endclass

module tb_top;
  initial run_test();                         // 由 +UVM_TESTNAME 決定跑哪個 test
endmodule

// 執行（VCS 範例）：
//   vcs -sverilog -ntb_opts uvm-1.2 hello.sv && ./simv +UVM_TESTNAME=hello_test
// 輸出節錄：
//   UVM_INFO @ 0: reporter [RNTST] Running test hello_test...
//   UVM_INFO hello.sv(13) @ 0: uvm_test_top [HELLO] Hello UVM!
//   UVM_INFO hello.sv(15) @ 100: uvm_test_top [HELLO] 100ns 過去了，現在 100
//   --- UVM Report Summary ---
//   UVM_INFO :    4   UVM_WARNING :    0   UVM_ERROR :    0   UVM_FATAL :    0`},

{ t: 'uvm_object 與 uvm_component', en: 'uvm_object vs uvm_component',
h: `<p>UVM 的類別分成兩大家族，這是整套方法學最基本的分類：</p>
<table class="uv-t"><tr><th></th><th>uvm_object</th><th>uvm_component</th></tr>
<tr><td>代表</td><td>資料：交易、sequence、設定物件</td><td>testbench 的結構：driver、monitor、env、test</td></tr>
<tr><td>生命週期</td><td>隨時建立、用完就丟</td><td>模擬開始時在 build_phase 建立，一直存在到結束</td></tr>
<tr><td>建構子</td><td><code>new(string name = "")</code></td><td><code>new(string name, uvm_component parent)</code></td></tr>
<tr><td>階層</td><td>沒有父子關係</td><td>形成一棵元件樹，有完整路徑名稱，例如 <code>uvm_test_top.env.agt.drv</code></td></tr>
<tr><td>phase</td><td>沒有</td><td>有 build/connect/run/report 等 phase</td></tr>
<tr><td>註冊巨集</td><td><code>§uvm_object_utils</code></td><td><code>§uvm_component_utils</code></td></tr></table>
<p>繼承關係：<code>uvm_void → uvm_object → uvm_report_object → uvm_component</code>。所以 component 也是一種 object，擁有 object 的 <code>get_name()</code>、<code>print()</code> 等方法，再加上階層、phase 與報告功能。</p>
<p>常用衍生類別：</p>
<ul><li>object 系列：<code>uvm_sequence_item</code>、<code>uvm_sequence</code>、<code>uvm_reg</code>……</li>
<li>component 系列：<code>uvm_test</code>、<code>uvm_env</code>、<code>uvm_agent</code>、<code>uvm_driver</code>、<code>uvm_monitor</code>、<code>uvm_sequencer</code>、<code>uvm_scoreboard</code>、<code>uvm_subscriber</code>。</li></ul>
<p>這些衍生類別大多只是「貼標籤」，功能和 <code>uvm_component</code> 差不多，但使用正確的父類別能讓程式意圖清楚，工具也能正確分類。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

// object：沒有 parent，名稱可省略
class cfg_obj extends uvm_object;
  int num_pkts = 10;
  §uvm_object_utils(cfg_obj)
  function new(string name = "cfg_obj");
    super.new(name);
  endfunction
endclass

// component：一定要有 name 和 parent
class child_comp extends uvm_component;
  §uvm_component_utils(child_comp)
  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction
endclass

class tree_test extends uvm_test;
  §uvm_component_utils(tree_test)
  child_comp a, b;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    a = child_comp::type_id::create("a", this);   // parent = this → 掛在 test 底下
    b = child_comp::type_id::create("b", a);      // 掛在 a 底下
  endfunction

  function void end_of_elaboration_phase(uvm_phase phase);
    cfg_obj c = cfg_obj::type_id::create("my_cfg");
    §uvm_info("TREE", $sformatf("b 的完整路徑：%s", b.get_full_name()), UVM_LOW)
    §uvm_info("TREE", $sformatf("c 的名稱：%s（object 沒有階層路徑）", c.get_name()), UVM_LOW)
    uvm_top.print_topology();                     // 印出整棵元件樹
  endfunction
endclass

module tb_top; initial run_test("tree_test"); endmodule
// 印出：uvm_test_top.a.b`},

{ t: 'Factory 註冊：uvm_*_utils 巨集', en: 'Factory Registration',
h: `<p><b>Factory（工廠）</b>是 UVM 最重要的機制之一：不直接用 <code>new()</code>，而是請工廠幫你建立物件。好處是之後可以<b>在不修改原始程式的情況下，把某個類別換成它的子類別</b>（第 19 天的 override）。</p>
<p>要讓 factory 認識你的類別，必須在類別裡加上註冊巨集：</p>
<ul><li><code>§uvm_object_utils(T)</code>：一般 object。</li>
<li><code>§uvm_component_utils(T)</code>：component。</li>
<li><code>§uvm_object_param_utils(T#(P))</code> / <code>§uvm_component_param_utils(...)</code>：參數化類別用這兩個版本（它們不會用字串名稱註冊，因此不能用名稱做 override）。</li>
<li><code>§uvm_object_utils_begin(T) ... §uvm_object_utils_end</code>：中間可以放 field 巨集（第 29 天）。</li></ul>
<p>巨集背後做了什麼？它在你的類別裡定義了一個 <code>typedef uvm_component_registry#(T, "T") type_id;</code>，提供 static 的 <code>type_id::create()</code> 和 <code>get_type()</code>，並覆寫 <code>get_type_name()</code> 回傳類別名稱字串。</p>
<p>建構子的寫法要配合 factory：object 是 <code>function new(string name = "...")</code>（name 必須有預設值），component 是 <code>function new(string name, uvm_component parent)</code>。寫錯會在 create 時編譯失敗。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class my_item extends uvm_sequence_item;
  rand bit [7:0] addr;
  §uvm_object_utils(my_item)
  function new(string name = "my_item"); super.new(name); endfunction
endclass

// 參數化類別要用 _param_ 版本
class gen_fifo #(int DEPTH = 4) extends uvm_component;
  §uvm_component_param_utils(gen_fifo#(DEPTH))
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
endclass

class factory_test extends uvm_test;
  §uvm_component_utils(factory_test)
  gen_fifo#(8) f;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    my_item it;
    it = my_item::type_id::create("it");                 // 透過 factory 建立
    f  = gen_fifo#(8)::type_id::create("f", this);
    §uvm_info("FAC", $sformatf("type name = %s", it.get_type_name()), UVM_LOW)

    // 也可以用字串名稱建立（只限有字串註冊的非參數化類別）
    begin
      uvm_object o;
      uvm_factory factory = uvm_factory::get();
      o = factory.create_object_by_name("my_item", "", "by_name");
      §uvm_info("FAC", $sformatf("用名稱建立：%s", o.get_type_name()), UVM_LOW)
    end
  endfunction

  function void report_phase(uvm_phase phase);
    uvm_factory::get().print();                          // 列出所有註冊的類別與 override
  endfunction
endclass

module tb_top; initial run_test("factory_test"); endmodule`},

{ t: 'type_id::create 與 factory override', en: 'Factory Overrides',
h: `<p>有了 factory 註冊之後，就能做 <b>override（覆寫替換）</b>：告訴 factory「以後有人要 A，就給他 B」，B 必須是 A 的子類別。</p>
<ul><li><b>型別覆寫（type override）</b>：<code>A::type_id::set_type_override(B::get_type());</code> 整個 testbench 所有的 A 都變成 B。</li>
<li><b>實體覆寫（instance override）</b>：<code>A::type_id::set_inst_override(B::get_type(), "uvm_test_top.env.agt0.*");</code> 只替換特定路徑下的 A，例如只有 agent 0 的 driver 換成錯誤注入版。</li>
<li>object 的「路徑」是 create 時傳入的 parent 路徑加上名稱，所以要做 instance override 的 object 請寫 <code>create("p", this)</code>；不傳 parent 時路徑只有名稱本身。</li>
<li>component 內也可以用 <code>set_type_override_by_type()</code>、<code>set_inst_override_by_type()</code>（相對路徑以自己為起點）。</li></ul>
<p>關鍵前提：</p>
<ol><li>被替換的物件必須是用 <code>type_id::create()</code> 建立的，直接 <code>new()</code> 的物件 factory 管不到。</li>
<li>override 必須在 <code>create</code> <b>之前</b>設定，通常寫在 test 的 <code>build_phase</code> 開頭（在 <code>super.build_phase</code> 或建立 env 之前）。</li>
<li>被替換後的方法要是 virtual，多型才會生效。</li></ol>
<p>這就是 UVM「不改 testbench，只寫新 test」的精神：基本環境寫一次，各種錯誤情境透過 override 注入。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class pkt extends uvm_sequence_item;
  rand bit [7:0] data;
  §uvm_object_utils(pkt)
  function new(string name = "pkt"); super.new(name); endfunction
  virtual function bit [7:0] crc(); return ~data; endfunction
endclass

class bad_crc_pkt extends pkt;                    // 錯誤注入版
  §uvm_object_utils(bad_crc_pkt)
  function new(string name = "bad_crc_pkt"); super.new(name); endfunction
  virtual function bit [7:0] crc(); return data; endfunction   // 故意錯
endclass

class gen extends uvm_component;
  §uvm_component_utils(gen)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task run_phase(uvm_phase phase);
    pkt p = pkt::type_id::create("p", this);       // 這行不用改！（傳 this 讓 factory 知道建立的位置）
    void'(p.randomize());
    §uvm_info("GEN", $sformatf("建立的是 %s，crc=%h", p.get_type_name(), p.crc()), UVM_LOW)
  endtask
endclass

class base_test extends uvm_test;
  §uvm_component_utils(base_test)
  gen g0, g1;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    g0 = gen::type_id::create("g0", this);
    g1 = gen::type_id::create("g1", this);
  endfunction
  task run_phase(uvm_phase phase); phase.raise_objection(this); #1; phase.drop_objection(this); endtask
endclass

class err_test extends base_test;
  §uvm_component_utils(err_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    // 只讓 g1 底下建立的 pkt 換成 bad_crc_pkt（object 的路徑 = create 時傳入的 parent 路徑 + 名稱）
    pkt::type_id::set_inst_override(bad_crc_pkt::get_type(), "uvm_test_top.g1.*");
    super.build_phase(phase);
  endfunction
endclass

module tb_top; initial run_test(); endmodule
// ./simv +UVM_TESTNAME=err_test
//   uvm_test_top.g0 [GEN] 建立的是 pkt ...
//   uvm_test_top.g1 [GEN] 建立的是 bad_crc_pkt ...`},

{ t: 'Phase 機制總覽', en: 'UVM Phases',
h: `<p>UVM 把模擬過程切成一連串 <b>phase（階段）</b>，所有元件依同樣的順序同步前進。這讓上百個元件能有條理地建立、連接、執行、收尾。</p>
<p>phase 分成三組：</p>
<ul><li><b>建構期（function，不耗時）</b>：<code>build</code> → <code>connect</code> → <code>end_of_elaboration</code> → <code>start_of_simulation</code>。</li>
<li><b>執行期（task，耗時）</b>：<code>run</code>，以及和 run 平行的 12 個細分 runtime phase（<code>reset</code>、<code>configure</code>、<code>main</code>、<code>shutdown</code>，各有 pre/post，第 23 天）。</li>
<li><b>清理期（function）</b>：<code>extract</code> → <code>check</code> → <code>report</code> → <code>final</code>。</li></ul>
<p>執行順序的重要細節：</p>
<ul><li><b>build_phase 是由上而下（top-down）</b>：先執行 test 的 build，test 在 build 裡建立 env，接著才執行 env 的 build……所以子元件是在父元件的 build 中被 create 的。</li>
<li>其他 function phase 是<b>由下而上（bottom-up）</b>，例如 connect 從最深的葉節點開始。</li>
<li>所有元件的 <code>run_phase</code> 是<b>同時平行</b>啟動的。</li>
<li>每個 phase 要等所有元件都完成才進入下一個；耗時 phase 依靠 objection 判斷何時結束（第 22 天）。</li></ul>
<p>你只需要覆寫用得到的 phase 方法，名稱固定為 <code>xxx_phase(uvm_phase phase)</code>。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class phase_comp extends uvm_component;
  §uvm_component_utils(phase_comp)
  phase_comp kid;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    §uvm_info("PH", "build", UVM_LOW)
    if (get_depth() < 3) kid = phase_comp::type_id::create("kid", this);   // 由上而下建立
  endfunction
  function void connect_phase(uvm_phase phase);            §uvm_info("PH", "connect", UVM_LOW) endfunction
  function void end_of_elaboration_phase(uvm_phase phase); §uvm_info("PH", "end_of_elaboration", UVM_LOW) endfunction
  function void start_of_simulation_phase(uvm_phase phase);§uvm_info("PH", "start_of_simulation", UVM_LOW) endfunction
  task run_phase(uvm_phase phase);
    phase.raise_objection(this);
    §uvm_info("PH", "run 開始", UVM_LOW)
    #(10 * get_depth());
    §uvm_info("PH", "run 結束", UVM_LOW)
    phase.drop_objection(this);
  endtask
  function void extract_phase(uvm_phase phase); §uvm_info("PH", "extract", UVM_LOW) endfunction
  function void check_phase(uvm_phase phase);   §uvm_info("PH", "check", UVM_LOW) endfunction
  function void report_phase(uvm_phase phase);  §uvm_info("PH", "report", UVM_LOW) endfunction
  function void final_phase(uvm_phase phase);   §uvm_info("PH", "final", UVM_LOW) endfunction
endclass

class phase_test extends phase_comp;   // test 本身也只是一個 component
  §uvm_component_utils(phase_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
endclass

module tb_top; initial run_test("phase_test"); endmodule
// 觀察輸出：
//  build   : uvm_test_top → kid → kid.kid（由上而下）
//  connect : kid.kid → kid → uvm_test_top（由下而上）
//  run     : 三個同時在 @0 開始，各自在 10/20/30 結束`}
);
// ================= 100 天學 UVM：第 21–40 天（UVM 基礎 → 激勵產生入門） =================
window.UVM_D = window.UVM_D || [];
window.UVM_D.push(
{ t: 'build_phase 與 connect_phase', en: 'build_phase & connect_phase',
h: `<p>這兩個 phase 幾乎每個元件都會用到，分工很明確：</p>
<ul><li><b>build_phase</b>：<b>建立</b>子元件（<code>type_id::create</code>）、從 config_db <b>取得設定</b>（例如 virtual interface、agent 是否 active）。由上而下執行，所以父元件可以先放好設定，子元件 build 時就拿得到。</li>
<li><b>connect_phase</b>：把元件之間的 TLM 埠<b>連起來</b>，例如 <code>drv.seq_item_port.connect(sqr.seq_item_export)</code>、<code>mon.ap.connect(sb.analysis_export)</code>。由下而上執行，此時所有元件都已經建好了。</li></ul>
<p>常見規則與陷阱：</p>
<ul><li>元件<b>只能在 build_phase 建立</b>（嚴格來說是 run 之前）。在 run_phase 才 create component 會報錯。</li>
<li>覆寫 build_phase 時通常先呼叫 <code>super.build_phase(phase)</code>：在 UVM 1.2 中，它會自動依 field 巨集從 config_db 取值（auto-config）。若你沒用 field 巨集，不呼叫也不會出錯，但養成習慣比較安全。</li>
<li>不要在 build_phase 連接埠，因為對方可能還沒建好。</li>
<li><code>end_of_elaboration_phase</code> 常用來印出拓撲或做最後的設定檢查；<code>start_of_simulation_phase</code> 常用來印出 banner、設定報表格式。</li></ul>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class my_item extends uvm_sequence_item;
  rand bit [7:0] data;
  §uvm_object_utils(my_item)
  function new(string name = "my_item"); super.new(name); endfunction
endclass

class my_driver extends uvm_driver #(my_item);
  §uvm_component_utils(my_driver)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
endclass

class my_monitor extends uvm_monitor;
  §uvm_component_utils(my_monitor)
  uvm_analysis_port #(my_item) ap;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    ap = new("ap", this);                 // TLM 埠用 new 建立，不經 factory
  endfunction
endclass

class my_agent extends uvm_agent;
  §uvm_component_utils(my_agent)
  my_driver                 drv;
  uvm_sequencer #(my_item)  sqr;
  my_monitor                mon;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    mon = my_monitor::type_id::create("mon", this);
    if (get_is_active() == UVM_ACTIVE) begin           // passive agent 只有 monitor
      drv = my_driver::type_id::create("drv", this);
      sqr = uvm_sequencer#(my_item)::type_id::create("sqr", this);
    end
  endfunction

  function void connect_phase(uvm_phase phase);
    if (get_is_active() == UVM_ACTIVE)
      drv.seq_item_port.connect(sqr.seq_item_export);  // driver 向 sequencer 要交易
  endfunction
endclass

class build_test extends uvm_test;
  §uvm_component_utils(build_test)
  my_agent agt;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    agt = my_agent::type_id::create("agt", this);
  endfunction
  function void end_of_elaboration_phase(uvm_phase phase);
    uvm_top.print_topology();
  endfunction
endclass

module tb_top; initial run_test("build_test"); endmodule`},

{ t: 'run_phase 與 objection', en: 'run_phase & Objections',
h: `<p>所有元件的 <code>run_phase</code> 同時開始。UVM 怎麼知道什麼時候該結束？答案是 <b>objection（異議）機制</b>：</p>
<ul><li>任何元件呼叫 <code>phase.raise_objection(this)</code> 表示「我還有事要做，反對結束」。</li>
<li>做完後呼叫 <code>phase.drop_objection(this)</code>。</li>
<li>當全部 objection 歸零，UVM 就結束這個 phase，並把仍在執行的 run_phase 執行緒全部殺掉。</li></ul>
<p>因此 driver、monitor 的 run_phase 通常寫成 <code>forever</code> 迴圈而且<b>不</b> raise objection——它們是「服務者」，有事就做，結束時被收掉即可。決定測試何時結束的應該是 <b>test 或 sequence</b>（啟動 sequence 前 raise，sequence 跑完 drop）。</p>
<p>其他重點：</p>
<ul><li>raise/drop 可以帶描述字串和數量：<code>phase.raise_objection(this, "running main seq", 1)</code>，除錯時用 <code>+UVM_OBJECTION_TRACE</code> 會看到。</li>
<li><b>drain time</b>：最後一個 objection 放下後，再多等一段時間讓管線裡的資料流完：<code>phase.get_objection().set_drain_time(this, 100ns)</code>（第 87 天）。</li>
<li>若從頭到尾都沒有 objection，run_phase 會在 0 時間結束——這是「測試什麼都沒做就 PASS」的經典原因。</li>
<li>uvm_test 有 <code>phase_ready_to_end()</code> 可以在要結束前延長；也可以用 <code>uvm_root::set_timeout()</code> 防止永遠不結束。</li></ul>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class busy_worker extends uvm_component;
  §uvm_component_utils(busy_worker)
  int unsigned work_ns = 50;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task run_phase(uvm_phase phase);
    phase.raise_objection(this, $sformatf("工作 %0dns", work_ns));
    #(work_ns * 1ns);
    §uvm_info("WRK", "完成", UVM_LOW)
    phase.drop_objection(this, "done");
  endtask
endclass

class service extends uvm_component;           // 服務型元件：不 raise objection
  §uvm_component_utils(service)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task run_phase(uvm_phase phase);
    forever begin
      #20 §uvm_info("SVC", "我一直在跑，但不阻止結束", UVM_LOW)
    end
  endtask
endclass

class obj_test extends uvm_test;
  §uvm_component_utils(obj_test)
  busy_worker w1, w2;
  service     s;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    w1 = busy_worker::type_id::create("w1", this);
    w2 = busy_worker::type_id::create("w2", this);
    w2.work_ns = 120;
    s  = service::type_id::create("s", this);
  endfunction
  task run_phase(uvm_phase phase);
    phase.get_objection().set_drain_time(this, 30ns);   // 最後的 objection 放下後再等 30ns
  endtask
  function void report_phase(uvm_phase phase);
    §uvm_info("END", $sformatf("run_phase 在 %0t 結束（120 + 30）", $time), UVM_LOW)
  endfunction
endclass

module tb_top; initial run_test("obj_test"); endmodule
// 試試：./simv +UVM_OBJECTION_TRACE  觀察每次 raise/drop`},

{ t: 'runtime phases：reset、configure、main、shutdown', en: 'Runtime Phases',
h: `<p>除了 <code>run_phase</code>，UVM 還定義了 12 個和它<b>平行</b>執行、但彼此<b>依序</b>進行的細分 phase：</p>
<p><code>pre_reset → reset → post_reset → pre_configure → configure → post_configure → pre_main → main → post_main → pre_shutdown → shutdown → post_shutdown</code></p>
<ul><li>每個 runtime phase 都是 task，各自有自己的 objection；所有元件都放下某個 phase 的 objection 後，大家才一起進入下一個。這讓「全部 agent 都 reset 完，才開始設定暫存器，設定完才送主要流量」變得很自然。</li>
<li><code>run_phase</code> 從 pre_reset 開始時啟動，持續到 post_shutdown 結束。</li>
<li>典型分工：<code>reset_phase</code> 拉 reset；<code>configure_phase</code> 用 RAL 寫暫存器；<code>main_phase</code> 跑主要 sequence；<code>shutdown_phase</code> 等待 DUT 清空。</li></ul>
<p>實務上的爭議：runtime phases 讓元件之間的同步和<b>phase jump</b>（例如測試中途重新 reset）成為可能，但也帶來複雜度，而且在 driver 的 run_phase 與 main_phase 混用時容易出錯。許多公司的規範是：<b>元件（driver/monitor）只用 run_phase，test 才用 runtime phases 來安排流程</b>，或乾脆只在 test 的 run_phase 裡依序呼叫 reset/config/main sequence。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class flow_test extends uvm_test;
  §uvm_component_utils(flow_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  task reset_phase(uvm_phase phase);
    phase.raise_objection(this);
    §uvm_info("FLOW", "拉 reset 5 個 cycle", UVM_LOW)
    #50;
    phase.drop_objection(this);
  endtask

  task configure_phase(uvm_phase phase);
    phase.raise_objection(this);
    §uvm_info("FLOW", "用 RAL 設定暫存器", UVM_LOW)
    #30;
    phase.drop_objection(this);
  endtask

  task main_phase(uvm_phase phase);
    phase.raise_objection(this);
    §uvm_info("FLOW", "跑主要流量 sequence", UVM_LOW)
    #200;
    phase.drop_objection(this);
  endtask

  task shutdown_phase(uvm_phase phase);
    phase.raise_objection(this);
    §uvm_info("FLOW", "等待 DUT 的 FIFO 清空", UVM_LOW)
    #20;
    phase.drop_objection(this);
  endtask

  task run_phase(uvm_phase phase);               // 和上面的 phase 平行執行
    forever #100 §uvm_info("RUN", "run_phase 仍在背景執行", UVM_LOW)
  endtask
endclass

// 同等效果、比較單純的寫法：只用 run_phase 依序呼叫
//   task run_phase(uvm_phase phase);
//     phase.raise_objection(this);
//     rst_seq.start(env.sqr);
//     cfg_seq.start(env.sqr);
//     main_seq.start(env.sqr);
//     phase.drop_objection(this);
//   endtask

module tb_top; initial run_test("flow_test"); endmodule`},

{ t: '報告機制：uvm_info / warning / error / fatal', en: 'Reporting Macros',
h: `<p>UVM 不用 <code>$display</code>，而是用四個報告巨集，它們會自動加上時間、元件路徑、檔名行號，並納入最後的統計：</p>
<ul><li><code>§uvm_info(ID, MSG, VERBOSITY)</code>：一般訊息，第三個參數是詳細等級。</li>
<li><code>§uvm_warning(ID, MSG)</code>：可疑但不算失敗。</li>
<li><code>§uvm_error(ID, MSG)</code>：錯誤，測試會被判為失敗，但模擬繼續。scoreboard 比對失敗用這個。</li>
<li><code>§uvm_fatal(ID, MSG)</code>：致命錯誤，立即結束模擬。例如拿不到 virtual interface。</li></ul>
<p><b>verbosity（詳細等級）</b>只對 info 有效：<code>UVM_NONE(0) &lt; UVM_LOW(100) &lt; UVM_MEDIUM(200) &lt; UVM_HIGH(300) &lt; UVM_FULL(400) &lt; UVM_DEBUG(500)</code>。訊息等級 ≤ 目前設定才會印出，預設設定是 <code>UVM_MEDIUM</code>。所以：</p>
<ul><li>一定要看到的重要訊息 → <code>UVM_NONE</code> 或 <code>UVM_LOW</code>。</li>
<li>每筆交易的細節 → <code>UVM_HIGH</code>，平常不印，除錯時用 <code>+UVM_VERBOSITY=UVM_HIGH</code> 打開。</li></ul>
<p><b>ID</b> 是分類標籤（例如 "DRV"、"SCB"），可以針對特定 ID 調整行為。巨集版本比直接呼叫 <code>uvm_report_info()</code> 好，因為它會先檢查 verbosity 再組字串，不浪費效能。</p>
<p>測試通過的判斷：Report Summary 裡 <code>UVM_ERROR</code> 和 <code>UVM_FATAL</code> 都是 0。大部分公司的 regression 腳本就是 grep 這兩行。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class report_test extends uvm_test;
  §uvm_component_utils(report_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  task run_phase(uvm_phase phase);
    bit [7:0] exp = 8'hA5, act = 8'hA4;
    phase.raise_objection(this);

    §uvm_info("DEMO", "UVM_NONE：永遠會印", UVM_NONE)
    §uvm_info("DEMO", "UVM_LOW：重要訊息", UVM_LOW)
    §uvm_info("DEMO", "UVM_MEDIUM：預設門檻，剛好會印", UVM_MEDIUM)
    §uvm_info("DEMO", "UVM_HIGH：預設不印，+UVM_VERBOSITY=UVM_HIGH 才看得到", UVM_HIGH)

    if (uvm_report_enabled(UVM_HIGH, UVM_INFO, "DEMO"))   // 昂貴的除錯輸出可以先檢查
      §uvm_info("DEMO", "這段只在 HIGH 時才組字串", UVM_HIGH)

    §uvm_warning("CFG", "num_pkts 沒設定，使用預設值 10")
    if (act !== exp)
      §uvm_error("SCB", $sformatf("資料不符：exp=%h act=%h", exp, act))

    §uvm_info("DEMO", $sformatf("目前 verbosity = %0d", get_report_verbosity_level()), UVM_LOW)
    phase.drop_objection(this);
  endtask

  function void report_phase(uvm_phase phase);
    uvm_report_server svr = uvm_report_server::get_server();
    if (svr.get_severity_count(UVM_ERROR) + svr.get_severity_count(UVM_FATAL) == 0)
      §uvm_info("RESULT", "** TEST PASSED **", UVM_NONE)
    else
      §uvm_info("RESULT", "** TEST FAILED **", UVM_NONE)
  endfunction
endclass

module tb_top; initial run_test("report_test"); endmodule`},

{ t: '報告控制：調整等級、動作與 report catcher', en: 'Report Control',
h: `<p>UVM 的報告系統可以在<b>不改程式</b>的情況下調整輸出，非常適合大型 testbench：</p>
<ul><li><b>調整 verbosity</b>：<code>set_report_verbosity_level_hier(UVM_HIGH)</code>（自己和所有子元件）、<code>set_report_id_verbosity("DRV", UVM_DEBUG)</code>（只針對某個 ID）。</li>
<li><b>調整動作（action）</b>：每個 severity/ID 對應一組動作：<code>UVM_DISPLAY</code>、<code>UVM_LOG</code>（寫檔）、<code>UVM_COUNT</code>（計數，達上限就停）、<code>UVM_EXIT</code>、<code>UVM_STOP</code>、<code>UVM_NO_ACTION</code>。例如 <code>set_report_severity_id_action(UVM_ERROR, "KNOWN_BUG", UVM_NO_ACTION)</code> 暫時忽略一個已知問題。</li>
<li><b>改變嚴重度</b>：<code>set_report_severity_id_override(UVM_ERROR, "TIMEOUT", UVM_WARNING)</code>。</li>
<li><b>最大錯誤數</b>：<code>uvm_report_server::get_server().set_max_quit_count(10)</code>，或命令列 <code>+UVM_MAX_QUIT_COUNT=10</code>，錯誤太多就提早結束省時間。</li>
<li><b>寫到檔案</b>：<code>set_report_default_file()</code> 配合 <code>UVM_LOG</code>。</li></ul>
<p><b>report catcher</b>（<code>uvm_report_catcher</code>）更強大：它會攔截每一則訊息，在 <code>catch()</code> 裡可以檢查內容、修改嚴重度或訊息、或直接吞掉（回傳 <code>CAUGHT</code>）。最常見用途是<b>負向測試（negative test）</b>：故意注入錯誤時，預期 scoreboard 會報某個 error，把它降級成 info 並計數，最後確認次數正確。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

// 把預期中的錯誤降級並計數（負向測試）
class expect_err_catcher extends uvm_report_catcher;
  int unsigned seen;
  string       want_id;
  function new(string name = "expect_err_catcher", string want_id = "CRC");
    super.new(name);
    this.want_id = want_id;
  endfunction
  virtual function action_e catch();
    if (get_severity() == UVM_ERROR && get_id() == want_id) begin
      seen++;
      set_severity(UVM_INFO);
      set_message({"[預期中的錯誤] ", get_message()});
    end
    return THROW;                         // THROW = 繼續交給報告系統；CAUGHT = 吞掉
  endfunction
endclass

class neg_test extends uvm_test;
  §uvm_component_utils(neg_test)
  expect_err_catcher ctch;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    ctch = new("ctch", "CRC");
    uvm_report_cb::add(null, ctch);       // null = 掛在所有元件
    set_report_id_verbosity_hier("NOISY", UVM_NONE);          // NOISY 的 info 全部不印
    set_report_severity_id_action_hier(UVM_WARNING, "LEGACY", UVM_NO_ACTION);
  endfunction

  task run_phase(uvm_phase phase);
    phase.raise_objection(this);
    §uvm_info("NOISY", "這行被壓掉了", UVM_LOW)
    §uvm_warning("LEGACY", "這個警告被忽略")
    repeat (3) §uvm_error("CRC", "注入的 CRC 錯誤被偵測到")
    phase.drop_objection(this);
  endtask

  function void check_phase(uvm_phase phase);
    if (ctch.seen != 3) §uvm_error("NEG", $sformatf("預期 3 次 CRC 錯誤，實際 %0d 次", ctch.seen))
    else                §uvm_info("NEG", "錯誤偵測次數正確", UVM_LOW)
  endfunction
endclass

module tb_top; initial run_test("neg_test"); endmodule`},

{ t: 'uvm_config_db：set 與 get', en: 'uvm_config_db Basics',
h: `<p>元件之間怎麼傳遞設定？直接寫 <code>env.agt.drv.vif = ...</code> 會讓上層知道太多下層細節，元件就無法重用。UVM 的解法是 <b>uvm_config_db</b>：一個依「元件路徑 + 欄位名稱」存取的全域資料庫。</p>
<p>API（全部都是 static 方法，型別參數決定存什麼）：</p>
<ul><li><code>uvm_config_db#(T)::set(uvm_component cntxt, string inst_name, string field_name, T value);</code></li>
<li><code>uvm_config_db#(T)::get(uvm_component cntxt, string inst_name, string field_name, inout T value);</code> 回傳 1 表示找到。</li></ul>
<p>路徑怎麼算？<b>目標路徑 = cntxt 的完整路徑 + "." + inst_name</b>。cntxt 是 null 時從頂端（uvm_root）算起，路徑可以用 <code>*</code> 萬用字元。get 時通常寫 <code>get(this, "", "vif", vif)</code>，代表「找設定給我自己的 vif」。</p>
<p>典型用途：</p>
<ul><li>top module 把 virtual interface 交給 testbench：<code>set(null, "uvm_test_top.env.agt*", "vif", apb_if0)</code>。</li>
<li>test 決定 agent 是 active 還是 passive：<code>set(this, "env.agt", "is_active", UVM_PASSIVE)</code>（uvm_agent 會在 build 時自動 get）。</li>
<li>test 決定 sequence 要送幾筆：<code>set(this, "env.agt.sqr.*", "num_pkts", 50)</code>，sequence 用 <code>get(null, get_full_name(), "num_pkts", n)</code> 取得。</li></ul>
<div class="uv-warn">set 和 get 的<b>型別參數必須完全相同</b>：set 用 <code>#(int)</code>、get 用 <code>#(int unsigned)</code> 會找不到！這是 config_db 最常見的錯誤。</div>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

interface dut_if (input logic clk);
  logic [7:0] data;
endinterface

class my_driver extends uvm_component;
  §uvm_component_utils(my_driver)
  virtual dut_if vif;
  int            num_pkts = 10;              // 預設值
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db#(virtual dut_if)::get(this, "", "vif", vif))
      §uvm_fatal("NOVIF", {"拿不到 virtual interface：", get_full_name(), ".vif"})
    if (!uvm_config_db#(int)::get(this, "", "num_pkts", num_pkts))
      §uvm_info("CFG", "num_pkts 沒設定，使用預設值", UVM_LOW)
    §uvm_info("CFG", $sformatf("num_pkts = %0d", num_pkts), UVM_LOW)
  endfunction
endclass

class my_env extends uvm_env;
  §uvm_component_utils(my_env)
  my_driver drv;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    drv = my_driver::type_id::create("drv", this);
  endfunction
endclass

class cfg_test extends uvm_test;
  §uvm_component_utils(cfg_test)
  my_env env;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    // 目標路徑 = uvm_test_top + ".env.drv"
    uvm_config_db#(int)::set(this, "env.drv", "num_pkts", 25);
    env = my_env::type_id::create("env", this);
  endfunction
endclass

module tb_top;
  logic clk = 0;
  always #5 clk = ~clk;
  dut_if dif (clk);
  initial begin
    uvm_config_db#(virtual dut_if)::set(null, "uvm_test_top.env.*", "vif", dif);
    run_test("cfg_test");
  end
endmodule`},

{ t: 'config_db 進階：優先順序、萬用字元與除錯', en: 'config_db Precedence & Debug',
h: `<p>當同一個欄位被設定很多次時，get 拿到哪一個？規則是：</p>
<ol><li><b>build 階段</b>：<b>階層較高</b>的 set 優先。也就是 test 的 set 會蓋過 env 的 set，即使 env 是後執行的。這讓 test 永遠能控制下層的預設值。</li>
<li>同一個元件（或都在 run 階段）的多次 set：<b>最後一次</b>的贏。</li></ol>
<p>萬用字元：<code>"env.agt*"</code> 會配到 <code>env.agt0</code>、<code>env.agt1</code>；<code>"*"</code> 配所有元件；也可以用 <code>/regex/</code> 格式的正規表示式。路徑太寬（例如只寫 "*"）雖然方便，但大型專案中容易互相干擾，建議盡量精確。</p>
<p><b>除錯工具</b>：</p>
<ul><li>命令列 <code>+UVM_CONFIG_DB_TRACE</code>：每次 set/get 都印出路徑、欄位、是否成功。拿不到設定時第一個要開的就是它。</li>
<li><code>uvm_config_db#(T)::dump()</code> 或在元件裡呼叫 <code>print_config(1)</code>：列出目前所有設定。</li>
<li><code>check_config_usage()</code>：在 end_of_elaboration 之後呼叫，列出「有 set 但從來沒人 get」的設定——通常代表路徑或名稱打錯了。</li></ul>
<p>效能提醒：config_db 的查詢涉及字串比對，數萬筆設定時會拖慢模擬。<b>不要在 run_phase 的迴圈裡反覆 get</b>，在 build 時取一次存起來即可。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class leaf extends uvm_component;
  §uvm_component_utils(leaf)
  int timeout_ns = -1;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    void'(uvm_config_db#(int)::get(this, "", "timeout_ns", timeout_ns));
    §uvm_info("GOT", $sformatf("timeout_ns = %0d", timeout_ns), UVM_LOW)
  endfunction
endclass

class mid_env extends uvm_env;
  §uvm_component_utils(mid_env)
  leaf l0, l1;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    // env 想給預設值 100……
    uvm_config_db#(int)::set(this, "l*", "timeout_ns", 100);
    l0 = leaf::type_id::create("l0", this);
    l1 = leaf::type_id::create("l1", this);
  endfunction
endclass

class prec_test extends uvm_test;
  §uvm_component_utils(prec_test)
  mid_env env;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    // ……但 test 階層較高，所以 l1 拿到的是 test 的 500
    uvm_config_db#(int)::set(this, "env.l1", "timeout_ns", 500);
    uvm_config_db#(int)::set(this, "env.no_such", "timeout_ns", 1);   // 打錯路徑：沒人會 get
    env = mid_env::type_id::create("env", this);
  endfunction
  function void end_of_elaboration_phase(uvm_phase phase);
    check_config_usage();                 // 會列出 env.no_such 這筆沒被用到
  endfunction
endclass

module tb_top; initial run_test("prec_test"); endmodule
// 結果：l0 = 100、l1 = 500
// 除錯：./simv +UVM_CONFIG_DB_TRACE`},

{ t: '設定物件（config object）模式', en: 'Configuration Objects',
h: `<p>當一個 agent 需要十幾個設定（vif、is_active、位址寬度、是否檢查協定、coverage 開關、延遲範圍……），一個一個 set/get 會很亂，而且容易打錯名字。業界標準做法是 <b>config object</b>：</p>
<ol><li>寫一個 <code>apb_agent_cfg extends uvm_object</code>，把所有設定欄位放進去（包含 virtual interface handle）。</li>
<li>test 建立並設定這個物件，<b>只用一次</b> config_db 把它傳給 agent。</li>
<li>agent 拿到後，可以直接把 handle 交給自己的 driver/monitor（或讓它們也從 config_db 取）。</li></ol>
<p>好處：型別安全（欄位名打錯會編譯錯誤）、可以在物件裡加 <b>constraint 和 randomize</b>（隨機化設定！）、可以加 <code>validate()</code> 檢查設定是否合理、env 層級的 config 可以包含多個 agent config，形成階層。</p>
<p>關於 <b>uvm_resource_db</b>：config_db 其實建立在 resource_db 之上。resource_db 以「scope 字串」而非元件階層存取，也沒有 config_db 的階層優先規則。一般專案用 config_db 就夠了，知道它的存在即可。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

interface apb_if (input logic pclk); logic psel; endinterface

class apb_agent_cfg extends uvm_object;
  §uvm_object_utils(apb_agent_cfg)
  virtual apb_if         vif;
  uvm_active_passive_enum is_active    = UVM_ACTIVE;
  bit                    has_coverage = 1;
  rand int unsigned      min_gap, max_gap;          // driver 每筆交易之間的閒置 cycle
  constraint c_gap { min_gap <= max_gap; max_gap <= 10; }

  function new(string name = "apb_agent_cfg"); super.new(name); endfunction
  function void validate();
    if (vif == null) §uvm_fatal("CFG", "vif 未設定")
  endfunction
endclass

class env_cfg extends uvm_object;                   // env 層級：包含多個 agent 設定
  §uvm_object_utils(env_cfg)
  apb_agent_cfg apb_cfg[2];
  bit           has_scoreboard = 1;
  function new(string name = "env_cfg"); super.new(name); endfunction
endclass

class apb_agent extends uvm_agent;
  §uvm_component_utils(apb_agent)
  apb_agent_cfg cfg;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    if (!uvm_config_db#(apb_agent_cfg)::get(this, "", "cfg", cfg))
      §uvm_fatal("CFG", "拿不到 apb_agent_cfg")
    cfg.validate();
    §uvm_info("CFG", $sformatf("active=%s cov=%0d gap=[%0d:%0d]",
              cfg.is_active.name(), cfg.has_coverage, cfg.min_gap, cfg.max_gap), UVM_LOW)
  endfunction
endclass

class cfgobj_test extends uvm_test;
  §uvm_component_utils(cfgobj_test)
  env_cfg   ecfg;
  apb_agent agt[2];
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    ecfg = env_cfg::type_id::create("ecfg");
    foreach (ecfg.apb_cfg[i]) begin
      ecfg.apb_cfg[i] = apb_agent_cfg::type_id::create($sformatf("apb_cfg%0d", i));
      if (!uvm_config_db#(virtual apb_if)::get(this, "", $sformatf("vif%0d", i), ecfg.apb_cfg[i].vif))
        §uvm_fatal("CFG", "沒有 vif")
      if (!ecfg.apb_cfg[i].randomize()) §uvm_fatal("CFG", "randomize 失敗")   // 隨機化設定
      uvm_config_db#(apb_agent_cfg)::set(this, $sformatf("agt%0d", i), "cfg", ecfg.apb_cfg[i]);
      agt[i] = apb_agent::type_id::create($sformatf("agt%0d", i), this);
    end
    ecfg.apb_cfg[1].is_active = UVM_PASSIVE;        // 傳的是 handle，agent build 時會看到最新值
  endfunction
endclass

module tb_top;
  logic clk = 0; always #5 clk = ~clk;
  apb_if a0 (clk), a1 (clk);
  initial begin
    uvm_config_db#(virtual apb_if)::set(null, "uvm_test_top", "vif0", a0);
    uvm_config_db#(virtual apb_if)::set(null, "uvm_test_top", "vif1", a1);
    run_test("cfgobj_test");
  end
endmodule`},

{ t: 'Field 巨集：uvm_field_*', en: 'Field Automation Macros',
h: `<p>交易類別需要很多「機械式」的方法：印出（print）、複製（copy）、比較（compare）、打包（pack）、記錄（record）。UVM 提供 <b>field automation 巨集</b>，在 <code>§uvm_object_utils_begin/end</code> 之間列出欄位，就自動產生這些功能：</p>
<ul><li><code>§uvm_field_int(addr, UVM_ALL_ON)</code>：整數 / 位元向量。</li>
<li><code>§uvm_field_enum(cmd_e, cmd, UVM_ALL_ON)</code>：enum（印出名稱）。</li>
<li><code>§uvm_field_string</code>、<code>§uvm_field_object</code>（子物件，搭配 UVM_DEEP 等旗標）、<code>§uvm_field_array_int</code>、<code>§uvm_field_queue_int</code>、<code>§uvm_field_aa_int_int</code>……</li></ul>
<p>旗標（flag）控制每個欄位參與哪些操作：<code>UVM_ALL_ON</code>，或用 <code>UVM_NOCOMPARE</code>、<code>UVM_NOPRINT</code>、<code>UVM_NOPACK</code> 排除；<code>UVM_HEX</code>、<code>UVM_DEC</code> 等控制印出格式。</p>
<p><b>爭議：</b>field 巨集很方便，但它展開成大量程式碼、在每次 copy/compare 時都經過通用的處理流程，<b>效能明顯比手寫差</b>，而且出錯時難以除錯。許多公司的規範（以及 Mentor/Siemens 的 UVM cookbook）建議<b>交易類別手寫 do_* 方法</b>（明天的內容）。學會兩種都要，看團隊規範選擇。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

typedef enum bit { READ, WRITE } dir_e;

class bus_item extends uvm_sequence_item;
  rand dir_e       dir;
  rand bit [31:0]  addr;
  rand bit [7:0]   data[];
  rand int unsigned delay;          // 只是控制用，不參與比較
  string           tag = "seq0";

  constraint c { data.size() inside {[1:4]}; delay < 5; }

  §uvm_object_utils_begin(bus_item)
    §uvm_field_enum(dir_e, dir, UVM_ALL_ON)
    §uvm_field_int(addr,        UVM_ALL_ON | UVM_HEX)
    §uvm_field_array_int(data,  UVM_ALL_ON | UVM_HEX)
    §uvm_field_int(delay,       UVM_ALL_ON | UVM_NOCOMPARE | UVM_DEC)
    §uvm_field_string(tag,      UVM_ALL_ON | UVM_NOCOMPARE)
  §uvm_object_utils_end

  function new(string name = "bus_item"); super.new(name); endfunction
endclass

module field_demo;
  initial begin
    bus_item a, b;
    a = bus_item::type_id::create("a");
    void'(a.randomize());
    a.print();                                  // 表格格式
    §uvm_info("STR", a.sprint(uvm_default_line_printer), UVM_NONE)   // 單行格式

    $cast(b, a.clone());                        // 自動深拷貝
    b.delay = a.delay + 1;                      // delay 不參與比較
    §uvm_info("CMP", $sformatf("compare = %0d（delay 不同也相等）", a.compare(b)), UVM_NONE)
    b.addr++;
    §uvm_info("CMP", $sformatf("compare = %0d（addr 不同）", a.compare(b)), UVM_NONE)
  end
endmodule`},

{ t: '手寫 do_copy、do_compare、convert2string', en: 'Hand-written do_* Methods',
h: `<p>不用 field 巨集時，就覆寫 uvm_object 的這幾個 <b>do_ 掛勾方法</b>。公開 API（<code>copy()</code>、<code>compare()</code>、<code>print()</code>）會先做通用處理，再呼叫你寫的 do_ 版本。</p>
<ul><li><code>do_copy(uvm_object rhs)</code>：先 <code>$cast</code> 成自己的型別，呼叫 <code>super.do_copy(rhs)</code>，再逐一複製欄位。</li>
<li><code>do_compare(uvm_object rhs, uvm_comparer comparer)</code>：回傳 1 表示相等。先 <code>super.do_compare</code>，再比自己的欄位。</li>
<li><code>convert2string()</code>：回傳單行字串，給 <code>§uvm_info</code> 用。這是最實用的一個，因為它比 print() 輕量。</li>
<li><code>do_print(uvm_printer printer)</code>：用 <code>printer.print_field_int(...)</code> 等讓 <code>print()</code> 輸出表格。</li>
<li><code>do_pack</code> / <code>do_unpack</code>：轉成位元串流（例如要和 C 模型交換資料）。</li></ul>
<p>重點：每一個都要記得呼叫 <code>super.do_xxx</code>，否則父類別的欄位會漏掉。子類別再擴充時也一樣。</p>
<p>雖然要多寫一些程式，但手寫版<b>速度快、行為完全可控</b>（例如比較時忽略某些欄位、或用容差比較），而且看得懂。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class apb_item extends uvm_sequence_item;
  §uvm_object_utils(apb_item)
  rand bit        write;
  rand bit [31:0] addr, data;
  bit             slverr;              // DUT 回應
  function new(string name = "apb_item"); super.new(name); endfunction

  virtual function void do_copy(uvm_object rhs);
    apb_item r;
    if (!$cast(r, rhs)) §uvm_fatal("CAST", "do_copy：型別不符")
    super.do_copy(rhs);
    write = r.write; addr = r.addr; data = r.data; slverr = r.slverr;
  endfunction

  virtual function bit do_compare(uvm_object rhs, uvm_comparer comparer);
    apb_item r;
    if (!$cast(r, rhs)) return 0;
    return super.do_compare(rhs, comparer) &&
           write == r.write && addr == r.addr && data == r.data && slverr == r.slverr;
  endfunction

  virtual function string convert2string();
    return $sformatf("%s addr=%08h data=%08h%s", write ? "WR" : "RD", addr, data, slverr ? " SLVERR" : "");
  endfunction

  virtual function void do_print(uvm_printer printer);
    super.do_print(printer);
    printer.print_field_int("write",  write,  1, UVM_BIN);
    printer.print_field_int("addr",   addr,  32, UVM_HEX);
    printer.print_field_int("data",   data,  32, UVM_HEX);
    printer.print_field_int("slverr", slverr, 1, UVM_BIN);
  endfunction
endclass

module do_methods_demo;
  initial begin
    apb_item a = apb_item::type_id::create("a");
    apb_item b;
    void'(a.randomize());
    §uvm_info("ITEM", a.convert2string(), UVM_NONE)
    a.print();
    $cast(b, a.clone());                      // clone = create + copy（會呼叫 do_copy）
    §uvm_info("CMP", $sformatf("相等？%0d", a.compare(b)), UVM_NONE)
    b.slverr = 1;
    §uvm_info("CMP", $sformatf("相等？%0d  b = %s", a.compare(b), b.convert2string()), UVM_NONE)
  end
endmodule`},

{ t: 'uvm_printer、uvm_comparer 與 uvm_packer', en: 'Policy Classes',
h: `<p>print / compare / pack 的「格式和規則」由三個 <b>policy 類別</b>控制，可以替換或調整：</p>
<ul><li><b>uvm_printer</b> 的三種內建格式：<code>uvm_table_printer</code>（預設，表格）、<code>uvm_tree_printer</code>（樹狀，適合巢狀物件）、<code>uvm_line_printer</code>（單行）。全域預設物件：<code>uvm_default_table_printer</code> 等。可調 <code>knobs</code>，例如 <code>printer.knobs.reference = 0</code> 不印物件 ID、<code>begin_elements/end_elements</code> 控制陣列印出幾個元素（大陣列只印頭尾）。</li>
<li><b>uvm_comparer</b>：控制比較時的行為，例如 <code>show_max</code>（最多列出幾個差異）、<code>verbosity</code>、<code>sev</code>（差異的回報等級）。比較失敗時 comparer 會自動印出「哪個欄位不同」，這在 scoreboard 很好用。</li>
<li><b>uvm_packer</b>：把物件轉成 bit/byte/int 陣列（<code>pack_bytes</code>、<code>unpack_bytes</code>）。用途：送到 C 參考模型（DPI）、或驗證協定封包的位元排列。<code>big_endian</code> 控制順序。</li></ul>
<p>你也可以繼承這些類別做客製格式，例如輸出 JSON 給後處理腳本使用。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class hdr extends uvm_object;
  rand bit [7:0] src, dst;
  §uvm_object_utils_begin(hdr)
    §uvm_field_int(src, UVM_ALL_ON)
    §uvm_field_int(dst, UVM_ALL_ON)
  §uvm_object_utils_end
  function new(string name = "hdr"); super.new(name); endfunction
endclass

class frame extends uvm_sequence_item;
  rand hdr       h;
  rand bit [7:0] payload[];
  constraint c { payload.size() == 20; }
  §uvm_object_utils_begin(frame)
    §uvm_field_object(h, UVM_ALL_ON | UVM_DEEP)
    §uvm_field_array_int(payload, UVM_ALL_ON)
  §uvm_object_utils_end
  function new(string name = "frame"); super.new(name); h = hdr::type_id::create("h"); endfunction
endclass

module policy_demo;
  initial begin
    frame f, g;
    uvm_tree_printer tp = new();
    uvm_comparer     cmp = new();
    byte unsigned    stream[];

    f = frame::type_id::create("f");
    void'(f.randomize());

    tp.knobs.begin_elements = 3;            // 陣列只印前 3 個和後 3 個（UVM 1.2；IEEE 1800.2 改用 tp.set_begin_elements(3)）
    tp.knobs.end_elements   = 3;            // （IEEE 1800.2：tp.set_end_elements(3)）
    f.print(tp);                            // 樹狀格式

    $cast(g, f.clone());
    g.h.dst++; g.payload[5]++;
    cmp.show_max = 10;                      // 列出最多 10 個差異
    void'(f.compare(g, cmp));               // 會印出 f.h.dst 與 f.payload[5] 不同

    void'(f.pack_bytes(stream));            // 打包成 byte 陣列：src, dst, payload...
    $display("packed %0d bytes, 前 4 個 = %p", stream.size(), stream[0:3]);
  end
endmodule`},

{ t: 'Test 的結構：base test 與衍生 test', en: 'Test Hierarchy',
h: `<p>一個專案通常有幾十到幾百個 test，但它們用的都是同一個 env。良好的結構是：</p>
<ul><li><b>base_test</b>：建立 env、env config，設定 virtual interface、預設的報表格式、timeout，在 end_of_elaboration 印出拓撲。它本身通常不跑任何流量（或跑一個最基本的 sanity sequence）。</li>
<li><b>衍生 test</b>：<code>extends base_test</code>，只改「這個 test 特有的東西」：
  <ul><li>修改設定（例如 agent 改 passive、關閉 scoreboard）；</li>
  <li>factory override（換成錯誤注入的 item 或 driver）；</li>
  <li>在 run_phase 啟動特定的 sequence。</li></ul></li></ul>
<p>好的 test 應該<b>很短</b>，通常只有十幾行。如果 test 越寫越長，代表應該把邏輯移到 sequence（可重用）或 env（共用）。</p>
<p>慣用技巧：base_test 提供一些 virtual 掛勾方法讓子類別覆寫，例如 <code>virtual function void configure_env(env_cfg cfg)</code>，衍生 test 只需覆寫這個函式，不必重寫整個 build_phase。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

// （假設 my_env、env_cfg、各種 sequence 都已定義）
class base_test extends uvm_test;
  §uvm_component_utils(base_test)
  my_env  env;
  env_cfg cfg;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    cfg = env_cfg::type_id::create("cfg");
    configure_env(cfg);                                   // 留給子類別調整的掛勾
    uvm_config_db#(env_cfg)::set(this, "env", "cfg", cfg);
    env = my_env::type_id::create("env", this);
  endfunction

  virtual function void configure_env(env_cfg cfg);
    cfg.has_scoreboard = 1;                               // 預設值
  endfunction

  function void end_of_elaboration_phase(uvm_phase phase);
    uvm_top.print_topology();
    uvm_top.set_timeout(1ms, 0);                          // 防止測試卡死
  endfunction

  task run_phase(uvm_phase phase);
    reset_seq rst = reset_seq::type_id::create("rst");
    phase.raise_objection(this);
    rst.start(env.agt.sqr);
    run_main(phase);                                      // 子類別覆寫這個
    phase.drop_objection(this);
  endtask

  virtual task run_main(uvm_phase phase);
  endtask
endclass

// 衍生 test：只寫差異
class rand_traffic_test extends base_test;
  §uvm_component_utils(rand_traffic_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  virtual task run_main(uvm_phase phase);
    rand_seq s = rand_seq::type_id::create("s");
    if (!s.randomize() with { num_pkts inside {[200:500]}; }) §uvm_fatal("RAND", "")
    s.start(env.agt.sqr);
  endtask
endclass

class err_inject_test extends rand_traffic_test;
  §uvm_component_utils(err_inject_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    my_item::type_id::set_type_override(bad_parity_item::get_type());
    super.build_phase(phase);
  endfunction
  virtual function void configure_env(env_cfg cfg);
    super.configure_env(cfg);
    cfg.expect_errors = 1;
  endfunction
endclass`},

{ t: '命令列參數：UVM_TESTNAME、VERBOSITY 與 plusargs', en: 'Command-line Control',
h: `<p>regression 時同一份編譯結果會用不同參數跑很多次，所以 UVM 提供大量<b>命令列（plusarg）控制</b>，不必重新編譯：</p>
<ul><li><code>+UVM_TESTNAME=my_test</code>：選擇 test（<code>run_test()</code> 不帶參數時使用）。</li>
<li><code>+UVM_VERBOSITY=UVM_HIGH</code>：全域 verbosity。</li>
<li><code>+uvm_set_verbosity=uvm_test_top.env.agt.drv,DRV,UVM_DEBUG,run</code>：針對元件 / ID / phase 調整。</li>
<li><code>+uvm_set_type_override=my_item,bad_item</code>、<code>+uvm_set_inst_override=...</code>：從命令列做 factory override！</li>
<li><code>+uvm_set_config_int=uvm_test_top.env.agt.sqr.*,num_pkts,100</code>、<code>+uvm_set_config_string=...</code>：設定 config_db 的 int/string。</li>
<li><code>+UVM_MAX_QUIT_COUNT=5</code>、<code>+UVM_TIMEOUT=1000000</code>。</li>
<li>除錯：<code>+UVM_PHASE_TRACE</code>、<code>+UVM_OBJECTION_TRACE</code>、<code>+UVM_CONFIG_DB_TRACE</code>、<code>+UVM_RESOURCE_DB_TRACE</code>。</li></ul>
<p>自訂參數有兩種讀法：SystemVerilog 標準的 <code>$value$plusargs("NUM=%d", n)</code> / <code>$test$plusargs("DUMP")</code>，或 UVM 的 <code>uvm_cmdline_processor</code>（可取得多個同名參數、所有參數列表）。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class cmdline_test extends uvm_test;
  §uvm_component_utils(cmdline_test)
  int unsigned num_pkts = 10;
  bit          dump_waves;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    uvm_cmdline_processor clp = uvm_cmdline_processor::get_inst();
    string vals[$], args[$];

    // 1) SystemVerilog 標準 plusargs
    if ($value$plusargs("NUM_PKTS=%d", num_pkts))
      §uvm_info("ARG", $sformatf("NUM_PKTS = %0d", num_pkts), UVM_LOW)
    dump_waves = $test$plusargs("DUMP");

    // 2) UVM 命令列處理器：可以抓多個同名參數
    if (clp.get_arg_values("+MODE=", vals))            // +MODE=a +MODE=b → {"a","b"}
      foreach (vals[i]) §uvm_info("ARG", {"MODE = ", vals[i]}, UVM_LOW)

    clp.get_args(args);
    §uvm_info("ARG", $sformatf("全部參數共 %0d 個", args.size()), UVM_HIGH)
  endfunction
endclass

module tb_top;
  initial begin
    if ($test$plusargs("DUMP")) begin $dumpfile("waves.vcd"); $dumpvars; end
    run_test();
  end
endmodule

// 範例執行：
//   ./simv +UVM_TESTNAME=cmdline_test +NUM_PKTS=500 +MODE=fast +MODE=burst \
//          +UVM_VERBOSITY=UVM_HIGH +uvm_set_type_override=my_item,bad_item \
//          +uvm_set_config_int=uvm_test_top.env.*,num_pkts,500 +ntb_random_seed=12345`},

{ t: 'uvm_root 與元件樹的操作', en: 'uvm_root & Topology',
h: `<p>所有 UVM 元件樹的根節點是 <b>uvm_root</b>，它是單例，可以用 <code>uvm_root::get()</code> 取得，或使用全域變數 <code>uvm_top</code>。你寫的 test 永遠叫 <code>uvm_test_top</code>，掛在 uvm_root 底下。</p>
<p>uvm_root 提供：</p>
<ul><li><code>run_test()</code>：啟動整個流程（top module 裡呼叫的就是它）。</li>
<li><code>print_topology()</code>：印出元件樹。</li>
<li><code>find("*.drv")</code>、<code>find_all("*.mon", comps)</code>：依路徑尋找元件。</li>
<li><code>set_timeout(time, overridable)</code>：整體逾時。</li>
<li><code>finish_on_completion</code>：結束後是否呼叫 <code>$finish</code>（預設 1）。</li></ul>
<p>每個 component 也有走訪元件樹的方法：<code>get_parent()</code>、<code>get_children()</code>、<code>get_child(name)</code>、<code>get_num_children()</code>、<code>get_full_name()</code>、<code>get_depth()</code>、<code>lookup(path)</code>。</p>
<div class="uv-warn">用 find 直接拿元件 handle 再修改它，會打破元件的封裝，讓 testbench 變得脆弱。比較適合用在除錯、報表、或通用工具（例如「把所有 monitor 的 coverage 關掉」）。正常的資料傳遞請用 config_db 和 TLM。</div>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class node extends uvm_component;
  §uvm_component_utils(node)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
endclass

class tree_test extends uvm_test;
  §uvm_component_utils(tree_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    node env = node::type_id::create("env", this);
    for (int i = 0; i < 2; i++) begin
      node agt = node::type_id::create($sformatf("agt%0d", i), env);
      void'(node::type_id::create("drv", agt));
      void'(node::type_id::create("mon", agt));
    end
  endfunction

  function void end_of_elaboration_phase(uvm_phase phase);
    uvm_root root = uvm_root::get();
    uvm_component mons[$], kids[$];
    root.print_topology();

    root.find_all("*.mon", mons);
    foreach (mons[i]) §uvm_info("FIND", mons[i].get_full_name(), UVM_LOW)

    begin
      uvm_component env = lookup("env");                 // 相對路徑
      env.get_children(kids);
      §uvm_info("KIDS", $sformatf("env 有 %0d 個子元件，深度 %0d", kids.size(), env.get_depth()), UVM_LOW)
    end
  endfunction
endclass

module tb_top; initial run_test("tree_test"); endmodule`},

{ t: '小結：第一個完整的 UVM 骨架', en: 'Putting It Together',
h: `<p>第 16–34 天學了 UVM 的地基。今天把它們組成一個完整、可以編譯執行的骨架，之後的內容都是往裡面填東西：</p>
<ul><li><b>package</b>：所有 class 放進一個 package（例如 <code>my_pkg</code>），用 <code>§include</code> 載入各檔案，top 只要 <code>import my_pkg::*</code>。這是業界標準的檔案組織。</li>
<li><b>interface</b> 和 <b>top module</b> 放在 package 之外（因為它們不是 class）。</li>
<li>元件：item → sequence → sequencer/driver/monitor → agent → env → test。</li></ul>
<p>建議的檔案結構：</p>
<ul><li><code>my_if.sv</code>、<code>my_pkg.sv</code>（裡面 include：<code>my_item.sv</code>、<code>my_seq.sv</code>、<code>my_driver.sv</code>、<code>my_monitor.sv</code>、<code>my_agent.sv</code>、<code>my_env.sv</code>、<code>my_tests.sv</code>）、<code>tb_top.sv</code>。</li></ul>
<p>右邊的範例是單一檔案版本：一個極簡的「valid/data」介面，driver 送出隨機 byte，monitor 收回來印出。下一部分（第 36 天起）會逐一深入每個元件。</p>`,
c: String.raw`§include "uvm_macros.svh"
interface byte_if (input logic clk);
  logic valid; logic [7:0] data;
  clocking cb @(posedge clk); default input #1step output #1; output valid, data; endclocking
  clocking mcb @(posedge clk); default input #1step; input valid, data; endclocking
endinterface

package my_pkg;
  import uvm_pkg::*;
  class byte_item extends uvm_sequence_item;
    rand bit [7:0] data;
    §uvm_object_utils(byte_item)
    function new(string name = "byte_item"); super.new(name); endfunction
    function string convert2string(); return $sformatf("data=%02h", data); endfunction
  endclass

  class byte_seq extends uvm_sequence #(byte_item);
    §uvm_object_utils(byte_seq)
    rand int n = 5;
    function new(string name = "byte_seq"); super.new(name); endfunction
    task body();
      repeat (n) begin
        req = byte_item::type_id::create("req");
        start_item(req);
        if (!req.randomize()) §uvm_error("RAND", "fail")
        finish_item(req);
      end
    endtask
  endclass

  class byte_driver extends uvm_driver #(byte_item);
    §uvm_component_utils(byte_driver)
    virtual byte_if vif;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    function void build_phase(uvm_phase phase);
      if (!uvm_config_db#(virtual byte_if)::get(this, "", "vif", vif)) §uvm_fatal("VIF", "no vif")
    endfunction
    task run_phase(uvm_phase phase);
      vif.cb.valid <= 0;
      forever begin
        seq_item_port.get_next_item(req);
        @(vif.cb); vif.cb.valid <= 1; vif.cb.data <= req.data;
        @(vif.cb); vif.cb.valid <= 0;
        seq_item_port.item_done();
      end
    endtask
  endclass

  class byte_monitor extends uvm_monitor;
    §uvm_component_utils(byte_monitor)
    virtual byte_if vif;
    uvm_analysis_port #(byte_item) ap;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    function void build_phase(uvm_phase phase);
      ap = new("ap", this);
      if (!uvm_config_db#(virtual byte_if)::get(this, "", "vif", vif)) §uvm_fatal("VIF", "no vif")
    endfunction
    task run_phase(uvm_phase phase);
      forever begin
        @(vif.mcb);
        if (vif.mcb.valid) begin
          byte_item t = byte_item::type_id::create("t");
          t.data = vif.mcb.data;
          §uvm_info("MON", t.convert2string(), UVM_LOW)
          ap.write(t);
        end
      end
    endtask
  endclass

  class byte_agent extends uvm_agent;
    §uvm_component_utils(byte_agent)
    byte_driver drv; byte_monitor mon; uvm_sequencer #(byte_item) sqr;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    function void build_phase(uvm_phase phase);
      mon = byte_monitor::type_id::create("mon", this);
      drv = byte_driver::type_id::create("drv", this);
      sqr = uvm_sequencer#(byte_item)::type_id::create("sqr", this);
    endfunction
    function void connect_phase(uvm_phase phase);
      drv.seq_item_port.connect(sqr.seq_item_export);
    endfunction
  endclass

  class byte_env extends uvm_env;
    §uvm_component_utils(byte_env)
    byte_agent agt;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    function void build_phase(uvm_phase phase); agt = byte_agent::type_id::create("agt", this); endfunction
  endclass

  class byte_test extends uvm_test;
    §uvm_component_utils(byte_test)
    byte_env env;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    function void build_phase(uvm_phase phase); env = byte_env::type_id::create("env", this); endfunction
    task run_phase(uvm_phase phase);
      byte_seq s = byte_seq::type_id::create("s");
      phase.raise_objection(this);
      s.start(env.agt.sqr);
      #20;
      phase.drop_objection(this);
    endtask
  endclass
endpackage

module tb_top;
  import uvm_pkg::*;
  logic clk = 0; always #5 clk = ~clk;
  byte_if bif (clk);
  initial begin
    uvm_config_db#(virtual byte_if)::set(null, "uvm_test_top.env.agt.*", "vif", bif);
    run_test("byte_test");
  end
endmodule`},

{ t: 'Transaction 設計：uvm_sequence_item', en: 'Designing Transactions',
h: `<p>從今天起進入<b>激勵產生</b>。一切從 <b>transaction（交易）</b>開始：它把一次協定動作（一次 APB 讀寫、一個 Ethernet 封包）抽象成一個物件，繼承 <code>uvm_sequence_item</code>。</p>
<p>設計好交易類別的原則：</p>
<ul><li><b>描述「做什麼」，不描述「怎麼做」</b>：放位址、資料、讀寫方向、burst 長度，不放 psel/penable 這種訊號時序。時序是 driver 的責任。這樣同一個 sequence 才能用在不同版本的 driver 上。</li>
<li><b>欄位分類</b>：
  <ul><li>請求欄位（rand）：addr、data、write。</li>
  <li>回應欄位（非 rand）：rdata、slverr，由 driver 或 monitor 填入。</li>
  <li>控制欄位（rand，但不參與比較）：送出前的延遲 cycle、是否插入 idle。</li></ul></li>
<li><b>合理的預設約束</b>：只限制協定規定的合法範圍（例如位址對齊），其餘交給 test/sequence 的 inline constraint。必要時用 <code>soft</code>。</li>
<li>實作 <code>convert2string()</code>、<code>do_copy()</code>、<code>do_compare()</code>（或 field 巨集）。</li></ul>
<p><code>uvm_sequence_item</code> 額外提供 sequence 相關的資訊：<code>get_transaction_id()</code>、<code>set_id_info()</code>（讓 response 對應到 request）、<code>get_sequencer()</code>、<code>get_parent_sequence()</code>。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

typedef enum bit { APB_READ = 0, APB_WRITE = 1 } apb_dir_e;

class apb_item extends uvm_sequence_item;
  §uvm_object_utils(apb_item)

  // ---- 請求（由 sequence 隨機產生）----
  rand apb_dir_e    dir;
  rand bit [31:0]   addr;
  rand bit [31:0]   wdata;
  rand bit [3:0]    pstrb;
  // ---- 控制（影響時序，不參與比較）----
  rand int unsigned idle_cycles;
  // ---- 回應（由 driver / monitor 填入）----
  bit [31:0]        rdata;
  bit               slverr;
  int unsigned      wait_states;

  constraint c_align  { addr[1:0] == 2'b00; }                    // 協定：位址 4-byte 對齊
  constraint c_strb   { dir == APB_READ -> pstrb == 4'h0;
                        dir == APB_WRITE -> pstrb != 4'h0; }
  constraint c_idle   { soft idle_cycles dist { 0 := 70, [1:3] := 25, [4:10] := 5 }; }

  function new(string name = "apb_item"); super.new(name); endfunction

  virtual function string convert2string();
    if (dir == APB_WRITE)
      return $sformatf("WR addr=%08h wdata=%08h strb=%b%s", addr, wdata, pstrb, slverr ? " ERR" : "");
    return $sformatf("RD addr=%08h rdata=%08h%s", addr, rdata, slverr ? " ERR" : "");
  endfunction

  virtual function void do_copy(uvm_object rhs);
    apb_item r; $cast(r, rhs); super.do_copy(rhs);
    dir = r.dir; addr = r.addr; wdata = r.wdata; pstrb = r.pstrb; idle_cycles = r.idle_cycles;
    rdata = r.rdata; slverr = r.slverr; wait_states = r.wait_states;
  endfunction

  virtual function bit do_compare(uvm_object rhs, uvm_comparer comparer);
    apb_item r; if (!$cast(r, rhs)) return 0;
    // 不比較 idle_cycles / wait_states：它們是時序，不是功能
    return super.do_compare(rhs, comparer) && dir == r.dir && addr == r.addr && slverr == r.slverr &&
           (dir == APB_WRITE ? (wdata == r.wdata && pstrb == r.pstrb) : rdata == r.rdata);
  endfunction
endclass`},

{ t: 'Sequence 基礎：body()', en: 'Sequence Basics',
h: `<p><b>Sequence</b>（<code>uvm_sequence#(REQ, RSP)</code>）是「產生一連串交易的程式」。它是 <b>uvm_object</b>（不是 component），所以可以隨時建立、隨機化、組合。核心是 <code>task body()</code>：sequence 被啟動後，UVM 會呼叫它的 body。</p>
<p>一個 sequence 的生命週期：</p>
<ol><li>test（或另一個 sequence）建立它：<code>seq = my_seq::type_id::create("seq");</code></li>
<li>（可選）隨機化或設定參數：<code>seq.randomize() with { num == 20; }</code></li>
<li>在某個 sequencer 上啟動：<code>seq.start(env.agt.sqr);</code>——這是一個 task，會等 body 執行完才回來。</li>
<li>body 裡面一筆一筆把交易交給 sequencer → driver（明天的 start_item/finish_item）。</li></ol>
<p>sequence 自己也可以有 rand 欄位和 constraint，這讓「測試情境」可以被隨機化：例如 <code>rand int num_pkts; rand bit [31:0] base_addr;</code>。</p>
<p>sequence 內建的成員：<code>req</code> 和 <code>rsp</code>（REQ/RSP 型別的 handle）、<code>m_sequencer</code>（目前執行的 sequencer）、<code>get_full_name()</code>（sequencer 路徑 + sequence 名稱，可用於 config_db 查詢）。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

// （apb_item 如第 36 天）
class apb_write_read_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(apb_write_read_seq)

  rand int unsigned num_pairs;
  rand bit [31:0]   base_addr;
  constraint c_num  { num_pairs inside {[1:20]}; }
  constraint c_base { base_addr[11:0] == 0; base_addr < 32'h0001_0000; }

  function new(string name = "apb_write_read_seq"); super.new(name); endfunction

  virtual task body();
    bit [31:0] wdata_q[$];
    §uvm_info(get_type_name(), $sformatf("開始：%0d 組寫讀，base=%08h，在 %s 上執行",
              num_pairs, base_addr, m_sequencer.get_full_name()), UVM_MEDIUM)

    // 先全部寫
    for (int i = 0; i < num_pairs; i++) begin
      req = apb_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { dir == APB_WRITE; addr == base_addr + 4 * i; pstrb == 4'hF; })
        §uvm_error("RAND", "randomize 失敗")
      finish_item(req);
      wdata_q.push_back(req.wdata);
    end
    // 再全部讀回（比對交給 scoreboard，這裡只是示範也可以在 sequence 裡檢查）
    for (int i = 0; i < num_pairs; i++) begin
      req = apb_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { dir == APB_READ; addr == base_addr + 4 * i; })
        §uvm_error("RAND", "randomize 失敗")
      finish_item(req);
      if (req.rdata !== wdata_q[i])          // driver 把讀回值寫在同一個物件裡
        §uvm_error("SEQ", $sformatf("addr %08h：寫 %08h 讀 %08h", req.addr, wdata_q[i], req.rdata))
    end
  endtask
endclass

// 在 test 裡使用：
//   apb_write_read_seq s = apb_write_read_seq::type_id::create("s");
//   phase.raise_objection(this);
//   if (!s.randomize() with { num_pairs == 8; }) §uvm_fatal("RAND", "")
//   s.start(env.agt.sqr);
//   phase.drop_objection(this);`},

{ t: 'start_item / finish_item：交易的握手過程', en: 'start_item & finish_item',
h: `<p>sequence 送出一筆交易的標準四步驟，背後是 sequence、sequencer、driver 三方的握手：</p>
<ol><li><code>req = item::type_id::create("req");</code>：建立交易。</li>
<li><code>start_item(req);</code>：向 sequencer <b>申請送出權</b>。如果 sequencer 上有多個 sequence 在競爭，這裡會等仲裁（arbitration）；當 driver 呼叫 <code>get_next_item()</code> 而且輪到你時才返回。</li>
<li><code>req.randomize()</code> 或手動設定欄位：<b>在 start_item 之後才隨機化</b>，稱為「late randomization」。好處是可以依據「當下」的狀態決定內容（例如 DUT 目前 FIFO 的使用量）。</li>
<li><code>finish_item(req);</code>：把交易交給 driver，然後<b>等待 driver 呼叫 <code>item_done()</code></b> 才返回。</li></ol>
<p>driver 端對應的是：</p>
<ul><li><code>seq_item_port.get_next_item(req);</code>（阻塞，等到有交易）</li>
<li>驅動訊號……</li>
<li><code>seq_item_port.item_done();</code>（解除 finish_item 的等待）</li></ul>
<p>因為 finish_item 會等 item_done，如果 driver 在 item_done 之前把讀回的資料填進 <code>req.rdata</code>，sequence 在 finish_item 返回後就能直接讀到——這是最簡單的回傳資料方式（第 42 天有更正式的 response 機制）。</p>
<div class="uv-warn">如果 driver 忘記呼叫 <code>item_done()</code>，sequence 會永遠卡在 finish_item，模擬直到 timeout 才結束。這是最常見的「掛住」原因之一。</div>`,
c: String.raw`// 同時看 sequence 端和 driver 端，標出時間順序 ①~⑥
class handshake_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(handshake_seq)
  function new(string name = "handshake_seq"); super.new(name); endfunction
  task body();
    req = apb_item::type_id::create("req");
    §uvm_info("SEQ", "① start_item：申請送出權", UVM_LOW)
    start_item(req);                                 // 等到 ③ driver 要資料時才返回
    §uvm_info("SEQ", "④ 取得送出權，現在才隨機化（late randomization）", UVM_LOW)
    if (!req.randomize() with { dir == APB_READ; }) §uvm_error("RAND", "")
    finish_item(req);                                // 交出去，等 ⑥ item_done
    §uvm_info("SEQ", $sformatf("⑦ finish_item 返回，讀到 rdata=%08h", req.rdata), UVM_LOW)
  endtask
endclass

class handshake_driver extends uvm_driver #(apb_item);
  §uvm_component_utils(handshake_driver)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task run_phase(uvm_phase phase);
    forever begin
      §uvm_info("DRV", "③ get_next_item：等交易", UVM_LOW)
      seq_item_port.get_next_item(req);              // 等 finish_item 把東西交過來
      §uvm_info("DRV", $sformatf("⑤ 收到 %s，開始驅動", req.convert2string()), UVM_LOW)
      #30;                                           // （這裡是真正驅動 interface 的程式）
      req.rdata = 32'hCAFE_0001;                     // 把回應填回同一個物件
      §uvm_info("DRV", "⑥ item_done", UVM_LOW)
      seq_item_port.item_done();
    end
  endtask
endclass
// ② 在 sequencer 內部：仲裁，決定哪個 sequence 的 start_item 可以通過`},

{ t: 'uvm_do 巨集家族（以及為什麼少用）', en: 'The uvm_do Macros',
h: `<p>早期的 UVM 範例很常看到 <code>§uvm_do(req)</code>，它把 create、start_item、randomize、finish_item 四步驟包成一行：</p>
<ul><li><code>§uvm_do(item)</code>：建立 + 隨機 + 送出。</li>
<li><code>§uvm_do_with(item, { addr == 0; })</code>：加 inline constraint。</li>
<li><code>§uvm_do_on(item, sqr)</code>：指定在某個 sequencer 上（常用於 virtual sequence 啟動子 sequence）。</li>
<li><code>§uvm_do_pri</code>、<code>§uvm_do_on_pri_with</code>……各種組合。</li>
<li>也可以 do 一個 sequence：<code>§uvm_do(sub_seq)</code> 會建立並啟動子 sequence。</li>
<li><code>§uvm_create(item)</code> + <code>§uvm_send(item)</code>：分開建立與送出（不隨機）；<code>§uvm_rand_send</code>、<code>§uvm_rand_send_with</code>。</li></ul>
<p>為什麼現在多數公司的規範<b>建議不用</b>？</p>
<ul><li>巨集隱藏了細節，randomize 失敗時只會給一個 warning，容易漏掉。</li>
<li>很難在 start_item 和 finish_item 之間插入自己的邏輯。</li>
<li>名稱組合太多，新人不容易看懂，除錯時也看不到展開後的程式。</li>
<li>UVM 1.2 / IEEE 版本調整過部分巨集的行為，跨版本可能有差異。</li></ul>
<p>結論：看得懂舊程式碼的巨集即可，自己寫新程式時明確寫出 start_item/finish_item。</p>`,
c: String.raw`class macro_style_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(macro_style_seq)
  function new(string name = "macro_style_seq"); super.new(name); endfunction
  task body();
    // 巨集寫法：一行搞定
    §uvm_do_with(req, { dir == APB_WRITE; addr == 32'h10; })
  endtask
endclass

class explicit_style_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(explicit_style_seq)
  function new(string name = "explicit_style_seq"); super.new(name); endfunction
  task body();
    // 等效的明確寫法（推薦）：每一步都看得見、可以插入邏輯
    req = apb_item::type_id::create("req");
    start_item(req);
    if (!req.randomize() with { dir == APB_WRITE; addr == 32'h10; })
      §uvm_fatal("RAND", "randomize 失敗")        // 失敗時明確處理
    §uvm_info("SEQ", {"送出 ", req.convert2string()}, UVM_HIGH)
    finish_item(req);
  endtask
endclass

// 啟動子 sequence 的對照
class parent_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(parent_seq)
  function new(string name = "parent_seq"); super.new(name); endfunction
  task body();
    explicit_style_seq s;
    // 巨集：§uvm_do(s)
    // 明確寫法：
    s = explicit_style_seq::type_id::create("s");
    if (!s.randomize()) §uvm_fatal("RAND", "")
    s.start(m_sequencer, this);                    // 第二個參數：parent sequence
  endtask
endclass`},

{ t: 'Sequencer：交易的交通指揮', en: 'The Sequencer',
h: `<p><b>Sequencer</b>（<code>uvm_sequencer#(REQ, RSP)</code>）是 sequence 和 driver 之間的中介 component。它的工作：</p>
<ul><li>接收一個或多個 sequence 的請求（start_item）。</li>
<li>依<b>仲裁規則</b>決定下一筆交易由誰送出（第 50 天）。</li>
<li>透過 <code>seq_item_export</code> 讓 driver 用 <code>get_next_item()</code> 拿交易；把 driver 回傳的 response 送回對應的 sequence。</li></ul>
<p>大部分情況<b>直接用 <code>uvm_sequencer#(my_item)</code> 就好</b>，不需要寫子類別，甚至可以用 typedef：<code>typedef uvm_sequencer#(apb_item) apb_sequencer;</code>。</p>
<p>什麼時候需要自己寫 sequencer 子類別？當 sequence 需要存取「環境資訊」時，例如 config 物件、RAL 模型、或其他 sequencer 的 handle。sequence 可以透過 <code>p_sequencer</code>（第 49 天）取得自己的 sequencer 並讀取這些成員。不過現代做法更推薦讓 sequence 自己從 config_db 取得需要的東西，以減少 sequence 與特定 sequencer 的耦合。</p>
<p>其他功能：<code>uvm_sequencer</code> 有 <code>default_sequence</code> 機制，可以用 config_db 指定某個 phase 自動啟動的 sequence：<code>uvm_config_db#(uvm_object_wrapper)::set(this, "env.agt.sqr.main_phase", "default_sequence", my_seq::type_id::get());</code>。這在舊程式碼常見，現在多改為由 test 明確呼叫 start()。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

// 1) 最常見：直接 typedef
typedef uvm_sequencer #(apb_item) apb_sequencer;

// 2) 需要攜帶環境資訊時，寫子類別
class apb_cfg_sequencer extends uvm_sequencer #(apb_item);
  §uvm_component_utils(apb_cfg_sequencer)
  apb_agent_cfg cfg;                                  // 讓 sequence 可以讀設定
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db#(apb_agent_cfg)::get(this, "", "cfg", cfg))
      §uvm_warning("CFG", "sequencer 沒有拿到 cfg")
  endfunction
endclass

// 3) default_sequence：讓 sequencer 在 main_phase 自動跑某個 sequence（舊式寫法）
class auto_seq_test extends uvm_test;
  §uvm_component_utils(auto_seq_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    uvm_config_db#(uvm_object_wrapper)::set(this, "env.agt.sqr.main_phase",
                                            "default_sequence", apb_write_read_seq::type_id::get());
    // ……建立 env
  endfunction
endclass

// 4) 在 test 中查看 sequencer 上目前有哪些 sequence（除錯）
//    env.agt.sqr.print();
//    if (env.agt.sqr.has_do_available()) §uvm_info("SQR", "有 sequence 等著送", UVM_LOW)`}
);
// ================= 100 天學 UVM：第 41–60 天（driver / monitor / agent / sequence 進階 → TLM） =================
window.UVM_D = window.UVM_D || [];
window.UVM_D.push(
{ t: 'Driver：get_next_item / item_done 與 reset 處理', en: 'Writing a Driver',
h: `<p><b>Driver</b> 把抽象的交易轉成接腳上的訊號時序，是 testbench 中唯一「主動驅動 DUT 輸入」的元件。它繼承 <code>uvm_driver#(REQ, RSP)</code>，內建 <code>seq_item_port</code>、<code>req</code>、<code>rsp</code>。</p>
<p>標準的 run_phase 架構：</p>
<ol><li>先把所有輸出設成閒置值（避免一開始是 X）。</li>
<li>等 reset 解除。</li>
<li><code>forever</code>：<code>get_next_item(req)</code> → 驅動 → <code>item_done()</code>。</li></ol>
<p>實務上必須處理<b>執行中的 reset</b>：如果 DUT 在傳輸途中被 reset，driver 應該立即中止、把訊號回到閒置、並結束目前的交易（仍要呼叫 item_done，否則 sequence 會卡住）。常見寫法是用 <code>fork ... join_any</code> 讓「驅動交易」和「偵測 reset」賽跑，誰先完成就 <code>disable fork</code> 另一個。</p>
<p>其他 driver 撰寫要點：</p>
<ul><li>只透過 clocking block 驅動，等待用 <code>@(vif.cb)</code>。</li>
<li>把協定拆成小 task（<code>drive_setup()</code>、<code>drive_access()</code>），容易閱讀和覆寫。</li>
<li>driver 不做功能檢查（那是 monitor/scoreboard 的事），但可以檢查協定是否被違反（例如 pready 太久沒回應就報錯）。</li>
<li><code>try_next_item(req)</code> 是非阻塞版本：沒有交易時立即回傳 null，可以用來在空檔驅動 idle。</li></ul>`,
c: String.raw`class apb_driver extends uvm_driver #(apb_item);
  §uvm_component_utils(apb_driver)
  virtual apb_if vif;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    if (!uvm_config_db#(virtual apb_if)::get(this, "", "vif", vif)) §uvm_fatal("VIF", "no vif")
  endfunction

  task run_phase(uvm_phase phase);
    forever begin
      drive_idle();
      @(posedge vif.presetn);                       // 等 reset 解除
      fork
        main_loop();
        @(negedge vif.presetn);                     // 執行中又被 reset
      join_any
      disable fork;
      §uvm_info("DRV", "偵測到 reset，回到閒置狀態", UVM_MEDIUM)
      if (req != null) begin                        // 還在處理中的交易也要結束
        req.slverr = 1;
        seq_item_port.item_done();
        req = null;
      end
    end
  endtask

  task main_loop();
    forever begin
      seq_item_port.get_next_item(req);
      repeat (req.idle_cycles) @(vif.drv_cb);
      drive_transfer(req);
      seq_item_port.item_done();
      req = null;
    end
  endtask

  task drive_transfer(apb_item t);
    // SETUP phase
    vif.drv_cb.psel    <= 1;
    vif.drv_cb.penable <= 0;
    vif.drv_cb.pwrite  <= (t.dir == APB_WRITE);
    vif.drv_cb.paddr   <= t.addr;
    vif.drv_cb.pwdata  <= t.wdata;
    @(vif.drv_cb);
    // ACCESS phase
    vif.drv_cb.penable <= 1;
    @(vif.drv_cb);
    t.wait_states = 0;
    while (vif.drv_cb.pready !== 1) begin
      @(vif.drv_cb);
      if (++t.wait_states > 100) §uvm_error("DRV", "PREADY 超過 100 個 cycle 沒回應")
    end
    t.rdata  = vif.drv_cb.prdata;
    t.slverr = vif.drv_cb.pslverr;
    vif.drv_cb.psel    <= 0;
    vif.drv_cb.penable <= 0;
  endtask

  task drive_idle();
    vif.drv_cb.psel <= 0; vif.drv_cb.penable <= 0;
    vif.drv_cb.paddr <= '0; vif.drv_cb.pwdata <= '0; vif.drv_cb.pwrite <= 0;
  endtask
endclass`},

{ t: 'Driver 的回應：put_response 與 get_response', en: 'Responses',
h: `<p>昨天的 driver 把讀回值寫在同一個 req 物件裡（sequence 在 finish_item 後讀取）。這在簡單情況可行，但有些協定需要<b>正式的 response 物件</b>：</p>
<ul><li>回應和請求型別不同（<code>uvm_driver#(REQ, RSP)</code> 的 RSP 是另一個類別）。</li>
<li>管線化協定：driver 收下請求後立刻 item_done，回應晚很多才到。</li>
<li>一個請求對應多個回應。</li></ul>
<p>流程：</p>
<ol><li>driver 建立 rsp，呼叫 <code>rsp.set_id_info(req)</code>——<b>這步非常重要</b>，它把 sequence ID 和 transaction ID 複製過去，sequencer 才知道要送回哪個 sequence。</li>
<li>driver 呼叫 <code>seq_item_port.item_done(rsp)</code>，或在之後任何時間用 <code>seq_item_port.put_response(rsp)</code>（或 <code>rsp_port.write(rsp)</code>）。</li>
<li>sequence 用 <code>get_response(rsp)</code> 取得（阻塞，可以指定 transaction_id）。</li></ol>
<div class="uv-warn">sequencer 預設為每個 sequence 保存最多 8 筆尚未取走的 response，超過會報 「Response queue overflow」錯誤。如果你的 driver 會送 response，sequence 就一定要 get_response，或改用 response handler（第 53 天），或呼叫 <code>set_response_queue_error_report_disabled(1)</code>（UVM 1.2）。</div>
<p>另一種 driver 風格是 <code>get()</code> + <code>put()</code>：<code>get(req)</code> 拿到交易的同時就等於 item_done，sequence 的 finish_item 立刻返回，回應之後再用 <code>put(rsp)</code> 送回。</p>`,
c: String.raw`// 請求與回應是不同型別
class mem_req extends uvm_sequence_item;
  §uvm_object_utils(mem_req)
  rand bit [31:0] addr;
  rand bit [3:0]  len;
  function new(string name = "mem_req"); super.new(name); endfunction
endclass

class mem_rsp extends uvm_sequence_item;
  §uvm_object_utils(mem_rsp)
  bit [31:0] data[$];
  bit        err;
  function new(string name = "mem_rsp"); super.new(name); endfunction
endclass

class mem_driver extends uvm_driver #(mem_req, mem_rsp);
  §uvm_component_utils(mem_driver)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task run_phase(uvm_phase phase);
    forever begin
      seq_item_port.get(req);                       // get = get_next_item + item_done（sequence 立刻繼續）
      fork
        automatic mem_req r = req;                  // 管線化：每個請求在背景完成
        begin
          mem_rsp p = mem_rsp::type_id::create("p");
          p.set_id_info(r);                         // ★ 關鍵：標記這是哪個請求的回應
          #(10 * (r.len + 1));
          for (int i = 0; i <= r.len; i++) p.data.push_back(r.addr + i);
          seq_item_port.put(p);                     // = put_response
        end
      join_none
    end
  endtask
endclass

class mem_read_seq extends uvm_sequence #(mem_req, mem_rsp);
  §uvm_object_utils(mem_read_seq)
  function new(string name = "mem_read_seq"); super.new(name); endfunction
  task body();
    int ids[$];
    repeat (3) begin                                // 連續送出 3 個請求（不等回應）
      req = mem_req::type_id::create("req");
      start_item(req);
      void'(req.randomize() with { len < 4; });
      finish_item(req);
      ids.push_back(req.get_transaction_id());
    end
    foreach (ids[i]) begin                          // 依 transaction id 取回對應的回應
      get_response(rsp, ids[i]);
      §uvm_info("SEQ", $sformatf("txn %0d 回應 %0d 筆資料", ids[i], rsp.data.size()), UVM_LOW)
    end
  endtask
endclass`},

{ t: 'Driver 時序細節：clocking、pipeline 與 back-to-back', en: 'Driver Timing',
h: `<p>driver 的時序寫錯，會造成「DUT 沒問題但測試失敗」或更糟的「DUT 有問題但沒測出來」。重點整理：</p>
<ul><li><b>不要在 get_next_item 和第一個 clock 之間浪費 cycle</b>：協定允許 back-to-back 傳輸時，driver 要能在上一筆結束的同一個 cycle 開始下一筆，否則永遠測不到最高吞吐量的情況。技巧是先 <code>get_next_item</code> 再等 clock，而不是先等 clock 再 get。</li>
<li><b>閒置週期由交易控制</b>：交易裡放 <code>idle_cycles</code>（或 delay）欄位，讓 sequence 決定流量密度；driver 不要寫死固定延遲。</li>
<li><b>管線化協定（AXI、AHB）</b>：位址階段和資料階段重疊。常見做法是拆成兩個平行的執行緒（address thread、data thread），中間用佇列或 mailbox 傳遞交易。</li>
<li><b>不確定的回應時間</b>：用 <code>while</code> 迴圈等 ready，不要用 <code>wait()</code>（wait 不會對齊 clock，且無法加逾時）。</li>
<li><b>驅動 X 測試</b>：協定允許「don't care」的訊號，可以故意驅動隨機值或 X，確認 DUT 沒有偷用它們。</li></ul>
<p>右邊的範例是 valid/ready 握手的 driver，支援 back-to-back 與 ready 背壓（backpressure）。</p>`,
c: String.raw`// valid/ready 串流協定（類似 AXI-Stream）
interface stream_if (input logic clk, input logic rst_n);
  logic valid, ready, last;
  logic [31:0] data;
  clocking cb @(posedge clk);
    default input #1step output #1;
    output valid, data, last;
    input  ready;
  endclocking
endinterface

class stream_driver extends uvm_driver #(stream_item);   // stream_item: rand data[$], rand gap
  §uvm_component_utils(stream_driver)
  virtual stream_if vif;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  task run_phase(uvm_phase phase);
    vif.cb.valid <= 0;
    @(posedge vif.rst_n);
    forever begin
      seq_item_port.get_next_item(req);          // 先拿交易……
      repeat (req.gap) begin                     // 交易決定的閒置 cycle
        @(vif.cb); vif.cb.valid <= 0;
      end
      foreach (req.data[i]) begin
        vif.cb.valid <= 1;                       // 放上這個 beat
        vif.cb.data  <= req.data[i];
        vif.cb.last  <= (i == req.data.size() - 1);
        @(vif.cb);                               // 這個邊緣：若 ready=1 就算傳出
        while (vif.cb.ready !== 1'b1) @(vif.cb); // 背壓：ready=0 時保持資料不變
      end                                        // 迴圈直接接下一個 beat → 每個 cycle 一個 beat
      vif.cb.valid <= 0;
      vif.cb.last  <= 0;
      seq_item_port.item_done();                 // 下一筆 gap=0 時會在同一個邊緣之後立刻開始（back-to-back）
    end
  endtask
endclass
// 重點：
//  1. 先 get_next_item 再等 clock，item 之間才不會多出空 cycle。
//  2. clocking block 的 input 是在邊緣「之前」取樣（#1step），所以 @(vif.cb) 之後讀到的 ready
//     正好是這個邊緣上 DUT 給的值，和 valid 在同一個 cycle 判斷握手是否成立。`},

{ t: 'Monitor：被動觀察與交易重建', en: 'Writing a Monitor',
h: `<p><b>Monitor</b> 是 testbench 的眼睛：它<b>只讀不寫</b>，從接腳上觀察協定，把訊號重建成交易物件，再透過 <b>analysis port</b> 廣播給所有感興趣的人（scoreboard、coverage、其他 checker）。</p>
<p>為什麼不直接用 driver 送出的交易做比對？因為 driver 送了什麼不等於 DUT 實際收到什麼。monitor 獨立觀察，才能抓到 driver 自己的 bug、interface 接線錯誤，而且 <b>passive agent</b>（只有 monitor）可以用在 DUT 的內部介面或系統層級驗證，那裡根本沒有 driver。</p>
<p>撰寫重點：</p>
<ul><li>每筆交易都 <b>create 新物件</b>再 write，不要重複使用同一個物件（第 10 天的陷阱）。</li>
<li>只用 monitor 專用的 clocking block（全部是 input）取樣。</li>
<li>取樣時檢查 X/Z：<code>if ($isunknown(vif.mon_cb.paddr)) §uvm_error(...)</code>。</li>
<li>monitor 是做<b>協定檢查</b>的好地方（例如 APB 的 penable 必須在 psel 之後一個 cycle），但功能正確性的檢查交給 scoreboard。</li>
<li>可以加上時間戳記（交易開始、結束時間），方便延遲分析。</li>
<li>coverage 開關、檢查開關透過 config 控制。</li></ul>`,
c: String.raw`class apb_monitor extends uvm_monitor;
  §uvm_component_utils(apb_monitor)
  virtual apb_if                 vif;
  uvm_analysis_port #(apb_item)  ap;
  bit                            checks_enable = 1;
  int unsigned                   num_seen;

  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    ap = new("ap", this);
    if (!uvm_config_db#(virtual apb_if)::get(this, "", "vif", vif)) §uvm_fatal("VIF", "no vif")
    void'(uvm_config_db#(bit)::get(this, "", "checks_enable", checks_enable));
  endfunction

  task run_phase(uvm_phase phase);
    @(posedge vif.presetn);
    forever begin
      apb_item t;
      // 等到 SETUP：psel=1、penable=0
      do @(vif.mon_cb); while (!(vif.mon_cb.psel && !vif.mon_cb.penable));
      t = apb_item::type_id::create("t");            // ★ 每筆新物件
      t.dir   = vif.mon_cb.pwrite ? APB_WRITE : APB_READ;
      t.addr  = vif.mon_cb.paddr;
      t.wdata = vif.mon_cb.pwdata;
      if (checks_enable && $isunknown({vif.mon_cb.paddr, vif.mon_cb.pwrite}))
        §uvm_error("PROTO", "SETUP 時 paddr/pwrite 有 X")
      // 下一個 cycle 必須進入 ACCESS
      @(vif.mon_cb);
      if (checks_enable && !vif.mon_cb.penable)
        §uvm_error("PROTO", "SETUP 之後沒有進入 ACCESS")
      // 等 pready
      while (!vif.mon_cb.pready) begin
        @(vif.mon_cb); t.wait_states++;
      end
      t.rdata  = vif.mon_cb.prdata;
      t.slverr = vif.mon_cb.pslverr;
      num_seen++;
      §uvm_info("MON", t.convert2string(), UVM_HIGH)
      ap.write(t);                                   // 廣播給所有訂閱者
    end
  endtask

  function void report_phase(uvm_phase phase);
    §uvm_info("MON", $sformatf("總共觀察到 %0d 筆 APB 傳輸", num_seen), UVM_LOW)
  endfunction
endclass`},

{ t: 'Agent：active 與 passive', en: 'Building an Agent',
h: `<p><b>Agent</b> 把同一個協定介面的 sequencer、driver、monitor（和選擇性的 coverage collector）打包成一個可重用的單位。一個 APB agent 寫好後，任何有 APB 介面的 DUT 都能直接拿來用。</p>
<p>兩種模式（<code>uvm_active_passive_enum</code>）：</p>
<ul><li><b>UVM_ACTIVE</b>：建立 sequencer + driver + monitor，會主動驅動 DUT。用在 DUT 的輸入端。</li>
<li><b>UVM_PASSIVE</b>：只建立 monitor，用在 DUT 的輸出端、晶片內部的匯流排、或子系統整合到系統層級時（原本的 active agent 改成 passive，由真正的上游電路驅動）。</li></ul>
<p><code>uvm_agent</code> 內建 <code>is_active</code> 欄位與 <code>get_is_active()</code>，會在 build 時自動從 config_db 讀取名為 <code>"is_active"</code> 的設定；使用 config object 時，也可以改成讀 <code>cfg.is_active</code>。</p>
<p>好的 agent 設計：</p>
<ul><li>對外只露出必要的東西：<code>sqr</code>（讓 test 啟動 sequence）、<code>ap</code>（把 monitor 的 analysis port 往上轉出去，env 不用知道內部有 monitor）。</li>
<li>agent 自己從 config 取得 vif，再傳給 driver 和 monitor（或讓它們自己 get）。</li>
<li>所有可調整的行為都放在 agent config 裡。</li></ul>`,
c: String.raw`class apb_agent extends uvm_agent;
  §uvm_component_utils(apb_agent)

  apb_agent_cfg                 cfg;
  uvm_sequencer #(apb_item)     sqr;
  apb_driver                    drv;
  apb_monitor                   mon;
  apb_coverage                  cov;
  uvm_analysis_port #(apb_item) ap;          // 往上轉出 monitor 的資料

  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db#(apb_agent_cfg)::get(this, "", "cfg", cfg)) §uvm_fatal("CFG", "no cfg")
    is_active = cfg.is_active;                // 以 config object 為準

    // 把 vif 交給子元件（子元件在之後的 build 中 get）
    uvm_config_db#(virtual apb_if)::set(this, "*", "vif", cfg.vif);

    mon = apb_monitor::type_id::create("mon", this);
    if (cfg.has_coverage) cov = apb_coverage::type_id::create("cov", this);
    if (get_is_active() == UVM_ACTIVE) begin
      sqr = uvm_sequencer#(apb_item)::type_id::create("sqr", this);
      drv = apb_driver::type_id::create("drv", this);
    end
  endfunction

  function void connect_phase(uvm_phase phase);
    ap = mon.ap;                              // 直接共用 monitor 的 port handle
    if (cfg.has_coverage) mon.ap.connect(cov.analysis_export);
    if (get_is_active() == UVM_ACTIVE)
      drv.seq_item_port.connect(sqr.seq_item_export);
  endfunction
endclass

// env 裡使用：
//   apb_agent  in_agt, out_agt;
//   in_cfg.is_active  = UVM_ACTIVE;    // 驅動 DUT 的輸入
//   out_cfg.is_active = UVM_PASSIVE;   // 只觀察 DUT 的輸出
//   in_agt.ap.connect(sb.in_export);
//   out_agt.ap.connect(sb.out_export);`},

{ t: 'sequence.start() 的參數與優先權', en: 'Starting Sequences',
h: `<p><code>start()</code> 的完整原型：</p>
<p><code>virtual task start(uvm_sequencer_base sequencer, uvm_sequence_base parent_sequence = null, int this_priority = -1, bit call_pre_post = 1);</code></p>
<ul><li><b>sequencer</b>：在哪個 sequencer 上執行。virtual sequence 可以傳 null（它不需要真的送交易）。</li>
<li><b>parent_sequence</b>：在 sequence 裡啟動子 sequence 時傳 <code>this</code>。子 sequence 會繼承 parent 的一些屬性（例如 priority、lock 狀態），也讓 <code>get_full_name()</code> 形成完整的階層。</li>
<li><b>this_priority</b>：仲裁優先權（-1 表示沿用 parent 或預設 100）。只有在 sequencer 的仲裁模式是 <code>UVM_SEQ_ARB_STRICT_*</code> 或 <code>WEIGHTED</code> 時才有意義。</li>
<li><b>call_pre_post</b>：是否呼叫 <code>pre_body()</code> / <code>post_body()</code>（第 51 天）。</li></ul>
<p>平行啟動多個 sequence：用 <code>fork ... join</code>，每個 sequence 在同一個或不同的 sequencer 上跑。同一個 sequencer 上的多個 sequence 會依仲裁規則交錯送出交易。</p>
<p>注意：<b>同一個 sequence 物件不能同時 start 兩次</b>。要平行跑同類型的 sequence，就 create 多個物件。sequence 跑完之後可以再 start 一次（重複使用），但通常直接建新的比較清楚。</p>`,
c: String.raw`class traffic_test extends base_test;
  §uvm_component_utils(traffic_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  task run_main(uvm_phase phase);
    apb_rand_seq bg[3];
    apb_write_read_seq urgent;

    // 讓優先權生效
    env.agt.sqr.set_arbitration(UVM_SEQ_ARB_STRICT_FIFO);

    foreach (bg[i]) begin
      bg[i] = apb_rand_seq::type_id::create($sformatf("bg%0d", i));
      void'(bg[i].randomize() with { num_pkts == 20; });
    end
    urgent = apb_write_read_seq::type_id::create("urgent");
    void'(urgent.randomize() with { num_pairs == 4; });

    fork
      bg[0].start(env.agt.sqr, null, 100);           // 一般優先權
      bg[1].start(env.agt.sqr, null, 100);
      bg[2].start(env.agt.sqr, null, 100);
      begin
        #500ns;
        urgent.start(env.agt.sqr, null, 500);        // 中途插入的高優先權流量，會先被送出
      end
    join
  endtask
endclass

// 子 sequence 的啟動（在 sequence 的 body 裡）：
//   sub.start(m_sequencer, this);                    // parent = this
//   sub.start(m_sequencer, this, get_priority() + 10);`},

{ t: '巢狀 sequence 與 sequence library', en: 'Nested Sequences & Libraries',
h: `<p>sequence 最大的威力在於<b>組合</b>：寫好一批小而單一用途的 sequence（寫一筆、讀一筆、burst 寫、初始化流程……），再用更高層的 sequence 把它們組成複雜情境。就像寫函式一樣：</p>
<ul><li>底層：<code>apb_write_seq</code>（參數：addr、data）、<code>apb_read_seq</code>（回傳 data）。</li>
<li>中層：<code>dma_config_seq</code>：連續寫 5 個暫存器啟動 DMA。</li>
<li>高層：<code>dma_stress_seq</code>：隨機設定 DMA 參數、啟動、輪詢狀態、重複 N 次。</li></ul>
<p>在 body 裡啟動子 sequence 時，把 <code>this</code> 當 parent 傳入，並可以先設定或隨機化子 sequence 的欄位。</p>
<p><b>uvm_sequence_library</b> 是一種特殊的 sequence，它裡面登錄了很多 sequence 類型，執行時依模式挑選：</p>
<ul><li><code>UVM_SEQ_LIB_RAND</code>：隨機挑（可重複）。</li>
<li><code>UVM_SEQ_LIB_RANDC</code>：輪完才重複。</li>
<li><code>UVM_SEQ_LIB_ITEM</code>：直接送隨機 item。</li>
<li><code>UVM_SEQ_LIB_USER</code>：覆寫 <code>select_sequence()</code> 自訂。</li></ul>
<p><code>min_random_count</code> / <code>max_random_count</code> 控制要執行幾個。它適合做「把所有已知情境亂數混在一起」的壓力測試，但實務上很多團隊覺得自己寫一個 random 選擇的 sequence 更直接。</p>`,
c: String.raw`// 底層：單筆寫入
class apb_write_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(apb_write_seq)
  rand bit [31:0] addr, data;
  function new(string name = "apb_write_seq"); super.new(name); endfunction
  task body();
    req = apb_item::type_id::create("req");
    start_item(req);
    if (!req.randomize() with { dir == APB_WRITE; addr == local::addr; wdata == local::data; pstrb == 4'hF; })
      §uvm_fatal("RAND", "")
    finish_item(req);
  endtask
endclass
// （apb_read_seq 類似，完成後把 req.rdata 放在 data 欄位）

// 中層：組合多個寫入
class dma_config_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(dma_config_seq)
  rand bit [31:0] src, dst, len;
  constraint c { len inside {[1:1024]}; src[1:0] == 0; dst[1:0] == 0; }
  function new(string name = "dma_config_seq"); super.new(name); endfunction
  task body();
    apb_write_seq w;
    bit [31:0] regs[4][2] = '{'{32'h00, src}, '{32'h04, dst}, '{32'h08, len}, '{32'h0C, 32'h1}};
    foreach (regs[i]) begin
      w = apb_write_seq::type_id::create($sformatf("w%0d", i));
      w.addr = regs[i][0]; w.data = regs[i][1];      // 不呼叫 randomize，直接指定 rand 欄位
      w.start(m_sequencer, this);                    // ★ parent = this
    end
  endtask
endclass

// sequence library
class apb_seq_lib extends uvm_sequence_library #(apb_item);
  §uvm_object_utils(apb_seq_lib)
  §uvm_sequence_library_utils(apb_seq_lib)
  function new(string name = "apb_seq_lib");
    super.new(name);
    add_sequence(apb_write_seq::get_type());       // 也可以在各 sequence 裡用 §uvm_add_to_seq_lib 登錄
    add_sequence(dma_config_seq::get_type());
    init_sequence_library();
  endfunction
endclass

// 使用：
//   apb_seq_lib lib = apb_seq_lib::type_id::create("lib");
//   lib.selection_mode   = UVM_SEQ_LIB_RANDC;
//   lib.min_random_count = 20;  lib.max_random_count = 50;
//   void'(lib.randomize());
//   lib.start(env.agt.sqr);`},

{ t: 'Virtual sequence 與 virtual sequencer', en: 'Virtual Sequences',
h: `<p>一個 DUT 通常有好幾個介面（例如 APB 設定埠 + AXI 資料埠 + 中斷線），每個介面一個 agent、一個 sequencer。要協調它們（「先用 APB 設定，再在 AXI 上灌資料，同時隨機丟中斷」），就需要 <b>virtual sequence</b>：</p>
<ul><li>它本身<b>不產生交易</b>，只負責在各個子 sequencer 上啟動子 sequence，並安排先後、平行關係。</li>
<li>它需要拿到各個 agent 的 sequencer handle。</li></ul>
<p>兩種常見做法：</p>
<ol><li><b>virtual sequencer</b>：寫一個 <code>uvm_sequencer</code> 子類別（不連接任何 driver），裡面放各個子 sequencer 的 handle，env 在 connect_phase 設定好。virtual sequence 透過 <code>p_sequencer</code> 取得（明天的內容）。</li>
<li><b>不用 virtual sequencer</b>（現在比較推薦）：virtual sequence 自己宣告 sequencer handle 成員，由 test 在啟動前直接指定，然後用 <code>vseq.start(null)</code> 啟動。少一個元件、少一層耦合。</li></ol>
<p>virtual sequence 是寫系統層級測試的主力，test 裡通常只剩下「建立一個 virtual sequence 並啟動它」。</p>`,
c: String.raw`// 做法 2：不需要 virtual sequencer，handle 由 test 指定
class soc_base_vseq extends uvm_sequence;               // 不帶型別參數：不送 item
  §uvm_object_utils(soc_base_vseq)
  uvm_sequencer #(apb_item) apb_sqr;
  uvm_sequencer #(axi_item) axi_sqr;
  uvm_sequencer #(irq_item) irq_sqr;
  function new(string name = "soc_base_vseq"); super.new(name); endfunction
endclass

class dma_vseq extends soc_base_vseq;
  §uvm_object_utils(dma_vseq)
  rand int unsigned n_xfer;
  constraint c { n_xfer inside {[2:8]}; }
  function new(string name = "dma_vseq"); super.new(name); endfunction

  task body();
    dma_config_seq cfg_s;
    axi_burst_seq  data_s;
    irq_random_seq irq_s;
    repeat (n_xfer) begin
      cfg_s  = dma_config_seq::type_id::create("cfg_s");
      data_s = axi_burst_seq::type_id::create("data_s");
      void'(cfg_s.randomize());
      void'(data_s.randomize() with { len == cfg_s.len; });
      cfg_s.start(apb_sqr, this);                        // 1. 先設定
      fork
        data_s.start(axi_sqr, this);                     // 2. 灌資料……
        begin                                            //    ……同時隨機觸發中斷
          irq_s = irq_random_seq::type_id::create("irq_s");
          irq_s.start(irq_sqr, this);
        end
      join
    end
  endtask
endclass

class dma_test extends base_test;
  §uvm_component_utils(dma_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task run_main(uvm_phase phase);
    dma_vseq v = dma_vseq::type_id::create("v");
    v.apb_sqr = env.apb_agt.sqr;                         // test 負責接線
    v.axi_sqr = env.axi_agt.sqr;
    v.irq_sqr = env.irq_agt.sqr;
    void'(v.randomize());
    v.start(null);                                       // virtual sequence 不需要 sequencer
  endtask
endclass`},

{ t: 'p_sequencer 與 uvm_declare_p_sequencer', en: 'p_sequencer',
h: `<p>每個 sequence 都有 <code>m_sequencer</code>，型別是最基本的 <code>uvm_sequencer_base</code>，所以讀不到你自訂 sequencer 裡的成員（例如 cfg、子 sequencer handle）。</p>
<p><code>§uvm_declare_p_sequencer(my_sequencer)</code> 巨集會在 sequence 裡：</p>
<ul><li>宣告一個 <code>my_sequencer p_sequencer;</code> 成員；</li>
<li>覆寫 <code>m_set_p_sequencer()</code>，在 sequence 啟動時自動 <code>$cast(p_sequencer, m_sequencer)</code>，失敗時報 fatal。</li></ul>
<p>於是在 body 裡就能寫 <code>p_sequencer.cfg.max_len</code> 或 <code>p_sequencer.apb_sqr</code>。這也是第 48 天「做法 1：virtual sequencer」的標準搭配。</p>
<p>優缺點：</p>
<ul><li>優點：sequence 能自動取得環境資訊，test 不用逐一指定 handle。</li>
<li>缺點：sequence 和某個特定 sequencer 類別綁死，<b>不能在別的 sequencer 上執行</b>，降低重用性。</li></ul>
<p>替代方案：在 sequence 的 <code>pre_start()</code> 裡用 <code>uvm_config_db::get(null, get_full_name(), "cfg", cfg)</code> 取得設定（sequence 的 full name 就是 sequencer 路徑加上自己的名稱，所以 config_db 的路徑規則照樣適用）。</p>`,
c: String.raw`// 做法 1：virtual sequencer + p_sequencer
class soc_vsequencer extends uvm_sequencer;
  §uvm_component_utils(soc_vsequencer)
  uvm_sequencer #(apb_item) apb_sqr;
  uvm_sequencer #(axi_item) axi_sqr;
  soc_env_cfg               cfg;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
endclass

class soc_env extends uvm_env;
  §uvm_component_utils(soc_env)
  apb_agent apb_agt; axi_agent axi_agt; soc_vsequencer vsqr;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    apb_agt = apb_agent::type_id::create("apb_agt", this);
    axi_agt = axi_agent::type_id::create("axi_agt", this);
    vsqr    = soc_vsequencer::type_id::create("vsqr", this);
  endfunction
  function void connect_phase(uvm_phase phase);
    vsqr.apb_sqr = apb_agt.sqr;                    // 接上子 sequencer
    vsqr.axi_sqr = axi_agt.sqr;
  endfunction
endclass

class init_vseq extends uvm_sequence;
  §uvm_object_utils(init_vseq)
  §uvm_declare_p_sequencer(soc_vsequencer)         // 宣告 p_sequencer 並自動 $cast
  function new(string name = "init_vseq"); super.new(name); endfunction
  task body();
    apb_write_seq w = apb_write_seq::type_id::create("w");
    void'(w.randomize() with { addr == 32'h0; });
    w.start(p_sequencer.apb_sqr, this);            // 直接拿到子 sequencer
    §uvm_info("VSEQ", $sformatf("cfg.mode = %0d", p_sequencer.cfg.mode), UVM_LOW)
  endtask
endclass
// test：init_vseq s = init_vseq::type_id::create("s"); s.start(env.vsqr);

// 替代方案（不綁 sequencer 型別）：
//   task pre_start();
//     if (!uvm_config_db#(soc_env_cfg)::get(null, get_full_name(), "cfg", cfg))
//       §uvm_fatal("CFG", "sequence 拿不到 cfg")
//   endtask`},

{ t: 'Sequencer 仲裁、lock 與 grab', en: 'Arbitration, lock & grab',
h: `<p>當多個 sequence 同時在一個 sequencer 上要求送出，sequencer 依 <b>仲裁模式</b>（<code>set_arbitration()</code>）決定誰先：</p>
<ul><li><code>UVM_SEQ_ARB_FIFO</code>（預設）：先申請先送，不看優先權。</li>
<li><code>UVM_SEQ_ARB_RANDOM</code>：隨機挑，不看優先權。</li>
<li><code>UVM_SEQ_ARB_STRICT_FIFO</code> / <code>STRICT_RANDOM</code>：最高優先權者先送，同優先權內 FIFO / 隨機。</li>
<li><code>UVM_SEQ_ARB_WEIGHTED</code>：依優先權當權重隨機。</li>
<li><code>UVM_SEQ_ARB_USER</code>：覆寫 sequencer 的 <code>user_priority_arbitration()</code>。</li></ul>
<p>有些操作必須「不被打斷」，例如讀-改-寫（read-modify-write）一個暫存器，中間被別的 sequence 插入寫入就會出錯。這時用：</p>
<ul><li><b>lock()</b>：排隊等待，輪到後取得 sequencer 的獨佔使用權，直到 <code>unlock()</code>。</li>
<li><b>grab()</b>：<b>插隊</b>，下一個仲裁點就立刻取得獨佔權（例如模擬中斷處理）。用 <code>ungrab()</code> 釋放。</li></ul>
<p>獨佔期間只有持有者（及其子 sequence）能送交易。<b>一定要記得釋放</b>，否則其他 sequence 永遠卡住。另外 <code>is_relevant()</code> / <code>wait_for_relevant()</code> 可以讓 sequence 在某些條件下暫時「不參加」仲裁。</p>`,
c: String.raw`// 讀-改-寫：用 lock 保證中間不會被插入
class rmw_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(rmw_seq)
  rand bit [31:0] addr, set_mask;
  function new(string name = "rmw_seq"); super.new(name); endfunction
  task body();
    bit [31:0] val;
    lock(m_sequencer);                                  // 排隊取得獨佔權
    req = apb_item::type_id::create("rd");
    start_item(req); void'(req.randomize() with { dir == APB_READ; addr == local::addr; }); finish_item(req);
    val = req.rdata | set_mask;
    req = apb_item::type_id::create("wr");
    start_item(req); void'(req.randomize() with { dir == APB_WRITE; addr == local::addr; wdata == val; pstrb == 4'hF; }); finish_item(req);
    unlock(m_sequencer);                                // ★ 一定要釋放
  endtask
endclass

// 中斷服務：用 grab 插隊
class isr_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(isr_seq)
  function new(string name = "isr_seq"); super.new(name); endfunction
  task body();
    grab(m_sequencer);                                  // 下一個仲裁點立刻搶到
    §uvm_info("ISR", "讀取並清除中斷狀態", UVM_LOW)
    req = apb_item::type_id::create("clr");
    start_item(req); void'(req.randomize() with { dir == APB_WRITE; addr == 32'h20; wdata == 32'hFFFF_FFFF; }); finish_item(req);
    ungrab(m_sequencer);
  endtask
endclass

// test：
//   env.agt.sqr.set_arbitration(UVM_SEQ_ARB_STRICT_FIFO);
//   fork
//     bg_traffic.start(env.agt.sqr);
//     forever begin
//       @(posedge vif.irq);
//       isr = isr_seq::type_id::create("isr");
//       isr.start(env.agt.sqr);
//     end
//   join_any`},

{ t: 'pre_body / post_body / pre_start / post_start', en: 'Sequence Callbacks',
h: `<p><code>start()</code> 執行時，會依序呼叫一系列可覆寫的 task：</p>
<ol><li><code>pre_start()</code>：一定會呼叫。</li>
<li><code>pre_body()</code>：只有 <code>call_pre_post == 1</code> 時呼叫（直接用 start 啟動時預設是 1）。</li>
<li>如果有 parent sequence：parent 的 <code>pre_do(0)</code>、<code>mid_do(this)</code>……（這些是針對子 sequence 的掛勾）。</li>
<li><code>body()</code>。</li>
<li>parent 的 <code>post_do(this)</code>。</li>
<li><code>post_body()</code>：只有 <code>call_pre_post == 1</code> 時呼叫。</li>
<li><code>post_start()</code>：一定會呼叫。</li></ol>
<p>用途：</p>
<ul><li><b>pre_start</b>：取得設定（config_db）、檢查前提條件。因為它<b>一定會被呼叫</b>，比 pre_body 更適合放必要的初始化。</li>
<li><b>pre_body / post_body</b>：舊式的 objection 管理放在這裡（只在頂層 sequence raise/drop，子 sequence 因為 call_pre_post 不同而不會重複）。</li>
<li><b>post_start</b>：統計、檢查結果。</li></ul>
<p>同樣地，對每一筆 item，<code>start_item</code>/<code>finish_item</code> 過程中也會呼叫 sequence 的 <code>pre_do()</code>、<code>mid_do()</code>（randomize 之後、送出之前）、<code>post_do()</code>，可以用來統一修改或記錄每筆交易。</p>`,
c: String.raw`class counted_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(counted_seq)
  int unsigned  n_items, n_writes;
  apb_agent_cfg cfg;
  function new(string name = "counted_seq"); super.new(name); endfunction

  task pre_start();
    §uvm_info("CB", "pre_start：取得設定", UVM_LOW)
    if (!uvm_config_db#(apb_agent_cfg)::get(null, get_full_name(), "cfg", cfg))
      §uvm_info("CB", "沒有 cfg，使用預設", UVM_LOW)
  endtask
  task pre_body();  §uvm_info("CB", "pre_body", UVM_LOW)  endtask

  task body();
    repeat (5) begin
      req = apb_item::type_id::create("req");
      start_item(req);
      void'(req.randomize());
      finish_item(req);
    end
  endtask

  // 每一筆 item 送出前（randomize 之後）都會呼叫
  function void mid_do(uvm_sequence_item this_item);
    apb_item t;
    $cast(t, this_item);
    n_items++;
    if (t.dir == APB_WRITE) n_writes++;
  endfunction

  task post_body();  §uvm_info("CB", "post_body", UVM_LOW)  endtask
  task post_start();
    §uvm_info("CB", $sformatf("post_start：共 %0d 筆，寫入 %0d 筆", n_items, n_writes), UVM_LOW)
  endtask
endclass
// 輸出順序：pre_start → pre_body → (body) → post_body → post_start`},

{ t: 'Sequence 裡的 objection 與 starting phase', en: 'Objections in Sequences',
h: `<p>誰該 raise objection？兩種主流風格：</p>
<ol><li><b>test 負責</b>（最推薦、最單純）：test 的 run_phase 裡 raise → 啟動 sequence → drop。sequence 完全不管 objection。</li>
<li><b>sequence 自己負責</b>：適合用 <code>default_sequence</code> 自動啟動的 sequence（test 沒機會包 objection）。</li></ol>
<p>第 2 種的寫法在不同 UVM 版本有差異：</p>
<ul><li><b>UVM 1.1</b>：sequence 有公開成員 <code>starting_phase</code>，在 pre_body 裡 <code>if (starting_phase != null) starting_phase.raise_objection(this);</code>。</li>
<li><b>UVM 1.2 / IEEE 1800.2</b>：改用 <code>get_starting_phase()</code> / <code>set_starting_phase()</code>，而且提供 <b><code>set_automatic_phase_objection(1)</code></b>：在建構子或 pre_start 前呼叫，sequence 會在開始時自動 raise、結束時自動 drop。</li></ul>
<p>為什麼不在每個 sequence 都 raise？因為子 sequence 也 raise 的話，objection 次數會非常多，影響效能，而且除錯時 objection trace 很難讀。原則：<b>只在最頂層管理 objection</b>。</p>`,
c: String.raw`// UVM 1.2：自動 objection（適合 default_sequence 啟動的頂層 sequence）
class auto_obj_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(auto_obj_seq)
  function new(string name = "auto_obj_seq");
    super.new(name);
    set_automatic_phase_objection(1);       // 有 starting phase 時自動 raise/drop
  endfunction
  task body();
    repeat (10) begin
      req = apb_item::type_id::create("req");
      start_item(req); void'(req.randomize()); finish_item(req);
    end
  endtask
endclass

// 手動版本（相容 UVM 1.1 / 1.2 的寫法）
class manual_obj_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(manual_obj_seq)
  function new(string name = "manual_obj_seq"); super.new(name); endfunction
  task pre_body();
    uvm_phase p = get_starting_phase();     // 1.1 寫成：starting_phase
    if (p != null) p.raise_objection(this, get_full_name());
  endtask
  task post_body();
    uvm_phase p = get_starting_phase();
    if (p != null) p.drop_objection(this, get_full_name());
  endtask
  task body(); /* ... */ endtask
endclass

// 推薦：test 管 objection，sequence 保持單純
class simple_test extends base_test;
  §uvm_component_utils(simple_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task run_phase(uvm_phase phase);
    manual_obj_seq s = manual_obj_seq::type_id::create("s");
    phase.raise_objection(this);
    s.start(env.agt.sqr);                   // 直接 start 時 starting phase 是 null，sequence 不會重複 raise
    phase.drop_objection(this);
  endtask
endclass`},

{ t: 'Response handler：非同步接收回應', en: 'Response Handler',
h: `<p>第 42 天的 <code>get_response()</code> 是阻塞的：sequence 要停下來等。對於「一直送請求、回應亂序且很晚才到」的高效能協定（例如 AXI 的多個 outstanding transaction），這會降低吞吐量。</p>
<p><b>Response handler</b> 讓回應以「回呼函式」的方式交給 sequence：</p>
<ol><li>在 body 開頭呼叫 <code>use_response_handler(1)</code>。</li>
<li>覆寫 <code>function void response_handler(uvm_sequence_item response)</code>。每當 driver 送回一個 response，sequencer 就會呼叫它。</li>
<li>body 可以持續送請求，不必等；最後再等「所有回應都到齊」才結束 body。</li></ol>
<p>注意事項：</p>
<ul><li>response_handler 是 <b>function</b>，不能消耗時間。要做耗時的事情，就把回應放進佇列，由 body 裡的另一個執行緒處理。</li>
<li>body 結束前一定要等所有 outstanding 的回應都回來，否則 sequence 結束後才到的回應會找不到主人。</li>
<li>使用 response handler 後，response 不會再進入 response queue，所以也不會有 overflow 問題。</li></ul>`,
c: String.raw`class axi_read_stream_seq extends uvm_sequence #(axi_req, axi_rsp);
  §uvm_object_utils(axi_read_stream_seq)
  rand int unsigned n;
  int unsigned      outstanding, received;
  bit [31:0]        exp_data[int];                 // transaction id → 預期資料
  constraint c { n inside {[16:64]}; }
  function new(string name = "axi_read_stream_seq"); super.new(name); endfunction

  task body();
    use_response_handler(1);                       // ★ 回應改用 callback
    for (int i = 0; i < n; i++) begin
      req = axi_req::type_id::create("req");
      start_item(req);
      void'(req.randomize() with { kind == AXI_READ; });
      finish_item(req);                            // driver 若用 get()，這裡立刻返回
      exp_data[req.get_transaction_id()] = model_read(req.addr);
      outstanding++;
    end
    wait (outstanding == 0);                       // 等所有回應都回來
    §uvm_info("SEQ", $sformatf("收到 %0d 個回應（可能亂序）", received), UVM_LOW)
  endtask

  // 每個 response 到達時被呼叫（不能耗時）
  virtual function void response_handler(uvm_sequence_item response);
    axi_rsp r;
    $cast(r, response);
    received++;
    outstanding--;
    if (r.data !== exp_data[r.get_transaction_id()])
      §uvm_error("SEQ", $sformatf("txn %0d 資料錯誤", r.get_transaction_id()))
    exp_data.delete(r.get_transaction_id());
  endfunction

  function bit [31:0] model_read(bit [31:0] addr);
    return addr ^ 32'h5A5A_5A5A;                   // 假想的記憶體內容
  endfunction
endclass`},

{ t: '分層 sequence：協定堆疊', en: 'Layered Sequences',
h: `<p>真實的協定常是分層的：一個 <b>Ethernet 封包</b>被切成多個 <b>PCS 碼字</b>，再被送上 <b>SerDes 符號</b>；或 <b>USB 封包</b>建構在 <b>bit stream</b> 之上。驗證時希望 test 只用高層概念（「送 100 個隨機長度的封包」），由 testbench 自動轉成底層。</p>
<p><b>Layering</b> 的標準做法：</p>
<ul><li>高層有自己的 sequencer（不接 driver），高層 sequence 在上面產生高層 item。</li>
<li>一個「轉譯 sequence」（translation sequence）在<b>底層 sequencer</b>上永遠執行：它從高層 sequencer 拉交易（透過一個 <code>uvm_seq_item_pull_port</code>，就像它是 driver 一樣），把每個高層 item 切成多個底層 item 送下去。</li>
<li>monitor 端反向：底層 monitor 送出的 item 由一個「重組元件」組回高層 item，再廣播給高層 scoreboard。</li></ul>
<p>好處：</p>
<ul><li>同一個底層 agent（例如 bit-level 的 serial agent）可以承載不同的上層協定。</li>
<li>可以只在某一層注入錯誤（例如只在 PCS 層弄壞一個碼字），測試 DUT 的錯誤恢復。</li></ul>`,
c: String.raw`// 高層：封包；低層：位元組
class pkt_item  extends uvm_sequence_item; rand bit [7:0] payload[]; /* … */ endclass
class byte_item extends uvm_sequence_item; rand bit [7:0] b; bit sop, eop;  /* … */ endclass

// 轉譯 sequence：跑在 byte sequencer 上，向上層 pkt sequencer 要資料
class pkt2byte_seq extends uvm_sequence #(byte_item);
  §uvm_object_utils(pkt2byte_seq)
  uvm_seq_item_pull_port #(pkt_item) up_port;     // 像 driver 一樣向上拉
  function new(string name = "pkt2byte_seq"); super.new(name); endfunction

  task body();
    pkt_item p;
    forever begin
      up_port.get_next_item(p);
      foreach (p.payload[i]) begin
        req = byte_item::type_id::create("req");
        start_item(req);
        req.b   = p.payload[i];
        req.sop = (i == 0);
        req.eop = (i == p.payload.size() - 1);
        finish_item(req);
      end
      up_port.item_done();
    end
  endtask
endclass

class layered_env extends uvm_env;
  §uvm_component_utils(layered_env)
  uvm_sequencer #(pkt_item) pkt_sqr;              // 高層 sequencer（沒有 driver）
  byte_agent                byte_agt;             // 底層 agent（真正的 driver）
  pkt2byte_seq              xlate;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    pkt_sqr  = uvm_sequencer#(pkt_item)::type_id::create("pkt_sqr", this);
    byte_agt = byte_agent::type_id::create("byte_agt", this);
  endfunction
  function void connect_phase(uvm_phase phase);
    xlate = pkt2byte_seq::type_id::create("xlate");
    xlate.up_port = new("up_port", this);
    xlate.up_port.connect(pkt_sqr.seq_item_export);
  endfunction
  task run_phase(uvm_phase phase);
    xlate.start(byte_agt.sqr);                    // 永遠在背景轉譯
  endtask
endclass
// test：只要在 env.pkt_sqr 上啟動封包 sequence，底層自動轉成位元組`},

{ t: '小結：完整的 APB agent', en: 'Complete APB Agent',
h: `<p>第 36–54 天把激勵產生的每個環節都拆開看過了。今天整理成一個<b>可以直接使用的 APB agent package</b>，作為之後章節與最後專案的基礎。</p>
<p>檔案結構（每個 class 一個檔案，package 統一 include）：</p>
<ul><li><code>apb_if.sv</code>：interface，含 driver/monitor clocking block 與協定 assertion。</li>
<li><code>apb_pkg.sv</code>：
  <ul><li><code>apb_item.sv</code>：交易（第 36 天）。</li>
  <li><code>apb_agent_cfg.sv</code>：設定物件（第 28 天）。</li>
  <li><code>apb_driver.sv</code>：含 reset 處理（第 41 天）。</li>
  <li><code>apb_monitor.sv</code>：含協定檢查（第 44 天）。</li>
  <li><code>apb_coverage.sv</code>：覆蓋率（第 66 天會寫）。</li>
  <li><code>apb_agent.sv</code>：active/passive（第 45 天）。</li>
  <li><code>apb_seq_lib.sv</code>：基本 sequence（單筆讀寫、隨機、RMW）。</li></ul></li></ul>
<p>重用時，使用者只需要：建立 agent config 並設定 vif、在 env 裡 create agent、連接 <code>agt.ap</code>，就能開始在 <code>agt.sqr</code> 上跑 sequence。這就是 <b>VIP（Verification IP）</b>的雛形——商用 VIP（例如 AXI、PCIe、USB）就是這種結構，只是協定更複雜、檢查更完整。</p>`,
c: String.raw`// apb_pkg.sv：VIP 的打包方式
§ifndef APB_PKG_SV
§define APB_PKG_SV
package apb_pkg;
  import uvm_pkg::*;
  §include "uvm_macros.svh"

  typedef enum bit { APB_READ = 0, APB_WRITE = 1 } apb_dir_e;

  §include "apb_item.sv"
  §include "apb_agent_cfg.sv"
  §include "apb_driver.sv"
  §include "apb_monitor.sv"
  §include "apb_coverage.sv"
  §include "apb_agent.sv"
  §include "apb_seq_lib.sv"
endpackage
§endif

// apb_seq_lib.sv：最常用的幾個 sequence
class apb_base_seq extends uvm_sequence #(apb_item);
  §uvm_object_utils(apb_base_seq)
  function new(string name = "apb_base_seq"); super.new(name); endfunction
  // 提供給子類別用的便利 task
  task write(bit [31:0] addr, bit [31:0] data);
    req = apb_item::type_id::create("wr");
    start_item(req);
    if (!req.randomize() with { dir == APB_WRITE; addr == local::addr; wdata == local::data; pstrb == 4'hF; })
      §uvm_fatal("RAND", "")
    finish_item(req);
  endtask
  task read(bit [31:0] addr, output bit [31:0] data, output bit err);
    req = apb_item::type_id::create("rd");
    start_item(req);
    if (!req.randomize() with { dir == APB_READ; addr == local::addr; }) §uvm_fatal("RAND", "")
    finish_item(req);
    data = req.rdata; err = req.slverr;
  endtask
endclass

class apb_random_seq extends apb_base_seq;
  §uvm_object_utils(apb_random_seq)
  rand int unsigned num_pkts;
  rand bit [31:0]   lo, hi;                        // 位址範圍
  constraint c { num_pkts inside {[1:200]}; lo < hi; soft lo == 0; soft hi == 32'hFFC; }
  function new(string name = "apb_random_seq"); super.new(name); endfunction
  task body();
    repeat (num_pkts) begin
      req = apb_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { addr inside {[lo:hi]}; }) §uvm_fatal("RAND", "")
      finish_item(req);
    end
  endtask
endclass

// 使用者端（env）：
//   apb_agent_cfg c = apb_agent_cfg::type_id::create("c");
//   c.vif = vif; c.is_active = UVM_ACTIVE;
//   uvm_config_db#(apb_agent_cfg)::set(this, "apb_agt", "cfg", c);
//   apb_agt = apb_agent::type_id::create("apb_agt", this);
//   apb_agt.ap.connect(sb.apb_export);               // connect_phase`},

{ t: 'TLM 概念：port、export、imp', en: 'TLM Basics',
h: `<p><b>TLM（Transaction Level Modeling）</b>是 UVM 元件之間傳遞交易的標準方法。它的核心思想：元件只透過「埠」溝通，不需要知道對方是誰，達到鬆耦合（loose coupling）。</p>
<p>三種埠：</p>
<ul><li><b>port</b>（□ 方形符號）：「我要呼叫一個方法」。發起者擁有。例：<code>uvm_blocking_put_port#(T)</code>。</li>
<li><b>imp</b>（○ 圓形符號）：「我實作這個方法」。實作者擁有，必須真的寫出那個方法（例如 <code>put()</code>）。例：<code>uvm_blocking_put_imp#(T, my_comp)</code>。</li>
<li><b>export</b>：「我把方法的實作轉交給內部的子元件」。用在階層邊界上，讓外面的 port 能連到裡面的 imp。</li></ul>
<p>連接規則（<code>connect()</code> 永遠由<b>發起端</b>呼叫）：</p>
<ul><li>port → export → … → imp（同層或往下）。</li>
<li>子元件的 port → 父元件的 port（往上轉出），最終接到 imp。</li></ul>
<p>介面種類：put（推）、get（拉）、peek（看不取）、transport（請求+回應）、analysis（廣播，第 59 天），每種又分 blocking（task，可等待）和 nonblocking（function，<code>try_put</code>、<code>can_put</code>）。</p>
<p>「控制流」與「資料流」的方向不一定相同：put 是發起者把資料推給對方；get 是發起者向對方要資料。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class producer extends uvm_component;
  §uvm_component_utils(producer)
  uvm_blocking_put_port #(int) put_port;          // □ 我要呼叫 put()
  function new(string name, uvm_component parent); super.new(name, parent); put_port = new("put_port", this); endfunction
  task run_phase(uvm_phase phase);
    phase.raise_objection(this);
    for (int i = 0; i < 3; i++) begin
      §uvm_info("PROD", $sformatf("put(%0d)", i), UVM_LOW)
      put_port.put(i);                            // 呼叫對方的 put：不知道對方是誰
    end
    phase.drop_objection(this);
  endtask
endclass

class consumer extends uvm_component;
  §uvm_component_utils(consumer)
  uvm_blocking_put_imp #(int, consumer) put_imp;  // ○ 我實作 put()
  function new(string name, uvm_component parent); super.new(name, parent); put_imp = new("put_imp", this); endfunction
  task put(int v);                                // imp 要求的方法
    #10 §uvm_info("CONS", $sformatf("收到 %0d", v), UVM_LOW)
  endtask
endclass

// 階層邊界：wrapper 用 export 把內部 consumer 的 imp 轉出去
class wrapper extends uvm_component;
  §uvm_component_utils(wrapper)
  uvm_blocking_put_export #(int) put_export;
  consumer c;
  function new(string name, uvm_component parent); super.new(name, parent); put_export = new("put_export", this); endfunction
  function void build_phase(uvm_phase phase); c = consumer::type_id::create("c", this); endfunction
  function void connect_phase(uvm_phase phase); put_export.connect(c.put_imp); endfunction
endclass

class tlm_test extends uvm_test;
  §uvm_component_utils(tlm_test)
  producer p; wrapper w;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    p = producer::type_id::create("p", this);
    w = wrapper::type_id::create("w", this);
  endfunction
  function void connect_phase(uvm_phase phase);
    p.put_port.connect(w.put_export);             // port → export → imp
  endfunction
endclass

module tb_top; initial run_test("tlm_test"); endmodule`},

{ t: 'blocking 與 nonblocking：put / get / peek', en: 'Put, Get & Peek',
h: `<p>TLM 的方法分成兩類：</p>
<table class="uv-t"><tr><th></th><th>blocking（task）</th><th>nonblocking（function）</th></tr>
<tr><td>put</td><td><code>put(t)</code>：對方收下才返回</td><td><code>try_put(t)</code>：回傳 1 表示成功；<code>can_put()</code>：問能不能放</td></tr>
<tr><td>get</td><td><code>get(t)</code>：拿到才返回，並移除</td><td><code>try_get(t)</code>、<code>can_get()</code></td></tr>
<tr><td>peek</td><td><code>peek(t)</code>：看一眼但不移除</td><td><code>try_peek(t)</code>、<code>can_peek()</code></td></tr>
<tr><td>transport</td><td><code>transport(req, rsp)</code>：送請求等回應</td><td><code>nb_transport(req, rsp)</code></td></tr></table>
<p>每種都有 <code>_port</code>、<code>_export</code>、<code>_imp</code> 三個版本，以及組合版：<code>uvm_put_port</code>（blocking + nonblocking 都有）、<code>uvm_get_peek_port</code> 等。用組合版時，imp 端就必須把所有方法都實作出來。</p>
<p>選擇原則：</p>
<ul><li>在 run_phase 裡、允許等待 → blocking。</li>
<li>在 function 裡（不能等待），或需要「有就拿、沒有就做別的事」→ nonblocking。</li></ul>
<p>get 型的 imp 方向和 put 相反：<b>consumer 發起</b>，producer 實作 <code>get()</code>。這就是 driver 與 sequencer 的關係——driver 的 <code>seq_item_port</code> 是一種特殊的 pull port，sequencer 實作 <code>get_next_item()</code>。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

// get 型：consumer 主動拉，producer 實作 get()
class gen extends uvm_component;
  §uvm_component_utils(gen)
  uvm_blocking_get_imp #(int, gen) get_imp;
  uvm_nonblocking_peek_imp #(int, gen) peek_imp;
  int next = 100;
  function new(string name, uvm_component parent); super.new(name, parent);
    get_imp = new("get_imp", this); peek_imp = new("peek_imp", this); endfunction
  task get(output int v);                           // blocking：可以等
    #5 v = next++;
  endtask
  function bit try_peek(output int v); v = next; return 1; endfunction
  function bit can_peek(); return 1; endfunction
endclass

class user extends uvm_component;
  §uvm_component_utils(user)
  uvm_blocking_get_port #(int)     get_port;
  uvm_nonblocking_peek_port #(int) peek_port;
  function new(string name, uvm_component parent); super.new(name, parent);
    get_port = new("get_port", this); peek_port = new("peek_port", this); endfunction
  task run_phase(uvm_phase phase);
    int v;
    phase.raise_objection(this);
    if (peek_port.try_peek(v)) §uvm_info("USER", $sformatf("偷看下一個：%0d", v), UVM_LOW)
    repeat (3) begin
      get_port.get(v);
      §uvm_info("USER", $sformatf("@%0t get %0d", $time, v), UVM_LOW)
    end
    phase.drop_objection(this);
  endtask
endclass

class get_test extends uvm_test;
  §uvm_component_utils(get_test)
  gen g; user u;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    g = gen::type_id::create("g", this); u = user::type_id::create("u", this);
  endfunction
  function void connect_phase(uvm_phase phase);
    u.get_port.connect(g.get_imp);                  // 發起者（user）呼叫 connect
    u.peek_port.connect(g.peek_imp);
  endfunction
endclass

module tb_top; initial run_test("get_test"); endmodule`},

{ t: 'uvm_tlm_fifo：解耦生產者與消費者', en: 'TLM FIFOs',
h: `<p>前兩天的連接方式，一端一定要實作 imp。如果<b>兩邊都想主動</b>（producer 想 put、consumer 想 get），就在中間放一個 <b>uvm_tlm_fifo</b>：</p>
<ul><li>它同時提供 <code>put_export</code> 和 <code>get_export</code>（以及 <code>get_peek_export</code> 等）。</li>
<li>producer 的 put_port 接 fifo.put_export，consumer 的 get_port 接 fifo.get_export。</li>
<li>兩邊各自用自己的節奏運作，fifo 做緩衝。</li></ul>
<p>建構時可指定深度：<code>new("fifo", this, 16)</code>；深度 0 表示無限。滿了 put 會阻塞、空了 get 會阻塞。</p>
<p>常用方法：<code>size()</code>、<code>used()</code>、<code>is_empty()</code>、<code>is_full()</code>、<code>flush()</code>（清空，例如 reset 時）。</p>
<p>另外還有一個 <code>put_ap</code> 和 <code>get_ap</code>（analysis port），每次有東西放進或取出時會廣播，方便做監控或統計。</p>
<p>典型用途：scoreboard 內部用 FIFO 暫存還沒比對的交易；或在兩個速度不同的模型之間做緩衝。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class fast_prod extends uvm_component;
  §uvm_component_utils(fast_prod)
  uvm_blocking_put_port #(int) out;
  function new(string name, uvm_component parent); super.new(name, parent); out = new("out", this); endfunction
  task run_phase(uvm_phase phase);
    phase.raise_objection(this);
    for (int i = 0; i < 8; i++) begin
      #2 out.put(i);                               // 每 2ns 一個，FIFO 滿了就會被擋住
      §uvm_info("PROD", $sformatf("@%0t put %0d", $time, i), UVM_LOW)
    end
    #100;
    phase.drop_objection(this);
  endtask
endclass

class slow_cons extends uvm_component;
  §uvm_component_utils(slow_cons)
  uvm_blocking_get_port #(int) in;
  function new(string name, uvm_component parent); super.new(name, parent); in = new("in", this); endfunction
  task run_phase(uvm_phase phase);
    int v;
    forever begin
      #10 in.get(v);                               // 每 10ns 處理一個
      §uvm_info("CONS", $sformatf("@%0t      get %0d", $time, v), UVM_LOW)
    end
  endtask
endclass

class fifo_test extends uvm_test;
  §uvm_component_utils(fifo_test)
  fast_prod p; slow_cons c;
  uvm_tlm_fifo #(int) fifo;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    p = fast_prod::type_id::create("p", this);
    c = slow_cons::type_id::create("c", this);
    fifo = new("fifo", this, 3);                   // 深度 3
  endfunction
  function void connect_phase(uvm_phase phase);
    p.out.connect(fifo.put_export);
    c.in.connect(fifo.get_export);
  endfunction
  task run_phase(uvm_phase phase);
    forever #10 §uvm_info("FIFO", $sformatf("used=%0d full=%0d", fifo.used(), fifo.is_full()), UVM_HIGH)
  endtask
endclass

module tb_top; initial run_test("fifo_test"); endmodule`},

{ t: 'Analysis port：一對多廣播', en: 'Analysis Ports',
h: `<p>monitor 觀察到一筆交易後，scoreboard、coverage、protocol checker、log 記錄器可能都想要。<b>analysis port</b>（<code>uvm_analysis_port#(T)</code>）就是為此設計的<b>廣播</b>機制：</p>
<ul><li>只有一個方法：<code>write(T t)</code>，是 <b>function</b>（不能等待、不會被阻塞）。</li>
<li>可以連接<b>零個到任意多個</b>訂閱者。呼叫 write 時，會依序呼叫每個訂閱者的 write。</li>
<li>沒有人連接也不會出錯（和 put port 不同，put port 沒接會在 end_of_elaboration 報錯）。</li></ul>
<p>訂閱端用 <code>uvm_analysis_imp#(T, IMP)</code>，並實作 <code>function void write(T t)</code>。</p>
<p>重要觀念：</p>
<ul><li>write 是 function，所以 monitor 不會因為 scoreboard 處理慢而被拖累。如果訂閱者需要耗時處理，要自己把資料放進佇列或 FIFO（第 62 天）。</li>
<li>所有訂閱者收到的是<b>同一個物件的 handle</b>。訂閱者<b>不可以修改</b>它，否則會影響其他訂閱者；需要修改就先 clone。</li>
<li>monitor 每次都 create 新物件的原因就在這裡。</li></ul>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

class txn extends uvm_sequence_item;
  rand bit [7:0] v;
  §uvm_object_utils(txn)
  function new(string name = "txn"); super.new(name); endfunction
endclass

class mon extends uvm_monitor;
  §uvm_component_utils(mon)
  uvm_analysis_port #(txn) ap;
  function new(string name, uvm_component parent); super.new(name, parent); ap = new("ap", this); endfunction
  task run_phase(uvm_phase phase);
    phase.raise_objection(this);
    repeat (3) begin
      txn t = txn::type_id::create("t");          // 每筆新物件
      void'(t.randomize());
      #10 ap.write(t);                            // 廣播：function，立刻返回
    end
    phase.drop_objection(this);
  endtask
endclass

class logger extends uvm_component;
  §uvm_component_utils(logger)
  uvm_analysis_imp #(txn, logger) imp;
  function new(string name, uvm_component parent); super.new(name, parent); imp = new("imp", this); endfunction
  function void write(txn t);
    §uvm_info("LOG", $sformatf("@%0t v=%02h", $time, t.v), UVM_LOW)
  endfunction
endclass

class counter extends uvm_component;
  §uvm_component_utils(counter)
  uvm_analysis_imp #(txn, counter) imp;
  int unsigned n, sum;
  function new(string name, uvm_component parent); super.new(name, parent); imp = new("imp", this); endfunction
  function void write(txn t); n++; sum += t.v; endfunction
  function void report_phase(uvm_phase phase);
    §uvm_info("CNT", $sformatf("共 %0d 筆，平均 %0.1f", n, real'(sum) / n), UVM_LOW)
  endfunction
endclass

class ap_test extends uvm_test;
  §uvm_component_utils(ap_test)
  mon m; logger l; counter c;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    m = mon::type_id::create("m", this);
    l = logger::type_id::create("l", this);
    c = counter::type_id::create("c", this);
  endfunction
  function void connect_phase(uvm_phase phase);
    m.ap.connect(l.imp);                          // 一個 port 接兩個訂閱者
    m.ap.connect(c.imp);
  endfunction
endclass

module tb_top; initial run_test("ap_test"); endmodule`},

{ t: 'uvm_subscriber：最簡單的訂閱者', en: 'uvm_subscriber',
h: `<p>寫一個「只收 analysis 資料」的元件太常見了，所以 UVM 提供了基底類別 <b><code>uvm_subscriber#(T)</code></b>：</p>
<ul><li>它已經內建一個 <code>analysis_export</code>（實際上是 <code>uvm_analysis_imp</code>）。</li>
<li>你只需要實作 <code>function void write(T t)</code>。</li></ul>
<p>最典型的用途是 <b>coverage collector</b>：在 write 裡把交易的欄位存起來，然後呼叫 <code>covergroup.sample()</code>。也常用在簡單的 checker 或統計元件。</p>
<p>限制：一個 subscriber 只能訂閱<b>一種</b>型別、<b>一個</b>來源。如果元件需要同時接收兩個來源（例如 scoreboard 要收輸入和輸出），就要用第 61 天的 <code>§uvm_analysis_imp_decl</code>，或第 62 天的 analysis FIFO。</p>`,
c: String.raw`class apb_coverage extends uvm_subscriber #(apb_item);
  §uvm_component_utils(apb_coverage)

  apb_item t;                                        // covergroup 取樣用

  covergroup apb_cg;
    option.per_instance = 1;
    cp_dir  : coverpoint t.dir;
    cp_addr : coverpoint t.addr[7:0] {
      bins regs[] = {[8'h00:8'h1C]} with (item % 4 == 0);   // 8 個暫存器
      bins others = default;
    }
    cp_wait : coverpoint t.wait_states { bins zero = {0}; bins short = {[1:3]}; bins long = {[4:$]}; }
    cp_err  : coverpoint t.slverr;
    x_dir_addr : cross cp_dir, cp_addr;               // 每個暫存器都被讀過、寫過
  endgroup

  function new(string name, uvm_component parent);
    super.new(name, parent);
    apb_cg = new();                                    // covergroup 必須在 new 裡建立
  endfunction

  virtual function void write(apb_item t);
    this.t = t;
    apb_cg.sample();
  endfunction

  function void report_phase(uvm_phase phase);
    §uvm_info("COV", $sformatf("APB functional coverage = %0.2f%%", apb_cg.get_inst_coverage()), UVM_LOW)
  endfunction
endclass

// agent 裡連接：mon.ap.connect(cov.analysis_export);`}
);
// ================= 100 天學 UVM：第 61–80 天（分析元件、coverage、callback → 暫存器模型 RAL） =================
window.UVM_D = window.UVM_D || [];
window.UVM_D.push(
{ t: '多個 analysis imp：uvm_analysis_imp_decl', en: 'Multiple Analysis Imps',
h: `<p>scoreboard 通常要收<b>兩個以上</b>來源：DUT 輸入端 monitor 的交易（用來算預期值）和輸出端 monitor 的交易（實際值）。問題是：一個類別只能有一個名叫 <code>write()</code> 的方法，兩個 <code>uvm_analysis_imp</code> 會呼叫到同一個 write，分不出來源。</p>
<p>解法是 <b><code>§uvm_analysis_imp_decl(_SUFFIX)</code></b> 巨集（寫在 class 外面）：</p>
<ul><li><code>§uvm_analysis_imp_decl(_in)</code> 會產生一個新的類別 <code>uvm_analysis_imp_in#(T, IMP)</code>，它呼叫的方法是 <code>write_in()</code>。</li>
<li><code>§uvm_analysis_imp_decl(_out)</code> → <code>uvm_analysis_imp_out</code> → <code>write_out()</code>。</li></ul>
<p>於是 scoreboard 就能宣告兩個 imp，各自實作 <code>write_in()</code> 和 <code>write_out()</code>。</p>
<p>注意事項：</p>
<ul><li>巨集產生的類別名稱是全域（或 package 內）唯一的，不同 scoreboard 用同一個後綴不會衝突，因為類別是參數化的，但習慣上加上有意義的後綴（<code>_apb</code>、<code>_axi</code>）。</li>
<li>write_xxx 一樣是 function，不能等待。</li>
<li>這種寫法讓比對在「資料到達時」立即進行，適合簡單的 in-order 比對。需要等待或排序時，用明天的 analysis FIFO 更合適。</li></ul>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

§uvm_analysis_imp_decl(_in)                  // 產生 uvm_analysis_imp_in  → write_in()
§uvm_analysis_imp_decl(_out)                 // 產生 uvm_analysis_imp_out → write_out()

class adder_sb extends uvm_scoreboard;        // DUT：輸出 = 輸入 a + b
  §uvm_component_utils(adder_sb)
  uvm_analysis_imp_in  #(add_in_item,  adder_sb) in_imp;
  uvm_analysis_imp_out #(add_out_item, adder_sb) out_imp;

  bit [8:0]    exp_q[$];
  int unsigned n_match, n_mismatch;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    in_imp  = new("in_imp", this);
    out_imp = new("out_imp", this);
  endfunction

  function void write_in(add_in_item t);
    exp_q.push_back(t.a + t.b);               // 參考模型：算出預期值
  endfunction

  function void write_out(add_out_item t);
    bit [8:0] exp;
    if (exp_q.size() == 0) begin
      §uvm_error("SB", $sformatf("DUT 多送了一筆輸出 sum=%0d", t.sum))
      return;
    end
    exp = exp_q.pop_front();
    if (t.sum === exp) n_match++;
    else begin
      n_mismatch++;
      §uvm_error("SB", $sformatf("不符：exp=%0d act=%0d", exp, t.sum))
    end
  endfunction

  function void check_phase(uvm_phase phase);
    if (exp_q.size() != 0)
      §uvm_error("SB", $sformatf("結束時還有 %0d 筆預期值沒有等到 DUT 輸出", exp_q.size()))
  endfunction

  function void report_phase(uvm_phase phase);
    §uvm_info("SB", $sformatf("match=%0d mismatch=%0d", n_match, n_mismatch), UVM_NONE)
  endfunction
endclass

// env：in_agt.ap.connect(sb.in_imp);  out_agt.ap.connect(sb.out_imp);`},

{ t: 'uvm_tlm_analysis_fifo：讓 scoreboard 可以等待', en: 'Analysis FIFOs',
h: `<p>analysis port 的 write 是 function，訂閱者不能在裡面等待。如果 scoreboard 的比對需要「等」（例如等兩邊都有資料、等 DUT 延遲、或在 run_phase 裡用 task 呼叫參考模型），就用 <b><code>uvm_tlm_analysis_fifo#(T)</code></b>：</p>
<ul><li>它的 <code>analysis_export</code> 可以接 monitor 的 analysis port（write 進來的資料會被存進 FIFO，FIFO 深度無限，所以 write 永遠不會阻塞）。</li>
<li>它同時提供 <code>get</code>/<code>peek</code> 介面，scoreboard 在 run_phase 裡用 <code>fifo.get(t)</code> 阻塞地取資料。</li></ul>
<p>這樣 scoreboard 的結構變成一個「主動」的迴圈：</p>
<p><code>forever begin in_fifo.get(i); out_fifo.get(o); compare(i, o); end</code></p>
<p>好處：</p>
<ul><li>比對邏輯可以是 task，能呼叫耗時的參考模型。</li>
<li>不用 imp_decl 巨集，一個元件可以接任意多個來源。</li>
<li>結束時可以檢查 FIFO 是否還有剩（<code>is_empty()</code>），找出「漏掉的交易」。</li></ul>
<p>代價是多一層間接，以及要注意 run_phase 結束時 FIFO 裡的資料不會再被處理——所以 check_phase 的「是否清空」檢查很重要。</p>`,
c: String.raw`class fifo_sb extends uvm_scoreboard;
  §uvm_component_utils(fifo_sb)
  uvm_tlm_analysis_fifo #(apb_item)  in_fifo;   // 來自 APB 寫入端
  uvm_tlm_analysis_fifo #(uart_item) out_fifo;  // 來自 UART 輸出端
  int unsigned n_ok;

  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    in_fifo  = new("in_fifo", this);
    out_fifo = new("out_fifo", this);
  endfunction

  task run_phase(uvm_phase phase);
    apb_item  w;
    uart_item u;
    forever begin
      // 只關心寫到 TX 資料暫存器的交易
      do in_fifo.get(w); while (!(w.dir == APB_WRITE && w.addr == 32'h0));
      out_fifo.get(u);                          // 等 UART 真的送出（可能是幾千個 cycle 後）
      if (u.data !== w.wdata[7:0])
        §uvm_error("SB", $sformatf("UART 送出 %02h，預期 %02h", u.data, w.wdata[7:0]))
      else n_ok++;
    end
  endtask

  function void check_phase(uvm_phase phase);
    if (!out_fifo.is_empty())
      §uvm_error("SB", $sformatf("UART 多送了 %0d 個字元", out_fifo.used()))
  endfunction
  function void report_phase(uvm_phase phase);
    §uvm_info("SB", $sformatf("比對成功 %0d 筆", n_ok), UVM_NONE)
  endfunction
endclass

// env：
//   apb_agt.ap.connect(sb.in_fifo.analysis_export);
//   uart_agt.ap.connect(sb.out_fifo.analysis_export);`},

{ t: 'Scoreboard 的架構', en: 'Scoreboard Architecture',
h: `<p><b>Scoreboard</b> 是 testbench 的「裁判」，負責自動判斷 DUT 的行為是否正確。一個好的 scoreboard 通常由三部分組成：</p>
<ol><li><b>Predictor（預測器）/ Reference model</b>：接收 DUT 的輸入交易，算出「DUT 應該產生什麼輸出」。</li>
<li><b>Evaluator / Comparator（比對器）</b>：把預期輸出和 monitor 觀察到的實際輸出比對。</li>
<li><b>結束檢查與報告</b>：check_phase 確認沒有遺漏，report_phase 輸出統計。</li></ol>
<p>把 predictor 和 comparator 拆成不同元件（用 analysis port 連起來）的好處：predictor 可以單獨替換（例如換成 C 模型），comparator 可以共用。</p>
<p>設計時要回答的問題：</p>
<ul><li><b>順序</b>：輸出是否和輸入同順序？（FIFO 型 DUT 是；有多個通道或亂序完成的 DUT 不是 → 第 65 天）</li>
<li><b>時間</b>：只比資料，還是也要檢查延遲在規格內？</li>
<li><b>可觀察性</b>：有些結果只在 DUT 內部（例如暫存器狀態），需要 RAL 或 backdoor 檢查。</li>
<li><b>錯誤情境</b>：DUT 依規格應該丟掉某些輸入（例如 CRC 錯誤的封包）時，predictor 也要同樣丟掉。</li>
<li><b>reset</b>：DUT 中途 reset 時，scoreboard 的預期佇列也要清空。</li></ul>`,
c: String.raw`// 分層的 scoreboard：predictor → comparator
class pkt_predictor extends uvm_subscriber #(pkt_item);
  §uvm_component_utils(pkt_predictor)
  uvm_analysis_port #(pkt_item) exp_ap;          // 送出預期結果
  function new(string name, uvm_component parent); super.new(name, parent); exp_ap = new("exp_ap", this); endfunction
  function void write(pkt_item t);
    pkt_item e;
    if (!t.crc_ok()) return;                     // 規格：CRC 錯誤的封包會被 DUT 丟棄
    $cast(e, t.clone());
    e.ttl = t.ttl - 1;                           // DUT 會把 TTL 減一
    if (e.ttl == 0) return;                      // TTL 歸零也會被丟棄
    exp_ap.write(e);
  endfunction
endclass

class pkt_scoreboard extends uvm_scoreboard;
  §uvm_component_utils(pkt_scoreboard)
  uvm_analysis_export #(pkt_item) in_export, out_export;  // 對外只露出 export
  pkt_predictor pred;
  uvm_in_order_class_comparator #(pkt_item) cmp;          // 第 65 天介紹
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    in_export  = new("in_export", this);
    out_export = new("out_export", this);
    pred = pkt_predictor::type_id::create("pred", this);
    cmp  = uvm_in_order_class_comparator#(pkt_item)::type_id::create("cmp", this);
  endfunction
  function void connect_phase(uvm_phase phase);
    in_export.connect(pred.analysis_export);
    pred.exp_ap.connect(cmp.before_export);
    out_export.connect(cmp.after_export);
  endfunction
  function void report_phase(uvm_phase phase);
    §uvm_info("SB", $sformatf("matches=%0d mismatches=%0d", cmp.m_matches, cmp.m_mismatches), UVM_NONE)
    if (cmp.m_mismatches) §uvm_error("SB", "有比對失敗")
  endfunction
endclass`},

{ t: '參考模型：SystemVerilog 與 DPI-C', en: 'Reference Models & DPI',
h: `<p><b>參考模型（reference model）</b>是用高階方式描述 DUT「應該做什麼」的程式。它必須<b>獨立於 RTL</b>撰寫（最好是不同的人，依規格書寫），否則兩邊犯同樣的錯就驗不出來。</p>
<p>三種常見形式：</p>
<ul><li><b>SystemVerilog class</b>：直接寫在 predictor 裡。適合邏輯簡單的模組（FIFO、仲裁器、暫存器檔）。</li>
<li><b>C/C++ 模型透過 DPI-C</b>：很多演算法（影像處理、加密、編解碼）早就有 C 的黃金模型（golden model），用 DPI（Direct Programming Interface）直接呼叫，不用重寫。</li>
<li><b>交易層級的系統模型</b>（SystemC/TLM、Python）：大型 SoC 層級，透過 DPI 或其他橋接整合。</li></ul>
<p>DPI-C 的基本用法：</p>
<ul><li>SV 端：<code>import "DPI-C" function int c_crc32(input byte unsigned data[], input int len);</code></li>
<li>C 端：<code>#include "svdpi.h"</code>，實作同名函式，open array 用 <code>svOpenArrayHandle</code> 存取。</li>
<li>型別對應：<code>int</code> ↔ <code>int</code>、<code>byte</code> ↔ <code>char</code>、<code>longint</code> ↔ <code>long long</code>、<code>string</code> ↔ <code>const char*</code>、<code>bit[N:0]</code> ↔ <code>svBitVecVal*</code>。</li>
<li>context function 可以回呼 SV、export 讓 C 呼叫 SV task。</li></ul>
<p>編譯時把 C 檔一起加入模擬器指令（VCS 直接加 .c 檔；Xcelium 用 <code>-sv_lib</code> 或直接列出）。</p>`,
c: String.raw`// ===== SystemVerilog 端 =====
import "DPI-C" function int unsigned c_crc32(input byte unsigned data[], input int len);
import "DPI-C" function void c_aes128_encrypt(input  bit [127:0] key,
                                               input  bit [127:0] pt,
                                               output bit [127:0] ct);

class aes_predictor extends uvm_subscriber #(aes_in_item);
  §uvm_component_utils(aes_predictor)
  uvm_analysis_port #(aes_out_item) exp_ap;
  function new(string name, uvm_component parent); super.new(name, parent); exp_ap = new("exp_ap", this); endfunction
  function void write(aes_in_item t);
    aes_out_item e = aes_out_item::type_id::create("e");
    c_aes128_encrypt(t.key, t.plaintext, e.ciphertext);   // 呼叫 C 黃金模型
    exp_ap.write(e);
  endfunction
endclass

/* ===== C 端（ref_model.c）=====
#include "svdpi.h"
#include <stdint.h>

unsigned int c_crc32(const svOpenArrayHandle data, int len) {
    uint32_t crc = 0xFFFFFFFF;
    for (int i = 0; i < len; i++) {
        uint8_t b = *(uint8_t *)svGetArrElemPtr1(data, i);
        crc ^= b;
        for (int k = 0; k < 8; k++) crc = (crc >> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return ~crc;
}

void c_aes128_encrypt(const svBitVecVal *key, const svBitVecVal *pt, svBitVecVal *ct) {
    // svBitVecVal 是 32-bit 陣列，key[0] 是最低的 32 位元
    uint8_t k[16], p[16], c[16];
    for (int i = 0; i < 16; i++) { k[15-i] = key[i/4] >> (8*(i%4)); p[15-i] = pt[i/4] >> (8*(i%4)); }
    aes128_encrypt_block(k, p, c);          // 既有的 C 函式庫
    for (int i = 0; i < 4; i++) ct[i] = 0;
    for (int i = 0; i < 16; i++) ct[i/4] |= (uint32_t)c[15-i] << (8*(i%4));
}
*/
// VCS：vcs -sverilog -ntb_opts uvm-1.2 tb.sv ref_model.c aes.c`},

{ t: '比對器：in-order 與 out-of-order', en: 'Comparators',
h: `<p>UVM 內建兩個比對器元件，都有 <code>before_export</code>（預期）和 <code>after_export</code>（實際）：</p>
<ul><li><b>uvm_in_order_class_comparator#(T)</b>：兩邊的交易依照到達順序配對，呼叫 T 的 <code>compare()</code>。用於類別物件。</li>
<li><b>uvm_in_order_built_in_comparator#(T)</b>：用 <code>==</code> 比較，用於 int、bit 向量等內建型別。</li>
<li>統計成員：<code>m_matches</code>、<code>m_mismatches</code>；不符時會自動報 error 並印出兩邊內容。</li></ul>
<p><b>亂序（out-of-order）</b>的情況很常見：多通道 DMA、有多個 outstanding 交易的 AXI、依優先權輸出的交換器。UVM 沒有內建亂序比對器，通常自己寫，核心技巧是<b>用一個「鍵值」配對</b>：</p>
<ul><li>用關聯陣列 <code>exp[key]</code> 存預期交易，key 可以是交易 ID、位址、或封包的序號欄位。</li>
<li>每個 key 底下放一個佇列（同一個 key 可能有多筆，同一 key 內仍保持順序）。</li>
<li>實際交易到達時，用它的 key 去找；找不到就是「DUT 多送了」或「資料錯得連 key 都不對」。</li>
<li>結束時剩下的就是「DUT 漏掉了」。</li></ul>
<p>如果完全沒有可以配對的鍵，只能「在所有預期中搜尋第一個 compare 成功的」，複雜度較高，但對小規模可行。</p>`,
c: String.raw`§uvm_analysis_imp_decl(_exp)
§uvm_analysis_imp_decl(_act)

class ooo_comparator #(type T = axi_item) extends uvm_component;
  §uvm_component_param_utils(ooo_comparator#(T))
  uvm_analysis_imp_exp #(T, ooo_comparator#(T)) exp_imp;
  uvm_analysis_imp_act #(T, ooo_comparator#(T)) act_imp;

  T            exp_db[int][$];        // key（AXI ID）→ 該 ID 的預期交易佇列（同 ID 內有序）
  int unsigned n_match, n_err;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    exp_imp = new("exp_imp", this);
    act_imp = new("act_imp", this);
  endfunction

  function void write_exp(T t);
    exp_db[t.id].push_back(t);
  endfunction

  function void write_act(T t);
    T e;
    if (!exp_db.exists(t.id) || exp_db[t.id].size() == 0) begin
      §uvm_error("OOO", $sformatf("非預期的回應：%s", t.convert2string()))
      n_err++;
      return;
    end
    e = exp_db[t.id].pop_front();
    if (!t.compare(e)) begin
      §uvm_error("OOO", $sformatf("ID %0d 不符\n  exp: %s\n  act: %s", t.id, e.convert2string(), t.convert2string()))
      n_err++;
    end else n_match++;
    if (exp_db[t.id].size() == 0) exp_db.delete(t.id);
  endfunction

  function void check_phase(uvm_phase phase);
    foreach (exp_db[id])
      §uvm_error("OOO", $sformatf("ID %0d 還有 %0d 筆沒等到", id, exp_db[id].size()))
  endfunction

  function void report_phase(uvm_phase phase);
    §uvm_info("OOO", $sformatf("match=%0d error=%0d", n_match, n_err), UVM_NONE)
  endfunction
endclass`},

{ t: 'Functional coverage：在 UVM 中收集', en: 'Functional Coverage',
h: `<p><b>Code coverage</b>（行、分支、toggle、FSM）由模擬器自動收集，告訴你「RTL 的哪些程式碼被執行過」。<b>Functional coverage</b> 則是你依<b>驗證計畫（verification plan）</b>寫的，告訴你「規格裡的哪些功能情境被測過」。兩者都要達標才能下線。</p>
<p>在 UVM 裡的標準做法：</p>
<ul><li>寫一個 <b>coverage collector</b>（<code>uvm_subscriber</code>），接 monitor 的 analysis port。</li>
<li>covergroup 定義在 collector 裡，在 <code>new()</code> 建立，在 <code>write()</code> 裡 <code>sample()</code>。</li>
<li>用 config 控制是否建立（大型 regression 可以只在部分 test 收 coverage 加速）。</li></ul>
<p>covergroup 的兩種取樣方式：</p>
<ul><li>參照類別成員：covergroup 裡直接用 <code>t.addr</code>，write 裡先 <code>this.t = t;</code> 再 <code>sample()</code>（第 60 天）。</li>
<li><b>帶參數的 sample</b>：<code>covergroup cg with function sample(apb_item t);</code>，呼叫 <code>cg.sample(t)</code>。比較清楚、不需要額外的成員變數，推薦。</li></ul>
<p>重要 option：<code>option.per_instance = 1</code>（每個實體分開統計）、<code>option.goal</code>、<code>option.at_least</code>（每個 bin 至少命中幾次才算）、<code>option.weight</code>。</p>`,
c: String.raw`class uart_coverage extends uvm_subscriber #(uart_item);
  §uvm_component_utils(uart_coverage)
  uart_cfg cfg;                                     // 取樣時也想知道目前的設定

  // 帶參數的 sample：不需要額外成員
  covergroup frame_cg with function sample(uart_item t, uart_cfg c);
    option.per_instance = 1;
    option.at_least     = 2;
    cp_data   : coverpoint t.data {
      bins zero = {8'h00}; bins ones = {8'hFF}; bins ascii = {[8'h20:8'h7E]}; bins others = default;
    }
    cp_parity : coverpoint c.parity_mode;           // NONE / EVEN / ODD
    cp_stop   : coverpoint c.stop_bits { bins one = {1}; bins two = {2}; }
    cp_baud   : coverpoint c.baud {
      bins std[] = {9600, 19200, 38400, 57600, 115200};
    }
    cp_err    : coverpoint {t.parity_err, t.frame_err} {
      bins ok = {2'b00}; bins parity = {2'b10}; bins frame = {2'b01}; illegal_bins both = {2'b11};
    }
    x_cfg : cross cp_parity, cp_stop, cp_baud;      // 所有設定組合都要跑過
  endgroup

  function new(string name, uvm_component parent);
    super.new(name, parent);
    frame_cg = new();
  endfunction

  function void build_phase(uvm_phase phase);
    if (!uvm_config_db#(uart_cfg)::get(this, "", "cfg", cfg)) §uvm_fatal("CFG", "no cfg")
  endfunction

  function void write(uart_item t);
    frame_cg.sample(t, cfg);
  endfunction

  function void report_phase(uvm_phase phase);
    §uvm_info("COV", $sformatf("UART frame coverage = %0.1f%%（設定組合 = %0.1f%%）",
              frame_cg.get_inst_coverage(), frame_cg.x_cfg.get_inst_coverage()), UVM_LOW)
  endfunction
endclass`},

{ t: 'Coverage 進階：cross、binsof、transition 與 illegal', en: 'Advanced Coverage',
h: `<p>寫出「有意義」的 coverage 比寫出「很多」coverage 重要。常用的進階語法：</p>
<ul><li><b>cross</b>：兩個以上 coverpoint 的所有組合。組合數會爆炸（8 × 16 × 4 = 512），要用 <code>ignore_bins</code> 去掉不可能或不在乎的組合。</li>
<li><b>binsof / intersect</b>：在 cross 裡選取特定組合。例：<code>ignore_bins rd_no_strb = binsof(cp_dir.rd) &amp;&amp; binsof(cp_strb) intersect {[1:15]};</code></li>
<li><b>transition bins</b>：覆蓋「序列」。<code>bins idle_to_busy = (IDLE =&gt; BUSY);</code>、<code>bins burst = (WR [* 3:5]);</code>（連續 3 到 5 次）、<code>(A =&gt; B[-&gt; 2] =&gt; C)</code>。FSM 狀態轉換很適合。</li>
<li><b>illegal_bins</b>：一旦命中就報錯（模擬器會發 error）。等於在 coverage 裡順便寫了檢查，但通常建議檢查寫在 checker 裡，這裡只當作保險。</li>
<li><b>ignore_bins</b>：從統計中排除。</li>
<li><b>wildcard bins</b>：<code>wildcard bins aligned = {4'b??00};</code></li>
<li><b>with 篩選</b>：<code>bins even[] = {[0:255]} with (item % 2 == 0);</code></li></ul>
<p>覆蓋率收斂（coverage closure）的流程：跑 regression → 合併所有 test 的 coverage 資料庫 → 找出沒打到的 bin → 判斷是「測試不夠」（加 constraint 或新 test）、「不可能發生」（加 ignore 並記錄理由）、或「發現 bug」（DUT 無法到達某狀態）。第 96 天會談實務流程。</p>`,
c: String.raw`class fsm_and_bus_cov extends uvm_component;
  §uvm_component_utils(fsm_and_bus_cov)
  typedef enum bit [2:0] { IDLE, REQ, WAIT, XFER, DONE, ERR } st_e;

  covergroup fsm_cg with function sample(st_e st);
    cp_state : coverpoint st {
      bins states[]       = {IDLE, REQ, WAIT, XFER, DONE};
      illegal_bins bad    = {[6:7]};                          // 編碼裡不存在的狀態
      bins normal_path    = (IDLE => REQ => XFER => DONE => IDLE);
      bins with_wait      = (REQ => WAIT [* 1:3] => XFER);     // 等 1~3 個 cycle
      bins long_wait      = (REQ => WAIT [* 4:16]);                // 範圍上限要是常數
      bins error_recovery = (XFER => ERR => IDLE);
    }
  endgroup

  covergroup bus_cg with function sample(bit wr, bit [3:0] strb, bit [31:0] addr, int unsigned len);
    cp_dir  : coverpoint wr   { bins rd = {0}; bins wr = {1}; }
    cp_strb : coverpoint strb { bins none = {0}; bins full = {4'hF};
                                wildcard bins byte0 = {4'b???1}; bins partial = {[1:14]}; }
    cp_addr : coverpoint addr { wildcard bins aligned4 = {32'b????????????????????????????_??00};
                                bins low_page = {[0:32'hFFF]}; bins high = {[32'hFFFF_F000:$]}; }
    cp_len  : coverpoint len  { bins single = {1}; bins burst[] = {2, 4, 8, 16}; bins odd = {[3:15]} with (item % 2); }
    x_dir_strb : cross cp_dir, cp_strb {
      ignore_bins rd_strb  = binsof(cp_dir.rd) && binsof(cp_strb) intersect {[1:15]};   // 讀取時 strb 必為 0
      ignore_bins wr_nostrb = binsof(cp_dir.wr) && binsof(cp_strb.none);
    }
    x_dir_len : cross cp_dir, cp_len;
  endgroup

  function new(string name, uvm_component parent);
    super.new(name, parent);
    fsm_cg = new();
    bus_cg = new();
  endfunction
endclass`},

{ t: 'TLM 2.0 簡介：generic payload 與 b_transport', en: 'TLM 2.0',
h: `<p>前面學的 put/get/analysis 屬於 <b>TLM 1.0</b>。UVM 也實作了 <b>TLM 2.0</b>（源自 SystemC 標準），主要用途是和 SystemC 模型或虛擬平台（virtual platform）互通，以及描述記憶體映射匯流排。</p>
<p>核心概念：</p>
<ul><li><b>uvm_tlm_generic_payload（GP）</b>：通用的記憶體交易，欄位包括 command（READ/WRITE/IGNORE）、address、data（byte 陣列）、length、byte enable、streaming width、response status。不論 AXI、AHB、APB，都能用 GP 表示。</li>
<li><b>Socket</b>：initiator socket ↔ target socket，取代 port/export。</li>
<li><b>傳輸方式</b>：
  <ul><li><b>blocking transport</b>：<code>b_transport(gp, delay)</code>，一次呼叫完成整筆交易（loosely-timed，速度快）。</li>
  <li><b>non-blocking transport</b>：<code>nb_transport_fw</code> / <code>nb_transport_bw</code> 加上 phase（BEGIN_REQ、END_REQ、BEGIN_RESP、END_RESP），描述管線化時序（approximately-timed）。</li></ul></li>
<li><code>uvm_tlm_time</code> 表示 annotated delay。</li></ul>
<p>實務上，純 SystemVerilog 的 UVM 環境很少直接用 TLM 2.0。你最可能遇到它的地方是：UVM-ML / UVM-SystemC 混合驗證、虛擬平台協同模擬、以及 RAL 的某些整合方式。了解概念即可。</p>`,
c: String.raw`§include "uvm_macros.svh"
import uvm_pkg::*;

// Target：一個簡單的記憶體模型，實作 b_transport
class mem_target extends uvm_component;
  §uvm_component_utils(mem_target)
  uvm_tlm_b_target_socket #(mem_target) sock;
  byte unsigned mem[longint unsigned];
  function new(string name, uvm_component parent); super.new(name, parent); sock = new("sock", this); endfunction

  task b_transport(uvm_tlm_generic_payload gp, uvm_tlm_time delay);
    byte unsigned d[];
    longint unsigned a = gp.get_address();
    gp.get_data(d);
    if (gp.is_write()) foreach (d[i]) mem[a + i] = d[i];
    else begin
      d = new[gp.get_data_length()];
      foreach (d[i]) d[i] = mem.exists(a + i) ? mem[a + i] : 8'h00;
      gp.set_data(d);
    end
    delay.incr(10, 1ns);                           // annotated delay：10 個 1ns
    gp.set_response_status(UVM_TLM_OK_RESPONSE);
  endtask
endclass

// Initiator
class cpu_initiator extends uvm_component;
  §uvm_component_utils(cpu_initiator)
  uvm_tlm_b_initiator_socket #(uvm_tlm_generic_payload) sock;
  function new(string name, uvm_component parent); super.new(name, parent); sock = new("sock", this); endfunction

  task run_phase(uvm_phase phase);
    uvm_tlm_generic_payload gp = new("gp");
    uvm_tlm_time            t  = new("t");
    byte unsigned           d[] = '{8'hDE, 8'hAD, 8'hBE, 8'hEF};
    phase.raise_objection(this);
    gp.set_write(); gp.set_address(64'h1000); gp.set_data(d); gp.set_data_length(4);
    sock.b_transport(gp, t);
    gp.set_read();  d = new[4]; gp.set_data(d);
    sock.b_transport(gp, t);
    gp.get_data(d);
    §uvm_info("TLM2", $sformatf("讀回 %p，狀態 %s，累積延遲 %0.0f ns", d, gp.get_response_string(), t.get_realtime(1ns)), UVM_LOW)
    phase.drop_objection(this);
  endtask
endclass

class tlm2_test extends uvm_test;
  §uvm_component_utils(tlm2_test)
  cpu_initiator cpu; mem_target mem;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    cpu = cpu_initiator::type_id::create("cpu", this);
    mem = mem_target::type_id::create("mem", this);
  endfunction
  function void connect_phase(uvm_phase phase); cpu.sock.connect(mem.sock); endfunction
endclass

module tb_top; initial run_test("tlm2_test"); endmodule`},

{ t: '同步工具：uvm_event、uvm_barrier 與 pool', en: 'uvm_event & uvm_barrier',
h: `<p>SystemVerilog 的 <code>event</code> 功能有限（無法帶資料、觸發後狀態難以管理）。UVM 提供更完整的同步物件：</p>
<ul><li><b>uvm_event#(T)</b>：
  <ul><li><code>trigger(data)</code>：觸發並附帶一個物件（例如「中斷發生，這是中斷狀態」）。</li>
  <li><code>wait_trigger()</code>：等下一次觸發；<code>wait_on()</code>：若已觸發過就立刻返回（等狀態）；<code>wait_off()</code>；<code>wait_ptrigger()</code>：持續型，同一時間步內已觸發也算。</li>
  <li><code>get_trigger_data()</code>、<code>reset()</code>、<code>get_num_waiters()</code>。</li>
  <li>可以加 <code>uvm_event_callback</code>。</li></ul></li>
<li><b>uvm_barrier</b>：「等 N 個參與者都到齊才一起放行」。<code>set_threshold(n)</code>，各參與者呼叫 <code>wait_for()</code>。適合多個 agent 要同步開始某一段流量。</li>
<li><b>uvm_event_pool / uvm_barrier_pool</b>：全域的「名稱 → 物件」對照表。<code>uvm_event_pool::get_global("irq")</code> 在任何地方都能拿到同一個 event，不需要傳 handle，monitor 和 sequence 可以藉此溝通。</li></ul>
<p>典型例子：interrupt monitor 偵測到中斷時 trigger 全域事件 "irq"，ISR sequence 在背景 <code>wait_trigger()</code>，被喚醒後讀中斷狀態暫存器。</p>
<div class="uv-warn">全域 event pool 很方便，但等同於全域變數：名稱拼錯不會報錯，只會永遠等不到。名稱最好定義成 package 裡的常數字串。</div>`,
c: String.raw`// 中斷監視器 → 全域事件 → ISR sequence
class irq_monitor extends uvm_monitor;
  §uvm_component_utils(irq_monitor)
  virtual irq_if vif;
  uvm_event      irq_ev;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    irq_ev = uvm_event_pool::get_global("dut_irq");         // 全域名稱
    void'(uvm_config_db#(virtual irq_if)::get(this, "", "vif", vif));
  endfunction
  task run_phase(uvm_phase phase);
    forever begin
      @(posedge vif.irq);
      begin
        irq_info info = irq_info::type_id::create("info");
        info.line = vif.irq_line;
        irq_ev.trigger(info);                                 // 附帶資料觸發
      end
    end
  endtask
endclass

class isr_seq extends apb_base_seq;
  §uvm_object_utils(isr_seq)
  function new(string name = "isr_seq"); super.new(name); endfunction
  task body();
    uvm_event  ev = uvm_event_pool::get_global("dut_irq");
    irq_info   info;
    bit [31:0] status; bit err;
    forever begin
      ev.wait_trigger();
      $cast(info, ev.get_trigger_data());
      §uvm_info("ISR", $sformatf("中斷 line %0d", info.line), UVM_MEDIUM)
      read(32'h20, status, err);                             // 讀中斷狀態
      write(32'h24, status);                                 // 寫 1 清除
    end
  endtask
endclass

// barrier：三個 agent 都準備好才一起開始
//   uvm_barrier b = uvm_barrier_pool::get_global("start_traffic");
//   b.set_threshold(3);
//   // 每個 agent 的 sequence 裡：
//   setup();  b.wait_for();  send_traffic();`},

{ t: 'Callback：不改原始碼擴充行為', en: 'Callbacks',
h: `<p>factory override 可以換掉整個類別。如果只想在某個<b>特定點</b>插入一點行為（例如 driver 送出前修改交易、注入錯誤、收集統計），而且希望多個擴充可以疊加，就用 <b>callback</b>。</p>
<p>VIP 開發者（提供 driver 的人）要做三件事：</p>
<ol><li>定義一個 callback 基底類別 <code>my_drv_cb extends uvm_callback</code>，裡面放空的 virtual 方法（掛勾點），例如 <code>virtual task pre_drive(my_driver drv, my_item t); endtask</code>。</li>
<li>在 driver 類別裡註冊：<code>§uvm_register_cb(my_driver, my_drv_cb)</code>。</li>
<li>在 driver 的適當位置呼叫：<code>§uvm_do_callbacks(my_driver, my_drv_cb, pre_drive(this, req))</code>。</li></ol>
<p>使用者（寫 test 的人）：</p>
<ol><li>繼承 callback 類別，實作想要的行為。</li>
<li>建立物件，用 <code>uvm_callbacks#(my_driver, my_drv_cb)::add(drv, cb)</code> 掛到特定 driver 實體上（傳 null 則掛到所有實體）。</li></ol>
<p>callback vs factory override：callback 不需要繼承 driver，多個 callback 可以同時掛（依加入順序執行），可以在模擬中途 add / delete；代價是 VIP 開發者要事先預留掛勾點。商用 VIP 大量使用 callback 提供客製化能力。</p>`,
c: String.raw`// ===== VIP 開發者 =====
typedef class apb_driver;
class apb_driver_cb extends uvm_callback;
  function new(string name = "apb_driver_cb"); super.new(name); endfunction
  virtual task pre_drive(apb_driver drv, apb_item t); endtask     // 掛勾點：預設什麼都不做
  virtual function void post_drive(apb_driver drv, apb_item t); endfunction
endclass

class apb_driver extends uvm_driver #(apb_item);
  §uvm_component_utils(apb_driver)
  §uvm_register_cb(apb_driver, apb_driver_cb)                    // 註冊
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task run_phase(uvm_phase phase);
    forever begin
      seq_item_port.get_next_item(req);
      §uvm_do_callbacks(apb_driver, apb_driver_cb, pre_drive(this, req))
      drive_transfer(req);
      §uvm_do_callbacks(apb_driver, apb_driver_cb, post_drive(this, req))
      seq_item_port.item_done();
    end
  endtask
  task drive_transfer(apb_item t); /* … */ endtask
endclass

// ===== 使用者 =====
class addr_corrupt_cb extends apb_driver_cb;                      // 每 10 筆弄壞一次位址
  int unsigned n;
  function new(string name = "addr_corrupt_cb"); super.new(name); endfunction
  virtual task pre_drive(apb_driver drv, apb_item t);
    if (++n % 10 == 0) begin
      t.addr = 32'hDEAD_0000;
      §uvm_info("CB", "注入錯誤位址", UVM_LOW)
    end
  endtask
endclass

class stats_cb extends apb_driver_cb;                             // 第二個 callback 疊加上去
  int unsigned writes;
  virtual function void post_drive(apb_driver drv, apb_item t); if (t.dir == APB_WRITE) writes++; endfunction
endclass

class cb_test extends base_test;
  §uvm_component_utils(cb_test)
  addr_corrupt_cb c1 = new();
  stats_cb        c2 = new();
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void end_of_elaboration_phase(uvm_phase phase);
    uvm_callbacks#(apb_driver, apb_driver_cb)::add(env.agt.drv, c1);
    uvm_callbacks#(apb_driver, apb_driver_cb)::add(env.agt.drv, c2);
  endfunction
endclass`},

{ t: '暫存器模型 RAL 概論', en: 'Register Abstraction Layer',
h: `<p>幾乎每個 IP 都有一組<b>控制/狀態暫存器（CSR）</b>，軟體透過讀寫它們設定 IP。驗證時直接用「寫位址 0x14，值 0x0000_8003」很難懂也難維護：規格改了一個欄位位置，所有 sequence 都要改。</p>
<p><b>RAL（Register Abstraction Layer，uvm_reg 系列）</b>建立一個暫存器的<b>軟體模型</b>，讓你用名字操作：</p>
<p><code>regmodel.ctrl.enable.set(1); regmodel.ctrl.mode.set(3); regmodel.ctrl.update(status);</code></p>
<p>RAL 的組成（由小到大）：</p>
<ul><li><b>uvm_reg_field</b>：欄位（名稱、位元位置、寬度、存取權限 RW/RO/W1C…、reset 值）。</li>
<li><b>uvm_reg</b>：一個暫存器，包含多個欄位。</li>
<li><b>uvm_mem</b>：一段記憶體。</li>
<li><b>uvm_reg_block</b>：一組暫存器（通常對應一個 IP），可以巢狀（SoC block 包含多個 IP block）。</li>
<li><b>uvm_reg_map</b>：位址對應表，定義每個暫存器在哪個匯流排上的哪個位址。</li></ul>
<p>RAL 帶來的好處：</p>
<ul><li>可讀性：用名稱而非位址。</li>
<li>模型自動追蹤每個暫存器「應該是多少」（mirror），讀取時自動比對。</li>
<li>與匯流排無關：同一份 sequence 可透過 APB、AXI 或 backdoor 存取。</li>
<li>內建測試：reset 值、讀寫存取、bit bash 等都有現成的 sequence。</li>
<li>通常由工具從 IP-XACT、SystemRDL、Excel 自動產生（第 84 天）。</li></ul>`,
c: String.raw`// RAL 的整體架構（概念）
//
//   test / sequence
//        │  regmodel.ctrl.write(status, 32'h8003)
//        ▼
//   uvm_reg_block (regmodel) ── uvm_reg_map (default_map, base 0x4000_0000)
//        │                           │
//        │                     uvm_reg_adapter：reg2bus()  ── 把暫存器操作轉成 apb_item
//        ▼                           ▼
//   （前門 front-door） apb_sequencer → apb_driver → DUT
//                                                    │
//   uvm_reg_predictor ◄── bus2reg() ◄── apb_monitor ◄┘   （更新 mirror 值）
//
//   （後門 back-door） 直接透過 HDL 路徑 peek/poke DUT 內部的暫存器
//
// 與 RAL 對照的「沒有 RAL」寫法：
//   write(32'h4000_0014, 32'h0000_8003);   // 0x14 是什麼？8003 的每個位元代表什麼？
// 有 RAL：
//   regmodel.uart.lcr.word_len.set(2'b11);
//   regmodel.uart.lcr.stop_bits.set(1'b1);
//   regmodel.uart.lcr.update(status);       // 只在值有改變時才真的寫
//   regmodel.uart.lsr.mirror(status, UVM_CHECK);   // 讀取並和預期比對`},

{ t: 'uvm_reg_field：欄位與存取權限', en: 'Register Fields',
h: `<p><b>uvm_reg_field</b> 是 RAL 最小的單位。用 <code>configure()</code> 一次設定所有屬性：</p>
<p><code>field.configure(parent, size, lsb_pos, access, volatile, reset, has_reset, is_rand, individually_accessible);</code></p>
<ul><li><b>size / lsb_pos</b>：寬度與最低位元位置。</li>
<li><b>access</b>：存取策略字串，決定讀寫時 mirror 值如何變化。常見的有：
  <ul><li><code>"RW"</code>：可讀可寫。<code>"RO"</code>：唯讀（寫入無效）。<code>"WO"</code>：唯寫（讀回 0）。</li>
  <li><code>"W1C"</code>：寫 1 清除（中斷狀態常用）。<code>"W1S"</code>：寫 1 設定。<code>"RC"</code>：讀取後清除。<code>"RS"</code>：讀取後設定。</li>
  <li><code>"WRC"</code>、<code>"W0C"</code>、<code>"WO1"</code>（只能寫一次）……共 25 種以上。</li></ul></li>
<li><b>volatile</b>：DUT 會自己改變這個欄位的值（例如狀態位元、計數器），mirror 無法準確預測，讀取比對時通常要排除。</li>
<li><b>reset</b> / <b>has_reset</b>：reset 值，用於 reset 測試。</li>
<li><b>is_rand</b>：是否可以被 <code>randomize()</code>（讓暫存器值隨機化）。</li>
<li><b>individually_accessible</b>：匯流排是否支援單獨存取這個欄位（byte enable）。</li></ul>
<p>每個欄位有三個值：<b>desired</b>（你想要的，用 set 設定）、<b>mirrored</b>（模型認為 DUT 目前的值）、以及 DUT 的<b>實際值</b>。第 79 天會詳細說明。</p>`,
c: String.raw`// UART 線路控制暫存器 LCR（offset 0x0C）
//   [1:0] WLS  字長        RW  reset 0
//   [2]   STB  停止位元    RW  reset 0
//   [3]   PEN  同位檢查    RW  reset 0
//   [4]   EPS  偶同位      RW  reset 0
//   [7]   DLAB 除數存取    RW  reset 0
// 中斷狀態暫存器 ISR（offset 0x10）
//   [0]   RX_DONE         W1C  volatile
//   [1]   TX_EMPTY        W1C  volatile
//   [7:4] VERSION         RO   reset 4'h2

class uart_lcr extends uvm_reg;
  §uvm_object_utils(uart_lcr)
  rand uvm_reg_field wls, stb, pen, eps, dlab;

  function new(string name = "uart_lcr");
    super.new(name, 8, UVM_NO_COVERAGE);             // 8 位元暫存器
  endfunction

  virtual function void build();
    wls  = uvm_reg_field::type_id::create("wls");
    stb  = uvm_reg_field::type_id::create("stb");
    pen  = uvm_reg_field::type_id::create("pen");
    eps  = uvm_reg_field::type_id::create("eps");
    dlab = uvm_reg_field::type_id::create("dlab");
    //              parent size lsb access volatile reset has_rst is_rand indiv
    wls .configure(this, 2,  0,  "RW",  0,       2'h0,  1,      1,      0);
    stb .configure(this, 1,  2,  "RW",  0,       1'h0,  1,      1,      0);
    pen .configure(this, 1,  3,  "RW",  0,       1'h0,  1,      1,      0);
    eps .configure(this, 1,  4,  "RW",  0,       1'h0,  1,      1,      0);
    dlab.configure(this, 1,  7,  "RW",  0,       1'h0,  1,      1,      0);
  endfunction
endclass

class uart_isr extends uvm_reg;
  §uvm_object_utils(uart_isr)
  uvm_reg_field rx_done, tx_empty, version;
  function new(string name = "uart_isr"); super.new(name, 8, UVM_NO_COVERAGE); endfunction
  virtual function void build();
    rx_done  = uvm_reg_field::type_id::create("rx_done");
    tx_empty = uvm_reg_field::type_id::create("tx_empty");
    version  = uvm_reg_field::type_id::create("version");
    rx_done .configure(this, 1, 0, "W1C", 1, 1'h0, 1, 0, 0);   // volatile：DUT 會自己設
    tx_empty.configure(this, 1, 1, "W1C", 1, 1'h1, 1, 0, 0);
    version .configure(this, 4, 4, "RO",  0, 4'h2, 1, 0, 0);
  endfunction
endclass`},

{ t: 'uvm_reg：暫存器類別', en: 'uvm_reg',
h: `<p>昨天的範例已經看到 <b>uvm_reg</b> 的寫法：</p>
<ul><li><code>super.new(name, n_bits, has_coverage)</code>：暫存器總寬度，以及是否建立內建的 coverage 模型（<code>UVM_NO_COVERAGE</code>、<code>UVM_CVR_FIELD_VALS</code> 等）。</li>
<li>欄位宣告成 <code>rand uvm_reg_field</code>（rand 讓 <code>reg.randomize()</code> 能隨機化欄位）。</li>
<li>在 <code>build()</code>（注意：是一般 function，不是 build_phase）裡建立並 configure 欄位。</li></ul>
<p>uvm_reg 的主要 API（下面幾天會逐一使用）：</p>
<ul><li>存取 DUT：<code>write()</code>、<code>read()</code>、<code>update()</code>、<code>mirror()</code>、<code>peek()</code>、<code>poke()</code>。</li>
<li>操作模型：<code>set()</code>、<code>get()</code>（desired）、<code>get_mirrored_value()</code>、<code>predict()</code>、<code>reset()</code>、<code>needs_update()</code>。</li>
<li>資訊：<code>get_address()</code>、<code>get_offset()</code>、<code>get_fields()</code>、<code>get_n_bits()</code>、<code>get_rights()</code>。</li></ul>
<p>暫存器也可以有自己的 constraint（例如「當 PEN=0 時 EPS 必須為 0」），這樣 <code>randomize()</code> 出來的設定值才合法。</p>
<p>對於重複的暫存器（例如 32 個通道各有一組設定），可以用暫存器陣列或<b>暫存器檔（uvm_reg_file）</b>來組織。</p>`,
c: String.raw`class dma_ch_ctrl extends uvm_reg;
  §uvm_object_utils(dma_ch_ctrl)
  rand uvm_reg_field en, dir, burst, prio;
  uvm_reg_field      busy;                                     // 唯讀狀態，不隨機

  // 暫存器層級的約束：合法的設定組合
  constraint c_burst { burst.value inside {0, 1, 2, 3}; }
  constraint c_prio  { (burst.value == 3) -> (prio.value != 0); }

  function new(string name = "dma_ch_ctrl");
    super.new(name, 32, UVM_CVR_FIELD_VALS);                    // 收集欄位值的 coverage
  endfunction

  virtual function void build();
    en    = uvm_reg_field::type_id::create("en");
    dir   = uvm_reg_field::type_id::create("dir");
    burst = uvm_reg_field::type_id::create("burst");
    prio  = uvm_reg_field::type_id::create("prio");
    busy  = uvm_reg_field::type_id::create("busy");
    en   .configure(this, 1,  0, "RW", 0, 0, 1, 1, 0);
    dir  .configure(this, 1,  1, "RW", 0, 0, 1, 1, 0);
    burst.configure(this, 2,  4, "RW", 0, 0, 1, 1, 0);
    prio .configure(this, 3,  8, "RW", 0, 0, 1, 1, 0);
    busy .configure(this, 1, 31, "RO", 1, 0, 1, 0, 0);
  endfunction
endclass

// 一組重複的暫存器：用 uvm_reg_file 包起來
class dma_channel extends uvm_reg_file;
  §uvm_object_utils(dma_channel)
  rand dma_ch_ctrl ctrl;
  rand uvm_reg     src, dst;                                     // 純 32 位元 RW（簡化：用通用類別）
  function new(string name = "dma_channel"); super.new(name); endfunction
  virtual function void build(uvm_reg_block blk, uvm_reg_file parent = null);
    ctrl = dma_ch_ctrl::type_id::create("ctrl");
    ctrl.configure(blk, this, "");
    ctrl.build();
    // （src/dst 也同樣 create、configure、build，略）
  endfunction
  // 在 block 裡：ctrl 的位址 = map 中 add_reg 指定的 offset（每個通道相差 0x10）
endclass`},

{ t: 'uvm_reg_block 與 uvm_reg_map', en: 'Register Blocks & Maps',
h: `<p><b>uvm_reg_block</b> 把暫存器組織起來，是 test 實際拿在手上的「regmodel」。它的 <code>build()</code> 要做的事：</p>
<ol><li>建立位址對應表：<code>default_map = create_map("default_map", base_addr, n_bytes, endian);</code>（n_bytes 是匯流排寬度，例如 4 代表 32 位元匯流排）。</li>
<li>對每個暫存器：<code>create</code> → <code>configure(this, null, hdl_path)</code> → <code>build()</code> → <code>default_map.add_reg(reg, offset, rights)</code>。</li>
<li>記憶體用 <code>add_mem()</code>；子 block 用 <code>add_submap()</code>。</li>
<li>最後由<b>最上層</b>的 block 呼叫 <code>lock_model()</code>：鎖定模型，之後不能再新增，並建立位址查詢表。子 block 不要自己 lock。</li></ol>
<p>一個 block 可以有<b>多個 map</b>：例如同一組暫存器可以從 APB（CPU 端）和 JTAG（除錯端）兩條匯流排存取，位址可以不同。</p>
<p>階層化的 SoC：頂層 block 包含 uart0、uart1、dma 等子 block，每個子 block 的 map 用 <code>add_submap(sub.default_map, offset)</code> 加到頂層 map 的特定位址。</p>
<p>常用查詢：<code>get_reg_by_name("lcr")</code>、<code>get_registers(regs)</code>、<code>default_map.get_reg_by_offset(addr)</code>、<code>print()</code>。</p>`,
c: String.raw`class uart_reg_block extends uvm_reg_block;
  §uvm_object_utils(uart_reg_block)
  rand uart_lcr lcr;
  rand uart_isr isr;
  rand uvm_reg  dll, dlm;                    // 除數暫存器
  uvm_mem       tx_fifo;

  function new(string name = "uart_reg_block"); super.new(name, UVM_NO_COVERAGE); endfunction

  virtual function void build();
    default_map = create_map("default_map", 'h0, 1, UVM_LITTLE_ENDIAN);   // 8 位元匯流排

    lcr = uart_lcr::type_id::create("lcr");
    lcr.configure(this, null, "lcr_q");      // 第三個參數：backdoor 用的 HDL 路徑（相對於 block）
    lcr.build();
    default_map.add_reg(lcr, 'h0C, "RW");

    isr = uart_isr::type_id::create("isr");
    isr.configure(this, null, "isr_q");
    isr.build();
    default_map.add_reg(isr, 'h10, "RW");

    tx_fifo = new("tx_fifo", 16, 8, "WO");   // 16 個 8 位元項目
    tx_fifo.configure(this, "tx_mem");
    default_map.add_mem(tx_fifo, 'h40);

    add_hdl_path("tb_top.dut.u_uart_regs");  // 整個 block 的 HDL 根路徑
    // lock_model() 只由「最上層」的 block 呼叫（單獨使用時由 env 呼叫，見第 76 天）
  endfunction
endclass

// SoC 層級：兩個 UART 掛在不同位址
class soc_reg_block extends uvm_reg_block;
  §uvm_object_utils(soc_reg_block)
  rand uart_reg_block uart0, uart1;
  function new(string name = "soc_reg_block"); super.new(name); endfunction
  virtual function void build();
    default_map = create_map("default_map", 'h4000_0000, 4, UVM_LITTLE_ENDIAN);
    uart0 = uart_reg_block::type_id::create("uart0");
    uart0.configure(this, "u_uart0");
    uart0.build();
    default_map.add_submap(uart0.default_map, 'h0000);
    uart1 = uart_reg_block::type_id::create("uart1");
    uart1.configure(this, "u_uart1");
    uart1.build();
    default_map.add_submap(uart1.default_map, 'h1000);
    lock_model();
  endfunction
endclass
// uart1.lcr 的位址 = 0x4000_0000 + 0x1000 + 0x0C`},

{ t: 'Adapter：reg2bus 與 bus2reg', en: 'Register Adapter',
h: `<p>RAL 模型只知道「讀/寫 某位址 某資料」這種抽象操作（<code>uvm_reg_bus_op</code> 結構），不知道 APB 還是 AXI。<b>Adapter</b>（繼承 <code>uvm_reg_adapter</code>）負責雙向轉換：</p>
<ul><li><b>reg2bus(rw)</b>：把 <code>uvm_reg_bus_op</code>（kind、addr、data、n_bits、byte_en）轉成你的匯流排交易（例如 apb_item），回傳給 RAL，RAL 再把它送到 sequencer 上執行。</li>
<li><b>bus2reg(bus_item, rw)</b>：反向，把匯流排交易（讀回資料、錯誤狀態）填回 <code>uvm_reg_bus_op</code>。給 RAL 取得讀取結果，或給 predictor 更新 mirror。</li></ul>
<p>Adapter 的兩個重要設定：</p>
<ul><li><code>supports_byte_enable</code>：匯流排是否支援部分位元組寫入。</li>
<li><code>provides_responses</code>：driver 是否會送回獨立的 response 物件（第 42 天）。如果 driver 把讀回值直接寫在 req 裡，設為 0；如果 driver 用 put_response，設為 1，否則 RAL 會永遠等不到回應。</li></ul>
<p>Adapter 只是轉換器，不是 component（它繼承 uvm_object），通常在 env 裡建立，再透過 <code>map.set_sequencer(sqr, adapter)</code> 綁到 RAL 的 map 上。</p>`,
c: String.raw`class reg2apb_adapter extends uvm_reg_adapter;
  §uvm_object_utils(reg2apb_adapter)

  function new(string name = "reg2apb_adapter");
    super.new(name);
    supports_byte_enable = 1;
    provides_responses   = 0;                // driver 把 rdata 寫回同一個 req
  endfunction

  // RAL 操作 → APB 交易
  virtual function uvm_sequence_item reg2bus(const ref uvm_reg_bus_op rw);
    apb_item t = apb_item::type_id::create("t");
    t.dir   = (rw.kind == UVM_WRITE) ? APB_WRITE : APB_READ;
    t.addr  = rw.addr;
    t.wdata = rw.data;
    t.pstrb = (rw.kind == UVM_WRITE) ? rw.byte_en[3:0] : 4'h0;
    t.idle_cycles = 0;
    return t;
  endfunction

  // APB 交易 → RAL 操作（讀回值與狀態）
  virtual function void bus2reg(uvm_sequence_item bus_item, ref uvm_reg_bus_op rw);
    apb_item t;
    if (!$cast(t, bus_item)) begin
      §uvm_fatal("ADAPT", "bus2reg 收到的不是 apb_item")
      return;
    end
    rw.kind    = (t.dir == APB_WRITE) ? UVM_WRITE : UVM_READ;
    rw.addr    = t.addr;
    rw.data    = (t.dir == APB_WRITE) ? t.wdata : t.rdata;
    rw.byte_en = t.pstrb;
    rw.status  = t.slverr ? UVM_NOT_OK : UVM_IS_OK;
  endfunction
endclass

// env 的 connect_phase：
//   regmodel.default_map.set_sequencer(apb_agt.sqr, adapter);`},

{ t: 'Predictor：讓 mirror 跟上 DUT', en: 'Register Predictor',
h: `<p>RAL 的 mirror 值要怎麼保持正確？有三種模式：</p>
<ul><li><b>Implicit（auto）prediction</b>：<code>map.set_auto_predict(1)</code>。RAL 自己透過前門讀寫時，就順便更新 mirror。最簡單，但<b>看不到其他人的存取</b>（例如另一個 sequence 直接在 APB sequencer 上寫暫存器、或 CPU 模型存取），mirror 會不同步。</li>
<li><b>Explicit prediction</b>（推薦）：在 env 裡放一個 <b>uvm_reg_predictor#(apb_item)</b>，接在 bus monitor 的 analysis port 上。不管是誰發起的匯流排交易，只要 monitor 看到，predictor 就用 adapter 的 bus2reg 轉換，並更新對應暫存器的 mirror。這是最可靠的方式。</li>
<li><b>Passive</b>：只有 predictor，沒有 RAL 主動存取（例如 DUT 的暫存器由真正的 CPU RTL 存取，testbench 只觀察）。</li></ul>
<p>設定 explicit predictor 的步驟：</p>
<ol><li>建立 <code>uvm_reg_predictor#(apb_item)</code>。</li>
<li>設定 <code>predictor.map = regmodel.default_map;</code> 和 <code>predictor.adapter = adapter;</code>。</li>
<li>連接 <code>apb_agt.ap.connect(predictor.bus_in);</code>。</li>
<li>關掉 auto predict：<code>regmodel.default_map.set_auto_predict(0);</code>。</li></ol>`,
c: String.raw`class uart_env extends uvm_env;
  §uvm_component_utils(uart_env)

  apb_agent                    apb_agt;
  uart_reg_block               regmodel;
  reg2apb_adapter              adapter;
  uvm_reg_predictor #(apb_item) predictor;

  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    apb_agt = apb_agent::type_id::create("apb_agt", this);

    // RAL 模型：可以由 test 建好傳進來，這裡示範 env 自己建
    if (!uvm_config_db#(uart_reg_block)::get(this, "", "regmodel", regmodel)) begin
      regmodel = uart_reg_block::type_id::create("regmodel");
      regmodel.build();
      regmodel.lock_model();                       // 最上層 block 建好後鎖定
    end
    adapter   = reg2apb_adapter::type_id::create("adapter");
    predictor = uvm_reg_predictor#(apb_item)::type_id::create("predictor", this);
  endfunction

  function void connect_phase(uvm_phase phase);
    regmodel.default_map.set_sequencer(apb_agt.sqr, adapter);   // 前門路徑
    regmodel.default_map.set_auto_predict(0);                   // 改用 explicit
    predictor.map     = regmodel.default_map;
    predictor.adapter = adapter;
    apb_agt.ap.connect(predictor.bus_in);                       // monitor 看到的都會更新 mirror
  endfunction

  function void end_of_elaboration_phase(uvm_phase phase);
    regmodel.print();
  endfunction
endclass`},

{ t: 'Front-door 存取：write、read、update', en: 'Front-door Access',
h: `<p><b>前門（front-door）</b>存取是透過真正的匯流排協定讀寫暫存器，和軟體在晶片上做的事一樣，所以能驗證匯流排介面、位址解碼、存取權限等。</p>
<p>常用 API（都是 task，第一個參數是 output 的 status）：</p>
<ul><li><code>reg.write(status, value)</code>：寫入整個暫存器，並更新 desired 和 mirror。</li>
<li><code>reg.read(status, value)</code>：讀取，value 是 DUT 回傳的實際值，mirror 會依存取策略更新（例如 RC 讀後變 0）。</li>
<li><code>reg.update(status)</code>：如果 desired ≠ mirror（<code>needs_update()</code>），才把 desired 寫進 DUT。配合 <code>field.set()</code> 修改個別欄位，只送出必要的寫入。</li>
<li><code>reg.mirror(status, UVM_CHECK)</code>：讀取 DUT，並<b>和 mirror 比對</b>，不符時自動報錯（volatile 欄位會被排除），然後把 mirror 更新為讀到的值。</li>
<li>欄位層級：<code>field.write()</code>、<code>field.read()</code>：如果匯流排不支援單獨存取欄位，RAL 會自動讀-改-寫。</li></ul>
<p>選擇性參數：<code>.path(UVM_FRONTDOOR / UVM_BACKDOOR)</code>、<code>.map(...)</code>（多個 map 時）、<code>.parent(this)</code>（傳入目前的 sequence，讓交易掛在正確的 sequence 下，也讓 priority/lock 生效）。</p>
<p>status 一定要檢查：<code>UVM_IS_OK</code>、<code>UVM_NOT_OK</code>（例如 slverr）、<code>UVM_HAS_X</code>。</p>`,
c: String.raw`class uart_config_seq extends uvm_reg_sequence;            // RAL sequence 慣用的基底
  §uvm_object_utils(uart_config_seq)
  uart_reg_block rm;
  rand bit [15:0] divisor;
  constraint c { divisor inside {[1:16'h0400]}; }
  function new(string name = "uart_config_seq"); super.new(name); endfunction

  task body();
    uvm_status_e   status;
    uvm_reg_data_t v;
    if (!$cast(rm, model)) §uvm_fatal("RAL", "model 不是 uart_reg_block")

    // 1. 設定除數：DLAB=1 才能存取 DLL/DLM
    rm.lcr.dlab.set(1);
    rm.lcr.update(status, .parent(this));
    rm.dll.write(status, divisor[7:0],  .parent(this));
    rm.dlm.write(status, divisor[15:8], .parent(this));

    // 2. 設定字元格式：8N1，再關掉 DLAB
    rm.lcr.wls.set(2'b11);
    rm.lcr.stb.set(0);
    rm.lcr.pen.set(0);
    rm.lcr.dlab.set(0);
    rm.lcr.update(status, .parent(this));                 // 只寫一次
    if (status != UVM_IS_OK) §uvm_error("RAL", "寫 LCR 失敗")

    // 3. 讀回檢查
    rm.lcr.mirror(status, UVM_CHECK, .parent(this));      // 不符會自動報錯
    rm.isr.read(status, v, .parent(this));
    §uvm_info("RAL", $sformatf("VERSION = %0h", rm.isr.version.get_mirrored_value()), UVM_LOW)
  endtask
endclass

// test 裡：
//   uart_config_seq s = uart_config_seq::type_id::create("s");
//   s.model = env.regmodel;
//   void'(s.randomize());
//   s.start(env.apb_agt.sqr);`},

{ t: 'Back-door 存取：hdl_path、peek、poke', en: 'Back-door Access',
h: `<p><b>後門（back-door）</b>存取直接透過 HDL 路徑讀寫 DUT 內部的暫存器（使用模擬器的 <code>uvm_hdl_deposit</code> / <code>uvm_hdl_read</code>，底層是 VPI/DPI），<b>不經過匯流排、不消耗模擬時間</b>。</p>
<p>用途：</p>
<ul><li><b>加速</b>：初始化幾千個暫存器或整塊記憶體，前門要幾萬個 cycle，後門瞬間完成。</li>
<li><b>檢查</b>：直接讀內部值，確認前門寫入真的寫到正確的暫存器（而不是位址解碼錯，寫到別的地方）。</li>
<li><b>製造情境</b>：把某個唯讀的狀態暫存器直接改成特定值，測試軟體的錯誤處理流程。</li></ul>
<p>兩組 API：</p>
<ul><li><code>write/read(..., .path(UVM_BACKDOOR))</code>：<b>模擬</b>前門的行為（依存取策略，例如對 W1C 欄位寫 1 會清除）。</li>
<li><code>poke()</code> / <code>peek()</code>：<b>原始</b>存取，完全不管存取策略，直接放值、取值。</li></ul>
<p>設定 HDL 路徑：在 configure 時給暫存器的路徑片段，在 block 用 <code>add_hdl_path()</code> 設根路徑，RAL 會串起來（例如 <code>tb_top.dut.u_uart_regs.lcr_q</code>）。欄位分散在不同訊號時，用 <code>add_hdl_path_slice(name, offset, size)</code>。</p>
<div class="uv-warn">後門路徑寫錯是最常見的問題，而且編譯時不會發現。建議跑一次內建的 <code>uvm_reg_mem_hdl_paths_seq</code> 檢查所有路徑是否存在。合成後的 gate-level 模擬中，暫存器名稱會改變，後門路徑也要換一套。部分模擬器需要開啟存取權限（例如 VCS 的 <code>-debug_access+r+w</code> 或 Xcelium 的 <code>-access +rw</code>）。</div>`,
c: String.raw`class backdoor_demo_seq extends uvm_reg_sequence;
  §uvm_object_utils(backdoor_demo_seq)
  uart_reg_block rm;
  function new(string name = "backdoor_demo_seq"); super.new(name); endfunction

  task body();
    uvm_status_e   st;
    uvm_reg_data_t v;
    $cast(rm, model);

    // 1. 前門寫、後門讀：確認寫到了正確的實體暫存器
    rm.lcr.write(st, 8'h1B, .parent(this));
    rm.lcr.peek(st, v);                               // 不耗時、不走匯流排
    if (v != 8'h1B) §uvm_error("BD", $sformatf("前門寫 1B，內部實際是 %0h（位址解碼錯？）", v))

    // 2. 後門製造情境：讓中斷狀態變成「RX 完成」
    rm.isr.poke(st, 8'h21);                           // 原始寫入（W1C 規則不適用）
    rm.isr.mirror(st, UVM_NO_CHECK, .parent(this));   // 前門讀回，同步 mirror

    // 3. 用後門快速初始化整塊記憶體
    for (int i = 0; i < rm.tx_fifo.get_size(); i++)
      rm.tx_fifo.poke(st, i, i * 3);

    // 4. backdoor write：依存取策略模擬（對 W1C 寫 1 = 清除）
    rm.isr.write(st, 8'h01, .path(UVM_BACKDOOR), .parent(this));
  endtask
endclass

// 欄位分散在不同 RTL 訊號時：
//   lcr.configure(this, null, "");
//   lcr.add_hdl_path_slice("wls_q",  0, 2);
//   lcr.add_hdl_path_slice("stb_q",  2, 1);
//   lcr.add_hdl_path_slice("pen_q",  3, 1);
// 檢查所有路徑：
//   uvm_reg_mem_hdl_paths_seq chk = new("chk"); chk.model = regmodel; chk.start(null);`},

{ t: 'Mirror、desired、predict 與 set/get', en: 'Mirror & Desired Values',
h: `<p>RAL 中每個欄位同時記著兩個值，搞懂它們是正確使用 RAL 的關鍵：</p>
<ul><li><b>desired value（期望值）</b>：「我想要 DUT 變成什麼」。<code>set()</code> 只改這個值，不碰 DUT；<code>get()</code> 讀這個值。<code>update()</code> 會把 desired 寫進 DUT。</li>
<li><b>mirrored value（鏡像值）</b>：「模型認為 DUT 現在是什麼」。在前門/後門存取或 predictor 觀察到匯流排交易時，依存取策略更新。用 <code>get_mirrored_value()</code> 讀取。</li></ul>
<p>常用操作的影響：</p>
<table class="uv-t"><tr><th>操作</th><th>碰 DUT？</th><th>desired</th><th>mirror</th></tr>
<tr><td>set(v)</td><td>否</td><td>= v</td><td>不變</td></tr>
<tr><td>update()</td><td>寫</td><td>不變</td><td>= desired</td></tr>
<tr><td>write(v)</td><td>寫</td><td>= v</td><td>依策略</td></tr>
<tr><td>read()</td><td>讀</td><td>依策略</td><td>依讀回值</td></tr>
<tr><td>mirror(UVM_CHECK)</td><td>讀</td><td>-</td><td>先比對，再 = 讀回值</td></tr>
<tr><td>predict(v)</td><td>否</td><td>= v</td><td>= v</td></tr>
<tr><td>reset()</td><td>否</td><td>= reset 值</td><td>= reset 值</td></tr>
<tr><td>randomize()</td><td>否</td><td>隨機</td><td>不變</td></tr></table>
<p><b>predict()</b> 用在「DUT 會自己改變暫存器」的情況：例如 scoreboard 知道一個封包傳完後，狀態暫存器的 DONE 位元應該變成 1，就呼叫 <code>rm.status.done.predict(1)</code>，之後的 <code>mirror(UVM_CHECK)</code> 就會檢查這件事。</p>
<p>reset 發生時要呼叫 <code>regmodel.reset()</code>，讓模型也回到 reset 值。</p>`,
c: String.raw`task mirror_demo(uart_reg_block rm, uvm_sequence_base parent);
  uvm_status_e st;
  uvm_reg_data_t v;

  rm.reset();                                    // 模型回到 reset 值（DUT 也剛 reset 完）
  $display("desired=%0h mirror=%0h", rm.lcr.get(), rm.lcr.get_mirrored_value());   // 0 / 0

  rm.lcr.wls.set(3);                             // 只改 desired
  $display("needs_update=%0d", rm.lcr.needs_update());                            // 1
  $display("desired=%0h mirror=%0h", rm.lcr.get(), rm.lcr.get_mirrored_value());   // 3 / 0

  rm.lcr.update(st, .parent(parent));            // 寫入 DUT
  $display("desired=%0h mirror=%0h", rm.lcr.get(), rm.lcr.get_mirrored_value());   // 3 / 3

  // 隨機化整個暫存器（遵守 constraint），再一次寫入
  void'(rm.lcr.randomize());
  rm.lcr.update(st, .parent(parent));

  // DUT 自己會改變的值：由 testbench 預測
  // （例如 scoreboard 知道一個字元收完了，RX_DONE 應該被設為 1）
  void'(rm.isr.rx_done.predict(1));
  rm.isr.mirror(st, UVM_CHECK, .parent(parent)); // 讀回應該是 1，否則報錯
                                                 // ※ volatile 欄位預設不檢查；要檢查請先呼叫
                                                 //   rm.isr.rx_done.set_compare(UVM_CHECK)

  // 讀取 W1C 欄位後寫 1 清除
  rm.isr.write(st, 8'h01, .parent(parent));
  $display("rx_done mirror = %0d", rm.isr.rx_done.get_mirrored_value());           // 0
endtask`},

{ t: '內建暫存器測試 sequence', en: 'Built-in Register Sequences',
h: `<p>有了 RAL 模型，UVM 提供一組<b>現成的暫存器測試</b>，幾乎不用寫程式就能驗證所有暫存器的基本行為：</p>
<ul><li><b>uvm_reg_hw_reset_seq</b>：reset 後讀取每個暫存器，檢查是否等於 reset 值。</li>
<li><b>uvm_reg_bit_bash_seq</b>：對每個可寫的位元輪流寫 1、寫 0 並讀回，檢查每個位元都能獨立控制、存取權限正確（例如 RO 位元寫不進去）。</li>
<li><b>uvm_reg_access_seq</b>：前門寫、後門讀，以及後門寫、前門讀，確認兩條路徑一致（同時驗證位址和 HDL 路徑）。</li>
<li><b>uvm_mem_walk_seq</b>：記憶體的 walking-ones 測試。</li>
<li><b>uvm_mem_access_seq</b>：記憶體的前門/後門一致性。</li>
<li><b>uvm_reg_shared_access_seq</b>：同一個暫存器從多個 map 存取的一致性。</li>
<li><b>uvm_reg_mem_built_in_seq</b>：把上面全部跑一遍。</li>
<li><b>uvm_reg_mem_hdl_paths_seq</b>：只檢查 HDL 路徑是否存在。</li></ul>
<p>排除某些暫存器：有些暫存器不能隨便亂寫（例如會觸發 DMA、重設系統、或寫了會讓匯流排鎖死），用 resource_db 標記：</p>
<p><code>uvm_resource_db#(bit)::set({"REG::", rm.ctrl.get_full_name()}, "NO_REG_BIT_BASH_TEST", 1, this);</code></p>
<p>對應的名稱有 <code>NO_REG_TESTS</code>（全部排除）、<code>NO_REG_HW_RESET_TEST</code>、<code>NO_REG_BIT_BASH_TEST</code>、<code>NO_REG_ACCESS_TEST</code>、<code>NO_MEM_TESTS</code> 等。</p>`,
c: String.raw`class reg_builtin_test extends base_test;
  §uvm_component_utils(reg_builtin_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void end_of_elaboration_phase(uvm_phase phase);
    super.end_of_elaboration_phase(phase);
    // 排除會造成副作用的暫存器
    uvm_resource_db#(bit)::set({"REG::", env.regmodel.ctrl.get_full_name()},
                               "NO_REG_BIT_BASH_TEST", 1, this);
    uvm_resource_db#(bit)::set({"REG::", env.regmodel.soft_reset.get_full_name()},
                               "NO_REG_TESTS", 1, this);
    // 唯寫的 FIFO 記憶體不做 walk 測試
    uvm_resource_db#(bit)::set({"REG::", env.regmodel.tx_fifo.get_full_name()},
                               "NO_MEM_TESTS", 1, this);
  endfunction

  task run_main(uvm_phase phase);
    uvm_reg_hw_reset_seq  rst_seq  = uvm_reg_hw_reset_seq::type_id::create("rst_seq");
    uvm_reg_bit_bash_seq  bash_seq = uvm_reg_bit_bash_seq::type_id::create("bash_seq");
    uvm_reg_access_seq    acc_seq  = uvm_reg_access_seq::type_id::create("acc_seq");

    rst_seq.model = env.regmodel;
    rst_seq.start(null);                    // reg sequence 透過 map 綁定的 sequencer 執行

    bash_seq.model = env.regmodel;
    bash_seq.start(null);

    env.regmodel.reset();                   // bit bash 改了很多值，先把模型恢復
    apply_reset();                          // 也要讓 DUT 真的 reset（假設 base_test 提供）
    acc_seq.model = env.regmodel;
    acc_seq.start(null);
  endtask
endclass
// 註：這些 sequence 會讀到 volatile 欄位；必要時對那些欄位呼叫 set_compare(UVM_NO_CHECK)。`}
);
// ================= 100 天學 UVM：第 81–100 天（RAL 進階 → 除錯與流程 → APB 專案） =================
window.UVM_D = window.UVM_D || [];
window.UVM_D.push(
{ t: 'uvm_mem：記憶體模型與 burst 存取', en: 'Memories in RAL',
h: `<p>暫存器是一個一個定義的，但 DUT 裡的 <b>SRAM、FIFO、查表（LUT）</b>可能有幾千幾萬個項目，不可能逐一建立 uvm_reg。這時用 <b>uvm_mem</b>：</p>
<ul><li><code>new(name, size, n_bits, access, has_coverage)</code>：size 是項目數，n_bits 是每個項目的寬度。</li>
<li><code>configure(parent_block, hdl_path)</code>，再用 <code>map.add_mem(mem, offset)</code> 加入位址空間。</li></ul>
<p>和 uvm_reg 最大的不同：<b>uvm_mem 沒有 mirror</b>。記憶體太大，模型不追蹤內容，所以沒有 <code>mirror()</code>、<code>update()</code>、<code>set()</code>。要檢查內容，就自己記錄寫了什麼（例如 scoreboard 用關聯陣列）。</p>
<p>API（都要傳 offset，也就是項目索引，不是位元組位址）：</p>
<ul><li><code>write(status, offset, value)</code>、<code>read(status, offset, value)</code>。</li>
<li><code>burst_write(status, offset, value[])</code>、<code>burst_read(status, offset, value[])</code>：連續多個項目，adapter 可以轉成匯流排的 burst 交易。</li>
<li><code>peek(status, offset, value)</code>、<code>poke(...)</code>：後門。</li>
<li><code>get_size()</code>、<code>get_n_bits()</code>、<code>get_address(offset)</code>。</li></ul>
<p>進階：<b>uvm_mem_mam</b>（Memory Allocation Manager）可以在記憶體中動態配置不重疊的區段，適合 DMA 測試「隨機找一塊空間當來源、另一塊當目的地」。</p>`,
c: String.raw`class mem_test_seq extends uvm_reg_sequence;
  §uvm_object_utils(mem_test_seq)
  soc_reg_block rm;                                   // 假設裡面有 uvm_mem sram（1024 × 32）
  function new(string name = "mem_test_seq"); super.new(name); endfunction

  task body();
    uvm_status_e   st;
    uvm_reg_data_t wr[], rd[], v;
    bit [31:0]     shadow[int];                       // 自己記錄寫入的內容
    $cast(rm, model);

    // 1. 單筆存取
    rm.sram.write(st, 10, 32'hCAFE_F00D, .parent(this));
    rm.sram.read (st, 10, v, .parent(this));
    if (v != 32'hCAFE_F00D) §uvm_error("MEM", "單筆讀寫不符")

    // 2. burst：一次寫 16 個項目
    wr = new[16];
    foreach (wr[i]) begin wr[i] = $urandom(); shadow[100 + i] = wr[i]; end
    rm.sram.burst_write(st, 100, wr, .parent(this));
    rm.sram.burst_read (st, 100, rd, .parent(this));
    foreach (rd[i]) if (rd[i] != shadow[100 + i]) §uvm_error("MEM", $sformatf("burst[%0d] 不符", i))

    // 3. 用後門快速填滿，再用前門抽查
    for (int i = 0; i < rm.sram.get_size(); i++) rm.sram.poke(st, i, i ^ 32'h5A5A_5A5A);
    repeat (20) begin
      int unsigned k = $urandom_range(rm.sram.get_size() - 1);
      rm.sram.read(st, k, v, .parent(this));
      if (v != (k ^ 32'h5A5A_5A5A)) §uvm_error("MEM", $sformatf("sram[%0d] = %h", k, v))
    end
    §uvm_info("MEM", $sformatf("sram[0] 的匯流排位址 = %h", rm.sram.get_address(0)), UVM_LOW)
  endtask
endclass

// 用 MAM 配置不重疊的區段（DMA 測試）
//   uvm_mem_mam_cfg c = new; c.n_bytes = 4; c.start_offset = 0; c.end_offset = 1023;
//   uvm_mem_mam mam = new("mam", c, rm.sram);
//   uvm_mem_region src = mam.request_region(64);   // 隨機位置的 64 個項目
//   uvm_mem_region dst = mam.request_region(64);   // 保證不和 src 重疊
//   …  mam.release_region(src);`},

{ t: '暫存器 coverage', en: 'Register Coverage',
h: `<p>RAL 可以自動收集兩類暫存器覆蓋率：</p>
<ul><li><b>UVM_CVR_ADDR_MAP</b>：每個暫存器位址有沒有被讀過、寫過。</li>
<li><b>UVM_CVR_FIELD_VALS</b>：每個欄位出現過哪些值。</li>
<li>（<code>UVM_CVR_REG_BITS</code>：每個位元有沒有被寫過 0 和 1。）</li></ul>
<p>啟用要三個條件都成立：</p>
<ol><li>建立模型之前，允許建立 coverage：<code>uvm_reg::include_coverage("*", UVM_CVR_ALL);</code></li>
<li>暫存器或 block 的建構子 <code>super.new(name, n_bits, UVM_CVR_FIELD_VALS)</code> 宣告自己<b>支援</b>哪些 coverage，並在 new 裡判斷 <code>has_coverage(UVM_CVR_FIELD_VALS)</code> 後建立 covergroup。</li>
<li>執行前開啟取樣：<code>regmodel.set_coverage(UVM_CVR_ALL);</code></li></ol>
<p>內建的 uvm_reg / uvm_reg_block 其實<b>沒有提供 covergroup 的內容</b>，只提供框架：你要覆寫 <code>sample(data, byte_en, is_read, map)</code>（每次存取時被呼叫）和 <code>sample_values()</code>（呼叫 <code>reg.sample_values()</code> 時取樣目前的 mirror 值）。暫存器產生工具（第 84 天）通常會自動產生這些 covergroup。</p>
<p>實務上，暫存器 coverage 主要回答兩個問題：「每個暫存器都被存取過嗎？」以及「重要的設定欄位值都試過嗎？」後者通常更有價值，而且最好和功能 coverage 交叉（例如「每種 baud 設定下都成功傳輸過」）。</p>`,
c: String.raw`class ctrl_reg extends uvm_reg;
  §uvm_object_utils(ctrl_reg)
  rand uvm_reg_field en, mode, irq_en;

  covergroup cg_vals;                                  // 欄位值的覆蓋率
    option.per_instance = 1;
    cp_en   : coverpoint en.value[0];
    cp_mode : coverpoint mode.value[1:0] { bins m[] = {[0:3]}; }
    cp_irq  : coverpoint irq_en.value[0];
    x_mode_irq : cross cp_mode, cp_irq;
  endgroup

  covergroup cg_access with function sample(bit is_read);
    coverpoint is_read { bins rd = {1}; bins wr = {0}; }
  endgroup

  function new(string name = "ctrl_reg");
    super.new(name, 32, build_coverage(UVM_CVR_FIELD_VALS | UVM_CVR_ADDR_MAP));
    if (has_coverage(UVM_CVR_FIELD_VALS)) cg_vals   = new();
    if (has_coverage(UVM_CVR_ADDR_MAP))   cg_access = new();
  endfunction

  virtual function void build();
    en     = uvm_reg_field::type_id::create("en");
    mode   = uvm_reg_field::type_id::create("mode");
    irq_en = uvm_reg_field::type_id::create("irq_en");
    en    .configure(this, 1, 0, "RW", 0, 0, 1, 1, 0);
    mode  .configure(this, 2, 1, "RW", 0, 0, 1, 1, 0);
    irq_en.configure(this, 1, 3, "RW", 0, 0, 1, 1, 0);
  endfunction

  // 每次前門/後門存取時由 RAL 呼叫
  virtual function void sample(uvm_reg_data_t data, uvm_reg_data_t byte_en, bit is_read, uvm_reg_map map);
    if (get_coverage(UVM_CVR_ADDR_MAP)) cg_access.sample(is_read);
  endfunction
  // 呼叫 reg.sample_values() 時取樣欄位的 mirror 值
  virtual function void sample_values();
    super.sample_values();
    if (get_coverage(UVM_CVR_FIELD_VALS)) cg_vals.sample();
  endfunction
endclass

// test（建立 regmodel 之前）：
//   uvm_reg::include_coverage("*", UVM_CVR_ALL);
// 建立之後：
//   env.regmodel.set_coverage(UVM_CVR_ALL);
// 在適當時機（例如每次設定完成後）：
//   env.regmodel.ctrl.sample_values();`},

{ t: '暫存器 callback：uvm_reg_cbs 與副作用', en: 'Register Callbacks',
h: `<p>很多暫存器有<b>副作用</b>，單靠存取策略字串描述不了：</p>
<ul><li>寫 CTRL.START = 1 會讓 STATUS.BUSY 變成 1。</li>
<li>寫 FIFO_DATA 會讓 FIFO_COUNT 加一。</li>
<li>寫 LOCK = 0xA5 之後，其他暫存器才能寫入（鎖定機制）。</li>
<li>兩個暫存器其實是同一組位元的不同視圖（別名，aliasing）。</li></ul>
<p>RAL 的解法是 <b>uvm_reg_cbs</b>（暫存器 callback）：繼承它並覆寫想要的掛勾，再用 <code>uvm_reg_field_cb::add(field, cb)</code> 或 <code>uvm_reg_cb::add(reg, cb)</code> 掛上去：</p>
<ul><li><code>pre_write(rw)</code> / <code>post_write(rw)</code>：存取前後（task）。</li>
<li><code>pre_read(rw)</code> / <code>post_read(rw)</code>。</li>
<li><b><code>post_predict(fld, previous, value, kind, path, map)</code></b>：mirror 值即將更新時呼叫，可以修改 value。這是實作副作用最常用的掛勾，因為不論前門、後門或 predictor 觀察到的存取都會經過它。</li>
<li><code>encode()</code> / <code>decode()</code>：資料加密、編碼的暫存器。</li></ul>
<p>UVM 內建的範例 callback：<code>uvm_reg_read_only_cbs</code>（讓整個暫存器變唯讀並報錯）、<code>uvm_reg_write_only_cbs</code>。</p>`,
c: String.raw`// 寫 CTRL.START=1 → STATUS.BUSY 也應該變 1
class start_sets_busy_cb extends uvm_reg_cbs;
  §uvm_object_utils(start_sets_busy_cb)
  uvm_reg_field busy;
  function new(string name = "start_sets_busy_cb"); super.new(name); endfunction

  virtual function void post_predict(input uvm_reg_field fld, input uvm_reg_data_t previous,
                                     inout uvm_reg_data_t value, input uvm_predict_e kind,
                                     input uvm_path_e path, input uvm_reg_map map);
    if (kind == UVM_PREDICT_WRITE && value == 1)
      void'(busy.predict(1));                          // 連帶更新另一個欄位的 mirror
    value = 0;                                         // START 是自清除（self-clearing）
  endfunction
endclass

// 鎖定機制：LOCK != A5 時，寫入 CFG 不應生效
class lock_guard_cb extends uvm_reg_cbs;
  §uvm_object_utils(lock_guard_cb)
  uvm_reg lock_reg;
  function new(string name = "lock_guard_cb"); super.new(name); endfunction
  virtual function void post_predict(input uvm_reg_field fld, input uvm_reg_data_t previous,
                                     inout uvm_reg_data_t value, input uvm_predict_e kind,
                                     input uvm_path_e path, input uvm_reg_map map);
    if (kind == UVM_PREDICT_WRITE && lock_reg.get_mirrored_value() != 'hA5)
      value = previous;                                // 預測：值不變
  endfunction
endclass

// 在 env 的 connect_phase（或 regmodel 的 build 結尾）掛上：
//   start_sets_busy_cb c1 = start_sets_busy_cb::type_id::create("c1");
//   c1.busy = regmodel.status.busy;
//   uvm_reg_field_cb::add(regmodel.ctrl.start, c1);
//
//   lock_guard_cb c2 = lock_guard_cb::type_id::create("c2");
//   c2.lock_reg = regmodel.lock;
//   foreach (cfg_fields[i]) uvm_reg_field_cb::add(cfg_fields[i], c2);`},

{ t: '暫存器模型的自動產生', en: 'Generating Register Models',
h: `<p>一個 SoC 有上萬個暫存器，手寫 RAL 不可能，也不應該——暫存器規格應該只有<b>一個來源（single source of truth）</b>，由它同時產生：</p>
<ul><li>RTL 的暫存器檔（register file）；</li>
<li>UVM RAL 模型；</li>
<li>C 語言標頭檔（給韌體/驅動程式）；</li>
<li>HTML / PDF 文件。</li></ul>
<p>常見的暫存器描述格式與工具：</p>
<ul><li><b>IP-XACT</b>（IEEE 1685）：XML 格式，業界標準，EDA 工具普遍支援。Synopsys 的 <code>ralgen</code> 可以從 IP-XACT 或自家的 RALF 格式產生 UVM RAL。</li>
<li><b>SystemRDL</b>（Accellera）：專門描述暫存器的語言，比 XML 好寫很多。開源工具 <b>PeakRDL</b>（Python）可以產生 UVM、SystemVerilog RTL、C header、HTML。</li>
<li>Cadence、Siemens、Agnisys（IDesignSpec）、Magillem 等也有商用工具。</li>
<li>很多公司用 Excel/CSV 加自寫的 Python 腳本產生——小團隊很常見。</li></ul>
<p>產生器輸出的 RAL 通常已經包含：所有欄位設定、HDL backdoor 路徑、coverage、reset 值，你只需要寫 adapter、整合到 env，以及為特殊副作用加 callback。</p>
<div class="uv-tip">不要手動修改產生出來的檔案！規格改版重新產生時會被覆蓋。要擴充就繼承產生的類別，或用 callback / factory override。</div>`,
c: String.raw`// ===== SystemRDL 範例：uart.rdl =====
// addrmap uart {
//   name = "Simple UART";
//   default regwidth = 8;
//   reg {
//     field { sw = rw; hw = r; } wls[2]  = 0;   // 字長
//     field { sw = rw; hw = r; } stb[1]  = 0;   // 停止位元
//     field { sw = rw; hw = r; } pen[1]  = 0;   // 同位
//     field { sw = rw; hw = r; } eps[1]  = 0;
//     field { sw = rw; hw = r; } dlab[1] = 0;
//   } lcr @ 0x0C;
//   reg {
//     field { sw = rw; hw = w; woclr; } rx_done = 0;    // W1C
//     field { sw = rw; hw = w; woclr; } tx_empty = 1;
//     field { sw = r;  hw = na; } version[4] = 2;
//   } isr @ 0x10;
// };
//
// 產生 UVM RAL：
//   pip install peakrdl peakrdl-uvm
//   peakrdl uvm uart.rdl -o uart_ral_pkg.sv
// 產生 RTL 暫存器檔：
//   peakrdl regblock uart.rdl -o rtl/ --cpuif apb4-flat
// 產生 C header：
//   peakrdl c-header uart.rdl -o uart_regs.h
//
// ===== 產生的 RAL 用法（和手寫完全相同）=====
import uart_ral_pkg::*;
class my_env extends uvm_env;
  uart rm;                                         // 產生的 top block 類別名 = addrmap 名稱
  function void build_phase(uvm_phase phase);
    rm = uart::type_id::create("rm");
    rm.build();
    rm.lock_model();
  endfunction
endclass

// ===== 擴充產生的類別：不要改原始檔，用繼承 + factory override =====
class my_uart_isr extends uart__isr;               // 產生器的命名規則依工具而定
  §uvm_object_utils(my_uart_isr)
  function new(string name = "my_uart_isr"); super.new(name); endfunction
  // 加上自訂的 constraint、coverage、方法……
endclass
// test: uart__isr::type_id::set_type_override(my_uart_isr::get_type());`},

{ t: 'RAL 整合總整理與自訂 frontdoor', en: 'RAL Integration Recap',
h: `<p>把第 71–84 天串起來，一個整合了 RAL 的 env 需要：</p>
<ol><li><b>建立模型</b>（通常在 test 或 env 的 build_phase）：create → <code>build()</code> → <code>lock_model()</code> →（可選）<code>reset()</code>，再用 config_db 分享給需要的元件。</li>
<li><b>Adapter</b>：bus 交易 ↔ <code>uvm_reg_bus_op</code>。</li>
<li><b>綁定 sequencer</b>：<code>map.set_sequencer(bus_sqr, adapter)</code>。</li>
<li><b>Predictor</b>：接 bus monitor，<code>set_auto_predict(0)</code>。</li>
<li><b>HDL 路徑</b>：<code>add_hdl_path()</code>，讓 backdoor 可用。</li>
<li><b>Reset 處理</b>：DUT reset 時呼叫 <code>regmodel.reset()</code>。</li>
<li><b>Scoreboard 使用</b>：scoreboard 可以直接讀 RAL 的 mirror 值，知道 DUT 目前的設定（例如目前的 baud rate），用來計算預期結果。</li></ol>
<p><b>自訂 frontdoor（uvm_reg_frontdoor）</b>：有些暫存器不是用「單純的讀寫一個位址」存取，例如<b>間接存取</b>（先寫 INDEX 暫存器，再讀寫 DATA 暫存器）。這時寫一個 <code>uvm_reg_frontdoor</code> 子類別（它本身是一個 sequence），在 body 裡用 <code>rw_info</code> 取得這次操作的資訊，執行多步驟存取，再用 <code>reg.set_frontdoor(fd)</code> 綁定。之後對這個暫存器呼叫 <code>write()</code>/<code>read()</code>，RAL 會自動改走你的 frontdoor。（如果只是單純的間接暫存器陣列，也可以用內建的 <code>uvm_reg_indirect_data</code>。）</p>`,
c: String.raw`// 間接存取：先把索引寫到 IDX (0x00)，再讀寫 DATA (0x04)
class indirect_frontdoor extends uvm_reg_frontdoor;
  §uvm_object_utils(indirect_frontdoor)
  uvm_reg idx_reg, data_reg;
  int     index;
  function new(string name = "indirect_frontdoor"); super.new(name); endfunction

  virtual task body();
    uvm_status_e   st;
    uvm_reg_data_t v;
    idx_reg.write(st, index, .parent(this));                  // 第一步：選擇
    if (rw_info.kind == UVM_WRITE)
      data_reg.write(st, rw_info.value[0], .parent(this));    // 第二步：寫
    else begin
      data_reg.read(st, v, .parent(this));                    // 第二步：讀
      rw_info.value[0] = v;
    end
    rw_info.status = st;
  endtask
endclass

// 在 regmodel 建好之後綁定：
//   foreach (rm.lut[i]) begin                        // lut[i] 是一組「虛擬」暫存器
//     indirect_frontdoor fd = indirect_frontdoor::type_id::create($sformatf("fd%0d", i));
//     fd.idx_reg  = rm.idx;
//     fd.data_reg = rm.data;
//     fd.index    = i;
//     rm.lut[i].set_frontdoor(fd);
//   end
// 之後：rm.lut[5].write(st, 32'h1234);   → 自動變成 write IDX=5；write DATA=0x1234

// Scoreboard 讀取 RAL 的 mirror 得知 DUT 設定
class uart_sb extends uvm_scoreboard;
  §uvm_component_utils(uart_sb)
  uart_reg_block rm;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function int unsigned expected_bits_per_char();
    return 5 + rm.lcr.wls.get_mirrored_value() + 1 /*start*/ + (rm.lcr.stb.get_mirrored_value() ? 2 : 1)
           + rm.lcr.pen.get_mirrored_value();
  endfunction
endclass`},

{ t: 'Factory override 實戰：錯誤注入', en: 'Error Injection with the Factory',
h: `<p>「好的 testbench 只需要寫一次，新的情境用新的 test 加上 override 產生」——今天把這個理念用在<b>錯誤注入（error injection）</b>上。常見的注入點：</p>
<ul><li><b>交易層</b>：繼承 item，加上 <code>rand bit inject_crc_err</code> 與 constraint（例如 5% 機率），在 <code>post_randomize</code> 裡破壞資料。用 type override 換掉原本的 item。</li>
<li><b>Driver 層</b>：繼承 driver，覆寫 <code>drive_transfer()</code>，偶爾產生協定違規（例如 penable 提早拉下、valid 在沒有 ready 時撤銷）。用 inst override 只換某一個 agent 的 driver。</li>
<li><b>Sequence 層</b>：override 某個子 sequence，讓 virtual sequence 在不知情的情況下跑到錯誤版本。</li></ul>
<p>錯誤注入的 test 也要調整<b>檢查</b>：</p>
<ul><li>scoreboard 的 predictor 要知道哪些交易是故意弄壞的（item 上的 inject 旗標會一路傳到 monitor 嗎？通常不會，所以 predictor 要依規格預測 DUT 的處理方式，例如丟棄、回應錯誤、設定錯誤計數暫存器）。</li>
<li>預期的 error 訊息用 report catcher 降級（第 25 天）。</li>
<li>確認 DUT 在錯誤之後能<b>恢復</b>正常運作——這通常才是真正的驗證目標。</li></ul>`,
c: String.raw`// 1. 交易層：會注入 CRC 錯誤的封包
class crc_err_pkt extends eth_pkt;
  §uvm_object_utils(crc_err_pkt)
  rand bit inject;
  constraint c_inject { inject dist { 1 := 5, 0 := 95 }; }
  function new(string name = "crc_err_pkt"); super.new(name); endfunction
  function void post_randomize();
    super.post_randomize();                    // 父類別在這裡算出正確的 CRC
    if (inject) fcs ^= 32'h1 << $urandom_range(31);
  endfunction
endclass

// 2. Driver 層：偶爾違反協定
class rude_apb_driver extends apb_driver;
  §uvm_component_utils(rude_apb_driver)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  virtual task drive_transfer(apb_item t);
    if ($urandom_range(99) < 3) begin
      §uvm_info("INJ", "注入：SETUP 後直接撤銷 PSEL", UVM_LOW)
      vif.drv_cb.psel <= 1; vif.drv_cb.paddr <= t.addr; vif.drv_cb.pwrite <= 1;
      @(vif.drv_cb);
      vif.drv_cb.psel <= 0;                      // 沒有 ACCESS phase
      t.slverr = 1;
      return;
    end
    super.drive_transfer(t);
  endtask
endclass

class error_inject_test extends base_test;
  §uvm_component_utils(error_inject_test)
  expect_err_catcher ctch;                       // 第 25 天的 catcher
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    eth_pkt::type_id::set_type_override(crc_err_pkt::get_type());
    apb_driver::type_id::set_inst_override(rude_apb_driver::get_type(), "uvm_test_top.env.cpu_agt.drv");
    super.build_phase(phase);
    ctch = new("ctch", "PROTO");                 // monitor 會報 PROTO 錯誤：這是預期中的
    uvm_report_cb::add(null, ctch);
  endfunction
  task run_main(uvm_phase phase);
    super.run_main(phase);
    check_recovery();                            // 最後再跑一段乾淨的流量，確認 DUT 恢復正常
  endtask
  task check_recovery(); /* 關掉注入，送 100 個正常封包並比對 */ endtask
endclass`},

{ t: '測試結束：drain time 與 phase_ready_to_end', en: 'End-of-Test Mechanisms',
h: `<p>「測試什麼時候該結束」看似簡單，實際上是 UVM testbench 最常出問題的地方之一：</p>
<ul><li><b>太早結束</b>：sequence 送完最後一筆就 drop objection，但 DUT 的管線裡還有資料，scoreboard 還沒收到輸出，check_phase 就報「還有預期值沒等到」。</li>
<li><b>太晚或不結束</b>：某個元件忘了 drop，模擬一直跑到 timeout。</li></ul>
<p>三種工具：</p>
<ul><li><b>drain time</b>：<code>phase.get_objection().set_drain_time(this, 1us)</code>。objection 歸零後再等一段固定時間才真正結束。簡單，但時間設多長很難拿捏（太短不夠、太長浪費）。</li>
<li><b>phase_ready_to_end(phase)</b>：component 的 virtual function，在 objection 歸零、phase 準備結束時被呼叫。scoreboard 可以在這裡檢查「還有沒有沒比對完的」，如果有，就重新 raise objection，開一個執行緒等它清空再 drop。這是最精準的方式。</li>
<li><b>scoreboard 自己管理 objection</b>：每收到一個預期值就 raise，比對完就 drop。準確但 objection 次數很多，效能較差。</li></ul>
<p>實務建議：scoreboard 實作 phase_ready_to_end，並加上一個最大等待時間，避免 DUT 真的掉資料時永遠等下去。</p>`,
c: String.raw`class pipeline_sb extends uvm_scoreboard;
  §uvm_component_utils(pipeline_sb)
  pkt_item exp_q[$];
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  // （write_in 把預期值 push 進 exp_q，write_out pop 出來比對，略）

  // objection 歸零、run phase 準備結束時呼叫
  virtual function void phase_ready_to_end(uvm_phase phase);
    if (phase.get_name() != "run") return;
    if (exp_q.size() == 0) return;
    phase.raise_objection(this, "等待管線清空");
    fork
      begin
        fork
          wait (exp_q.size() == 0);
          begin
            #10us;
            §uvm_error("SB", $sformatf("等了 10us，仍有 %0d 筆沒有輸出（DUT 掉資料？）", exp_q.size()))
          end
        join_any
        disable fork;
        phase.drop_objection(this, "管線已清空");
      end
    join_none
  endfunction
endclass

// 簡單做法：drain time（在 test 裡）
//   task run_phase(uvm_phase phase);
//     phase.get_objection().set_drain_time(this, 2us);
//     phase.raise_objection(this);
//     seq.start(env.agt.sqr);
//     phase.drop_objection(this);    // 之後還會再跑 2us
//   endtask`},

{ t: 'Timeout 與 heartbeat：防止卡死', en: 'Timeouts & Heartbeat',
h: `<p>regression 會在夜裡跑上千個 test，一個卡死的 test 會佔住授權（license）和機器好幾個小時。一定要設<b>防護</b>：</p>
<ul><li><b>全域 timeout</b>：<code>uvm_top.set_timeout(10ms, 1)</code>，或命令列 <code>+UVM_TIMEOUT=10000000,YES</code>。時間到就以 <code>UVM_FATAL [PH_TIMEOUT]</code> 結束。預設值是 9200 秒，對大多數 test 太長了。第二個參數表示是否允許之後被覆寫。</li>
<li><b>分段 timeout</b>：在 test 裡用 <code>fork ... join_any</code> 為每一段流程加上逾時，錯誤訊息可以更具體（「DMA 傳輸在 500us 內沒有完成」比「PH_TIMEOUT」有用多了）。</li>
<li><b>uvm_heartbeat</b>：監看一群元件是否「還活著」。指定一個 objection 和一個事件；在每個事件週期內，被監看的元件必須至少 raise 或 drop 一次那個 objection，否則報錯。適合偵測「模擬時間在走，但所有東西都停住了」的死結（例如匯流排握手卡住）。</li></ul>
<p>另外，在 driver 和 monitor 等待 DUT 回應的地方（例如等 pready、等 ready），也應該有自己的上限檢查，第 41 天的 driver 就有示範。</p>`,
c: String.raw`class watchdog_test extends base_test;
  §uvm_component_utils(watchdog_test)
  uvm_heartbeat  hb;
  uvm_event      hb_ev;
  uvm_objection  hb_obj;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    uvm_top.set_timeout(5ms, 0);                    // 全域上限，不允許再被改
  endfunction

  function void connect_phase(uvm_phase phase);
    super.connect_phase(phase);
    hb_obj = new("hb_obj");
    hb_ev  = new("hb_ev");
    hb     = new("hb", this, hb_obj);
    hb.add(env.agt.drv);                            // driver 每完成一筆就要 raise/drop 一次 hb_obj
    hb.add(env.agt.mon);
    hb.set_mode(UVM_ANY_ACTIVE);                    // 任何一個有活動就算活著
    uvm_config_db#(uvm_objection)::set(this, "env.agt.*", "hb_obj", hb_obj);
  endfunction

  task run_phase(uvm_phase phase);
    hb.start(hb_ev);
    fork forever #50us hb_ev.trigger(); join_none   // 每 50us 檢查一次
    super.run_phase(phase);
  endtask

  // 分段 timeout：錯誤訊息更明確
  task wait_dma_done(int unsigned max_us = 500);
    fork
      @(posedge env.cfg.vif.dma_done);
      begin
        #(max_us * 1us);
        §uvm_fatal("TIMEOUT", $sformatf("DMA 在 %0dus 內沒有完成", max_us))
      end
    join_any
    disable fork;
  endtask
endclass

// driver 裡配合 heartbeat：
//   seq_item_port.item_done();
//   if (hb_obj != null) begin hb_obj.raise_objection(this); hb_obj.drop_objection(this); end`},

{ t: '除錯 objection 與卡住的模擬', en: 'Debugging Hangs',
h: `<p>模擬「不結束」或「什麼都沒做就結束」時的除錯步驟：</p>
<ol><li><b>先看 log 的最後幾行</b>：最後一則訊息在哪個元件、哪個時間？如果是 PH_TIMEOUT，訊息會列出哪個 phase 卡住。</li>
<li><b>+UVM_OBJECTION_TRACE</b>：印出每一次 raise/drop，以及每個元件目前的 objection 數量。找出「raise 了卻沒 drop」的元件。</li>
<li>在 timeout 前（或在 <code>pre_abort()</code> 裡）呼叫 <code>phase.get_objection().display_objections()</code>，列出目前誰還持有 objection。</li>
<li><b>+UVM_PHASE_TRACE</b>：看 phase 的進行狀況，確認卡在哪個 phase。</li></ol>
<p>最常見的原因：</p>
<ul><li><b>driver 沒有 item_done</b> → sequence 卡在 finish_item → test 卡在 seq.start() → objection 不會 drop。</li>
<li><b>driver 在等 DUT 的訊號</b>（ready、ack），但 DUT 沒有回應（可能是 DUT 的 bug，也可能是 reset 沒解除、clock 沒接）。</li>
<li><b>get_response 等不到回應</b>：driver 沒有 put_response，或沒有 set_id_info。</li>
<li><b>lock() 沒有 unlock()</b>，其他 sequence 永遠等不到仲裁。</li>
<li><b>analysis FIFO 的 get</b> 等不到資料。</li>
<li>「什麼都沒做」：忘了 raise objection；或 raise 在 #0 之後（例如先 @(posedge clk) 再 raise，此時 phase 可能已經結束）。<b>raise 一定要放在 run_phase 的第一行。</b></li></ul>`,
c: String.raw`class debug_base_test extends uvm_test;
  §uvm_component_utils(debug_base_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction

  // 模擬因為 fatal（包括 timeout）要結束之前，UVM 會呼叫 pre_abort
  virtual function void pre_abort();
    uvm_phase run = uvm_domain::get_common_domain().find_by_name("run");
    §uvm_info("DBG", "===== 模擬異常結束，目前持有 objection 的元件： =====", UVM_NONE)
    run.get_objection().display_objections(null, 1);    // 顯示整棵樹的 objection 數量
  endfunction

  // 把 sequencer 的狀態也印出來：有沒有 sequence 在等仲裁？
  virtual function void dump_sequencers();
    uvm_component sqrs[$];
    uvm_top.find_all("*sqr*", sqrs);
    foreach (sqrs[i]) begin
      uvm_sequencer_base s;
      if ($cast(s, sqrs[i]))
        §uvm_info("DBG", $sformatf("%s : has_do_available=%0d",
                  s.get_full_name(), s.has_do_available()), UVM_NONE)
    end
  endfunction
endclass

// 常用除錯指令組合：
//   ./simv +UVM_TESTNAME=my_test +UVM_OBJECTION_TRACE +UVM_PHASE_TRACE \
//          +UVM_TIMEOUT=200000,YES +UVM_VERBOSITY=UVM_HIGH
//
// log 裡的關鍵字：
//   [OBJTN_TRC] Object uvm_test_top raised 1 objection(s): count=1  total=1
//   [OBJTN_TRC] Object uvm_test_top.env.sb raised 1 objection(s) …   ← 誰沒有 drop？
//   [PH_TIMEOUT] Explicit timeout of 200000 hit, indicating a probable testbench issue`},

{ t: '除錯工具總覽：trace、print 與交易記錄', en: 'Debug Toolbox',
h: `<p>UVM 內建的除錯工具整理（大部分不必改程式，只要加命令列參數）：</p>
<table class="uv-t"><tr><th>問題</th><th>工具</th></tr>
<tr><td>元件沒建出來 / 結構不對</td><td><code>uvm_top.print_topology()</code>；<code>+UVM_VERBOSITY=UVM_HIGH</code></td></tr>
<tr><td>factory override 沒生效</td><td><code>uvm_factory::get().print(1)</code>；<code>factory.debug_create_by_type()</code></td></tr>
<tr><td>拿不到設定</td><td><code>+UVM_CONFIG_DB_TRACE</code>；<code>check_config_usage()</code>；<code>print_config(1)</code></td></tr>
<tr><td>phase 卡住</td><td><code>+UVM_PHASE_TRACE</code>；<code>+UVM_OBJECTION_TRACE</code></td></tr>
<tr><td>訊息太多 / 太少</td><td><code>+UVM_VERBOSITY</code>；<code>+uvm_set_verbosity</code>；<code>+uvm_set_action</code></td></tr>
<tr><td>交易內容</td><td><code>convert2string()</code>；<code>print()</code>；<code>§uvm_info(..., UVM_HIGH)</code></td></tr></table>
<p><b>交易記錄（transaction recording）</b>：在波形工具（Verdi、SimVision、Questa Visualizer）中，把每一筆交易顯示成波形上的一個「方塊」，和訊號對齊，除錯效率差很多。啟用方式：</p>
<ul><li>命令列 <code>+UVM_TR_RECORD</code>（加上各模擬器自己的選項，例如 VCS 配合 Verdi 的 <code>+UVM_VERDI_TRACE</code>，Xcelium 的 <code>-linedebug</code> 加上 SimVision 的 transaction 設定）。</li>
<li>設定 <code>recording_detail</code>：<code>uvm_config_db#(uvm_bitstream_t)::set(null, "*", "recording_detail", UVM_FULL)</code>。</li>
<li>driver/monitor 用 <code>begin_tr(t)</code> / <code>end_tr(t)</code> 標記交易的開始和結束時間；交易的欄位透過 <code>do_record()</code>（或 field 巨集）寫進記錄。</li></ul>`,
c: String.raw`// monitor：用 begin_tr / end_tr 讓交易出現在波形上
class rec_monitor extends apb_monitor;
  §uvm_component_utils(rec_monitor)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task collect_one(apb_item t);
    void'(begin_tr(t, "apb_transfer"));          // 交易方塊的開始
    // ……等協定完成，填入欄位……
    end_tr(t);                                   // 交易方塊的結束
    ap.write(t);
  endtask
endclass

// 交易類別：手寫 do_record，讓欄位顯示在波形工具裡
class rec_item extends uvm_sequence_item;
  §uvm_object_utils(rec_item)
  rand bit [31:0] addr, data; rand bit write;
  function new(string name = "rec_item"); super.new(name); endfunction
  virtual function void do_record(uvm_recorder recorder);
    super.do_record(recorder);
    §uvm_record_field("addr",  addr)
    §uvm_record_field("data",  data)
    §uvm_record_field("write", write)
  endfunction
endclass

class debug_test extends base_test;
  §uvm_component_utils(debug_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    uvm_config_db#(uvm_bitstream_t)::set(null, "*", "recording_detail", UVM_FULL);
    super.build_phase(phase);
  endfunction
  function void end_of_elaboration_phase(uvm_phase phase);
    uvm_factory f = uvm_factory::get();
    super.end_of_elaboration_phase(phase);
    f.print(1);                                  // 所有 override
    // 為什麼 env.agt.drv 不是我想要的類別？
    f.debug_create_by_type(apb_driver::get_type(), "uvm_test_top.env.agt", "drv");
    env.agt.print_config(1);                     // agent 看得到的所有設定
  endfunction
endclass`},

{ t: '參數化的 interface 與 agent', en: 'Parameterized Agents',
h: `<p>匯流排寬度常常是參數：同一個 AXI agent 可能要用在 32 位元和 128 位元的介面上。做法有兩種：</p>
<p><b>做法 1：參數一路傳下去</b></p>
<ul><li>interface 有參數 <code>apb_if #(parameter AW = 32, DW = 32)</code>。</li>
<li>所有 class 都變成參數化：item、driver、monitor、agent 都有 <code>#(AW, DW)</code>，用 <code>§uvm_component_param_utils</code> 註冊。</li>
<li>virtual interface 的型別要完全一致：<code>virtual apb_if #(AW, DW) vif</code>。</li>
<li>缺點：參數化類別沒有字串名稱，無法用 <code>+uvm_set_type_override</code> 從命令列覆寫；型別名稱冗長，typedef 會很多。</li></ul>
<p><b>做法 2：用最大寬度 + 執行時設定</b></p>
<ul><li>交易裡固定用最大寬度（例如 data 宣告成 1024 位元或 byte 陣列），實際寬度放在 config。</li>
<li>interface 仍然是參數化的，但 driver/monitor 透過一個<b>抽象類別 handle</b>（abstract BFM / "polymorphic interface"）存取訊號：在 interface 裡定義一個實作抽象類別的 class，把它的 handle 放進 config_db。這樣 UVM class 完全不需要參數。</li></ul>
<p>大多數商用 VIP 採用做法 2 的某種變形。小型專案用做法 1 就好，搭配 typedef 讓名稱好讀。</p>`,
c: String.raw`// 做法 1：參數一路傳遞
interface apb_if #(parameter int AW = 32, int DW = 32) (input logic pclk, presetn);
  logic psel, penable, pwrite, pready;
  logic [AW-1:0] paddr;
  logic [DW-1:0] pwdata, prdata;
endinterface

class apb_item #(int AW = 32, int DW = 32) extends uvm_sequence_item;
  §uvm_object_param_utils(apb_item#(AW, DW))
  rand bit [AW-1:0] addr;
  rand bit [DW-1:0] data;
  rand bit          write;
  function new(string name = "apb_item"); super.new(name); endfunction
endclass

class apb_driver #(int AW = 32, int DW = 32) extends uvm_driver #(apb_item#(AW, DW));
  §uvm_component_param_utils(apb_driver#(AW, DW))
  virtual apb_if #(AW, DW) vif;                         // 型別必須完全一致
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    if (!uvm_config_db#(virtual apb_if#(AW, DW))::get(this, "", "vif", vif))
      §uvm_fatal("VIF", $sformatf("找不到 virtual apb_if#(%0d,%0d)", AW, DW))
  endfunction
endclass

// 用 typedef 讓使用端好讀
typedef apb_item  #(16, 8)  apb16_item;
typedef apb_driver#(16, 8)  apb16_driver;

// 做法 2：抽象 BFM（UVM class 不需要參數）
virtual class bus_bfm_base;
  pure virtual task write(bit [63:0] addr, bit [1023:0] data);
  pure virtual function int unsigned data_width();
endclass

interface apb_if2 #(parameter int AW = 32, DW = 32) (input logic pclk);
  logic [AW-1:0] paddr; logic [DW-1:0] pwdata; logic psel, penable, pwrite;
  class bfm extends bus_bfm_base;                       // interface 裡的 class 可以直接摸到訊號
    virtual task write(bit [63:0] addr, bit [1023:0] data);
      @(posedge pclk); psel <= 1; pwrite <= 1; paddr <= addr; pwdata <= data[DW-1:0];
      @(posedge pclk); penable <= 1;
      @(posedge pclk); psel <= 0; penable <= 0;
    endtask
    virtual function int unsigned data_width(); return DW; endfunction
  endclass
  bfm b = new();
endinterface
// top：uvm_config_db#(bus_bfm_base)::set(null, "*", "bfm", apb_if2_inst.b);
// driver：bus_bfm_base bfm; … bfm.write(t.addr, t.data);   // 寬度在執行時才知道`},

{ t: '重用：多 agent 環境與垂直重用', en: 'Environment Reuse',
h: `<p>UVM 的最大價值之一是<b>重用</b>。兩個方向：</p>
<ul><li><b>水平重用（horizontal reuse）</b>：同一個 agent/VIP 用在不同專案、不同 DUT。前提是 agent 不依賴任何 DUT 特定的東西——只依賴協定。</li>
<li><b>垂直重用（vertical reuse）</b>：從模組層級（block level）到子系統、再到晶片層級（SoC level），重用同一套 env。
  <ul><li>block 層級：DUT 的每個介面都由 active agent 驅動。</li>
  <li>整合到 SoC 後，DUT 的輸入改由其他 RTL 模組驅動，原本的 agent 改成 <b>passive</b>，monitor、scoreboard、coverage、RAL 模型都還能繼續用，持續檢查這個模組在系統中的行為。</li></ul></li></ul>
<p>讓 env 可以垂直重用的設計原則：</p>
<ul><li>env 由 <b>env config</b> 控制所有可變的部分：每個 agent 的 active/passive、是否建 scoreboard、是否收 coverage。</li>
<li>env 對外只露出 analysis export 和 sequencer，不假設自己是最上層。</li>
<li>RAL 模型可以被上層 block 包含（第 74 天的 add_submap）。</li>
<li>SoC env 包含多個子 env：<code>soc_env</code> 裡有 <code>uart_env</code>、<code>dma_env</code>、<code>usb_env</code>，各自的 config 由 soc 層的 config 包含。</li></ul>`,
c: String.raw`class uart_env_cfg extends uvm_object;
  §uvm_object_utils(uart_env_cfg)
  apb_agent_cfg  apb_cfg;
  uart_agent_cfg uart_cfg;
  bit has_scoreboard = 1;
  bit has_reg_model  = 1;
  uart_reg_block regmodel;               // 上層可以傳入自己的子 block
  function new(string name = "uart_env_cfg"); super.new(name); endfunction
endclass

class uart_env extends uvm_env;
  §uvm_component_utils(uart_env)
  uart_env_cfg cfg;
  apb_agent  apb_agt;
  uart_agent uart_agt;
  uart_sb    sb;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    if (!uvm_config_db#(uart_env_cfg)::get(this, "", "cfg", cfg)) §uvm_fatal("CFG", "")
    uvm_config_db#(apb_agent_cfg)::set(this, "apb_agt", "cfg", cfg.apb_cfg);
    uvm_config_db#(uart_agent_cfg)::set(this, "uart_agt", "cfg", cfg.uart_cfg);
    apb_agt  = apb_agent::type_id::create("apb_agt", this);
    uart_agt = uart_agent::type_id::create("uart_agt", this);
    if (cfg.has_scoreboard) sb = uart_sb::type_id::create("sb", this);
  endfunction
  function void connect_phase(uvm_phase phase);
    if (cfg.has_scoreboard) begin
      apb_agt.ap.connect(sb.apb_fifo.analysis_export);
      uart_agt.ap.connect(sb.uart_fifo.analysis_export);
      sb.rm = cfg.regmodel;
    end
  endfunction
endclass

// ===== SoC 層級：重用 uart_env，但 APB 改由 CPU RTL 驅動 =====
class soc_env extends uvm_env;
  §uvm_component_utils(soc_env)
  uart_env uart0_env;
  soc_reg_block regmodel;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    uart_env_cfg c = uart_env_cfg::type_id::create("c");
    c.apb_cfg  = apb_agent_cfg::type_id::create("apb_cfg");
    c.apb_cfg.is_active  = UVM_PASSIVE;     // ★ CPU 才是 master，agent 只觀察
    c.uart_cfg = uart_agent_cfg::type_id::create("uart_cfg");
    c.uart_cfg.is_active = UVM_ACTIVE;      // UART 線另一端仍需要 testbench 模擬外部裝置
    c.regmodel = regmodel.uart0;            // 使用 SoC regmodel 裡的子 block
    // （vif 從 config_db 取得並放進 c.apb_cfg / c.uart_cfg，略）
    uvm_config_db#(uart_env_cfg)::set(this, "uart0_env", "cfg", c);
    uart0_env = uart_env::type_id::create("uart0_env", this);
  endfunction
endclass`},

{ t: 'Testbench top：clock、reset、DUT 與 bind', en: 'The Top Module',
h: `<p><b>tb_top</b> 是 testbench 中唯一的 module 部分（除了 interface 之外），負責「靜態世界」：</p>
<ul><li><b>timescale</b>：<code>§timescale 1ns/1ps</code>，所有檔案要一致（或使用 <code>timeunit</code>/<code>timeprecision</code>）。</li>
<li><b>Clock 產生</b>：<code>always #5 clk = ~clk;</code>。多時脈域時注意不要所有 clock 同相，可以隨機化初始相位。</li>
<li><b>Reset</b>：可以在 top 裡固定產生，但更有彈性的做法是做一個 reset agent，讓 test 可以在中途 reset。</li>
<li><b>實體化 interface 和 DUT</b>，把 interface 的訊號接到 DUT 的 port。</li>
<li><b>傳 virtual interface</b>：<code>uvm_config_db#(virtual xxx_if)::set(null, "uvm_test_top*", ...)</code>。</li>
<li><b>呼叫 run_test()</b>。</li>
<li>（可選）波形 dump 控制。</li></ul>
<p><b>bind</b> 是一個很實用的技巧：把 assertion module 或 interface「綁」到 DUT 內部的某個模組實體上，不需要修改 RTL。例如 <code>bind fifo fifo_sva u_sva (.*);</code> 會在每一個 fifo 模組實體裡自動插入 fifo_sva，可以直接存取 fifo 的內部訊號（讀寫指標、計數器），用來寫白箱斷言或白箱 monitor。</p>`,
c: String.raw`§timescale 1ns/1ps
§include "uvm_macros.svh"

module tb_top;
  import uvm_pkg::*;
  import apb_pkg::*;
  import uart_test_pkg::*;                       // 所有 test 所在的 package

  // ---------- clock / reset ----------
  logic pclk = 0, presetn = 0;
  initial begin
    #($urandom_range(0, 9) * 1ns);               // 隨機初始相位
    forever #5 pclk = ~pclk;                     // 100 MHz
  end
  initial begin
    repeat (5) @(posedge pclk);
    presetn <= 1;
  end

  // ---------- interface 與 DUT ----------
  apb_if  apb  (.pclk(pclk), .presetn(presetn));
  uart_if uart (.clk(pclk));

  uart_top dut (
    .pclk   (pclk),      .presetn (presetn),
    .psel   (apb.psel),  .penable (apb.penable), .pwrite (apb.pwrite),
    .paddr  (apb.paddr[7:0]), .pwdata (apb.pwdata[7:0]),
    .prdata (apb.prdata[7:0]), .pready (apb.pready), .pslverr(apb.pslverr),
    .txd    (uart.txd),  .rxd     (uart.rxd),     .irq    (uart.irq)
  );
  assign apb.prdata[31:8] = '0;

  // ---------- 把斷言綁進 DUT 內部 ----------
  bind uart_tx_fifo fifo_sva #(.DEPTH(16)) u_fifo_sva (.clk(clk), .rst_n(rst_n), .wr(wr_en), .rd(rd_en), .count(count));

  // ---------- 交給 UVM ----------
  initial begin
    uvm_config_db#(virtual apb_if)::set(null, "uvm_test_top.env.apb_agt*", "vif", apb);
    uvm_config_db#(virtual uart_if)::set(null, "uvm_test_top.env.uart_agt*", "vif", uart);
    run_test();
  end

  // ---------- 波形 ----------
  initial if ($test$plusargs("WAVES")) begin
    $dumpfile("waves.vcd");
    $dumpvars(0, tb_top);
  end
endmodule

// fifo_sva.sv（白箱斷言）
module fifo_sva #(parameter int DEPTH = 16) (input logic clk, rst_n, wr, rd, input logic [$clog2(DEPTH):0] count);
  a_no_overflow  : assert property (@(posedge clk) disable iff (!rst_n) (count == DEPTH) |-> !wr || rd);
  a_no_underflow : assert property (@(posedge clk) disable iff (!rst_n) (count == 0)     |-> !rd);
  c_full         : cover  property (@(posedge clk) count == DEPTH);
endmodule`},

{ t: '編譯與執行：Makefile 與三大模擬器', en: 'Build & Run Flow',
h: `<p>UVM testbench 的建置流程：編譯 UVM 函式庫 → 編譯你的 package 和 RTL → elaborate → 執行。三大模擬器都內建 UVM：</p>
<table class="uv-t"><tr><th>模擬器</th><th>編譯 + 執行</th></tr>
<tr><td>Synopsys VCS</td><td><code>vcs -full64 -sverilog -ntb_opts uvm-1.2 -timescale=1ns/1ps -f files.f -debug_access+all -l comp.log</code><br><code>./simv +UVM_TESTNAME=t +ntb_random_seed=1 -l run.log</code></td></tr>
<tr><td>Cadence Xcelium</td><td><code>xrun -uvm -uvmhome CDNS-1.2 -f files.f -access +rwc +UVM_TESTNAME=t -svseed 1 -l run.log</code></td></tr>
<tr><td>Siemens Questa</td><td><code>vlog -sv -f files.f</code>（UVM 預先編譯在 mtiUvm）<br><code>vsim -c tb_top +UVM_TESTNAME=t -sv_seed 1 -do "run -all; quit"</code></td></tr></table>
<p><b>files.f</b>（file list）列出所有要編譯的檔案和 include 路徑（<code>+incdir+</code>），順序很重要：被 import 的 package 要先編譯。</p>
<p>實務上一定會寫一個 <b>Makefile</b>（或 Python 腳本），把常用目標包起來：<code>make compile</code>、<code>make run TEST=xxx SEED=yyy</code>、<code>make waves</code>、<code>make regress</code>、<code>make cov</code>。重點是<b>編譯一次、執行多次</b>：所有 test 都在同一個編譯好的 snapshot 上，用 +UVM_TESTNAME 切換。</p>`,
c: String.raw`# ================= Makefile（以 VCS 為例，其他模擬器改 COMP/RUN 即可） =================
TEST     ?= apb_smoke_test
SEED     ?= 1
VERB     ?= UVM_MEDIUM
WAVES    ?= 0
OUT      := out/$(TEST)_$(SEED)

COMP = vcs -full64 -sverilog -ntb_opts uvm-1.2 -timescale=1ns/1ps \
       -f files.f -debug_access+all -kdb -lca -cm line+cond+fsm+tgl+branch \
       -o simv -l comp.log
RUN  = ./simv +UVM_TESTNAME=$(TEST) +ntb_random_seed=$(SEED) +UVM_VERBOSITY=$(VERB) \
       -cm line+cond+fsm+tgl+branch -cm_name $(TEST)_$(SEED) -l $(OUT)/run.log
ifeq ($(WAVES),1)
RUN += +WAVES +fsdbfile+$(OUT)/waves.fsdb
endif

.PHONY: compile run regress cov clean
compile:
	$(COMP)

run: simv
	mkdir -p $(OUT)
	$(RUN)
	@grep -E "UVM_(ERROR|FATAL) +:" $(OUT)/run.log
	@if grep -qE "UVM_(ERROR|FATAL) +: +[1-9]" $(OUT)/run.log; then echo "*** FAIL ***"; else echo "*** PASS ***"; fi

simv:
	$(COMP)

regress: simv
	python3 scripts/regress.py --list tests.yaml --jobs 16

cov:
	urg -dir simv.vdb -report cov_report -format both

clean:
	rm -rf simv* csrc out *.log ucli.key *.vdb cov_report

# ================= files.f =================
# +incdir+$(UVM_HOME)/src        （VCS 用 -ntb_opts 時不需要）
# +incdir+./vip/apb
# +incdir+./tb
# ./vip/apb/apb_if.sv
# ./vip/apb/apb_pkg.sv
# ./tb/uart_env_pkg.sv
# ./tb/uart_test_pkg.sv
# -f ./rtl/rtl.f
# ./tb/tb_top.sv
#
# 使用：make run TEST=uart_rand_test SEED=42 WAVES=1`},

{ t: 'Regression、seed 與失敗分析', en: 'Regression & Triage',
h: `<p><b>Regression</b> 就是「把所有 test 用各種 seed 跑一遍」，每晚（nightly）或每次提交（CI）執行。受限隨機驗證的威力來自<b>大量的 seed</b>：同一個 test 跑 100 個 seed，就是 100 種不同的情境。</p>
<p>regression 系統的基本要素：</p>
<ul><li><b>測試清單</b>：每個 test 要跑幾個 seed、需要的 timeout、屬於哪些群組（smoke、nightly、weekly）。</li>
<li><b>平行執行</b>：用 LSF、SGE、Slurm 等工作排程系統分散到很多機器。</li>
<li><b>結果判斷</b>：解析 log，UVM_ERROR/UVM_FATAL 都是 0、而且有看到正常結束的訊息才算 PASS（只 grep 錯誤是不夠的——crash 的 log 也不會有 UVM_ERROR）。</li>
<li><b>記錄 seed</b>：失敗的 test 一定要記下 seed，才能重現。重跑時用同一個 seed、同一份編譯結果，結果應該完全相同（random stability）。</li>
<li><b>合併 coverage</b>：把所有 test 的 coverage 資料庫合併，看整體進度。</li></ul>
<p><b>失敗分析（triage）</b>：一晚可能有幾十個失敗，但通常只是少數幾個 bug。依「第一個錯誤訊息」（error signature）分組，每組挑一個最短的失敗來除錯。</p>
<div class="uv-tip">random stability 的陷阱：在 testbench 裡新增一個 randomize 呼叫，可能會讓後面所有的亂數序列改變，舊的失敗 seed 就無法重現了。UVM 為每個元件和物件提供獨立的亂數種子（依名稱產生），可以減少這個問題；也可以把 seed 對應的情境存成 directed test 長期保留。</div>`,
c: String.raw`#!/usr/bin/env python3
# regress.py：極簡 regression 執行器（真實專案通常用 LSF + 更完整的工具）
import subprocess, re, random, sys, yaml, concurrent.futures as cf
from collections import defaultdict
from pathlib import Path

def run_one(test, seed, timeout_s):
    out = Path(f"out/{test}_{seed}"); out.mkdir(parents=True, exist_ok=True)
    cmd = ["./simv", f"+UVM_TESTNAME={test}", f"+ntb_random_seed={seed}", "-l", str(out / "run.log")]
    try:
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT, timeout=timeout_s)
    except subprocess.TimeoutExpired:
        return test, seed, "TIMEOUT", "wall-clock timeout"
    log = (out / "run.log").read_text(errors="ignore")
    m = re.search(r"UVM_ERROR\s*:\s*(\d+)", log); n_err = int(m.group(1)) if m else -1
    m = re.search(r"UVM_FATAL\s*:\s*(\d+)", log); n_fat = int(m.group(1)) if m else -1
    if n_err == 0 and n_fat == 0 and "UVM Report Summary" in log:
        return test, seed, "PASS", ""
    first = re.search(r"(UVM_(?:ERROR|FATAL)[^\n]*)", log)
    sig = re.sub(r"\d+", "N", first.group(1))[:120] if first else "沒有 Report Summary（crash？）"
    return test, seed, "FAIL", sig                     # 把數字換成 N，方便依錯誤類型分組

def main():
    tests = yaml.safe_load(open(sys.argv[1]))          # - {name: apb_rand_test, seeds: 50, timeout: 600}
    jobs = [(t["name"], random.getrandbits(31), t.get("timeout", 600)) for t in tests for _ in range(t["seeds"])]
    groups = defaultdict(list); n_pass = 0
    with cf.ThreadPoolExecutor(16) as ex:
        for test, seed, st, sig in ex.map(lambda j: run_one(*j), jobs):
            if st == "PASS": n_pass += 1
            else: groups[sig].append((test, seed))
    print(f"PASS {n_pass}/{len(jobs)}")
    for sig, fails in sorted(groups.items(), key=lambda kv: -len(kv[1])):
        print(f"\n[{len(fails)} 個失敗] {sig}")
        for t, s in fails[:3]: print(f"   重現：make run TEST={t} SEED={s}")

if __name__ == "__main__":
    main()`},

{ t: '覆蓋率收斂與驗證計畫', en: 'Coverage Closure',
h: `<p>「什麼時候驗證算完成？」答案應該事先寫在 <b>驗證計畫（verification plan / vPlan）</b>裡：</p>
<ul><li>把規格書逐條拆成<b>功能點（feature）</b>：例如「UART 支援 5~8 位元字長」、「FIFO 滿時寫入應設定 overflow 旗標」。</li>
<li>每個功能點對應到：<b>如何激勵</b>（哪個 test/sequence）、<b>如何檢查</b>（scoreboard、assertion）、<b>如何量測</b>（哪個 covergroup / coverpoint / cover property）。</li>
<li>工具（Verdi Planner、vManager、Questa Verification Management）可以把 vPlan 和 coverage 資料庫連起來，自動顯示每個功能點的完成百分比。</li></ul>
<p>典型的下線（sign-off）標準：</p>
<ul><li>Functional coverage 100%（排除項目要有書面理由並經審查）。</li>
<li>Code coverage：line/branch/FSM 接近 100%，toggle/condition 達到團隊標準，未覆蓋的部分逐一審查（waive）。</li>
<li>regression 連續多天全部通過，bug 發現率趨近零（bug curve 平緩）。</li>
<li>所有 vPlan 項目都已完成並審查。</li></ul>
<p>收斂技巧：</p>
<ul><li>分析 coverage hole：是 constraint 太嚴？需要新的 test？還是根本不可能（加 exclusion）？</li>
<li>調整 <code>dist</code> 權重，讓罕見情境更常出現。</li>
<li>針對最後幾個難打的 bin 寫 directed test。</li>
<li>先處理 functional coverage，再看 code coverage：code coverage 的漏洞常常代表 vPlan 漏了某個功能。</li></ul>`,
c: String.raw`// 驗證計畫（vPlan）與 coverage 的對應範例（以表格的概念用註解表示）
//
// | ID    | 功能（來自規格書 §3.2）              | 激勵                  | 檢查                     | 量測（coverage）                 |
// |-------|--------------------------------------|-----------------------|--------------------------|----------------------------------|
// | F1.1  | 字長 5/6/7/8 位元                    | uart_rand_test        | uart_sb 資料比對         | frame_cg.cp_wls                  |
// | F1.2  | 同位元 none/even/odd                 | uart_rand_test        | uart_sb、parity checker  | frame_cg.cp_parity               |
// | F1.3  | 所有格式組合                         | uart_rand_test        | 同上                     | frame_cg.x_cfg                   |
// | F2.1  | RX FIFO 滿時再收到字元 → OVERRUN=1   | uart_overrun_test     | RAL mirror(UVM_CHECK)    | fifo_cg.cp_full_write、          |
// |       |                                      |                       |                          | cover property c_overrun         |
// | F2.2  | 讀 LSR 後 OVERRUN 自動清除           | uart_overrun_test     | RAL（RC 欄位）           | reg_cg.lsr_read_after_overrun    |
// | F3.1  | 中斷：RX 資料、TX 空、錯誤，可個別遮罩 | uart_irq_test        | irq_checker              | irq_cg.x_src_mask                |
//
// 對應的 coverage 程式碼（與 vPlan 的 ID 互相引用，方便追蹤）
class uart_fifo_coverage extends uvm_subscriber #(uart_item);
  §uvm_component_utils(uart_fifo_coverage)
  uart_reg_block rm;
  int unsigned   rx_level;

  covergroup fifo_cg with function sample(int unsigned level, bit write);
    option.comment = "vPlan F2.1";
    cp_level      : coverpoint level { bins empty = {0}; bins mid = {[1:14]}; bins full = {15}; bins over = {16}; }
    cp_full_write : coverpoint (level == 16 && write) { bins hit = {1}; }
  endgroup

  function new(string name, uvm_component parent); super.new(name, parent); fifo_cg = new(); endfunction
  function void write(uart_item t);
    if (rx_level < 16) rx_level++;
    fifo_cg.sample(rx_level, 1);
  endfunction
endclass

// 合併 coverage 並產生報告（VCS / Verdi）：
//   urg -dir simv.vdb -dbname merged.vdb -report cov_html -plan vplan.hvp
// Xcelium / vManager：imc -exec merge.tcl
// Questa：vcover merge merged.ucdb *.ucdb ; vcover report -html merged.ucdb`},

{ t: '專案（1）：APB 計時器 DUT 與驗證架構', en: 'Project Part 1: DUT & Plan',
h: `<p>最後四天用一個完整的小專案把所學串起來。DUT 是一個 <b>APB 計時器（apb_timer）</b>：</p>
<table class="uv-t"><tr><th>位址</th><th>暫存器</th><th>欄位</th></tr>
<tr><td>0x00</td><td>CTRL</td><td>[0] EN（RW）、[1] AUTO_RELOAD（RW）、[2] IRQ_EN（RW）</td></tr>
<tr><td>0x04</td><td>LOAD</td><td>[31:0] 計數起始值（RW）</td></tr>
<tr><td>0x08</td><td>COUNT</td><td>[31:0] 目前計數值（RO，volatile）</td></tr>
<tr><td>0x0C</td><td>STATUS</td><td>[0] DONE（W1C）：計數到 0 時設為 1</td></tr>
<tr><td>0x10</td><td>ID</td><td>[31:0] 固定 0x7131_0001（RO）</td></tr></table>
<p>行為：EN=1 時每個 clock COUNT 減一；COUNT 從 1 變成 0 時 DONE=1；AUTO_RELOAD=1 時 COUNT 重新載入 LOAD 並繼續，否則停在 0 並自動清除 EN。寫 LOAD 時同步把 COUNT 設為 LOAD。IRQ = DONE &amp; IRQ_EN。非法位址回應 PSLVERR。</p>
<p>驗證架構：</p>
<ul><li><b>APB agent</b>（active）：第 55 天的 VIP。</li>
<li><b>IRQ monitor</b>：觀察中斷線，透過 uvm_event 通知 sequence 與 scoreboard。</li>
<li><b>RAL 模型</b> + adapter + explicit predictor。</li>
<li><b>Timer scoreboard</b>：用 RAL 的 mirror 得知設定，用一個<b>時間模型</b>預測 DONE/IRQ 發生的 cycle，與 IRQ monitor 比對。</li>
<li><b>Coverage</b>：設定組合 × 事件（到期、重新載入、計數中被改寫 LOAD）。</li></ul>`,
c: String.raw`// ================= rtl/apb_timer.sv（待測電路） =================
module apb_timer (
  input  logic        pclk, presetn,
  input  logic        psel, penable, pwrite,
  input  logic [7:0]  paddr,
  input  logic [31:0] pwdata,
  output logic [31:0] prdata,
  output logic        pready, pslverr,
  output logic        irq
);
  logic        en, auto_reload, irq_en, done;
  logic [31:0] load, count;
  wire access = psel && penable;
  wire wr = access && pwrite, rd = access && !pwrite;
  wire addr_ok = paddr inside {8'h00, 8'h04, 8'h08, 8'h0C, 8'h10};

  assign pready  = 1'b1;                                  // 沒有 wait state
  assign pslverr = access && !addr_ok;
  assign irq     = done && irq_en;

  always_ff @(posedge pclk or negedge presetn) begin
    if (!presetn) begin
      {en, auto_reload, irq_en, done} <= '0;
      load <= '0; count <= '0;
    end else begin
      // 計數
      if (en && count != 0) begin
        count <= count - 1;
        if (count == 1) begin
          done <= 1'b1;
          if (auto_reload) count <= load;
          else             en    <= 1'b0;
        end
      end
      // 暫存器寫入（優先權高於計數）
      if (wr) case (paddr)
        8'h00: {irq_en, auto_reload, en} <= pwdata[2:0];
        8'h04: begin load <= pwdata; count <= pwdata; end
        8'h0C: if (pwdata[0]) done <= 1'b0;               // W1C
        default: ;
      endcase
    end
  end

  always_comb begin
    prdata = '0;
    if (rd) case (paddr)
      8'h00: prdata = {29'b0, irq_en, auto_reload, en};
      8'h04: prdata = load;
      8'h08: prdata = count;
      8'h0C: prdata = {31'b0, done};
      8'h10: prdata = 32'h7131_0001;
      default: prdata = 32'hDEAD_BEEF;
    endcase
  end
endmodule

// 驗證計畫重點：
//  T1 reset 值（uvm_reg_hw_reset_seq）       T2 bit bash（排除 COUNT/STATUS）
//  T3 單次計數到期 → DONE/IRQ 時間正確       T4 auto reload 連續 N 次
//  T5 計數中改寫 LOAD                        T6 W1C 清除 DONE 與 IRQ
//  T7 非法位址 → PSLVERR                     T8 隨機混合（壓力測試）`},

{ t: '專案（2）：環境、RAL 與 sequence', en: 'Project Part 2: Env & Sequences',
h: `<p>今天把專案的 testbench 主體寫出來：</p>
<ul><li><b>RAL 模型</b>（<code>timer_regs</code>）：5 個暫存器，注意 COUNT 是 volatile 的 RO、STATUS.DONE 是 volatile 的 W1C、ID 是 RO。</li>
<li><b>env</b>：APB agent、IRQ monitor、RAL（adapter + predictor）、scoreboard、coverage。</li>
<li><b>sequence</b>：建立在 <code>uvm_reg_sequence</code> 上，全部用暫存器名稱操作：
  <ul><li><code>timer_start_seq</code>：設定 LOAD、CTRL，啟動計時。</li>
  <li><code>timer_wait_irq_seq</code>：等 IRQ 事件，讀 STATUS 並以 W1C 清除。</li>
  <li><code>timer_rand_vseq</code>：隨機產生 N 輪「設定 → 等待/中途改寫 → 清除」。</li></ul></li></ul>
<p>右邊程式碼省略了前面已經寫過的部分（APB agent、adapter），重點放在專案特有的類別。</p>`,
c: String.raw`// ================= RAL =================
class timer_ctrl extends uvm_reg;
  §uvm_object_utils(timer_ctrl)
  rand uvm_reg_field en, auto_reload, irq_en;
  function new(string name = "timer_ctrl"); super.new(name, 32, UVM_NO_COVERAGE); endfunction
  virtual function void build();
    en          = uvm_reg_field::type_id::create("en");
    auto_reload = uvm_reg_field::type_id::create("auto_reload");
    irq_en      = uvm_reg_field::type_id::create("irq_en");
    en         .configure(this, 1, 0, "RW", 1, 0, 1, 1, 0);   // volatile：到期時 DUT 會自動清除
    auto_reload.configure(this, 1, 1, "RW", 0, 0, 1, 1, 0);
    irq_en     .configure(this, 1, 2, "RW", 0, 0, 1, 1, 0);
  endfunction
endclass

class timer_reg32 extends uvm_reg;                             // LOAD / COUNT / ID 共用
  §uvm_object_utils(timer_reg32)
  rand uvm_reg_field val;
  string acc = "RW"; bit vol; uvm_reg_data_t rst;
  function new(string name = "timer_reg32"); super.new(name, 32, UVM_NO_COVERAGE); endfunction
  virtual function void build();
    val = uvm_reg_field::type_id::create("val");
    val.configure(this, 32, 0, acc, vol, rst, 1, acc == "RW", 0);
  endfunction
endclass

class timer_status extends uvm_reg;
  §uvm_object_utils(timer_status)
  uvm_reg_field done;
  function new(string name = "timer_status"); super.new(name, 32, UVM_NO_COVERAGE); endfunction
  virtual function void build();
    done = uvm_reg_field::type_id::create("done");
    done.configure(this, 1, 0, "W1C", 1, 0, 1, 0, 0);
  endfunction
endclass

class timer_regs extends uvm_reg_block;
  §uvm_object_utils(timer_regs)
  rand timer_ctrl   ctrl;
  rand timer_reg32  load;
  timer_reg32       count, id;
  timer_status      status;
  function new(string name = "timer_regs"); super.new(name, UVM_NO_COVERAGE); endfunction
  virtual function void build();
    default_map = create_map("map", 0, 4, UVM_LITTLE_ENDIAN);
    ctrl   = timer_ctrl::type_id::create("ctrl");     ctrl.configure(this);   ctrl.build();
    load   = timer_reg32::type_id::create("load");    load.configure(this);   load.build();
    count  = timer_reg32::type_id::create("count");   count.acc = "RO"; count.vol = 1;
    count.configure(this); count.build();
    status = timer_status::type_id::create("status"); status.configure(this); status.build();
    id     = timer_reg32::type_id::create("id");      id.acc = "RO"; id.rst = 32'h7131_0001;
    id.configure(this); id.build();
    default_map.add_reg(ctrl, 'h00); default_map.add_reg(load,   'h04); default_map.add_reg(count, 'h08);
    default_map.add_reg(status, 'h0C); default_map.add_reg(id,   'h10);
    lock_model();
  endfunction
endclass

// ================= sequences =================
class timer_base_seq extends uvm_reg_sequence;
  §uvm_object_utils(timer_base_seq)
  timer_regs rm; uvm_status_e st;
  function new(string name = "timer_base_seq"); super.new(name); endfunction
  task pre_start(); if (!$cast(rm, model)) §uvm_fatal("SEQ", "model 不是 timer_regs") endtask
endclass

class timer_start_seq extends timer_base_seq;
  §uvm_object_utils(timer_start_seq)
  rand bit [31:0] load_val; rand bit auto_reload, irq_en;
  constraint c { load_val inside {[1:200]}; irq_en dist {1 := 9, 0 := 1}; }
  function new(string name = "timer_start_seq"); super.new(name); endfunction
  task body();
    rm.load.write(st, load_val, .parent(this));
    rm.ctrl.en.set(1); rm.ctrl.auto_reload.set(auto_reload); rm.ctrl.irq_en.set(irq_en);
    rm.ctrl.update(st, .parent(this));
  endtask
endclass

class timer_clear_seq extends timer_base_seq;
  §uvm_object_utils(timer_clear_seq)
  function new(string name = "timer_clear_seq"); super.new(name); endfunction
  task body();
    void'(rm.status.done.predict(1));                 // scoreboard 已確認到期 → DONE 應為 1
    rm.status.done.set_compare(UVM_CHECK);            // volatile 欄位預設不比對，這裡要比
    rm.status.mirror(st, UVM_CHECK, .parent(this));
    rm.status.write(st, 1, .parent(this));            // W1C
  endtask
endclass`},

{ t: '專案（3）：scoreboard、test 與覆蓋率', en: 'Project Part 3: Checking & Tests',
h: `<p>計時器的正確性在於<b>時間</b>：DONE 和 IRQ 應該在「最後一次寫 LOAD 或 CTRL 之後的第幾個 clock」出現。scoreboard 的設計：</p>
<ul><li>從 APB monitor 收到每筆寫入（透過 analysis FIFO 或 imp），維護一個<b>行為模型</b>：目前的 en、auto_reload、irq_en、load、count。</li>
<li>模型以 clock 為單位執行（在 run_phase 裡 <code>@(posedge vif.pclk)</code>），完全照規格更新 count、done。</li>
<li>每個 clock 比對模型的 irq 與 DUT 的 irq 腳位；也可以在 DUT 讀取 COUNT 時，比對讀回值與模型值（用 <code>predict</code> 更新 RAL 的 mirror，讓 <code>mirror(UVM_CHECK)</code> 檢查）。</li>
<li>這是「cycle-accurate 參考模型」的作法。如果規格允許延遲有誤差，就改成在一個時間窗內比對。</li></ul>
<p>Test 清單：smoke（讀 ID）、reset 值、bit bash、單次到期、auto reload、中途改寫 LOAD、非法位址、隨機壓力。每個 test 都很短，因為所有邏輯都在 env 和 sequence 裡。</p>`,
c: String.raw`class timer_sb extends uvm_scoreboard;
  §uvm_component_utils(timer_sb)
  uvm_tlm_analysis_fifo #(apb_item) apb_fifo;
  virtual timer_irq_if vif;                           // pclk、irq
  timer_regs   rm;
  // ---- 參考模型的狀態 ----
  bit          en, ar, ie, done;
  bit [31:0]   load, count;
  int unsigned n_expire, n_err;

  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase);
    apb_fifo = new("apb_fifo", this);
    if (!uvm_config_db#(virtual timer_irq_if)::get(this, "", "vif", vif)) §uvm_fatal("VIF", "")
  endfunction

  task run_phase(uvm_phase phase);
    apb_item t;
    forever begin
      @(posedge vif.pclk);
      #1;                                             // 等這個邊緣的 NBA 更新與 monitor 的 write 都完成
      // 1. 先依「上一個 cycle」的狀態推進計數（與 RTL 相同的優先順序）
      if (en && count != 0) begin
        count--;
        if (count == 0) begin
          done = 1; n_expire++;
          if (ar) count = load; else en = 0;
        end
      end
      // 2. 套用這個邊緣完成的 APB 寫入（monitor 在 ACCESS 完成時送出）
      while (apb_fifo.try_get(t)) if (t.dir == APB_WRITE && !t.slverr) case (t.addr[7:0])
        8'h00: {ie, ar, en} = t.wdata[2:0];
        8'h04: begin load = t.wdata; count = t.wdata; end
        8'h0C: if (t.wdata[0]) done = 0;
      endcase
      // 3. 比對中斷腳位，並讓 RAL 知道 COUNT 的預期值
      if (vif.irq !== (done && ie)) begin
        n_err++;
        §uvm_error("SB", $sformatf("IRQ 不符：模型=%0b DUT=%0b（count=%0d）", done && ie, vif.irq, count))
      end
      void'(rm.count.predict(count, .kind(UVM_PREDICT_DIRECT)));
    end
  endtask

  function void report_phase(uvm_phase phase);
    §uvm_info("SB", $sformatf("計時到期 %0d 次，錯誤 %0d 次", n_expire, n_err), UVM_NONE)
  endfunction
endclass
// 註：上面的模型時序（推進與寫入的先後、#1step 的取樣點）必須和 RTL 規格完全一致，
//     假設 timescale 為 1ns、clock 週期 10ns。寫參考模型時最容易出錯的就是這種「同一個 cycle 內誰先誰後」的細節——
//     遇到不一致時，先回頭確認規格，而不是直接改模型去配合 RTL。

// ================= tests =================
class timer_base_test extends uvm_test;
  §uvm_component_utils(timer_base_test)
  timer_env env;
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  function void build_phase(uvm_phase phase); env = timer_env::type_id::create("env", this); endfunction
  function void end_of_elaboration_phase(uvm_phase phase); uvm_top.set_timeout(2ms, 0); endfunction
endclass

class timer_rand_test extends timer_base_test;
  §uvm_component_utils(timer_rand_test)
  function new(string name, uvm_component parent); super.new(name, parent); endfunction
  task run_phase(uvm_phase phase);
    phase.raise_objection(this);
    repeat (20) begin
      timer_start_seq s = timer_start_seq::type_id::create("s");
      timer_clear_seq c = timer_clear_seq::type_id::create("c");
      s.model = env.rm; c.model = env.rm;
      void'(s.randomize());
      s.start(env.apb_agt.sqr);
      if (s.irq_en) begin
        env.irq_ev.wait_on();                         // 已經觸發過也會立刻返回，不會漏接
        env.irq_ev.reset();
      end
      else          #((s.load_val + 2) * 10ns);
      c.start(env.apb_agt.sqr);
    end
    phase.drop_objection(this);
  endtask
endclass`},

{ t: '回顧與下一步', en: 'Review & What’s Next',
h: `<p>恭喜完成 100 天！回顧整個路線：</p>
<ul><li><b>SystemVerilog 基礎</b>：OOP（class、繼承、多型、抽象類別）、隨機化與約束、interface 與 clocking block、執行緒與同步。</li>
<li><b>UVM 核心機制</b>：factory 與 override、phase 與 objection、config_db、報告系統、object 方法。</li>
<li><b>激勵</b>：transaction、sequence、sequencer、driver、monitor、agent、virtual sequence、仲裁與 lock。</li>
<li><b>分析</b>：TLM、analysis port、scoreboard、參考模型（含 DPI）、比對器、functional coverage。</li>
<li><b>暫存器</b>：RAL 的欄位/暫存器/block/map、adapter、predictor、前門/後門、mirror、內建測試、callback、自動產生。</li>
<li><b>工程實務</b>：結束機制、timeout、除錯、重用、Makefile、regression、覆蓋率收斂、驗證計畫。</li></ul>
<p>接下來可以往這些方向深入：</p>
<ul><li><b>SystemVerilog Assertions（SVA）</b>與<b>形式驗證（formal verification）</b>：用數學方法證明性質，適合控制邏輯、仲裁器、協定。JasperGold、VC Formal、Questa Formal。</li>
<li><b>真正的協定 VIP</b>：讀 AMBA AXI4 規格，自己寫一個 AXI agent（outstanding、亂序、burst）。這是面試中常見的題目。</li>
<li><b>UVM 框架</b>：Siemens 的 <b>UVMF</b>（用 YAML 產生整套 testbench）、Cadence 的 <b>UVM-ML</b>、<b>UVM-SystemC</b>。</li>
<li><b>Python 驗證</b>：<b>cocotb</b> + <b>pyuvm</b>（UVM 的 Python 實作），可以搭配開源模擬器 Verilator / Icarus，適合自學與小型專案。</li>
<li><b>低功耗驗證</b>（UPF）、<b>gate-level simulation</b>、<b>硬體加速/模擬器</b>（Palladium、Zebu、Veloce）。</li>
<li><b>Portable Stimulus（PSS）</b>：Accellera 標準，用一份情境描述同時產生 UVM、C 測試與後矽測試。</li></ul>
<div class="uv-tip">參考資料：IEEE 1800.2 標準文件、Accellera UVM 使用者手冊（UVM User's Guide）、Siemens Verification Academy 的 UVM Cookbook、Chris Spear《SystemVerilog for Verification》、Ray Salemi《The UVM Primer》、ClueLogic 的 UVM 教學文章。最好的練習方式是：挑一個開源 IP（例如 OpenCores 的 UART、SPI、I2C），從零寫出完整的 UVM 驗證環境。</div>`,
c: String.raw`// 100 天後的自我檢查清單——能不看資料寫出這些，就真的學會了：
//
//  □ 一個交易類別：rand 欄位、合理 constraint、convert2string / do_copy / do_compare
//  □ 一個 driver：reset 處理、clocking block、item_done 永遠會被呼叫
//  □ 一個 monitor：每筆 new、協定檢查、analysis port
//  □ 一個 agent：active/passive、config object、vif 傳遞
//  □ 一個 scoreboard：predictor + 比對器 + check_phase 清空檢查 + phase_ready_to_end
//  □ 一組 covergroup：與 vPlan 對應、cross + ignore_bins
//  □ 一個 RAL 模型：adapter、explicit predictor、前門/後門、mirror(UVM_CHECK)
//  □ 一個 virtual sequence：協調多個 agent
//  □ 一個錯誤注入 test：factory override + report catcher
//  □ 一個 Makefile + regression 腳本：seed、PASS/FAIL 判斷、錯誤分組
//
// 下一個練習：用 pyuvm + cocotb + Verilator 把第 97–99 天的專案改寫成 Python 版本
//
//   # test_timer.py（pyuvm）
//   import pyuvm, cocotb
//   from pyuvm import *
//
//   class TimerTest(uvm_test):
//       def build_phase(self):
//           self.env = TimerEnv("env", self)
//       async def run_phase(self):
//           self.raise_objection()
//           seq = TimerStartSeq("seq")
//           await seq.start(self.env.apb_agt.sqr)
//           self.drop_objection()
//
//   @cocotb.test()
//   async def run(dut):
//       await uvm_root().run_test("TimerTest")
//
// 祝驗證順利，願你的 regression 永遠全綠！`}
);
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
// ================= 100 天學 UVM：方塊圖（逐步動畫；引擎共用 hs_viz.js） =================
// 顏色語意：hw UVM 元件 / sec DUT / mem 交易與資料 / key 設定、factory / ns test 與 top / atk 錯誤 / plain 其他；第 7 欄 'top' = 容器
(() => {
  const V = window.UVMVIZ = window.UVMVIZ || { D: {} };
  const A = (day, sp) => { V.D['d' + day] = sp; };

  A(1, { h: 290, n: {
    gen: [20, 30, 130, 55, 'Stimulus\n受限隨機產生', 'mem'], drv: [190, 30, 120, 55, 'Driver\n轉成訊號', 'hw'], dut: [350, 30, 110, 55, 'DUT', 'sec'],
    mon: [500, 30, 120, 55, 'Monitor\n觀察輸出', 'hw'], ref: [190, 200, 120, 55, 'Reference\nModel', 'hw'], sb: [500, 200, 120, 55, 'Scoreboard\n自動比對', 'hw'],
    cov: [350, 120, 110, 50, 'Coverage\n測到哪了', 'key'] },
  e: [['gen', 'drv'], ['drv', 'dut'], ['dut', 'mon'], ['mon', 'sb', '實際值'], ['gen', 'ref', '同一筆輸入'], ['ref', 'sb', '預期值'], ['mon', 'cov']],
  s: [
    { c: '現代驗證三個關鍵：<b>受限隨機</b>產生輸入、<b>自我檢查</b>、<b>覆蓋率導向</b>。UVM 就是把這三件事標準化的框架。', on: ['gen', 'sb', 'cov'] },
    { c: '亂數產生的交易經 Driver 轉成腳位訊號，打進 DUT。', pk: [['gen>drv', 'tr', 'm'], ['drv>dut', '訊號', 'h', { dl: 700 }]] },
    { c: 'Monitor 只看不動，把 DUT 的輸出重建成交易送給 Scoreboard。', pk: [['dut>mon', '訊號', 's'], ['mon>sb', 'actual', 'm', { dl: 700 }]] },
    { c: '同一筆輸入也送進參考模型算出預期值，Scoreboard 自動比對——<b>不用人看波形</b>。', ok: ['sb'], pk: [['gen>ref', 'tr', 'm'], ['ref>sb', 'expected', 'm', { dl: 700 }]] },
    { c: 'Coverage 統計「哪些情況已經測過」，決定什麼時候算測夠了，而不是「跑了多少 test」。', on: ['cov'], pk: [['mon>cov', 'sample', 'k']] }] });

  A(5, { h: 270, n: {
    a: [20, 50, 120, 50, 'handle a', 'ns'], b: [20, 175, 120, 50, 'handle b', 'ns'],
    o1: [300, 40, 180, 70, '物件 #1\naddr = 5', 'mem'], o2: [300, 170, 180, 70, '物件 #2\naddr = 0', 'mem'], gc: [520, 40, 100, 70, '沒人指向\n→ 自動回收', 'plain'] },
  e: [['a', 'o1'], ['b', 'o1'], ['b', 'o2'], ['o1', 'gc', '', { dash: 1 }]],
  s: [
    { c: '<code>a = new();</code>：handle 是「指向物件的遙控器」，物件本身在別處。', ok: ['a>o1'], on: ['o1'] },
    { c: '<code>b = a;</code> 只複製遙控器，<b>沒有產生新物件</b>：a、b 指向同一個物件。', on: ['a>o1', 'b>o1'] },
    { c: '<code>b.addr = 9;</code> → 從 a 看也變成 9。Monitor 重複用同一個物件送交易，Scoreboard 佇列每筆都會變成最後一筆，就是這個原因。', bad: ['o1'], on: ['b>o1'], set: { o1: '物件 #1\naddr = 9' } },
    { c: '<code>b = new();</code>：b 改指向新物件，a 不受影響。要獨立副本就 new 一個或用 <code>clone()</code>。', on: ['b>o2', 'a>o1'] },
    { c: '<code>a = null;</code>：沒有 handle 指向物件 #1，SystemVerilog 會自動回收，不用 free。', on: ['gc'], set: { o1: '物件 #1\n(無人指向)' } }] });

  A(14, { h: 290, n: {
    top: [20, 115, 130, 60, 'tb_top\n(module)', 'ns'], ifc: [230, 115, 140, 60, 'interface\napb_if', 'sec'], dut: [460, 115, 160, 60, 'DUT', 'sec'],
    db: [230, 225, 140, 50, 'uvm_config_db', 'key'], drv: [460, 225, 160, 50, 'Driver（class）\nvirtual apb_if vif', 'hw'], cl: [460, 20, 160, 55, 'class 不能直接\n摸 module 的訊號', 'plain'] },
  e: [['top', 'ifc', '實例化'], ['ifc', 'dut', '接腳位'], ['top', 'db', 'set(vif)', { bend: -30 }], ['db', 'drv', 'get(vif)'], ['drv', 'ifc', 'vif.psel <= 1']],
  s: [
    { c: 'class 是動態建立的物件，無法直接寫 module 裡的訊號。橋樑就是 <b>virtual interface</b>（指向 interface 實例的 handle）。', on: ['cl'] },
    { c: 'tb_top 實例化 interface，並把它接到 DUT 腳位上。', on: ['ifc'], pk: [['top>ifc', '', 'd'], ['ifc>dut', '', 's', { dl: 600 }]] },
    { c: 'tb_top 在 <code>initial</code> 裡把 interface 放進 config_db。', on: ['db'], pk: [['top>db', 'vif', 'k']] },
    { c: 'Driver 在 build_phase 用 <code>config_db::get</code> 拿到 vif；拿不到要立刻 <code>uvm_fatal</code>。', on: ['drv'], pk: [['db>drv', 'vif', 'k']] },
    { c: '之後 Driver 透過 vif 驅動訊號，訊號經 interface 到達 DUT。', ok: ['dut'], pk: [['drv>ifc', 'psel=1', 'h'], ['ifc>dut', '', 's', { dl: 700 }]] }] });

  A(15, { h: 260, n: {
    g: [20, 90, 140, 70, 'Generator\n(一個 thread)', 'hw'], mb: [230, 80, 180, 90, 'mailbox\n[ ]', 'mem'], d: [480, 90, 140, 70, 'Driver\n(另一個 thread)', 'hw'],
    n1: [20, 200, 600, 45, 'fork … join_none 讓兩個 thread 同時跑；mailbox 負責安全地傳遞交易', 'plain'] },
  e: [['g', 'mb', 'put()'], ['mb', 'd', 'get()']],
  s: [
    { c: '兩個平行執行的 thread 要傳資料：用 <b>mailbox</b>（有號誌保護的佇列）。', on: ['mb'] },
    { c: 'Generator <code>put()</code> 三筆交易。', pk: [['g>mb', 'tr1', 'm'], ['g>mb', 'tr2', 'm', { dl: 500 }], ['g>mb', 'tr3', 'm', { dl: 1000 }]], set: { mb: 'mailbox\n[tr3][tr2][tr1]' } },
    { c: 'Driver <code>get()</code> 取出最早的一筆（FIFO）。', pk: [['mb>d', 'tr1', 'm']], set: { mb: 'mailbox\n[tr3][tr2]' } },
    { c: '空的時候 <code>get()</code> 會<b>阻塞等待</b>；有大小限制的 mailbox 滿了 <code>put()</code> 也會等——兩邊自然同步。', on: ['d'], set: { mb: 'mailbox\n[ ]（空 → get 等待）' } },
    { c: 'UVM 裡這個角色由 sequencer ↔ driver 的 TLM 連線取代，概念完全一樣。', on: ['g', 'd'], set: { mb: 'mailbox\n[ ]' } }] });

  A(17, { h: 300, n: {
    rt: [240, 15, 160, 40, 'uvm_root (uvm_top)', 'plain'], t: [240, 80, 160, 40, 'uvm_test_top', 'ns'], env: [240, 145, 160, 40, 'env', 'hw'],
    agt: [110, 215, 130, 40, 'agt', 'hw'], sb: [400, 215, 130, 40, 'scb', 'hw'],
    sq: [15, 255, 85, 38, 'sqr', 'hw'], dr: [110, 255, 85, 38, 'drv', 'hw'], mo: [205, 255, 85, 38, 'mon', 'hw'],
    tr: [500, 80, 125, 70, 'transaction\n(uvm_object)\n不在樹裡', 'mem'] },
  e: [['rt', 't'], ['t', 'env'], ['env', 'agt'], ['env', 'sb'], ['agt', 'sq'], ['agt', 'dr'], ['agt', 'mo']],
  s: [
    { c: '<b>uvm_component</b> 在 build 時建立、整個模擬都存在，彼此形成一棵<b>元件樹</b>。', on: ['rt', 't', 'env', 'agt', 'sb'] },
    { c: '每個元件都有 parent，名字串起來就是完整路徑，例如 <code>uvm_test_top.env.agt.drv</code>。config_db 和 factory override 都用這個路徑。', on: ['t', 'env', 'agt', 'dr', 't>env', 'env>agt', 'agt>dr'] },
    { c: 'Component 有 phase（build、connect、run…）；Object 沒有。', on: ['sq', 'dr', 'mo'] },
    { c: '<b>uvm_object</b>（交易、sequence、設定物件）隨用隨建、用完就丟，<b>不掛在樹上</b>。', ok: ['tr'] }] });

  A(19, { h: 290, n: {
    t: [20, 25, 190, 60, 'err_test.build_phase\nset_type_override', 'ns'], f: [260, 25, 180, 60, 'Factory 對照表\nmy_drv → err_drv', 'key'],
    ag: [20, 150, 190, 65, 'agent.build_phase\nmy_drv::type_id::\ncreate("drv", this)', 'hw'],
    a: [480, 120, 140, 50, 'my_drv', 'hw'], b: [480, 210, 140, 55, 'err_drv\n(注入錯誤版)', 'atk'] },
  e: [['t', 'f', '登記'], ['ag', 'f', '我要 my_drv'], ['f', 'a'], ['f', 'b']],
  s: [
    { c: '平常：agent 用 <code>type_id::create</code> 向 factory 要一個 my_drv，factory 就給 my_drv。', ok: ['a'], pk: [['ag>f', 'create', 'h'], ['f>a', 'new', 'h', { dl: 700 }]], set: { f: 'Factory 對照表\n(無 override)' } },
    { c: '錯誤注入測試在 build_phase <b>先</b>登記 override：以後要 my_drv 一律給 err_drv。', on: ['f'], pk: [['t>f', 'override', 'k']], set: { f: 'Factory 對照表\nmy_drv → err_drv' } },
    { c: '同一行 create 程式碼，現在拿到的是 err_drv——<b>環境原始碼一行都沒改</b>。', bad: ['b'], pk: [['ag>f', 'create', 'h'], ['f>b', 'new', 'a', { dl: 700 }]] },
    { c: '前提：一定要用 <code>type_id::create</code>，直接 <code>new()</code> 就繞過 factory；override 也必須在目標被 create 之前設定。', on: ['ag'] }] });

  A(20, { h: 250, n: {
    b: [10, 40, 64, 55, 'build', 'hw'], c: [80, 40, 64, 55, 'connect', 'hw'], e: [150, 40, 64, 55, 'end_of_\nelab', 'plain'], s: [220, 40, 64, 55, 'start_of_\nsim', 'plain'],
    r: [290, 40, 64, 55, 'run', 'sec'], x: [360, 40, 64, 55, 'extract', 'plain'], k: [430, 40, 64, 55, 'check', 'plain'], p: [500, 40, 64, 55, 'report', 'plain'], f: [570, 40, 60, 55, 'final', 'plain'],
    n1: [10, 140, 280, 70, '不耗時（function）\n建立、連線、檢查架構', 'key'], n2: [290, 140, 64, 70, '耗時\ntask', 'sec'], n3: [360, 140, 270, 70, '不耗時（function）\n收集結果、比對、報告', 'key'] },
  e: [['b', 'c'], ['c', 'e'], ['e', 's'], ['s', 'r'], ['r', 'x'], ['x', 'k'], ['k', 'p'], ['p', 'f']],
  s: [
    { c: '所有元件<b>一起</b>依序走過這些 phase，前一個 phase 全部元件都做完，才進下一個。', on: ['b', 'r', 'f'] },
    { c: '<b>build</b>：由上而下（test → env → agent）建立子元件，因為父元件要先存在、先設定 config。', on: ['b', 'n1'] },
    { c: '<b>connect</b>：由下而上把 TLM port 接起來；end_of_elaboration 適合印出拓撲檢查。', on: ['c', 'e'], pk: [['b>c', '', 'h'], ['c>e', '', 'h', { dl: 500 }]] },
    { c: '<b>run</b> 是唯一會消耗模擬時間的 phase，所有元件的 run_phase 平行執行，由 objection 決定何時結束。', ok: ['r'], on: ['n2'], pk: [['s>r', '', 's']] },
    { c: '時間停止後：extract → check → report 收集結果、判斷 pass/fail、印報告。', on: ['x', 'k', 'p', 'n3'], pk: [['r>x', '', 'h'], ['x>k', '', 'h', { dl: 400 }], ['k>p', '', 'h', { dl: 800 }], ['p>f', '', 'h', { dl: 1200 }]] }] });

  A(22, { h: 270, n: {
    t: [20, 30, 170, 55, 'test.run_phase', 'ns'], sq: [20, 175, 170, 55, 'sequence 跑 100 筆', 'mem'],
    cn: [260, 100, 150, 70, 'objection 計數\n= 0', 'key'], ph: [470, 100, 150, 70, 'run_phase\n結束？', 'plain'] },
  e: [['t', 'cn', 'raise'], ['t', 'sq', 'start', { bend: 30 }], ['sq', 't', '完成', { bend: 30 }], ['cn', 'ph']],
  s: [
    { c: 'run_phase 什麼時候結束？UVM 看的是 <b>objection 計數</b>：所有人都放下（歸零）才結束。', on: ['cn'] },
    { c: 'test 開始時 <code>raise_objection</code> → 計數 = 1，run_phase 不會結束。', on: ['cn'], pk: [['t>cn', 'raise', 'k']], set: { cn: 'objection 計數\n= 1', ph: 'run_phase\n繼續' } },
    { c: '啟動 sequence，跑完所有交易（這段時間模擬時間在前進）。', pk: [['t>sq', 'start', 'd'], ['sq>t', 'done', 'm', { dl: 1100 }]] },
    { c: '<code>drop_objection</code> → 計數歸零 → run_phase 結束，進入 extract / check / report。', ok: ['ph'], pk: [['t>cn', 'drop', 'k'], ['cn>ph', '0', 's', { dl: 700 }]], set: { cn: 'objection 計數\n= 0', ph: 'run_phase\n結束 ✓' } },
    { c: '常見錯誤：忘了 raise → 時間 0 就結束，什麼都沒跑；忘了 drop → 永遠不結束，直到 timeout。', bad: ['cn'], set: { ph: '0 ns 結束 / 卡死' } }] });

  A(26, { h: 290, n: {
    t: [20, 25, 230, 60, 'test\nset(this, "env.agt*", "is_active", PASSIVE)', 'ns'],
    tb: [20, 205, 230, 60, 'tb_top\nset(null, "*", "vif", apb_if)', 'ns'],
    db: [300, 110, 150, 75, 'uvm_config_db\n(路徑, 名稱) → 值', 'key'],
    ag: [490, 25, 135, 60, 'env.agt\nget("is_active")', 'hw'], dr: [490, 205, 135, 60, 'env.agt.drv\nget("vif")', 'hw'] },
  e: [['t', 'db', 'set'], ['tb', 'db', 'set'], ['db', 'ag', 'get'], ['db', 'dr', 'get']],
  s: [
    { c: 'config_db 是一個全域的「布告欄」：誰在哪個<b>路徑範圍</b>下放了什麼名字的值。', on: ['db'] },
    { c: '上層在 build_phase 先 set：test 指定 agent 為 PASSIVE；tb_top 放 virtual interface。', pk: [['t>db', 'PASSIVE', 'k'], ['tb>db', 'vif', 'k', { dl: 500 }]] },
    { c: '下層在自己的 build_phase get：路徑符合（萬用字元 <code>env.agt*</code>）且名稱相同才拿得到。', ok: ['ag', 'dr'], pk: [['db>ag', 'PASSIVE', 'k'], ['db>dr', 'vif', 'k', { dl: 500 }]] },
    { c: '因為 build 是由上而下，上層的 set 一定發生在下層 get 之前。兩層都 set 時，<b>上層的優先</b>。', on: ['t'] },
    { c: '最常見的 bug：名稱或路徑打錯 → get 回傳 0。一定要檢查回傳值，並用 <code>+UVM_CONFIG_DB_TRACE</code> 除錯。', bad: ['dr'], set: { dr: 'env.agt.drv\nget("vfi") ✗' } }] });

  A(35, { h: 300, n: {
    t: [10, 10, 500, 280, 'test', 'ns', 'top'], env: [25, 40, 470, 240, 'env', 'hw', 'top'], ag: [40, 70, 300, 195, 'agent (active)', 'hw', 'top'],
    sq: [55, 105, 110, 50, 'sequencer', 'hw'], dr: [215, 105, 110, 50, 'driver', 'hw'], mo: [215, 195, 110, 50, 'monitor', 'hw'],
    sb: [365, 210, 115, 50, 'scoreboard', 'hw'], dut: [540, 60, 90, 200, 'DUT\n(經 vif)', 'sec'], sqx: [55, 195, 110, 50, 'sequence', 'mem'] },
  e: [['sqx', 'sq', 'start'], ['sq', 'dr', 'item'], ['dr', 'dut'], ['dut', 'mo'], ['mo', 'sb', 'ap']],
  s: [
    { c: '一個完整 UVM 環境的骨架：<b>test 包 env，env 包 agent 與 scoreboard</b>，agent 裡有 sequencer、driver、monitor。', on: ['t', 'env', 'ag'] },
    { c: 'test 選擇要跑哪個 sequence，在 sequencer 上啟動。', on: ['sqx'], pk: [['sqx>sq', 'start', 'm']] },
    { c: 'sequencer 把交易交給 driver，driver 經 virtual interface 驅動 DUT。', pk: [['sq>dr', 'tr', 'm'], ['dr>dut', '訊號', 'h', { dl: 700 }]] },
    { c: 'monitor 觀察腳位、重建交易，經 analysis port 廣播給 scoreboard。', ok: ['sb'], pk: [['dut>mo', '訊號', 's'], ['mo>sb', 'tr', 'm', { dl: 700 }]] },
    { c: '換 DUT 時大多只要換 agent；換測試情境只要換 test / sequence——這就是 UVM 的重用性。', on: ['ag', 'sqx'] }] });

  A(38, { h: 280, n: {
    sq: [20, 105, 150, 70, 'sequence\nbody()', 'mem'], sr: [245, 105, 150, 70, 'sequencer\n(仲裁)', 'hw'], dr: [470, 105, 150, 70, 'driver\nrun_phase', 'hw'],
    s1: [20, 15, 600, 45, '時間軸：start_item → 隨機化 → finish_item → get_next_item → 驅動 → item_done', 'plain'],
    ok: [245, 220, 150, 45, 'finish_item 返回', 'key'] },
  e: [['sq', 'sr'], ['sr', 'dr'], ['sr', 'ok', '', { dash: 1 }]],
  s: [
    { c: '<code>start_item(req)</code>：向 sequencer 申請，<b>等到被仲裁選中</b>才返回。', on: ['sq', 'sr'], pk: [['sq>sr', 'request', 'm']] },
    { c: '拿到使用權後才 <code>randomize()</code>——這樣可以根據最新狀態（例如 late randomization）決定內容。', on: ['sq'], set: { sq: 'sequence\nreq.randomize()' } },
    { c: '<code>finish_item(req)</code>：把交易送出，然後<b>阻塞等待</b> driver 做完。', pk: [['sq>sr', 'req', 'm'], ['sr>dr', 'req', 'm', { dl: 700 }]], set: { sq: 'sequence\nfinish_item 等待中' } },
    { c: 'driver 的 <code>get_next_item(req)</code> 拿到交易，透過 vif 驅動到 DUT。', on: ['dr'], set: { dr: 'driver\n驅動訊號中…' } },
    { c: 'driver 呼叫 <code>item_done()</code> → finish_item 才返回，sequence 才能送下一筆。這個握手保證交易是<b>一筆一筆</b>依序進行。', ok: ['ok'], pk: [['sr>dr', 'item_done', 'h', { rev: 1 }], ['sr>ok', '', 'k', { dl: 800 }]], set: { dr: 'driver\nitem_done()', sq: 'sequence\nbody()' } }] });

  A(44, { h: 280, n: {
    dut: [20, 110, 110, 60, 'DUT', 'sec'], vif: [170, 110, 110, 60, 'vif\n(只讀)', 'sec'], mo: [320, 105, 130, 70, 'Monitor\n重建交易', 'hw'],
    sb: [500, 25, 120, 50, 'Scoreboard', 'hw'], cv: [500, 115, 120, 50, 'Coverage', 'key'], lg: [500, 205, 120, 50, '交易記錄', 'plain'] },
  e: [['dut', 'vif'], ['vif', 'mo', '取樣'], ['mo', 'sb', 'ap.write'], ['mo', 'cv'], ['mo', 'lg']],
  s: [
    { c: 'Monitor 是<b>被動</b>的：只讀訊號、不驅動任何東西，所以 passive agent 也能用它。', on: ['mo'] },
    { c: '每個 clock 依協定取樣（例如 APB 在 PSEL && PENABLE && PREADY 時），把一連串訊號重建成一筆交易。', pk: [['dut>vif', '', 's'], ['vif>mo', 'paddr, pwdata', 's', { dl: 600 }]] },
    { c: '每筆都要 <b>new 一個新物件</b>再送出，否則所有訂閱者拿到的是同一個 handle。', on: ['mo'], set: { mo: 'Monitor\ntr = new()' } },
    { c: '透過 analysis port 廣播給所有訂閱者，Monitor 不需要知道有誰在聽。', ok: ['sb', 'cv', 'lg'], pk: [['mo>sb', 'tr', 'm'], ['mo>cv', 'tr', 'm'], ['mo>lg', 'tr', 'm']], set: { mo: 'Monitor\n重建交易' } }] });

  A(45, { h: 280, n: {
    a1: [10, 20, 360, 245, 'agent A：is_active = UVM_ACTIVE', 'hw', 'top'], sq: [25, 60, 105, 50, 'sequencer', 'hw'], dr: [145, 60, 105, 50, 'driver', 'hw'], mo: [145, 185, 105, 50, 'monitor', 'hw'],
    a2: [390, 20, 240, 245, 'agent B：UVM_PASSIVE', 'plain', 'top'], mo2: [455, 185, 110, 50, 'monitor', 'hw'],
    bus: [270, 115, 85, 50, '介面', 'sec'], bus2: [455, 70, 110, 50, '另一個介面\n(別人在驅動)', 'sec'] },
  e: [['sq', 'dr'], ['dr', 'bus'], ['bus', 'mo'], ['bus2', 'mo2']],
  s: [
    { c: '<b>Active agent</b> 有 sequencer + driver + monitor：會主動產生刺激。', on: ['a1', 'sq', 'dr', 'mo'] },
    { c: '它驅動介面，同時用自己的 monitor 觀察結果。', pk: [['sq>dr', 'tr', 'm'], ['dr>bus', '', 'h', { dl: 600 }], ['bus>mo', '', 's', { dl: 1200 }]] },
    { c: '<b>Passive agent</b> 只建 monitor：用在介面由別人驅動時（例如子系統的內部介面，或系統層級重用）。', on: ['a2', 'mo2'], pk: [['bus2>mo2', '', 's']] },
    { c: '在 build_phase 依 <code>get_is_active()</code> 決定要不要建 sequencer / driver。同一個 agent 類別兩種場合都能用。', on: ['a1', 'a2'] }] });

  A(48, { h: 280, n: {
    vs: [20, 110, 150, 60, 'virtual sequence\n協調整體情境', 'mem'], vq: [225, 110, 150, 60, 'virtual sequencer\n只放 handle', 'hw'],
    s1: [440, 20, 180, 50, 'APB sequencer', 'hw'], s2: [440, 110, 180, 50, 'AXI sequencer', 'hw'], s3: [440, 200, 180, 50, 'IRQ sequencer', 'hw'] },
  e: [['vs', 'vq'], ['vq', 's1'], ['vq', 's2'], ['vq', 's3']],
  s: [
    { c: '多個介面要<b>協調</b>：先用 APB 設定暫存器，再從 AXI 灌資料，最後等中斷。單一 agent 的 sequence 做不到。', on: ['s1', 's2', 's3'] },
    { c: 'virtual sequencer 不產生交易，只持有各個真正 sequencer 的 handle（在 connect_phase 指定）。', on: ['vq'] },
    { c: '第 1 步：在 APB sequencer 上啟動設定 sequence。', pk: [['vs>vq', '', 'm'], ['vq>s1', 'cfg_seq', 'm', { dl: 600 }]] },
    { c: '第 2 步：fork 同時在 AXI 灌資料、在 IRQ 等中斷。', pk: [['vq>s2', 'data_seq', 'm'], ['vq>s3', 'wait_irq', 'm']] },
    { c: 'virtual sequence 本身就是「整個測試情境的劇本」，各介面的 sequence 照樣可重用。', ok: ['vs'] }] });

  A(56, { h: 270, n: {
    pc: [20, 25, 230, 220, 'producer 元件', 'hw', 'top'], pt: [140, 110, 95, 50, 'port ▶', 'key'], pg: [35, 110, 90, 50, '產生 tr', 'mem'],
    cc: [330, 25, 290, 220, 'consumer 容器', 'hw', 'top'], ex: [345, 110, 95, 50, '▶ export', 'key'], ic: [460, 60, 145, 160, 'consumer 子元件', 'hw', 'top'], im: [475, 110, 115, 50, '▶ imp\nput() 實作', 'sec'] },
  e: [['pg', 'pt'], ['pt', 'ex', 'connect'], ['ex', 'im']],
  s: [
    { c: 'TLM 用「呼叫函式」來傳交易，取代 mailbox：誰呼叫、誰實作要分清楚。', on: ['pt', 'im'] },
    { c: '<b>port</b>：發起呼叫的一方（「我要呼叫 put()」）。', on: ['pt'], pk: [['pg>pt', 'tr', 'm']] },
    { c: '<b>export</b>：把呼叫往內轉交，讓外面看不到內部結構。', on: ['ex'], pk: [['pt>ex', 'put(tr)', 'k']] },
    { c: '<b>imp</b>：真正實作 <code>put()</code> 的終點。呼叫一路傳到這裡執行。', ok: ['im'], pk: [['ex>im', 'put(tr)', 'k']] },
    { c: '連線規則在 connect_phase：<code>port.connect(export)</code>、<code>export.connect(imp)</code>。發起端連向實作端。', on: ['pt>ex', 'ex>im'] }] });

  A(59, { h: 280, n: {
    mo: [20, 105, 150, 70, 'Monitor\nap.write(tr)', 'hw'], ap: [215, 115, 90, 50, 'analysis\nport', 'key'],
    s1: [360, 20, 140, 50, 'Scoreboard', 'hw'], s2: [360, 115, 140, 50, 'Coverage', 'hw'], s3: [360, 210, 140, 50, '交易記錄', 'hw'], n: [520, 90, 105, 100, '0 個訂閱者\n也不會出錯', 'plain'] },
  e: [['mo', 'ap'], ['ap', 's1'], ['ap', 's2'], ['ap', 's3']],
  s: [
    { c: '<b>Analysis port</b> 是一對多的廣播：一次 <code>write()</code>，所有連上的訂閱者都收到。', on: ['ap'] },
    { c: 'Monitor 呼叫 <code>ap.write(tr)</code>。', pk: [['mo>ap', 'tr', 'm']] },
    { c: '依序呼叫每個訂閱者的 <code>write()</code>。', ok: ['s1', 's2', 's3'], pk: [['ap>s1', 'tr', 'm'], ['ap>s2', 'tr', 'm'], ['ap>s3', 'tr', 'm']] },
    { c: '<code>write()</code> 是 function，<b>不能耗時、不會阻塞</b>，所以 Monitor 不會被慢的訂閱者拖住。需要等待就在訂閱端接 analysis FIFO。', on: ['n'] }] });

  A(63, { h: 290, n: {
    im: [20, 30, 140, 50, '輸入端 Monitor', 'hw'], om: [20, 205, 140, 50, '輸出端 Monitor', 'hw'],
    rm: [210, 30, 150, 50, 'Reference Model', 'hw'], eq: [410, 30, 210, 50, '預期佇列 [e3][e2][e1]', 'mem'],
    cmp: [410, 125, 210, 60, '比對器\nin-order / out-of-order', 'key'], rp: [410, 225, 210, 50, 'check_phase：佇列要空', 'plain'] },
  e: [['im', 'rm', 'tr'], ['rm', 'eq', 'expected'], ['om', 'cmp', 'actual'], ['eq', 'cmp'], ['cmp', 'rp']],
  s: [
    { c: 'Scoreboard 的經典結構：<b>預期值</b>從輸入算、<b>實際值</b>從輸出抓，兩邊對起來。', on: ['rm', 'cmp'] },
    { c: '輸入交易送進參考模型，算出的預期結果排進佇列。', pk: [['im>rm', 'in', 'm'], ['rm>eq', 'exp', 'm', { dl: 700 }]] },
    { c: '輸出端 Monitor 抓到實際結果，從佇列取出對應的預期值比對。', ok: ['cmp'], pk: [['om>cmp', 'act', 'm'], ['eq>cmp', 'e1', 'm']], set: { eq: '預期佇列 [e3][e2]' } },
    { c: '不一致就 <code>uvm_error</code> 並印出兩邊內容。DUT 會亂序回應時，要用 ID / 位址當 key 做 out-of-order 比對。', bad: ['cmp'], set: { cmp: '比對器\nmismatch → uvm_error' } },
    { c: '模擬結束時佇列裡還有東西 = DUT <b>漏了輸出</b>。在 check_phase 檢查佇列是否為空，否則會悄悄漏報。', bad: ['rp'], pk: [['cmp>rp', '', 'k']], set: { cmp: '比對器\nin-order / out-of-order', rp: 'check_phase：還剩 2 筆！' } }] });

  A(71, { h: 300, n: {
    sq: [20, 20, 190, 55, 'reg sequence\nrm.CTRL.write(5)', 'mem'], rm: [20, 120, 190, 60, 'Register Model\n(desired / mirror)', 'key'],
    ad: [260, 120, 130, 60, 'Adapter\nreg2bus', 'hw'], ag: [440, 120, 180, 60, 'APB sequencer\n+ driver', 'hw'],
    dut: [440, 230, 180, 50, 'DUT 暫存器', 'sec'], mo: [260, 230, 130, 50, 'Monitor', 'hw'], pr: [20, 230, 190, 50, 'Predictor\nbus2reg', 'hw'] },
  e: [['sq', 'rm'], ['rm', 'ad'], ['ad', 'ag', 'APB tr'], ['ag', 'dut'], ['dut', 'mo'], ['mo', 'pr'], ['pr', 'rm', '更新 mirror']],
  s: [
    { c: 'RAL 讓測試用<b>暫存器名稱</b>操作，而不是自己拼匯流排交易：<code>rm.CTRL.write(5)</code>。', on: ['sq'], pk: [['sq>rm', 'write 5', 'm']] },
    { c: 'Adapter 把通用的暫存器操作轉成具體的 APB 交易（reg2bus）。換匯流排只要換 Adapter。', on: ['ad'], pk: [['rm>ad', 'reg op', 'k'], ['ad>ag', 'APB tr', 'm', { dl: 700 }]] },
    { c: 'Agent 照常把交易打到 DUT。', ok: ['dut'], pk: [['ag>dut', 'PWRITE', 'h']] },
    { c: 'Monitor 看到匯流排交易，Predictor 用 bus2reg 反推是哪個暫存器，更新 mirror。', pk: [['dut>mo', '', 's'], ['mo>pr', 'tr', 'm', { dl: 600 }], ['pr>rm', 'CTRL=5', 'k', { dl: 1200 }]], set: { rm: 'Register Model\nmirror: CTRL = 5' } },
    { c: '這樣就算別的 master 改了暫存器，mirror 也跟得上；之後 <code>mirror(UVM_CHECK)</code> 可以自動比對 DUT 的實際值。', on: ['rm'] }] });

  A(78, { h: 270, n: {
    sq: [20, 25, 190, 55, 'test\nCTRL.peek() / poke()', 'mem'], rm: [20, 120, 190, 60, 'Register Model\nhdl_path = "u_regs.ctrl_q"', 'key'],
    bus: [270, 25, 150, 55, 'APB 匯流排\n(前門)', 'plain'], dut: [470, 110, 150, 80, 'DUT\nu_regs.ctrl_q', 'sec'] },
  e: [['sq', 'rm'], ['rm', 'bus', '', { dash: 1 }], ['bus', 'dut', '', { dash: 1 }], ['rm', 'dut', 'DPI 直接讀寫訊號']],
  s: [
    { c: '<b>前門（front-door）</b>：走真的匯流排，耗模擬時間，會經過 DUT 的存取權限邏輯。', on: ['bus'], pk: [['rm>bus', 'APB', 'm'], ['bus>dut', '', 'm', { dl: 700 }]] },
    { c: '<b>後門（back-door）</b>：依 hdl_path 直接讀寫 RTL 裡的正反器，<b>0 時間</b>、不經過匯流排。', ok: ['dut'], pk: [['sq>rm', 'peek', 'm'], ['rm>dut', 'peek', 'k', { dl: 600 }]] },
    { c: '用途：快速初始化大量暫存器或記憶體、檢查前門寫入是否真的生效、讀取軟體看不到的內部狀態。', pk: [['rm>dut', 'poke', 'k']] },
    { c: '注意：後門會<b>繞過</b> RO、W1C 等存取規則與副作用；hdl_path 寫錯要等執行時才發現。驗證存取權限本身一定要用前門。', bad: ['rm>dut'] }] });
})();
// ================= 100 天學 UVM：介面（左側 100 天清單 + 右側觀念講解與範例程式碼） =================
(() => {
  const root = document.getElementById('uvmRoot');
  if (!root || !window.UVM_D) return;
  const D = window.UVM_D;
  const PARTS = [
    [1, 15, 'SystemVerilog 驗證基礎'],
    [16, 35, 'UVM 基礎機制'],
    [36, 55, '激勵產生：sequence 到 agent'],
    [56, 70, 'TLM、scoreboard 與 coverage'],
    [71, 85, '暫存器模型 RAL'],
    [86, 100, '進階實務與 APB 專案']
  ];
  const partOf = n => PARTS.findIndex(([a, b]) => n >= a && n <= b);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BT = s => String(s).replace(/§/g, '`');          // 資料裡用 § 代表反引號

  // ---------- 樣式 ----------
  const css = document.createElement('style');
  css.textContent = `
.uv-vz { color: var(--accent); font-size: 0.7rem; font-weight: 400; }
#uvmRoot { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 900px) { #uvmRoot { grid-template-columns: minmax(0, 1fr); } .uv-side { display: none !important; } }
.uv-side { position: sticky; top: 12px; max-height: calc(100vh - 24px); overflow-y: auto; padding: 8px !important; gap: 0 !important; scrollbar-width: thin; }
.uv-side details { border-bottom: 1px solid var(--line); }
.uv-side details:last-child { border-bottom: 0; }
.uv-side summary { cursor: pointer; list-style: none; display: flex; gap: 6px; align-items: baseline; padding: 8px 6px; font: 600 0.8rem var(--sans); color: var(--fg); }
.uv-side summary::-webkit-details-marker { display: none; }
.uv-side summary::before { content: "▸"; color: var(--muted); font-size: .7rem; transition: transform .15s; }
.uv-side details[open] summary::before { transform: rotate(90deg); }
.uv-side summary small { margin-left: auto; font: 0.7rem var(--mono); color: var(--muted); }
.uv-side button { display: flex; gap: 8px; align-items: baseline; width: 100%; text-align: left; background: none; border: 0; border-radius: 6px; padding: 5px 8px; font: 0.84rem/1.35 var(--sans); color: var(--fg); cursor: pointer; }
.uv-side button small { font: 0.7rem var(--mono); color: var(--muted); min-width: 2.2em; }
.uv-side button:hover { background: var(--well); }
.uv-side button[aria-current="true"] { background: var(--accent); color: var(--accent-ink); }
.uv-side button[aria-current="true"] small { color: inherit; opacity: .8; }
.uv-main { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.uv-pick { display: none; }
@media (max-width: 900px) { .uv-pick { display: block; } }
.uv-pick select { width: 100%; }
.uv-head { gap: 8px !important; }
.uv-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font: 0.8rem var(--mono); color: var(--muted); }
.uv-meta .uv-part { font-family: var(--sans); background: var(--well); border: 1px solid var(--line); border-radius: 999px; padding: 1px 10px; }
.uv-title { margin: 0; font: 700 1.35rem/1.3 var(--sans); color: var(--fg); }
.uv-title span { display: block; font: 500 0.88rem var(--mono); color: var(--muted); margin-top: 2px; }
.uv-prog { height: 4px; border-radius: 2px; background: var(--well); overflow: hidden; }
.uv-prog i { display: block; height: 100%; background: var(--accent); }
.uv-nav { display: flex; gap: 8px; flex-wrap: wrap; }
.uv-nav .b { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.uv-body { font-size: 0.95rem; line-height: 1.75; }
.uv-body p { margin: 0 0 10px; }
.uv-body ul, .uv-body ol { margin: 0 0 10px; padding-left: 1.4em; }
.uv-body li { margin: 2px 0; }
.uv-body li ul { margin: 2px 0; }
.uv-body code { font: 0.86em var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; overflow-wrap: anywhere; }
.uv-tip, .uv-warn { border-radius: 6px; padding: 8px 12px; margin: 8px 0; font-size: 0.9rem; }
.uv-tip { background: var(--ok-bg); border-left: 3px solid var(--ok); }
.uv-warn { background: var(--err-bg); border-left: 3px solid var(--err); }
.uv-tblw { overflow-x: auto; margin: 6px 0 10px; }
table.uv-t { border-collapse: collapse; font-size: 0.86rem; min-width: 100%; }
table.uv-t th, table.uv-t td { border: 1px solid var(--line); padding: 5px 8px; text-align: left; vertical-align: top; }
table.uv-t th { background: var(--well); font-weight: 600; white-space: nowrap; }
.uv-codebar { display: flex; align-items: center; gap: 8px; }
.uv-codebar h2 { flex: 1; }
.uv-code { margin: 0; font: 0.82rem/1.6 var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; overflow: auto; max-height: 75vh; tab-size: 2; white-space: pre; counter-reset: ln; }
.uv-code.wrap { white-space: pre-wrap; overflow-wrap: anywhere; }
.uv-code .ln { display: block; padding-left: 3.2em; text-indent: -3.2em; }
.uv-code .ln::before { counter-increment: ln; content: counter(ln); display: inline-block; width: 2.4em; margin-right: .8em; text-align: right; color: var(--muted); opacity: .55; text-indent: 0; user-select: none; -webkit-user-select: none; }
.uv-code .k { color: var(--accent); font-weight: 600; }
.uv-code .c { color: var(--muted); font-style: italic; }
.uv-code .s { color: var(--ok); }
.uv-code .m { color: var(--c-t, #e07800); font-weight: 600; }
.uv-code .n { color: var(--c-d, #8b44d6); }
.uv-code .f { color: var(--ma20, #d6336c); }
.uv-code .t { color: var(--c-f, #2563eb); }
.uv-key { font: 0.75rem var(--sans); color: var(--muted); }
@media (max-width: 900px), (hover: none) { .uv-key { display: none; } }
`;
  document.head.appendChild(css);

  // ---------- 語法上色（SystemVerilog；Makefile / Python 用簡單模式） ----------
  const SV_KW = new Set(('module endmodule interface endinterface package endpackage class endclass function endfunction task endtask ' +
    'begin end if else case endcase default for foreach forever repeat while do return break continue fork join join_any join_none ' +
    'initial always always_ff always_comb assign input output inout ref const static virtual extends local protected pure ' +
    'typedef enum struct packed union rand randc constraint solve before inside dist with new this super null import export ' +
    'automatic void modport clocking endclocking property endproperty sequence endsequence assert assume cover covergroup endgroup ' +
    'coverpoint cross bins illegal_bins ignore_bins wildcard binsof intersect option parameter localparam wait disable posedge negedge ' +
    'or and iff soft unique priority bind program endprogram type unsigned signed').split(' '));
  const SV_TY = new Set('logic bit byte int shortint longint integer real time string event mailbox semaphore reg wire chandle'.split(' '));
  const PY_KW = new Set('import from def class return if elif else for in while try except with as and or not is None True False async await lambda pass raise yield print'.split(' '));
  function hl(code, lang) {
    const re = lang === 'py'
      ? /(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\$\([^)\n]*\))|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g
      : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*")|(`\w+)|(\$\w+)|(\b\d*'[sS]?[bodhBODH][0-9a-fA-F_xXzZ?]+|\b\d+(?:\.\d+)?(?:ns|us|ms|ps|s)?\b)|([A-Za-z_]\w*)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index)); last = re.lastIndex;
      const [tok, cmt, str, mac, sys, num, id] = lang === 'py' ? [m[0], m[1], m[2], null, m[3], m[4], m[5]] : m;
      if (cmt) out += `<span class="c">${esc(tok)}</span>`;
      else if (str) out += `<span class="s">${esc(tok)}</span>`;
      else if (mac) out += `<span class="m">${esc(tok)}</span>`;
      else if (sys) out += `<span class="f">${esc(tok)}</span>`;
      else if (num) out += `<span class="n">${esc(tok)}</span>`;
      else if (id) {
        if (lang === 'py' ? PY_KW.has(id) : SV_KW.has(id)) out += `<span class="k">${id}</span>`;
        else if (lang !== 'py' && (SV_TY.has(id) || /^uvm_\w+$/.test(id))) out += `<span class="t">${id}</span>`;
        else out += esc(id);
      } else out += esc(tok);
    }
    out += esc(code.slice(last));
    // 每一行包成 .ln，才能顯示行號（跨行的註解 span 要在換行處斷開再接上）
    let inC = false;
    return out.split('\n').map(line => {
      const opens = (line.match(/<span class="[a-z]">/g) || []).length, closes = (line.match(/<\/span>/g) || []).length;
      const net = opens - closes + (inC ? 1 : 0), pre = inC ? '<span class="c">' : '';
      inC = net > 0;
      return `<span class="ln">${pre}${line}${inC ? '</span>' : ''}</span>`;
    }).join('');
  }
  const langOf = c => /^\s*#/.test(c) ? 'py' : 'sv';

  // ---------- 版面 ----------
  const pad = n => String(n).padStart(3, '0');
  root.innerHTML = `<div class="card uv-side" id="uvSide">${PARTS.map(([a, b, name], pi) =>
    `<details data-p="${pi}"><summary>${esc(name)}<small>${a}–${b}</small></summary>` +
    D.slice(a - 1, b).map((d, i) => `<button type="button" data-d="${a + i}"><small>${a + i}</small><span>${esc(d.t)}${window.UVMVIZ && UVMVIZ.D['d' + (a + i)] ? '<b class="uv-vz" title="有方塊圖"> ▣</b>' : ''}</span></button>`).join('') +
    `</details>`).join('')}</div>
<div class="uv-main">
  <div class="uv-pick"><select id="uvPick" aria-label="選擇天數">${PARTS.map(([a, b, name]) =>
    `<optgroup label="${esc(name)}">` + D.slice(a - 1, b).map((d, i) => `<option value="${a + i}">Day ${a + i}　${esc(d.t)}</option>`).join('') + '</optgroup>').join('')}</select></div>
  <div class="card uv-head">
    <div class="uv-meta"><span id="uvDay"></span><span class="uv-part" id="uvPart"></span><span class="uv-key">← → 切換天數</span></div>
    <h3 class="uv-title" id="uvTitle"></h3>
    <div class="uv-prog"><i id="uvProg"></i></div>
    <div class="uv-nav"><button type="button" class="b" id="uvPrev"></button><button type="button" class="b pri" id="uvNext"></button></div>
  </div>
  <div class="card" id="uvViz" hidden><h2>方塊圖：一步一步看</h2><div class="hv-host"></div></div>
  <div class="card"><h2>觀念講解</h2><div class="uv-body" id="uvBody"></div></div>
  <div class="card"><div class="uv-codebar"><h2>範例程式碼</h2><button type="button" class="b sm" id="uvWrap" aria-pressed="false">自動換行</button><button type="button" class="b sm" id="uvCopy">複製</button></div>
    <pre class="uv-code" id="uvCode"></pre></div>
  <div class="uv-nav"><button type="button" class="b" id="uvPrev2"></button><button type="button" class="b pri" id="uvNext2"></button></div>
</div>`;

  const $q = id => document.getElementById(id);
  let cur = 0;
  function open(n, scroll) {
    n = Math.min(Math.max(1, n | 0), D.length);
    const d = D[n - 1], pi = partOf(n);
    cur = n;
    $q('uvDay').textContent = `Day ${pad(n)} / 100`;
    $q('uvPart').textContent = `第 ${pi + 1} 部分 · ${PARTS[pi][2]}`;
    $q('uvTitle').innerHTML = `${esc(d.t)}<span>${esc(d.en)}</span>`;
    $q('uvProg').style.width = (n / D.length * 100) + '%';
    $q('uvBody').innerHTML = BT(d.h).replace(/<table class="uv-t">/g, '<div class="uv-tblw"><table class="uv-t">').replace(/<\/table>/g, '</table></div>');
    { const vz = $q('uvViz'), sp = window.HSVIZ && window.UVMVIZ && UVMVIZ.D['d' + n]; vz.hidden = !sp; const host = vz.querySelector('.hv-host'); host.innerHTML = ''; if (sp) HSVIZ.render(host, 'd' + n, UVMVIZ.D); }
    const code = BT(d.c);
    $q('uvCode').innerHTML = hl(code, langOf(code));
    $q('uvCode').scrollTop = 0; $q('uvCode').scrollLeft = 0;
    for (const [p, nx] of [['uvPrev', 'uvNext'], ['uvPrev2', 'uvNext2']]) {
      $q(p).disabled = n === 1;  $q(p).textContent = n === 1 ? '‹ 已經是第一天' : `‹ Day ${n - 1}　${D[n - 2].t}`;
      $q(nx).disabled = n === D.length; $q(nx).textContent = n === D.length ? '完成 100 天！' : `Day ${n + 1}　${D[n].t} ›`;
    }
    root.querySelectorAll('.uv-side button').forEach(b => b.setAttribute('aria-current', +b.dataset.d === n));
    root.querySelectorAll('.uv-side details').forEach(el => { if (+el.dataset.p === pi) el.open = true; });
    const btn = root.querySelector(`.uv-side button[data-d="${n}"]`);
    if (btn) { const side = $q('uvSide'), r = btn.getBoundingClientRect(), sr = side.getBoundingClientRect(); if (r.top < sr.top || r.bottom > sr.bottom) side.scrollTop += r.top - sr.top - sr.height / 3; }
    $q('uvPick').value = String(n);
    try { localStorage.setItem('hexlab-uvm-day', String(n)); } catch (e) {}
    if (scroll) { const v = document.getElementById('v-uvm'); (v || root).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }
  $q('uvSide').addEventListener('click', e => { const b = e.target.closest('button[data-d]'); if (b) open(+b.dataset.d, true); });
  $q('uvPick').addEventListener('change', e => open(+e.target.value, true));
  for (const id of ['uvPrev', 'uvPrev2']) $q(id).addEventListener('click', () => open(cur - 1, true));
  for (const id of ['uvNext', 'uvNext2']) $q(id).addEventListener('click', () => open(cur + 1, true));
  $q('uvWrap').addEventListener('click', e => { const on = $q('uvCode').classList.toggle('wrap'); e.currentTarget.setAttribute('aria-pressed', on); });
  $q('uvCopy').addEventListener('click', async e => {
    const b = e.currentTarget, txt = BT(D[cur - 1].c);
    try { await navigator.clipboard.writeText(txt); b.textContent = '已複製 ✓'; }
    catch (err) {
      const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); b.textContent = '已複製 ✓'; } catch (e2) { b.textContent = '複製失敗'; } ta.remove();
    }
    setTimeout(() => { b.textContent = '複製'; }, 1500);
  });
  document.addEventListener('keydown', e => {
    const v = document.getElementById('v-uvm');
    if (!v || v.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    if (e.key === 'ArrowRight' && cur < D.length) { open(cur + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' && cur > 1) { open(cur - 1); e.preventDefault(); }
  });

  let start = 1; try { start = +localStorage.getItem('hexlab-uvm-day') || 1; } catch (e) {}
  open(start);
  window.UVM_OPEN = open;
})();
