import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { auditEvents, findEvents, WEB_TOOLS, EVENT_TYPES } from '../lib/grok-audit.mjs';
import { workspace, run, ok } from '../test-support/helpers.mjs';
const line = (name, extra = {}) => JSON.stringify({ type: 'tool_started', tool_name: name, ...extra });
test('structured JSONL accepts whitespace, BOM and known web event names', t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl');
  fs.writeFileSync(file, '\uFEFF' + WEB_TOOLS.map(name => line(name, ['use_tool', 'search_tool'].includes(name) ? { input: { name: 'web_search' } } : {}).replace(/:/g, ': ')).join('\r\n'));
  assert.equal(auditEvents(file).verdict, 'PASS'); assert.equal(auditEvents(file).starts, WEB_TOOLS.length);
  assert.equal(JSON.parse(ok(run('audit-grok.mjs', ['--events', file]))).verdict, 'PASS');
});
const functionCall = { type: 'function_call', name: 'run_terminal_command', arguments: { command: 'x' } };
const wrappedCall = { type: 'tool_started', tool_name: 'use_tool', input: { name: 'run_terminal_command' } };
for (const [name, events] of [
  ['review reproduction: three-line log fails despite a valid web start', [functionCall, wrappedCall]],
  ['function_call name fails after a valid web start', [functionCall]],
  ['use_tool input.name fails after a valid web start', [wrappedCall]]
]) test(name, t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl');
  fs.writeFileSync(file, [line('web_search'), ...events.map(event => JSON.stringify(event))].join('\n'));
  const result = auditEvents(file); assert.equal(result.verdict, 'FAIL'); assert.deepEqual(result.bad, ['run_terminal_command']);
  const cli = run('audit-grok.mjs', ['--events', file]); assert.equal(cli.status, 1); assert.equal(JSON.parse(cli.stdout).verdict, 'FAIL');
});
test('unknown event types fail even when they contain no tool keyword', t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl');
  for (const type of ['future_event', 'exec', 'command', 'call', 'function_call', 'tool_call']) {
    fs.writeFileSync(file, line('web_search') + '\n' + JSON.stringify({ type, name: 'web_search' }));
    const result = auditEvents(file); assert.equal(result.verdict, 'FAIL'); assert.ok(result.errors.some(e => e.includes('Unknown event type')));
  }
});
test('tool aliases and call-context names detect forbidden nested tools', t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl');
  const payloads = [
    { toolName: 'run_terminal_command' }, { tool: 'run_terminal_command' }, { tool: { name: 'run_terminal_command' } },
    { function: { name: 'run_terminal_command' } }, { type: 'call', name: 'run_terminal_command' },
    { type: 'exec', name: 'run_terminal_command' }, { type: 'command', name: 'run_terminal_command' }
  ];
  for (const payload of payloads) {
    fs.writeFileSync(file, line('web_search', { payload }));
    const result = auditEvents(file); assert.equal(result.verdict, 'FAIL'); assert.deepEqual(result.bad, ['run_terminal_command']);
  }
});
test('wrappers require concrete allowed nested targets, including nested wrappers', t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl');
  for (const name of ['use_tool', 'search_tool']) {
    for (const input of [undefined, {}, { name: name }, { name: 'unrecognized_tool' }, { toolName: 'use_tool', input: {} }]) {
      fs.writeFileSync(file, line(name, { input })); assert.equal(auditEvents(file).verdict, 'FAIL');
    }
    for (const input of [{ name: 'web_search' }, { toolName: 'web_fetch' }, { tool: 'open_page' }, { function: { name: 'open_page_with_find' } }, { name: 'use_tool', input: { name: 'web_search' } }]) {
      fs.writeFileSync(file, line(name, { input })); assert.equal(auditEvents(file).verdict, 'PASS');
    }
  }
});
test('known lifecycle types and valid tool aliases pass; malformed aliases fail', t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl');
  fs.writeFileSync(file, [line('web_search'), ...EVENT_TYPES.filter(type => type !== 'tool_started').map(type => JSON.stringify({ type }))].join('\n'));
  assert.equal(auditEvents(file).verdict, 'PASS');
  for (const alias of [{ toolName: 'web_search' }, { tool: 'web_fetch' }, { tool: { name: 'open_page' } }, { function: { name: 'open_page' } }]) {
    fs.writeFileSync(file, JSON.stringify({ type: 'tool_started', ...alias })); assert.equal(auditEvents(file).verdict, 'PASS');
  }
  for (const alias of [{ toolName: null }, { tool: [] }, { tool: {} }, { function: 'web_search' }, { function: { name: 42 } }]) {
    fs.writeFileSync(file, line('web_search', alias)); assert.equal(auditEvents(file).verdict, 'FAIL');
  }
});
test('forbidden tools rejected even in nested wrapper payloads', t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl'); fs.writeFileSync(file, line('web_search') + '\n' + line('use_tool', { payload: { tool_name: 'run_terminal_command' } }));
  assert.deepEqual(auditEvents(file).bad, ['run_terminal_command']); assert.equal(run('audit-grok.mjs', ['--events', file]).status, 1);
});
test('missing, empty, corrupt, no-tool, unknown schema logs fail closed', t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl'); assert.equal(run('audit-grok.mjs', ['--events', file]).status, 1);
  for (const content of ['', '{broken', '{"type":"message"}', '{"type":"tool_started"}', '{"type":"tool_call","tool_name":"web_search"}', '[]', line('web_search') + '\nnot-json']) { fs.writeFileSync(file, content); assert.equal(auditEvents(file).verdict, 'FAIL', content); }
});
test('session lookup refuses missing, unsafe or ambiguous IDs', t => {
  const root = workspace(t), session = 'sample-session', log = path.join(root, 'project-a', session, 'events.jsonl'); fs.mkdirSync(path.dirname(log), { recursive: true }); fs.writeFileSync(log, line('web_search'));
  assert.equal(findEvents(root, session), log); assert.throws(() => findEvents(root, '../other')); assert.throws(() => findEvents(root, 'missing'));
  const second = path.join(root, 'project-b', session, 'events.jsonl'); fs.mkdirSync(path.dirname(second), { recursive: true }); fs.writeFileSync(second, line('web_search')); assert.throws(() => findEvents(root, session), /found 2/);
});
test('accepted report bound to session, failed audit creates no report, no overwrite', t => {
  const root = workspace(t), raw = path.join(root, 'raw.json'), out = path.join(root, 'report.txt'), log = path.join(root, 'project', 'sample-session', 'events.jsonl'); fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.writeFileSync(raw, '\uFEFF' + JSON.stringify({ text: 'Evidence with sources', sessionId: 'sample-session' })); fs.writeFileSync(log, line('run_terminal_command'));
  const args = ['--raw', raw, '--out', out, '--sessions-root', root]; assert.equal(run('grok-report.mjs', args).status, 1); assert.equal(fs.existsSync(out), false);
  fs.writeFileSync(log, line('web_search')); ok(run('grok-report.mjs', args)); assert.match(fs.readFileSync(out, 'utf8'), /Evidence/); assert.equal(run('grok-report.mjs', args).status, 1);
});

test('real-shaped session with lifecycle and permission events passes; forbidden permission request fails', t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl');
  const base = [
    { type: 'turn_started', turn_number: 1, model_id: 'm', session_id: 's', schema_version: 1 },
    { type: 'loop_started', loop_index: 0 }, { type: 'phase_changed', phase: 'thinking' }, { type: 'first_token' },
    { type: 'permission_requested', tool_name: 'web_fetch' }, { type: 'permission_resolved', tool_name: 'web_fetch', decision: 'allow', wait_ms: 0 },
    { type: 'tool_started', tool_name: 'web_fetch' }, { type: 'tool_completed', tool_name: 'web_fetch', tool_call_id: 'c1', outcome: 'ok', duration_ms: 1 },
    { type: 'turn_ended', outcome: 'completed' }];
  fs.writeFileSync(file, base.map(e => JSON.stringify(e)).join('\n'));
  assert.equal(auditEvents(file).verdict, 'PASS');
  fs.writeFileSync(file, [...base, { type: 'permission_requested', tool_name: 'run_terminal_cmd' }].map(e => JSON.stringify(e)).join('\n'));
  assert.equal(auditEvents(file).verdict, 'FAIL');
});

test('permission events are call contexts: a bare name field is audited', t => {
  const root = workspace(t), file = path.join(root, 'events.jsonl');
  fs.writeFileSync(file, [{ type: 'tool_started', tool_name: 'web_search' }, { type: 'permission_resolved', name: 'run_terminal_cmd', decision: 'allow' }].map(e => JSON.stringify(e)).join('\n'));
  assert.equal(auditEvents(file).verdict, 'FAIL');
});
