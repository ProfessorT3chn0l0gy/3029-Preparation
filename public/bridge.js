'use strict';
(async()=>{
 const {api,el,esc,url,pixel}=ArenaNet;pixel();
 if(!ArenaNet.hasStudent()){location.replace(url('index.html'));return;}
 const goHome=()=>location.assign(url('index.html'));
 const notice=el('classNotice'),status=t=>{notice.textContent=t;notice.hidden=!t;};
 const error=e=>{status(e.message+(e.status===409?' Reload to resume the saved progress.':''));};
 let me;try{me=await api('/me');}catch(e){error(e);return;}
 let studentNotes='';try{studentNotes=(await api('/notes')).text;}catch(e){error(e);}
 saveNotes=async()=>{try{const value=el('studentNotes').value;await api('/notes',{body:{text:value}});studentNotes=value;status('Notes saved to your account.');}catch(e){error(e);}};
 const bank=new Map(primaryBank.map(q=>['q'+q.n,q]));
 for(const [i,tag] of [[0,'A'],[1,'B'],[3,'C']])for(const q of benchForms[i])bank.set(tag+q.benchTask,q);
 function item(k){if(k[0]==='W'){const [f,v]=k.slice(1).split('-').map(Number);return circuitItem(f,v);}return bank.get(k);}
 const keyFor=(q,m)=>q.benchTask!=null?(m==='bench-coach'?'C':m.at(-1))+q.benchTask:'q'+q.n;
 const originalBegin=beginQuiz,originalChoose=choose,originalFinish=finish,originalShow=showPage,originalRender=renderQ;
 let active=null,items=[],busy=false,creating=null,clock,phase='study',pos=-1,completed=false;
 function context(p,i){phase=p;pos=i;clock?.step();}
 clock=ArenaNet.clock(()=>({attempt:active?.id||'',pos,phase}));
 function stableOptions(q,id,k){
  const out=q.o.slice();let seed=2166136261;for(const c of id+k)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  for(let i=out.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[out[i],out[j]]=[out[j],out[i]];}return out;
 }
 async function loadBench(){
  benchLog={};const latestA=me.attempts.find(a=>a.mode==='bench-A'&&a.ended);
  const latestB=me.attempts.find(a=>a.mode==='bench-B'&&a.ended&&(!latestA||a.ended>=latestA.ended));
  for(const [key,a] of [['A',latestA],['B',latestB]])if(a){const d=await api('/attempts/'+a.id);benchLog[key]=Array(12);d.answers.forEach(r=>benchLog[key][item(r.item).benchTask]=r.picked);}
  benchStatus();el('benchClear').hidden=true;
 }
 await loadBench().catch(error);
 saveExam=()=>{};clearBench=goHome;quitQuiz=goHome;
 el('classLogout').onclick=async()=>{try{await clock.stop();await api('/logout',{body:{}});}finally{ArenaNet.token('student','');location.replace(url('index.html'));}};
 const homeButton=el('hostStudent');homeButton.textContent='Student '+me.student+' · My workspace';homeButton.onclick=goHome;
 function group(q){return q.benchTask!=null?benchFamilies[q.benchTask]:DC_SKILLS[q.dcSkill]||q.c;}
 function restore(d){
  if(d.version!=='3029-225.1')throw Error('This attempt uses a different question bank. Open the matching course version.');
  const raw=d.plan.map(item);if(raw.some(x=>!x))throw Error('An item in this attempt is unavailable.');
  active=d;completed=false;items=raw;examState={order:raw.map(x=>x.n),answers:[]};activeForm=d.mode;
  if(d.mode.startsWith('bench-')&&['A','B'].includes(d.mode.at(-1))){benchForm=d.mode.at(-1);benchAnswers=Array(12).fill(null);}
  originalBegin(raw,d.mode);
  quiz=raw.map((q,i)=>{const o=stableOptions(q,d.id,d.plan[i]);return {...q,o,a:o.indexOf(q.o[q.a])};});
  score=0;misses=[];for(const id of Object.keys(dcChoices))delete dcChoices[id];
  for(const r of d.answers){
   const q=quiz[r.pos],src=items[r.pos],chosen=src.unit&&d.mode==='workout'?0:q.o.indexOf(src.o[r.picked]);
   if(r.correct)score++;else misses.push({...q,chosen});
   if(q.dcSkill)dcChoices[q.n]=!!r.correct;
   if(['core','rehearsal'].includes(d.mode))examState.answers.push(r.picked);
   if(['bench-A','bench-B'].includes(d.mode))benchAnswers[q.benchTask]=r.picked;
  }
  qi=d.done;if(d.ended){complete();return;}renderQ();status('');
 }
 function numeric(){
  const x=items[qi];el('answers').innerHTML='<form id="numericForm"><label>Reading <input name="reading" required inputmode="decimal" autocomplete="off"></label><label>Unit <select name="unit">'+Object.keys(circuitUnits[x.unit]).map(u=>'<option'+(u===x.unit?' selected':'')+'>'+esc(u)+'</option>').join('')+'</select></label><button class="btn hot">Check answer</button></form>';
  el('numericForm').onsubmit=async e=>{e.preventDefault();if(busy||answered)return;const f=e.currentTarget,raw=f.elements.reading.value.trim().replace(/−/g,'-'),unit=f.elements.unit.value;const ok=await commit({value:raw,unit});if(!ok)return;
   const value=Number(raw)*circuitUnits[x.unit][unit]/circuitUnits[x.unit][x.unit],hint=workError(x,value);answered=true;if(!hint)score++;else misses.push({...x,chosen:0});
   for(const c of f.elements)c.disabled=true;el('feedback').innerHTML='<h3>'+(!hint?'Correct':'Check your setup')+'</h3><p>'+esc(hint)+'</p><p>'+esc(x.e)+'</p>';el('next').disabled=false;context('review',qi);
  };
 }
 renderQ=()=>{originalRender();if(active){if(active.mode==='workout'){numeric();el('quizCat').textContent=qi<6?'DC circuit workout':'Recheck missed circuits';}context('answer',qi);}};
 async function commit(picked){
  if(busy||!active)return false;busy=true;const p=qi,k=active.plan[p];
  try{const s=await api('/attempts/'+active.id+'/answer',{body:{pos:p,item:k,picked}});
   if(s.done!==p+1){restore(await api('/attempts/'+active.id));return false;}
   const x=items[p];const right=active.mode==='workout'?!workError(x,Number(picked.value)*circuitUnits[x.unit][picked.unit]/circuitUnits[x.unit][x.unit]):picked===x.a;
   active.answers.push({pos:p,item:k,picked,correct:Number(right)});active.done=s.done;active.ended=s.ended;active.plan=s.plan;
   if(s.plan.length>items.length){for(const next of s.plan.slice(items.length)){const q=item(next);items.push(q);quiz.push({...q});}el('qnum').textContent='Question '+(qi+1)+' of '+items.length;el('next').textContent='Next →';}
   status('');return true;
  }catch(e){error(e);return false;}finally{busy=false;}
 }
 choose=async(i,b)=>{if(answered||busy||!active)return;const q=quiz[qi],canonical=items[qi].o.indexOf(q.o[i]);if(canonical<0)return;if(await commit(canonical)){originalChoose(i,b);const deferred=['rehearsal','bench-A','bench-B','lamp-check','dc-diagnostic'].includes(active.mode);context(deferred?'study':'review',qi);}};
 async function launch(mode,ids,restart=false){
  if(busy)return;busy=true;
  try{
   if(!creating||creating.mode!==mode||JSON.stringify(creating.ids)!==JSON.stringify(ids))creating={id:crypto.randomUUID(),mode,ids};
   const recent=!restart&&['core','rehearsal'].includes(mode)?(await api('/me')).attempts.find(a=>a.mode===mode&&!a.ended):null;
   const d=recent?await api('/attempts/'+recent.id):await api('/attempts',{body:creating});creating=null;history.replaceState(null,'','?attempt='+d.id);restore(d);
  }catch(e){error(e);}finally{busy=false;}
 }
 beginQuiz=(arr,mode)=>launch(mode,arr.map(q=>keyFor(q,mode)),true);
 openExam=(restart=false,kind='core')=>launch(kind==='rehearsal'?'rehearsal':'core',undefined,restart);
 startCircuitWork=()=>launch('workout',undefined,true);
 function complete(){
  if(completed)return;completed=true;context('review',-1);
  if(active.mode==='workout'){
   originalShow('results');el('scorePct').textContent=Math.round(score/quiz.length*100)+'%';el('resultText').innerHTML='<h3>'+active.answers.slice(0,6).filter(x=>x.correct).length+' / 6 on the first try</h3>';
   el('domainResults').textContent='';el('dcResults').textContent=quiz.length>6?active.answers.slice(6).filter(x=>x.correct).length+' / '+(quiz.length-6)+' correct on recheck.':'All six circuits complete.';
   el('studentNotes').value=studentNotes;el('missed').innerHTML=active.answers.map(r=>{const x=items[r.pos];return '<details class="studyItem"><summary>'+esc(circuitSkills[x.circuitFamily])+' · '+(r.correct?'Correct':'Missed')+'</summary>'+esc(x.q)+visualHTML(x)+'<p>Your reading: '+esc(r.picked.value)+' '+esc(r.picked.unit)+'</p><p>'+esc(x.e)+'</p></details>';}).join('');return;
  }
  originalFinish();el('studentNotes').value=studentNotes;el('benchClear').hidden=true;
 }
 finish=complete;
 // Subject practice and the answer key remain available through the Arena home.
 showPage=id=>{if(id==='home'&&active){goHome();return;}originalShow(id);if(!active||['formulas','study','coreKey'].includes(id))context('study',-1);};
 const id=new URL(location.href).searchParams.get('attempt');
 try{if(id){restore(await api('/attempts/'+encodeURIComponent(id)));}else{status('');}}catch(e){error(e);}
 document.documentElement.classList.add('class-ready');
})().catch(e=>{document.getElementById('classNotice').textContent=e.message;});
