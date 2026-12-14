'use strict';
window.teacherBoard=function({seats,roster,records,failed,today,addDays,esc,words,demo}){
 const $=id=>document.getElementById(id),pad=n=>String(n).padStart(2,'0');
 let date=today(),latest=date,hide=false,focus=null,connected=false,blocked=false,tab='students';
 const states=['尚未開始','尚無紀錄','進行中'];
 const dayList=n=>Array.from({length:n},(_,i)=>addDays(date,i-n+1));
 const style=s=>s==='已完成'?'done':s==='進行中'?'active':s==='讀取失敗'?'off':'';
 const name=n=>n==='00'?'TEST':hide?'':esc(roster.names[n]||'');
 const stamp=x=>Number.isFinite(Date.parse(x))?new Date(x).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}):'—';
 const word=id=>esc(words.get(id)?.word||id);
 const meaning=id=>esc(words.get(id)?.chinese||'');
 const wrong=t=>Object.keys(t?.fails||{}).filter(id=>Number(t.fails[id])>0);
 const pct=(n,d)=>d?Math.round(100*n/d)+'%':'—';
 function info(n){
  const d=records.get(n),t=d?.days?.[date],valid=records.has(n)&&!failed.has(n);
  const state=failed.has(n)?'讀取失敗':!valid?'讀取中':!d?'尚無紀錄':!t?'尚未開始':t.finished?'已完成':'進行中';
  const goal=Number(t?.goal)||0,done=t?.passed?.length||0;
  const learned=Object.values(d?.progress||{}).filter(p=>p&&(p.lastSuccess||p.successDays>0)).length;
  return {n,d,t,valid,state,goal,done,learned,rate:goal?done/goal:0,login:!!d?.logins?.includes(date),week:dayList(7).filter(k=>d?.days?.[k]?.finished).length}
 }
 const taskText=r=>r.goal?r.done+' / '+r.goal:'—';
 const status=r=>'<span class="badge '+style(r.state)+'">'+r.state+'</span>';
 function drawTable(all){
  const f=$('filter').value,q=$('find').value.trim(),by=$('sort').value;
  const rows=all.filter(r=>(!q||pad(r.n).includes(q)||(!hide&&roster.names[r.n]?.includes(q)))&&
    (!f||r.state===f||f==='待提醒'&&states.includes(r.state)||f==='未開始'&&['尚未開始','尚無紀錄'].includes(r.state)||f==='已登入'&&r.login));
  rows.sort((a,b)=>a[by]-b[by]||a.n-b.n);
  $('count').textContent=rows.length+' / '+all.length+' 人';
  $('rows').innerHTML=rows.map(r=>`<tr><td><button data-seat="${r.n}"><span>${pad(r.n)}</span>${name(r.n)}</button></td>
  <td>${taskText(r)}${r.goal?`<progress max="${r.goal}" value="${r.done}"></progress>`:''}</td><td>${status(r)}</td>
  <td>${r.valid?r.week+' / 7':'—'}</td><td>${r.t?wrong(r.t).length:'—'}</td><td>${r.d?r.learned+' / 2005':'—'}</td>
  <td>${r.d?.gapHistory?pct(r.d.gapHistory.done.length,2005):'—'}</td><td>${stamp(r.d?.updatedAt)}</td></tr>`).join('')||'<tr><td colspan="8">沒有符合的學生</td></tr>';
  const test=info('00');$('test').innerHTML='TEST　'+status(test)+'　'+taskText(test)
 }
 function chips(ids){
  return ids.map(id=>`<span class="chip">${word(id)}　${meaning(id)}</span>`).join('')||'—'
 }
 function detail(){
  const r=info(focus),{d,t}=r,h=d?.gapHistory,reverse=d?.practiceSessions?.c2e;
  $('person').textContent=pad(focus)+' 號 '+(hide?'':roster.names[focus]);
  const mature=Object.values(d?.progress||{}).filter(p=>p?.stage>=4&&p.successDays>=3).length;
  const metric=(label,v)=>`<div><small>${label}</small><b>${v}</b></div>`;
  $('profile').innerHTML=`<p>${date}　${status(r)}　${r.valid?(r.login?'曾登入':'無登入紀錄'):''}</p>`+(!r.valid?'':`
  <div class="metrics">${metric('英翻中',taskText(r))}${metric('新字 ＋ 複習',Number.isInteger(t?.newCount)?t.newCount+' ＋ '+(r.goal-t.newCount):'—')}
  ${metric('累計首次答對',r.learned+' / 2005')}${metric('累計精熟',mature+' 字')}
  ${metric('克漏字累計',h?h.done.length+' / 2005':'—')}${metric('克漏字待複習',h?Object.values(h.errors||{}).filter(v=>v>0).length+' 題':'—')}
  ${metric('最近中翻英',reverse?.day?esc(reverse.day):'—')}${metric('中翻英選練進度',reverse?Number(reverse.passed?.length||0)+' / '+Number(reverse.goal):'—')}</div>
  <h3>近七天完成 ${r.week} 天</h3><div class="week">${dayList(7).map(k=>{const task=d?.days?.[k];return `<div class="${task?.finished?'done':''}">${k.slice(5).replace('-','/')}<b>${task?.finished?'✓':task?'練習中':'—'}</b></div>`}).join('')}</div>
  <h3>當日英翻中錯字 · ${wrong(t).length}</h3>${chips(wrong(t))}
  <h3>最近七天重複答錯</h3>${chips([...aggregate([r],7,true)].filter(([,v])=>v.size>=2).map(([id])=>id))}
  <p><small>最近更新　${stamp(d?.updatedAt)}</small></p>`)
 }
 function aggregate(all,days,byDate=false){
  const counts=new Map();
  for(const k of dayList(days))for(const r of all)for(const id of wrong(r.d?.days?.[k])){
   if(!counts.has(id))counts.set(id,new Set());
   counts.get(id).add(byDate?k:r.n)
  }
  return [...counts].sort((a,b)=>b[1].size-a[1].size||a[0].localeCompare(b[0]))
 }
 function drawWords(all){
  const open=new Set([...$('ranking').querySelectorAll('details[open]')].map(el=>el.dataset.word));
  const list=aggregate(all,+$('range').value);
  $('ranking').innerHTML=list.map(([id,group])=>`<details data-word="${esc(id)}" ${open.has(id)?'open':''}><summary><strong>${group.size} 人</strong><b>${word(id)}</b>${meaning(id)}<progress value="${group.size}" max="${seats.length}"></progress></summary>
  ${[...group].sort((a,b)=>a-b).map(n=>`<button data-seat="${n}">${pad(n)} ${name(n)}</button>`).join(' ')}</details>`).join('')||'<p>此期間尚無可顯示的錯題。</p>'
 }
 function draw(){
  const all=seats.map(info),pending=all.filter(r=>states.includes(r.state)),valid=all.filter(r=>r.valid);
  const count=k=>all.filter(r=>r.state===k).length;
  $('status').textContent=demo?'模擬資料 · 未連線':blocked?'連線失敗':!connected?'等待連線':failed.size?'部分讀取失敗':records.size<30?'讀取中':'即時同步';
  $('status').className=connected&&!failed.size?'':'off';
  $('warning').textContent=demo?'預覽使用虛構資料，不會讀寫班級紀錄。':blocked?'無法連線，請確認網路並重新整理。':!connected?'等待連線，請勿依此畫面判斷缺交。':valid.length<29?'已取得 '+valid.length+' 人資料，其餘暫不列入統計。':'';
  $('day').value=date;$('day').max=today();$('next').disabled=date>=today();$('today').disabled=date===today();
  $('subtitle').textContent=(date===today()?'今天':date.replaceAll('-','/'))+' · 英翻中每日任務';
  const summary=[['已登入',valid.filter(r=>r.login).length+' / 29'],['已完成',count('已完成')],['進行中',count('進行中')],['未開始',count('尚未開始')+count('尚無紀錄')]];
  $('summary').innerHTML=summary.map(([k,v])=>`<article><button data-filter="${k}">${k}<b>${valid.length?v:'—'}</b></button></article>`).join('');
  $('trend').innerHTML=dayList(7).map(k=>{
   const num=valid.filter(r=>r.d?.days?.[k]?.finished).length;
   return `<button data-date="${k}" title="${k}"><b>${valid.length?num:'—'}</b><span style="height:${3+75*num/29}px"></span>${k.slice(5).replace('-','/')}</button>`
  }).join('');
  $('seats').innerHTML=pending.map(r=>`<button data-seat="${r.n}" class="${style(r.state)}" title="${name(r.n)} ${r.state}">${pad(r.n)}</button>`).join('')||(valid.length===29&&connected?'全班已完成！':'尚無可確認的待提醒名單');
  drawTable(all);if(tab==='mistakes')drawWords(all);
  if($('detail').open)detail()
 }
 function setDay(k){if(k&&k<=today()&&/^\d{4}-\d\d-\d\d$/.test(k))date=k;draw()}
 function switchTab(id){tab=id;for(const key of ['students','mistakes'])$(key).setAttribute('aria-pressed',key===id);
  $('roster').hidden=id!=='students';$('words').hidden=id==='students';draw()}
 $('board').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const a=b.dataset;
  if(a.seat){focus=Number(a.seat);detail();$('detail').showModal();$('detail').scrollTop=0}
  else if(a.date)setDay(a.date);
  else if(a.filter||b.id==='pending'){
   $('filter').value=a.filter||'待提醒';$('find').value='';switchTab('students');$('panel').scrollIntoView()
  }
 };
 $('students').onclick=()=>switchTab('students');$('mistakes').onclick=()=>switchTab('mistakes');
 $('close').onclick=()=>$('detail').close();
 $('day').onchange=e=>setDay(e.target.value);
 $('today').onclick=()=>setDay(today());$('prev').onclick=()=>setDay(addDays(date,-1));$('next').onclick=()=>setDay(addDays(date,1));
 $('hideNames').onclick=()=>{hide=!hide;$('hideNames').textContent=hide?'顯示名字':'隱藏名字';$('find').value='';$('find').placeholder=hide?'搜尋座號':'搜尋座號或名字';draw()};
 $('find').oninput=$('filter').onchange=$('range').onchange=$('sort').onchange=draw;
 $('gate').hidden=true;$('hideNames').hidden=false;$('board').hidden=false;
 setInterval(()=>{const now=today();if(now!==latest){if(date===latest)date=now;latest=now;draw()}},30000);
 if(demo){
  connected=true;
  seats.forEach((n,i)=>{
   const days={},logins=[],goal=[14,30,50][i%3];
   dayList(30).forEach((k,j)=>{
    const rank=j===29?i:(i*11+j*3)%29;
    if(rank>24)return;
    logins.push(k);
    const finished=rank<(j===29?18:13+j%10);
    const fails={};if(i%2)fails.quiet=1;if(i%3===0)fails.borrow=1;if(i%5===0)fails.lend=1;
    days[k]={goal,newCount:goal,passed:Array(finished?goal:1+rank%12),finished,fails}
   });
   records.set(n,{days,logins,progress:Array.from({length:65+i*17},(_,k)=>({successDays:4,stage:k%6})),gapHistory:{done:Array(i*18),errors:{}},updatedAt:new Date().toISOString()})
  });
  records.set('00',null)
 }
 draw();
 let frame=0;
 function schedule(){
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})
 }
 return {draw:schedule,network(v){connected=v;schedule()},error(){blocked=true;schedule()}}
};
