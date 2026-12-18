// Fastest Nested JSON Flattener to Dotted CSV
// Zero dependencies. Plain-JS mirror of main.ts (identical logic).
//
// Input : JSON array of objects (a single object is also accepted).
// Output: CSV whose header is every unique dotted column, sorted
//         lexicographically. Nested plain objects become dot-separated
//         columns (user.addr.city); arrays are emitted as compact JSON
//         strings; null and missing keys become empty cells; numbers and
//         booleans use their JSON spelling; RFC 4180 quoting.
//
// Harness mode: every <inputDir>/<id>.in  ->  <outputDir>/<id>.out
//               (defaults /input and /output, overridable via
//               MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR)
// Pipe mode   : no input files -> read stdin, write stdout.

import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function cellText(v) {
  if (v === null) return "";
  const t = typeof v;
  if (t === "string") return v;
  // String() matches the JSON spelling for finite numbers (incl. -0 -> "0"
  // and 1e21 -> "1e+21") and for booleans, without JSON.stringify overhead.
  if (t === "number" || t === "boolean") return String(v);
  // Arrays (and anything unexpected) as compact JSON.
  return JSON.stringify(v);
}

// Columns are interned to small integer ids on first sight, so each row is
// stored as a flat [columnId, cellText, columnId, cellText, ...] array.
// That avoids a string-keyed Map per row and a second hash lookup per cell
// when the sorted header is applied at output time.
function flattenInto(obj, prefix, out, columnIds, columnNames) {
  for (const key of Object.keys(obj)) {
    const value = obj[key];
    const col = prefix === "" ? key : prefix + "." + key;
    if (isPlainObject(value)) {
      flattenInto(value, col, out, columnIds, columnNames);
    } else {
      let id = columnIds.get(col);
      if (id === undefined) {
        id = columnNames.length;
        columnIds.set(col, id);
        columnNames.push(col);
      }
      out.push(id, cellText(value));
    }
  }
}

function quote(cell) {
  if (
    cell.includes(",") ||
    cell.includes('"') ||
    cell.includes("\n") ||
    cell.includes("\r")
  ) {
    return '"' + cell.replaceAll('"', '""') + '"';
  }
  return cell;
}

export function flattenToCsv(input) {
  // /\S/ stops at the first non-space character, so this empty check does
  // not copy a potentially huge input the way trim() would. JSON.parse
  // itself tolerates surrounding whitespace.
  if (!/\S/.test(input)) return "";
  const data = JSON.parse(input);
  const rowsIn = Array.isArray(data) ? data : [data];
  if (rowsIn.length === 0) return "";

  const columnIds = new Map();
  const columnNames = [];
  const flatRows = new Array(rowsIn.length);
  for (let i = 0; i < rowsIn.length; i++) {
    const row = rowsIn[i];
    const flat = [];
    if (isPlainObject(row)) {
      flattenInto(row, "", flat, columnIds, columnNames);
    } else if (row !== null && row !== undefined) {
      // Defensive: a non-object row becomes a single "value" column.
      let id = columnIds.get("value");
      if (id === undefined) {
        id = columnNames.length;
        columnIds.set("value", id);
        columnNames.push("value");
      }
      flat.push(id, cellText(row));
    }
    flatRows[i] = flat;
  }

  const width = columnNames.length;
  if (width === 0) return "";

  // Sort column ids by name once, then invert to id -> output position.
  const order = new Array(width);
  for (let i = 0; i < width; i++) order[i] = i;
  order.sort((a, b) => {
    const na = columnNames[a];
    const nb = columnNames[b];
    return na < nb ? -1 : na > nb ? 1 : 0;
  });
  const position = new Array(width);
  const headerCells = new Array(width);
  for (let pos = 0; pos < width; pos++) {
    const id = order[pos];
    position[id] = pos;
    headerCells[pos] = quote(columnNames[id]);
  }

  const lines = new Array(flatRows.length + 1);
  lines[0] = headerCells.join(",");
  // One reusable cell buffer for every row; fill("") resets missing keys.
  const cells = new Array(width);
  for (let i = 0; i < flatRows.length; i++) {
    const flat = flatRows[i];
    cells.fill("");
    for (let j = 0; j < flat.length; j += 2) {
      cells[position[flat[j]]] = quote(flat[j + 1]);
    }
    lines[i + 1] = cells.join(",");
  }
  return lines.join("\n") + "\n";
}

function main() {
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

  let files = [];
  if (existsSync(inputDir)) {
    try {
      files = readdirSync(inputDir).filter((f) => f.endsWith(".in")).sort();
    } catch {
      files = [];
    }
  }

  if (files.length > 0) {
    mkdirSync(outputDir, { recursive: true });
    for (const file of files) {
      const text = readFileSync(join(inputDir, file), "utf8");
      const outName = file.slice(0, -3) + ".out";
      writeFileSync(join(outputDir, outName), flattenToCsv(text));
    }
    return;
  }

  const stdin = readFileSync(0, "utf8");
  process.stdout.write(flattenToCsv(stdin));
}

main();
