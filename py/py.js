// ================= Python 從 0 到 OOP：基礎篇 =================
// L(章節, id, 標題, 講解, 範例程式[[標題, 程式]], 練習[[題目, 解答程式]])
(() => {
  const PY = window.PY = window.PY || {};
  const T = PY.LESSONS = PY.LESSONS || [];
  const L = (sec, id, title, h, code = [], ex = []) => T.push({ sec, id, title, h, code, ex });

  L('base', 'intro', 'Python 是什麼？環境與第一支程式', String.raw`
= Python 是**直譯式、動態型別**的高階語言，語法簡潔、函式庫豐富。在數位 IC 工作中常用來**寫自動化腳本、解析報告（timing / power / coverage）、產生測試向量、寫參考模型（golden model）、處理資料與畫圖**。

## 安裝與執行方式
- 安裝：到 python.org 下載 Python 3（建議 3.10 以上），Linux 工作站通常已內建 «python3»。
- **互動模式（REPL）**：在終端機輸入 «python3»，一行一行執行，適合試小東西。
- **執行檔案**：把程式存成 «hello.py»，執行 «python3 hello.py»。
- 編輯器：VS Code（裝 Python 擴充套件）、PyCharm，或你熟悉的 gvim。
- **本頁的程式可以直接按「▶ 執行」在瀏覽器中跑**（使用 Pyodide，第一次執行需要下載約 10 MB，之後會快取）。

## Python 的幾個特色
- **用縮排表示程式區塊**（通常 4 個空白），不用大括號；縮排錯誤會直接報錯。
- 一行一個敘述，不需要分號。
- «#» 開頭是註解；三個引號的字串常用來寫說明文件（docstring）。
- 變數不用宣告型別，直接賦值就能用。

> 和 Verilog / SystemVerilog 不同：Python 是**循序執行的軟體**，沒有時脈與平行硬體的概念；它在 IC 流程中扮演的是「工具與膠水」的角色。
`, [
    ['第一支程式', String.raw`print("Hello, Python!")
print("1 + 2 =", 1 + 2)
# 這是註解，不會被執行
name = "Darren"
print(f"你好，{name}！")`],
    ['縮排決定程式區塊', String.raw`x = 7
if x > 5:
    print("x 大於 5")      # 這兩行屬於 if 區塊
    print("縮排 4 個空白")
print("這行不屬於 if，一定會執行")`]
  ], [
    ['印出你的名字、年資，以及「我要學會 Python」。', String.raw`print("名字：Darren")
print("年資：5 年")
print("我要學會 Python")`]
  ]);

  L('base', 'types', '變數與資料型別', String.raw`
= 變數是**指向物件的名字**。Python 的基本型別：**int（整數，無限精度）**、**float（浮點數）**、**str（字串）**、**bool（True / False）**、**None（沒有值）**。用 «type(x)» 查看型別，用 «int()»、«float()»、«str()»、«bool()» 轉型。

## 重點
- **動態型別**：同一個變數可以先放整數、再放字串（但實務上不建議）。
- **int 沒有位寬限制**：可以直接算 2**256，非常適合密碼學運算（RSA、ECC 的大數）。
- **float 是 IEEE 754 雙精度**：«0.1 + 0.2 != 0.3»，比較浮點數要用容許誤差。
- 數字可以用 «0x»（十六進位）、«0b»（二進位）、«0o»（八進位）寫，也可以加底線分隔：«1_000_000»。
- 命名規則：英數字與底線、不能以數字開頭、區分大小寫；慣例是 «snake_case»。

| 型別 | 例子 | 說明 |
| int | 42、0xFF、2**100 | 任意大小的整數 |
| float | 3.14、1e-9 | 雙精度浮點 |
| str | "abc"、'abc' | 不可變的字串 |
| bool | True、False | 是 int 的子類別（True == 1） |
| None | None | 代表「沒有值」 |
`, [
    ['基本型別與轉型', String.raw`a = 42
b = 3.14
c = "hello"
d = True
e = None
for v in (a, b, c, d, e):
    print(repr(v), type(v).__name__)

print(int("123") + 1)      # 字串轉整數
print(int("ff", 16))       # 十六進位字串轉整數 → 255
print(float("1e-3"))
print(str(99) + "!")`],
    ['大整數與數字寫法', String.raw`print(2 ** 256)                 # int 沒有位寬限制
print(0xDEAD_BEEF, 0b1010, 0o17)
print(0.1 + 0.2, 0.1 + 0.2 == 0.3)
print(abs((0.1 + 0.2) - 0.3) < 1e-9)   # 浮點數比較要用容許誤差`]
  ], [
    ['把字串 "1010" 當成二進位轉成整數，再印出它的十六進位表示。', String.raw`v = int("1010", 2)
print(v, hex(v))    # 10 0xa`],
    ['計算 2 的 128 次方有幾位十進位數字。', String.raw`print(len(str(2 ** 128)))   # 39`]
  ]);

  L('base', 'ops', '運算子：算術、比較、邏輯與位元運算', String.raw`
= **算術**：«+ - * /»（/ 一定得到 float）、«//»（整數除法，往負無限大取整）、«%»（取餘數）、«**»（次方）。**比較**：«== != < <= > >=»，可以串接 «0 <= x < 10»。**邏輯**：«and or not»（短路求值）。**位元**：«& | ^ ~ << >>»，對 IC 工程師非常實用。

## 位元運算（數位 IC 常用）
| 運算 | 意義 | 例子 |
| x & mask | 取出某些位元 | «x & 0xFF» 取低 8 位 |
| x \| m | 設定位元 | «x \| (1 << 3)» 把 bit3 設為 1 |
| x & ~m | 清除位元 | «x & ~(1 << 3)» |
| x ^ m | 翻轉位元 | «x ^ 0xFF» |
| x >> n、x << n | 移位 | «(x >> 4) & 0xF» 取 bit[7:4] |
| bin(x).count("1") | 計算 1 的個數（popcount） | 也可以用 «x.bit_count()»（3.10+） |

注意：
- Python 的 int 沒有位寬，«~x» 等於 «-x - 1»（負數），要搭配 mask 使用：«~x & 0xFF»。
- «-7 // 2 == -4»、«-7 % 2 == 1»（和 C 不同，C 是往 0 取整）。
- «is» 比較的是**是否為同一個物件**，比較值要用 «==»（«x is None» 是例外的慣用法）。
`, [
    ['算術與整數除法', String.raw`print(7 / 2, 7 // 2, 7 % 2, 2 ** 10)
print(-7 // 2, -7 % 2)        # 往負無限大取整
print(divmod(17, 5))          # (商, 餘數)
x = 5
print(0 <= x < 10)            # 串接比較`],
    ['位元運算：像寫 RTL 一樣處理暫存器欄位', String.raw`reg = 0x1234_5678
print(hex(reg & 0xFF))            # 取低 8 位 → 0x78
print(hex((reg >> 8) & 0xFF))     # 取 bit[15:8] → 0x56
reg |= 1 << 31                    # 設定 bit31
reg &= ~(1 << 4) & 0xFFFF_FFFF    # 清除 bit4（記得 mask 回 32 位）
print(hex(reg))
print(bin(0b1011_0110).count("1"))  # popcount = 5
print(f"{0xA5:08b}")               # 以 8 位二進位顯示`]
  ], [
    ['寫一個運算式，取出 32 位元數值 x 的 bit[11:4]。', String.raw`x = 0xABCD_1234
field = (x >> 4) & 0xFF
print(hex(field))    # 0x23`],
    ['計算 0xF0F0 的偶校驗位元（1 的個數為奇數時 parity = 1）。', String.raw`x = 0xF0F0
parity = bin(x).count("1") % 2
print(parity)        # 8 個 1 → 0`]
  ]);

  L('base', 'str', '字串操作與格式化', String.raw`
= 字串是**不可變（immutable）**的字元序列。常用：**索引與切片** «s[0]»、«s[-1]»、«s[1:4]»、«s[::-1]»；**方法** «upper / lower / strip / split / join / replace / find / startswith»；**f-string 格式化** «f"{x:08X}"»。

## 切片規則 s[start:stop:step]
- 包含 start、不包含 stop；省略代表從頭 / 到尾；負數從尾端算。
- «s[::-1]» 反轉字串。

## f-string 常用格式
| 寫法 | 結果 |
| f"{255:x}"、f"{255:X}" | ff、FF |
| f"{255:08b}" | 11111111 |
| f"{3.14159:.2f}" | 3.14 |
| f"{42:>6}"、f"{42:<6}"、f"{42:^6}" | 右 / 左 / 置中對齊 |
| f"{1234567:,}" | 1,234,567 |
| f"{x=}" | 印出 x=值（除錯用，3.8+） |

## 處理報告時最常用
- «line.split()»：以空白切欄位；«line.split(",")»：以逗號切。
- «"_".join(list)»：把串列接成字串。
- «line.strip()»：去掉頭尾空白與換行。
- «"slack" in line»：判斷是否包含子字串。
`, [
    ['切片與方法', String.raw`s = "Hello, Verilog!"
print(s[0], s[-1], s[7:14], s[::-1])
print(s.upper(), s.lower())
print(s.replace("Verilog", "Python"))
print("  data  ".strip(), "|")
words = "AES SHA SM4 RSA".split()
print(words, "-".join(words))
print(s.startswith("Hello"), s.find("Ver"))`],
    ['f-string 格式化', String.raw`addr, data = 0x40, 0xDEADBEEF
print(f"addr=0x{addr:04X} data=0x{data:08X}")
print(f"{0x5A:08b}")
print(f"slack = {-0.12345:.3f} ns")
for name, val in [("AES", 12), ("SHA256", 7), ("RSA", 128)]:
    print(f"{name:<8}|{val:>5}")
x = 10
print(f"{x=}, {x*2=}")`]
  ], [
    ['把字串 "a5f0" 轉成二進位字串，每 4 位以底線分隔（1010_0101_1111_0000）。', String.raw`h = "a5f0"
b = f"{int(h, 16):016b}"
print("_".join(b[i:i+4] for i in range(0, 16, 4)))`],
    ['從 "Endpoint: u_core/acc_reg[3]/D  slack: -0.052" 取出 endpoint 名稱與 slack 數值。', String.raw`line = "Endpoint: u_core/acc_reg[3]/D  slack: -0.052"
parts = line.split()
endpoint, slack = parts[1], float(parts[3])
print(endpoint, slack)`]
  ]);

  L('base', 'io', '輸入與輸出：print 與 input', String.raw`
= «print(*objs, sep=" ", end="\n")» 輸出；«input(提示)» 讀一行輸入，**回傳值一定是字串**，需要數字時要轉型。

## print 的參數
- «sep»：多個值之間的分隔字元（預設空白）。
- «end»：結尾字元（預設換行），設成 «end=""» 可以不換行。
- «file»：輸出到檔案，例如 «print(x, file=f)»。

## input 注意事項
- «n = int(input("輸入 n："))»，輸入不是數字時會發生 ValueError（見例外處理）。
- 在本頁的瀏覽器環境中，input() 會跳出輸入框。
- 實際的自動化腳本通常不用 input，而是用**命令列參數**（«sys.argv»、«argparse»）或讀設定檔。
`, [
    ['print 的參數', String.raw`print("A", "B", "C")
print("A", "B", "C", sep="-")
for i in range(5):
    print(i, end=" ")
print()
print("完成")`],
    ['input（會跳出輸入框）', String.raw`name = input("請輸入名字：")
n = int(input("請輸入一個整數："))
print(f"{name}，{n} 的平方是 {n * n}")`]
  ], [
    ['讀入兩個整數，輸出它們的和、差、積、整數商。', String.raw`a = int(input("a = "))
b = int(input("b = "))
print(a + b, a - b, a * b, a // b)`]
  ]);

  L('base', 'if', '條件判斷：if / elif / else 與 match', String.raw`
= «if 條件:» 後面接縮排的區塊；多個分支用 «elif»，其餘用 «else»。Python 3.10 之後有 **match-case**（類似 Verilog 的 case，但更強，可以比對結構）。

## 真假值（truthiness）
- 被當成 False 的值：«False、None、0、0.0、""（空字串）、[]、{}、()、set()»。
- 其他大多數值都是 True，所以可以寫 «if items:» 判斷串列是否非空。

## 單行條件運算式
- «y = a if cond else b»（類似 Verilog 的 «cond ? a : b»）。

## match-case
- «case 1 | 2:» 多個值；«case _:» 是 default；也能比對 tuple、list、物件的屬性。
`, [
    ['if / elif / else', String.raw`slack = -0.03
if slack >= 0.05:
    status = "PASS（餘裕充足）"
elif slack >= 0:
    status = "PASS（餘裕不足）"
else:
    status = "FAIL"
print(status)

items = []
print("空的" if not items else "有資料")`],
    ['match-case：解碼 AXI BRESP', String.raw`def bresp_name(code):
    match code:
        case 0b00:
            return "OKAY"
        case 0b01:
            return "EXOKAY"
        case 0b10:
            return "SLVERR"
        case 0b11:
            return "DECERR"
        case _:
            return "非法值"

for c in range(5):
    print(c, bresp_name(c))`]
  ], [
    ['給分數 score，90 以上印 A、80 以上 B、70 以上 C，其餘 F。', String.raw`score = 83
if score >= 90:
    grade = "A"
elif score >= 80:
    grade = "B"
elif score >= 70:
    grade = "C"
else:
    grade = "F"
print(grade)`],
    ['判斷某年是否為閏年（被 4 整除但不被 100 整除，或被 400 整除）。', String.raw`year = 2024
leap = (year % 4 == 0 and year % 100 != 0) or year % 400 == 0
print(year, leap)`]
  ]);

  L('base', 'loop', '迴圈：for、while、range、break / continue', String.raw`
= **for** 走訪任何可迭代物件（串列、字串、range、檔案）；**while** 在條件為真時重複。«range(start, stop, step)» 產生整數序列（不含 stop）。«break» 跳出迴圈、«continue» 跳到下一輪。

## 常用技巧
- «for i, v in enumerate(items):» 同時拿到索引與值。
- «for a, b in zip(list1, list2):» 同時走訪兩個序列。
- «for k, v in d.items():» 走訪字典。
- 迴圈的 «else»：迴圈**沒有被 break** 時才執行（適合「搜尋不到」的情況）。
- 避免在迴圈中修改正在走訪的串列；需要時先複製或建立新串列。

## while 的典型用途
- 不知道要重複幾次時，例如讀到某個條件、數值收斂、狀態機模擬。
- 記得在迴圈內更新條件，否則會**無窮迴圈**（本頁的瀏覽器環境會卡住，需要重新整理頁面）。
`, [
    ['for 與 range、enumerate、zip', String.raw`for i in range(3):
    print("i =", i)
print(list(range(10, 0, -3)))

algos = ["AES", "SHA-256", "SM4"]
for idx, name in enumerate(algos, start=1):
    print(idx, name)

widths = [128, 256, 128]
for name, w in zip(algos, widths):
    print(f"{name}: {w}-bit")`],
    ['while、break、continue 與 for-else', String.raw`# 模擬 LFSR，直到回到初始值
state, seed, steps = 0b1001, 0b1001, 0
while True:
    fb = ((state >> 3) ^ (state >> 2)) & 1      # x^4 + x^3 + 1
    state = ((state << 1) | fb) & 0xF
    steps += 1
    if state == seed:
        break
print("週期 =", steps)

for n in range(10):
    if n % 2 == 0:
        continue
    print(n, end=" ")
print()

for x in [3, 5, 7]:
    if x % 2 == 0:
        print("找到偶數")
        break
else:
    print("沒有偶數")`]
  ], [
    ['印出 1 到 100 中所有能被 7 整除的數字的總和。', String.raw`total = 0
for n in range(1, 101):
    if n % 7 == 0:
        total += n
print(total)    # 735`],
    ['用 while 計算最小的 n，使 2**n 大於 10**12。', String.raw`n = 0
while 2 ** n <= 10 ** 12:
    n += 1
print(n)    # 40`]
  ]);

  L('base', 'list', '串列（list）與串列生成式', String.raw`
= list 是**可變、有順序**的容器，可以放任何型別。常用操作：**索引與切片**、«append / extend / insert / pop / remove / sort / reverse»、«len / sum / min / max / sorted»，以及非常重要的 **串列生成式（list comprehension）**：«[運算式 for x in 序列 if 條件]»。

## 常用方法
| 方法 | 作用 | 複雜度 |
| a.append(x) | 加到尾端 | O(1) |
| a.pop() | 移除並回傳尾端 | O(1) |
| a.pop(0)、a.insert(0, x) | 移除 / 插入開頭 | O(n)（大量時改用 deque） |
| x in a | 是否存在 | O(n)（大量查詢改用 set） |
| a.sort()、sorted(a) | 排序（原地 / 回傳新串列） | O(n log n) |

## 參考與複製（重要）
- «b = a» 只是讓 b 指向同一個串列，修改 b 會影響 a。
- 淺複製：«b = a.copy()» 或 «a[:]»；巢狀串列要用 «copy.deepcopy»。
- 建立二維串列要用 «[[0] * cols for _ in range(rows)]»，不要用 «[[0] * cols] * rows»（每一列會是同一個物件）。
`, [
    ['基本操作', String.raw`a = [5, 3, 8, 1]
a.append(7)
a.insert(0, 10)
print(a, len(a), sum(a), max(a))
a.sort()
print(a, a[1:3], a[-1])
last = a.pop()
print(last, a)
print(sorted([3, 1, 2], reverse=True))`],
    ['串列生成式與參考陷阱', String.raw`squares = [x * x for x in range(10)]
evens = [x for x in squares if x % 2 == 0]
print(squares)
print(evens)
hexes = [f"{v:02X}" for v in [10, 255, 16]]
print(hexes)

a = [1, 2, 3]
b = a          # 同一個串列
b.append(4)
print(a)       # [1, 2, 3, 4]
c = a.copy()   # 複製
c.append(5)
print(a, c)

bad = [[0] * 3] * 2
bad[0][0] = 9
print(bad)     # 兩列都被改到
good = [[0] * 3 for _ in range(2)]
good[0][0] = 9
print(good)`]
  ], [
    ['給一串 slack 值，用串列生成式找出所有負值並算出 TNS（負值總和）。', String.raw`slacks = [0.12, -0.03, 0.5, -0.21, 0.0, -0.01]
neg = [s for s in slacks if s < 0]
print("違規數", len(neg), "WNS", min(neg), "TNS", round(sum(neg), 3))`],
    ['產生 8×8 的乘法表（二維串列），並印出第 3 列。', String.raw`table = [[r * c for c in range(1, 9)] for r in range(1, 9)]
print(table[2])`]
  ]);

  L('base', 'tupleset', 'Tuple 與 Set', String.raw`
= **tuple** 是**不可變**的序列，用小括號建立，適合表示固定結構（座標、函式回傳多個值、字典的 key）。**set** 是**不重複、無順序**的集合，**查詢 «x in s» 平均 O(1)**，並支援數學集合運算。

## tuple
- «p = (3, 4)»；只有一個元素要加逗號 «(5,)»。
- **拆包（unpacking）**：«x, y = p»、«a, b = b, a»（交換）、«first, *rest = items»。
- 可以當 dict 的 key 或放進 set（因為不可變、可雜湊）。

## set
- «s = {1, 2, 3}»；空集合要用 «set()»（«{}» 是空字典）。
- 運算：«a | b»（聯集）、«a & b»（交集）、«a - b»（差集）、«a ^ b»（對稱差）。
- 用途：去除重複、快速判斷是否存在、比較兩份清單的差異（例如兩版 netlist 的 cell 名稱）。
`, [
    ['tuple 與拆包', String.raw`p = (3, 4)
x, y = p
print(x, y)
a, b = 1, 2
a, b = b, a
print(a, b)
first, *rest = [10, 20, 30, 40]
print(first, rest)

def min_max(vals):
    return min(vals), max(vals)     # 回傳 tuple
lo, hi = min_max([4, 9, 1])
print(lo, hi)`],
    ['set 的集合運算', String.raw`old_cells = {"u_alu", "u_fifo", "u_ctrl", "u_aes"}
new_cells = {"u_alu", "u_fifo", "u_aes", "u_sha"}
print("新增：", new_cells - old_cells)
print("刪除：", old_cells - new_cells)
print("共同：", sorted(old_cells & new_cells))
print(len(set([1, 1, 2, 3, 3, 3])))   # 去重複 → 3`]
  ], [
    ['給兩個串列，找出同時出現在兩者中的元素（不重複、排序後輸出）。', String.raw`a = [5, 1, 3, 3, 9, 7]
b = [3, 7, 8, 1, 1]
print(sorted(set(a) & set(b)))   # [1, 3, 7]`]
  ]);

  L('base', 'dict', '字典（dict）', String.raw`
= dict 存放 **key → value** 的對應，查詢、新增、刪除平均都是 **O(1)**。key 必須是不可變型別（int、str、tuple）。Python 3.7 之後字典**保持插入順序**。

## 常用操作
| 操作 | 說明 |
| d[k] | 取值，key 不存在會 KeyError |
| d.get(k, 預設) | 取值，不存在回傳預設值 |
| d[k] = v | 新增或修改 |
| del d[k]、d.pop(k) | 刪除 |
| k in d | 是否有這個 key |
| d.keys()、d.values()、d.items() | 走訪 |
| {k: v for ...} | 字典生成式 |

## 好用的工具（collections 模組）
- «Counter»：計數，例如統計每種錯誤出現幾次。
- «defaultdict(list)»：key 不存在時自動建立預設值，適合分組。

> 實務例子：用 dict 做**暫存器表**（名稱 → 位址）、**統計 log 中各種 error 的數量**、**把 timing report 依模組分組**。
`, [
    ['基本操作與走訪', String.raw`regs = {"CTRL": 0x00, "STATUS": 0x04, "KEY0": 0x10}
regs["IV0"] = 0x20
print(regs["STATUS"], regs.get("DATA", -1))
for name, addr in regs.items():
    print(f"{name:<8} 0x{addr:02X}")
print("KEY0" in regs, len(regs))
inv = {addr: name for name, addr in regs.items()}   # 反查表
print(inv[0x10])`],
    ['Counter 與 defaultdict', String.raw`from collections import Counter, defaultdict
log = ["UVM_ERROR", "UVM_WARNING", "UVM_ERROR", "UVM_INFO", "UVM_ERROR"]
cnt = Counter(log)
print(cnt, cnt["UVM_ERROR"], cnt.most_common(1))

paths = [("u_aes", -0.03), ("u_sha", 0.10), ("u_aes", -0.12), ("u_dma", -0.01)]
by_mod = defaultdict(list)
for mod, slack in paths:
    by_mod[mod].append(slack)
for mod, s in by_mod.items():
    print(mod, "WNS =", min(s), "路徑數 =", len(s))`]
  ], [
    ['統計一段文字中每個單字出現的次數，印出出現最多的 2 個。', String.raw`from collections import Counter
text = "clock data clock reset data clock"
print(Counter(text.split()).most_common(2))`],
    ['把 [("a", 1), ("b", 2), ("a", 3)] 依 key 加總成 {"a": 4, "b": 2}。', String.raw`pairs = [("a", 1), ("b", 2), ("a", 3)]
total = {}
for k, v in pairs:
    total[k] = total.get(k, 0) + v
print(total)`]
  ]);
})();
// ================= Python 從 0 到 OOP：函式、檔案、模組、遞迴、OOP =================
(() => {
  const PY = window.PY = window.PY || {};
  const T = PY.LESSONS = PY.LESSONS || [];
  const L = (sec, id, title, h, code = [], ex = []) => T.push({ sec, id, title, h, code, ex });

  L('func', 'def', '函式：定義、參數與回傳值', String.raw`
= 用 «def 名稱(參數):» 定義函式，«return» 回傳值（沒有 return 就回傳 None）。函式讓程式**可重用、好測試、好閱讀**——寫腳本時一個函式只做一件事。

## 參數的種類
| 寫法 | 說明 |
| def f(a, b) | 位置參數 |
| def f(a, b=8) | 預設值參數 |
| f(b=16, a=1) | 呼叫時用關鍵字指定 |
| def f(*args) | 任意數量的位置參數，收成 tuple |
| def f(**kwargs) | 任意數量的關鍵字參數，收成 dict |
| def f(a, *, width) | * 之後只能用關鍵字傳入 |

## 重要觀念
- **可以回傳多個值**（其實是回傳一個 tuple）。
- **預設值只會在定義時建立一次**：不要用可變物件當預設值（«def f(x=[])» 是經典陷阱），改用 «None»。
- **變數作用域（LEGB）**：Local → Enclosing → Global → Built-in；函式內要修改全域變數需要 «global»（但盡量避免）。
- **docstring** 與 **型別提示（type hints）**：«def f(x: int) -> str:» 不影響執行，但讓程式更好讀、IDE 能檢查。
`, [
    ['參數與回傳', String.raw`def to_hex(value: int, width: int = 8) -> str:
    """把整數轉成固定寬度的十六進位字串"""
    return f"0x{value:0{width}X}"

print(to_hex(255))
print(to_hex(255, width=2))

def stats(*vals):
    return min(vals), max(vals), sum(vals) / len(vals)

lo, hi, avg = stats(3, 9, 6)
print(lo, hi, avg)

def config(**opts):
    for k, v in opts.items():
        print(f"{k} = {v}")
config(mode="GCM", key_len=256)`],
    ['可變預設值陷阱', String.raw`def bad(item, box=[]):
    box.append(item)
    return box
print(bad(1), bad(2))       # 預期 [1] [2]，實際 [1, 2] [1, 2]

def good(item, box=None):
    if box is None:
        box = []
    box.append(item)
    return box
print(good(1), good(2))`]
  ], [
    ['寫一個函式 gray(n) 回傳 n 的 Gray code，並印出 0~7 的 Gray code（4 位二進位）。', String.raw`def gray(n):
    return n ^ (n >> 1)
for i in range(8):
    print(i, f"{gray(i):04b}")`],
    ['寫一個函式 parity(x, even=True)，回傳偶校驗或奇校驗位元。', String.raw`def parity(x, even=True):
    p = bin(x).count("1") % 2
    return p if even else 1 - p
print(parity(0b1011), parity(0b1011, even=False))`]
  ]);

  L('func', 'lambda', 'lambda、高階函式與排序的 key', String.raw`
= **函式也是物件**，可以當參數傳遞、存在變數或串列中。«lambda 參數: 運算式» 建立簡短的匿名函式。常和 «sorted(key=...)»、«map»、«filter»、«min / max(key=...)» 一起使用。

## 常見用法
- «sorted(paths, key=lambda p: p["slack"])»：依 slack 排序。
- «max(items, key=len)»：找最長的元素。
- «sorted(data, key=lambda r: (r[0], -r[1]))»：多重排序條件（第一欄遞增、第二欄遞減）。
- «list(map(int, "1 2 3".split()))»：把字串轉成整數串列（串列生成式通常更好讀）。

## 閉包（closure）與裝飾器（decorator）簡介
- 函式內定義的函式可以「記住」外層變數，稱為閉包。
- 裝飾器是「接收函式、回傳新函式」的函式，用 «@名稱» 套用，常用於計時、記錄、快取（«functools.lru_cache»）。
`, [
    ['sorted 的 key 與 lambda', String.raw`paths = [
    {"ep": "u_aes/r1", "slack": -0.12},
    {"ep": "u_sha/r9", "slack": 0.30},
    {"ep": "u_dma/r2", "slack": -0.02},
]
for p in sorted(paths, key=lambda p: p["slack"]):
    print(p["ep"], p["slack"])
worst = min(paths, key=lambda p: p["slack"])
print("WNS:", worst["ep"])
print(list(map(int, "10 20 30".split())))
print(list(filter(lambda x: x % 2, range(10))))`],
    ['裝飾器：量測執行時間', String.raw`import time
from functools import lru_cache

def timer(func):
    def wrapper(*args, **kwargs):
        t0 = time.perf_counter()
        result = func(*args, **kwargs)
        print(f"{func.__name__} 花了 {(time.perf_counter() - t0) * 1000:.2f} ms")
        return result
    return wrapper

@lru_cache(maxsize=None)
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

@timer
def run():
    return fib(200)

print(run())`]
  ], [
    ['給一串 (名稱, 面積, 功耗)，依面積遞增排序，面積相同時功耗遞減。', String.raw`cells = [("A", 10, 3), ("B", 5, 1), ("C", 10, 7), ("D", 5, 4)]
print(sorted(cells, key=lambda c: (c[1], -c[2])))`]
  ]);

  L('func', 'except', '例外處理：try / except / finally / raise', String.raw`
= 程式執行時的錯誤會**拋出例外（exception）**，沒有處理就會中止並印出 traceback。用 «try / except» 捕捉並處理；«else» 在沒有例外時執行；«finally» 一定會執行（清理資源）。自己偵測到錯誤時用 «raise» 拋出。

## 常見例外
| 例外 | 原因 |
| ValueError | 值不合法，例如 int("abc") |
| TypeError | 型別不對，例如 "1" + 1 |
| KeyError / IndexError | 字典沒有這個 key / 索引超出範圍 |
| ZeroDivisionError | 除以 0 |
| FileNotFoundError | 檔案不存在 |
| AttributeError | 物件沒有這個屬性 |

## 原則
- **只捕捉你知道怎麼處理的例外**，不要寫空的 «except:» 把錯誤吃掉（會讓 bug 很難找）。
- 錯誤訊息要清楚，附上出錯的值。
- 自訂例外：«class ConfigError(Exception): pass»。
`, [
    ['捕捉與處理', String.raw`def safe_int(text):
    try:
        return int(text, 0)          # 0 代表自動判斷 0x / 0b 前綴
    except ValueError:
        print(f"無法轉換：{text!r}")
        return None

for t in ["42", "0xFF", "0b101", "abc"]:
    print(t, "→", safe_int(t))

try:
    x = 10 / 0
except ZeroDivisionError as e:
    print("錯誤：", e)
else:
    print("沒有錯誤")
finally:
    print("不管怎樣都會執行")`],
    ['raise 與自訂例外', String.raw`class RegError(Exception):
    pass

def write_reg(addr, value):
    if addr % 4:
        raise RegError(f"位址 0x{addr:X} 沒有對齊 4 bytes")
    if not 0 <= value < 2 ** 32:
        raise ValueError(f"值超出 32 位元：{value}")
    print(f"寫入 0x{addr:02X} = 0x{value:08X}")

for a, v in [(0x10, 0xABCD), (0x13, 1), (0x20, 2 ** 40)]:
    try:
        write_reg(a, v)
    except (RegError, ValueError) as e:
        print("失敗：", e)`]
  ], [
    ['寫一個函式讀入字串串列，轉成浮點數，無法轉換的略過並統計略過幾筆。', String.raw`def parse_all(items):
    out, bad = [], 0
    for s in items:
        try:
            out.append(float(s))
        except ValueError:
            bad += 1
    return out, bad
print(parse_all(["1.5", "x", "-0.2", "", "3"]))`]
  ]);

  L('func', 'file', '檔案讀寫、CSV 與 JSON', String.raw`
= 用 «with open(路徑, 模式, encoding="utf-8") as f:» 開檔，離開區塊時**自動關閉**。模式：«"r"» 讀、«"w"» 寫（覆蓋）、«"a"» 附加、«"rb" / "wb"» 二進位。讀大檔時**逐行走訪** «for line in f:»，不要一次讀進記憶體。

## 常用寫法
- «f.read()» 全部讀成字串；«f.readlines()» 讀成串列；«for line in f» 逐行（最省記憶體）。
- «f.write(s)» 寫入（不會自動換行）；«print(..., file=f)» 也可以。
- **CSV**：«import csv»，«csv.reader / csv.DictReader / csv.writer»。
- **JSON**：«import json»，«json.dump(obj, f, indent=2)» 寫入、«json.load(f)» 讀取；適合存設定檔與結果。
- **路徑**：用 «pathlib.Path» 處理路徑（跨平台、可用 «/» 串接）。

> 本頁的瀏覽器環境有一個暫存的虛擬檔案系統，可以正常寫入再讀出檔案，但重新整理頁面後就會消失。
`, [
    ['寫入與讀取文字檔', String.raw`from pathlib import Path

report = """Startpoint: u_ctrl/state_reg
Endpoint: u_aes/round_reg[3]
slack (VIOLATED) -0.052
Endpoint: u_sha/w_reg[7]
slack (MET) 0.130
"""
Path("timing.rpt").write_text(report, encoding="utf-8")

with open("timing.rpt", encoding="utf-8") as f:
    for line in f:
        if line.startswith("slack"):
            value = float(line.split()[-1])
            print("slack =", value, "VIOLATED" if value < 0 else "MET")`],
    ['CSV 與 JSON', String.raw`import csv, json

rows = [{"name": "AES", "area": 12000, "fmax": 800},
        {"name": "SHA256", "area": 8000, "fmax": 950}]
with open("ip.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=["name", "area", "fmax"])
    w.writeheader()
    w.writerows(rows)

with open("ip.csv", encoding="utf-8") as f:
    for r in csv.DictReader(f):
        print(r["name"], int(r["area"]))

with open("cfg.json", "w", encoding="utf-8") as f:
    json.dump({"seed": 1, "tests": ["smoke", "aes_gcm"]}, f, indent=2)
with open("cfg.json", encoding="utf-8") as f:
    cfg = json.load(f)
print(cfg["tests"])`]
  ], [
    ['寫入一個檔案，每行是「位址 資料」的十六進位（例如 00 DEADBEEF），共 4 行，再讀回並轉成 dict。', String.raw`with open("mem.hex", "w") as f:
    for i, v in enumerate([0xDEADBEEF, 0x12345678, 0x0, 0xFFFFFFFF]):
        f.write(f"{i * 4:02X} {v:08X}\n")
mem = {}
with open("mem.hex") as f:
    for line in f:
        a, d = line.split()
        mem[int(a, 16)] = int(d, 16)
print({hex(k): hex(v) for k, v in mem.items()})`]
  ]);

  L('func', 'module', '模組、套件、pip 與虛擬環境', String.raw`
= 一個 «.py» 檔就是一個**模組**；放在資料夾中（可含 «__init__.py»）就是**套件**。用 «import» 載入。第三方套件用 **pip** 安裝，並用 **venv 虛擬環境**隔離每個專案的套件版本。

## import 的寫法
- «import math» → «math.sqrt(2)»。
- «from collections import Counter» → 直接用 «Counter»。
- «import numpy as np» → 取別名。
- 避免 «from x import *»（不知道名稱從哪裡來）。

## if __name__ == "__main__":
- 模組被直接執行時 «__name__» 是 «"__main__"»；被 import 時是模組名稱。
- 把「測試或主程式」放在這個區塊裡，模組被 import 時就不會執行。

## 虛擬環境與 pip
- 建立：«python3 -m venv .venv»；啟用：«source .venv/bin/activate»（Windows：«.venv\Scripts\activate»）。
- 安裝：«pip install numpy matplotlib»；記錄版本：«pip freeze > requirements.txt»；還原：«pip install -r requirements.txt»。

## IC 工程師常用的套件
| 套件 | 用途 |
| re | 正規表示式（解析報告） |
| argparse | 命令列參數 |
| subprocess | 呼叫 EDA 工具或 shell 指令 |
| pathlib、glob、shutil | 檔案與路徑 |
| numpy | 數值運算、bit-true 模型 |
| matplotlib | 畫圖（slack 分布、功耗曲線） |
| pandas | 表格資料處理 |
| cocotb | 用 Python 寫 RTL testbench |
`, [
    ['標準函式庫：re 與 math', String.raw`import re, math

line = "Endpoint: u_core/acc_reg[3]/D (rising edge-triggered flip-flop clocked by CLK)  slack (VIOLATED) -0.052"
m = re.search(r"Endpoint:\s+(\S+).*slack \((\w+)\)\s+(-?[\d.]+)", line)
if m:
    ep, status, slack = m.group(1), m.group(2), float(m.group(3))
    print(ep, status, slack)

print(math.log2(1024), math.gcd(48, 36), math.isqrt(99))`],
    ['__name__ 的用途', String.raw`def bit_reverse(x, width):
    r = 0
    for _ in range(width):
        r = (r << 1) | (x & 1)
        x >>= 1
    return r

if __name__ == "__main__":
    # 直接執行這個檔案時才會跑；被 import 時不會
    print(f"{bit_reverse(0b0001, 4):04b}")   # 1000
    print(f"{bit_reverse(0b1101, 4):04b}")   # 1011`]
  ], [
    ['用 re.findall 從字串 "a=0x1F, b=0x20, c=7" 取出所有十六進位數並轉成整數。', String.raw`import re
s = "a=0x1F, b=0x20, c=7"
print([int(h, 16) for h in re.findall(r"0x[0-9A-Fa-f]+", s)])`]
  ]);

  L('func', 'recur', '遞迴與演算法複雜度（Big-O）', String.raw`
= **遞迴**是函式呼叫自己：必須有**終止條件（base case）**，每次呼叫都要**往終止條件靠近**。很多演算法天然是遞迴的：合併排序、快速排序、樹與圖的走訪、迷宮的 DFS。**Big-O** 描述「資料量 n 變大時，執行時間或記憶體怎麼成長」。

## 遞迴的注意事項
- Python 預設遞迴深度上限約 1000 層（«sys.getrecursionlimit()»），太深要改寫成迴圈或用堆疊。
- 重複計算的遞迴（例如直接算 Fibonacci）是指數時間，用**記憶化（memoization）**或改寫成迴圈。

## 常見複雜度
| Big-O | 名稱 | 例子 |
| O(1) | 常數 | dict 查詢、list 尾端 append |
| O(log n) | 對數 | 二分搜尋 |
| O(n) | 線性 | 走訪串列、線性搜尋 |
| O(n log n) | 線性對數 | 合併排序、Timsort、heapsort |
| O(n²) | 平方 | 泡沫排序、插入排序、兩層迴圈 |
| O(2^n) | 指數 | 直接遞迴的 Fibonacci、窮舉子集合 |

> 這兩個觀念是後面兩個專題的基礎：排序（專題 1）比較的是 O(n²) 與 O(n log n)；迷宮（專題 2）用 BFS / DFS / A* 走訪圖。
`, [
    ['遞迴：階乘、河內塔、二分搜尋', String.raw`def fact(n):
    return 1 if n <= 1 else n * fact(n - 1)
print(fact(10))

moves = []
def hanoi(n, src, dst, tmp):
    if n == 0:
        return
    hanoi(n - 1, src, tmp, dst)
    moves.append((src, dst))
    hanoi(n - 1, tmp, dst, src)
hanoi(3, "A", "C", "B")
print(len(moves), moves)

def bsearch(a, target, lo=0, hi=None):
    if hi is None:
        hi = len(a) - 1
    if lo > hi:
        return -1
    mid = (lo + hi) // 2
    if a[mid] == target:
        return mid
    if a[mid] < target:
        return bsearch(a, target, mid + 1, hi)
    return bsearch(a, target, lo, mid - 1)
print(bsearch(list(range(0, 100, 3)), 42))`],
    ['複雜度實測：O(n²) vs O(n log n)', String.raw`import random, time

def insertion_sort(a):
    a = a[:]
    for i in range(1, len(a)):
        x, j = a[i], i - 1
        while j >= 0 and a[j] > x:
            a[j + 1] = a[j]
            j -= 1
        a[j + 1] = x
    return a

for n in (500, 1000, 2000):
    data = [random.random() for _ in range(n)]
    t0 = time.perf_counter(); insertion_sort(data); t1 = time.perf_counter()
    sorted(data); t2 = time.perf_counter()
    print(f"n={n:5d}  插入排序 {1000*(t1-t0):7.1f} ms   sorted() {1000*(t2-t1):6.2f} ms")
print("n 加倍時，插入排序約變成 4 倍（O(n²)）")`]
  ], [
    ['用遞迴計算一個串列（可能有巢狀串列）中所有數字的總和，例如 [1, [2, [3, 4]], 5] → 15。', String.raw`def deep_sum(x):
    if isinstance(x, list):
        return sum(deep_sum(v) for v in x)
    return x
print(deep_sum([1, [2, [3, 4]], 5]))`]
  ]);

  L('func', 'gen', '迭代器與生成器（yield）', String.raw`
= **生成器（generator）**用 «yield» 一次產生一個值，**需要時才計算（lazy）**，不必把所有資料放進記憶體。適合處理**很大的檔案或無限序列**，例如逐行讀 GB 等級的 log、產生測試向量。

## 重點
- 含有 «yield» 的函式呼叫後回傳生成器物件，用 for 走訪或 «next()» 取值。
- **生成器運算式**：«(x * x for x in range(10**9))» 和串列生成式很像但用小括號，不會一次產生全部。
- «sum(x for x in ...)»、«any(...)»、«all(...)» 搭配生成器非常省記憶體。
- 自己的類別要支援 for，可以實作 «__iter__»（見 OOP 特殊方法）。
`, [
    ['用 yield 產生 LFSR 序列', String.raw`def lfsr(seed, taps, width):
    state = seed
    while True:
        yield state
        fb = 0
        for t in taps:
            fb ^= (state >> t) & 1
        state = ((state << 1) | fb) & ((1 << width) - 1)

gen = lfsr(seed=1, taps=(3, 2), width=4)
seq = [next(gen) for _ in range(16)]
print(seq)
print("週期 =", seq[1:].index(1) + 1)`],
    ['生成器運算式與逐行處理', String.raw`lines = (f"path{i} slack {(-1) ** i * i / 100:.2f}" for i in range(1, 11))
tns = sum(float(l.split()[-1]) for l in lines if float(l.split()[-1]) < 0)
print("TNS =", round(tns, 2))
print(any(x > 5 for x in [1, 3, 7]), all(x > 0 for x in [1, 3, 7]))`]
  ], [
    ['寫一個生成器 chunks(data, n)，把串列每 n 個切成一組。', String.raw`def chunks(data, n):
    for i in range(0, len(data), n):
        yield data[i:i + n]
print(list(chunks(list(range(10)), 4)))`]
  ]);

  // ---------------- OOP ----------------
  L('oop', 'class', 'OOP（一）：類別、物件、__init__ 與 self', String.raw`
= **類別（class）**是藍圖，**物件（object / instance）**是依藍圖建立的實體。類別把**資料（屬性）**和**操作資料的函式（方法）**包在一起。«__init__» 是建構子，建立物件時自動執行；方法的第一個參數 **self** 代表「這個物件本身」。

## 名詞
| 名詞 | 意義 | 例子 |
| 類別 | 藍圖 | class Register |
| 物件 / 實例 | 依藍圖建立的實體 | ctrl = Register("CTRL", 0x00) |
| 實例屬性 | 每個物件各自的資料 | self.value |
| 類別屬性 | 所有物件共用 | Register.WIDTH = 32 |
| 方法 | 物件的函式 | ctrl.write(5) |

## 為什麼要 OOP
- 把相關的資料和行為放在一起，程式結構清楚。
- 方便建立多個獨立的物件（多個暫存器、多個 UART、多條 FIFO）。
- 後面的**封裝、繼承、多型**讓程式容易擴充與重用（UVM 就是 OOP 設計的驗證方法學）。

> 和 SystemVerilog 對照：Python 的 class、__init__、self 分別對應 SV 的 class、function new()、this。
`, [
    ['第一個類別：暫存器', String.raw`class Register:
    WIDTH = 32                      # 類別屬性（所有物件共用）

    def __init__(self, name, addr, reset=0):
        self.name = name            # 實例屬性
        self.addr = addr
        self.reset = reset
        self.value = reset

    def write(self, v):
        self.value = v & ((1 << self.WIDTH) - 1)

    def read(self):
        return self.value

    def do_reset(self):
        self.value = self.reset

ctrl = Register("CTRL", 0x00, reset=0x1)
stat = Register("STATUS", 0x04)
ctrl.write(0x1_0000_00FF)           # 超過 32 位會被截掉
print(ctrl.name, hex(ctrl.read()), stat.name, stat.read())
ctrl.do_reset()
print(hex(ctrl.read()), Register.WIDTH)`],
    ['用類別模擬一個同步 FIFO', String.raw`class SyncFifo:
    def __init__(self, depth):
        self.depth = depth
        self.buf = []

    def push(self, x):
        if self.full():
            raise OverflowError("FIFO full")
        self.buf.append(x)

    def pop(self):
        if self.empty():
            raise IndexError("FIFO empty")
        return self.buf.pop(0)

    def full(self):
        return len(self.buf) == self.depth

    def empty(self):
        return not self.buf

f = SyncFifo(2)
f.push(10); f.push(20)
print(f.full(), f.pop(), f.pop(), f.empty())
try:
    f.pop()
except IndexError as e:
    print("錯誤：", e)`]
  ], [
    ['寫一個 Counter 類別：有 inc()、reset()、value 屬性，並可設定位寬 width（溢位時歸零）。', String.raw`class Counter:
    def __init__(self, width):
        self.width = width
        self.value = 0
    def inc(self):
        self.value = (self.value + 1) % (1 << self.width)
    def reset(self):
        self.value = 0
c = Counter(3)
for _ in range(10):
    c.inc()
print(c.value)    # 10 mod 8 = 2`]
  ]);

  L('oop', 'encap', 'OOP（二）：封裝、property、類別方法與靜態方法', String.raw`
= **封裝**是把內部資料保護起來，只透過方法存取，避免被隨意改壞。Python 沒有真正的 private：慣例是**單底線 «_name» 代表內部使用**、**雙底線 «__name» 會做名稱改寫**。用 **«@property»** 讓「讀屬性」實際上呼叫方法，可以加上檢查。

## property
- «@property» 定義 getter：«obj.width» 像讀屬性一樣使用。
- «@width.setter» 定義 setter：寫入時自動檢查合法性。
- 適合「計算出來的屬性」（例如由 value 推出的 parity）或需要驗證的屬性。

## 三種方法
| 方法 | 第一個參數 | 用途 |
| 一般方法 | self | 操作某個物件 |
| @classmethod | cls | 替代建構子，例如 from_string() |
| @staticmethod | 無 | 和類別有關但不需要物件的工具函式 |
`, [
    ['property 與驗證', String.raw`class KeyReg:
    def __init__(self, bits=128):
        self._bits = bits
        self._key = 0

    @property
    def key(self):
        raise PermissionError("金鑰暫存器不可讀回")

    @key.setter
    def key(self, v):
        if v.bit_length() > self._bits:
            raise ValueError(f"金鑰超過 {self._bits} bit")
        self._key = v

    @property
    def loaded(self):
        return self._key != 0

k = KeyReg()
k.key = 0x2B7E1516_28AED2A6_ABF71588_09CF4F3C
print("已載入：", k.loaded)
try:
    print(k.key)
except PermissionError as e:
    print(e)`],
    ['classmethod 與 staticmethod', String.raw`class Packet:
    def __init__(self, addr, data):
        self.addr, self.data = addr, data

    @classmethod
    def from_string(cls, s):            # 替代建構子
        a, d = s.split(":")
        return cls(int(a, 16), int(d, 16))

    @staticmethod
    def checksum(data):
        return sum(data.to_bytes(4, "big")) & 0xFF

    def __repr__(self):
        return f"Packet(0x{self.addr:X}, 0x{self.data:08X})"

p = Packet.from_string("40:DEADBEEF")
print(p, hex(Packet.checksum(p.data)))`]
  ], [
    ['為 Temperature 類別加上 celsius 屬性與只讀的 fahrenheit 屬性（F = C × 9/5 + 32），設定低於 −273.15 時拋出 ValueError。', String.raw`class Temperature:
    def __init__(self, c=25.0):
        self.celsius = c
    @property
    def celsius(self):
        return self._c
    @celsius.setter
    def celsius(self, v):
        if v < -273.15:
            raise ValueError("低於絕對零度")
        self._c = v
    @property
    def fahrenheit(self):
        return self._c * 9 / 5 + 32
t = Temperature(100)
print(t.fahrenheit)`]
  ]);

  L('oop', 'inherit', 'OOP（三）：繼承、多型與抽象類別', String.raw`
= **繼承**讓子類別**重用父類別的程式碼**並加以擴充或覆寫（override）；用 «super()» 呼叫父類別的方法。**多型**是「用同一個介面操作不同類別的物件」：呼叫 «obj.encrypt()»，實際執行的是物件所屬類別的版本。

## 重點
- «class Child(Parent):» 宣告繼承；子類別沒有定義的方法會往父類別找（MRO：方法解析順序）。
- 覆寫方法時，常先 «super().__init__(...)» 初始化父類別的部分。
- **抽象類別（abc 模組）**：«class Cipher(ABC)» 加上 «@abstractmethod»，強制子類別實作某些方法，不能直接建立抽象類別的物件。
- **鴨子型別（duck typing）**：Python 不強制繼承關係，「只要有 encrypt 方法就能當加密器用」。
- **組合優於繼承**：「有一個（has-a）」關係用屬性包含其他物件，「是一個（is-a）」關係才用繼承。

> 和 UVM 對照：uvm_driver、uvm_monitor 都繼承自 uvm_component，你寫的 my_driver 再繼承 uvm_driver 並覆寫 run_phase——這就是繼承與多型。
`, [
    ['繼承與多型：不同的加密演算法', String.raw`from abc import ABC, abstractmethod

class Cipher(ABC):
    def __init__(self, key):
        self.key = key

    @abstractmethod
    def encrypt(self, data: bytes) -> bytes: ...

    def name(self):
        return type(self).__name__

class XorCipher(Cipher):
    def encrypt(self, data):
        return bytes(b ^ self.key for b in data)

class CaesarCipher(Cipher):
    def encrypt(self, data):
        return bytes((b + self.key) % 256 for b in data)

class LoggedXor(XorCipher):
    def encrypt(self, data):
        out = super().encrypt(data)          # 重用父類別的實作
        print(f"[log] {len(data)} bytes")
        return out

msg = b"HELLO"
for c in [XorCipher(0x20), CaesarCipher(3), LoggedXor(0x01)]:
    print(c.name(), c.encrypt(msg))         # 同一個介面，不同行為

try:
    Cipher(1)
except TypeError as e:
    print("抽象類別不能建立物件：", e)`],
    ['組合：SoC 包含多個 IP', String.raw`class IP:
    def __init__(self, name, area):
        self.name, self.area = name, area

class SoC:
    def __init__(self, name):
        self.name = name
        self.ips = []                 # has-a：SoC 有很多 IP

    def add(self, ip):
        self.ips.append(ip)
        return self                   # 回傳自己，可以鏈式呼叫

    def total_area(self):
        return sum(ip.area for ip in self.ips)

soc = SoC("demo").add(IP("cpu", 50000)).add(IP("aes", 12000)).add(IP("sram", 80000))
print(soc.name, [ip.name for ip in soc.ips], soc.total_area())`]
  ], [
    ['定義 Shape 抽象類別（area 方法），實作 Rect 與 Circle，並用一個迴圈印出所有形狀的面積總和。', String.raw`from abc import ABC, abstractmethod
import math
class Shape(ABC):
    @abstractmethod
    def area(self): ...
class Rect(Shape):
    def __init__(self, w, h): self.w, self.h = w, h
    def area(self): return self.w * self.h
class Circle(Shape):
    def __init__(self, r): self.r = r
    def area(self): return math.pi * self.r ** 2
shapes = [Rect(2, 3), Circle(1), Rect(1, 1)]
print(round(sum(s.area() for s in shapes), 3))`]
  ]);

  L('oop', 'dunder', 'OOP（四）：特殊方法與 dataclass', String.raw`
= **特殊方法（dunder methods，前後各兩個底線）**讓自訂類別像內建型別一樣使用：«__str__ / __repr__» 決定怎麼印、«__eq__ / __lt__» 讓物件可以比較與排序、«__len__ / __getitem__ / __iter__» 讓物件像容器、«__add__» 等讓物件支援運算子。**dataclass** 自動產生 «__init__»、«__repr__»、«__eq__»，非常適合「主要用來裝資料」的類別。

## 常用特殊方法
| 方法 | 觸發時機 |
| __init__ | 建立物件 |
| __repr__、__str__ | repr(obj)、print(obj) |
| __eq__、__lt__ | ==、<（有了 __lt__ 就能 sorted） |
| __len__ | len(obj) |
| __getitem__ | obj[i] |
| __iter__ | for x in obj |
| __add__、__mul__ | +、* |
| __call__ | obj() 把物件當函式呼叫 |
| __enter__、__exit__ | with 敘述 |

## dataclass
- «@dataclass» 加在類別上，用型別註記宣告欄位。
- «@dataclass(order=True)» 自動產生比較運算子（依欄位順序比較）。
- «@dataclass(frozen=True)» 不可修改，可以當 dict 的 key。
`, [
    ['特殊方法：GF(2^8) 元素（AES 用的有限體）', String.raw`class GF256:
    def __init__(self, v):
        self.v = v & 0xFF

    def __add__(self, other):            # GF(2^8) 加法 = XOR
        return GF256(self.v ^ other.v)

    def __mul__(self, other):            # 乘法，模 x^8 + x^4 + x^3 + x + 1
        a, b, p = self.v, other.v, 0
        for _ in range(8):
            if b & 1:
                p ^= a
            hi = a & 0x80
            a = (a << 1) & 0xFF
            if hi:
                a ^= 0x1B
            b >>= 1
        return GF256(p)

    def __eq__(self, other):
        return self.v == other.v

    def __repr__(self):
        return f"GF256(0x{self.v:02X})"

a, b = GF256(0x57), GF256(0x83)
print(a + b, a * b)                      # FIPS-197 範例：0x57 · 0x83 = 0xC1
print(a * b == GF256(0xC1))`],
    ['dataclass 與排序', String.raw`from dataclasses import dataclass, field

@dataclass(order=True)
class Path:
    slack: float
    endpoint: str = field(compare=False)
    clock: str = field(default="CLK", compare=False)

paths = [Path(0.12, "u_a/r1"), Path(-0.05, "u_b/r7"), Path(-0.20, "u_c/r3", "CLK2")]
for p in sorted(paths):
    print(p)
print(min(paths).endpoint)

class RegFile:
    def __init__(self, n):
        self.r = [0] * n
    def __len__(self):
        return len(self.r)
    def __getitem__(self, i):
        return self.r[i]
    def __setitem__(self, i, v):
        self.r[i] = v & 0xFFFFFFFF
    def __iter__(self):
        return iter(self.r)

rf = RegFile(4)
rf[1] = -1
print(len(rf), [hex(x) for x in rf])`]
  ], [
    ['寫一個 Vector2 類別，支援 +、*（純量乘法）、==、abs()（長度）與漂亮的列印。', String.raw`import math
class Vector2:
    def __init__(self, x, y): self.x, self.y = x, y
    def __add__(self, o): return Vector2(self.x + o.x, self.y + o.y)
    def __mul__(self, k): return Vector2(self.x * k, self.y * k)
    def __eq__(self, o): return (self.x, self.y) == (o.x, o.y)
    def __abs__(self): return math.hypot(self.x, self.y)
    def __repr__(self): return f"Vector2({self.x}, {self.y})"
v = Vector2(3, 4)
print(v + v, v * 2, abs(v), v == Vector2(3, 4))`]
  ]);

  L('oop', 'icpy', 'OOP 實戰：用 Python 解析 timing report', String.raw`
= 把前面學的組合起來：用 **類別** 表示一條時序路徑、用 **正規表示式** 解析報告、用 **dict / Counter** 統計、用 **sorted + key** 排序，最後輸出摘要。這是數位 IC 工程師寫 Python 最常見的用途。

## 程式結構
1. «TimingPath»（dataclass）：存 startpoint、endpoint、clock、slack。
2. «TimingReport» 類別：«parse(text)» 解析整份報告、«wns / tns / violations» 等 property、«by_module()» 依模組分組。
3. 主程式：讀檔 → 解析 → 印摘要與最差的幾條路徑。

## 延伸練習
- 加上 hold 報告的解析（delay_type min）。
- 輸出 CSV，或用 matplotlib 畫 slack 分布直方圖。
- 用 argparse 接收報告路徑與門檻值，變成可以在工作站上直接執行的工具。
`, [
    ['完整範例', String.raw`import re
from dataclasses import dataclass
from collections import defaultdict

RPT = """
  Startpoint: u_ctrl/state_reg[1]
  Endpoint: u_aes/round_reg[3]
  Path Group: CLK
  slack (VIOLATED)                         -0.052
  Startpoint: u_dma/addr_reg[5]
  Endpoint: u_aes/key_reg[17]
  Path Group: CLK
  slack (VIOLATED)                         -0.118
  Startpoint: u_sha/w_reg[2]
  Endpoint: u_sha/h_reg[0]
  Path Group: CLK_CRY
  slack (MET)                               0.031
  Startpoint: u_dma/cnt_reg[0]
  Endpoint: u_dma/cnt_reg[9]
  Path Group: CLK
  slack (VIOLATED)                         -0.007
"""

@dataclass
class TimingPath:
    start: str
    end: str
    group: str
    slack: float

    @property
    def module(self):
        return self.end.split("/")[0]

class TimingReport:
    PAT = re.compile(r"Startpoint:\s+(\S+)\s+Endpoint:\s+(\S+)\s+Path Group:\s+(\S+)\s+slack \(\w+\)\s+(-?[\d.]+)")

    def __init__(self, text):
        self.paths = [TimingPath(s, e, g, float(v)) for s, e, g, v in self.PAT.findall(text)]

    @property
    def violations(self):
        return [p for p in self.paths if p.slack < 0]

    @property
    def wns(self):
        return min(p.slack for p in self.paths)

    @property
    def tns(self):
        return sum(p.slack for p in self.violations)

    def by_module(self):
        d = defaultdict(list)
        for p in self.violations:
            d[p.module].append(p.slack)
        return dict(d)

rpt = TimingReport(RPT)
print(f"路徑 {len(rpt.paths)} 條，違規 {len(rpt.violations)} 條，WNS {rpt.wns:.3f}，TNS {rpt.tns:.3f}")
for mod, s in sorted(rpt.by_module().items(), key=lambda kv: min(kv[1])):
    print(f"  {mod:<6} 違規 {len(s)} 條，最差 {min(s):.3f}")
print("最差的路徑：")
for p in sorted(rpt.violations, key=lambda p: p.slack)[:2]:
    print(f"  {p.slack:+.3f}  {p.start} -> {p.end}")`]
  ], [
    ['在 TimingReport 加上 groups() 方法，回傳每個 Path Group 的 WNS。', String.raw`# 接在上面的範例後面執行
def groups(self):
    out = {}
    for p in self.paths:
        out[p.group] = min(out.get(p.group, p.slack), p.slack)
    return out
TimingReport.groups = groups
print(rpt.groups())`]
  ]);
})();
// ================= Python 資料結構（課本章節：用 OOP 自己實作） =================
(() => {
  const PY = window.PY = window.PY || {};
  const T = PY.LESSONS = PY.LESSONS || [];
  const L = (sec, id, title, h, code = [], ex = []) => T.push({ sec, id, title, h, code, ex });

  L('ds', 'dsmap', '資料結構總覽：課本會出現哪些', String.raw`
= 資料結構是「**資料怎麼存放，才能讓需要的操作變快**」。資料結構課本（例如 Data Structures and Algorithms in Python、Cormen 演算法導論的資料結構部分）的章節大致固定。本單元用前面學的 **OOP 自己實作每一種**，再對照 Python 內建或標準函式庫的現成工具。

## 課本章節與本頁對照
| 章節 | 資料結構 | 核心操作 | Python 現成工具 |
| 1 | 陣列 / 動態陣列 | 索引 O(1)、尾端加入均攤 O(1) | list |
| 2 | **堆疊 Stack**（LIFO） | push / pop O(1) | list |
| 3 | **佇列 Queue**（FIFO）、環形佇列、雙向佇列 | enqueue / dequeue O(1) | collections.deque |
| 4 | **鏈結串列 Linked List**（單向、雙向、環狀） | 已知節點插入刪除 O(1)，搜尋 O(n) | 無（deque 內部是區塊鏈結串列） |
| 5 | **雜湊表 Hash Table** | 查詢 / 插入 / 刪除平均 O(1) | dict、set |
| 6 | **樹 Tree**、二元樹走訪（前序、中序、後序、層序） | 走訪 O(n) | 無 |
| 7 | **二元搜尋樹 BST**、平衡樹（AVL、紅黑樹） | 搜尋 O(log n)～O(n) | 無（可用 bisect + 排序串列） |
| 8 | **堆積 Heap / 優先佇列** | 取最小 O(1)、插入 / 刪除 O(log n) | heapq |
| 9 | **圖 Graph**（鄰接矩陣 / 鄰接串列、BFS、DFS、拓撲排序、最短路徑、最小生成樹） | 走訪 O(V + E) | 無（networkx 套件） |
| 10 | **Trie 字首樹**、**併查集 Union-Find** | 字首查詢 O(長度)、合併 / 查找近 O(1) | 無 |

## 怎麼選資料結構
- 要**依位置存取** → list。
- 要**後進先出**（復原、括號配對、DFS、函式呼叫） → 堆疊。
- 要**先進先出**（排程、BFS、緩衝區） → 佇列。
- 要**快速查「有沒有、對應到什麼」** → dict / set（雜湊）。
- 要**一直拿最小 / 最大** → heap。
- 要**有序且能範圍查詢** → 平衡 BST（或排序串列 + bisect）。
- 要表示**關係、網路、相依** → 圖。

> 和 IC 的對照：FIFO 就是佇列；呼叫堆疊、return address stack 就是堆疊；cache 的 tag 比對就是雜湊的概念；netlist 是圖，STA 對 DAG 做拓撲排序求 arrival time；繞線是圖上的最短路徑。
`, [
    ['複雜度實測：list vs deque vs set', String.raw`import time
from collections import deque

n = 20000
t0 = time.perf_counter()
a = []
for i in range(n):
    a.insert(0, i)            # list 前端插入 O(n)
t1 = time.perf_counter()
d = deque()
for i in range(n):
    d.appendleft(i)           # deque 前端插入 O(1)
t2 = time.perf_counter()
print(f"前端插入 {n} 次：list {1000*(t1-t0):.1f} ms，deque {1000*(t2-t1):.1f} ms")

data = list(range(n))
s = set(data)
t0 = time.perf_counter()
hits = sum(1 for x in range(0, 2 * n, 7) if x in data)     # list 搜尋 O(n)
t1 = time.perf_counter()
hits2 = sum(1 for x in range(0, 2 * n, 7) if x in s)       # set 搜尋 O(1)
t2 = time.perf_counter()
print(f"成員查詢：list {1000*(t1-t0):.1f} ms，set {1000*(t2-t1):.2f} ms，結果相同 {hits == hits2}")`]
  ]);

  L('ds', 'stack', '堆疊 Stack：LIFO 與經典應用', String.raw`
= **堆疊**只能從「頂端」放入（push）與取出（pop），**後進先出（LIFO）**。Python 用 list 的 «append / pop» 就是 O(1) 的堆疊。課本的經典應用：**括號配對、中序轉後序（infix → postfix）、後序運算式求值、函式呼叫堆疊、DFS、復原（undo）**。

## 操作
| 操作 | 說明 | 複雜度 |
| push(x) | 放到頂端 | O(1) |
| pop() | 取出頂端 | O(1) |
| peek() | 看頂端但不取出 | O(1) |
| is_empty() | 是否為空 | O(1) |

## 中序轉後序（Shunting-yard，調度場演算法）
- 數字直接輸出。
- 運算子：堆疊頂端的運算子**優先權大於等於**自己（左結合）就先彈出輸出，再把自己推入。
- 左括號推入；遇到右括號就一直彈出到左括號。
- 後序運算式求值：數字推入，遇到運算子就彈出兩個運算元計算再推回。
`, [
    ['用類別實作堆疊與括號配對', String.raw`class Stack:
    def __init__(self):
        self._items = []
    def push(self, x):
        self._items.append(x)
    def pop(self):
        if not self._items:
            raise IndexError("pop from empty stack")
        return self._items.pop()
    def peek(self):
        return self._items[-1]
    def is_empty(self):
        return not self._items
    def __len__(self):
        return len(self._items)

def balanced(text):
    pairs = {")": "(", "]": "[", "}": "{"}
    s = Stack()
    for ch in text:
        if ch in "([{":
            s.push(ch)
        elif ch in pairs:
            if s.is_empty() or s.pop() != pairs[ch]:
                return False
    return s.is_empty()

for t in ["assign y = (a & {b[3:0], c});", "if (a[0) )", "{[()()]}", "(("]:
    print(f"{t!r:35} {balanced(t)}")`],
    ['中序轉後序與求值', String.raw`import re

PREC = {"+": 1, "-": 1, "*": 2, "/": 2, "^": 3}

def to_postfix(expr):
    out, ops = [], []
    for tok in re.findall(r"\d+|[-+*/^()]", expr):
        if tok.isdigit():
            out.append(tok)
        elif tok == "(":
            ops.append(tok)
        elif tok == ")":
            while ops[-1] != "(":
                out.append(ops.pop())
            ops.pop()
        else:
            while ops and ops[-1] != "(" and (PREC[ops[-1]] > PREC[tok] or
                                              (PREC[ops[-1]] == PREC[tok] and tok != "^")):
                out.append(ops.pop())
            ops.append(tok)
    while ops:
        out.append(ops.pop())
    return out

def eval_postfix(tokens):
    st = []
    for t in tokens:
        if t.isdigit():
            st.append(int(t))
        else:
            b, a = st.pop(), st.pop()
            st.append({"+": a + b, "-": a - b, "*": a * b, "/": a / b, "^": a ** b}[t])
    return st[0]

for e in ["3 + 4 * 2", "(3 + 4) * 2", "2 ^ 3 ^ 2", "10 - 4 - 3"]:
    pf = to_postfix(e)
    print(f"{e:<14} → {' '.join(pf):<16} = {eval_postfix(pf)}")`]
  ], [
    ['用堆疊把一個十進位整數轉成任意進位（2～16）的字串。', String.raw`def to_base(n, base):
    digits = "0123456789ABCDEF"
    st = []
    while n > 0:
        st.append(digits[n % base])
        n //= base
    return "".join(reversed(st)) or "0"
print(to_base(255, 2), to_base(255, 16), to_base(100, 8))`]
  ]);

  L('ds', 'queue', '佇列 Queue：FIFO、環形佇列與 deque', String.raw`
= **佇列**從尾端加入（enqueue）、從前端取出（dequeue），**先進先出（FIFO）**。注意：**用 list.pop(0) 當佇列是 O(n)**，因為後面元素都要往前移。課本的標準做法是**環形佇列（circular queue）**：固定大小的陣列加上 head、tail 指標，繞回開頭重複使用——這和硬體 FIFO 的讀寫指標完全一樣。Python 實務上用 «collections.deque»。

## 環形佇列的重點
- «head»：下一個要讀的位置；«tail»：下一個要寫的位置；都用 «(i + 1) % capacity» 繞回。
- **滿與空的判斷**：兩者都是 head == tail，常見三種解法：多存一個 count、浪費一格、或指標多一個位元（硬體 FIFO 的做法）。
- 其他變形：**雙向佇列 deque**（兩端都能進出）、**優先佇列**（見 heap 單元）。

## 應用
BFS、作業系統行程排程、印表機佇列、生產者與消費者緩衝區、網路封包緩衝。
`, [
    ['環形佇列（多一位元的指標，和硬體 FIFO 一樣）', String.raw`class CircularQueue:
    def __init__(self, depth):
        assert depth & (depth - 1) == 0, "深度須為 2 的冪次"
        self.depth = depth
        self.mem = [None] * depth
        self.wptr = 0            # 指標多一個位元：範圍 0 ~ 2*depth-1
        self.rptr = 0

    def empty(self):
        return self.wptr == self.rptr

    def full(self):
        # 位址相同但最高位元不同 → 滿
        return (self.wptr ^ self.rptr) == self.depth

    def enqueue(self, x):
        if self.full():
            raise OverflowError("queue full")
        self.mem[self.wptr % self.depth] = x
        self.wptr = (self.wptr + 1) % (2 * self.depth)

    def dequeue(self):
        if self.empty():
            raise IndexError("queue empty")
        x = self.mem[self.rptr % self.depth]
        self.rptr = (self.rptr + 1) % (2 * self.depth)
        return x

    def __len__(self):
        return (self.wptr - self.rptr) % (2 * self.depth)

q = CircularQueue(4)
for i in range(4):
    q.enqueue(i)
print("滿？", q.full(), "長度", len(q))
print(q.dequeue(), q.dequeue())
q.enqueue(10); q.enqueue(11)          # 寫指標繞回開頭
print([q.dequeue() for _ in range(len(q))], "空？", q.empty())`],
    ['collections.deque 與模擬排隊', String.raw`from collections import deque
import random

d = deque([1, 2, 3])
d.append(4); d.appendleft(0)
print(d, d.popleft(), d.pop(), d)
d.rotate(1)
print("rotate:", d)

window = deque(maxlen=3)              # 固定長度：自動丟掉最舊的（移動平均）
for x in [10, 20, 30, 40, 50]:
    window.append(x)
    print(list(window), sum(window) / len(window))

# 模擬：每個時脈 30% 機率來一個請求，每 3 個時脈服務一個
rng = random.Random(1)
q, served, max_len = deque(), 0, 0
for cycle in range(100):
    if rng.random() < 0.3:
        q.append(cycle)
    if cycle % 3 == 0 and q:
        q.popleft(); served += 1
    max_len = max(max_len, len(q))
print("服務", served, "個，佇列最長", max_len, "→ FIFO 深度至少要", max_len)`]
  ], [
    ['用兩個堆疊實作一個佇列（課本經典題），enqueue 與 dequeue 均攤 O(1)。', String.raw`class QueueBy2Stacks:
    def __init__(self):
        self.inbox, self.outbox = [], []
    def enqueue(self, x):
        self.inbox.append(x)
    def dequeue(self):
        if not self.outbox:
            while self.inbox:
                self.outbox.append(self.inbox.pop())
        return self.outbox.pop()
q = QueueBy2Stacks()
for i in range(3): q.enqueue(i)
print(q.dequeue()); q.enqueue(3)
print(q.dequeue(), q.dequeue(), q.dequeue())`]
  ]);

  L('ds', 'linked', '鏈結串列 Linked List：單向、雙向與經典題', String.raw`
= **鏈結串列**由**節點（node）**組成，每個節點存資料與指向下一個節點的參考（指標）。不需要連續記憶體，**已知位置時插入或刪除是 O(1)**，但**沒辦法用索引直接存取，搜尋是 O(n)**。Python 的變數本身就是參考，所以 «node.next = other» 就是指標。

## 種類
| 種類 | 說明 |
| 單向 Singly | 每個節點只有 next |
| 雙向 Doubly | 有 prev 和 next，可以雙向走、O(1) 刪除自己 |
| 環狀 Circular | 最後一個節點指回開頭 |
| 有 dummy / sentinel 節點 | 開頭放一個假節點，插入刪除不用特判空串列 |

## 與陣列比較
| 操作 | 陣列（list） | 鏈結串列 |
| 索引存取 | O(1) | O(n) |
| 前端插入 | O(n) | O(1) |
| 已知節點後插入 / 刪除 | O(n) | O(1) |
| 記憶體 | 連續、快取友善 | 分散、每個節點多存指標 |

## 課本 / 面試經典題
反轉串列、找中間節點（快慢指標）、偵測環（Floyd 龜兔賽跑）、合併兩個排序串列、刪除倒數第 k 個節點、**LRU cache（雙向串列 + dict）**。
`, [
    ['單向鏈結串列與經典操作', String.raw`class Node:
    def __init__(self, val, next=None):
        self.val = val
        self.next = next

class LinkedList:
    def __init__(self, values=()):
        self.head = None
        for v in reversed(list(values)):
            self.push_front(v)

    def push_front(self, v):
        self.head = Node(v, self.head)

    def __iter__(self):
        cur = self.head
        while cur:
            yield cur.val
            cur = cur.next

    def __repr__(self):
        return " -> ".join(map(str, self)) + " -> None"

    def find(self, v):
        for i, x in enumerate(self):
            if x == v:
                return i
        return -1

    def delete(self, v):
        dummy = Node(None, self.head)          # dummy 節點：不用特判刪除開頭
        cur = dummy
        while cur.next:
            if cur.next.val == v:
                cur.next = cur.next.next
                break
            cur = cur.next
        self.head = dummy.next

    def reverse(self):
        prev, cur = None, self.head
        while cur:
            cur.next, prev, cur = prev, cur, cur.next
        self.head = prev

    def middle(self):                          # 快慢指標
        slow = fast = self.head
        while fast and fast.next:
            slow, fast = slow.next, fast.next.next
        return slow.val

ll = LinkedList([1, 2, 3, 4, 5])
print(ll, "中間：", ll.middle(), "3 在索引", ll.find(3))
ll.delete(1); ll.delete(4)
print(ll)
ll.reverse()
print(ll)

def has_cycle(head):                           # Floyd 龜兔賽跑
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:
            return True
    return False
a = LinkedList([1, 2, 3, 4])
a.head.next.next.next.next = a.head.next       # 4 指回 2 製造環
print("有環？", has_cycle(a.head), has_cycle(LinkedList([1, 2]).head))`],
    ['雙向鏈結串列 + dict 實作 LRU cache', String.raw`class DNode:
    __slots__ = ("key", "val", "prev", "next")
    def __init__(self, key=None, val=None):
        self.key, self.val, self.prev, self.next = key, val, None, None

class LRUCache:
    """get / put 都是 O(1)：dict 找節點，雙向串列維持使用順序"""
    def __init__(self, capacity):
        self.cap = capacity
        self.map = {}
        self.head, self.tail = DNode(), DNode()      # 兩個 sentinel
        self.head.next, self.tail.prev = self.tail, self.head

    def _remove(self, n):
        n.prev.next, n.next.prev = n.next, n.prev

    def _add_front(self, n):
        n.next, n.prev = self.head.next, self.head
        self.head.next.prev = n
        self.head.next = n

    def get(self, key):
        if key not in self.map:
            return None                              # miss
        n = self.map[key]
        self._remove(n); self._add_front(n)          # 變成最近使用
        return n.val

    def put(self, key, val):
        if key in self.map:
            self._remove(self.map[key])
        n = DNode(key, val)
        self.map[key] = n
        self._add_front(n)
        if len(self.map) > self.cap:
            lru = self.tail.prev                     # 最久沒用的在尾端
            self._remove(lru)
            del self.map[lru.key]
            print(f"  evict {lru.key:#x}")

cache = LRUCache(2)
for op, addr in [("put", 0x100), ("put", 0x200), ("get", 0x100), ("put", 0x300), ("get", 0x200), ("get", 0x100)]:
    if op == "put":
        cache.put(addr, f"line{addr:#x}")
        print("put", hex(addr))
    else:
        print("get", hex(addr), "→", cache.get(addr))`]
  ], [
    ['合併兩個已排序的鏈結串列（使用上面的 Node 與 LinkedList）。', String.raw`# 先執行「單向鏈結串列與經典操作」
def merge_sorted(a, b):
    dummy = tail = Node(None)
    while a and b:
        if a.val <= b.val:
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b
    return dummy.next
r = LinkedList()
r.head = merge_sorted(LinkedList([1, 4, 7]).head, LinkedList([2, 3, 8, 9]).head)
print(r)`]
  ]);

  L('ds', 'hash', '雜湊表 Hash Table：dict 背後的原理', String.raw`
= **雜湊表**用**雜湊函式**把 key 轉成陣列索引，查詢、插入、刪除**平均 O(1)**。不同 key 映射到同一格叫**碰撞（collision）**，課本的兩種處理方式：**鏈結法（chaining，每格放一個串列）**與**開放定址法（open addressing，線性探測、二次探測、雙重雜湊）**。Python 的 dict 與 set 用的是開放定址法。

## 重要觀念
- **負載因子 α = 元素數 / 格數**：α 太大碰撞變多，超過門檻（例如 0.75 或 2/3）就**擴容（rehash）**成兩倍，均攤仍是 O(1)。
- **好的雜湊函式**：分布均勻、計算快。最壞情況（全部碰撞）會退化成 O(n)。
- **key 必須不可變（hashable）**：int、str、tuple 可以；list、dict 不行。自訂類別要實作 «__hash__» 與 «__eq__»，且相等的物件雜湊值必須相同。
- 開放定址法**刪除時不能直接清空**，要放「墓碑（tombstone）」標記，否則會切斷探測鏈。

> 和 IC 的對照：cache 的 index 就是取位址的部分位元當作「雜湊」；set-associative 的多路（way）類似鏈結法裡每格放多個元素。
`, [
    ['鏈結法雜湊表（含擴容）', String.raw`class HashMap:
    def __init__(self, capacity=8):
        self.buckets = [[] for _ in range(capacity)]
        self.size = 0

    def _index(self, key):
        return hash(key) % len(self.buckets)

    def put(self, key, val):
        b = self.buckets[self._index(key)]
        for i, (k, _) in enumerate(b):
            if k == key:
                b[i] = (key, val)
                return
        b.append((key, val))
        self.size += 1
        if self.size / len(self.buckets) > 0.75:     # 負載因子超過門檻就擴容
            self._resize(2 * len(self.buckets))

    def get(self, key, default=None):
        for k, v in self.buckets[self._index(key)]:
            if k == key:
                return v
        return default

    def remove(self, key):
        b = self.buckets[self._index(key)]
        for i, (k, _) in enumerate(b):
            if k == key:
                del b[i]
                self.size -= 1
                return True
        return False

    def _resize(self, cap):
        old = [kv for b in self.buckets for kv in b]
        self.buckets = [[] for _ in range(cap)]
        self.size = 0
        for k, v in old:
            self.put(k, v)
        print(f"  擴容到 {cap} 格")

    def __len__(self):
        return self.size

m = HashMap(4)
for name, addr in [("CTRL", 0x00), ("STATUS", 0x04), ("KEY0", 0x10), ("KEY1", 0x14), ("DIN", 0x20)]:
    m.put(name, addr)
print(len(m), hex(m.get("KEY1")), m.get("NOPE", "不存在"))
m.remove("KEY0")
print(len(m), [len(b) for b in m.buckets])`],
    ['開放定址（線性探測）與墓碑', String.raw`EMPTY, TOMB = object(), object()

class LinearProbeMap:
    def __init__(self, cap=8):
        self.keys = [EMPTY] * cap
        self.vals = [None] * cap

    def _probe(self, key):
        i = hash(key) % len(self.keys)
        while True:
            yield i
            i = (i + 1) % len(self.keys)

    def put(self, key, val):                       # 為了簡潔，不做擴容
        first_tomb = None
        for i in self._probe(key):
            k = self.keys[i]
            if k is TOMB and first_tomb is None:
                first_tomb = i
            elif k is EMPTY:
                j = first_tomb if first_tomb is not None else i
                self.keys[j], self.vals[j] = key, val
                return
            elif k is not TOMB and k == key:
                self.vals[i] = val
                return

    def get(self, key):
        for i in self._probe(key):
            k = self.keys[i]
            if k is EMPTY:
                return None                        # 碰到空格才停止
            if k is not TOMB and k == key:
                return self.vals[i]

    def delete(self, key):
        for i in self._probe(key):
            k = self.keys[i]
            if k is EMPTY:
                return
            if k is not TOMB and k == key:
                self.keys[i] = TOMB                # 不能放 EMPTY，否則後面的 key 會找不到
                return

m = LinearProbeMap(8)
for k in [0, 8, 16]:            # 整數的 hash 是自己 → 三個都碰撞在第 0 格
    m.put(k, f"v{k}")
print([k if isinstance(k, int) else "-" for k in m.keys[:4]])
m.delete(8)
print("刪除 8 後還找得到 16 嗎？", m.get(16))`]
  ], [
    ['用 dict 在 O(n) 內解「兩數之和」：找出串列中和為 target 的兩個索引。', String.raw`def two_sum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        if target - x in seen:
            return seen[target - x], i
        seen[x] = i
print(two_sum([2, 7, 11, 15], 9), two_sum([3, 2, 4], 6))`]
  ]);

  L('ds', 'tree', '樹與二元搜尋樹 BST：走訪、插入、刪除', String.raw`
= **樹**是沒有環的階層結構：一個**根（root）**，每個節點有零或多個**子節點**，沒有子節點的叫**葉（leaf）**。**二元樹**每個節點最多兩個子節點。**二元搜尋樹（BST）**滿足「**左子樹都比自己小、右子樹都比自己大**」，所以**中序走訪會得到排序好的結果**，搜尋、插入、刪除是 **O(h)**，h 是樹高。

## 名詞
| 名詞 | 意義 |
| 深度 depth | 從根到該節點的邊數 |
| 高度 height | 從該節點到最深葉子的邊數 |
| 滿二元樹 full | 每個節點有 0 或 2 個子節點 |
| 完全二元樹 complete | 除了最後一層都填滿，最後一層靠左（heap 用這種） |
| 平衡 balanced | 左右子樹高度差有上限，樹高 O(log n) |

## 四種走訪
| 走訪 | 順序 | 用途 |
| 前序 preorder | 根 → 左 → 右 | 複製樹、輸出運算式的前序 |
| 中序 inorder | 左 → 根 → 右 | BST 得到排序結果 |
| 後序 postorder | 左 → 右 → 根 | 刪除樹、計算目錄大小、運算式求值 |
| 層序 level-order | 一層一層（用佇列） | 印出樹的形狀、BFS |

## BST 刪除的三種情況
1. 葉節點：直接刪除。
2. 只有一個子節點：用子節點取代自己。
3. 有兩個子節點：用**中序後繼者（右子樹最小值）**取代自己的值，再刪除那個後繼者。

! 依序插入已排好的資料，BST 會退化成一條鏈結串列，樹高 n、操作變 O(n)。所以實務上用**自平衡樹**：**AVL 樹**（嚴格平衡，靠旋轉）、**紅黑樹**（C++ std::map、Java TreeMap、Linux 排程器使用）。
`, [
    ['BST：插入、搜尋、刪除與四種走訪', String.raw`from collections import deque

class TreeNode:
    def __init__(self, key):
        self.key, self.left, self.right = key, None, None

class BST:
    def __init__(self, keys=()):
        self.root = None
        for k in keys:
            self.insert(k)

    def insert(self, key):
        def _ins(n, key):
            if n is None:
                return TreeNode(key)
            if key < n.key:
                n.left = _ins(n.left, key)
            elif key > n.key:
                n.right = _ins(n.right, key)
            return n
        self.root = _ins(self.root, key)

    def search(self, key):
        n = self.root
        while n and n.key != key:
            n = n.left if key < n.key else n.right
        return n is not None

    def delete(self, key):
        def _del(n, key):
            if n is None:
                return None
            if key < n.key:
                n.left = _del(n.left, key)
            elif key > n.key:
                n.right = _del(n.right, key)
            else:
                if n.left is None:
                    return n.right
                if n.right is None:
                    return n.left
                succ = n.right                     # 中序後繼者：右子樹最左
                while succ.left:
                    succ = succ.left
                n.key = succ.key
                n.right = _del(n.right, succ.key)
            return n
        self.root = _del(self.root, key)

    def inorder(self, n="root"):
        n = self.root if n == "root" else n
        if n is None:
            return []
        return self.inorder(n.left) + [n.key] + self.inorder(n.right)

    def preorder(self, n="root"):
        n = self.root if n == "root" else n
        if n is None:
            return []
        return [n.key] + self.preorder(n.left) + self.preorder(n.right)

    def postorder(self, n="root"):
        n = self.root if n == "root" else n
        if n is None:
            return []
        return self.postorder(n.left) + self.postorder(n.right) + [n.key]

    def levels(self):
        out, q = [], deque([self.root] if self.root else [])
        while q:
            out.append([n.key for n in q])
            q = deque(c for n in q for c in (n.left, n.right) if c)
        return out

    def height(self, n="root"):
        n = self.root if n == "root" else n
        return -1 if n is None else 1 + max(self.height(n.left), self.height(n.right))

t = BST([50, 30, 70, 20, 40, 60, 80, 35])
print("中序", t.inorder())
print("前序", t.preorder())
print("後序", t.postorder())
print("層序", t.levels(), "高度", t.height())
print("找 40：", t.search(40), "找 45：", t.search(45))
t.delete(30)                                       # 有兩個子節點的情況
print("刪 30 後層序", t.levels())
skew = BST(range(1, 11))
print("依序插入 1~10 的樹高：", skew.height(), "（退化成鏈結串列）")`],
    ['運算式樹（後序求值）', String.raw`class Expr:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right

    def evaluate(self):                    # 後序：先算子樹再算自己
        if self.left is None:
            return self.val
        a, b = self.left.evaluate(), self.right.evaluate()
        return {"+": a + b, "-": a - b, "*": a * b}[self.val]

    def infix(self):                       # 中序：加上括號
        if self.left is None:
            return str(self.val)
        return f"({self.left.infix()} {self.val} {self.right.infix()})"

# (3 + 4) * (5 - 2)
tree = Expr("*", Expr("+", Expr(3), Expr(4)), Expr("-", Expr(5), Expr(2)))
print(tree.infix(), "=", tree.evaluate())`]
  ], [
    ['寫一個函式判斷一棵二元樹是否為合法的 BST（提示：遞迴時傳入上下界）。', String.raw`# 先執行「BST」範例
def is_bst(n, lo=float("-inf"), hi=float("inf")):
    if n is None:
        return True
    if not lo < n.key < hi:
        return False
    return is_bst(n.left, lo, n.key) and is_bst(n.right, n.key, hi)
print(is_bst(t.root))
t.root.left.key = 999          # 破壞規則
print(is_bst(t.root))`]
  ]);

  L('ds', 'heap', '堆積 Heap 與優先佇列', String.raw`
= **二元堆積**是一棵**完全二元樹**，滿足**堆積性質**：最小堆積（min-heap）中**父節點 ≤ 子節點**，所以**最小值永遠在根**。因為是完全二元樹，可以**直接存在陣列裡**，不需要指標：索引 i 的子節點是 **2i+1、2i+2**，父節點是 **(i−1)//2**。它是實作**優先佇列**最常用的方式。

## 操作
| 操作 | 做法 | 複雜度 |
| peek 最小值 | 看 a[0] | O(1) |
| push | 放到最後，往上浮（sift up） | O(log n) |
| pop 最小值 | 最後一個搬到根，往下沉（sift down） | O(log n) |
| heapify（建堆） | 從最後一個非葉節點往前做 sift down | **O(n)**（不是 O(n log n)） |

## 應用
- **heap sort**（專題 1）、**Dijkstra / A***（專題 2 的 heapq）。
- **Top-K**：找最大的 k 個，用大小為 k 的最小堆積，O(n log k)。
- **合併 k 個排序串列**、作業系統排程、事件驅動模擬器（Verilog 模擬器的事件佇列就是依時間排序的優先佇列）。

> Python 的 «heapq» 是**最小堆積**，直接操作 list。要最大堆積就存負值，或存 «(優先權, 計數, 資料)» 的 tuple。
`, [
    ['自己實作最小堆積', String.raw`class MinHeap:
    def __init__(self, items=()):
        self.a = list(items)
        for i in range(len(self.a) // 2 - 1, -1, -1):   # heapify O(n)
            self._down(i)

    def _up(self, i):
        a = self.a
        while i > 0:
            p = (i - 1) // 2
            if a[i] >= a[p]:
                break
            a[i], a[p] = a[p], a[i]
            i = p

    def _down(self, i):
        a, n = self.a, len(self.a)
        while True:
            s, l, r = i, 2 * i + 1, 2 * i + 2
            if l < n and a[l] < a[s]: s = l
            if r < n and a[r] < a[s]: s = r
            if s == i:
                return
            a[i], a[s] = a[s], a[i]
            i = s

    def push(self, x):
        self.a.append(x)
        self._up(len(self.a) - 1)

    def pop(self):
        a = self.a
        a[0], a[-1] = a[-1], a[0]
        x = a.pop()
        if a:
            self._down(0)
        return x

    def peek(self):
        return self.a[0]

    def __len__(self):
        return len(self.a)

h = MinHeap([9, 4, 7, 1, 8, 2])
print("陣列形式", h.a, "最小", h.peek())
h.push(0)
print([h.pop() for _ in range(len(h))])`],
    ['heapq：Top-K 與事件驅動模擬', String.raw`import heapq, random

slacks = [round(random.uniform(-0.3, 0.5), 3) for _ in range(1000)]
print("最差 5 條", heapq.nsmallest(5, slacks))

def top_k(stream, k):                      # 用大小 k 的最小堆積找最大的 k 個
    h = []
    for x in stream:
        if len(h) < k:
            heapq.heappush(h, x)
        elif x > h[0]:
            heapq.heapreplace(h, x)
    return sorted(h, reverse=True)
print("最大 3 個", top_k([5, 1, 9, 3, 7, 6, 8], 3))

# 事件驅動模擬：(時間, 順序, 事件)
events = []
seq = 0
def schedule(t, what):
    global seq
    heapq.heappush(events, (t, seq, what)); seq += 1
schedule(10, "clk posedge"); schedule(3, "rst_n 拉高"); schedule(10, "din 改變"); schedule(5, "clk negedge")
while events:
    t, _, what = heapq.heappop(events)
    print(f"t={t:3d}  {what}")`]
  ], [
    ['用 heapq 合併 k 個已排序的串列。', String.raw`import heapq
def merge_k(lists):
    h = [(lst[0], i, 0) for i, lst in enumerate(lists) if lst]
    heapq.heapify(h)
    out = []
    while h:
        v, i, j = heapq.heappop(h)
        out.append(v)
        if j + 1 < len(lists[i]):
            heapq.heappush(h, (lists[i][j + 1], i, j + 1))
    return out
print(merge_k([[1, 4, 9], [2, 3, 10], [0, 7]]))`]
  ]);

  L('ds', 'graph', '圖 Graph：表示法、BFS / DFS、拓撲排序、最短路徑、最小生成樹', String.raw`
= **圖 G = (V, E)** 由頂點和邊組成，可以是**有向 / 無向**、**有權重 / 無權重**。它是課本最後也最重要的章節：網路、相依關係、地圖、電路 netlist 都是圖。

## 兩種表示法
| 表示法 | 空間 | 查「u 和 v 相鄰嗎」 | 走訪所有鄰居 | 適合 |
| 鄰接矩陣 | O(V²) | O(1) | O(V) | 稠密圖 |
| 鄰接串列（dict of list） | O(V + E) | O(度數) | O(度數) | **稀疏圖（大多數情況）** |

## 課本演算法一覽
| 演算法 | 用途 | 複雜度 |
| BFS | 無權重最短路徑、分層 | O(V + E) |
| DFS | 連通元件、找環、拓撲排序 | O(V + E) |
| 拓撲排序（Kahn） | DAG 的相依順序（編譯順序、STA 的計算順序） | O(V + E) |
| Dijkstra | 非負權重單源最短路徑 | O(E log V) |
| Bellman-Ford | 可處理負權重、偵測負環 | O(VE) |
| Floyd-Warshall | 所有點對最短路徑 | O(V³) |
| Prim / Kruskal | 最小生成樹（MST） | O(E log V) |

> 和 IC 的對照：**STA 把電路看成 DAG，依拓撲順序計算每個節點的 arrival time（最長路徑）**；clock tree / 電源網路的連線可以用 MST 估計線長；繞線是格點圖上的最短路徑（見專題 2）。
`, [
    ['鄰接串列、BFS、DFS 與拓撲排序', String.raw`from collections import deque, defaultdict

class Graph:
    def __init__(self, directed=False):
        self.adj = defaultdict(list)
        self.directed = directed

    def add_edge(self, u, v, w=1):
        self.adj[u].append((v, w))
        if not self.directed:
            self.adj[v].append((u, w))
        else:
            self.adj[v]                     # 確保 v 也在圖中

    def bfs(self, s):
        dist, q = {s: 0}, deque([s])
        while q:
            u = q.popleft()
            for v, _ in self.adj[u]:
                if v not in dist:
                    dist[v] = dist[u] + 1
                    q.append(v)
        return dist

    def dfs(self, s, seen=None):
        seen = seen if seen is not None else []
        seen.append(s)
        for v, _ in self.adj[s]:
            if v not in seen:
                self.dfs(v, seen)
        return seen

    def topo_sort(self):                    # Kahn 演算法
        indeg = {u: 0 for u in self.adj}
        for u in self.adj:
            for v, _ in self.adj[u]:
                indeg[v] += 1
        q = deque(u for u in self.adj if indeg[u] == 0)
        order = []
        while q:
            u = q.popleft()
            order.append(u)
            for v, _ in self.adj[u]:
                indeg[v] -= 1
                if indeg[v] == 0:
                    q.append(v)
        if len(order) != len(self.adj):
            raise ValueError("圖中有環，無法拓撲排序")
        return order

g = Graph()
for u, v in [("A", "B"), ("A", "C"), ("B", "D"), ("C", "D"), ("D", "E")]:
    g.add_edge(u, v)
print("BFS 距離", g.bfs("A"))
print("DFS 順序", g.dfs("A"))

# 有向無環圖：模組的編譯相依（先編被依賴的）
dep = Graph(directed=True)
for a, b in [("defines", "alu"), ("defines", "regfile"), ("alu", "core"), ("regfile", "core"), ("core", "soc_top")]:
    dep.add_edge(a, b)
print("編譯順序", dep.topo_sort())`],
    ['STA 小模型：DAG 上的最長路徑（arrival time）', String.raw`from collections import defaultdict, deque

# 節點是 cell 的輸出，邊的權重是延遲（ns）
edges = [("in", "u1", 0.2), ("in", "u2", 0.3), ("u1", "u3", 0.4), ("u2", "u3", 0.1),
         ("u3", "u4", 0.5), ("u2", "u4", 0.9), ("u4", "ff_D", 0.2)]
adj, indeg = defaultdict(list), defaultdict(int)
for u, v, d in edges:
    adj[u].append((v, d))
    indeg[v] += 1
    indeg[u] += 0                      # 確保起點也在 indeg 裡
q = deque(n for n in indeg if indeg[n] == 0)
arrival, prev = {n: 0.0 for n in indeg}, {}
while q:
    u = q.popleft()
    for v, d in adj[u]:
        if arrival[u] + d > arrival[v]:
            arrival[v] = arrival[u] + d
            prev[v] = u
        indeg[v] -= 1
        if indeg[v] == 0:
            q.append(v)
path, n = [], "ff_D"
while n in prev:
    path.append(n); n = prev[n]
path.append(n)
period, setup = 1.6, 0.1
print("critical path：", " → ".join(reversed(path)))
print(f"arrival = {arrival['ff_D']:.2f} ns，slack = {period - setup - arrival['ff_D']:.2f} ns")`],
    ['Dijkstra 與 Kruskal 最小生成樹', String.raw`import heapq

edges = [("A", "B", 4), ("A", "C", 2), ("B", "C", 1), ("B", "D", 5),
         ("C", "D", 8), ("C", "E", 10), ("D", "E", 2), ("D", "F", 6), ("E", "F", 3)]
adj = {}
for u, v, w in edges:
    adj.setdefault(u, []).append((v, w))
    adj.setdefault(v, []).append((u, w))

def dijkstra(src):
    dist, pq = {src: 0}, [(0, src)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist[u]:
            continue
        for v, w in adj[u]:
            if d + w < dist.get(v, float("inf")):
                dist[v] = d + w
                heapq.heappush(pq, (d + w, v))
    return dist
print("Dijkstra 從 A：", dict(sorted(dijkstra("A").items())))

parent = {v: v for v in adj}                 # 併查集（下一單元詳細介紹）
def find(x):
    while parent[x] != x:
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x
mst = []
for u, v, w in sorted(edges, key=lambda e: e[2]):    # Kruskal：由小到大選邊，不成環就加入
    ru, rv = find(u), find(v)
    if ru != rv:
        parent[ru] = rv
        mst.append((u, v, w))
print("MST：", mst, "總權重", sum(w for *_, w in mst))`]
  ], [
    ['用 DFS 判斷有向圖是否有環（三色標記：白＝未拜訪、灰＝在遞迴堆疊中、黑＝完成）。', String.raw`def has_cycle(adj):
    color = {u: 0 for u in adj}          # 0 白 1 灰 2 黑
    def dfs(u):
        color[u] = 1
        for v in adj[u]:
            if color[v] == 1 or (color[v] == 0 and dfs(v)):
                return True
        color[u] = 2
        return False
    return any(color[u] == 0 and dfs(u) for u in adj)
print(has_cycle({"a": ["b"], "b": ["c"], "c": []}))
print(has_cycle({"a": ["b"], "b": ["c"], "c": ["a"]}))`]
  ]);

  L('ds', 'trie', 'Trie 字首樹與併查集 Union-Find', String.raw`
= 課本進階章節常見的兩個結構。**Trie（字首樹）**把字串一個字元一個字元存成樹，**查詢、插入只和字串長度有關**，特別擅長「**以某個字首開頭的所有字串**」（自動完成、路由表最長字首匹配）。**併查集（Disjoint Set / Union-Find）**維護「哪些元素屬於同一組」，搭配**路徑壓縮**與**依大小（rank）合併**，操作幾乎是 O(1)（反阿克曼函數 α(n)）。

## Trie
- 每個節點是一個 dict：字元 → 子節點，另外有 «end» 旗標表示某個字串在這裡結束。
- 網路路由器的**最長字首匹配（longest prefix match）**就是二進位 trie，硬體上也常用 TCAM 實作。

## Union-Find
- «find(x)»：找 x 所屬集合的代表（根）；**路徑壓縮**讓走過的節點直接指向根。
- «union(a, b)»：把兩個集合合併；**小的接到大的下面**，樹高不會變大。
- 應用：Kruskal 最小生成樹、連通元件、**netlist 中找哪些 pin 是同一條 net**、影像的連通區域標記。
`, [
    ['Trie：插入、搜尋、字首查詢', String.raw`class Trie:
    def __init__(self):
        self.root = {}

    def insert(self, word):
        n = self.root
        for ch in word:
            n = n.setdefault(ch, {})
        n["$"] = True                      # 結束標記

    def search(self, word):
        n = self._walk(word)
        return n is not None and "$" in n

    def _walk(self, prefix):
        n = self.root
        for ch in prefix:
            if ch not in n:
                return None
            n = n[ch]
        return n

    def starts_with(self, prefix):
        n = self._walk(prefix)
        out = []
        def collect(node, path):
            for ch, child in node.items():
                if ch == "$":
                    out.append(prefix + path)
                else:
                    collect(child, path + ch)
        if n is not None:
            collect(n, "")
        return sorted(out)

t = Trie()
for w in ["aes_core", "aes_key", "aes_sbox", "sha_core", "axi_bridge", "axi_dma"]:
    t.insert(w)
print(t.search("aes_key"), t.search("aes"))
print(t.starts_with("aes"))
print(t.starts_with("axi_"))`],
    ['Union-Find：把連線合併成 net', String.raw`class UnionFind:
    def __init__(self):
        self.parent, self.size = {}, {}

    def find(self, x):
        if x not in self.parent:
            self.parent[x], self.size[x] = x, 1
        root = x
        while self.parent[root] != root:
            root = self.parent[root]
        while self.parent[x] != root:          # 路徑壓縮
            self.parent[x], x = root, self.parent[x]
        return root

    def union(self, a, b):
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return False
        if self.size[ra] < self.size[rb]:      # 小的接到大的下面
            ra, rb = rb, ra
        self.parent[rb] = ra
        self.size[ra] += self.size[rb]
        return True

    def groups(self):
        g = {}
        for x in self.parent:
            g.setdefault(self.find(x), []).append(x)
        return list(g.values())

# 每條線段連接兩個 pin，找出有幾條獨立的 net
wires = [("U1.Y", "U2.A"), ("U2.A", "U3.B"), ("U4.Y", "U5.A"), ("U6.Y", "U6.Y"), ("U3.B", "TP1")]
uf = UnionFind()
for a, b in wires:
    uf.union(a, b)
for i, g in enumerate(uf.groups()):
    print(f"net{i}: {sorted(g)}")`]
  ], [
    ['用 Union-Find 計算二維網格中「1」組成的島嶼數量（上下左右相連算同一個）。', String.raw`# 先執行上面的 UnionFind
grid = ["11000",
        "11010",
        "00011",
        "10000"]
uf = UnionFind()
for r, row in enumerate(grid):
    for c, ch in enumerate(row):
        if ch == "1":
            uf.find((r, c))
            if r and grid[r - 1][c] == "1": uf.union((r, c), (r - 1, c))
            if c and row[c - 1] == "1": uf.union((r, c), (r, c - 1))
print("島嶼數量", len(uf.groups()))`]
  ]);
})();
// ================= Python 專題：排序（Timsort）與迷宮（BFS / A*） =================
(() => {
  const PY = window.PY = window.PY || {};
  const T = PY.LESSONS = PY.LESSONS || [];
  const L = (sec, id, title, h, code = [], ex = [], demo = '') => T.push({ sec, id, title, h, code, ex, demo });

  // ---------------- 專題 1：排序 ----------------
  L('p1', 'sortcmp', '專題 1-1：排序演算法比較', String.raw`
= 排序是最經典的演算法題目。比較排序的理論下限是 **O(n log n)**；O(n²) 的演算法（泡沫、選擇、插入）只適合小資料。實務上沒有「永遠最快」的排序，要看**資料特性**：是否接近排序好、是否需要**穩定（stable）**、記憶體限制、最壞情況保證。

## 七種排序比較
| 演算法 | 平均 | 最壞 | 最好 | 額外空間 | 穩定 | 特點 |
| 泡沫 Bubble | O(n²) | O(n²) | O(n) | O(1) | 是 | 教學用，交換次數多 |
| 選擇 Selection | O(n²) | O(n²) | O(n²) | O(1) | 否 | 寫入次數最少（n−1 次交換） |
| 插入 Insertion | O(n²) | O(n²) | O(n) | O(1) | 是 | **小資料、幾乎排好時非常快** |
| 合併 Merge | O(n log n) | O(n log n) | O(n log n) | O(n) | 是 | 最壞情況有保證、可外部排序 |
| 快速 Quick | O(n log n) | O(n²) | O(n log n) | O(log n) | 否 | 平均常數小，C 函式庫常用 |
| 堆積 Heap | O(n log n) | O(n log n) | O(n log n) | O(1) | 否 | 原地且有最壞保證，但快取不友善 |
| **Timsort** | O(n log n) | O(n log n) | **O(n)** | O(n) | **是** | **Python、Java（物件）、Android、V8 的內建排序** |

## 為什麼選 Timsort 當「效率最好」的實作
- 真實資料常常**部分有序**（log 依時間排、表格只改了幾筆）。Timsort 會**找出已經排好的片段（run）**，直接利用，最好情況只要 **O(n)**。
- 小片段用**插入排序**（常數小、對快取友善），大片段用**合併**，結合兩者優點。
- **穩定**：相同 key 的元素保持原順序，多重排序（先依 B 排、再依 A 排）才會正確。
- **最壞情況仍是 O(n log n)**，不會像快速排序一樣退化成 O(n²)。
- 這也是為什麼 Python 的 «sorted()» 與 «list.sort()» 就是 Timsort——**實務上永遠先用內建排序**，自己實作是為了理解原理。

> 補充：如果資料是**範圍不大的整數**（例如 8-bit 像素值），可以用**計數排序 / 基數排序**達到 O(n)，因為它們不靠比較，不受 O(n log n) 下限限制。

## 下方的視覺化
選擇資料型態（隨機、幾乎排好、反序、很多重複值）與演算法，觀察**比較次數、寫入次數**與動畫。試試「幾乎排好」時 Timsort 和插入排序的比較次數，與快速排序、堆積排序的差別。
`, [
    ['六種基本排序（Python 實作）', String.raw`import random

def bubble_sort(a):
    a = a[:]
    n = len(a)
    for i in range(n - 1):
        swapped = False
        for j in range(n - 1 - i):
            if a[j] > a[j + 1]:
                a[j], a[j + 1] = a[j + 1], a[j]
                swapped = True
        if not swapped:          # 已經排好就提早結束
            break
    return a

def selection_sort(a):
    a = a[:]
    for i in range(len(a) - 1):
        m = min(range(i, len(a)), key=a.__getitem__)
        a[i], a[m] = a[m], a[i]
    return a

def insertion_sort(a):
    a = a[:]
    for i in range(1, len(a)):
        x, j = a[i], i - 1
        while j >= 0 and a[j] > x:
            a[j + 1] = a[j]
            j -= 1
        a[j + 1] = x
    return a

def merge_sort(a):
    if len(a) <= 1:
        return a[:]
    mid = len(a) // 2
    left, right = merge_sort(a[:mid]), merge_sort(a[mid:])
    out, i, j = [], 0, 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:          # <= 保持穩定
            out.append(left[i]); i += 1
        else:
            out.append(right[j]); j += 1
    return out + left[i:] + right[j:]

def quick_sort(a):
    a = a[:]
    def qs(lo, hi):
        while lo < hi:
            p = a[random.randint(lo, hi)]      # 隨機 pivot 避免最壞情況
            i, j = lo, hi
            while i <= j:
                while a[i] < p: i += 1
                while a[j] > p: j -= 1
                if i <= j:
                    a[i], a[j] = a[j], a[i]
                    i += 1; j -= 1
            if j - lo < hi - i:                # 先遞迴較小的一邊，限制遞迴深度
                qs(lo, j); lo = i
            else:
                qs(i, hi); hi = j
    qs(0, len(a) - 1)
    return a

def heap_sort(a):
    a = a[:]
    n = len(a)
    def sift(i, size):
        while True:
            big, l, r = i, 2 * i + 1, 2 * i + 2
            if l < size and a[l] > a[big]: big = l
            if r < size and a[r] > a[big]: big = r
            if big == i:
                return
            a[i], a[big] = a[big], a[i]
            i = big
    for i in range(n // 2 - 1, -1, -1):
        sift(i, n)
    for end in range(n - 1, 0, -1):
        a[0], a[end] = a[end], a[0]
        sift(0, end)
    return a

data = [random.randint(0, 99) for _ in range(20)]
answer = sorted(data)
for f in (bubble_sort, selection_sort, insertion_sort, merge_sort, quick_sort, heap_sort):
    print(f"{f.__name__:<15}", "OK" if f(data) == answer else "錯誤")
print(data)
print(answer)`]
  ], [
    ['修改 insertion_sort，讓它回傳 (排序結果, 比較次數)，並比較「隨機」與「已排好」資料的比較次數。', String.raw`import random
def insertion_count(a):
    a, cmp = a[:], 0
    for i in range(1, len(a)):
        x, j = a[i], i - 1
        while j >= 0:
            cmp += 1
            if a[j] <= x:
                break
            a[j + 1] = a[j]
            j -= 1
        a[j + 1] = x
    return a, cmp
n = 200
print("隨機  ", insertion_count(random.sample(range(n), n))[1])
print("已排好", insertion_count(list(range(n)))[1])`]
  ], 'sort');

  L('p1', 'timsort', '專題 1-2：實作 Timsort 並做效能測試', String.raw`
= 這裡實作一個**簡化版 Timsort**，保留核心想法：**① 找出自然 run（遞增，或嚴格遞減就反轉）→ ② run 太短就用二分插入排序補到 MIN_RUN → ③ 用堆疊維持 run 長度的不變式並合併**。真正的 CPython 版本（listsort）還有 galloping 模式等最佳化，但架構相同。

## 演算法步驟
1. **計算 MIN_RUN**：取 n 的最高 6 個位元，若剩下的位元有任何 1 則加 1，使 MIN_RUN 落在 32～64，讓 n / MIN_RUN 接近 2 的冪次，合併時比較平衡。
2. **找 run**：從目前位置往後找最長的遞增（a[i] ≤ a[i+1]）或**嚴格**遞減片段；遞減的直接反轉（嚴格才能保持穩定）。
3. **補長度**：run 比 MIN_RUN 短，就把後面的元素用**二分插入排序**加進來。
4. **推入堆疊並合併**：設堆疊頂端三個 run 長度為 X、Y、Z（Z 最新），要維持 **X > Y + Z** 且 **Y > Z**；違反時合併 Y 和較短的那一邊。這讓 run 長度像費氏數列一樣成長，堆疊深度只有 O(log n)。
5. 最後把堆疊上剩下的 run 全部合併。

## 合併的細節
- 只把**左邊 run 複製到暫存陣列**，再從左到右寫回，額外空間最多 n/2。
- 比較時「右邊 < 左邊」才取右邊，相等取左邊 → **穩定**。

## 效能測試的觀察重點
- 「幾乎排好」的資料，Timsort 比合併排序、堆積排序**快很多**，因為整段幾乎是一個 run。
- 純 Python 實作會比內建 «sorted()» 慢數十倍：內建版本是 C 寫的。**這正是為什麼實務上要用內建排序**。
- 用 «timeit» 或 «time.perf_counter()» 量測；同一筆資料要複製後再給每個演算法，避免排好的資料被重複使用。
`, [
    ['簡化版 Timsort', String.raw`import random

def min_run_length(n):
    r = 0
    while n >= 64:
        r |= n & 1
        n >>= 1
    return n + r

def binary_insertion(a, lo, hi, start):
    """a[lo:start] 已排好，把 a[start:hi] 一個一個插進去（二分找位置，保持穩定）"""
    for i in range(start, hi):
        x = a[i]
        l, r = lo, i
        while l < r:
            m = (l + r) // 2
            if x < a[m]:
                r = m
            else:
                l = m + 1            # 相等時放在後面 → 穩定
        a[l + 1:i + 1] = a[l:i]
        a[l] = x

def count_run(a, lo, hi):
    """回傳從 lo 開始的 run 長度；嚴格遞減的會被反轉成遞增"""
    if lo + 1 == hi:
        return 1
    i = lo + 1
    if a[i] < a[lo]:                 # 嚴格遞減
        while i + 1 < hi and a[i + 1] < a[i]:
            i += 1
        a[lo:i + 1] = a[lo:i + 1][::-1]
    else:                            # 遞增（允許相等）
        while i + 1 < hi and a[i + 1] >= a[i]:
            i += 1
    return i + 1 - lo

def merge(a, lo, mid, hi):
    left = a[lo:mid]                 # 只複製左半邊
    i, j, k = 0, mid, lo
    while i < len(left) and j < hi:
        if a[j] < left[i]:           # 右邊嚴格小才取右邊 → 穩定
            a[k] = a[j]; j += 1
        else:
            a[k] = left[i]; i += 1
        k += 1
    a[k:k + len(left) - i] = left[i:]

def timsort(data):
    a = list(data)
    n = len(a)
    if n < 2:
        return a
    min_run = min_run_length(n)
    stack = []                       # 每個元素是 (起點, 長度)

    def merge_at(i):
        s1, l1 = stack[i]
        s2, l2 = stack[i + 1]
        merge(a, s1, s2, s2 + l2)
        stack[i] = (s1, l1 + l2)
        del stack[i + 1]

    def merge_collapse():
        while len(stack) > 1:
            n_ = len(stack) - 2
            if (n_ > 0 and stack[n_ - 1][1] <= stack[n_][1] + stack[n_ + 1][1]) or \
               (n_ > 1 and stack[n_ - 2][1] <= stack[n_ - 1][1] + stack[n_][1]):
                if stack[n_ - 1][1] < stack[n_ + 1][1]:
                    n_ -= 1
                merge_at(n_)
            elif stack[n_][1] <= stack[n_ + 1][1]:
                merge_at(n_)
            else:
                break

    lo = 0
    while lo < n:
        run = count_run(a, lo, n)
        if run < min_run:
            force = min(min_run, n - lo)
            binary_insertion(a, lo, lo + force, lo + run)
            run = force
        stack.append((lo, run))
        merge_collapse()
        lo += run
    while len(stack) > 1:
        merge_at(len(stack) - 2)
    return a

# 正確性測試：與內建 sorted 比對，並檢查穩定性
for trial in range(200):
    n = random.randint(0, 600)
    data = [random.randint(0, 50) for _ in range(n)]
    assert timsort(data) == sorted(data)
pairs = [(random.randint(0, 5), i) for i in range(1000)]
class K:
    def __init__(self, p): self.p = p
    def __lt__(self, o): return self.p[0] < o.p[0]
    def __ge__(self, o): return self.p[0] >= o.p[0]
out = [k.p for k in timsort([K(p) for p in pairs])]
assert out == sorted(pairs, key=lambda p: p[0])     # 相同 key 保持原順序
print("200 組隨機測試與穩定性測試全部通過")
print(timsort([5, 2, 9, 1, 5, 6, 0, 3]))`],
    ['效能測試：Timsort vs 其他排序', String.raw`# 先執行上面兩個範例（六種排序 + timsort）再執行這段
import random, time

def bench(f, data, repeat=3):
    best = float("inf")
    for _ in range(repeat):
        d = data[:]
        t0 = time.perf_counter()
        f(d)
        best = min(best, time.perf_counter() - t0)
    return best * 1000

n = 3000
base = [random.random() for _ in range(n)]
nearly = sorted(base)
for _ in range(10):                            # 只交換 10 對元素
    i, j = random.randrange(n), random.randrange(n)
    nearly[i], nearly[j] = nearly[j], nearly[i]
cases = {"隨機": base, "幾乎排好": nearly, "反序": sorted(base, reverse=True)}

algos = [("timsort", timsort), ("merge_sort", merge_sort), ("quick_sort", quick_sort),
         ("heap_sort", heap_sort), ("sorted (內建 C)", sorted)]
print(f"n = {n}，單位 ms（取 3 次最佳）")
print(f"{'演算法':<16}" + "".join(f"{c:>10}" for c in cases))
for name, f in algos:
    print(f"{name:<16}" + "".join(f"{bench(f, d):10.2f}" for d in cases.values()))`]
  ], [
    ['加上計數：讓 timsort 在結束時印出總共找到幾個自然 run，並測試「已排好」、「反序」與「隨機」資料。', String.raw`# 先執行上面的 timsort 範例
def count_natural_runs(a):
    a, lo, runs = list(a), 0, 0
    while lo < len(a):
        lo += count_run(a, lo, len(a))
        runs += 1
    return runs
import random
print(count_natural_runs(range(1000)))           # 1
print(count_natural_runs(range(1000, 0, -1)))    # 1（反序整段被反轉）
print(count_natural_runs(random.sample(range(1000), 1000)))   # 約 n/3`]
  ]);

  // ---------------- 專題 2：迷宮 ----------------
  L('p2', 'mazealgo', '專題 2-1：迷宮的表示與搜尋演算法比較', String.raw`
= 迷宮其實是一張**圖（graph）**：每個格子是節點，相鄰且沒有牆的格子之間有邊。找出口就是**圖的路徑搜尋**。若每一步成本相同，**BFS 保證找到最短路徑**；加上「離終點還有多遠」的估計（啟發函式），**A* 一樣保證最短，但探索的格子通常少很多**——這就是本專題選用的演算法。

## 迷宮的表示
- 用**二維串列（grid）**，«#» 是牆、«.» 是路，«S» 起點、«E» 終點。
- 座標用 «(row, col)»，鄰居是上下左右四個方向。
- 迷宮產生：**遞迴回溯法（recursive backtracker，隨機 DFS）**，從起點隨機挖通道，產生「完美迷宮」（任兩點之間恰好一條路）。
- 也可以**隨機打掉一些牆**，製造多條路徑，這時「最短路徑」才有意義。

## 四種搜尋演算法比較
| 演算法 | 資料結構 | 保證最短？ | 特點 |
| DFS 深度優先 | 堆疊（stack）/ 遞迴 | 否 | 一路走到底再回頭，記憶體小，但路徑可能很繞 |
| BFS 廣度優先 | 佇列（deque） | **是**（每步成本相同） | 一圈一圈往外擴散，探索很多格子 |
| Dijkstra | 優先佇列（heapq） | 是（成本不同也可以） | 每步成本不同時用（例如泥巴格成本 5） |
| **A\*** | 優先佇列，f = g + h | **是**（h 不高估時） | **用啟發函式朝終點前進，探索最少** |

## A* 的核心
- «g(n)»：從起點走到 n 的實際步數。
- «h(n)»：n 到終點的**估計**，網格四方向移動用**曼哈頓距離** |Δr| + |Δc|。
- 每次從優先佇列取出 **f = g + h 最小**的格子展開。
- 只要 h **從不高估**實際距離（admissible），A* 找到的就是最短路徑。h = 0 時 A* 就退化成 Dijkstra。

> 和 IC 的關係：後段 **Global / Detail Routing**（例如 Lee's maze routing、A* 繞線）本質上就是在格點上找路徑，避開障礙（已繞好的線、blockage）並最小化線長與 via 數。

## 下方的視覺化
按「產生迷宮」，再選擇 DFS / BFS / A* 執行，比較**探索的格子數**與**路徑長度**。打開「多條路徑」時，DFS 找到的路通常比 BFS / A* 長。
`, [
    ['產生迷宮（遞迴回溯法）並印出', String.raw`import random

def make_maze(h, w, seed=None, loops=0.0):
    """h、w 必須是奇數。loops > 0 時隨機打掉部分牆，產生多條路徑"""
    rng = random.Random(seed)
    g = [["#"] * w for _ in range(h)]
    stack = [(1, 1)]
    g[1][1] = "."
    while stack:
        r, c = stack[-1]
        nbrs = [(r + dr, c + dc, dr, dc) for dr, dc in ((-2, 0), (2, 0), (0, -2), (0, 2))
                if 0 < r + dr < h - 1 and 0 < c + dc < w - 1 and g[r + dr][c + dc] == "#"]
        if nbrs:
            nr, nc, dr, dc = rng.choice(nbrs)
            g[r + dr // 2][c + dc // 2] = "."      # 打通中間的牆
            g[nr][nc] = "."
            stack.append((nr, nc))
        else:
            stack.pop()                             # 死路，回溯
    for r in range(1, h - 1):
        for c in range(1, w - 1):
            if g[r][c] == "#" and rng.random() < loops:
                if (r % 2 == 1) != (c % 2 == 1):    # 只打掉兩個通道之間的牆
                    g[r][c] = "."
    g[1][1], g[h - 2][w - 2] = "S", "E"
    return g

maze = make_maze(11, 21, seed=7)
print("\n".join("".join(row) for row in maze))`]
  ], [
    ['寫一個函式 neighbors(g, r, c)，回傳 (r, c) 上下左右不是牆的格子。', String.raw`def neighbors(g, r, c):
    out = []
    for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        nr, nc = r + dr, c + dc
        if 0 <= nr < len(g) and 0 <= nc < len(g[0]) and g[nr][nc] != "#":
            out.append((nr, nc))
    return out
g = [list("#####"), list("#S..#"), list("#.#E#"), list("#####")]
print(neighbors(g, 1, 2))`]
  ], 'maze');

  L('p2', 'astar', '專題 2-2：實作 BFS 與 A* 解迷宮', String.raw`
= 這裡用 **BFS（collections.deque）** 與 **A*（heapq 優先佇列 + 曼哈頓距離）** 解同一個迷宮，並用 **parent 字典回溯**出路徑。最後統計兩者**探索的格子數**與**路徑長度**：兩者路徑一樣短（都是最短路徑），但 A* 探索的格子比較少。

## 共同的骨架
1. 起點放進 frontier（BFS 用佇列、A* 用優先佇列）。
2. 取出一個格子；若是終點就停止。
3. 把還沒走過的鄰居放進 frontier，並記錄 «parent[鄰居] = 目前格子»。
4. 找到終點後，從終點沿著 parent 一路回到起點，反轉就是路徑。

## A* 的實作細節
- heapq 存 «(f, 平手值, g, 格子)»：«f» 相同時用一個遞增計數或 «h» 打破平手，避免比較到格子本身，也讓結果穩定。
- 用 «best_g» 字典記錄到每格目前最短的 g；找到更短的才更新並推入佇列（同一格可能被推入多次，取出時若 g 已經過時就跳過——這叫 **lazy deletion**）。
- 曼哈頓距離不會高估（每一步最多讓距離減 1），所以結果保證最短。

## 複雜度
- BFS：O(V + E)，V 是格子數。
- A*：最壞 O(E log V)（優先佇列），但好的啟發函式讓實際探索遠少於 BFS。
- 在**完美迷宮**（只有一條路）中，所有方法找到的路徑都一樣；差別在探索量。在**有迴圈的迷宮**中，DFS 找到的路就可能不是最短。
`, [
    ['BFS 與 A* 完整實作', String.raw`import random, heapq
from collections import deque

def make_maze(h, w, seed=None, loops=0.0):
    rng = random.Random(seed)
    g = [["#"] * w for _ in range(h)]
    stack = [(1, 1)]; g[1][1] = "."
    while stack:
        r, c = stack[-1]
        nbrs = [(r + dr, c + dc, dr, dc) for dr, dc in ((-2, 0), (2, 0), (0, -2), (0, 2))
                if 0 < r + dr < h - 1 and 0 < c + dc < w - 1 and g[r + dr][c + dc] == "#"]
        if nbrs:
            nr, nc, dr, dc = rng.choice(nbrs)
            g[r + dr // 2][c + dc // 2] = "."; g[nr][nc] = "."
            stack.append((nr, nc))
        else:
            stack.pop()
    for r in range(1, h - 1):
        for c in range(1, w - 1):
            if g[r][c] == "#" and (r % 2 == 1) != (c % 2 == 1) and rng.random() < loops:
                g[r][c] = "."
    return g

def neighbors(g, cell):
    r, c = cell
    for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        nr, nc = r + dr, c + dc
        if g[nr][nc] != "#":
            yield (nr, nc)

def build_path(parent, end):
    path, cur = [], end
    while cur is not None:
        path.append(cur)
        cur = parent[cur]
    return path[::-1]

def bfs(g, start, end):
    parent = {start: None}
    q = deque([start])
    explored = 0
    while q:
        cur = q.popleft()
        explored += 1
        if cur == end:
            return build_path(parent, end), explored
        for nb in neighbors(g, cur):
            if nb not in parent:
                parent[nb] = cur
                q.append(nb)
    return None, explored

def astar(g, start, end):
    def h(cell):
        return abs(cell[0] - end[0]) + abs(cell[1] - end[1])   # 曼哈頓距離
    parent = {start: None}
    best_g = {start: 0}
    pq = [(h(start), h(start), 0, start)]      # (f, h 打破平手, g, 格子)
    explored = 0
    while pq:
        f, _, gc, cur = heapq.heappop(pq)
        if gc > best_g[cur]:
            continue                            # 過時的項目（lazy deletion）
        explored += 1
        if cur == end:
            return build_path(parent, end), explored
        for nb in neighbors(g, cur):
            ng = gc + 1
            if ng < best_g.get(nb, float("inf")):
                best_g[nb] = ng
                parent[nb] = cur
                heapq.heappush(pq, (ng + h(nb), h(nb), ng, nb))
    return None, explored

H, W = 31, 61
maze = make_maze(H, W, seed=2026, loops=0.08)
start, end = (1, 1), (H - 2, W - 2)
p1, e1 = bfs(maze, start, end)
p2, e2 = astar(maze, start, end)
print(f"BFS : 路徑長 {len(p1) - 1:4d} 步，探索 {e1:4d} 格")
print(f"A*  : 路徑長 {len(p2) - 1:4d} 步，探索 {e2:4d} 格")
assert len(p1) == len(p2), "兩者都應該是最短路徑"

on_path = set(p2)
for r in range(H):
    print("".join("S" if (r, c) == start else "E" if (r, c) == end else
                  "o" if (r, c) in on_path else maze[r][c] for c in range(W)))`],
    ['延伸：Dijkstra 處理不同成本的格子', String.raw`import heapq

# 數字代表走進該格的成本（例如 1 = 平地、5 = 泥巴），# 是牆
grid = [
    "#########",
    "#1115111#",
    "#1#5#1#1#",
    "#1#5#1#1#",
    "#1115551#",
    "#########",
]
def dijkstra(grid, start, end):
    dist = {start: 0}
    parent = {start: None}
    pq = [(0, start)]
    while pq:
        d, (r, c) = heapq.heappop(pq)
        if (r, c) == end:
            break
        if d > dist[(r, c)]:
            continue
        for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nr, nc = r + dr, c + dc
            ch = grid[nr][nc]
            if ch == "#":
                continue
            nd = d + int(ch)
            if nd < dist.get((nr, nc), float("inf")):
                dist[(nr, nc)] = nd
                parent[(nr, nc)] = (r, c)
                heapq.heappush(pq, (nd, (nr, nc)))
    path, cur = [], end
    while cur:
        path.append(cur); cur = parent[cur]
    return dist[end], path[::-1]

cost, path = dijkstra(grid, (1, 1), (4, 7))
print("總成本", cost)
print(path)`]
  ], [
    ['把 BFS 改成 DFS（用 list 當堆疊），在 loops=0.15 的迷宮上比較 DFS 與 BFS 的路徑長度。', String.raw`# 先執行上面的「BFS 與 A* 完整實作」
def dfs(g, start, end):
    parent = {start: None}
    stack = [start]
    explored = 0
    while stack:
        cur = stack.pop()
        explored += 1
        if cur == end:
            return build_path(parent, end), explored
        for nb in neighbors(g, cur):
            if nb not in parent:
                parent[nb] = cur
                stack.append(nb)
    return None, explored
m = make_maze(31, 61, seed=5, loops=0.15)
s, e = (1, 1), (29, 59)
print("DFS", len(dfs(m, s, e)[0]) - 1, "步")
print("BFS", len(bfs(m, s, e)[0]) - 1, "步")`]
  ]);
})();
// ================= Python 從 0 到 OOP：LeetCode 解題技巧 =================
// L(章節, id, 標題, 講解, 範例程式[[標題, 程式]], 練習[[題目, 解答程式]], 動畫)
(() => {
  const PY = window.PY = window.PY || {};
  const T = PY.LESSONS = PY.LESSONS || [];
  const L = (sec, id, title, h, code = [], ex = [], demo = '') => T.push({ sec, id, title, h, code, ex, demo });

  L('lc', 'lcmap', 'LeetCode 解題模式總覽：看到題目先想哪一招', String.raw`
= 刷題的關鍵不是背題目，而是**認出題目屬於哪一種模式**。大約 80% 的常見題目，都能用下面十幾種模式解決。上方的動畫一次展示 10 種最常用的模式。

## 題目的「訊號字」→ 該用的模式
| 題目出現 | 先想 | 典型時間 | 代表題（LeetCode 題號） |
| 排序陣列、找兩個數、左右夾擊 | 雙指標 Two Pointers | O(n) | 167、15、11 |
| 連續子陣列 / 子字串、長度 k、最長 / 最短 | 滑動窗口 Sliding Window | O(n) | 3、209、76 |
| 鏈結串列有沒有環、找中點 | 快慢指標 Fast & Slow | O(n) | 141、142、876 |
| 排序、找邊界、「最小的最大值」 | 二分搜尋 Binary Search | O(log n) | 704、33、875 |
| 看過沒有、配對、計數、分組 | 雜湊表 Hash Map | O(n) | 1、49、128 |
| 最短步數、一層一層、網格擴散 | 廣度優先 BFS | O(V + E) | 102、200、994 |
| 所有路徑、連通塊、樹的遞迴 | 深度優先 DFS | O(V + E) | 104、112、200 |
| 所有組合 / 排列 / 子集 | 回溯 Backtracking | 指數 | 46、78、39 |
| 最多 / 最少 / 幾種方法、可拆成子問題 | 動態規劃 DP | 視狀態數 | 70、198、322 |
| 前 k 大 / 小、第 k 個 | Top-K 堆積 | O(n log k) | 215、347、973 |
| 區間和、和為 k 的子陣列 | 前綴和 Prefix Sum | O(n) | 303、560 |
| 下一個更大 / 更小的元素 | 單調堆疊 Monotonic Stack | O(n) | 739、496、84 |
| 區間重疊、會議室 | 區間合併 Intervals | O(n log n) | 56、57、435 |
| 先修課程、依賴順序 | 拓撲排序 Topological Sort | O(V + E) | 207、210 |

## 解題流程（面試也適用）
1. **釐清題目**：輸入範圍、會不會有重複、空輸入、負數？先講出一兩個例子。
2. **先說暴力解**：知道正確答案長什麼樣，順便算出它的複雜度。
3. **找瓶頸，套模式**：暴力解重複做了什麼事？（重複掃描 → 窗口；重複查找 → 雜湊；重複子問題 → DP）
4. **寫程式**：先寫模板骨架，再填題目細節。
5. **用例子手動跑一遍**，再檢查邊界（空、一個元素、全部相同、最大值）。

## 看資料範圍反推複雜度
| n 的大小 | 可接受的複雜度 | 常見做法 |
| ≤ 10 | O(n!)、O(2^{n}) | 回溯、暴力 |
| ≤ 1000 | O(n^{2}) | 雙迴圈、二維 DP |
| ≤ 10^{5} | O(n log n) | 排序、堆積、二分 |
| ≤ 10^{7} | O(n) | 雙指標、雜湊、前綴和 |
| 更大 | O(log n)、O(1) | 二分、數學 |

> Python 刷題常用工具：«collections.deque»（佇列）、«collections.Counter / defaultdict»（計數）、«heapq»（最小堆積）、«bisect»（二分）、«functools.cache»（記憶化）。
`, [
    ['Python 刷題常用工具速覽', String.raw`from collections import deque, Counter, defaultdict
import heapq, bisect
from functools import cache

q = deque([1, 2]); q.append(3); print("deque:", q.popleft(), list(q))
print("Counter:", Counter("banana").most_common(2))
g = defaultdict(list); g["a"].append("b"); print("defaultdict:", dict(g))
h = [5, 1, 9]; heapq.heapify(h); print("heap 最小:", heapq.heappop(h))
a = [1, 3, 5, 7]; print("bisect 插入位置:", bisect.bisect_left(a, 4))

@cache
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)
print("fib(50) =", fib(50))`]
  ], [], 'lcboard');

  L('lc', 'tp', '1. 雙指標 Two Pointers：左右夾擊', String.raw`
= 用兩個索引同時掃描，每一步依條件移動其中一個，把 O(n^{2}) 的「兩兩配對」降成 **O(n)**。最常見的前提是**陣列已排序**。

## 兩種形式
| 形式 | 怎麼走 | 用在 |
| 對撞指標 | l 從左、r 從右，往中間靠 | 排序陣列找兩數和、回文、盛水容器 |
| 同向指標（讀寫指標） | 兩個都從左邊出發，一快一慢 | 原地去重、移除元素、合併排序陣列 |

## 為什麼可以安全地移動指標
排序後，若 «a[l] + a[r] < t»，把 r 往左只會更小，所以 a[l] 不可能和任何數湊成 t → 放心 «l += 1»。反之亦然。**每次移動都排除了一整排不可能的組合**，這就是 O(n) 的原因。

## 模板
- «l, r = 0, len(a) - 1»
- «while l < r:» 算出目前的值 → 符合就記錄 / 回傳；太小 «l += 1»；太大 «r -= 1»

! 3Sum 這類題目要**跳過重複值**，否則答案會重複。
`, [
    ['167. 排序陣列的兩數和', String.raw`def two_sum_sorted(a, t):
    l, r = 0, len(a) - 1
    while l < r:
        s = a[l] + a[r]
        if s == t:
            return l, r
        if s < t:
            l += 1          # 太小：左邊換大一點的
        else:
            r -= 1          # 太大：右邊換小一點的
    return None

print(two_sum_sorted([1, 3, 4, 6, 8, 11], 10))   # (2, 3) → 4 + 6`],
    ['15. 3Sum（排序 + 固定一個 + 雙指標，跳過重複）', String.raw`def three_sum(nums):
    nums.sort()
    res = []
    for i in range(len(nums) - 2):
        if i and nums[i] == nums[i - 1]:
            continue                      # 固定的數重複就跳過
        l, r = i + 1, len(nums) - 1
        while l < r:
            s = nums[i] + nums[l] + nums[r]
            if s < 0:
                l += 1
            elif s > 0:
                r -= 1
            else:
                res.append([nums[i], nums[l], nums[r]])
                while l < r and nums[l] == nums[l + 1]:
                    l += 1
                while l < r and nums[r] == nums[r - 1]:
                    r -= 1
                l += 1; r -= 1
    return res

print(three_sum([-1, 0, 1, 2, -1, -4]))   # [[-1, -1, 2], [-1, 0, 1]]`],
    ['11. 盛最多水的容器', String.raw`def max_area(h):
    l, r, best = 0, len(h) - 1, 0
    while l < r:
        best = max(best, (r - l) * min(h[l], h[r]))
        # 水位由矮的那邊決定：移動高的那邊不可能變更好
        if h[l] < h[r]:
            l += 1
        else:
            r -= 1
    return best

print(max_area([1, 8, 6, 2, 5, 4, 8, 3, 7]))   # 49`]
  ], [
    ['（26）原地移除排序陣列中的重複元素，回傳新長度 k，前 k 個為不重複的值。', String.raw`def remove_dup(a):
    w = 0                          # 寫入位置（慢指標）
    for x in a:                    # 讀取（快指標）
        if w == 0 or x != a[w - 1]:
            a[w] = x
            w += 1
    return w

a = [0, 0, 1, 1, 1, 2, 2, 3, 3, 4]
k = remove_dup(a)
print(k, a[:k])   # 5 [0, 1, 2, 3, 4]`],
    ['（125）判斷字串是否為回文，只考慮英數字、忽略大小寫。', String.raw`def is_pal(s):
    l, r = 0, len(s) - 1
    while l < r:
        if not s[l].isalnum():
            l += 1
        elif not s[r].isalnum():
            r -= 1
        else:
            if s[l].lower() != s[r].lower():
                return False
            l += 1; r -= 1
    return True

print(is_pal("A man, a plan, a canal: Panama"))   # True`]
  ], 'lc_tp');

  L('lc', 'sw', '2. 滑動窗口 Sliding Window：連續區間的最佳解', String.raw`
= 題目問「**連續**子陣列 / 子字串」的最長、最短、總和、個數時，維護一個窗口 [l, r]：右邊加入新元素、左邊移出舊元素，**每個元素最多進出一次 → O(n)**。

## 兩種窗口
| 類型 | 做法 | 例題 |
| 固定長度 k | 加入 a[r]、移出 a[r - k] | 長度 k 的最大平均（643） |
| 可變長度 | r 一直往右；**條件不滿足時** l 往右縮 | 最長無重複子字串（3）、最短子陣列和 ≥ t（209） |

## 可變窗口模板
- «l = 0»
- «for r, x in enumerate(a):» 把 x 加進窗口狀態
- «while 窗口不合法:» 移出 a[l]、«l += 1»
- 更新答案（最長在 while 之後更新；最短在 while 裡面更新）

> 窗口狀態通常是一個數字（總和）或一個 Counter / set（字元出現次數）。

! 陣列有**負數**時，「總和」不具單調性，滑動窗口會失效 → 改用前綴和 + 雜湊表（見「前綴和」）。
`, [
    ['固定窗口：長度 k 的最大和', String.raw`def max_sum_k(a, k):
    s = sum(a[:k])
    best = s
    for r in range(k, len(a)):
        s += a[r] - a[r - k]     # 右邊進來一個、左邊出去一個
        best = max(best, s)
    return best

print(max_sum_k([2, 1, 5, 1, 3, 2], 3))   # 9（5 + 1 + 3）`],
    ['3. 最長無重複字元的子字串', String.raw`def longest_unique(s):
    seen = {}                    # 字元 → 最後出現的位置
    l = best = 0
    for r, ch in enumerate(s):
        if ch in seen and seen[ch] >= l:
            l = seen[ch] + 1     # 直接跳過重複字元
        seen[ch] = r
        best = max(best, r - l + 1)
    return best

for s in ["abcabcbb", "bbbbb", "pwwkew"]:
    print(s, longest_unique(s))   # 3 1 3`],
    ['209. 總和 ≥ target 的最短子陣列', String.raw`def min_len(target, a):
    l = s = 0
    best = float("inf")
    for r, x in enumerate(a):
        s += x
        while s >= target:              # 合法 → 盡量縮短
            best = min(best, r - l + 1)
            s -= a[l]
            l += 1
    return 0 if best == float("inf") else best

print(min_len(7, [2, 3, 1, 2, 4, 3]))   # 2（[4, 3]）`]
  ], [
    ['（438）找出字串 s 中所有 p 的字母異位詞的起始索引。', String.raw`from collections import Counter

def find_anagrams(s, p):
    k, need, win, res = len(p), Counter(p), Counter(), []
    for r, ch in enumerate(s):
        win[ch] += 1
        if r >= k:
            win[s[r - k]] -= 1
            if win[s[r - k]] == 0:
                del win[s[r - k]]
        if win == need:
            res.append(r - k + 1)
    return res

print(find_anagrams("cbaebabacd", "abc"))   # [0, 6]`]
  ], 'lc_sw');

  L('lc', 'fs', '3. 快慢指標 Fast & Slow：找環、找中點', String.raw`
= 兩個指標從同一處出發，**慢的一次走 1 步、快的一次走 2 步**。如果有環，快的一定會在環裡追上慢的；如果沒有環，快的會先走到結尾。只需要 **O(1) 額外空間**。

## 三個經典用法
| 問題 | 做法 |
| 有沒有環（141） | fast 追上 slow → 有環；fast 走到 None → 無環 |
| 環的入口（142） | 相遇後，一個指標回到 head，兩個都一次走 1 步，再相遇處就是入口 |
| 中點（876） | fast 走到底時，slow 正好在中間 |

## 為什麼一定會相遇
進入環之後，fast 每一步比 slow 多走 1 格，兩者距離每次縮短 1，所以不會「跳過」對方。

> 不只鏈結串列：「快樂數」（202）、「找重複數」（287）都能把數字的變化看成一條可能有環的鏈。
`, [
    ['141 / 142. 判斷有環並找出入口', String.raw`class Node:
    def __init__(self, v):
        self.val, self.next = v, None

def build(vals, pos):
    nodes = [Node(v) for v in vals]
    for a, b in zip(nodes, nodes[1:]):
        a.next = b
    if pos >= 0:
        nodes[-1].next = nodes[pos]          # 尾巴接回 pos 形成環
    return nodes[0]

def cycle_entry(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:                     # 相遇：有環
            p = head
            while p is not slow:
                p, slow = p.next, slow.next
            return p.val
    return None

print(cycle_entry(build([0, 1, 2, 3, 4, 5], 2)))   # 2
print(cycle_entry(build([0, 1, 2, 3], -1)))        # None`],
    ['876. 鏈結串列的中點', String.raw`def middle(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
    return slow.val

print(middle(build([1, 2, 3, 4, 5], -1)))      # 3
print(middle(build([1, 2, 3, 4, 5, 6], -1)))   # 4（偶數個取後面那個）`]
  ], [
    ['（202）快樂數：反覆把各位數平方相加，最後變成 1 就是快樂數。用快慢指標判斷。', String.raw`def is_happy(n):
    nxt = lambda x: sum(int(d) ** 2 for d in str(x))
    slow, fast = n, nxt(n)
    while fast != 1 and slow != fast:
        slow, fast = nxt(slow), nxt(nxt(fast))
    return fast == 1

print(is_happy(19), is_happy(2))   # True False`]
  ], 'lc_fs');

  L('lc', 'bs', '4. 二分搜尋 Binary Search：每次砍一半', String.raw`
= 只要能回答「答案在左半還是右半？」，就能每次排除一半，**O(log n)**。不只用在排序陣列，也能用在「**答案本身有單調性**」的題目（二分答案）。

## 最不容易錯的模板：找第一個符合條件的位置
- «lo, hi = 0, len(a)»（hi 不包含，左閉右開）
- «while lo < hi:» «mid = (lo + hi) // 2»
- 條件成立 → «hi = mid»（答案在 mid 或左邊）；否則 «lo = mid + 1»
- 結束時 lo 就是第一個符合的位置（可能等於 len(a)，代表都不符合）

這就是 Python «bisect.bisect_left» 的行為。

## 三種題型
| 題型 | 例題 | 條件 |
| 找值 / 插入位置 | 704、35 | a[mid] ≥ t |
| 旋轉排序陣列 | 33、153 | 先判斷哪一半是排序好的 |
| 二分答案 | 875 Koko 吃香蕉、1011 運送包裹 | 「速度 = mid 能不能完成？」 |

! 常見錯誤：«while lo <= hi» 和 «lo < hi» 混用、«hi = mid» 和 «hi = mid - 1» 混用 → 死迴圈或漏掉答案。**固定用一套模板**。
`, [
    ['704 / 35. 找值與插入位置（左閉右開模板）', String.raw`def lower_bound(a, t):
    lo, hi = 0, len(a)
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] >= t:
            hi = mid
        else:
            lo = mid + 1
    return lo

a = [2, 5, 8, 12, 16, 23, 38, 56]
i = lower_bound(a, 23)
print(i, a[i] == 23)              # 5 True
print(lower_bound(a, 13))         # 4：13 應插在 index 4

import bisect
print(bisect.bisect_left(a, 13))  # 4：標準函式庫做同樣的事`],
    ['875. 二分答案：Koko 吃香蕉', String.raw`import math

def min_speed(piles, h):
    def ok(k):                       # 速度 k 能不能在 h 小時內吃完？
        return sum(math.ceil(p / k) for p in piles) <= h
    lo, hi = 1, max(piles)
    while lo < hi:
        mid = (lo + hi) // 2
        if ok(mid):
            hi = mid                 # 可以 → 試更慢
        else:
            lo = mid + 1
    return lo

print(min_speed([3, 6, 7, 11], 8))          # 4
print(min_speed([30, 11, 23, 4, 20], 5))    # 30`],
    ['153. 旋轉排序陣列的最小值', String.raw`def find_min(a):
    lo, hi = 0, len(a) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] > a[hi]:
            lo = mid + 1     # 最小值在右半
        else:
            hi = mid         # mid 可能就是最小值
    return a[lo]

print(find_min([4, 5, 6, 7, 0, 1, 2]))   # 0`]
  ], [
    ['（34）在排序陣列中找出 target 的第一個和最後一個位置，找不到回傳 [-1, -1]。', String.raw`def search_range(a, t):
    def lb(x):
        lo, hi = 0, len(a)
        while lo < hi:
            mid = (lo + hi) // 2
            if a[mid] >= x: hi = mid
            else: lo = mid + 1
        return lo
    i = lb(t)
    if i == len(a) or a[i] != t:
        return [-1, -1]
    return [i, lb(t + 1) - 1]

print(search_range([5, 7, 7, 8, 8, 10], 8))   # [3, 4]
print(search_range([5, 7, 7, 8, 8, 10], 6))   # [-1, -1]`]
  ], 'lc_bs');

  L('lc', 'hm', '5. 雜湊表 Hash Map：「看過了嗎？」', String.raw`
= 把「找某個值」從 O(n) 降到 **平均 O(1)**。只要題目需要反覆問「這個東西出現過嗎？出現幾次？在哪裡？」，就用 dict / set。

## 常見用法
| 用途 | 工具 | 例題 |
| 看過沒有 | «set» | 217 重複元素、128 最長連續序列 |
| 值 → 索引 | «dict» | 1 兩數和 |
| 計數 | «Counter» | 242 異位詞、347 前 k 高頻 |
| 分組 | «defaultdict(list)» | 49 字母異位詞分組 |
| 前綴和出現次數 | «dict» | 560 和為 k 的子陣列 |

## 兩數和的關鍵想法
走到 x 時，問「**t − x 之前看過嗎？**」。看過就找到答案；沒看過就把 x 記下來。只走一遍，O(n)。

> 分組題的訣竅是找到一個「**同組的東西都一樣**」的 key：異位詞用排序後的字串或 26 個字母的計數 tuple。

! dict 的 key 必須是不可變的（hashable）：list 不能當 key，要轉成 tuple。
`, [
    ['1. 兩數和', String.raw`def two_sum(nums, t):
    seen = {}                       # 值 → 索引
    for i, x in enumerate(nums):
        if t - x in seen:
            return [seen[t - x], i]
        seen[x] = i
    return []

print(two_sum([3, 8, 2, 7], 9))     # [2, 3]：2 + 7`],
    ['49. 字母異位詞分組', String.raw`from collections import defaultdict

def group_anagrams(words):
    g = defaultdict(list)
    for w in words:
        g["".join(sorted(w))].append(w)    # 排序後相同 → 同一組
    return list(g.values())

print(group_anagrams(["eat", "tea", "tan", "ate", "nat", "bat"]))`],
    ['128. 最長連續序列（O(n)）', String.raw`def longest_consecutive(nums):
    s = set(nums)
    best = 0
    for x in s:
        if x - 1 not in s:            # 只從序列的起點開始數
            y = x
            while y + 1 in s:
                y += 1
            best = max(best, y - x + 1)
    return best

print(longest_consecutive([100, 4, 200, 1, 3, 2]))   # 4（1,2,3,4）`]
  ], [
    ['（242）判斷 t 是否為 s 的字母異位詞。', String.raw`from collections import Counter

def is_anagram(s, t):
    return Counter(s) == Counter(t)

print(is_anagram("anagram", "nagaram"), is_anagram("rat", "car"))   # True False`]
  ], 'lc_hm');

  L('lc', 'bfs', '6. BFS 廣度優先：一層一層擴散，求最短步數', String.raw`
= 用**佇列（deque）**從起點一層一層往外走。因為是「先近後遠」，**第一次到達某個點時的步數就是最短步數**（每一步成本相同時）。

## 模板
- «q = deque([start]); seen = {start}»
- «while q:» «node = q.popleft()»，把還沒看過的鄰居加入佇列並標記
- 要算層數 / 步數：每一輪先記下 «len(q)»，處理完這一層再把步數加 1

## 適用題型
| 題型 | 例題 |
| 樹的層序走訪 | 102、199 右視圖 |
| 網格最短路徑 / 擴散 | 994 腐爛的橘子、1091 |
| 連通塊計數 | 200 島嶼數量（BFS 或 DFS 皆可） |
| 狀態最短轉換 | 127 單字接龍、752 開鎖 |

! **加入佇列時就標記 seen**，不要等到取出時才標記，否則同一個點會被重複加入很多次。

> 多個起點同時擴散（例如所有腐爛的橘子）：一開始就把所有起點放進佇列，稱為**多源 BFS**。
`, [
    ['102. 二元樹的層序走訪', String.raw`from collections import deque

class TreeNode:
    def __init__(self, v, l=None, r=None):
        self.val, self.left, self.right = v, l, r

def level_order(root):
    if not root:
        return []
    q, res = deque([root]), []
    while q:
        level = []
        for _ in range(len(q)):          # 只處理目前這一層
            n = q.popleft()
            level.append(n.val)
            if n.left: q.append(n.left)
            if n.right: q.append(n.right)
        res.append(level)
    return res

root = TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3, TreeNode(6), TreeNode(7)))
print(level_order(root))   # [[1], [2, 3], [4, 5, 6, 7]]`],
    ['994. 腐爛的橘子（多源 BFS）', String.raw`from collections import deque

def oranges(grid):
    R, C = len(grid), len(grid[0])
    q = deque((r, c) for r in range(R) for c in range(C) if grid[r][c] == 2)
    fresh = sum(row.count(1) for row in grid)
    minutes = 0
    while q and fresh:
        for _ in range(len(q)):
            r, c = q.popleft()
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nr, nc = r + dr, c + dc
                if 0 <= nr < R and 0 <= nc < C and grid[nr][nc] == 1:
                    grid[nr][nc] = 2          # 加入時就標記
                    fresh -= 1
                    q.append((nr, nc))
        minutes += 1
    return minutes if fresh == 0 else -1

print(oranges([[2, 1, 1], [1, 1, 0], [0, 1, 1]]))   # 4`]
  ], [
    ['（200）計算網格中的島嶼數量（"1" 是陸地），用 BFS。', String.raw`from collections import deque

def num_islands(g):
    R, C, cnt = len(g), len(g[0]), 0
    for r in range(R):
        for c in range(C):
            if g[r][c] == "1":
                cnt += 1
                g[r][c] = "0"
                q = deque([(r, c)])
                while q:
                    y, x = q.popleft()
                    for ny, nx in ((y+1, x), (y-1, x), (y, x+1), (y, x-1)):
                        if 0 <= ny < R and 0 <= nx < C and g[ny][nx] == "1":
                            g[ny][nx] = "0"
                            q.append((ny, nx))
    return cnt

grid = [list("11000"), list("11000"), list("00100"), list("00011")]
print(num_islands(grid))   # 3`]
  ], 'lc_bfs');

  L('lc', 'dfs', '7. DFS 深度優先：一路走到底再回頭', String.raw`
= 沿著一條路走到底，走不下去再回頭換一條。用**遞迴**（隱含的呼叫堆疊）或**明確的堆疊**實作。適合「**探索所有可能**」、樹的遞迴題、連通塊。

## 樹的 DFS：想清楚「回傳什麼」
大部分樹題都是：**對左右子樹遞迴拿到答案，再在目前節點合併**。
| 題目 | 遞迴回傳 | 合併 |
| 104 最大深度 | 子樹深度 | 1 + max(左, 右) |
| 112 路徑總和 | 是否存在 | 左 or 右（目標減去目前值） |
| 543 直徑 | 子樹深度 | 順便更新全域最大的 左 + 右 |
| 98 驗證 BST | 是否合法 | 傳入上下界 |

## 圖 / 網格的 DFS
- 用 «seen» 或直接改網格值，避免重複走訪。
- Python 遞迴深度預設約 1000，大網格要 «sys.setrecursionlimit» 或改用堆疊。

## 走訪順序
| 順序 | 時機 | 用途 |
| 前序 | 進入節點時處理 | 複製樹、序列化 |
| 中序 | 左子樹之後 | BST 會得到排序結果 |
| 後序 | 左右子樹都處理完 | 需要子樹答案（高度、刪除） |
`, [
    ['104 / 112. 最大深度與路徑總和', String.raw`class TreeNode:
    def __init__(self, v, l=None, r=None):
        self.val, self.left, self.right = v, l, r

def max_depth(n):
    if not n:
        return 0
    return 1 + max(max_depth(n.left), max_depth(n.right))

def has_path_sum(n, t):
    if not n:
        return False
    if not n.left and not n.right:          # 葉節點
        return n.val == t
    return has_path_sum(n.left, t - n.val) or has_path_sum(n.right, t - n.val)

root = TreeNode(5, TreeNode(4, TreeNode(11, TreeNode(7), TreeNode(2))),
                   TreeNode(8, TreeNode(13), TreeNode(4, None, TreeNode(1))))
print(max_depth(root), has_path_sum(root, 22))   # 4 True（5→4→11→2）`],
    ['前序 / 中序 / 後序（遞迴與堆疊版）', String.raw`def preorder(n):
    return [n.val] + preorder(n.left) + preorder(n.right) if n else []

def inorder(n):
    return inorder(n.left) + [n.val] + inorder(n.right) if n else []

def preorder_iter(root):
    out, st = [], [root]
    while st:
        n = st.pop()
        if n:
            out.append(n.val)
            st.append(n.right)       # 先放右邊，才會先處理左邊
            st.append(n.left)
    return out

t = TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3, TreeNode(6), TreeNode(7)))
print(preorder(t), preorder_iter(t))   # [1, 2, 4, 5, 3, 6, 7] 兩者相同
print(inorder(t))                      # [4, 2, 5, 1, 6, 3, 7]`]
  ], [
    ['（543）二元樹的直徑：任兩節點間最長路徑的邊數。', String.raw`def diameter(root):
    best = 0
    def depth(n):
        nonlocal best
        if not n:
            return 0
        l, r = depth(n.left), depth(n.right)
        best = max(best, l + r)        # 經過 n 的最長路徑
        return 1 + max(l, r)
    depth(root)
    return best

t = TreeNode(1, TreeNode(2, TreeNode(4), TreeNode(5)), TreeNode(3))
print(diameter(t))   # 3（4→2→1→3）`]
  ], 'lc_dfs');

  L('lc', 'bt', '8. 回溯 Backtracking：選擇 → 遞迴 → 撤銷', String.raw`
= 要列出**所有**組合、排列、子集、或在棋盤上找所有解時，用回溯：**做一個選擇、往下遞迴、回來後撤銷這個選擇**，再試下一個。本質是對「決策樹」做 DFS。

## 萬用模板
- «def bt(path, 選擇清單):»
- 　如果 path 完成 → «res.append(path[:])»（**一定要複製**）並 return
- 　«for x in 選擇:» 不合法就跳過（剪枝）→ «path.append(x)» → «bt(...)» → «path.pop()»

## 三大題型的差別
| 題型 | 每層從哪裡開始選 | 能否重複使用 | 例題 |
| 排列 | 全部（用 used 標記） | 否 | 46 |
| 組合 / 子集 | 從 start 之後 | 否 → 下一層 i + 1 | 77、78 |
| 可重複選的組合 | 從 start 開始 | 是 → 下一層 i | 39 組合總和 |

## 剪枝讓回溯變快
- 排序後，總和已經超過目標就 «break»。
- 有重複元素時：«if i > start and a[i] == a[i - 1]: continue»（40、90）。

! 忘記 «path[:]» 是最常見的錯誤：直接 append path，最後所有答案都會變成空串列。
`, [
    ['46. 全排列', String.raw`def permute(nums):
    res, path, used = [], [], [False] * len(nums)
    def bt():
        if len(path) == len(nums):
            res.append(path[:])          # 複製！
            return
        for i, x in enumerate(nums):
            if used[i]:
                continue
            used[i] = True; path.append(x)     # 選擇
            bt()                               # 遞迴
            path.pop(); used[i] = False        # 撤銷
    bt()
    return res

print(permute([1, 2, 3]))`],
    ['78. 子集 與 39. 組合總和', String.raw`def subsets(nums):
    res, path = [], []
    def bt(start):
        res.append(path[:])              # 每個節點都是一個子集
        for i in range(start, len(nums)):
            path.append(nums[i]); bt(i + 1); path.pop()
    bt(0)
    return res

def combination_sum(cands, target):
    cands.sort()
    res, path = [], []
    def bt(start, remain):
        if remain == 0:
            res.append(path[:]); return
        for i in range(start, len(cands)):
            if cands[i] > remain:
                break                    # 剪枝：後面只會更大
            path.append(cands[i]); bt(i, remain - cands[i]); path.pop()
    bt(0, target)
    return res

print(subsets([1, 2, 3]))
print(combination_sum([2, 3, 6, 7], 7))   # [[2, 2, 3], [7]]`]
  ], [
    ['（51 簡化版）N 皇后：回傳 n 皇后的解的數量。', String.raw`def n_queens(n):
    cols, d1, d2 = set(), set(), set()
    count = 0
    def bt(r):
        nonlocal count
        if r == n:
            count += 1; return
        for c in range(n):
            if c in cols or r - c in d1 or r + c in d2:
                continue
            cols.add(c); d1.add(r - c); d2.add(r + c)
            bt(r + 1)
            cols.remove(c); d1.remove(r - c); d2.remove(r + c)
    bt(0)
    return count

print([n_queens(n) for n in range(1, 9)])   # [1, 0, 0, 2, 10, 4, 40, 92]`]
  ], 'lc_bt');

  L('lc', 'dp', '9. 動態規劃 DP：重複利用子問題的答案', String.raw`
= 問題可以拆成**重疊的子問題**，而且大問題的最佳解由子問題的最佳解組成時，把子問題的答案存起來重複使用，避免指數級的重算。

## 解 DP 的四個步驟
1. **定義狀態**：«dp[i]» 代表什麼？（例如「爬到第 i 階的方法數」）
2. **轉移方程**：«dp[i]» 怎麼由更小的狀態算出？
3. **初始值**：最小的狀態是多少？
4. **計算順序**：確保用到的狀態都已經算好。

## 兩種寫法
| 寫法 | 做法 | 優點 |
| 由上而下（記憶化） | 遞迴 + «@cache» | 直接照定義寫，最直覺 |
| 由下而上（表格） | 迴圈填 dp 陣列 | 沒有遞迴深度限制，可壓縮空間 |

## 常見 DP 類型
| 類型 | 狀態 | 例題 |
| 線性 | dp[i] 只看前幾個 | 70 爬樓梯、198 打家劫舍 |
| 背包 / 湊數 | dp[金額] | 322 零錢兌換、416 分割等和 |
| 子序列 | dp[i] 以 i 結尾 | 300 最長遞增子序列 |
| 雙序列 | dp[i][j] | 1143 最長共同子序列、72 編輯距離 |
| 網格 | dp[r][c] | 62 不同路徑、64 最小路徑和 |

> 判斷訊號：題目問「**最多 / 最少 / 有幾種方法 / 能不能**」，而且暴力解會一直重算同樣的東西。
`, [
    ['70. 爬樓梯：記憶化 vs 表格 vs 空間壓縮', String.raw`from functools import cache

@cache
def climb_memo(n):
    if n <= 1:
        return 1
    return climb_memo(n - 1) + climb_memo(n - 2)

def climb_table(n):
    dp = [1, 1] + [0] * (n - 1)
    for i in range(2, n + 1):
        dp[i] = dp[i - 1] + dp[i - 2]     # 最後一步跨 1 階或 2 階
    return dp[n]

def climb_o1(n):
    a, b = 1, 1
    for _ in range(n - 1):
        a, b = b, a + b
    return b

print(climb_memo(10), climb_table(10), climb_o1(10))   # 89 89 89`],
    ['198 打家劫舍 與 322 零錢兌換', String.raw`def rob(houses):
    take = skip = 0                    # 搶 / 不搶目前這間的最大值
    for x in houses:
        take, skip = skip + x, max(take, skip)
    return max(take, skip)

def coin_change(coins, amount):
    INF = float("inf")
    dp = [0] + [INF] * amount          # dp[a] = 湊出 a 元的最少硬幣數
    for a in range(1, amount + 1):
        for c in coins:
            if c <= a:
                dp[a] = min(dp[a], dp[a - c] + 1)
    return dp[amount] if dp[amount] != INF else -1

print(rob([2, 7, 9, 3, 1]))            # 12（2 + 9 + 1）
print(coin_change([1, 2, 5], 11))      # 3（5 + 5 + 1）`],
    ['1143. 最長共同子序列（二維 DP）', String.raw`def lcs(a, b):
    m, n = len(a), len(b)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if a[i - 1] == b[j - 1]:
                dp[i][j] = dp[i - 1][j - 1] + 1
            else:
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])
    return dp[m][n]

print(lcs("abcde", "ace"))   # 3`]
  ], [
    ['（300）最長嚴格遞增子序列的長度，先寫 O(n²) DP。', String.raw`def lis(a):
    dp = [1] * len(a)                 # dp[i] = 以 a[i] 結尾的 LIS 長度
    for i in range(len(a)):
        for j in range(i):
            if a[j] < a[i]:
                dp[i] = max(dp[i], dp[j] + 1)
    return max(dp, default=0)

print(lis([10, 9, 2, 5, 3, 7, 101, 18]))   # 4（2, 3, 7, 101）`],
    ['（300 進階）用二分搜尋把 LIS 降到 O(n log n)。', String.raw`import bisect

def lis_fast(a):
    tails = []                        # tails[k] = 長度 k+1 的遞增子序列的最小結尾
    for x in a:
        i = bisect.bisect_left(tails, x)
        if i == len(tails):
            tails.append(x)
        else:
            tails[i] = x
    return len(tails)

print(lis_fast([10, 9, 2, 5, 3, 7, 101, 18]))   # 4`]
  ], 'lc_dp');

  L('lc', 'topk', '10. Top-K 堆積：前 k 大 / 前 k 小', String.raw`
= 要找「前 k 大」時，維護一個**大小為 k 的最小堆積**：新元素進來，堆積超過 k 個就把最小的丟掉。最後堆積裡就是最大的 k 個，**O(n log k)**，k 很小時比整個排序 O(n log n) 快，也適合資料流。

## 記住方向
| 要找 | 用 | 原因 |
| 前 k **大** | **最小**堆積，大小 k | 堆頂是「目前第 k 大」，比它小的直接淘汰 |
| 前 k **小** | **最大**堆積（Python 存負數） | 堆頂是「目前第 k 小」 |

## Python 的 heapq
- 只有**最小堆積**；要最大堆積就存 «-x»。
- «heapq.heappush / heappop / heapify»、«heapq.nlargest(k, a)»、«heapq.nsmallest(k, a)»。
- 存 tuple 可以依第一個欄位排序：«(頻率, 值)»、«(距離, x, y)»。

## 例題
| 題目 | 做法 |
| 215 第 k 大元素 | 大小 k 的最小堆積，答案是堆頂 |
| 347 前 k 高頻元素 | Counter + 堆積（或桶排序 O(n)） |
| 973 最接近原點的 k 個點 | 以距離為 key |
| 23 合併 k 個排序串列 | 堆積放每個串列目前的頭 |
`, [
    ['215. 陣列中第 k 大的元素', String.raw`import heapq

def kth_largest(nums, k):
    h = []
    for x in nums:
        heapq.heappush(h, x)
        if len(h) > k:
            heapq.heappop(h)       # 丟掉最小的，只留 k 個最大的
    return h[0]                    # 堆頂 = 第 k 大

print(kth_largest([5, 1, 9, 3, 7, 8], 3))    # 7
print(heapq.nlargest(3, [5, 1, 9, 3, 7, 8])) # [9, 8, 7]`],
    ['347 前 k 高頻 與 23 合併 k 個排序串列', String.raw`import heapq
from collections import Counter

def top_k_frequent(nums, k):
    return [x for x, _ in Counter(nums).most_common(k)]

def merge_k(lists):
    h = [(lst[0], i, 0) for i, lst in enumerate(lists) if lst]
    heapq.heapify(h)
    out = []
    while h:
        v, i, j = heapq.heappop(h)
        out.append(v)
        if j + 1 < len(lists[i]):
            heapq.heappush(h, (lists[i][j + 1], i, j + 1))
    return out

print(top_k_frequent([1, 1, 1, 2, 2, 3], 2))        # [1, 2]
print(merge_k([[1, 4, 5], [1, 3, 4], [2, 6]]))      # [1, 1, 2, 3, 4, 4, 5, 6]`]
  ], [
    ['（973）找出最接近原點的 k 個點。', String.raw`import heapq

def k_closest(points, k):
    return heapq.nsmallest(k, points, key=lambda p: p[0] ** 2 + p[1] ** 2)

print(k_closest([[3, 3], [5, -1], [-2, 4]], 2))   # [[3, 3], [-2, 4]]`]
  ], 'lc_topk');

  L('lc', 'pre', '11. 前綴和 Prefix Sum：區間和一步算出', String.raw`
= 先算 «pre[i] = a[0] + … + a[i-1]»，之後任何區間和 «sum(a[l..r]) = pre[r+1] − pre[l]» 都是 **O(1)**。搭配雜湊表，可以解「和為 k 的子陣列個數」這類滑動窗口處理不了（有負數）的題目。

## 兩個核心公式
- 區間和：«pre[r + 1] - pre[l]»
- 和為 k 的子陣列：走到目前前綴和 s 時，問「**之前有幾個前綴和等於 s − k？**」

## 延伸
| 變形 | 例題 |
| 二維前綴和（矩形區域和） | 304 |
| 前綴和 + 雜湊計數 | 560、974（餘數） |
| 前綴積（除了自己的乘積） | 238 |
| 差分陣列（區間加值） | 1094、370 |

! 雜湊表要先放 «{0: 1}»：代表「從開頭開始」的子陣列。
`, [
    ['303. 區間和查詢', String.raw`from itertools import accumulate

a = [3, 1, 4, 1, 5, 9]
pre = [0] + list(accumulate(a))        # [0, 3, 4, 8, 9, 14, 23]
def range_sum(l, r):
    return pre[r + 1] - pre[l]
print(pre)
print(range_sum(1, 3), sum(a[1:4]))   # 6 6`],
    ['560. 和為 k 的子陣列個數（可有負數）', String.raw`from collections import defaultdict

def subarray_sum(nums, k):
    cnt = defaultdict(int)
    cnt[0] = 1                         # 空前綴
    s = ans = 0
    for x in nums:
        s += x
        ans += cnt[s - k]              # 之前有幾個前綴和 = s - k
        cnt[s] += 1
    return ans

print(subarray_sum([1, 1, 1], 2))            # 2
print(subarray_sum([3, 4, 7, 2, -3, 1, 4, 2], 7))   # 4`]
  ], [
    ['（238）回傳陣列：每個位置是「除了自己以外所有數的乘積」，不能用除法。', String.raw`def product_except_self(a):
    n = len(a)
    out = [1] * n
    left = 1
    for i in range(n):
        out[i] = left; left *= a[i]
    right = 1
    for i in range(n - 1, -1, -1):
        out[i] *= right; right *= a[i]
    return out

print(product_except_self([1, 2, 3, 4]))   # [24, 12, 8, 6]`]
  ], 'lc_pre');

  L('lc', 'mono', '12. 單調堆疊 Monotonic Stack：下一個更大的元素', String.raw`
= 堆疊裡保持**單調遞減**（或遞增）。新元素進來時，把所有比它小的元素彈出——**對那些被彈出的元素來說，新元素就是它們「右邊第一個更大的數」**。每個元素進出堆疊各一次，**O(n)**。

## 模板（下一個更大元素）
- «ans = [-1] * n; st = []»（存索引）
- «for i, x in enumerate(a):» «while st and a[st[-1]] < x:» «j = st.pop(); ans[j] = i»（或 x）
- «st.append(i)»

## 方向對照
| 要找 | 堆疊維持 | 比較 |
| 右邊第一個更大 | 遞減 | 彈出比 x 小的 |
| 右邊第一個更小 | 遞增 | 彈出比 x 大的 |
| 左邊第一個更大 / 更小 | 同上 | 從右往左掃，或彈完後看堆疊頂 |

## 例題
- 739 每日溫度：等幾天會變暖 = 索引差。
- 496 下一個更大元素 I。
- 84 柱狀圖中最大矩形：找左右第一個更矮的柱子（hard，但模板一樣）。
- 42 接雨水：單調堆疊或雙指標。
`, [
    ['739. 每日溫度', String.raw`def daily_temperatures(t):
    ans = [0] * len(t)
    st = []                                  # 存索引，溫度由下往上遞減
    for i, x in enumerate(t):
        while st and t[st[-1]] < x:
            j = st.pop()
            ans[j] = i - j                   # 第 i 天是 j 之後第一個更暖的
        st.append(i)
    return ans

print(daily_temperatures([73, 74, 75, 71, 69, 72, 76, 73]))
# [1, 1, 4, 2, 1, 1, 0, 0]`],
    ['84. 柱狀圖中最大的矩形', String.raw`def largest_rectangle(h):
    h = h + [0]                              # 哨兵：最後把堆疊清空
    st, best = [], 0
    for i, x in enumerate(h):
        while st and h[st[-1]] >= x:
            height = h[st.pop()]
            left = st[-1] + 1 if st else 0   # 左邊第一個更矮的下一格
            best = max(best, height * (i - left))
        st.append(i)
    return best

print(largest_rectangle([2, 1, 5, 6, 2, 3]))   # 10`]
  ], [
    ['（503）循環陣列的下一個更大元素：陣列尾巴接回開頭。', String.raw`def next_greater_circular(a):
    n = len(a)
    ans, st = [-1] * n, []
    for i in range(2 * n):                   # 繞兩圈
        x = a[i % n]
        while st and a[st[-1]] < x:
            ans[st.pop()] = x
        if i < n:
            st.append(i)
    return ans

print(next_greater_circular([1, 2, 1]))   # [2, -1, 2]`]
  ], 'lc_mono');

  L('lc', 'intv', '13. 區間 Intervals：排序後合併', String.raw`
= 區間題幾乎都是**先依起點排序**，然後一個一個看：和前一個重疊就合併，不重疊就開新的。排序 O(n log n) 之後只要掃一遍。

## 兩個區間何時重疊
排序後，目前區間 «[s, e]» 和上一個合併好的 «[ps, pe]»：«s <= pe» 就重疊，合併成 «[ps, max(pe, e)]»。

## 題型
| 題目 | 做法 |
| 56 合併區間 | 依起點排序，重疊就延長終點 |
| 57 插入區間 | 左邊不重疊的、重疊的合併、右邊不重疊的 |
| 435 移除最少區間使其不重疊 | **依終點排序**，貪婪地保留結束最早的 |
| 252 / 253 會議室 | 依起點排序；需要幾間房 → 堆積存結束時間，或掃描線 |

> 依「終點」排序的貪婪法是經典：每次選結束最早的，留給後面的空間最多。
`, [
    ['56. 合併區間', String.raw`def merge(intervals):
    intervals.sort(key=lambda x: x[0])
    out = []
    for s, e in intervals:
        if out and s <= out[-1][1]:
            out[-1][1] = max(out[-1][1], e)     # 重疊：延長
        else:
            out.append([s, e])                  # 不重疊：開新的
    return out

print(merge([[1, 3], [8, 10], [2, 6], [15, 18], [9, 12]]))
# [[1, 6], [8, 12], [15, 18]]`],
    ['435 移除最少區間 與 253 會議室數量', String.raw`import heapq

def erase_overlap(iv):
    iv.sort(key=lambda x: x[1])                 # 依結束時間排序
    end, keep = float("-inf"), 0
    for s, e in iv:
        if s >= end:
            keep += 1; end = e
    return len(iv) - keep

def min_rooms(iv):
    iv.sort()
    ends = []                                   # 正在使用的會議室的結束時間
    for s, e in iv:
        if ends and ends[0] <= s:
            heapq.heappop(ends)                 # 有會議室空出來了
        heapq.heappush(ends, e)
    return len(ends)

print(erase_overlap([[1, 2], [2, 3], [3, 4], [1, 3]]))   # 1
print(min_rooms([[0, 30], [5, 10], [15, 20]]))           # 2`]
  ], [
    ['（57）在已排序且不重疊的區間清單中插入一個新區間並合併。', String.raw`def insert(iv, new):
    s, e = new
    left = [x for x in iv if x[1] < s]
    right = [x for x in iv if x[0] > e]
    mid = [x for x in iv if not (x[1] < s or x[0] > e)]
    if mid:
        s = min(s, mid[0][0]); e = max(e, mid[-1][1])
    return left + [[s, e]] + right

print(insert([[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8]))
# [[1, 2], [3, 10], [12, 16]]`]
  ], 'lc_intv');

  L('lc', 'topo', '14. 拓撲排序 Topological Sort：處理依賴順序', String.raw`
= 有向無環圖（DAG）中，把節點排成「**每條邊都從前面指向後面**」的順序，例如先修課程、編譯順序、IC 流程的步驟相依。常用 **Kahn 演算法（BFS）**。

## Kahn 演算法
1. 計算每個節點的**入度**（有幾條邊指向它）。
2. 把入度為 0 的節點放進佇列（沒有前置條件，可以先做）。
3. 取出一個節點加入結果，把它指向的節點入度減 1；變成 0 就加入佇列。
4. 結果的節點數 < 總數 → **有環**，不可能完成。

## 例題
| 題目 | 問的是 |
| 207 課程表 | 能不能修完（有沒有環） |
| 210 課程表 II | 給出一種修課順序 |
| 269 外星文字典 | 從字詞順序推出字母順序 |

> 也可以用 DFS 後序：走完一個節點的所有後繼才把它加入結果，最後反轉。用三種顏色（未訪、訪問中、完成）偵測環。
`, [
    ['207 / 210. 課程表（Kahn）', String.raw`from collections import deque, defaultdict

def find_order(n, prereq):
    g = defaultdict(list)
    indeg = [0] * n
    for course, pre in prereq:          # 先修 pre 才能修 course
        g[pre].append(course)
        indeg[course] += 1
    q = deque(i for i in range(n) if indeg[i] == 0)
    order = []
    while q:
        u = q.popleft()
        order.append(u)
        for v in g[u]:
            indeg[v] -= 1
            if indeg[v] == 0:
                q.append(v)
    return order if len(order) == n else []    # 空 = 有環

print(find_order(4, [[1, 0], [2, 0], [3, 1], [3, 2]]))   # [0, 1, 2, 3]
print(find_order(2, [[0, 1], [1, 0]]))                   # []（有環）`],
    ['IC 流程的相依順序', String.raw`from graphlib import TopologicalSorter   # Python 3.9+ 內建

deps = {
    "synthesis": {"rtl_lint"},
    "dft_insert": {"synthesis"},
    "sta": {"synthesis"},
    "place_route": {"dft_insert"},
    "signoff_sta": {"place_route", "sta"},
}
print(list(TopologicalSorter(deps).static_order()))`]
  ], [
    ['（207）用 DFS 三色標記判斷課程能否全部修完。', String.raw`def can_finish(n, prereq):
    g = [[] for _ in range(n)]
    for c, p in prereq:
        g[p].append(c)
    state = [0] * n                    # 0 未訪、1 訪問中、2 完成
    def dfs(u):
        if state[u] == 1: return False # 回到訪問中的節點 → 有環
        if state[u] == 2: return True
        state[u] = 1
        if not all(dfs(v) for v in g[u]): return False
        state[u] = 2
        return True
    return all(dfs(i) for i in range(n))

print(can_finish(2, [[1, 0]]), can_finish(2, [[1, 0], [0, 1]]))   # True False`]
  ], 'lc_topo');
})();
// ================= Python 頁：深色霓虹主題 + 資料結構 / LeetCode 動畫看板 =================
(() => {
  const V = window.PYVIZ = window.PYVIZ || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const C = { g: '#4ade80', o: '#fb923c', y: '#fbbf24', b: '#60a5fa', p: '#a78bfa', t: '#2dd4bf', k: '#f472b6', r: '#f87171', c: '#22d3ee' };

  // ---------- 小型 Python 上色（看板用） ----------
  const KW = /^(if|else|elif|while|for|in|return|def|not|and|or|True|False|None|import|from|lambda|class)$/;
  function hl(code) {
    return code.split('\n').map(line => {
      let out = '', last = 0, m; const re = /(#.*$)|("[^"]*"|'[^']*')|(\b\d+\b)|(\.[A-Za-z_]\w*(?=\())|([A-Za-z_]\w*(?=\())|([A-Za-z_]\w*)/g;
      while ((m = re.exec(line))) {
        out += esc(line.slice(last, m.index)); last = re.lastIndex; const t = esc(m[0]);
        if (m[1]) out += `<i class="vc">${t}</i>`; else if (m[2] || m[3]) out += `<i class="vs">${t}</i>`;
        else if (m[4]) out += '.' + `<i class="vf">${t.slice(1)}</i>`; else if (m[5]) out += KW.test(m[5]) ? `<i class="vk">${t}</i>` : `<i class="vf">${t}</i>`;
        else out += KW.test(m[6]) ? `<i class="vk">${t}</i>` : t;
      }
      return out + esc(line.slice(last));
    }).join('\n');
  }

  // ---------- 繪圖小工具 ----------
  const bx = (v, c = '') => `<span class="vb ${c}">${esc(v)}</span>`;
  function arr(a, o = {}) {
    return '<div class="varr">' + a.map((v, i) => `<div class="vcl"><div class="vtp">${o.top?.[i] ?? ''}</div>${bx(v, o.cls?.[i] || '')}<div class="vbt">${o.idx ? i : (o.bot?.[i] ?? '')}</div></div>`).join('') + '</div>';
  }
  const cap = (s, c = 'o') => `<div class="vcap" style="color:${C[c] || c}">${s}</div>`;
  const wrap = (...a) => `<div class="vfr">${a.join('')}</div>`;
  function svgG(nodes, edges, w, h, cls = {}, ecls = {}, opt = {}) {
    const P = Object.fromEntries(nodes.map(n => [n.id, n]));
    let s = `<svg class="vsvg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">`;
    if (opt.defs) s += opt.defs;
    edges.forEach(([a, b]) => { const A = P[a], B = P[b]; s += `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" class="ve ${ecls[a + '-' + b] || ecls[b + '-' + a] || ''}"${opt.arrow ? ` marker-end="url(#${opt.arrow})"` : ''}/>`; });
    if (opt.extra) s += opt.extra;
    nodes.forEach(n => { s += `<g class="vn ${cls[n.id] || ''}"><circle cx="${n.x}" cy="${n.y}" r="${opt.r || 11}"/><text x="${n.x}" y="${n.y + 3.5}">${esc(n.label ?? n.id)}</text>${n.tag ? `<text class="vtag" x="${n.x}" y="${n.y - 15}">${esc(n.tag)}</text>` : ''}</g>`; });
    return s + '</svg>';
  }
  const TP = [[100, 14], [56, 46], [144, 46], [32, 80], [80, 80], [120, 80], [168, 80]];   // 7 節點完全二元樹座標
  const treeEdges = n => Array.from({ length: n }, (_, i) => i).filter(i => i > 0).map(i => [(i - 1) >> 1, i]);
  const F = (html, hold = 1) => [html, hold];

  // ================= 8 種資料結構 =================
  const DS = {};
  DS.array = () => { const a = [4, 8, 15, 16, 23, 42]; return [1, 3, 5, 0, 4, 2].map(i => F(wrap(arr(a, { idx: 1, top: { [i]: `a[${i}]▼` }, cls: { [i]: 'g' } }), cap(`x = a[${i}] → ${a[i]}　直接跳到索引`)), 2)); };
  DS.linked = () => {
    const v = [3, 7, 1, 9], fr = [];
    const draw = (cls, c) => wrap(`<div class="vrow"><span class="vlab">head</span>${v.map((x, i) => bx(x, cls[i] || '')).join('<span class="var">→</span>')}<span class="var">→</span><span class="vnone">None</span></div>`, c);
    [9, 5].forEach(t => {
      for (let k = 0; k < v.length; k++) {
        const cls = {}; for (let j = 0; j < k; j++) cls[j] = 'dim'; cls[k] = v[k] === t ? 'g' : 'o';
        fr.push(F(draw(cls, cap(`search ${t} · step ${k + 1}`)), 1));
        if (v[k] === t) { fr.push(F(draw(cls, cap(`找到 ${t} ✓ 走了 ${k + 1} 步`, 'g')), 2)); break; }
        if (k === v.length - 1) fr.push(F(draw(Object.fromEntries(v.map((_, j) => [j, 'dim'])), cap(`走到 None：找不到 ${t}`, 'r')), 2));
      }
    });
    return fr;
  };
  DS.hash = () => {
    const base = ['ana:25', '', 'bob:31', ''];
    const draw = (key, hs, b, slot, c) => wrap(`<div class="vrow"><span class="vb g">"${key}"</span><span class="var">→</span><span class="vb vhash ${hs ? 'o' : ''}">hash</span><span class="var">→</span><div class="vbk">${slot.map((s, i) => `<div><em>${i}</em>${bx(s || ' ', i === b ? (hs === 2 ? 'g' : 'o') : '')}</div>`).join('')}</div></div>`, c);
    return [F(draw('kim', 0, -1, base, cap('put "kim": 先算 hash')), 1), F(draw('kim', 1, 3, base, cap('hash("kim") % 4 = 3 → bucket 3')), 1),
      F(draw('kim', 2, 3, ['ana:25', '', 'bob:31', 'kim:19'], cap('放進 bucket 3，不用掃描 ✓', 'g')), 2),
      F(draw('bob', 1, 2, ['ana:25', '', 'bob:31', 'kim:19'], cap('get "bob" → bucket 2')), 1), F(draw('bob', 2, 2, ['ana:25', '', 'bob:31', 'kim:19'], cap('→ 31 平均 O(1) ✓', 'g')), 2)];
  };
  DS.stack = () => {
    const ops = [['push', 5], ['push', 8], ['push', 2], ['pop'], ['push', 6], ['pop'], ['pop']]; let st = [], fr = [];
    const draw = (hl, c) => wrap(`<div class="vrow"><div class="vstk">${[0, 1, 2, 3].map(i => st[i] === undefined ? '<span class="vb ghost"> </span>' : bx(st[i], i === st.length - 1 ? hl : '')).reverse().join('')}</div><span class="vlab">← top</span></div>`, c);
    fr.push(F(draw('', cap('stack = []')), 1));
    ops.forEach(([o, x]) => { if (o === 'push') { st.push(x); fr.push(F(draw('g', cap(`append(${x})`, 'g')), 1)); } else { fr.push(F(draw('o', cap(`pop() → ${st[st.length - 1]}　LIFO`)), 1)); st.pop(); } });
    return fr;
  };
  DS.queue = () => {
    let q = [2, 9]; const fr = [];
    const draw = (cls, c) => wrap(`<div class="vrow"><span class="vlab">front</span><div class="vq">${q.map((x, i) => bx(x, cls[i] || '')).join('')}</div><span class="vlab">back</span></div>`, c);
    fr.push(F(draw({}, cap('q = deque([2, 9])')), 1));
    [['in', 4], ['out'], ['in', 6], ['out'], ['in', 3]].forEach(([o, x]) => {
      if (o === 'in') { q.push(x); fr.push(F(draw({ [q.length - 1]: 'g' }, cap(`append(${x}) → back`, 'g')), 1)); }
      else { fr.push(F(draw({ 0: 'o' }, cap(`popleft() → ${q[0]}　FIFO`)), 1)); q.shift(); }
    });
    return fr;
  };
  function heapFrames(start, pushV) {
    const h = start.slice(), fr = [];
    const draw = (cls, c, ec = {}) => wrap(svgG(h.map((v, i) => ({ id: i, x: TP[i][0], y: TP[i][1], label: v })), treeEdges(h.length), 200, 94, cls, ec), `<div class="vmono">h = [${h.join(', ')}]</div>`, c);
    fr.push(F(draw({}, cap('heappush(h, ' + pushV + ')')), 1));
    h.push(pushV); let i = h.length - 1;
    fr.push(F(draw({ [i]: 'o' }, cap('放到最後，準備 sift up')), 1));
    while (i > 0) { const p = (i - 1) >> 1; if (h[p] <= h[i]) break; [h[p], h[i]] = [h[i], h[p]]; fr.push(F(draw({ [p]: 'o', [i]: 'y' }, cap(`比父節點小 → 交換`), { [p + '-' + i]: 'hl' }), 1)); i = p; }
    fr.push(F(draw({ 0: 'g' }, cap(`堆頂 h[0] = ${h[0]} 是最小值 ✓`, 'g')), 2));
    const top = h[0]; h[0] = h.pop(); i = 0;
    fr.push(F(draw({ 0: 'o' }, cap(`heappop → ${top}，最後一個搬到堆頂`)), 1));
    for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l] < h[m]) m = l; if (r < h.length && h[r] < h[m]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; fr.push(F(draw({ [i]: 'y', [m]: 'o' }, cap('sift down：和較小的子節點交換'), { [i + '-' + m]: 'hl' }), 1)); i = m; }
    fr.push(F(draw({ 0: 'g' }, cap('恢復堆積性質 ✓', 'g')), 2));
    return fr;
  }
  DS.heap = () => heapFrames([1, 3, 2, 7, 4, 5], 0);
  DS.bst = () => {
    const vals = [8, 4, 12, 2, 6, 10, 14], fr = [];
    const draw = (cls, ec, c) => wrap(svgG(vals.map((v, i) => ({ id: i, x: TP[i][0], y: TP[i][1], label: v })), treeEdges(7), 200, 94, cls, ec), c);
    [14, 6, 11].forEach(t => {
      let i = 0; const cls = {}, ec = {};
      while (i < 7) {
        cls[i] = vals[i] === t ? 'g' : 'o';
        if (vals[i] === t) { fr.push(F(draw({ ...cls }, { ...ec }, cap(`found ${t} ✓`, 'g')), 2)); break; }
        const nx = t < vals[i] ? 2 * i + 1 : 2 * i + 2;
        fr.push(F(draw({ ...cls }, { ...ec }, cap(`${t} ${t < vals[i] ? '<' : '>'} ${vals[i]} → 往${t < vals[i] ? '左' : '右'}`)), 1));
        cls[i] = 'y'; if (nx >= 7) { fr.push(F(draw({ ...cls }, { ...ec }, cap(`走到空節點：沒有 ${t}`, 'r')), 2)); break; }
        ec[i + '-' + nx] = 'hl'; i = nx;
      }
    });
    return fr;
  };
  const GN = [{ id: 'A', x: 18, y: 48 }, { id: 'B', x: 72, y: 14 }, { id: 'C', x: 72, y: 82 }, { id: 'D', x: 132, y: 14 }, { id: 'E', x: 132, y: 82 }, { id: 'F', x: 186, y: 48 }];
  const GE = [['A', 'B'], ['A', 'C'], ['B', 'D'], ['B', 'E'], ['C', 'E'], ['D', 'F'], ['E', 'F']];
  function graphBFS(start) {
    const adj = {}; GN.forEach(n => (adj[n.id] = [])); GE.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
    const seen = new Set([start]), q = [start], done = new Set(), ec = {}, fr = [];
    const draw = (cur, c) => { const cls = {}; seen.forEach(x => (cls[x] = 'o')); done.forEach(x => (cls[x] = 'g')); if (cur) cls[cur] = 'y'; return wrap(svgG(GN, GE, 204, 96, cls, ec), c); };
    fr.push(F(draw(null, cap(`bfs(g, start="${start}")　queue = [${start}]`)), 1));
    while (q.length) {
      const u = q.shift();
      adj[u].forEach(v => { if (!seen.has(v)) { seen.add(v); q.push(v); ec[u + '-' + v] = 'hl'; } });
      done.add(u); fr.push(F(draw(u, cap(`visit ${u}　queue = [${q.join(', ')}]`)), 1));
    }
    fr.push(F(draw(null, cap('全部走訪完成 O(V + E) ✓', 'g')), 2));
    return fr;
  }
  DS.graph = () => graphBFS('A');

  const DSROWS = [
    ['array', '1. Array 陣列', 'a = [4, 8, 15, 16, 23, 42]\nx = a[3]   # 16', 'O(1)', '依索引存取'],
    ['linked', '2. Linked List 鏈結串列', 'node = head\nwhile node: node = node.next', 'O(n)', '搜尋 · 頭部插入 O(1)'],
    ['hash', '3. Hash Map 雜湊表', 'ages["bob"] = 31\nprint(ages["bob"])   # 31', 'O(1)', '平均 get / put'],
    ['stack', '4. Stack 堆疊', 'stack.append(x)\ntop = stack.pop()   # LIFO', 'O(1)', 'push / pop'],
    ['queue', '5. Queue 佇列', 'q = deque(); q.append(x)\nfirst = q.popleft()   # FIFO', 'O(1)', 'enqueue / dequeue'],
    ['heap', '6. Heap 堆積', 'heapq.heappush(h, x)\nsmallest = heapq.heappop(h)', 'O(log n)', 'push / pop · peek O(1)'],
    ['bst', '7. Tree (BST) 二元搜尋樹', 'if x < node.val: node = node.left\nelse: node = node.right', 'O(log n)', '搜尋（平衡時）'],
    ['graph', '8. Graph 圖', 'g = {"A": ["B", "C"], ...}\nbfs(g, start="A")', 'O(V + E)', 'BFS / DFS 走訪全部'],
  ];

  // ================= LeetCode 模式 =================
  const LC = {};
  LC.tp = () => {
    const a = [1, 3, 4, 6, 8, 11], t = 10, fr = []; let l = 0, r = a.length - 1;
    while (l < r) {
      const s = a[l] + a[r], cls = {}; for (let i = 0; i < a.length; i++) if (i < l || i > r) cls[i] = 'dim'; cls[l] = cls[r] = s === t ? 'g' : 'o';
      const msg = s === t ? `${a[l]} + ${a[r]} == ${t} ✓` : s < t ? `${a[l]} + ${a[r]} = ${s} < ${t} → l += 1` : `${a[l]} + ${a[r]} = ${s} > ${t} → r -= 1`;
      fr.push(F(wrap(arr(a, { cls, bot: { [l]: '▲L', [r]: '▲R' } }), cap(msg, s === t ? 'g' : 'o')), s === t ? 2 : 1));
      if (s === t) break; if (s < t) l++; else r--;
    }
    return fr;
  };
  LC.sw = () => {
    const a = [2, 1, 5, 1, 3, 2], k = 3, fr = []; let best = -1;
    for (let i = 0; i + k <= a.length; i++) {
      const s = a.slice(i, i + k).reduce((x, y) => x + y, 0); best = Math.max(best, s);
      const cls = {}; for (let j = i; j < i + k; j++) cls[j] = 'w';
      fr.push(F(wrap(arr(a, { cls, bot: { [i + 1]: 'window' } }), cap(`k=${k} sum=${s} best=${best}`, 'p')), 1));
    }
    let bi = 0, bs = -1; for (let i = 0; i + k <= a.length; i++) { const s = a.slice(i, i + k).reduce((x, y) => x + y, 0); if (s > bs) { bs = s; bi = i; } }
    const cls = {}; for (let j = bi; j < bi + k; j++) cls[j] = 'g';
    fr.push(F(wrap(arr(a, { cls }), cap(`最佳窗口 [${a.slice(bi, bi + k).join(', ')}] = ${bs} ✓`, 'g')), 2));
    return fr;
  };
  LC.fs = () => {
    const nx = i => (i < 5 ? i + 1 : 2), fr = [];
    const draw = (s, f, meet) => {
      const nodes = [0, 1, 2, 3, 4, 5].map(i => ({ id: i, x: 16 + i * 34, y: 36, tag: [s === i ? 'S' : '', f === i ? 'F' : ''].filter(Boolean).join('') }));
      const cls = {}; cls[s] = meet ? 'g' : 'o'; if (!meet) cls[f] = 'y';
      const extra = '<path d="M 186 47 C 170 80, 84 80, 84 47" class="ve vdash" marker-end="url(#varw)"/>';
      const defs = '<defs><marker id="varw" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#5b6b7a"/></marker></defs>';
      return svgG(nodes, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]], 204, 84, cls, {}, { extra, defs, r: 10 });
    };
    let s = 0, f = 0; fr.push(F(wrap(draw(s, f), cap('slow = fast = head')), 1));
    for (let k = 0; k < 10; k++) {
      s = nx(s); f = nx(nx(f));
      if (s === f) { fr.push(F(wrap(draw(s, f, 1), cap(`slow == fast（節點 ${s}）→ 有環 ✓`, 'g')), 2)); break; }
      fr.push(F(wrap(draw(s, f), cap(`slow → ${s}（1 步）　fast → ${f}（2 步）`, 't')), 1));
    }
    return fr;
  };
  LC.bs = () => {
    const a = [2, 5, 8, 12, 16, 23, 38, 56], t = 23, fr = []; let lo = 0, hi = a.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1, cls = {}; for (let i = 0; i < a.length; i++) if (i < lo || i >= hi) cls[i] = 'dim'; cls[mid] = a[mid] === t ? 'g' : 'o';
      fr.push(F(wrap(arr(a, { cls, bot: { [mid]: '▲mid' } }), cap(`lo=${lo} hi=${hi} mid=${mid}　a[mid]=${a[mid]} ${a[mid] >= t ? '≥' : '<'} ${t} → ${a[mid] >= t ? 'hi = mid' : 'lo = mid + 1'}`, 'k')), 1));
      if (a[mid] >= t) hi = mid; else lo = mid + 1;
    }
    const cls = {}; a.forEach((_, i) => { if (i !== lo) cls[i] = 'dim'; }); cls[lo] = 'g';
    fr.push(F(wrap(arr(a, { cls, bot: { [lo]: '▲' } }), cap(`找到 ${t} 在 index ${lo}，只看了 3 次 ✓`, 'g')), 2));
    return fr;
  };
  LC.hm = () => {
    const a = [3, 8, 2, 7], t = 9, seen = {}, fr = [];
    const draw = (i, c, g) => wrap(`<div class="vrow">${arr(a, { cls: { [i]: g ? 'g' : 'o' }, idx: 1 }).replace('varr', 'varr vsm')}<div class="vseen"><span class="vlab">seen</span>${Object.keys(seen).length ? Object.entries(seen).map(([k, v]) => bx(k + ':' + v, g && +k === t - a[i] ? 'g' : '')).join('') : '<span class="vlab">{ }</span>'}</div></div>`, c);
    for (let i = 0; i < a.length; i++) {
      const need = t - a[i];
      if (need in seen) { fr.push(F(draw(i, cap(`x=${a[i]} need ${need} → 在 seen 裡 ✓ 答案 [${seen[need]}, ${i}]`, 'g'), 1), 2)); break; }
      fr.push(F(draw(i, cap(`x=${a[i]} need ${need} → 沒看過，seen[${a[i]}] = ${i}`, 'o')), 1)); seen[a[i]] = i;
    }
    return fr;
  };
  function treeOrder(order, label, color) {
    const fr = [], vis = [];
    const draw = (cur, c) => { const cls = {}; vis.forEach(i => (cls[i] = 'v' + color)); if (cur != null) cls[cur] = 'y'; return wrap(svgG(TP.map((p, i) => ({ id: i, x: p[0], y: p[1], label: i + 1 })), treeEdges(7), 200, 94, cls), c); };
    fr.push(F(draw(null, cap(label[0], color)), 1));
    order.forEach((n, k) => { fr.push(F(draw(n, cap(label[1](n, k), color)), 1)); vis.push(n); });
    fr.push(F(draw(null, cap(label[2], 'g')), 2));
    return fr;
  }
  LC.bfs = () => treeOrder([0, 1, 2, 3, 4, 5, 6], ['q = deque([root])', (n, k) => `第 ${n === 0 ? 0 : n < 3 ? 1 : 2} 層 · popleft → ${n + 1}`, '層序：1 | 2 3 | 4 5 6 7 ✓'], 'o');
  LC.dfs = () => treeOrder([0, 1, 3, 4, 2, 5, 6], ['dfs(root)', (n, k) => `走到 ${n + 1}，${n >= 3 ? '葉子 → 回頭' : '繼續往左下'}`, '前序：1 2 4 5 3 6 7 ✓'], 'k');
  LC.bt = () => {
    const fr = [], path = [], res = [], nums = [1, 2, 3];
    const draw = (c, hlLast) => wrap(`<div class="vrow"><span class="vlab">path</span>${[0, 1, 2].map(i => path[i] === undefined ? '<span class="vb ghost"> </span>' : bx(path[i], i === path.length - 1 && hlLast ? hlLast : 'g')).join('')}</div><div class="vres">${res.map(r => `<span>[${r.join(',')}]</span>`).join('')}</div>`, c);
    const go = () => {
      if (path.length === 3) { res.push(path.slice()); fr.push(F(draw(cap(`[${path.join(',')}] ✓ 加入答案`, 'g')), 1)); return; }
      for (const x of nums) {
        if (path.includes(x)) continue;
        path.push(x); fr.push(F(draw(cap(`choose ${x} → path.append(${x})`, 'g'), 'o'), 1));
        go();
        const u = path.pop(); fr.push(F(draw(cap(`undo ${u} ↩ path.pop()`, 'y')), 1));
      }
    };
    go(); fr.push(F(draw(cap(`共 ${res.length} 種排列 ✓`, 'g')), 2));
    return fr;
  };
  LC.dp = () => {
    const n = 8, dp = [1, 1], fr = [];
    const draw = (i, c) => wrap(arr(Array.from({ length: n }, (_, k) => k <= i ? dp[k] : ''), { idx: 1, cls: Object.fromEntries(Array.from({ length: n }, (_, k) => [k, k === i ? 'g' : (k === i - 1 || k === i - 2) ? 'b' : k < i ? 'f' : 'ghost'])) }), c);
    fr.push(F(draw(1, cap('dp[0] = dp[1] = 1', 'b')), 1));
    for (let i = 2; i < n; i++) { dp[i] = dp[i - 1] + dp[i - 2]; fr.push(F(draw(i, cap(`dp[${i}] = ${dp[i - 1]} + ${dp[i - 2]} = ${dp[i]}　重用小問題的答案`, 'b')), 1)); }
    fr.push(F(draw(n - 1, cap('爬 7 階共 21 種走法 ✓', 'g')), 2));
    return fr;
  };
  LC.topk = () => {
    const s = [5, 1, 9, 3, 7, 8], k = 3, h = [], fr = [];
    const draw = (i, c, popped) => wrap(`<div class="vrow"><span class="vlab">stream</span>${s.map((x, j) => bx(x, j === i ? 'o' : j < i ? 'dim' : '')).join('')}</div><div class="vrow"><span class="vlab">heap k=${k}</span>${h.slice().sort((a, b) => a - b).map((x, j) => bx(x, j === 0 ? 'r' : '')).join('')}${popped != null ? `<span class="vlab" style="color:${C.r}">pop ${popped} ✗</span>` : ''}</div>`, c);
    s.forEach((x, i) => {
      h.push(x); h.sort((a, b) => a - b);
      if (h.length > k) { fr.push(F(draw(i, cap(`push ${x}：超過 k 個`, 'o')), 1)); const p = h.shift(); fr.push(F(draw(i, cap(`heappop → 丟掉最小的 ${p}`, 'r'), p), 1)); }
      else fr.push(F(draw(i, cap(`push ${x}`, 'o')), 1));
    });
    fr.push(F(draw(s.length, cap(`前 ${k} 大 = [${h.slice().sort((a, b) => b - a).join(', ')}] ✓　堆頂 ${h[0]} 是第 ${k} 大`, 'g')), 2));
    return fr;
  };
  LC.pre = () => {
    const a = [3, 1, 4, 1, 5, 9], pre = [0], fr = [];
    const draw = (cA, cP, c) => wrap(`<div class="vrow"><span class="vlab">a</span>${arr(a, { cls: cA, idx: 1 })}</div><div class="vrow"><span class="vlab">pre</span>${arr(Array.from({ length: 7 }, (_, i) => pre[i] ?? ''), { cls: cP, idx: 1 })}</div>`, c);
    fr.push(F(draw({}, { 0: 'b' }, cap('pre[0] = 0', 'b')), 1));
    a.forEach((x, i) => { pre.push(pre[i] + x); fr.push(F(draw({ [i]: 'o' }, { [i]: 'b', [i + 1]: 'g' }, cap(`pre[${i + 1}] = pre[${i}] + a[${i}] = ${pre[i + 1]}`, 'b')), 1)); });
    fr.push(F(draw({ 1: 'g', 2: 'g', 3: 'g' }, { 4: 'o', 1: 'o' }, cap('sum(a[1..3]) = pre[4] − pre[1] = 9 − 3 = 6　O(1) ✓', 'g')), 3));
    return fr;
  };
  LC.mono = () => {
    const t = [73, 74, 75, 71, 69, 72, 76, 73], ans = Array(t.length).fill(''), st = [], fr = [];
    const draw = (i, c) => wrap(`<div class="vrow"><span class="vlab">temp</span>${arr(t, { cls: Object.fromEntries([[i, 'o'], ...st.map(j => [j, 'b'])]), idx: 1 }).replace('varr', 'varr vsm')}</div><div class="vrow"><span class="vlab">stack</span>${st.length ? st.map(j => bx(t[j], 'b')).join('') : '<span class="vlab">[ ]</span>'}</div><div class="vrow"><span class="vlab">ans</span>${arr(ans).replace('varr', 'varr vsm')}</div>`, c);
    t.forEach((x, i) => {
      while (st.length && t[st[st.length - 1]] < x) { const j = st.pop(); ans[j] = i - j; fr.push(F(draw(i, cap(`${x} > ${t[j]} → pop，ans[${j}] = ${i} − ${j} = ${i - j}`, 'b')), 1)); }
      st.push(i); fr.push(F(draw(i, cap(`push ${x}（堆疊保持遞減）`, 'o')), 1));
    });
    st.forEach(j => (ans[j] = 0)); fr.push(F(draw(-1, cap('剩下的找不到更暖的 → 0 ✓', 'g')), 2));
    return fr;
  };
  LC.intv = () => {
    const iv = [[1, 3], [2, 6], [8, 10], [9, 12], [15, 18]], out = [], fr = [];
    const bar = (s, e, c, y) => `<i class="vbar ${c}" style="left:${s / 19 * 100}%;width:${(e - s) / 19 * 100}%;top:${y}px">${s}–${e}</i>`;
    const draw = (cur, c) => wrap(`<div class="vtl">${iv.map((x, i) => bar(x[0], x[1], i === cur ? 'o' : i < cur ? 'dim' : '', 2 + i * 13)).join('')}${out.map(x => bar(x[0], x[1], 'g', 86)).join('')}<span class="vtlab">merged</span></div>`, c);
    fr.push(F(draw(-1, cap('依起點排序後逐一處理')), 1));
    iv.forEach((x, i) => {
      if (out.length && x[0] <= out[out.length - 1][1]) { out[out.length - 1][1] = Math.max(out[out.length - 1][1], x[1]); fr.push(F(draw(i, cap(`[${x}] 和前一個重疊 → 合併成 [${out[out.length - 1]}]`, 'o')), 1)); }
      else { out.push(x.slice()); fr.push(F(draw(i, cap(`[${x}] 不重疊 → 新增`, 'g')), 1)); }
    });
    fr.push(F(draw(99, cap(`結果 ${out.map(x => '[' + x + ']').join(' ')} ✓`, 'g')), 2));
    return fr;
  };
  LC.topo = () => {
    const N = [{ id: 'A', x: 18, y: 28 }, { id: 'B', x: 18, y: 86 }, { id: 'C', x: 80, y: 28 }, { id: 'E', x: 80, y: 86 }, { id: 'D', x: 140, y: 28 }, { id: 'F', x: 190, y: 57 }];
    const E = [['A', 'C'], ['B', 'C'], ['B', 'E'], ['C', 'D'], ['D', 'F'], ['E', 'F']];
    const indeg = {}; N.forEach(n => (indeg[n.id] = 0)); E.forEach(([, b]) => indeg[b]++);
    const q = N.filter(n => !indeg[n.id]).map(n => n.id), order = [], fr = [];
    const defs = '<defs><marker id="varw2" viewBox="0 0 10 10" refX="21" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#5b6b7a"/></marker></defs>';
    const draw = (cur, c) => { const cls = {}; order.forEach(x => (cls[x] = 'g')); q.forEach(x => (cls[x] = 'o')); if (cur) cls[cur] = 'y'; return wrap(svgG(N.map(n => ({ ...n, tag: order.includes(n.id) ? '' : 'in' + indeg[n.id] })), E, 208, 104, cls, {}, { arrow: 'varw2', defs }), `<div class="vmono">order = [${order.join(', ')}]　queue = [${q.join(', ')}]</div>`, c); };
    fr.push(F(draw(null, cap('入度 0 的 A、B 先放進佇列', 't')), 1));
    while (q.length) { const u = q.shift(); order.push(u); E.filter(e => e[0] === u).forEach(([, v]) => { if (--indeg[v] === 0) q.push(v); }); fr.push(F(draw(u, cap(`取出 ${u}，鄰居入度 −1，變 0 的進佇列`, 't')), 1)); }
    fr.push(F(draw(null, cap(`拓撲順序 ${order.join(' → ')} ✓`, 'g')), 2));
    return fr;
  };

  const LCROWS = [
    ['tp', '1. Two Pointers 雙指標', 'b', 'l, r = 0, len(a) - 1\nif a[l] + a[r] < t: l += 1', 'Pairs', '排序陣列找配對'],
    ['sw', '2. Sliding Window 滑動窗口', 'p', 's += a[r] - a[r - k]\nbest = max(best, s)', 'Subarrays', '最佳的連續區間'],
    ['fs', '3. Fast & Slow 快慢指標', 't', 'slow = slow.next\nfast = fast.next.next   # 2x', 'Cycles', '鏈結串列找環 / 中點'],
    ['bs', '4. Binary Search 二分搜尋', 'k', 'mid = (lo + hi) // 2\nif a[mid] < t: lo = mid + 1', 'Sorted', '每次砍一半'],
    ['hm', '5. Hash Map 雜湊表', 'y', 'if t - x in seen: return True\nseen[x] = i', 'Lookups', '看過了嗎？'],
    ['bfs', '6. BFS 廣度優先', 'o', 'q = deque([root])\nnode = q.popleft()', 'Shortest', '分層、最少步數'],
    ['dfs', '7. DFS 深度優先', 'k', 'def dfs(n):\n    for c in n.kids: dfs(c)', 'Explore', '所有路徑、連通塊'],
    ['bt', '8. Backtracking 回溯', 'g', 'path.append(x); solve(path)\npath.pop()   # undo', 'All combos', '試、撤銷、再試'],
    ['dp', '9. Dynamic Programming 動態規劃', 'b', 'dp[i] = dp[i - 1] + dp[i - 2]\n# reuse smaller answers', 'Overlap', '重用子問題'],
    ['topk', '10. Top-K Heap 堆積', 'r', 'heapq.heappush(h, x)\nif len(h) > k: heapq.heappop(h)', 'Top K', '前 k 大 / 小'],
  ];
  const LCX = {
    pre: ['Prefix Sum 前綴和', 'c', 'pre[i + 1] = pre[i] + a[i]\ns = pre[r + 1] - pre[l]', 'Range sum', '區間和 O(1)'],
    mono: ['Monotonic Stack 單調堆疊', 'b', 'while st and a[st[-1]] < x:\n    ans[st.pop()] = x', 'Next greater', '下一個更大 / 更小'],
    intv: ['Intervals 區間合併', 'o', 'iv.sort()\nif s <= out[-1][1]: merge', 'Overlaps', '排序後合併'],
    topo: ['Topological Sort 拓撲排序', 't', 'indeg[v] -= 1\nif indeg[v] == 0: q.append(v)', 'Order', '依賴順序'],
  };

  // ---------- 看板 ----------
  const reduce = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  function board(el, rows, head, title, pill) {
    el.innerHTML = `<div class="vboard"><div class="vtitle">${title} <span class="vpill">${pill}</span></div>
<div class="vhd"><span>${head[0]}</span><span>${head[1]}</span><span>${head[2]}</span></div>
${rows.map(r => `<div class="vrw" style="--c:${C[r.c] || C.g}"><div class="vl"><div class="vname">${esc(r.name)}</div><pre class="vcode">${hl(r.code)}</pre></div><div class="vm" data-k="${r.k}"></div><div class="vr"><div class="vbig">${esc(r.big)}</div><div class="vsmall">${esc(r.small)}</div></div></div>`).join('')}
<div class="vft">PYTHON 0→OOP — 動畫看懂資料結構與解題模式</div>
<div class="vctl"><button type="button" class="b sm" data-a="play">${reduce ? '▶ 播放' : '⏸ 暫停'}</button><button type="button" class="b sm" data-a="step">下一步 ⏭</button><label>速度 <select data-a="spd"><option value="1100">慢</option><option value="750" selected>中</option><option value="450">快</option></select></label></div></div>`;
    const cells = rows.map(r => ({ el: el.querySelector(`.vm[data-k="${r.k}"]`), fr: r.frames(), i: 0, hold: 0 }));
    const paint = c => { c.el.innerHTML = c.fr[c.i][0]; };
    cells.forEach(paint);
    let playing = !reduce, spd = 750, timer = null;
    const tick = () => {
      if (!document.body.contains(el)) { clearInterval(timer); return; }
      if (el.closest('[hidden]')) return;
      cells.forEach(c => { if (++c.hold >= c.fr[c.i][1]) { c.hold = 0; c.i = (c.i + 1) % c.fr.length; paint(c); } });
    };
    const start = () => { clearInterval(timer); if (playing) timer = setInterval(tick, spd); };
    el.querySelector('.vctl').addEventListener('click', e => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'play') { playing = !playing; e.target.textContent = playing ? '⏸ 暫停' : '▶ 播放'; start(); }
      if (a === 'step') cells.forEach(c => { c.hold = 0; c.i = (c.i + 1) % c.fr.length; paint(c); });
    });
    el.querySelector('select[data-a="spd"]').addEventListener('change', e => { spd = +e.target.value; start(); });
    start();
  }
  V.dsboard = el => board(el, DSROWS.map(([k, name, code, big, small]) => ({ k, name, code, big, small, c: 'g', frames: DS[k] })), ['STRUCTURE 結構', 'ANIMATION 動畫', 'BIG-O 複雜度'], '8 Must-Know', 'Data Structures');
  V.lcboard = el => board(el, LCROWS.map(([k, name, c, code, big, small]) => ({ k, name, c, code, big, small, frames: LC[k] })), ['PATTERN 模式', 'VISUALIZATION 視覺化', 'USE FOR 用途'], '10 Must-Know', 'LeetCode Patterns');
  LCROWS.forEach(([k, name, c, code, big, small]) => { V['lc_' + k] = el => board(el, [{ k, name, c, code, big, small, frames: LC[k] }], ['PATTERN 模式', 'VISUALIZATION 視覺化', 'USE FOR 用途'], 'LeetCode Pattern', name.replace(/^\d+\.\s*/, '')); });
  Object.entries(LCX).forEach(([k, [name, c, code, big, small]]) => { V['lc_' + k] = el => board(el, [{ k, name, c, code, big, small, frames: LC[k] }], ['PATTERN 模式', 'VISUALIZATION 視覺化', 'USE FOR 用途'], 'LeetCode Pattern', name); });

  // ---------- 主題樣式：整個 Python 頁改成深色霓虹風 ----------
  const css = document.createElement('style');
  css.textContent = `
#v-py { --bg: #07090c; --panel: #0e1319; --well: #121a22; --line: #1f2b36; --fg: #dbe3ea; --muted: #7f8c98; --accent: #4ade80; --accent-ink: #04170b;
  --ok: #4ade80; --ok-bg: rgba(74,222,128,.10); --err: #f87171; --err-bg: rgba(248,113,113,.10); color-scheme: dark;
  background: radial-gradient(1200px 400px at 20% -10%, rgba(74,222,128,.07), transparent 60%), #07090c; color: var(--fg); border-radius: 14px; padding: 18px; }
#v-py .vhead h1 { font-weight: 800; letter-spacing: .01em; } #v-py .vhead p { color: var(--muted); }
#v-py .py-pill, .vpill { display: inline-block; background: #4ade80; color: #04170b; border-radius: 9px; padding: 1px 12px 3px; font-weight: 800; }
#v-py .card { border-color: var(--line); box-shadow: 0 0 0 1px rgba(255,255,255,.01), 0 6px 24px rgba(0,0,0,.35); }
#v-py .py-side h4 { letter-spacing: .14em; text-transform: uppercase; color: #5f6d79; }
#v-py .py-side button[aria-current="true"] { background: rgba(74,222,128,.14); color: #4ade80; box-shadow: inset 3px 0 0 #4ade80; }
#v-py .py-body h2 { font: 800 1.3rem/1.4 var(--sans); letter-spacing: 0; text-transform: none; color: #4ade80; } #v-py .py-body h3 { color: #fbbf24; }
#v-py .py-body b { color: #fff; } #v-py .py-body code { color: #86efac; }
#v-py .py-one { border-left-color: #4ade80; } #v-py .py-tip { border-left-color: #4ade80; }
#v-py table.py-t th { color: #9fb0bd; letter-spacing: .03em; }
#v-py .py-ed { background: #0a0f14; } #v-py .py-ed pre { background: transparent; } #v-py .py-ed textarea { background: transparent !important; color: transparent !important; }
#v-py .py-ed i.hk { color: #fb923c; } #v-py .py-ed i.hs { color: #fb7185; } #v-py .py-ed i.hn, #v-py .py-ed i.hd { color: #f472b6; }
#v-py .py-ed i.hb { color: #60a5fa; } #v-py .py-ed i.hf { color: #c084fc; } #v-py .py-ed i.hc { color: #5f6d79; }
#v-py .py-out { background: #05080b; color: #b8f5cc; }
#v-py :is(button, a).b.pri { color: #04170b; }
.vboard { background: #0a0e12; border: 1px solid #1b2530; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 8px; color: #dbe3ea; }
.vtitle { font: 800 1.35rem var(--sans); color: #f3f6f8; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.vhd, .vft { font: 600 0.68rem var(--mono); letter-spacing: .22em; color: #6f7d89; }
.vhd { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.25fr) minmax(0, .7fr); gap: 12px; padding: 0 12px; }
.vhd span:last-child { text-align: center; }
.vft { text-align: center; color: #4ade80; opacity: .85; margin-top: 4px; }
.vrw { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.25fr) minmax(0, .7fr); gap: 12px; align-items: center; background: #10161c; border: 1px solid #1c2731; border-radius: 10px; padding: 10px 12px; min-height: 120px; }
.vname { font: 800 1.08rem var(--sans); color: var(--c); }
.vcode { margin: 6px 0 0; font: 0.78rem/1.55 var(--mono); color: #cfd8e0; white-space: pre-wrap; background: none; border: 0; padding: 0; }
.vcode i { font-style: normal; } .vcode .vk { color: #fb923c; } .vcode .vs { color: #fb7185; } .vcode .vf { color: #60a5fa; } .vcode .vc { color: #64727e; font-style: italic; }
.vm { min-width: 0; display: flex; justify-content: center; overflow: hidden; }
.vr { text-align: center; } .vbig { font: 800 1.35rem var(--sans); color: var(--c); line-height: 1.2; } .vsmall { font-size: 0.74rem; color: #7f8c98; margin-top: 2px; }
.vfr { display: flex; flex-direction: column; align-items: center; gap: 4px; max-width: 100%; }
.vcap { font: 600 0.72rem var(--mono); text-align: center; min-height: 1.2em; }
.vmono { font: 0.7rem var(--mono); color: #8c9aa6; }
.varr { display: flex; gap: 4px; } .vcl { display: flex; flex-direction: column; align-items: center; gap: 1px; }
.vtp, .vbt { font: 600 0.64rem var(--mono); color: #fbbf24; min-height: 0.95em; white-space: nowrap; } .vbt { color: #6f7d89; }
.vb { display: inline-flex; align-items: center; justify-content: center; min-width: 28px; height: 28px; padding: 0 5px; border: 1.5px solid #2c3c4a; border-radius: 6px; background: #141c24; font: 700 0.8rem var(--mono); color: #dbe3ea; box-sizing: border-box; transition: all .25s; white-space: pre; }
.varr.vsm .vb { min-width: 24px; height: 24px; font-size: 0.72rem; }
.vb.g { border-color: #4ade80; background: rgba(74,222,128,.16); color: #4ade80; box-shadow: 0 0 10px rgba(74,222,128,.35); }
.vb.o { border-color: #fb923c; background: rgba(251,146,60,.18); color: #fdba74; box-shadow: 0 0 10px rgba(251,146,60,.35); }
.vb.y { border-color: #fbbf24; color: #fbbf24; } .vb.b { border-color: #60a5fa; background: rgba(96,165,250,.16); color: #93c5fd; }
.vb.r { border-color: #f87171; background: rgba(248,113,113,.16); color: #fca5a5; } .vb.f { border-color: #2f4a66; color: #93c5fd; }
.vb.w { border-color: #a78bfa; background: rgba(167,139,250,.16); color: #c4b5fd; box-shadow: 0 0 10px rgba(167,139,250,.3); }
.vb.dim { opacity: .28; } .vb.ghost { border-style: dashed; border-color: #23303b; background: transparent; color: transparent; }
.vrow { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; justify-content: center; }
.var { color: #fb923c; font-weight: 700; } .vlab { font: 600 0.66rem var(--mono); color: #7f8c98; } .vnone { font: 0.7rem var(--mono); color: #6f7d89; }
.vhash { border-radius: 14px; } .vbk { display: flex; flex-direction: column; gap: 2px; } .vbk div { display: flex; align-items: center; gap: 4px; } .vbk em { font: 0.6rem var(--mono); color: #6f7d89; font-style: normal; width: 8px; }
.vbk .vb { min-width: 64px; height: 20px; font-size: 0.68rem; }
.vstk { display: flex; flex-direction: column; gap: 2px; padding: 4px 6px 6px; border: 2px solid #2c3c4a; border-top: 0; border-radius: 0 0 6px 6px; } .vstk .vb { min-width: 64px; height: 20px; }
.vq { display: flex; gap: 4px; padding: 5px 8px; border-top: 1.5px dashed #2c3c4a; border-bottom: 1.5px dashed #2c3c4a; min-width: 120px; }
.vseen { display: flex; gap: 3px; align-items: center; flex-wrap: wrap; } .vseen .vb { height: 22px; font-size: 0.68rem; }
.vres { display: flex; gap: 4px; flex-wrap: wrap; justify-content: center; font: 0.64rem var(--mono); color: #4ade80; min-height: 1em; }
.vsvg { max-width: 100%; height: auto; overflow: visible; }
.vsvg .ve { stroke: #2f3f4d; stroke-width: 1.6; fill: none; transition: stroke .25s; } .vsvg .ve.hl { stroke: #fbbf24; stroke-width: 2.4; } .vsvg .vdash { stroke-dasharray: 3 3; }
.vsvg .vn circle { fill: #141c24; stroke: #3a4b5a; stroke-width: 1.6; transition: all .25s; }
.vsvg .vn text { fill: #dbe3ea; font: 700 10px var(--mono); text-anchor: middle; } .vsvg .vn text.vtag { fill: #fbbf24; font-size: 9px; }
.vsvg .vn.g circle { stroke: #4ade80; fill: rgba(74,222,128,.22); } .vsvg .vn.g text { fill: #4ade80; }
.vsvg .vn.o circle { stroke: #fb923c; fill: rgba(251,146,60,.3); } .vsvg .vn.y circle { stroke: #fbbf24; fill: rgba(251,191,36,.3); } .vsvg .vn.y text { fill: #fde68a; }
.vsvg .vn.vo circle { stroke: #fb923c; fill: #fb923c; } .vsvg .vn.vo text, .vsvg .vn.vk text { fill: #1a0d03; }
.vsvg .vn.vk circle { stroke: #f472b6; fill: #f472b6; }
.vtl { position: relative; width: 250px; height: 108px; border-bottom: 1px solid #2c3c4a; }
.vbar { position: absolute; height: 11px; border-radius: 3px; background: #2c3c4a; font: 600 8px/11px var(--mono); color: #dbe3ea; text-align: center; font-style: normal; overflow: hidden; transition: all .25s; }
.vbar.o { background: #fb923c; color: #1a0d03; } .vbar.g { background: #4ade80; color: #04170b; height: 14px; line-height: 14px; } .vbar.dim { opacity: .35; }
.vtlab { position: absolute; left: 0; top: 72px; font: 600 8px var(--mono); color: #4ade80; }
.vctl { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: center; } .vctl label { display: flex; gap: 6px; align-items: center; font-size: 0.8rem; color: #8c9aa6; } .vctl select { width: auto; padding: 3px 6px; }
.vboard .b.sm { background: #10161c; border-color: #2c3c4a; color: #dbe3ea; }
@media (max-width: 720px) {
  .vhd { display: none; } .vrw { grid-template-columns: minmax(0, 1fr); min-height: 0; gap: 8px; }
  .vrw .vr { display: flex; align-items: baseline; justify-content: center; gap: 8px; order: -1; justify-self: start; } .vbig { font-size: 1.05rem; }
  .vrw .vl { order: -2; }
  #v-py { padding: 12px; border-radius: 10px; }
}
`;
  document.head.appendChild(css);
  const h1 = document.querySelector('#v-py .vhead h1');
  if (h1 && !h1.querySelector('.py-pill')) h1.innerHTML = 'Python 從 0 到 <span class="py-pill">OOP</span>';
})();
// ================= Python 從 0 到 OOP：介面、Pyodide 執行器、排序與迷宮視覺化 =================
(() => {
  const root = document.getElementById('pyRoot');
  if (!root || !window.PY || !PY.LESSONS) return;
  const T = PY.LESSONS;
  const SECS = [['base', '基礎語法'], ['func', '函式與進階'], ['oop', '物件導向 OOP'], ['ds', '資料結構'], ['p1', '專題 1：排序'], ['p2', '專題 2：迷宮'], ['lc', 'LeetCode 解題技巧']];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $q = id => document.getElementById(id);

  // ---------- 簡易標記（支援 \| 與 \* 跳脫） ----------
  const PIPE = '\u0001', STAR = '\u0002';
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/«(.+?)»/g, '<code>$1</code>').replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>')
    .replace(/\u0001/g, '|').replace(/\u0002/g, '*');
  function md(src) {
    const L = String(src).replace(/\\\|/g, PIPE).replace(/\\\*/g, STAR).replace(/^\n+|\s+$/g, '').split('\n'), out = []; let i = 0;
    const take = re => { const a = []; while (i < L.length && re.test(L[i])) a.push(L[i++].replace(re, '')); return a; };
    while (i < L.length) {
      const s = L[i];
      if (!s.trim()) { i++; continue; }
      if (/^## /.test(s)) { out.push('<h3>' + inline(s.slice(3)) + '</h3>'); i++; continue; }
      if (/^= /.test(s)) { out.push('<div class="py-one">' + take(/^= /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^> /.test(s)) { out.push('<div class="py-tip">' + take(/^> /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^! /.test(s)) { out.push('<div class="py-warn">' + take(/^! /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^\s*- /.test(s)) { out.push('<ul>' + take(/^\s*- /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>'); continue; }
      if (/^\d+\. /.test(s)) { out.push('<ol>' + take(/^\d+\. /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ol>'); continue; }
      if (/^\|/.test(s)) {
        const rows = take(/^(?=\|)/).map(r => r.replace(/^\|\s?|\s?\|\s*$/g, '').split(' | ').map(c => c.trim()));
        out.push('<div class="py-tblw"><table class="py-t"><tr>' + rows[0].map(c => '<th>' + inline(c) + '</th>').join('') + '</tr>' + rows.slice(1).map(r => '<tr>' + r.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</table></div>'); continue;
      }
      const p = []; while (i < L.length && L[i].trim() && !/^(## |= |> |! |\s*- |\d+\. |\|)/.test(L[i])) p.push(L[i++]);
      out.push('<p>' + p.map(inline).join('<br>') + '</p>');
    }
    return out.join('');
  }

  // ---------- Python 語法上色 ----------
  const KW = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case'.split(' '));
  const BI = new Set('print len range int float str bool list dict set tuple enumerate zip map filter sorted reversed sum min max abs any all isinstance type open input super object iter next hex bin oct ord chr round divmod repr hash id format property staticmethod classmethod Exception ValueError TypeError KeyError IndexError ZeroDivisionError OverflowError PermissionError FileNotFoundError AttributeError self cls'.split(' '));
  const TOK = /(#[^\n]*)|((?:[rRbBfF]{0,2})(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?))|(@[A-Za-z_][\w.]*)|(\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*\.?\d*(?:[eE][+-]?\d+)?)\b)|([A-Za-z_]\w*)/g;
  function hl(code) {
    let out = '', last = 0, m, prev = '';
    TOK.lastIndex = 0;
    while ((m = TOK.exec(code))) {
      out += esc(code.slice(last, m.index)); last = TOK.lastIndex;
      const t = esc(m[0]);
      if (m[1]) out += '<i class="hc">' + t + '</i>';
      else if (m[2]) out += '<i class="hs">' + t + '</i>';
      else if (m[3]) out += '<i class="hd">' + t + '</i>';
      else if (m[4]) out += '<i class="hn">' + t + '</i>';
      else if (KW.has(m[5])) out += '<i class="hk">' + t + '</i>';
      else if (prev === 'def' || prev === 'class') out += '<i class="hf">' + t + '</i>';
      else if (BI.has(m[5])) out += '<i class="hb">' + t + '</i>';
      else out += t;
      if (m[5]) prev = m[5]; else if (!/^\s*$/.test(m[0])) prev = '';
    }
    return out + esc(code.slice(last)) + '\n';
  }

  // ---------- Pyodide 執行環境 ----------
  const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
  let pyReady = null, pyNS = null, sink = null;
  function loadPy(status) {
    if (pyReady) return pyReady;
    pyReady = new Promise((res, rej) => {
      status('第一次執行：下載 Python 執行環境（Pyodide，約 10 MB，之後會快取）…');
      const s = document.createElement('script'); s.src = PYODIDE + 'pyodide.js';
      s.onload = () => window.loadPyodide({ indexURL: PYODIDE }).then(py => {
        py.setStdout({ batched: t => sink && sink(t + '\n', 'o') });
        py.setStderr({ batched: t => sink && sink(t + '\n', 'e') });
        py.setStdin({ stdin: () => { const v = window.prompt('input()：請輸入'); return v == null ? '' : v; } });
        pyNS = py.globals.get('dict')(); pyNS.set('__name__', '__main__');
        res(py);
      }, rej);
      s.onerror = () => rej(new Error('無法下載 Pyodide（請確認網路連線）'));
      document.head.appendChild(s);
    });
    pyReady.catch(() => { pyReady = null; });
    return pyReady;
  }
  let busy = false;
  async function runCode(code, outEl, btn) {
    if (busy) return; busy = true; btn.disabled = true;
    outEl.hidden = false; outEl.innerHTML = '';
    const add = (t, cls) => { const sp = document.createElement('span'); if (cls === 'e') sp.className = 'err'; else if (cls === 'm') sp.className = 'msg'; sp.textContent = t; outEl.appendChild(sp); };
    try {
      const py = await loadPy(t => { outEl.innerHTML = ''; add(t, 'm'); });
      outEl.innerHTML = ''; add('執行中…\n', 'm');
      await new Promise(r => setTimeout(r, 30));
      outEl.innerHTML = ''; sink = add;
      const t0 = performance.now();
      try { await py.runPythonAsync(code, { globals: pyNS }); }
      catch (e) { const msg = String(e.message || e).split('\n'); const k = msg.findIndex(l => l.includes('File "<exec>"')); add((k > 0 ? msg.slice(k).join('\n') : msg.join('\n')).trim() + '\n', 'e'); }
      sink = null;
      if (!outEl.textContent) add('（沒有輸出）\n', 'm');
      add(`— 完成，${(performance.now() - t0).toFixed(0)} ms`, 'm');
    } catch (e) { outEl.innerHTML = ''; add('無法載入 Python：' + (e.message || e) + '\n可以把程式複製到自己電腦的 python3 執行。', 'e'); }
    finally { busy = false; btn.disabled = false; }
  }

  // 可編輯、可執行的程式框
  function codeBox(title, code) {
    const w = document.createElement('div'); w.className = 'py-cb';
    w.innerHTML = `<div class="py-cbh"><span>${esc(title)}</span><span style="flex:1"></span><button type="button" class="b sm" data-a="reset" title="還原成原始程式">還原</button><button type="button" class="b sm" data-a="copy">複製</button><button type="button" class="b sm pri" data-a="run">▶ 執行</button></div>
<div class="py-ed"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${esc(title)} 程式碼"></textarea></div><pre class="py-out" hidden></pre>`;
    const ta = w.querySelector('textarea'), pre = w.querySelector('.py-ed pre'), out = w.querySelector('.py-out');
    const sync = () => { pre.innerHTML = hl(ta.value); ta.style.height = 'auto'; ta.style.height = pre.offsetHeight + 'px'; };
    ta.value = code;
    ta.addEventListener('input', sync);
    ta.addEventListener('keydown', e => {
      if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('    ', s, ta.selectionEnd, 'end'); sync(); }
      else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); w.querySelector('[data-a=run]').click(); }
      else if (e.key === 'Enter') { const s = ta.selectionStart, line = ta.value.slice(ta.value.lastIndexOf('\n', s - 1) + 1, s); let ind = line.match(/^ */)[0]; if (/:\s*$/.test(line)) ind += '    '; e.preventDefault(); ta.setRangeText('\n' + ind, s, ta.selectionEnd, 'end'); sync(); }
    });
    w.addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      if (b.dataset.a === 'run') runCode(ta.value, out, b);
      else if (b.dataset.a === 'reset') { ta.value = code; sync(); }
      else if (b.dataset.a === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(() => { b.textContent = '已複製'; setTimeout(() => b.textContent = '複製', 1200); }, () => { ta.select(); }); }
    });
    requestAnimationFrame(sync); pre.innerHTML = hl(code);
    return w;
  }

  // ---------- 主題色 ----------
  const col = () => { const cs = getComputedStyle(document.documentElement), g = (n, d) => (cs.getPropertyValue(n).trim() || d); return { acc: g('--accent', '#3b6fd8'), ok: g('--ok', '#2f9e5b'), err: g('--err', '#d0453a'), line: g('--line', '#ccc'), well: g('--well', '#f3f3f3'), fg: g('--fg', '#222'), muted: g('--muted', '#888'), panel: g('--panel', '#fff'), warn: g('--warn', '#d99a1e') }; };
  function fitCanvas(cv, h) {
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 600;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px';
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); return [c, w, h];
  }

  // ================= 排序視覺化 =================
  // 每個演算法是 generator：yield ['c', i, j]（比較）、['w', i]（寫入，已寫入 a）、['m', i, j]（標記範圍）
  const SORTS = {
    bubble: ['泡沫 Bubble', function* (a) { const n = a.length; for (let i = 0; i < n - 1; i++) { let sw = false; for (let j = 0; j < n - 1 - i; j++) { yield ['c', j, j + 1]; if (a[j] > a[j + 1]) { [a[j], a[j + 1]] = [a[j + 1], a[j]]; yield ['w', j]; yield ['w', j + 1]; sw = true; } } if (!sw) break; } }],
    selection: ['選擇 Selection', function* (a) { const n = a.length; for (let i = 0; i < n - 1; i++) { let m = i; for (let j = i + 1; j < n; j++) { yield ['c', m, j]; if (a[j] < a[m]) m = j; } if (m !== i) { [a[i], a[m]] = [a[m], a[i]]; yield ['w', i]; yield ['w', m]; } } }],
    insertion: ['插入 Insertion', function* (a) { for (let i = 1; i < a.length; i++) { const x = a[i]; let j = i - 1; while (j >= 0) { yield ['c', j, i]; if (a[j] <= x) break; a[j + 1] = a[j]; yield ['w', j + 1]; j--; } a[j + 1] = x; yield ['w', j + 1]; } }],
    merge: ['合併 Merge', function* (a) {
      function* ms(lo, hi) { if (hi - lo < 2) return; const mid = (lo + hi) >> 1; yield* ms(lo, mid); yield* ms(mid, hi); yield ['m', lo, hi]; const L = a.slice(lo, mid); let i = 0, j = mid, k = lo; while (i < L.length && j < hi) { yield ['c', j, k]; if (a[j] < L[i]) a[k] = a[j++]; else a[k] = L[i++]; yield ['w', k++]; } while (i < L.length) { a[k] = L[i++]; yield ['w', k++]; } }
      yield* ms(0, a.length);
    }],
    quick: ['快速 Quick', function* (a) {
      function* qs(lo, hi) { while (lo < hi) { yield ['m', lo, hi + 1]; const p = a[(lo + hi) >> 1]; let i = lo, j = hi; while (i <= j) { while (true) { yield ['c', i, -1]; if (a[i] < p) i++; else break; } while (true) { yield ['c', j, -1]; if (a[j] > p) j--; else break; } if (i <= j) { [a[i], a[j]] = [a[j], a[i]]; yield ['w', i]; yield ['w', j]; i++; j--; } } if (j - lo < hi - i) { yield* qs(lo, j); lo = i; } else { yield* qs(i, hi); hi = j; } } }
      yield* qs(0, a.length - 1);
    }],
    heap: ['堆積 Heap', function* (a) {
      const n = a.length;
      function* sift(i, size) { while (true) { let b = i; const l = 2 * i + 1, r = l + 1; if (l < size) { yield ['c', l, b]; if (a[l] > a[b]) b = l; } if (r < size) { yield ['c', r, b]; if (a[r] > a[b]) b = r; } if (b === i) return; [a[i], a[b]] = [a[b], a[i]]; yield ['w', i]; yield ['w', b]; i = b; } }
      for (let i = (n >> 1) - 1; i >= 0; i--) yield* sift(i, n);
      for (let e = n - 1; e > 0; e--) { [a[0], a[e]] = [a[e], a[0]]; yield ['w', 0]; yield ['w', e]; yield* sift(0, e); }
    }],
    tim: ['Timsort', function* (a, opt = {}) {
      const n = a.length; if (n < 2) return;
      let mr = n, r = 0; while (mr >= 64) { r |= mr & 1; mr >>= 1; } mr += r; if (opt.minRun) mr = Math.min(mr, opt.minRun);
      const st = [];
      function* merge(lo, mid, hi) { yield ['m', lo, hi]; const L = a.slice(lo, mid); let i = 0, j = mid, k = lo; while (i < L.length && j < hi) { yield ['c', j, k]; if (a[j] < L[i]) a[k] = a[j++]; else a[k] = L[i++]; yield ['w', k++]; } while (i < L.length) { a[k] = L[i++]; yield ['w', k++]; } }
      function* mergeAt(i) { const [s1, l1] = st[i], [s2, l2] = st[i + 1]; yield* merge(s1, s2, s2 + l2); st[i] = [s1, l1 + l2]; st.splice(i + 1, 1); }
      let lo = 0;
      while (lo < n) {
        let run = 1;
        if (lo + 1 < n) {
          let i = lo + 1; yield ['c', i, lo];
          if (a[i] < a[lo]) { while (i + 1 < n) { yield ['c', i + 1, i]; if (a[i + 1] < a[i]) i++; else break; } for (let x = lo, y = i; x < y; x++, y--) { [a[x], a[y]] = [a[y], a[x]]; yield ['w', x]; yield ['w', y]; } }
          else { while (i + 1 < n) { yield ['c', i + 1, i]; if (a[i + 1] >= a[i]) i++; else break; } }
          run = i + 1 - lo;
        }
        yield ['m', lo, lo + run];
        if (run < mr) {
          const force = Math.min(mr, n - lo);
          for (let i = lo + run; i < lo + force; i++) { const x = a[i]; let l = lo, h = i; while (l < h) { const m = (l + h) >> 1; yield ['c', i, m]; if (x < a[m]) h = m; else l = m + 1; } for (let k = i; k > l; k--) { a[k] = a[k - 1]; yield ['w', k]; } a[l] = x; yield ['w', l]; }
          run = force;
        }
        st.push([lo, run]);
        while (st.length > 1) {
          let k = st.length - 2;
          if ((k > 0 && st[k - 1][1] <= st[k][1] + st[k + 1][1]) || (k > 1 && st[k - 2][1] <= st[k - 1][1] + st[k][1])) { if (st[k - 1][1] < st[k + 1][1]) k--; yield* mergeAt(k); }
          else if (st[k][1] <= st[k + 1][1]) yield* mergeAt(k);
          else break;
        }
        lo += run;
      }
      while (st.length > 1) yield* mergeAt(st.length - 2);
    }]
  };
  function makeData(kind, n, rnd = Math.random) {
    let a = Array.from({ length: n }, (_, i) => i + 1);
    const shuffle = () => { for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } };
    if (kind === 'random') shuffle();
    else if (kind === 'nearly') { for (let k = 0; k < Math.max(1, Math.round(n / 25)); k++) { const i = Math.floor(rnd() * n), j = Math.min(n - 1, i + 1 + Math.floor(rnd() * 3)); [a[i], a[j]] = [a[j], a[i]]; } }
    else if (kind === 'reversed') a.reverse();
    else if (kind === 'few') { a = a.map(() => 1 + Math.floor(rnd() * 5) * Math.ceil(n / 5)); }
    else if (kind === 'runs') { const parts = []; for (let i = 0; i < n; i += Math.ceil(n / 4)) parts.push(a.slice(i, i + Math.ceil(n / 4))); a = parts.sort(() => rnd() - 0.5).flat(); }
    return a;
  }
  const countOps = (key, data, opt) => { const a = data.slice(); let c = 0, w = 0; for (const op of SORTS[key][1](a, opt)) { if (op[0] === 'c') c++; else if (op[0] === 'w') w++; } const ok = a.every((v, i) => !i || a[i - 1] <= v); return { c, w, ok }; };
  PY._sorts = SORTS; PY._makeData = makeData; PY._countOps = countOps;   // 供測試使用

  function sortDemo(el) {
    el.innerHTML = `<div class="py-row"><label>演算法 <select id="svA">${Object.entries(SORTS).map(([k, [n]]) => `<option value="${k}"${k === 'tim' ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
<label>資料 <select id="svD"><option value="random">隨機</option><option value="nearly">幾乎排好</option><option value="reversed">反序</option><option value="few">很多重複值</option><option value="runs">由幾段排好的片段組成</option></select></label>
<label>數量 <select id="svN"><option>16</option><option>32</option><option selected>64</option><option>128</option></select></label>
<label>速度 <input type="range" id="svS" min="1" max="10" value="6"></label></div>
<div class="py-row"><button type="button" class="b sm pri" id="svGo">▶ 開始</button><button type="button" class="b sm" id="svStep">單步</button><button type="button" class="b sm" id="svNew">重新產生資料</button><span class="py-st" id="svI"></span></div>
<canvas id="svC" class="py-cv" aria-label="排序動畫"></canvas>
<p class="py-st">藍色＝正在比較、綠色＝剛寫入、底部色帶＝目前處理的範圍（合併 / 分割 / run）。動畫中 Timsort 的 MIN_RUN 縮小為 8，方便看到 run 與合併；下方的比較表用真正的 MIN_RUN。</p>
<h4>同一份資料（n = 1000）各演算法的比較與寫入次數</h4><div class="py-row"><button type="button" class="b sm" id="svAll">重新計算比較表</button></div><div id="svT"></div>`;
    const cv = $q('svC'); let data = [], arr = [], gen = null, hiC = [], hiW = [], rng = null, cmp = 0, wr = 0, timer = null, done = false;
    const draw = () => {
      const [c, W, H] = fitCanvas(cv, 220), C = col(), n = arr.length, mx = Math.max(...arr, 1), bw = W / n;
      c.fillStyle = C.well; c.fillRect(0, 0, W, H);
      if (rng) { c.fillStyle = C.warn; c.globalAlpha = 0.5; c.fillRect(rng[0] * bw, H - 6, (rng[1] - rng[0]) * bw, 6); c.globalAlpha = 1; }
      for (let i = 0; i < n; i++) { const h = arr[i] / mx * (H - 14); c.fillStyle = done ? C.ok : hiC.includes(i) ? C.acc : hiW.includes(i) ? C.ok : C.muted; c.fillRect(i * bw + (bw > 4 ? 1 : 0), H - 8 - h, Math.max(1, bw - (bw > 4 ? 2 : 0)), h); }
      $q('svI').innerHTML = `比較 <b>${cmp}</b> 次、寫入 <b>${wr}</b> 次${done ? '　✓ 完成' : ''}`;
    };
    const reset = (newData) => {
      stop(); if (newData || !data.length) data = makeData($q('svD').value, +$q('svN').value);
      arr = data.slice(); gen = SORTS[$q('svA').value][1](arr, { minRun: 8 }); hiC = []; hiW = []; rng = null; cmp = 0; wr = 0; done = false; draw();
    };
    const step = (k = 1) => {
      hiC = []; hiW = [];
      for (let s = 0; s < k; s++) {
        const r = gen.next(); if (r.done) { done = true; rng = null; stop(); break; }
        const [t, i, j] = r.value;
        if (t === 'c') { cmp++; hiC.push(i, j); } else if (t === 'w') { wr++; hiW.push(i); } else rng = [i, j];
      }
      draw();
    };
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } if ($q('svGo')) $q('svGo').textContent = '▶ 開始'; };
    $q('svGo').addEventListener('click', () => {
      if (timer) { stop(); return; }
      if (done) reset(false);
      $q('svGo').textContent = '❚❚ 暫停';
      const s0 = +$q('svS').value;
      timer = setInterval(() => { if (!document.body.contains(cv)) { stop(); return; } step(s0 <= 5 ? 1 : Math.round(Math.pow(2, s0 - 5))); }, Math.max(12, 200 - s0 * 35));
    });
    $q('svS').addEventListener('input', () => { if (timer) { stop(); $q('svGo').click(); } });
    $q('svStep').addEventListener('click', () => { stop(); if (done) reset(false); step(1); });
    $q('svNew').addEventListener('click', () => reset(true));
    $q('svA').addEventListener('change', () => reset(false));
    $q('svD').addEventListener('change', () => reset(true)); $q('svN').addEventListener('change', () => reset(true));
    const table = () => {
      const kinds = [['random', '隨機'], ['nearly', '幾乎排好'], ['runs', '由 4 段排好的片段組成'], ['reversed', '反序'], ['few', '重複值多']], N = 1000;
      const D = kinds.map(([k]) => makeData(k, N)), res = {};
      for (const key of Object.keys(SORTS)) res[key] = D.map(d => countOps(key, d));
      const best = kinds.map((_, j) => Math.min(...Object.keys(SORTS).map(k => res[k][j].c)));
      $q('svT').innerHTML = `<div class="py-tblw"><table class="py-t py-num"><tr><th>演算法</th>${kinds.map(([, n]) => `<th>${n}<br><small>比較 / 寫入</small></th>`).join('')}</tr>${Object.entries(SORTS).map(([k, [n]]) => `<tr><td>${n}</td>${res[k].map((r, j) => `<td class="${r.c === best[j] ? 'hi' : ''}">${r.c.toLocaleString()} / ${r.w.toLocaleString()}${r.ok ? '' : ' ✗'}</td>`).join('')}</tr>`).join('')}</table></div>
<p class="py-st">綠底＝該資料下比較次數最少。觀察：① 反序時 Timsort 把整段當成一個 run 反轉，只要約 n 次比較；② 資料由幾段排好的片段組成時（真實資料很常見），Timsort 直接合併這些 run，比合併、快速、堆積排序少很多；③ 隨機資料時和合併排序同級，最壞仍是 O(n log n)；④「幾乎排好」時插入排序最少，Timsort 的短 run 正是用插入排序處理（真正的 CPython 版本還有 galloping 模式，會再更少）。</p>`;
    };
    $q('svAll').addEventListener('click', table);
    reset(true); table();
    window.addEventListener('resize', () => { if (document.body.contains(cv)) draw(); });
  }

  // ================= 迷宮視覺化 =================
  function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function makeMaze(H, W, seed, loops) {
    const rnd = mulberry(seed), g = Array.from({ length: H }, () => new Uint8Array(W).fill(1)), st = [[1, 1]]; g[1][1] = 0;
    while (st.length) {
      const [r, c] = st[st.length - 1], nb = [];
      for (const [dr, dc] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) { const nr = r + dr, nc = c + dc; if (nr > 0 && nr < H - 1 && nc > 0 && nc < W - 1 && g[nr][nc]) nb.push([nr, nc, dr, dc]); }
      if (nb.length) { const [nr, nc, dr, dc] = nb[Math.floor(rnd() * nb.length)]; g[r + dr / 2][c + dc / 2] = 0; g[nr][nc] = 0; st.push([nr, nc]); } else st.pop();
    }
    for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) if (g[r][c] && (r % 2 === 1) !== (c % 2 === 1) && rnd() < loops) g[r][c] = 0;
    return g;
  }
  function solve(g, algo, S, E) {
    const H = g.length, W = g[0].length, key = (r, c) => r * W + c, parent = new Map([[key(...S), -1]]), order = [];
    const nbrs = (r, c) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => !g[a][b]);
    const hfun = (r, c) => Math.abs(r - E[0]) + Math.abs(c - E[1]);
    let found = false;
    if (algo === 'astar') {
      const best = new Map([[key(...S), 0]]), pq = [[hfun(...S), hfun(...S), 0, S]];
      const push = x => { pq.push(x); let i = pq.length - 1; while (i) { const p = (i - 1) >> 1; if (cmpq(pq[p], pq[i]) <= 0) break; [pq[p], pq[i]] = [pq[i], pq[p]]; i = p; } };
      const pop = () => { const top = pq[0], last = pq.pop(); if (pq.length) { pq[0] = last; let i = 0; while (true) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < pq.length && cmpq(pq[l], pq[m]) < 0) m = l; if (r < pq.length && cmpq(pq[r], pq[m]) < 0) m = r; if (m === i) break; [pq[m], pq[i]] = [pq[i], pq[m]]; i = m; } } return top; };
      function cmpq(a, b) { return a[0] - b[0] || a[1] - b[1]; }
      while (pq.length) {
        const [, , gc, cur] = pop(), k = key(...cur); if (gc > best.get(k)) continue;
        order.push(cur); if (cur[0] === E[0] && cur[1] === E[1]) { found = true; break; }
        for (const nb of nbrs(...cur)) { const nk = key(...nb), ng = gc + 1; if (ng < (best.has(nk) ? best.get(nk) : Infinity)) { best.set(nk, ng); parent.set(nk, k); push([ng + hfun(...nb), hfun(...nb), ng, nb]); } }
      }
    } else {
      const fr = [S]; let head = 0;
      while (algo === 'bfs' ? head < fr.length : fr.length) {
        const cur = algo === 'bfs' ? fr[head++] : fr.pop(); order.push(cur);
        if (cur[0] === E[0] && cur[1] === E[1]) { found = true; break; }
        for (const nb of nbrs(...cur)) { const nk = key(...nb); if (!parent.has(nk)) { parent.set(nk, key(...cur)); fr.push(nb); } }
      }
    }
    const path = []; if (found) { let k = key(...E); while (k !== -1) { path.push([Math.floor(k / W), k % W]); k = parent.get(k); } path.reverse(); }
    return { order, path };
  }
  PY._maze = { makeMaze, solve };

  function mazeDemo(el) {
    const SIZES = { s: [21, 31], m: [31, 51], l: [41, 71] }, NAMES = { dfs: 'DFS 深度優先', bfs: 'BFS 廣度優先', astar: 'A*（曼哈頓距離）' };
    el.innerHTML = `<div class="py-row"><label>大小 <select id="mzS"><option value="s">小</option><option value="m" selected>中</option><option value="l">大</option></select></label>
<label>多條路徑 <select id="mzL"><option value="0">無（完美迷宮）</option><option value="0.06">少量</option><option value="0.15" selected>較多</option></select></label>
<button type="button" class="b sm" id="mzNew">產生新迷宮</button><label>速度 <input type="range" id="mzV" min="1" max="10" value="7"></label></div>
<div class="py-row"><button type="button" class="b sm pri" data-algo="dfs">DFS</button><button type="button" class="b sm pri" data-algo="bfs">BFS</button><button type="button" class="b sm pri" data-algo="astar">A*</button><span class="py-st" id="mzI"></span></div>
<canvas id="mzC" class="py-cv" aria-label="迷宮"></canvas>
<p class="py-st">淺色＝已探索的格子（顏色越深越晚被探索）、粗線＝找到的路徑，左上綠點為起點、右下紅點為終點。</p>
<div id="mzT"></div>`;
    const cv = $q('mzC'); let g, seed = Math.floor(Math.random() * 1e9), anim = null, last = null;
    const stats = {};
    const S = () => [1, 1], E = () => [g.length - 2, g[0].length - 2];
    const draw = (vis = [], upto = 0, path = [], pupto = 0) => {
      const H = g.length, W = g[0].length, cw0 = cv.clientWidth || 600, cs = cw0 / W, [c, Wpx] = fitCanvas(cv, Math.round(cs * H)), C = col();
      c.fillStyle = C.panel; c.fillRect(0, 0, Wpx, cs * H);
      c.fillStyle = C.fg; for (let r = 0; r < H; r++) for (let q = 0; q < W; q++) if (g[r][q]) c.fillRect(q * cs, r * cs, cs + 0.5, cs + 0.5);
      c.fillStyle = C.acc;
      for (let i = 0; i < upto && i < vis.length; i++) { c.globalAlpha = 0.15 + 0.45 * (i / Math.max(1, vis.length)); c.fillRect(vis[i][1] * cs, vis[i][0] * cs, cs + 0.5, cs + 0.5); }
      c.globalAlpha = 1;
      if (pupto > 1) { c.strokeStyle = C.warn; c.lineWidth = Math.max(2, cs * 0.45); c.lineJoin = c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < pupto && i < path.length; i++) { const [r, q] = path[i]; c[i ? 'lineTo' : 'moveTo']((q + 0.5) * cs, (r + 0.5) * cs); } c.stroke(); }
      const dot = ([r, q], f) => { c.fillStyle = f; c.beginPath(); c.arc((q + 0.5) * cs, (r + 0.5) * cs, cs * 0.42, 0, 7); c.fill(); };
      dot(S(), C.ok); dot(E(), C.err);
    };
    const table = () => {
      const ks = Object.keys(stats); if (!ks.length) { $q('mzT').innerHTML = ''; return; }
      const open = [...g].reduce((s, row) => s + row.filter(v => !v).length, 0), minLen = Math.min(...ks.map(k => stats[k].len));
      $q('mzT').innerHTML = `<div class="py-tblw"><table class="py-t py-num"><tr><th>演算法</th><th>探索格子數</th><th>佔可走格子</th><th>路徑長度（步）</th><th>最短？</th></tr>${['dfs', 'bfs', 'astar'].filter(k => stats[k]).map(k => `<tr><td>${NAMES[k]}</td><td>${stats[k].vis}</td><td>${(stats[k].vis / open * 100).toFixed(0)}%</td><td>${stats[k].len}</td><td>${stats[k].len === minLen ? '✓' : '✗ 多走 ' + (stats[k].len - minLen) + ' 步'}</td></tr>`).join('')}</table></div>`;
    };
    const stop = () => { if (anim) { cancelAnimationFrame(anim); anim = null; } };
    const build = () => { stop(); const [H, W] = SIZES[$q('mzS').value]; g = makeMaze(H, W, seed, +$q('mzL').value); for (const k in stats) delete stats[k]; last = null; draw(); table(); $q('mzI').textContent = `${H} × ${W} 格，選一個演算法開始`; };
    const run = algo => {
      stop(); const { order, path } = solve(g, algo, S(), E()); last = { order, path };
      stats[algo] = { vis: order.length, len: path.length - 1 }; let i = 0, p = 0;
      const sp = () => Math.round(Math.pow(1.9, +$q('mzV').value - 3));
      $q('mzI').textContent = `${NAMES[algo]} 搜尋中…`;
      const tick = () => {
        if (!document.body.contains(cv)) return stop();
        if (i < order.length) i = Math.min(order.length, i + sp()); else p = Math.min(path.length, p + Math.max(1, sp() >> 1));
        draw(order, i, path, p);
        if (p < path.length) anim = requestAnimationFrame(tick);
        else { anim = null; $q('mzI').innerHTML = `${NAMES[algo]}：探索 <b>${order.length}</b> 格，路徑 <b>${path.length - 1}</b> 步`; table(); }
      };
      tick();
    };
    el.addEventListener('click', e => { const b = e.target.closest('button[data-algo]'); if (b) run(b.dataset.algo); });
    $q('mzNew').addEventListener('click', () => { seed = Math.floor(Math.random() * 1e9); build(); });
    $q('mzS').addEventListener('change', build); $q('mzL').addEventListener('change', build);
    window.addEventListener('resize', () => { if (document.body.contains(cv) && !anim) last ? draw(last.order, last.order.length, last.path, last.path.length) : draw(); });
    build();
  }
  const DEMOS = Object.assign({ sort: sortDemo, maze: mazeDemo }, window.PYVIZ || {});
  const demoOf = t => t.demo || ({ dsmap: 'dsboard' })[t.id] || '';

  // ---------- 樣式 ----------
  const css = document.createElement('style');
  css.textContent = `
#pyRoot { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 900px) { #pyRoot { grid-template-columns: minmax(0, 1fr); } .py-side { display: none !important; } }
.py-side { position: sticky; top: 12px; max-height: calc(100vh - 24px); overflow-y: auto; padding: 8px !important; gap: 2px !important; }
.py-side h4 { margin: 10px 6px 4px; font: 600 0.72rem var(--sans); color: var(--muted); }
.py-side button { display: block; width: 100%; text-align: left; background: none; border: 0; border-radius: 6px; padding: 6px 8px; font: 0.85rem/1.35 var(--sans); color: var(--fg); cursor: pointer; }
.py-side button:hover { background: var(--well); }
.py-side button[aria-current="true"] { background: var(--accent); color: var(--accent-ink); }
.py-pick { display: none; } @media (max-width: 900px) { .py-pick { display: block; width: 100%; } }
.py-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.py-body { font-size: 0.95rem; line-height: 1.8; gap: 6px !important; }
.py-body h2 { margin: 0; font: 600 1.25rem/1.4 var(--sans); } .py-body .sec { font: 0.75rem var(--sans); color: var(--muted); }
.py-body h3 { margin: 14px 0 2px; font: 600 1.02rem var(--sans); }
.py-body p { margin: 0 0 8px; } .py-body ul, .py-body ol { margin: 0 0 8px; padding-left: 1.4em; }
.py-body code, .py-demo code { font: 0.88em var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; overflow-wrap: anywhere; }
.py-one { background: var(--well); border: 1px solid var(--line); border-left: 4px solid var(--accent); border-radius: 6px; padding: 10px 14px; margin: 4px 0 10px; }
.py-tip, .py-warn { border-radius: 6px; padding: 8px 12px; margin: 8px 0; font-size: 0.9rem; }
.py-tip { background: var(--ok-bg); border-left: 3px solid var(--ok); } .py-warn { background: var(--err-bg); border-left: 3px solid var(--err); }
.py-tblw { overflow-x: auto; margin: 6px 0 10px; }
table.py-t { border-collapse: collapse; font-size: 0.86rem; min-width: 100%; }
table.py-t th, table.py-t td { border: 1px solid var(--line); padding: 4px 8px; text-align: left; vertical-align: top; }
table.py-t th { background: var(--well); font-weight: 600; }
table.py-num td { font-family: var(--mono); white-space: nowrap; } table.py-t td.hi { background: var(--ok-bg); font-weight: 600; }
.py-sech { margin: 0; font: 600 1rem var(--sans); }
.py-cb { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: var(--panel); }
.py-cbh { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 6px 8px; background: var(--well); border-bottom: 1px solid var(--line); font: 600 0.85rem var(--sans); }
.py-ed { position: relative; }
.py-ed pre, .py-ed textarea { margin: 0; padding: 10px 12px; font: 0.84rem/1.55 var(--mono); tab-size: 4; white-space: pre-wrap; overflow-wrap: anywhere; word-break: normal; border: 0; box-sizing: border-box; width: 100%; letter-spacing: 0; }
.py-ed pre { color: var(--fg); min-height: 2.6em; }
.py-ed textarea { position: absolute; inset: 0; height: 100%; resize: none; background: transparent; color: transparent; caret-color: var(--fg); outline: none; overflow: hidden; }
.py-ed textarea:focus { box-shadow: inset 0 0 0 2px var(--accent); }
.py-ed textarea::selection { background: rgba(80, 140, 255, .3); color: transparent; }
.py-ed i { font-style: normal; } .py-ed i.hk { color: #c0408f; font-weight: 600; } .py-ed i.hs { color: #2f8a3c; } .py-ed i.hc { color: var(--muted); font-style: italic; }
.py-ed i.hn { color: #b5651d; } .py-ed i.hb { color: #2a6fc9; } .py-ed i.hf { color: #7a4fd1; font-weight: 600; } .py-ed i.hd { color: #b5651d; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .py-ed i.hk { color: #f07ac0; } :root:not([data-theme="light"]) .py-ed i.hs { color: #7fd38a; } :root:not([data-theme="light"]) .py-ed i.hn, :root:not([data-theme="light"]) .py-ed i.hd { color: #f0a868; } :root:not([data-theme="light"]) .py-ed i.hb { color: #79b0ff; } :root:not([data-theme="light"]) .py-ed i.hf { color: #b99bff; } }
:root[data-theme="dark"] .py-ed i.hk { color: #f07ac0; } :root[data-theme="dark"] .py-ed i.hs { color: #7fd38a; } :root[data-theme="dark"] .py-ed i.hn, :root[data-theme="dark"] .py-ed i.hd { color: #f0a868; } :root[data-theme="dark"] .py-ed i.hb { color: #79b0ff; } :root[data-theme="dark"] .py-ed i.hf { color: #b99bff; }
.py-out { margin: 0; padding: 8px 12px; border-top: 1px dashed var(--line); background: var(--well); font: 0.82rem/1.5 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 420px; overflow-y: auto; }
.py-out .err { color: var(--err); } .py-out .msg { color: var(--muted); }
.py-ex { border: 1px solid var(--line); border-radius: 8px; padding: 8px 12px; display: flex; flex-direction: column; gap: 8px; }
.py-ex > div:first-child { font-size: 0.92rem; } .py-ex .n { font-weight: 700; color: var(--accent); margin-right: 6px; }
.py-demo { gap: 10px !important; } .py-demo h4 { margin: 8px 0 2px; font: 600 0.88rem var(--sans); color: var(--muted); }
.py-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } .py-row label { display: flex; gap: 6px; align-items: center; font-size: 0.88rem; }
.py-row input[type=range] { width: 120px; }
.py-st { margin: 0; font-size: 0.86rem; color: var(--muted); } .py-st b { color: var(--fg); }
.py-cv { width: 100%; display: block; border-radius: 6px; border: 1px solid var(--line); }
.py-note { font-size: 0.85rem; color: var(--muted); margin: 0; }
`;
  document.head.appendChild(css);

  // ---------- 版面 ----------
  root.innerHTML = `<div class="card py-side" id="pySide">${SECS.map(([s, n]) => `<h4>${n}</h4>` + T.filter(t => t.sec === s).map(t => `<button type="button" data-id="${t.id}">${T.indexOf(t) + 1}. ${esc(t.title)}</button>`).join('')).join('')}</div>
<div class="py-main"><select class="py-pick" id="pyPick" aria-label="單元">${SECS.map(([s, n]) => `<optgroup label="${n}">${T.filter(t => t.sec === s).map(t => `<option value="${t.id}">${T.indexOf(t) + 1}. ${esc(t.title)}</option>`).join('')}</optgroup>`).join('')}</select>
<div class="card py-body" id="pyBody"></div><div class="card py-demo" id="pyDemo" hidden></div><div class="card py-code" id="pyCode"></div><div class="card py-code" id="pyEx"></div>
<div class="py-row"><button type="button" class="b sm" id="pyPrev">← 上一單元</button><span style="flex:1"></span><button type="button" class="b sm" id="pyNext">下一單元 →</button></div></div>`;
  let cur = 0; try { const k = T.findIndex(t => t.id === localStorage.getItem('hexlab-py-lesson')); if (k >= 0) cur = k; } catch (e) {}
  function show(i, scroll) {
    cur = Math.max(0, Math.min(T.length - 1, i)); const t = T[cur]; try { localStorage.setItem('hexlab-py-lesson', t.id); } catch (e) {}
    document.querySelectorAll('#pySide button').forEach(b => b.setAttribute('aria-current', b.dataset.id === t.id));
    $q('pyPick').value = t.id;
    $q('pyBody').innerHTML = `<span class="sec">${SECS.find(s => s[0] === t.sec)[1]} · ${cur + 1} / ${T.length}</span><h2>${esc(t.title)}</h2>` + md(t.h);
    const dm = $q('pyDemo'), fresh = dm.cloneNode(false); dm.replaceWith(fresh);
    const dk = demoOf(t); if (dk && DEMOS[dk]) { fresh.hidden = false; fresh.innerHTML = '<h3 class="py-sech">動畫視覺化</h3><div></div>'; try { DEMOS[dk](fresh.lastChild); } catch (e) { fresh.lastChild.innerHTML = '<div class="py-warn">視覺化發生錯誤：' + esc(e.message) + '</div>'; } }
    else fresh.hidden = true;
    const cd = $q('pyCode'); cd.innerHTML = '';
    if (t.code.length) {
      cd.hidden = false;
      cd.insertAdjacentHTML('beforeend', '<h3 class="py-sech">範例程式</h3><p class="py-note">可以直接修改後按「▶ 執行」（Ctrl + Enter）。同一頁面的程式共用變數，註明「先執行上面…」的程式請依序執行。</p>');
      t.code.forEach(([ti, c]) => cd.appendChild(codeBox(ti, c)));
    } else cd.hidden = true;
    const ex = $q('pyEx'); ex.innerHTML = '';
    if (t.ex.length) {
      ex.hidden = false; ex.insertAdjacentHTML('beforeend', '<h3 class="py-sech">練習題</h3>');
      t.ex.forEach(([q, a], k) => {
        const box = document.createElement('div'); box.className = 'py-ex';
        box.innerHTML = `<div><span class="n">練習 ${k + 1}</span>${inline(q)}</div><div><button type="button" class="b sm">看解答</button></div>`;
        const btn = box.querySelector('button'); let shown = null;
        btn.addEventListener('click', () => { if (!shown) { shown = codeBox('解答', a); box.appendChild(shown); btn.textContent = '隱藏解答'; } else { shown.hidden = !shown.hidden; btn.textContent = shown.hidden ? '看解答' : '隱藏解答'; } });
        ex.appendChild(box);
      });
    } else ex.hidden = true;
    $q('pyPrev').disabled = cur === 0; $q('pyNext').disabled = cur === T.length - 1;
    if (scroll) root.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  $q('pySide').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) show(T.findIndex(t => t.id === b.dataset.id), true); });
  $q('pyPick').addEventListener('change', e => show(T.findIndex(t => t.id === e.target.value), true));
  $q('pyPrev').addEventListener('click', () => show(cur - 1, true)); $q('pyNext').addEventListener('click', () => show(cur + 1, true));
  show(cur);
})();
