/* Private structural rehearsal only. Never imported by a publisher/runtime.
 * Reuse already inspected source examples to exercise contracts, not to create
 * scientific reviews. These files live only in the disposable test checkout. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
module.exports=function({dir,previous,date,journal,edition}){
 const file=p=>path.join(dir,'weekly-economics-environment',p),read=p=>fs.readFileSync(file(p),'utf8'),write=(p,s)=>fs.writeFileSync(file(p),s);
 const parse=(s,id)=>JSON.parse(s.match(new RegExp('id="'+id+'">([\\s\\S]*?)</script>'))[1]);
 const replace=(s,id,value)=>s.replace(new RegExp('(id="'+id+'">)[\\s\\S]*?(</script>)'),(_,a,b)=>a+'\n'+JSON.stringify(value,null,2)+'\n'+b);
 const remap=value=>JSON.parse(JSON.stringify(value).replaceAll(previous,date));
 const original=JSON.parse(read('editorial-decisions.json')),decisions=structuredClone(original);
 const ids=[...edition.matchAll(/<article class="entry"[^>]*id="([^"]+)"/g)].map(m=>m[1]);
 for(const id of ids){const oldId=id.replace(date,previous);decisions.readings[id]=remap(original.readings[oldId]);}
 decisions.heronReviews[date]=remap(original.heronReviews[previous]);
 decisions.heronReviews[date].reviewedOn=date;decisions.heronReviews[date].reviewer='Private structural fixture; not a new source review';
 write('editorial-decisions.json',JSON.stringify(decisions,null,2));
 const companion=parse(journal,'companion-data');companion[date]=remap(companion[previous]);journal=replace(journal,'companion-data',companion);
 // Preserve the five distinct arrangements from the inspected source example.
 // This adapter exists only in the disposable fixture and requires every new ID.
 const mapping=Object.fromEntries(ids.map(id=>[id,id.replace(date,previous)]));
 write('reading-arrangements.cjs',read('reading-arrangements.cjs')+'\n;{const original=module.exports;const aliases='+JSON.stringify(mapping)+';const wrapped=tools=>{const rows=original(tools);for(const [id,prior]of Object.entries(aliases))rows[id]=rows[prior];return rows;};wrapped.authored=original.authored;module.exports=wrapped;}\n');
 // Retain the real Methods directory; no new concepts or references are claimed.
 const reviews=JSON.parse(read('notebook/reviews.json')),review=remap(reviews.reviews[previous]);
 review.reviewedOn=date;review.added=[];review.revisited=[];review.candidates=review.candidates.map(c=>({...c,decision:c.decision==='add'?'covered':c.decision}));
 review.note='Private structural fixture reuses inspected examples to exercise publication validation; it is not an editorial edition or source review.';
 review.secondReview='Private repeated-growth fixture: this is a structural rehearsal of previously inspected examples with no new research or concept contributions. It must never enter a public publication.';
 reviews.reviews[date]=review;write('notebook/reviews.json',JSON.stringify(reviews,null,2));
 write('index.html',journal);
 // The clone has the same substantive components and source documents. Bind
 // their private IDs through the unchanged fingerprint gate; do not invent facts.
 const evidence=JSON.parse(read('source-evidence.json'));
 const inventory=JSON.parse(cp.execFileSync(process.execPath,['-e',"const fs=require('fs');console.log(JSON.stringify(require('./weekly-economics-environment/source-evidence.cjs').inventory(fs.readFileSync('weekly-economics-environment/index.html','utf8'))))"],{cwd:dir,encoding:'utf8'}));
 for(const reading of inventory.filter(r=>r.edition===date)){
  const prior=reading.id.replace(date,previous),record=remap(evidence.readings[prior]);record.edition=date;record.historical=false;
  for(const component of reading.components){const entry=record.components.find(c=>c.id===component.id);if(!entry)throw Error('Private fixture lacks inspected source component '+reading.id+'/'+component.id);entry.sha256=component.sha256;entry.verification.reviewer='Private structural fixture; not a new source review';}
  evidence.readings[reading.id]=record;
 }
 write('source-evidence.json',JSON.stringify(evidence,null,2));return journal;
};
