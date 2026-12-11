import {test} from 'node:test';
import assert from 'node:assert/strict';
import {database} from '../src/node.js';
import {handle} from '../src/api.js';
import catalog from '../src/catalog.js';
test('Two devices, roster authorization, first responses, active minutes and exports',async()=>{
 const DB=database(':memory:'),env={DB,INSTRUCTOR_PASSWORD:crypto.randomUUID(),CLASSROOM_PAGES_URL:'https://class.github.io/nocti-3029/'};
 async function send(path,token,body,expected=200){
  const req=new Request('https://api.example/api'+path,{method:body?'POST':'GET',headers:{Origin:'https://api.example',...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const r=await handle(req,env,'lab');const raw=await r.text();assert.equal(r.status,expected,path+' '+raw.slice(0,160));assert.equal(r.headers.get('Access-Control-Allow-Origin'),'https://api.example');return r.headers.get('Content-Type').includes('json')?JSON.parse(raw):raw;
 }
 await send('/admin/roster','',null,401);
 const admin=(await send('/login/instructor','',{pin:env.INSTRUCTOR_PASSWORD})).token;
 for(const num of ['0012','0035'])await send('/admin/students',admin,{number:num,pin:'740186',section:'EET 127'});
 await send('/admin/students',admin,{number:'0012',pin:'740186',section:'EET 127'},409);
 const login=async number=>(await send('/login/student','',{number,pin:'740186'})).token;
 const s1=await login('0012'),s2=await login('0012'),other=await login('0035');
 await send('/admin/roster',s1,null,403);
 const id=crypto.randomUUID(),a=await send('/attempts',s1,{id,mode:'rehearsal'});
 assert.equal(a.plan.length,225);assert.equal(new Set(a.plan).size,225);
 const k=a.plan[0],key=catalog.list[k].a,wrong=(key+1)%catalog.list[k].o.length;
 const ans={pos:0,item:k,picked:wrong};await send('/attempts/'+id+'/answer',s1,ans);await send('/attempts/'+id+'/answer',s1,ans);
 await send('/attempts/'+id+'/answer',s2,{...ans,picked:key},409);
 await send('/attempts/'+id,other,null,404);const resumed=await send('/attempts/'+id,s2);
 assert.equal(resumed.done,1);assert.deepEqual(a.plan,resumed.plan);
 for(let i=1;i<a.plan.length;i++)await send('/attempts/'+id+'/answer',s2,{pos:i,item:a.plan[i],picked:catalog.list[a.plan[i]].a});
 const full=await send('/attempts/'+id,s1);assert.equal(full.score,224);assert.ok(full.ended);
 const another=await send('/attempts',s1,{id:crypto.randomUUID(),mode:'Practice',ids:[k]});
 await send('/attempts/'+another.id+'/answer',s1,{pos:0,item:k,picked:key});
 const third=await send('/attempts',other,{id:crypto.randomUUID(),mode:'Practice',ids:[k]});
 await send('/attempts/'+third.id+'/answer',other,{pos:0,item:k,picked:key});
 const data=await send('/admin/analysis',admin),stat=data.find(x=>x.item===k);assert.equal(stat.students,2);assert.equal(stat.right,1);
 const v=crypto.randomUUID(),p={view:v,attempt:id,pos:0,phase:'answer',action:'claim'};await send('/time',s1,p);
 DB.con.prepare('UPDATE focus SET last=last-15000 WHERE student=?').run('0012');await send('/time',s1,{...p,action:'tick'});
 const view2=crypto.randomUUID();await send('/time',s2,{...p,view:view2});
 DB.con.prepare('UPDATE focus SET last=last-300000 WHERE student=?').run('0012');await send('/time',s2,{...p,view:view2,action:'tick'});await send('/time',s1,{...p,action:'tick'});
 const [row]=await send('/admin/roster?section=EET%20127',admin);assert.equal(row.completed,2);assert.equal(row.rehearsal,'224/225');assert.ok(row.active_ms>=15000&&row.active_ms<20000);
 const csv=await send('/admin/export?report=attempts',admin);assert.ok(csv.includes('active_minutes'));assert.ok(csv.includes(id));
 const responses=await send('/admin/export?report=answers',admin);assert.ok(responses.includes('first_exposure'));assert.ok(responses.includes('answer_seconds'));assert.equal(responses.split('\r\n').length,228);
 let cursor='0';const parts=[];
 do{
  const page=await handle(new Request('https://api.example/api/admin/export?report=answers&after='+cursor,{headers:{Authorization:'Bearer '+admin}}),env);
  assert.equal(page.status,200);parts.push(await page.text());cursor=page.headers.get('X-Next-Answer');
 }while(cursor);
 assert.equal(parts.length,3);assert.equal(parts.join('\r\n'),responses);
 await send('/notes',s1,{text:'Check cell polarity.'});assert.equal((await send('/notes',s2)).text,'Check cell polarity.');assert.equal((await send('/notes',other)).text,'');
 const qi=await send('/admin/export?report=first-answers',admin);assert.ok(qi.includes('choice'));
 const snapshot=await send('/admin/attempts/'+id,admin);assert.equal(snapshot.answers.length,225);assert.equal(snapshot.student,'0012');
 await send('/admin/pin',admin,{number:'0012',pin:'829153'});await send('/me',s1,null,401);await send('/me',s2,null,401);
 const w=await send('/attempts',other,{id:crypto.randomUUID(),mode:'workout'});for(let i=0;i<6;i++){const q=catalog.list[w.plan[i]];await send('/attempts/'+w.id+'/answer',other,{pos:i,item:w.plan[i],picked:{value:String(i?q.r:0),unit:q.u}});}
 const rw=await send('/attempts/'+w.id,other);assert.equal(rw.plan.length,7);assert.equal(rw.done,6);assert.ok(!rw.ended);const q=catalog.list[rw.plan[6]];
 await send('/attempts/'+w.id+'/answer',other,{pos:6,item:rw.plan[6],picked:{value:String(q.r),unit:q.u}});assert.ok((await send('/attempts/'+w.id,other)).ended);
 const denied=await handle(new Request('https://api.example/api/me',{headers:{Origin:'https://unrelated.example'}}),env);assert.equal(denied.status,403);DB.con.close();
});
