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
  const desc = typeof cur.description === 'string' ? cur.description.trim() : '';
  const m = /^(\d{4}) HTS (?:Revision (\d+)|Basic Edition)$/.exec(desc);
  if (!m || cur.releaseEndDate != null) return null;
  const curYear = Number(m[1]);
  const curRev = m[2] ? Number(m[2]) : 0;
  const start = parseUsDateUtc(cur.releaseStartDate);
  if (!start || start.ms > now) return null;
  // Fail closed if another already-effective release in the same or later year claims a newer edition.
  for (const row of list) {
    if (!row || typeof row !== 'object' || row === cur || typeof row.description !== 'string') continue;
    const rm = /^(\d{4}) HTS (?:Revision (\d+)|Basic Edition)$/.exec(row.description.trim());
    if (!rm) continue;
    const rYear = Number(rm[1]);
    const rRev = rm[2] ? Number(rm[2]) : 0;
    if (rYear > curYear || (rYear === curYear && rRev > curRev)) {
      const rStart = parseUsDateUtc(row.releaseStartDate);
      if (!rStart || rStart.ms <= now) return null;
    }
  }
  return { edition: desc, published: start.iso, name: typeof cur.name === 'string' ? cur.name : null };
}
