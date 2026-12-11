import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFile,stat} from 'node:fs/promises';
import {mkdirSync,readFileSync} from 'node:fs';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {handle} from './api.js';
import {siteUrl} from './site-url.js';
const root=fileURLToPath(new URL('../',import.meta.url));
export function database(file){
 if(file!==':memory:')mkdirSync(dirname(resolve(file)),{recursive:true});
 const con=new DatabaseSync(file);con.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
 con.exec(readFileSync(resolve(root,'migrations/0001.sql'),'utf8'));
 return {con,prepare(sql){return {bind(...args){return {
  first:()=>con.prepare(sql).get(...args)||null, all:()=>({results:con.prepare(sql).all(...args)}),
  run:()=>({meta:con.prepare(sql).run(...args)})};}};},
  batch(items){con.exec('BEGIN IMMEDIATE');try{const out=items.map(i=>i.run());con.exec('COMMIT');return out;}catch(e){con.exec('ROLLBACK');throw e;}}};
}
export function serve(env){
 const publicRoot=resolve(root,'public');
 const publicOrigin=process.env.PUBLIC_API_ORIGIN;
 return createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://'+req.headers.host);
   if(req.method==='GET' && u.pathname==='/healthz'){
    try {
     await env.DB.prepare('SELECT 1 AS ready').bind().first();
     res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end('Ready');
    } catch {
     res.writeHead(503,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end('Database unavailable');
    }
    return;
   }
   if(req.method==='GET' && env.CLASSROOM_PAGES_URL && ['/', '/index.html'].includes(u.pathname)){
    res.writeHead(302,{'Location':env.CLASSROOM_PAGES_URL,'Cache-Control':'no-store'});res.end();return;
   }
   if(u.pathname.startsWith('/api/')){
    const chunks=[];let length=0;for await(const c of req){length+=c.length;if(length>18000){res.writeHead(413);res.end();return;}chunks.push(c);}
    const external=publicOrigin?new URL(u.pathname+u.search,publicOrigin):u;
    const request=new Request(external,{method:req.method,headers:req.headers,...(['POST','PUT'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
    const ans=await handle(request,env,req.socket.remoteAddress||'local');res.writeHead(ans.status,Object.fromEntries(ans.headers));res.end(Buffer.from(await ans.arrayBuffer()));return;
   }
   const rel=decodeURIComponent(u.pathname);let file=resolve(publicRoot,'.'+rel);
   if(!file.startsWith(publicRoot+sep)&&file!==publicRoot){res.writeHead(404);res.end();return;}
   if((await stat(file)).isDirectory())file=resolve(file,'index.html');
   const type={'.html':'text/html','.css':'text/css','.js':'text/javascript','.webp':'image/webp'}[extname(file)]||'application/octet-stream';
   res.writeHead(200,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Cache-Control':'no-cache'});res.end(await readFile(file));
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(!process.env.INSTRUCTOR_PASSWORD){console.error('Set INSTRUCTOR_PASSWORD in the host environment or private .env file.');process.exit(1);}
 const env={DB:database(process.env.DATABASE_PATH||resolve(root,'data/arena.sqlite')),INSTRUCTOR_PASSWORD:process.env.INSTRUCTOR_PASSWORD,CLASSROOM_PAGES_URL:process.env.CLASSROOM_PAGES_URL ? siteUrl(process.env.CLASSROOM_PAGES_URL).href : undefined};
 serve(env).listen(Number(process.env.PORT||8787),process.env.HOST||'0.0.0.0',()=>console.log('Arena is listening on port '+(process.env.PORT||8787)));
}
