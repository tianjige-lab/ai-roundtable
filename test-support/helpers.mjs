import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
export const project = fileURLToPath(new URL('../', import.meta.url));
export function workspace(t) {
  const base = fs.realpathSync(os.tmpdir()), dir = fs.mkdtempSync(path.join(base, 'ai-roundtable-test-'));
  t.after(() => { assert.equal(path.dirname(dir), base); assert.ok(path.basename(dir).startsWith('ai-roundtable-test-')); fs.rmSync(dir, { recursive: true, force: true }); });
  return dir;
}
export function run(script, args = [], options = {}) {
  const env = { ...process.env }; delete env.AI_ROUNDTABLE_ROOT;
  return spawnSync(process.execPath, [path.join(project, script), ...args], { encoding: 'utf8', cwd: project, ...options, env: { ...env, ...options.env } });
}
export function ok(r) { assert.equal(r.status, 0, r.stderr || r.error?.message); return r.stdout.trim(); }
export function room(root, ...extra) { return ok(run('room.mjs', ['new', '--root', root, '--topic', 'Library hours?', '--members', 'Researcher,Skeptic', ...extra])); }
export function cli(root, cmd, id, ...args) { return run('room.mjs', [cmd, ...(id ? [id] : []), '--root', root, ...args]); }
export function state(root, id) { return JSON.parse(ok(cli(root, 'status', id))); }
export function concurrent(args) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env }; delete env.AI_ROUNDTABLE_ROOT;
    const p = spawn(process.execPath, [path.join(project, 'room.mjs'), ...args], { cwd: project, env });
    let out = '', err = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; });
    p.on('error', reject); p.on('close', code => code === 0 ? resolve(out.trim()) : reject(new Error(err)));
  });
}
