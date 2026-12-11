import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve, dirname} from 'node:path';

const require = createRequire(import.meta.url);
const manifest = require.resolve('wrangler/package.json');
const cli = resolve(dirname(manifest), JSON.parse(readFileSync(manifest, 'utf8')).bin.wrangler);
const settings = {encoding:'utf8', stdio:['pipe','pipe','inherit']};
const names = JSON.parse(execFileSync(process.execPath,[cli,'secret','list','--format','json'],settings));
if (names.some(s=>s.name==='PIN_KEY')) {
  console.log('The classroom PIN key is already configured.');
} else {
  execFileSync(process.execPath, [cli,'secret','put','PIN_KEY'], {
    input:randomBytes(32).toString('hex'), stdio:['pipe','inherit','inherit']
  });
}
