#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { wrapReport } from './lib/envelope.mjs';
import { postRoom } from './lib/room.mjs';
try {
  const a = parseArgs(process.argv.slice(2), ['name', 'file', 'out', 'as', 'root', 'help']);
  if (a.help) console.log('relay.mjs [ID --as CHAIR | --out FILE] --name NAME --file REPORT [--root DIR]\nRoot: --root > AI_ROUNDTABLE_ROOT > ./rooms. Output files are never overwritten.');
  else {
    if (!a.file || !a.name) throw new Error('--name and --file are required');
    if (a._.length > 1 || (a._.length === 1) === (a.out !== undefined)) throw new Error('Choose either a room ID or --out');
    if (a.out && (a.as || a.root)) throw new Error('--as and --root apply only when posting to a room');
    const text = wrapReport(a.name, fs.readFileSync(a.file, 'utf8'));
    if (a.out) { fs.writeFileSync(a.out, `${text}\n`, { encoding: 'utf8', flag: 'wx' }); console.log('Envelope written'); }
    else console.log(JSON.stringify(postRoom(path.resolve(a.root ?? process.env.AI_ROUNDTABLE_ROOT ?? 'rooms'), a._[0], { as: a.as, text, relay: true }), null, 2));
  }
} catch (error) { console.error(`Error: ${error.message}`); process.exitCode = 1; }
