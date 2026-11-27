// Finds APIs that exist in only one of Chrome and Node, ignoring comments and the contents of string literals.
const CHECKS = [
  ['import of "node:"', /\bfrom\s*["']node:|\bimport\s*\(\s*["']node:/],
  ["require", /\brequire\s*\(/],
  ["Buffer", /\bBuffer\b/],
  ["process", /\bprocess\b/],
  ["chrome.*", /\bchrome\s*\./],
  ["document", /\bdocument\b/],
  ["window", /\bwindow\b/],
];

function codeOnly(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1")
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""');
}

export function runtimeSpecificApis(source) {
  const imports = CHECKS[0][1].test(source) ? [CHECKS[0][0]] : [];
  const code = codeOnly(source);
  return [...imports, ...CHECKS.slice(1).filter(([, pattern]) => pattern.test(code)).map(([name]) => name)];
}
