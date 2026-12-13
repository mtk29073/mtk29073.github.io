// ================= Perforce P4 進階：內容 =================
// T(章節, id, 標題, 講解, 範例[[標題, 程式, 語言 sh|py|txt]], 互動)
(() => {
  const P4 = window.P4L = window.P4L || {};
  const TT = P4.TOPICS = [];
  const T = (sec, id, title, h, code = [], demo = '') => TT.push({ sec, id, title, h, code, demo });

  // ---------------- 基礎速覽 ----------------
  T('base', 'recap', '基礎速覽：一張表複習日常操作', String.raw`
= 你已經有基礎，這裡只用一張表快速對齊名詞與日常流程，後面直接進入進階用法。記住一句話：**Perforce 的一切都圍繞著「伺服器上的 depot」與「changelist（CL）」**。

## 名詞對照
| 名詞 | 意義 | Git 近似 |
| Depot | 伺服器上的檔案庫，路徑像 //depot/proj/... | remote repository |
| Workspace / Client | 本機工作區 + 一份 View 對應表 | working tree |
| Have list | 伺服器記錄「你本機有哪個版本」 | 無（Git 看本機） |
| Changelist（CL） | 一組一起送出的修改，送出後得到全域遞增編號 | commit |
| Pending / Shelved / Submitted | 未送出 / 暫存在伺服器 / 已送出 | staged / stash（但在伺服器上）/ pushed |
| Stream | 有父子關係與合併規則的分支 | branch |
| Label | 標記一組檔案版本 | tag |

## 日常流程
1. «p4 sync» 更新到最新。
2. «p4 edit» checkout 要改的檔案（新檔 «p4 add»、刪除 «p4 delete»、改名 «p4 move»）。
3. «p4 diff» 自己看一次。
4. «p4 submit -d "說明"» 送出；衝突時 «p4 sync» 後 «p4 resolve»。

> 兩個最容易忘的習慣：**改檔前先 p4 edit**（檔案平常是唯讀）；**不同主題的修改放不同 CL**（之後 review、回退、整合都會輕鬆很多）。
`, [
    ['日常指令一覽', String.raw`# 連到哪台伺服器、哪個 user / client
p4 info
# 更新到最新
p4 sync
# checkout / 新增 / 改名（改名前需先 p4 edit rtl/old.v）
p4 edit rtl/aes_core.v
p4 add  rtl/aes_gcm.v
p4 move rtl/old.v rtl/new.v
# 我開了哪些檔案、改了什麼
p4 opened
p4 diff -du
# 送出 / 放棄修改
p4 submit -d "AES: fix key schedule for 256-bit"
p4 revert rtl/aes_core.v`, 'csh']
  ]);

  T('base', 'env', '環境設定：P4CONFIG、P4IGNORE、diff / merge 工具', String.raw`
= 很多人一直手動 «p4 set P4CLIENT=...» 切換工作區，其實用 **P4CONFIG** 讓「每個目錄自動帶自己的設定」才是正解；再加上 **P4IGNORE** 和自訂 diff / merge 工具，日常會順手很多。

## P4CONFIG：依目錄自動切換 client
- 設定一次：«p4 set P4CONFIG=.p4config»（Linux 寫進 ~/.cshrc：«setenv P4CONFIG .p4config»）。
- 在每個 workspace 根目錄放一個 «.p4config»，寫入 P4PORT、P4USER、P4CLIENT。
- p4 會從目前目錄往上找這個檔案——**cd 到哪個專案，就自動用哪個 client**。用 «p4 set» 可以看到每個值是從哪裡來的（config / enviro / set）。

## P4IGNORE：不要誤加入的檔案
- «p4 set P4IGNORE=.p4ignore»，語法類似 .gitignore。
- «p4 add»、«p4 reconcile» 會自動略過；EDA 產生的大量中間檔（simv、csrc、*.log、*.fsdb、INCA_libs）一定要放進去。

## 指定 diff / merge 工具
- «P4DIFF»：«p4 diff» 用的外部比對工具；«P4MERGE»：«p4 resolve» 時按 m 用的三方合併工具。
- 例如 meld、kdiff3、Beyond Compare、vimdiff。«P4EDITOR» 決定編輯 spec（change、client）時開哪個編輯器。

## csh / tcsh 使用者必看的四個陷阱
| 陷阱 | 狀況 | 解法 |
| 萬用字元 * ? | «p4 files //depot/*/rtl/...» 會被 csh 先展開，找不到就報 No match | 含 * 或 ? 的 depot 路徑一律加單引號 |
| 行尾註解 | 互動模式下 «p4 sync //...@81234  # 註解» 的 # 和註解文字會被當成參數 | 註解放在獨立一行（本頁範例都這樣寫） |
| 腳本裡的 # | 在 .cshrc 或 csh 腳本中，«file#3» 的 # 之後會被當成註解 | 寫成 «'file#3'» 或 «file\#3» |
| 驚嘆號 ! | «!» 會觸發 history 展開（例如 sed 或描述文字裡的 !） | 改用 «\!»，或描述用 -d 時避免 ! |

> 命令替換用反引號：«set CL = §p4 ... | awk '{print $2}'§»；bash 的 $( ) 在 csh 不能用。

## 登入與 ticket
- «p4 login -s»：看 ticket 還剩多久；«p4 login -a»：取得所有主機可用的 ticket（在多台工作站間切換時方便）。
- 腳本裡不要把密碼寫死，靠 ticket 或公司的 SSO 機制。
`, [
    ['.p4config 與 .p4ignore', String.raw`# ~/.cshrc
setenv P4CONFIG .p4config
setenv P4IGNORE .p4ignore
setenv P4DIFF   meld
# resolve 時按 m 會開三方合併工具
setenv P4MERGE  meld
setenv P4EDITOR "gvim -f"

# ~/ws/aes_main/.p4config（純文字設定檔，不是 csh 語法）
P4PORT=ssl:p4.company.com:1666
P4USER=darren
P4CLIENT=darren_aes_main

# ~/ws/aes_main/.p4ignore
*.log
*.fsdb
*.vpd
simv*
csrc/
INCA_libs/
xcelium.d/
*.swp
.p4config`, 'csh'],
    ['確認設定從哪裡來', String.raw`$ cd ~/ws/aes_main
$ p4 set
P4CLIENT=darren_aes_main (config '/home/darren/ws/aes_main/.p4config')
P4CONFIG=.p4config (enviro)
P4PORT=ssl:p4.company.com:1666 (config '/home/darren/ws/aes_main/.p4config')
P4USER=darren (config '/home/darren/ws/aes_main/.p4config')`, 'txt']
  ]);

  // ---------------- 進階指令 ----------------
  T('adv', 'revspec', '版本指定（# 與 @）：所有進階用法的基礎', String.raw`
= 幾乎每個 p4 指令都能在檔案路徑後面加上**版本指定**，這是靈活運用 p4 的核心。«#» 指定**檔案的第幾版**，«@» 指定**某個時間點的整個 depot**（CL 編號、label、日期、client）。再加上 «...» 萬用字元與**範圍**，就能精準查任何歷史。

## 版本指定一覽
| 寫法 | 意義 |
| file#3 | 檔案的第 3 版 |
| file#head / #have / #none | 最新版 / 我本機的版本 / 不存在（用來刪掉本機檔） |
| //...@1234 | CL 1234 送出當下的 depot 狀態 |
| //...@=1234 | **只有** CL 1234 改到的檔案（也可用於 shelved / pending CL） |
| //...@rel_1.2 | label rel_1.2 的版本 |
| //...@2026/12/01 | 2026/12/01 00:00 的狀態（也可加時間 :13:00:00） |
| //...@my_client | 某個 client 目前 have 的版本 |
| file#3,#5 | 第 3 到第 5 版（範圍） |
| //...@1000,@2000 | CL 1000 到 2000 之間（含兩端） |
| //...@2026/11/01,@now | 某日期到現在 |

## 萬用字元
- «...»：任意層目錄與檔名，«//depot/proj/...» 是整棵樹。
- «*»：單一層內任意字元，«rtl/*.v» 不包含子目錄。

## 立刻能用的技巧
- «p4 changes -m1 //...#have»：**我的 workspace 同步到哪個 CL**（回報 bug 時很好用）。
- «p4 sync //...@1234»：把整個 workspace 回到某個 CL，重現舊版本的問題。
- «p4 sync rtl/aes_core.v#none»：本機移除某個檔案但不影響伺服器。
- «p4 files //depot/proj/...@rel_1.2»：列出某個 release 包含哪些檔案與版本。
`, [
    ['版本指定的實際用法', String.raw`# 我的 workspace 停在哪個 CL？
p4 changes -m1 //...#have

# 整個專案回到 CL 81234 的狀態（重現 bug），之後再 p4 sync 回最新
p4 sync //depot/aes/...@81234

# 只看 CL 81234 改了哪些檔案
p4 files //...@=81234

# 兩個 release 之間，哪些檔案不同
p4 diff2 -q //depot/aes/...@rel_1.1 //depot/aes/...@rel_1.2

# 某個檔案在 11 月有哪些修改
p4 changes -l //depot/aes/rtl/aes_core.v@2026/11/01,@2026/11/30

# 印出檔案的第 7 版內容（不必 sync）
p4 print -q //depot/aes/rtl/aes_core.v#7 > /tmp/aes_core_r7.v`, 'csh']
  ], 'spec');

  T('adv', 'history', '考古：changes、describe、filelog、annotate、grep', String.raw`
= 「這行是誰、在哪個 CL、為什麼改的？」是 debug 最常問的問題。熟練這幾個指令，就不用一直開 P4V 點來點去。

## 指令與常用選項
| 指令 | 用途 | 常用選項 |
| p4 changes | 列出 CL | -m 筆數、-l 完整描述、-u 使用者、-s submitted/pending/shelved、-c client |
| p4 describe | 看某個 CL 的內容 | -s 不印 diff、-du 印 unified diff、-S 看 shelved 檔案 |
| p4 filelog | 單一檔案的版本歷史 | -l 完整描述、-i 跟隨分支來源、-m 筆數 |
| p4 annotate | 逐行追溯（blame） | -c 顯示 CL 而非版本號、-u 顯示使用者與日期、-I 跟隨 integration、-a 所有版本 |
| p4 grep | 在伺服器上搜尋檔案內容 | -e 正規表示式、-i 不分大小寫、-n 行號、-l 只列檔名、-a 所有版本 |
| p4 diff2 | 比對兩個 depot 檔案 / 目錄 | -q 只列不同檔案、-du unified |

## 追一行程式碼的標準流程
1. «p4 annotate -c -u -I file.v | grep "關鍵字"» 找到是哪個 CL。
2. «p4 describe -du CL» 看那次修改的完整內容與描述。
3. 如果那行是從其他分支整合過來的，«-I» 會直接追到最原始的 CL，不會停在 integrate 那一筆。
4. 想看那個 CL 之前的樣子：«p4 print -q file.v@CL-1» 或 «file.v#版本-1»。

> «p4 grep» 在伺服器端搜尋，不用 sync 整個 depot；但伺服器可能限制可搜尋的檔案數量，範圍盡量縮小。
`, [
    ['考古指令組合', String.raw`# 最近 10 個和 aes 相關的 CL（含完整描述）
p4 changes -l -m 10 //depot/aes/...

# 某人最近一週送了什麼
p4 changes -u alice -s submitted //depot/...@2026/12/06,@now

# 誰改了 sbox 的這一行？（-c 顯示 CL、-u 顯示人與日期、-I 追到整合來源）
p4 annotate -c -u -I //depot/aes/rtl/aes_sbox.v | grep -n "8'h63"

# 看那個 CL 的完整修改 / 只看檔案清單
p4 describe -du 81234
p4 describe -s 81234

# 檔案歷史，跟隨分支來源一路追到 main
p4 filelog -l -i -m 20 //depot/aes/dev/rtl/aes_core.v

# 在伺服器上找所有用到某個 define 的 RTL
p4 grep -n -e "AES_KEY_256" //depot/aes/rtl/...`, 'csh']
  ]);

  T('adv', 'format', '輸出格式化：-F、-ztag、-Mj 與 -x 批次', String.raw`
= p4 的預設輸出給人看，寫腳本時要用**結構化輸出**。這幾個全域選項放在指令名稱**前面**，例如 «p4 -ztag opened»，學會它們，大部分自動化用一行 shell 就能完成。

## 全域選項
| 選項 | 效果 | 適合 |
| -ztag | 輸出成「... 欄位 值」的 tagged 格式，看得到所有欄位名稱 | 先查有哪些欄位可用 |
| -F "格式" | 用 %欄位% 自訂每筆輸出 | csh 管線、一行文字報表 |
| -Mj | JSON 輸出（每行一個物件，常搭配 -ztag） | 交給 jq、其他程式處理 |
| -G | Python marshal 格式 | 舊式 Python 腳本（現在建議用 P4Python） |
| -x 檔案 | 從檔案（«-» 代表 stdin）讀取參數，每行一個 | 大量檔案的批次操作 |
| -c / -u / -p | 這一次指令臨時使用別的 client / user / port | 不切換環境就操作別的 workspace |

## 用法流程
1. 先用 «p4 -ztag 指令» 看欄位名稱（例如 changes 有 change、user、client、time、desc）。
2. 用 «-F» 挑出需要的欄位組成一行。
3. 需要更複雜的處理時改用 «-Mj» 交給 jq，或直接用 P4Python。

> -F 的欄位名稱和 -ztag 看到的一致；時間欄位是 Unix 時間戳，需要自己轉換（或用 P4Python）。
`, [
    ['-ztag 與 -F', String.raw`# 先用 -ztag 看有哪些欄位
p4 -ztag changes -m1 //depot/aes/...
#   ... change 81234
#   ... time 1765420800
#   ... user alice
#   ... client alice_aes
#   ... status submitted
#   ... desc AES: fix key schedule for 256-bit

# 一行一筆：CL、作者、描述第一行
p4 -F "%change%  %user%  %desc%" changes -m5 //depot/aes/...

# 只要我開啟中的檔案 depot 路徑
p4 -F %depotFile% opened

# 我開啟的檔案中，哪些其實沒改（可以 revert）
p4 diff -sr

# 本機有改但忘了 p4 edit 的檔案
p4 diff -se //...`, 'csh'],
    ['-Mj + jq 與 -x 批次', String.raw`# JSON 輸出，交給 jq 統計每個人最近 200 個 CL 的數量
p4 -ztag -Mj changes -m200 //depot/aes/... | jq -r .user | sort | uniq -c | sort -rn

# 找出所有 .v 中包含 TODO 的檔案，全部 checkout
p4 grep -l -e TODO //depot/aes/rtl/....v | sed 's/#[0-9]*$//' > /tmp/todo_files.txt
p4 -x /tmp/todo_files.txt edit

# 從 stdin 讀（-name 的 * 要加引號，否則 csh 會先展開）
find rtl -name "*.sv" | p4 -x - add

# 不切換環境，看另一個 workspace 開了哪些檔案
p4 -c darren_aes_dev opened`, 'csh']
  ]);

  T('adv', 'changelist', 'Changelist 管理：拆分、搬移、reopen、刪除', String.raw`
= 習慣「**一個主題一個 CL**」之後，你會需要經常建立、搬移、拆分 CL。這些操作在 P4V 拖拉就能做，但命令列更快，也能寫進腳本。

## 常用操作
| 想做的事 | 指令 |
| 建立一個新的 pending CL | «p4 --field "Description=..." change -o | p4 change -i» |
| 把檔案搬到另一個 CL | «p4 reopen -c 81300 file.v»（搬回 default 用 -c default） |
| 修改 CL 描述 | «p4 change 81300»（開編輯器）或 --field 方式 |
| 直接在某個 CL 裡 edit / add | «p4 edit -c 81300 file.v» |
| 改變檔案類型 | «p4 reopen -t binary+l file.gds»、«p4 edit -t +x run.sh» |
| 刪除空的 pending CL | «p4 change -d 81300» |
| 只送出 CL 中的部分檔案 | 先 reopen 不要的檔案到別的 CL，再 «p4 submit -c 81300» |
| 送出失敗後重試 | «p4 submit -c 81300»（失敗時檔案會留在一個編號 CL 中） |

## spec 的「-o | -i」模式
- p4 的設定物件（change、client、label、branch、stream、user）都叫 **spec**。
- «p4 xxx -o» 印出 spec 的文字，«p4 xxx -i» 從 stdin 讀回並儲存。
- 中間用 sed 修改，或用 «--field "欄位=值"»（較新版本支援）直接替換欄位——**這是所有 p4 自動化的基本功**。
`, [
    ['用指令管理 CL', String.raw`# 建立一個新的 pending CL，取得編號
set CL = §p4 --field "Description=AES: add GCM mode" change -o | p4 change -i | awk '{print $2}'§
echo "new CL = $CL"

# 直接在這個 CL 中 checkout / add
p4 edit -c $CL rtl/aes_top.v rtl/aes_ctrl.v
p4 add  -c $CL rtl/aes_gcm.v

# 把一個檔案搬到別的 CL
p4 reopen -c 81310 rtl/aes_ctrl.v

# 看某個 pending CL 裡有哪些檔案
p4 opened -c $CL

# 沒有 --field 的舊版本：用 sed 修改 spec
p4 change -o | sed "s/<enter description here>/AES: add GCM mode/" | p4 change -i

# 刪除空的 pending CL
p4 change -d 81311`, 'csh']
  ]);

  T('adv', 'shelve', 'Shelve 與 review：暫存、交接、跨分支搬移', String.raw`
= **Shelve 把 pending CL 的檔案內容暫存到伺服器**，但不正式送出。用途比 git stash 廣很多：**code review、交接給同事、換機器繼續做、送出前讓 CI 先跑、把修改搬到別的分支**。

## 常用指令
| 指令 | 用途 |
| p4 shelve -c CL | 把 CL 的檔案 shelve 上去 |
| p4 shelve -r -c CL | 用本機目前內容**取代**整個 shelf（更新 review） |
| p4 shelve -d -c CL | 刪除 shelf |
| p4 describe -S -du CL | 看 shelf 內容（review 者用） |
| p4 unshelve -s CL | 把別人（或自己）的 shelf 拿到我的 workspace |
| p4 unshelve -s CL -c 我的CL | 拿到指定的 pending CL |
| p4 unshelve -s CL -b 分支對應 / -S stream | 跨分支 unshelve（例如從 dev 拿到 main） |
| p4 submit -e CL | **直接送出 shelf**，不必先 unshelve（CI 驗證通過後由腳本送出） |

## 典型 review 流程
1. 我：«p4 shelve -c 81300»，把 CL 編號交給 reviewer（公司有 Helix Swarm 就在網頁上看）。
2. Reviewer：«p4 describe -S -du 81300» 或 unshelve 到自己的 workspace 跑模擬。
3. 我依意見修改後 «p4 shelve -r -c 81300» 更新。
4. 通過後：«p4 shelve -d -c 81300» 再 «p4 submit -c 81300»，或直接 «p4 submit -e 81300»。

## 小技巧
- **離開前 shelve**：下班或換機器前 shelve，工作站壞掉也不會遺失修改。
- **暫時切換工作**：shelve 後 «p4 revert»，處理完緊急 bug 再 unshelve 回來（就是 git stash 的用法）。
- unshelve 時如果本機已經有修改，會需要 resolve。
`, [
    ['Review 與交接', String.raw`# 我：shelve 起來給人 review，並確認 shelf 中有哪些檔案
p4 shelve -c 81300
p4 describe -S -s 81300

# Reviewer：看 diff，或拿到自己的 workspace 跑模擬
p4 describe -S -du 81300
p4 unshelve -s 81300

# 我：修改後更新 shelf（-r 取代舊內容）
p4 shelve -r -c 81300

# 通過後直接送出 shelf
p4 submit -e 81300

# 暫時切換工作（類似 git stash）：先 shelve 再 revert
p4 shelve -c 81300 && p4 revert -c 81300 //...
# ……處理緊急 bug 之後拿回來
p4 unshelve -s 81300 -c 81300

# 把 dev stream 上的 shelf 拿到 main 的 workspace
p4 unshelve -s 81300 -S //aes/dev`, 'csh']
  ]);

  T('adv', 'reconcile', '本機與伺服器不同步：reconcile、clean、sync -k、flush', String.raw`
= 常見狀況：**直接在本機改了檔案沒有 p4 edit**、腳本產生 / 刪除了一堆檔案、或從別處複製了整個目錄進來。這時不要手動一個一個 edit / add / delete，用 **reconcile** 一次處理；反過來要讓本機回到伺服器狀態，用 **clean**。

## 指令比較
| 指令 | 作用 |
| p4 status | 預覽：列出本機與伺服器的差異（等同 reconcile -n） |
| p4 reconcile | 自動把修改、新增、刪除的檔案分別開成 edit / add / delete |
| p4 reconcile -e / -a / -d | 只處理修改 / 新增 / 刪除 |
| p4 reconcile -m | 用修改時間加速判斷（大型 workspace 很有用） |
| p4 clean -n / p4 clean | 預覽 / 讓本機回到 have 版本：還原修改、刪除多出的檔案、補回刪掉的檔案 |
| p4 sync -f | 強制重新下載（覆蓋本機可寫檔案以外的內容） |
| p4 sync -k（= p4 flush） | **只更新 have list，不傳檔案**：本機已經有正確檔案時使用 |
| p4 sync -n | 預覽 sync 會做什麼 |

! «p4 clean» 會刪掉不在 depot 中的本機檔案（被 P4IGNORE 忽略的除外），**一定先跑 «p4 clean -n»** 確認。

> «sync -k» 的典型情境：用 rsync 或複製方式從同事那邊拿到整份同版本的大型資料，只需要告訴伺服器「我已經有了」，不必再傳一次幾十 GB。
`, [
    ['整理 workspace', String.raw`# 我到底改了什麼？（預覽，不會開檔）
p4 status //depot/aes/...

# 把所有本機的修改、新增、刪除開到 CL 81320
p4 reconcile -c 81320 //depot/aes/rtl/...

# 只把新產生的 .v 加進來（不碰修改與刪除）
p4 reconcile -a rtl/....v

# 讓本機完全回到 have 版本（先預覽！）
p4 clean -n //depot/aes/...
p4 clean    //depot/aes/...

# 大型資料已經用其他方式拷貝到本機，只更新 have list
p4 sync -k //depot/aes/gds/...@81000`, 'csh']
  ]);

  T('adv', 'undo', '回退修改：undo、copy、sync 到舊版再送出', String.raw`
= 送出的 CL 有問題需要回退時，有幾種做法。**新版本伺服器直接用 p4 undo**，它會產生「反向修改」的 pending 檔案，送出後歷史中仍保留原 CL 與回退紀錄（**歷史不會被改寫**——Perforce 沒有 force push 的概念）。

## 三種回退方式
| 方法 | 指令 | 適合 |
| p4 undo | «p4 undo //...@=81234» | 回退某一個 CL（較新的伺服器才有） |
| 舊版內容覆蓋 | «p4 sync file#5» → «p4 edit» → «p4 sync file» → «p4 resolve -ay» | 舊伺服器、單一檔案 |
| p4 copy | «p4 copy //aes/main/...@81000 //aes/main/...» | 把整個目錄還原到某個時間點 |

## 注意事項
- 回退的 CL 之後如果有人又改了同一個檔案，undo 會需要 **resolve**。
- 回退「一個整合（integrate）CL」時，要一起考慮整合紀錄，否則之後再整合可能不會重新帶入修改；必要時和 SCM 管理者確認。
- 描述寫清楚：«Back out CL 81234: 原因»，之後追歷史才看得懂。
- **p4 obliterate** 是真正從伺服器刪除歷史，只有管理者能用，日常絕對不要用它來「回退」。
`, [
    ['回退一個 CL', String.raw`# 方法一：p4 undo（推薦），先預覽再執行
p4 undo -n //depot/aes/...@=81234
p4 undo    //depot/aes/...@=81234
p4 submit -d "Back out CL 81234: break gate-level sim"

# 方法二：單一檔案回到第 5 版（舊伺服器也能用）
p4 sync rtl/aes_core.v#5
p4 edit rtl/aes_core.v
# 回到 head，產生需要 resolve 的狀態，再接受 yours（也就是第 5 版的內容）
p4 sync rtl/aes_core.v
p4 resolve -ay rtl/aes_core.v
p4 submit -d "Revert aes_core.v to #5"

# 方法三：整個目錄回到 CL 81000 的狀態
p4 copy //depot/aes/main/rtl/...@81000 //depot/aes/main/rtl/...
p4 submit -d "Restore rtl/ to CL 81000"`, 'csh']
  ]);

  T('adv', 'workspace', 'Workspace View 進階：稀疏對應、覆蓋、範本與多工作區', String.raw`
= 大型 IC 專案的 depot 可能有數 TB（GDS、lib、模擬結果）。**精心設計 client 的 View**，只抓需要的部分，sync 會快非常多，也不會誤改不該動的東西。

## View 的語法
| 寫法 | 意義 |
| //depot/proj/rtl/... //my_ws/rtl/... | 對應：depot 路徑 → 本機路徑 |
| -//depot/proj/gds/... //my_ws/gds/... | **排除**（減號開頭） |
| +//depot/ip/aes/... //my_ws/rtl/aes/... | **覆蓋**（加號開頭）：疊加到同一個本機目錄，後面的優先 |
| "//depot/proj/my doc/..." "//my_ws/my doc/..." | 路徑有空白時加引號 |
| //depot/proj/.../*.v //my_ws/... | 只要某種副檔名 |

## 技巧
- **後面的行優先**：先寫大範圍，再用 «-» 排除不要的子目錄。
- **用範本建立 client**：«p4 client -t 同事的client 新名稱»，一秒複製對應表，避免手寫出錯。
- **同一份 depot 開多個 client**：例如 main 一個、dev 一個、跑 regression 一個，搭配 P4CONFIG 自動切換。
- Client 選項：«allwrite»（檔案預設可寫，不建議）、«clobber»（sync 可覆蓋可寫檔）、«rmdir»（刪掉空目錄）。
- **Stream 的 workspace** 是由 stream spec 自動產生 View，想縮小範圍可以用 **virtual stream** 或 stream 的 Paths 設定。
`, [
    ['client spec 範例', String.raw`Client: darren_aes_main
Root:   /home/darren/ws/aes_main
Options: noallwrite noclobber nocompress unlocked nomodtime rmdir
LineEnd: local
View:
    //depot/soc/...                     //darren_aes_main/...
    -//depot/soc/pnr/...                //darren_aes_main/pnr/...
    -//depot/soc/.../*.gds              //darren_aes_main/.../*.gds
    -//depot/soc/sim/regression_out/... //darren_aes_main/sim/regression_out/...
    +//depot/ip/aes/v2.1/rtl/...        //darren_aes_main/ip/aes/rtl/...`, 'txt'],
    ['用指令建立與修改 client', String.raw`# 用同事的 client 當範本，建立自己的
p4 client -t alice_aes_main -o darren_aes_main \
  | sed "s#/home/alice/#/home/darren/#" \
  | p4 client -i

# 在 View 最後加一行排除（-o | -i 模式；a\ 後面接要加入的那一行）
p4 client -o | sed '/^View:/a\	-//depot/soc/pnr/... //darren_aes_main/pnr/...' | p4 client -i

# 看某個 depot 路徑對應到本機哪裡（或反過來）
p4 where //depot/soc/rtl/aes_core.v
p4 where ./rtl/aes_core.v

# 預覽改了 View 之後 sync 會抓 / 刪哪些檔案
p4 sync -n //...`, 'csh']
  ]);

  // ---------------- 分支與合併 ----------------
  T('branch', 'streams', 'Stream：merge down、copy up 與 istat', String.raw`
= **Stream** 是 Perforce 有規則的分支：每個 stream 有**父 stream** 和**類型**（mainline、development、release、virtual、task），並規定修改流動的方向——**往穩定的方向用 copy、往不穩定的方向用 merge**。口訣：**Merge down, copy up**。

## Stream 類型
| 類型 | 穩定度 | 修改方向 |
| mainline | 中 | 只有一條，大家的整合點 |
| development | 低（比 main 不穩定） | 從 main merge down 取得更新；完成後 copy up 回 main |
| release | 高（比 main 穩定） | 從 main copy 出來後只修 bug，bug fix merge down 回 main |
| task | 輕量、短期 | 適合單一功能或 bug，完成後可刪除 |
| virtual | 不存檔案 | 父 stream 的子集合（過濾路徑），減少 sync 量 |

## 標準流程（development stream）
1. «p4 istat //aes/dev»：看 dev 和 main 之間是否需要 merge / copy。
2. 開始做之前先 **merge down**：«p4 merge -S //aes/dev -r» → «p4 resolve» → 跑模擬 → «p4 submit»。
3. 功能完成後再 merge down 一次，確保 dev 包含 main 所有修改。
4. **copy up**：«p4 copy -S //aes/dev» → «p4 submit»。因為 dev 已經包含 main 的一切，copy 不會覆蓋別人的修改。

## 切換 stream
- 同一個 workspace 切到另一個 stream：«p4 client -s -S //aes/release_1.2»，然後 «p4 sync»（新版本也可以用 «p4 switch»）。
- «p4 streams //aes/...» 列出 stream；«p4 stream -o //aes/dev» 看 stream spec（Paths、Parent、Type）。

> 在 P4V 中用 **Stream Graph** 看所有 stream 的關係，箭頭顏色會提示哪裡需要 merge 或 copy。
`, [
    ['Stream 日常操作', String.raw`# 列出 stream 與類型
p4 streams //aes/...

# dev 與父 stream 之間的狀態
p4 istat //aes/dev

# merge down：把 main 的更新帶進 dev（在 dev 的 workspace 中執行）
p4 merge -S //aes/dev -r
# 能自動合併的先自動合併，剩下的衝突手動處理
p4 resolve -am
p4 resolve
p4 submit -d "Merge down from main @CL 81500"

# copy up：功能完成，把 dev 複製回 main
p4 copy -S //aes/dev
p4 submit -d "Copy up AES-GCM feature from dev"

# workspace 切到 release stream
p4 client -s -S //aes/release_1.2
p4 sync

# 從 main 建立一個 development stream
p4 stream -t development -P //aes/main -o //aes/dev_gcm | p4 stream -i
p4 populate -S //aes/dev_gcm -r -d "Branch dev_gcm from main"`, 'csh']
  ]);

  T('branch', 'integrate', 'Integrate、resolve 與 cherry-pick（非 stream 的分支）', String.raw`
= 沒用 stream 的 depot（傳統的 branch 目錄）用 **integrate / merge / copy** 搭配 **branch spec** 做整合。理解 **resolve 的四種選擇**是處理衝突的關鍵。

## 三個整合指令
| 指令 | 行為 |
| p4 integrate（integ） | 最通用的整合，會留下整合紀錄 |
| p4 merge | 和 integ 類似，較新、語意更清楚，用於合併修改 |
| p4 copy | 讓目標**完全等於**來源（不合併） |
| p4 interchanges src dst | **列出還沒整合過去的 CL**（整合前必看） |

## Resolve 的選擇
| 選項 | 意義 | 指令 |
| at（accept theirs） | 用來源（他們）的版本 | «p4 resolve -at» |
| ay（accept yours） | 保留目標（我的）版本，忽略來源 | «p4 resolve -ay» |
| am（accept merge） | 接受自動合併的結果（沒有衝突時） | «p4 resolve -am» |
| as（safe） | 只自動處理「其中一邊沒改」的檔案 | «p4 resolve -as» |
| e / m / d | 編輯合併結果 / 用 P4MERGE 工具 / 看 diff | 互動模式下輸入 |

- 一般流程：«p4 resolve -as» → «p4 resolve -am» → 剩下的 «p4 resolve» 一個一個處理。
- «p4 resolve -n»：列出還有哪些檔案要 resolve。
- 二進位檔（GDS、lib）不能合併，只能選 at 或 ay。

## Cherry-pick 單一 CL
- «p4 integrate //aes/main/...@=81234 //aes/rel_1.2/...»：只把 CL 81234 帶到 release。
- 用 «p4 interchanges» 確認哪些 bug fix 還沒帶到 release，是 release 管理的日常工作。
`, [
    ['整合與 cherry-pick', String.raw`# 還有哪些 CL 在 main 上但沒進 rel_1.2？
p4 interchanges -l //depot/aes/main/... //depot/aes/rel_1.2/...

# 只帶 CL 81234 這個 bug fix 到 release（cherry-pick）
p4 integrate //depot/aes/main/...@=81234 //depot/aes/rel_1.2/...
p4 resolve -as
p4 resolve -am
# 還有衝突嗎？
p4 resolve -n
p4 submit -d "Integrate CL 81234 (fix CDC on key_valid) to rel_1.2"

# 用 branch spec 整合（spec 中定義 main → rel 的對應）
p4 branch -o aes_main2rel | head -20
p4 integrate -b aes_main2rel
p4 resolve -am

# 看某個檔案的整合來源
p4 filelog -m 3 //depot/aes/rel_1.2/rtl/aes_core.v`, 'csh']
  ]);

  T('branch', 'label', 'Label、tapeout 快照與版本追蹤', String.raw`
= **Label** 把一組檔案的特定版本記下來，用來標記 **RTL freeze、netlist release、tapeout** 等里程碑。不過很多情況下，**直接記錄 CL 編號就夠了**——CL 本身就代表整個 depot 在那一刻的快照，而且不會被誤改。

## Label 與 CL 的選擇
| 情況 | 建議 |
| 整個路徑在某一刻的狀態 | 記 CL 編號即可（«//depot/aes/...@81500»） |
| 混合不同時間點的檔案（例如 RTL 用新版、IP 用舊版） | 用 label |
| 需要事後微調某些檔案的版本 | 用 label（«p4 tag» 可以更新） |
| 防止 label 被誤改 | label spec 中 Options 設 locked |

## 指令
- «p4 tag -l rtl_freeze_v1 //depot/aes/...@81500»：建立 / 更新 label 的內容。
- «p4 labelsync -l 名稱 //depot/aes/...»：讓 label 等於目前 workspace 的 have 版本。
- «p4 labels -e "rtl_*"»：搜尋 label。
- «p4 files //depot/aes/...@rtl_freeze_v1»：label 中的檔案清單。
- «p4 diff2 -q //...@rtl_freeze_v1 //...@netlist_v1»：兩個里程碑之間的差異。

> Tapeout 時除了 label，建議把 **CL 編號寫進設計本身**（例如版本暫存器、netlist header），晶片回來 debug 時才知道對應哪一版 RTL。
`, [
    ['建立與比較里程碑', String.raw`# 用 CL 建立 label，並鎖住避免誤改
p4 tag -l aes_rtl_freeze_v1 //depot/aes/...@81500
p4 label -o aes_rtl_freeze_v1 | sed 's/^Options:.*/Options: locked noautoreload/' | p4 label -i

# 兩個里程碑之間有哪些檔案不同、有哪些 CL
p4 diff2 -q //depot/aes/...@aes_rtl_freeze_v1 //depot/aes/...@aes_netlist_v1
p4 changes //depot/aes/...@aes_rtl_freeze_v1,@aes_netlist_v1

# 產生版本暫存器用的 CL 編號（寫進 RTL include），結果為：§define AES_P4_CL 32'd81500
set cl = §p4 -F %change% changes -m1 //depot/aes/...#have§
printf '\140define AES_P4_CL 32%sd%s\n' "'" $cl > rtl/aes_version.vh`, 'csh']
  ]);

  // ---------------- 自動化與 Python ----------------
  T('auto', 'p4python', 'P4Python 入門：連線、執行指令、處理結果', String.raw`
= **P4Python** 是官方的 Python 套件，指令回傳的是 **dict 的 list**（等同 -ztag 的欄位），不用再自己解析文字。安裝：«pip install p4python»。它會沿用你的 P4CONFIG、P4PORT、ticket 等設定。

## 核心觀念
| 寫法 | 說明 |
| p4 = P4() | 建立物件，可設定 p4.port、p4.user、p4.client |
| p4.connect() / with p4.connect(): | 連線；with 區塊結束自動斷線 |
| p4.run("changes", "-m", "5", path) | 執行任何指令，回傳 list |
| p4.run_changes("-m", "5", path) | 同上，run_ 加指令名稱的簡寫 |
| p4.fetch_change() / p4.save_change(c) | spec 的 -o / -i，spec 像 dict 一樣操作 |
| p4.run_login() | 用 p4.password 登入（盡量用 ticket，不要寫死密碼） |
| P4Exception | 錯誤時拋出；p4.errors、p4.warnings 看訊息 |
| p4.exception_level | 0 不拋例外、1 只有錯誤拋出（預設是錯誤與警告都拋出） |

## 回傳值的形式
- 大部分指令：list of dict，例如 changes 的每筆有 change、user、client、time、desc。
- «run_filelog»：回傳 DepotFile 物件，«.revisions» 有 rev、change、user、desc、integrations。
- «run_print»：第一個元素是檔案資訊 dict，後面是內容。
- «p4.tagged = False» 可以改回純文字輸出。

> 「file(s) up-to-date」這類訊息在 p4 是**警告**，預設會拋例外；腳本裡通常設 «p4.exception_level = 1» 只對真正的錯誤拋出。
`, [
    ['連線與基本查詢', String.raw`from P4 import P4, P4Exception
from datetime import datetime

p4 = P4()                       # 沿用 P4CONFIG / 環境變數
p4.exception_level = 1          # 只有錯誤才拋例外（警告不拋）

try:
    with p4.connect():
        info = p4.run_info()[0]
        print("server:", info["serverAddress"], "client:", info["clientName"])

        for c in p4.run_changes("-l", "-m", "5", "//depot/aes/..."):
            when = datetime.fromtimestamp(int(c["time"])).strftime("%m/%d %H:%M")
            print(f"{c['change']:>7} {when} {c['user']:<8} {c['desc'].splitlines()[0]}")

        for f in p4.run_opened():
            print("opened:", f["depotFile"], f["action"], "CL", f["change"])
except P4Exception:
    for e in p4.errors:
        print("錯誤:", e)`, 'py'],
    ['檔案歷史與內容', String.raw`from P4 import P4

p4 = P4()
p4.exception_level = 1
with p4.connect():
    # filelog 回傳 DepotFile 物件
    for df in p4.run_filelog("-m", "5", "//depot/aes/rtl/aes_core.v"):
        for r in df.revisions:
            print(f"#{r.rev:<3} CL {r.change:<7} {r.user:<8} {r.desc.strip()[:50]}")
            for integ in r.integrations:
                print(f"      {integ.how} {integ.file}#{integ.erev}")

    # print：第 0 個是檔案資訊，後面是內容
    res = p4.run_print("-q", "//depot/aes/rtl/aes_core.v#7")
    text = "".join(x if isinstance(x, str) else x.decode() for x in res[1:])
    print(len(text.splitlines()), "行")`, 'py']
  ]);

  T('auto', 'pyscripts', 'P4Python 實戰腳本：建立 CL、批次修改、shelve 送審', String.raw`
= 把「找檔案 → checkout → 修改 → 放進新 CL → shelve 給 reviewer」整個流程寫成腳本。這類腳本在 IC 專案很常見：**批次更新版權宣告、改 define、替換 IP 版本路徑、更新 filelist**。

## 腳本設計原則
1. **一律先建立新的 CL**，不要把修改丟進 default CL（避免和手上的工作混在一起）。
2. 預設 **dry-run**，加上參數才真的修改；印出會動到的檔案清單。
3. 修改前 «p4 edit -c CL»，修改後用 «p4 diff -sr» 找出沒改到的檔案並 revert。
4. 最後 **shelve** 而不是直接 submit，讓人 review。
5. 處理例外：任何一步失敗都要印出 p4.errors，並告訴使用者 CL 編號以便手動處理。

## 下方範例做的事
- 在 //depot/aes/rtl/ 中找出所有包含舊 define 名稱的 .v / .sv（用 p4 grep，不需要 sync 全部）。
- 建立 CL、checkout、用正規表示式替換、revert 沒變的檔案、shelve。
`, [
    ['批次替換並 shelve', String.raw`#!/usr/bin/env python3
"""把 RTL 中的 AES_KEY_256 改名為 AES_KEYLEN_256，放進新 CL 並 shelve"""
import re, sys
from P4 import P4, P4Exception

OLD, NEW = r"\bAES_KEY_256\b", "AES_KEYLEN_256"
PATH = "//depot/aes/rtl/..."
DRY = "--apply" not in sys.argv

p4 = P4()
p4.exception_level = 1
with p4.connect():
    hits = p4.run_grep("-l", "-e", "AES_KEY_256", PATH)
    files = sorted({h["depotFile"] for h in hits if h["depotFile"].endswith((".v", ".sv", ".vh", ".svh"))})
    print(f"找到 {len(files)} 個檔案")
    for f in files:
        print("  ", f)
    if DRY or not files:
        sys.exit("dry-run：加上 --apply 才會真的修改")

    change = p4.fetch_change()
    change["Description"] = "RTL: rename AES_KEY_256 -> AES_KEYLEN_256 (scripted)"
    change["Files"] = []
    cl = p4.save_change(change)[0].split()[1]
    print("建立 CL", cl)

    try:
        p4.run_sync(files)
        p4.run_edit("-c", cl, files)
        for w in p4.run_where(files):
            path = w["path"]
            with open(path, encoding="utf-8") as fh:
                src = fh.read()
            dst = re.sub(OLD, NEW, src)
            if dst != src:
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write(dst)
        p4.run_revert("-a", "-c", cl)          # 內容沒變的檔案自動 revert
        p4.run_shelve("-c", cl)
        print(f"完成：CL {cl} 已 shelve，請 review 後送出（p4 submit -e {cl}）")
    except P4Exception:
        print("發生錯誤，CL", cl, "保留供手動處理")
        for e in p4.errors:
            print("  ", e)
        sys.exit(1)`, 'py']
  ]);

  T('auto', 'reports', '報表腳本：每日修改摘要、誰改了哪個模組、待整合清單', String.raw`
= 用 P4Python 產生報表是最安全、也最有感的自動化（**只讀、不改任何東西**）。例如每天早上寄出「昨天 RTL 有哪些修改」、「release 還缺哪些 bug fix」、「哪些檔案被很多人同時開啟」。

## 範例一：每日修改摘要（依模組分組）
- «run_changes» 加上日期範圍取得 CL，再 «run_describe("-s")» 取得每個 CL 動到的檔案。
- 用路徑的某一層當作模組名稱分組，輸出成文字或 CSV，可以接到 email / Slack / Teams 的 webhook（依公司規定）。

## 範例二：release 待整合清單
- «run_interchanges» 找出 main 有但 release 還沒有的 CL。
- 用描述中的關鍵字（例如 bug 編號、[fix]）篩出需要評估帶入 release 的修改。

## 範例三：誰同時開啟了同一個檔案
- «run_opened("-a", path)» 看所有人開啟中的檔案，找出被多人同時 checkout 的檔案，提早避免衝突（尤其是不能合併的二進位檔）。

> 排程：Linux 用 cron，Windows 用工作排程器；腳本用專用的服務帳號與 ticket 執行，不要用個人密碼。
`, [
    ['每日修改摘要', String.raw`#!/usr/bin/env python3
import csv
from collections import defaultdict
from datetime import date, timedelta
from P4 import P4

ROOT = "//depot/soc/rtl/"
day = date.today() - timedelta(days=1)
rng = f"{ROOT}...@{day:%Y/%m/%d},@{date.today():%Y/%m/%d}"

p4 = P4()
p4.exception_level = 1
by_module = defaultdict(list)
with p4.connect():
    for c in p4.run_changes("-s", "submitted", "-l", rng):
        d = p4.run_describe("-s", c["change"])[0]
        mods = {f[len(ROOT):].split("/")[0] for f in d.get("depotFile", []) if f.startswith(ROOT)}
        for m in mods:
            by_module[m].append((c["change"], c["user"], c["desc"].splitlines()[0]))

print(f"== {day} RTL 修改摘要 ==")
for m in sorted(by_module):
    print(f"[{m}] {len(by_module[m])} 個 CL")
    for cl, user, desc in by_module[m]:
        print(f"   {cl:>7} {user:<10} {desc}")

with open(f"rtl_changes_{day:%Y%m%d}.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh)                # 同時存一份 CSV
    w.writerow(["module", "change", "user", "desc"])
    for m, rows in by_module.items():
        for r in rows:
            w.writerow([m, *r])`, 'py'],
    ['release 待整合與多人開啟檢查', String.raw`from P4 import P4
from collections import Counter

p4 = P4()
p4.exception_level = 1
with p4.connect():
    todo = p4.run_interchanges("-l", "//depot/aes/main/...", "//depot/aes/rel_1.2/...")
    fixes = [c for c in todo if "[fix]" in c["desc"].lower() or "bug" in c["desc"].lower()]
    print(f"main 上還沒進 rel_1.2 的 CL：{len(todo)} 個，其中疑似 bug fix {len(fixes)} 個")
    for c in fixes:
        print(f"  {c['change']} {c['user']}: {c['desc'].splitlines()[0]}")

    opened = p4.run_opened("-a", "//depot/aes/...")
    cnt = Counter(o["depotFile"] for o in opened)
    for f, n in cnt.items():
        if n > 1:
            who = [o["user"] for o in opened if o["depotFile"] == f]
            print(f"多人同時開啟：{f} → {', '.join(who)}")`, 'py']
  ]);

  T('auto', 'presubmit', '送出前檢查：本機 pre-submit 腳本與伺服器 trigger', String.raw`
= 在送出前自動檢查常見錯誤：RTL 有沒有遺留 «$display» 除錯碼、有沒有 tab、lint 是否通過、描述是否有 bug 編號。可以做在**兩個地方**：自己的本機腳本（立刻可用），或伺服器的 **trigger**（全公司強制，需管理者設定）。

## 本機 pre-submit 腳本
- 對 pending CL 中的檔案逐一檢查；全部通過才執行 «p4 submit -c CL»。
- 可以搭配 P4V 的 **Custom Tools**，在 CL 上按右鍵就執行（見實戰技巧單元）。

## 伺服器 trigger（了解即可）
| trigger 類型 | 時機 | 用途 |
| change-submit | 送出前，檔案內容還沒傳上去 | 檢查描述格式、使用者權限 |
| change-content | 送出前，可讀取檔案內容 | lint、檢查禁止的字串 |
| change-commit | 送出後 | 通知 CI、更新 bug tracker |
| shelve-submit / shelve-commit | shelve 前 / 後 | 觸發 pre-submit CI |

- trigger 腳本回傳非 0 就會拒絕送出，並把腳本輸出顯示給使用者。
- 在 trigger 中用 «p4 print //...@=%change%» 讀取正在送出的檔案內容。
`, [
    ['本機 pre-submit 檢查', String.raw`#!/usr/bin/env python3
"""用法：presubmit.py <CL> [--submit]"""
import re, sys
from P4 import P4

RULES = [
    (re.compile(r"^\s*\$display"), "遺留 $display 除錯碼"),
    (re.compile(r"\t"), "含有 tab"),
    (re.compile(r"\s+$"), "行尾空白"),
    (re.compile(r"//\s*synopsys translate_off"), "請改用 ifdef SYNTHESIS"),
]
cl = sys.argv[1]
p4 = P4()
p4.exception_level = 1
errors = 0
with p4.connect():
    desc = p4.run_describe("-s", cl)[0]["desc"]
    if not re.search(r"\b[A-Z]+-\d+\b", desc):
        print("描述中沒有 bug / ticket 編號（例如 AES-123）"); errors += 1
    for o in p4.run_opened("-c", cl):
        if o["action"] in ("delete", "move/delete") or not o["depotFile"].endswith((".v", ".sv")):
            continue
        local = p4.run_where(o["depotFile"])[0]["path"]
        with open(local, encoding="utf-8", errors="replace") as fh:
            for n, line in enumerate(fh, 1):
                for rx, msg in RULES:
                    if rx.search(line.rstrip("\n")):
                        print(f"{o['depotFile']}:{n}: {msg}"); errors += 1
    if errors:
        sys.exit(f"{errors} 個問題，未送出")
    print("檢查通過")
    if "--submit" in sys.argv:
        print(p4.run_submit("-c", cl)[-1])`, 'py'],
    ['伺服器 trigger 表（管理者設定）', String.raw`# p4 triggers 的設定內容（需要 super 權限）
Triggers:
    desc_check  change-submit  //depot/...      "python3 /p4/triggers/desc_check.py %changelist% %user%"
    rtl_lint    change-content //depot/.../*.sv "python3 /p4/triggers/rtl_lint.py %changelist%"
    ci_notify   change-commit  //depot/soc/...  "python3 /p4/triggers/notify_ci.py %changelist%"`, 'txt']
  ]);

  T('auto', 'shell', 'csh 一行解：alias、腳本與實用組合', String.raw`
= 不是所有事情都需要 Python。把常用組合寫成 **csh alias**（放在 ~/.cshrc）或小腳本，或用 p4 內建的 **aliases**（較新版本支援，設定檔 ~/.p4aliases），每天可以省下很多時間。

## 我最常用的組合
| 需求 | 做法 |
| 我開了哪些檔案（按 CL 分組） | «p4 -F "%change% %depotFile%" opened | sort» |
| 我所有 pending CL | «p4 changes -s pending -u $USER» |
| 清掉「開了但沒改」的檔案 | «p4 revert -a» |
| 只 sync 我有開檔的目錄 | «p4 sync §p4 -F %depotFile% opened | xargs -n1 dirname | sort -u | sed 's#$#/...#'§» |
| 看某檔案最近 3 次修改的 diff | «p4last 檔案 3»（下方的 csh 腳本） |
| depot 某目錄佔多少空間 | «p4 sizes -s //depot/soc/gds/...» |

## csh alias 的寫法重點
- 參數：«\!*» 是全部參數、«\!:1» 是第 1 個、«\!:2» 是第 2 個；沒有寫 «\!*» 時參數會自動接在最後面。
- alias 內容用單引號包起來，裡面要再放單引號時寫成 «'"'"'»（結束單引號、用雙引號包一個單引號、再開始單引號）。
- 多個指令用分號 «;» 或 «&&» 串接；需要迴圈或判斷時寫成 csh 腳本放到 ~/bin（第一行 «#!/bin/csh -f»，«-f» 不讀 .cshrc，啟動較快也較乾淨）。
- 改完 ~/.cshrc 用 «source ~/.cshrc» 生效；«alias» 列出全部、«unalias 名稱» 移除。

## p4 aliases
- 檔案位置：«~/.p4aliases»（Windows 在 %USERPROFILE%），可以用 P4ALIASES 指定。
- 語法：«別名 = 指令»，可以用 «$(參數名)» 接參數、用 «&&» 串接多個指令。
- 和 csh alias 的差別：在 P4V 以外任何呼叫 p4 的地方都能用，而且能處理 p4 的參數。
`, [
    ['~/.cshrc 中的 p4 alias', String.raw`# ---- ~/.cshrc ----（\!* 代表全部參數，\!:1 代表第 1 個參數）

# 我開了哪些檔案（依 CL 排序）
alias p4o 'p4 -F "%change% %action% %depotFile%" opened \!* | sort'

# 我的 pending 與 shelved CL
alias p4mine 'p4 changes -s pending -u $USER -l; p4 changes -s shelved -u $USER -m 10'

# 建立新 CL 並印出編號：newcl "說明"
alias newcl 'p4 --field "Description=\!*" change -o | p4 change -i | awk '"'"'{print $2}'"'"''

# 送出前看 CL 的完整 diff：p4review 81300
alias p4review 'p4 opened -c \!:1 | sed "s/#.*//" | p4 -x - diff -du'

# 進入某個 workspace 並顯示目前 client：ws aes_main
alias ws 'cd ~/ws/\!:1 && p4 -F "client: %clientName%" info'


# ---- ~/bin/p4last（csh 腳本，chmod +x）：p4last rtl/aes_core.v 3 ----
#!/bin/csh -f
if ($#argv < 1) then
    echo "用法：p4last 檔案 [次數]"
    exit 1
endif
set n = 3
if ($#argv >= 2) set n = $2
foreach cl (§p4 -F %change% changes -m $n $1§)
    echo "===== CL $cl ====="
    p4 describe -du $cl | sed -n '/^Differences/,$p'
end`, 'csh'],
    ['~/.p4aliases', String.raw`# 用法：p4 recent //depot/aes/...
recent = changes -m 10 -l $(path)

# 用法：p4 mine darren
mine = changes -s pending -u $(user)

# 用法：p4 cl-files 81300
cl-files = describe -s $(cl)

# 先 shelve 再 revert（類似 git stash）：p4 stash 81300
stash = shelve -c $(cl) && revert -c $(cl) //...`, 'txt']
  ]);

  // ---------------- 實戰技巧 ----------------
  T('tips', 'p4v', 'P4V 進階功能：Time-lapse、Revision Graph、Custom Tools', String.raw`
= 很多人只用 P4V 的 checkout 和 submit，其實它有幾個**命令列很難取代的視覺化工具**，搭配 **Custom Tools** 還能把自己的腳本變成右鍵選單。

## 一定要會的四個視窗
| 功能 | 開啟方式 | 用途 |
| Time-lapse View | 檔案右鍵 → Time-lapse View | **拖動時間軸看每一行在每個版本的樣子**，比 annotate 直覺，可以切換依版本 / CL / 日期 |
| Revision Graph | 檔案右鍵 → Revision Graph | 看檔案在各分支之間的整合關係，找出修改從哪裡來、還沒到哪裡去 |
| Folder Diff | 資料夾右鍵 → Diff Against… | 比對兩個目錄、兩個 label、兩個 CL 之間的差異 |
| Stream Graph | View → Stream Graph | 看 stream 關係，並直接 merge / copy |

## 其他實用設定
- **Preferences → Diff / Merge**：指定外部比對工具（例如 Beyond Compare、meld），和命令列的 P4DIFF 分開設定。
- **Workspace 樹勾選「Hide files not in depot」** 相反的「Show files not in depot」：找出忘了 add 的新檔。
- **Bookmarks**：把常去的 depot 路徑加入書籤。
- **Search → Find File**：依檔名、修改者、日期在 depot 中搜尋。
- **拖拉**：把檔案從一個 pending CL 拖到另一個 = reopen；從 depot 樹拖一個分支到另一個 = integrate。

## Custom Tools：把腳本放進右鍵選單
1. Tools → Manage Tools → Custom Tools → New Tool。
2. Application 填腳本或 python 的路徑，Arguments 用 P4V 提供的變數帶入「選取的檔案 / changelist」等資訊（設定視窗旁有變數清單可以選）。
3. 勾選「Add to applicable context menus」，之後在檔案或 CL 上按右鍵就能執行，例如上一單元的 pre-submit 檢查、對選取檔案跑 lint。
4. 可以 Export / Import 工具設定，和團隊共享。
`, []);

  T('tips', 'ic', 'IC 專案的 Perforce 實務：大檔案、鎖定、typemap 與效能', String.raw`
= IC 專案和一般軟體最大的差別是**大量不能合併的大型二進位檔**（GDS、OASIS、lib/db、LEF、spef、波形）。設定好**檔案類型與鎖定**，才不會發生兩個人同時改 GDS、最後一個人的工作白做的慘劇。

## 檔案類型（filetype）修飾字
| 修飾字 | 意義 | 用途 |
| +l | **獨占鎖定**：同時只有一人能 checkout | GDS、db、Excel 規格書等無法合併的檔案 |
| +x | 可執行 | 腳本 |
| +w | 本機永遠可寫 | 工具會自動改寫的檔案（少用） |
| +S / +S10 | 伺服器只保留最新 1 / 10 個版本 | 很大但舊版沒用的產出（例如每日 netlist） |
| +C | 每個版本完整儲存（不存 delta） | 大型二進位檔，加快存取 |
| +k | 展開 RCS 關鍵字（$Id$ 等） | 想在檔案中自動帶版本資訊 |

## typemap：讓新增的檔案自動套用類型
- «p4 typemap»（管理者設定）依副檔名指定預設 filetype，例如 «binary+l //....gds»。
- 個人也可以在 add 時指定：«p4 add -t binary+l chip.gds»；已存在的檔案用 «p4 edit -t binary+l»。

## 效能與空間
- **平行 sync**：«p4 sync --parallel=threads=8»（伺服器需允許），大量檔案時快很多。
- «p4 sync -q»：不印每個檔案，大量 sync 時減少輸出時間。
- **縮小 workspace View**（排除 pnr、gds、模擬輸出），比任何 sync 參數都有效。
- «p4 sizes -s -h //depot/soc/...»：看哪個目錄最佔空間。
- **模擬輸出、log、波形不要放進 depot**；需要保存的 regression 結果放專門的儲存空間，只把摘要或 coverage 報告放進來。

## 和 EDA 流程整合
- Filelist（.f）用相對於 workspace 的路徑，搭配環境變數（例如 $PROJ_ROOT），不同人的 client root 不同也能跑。
- Regression / CI 用專門的 client 與 «p4 sync //...@CL» 固定版本，結果報告中記錄 CL 編號，才能重現。
- Tapeout / release 時記錄 CL 或 label，並把 CL 編號寫進版本暫存器（見 Label 單元）。
`, [
    ['大檔案與鎖定', String.raw`# 新增 GDS 時直接設成二進位 + 獨占鎖定
p4 add -t binary+l pnr/aes_top.gds

# 已存在的檔案改類型（下次送出生效）
p4 edit -t binary+l pnr/aes_top.oas

# 誰鎖住了這個檔案？
p4 opened -a //depot/soc/pnr/aes_top.gds

# 手動鎖定 / 解除（對文字檔也可以，避免別人同時改）
p4 lock   rtl/aes_regfile.sv
p4 unlock rtl/aes_regfile.sv

# typemap 範例（管理者設定：p4 typemap）
#   binary+l   //....gds
#   binary+l   //....oas
#   binary+lS5 //....db
#   text+x     //....sh

# 平行 sync 與安靜模式
p4 sync -q --parallel=threads=8 //depot/soc/...

# 哪個目錄最佔空間（含 * 的路徑在 csh 一定要加引號）
p4 sizes -s -h '//depot/soc/*/...'`, 'csh']
  ]);

  T('tips', 'git', '從 Git 角度理解 Perforce：觀念對照與 git-p4', String.raw`
= 如果你同時用 Git，最常卡住的地方是**觀念不同**而不是指令。這張表把「我在 Git 會怎麼做」對應到 Perforce。

## 操作對照
| 在 Git 想做的事 | Perforce 的做法 |
| git status | p4 opened、p4 status |
| git diff / git diff HEAD~3 | p4 diff -du / p4 diff2 file#head file#head-3（或 p4 describe） |
| git log -p file | p4 filelog file + p4 describe -du CL |
| git blame | p4 annotate -c -u -I |
| git stash / stash pop | p4 shelve + p4 revert / p4 unshelve |
| git checkout <commit> | p4 sync //...@CL |
| git revert <commit> | p4 undo //...@=CL |
| git cherry-pick | p4 integrate //src/...@=CL //dst/... |
| git branch / switch | p4 stream（建立）/ p4 client -s -S stream（切換） |
| git merge main（更新分支） | p4 merge -S //proj/dev -r（merge down） |
| git push 到 main | p4 copy -S //proj/dev（copy up）+ submit |
| git tag | p4 tag -l label //...@CL |
| git rebase / 改寫歷史 | **沒有**：送出的 CL 不能改寫 |
| PR / MR | shelve + Swarm review |

## 觀念差異
- **伺服器是唯一真相**：pending CL、shelf、have list 都在伺服器上，離線能做的事很少。
- **CL 編號全域遞增**：一個數字就代表整個 depot 的一個時間點，比 commit hash 直覺。
- **檔案級鎖定**：二進位檔可以鎖定，Git 做不到（LFS lock 是外掛）。
- **不能改寫歷史**：送出後要修正只能再送一個 CL。

## git-p4
- «git p4 clone //depot/proj/...@all» 把 Perforce 歷史轉成本機 git repo。
- «git p4 sync» / «git p4 rebase» 取得新的 CL、«git p4 submit» 把本機 commit 一個一個送成 CL。
- 適合個人想用 git 的 branch 與 rebase 習慣工作；大型二進位檔多的 depot 不建議。
`, [
    ['git-p4 基本流程', String.raw`# 把 depot 某路徑的完整歷史轉成 git repo
git p4 clone //depot/aes/main/rtl@all aes_rtl
cd aes_rtl

# 在本機用 git 的方式工作（新分支、多次 commit）
git switch -c feature/gcm

# 取得 Perforce 上的新 CL 並 rebase
git p4 rebase

# 把每個 git commit 送成一個 Perforce CL
git p4 submit`, 'csh']
  ]);

  T('tips', 'cheat', '指令速查（可搜尋）', String.raw`
= 把本頁提到的指令整理成一張可搜尋的速查表。輸入關鍵字（例如 shelve、回退、誰改、鎖定、stream）即可篩選。
`, [], 'cheat');

  // 速查表資料：[指令, 說明, 分類]
  P4.CHEAT = [
    ['p4 info', '目前連線的伺服器、user、client', '基本'],
    ['p4 set', '查看 / 設定環境變數，顯示每個值的來源', '基本'],
    ['p4 sync -n //...', '預覽 sync 會更新哪些檔案', '同步'],
    ['p4 sync //...@CL', '整個 workspace 回到某個 CL 的狀態', '同步 回退'],
    ['p4 sync -q --parallel=threads=8', '安靜模式 + 平行 sync', '同步 效能'],
    ['p4 sync -k / p4 flush', '只更新 have list，不傳檔案', '同步'],
    ['p4 sync file#none', '從本機移除檔案（不影響伺服器）', '同步'],
    ['p4 changes -m1 //...#have', '我的 workspace 同步到哪個 CL', '同步 考古'],
    ['p4 edit -c CL file', '在指定 CL 中 checkout', 'CL'],
    ['p4 edit -t binary+l file', 'checkout 並改檔案類型（二進位 + 獨占鎖）', '鎖定 大檔案'],
    ['p4 reopen -c CL file', '把開啟中的檔案搬到另一個 CL', 'CL'],
    ['p4 --field "Description=..." change -o | p4 change -i', '建立新 pending CL', 'CL 自動化'],
    ['p4 change -d CL', '刪除空的 pending CL', 'CL'],
    ['p4 opened -c CL / -a', '某個 CL 開了哪些檔案 / 所有人開啟的檔案', 'CL 鎖定'],
    ['p4 revert -a', 'revert 開啟但沒有修改的檔案', 'CL'],
    ['p4 diff -du', '看所有開啟檔案的 unified diff', 'diff'],
    ['p4 diff -se //...', '找出沒 p4 edit 就被修改的檔案', 'diff 不同步'],
    ['p4 diff -sr', '開啟中但內容沒變的檔案', 'diff'],
    ['p4 diff2 -q A B', '只列出兩個版本之間不同的檔案', 'diff 考古'],
    ['p4 describe -du CL', '看 CL 的描述與完整 diff', '考古'],
    ['p4 describe -S -du CL', '看 shelved CL 的內容（review）', 'shelve review'],
    ['p4 filelog -l -i file', '檔案歷史，跟隨分支來源', '考古 誰改'],
    ['p4 annotate -c -u -I file', '逐行追溯：哪個 CL、誰、何時（blame）', '考古 誰改'],
    ['p4 grep -n -e regex //path/...', '在伺服器端搜尋檔案內容', '考古 搜尋'],
    ['p4 print -q file#N', '印出檔案某一版的內容', '考古'],
    ['p4 -ztag cmd', 'tagged 輸出，查欄位名稱', '格式 自動化'],
    ['p4 -F "%change% %user%" changes', '自訂輸出格式', '格式 自動化'],
    ['p4 -ztag -Mj cmd', 'JSON 輸出（搭配 jq）', '格式 自動化'],
    ['p4 -x file cmd', '從檔案 / stdin 讀取參數做批次操作', '自動化'],
    ['p4 shelve -c CL', 'shelve 到伺服器', 'shelve'],
    ['p4 shelve -r -c CL', '用本機內容取代 shelf（更新 review）', 'shelve review'],
    ['p4 shelve -d -c CL', '刪除 shelf', 'shelve'],
    ['p4 unshelve -s CL [-c 目標CL]', '把 shelf 拿到本機', 'shelve'],
    ['p4 unshelve -s CL -S //stream', '跨 stream unshelve', 'shelve stream'],
    ['p4 submit -e CL', '直接送出 shelf', 'shelve 送出'],
    ['p4 status', '預覽本機與伺服器的差異', '不同步'],
    ['p4 reconcile [-e|-a|-d]', '自動開啟修改 / 新增 / 刪除的檔案', '不同步'],
    ['p4 clean -n', '預覽：讓本機回到 have 版本', '不同步 回退'],
    ['p4 undo //...@=CL', '回退某個 CL（產生反向修改）', '回退'],
    ['p4 copy //src@CL //dst', '讓目標完全等於來源（還原目錄）', '回退 分支'],
    ['p4 istat //stream', 'stream 與父 stream 的 merge / copy 狀態', 'stream'],
    ['p4 merge -S //stream -r', 'merge down：父 stream 的更新帶進來', 'stream 合併'],
    ['p4 copy -S //stream', 'copy up：把 stream 複製回父 stream', 'stream'],
    ['p4 client -s -S //stream', 'workspace 切換到另一個 stream', 'stream'],
    ['p4 interchanges -l src dst', '還沒整合過去的 CL', '分支 合併'],
    ['p4 integrate //src/...@=CL //dst/...', 'cherry-pick 單一 CL', '分支 合併'],
    ['p4 resolve -as / -am / -at / -ay', '安全自動 / 自動合併 / 用來源 / 保留目標', '合併 衝突'],
    ['p4 resolve -n', '還有哪些檔案需要 resolve', '合併 衝突'],
    ['p4 tag -l LABEL //...@CL', '建立 / 更新 label', 'label'],
    ['p4 client -t 範本 新名稱', '用別人的 client 當範本建立', 'workspace'],
    ['p4 where path', 'depot 路徑與本機路徑互查', 'workspace'],
    ['p4 lock / p4 unlock', '鎖定 / 解鎖開啟中的檔案', '鎖定'],
    ['p4 sizes -s -h //path/...', '目錄佔用空間', '效能 大檔案'],
    ['p4 login -s / -a', 'ticket 狀態 / 所有主機可用的 ticket', '基本'],
    ['git p4 clone //depot/x/...@all', '把 Perforce 歷史轉成 git repo', 'git'],
  ];
})();
// ================= Perforce P4 進階：介面 =================
(() => {
  const root = document.getElementById('p4Root');
  if (!root || !window.P4L || !P4L.TOPICS) return;
  const T = P4L.TOPICS;
  const SECS = [['base', '基礎速覽'], ['adv', '進階指令'], ['branch', '分支與合併'], ['auto', '自動化與 Python'], ['tips', '實戰技巧']];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $q = id => document.getElementById(id);

  // ---------- 簡易標記 ----------
  const BT = s => String(s).replace(/§/g, '\x60');   // § 代表反引號（原始內容不能直接放反引號）
  const inline = s => esc(BT(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/«(.+?)»/g, '<code>$1</code>');
  function md(src) {
    const L = String(src).replace(/^\n+|\s+$/g, '').split('\n'), out = []; let i = 0;
    const take = re => { const a = []; while (i < L.length && re.test(L[i])) a.push(L[i++].replace(re, '')); return a; };
    while (i < L.length) {
      const s = L[i];
      if (!s.trim()) { i++; continue; }
      if (/^## /.test(s)) { out.push('<h3>' + inline(s.slice(3)) + '</h3>'); i++; continue; }
      if (/^= /.test(s)) { out.push('<div class="p4-one">' + take(/^= /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^> /.test(s)) { out.push('<div class="p4-tip">' + take(/^> /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^! /.test(s)) { out.push('<div class="p4-warn">' + take(/^! /).map(inline).join('<br>') + '</div>'); continue; }
      if (/^\s*- /.test(s)) { out.push('<ul>' + take(/^\s*- /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>'); continue; }
      if (/^\d+\. /.test(s)) { out.push('<ol>' + take(/^\d+\. /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ol>'); continue; }
      if (/^\|/.test(s)) {
        // 以「 | 」分欄，但 «...» 內的 | 不分欄
        const split = r => { const cells = []; let cur = '', inCode = false; const t = r.replace(/^\|\s?|\s?\|\s*$/g, ''); for (let k = 0; k < t.length; k++) { const ch = t[k]; if (ch === '«') inCode = true; if (ch === '»') inCode = false; if (!inCode && t.startsWith(' | ', k)) { cells.push(cur); cur = ''; k += 2; continue; } cur += ch; } cells.push(cur); return cells.map(c => c.trim()); };
        const rows = take(/^(?=\|)/).map(split);
        out.push('<div class="p4-tblw"><table class="p4-t"><tr>' + rows[0].map(c => '<th>' + inline(c) + '</th>').join('') + '</tr>' + rows.slice(1).map(r => '<tr>' + r.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</table></div>'); continue;
      }
      const p = []; while (i < L.length && L[i].trim() && !/^(## |= |> |! |\s*- |\d+\. |\|)/.test(L[i])) p.push(L[i++]);
      out.push('<p>' + p.map(inline).join('<br>') + '</p>');
    }
    return out.join('');
  }

  // ---------- 程式碼上色（sh / py） ----------
  const PYKW = new Set('False None True and as assert break class continue def del elif else except finally for from global if import in is lambda not or pass raise return try while with yield'.split(' '));
  const SHKW = new Set('if then else endif foreach end while set setenv unsetenv alias unalias source echo printf cd exit'.split(' '));
  function hl(code, lang) {
    code = BT(code);
    if (lang === 'txt') return esc(code);
    const sh = lang === 'csh' || lang === 'sh';
    const re = lang === 'py'
      ? /(#[^\n]*)|("""[\s\S]*?"""|[rfb]?"(?:\\.|[^"\\\n])*"|[rfb]?'(?:\\.|[^'\\\n])*')|(\b\d+\b)|([A-Za-z_]\w*)/g
      : /(#[^\n]*)|("(?:\\.|[^"\\])*"|'[^']*'|\x60[^\x60\n]*\x60)|(\$#?[A-Za-z_]\w*|\$\d|\\!\*|\\!:\d)|(\bp4\b|\bgit\b|[A-Za-z_][\w-]*)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index)); last = re.lastIndex;
      const t = esc(m[0]);
      if (sh && m[1] && m.index > 0 && !/\s/.test(code[m.index - 1])) { out += t; continue; }   // a#b 不是註解
      if (m[1]) out += '<i class="hc">' + t + '</i>';
      else if (m[2]) out += '<i class="hs">' + t + '</i>';
      else if (m[3]) out += '<i class="' + (lang === 'py' ? 'hn' : 'hv') + '">' + t + '</i>';
      else if (lang === 'py' ? PYKW.has(m[4]) : SHKW.has(m[4]) && /(^|\n|;\s*|\(\s*|&&\s*)\s*$/.test(code.slice(0, m.index))) out += '<i class="hk">' + t + '</i>';
      else if (m[4] === 'p4' || m[4] === 'git') out += '<i class="hp">' + t + '</i>';
      else out += t;
    }
    return out + esc(code.slice(last));
  }
  function codeBox(title, code, lang) {
    const w = document.createElement('div'); w.className = 'p4-cb';
    w.innerHTML = `<div class="p4-cbh"><span>${esc(title)}</span><span class="p4-lang">${{ sh: 'shell', csh: 'csh', py: 'Python', txt: '文字' }[lang] || ''}</span><span style="flex:1"></span><button type="button" class="b sm">複製</button></div><pre class="p4-code">${hl(code, lang)}</pre>`;
    const b = w.querySelector('button');
    b.addEventListener('click', () => {
      const done = () => { b.textContent = '已複製'; setTimeout(() => (b.textContent = '複製'), 1200); };
      if (navigator.clipboard) navigator.clipboard.writeText(BT(code)).then(done, () => {});
      else { const ta = document.createElement('textarea'); ta.value = BT(code); document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); }
    });
    return w;
  }

  // ---------- 互動：版本指定產生器 ----------
  function specDemo(el) {
    const KINDS = [
      ['head', '最新版（#head）'], ['rev', '檔案第 N 版（#N）'], ['have', '我本機的版本（#have）'], ['cl', 'CL 送出當下（@CL）'], ['only', '只有該 CL 改的（@=CL）'],
      ['label', 'Label（@label）'], ['date', '日期（@yyyy/mm/dd）'], ['clr', 'CL 範圍（@A,@B）'], ['dater', '日期到現在（@日期,@now）']];
    el.innerHTML = `<div class="p4-row"><label>路徑 <input id="spP" value="//depot/aes/..." style="width:16em"></label>
<label>指定方式 <select id="spK">${KINDS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
<label id="spAl">值 <input id="spA" value="81234" style="width:9em"></label><label id="spBl">到 <input id="spB" value="81500" style="width:9em"></label></div><div id="spO"></div>`;
    const up = () => {
      const p = $q('spP').value.trim() || '//depot/...', k = $q('spK').value, a = $q('spA').value.trim(), b = $q('spB').value.trim();
      const single = !/\.\.\.|\*/.test(p);
      const need = { rev: '版本號', cl: 'CL 編號', only: 'CL 編號', label: 'label 名稱', date: '日期 2026/12/01', clr: '起始 CL', dater: '起始日期' }[k];
      $q('spAl').hidden = !need; $q('spBl').hidden = k !== 'clr';
      if (need) $q('spA').placeholder = need;
      const spec = { head: '#head', rev: '#' + a, have: '#have', cl: '@' + a, only: '@=' + a, label: '@' + a, date: '@' + a, clr: '@' + a + ',@' + b, dater: '@' + a + ',@now' }[k];
      const f = p + spec, isRange = k === 'clr' || k === 'dater';
      const cmds = [];
      if (isRange) {
        cmds.push([`p4 changes -l ${f}`, '這段範圍內有哪些 CL（含描述）']);
        cmds.push([`p4 files ${f}`, '範圍內有被修改的檔案（各自的最新版）']);
        if (k === 'clr') cmds.push([`p4 diff2 -q ${p}@${a} ${p}@${b}`, '兩個 CL 之間哪些檔案不同']);
      } else {
        cmds.push([`p4 files ${f}`, '列出對應的檔案與版本']);
        if (k !== 'only') cmds.push([`p4 sync ${f}`, '本機更新 / 回到這個版本']);
        if (single) cmds.push([`p4 print -q ${f}`, '印出這一版的內容（不必 sync）']);
        if (k === 'only') cmds.push([`p4 describe -s ${a}`, '看 CL 的描述與檔案清單'], [`p4 undo ${f}`, '回退這個 CL']);
        if (k === 'have') cmds.push([`p4 changes -m1 ${p}#have`, '本機同步到哪個 CL']);
        if (k !== 'head' && k !== 'have' && k !== 'only') cmds.push([`p4 diff2 -q ${f} ${p}#head`, '和最新版比較，哪些檔案不同']);
      }
      $q('spO').innerHTML = `<div class="p4-spec"><code>${esc(f)}</code></div><div class="p4-tblw"><table class="p4-t"><tr><th>指令</th><th>用途</th></tr>${cmds.map(([c, d]) => `<tr><td><code class="p4-copy" title="點一下複製">${esc(c)}</code></td><td>${d}</td></tr>`).join('')}</table></div><p class="p4-st">點一下指令即可複製。</p>`;
    };
    el.addEventListener('input', up); el.addEventListener('change', up);
    el.addEventListener('click', e => { const c = e.target.closest('.p4-copy'); if (c && navigator.clipboard) navigator.clipboard.writeText(c.textContent).then(() => { c.classList.add('ok'); setTimeout(() => c.classList.remove('ok'), 800); }, () => {}); });
    up();
  }

  // ---------- 互動：指令速查 ----------
  function cheatDemo(el) {
    const tags = [...new Set(P4L.CHEAT.flatMap(r => r[2].split(' ')))];
    el.innerHTML = `<div class="p4-row"><input id="chQ" type="search" placeholder="搜尋指令或用途，例如 shelve、回退、誰改" style="flex:1;min-width:200px"><span class="p4-st" id="chN"></span></div>
<div class="p4-tags" id="chT">${['全部', ...tags].map((t, i) => `<button type="button" class="b sm${i ? '' : ' pri'}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div><div id="chO"></div>`;
    let tag = '全部';
    const up = () => {
      const q = $q('chQ').value.trim().toLowerCase();
      const rows = P4L.CHEAT.filter(r => (tag === '全部' || r[2].split(' ').includes(tag)) && (!q || (r[0] + ' ' + r[1] + ' ' + r[2]).toLowerCase().includes(q)));
      $q('chN').textContent = `${rows.length} / ${P4L.CHEAT.length} 筆`;
      $q('chO').innerHTML = rows.length ? `<div class="p4-tblw"><table class="p4-t"><tr><th>指令</th><th>說明</th><th>分類</th></tr>${rows.map(r => `<tr><td><code class="p4-copy" title="點一下複製">${esc(r[0])}</code></td><td>${esc(r[1])}</td><td class="p4-st">${esc(r[2])}</td></tr>`).join('')}</table></div>` : '<p class="p4-st">沒有符合的指令</p>';
    };
    $q('chQ').addEventListener('input', up);
    $q('chT').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (!b) return; tag = b.dataset.t; $q('chT').querySelectorAll('button').forEach(x => x.classList.toggle('pri', x === b)); up(); });
    el.addEventListener('click', e => { const c = e.target.closest('.p4-copy'); if (c && navigator.clipboard) navigator.clipboard.writeText(c.textContent).then(() => { c.classList.add('ok'); setTimeout(() => c.classList.remove('ok'), 800); }, () => {}); });
    up();
  }
  const DEMOS = { spec: specDemo, cheat: cheatDemo };

  // ---------- 樣式 ----------
  const css = document.createElement('style');
  css.textContent = `
#p4Root { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 900px) { #p4Root { grid-template-columns: minmax(0, 1fr); } .p4-side { display: none !important; } }
.p4-side { position: sticky; top: 12px; max-height: calc(100vh - 24px); overflow-y: auto; padding: 8px !important; gap: 2px !important; }
.p4-side input { margin: 2px 2px 4px; }
.p4-side h4 { margin: 10px 6px 4px; font: 600 0.72rem var(--sans); color: var(--muted); }
.p4-side button { display: block; width: 100%; text-align: left; background: none; border: 0; border-radius: 6px; padding: 6px 8px; font: 0.85rem/1.35 var(--sans); color: var(--fg); cursor: pointer; }
.p4-side button:hover { background: var(--well); }
.p4-side button[aria-current="true"] { background: var(--accent); color: var(--accent-ink); }
.p4-side button[hidden] { display: none; }
.p4-pick { display: none; } @media (max-width: 900px) { .p4-pick { display: block; width: 100%; } }
.p4-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.p4-body { font-size: 0.95rem; line-height: 1.8; gap: 6px !important; }
#p4Root .p4-body h2 { margin: 0; font: 600 1.25rem/1.4 var(--sans); text-transform: none; letter-spacing: 0; color: var(--fg); } .p4-body .sec { font: 0.75rem var(--sans); color: var(--muted); }
.p4-body h3 { margin: 14px 0 2px; font: 600 1.02rem var(--sans); }
.p4-body p { margin: 0 0 8px; } .p4-body ul, .p4-body ol { margin: 0 0 8px; padding-left: 1.4em; }
.p4-body code, .p4-demo code { font: 0.86em var(--mono); background: var(--well); border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; overflow-wrap: anywhere; }
.p4-one { background: var(--well); border: 1px solid var(--line); border-left: 4px solid var(--accent); border-radius: 6px; padding: 10px 14px; margin: 4px 0 10px; }
.p4-tip, .p4-warn { border-radius: 6px; padding: 8px 12px; margin: 8px 0; font-size: 0.9rem; }
.p4-tip { background: var(--ok-bg); border-left: 3px solid var(--ok); } .p4-warn { background: var(--err-bg); border-left: 3px solid var(--err); }
.p4-tblw { overflow-x: auto; margin: 6px 0 10px; }
table.p4-t { border-collapse: collapse; font-size: 0.86rem; min-width: 100%; }
table.p4-t th, table.p4-t td { border: 1px solid var(--line); padding: 4px 8px; text-align: left; vertical-align: top; }
table.p4-t th { background: var(--well); font-weight: 600; white-space: nowrap; }
.p4-sech { margin: 0; font: 600 1rem var(--sans); }
.p4-cb { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.p4-cbh { display: flex; gap: 8px; align-items: center; padding: 6px 8px; background: var(--well); border-bottom: 1px solid var(--line); font: 600 0.85rem var(--sans); }
.p4-lang { font: 0.72rem var(--mono); color: var(--muted); border: 1px solid var(--line); border-radius: 4px; padding: 0 5px; }
.p4-code { margin: 0; padding: 10px 12px; font: 0.82rem/1.55 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; color: var(--fg); background: var(--panel); }
.p4-code i { font-style: normal; } .p4-code i.hc { color: var(--muted); font-style: italic; } .p4-code i.hs { color: #2f8a3c; } .p4-code i.hk { color: #c0408f; font-weight: 600; }
.p4-code i.hn { color: #b5651d; } .p4-code i.hv { color: #b5651d; } .p4-code i.hp { color: #2a6fc9; font-weight: 600; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .p4-code i.hs { color: #7fd38a; } :root:not([data-theme="light"]) .p4-code i.hk { color: #f07ac0; } :root:not([data-theme="light"]) .p4-code i.hn, :root:not([data-theme="light"]) .p4-code i.hv { color: #f0a868; } :root:not([data-theme="light"]) .p4-code i.hp { color: #79b0ff; } }
:root[data-theme="dark"] .p4-code i.hs { color: #7fd38a; } :root[data-theme="dark"] .p4-code i.hk { color: #f07ac0; } :root[data-theme="dark"] .p4-code i.hn, :root[data-theme="dark"] .p4-code i.hv { color: #f0a868; } :root[data-theme="dark"] .p4-code i.hp { color: #79b0ff; }
.p4-demo { gap: 10px !important; }
.p4-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } .p4-row label { display: flex; gap: 6px; align-items: center; font-size: 0.88rem; } .p4-row label[hidden] { display: none; }
.p4-row input { max-width: 100%; }
.p4-st { margin: 0; font-size: 0.84rem; color: var(--muted); }
.p4-spec { font-size: 1.05rem; margin: 4px 0; } .p4-spec code { font-size: 1.05rem !important; padding: 2px 8px !important; }
.p4-tags { display: flex; flex-wrap: wrap; gap: 4px; }
code.p4-copy { cursor: pointer; } code.p4-copy:hover { border-color: var(--accent); } code.p4-copy.ok { background: var(--ok-bg); border-color: var(--ok); }
`;
  document.head.appendChild(css);

  // ---------- 版面 ----------
  root.innerHTML = `<div class="card p4-side" id="p4Side"><input type="search" id="p4Find" placeholder="搜尋內容…" aria-label="搜尋主題內容">${SECS.map(([s, n]) => `<h4>${n}</h4>` + T.filter(t => t.sec === s).map(t => `<button type="button" data-id="${t.id}">${T.indexOf(t) + 1}. ${esc(t.title)}</button>`).join('')).join('')}</div>
<div class="p4-main"><select class="p4-pick" id="p4Pick" aria-label="主題">${SECS.map(([s, n]) => `<optgroup label="${n}">${T.filter(t => t.sec === s).map(t => `<option value="${t.id}">${T.indexOf(t) + 1}. ${esc(t.title)}</option>`).join('')}</optgroup>`).join('')}</select>
<div class="card p4-body" id="p4Body"></div><div class="card p4-demo" id="p4Demo" hidden></div><div class="card" id="p4Code"></div>
<div class="p4-row"><button type="button" class="b sm" id="p4Prev">← 上一個主題</button><span style="flex:1"></span><button type="button" class="b sm" id="p4Next">下一個主題 →</button></div></div>`;
  let cur = 0; try { const k = T.findIndex(t => t.id === localStorage.getItem('hexlab-p4-topic')); if (k >= 0) cur = k; } catch (e) {}
  function show(i, scroll) {
    cur = Math.max(0, Math.min(T.length - 1, i)); const t = T[cur]; try { localStorage.setItem('hexlab-p4-topic', t.id); } catch (e) {}
    document.querySelectorAll('#p4Side button').forEach(b => b.setAttribute('aria-current', b.dataset.id === t.id));
    $q('p4Pick').value = t.id;
    $q('p4Body').innerHTML = `<span class="sec">${SECS.find(s => s[0] === t.sec)[1]} · ${cur + 1} / ${T.length}</span><h2>${esc(t.title)}</h2>` + md(t.h);
    const dm = $q('p4Demo'), fresh = dm.cloneNode(false); dm.replaceWith(fresh);
    if (t.demo && DEMOS[t.demo]) { fresh.hidden = false; fresh.innerHTML = `<h3 class="p4-sech">${t.demo === 'spec' ? '版本指定產生器' : '速查表'}</h3><div></div>`; DEMOS[t.demo](fresh.lastChild); }
    else fresh.hidden = true;
    const cd = $q('p4Code'); cd.innerHTML = '';
    if (t.code.length) { cd.hidden = false; cd.insertAdjacentHTML('beforeend', '<h3 class="p4-sech">範例</h3>'); t.code.forEach(([ti, c, lang]) => cd.appendChild(codeBox(ti, c, lang))); }
    else cd.hidden = true;
    $q('p4Prev').disabled = cur === 0; $q('p4Next').disabled = cur === T.length - 1;
    if (scroll) root.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  $q('p4Side').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) show(T.findIndex(t => t.id === b.dataset.id), true); });
  $q('p4Pick').addEventListener('change', e => show(T.findIndex(t => t.id === e.target.value), true));
  $q('p4Prev').addEventListener('click', () => show(cur - 1, true)); $q('p4Next').addEventListener('click', () => show(cur + 1, true));
  $q('p4Find').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#p4Side button[data-id]').forEach(b => { const t = T.find(x => x.id === b.dataset.id); b.hidden = !!q && !BT(t.title + t.h + t.code.map(c => c[0] + c[1]).join('')).toLowerCase().includes(q); });
  });
  show(cur);
})();
