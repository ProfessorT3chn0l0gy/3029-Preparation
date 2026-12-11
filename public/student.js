const {api,el,esc,url,token,hasStudent,mode,date,duration}=ArenaNet;ArenaNet.pixel();
let timer;
async function show(){
 const me=await api('/me');el('gate').hidden=true;el('account').hidden=false;el('signout').hidden=false;el('identity').textContent=me.section+' · Student '+me.student;
 const href=a=>'arena.html?attempt='+encodeURIComponent(a.id);
 const open=me.attempts.find(a=>!a.ended);
 el('resume').innerHTML=open?'<section class="panel row between"><div><b>'+esc(mode(open.mode))+'</b><div>'+open.done+' of '+open.total+' answered</div></div><a class="button" href="'+href(open)+'">Resume attempt</a></section>':'';
 el('history').innerHTML=me.attempts.length?'<div class="scroll"><table><thead><tr><th>Activity</th><th>Started</th><th>Progress</th><th>Score</th><th>Active time</th><th></th></tr></thead><tbody>'+me.attempts.map(a=>'<tr><td>'+esc(mode(a.mode))+'</td><td>'+esc(date(a.started))+'</td><td>'+a.done+' / '+a.total+'</td><td>'+(a.ended?a.score+' / '+a.done:'In progress')+'</td><td>'+duration(a.active_ms)+'</td><td><a href="'+href(a)+'">'+(a.ended?'Review':'Resume')+'</a></td></tr>').join('')+'</tbody></table></div>':'<p class="hint">Your first saved attempt will appear here.</p>';
 if(!timer)timer=ArenaNet.clock(()=>({phase:'study',pos:-1}));
}
if(el('login'))el('login').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;try{const r=await api('/login/student',{body:Object.fromEntries(new FormData(f))});token('student',r.token);f.reset();await show();}catch(x){el('loginMsg').textContent=x.message;}finally{b.disabled=false;}};
el('signout').onclick=async()=>{try{if(timer)await timer.stop();await api('/logout',{body:{}});}finally{token('student','');location.replace(url('index.html'));}};
document.querySelectorAll('[data-new]').forEach(b=>{let id;b.onclick=async()=>{b.disabled=true;try{id||=crypto.randomUUID();const a=await api('/attempts',{body:{id,mode:b.dataset.new}});location.assign(url('arena.html?attempt='+a.id));}catch(x){el('status').textContent=x.message;b.disabled=false;}};});
async function start(){
 if(window.classroomPagesLogin)await window.classroomPagesLogin();
 if(hasStudent())await show();
}
start().catch(e=>{el('loginMsg').textContent=e.message;});
