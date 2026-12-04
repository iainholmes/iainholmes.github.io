/* Rehearse legitimate growth without touching production files or .git. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),assert=require('node:assert/strict'),fx=require('./fixtures/art-originality.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'periodicals-growth-')),before=fx.currentHistory(fx.root),outputs=fx.snap(fx.root);
try{
 fx.copySite(fx.root,dir);const first=fx.append(dir);
 // Rehearse another release across an annual-volume boundary as well.
 let date=(Number(first.date.slice(0,4))+1)+'-01-01';while(new Date(date+'T12:00:00Z').getUTCDay()!==5)date=fx.addDays(date,1);
 const growth=fx.append(dir,['fb','cp','sp'],{date});let checks=fx.assertHistory(growth.after,before);
 checks+=fx.assertHistory(growth.after,first.after);
 for(const kind of ['brief','workbook','journal']){assert.equal(Object.keys(growth.after[kind]).length,Object.keys(before[kind]).length+2);checks++;}
 // Run the actual permanent suites on the augmented files, not a mocked result.
 const gitRoot=process.env.PERIODICALS_TEST_GIT_ROOT||fx.root;
 const env={...process.env,PERIODICALS_TEST_GIT_ROOT:gitRoot,GIT_DIR:cp.execFileSync('git',['rev-parse','--absolute-git-dir'],{cwd:gitRoot,encoding:'utf8'}).trim(),GIT_WORK_TREE:dir};delete env.SHELF_FIXTURE;
 for(const test of ['test_art_originality.cjs','test_workbook_marks.cjs','test_ll_source_evidence.cjs','test_ll_editorial_recovery.cjs','test_methods_directory.cjs'])process.stdout.write(cp.execFileSync(process.execPath,['scripts/'+test],{cwd:dir,env,encoding:'utf8',stdio:'pipe'}));
 // Missing or stale editorial evidence still fails before artifact writes.
 const gateCases=[
  ['weekly-economics-environment/index.html',s=>{const value=fx.data(s,'companion-data');delete value[growth.date];return fx.replaceData(s,'companion-data',value);},/explicit companion-data/],
  ['weekly-economics-environment/editorial-decisions.json',s=>{const value=JSON.parse(s);delete value.heronReviews[growth.date];return JSON.stringify(value);},/complete the dated editorial decision/],
  ['weekly-economics-environment/source-evidence.json',s=>{const value=JSON.parse(s),id=Object.keys(value.readings).find(id=>id.startsWith(growth.date));value.readings[id].components[0].sha256='0'.repeat(64);return JSON.stringify(value);},/content changed since source review/],
  ['weekly-economics-environment/notebook/reviews.json',s=>{const value=JSON.parse(s);delete value.reviews[growth.date];return JSON.stringify(value);},/missing documented review/]
 ];
 for(const [file,mutate,error]of gateCases){const original=fx.read(dir,file);try{fx.write(dir,file,mutate(original));const snapshot=fx.snap(dir);assert.throws(()=>fx.prepare(dir),error);assert.deepEqual(fx.snap(dir),snapshot,'rejected editorial evidence writes no publication artifact');checks+=2;}finally{fx.write(dir,file,original);}}
 // The actual permanent test command must still fail on serialized mutations.
 const mutationCases=[
  ['personal-updates/issue-mark-archive.js',s=>{const pins=fx.load(s);pins['cp:2026-10-08'].frozen+='<!-- unauthorized test mutation -->';return 'module.exports='+JSON.stringify(pins);}],
  ['daily-econ-challenge/index.html',s=>{const payload=fx.data(s,'challenge-data');payload.editions[0].questions[0].stem+=' Unauthorized test mutation.';return fx.replaceData(s,'challenge-data',payload);}],
  ['weekly-economics-environment/index.html',s=>{const original=fx.editions(s)['2026-10-23'];return s.replace(original,original.replace('data-title="','data-title="UNAUTHORIZED '));}],
  ['weekly-economics-environment/index.html',s=>{const field=fx.data(s,'field-studies');field['2026-10-23'].html+='<!-- unauthorized test mutation -->';return fx.replaceData(s,'field-studies',field);}]
 ];
 for(const [file,mutate]of mutationCases){const original=fx.read(dir,file);try{fx.write(dir,file,mutate(original));assert.throws(()=>cp.execFileSync(process.execPath,['scripts/test_art_originality.cjs'],{cwd:dir,env,encoding:'utf8',stdio:'pipe'}),/immutable/,'permanent suite rejects actual historical mutation in '+file);checks++;}finally{fx.write(dir,file,original);}}
 assert.deepEqual(fx.snap(fx.root),outputs,'rehearsal does not change source publications');checks++;
 if(process.env.ART_GROWTH_FIXTURE){fs.mkdirSync(process.env.ART_GROWTH_FIXTURE,{recursive:true});fx.copySite(dir,process.env.ART_GROWTH_FIXTURE);}
 console.log(JSON.stringify({checks,result:'passed',appendedDate:growth.date,counts:{brief:Object.keys(growth.after.brief).length,workbook:Object.keys(growth.after.workbook).length,journal:Object.keys(growth.after.journal).length},fixture:process.env.ART_GROWTH_FIXTURE||'removed'}));
}finally{fs.rmSync(dir,{recursive:true,force:true})}
