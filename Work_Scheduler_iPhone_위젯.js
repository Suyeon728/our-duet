// Work Scheduler | Scriptable for iPhone
// Run this script once in Scriptable and sign in with your existing app account.
// The app's public configuration is read as text. Passwords are never stored.
// The widget is read-only; tap it to open the compact task editor.
const APP_URL = "https://suyeon728.github.io/our-duet/";
const SESSION_KEY = "work-scheduler.ios-widget.session.v1";
const REFRESH_MINUTES = 15;

function readSession() {
  try { return Keychain.contains(SESSION_KEY) ? JSON.parse(Keychain.get(SESSION_KEY)) : null; } catch (_) { return null; }
}
function writeSession(s) { Keychain.set(SESSION_KEY, JSON.stringify(s)); }
function removeSession() { if (Keychain.contains(SESSION_KEY)) Keychain.remove(SESSION_KEY); }
function validProject(p) {
  return p && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(p.url)
    && /^sb_publishable_[A-Za-z0-9_-]+$/.test(p.key);
}
async function projectConfig() {
  const req = new Request(APP_URL + "config.js");
  req.timeoutInterval = 15;
  req.onRedirect = () => null;
  const text = await req.loadString();
  const url = text.match(/["']?supabaseUrl["']?\s*:\s*["']([^"']+)["']/);
  const key = text.match(/["']?supabasePublishableKey["']?\s*:\s*["']([^"']+)["']/);
  const p = {url: url ? url[1].replace(/\/$/, "") : "", key: key ? key[1] : ""};
  if (!validProject(p)) throw new Error("웹앱의 Supabase 공개 설정을 확인해 주세요.");
  return p;
}
async function request(p, path, token, body) {
  if (!validProject(p)) throw new Error("프로젝트 설정이 올바르지 않습니다.");
  const req = new Request(p.url + path);
  req.timeoutInterval = 15;
  req.onRedirect = () => null;
  req.headers = { apikey: p.key, Accept: "application/json" };
  if (token) req.headers = {...req.headers, Authorization: "Bearer " + token};
  if (body) {
    req.method = "POST";
    req.headers = {...req.headers, "Content-Type": "application/json"};
    req.body = JSON.stringify(body);
  }
  const raw = await req.loadString();
  const status = req.response.statusCode;
  let value;
  try { value = JSON.parse(raw); } catch (_) { value = null; }
  if (status < 200 || status >= 300 || value === null) {
    const error = new Error("서버 연결 오류 (" + status + ")");
    error.status = status;
    throw error;
  }
  return value;
}
function sessionFrom(p, data, old = null) {
  const id = data.user?.id || old?.id;
  if (!/^[0-9a-f-]{36}$/i.test(id || "") || !data.access_token || !data.refresh_token)
    throw new Error("로그인 정보를 확인할 수 없습니다.");
  const expires = Number(data.expires_at) || (Math.floor(Date.now()/1000) + Number(data.expires_in || 3600));
  return {p, id, access: data.access_token, refresh: data.refresh_token, expires};
}
async function verifyMember(s) {
  const rows = await request(s.p, "/rest/v1/duet_members?select=slot&user_id=eq." + encodeURIComponent(s.id), s.access);
  if (rows.length !== 1 || !["wife", "husband"].includes(rows[0].slot))
    throw new Error("Work Scheduler에 등록된 계정만 사용할 수 있습니다.");
  return rows[0].slot;
}
async function login() {
  const p = await projectConfig();
  const a = new Alert();
  a.title = "Work Scheduler 로그인";
  a.message = "기존 웹앱 계정으로 로그인하세요. 연결 대상: " + p.url + "\n\n홈 화면에 내 할 일 제목이 표시됩니다. 비밀번호는 저장하지 않습니다.";
  a.addTextField("이메일", "");
  a.addSecureTextField("비밀번호", "");
  a.addAction("로그인");
  a.addCancelAction("취소");
  if (await a.presentAlert() !== 0) return null;
  const email = a.textFieldValue(0).trim(), password = a.textFieldValue(1);
  if (!email || !password) throw new Error("이메일과 비밀번호를 입력해 주세요.");
  let data;
  try { data = await request(p, "/auth/v1/token?grant_type=password", null, {email,password}); }
  catch (e) { if (e.status === 400 || e.status === 401) throw new Error("이메일과 비밀번호를 확인해 주세요."); throw e; }
  const s = sessionFrom(p, data);
  await verifyMember(s);
  writeSession(s);
  return s;
}
async function refreshSession(s, force = false) {
  const latest = readSession();
  if (latest && latest.id === s.id && latest.refresh !== s.refresh) s = latest;
  if (!force && s.expires * 1000 > Date.now() + 120000) return s;
  try {
    const data = await request(s.p, "/auth/v1/token?grant_type=refresh_token", null, {refresh_token:s.refresh});
    const next = sessionFrom(s.p, data, s);
    if (next.id !== s.id) throw new Error("로그인 계정이 바뀌었습니다.");
    const current=readSession();
    // Never resurrect a session after manual sign-out.
    if(!current || current.id!==s.id) throw new Error("로그인 상태가 변경되었습니다.");
    if(current.refresh!==s.refresh) return current;
    writeSession(next);
    return next;
  } catch (e) {
    const current = readSession();
    if (current && current.id === s.id && current.refresh !== s.refresh) return current;
    if ([400,401,403].includes(e.status)) {
      removeSession();
      throw new Error("Scriptable에서 다시 로그인해 주세요.");
    }
    throw e;
  }
}
function dateKey(d) {
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function plusDays(d,n) {
  const t=new Date(d+"T12:00:00");t.setDate(t.getDate()+n);return dateKey(t);
}
function matches(d,date) {
  if (!d.date || date<d.date) return false;
  if (d.repeat==="daily") return true;
  if (d.repeat==="weekly") return new Date(date+"T12:00:00").getDay()===new Date(d.date+"T12:00:00").getDay();
  if (d.repeat==="monthly") return date.slice(8)===d.date.slice(8);
  if (d.repeat==="yearly") return date.slice(5)===d.date.slice(5);
  return date<=(d.endDate||d.date);
}
function widgetTasks(records, owner, slot, today) {
  let rows=[],done=0,future=0;
  for (const r of records) {
    if(r.created_by!==owner || r.visibility!=="private") continue;
    const d=r.data||{};
    const title=String(d.title||"").trim(); if(!title)continue;
    if(r.kind==="memo"&&d.mode==="task"&&d.assignee===slot) {
      const base=d.due||(r.created_at?dateKey(new Date(r.created_at)):today);
      if(d.done){if((d.completedOn||base)===today)done++;continue;}
      if(base>today){future++;continue;}
      rows.push({title,date:base,created:r.created_at||""});
    } else if(r.kind==="event"&&d.mode!=="workout"&&d.mode!=="mealplan"&&d.date) {
      if(d.repeat&&d.repeat!=="none"){
        // Same legacy recurrence window as the web task list.
        for(let i=-7;i<=0;i++){
          const date=plusDays(today,i);
          if(!matches(d,date))continue;
          if((d.doneDates||[]).includes(date)){if(date===today)done++;}
          else rows.push({title,date,created:r.created_at||""});
        }
      }else{
        if(d.done){if((d.completedOn||d.date)===today)done++;continue;}
        if(d.date>today){future++;continue;}
        rows.push({title,date:d.date,created:r.created_at||""});
      }
    }
  }
  rows.sort((a,b)=>a.created.localeCompare(b.created)||a.title.localeCompare(b.title));
  return {rows,done,future};
}
async function loadTasks(s) {
  const slot=await verifyMember(s), rows=[];
  for(let offset=0;;offset+=500){
    const path="/rest/v1/duet_records?select=id,kind,visibility,data,created_by,created_at"+
      "&visibility=eq.private&created_by=eq."+encodeURIComponent(s.id)+
      "&kind=in.(memo,event)&order=created_at.asc,id.asc&limit=500&offset="+offset;
    const page=await request(s.p,path,s.access);
    if(!Array.isArray(page))throw new Error("기록을 읽을 수 없습니다.");
    rows.push(...page);
    if(page.length<500)break;
  }
  return widgetTasks(rows,s.id,slot,dateKey(new Date()));
}
async function getTasks(s) {
  s=await refreshSession(s);
  try { return await loadTasks(s); }
  catch(e) { if(e.status!==401)throw e; return loadTasks(await refreshSession(s,true)); }
}
const BG="#F4F6F1", INK="#27332D", ACCENT="#50685D", MUTED="#78867C";
function addText(w,text,size,color,bold=false){
  const t=w.addText(text);
  t.font=bold?Font.semiboldSystemFont(size):Font.systemFont(size);
  t.textColor=new Color(color);
  t.lineLimit=1;
  t.minimumScaleFactor=0.8;
  return t;
}
function baseWidget(){
  const w=new ListWidget();
  w.backgroundColor=new Color(BG);
  w.setPadding(13,15,13,15);
  w.refreshAfterDate=new Date(Date.now()+REFRESH_MINUTES*60000);
  w.url=APP_URL+"?widget=tasks";
  return w;
}
function messageWidget(message, detail){
  const w=baseWidget();
  w.url="scriptable:///run?scriptName="+encodeURIComponent(Script.name());
  addText(w,"WORK SCHEDULER",10,ACCENT,true);
  w.addSpacer(10);
  const t=addText(w,message,15,INK,true);t.lineLimit=2;
  if(detail){w.addSpacer(6);const d=addText(w,detail,11,MUTED);d.lineLimit=2;}
  w.addSpacer();
  return w;
}
function taskWidget(data){
  const family=config.widgetFamily||"medium", limit=family==="small"?3:family==="large"?10:4;
  const w=baseWidget();
  const d=new Date(),week=["일","월","화","수","목","금","토"][d.getDay()];
  const header=w.addStack();header.centerAlignContent();
  addText(header,"내 할 일",15,INK,true);header.addSpacer();
  addText(header,d.getMonth()+1+"/"+d.getDate()+" "+week,10,MUTED);
  w.addSpacer(5);
  const state=w.addStack();state.centerAlignContent();
  addText(state,data.rows.length+"개 남음",19,ACCENT,true);state.addSpacer();
  if(family!=="small")addText(state,"오늘 "+data.done+"개 완료",11,MUTED);
  w.addSpacer(8);
  for(const row of data.rows.slice(0,limit)){
    const line=w.addStack();line.centerAlignContent();
    addText(line,"○",14,ACCENT,true);line.addSpacer(6);addText(line,row.title,12,INK);
    w.addSpacer(3);
  }
  if(!data.rows.length){w.addSpacer(5);addText(w,"✓ 오늘 할 일 완료",12,ACCENT,true);}
  w.addSpacer();
  const footer=w.addStack();footer.centerAlignContent();
  const remaining=data.rows.length-limit;
  addText(footer,remaining>0?"+"+remaining+"개 더 보기":family==="small"?data.done+"개 완료":"Work Scheduler",9,MUTED);
  footer.addSpacer();
  if(family!=="small")addText(footer,String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"),9,MUTED);
  return w;
}
async function main(){
  let s=readSession();
  try {
    if(!config.runsInWidget){
      if(s){
        const a=new Alert();a.title="Work Scheduler";a.message="기존 로그인 세션을 사용합니다.";
        a.addAction("위젯 미리보기");a.addAction("다른 계정 로그인");a.addDestructiveAction("이 위젯 로그아웃");a.addCancelAction("닫기");
        const choice=await a.presentAlert();
        if(choice===-1)return;
        if(choice===2){removeSession();return;}
        if(choice===1){removeSession();s=null;}
      }
      if(!s)s=await login();
      if(!s)return;
    }
    if(!s){Script.setWidget(messageWidget("로그인 필요","Scriptable에서 한 번 실행"));return;}
    const data=await getTasks(s);
    const widget=taskWidget(data);
    if(config.runsInWidget)Script.setWidget(widget);
    else await widget.presentMedium();
  }catch(e){
    const missing=!readSession();
    const message=missing?"로그인 필요":"연결 확인";
    const detail=missing?"Scriptable에서 다시 실행해 주세요.":"네트워크 연결 후 자동 갱신됩니다.";
    if(config.runsInWidget)Script.setWidget(messageWidget(message,detail));
    else {const a=new Alert();a.title=message;a.message=e.message||detail;a.addAction("확인");await a.presentAlert();}
  }
}
await main();
Script.complete();
