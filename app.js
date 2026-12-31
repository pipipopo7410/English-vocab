/* 升B衝A v5.10.0 — Firebase */
(()=>{'use strict';
const EXAM='2027-05-15', FINAL_STUDY='2027-05-14', GOALS=[15,30,50], GOAL_NAMES={15:'輕量組・浮動',30:'標準組',50:'考前衝刺組'};
const ROOT=document.getElementById('view-root');
let WORDS=[],WORDS_BY_ID=new Map(),view='home',syncStatus='local',syncTimer=null,installPrompt=null,stateRevision=0;
let localKey='vocab-daily-v3:guest',S=emptyState(),activeWordId=null,activeMode='e2c',answered=false,lastCorrect=false;
let libraryPage=0,libraryQuery='',libraryLevel='all';
let toastTimer=null,advanceTimer=null,libraryTopic='all',currentPracticeMode=null;
function mobileMode(){return window.matchMedia('(max-width: 830px)').matches;}
function closeMobileMenu(){const nav=document.querySelector('.side-nav'),t=document.getElementById('mobile-menu-toggle');if(!nav||!t)return;nav.classList.remove('open');t.setAttribute('aria-expanded','false');document.body.classList.remove('menu-open');}
function toggleMobileMenu(){const nav=document.querySelector('.side-nav'),t=document.getElementById('mobile-menu-toggle');if(!nav||!t||!mobileMode())return;const open=nav.classList.toggle('open');t.setAttribute('aria-expanded',open?'true':'false');document.body.classList.toggle('menu-open',open);}
async function loadWordsData(){if(window.WORD_DATA?.length===2005)return window.WORD_DATA;try{if(location.protocol!=='file:'){const resp=await withTimeLimit(fetch('word-data-full.json'),8000);if(!resp.ok)throw new Error('無法讀取字庫');return await resp.json();}}catch(e){console.warn('json fetch failed, fallback to embedded data',e.message);}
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
// The mode controls new words only. All three plans share the same review rule.
function newQuota(mode,left,date){
 const days=Math.max(1,diffDays(date,FINAL_STUDY)+1);
 return Math.min(left,mode===15?Math.ceil(left/days):mode)
}
function unfinishedMisses(date){
 return WORDS.filter(w=>!everLearned(w)&&profile(w)?.lastAttempt)
}
function dailyParts(mode){
 const date=today(),remaining=unseenCount(),unfinished=unfinishedMisses(date),dailyNew=newQuota(mode,remaining-unfinished.length,date);
 const due=WORDS.filter(w=>everLearned(w)&&profile(w).nextDue<=date)
  .sort((a,b)=>profile(a).nextDue.localeCompare(profile(b).nextDue)||profile(a).stage-profile(b).stage);
 const mistakes=due.filter(w=>!profile(w).stage);
 const spaced=due.filter(w=>profile(w).stage).slice(0,remaining?Math.ceil(dailyNew/3):(mode===15?15:mode));
 const reviewIds=[...unfinished,...mistakes,...spaced].map(w=>w.id);
 return {dailyNew,remaining,due:due.length,days:Math.max(1,diffDays(date,FINAL_STUDY)+1),reviews:reviewIds.length,reviewIds,planned:dailyNew+reviewIds.length}
}
function lightMetrics(){return dailyParts(15)}
function dayGoal(d){return d?.goal??dailyParts(S.settings.goal).planned}
function goalLabel(d){if(d?.kind==='review')return '再練一次';if(d?.kind==='preview')return '繼續學新字';if(d?.kind==='practice')return ({mixed:'綜合練習',e2c:'英翻中',c2e:'中翻英',cloze:'克漏字'}[d.mode]||'自主練習');const mode=d?.mode||S.settings.goal;return GOAL_NAMES[mode]||'每日任務';}
function chooseUnseen(count,already){const stamp=today();const groups=TOPICS.map(topic=>({topic,arr:WORDS.filter(w=>!everLearned(w)&&!profile(w)?.lastAttempt&&!already.has(w.id)&&groupOf(w)===topic)})).filter(g=>g.arr.length);
 // 主題情境輪替，不把同義或同類詞一整排塞在一起。
 groups.sort((a,b)=>(hashId(stamp+'|'+a.topic)%997)-(hashId(stamp+'|'+b.topic)%997));
 for(const g of groups)g.arr.sort((a,b)=>a.level===b.level?((hashId(stamp+'|'+a.id)>>>0)-(hashId(stamp+'|'+b.id)>>>0)):(a.level==='basic'?-1:1));
 const selected=[];const main=groups.slice(0,Math.min(4,groups.length));let rounds=0;
 while(selected.length<count&&rounds<count+1&&main.some(g=>g.arr.length)){
   for(const g of main){const w=g.arr.shift();if(w){selected.push(w.id);already.add(w.id);if(selected.length>=count)break;}}
   rounds++;
 }
 const rest=groups.flatMap(g=>g.arr).filter(w=>!already.has(w.id)).sort((a,b)=>{
   if(a.level!==b.level)return a.level==='basic'?-1:1;
   return (hashId(stamp+'|'+a.id)>>>0)-(hashId(stamp+'|'+b.id)>>>0);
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
function readStore(k){try{return localStorage.getItem(k)}catch{return null}}
function storeValue(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}
function problem(code){return Object.assign(new Error(code),{code})}
function withTimeLimit(task,ms){
 let timer;
 return Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(problem('timeout')),ms)})]).finally(()=>clearTimeout(timer))
}
const isMap=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function fixTask(d){
 if(!isMap(d))throw problem('data');
 const valid=x=>Array.isArray(x)&&x.every(id=>typeof id==='string');
 if(!valid(d.plan)&&!valid(d.queue)&&!valid(d.passed))throw problem('data');
 const passed=valid(d.passed)?d.passed:valid(d.plan)&&valid(d.queue)?d.plan.filter(id=>!d.queue.includes(id)):[];
 const plan=valid(d.plan)&&d.plan.length?d.plan:[...new Set([...passed,...(valid(d.queue)?d.queue:[])])];
 const queue=valid(d.queue)?d.queue:plan.filter(id=>!passed.includes(id));
 if((!plan.length&&d.goal>0)||(!valid(d.plan)&&d.goal>plan.length))throw problem('data');
 return {...d,plan,queue,passed,fails:isMap(d.fails)?d.fails:{},goal:d.goal??plan.length}
}
function normalizeState(d){
 if(!isMap(d.days)||!isMap(d.progress)||!GOALS.includes(d.settings?.goal))throw problem('data');
 d={...d,days:Object.fromEntries(Object.entries(d.days).map(([date,t])=>[date,fixTask(t)]))};
 if(d.extraSession)d.extraSession=fixTask(d.extraSession);
 if(d.gapHistory&&(!Array.isArray(d.gapHistory.done)||!isMap(d.gapHistory.errors)))throw problem('data');
 for(const k of ['wordRound','grammarRound'])if(d[k]&&!Array.isArray(d[k].ids))throw problem('data');
const state={...emptyState(),...d,practiceSessions:{...(d.practiceSessions||{})}};
 for(const [mode,t] of Object.entries(state.practiceSessions)){
  if(!t||mode==='cloze'&&!t.plan&&!t.queue&&!t.passed&&!t.goal&&t.size){delete state.practiceSessions[mode];continue}
  state.practiceSessions[mode]=fixTask(t)
 }
 // 舊版自主練習和額外新字共用欄位：自動搬到專屬欄位，避免切換時互相覆蓋。
 if(state.extraSession?.kind==='practice'&&PRACTICE_MODES.includes(state.extraSession.mode)){
  const mode=state.extraSession.mode,old=state.practiceSessions[mode];
  if(!old||(!old.finished&&state.extraSession.startedAt>old.startedAt))state.practiceSessions[mode]=state.extraSession;
  state.extraSession=null;
 }
 return state;}
function parseLocal(raw){
 if(!raw)return null;
 try{return readCloud(raw)}catch{return null}
}
function loadLocal(k){return parseLocal(readStore(k))||emptyState()}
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
let classNames={},classId='',classNotice='',localSaved=true;
function classFromLink(value){
 let input=value.trim().replace(/[\u200B-\u200D\uFEFF]/g,'');
 try{input=decodeURIComponent(input)}catch{}
 return input.match(/#class=([A-Za-z0-9_-]+)(?=$|[&\s。！），」])/i)?.[1]||''
}
// The class code opens the existing invitation. Both entry paths use the same study keys.
async function openInvitation(input){
 const code=input.normalize('NFKC').toUpperCase().replace(/[\s\u200B-\u200D\uFEFF\u2010-\u2015-]/g,'');
 if(!/^[A-HJ-NP-Z2-9]{16}$/.test(code))return '';
 const data=Uint8Array.from(atob('yC5WL8/LYKykn7Kfhdzz9FzXFfuQuXEG+P3VoZO58liqmbPAt8Jed/xG5etK0/pY52h1nUjtBGKW9/sSAzxeoeOjlknfCyjuSNLN5lox7/LGqBW7o1R4z5PwFUroPA=='),c=>c.charCodeAt(0));
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:data.slice(0,16),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(16,28)},key,data.slice(28));
 return new TextDecoder().decode(plain)
}
async function prepareClass(pasted){
 const fromLink=classFromLink(pasted??location.hash);
 const useCode=!!pasted&&!fromLink&&!/https?:|#class/i.test(pasted);
 let token=fromLink||(pasted?'':readStore('eng5:class'));
 if(!token&&!pasted)return false;
 if(!window.crypto?.subtle){classNotice='請用 Safari 或 Chrome 開啟老師的完整 HTTPS 連結（C01）';return false}
 if(useCode){
  try{token=await openInvitation(pasted)}catch{token=''}
  if(!token){classNotice='班級代碼有誤，請核對 16 碼英文字母和數字（C04）';return false}
 }
 if(!token){classNotice='請重新複製老師的完整班級網址（C02）';return false}
 try{
  const buf=Uint8Array.from(atob('xXzWsSw38xvruCuWYq+8tInnlS900F8geRLrW+KttZSCOQIvqgAMcKD3acmUFrhMe3tJlBF1SrTEknJ1SbBheNQ+a740WFnzJLKb/3zdbASmxfDBX6bEja2WtBbjVVbd1JxKTgIusUmzuSJuvKSKpd7KyGTvotPA+rADAbSwjQO1kAaQtnO7Q7ttiM2ns+9J840ZKpOFVJa3TO+NvezaRv4dyjPWbztMXxZeXpqXyfzY7/gJ8cyk0S2Ms01bIijCN2ruSmvI5mLpFJpISkZh1W9p3WmUNnkDuvK7lFcbBj14yazc3wYxwSAhAMZKYl6+pp6SwDpPZgmbciaZ7AB3eFJ2uYEmiIPDJ+cziJEklXrXpV7qggJP6Ist1Ay0n0LMb6GibsLIrNXEZbkETKOQ2q8maN9FWFxlzhkvrJLHXrNFrQ+TCCrJyaD1swMn4xKORU+PIRE6DDTsSeNYHQWG3G8Goe+AXneW1AIMbg/8z6AeIyv99XN8ZPy4dNlQkm9DiGSYq9IEa6YRfQBac942N3z/nOwo8Y+URm/VYcZjZOZNUhfcKKgKsMk/'),ch=>ch.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)),'AES-GCM',false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},key,buf.slice(12));
  const names=JSON.parse(new TextDecoder().decode(plain));
  const id=await hash('class:'+token);
  classNames=names;classId=id;
  classNotice=storeValue('eng5:class',token)?'':'此瀏覽器無法記住班級，下次請再輸入代碼或使用班級連結（S01）';
  if(fromLink&&!pasted)try{history.replaceState(null,'',location.pathname+location.search)}catch{}
  return true
 }catch{classNotice='班級連結無效或不完整，請重新複製老師的原始連結（C02）';return false}
}
window.addEventListener('hashchange',async()=>{
 if(student||guest||busy||!classFromLink(location.hash))return;
 if(await prepareClass()){
  const form=pkEl('bind');
  form?.querySelector('.class-access')?.remove();
  if(form)form.querySelector('#msg').textContent='已加入班級，請輸入座號'
 }
});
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
 return `<form id="bind" class="seatbar"><label for="seat">我的座號</label><input id="seat" inputmode="numeric" autocomplete="off" placeholder="座號" maxlength="2" required><button class="button">登入</button><button type="button" id="visitor" class="button outline">訪客模式</button>${classId?'':`<details class="class-access" open><summary>首次使用或更換裝置？請先加入班級</summary><div><input type="password" id="class-link" aria-label="班級代碼或完整班級連結" placeholder="輸入 16 碼代碼或貼上班級連結" autocomplete="off" autocorrect="off" spellcheck="false"><button type="button" id="show-entry" aria-pressed="false">顯示</button><button class="button outline" id="join-class" type="button">加入班級</button></div></details>`}<small id="msg" role="status" aria-live="polite">${esc(classNotice)}</small></form>`
}
let student=null, backend, busy=false;
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const studyKey=(seat,id)=>hash(seat==='00'?'english-learning-c582f:sandbox:00':'english-learning-c582f:class29:'+id+':'+seat);
async function connect(){
 if(navigator.onLine===false)throw problem('offline');
 if(!backend){const attempt=(async()=>{
  const app=await import("./firebase.js"),auth=app,db=app;
  const projectId='english-learning-c582f';
  const a=app.getApps()[0]||app.initializeApp({projectId,apiKey:'AIzaSyAUJhFXvhAmewYvdFIhzFLsbCsjdENJZ4Q',appId:'1:380181316976:web:4b2361e1a11baa28e37bb5',databaseURL:'https://english-learning-c582f-default-rtdb.asia-southeast1.firebasedatabase.app'});
  if(a.options.projectId!==projectId)throw Error();
  const au=auth.getAuth(a);
  try{await auth.setPersistence(au,auth.browserSessionPersistence)}catch{/* Firebase can use in-memory auth when storage is blocked. */}
  await au.authStateReady();
  const user=au.currentUser||(await auth.signInAnonymously(au)).user;
  const database=db.getDatabase(a);
  const ref=path=>db.ref(database,path);
  const f={...db,ref,uid:user.uid,offset:0};
  db.onValue(ref('.info/serverTimeOffset'),s=>f.offset=s.val()||0);
  return f;
 })();const pending=withTimeLimit(attempt,12000).catch(e=>{if(backend===pending)backend=null;throw e});backend=pending}
 return backend;
}
function recordMiss(id){
 S.misses??={};S.misses[id]=(S.misses[id]||0)+1;
}
function misses(state){
 const map={...state.misses};
 for(const d of [...Object.values(state.days||{}),...Object.values(state.practiceSessions||{}).filter(d=>d?.mode!=='cloze'),state.extraSession])
  for(const [id,n] of Object.entries(d?.fails||{}))if(n&&WORDS_BY_ID.has(id))map[id]=Math.max(map[id]||0,n);
 return map;
}
function updateSyncTag(){
 const tag=document.getElementById('connect-tag');
 const label=student?(student.seat==='00'?'TEST 00':student.seat+' 號')+' · '+({synced:'已同步',pending:'同步中',error:'待同步'}[syncStatus]||'待同步'):guest?'訪客 · 不存檔':'本機記錄';
 tag.textContent=label;
 const note=document.getElementById('sync-indicator');if(note)note.textContent=label;
 const warn=document.getElementById('save-warning');
 if(warn)warn.textContent=student?(syncStatus==='error'?(localSaved?'已存在本機，雲端待同步':'尚未存檔，請勿關閉網頁')+'（'+(student.issue||'N02')+'）':!localSaved?(syncStatus==='synced'?'僅存雲端，離開前請確認已同步（S01）':'本機無法儲存，請等候同步（S01）'):''):'';
}
function persist(){
 if(guest)return;
 if(student)S.settings={goal:S.settings.goal,voiceRate:S.settings.voiceRate};
 stateRevision++;S.updatedAt=new Date().toISOString();
 localSaved=storeValue(localKey,JSON.stringify(S));if(!localSaved&&!student)notify('本機無法儲存，請至帳號匯出備份（S01）')
 if(student){if(syncStatus!=='error')syncStatus='pending';updateSyncTag();clearTimeout(syncTimer);syncTimer=setTimeout(sync,300)}
}
function issueCode(e){
 const code=String(e?.code||'');
 if(code==='data')return 'D01';
 if(/permission|denied/i.test(code))return 'P01';
 if(code.startsWith('auth/'))return 'A01';
 return code==='timeout'?'N01':'N02'
}
function syncFailed(who,e){
 if(who!==student)return false;
 syncStatus='error';who.issue=issueCode(e);updateSyncTag();
 clearTimeout(syncTimer);
 if(who.issue!=='D01'&&navigator.onLine!==false){
  who.delay=Math.min(60000,(who.delay||2500)*2);
  syncTimer=setTimeout(()=>{if(student===who&&syncStatus!=='synced')sync()},who.delay)
 }
 return false
}
function checkedCloud(raw){
 try{return readCloud(raw)}catch{throw problem('data')}
}
async function sync(refresh=false){
 const who=student;if(!who)return false;
 if(who.inFlight){
  const ok=await who.inFlight;
  if(student!==who)return false;
  if(!ok||syncStatus==='synced')return ok&&syncStatus==='synced';
  return sync(refresh)
 }
 const revision=stateRevision,cache=localKey,copy=JSON.parse(JSON.stringify(S));
 let expired=false;const op=async()=>{
  const f=await connect();
  if(expired||who!==student)return false;
  const result=await f.runTransaction(f.ref('study/'+who.key),raw=>{
   if(expired||who!==student)return;
   return JSON.stringify(raw===null?copy:mergeStates(copy,checkedCloud(raw)))
  },{applyLocally:false});
  if(expired||who!==student)return false;
  if(!result.committed)throw problem('transaction');
  const saved=checkedCloud(result.snapshot.val());
  if(revision===stateRevision){
   if((saved.epoch||0)!==(S.epoch||0)){S=saved;showView('home');notify('此座號已在其他裝置重設')}
   else if(!['quiz','extra-quiz','prep'].includes(view)){
    const recovered=!!who.issue;
    S=saved;
    if(recovered&&view==='home')renderHome();
    if(revision!==stateRevision)return true
   }
   localSaved=storeValue(cache,JSON.stringify(saved));syncStatus='synced';who.delay=0;who.issue='';updateSyncTag();welcome()
  }
  return true
 };
 const pending=withTimeLimit(op(),16000).catch(e=>{expired=true;return syncFailed(who,e)}).finally(()=>{if(who.inFlight===pending)who.inFlight=null});
 who.inFlight=pending;
 const ok=await pending;
 return ok&&who===student&&revision===stateRevision
}
function accountBox(){
 if(!student)return seatForm();
 return `<h2 id="sync-indicator"></h2><small>升B衝A v5.10.0</small><p>易錯字 ${Object.keys(misses(S)).length} 個。</p><div class="actions"><button class="button" id="sync">同步進度</button><button class="button secondary" id="exit">登出</button></div><div class="divider"></div><p>重設全部練習，本機可復原一次。</p><div class="actions"><button class="button outline" id="reset">重新開始</button>${readStore(localKey+':undo')?'<button class="button secondary" id="undo">復原上次進度</button>':''}</div>`;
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
   if(syncStatus!=='synced'&&!await sync()&&!confirm(localSaved?'尚未同步，紀錄保留在此裝置。仍要登出嗎？':'尚未存檔，登出會遺失未同步的進度。建議取消並先匯出備份。仍要登出嗎？'))return;
   clearTimeout(syncTimer);student=null;localKey='vocab-daily-v3:guest';S=loadLocal(localKey);showView('account')
  };return
 }
 const join=pkEl('join-class'),reveal=pkEl('show-entry'),entry=pkEl('class-link');
 if(reveal&&entry){
  reveal.onclick=()=>{
   const show=entry.type==='password';
   entry.type=show?'text':'password';
   reveal.textContent=show?'隱藏':'顯示';reveal.setAttribute('aria-pressed',String(show))
  };
  entry.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(join.form.querySelector('#seat').value)join.form.querySelector('button').click();else join.click()}
  }
 }
 async function enroll(form){
  const field=form.querySelector('#class-link'),msg=form.querySelector('#msg');
  if(!field)return !!classId;
  form.querySelector('.class-access').open=true;
  if(!field.value.trim()){msg.textContent='請輸入老師給的 16 碼班級代碼，或貼上完整班級連結（C03）';field.focus();return false}
  msg.textContent='正在確認班級…';field.readOnly=true;join.disabled=true;
  let ok;
  try{ok=await prepareClass(field.value.trim())}finally{field.readOnly=false;join.disabled=false}
  if(!form.isConnected)return false;
  if(!ok){msg.textContent=classNotice||'請核對班級代碼或連結（C02）';field.focus();return false}
  field.value='';
  form.querySelector('.class-access')?.remove();
  msg.textContent=classNotice||'已加入班級，請輸入座號。';
  return true
 }
 if(join)join.onclick=async()=>{
  if(busy)return;
  const form=join.form;
  busy=true;
  try{if(await enroll(form))form.querySelector('#seat').focus()}finally{busy=false}
 };
 ROOT.querySelector('#bind').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const form=e.target,input=form.querySelector('#seat').value.normalize('NFKC').trim(),seat=input==='00'?'00':Number(input),msg=form.querySelector('#msg'),btn=form.querySelector('button');
  if(!/^[0-9]{1,2}$/.test(input)||(seat!=='00'&&!seats.includes(seat))){msg.textContent='班上沒有這個座號，請再確認。';return}
  busy=true;btn.disabled=true;msg.textContent='正在讀取進度…';
  const previous={S,localKey,view,localSaved};
  try{
   if(!window.crypto?.subtle){msg.textContent='請用 Safari 或 Chrome 開啟完整 HTTPS 連結（C01）';return}
   if(seat!=='00'&&!classId&&!await enroll(form))return;
   if(!form.isConnected)return;
   msg.textContent='正在讀取進度…';
   const key=await studyKey(seat,classId);
   const name=seat==='00'?'eng5:test:00':'eng5:seat:'+classId+':'+seat;
   const original=readStore(name),local=parseLocal(original);
   let next=local||emptyState(),fault=null,raw;
   try{
    raw=await withTimeLimit(connect().then(f=>f.get(f.ref('study/'+key))).then(s=>s.val()),9000)
   }catch(e){fault=issueCode(e)}
   if(!form.isConnected)return;
   if(fault&&!local){
    msg.textContent=(fault==='A01'?'驗證失敗，請用 Safari 或 Chrome 重試':fault==='P01'?'資料庫未允許讀取，請通知老師':'尚未讀到雲端進度，請確認網路後再按登入')+'（'+fault+'）';
    return
   }
   if(original&&!local&&!storeValue(name+':recovery',original)){msg.textContent='無法備份舊紀錄，請勿清除網站資料，請通知老師（D02）';return}
   if(!fault&&raw!==null){
    const cloud=checkedCloud(raw);
    next=local?mergeStates(local,cloud):cloud
   }
   else if(original&&!local){msg.textContent='舊紀錄無法讀取，請勿清除網站資料，請通知老師（D02）';return}
   if(seat!=='00'&&!fault&&!next.epoch&&!original&&(Object.keys(S.days).length||Object.keys(S.progress).length||Object.keys(S.practiceSessions||{}).length||Object.keys(S.misses||{}).length)&&confirm('這台裝置的本機練習都是你的嗎？確定才合併，取消仍可登入。'))next=mergeStates(next,S);
   student={seat,key,issue:fault};localKey=name;S=next;syncStatus=fault?'error':'pending';
   S.logins=attendance(S,{logins:[today()]});S.misses=misses(S);
   showView('home');persist();
   notify(fault?'暫用本機進度，連線後同步':'已登入 '+seat+' 號');
  }catch(e){
   const message=e?.code==='data'?'進度格式異常，已停止寫入，請通知老師（D01）':'無法開啟練習，請重新整理並通知老師（L01）';
   if(student){
    clearTimeout(syncTimer);student=null;localKey=previous.localKey;S=previous.S;localSaved=previous.localSaved;
    try{showView(previous.view);updateSyncTag()}catch{}
   }
   (ROOT.querySelector('#msg')||msg).textContent=message;notify(message)
  }
  finally{busy=false;btn.disabled=false}
 };
}
window.addEventListener('pagehide',()=>{if(guest)toggleGuest(false);else if(student&&syncStatus!=='synced')sync()});
window.addEventListener('beforeunload',e=>{if(student&&!localSaved&&syncStatus!=='synced'){e.preventDefault();e.returnValue=''}});
window.addEventListener('online',()=>{if(student)sync()});
document.addEventListener('visibilitychange',()=>{if(student&&syncStatus!=='synced')sync()});
window.addEventListener('pageshow',e=>{if(e.persisted&&student&&syncStatus!=='synced')sync()});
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
  const rev=(x.planRevision||0)-(y.planRevision||0);
  const best=rev?rev>0?x:y:(x.finished!==y.finished)?(x.finished?x:y):((x.passed?.length||0)>=(y.passed?.length||0)?x:y);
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
   else merged.practiceSessions[mode]=x.passed.length===y.passed.length?(newer===a?x:y):x.passed.length>y.passed.length?x:y;
  }
 }
 merged.gapHistory=mergeGap(a,b);
 merged.wordRound=mergeRound('word',a,b);merged.grammarRound=mergeRound('grammar',a,b);
 merged.logins=attendance(a,b);merged.misses=misses(a);for(const [id,n] of Object.entries(misses(b)))merged.misses[id]=Math.max(n,merged.misses[id]||0);merged.updatedAt=newer.updatedAt||other.updatedAt||null;return merged;
}
let game;
// Six-digit room codes also identify the mode. No personal lists leave the device.
const weakRoom=code=>Number(code)%2===1;
function duelRandom(seed){
 let x=seed;
 return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}
}
function weakWords(){
 const ids=new Set(Object.keys(misses(S)));
 for(const id of gapDue())ids.add(id);
 return [...ids].map(id=>WORDS_BY_ID.get(id)).filter(Boolean)
}
const pkEl=id=>ROOT.querySelector('#'+id);
function leaveGame(){
 stopRing();
 const g=game;if(!g)return;game=null;
 clearInterval(g.tick);clearTimeout(g.next);clearTimeout(g.expiry);g.unsub?.();g.network?.();
 g.clean?.();
}
function lobby(){
 leaveGame();const n=weakWords().length;
 ROOT.innerHTML=`<section class="panel duel"><small>90 秒　／　100 HP</small><h1>單字 PK</h1><p>好友房由房主選題。</p>
 <label>題庫　<select id="pool"><option value="all">相同單字</option><option value="mine" ${n?'':'disabled'}>各自弱字（${n}）</option></select></label>
 <div class="actions"><button class="button" id="create">開好友房</button><button class="button outline" id="bot">電腦陪練</button></div>
 <form id="join" class="actions"><input id="room" placeholder="6 位房號" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required><button class="button">加入房間</button></form>
 <p id="pool-info"></p></section>`;
 const describe=()=>{
  const code=pkEl('room')?.value||'',joining=/^[0-9]{6}$/.test(code);
  const weak=joining?weakRoom(code):pkEl('pool').value==='mine';
  pkEl('pool-info').textContent=(joining?'房間模式 · ':'')+(weak?(n?'各自弱字 · 只練自己答錯過的字':'尚無錯題，請改用相同單字'):'相同單字 · 同題同順序，各自搶快')
 };
 pkEl('pool').onchange=describe;pkEl('room').oninput=describe;describe();
 if(guest){
  pkEl('create').remove();
  pkEl('join').outerHTML='<p>登入可雙人對戰</p>';
  pkEl('bot').onclick=()=>begin('bot');return
 }
 for(const kind of ['create','bot'])pkEl(kind).onclick=()=>begin(kind);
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
 const weak=kind==='join'?weakRoom(code):pkEl('pool').value==='mine';
 const pool=weak?weakWords():WORDS;
 if(!pool.length)return notify('這是各自弱字房。你尚無錯題，請房主改開相同單字房。');
 const g=game={weak,pool,deck:[],hits:0,best:0,combo:0,dealt:0,taken:0,wrong:[],bot:kind==='bot'};
 if(g.bot)return fight(g,Date.now());
 ROOT.innerHTML='<section class="panel duel"><p id="waiting">正在連線…</p><button class="button outline" id="cancel">取消</button></section>';
 pkEl('cancel').onclick=lobby;
 g.expiry=setTimeout(()=>result('等候逾時，請重新配對',g),120000);
 try{
  const f=g.f=await connect();if(game!==g)return;
  const host=!code;
  code=code||String(100000+2*(crypto.getRandomValues(new Uint32Array(1))[0]%450000)+Number(weak));
  g.code=code;
  const path='rooms/'+code,room=f.ref(path);
  g.out=f.ref(path+'/'+(host?'a':'b'));
  if(host){
   await f.set(room,{host:f.uid,time:f.serverTimestamp()});
   if(game!==g){await f.remove(room);return}
   g.clean=()=>f.remove(room).catch(()=>{});
   pkEl('waiting').textContent=(weak?'各自弱字':'相同單字')+' · '+'請同學輸入房號 '+code;
  }else{
   await f.set(f.ref(path+'/peer'),{id:f.uid,start:f.serverTimestamp()});
   if(game!==g)return;
  }
  g.unsub=f.onValue(room,s=>{
   if(game!==g)return;
   const r=s.val();if(!r)return result('房間已關閉',g);
   if(!r.peer)return;
   if(!g.started){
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
 // Both clients receive the same server start time, independent of local clocks.
 g.random=g.weak||g.bot?Math.random:duelRandom(hashId(g.code+'|'+start));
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
 if(!g.deck.length)g.deck=shuffle([...g.pool],g.random);
 const w=g.deck.pop(),choices=shuffle([w,...distractors(w,'e2c',g.random)],g.random);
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
function dateProjection(mode=S.settings.goal){
 const remaining=unseenCount(),day=sessionToday(),now=today();
 let rest=remaining,days=0;
 if(!day&&rest){rest-=unfinishedMisses(now).length;if(!rest)days=1}
 if(day&&rest){
  rest-=new Set(day.queue.filter(id=>WORDS_BY_ID.has(id)&&!everLearned(WORDS_BY_ID.get(id)))).size;
  if(mode!==day.mode){const count=day.newCount||0;rest=Math.max(0,rest+count-newQuota(mode,rest+count,now))}
  days++
 }
 const estimatedNew=newQuota(mode,rest,addDays(now,days));
 while(rest>0){rest-=newQuota(mode,rest,addDays(now,days));days++}
 return {days,estimatedNew,date:addDays(now,Math.max(0,days-1)),remaining}
}
function hero(){const left=Math.max(0,diffDays(today(),EXAM));return `<section class="hero"><div><div class="eyebrow">會考單字 · 每天一點</div><h1>今天的進度，從這裡開始 ☀️</h1></div><div class="hero-date"><small>距會考還有</small><b>${left} 天</b><small>5 / 15–16</small></div></section>`;}
function goalButtons(){
 const locked=sessionToday();
 return '<div class="goal-grid">'+GOALS.map((mode,i)=>{
  const active=mode===S.settings.goal,forecast=dateProjection(mode);
  const n=mode===15?newQuota(mode,locked?(locked.newCount||0)+WORDS.filter(w=>!everLearned(w)&&!profile(w)?.lastAttempt&&!locked.plan.includes(w.id)).length:unseenCount()-unfinishedMisses(today()).length,today()):mode;
  return `<button class="goal-btn ${active?'selected':''}" data-goal="${mode}" aria-pressed="${active}"><span class="goal-name">${['平均到考前','✨ 標準','🚀 衝刺'][i]}</span><b>${n} 個新字</b><em>${forecast.remaining?formatDay(forecast.date).slice(5)+' 完成':'首輪完成'}</em></button>`
 }).join('')+'</div>'+'<p class="help">三種方案只計新單字。舊字、錯題重練都不占新字名額。今天改選立即生效，已作答的題目會保留。</p>'
}
function progressBar(done,total){return `<div class="progress-track"><div style="width:${total?Math.min(100,done/total*100):0}%"></div></div><div class="progress-meta"><span>${done} / ${total} 詞目</span><span>${total?Math.round(done/total*100):0}%</span></div>`;}
function renderHome(){
 if(sessionToday()&&sessionToday().mode!==S.settings.goal){resizeDay(S.settings.goal);if(!busy)persist()}
 const day=sessionToday(),g=dayGoal(day),passed=day?.passed?.length||0,projection=dateProjection(),finish=day?.finished,m=dailyParts(S.settings.goal);
 const fresh=day?day.newCount??day.plan.filter(id=>!profile({id})?.lastSuccess||profile({id})?.seenOn===today()).length:m.dailyNew;
 const extra=S.extraSession?.day===today()&&!S.extraSession.finished?S.extraSession:null;
 const left=Math.max(0,diffDays(today(),EXAM));
 ROOT.innerHTML=`<section class="hero home-task-merged"><div class="task-hero-head"><div><div class="eyebrow">會考單字 · 每天一點</div><h1>☀️ 英翻中</h1><p>今日新字 ${fresh} ＋ 複習 ${g-fresh}</p></div><div class="hero-date"><small>距離會考</small><b>${left} 天</b><small>5 / 15–16</small></div><div class="home-quickstat quickstat-learned"><span>首次答對</span><strong>${WORDS.length-unseenCount()}</strong><small>／${WORDS.length}</small></div><div class="home-quickstat quickstat-mastered"><span>已精熟</span><strong>${matureCount()}</strong><small>跨日記住</small></div></div><div class="task-progress"><div class="task-status"><span>${finish?'✓ 已完成':day?'進行中':'今天一起開始'}</span><strong>${passed} / ${g}</strong></div>${progressBar(passed,g)}</div><button id="start-study" class="button wide big-action">${!g?'今天沒有到期複習':finish?'查看完成紀錄':day?'繼續今日練習 →':'開始英翻中 →'}</button>${finish?`<div class="extra-actions"><button id="extra-review-home" class="extra-btn review">🔁 再練一次</button><button id="extra-preview-home" class="extra-btn preview" ${unseenCount()===0?'disabled':''}>🚀 繼續學新字</button></div>`:''}${extra?`<button id="extra-resume-home" class="button outline wide resume-extra" style="margin-top:10px">接著練 ${goalLabel(extra)} · ${extra.passed.length}/${extra.goal}</button>`:''}</section>`+
 `<section class="panel learning-goals"><div class="section-head"><div><h2>每日新字量 · 複習另計</h2></div></div>${goalButtons()}<div class="goal-forecast"><span>🏁 首輪預估</span><strong>${projection.remaining?formatDay(projection.date):'已完成'}</strong><small>剩下 ${projection.remaining} 個未首次答對${S.settings.goal===15?` · 今日 ${fresh} 個新字`:''}</small></div></section>`;
 if(!student){ROOT.insertAdjacentHTML('afterbegin',seatForm());accountEvents()}else{ROOT.insertAdjacentHTML('afterbegin','<section id="welcome"></section>');welcome()}
 ROOT.querySelector('#start-study').disabled=!g;
 ROOT.querySelector('#start-study').addEventListener('click',()=>finish?showFinished(day):startStudy());
 ROOT.querySelectorAll('[data-goal]').forEach(b=>b.addEventListener('click',()=>setGoal(+b.dataset.goal)));
 if(finish){ROOT.querySelector('#extra-review-home').onclick=()=>startExtra('review');ROOT.querySelector('#extra-preview-home').onclick=()=>startExtra('preview');}
 if(extra)ROOT.querySelector('#extra-resume-home').onclick=()=>{currentPracticeMode=null;renderQuiz(true)};
}
function setGoal(goal){if(!GOALS.includes(goal))return;S.settings.goal=goal;resizeDay(goal);persist();renderHome();}
function resizeDay(mode){
 const d=sessionToday();if(!d)return;
 const blocked=new Set(d.plan);
 const available=WORDS.filter(w=>!blocked.has(w.id)&&!everLearned(w)&&!profile(w)?.lastAttempt);
 const count=d.newCount??d.plan.filter(id=>!profile({id})?.lastAttempt||profile({id})?.lastAttempt===today()&&!(profile({id})?.successDays>1)).length;
 const target=newQuota(mode,count+available.length,today());
 if(target===count&&d.mode===mode)return;
 if(target>count){
  for(const w of WORDS)if(profile(w)?.lastAttempt)blocked.add(w.id);
  const added=shuffle(chooseUnseen(target-count,blocked));
  d.plan.push(...added);d.queue.push(...added);d.newCount=count+added.length;
 }else{
  const remove=new Set(d.queue.filter(id=>!profile({id})?.lastAttempt&&!everLearned({id})&&!d.fails[id]).reverse().slice(0,count-target));
  d.plan=d.plan.filter(id=>!remove.has(id));d.queue=d.queue.filter(id=>!remove.has(id));d.newCount=count-remove.size;
 }
 d.mode=mode;d.goal=d.plan.length;d.planRevision=Math.max(Date.now(),(d.planRevision||0)+1);
 if(d.queue.length){d.finished=false;d.finishedAt=null;d.cloudConfirmedAt=null}
 else if(!d.finished){d.finished=true;d.finishedAt=new Date().toISOString()}
}
function startPlan(mode){
 const {dailyNew,reviewIds}=dailyParts(mode);
 const selected=new Set(reviewIds);
 const fresh=chooseUnseen(dailyNew,selected);
 const chosen=shuffle([...fresh,...reviewIds]);
 return {mode,goal:chosen.length,newCount:fresh.length,plan:chosen,queue:[...chosen],passed:[],fails:{},startedAt:new Date().toISOString(),finished:false,finishedAt:null,cloudConfirmedAt:null,cloudSyncedPasses:[]};
}
async function startStudy(){let d=sessionToday();if(!d){d=startPlan(S.settings.goal);if(!d.goal)return;S.days[today()]=d;persist();}if(d.finished){showFinished(d);return;} renderQuiz();}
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
const CLOZE=window.VOCAB_EXAMPLES;
const intro=window.INTRO_EXAMPLES;
let currentExample='';
const prepChoices={in:'在…裡／年、月',on:'在…上／特定日期',at:'在某個時刻或地點',for:'持續一段時間',since:'自從',during:'在…期間',by:'在…之前／藉由',from:'從',to:'到',with:'和…一起',under:'在…下方',between:'在兩者之間',behind:'在…後面','in front of':'在…前面','next to':'緊鄰','a lot of':'許多',of:'…的',about:'關於',into:'進入',off:'離開',out:'往外'};
const prepRows=[
 ['in','on at for','My birthday is __ July.','我的生日在七月。','月份用 in'],
 ['on','at in of','Our class went to the park __ Monday morning.','我們班星期一早上去了公園。','特定某一天的早上用 on'],
 ['at','on in for','The game starts __ six thirty.','比賽六點半開始。','確切時刻用 at'],
 ['in','at on of','We often swim __ the afternoon.','我們經常在下午游泳。','一般的下午用 in'],
 ['on','at in for','We opened our gifts __ Christmas Day.','我們在聖誕節當天拆禮物。','特定節日當天用 on'],
 ['in','on at for','My sister was born __ 2011.','我妹妹出生於二〇一一年。','年份用 in'],
 ['at','on in for','We can see the stars __ night.','我們在夜裡看得見星星。','固定用法 at night'],
 ['for','since at on','We have lived here __ five years.','我們在這裡住了五年。','一段時間用 for'],
 ['since','for on at','She has lived here __ 2020.','她從二〇二〇年起就住在這裡。','起始時間用 since'],
 ['during','since on at','Nobody spoke __ the movie from start to finish.','整部電影從頭到尾都沒有人說話。','在活動期間用 during'],
 ['on','at in between','The clock is hanging __ the wall.','時鐘掛在牆上。','接觸表面用 on'],
 ['in','at on between','I put my hand __ my pocket to get my key.','我把手伸進口袋拿鑰匙。','在內部用 in'],
 ['at','in on for','We agreed to meet __ the bus stop.','我們約好在公車站碰面。','把車站當作集合點用 at'],
 ['between','at on from','My desk is __ your desk and the window.','我的書桌在你的書桌和窗戶之間。','兩者之間用 between … and …'],
 ['under','in at on','The cat is hiding __ the bed. I can see its feet below the bed.','貓躲在床底下，我看得到牠的腳。','下方用 under'],
 ['in front of',['behind','next to','under'],'I am standing __ my brother in line. He is right behind me.','排隊時我站在弟弟前面，他就在我正後方。','前方用 in front of'],
 ['a lot of','at on from','We had __ rain last night.','昨晚下了很多雨。','a lot of 可以接不可數名詞'],
 ['by','at on with','Do you usually go to school __ bus?','你通常搭公車上學嗎？','by 加交通工具，不加冠詞'],
 ['on','in at between','I missed the bus and went to school __ foot.','我錯過公車，走路去上學。','步行用 on foot'],
 ['with','in on during','I went to the movies __ my friends.','我和朋友一起去看電影。','與人同行用 with']
];
Object.assign(prepChoices,{until:'直到',before:'在…之前',after:'在…之後',above:'在…上方',below:'在…下方',over:'在…上方',across:'橫越',through:'穿過',along:'沿著','out of':'從…裡面出來',without:'沒有','a few':'幾個','a little':'一點','a lot':'很多','a lid':'一個蓋子',many:'許多（可數）',much:'很多（不可數）'});
function verbDeck(){
 const cues=[
  ['Did I __ @?','我有#嗎？','did 後接原形'],
  ['I __ @ yesterday.','我昨天#了。','yesterday 用過去式'],
  ['I have already __ @.','我已經#了。','have 後接過去分詞']
 ];
 const sharedDeck=window.verbPractice.map((line,index)=>{
  const [en,zh]=line.split('|'),[base,past,pp,third,ing,...rest]=en.split(' ');
  const forms=[base,past,pp,third,ing],labels=['原形','過去式','過去分詞','第三人稱單數','現在分詞'];
  const meanings={};
  forms.forEach((form,i)=>meanings[form]=[meanings[form],labels[i]].filter(Boolean).join('／'));
  meanings['to '+base]='不定詞';
  return cues.map(([sentence,translation,hint],i)=>{
   const key=forms[i],other=shuffle([...new Set(forms)].filter(f=>f!==key)).slice(0,3);
   if(other.length<3)other.push('to '+base);
   if(i===0&&index%2){sentence='I will __ @.';translation='我會#。';hint='will 後接原形'}
   if(i===1&&index%2){sentence='I __ @ last week.';translation='我上週#了。';hint='last week 用過去式'}
   const gloss={...meanings,[key]:labels[i]};
   if(base==='feel'&&i===2){sentence='I have never __ @.';translation='我從來沒有感覺這麼好。'}
   return [key,other,sentence.replace('@',rest.join(' ')),translation.replace('#',zh),hint,gloss,forms.slice(0,3).join(' → ')]
  })
 })
 const special=window.specialForms.map(([line,...items],n)=>{
  const forms=line.split(' '),labels=['原形','過去式','過去分詞','第三人稱單數','現在分詞'];
  const meanings={['to '+forms[0]]:'不定詞'};
  forms.forEach((word,j)=>meanings[word]=meanings[word]&&meanings[word]!=='不定詞'?meanings[word]+'／'+labels[j]:labels[j]);
  return items.map((item,j)=>{
   const f=forms[j],parts=item.split('|'),other=[...new Set([...forms,'to '+forms[0]])].filter(x=>x!==f&&!(n===1&&j===2&&x==='got')).slice(0,3);
   if(!n&&j===1){other[2]='were';meanings.were='過去式（複數或 you）'}
   const tip=j===0?['will','can','do not','Do','want to','may','will','Did','Do','can'][n]+' 後接原形':j===1?(!n?'She 的過去式用 was':'過去的事件用過去式'):'have 或 has 後接過去分詞';
   return [f,other,...parts,tip,{...meanings,[f]:labels[j]},!n?'be → was / were → been':n===1?'get → got → gotten（美式）':forms.slice(0,3).join(' → ')]
  })
 });
 return [...sharedDeck,...special]
}
function parseGrammar(line){
 const [key,alt,...rest]=line.split('|');
 return [key,alt.split(alt.includes(',')?',':' '),...rest]
}
function grammarGroups(){
 clearTimeout(advanceTimer);view='prep';
 const verbs=verbDeck(),extra=window.morePreps.map(parseGrammar);
 return [
  ['三態混合',verbs.flat()],
  ...['原形','過去式','過去分詞'].map((name,i)=>[name,verbs.map(v=>v[i])]),
  ['時間',[...prepRows.slice(0,10),...extra.slice(0,15)]],
  ['位置',[...prepRows.slice(10,16),...extra.slice(15,22)]],
  ['移動',[...prepRows.slice(17,19),...extra.slice(22,30)]],
  ['常見搭配',[prepRows[19],...extra.slice(30)]],
  ['數量與片語',[prepRows[16],...window.phrasePractice.map(parseGrammar)]]
 ];
}
function grammarMenu(){
 clearTimeout(advanceTimer);view='prep';
 const groups=grammarGroups(),bank=grammarBank(groups),h=roundState('grammar');
 ROOT.innerHTML=`<section class="grammar-menu"><button class="button outline" id="quiz-back">← 克漏字</button>
 <h2>文法克漏字 · 第${h.round}輪（${h.ids.length} / ${bank.length}）</h2>
 <button class="button" id="auto-grammar">連續練習 50 題 · 自動換組</button>
 <p>單組選練可重複，進度另計</p><h2>動詞三態</h2><div class="grammar-grid">${groups.map(([name,list],i)=>
 (i===4?'</div><h2>介系詞與片語</h2><div class="grammar-grid">':'')+`<button class="option" data-set="${i}">${name} <small>${list.length} 題</small></button>`).join('')}</div></section>`;
 pkEl('quiz-back').onclick=clozeMenu;
 pkEl('auto-grammar').onclick=()=>grammarBatch(groups);
 ROOT.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>{
  const [name,rows]=groups[b.dataset.set];
  let deck=shuffle(rows.slice());
  if(+b.dataset.set===0){
   const order=shuffle(verbs.slice());
   deck=[0,1,2].flatMap(round=>order.map((v,i)=>v[(i+round)%3]))
  }
  prepQuiz({name,deck,start:0,miss:new Set()})
 })
}
function grammarResult(run){
 if(run.auto){
  const h=roundState('grammar');
  ROOT.innerHTML='<section class="grammar-menu"><h2>完成 '+run.deck.length+' 題</h2><p>首次答對 '+(run.deck.length-run.miss.size)+' 題 · 第 '+h.round+' 輪累計 '+h.ids.length+' 題</p><button class="button" id="more">再練 50 題</button><button class="button outline" id="quiz-back">回選練</button></section>';
  pkEl('more').onclick=()=>grammarBatch(grammarGroups());pkEl('quiz-back').onclick=grammarMenu;return
 }
 const {deck,start,miss}=run,end=Math.min(deck.length,start+10),total=end-start;
 ROOT.innerHTML=`<section class="grammar-menu"><h2>${esc(run.name)} · 本輪完成</h2><p>首次答對 ${total-miss.size} / ${total}</p>
 ${miss.size?'<button class="button" id="again">重練錯題</button>':''}
 <button class="button" id="more">${end===deck.length?'再練一輪':'下一組 · '+Math.min(10,deck.length-end)+' 題'}</button>
 <button class="button outline" id="quiz-back">回選練</button></section>`;
 if(run.resume)pkEl('more').textContent=run.resume.start+10<run.resume.deck.length?'接續下一組':'再練整組';
 if(miss.size)pkEl('again').onclick=()=>prepQuiz({...run,deck:shuffle([...miss]),start:0,miss:new Set(),resume:run.resume||run});
 pkEl('more').onclick=()=>{const source=run.resume||run;
  const next=source.start+10;
  prepQuiz({...source,start:next>=source.deck.length?0:next,miss:new Set()})
 };
 pkEl('quiz-back').onclick=grammarMenu
}
function prepQuiz(run,i=0){
 const {deck,start}=run,total=run.auto?deck.length:Math.min(deck.length-start,10);
 clearTimeout(advanceTimer);view='prep';
 const [key,other,en,zh,reason,gloss=prepChoices,forms]=deck[start+i],options=shuffle([key,...(Array.isArray(other)?other:other.split(' '))]);
 ROOT.innerHTML=`<section class="quiz-card gap-card"><div class="quiz-inline"><button id="quiz-back" class="button outline">← 返回</button><b>${i+1} / ${total}</b>${progressBarOnly(i,total)}</div>
 <div class="question-block"><div class="context-example"><div class="example-row"><span>${run.auto?run.batch[i].name:forms?'Verb forms':'Fill in the blank'}</span><button class="listen-btn" id="sound-sentence">🔊 Listen</button></div><p>${esc(en.replace('__','______'))}</p></div></div>
 <div class="options">${options.map(v=>`<button class="option" data-prep="${v}">${v}</button>`).join('')}</div><div id="answer-box" hidden></div></section>`;
 const p=pkEl('sound-sentence').closest('.context-example').querySelector('p');
 pkEl('sound-sentence').onclick=()=>speak(p.textContent.replace('______',' ... '));
 pkEl('quiz-back').onclick=grammarMenu;
 const buttons=[...ROOT.querySelectorAll('[data-prep]')];
 for(const b of buttons)b.onclick=()=>{
  b.disabled=true;
  if(b.dataset.prep!==key){run.miss.add(deck[start+i]);b.classList.add('wrong');return}
  b.classList.add('correct');
  if(run.auto){markRound('grammar',run.batch[i].id);persist()}
  p.textContent=en.replace('__',key);
  revealTranslation(p,zh);
  for(const x of buttons){x.disabled=true;const t=document.createElement('small');t.textContent=(!forms&&x===b&&({'使用工具用 with':'用','被動語態的動作者用 by':'由','從現在起多久後用 in':'…之後','be good at 擅長':'在…方面','wait for 等候':'等候的對象','listen to 聆聽':'聆聽的對象','be afraid of 害怕':'害怕的對象','be interested in 對…有興趣':'對','different from 與…不同':'與'})[reason])||gloss[x.dataset.prep];x.append(t)}
  const panel=pkEl('answer-box');panel.hidden=false;panel.className='answer-panel';
  if(forms){const line=document.createElement('strong');line.className='forms';line.textContent=forms;p.parentElement.append(line)}
  panel.innerHTML=`<span>${esc(reason)}</span><button class="button" id="quiz-next">${i+1<total?'下一題 →':'本輪成果'}</button>`;
  ROOT.querySelector('.progress-track>div').style.width=(i+1)/total*100+'%';
  pkEl('quiz-next').onclick=()=>i+1<total?prepQuiz(run,i+1):grammarResult(run)
 }
}
function revealTranslation(p,zh){
 const line=document.createElement('div');line.className='sentence-zh';line.textContent=zh;p.after(line)
}
function showSentence(template,word,hide=false){
 return template.replace('__',hide?'______':word).replace(/\.\.$/,'.').replace(/^[a-z]/,c=>c.toUpperCase())
}
// A shuffle seed and cursor replace the old list of remaining IDs in the cloud.
function clozeOrder(seed){
 const ids=Object.keys(CLOZE);
 let x=seed;
 for(let i=ids.length-1;i>0;i--){
  x=(Math.imul(x,1664525)+1013904223)>>>0;
  const j=Math.floor(x/4294967296*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]
 }
 return ids
}
// v5.5 saved the next position when a batch was opened, not when it was passed.
function roundState(key,state=S){
 const k=key+'Round';
 if(!state[k])state[k]={round:1,ids:key==='word'?[...gapHistory(state).done]:[]};
 return state[k]
}
function mergeRound(key,a,b){
 const x=roundState(key,a),y=roundState(key,b);
 return x.round===y.round?{round:x.round,ids:[...new Set([...x.ids,...y.ids])]}:x.round>y.round?x:y
}
function markRound(key,id){
 const h=roundState(key);if(!h.ids.includes(id))h.ids.push(id)
}
function batchFor(key,bank,size){
 const h=roundState(key),used=new Set(h.ids);
 let rest=bank.filter(q=>!used.has(q.id));
 if(!rest.length){h.round++;h.ids=[];rest=key==='word'?wordBank():bank}
 return rest.slice(0,size)
}
function grammarBank(groups){
 // Mixed verbs are the same three decks, offered only for manual practice.
 const seen=new Set(),bank=[];
 for(const [name,rows] of groups.slice(1)){
  for(const row of rows){
   const id=row[2]+'|'+row[0];
   if(!seen.has(id)){bank.push({name,id,row});seen.add(id)}
  }
 }
 return bank
}
function grammarBatch(groups){
 const batch=batchFor('grammar',grammarBank(groups),50);
 prepQuiz({auto:true,batch,deck:batch.map(q=>q.row),start:0,miss:new Set()})
}
function wordBank(){
 const seed=roundState('word').round+'|';
 return TOPICS.flatMap(name=>WORDS.filter(w=>groupOf(w)===name).map(w=>({name,id:w.id,rank:hashId(seed+w.id)})).sort((a,b)=>a.rank-b.rank))
}
function clozeMenu(){
 leaveGame();clearTimeout(advanceTimer);closeMobileMenu();view='prep';
 document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',b.dataset.practice==='cloze'));
 const h=roundState('word'),d=S.practiceSessions?.cloze;
 ROOT.innerHTML=`<section class="grammar-menu"><h2>單字克漏字 · 第 ${h.round} 輪</h2>
 ${progressBar(h.ids.length,WORDS.length)}
 <p>依主題自動換組，同一輪不重複。輪末只出剩餘題目。</p>
 ${d?.queue?.length&&!d.finished?'<button class="button" id="resume-gap">接續上次練習 · '+d.passed.length+' / '+d.goal+'</button>':''}
 <div style="display:flex;gap:10px"><button class="button secondary wide" id="ten-gap">10 題</button><button class="button wide" id="fifty-gap">50 題</button></div>
 <button class="button outline" id="grammar-gap">動詞三態／介系詞與片語 · 50 題或選練</button>
 <details><summary style="cursor:pointer;padding:12px">單一主題選練 · 可重複，不計入輪次</summary><div class="grammar-grid">${TOPICS.map((t,i)=>'<button class="option" data-topic-gap="'+i+'">'+t+'</button>').join('')}</div></details></section>`;
 if(pkEl('resume-gap'))pkEl('resume-gap').onclick=()=>startPractice('cloze');
 pkEl('ten-gap').onclick=()=>startPractice('cloze',false,10);
 pkEl('fifty-gap').onclick=()=>startPractice('cloze',false,50);
 pkEl('grammar-gap').onclick=grammarMenu;
 ROOT.querySelectorAll('[data-topic-gap]').forEach(b=>b.onclick=()=>startPractice('cloze',false,10,TOPICS[+b.dataset.topicGap]))
}
function gapHistory(state){
 if(state.gapHistory)return state.gapHistory;
 const prev=state.practiceSessions?.cloze;
 const h=state.gapHistory={done:[],errors:{}};
 if(prev&&CLOZE){
  const completed=Number.isInteger(prev.seed)&&Number.isInteger(prev.cursor)?
   clozeOrder(prev.seed).slice(0,Math.max(0,prev.cursor-prev.plan.length)):[];
  h.done=[...new Set([...completed,...(prev.passed||[])])].filter(id=>WORDS_BY_ID.has(id));
  for(const id of Object.keys(prev.fails||{}))if(WORDS_BY_ID.has(id))h.errors[id]=1
 }
 return h
}
function mergeGap(a,b){
 const x=gapHistory(a),y=gapHistory(b),errors={...x.errors};
 for(const [id,v] of Object.entries(y.errors)){
  const old=errors[id]||0;
  if(Math.abs(v)>Math.abs(old)||Math.abs(v)===Math.abs(old)&&v>old)errors[id]=v
 }
 return {done:[...new Set([...x.done,...y.done])],errors}
}
function gapDue(){
 const {errors}=gapHistory(S);
 return Object.keys(errors).filter(id=>errors[id]>0&&WORDS_BY_ID.has(id)).sort((a,b)=>errors[a]-errors[b])
}
function gapStats(){
 const h=roundState('word'),d=S.practiceSessions?.cloze;
 return (d?.topic?'選練 · '+d.topic:d?.onlyErrors?'錯題選練':'第 '+h.round+' 輪 · '+h.ids.length+' / '+WORDS.length)+'\n待複習 '+gapDue().length+' 題'
}
function gapAttempt(d,id,right){
 const h=gapHistory(S);
 // Keep a miss open until a later batch is answered correctly on the first try.
 const stamp=Math.max(Date.now(),Math.abs(h.errors[id]||0)+1);
 if(!right)h.errors[id]=stamp;
 else{
  if(!h.done.includes(id))h.done.push(id);
  if(h.errors[id]>0&&!d.fails[id])h.errors[id]=-stamp
 }
}
function nextCloze(size,topic,onlyErrors){
 const bank=wordBank();
 if(onlyErrors)return gapDue().slice(0,size);
 const batch=topic?shuffle(bank.filter(q=>q.name===topic)).slice(0,size):batchFor('word',bank,size);
 return batch.map(q=>q.id)
}
function startPractice(mode,onlyErrors=false,size=0,topic=null){leaveGame();
 clearTimeout(advanceTimer);

 if(!PRACTICE_MODES.includes(mode))return;

 if(!S.practiceSessions)S.practiceSessions={};
 currentPracticeMode=mode;
 const previous=S.practiceSessions[mode];
 if(mode==='cloze'){
  const h=roundState('word');
  if(previous?.queue?.length&&!previous.topic&&!previous.onlyErrors){
   const seen=new Set(h.ids);
   previous.queue=previous.queue.filter(id=>!seen.has(id));
   previous.goal=previous.passed.length+previous.queue.length
  }
 }
 // 每種題型各自保存，未完成直接接續；不出現切換確認視窗。
 const daily=mode==='c2e'&&sessionToday()?.finished;
 if(mode==='c2e'&&!daily){
  currentPracticeMode=null;showView('home');notify('先完成今天的英翻中，就能用同一組字練中翻英。');return
 }
 const useToday=daily;
 const compatible=mode!=='cloze'||previous?.queue?.every(id=>Object.prototype.hasOwnProperty.call(CLOZE,id));
 if(!size&&!onlyErrors&&previous&&!previous.finished&&previous.queue?.length&&compatible&&(!useToday||(previous.fromTask&&previous.day===today()&&previous.plan.length===sessionToday().plan.length&&previous.plan.every(id=>sessionToday().plan.includes(id))))){renderQuiz(true);return;}
 let plan;
 if(mode==='cloze'){
  size=size||10;
  plan=nextCloze(size,topic,onlyErrors);

 }else plan=shuffle([...sessionToday().plan]);
 if(!plan.length){notify('目前沒有可練習的單字。');return;}
 S.practiceSessions[mode]={...(mode==='cloze'?{size,topic,onlyErrors}:{}),fromTask:!!useToday,kind:'practice',mode,day:today(),goal:plan.length,plan:[...plan],queue:[...plan],passed:[],fails:{},startedAt:new Date().toISOString(),finished:false,finishedAt:null};
 persist();renderQuiz(true);
}
function finishExtra(d){if(!d.finished){d.finished=true;d.finishedAt=new Date().toISOString();persist();}}
function showExtraFinished(d){
 showView('extra-finished');if(d.kind==='practice')document.querySelectorAll('.nav-btn[data-practice]').forEach(b=>b.classList.toggle('active',b.dataset.practice===d.mode));
 const practice=d.kind==='practice',review=d.kind==='review';
 ROOT.innerHTML=`<section class="panel center success-panel"><div class="success-icon">${practice?'🎯':review?'🔁':'🚀'}</div><h1>${practice?'這輪練完了！':review?'複習完成！':'新字學完這一輪！'}</h1><p>這一輪練習了 <b>${d.passed.length}</b> 個詞目。</p>${d.mode==='cloze'?`<p class="gap-total">${gapStats()}</p>${progressBarOnly(roundState("word").ids.length,WORDS.length)}${gapDue().length?'<button id="gap-retry" class="button outline">重練錯題</button>':''}`:practice?'<p class="practice-note">考前加強練習，不影響 2,000 字學習進度。</p>':`<span class="pill good">${sessionToday()?.finished?'今日任務已完成':'加練不影響每日任務'}</span>`}<div class="actions" style="justify-content:center"><button id="extra-again" class="button">${practice?(d.mode==='cloze'?'下一組':'再練今天這組'):review?'再練一次':'繼續學新字'}</button><button class="button secondary" data-view="home">回首頁</button></div></section>`;
 if(pkEl('gap-retry'))pkEl('gap-retry').onclick=()=>startPractice('cloze',true);
 ROOT.querySelector('#extra-again').onclick=()=>practice?startPractice(d.mode,false,d.size||0,d.topic):startExtra(d.kind);
 ROOT.querySelector('[data-view="home"]').onclick=()=>showView('home');
}
function questionMode(w,day){
 if(day?.kind!=='practice')return 'e2c';
 return day.mode==='cloze'?'cloze':day.mode==='c2e'?'c2e':'e2c';
}
function shuffle(arr,random=Math.random){for(let i=arr.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;}
function sentenceFor(w,hide=false){
 return showSentence(intro[w.id]||CLOZE[w.id][1],w.word,hide)
}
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
function distractors(w,mode,random=Math.random){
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
  chosen.push(close[Math.floor(random()*close.length)].x)
 }
 if(pool.look.length)add(pool.look,'look');
 for(let i=0;i<3&&chosen.length<3;i++)add(pool.topic,'category');
 if(chosen.length<3)for(const x of WORDS){if(!conflicts(w,x)&&chosen.every(y=>!conflicts(x,y)))chosen.push(x);if(chosen.length===3)break}
 return chosen
}
// Score all three English alternatives by spelling, including swapped letters.
const nearCache=new Map();
function visualOptions(w){
 if(!nearCache.has(w.id)){
  const word=cleanWord(w),pair=twins.filter(p=>p.includes(word)).flat();
  const rank=[];
  for(const x of WORDS){
   if(conflicts(w,x))continue;
   const n=cleanWord(x),diff=Math.abs(n.length-word.length);
   if(diff>Math.max(3,Math.ceil(word.length*.55))&&!pair.includes(n))continue;
   const d=distance(word,n),len=Math.max(word.length,n.length);
   let common=0;
   for(let i=0;i<word.length-1;i++)if(n.includes(word.slice(i,i+2)))common++;
   const score=(pair.includes(n)?200:0)+100*(1-d/len)+22*common/Math.max(1,word.length-1)+(word[0]===n[0]?8:0)+(word.at(-1)===n.at(-1)?6:0)-diff*5;
   rank.push({x,score})
  }
  nearCache.set(w.id,rank.sort((a,b)=>b.score-a.score).slice(0,32))
 }
 const list=nearCache.get(w.id),chosen=[];
 while(chosen.length<3){
  const valid=list.filter(v=>chosen.every(y=>!conflicts(y,v.x)));
  if(!valid.length)break;
  const band=valid.filter(v=>v.score>=valid[0].score-4).slice(0,7);
  chosen.push(band[Math.floor(Math.random()*band.length)].x)
 }
 return chosen
}
const contrastWords={
 noun:'already almost always away abroad again recently nearly perhaps seldom soon suddenly usually very quite often quickly finally especially probably never yesterday really slowly together outside ever however instead now here actually ahead also sometimes twice anywhere altogether aloud hardly maybe',
 verb:'careful beautiful famous popular simple honest hungry smart delicious safe important easy busy heavy common healthy worried helpful possible strange expensive angry useful lazy sleepy afraid happy ready dangerous afraid difficult small tall wide serious special successful comfortable curious foolish generous humorous nervous personal peaceful wonderful selfish talkative',
 adjective:'between during beside until through since along into around within without against across above below toward from behind upon among before after',
 other:'umbrella milk angry doctor bedroom museum elephant airport triangle window hungry morning shirt guitar sandwich station afraid farmer island ticket hospital slowly already delicious suddenly garden library dinner train kitchen'
};
const buckets=Object.fromEntries(Object.entries(contrastWords).map(([key,str])=>[key,new Set(str.split(' '))]));
function clozeOptions(w,gap){
 if(gap[3])return gap[3].map(id=>WORDS_BY_ID.get(id));
 const s=gap[1],p=features(w).pos;
 const type=p.includes('n')||/\b(a|an|the|my|this|our|your|his|her|their|its) __(?:[?.!]| (?:is|was|has|can|will|of|with|in|on|under|at|from)\b)/i.test(s)?'noun':
  p.includes('v')||/\b(can|to|will|please|should|must|did|not) __/i.test(s)?'verb':
  p.includes('adj')||/的$/.test(cnMain(w))?'adjective':!p.length&&/^(The|A|An|My|Our|Your|His|Her) __ /i.test(s)?'noun':'other';
 const block=new Set(s.toLowerCase().match(/[a-z]+/g)||[]);
 const candidates=WORDS.filter(x=>{
  if(block.has(x.id)||conflicts(w,x))return false;
  // Mix in visually similar words of other grammatical classes.
  if(type==='noun'&&/^(adv|adj)\.$/.test(x.speech)&&/(ly|ous|ful|less|able|ish|ive)$/.test(x.id))return true;
  if(type==='verb'&&x.speech==='n.'&&/(tion|ity|ment|ness|er|or)$/.test(x.id))return true;
  return buckets[type].has(x.id)
 });
 const target=cleanWord(w);
 const rank=shuffle(candidates).map(x=>({x,d:distance(target,x.id)-Number(target[0]===x.id[0])})).sort((a,b)=>a.d-b.d);
 const out=[w];
 for(const {x} of rank){if(out.every(y=>!conflicts(x,y)))out.push(x);if(out.length===4)break}
 return out
}
function renderQuiz(isExtra=false){view=isExtra?'extra-quiz':'quiz';clearTimeout(advanceTimer);advanceTimer=null;document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',isExtra&&activeExtraSession()?.kind==='practice'?b.dataset.practice===activeExtraSession().mode:b.dataset.view==='home'));
 const d=isExtra?activeExtraSession():sessionToday();if(!d)return showView('home');if(d.queue.length===0){if(isExtra){finishExtra(d);showExtraFinished(d);}else{finishDay(d);showFinished(d);}return;}
 const id=d.queue[0],w=WORDS_BY_ID.get(id);if(!w){d.queue.shift();persist();return renderQuiz(isExtra);}
 activeWordId=id;activeMode=questionMode(w,d);answered=false;const mode=activeMode;
 const gap=mode==='cloze'?CLOZE[w.id]:null;const choices=shuffle(gap?clozeOptions(w,gap):[w,...(mode==='c2e'?visualOptions(w):distractors(w,mode))]);
 const question=gap?'':mode==='e2c'?w.word:w.chinese;
 const prior=profile(w);
 const familiar=prior?.stage>=2&&prior.lastSuccess!==today()&&!d.fails[w.id];
 currentExample=gap||familiar?CLOZE[w.id][1]:intro[w.id]||CLOZE[w.id][1];
 const example=showSentence(currentExample,w.word,mode!=='e2c');
 ROOT.innerHTML=`<section class="quiz-card ${gap?'gap-card':''}"><div class="quiz-inline"><button id="quiz-back" class="button outline">← 返回</button><b>${d.passed.length} / ${d.goal}</b>${progressBarOnly(d.passed.length,d.goal)}${gap?'<button class="listen-btn" id="prep">三態／介系詞</button>':''}</div>
 <div class="question-block"><div class="quiz-prompt">${mode==='e2c'?'英翻中':gap?'':'中翻英 · 選練'}</div>
 <div class="word-row"><div class="quiz-word ${question.length>9?"long-term":""}">${esc(question)}</div><button id="sound-btn" type="button" class="listen-btn" ${mode!=='e2c'?'hidden':''} aria-label="朗讀單字">🔊 聽單字</button></div>
 <div class="context-example"><div class="example-row"><span class="example-mark">例句</span><button id="sound-sentence" type="button" class="listen-btn" aria-label="朗讀情境例句">🔊 聽例句</button></div><p>${esc(example)}</p></div></div><div id="options" class="options">${choices.map(option=>`<button class="option" data-opt="${esc(option.id)}">${esc(mode==='e2c'?option.chinese:option.word)}</button>`).join('')}</div><div id="answer-box" hidden></div><div class="quiz-bottom"><button id="quiz-next" class="button" hidden>下一題 →</button></div></section>`;
 ROOT.querySelector('#quiz-back').onclick=()=>gap?clozeMenu():showView('home');ROOT.querySelector('#sound-btn').onclick=()=>speak(w.word);ROOT.querySelector('#sound-sentence').onclick=()=>speak(ROOT.querySelector('.context-example p').textContent.replace(/_{3,}/g,' ... '));
 if(gap){pkEl('prep').onclick=grammarMenu;ROOT.querySelector('.word-row').hidden=true;const stat=ROOT.querySelector('.example-mark');stat.id='gap-stats';stat.textContent=groupOf(w)+' · '+gapStats();ROOT.querySelector('#sound-sentence').textContent='🔊 Listen'}

 ROOT.querySelectorAll('[data-opt]').forEach(b=>b.addEventListener('click',()=>answer(b.dataset.opt)));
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
 const right=chosenId===w.id;
 const gap=activeMode==='cloze'?CLOZE[w.id]:null;
 if(gap&&!right){
  const btn=[...ROOT.querySelectorAll('[data-opt]')].find(b=>b.dataset.opt===chosenId);
  if(!btn||btn.disabled)return;
  btn.disabled=true;btn.classList.add('wrong');btn.setAttribute('aria-label',btn.textContent+' · Try again');
  gapAttempt(d,w.id,false);
  d.fails[w.id]=(d.fails[w.id]||0)+1;persist();return
 }
 if(gap){if(!d.topic&&!d.onlyErrors)markRound('word',w.id);gapAttempt(d,w.id,true)}
 answered=true;lastCorrect=right;if(!right)recordMiss(w.id);
 ROOT.querySelectorAll('[data-opt]').forEach(b=>{b.disabled=true;if(b.dataset.opt===w.id)b.classList.add('correct');if(b.dataset.opt===chosenId&&!right)b.classList.add('wrong');});
 if(right){const hadMistake=!!d.fails[w.id];if(d.kind!=='practice')updateLearning(w,true,hadMistake);d.passed.push(w.id);d.queue.shift();}
 else{if(d.kind!=='practice')updateLearning(w,false,false);d.fails[w.id]=(d.fails[w.id]||0)+1;d.queue.shift();d.queue.splice(Math.min(2,d.queue.length),0,w.id);}
 persist();
 const panel=ROOT.querySelector('#answer-box');panel.hidden=false;panel.className='answer-panel';
 const exampleLine=ROOT.querySelector('.context-example p');
 exampleLine.textContent=showSentence(currentExample,w.word);
 if(gap){
  revealTranslation(exampleLine,gap[2]);pkEl('gap-stats').textContent=groupOf(w)+' · '+gapStats();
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
function showFinished(d,studyDate=today()){const isToday=studyDate===today();showView('finished');ROOT.innerHTML=`<section class="panel center success-panel"><div class="receipt-card" id="receipt-card"><div class="receipt-symbol">✓</div><div class="receipt-kicker">升B衝A · 學習完成</div><h1>任務完成！</h1><div class="receipt-user">${esc(student?(student.seat==='00'?'TEST':classNames[student.seat]||student.seat+" 號"):S.settings.nickname||'學習者')}</div><div class="receipt-date">${formatDay(studyDate)} <span>台灣時間</span></div><div class="receipt-number">${d.passed.length}<small> / ${d.goal} 個</small></div><div class="receipt-bottom">🌟 每天累積一點點</div></div><p class="receipt-tip">📸 截圖完成卡，傳給老師</p><div class="sync-small" id="sync-indicator">${student?'雲端備份狀態：'+syncStatus:guest?'訪客 · 不存檔':'尚未登入 · 僅本機保存'}</div>${isToday?`<div class="invite"><strong>今天達標了！想用這 ${d.plan.length} 個字挑戰中翻英嗎？</strong><button class="button" id="daily-spell">練中翻英</button></div><div class="extra-actions"><button id="extra-review" class="extra-btn review">🔁 再練一次</button><button id="extra-preview" class="extra-btn preview" ${unseenCount()===0?'disabled':''}>🚀 繼續學新字</button></div>`:''}<div class="actions" style="justify-content:center"><button class="button secondary" data-view="${isToday?'home':'calendar'}">${isToday?'今天先到這裡':'回月曆'}</button></div></section>`;
 if(isToday){ROOT.querySelector('#daily-spell').onclick=()=>startPractice('c2e');ROOT.querySelector('#extra-review').onclick=()=>startExtra('review');ROOT.querySelector('#extra-preview').onclick=()=>startExtra('preview');}
 ROOT.querySelector('[data-view]').onclick=e=>showView(e.currentTarget.dataset.view);updateSyncTag();
}
const deadline=Date.parse(EXAM+'T00:00:00+08:00');
let clockFrame=0;
function renderCalendar(){
 clearTimeout(clockFrame);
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
 const pace=S.settings.goal===15?'彈性新字':'每日 '+S.settings.goal+' 新字';
 ROOT.innerHTML=`<section class="semester"><div class="timebox"><strong>會考倒數</strong><div id="digits" role="timer" aria-live="off" aria-label="倒數至台灣時間 2027 年 5 月 15 日零時"><b>000</b>天 <b>00</b>時 <b>00</b>分 <b>00</b>秒<b>0</b></div></div>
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
  const tenths=Math.ceil(left/100);
  const values=[Math.floor(tenths/864000),pad(Math.floor(tenths/36000)%24),pad(Math.floor(tenths/600)%60),pad(Math.floor(tenths/10)%60),tenths%10];
  values.forEach((v,i)=>{const str=String(v);if(digits[i].data!==str)digits[i].data=str});
  if(left)clockFrame=setTimeout(tickClock,(left%100)||100)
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
function bindGlobalUI(){document.querySelectorAll('.nav-btn[data-view],#account-shortcut,#library-shortcut').forEach(b=>{if(!b.dataset.bound){b.addEventListener('click',()=>showView(b.dataset.view));b.dataset.bound='1';}});document.querySelectorAll('.nav-btn[data-practice]').forEach(b=>{if(!b.dataset.bound){b.addEventListener('click',()=>b.dataset.practice==='cloze'?clozeMenu():startPractice(b.dataset.practice));b.dataset.bound='1';}});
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
 const demo=!secret&&new URLSearchParams(location.search).get('demo')==='1';
 if(!demo&&!secret){status.textContent='請使用完整的教師專用連結。';return}
 let roster={names:Object.fromEntries(seats.map(n=>[n,'同學 '+n]))};
 if(!demo)try{
  const buf=Uint8Array.from(atob('pPJDaWUGWrckcG6AVOPMu4iIqfdRxusFGOALgERHhQKFxkC4VLx6MpQsj0N4XrrrjVIIafyDoE2zo0cEelLqrY8fymLpWQyCXgM7mB+at0t7eYBwy9V0RE1CgZc7wDZgdEsfFOdThDSAIzDd7BwQRo6EJK8wvSCAyoBuKaQIAenrC0r0ZxB32zHVjumwMFpGgwOmOj7LnG5hUIb8WXil6G5u8CmqtldnJXzDv6IZpJGtS1Q1LYCgplGk+gDeM07HWWtKzoqT2z3rS4vuxKHZO3wWcllRfVPiLfDptLLOoA1G3YA4ezckpyMYGxU5hIiwJA3Cd6ZM761B2v19Ul8B1nyyZ/vPvOTXCQF0JfRek363F++4NRqG7GIdiMkqTIXhAbDzNopWMPOSNzOtZyI1HOMTsW1UcQQMKcib43i+7AqLRidSUxdFOLbXcWN2dRQLc1DMbDu+o60x85equE7l1WYQy+crSq2zC4xh1EQKFMloDDfrlzv8vHR9dyIlD3Eq4x8DKvuyBZ7wSmgvBWHPjPJpHbpx+IjJO1kAEJkhuqufJCW/IP5UHo9NuWaxHDBCc7IhbMgNGQseeTMkjW0AKnUSxGGgDtaXwaXU+S9SDNIJeG+NAiJM/es5PoWVHBPHmyC9T431ghmIH36fuqtR1zCwYsNUj5LvFKf5qg=='),ch=>ch.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret)),'AES-GCM',false,['decrypt']);
  roster=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},key,buf.slice(12))));
 }catch{status.textContent='教師連結不完整，請重新開啟。';return}
 const records=new Map(),failed=new Set();
 const words=new Map();
 const board=window.teacherBoard({seats,roster,records,failed,today,addDays,esc,words,demo});
 loadWordsData().then(list=>{for(const w of list)words.set(w.id,w);board.draw()}).catch(()=>{});
 if(demo)return;
 try{
  const f=await connect();
  f.onValue(f.ref('.info/connected'),s=>board.network(!!s.val()));
  for(const n of [...seats,'00']){
   const path='study/'+await studyKey(n,roster.id);
   const fail=()=>{records.delete(n);failed.add(n);board.draw()};
   f.onValue(f.ref(path),snap=>{
    try{
     const v=snap.val(),d=v===null?null:readCloud(v);
     if(d&&!Array.isArray(d.logins||[]))throw Error();
     records.set(n,d);failed.delete(n)
    }catch{return fail()}
    board.draw()
   },fail)
  }
 }catch{board.error()}
}

async function init(){if(location.pathname.endsWith('/teacher.html'))return startTeacher();bindGlobalUI();try{await prepareClass();WORDS=await loadWordsData();const andWord=WORDS.find(x=>x.id==="and");if(andWord?.chinese==="和；而且")andWord.chinese="和；以及；而且";if(WORDS.length!==2005||new Set(WORDS.map(x=>x.id)).size!==2005||WORDS.some(w=>!CLOZE?.[w.id]?.[2]))throw new Error('官方字庫數量或ID不一致');WORDS_BY_ID=new Map(WORDS.map(w=>[w.id,w]));S=loadLocal(localKey);updateSyncTag();const params=new URLSearchParams(location.search);showView(params.get('view')==='calendar'?'calendar':'home');if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
 }catch(e){ROOT.innerHTML='<section class="panel"><h2>暫時無法開啟練習（B01）</h2><p>請確認網路後重試，請勿清除網站資料。</p><button class="button" id="retry-load">重新載入</button></section>';pkEl('retry-load').onclick=()=>location.reload()}}
window.__VOCAB_TEST__={today,dateTaipei,addDays,diffDays,getWords:()=>WORDS,getState:()=>S,makePlan:startPlan,dateProjection,lightMetrics,groupOf,go:showView,mergeStates,installApp,startPractice,startExtra,questionMode};
init();
})();
