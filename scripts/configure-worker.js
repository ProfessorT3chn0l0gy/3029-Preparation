import {readFile,writeFile} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {siteUrl} from '../src/site-url.js';

const input = createInterface({input:process.stdin, output:process.stdout});
try {
  const config = JSON.parse(await readFile(new URL('../wrangler.example.json', import.meta.url)));
  const account = (await input.question('Cloudflare Workers Free account ID: ')).trim();
  if (!/^[0-9a-f]{32}$/i.test(account)) throw new Error('Expected a 32-character Cloudflare account ID.');
  const database = (await input.question('Classroom D1 database ID: ')).trim();
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(database)) throw new Error('Expected a D1 database UUID.');
  const pages = siteUrl((await input.question('Full GitHub Pages student URL: ')).trim());
  config.account_id = account;
  config.d1_databases[0].database_id = database;
  config.vars.CLASSROOM_PAGES_URL = pages.href;
  await writeFile(new URL('../wrangler.json', import.meta.url), JSON.stringify(config, null, 2)+'\n');
  console.log('Saved the local classroom settings.');
} finally {
  input.close();
}
