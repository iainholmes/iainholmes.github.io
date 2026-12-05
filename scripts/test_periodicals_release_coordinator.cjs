'use strict';
const assert=require('node:assert/strict'),x=require('./periodicals-release-coordinator.cjs');
const base='a'.repeat(40),head='b'.repeat(40),repo={full_name:'iainholmes/iainholmes.github.io'};
const pr={number:1,state:'open',draft:false,user:{login:'iainholmes'},head:{ref:'review/periodicals-workbook-2026-12-04',sha:head,repo},base:{ref:'master',repo},body:'Periodicals-Release: workbook 2026-12-04 '+base+' '+head};
const c=x.handoff(pr);assert(c);assert.equal(c.base,base);assert.equal(c.head,head);
for(const patch of [{draft:true},{state:'closed'},{user:{login:'someone'}},{body:''},{body:pr.body+'\n'+pr.body},{head:{...pr.head,sha:'c'.repeat(40)}},{head:{...pr.head,repo:{full_name:'fork/repo'}}},{base:{...pr.base,ref:'other'}}])assert.equal(x.handoff({...pr,...patch}),null);
assert.equal(x.branchInfo('review/periodicals-workbook-2026-02-30'),null);
assert.equal(x.due(c,'2026-12-04T12:59:59Z'),false);assert.equal(x.due(c,'2026-12-04T13:00:00Z'),true);
assert.equal(x.due(c,'2026-12-05T12:00:00Z'),true);
assert.equal(x.due({...c,date:'2026-12-05'},'2026-12-05T18:00:00Z'),false);
const runs=x.required(c).map((name,id)=>({name,id,event:'pull_request',head_sha:head,head_branch:c.ref,head_repository:repo,status:'completed',conclusion:'success'}));
assert(x.green(c,runs));assert(!x.green(c,runs.slice(1)));assert(!x.green(c,[...runs,{...runs[0],id:100,conclusion:'failure'}]));assert(!x.green(c,runs.map(v=>({...v,head_sha:base}))));
const html=(dates)=>'<script id="challenge-data">'+JSON.stringify({editions:dates.map(date=>({date,questions:Array(8).fill({})}))})+'</script>';
const artwork=(o)=>'var archive='+JSON.stringify(o,null,2)+';if(typeof module';
const old={'cp:2026-11-27':{date:'2026-11-27',key:'cp',frozen:'old'}},next={...old,'cp:2026-12-04':{date:'2026-12-04',key:'cp',frozen:'new'}};
const paths=[c.file,'personal-updates/index.html','personal-updates/issue-mark-archive.js'];
const read=(side,p)=>p===c.file?html(side==='base'?['2026-11-27']:['2026-11-27','2026-12-04']):artwork(side==='base'?old:next);
assert(x.scope(c,paths,read));assert.throws(()=>x.scope(c,[...paths,'rupert/index.html'],read),/Unauthorized|unauthorized/);
assert.throws(()=>x.scope(c,paths,(side,p)=>side==='head'&&p===c.file?html(['2026-12-04']):read(side,p)),/historical record changed/);
assert.throws(()=>x.scope(c,paths,(side,p)=>side==='head'&&p===paths[2]?artwork({...next,'cp:2026-11-27':{...old['cp:2026-11-27'],frozen:'changed'}}):read(side,p)),/historical record changed/);
// Rehearse the real, already-published December 4 releases without moving refs.
const cp=require('node:child_process');
const cases=[
 ['field-brief','4d3942896a0aaafb4f54c0d3b2b81b82251744d4','c9fa08b8d41763802cdd12969a3325c09f7d2552'],
 ['workbook','c9fa08b8d41763802cdd12969a3325c09f7d2552','09674185664dcaf149485d3d71b9eff8a085aaa9'],
 ['loblolly','297179274bf478ddc82e6c07246820c2af6ccb05','c4983060c5af7c3d193fa945d8f82c9743f158fa']
];
const git=(...args)=>cp.execFileSync('git',args,{encoding:'utf8',maxBuffer:32e6});
for(const [publication,b,h] of cases){
 const info=x.branchInfo('review/periodicals-'+publication+'-2026-12-04');
 const paths=git('diff','--name-only',b,h).trim().split('\n');
 assert(x.scope(info,paths,(side,p)=>git('show',(side==='base'?b:h)+':'+p)),publication+' real historical append');
}
(async()=>{
 let calls=[],reads=0;
 const call=async(method,resource)=>{calls.push(method+' '+resource);if(method==='POST')return {status:'queued'};return ++reads===1?{commit:base,status:'built'}:{commit:head,status:'built',url:'mock-build'};};
 const result=await x.deploy(head,paths,{call,getMaster:async()=>head,verify:async()=>true,pause:async()=>{}});
 assert.equal(result.state,'verified-live');assert.equal(calls.filter(v=>v==='POST /pages/builds').length,1);
 calls=[];reads=0;
 await assert.rejects(x.deploy(head,paths,{call,getMaster:async()=>base,verify:async()=>true,pause:async()=>{}}),/Master advanced/);
 assert.equal(calls.filter(v=>v.startsWith('POST')).length,0);
 let retried=0;const existing=async()=>({commit:head,status:'built',url:'mock-build'});
 await assert.rejects(x.deploy(head,paths,{call:existing,getMaster:async()=>head,verify:async()=>{retried++;return false;},pause:async()=>{}}),/not verified/);
 assert.equal(retried,12);
 console.log('Guarded coordinator: exact handoff, owner, date/cadence, exact-head CI, append-only archives, all three real December 4 release rehearsals and Pages request/retry/fail-closed simulations passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
