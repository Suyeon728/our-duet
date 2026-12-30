const vm=require('vm'),fs=require('fs'),assert=require('node:assert/strict');
const el={innerHTML:'',textContent:'',classList:{add(){},remove(){}}};let saved={};const sandbox={console, Date,Math,JSON,Number,String,Boolean,Array,Object,Error,URLSearchParams,structuredClone,crypto:require('crypto').webcrypto,window:{DUET_CONFIG:{},addEventListener(){},scrollTo(){}},navigator:{},location:{protocol:'file:'},localStorage:{getItem:k=>saved[k]||null,setItem:(k,v)=>saved[k]=v},document:{querySelector:()=>el,addEventListener(){}},setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},confirm:()=>true};
sandbox.globalThis=sandbox;vm.createContext(sandbox);
let code=fs.readFileSync(require('node:path').join(__dirname,'..','app.js'),'utf8').replace(/void init\(\);\s*$/,'');
vm.runInContext(code,sandbox);
(async()=>{
await vm.runInContext(`(async()=>{
 ready=true;demoLoad();const d=today(), m=d.slice(0,7); await saveRecord({id:'t',kind:'transaction',visibility:'shared',data:{title:'마트',date:d,amount:50000,flow:'expense',category:'식비',method:'카드',repeat:true}});
 await saveRecord({id:'budget-'+m,kind:'budget',visibility:'shared',data:{amount:100000,month:m}});
 if(ledgerStats(m).spent!==50000 || ledgerStats(shiftMonth(m,1)).spent!==50000)throw Error('ledger repeat');
 if(ledgerStats(m).budget!==100000)throw Error('budget');
 await saveRecord({id:'e',kind:'event',visibility:'private',data:{title:'<script>unsafe</script>',date:d,endDate:d,time:'',repeat:'weekly'}});
 if(eventsOn(d,'private').length!==1 || eventsOn(d,'shared').length!==0 || eventsOn(plusDays(d,7),'private').length!==1)throw Error('calendar filter');
 await saveRecord({id:'memo',kind:'memo',visibility:'shared',data:{title:'장보기',mode:'check',items:[{text:'우유',done:true},{text:'계란',done:false}],pin:true}});
 for(const v of ['home','calendar','ledger','notes','settings']){view=v;render();if(!AP.innerHTML.includes('class="top"'))throw Error('render '+v);if(AP.innerHTML.includes('<script>unsafe</script>'))throw Error('escape')}
 records=[];demoLoad();if(records.length!==4)throw Error('persist');
 await deleteRecord(rid('t'));if(ledgerStats(m).spent!==0)throw Error('delete');
 let g=googleBody({title:'a',date:d,endDate:d,time:'',notes:''});if(g.end.date!==plusDays(d,1))throw Error('google all day end');
 console.log('PASS: local persistence, create/update data model, render five views, calendar filters/weekly repeat, monthly transactions, budgets, delete, HTML escaping, Google all-day conversion');
 })()`,sandbox);
})().catch(e=>{console.error(e);process.exit(1)});
