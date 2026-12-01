#!/usr/bin/env node
// Canonical guarded release/forecast refresh. Actual clock only; no production clock override.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { releaseEvidenceProblem, releaseProblem } from '../assets/js/core/publication.js';
import { fetchWeekendForecast, unavailableForecast } from '../assets/js/core/forecast.js';
import { nyTimestamp } from '../assets/js/core/dates.js';
import { expectedPublish } from '../assets/js/core/editions.js';
import { cycleWeekend } from '../assets/js/core/cycles.js';
import { reuseEligibility } from '../assets/js/core/recommendations.js';
import { loadRecommendationHistory } from './history-input.mjs';
import { releasePlan, missingReleaseMessage } from './release-plan.mjs';
import { appendPins } from './artwork-lock.mjs';
import { fingerprint, similar, publishedVisuals } from './private-staging.mjs';
import { assignPlateNumbers } from './plate-numbers.mjs';
import { ARCHIVAL_EDITION, archivalNotice, archivalReleaseProblem } from './archival-release.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = async p => JSON.parse(await readFile(resolve(root,p),'utf8'));
const optional = async (p, fallback) => { try { return await read(p); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; } };
const write = (p, data) => writeFile(resolve(root,p),JSON.stringify(data,null,2)+'\n');
const check = () => { const p = spawnSync(process.execPath,[resolve(root,'_tools/rupert.mjs'),'check'],{stdio:'inherit'}); if (p.status !== 0) throw Error('Atlas validation failed; nothing may be released.'); };
const args = process.argv.slice(2), now = new Date();
const archival = args[0] === 'archive-release' && args[1] === ARCHIVAL_EDITION;
if ((!archival && !['refresh','release'].includes(args[0])) || (args[0] === 'refresh' && !args[1])) throw Error('Usage: node --use-env-proxy rupert/_tools/publish.mjs refresh EDITION_ID | release [--apply] | archive-release 2026-W48-thu [--apply]');
const editions = await Promise.all((await readdir(resolve(root,'data/editions'))).filter(f=>/^\d{4}-W\d{2}-(?:r\d+-)?(tue|thu)\.json$/.test(f)).map(async f=>({path:'data/editions/'+f,ed:await read('data/editions/'+f)})));
check();
if (args[0] === 'refresh') {
  const entry = editions.find(e=>e.ed.id===args[1]); if (!entry) throw Error('Unknown edition.');
  if (entry.ed.weekend.start !== cycleWeekend(now).start) throw Error('Only the current recommendation weekend may be refreshed by this command.');
  const places = await read('data/places.json'), point = places.places.find(p=>p.id===entry.ed.flagship.place_id)?.access;
  const before = structuredClone(entry.ed);
  const controller = new AbortController(), timeout = setTimeout(()=>controller.abort(),45000);
  let conditions;
  try { conditions = await fetchWeekendForecast(point,entry.ed.weekend,{now,signal:controller.signal}); }
  catch (e) { conditions = unavailableForecast({now,reason:e.message}); }
  finally { clearTimeout(timeout); }
  // Preserve authored pivots only until the editor reviews the new evidence. A failed source cannot
  // carry yesterday's optimistic advice as today's forecast.
  if (conditions.kind === 'forecast') {
    conditions.pivot = entry.ed.conditions?.pivot;
    conditions.trail_note = entry.ed.conditions?.trail_note;
  } else {
    entry.ed.flagship.headline_condition = 'Current forecast unavailable'; entry.ed.flagship.condition_level = 'adverse';
  }
  entry.ed.conditions = conditions;
  const history = await optional('data/conditions-history.json',{snapshots:[]});
  history.snapshots.push({edition_id:entry.ed.id,replaced_at:now.toISOString(),conditions:before.conditions,forecast_sources:before.flagship.sources.filter(s=>s.kind==='forecast'),headline_condition:before.flagship.headline_condition,condition_level:before.flagship.condition_level});
  await write(entry.path,entry.ed);
  try { check(); } catch (e) { await write(entry.path,before); throw e; }
  await write('data/conditions-history.json',history);
  console.log(`${entry.ed.id}: ${conditions.kind}; source issue ${conditions.as_of}. Review the actual weather and safety guidance before release.`);
} else {
  const checks = await read('data/access-checks.json'), reviews = await optional('data/editorial-reviews.json',{reviews:[]});
  const plan = releasePlan(editions.map(({ed})=>ed),now);
  if (!archival && plan.missing.length) { console.error(missingReleaseMessage(plan)); process.exit(1); }
  const log = await optional('data/release-log.json',{releases:[]});
  const target = archival ? editions.find(({ed}) => ed.id === ARCHIVAL_EDITION) : null;
  if (archival) {
    const problem = archivalReleaseProblem(target?.ed, editions.map(({ed}) => ed), log.releases, now);
    if (problem) throw Error(problem);
  }
  const due = archival ? [target] : editions.filter(({ed})=>ed.status==='draft' && ed.weekend.start===cycleWeekend(now).start && now>=expectedPublish(ed.slot,ed.weekend.start));
  if (!due.length) { console.log('No due drafts. Due slots are already released; nothing changed.'+(plan.next ? ` Next slot: ${plan.next.slot} ${nyTimestamp(plan.next.at)}. If this wake-up preceded that instant, publication has not run for that slot; recheck at or after the due time.` : '')); process.exit(0); }
  const places=await read('data/places.json');
  const personal=await loadRecommendationHistory(args,{places,manifest:{editions:editions.map(e=>e.ed)},now},root);
  const problems = due.map(({ed})=>{
    const reuse=reuseEligibility(ed,editions.map(e=>e.ed),{at:now.toISOString(),log:personal});
    return {id:ed.id,problem:(archival ? releaseEvidenceProblem : releaseProblem)(ed,{checks:checks.checks,officialHosts:checks.official_hosts,reviews:reviews.reviews,now})||(!reuse.eligible?'Recommendation reuse: '+reuse.reason:null)};
  }).filter(e=>e.problem);
  if (problems.length) { problems.forEach(e=>console.error(`${e.id}: ${e.problem}`)); process.exit(1); }
  // Surprise is enforced even for a manual canonical release outside the reserve path.
  const photos=await read('data/photos.json'),visuals=await publishedVisuals(root);
  const recent=editions.map(({ed})=>ed).filter(ed=>['published','withdrawn'].includes(ed.status)).sort((a,b)=>b.published_at.localeCompare(a.published_at)).slice(0,3);
  const compositions=new Set(recent.map(ed=>photos.photos.find(p=>p.id===(ed.flagship.artwork?.image_id||ed.flagship.photo?.id))?.generation?.composition_key).filter(Boolean));
  for(const {ed}of due) {
    const record=photos.photos.find(p=>p.id===ed.flagship.artwork?.image_id);
    if(!record || Math.abs(record.width/record.height-.8)>.002)throw Error('New recommendation artwork must be portrait 4:5.');
    const visual=fingerprint(await readFile(resolve(root,`photos/${record.file}-${record.widths[0]}.jpg`)),root);
    if(visuals.some(v=>similar(v,visual)))throw Error('New artwork duplicates or closely resembles an already published plate.');visuals.push(visual);
    const key=record.generation?.composition_key;if(key && compositions.has(key))throw Error('Artwork structural composition repeats a recent publication.');if(key)compositions.add(key);
  }
  if (!args.includes('--apply')) { console.log('Ready: '+due.map(e=>e.ed.id).join(', ')+'. Use '+args[0]+' '+(archival ? ARCHIVAL_EDITION+' ' : '')+'--apply to record actual publication.'); process.exit(0); }
  const before = due.map(({path,ed})=>({path,ed:structuredClone(ed)}));
  const previousPins=await readFile(resolve(root,'data/artwork-locks.json'),'utf8');
  const previousPhotos=await readFile(resolve(root,'data/photos.json'),'utf8');
  const previousLog = structuredClone(log);
  for (const {path,ed} of due) {
    ed.status = 'published';
    ed.published_at = nyTimestamp(now);
    if (archival) ed.corrections.find(record => record.note === archivalNotice).at = ed.published_at;
    await write(path,ed);
  }
  try { await write('data/photos.json',assignPlateNumbers(editions.map(({ed})=>ed),await read('data/photos.json')));await appendPins(root,editions.map(({ed})=>ed),await read('data/photos.json'));check(); } catch (e) { for (const entry of before) await write(entry.path,entry.ed);await writeFile(resolve(root,'data/artwork-locks.json'),previousPins);await writeFile(resolve(root,'data/photos.json'),previousPhotos); throw e; }
  for (const {ed} of due) log.releases.push({edition_id:ed.id,scheduled_at:nyTimestamp(expectedPublish(ed.slot,ed.weekend.start)),published_at:ed.published_at,reviewed_at:reviews.reviews.filter(r=>r.edition_id===ed.id).at(-1).reviewed_at});
  await write('data/release-log.json',log);
  const build = spawnSync(process.execPath,[resolve(root,'_tools/rupert.mjs'),'build'],{stdio:'inherit'});
  if (build.status !== 0) {
    for (const entry of before) await write(entry.path,entry.ed);
    await write('data/release-log.json',previousLog);
    await writeFile(resolve(root,'data/artwork-locks.json'),previousPins);
    await writeFile(resolve(root,'data/photos.json'),previousPhotos);
    throw Error('Build failed; draft source restored. Do not deploy this working tree.');
  }
  console.log('Released at actual review time: '+due.map(e=>`${e.ed.id} ${e.ed.published_at}`).join(', '));
}
