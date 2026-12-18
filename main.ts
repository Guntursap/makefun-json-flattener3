// Fastest Nested JSON Flattener to Dotted CSV
// Zero dependencies. Erasable TypeScript (Node 22+ type stripping).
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

type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };

function isPlainObject(v: unknown): v is Record<string, JsonValue> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function cellText(v: JsonValue): string {
  if (v === null) return "";
  const t = typeof v;
  if (t === "string") return v as string;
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
type FlatRow = (number | string)[];

function flattenInto(
  obj: Record<string, JsonValue>,
  prefix: string,
  out: FlatRow,
  columnIds: Map<string, number>,
  columnNames: string[],
): void {
  for (const key of Object.keys(obj)) {
    const value = obj[key] as JsonValue;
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

function quote(cell: string): string {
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

export function flattenToCsv(input: string): string {
  // /\S/ stops at the first non-space character, so this empty check does
  // not copy a potentially huge input the way trim() would. JSON.parse
  // itself tolerates surrounding whitespace.
  if (!/\S/.test(input)) return "";
  const data: unknown = JSON.parse(input);
  const rowsIn: unknown[] = Array.isArray(data) ? data : [data];
  if (rowsIn.length === 0) return "";

  const columnIds = new Map<string, number>();
  const columnNames: string[] = [];
  const flatRows: FlatRow[] = new Array(rowsIn.length);
  for (let i = 0; i < rowsIn.length; i++) {
    const row = rowsIn[i];
    const flat: FlatRow = [];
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
      flat.push(id, cellText(row as JsonValue));
    }
    flatRows[i] = flat;
  }

  const width = columnNames.length;
  if (width === 0) return "";

  // Sort column ids by name once, then invert to id -> output position.
  const order: number[] = new Array(width);
  for (let i = 0; i < width; i++) order[i] = i;
  order.sort((a, b) => {
    const na = columnNames[a] as string;
    const nb = columnNames[b] as string;
    return na < nb ? -1 : na > nb ? 1 : 0;
  });
  const position: number[] = new Array(width);
  const headerCells: string[] = new Array(width);
  for (let pos = 0; pos < width; pos++) {
    const id = order[pos] as number;
    position[id] = pos;
    headerCells[pos] = quote(columnNames[id] as string);
  }

  const lines: string[] = new Array(flatRows.length + 1);
  lines[0] = headerCells.join(",");
  // One reusable cell buffer for every row; fill("") resets missing keys.
  const cells: string[] = new Array(width);
  for (let i = 0; i < flatRows.length; i++) {
    const flat = flatRows[i] as FlatRow;
    cells.fill("");
    for (let j = 0; j < flat.length; j += 2) {
      cells[position[flat[j] as number] as number] = quote(flat[j + 1] as string);
    }
    lines[i + 1] = cells.join(",");
  }
  return lines.join("\n") + "\n";
}

function main(): void {
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

  let files: string[] = [];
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
