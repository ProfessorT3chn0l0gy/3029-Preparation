'use strict';
window.ArenaNet=(()=>{
 const apiBase=window.ARENA_API_ORIGIN||location.origin;
 const base=new URL('.',document.currentScript.src);
 const url=p=>new URL(p,base).href;
 const el=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
 const key='arena.student:'+base.href;
 let teacher='',student=sessionStorage.getItem(key)||'';
 function token(role,value){if(role==='instructor'){teacher=value;return;}student=value;if(value)sessionStorage.setItem(key,value);else sessionStorage.removeItem(key);}
 async function api(path,options={}){
  const role=options.role||'student',auth=role==='instructor'?teacher:student;
  let r;try{r=await fetch(new URL('/api'+path,apiBase),{method:options.body?'POST':'GET',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',headers:{...(auth?{Authorization:'Bearer '+auth}:{}),...(options.body?{'Content-Type':'application/json'}:{})},...(options.body?{body:JSON.stringify(options.body)}:{}),keepalive:!!options.keepalive});}
  catch{throw Error('Could not reach the class server. Check the connection and try again.');}
  if(!r.ok){const p=await r.json().catch(()=>({}));const e=Error(p.error||'The class server is unavailable.');e.status=r.status;if(r.status===401&&!path.startsWith('/login/')){token(role,'');if(role==='student'&&location.pathname.endsWith('arena.html'))location.replace(url('index.html'));}throw e;}
  if(options.filePage)return {part:await r.blob(),next:r.headers.get('X-Next-Answer')};
  if(options.file)return r.blob();try{return await r.json();}catch{throw Error('This site needs a connected Arena API.');}
 }
 const duration=ms=>{const m=Math.floor((ms||0)/60000);return m>=60?Math.floor(m/60)+'h '+m%60+'m':m+'m';};
 const date=t=>t?new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'—';
 const mode=m=>({core:'Complete study exam',rehearsal:'Blueprint rehearsal','bench-A':'DC check · Form A','bench-B':'DC check · Form B','bench-coach':'DC coached practice',workout:'Six-circuit workout','lamp-check':'Battery and lamp check','dc-diagnostic':'Mixed DC diagnostic','dc-practice':'DC practice'}[m]||m||'—');
 function clock(read){
  const view=crypto.randomUUID();let held=false,last=Date.now(),chain=Promise.resolve();
  const send=(action)=>{const payload={...read(),view,action};chain=chain.catch(()=>{}).then(()=>api('/time',{body:payload,keepalive:action==='stop'})).catch(()=>{});};
  function update(action='tick'){
   const active=document.visibilityState==='visible'&&document.hasFocus()&&Date.now()-last<300000;
   if(action==='stop'||!active){if(held)send('stop');held=false;return;}
   if(!held){held=true;send('claim');}else send(action==='claim'?'claim':'tick');
  }
  function interact(){last=Date.now();if(!held)update('claim');}
  for(const event of ['pointerdown','keydown','scroll','touchstart'])addEventListener(event,interact,{passive:true});
  document.addEventListener('visibilitychange',()=>document.hidden?update('stop'):interact());
  addEventListener('focus',()=>{last=Date.now();update('claim');});addEventListener('blur',()=>update('stop'));
  addEventListener('pagehide',()=>update('stop'));setInterval(()=>update(),15000);update();
  return {step:()=>update(),stop:()=>{update('stop');return chain;}};
 }
 function pixel(){const a=document.createElement('a');a.href=new URL('/instructor/',apiBase).href;a.className='instructor-dot';a.setAttribute('aria-label','Instructor sign-in');document.body.append(a);}
 return {api,esc,el,url,mode,duration,date,clock,token,pixel,hasStudent:()=>Boolean(student)};
})();
