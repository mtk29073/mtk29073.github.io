// ================= 手動跑題白板（一般選單）=================
// 資料存在這個瀏覽器的 localStorage（hexlab-board），可匯出 / 匯入 JSON；不會上傳到任何地方。
(() => {
  const root = document.getElementById('boardRoot');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';

  const KEY = 'hexlab-board';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const sget = (k, d) => { try { if (typeof store !== 'undefined') return store.get(k, d); const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
  const sset = (k, v) => { try { if (typeof store !== 'undefined') return store.set(k, v); localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const COLORS = ['var(--accent)', '#e08a00', '#17944a', '#dc2626', '#7c3aed', '#0e8fa8', '#db2777', '#6b7280', 'var(--fg)'];
  const CNAMES = ['藍', '橘', '綠', '紅', '紫', '青', '粉紅', '灰', '黑'];
  let miniColor = false;

  // 元件種類：n 名稱、ic 圖示、def 預設內容、ml 可多行、hint 編輯提示、round 連線時當橢圓
  const T = {
    title: { n: '標題', ic: 'T', def: '題目：Two Sum', hint: '一行標題' },
    text: { n: '文字', ic: 't', def: '想法：用雜湊表記住看過的數字', ml: true, hint: '可多行；Ctrl+Enter 完成' },
    code: { n: '程式碼', ic: '{}', def: 'for i, x in enumerate(nums):\n    if target - x in seen:\n        return [seen[target - x], i]\n    seen[x] = i', ml: true, hint: '可多行；Tab 縮排；Ctrl+Enter 完成' },
    note: { n: '便利貼', ic: '▤', def: '記得處理空陣列', ml: true, hint: '可多行；Ctrl+Enter 完成' },
    array: { n: '陣列', ic: '[ ]', def: 'nums = 2, 7, 11, 15', hint: '逗號或空白分隔；可加名稱：nums = 2, 7, 11, 15' },
    ptr: { n: '指標', ic: '↑i', def: 'i', hint: '指標名稱，例如 i、left、slow' },
    stack: { n: '堆疊', ic: '⊔', def: 'st = 1, 3, 5', hint: '由底到頂，逗號分隔；最後一個是 top' },
    queue: { n: '佇列', ic: '⇇', def: 'q = 1, 2, 3', hint: '由前到後，逗號分隔；第一個是 front' },
    dict: { n: '字典', ic: 'k:v', def: 'seen\n2: 0\n7: 1', ml: true, hint: '每行一組 key: value；第一行沒有冒號就當名稱' },
    set: { n: '集合', ic: '{ }', def: 'visited = 1, 2, 3', hint: '逗號或空白分隔；可加名稱' },
    grid: { n: '二維陣列', ic: '▦', def: '1 0 1\n0 1 0\n1 1 0', ml: true, hint: '每行一列，逗號或空白分隔；也可貼 [[1,0],[0,1]]' },
    var: { n: '變數', ic: 'x=', def: 'ans = 0\nl = 0', ml: true, hint: '每行一個：名稱 = 值' },
    table: { n: '表格', ic: '⊞', def: 'i | x | seen | ans\n0 | 2 | {} | -\n1 | 7 | {2:0} | [0,1]', ml: true, hint: '每行一列，用 | 分隔（也可以用 Tab 或逗號）；第一列是表頭；選取後點格子可標記' },
    tree: { n: '樹節點', ic: '●', def: '5', hint: '節點的值', round: true },
    list: { n: '串列節點', ic: '▭→', def: '3', hint: '節點的值' },
    graph: { n: '圖節點', ic: '○', def: 'A', hint: '節點名稱', round: true },
  };
  // 硬體元件（hw: true 表示有接腳，可以從接腳拉線）
  Object.assign(T, {
    gate: { n: '邏輯閘', ic: '&', def: 'AND', hint: '種類：AND OR NOT NAND NOR XOR XNOR BUF，可加輸入數，例如 NAND 3', hw: true },
    dff: { n: 'D 正反器', ic: 'D▷', def: 'DFF rst\nQ = 0', ml: true, hint: '第一行名稱，加 rst / en 會多出接腳；第二行起是狀態備註', hw: true },
    latch: { n: '閂鎖器', ic: 'DL', def: 'LATCH', ml: true, hint: '第一行名稱；第二行起是狀態備註', hw: true },
    reg: { n: '暫存器', ic: '▥', def: "REG [7:0] en\n8'h00", ml: true, hint: '第一行名稱，可加 en / rst；第二行起是目前的值', hw: true },
    cnt: { n: '計數器', ic: '+1', def: 'CNT 4-bit\n0000', ml: true, hint: '第一行名稱；第二行起是目前的值', hw: true },
    state: { n: 'FSM 狀態', ic: '◎', def: 'IDLE\nout=0', ml: true, hint: '第一行狀態名稱，第二行可寫輸出；狀態之間用連線，標籤寫轉移條件', round: true },
    wave: { n: '波形圖', ic: '⎍', def: 'clk: p*8\nrst: 11000000\nen: 0011.110\nd: [0].[A][B].[C]..', ml: true, hint: '每行 名稱: 波形。0 1 x z、p 時脈、. 延續、[值] 匯流排、*n 重複，例如 p*8；選取後點欄位可標記週期' },
    mux: { n: '多工器', ic: 'MUX', def: 'MUX 2:1', hint: '例如 MUX 4:1', hw: true },
    demux: { n: '解多工器', ic: 'DMX', def: 'DEMUX 1:4', hint: '例如 DEMUX 1:4', hw: true },
    dec: { n: '解碼器', ic: 'DEC', def: 'DEC 2:4', hint: '例如 DEC 3:8，加 en 會多出致能腳', hw: true },
    adder: { n: '加法器', ic: 'Σ', def: 'FA', ml: true, hint: 'FA 全加器、HA 半加器、ADD 8 表示 8 位元；第二行起可寫備註', hw: true },
    alu: { n: 'ALU', ic: 'ALU', def: 'ALU', ml: true, hint: '第一行名稱，加 flags 會多出 Z/C 旗標；第二行起可寫運算', hw: true },
    cmp: { n: '比較器', ic: 'A≷B', def: 'CMP', ml: true, hint: '第一行名稱；第二行起可寫備註', hw: true },
    sram: { n: 'SRAM', ic: 'RAM', def: 'SRAM 8x8\n0: 3A\n1: FF\n2: 00\n3: 7C', ml: true, hint: '第一行名稱；之後每行 位址: 資料；選取後點列可標記', hw: true },
    fifo: { n: 'FIFO', ic: 'FIFO', def: 'FIFO 4\nA B', ml: true, hint: '第一行 FIFO 深度；第二行是目前內容（前→後）', hw: true },
    mod: { n: '自訂模組', ic: '▭', def: 'my_module\nin: clk, rst_n, din[7:0]\nout: dout[7:0], valid\n功能：自己寫', ml: true, hint: '第一行模組名稱；in: / out: / bot: 後面用逗號列出接腳（名稱含 clk 會畫時脈符號）；其他行是功能說明', hw: true },
    bus: { n: '匯流排', ic: '⇔', def: 'AXI', ml: true, hint: '寫在箭頭上的字，例如 APB、AXI、AHB；第二行起會寫在箭頭下方。選取後可轉向、換箭頭、拉右端改長度' },
    rom: { n: 'ROM', ic: 'ROM', def: 'ROM 16x8\n0: 3A\n1: 7F\n2: 00\n3: C5', ml: true, hint: '第一行名稱（加 clk 變同步 ROM）；之後每行 位址: 資料；選取後點列可標記', hw: true },
    sync: { n: '2FF 同步', ic: '2FF', def: 'SYNC 2', ml: true, hint: '第一行：SYNC 2（級數 2～4），加 rst 會多出重置腳；第二行起是備註', hw: true },
    afifo: { n: 'AFIFO', ic: 'AF', def: 'AFIFO 8\nA B C', ml: true, hint: '第一行：AFIFO 深度；第二行是目前內容（前→後）。左邊寫入時脈域、右邊讀取時脈域', hw: true },
    pin: { n: '輸入埠', ic: 'IN', def: 'a', hint: '訊號名稱', hw: true },
    pout: { n: '輸出埠', ic: 'OUT', def: 'y', hint: '訊號名稱', hw: true },
  });
  // Crypto 分頁：k 是變體（alice / bob / hacker、pub / priv、plain / cipher、master / slave）
  Object.assign(T, {
    aes: { n: 'AES', ic: 'AES', def: 'AES-128\nECB 加密', ml: true, hint: '第一行名稱（含 GCM 會多出 TAG 輸出）；第二行起是說明，可用數學寫法', hw: true },
    sha: { n: 'SHA', ic: 'SHA', def: 'SHA-256', ml: true, hint: '第一行名稱，例如 SHA-256、SHA3-512；第二行起是說明', hw: true },
    trng: { n: 'TRNG', ic: 'RNG', def: 'TRNG', ml: true, hint: '第一行名稱；第二行起是說明', hw: true },
    rsa: { n: 'RSA', ic: 'RSA', def: 'RSA-2048\nC = M^e mod N', ml: true, hint: '第一行名稱；第二行起是說明，可用 ^ 上標、_ 下標', hw: true },
    ms: { n: 'Master', ic: 'M', def: 'Master\nCPU', ml: true, hint: '第一行名稱；第二行起是說明（例如 CPU、DMA、AES IP）', hw: true },
    blank: { n: '空白模組', ic: '▢', def: 'Module', ml: true, hint: '只寫名稱（可多行），沒有接腳；周圍藍點可以拉線' },
    arrow: { n: '箭頭', ic: '→', def: '', hint: '寫在箭頭旁的字（可留空）。選取後拖兩端的圓點改方向和長度；按住 Shift 只能水平或垂直' },
    layer: { n: '分層線', ic: '┄', def: 'Firmware\nHardware', ml: true, hint: '第一行寫在虛線上方、第二行寫在下方；選取後拖右端改長度' },
    str: { n: '字串', ic: '"ab"', def: 's = "abcabcbb"', hint: '可加名稱：s = "abcabcbb"；每個字一格，空白顯示成 ␣；選取後點格子可標記' },
    pka: { n: 'PKA', ic: 'PKA', def: 'PKA\nECC\nRSA', ml: true, hint: '第一行名稱；之後每行一個小模組（預設 ECC、RSA）。點小模組可以亮起來／變暗', hw: true },
    ecc: { n: 'ECC', ic: 'ECC', def: 'ECC P-256\nQ = k \\cdot P', ml: true, hint: '第一行名稱（曲線）；第二行起是說明，可用數學寫法', hw: true },
    shost: { n: 'Secure Host', ic: 'SH', def: 'Secure Host\nRoT / TEE', ml: true, hint: '第一行名稱；第二行起是說明', hw: true },
    kslot: { n: 'KeySlot', ic: 'KS', def: 'KeySlot 8\n0: K_root（鎖定）\n1: K_aes\n2: K_hmac', ml: true, hint: '第一行名稱；之後每行 槽號: 內容；選取後點列可標記', hw: true },
    ssram: { n: 'Secure SRAM', ic: 'SRM', def: 'Secure SRAM 4KB\n0x000: session key\n0x100: nonce', ml: true, hint: '第一行名稱；之後每行 位址: 資料；選取後點列可標記', hw: true },
    otp: { n: 'OTP', ic: 'OTP', def: 'OTP / eFuse\n0x00: ROT_HASH\n0x20: LCS = SECURE\n0x24: DBG_DIS = 1', ml: true, hint: '第一行名稱；之後每行 位址: 內容（燒錄後不能改）；選取後點列可標記', hw: true },
    dram: { n: 'DRAM', ic: 'MAP', def: 'DRAM\n0x0000~0x0FFF | 全域設定、Key ladder、Lock、Lifecycle 狀態 | Secure only\n0x1000~0x1FFF | Secure channel 0 | Secure\n0x2000~0x2FFF | Non-secure channel 1 | NS 可用\n0x3000~0x3FFF | Non-secure channel 2（可給 VM） | NS 可用\n0x4000~0x4FFF | 公開資訊：版本、能力暫存器 | 全部可讀', ml: true, hint: '第一行名稱；之後每行：位址區段 | 內容 | 屬性。屬性相同的區段同色（Secure only 紅、Secure 橘、NS 綠、全部可讀 藍）；選取後點區段可標記' },
    arb: { n: 'Arbiter', ic: 'ABT', def: 'ARB 4 RR\n目前 GNT：M1', ml: true, hint: '第一行：ARB 數量 規則（RR 輪流、FIXED 固定優先、LRU…）；第二行起是說明', hw: true },
    bridge: { n: 'Bridge', ic: 'BRG', def: 'AXI2APB', ml: true, hint: '第一行寫兩種匯流排，例如 AXI2APB、AHB to APB、AXI->AHB；第二行起是說明', hw: true },
    adec: { n: '位址解碼', ic: 'DEC', def: 'ADDR DEC\n0x0000~0x0FFF | SRAM\n0x1000~0x1FFF | AES\n0x2000~0x2FFF | UART\nother | DEFAULT (err)', ml: true, hint: '第一行名稱；之後每行 位址區段 | slave 名稱，每行對應一個 SEL 輸出；選取後點列可標記', hw: true },
    frame: { n: '大框', ic: '⬚', def: 'Crypto engine', ml: true, hint: '框的名稱（第二行起是小字說明）。框是透明的，可以把 IP 拉進去；拖框的標題或邊框會連同框裡的元件一起移動；拉邊框改大小' },
    person: { n: '人物', ic: '☺', def: 'Alice', hint: '人物名稱' },
    key: { n: '金鑰', ic: '⚿', def: 'Public Key', ml: true, hint: '第一行是名稱；第二行起可寫金鑰值，例如 (e, n)' },
    doc: { n: '文件', ic: '▯', def: 'Plaintext\nHello Bob!', ml: true, hint: '第一行是文件名稱；第二行起是內容' },
    server: { n: 'Server', ic: '▤', def: 'Server', ml: true, hint: '第一行名稱；第二行起是說明' },
    math: { n: '數學公式', ic: 'ƒx', def: 'C = M^e mod n\nM = C^d mod n\n\\phi(n) = (p-1)(q-1)\ne \\cdot d \\equiv 1 (mod \\phi(n))', ml: true, hint: '^ 上標、_ 下標（多個字用 {}，例如 x^{e+1}）；\\oplus ⊕ \\cdot · \\equiv ≡ \\phi φ \\to → \\neq ≠ \\le ≤ \\inv ⁻¹ \\sqrt √' },
  });
  const GATES = ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR', 'BUF'];
  const PAL = {
    sw: [['文字', ['title', 'text', 'code', 'note']], ['線性', ['array', 'str', 'ptr', 'stack', 'queue']], ['查表', ['dict', 'set', 'grid', 'var']], ['節點', ['tree', 'list', 'graph']], ['表格', ['table']]]
      .map(([g, ks]) => [g, ks.map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))]),
    hw: [['模組與匯流排', [{ type: 'frame', n: '大框', ic: '⬚', text: 'Crypto engine', w: 520, h: 320 }, ...['blank', 'mod', 'bus'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))]],
      ['匯流排互連', ['arb', 'bridge', 'adec'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))], ['邏輯閘', GATES.map(g => ({ type: 'gate', text: g, n: g, gate: g }))],
      ['時序電路', ['dff', 'latch', 'reg', 'cnt', 'state', 'wave'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))],
      ['CDC 跨時脈', ['sync', 'afifo'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))],
      ['組合電路', ['mux', 'demux', 'dec', 'adder', 'alu', 'cmp'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))],
      ['記憶體與 IO', ['sram', 'rom', 'dram', 'fifo', 'pin', 'pout'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))]],
  };
  PAL.cr = [
    ['硬體模組', [{ type: 'aes', n: 'AES', ic: 'AES', c: 2 }, { type: 'sha', n: 'SHA', ic: 'SHA', c: 1 }, { type: 'trng', n: 'TRNG', ic: 'RNG', c: 5 }, { type: 'rsa', n: 'RSA', ic: 'RSA', c: 4 },
      { type: 'pka', n: 'PKA', ic: 'PKA', c: 4 }, { type: 'ecc', n: 'ECC', ic: 'ECC', c: 6 }, { type: 'shost', n: 'Secure Host', ic: 'SH', c: 3 },
      { type: 'kslot', n: 'KeySlot', ic: 'KS', c: 1 }, { type: 'ssram', n: 'Secure SRAM', ic: 'SRM', c: 3 }, { type: 'otp', n: 'OTP', ic: 'OTP', c: 7 }, { type: 'dram', n: 'DRAM', ic: 'MAP', c: 0 }]],
    ['角色', [{ type: 'person', k: 'alice', text: 'Alice', n: 'Alice', c: 6 }, { type: 'person', k: 'bob', text: 'Bob', n: 'Bob', c: 0 }, { type: 'person', k: 'hacker', text: 'Hacker', n: 'Hacker', c: 8 }]],
    ['金鑰與資料', [{ type: 'key', k: 'pub', text: 'Public Key', n: '公鑰', c: 2 }, { type: 'key', k: 'priv', text: 'Private Key', n: '私鑰', c: 3 }, { type: 'key', k: 'sym', text: 'Key', n: '對稱金鑰', c: 1 },
      { type: 'doc', k: 'plain', text: 'Plaintext\nHello Bob!', n: '明文', c: 0 }, { type: 'doc', k: 'cipher', text: 'Ciphertext\n8F3A 9C01\nE4B7 22D9\n5A0C 71FE', n: '密文', c: 3 }, { type: 'doc', k: 'sig', text: 'Signature\nECDSA-P256\nr: 3045 0221\ns: 00B7 9E4C', n: '簽章', c: 4 }]],
    ['標註', [{ type: 'frame', n: '大框', ic: '⬚', text: 'Crypto engine', w: 520, h: 320 }, { type: 'arrow', n: '箭頭', ic: '→', c: 8 }, { type: 'layer', n: '分層線', ic: '┄', c: 8, w: 720 }]],
    ['系統', [{ type: 'ms', k: 'master', text: 'Master\nCPU', n: 'Master', ic: 'M', c: 4 }, { type: 'ms', k: 'slave', text: 'Slave\nCrypto IP', n: 'Slave', ic: 'S', c: 5 }, { type: 'server', text: 'Server', n: 'Server', c: 7 }, { type: 'math', n: '數學公式', ic: 'ƒx', c: 0 }]],
  ];
  const PALL = [...PAL.sw.flatMap(g => g[1]), ...PAL.hw.flatMap(g => g[1]), ...PAL.cr.flatMap(g => g[1])];

  // ---------- 解析內容 ----------
  const NAME_RE = /^\s*([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff.]*)\s*=\s*([\s\S]*)$/;
  const strip = s => s.trim().replace(/^[\[\{\(]\s*/, '').replace(/\s*[\]\}\)]$/, '');
  const splitVals = s => { s = strip(s); if (!s) return []; return (s.includes(',') ? s.split(',') : s.split(/\s+/)).map(v => v.trim()).filter(v => v !== ''); };
  const named = text => { const m = String(text).match(NAME_RE); return m && !m[2].includes('\n') ? { name: m[1], vals: splitVals(m[2]) } : { name: '', vals: splitVals(String(text)) }; };
  function parseDict(text) {
    let lines = String(text).split('\n').map(l => l.trim()).filter(Boolean), name = '';
    if (lines.length && !/[:=]|->/.test(lines[0])) name = lines.shift();
    if (lines.length === 1 && lines[0].includes(',')) { let s = lines[0]; const m = s.match(NAME_RE); if (m && !name) { name = m[1]; s = m[2]; } lines = strip(s).split(',').map(x => x.trim()).filter(Boolean); }
    return { name, rows: lines.map(l => { const m = l.match(/^(.*?)\s*(?:->|:|=)\s*(.*)$/); return m ? [m[1].replace(/^['"]|['"]$/g, ''), m[2]] : [l, '']; }) };
  }
  function parseGrid(text) {
    let s = String(text).trim(), name = '';
    const m = s.match(NAME_RE); if (m) { name = m[1]; s = m[2].trim(); }
    if (s.startsWith('[[')) s = s.slice(1, -1);
    const rows = /\]\s*,\s*\[/.test(s) ? s.split(/\]\s*,\s*\[/) : s.split('\n');
    return { name, rows: rows.map(r => splitVals(r.replace(/[\[\]]/g, ''))).filter(r => r.length) };
  }

  // ---------- 狀態 ----------
  function demo() {
    const it = (type, x, y, text, extra) => Object.assign({ id: nid(), type, x, y, text: text ?? T[type].def, c: 0, hl: [] }, extra);
    const a = it('array', 60, 110), i = it('ptr', 80, 200, 'i'), j = it('ptr', 210, 200, 'j', { c: 3 });
    const n1 = it('tree', 640, 110, '5'), n2 = it('tree', 580, 200, '3'), n3 = it('tree', 700, 200, '8');
    return {
      items: [it('title', 50, 30, '範例：Two Sum（全部可以刪掉，按「清空」也行）'), a, i, j, it('dict', 360, 110), it('var', 60, 280, 'target = 9\nans = ?'),
        it('note', 360, 260, '點選陣列後再點格子 → 標成黃色\nShift+拖曳節點 → 連線'), n1, n2, n3],
      edges: [{ id: nid(), from: n1.id, to: n2.id, arr: 'end', label: '' }, { id: nid(), from: n1.id, to: n3.id, arr: 'end', label: '' }],
      view: { x: 40, y: 20, z: 1 },
    };
  }
  function load() {
    const s = sget(KEY, null);
    if (s && Array.isArray(s.items)) return { items: s.items, edges: Array.isArray(s.edges) ? s.edges : [], view: s.view && isFinite(s.view.z) ? s.view : { x: 40, y: 20, z: 1 } };
    return demo();
  }
  let S = load(), sel = null, mode = 'sel', arrowDef = 'end', spaceDown = false;
  const arrOf = e => e.arr || (e.dir ? 'end' : 'none');
  const ARR = [['none', '—', '無箭頭'], ['end', '→', '單向'], ['start', '←', '反向'], ['both', '↔', '雙向']];
  let undo = [], redo = [], saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => sset(KEY, S), 250); };
  const cur = () => JSON.stringify({ items: S.items, edges: S.edges });
  const snap = () => { undo.push(cur()); if (undo.length > 200) undo.shift(); redo = []; };
  const restore = j => { const o = JSON.parse(j); S.items = o.items; S.edges = o.edges; if (sel && !(sel.kind === 'item' ? byId(sel.id) : S.edges.find(e => e.id === sel.id))) sel = null; render(); save(); };
  const doUndo = () => { if (!undo.length) return; redo.push(cur()); restore(undo.pop()); };
  const doRedo = () => { if (!redo.length) return; undo.push(cur()); restore(redo.pop()); };
  const byId = id => S.items.find(i => i.id === id);

  // ---------- 畫面 ----------
  const palIcon = en => en.gate ? `<b class="g">${gateSvg(en.gate, 2).svg}</b>`
    : ['person', 'key', 'doc', 'server'].includes(en.type) ? `<b class="cr" style="--c:${COLORS[en.c || 0]}">${crIcon(en.type, en.k)}</b>`
    : `<b class="${(en.ic || '').length > 2 ? 'sm' : ''}"${en.c && T[en.type]?.hw ? ` style="color:${COLORS[en.c]}"` : ''}>${esc(en.ic || T[en.type].ic)}</b>`;
  const palGroups = k => PAL[k].map(([g, es]) => `<h3>${g}</h3><div class="bd-grid">${es.map(en => `<button type="button" class="bd-pi ${en.type}" data-pi="${PALL.indexOf(en)}" title="點一下加到畫面中央，或拖曳到想要的位置">${palIcon(en)}<span>${esc(en.n)}</span></button>`).join('')}</div>`).join('');
  let palTab = ['hw', 'cr'].includes(sget('hexlab-board-tab', 'sw')) ? sget('hexlab-board-tab', 'sw') : 'sw';
  const pal = `<div class="bd-tabs"><button type="button" data-tab="sw">軟體</button><button type="button" data-tab="hw">硬體</button><button type="button" data-tab="cr">Crypto</button></div><div class="bd-pg" data-pg="sw">${palGroups('sw')}</div><div class="bd-pg" data-pg="hw">${palGroups('hw')}</div><div class="bd-pg" data-pg="cr">${palGroups('cr')}</div>`;
  root.innerHTML = `<div class="bd-pal">${pal}</div>
<div class="bd-stage" tabindex="0">
  <div class="bd-world"><svg class="bd-edges"><defs>
    <marker id="bdArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="bd-mk"/></marker>
    <marker id="bdArrS" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="bd-mk s"/></marker>
  </defs><g class="bd-eg"></g><path class="bd-tmp" d=""/></svg><div class="bd-items"></div></div>
  <div class="bd-tools">
    <div class="bd-tg"><button type="button" data-a="sel" title="選取 / 移動（V）">選取</button><button type="button" data-a="link" title="連線：從一個元件拖到另一個（C，或按住 Shift 拖曳）">連線</button><button type="button" data-a="arrow" title="新拉的線要用哪種箭頭（點一下切換：單向 → 雙向 → 無箭頭）；已經畫好的線，選取後在小工具列改">新線：→ 單向</button></div>
    <div class="bd-tg"><button type="button" data-a="undo" title="復原（Ctrl+Z）">↶</button><button type="button" data-a="redo" title="重做（Ctrl+Y）">↷</button></div>
    <div class="bd-tg"><button type="button" data-a="zout" title="縮小">−</button><button type="button" data-a="z100" class="bd-zl" title="回到 100%">100%</button><button type="button" data-a="zin" title="放大">＋</button><button type="button" data-a="fit" title="把全部元件放進畫面">置中</button></div>
    <div class="bd-tg"><button type="button" data-a="export" title="下載成 JSON 檔">匯出</button><button type="button" data-a="import" title="讀回匯出的 JSON 檔">匯入</button><button type="button" data-a="clear" title="清空白板（可以按 ↶ 復原）">清空</button></div>
    <input type="file" accept=".json,application/json" hidden>
  </div>
  <div class="bd-mini" hidden></div>
  <div class="bd-hint">拖曳空白處平移・Ctrl＋滾輪縮放・雙擊編輯・選取後點格子標記・從元件邊上的藍點或接腳拖出連線・拖曳直角線可改走法・Del 刪除・Ctrl+Z 復原</div>
  <textarea class="bd-ed" hidden spellcheck="false"></textarea><div class="bd-edhint" hidden></div>
</div>`;
  const $q = s => root.querySelector(s);
  const stage = $q('.bd-stage'), world = $q('.bd-world'), itemsEl = $q('.bd-items'), eg = $q('.bd-eg'), tmp = $q('.bd-tmp');
  const mini = $q('.bd-mini'), ed = $q('.bd-ed'), edHint = $q('.bd-edhint'), fileIn = $q('.bd-tools input');
  const setTab = k => { palTab = k; root.querySelectorAll('.bd-tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === k)); root.querySelectorAll('.bd-pg').forEach(g => g.hidden = g.dataset.pg !== k); sset('hexlab-board-tab', k); };
  root.querySelector('.bd-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  setTab(palTab);

  function cells(vals, hl, cls = 'bd-cell') {
    return vals.map((v, i) => `<div class="${cls}${hl.includes(String(i)) ? ' hl' : ''}" data-k="${i}"><b>${esc(v)}</b><i>${i}</i></div>`).join('');
  }
  // ---------- 硬體元件 ----------
  function gateSvg(k, n) {
    const one = k === 'NOT' || k === 'BUF'; n = one ? 1 : Math.max(2, Math.min(4, n || 2));
    const bh = one ? 32 : Math.max(36, (n - 1) * 12 + 16), h = bh + 8, w = 84, y0 = 4, y1 = y0 + bh, cy = h / 2;
    const ys = Array.from({ length: n }, (_, i) => one ? cy : y0 + bh * (i + 1) / (n + 1));
    const back = (x0, y) => x0 + 20 * ((y - y0) / bh) * (1 - (y - y0) / bh);
    let body = '', right = 62, inEnd = ys.map(() => 18);
    if (k === 'AND' || k === 'NAND') body = `<path d="M18 ${y0}H40A22 ${bh / 2} 0 0 1 40 ${y1}H18Z"/>`;
    else if (one) { body = `<path d="M18 ${y0}L56 ${cy}L18 ${y1}Z"/>`; right = 56; }
    else { body = `<path d="M14 ${y0}Q44 ${y0} 62 ${cy}Q44 ${y1} 14 ${y1}Q24 ${cy} 14 ${y0}Z"/>`; inEnd = ys.map(y => back(14, y));
      if (k === 'XOR' || k === 'XNOR') { body += `<path class="o" d="M8 ${y0}Q18 ${cy} 8 ${y1}"/>`; inEnd = ys.map(y => back(8, y)); } }
    const bub = ['NOT', 'NAND', 'NOR', 'XNOR'].includes(k);
    if (bub) { body += `<circle cx="${right + 4}" cy="${cy}" r="4"/>`; right += 8; }
    const stubs = ys.map((y, i) => `M0 ${y}H${inEnd[i].toFixed(1)}`).join('') + `M${right} ${cy}H${w}`;
    const L = 'ABCD';
    return { w, h, svg: `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="hw-gs"><path class="o" d="${stubs}"/>${body}</svg>`,
      ports: [...ys.map((y, i) => ({ id: 'l:' + L[i], x: 0, y })), { id: 'r:Y', x: w, y: cy }] };
  }
  const SHAPES = { rect: '0,0 100,0 100,100 0,100', mux: '0,0 100,20 100,80 0,100', demux: '0,20 100,0 100,100 0,80', alu: '0,0 100,22 100,78 0,100 0,62 14,50 0,38', pin: '0,0 80,0 100,50 80,100 0,100', pout: '0,50 20,0 100,0 100,100 20,100' };
  const pinH = (side, p) => { const o = typeof p === 'string' ? { n: p } : p; return `<span class="hw-p ${side}${o.clk ? ' clk' : ''}">${esc(o.label ?? o.n)}<i class="hw-pt" data-port="${side}:${esc(o.n)}"></i></span>`; };
  function blk({ title = '', ins = [], outs = [], bot = [], shape = 'rect', extra = '', cls = '' }) {
    return `<div class="hw ${cls}${bot.length ? ' hasb' : ''}"><svg class="hw-shape" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${SHAPES[shape]}"/></svg>`
      + `<div class="hw-cols"><div class="hw-in">${ins.map(p => pinH('l', p)).join('')}</div><div class="hw-c">${title ? `<span class="hw-t">${esc(title)}</span>` : ''}${extra}</div><div class="hw-out">${outs.map(p => pinH('r', p)).join('')}</div></div>`
      + (bot.length ? `<div class="hw-bot">${bot.map(p => pinH('b', p)).join('')}</div>` : '') + '</div>';
  }
  function hwBlock(type, t, hl, it_k) {
    const lines = String(t).split('\n'), head = lines[0].trim(), rest = lines.slice(1).join('\n').trim();
    const words = head.split(/\s+/).filter(Boolean), has = w => words.some(x => x.toLowerCase() === w);
    const name = (def, opts) => words.filter(x => !opts.includes(x.toLowerCase())).join(' ') || def;
    const note = rest ? `<span class="hw-v">${esc(rest)}</span>` : '';
    const CLK = { n: 'CLK', clk: true };
    const num = (re, d, lo, hi) => { const m = head.match(re); return Math.max(lo, Math.min(hi, m ? +m[1] : d)); };
    switch (type) {
      case 'dff': return blk({ title: name('DFF', ['rst', 'en']), ins: ['D', ...(has('en') ? ['EN'] : []), CLK], outs: ['Q', { n: 'QN', label: 'Q̄' }], bot: has('rst') ? ['RST'] : [], extra: note });
      case 'latch': return blk({ title: name('LATCH', []), ins: ['D', 'EN'], outs: ['Q'], extra: note });
      case 'reg': return blk({ title: name('REG', ['rst', 'en']), ins: ['D', ...(has('en') ? ['EN'] : []), CLK], outs: ['Q'], bot: has('rst') ? ['RST'] : [], extra: note });
      case 'cnt': return blk({ title: name('CNT', []), ins: ['EN', CLK], outs: ['Q', 'CO'], bot: ['RST'], extra: note });
      case 'mux': { const n = num(/(\d+)\s*:\s*1/, 2, 2, 16); return blk({ title: head || 'MUX', ins: Array.from({ length: n }, (_, i) => 'I' + i), outs: ['Y'], bot: ['SEL'], shape: 'mux', cls: 'tall' }); }
      case 'demux': { const n = num(/1\s*:\s*(\d+)/, 4, 2, 16); return blk({ title: head || 'DEMUX', ins: ['I'], outs: Array.from({ length: n }, (_, i) => 'Y' + i), bot: ['SEL'], shape: 'demux', cls: 'tall' }); }
      case 'dec': { const m = head.match(/(\d+)\s*:\s*(\d+)/), a = Math.max(1, Math.min(4, m ? +m[1] : 2)), b = Math.max(2, Math.min(16, m ? +m[2] : 2 ** a));
        return blk({ title: name('DEC', ['en']), ins: Array.from({ length: a }, (_, i) => 'A' + i), outs: Array.from({ length: b }, (_, i) => 'Y' + i), bot: has('en') ? ['EN'] : [] }); }
      case 'adder': { if (/^HA\b/i.test(head)) return blk({ title: head, ins: ['A', 'B'], outs: ['S', 'C'], extra: note });
        const m = head.match(/(\d+)/), r = m && +m[1] > 1 ? `[${+m[1] - 1}:0]` : '';
        return blk({ title: head || 'FA', ins: [{ n: 'A', label: 'A' + r }, { n: 'B', label: 'B' + r }, 'Cin'], outs: [{ n: 'S', label: 'S' + r }, 'Cout'], extra: note }); }
      case 'alu': return blk({ title: name('ALU', ['flags']), ins: ['A', 'B'], outs: ['Y', ...(has('flags') ? ['Z', 'C'] : [])], bot: ['OP'], shape: 'alu', cls: 'tall', extra: note });
      case 'cmp': return blk({ title: head || 'CMP', ins: ['A', 'B'], outs: ['GT', 'EQ', 'LT'], extra: note });
      case 'sram': { const rows = rest.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.*?)\s*(?::|=)\s*(.*)$/); return m ? [m[1], m[2]] : [l, '']; });
        const tb = rows.length ? `<table class="hw-mem">${rows.map(([a, d], i) => `<tr class="${hl.includes(String(i)) ? 'hl' : ''}" data-k="${i}"><td>${esc(a)}</td><td>${esc(d)}</td></tr>`).join('')}</table>` : '';
        return blk({ title: head || 'SRAM', ins: [CLK, 'CE', 'WE', 'ADDR', 'DIN'], outs: ['DOUT'], extra: tb }); }
      case 'fifo': { const d = num(/(\d+)/, 4, 1, 16), vals = splitVals(rest);
        const cellsH = `<div class="hw-fifo">${Array.from({ length: d }, (_, i) => `<span class="${i < vals.length ? '' : 'e'}${hl.includes(String(i)) ? ' hl' : ''}" data-k="${i}">${esc(vals[i] ?? '')}</span>`).join('')}</div><span class="hw-fl">front → rear　${vals.length}/${d}</span>`;
        return blk({ title: head || 'FIFO', ins: [CLK, 'WR', 'DIN', 'RD'], outs: ['DOUT', 'FULL', 'EMPTY'], extra: cellsH }); }
      case 'mod': {
        const ins = [], outs = [], bot = [], notes = [], P = s => s.split(/[,，]/).map(x => x.trim()).filter(Boolean).map(n => ({ n, clk: /clk|clock/i.test(n) }));
        lines.slice(1).forEach(l => { const m = l.match(/^\s*(in|input|輸入|out|output|輸出|bot|bottom|下)\s*[:：]\s*(.*)$/i);
          if (!m) { if (l.trim()) notes.push(l.trim()); return; } const k = m[1].toLowerCase(); (/^(in|input|輸入)$/.test(k) ? ins : /^(out|output|輸出)$/.test(k) ? outs : bot).push(...P(m[2])); });
        return blk({ title: head || 'module', ins, outs, bot, cls: 'mod', extra: notes.length ? `<span class="hw-note">${esc(notes.join('\n'))}</span>` : '' }); }
      case 'rom': { const rows = rest.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.*?)\s*(?::|=)\s*(.*)$/); return m ? [m[1], m[2]] : [l, '']; });
        const tb = rows.length ? `<table class="hw-mem">${rows.map(([a, d], i) => `<tr class="${hl.includes(String(i)) ? 'hl' : ''}" data-k="${i}"><td>${esc(a)}</td><td>${esc(d)}</td></tr>`).join('')}</table>` : '';
        return blk({ title: name('ROM', ['clk']), ins: [...(has('clk') ? [CLK] : []), 'CE', 'OE', 'ADDR'], outs: ['DOUT'], extra: tb }); }
      case 'sync': {
        const n = num(/(\d+)/, 2, 2, 4), W = 34, G = 18, w = n * W + (n - 1) * G + 8, h = 54;
        let g = '';
        for (let i = 0; i < n; i++) { const x = 4 + i * (W + G);
          g += `<rect x="${x}" y="4" width="${W}" height="34" rx="2"/><text x="${x + 4}" y="16">D</text><text x="${x + W - 4}" y="16" class="r">Q</text><path class="k" d="M${x} 27l6 4-6 4"/>`;
          if (i) g += `<path class="o" d="M${x - G} 12H${x}"/>`;
          g += `<path class="o" d="M${x + 3} 33V48"/>`; }
        g += `<path class="o" d="M7 48H${4 + (n - 1) * (W + G) + 3}"/>`;
        return blk({ title: name('2FF SYNC', ['rst']).replace(/^SYNC\s*\d*/i, n + 'FF SYNC'), ins: ['D', CLK], outs: ['Q'], bot: has('rst') ? ['RST'] : [], cls: 'sync',
          extra: `<svg class="hw-sy" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${g}</svg>${note}` }); }
      case 'afifo': { const d = num(/(\d+)/, 8, 1, 16), vals = splitVals(rest);
        const cellsH = `<div class="hw-fifo">${Array.from({ length: d }, (_, i) => `<span class="${i < vals.length ? '' : 'e'}${hl.includes(String(i)) ? ' hl' : ''}" data-k="${i}">${esc(vals[i] ?? '')}</span>`).join('')}</div>`
          + `<span class="hw-fl">front → rear　${vals.length}/${d}</span><span class="hw-cdc"><b>wclk 域</b><i></i><b>rclk 域</b></span><span class="hw-fl">wptr / rptr 轉 Gray 碼，經 2FF 同步到對方時脈域</span>`;
        return blk({ title: head || 'AFIFO', ins: [{ n: 'WCLK', clk: true }, 'WRST_N', 'WINC', 'WDATA', 'WFULL'], outs: ['RDATA', 'REMPTY', 'RINC', 'RRST_N', { n: 'RCLK', clk: true }], extra: cellsH, cls: 'afifo' }); }
      case 'aes': return blk({ title: head || 'AES', ins: [CLK, 'KEY', 'DIN', { n: 'ENC', label: 'ENC/DEC' }], outs: ['DOUT', ...(/gcm/i.test(head) ? ['TAG'] : []), 'DONE'], cls: 'cr', extra: crNote(rest, 'aes') });
      case 'sha': return blk({ title: head || 'SHA', ins: [CLK, 'START', 'MSG'], outs: ['DIGEST', 'DONE'], cls: 'cr', extra: crNote(rest, 'sha') });
      case 'trng': return blk({ title: head || 'TRNG', ins: [CLK, 'EN'], outs: ['RAND', 'VALID'], cls: 'cr', extra: crNote(rest, 'trng') });
      case 'arb': { const n = num(/(\d+)/, 4, 2, 8), pol = (head.match(/\b(RR|ROUND[- ]?ROBIN|FIXED|PRIORITY|LRU|WRR|TDM)\b/i) || [])[1] || 'RR';
        const ttl = words.filter(w => !/^\d+$/.test(w) && w.toUpperCase() !== pol.toUpperCase()).join(' ') || 'ARB';
        return blk({ title: ttl, ins: [CLK, ...Array.from({ length: n }, (_, i) => 'REQ' + i)], outs: Array.from({ length: n }, (_, i) => 'GNT' + i), bot: ['RST_N'], extra: `<span class="cr-tag">${esc(pol.toUpperCase())}</span>${rest ? `<span class="hw-note">${esc(rest)}</span>` : ''}` }); }
      case 'bridge': { const m = head.match(/^\s*([A-Za-z0-9_\-]+?)\s*(?:2|to|->|→)\s*([A-Za-z0-9_\-]+)\s*$/i), a = m ? m[1].toUpperCase() : 'AXI', b = m ? m[2].toUpperCase() : 'APB';
        return blk({ title: head || 'BRIDGE', ins: [{ n: 'S', label: a + ' (S)' }, { n: 'CLK_' + a, label: a.toLowerCase() + '_clk', clk: true }], outs: [{ n: 'M', label: b + ' (M)' }, { n: 'CLK_' + b, label: b.toLowerCase() + '_clk' }], cls: 'brg',
          extra: `<span class="br-x"><b>${esc(a)}</b><svg viewBox="0 0 40 12"><path d="M2 6H36M30 2l6 4-6 4"/></svg><b>${esc(b)}</b></span>${rest ? `<span class="hw-note">${esc(rest)}</span>` : ''}` }); }
      case 'adec': { const rows = rest.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const p = l.split(/[|｜]/).map(x => x.trim()); return [p[0] || '', p[1] || p[0] || '']; });
        const tb = rows.length ? `<table class="hw-mem">${rows.map(([a, d], i) => `<tr class="${hl.includes(String(i)) ? 'hl' : ''}" data-k="${i}"><td>${esc(a)}</td><td>${esc(d)}</td></tr>`).join('')}</table>` : '';
        return blk({ title: head || 'ADDR DEC', ins: ['ADDR', 'VALID'], outs: rows.map((r, i) => ({ n: 'SEL' + i, label: 'SEL_' + (r[1].split(/\s/)[0] || i) })), extra: tb }); }
      case 'pka': { const subs = rest.split('\n').map(x => x.trim()).filter(Boolean);
        const chips = `<div class="pk-subs">${subs.map((n, i) => `<span class="pk-sub pktog${hl.includes(String(i)) ? ' on' : ''}" data-k="${i}"><i></i>${esc(n)}</span>`).join('')}</div>`;
        return blk({ title: head || 'PKA', ins: ['START', CLK, 'RST', 'APB'], outs: ['DONE'], cls: 'cr pka', extra: subs.length ? chips : '' }); }
      case 'ecc': return blk({ title: head || 'ECC', ins: [CLK, 'START', 'k', 'P', 'CURVE'], outs: ['Q', 'DONE'], cls: 'cr', extra: crNote(rest, 'ecc') });
      case 'shost': return blk({ title: head || 'Secure Host', ins: ['IRQ'], outs: ['BUS'], cls: 'cr ms', extra: `<span class="cr-tag">SECURE</span>${rest ? `<span class="hw-note">${esc(rest)}</span>` : ''}` });
      case 'kslot': case 'ssram': case 'otp': {
        const rows = rest.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.*?)\s*(?::|=)\s*(.*)$/); return m ? [m[1], m[2]] : [l, '']; });
        const tb = rows.length ? `<table class="hw-mem">${rows.map(([a, d], i) => `<tr class="${hl.includes(String(i)) ? 'hl' : ''}" data-k="${i}"><td>${esc(a)}</td><td>${esc(d)}</td></tr>`).join('')}</table>` : '';
        const lock = `<span class="cr-tag">${type === 'otp' ? 'ONE-TIME' : 'SECURE'}</span>`;
        if (type === 'kslot') return blk({ title: head || 'KeySlot', ins: [CLK, 'WR', 'IDX', 'KEY_IN'], outs: ['KEY_OUT', 'VALID'], cls: 'cr', extra: lock + tb });
        if (type === 'ssram') return blk({ title: head || 'Secure SRAM', ins: [CLK, 'CE', 'WE', 'ADDR', 'DIN', 'SEC'], outs: ['DOUT', 'ERR'], cls: 'cr', extra: lock + tb });
        return blk({ title: head || 'OTP', ins: [CLK, 'PGM', 'ADDR', 'DIN'], outs: ['DOUT', 'LOCK'], cls: 'cr', extra: lock + tb }); }
      case 'rsa': return blk({ title: head || 'RSA', ins: [CLK, 'START', 'M', 'EXP', 'N'], outs: ['OUT', 'DONE'], cls: 'cr', extra: crNote(rest, 'rsa') });
      case 'ms': { const sl = /slave/i.test(head) || (typeof it_k === 'string' && it_k === 'slave');
        return blk({ title: head || 'Master', ins: sl ? ['BUS'] : [], outs: sl ? [] : ['BUS'], cls: 'cr ms', extra: `<span class="cr-tag">${sl ? 'SLAVE' : 'MASTER'}</span>${rest ? `<span class="hw-note">${esc(rest)}</span>` : ''}` }); }
      case 'pin': return blk({ title: head || 'in', outs: [{ n: 'out', label: '' }], shape: 'pin', cls: 'io' });
      case 'pout': return blk({ title: head || 'out', ins: [{ n: 'in', label: '' }], shape: 'pout', cls: 'io' });
    }
    return esc(t);
  }
  // ---------- Crypto 圖示（自己畫的簡單圖形） ----------
  function crIcon(type, k) {
    if (type === 'person') {
      if (k === 'hacker') return `<svg viewBox="0 0 100 100" class="cr-svg pp hk">
        <defs><linearGradient id="hkHood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3644"/><stop offset=".55" stop-color="#151c25"/><stop offset="1" stop-color="#0a0e13"/></linearGradient>
        <linearGradient id="hkBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2530"/><stop offset="1" stop-color="#0b0f14"/></linearGradient>
        <radialGradient id="hkVoid" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#000"/><stop offset=".8" stop-color="#05080c"/><stop offset="1" stop-color="#111821"/></radialGradient></defs>
        <text class="bin" x="2" y="12">1011</text><text class="bin" x="78" y="16">0x7f</text><text class="bin" x="0" y="34">01</text><text class="bin" x="88" y="40">ff</text>
        <ellipse class="aura" cx="50" cy="52" rx="46" ry="46"/>
        <path class="hoodie" d="M0 100C0 80 8 68 24 63C30 61 34 60 40 60H60C66 60 70 61 76 63C92 68 100 80 100 100Z"/>
        <path class="fold" d="M14 78Q18 88 15 100M86 78Q82 88 85 100M30 66Q34 72 32 80M70 66Q66 72 68 80"/>
        <path class="hood" d="M21 71C15 52 17 26 30 14C36 8 44 5.5 50 5.5S64 8 70 14C83 26 85 52 79 71C70 76 30 76 21 71Z"/>
        <path class="hseam" d="M50 6V19M31 16Q38 22 42 21M69 16Q62 22 58 21"/>
        <path class="rim" d="M29 62C26 45 30 26 42 19.5C45 18 47.5 17.5 50 17.5S55 18 58 19.5C70 26 74 45 71 62C65 68.5 35 68.5 29 62Z"/>
        <path class="void" d="M33.5 59.5C31.5 45.5 35 30 44.5 24.5C46.5 23.5 48.2 23 50 23S53.5 23.5 55.5 24.5C65 30 68.5 45.5 66.5 59.5C61 64.5 39 64.5 33.5 59.5Z"/>
        <path class="eyeg" d="M39.5 42L47.5 44.6L39.5 46Z"/><path class="eyeg" d="M60.5 42L52.5 44.6L60.5 46Z"/>
        <path class="scan" d="M38 52.5H62"/>
        <path class="string" d="M44 66Q43.5 72 42.5 79M56 66Q56.5 72 57.5 79"/><rect class="tip" x="41.2" y="78.5" width="2.6" height="4" rx="1"/><rect class="tip" x="56.2" y="78.5" width="2.6" height="4" rx="1"/>
        <path class="sleeve" d="M2 100C3 87 11 78 22 79L33 87L30 100Z"/><path class="sleeve" d="M98 100C97 87 89 78 78 79L67 87L70 100Z"/>
        <path class="cuff" d="M27 84L34 89M73 84L66 89"/>
        <ellipse class="glow" cx="50" cy="83" rx="24" ry="6"/>
        <path class="lid" d="M29 84H71V100H29Z"/><path class="lid-e" d="M29 84H71"/><text class="logo" x="50" y="95">&gt;_</text>
      </svg>`;
      if (k === 'alice') return `<svg viewBox="0 0 80 92" class="cr-svg pp">
        <path class="hair" d="M17 46C13 20 28 7 40 7S67 20 63 46C63 58 67 66 60 72H20C13 66 17 58 17 46Z"/>
        <path class="neck" d="M35 52h10v12H35z"/>
        <path class="body" d="M12 92C12 74 24 63 40 63S68 74 68 92Z"/><path class="collar" d="M33 63L40 73L47 63Z"/>
        <ellipse class="skin" cx="40" cy="38" rx="15.5" ry="17.5"/>
        <path class="hair" d="M24.5 37C24 22 33 16 42 17C52 18 57 26 56 37C51 30 45 26 40 24C36 30 30 33 24.5 37Z"/>
        <path class="brow" d="M31 34q3-2 6 0M43 34q3-2 6 0"/>
        <ellipse class="ey" cx="34" cy="40" rx="2" ry="2.5"/><ellipse class="ey" cx="46" cy="40" rx="2" ry="2.5"/><circle class="gl" cx="34.7" cy="39.2" r=".8"/><circle class="gl" cx="46.7" cy="39.2" r=".8"/>
        <circle class="blush" cx="29.5" cy="46" r="3"/><circle class="blush" cx="50.5" cy="46" r="3"/>
        <path class="lip" d="M36.5 48.5q3.5 3 7 0"/></svg>`;
      return `<svg viewBox="0 0 80 92" class="cr-svg pp">
        <path class="neck" d="M35 52h10v12H35z"/>
        <path class="body" d="M12 92C12 74 24 63 40 63S68 74 68 92Z"/><path class="collar" d="M33 63L40 73L47 63Z"/>
        <circle class="skin" cx="24.5" cy="40" r="3.5"/><circle class="skin" cx="55.5" cy="40" r="3.5"/>
        <ellipse class="skin" cx="40" cy="38" rx="15.5" ry="17.5"/>
        <path class="hair b" d="M24.5 35C23 20 31 13 41 13C51 13 58 19 56 35C54 29 51 26 47 25C42 28 33 28 27 26C26 29 25 32 24.5 35Z"/>
        <path class="brow b" d="M30.5 33.5q3.5-2 7 0M42.5 33.5q3.5-2 7 0"/>
        <circle class="lens" cx="34" cy="40" r="5"/><circle class="lens" cx="46" cy="40" r="5"/><path class="frame" d="M39 40h2M29 39.5h-4M51 39.5h4"/>
        <ellipse class="ey" cx="34" cy="40" rx="1.8" ry="2.2"/><ellipse class="ey" cx="46" cy="40" rx="1.8" ry="2.2"/>
        <path class="lip" d="M36 48.5q4 3.2 8 0"/></svg>`;
    }
    if (type === 'key') return `<svg viewBox="0 0 84 40" class="cr-svg"><circle class="kb" cx="18" cy="20" r="14"/><circle class="kh" cx="14" cy="20" r="5"/><path class="kb" d="M31 15H80V25H72V33H64V25H58V31H50V25H31Z"/>${k === 'priv' ? '<path class="kx" d="M40 20h6"/>' : ''}</svg>`;
    if (type === 'doc') return `<svg viewBox="0 0 40 48" class="cr-svg"><path class="pg" d="M2 2H28L38 12V46H2Z"/><path class="fd" d="M28 2V12H38"/><path class="ln" d="M8 20H32M8 27H32M8 34H24"/>${k === 'cipher' ? '<rect class="lk" x="21" y="31" width="14" height="11" rx="2"/><path class="lks" d="M24 31v-3a4 4 0 0 1 8 0v3"/>' : ''}${k === 'sig' ? '<path class="sq" d="M7 40q3-6 5 0t5-1 4 1"/><circle class="seal" cx="30" cy="37" r="6"/><path class="ck" d="M27.5 37l2 2 3.5-4"/>' : ''}</svg>`;
    if (type === 'server') { let u = ''; for (let i = 0; i < 5; i++) { const y = 10 + i * 20; u += `<rect class="u" x="8" y="${y}" width="48" height="16" rx="2"/><circle class="led${i === 2 ? ' a' : ''}" cx="15" cy="${y + 8}" r="2.2"/><path class="vent" d="M24 ${y + 5}H50M24 ${y + 8}H50M24 ${y + 11}H50"/>`; }
      return `<svg viewBox="0 0 64 118" class="cr-svg"><rect class="rack" x="2" y="2" width="60" height="112" rx="4"/>${u}<path class="ft" d="M8 114v3M56 114v3"/></svg>`; }
    if (type === 'lock') return `<svg viewBox="0 0 20 22" class="cr-svg"><rect class="lk" x="2" y="9" width="16" height="12" rx="2"/><path class="lks" d="M5.5 9V6a4.5 4.5 0 0 1 9 0v3"/></svg>`;
    return '';
  }
  const MATHCMD = { oplus: '⊕', xor: '⊕', cdot: '·', times: '×', equiv: '≡', neq: '≠', le: '≤', ge: '≥', to: '→', gets: '←', in: '∈', phi: 'φ', varphi: 'φ', lambda: 'λ', alpha: 'α', beta: 'β', sigma: 'σ', pi: 'π', sum: 'Σ', prod: 'Π', sqrt: '√', infty: '∞', pm: '±', approx: '≈', ll: '≪', gg: '≫', inv: '⁻¹', forall: '∀', exists: '∃', mid: '∣', parallel: '‖', concat: '‖', and: '∧', or: '∨', neg: '¬', delta: 'δ', Delta: 'Δ', theta: 'θ', mu: 'μ', omega: 'ω', Z: 'ℤ', mathbbZ: 'ℤ' };
  function mathHtml(t) {
    let h = esc(t).replace(/\\([A-Za-z]+)/g, (m, c) => MATHCMD[c] ?? m);
    h = h.replace(/\^\{([^}]*)\}/g, '<sup>$1</sup>').replace(/_\{([^}]*)\}/g, '<sub>$1</sub>')
      .replace(/\^([\w\u0370-\u03ff⁻¹′']+)/g, '<sup>$1</sup>').replace(/_([\w\u0370-\u03ff]+)/g, '<sub>$1</sub>')
      .replace(/\b(mod|gcd|lcm|log|exp|min|max|Enc|Dec|Sign|Verify|Hash|KDF|HMAC|AES|SHA|XOR)\b/g, '<span class="up">$1</span>');
    return h;
  }
  const crNote = (rest, kind) => (kind === 'trng' ? '<svg class="cr-noise" viewBox="0 0 80 18"><path d="M0 9l4-6 3 11 4-9 3 7 4-10 3 13 4-8 3 4 4-9 3 12 4-7 3 5 4-11 3 9 4-4 3 6 4-8 3 10 4-6 2 3"/></svg>' : '')
    + (rest ? `<span class="cr-n">${String(rest).split('\n').map(mathHtml).join('<br>')}</span>` : '');
  // 記憶體配置圖：每行 位址 | 內容 | 屬性，屬性相同就同色
  function dramHtml(it, hl) {
    const ls = String(it.text ?? '').split('\n'), name = (ls[0] || '').trim();
    const rows = ls.slice(1).filter(l => l.trim()).map(l => { const p = l.split(/[|｜]/).map(x => x.trim()); return { a: p[0] || '', c: p[1] || '', t: p[2] || '' }; });
    const PAL2 = ['#0e8fa8', '#7c3aed', '#db2777', '#6b7280', '#e08a00'], seen = {};
    const colorOf = t => { const s = t.toLowerCase();
      if (/secure\s*only|僅\s*secure|s-only/.test(s)) return '#dc2626';
      if (/non-?secure|\bns\b|ns可|ns 可/.test(s)) return '#17944a';
      if (/secure/.test(s)) return '#e08a00';
      if (/全部|public|公開|唯讀|read/.test(s)) return '#2563eb';
      if (!(s in seen)) seen[s] = PAL2[Object.keys(seen).length % PAL2.length]; return seen[s]; };
    const body = rows.map((r, i) => { const col = colorOf(r.t), [a0, a1] = r.a.split(/\s*[~～\-–]\s*/);
      return `<div class="dm-r${hl.includes(String(i)) ? ' hl' : ''}" data-k="${i}" style="--rc:${col}"><span class="dm-a"><b>${esc(a0 || '')}</b>${a1 ? `<b>${esc(a1)}</b>` : ''}</span><span class="dm-c">${esc(r.c)}</span>${r.t ? `<span class="dm-t">${esc(r.t)}</span>` : ''}</div>`; }).join('');
    return `<div class="bd-dram"><div class="dm-h">${esc(name || 'DRAM')}</div><div class="dm-body">${body || '<span class="bd-empty">（空）</span>'}</div></div>`;
  }
  // 自由箭頭：起點 (it.x, it.y)，終點相對位移 (it.dx, it.dy)；it.ar 'end' | 'start' | 'both' | 'none'
  function arrowHtml(it) {
    const dx = it.dx ?? 200, dy = it.dy ?? 0, P = 16, x0 = Math.min(0, dx) - P, y0 = Math.min(0, dy) - P, W = Math.abs(dx) + P * 2, H = Math.abs(dy) + P * 2, ar = it.ar || 'end';
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, head = (x, y, sx, sy) => `<path class="aw-h" d="M${x} ${y}L${(x - sx * 14 - sy * 7).toFixed(1)} ${(y - sy * 14 + sx * 7).toFixed(1)}L${(x - sx * 14 + sy * 7).toFixed(1)} ${(y - sy * 14 - sx * 7).toFixed(1)}Z"/>`;
    const a = ar === 'start' || ar === 'both' ? 12 : 0, b = ar === 'end' || ar === 'both' ? 12 : 0;
    const line = `M${(ux * a).toFixed(1)} ${(uy * a).toFixed(1)}L${(dx - ux * b).toFixed(1)} ${(dy - uy * b).toFixed(1)}`;
    const nx = -uy, ny = ux, flip = ny > 0 ? -1 : 1, lx = dx / 2 + nx * 14 * flip, ly = dy / 2 + ny * 14 * flip;
    return `<svg class="bd-aw" style="left:${x0}px;top:${y0}px" width="${W}" height="${H}" viewBox="${x0} ${y0} ${W} ${H}"><path class="aw-hit" d="M0 0L${dx} ${dy}"/><path class="aw-l" d="${line}"/>`
      + (b ? head(dx, dy, ux, uy) : '') + (a ? head(0, 0, -ux, -uy) : '')
      + (it.text ? `<text class="aw-t" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${esc(it.text)}</text>` : '')
      + `<circle class="bd-ep" data-ep="1" cx="0" cy="0" r="6"/><circle class="bd-ep" data-ep="2" cx="${dx}" cy="${dy}" r="6"/></svg>`;
  }
  // 匯流排箭頭：it.w 長度、it.v 直的、it.ar 'both' | 'end' | 'start'
  function busHtml(it) {
    const L = Math.max(60, it.w || 180), H = 44, m = 22, hb = 12, hl2 = 18, ar = it.ar || 'both', st = ar !== 'end', en = ar !== 'start';
    let pts = st ? [[0, m], [hl2, 0], [hl2, m - hb]] : [[0, m - hb]];
    pts = pts.concat(en ? [[L - hl2, m - hb], [L - hl2, 0], [L, m], [L - hl2, H], [L - hl2, m + hb]] : [[L, m - hb], [L, m + hb]]);
    pts = pts.concat(st ? [[hl2, m + hb], [hl2, H]] : [[0, m + hb]]);
    const v = !!it.v, P = pts.map(([x, y]) => v ? `${y},${x}` : `${x},${y}`).join(' '), W = v ? H : L, Hh = v ? L : H;
    const ls = String(it.text ?? '').split('\n'), cx = W / 2, cy = Hh / 2;
    const txt = `<text class="bus-t" x="${cx}" y="${cy}" ${v ? `transform="rotate(-90 ${cx} ${cy})"` : ''}>${esc(ls[0])}</text>`;
    const sub = ls.slice(1).filter(l => l.trim()).length ? `<div class="bus-s${v ? ' v' : ''}">${esc(ls.slice(1).join('\n').trim())}</div>` : '';
    return `<div class="bd-bus${v ? ' v' : ''}"><svg width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}"><polygon points="${P}"/>${txt}</svg>${sub}<i class="bd-rs${v ? ' v' : ''}" title="拖曳改長度"></i></div>`;
  }
  function waveHtml(t, hl) {
    const rows = String(t).split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^([^:\[]+):\s*(.*)$/); return m ? [m[1].trim(), m[2]] : ['', l]; });
    const toks = s => { const out = [], re = /(\[[^\]]*\]|[01xzpnhlHL.])(?:\*(\d+))?/g; let m; while ((m = re.exec(s))) { const n = Math.min(64, +(m[2] || 1)); for (let i = 0; i < n; i++) out.push(m[1]); } return out.slice(0, 64); };
    const R = rows.map(([n, p]) => [n, toks(p)]), N = Math.max(1, ...R.map(r => r[1].length));
    const W = 28, RH = 28, TOP = 16, NW = Math.max(28, ...R.map(r => r[0].length * 7.6 + 14)), WD = NW + N * W, HT = TOP + R.length * RH + 4;
    let g = '';
    for (let i = 0; i < N; i++) g += `<rect class="wcol${hl.includes('c' + i) ? ' hl' : ''}" data-k="c${i}" x="${NW + i * W}" y="${TOP - 4}" width="${W}" height="${HT - TOP + 4}"/><text class="wn" x="${NW + i * W + W / 2}" y="10">${i}</text>`;
    for (let i = 0; i <= N; i++) g += `<path class="wg" d="M${NW + i * W} ${TOP - 2}V${HT}"/>`;
    R.forEach(([name, tk], r) => {
      const hi = TOP + r * RH + 5, lo = TOP + r * RH + RH - 7, mid = (hi + lo) / 2, X = i => NW + i * W;
      g += `<text class="wl" x="${NW - 8}" y="${mid + 4}">${esc(name)}</text>`;
      let d = '', y = null, prev = null, bus = null, zs = '';
      const lvl = c => c === '1' || c === 'h' || c === 'H' ? hi : c === '0' || c === 'l' || c === 'L' ? lo : mid;
      const to = (x, yy) => { if (y === null) { d += `M${x} ${yy}`; } else if (yy !== y) d += `L${x} ${y}L${x} ${yy}`; y = yy; };
      const flushBus = () => { if (!bus) return; const a = X(bus.s), b = X(bus.e), v = bus.v.slice(1, -1), xv = !v || /^x$/i.test(v);
        g += `<path class="wb${xv ? ' x' : ''}" d="M${a} ${mid}L${a + 4} ${hi}H${b - 4}L${b} ${mid}L${b - 4} ${lo}H${a + 4}Z"/>${xv ? '' : `<text class="wt" x="${(a + b) / 2}" y="${mid + 4}">${esc(v)}</text>`}`; bus = null; };
      tk.forEach((c0, i) => {
        if (c0 === '[.]') c0 = '.';
        const c = c0 === '.' ? prev : c0; if (c == null) return;
        if (c.startsWith('[')) { if (y !== null) { d += `L${X(i)} ${y}`; y = null; } if (bus && c0 === '.') bus.e = i + 1; else { flushBus(); bus = { s: i, e: i + 1, v: c }; } prev = c; return; }
        flushBus();
        if (c === 'p' || c === 'n') { const a = c === 'p' ? hi : lo, b = c === 'p' ? lo : hi; to(X(i), a); d += `L${X(i) + W / 2} ${a}L${X(i) + W / 2} ${b}`; y = b; d += `L${X(i + 1)} ${b}`; }
        else if (c === 'x') { if (y !== null) { d += `L${X(i)} ${y}`; y = null; } g += `<rect class="wx" x="${X(i)}" y="${hi}" width="${W}" height="${lo - hi}"/>`; }
        else if (c === 'z') { if (y !== null) { d += `L${X(i)} ${y}`; y = null; } zs += `M${X(i)} ${mid}H${X(i + 1)}`; }
        else { to(X(i), lvl(c)); }
        prev = c;
      });
      if (y !== null) d += `L${X(tk.length)} ${y}`;
      flushBus();
      g += `<path class="wd" d="${d}"/>` + (zs ? `<path class="wz" d="${zs}"/>` : '');
    });
    return `<svg class="bd-wave" width="${WD}" height="${HT}" viewBox="0 0 ${WD} ${HT}">${g}</svg>`;
  }
  function body(it) {
    const hl = (it.hl || []).map(String), t = it.text ?? '';
    switch (it.type) {
      case 'title': return `<div class="bd-title">${esc(t) || '&nbsp;'}</div>`;
      case 'text': return `<div class="bd-text">${esc(t) || '&nbsp;'}</div>`;
      case 'code': return `<pre class="bd-code">${esc(t) || ' '}</pre>`;
      case 'note': return `<div class="bd-note">${esc(t)}</div>`;
      case 'ptr': return `<div class="bd-ptr"><svg viewBox="0 0 16 22" aria-hidden="true"><path d="M8 21V3M2 9l6-6 6 6"/></svg><span>${esc(t)}</span></div>`;
      case 'array': { const { name, vals } = named(t); return `<div class="bd-row">${name ? `<span class="bd-name">${esc(name)}</span>` : ''}<div class="bd-cells">${vals.length ? cells(vals, hl) : '<span class="bd-empty">[ ] 空</span>'}</div></div>`; }
      case 'stack': { const { name, vals } = named(t); const rows = vals.map((v, i) => `<div class="bd-sc${hl.includes(String(i)) ? ' hl' : ''}" data-k="${i}">${esc(v)}${i === vals.length - 1 ? '<em>← top</em>' : ''}</div>`).reverse().join('');
        return `<div class="bd-col">${name ? `<span class="bd-name">${esc(name)}</span>` : ''}<div class="bd-stk">${rows || '<span class="bd-empty">空</span>'}</div></div>`; }
      case 'queue': { const { name, vals } = named(t); return `<div class="bd-col">${name ? `<span class="bd-name">${esc(name)}</span>` : ''}<div class="bd-qw"><span class="bd-qe">front<br>出 ←</span><div class="bd-q">${vals.length ? vals.map((v, i) => `<div class="bd-qc${hl.includes(String(i)) ? ' hl' : ''}" data-k="${i}">${esc(v)}</div>`).join('') : '<span class="bd-empty">空</span>'}</div><span class="bd-qe">rear<br>← 入</span></div></div>`; }
      case 'set': { const { name, vals } = named(t); return `<div class="bd-row">${name ? `<span class="bd-name">${esc(name)}</span>` : ''}<div class="bd-set"><span class="bd-br">{</span>${vals.map((v, i) => `<span class="bd-chip${hl.includes(String(i)) ? ' hl' : ''}" data-k="${i}">${esc(v)}</span>`).join('') || '<span class="bd-empty">空</span>'}<span class="bd-br">}</span></div></div>`; }
      case 'dict': { const { name, rows } = parseDict(t); return `<div class="bd-col">${name ? `<span class="bd-name">${esc(name)}</span>` : ''}<table class="bd-tb"><tr><th>key</th><th>value</th></tr>${rows.map(([k, v], i) => `<tr class="${hl.includes(String(i)) ? 'hl' : ''}" data-k="${i}"><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('') || '<tr><td colspan="2" class="bd-empty">空</td></tr>'}</table></div>`; }
      case 'grid': { const { name, rows } = parseGrid(t); const nc = Math.max(0, ...rows.map(r => r.length));
        return `<div class="bd-col">${name ? `<span class="bd-name">${esc(name)}</span>` : ''}<table class="bd-gd"><tr><th></th>${Array.from({ length: nc }, (_, c) => `<th>${c}</th>`).join('')}</tr>${rows.map((r, ri) => `<tr><th>${ri}</th>${Array.from({ length: nc }, (_, c) => `<td class="${hl.includes(ri + ',' + c) ? 'hl' : ''}" data-k="${ri},${c}">${esc(r[c] ?? '')}</td>`).join('')}</tr>`).join('')}</table></div>`; }
      case 'var': return `<div class="bd-var">${String(t).split('\n').filter(l => l.trim()).map((l, i) => { const m = l.match(/^(.*?)\s*=\s*(.*)$/); return `<div class="${hl.includes(String(i)) ? 'hl' : ''}" data-k="${i}">${m ? `<span class="n">${esc(m[1])}</span> = <b>${esc(m[2])}</b>` : `<b>${esc(l)}</b>`}</div>`; }).join('') || '<span class="bd-empty">x = ?</span>'}</div>`;
      case 'tree': return `<div class="bd-circ">${esc(t)}</div>`;
      case 'graph': return `<div class="bd-circ bd-gn">${esc(t)}</div>`;
      case 'list': return `<div class="bd-ln"><span>${esc(t)}</span><span class="nx">•</span></div>`;
      case 'table': { const rows = String(t).split('\n').filter(l => l.trim()).map(l => { const sp = l.includes('|') ? '|' : l.includes('\t') ? '\t' : l.includes(',') ? ',' : /\s+/; return l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split(sp).map(c => c.trim()); });
        const nc = Math.max(1, ...rows.map(r => r.length));
        return `<table class="bd-tbl">${rows.map((r, ri) => `<tr>${Array.from({ length: nc }, (_, c) => ri === 0 ? `<th>${esc(r[c] ?? '')}</th>` : `<td class="${hl.includes(ri + ',' + c) ? 'hl' : ''}" data-k="${ri},${c}">${esc(r[c] ?? '')}</td>`).join('')}</tr>`).join('') || '<tr><td class="bd-empty">空表格</td></tr>'}</table>`; }
      case 'state': { const ls = String(t).split('\n').filter(l => l.trim()); return `<div class="bd-circ bd-st"><div><b>${esc(ls[0] || '')}</b>${ls.slice(1).map(l => `<span>${esc(l)}</span>`).join('')}</div></div>`; }
      case 'wave': return waveHtml(t, hl);
      case 'bus': return busHtml(it);
      case 'str': { const m = String(t).match(/^\s*([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*)\s*=\s*([\s\S]*)$/), name = m ? m[1] : ''; let v = m ? m[2] : String(t);
        v = v.replace(/^\s*(['"])([\s\S]*)\1\s*$/, '$2'); const ch = [...v];
        return `<div class="bd-row">${name ? `<span class="bd-name">${esc(name)}</span>` : ''}<div class="bd-cells bd-strc">${ch.length ? ch.map((c, i) => `<div class="bd-cell${hl.includes(String(i)) ? ' hl' : ''}" data-k="${i}"><b>${c === ' ' ? '<s>␣</s>' : esc(c)}</b><i>${i}</i></div>`).join('') : '<span class="bd-empty">"" 空字串</span>'}</div></div>`; }
      case 'dram': return dramHtml(it, hl);
      case 'frame': { const ls = String(t).split('\n'); return `<div class="bd-frame"><span class="fr-l">${esc(ls[0] || '')}${ls.length > 1 ? `<small>${esc(ls.slice(1).join(' '))}</small>` : ''}</span><i class="fr-e t"></i><i class="fr-e r"></i><i class="fr-e b"></i><i class="fr-e l"></i></div>`; }
      case 'blank': return `<div class="bd-blank">${esc(t) || '&nbsp;'}</div>`;
      case 'arrow': return arrowHtml(it);
      case 'layer': { const ls = String(t).split('\n'), w = Math.max(120, it.w || 720);
        return `<div class="bd-layer" style="width:${w}px"><span class="ly-t">${esc(ls[0] || '')}</span><i class="ly-line"></i><span class="ly-b">${esc(ls.slice(1).join('\n'))}</span><i class="bd-rs ly" title="拖曳改長度"></i></div>`; }
      case 'person': return `<div class="cr-ic cr-person">${crIcon('person', it.k)}<span class="cr-l">${esc(t)}</span></div>`;
      case 'key': { const ls = String(t).split('\n'); return `<div class="cr-ic cr-key">${crIcon('key', it.k)}<span class="cr-l">${esc(ls[0])}</span>${ls.length > 1 ? `<span class="cr-s">${mathHtml(ls.slice(1).join('\n'))}</span>` : ''}</div>`; }
      case 'doc': { const ls = String(t).split('\n'), ci = it.k === 'cipher' || it.k === 'sig', sg = it.k === 'sig';
        return `<div class="cr-ic cr-doc"><div class="cr-paper${ci ? ' ci' : ''}${sg ? ' sg' : ''}"><svg viewBox="0 0 120 150" preserveAspectRatio="none"><path class="pg" d="M1 1H96L119 24V149H1Z"/><path class="fd" d="M96 1V24H119"/></svg><pre>${esc(ls.slice(1).join('\n'))}</pre>${sg ? '<svg class="cr-sig" viewBox="0 0 120 40"><path class="sq" d="M10 29q5-9 10-1t9-3 8 1 8-7 6 5 9-2"/><path class="ln" d="M8 34H62"/><circle class="seal" cx="96" cy="22" r="13"/><circle class="seal2" cx="96" cy="22" r="9.5"/><path class="ck" d="M90.5 22.5l4 4 7-8"/><path class="rb" d="M89 33l-3 8 5-2 3 4 2-8M103 33l3 8-5-2-3 4-2-8"/></svg>' : ci ? '<span class="cr-lock">' + crIcon('lock') + '</span>' : ''}</div><span class="cr-l">${esc(ls[0])}</span></div>`; }
      case 'server': { const ls = String(t).split('\n'); return `<div class="cr-ic cr-server">${crIcon('server')}<span class="cr-l">${esc(ls[0])}</span>${ls.length > 1 ? `<span class="cr-s">${esc(ls.slice(1).join('\n'))}</span>` : ''}</div>`; }
      case 'math': return `<div class="cr-math">${String(t).split('\n').map(l => `<div>${mathHtml(l) || '&nbsp;'}</div>`).join('')}</div>`;
      case 'gate': { const m = String(t).trim().toUpperCase().match(/^([A-Z]+)\s*(\d*)\s*(.*)$/) || [], k = GATES.includes(m[1]) ? m[1] : 'AND', g = gateSvg(k, +m[2] || 2);
        return `<div class="hw-gate" style="width:${g.w}px;height:${g.h}px">${g.svg}${g.ports.map(p => `<i class="hw-pt" data-port="${p.id}" style="left:${p.x}px;top:${p.y}px"></i>`).join('')}<span class="hw-gl">${esc(String(t).trim() || k)}</span></div>`; }
      default: if (T[it.type]?.hw) return hwBlock(it.type, t, hl, it.k);
    }
    return esc(t);
  }
  const HANDLES = '<i class="bd-h t"></i><i class="bd-h r"></i><i class="bd-h b"></i><i class="bd-h l"></i>';
  // 可以自由改大小的元件（gate / 波形 / 箭頭 / 匯流排 / 分層線 / 指標 有自己的形狀，不套用）
  const NOSIZE = ['gate', 'wave', 'arrow', 'bus', 'layer', 'ptr'];
  const sizable = it => !NOSIZE.includes(it.type);
  const SIZERS = '<i class="bd-sz e" title="左右拉長拉短"></i><i class="bd-sz w" title="左右拉長拉短"></i><i class="bd-sz s" title="上下拉長拉短"></i><i class="bd-sz se" title="拉大拉小"></i>';
  const itemHtml = it => { const sz = sizable(it), w = sz && it.w > 0 ? it.w : 0, h = sz && it.h > 0 ? it.h : 0;
    return `<div class="bd-it bd-t-${it.type}${it.c ? ' cc' : ''}${w ? ' szw' : ''}${h ? ' szh' : ''}${sel && sel.kind === 'item' && sel.id === it.id ? ' sel' : ''}" data-id="${it.id}" style="left:${it.x}px;top:${it.y}px;--c:${COLORS[it.c || 0]}${w ? `;--w:${w}px` : ''}${h ? `;--h:${h}px` : ''}">${body(it)}${T[it.type]?.hw || ['bus', 'arrow', 'layer', 'frame'].includes(it.type) ? '' : HANDLES}${sz ? SIZERS : ''}</div>`; };

  function render() {
    itemsEl.innerHTML = [...S.items.filter(i => i.type === 'frame'), ...S.items.filter(i => i.type !== 'frame')].map(itemHtml).join('');
    drawEdges(); updTools(); placeMini();
  }
  function elOf(id) { return itemsEl.querySelector(`[data-id="${id}"]`); }
  function geom(id) {
    const el = elOf(id), it = byId(id); if (!el || !it) return null;
    const w = el.offsetWidth - 8, h = el.offsetHeight - 8;
    return { cx: it.x + 4 + w / 2, cy: it.y + 4 + h / 2, hw: w / 2, hh: h / 2, round: !!T[it.type]?.round };
  }
  function clip(g, dx, dy) {
    const L = Math.hypot(dx, dy) || 1; let t;
    if (g.round) t = 1 / Math.sqrt((dx / g.hw) ** 2 + (dy / g.hh) ** 2);
    else t = Math.min(dx ? g.hw / Math.abs(dx) : Infinity, dy ? g.hh / Math.abs(dy) : Infinity);
    const gap = 4 / L;
    return [g.cx + dx * (t + gap), g.cy + dy * (t + gap)];
  }
  // 接腳的世界座標（量 DOM 位置，再換回白板座標）
  function portPt(id, port) {
    if (!port) return null; const el = elOf(id); if (!el) return null;
    const pe = el.querySelector(`[data-port="${CSS.escape(port)}"]`); if (!pe) return null;
    const r = pe.getBoundingClientRect(), sr = srect();
    return { x: (r.left + r.width / 2 - sr.left - S.view.x) / S.view.z, y: (r.top + r.height / 2 - sr.top - S.view.y) / S.view.z, s: port[0] };
  }
  function nearestPort(id, wx, wy) {
    const el = elOf(id); if (!el) return null; let best = null, bd = Infinity;
    el.querySelectorAll('[data-port]').forEach(pe => { const p = portPt(id, pe.dataset.port); const d = Math.hypot(p.x - wx, p.y - wy); if (d < bd) { bd = d; best = pe.dataset.port; } });
    return best;
  }
  const DIRV = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] };
  // 直角走線；bend 是使用者拖過的中段位置（x 或 y），seg 是可以拖的那一段
  function route(p1, p2, g1, g2, bend) {
    const a = [p1.x + DIRV[p1.s][0] * 14, p1.y + DIRV[p1.s][1] * 14], b = [p2.x + DIRV[p2.s][0] * 14, p2.y + DIRV[p2.s][1] * 14];
    const H1 = p1.s === 'l' || p1.s === 'r', H2 = p2.s === 'l' || p2.s === 'r', B = bend || {}; let mid, axis;
    if (H1 && H2) {
      const fwd = (p1.s === 'r' && p2.s === 'l' && b[0] >= a[0]) || (p1.s === 'l' && p2.s === 'r' && b[0] <= a[0]);
      if (B.y != null && !fwd) { mid = [[a[0], B.y], [b[0], B.y]]; axis = 'y'; }
      else if (fwd || p1.s === p2.s) {
        const x = B.x ?? (fwd ? (a[0] + b[0]) / 2 : p1.s === 'r' ? Math.max(a[0], b[0]) : Math.min(a[0], b[0])); mid = [[x, a[1]], [x, b[1]]]; axis = 'x';
      } else { mid = [[a[0], B.y ?? Math.max(g1.cy + g1.hh, g2.cy + g2.hh) + 22], [b[0], B.y ?? Math.max(g1.cy + g1.hh, g2.cy + g2.hh) + 22]]; axis = 'y'; }
    } else if (!H1 && !H2) { const my = B.y ?? (a[1] + b[1]) / 2; mid = [[a[0], my], [b[0], my]]; axis = 'y'; }
    else if (B.x != null) { mid = [[B.x, a[1]], [B.x, b[1]]]; axis = 'x'; }
    else { mid = [[a[0], b[1]]]; axis = 'x'; }
    const pts = [[p1.x, p1.y], a, ...mid, b, [p2.x, p2.y]];
    const seg = mid.length === 2 ? [mid[0], mid[1]] : [a, mid[0]];
    return { pts, seg: { axis, p: seg } };
  }
  function edgePts(e) {
    const a = geom(e.from), b = geom(e.to); if (!a || !b) return null;
    const p1 = portPt(e.from, e.fp), p2 = portPt(e.to, e.tp);
    if (e.from === e.to && !(p1 && p2)) {
      const sx = a.cx - a.hw * 0.55, ex = a.cx + a.hw * 0.55, sy = a.cy - a.hh * 0.83, h = Math.max(36, a.hh);
      return { d: `M${sx} ${sy}C${sx - 20} ${sy - h * 1.4} ${ex + 20} ${sy - h * 1.4} ${ex} ${sy}`, m: [a.cx, sy - h * 1.05] };
    }
    const orth = e.orth ?? !!(p1 && p2);
    let pts, seg = null;
    if (p1 && p2 && orth) { const r = route(p1, p2, a, b, e.bend); pts = r.pts; seg = r.seg; }
    else {
      const s1 = p1 ? [p1.x, p1.y] : null, s2 = p2 ? [p2.x, p2.y] : null;
      const c1 = s1 || [a.cx, a.cy], c2 = s2 || [b.cx, b.cy];
      pts = [s1 || clip(a, c2[0] - a.cx, c2[1] - a.cy), s2 || clip(b, c1[0] - b.cx, c1[1] - b.cy)];
    }
    pts = pts.filter((p, i) => !i || Math.abs(p[0] - pts[i - 1][0]) > 0.1 || Math.abs(p[1] - pts[i - 1][1]) > 0.1);
    const k = Math.floor((pts.length - 1) / 2), q = seg ? seg.p[0] : pts[k], r = seg ? seg.p[1] : pts[Math.min(pts.length - 1, k + 1)];
    return { d: 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L'), m: [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2], seg };
  }
  function drawEdges() {
    eg.innerHTML = S.edges.map(e => {
      const P = edgePts(e); if (!P) return '';
      const s = sel && sel.kind === 'edge' && sel.id === e.id;
      const lbl = e.label ? `<text x="${P.m[0].toFixed(1)}" y="${(P.m[1] - 6).toFixed(1)}" class="bd-el">${esc(e.label)}</text>` : '';
      const bh = s && P.seg ? (P.seg.axis === 'y' ? `<rect class="bd-bh" x="${(P.m[0] - 11).toFixed(1)}" y="${(P.m[1] - 4).toFixed(1)}" width="22" height="8" rx="4"/>` : `<rect class="bd-bh v" x="${(P.m[0] - 4).toFixed(1)}" y="${(P.m[1] - 11).toFixed(1)}" width="8" height="22" rx="4"/>`) : '';
      return `<g data-eid="${e.id}"${P.seg ? ` class="mv-${P.seg.axis}"` : ''}><path d="${P.d}" class="bd-hit"/>${bh}<path d="${P.d}" class="bd-ln2${s ? ' s' : ''}${e.fp || e.tp ? ' w' : ''}"${['end', 'both'].includes(arrOf(e)) ? ` marker-end="url(#${s ? 'bdArrS' : 'bdArr'})"` : ''}${['start', 'both'].includes(arrOf(e)) ? ` marker-start="url(#${s ? 'bdArrS' : 'bdArr'})"` : ''}/>${lbl}</g>`;
    }).join('');
  }
  function applyView() {
    const { x, y, z } = S.view;
    world.style.transform = `translate(${x}px,${y}px) scale(${z})`;
    stage.style.backgroundSize = `${20 * z}px ${20 * z}px`;
    stage.style.backgroundPosition = `${x}px ${y}px`;
    $q('.bd-zl').textContent = Math.round(z * 100) + '%';
    placeMini();
  }
  function updTools() {
    root.querySelectorAll('.bd-tools [data-a]').forEach(b => {
      const a = b.dataset.a;
      if (a === 'sel' || a === 'link') b.classList.toggle('on', mode === a);
      if (a === 'arrow') { const r = ARR.find(x => x[0] === arrowDef); b.textContent = `新線：${r[1]} ${r[2]}`; }
      if (a === 'undo') b.disabled = !undo.length;
      if (a === 'redo') b.disabled = !redo.length;
    });
    stage.classList.toggle('link', mode === 'link');
  }
  function placeMini() {
    if (!sel || !ed.hidden) { mini.hidden = true; return; }
    const { x, y, z } = S.view; let px, py;
    if (sel.kind === 'item') {
      const it = byId(sel.id), el = it && elOf(it.id); if (!el) { mini.hidden = true; return; }
      px = x + (it.x + el.offsetWidth / 2) * z; py = y + it.y * z - 8;
      if (it.type === 'arrow') { px = x + (it.x + (it.dx ?? 200) / 2) * z; py = y + (it.y + Math.min(0, it.dy ?? 0)) * z - 18; }
      if (miniColor) mini.innerHTML = `<span class="bd-sw">${COLORS.map((c, i) => `<button type="button" data-m="c:${i}" title="${CNAMES[i]}" class="${(it.c || 0) === i ? 'on' : ''}"><i style="background:${c}"></i></button>`).join('')}</span><button type="button" data-m="cback">完成</button>`;
      else mini.innerHTML = `${it.type === 'arrow' ? `<span class="bd-seg">${[['end', '→'], ['both', '↔'], ['start', '←'], ['none', '—']].map(([k, ic]) => `<button type="button" data-m="bar:${k}" class="${(it.ar || 'end') === k ? 'on' : ''}">${ic}</button>`).join('')}</span>` : ''}${it.type === 'gate' ? '<button type="button" data-m="gate">換閘</button>' : ''}${it.type === 'bus' ? `<button type="button" data-m="rot">轉向</button><span class="bd-seg">${[['both', '↔'], ['end', '→'], ['start', '←']].map(([k, ic]) => `<button type="button" data-m="bar:${k}" class="${(it.ar || 'both') === k ? 'on' : ''}">${ic}</button>`).join('')}</span>` : ''}<button type="button" data-m="edit">編輯</button><button type="button" data-m="color"><i style="background:${COLORS[it.c || 0]}"></i>顏色 ▾</button>${sizable(it) && (it.w || it.h) ? '<button type="button" data-m="unsize">原始大小</button>' : ''}<button type="button" data-m="dup">複製</button><button type="button" data-m="del">刪除</button>`;
    } else {
      const e = S.edges.find(e => e.id === sel.id), a = e && geom(e.from), b = e && geom(e.to); if (!a || !b) { mini.hidden = true; return; }
      const P = edgePts(e); px = x + P.m[0] * z; py = y + P.m[1] * z - 14;
      const pp = portPt(e.from, e.fp) && portPt(e.to, e.tp), orth = e.orth ?? !!pp;
      mini.innerHTML = `<span class="bd-seg">${ARR.map(([k, ic, n]) => `<button type="button" data-m="arr:${k}" title="${n}" class="${arrOf(e) === k ? 'on' : ''}">${ic}</button>`).join('')}</span>${e.from !== e.to ? '<button type="button" data-m="rev">對調端點</button>' : ''}${pp ? `<button type="button" data-m="orth">${orth ? '改直線' : '改直角'}</button>` : ''}${e.bend ? '<button type="button" data-m="unbend">重設路線</button>' : ''}<button type="button" data-m="label">標籤</button><button type="button" data-m="del">刪除</button>`;
    }
    mini.hidden = false;
    const W = stage.clientWidth, mw = mini.offsetWidth;
    mini.style.left = Math.max(mw / 2 + 6, Math.min(W - mw / 2 - 6, px)) + 'px';
    mini.style.top = Math.max(mini.offsetHeight + 6, py) + 'px';
  }
  function select(s) {
    if (!s || !sel || s.kind !== sel.kind || s.id !== sel.id) miniColor = false;
    sel = s;
    itemsEl.querySelectorAll('.bd-it.sel').forEach(el => el.classList.remove('sel'));
    if (s && s.kind === 'item') elOf(s.id)?.classList.add('sel');
    drawEdges(); placeMini();
  }

  // ---------- 座標 ----------
  const srect = () => stage.getBoundingClientRect();
  const toWorld = (cx, cy) => { const r = srect(); return { x: (cx - r.left - S.view.x) / S.view.z, y: (cy - r.top - S.view.y) / S.view.z }; };
  function zoomAt(sx, sy, f) {
    const z0 = S.view.z, z = Math.min(3, Math.max(0.25, z0 * f)); if (z === z0) return;
    const wx = (sx - S.view.x) / z0, wy = (sy - S.view.y) / z0;
    S.view = { x: sx - wx * z, y: sy - wy * z, z }; applyView(); save();
  }
  function fit() {
    if (!S.items.length) { S.view = { x: 40, y: 20, z: 1 }; applyView(); save(); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    S.items.forEach(it => { const el = elOf(it.id); x0 = Math.min(x0, it.x); y0 = Math.min(y0, it.y); x1 = Math.max(x1, it.x + (el?.offsetWidth || 60)); if (it.type === 'arrow') { x0 = Math.min(x0, it.x + (it.dx ?? 200)); x1 = Math.max(x1, it.x + (it.dx ?? 200)); y0 = Math.min(y0, it.y + (it.dy ?? 0)); y1 = Math.max(y1, it.y + (it.dy ?? 0)); } y1 = Math.max(y1, it.y + (el?.offsetHeight || 40)); });
    const W = stage.clientWidth, H = stage.clientHeight, pad = 60, top = 60;
    const z = Math.min(1.2, Math.max(0.25, Math.min((W - pad * 2) / (x1 - x0 || 1), (H - top - pad) / (y1 - y0 || 1))));
    S.view = { z, x: (W - (x1 - x0) * z) / 2 - x0 * z, y: top + (H - top - (y1 - y0) * z) / 2 - y0 * z };
    applyView(); save();
  }

  // ---------- 新增 / 刪除 ----------
  let addN = 0;
  function addItem(type, x, y, text, props) {
    if (x === undefined) { const W = stage.clientWidth, H = stage.clientHeight, o = (addN++ % 6) * 24; ({ x, y } = { x: (W / 2 - S.view.x) / S.view.z - 60 + o, y: (H / 2 - S.view.y) / S.view.z - 30 + o }); }
    snap();
    const it = { id: nid(), type, x: Math.round(x / 5) * 5, y: Math.round(y / 5) * 5, text: text ?? T[type].def, c: 0, hl: [], ...(props || {}) };
    S.items.push(it); sel = { kind: 'item', id: it.id }; render(); save(); return it;
  }
  function delSel() {
    if (!sel) return; snap();
    if (sel.kind === 'item') { S.items = S.items.filter(i => i.id !== sel.id); S.edges = S.edges.filter(e => e.from !== sel.id && e.to !== sel.id); }
    else S.edges = S.edges.filter(e => e.id !== sel.id);
    sel = null; render(); save();
  }
  function dupSel() {
    if (!sel || sel.kind !== 'item') return; const it = byId(sel.id); if (!it) return; snap();
    const n = Object.assign(JSON.parse(JSON.stringify(it)), { id: nid(), x: it.x + 30, y: it.y + 30 });
    S.items.push(n); sel = { kind: 'item', id: n.id }; render(); save();
  }

  // ---------- 編輯 ----------
  let editing = null;
  function openEdit(target) {
    editing = target; const { x, y, z } = S.view; let px, py, w, val, hint, ml;
    if (target.kind === 'item') {
      const it = byId(target.id), el = elOf(target.id); if (!it || !el) return;
      px = x + it.x * z; py = y + it.y * z; w = Math.max(220, el.offsetWidth * z); val = it.text; hint = T[it.type].hint; ml = !!T[it.type].ml;
    } else {
      const e = S.edges.find(e => e.id === target.id), a = geom(e.from), b = geom(e.to);
      px = x + (a.cx + b.cx) / 2 * z - 90; py = y + (a.cy + b.cy) / 2 * z - 18; w = 180; val = e.label || ''; hint = '連線標籤，例如權重 3 或 next'; ml = false;
    }
    editing.ml = ml;
    const W = stage.clientWidth, H = stage.clientHeight; w = Math.min(w, W - 16);
    px = Math.max(8, Math.min(W - w - 8, px)); py = Math.max(8, Math.min(H - 80, py));
    Object.assign(ed.style, { left: px + 'px', top: py + 'px', width: w + 'px' });
    ed.value = val; ed.rows = ml ? Math.min(12, Math.max(3, val.split('\n').length + 1)) : 1;
    ed.hidden = false; edHint.hidden = false; edHint.textContent = hint + (ml ? '' : '；Enter 完成') + '；Esc 取消';
    edHint.style.left = px + 'px'; edHint.style.top = (py + ed.offsetHeight + 4) + 'px';
    mini.hidden = true; ed.focus(); ed.select();
  }
  function closeEdit(ok) {
    if (!editing) return; const t = editing; editing = null; ed.hidden = true; edHint.hidden = true;
    if (ok) {
      const v = ed.value;
      if (t.kind === 'item') { const it = byId(t.id); if (it && it.text !== v) { snap(); it.text = v; } }
      else { const e = S.edges.find(e => e.id === t.id); if (e && (e.label || '') !== v) { snap(); e.label = v.trim(); } }
      render(); save();
    } else placeMini();
    stage.focus({ preventScroll: true });
  }
  ed.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); closeEdit(false); }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (!editing?.ml && !e.shiftKey))) { e.preventDefault(); closeEdit(true); }
    else if (e.key === 'Tab' && editing?.ml) { e.preventDefault(); const s = ed.selectionStart; ed.setRangeText('    ', s, ed.selectionEnd, 'end'); }
  });
  ed.addEventListener('blur', () => { if (editing) closeEdit(true); });

  // ---------- 小工具列 / 工具列 ----------
  mini.addEventListener('pointerdown', e => e.stopPropagation());
  mini.addEventListener('click', e => {
    const m = e.target.closest('[data-m]')?.dataset.m; if (!m || !sel) return;
    if (m === 'del') return delSel();
    if (m === 'edit' || m === 'label') return openEdit(sel);
    if (m === 'dup') return dupSel();
    if (m === 'color' || m === 'cback') { miniColor = m === 'color'; return placeMini(); }
    snap();
    if (m === 'unsize') { const it = byId(sel.id); delete it.w; delete it.h; }
    else if (m.startsWith('c:')) { const it = byId(sel.id); it.c = +m.slice(2) % COLORS.length; }
    else if (m === 'rot') { const it = byId(sel.id); it.v = !it.v; }
    else if (m.startsWith('bar:')) { const it = byId(sel.id); it.ar = m.slice(4); }
    else if (m === 'gate') { const it = byId(sel.id), mm = String(it.text).trim().toUpperCase().match(/^([A-Z]+)\s*(.*)$/) || [], k = GATES[(GATES.indexOf(mm[1]) + 1) % GATES.length]; it.text = (k + ' ' + (k === 'NOT' || k === 'BUF' ? '' : (mm[2] || ''))).trim(); }
    else { const ed2 = S.edges.find(x => x.id === sel.id); if (m.startsWith('arr:')) { ed2.arr = m.slice(4); delete ed2.dir; } if (m === 'rev') { [ed2.from, ed2.to] = [ed2.to, ed2.from]; [ed2.fp, ed2.tp] = [ed2.tp, ed2.fp]; } if (m === 'orth') ed2.orth = !(ed2.orth ?? true); if (m === 'unbend') delete ed2.bend; }
    render(); save();
  });
  $q('.bd-tools').addEventListener('pointerdown', e => e.stopPropagation());
  $q('.bd-tools').addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    const W = stage.clientWidth / 2, H = stage.clientHeight / 2;
    ({
      sel: () => { mode = 'sel'; updTools(); }, link: () => { mode = mode === 'link' ? 'sel' : 'link'; updTools(); },
      arrow: () => { const ks = ['end', 'both', 'none']; arrowDef = ks[(ks.indexOf(arrowDef) + 1) % ks.length]; updTools(); }, undo: doUndo, redo: doRedo,
      zin: () => zoomAt(W, H, 1.2), zout: () => zoomAt(W, H, 1 / 1.2), z100: () => zoomAt(W, H, 1 / S.view.z), fit,
      export: () => {
        const blob = new Blob([JSON.stringify({ app: 'hexlab-board', v: 1, items: S.items, edges: S.edges }, null, 1)], { type: 'application/json' });
        const a2 = document.createElement('a'), d = new Date(); a2.href = URL.createObjectURL(blob);
        a2.download = `whiteboard-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
        document.body.appendChild(a2); a2.click(); a2.remove(); setTimeout(() => URL.revokeObjectURL(a2.href), 1000);
      },
      import: () => fileIn.click(),
      clear: () => { if (!S.items.length) return; snap(); S.items = []; S.edges = []; sel = null; render(); save(); },
    })[a]?.();
  });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files[0]; fileIn.value = ''; if (!f) return;
    try {
      const o = JSON.parse(await f.text()); if (!Array.isArray(o.items)) throw 0;
      const items = o.items.filter(i => i && T[i.type] && isFinite(i.x) && isFinite(i.y)).map(i => ({ id: String(i.id || nid()), type: i.type, x: +i.x, y: +i.y, text: String(i.text ?? ''), c: (+i.c || 0) % COLORS.length, hl: Array.isArray(i.hl) ? i.hl.map(String) : [], ...(isFinite(i.w) ? { w: +i.w } : {}), ...(i.v ? { v: true } : {}), ...(['both', 'end', 'start'].includes(i.ar) ? { ar: i.ar } : {}), ...(typeof i.k === 'string' ? { k: i.k.slice(0, 20) } : {}), ...(isFinite(i.dx) ? { dx: +i.dx } : {}), ...(isFinite(i.h) ? { h: +i.h } : {}), ...(isFinite(i.dy) ? { dy: +i.dy } : {}) }));
      const ids = new Set(items.map(i => i.id));
      const edges = (Array.isArray(o.edges) ? o.edges : []).filter(e => e && ids.has(e.from) && ids.has(e.to)).map(e => ({ id: String(e.id || nid()), from: e.from, to: e.to, arr: ['none', 'end', 'start', 'both'].includes(e.arr) ? e.arr : e.dir ? 'end' : 'none', label: String(e.label || ''), ...(e.fp ? { fp: String(e.fp) } : {}), ...(e.tp ? { tp: String(e.tp) } : {}), ...(typeof e.orth === 'boolean' ? { orth: e.orth } : {}), ...(e.bend && (isFinite(e.bend.x) || isFinite(e.bend.y)) ? { bend: isFinite(e.bend.x) ? { x: +e.bend.x } : { y: +e.bend.y } } : {}) }));
      snap(); S.items = items; S.edges = edges; sel = null; render(); save(); fit();
    } catch { alert('這個檔案不是白板匯出的 JSON。'); }
  });

  // ---------- 元件面板：點一下加到中央，拖曳放到指定位置 ----------
  let pdrag = null;
  root.querySelector('.bd-pal').addEventListener('pointerdown', e => {
    const b = e.target.closest('.bd-pi'); if (!b || e.button > 0) return;
    const en = PALL[+b.dataset.pi]; if (!en) return;
    pdrag = { type: en.type, text: en.text, n: en.n, props: { ...(en.k ? { k: en.k } : {}), ...(en.c ? { c: en.c } : {}), ...(en.w ? { w: en.w } : {}), ...(en.h ? { h: en.h } : {}) }, sx: e.clientX, sy: e.clientY, ghost: null };
  });
  window.addEventListener('pointermove', e => {
    if (!pdrag) return;
    if (!pdrag.ghost && Math.hypot(e.clientX - pdrag.sx, e.clientY - pdrag.sy) > 6) {
      if (e.pointerType === 'touch') return;
      pdrag.ghost = document.createElement('div'); pdrag.ghost.className = 'bd-ghost'; pdrag.ghost.textContent = pdrag.n; document.body.appendChild(pdrag.ghost);
    }
    if (pdrag.ghost) { pdrag.ghost.style.left = e.clientX + 'px'; pdrag.ghost.style.top = e.clientY + 'px'; }
  });
  window.addEventListener('pointerup', e => {
    if (!pdrag) return; const p = pdrag; pdrag = null;
    if (p.ghost) {
      p.ghost.remove(); const r = srect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { const w = toWorld(e.clientX, e.clientY); addItem(p.type, w.x - 20, w.y - 16, p.text, p.props); }
    } else if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) <= 6) addItem(p.type, undefined, undefined, p.text, p.props);
  });
  window.addEventListener('pointercancel', () => { if (pdrag?.ghost) pdrag.ghost.remove(); pdrag = null; });

  // ---------- 畫布操作 ----------
  const pts = new Map(); let drag = null, pinch = null, lastTog = null, lastUp = null;
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.bd-tools,.bd-mini,.bd-ed,.bd-edhint')) return;
    if (editing) closeEdit(true);
    stage.focus({ preventScroll: true });
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { stage.setPointerCapture(e.pointerId); } catch {}
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], r = srect();
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: S.view.z, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, vx: S.view.x, vy: S.view.y };
      if (drag && drag.k === 'move' && drag.moved) { undo.pop(); const it = byId(drag.id); if (it) { it.x = drag.ox; it.y = drag.oy; } render(); }
      drag = null; tmp.setAttribute('d', ''); return;
    }
    const itEl = e.target.closest('.bd-it'), edgeG = e.target.closest('[data-eid]');
    if (e.button === 1 || spaceDown || (!itEl && !edgeG)) {
      if (!itEl && !edgeG && e.button === 0 && !spaceDown) select(null);
      drag = { k: 'pan', sx: e.clientX, sy: e.clientY, ox: S.view.x, oy: S.view.y }; stage.classList.add('panning'); e.preventDefault(); return;
    }
    if (itEl) {
      const it = byId(itEl.dataset.id); if (!it) return;
      const pe = e.target.closest('[data-port]'), hd = e.target.closest('.bd-h');
      const sz = e.target.closest('.bd-sz');
      if (sz) { select({ kind: 'item', id: it.id }); const el = elOf(it.id); drag = { k: 'size', id: it.id, dir: [...sz.classList].find(c => c !== 'bd-sz'), ow: el.offsetWidth - 8, oh: el.offsetHeight - 8, ox: it.x, sx: e.clientX, sy: e.clientY, moved: false }; e.preventDefault(); return; }
      const ep = e.target.closest('.bd-ep');
      if (ep) { select({ kind: 'item', id: it.id }); drag = { k: 'ep', id: it.id, which: ep.getAttribute('data-ep'), sx: e.clientX, sy: e.clientY, moved: false }; e.preventDefault(); return; }
      const rs = e.target.closest('.bd-rs');
      if (rs) { select({ kind: 'item', id: it.id }); drag = { k: 'resize', id: it.id, o: it.w || (it.type === 'layer' ? 720 : 180), v: !!it.v, sx: e.clientX, sy: e.clientY, moved: false }; e.preventDefault(); return; }
      if (pe || hd || mode === 'link' || e.shiftKey) { drag = { k: 'link', from: it.id, fp: pe ? pe.dataset.port : null, sx: e.clientX, sy: e.clientY, far: 0 }; select({ kind: 'item', id: it.id }); e.preventDefault(); return; }
      const wasSel = sel && sel.kind === 'item' && sel.id === it.id;
      select({ kind: 'item', id: it.id });
      let kids = [];
      if (it.type === 'frame') { const fe = elOf(it.id), fw = fe.offsetWidth, fh = fe.offsetHeight;
        kids = S.items.filter(o => o !== it && o.type !== 'frame' || (o.type === 'frame' && o !== it)).filter(o => { const oe = elOf(o.id); if (!oe) return false; const ow = o.type === 'arrow' ? Math.abs(o.dx ?? 200) : oe.offsetWidth, oh = o.type === 'arrow' ? Math.abs(o.dy ?? 0) : oe.offsetHeight, ox = o.type === 'arrow' ? Math.min(o.x, o.x + (o.dx ?? 200)) : o.x, oy = o.type === 'arrow' ? Math.min(o.y, o.y + (o.dy ?? 0)) : o.y;
          return ox >= it.x && oy >= it.y && ox + ow <= it.x + fw && oy + oh <= it.y + fh; }).map(o => ({ o, x: o.x, y: o.y })); }
      drag = { k: 'move', id: it.id, kids, sx: e.clientX, sy: e.clientY, ox: it.x, oy: it.y, moved: false, wasSel, direct: !!e.target.closest('[data-k].pktog'), cell: e.target.closest('[data-k]')?.dataset.k };
      e.preventDefault(); return;
    }
    const eid = edgeG.dataset.eid, ee = S.edges.find(x => x.id === eid); select({ kind: 'edge', id: eid });
    const P = ee && edgePts(ee);
    if (P && P.seg) { const ax = P.seg.axis; drag = { k: 'bend', id: eid, axis: ax, o: P.seg.p[0][ax === 'x' ? 0 : 1], sx: e.clientX, sy: e.clientY, moved: false }; e.preventDefault(); }
    else drag = { k: 'edge', sx: e.clientX, sy: e.clientY };
  });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()], r = srect(), mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
      const z = Math.min(3, Math.max(0.25, pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / (pinch.d || 1)));
      const wx = (pinch.mx - pinch.vx) / pinch.z, wy = (pinch.my - pinch.vy) / pinch.z;
      S.view = { z, x: mx - wx * z, y: my - wy * z }; applyView(); return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (drag.k === 'pan') { S.view.x = drag.ox + dx; S.view.y = drag.oy + dy; applyView(); }
    else if (drag.k === 'size') {
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      if (!drag.moved) { drag.moved = true; snap(); mini.hidden = true; }
      const it = byId(drag.id), z = S.view.z, r5 = v => Math.round(v / 5) * 5, d = drag.dir;
      if (d === 'e' || d === 'se') it.w = Math.max(30, r5(drag.ow + dx / z));
      if (d === 'w') { it.w = Math.max(30, r5(drag.ow - dx / z)); it.x = drag.ox + drag.ow - it.w; }
      if (d === 's' || d === 'se') it.h = Math.max(20, r5(drag.oh + dy / z));
      const el = elOf(it.id); if (el) el.outerHTML = itemHtml(it); drawEdges();
    }
    else if (drag.k === 'ep') {
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      if (!drag.moved) { drag.moved = true; snap(); mini.hidden = true; }
      const it = byId(drag.id), w = toWorld(e.clientX, e.clientY), r5 = v => Math.round(v / 5) * 5;
      const ex = it.x + (it.dx ?? 200), ey = it.y + (it.dy ?? 0);
      let nx, ny, ox, oy;
      if (drag.which === '2') { ox = it.x; oy = it.y; nx = r5(w.x) - ox; ny = r5(w.y) - oy; }
      else { ox = ex; oy = ey; nx = r5(w.x) - ox; ny = r5(w.y) - oy; }
      if (e.shiftKey) { if (Math.abs(nx) > Math.abs(ny)) ny = 0; else nx = 0; }
      else { if (Math.abs(ny) < 8) ny = 0; if (Math.abs(nx) < 8) nx = 0; }
      if (!nx && !ny) nx = 5;
      if (drag.which === '2') { it.dx = nx; it.dy = ny; } else { it.x = ox + nx; it.y = oy + ny; it.dx = -nx; it.dy = -ny; }
      const el = elOf(it.id); if (el) el.outerHTML = itemHtml(it);
    }
    else if (drag.k === 'resize') {
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      if (!drag.moved) { drag.moved = true; snap(); mini.hidden = true; }
      const it = byId(drag.id); it.w = Math.max(it.type === 'layer' ? 120 : 60, Math.round((drag.o + (drag.v ? dy : dx) / S.view.z) / 5) * 5);
      const el = elOf(it.id); if (el) el.outerHTML = itemHtml(it); drawEdges();
    }
    else if (drag.k === 'bend') {
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) { drag.moved = true; snap(); mini.hidden = true; }
      const ee = S.edges.find(x => x.id === drag.id); if (!ee) return;
      ee.bend = Object.assign({}, drag.axis === 'x' ? { x: Math.round((drag.o + dx / S.view.z) / 5) * 5 } : { y: Math.round((drag.o + dy / S.view.z) / 5) * 5 });
      drawEdges();
    }
    else if (drag.k === 'move') {
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) { drag.moved = true; snap(); mini.hidden = true; }
      const it = byId(drag.id); it.x = Math.round((drag.ox + dx / S.view.z) / 5) * 5; it.y = Math.round((drag.oy + dy / S.view.z) / 5) * 5;
      const el = elOf(it.id); el.style.left = it.x + 'px'; el.style.top = it.y + 'px';
      (drag.kids || []).forEach(k => { k.o.x = k.x + (it.x - drag.ox); k.o.y = k.y + (it.y - drag.oy); const ke = elOf(k.o.id); if (ke) { ke.style.left = k.o.x + 'px'; ke.style.top = k.o.y + 'px'; } });
      drawEdges();
    } else if (drag.k === 'link') {
      const g = geom(drag.from), p = portPt(drag.from, drag.fp), w = toWorld(e.clientX, e.clientY);
      drag.far = Math.max(drag.far, Math.hypot(dx, dy));
      tmp.setAttribute('d', `M${p ? p.x : g.cx} ${p ? p.y : g.cy}L${w.x} ${w.y}`);
      itemsEl.querySelectorAll('.tgt').forEach(x => x.classList.remove('tgt'));
      const hit = document.elementFromPoint(e.clientX, e.clientY), t = hit?.closest('.bd-it'), tp = hit?.closest('[data-port]');
      if (tp && tp.dataset.port !== drag.fp) tp.classList.add('tgt'); else if (t && (t.dataset.id !== drag.from || drag.far > 40)) t.classList.add('tgt');
    }
  });
  function endPointer(e) {
    pts.delete(e.pointerId);
    if (pinch) { if (pts.size < 2) { pinch = null; save(); } return; }
    if (!drag) return; const d = drag; drag = null; stage.classList.remove('panning');
    if (e.type === 'pointerup' && d.k !== 'link' && !(d.k === 'move' && d.moved) && Math.hypot(e.clientX - (d.sx ?? e.clientX), e.clientY - (d.sy ?? e.clientY)) < 6) {
      const now = Date.now();
      if (lastUp && now - lastUp.t < 400 && Math.hypot(e.clientX - lastUp.x, e.clientY - lastUp.y) < 8) { lastUp = null; if (d.k === 'move' && (d.wasSel || d.direct) && d.cell !== undefined) return dbl(e.clientX, e.clientY); setTimeout(() => dbl(e.clientX, e.clientY)); return; }
      lastUp = { t: now, x: e.clientX, y: e.clientY };
    } else lastUp = null;
    if (d.k === 'pan') save();
    else if (d.k === 'bend' || d.k === 'resize' || d.k === 'ep' || d.k === 'size') { if (d.moved) { save(); placeMini(); updTools(); } }
    else if (d.k === 'move') {
      if (d.moved) { save(); placeMini(); }
      else if ((d.wasSel || d.direct) && d.cell !== undefined && e.type === 'pointerup') {
        const it = byId(d.id); snap(); const h = new Set((it.hl || []).map(String)); h.has(d.cell) ? h.delete(d.cell) : h.add(d.cell); it.hl = [...h]; lastTog = { id: d.id, cell: d.cell, t: Date.now() }; render(); save();
      }
    } else if (d.k === 'link') {
      tmp.setAttribute('d', ''); itemsEl.querySelectorAll('.tgt').forEach(x => x.classList.remove('tgt'));
      const hit = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY), t = hit && hit.closest('.bd-it');
      if (!t) return;
      const to = t.dataset.id, w = toWorld(e.clientX, e.clientY);
      let tp = hit.closest('[data-port]')?.dataset.port || null;
      if (!tp && d.fp && to !== d.from) tp = nearestPort(to, w.x, w.y);
      const fp = d.fp || null;
      if (to === d.from && !(fp && tp && fp !== tp) && !(!fp && d.far > 40)) return;
      const same = x => (x.from === d.from && x.to === to && (x.fp || null) === fp && (x.tp || null) === tp) || (!fp && !tp && x.from === to && x.to === d.from && !x.fp && !x.tp);
      if (S.edges.some(same)) return;
      snap(); const ne = { id: nid(), from: d.from, to, arr: fp || tp ? 'none' : arrowDef, label: '' }; if (fp) ne.fp = fp; if (tp) ne.tp = tp;
      S.edges.push(ne); sel = { kind: 'edge', id: ne.id }; render(); save();
    }
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  // 自己判斷雙擊（重繪會換掉 DOM，瀏覽器原生 dblclick 不可靠）
  function dbl(cx, cy) {
    const hit = document.elementFromPoint(cx, cy); if (!hit || hit.closest('.bd-tools,.bd-mini,.bd-ed,.bd-edhint')) return;
    const itEl = hit.closest('.bd-it'), edgeG = hit.closest('[data-eid]');
    if (itEl && lastTog && lastTog.id === itEl.dataset.id && Date.now() - lastTog.t < 600) { const it = byId(lastTog.id); const h = new Set(it.hl.map(String)); h.has(lastTog.cell) ? h.delete(lastTog.cell) : h.add(lastTog.cell); it.hl = [...h]; undo.pop(); render(); }
    lastTog = null;
    if (itEl) { select({ kind: 'item', id: itEl.dataset.id }); openEdit(sel); }
    else if (edgeG) { select({ kind: 'edge', id: edgeG.dataset.eid }); openEdit(sel); }
    else if (hit.closest('.bd-stage')) { const w = toWorld(cx, cy), it = addItem('text', w.x, w.y - 10); it.text = ''; render(); openEdit({ kind: 'item', id: it.id }); }
  }
  stage.addEventListener('wheel', e => {
    e.preventDefault(); const r = srect();
    if (e.ctrlKey || e.metaKey) zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0015)));
    else { const k = e.deltaMode ? 30 : 1; S.view.x -= (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k; S.view.y -= (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * k; applyView(); save(); }
  }, { passive: false });

  // ---------- 鍵盤 ----------
  const visible = () => !document.getElementById('v-board')?.hidden && root.offsetParent !== null;
  document.addEventListener('keydown', e => {
    if (!visible() || editing) return;
    const tg = e.target; if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return;
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
    if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); doRedo(); return; }
    if (mod && (k === 'd' || k === 'D')) { e.preventDefault(); dupSel(); return; }
    if (mod) return;
    if (k === ' ') { if (!spaceDown) { spaceDown = true; stage.classList.add('grab'); } e.preventDefault(); return; }
    if (k === 'Delete' || k === 'Backspace') { if (sel) { e.preventDefault(); delSel(); } return; }
    if (k === 'Escape') { select(null); mode = 'sel'; updTools(); return; }
    if (k === 'v' || k === 'V') { mode = 'sel'; updTools(); return; }
    if (k === 'c' || k === 'C') { mode = mode === 'link' ? 'sel' : 'link'; updTools(); return; }
    if ((k === 'Enter' || k === 'F2') && sel) { e.preventDefault(); openEdit(sel); return; }
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (mv && sel && sel.kind === 'item') {
      e.preventDefault(); const it = byId(sel.id), st = e.shiftKey ? 20 : 5; snap(); it.x += mv[0] * st; it.y += mv[1] * st;
      const el = elOf(it.id); el.style.left = it.x + 'px'; el.style.top = it.y + 'px'; drawEdges(); placeMini(); save(); updTools();
    }
  });
  document.addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; stage.classList.remove('grab'); } });
  window.addEventListener('resize', () => { if (visible()) placeMini(); });

  // ---------- 樣式 ----------
  const css = document.createElement('style');
  css.textContent = `
#boardRoot.bd{flex:1;min-height:0;display:grid;grid-template-columns:196px minmax(0,1fr)}
.bd-pal{overflow-y:auto;padding:14px 10px 24px;border-right:1px solid var(--line);background:var(--panel);scrollbar-width:thin}
.bd-pal h3{font-size:.76rem;color:var(--muted);margin:16px 4px 8px;font-weight:600;letter-spacing:.04em}
.bd-pal h3:first-child{margin-top:0}
.bd-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 4px}
.bd-pi{display:flex;flex-direction:column;align-items:center;gap:5px;background:none;border:0;padding:5px 0;color:var(--fg);font:500 .76rem var(--sans);cursor:grab;touch-action:none;border-radius:8px}
.bd-pi:hover{background:var(--well)}
.bd-pi b{display:grid;place-items:center;width:44px;height:34px;border:1.5px solid var(--line);border-radius:8px;background:var(--panel);font:700 12.5px var(--mono);color:var(--fg)}
.bd-pi.note b{background:var(--lit);border-color:var(--lit-line)}
.bd-ghost{position:fixed;z-index:9999;pointer-events:none;transform:translate(-50%,-50%);background:var(--accent);color:var(--accent-ink);font:600 13px var(--sans);padding:6px 12px;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.25)}
.bd-stage{position:relative;overflow:hidden;background-color:var(--bg);background-image:radial-gradient(circle,color-mix(in srgb,var(--muted) 40%,transparent) 1px,transparent 1.4px);touch-action:none;outline:none;user-select:none;-webkit-user-select:none}
.bd-stage.panning,.bd-stage.grab{cursor:grabbing}
.bd-stage.link .bd-it{cursor:crosshair}
.bd-world{position:absolute;left:0;top:0;transform-origin:0 0}
.bd-edges{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none}
.bd-items{position:absolute;left:0;top:0}
.bd-hit{fill:none;stroke:transparent;stroke-width:14;pointer-events:stroke;cursor:pointer}
.bd-ln2{fill:none;stroke:var(--muted);stroke-width:2;pointer-events:none}
.bd-ln2.s{stroke:var(--accent);stroke-width:2.6}
.bd-mk{fill:var(--muted)} .bd-mk.s{fill:var(--accent)}
.bd-tmp{fill:none;stroke:var(--accent);stroke-width:2;stroke-dasharray:6 4}
.bd-el{font:600 13px var(--mono);fill:var(--fg);text-anchor:middle;paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round;pointer-events:none}
.bd-it{position:absolute;width:max-content;--c:var(--accent);padding:4px;border-radius:9px;cursor:move;color:var(--fg);white-space:nowrap}
.bd-it.sel{outline:2px solid var(--accent);outline-offset:1px;background:color-mix(in srgb,var(--accent) 6%,transparent)}
.bd-it.tgt{outline:2px dashed var(--accent);outline-offset:1px}
.bd-it .hl:not(.bd-cell),.bd-it .bd-cell.hl b,.bd-it tr.hl td,.bd-it td.hl{background:var(--lit)!important;border-color:var(--lit-line)}
.bd-empty{color:var(--muted);font:13px var(--mono);padding:6px 8px}
.bd-name{font:600 13px var(--mono);color:var(--c)}
.bd-row{display:flex;align-items:flex-start;gap:10px}.bd-row>.bd-name{line-height:40px}
.bd-col{display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.bd-title{font:700 24px/1.3 var(--sans);padding:2px 6px;white-space:pre-wrap;max-width:760px}
.bd-text{font:15px/1.6 var(--sans);white-space:pre-wrap;max-width:440px;min-width:40px;min-height:1.6em;padding:2px 6px}
.bd-code{margin:0;font:13px/1.55 var(--mono);background:var(--well);border:1px solid var(--line);border-left:3px solid var(--c);border-radius:8px;padding:10px 14px;white-space:pre;min-width:120px}
.bd-note{background:var(--lit);border:1px solid var(--lit-line);width:190px;min-height:110px;padding:12px 14px;box-shadow:0 4px 12px rgba(0,0,0,.12);font:14px/1.55 var(--sans);white-space:pre-wrap;border-radius:4px}
.bd-it.cc .bd-note{background:color-mix(in srgb,var(--c) 20%,var(--panel));border-color:var(--c)}
.bd-cells{display:flex}
.bd-cell{display:flex;flex-direction:column;align-items:center}
.bd-cell b{min-width:42px;height:40px;display:grid;place-items:center;padding:0 8px;border:1.5px solid var(--c);background:var(--panel);font:600 15px var(--mono)}
.bd-cell+.bd-cell b{border-left-width:0}
.bd-cell i{font:11px var(--mono);font-style:normal;color:var(--muted);margin-top:3px}
.bd-ptr{display:flex;flex-direction:column;align-items:center;color:var(--c);font:700 15px var(--mono);padding:0 4px}
.bd-ptr svg{width:16px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.bd-stk{display:flex;flex-direction:column;gap:4px;padding:5px;min-width:70px;border:2.5px solid var(--c);border-top:0;border-radius:0 0 8px 8px}
.bd-sc{position:relative;border:1.5px solid var(--c);background:var(--panel);font:600 15px var(--mono);text-align:center;padding:6px 10px;border-radius:4px}
.bd-sc em{position:absolute;left:100%;top:50%;transform:translateY(-50%);margin-left:12px;font:600 11px var(--mono);font-style:normal;color:var(--c)}
.bd-qw{display:flex;align-items:center;gap:8px}
.bd-qe{font:600 11px/1.3 var(--mono);color:var(--muted);text-align:center}
.bd-q{display:flex;gap:4px;padding:5px 4px;border-top:2.5px solid var(--c);border-bottom:2.5px solid var(--c);min-width:60px;min-height:46px}
.bd-qc{border:1.5px solid var(--c);background:var(--panel);font:600 15px var(--mono);padding:6px 10px;border-radius:4px;min-width:32px;text-align:center}
.bd-set{display:flex;align-items:center;gap:6px;font:600 15px var(--mono)}
.bd-br{font:300 34px/1 var(--mono);color:var(--c)}
.bd-chip{border:1.5px solid var(--c);border-radius:999px;padding:4px 12px;background:var(--panel)}
.bd-tb,.bd-gd{border-collapse:collapse;font:600 14px var(--mono);background:var(--panel)}
.bd-tb th{font:600 11px var(--mono);color:var(--muted);padding:3px 10px;text-align:left;border:1.5px solid var(--c);background:var(--well)}
.bd-tb td{border:1.5px solid var(--c);padding:6px 12px}
.bd-tb td:first-child{color:var(--c)}
.bd-gd{background:none}
.bd-gd th{font:500 11px var(--mono);color:var(--muted);padding:2px 5px}
.bd-gd td{border:1.5px solid var(--c);min-width:36px;height:34px;text-align:center;padding:0 6px;background:var(--panel)}
.bd-var{font:15px/1.7 var(--mono);border:1.5px solid var(--c);border-radius:8px;background:var(--panel);padding:6px 14px;min-width:90px}
.bd-var>div{padding:0 4px;border-radius:4px}
.bd-var .n{color:var(--c);font-weight:600}
.bd-circ{min-width:46px;height:46px;padding:0 10px;border-radius:999px;border:2px solid var(--c);display:grid;place-items:center;background:var(--panel);font:600 15px var(--mono)}
.bd-gn{background:color-mix(in srgb,var(--c) 14%,var(--panel));border-width:2.5px}
.bd-ln{display:flex;border:2px solid var(--c);border-radius:8px;background:var(--panel);font:600 15px var(--mono);overflow:hidden}
.bd-ln span{padding:9px 14px}.bd-ln .nx{padding:9px 8px;border-left:2px solid var(--c);color:var(--c)}
.bd-tools{position:absolute;left:10px;top:10px;right:10px;display:flex;flex-wrap:wrap;gap:6px;pointer-events:none}
.bd-tg{display:flex;pointer-events:auto;background:var(--panel);border:1px solid var(--line);border-radius:9px;box-shadow:0 2px 8px rgba(0,0,0,.08);overflow:hidden}
.bd-tg button,.bd-mini button{background:none;border:0;border-right:1px solid var(--line);color:var(--fg);font:500 .8rem var(--sans);padding:6px 11px;cursor:pointer;white-space:nowrap}
.bd-tg button:last-child,.bd-mini button:last-child{border-right:0}
.bd-tg button:hover:not(:disabled),.bd-mini button:hover{background:var(--well)}
.bd-tg button.on{background:var(--accent);color:var(--accent-ink)}
.bd-tg button:disabled{opacity:.35;cursor:default}
.bd-zl{min-width:54px}
.bd-mini{position:absolute;z-index:4;transform:translate(-50%,-100%);display:flex;background:var(--panel);border:1px solid var(--line);border-radius:9px;box-shadow:0 4px 14px rgba(0,0,0,.14);overflow:hidden}
.bd-mini i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px}
.bd-hint{position:absolute;left:12px;bottom:10px;right:12px;font-size:.74rem;color:var(--muted);pointer-events:none}
.bd-ed{position:absolute;z-index:5;font:14px/1.5 var(--mono);color:var(--fg);background:var(--panel);border:2px solid var(--accent);border-radius:8px;padding:6px 9px;resize:vertical;box-shadow:0 6px 20px rgba(0,0,0,.18);outline:none}
.bd-edhint{position:absolute;z-index:5;font-size:.74rem;color:var(--muted);background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:2px 8px;pointer-events:none;max-width:calc(100% - 16px)}
/* 分頁 */
.bd-tabs{display:flex;gap:4px;margin:0 2px 12px;padding:3px;background:var(--well);border:1px solid var(--line);border-radius:9px}
.bd-tabs button{flex:1;background:none;border:0;border-radius:6px;padding:5px 0;font:600 .8rem var(--sans);color:var(--muted);cursor:pointer}
.bd-tabs button.on{background:var(--panel);color:var(--fg);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.bd-h{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;cursor:crosshair;z-index:3;opacity:0;transition:opacity .12s}
.bd-h::after{content:'';position:absolute;inset:3px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px var(--panel)}
.bd-h.t{left:50%;top:0}.bd-h.b{left:50%;top:100%}.bd-h.l{left:0;top:50%}.bd-h.r{left:100%;top:50%}
.bd-it:hover>.bd-h,.bd-it.sel>.bd-h{opacity:1}
.bd-stage.panning .bd-h{opacity:0}
.bd-tbl{border-collapse:collapse;font:600 14px var(--mono);background:var(--panel)}
.bd-tbl th{border:1.5px solid var(--c);padding:5px 12px;background:color-mix(in srgb,var(--c) 14%,var(--panel));font-weight:700;text-align:center}
.bd-tbl td{border:1.5px solid var(--c);padding:5px 12px;text-align:center;min-width:34px}
.bd-t-mod:not(.cc) .hw-shape polygon{stroke:var(--fg)}
.bd-t-mod:not(.cc) .hw-t{color:var(--fg)}
.bd-t-mod:not(.cc) .hw-p::before,.bd-t-mod:not(.cc) .hw-p.clk::after{background:var(--fg)}
.bd-t-mod:not(.cc) .hw-p.clk::after{background:none;border-left-color:var(--fg)}
.bd-t-mod:not(.cc) .hw-pt::after{border-color:var(--fg)}
.hw.mod{min-width:150px;min-height:70px}
.hw.mod .hw-t{font-size:14px}
.hw-note{font:500 12px/1.45 var(--sans);color:var(--muted);white-space:pre-wrap;max-width:240px;text-align:center}
.bd-bus{position:relative;display:flex;flex-direction:column;align-items:center}
.bd-bus svg{display:block;overflow:visible}
.bd-bus polygon{fill:color-mix(in srgb,var(--c) 16%,var(--panel));stroke:var(--c);stroke-width:2;stroke-linejoin:round}
.bus-t{font:700 14px var(--mono);fill:var(--fg);text-anchor:middle;dominant-baseline:central}
.bus-s{font:500 12px/1.4 var(--mono);color:var(--muted);white-space:pre;text-align:center;margin-top:2px}
.bd-bus.v{flex-direction:row}.bus-s.v{margin:0 0 0 6px;text-align:left}
.bd-rs{position:absolute;left:100%;top:22px;width:12px;height:22px;margin:-11px 0 0 -2px;border-radius:4px;background:var(--panel);border:2px solid var(--accent);cursor:ew-resize;display:none}
.bd-rs.v{left:22px;top:100%;width:22px;height:12px;margin:-2px 0 0 -11px;cursor:ns-resize}
.bd-bus:has(.bus-s.v) .bd-rs.v{top:100%}
.bd-it.sel .bd-rs{display:block}
.bd-sw{display:flex;align-items:center;padding:0 4px;border-right:1px solid var(--line)}
.bd-mini .bd-sw button{border:0;padding:6px 4px}
.bd-sw i{display:block;width:18px;height:18px;border-radius:50%;margin:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
.bd-sw button.on i{box-shadow:0 0 0 2px var(--panel),0 0 0 4px var(--fg)}
.bd-seg{display:flex;border-right:1px solid var(--line)}
.bd-seg button{padding:6px 9px;font-family:var(--mono)}
.bd-seg button.on{background:var(--accent);color:var(--accent-ink)}
.hw-sy{display:block;overflow:visible}
.hw-sy rect{fill:var(--panel);stroke:var(--c);stroke-width:1.6}
.hw-sy path.o{fill:none;stroke:var(--c);stroke-width:1.6}
.hw-sy path.k{fill:none;stroke:var(--c);stroke-width:1.3}
.hw-sy text{font:600 9px var(--mono);fill:var(--muted)}.hw-sy text.r{text-anchor:end}
.hw-cdc{display:flex;align-items:center;gap:8px;font:600 10px var(--mono);color:var(--muted)}
.hw-cdc i{width:2px;height:16px;border-left:2px dashed var(--c)}
.hw.afifo .hw-out .hw-p.clk{padding-left:6px;padding-right:13px}
.hw.afifo .hw-out .hw-p.clk::after{left:auto;right:0;border-left:0;border-right:7px solid var(--c)}
.bd-pi b.cr{padding:2px}.bd-pi b.cr svg{width:32px;height:28px}
.cr-ic{display:flex;flex-direction:column;align-items:center;gap:3px}
.cr-l{font:700 13px var(--sans);color:var(--fg);text-align:center;white-space:nowrap}
.cr-s{font:500 11.5px var(--mono);color:var(--muted);white-space:pre;text-align:center}
.cr-svg{display:block;overflow:visible}
.cr-person .cr-svg{width:64px;height:76px}.cr-person .cr-svg.pp{width:72px;height:83px}
.cr-svg.pp .hair{fill:#6b3e26}.cr-svg.pp .hair.b{fill:#33261c}.cr-svg.pp .skin{fill:#f7d4b8}.cr-svg.pp .neck{fill:#e9b996}
.cr-svg.pp .collar{fill:#fff;opacity:.9}.cr-svg.pp .ey{fill:#2a1d16}.cr-svg.pp .gl{fill:#fff}
.cr-svg.pp .brow{fill:none;stroke:#5a3a26;stroke-width:1.4;stroke-linecap:round}.cr-svg.pp .brow.b{stroke:#33261c;stroke-width:1.8}
.cr-svg.pp .blush{fill:#f08a8a;opacity:.45}.cr-svg.pp .lip{fill:none;stroke:#b5534b;stroke-width:1.6;stroke-linecap:round}
.cr-svg.hk{width:86px;height:86px;filter:drop-shadow(0 0 6px rgba(34,197,94,.35))}
.cr-person .cr-svg.hk{width:86px;height:86px}
.cr-svg.hk .aura{fill:rgba(34,197,94,.09)}
.cr-svg.hk .hoodie{fill:url(#hkBody);stroke:#22c55e;stroke-width:1;stroke-opacity:.3}
.cr-svg.hk .hood{fill:url(#hkHood);stroke:#22c55e;stroke-width:1.1;stroke-opacity:.45}
.cr-svg.hk .hseam{fill:none;stroke:#000;stroke-opacity:.45;stroke-width:1;stroke-linecap:round}
.cr-svg.hk .rim{fill:#2a3542;stroke:#0a0e13;stroke-width:1}
.cr-svg.hk .void{fill:url(#hkVoid)}
.cr-svg.hk .fold{fill:none;stroke:#000;stroke-opacity:.5;stroke-width:1.3;stroke-linecap:round}
.cr-svg.hk .eyeg{fill:#4ade80;filter:drop-shadow(0 0 3px #22c55e) drop-shadow(0 0 7px #22c55e)}
.cr-svg.hk .scan{stroke:#22c55e;stroke-width:.8;stroke-opacity:.55;stroke-dasharray:2 2}
.cr-svg.hk .string{fill:none;stroke:#9ca3af;stroke-width:1.2;stroke-linecap:round}.cr-svg.hk .tip{fill:#cbd5e1}
.cr-svg.hk .sleeve{fill:#121922;stroke:#22c55e;stroke-width:.8;stroke-opacity:.25}
.cr-svg.hk .cuff{stroke:#000;stroke-opacity:.5;stroke-width:1.2}
.cr-svg.hk .glow{fill:#22c55e;opacity:.25;filter:blur(3px)}
.cr-svg.hk .lid{fill:#1b2430;stroke:#374151;stroke-width:1}
.cr-svg.hk .lid-e{stroke:#4ade80;stroke-width:1.3;filter:drop-shadow(0 0 3px #22c55e)}
.cr-svg.hk .logo{font:700 8px var(--mono);fill:#4ade80;text-anchor:middle;opacity:.9}
.cr-svg.hk .bin{font:700 7px var(--mono);fill:#22c55e;opacity:.55}
.bd-t-person .cr-svg.hk + .cr-l{color:#16a34a;font-family:var(--mono);letter-spacing:.06em}
.hw.pka{min-width:170px}
.pk-subs{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.pk-sub{display:flex;align-items:center;gap:6px;font:700 12px var(--mono);padding:6px 12px;border-radius:6px;border:1.5px solid var(--line);background:var(--well);color:var(--muted);opacity:.55;cursor:pointer;transition:all .15s}
.pk-sub i{width:7px;height:7px;border-radius:50%;background:var(--muted)}
.pk-sub.on{opacity:1;color:var(--fg);border-color:var(--c);background:color-mix(in srgb,var(--c) 18%,var(--panel));box-shadow:0 0 0 3px color-mix(in srgb,var(--c) 18%,transparent),0 0 14px color-mix(in srgb,var(--c) 45%,transparent)}
.pk-sub.on i{background:#22c55e;box-shadow:0 0 6px #22c55e}
.bd-it .pk-sub.hl{background:color-mix(in srgb,var(--c) 18%,var(--panel))!important}
.cr-svg.pp .lens{fill:rgba(255,255,255,.25);stroke:#2b2f36;stroke-width:1.6}.cr-svg.pp .frame{stroke:#2b2f36;stroke-width:1.6;stroke-linecap:round}
.bd-blank{min-width:120px;min-height:56px;padding:14px 22px;display:grid;place-items:center;background:var(--panel);border:2px solid var(--fg);border-radius:4px;font:700 15px/1.4 var(--sans);white-space:pre-wrap;text-align:center}
.bd-it.cc .bd-blank{border-color:var(--c)}
.bd-it.bd-t-arrow{padding:0;width:0;height:0}
.bd-it.bd-t-arrow.sel{outline:0;background:none}
.bd-aw{position:absolute;overflow:visible;pointer-events:none}
.bd-aw .aw-hit{stroke:transparent;stroke-width:16;pointer-events:stroke;cursor:move}
.bd-aw .aw-l{fill:none;stroke:var(--c);stroke-width:2.5;stroke-linecap:round}
.bd-aw .aw-h{fill:var(--c)}
.bd-aw .aw-t{font:600 14px var(--sans);fill:var(--fg);text-anchor:middle;dominant-baseline:central;paint-order:stroke;stroke:var(--bg);stroke-width:4px}
.bd-ep{fill:var(--panel);stroke:var(--accent);stroke-width:2;pointer-events:all;cursor:crosshair;display:none}
.bd-it.sel .bd-ep{display:block}
.bd-it.sel .aw-l{stroke-width:3}
.bd-layer{position:relative;display:flex;flex-direction:column;gap:64px;padding:4px 0}
.ly-t,.ly-b{font:italic 400 32px/1.15 Georgia,"Palatino Linotype","Book Antiqua",Palatino,"Times New Roman",serif;color:var(--fg);white-space:pre;padding-left:14px;letter-spacing:.02em}
.ly-t{color:color-mix(in srgb,var(--fg) 88%,var(--accent))}
.ly-line{display:block;height:0;border-top:2.5px dashed color-mix(in srgb,var(--c) 75%,transparent)}
.bd-rs.ly{top:50%;left:100%}
.bd-it.bd-t-frame{pointer-events:none;padding:0}
.bd-it.bd-t-frame.sel{outline:0;background:none}
.bd-frame{position:relative;width:520px;min-height:320px;border:2px dashed color-mix(in srgb,var(--c) 75%,transparent);border-radius:14px;background:color-mix(in srgb,var(--c) 3%,transparent);box-sizing:border-box}
.bd-it.sel .bd-frame{border-style:solid;border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 15%,transparent)}
.fr-l{position:absolute;left:14px;top:-15px;pointer-events:auto;cursor:move;display:flex;align-items:baseline;gap:8px;padding:4px 12px;border-radius:8px;background:var(--panel);border:2px solid color-mix(in srgb,var(--c) 75%,transparent);font:italic 600 15px var(--sans);color:var(--fg);white-space:nowrap}
.fr-l small{font:500 11.5px var(--sans);font-style:normal;color:var(--muted)}
.fr-e{position:absolute;pointer-events:auto;cursor:move}
.fr-e.t{left:0;right:0;top:-6px;height:12px}.fr-e.b{left:0;right:0;bottom:-6px;height:12px}.fr-e.l{top:0;bottom:0;left:-6px;width:12px}.fr-e.r{top:0;bottom:0;right:-6px;width:12px}
.bd-t-frame>.bd-sz{pointer-events:auto}
.bd-it.bd-t-frame.sel>.bd-sz.e,.bd-it.bd-t-frame.sel>.bd-sz.w,.bd-it.bd-t-frame.sel>.bd-sz.s{z-index:3}
.br-x{display:flex;align-items:center;gap:6px;font:700 13px var(--mono);color:var(--fg)}.br-x svg{width:40px;height:12px;fill:none;stroke:var(--c);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.hw.brg{min-width:200px}
/* 自由改大小 */
.bd-sz{position:absolute;z-index:2;display:none}
.bd-it.sel>.bd-sz{display:block}
.bd-sz.e{top:0;bottom:0;right:-5px;width:10px;cursor:ew-resize}
.bd-sz.w{top:0;bottom:0;left:-5px;width:10px;cursor:ew-resize}
.bd-sz.s{left:0;right:0;bottom:-5px;height:10px;cursor:ns-resize}
.bd-sz.se{right:-6px;bottom:-6px;width:12px;height:12px;cursor:nwse-resize;z-index:4;background:var(--panel);border:2px solid var(--accent);border-radius:2px}
.bd-it.sel>.bd-sz.e::after,.bd-it.sel>.bd-sz.w::after{content:'';position:absolute;left:3px;top:50%;width:4px;height:22px;margin-top:-26px;border-radius:2px;background:var(--accent);opacity:.55}
.bd-it.sel>.bd-sz.s::after{content:'';position:absolute;top:3px;left:50%;height:4px;width:22px;margin-left:-30px;border-radius:2px;background:var(--accent);opacity:.55}
.bd-it.szw{width:var(--w)}
.bd-it.szw>:first-child{width:100%;max-width:none;box-sizing:border-box}
.bd-it.szw>.hw{width:calc(100% - 32px)}
.bd-it.szh>:first-child{min-height:var(--h);box-sizing:border-box}
.bd-it.szh>.hw{min-height:calc(var(--h) - 16px)}
.bd-it.szh>.hw.hasb{min-height:calc(var(--h) - 16px)}
.bd-it.szw .bd-title,.bd-it.szw .bd-text,.bd-it.szw .bd-note{white-space:pre-wrap}
.bd-it.szw .cr-person .cr-svg,.bd-it.szw .cr-key .cr-svg,.bd-it.szw .cr-server .cr-svg{width:100%;height:auto}
.bd-it.szw .cr-paper{width:100%}.bd-it.szh .cr-paper{height:calc(var(--h) - 24px)}
.bd-it.szh .bd-note,.bd-it.szh .bd-blank,.bd-it.szh .bd-dram,.bd-it.szh .bd-var,.bd-it.szh .bd-code{min-height:var(--h)}
.bd-it.szw .bd-circ{width:100%}.bd-it.szh .bd-circ{height:var(--h)}
.bd-it.szw .bd-cells{width:100%}.bd-it.szw .bd-cell{flex:1}.bd-it.szw .bd-cell b{width:100%;box-sizing:border-box}
.bd-it.szw .bd-row{width:100%}.bd-it.szw .bd-row>.bd-cells,.bd-it.szw .bd-row>.bd-set{flex:1}
.bd-it.szw .bd-tb,.bd-it.szw .bd-gd,.bd-it.szw .bd-tbl{width:100%}
.bd-it.szw .bd-col{width:100%}.bd-it.szw .bd-col>.bd-tb,.bd-it.szw .bd-col>.bd-gd,.bd-it.szw .bd-col>.bd-stk,.bd-it.szw .bd-col>.bd-qw{width:100%}
.bd-it.szw .bd-qw .bd-q{flex:1}.bd-it.szw .bd-q .bd-qc{flex:1}
.bd-strc .bd-cell b{min-width:34px;font-size:16px}.bd-strc s{text-decoration:none;color:var(--muted)}
.bd-dram{display:flex;flex-direction:column;width:430px;border:2px solid var(--c);border-radius:6px;background:var(--panel);overflow:hidden}
.dm-h{font:700 15px var(--mono);text-align:center;padding:7px;background:color-mix(in srgb,var(--c) 14%,var(--panel));border-bottom:2px solid var(--c);letter-spacing:.06em}
.dm-body{flex:1;display:flex;flex-direction:column}.dm-r{flex:1;display:grid;grid-template-columns:96px 1fr auto;align-items:center;gap:10px;min-height:58px;padding:6px 10px 6px 0;border-bottom:1px solid color-mix(in srgb,var(--rc) 45%,var(--panel));background:color-mix(in srgb,var(--rc) 13%,var(--panel));border-left:6px solid var(--rc)}
.dm-r:last-child{border-bottom:0}
.dm-a{display:flex;flex-direction:column;justify-content:space-between;align-self:stretch;padding-left:8px;font:600 11.5px var(--mono);color:var(--muted)}
.dm-a b{font-weight:600}
.dm-c{font:500 13.5px/1.45 var(--sans);color:var(--fg);white-space:normal}
.dm-t{font:700 11px var(--sans);color:#fff;background:var(--rc);border-radius:999px;padding:3px 9px;white-space:nowrap}
.bd-it .dm-r.hl{background:var(--lit)!important}
.cr-svg .body{fill:var(--c)}.cr-svg .skin{fill:#f2c9a0}.cr-svg .hair{fill:#5b3a24}
.cr-svg .dot{fill:#2b2118}.cr-svg .mouth{fill:none;stroke:#2b2118;stroke-width:1.4;stroke-linecap:round}
.cr-svg .hood{fill:#2b2f36}.cr-svg .hbody{fill:#15181d}.cr-svg .face{fill:#0b0d10}.cr-svg .eye{stroke:#22c55e;stroke-width:2.6;stroke-linecap:round}.cr-svg .smirk{fill:none;stroke:#22c55e;stroke-width:1.4;stroke-linecap:round}
.cr-person .cr-svg .body{fill:var(--c)}
.cr-key .cr-svg{width:84px;height:40px}
.cr-svg .kb{fill:var(--c);stroke:color-mix(in srgb,var(--c) 70%,#000);stroke-width:1.5}.cr-svg .kh{fill:var(--panel)}.cr-svg .kx{stroke:var(--panel);stroke-width:2}
.cr-svg .pg{fill:var(--panel);stroke:var(--c);stroke-width:2}.cr-svg .fd{fill:color-mix(in srgb,var(--c) 18%,var(--panel));stroke:var(--c);stroke-width:2;stroke-linejoin:round}
.cr-svg .ln{stroke:var(--muted);stroke-width:2}.cr-svg .lk{fill:var(--c)}.cr-svg .lks{fill:none;stroke:var(--c);stroke-width:2.2}
.cr-paper{position:relative;width:120px;height:150px}
.cr-paper svg{position:absolute;inset:0;width:100%;height:100%}
.cr-paper .pg{fill:var(--panel);stroke:var(--c);stroke-width:2;vector-effect:non-scaling-stroke}
.cr-paper .fd{fill:color-mix(in srgb,var(--c) 18%,var(--panel));stroke:var(--c);stroke-width:2;vector-effect:non-scaling-stroke}
.cr-paper pre{position:relative;margin:0;padding:28px 10px 8px;font:13px/1.5 var(--sans);white-space:pre-wrap;word-break:break-all;color:var(--fg);max-height:150px;overflow:hidden}
.cr-paper.ci pre{font:600 12px/1.55 var(--mono);color:var(--c);letter-spacing:.04em}
.cr-paper svg.cr-sig{position:absolute;inset:auto;left:0;bottom:8px;width:100%;height:40px;overflow:visible}
.cr-paper.sg pre{font-size:11px;max-height:100px;padding-bottom:0}
.cr-sig .sq,.cr-svg .sq{fill:none;stroke:var(--fg);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.cr-sig .ln{stroke:var(--muted);stroke-width:1;stroke-dasharray:2 2}
.cr-sig .seal,.cr-svg .seal{fill:var(--c)}.cr-sig .seal2{fill:none;stroke:#fff;stroke-width:1;stroke-dasharray:1.5 1.5;opacity:.8}
.cr-sig .ck,.cr-svg .ck{fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.cr-sig .rb{fill:var(--c);opacity:.85}
.cr-lock{position:absolute;right:8px;bottom:8px;width:20px;height:22px}.cr-lock svg{width:20px;height:22px}
.cr-server .cr-svg{width:64px;height:118px}
.cr-svg .rack{fill:#2b2f36;stroke:var(--c);stroke-width:2}.cr-svg .u{fill:#3d434d;stroke:#1d2026}.cr-svg .led{fill:#22c55e}.cr-svg .led.a{fill:#f59e0b}.cr-svg .vent{stroke:#6b7280;stroke-width:1}.cr-svg .ft{stroke:#2b2f36;stroke-width:3}
.cr-math{font:italic 20px/1.6 "Cambria Math","STIX Two Math","Times New Roman",serif;color:var(--fg);white-space:nowrap;padding:4px 10px;border-left:3px solid var(--c)}
.cr-math sup,.cr-math sub,.cr-n sup,.cr-n sub,.cr-s sup,.cr-s sub{font-size:.68em}
.cr-math .up,.cr-n .up{font-style:normal}
.hw.cr .hw-t{font-size:14px}
.cr-n{font:italic 14px/1.5 "Cambria Math","Times New Roman",serif;color:var(--fg)}
.cr-noise{width:80px;height:18px}.cr-noise path{fill:none;stroke:var(--c);stroke-width:1.5;stroke-linejoin:round}
.cr-tag{font:700 10px var(--mono);letter-spacing:.12em;color:var(--panel);background:var(--c);border-radius:4px;padding:1px 6px}
.hw.ms{min-width:120px;min-height:60px}
.bd-tabs button{font-size:.76rem}
.bd-pi b.sm{font-size:10px;letter-spacing:-.02em}
.bd-pi b.g svg{width:40px;height:24px}
.bd-pi b.g svg path,.bd-pi b.g svg circle{fill:none;stroke:var(--fg);stroke-width:2.4}
/* 硬體元件 */
.hw-gate{position:relative}
.hw-gs{display:block;overflow:visible}
.hw-gs path,.hw-gs circle{fill:var(--panel);stroke:var(--c);stroke-width:2;stroke-linejoin:round}
.hw-gs path.o{fill:none}
.hw-gl{position:absolute;left:0;right:0;top:100%;text-align:center;font:600 10px var(--mono);color:var(--muted);margin-top:1px}
.bd-it.bd-t-gate{padding-bottom:16px}
.hw-pt{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;cursor:crosshair;z-index:2}
.hw-pt::after{content:'';position:absolute;inset:3.5px;border-radius:50%;background:var(--panel);border:1.5px solid var(--c)}
.hw-pt:hover::after,.hw-pt.tgt::after{background:var(--c);inset:2px}
.hw{position:relative;margin:0 16px;padding:8px 0;min-width:92px;display:flex;flex-direction:column}
.hw.hasb{padding-bottom:0;margin-bottom:16px}
.hw.tall{min-height:86px}
.hw-shape{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.hw-shape polygon{fill:var(--panel);stroke:var(--c);stroke-width:2;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.hw-cols{position:relative;display:flex;align-items:stretch;justify-content:space-between;gap:6px;flex:1}
.hw-in,.hw-out{display:flex;flex-direction:column;justify-content:space-around;gap:4px}
.hw-out{align-items:flex-end}
.hw-c{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:2px 4px;text-align:center}
.hw-t{font:700 13px var(--mono);color:var(--c)}
.hw-v{font:600 13px/1.4 var(--mono);white-space:pre;color:var(--fg)}
.hw-p{position:relative;font:600 11px/16px var(--mono);color:var(--muted);padding:0 6px;min-height:16px;white-space:nowrap}
.hw-p::before{content:'';position:absolute;top:50%;height:2px;width:16px;margin-top:-1px;background:var(--c)}
.hw-p.l::before{right:100%}.hw-p.r::before{left:100%}
.hw-p.l .hw-pt{left:-16px;top:50%}.hw-p.r .hw-pt{left:calc(100% + 16px);top:50%}
.hw-p.clk{padding-left:13px}
.hw-p.clk::after{content:'';position:absolute;left:0;top:50%;margin-top:-5px;border:5px solid transparent;border-left:7px solid var(--c);border-right:0}
.hw-bot{position:relative;display:flex;justify-content:center;gap:16px;padding-top:4px}
.hw-p.b::before{top:100%;left:50%;width:2px;height:16px;margin:0 0 0 -1px}
.hw-p.b .hw-pt{left:50%;top:calc(100% + 16px)}
.hw.io{min-width:64px;padding:6px 0}
.hw.io .hw-c{padding:0 14px 0 8px}
.hw.io .hw-t{color:var(--fg)}
.bd-t-pout .hw.io .hw-c{padding:0 8px 0 14px}
.hw-mem{border-collapse:collapse;font:600 12px var(--mono)}
.hw-mem td{border:1px solid var(--line);padding:2px 8px;background:var(--panel)}
.hw-mem td:first-child{color:var(--muted)}
.hw-fifo{display:flex;gap:3px}
.hw-fifo span{min-width:28px;height:28px;display:grid;place-items:center;border:1.5px solid var(--c);border-radius:4px;font:600 13px var(--mono);background:var(--panel);padding:0 4px}
.hw-fifo span.e{border-style:dashed;opacity:.55}
.hw-fl{font:500 10px var(--mono);color:var(--muted)}
.bd-st{border-width:2.5px;box-shadow:0 0 0 3px var(--panel),0 0 0 4.5px color-mix(in srgb,var(--c) 45%,transparent);min-width:64px;height:auto;min-height:64px;padding:6px 12px}
.bd-st div{display:flex;flex-direction:column;align-items:center;line-height:1.3}
.bd-st b{font:700 14px var(--mono)}.bd-st span{font:500 11px var(--mono);color:var(--muted)}
.bd-ln2{stroke-linejoin:round}
g.mv-y .bd-hit{cursor:ns-resize}g.mv-x .bd-hit{cursor:ew-resize}
.bd-bh{fill:var(--panel);stroke:var(--accent);stroke-width:2;pointer-events:all;cursor:ns-resize}.bd-bh.v{cursor:ew-resize}
.bd-wave{display:block;background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow:visible}
.bd-wave .wcol{fill:transparent;cursor:pointer}.bd-wave .wcol.hl{fill:var(--lit);opacity:.85}
.bd-wave .wn{font:500 9.5px var(--mono);fill:var(--muted);text-anchor:middle}
.bd-wave .wl{font:600 12px var(--mono);fill:var(--fg);text-anchor:end}
.bd-wave .wg{stroke:var(--line);stroke-width:1;stroke-dasharray:2 3}
.bd-wave .wd{fill:none;stroke:var(--c);stroke-width:1.8;stroke-linejoin:round}
.bd-wave .wz{fill:none;stroke:#e08a00;stroke-width:1.8}
.bd-wave .wx,.bd-wave .wb.x{fill:color-mix(in srgb,var(--err) 18%,transparent);stroke:var(--err);stroke-width:1}
.bd-wave .wb{fill:var(--panel);stroke:var(--c);stroke-width:1.6}
.bd-wave .wt{font:600 11px var(--mono);fill:var(--fg);text-anchor:middle}
@media (max-width:800px){
  #boardRoot.bd{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}
  .bd-pal{display:flex;gap:2px;overflow-x:auto;overflow-y:hidden;border-right:0;border-bottom:1px solid var(--line);padding:6px}
  .bd-pal h3{display:none}.bd-grid,.bd-pg{display:contents}.bd-pg[hidden]{display:none}
  .bd-tabs{flex-direction:column;margin:0 4px 0 0;flex:0 0 auto}.bd-tabs button{padding:4px 8px}
  .bd-pi{flex:0 0 58px;touch-action:pan-x}
  .bd-hint{display:none}
}`;
  document.head.appendChild(css);
  root.classList.add('bd');
  render(); applyView();
  try { document.fonts.ready.then(() => drawEdges()); } catch {}
  document.addEventListener('viewchange', e => { if (e.detail === 'board') requestAnimationFrame(() => { drawEdges(); placeMini(); }); });
  if (!sget(KEY, null)) save();
})();
