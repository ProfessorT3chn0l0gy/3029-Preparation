import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve, join} from 'node:path';
import {siteUrl} from '../src/site-url.js';

const source = fileURLToPath(new URL('../public/', import.meta.url));
export async function buildPages(output, serviceOrigin, options = {}) {
  const api = siteUrl(serviceOrigin, {originOnly: true, allowLocal: options.allowLocal}).origin;
  await mkdir(output, {recursive: true});
  for (const name of ['.nojekyll', 'arena.html', 'bridge.js', 'common.js', 'student.js', 'pages-login.js', 'portal.css', 'component.webp']) {
    await copyFile(join(source, name), join(output, name));
  }
  const entry = await readFile(join(source, 'index.html'), 'utf8');
  const start = entry.indexOf('<!-- sign-in:start -->');
  const endMarker = '<!-- sign-in:end -->';
  const end = entry.indexOf(endMarker);
  if (start < 0 || end < start) throw new Error('Missing student sign-in section in the workspace template.');
  const signIn = '<div class="access"><h2>Student sign-in</h2><p>Have your assigned number and PIN ready.</p><button id="open-signin">Student sign-in</button><p id="loginMsg" class="msg" role="status"></p></div>';
  const html = (entry.slice(0, start) + signIn + entry.slice(end + endMarker.length))
    .replace('<script defer src="student.js">', '<script defer src="pages-login.js"></script><script defer src="student.js">');
  await writeFile(join(output, 'index.html'), html);
  await writeFile(join(output, 'config.js'), 'window.ARENA_API_ORIGIN=' + JSON.stringify(api) + ';\n');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildPages(fileURLToPath(new URL('../dist/', import.meta.url)), process.env.ARENA_API_URL);
}
