import assert from 'node:assert/strict';
import { ARCHIVAL_EDITION, archivalNotice, archivalRecordProblem, archivalReleaseProblem } from './archival-release.mjs';
import { releaseEvidenceProblem, releaseProblem } from '../assets/js/core/publication.js';
import { archiveGroups, selectCurrentPair } from '../assets/js/core/editions.js';
import { releasePlan } from './release-plan.mjs';
import { assignPlateNumbers } from './plate-numbers.mjs';

const now = new Date('2026-12-01T20:00:00Z');
const checked = '2026-12-01T14:00:00-05:00';
const oldSlot = {
  id: ARCHIVAL_EDITION, slot: 'thursday', status: 'draft', published_at: '2026-11-26T07:00:00-05:00',
  weekend: { start: '2026-11-28', end: '2026-11-29' },
  flagship: { place_id: 'fixture-trail', condition_level: 'adverse', artwork: { image_id: 'new' } },
  conditions: { kind: 'unavailable', as_of: checked, checked_at: checked, summary: 'Forecast unavailable: the original weekend has passed.' },
  corrections: [{ at: checked, field: 'archival-recovery', note: archivalNotice }],
};
const tuesday = {
  ...oldSlot, id: '2026-W49-tue', slot: 'tuesday', status: 'published',
  published_at: '2026-12-01T07:12:26-05:00', weekend: { start: '2026-12-05', end: '2026-12-06' },
  flagship: { artwork: { image_id: 'existing' } },
};
const thursday = { ...tuesday, id: '2026-W49-thu', slot: 'thursday', status: 'draft' };
const evidence = {
  now, officialHosts: ['www.ncparks.gov'],
  checks: [{ place_id: 'fixture-trail', official_url: 'https://www.ncparks.gov/', status: 'open',
    checked: '2026-12-01', checked_at: checked, discrepancy: false }],
  reviews: [{ edition_id: ARCHIVAL_EDITION, conditions_as_of: checked, reviewed_at: '2026-12-01T14:30:00-05:00',
    ready: true, note: 'Synthetic editorial review fixture.' }],
};
assert.match(releaseProblem(oldSlot, evidence), /not due/);
assert.equal(archivalReleaseProblem(oldSlot, [oldSlot, tuesday, thursday], [], now), null);
assert.equal(releaseEvidenceProblem(oldSlot, evidence), null);
assert.match(releaseEvidenceProblem(oldSlot, { ...evidence, now: new Date('2026-12-02T20:00:00Z') }), /publication-day/);
assert.match(releaseEvidenceProblem(oldSlot, { ...evidence, reviews: [] }), /Review/);
assert.match(archivalReleaseProblem({ ...oldSlot, id: '2026-W47-thu' }, [], [], now), /wrong identity/);
assert.match(archivalReleaseProblem(oldSlot, [oldSlot], [], new Date('2026-11-29T17:00:00Z')), /only after/);
assert.match(archivalReleaseProblem(oldSlot, [oldSlot, { ...oldSlot, id: '2026-W48-r1-thu', status: 'withdrawn' }], [], now), /already exists/);
assert.match(archivalReleaseProblem(oldSlot, [oldSlot], [{ edition_id: ARCHIVAL_EDITION }], now), /already exists/);
assert.match(archivalReleaseProblem(oldSlot, [oldSlot], [{ scheduled_at: '2026-11-26T07:00:00-05:00' }], now), /already exists/);
assert.match(archivalRecordProblem({ ...oldSlot, conditions: { ...oldSlot.conditions, days: [{ day: 'Saturday', forecast: 'Expired' }] } }), /without forecast/);
const recovered = { ...oldSlot, status: 'published', published_at: '2026-12-01T15:00:00-05:00',
  corrections: [{ at: '2026-12-01T15:00:00-05:00', field: 'archival-recovery', note: archivalNotice }] };
assert.equal(archivalRecordProblem(recovered), null);
assert.match(archivalReleaseProblem(recovered, [recovered], [], now), /already exists/);
assert.match(archivalRecordProblem({ ...recovered, published_at: oldSlot.published_at }), /actual publication/);
const manifest = { editions: [tuesday, recovered, thursday] };
assert.equal(selectCurrentPair(manifest, now).tuesday.id, tuesday.id);
assert.equal(selectCurrentPair(manifest, now).thursday, null);
assert.ok(archiveGroups(manifest, now).some(group => group.editions.some(edition => edition.id === ARCHIVAL_EDITION)));
assert.equal(releasePlan(manifest.editions, now).next.slot, 'thursday');
const photos = { photos: [{ id: 'existing', plate_no: 19, caption: 'TRA Plate No. 019' }, { id: 'new' }] };
const numbered = assignPlateNumbers(manifest.editions, photos);
assert.deepEqual(numbered.photos[0], photos.photos[0]);
assert.equal(numbered.photos[1].plate_no, 20);
console.log('Archival release guards, chronology, original plate numbers and current-slot isolation passed.');
