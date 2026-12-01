// This exception is confined to the explicitly authorized missed November 26 issue.
import { expectedPublish } from '../assets/js/core/editions.js';
import { addDays, nyDateString, nyTimestamp } from '../assets/js/core/dates.js';

export const ARCHIVAL_EDITION = '2026-W48-thu';
const start = '2026-11-28';
const end = '2026-11-29';
export const archivalNotice = 'Scheduled for November 26, 2026. Published after the intended weekend as an archival recovery.';

export function isArchivalEdition(edition) {
  return edition.id === ARCHIVAL_EDITION && edition.slot === 'thursday'
    && edition.weekend?.start === start && edition.weekend?.end === end;
}

export function archivalRecordProblem(edition) {
  if (!isArchivalEdition(edition)) return 'Archival recovery is authorized only for the original November 26 slot.';
  const c = edition.conditions;
  const checked = new Date(c?.checked_at);
  if (c?.kind !== 'unavailable' || c.days?.length || c.source || c.pivot
      || edition.flagship?.sources?.some(s => s.kind === 'forecast')
      || !/original weekend has passed/i.test(c.summary)
      || !Number.isFinite(+checked) || c.as_of !== nyTimestamp(checked))
    return 'Archival recovery must explicitly record the expired forecast window without forecast rows, a snapshot source, or a weather pivot.';
  if (!edition.corrections?.some(record => record.field === 'archival-recovery' && record.note === archivalNotice))
    return 'The archival edition must explain its intended date and late publication.';
  if (edition.status !== 'draft') {
    const stamp = new Date(edition.published_at);
    if (!Number.isFinite(+stamp) || nyDateString(stamp) < addDays(end, 1)
        || !edition.corrections.some(record => record.field === 'archival-recovery' && record.note === archivalNotice && +new Date(record.at) === +stamp))
      return 'The archival notice must record the actual publication timestamp after the intended weekend.';
  }
  return null;
}

export function archivalReleaseProblem(edition, editions, log, now) {
  if (!edition || !isArchivalEdition(edition)) return 'The authorized archival draft is missing or has the wrong identity.';
  if (edition.status !== 'draft' || editions.some(e => e !== edition && (e.id === ARCHIVAL_EDITION
    || (e.slot === edition.slot && e.weekend?.start === start)))
    || log.some(entry => entry.edition_id === ARCHIVAL_EDITION
      || +new Date(entry.scheduled_at) === +expectedPublish('thursday', start)))
    return 'The historical slot already exists in the edition records or release log.';
  if (nyDateString(now) < addDays(end, 1)) return 'Archival recovery is available only after the intended weekend.';
  if (edition.flagship?.event_window || edition.flagship?.experiences?.includes('event'))
    return 'A time-limited event cannot be recovered as an archival outing.';
  return archivalRecordProblem(edition);
}
