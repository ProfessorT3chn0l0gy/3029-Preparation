import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes, createHash} from 'node:crypto';
import {buildPages} from '../scripts/pages-config.js';
import {handle} from '../src/api.js';
import {database} from '../src/node.js';

test('Pages output contains the complete student arena and hosted sign-in entrance', async t => {
  const output = await mkdtemp(join(tmpdir(), 'arena-pages-'));
  t.after(() => rm(output, {recursive: true, force: true}));
  await buildPages(output, 'https://class.example');
  const files = await readdir(output);
  assert.ok(files.includes('arena.html'));
  assert.ok(!files.includes('instructor') && !files.includes('authorize.html'));
  const html = await readFile(join(output, 'index.html'), 'utf8');
  assert.match(html, /id="open-signin"/);
  assert.doesNotMatch(html, /type="password"/);
  assert.match(await readFile(join(output,'config.js'),'utf8'), /https:\/\/class\.example/);
  await assert.rejects(buildPages(output, 'https://class.example/api'));
});

test('A student returns to their Pages project, resumes after a restart, and appears in reports', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'arena-disk-'));
  const dbPath = join(folder, 'class.sqlite');
  const api = 'https://class.example';
  const pages = 'https://teacher.github.io';
  const entry = pages + '/nocti-3029/';
  const env = {DB: database(dbPath), INSTRUCTOR_PASSWORD: randomBytes(18).toString('hex'), CLASSROOM_PAGES_URL: entry};
  t.after(async () => {env.DB.con.close(); await rm(folder, {recursive:true, force:true});});

  const call = async (path, {origin=api, body, token, status=200}={}) => {
    const headers = {Origin:origin};
    if (token) headers.Authorization='Bearer '+token;
    if (body) headers['Content-Type']='application/json';
    const res = await handle(new Request(api+'/api'+path, {
      method:body?'POST':'GET', headers, body:body?JSON.stringify(body):undefined
    }), env);
    assert.equal(res.status, status, path);
    return res.json();
  };
  const admin = (await call('/login/instructor', {body:{pin:env.INSTRUCTOR_PASSWORD}})).token;
  const credentials = {number:'0099',pin: String(100000 + Math.floor(Math.random()*900000))};
  await call('/admin/students', {token:admin,body:{...credentials,section:'Demo'}});
  const begin = async () => {
    const verifier = randomBytes(32).toString('hex');
    const challenge = createHash('sha256').update(verifier).digest('hex');
    const {returnTo} = await call('/pages/authorize', {body:{...credentials,challenge}});
    const target = new URL(returnTo);
    assert.equal(target.origin+target.pathname,entry);
    assert.equal(target.search,'');
    const code = new URLSearchParams(target.hash.slice(1)).get('code');
    assert.ok(code);
    return {verifier,code};
  };
  const redeem = async (body,status=200) => call('/pages/redeem', {origin:pages,body,status});
  const first=await begin();
  const session=(await redeem(first)).token;
  await redeem(first,401);
  const id=crypto.randomUUID();
  const exam=await call('/attempts', {origin:pages,token:session,body:{mode:'core',id}});
  assert.equal(new Set(exam.plan).size,225);
  await call('/attempts/'+id+'/answer',{origin:pages,token:session,body:{pos:0,item:exam.plan[0],picked:0}});
  env.DB.con.close();
  env.DB=database(dbPath);
  const other=(await redeem(await begin())).token;
  const me=await call('/me',{origin:pages,token:other});
  assert.equal(me.attempts[0].id,id);
  assert.equal(me.attempts[0].done,1);
  const roster=await call('/admin/roster',{token:admin});
  assert.equal(roster[0].progress,'1/225');
  const old=await begin();
  await call('/admin/pin',{token:admin,body:{...credentials,pin:'1234567'}});
  await redeem(old,401);
  await call('/me',{origin:pages,token:other,status:401});
});
