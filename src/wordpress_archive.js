const utf8 = new TextEncoder();
const name = utf8.encode('ultrathink-google-ucp-geo/ultrathink-google-ucp-geo.php');

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

// Single-entry ZIP, stored verbatim. All offsets and lengths are in bytes.
export function wordpressArchive(php) {
  if (typeof php !== 'string') throw new TypeError('Expected PHP source text.');
  const source = utf8.encode(php);
  const checksum = crc32(source);
  const directory = 30 + name.length + source.length;
  const end = directory + 46 + name.length;
  const bytes = new Uint8Array(end + 22);
  const view = new DataView(bytes.buffer);
  const u16 = (offset, value) => view.setUint16(offset, value, true);
  const u32 = (offset, value) => view.setUint32(offset, value, true);

  // Zero-initialized fields select STORE, midnight, no extra data or comments,
  // and a local header at offset zero. Fix the DOS date for reproducible builds.
  function fileFields(offset) {
    u16(offset, 20); // ZIP 2.0
    u16(offset + 2, 0x0800); // UTF-8 filename
    u16(offset + 8, 0x0021); // 1980-01-01
    u32(offset + 10, checksum);
    u32(offset + 14, source.length);
    u32(offset + 18, source.length);
    u16(offset + 22, name.length);
  }

  u32(0, 0x04034b50);
  fileFields(4);
  bytes.set(name, 30);
  bytes.set(source, 30 + name.length);

  u32(directory, 0x02014b50);
  u16(directory + 4, 20); // Created by ZIP 2.0, DOS attributes
  fileFields(directory + 6);
  bytes.set(name, directory + 46);

  u32(end, 0x06054b50);
  u16(end + 8, 1);
  u16(end + 10, 1);
  u32(end + 12, end - directory);
  u32(end + 16, directory);
  return bytes;
}
