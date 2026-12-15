// The first edition listed by the USITC is authoritative. Never pick the second
// edition when the newest entry has not yet received a machine-readable file.
export const archiveURL = 'https://www.usitc.gov/harmonized_tariff_information/hts/archive/list?go=go';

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
