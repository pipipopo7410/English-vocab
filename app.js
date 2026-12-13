/* 升B衝A v5.3 — Firebase */
(()=>{'use strict';
const EXAM='2027-05-15', FINAL_STUDY='2027-05-14', GOALS=[15,30,50], GOAL_NAMES={15:'輕量組・浮動',30:'標準組',50:'考前衝刺組'};
const ROOT=document.getElementById('view-root');
let WORDS=[],WORDS_BY_ID=new Map(),view='home',syncStatus='local',syncTimer=null,installPrompt=null,stateRevision=0;
let localKey='vocab-daily-v3:guest',S=emptyState(),activeWordId=null,activeMode='e2c',answered=false,lastCorrect=false;
let libraryPage=0,libraryQuery='',libraryLevel='all';
let syncChain=Promise.resolve(),toastTimer=null,advanceTimer=null,libraryTopic='all',currentPracticeMode=null;
function mobileMode(){return window.matchMedia('(max-width: 830px)').matches;}
function closeMobileMenu(){const nav=document.querySelector('.side-nav'),t=document.getElementById('mobile-menu-toggle');if(!nav||!t)return;nav.classList.remove('open');t.setAttribute('aria-expanded','false');document.body.classList.remove('menu-open');}
function toggleMobileMenu(){const nav=document.querySelector('.side-nav'),t=document.getElementById('mobile-menu-toggle');if(!nav||!t||!mobileMode())return;const open=nav.classList.toggle('open');t.setAttribute('aria-expanded',open?'true':'false');document.body.classList.toggle('menu-open',open);}
async function loadWordsData(){try{if(location.protocol!=='file:'){const resp=await fetch('word-data-full.json');if(!resp.ok)throw new Error('無法讀取字庫');return await resp.json();}}catch(e){console.warn('json fetch failed, fallback to embedded data',e.message);}
 if(Array.isArray(window.WORD_DATA)&&window.WORD_DATA.length)return window.WORD_DATA;
 throw new Error(location.protocol==='file:'?'本機直接開啟時找不到內建字庫，請確認同資料夾內包含 word-data-full.js。':'無法讀取字庫檔案。');}
const TOPICS=['人物與家庭','校園與學習','飲食與購物','自然與動物','交通與旅行','身體與健康','情緒與特質','時間與數量','活動與運動','居家與用品','語言與表達','社會與科技'];
const THEME_MAP={
 '能力與特質':'情緒與特質','情緒與感受':'情緒與特質','人物與職業':'人物與家庭',
 '學校與學習':'校園與學習','食物與飲料':'飲食與購物','自然環境':'自然與動物','動物與昆蟲':'自然與動物',
 '交通工具':'交通與旅行','位置與方位':'交通與旅行','地點與場所':'交通與旅行',
 '身體部位':'身體與健康','健康與醫療':'身體與健康','時間與數字':'時間與數量',
 '休閒與娛樂':'活動與運動','動作與行為':'活動與運動',
 '生活環境':'居家與用品','生活用品':'居家與用品','衣物與飾品':'居家與用品',
 '代名詞':'語言與表達','介系詞/連接詞':'語言與表達','抽象概念與其他':'語言與表達',
 '顏色':'情緒與特質'
};
function groupOf(w){if(w.study_topic)return w.study_topic;
 if(w.theme && w.theme!=='官方增補')return THEME_MAP[w.theme]||'語言與表達';
 return '語言與表達';
}
function lightMetrics(){const remaining=unseenCount();const days=Math.max(1,diffDays(today(),FINAL_STUDY)+1);
 const dailyNew=remaining===0?0:Math.ceil(remaining/days);
 const due=dueCount();
 // 只要求當日的一部分到期複習，避免中斷一天後造成任務無限膨脹。
 const reviews=Math.min(due, Math.max(5,Math.ceil(Math.max(1,dailyNew)*.7)));
 const planned=Math.min(WORDS.length,Math.max(1,dailyNew+reviews));
 return {dailyNew,days,due,reviews,planned,remaining};
}
function dayGoal(d){return d?.goal|| (S.settings.goal===15?lightMetrics().planned:S.settings.goal);}
function goalLabel(d){if(d?.kind==='review')return '再練一次';if(d?.kind==='preview')return '繼續學新字';if(d?.kind==='practice')return ({mixed:'綜合練習',e2c:'英翻中',c2e:'中翻英',cloze:'克漏字'}[d.mode]||'自主練習');const mode=d?.mode||S.settings.goal;return GOAL_NAMES[mode]||'每日任務';}
function chooseUnseen(count,already){const groups=TOPICS.map(topic=>({topic,arr:WORDS.filter(w=>!everLearned(w)&&!already.has(w.id)&&groupOf(w)===topic)})).filter(g=>g.arr.length);
 // 主題情境輪替，不把同義或同類詞一整排塞在一起。
 groups.sort((a,b)=>(hashId(today()+'|'+a.topic)%997)-(hashId(today()+'|'+b.topic)%997));
 for(const g of groups)g.arr.sort((a,b)=>a.level===b.level?((hashId(today()+'|'+a.id)>>>0)-(hashId(today()+'|'+b.id)>>>0)):(a.level==='basic'?-1:1));
 const selected=[];const main=groups.slice(0,Math.min(4,groups.length));let rounds=0;
 while(selected.length<count&&rounds<count+1&&main.some(g=>g.arr.length)){
   for(const g of main){const w=g.arr.shift();if(w){selected.push(w.id);already.add(w.id);if(selected.length>=count)break;}}
   rounds++;
 }
 const rest=groups.flatMap(g=>g.arr).filter(w=>!already.has(w.id)).sort((a,b)=>{
   if(a.level!==b.level)return a.level==='basic'?-1:1;
   return (hashId(today()+'|'+a.id)>>>0)-(hashId(today()+'|'+b.id)>>>0);
 });
 for(const w of rest){if(selected.length>=count)break;selected.push(w.id);already.add(w.id);}
 return selected;
}

function emptyState(){return {settings:{goal:30,nickname:'本機使用者',voiceRate:0.86},progress:{},days:{},extraSession:null,practiceSessions:{},updatedAt:null};}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function dateTaipei(d=new Date()){const obj=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));return `${obj.year}-${obj.month}-${obj.day}`;}
function addDays(date,number){const d=new Date(`${date}T12:00:00+08:00`);d.setUTCDate(d.getUTCDate()+number);return dateTaipei(d);}
function diffDays(a,b){return Math.round((Date.parse(b+'T12:00:00+08:00')-Date.parse(a+'T12:00:00+08:00'))/86400000);}
function formatDay(day){return day.replaceAll('-','/');}
function today(){return dateTaipei();}
function yesterday(){return addDays(today(),-1);}
function notify(msg){const t=document.getElementById('toast');t.textContent=msg;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,4200);}
function normalizeState(d){const state={...emptyState(),...d,practiceSessions:{...(d.practiceSessions||{})}};
 // 舊版自主練習和額外新字共用欄位：自動搬到專屬欄位，避免切換時互相覆蓋。
 if(state.extraSession?.kind==='practice'&&PRACTICE_MODES.includes(state.extraSession.mode)){
  const mode=state.extraSession.mode,old=state.practiceSessions[mode];
  if(!old||(!old.finished&&state.extraSession.startedAt>old.startedAt))state.practiceSessions[mode]=state.extraSession;
  state.extraSession=null;
 }
 return state;}
function loadLocal(k){try{const d=JSON.parse(localStorage.getItem(k));if(d && d.settings && d.progress && d.days)return normalizeState(d);}catch(e){}return emptyState();}
const notes=[
 "先挑一個你還不熟的字，今天就從它開始。",
 "昨天想了很久的字，今天也許一眼就認得了。",
 "有些字要見好幾次才會熟。今天又見了一次，很好。",
 "今天願意打開來練，就已經跨過最難的那一步了。",
 "試著把剛學的字放進一句跟自己有關的話裡吧。",
 "遇到似曾相識的字，給自己幾秒鐘，說不定想得起來。",
 "上次答錯的那一題，今天有機會親手把它改對。",
 "累的時候，練幾個就好。你可以照自己的步調來。",
 "能說出哪兩個字容易搞混，也是一種進步。",
 "今天讀過的字，說不定下次就在閱讀測驗裡遇見了。",
 "有沒有一個字，以前覺得很難，現在卻很順了？",
 "先猜猜看，再看答案。猜錯了也值得知道原因。",
 "就算這幾天很忙，今天還是可以接著往下走。",
 "你願意再試一次，我很欣賞這份耐心。",
 "念出來聽聽看，有時候耳朵比眼睛更早認出它。",
 "如果這一題特別難，就先把它圈在心裡，等等再會會它。",
 "今天多認得一個字，以後讀文章就少一個地方要停下來。",
 "答對時也停一下，讓自己享受那個「我知道！」的瞬間。",
 "一個字能從看不懂變成熟悉，靠的就是像今天這樣的練習。",
 "今天想挑戰幾題？選一個自己做得到的目標吧。",
 "有些進步藏在你比上次少猶豫的那幾秒裡。",
 "要是剛才選錯了，看看正解和你的答案差在哪裡。",
 "想像一下，這個字會出現在你喜歡的哪首歌裡？",
 "讀書有順有卡，卡住的那一天也算數。",
 "你可以慢慢來，讓每一題都有時間想清楚。",
 "還記得第一天的自己嗎？現在的你已經多了一些經驗。",
 "試著先遮住選項，看看腦中會冒出哪個意思。",
 "今天能專心幾分鐘，就好好用這幾分鐘。",
 "一個常常忘記的字，值得你多給它一次機會。",
 "練完這一輪，挑一個最有印象的字帶走吧。",
 "你可以對自己的答案好奇。剛才是什麼線索讓你選它？",
 "偶爾停幾天也沒關係，歡迎回來。",
 "今天試試看，把最長的那個字分成幾段來念。",
 "願意回頭看錯題，這份勇氣很實在。",
 "能在兩個選項之間找到差別，你對這個字就更熟了一點。",
 "在腦中畫一張圖，替今天的新字找個好記的位置。",
 "別急著算還剩多少，先把眼前這個字認清楚。",
 "有時候看懂一個關鍵字，整句話就突然通了。",
 "下一次遇見它，你會多一條想起來的線索。",
 "試著當一次小老師，把剛才那一題講給自己聽。",
 "今天的狀態如果不錯，來挑戰一個以前常避開的字吧。",
 "有把握的題目，放心相信自己的判斷。",
 "把兩個常弄混的字放在一起看，說不定今天就分得清了。",
 "遇到陌生的字，可以先從你看得懂的部分下手。",
 "讀完一個例句，想想看，誰會在什麼時候說這句話？",
 "你願意花時間補起一個小地方，這件事很值得。",
 "這一輪結束後，記得讓眼睛休息一下。",
 "每次重新想起一個字，都是一次成功的練習。",
 "今天如果只記住一個字，你最想記住哪一個？",
 "看到熟悉的字，也可以試試第二種意思。",
 "剛剛那題如果特別有趣，放學後可以考考同學。",
 "有些字第一次見面很陌生，多碰幾次就像老朋友了。",
 "以前要靠選項才能認出來，現在能自己想起來，這就很厲害。",
 "今天替自己留一點時間，做完一件小小的事。",
 "試著找找看，今天哪一個字跟你的生活最近？",
 "一道題目想得比昨天更仔細，也值得給自己一個肯定。",
 "放慢一點，看看例句裡藏了什麼提示。",
 "把握今天願意練習的這一刻，從第一題開始吧。",
 "等一下收起手機前，試著回想剛才最想記住的那個字。",
 "又一起練完了六十天。這份耐心，值得你為自己拍拍手。"
];
let classNames={},classId='';
async function prepareClass(){
 const fromLink=new URLSearchParams(location.hash.slice(1)).get('class');
 const token=fromLink||localStorage.getItem('eng5:class');
 if(!token)return;
 try{
  const buf=Uint8Array.from(atob('xXzWsSw38xvruCuWYq+8tInnlS900F8geRLrW+KttZSCOQIvqgAMcKD3acmUFrhMe3tJlBF1SrTEknJ1SbBheNQ+a740WFnzJLKb/3zdbASmxfDBX6bEja2WtBbjVVbd1JxKTgIusUmzuSJuvKSKpd7KyGTvotPA+rADAbSwjQO1kAaQtnO7Q7ttiM2ns+9J840ZKpOFVJa3TO+NvezaRv4dyjPWbztMXxZeXpqXyfzY7/gJ8cyk0S2Ms01bIijCN2ruSmvI5mLpFJpISkZh1W9p3WmUNnkDuvK7lFcbBj14yazc3wYxwSAhAMZKYl6+pp6SwDpPZgmbciaZ7AB3eFJ2uYEmiIPDJ+cziJEklXrXpV7qggJP6Ist1Ay0n0LMb6GibsLIrNXEZbkETKOQ2q8maN9FWFxlzhkvrJLHXrNFrQ+TCCrJyaD1swMn4xKORU+PIRE6DDTsSeNYHQWG3G8Goe+AXneW1AIMbg/8z6AeIyv99XN8ZPy4dNlQkm9DiGSYq9IEa6YRfQBac942N3z/nOwo8Y+URm/VYcZjZOZNUhfcKKgKsMk/'),ch=>ch.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)),'AES-GCM',false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},key,buf.slice(12));
  classNames=JSON.parse(new TextDecoder().decode(plain));
  classId=await hash('class:'+token);
  localStorage.setItem('eng5:class',token);
  if(fromLink)history.replaceState(null,'',location.pathname+location.search);
 }catch{notify('班級連結無法辨識，請重新開啟老師的連結')}
}
function attendance(...states){
 return [...new Set(states.flatMap(s=>Array.isArray(s?.logins)?s.logins:[]).filter(x=>/^\d{4}-\d\d-\d\d$/.test(x)))].sort()
}
function welcome(){
 if(!student)return;
 const name=student.seat==="00"?"TEST 測試帳號":classNames[student.seat]||student.seat+' 號';
 const index=Math.max(0,attendance(S).length-1)%notes.length;
 const box=pkEl('welcome');
 if(box)box.innerHTML='<b>'+esc(name)+'，歡迎回來！</b><span>'+esc(notes[index])+'</span>';
}

const seats=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,26,27,28,29,30,31,32,33,35,36,37,38,39,40,41];
function readCloud(raw){
 const state=JSON.parse(raw,(key,v)=>{
  if(['__proto__','constructor','prototype'].includes(key)||/[<>]/.test(key)||typeof v==='string'&&/[<>]/.test(v))throw Error();
  return v;
 });
 if(!GOALS.includes(state?.settings?.goal)||!state.progress||!state.days)throw Error();
 return normalizeState(state);
}
let guest=false;
function toggleGuest(active){
 clearTimeout(syncTimer);
 guest=active;
 S=active?emptyState():loadLocal(localKey);
 if(active)S.settings.nickname='訪客';
 currentPracticeMode=null;libraryQuery='';activeWordId=null;
 updateSyncTag();showView('home');
}
function guestNotice(){
 return '<div class="seatbar visitor"><div><b>訪客模式</b><small>離開即清空</small></div><button type="button" class="button outline" id="end-guest">結束訪客</button></div>'
}
function seatForm(){
 if(guest)return guestNotice();
 return `<form id="bind" class="seatbar"><label for="seat">我的座號</label><input id="seat" inputmode="numeric" autocomplete="off" placeholder="座號" maxlength="2" required><button class="button">登入</button><button type="button" id="visitor" class="button outline">訪客模式</button><small id="msg" role="status">${classId?'':'學生請用班級連結'}</small></form>`
}
let student=null, backend, busy=false;
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const studyKey=(seat,id)=>hash(seat==='00'?'english-learning-c582f:sandbox:00':'english-learning-c582f:class29:'+id+':'+seat);
async function connect(){
 if(!navigator.onLine)throw Error('offline');
 if(!backend)backend=(async()=>{
  const app=await import("./firebase.js"),auth=app,db=app;
  const projectId='english-learning-c582f';
  const a=app.getApps()[0]||app.initializeApp({projectId,apiKey:'AIzaSyAUJhFXvhAmewYvdFIhzFLsbCsjdENJZ4Q',appId:'1:380181316976:web:4b2361e1a11baa28e37bb5',databaseURL:'https://english-learning-c582f-default-rtdb.asia-southeast1.firebasedatabase.app'});
  if(a.options.projectId!==projectId)throw Error();
  const au=auth.getAuth(a);
  await auth.setPersistence(au,auth.browserSessionPersistence);
  await au.authStateReady();
  const user=au.currentUser||(await auth.signInAnonymously(au)).user;
  const database=db.getDatabase(a);
  const ref=path=>db.ref(database,path);
  const f={...db,ref,uid:user.uid,offset:0};
  db.onValue(ref('.info/serverTimeOffset'),s=>f.offset=s.val()||0);
  return f;
 })().catch(e=>{backend=null;throw e});
 return backend;
}
function recordMiss(id){
 S.misses??={};S.misses[id]=(S.misses[id]||0)+1;
}
function misses(state){
 const map={...state.misses};
 for(const d of [...Object.values(state.days||{}),...Object.values(state.practiceSessions||{}),state.extraSession])
  for(const [id,n] of Object.entries(d?.fails||{}))if(n&&WORDS_BY_ID.has(id))map[id]=Math.max(map[id]||0,n);
 return map;
}
function updateSyncTag(){
 const tag=document.getElementById('connect-tag');
 const label=student?(student.seat==='00'?'TEST 00':student.seat+' 號')+' · '+({synced:'已同步',pending:'同步中',error:'待同步'}[syncStatus]||'待同步'):guest?'訪客 · 不存檔':'本機記錄';
 tag.textContent=label;
 const note=document.getElementById('sync-indicator');if(note)note.textContent=label;
}
function persist(){
 if(guest)return;
 if(student)S.settings={goal:S.settings.goal,voiceRate:S.settings.voiceRate};
 stateRevision++;S.updatedAt=new Date().toISOString();
 try{localStorage.setItem(localKey,JSON.stringify(S))}catch{notify('裝置空間不足，請匯出備份')}
 if(student){syncStatus='pending';updateSyncTag();clearTimeout(syncTimer);syncTimer=setTimeout(sync,300)}
}
async function sync(refresh=false){
 const who=student;if(!who)return false;
 const revision=stateRevision,cache=localKey,copy=JSON.parse(JSON.stringify(S));
 const op=async()=>{
  if(student!==who)return false;
  try{
   const f=await connect();
   const result=await f.runTransaction(f.ref('study/'+who.key),raw=>{
    return JSON.stringify(raw?mergeStates(copy,readCloud(raw)):copy)
   },{applyLocally:false});
   if(!result.committed||who!==student)return false;
   const saved=normalizeState(JSON.parse(result.snapshot.val()));
   if(revision===stateRevision){
    if((saved.epoch||0)!==(S.epoch||0)){S=saved;showView('home');notify('此座號已在其他裝置重設')}
    else if(refresh||!['quiz','extra-quiz'].includes(view))S=saved;
    localStorage.setItem(cache,JSON.stringify(saved));syncStatus='synced';updateSyncTag();welcome();
   }
   return revision===stateRevision;
  }catch{if(who===student){syncStatus='error';updateSyncTag()}return false}
 };
 syncChain=syncChain.then(op,op);return syncChain;
}
function accountBox(){
 if(!student)return seatForm();
 return `<h2 id="sync-indicator"></h2><p>易錯字 ${Object.keys(misses(S)).length} 個。</p><div class="actions"><button class="button" id="sync">同步進度</button><button class="button secondary" id="exit">登出</button></div><div class="divider"></div><p>重設全部練習，本機可復原一次。</p><div class="actions"><button class="button outline" id="reset">重新開始</button>${localStorage.getItem(localKey+':undo')?'<button class="button secondary" id="undo">復原上次進度</button>':''}</div>`;
}
function accountEvents(){
 if(guest){pkEl('end-guest').onclick=()=>toggleGuest(false);return}
 if(!student)pkEl('visitor').onclick=()=>{if(!busy)toggleGuest(true)};
 updateSyncTag();
 if(student){
  const reset=undo=>{
   if(!confirm('確定要'+(undo?'復原':'重新開始')+' '+student.seat+' 號的全部練習？其他裝置也會同步。'))return;
   const prev=undo?loadLocal(localKey+':undo'):emptyState();
   try{localStorage.setItem(localKey+':undo',JSON.stringify(S))}catch{return notify('備份空間不足，已取消重設')}
   prev.logins=attendance(S,prev);prev.epoch=Math.max(Date.now(),(S.epoch||0)+1);
   S=prev;persist();renderAccount();notify(undo?'進度已復原':'已重新開始')
  };
  pkEl('reset').onclick=()=>reset(false);
  if(pkEl('undo'))pkEl('undo').onclick=()=>reset(true);
  ROOT.querySelector('#sync').onclick=async()=>{if(await sync(true)&&view==='account')renderAccount();else notify('尚未同步，請確認網路')};
  ROOT.querySelector('#exit').onclick=async()=>{
   if(syncStatus!=='synced'&&!await sync()&&!confirm('尚未同步，紀錄保留在此裝置。仍要登出嗎？'))return;
   clearTimeout(syncTimer);student=null;localKey='vocab-daily-v3:guest';S=loadLocal(localKey);showView('account')
  };return
 }
 ROOT.querySelector('#bind').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const form=e.target,input=form.querySelector('#seat').value.trim(),seat=input==='00'?'00':Number(input),msg=form.querySelector('#msg'),btn=form.querySelector('button');
  if(!/^[0-9]{1,2}$/.test(input)||(seat!=='00'&&!seats.includes(seat))){msg.textContent='班上沒有這個座號，請再確認。';return}
  busy=true;btn.disabled=true;msg.textContent='正在同步…';
  try{
   if(seat!=='00'&&!classId){msg.textContent='請先開啟老師的班級連結。';return}
   const key=await studyKey(seat,classId);
   const name=seat==='00'?'eng5:test:00':'eng5:seat:'+classId+':'+seat;
   let next=loadLocal(name),online=false;
   try{
    const raw=await Promise.race([connect().then(f=>f.get(f.ref('study/'+key))).then(s=>s.val()),new Promise((_,no)=>setTimeout(no,6000))]);
    if(raw)next=mergeStates(next,readCloud(raw));online=true;
   }catch{online=false}
   if(!form.isConnected)return;
   if(seat!=='00'&&!next.epoch&&!localStorage.getItem(name)&&(Object.keys(S.days).length||Object.keys(S.progress).length||Object.keys(S.practiceSessions||{}).length||Object.keys(S.misses||{}).length)&&confirm('這台裝置的本機練習都是你的嗎？確定才合併，取消仍可登入。'))next=mergeStates(next,S);

   student={seat,key};localKey=name;S=next;S.logins=attendance(S,{logins:[today()]});S.misses=misses(S);persist();showView('home');notify(online?'已登入 '+seat+' 號':'暫用本機進度，連線後同步');
  }catch{msg.textContent='無法連上雲端，請確認網路後重試。本機紀錄仍在。'}
  finally{busy=false;btn.disabled=false}
 };
}
window.addEventListener('pagehide',()=>{if(guest)toggleGuest(false)});
window.addEventListener('online',()=>{if(student)sync()});
document.addEventListener('visibilitychange',()=>{if(student&&syncStatus!=='synced')sync()});
// 將相同帳號在不同裝置的字詞紀錄與已完成日期保留；同一日期同字詞取較新的作答紀錄。
function latestStamp(obj){return obj?.entryUpdatedAt||obj?.lastAttempt||obj?.lastSuccess||'';}
function mergeStates(a,b){if(a&&b&&(a.epoch||0)!==(b.epoch||0))return {...((a.epoch||0)>(b.epoch||0)?a:b),logins:attendance(a,b)};if(!a||!a.settings||!a.progress||!a.days)return normalizeState(b||{});if(!b||!b.settings||!b.progress||!b.days)return normalizeState(a||{});
 a=normalizeState(a);b=normalizeState(b);
 const newer=(a.updatedAt||'')>=(b.updatedAt||'')?a:b,other=newer===a?b:a;
 const merged={...emptyState(),...newer,settings:{...emptyState().settings,...newer.settings},progress:{},days:{},practiceSessions:{}};
 for(const id of new Set([...Object.keys(a.progress),...Object.keys(b.progress)])){
  const x=a.progress[id],y=b.progress[id];if(!WORDS_BY_ID.has(id))continue;
  if(!x||!y)merged.progress[id]=x||y;
  else {const primary=latestStamp(x)>=latestStamp(y)?x:y,secondary=primary===x?y:x;
   merged.progress[id]={...primary,successDays:Math.max(x.successDays||0,y.successDays||0)};
   if((secondary.lastSuccess||'')>(primary.lastSuccess||''))merged.progress[id].lastSuccess=secondary.lastSuccess;
  }
 }
 for(const date of new Set([...Object.keys(a.days),...Object.keys(b.days)])){
  const x=a.days[date],y=b.days[date];if(!x||!y){merged.days[date]=x||y;continue;}
  const best=(x.finished!==y.finished)?(x.finished?x:y):((x.passed?.length||0)>=(y.passed?.length||0)?x:y);
  merged.days[date]=best;
 }
 const exA=a.extraSession?.kind==='practice'?null:a.extraSession,exB=b.extraSession?.kind==='practice'?null:b.extraSession;
 merged.extraSession=(!exA||!exB)?(exA||exB||null):(exA.startedAt>=exB.startedAt?exA:exB);
 const pa={...(a.practiceSessions||{})},pb={...(b.practiceSessions||{})};
 for(const state of [a,b])if(state.extraSession?.kind==='practice'&&PRACTICE_MODES.includes(state.extraSession.mode)){
  const entry=state.extraSession,slot=state===a?pa:pb;
  if(!slot[entry.mode]||(entry.startedAt||'')>(slot[entry.mode].startedAt||''))slot[entry.mode]=entry;
 }
 for(const mode of PRACTICE_MODES){const x=pa[mode],y=pb[mode];
  if(x||y){if(!x||!y)merged.practiceSessions[mode]=x||y;
   else if((x.startedAt||'')!==(y.startedAt||''))merged.practiceSessions[mode]=(x.startedAt||'')>(y.startedAt||'')?x:y;
   else if(x.finished!==y.finished)merged.practiceSessions[mode]=x.finished?x:y;
   else merged.practiceSessions[mode]=(x.passed?.length||0)>=(y.passed?.length||0)?x:y;
  }
 }
 merged.logins=attendance(a,b);merged.misses=misses(a);for(const [id,n] of Object.entries(misses(b)))merged.misses[id]=Math.max(n,merged.misses[id]||0);merged.updatedAt=newer.updatedAt||other.updatedAt||null;return merged;
}
let game;
const pkEl=id=>ROOT.querySelector('#'+id);
function leaveGame(){
 stopRing();
 const g=game;if(!g)return;game=null;
 clearInterval(g.tick);clearTimeout(g.next);clearTimeout(g.expiry);g.unsub?.();g.network?.();
 g.clean?.();
}
function lobby(){
 leaveGame();const n=Object.keys(misses(S)).length;
 ROOT.innerHTML=`<section class="panel duel"><small>90 秒　／　100 HP</small><h1>單字 PK</h1><p>答對出拳，連擊加傷。</p>
 <label>題庫　<select id="pool"><option value="all">會考 2000 單字</option><option value="mine" ${n?'':'disabled'}>個人易錯字（${n}）</option></select></label>
 <div class="actions"><button class="button" id="create">開好友房</button><button class="button secondary" id="random">隨機配對</button><button class="button outline" id="bot">電腦陪練</button></div>
 <form id="join" class="actions"><input id="room" placeholder="6 位房號" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required><button class="button">加入房間</button></form>
 <p></p></section>`;
 if(guest){
  pkEl('create').remove();pkEl('random').remove();
  pkEl('join').outerHTML='<p>登入可雙人對戰</p>';
  pkEl('bot').onclick=()=>begin('bot');return
 }
 for(const kind of ['create','random','bot'])pkEl(kind).onclick=()=>begin(kind);
 pkEl('join').onsubmit=e=>{e.preventDefault();begin('join',pkEl('room').value)};
}
function result(title,g){
 if(game!==g)return;
 leaveGame();
 ROOT.innerHTML=`<section class="panel duel"><h2>${title}</h2><p>答對 ${g.hits} 題　最高連擊 ${g.best}</p><div id="miss-review"></div><button class="button" id="again">回對戰大廳</button></section>`;
 let index=0;
 function review(){const w=g.wrong[index];if(!w)return;
 pkEl('miss-review').innerHTML='<b>'+esc(w.word)+'</b> · '+esc(w.chinese)+'<br><button id="more" class="button outline">錯題 '+(index+1)+' / '+g.wrong.length+' ›</button>';
 pkEl('more').onclick=()=>{index=(index+1)%g.wrong.length;review()}}
 review();pkEl('again').onclick=lobby;
}
async function begin(kind,code){
 const pool=pkEl('pool').value==='mine'?Object.keys(misses(S)).map(id=>WORDS_BY_ID.get(id)).filter(Boolean):WORDS;
 if(!pool.length)return notify('目前沒有易錯字');
 const g=game={pool,deck:[],hits:0,best:0,combo:0,dealt:0,taken:0,wrong:[],bot:kind==='bot'};
 if(g.bot)return fight(g,Date.now());
 ROOT.innerHTML='<section class="panel duel"><p id="waiting">正在連線…</p><button class="button outline" id="cancel">取消</button></section>';
 pkEl('cancel').onclick=lobby;
 g.expiry=setTimeout(()=>result('等候逾時，請重新配對',g),120000);
 try{
  const f=g.f=await connect();if(game!==g)return;
  const now=()=>Date.now()+f.offset;
  const queue=f.ref('queue/'+f.uid);
  if(kind==='random'){
   const list=(await f.get(f.ref('queue'))).val()||{};
   code=shuffle(Object.entries(list).filter(([uid,q])=>uid!==f.uid&&now()-q.time<110000))[0]?.[1].code;
  }
  if(game!==g)return;
  const host=!code;
  code=code||String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
  const path='rooms/'+code,room=f.ref(path);
  g.out=f.ref(path+'/'+(host?'a':'b'));
  if(host){
   await f.set(room,{host:f.uid,time:f.serverTimestamp()});
   if(game!==g){await f.remove(room);return}
   g.clean=()=>f.remove(room).catch(()=>{});
   pkEl('waiting').textContent=kind==='random'?'等待同學配對…':'請同學輸入房號 '+code;
   if(kind==='random'){
    await f.onDisconnect(queue).remove();
    if(game!==g)return;
    await f.set(queue,{code,time:f.serverTimestamp()});
    if(game!==g){f.remove(queue);return}
    g.clean=()=>{f.remove(queue).catch(()=>{});f.remove(room).catch(()=>{})};
   }
  }else{
   await f.set(f.ref(path+'/peer'),{id:f.uid,start:f.serverTimestamp()});
   if(game!==g)return;
  }
  g.unsub=f.onValue(room,s=>{
   if(game!==g)return;
   const r=s.val();if(!r)return result('房間已關閉',g);
   if(!r.peer)return;
   if(!g.started){
    if(host&&kind==='random')f.remove(queue).catch(()=>{});
    g.clean=()=>{if(host)setTimeout(()=>f.remove(room).catch(()=>{}),15000)};
    fight(g,r.peer.start+3000);
   }
   g.taken=(host?r.b:r.a)||0;
   tick(g);
  },()=>result('房間已關閉或無權加入',g));
  g.network=f.onValue(f.ref('.info/connected'),s=>{g.disconnected=!s.val();if(g.started)tick(g)});
 }catch{result('連線失敗，請確認網路、房號或空位',g)}
}
function fight(g,start){
 clearTimeout(g.expiry);g.started=start;g.botNext=start+3300;
 ROOT.innerHTML=`<section class="panel duel playing"><div class="score"><div class="pkline"><b id="me"></b><strong id="clock"></strong><b id="them"></b></div><div class="pkline"><progress id="hp1" max="100"></progress><progress id="hp2" max="100"></progress></div></div><div class="stage"><canvas id="ring" aria-label="藍方是你，紅方是對手"></canvas><span id="combo"></span><button id="quit">退出</button></div><div id="quiz"></div></section>`;
 startRing(g);
 pkEl('quit').onclick=()=>{if(confirm('要退出這場對戰嗎？')){if(g.f)g.f.set(g.out,-1).catch(()=>{});lobby()}};
 g.tick=setInterval(()=>tick(g),150);tick(g);
}
function tick(g){
 if(game!==g||g.ending)return;
 const t=Date.now()+(g.f?.offset||0),elapsed=t-g.started;
 if(g.taken===-1)return result('對手已退出',g);
 if(g.bot&&t>=g.botNext){g.botNext=t+3300;if(Math.random()<.73)g.taken+=10}
 const mine=100-g.taken,other=100-g.dealt;
 ringScore(g,mine,other);
 pkEl('clock').textContent=elapsed<0?'準備 '+Math.ceil(-elapsed/1000):Math.max(0,Math.ceil(90-elapsed/1000))+' 秒';
 pkEl('combo').textContent=g.disconnected?'連線中斷，等待重連…':'連擊 × '+g.combo;
 if(elapsed>=90000||mine<=0||other<=0){
  if(g.sending&&elapsed<95000)return;
  if((mine<=0||other<=0)&&!g.disconnected&&!g.sending){
   g.ending=true;clearInterval(g.tick);clearTimeout(g.next);
   g.next=setTimeout(()=>result(mine===other?'平手':mine>other?'K.O.　你贏了！':'K.O.　對手獲勝',g),1950);return
  }
  return result(g.disconnected||g.sending?'連線中斷，未判定勝負':mine===other?'平手':mine>other?'你贏了！':'再挑戰一次',g)
 }
 if(elapsed<0||g.disconnected||g.locked)return;
 g.locked=true;
 if(!g.deck.length)g.deck=shuffle([...g.pool]);
 const w=g.deck.pop(),choices=shuffle([w,...distractors(w,'e2c')]);
 pkEl('quiz').innerHTML='<h1>'+esc(w.word)+'</h1><div class="pkopts">'+choices.map(x=>'<button class="button outline">'+esc(x.chinese)+'</button>').join('')+'</div><p id="feedback"></p>';
 const buttons=[...pkEl('quiz').querySelectorAll('button')];
 buttons.forEach((b,i)=>b.onclick=async()=>{
  if(game!==g||g.ending||g.disconnected||Date.now()+(g.f?.offset||0)>=g.started+90000)return;
  buttons.forEach(x=>x.disabled=true);buttons[choices.indexOf(w)].classList.add('good');
  const right=choices[i]===w;
  if(right){
   g.hits++;g.best=Math.max(g.best,++g.combo);
   const hit=Math.min(100-g.dealt,10+Math.min(5,g.combo-1));
   pkEl('feedback').textContent='✓ '+w.chinese;
   if(g.f){
    g.sending=true;
    try{await g.f.set(g.out,g.dealt+hit)}catch{return result('傳送失敗，未判定勝負',g)}
    g.sending=false;
   }
   g.dealt+=hit;
  }else{
   b.classList.add('bad');g.combo=0;g.wrong.push(w);recordMiss(w.id);persist();
   pkEl('feedback').textContent=w.word+' · '+w.chinese;
  }
  if(game!==g)return;tick(g);
  if(!g.ending)g.next=setTimeout(()=>g.locked=false,right?620:1200);
 });
}
function sessionToday(){return S.days[today()]||null;}
function profile(word){return S.progress[word.id]||null;}
function everLearned(w){const p=profile(w);return !!(p&&(p.lastSuccess||p.successDays>0));}
function unseenCount(){return WORDS.filter(w=>!everLearned(w)).length;}
function dueCount(){return WORDS.filter(w=>{const p=profile(w);return p && p.lastSuccess && p.nextDue<=today();}).length;}
function matureCount(){return WORDS.filter(w=>{const p=profile(w);return p && p.stage>=4 && p.successDays>=3;}).length;}
function dateProjection(){
 const remaining=unseenCount(),mode=S.settings.goal,day=sessionToday(),now=today();
 // Today's queue is fixed. Later sessions reserve up to half the quota for review.
 const quota=mode===15?lightMetrics().dailyNew:mode-Math.min(dueCount(),mode/2);
 const first=day?(day.queue||[]).filter(id=>WORDS_BY_ID.has(id)&&!everLearned(WORDS_BY_ID.get(id))).length:quota;
 const rest=Math.max(0,remaining-first);
 const estimatedNew=mode===15?Math.ceil(rest/Math.max(1,diffDays(now,FINAL_STUDY))):mode/2;
 // Light plans recalculate each morning. With fewer words than days, study one per day.
 const more=mode===15?Math.min(rest,Math.max(1,diffDays(now,FINAL_STUDY))):Math.ceil(rest/estimatedNew);
 return {days:remaining?1+more:0,estimatedNew,date:addDays(now,more),remaining}
}
function hero(){const left=Math.max(0,diffDays(today(),EXAM));return `<section class="hero"><div><div class="eyebrow">會考單字 · 每天一點</div><h1>今天的進度，從這裡開始 ☀️</h1></div><div class="hero-date"><small>距會考還有</small><b>${left} 天</b><small>5 / 15–16</small></div></section>`;}
function goalButtons(){const current=S.settings.goal,locked=!!sessionToday(),m=lightMetrics();return `<div class="goal-grid">
 <button class="goal-btn ${current===15?'selected':''}" data-goal="15" aria-pressed="${current===15}"><span class="goal-name">🌱 輕量組</span><b>${m.planned}<small> 個／今天</small></b><span>新 ${m.dailyNew} ＋複習 ${m.reviews}</span></button>
 <button class="goal-btn ${current===30?'selected':''}" data-goal="30" aria-pressed="${current===30}"><span class="goal-name">✨ 標準組</span><b>30<small> 個／天</small></b><span>固定配額</span></button>
 <button class="goal-btn ${current===50?'selected':''}" data-goal="50" aria-pressed="${current===50}"><span class="goal-name">🚀 考前衝刺</span><b>50<small> 個／天</small></b><span>固定配額</span></button></div>${locked?'<p class="help">明天起生效</p>':''}`;}

function progressBar(done,total){return `<div class="progress-track"><div style="width:${total?Math.min(100,done/total*100):0}%"></div></div><div class="progress-meta"><span>${done} / ${total} 詞目</span><span>${total?Math.round(done/total*100):0}%</span></div>`;}
function renderHome(){
 const day=sessionToday(),g=dayGoal(day),passed=day?.passed?.length||0,projection=dateProjection(),finish=day?.finished,m=lightMetrics();
 const extra=S.extraSession?.day===today()&&!S.extraSession.finished?S.extraSession:null;
 const left=Math.max(0,diffDays(today(),EXAM));
 ROOT.innerHTML=`<section class="hero home-task-merged"><div class="task-hero-head"><div><div class="eyebrow">會考單字 · 每天一點</div><h1>☀️ 英翻中</h1><p>${goalLabel(day)} · ${g} 個</p></div><div class="hero-date"><small>距離會考</small><b>${left} 天</b><small>5 / 15–16</small></div><div class="home-quickstat quickstat-learned"><span>首次答對</span><strong>${WORDS.length-unseenCount()}</strong><small>／${WORDS.length}</small></div><div class="home-quickstat quickstat-mastered"><span>已精熟</span><strong>${matureCount()}</strong><small>跨日記住</small></div></div><div class="task-progress"><div class="task-status"><span>${finish?'✓ 已完成':day?'進行中':'今天一起開始'}</span><strong>${passed} / ${g}</strong></div>${progressBar(passed,g)}</div><button id="start-study" class="button wide big-action">${finish?'查看完成紀錄':day?'繼續今日練習 →':'開始英翻中 →'}</button>${finish?`<div class="extra-actions"><button id="extra-review-home" class="extra-btn review">🔁 再練一次</button><button id="extra-preview-home" class="extra-btn preview" ${unseenCount()===0?'disabled':''}>🚀 繼續學新字</button></div>`:''}${extra?`<button id="extra-resume-home" class="button outline wide resume-extra" style="margin-top:10px">接著練 ${goalLabel(extra)} · ${extra.passed.length}/${extra.goal}</button>`:''}</section>`+
 `<section class="panel learning-goals"><div class="section-head"><div><h2>📆 每日學習量</h2></div></div>${goalButtons()}<div class="goal-forecast"><span>🏁 首輪預估</span><strong>${formatDay(projection.date)}</strong><small>剩下 ${projection.remaining} 個未首次答對${S.settings.goal===15?` · 每天約 ${m.dailyNew} 個新字`:''}</small></div></section>`;
 if(!student){ROOT.insertAdjacentHTML('afterbegin',seatForm());accountEvents()}else{ROOT.insertAdjacentHTML('afterbegin','<section id="welcome"></section>');welcome()}
 ROOT.querySelector('#start-study').addEventListener('click',()=>finish?showFinished(day):startStudy());
 ROOT.querySelectorAll('[data-goal]').forEach(b=>b.addEventListener('click',()=>setGoal(+b.dataset.goal)));
 if(finish){ROOT.querySelector('#extra-review-home').onclick=()=>startExtra('review');ROOT.querySelector('#extra-preview-home').onclick=()=>startExtra('preview');}
 if(extra)ROOT.querySelector('#extra-resume-home').onclick=()=>{currentPracticeMode=null;renderQuiz(true)};
}
function setGoal(goal){if(!GOALS.includes(goal))return;S.settings.goal=goal;persist();renderHome();}
function startPlan(mode){
 const chosen=[],selected=new Set(),due=WORDS.filter(w=>{const p=profile(w);return p&&p.lastSuccess&&p.nextDue<=today();}).sort((a,b)=>{
  const x=S.progress[a.id],y=S.progress[b.id];return x.nextDue.localeCompare(y.nextDue)||(x.stage-y.stage)||a.word.localeCompare(b.word);
 });
 let planned;
 if(mode===15){const m=lightMetrics();
  for(const w of due.slice(0,m.reviews)){selected.add(w.id);chosen.push(w.id);}
  chosen.push(...chooseUnseen(m.dailyNew,selected));
  planned=Math.max(1,chosen.length);
 }else{
  planned=mode;
  const reviewBudget=Math.min(due.length,Math.floor(planned*.5));
  for(const w of due.slice(0,reviewBudget)){selected.add(w.id);chosen.push(w.id);}
  chosen.push(...chooseUnseen(Math.max(0,planned-chosen.length),selected));
 }
 // 字庫全部接觸後仍可每天複習；補足不足額時以最久未練的詞優先。
 if(chosen.length<planned){const rest=WORDS.filter(w=>!selected.has(w.id)).sort((a,b)=>
  (profile(a)?.nextDue||'').localeCompare(profile(b)?.nextDue||'')||(hashId(today()+a.id)-hashId(today()+b.id)));
  for(const w of rest){if(chosen.length>=planned)break;chosen.push(w.id);selected.add(w.id);}
 }
 const goal=chosen.length;
 return {mode,goal,plan:chosen,queue:[...chosen],passed:[],fails:{},startedAt:new Date().toISOString(),finished:false,finishedAt:null,cloudConfirmedAt:null,cloudSyncedPasses:[]};
}
async function startStudy(){let d=sessionToday();if(!d){d=startPlan(S.settings.goal);S.days[today()]=d;persist();}if(d.finished){showFinished(d);return;} renderQuiz();}
function hashId(str){let h=2166136261;for(const c of str){h=Math.imul(h^c.charCodeAt(0),16777619);}return h>>>0;}
// 彈性練習只更新詞彙熟練度與首輪進度，不新增隔日的完成簽到。
function extraQuota(kind){if(kind==='review')return sessionToday()?.plan?.length||0;
 if(S.settings.goal===15){const daysLeft=Math.max(1,diffDays(today(),FINAL_STUDY));return Math.min(unseenCount(),Math.max(1,Math.ceil(unseenCount()/daysLeft)));}
 return Math.min(unseenCount(),S.settings.goal);
}
function startExtra(kind){currentPracticeMode=null;const todayDay=sessionToday();if(!todayDay?.finished){notify('先完成今天的任務，再自由加練。');return;}
 let plan=[];if(kind==='review'){plan=shuffle([...(todayDay.plan||todayDay.passed||[])]);}else if(kind==='preview'){
  const quota=extraQuota(kind);plan=chooseUnseen(quota,new Set());
 }else return;
 if(!plan.length){notify(kind==='preview'?'所有新字都學過了，可以選擇再練一次。':'今天尚無可複習的單字。');return;}
 S.extraSession={kind,day:today(),goal:plan.length,plan:[...plan],queue:[...plan],passed:[],fails:{},startedAt:new Date().toISOString(),finished:false,finishedAt:null};persist();renderQuiz(true);
}
const PRACTICE_MODES=['c2e','cloze'];
function activeExtraSession(){return currentPracticeMode?S.practiceSessions?.[currentPracticeMode]||null:S.extraSession;}
const CLOZE={
 "umbrella":["雨傘","It started to rain, so I opened my __ to stay dry.","開始下雨了，我撐起雨傘，免得淋濕。",["umbrella","key","wallet","camera"]],
 "key":["鑰匙","I can't unlock the front door because I lost my __.","我弄丟了鑰匙，所以打不開大門。",["umbrella","key","wallet","camera"]],
 "wallet":["皮夾","I keep my cash and credit cards in my __.","我把現金和信用卡放在皮夾裡。",["umbrella","key","wallet","camera"]],
 "camera":["相機","The photographer put a new lens on her __.","攝影師幫相機裝上了新鏡頭。",["umbrella","key","wallet","camera"]],
 "library":["圖書館","I borrowed three books from the school __ and returned them a week later.","我從學校圖書館借了三本書，一週後就還了。",["library","hospital","airport","bank"]],
 "hospital":["醫院","The ambulance took the injured driver to the __ for surgery.","救護車把受傷的駕駛送到醫院開刀。",["library","hospital","airport","bank"]],
 "airport":["機場","We went to the __ to catch our flight to Japan.","我們到機場搭機前往日本。",["library","hospital","airport","bank"]],
 "bank":["銀行","My sister opened a savings account at the __.","我姊姊在銀行開了儲蓄帳戶。",["library","hospital","airport","bank"]],
 "hungry":["餓的","I skipped breakfast, so I was very __ by noon.","我沒吃早餐，所以中午就很餓了。",["hungry","thirsty","sleepy","angry"]],
 "thirsty":["口渴的","My mouth is dry. I'm so __ that I could drink a whole bottle of water.","我口乾舌燥，渴得可以喝下一整瓶水。",["hungry","thirsty","sleepy","angry"]],
 "sleepy":["想睡的","I could hardly keep my eyes open because I was so __.","我睏得眼睛都快睜不開了。",["hungry","thirsty","sleepy","angry"]],
 "angry":["生氣的","Dad was so __ about the broken window that his face turned red and he shouted.","爸爸看到窗戶破了，氣得滿臉通紅，還大聲吼了起來。",["hungry","thirsty","sleepy","angry"]],
 "borrow":["借入","May I __ your pen? I'll give it back after class.","我可以借你的筆嗎？下課後我就還你。",["borrow","lend","spend","cost"]],
 "lend":["借出","I have two bikes, so I can __ you one for the weekend.","我有兩輛腳踏車，週末可以借你一輛。",["borrow","lend","spend","cost"]],
 "spend":["花費","How much time do you __ doing homework every day?","你每天花多少時間寫功課？",["borrow","lend","spend","cost"]],
 "cost":["價值、要價","How much does a ticket to the show __?","這場表演的票一張多少錢？",["borrow","lend","spend","cost"]],
 "dentist":["牙醫","My tooth hurt, so the __ checked it for cavities.","我牙痛，所以牙醫幫我檢查有沒有蛀牙。",["dentist","driver","farmer","waiter"]],
 "driver":["駕駛","The bus __ stopped at the red light and waited for it to turn green.","公車司機在紅燈前停車，等著綠燈亮起。",["dentist","driver","farmer","waiter"]],
 "farmer":["農夫","The __ grows rice in the fields behind our house.","那位農夫在我們家後面的田裡種稻。",["dentist","driver","farmer","waiter"]],
 "waiter":["服務生","The __ brought us menus and took our order.","服務生拿菜單給我們，並幫我們點餐。",["dentist","driver","farmer","waiter"]],
 "kitchen":["廚房","Mom is cooking dinner on the stove in the __.","媽媽正在廚房用爐子煮晚餐。",["kitchen","bedroom","bathroom","garage"]],
 "bedroom":["臥室","My bed and the lamp beside it are in my __.","我的床和床邊的燈都在我的臥室裡。",["kitchen","bedroom","bathroom","garage"]],
 "bathroom":["浴室","I left my towel next to the shower in the __.","我把毛巾放在浴室的淋浴間旁邊。",["kitchen","bedroom","bathroom","garage"]],
 "garage":["車庫","Dad parked the car inside the __ and shut the door.","爸爸把車停進車庫，然後關上門。",["kitchen","bedroom","bathroom","garage"]],
 "spring":["春天","After winter ends, the flowers start to bloom in __.","冬天結束後，花兒在春天開始綻放。",["spring","summer","autumn","winter"]],
 "summer":["夏天","In Taiwan, July and August are the hottest months of __.","在台灣，七月和八月是夏天最熱的兩個月。",["spring","summer","autumn","winter"]],
 "autumn":["秋天","The season between summer and winter is called __.","夏天和冬天之間的季節叫做秋天。",["spring","summer","autumn","winter"]],
 "winter":["冬天","In Japan, December marks the beginning of __, the coldest season.","在日本，十二月是最冷的季節冬天的開始。",["spring","summer","autumn","winter"]],
 "ear":["耳朵","I can hear well with my right __ but not my left one.","我的右耳聽得很清楚，但左耳聽不清楚。",["ear","nose","tongue","knee"]],
 "nose":["鼻子","I have a cold and can't breathe through my __.","我感冒了，無法用鼻子呼吸。",["ear","nose","tongue","knee"]],
 "tongue":["舌頭","The soup was so hot that I burned my __ when I tasted it.","湯太燙了，我試喝時燙傷了舌頭。",["ear","nose","tongue","knee"]],
 "knee":["膝蓋","The joint in the middle of your leg that bends when you sit is your __.","坐下時，腿中間會彎曲的關節就是膝蓋。",["ear","nose","tongue","knee"]],
 "before":["在…之前","Please wash your hands __ you start eating, not after you finish.","請在開始吃飯前洗手，別等到吃完才洗。",["before","until","during","since"]],
 "until":["直到","The store won't open __ nine, so we have to wait outside.","這家店九點才開門，所以我們得在外面等。",["before","until","during","since"]],
 "during":["在…期間","No one spoke __ the entire movie, from beginning to end.","整部電影從頭到尾都沒有人說話。",["before","until","during","since"]],
 "since":["自從","We have lived here __ we moved to Taipei in 2018.","自從二〇一八年搬到台北後，我們就一直住在這裡。",["before","until","during","since"]],
 "because":["因為","I stayed home __ I had a high fever.","我因為發高燒而待在家裡。",["because","but","or","so"]],
 "but":["但是","I wanted to join the race, __ my doctor told me to rest instead.","我想參加比賽，但醫生叫我休息。",["because","but","or","so"]],
 "or":["否則","Hurry up, __ we'll miss the last train!","快一點，否則我們會錯過末班車！",["because","but","or","so"]],
 "so":["所以","It was too dark to read, __ I turned on the light to see the words.","天色太暗，看不清楚書上的字，所以我開燈好看清楚文字。",["because","but","or","so"]],
 "desert":["沙漠","Camels can travel across the hot, dry __ for days without drinking.","駱駝能在炎熱乾燥的沙漠中走好幾天而不喝水。",["desert","dessert","forest","island"]],
 "dessert":["甜點","After the main course, we had chocolate cake for __.","主餐之後，我們吃了巧克力蛋糕當甜點。",["desert","dessert","forest","island"]],
 "forest":["森林","Hundreds of tall trees grew close together in the __.","森林裡密密麻麻地長著好幾百棵大樹。",["desert","dessert","forest","island"]],
 "island":["島嶼","Taiwan is an __ surrounded by water on all sides.","台灣是一座四面環水的島嶼。",["desert","dessert","forest","island"]],
 "quiet":["安靜的","Please be __. The baby is sleeping, and even a small noise may wake her.","請安靜。寶寶在睡覺，一點聲音都可能吵醒她。",["quiet","quite","quick","quit"]],
 "quite":["相當","The puzzle was __ difficult, but we finally solved it.","這道謎題相當難，但我們終於解開了。",["quiet","quite","quick","quit"]],
 "quick":["迅速的","We had only five minutes, so we took a __ look at the map and left.","我們只有五分鐘，所以很快地看了一下地圖就離開了。",["quiet","quite","quick","quit"]],
 "quit":["停止、戒掉","My uncle decided to __ smoking for his health.","我叔叔為了健康決定戒菸。",["quiet","quite","quick","quit"]],
 "ship":["船","We crossed the ocean on a large __ with over a thousand passengers.","我們搭乘一艘載有一千多名乘客的大船橫渡海洋。",["ship","sheep","shirt","skirt"]],
 "sheep":["綿羊","The farmer cut the wool off each __ in the spring.","農夫在春天替每隻綿羊剪羊毛。",["ship","sheep","shirt","skirt"]],
 "shirt":["襯衫","He wore a tie under the collar of his white __.","他在白襯衫的衣領下繫了條領帶。",["ship","sheep","shirt","skirt"]],
 "skirt":["裙子","She wore a blouse and a long __ that covered her knees.","她穿著女用上衣和一件蓋過膝蓋的長裙。",["ship","sheep","shirt","skirt"]],
 "ant":["螞蟻","A tiny six-legged __ carried a crumb back to its nest under the ground.","一隻有六隻腳的小螞蟻把碎屑搬回地下的巢裡。",["ant","and","bee","butterfly"]],
 "and":["和","Both Amy __ her brother enjoy swimming.","艾美和她弟弟都喜歡游泳。",["ant","and","bee","butterfly"]],
 "bee":["蜜蜂","The __ flew back to the hive to make honey.","蜜蜂飛回蜂巢釀蜜。",["ant","and","bee","butterfly"]],
 "butterfly":["蝴蝶","The caterpillar grew into a beautiful __ with colorful wings.","毛毛蟲變成一隻有著彩色翅膀的美麗蝴蝶。",["ant","and","bee","butterfly"]],
 "knife":["刀子","Use a sharp __ to cut the apple in half.","用一把鋒利的刀子把蘋果切成兩半。",["knife","spoon","fork","plate"]],
 "spoon":["湯匙","I used a __ to scoop up the last bit of soup.","我用湯匙舀起最後一口湯。",["knife","spoon","fork","plate"]],
 "fork":["叉子","The __ I use to eat spaghetti has four long points.","我吃義大利麵用的叉子有四根長尖齒。",["knife","spoon","fork","plate"]],
 "plate":["盤子","Put the sandwiches on a large flat __ in the middle of the table.","把三明治放在桌子中央的大平盤上。",["knife","spoon","fork","plate"]],
 "yesterday":["昨天","Today is Friday, so __ was Thursday.","今天是星期五，所以昨天是星期四。",["yesterday","tomorrow","tonight","today"]],
 "tomorrow":["明天","If today is Monday, __ will be Tuesday.","如果今天是星期一，明天就是星期二。",["yesterday","tomorrow","tonight","today"]],
 "tonight":["今晚","It's noon now. Let's watch the stars at ten __ before we go to bed.","現在是中午。我們今晚十點睡前一起看星星吧。",["yesterday","tomorrow","tonight","today"]],
 "today":["今天","Yesterday was Sunday, so __ is Monday.","昨天是星期日，所以今天是星期一。",["yesterday","tomorrow","tonight","today"]],
 "heavy":["重的","This box weighs fifty kilos. It's too __ for me to lift alone.","這個箱子重五十公斤，太重了，我一個人搬不動。",["heavy","expensive","narrow","deep"]],
 "expensive":["昂貴的","That watch costs more than I earn in a year. It's too __ for me to buy.","那支手錶比我一年的收入還高，太貴了，我買不起。",["heavy","expensive","narrow","deep"]],
 "narrow":["狹窄的","The road is so __ that two cars cannot pass side by side.","這條路窄得無法讓兩輛車並排通過。",["heavy","expensive","narrow","deep"]],
 "deep":["深的","The pool is three meters __, so my feet can't touch the bottom.","游泳池有三公尺深，所以我的腳碰不到池底。",["heavy","expensive","narrow","deep"]],
 "minute":["分鐘","Sixty seconds make one __.","六十秒等於一分鐘。",["minute","hour","week","year"]],
 "hour":["小時","Sixty minutes make one __.","六十分鐘等於一小時。",["minute","hour","week","year"]],
 "week":["星期","I go swimming twice a __, every Monday and Thursday.","我每週游兩次泳，固定在星期一和星期四。",["minute","hour","week","year"]],
 "year":["年","It takes the earth about one __ to travel around the sun.","地球繞太陽一圈大約需要一年。",["minute","hour","week","year"]],
 "north":["北方","On most maps, __ is at the top, opposite south.","大多數地圖的上方是北方，與南方相對。",["north","south","east","west"]],
 "south":["南方","Kaohsiung is far to the __ of Taipei, toward the bottom of the map.","高雄在台北南方很遠的地方，靠近地圖下方。",["north","south","east","west"]],
 "east":["東方","The sun rises in the __ every morning.","太陽每天早晨從東方升起。",["north","south","east","west"]],
 "west":["西方","We faced the __ to watch the sun set over the sea.","我們面向西方，看著太陽落入海中。",["north","south","east","west"]],
 "win":["贏得","Our team hopes to __ first prize in the contest.","我們這一隊希望在比賽中贏得第一名。",["win","lose","fail","beat"]],
 "lose":["弄丟","Keep your ticket in your pocket so you don't __ it on the way.","把票放在口袋裡，路上才不會弄丟。",["win","lose","fail","beat"]],
 "fail":["不及格","You need sixty points to pass. If you get only forty, you will __ the test.","六十分才及格。如果你只考四十分，這次測驗就會不及格。",["win","lose","fail","beat"]],
 "beat":["擊敗","We managed to __ the other team by three points.","我們以三分之差擊敗了對手。",["win","lose","fail","beat"]],
 "weather":["天氣","The __ report says it will rain all day tomorrow.","氣象預報說明天一整天都會下雨。",["weather","whether","wind","snow"]],
 "whether":["是否","I haven't decided __ to go by bus or by train.","我還沒決定要搭公車還是搭火車。",["weather","whether","wind","snow"]],
 "wind":["風","A strong __ blew my hat off my head.","一陣強風吹走了我的帽子。",["weather","whether","wind","snow"]],
 "snow":["雪","The children made a snowman with the fresh white __ on the ground.","孩子們用地上剛落下的白雪堆了一個雪人。",["weather","whether","wind","snow"]],
 "meat":["肉","My brother eats vegetables but no __, not even chicken or beef.","我弟弟吃蔬菜，但不吃肉，連雞肉和牛肉都不吃。",["meat","meet","meal","milk"]],
 "meet":["見面","Let's __ at the school gate at eight and walk to the park together.","我們八點在校門口見面，再一起走去公園吧。",["meat","meet","meal","milk"]],
 "meal":["一餐","Breakfast is usually the first __ of the day.","早餐通常是一天當中的第一餐。",["meat","meet","meal","milk"]],
 "milk":["牛奶","The farmer gets fresh __ from his cows every morning and pours it into bottles.","農夫每天早上擠出新鮮的牛奶，再把牛奶裝進瓶子裡。",["meat","meet","meal","milk"]],
 "flower":["花","A rose is a kind of __ that often smells sweet.","玫瑰是一種常有甜美香氣的花。",["flower","flour","floor","door"]],
 "flour":["麵粉","Mix the wheat __ with water to make dough for bread.","把小麥麵粉和水混合，揉成做麵包的麵團。",["flower","flour","floor","door"]],
 "floor":["地板","I dropped my pencil, and it rolled across the __ under a chair.","我的鉛筆掉了，沿著地板滾到椅子底下。",["flower","flour","floor","door"]],
 "door":["門","Someone is knocking at the front __. Can you let them in?","有人在敲大門，你可以讓對方進來嗎？",["flower","flour","floor","door"]],
 "who":["誰","__ is the girl in the red dress? She's my cousin.","穿紅洋裝的女孩是誰？她是我表妹。",["who","where","when","why"]],
 "where":["在哪裡","__ did you put my glasses? On your desk.","你把我的眼鏡放在哪裡？在你的書桌上。",["who","where","when","why"]],
 "when":["什麼時候","__ will the train arrive? At half past eight.","火車什麼時候到？八點半。",["who","where","when","why"]],
 "why":["為什麼","__ did you leave early? Because I felt sick.","你為什麼提早離開？因為我不舒服。",["who","where","when","why"]],
 "always":["總是","I __ walk to school, even on rainy days. I never go any other way.","我總是走路上學，下雨天也一樣，從沒有例外。",["always","never","sometimes","already"]],
 "never":["從不","I have __ been on a plane. Tomorrow will be my very first flight.","我從沒搭過飛機，明天將是我第一次搭機。",["always","never","sometimes","already"]],
 "sometimes":["有時候","I usually make lunch at home, but I __ eat out, about once a week.","我通常在家做午餐，但有時會外食，大約一週一次。",["always","never","sometimes","already"]],
 "already":["已經","You don't need to buy tickets. I've __ bought them for us.","你不用買票了，我已經幫我們買好了。",["always","never","sometimes","already"]],
 "bread":["麵包","I need two slices of __ to make a sandwich.","我需要兩片麵包來做三明治。",["bread","beard","beach","bridge"]],
 "beard":["鬍鬚","Grandpa has a long white __ growing from his chin.","爺爺的下巴留著長長的白鬍鬚。",["bread","beard","beach","bridge"]],
 "beach":["海灘","We built a sandcastle on the __ beside the sea.","我們在海邊的沙灘上蓋了一座沙堡。",["bread","beard","beach","bridge"]],
 "bridge":["橋","We crossed the river by walking over the __.","我們走過橋，到了河的對岸。",["bread","beard","beach","bridge"]],
 "piece":["一片","May I have one more __ of cake?","我可以再吃一塊蛋糕嗎？",["piece","peace","price","prize"]],
 "peace":["和平","After years of war, the two countries finally made __.","經過多年的戰爭，兩國終於和解了。",["piece","peace","price","prize"]],
 "price":["價格","The __ of these shoes went down from $80 to $50.","這雙鞋的價格從八十元降到五十元。",["piece","peace","price","prize"]],
 "prize":["獎品","She received a gold medal as a __ for winning the race.","她贏得比賽，獲得一面金牌作為獎賞。",["piece","peace","price","prize"]],
 "picnic":["野餐","We packed lunch in a basket and spread a blanket on the grass for a __.","我們把午餐裝進籃子，在草地上鋪好毯子準備野餐。",["picnic","party","race","exam"]],
 "party":["派對","At my birthday __, my friends sang to me as I blew out the candles on my cake.","在我的生日派對上，朋友們唱歌給我聽，我吹熄了蛋糕上的蠟燭。",["picnic","party","race","exam"]],
 "race":["賽跑","The fastest runner crossed the finish line first and won the __.","跑得最快的選手率先越過終點線，贏得了賽跑。",["picnic","party","race","exam"]],
 "exam":["考試","The teacher told us to put down our pens when the final __ ended.","期末考結束時，老師叫我們放下筆。",["picnic","party","race","exam"]],
 "learn":["學會","I want to __ how to swim, so I signed up for lessons.","我想學游泳，所以報名上課了。",["learn","teach","read","write"]],
 "teach":["教導","Could you __ me how to play the guitar? You're such a good player.","你可以教我彈吉他嗎？你彈得真好。",["learn","teach","read","write"]],
 "read":["閱讀","I can __ the words on the sign, even from far away.","即使距離很遠，我也看得懂告示牌上的字。",["learn","teach","read","write"]],
 "write":["書寫","Please __ your name on this blank sheet with a pen.","請用筆把名字寫在這張白紙上。",["learn","teach","read","write"]],
 "early":["提早的","We arrived twenty minutes __, so we had to wait for the doors to open.","我們提早二十分鐘到，只好等著開門。",["early","late","slow","fast"]],
 "late":["遲到的","Class started at eight, but I arrived at eight ten. I was ten minutes __.","八點開始上課，我八點十分才到，遲到了十分鐘。",["early","late","slow","fast"]],
 "slow":["慢的","The old computer is so __ that it takes ten minutes to open a file.","這台舊電腦慢得開一個檔案要花十分鐘。",["early","late","slow","fast"]],
 "fast":["快速的","This train is twice as __ as the old one. It takes only half the time to get there.","這班火車的速度是舊車的兩倍，只要一半的時間就能抵達。",["early","late","slow","fast"]]
};
let spellMode=true;
function startPractice(mode,fromToday=false){leaveGame();
 clearTimeout(advanceTimer);

 if(!PRACTICE_MODES.includes(mode))return;
 if(fromToday)spellMode=true;
 if(!S.practiceSessions)S.practiceSessions={};
 currentPracticeMode=mode;
 const previous=S.practiceSessions[mode];
 // 每種題型各自保存，未完成直接接續；不出現切換確認視窗。
 const daily=mode==='c2e'&&sessionToday()?.finished;
 const useToday=daily&&(fromToday||previous?.day!==today()||!previous?.fromTask);
 const compatible=mode!=='cloze'||previous?.queue?.every(id=>Object.prototype.hasOwnProperty.call(CLOZE,id));
 if(previous&&!previous.finished&&previous.queue?.length&&compatible&&(!useToday||(previous.fromTask&&previous.day===today()))){renderQuiz(true);return;}
 let plan;
 if(mode==='cloze'){
  const ids=Object.keys(CLOZE),remaining=previous?.remainingIds?.filter(id=>Object.prototype.hasOwnProperty.call(CLOZE,id));
  const deck=remaining?.length?remaining:shuffle(ids);
  plan=deck.splice(0,10);
  S.practiceSessions[mode]={remainingIds:deck};
 }else if(useToday)plan=shuffle([...sessionToday().plan]);
 else{
  const learned=shuffle(WORDS.filter(w=>everLearned(w))).slice(0,10).map(w=>w.id);
  plan=[...learned,...chooseUnseen(10-learned.length,new Set(learned))].slice(0,10);
 }
 if(!plan.length){notify('目前沒有可練習的單字。');return;}
 S.practiceSessions[mode]={...(mode==='cloze'?S.practiceSessions[mode]:{}),fromTask:!!useToday,kind:'practice',mode,day:today(),goal:plan.length,plan:[...plan],queue:[...plan],passed:[],fails:{},startedAt:new Date().toISOString(),finished:false,finishedAt:null};
 persist();renderQuiz(true);
}
function finishExtra(d){if(!d.finished){d.finished=true;d.finishedAt=new Date().toISOString();persist();}}
function showExtraFinished(d){
 showView('extra-finished');if(d.kind==='practice')document.querySelectorAll('.nav-btn[data-practice]').forEach(b=>b.classList.toggle('active',b.dataset.practice===d.mode));
 const practice=d.kind==='practice',review=d.kind==='review';
 ROOT.innerHTML=`<section class="panel center success-panel"><div class="success-icon">${practice?'🎯':review?'🔁':'🚀'}</div><h1>${practice?'這輪練完了！':review?'複習完成！':'新字學完這一輪！'}</h1><p>這一輪練習了 <b>${d.passed.length}</b> 個詞目。</p>${practice?'<p class="practice-note">考前加強練習，不影響 2,000 字學習進度。</p>':`<span class="pill good">${sessionToday()?.finished?'今日任務已完成':'加練不影響每日任務'}</span>`}<div class="actions" style="justify-content:center"><button id="extra-again" class="button">${practice?'同題型再練一輪':review?'再練一次':'繼續學新字'}</button><button class="button secondary" data-view="home">回首頁</button></div></section>`;
 ROOT.querySelector('#extra-again').onclick=()=>practice?startPractice(d.mode):startExtra(d.kind);
 ROOT.querySelector('[data-view="home"]').onclick=()=>showView('home');
}
function questionMode(w,day){
 if(day?.kind!=='practice')return 'e2c';
 return day.mode==='cloze'?'cloze':day.mode==='c2e'?(spellMode?'spell':'c2e'):'e2c';
}
function shuffle(arr){for(let i=arr.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;}
function sentenceFor(w,hide=false){const out=w.sentence.replace('{word}',hide?'______':w.word);return out.replace(/^[a-z]/,c=>c.toUpperCase());}
function cnMain(w){return w.chinese.split(/[／；/]/)[0].trim();}
const nearSets=[
 'ant bee fly mosquito butterfly spider beetle','difficult easy simple hard complicated impossible important possible','beautiful lovely pretty handsome ugly cute','fast slow quick rapid late early','big little small tall large short long high low deep wide narrow','picnic camp barbecue trip hike outing','breakfast dinner lunch meal snack supper','spring summer autumn winter','kitchen bedroom bathroom living-room dining-room','apple orange banana peach pear grape pineapple','red blue orange pink yellow green black purple','bike car bus train airplane taxi truck','cat dog rabbit mouse hamster','doctor nurse dentist patient','read write spell speak listen learn study','carry bring take send fetch','borrow lend rent spend','left right straight north south east west','rain snow sun fog cloud wind','buy sell pay cost spend','before after between during','look watch see hear','shirt skirt coat dress pants shorts','arm leg head hand foot shoulder knee','hungry thirsty sleepy tired','school classroom library gym playground','fork knife spoon plate bowl cup','milk juice tea coffee water','ship boat plane train','angry happy sad nervous excited afraid','tomorrow yesterday today tonight','minute hour week month year','mother father brother sister cousin uncle aunt'
].map(x=>x.split(' '));
const twins=['ant and','quite quiet','dessert desert','form from','lose loose','than then','there their','sheep ship','angel angle','hear here','buy by','meet meat','right write','flower flour','weather whether','except expect','bear beer','mouse mouth','cook cool','foot food','water waiter','bread beard','late lately','piece peace','price prize','kitchen chicken','plan plane','week weak','house horse','through though','feel fell','walk work','word world','live leave','sit set','bed bad','hat hot','bag big','cut cute','shirt skirt','fruit foot','glass grass'].map(x=>x.split(' '));
const poolCache=new Map();
function distance(a,b){
 let prev=Array.from({length:b.length+1},(_,i)=>i),older;
 for(let i=1;i<=a.length;i++){
  const row=[i];for(let j=1;j<=b.length;j++){
   row[j]=Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+(a[i-1]!==b[j-1]));
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])row[j]=Math.min(row[j],older[j-2]+1)
  }older=prev;prev=row
 }return prev[b.length]
}
const parts=x=>x.chinese.replace(/（[^）]*）/g,'').split(/[／；/、，;]+/).map(t=>t.trim().replace(/(.)的$/,'$1')).filter(Boolean);
const cleanWord=x=>x.word.toLowerCase().trim();
const synonyms=['fast quick rapid','big large huge','small tiny little','easy simple','difficult hard','beautiful pretty lovely','smart clever bright','happy glad pleased','start begin','end finish','bike bicycle','plane airplane','autumn fall','dinner supper','speak talk','buy purchase','trip journey','correct right','sad unhappy','angry mad','gift present','sick ill','road street','near close','watch see look','hear listen','learn study','and also','maybe perhaps','couch sofa','mom mother','dad father'].map(s=>s.split(' '));
const attributes=new WeakMap();
function features(x){
 if(!attributes.has(x))attributes.set(x,{word:cleanWord(x),main:cnMain(x),chars:[...new Set(cnMain(x))],gloss:parts(x),pos:(x.speech||(/的$/.test(cnMain(x))?'adj.':/地$/.test(cnMain(x))?'adv.':'')).split(/[./]/).filter(Boolean),topic:groupOf(x),aliases:[cleanWord(x),...synonyms.filter(s=>s.includes(cleanWord(x))).flat(),...(x.aliases||[]).map(v=>v.toLowerCase())]});
 return attributes.get(x)
}
function conflicts(x,y){
 const a=features(x),b=features(y);
 return a.aliases.some(t=>b.aliases.includes(t))||a.gloss.some(t=>b.gloss.includes(t))
}
function distractors(w,mode){
 let pool=poolCache.get(w.id);
 if(!pool){
  const a=features(w),word=a.word,similar=nearSets.filter(s=>s.includes(word)).flat(),pair=twins.filter(s=>s.includes(word)).flat();
  const rank=[];
  for(const x of WORDS){
   if(x===w||conflicts(w,x))continue;
   const b=features(x),n=b.word,same=a.pos.some(p=>b.pos.includes(p)),diff=Math.abs(word.length-n.length);
   const shared=b.chars.filter(c=>a.main.includes(c)&&!/[的了和一不（）， ]/.test(c)).length;
   const category=(similar.includes(n)?34:0)+(a.topic===b.topic?9:0)+(same?12:0)+Math.min(3,shared)*6+(x.level===w.level?2:0);
   const limit=word.length>=5?2:1;
   const d=diff<=limit&&word.length>1?distance(word,n):99;
   rank.push({x,category,look:pair.includes(n)?100:d<=limit?32-10*d+(word[0]===n[0]?3:0)+(same?2:0):0})
  }
  pool={look:rank.filter(t=>t.look).sort((a,b)=>b.look-a.look).slice(0,8),topic:rank.sort((a,b)=>b.category-a.category).slice(0,35)};
  poolCache.set(w.id,pool)
 }
 const chosen=[];
 function add(list,field){
  const valid=list.filter(t=>chosen.every(x=>!conflicts(x,t.x)));
  if(!valid.length)return;
  const close=valid.filter(t=>t[field]>=valid[0][field]-2).slice(0,6);
  chosen.push(close[Math.floor(Math.random()*close.length)].x)
 }
 if(pool.look.length)add(pool.look,'look');
 for(let i=0;i<3&&chosen.length<3;i++)add(pool.topic,'category');
 if(chosen.length<3)for(const x of WORDS){if(!conflicts(w,x)&&chosen.every(y=>!conflicts(x,y)))chosen.push(x);if(chosen.length===3)break}
 return chosen
}
function renderQuiz(isExtra=false){view=isExtra?'extra-quiz':'quiz';clearTimeout(advanceTimer);advanceTimer=null;document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',isExtra&&activeExtraSession()?.kind==='practice'?b.dataset.practice===activeExtraSession().mode:b.dataset.view==='home'));
 const d=isExtra?activeExtraSession():sessionToday();if(!d)return showView('home');if(d.queue.length===0){if(isExtra){finishExtra(d);showExtraFinished(d);}else{finishDay(d);showFinished(d);}return;}
 const id=d.queue[0],w=WORDS_BY_ID.get(id);if(!w){d.queue.shift();persist();return renderQuiz(isExtra);}
 activeWordId=id;activeMode=questionMode(w,d);answered=false;const mode=activeMode;
 const gap=mode==='cloze'?CLOZE[w.id]:null;const choices=gap?shuffle(gap[3].map(id=>WORDS_BY_ID.get(id))):mode==='spell'?[]:shuffle([w,...distractors(w,mode)]);let question='';
 if(!gap)question=mode==='e2c'?w.word:w.chinese;
 const example=gap?gap[1].replace('__','______'):sentenceFor(w,mode!=='e2c');
 ROOT.innerHTML=`<section class="quiz-card ${gap?'gap-card':''}"><div class="quiz-inline"><button id="quiz-back" class="button outline">← 返回</button><b>${d.passed.length} / ${d.goal}</b>${progressBarOnly(d.passed.length,d.goal)}</div>
 <div class="question-block"><div class="quiz-prompt">${mode==='e2c'?'英翻中':gap?'':`中翻英 · 選練 <button type="button" class="listen-btn" id="swap-mode">${spellMode?'改用選字':'改用拼寫'}</button>`}</div>
 <div class="word-row"><div class="quiz-word">${esc(question)}</div><button id="sound-btn" type="button" class="listen-btn" ${mode!=='e2c'?'hidden':''} aria-label="朗讀單字">🔊 聽單字</button></div>
 <div class="context-example"><div class="example-row"><span class="example-mark">例句</span><button id="sound-sentence" type="button" class="listen-btn" aria-label="朗讀情境例句">🔊 聽例句</button></div><p>${esc(example)}</p></div></div>${mode==='spell'?'<form id="spell-form" class="spell-form"><input id="spell-input" type="text" aria-label="輸入英文拼寫" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="輸入英文" required maxlength="50"><button class="button" type="submit">確認</button></form>':`<div id="options" class="options">${choices.map(option=>`<button class="option" data-opt="${esc(option.id)}">${esc(mode==='e2c'?option.chinese:option.word)}</button>`).join('')}</div>`}<div id="answer-box" hidden></div><div class="quiz-bottom"><button id="quiz-next" class="button" hidden>下一題 →</button></div></section>`;
 ROOT.querySelector('#quiz-back').onclick=()=>showView('home');ROOT.querySelector('#sound-btn').onclick=()=>speak(w.word);ROOT.querySelector('#sound-sentence').onclick=()=>speak(ROOT.querySelector('.context-example p').textContent.replace(/_{3,}/g,' ... '));
 if(gap){ROOT.querySelector('.word-row').hidden=true;ROOT.querySelector('.example-mark').textContent='Fill in the blank';ROOT.querySelector('#sound-sentence').textContent='🔊 Listen'}
 const swap=ROOT.querySelector('#swap-mode');if(swap)swap.onclick=()=>{if(!answered){spellMode=!spellMode;renderQuiz(true)}};

 ROOT.querySelectorAll('[data-opt]').forEach(b=>b.addEventListener('click',()=>answer(b.dataset.opt)));
 if(mode==='spell'){ROOT.querySelector('#spell-form').onsubmit=e=>{e.preventDefault();answer(ROOT.querySelector('#spell-input').value);};if(!matchMedia('(pointer:coarse)').matches)ROOT.querySelector('#spell-input').focus({preventScroll:true});}
 ROOT.querySelector('#quiz-next').onclick=()=>{clearTimeout(advanceTimer);if(d.finished){isExtra?showExtraFinished(d):showFinished(d);}else renderQuiz(isExtra);};
}
function progressBarOnly(done,total){return `<div class="progress-track" style="flex:1"><div style="width:${Math.round(done/total*100)}%"></div></div>`;}
function speak(text){if(!('speechSynthesis' in window)||!window.SpeechSynthesisUtterance){notify('此裝置無法使用語音朗讀。');return;}
 try{window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(String(text));u.lang='en-US';u.rate=Number(S.settings.voiceRate)||0.86;u.pitch=1;
 const voices=window.speechSynthesis.getVoices();const english=voices.find(v=>/^en-US/i.test(v.lang))||voices.find(v=>/^en/i.test(v.lang));if(english)u.voice=english;
 u.onerror=e=>{if(e.error!=='canceled'&&e.error!=='interrupted')notify('語音未能播放，請檢查手機音量或系統英文語音設定。');};
 window.speechSynthesis.speak(u);
 }catch(e){notify('無法播放語音。');console.warn(e);}}
function updateLearning(word,correct,failedBefore){const old=S.progress[word.id]||{stage:0,seenOn:today(),successDays:0,lastSuccess:null};let nextStage=0,days=1,successDays=old.successDays||0;
 if(correct){
  // 同一日反覆答對，不可把 1、3、7 天的間隔一路灌到 90 天。
  nextStage=failedBefore?0:old.lastSuccess===today()?Math.max(0,old.stage):Math.min(7,old.stage+1);
  days=([1,1,3,7,14,30,60,90][nextStage]||90);
  if(old.lastSuccess!==today())successDays+=1;
 }
 S.progress[word.id]={...old,stage:nextStage,nextDue:addDays(today(),days),successDays,lastSuccess:correct?today():old.lastSuccess,lastAttempt:today(),entryUpdatedAt:new Date().toISOString()};}
function answer(chosenId){const isExtra=view==='extra-quiz',d=isExtra?activeExtraSession():sessionToday();if(!d||answered)return;const w=WORDS_BY_ID.get(activeWordId);if(!w)return;
 const normalize=s=>String(s||'').trim().toLocaleLowerCase().replace(/\s+/g,' ');
 const right=activeMode==='spell'?[w.word,...w.aliases].some(alias=>normalize(alias)===normalize(chosenId)):chosenId===w.id;
 const gap=activeMode==='cloze'?CLOZE[w.id]:null;
 if(gap&&!right){
  const btn=[...ROOT.querySelectorAll('[data-opt]')].find(b=>b.dataset.opt===chosenId);
  if(!btn||btn.disabled)return;
  btn.disabled=true;btn.classList.add('wrong');btn.setAttribute('aria-label',btn.textContent+' · Try again');
  if(!d.fails[w.id])recordMiss(w.id);
  d.fails[w.id]=(d.fails[w.id]||0)+1;persist();return
 }
 if(ROOT.querySelector('#swap-mode'))ROOT.querySelector('#swap-mode').disabled=true;
 answered=true;lastCorrect=right;if(!right)recordMiss(w.id);
 ROOT.querySelectorAll('[data-opt]').forEach(b=>{b.disabled=true;if(b.dataset.opt===w.id)b.classList.add('correct');if(b.dataset.opt===chosenId&&!right)b.classList.add('wrong');});
 if(activeMode==='spell'){const input=ROOT.querySelector('#spell-input');input.disabled=true;ROOT.querySelector('#spell-form button').disabled=true;input.classList.add(right?'correct-input':'wrong-input');}
 if(right){const hadMistake=!!d.fails[w.id];if(d.kind!=='practice')updateLearning(w,true,hadMistake);d.passed.push(w.id);d.queue.shift();}
 else{if(d.kind!=='practice')updateLearning(w,false,false);d.fails[w.id]=(d.fails[w.id]||0)+1;d.queue.shift();d.queue.splice(Math.min(2,d.queue.length),0,w.id);}
 persist();
 const panel=ROOT.querySelector('#answer-box');panel.hidden=false;panel.className='answer-panel';
 ROOT.querySelector('.context-example p').textContent=gap?gap[1].replace('__',w.word).replace(/^[a-z]/,c=>c.toUpperCase()):sentenceFor(w);
 if(gap){
  panel.innerHTML='<p>'+esc(gap[2])+'</p>';
  ROOT.querySelectorAll('[data-opt]').forEach(btn=>{const tr=document.createElement('small');tr.textContent=CLOZE[btn.dataset.opt][0];btn.append(tr)});
 }else if(right){panel.innerHTML='<b>✓ 答對了！</b>';}else{
  panel.innerHTML=`<p><strong>${esc(w.word)}</strong> · ${esc(w.chinese)}</p>`;
 }
 panel.append(ROOT.querySelector('#quiz-next'));const wordSound=ROOT.querySelector('#sound-btn');wordSound.hidden=false;ROOT.querySelector('#sound-sentence').setAttribute('aria-label','朗讀完整例句');const next=ROOT.querySelector('#quiz-next');next.hidden=right&&!gap;next.textContent=d.queue.length?'下一題 →':(isExtra?'查看練習成果':'查看今日完成');
 ROOT.querySelector('.quiz-inline b').textContent=`${d.passed.length} / ${d.goal}`;
 ROOT.querySelector('.quiz-inline .progress-track>div').style.width=`${d.passed.length/d.goal*100}%`;
 if(d.queue.length===0){if(isExtra)finishExtra(d);else finishDay(d);}
 if(right&&!gap){advanceTimer=setTimeout(()=>{advanceTimer=null;if(view===(isExtra?'extra-quiz':'quiz')&&(isExtra?activeExtraSession()===d:sessionToday()===d)){if(d.finished){isExtra?showExtraFinished(d):showFinished(d);}else renderQuiz(isExtra);}},520);}
}
function finishDay(d){if(!d.finished){d.finished=true;d.finishedAt=new Date().toISOString();persist();}}
function showFinished(d,studyDate=today()){const isToday=studyDate===today();showView('finished');ROOT.innerHTML=`<section class="panel center success-panel"><div class="receipt-card" id="receipt-card"><div class="receipt-symbol">✓</div><div class="receipt-kicker">升B衝A · 學習完成</div><h1>任務完成！</h1><div class="receipt-user">${esc(student?(student.seat==='00'?'TEST':classNames[student.seat]||student.seat+" 號"):S.settings.nickname||'學習者')}</div><div class="receipt-date">${formatDay(studyDate)} <span>台灣時間</span></div><div class="receipt-number">${d.passed.length}<small> / ${d.goal} 個</small></div><div class="receipt-bottom">🌟 每天累積一點點</div></div><p class="receipt-tip">📸 截圖完成卡，傳給老師</p><div class="sync-small" id="sync-indicator">${student?'雲端備份狀態：'+syncStatus:guest?'訪客 · 不存檔':'尚未登入 · 僅本機保存'}</div>${isToday?`<div class="invite"><strong>要用今天的單字練習中翻英嗎？</strong><button class="button" id="daily-spell">練中翻英</button></div><div class="extra-actions"><button id="extra-review" class="extra-btn review">🔁 再練一次</button><button id="extra-preview" class="extra-btn preview" ${unseenCount()===0?'disabled':''}>🚀 繼續學新字</button></div>`:''}<div class="actions" style="justify-content:center"><button class="button secondary" data-view="${isToday?'home':'calendar'}">${isToday?'今天先到這裡':'回月曆'}</button></div></section>`;
 if(isToday){ROOT.querySelector('#daily-spell').onclick=()=>startPractice('c2e',true);ROOT.querySelector('#extra-review').onclick=()=>startExtra('review');ROOT.querySelector('#extra-preview').onclick=()=>startExtra('preview');}
 ROOT.querySelector('[data-view]').onclick=e=>showView(e.currentTarget.dataset.view);updateSyncTag();
}
const deadline=Date.parse(EXAM+'T00:00:00+08:00');
let clockFrame=0;
function renderCalendar(){
 cancelAnimationFrame(clockFrame);
 const now=today(),projection=dateProjection(),end=projection.date;
 const pad=n=>String(n).padStart(2,'0');
 const monthCards=Array.from({length:6},(_,i)=>{
  const first=new Date(Date.UTC(2026,11+i,1)),year=first.getUTCFullYear(),month=first.getUTCMonth()+1;
  const offset=(first.getUTCDay()+6)%7,count=new Date(Date.UTC(year,month,0)).getUTCDate();
  const cells=Array.from({length:count},(_,j)=>{
   const key=year+'-'+pad(month)+'-'+pad(j+1),d=S.days[key],exam=key===EXAM||key==='2027-05-16';
   const planned=projection.remaining&&key>=now&&key<=end;
   const tag=d?.finished?'button':'span';
   const label=d?.finished?'完成 '+d.passed.length+' 字':d?d.passed.length+' / '+d.goal:exam?'會考':planned?'預計學習':'';
   return `<${tag} class="date-cell ${planned?'planned':''} ${planned&&key===end?'target':''} ${exam?'exam':''} ${d?.finished?'done':d?'partial':''} ${key===now?'today':''}" ${j?'':'style="grid-column:'+(offset+1)+'"'} title="${key} ${esc(label)}" aria-label="${key} ${esc(label)}" ${d?.finished?'data-receipt="'+key+'"':''}>${j+1}</${tag}>`
  }).join('');
  return `<section class="month-card"><h3>${month} 月 <small>${year}</small></h3><div class="dates">${[...'一二三四五六日'].map(x=>'<b>'+x+'</b>').join('')}${cells}</div></section>`
 }).join('');
 const pace=S.settings.goal===15?'輕量組':'每天 '+S.settings.goal+' 字';
 ROOT.innerHTML=`<section class="semester"><div class="timebox"><strong>會考倒數</strong><div id="digits" role="timer" aria-live="off" aria-label="倒數至台灣時間 2027 年 5 月 15 日零時"><b>000</b>天 <b>00</b>時 <b>00</b>分 <b>00</b>秒 <b>000</b>毫秒</div></div>
 <div class="plan-key"><span>${pace}${sessionToday()&&sessionToday().mode!==S.settings.goal?'（明起）':''}</span><strong>${projection.remaining?'首輪預估 '+formatDay(end)+' 完成':'首輪已完成'}</strong></div>
 <div class="months">${monthCards}</div>
 <div class="date-key"><span class="planned">預計學習</span><span class="today">今天</span><span class="done">已完成</span><span class="partial">未完成</span><span class="exam">會考</span></div></section>`;
 ROOT.querySelectorAll('[data-receipt]').forEach(b=>b.onclick=()=>showFinished(S.days[b.dataset.receipt],b.dataset.receipt));
 const digits=[...ROOT.querySelectorAll('#digits b')].map(b=>b.firstChild);
 const tomorrow=Date.parse(now+'T00:00:00+08:00')+86400000;
 function tickClock(){
  if(view!=='calendar'||!digits[0].isConnected)return;
  const time=Date.now(),left=Math.max(0,deadline-time);
  if(time>=tomorrow)return renderCalendar();
  const values=[Math.floor(left/86400000),Math.floor(left/3600000)%24,Math.floor(left/60000)%60,Math.floor(left/1000)%60,left%1000];
  values.forEach((v,i)=>{const str=String(v).padStart(i===4?3:i?2:1,'0');if(digits[i].data!==str)digits[i].data=str});
  if(left)clockFrame=requestAnimationFrame(tickClock)
 }
 tickClock()
}
function librarySize(){return innerHeight<460?2:innerWidth<650?(innerHeight<700?2:3):innerHeight<740?4:6}
function renderLibrary(){const query=libraryQuery.trim().toLocaleLowerCase();
 const subset=WORDS.filter(w=>(libraryLevel==='all'||w.level===libraryLevel)&& (libraryTopic==='all'||groupOf(w)===libraryTopic) &&(!query||[w.word,w.chinese,w.official_label,...w.aliases].some(s=>String(s).toLocaleLowerCase().includes(query))));
 // 字庫可按學習主題瀏覽；不是按字母順序排每日任務。
 const size=librarySize();const pages=Math.max(1,Math.ceil(subset.length/size));libraryPage=Math.min(libraryPage,pages-1);const page=subset.slice(libraryPage*size,libraryPage*size+size);
 ROOT.innerHTML=`<section class="hero"><div><div class="eyebrow">THEMES</div><h1>主題字庫 📚</h1></div><div class="hero-date"><small>全部詞目</small><b>${WORDS.length}</b></div></section><section class="panel"><div class="searchbox"><input id="search-vocab" value="${esc(libraryQuery)}" placeholder="🔍 搜尋單字／中文" aria-label="搜尋字庫"><select id="topic-vocab" aria-label="主題分類"><option value="all">全部主題</option>${TOPICS.map(topic=>`<option value="${esc(topic)}" ${libraryTopic===topic?'selected':''}>${esc(topic)}</option>`).join('')}</select><select id="level-vocab"><option value="all">全部字級</option><option value="basic" ${libraryLevel==='basic'?'selected':''}>基本詞目</option><option value="extended" ${libraryLevel==='extended'?'selected':''}>延伸詞目</option></select></div><p class="muted small">共 ${subset.length} 個詞目</p><div class="vocab-list">${page.map(w=>`<div class="vocab-item"><div class="vocab-line"><b>${esc(w.word)}</b><button type="button" class="listen-btn tiny" data-listen-word="${esc(w.id)}" aria-label="朗讀 ${esc(w.word)}">🔊</button></div><span class="small">${esc(w.chinese)}</span><div class="vocab-line"><p class="library-example">${esc(sentenceFor(w))}</p><button type="button" class="listen-btn tiny" data-listen-example="${esc(w.id)}" aria-label="朗讀例句">🔊</button></div></div>`).join('')}</div><div class="page-nav"><button class="button secondary" id="library-prev" ${libraryPage===0?'disabled':''}>上一頁</button><span class="small muted">${libraryPage+1} / ${pages}</span><button class="button secondary" id="library-next" ${libraryPage>=pages-1?'disabled':''}>下一頁</button></div></section>`;
 const input=ROOT.querySelector('#search-vocab');let timer;input.oninput=e=>{libraryQuery=e.target.value;libraryPage=0;clearTimeout(timer);timer=setTimeout(()=>{if(view!=='library')return;renderLibrary();document.querySelector('#search-vocab')?.focus();},230);};
 ROOT.querySelector('#topic-vocab').onchange=e=>{libraryTopic=e.target.value;libraryPage=0;renderLibrary();};
 ROOT.querySelector('#level-vocab').onchange=e=>{libraryLevel=e.target.value;libraryPage=0;renderLibrary();};
 ROOT.querySelector('#library-prev').onclick=()=>{libraryPage--;renderLibrary();};ROOT.querySelector('#library-next').onclick=()=>{libraryPage++;renderLibrary();};ROOT.querySelectorAll('[data-listen-word]').forEach(b=>b.onclick=()=>speak(WORDS_BY_ID.get(b.dataset.listenWord).word));ROOT.querySelectorAll('[data-listen-example]').forEach(b=>b.onclick=()=>speak(sentenceFor(WORDS_BY_ID.get(b.dataset.listenExample))));
}
function accountContent(){const rate=S.settings.voiceRate||0.86;return `${hero()}<section class="panel account-panel">${accountBox()}</section><section class="panel"><h2>📲 放到手機主畫面</h2><div class="install-guide" id="install-guide"><p>iPhone：Safari 分享 → 加入主畫面</p><p>Android：Chrome 選單 → 安裝或建立捷徑</p></div><button class="button secondary" id="install-now">加入主畫面</button></section><section class="panel"><h2>🔊 朗讀速度</h2><div class="voice-picker"><button data-voice="0.72" class="voice-choice ${rate<=0.78?'selected':''}">慢速</button><button data-voice="0.86" class="voice-choice ${rate>0.78&&rate<0.97?'selected':''}">標準</button><button data-voice="1" class="voice-choice ${rate>=0.97?'selected':''}">一般</button><button id="voice-demo" class="listen-btn" type="button">🔊 試聽</button></div></section><section class="panel"><h2>👤 我的資料</h2><div class="actions"><button id="export-backup" class="button outline">匯出備份檔</button><label class="button outline import-label" for="import-backup">匯入備份<input id="import-backup" type="file" accept=".json,application/json" hidden></label></div></section>`;}
function renderAccount(){if(guest){ROOT.innerHTML=guestNotice();accountEvents();return}ROOT.innerHTML=accountContent();accountEvents(); ROOT.querySelector('#export-backup').onclick=()=>downloadBlob(JSON.stringify({version:3,exportedAt:new Date().toISOString(),data:S},null,2),'升B衝A_個人學習備份.json','application/json');
 ROOT.querySelector('#import-backup').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>4*1024*1024){notify('檔案過大');return;}
 try{const pack=JSON.parse(await file.text()),d=pack?.data;if(pack.version!==3||!d||!d.settings||!d.progress||!d.days||!GOALS.includes(d.settings.goal)||Array.isArray(d.progress)||Array.isArray(d.days)||typeof d.progress!=='object'||typeof d.days!=='object')throw new Error('檔案格式不正確');if(Object.keys(d.progress).some(id=>!WORDS_BY_ID.has(id)))throw new Error('包含陌生的字庫項目');
 if(!confirm('將備份合併進目前的學習進度？'))return;S=mergeStates(S,d);persist();notify('備份已合併');showView('home');}catch(err){notify('匯入失敗：'+err.message);}};
 ROOT.querySelectorAll('[data-voice]').forEach(b=>b.onclick=()=>{S.settings.voiceRate=Number(b.dataset.voice);persist();renderAccount();});
 ROOT.querySelector('#voice-demo').onclick=()=>speak('I study English every day.');
 ROOT.querySelector('#install-now').onclick=installApp;const guide=ROOT.querySelector('#install-guide');if(isStandalone())guide.innerHTML='<p>✓ 已經從主畫面開啟</p>';
}
function downloadBlob(contents,name,mime){const blob=new Blob([contents],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function isStandalone(){return window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}
function isIOS(){return /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
async function installApp(){if(isStandalone()){notify('已經放到主畫面囉');return;}
 if(installPrompt){const prompt=installPrompt;installPrompt=null;try{await prompt.prompt();await prompt.userChoice;}catch(e){console.warn('install prompt:',e);}return;}
 notify(isIOS()?'請用 Safari 分享選單 → 加入主畫面':'請在 Chrome 的選單中選「安裝或建立捷徑」，再選「安裝」');
}
function bindGlobalUI(){document.querySelectorAll('.nav-btn[data-view],#account-shortcut,#library-shortcut').forEach(b=>{if(!b.dataset.bound){b.addEventListener('click',()=>showView(b.dataset.view));b.dataset.bound='1';}});document.querySelectorAll('.nav-btn[data-practice]').forEach(b=>{if(!b.dataset.bound){b.addEventListener('click',()=>startPractice(b.dataset.practice));b.dataset.bound='1';}});
 const install=document.getElementById('install-shortcut');if(install)install.addEventListener('click',installApp);
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
 const toggle=document.getElementById('mobile-menu-toggle');if(toggle&&!toggle.dataset.bound){toggle.addEventListener('click',toggleMobileMenu);toggle.dataset.bound='1';}
 window.addEventListener('resize',()=>{if(!mobileMode())closeMobileMenu();},{passive:true});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMobileMenu();});
}
function showView(name){leaveGame();clearTimeout(advanceTimer);advanceTimer=null;view=name;document.querySelectorAll('.nav-btn').forEach(btn=>btn.classList.toggle('active',btn.dataset.view===name));closeMobileMenu();if(name==='home')renderHome();else if(name==='calendar')renderCalendar();else if(name==='library')renderLibrary();else if(name==='account')renderAccount();else if(name==='pk')lobby();}
let boxing;
function stopRing(){
 if(!boxing)return;
 cancelAnimationFrame(boxing.frame);
 clearTimeout(boxing.timer);
 boxing=null;
}
function ringScore(g,mine,other){
 const r=boxing;if(!r||r.g!==g)return;
 if(r.mine===mine&&r.other===other)return;
 const now=performance.now();
 for(const [i,n] of [r.other-other,r.mine-mine].entries()){
  if(n>0)r.punch[i]={time:now,damage:n,ko:i?mine<=0:other<=0}
 }
 r.mine=mine;r.other=other;
 function show(){
  if(boxing!==r)return;
  pkEl('me').textContent='你 '+mine+' HP';
  pkEl('them').textContent=(g.bot?'電腦 ':'對手 ')+other+' HP';
  pkEl('hp1').value=mine;pkEl('hp2').value=other
 }
 clearTimeout(r.timer);
 if(mine===100&&other===100)show();else r.timer=setTimeout(show,175)
}
function startRing(g){
 stopRing();
 const canvas=pkEl('ring'),c=canvas.getContext('2d');
 const r=boxing={g,frame:0,punch:[null,null]};
 const clamp=x=>Math.min(1,Math.max(0,x)),dark='#0c1731';
 function oval(x,y,rx,ry,color,line=0){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();
  if(line){c.strokeStyle=dark;c.lineWidth=line;c.stroke()}
 }
 function line(a,b,color,width){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()
 }
 function limb(a,b,w,color){line(a,b,dark,w+5);line(a,b,color,w)}
 function label(txt,x,y,size,color){
  c.font='1000 italic '+size+'px system-ui';c.textAlign='center';c.strokeStyle=dark;c.lineWidth=5;c.strokeText(txt,x,y);c.fillStyle=color;c.fillText(txt,x,y)
 }
 function fighter(i,t,width){
  const p=r.punch[i],q=r.punch[1-i],at=p?t-p.time:1e5,ht=q?t-q.time-175:1e5;
  const reach=at<175?Math.pow(at/175,2):1-clamp((at-206)/230);
  const hurt=ht<0?0:clamp(ht/75)*(1-clamp((ht-85)/300));
  const fall=q?.ko?clamp((ht-50)/520):0;
  const side=i?-1:1,base=76;
  const shift=reach*37-hurt*23+fall*4;
  const b=Math.sin(t/145+i*2)*3*(1-fall);
  const color=i?'#ff4c43':'#288bff',light=i?'#ffafa0':'#8ff3ff',shade=i?'#a81e3d':'#24409d',skin=i?'#c78552':'#ffbf87';
  c.save();c.scale(side,1);c.translate(-base,0);
  oval(shift*.6,0,48+fall*21,7,'#0c264766');
  c.translate(shift,0);
  if(fall){
   c.translate(2*fall,-12*Math.sin(fall*Math.PI)-31*fall+Math.sin(fall*Math.PI*3)*4);
   c.rotate(-Math.PI*.5*fall);c.translate(0,fall*65)
  }
  const hips=[-3,-55+b],footA=[-29+reach*4,-7],footB=[26-reach*13,-7];
  for(const [j,f] of [footB,footA].entries()){
   const knee=[j?-17:28,-34+b];
   limb(hips,knee,17,skin);limb(knee,f,13,skin);limb([f[0],-17],f,16,shade);limb(f,[f[0]+11,-6],13,color);line([f[0]-5,-1],[f[0]+17,-1],'white',3)
  }
  c.translate(-4,-54+b);c.rotate(reach*.17-hurt*.26);
  function glove(x,y){
   oval(x-3,y+8,13,10,'#fff',2.5);oval(x,y,17,16,shade,3);oval(x+1,y-3,15,12,color);oval(x+4,y-10,7,3,light);oval(x-10,y+6,7,8,color,2)
  }
  const fist=[34+55*reach,-37-25*reach],elbow=[22+24*reach,-11-36*reach];
  limb([7,-34],elbow,14,skin);limb(elbow,fist,13,skin);glove(...fist);
  limb([0,-11],[2,-35],35,color);line([-12,-18],[-12,-32],light,4);
  limb([-10,0],[-14,10],19,shade);limb([9,0],[14,10],19,shade);line([-17,-7],[17,-7],dark,12);line([-17,-7],[17,-7],'#fff',7);
  c.save();c.translate(4-hurt*6,-65);c.rotate(-hurt*.38);
  oval(-1,-1,32,30,shade,3);oval(-2,-5,31,27,color);oval(-9,-23,13,4,light);
  oval(7,2,24,21,skin,2.5);oval(30,6,5,4,skin,1.5);
  for(const x of [8,24]){
   if(hurt>.25||fall){line([x-3,0],[x+3,6],dark,2.5);line([x-3,6],[x+3,0],dark,2.5)}
   else{oval(x,3,2.6,4,dark);line([x-4,-6],[x+3,-3],dark,3)}
  }
  line([12,14],[21,13],dark,2.4);
  limb([-23,-6],[-21,12],16,color);oval(-22,2,8,9,shade);oval(-22,2,4,5,light);
  line([-16,-15],[24,-15],dark,12);line([-16,-15],[24,-15],color,8);line([-9,-17],[17,-17],light,2);
  c.restore();
  const guard=[4+reach*3,-39+reach*7+fall*20];
  limb([-13,-31],[-22,-12],15,skin);limb([-22,-12],guard,14,skin);glove(...guard);
  c.restore();
  if(ht>=0&&ht<530){
   c.save();c.scale(side,1);c.translate(-base+32,-104);
   c.globalAlpha=1-clamp((ht-180)/350);
   if(ht<210){
    for(let k=0;k<12;k++){
     const a=k*Math.PI/6;
     line([Math.cos(a)*6,Math.sin(a)*6],[Math.cos(a)*(20+ht*.11),Math.sin(a)*(20+ht*.11)],k%2?'white':'#ffdc4b',4)
    }
    oval(0,0,10,10,'#fff8ab')
   }
   c.scale(side,1);label('−'+q.damage,-side*23,-15-ht*.06,24,'#ffdf4d');c.restore()
  }
 }
 function draw(t){
  if(boxing!==r||!canvas.isConnected)return;
  const d=Math.min(devicePixelRatio||1,2),w=canvas.clientWidth,h=canvas.clientHeight;
  if(w&&h){
   if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
   c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);
   const scale=Math.min(w/345,h/204)*d;
   c.setTransform(scale,0,0,scale,w*d/2,h*d*.874);c.lineJoin=c.lineCap='round';
   const ko=r.punch.find(p=>p?.ko);
   const impact=r.punch.some(p=>p&&t-p.time>=175&&t-p.time<300);
   if(impact&&!matchMedia('(prefers-reduced-motion: reduce)').matches)c.translate(Math.sin(t*.28)*3,Math.cos(t*.17)*2);
   const first=(r.punch[0]?.time||0)>(r.punch[1]?.time||0)?1:0;
   fighter(first,t,w);fighter(1-first,t,w);
   if(ko&&t-ko.time>760)label('K.O.',0,-100,54,'#ffdc44')
  }
  r.frame=requestAnimationFrame(draw)
 }
 r.frame=requestAnimationFrame(draw)
}
if(!location.pathname.endsWith('/teacher.html')){
 const frame=document.createElement('div');frame.className='viewport';
 ROOT.replaceWith(frame);frame.append(ROOT);
 let request=0,oldSize=librarySize();
 function fit(){
  request=0;
  const playing=!!pkEl('ring'),review=!!pkEl('quiz-back');
  document.body.classList.toggle('focus',playing||review);
  if(ROOT.querySelector('.semester')){ROOT.style.zoom='1';ROOT.style.height='100%';return}
  ROOT.style.zoom='1';ROOT.style.height='auto';
  const h=frame.clientHeight-2,w=frame.clientWidth;
  if(h<1||w<1)return;
  let z=1;
  for(let i=0;i<4;i++){
   const ratio=Math.min(h/Math.max(1,ROOT.scrollHeight*z),w/Math.max(1,ROOT.scrollWidth*z));
   if(ratio>=.996)break;
   z*=ratio*.993;ROOT.style.zoom=z
  }
  if(playing||review)ROOT.style.height=Math.floor(h/z)+'px';
 }
 function schedule(){if(!request)request=requestAnimationFrame(fit)}
 function resize(){
  const vp=window.visualViewport;
  document.documentElement.style.setProperty('--vh',Math.round(vp?.height||innerHeight)+'px');
  if(oldSize!==librarySize()&&view==='library'){libraryPage=Math.floor(libraryPage*oldSize/librarySize());renderLibrary()}
  oldSize=librarySize();schedule()
 }
 new MutationObserver(changes=>{if(changes.some(m=>!['clock','combo','me','them'].includes(m.target.id)))schedule()}).observe(ROOT,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
 window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);
 document.fonts.ready.then(schedule);resize()
}

async function startTeacher(){
 const status=pkEl('status');
 const secret=new URLSearchParams(location.hash.slice(1)).get('watch');
 if(!secret){status.textContent='請使用完整的教師專用連結。';return}
 let roster;
 try{
  const buf=Uint8Array.from(atob('pPJDaWUGWrckcG6AVOPMu4iIqfdRxusFGOALgERHhQKFxkC4VLx6MpQsj0N4XrrrjVIIafyDoE2zo0cEelLqrY8fymLpWQyCXgM7mB+at0t7eYBwy9V0RE1CgZc7wDZgdEsfFOdThDSAIzDd7BwQRo6EJK8wvSCAyoBuKaQIAenrC0r0ZxB32zHVjumwMFpGgwOmOj7LnG5hUIb8WXil6G5u8CmqtldnJXzDv6IZpJGtS1Q1LYCgplGk+gDeM07HWWtKzoqT2z3rS4vuxKHZO3wWcllRfVPiLfDptLLOoA1G3YA4ezckpyMYGxU5hIiwJA3Cd6ZM761B2v19Ul8B1nyyZ/vPvOTXCQF0JfRek363F++4NRqG7GIdiMkqTIXhAbDzNopWMPOSNzOtZyI1HOMTsW1UcQQMKcib43i+7AqLRidSUxdFOLbXcWN2dRQLc1DMbDu+o60x85equE7l1WYQy+crSq2zC4xh1EQKFMloDDfrlzv8vHR9dyIlD3Eq4x8DKvuyBZ7wSmgvBWHPjPJpHbpx+IjJO1kAEJkhuqufJCW/IP5UHo9NuWaxHDBCc7IhbMgNGQseeTMkjW0AKnUSxGGgDtaXwaXU+S9SDNIJeG+NAiJM/es5PoWVHBPHmyC9T431ghmIH36fuqtR1zCwYsNUj5LvFKf5qg=='),ch=>ch.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret)),'AES-GCM',false,['decrypt']);
  roster=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},key,buf.slice(12))));
 }catch{status.textContent='教師連結不完整，請重新開啟。';return}
 const records=new Map(),failed=new Set();
 let hide=false,online=false,day=today();
 function row(n){
  const d=records.get(n),task=d?.days?.[day],done=task?.passed?.length||0,goal=Number(task?.goal)||0;
  const state=failed.has(n)?'讀取失敗':d===undefined?'讀取中':!d?'尚無紀錄':!task?'尚未開始':task.finished?'已完成':'進行中';
  const date=new Date(d?.updatedAt||'');
  const stamp=Number.isFinite(+date)?date.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'—';
  const learned=Object.values(d?.progress||{}).filter(p=>p&&(p.lastSuccess||p.successDays>0)).length;
  const name=n==='00'?'TEST':hide?'':roster.names[n];
  return {n,state,today:d?.logins?.includes(day),html:`<tr><td>${String(n).padStart(2,'0')}　${esc(name)}</td><td>${goal?Number(done)+' / '+goal+'<progress max="'+goal+'" value="'+Number(done)+'"></progress>':'—'}</td><td class="${task?.finished?'done':task?'active':''}">${state}</td><td>${d?learned+' / 2005':'—'}</td><td>${d?Object.keys(d.misses||{}).length:'—'}</td><td>${esc(stamp)}</td></tr>`};
 }
 function draw(){
  day=today();
  const all=seats.map(row),q=pkEl('find').value.trim(),filter=pkEl('filter').value;
  const count=state=>all.filter(r=>r.state===state).length;
  pkEl('summary').innerHTML=[['今日登入',all.filter(r=>r.today).length+' / 29'],['已完成',count('已完成')],['進行中',count('進行中')],['未開始',count('尚未開始')+count('尚無紀錄')]].map(([k,v])=>'<article>'+k+'<b>'+v+'</b></article>').join('');
  pkEl('rows').innerHTML=all.filter(r=>(!filter||filter===r.state)&&(String(r.n).padStart(2,'0').includes(q)||(!hide&&roster.names[r.n].includes(q)))).map(r=>r.html).join('')||'<tr><td colspan="6">沒有符合的學生</td></tr>';
  pkEl('test').innerHTML=row('00').html;
  status.textContent=!online?'連線中斷或等待連線':failed.size?failed.size+' 筆讀取失敗':records.size<30?'正在讀取 '+records.size+' / 30':day+'　● 即時同步';
  status.className=online&&!failed.size?'':'off';
 }
 pkEl('hideNames').onclick=()=>{hide=!hide;pkEl('hideNames').textContent=hide?'顯示名字':'隱藏名字';pkEl('find').value='';draw()};
 pkEl('find').oninput=pkEl('filter').onchange=draw;
 pkEl('board').hidden=false;draw();
 try{
  const f=await connect();
  f.onValue(f.ref('.info/connected'),s=>{online=!!s.val();draw()});
  for(const n of [...seats,'00']){
   const path='study/'+await studyKey(n,roster.id);
   f.onValue(f.ref(path),snap=>{
    try{
     const v=snap.val(),d=v===null?null:readCloud(v);
     if(d&&!Array.isArray(d.logins||[]))throw Error();
     records.set(n,d);failed.delete(n);draw()
    }catch{records.delete(n);failed.add(n);draw()}
   },()=>{records.delete(n);failed.add(n);draw()})
  }
  setInterval(()=>{if(day!==today())draw()},30000);
 }catch{status.textContent='無法連線，請檢查網路後重整。'}
}

async function init(){if(location.pathname.endsWith('/teacher.html'))return startTeacher();bindGlobalUI();try{await prepareClass();WORDS=await loadWordsData();const andWord=WORDS.find(x=>x.id==="and");if(andWord?.chinese==="和；而且")andWord.chinese="和；以及；而且";if(WORDS.length!==2005||new Set(WORDS.map(x=>x.id)).size!==2005)throw new Error('官方字庫數量或ID不一致');WORDS_BY_ID=new Map(WORDS.map(w=>[w.id,w]));S=loadLocal(localKey);updateSyncTag();const params=new URLSearchParams(location.search);showView(params.get('view')==='calendar'?'calendar':'home');if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
 }catch(e){ROOT.innerHTML=`<section class="panel"><h2>字庫載入失敗</h2><p>${esc(e.message)}</p><p>請確認 <code>index.html</code>、<code>app.js</code>、<code>styles.css</code>、<code>word-data-full.json</code> 與 <code>word-data-full.js</code> 都在同一個資料夾。</p><p>若放到網站伺服器（例如 GitHub Pages）可讀取 JSON；若是直接雙擊本機 HTML，系統會改用內建字庫。</p></section>`;console.error(e);}}
window.__VOCAB_TEST__={today,dateTaipei,addDays,diffDays,getWords:()=>WORDS,getState:()=>S,makePlan:startPlan,lightMetrics,groupOf,go:showView,mergeStates,installApp,startPractice,startExtra,questionMode};
init();
})();
