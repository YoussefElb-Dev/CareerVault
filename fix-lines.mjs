import fs from 'fs';
const file = process.argv[2];
const json = process.argv[3];
const edits = JSON.parse(Buffer.from(json, 'base64').toString('utf8'));
let lines = fs.readFileSync(file, 'utf8').split(String.fromCharCode(10));
for (const e of edits) {
  const i = e.line - 1;
  if (lines[i] === undefined) { console.error('line out of range'); process.exit(1); }
  if (lines[i] !== e.expect) { console.error('MISMATCH at ' + e.line + ': ' + JSON.stringify(lines[i])); process.exit(1); }
  if (e.replace !== undefined) lines[i] = e.replace;
  else lines.splice(i, e.count || 1);
}
fs.writeFileSync(file, lines.join(String.fromCharCode(10)));
console.log('edited ' + edits.length + ' lines');