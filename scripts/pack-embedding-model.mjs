#!/usr/bin/env node
/**
 * Pack a Model2Vec static embedding model into the `.s2v` file that
 * `lib/embedding/static-model.ts` reads at build time and in the browser.
 *
 * Usage:
 *   node scripts/pack-embedding-model.mjs
 *   node scripts/pack-embedding-model.mjs --model minishlab/potion-base-8M
 *   node scripts/pack-embedding-model.mjs --dir ./downloads/potion-base-4M \
 *     --output ./public/embeddings/potion-base-4m.s2v
 *
 * Without --dir the model files are downloaded from the Hugging Face Hub.
 * With --dir they are read from disk (`model.safetensors`, `tokenizer.json`).
 *
 * The float32 table is quantised to int8 with one scale per row, which cuts
 * the file to a quarter. The length of a row is the weight the model gives
 * that token, so a single scale for the whole table would flatten the rare,
 * heavy tokens that carry most of the meaning.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ----- CLI args -------------------------------------------------------------
const argv = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith("--")) acc.push([cur.slice(2), arr[i + 1]]);
    return acc;
  }, [])
);

const MODEL = argv.model ?? "minishlab/potion-base-4M";
const LICENSE = argv.license ?? "MIT";
const DIR = argv.dir ? path.resolve(projectRoot, argv.dir) : null;
const OUTPUT = path.resolve(
  projectRoot,
  argv.output ?? `public/embeddings/${MODEL.split("/").pop().toLowerCase()}.s2v`
);

const HEADER_BYTES = 512;

// ----- inputs ---------------------------------------------------------------
async function readModelFile(name) {
  if (DIR) return fs.readFileSync(path.join(DIR, name));
  const url = `https://huggingface.co/${MODEL}/resolve/main/${name}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Returns the `embeddings` tensor of a safetensors file as a Float32Array. */
function readEmbeddings(file) {
  const headerLength = Number(file.readBigUInt64LE(0));
  const header = JSON.parse(file.subarray(8, 8 + headerLength).toString("utf8"));
  const tensor = header.embeddings;
  if (!tensor) throw new Error("model.safetensors has no `embeddings` tensor.");
  if (tensor.dtype !== "F32" || tensor.shape.length !== 2) {
    throw new Error(`Expected a 2-D F32 tensor, got ${tensor.dtype} ${tensor.shape}.`);
  }
  const [rows, dim] = tensor.shape;
  const start = 8 + headerLength + tensor.data_offsets[0];
  const values = new Float32Array(rows * dim);
  for (let i = 0; i < values.length; i++) values[i] = file.readFloatLE(start + i * 4);
  return { rows, dim, values };
}

/**
 * Returns the vocabulary in id order. Fails when the tokenizer is configured
 * differently from what `lib/embedding/wordpiece.ts` implements — a mismatch
 * there would not crash, it would quietly produce worse embeddings.
 */
function readVocabulary(file) {
  const tokenizer = JSON.parse(file.toString("utf8"));
  const { normalizer, pre_tokenizer: pre, model } = tokenizer;
  const supported =
    normalizer?.type === "BertNormalizer" &&
    normalizer.clean_text === true &&
    normalizer.handle_chinese_chars === true &&
    normalizer.lowercase === true &&
    normalizer.strip_accents !== false &&
    pre?.type === "BertPreTokenizer" &&
    model?.type === "WordPiece" &&
    model.unk_token === "[UNK]" &&
    model.continuing_subword_prefix === "##" &&
    model.max_input_chars_per_word === 100;
  if (!supported) {
    throw new Error("Unsupported tokenizer: expected uncased BERT WordPiece.");
  }
  const vocab = [];
  for (const [token, id] of Object.entries(model.vocab)) vocab[id] = token;
  for (let i = 0; i < vocab.length; i++) {
    if (typeof vocab[i] !== "string") throw new Error(`Vocabulary has no token for id ${i}.`);
    if (vocab[i].includes("\n")) throw new Error(`Token ${i} contains a line break.`);
  }
  return vocab;
}

// ----- pack -----------------------------------------------------------------
const { rows, dim, values } = readEmbeddings(await readModelFile("model.safetensors"));
const vocab = readVocabulary(await readModelFile("tokenizer.json"));
if (vocab.length !== rows) {
  throw new Error(`Vocabulary has ${vocab.length} tokens, the table has ${rows} rows.`);
}

const scales = new Float32Array(rows);
const table = new Int8Array(rows * dim);
for (let r = 0; r < rows; r++) {
  const offset = r * dim;
  let maxAbs = 0;
  for (let j = 0; j < dim; j++) maxAbs = Math.max(maxAbs, Math.abs(values[offset + j]));
  if (maxAbs === 0) continue;
  const scale = maxAbs / 127;
  scales[r] = scale;
  for (let j = 0; j < dim; j++) table[offset + j] = Math.round(values[offset + j] / scale);
}

const vocabBytes = Buffer.from(vocab.join("\n"), "utf8");
const vocabOffset = 8 + HEADER_BYTES;
const scalesOffset = vocabOffset + vocabBytes.length;
const tableOffset = scalesOffset + rows * 4;

const header = JSON.stringify({
  name: MODEL,
  license: LICENSE,
  dim,
  rows,
  vocabOffset,
  vocabLength: vocabBytes.length,
  scalesOffset,
  tableOffset,
});
if (Buffer.byteLength(header) > HEADER_BYTES) throw new Error("Header does not fit.");

const prefix = Buffer.alloc(8);
prefix.write("S2V1", 0, "latin1");
prefix.writeUInt32LE(HEADER_BYTES, 4);
// Padded with spaces to a fixed size, so the offsets above do not depend on
// how many digits they take to write down.
const headerBytes = Buffer.alloc(HEADER_BYTES, " ");
headerBytes.write(header, 0, "utf8");
const scalesBytes = Buffer.alloc(rows * 4);
for (let r = 0; r < rows; r++) scalesBytes.writeFloatLE(scales[r], r * 4);

fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(
  OUTPUT,
  Buffer.concat([prefix, headerBytes, vocabBytes, scalesBytes, Buffer.from(table.buffer)])
);

const mb = (n) => (n / 1024 / 1024).toFixed(2);
console.log(`${MODEL}: ${rows} tokens × ${dim} dimensions`);
console.log(`float32 ${mb(values.byteLength)} MB → ${mb(fs.statSync(OUTPUT).size)} MB`);
console.log(path.relative(projectRoot, OUTPUT));
