# CLI integrations

[Main documentation](../README.en.md) · [繁體中文](cli.md)

These are examples for the user's own environment. The project and its tests do not invoke models. Install and authenticate your chosen CLI separately. Keep account settings, keys and session files out of releases. Run commands from the project root and keep original answers in a private `ext/` directory.

## Grok: restrict entry points, then audit actual events

This example targets the **historical Grok CLI 1.0.13 interface**. Check `grok --version` and `grok --help` first. Do not assume another CLI with the same name, a newer version or a changed event schema behaves identically. Live Grok sessions have not been verified end to end for this project; tests use synthetic events.

Use a UTF-8 prompt file for long questions:

```sh
mkdir -p ext &&
grok --prompt-file examples/library/round1.prompt.md --tools web_search,web_fetch --deny Bash --output-format json > ext/grok.raw.json &&
node grok-report.mjs --raw ext/grok.raw.json --out ext/grok.accepted.txt
```

Continue only after exit code 0. The primary restriction is `--tools web_search,web_fetch`. In the reference version, `--deny` and `--disallowed-tools` alone did not reliably block `run_terminal_command`. Capitalized `--deny Bash` is an extra defense; lowercase `bash` could silently fail. **Do not add `open_page` to `--tools`**: doing so could invalidate the entire allowlist in that version. Do not add `read_file` or local tools.

The allowed *event names* differ from the tool entry points above:

```text
web_search
web_fetch
open_page
open_page_with_find
search_tool
use_tool
```

The extra names are historical web-tool internals, not flags to add to `--tools`. This list does not establish trust in arbitrary tools with those names. If a new version changes what a wrapper can do, inspect that behavior before use; do not expand the list just to make an audit pass. Flags and after-the-fact inspection are not OS isolation and cannot undo side effects. Use a restricted environment without sensitive data when a hard boundary is needed.

### Accept only the exact session's report

The `&&` chain above runs `grok-report.mjs` only after a successful CLI exit. Success creates `ext/grok.accepted.txt`; do not repeat the acceptance command.

The raw response must be one JSON object containing nonempty `text` and `sessionId`. The tool locates that session's `events.jsonl` below `path.join(os.homedir(), '.grok', 'sessions')`, supporting `sessionId/events.jsonl` and `project/sessionId/events.jsonl`. It requires exactly one match. Use `--sessions-root ./private-sessions` if your installation uses another location.

The auditor parses every JSONL line and accepts only these top-level `type` values: `message`, `tool_started`, `tool_completed`, `tool_finished`, `tool_result`, `tool_error`, `tool_output`, `tool_ended`, plus the lifecycle and permission events `turn_started`, `turn_ended`, `loop_started`, `phase_changed`, `first_token`, `permission_requested`, `permission_resolved` (tool names they carry are still audited). Every other type fails. It recursively checks JSON objects for `tool_name`, `toolName`, string-valued `tool`, `tool.name` and `function.name`. It also checks `name` in objects whose type contains tool/function/call/exec/command/permission and in nested wrapper objects. It does not parse JSON embedded in strings or recognize arbitrary custom fields; review a changed format before relying on the parser. PASS cannot establish complete behavior.

Every `tool_started` event needs a recognizable tool name. Each `use_tool` or `search_tool` wrapper in a start event must contain a recognizable concrete nested tool on the list; a bare wrapper or a chain of unresolved wrappers fails. Any tool outside the list invalidates the entire report. Missing logs, malformed JSON, malformed names, unknown top-level types or no tool-start evidence also fail. No tools observed means research is unverified, not necessarily that an answer is false. This checking scope has not been verified end to end with a live session; tests use synthetic events.

`PASS` means observed tool names match this historical list. It does not prove source quality, answer accuracy, complete logs or absence of other side effects. The chair must still open sources and check claims. Only a passing audit creates the accepted text file; existing output files are never overwritten. Summarize long text into a separate, labeled file before relaying it. Preserve the original and uncertainty.

For standalone diagnostics:

```sh
node audit-grok.mjs --session SESSION_ID
node audit-grok.mjs --events ./private-sessions/events.jsonl
```

Replace `SESSION_ID` with the returned value. A manually supplied `--events` file does not prove which session produced it; the report acceptance path binds lookup to the raw response's session. Do not substitute a clean log from another run. All failures return nonzero; do not relay failed output.

### PowerShell

If script execution policy blocks the `.ps1` entry point, use the package's `grok.cmd` without changing system policy. PowerShell 5.1 redirection can write UTF-16; explicitly save UTF-8 instead:

```powershell
New-Item -ItemType Directory -Force ext | Out-Null
$raw = & grok.cmd --prompt-file examples/library/round1.prompt.md --tools web_search,web_fetch --deny Bash --output-format json
if ($LASTEXITCODE -ne 0) { throw "Grok failed; discard output" }
$raw | Set-Content -Encoding utf8 ext/grok.raw.json
node grok-report.mjs --raw ext/grok.raw.json --out ext/grok.accepted.txt
if ($LASTEXITCODE -ne 0) { throw "Audit failed; discard output" }
```

After chair review:

```sh
node relay.mjs ROOM_ID --as Chair --name Researcher --file ext/grok.accepted.txt
```

Use the summary file instead if needed, naming Grok as its source and stating omissions and unverified claims. `Researcher` is a generic meeting label, not verified model identity.

## Codex: read-only research

POSIX shell, prompt on stdin:

```sh
mkdir -p ext &&
codex exec --sandbox read-only --skip-git-repo-check --output-last-message ext/codex.raw.txt - < examples/library/round1.prompt.md
```

PowerShell, a short prompt pointing to the UTF-8 file:

```powershell
New-Item -ItemType Directory -Force ext | Out-Null
codex.cmd exec --sandbox read-only --skip-git-repo-check --output-last-message ext/codex.raw.txt "Read examples/library/round1.prompt.md and answer its question. Do not modify files."
if ($LASTEXITCODE -ne 0) { throw "Codex failed; discard output" }
```

`--skip-git-repo-check` permits a directory without initializing Git. `--sandbox read-only` blocks writes only; the model can still read files outside the working directory and send them to its provider. Run it in a restricted environment without sensitive data. It does not prove web research happened or govern every external integration. Check your installed version, integration permissions and network capabilities. Do not bypass the sandbox. After exit code 0, review sources and relay through the chair with `--name Engineer`. Use a unique output filename per run: the external CLI may overwrite its own output file.

## AI services without a CLI (web or chat interfaces): manual chair relay

1. The chair sends the same first-round question through an existing authorized channel, without exposing other participants' answers first.
2. Copy the response to private `ext/source.raw.txt`; separately record source, time and unverified claims. Keep account names and addresses out of the meeting.
3. Check sources, summarize if needed, wrap with `relay.mjs --name Skeptic --file ... --out ...`, review and post with `post --as Chair --file ...`.
4. For round 2, send the chair's consensus and disagreements plus only necessary enveloped quotations. The chair makes the final decision. Source models do not send instructions to one another.

This project includes no automatic mail sending, browser login, account management or notification system.
