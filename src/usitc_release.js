// The first edition listed by the USITC is authoritative. Never pick the second
// edition when the newest entry has not yet received a machine-readable file.
export const archiveURL = 'https://www.usitc.gov/harmonized_tariff_information/hts/archive/list?go=go';
export const releaseListURL = 'https://hts.usitc.gov/reststop/releaseList';

export function newestEdition(html) {
  const headers = /(\d{4} HTS (?:Revision \d+|Basic Edition)) \(([A-Za-z]+ \d{1,2}, \d{4})\)/g;
  const entry = headers.exec(html);
  if (!entry) return null;
  const section = html.slice(entry.index, headers.exec(html)?.index);
  const published = Date.parse(entry[2] + ' UTC');
  const path = section.match(/href="(?:https:\/\/www\.usitc\.gov)?(\/sites\/default\/files\/tata\/hts\/[a-z0-9_]+\.json)"/i)?.[1];
  if (!Number.isFinite(published)) return null;
  return { edition:entry[1], published:new Date(published).toISOString().slice(0,10),
    url:path ? 'https://www.usitc.gov' + path : null };
}

function parseUsDateUtc(raw) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(raw || '').trim());
  if (!m) return null;
  const month = Number(m[1]), day = Number(m[2]), year = Number(m[3]);
  const ms = Date.UTC(year, month - 1, day);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return { ms, iso: d.toISOString().slice(0, 10) };
}

const RESTSTOP_DESC_RE = /^(\d{4})(?: HTSA?)? (?:Revision (\d+)|Basic Edition)$/;

function parseReststopEditionDesc(raw) {
  const desc = typeof raw === 'string' ? raw.trim() : '';
  const m = RESTSTOP_DESC_RE.exec(desc);
  if (!m) return null;
  const year = Number(m[1]);
  const rev = m[2] !== undefined ? Number(m[2]) : 0;
  if (m[2] !== undefined && (!Number.isSafeInteger(rev) || rev <= 0)) return null;
  return {
    year,
    rev,
    edition: `${m[1]} HTS ${rev ? `Revision ${rev}` : 'Basic Edition'}`,
  };
}

/** Parse official USITC hts.usitc.gov/reststop/releaseList JSON strictly (fail closed on ambiguity). */
export function newestReststopEdition(jsonInput, now = Date.now()) {
  if (!Number.isFinite(now)) return null;
  let list;
  if (Array.isArray(jsonInput)) list = jsonInput;
  else {
    try { list = JSON.parse(String(jsonInput || '')); } catch { return null; }
  }
  if (!Array.isArray(list) || !list.length) return null;
  const current = list.filter((x) => x && typeof x === 'object' && x.status === 'current');
  if (current.length !== 1) return null;
  const cur = current[0];
  const parsedCur = parseReststopEditionDesc(cur.description);
  if (!parsedCur || cur.releaseEndDate != null) return null;
  const { year: curYear, rev: curRev, edition } = parsedCur;
  const start = parseUsDateUtc(cur.releaseStartDate);
  if (!start || start.ms > now) return null;
  const rawTarget = typeof cur.target === 'string' ? cur.target.trim() : '';
  const targetDate = rawTarget ? parseUsDateUtc(rawTarget) : null;
  if (rawTarget && !targetDate) return null;
  const published = targetDate && targetDate.ms >= start.ms && targetDate.ms <= now
    ? targetDate.iso
    : start.iso;
  // Fail closed if another already-effective release in the same or later year claims a newer edition.
  for (const row of list) {
    if (!row || typeof row !== 'object' || row === cur || typeof row.description !== 'string') continue;
    const parsedRow = parseReststopEditionDesc(row.description);
    if (!parsedRow) continue;
    if (parsedRow.year > curYear || (parsedRow.year === curYear && parsedRow.rev > curRev)) {
      const rStart = parseUsDateUtc(row.releaseStartDate);
      if (!rStart || rStart.ms <= now) return null;
    }
  }
  return {
    edition,
    published,
    start_date: start.iso,
    target_date: targetDate?.iso || null,
    name: typeof cur.name === 'string' ? cur.name : null,
  };
}
