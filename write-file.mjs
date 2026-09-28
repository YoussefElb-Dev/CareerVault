import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const file = process.argv[2];
const mode = process.argv[3];
const b64 = process.argv[4];
const content = Buffer.from(b64, 'base64').toString('utf8');
if (mode === 'w') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
} else {
  fs.appendFileSync(file, content);
}
console.log((mode === 'w' ? 'wrote ' : 'appended ') + content.length + ' chars to ' + file);