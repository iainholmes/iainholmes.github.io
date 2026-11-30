/* An edition discovers canonical concepts; it does not duplicate the Research Desk. */
'use strict';
const {nodes}=require('../editorial-folio.cjs');
const fail=message=>{throw Error('L&L methods directory: '+message);};
function validate({editions,concepts,reviews}){
 const latest=editions.map(e=>e.date).sort().at(-1);let links=0;
 for(const {date,html} of editions){
  const tree=nodes(html),sections=tree.filter(n=>n.classes.includes('knowledge'));
  if(sections.length!==1)fail('one Methods & Concepts section required for '+date);
  const section=sections[0],within=n=>n.start>section.open&&n.end<=section.close;
  const anchors=tree.filter(n=>n.tag==='a'&&within(n));
  const href=n=>n.attrs.match(/\bhref="([^"]+)"/)?.[1];
  const entries=anchors.filter(n=>/^notebook\/#/.test(href(n)||''));
  if(!entries.length)fail('missing individual concept entries for '+date+'; a general Notebook link alone is not a directory');
  const ids=entries.map(n=>href(n).slice('notebook/#'.length));
  if(new Set(ids).size!==ids.length)fail('duplicate concept entries for '+date);
  for(const n of entries){
   const id=href(n).slice('notebook/#'.length);
   if(!concepts.has(id))fail('unresolved concept #'+id+' for '+date);
   if(!html.slice(n.open,n.close).replace(/<[^>]*>/g,'').trim())fail('empty concept label for '+date);
   if(!tree.some(p=>within(p)&&p.start<n.start&&p.end>=n.end&&(p.classes.includes('notebook-preview')||p.tag==='details')))fail('concept link must use the accepted preview or authored details directory for '+date);
  }
  if(!anchors.some(n=>href(n)==='notebook/'))fail('cumulative Notebook return link missing for '+date);
  // New contributions must be discoverable in the edition being released. This
  // publication-time check follows the latest actual date, never a frozen count.
  // Older accepted curated directories remain authoritative as history grows.
  if(date===latest)for(const id of reviews.reviews[date]?.added||[])if(!ids.includes(id))fail('new concept #'+id+' is absent from the current edition directory '+date);
  links+=ids.length;
 }
 return {editions:editions.length,links};
}
module.exports={validate};
