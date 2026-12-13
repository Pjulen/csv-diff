import { compareCsv, parseCsv } from './diff.js';
import { afterExample, beforeExample } from './example.js';

const element = id => document.getElementById(id);
const datasets = { before: null, after: null };
const labels = {
  added: 'Added',
  removed: 'Removed',
  changed: 'Changed',
  duplicate: 'Duplicate keys',
  unchanged: 'Unchanged',
};
const types = Object.keys(labels);
const pageSize = 25;
const maxFileSize = 5 * 1024 * 1024;
let report;
let filter = 'all';
let page = 1;

function node(tag, value, className) {
  const part = document.createElement(tag);
  if (value !== undefined) part.textContent = value;
  if (className) part.className = className;
  return part;
}

function showError(message) {
  const alert = element('file-error');
  alert.textContent = message;
  alert.hidden = !message;
}

function refreshKey() {
  const select = element('key');
  const previous = select.value;
  const keys = datasets.before && datasets.after
    ? datasets.before.headers.filter(header => datasets.after.headers.includes(header))
    : [];
  select.replaceChildren(...keys.map(key => new Option(key, key)));
  if (!keys.length) {
    select.append(new Option(datasets.before && datasets.after ? 'No shared column' : 'Load both files'));
  } else {
    select.value = keys.includes(previous)
      ? previous
      : keys.find(key => /^(id|sku)$/i.test(key)) ?? keys[0];
  }
  select.disabled = element('compare').disabled = keys.length === 0;
  element('results').hidden = true;
  if (datasets.before && datasets.after && !keys.length) {
    showError('Both files need a column with the same name to match their rows.');
  }
}

async function loadFile(side) {
  const input = element(`${side}-file`);
  const file = input.files[0];
  if (!file) return;
  const name = element(`${side}-name`);
  datasets[side] = null;
  name.textContent = `Reading ${file.name}…`;
  showError('');
  refreshKey();

  try {
    if (file.size > maxFileSize) throw new Error('Choose a file up to 5 MB.');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    if (input.files[0] !== file) return;
    datasets[side] = parseCsv(text);
    name.textContent = file.name;
    refreshKey();
  } catch (error) {
    if (input.files[0] !== file) return;
    input.value = '';
    name.textContent = 'Select a CSV file';
    const reason = error instanceof TypeError ? 'Save the file as UTF-8 and try again.' : error.message;
    showError(`${file.name}: ${reason}`);
  }
}

function displayValue(value) {
  return value == null ? '(column missing)' : value === '' ? '(empty)' : value;
}

function rowDetails(entry) {
  const cell = node('td');
  if (entry.type === 'duplicate') {
    for (const [label, rows] of [['Before', entry.previous], ['After', entry.current]]) {
      const shown = rows.slice(0, 10).map(match => match.record).join(', ');
      const more = rows.length > 10 ? ', …' : '';
      cell.append(node('p', `${label}: ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}${shown ? ` (records ${shown}${more})` : ''}`));
    }
  } else if (entry.type === 'changed') {
    const list = node('ul', undefined, 'changes');
    for (const change of entry.changes) {
      const line = node('li');
      line.append(
        node('strong', change.field),
        node('span', displayValue(change.before), 'old-value'),
        node('span', '→', 'change-arrow'),
        node('span', displayValue(change.after), 'new-value'),
      );
      list.append(line);
    }
    cell.append(list);
  } else if (entry.type === 'unchanged') {
    cell.textContent = 'All values match.';
  } else {
    const row = (entry.current[0] ?? entry.previous[0]).row;
    const fields = report.fields.filter(field => Object.hasOwn(row, field));
    cell.textContent = fields.map(field => `${field}: ${displayValue(row[field])}`).join(' · ');
    if (!fields.length) cell.textContent = 'Key only.';
  }
  return cell;
}

function renderRows() {
  for (const button of element('filters').children) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  }
  const visible = filter === 'all' ? report.entries : report.entries.filter(entry => entry.type === filter);
  const pages = Math.ceil(visible.length / pageSize);
  const start = (page - 1) * pageSize;
  const body = element('rows');
  body.replaceChildren();

  for (const entry of visible.slice(start, start + pageSize)) {
    const row = node('tr');
    const key = node('th', entry.id);
    key.scope = 'row';
    const status = node('td');
    status.append(node('span', labels[entry.type], `status ${entry.type}`));
    row.append(key, status, rowDetails(entry));
    body.append(row);
  }

  if (!visible.length) {
    const row = node('tr');
    const cell = node('td', 'No rows in this view.', 'empty');
    cell.colSpan = 3;
    row.append(cell);
    body.append(row);
  }

  element('pagination').hidden = pages <= 1;
  element('page-label').textContent = `${start + 1}–${Math.min(start + pageSize, visible.length)} of ${visible.length}`;
  element('previous').disabled = page <= 1;
  element('next').disabled = page >= pages;
}

function runComparison() {
  const key = element('key').value;
  report = compareCsv(datasets.before, datasets.after, key);
  filter = 'all';
  page = 1;
  element('key-heading').textContent = key;
  element('results-summary').textContent =
    `${datasets.before.rows.length} before · ${datasets.after.rows.length} after`;
  const filters = element('filters');
  filters.replaceChildren();
  for (const type of ['all', ...types]) {
    const label = type === 'all' ? 'All keys' : labels[type];
    const count = type === 'all' ? report.entries.length : report.counts[type];
    const button = node('button', undefined, `filter ${type}`);
    button.type = 'button';
    button.dataset.filter = type;
    button.append(node('span', label), node('strong', String(count)));
    filters.append(button);
  }

  const missing = element('missing');
  const blanks = [['Before', report.blankBefore], ['After', report.blankAfter]]
    .filter(([, records]) => records.length)
    .map(([label, records]) => `${label}: ${records.slice(0, 10).join(', ')}${records.length > 10 ? ` and ${records.length - 10} more` : ''}`);
  missing.hidden = !blanks.length;
  missing.textContent = `Rows with an empty key were skipped. CSV records — ${blanks.join(' · ')}.`;
  renderRows();
  element('results').hidden = false;
}

function loadExample() {
  for (const [side, text] of [['before', beforeExample], ['after', afterExample]]) {
    element(`${side}-file`).value = '';
    element(`${side}-name`).textContent = `inventory-${side}.csv (example)`;
    datasets[side] = parseCsv(text);
  }
  showError('');
  refreshKey();
  element('key').value = 'sku';
  runComparison();
}

for (const side of ['before', 'after']) {
  element(`${side}-file`).addEventListener('change', () => loadFile(side));
}
element('key').addEventListener('change', () => { element('results').hidden = true; });
element('example').addEventListener('click', loadExample);
element('compare').addEventListener('click', runComparison);
element('filters').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  filter = button.dataset.filter;
  page = 1;
  renderRows();
});
element('previous').addEventListener('click', () => { page -= 1; renderRows(); });
element('next').addEventListener('click', () => { page += 1; renderRows(); });

loadExample();
