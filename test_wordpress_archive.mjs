import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { wordpressArchive } from './src/wordpress_archive.js';
import { renderWooCommercePluginPhp } from './src/wave3_tier2_tools.js';

const name = 'ultrathink-google-ucp-geo/ultrathink-google-ucp-geo.php';

function checkZip(text) {
  const input = Buffer.from(text, 'utf8');
  const result = wordpressArchive(text);
  assert.ok(result instanceof Uint8Array);
  const zip = Buffer.from(result);
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt32LE(end + 4), 0); // one disk
  assert.equal(zip.readUInt16LE(end + 8), 1);
  assert.equal(zip.readUInt16LE(end + 10), 1);
  assert.equal(zip.readUInt16LE(end + 20), 0);
  const directory = zip.readUInt32LE(end + 16);
  assert.equal(directory + zip.readUInt32LE(end + 12), end);
  assert.equal(zip.readUInt32LE(directory), 0x02014b50);
  assert.equal(zip.readUInt32LE(directory + 42), 0);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt16LE(4), 20);
  assert.equal(zip.readUInt16LE(6), 0x0800);
  assert.equal(zip.readUInt16LE(8), 0);
  assert.equal(zip.readUInt16LE(12), 0x0021);
  assert.equal(zip.readUInt32LE(14), crc32(input));
  assert.equal(zip.readUInt32LE(18), input.length);
  assert.equal(zip.readUInt32LE(22), input.length);
  assert.equal(zip.readUInt16LE(26), name.length);
  assert.equal(zip.readUInt16LE(28), 0);
  assert.deepEqual(zip.subarray(4, 30), zip.subarray(directory + 6, directory + 32));
  assert.equal(zip.toString('utf8', 30, 30 + name.length), name);
  assert.equal(zip.toString('utf8', directory + 46, end), name);
  assert.deepEqual(zip.subarray(30 + name.length, directory), input);
}

test('WordPress ZIP contains exactly the generated WooCommerce plugin', () => {
  const php = renderWooCommercePluginPhp();
  assert.match(php, /^<\?php[\s\S]*Plugin Name:/);
  checkZip(php);
  const first = wordpressArchive(php);
  const second = wordpressArchive(php);
  assert.deepEqual(first, second);
  first.fill(0);
  assert.deepEqual(wordpressArchive(php), second);
});

test('ZIP offsets and CRC use UTF-8 byte lengths, including data over 64 KiB', () => {
  for (const text of ['', '123456789', '<?php // Café, 漢字, 🛒\r\n', '🍵'.repeat(17000)]) checkZip(text);
  assert.throws(() => wordpressArchive(undefined), TypeError);
});
