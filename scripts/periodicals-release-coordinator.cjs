'use strict';
// Trusted master-side release coordinator. No candidate code executes with write
// permissions. An explicit exact-head editorial handoff and green hosted checks
// are both mandatory; draft or stale candidates are never published.
const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict');
function eastern(now){
 const x=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)).filter(z=>z.type!=='literal').map(z=>[z.type,z.value]));
 return {date:x.year+'-'+x.month+'-'+x.day,minute:+x.hour*60+(+x.minute)};
}
const repo='iainholmes/iainholmes.github.io',hub='personal-updates/index.html',marks='personal-updates/issue-mark-archive.js';
const config={
 'field-brief':{key:'fb',file:'daily-watchlist-5/index.html',registry:'briefing-data',hour:8,files:['daily-watchlist-5/artwork.js','daily-watchlist-5/artwork-archive.js','personal-updates/issue-marks.js']},
 workbook:{key:'cp',file:'daily-econ-challenge/index.html',registry:'challenge-data',hour:8,files:['personal-updates/issue-marks.js']},
 loblolly:{key:'sp',file:'weekly-economics-environment/index.html',hour:15,files:['weekly-economics-environment/editorial-decisions.json','weekly-economics-environment/field-register-history.json','weekly-economics-environment/notebook/index.html','weekly-economics-environment/notebook/reviews.json','weekly-economics-environment/reading-arrangements.cjs','weekly-economics-environment/reading-feature-inventory.json','weekly-economics-environment/source-evidence.json','weekly-economics-environment/source-review.json','weekly-economics-environment/reading-compositions.json','weekly-economics-environment/reading-feature-dossiers.cjs','weekly-economics-environment/reading-feature-clarifications.cjs','personal-updates/issue-marks.js']}
};
const candidateName='Periodicals publication candidate',sharedName='Workbook release guard',llName='Loblolly & Logit rendered layout';
const sha=s=>/^[a-f0-9]{40}$/.test(s||'');
const validDate=s=>/^\d{4}-\d\d-\d\d$/.test(s||'')&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
function branchInfo(ref){
 const m=String(ref).match(/^review\/periodicals-(field-brief|workbook|loblolly)-(\d{4}-\d\d-\d\d)$/);
 return m&&validDate(m[2])?{publication:m[1],date:m[2],...config[m[1]]}:null;
}
function handoff(pr,owner='iainholmes'){
 const info=branchInfo(pr.head?.ref);
 if(!info||pr.state!=='open'||pr.draft||pr.user?.login!==owner||pr.head?.repo?.full_name!==repo||pr.base?.repo?.full_name!==repo||pr.base?.ref!=='master'||!sha(pr.head.sha))return null;
 const lines=String(pr.body||'').split(/\r?\n/).filter(l=>l.startsWith('Periodicals-Release:'));
 if(lines.length!==1)return null;
 const m=lines[0].match(/^Periodicals-Release: (field-brief|workbook|loblolly) (\d{4}-\d\d-\d\d) ([a-f0-9]{40}) ([a-f0-9]{40})$/);
 if(!m||m[1]!==info.publication||m[2]!==info.date||m[4]!==pr.head.sha)return null;
 return {...info,base:m[3],head:m[4],number:pr.number,ref:pr.head.ref};
}
function due(info,now){
 const t=eastern(now);
 return validDate(info.date)&&info.date<=t.date&&(info.publication==='field-brief'||new Date(info.date+'T12:00:00Z').getUTCDay()===5)&&(info.date<t.date||t.minute>=info.hour*60);
}
function registry(html,id){
 const m=html.match(new RegExp('<script[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)<\\/script>'));
 if(!m)throw Error('Missing registry '+id);
 return JSON.parse(m[1]);
}
function artwork(s){
 const begin=s.indexOf('archive={'),end=s.lastIndexOf('\n};if(typeof module');
 if(begin<0||end<0)throw Error('Unrecognized artwork registry');
 return JSON.parse(s.slice(begin+8,end+2));
}
function editions(info,s){
 const pairs=info.registry?registry(s,info.registry).editions.map(x=>[x.date,x]):[...s.matchAll(/<section class="edition"[^>]*data-edition="([^"]+)"[^>]*>[\s\S]*?(?=<section class="edition"|<\/main>)/g)].map(x=>[x[1],x[0]]);
 assert(pairs.length&&pairs.every(([d])=>validDate(d))&&new Set(pairs.map(x=>x[0])).size===pairs.length,'Invalid canonical edition dates');
 return Object.fromEntries(pairs);
}
function unchanged(before,after,label){
 for(const k of Object.keys(before))assert.deepEqual(after[k],before[k],label+' historical record changed '+k);
}
function exactlyNew(before,after,key,label){
 unchanged(before,after,label);assert.deepEqual(Object.keys(after).filter(k=>!Object.hasOwn(before,k)),[key],label+' must append exactly '+key);
}
function scope(info,paths,read){
 const allowed=new Set([info.file,hub,marks,...info.files]);
 assert(paths.length>0&&paths.every(p=>allowed.has(p)),'Unrelated or unauthorized release paths: '+paths.filter(p=>!allowed.has(p)).join(', '));
 for(const p of [info.file,hub,marks])assert(paths.includes(p),'Missing release path '+p);
 const before=editions(info,read('base',info.file)),after=editions(info,read('head',info.file));
 assert(Object.keys(before).sort().at(-1)<info.date,'Historical gap, duplicate or non-forward publication');
 exactlyNew(before,after,info.date,'Edition archive');
 const a=artwork(read('base',marks)),b=artwork(read('head',marks)),key=info.key+':'+info.date;
 exactlyNew(a,b,key,'Cover registry');assert(b[key].frozen&&b[key].key===info.key&&b[key].date===info.date,'Invalid dated cover');
 if(info.registry){const row=after[info.date];assert.equal(info.key==='fb'?row.stories?.length:row.questions?.length,info.key==='fb'?5:8,'Incomplete new edition');}
 else assert.equal((after[info.date].match(/<article class="entry"/g)||[]).length,5,'Incomplete new L&L edition');
 if(info.key==='fb'){
  const p='daily-watchlist-5/artwork-archive.js',a=artwork(read('base',p)),b=artwork(read('head',p));
  assert.deepEqual(b.legacy,a.legacy,'Legacy story plates changed');exactlyNew(a.issues,b.issues,info.date,'Story artwork');
 }
 if(info.key==='sp'){
  for(const [p,k] of [['notebook/reviews.json','reviews'],['field-register-history.json','entries'],['source-evidence.json','readings'],['editorial-decisions.json','readings']]){
   const a=JSON.parse(read('base','weekly-economics-environment/'+p))[k],b=JSON.parse(read('head','weekly-economics-environment/'+p))[k];unchanged(a,b,p);
  }
  const a=registry(read('base',info.file),'field-studies'),b=registry(read('head',info.file),'field-studies');exactlyNew(a,b,info.date,'Field Study');
 }
 return true;
}
function required(info){return [candidateName,sharedName,...(info.key==='sp'?[llName]:[])];}
function green(info,runs){
 return required(info).every(name=>{
  const matches=runs.filter(x=>x.name===name&&x.event==='pull_request'&&x.head_sha===info.head&&x.head_branch===info.ref&&x.head_repository?.full_name===repo).sort((a,b)=>b.id-a.id);
  return matches[0]?.status==='completed'&&matches[0]?.conclusion==='success';
 });
}
const git=(...args)=>cp.execFileSync('git',args,{encoding:'utf8',maxBuffer:32e6}).trimEnd();
const fetchHead=ref=>git('fetch','--no-tags','origin',ref);
const readAt=(s,p)=>cp.execFileSync('git',['show',s+':'+p],{encoding:'utf8',maxBuffer:32e6});
const diff=(base,head)=>git('diff','--name-only',base,head).split('\n').filter(Boolean);
function inspectGit(info){
 assert(sha(info.base)&&sha(info.head),'Invalid SHAs');
 fetchHead('refs/heads/master');fetchHead('refs/heads/'+info.ref);
 assert.equal(git('rev-parse','FETCH_HEAD'),info.head,'Candidate branch advanced');
 assert.equal(git('merge-base',info.base,info.head),info.base,'Candidate is not a fast-forward');
 return scope(info,diff(info.base,info.head),(side,p)=>readAt(info[side],p));
}
async function api(method,resource,body){
 const token=process.env.GITHUB_TOKEN;assert(token,'Missing scoped GitHub token');
 const res=await fetch('https://api.github.com/repos/'+repo+resource,{method,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json','User-Agent':'periodicals-release-coordinator'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
 if(!res.ok)throw Error(method+' '+resource+' HTTP '+res.status+': '+(await res.text()).slice(0,400));
 return res.status===204?null:res.json();
}
const master=async()=> (await api('GET','/git/ref/heads/master')).object.sha;
async function pagesConfig(){const p=await api('GET','/pages');assert(p.build_type==='legacy'&&p.source?.branch==='master'&&p.source?.path==='/','Pages is not configured for master/root branch publication; stop before integration');return p;}
async function publishedBytes(head,paths){
 for(const p of paths){
  const url='https://iainholmes.github.io/'+p+'?release_verify='+head;
  const res=await fetch(url,{headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(25000)});
  if(!res.ok||!Buffer.from(await res.arrayBuffer()).equals(cp.execFileSync('git',['show',head+':'+p],{maxBuffer:32e6})))return false;
 }
 return true;
}
async function deploy(head,paths,{request=true,call=api,getMaster=master,verify=publishedBytes,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 // GITHUB_TOKEN ref updates do not trigger branch-based Pages automatically.
 // Explicitly request the build, then independently verify exact live bytes.
 let latest=await call('GET','/pages/builds/latest');
 if(request&&(latest.commit!==head||latest.status==='errored')){
  if(await getMaster()!==head)throw Error('Master advanced before Pages build request; never deploy a stale revision');
  await call('POST','/pages/builds');
 }
 for(let i=0;i<12;i++){
  if(await getMaster()!==head)throw Error('Master advanced during deployment; independent watchdog must verify current canonical release');
  latest=await call('GET','/pages/builds/latest');
  if(latest.commit===head&&latest.status==='built'&&await verify(head,paths)){
   assert.equal(await getMaster(),head,'Master advanced during public byte verification');
   return {state:'verified-live',head,paths,build:latest.url,backup:'separate publisher operation'};
  }
  if(latest.commit===head&&latest.status==='errored')throw Error('Pages build failed for '+head);
  if(i<11)await pause(15000);
 }
 throw Error('Pages deployment not verified; checkpoint is integrated, retry deployment only');
}
async function coordinate(){
 assert.equal(process.env.GITHUB_REPOSITORY,repo,'Wrong repository');
 await pagesConfig(); // read-only capability check even on no-op runs
 const open=await api('GET','/pulls?state=open&base=master&per_page=100'),now=new Date();
 const candidates=open.map(p=>handoff(p)).filter(Boolean).filter(x=>due(x,now)).sort((a,b)=>a.date.localeCompare(b.date)||a.number-b.number);
 const current=await master();
 for(const c of candidates){
  if(c.base!==current){console.log('Stale base; publisher must reconcile exact dated append',c.number);continue;}
  const runs=(await api('GET','/actions/runs?head_sha='+c.head+'&per_page=100')).workflow_runs;
  if(!green(c,runs)){console.log('Mandatory hosted checks pending/failed',c.number);continue;}
  inspectGit(c);
  const fresh=handoff(await api('GET','/pulls/'+c.number));
  assert(fresh&&fresh.head===c.head&&fresh.base===c.base&&fresh.ref===c.ref,'Release authorization changed');
  assert.equal(await master(),c.base,'Master advanced; reconcile instead of merging');
  // Exact non-force fast-forward. A concurrent divergent write is rejected.
  await api('PATCH','/git/refs/heads/master',{sha:c.head,force:false});
  assert.equal(await master(),c.head,'Integrated head not canonical');
  console.log(JSON.stringify({state:'integrated',head:c.head,publication:c.publication,date:c.date}));
  console.log(JSON.stringify(await deploy(c.head,diff(c.base,c.head))));
  return;
 }
 // Recovery after a terminated run between fast-forward and verified deployment.
 // Only repair the exact currently canonical, explicitly authorized release.
 const closed=await api('GET','/pulls?state=closed&base=master&sort=updated&direction=desc&per_page=30');
 const previous=closed.find(p=>p.merged_at&&p.head?.sha===current&&handoff({...p,state:'open'}));
 if(previous){
  const c=handoff({...previous,state:'open'});
  fetchHead('refs/heads/master');
  console.log(JSON.stringify(await deploy(current,diff(c.base,c.head))));
 }else if(process.env.GITHUB_EVENT_NAME==='push'){
  // One infrastructure-installation smoke test: request a build of the already
  // canonical site, never move a ref or generate an edition.
  fetchHead('refs/heads/master');assert.equal(await master(),current,'Master advanced before smoke test');
  await api('POST','/pages/builds');
  console.log(JSON.stringify(await deploy(current,[config['field-brief'].file,config.workbook.file,config.loblolly.file,hub,marks,'daily-watchlist-5/artwork-archive.js','weekly-economics-environment/notebook/index.html'],{request:false})));
 }else console.log(JSON.stringify({state:'no-approved-current-base-candidate',master:current}));
}
if(require.main===module){
 if(process.argv[2]==='--candidate'){
  const event=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')),pr=event.pull_request,info=branchInfo(pr.head.ref);
  if(!info)throw Error('Not a standard candidate branch');
  const c=handoff(pr);if(!c)throw Error('Ready PR requires exact Periodicals-Release handoff');
  assert.equal(c.base,pr.base.sha,'Candidate base is stale');
  inspectGit(c);console.log('Exact-head append and scope verified',c.publication,c.date);
 }else coordinate().catch(e=>{console.error(e.message);process.exitCode=1});
}
module.exports={branchInfo,handoff,due,artwork,editions,scope,required,green,config,deploy};
