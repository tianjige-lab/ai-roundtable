export function parseArgs(argv, allowed) {
  const result = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { result._.push(arg); continue; }
    const key = arg.slice(2);
    if (!allowed.includes(key)) throw new Error(`Unknown option: ${arg}`);
    if (Object.hasOwn(result, key)) throw new Error(`Duplicate option: ${arg}`);
    if (key === 'help') { result.help = true; continue; }
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`${arg} needs a value; use --file for bodies beginning with --`);
    result[key] = value;
  }
  return result;
}
export function positiveInteger(value, name) {
  if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) throw new Error(`${name} must be a positive safe integer`);
  return Number(value);
}
export function label(value, name = 'name') {
  if (typeof value !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(value)) throw new Error(`${name} must start with a letter and contain 1-48 ASCII letters, digits, _ or -`);
  return value;
}
export function cleanText(value) { return String(value).replace(/^\uFEFF/, '').trim(); }
