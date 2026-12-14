import fs from 'node:fs';
import path from 'node:path';
// Historical Grok CLI 1.0.13 event names for web-only research.
export const WEB_TOOLS = Object.freeze(['web_search', 'web_fetch', 'open_page', 'open_page_with_find', 'search_tool', 'use_tool']);
// Lifecycle and permission events observed in real Grok CLI session logs; any tool names they carry are still audited.
export const EVENT_TYPES = Object.freeze(['message', 'tool_started', 'tool_completed', 'tool_finished', 'tool_result', 'tool_error', 'tool_output', 'tool_ended',
  'turn_started', 'turn_ended', 'loop_started', 'phase_changed', 'first_token', 'permission_requested', 'permission_resolved']);
const WRAPPERS = new Set(['search_tool', 'use_tool']);
export function findEvents(sessionsRoot, sessionId) {
  if (!/^[A-Za-z0-9_-]{1,160}$/.test(sessionId)) throw new Error('Invalid session ID');
  const hits = [];
  const add = p => { if (fs.existsSync(p) && fs.lstatSync(p).isFile()) hits.push(p); };
  add(path.join(sessionsRoot, sessionId, 'events.jsonl'));
  if (fs.existsSync(sessionsRoot)) for (const entry of fs.readdirSync(sessionsRoot, { withFileTypes: true })) {
    if (entry.isDirectory()) add(path.join(sessionsRoot, entry.name, sessionId, 'events.jsonl'));
  }
  if (hits.length !== 1) throw new Error(`Expected exactly one event log for session; found ${hits.length}`);
  return hits[0];
}
export function auditEvents(file) {
  const used = new Set(), errors = [];
  let starts = 0, events = 0;
  const content = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  for (const [index, line] of content.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let event;
    try { event = JSON.parse(line); } catch { errors.push(`Invalid JSON on line ${index + 1}`); continue; }
    if (!event || typeof event !== 'object' || Array.isArray(event) || typeof event.type !== 'string') { errors.push(`Invalid event on line ${index + 1}`); continue; }
    events++;
    if (!EVENT_TYPES.includes(event.type)) errors.push(`Unknown event type on line ${index + 1}: ${event.type}`);
    // Inspect explicit aliases everywhere and name fields in call/wrapper contexts.
    const visit = (value, nameContext = false) => {
      if (!value || typeof value !== 'object') return new Set();
      if (Array.isArray(value)) return new Set(value.flatMap(item => [...visit(item, nameContext)]));
      const own = new Set(), nestedNames = new Set();
      const add = name => {
        if (typeof name !== 'string' || !name) errors.push(`Invalid tool name on line ${index + 1}`);
        else { own.add(name); used.add(name); }
      };
      for (const key of ['tool_name', 'toolName']) if (Object.hasOwn(value, key)) add(value[key]);
      if (Object.hasOwn(value, 'tool') && (typeof value.tool !== 'object' || value.tool === null || Array.isArray(value.tool))) add(value.tool);
      const callContext = nameContext || (typeof value.type === 'string' && /tool|function|call|exec|command|permission/i.test(value.type));
      if (callContext && Object.hasOwn(value, 'name')) add(value.name);
      const wrapper = [...own].some(name => WRAPPERS.has(name));
      for (const [key, nested] of Object.entries(value)) {
        if (key === 'function' || (key === 'tool' && nested && typeof nested === 'object')) {
          if (!nested || typeof nested !== 'object' || Array.isArray(nested) || typeof nested.name !== 'string' || !nested.name) errors.push(`Invalid ${key} name on line ${index + 1}`);
        }
        if (nested && typeof nested === 'object') for (const name of visit(nested, nameContext || wrapper || key === 'function' || key === 'tool')) nestedNames.add(name);
      }
      if (event.type === 'tool_started' && wrapper && ![...nestedNames].some(name => WEB_TOOLS.includes(name) && !WRAPPERS.has(name))) errors.push(`Unresolved wrapper tool on line ${index + 1}`);
      return new Set([...own, ...nestedNames]);
    };
    visit(event);
    if (event.type === 'tool_started') {
      starts++;
      const named = ['tool_name', 'toolName', 'name'].some(key => typeof event[key] === 'string' && event[key])
        || (typeof event.tool === 'string' && event.tool) || event.tool?.name || event.function?.name;
      if (!named) errors.push(`Missing started tool name on line ${index + 1}`);
    }
  }
  if (!events) errors.push('No valid events');
  if (!starts) errors.push('No tool_started evidence; web research is unverified');
  const bad = [...used].filter(name => !WEB_TOOLS.includes(name)).sort();
  return { verdict: errors.length || bad.length ? 'FAIL' : 'PASS', events, starts, used: [...used].sort(), bad, errors };
}
