'use strict';
const C=window.DUET_CONFIG||{}, AP=document.querySelector('#app'), MR=document.querySelector('#modal-root');
const cloud=Boolean(C.supabaseUrl&&C.supabasePublishableKey), demoKey='duet-demo-v1';
const launchParams=new URLSearchParams(window.location?.search||'');
const widgetMode=launchParams.get('widget')==='tasks';
const initialView=launchParams.get('view')==='sharedtasks'?'sharedtasks':'home';
let widgetScope='today';
if(widgetMode)document.documentElement?.classList.add('widget-mode');
const names={wife:'아내',husband:'남편',...(C.names||{})};
let db=null, user=null, role='wife', records=[], view=widgetMode?'mytasks':initialView, selected=today(), month=selected.slice(0,7), ledgerMonth=month, txFilter='all', modal=null, toastTimer, syncTimer, ready=false, channel=null, syncLabel='연결 중', authRun=0, pullRun=0;
let recoveryMode=false,sessionRetryTimer=null,retryingSession=false;
function clearOldToken(){try{sessionStorage.removeItem('duet-google-tab-v1')}catch{}}
let taskStatuses={mytasks:'open',sharedtasks:'open'},dateStatus='wish',personalMode='tasks',workoutMonth=today().slice(0,7);
let workoutChartDate='',selectedTripId='',homeDay='',mealDay=today();
let realtimePullTimer=null;
function schedulePull(){if(realtimePullTimer!==null)return;realtimePullTimer=setTimeout(()=>{realtimePullTimer=null;staleSnapshots();void pull(true)},650)}
let quickTaskDrafts={mytasks:'',sharedtasks:''},quickTaskPending=new Set(),inlineTaskEdit=null,taskRefreshDeferred=false;
let quickEntryDrafts=new Map(),quickEntryPending=new Set(),tripDayPages=new Map(),directDeletePending=new Set();
function resetTaskInputs(){quickTaskDrafts={mytasks:'',sharedtasks:''};quickTaskPending=new Set();inlineTaskEdit=null;taskRefreshDeferred=false;quickEntryDrafts=new Map();quickEntryPending=new Set();tripDayPages=new Map();directDeletePending=new Set()}
function taskPageKey(){return view==='sharedtasks'?'sharedtasks':view==='mytasks'&&personalMode==='tasks'?'mytasks':null}
function taskInputFocused(){return Boolean(document.activeElement?.matches?.('[data-quick-task-input],[data-inline-task-input],[data-quick-entry-input]'))}
function backgroundRender(){if(modal)return;if(taskInputFocused()){taskRefreshDeferred=true;return}taskRefreshDeferred=false;render()}
const PATHS={home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 4h2"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18m-1 3h-5a2 2 0 0 0 0 4h5m-4-2h.01"/>',note:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5M3 7h2m-2 5h2m-2 5h2"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="m9.5 3-.7 2.2-2.4 1.4-2.3-.4-2 3.5 1.5 1.8v2.8l-1.5 1.8 2 3.5 2.3-.4 2.4 1.4.7 2.2h5l.7-2.2 2.4-1.4 2.3.4 2-3.5-1.5-1.8v-2.8l1.5-1.8-2-3.5-2.3.4-2.4-1.4-.7-2.2z" transform="translate(1 1) scale(.92)"/>',plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',edit:'<path d="m4 16 12-12 4 4L8 20H4zM14 6l4 4"/>',heart:'<path d="M20.8 8.6c0 5-8.8 10-8.8 10s-8.8-5-8.8-10a4.8 4.8 0 0 1 8.8-2.5 4.8 4.8 0 0 1 8.8 2.5z"/>',check:'<path d="m5 12 4 4 10-10"/>',tasklist:'<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="m7 9 1.5 1.5L11 8m-4 7 1.5 1.5L11 14m3-4.5h3m-3 6h3"/>',people:'<circle cx="9" cy="7" r="3"/><path d="M2.5 20v-2a6.5 6.5 0 0 1 13 0v2m.5-16a3 3 0 0 1 0 6m2 3.4a5.5 5.5 0 0 1 3.5 5.1V20"/>',pin:'<path d="m14 4 6 6-4 2-2 5-3-3-6 6m4-8-3-3 5-2z"/>',sync:'<path d="M20 7v5h-5M4 17v-5h5M5.5 8A7.5 7.5 0 0 1 19 7m-.5 9A7.5 7.5 0 0 1 5 17"/>'};
PATHS.trash='<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>';
PATHS.cake='<path d="M4 12h16v8H4zM4 16c2 1 3 1 4 0s3-1 4 0 3 1 4 0 3-1 4 0M8 12V8m4 4V6m4 6V8"/><path d="M8 5v.1M12 3v.1M16 5v.1"/>';
PATHS.window='<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18m-7 4h4v4h-4z"/>';
PATHS.travel='<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M9 8V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M8 8v12m8-12v12M7 20v1m10-1v1"/>';
const ico=(name,mini=false)=>'<span class="icon'+(mini?' mini-icon':'')+'"><svg viewBox="0 0 24 24" aria-hidden="true">'+(PATHS[name]||PATHS.heart)+'</svg></span>';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function dateKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function today(){return dateKey(new Date())}
function parse(d){return new Date(d+'T12:00:00')}
function plusDays(d,n){let v=parse(d);v.setDate(v.getDate()+n);return dateKey(v)}
function shiftMonth(m,n){let d=parse(m+'-01');d.setMonth(d.getMonth()+n);return dateKey(d).slice(0,7)}
function monthTitle(m){return Number(m.slice(0,4))+'년 '+Number(m.slice(5))+'월'}
function dateLabel(d){let v=parse(d);return (v.getMonth()+1)+'월 '+v.getDate()+'일 '+['일','월','화','수','목','금','토'][v.getDay()]+'요일'}
function money(n){return '₩'+Number(n||0).toLocaleString('ko-KR')}
function uid(){return crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2)}
function toast(s){let el=document.querySelector('#toast');el.textContent=s;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2800)}
function rkind(k){return records.filter(x=>x.kind===k)}
function rid(id){return records.find(x=>x.id===id)}
function isMine(r){return !cloud||r.created_by===user?.id}
function displayRole(r){return isMine(r)?'나':names[role==='wife'?'husband':'wife']}
function label(r){return r.visibility==='private'?'나만 보기':r.kind==='birthday'?'생일':r.kind==='event'?'공동':r.data.person==='self'?displayRole(r):'함께'}
function cls(r){return r.source==='birthday'?'birthday':r.visibility==='private'?'private':'shared'}
function homeScheduleDate(){return homeDay||today()}
function homeDateSet(date){homeDay=date===today()?'':date}
function moveHomeDate(step){homeDateSet(step===0?today():plusDays(homeScheduleDate(),step));render()}
function setTab(v){if(widgetMode)return;if(v==='calendar'&&view==='home'){selected=homeScheduleDate();month=selected.slice(0,7)}view=v;if(v==='home')homeDay='';if(v==='travel')selectedTripId='';if(v==='mytasks')personalMode='tasks';render();if(v==='mytasks')scheduleWarm(true);window.scrollTo(0,0)}
function demoLoad(){try{let saved=localStorage.getItem(demoKey);if(saved){records=JSON.parse(saved);return}}catch{}records=[];persistDemo()}
function persistDemo(){try{localStorage.setItem(demoKey,JSON.stringify(records))}catch(e){toast('이 브라우저에 저장 공간이 부족함')}}
// Query only records required for the active view. Imported event IDs and payloads stay unchanged.
// Keep scoped snapshots warm. Never bypass the verified Supabase membership check.
const cacheKey='duet-view-cache-v49:'+String(C.supabaseUrl||'');
const CACHE_TTL=12*60*60*1000, CACHE_LIMIT=20, CACHE_BUDGET=1800000, FRESH_MS=20000;
let activeScope='',loadedScope=false,inflight=null,lastPull=0,snapshots={};
let scopeRequests=new Map(),snapshotRevision=0,cacheWriteTimer=null,warmTimer=null,calendarWarmTimer=null,lastWarm=0;
function cancelCacheWork(){clearTimeout(cacheWriteTimer);cacheWriteTimer=null;clearTimeout(warmTimer);warmTimer=null;clearTimeout(calendarWarmTimer);calendarWarmTimer=null;scopeRequests.clear();snapshotRevision++;lastWarm=0}
function clearSnapshots(){cancelCacheWork();snapshots={};try{localStorage.removeItem(cacheKey)}catch{}}
function resetScopes(){cancelCacheWork();activeScope='';loadedScope=false;inflight=null;lastPull=0;snapshots={};pullRun++}
function restoreSnapshots(){
 snapshots={};try{let c=JSON.parse(localStorage.getItem(cacheKey)||'null');if(c?.owner===user?.id&&c.role===role&&c.scopes&&typeof c.scopes==='object')snapshots=c.scopes;else clearSnapshots()}catch{clearSnapshots()}
}
function persistSnapshotsSoon(){
 if(!user||cacheWriteTimer!==null)return;
 const owner=user.id,slot=role;
 cacheWriteTimer=setTimeout(()=>{
  cacheWriteTimer=null;if(!ready||user?.id!==owner||role!==slot)return;
  try{
   const keep=Object.entries(snapshots).filter(([,v])=>Date.now()-v.time<CACHE_TTL).sort((a,b)=>b[1].time-a[1].time).slice(0,CACHE_LIMIT);
   const disk={};let size=0;for(const [k,v] of keep){const n=JSON.stringify(v).length;if(size+n>CACHE_BUDGET)continue;disk[k]=v;size+=n}
   localStorage.setItem(cacheKey,JSON.stringify({owner,role:slot,scopes:disk}));
  }catch{}
 },120)
}
function remember(scope,rows){
 if(!user||!ready)return;
 snapshots[scope]={time:Date.now(),rows,stale:false};
 let keys=Object.keys(snapshots);if(keys.length>CACHE_LIMIT){keys.sort((a,b)=>snapshots[b].time-snapshots[a].time);for(let k of keys.slice(CACHE_LIMIT))delete snapshots[k]}
 persistSnapshotsSoon()
}
function visibleRecord(r){return r&&r.data&& (r.visibility==='shared'||(r.visibility==='private'&&r.created_by===user?.id))}
const monthRanges=new Map(),monthEnds=new Map();
function monthEnd(m){if(!monthEnds.has(m))monthEnds.set(m,plusDays(shiftMonth(m,1)+'-01',-1));return monthEnds.get(m)}
function gridRange(m){if(!monthRanges.has(m)){const start=plusDays(m+'-01',-parse(m+'-01').getDay());monthRanges.set(m,[start,plusDays(start,41)])}return monthRanges.get(m)}
// Small sliding window, not the entire calendar history. Each month receives its
// own exact and reusable cache (including the leading and trailing week cells).
function monthWindow(center,radius){return Array.from({length:radius*2+1},(_,i)=>shiftMonth(center,i-radius))}
function calendarWindowRange(months){return [gridRange(months[0])[0],gridRange(months.at(-1))[1]]}
function planForView(target=view,options={}){
 const memo=(mode,visibility='shared')=>'and(kind.eq.memo,visibility.eq.'+visibility+',data->>mode.eq.'+mode+')';
 const myTask=memo('task','private'), joint=memo('task'), birthday=memo('birthday'), anniversary='id.eq.duet-anniversary';
 const privateEvents='and(kind.eq.event,visibility.eq.private,or(data->>mode.is.null,data->>mode.not.in.(workout,mealplan)))';
 const oldMemo='and(kind.eq.memo,visibility.eq.shared,or(data->>mode.is.null,data->>mode.not.in.(task,datewish,anniversary,google_shared,trip,birthday)))';
 const ledger=m=>['and(kind.eq.transaction,visibility.eq.shared,data->>date.lte.'+monthEnd(m)+',or(data->>date.gte.'+m+'-01,data->>repeat.eq.true))','id.eq.budget-'+m];
 const calendar=(start,end)=>'and(kind.eq.event,visibility.eq.shared,data->>date.lte.'+end+',or(data->>date.gte.'+start+',data->>endDate.gte.'+start+',data->>repeat.in.(daily,weekly,monthly,yearly)))';
 let key=target,filters=[],calendarMonths=[];
 if(widgetMode){key='widget';filters=[myTask,privateEvents]}
 else if(target==='home'){let m=homeScheduleDate().slice(0,7),lm=today().slice(0,7);key='home:'+m+':'+lm;calendarMonths=monthWindow(m,1);filters=[myTask,joint,privateEvents,birthday,anniversary,calendar(...calendarWindowRange(calendarMonths)),...ledger(lm)]}
 else if(target==='calendar'){let m=options.month||month;key='calendar:'+m;calendarMonths=options.months||monthWindow(m,2);filters=[calendar(...calendarWindowRange(calendarMonths)),birthday]}
 else if(target==='ledger'){let m=options.month||ledgerMonth;key='ledger:'+m;filters=ledger(m)}
 else if(target==='mytasks'&&(options.mode||personalMode)==='meals'){let m=options.month||mealDay.slice(0,7);key='meals:'+m;filters=['and(kind.eq.event,visibility.eq.private,data->>mode.eq.mealplan,data->>mealDate.gte.'+m+'-01,data->>mealDate.lte.'+monthEnd(m)+')']}
 else if(target==='mytasks'&&(options.mode||personalMode)==='workouts'){key='workouts';filters=['and(kind.eq.event,visibility.eq.private,data->>mode.eq.workout)']}
 else if(target==='mytasks')filters=[myTask,privateEvents];
 else if(target==='sharedtasks')filters=[joint,oldMemo];
 else if(target==='legacy')filters=[oldMemo];
 else if(target==='dates')filters=[memo('datewish')];
 else if(target==='travel')filters=[memo('trip')];
 else if(target==='birthdays')filters=[birthday];
 else filters=[anniversary];
 return {key,filter:filters.join(','),calendarMonths};
}
// Match the same scope on the client when partitioning a home result or updating a known row.
function scopeContains(key,r){
 if(!visibleRecord(r))return false;
 const d=r.data,k=r.kind,shared=r.visibility==='shared',priv=r.visibility==='private';
 const [type,m,lm]=key.split(':');
 const mine=(k==='memo'&&d.mode==='task'&&priv)||(k==='event'&&priv&&!['workout','mealplan'].includes(d.mode));
 const joint=k==='memo'&&shared&&d.mode==='task';
 const birth=k==='memo'&&shared&&d.mode==='birthday';
 const ann=r.id==='duet-anniversary';
 const old=k==='memo'&&shared&&!['task','datewish','anniversary','google_shared','trip','birthday'].includes(d.mode);
 function ledgerMonthHas(v){return r.id==='budget-'+v||(k==='transaction'&&shared&&d.date&&d.date<=monthEnd(v)&&(d.date>=v+'-01'||String(d.repeat)==='true'))}
 function calendarMonthHas(v){const [start,end]=gridRange(v);return birth||(k==='event'&&shared&&d.date&&d.date<=end&&(d.date>=start||(d.endDate||'')>=start||['daily','weekly','monthly','yearly'].includes(d.repeat)))}
 if(type==='home')return mine||joint||ann||calendarMonthHas(m)||ledgerMonthHas(lm);
 if(type==='calendar')return calendarMonthHas(m);
 if(type==='ledger')return ledgerMonthHas(m);
 if(type==='widget'||type==='mytasks')return mine;
 if(type==='workouts')return k==='event'&&priv&&d.mode==='workout';
 if(type==='meals')return k==='event'&&priv&&d.mode==='mealplan'&&d.mealDate&&d.mealDate.slice(0,7)===m;
 if(type==='sharedtasks')return joint||old;
 if(type==='legacy')return old;
 if(type==='dates')return k==='memo'&&shared&&d.mode==='datewish';
 if(type==='travel')return k==='memo'&&shared&&d.mode==='trip';
 if(type==='birthdays')return birth;
 return type==='settings'&&ann;
}
function seedCalendar(plan,rows){
 for(const m of plan.calendarMonths||[]){
  const key='calendar:'+m,subset=rows.filter(r=>scopeContains(key,r));
  remember(key,subset);
  // If the user opened a month while its prefetch was already in progress,
  // paint it as soon as this shared query finishes.
  if(activeScope===key&&!loadedScope&&planForView().key===key){records=subset;loadedScope=true;lastPull=Date.now();syncLabel='공유 중';backgroundRender()}
 }
}
function seedHome(plan,rows){
 if(!plan.key.startsWith('home:'))return;
 const [,m,lm]=plan.key.split(':');
 // The home query includes the full six-week visible calendar grid.
 for(const key of ['mytasks','birthdays','settings','ledger:'+lm]){
  const subset=rows.filter(r=>scopeContains(key,r));remember(key,subset);
  if(activeScope===key&&!loadedScope&&planForView().key===key){records=subset;loadedScope=true;lastPull=Date.now();syncLabel='공유 중';backgroundRender()}
 }
}
function seedSharedTasksFromHome(rows){
 if(snapshots.sharedtasks)return;
 const joint=rows.filter(r=>scopeContains('sharedtasks',r));
 remember('sharedtasks',joint);snapshots.sharedtasks.stale=true;snapshots.sharedtasks.partial=true;
}
function activateScope(plan){
 if(activeScope===plan.key)return;
 activeScope=plan.key;loadedScope=false;inflight=null;pullRun++;lastPull=0;records=[];
 const cached=snapshots[plan.key];
 if(cached&&Array.isArray(cached.rows)&&Date.now()-cached.time<CACHE_TTL){
  records=cached.rows.filter(visibleRecord);loadedScope=true;lastPull=cached.stale?0:cached.time;
  syncLabel=!cached.stale&&Date.now()-cached.time<FRESH_MS?'공유 중':'최신 기록 확인 중';
 }else syncLabel='불러오는 중';
}
function queryScope(plan,force=false){
 const running=scopeRequests.get(plan.key);
 if(running&&!force&&running.revision===snapshotRevision)return running.promise;
 if(!force&&plan.key.startsWith('calendar:')){
  const m=plan.key.slice(9);
  for(const req of scopeRequests.values())if(req.revision===snapshotRevision&&req.calendarMonths.includes(m)){
   return req.promise.then(rows=>rows===null?null:(snapshots[plan.key]?.rows||null))
  }
 }
 const revision=snapshotRevision,owner=user?.id,auth=authRun;
 const valid=()=>ready&&user?.id===owner&&authRun===auth&&snapshotRevision===revision;
 const request={revision,promise:null,calendarMonths:plan.calendarMonths||[]};
 request.promise=(async()=>{
  let all=[],from=0;
  try{
   for(;;){
    const {data,error}=await db.from('duet_records').select('*').or(plan.filter).order('created_at',{ascending:true}).order('id',{ascending:true}).range(from,from+499);
    if(error)throw error;if(!valid()||scopeRequests.get(plan.key)!==request)return null;
    all.push(...data);if(data.length<500)break;from+=500;
   }
   if(!valid()||scopeRequests.get(plan.key)!==request)return null;
   const rows=all.filter(visibleRecord);
   const scoped=plan.calendarMonths.length?rows.filter(r=>scopeContains(plan.key,r)):rows;
   remember(plan.key,scoped);seedCalendar(plan,rows);seedHome(plan,scoped);
   if(plan.key.startsWith('home:'))seedSharedTasksFromHome(scoped);
   return scoped;
  }finally{if(scopeRequests.get(plan.key)===request)scopeRequests.delete(plan.key)}
 })();
 scopeRequests.set(plan.key,request);return request.promise
}
function scheduleWarm(force=false){
 if(!cloud||widgetMode||!ready||!user||document.hidden||warmTimer!==null||(!force&&Date.now()-lastWarm<60000))return;
 warmTimer=setTimeout(()=>{
  warmTimer=null;if(!ready||!user||document.hidden)return;lastWarm=Date.now();
  const next=[planForView('mytasks',{mode:'tasks'}),planForView('calendar'),planForView('ledger'),planForView('sharedtasks'),planForView('dates'),planForView('travel'),planForView('birthdays'),planForView('settings')];
  if(view==='mytasks')next.push(planForView('mytasks',{mode:'workouts'}),planForView('mytasks',{mode:'meals'}));
  // All queries use the same RLS permissions; limit to missing/old views, avoid duplicate requests.
  for(const plan of next){const cached=snapshots[plan.key];if(plan.key===activeScope||cached&&!cached.partial&&Date.now()-cached.time<5*60*1000)continue;void queryScope(plan).catch(()=>{})}
 },200)
}
function scheduleCalendarWarm(){
 if(!cloud||widgetMode||!ready||!user||document.hidden||view!=='calendar'||calendarWarmTimer!==null)return;
 calendarWarmTimer=setTimeout(()=>{
  calendarWarmTimer=null;if(!ready||!user||document.hidden||view!=='calendar')return;
  const missing=monthWindow(month,2).filter(m=>{
   const key='calendar:'+m,cached=snapshots[key];
   return !(cached&&Date.now()-cached.time<CACHE_TTL)&&![...scopeRequests.values()].some(r=>r.revision===snapshotRevision&&r.calendarMonths.includes(m))
  });
  if(missing.length)void queryScope(planForView('calendar',{month:missing[0],months:missing})).catch(()=>{});
 },100)
}
function pull(force=false){
 if(!db||!user||!ready)return Promise.resolve(false);
 const plan=planForView();
 if(activeScope!==plan.key)activateScope(plan);
 if(!force&&inflight?.key===plan.key)return inflight.promise;
 if(!force&&loadedScope&&lastPull&&Date.now()-lastPull<FRESH_MS){scheduleWarm();scheduleCalendarWarm();return Promise.resolve(true)}
 const p=++pullRun,u=user.id;
 const current=()=>p===pullRun&&ready&&user?.id===u&&activeScope===plan.key&&planForView().key===plan.key;
 const promise=(async()=>{
  try{
   const rows=await queryScope(plan,force);
   if(!current()||rows===null)return false;
   records=rows;loadedScope=true;lastPull=Date.now();syncLabel='공유 중';backgroundRender();scheduleWarm();scheduleCalendarWarm();return true;
  }catch(e){if(current()){syncLabel='동기화 오류';console.warn(e.message);backgroundRender()}return false}
  finally{if(inflight?.p===p)inflight=null}
 })();
 inflight={p,key:plan.key,promise};return promise;
}
function staleSnapshots(changed=[],removed=[]){
 // Keep the last good view instead of destroying every screen after a check or edit.
 // Correct affected snapshots immediately using server-returned records.
 snapshotRevision++;scopeRequests.clear();inflight=null;pullRun++;lastPull=0;
 const ids=new Set([...removed,...changed.map(r=>r.id)]);
 for(const [key,cached] of Object.entries(snapshots)){
  cached.stale=true;
  if(ids.size)cached.rows=cached.rows.filter(r=>!ids.has(r.id)).concat(changed.filter(r=>scopeContains(key,r))).sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))||String(a.id).localeCompare(String(b.id)));
 }
 persistSnapshotsSoon()
}
function afterMutation(changed=[],removed=[]){staleSnapshots(changed,removed);void pull(true)}
function refreshVisible(){if(ready&&cloud&&!document.hidden&&Date.now()-lastPull>FRESH_MS)void pull()}
function viewLoading(){
 let err=syncLabel==='동기화 오류';
 return '<section class="panel scope-loading" role="status"><span class="scope-spinner'+(err?' hidden':'')+'"></span><h2>'+ (err?'연결을 확인해 주세요':'불러오는 중…')+'</h2><p class="small">'+(err?'저장된 기록은 서버에 그대로 있습니다.':'필요한 기록을 불러오고 있어요.')+'</p>'+(err?'<button class="button secondary" data-act="refresh">다시 시도</button>':'')+'</section>';
}
async function saveRecord(r){if(!cloud){let i=records.findIndex(x=>x.id===r.id);if(i<0)records.push({...r,created_by:'demo',created_at:new Date().toISOString()});else records[i]={...records[i],...r};persistDemo();return}
if(!user||!ready)throw Error('로그인이 필요합니다.');
const savingOwner=user.id;let existing=records.find(x=>x.id===r.id), values={kind:r.kind,visibility:r.visibility||'shared',data:r.data};
let result;
if(existing)result=await db.from('duet_records').update(values).eq('id',r.id).select().single();
else result=await db.from('duet_records').insert({id:r.id,...values}).select().single();
if(result.error&&(r.kind==='budget'||r.id==='duet-anniversary')&&!existing&&result.error.code==='23505')result=await db.from('duet_records').update(values).eq('id',r.id).select().single();
if(result.error)throw result.error;if(!ready||user?.id!==savingOwner)return;let i=records.findIndex(x=>x.id===r.id);if(i<0)records.push(result.data);else records[i]=result.data;afterMutation([result.data])}
async function deleteRecord(r){if(!cloud){records=records.filter(x=>x.id!==r.id);persistDemo();return}if(!ready||!user)throw Error('로그인이 필요합니다.');const deletingOwner=user.id,deletingAuth=authRun;let {data,error}=await db.from('duet_records').delete().eq('id',r.id).select('id');if(error)throw error;if(!data?.length)throw Error('삭제할 권한이 없거나 이미 삭제된 항목입니다.');if(!ready||user?.id!==deletingOwner||authRun!==deletingAuth)return;records=records.filter(x=>x.id!==r.id);afterMutation([],[r.id])}
function script(url){return new Promise((resolve,reject)=>{let s=document.createElement('script');s.src=url;s.crossOrigin='anonymous';s.async=true;s.onload=resolve;s.onerror=()=>reject(Error('외부 서비스를 불러오지 못했습니다.'));document.head.appendChild(s)})}
function brand(){return '<div class="brand"><div class="brand-mark"><span class="icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4m8-4v4M4 10h16m-12 5 3 3 5-5"/></svg></span></div><div><strong>Work Scheduler</strong></div></div>'}
function authScreen(message=''){clearTimeout(sessionRetryTimer);sessionRetryTimer=null;AP.innerHTML='<div class="auth-wrap"><div class="panel auth-card">'+brand()+'<h1>로그인</h1><p class="small">등록된 계정으로 로그인해 주세요.</p><form id="auth-form"><div class="field"><label for="email">이메일</label><input id="email" name="email" type="email" autocomplete="username" required placeholder="name@example.com"></div><div class="field"><label for="password">비밀번호</label><input id="password" name="password" type="password" autocomplete="current-password" required></div><p class="error" id="auth-error">'+esc(message)+'</p><button class="button full" type="submit">로그인</button><button class="text-btn" style="display:block;margin:16px auto 0" type="button" id="forgot-password">비밀번호를 잊으셨나요?</button></form></div></div>';document.querySelector('#forgot-password').onclick=()=>forgotPassword(document.querySelector('#email').value);document.querySelector('#auth-form').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;try{const {data,error}=await db.auth.signInWithPassword({email:f.email.value.trim(),password:f.password.value});if(error)throw error;await applySession(data.session)}catch(e){const err=document.querySelector('#auth-error');if(err)err.textContent=e.message||'로그인 실패'}finally{b.disabled=false}}}
function forgotPassword(email=''){
 AP.innerHTML='<div class="auth-wrap"><div class="panel auth-card">'+brand()+'<h1>비밀번호 재설정</h1><p class="small">가입한 이메일로 비밀번호 재설정 링크를 보내드려요.</p><form id="forgot-form">'+field('이메일','email','email',email,'required autocomplete="email"')+'<p id="forgot-status" class="small" aria-live="polite"></p><button class="button full" type="submit">재설정 링크 보내기</button><button class="text-btn" style="display:block;margin:16px auto 0" id="forgot-back" type="button">로그인으로 돌아가기</button></form></div></div>';
 const f=AP.querySelector('#forgot-form'),status=AP.querySelector('#forgot-status'),b=f.querySelector('[type=submit]');AP.querySelector('#forgot-back').onclick=()=>authScreen();
 f.onsubmit=async e=>{e.preventDefault();b.disabled=true;status.className='small';status.textContent='보내는 중…';try{let {error}=await db.auth.resetPasswordForEmail(f.email.value.trim(),{redirectTo:new URL('./',window.location.href).href});if(error)throw error;status.textContent='등록된 이메일이라면 재설정 링크가 전송됩니다. 받은편지함과 스팸함을 확인해 주세요.'}catch(err){status.className='error';status.textContent='링크를 보내지 못했어요. Supabase 이메일 발송 설정을 확인하거나 잠시 뒤 다시 시도해 주세요.'}finally{b.disabled=false}};
}
function validatePasswords(password,confirm){if(password.length<8)throw Error('비밀번호는 8자 이상 입력해 주세요.');if(password!==confirm)throw Error('새 비밀번호가 일치하지 않아요.');}
function recoveryScreen(session){
 if(!session?.user){recoveryMode=false;authScreen('복구 링크가 만료되었어요. 새 링크를 요청해 주세요.');return}
 recoveryMode=true;clearTimeout(sessionRetryTimer);sessionRetryTimer=null;clearOldToken();clearSnapshots();resetScopes();ready=false;authRun++;clearInterval(syncTimer);clearTimeout(realtimePullTimer);realtimePullTimer=null;if(channel){db.removeChannel(channel);channel=null}records=[];user=null;modal=null;MR.innerHTML='';
 AP.innerHTML='<div class="auth-wrap"><div class="panel auth-card">'+brand()+'<h1>새 비밀번호 설정</h1><p class="small">'+esc(session.user.email||'')+'</p><form id="recovery-form">'+field('새 비밀번호','password','password','','required minlength="8" autocomplete="new-password"')+field('새 비밀번호 확인','confirmation','password','','required minlength="8" autocomplete="new-password"')+'<p class="error" id="recovery-error" aria-live="polite"></p><button class="button full" type="submit">비밀번호 저장</button></form></div></div>';
 let f=AP.querySelector('#recovery-form'),b=f.querySelector('[type=submit]'),err=AP.querySelector('#recovery-error');f.onsubmit=async e=>{e.preventDefault();b.disabled=true;err.textContent='';try{let password=f.password.value;validatePasswords(password,f.confirmation.value);let current=await db.auth.getSession();if(current.data.session?.user?.id!==session.user.id)throw Error('복구 세션이 변경되었어요. 새 링크를 요청해 주세요.');let result=await db.auth.updateUser({password});if(result.error)throw result.error;let signed=await db.auth.signOut();recoveryMode=false;if(signed.error){let fresh=await db.auth.getSession();await applySession(fresh.data.session);toast('비밀번호가 변경되었어요. 설정에서 로그아웃해 주세요.')}else{await applySession(null);authScreen('비밀번호가 변경되었어요. 새 비밀번호로 로그인해 주세요.')}}catch(e){err.textContent=e.message||'비밀번호를 변경하지 못했어요.'}finally{b.disabled=false}};
}
function changePassword(){
 if(!cloud||!ready||!user?.email)return;const account=user.id,email=user.email;
 modalShow('비밀번호 변경',field('현재 비밀번호','current','password','','required autocomplete="current-password"')+field('새 비밀번호','password','password','','required minlength="8" autocomplete="new-password"')+field('새 비밀번호 확인','confirmation','password','','required minlength="8" autocomplete="new-password"'),async fd=>{let password=String(fd.get('password'));validatePasswords(password,String(fd.get('confirmation')));let login=await db.auth.signInWithPassword({email,password:String(fd.get('current'))});if(login.error||login.data.user?.id!==account)throw Error('현재 비밀번호를 확인해 주세요.');let {error}=await db.auth.updateUser({password});if(error)throw error;});
}
// Transient network/member query errors do not destroy the saved login.
function sessionRetryScreen(){
 if(recoveryMode)return;
 clearTimeout(sessionRetryTimer);
 AP.innerHTML='<div class="auth-wrap"><div class="panel auth-card">'+brand()+'<h1>연결 확인 중</h1><p class="small">저장된 로그인 정보는 지우지 않았어요. 네트워크 연결을 확인하고 다시 시도합니다.</p><button class="button full" id="session-retry" style="margin-top:20px">다시 연결</button></div></div>';
 const button=AP.querySelector('#session-retry');if(button)button.onclick=()=>void retrySavedSession();
 sessionRetryTimer=setTimeout(()=>void retrySavedSession(),10000)
}
async function retrySavedSession(){
 if(!db||ready||recoveryMode||retryingSession)return;
 retryingSession=true;clearTimeout(sessionRetryTimer);sessionRetryTimer=null;
 const run=authRun;
 try{const {data,error}=await db.auth.getSession();if(run!==authRun||ready||recoveryMode)return;if(error){sessionRetryScreen();return}await applySession(data.session)}
 catch(e){if(run===authRun&&!ready&&!recoveryMode)sessionRetryScreen()}
 finally{retryingSession=false}
}
async function applySession(s){
 if(s?.user?.id===user?.id&&ready)return;
 clearTimeout(sessionRetryTimer);sessionRetryTimer=null;const run=++authRun;
 resetTaskInputs();selectedTripId='';homeDay='';clearOldToken();
 if(!s?.user||(user&&user.id!==s.user.id))clearSnapshots();
 ready=false;resetScopes();clearInterval(syncTimer);clearTimeout(realtimePullTimer);realtimePullTimer=null;
 if(channel){db.removeChannel(channel);channel=null}
 modal=null;MR.innerHTML='';records=[];user=s?.user||null;AP.innerHTML='<div class="loading"><h1>Work Scheduler</h1><p>연결 확인 중…</p></div>';
 if(!user){authScreen();return}
 let result;try{result=await db.from('duet_members').select('slot').eq('user_id',user.id).maybeSingle()}catch(e){result={error:e}}
 if(run!==authRun)return;
 const {data,error}=result||{};if(error){sessionRetryScreen();return}
 if(!data){clearSnapshots();await db.auth.signOut({scope:'local'});authScreen('허용된 계정이 아닙니다. 관리자에게 계정 등록을 요청하세요.');return}
 role=data.slot;taskStatuses={mytasks:'open',sharedtasks:'open'};personalMode='tasks';workoutMonth=today().slice(0,7);workoutChartDate='';mealDay=today();
 restoreSnapshots();ready=true;render();
 channel=db.channel('duet-changes').on('postgres_changes',{event:'*',schema:'public',table:'duet_records'},schedulePull).subscribe();
 syncTimer=setInterval(refreshVisible,60000);
}
async function init(){if(!cloud&&(C.supabaseUrl||C.supabasePublishableKey)){AP.innerHTML='<div class="auth-wrap"><div class="panel auth-card">'+brand()+'<h1>설정 확인</h1><p class="error">Supabase URL과 공개용 키를 모두 입력해 주세요.</p></div></div>';return}if(cloud){try{if(!/^https:\/\//.test(C.supabaseUrl)||String(C.supabasePublishableKey).startsWith('sb_secret_'))throw Error('설정값을 확인하세요. 공개용 키만 사용합니다.');await script('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js');const recoveryParams=new URLSearchParams(window.location.hash.slice(1)),recoveryToken=recoveryParams.get('type')==='recovery'?recoveryParams.get('access_token'):null;db=window.supabase.createClient(C.supabaseUrl,C.supabasePublishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});db.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY'){if(!recoveryMode)recoveryScreen(session);return}if(!recoveryMode&&(event==='SIGNED_OUT'||event==='SIGNED_IN'))setTimeout(()=>{if(!recoveryMode&&(session?.user?.id!==user?.id||!ready))void applySession(session)},0)});const {data,error:sessionError}=await db.auth.getSession();if(!recoveryMode){if(sessionError&&!recoveryToken)sessionRetryScreen();else if(recoveryToken&&data.session?.access_token===recoveryToken)recoveryScreen(data.session);else if(recoveryToken){authScreen('복구 링크가 만료되었어요. 새 링크를 요청해 주세요.')}else await applySession(data.session)}}catch(e){AP.innerHTML='<div class="auth-wrap"><div class="panel auth-card">'+brand()+'<h1>연결하지 못했어요</h1><p class="error">'+esc(e.message)+'</p><button class="button full" onclick="location.reload()">다시 시도</button></div></div>';return}}else{demoLoad();ready=true;render()}}
function matches(r,d){let x=r.data;if(!x.date||d<x.date)return false;let end=x.endDate||x.date;if(x.repeat==='none'||!x.repeat){if(x.time&&x.endTime==='00:00'&&end>x.date)end=plusDays(end,-1);return d<=end;}if(x.repeat==='daily')return true;if(x.repeat==='weekly')return parse(d).getDay()===parse(x.date).getDay();if(x.repeat==='monthly')return d.slice(8)===x.date.slice(8);if(x.repeat==='yearly')return d.slice(5)===x.date.slice(5);return false}
function taskRecords(){return rkind('memo').filter(r=>r.data.mode==='task'&&((r.data.assignee==='both'&&r.visibility==='shared')||(r.data.assignee===role&&r.visibility==='private'&&isMine(r))))}
function isWorkout(r){return r.kind==='event'&&r.data?.mode==='workout'}
function isOwnWorkout(r){return isWorkout(r)&&r.visibility==='private'&&r.data.assignee===role&&isMine(r)}
function workoutRecords(){return rkind('event').filter(isOwnWorkout)}
function isPrivateSchedule(r){return r.kind==='event'&&!isWorkout(r)&&!isMealPlan(r)&&r.visibility==='private'&&isMine(r)}
function recurringSchedule(r){return r.data.repeat&&r.data.repeat!=='none'}
function eventDone(r,d){if(!isPrivateSchedule(r))return false;return recurringSchedule(r)?(r.data.doneDates||[]).includes(d):!!r.data.done}
function completedEventData(r,d,checked){
 let data={...r.data};
 if(recurringSchedule(r)){let dates=new Set(data.doneDates||[]);if(checked)dates.add(d);else dates.delete(d);data.doneDates=[...dates].sort();}
 else {data.done=checked;data.completedOn=checked?(r.data.done&&r.data.completedOn||today()):'';}
 return data
}
function dateRecords(){return rkind('memo').filter(r=>r.data.mode==='datewish')}
function oldMemos(){return rkind('memo').filter(r=>!['task','datewish','anniversary','google_shared','trip','birthday'].includes(r.data.mode))}
function assigneeName(a){return a==='both'?'공동':a===role?'내 개인':names[a]||'개인'}
function taskDate(r,t=today()){
 let d=r.data,base=d.due||(r.created_at?dateKey(new Date(r.created_at)):t);
 if(r.visibility!=='private')return d.due||'';
 return d.done?(d.completedOn||base):(base<t?t:base);
}
function taskSort(a,b){return Number(a.data.done)-Number(b.data.done)||(taskDate(a)||'9999-99-99').localeCompare(taskDate(b)||'9999-99-99')||String(a.created_at).localeCompare(String(b.created_at))}
function taskDue(d){if(!d)return '날짜 없음';if(d===today())return '오늘';if(d<today())return dateLabel(d)+' · 지남';return dateLabel(d)}
function inlineTaskRecord(id,key=taskPageKey()){
 if(!key)return null;let r=rid(id);if(!r)return null;
 if(r.kind==='memo'&&taskRecords().some(x=>x.id===id)&&(key==='sharedtasks'?r.visibility==='shared':r.visibility==='private'))return r;
 if(key==='mytasks'&&isPrivateSchedule(r))return r;return null
}
function inlineTaskTitle(r){
 const e=inlineTaskEdit,key=taskPageKey();
 if(!key||(r.kind==='event'&&recurringSchedule(r)))return '<span class="name">'+esc(r.data.title)+'</span>';
 if(e&&e.id===r.id&&e.key===key&&e.role===role){
 return '<form class="inline-task-edit" data-inline-task-form="'+esc(r.id)+'"><input class="inline-task-input" type="text" data-inline-task-input="'+esc(r.id)+'" value="'+esc(e.text)+'" aria-label="할 일 제목 수정" maxlength="120" required '+(e.saving?'disabled':'')+'><button class="inline-task-save" type="submit" '+(e.saving?'disabled':'')+' aria-label="수정 저장">저장</button><button class="inline-task-cancel" type="button" data-inline-task-cancel '+(e.saving?'disabled':'')+' aria-label="수정 취소">취소</button></form>'
 }
 return '<span class="name inline-task-title" data-inline-task-title="'+esc(r.id)+'" tabindex="0" role="button" aria-label="'+esc(r.data.title)+' · 더블클릭 또는 Enter로 제목 수정" title="더블클릭하여 제목 수정">'+esc(r.data.title)+'</span>'
}
function quickTaskComposer(key){
 const busy=quickTaskPending.has(key);
 return '<form class="quick-task-form" data-quick-task-form="'+key+'"><span class="quick-task-plus" aria-hidden="true">'+ico('plus',true)+'</span><div class="quick-task-entry"><textarea data-quick-task-input="'+key+'" aria-label="오늘 할 일 빠른 입력" rows="1" maxlength="12100" placeholder="오늘 할 일 바로 입력…" '+(busy?'disabled':'')+'>'+esc(quickTaskDrafts[key])+'</textarea><span class="quick-task-help">Enter로 추가 · Shift+Enter로 줄바꿈</span></div><button class="button secondary quick-task-add" type="submit" '+(busy?'disabled':'')+'>'+(busy?'저장 중…':'추가')+'</button></form>'
}
function makeQuickTasks(text,key,date=today()){
 if(!['mytasks','sharedtasks'].includes(key))throw Error('할 일 메뉴에서 입력해 주세요.');
 const titles=String(text||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!titles.length)throw Error('할 일을 입력해 주세요.');
 if(titles.length>100)throw Error('한 번에 100개까지 추가할 수 있어요.');
 if(titles.some(t=>t.length>120))throw Error('할 일 하나는 120자 이내로 적어 주세요.');
 const shared=key==='sharedtasks';
 return titles.map(title=>({id:uid(),kind:'memo',visibility:shared?'shared':'private',data:{mode:'task',title,assignee:shared?'both':role,due:date,notes:'',done:false,...(shared?{}:{completedOn:''})}}));
}
function resizeQuickTask(el){if(!el?.style)return;el.style.height='auto';el.style.height=Math.min(Math.max(el.scrollHeight,36),180)+'px'}
function focusQuickTask(key){if(taskPageKey()!==key||modal)return;const el=AP.querySelector?.('[data-quick-task-input="'+key+'"]');if(el){resizeQuickTask(el);el.focus();el.setSelectionRange(el.value.length,el.value.length)}}
async function submitQuickTask(key,text){
 if(!ready||modal||taskPageKey()!==key||quickTaskPending.has(key))return;
 let rows;try{rows=makeQuickTasks(text,key)}catch(e){toast(e.message);return}
 const pending=quickTaskPending,drafts=quickTaskDrafts,owner=user?.id,slot=role;
 drafts[key]=text;pending.add(key);render();
 try{await saveMany(rows);if(quickTaskDrafts!==drafts||user?.id!==owner||role!==slot)return;drafts[key]='';if(taskStatuses[key]==='done')taskStatuses[key]='open';toast(rows.length===1?'할 일을 추가했어요':rows.length+'개의 할 일을 추가했어요')}
 catch(e){if(quickTaskDrafts===drafts&&user?.id===owner)toast(e?.message||'저장하지 못했어요. 다시 시도해 주세요.')}
 finally{pending.delete(key);if(quickTaskDrafts===drafts&&user?.id===owner&&role===slot&&taskPageKey()===key){render();focusQuickTask(key)}}
}
function beginInlineTask(id){
 let key=taskPageKey(),r=inlineTaskRecord(id,key);if(!r||modal)return;
 if(inlineTaskEdit?.saving)return;
 if(inlineTaskEdit&&inlineTaskEdit.id!==id&&inlineTaskEdit.text!==inlineTaskEdit.original){toast('수정 중인 할 일을 먼저 저장하거나 취소해 주세요.');return}
 inlineTaskEdit={id,key,role,text:String(r.data.title||''),original:String(r.data.title||''),saving:false};
 render();let el=AP.querySelector?.('[data-inline-task-input]');if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}
}
function cancelInlineTask(){if(inlineTaskEdit?.saving)return;inlineTaskEdit=null;render()}
async function saveInlineTask(id,text){
 const e=inlineTaskEdit;if(!e||e.id!==id||e.saving||e.role!==role||e.key!==taskPageKey()||modal)return;
 const title=String(text||'').trim(),r=inlineTaskRecord(id,e.key);if(!title||title.length>120){toast('할 일을 1~120자로 입력해 주세요.');return}
 if(!r){toast('이미 삭제된 할 일이에요.');cancelInlineTask();return}
 if(String(r.data.title||'')!==e.original){toast('다른 기기에서 제목이 변경됐어요. 다시 열어 수정해 주세요.');cancelInlineTask();return}
 if(title===e.original){cancelInlineTask();return}
 e.text=text;e.saving=true;render();
 try{await saveRecord({id:r.id,kind:r.kind,visibility:r.visibility,data:{...r.data,title}});if(inlineTaskEdit===e){inlineTaskEdit=null;toast('수정했어요')}}
 catch(err){if(inlineTaskEdit===e)toast(err?.message||'저장하지 못했어요. 다시 시도해 주세요.')}
 finally{e.saving=false;if(role===e.role&&taskPageKey()===e.key){render();if(inlineTaskEdit===e){let el=AP.querySelector?.('[data-inline-task-input]');el?.focus()}}}
}
function taskToggle(r,done,occurrence=null){let event=r.kind==='event',attrs=event?'data-event-check="'+esc(r.id)+'" data-occurrence="'+esc(occurrence)+'"':'data-task-check="'+esc(r.id)+'"';return '<label class="task-toggle '+(r.visibility==='shared'?'shared':'private')+'"><input type="checkbox" '+attrs+' '+(done?'checked':'')+' aria-label="'+esc(r.data.title)+' 완료"><span class="task-toggle-mark" aria-hidden="true"></span></label>'}
// Keep every delete action on the list, but check the actual record and
// account again at click time. Repeating records delete the whole series.
function directDeleteAllowed(r){
 if(!r||!r.data)return false;
 const d=r.data,shared=r.visibility==='shared',priv=r.visibility==='private'&&isMine(r);
 if(r.kind==='transaction')return shared;
 if(r.kind==='event'){
  if(isMealPlan(r))return ownMealPlan(r);
  if(isWorkout(r))return isOwnWorkout(r);
  return shared||isPrivateSchedule(r)
 }
 if(r.kind==='memo'){
  if(d.mode==='task')return shared&&d.assignee==='both'||priv&&d.assignee===role;
  if(d.mode==='birthday')return shared;
  return shared&&!['anniversary','google_shared','trip','datewish'].includes(d.mode)
 }
 return false
}
function directDeleteButton(r){
 const actual=r.kind==='birthday'?rid(r.id):r;
 if(!directDeleteAllowed(actual))return '';
 const title=String(actual.data.title||actual.data.category||'항목'),busy=directDeletePending.has(actual.id);
 return '<button type="button" class="icon-btn record-delete" data-action="delete-record" data-id="'+esc(actual.id)+'" aria-label="'+esc(title)+' 삭제" title="삭제" '+(busy?'disabled aria-busy="true"':'')+'>' +ico('trash',true)+'</button>'
}
function directDeleteMessage(r){
 const d=r.data,title=String(d.title||d.category||'이 항목');
 let extra=r.visibility==='shared'?' 두 사람의 기록에서 모두 삭제됩니다.':'';
 if(r.kind==='transaction'&&d.repeat)extra+=' 반복 거래 원본과 과거·미래 반복 내역이 모두 삭제됩니다.';
 if(r.kind==='event'&&recurringSchedule(r))extra+=' 반복 일정 전체와 모든 완료 기록이 삭제됩니다.';
 if(r.kind==='event'&&d.endDate&&d.date&&d.endDate>d.date&&!recurringSchedule(r))extra+=' 여러 날에 걸친 일정 전체가 삭제됩니다.';
 if(r.kind==='memo'&&d.mode==='birthday')extra+=' 캘린더의 매년 생일 일정도 사라집니다.';
 return '“'+title+'”을(를) 삭제할까요?'+extra
}
async function deleteRecordDirect(id){
 if(!ready||modal||directDeletePending.has(id)||inlineTaskEdit?.id===id&&inlineTaskEdit.saving)return;
 const r=rid(id);
 if(!directDeleteAllowed(r)){toast('삭제할 수 없는 항목이에요.');return}
 if(!confirm(directDeleteMessage(r)))return;
 const pending=directDeletePending,owner=user?.id,auth=authRun;
 const valid=()=>ready&&user?.id===owner&&authRun===auth&&directDeletePending===pending;
 pending.add(id);backgroundRender();
 try{
  await deleteRecord(r);
  if(valid()){if(inlineTaskEdit?.id===id)inlineTaskEdit=null;toast('삭제했어요.')}
 }catch(e){if(valid())toast(e?.message||'삭제하지 못했어요. 다시 시도해 주세요.')}
 finally{pending.delete(id);if(valid())backgroundRender()}
}
function taskRow(r,date=taskDate(r)){let d=r.data,meta=d.done?(date?dateLabel(date)+' · 완료':'완료'):taskDue(date);return '<div class="task-row '+(d.done?'done':'')+'"><div class="task-check">'+taskToggle(r,d.done)+'<div class="task-content">'+inlineTaskTitle(r)+'<span class="meta '+(date&&date<today()&&!d.done?'late':'')+'">'+esc(meta)+(d.notes?' · '+esc(d.notes.slice(0,58)):'')+'</span></div></div>'+'<span class="tag '+(d.assignee==='both'?'shared':'private')+'">'+esc(assigneeName(d.assignee))+'</span><button class="icon-btn" data-action="edit" data-id="'+esc(r.id)+'" aria-label="할 일 편집">'+ico('edit',true)+'</button>'+directDeleteButton(r)+'</div>'}
function anniversary(){return rid('duet-anniversary')?.data?.date||''}
function dayDiff(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000)}
function anniversaryStats(date,t=today()){if(!date)return null;let y=Number(t.slice(0,4));let n=y+date.slice(4);if(n<t)n=(y+1)+date.slice(4);return {days:dayDiff(date,t)+1,next:n,left:dayDiff(t,n)}}
function eventsOn(d){return rkind('event').filter(r=>r.visibility==='shared'&&!isWorkout(r)&&matches(r,d)).concat(birthdaysOn(d)).sort((a,b)=>(a.data.time||'').localeCompare(b.data.time||''))}
const cats=['식비','카페·간식','마트·생활','교통','쇼핑','주거·공과금','여행','문화·여가','의료','보험','구독','주유','미용','공부','경조사비','기타'];
const incCats=['급여','용돈','기타 수입'];
function monthTransactions(m){return rkind('transaction').flatMap(r=>{let d=r.data;if(d.date.slice(0,7)===m)return [{...r,occurrence:d.date}];if(d.repeat&&d.date.slice(0,7)<m){let max=parse(shiftMonth(m,1)+'-01');max.setDate(0);let dd=String(Math.min(Number(d.date.slice(8)),max.getDate())).padStart(2,'0');return [{...r,occurrence:m+'-'+dd,virtual:true}]}return []}).sort((a,b)=>b.occurrence.localeCompare(a.occurrence))}
function ledgerStats(m){let rows=monthTransactions(m),spent=rows.filter(r=>r.data.flow==='expense').reduce((a,r)=>a+Number(r.data.amount),0),income=rows.filter(r=>r.data.flow==='income').reduce((a,r)=>a+Number(r.data.amount),0),budget=Number(rid('budget-'+m)?.data.amount||0);return {rows,spent,income,budget}}
// Stable category colours: the home breakdown and ledger use the same palette.
const spendPalette=['#b96d72','#d4a073','#8ca48c','#7794ac','#ae88b1','#c7ad7d','#6d9d9d','#cf8f9e','#a9b8cc','#9c907f','#766da1','#dfaa52','#dc7eaa','#769a74','#597f73','#b4aaa3'];
function spendCategories(s){
 let totals=new Map();for(let r of s.rows){let d=r.data,n=Number(d.amount);if(d.flow!=='expense'||!Number.isFinite(n)||n<=0)continue;let c=String(d.category||'기타').trim()||'기타';totals.set(c,(totals.get(c)||0)+n)}
 let total=[...totals.values()].reduce((a,n)=>a+n,0);return [...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko')).map(([category,amount])=>({category,amount,percent:total?amount/total*100:0,color:spendPalette[cats.indexOf(category)]||spendPalette.at(-1)}));
}
function spendPct(n){return n>0&&n<0.1?'<0.1%':Number(n.toFixed(1))+'%'}
function homeSpending(s){
 let items=spendCategories(s);if(!items.length)return '<p class="small spending-empty">이번 달 기록한 지출이 없어요.</p>';
 return '<div class="home-spending"><div class="spending-bar" role="img" aria-label="'+esc('카테고리별 지출 비율: '+items.map(o=>o.category+' '+spendPct(o.percent)).join(', '))+'">'+items.map(o=>'<span class="spend-segment" style="flex-basis:'+o.percent+'%;background:'+o.color+'" title="'+esc(o.category+' '+money(o.amount)+' ('+spendPct(o.percent)+')')+'"></span>').join('')+'</div><ul class="spending-legend">'+items.map(o=>'<li class="spending-item"><span class="spend-swatch" style="background:'+o.color+'" aria-hidden="true"></span><span class="spend-detail"><span class="spend-category">'+esc(o.category)+'</span><span class="spend-value">'+esc(money(o.amount))+'</span></span><span class="spend-percent">'+esc(spendPct(o.percent))+'</span></li>').join('')+'</ul></div>';
}
function progress(s){return '<div class="progress"><span style="width:'+Math.min(100,s.budget?s.spent/s.budget*100:0)+'%"></span></div><div class="balance-line"><span>'+(s.budget?'예산 '+money(s.budget):'예산을 설정해 보세요')+'</span><span>'+(s.budget?(s.spent>s.budget?'초과 ':'남은 ')+money(Math.abs(s.budget-s.spent)):'')+'</span></div>'}
function empty(icon,txt){return '<div class="empty">'+ico(icon)+esc(txt)+'</div>'}
let tabs=[['home','홈','home'],['calendar','일정','calendar'],['ledger','가계부','wallet'],['mytasks','내 할 일','tasklist'],['sharedtasks','공동 할 일','people'],['dates','데이트','heart'],['travel','여행','travel'],['birthdays','생일','cake']];
function nav(mobile=false){return '<nav class="'+(mobile?'mobile-nav':'side-nav')+'" aria-label="메뉴">'+tabs.map(([v,t,i])=>'<button class="nav-btn '+(view===v?'active':'')+'" data-tab="'+v+'" '+(view===v?'aria-current="page"':'')+'>'+ico(i)+'<span>'+t+'</span></button>').join('')+'</nav>'}
function head(title,sub,add=''){return '<header class="top"><div><p>'+esc(sub)+'</p><h1>'+esc(title)+'</h1></div><div class="header-actions">'+(add?'<button class="button" data-act="'+add+'" aria-label="추가">'+ico('plus')+'<span>추가</span></button>':'')+'<button class="round-btn" data-tab="settings" aria-label="설정">'+(view==='settings'?ico('settings'):'<span class="avatar">'+esc(names[role]?.slice(0,2)||'나')+'</span>')+'</button></div></header>'}
function eventRow(r,d,chip=true){
 let privateEvent=isPrivateSchedule(r),done=eventDone(r,d);
 let content=(chip?'<div class="day-chip"><small>'+Number(d.slice(5,7))+'월</small><b>'+Number(d.slice(8))+'</b></div>':privateEvent?'':'<div class="tx-icon">'+ico('calendar',true)+'</div>')+'<div class="grow"><div class="name">'+esc(r.data.title)+'</div><div class="meta">'+esc(r.data.time||'종일')+(r.data.endTime?' ~ '+esc(r.data.endTime):'')+(r.data.repeat&&r.data.repeat!=='none'?' · 반복':'')+(r.data.location?' · '+esc(r.data.location):'')+(done?' · 완료':'')+'</div></div><span class="tag '+cls(r)+'">'+esc(label(r))+'</span>';
 if(!privateEvent)return '<div class="event-row record-list-row"><button type="button" class="record-main" data-action="edit" data-id="'+esc(r.id)+'">'+content+'</button>'+directDeleteButton(r)+'</div>';
 return '<div class="event-row schedule-check-row '+(done?'done':'')+'"><input type="checkbox" aria-label="'+esc(r.data.title)+' 완료" data-event-check="'+esc(r.id)+'" data-occurrence="'+esc(d)+'" '+(done?'checked':'')+'><button class="schedule-edit" data-action="edit" data-id="'+esc(r.id)+'">'+content+'</button>'+directDeleteButton(r)+'</div>';
}
function memoPreview(r){let d=r.data;return '<button class="event-row" data-action="edit" data-id="'+esc(r.id)+'"><div class="tx-icon">'+ico(d.mode==='check'?'check':'note',true)+'</div><div class="grow"><div class="name">'+esc(d.title)+'</div><div class="meta">'+esc(d.mode==='check'?(d.items||[]).filter(x=>x.done).length+'/'+(d.items||[]).length+' 완료':(d.text||'').slice(0,48))+'</div></div>'+(d.pin?'<span class="pin">'+ico('pin',true)+'</span>':'')+'</button>'}
function homePanelHead(title,tab,add,label,owner=null){
 const action=owner!==null?'data-add-owner="'+esc(owner)+'"':'data-act="'+esc(add)+'"';
 return '<div class="section-head home-panel-head"><h2>'+esc(title)+'</h2><div class="home-panel-actions"><button class="home-panel-add" type="button" '+action+' aria-label="'+esc(label)+'" title="'+esc(label)+'">'+ico('plus',true)+'<span>추가</span></button><button class="text-btn" data-tab="'+esc(tab)+'">'+(tab==='ledger'?'가계부 보기':'전체 보기')+' ›</button></div></div>'
}
function homeList(key,label,content){
 return '<div class="home-card-scroll" data-home-scroll="'+esc(role+':'+key)+'" role="region" aria-label="'+esc(label)+'" tabindex="0">'+content+'</div>';
}
function homeScheduleNav(d){
 const isToday=d===today();
 return '<div class="home-date-nav"><button type="button" class="arrow" data-act="home-event-prev" aria-label="전날 일정">‹</button><div class="home-date-label"><strong>'+esc((d.slice(0,4)!==today().slice(0,4)?d.slice(0,4)+'년 ':'')+dateLabel(d))+'</strong>'+(isToday?'<span class="home-today-label">오늘</span>':'<button type="button" class="text-btn home-today-btn" data-act="home-event-today">오늘로</button>')+'</div><button type="button" class="arrow" data-act="home-event-next" aria-label="다음 날 일정">›</button></div>';
}
function homeScheduleEmpty(){return '이날 등록된 일정이 없어요.'}
function home(){
 let t=today(),s=ledgerStats(t.slice(0,7)),day=homeScheduleDate(),up=eventsOn(day).filter(r=>!eventDone(r,day));
 let my=personalItems('open'),joint=taskRecords().filter(r=>r.visibility==='shared'&&!r.data.done).sort(taskSort),a=anniversaryStats(anniversary(),t);
 let hero=a?'<p>우리가 함께한 시간</p><h2 class="dday-title">D+'+a.days.toLocaleString('ko-KR')+'</h2><p>'+esc(anniversary().replaceAll('-','.'))+'부터 · 다음 기념일 '+(a.left===0?'오늘 ♥':'D-'+a.left)+'</p><button class="text-btn anniversary-action" data-act="anniversary">기념일 수정</button>':'<p>둘이서 채워가는 하루</p><h2>우리의 기념일</h2><button class="button secondary" data-act="anniversary">기념일 설정</button>';
 return head('Work Scheduler',dateLabel(t))+'<div class="hero"><div>'+hero+'</div><div class="hero-graphic" aria-hidden="true"><span>♡</span></div></div><div class="home-grid"><section class="panel">'+homePanelHead(Number(t.slice(5,7))+'월 함께 쓴 돈','ledger','add-tx','지출 기록 추가')+'<div class="big-money">'+money(s.spent)+'</div>'+homeSpending(s)+'<div class="home-budget">'+(s.budget?progress(s):'<div class="balance-line"><span>월 예산 미설정</span><button class="text-btn" data-act="home-budget">예산 설정</button></div>')+'</div></section><section class="panel">'+homePanelHead(day===t?'오늘 일정':'일정','calendar','add-event','공동 일정 추가')+homeScheduleNav(day)+homeList(day+':events','선택한 날짜의 일정 목록',up.length?up.map(r=>eventRow(r,day)).join(''):empty('calendar',homeScheduleEmpty(day)))+'</section><section class="panel">'+homePanelHead('내 할 일','mytasks','','내 할 일 추가',role)+homeList('personal','내 할 일 목록',my.length?my.map(personalRow).join(''):empty('check','남은 개인 할 일이 없어요.'))+'</section><section class="panel">'+homePanelHead('공동 할 일','sharedtasks','','공동 할 일 추가','both')+homeList('shared','공동 할 일 목록',joint.length?joint.map(r=>taskRow(r)).join(''):empty('check','남은 공동 할 일이 없어요.'))+'</section></div>';
}
function monthNav(m,kind){return '<div class="month-control"><button class="arrow" data-act="'+kind+'-prev" aria-label="이전 달">‹</button><strong>'+monthTitle(m)+'</strong><button class="arrow" data-act="'+kind+'-next" aria-label="다음 달">›</button></div>'}
function calendarSegments(days,lists,capacity=3){
 const total=days.length,segments=[],active=new Map();
 for(let i=0;i<total;i++){
  const next=new Map();
  for(const r of lists[i]){
   const single=!r.data.repeat||r.data.repeat==='none';
   const canJoin=single&&r.source!=='birthday';
   let seg=canJoin?active.get(r.id):null;
   if(seg&&seg.last===i-1){seg.last=i}
   else {seg={r,first:i,last:i};segments.push(seg)}
   if(canJoin)next.set(r.id,seg);
  }
  active.clear();for(const [key,value] of next)active.set(key,value);
 }
 // Long events take the upper lanes. No events are removed from the date detail.
 segments.sort((a,b)=>a.first-b.first||(b.last-b.first)-(a.last-a.first)||(a.r.data.time||'').localeCompare(b.r.data.time||'')||String(a.r.data.title).localeCompare(String(b.r.data.title)));
 const lanes=Array(capacity).fill(-1),overflow=Array(total).fill(0),visible=[];
 for(const seg of segments){
  let lane=lanes.findIndex(end=>end<seg.first);
  if(lane<0){for(let i=seg.first;i<=seg.last;i++)overflow[i]++;continue}
  lanes[lane]=seg.last;visible.push({...seg,lane});
 }
 return {visible,overflow};
}
function calendarWeek(days){
 const lists=days.map(eventsOn),{visible,overflow}=calendarSegments(days,lists,3);
 const cells=days.map((d,i)=>'<button type="button" style="grid-column:'+(i+1)+';grid-row:1 / 6" class="cell week-cell '+(d.slice(0,7)!==month?'other ':'')+(d===today()?'today ':'')+(d===selected?'selected':'')+'" data-date="'+d+'" aria-label="'+esc(dateLabel(d)+', 일정 '+lists[i].length+'개')+'"><span class="cell-num">'+Number(d.slice(8))+'</span></button>').join('');
 const bars=visible.map(({r,first,last,lane})=>{
  const once=!r.data.repeat||r.data.repeat==='none',left=once&&first===0&&matches(r,plusDays(days[first],-1)),right=once&&last===6&&matches(r,plusDays(days[last],1)),long=last>first||left||right;
  const cl=cls(r)+(long?' multi-day':'')+(left?' continues-left':'')+(right?' continues-right':'');
  const dateText=long?dateLabel(days[first])+' ~ '+dateLabel(days[last]):dateLabel(days[first]);
  return '<button type="button" class="week-event '+cl+'" style="grid-column:'+(first+1)+' / '+(last+2)+';grid-row:'+(lane+2)+'" data-action="edit" data-id="'+esc(r.id)+'" title="'+esc(r.data.title+' · '+dateText)+'" aria-label="'+esc(r.data.title+' '+dateText)+'">'+esc(r.data.title)+'</button>'
 }).join('');
 const more=overflow.map((count,i)=>count?'<button type="button" class="week-more" style="grid-column:'+(i+1)+';grid-row:5" data-date="'+days[i]+'" aria-label="'+esc(dateLabel(days[i])+' 일정 '+count+'개 더 보기')+'">+'+count+'</button>':'').join('');
 return '<div class="calendar-week">'+cells+bars+more+'</div>';
}
function calendarPending(){
 const [start]=gridRange(month),days=Array.from({length:42},(_,i)=>plusDays(start,i)),err=syncLabel==='동기화 오류';
 const weeks=Array.from({length:6},(_,w)=>'<div class="calendar-week">'+days.slice(w*7,w*7+7).map((d,i)=>'<button type="button" style="grid-column:'+(i+1)+';grid-row:1 / 6" class="cell week-cell '+(d.slice(0,7)!==month?'other ':'')+(d===today()?'today ':'')+(d===selected?'selected':'')+'" data-date="'+d+'" aria-label="'+esc(dateLabel(d))+'"><span class="cell-num">'+Number(d.slice(8))+'</span></button>').join('')+'</div>').join('');
 return head('일정','우리의 공동 캘린더')+'<section class="panel calendar-panel"><div class="calendar-head">'+monthNav(month,'cal')+'<button class="button secondary" data-act="today">오늘</button></div><div class="calendar calendar-spanning calendar-pending" aria-busy="'+(!err)+'"><div class="calendar-weekdays">'+['일','월','화','수','목','금','토'].map(x=>'<div class="weekday">'+x+'</div>').join('')+'</div>'+weeks+'<div class="calendar-pending-note" role="status">'+(err?'<span>일정을 가져오지 못했어요.</span><button class="text-btn" data-act="refresh">다시 시도</button>':'<span class="scope-spinner"></span><span>일정 불러오는 중…</span>')+'</div></div></section>'
}
function calendar(){
 let first=month+'-01',start=plusDays(first,-parse(first).getDay()),days=Array.from({length:42},(_,i)=>plusDays(start,i)),dayEvents=eventsOn(selected);
 return head('일정','우리의 공동 캘린더','add-event')+'<section class="panel calendar-panel"><div class="calendar-head">'+monthNav(month,'cal')+'<button class="button secondary" data-act="today">오늘</button></div><div class="calendar calendar-spanning"><div class="calendar-weekdays">'+['일','월','화','수','목','금','토'].map(x=>'<div class="weekday">'+x+'</div>').join('')+'</div>'+Array.from({length:6},(_,i)=>calendarWeek(days.slice(i*7,i*7+7))).join('')+'</div></section><section class="panel day-detail"><div class="section-head"><h2>'+dateLabel(selected)+'</h2><button class="text-btn" data-act="add-event">+ 공동 일정</button></div>'+(dayEvents.length?dayEvents.map(r=>eventRow(r,selected,false)).join(''):empty('calendar','이날 등록된 일정이 없어요.'))+'</section>'
}

// Korean lunisolar calendar (ICU dangi), not the Chinese calendar.
// Index astronomical lunar years once and reuse dates in calendar and birthday views.
let lunarFormatter=null;
try{
 const f=new Intl.DateTimeFormat('ko-KR-u-ca-dangi',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Seoul',numberingSystem:'latn'});
 if(f.resolvedOptions().calendar==='dangi')lunarFormatter=f;
}catch{}
const lunarDateCache=new Map(),lunarYearCache=new Map();
function koreanLunarParts(date){
 if(!lunarFormatter)return null;
 if(lunarDateCache.has(date))return lunarDateCache.get(date);
 let value=null;
 try{
  const parts=Object.fromEntries(lunarFormatter.formatToParts(new Date(date+'T12:00:00+09:00')).map(p=>[p.type,p.value]));
  const m=String(parts.month||'').match(/\d+/),month=m?Number(m[0]):0,day=Number(String(parts.day||'').match(/\d+/)?.[0]),year=Number(parts.relatedYear||parts.year);
  const leap=/윤|bis|leap/i.test(String(parts.month||''));
  if(Number.isFinite(year)&&month>=1&&month<=12&&day>=1&&day<=30)value={year,month,day,leap};
 }catch{}
 lunarDateCache.set(date,value);return value;
}
function koreanLunarYear(year){
 if(!lunarFormatter||!Number.isInteger(year)||year<1901||year>2099)return null;
 if(lunarYearCache.has(year))return lunarYearCache.get(year);
 const months=new Map();
 let date=year+'-01-01',end=(year+1)+'-03-15';
 while(date<=end){
  const p=koreanLunarParts(date);
  if(p?.year===year){
   const key=p.month+':'+Number(p.leap);if(!months.has(key))months.set(key,[]);
   months.get(key)[p.day-1]=date;
  }
  date=plusDays(date,1);
 }
 lunarYearCache.set(year,months);return months;
}
function solarBirthday(data,year){
 const m=Number(data.month),day=Number(data.day);
 if(!Number.isInteger(m)||!Number.isInteger(day)||m<1||m>12||day<1)return '';
 if(data.calendar==='lunar'){
  const months=koreanLunarYear(year);if(!months)return '';
  const dates=(data.leap&&months.get(m+':1'))||months.get(m+':0');
  return dates?.[Math.min(day,dates.length)-1]||'';
 }
 const last=new Date(year,m,0).getDate();
 return String(year).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(Math.min(day,last)).padStart(2,'0');
}
function birthdayRecords(){return rkind('memo').filter(r=>r.visibility==='shared'&&r.data.mode==='birthday')}
function birthdayDateLabel(data){return (data.calendar==='lunar'?'음력 ':'양력 ')+(data.calendar==='lunar'&&data.leap?'윤':'')+Number(data.month)+'월 '+Number(data.day)+'일'}
function birthdaysOn(date){
 const birthdays=birthdayRecords();
 if(!birthdays.length)return [];
 const lunar=birthdays.some(r=>r.data.calendar==='lunar')?koreanLunarParts(date):null;
 return birthdays.filter(r=>{
  const y=r.data.calendar==='lunar'?lunar?.year:Number(date.slice(0,4));
  return y&&solarBirthday(r.data,y)===date;
 }).map(r=>({id:r.id,kind:'birthday',source:'birthday',visibility:'shared',data:{title:r.data.title+' 생일',date,endDate:date,time:'',repeat:'none',location:birthdayDateLabel(r.data),notes:r.data.notes||''}}))
}
function nextBirthday(r,now=today()){
 const d=r.data,year=d.calendar==='lunar'?koreanLunarParts(now)?.year:Number(now.slice(0,4));
 if(!year)return '';
 for(let y=year;y<=year+2;y++){const date=solarBirthday(d,y);if(date&&date>=now)return date}
 return '';
}
function daysBetweenDates(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000)}
function birthdaysPage(){
 const now=today(),rows=birthdayRecords().map(r=>({r,next:nextBirthday(r,now)})).sort((a,b)=>(a.next||'9999').localeCompare(b.next||'9999')||a.r.data.title.localeCompare(b.r.data.title));
 return head('생일','양력 · 음력 생일 관리','add-birthday')+(!lunarFormatter?'<p class="error">이 브라우저는 한국 음력 달력 변환을 지원하지 않아요. 다른 최신 브라우저에서 음력 생일을 확인해 주세요.</p>':'')+'<section class="panel birthday-panel">'+(rows.length?rows.map(({r,next})=>{
  const d=r.data,dd=next?daysBetweenDates(now,next):null;
  return '<div class="birthday-row"><div class="birthday-icon">'+ico('cake')+'</div><div class="grow"><div class="name">'+esc(d.title)+'</div><div class="meta">'+esc(birthdayDateLabel(d))+(d.notes?' · '+esc(d.notes):'')+'</div></div><div class="birthday-next"><strong>'+esc(next?next.replaceAll('-','.'):'변환 불가')+'</strong><span class="birthday-dday">'+esc(dd===null?'':dd===0?'오늘':'D-'+dd)+'</span></div><button type="button" class="icon-btn" data-action="edit" data-id="'+esc(r.id)+'" aria-label="생일 편집">'+ico('edit',true)+'</button>'+directDeleteButton(r)+'</div>'
 }).join(''):empty('cake','등록된 생일이 없어요.'))+'</section>'
}
function birthdayEditor(r=null){
 const d=r?.data||{},mode=d.calendar||'solar',now=today(),m=d.month||Number(now.slice(5,7)),day=d.day||Number(now.slice(8));
 const months=Array.from({length:12},(_,i)=>[i+1,(i+1)+'월']),days=Array.from({length:31},(_,i)=>[i+1,(i+1)+'일']);
 const html=field('이름','title','text',d.title||'','required maxlength="80" placeholder="예: 어머니"')+select('달력 구분','calendar',[['solar','양력'],['lunar','음력']],mode)+'<div class="form-grid">'+select('월','month',months,m)+select('일','day',days,day)+'</div><div id="birthday-leap"'+(mode==='lunar'?'':' hidden')+'>'+checked('윤달 생일 (윤달이 없으면 평달)','leap',d.leap)+'</div>'+textarea('메모 (선택)','notes',d.notes||'')+'<p class="small" id="birthday-preview"></p><p class="small">매년 공동 캘린더에 표시됩니다. 해당 월에 입력한 날짜가 없으면 그달 마지막 날을 사용합니다.</p>';
 modalShow(r?'생일 편집':'생일 추가',html,async fd=>{
  const title=String(fd.get('title')||'').trim(),calendar=String(fd.get('calendar')),month=Number(fd.get('month')),day=Number(fd.get('day')),leap=calendar==='lunar'&&fd.has('leap');
  if(!title)throw Error('이름을 입력해 주세요.');
  if(!['solar','lunar'].includes(calendar)||!Number.isInteger(month)||month<1||month>12||!Number.isInteger(day)||day<1||day>(calendar==='lunar'?30:new Date(2024,month,0).getDate()))throw Error('생일의 월과 일을 확인해 주세요.');
  if(calendar==='lunar'&&!lunarFormatter)throw Error('이 브라우저에서는 음력 변환을 지원하지 않아요.');
  await saveRecord({id:r?.id||uid(),kind:'memo',visibility:'shared',data:{mode:'birthday',title,calendar,month,day,leap,notes:String(fd.get('notes')||'').trim()}});
 },r);
 const f=MR.querySelector('form'),cal=f.elements.namedItem('calendar'),monthEl=f.elements.namedItem('month'),dayEl=f.elements.namedItem('day'),leapEl=f.elements.namedItem('leap'),preview=MR.querySelector('#birthday-preview');
 function update(){
  const isLunar=cal.value==='lunar',max=isLunar?30:new Date(2024,Number(monthEl.value),0).getDate();
  MR.querySelector('#birthday-leap').hidden=!isLunar;leapEl.disabled=!isLunar;
  for(const o of dayEl.options)o.disabled=Number(o.value)>max;
  if(Number(dayEl.value)>max)dayEl.value=String(max);
  const next=nextBirthday({data:{calendar:cal.value,month:Number(monthEl.value),day:Number(dayEl.value),leap:isLunar&&leapEl.checked}});
  preview.textContent=next?'다가오는 생일: '+next.replaceAll('-','.'):'이 브라우저에서는 날짜를 변환할 수 없어요.';
 }
 for(const el of [cal,monthEl,dayEl,leapEl])el.addEventListener('change',update);
 update();
}


function txRow(r){let d=r.data,inc=d.flow==='income',title=String(d.title||'').trim(),meta=[title?d.category:'',!inc?d.method:'',d.repeat?'매월 반복':''].filter(Boolean).join(' · ');return '<div class="tx-row record-list-row"><button type="button" class="record-main" data-action="edit" data-id="'+esc(r.id)+'"><div class="tx-icon '+(inc?'income':'')+'">'+ico('wallet',true)+'</div><div class="grow"><div class="name">'+esc(title||d.category||'기타')+'</div>'+(meta?'<div class="meta">'+esc(meta)+'</div>':'')+'</div><div class="tx-amount '+(inc?'income':'expense')+'">'+(inc?'+':'−')+money(d.amount)+'</div></button>'+directDeleteButton(r)+'</div>'}
function ledger(){let s=ledgerStats(ledgerMonth),rows=s.rows.filter(r=>txFilter==='all'||r.data.flow===txFilter),group={},display='';for(let r of rows)(group[r.occurrence]||=[]).push(r);for(let d of Object.keys(group).sort().reverse())display+='<div class="group-label">'+dateLabel(d)+'</div>'+group[d].map(txRow).join('');let chart=spendCategories(s).map(o=>'<div class="cat-row"><span class="cat-name">'+esc(o.category)+'</span><div class="bar"><span style="width:'+o.percent+'%;background:'+o.color+'"></span></div><span class="cat-money">'+money(o.amount)+'</span></div>').join('');return head('가계부','공동 생활비','add-tx')+'<div class="ledger-top">'+monthNav(ledgerMonth,'ledger')+'<button class="button secondary" data-act="budget">예산 설정</button></div><div class="excel-actions"><button class="button secondary" data-act="excel-import">엑셀 붙여넣기</button><button class="button secondary" data-act="excel-export">엑셀로 복사</button></div><div class="summary-grid"><section class="panel"><p class="small">수입</p><div class="amount income">'+money(s.income)+'</div></section><section class="panel"><p class="small">지출</p><div class="amount expense">'+money(s.spent)+'</div></section><section class="panel" style="grid-column:1/-1"><div class="section-head"><h2>월간 예산</h2><span class="small">수입 − 지출 '+money(s.income-s.spent)+'</span></div>'+progress(s)+'</section></div><div class="ledger-grid"><section class="panel"><div class="section-head"><h2>지출 카테고리</h2></div>'+(chart||empty('wallet','지출을 기록하면 통계가 표시돼요.'))+'</section><section class="panel"><div class="section-head"><h2>거래 내역</h2><button class="text-btn" data-act="add-tx">+ 추가</button></div><div class="segments">'+[['all','전체'],['expense','지출'],['income','수입']].map(([v,t])=>'<button class="seg '+(txFilter===v?'active':'')+'" data-tx-filter="'+v+'">'+t+'</button>').join('')+'</div><div class="ledger-tx-scroll" data-ledger-key="'+esc(ledgerMonth+':'+txFilter)+'" role="region" aria-label="거래 내역 목록" tabindex="0">'+(display||empty('wallet','거래 내역이 없어요.'))+'</div></section></div>'}
function legacyNotes(){let rows=oldMemos().sort((a,b)=>Number(!!b.data.pin)-Number(!!a.data.pin)||String(b.created_at).localeCompare(String(a.created_at)));return head('기존 메모','이전 기록','add-memo')+'<div class="segments"><button class="seg" data-tab="sharedtasks">공동 할 일로 돌아가기</button></div>'+(rows.length?'<div class="notes-grid">'+rows.map(r=>{let d=r.data,body=d.mode==='check'?(d.items||[]).map((x,i)=>'<label class="memo-check"><input type="checkbox" data-check="'+esc(r.id)+'" data-index="'+i+'" '+(x.done?'checked':'')+'><span>'+esc(x.text)+'</span></label>').join(''):'<p class="memo-body">'+esc(d.text||'')+'</p>';return '<article class="panel memo"><div class="memo-header"><div class="memo-title">'+esc(d.title)+'</div>'+(d.pin?'<span class="pin">'+ico('pin',true)+'</span>':'')+'<button class="icon-btn" data-action="edit" data-id="'+esc(r.id)+'" aria-label="메모 편집">'+ico('edit',true)+'</button>'+directDeleteButton(r)+'</div>'+body+'<div class="memo-foot"><span>'+(d.mode==='check'?(d.items||[]).filter(x=>x.done).length+'/'+(d.items||[]).length+' 완료':'공유 메모')+'</span></div></article>'}).join('')+'</div>':'<section class="panel">'+empty('note','첫 공유 메모를 작성해 보세요.')+'<button class="button full" data-act="add-memo">메모 추가</button></section>')}
function taskGroupRows(rows){
 let groups={};for(let r of rows)(groups[taskDate(r)||'9999-99-99']||=[]).push(r);
 return Object.keys(groups).sort().map(d=>'<div class="task-date-group"><div class="group-label">'+esc(d==='9999-99-99'?'날짜 미지정':dateLabel(d)+(d===today()?' · 오늘':''))+'</div>'+groups[d].sort(taskSort).map(r=>taskRow(r)).join('')+'</div>').join('');
}
function personalItems(status='all',t=today()){
 let result=taskRecords().filter(r=>r.visibility==='private').map(r=>({r,d:taskDate(r,t),done:!!r.data.done}));
 for(let r of rkind('event').filter(isPrivateSchedule)){
  if(recurringSchedule(r)){// Preserve original dates for pre-existing repeating schedules.
   let dates=new Set((r.data.doneDates||[]).filter(d=>matches(r,d)));for(let i=-7;i<=30;i++){let d=plusDays(t,i);if(matches(r,d))dates.add(d)}
   for(let d of dates)result.push({r,d,occurrence:d,done:eventDone(r,d)});
  }else if(r.data.date){let done=!!r.data.done,d=done?(r.data.completedOn||r.data.date):r.data.date<t?t:r.data.date;result.push({r,d,occurrence:r.data.date,done})}
 }
 return result.filter(o=>status==='all'||(status==='done'?o.done:!o.done)).sort((a,b)=>a.d.localeCompare(b.d)||Number(a.done)-Number(b.done)||String(a.r.created_at).localeCompare(String(b.r.created_at)));
}
function personalRow(o){
 let {r,d,done,occurrence}=o;if(r.kind==='memo')return taskRow(r,d);
 return '<div class="task-row '+(done?'done':'')+'"><div class="task-check">'+taskToggle(r,done,occurrence)+'<div class="task-content">'+inlineTaskTitle(r)+'<span class="meta">'+esc(done?dateLabel(d)+' · 완료':taskDue(d))+(r.data.notes?' · '+esc(r.data.notes.slice(0,58)):'')+(recurringSchedule(r)?' · 기존 반복 일정':'')+'</span></div></div>'+'<span class="tag private">내 개인</span><button class="icon-btn" data-action="edit" data-id="'+esc(r.id)+'" aria-label="편집">'+ico('edit',true)+'</button>'+directDeleteButton(r)+'</div>'
}
function personalGroupRows(rows){let group={};for(let o of rows)(group[o.d]||=[]).push(o);return Object.keys(group).sort().map(d=>'<div class="task-date-group"><div class="group-label">'+esc(dateLabel(d)+(d===today()?' · 오늘':''))+'</div>'+group[d].map(personalRow).join('')+'</div>').join('')}
function personalTabs(){return '<div class="personal-tabs" aria-label="개인 관리 메뉴">'+[['tasks','할 일'],['workouts','운동 기록'],['meals','식단 계획']].map(([v,t])=>'<button class="personal-tab '+(personalMode===v?'active':'')+'" aria-pressed="'+(personalMode===v)+'" data-personal-mode="'+v+'">'+esc(t)+'</button>').join('')+'</div>'}
function workoutEntries(m){return workoutRecords().filter(r=>String(r.data.date||'').slice(0,7)===m).sort((a,b)=>String(b.data.date).localeCompare(String(a.data.date))||String(b.created_at||'').localeCompare(String(a.created_at||'')))}
function workoutStats(rows){return {days:new Set(rows.map(r=>r.data.date)).size,count:rows.length,minutes:rows.reduce((n,r)=>n+(Number(r.data.minutes)||0),0)}}
function workoutRow(r){let d=r.data;return '<div class="workout-row"><div class="workout-symbol">'+ico('check',true)+'</div><div class="workout-content"><strong>'+esc(d.title)+'</strong>'+(d.minutes?'<div class="workout-metrics"><span>'+esc(d.minutes)+'분</span></div>':'')+(d.notes?'<p class="workout-note">'+esc(d.notes)+'</p>':'')+'</div><button class="icon-btn" data-action="edit" data-id="'+esc(r.id)+'" aria-label="운동 기록 편집">'+ico('edit',true)+'</button>'+directDeleteButton(r)+'</div>'}
function workoutChartDays(rows,m){
 const last=Number(plusDays(shiftMonth(m,1)+'-01',-1).slice(8));
 const days=Array.from({length:last},(_,i)=>({date:m+'-'+String(i+1).padStart(2,'0'),minutes:0,exercises:0,rows:[],titles:new Set()})),lookup=new Map(days.map(day=>[day.date,day]));
 for(const r of rows){let d=r.data,day=lookup.get(d.date);if(!day)continue;day.rows.push(r);day.minutes+=Math.max(0,Number(d.minutes)||0);const title=String(d.title||'').trim().toLocaleLowerCase();if(title)day.titles.add(title)}
 return days.map(({titles,...day})=>({...day,exercises:titles.size}))
}
function workoutChartScale(values){const raw=Math.max(1,...values)/4,power=10**Math.floor(Math.log10(raw)),step=Math.max(1,([1,2,5,10].find(v=>v*power>=raw)||10)*power);return Math.ceil(step)*4}
function workoutChartSelected(days,now=today()){
 const existing=days.find(day=>day.date===workoutChartDate&&day.date<=now);
 if(existing)return existing;
 const latest=days.filter(day=>day.rows.length&&day.date<=now).at(-1);
 return latest||days.find(day=>day.date===now)||days.find(day=>day.date<=now)||null
}
function workoutGraph(rows,m){
 const days=workoutChartDays(rows,m),unit='분',limit=workoutChartScale(days.map(d=>d.minutes)),chosen=workoutChartSelected(days),max=Math.max(...days.map(d=>d.minutes)),now=today();
 let axes=[4,3,2,1,0].map(n=>'<span>'+esc(Math.round(limit*n/4).toLocaleString('ko-KR'))+'</span>').join('');
 let bars=days.map(d=>{const n=d.minutes,future=d.date>now,current=d.date===now,active=d.date===chosen?.date,recorded=d.rows.length>0;
 const label=dateLabel(d.date)+' · '+(future?'아직 지나지 않은 날':n.toLocaleString('ko-KR')+unit+(recorded?' · 운동 기록 있음':' · 운동 기록 없음'));
 return '<button type="button" class="workout-graph-day'+(active?' selected':'')+(current?' today':'')+(future?' future':'')+'" data-workout-day="'+d.date+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" aria-pressed="'+active+'" '+(future?'disabled':'')+'><span class="workout-graph-track"><span class="workout-graph-bar'+(recorded&&!n?' no-metric':'')+'" style="--bar-height:'+Math.min(100,n/limit*100)+'%"></span>'+(n>0?'<span class="workout-graph-value" style="--bar-height:'+Math.min(100,n/limit*100)+'%">'+esc(n.toLocaleString('ko-KR'))+'</span>':'')+'</span><span class="workout-graph-x">'+Number(d.date.slice(8))+'</span></button>'
 }).join('');
 let detail=chosen?'<div class="workout-graph-detail"><div class="section-head"><h3>'+esc(dateLabel(chosen.date))+'</h3><span class="small">'+chosen.exercises+'종목 · '+chosen.minutes+'분</span></div>'+(chosen.rows.length?chosen.rows.map(workoutRow).join(''):'<p class="small">이날 운동 기록이 없어요.</p>')+'</div>':'';
 return '<section class="panel workout-graph"><div class="workout-graph-head"><div><h2>일자별 운동 시간</h2><p class="small">'+monthTitle(m)+' · 단위: '+unit+'</p></div></div><div class="workout-graph-plot"><div class="workout-graph-axis" aria-hidden="true">'+axes+'</div><div class="workout-graph-scroll" data-month="'+m+'" tabindex="0" aria-label="일자별 막대 그래프, 좌우로 스크롤하여 날짜를 확인하세요"><div class="workout-graph-days" style="--workout-days:'+days.length+'">'+bars+'</div></div></div>'+(max===0?'<p class="small workout-graph-empty">'+(rows.length?'이달 운동 시간 입력 기록이 없어요.':'운동을 기록하면 여기에 그래프가 표시돼요.')+'</p>':'')+detail+'</section>'
}
function restoreWorkoutGraph(scrollBefore){
 const graph=AP.querySelector?.('.workout-graph-scroll');if(!graph?.dataset?.month)return;
 if(scrollBefore?.month===graph.dataset.month){graph.scrollLeft=scrollBefore.left;return}
 const selected=graph.querySelector?.('.workout-graph-day.selected');
 if(selected&&graph.clientWidth<graph.scrollWidth)graph.scrollLeft=Math.max(0,selected.offsetLeft-graph.clientWidth/2+selected.offsetWidth/2)
}
function workoutsPage(){let rows=workoutEntries(workoutMonth),s=workoutStats(rows),groups=new Map();for(let r of rows){let d=r.data.date;if(!groups.has(d))groups.set(d,[]);groups.get(d).push(r)}return head('운동 기록',names[role]+'의 운동 기록 · 나만 보기','add-workout')+personalTabs()+'<div class="workout-toolbar">'+monthNav(workoutMonth,'workout')+'<button class="button secondary" data-act="workout-current">이번 달</button></div><div class="workout-summary"><div class="panel"><p class="small">운동한 날</p><strong>'+s.days+'일</strong></div><div class="panel"><p class="small">운동 기록</p><strong>'+s.count+'건</strong></div><div class="panel"><p class="small">기록 시간</p><strong>'+s.minutes+'분</strong></div></div><div class="workout-days">'+(rows.length?[...groups].map(([d,items])=>'<section class="panel workout-day"><div class="section-head"><h2>'+esc(dateLabel(d)+(d===today()?' · 오늘':''))+'</h2><span class="small">'+items.length+'종목</span></div>'+items.map(workoutRow).join('')+'</section>').join(''):'<section class="panel">'+empty('check','이번 달 운동 기록이 없어요.')+'<button class="button full" data-act="add-workout">운동 기록 추가</button></section>')+'</div>'+workoutGraph(rows,workoutMonth)}
const mealTypes=[['breakfast','아침'],['lunch','점심'],['dinner','저녁'],['snack','간식']];
function isMealPlan(r){return r.kind==='event'&&r.data?.mode==='mealplan'}
function ownMealPlan(r){return isMealPlan(r)&&r.visibility==='private'&&isMine(r)&&r.data.assignee===role}
function mealRecords(){return rkind('event').filter(ownMealPlan)}
function mealDayLabel(d){return dateLabel(d)+(d===today()?' · 오늘':'')}
function mealDayNav(){
 return '<div class="meal-month-nav">'+monthNav(mealDay.slice(0,7),'meal')+'<div class="meal-month-actions"><input type="date" data-meal-day value="'+esc(mealDay)+'" aria-label="입력할 식단 날짜 선택"><button class="button secondary" data-act="meal-today">오늘</button></div></div>';
}
function jumpMealDate(date){
 if(!isDateKey(date))return;
 mealDay=date;render();
 // A date already in the displayed month can be selected without a modal.
 const panel=Array.from(AP.querySelectorAll?.('[data-meal-section]')||[]).find(x=>x.dataset.mealSection===date);
 panel?.scrollIntoView?.({block:'nearest',behavior:'auto'})
}
function mealShiftMonth(n){
 const m=shiftMonth(mealDay.slice(0,7),n),t=today();
 mealDay=m===t.slice(0,7)?t:m+'-01';render()
}
function mealPlanRow(r){
 const d=r.data;
 return '<div class="meal-row'+(d.done?' meal-done':'')+'"><input type="checkbox" class="meal-check" data-meal-check="'+esc(r.id)+'" aria-label="'+esc(d.title)+' 완료" '+(d.done?'checked':'')+'><div class="meal-row-content"><strong>'+esc(d.title)+'</strong>'+(d.notes?'<p>'+esc(d.notes)+'</p>':'')+'</div><button class="icon-btn" data-action="edit" data-id="'+esc(r.id)+'" aria-label="식단 편집">'+ico('edit',true)+'</button>'+directDeleteButton(r)+'</div>'
}
// Direct entry is scoped to the currently selected account, date and meal/trip.
function quickEntryContext(key){
 const [kind,a,b]=String(key||'').split(':');
 if(kind==='meal'&&view==='mytasks'&&personalMode==='meals'&&a===mealDay&&mealTypes.some(([k])=>k===b))return {kind,date:a,meal:b};
 if(kind==='trip'&&view==='travel'&&a===selectedTripId){const trip=getTrip(a);if(trip&&isDateKey(b)&&b>=trip.data.startDate&&b<=trip.data.endDate)return {kind,date:b,trip}}
 return null
}
function quickEntryBusy(key){
 if(quickEntryPending.has(key))return true;
 if(key.startsWith('trip:')){const prefix=key.split(':').slice(0,2).join(':')+':';return [...quickEntryPending].some(k=>k.startsWith(prefix))}
 return false
}
function quickEntryComposer(key,label,placeholder){
 const busy=quickEntryBusy(key);
 return '<form class="quick-entry-form" data-quick-entry-form="'+esc(key)+'"><div class="quick-entry-field"><textarea data-quick-entry-input="'+esc(key)+'" rows="1" maxlength="12000" enterkeyhint="send" aria-label="'+esc(label)+'" placeholder="'+esc(placeholder)+'" '+(busy?'disabled':'')+'>'+esc(quickEntryDrafts.get(key)||'')+'</textarea></div><button type="submit" class="button secondary quick-entry-add" '+(busy?'disabled':'')+'>'+(busy?'저장 중…':'추가')+'</button></form>'
}
function quickEntryLines(text,max){
 const lines=String(text||'').split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
 if(!lines.length)throw Error('내용을 입력해 주세요.');
 if(lines.length>100)throw Error('한 번에 100개까지 추가할 수 있어요.');
 if(lines.some(v=>v.length>max))throw Error('한 항목은 '+max+'자 이내로 입력해 주세요.');
 return lines
}
function quickTripItem(line,date,trip){
 let title=line,time='';
 const match=line.match(/^(\d{1,2}):(\d{2})\s+(.+)$/);
 if(match){time=match[1].padStart(2,'0')+':'+match[2];title=match[3]}
 return tripItemFields(new Map(Object.entries({date,time,title,location:'',notes:''})),trip)
}
function focusQuickEntry(key){
 if(!quickEntryContext(key)||modal)return;
 const el=Array.from(AP.querySelectorAll?.('[data-quick-entry-input]')||[]).find(e=>e.dataset.quickEntryInput===key);
 if(el&&!el.disabled){resizeQuickTask(el);el.focus();el.setSelectionRange(el.value.length,el.value.length)}
}
async function submitQuickEntry(key,text){
 const ctx=quickEntryContext(key);
 if(!ready||modal||!ctx||quickEntryBusy(key)||(cloud&&!loadedScope))return;
 let rows;
 try{
  if(ctx.kind==='meal')rows=quickEntryLines(text,1000).map(title=>({id:uid(),kind:'event',visibility:'private',data:{mode:'mealplan',assignee:role,mealDate:ctx.date,meal:ctx.meal,title,notes:'',done:false}}));
  else rows=quickEntryLines(text,126).map(line=>quickTripItem(line,ctx.date,ctx.trip));
 }catch(e){toast(e.message);return}
 const pending=quickEntryPending,drafts=quickEntryDrafts,owner=user?.id,slot=role,auth=authRun;
 const valid=()=>quickEntryDrafts===drafts&&user?.id===owner&&role===slot&&authRun===auth;
 drafts.set(key,text);pending.add(key);render();
 try{
  if(ctx.kind==='meal')await saveMany(rows);
  else await saveTrip({...ctx.trip.data,itinerary:[...tripItems(ctx.trip),...rows]},ctx.trip);
  if(valid()){drafts.delete(key);toast(rows.length===1?'추가했어요':rows.length+'개 추가했어요')}
 }catch(e){if(valid())toast(e?.message||'저장하지 못했어요. 다시 시도해 주세요.')}
 finally{
  pending.delete(key);
  if(valid()&&quickEntryContext(key)&&!modal){
   if(taskInputFocused()){taskRefreshDeferred=true}
   else{render();focusQuickEntry(key)}
  }
 }
}
function mealPlanPage(){
 const m=mealDay.slice(0,7),groups=new Map();
 for(const r of mealRecords()){
  const date=r.data.mealDate;if(!isDateKey(date)||date.slice(0,7)!==m)continue;
  if(!groups.has(date))groups.set(date,[]);
  groups.get(date).push(r)
 }
 // Keep all saved dates visible, plus the selected date even when empty.
 // Avoid 31 empty four-meal panels: a new date can be selected above.
 if(!groups.has(mealDay))groups.set(mealDay,[]);
 const dates=[...groups.keys()].sort((a,b)=>b.localeCompare(a));
 const sections=dates.map(date=>{
  const rows=groups.get(date),active=date===mealDay;
  const meals=mealTypes.map(([type,label])=>{
   const entries=rows.filter(r=>r.data.meal===type).sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
   return '<div class="meal-date-meal"><div class="meal-type-label">'+esc(label)+'</div><div class="meal-date-items">'+(entries.length?entries.map(mealPlanRow).join(''):(active?'':'<span class="meal-none">—</span>'))+(active?quickEntryComposer('meal:'+date+':'+type,label+' 식단 바로 입력',label+' 식단 입력…'):'')+'</div></div>'
  }).join('');
  return '<section class="panel meal-date-section'+(active?' meal-date-active':'')+'" data-meal-section="'+esc(date)+'"><div class="section-head meal-date-heading"><h2>'+esc(mealDayLabel(date))+'</h2>'+(active?'<span class="small meal-current-label">입력 중</span>':'<button type="button" class="text-btn" data-meal-select="'+esc(date)+'" aria-label="'+esc(dateLabel(date))+' 식단 입력">+ 입력</button>')+'</div><div class="meal-date-content">'+meals+'</div></section>'
 }).join('');
 return head('식단 계획','나만 보기','add-meal')+personalTabs()+mealDayNav()+'<p class="quick-entry-hint">Enter로 추가 · Shift+Enter로 여러 줄 입력</p><div class="meal-date-list">'+sections+'</div>'
}
function mealPlanEditor(r=null,meal='breakfast'){
 if(r&&!ownMealPlan(r)){toast('본인 식단만 편집할 수 있어요.');return}
 const d=r?.data||{};
 modalShow(r?'식단 편집':'식단 계획 추가',field('날짜','mealDate','date',d.mealDate||mealDay,'required')+select('끼니','meal',mealTypes,d.meal||meal)+textarea('식단','title',d.title||'','먹을 음식이나 메뉴')+textarea('메모 (선택)','notes',d.notes||'','준비할 것 등')+(r?checked('완료','done',d.done):''),async fd=>{
  const date=String(fd.get('mealDate')||''),type=String(fd.get('meal')||''),title=String(fd.get('title')||'').trim(),notes=String(fd.get('notes')||'').trim();
  if(!isDateKey(date))throw Error('날짜를 확인해 주세요.');
  if(!mealTypes.some(([k])=>k===type))throw Error('끼니를 선택해 주세요.');
  if(!title||title.length>1000)throw Error('식단을 1~1,000자 이내로 입력해 주세요.');
  if(notes.length>2000)throw Error('메모는 2,000자 이내로 입력해 주세요.');
  // Use mealDate (not event.date) so previously installed task widgets never
  // interpret this private meal record as an unfinished personal schedule.
  await saveRecord({id:r?.id||uid(),kind:'event',visibility:'private',data:{mode:'mealplan',assignee:role,mealDate:date,meal:type,title,notes,done:fd.has('done')}});
  view='mytasks';personalMode='meals';mealDay=date;
 },r)
}

function tasksPage(shared=false){
 if(!shared&&personalMode==='workouts')return workoutsPage();
 if(!shared&&personalMode==='meals')return mealPlanPage();
 let owner=shared?'both':role,key=shared?'sharedtasks':'mytasks',status=taskStatuses[key],title=shared?'공동 할 일':'내 할 일';
 let all=shared?taskRecords().filter(r=>r.data.assignee==='both'&&r.visibility==='shared').sort(taskSort):personalItems();
 let doneOf=o=>shared?!!o.data.done:o.done,open=all.filter(o=>!doneOf(o)).length,done=all.length-open,shown=all.filter(o=>status==='all'||(status==='done'?doneOf(o):!doneOf(o)));
 return head(title,open+'개 남음 · '+done+'개 완료','add-task')+(shared?'':personalTabs())+'<div class="task-page-controls"><div class="segments">'+[['open','미완료'],['done','완료'],['all','모두']].map(([v,t])=>'<button class="seg '+(status===v?'active':'')+'" data-task-status="'+v+'">'+t+'</button>').join('')+'</div><div class="task-page-tools">'+(shared?'':'<button class="text-btn task-widget-open" data-act="widget-open" title="작은 창 열기">'+ico('window',true)+' 위젯</button>')+'<span class="tag '+(shared?'shared':'private')+'">'+(shared?'둘 다 보기':'나만 보기')+'</span></div></div><section class="panel task-panel '+owner+'">'+quickTaskComposer(key)+(shown.length?(shared?taskGroupRows(shown):personalGroupRows(shown)):empty('check',status==='done'?'완료한 할 일이 없어요.':'아직 남은 할 일이 없어요.'))+'</section>'+(shared&&(oldMemos().length||snapshots.sharedtasks?.partial)?'<button class="text-btn" style="margin-top:12px" data-tab="legacy">기존 메모 보기 ›</button>':'');
}
const dateDeletePending=new Set();
async function deleteDateWish(id){
 if(view!=='dates'||!ready||dateDeletePending.has(id))return;
 const r=dateRecords().find(o=>o.id===id&&o.visibility==='shared');if(!r){toast('삭제할 장소가 없어요.');return}
 if(!confirm('“'+String(r.data.title||'이 장소')+'”을(를) 데이트 목록에서 삭제할까요? 두 사람의 목록에서 모두 삭제됩니다.'))return;
 dateDeletePending.add(id);render();
 try{await deleteRecord(r);toast('장소를 삭제했어요.')}
 catch(e){toast(e?.message||'삭제하지 못했어요. 다시 시도해 주세요.')}
 finally{dateDeletePending.delete(id);if(view==='dates')render()}
}
function dates(){
 let rs=dateRecords().filter(r=>dateStatus==='all'||(dateStatus==='visited'?r.data.visited:!r.data.visited)).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 return head('데이트','함께 가고 싶은 곳')+'<div class="date-toolbar"><div class="segments">'+[['wish','가고 싶은 곳'],['visited','다녀온 곳'],['all','전체']].map(([v,t])=>'<button data-date-status="'+v+'" class="seg '+(dateStatus===v?'active':'')+'">'+t+'</button>').join('')+'</div><button class="button date-add" type="button" data-act="add-datewish">'+ico('plus',true)+' 장소 추가</button></div>'+(rs.length?'<section class="panel date-list"><div class="date-list-head"><span>분류</span><span>장소</span><span>주소</span><span>메모</span><span>방문</span><span>관리</span></div>'+rs.map(r=>{let d=r.data,pending=dateDeletePending.has(r.id);return '<div class="date-list-row '+(d.visited?'visited':'')+'"><div class="date-cat"><span class="tag shared">'+esc(d.category||'기타')+'</span></div><div class="date-place">'+esc(d.title)+(d.url&&/^https?:\/\//i.test(d.url)?'<a class="date-link" href="'+esc(d.url)+'" target="_blank" rel="noopener noreferrer"> 링크 ↗</a>':'')+'</div><div class="date-address">'+esc(d.location||'—')+'</div><div class="date-notes">'+esc(d.notes||'—')+'</div><label class="date-visit"><input type="checkbox" data-date-check="'+esc(r.id)+'" '+(d.visited?'checked':'')+' aria-label="'+esc(d.title)+' 방문 완료"></label><div class="date-actions"><button class="icon-btn date-edit" type="button" data-action="edit" data-id="'+esc(r.id)+'" aria-label="'+esc(d.title)+' 편집" '+(pending?'disabled':'')+'>'+ico('edit',true)+'</button><button class="icon-btn record-delete date-delete" type="button" data-action="delete-date" data-id="'+esc(r.id)+'" aria-label="'+esc(d.title)+' 삭제" '+(pending?'disabled aria-busy="true"':'')+' title="삭제">'+ico('trash',true)+'</button></div></div>'}).join('')+'</section>':'<section class="panel">'+empty('heart',dateStatus==='visited'?'아직 다녀온 곳이 없어요.':'함께 가고 싶은 장소를 기록해 보세요.')+'</section>');
}
function settings(){return head('설정','Work Scheduler · v4.9.9')+'<section class="panel settings-block"><div class="section-head"><h2>위젯</h2></div><div class="setting-row"><div><p>PC · 내 할 일</p><small>작은 창에서 바로 확인하고 체크하기</small></div><button class="button secondary" data-act="widget-open">열기</button></div><div class="setting-row"><div><p>iPhone · 홈 화면 위젯</p><small>Scriptable 앱에서 전용 스크립트를 실행하세요.</small></div><button class="button secondary" data-act="widget-ios">설치 안내</button></div><div class="setting-row"><div><p>iPhone · 공동 할 일 알림</p><small>알림 스크립트와 단축어 자동화 설정 후 전날 저녁 및 당일 아침에 알림을 받을 수 있어요.</small></div></div></section>'+'<section class="panel settings-block"><div class="section-head"><h2>우리의 기념일</h2></div><div class="setting-row"><div><p>'+esc(anniversary()||'기념일 미설정')+'</p><small>두 사람이 사귀기 시작한 날</small></div><button class="button secondary" data-act="anniversary">설정</button></div></section><section class="panel settings-block"><div class="section-head"><h2>계정</h2></div><div class="setting-row"><div><p>'+esc(names[role])+'</p><small>'+esc(cloud?user?.email:'미리보기 · 이 기기에만 저장')+'</small></div>'+(cloud?'<button class="button secondary" data-act="logout">로그아웃</button>':'')+'</div>'+(cloud?'<div class="setting-row"><div><p>비밀번호</p><small>현재 계정의 비밀번호 변경</small></div><button class="button secondary" data-act="change-password">변경</button></div>':'')+'<div class="setting-row"><div><p>공유 데이터</p><small>'+esc(cloud?syncLabel:'Supabase 설정 필요')+'</small></div>'+(cloud?'<button class="button secondary" data-act="refresh">새로고침</button>':'')+'</div></section><section class="panel settings-block"><div class="section-head"><h2>앱 사용 안내</h2></div><div class="setting-row"><div><p>홈 화면에 추가</p><small>iPhone: Safari 공유 버튼 → 홈 화면에 추가</small></div></div><div class="setting-row"><div><p>개인 일정·할 일은 나만 보기</p><small>개인 일정·할 일·운동 기록은 나만, 공동 일정·할 일과 가계부·데이트는 둘 다 볼 수 있습니다.</small></div></div>'+(!cloud?'<div class="setting-row"><div><p>미리보기 기록 초기화</p><small>이 기기의 테스트 기록만 삭제</small></div><button class="button danger" data-act="reset-demo">초기화</button></div>':'')+'</section>'}
function render(){if(!ready)return;if(cloud){const plan=planForView();if(activeScope!==plan.key){activateScope(plan);void pull()}}if(widgetMode){if(cloud&&!loadedScope){AP.innerHTML='<main class="work-widget">'+viewLoading()+'</main>';return}renderWidget();return}const homeScroll=new Map(Array.from(AP.querySelectorAll?.('.home-card-scroll')||[],el=>[el.dataset.homeScroll,el.scrollTop]));const oldTx=AP.querySelector?.('.ledger-tx-scroll'),txScroll=oldTx?.dataset?.ledgerKey?{key:oldTx.dataset.ledgerKey,top:oldTx.scrollTop}:null;const oldGraph=AP.querySelector?.('.workout-graph-scroll'),graphScroll=oldGraph?.dataset?.month?{month:oldGraph.dataset.month,left:oldGraph.scrollLeft}:null;let contents=cloud&&!loadedScope?(view==='calendar'?calendarPending():view==='mytasks'&&personalMode==='meals'?head('식단 계획','나만 보기')+personalTabs()+mealDayNav()+viewLoading():viewLoading()):{home,calendar,ledger,mytasks:()=>tasksPage(false),sharedtasks:()=>tasksPage(true),legacy:legacyNotes,dates,travel:travelPage,birthdays:birthdaysPage,settings}[view]();AP.innerHTML='<div class="desktop-shell"><aside class="sidebar">'+nav()+'<div class="side-foot"><button class="nav-btn '+(view==='settings'?'active':'')+'" data-tab="settings">'+ico('settings')+' 설정</button><p class="small" style="padding:10px 12px"><span class="dot '+(cloud&&syncLabel==='공유 중'?'online':'')+'"></span>'+esc(cloud?syncLabel:'미리보기')+'</p></div></aside><main class="main">'+(!cloud?'<div class="demo-banner"><span>미리보기 · 이 기기에만 저장됩니다. 실제 개인정보는 연동 후 입력하세요.</span><button class="text-btn" data-tab="settings">설정</button></div>':'')+contents+'</main></div>'+nav(true);resizeQuickTask(AP.querySelector?.('[data-quick-task-input]'));for(const el of AP.querySelectorAll?.('[data-quick-entry-input]')||[])resizeQuickTask(el);restoreWorkoutGraph(graphScroll);const newTx=AP.querySelector?.('.ledger-tx-scroll');if(txScroll&&newTx?.dataset?.ledgerKey===txScroll.key)newTx.scrollTop=txScroll.top;for(const el of AP.querySelectorAll?.('.home-card-scroll')||[])if(homeScroll.has(el.dataset.homeScroll))el.scrollTop=homeScroll.get(el.dataset.homeScroll)}
function widgetUrl(){
 const url=new URL('./',window.location.href);url.searchParams.set('widget','tasks');return url.href
}
function openTaskWidget(){
 const w=window.open(widgetUrl(),'work-scheduler-tasks','popup=yes,width=390,height=620,resizable=yes,scrollbars=yes');
 if(!w){toast('팝업이 차단되었어요. 브라우저에서 팝업을 허용해 주세요.');return}
 try{w.focus()}catch{}
}
function openFullScheduler(){window.open(new URL('./',window.location.href).href,'_blank','noopener')}
function iosWidgetHelp(){
 modalShow('iPhone 위젯 설치','<p class="small">홈 화면에서 내 할 일 목록을 보려면 Scriptable 앱이 필요합니다.</p><ol class="widget-guide"><li>App Store에서 <a href="https://apps.apple.com/kr/app/scriptable/id1405459188" target="_blank" rel="noopener">Scriptable</a> 설치</li><li><a href="./Work_Scheduler_iPhone_위젯.js" download>전용 스크립트 다운로드</a> → Scriptable로 가져오기 또는 코드를 복사해 새 스크립트에 붙여넣기</li><li>스크립트 이름을 Work Scheduler로 저장하고 한 번 실행한 뒤 본인 계정 로그인</li><li>홈 화면을 길게 누른 뒤 위젯 추가 → Scriptable → 중간 크기 → Work Scheduler 스크립트 선택</li></ol><p class="small">아이폰에서는 위젯을 눌러 앱을 열고 체크합니다. 갱신 주기는 iOS가 결정합니다. 위젯에는 개인 할 일 제목이 홈 화면에 표시됩니다.</p>',async()=> '설치 안내를 확인했어요');
 MR.querySelector('[type=submit]').textContent='닫기';
}
function widgetRows(){
 const t=today(),all=personalItems('open',t),due=all.filter(o=>o.d<=t),completed=personalItems('done',t).filter(o=>o.d===t);
 return {all,due,completed,shown:widgetScope==='today'?due:all};
}
function renderWidget(){
 const old=AP.querySelector?.('.widget-task-list'),top=old?.scrollTop||0;
 const {all,due,completed,shown}=widgetRows(),t=today();
 const done=completed.length,total=due.length+done,pct=total?Math.round(done*100/total):0;
 const row=o=>{
  const {r,d,done,occurrence}=o;
  return '<div class="widget-task-row task-row"><div class="task-check">'+taskToggle(r,done,occurrence)+'<div class="task-content">'+inlineTaskTitle(r)+(d>t?'<span class="meta">'+esc(dateLabel(d))+'</span>':'')+'</div></div><button class="icon-btn" data-action="edit" data-id="'+esc(r.id)+'" aria-label="할 일 편집">'+ico('edit',true)+'</button>'+directDeleteButton(r)+'</div>'
 };
 AP.innerHTML='<main class="work-widget"><header class="widget-top"><div class="widget-brand">'+ico('tasklist')+'<span>Work Scheduler</span></div><div class="widget-actions"><button class="icon-btn" data-act="refresh" title="새로고침" aria-label="새로고침">'+ico('sync',true)+'</button><button class="icon-btn" data-act="widget-full" title="전체 앱 열기" aria-label="전체 앱 열기">'+ico('window',true)+'</button></div></header><section class="widget-summary"><div class="widget-date">'+esc(dateLabel(t))+'</div><div class="widget-heading"><h1>내 할 일</h1><span class="widget-count">'+due.length+'개 남음</span></div><div class="widget-progress" role="progressbar" aria-label="오늘 완료율" aria-valuenow="'+pct+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+pct+'%"></i></div><div class="widget-summary-foot"><span>오늘 '+done+'개 완료</span><button class="text-btn" data-act="widget-scope">'+(widgetScope==='today'?'전체 '+all.length+'개 보기':'오늘만 보기')+'</button></div></section><section class="widget-list-panel">'+quickTaskComposer('mytasks')+'<div class="widget-task-list" tabindex="0" role="region" aria-label="내 미완료 할 일">'+(shown.length?shown.map(row).join(''):'<div class="widget-empty">'+ico('check')+'<p>남은 할 일이 없어요.</p></div>')+'</div></section><footer class="widget-footer"><span class="dot '+(cloud&&syncLabel==='공유 중'?'online':'')+'"></span>'+esc(cloud?syncLabel:'미리보기')+'<span class="widget-private">나만 보기</span></footer></main>';
 resizeQuickTask(AP.querySelector?.('[data-quick-task-input]'));const list=AP.querySelector?.('.widget-task-list');if(list)list.scrollTop=top;
}

function trips(){return rkind('memo').filter(r=>r.visibility==='shared'&&r.data.mode==='trip')}
function getTrip(id=selectedTripId){return trips().find(r=>r.id===id)}
function tripItems(r){return Array.isArray(r?.data?.itinerary)?r.data.itinerary:[]}
function isDateKey(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(parse(v).getTime())&&dateKey(parse(v))===v}
function tripText(v,max,label,required=false){let text=String(v??'').trim();if(required&&!text)throw Error(label+'을(를) 입력해 주세요.');if(text.length>max)throw Error(label+'은(는) '+max+'자 이내로 입력해 주세요.');return text}
function tripFields(fd,r=null){
 const title=tripText(fd.get('title'),120,'여행 이름',true),destination=tripText(fd.get('destination'),200,'여행지'),startDate=String(fd.get('startDate')||''),endDate=String(fd.get('endDate')||''),notes=tripText(fd.get('notes'),4000,'메모');
 if(!isDateKey(startDate)||!isDateKey(endDate)||endDate<startDate)throw Error('출발일과 도착일을 올바르게 선택해 주세요.');
 const itinerary=tripItems(r);
 if(itinerary.some(x=>x.date<startDate||x.date>endDate))throw Error('기존 일정이 기간 밖으로 벗어나요. 먼저 해당 일정의 날짜를 수정해 주세요.');
 return {...(r?.data||{}),mode:'trip',title,destination,startDate,endDate,notes,itinerary}
}
function tripItemFields(fd,r,id){
 const date=String(fd.get('date')||''),time=String(fd.get('time')||''),title=tripText(fd.get('title'),120,'일정 이름',true),location=tripText(fd.get('location'),200,'장소'),notes=tripText(fd.get('notes'),4000,'메모');
 if(!isDateKey(date)||date<r.data.startDate||date>r.data.endDate)throw Error('여행 기간 내 날짜를 선택해 주세요.');
 if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('시간을 올바르게 입력해 주세요.');
 return {id:id||uid(),date,time,title,location,notes};
}
function tripConflict(){return Error('다른 기기에서 이 여행을 수정했거나 삭제했어요. 창을 닫고 최신 내용에서 다시 시도해 주세요.')}
async function saveTrip(data,original=null){
 const next={...data,mode:'trip',revision:uid()};
 if(!original){const id=uid();await saveRecord({id,kind:'memo',visibility:'shared',data:next});return id}
 const current=getTrip(original.id);
 if(!current||current.data.revision!==original.data.revision)throw tripConflict();
 if(!cloud){await saveRecord({id:current.id,kind:'memo',visibility:'shared',data:next});return current.id}
 if(!ready||!user)throw Error('로그인이 필요합니다.');
 const savingOwner=user.id,savingAuth=authRun;
 // Guard the entire trip against conflicting edits on the two devices.
 let {data:saved,error}=await db.from('duet_records').update({data:next}).eq('id',current.id).eq('kind','memo').eq('visibility','shared').eq('data->>mode','trip').eq('data->>revision',original.data.revision).select().maybeSingle();
 if(error)throw error;if(!ready||user?.id!==savingOwner||authRun!==savingAuth)return current.id;if(!saved){void pull();throw tripConflict()}
 if(activeScope==='travel'){let i=records.findIndex(x=>x.id===current.id);if(i<0)records.push(saved);else records[i]=saved;}afterMutation([saved]);return current.id
}
function itinerarySorted(r){return [...tripItems(r)].sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'00:00').localeCompare(b.time||'00:00'))}
function tripRange(d){return String(d.startDate).replaceAll('-','.')+' – '+String(d.endDate).replaceAll('-','.')}
function tripStatus(d,t=today()){return d.startDate>t?'여행 예정':d.endDate<t?'지난 여행':'여행 중'}
function tripDayNumber(date,start){return Math.round((parse(date)-parse(start))/86400000)+1}
function travelPage(){
 const trip=getTrip();
 if(!trip){
  const rows=trips().sort((a,b)=>{let ap=a.data.endDate<today(),bp=b.data.endDate<today();return Number(ap)-Number(bp)||(ap?b.data.startDate.localeCompare(a.data.startDate):a.data.startDate.localeCompare(b.data.startDate))});
  return head('여행','우리의 여행 계획','add-trip')+(rows.length?'<section class="panel trip-list">'+rows.map(r=>{let d=r.data;return '<div class="trip-overview-row record-list-row"><button class="record-main" type="button" data-trip-open="'+esc(r.id)+'"><span class="trip-symbol">'+ico('travel')+'</span><span class="grow"><span class="trip-name">'+esc(d.title)+'</span><span class="trip-summary">'+esc([d.destination,tripRange(d),tripItems(r).length+'개 일정'].filter(Boolean).join(' · '))+'</span></span><span class="tag '+(tripStatus(d)==='지난 여행'?'private':'shared')+'">'+tripStatus(d)+'</span><span class="trip-chevron" aria-hidden="true">›</span></button><button type="button" class="icon-btn record-delete" data-trip-delete="'+esc(r.id)+'" aria-label="'+esc(d.title)+' 삭제" title="여행 삭제">'+ico('trash',true)+'</button></div>'}).join('')+'</section>':'<section class="panel">'+empty('travel','아직 등록한 여행이 없어요.')+'<button class="button full" data-act="add-trip">여행 추가</button></section>')
 }
 const d=trip.data,items=itinerarySorted(trip),groups=new Map();
 for(let item of items){if(!groups.has(item.date))groups.set(item.date,[]);groups.get(item.date).push(item)}
 const total=Math.max(1,tripDayNumber(d.endDate,d.startDate)),lastPage=Math.floor((total-1)/31);
 const page=Math.min(lastPage,Math.max(0,tripDayPages.get(trip.id)||0)),start=page*31,count=Math.min(31,total-start);
 const dates=Array.from({length:count},(_,i)=>plusDays(d.startDate,start+i));
 const pageNav=lastPage>0?'<div class="trip-page-nav"><button type="button" class="arrow" data-trip-page="'+(page-1)+'" '+(page===0?'disabled':'')+' aria-label="이전 날짜 범위">‹</button><span class="small">'+esc(dateLabel(dates[0]))+' – '+esc(dateLabel(dates.at(-1)))+'</span><button type="button" class="arrow" data-trip-page="'+(page+1)+'" '+(page===lastPage?'disabled':'')+' aria-label="다음 날짜 범위">›</button></div>':'';
 const days=dates.map(date=>[date,groups.get(date)||[]]).map(([date,rows])=>'<section class="panel trip-day"><div class="section-head trip-day-head"><div class="trip-day-title"><span class="trip-day-number">DAY '+tripDayNumber(date,d.startDate)+'</span><h2>'+esc(dateLabel(date))+'</h2></div><button type="button" class="text-btn" data-trip-add-date="'+esc(date)+'">+ 일정 추가</button></div>'+rows.map(item=>'<div class="trip-item"><div class="trip-time">'+esc(item.time||'미정')+'</div><div class="grow"><div class="name">'+esc(item.title)+'</div>'+(item.location?'<div class="meta trip-location">'+esc(item.location)+'</div>':'')+(item.notes?'<p class="trip-notes">'+esc(item.notes)+'</p>':'')+'</div><div class="trip-item-actions"><button class="icon-btn" type="button" data-trip-item-edit="'+esc(item.id)+'" aria-label="'+esc(item.title)+' 편집">'+ico('edit',true)+'</button><button class="icon-btn record-delete trip-delete" type="button" data-trip-item-delete="'+esc(item.id)+'" aria-label="'+esc(item.title)+' 삭제" title="삭제">'+ico('trash',true)+'</button></div></div>').join('')+quickEntryComposer('trip:'+trip.id+':'+date,dateLabel(date)+' 일정 바로 입력','일정 입력… 예: 09:30 공항 도착')+'</section>').join('');
 return '<button class="text-btn trip-back" type="button" data-act="trip-list">‹ 여행 목록</button>'+head(d.title,'여행 일정','add-trip-item')+'<section class="panel trip-summary-card"><div class="section-head"><span class="tag shared">'+tripStatus(d)+'</span><div class="trip-header-actions"><button class="text-btn" data-act="edit-trip">여행 편집</button><button class="icon-btn record-delete trip-delete" type="button" data-act="delete-trip" aria-label="여행 삭제" title="여행 삭제">'+ico('trash',true)+'</button></div></div>'+(d.destination?'<div class="trip-destination">'+esc(d.destination)+'</div>':'')+'<div class="trip-period">'+esc(tripRange(d))+'</div><p class="small">'+(tripDayNumber(d.endDate,d.startDate))+'일 · '+items.length+'개 일정</p>'+(d.notes?'<p class="trip-notes trip-general-notes">'+esc(d.notes)+'</p>':'')+'</section><div class="trip-itinerary-head"><h2>날짜별 일정</h2><button class="text-btn" data-act="add-trip-item">+ 일정 추가</button></div>'+ '<p class="quick-entry-hint">Enter로 추가 · Shift+Enter로 여러 줄 입력 · 시간은 선택</p>'+pageNav+days
}
function tripEditor(r=null){
 const d=r?.data||{},start=d.startDate||today();
 modalShow(r?'여행 편집':'여행 추가',field('여행 이름','title','text',d.title||'','required maxlength="120" placeholder="예: 제주도 여행"')+field('여행지 (선택)','destination','text',d.destination||'','maxlength="200"')+field('출발일','startDate','date',start,'required')+field('도착일','endDate','date',d.endDate||start,'required')+textarea('메모 (선택)','notes',d.notes||''),async fd=>{
  const id=await saveTrip(tripFields(fd,r),r);selectedTripId=id;view='travel';
 });
}
function tripItemEditor(id=null,date=''){
 const r=getTrip();if(!r){toast('여행을 먼저 추가해 주세요.');return}
 const item=id?tripItems(r).find(x=>x.id===id):null;if(id&&!item){toast('이미 삭제된 일정이에요.');return}
 const d=item||{},fdate=d.date||date||(today()>=r.data.startDate&&today()<=r.data.endDate?today():r.data.startDate);
 modalShow(item?'여행 일정 편집':'여행 일정 추가',field('일정 이름','title','text',d.title||'','required maxlength="120" placeholder="예: 공항 도착"')+field('날짜','date','date',fdate,'required min="'+esc(r.data.startDate)+'" max="'+esc(r.data.endDate)+'"')+field('시간 (선택)','time','time',d.time||'')+field('장소 (선택)','location','text',d.location||'','maxlength="200"')+textarea('메모 (선택)','notes',d.notes||''),async fd=>{
  const next=tripItemFields(fd,r,item?.id),arr=tripItems(r);
  await saveTrip({...r.data,itinerary:item?arr.map(x=>x.id===item.id?next:x):[...arr,next]},r);tripDayPages.set(r.id,Math.floor((tripDayNumber(next.date,r.data.startDate)-1)/31))
 });
}
let tripDeleting=false;
async function deleteTravelItem(id){
 if(tripDeleting||view!=='travel'||modal)return;
 const r=getTrip(),item=tripItems(r).find(x=>x.id===id);if(!r||!item)return;
 if(!confirm('“'+item.title+'” 여행 일정을 삭제할까요?'))return;
 tripDeleting=true;
 try{await saveTrip({...r.data,itinerary:tripItems(r).filter(x=>x.id!==id)},r);toast('일정을 삭제했어요.')}
 catch(e){toast(e.message||'삭제하지 못했어요.')}
 finally{tripDeleting=false;if(view==='travel')render()}
}
async function deleteTravel(id=selectedTripId){
 if(tripDeleting||view!=='travel'||modal)return;
 const r=getTrip(id);if(!r)return;
 if(!confirm('“'+r.data.title+'” 여행과 '+tripItems(r).length+'개 여행 일정을 모두 삭제할까요? 두 사람의 목록에서 삭제됩니다.'))return;
 tripDeleting=true;const owner=user?.id,auth=authRun;
 const valid=()=>ready&&user?.id===owner&&authRun===auth;
 try{
  if(cloud){if(!ready||!user)throw Error('로그인이 필요합니다.');let {data,error}=await db.from('duet_records').delete().eq('id',r.id).eq('kind','memo').eq('visibility','shared').eq('data->>mode','trip').eq('data->>revision',r.data.revision).select('id');if(error)throw error;if(!valid())return;if(!data?.length){void pull();throw tripConflict()}records=records.filter(x=>x.id!==r.id);afterMutation([],[r.id])}
  else await deleteRecord(r);
  if(valid()){if(selectedTripId===r.id)selectedTripId='';toast('여행을 삭제했어요.')}
 }catch(e){if(valid())toast(e.message||'삭제하지 못했어요.')}
 finally{tripDeleting=false;if(valid()&&view==='travel')render()}
}

function field(label,name,type,value='',extra=''){return '<div class="field"><label for="f-'+name+'">'+label+'</label><input id="f-'+name+'" name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></div>'}
function select(label,name,options,value){return '<div class="field"><label for="f-'+name+'">'+label+'</label><select id="f-'+name+'" name="'+name+'">'+options.map(o=>'<option value="'+esc(o[0])+'" '+(String(o[0])===String(value)?'selected':'')+(o[2]?' disabled':'')+'>'+esc(o[1])+'</option>').join('')+'</select></div>'}
function textarea(label,name,value='',placeholder=''){return '<div class="field"><label for="f-'+name+'">'+label+'</label><textarea id="f-'+name+'" name="'+name+'" placeholder="'+esc(placeholder)+'">'+esc(value)+'</textarea></div>'}
function checked(label,name,v){return '<label class="check-field"><input type="checkbox" name="'+name+'" '+(v?'checked':'')+'>'+label+'</label>'}
function modalShow(title,html,onSubmit,r=null){modal={r,onSubmit};MR.innerHTML='<div class="modal-backdrop" data-act="close-bg"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><h2 id="modal-title">'+esc(title)+'</h2><button class="icon-btn" data-act="close-modal" aria-label="닫기">'+ico('close')+'</button></div><form id="editor">'+html+'<p class="error" id="editor-error" role="alert" aria-live="assertive"></p><div class="modal-actions"><button class="button" type="submit">저장</button>'+(r?'<button class="button danger modal-delete record-delete" type="button" data-act="delete" aria-label="삭제" title="삭제">'+ico('trash')+'</button>':'')+'</div></form></section></div>';let f=MR.querySelector('form');f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('[type=submit]'),err=f.querySelector('#editor-error');if(b.disabled)return;const originalLabel=b.textContent;b.disabled=true;b.textContent=originalLabel==='가져오기'?'가져오는 중…':'저장 중…';err.textContent='';try{const result=await onSubmit(new FormData(f));closeModal();toast(typeof result==='string'?result:'저장했어요')}catch(e){if(f.isConnected){err.textContent=e?.message||'저장하지 못했어요. 연결 상태를 확인해 주세요.';err.scrollIntoView?.({block:'nearest',behavior:'smooth'})}}finally{b.disabled=false;b.textContent=originalLabel}};setTimeout(()=>{const el=MR.querySelector('input:not([type=checkbox]), select, textarea');if(el&&!window.matchMedia('(max-width:760px)').matches)el.focus()},50)}
function closeModal(){modal=null;MR.innerHTML='';render()}
function setHidden(name,hide){let e=MR.querySelector('#f-'+name)?.closest('.field');if(e)e.classList.toggle('hidden',hide)}
function eventEditor(r=null){
 let d=r?.data||{},s=d.date||(view==='calendar'?selected:view==='home'?homeScheduleDate():today());
 if(r&&r.visibility!=='shared')return;
 let html=field('일정 이름','title','text',d.title||'','required maxlength="'+Math.max(120,String(d.title||'').length)+'" placeholder="예: 주말 데이트"')+'<div class="field"><label>일정 구분</label><div class="fixed-scope">공동 일정 · 둘 다 보기</div></div><div class="form-grid">'+field('시작일','date','date',s,'required')+field('종료일','endDate','date',d.endDate||s,'required')+'</div><div class="form-grid">'+field('시작 시간 (선택)','time','time',d.time||'')+field('종료 시간 (선택)','endTime','time',d.endTime||'')+'</div>'+select('반복','repeat',[['none','반복 안 함'],['daily','매일'],['weekly','매주'],['monthly','매월'],['yearly','매년']],d.repeat||'none')+field('장소 (선택)','location','text',d.location||'')+textarea('메모 (선택)','notes',d.notes||'','준비물 등')+'<p class="small">우리 앱에 저장되며 두 계정에서 확인할 수 있어요.</p>';
 modalShow(r?'일정 편집':'일정 추가',html,async fd=>{
  let title=String(fd.get('title')).trim(),date=String(fd.get('date')),endDate=String(fd.get('endDate')||date),time=String(fd.get('time')||''),endTime=String(fd.get('endTime')||''),repeat=String(fd.get('repeat')||'none'),notes=String(fd.get('notes')||''),location=String(fd.get('location')||'');
  if(!title)throw Error('일정 이름을 입력해 주세요.');if(endDate<date)throw Error('종료일은 시작일 이후여야 합니다.');if(endTime&&!time)throw Error('종료 시간을 입력하려면 시작 시간이 필요합니다.');if(time&&endTime&&date===endDate&&endTime<=time&&!(d.importedFrom==='google'&&d.time===time&&d.endTime===endTime&&d.date===date))throw Error('종료 시간은 시작 시간 이후여야 합니다.');if(repeat!=='none'&&endDate!==date)throw Error('반복 일정은 하루 일정만 지원합니다.');
  await saveRecord({id:r?.id||uid(),kind:'event',visibility:'shared',data:{...d,title,date,endDate,time,endTime,notes,location,repeat}});
  selected=date;month=date.slice(0,7);if(view==='home')homeDateSet(date);
 },r);
 let f=MR.querySelector('form');f.date.onchange=()=>{if(f.endDate.value<f.date.value||!f.endDate.value)f.endDate.value=f.date.value};
}

function wonDigits(value){let raw=String(value??'').trim();if(!/^[\d,₩원\s]*$/.test(raw))return null;return raw.replace(/\D/g,'').replace(/^0+(?=\d)/,'')}
function formatWon(value){let digits=wonDigits(value);return digits===null?String(value??''):digits.replace(/\B(?=(\d{3})+(?!\d))/g,',')}
function parseWon(value){let digits=wonDigits(value);return digits?Number(digits):NaN}
function wonField(label,value){return field(label,'amount','text',formatWon(value),'required inputmode="numeric" autocomplete="off" placeholder="0"')}
function bindWonInput(el){el.oninput=()=>{let raw=el.value,digits=wonDigits(raw);el.setCustomValidity(digits===null?'숫자로 금액을 입력해 주세요.':'');if(digits===null)return;let before=raw.slice(0,el.selectionStart??raw.length).replace(/\D/g,'').length,formatted=formatWon(raw);if(formatted===raw)return;el.value=formatted;let i=0,n=0;while(i<formatted.length&&n<before){if(/\d/.test(formatted[i]))n++;i++}el.setSelectionRange(i,i)}}
function txEditor(r=null){
 let d=r?.data||{},flow=d.flow||'expense',date=d.date||(ledgerMonth===today().slice(0,7)?today():ledgerMonth+'-01');
 modalShow(r?'거래 편집':'공동 가계부 기록',select('구분','flow',[['expense','지출'],['income','수입']],flow)+select('카테고리','category',(flow==='income'?incCats:cats).map(x=>[x,x]),d.category||(flow==='income'?incCats[0]:cats[0]))+field('날짜','date','date',date,'required')+'<div id="tx-method-wrap"'+(flow==='income'?' hidden':'')+'>'+select('결제수단','method',['카드','현금','계좌이체','기타'].map(x=>[x,x]),d.method||'카드')+'</div>'+field('내용 (선택)','title','text',d.title||'','maxlength="120" placeholder="예: 장보기"')+wonField('금액 (원)',d.amount??'')+checked('매월 반복 (고정지출·수입)','repeat',d.repeat)+(r&&d.repeat?'<p class="small">반복 거래 원본을 수정합니다. 과거·미래 반복 항목에도 적용됩니다.</p>':''),async fd=>{
 let title=String(fd.get('title')||'').trim(),amount=parseWon(fd.get('amount')),date=String(fd.get('date')),flow=fd.get('flow');if(!Number.isSafeInteger(amount)||amount<=0||amount>1e12)throw Error('올바른 금액을 입력해 주세요.');
 await saveRecord({id:r?.id||uid(),kind:'transaction',visibility:'shared',data:{title,amount,date,flow,category:fd.get('category'),method:flow==='income'?'':fd.get('method'),repeat:fd.has('repeat'),notes:d.notes||''}});if(!r)ledgerMonth=date.slice(0,7)
 },r);
 let f=MR.querySelector('form'),flowEl=f.elements.namedItem('flow'),catEl=f.elements.namedItem('category'),methodEl=f.elements.namedItem('method'),methodWrap=f.querySelector('#tx-method-wrap');
 let syncMethod=()=>{let income=flowEl.value==='income';methodWrap.hidden=income;methodEl.disabled=income};
 syncMethod();flowEl.onchange=()=>{catEl.innerHTML=(flowEl.value==='income'?incCats:cats).map(x=>'<option>'+esc(x)+'</option>').join('');syncMethod()};bindWonInput(f.elements.namedItem('amount'))
}
function budgetEditor(){let r=rid('budget-'+ledgerMonth);modalShow(monthTitle(ledgerMonth)+' 예산',wonField('공동 생활비 예산 (원)',r?.data.amount??'')+'<p class="small">0원을 입력하면 예산 표시를 숨깁니다.</p>',async fd=>{let amount=parseWon(fd.get('amount'));if(!Number.isSafeInteger(amount)||amount<0||amount>1e12)throw Error('올바른 예산을 입력해 주세요.');await saveRecord({id:'budget-'+ledgerMonth,kind:'budget',visibility:'shared',data:{amount,month:ledgerMonth}})});bindWonInput(MR.querySelector('form').elements.namedItem('amount'))}
function memoEditor(r=null){let d=r?.data||{},mode=d.mode||'text';let text=d.mode==='check'?(d.items||[]).map(x=>x.text).join('\n'):d.text||'';modalShow(r?'메모 편집':'공유 메모 작성',field('제목','title','text',d.title||'','required maxlength="100" placeholder="예: 장보기"')+select('메모 유형','mode',[['text','일반 메모'],['check','체크리스트']],mode)+textarea('내용','text',text,'기억하고 싶은 내용을 추가해 보세요.')+checked('상단에 고정','pin',d.pin),async fd=>{let title=String(fd.get('title')).trim(),mode=String(fd.get('mode')),txt=String(fd.get('text')||'');if(!title)throw Error('제목을 입력해 주세요.');let old=(d.items||[]).slice();let items=mode==='check'?txt.split('\n').map(x=>x.trim()).filter(Boolean).map(t=>{let i=old.findIndex(x=>x.text===t);return i<0?{text:t,done:false}:old.splice(i,1)[0]}):[];await saveRecord({id:r?.id||uid(),kind:'memo',visibility:'shared',data:{title,mode,text:mode==='text'?txt:'',items,pin:fd.has('pin')}})},r);let f=MR.querySelector('form');const hint=()=>{f.text.placeholder=f.mode.value==='check'?'한 줄에 하나씩 적어주세요.':'기억하고 싶은 내용을 추가해 보세요.'};f.mode.onchange=hint;hint()}
function taskEditor(r=null,owner=null){
 let d=r?.data||{},scope=r?d.assignee:owner||(view==='sharedtasks'?'both':role);
 if(scope!==role&&scope!=='both'){toast('다른 사람의 개인 할 일은 편집할 수 없어요.');return}
 let isShared=scope==='both',due=d.due??(isShared?'':today());
 if(!isShared)due=r?taskDate(r)||today():today();
 modalShow(r?'할 일 편집':isShared?'공동 할 일 추가':'내 개인 일정 추가',field('할 일','title','text',d.title||'','required maxlength="120" placeholder="예: 운동하기"')+(isShared?'<div class="field"><label>공개 범위</label><div class="fixed-scope">공동 · 둘 다 보기</div></div>':'')+field(isShared?'할 날짜 (선택)':'날짜','due','date',due,isShared?'':'required')+textarea('메모 (선택)','notes',d.notes||'')+(r||isShared?checked('완료','done',d.done):'')+(!r&&!isShared&&!widgetMode?'<button class="button secondary full workout-jump" type="button" data-act="add-workout">운동 기록 작성으로 전환</button>':''),async fd=>{
  let title=String(fd.get('title')).trim();if(!title)throw Error('할 일을 입력해 주세요.');let done=fd.has('done'),date=String(fd.get('due')|| (isShared?'':today()));if(!isShared&&r&&date===due&&d.due)date=d.due;
  await saveRecord({id:r?.id||uid(),kind:'memo',visibility:isShared?'shared':'private',data:{...d,mode:'task',title,assignee:scope,due:date,notes:String(fd.get('notes')||'').trim(),done,...(!isShared?{completedOn:done?(d.done?(d.completedOn||taskDate(r)||date):today()):''}:{})}});
 },r);
}
function workoutNumber(raw,label,min,max,integer=false){let text=String(raw??'').trim();if(!text)return null;let n=Number(text);if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))throw Error(label+' 값을 확인해 주세요.');return n;}
function workoutEditor(r=null,prefill={}){
 if(r&&!isOwnWorkout(r)){toast('본인 운동 기록만 편집할 수 있어요.');return}let d=r?.data||prefill,last=[...new Set(workoutRecords().map(o=>o.data.title).filter(Boolean))].slice(-30).reverse();
 let titleField=field('운동 종목','title','text',d.title||'','required maxlength="120" list="recent-workouts" placeholder="예: 스쿼트, 런닝"')+'<datalist id="recent-workouts">'+last.map(t=>'<option value="'+esc(t)+'"></option>').join('')+'</datalist>';
 modalShow(r?'운동 기록 편집':'운동 기록 추가',field('운동 날짜','date','date',d.date||today(),'required max="'+today()+'"')+titleField+field('운동 시간 (분)','minutes','number',d.minutes??'','min="1" max="1440" step="1" inputmode="numeric" placeholder="예: 30"')+textarea('메모 (선택)','notes',d.notes||'','컨디션, 운동 방법 등'),async fd=>{
  let title=String(fd.get('title')||'').trim(),date=String(fd.get('date')||today());if(!title||title.length>120)throw Error('운동 종목을 입력해 주세요.');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||dateKey(parse(date))!==date||date>today())throw Error('운동 날짜를 확인해 주세요.');
  let minutes=workoutNumber(fd.get('minutes'),'시간',1,1440,true),notes=String(fd.get('notes')||'').trim();if(notes.length>2000)throw Error('메모는 2,000자 이내로 입력해 주세요.');
  await saveRecord({id:r?.id||uid(),kind:'event',visibility:'private',data:{...(r?.data||{}),mode:'workout',assignee:role,title,date,minutes,notes}});view='mytasks';personalMode='workouts';workoutMonth=date.slice(0,7);workoutChartDate=date;
 },r);
}
function privateEventEditor(r){
 if(!isPrivateSchedule(r)){toast('본인 일정만 편집할 수 있어요.');return}let d=r.data;
 modalShow('내 개인 일정 편집',field('할 일','title','text',d.title||'','required maxlength="120"')+field('날짜','date','date',d.date||today(),'required')+textarea('메모 (선택)','notes',d.notes||'')+(recurringSchedule(r)?'<p class="small">기존 반복 설정을 유지합니다.</p>':''),async fd=>{let title=String(fd.get('title')).trim(),date=String(fd.get('date')||today());if(!title)throw Error('할 일을 입력해 주세요.');let duration=Math.max(0,dayDiff(d.date,d.endDate||d.date));await saveRecord({id:r.id,kind:'event',visibility:'private',data:{...d,title,date,endDate:plusDays(date,duration),notes:String(fd.get('notes')||'').trim()}})},r);
}
function normalizePlaceUrl(raw){
 let input=String(raw||'').trim();if(!input)return '';
 // Mobile share sheets often include a title plus a URL or copy a short URL without https://.
 let hit=input.match(/https?:\/\/[^\s<>"']+/i);let candidate=hit?hit[0]:input;
 if(!/^https?:\/\//i.test(candidate)){if(!/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s]*)?$/i.test(candidate))throw Error('장소 링크를 확인해 주세요. 링크 없이 저장하려면 이 칸을 비워 주세요.');candidate='https://'+candidate;}
 try{let u=new URL(candidate);if(!['http:','https:'].includes(u.protocol)||!u.hostname||u.username||u.password)throw Error();return u.href}catch{throw Error('올바른 장소 링크를 입력하거나 링크 칸을 비워 주세요.')}
}
function dateEditor(r=null){let d=r?.data||{};
 modalShow(r?'데이트 장소 편집':'가고 싶은 곳 추가',select('분류','category',['카페','맛집','여행','전시·공연','체험','산책','쇼핑','기타'].map(x=>[x,x]),d.category||'카페')+field('장소 이름','title','text',d.title||'','required maxlength="120" placeholder="예: 가고 싶었던 카페"')+field('지역 / 주소 (선택)','location','text',d.location||'','maxlength="200"')+field('장소 링크 (선택)','url','text',d.url||'','inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="지도 링크 붙여넣기"')+textarea('메모 (선택)','notes',d.notes||'')+checked('다녀왔어요','visited',d.visited),async fd=>{
 let title=String(fd.get('title')||'').trim();if(!title)throw Error('장소 이름을 입력해 주세요.');if(title.length>120)throw Error('장소 이름은 120자 이내로 입력해 주세요.');let url=normalizePlaceUrl(fd.get('url'));
 try{await saveRecord({id:r?.id||uid(),kind:'memo',visibility:'shared',data:{...d,mode:'datewish',title,category:fd.get('category'),location:String(fd.get('location')||'').trim(),url,notes:String(fd.get('notes')||'').trim(),visited:fd.has('visited')}});if(!r)dateStatus=fd.has('visited')?'visited':'wish'}catch(e){throw Error('데이트 장소 저장 실패: '+(e?.message||'인터넷 연결 또는 로그인 상태를 확인해 주세요.'))}
 },r);let form=MR.querySelector('form');form.noValidate=true;form.closest?.('.modal')?.classList.add('date-editor');
}
function anniversaryEditor(){modalShow('우리의 기념일',field('사귀기 시작한 날','date','date',anniversary()||'','required max="'+today()+'"')+'<p class="small">첫날을 D+1로 계산합니다. 두 계정에 함께 적용됩니다.</p>',async fd=>{let date=String(fd.get('date'));if(!date||!Number.isFinite(Date.parse(date))||date>today())throw Error('올바른 기념일을 선택해 주세요.');await saveRecord({id:'duet-anniversary',kind:'memo',visibility:'shared',data:{mode:'anniversary',date}})})}

function excelDate(v){
 let x=String(v||'').trim(),m=x.match(/^(\d{4})[-.\/](\d{1,2})[-.\/](\d{1,2})\.?$/)||x.match(/^(\d{4})(\d{2})(\d{2})$/);
 let d;if(m)d=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');else if(/^\d{5}$/.test(x)){let n=Number(x);d=new Date(Date.UTC(1899,11,30)+n*86400000).toISOString().slice(0,10)}else if(!x)d=ledgerMonth===today().slice(0,7)?today():ledgerMonth+'-01';else throw Error('날짜는 YYYY-MM-DD 형식이 필요합니다.');
 if(!Number.isFinite(Date.parse(d))||dateKey(parse(d))!==d)throw Error('존재하지 않는 날짜입니다.');return d
}
function parseTSV(text){
 let rows=[],row=[],field='',quoted=false,atStart=true;
 let endField=()=>{row.push(field);field='';atStart=true},endRow=()=>{endField();if(row.some(x=>x.trim()))rows.push(row);row=[]};
 for(let i=0;i<text.length;i++){let c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++}else if(c==='"'){quoted=false}else field+=c;continue}if(c==='"'&&atStart){quoted=true;atStart=false}else if(c==='\t'){endField()}else if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;endRow()}else{field+=c;atStart=false}}
 if(quoted)throw Error('따옴표가 닫히지 않은 셀이 있어요.');if(field||row.length)endRow();return rows
}
function excelRecords(text){
 let rows=parseTSV(text),order=null;if(rows.length&&/^(날짜|일자|date)$/i.test(rows[0][0].trim())){order='legacy';rows.shift()}else if(rows.length&&/^(구분|flow)$/i.test(rows[0][0].trim())){order='new';rows.shift()}if(!rows.length)throw Error('엑셀에서 행을 복사해 붙여넣어 주세요.');if(rows.length>300)throw Error('한 번에 최대 300행까지 등록할 수 있어요.');
 return rows.map((r,i)=>{try{let first=String(r[0]||'').trim(),isNew=order==='new'||(!order&&(/^(지출|수입|expense|income)$/i.test(first)||(!first&&r.length===6&&([...cats,...incCats].includes(String(r[1]||'').trim())||/^\d{4}[-./]/.test(String(r[2]||'').trim())))));let [rawDate,title,rawAmount,rawFlow,rawCat,rawMethod,rawNote]=isNew?[r[2],r[4],r[5],r[0],r[1],r[3],'']:r;if(isNew?r.length<6:r.length<3)throw Error('날짜와 금액 열을 확인해 주세요. 내용은 비워도 됩니다.');let amount=Math.abs(Number(String(rawAmount||'').replace(/[₩원,\s]/g,'')));if(!Number.isSafeInteger(amount)||amount<=0||amount>1e12)throw Error('금액이 올바르지 않습니다.');
 let flow=/^(수입|income)$/i.test(String(rawFlow||'').trim())?'income':'expense',choices=flow==='income'?incCats:cats,category=choices.includes(String(rawCat||'').trim())?String(rawCat).trim():choices.at(-1),method=flow==='income'?'':(['카드','현금','계좌이체','기타'].includes(String(rawMethod||'').trim())?String(rawMethod).trim():'기타');
 return {id:uid(),kind:'transaction',visibility:'shared',data:{date:excelDate(rawDate),title:String(title||'').trim().slice(0,120),amount,flow,category,method,notes:String(rawNote||'').trim(),repeat:false}};
 }catch(e){throw Error((i+1)+'번째 데이터 행: '+e.message)}})
}
async function saveMany(rows){if(!rows.length)return;if(!cloud){records.push(...rows.map(r=>({...r,created_by:'demo',created_at:new Date().toISOString()})));persistDemo();return}if(!ready||!user)throw Error('로그인이 필요합니다.');
 let owner=user.id;let {data,error}=await db.from('duet_records').insert(rows).select();if(error)throw error;if(ready&&user?.id===owner){const returned=new Set(data.map(r=>r.id));records=records.filter(r=>!returned.has(r.id)).concat(data.filter(r=>scopeContains(activeScope,r)));afterMutation(data)}
}
function excelImport(){modalShow('엑셀 내역 붙여넣기','<p class="small" style="margin-bottom:15px">엑셀에서 행을 복사해 붙여넣으세요. 날짜와 금액은 필수이고 내용은 비워도 됩니다. 수입은 결제수단을 비워두세요. 구분을 비워두면 지출입니다. 아래 열 순서로 붙여넣으세요. 기존 날짜부터 시작하는 형식도 사용할 수 있어요.</p><div class="box" style="background:var(--bg);padding:10px;border-radius:9px;margin-bottom:12px;font-size:12px">구분　카테고리　날짜　결제수단　내용　금액</div>'+textarea('엑셀 복사 내용','excel','','엑셀에서 복사한 셀을 여기에 붙여넣기'),async fd=>{let rows=excelRecords(String(fd.get('excel')||''));if(!confirm(rows.length+'건을 공동 가계부에 새로 추가할까요?'))throw Error('등록을 취소했습니다.');await saveMany(rows);ledgerMonth=rows[0].data.date.slice(0,7)})}
function excelCell(v){let x=String(v??'').replace(/[\t\r\n]/g,' ');return /^\s*[=+@-]/.test(x)?"'"+x:x}
function excelText(){return [['구분','카테고리','날짜','결제수단','내용','금액'].join('\t'),...monthTransactions(ledgerMonth).map(r=>[r.data.flow==='income'?'수입':'지출',excelCell(r.data.category),r.occurrence,excelCell(r.data.flow==='income'?'':r.data.method),excelCell(r.data.title),Number(r.data.amount)].join('\t'))].join('\n')}
async function excelExport(){let txt=excelText();try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(txt);toast('월별 내역을 복사했어요. 엑셀에 붙여넣으세요.')}catch{modal={};MR.innerHTML='<div class="modal-backdrop" data-act="close-bg"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>엑셀로 복사</h2><button class="icon-btn" data-act="close-modal">'+ico('close')+'</button></div><p class="small">아래 내용을 전체 선택하여 복사 후 엑셀에 붙여넣으세요.</p>'+textarea('월별 내역','export',txt)+'</section></div>';MR.querySelector('textarea').select()}}
function edit(id){let r=rid(id);if(!r){toast('항목이 없거나 삭제되었어요');return}if(isMealPlan(r)){mealPlanEditor(r);return}if(isWorkout(r)){workoutEditor(r);return}if(r.kind==='event'){if(isPrivateSchedule(r))privateEventEditor(r);else if(r.visibility==='shared')eventEditor(r);}if(r.kind==='transaction')txEditor(r);if(r.kind==='memo'){if(r.data.mode==='task'){if(taskRecords().some(x=>x.id===r.id))taskEditor(r);else toast('개인 할 일은 본인만 볼 수 있어요.');}else if(r.data.mode==='datewish')dateEditor(r);else if(r.data.mode==='birthday')birthdayEditor(r);else if(r.data.mode==='trip'){if(getTrip(r.id)){view='travel';selectedTripId=r.id;tripEditor(r)}}else if(!['anniversary','google_shared'].includes(r.data.mode))memoEditor(r)}}
async function act(a){switch(a){case 'add-meal':mealPlanEditor();break;case 'meal-prev':case 'meal-next':mealShiftMonth(a==='meal-prev'?-1:1);break;case 'meal-today':jumpMealDate(today());break;case 'widget-open':openTaskWidget();break;case 'widget-full':openFullScheduler();break;case 'widget-ios':iosWidgetHelp();break;case 'widget-scope':widgetScope=widgetScope==='today'?'all':'today';render();break;case 'change-password':changePassword();break;case 'add-workout':{let f=MR.querySelector('form'),due=f?.querySelector('[name=due]');let prefill=due?{title:f.querySelector('[name=title]')?.value||'',date:due.value&&due.value<=today()?due.value:today(),notes:f.querySelector('[name=notes]')?.value||''}:{};workoutEditor(null,prefill);break;}case 'workout-prev':case 'workout-next':workoutMonth=shiftMonth(workoutMonth,a==='workout-prev'?-1:1);workoutChartDate='';render();break;case 'workout-current':workoutMonth=today().slice(0,7);workoutChartDate=today();render();break;case 'home-event-prev':moveHomeDate(-1);break;case 'home-event-next':moveHomeDate(1);break;case 'home-event-today':moveHomeDate(0);break;case 'add-event':eventEditor(null,'shared');break;case 'add-private-event':taskEditor(null,role);break;case 'add-tx':if(view==='home')ledgerMonth=today().slice(0,7);txEditor();break;case 'add-memo':memoEditor();break;case 'add-task':taskEditor();break;case 'add-datewish':dateEditor();break;case 'add-birthday':birthdayEditor();break;case 'add-trip':tripEditor();break;case 'trip-list':selectedTripId='';render();break;case 'edit-trip':{let r=getTrip();if(r)tripEditor(r);break;}case 'add-trip-item':tripItemEditor();break;case 'delete-trip':await deleteTravel();break;case 'anniversary':anniversaryEditor();break;case 'excel-import':excelImport();break;case 'excel-export':await excelExport();break;case 'legacy-mode':setTab('legacy');break;case 'tasks-mode':setTab('sharedtasks');break;case 'home-budget':ledgerMonth=today().slice(0,7);budgetEditor();break;case 'budget':budgetEditor();break;case 'cal-prev':case 'cal-next':month=shiftMonth(month,a==='cal-prev'?-1:1);selected=month+'-01';render();break;case 'today':selected=today();month=selected.slice(0,7);render();break;case 'ledger-prev':case 'ledger-next':ledgerMonth=shiftMonth(ledgerMonth,a==='ledger-prev'?-1:1);render();break;case 'close-modal':closeModal();break;case 'refresh':if(!loadedScope){syncLabel='불러오는 중';render()}if(await pull(true))toast('동기화 완료');else toast('동기화를 확인하지 못했어요');break;case 'logout':if(confirm('로그아웃할까요?')){clearSnapshots();let {error}=await db.auth.signOut({scope:'local'});if(error){toast('로그아웃하지 못했어요. 다시 시도해 주세요.');break}await applySession(null)}break;case 'reset-demo':if(confirm('이 기기의 미리보기 기록을 모두 삭제할까요?')){records=[];persistDemo();render();toast('초기화했어요')}break;case 'delete':{let r=modal?.r;if(!r)return;let msg=r.kind==='transaction'&&r.data.repeat?'반복 거래 원본 및 모든 반복 발생을 삭제할까요?':'이 항목을 삭제할까요?';if(!confirm(msg))return;let button=MR.querySelector('[data-act=delete]');button.disabled=true;try{await deleteRecord(r);closeModal();toast('삭제했어요')}catch(e){MR.querySelector('#editor-error').textContent=e.message;button.disabled=false}break}}}
document.addEventListener('input',e=>{let el=e.target;if(el.matches('[data-quick-entry-input]')){const key=el.dataset.quickEntryInput;if(quickEntryContext(key)){quickEntryDrafts.set(key,el.value);resizeQuickTask(el)}}else if(el.matches('[data-quick-task-input]')){let key=el.dataset.quickTaskInput;if(key===taskPageKey()){quickTaskDrafts[key]=el.value;resizeQuickTask(el)}}else if(el.matches('[data-inline-task-input]')&&inlineTaskEdit?.id===el.dataset.inlineTaskInput){inlineTaskEdit.text=el.value}});
document.addEventListener('submit',e=>{let f=e.target;if(f.matches('[data-quick-entry-form]')){e.preventDefault();void submitQuickEntry(f.dataset.quickEntryForm,f.querySelector('[data-quick-entry-input]').value)}else if(f.matches('[data-quick-task-form]')){e.preventDefault();const el=f.querySelector('[data-quick-task-input]');void submitQuickTask(f.dataset.quickTaskForm,el.value)}else if(f.matches('[data-inline-task-form]')){e.preventDefault();void saveInlineTask(f.dataset.inlineTaskForm,f.querySelector('[data-inline-task-input]').value)}});
document.addEventListener('dblclick',e=>{const title=e.target.closest('[data-inline-task-title]');if(title){e.preventDefault();beginInlineTask(title.dataset.inlineTaskTitle)}});
document.addEventListener('click',e=>{if(e.target.closest('[data-inline-task-cancel]'))cancelInlineTask()});
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.keyCode===229)return;const el=e.target;
 if(el.matches?.('[data-quick-entry-input]')&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();void submitQuickEntry(el.dataset.quickEntryInput,el.value)}
 else if(el.matches?.('[data-quick-task-input]')&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();void submitQuickTask(el.dataset.quickTaskInput,el.value)}
 else if(el.matches?.('[data-inline-task-input]')&&e.key==='Escape'){e.preventDefault();cancelInlineTask()}
 else if(el.matches?.('[data-inline-task-title]')&&['Enter','F2'].includes(e.key)){e.preventDefault();beginInlineTask(el.dataset.inlineTaskTitle)}
});
document.addEventListener('focusout',()=>{if(taskRefreshDeferred)setTimeout(()=>{if(taskRefreshDeferred&&!taskInputFocused()&&ready&&!modal)backgroundRender()},0)});
document.addEventListener('click',e=>{let b=e.target.closest('button,[data-act=close-bg]');if(!b)return;if(b.dataset.tab){setTab(b.dataset.tab);return}if(b.dataset.tripPage!==undefined){const r=getTrip();if(view==='travel'&&r){tripDayPages.set(r.id,Math.max(0,Number(b.dataset.tripPage)||0));render()}return}if(b.dataset.tripDelete){void deleteTravel(b.dataset.tripDelete);return}if(b.dataset.tripOpen){if(view==='travel'&&getTrip(b.dataset.tripOpen)){selectedTripId=b.dataset.tripOpen;render();window.scrollTo(0,0)}return}if(b.dataset.tripAddDate){tripItemEditor(null,b.dataset.tripAddDate);return}if(b.dataset.tripItemEdit){tripItemEditor(b.dataset.tripItemEdit);return}if(b.dataset.tripItemDelete){void deleteTravelItem(b.dataset.tripItemDelete);return}if(b.dataset.txFilter){txFilter=b.dataset.txFilter;render();return}if(b.dataset.workoutDay){let date=b.dataset.workoutDay;if(view==='mytasks'&&personalMode==='workouts'&&date.slice(0,7)===workoutMonth&&date<=today()&&workoutChartDays([],workoutMonth).some(d=>d.date===date)){workoutChartDate=date;render()}return}if(b.dataset.mealSelect){if(view==='mytasks'&&personalMode==='meals')jumpMealDate(b.dataset.mealSelect);return}if(b.dataset.mealAdd){if(view==='mytasks'&&personalMode==='meals')mealPlanEditor(null,b.dataset.mealAdd);return}if(b.dataset.personalMode){if(view==='mytasks'&&['tasks','workouts','meals'].includes(b.dataset.personalMode)){personalMode=b.dataset.personalMode;render()}return}if(b.dataset.taskStatus){if(view==='mytasks'||view==='sharedtasks')taskStatuses[view]=b.dataset.taskStatus;render();return}if(b.dataset.dateStatus){dateStatus=b.dataset.dateStatus;render();return}if(b.dataset.addOwner){taskEditor(null,b.dataset.addOwner);return}if(b.dataset.date){selected=b.dataset.date;if(selected.slice(0,7)!==month){month=selected.slice(0,7);}render();return}if(b.dataset.action==='delete-record'){void deleteRecordDirect(b.dataset.id);return}if(b.dataset.action==='delete-date'){void deleteDateWish(b.dataset.id);return}if(b.dataset.action==='edit'){edit(b.dataset.id);return}if(b.dataset.act==='close-bg'){if(e.target===b)closeModal();return}if(b.dataset.act)void act(b.dataset.act)});
document.addEventListener('change',async e=>{let el=e.target;
if(el.matches('[data-meal-day]')){if(view==='mytasks'&&personalMode==='meals'&&isDateKey(el.value))jumpMealDate(el.value);return}
if(el.matches('input[data-meal-check]')){let r=rid(el.dataset.mealCheck);if(!r||!ownMealPlan(r))return;el.disabled=true;try{await saveRecord({id:r.id,kind:'event',visibility:'private',data:{...r.data,done:el.checked}});render()}catch(e){toast(e.message);render()}return}

if(el.matches('input[data-event-check]')){let r=rid(el.dataset.eventCheck),d=el.dataset.occurrence;if(!r||!isPrivateSchedule(r)||!matches(r,d))return;el.disabled=true;try{await saveRecord({id:r.id,kind:'event',visibility:'private',data:completedEventData(r,d,el.checked)});render()}catch(e){toast(e.message);render()}return}
if(el.matches('input[data-task-check],input[data-date-check]')){let task=el.hasAttribute('data-task-check'),r=rid(task?el.dataset.taskCheck:el.dataset.dateCheck);if(!r||(task&&!taskRecords().some(x=>x.id===r.id)))return;el.disabled=true;try{await saveRecord({id:r.id,kind:'memo',visibility:r.visibility,data:{...r.data,[task?'done':'visited']:el.checked,...(task&&r.visibility==='private'?{completedOn:el.checked?(r.data.done&&r.data.completedOn||today()):''}:{})}});render()}catch(e){toast(e.message);render()}return}
if(!el.matches('input[data-check]'))return;let r=rid(el.dataset.check);if(!r)return;let items=structuredClone(r.data.items),i=Number(el.dataset.index);if(!items[i])return;items[i].done=el.checked;el.disabled=true;try{await saveRecord({id:r.id,kind:'memo',visibility:'shared',data:{...r.data,items}});render()}catch(e){toast(e.message);render()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal)closeModal()});
window.addEventListener('online',()=>{if(cloud&&!ready&&sessionRetryTimer!==null)void retrySavedSession();else if(cloud&&ready)void pull()});
window.addEventListener('storage',e=>{if(ready&&!cloud&&e.key===demoKey){demoLoad();backgroundRender()}});
window.addEventListener('focus',()=>{if(ready&&!modal)backgroundRender();refreshVisible()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshVisible()});
let lastPlannerDate=today();setInterval(()=>{let t=today();if(ready&&!modal&&t!==lastPlannerDate){lastPlannerDate=t;backgroundRender();}},30000);
if('serviceWorker' in navigator&&location.protocol!=='file:')window.addEventListener('load',()=>{
 const sw=navigator.serviceWorker;let hadController=Boolean(sw.controller);
 sw.addEventListener('controllerchange',()=>{if(hadController)toast('새 버전이 준비됐어요. 입력을 마친 뒤 새로고침해 주세요.');hadController=true});
 sw.register('./sw.js',{updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{})
});
void init();
