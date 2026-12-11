'use strict';
const {el,esc,url,mode,date,duration}=ArenaNet;
let view='roster', detailId='',generation=0;
const admin=(p,opts={})=>ArenaNet.api(p,{role:'instructor',...opts});
const filter=()=>'?section='+encodeURIComponent(el('section').value);
const table=(labels,body)=>'<div class="scroll"><table><thead><tr>'+labels.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+body.join('')+'</tbody></table></div>';
const cell=s=>'<td>'+s+'</td>',row=(...values)=>'<tr>'+values.map(cell).join('')+'</tr>';
const btn=(s,act,id)=>'<button class="link" data-act="'+act+'" data-id="'+esc(id)+'">'+esc(s)+'</button>';
const pct=(n,d)=>d?Math.round(100*n/d)+'%':'—';
function skills(items,field){
 const map=new Map();for(const q of items){const key=q[field],s=map.get(key)||{right:0,n:0};s.right+=q.right;s.n+=q.students;map.set(key,s);}
 return [...map].sort((a,b)=>a[1].right/a[1].n-b[1].right/b[1].n).map(([label,s])=>row(esc(label),s.right+' / '+s.n,pct(s.right,s.n)));
}
async function refresh(){
 const gen=++generation;const current=view,qs=filter();let html='';
 el('rTab').setAttribute('aria-pressed',String(view==='roster'));el('qTab').setAttribute('aria-pressed',String(view==='analysis'));
 if(current==='roster'){
  const all=await admin('/admin/roster');
  if(gen!==generation)return;
  const sel=el('section').value,sections=[...new Set(all.map(s=>s.section))];
  el('section').innerHTML='<option value="">All sections</option>'+sections.map(s=>'<option value="'+esc(s)+'">'+esc(s)+'</option>').join('');el('section').value=sel;
  const roster=all.filter(s=>!sel||s.section===sel);
  html='<section class="panel"><h2>Class roster</h2><p class="legend">'+roster.length+' assigned · '+roster.reduce((n,s)=>n+s.completed,0)+' completed attempts</p>'+
  (roster.length?table(['Student','Class','Attempts','Latest activity','Progress','Latest rehearsal','Total active','Last seen'],roster.map(s=>row(btn(s.number,'student',s.number),esc(s.section),s.completed+' / '+s.attempts+' completed',esc(mode(s.latest_mode)),esc(s.progress||'—'),esc(s.rehearsal||'—'),duration(s.active_ms),date(Math.max(s.last_activity||0,s.last_attempt||0))))):'<p>Open <b>Manage student access</b> below to assign the first student number and PIN.</p>')+'</section>';
 }else if(current==='analysis'){
  const data=await admin('/admin/analysis'+qs);
  html='<section class="panel"><h2>First-answer question analysis</h2><p class="legend">Each student contributes one first submitted answer per question across study and rehearsal. Questions appear in order of most first answers missed.</p>'+
  (data.length?table(['Item / question','Subject','Correct / students','First accuracy','Choices selected'],data.map(q=>row('<b>'+esc(q.item)+'</b> · '+esc(q.question),esc(q.subject),q.right+' / '+q.students,pct(q.right,q.students),'<details><summary>'+q.choices.length+' selected</summary>'+q.choices.sort((a,b)=>b.n-a.n).map(c=>'<p>'+esc(c.answer)+' · '+c.n+(c.right?' correct':' missed')+'</p>').join('')+'</details>'))):'<p>No submitted answers for this section yet.</p>')+'</section>';
 }else if(current==='student'){
  const d=await admin('/admin/students/'+encodeURIComponent(detailId));
  const dcForms=['bench-A','bench-B'].map(m=>{const a=d.attempts.find(x=>x.mode===m&&x.ended);return a?a.score+' / '+a.total:'—';});
  html='<section class="panel">'+btn('← Class roster','roster','')+'<h2>Student '+esc(d.student.number)+'</h2><p class="hint">'+esc(d.student.section)+'</p><p><b>Latest completed DC checks</b> · Form A '+dcForms[0]+' · Form B '+dcForms[1]+'</p>'+
  table(['Attempt','Started','Progress','Score so far','Active time','Elapsed'],d.attempts.map(a=>row(btn(mode(a.mode),'attempt',a.id),date(a.started),a.done+' / '+a.total+(a.ended?' · finished':''),a.score+' / '+a.done,duration(a.active_ms),duration((a.ended||a.updated)-a.started))))+
  '<h3>First-answer strengths and weaknesses</h3><p class="hint">Lowest percentage first. Read the number of questions alongside the percentage.</p>'+table(['Subject','Correct / answered','Accuracy'],skills(d.skills,'subject'))+table(['Skill','Correct / answered','Accuracy'],skills(d.skills,'skill'))+'</section>';
 }else if(current==='attempt'){
  const a=await admin('/admin/attempts/'+encodeURIComponent(detailId)), times=new Map(a.times.map(t=>[t.pos+':'+t.phase,t.ms]));
  html='<section class="panel">'+btn('← Student history','student',a.student)+'<h2>'+esc(mode(a.mode))+'</h2><p class="hint">'+date(a.started)+' · '+(a.ended?'Completed '+date(a.ended):'In progress')+'</p>'+
  table(['#','Question','Chosen answer','Result','Answer time','Review time'],a.answers.map(z=>row(z.pos+1,esc(z.text),esc(z.choice),z.correct?'Correct':'Missed',Math.round((times.get(z.pos+':answer')||0)/1000)+' s',Math.round((times.get(z.pos+':review')||0)/1000)+' s')))+'</section>';
 }
 if(gen===generation)el('body').innerHTML=html;
}
function error(e){el('message').textContent=e.message;if(e.status===401){el('dash').hidden=true;el('teacherLogin').hidden=false;el('logout').hidden=true;el('body').replaceChildren();el('authMsg').textContent='Sign in again to view student data.';}}
function go(v,id=''){view=v;detailId=id;el('message').textContent='';refresh().catch(error);}
el('teacherLogin').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;try{const v=await admin('/login/instructor',{body:Object.fromEntries(new FormData(f))});ArenaNet.token('instructor',v.token);f.reset();el('authMsg').textContent='';el('dash').hidden=false;f.hidden=true;el('logout').hidden=false;go('roster');}catch(x){el('authMsg').textContent=x.message;}finally{b.disabled=false;}};
el('logout').onclick=async()=>{try{await admin('/logout',{body:{}});}finally{ArenaNet.token('instructor','');location.replace(url('index.html'));}};
el('rTab').onclick=()=>go('roster');el('qTab').onclick=()=>go('analysis');el('refresh').onclick=()=>refresh().catch(error);
el('section').onchange=()=>go(view==='analysis'?'analysis':'roster');
el('body').onclick=e=>{const b=e.target.closest('[data-act]');if(b)go(b.dataset.act,b.dataset.id);};
for(const [id,path] of [['enroll','students'],['reset','pin']]){
 el(id).onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,body=Object.fromEntries(new FormData(f)),b=f.querySelector('button');b.disabled=true;try{await admin('/admin/'+path,{body});f.reset();go('roster');el('message').textContent=id==='enroll'?'Student '+body.number+' added.':'Student '+body.number+' has a new PIN.';}catch(x){error(x);}finally{b.disabled=false;}};
}
async function exportReport(type) {
 const path='/admin/export'+filter()+'&report='+type;
 if(type!=='answers')return admin(path,{file:true});
 const parts=[];
 let cursor='0';
 do {
  const {part,next}=await admin(path+'&after='+cursor,{filePage:true});
  parts.push(part);
  if(next)parts.push('\r\n');
  cursor=next;
 } while(cursor);
 return new Blob(parts,{type:'text/csv;charset=utf-8'});
}
for(const button of document.querySelectorAll('[data-report]')) {
 button.onclick=async()=>{
  button.disabled=true;
  try {
   const report=button.dataset.report;
   const blob=await exportReport(report);
   const link=document.createElement('a');
   link.href=URL.createObjectURL(blob);
   link.download='arena-'+report+'.csv';
   link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),1500);
  } catch(e){error(e);}
  finally{button.disabled=false;}
 };
}
