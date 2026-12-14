#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs, cleanText } from './lib/args.mjs';
import { findEvents, auditEvents } from './lib/grok-audit.mjs';
// Accept a report only after auditing the exact session returned with it.
try {
  const a = parseArgs(process.argv.slice(2), ['raw', 'out', 'sessions-root', 'help']);
  if (a.help) console.log('grok-report.mjs --raw RAW.json --out REPORT.txt [--sessions-root DIR]\nInput must contain text and sessionId from a successful Grok CLI JSON response.');
  else {
    if (a._.length || !a.raw || !a.out) throw new Error('--raw and --out are required');
    const raw = JSON.parse(cleanText(fs.readFileSync(a.raw, 'utf8')));
    if (typeof raw.text !== 'string' || !raw.text.trim() || typeof raw.sessionId !== 'string') throw new Error('Expected nonempty text and sessionId; output schema may have changed');
    const audit = auditEvents(findEvents(a['sessions-root'] ?? path.join(os.homedir(), '.grok', 'sessions'), raw.sessionId));
    console.log(JSON.stringify(audit, null, 2));
    if (audit.verdict !== 'PASS') throw new Error('Discard this report: tool audit failed');
    fs.writeFileSync(a.out, `${raw.text.trim()}\n`, { encoding: 'utf8', flag: 'wx' });
  }
} catch (error) { console.error(`Report rejected: ${error.message}`); process.exitCode = 1; }
