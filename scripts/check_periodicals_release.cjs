/* Read-only local release preflight. This never integrates or publishes content. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const fixture=require('./fixtures/art-originality.cjs'),root=fixture.root;
const common=['test_publishing.cjs','test_hub_metadata.cjs','test_periodicals.cjs','test_issue_marks.cjs','test_art_originality.cjs'];
const publications={
 workbook:['test_workbook_learning.cjs','test_workbook_marks.cjs','test_workbook_cadence.cjs'],
 loblolly:['test_ll_source_evidence.cjs','test_ll_publication_layout.cjs','test_reading_exhibits.cjs','test_editorial_folio.cjs','test_notebook.cjs','test_methods_directory.cjs','test_field_register.cjs','test_ll_editorial_recovery.cjs'],
 'field-brief':['test_field_brief_operations.cjs','test_field_brief_live_verification.cjs','test_field_brief_cover_originality.cjs','test_field_brief_order.cjs','test_field_brief_relevance.cjs','test_field_brief_editorial_cover.cjs']
};
function run(publication){
 if(!Object.hasOwn(publications,publication)&&publication!=='all')throw Error('Usage: node scripts/check_periodicals_release.cjs workbook|loblolly|field-brief|all');
 const gitDir=cp.execFileSync('git',['rev-parse','--absolute-git-dir'],{cwd:root,encoding:'utf8'}).trim();
 // Fail before expensive tests if any immutable baseline is unavailable.
 for(const revision of ['68490dbc4a62fbbdb813dafb04e1ef7fc45f93e5',fixture.baseline,'bc7627e','53a0aa4','03977d6'])cp.execFileSync('git',['cat-file','-e',revision+'^{commit}'],{cwd:root,stdio:'pipe'});
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'periodicals-release-'));
 try{
  fixture.copySite(root,temp);
  for(const dependency of ['desk','docs'])fs.cpSync(path.join(root,dependency),path.join(temp,dependency),{recursive:true});
  const env={...process.env,GIT_DIR:gitDir,GIT_WORK_TREE:temp,PERIODICALS_TEST_GIT_ROOT:root};
  const tests=[...new Set([...common,...(publication==='all'?Object.values(publications).flat():publications[publication]),'test_art_append_growth.cjs'])];
  const results=[];
  for(const test of tests){
   const started=Date.now(),result=cp.spawnSync(process.execPath,['scripts/'+test],{cwd:temp,env,encoding:'utf8',maxBuffer:16e6});
   if(result.status!==0)throw Error(test+' failed; source checkout was not changed.\n'+result.stdout+result.stderr);
   results.push({test,milliseconds:Date.now()-started});
  }
  return {result:'passed',publication,checks:results,publicationVerified:false,note:'Local contracts passed. Rendered review, current-master reconciliation, hosted CI, Pages and live parity are separate release stages.'};
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
}
module.exports={run,common,publications};
if(require.main===module){try{console.log(JSON.stringify(run(process.argv[2]),null,2));}catch(e){console.error(e.message);process.exitCode=1;}}
