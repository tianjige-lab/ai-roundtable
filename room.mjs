#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, positiveInteger, cleanText } from './lib/args.mjs';
import { newRoom, postRoom, loadRoom, nextRound, closeRoom, status, listRooms, renderRound, renderTranscript } from './lib/room.mjs';
const HELP = `AI Roundtable (Node.js 22+, no dependencies)
new --topic TEXT --members Researcher,Skeptic [--chair Chair] [--rounds 3]
    [--max-chars 800] [--max-posts 2] [--slug room]
post ID --as SEAT [--to SEAT,SEAT] (--file FILE | --text TEXT)
read ID [--round N]
status ID
next ID --as CHAIR
close ID --as CHAIR --file FILE
list
All commands: [--root DIR] [--config FILE]
Root priority: --root > AI_ROUNDTABLE_ROOT > config.root > ./rooms
new accepts topic, members (array), chair, rounds, maxChars, maxPosts, slug in config.
Labels use ASCII letters, digits, _ and - (first character: letter).
--as is a claimed identity, not authentication. See README.md.`;
try {
  const command = process.argv[2];
  if (!command || command === '--help') console.log(HELP);
  else {
    const perCommand = { new: ['topic', 'members', 'chair', 'rounds', 'max-chars', 'max-posts', 'slug'], post: ['as', 'to', 'file', 'text'], read: ['round'], status: [], next: ['as'], close: ['as', 'file'], list: [] };
    if (!Object.hasOwn(perCommand, command)) throw new Error(`Unknown command: ${command}`);
    const a = parseArgs(process.argv.slice(3), [...perCommand[command], 'root', 'config', 'help']);
    if (a.help) console.log(HELP);
    else {
      if (a._.length !== (['new', 'list'].includes(command) ? 0 : 1)) throw new Error('Unexpected or missing room ID; see --help');
      const config = a.config ? JSON.parse(cleanText(fs.readFileSync(a.config, 'utf8'))) : {};
      if (!config || Array.isArray(config) || typeof config !== 'object') throw new Error('Config must be a JSON object');
      const keys = ['root', 'topic', 'members', 'chair', 'rounds', 'maxChars', 'maxPosts', 'slug'];
      for (const key of Object.keys(config)) if (!keys.includes(key)) throw new Error(`Unknown config field: ${key}`);
      const root = path.resolve(a.root ?? process.env.AI_ROUNDTABLE_ROOT ?? config.root ?? 'rooms');
      const id = a._[0];
      const output = value => console.log(JSON.stringify(value, null, 2));
      if (command === 'new') {
        const options = { ...config };
        for (const key of perCommand.new) if (a[key] !== undefined) options[({ 'max-chars': 'maxChars', 'max-posts': 'maxPosts' })[key] ?? key] = a[key];
        console.log(newRoom(root, options).id);
      } else if (command === 'post') {
        if ((a.file === undefined) === (a.text === undefined)) throw new Error('Specify exactly one of --file or --text');
        output(postRoom(root, id, { as: a.as, to: a.to, text: a.file !== undefined ? fs.readFileSync(a.file, 'utf8') : a.text }));
      } else if (command === 'read') {
        const r = loadRoom(root, id);
        const round = a.round === undefined ? undefined : positiveInteger(a.round, 'round');
        if (round > r.round) throw new Error('Round has not started');
        console.log(round === undefined ? renderTranscript(r) : renderRound(r, round));
      } else if (command === 'status') output(status(loadRoom(root, id)));
      else if (command === 'next') output(nextRound(root, id, a.as));
      else if (command === 'close') {
        if (a.file === undefined) throw new Error('close requires --file');
        output(closeRoom(root, id, a.as, fs.readFileSync(a.file, 'utf8')));
      } else output(listRooms(root));
    }
  }
} catch (error) { console.error(`Error: ${error.message}`); process.exitCode = 1; }
