import fs from 'fs';
const file = process.argv[2];
const pairsB64 = process.argv[3];
const pairs = JSON.parse(Buffer.from(pairsB64, 'base64').toString('utf8'));
let s = fs.readFileSync(file, 'utf8');
for (const [from, to] of pairs) {
  const n = s.split(from).length - 1;
  if (n === 0) { console.error('MISSING: ' + JSON.stringify(from)); process.exit(1); }
  s = s.split(from).join(to);
  console.log('replaced ' + n + 'x');
}
fs.writeFileSync(file, s);
console.log('done');