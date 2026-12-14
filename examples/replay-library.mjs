#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, cleanText } from '../lib/args.mjs';
import { newRoom, postRoom, nextRound, closeRoom } from '../lib/room.mjs';
try {
  const a = parseArgs(process.argv.slice(2), ['root', 'help']);
  if (a.help) console.log('replay-library.mjs --root DIR\nCreates a new synthetic two-round room; never calls a model or deletes existing rooms.');
  else {
    if (!a.root || a._.length) throw new Error('--root DIR is required');
    const fixture = JSON.parse(cleanText(fs.readFileSync(fileURLToPath(new URL('./library/meeting.json', import.meta.url)), 'utf8')));
    const root = path.resolve(a.root);
    const room = newRoom(root, { topic: fixture.topic, chair: 'Chair', members: ['Researcher', 'Skeptic', 'Engineer'], rounds: 3, slug: 'library' });
    postRoom(root, room.id, { as: 'Chair', text: fixture.premise });
    for (const p of fixture.round1) postRoom(root, room.id, { as: p.seat, text: p.text });
    postRoom(root, room.id, { as: 'Chair', text: fixture.summary, to: room.members.join(',') });
    nextRound(root, room.id, 'Chair');
    for (const p of fixture.round2) postRoom(root, room.id, { as: p.seat, text: p.text });
    closeRoom(root, room.id, 'Chair', fixture.decision);
    console.log(JSON.stringify({ id: room.id, root, state: 'closed', rounds: 2 }, null, 2));
  }
} catch (error) { console.error(`Example failed: ${error.message}`); process.exitCode = 1; }
