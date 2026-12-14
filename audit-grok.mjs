#!/usr/bin/env node
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { findEvents, auditEvents } from './lib/grok-audit.mjs';
try {
  const a = parseArgs(process.argv.slice(2), ['events', 'session', 'sessions-root', 'help']);
  if (a.help) console.log('audit-grok.mjs (--events FILE | --session ID [--sessions-root DIR])\nDefault sessions root: path.join(os.homedir(), ".grok", "sessions"). PASS requires web tool start evidence.');
  else {
    if (a._.length || (a.events === undefined) === (a.session === undefined)) throw new Error('Choose exactly one of --events or --session');
    if (a.events && a['sessions-root']) throw new Error('--sessions-root requires --session');
    const file = a.events ?? findEvents(a['sessions-root'] ?? path.join(os.homedir(), '.grok', 'sessions'), a.session);
    const result = auditEvents(file);
    console.log(JSON.stringify(result, null, 2));
    if (result.verdict !== 'PASS') process.exitCode = 1;
  }
} catch (error) { console.error(`Audit failed: ${error.message}`); process.exitCode = 1; }
