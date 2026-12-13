const delimiters = [',', ';', '\t'];

function detectDelimiter(text) {
  const counts = new Map(delimiters.map(delimiter => [delimiter, 0]));
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === '\r' || char === '\n')) break;
    else if (!quoted && counts.has(char)) counts.set(char, counts.get(char) + 1);
  }
  return delimiters.reduce((best, candidate) =>
    counts.get(candidate) > counts.get(best) ? candidate : best);
}

export function parseCsv(input) {
  const text = input.replace(/^\uFEFF/, '').replace(/^(?:\r\n|[\r\n])+/, '');
  const delimiter = detectDelimiter(text);
  const records = [];
  let record = [];
  let value = '';
  let state = 'start';
  let recordStarted = false;

  function finishField() {
    record.push(value);
    value = '';
    state = 'start';
  }

  function finishRecord() {
    if (recordStarted) {
      finishField();
      records.push(record);
    }
    record = [];
    recordStarted = false;
  }

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (state === 'quoted') {
      if (char !== '"') value += char;
      else if (text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else state = 'closed';
      continue;
    }

    if (char === delimiter) {
      recordStarted = true;
      finishField();
    } else if (char === '\r' || char === '\n') {
      finishRecord();
      if (char === '\r' && text[index + 1] === '\n') index += 1;
    } else if (state === 'closed' || (char === '"' && state !== 'start')) {
      throw new Error(`Unexpected quote or text in CSV record ${records.length + 1}.`);
    } else {
      recordStarted = true;
      if (char === '"') state = 'quoted';
      else {
        value += char;
        state = 'plain';
      }
    }
  }

  if (state === 'quoted') throw new Error(`Unclosed quotation in CSV record ${records.length + 1}.`);
  finishRecord();

  const headers = records.shift()?.map(header => header.trim());
  if (!headers?.length || headers.some(header => !header)) {
    throw new Error('Add a name to every column in the header row.');
  }
  if (new Set(headers).size !== headers.length) throw new Error('Column names must be unique.');

  const rows = records.map((fields, index) => {
    if (fields.length !== headers.length) {
      throw new Error(`CSV record ${index + 2} has ${fields.length} fields. Expected ${headers.length}.`);
    }
    return Object.fromEntries(headers.map((header, position) => [header, fields[position]]));
  });

  return { headers, rows };
}

function groupRows(rows, key) {
  const byKey = new Map();
  const blanks = [];

  rows.forEach((row, index) => {
    const id = row[key].trim();
    if (!id) {
      blanks.push(index + 2);
      return;
    }
    if (!byKey.has(id)) byKey.set(id, []);
    byKey.get(id).push({ row, record: index + 2 });
  });
  return { byKey, blanks };
}

export function compareCsv(before, after, key) {
  if (!before.headers.includes(key) || !after.headers.includes(key)) {
    throw new Error('Choose a column present in both files.');
  }

  const left = groupRows(before.rows, key);
  const right = groupRows(after.rows, key);
  const fields = [...new Set([...before.headers, ...after.headers])].filter(field => field !== key);
  const ids = new Set([...left.byKey.keys(), ...right.byKey.keys()]);
  const entries = [];
  const counts = { added: 0, removed: 0, changed: 0, duplicate: 0, unchanged: 0 };

  for (const id of ids) {
    const previous = left.byKey.get(id) ?? [];
    const current = right.byKey.get(id) ?? [];
    const oldRow = previous[0]?.row;
    const newRow = current[0]?.row;
    let type;
    let changes = [];
    if (previous.length > 1 || current.length > 1) type = 'duplicate';
    else if (!oldRow) type = 'added';
    else if (!newRow) type = 'removed';
    else {
      changes = fields
        .map(field => ({
          field,
          before: Object.hasOwn(oldRow, field) ? oldRow[field] : undefined,
          after: Object.hasOwn(newRow, field) ? newRow[field] : undefined,
        }))
        .filter(change => change.before !== change.after);
      type = changes.length ? 'changed' : 'unchanged';
    }
    counts[type] += 1;
    entries.push({ id, type, previous, current, changes });
  }
  return { fields, counts, entries, blankBefore: left.blanks, blankAfter: right.blanks };
}
