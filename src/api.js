import catalog from './catalog.js';
const {list,units}=catalog;
const bank=Object.keys(list).filter(k=>k.startsWith('q'));
const revision='3029-225.1';
const json=(data,status=200)=>Response.json(data,{status});
class Stop extends Error { constructor(status,message){super(message);this.status=status;} }
const fail=(code,message)=>{throw new Stop(code,message);};
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const enc=new TextEncoder();
const hash=async x=>hex(await crypto.subtle.digest('SHA-256',enc.encode(x)));
const rng=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
async function verifyPin(pin,salt){
 const key=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256));
}
async function keyedPin(pin,salt,secret){
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return 'k1:'+hex(await crypto.subtle.sign('HMAC',key,enc.encode(salt+'|'+pin)));
}
function equal(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
function mix(array){const a=[...array];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(x);
const number=x=>typeof x==='string'&&/^\d{2,16}$/.test(x);
const attemptCols='t.id,t.student,t.mode,t.started,t.updated,t.ended,t.done,t.score,json_array_length(t.plan) total,COALESCE((SELECT SUM(ms) FROM activity v WHERE v.student=t.student AND v.attempt=t.id),0) active_ms';
function csv(rows,cols,includeHeader=true){
 const field=v=>{let s=String(v??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const lines=rows.map(r=>cols.map(k=>r[k]));
 if(includeHeader)lines.unshift(cols);
 return (includeHeader?'\uFEFF':'')+lines.map(r=>r.map(field).join(',')).join('\r\n');
}
function grade(q,picked){
 if(q.o){if(!Number.isInteger(picked)||picked<0||picked>=q.o.length)fail(400,'Choose a listed answer.');return Number(picked===q.a);}
 if(!picked||typeof picked.value!=='string'||picked.value.length>45||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(picked.value)||!Object.hasOwn(units[q.u],picked.unit))fail(400,'Enter a number and select the unit.');
 const value=Number(picked.value)*units[q.u][picked.unit]/units[q.u][q.u];if(!Number.isFinite(value))fail(400,'Enter a finite reading.');
 return Number(Math.abs(value-q.r)<=Math.max(1e-9,.01*Math.abs(q.r)));
}
function labelAnswer(k,raw){const q=list[k],v=JSON.parse(raw);return q.o?q.o[v]:v.value+' '+v.unit;}
function planFor(mode,ids){
 if(['core','rehearsal'].includes(mode))return mix(bank);
 if(['bench-A','bench-B'].includes(mode))return mix(Array.from({length:12},(_,i)=>mode.at(-1)+i));
 if(mode==='workout')return mix(Array.from({length:6},(_,i)=>'W'+i+'-'+(2+Math.floor(Math.random()*10))));
 if(!Array.isArray(ids)||!ids.length||ids.length>225||new Set(ids).size!==ids.length||!ids.every(k=>Object.hasOwn(list,k)&&(mode==='bench-coach'?k.startsWith('C'):k.startsWith('q'))))fail(400,'Invalid practice selection.');
 if(!/^[a-zA-Z0-9 &()/·’.,–-]{1,65}$/.test(mode))fail(400,'Unknown practice mode.');
 return mix(ids);
}
export async function handle(request,env,ip='local'){
 const url=new URL(request.url),path=url.pathname.slice(4),origin=request.headers.get('Origin');
 const pagesOrigin=env.CLASSROOM_PAGES_URL ? new URL(env.CLASSROOM_PAGES_URL).origin : undefined;
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
 if(origin && origin!==url.origin && origin!==pagesOrigin)return new Response('Origin unavailable',{status:403,headers});
 if(origin)headers['Access-Control-Allow-Origin']=origin;
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'}});
 const db=env.DB,stmt=(sql,...args)=>db.prepare(sql).bind(...args),one=(sql,...args)=>stmt(sql,...args).first(),rows=async(sql,...args)=>(await stmt(sql,...args).all()).results;
 const now=Date.now();
 let body;
 async function input(){if(body)return body;if(!request.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'Send JSON.');const s=await request.text();if(s.length>16000)fail(413,'Request too large.');try{body=JSON.parse(s);}catch{fail(400,'Invalid request.');}if(!body||Array.isArray(body)||typeof body!=='object')fail(400,'Invalid request.');return body;}
 async function session(role){
  const token=request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];if(!token)fail(401,'Sign in to continue.');
  const s=await one('SELECT * FROM sessions WHERE token=? AND expires>?',await hash(token),now);
  if(!s)fail(401,'Your session ended. Sign in again.');if(role && s.role!==role)fail(403,'Instructor sign-in required.');return s;
 }
 async function limit(key,max){
  const id=await hash(key),window=900000;
  const rec=await one('INSERT INTO limits(id,hits,until_ms) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET hits=CASE WHEN until_ms<=? THEN 1 ELSE hits+1 END,until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END RETURNING hits',id,now+window,now,now);
  if(rec.hits>max)fail(429,'Too many sign-in attempts. Try again in 15 minutes.');return id;
 }
 async function login(role, forPages=false){
  const p=await input(),pin=String(p.pin||'');if(pin.length>160)fail(400,'Invalid sign-in.');
  await limit(role+'-ip-'+ip,role==='teacher'?12:160);
  let user=null, gate;
  if(role==='teacher'){
   gate=await limit('teacher-global',25);
   if(!env.INSTRUCTOR_PASSWORD)fail(503,'The host has not configured instructor sign-in.');
   if(!equal(await hash(pin),await hash(env.INSTRUCTOR_PASSWORD)))fail(401,'Incorrect sign-in.');
  }else{
   if(!number(p.number))fail(401,'Incorrect student number or PIN.');
   gate=await limit('student-'+p.number,12);const student=await one('SELECT * FROM students WHERE number=?',p.number);
   const useKey=student ? student.verifier.startsWith('k1:') : Boolean(env.PIN_KEY);
   const salt=student?.salt||'unassigned-student';
   const test=useKey ? await keyedPin(pin,salt,env.PIN_KEY) : await verifyPin(pin,salt);
   if(!student||!equal(test,student.verifier))fail(401,'Incorrect student number or PIN.');user=student.number;
  }
  if(forPages){
   if(!/^[a-f0-9]{64}$/.test(p.challenge||''))fail(400,'Open sign-in again from the classroom page.');
   const code=rng(32);
   await db.batch([
    stmt('DELETE FROM limits WHERE id=? OR until_ms<=?',gate,now),
    stmt('DELETE FROM page_codes WHERE expires<=?',now),
    stmt('INSERT INTO page_codes(code,challenge,student,expires) VALUES(?,?,?,?)',await hash(code),p.challenge,user,now+90000)
   ]);
   const back=new URL(env.CLASSROOM_PAGES_URL);
   back.hash=new URLSearchParams({code}).toString();
   return json({returnTo:back.href});
  }
  const token=rng(32);
  await db.batch([stmt('DELETE FROM limits WHERE id=? OR until_ms<=?',gate,now),stmt('DELETE FROM sessions WHERE expires<=?',now),stmt('INSERT INTO sessions VALUES(?,?,?,?)',await hash(token),role,user,now+(role==='teacher'?1800000:28800000))]);
  return json({token,number:user});
 }
 async function owned(id,student){const a=await one('SELECT * FROM attempts WHERE id=? AND student=?',id,student);if(!a)fail(404,'Attempt unavailable.');return a;}
 async function detail(a){
  const answers=await rows('SELECT pos,item,picked,correct,at FROM answers WHERE attempt=? ORDER BY pos',a.id);
  return {...a,plan:JSON.parse(a.plan),answers:answers.map(x=>({...x,picked:JSON.parse(x.picked)}))};
 }
 async function roster(section){
  return rows(`SELECT s.number,s.section,s.created,(SELECT COUNT(*) FROM attempts t WHERE t.student=s.number) attempts,(SELECT COUNT(*) FROM attempts t WHERE t.student=s.number AND ended IS NOT NULL) completed,
  (SELECT MAX(updated) FROM attempts t WHERE t.student=s.number) last_attempt,(SELECT MAX(last) FROM focus f WHERE f.student=s.number) last_activity,
  COALESCE((SELECT SUM(ms) FROM activity v WHERE v.student=s.number),0) active_ms,
  (SELECT mode FROM attempts t WHERE student=s.number ORDER BY updated DESC,started DESC LIMIT 1) latest_mode,
  (SELECT done||'/'||json_array_length(plan) FROM attempts t WHERE student=s.number ORDER BY updated DESC,started DESC LIMIT 1) progress,
  (SELECT score||'/'||done FROM attempts t WHERE student=s.number AND mode='rehearsal' AND ended IS NOT NULL ORDER BY ended DESC LIMIT 1) rehearsal FROM students s WHERE (?='' OR section=?) ORDER BY section,number`,section,section);
 }
 async function analysis(section,student=''){
  const raw=await rows(`SELECT f.item,f.picked,count(*) n,sum(f.correct) correct FROM first_answers f JOIN students s ON s.number=f.student
    WHERE (?='' OR s.section=?) AND (?='' OR f.student=?) GROUP BY f.item,f.picked`,section,section,student,student);
  const grouped=new Map();
  for(const r of raw){const q=list[r.item];if(!q)continue;const g=grouped.get(r.item)||{item:r.item,question:q.q,subject:q.domain,skill:q.skill,students:0,right:0,choices:[]};g.students+=r.n;g.right+=r.correct;g.choices.push({answer:labelAnswer(r.item,r.picked),n:r.n,right:r.correct});grouped.set(r.item,g);}
  return [...grouped.values()].sort((x,y)=>(y.students-y.right)-(x.students-x.right)||x.item.localeCompare(y.item,undefined,{numeric:true}));
 }
 async function run(){
  const post=request.method==='POST';if(!post&&request.method!=='GET')fail(405,'Method unavailable.');
  if(post&&path==='/pages/authorize'){
   if(!env.CLASSROOM_PAGES_URL || origin!==url.origin)fail(403,'Open sign-in from the class service.');
   return login('student',true);
  }
  if(post&&path==='/pages/redeem'){
   if(!env.CLASSROOM_PAGES_URL || origin!==pagesOrigin)fail(403,'Open the classroom Pages address.');
   const {code,verifier}=await input();
   if(![code,verifier].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)))fail(400,'Start sign-in again.');
   const token=rng(32), codeHash=await hash(code), challenge=await hash(verifier);
   const result=await db.batch([
    stmt('DELETE FROM sessions WHERE expires<=?',now),
    stmt("INSERT INTO sessions(token,role,student,expires) SELECT ?, 'student', student, ? FROM page_codes WHERE code=? AND challenge=? AND expires>?",await hash(token),now+28800000,codeHash,challenge,now),
    stmt('DELETE FROM page_codes WHERE code=? AND challenge=?',codeHash,challenge)
   ]);
   if(!result[1].meta.changes)fail(401,'This sign-in expired. Sign in again.');
   return json({token});
  }
  if(post&&(path==='/login/student'||path==='/login/instructor') && origin && origin!==url.origin)fail(403,'Enter credentials on the class service.');
  if(post&&path==='/login/student')return login('student');
  if(post&&path==='/login/instructor')return login('teacher');
  if(post&&path==='/logout'){const s=await session();await stmt('DELETE FROM sessions WHERE token=?',s.token).run();return json({ok:true});}
  if(path.startsWith('/admin/')){
   if(origin && origin!==url.origin)fail(403,'Open the instructor page on the class service.');
   await session('teacher');const section=url.searchParams.get('section')||'';
   if(!post&&path==='/admin/roster')return json(await roster(section));
   if(!post&&path==='/admin/analysis')return json(await analysis(section));
   if(post&&(path==='/admin/students'||path==='/admin/pin')){
    const p=await input();if(!number(p.number)||!/^\d{4,12}$/.test(p.pin||''))fail(400,'Use a 2–16 digit student number and a 4–12 digit PIN.');
    const salt=rng(16),verifier=env.PIN_KEY ? await keyedPin(p.pin,salt,env.PIN_KEY) : await verifyPin(p.pin,salt);
    if(path==='/admin/pin'){const r=await db.batch([stmt('UPDATE students SET salt=?,verifier=? WHERE number=?',salt,verifier,p.number),stmt("DELETE FROM sessions WHERE student=?",p.number),stmt("DELETE FROM page_codes WHERE student=?",p.number)]);if(!r[0].meta.changes)fail(404,'Student unavailable.');}
    else {const group=String(p.section||'').trim();if(!group||group.length>60)fail(400,'Enter a class section, up to 60 characters.');const r=await stmt('INSERT INTO students VALUES(?,?,?,?,?) ON CONFLICT(number) DO NOTHING',p.number,group,salt,verifier,now).run();if(!r.meta.changes)fail(409,'That student number is already assigned.');}
    return json({ok:true});
   }
   const sn=path.match(/^\/admin\/students\/(\d+)$/),an=path.match(/^\/admin\/attempts\/([a-f0-9-]+)$/);
   if(!post&&sn){const student=await one('SELECT number,section FROM students WHERE number=?',sn[1]);if(!student)fail(404,'Student unavailable.');return json({student,attempts:await rows('SELECT '+attemptCols+' FROM attempts t WHERE t.student=? ORDER BY started DESC',sn[1]),skills:await analysis('',sn[1])});}
   if(!post&&an){const a=await one('SELECT * FROM attempts WHERE id=?',an[1]);if(!a)fail(404,'Unknown attempt.');const d=await detail(a);const times=await rows('SELECT pos,phase,ms FROM activity WHERE attempt=?',a.id);return json({attempt:a.id,student:a.student,mode:a.mode,started:a.started,ended:a.ended,answers:d.answers.map(x=>({...x,text:list[x.item].q,choice:labelAnswer(x.item,JSON.stringify(x.picked)),subject:list[x.item].domain,skill:list[x.item].skill})),times});}
   if(!post&&path==='/admin/export'){
    const type=url.searchParams.get('report');let data,columns,after=null,next=null;
    if(type==='roster'){data=await roster(section);columns=['number','section','attempts','completed','latest_mode','progress','rehearsal','active_ms','last_attempt','last_activity'];}
    else if(type==='attempts'){data=await rows('SELECT '+attemptCols+',s.section FROM attempts t JOIN students s ON s.number=t.student WHERE (?=\'\' OR s.section=?) ORDER BY t.started',section,section);columns=['student','section','id','mode','started','updated','ended','done','total','score','active_ms'];}
    else if(type==='answers'){
     if(url.searchParams.has('after')){
      after=Number(url.searchParams.get('after'));
      if(!Number.isSafeInteger(after)||after<0)fail(400,'Invalid export position.');
     }
     const found=await rows(`SELECT z.seq,t.student,s.section,t.id,t.mode,z.pos,z.at,z.item,z.picked,z.correct,
      NOT EXISTS(SELECT 1 FROM answers earlier JOIN attempts prior ON prior.id=earlier.attempt
                 WHERE earlier.item=z.item AND earlier.seq<z.seq AND prior.student=t.student) first_exposure,
      COALESCE((SELECT SUM(ms) FROM activity v WHERE v.student=t.student AND v.attempt=t.id AND v.pos=z.pos AND v.phase='answer'),0) answer_ms,
      COALESCE((SELECT SUM(ms) FROM activity v WHERE v.student=t.student AND v.attempt=t.id AND v.pos=z.pos AND v.phase='review'),0) review_ms
      FROM answers z JOIN attempts t ON t.id=z.attempt JOIN students s ON s.number=t.student
      WHERE z.seq>? AND (?='' OR s.section=?) ORDER BY z.seq LIMIT ?`,after||0,section,section,after===null?-1:101);
     if(after!==null && found.length>100){found.pop();next=found[found.length-1].seq;}
     data=found.map(z=>({...z,position:z.pos+1,submitted:new Date(z.at).toISOString(),question:list[z.item].q,subject:list[z.item].domain,skill:list[z.item].skill,answer:labelAnswer(z.item,z.picked),answer_seconds:Math.round(z.answer_ms/1000),review_seconds:Math.round(z.review_ms/1000)}));
     columns=['student','section','id','mode','position','submitted','item','question','subject','skill','answer','correct','first_exposure','answer_seconds','review_seconds'];
    }
    else if(type==='first-answers'){data=(await analysis(section)).flatMap(q=>q.choices.map(c=>({item:q.item,question:q.question,subject:q.subject,skill:q.skill,students:q.students,right:q.right,choice:c.answer,chosen:c.n})));columns=['item','question','subject','skill','students','right','choice','chosen'];}
    else fail(400,'Choose an export.');
    for(const r of data){for(const k of ['started','updated','ended','last_attempt','last_activity'])if(r[k])r[k]=new Date(r[k]).toISOString();if('active_ms' in r)r.active_minutes=+(r.active_ms/60000).toFixed(2);}
    columns=columns.map(c=>c==='active_ms'?'active_minutes':c);
    return new Response(csv(data,columns,!after),{headers:{...(next?{'X-Next-Answer':String(next)}:{}),'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="arena-'+type+'.csv"'}});
   }
   fail(404,'Unknown instructor action.');
  }
  const s=await session('student'),student=s.student;
  if(path==='/notes'){
   if(!post)return json({text:(await one('SELECT body FROM notes WHERE student=?',student))?.body||''});
   const p=await input();if(typeof p.text!=='string'||p.text.length>6000)fail(400,'Keep notes to 6,000 characters.');
   await stmt('INSERT INTO notes VALUES(?,?) ON CONFLICT(student) DO UPDATE SET body=excluded.body',student,p.text).run();return json({ok:true});
  }
  if(!post&&path==='/me')return json({student,section:(await one('SELECT section FROM students WHERE number=?',student)).section,attempts:await rows('SELECT '+attemptCols+' FROM attempts t WHERE student=? ORDER BY started DESC',student)});
  if(post&&path==='/attempts'){
   const p=await input();if(!uuid(p.id)||typeof p.mode!=='string')fail(400,'Invalid attempt.');
   const plan=planFor(p.mode,p.ids);
   await stmt('INSERT INTO attempts(id,student,mode,plan,version,started,updated) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',p.id,student,p.mode,JSON.stringify(plan),revision,now,now).run();
   const a=await owned(p.id,student);if(a.mode!==p.mode)fail(409,'Attempt already exists.');return json(await detail(a));
  }
  const match=path.match(/^\/attempts\/([a-f0-9-]+)(\/answer)?$/);
  if(match){const a=await owned(match[1],student);
   if(!post&&!match[2])return json(await detail(a));
   if(post&&match[2]){
    const p=await input(),plan=JSON.parse(a.plan);if(!Number.isInteger(p.pos)||p.pos<0||p.item!==plan[p.pos]||!Object.hasOwn(list,p.item))fail(409,'Reload the latest saved question.');
    const q=list[p.item],ok=grade(q,p.picked),picked=JSON.stringify(q.o?p.picked:{value:p.picked.value,unit:p.picked.unit});
    if(p.pos<a.done){const old=await one('SELECT picked FROM answers WHERE attempt=? AND pos=?',a.id,p.pos);if(old?.picked!==picked)fail(409,'Another device already answered this question. Reload to continue.');return json({done:a.done,ended:a.ended,plan});}
    if(p.pos!==a.done||a.ended)fail(409,'Reload the latest saved question.');
    const retry=a.mode==='workout'&&p.pos<6&&!ok?p.item.split('-')[0]+'-'+(2+(Number(p.item.split('-')[1])-2+5)%10):null;
    await stmt('INSERT INTO answers(attempt,pos,item,picked,correct,at,retry_item) VALUES(?,?,?,?,?,?,?) ON CONFLICT(attempt,pos) DO NOTHING',a.id,p.pos,p.item,picked,ok,now,retry).run();
    const latest=await one('SELECT t.done,t.ended,t.plan,z.picked FROM attempts t JOIN answers z ON z.attempt=t.id AND z.pos=? WHERE t.id=?',p.pos,a.id);
    if(latest.picked!==picked)fail(409,'Another device saved a different answer. Reload to continue.');
    return json({done:latest.done,ended:latest.ended,plan:JSON.parse(latest.plan)});
   }
  }
  if(post&&path==='/time'){
   const p=await input();if(!uuid(p.view)||!['claim','tick','stop'].includes(p.action)||!['answer','review','study'].includes(p.phase))fail(400,'Invalid activity.');
   let attempt=p.attempt||'',pos=Number.isInteger(p.pos)?p.pos:-1;if(attempt){const a=await owned(attempt,student);if(pos< -1||pos>=JSON.parse(a.plan).length)fail(400,'Invalid activity position.');}else pos=-1;
   const writes=[stmt(`INSERT INTO activity(student,attempt,pos,phase,ms) SELECT student,COALESCE(attempt,''),COALESCE(pos,-1),phase,?-last FROM focus WHERE student=? AND view=? AND ?-last BETWEEN 1 AND 45000 ON CONFLICT(student,attempt,pos,phase) DO UPDATE SET ms=ms+excluded.ms`,now,student,p.view,now)];
   if(p.action==='claim')writes.push(stmt('INSERT INTO focus VALUES(?,?,?,?,?,?) ON CONFLICT(student) DO UPDATE SET view=excluded.view,attempt=excluded.attempt,pos=excluded.pos,phase=excluded.phase,last=excluded.last',student,p.view,attempt,pos,p.phase,now));
   else writes.push(stmt('UPDATE focus SET view=?,attempt=?,pos=?,phase=?,last=? WHERE student=? AND view=?',p.action==='stop'?'':p.view,attempt,pos,p.phase,now,student,p.view));
   await db.batch(writes);return json({ok:true});
  }
  fail(404,'Unknown action.');
 }
 try{const response=await run();const h=new Headers(response.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);return new Response(response.body,{status:response.status,headers:h});}
 catch(e){const status=e.status||500;return new Response(JSON.stringify({error:status===500?'The server could not save this request. Please retry.':e.message}),{status,headers:{...headers,'Content-Type':'application/json'}});}
}
