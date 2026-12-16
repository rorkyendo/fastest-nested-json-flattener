// Fastest Nested JSON Flattener to Dotted CSV — make.fun bounty entry.
//
// Strategy (Node 22, standard library only):
//   1. JSON.parse the whole input (native parser beats a hand scanner).
//   2. Walk each row once, flattening nested plain objects into dotted
//      column names. A trie of key paths memoises each distinct path, so
//      a repeated nested path costs one short-key lookup per level
//      instead of building and hashing its full dotted name every row.
//      Dotted keys ("a.b") and nested paths (a.b) resolve to the same
//      column through a name -> index map consulted only when a path is
//      first seen. All maps have a null prototype, so keys such as
//      "__proto__" and "constructor" are ordinary columns.
//   3. Each row is kept as a flat [columnIndex, csvCell, ...] list with
//      cells already in final CSV form (strings decoded and quoted only
//      when they hold a comma, quote, LF or CR; arrays as compact
//      JSON.stringify text, then quoted the same way; numbers and
//      booleans via String(), which matches JSON.stringify for every
//      finite number; null as an empty cell that still names its column).
//   4. Column names are sorted with JavaScript's default string order
//      (UTF-16 code units). Sparse rows are emitted by sorting their few
//      cells into column order and filling the gaps with comma runs;
//      dense rows fill a reused cell array and join it. Either way the
//      output is assembled as one string and written once, LF after
//      every line including the last.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const NEEDS_QUOTES = /[",\n\r]/;
const QUOTES = /"/g;

function csvField(text) {
  return NEEDS_QUOTES.test(text)
    ? '"' + text.replace(QUOTES, '""') + '"'
    : text;
}

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const inputName = readdirSync(inputDir).find((name) => name.endsWith('.in'));
const data = JSON.parse(readFileSync(inputDir + '/' + inputName, 'utf8'));

// Column registry: dotted name -> column index, in first-seen order.
const columnIndex = Object.create(null);
const columns = [];

// Trie node per distinct key path. `name` is the dotted column name,
// `idx` its column index once the path has been seen as a leaf (-1
// before that; a path may be an object in one row and a leaf in
// another), `children` maps the next key to its node, and `raw`/`cell`
// cache the last short string seen at this leaf with its CSV form
// (levels, statuses and other repeated labels then skip re-quoting).
function makeNode(name) {
  return { children: null, name, idx: -1, raw: null, cell: '' };
}
const root = makeNode('');
root.children = Object.create(null);

const rows = new Array(data.length);

function walk(obj, node, row) {
  for (const key in obj) {
    const value = obj[key];
    let child = node.children[key];
    if (child === undefined) {
      child = makeNode(node.name ? node.name + '.' + key : key);
      node.children[key] = child;
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      if (child.children === null) child.children = Object.create(null);
      walk(value, child, row);
    } else {
      if (child.idx < 0) {
        let idx = columnIndex[child.name];
        if (idx === undefined) {
          idx = columns.length;
          columnIndex[child.name] = idx;
          columns.push(child.name);
        }
        child.idx = idx;
      }
      let cell;
      if (value === null) {
        cell = '';
      } else if (typeof value === 'string') {
        if (value.length <= 128 && value === child.raw) {
          cell = child.cell;
        } else {
          cell = csvField(value);
          if (value.length <= 128) {
            child.raw = value;
            child.cell = cell;
          }
        }
      } else if (typeof value === 'object') {
        // An array: compact JSON text, never flattened.
        cell = value.length === 0 ? '[]' : csvField(JSON.stringify(value));
      } else {
        cell = String(value); // number, true, false
      }
      row.push(child.idx, cell);
    }
  }
}

for (let i = 0; i < data.length; i++) {
  const row = [];
  walk(data[i], root, row);
  rows[i] = row;
}

// Header in default (UTF-16 code unit) sort order, and each column's
// position in it.
const sorted = columns.slice().sort();
const columnCount = columns.length;
const position = new Array(columnCount);
const header = new Array(columnCount);
for (let j = 0; j < columnCount; j++) {
  position[columnIndex[sorted[j]]] = j;
  header[j] = csvField(sorted[j]);
}

const lines = new Array(rows.length + 1);
lines[0] = header.join(',');
const cells = new Array(columnCount).fill('');

for (let i = 0; i < rows.length; i++) {
  const row = rows[i];
  if (row.length * 4 < columnCount) {
    // Sparse row: sort its few cells into column order in place
    // (insertion sort on flat [position, cell] pairs), then emit the
    // empty stretches as runs of commas.
    for (let t = 0; t < row.length; t += 2) row[t] = position[row[t]];
    for (let a = 2; a < row.length; a += 2) {
      const pos = row[a];
      const cell = row[a + 1];
      let b = a - 2;
      while (b >= 0 && row[b] > pos) {
        row[b + 2] = row[b];
        row[b + 3] = row[b + 1];
        b -= 2;
      }
      row[b + 2] = pos;
      row[b + 3] = cell;
    }
    if (row.length === 0) {
      lines[i + 1] = ','.repeat(columnCount - 1);
    } else {
      const pieces = [];
      let prev = -1;
      for (let t = 0; t < row.length; t += 2) {
        pieces.push(','.repeat(prev === -1 ? row[t] : row[t] - prev), row[t + 1]);
        prev = row[t];
      }
      pieces.push(','.repeat(columnCount - 1 - prev));
      lines[i + 1] = pieces.join('');
    }
  } else {
    // Dense row: rewrite column indexes to header positions in place,
    // place cells into a reused array, join, then clear exactly the
    // slots this row touched (positions already in hand, no re-lookup).
    for (let t = 0; t < row.length; t += 2) {
      row[t] = position[row[t]];
      cells[row[t]] = row[t + 1];
    }
    lines[i + 1] = cells.join(',');
    for (let t = 0; t < row.length; t += 2) cells[row[t]] = '';
  }
}

const outputName = inputName.slice(0, -3) + '.out';
writeFileSync(outputDir + '/' + outputName, lines.join('\n') + '\n');
