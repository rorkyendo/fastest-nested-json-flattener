# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/rorkyendo/fastest-nested-json-flattener/rank.svg)](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/rorkyendo/fastest-nested-json-flattener/reward.svg)](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the make.fun bounty
[Fastest Nested JSON Flattener to Dotted CSV](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
([competition page](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)):
flatten a JSON array of objects into one CSV table whose columns are the
dotted paths of every leaf field, sorted in JavaScript's default string
order, byte-exact (LF line ends, quoting only where a field holds a
comma, quote, LF or CR).

## How it is fast

- `JSON.parse` does the parsing natively; a hand-written scanner over
  the text or bytes measured slower on the practice test.
- Each row is walked once. A trie of key paths memoises every distinct
  nested path, so a repeated path costs one short-key lookup per level
  instead of building and hashing its full dotted name for every row —
  the deep-nesting shape is where this pays most. A dotted key (`"a.b"`)
  and the nested path `a.b` still land in the same column, resolved
  through a name-to-index map consulted only when a path is first seen.
  All maps have a null prototype, so `__proto__`, `constructor` and
  friends are ordinary columns.
- Cells are stored already in final CSV form: strings decoded and
  quoted only when needed, arrays as compact `JSON.stringify` text
  (never flattened), numbers and booleans via `String()`, `null` as an
  empty cell that still names its column. The last short string at each
  leaf is cached with its quoted form, so repeated labels (levels,
  statuses) skip re-quoting.
- Output assembly adapts to row density: sparse rows sort their few
  cells into column order (insertion sort on flat pairs) and fill the
  empty stretches with comma runs; dense rows fill a reused cell array
  and join it. The whole table is built as one string and written once.

Verified byte-for-byte against all five public examples (including the
~0.8 MB practice test) and against a naive reference implementation on
3,000 randomised rows with tricky keys and values.

## Run

```sh
node main.ts
# reads the only .in file in /input (or $MAKEFUN_INPUT_DIR)
# writes the matching .out file in /output (or $MAKEFUN_OUTPUT_DIR)
```

Node.js 22, standard library only, no dependencies, no network.

## Layout

```text
main.ts                 entrypoint: JSON in, dotted CSV out
.makefun/owner.json     make.fun wallet claim for this repository
LICENSE                 MIT
```
