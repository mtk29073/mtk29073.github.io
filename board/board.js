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
  const GATES = ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR', 'BUF'];
  const PAL = {
    sw: [['文字', ['title', 'text', 'code', 'note']], ['線性', ['array', 'ptr', 'stack', 'queue']], ['查表', ['dict', 'set', 'grid', 'var']], ['節點', ['tree', 'list', 'graph']], ['表格', ['table']]]
      .map(([g, ks]) => [g, ks.map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))]),
    hw: [['模組與匯流排', ['mod', 'bus'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))], ['邏輯閘', GATES.map(g => ({ type: 'gate', text: g, n: g, gate: g }))],
      ['時序電路', ['dff', 'latch', 'reg', 'cnt', 'state', 'wave'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))],
      ['CDC 跨時脈', ['sync', 'afifo'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))],
      ['組合電路', ['mux', 'demux', 'dec', 'adder', 'alu', 'cmp'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))],
      ['記憶體與 IO', ['sram', 'rom', 'fifo', 'pin', 'pout'].map(k => ({ type: k, n: T[k].n, ic: T[k].ic }))]],
  };
  const PALL = [...PAL.sw.flatMap(g => g[1]), ...PAL.hw.flatMap(g => g[1])];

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
  const palIcon = en => en.gate ? `<b class="g">${gateSvg(en.gate, 2).svg}</b>` : `<b class="${en.ic.length > 2 ? 'sm' : ''}">${esc(en.ic)}</b>`;
  const palGroups = k => PAL[k].map(([g, es]) => `<h3>${g}</h3><div class="bd-grid">${es.map(en => `<button type="button" class="bd-pi ${en.type}" data-pi="${PALL.indexOf(en)}" title="點一下加到畫面中央，或拖曳到想要的位置">${palIcon(en)}<span>${esc(en.n)}</span></button>`).join('')}</div>`).join('');
  let palTab = sget('hexlab-board-tab', 'sw') === 'hw' ? 'hw' : 'sw';
  const pal = `<div class="bd-tabs"><button type="button" data-tab="sw">軟體</button><button type="button" data-tab="hw">硬體</button></div><div class="bd-pg" data-pg="sw">${palGroups('sw')}</div><div class="bd-pg" data-pg="hw">${palGroups('hw')}</div>`;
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
  function hwBlock(type, t, hl) {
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
      case 'pin': return blk({ title: head || 'in', outs: [{ n: 'out', label: '' }], shape: 'pin', cls: 'io' });
      case 'pout': return blk({ title: head || 'out', ins: [{ n: 'in', label: '' }], shape: 'pout', cls: 'io' });
    }
    return esc(t);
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
      case 'gate': { const m = String(t).trim().toUpperCase().match(/^([A-Z]+)\s*(\d*)\s*(.*)$/) || [], k = GATES.includes(m[1]) ? m[1] : 'AND', g = gateSvg(k, +m[2] || 2);
        return `<div class="hw-gate" style="width:${g.w}px;height:${g.h}px">${g.svg}${g.ports.map(p => `<i class="hw-pt" data-port="${p.id}" style="left:${p.x}px;top:${p.y}px"></i>`).join('')}<span class="hw-gl">${esc(String(t).trim() || k)}</span></div>`; }
      default: if (T[it.type]?.hw) return hwBlock(it.type, t, hl);
    }
    return esc(t);
  }
  const HANDLES = '<i class="bd-h t"></i><i class="bd-h r"></i><i class="bd-h b"></i><i class="bd-h l"></i>';
  const itemHtml = it => `<div class="bd-it bd-t-${it.type}${it.c ? ' cc' : ''}${sel && sel.kind === 'item' && sel.id === it.id ? ' sel' : ''}" data-id="${it.id}" style="left:${it.x}px;top:${it.y}px;--c:${COLORS[it.c || 0]}">${body(it)}${T[it.type]?.hw || it.type === 'bus' ? '' : HANDLES}</div>`;

  function render() {
    itemsEl.innerHTML = S.items.map(itemHtml).join('');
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
      if (miniColor) mini.innerHTML = `<span class="bd-sw">${COLORS.map((c, i) => `<button type="button" data-m="c:${i}" title="${CNAMES[i]}" class="${(it.c || 0) === i ? 'on' : ''}"><i style="background:${c}"></i></button>`).join('')}</span><button type="button" data-m="cback">完成</button>`;
      else mini.innerHTML = `${it.type === 'gate' ? '<button type="button" data-m="gate">換閘</button>' : ''}${it.type === 'bus' ? `<button type="button" data-m="rot">轉向</button><span class="bd-seg">${[['both', '↔'], ['end', '→'], ['start', '←']].map(([k, ic]) => `<button type="button" data-m="bar:${k}" class="${(it.ar || 'both') === k ? 'on' : ''}">${ic}</button>`).join('')}</span>` : ''}<button type="button" data-m="edit">編輯</button><button type="button" data-m="color"><i style="background:${COLORS[it.c || 0]}"></i>顏色 ▾</button><button type="button" data-m="dup">複製</button><button type="button" data-m="del">刪除</button>`;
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
    S.items.forEach(it => { const el = elOf(it.id); x0 = Math.min(x0, it.x); y0 = Math.min(y0, it.y); x1 = Math.max(x1, it.x + (el?.offsetWidth || 60)); y1 = Math.max(y1, it.y + (el?.offsetHeight || 40)); });
    const W = stage.clientWidth, H = stage.clientHeight, pad = 60, top = 60;
    const z = Math.min(1.2, Math.max(0.25, Math.min((W - pad * 2) / (x1 - x0 || 1), (H - top - pad) / (y1 - y0 || 1))));
    S.view = { z, x: (W - (x1 - x0) * z) / 2 - x0 * z, y: top + (H - top - (y1 - y0) * z) / 2 - y0 * z };
    applyView(); save();
  }

  // ---------- 新增 / 刪除 ----------
  let addN = 0;
  function addItem(type, x, y, text) {
    if (x === undefined) { const W = stage.clientWidth, H = stage.clientHeight, o = (addN++ % 6) * 24; ({ x, y } = { x: (W / 2 - S.view.x) / S.view.z - 60 + o, y: (H / 2 - S.view.y) / S.view.z - 30 + o }); }
    snap();
    const it = { id: nid(), type, x: Math.round(x / 5) * 5, y: Math.round(y / 5) * 5, text: text ?? T[type].def, c: 0, hl: [] };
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
    if (m.startsWith('c:')) { const it = byId(sel.id); it.c = +m.slice(2) % COLORS.length; }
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
      const items = o.items.filter(i => i && T[i.type] && isFinite(i.x) && isFinite(i.y)).map(i => ({ id: String(i.id || nid()), type: i.type, x: +i.x, y: +i.y, text: String(i.text ?? ''), c: (+i.c || 0) % COLORS.length, hl: Array.isArray(i.hl) ? i.hl.map(String) : [], ...(isFinite(i.w) ? { w: +i.w } : {}), ...(i.v ? { v: true } : {}), ...(['both', 'end', 'start'].includes(i.ar) ? { ar: i.ar } : {}) }));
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
    pdrag = { type: en.type, text: en.text, n: en.n, sx: e.clientX, sy: e.clientY, ghost: null };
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
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { const w = toWorld(e.clientX, e.clientY); addItem(p.type, w.x - 20, w.y - 16, p.text); }
    } else if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) <= 6) addItem(p.type, undefined, undefined, p.text);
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
      const rs = e.target.closest('.bd-rs');
      if (rs) { select({ kind: 'item', id: it.id }); drag = { k: 'resize', id: it.id, o: it.w || 180, v: !!it.v, sx: e.clientX, sy: e.clientY, moved: false }; e.preventDefault(); return; }
      if (pe || hd || mode === 'link' || e.shiftKey) { drag = { k: 'link', from: it.id, fp: pe ? pe.dataset.port : null, sx: e.clientX, sy: e.clientY, far: 0 }; select({ kind: 'item', id: it.id }); e.preventDefault(); return; }
      const wasSel = sel && sel.kind === 'item' && sel.id === it.id;
      select({ kind: 'item', id: it.id });
      drag = { k: 'move', id: it.id, sx: e.clientX, sy: e.clientY, ox: it.x, oy: it.y, moved: false, wasSel, cell: e.target.closest('[data-k]')?.dataset.k };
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
    else if (drag.k === 'resize') {
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      if (!drag.moved) { drag.moved = true; snap(); mini.hidden = true; }
      const it = byId(drag.id); it.w = Math.max(60, Math.round((drag.o + (drag.v ? dy : dx) / S.view.z) / 5) * 5);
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
      const el = elOf(it.id); el.style.left = it.x + 'px'; el.style.top = it.y + 'px'; drawEdges();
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
      if (lastUp && now - lastUp.t < 400 && Math.hypot(e.clientX - lastUp.x, e.clientY - lastUp.y) < 8) { lastUp = null; if (d.k === 'move' && d.wasSel && d.cell !== undefined) return dbl(e.clientX, e.clientY); setTimeout(() => dbl(e.clientX, e.clientY)); return; }
      lastUp = { t: now, x: e.clientX, y: e.clientY };
    } else lastUp = null;
    if (d.k === 'pan') save();
    else if (d.k === 'bend' || d.k === 'resize') { if (d.moved) { save(); placeMini(); updTools(); } }
    else if (d.k === 'move') {
      if (d.moved) { save(); placeMini(); }
      else if (d.wasSel && d.cell !== undefined && e.type === 'pointerup') {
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
.hw{position:relative;margin:0 16px;padding:8px 0;min-width:92px}
.hw.hasb{padding-bottom:0;margin-bottom:16px}
.hw.tall{min-height:86px}
.hw-shape{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.hw-shape polygon{fill:var(--panel);stroke:var(--c);stroke-width:2;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.hw-cols{position:relative;display:flex;align-items:stretch;justify-content:space-between;gap:6px}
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
