# 各家 CLI 與手動轉述

[回中文說明](../README.md) · [English](cli.en.md)

這些命令供使用者在自己的環境操作，專案與測試不會自動呼叫外部模型。請自行安裝所選 CLI 並完成登入；不用把帳號、金鑰、設定或 session 資料放進公開專案。先建立私有 `ext/` 目錄，所有命令都從專案根目錄執行。

## Grok：限制入口，再核對實際事件

以下為 **Grok CLI 1.0.13 的歷史參考介面**，不能直接推定新版仍相同。使用前先看 `grok --version`、`grok --help`；若是另一套同名 CLI、旗標或 JSON／事件結構改變，先停止並核對介面。此專案尚未完成真實 Grok session 的端到端驗證；稽核測試使用合成事件。

長題目放 UTF-8 檔案，用 `--prompt-file`，不要把長文塞在命令列。只開搜尋與抓頁的**工具入口**：

```sh
# First check the installed CLI version and help.
mkdir -p ext &&
grok --prompt-file examples/library/round1.prompt.md --tools web_search,web_fetch --deny Bash --output-format json > ext/grok.raw.json &&
node grok-report.mjs --raw ext/grok.raw.json --out ext/grok.accepted.txt
```

不要只靠 `--deny` 或 `--disallowed-tools`：參考版本有未阻止 `run_terminal_command` 的紀錄。`--deny Bash` 的大寫 `B` 是額外防線，小寫 `bash` 在參考版本會靜默無效。有效入口以 `--tools web_search,web_fetch` 白名單為主。**不要把 `open_page` 加進 `--tools`**：參考版本可能讓整個白名單失效。不要加 `read_file` 或其他本機工具。

`open_page`、`open_page_with_find`、`search_tool`、`use_tool` 是參考版本網搜執行時可能出現的**事件名稱**，不是要傳給 `--tools` 的入口清單。稽核器允許的事件工具名為：

```text
web_search
web_fetch
open_page
open_page_with_find
search_tool
use_tool
```

這是對特定版本事件行為的相容清單，並非對任意同名包裝工具的信任。若新版本的包裝工具能呼叫本機功能，應先重新確認限制；不要為了讓稽核通過就擴大白名單。工具旗標與事後稽核不是 OS 沙箱；若需要硬性隔離，請在沒有敏感資料的受限環境執行。事後作廢無法撤銷已發生的副作用。

### 核對本次 session

上方 `&&` 串接確保只有 Grok 命令正常結束、exit code 為 0，才執行 `grok-report.mjs`。成功後已建立 `ext/grok.accepted.txt`，不必重複執行接收命令。

輸入必須是單一 JSON 物件，含非空的 `text` 與 `sessionId`。工具使用該 `sessionId`，到 `path.join(os.homedir(), '.grok', 'sessions')` 尋找 `events.jsonl`，支援 `sessionId/events.jsonl` 或 `project/sessionId/events.jsonl` 兩種結構；只接受唯一一份。位置不同時用 `--sessions-root ./private-sessions` 指定自己的 session 根目錄。不要提供其他 session 的乾淨事件檔代替。

稽核器逐行解析 JSON，只接受以下頂層 `type`：`message`、`tool_started`、`tool_completed`、`tool_finished`、`tool_result`、`tool_error`、`tool_output`、`tool_ended`，以及生命週期與權限事件 `turn_started`、`turn_ended`、`loop_started`、`phase_changed`、`first_token`、`permission_requested`、`permission_resolved`（其中帶的工具名照樣稽核）；其餘型別一律 FAIL。遞迴檢查 JSON 物件中的 `tool_name`、`toolName`、字串形式的 `tool`，以及 `tool.name`、`function.name`；在型別含 tool／function／call／exec／command／permission 的物件與包裝器巢狀物件中，也檢查 `name`。不解析字串內嵌的 JSON，也不辨識任意自訂欄位；格式不同時須先人工核對解析器，不能把 PASS 當成完整行為證明。

`tool_started` 必須有可辨識的工具名。啟動事件中的 `use_tool`、`search_tool` 包裝器必須各自包含可辨識且在清單內的具體巢狀工具；只列包裝器名稱或只有更多未解析的包裝器也拒收。白名單外任一工具即 **FAIL、整份回答作廢**；缺少事件、JSON 損壞、名稱格式錯誤、未知頂層型別或沒有任何啟動證據也拒收。無工具證據並不代表答錯，而是不能證明完成本次網搜。此檢查範圍尚未用真實 session 端到端驗證，測試使用合成事件。

`PASS` 只代表紀錄中觀察到的工具名稱符合清單，不證明來源可靠、答案正確、session 記錄完整或執行期間沒有其他副作用。主席仍須開啟來源抽查。稽核後工具才建立 `grok.accepted.txt`，已存在的輸出檔不覆寫。這份原文如超過會議字數上限，另存主席精簡摘要後再包裝，不可無聲截斷。

也可單獨查看稽核結果（不會產生已接受報告）：

```sh
node audit-grok.mjs --session SESSION_ID
node audit-grok.mjs --events ./private-sessions/events.jsonl
```

`SESSION_ID` 是本次回傳值的佔位符，請替換。`--events` 適合人工診斷，檔案本身無法證明是哪個 session；正式接收流程用 `grok-report.mjs` 綁定 JSON 回傳的 session。所有工具失敗回傳非 0，請勿繼續轉述。

### PowerShell

如 `.ps1` 入口被執行原則阻擋，使用套件提供的 `grok.cmd`；不要改系統執行原則。PowerShell 5.1 的 `>` 可能寫成 UTF-16，請明確存成 UTF-8：

```powershell
New-Item -ItemType Directory -Force ext | Out-Null
$raw = & grok.cmd --prompt-file examples/library/round1.prompt.md --tools web_search,web_fetch --deny Bash --output-format json
if ($LASTEXITCODE -ne 0) { throw "Grok failed; discard output" }
$raw | Set-Content -Encoding utf8 ext/grok.raw.json
node grok-report.mjs --raw ext/grok.raw.json --out ext/grok.accepted.txt
if ($LASTEXITCODE -ne 0) { throw "Audit failed; discard output" }
```

主席核對來源，必要時將摘要另存 `ext/grok.summary.txt`，之後才貼入會議：

```sh
node relay.mjs ROOM_ID --as Chair --name Researcher --file ext/grok.accepted.txt
```

要用摘要時，將 `--file` 換成摘要檔，並在摘要內標明來源為 Grok、哪些內容省略、哪些尚未查證。`--name Researcher` 是本場通用來源標籤，主席可自行命名；它不代表已驗證模型身分。

## Codex：唯讀研究

以 POSIX shell 為例，從 stdin 讀問題，最後回答另存檔案：

```sh
mkdir -p ext &&
codex exec --sandbox read-only --skip-git-repo-check --output-last-message ext/codex.raw.txt - < examples/library/round1.prompt.md
```

PowerShell 用短 prompt 指向 UTF-8 題目檔，避開舊版 stdin 編碼問題：

```powershell
New-Item -ItemType Directory -Force ext | Out-Null
codex.cmd exec --sandbox read-only --skip-git-repo-check --output-last-message ext/codex.raw.txt "Read examples/library/round1.prompt.md and answer its question. Do not modify files."
if ($LASTEXITCODE -ne 0) { throw "Codex failed; discard output" }
```

`--skip-git-repo-check` 讓未初始化 Git 的資料夾也能使用；不用建立儲存庫。`--sandbox read-only` 只擋寫入，模型仍可讀工作目錄外的檔案並送往供應商，請在沒有敏感資料的受限環境執行。這不保證完成網搜或所有外掛皆只讀。使用者仍應確認自己的 CLI 版本、外掛權限與網路能力，不使用跳過沙箱的旗標。命令成功後，主席讀回答、核對來源，再 `relay.mjs ... --name Engineer --file ext/codex.raw.txt`。輸出檔可能被 CLI 覆寫，正式使用請為每次呼叫命名不同檔案並保留原文。

## 沒有 CLI 的 AI 服務（網頁、聊天介面等）：主席手動轉述

1. 主席透過使用者既有且允許的管道，手動送出同一題；第一輪不要附其他席答案。
2. 收到後，複製回答到私有 `ext/source.raw.txt`，另記來源、時間與未驗證項目；不要把帳號或信箱地址放進會議。
3. 主席抽查來源，必要時另存精簡摘要；以 `relay.mjs --name Skeptic --file ... --out ...` 包裝，檢查後用 `post --as Chair --file ...` 貼入。
4. 第二輪只帶主席整理的共識與分歧、必要且已加信封的引用，再各自詢問。結論由主席決定，不讓來源 AI 自己互相發送指令。

專案不內建郵件發送、瀏覽器登入、帳號管理或自動通知。
