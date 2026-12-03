/**
 * BERT-uncased WordPiece tokenizer.
 *
 * It mirrors the three stages the Hugging Face `tokenizers` library runs for
 * `BertNormalizer` + `BertPreTokenizer` + `WordPiece`, so text is split into
 * the same token ids the embedding table was trained on. No dependencies: the
 * same module runs in Node at build time and in the browser at query time.
 */

const UNK_TOKEN = "[UNK]";
const CONTINUATION = "##";
const MAX_WORD_CHARS = 100;

const CONTROL = /[\p{Cc}\p{Cf}\p{Cn}\p{Co}\p{Cs}]/u;
const WHITESPACE = /\p{White_Space}/u;
const NONSPACING_MARK = /\p{Mn}/gu;
const PUNCTUATION = /\p{P}/u;

function isCjk(cp: number): boolean {
  return (
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x20000 && cp <= 0x2a6df) ||
    (cp >= 0x2a700 && cp <= 0x2b73f) ||
    (cp >= 0x2b740 && cp <= 0x2b81f) ||
    (cp >= 0x2b920 && cp <= 0x2ceaf) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x2f800 && cp <= 0x2fa1f)
  );
}

function isAsciiPunctuation(cp: number): boolean {
  return (
    (cp >= 33 && cp <= 47) ||
    (cp >= 58 && cp <= 64) ||
    (cp >= 91 && cp <= 96) ||
    (cp >= 123 && cp <= 126)
  );
}

/** Clean, space out CJK, strip accents, lowercase — in that order. */
function normalize(text: string): string {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 128) {
      // ASCII fast path: tab, LF and CR are whitespace, the rest of C0 is dropped.
      if (cp === 9 || cp === 10 || cp === 13) out += " ";
      else if (cp >= 32 && cp !== 127) out += ch;
      continue;
    }
    if (cp === 0xfffd || CONTROL.test(ch)) continue;
    if (WHITESPACE.test(ch)) out += " ";
    else if (isCjk(cp)) out += ` ${ch} `;
    else out += ch;
  }
  const stripped = out.normalize("NFD").replace(NONSPACING_MARK, "");
  // Lowercase one code point at a time. `"ΟΣ".toLowerCase()` applies the
  // final-sigma rule and gives "ος"; the reference maps each character alone.
  let lower = "";
  for (const ch of stripped) lower += ch.toLowerCase();
  return lower;
}

/** Split on spaces and make every punctuation character a word of its own. */
function preTokenize(text: string): string[] {
  const words: string[] = [];
  let word = "";
  const flush = () => {
    if (word) words.push(word);
    word = "";
  };
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (ch === " " || (cp >= 128 && WHITESPACE.test(ch))) {
      flush();
    } else if (cp < 128 ? isAsciiPunctuation(cp) : PUNCTUATION.test(ch)) {
      flush();
      words.push(ch);
    } else {
      word += ch;
    }
  }
  flush();
  return words;
}

export interface WordPieceTokenizer {
  /** Id of the unknown-token placeholder, or -1 if the vocabulary has none. */
  readonly unkId: number;
  /** Token ids for `text`, without [CLS] / [SEP]. */
  encode(text: string): number[];
}

/** `vocab[i]` is the token with id `i`. */
export function createWordPieceTokenizer(vocab: readonly string[]): WordPieceTokenizer {
  const ids = new Map<string, number>();
  for (let i = 0; i < vocab.length; i++) ids.set(vocab[i], i);
  const unkId = ids.get(UNK_TOKEN) ?? -1;

  const encodeWord = (word: string, out: number[]): void => {
    const chars = Array.from(word);
    if (chars.length > MAX_WORD_CHARS) {
      out.push(unkId);
      return;
    }
    const first = out.length;
    let start = 0;
    while (start < chars.length) {
      // Greedy longest match: shrink the candidate from the right until the
      // vocabulary knows it.
      let end = chars.length;
      let id: number | undefined;
      while (start < end) {
        const piece = chars.slice(start, end).join("");
        id = ids.get(start > 0 ? CONTINUATION + piece : piece);
        if (id !== undefined) break;
        end--;
      }
      if (id === undefined) {
        // One unmatchable piece makes the whole word unknown.
        out.length = first;
        out.push(unkId);
        return;
      }
      out.push(id);
      start = end;
    }
  };

  return {
    unkId,
    encode(text) {
      const out: number[] = [];
      for (const word of preTokenize(normalize(text))) encodeWord(word, out);
      return out;
    },
  };
}
