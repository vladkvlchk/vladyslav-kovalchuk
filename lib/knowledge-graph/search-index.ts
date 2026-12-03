/**
 * The vectors the browser compares a query with, as one binary file:
 *
 *   "KGS1"            4 bytes, magic
 *   headerLength      uint32, little-endian
 *   header            JSON, UTF-8
 *   rows              int8 × rowCount × dim
 *
 * Every node owns a run of rows: `offsets[i]` to `offsets[i + 1]`. The first
 * row of a run is the vector of the whole node; the rest are its title and its
 * sentences, one vector each. Rows are unit vectors stored as int8
 * (component × 127).
 */

const MAGIC = "KGS1";
const INT8_SCALE = 127;

interface Header {
  version: string;
  dim: number;
  offsets: number[];
}

export interface SearchIndex extends Header {
  rows: Int8Array;
}

/** `vectors[i]` holds the rows of node `i`; every vector has unit length. */
export function encodeSearchIndex(
  version: string,
  dim: number,
  vectors: Float32Array[][]
): Uint8Array<ArrayBuffer> {
  const offsets = [0];
  for (const rows of vectors) offsets.push(offsets[offsets.length - 1] + rows.length);
  const header = new TextEncoder().encode(
    JSON.stringify({ version, dim, offsets } satisfies Header)
  );

  const rowCount = offsets[offsets.length - 1];
  const out = new Uint8Array(8 + header.length + rowCount * dim);
  out.set(new TextEncoder().encode(MAGIC), 0);
  new DataView(out.buffer).setUint32(4, header.length, true);
  out.set(header, 8);

  const rows = new Int8Array(out.buffer, 8 + header.length);
  let cursor = 0;
  for (const nodeRows of vectors) {
    for (const row of nodeRows) {
      for (let j = 0; j < dim; j++) rows[cursor++] = Math.round(row[j] * INT8_SCALE);
    }
  }
  return out;
}

export function decodeSearchIndex(buffer: ArrayBuffer): SearchIndex {
  const bytes = new Uint8Array(buffer);
  const utf8 = new TextDecoder();
  if (utf8.decode(bytes.subarray(0, 4)) !== MAGIC) {
    throw new Error("Not a knowledge-graph search index (bad magic).");
  }
  const headerLength = new DataView(buffer).getUint32(4, true);
  const header = JSON.parse(utf8.decode(bytes.subarray(8, 8 + headerLength))) as Header;
  const rows = new Int8Array(buffer, 8 + headerLength);
  if (rows.length !== header.offsets[header.offsets.length - 1] * header.dim) {
    throw new Error("Knowledge-graph search index is truncated.");
  }
  return { ...header, rows };
}

/** Cosine similarity of a unit query vector and row `row` of the index. */
export function rowSimilarity(index: SearchIndex, row: number, query: Float32Array): number {
  const { dim, rows } = index;
  const start = row * dim;
  let sum = 0;
  for (let j = 0; j < dim; j++) sum += rows[start + j] * query[j];
  return sum / INT8_SCALE;
}
