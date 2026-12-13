import assert from 'node:assert/strict';
import test from 'node:test';
import { compareCsv, parseCsv } from '../docs/diff.js';
import { afterExample, beforeExample } from '../docs/example.js';

test('parses UTF-8 BOM, semicolons, CRLF, quoted delimiters and escaped quotes', () => {
  const csv = '\uFEFFid;notes;tag\r\n1;"with ; and ""quotes""\r\non two lines";\r\n';
  assert.deepEqual(parseCsv(csv), {
    headers: ['id', 'notes', 'tag'],
    rows: [{ id: '1', notes: 'with ; and "quotes"\r\non two lines', tag: '' }],
  });
  assert.equal(parseCsv('\n\nid\tvalue\n1\tfoo').rows[0].value, 'foo');
});

test('rejects repeated headers, malformed quotes and ragged records', () => {
  assert.throws(() => parseCsv('id,id\n1,2'), /unique/);
  assert.throws(() => parseCsv('id,\n1,2'), /column/);
  assert.throws(() => parseCsv('id,name\n1,"broken'), /Unclosed/);
  assert.throws(() => parseCsv('id,name\n1,"closed"z'), /Unexpected/);
  assert.throws(() => parseCsv('id,name\n1'), /record 2 has 1 fields/);
});

test('classifies the example and lists changed cells', () => {
  const report = compareCsv(parseCsv(beforeExample), parseCsv(afterExample), 'sku');
  assert.deepEqual(report.counts, { added: 1, removed: 1, changed: 2, duplicate: 1, unchanged: 2 });
  const price = report.entries.find(entry => entry.id === 'A-205');
  assert.deepEqual(price.changes, [{ field: 'price', before: '28.00', after: '32.00' }]);
  assert.equal(report.entries.find(entry => entry.id === 'D-510').previous.length, 2);
});

test('groups duplicate keys on either side and reports blank keys separately', () => {
  const before = parseCsv('id,value\n01,one\n 01 ,two\n,empty\n02,valid');
  const after = parseCsv('id,value\n02,a\n02,b\n03,c\n" ",empty');
  const report = compareCsv(before, after, 'id');
  assert.deepEqual(report.entries.map(entry => [entry.id, entry.type]), [
    ['01', 'duplicate'], ['02', 'duplicate'], ['03', 'added'],
  ]);
  assert.deepEqual(report.blankBefore, [4]);
  assert.deepEqual(report.blankAfter, [5]);
});

test('keeps missing columns distinct from empty cells and ignores column order', () => {
  const before = parseCsv('id,value\n01,\n02,TWO');
  const reordered = parseCsv('value,id\nTWO,02\n,01');
  assert.equal(compareCsv(before, reordered, 'id').counts.unchanged, 2);
  const after = parseCsv('id\n01\n02');
  const report = compareCsv(before, after, 'id');
  assert.equal(report.counts.changed, 2);
  assert.deepEqual(report.entries[0].changes, [{ field: 'value', before: '', after: undefined }]);
});

test('supports header-only files and rejects non-shared keys', () => {
  const before = parseCsv('id,value');
  const after = parseCsv('id,value\n01,test');
  assert.equal(compareCsv(before, after, 'id').counts.added, 1);
  assert.throws(() => compareCsv(before, after, 'missing'), /present in both files/);
});

test('handles a CSV column named __proto__ as data', () => {
  const before = parseCsv('id,__proto__\n01,first');
  const after = parseCsv('id,__proto__\n01,second');
  assert.deepEqual(compareCsv(before, after, 'id').entries[0].changes, [
    { field: '__proto__', before: 'first', after: 'second' },
  ]);
});
