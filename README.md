[![make.fun](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![make.fun rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Guntursap/makefun-json-flattener3/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![make.fun reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Guntursap/makefun-json-flattener3/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

# Fastest Nested JSON Flattener to Dotted CSV

Flattens a JSON array of objects into CSV with dot-separated columns.
Zero dependencies; `main.ts` is erasable TypeScript for Node 22+ type
stripping and `main.mjs` is the identical logic in plain JavaScript.

Rules:

- Nested plain objects become dotted columns (`user.addr.city`).
- Arrays are emitted as compact JSON strings.
- `null` and missing keys become empty cells.
- The header is every unique column, sorted lexicographically.
- Row order is preserved; numbers and booleans use their JSON spelling.
- RFC 4180 quoting: cells containing a comma, quote, CR, or LF are quoted,
  and internal quotes are doubled.

Columns are interned to integer ids on first sight and each row is kept as
a flat `[columnId, cell, ...]` array, so applying the sorted header needs
no per-cell string hashing; one reusable cell buffer serves every row.

## Usage

Pipe mode (stdin → stdout):

```sh
echo '[{"user":{"name":"Ann","addr":{"city":"Jakarta"}},"tags":["a","b"],"id":1},{"id":2,"user":{"name":"Bob"}}]' | node main.ts
```

Output:

```csv
id,tags,user.addr.city,user.name
1,"[""a"",""b""]",Jakarta,Ann
2,,,Bob
```

Harness mode: if the input directory contains `<id>.in` files, each one is
converted to `<id>.out` in the output directory. Defaults are `/input` and
`/output`, overridable with the `MAKEFUN_INPUT_DIR` and
`MAKEFUN_OUTPUT_DIR` environment variables. With no input files, the
program reads stdin and writes stdout.
