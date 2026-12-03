import { createWordPieceTokenizer } from "./wordpiece";

/**
 * A static embedding model: one vector per vocabulary token, and a text is the
 * mean of its token vectors. There is no neural network to run, so "inference"
 * is a table lookup and a sum — cheap enough for the main thread of a browser.
 *
 * The table is read from a packed `.s2v` file written by
 * `scripts/pack-embedding-model.mjs`:
 *
 *   "S2V1"                      4 bytes, magic
 *   headerLength                uint32, little-endian
 *   header                      JSON, UTF-8, padded with spaces
 *   vocabulary                  UTF-8, one token per line, in id order
 *   scales                      float32 × rows, little-endian
 *   table                       int8 × rows × dim
 *
 * Every row is stored as int8 with its own scale (row = int8 × scale). The
 * length of a row is the weight the model gives that token, so the scale has
 * to be kept per row, not once for the whole table.
 */

const MAGIC = "S2V1";

export interface StaticModelHeader {
  /** Model the table was packed from, for example "minishlab/potion-base-8M". */
  name: string;
  license: string;
  dim: number;
  rows: number;
  vocabOffset: number;
  vocabLength: number;
  scalesOffset: number;
  tableOffset: number;
}

export interface StaticEmbeddingModel {
  readonly name: string;
  readonly dim: number;
  /**
   * Unit-length embedding of `text`. All zeros when the text has no token the
   * model knows (an empty string, or punctuation the vocabulary lacks).
   */
  embed(text: string): Float32Array;
}

export function loadStaticModel(buffer: ArrayBuffer): StaticEmbeddingModel {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const utf8 = new TextDecoder();

  if (utf8.decode(bytes.subarray(0, 4)) !== MAGIC) {
    throw new Error("Not a packed static embedding model (bad magic).");
  }
  const headerLength = view.getUint32(4, true);
  const header = JSON.parse(utf8.decode(bytes.subarray(8, 8 + headerLength))) as StaticModelHeader;
  const { dim, rows } = header;
  if (header.tableOffset + rows * dim !== buffer.byteLength) {
    throw new Error("Packed static embedding model is truncated.");
  }

  const vocab = utf8
    .decode(bytes.subarray(header.vocabOffset, header.vocabOffset + header.vocabLength))
    .split("\n");
  if (vocab.length !== rows) {
    throw new Error(`Vocabulary has ${vocab.length} tokens, the table has ${rows} rows.`);
  }
  const tokenizer = createWordPieceTokenizer(vocab);

  // Read through the DataView so the result does not depend on the byte order
  // or the alignment of the host.
  const scales = new Float32Array(rows);
  for (let i = 0; i < rows; i++) scales[i] = view.getFloat32(header.scalesOffset + i * 4, true);
  const table = new Int8Array(buffer, header.tableOffset, rows * dim);

  return {
    name: header.name,
    dim,
    embed(text) {
      const out = new Float32Array(dim);
      for (const id of tokenizer.encode(text)) {
        // Unknown words carry no meaning; averaging them in would only pull
        // every text towards the same point.
        if (id === tokenizer.unkId) continue;
        const scale = scales[id];
        const offset = id * dim;
        for (let j = 0; j < dim; j++) out[j] += table[offset + j] * scale;
      }
      return normalizeInPlace(out);
    },
  };
}

/** Scales `v` to unit length. A zero vector stays zero. */
export function normalizeInPlace(v: Float32Array): Float32Array {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i] * v[i];
  if (sum === 0) return v;
  const inv = 1 / Math.sqrt(sum);
  for (let i = 0; i < v.length; i++) v[i] *= inv;
  return v;
}

/** Dot product. For two unit vectors this is their cosine similarity. */
export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}
