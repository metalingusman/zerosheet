import {
  decodePDFRawStream,
  PDFArray,
  PDFContext,
  PDFDict,
  PDFDocument,
  PDFRawStream,
  PDFRef,
} from 'pdf-lib';

/**
 * Structure-aware PDF snapshot machinery for the golden reference tests.
 *
 * Whole-file byte equality is not possible after the layout engine starts
 * emitting inch-stored operations (routing point-space sums through inch
 * expressions shifts some coordinates by 1 ULP, and pdf-lib writes numbers
 * with raw toString). So a PDF is pinned as a normalized structure:
 *
 *  - every indirect object in ascending id order, with its kind and its
 *    dictionary rendered to canonical text (stream /Length values — derived
 *    from compressed size — replaced with a placeholder), and
 *  - every content stream inflated to text and tokenized into operator
 *    instruction lines.
 *
 * Comparison then allows a small ULP bound (COORD_ULP_TOLERANCE) of drift on
 * numeric operands that are coordinates or sizing values, and demands exact
 * matches on colors, dash arrays (numbers inside [ ]), text string operands,
 * names, and operator tokens.
 */

export interface PdfObjectSnapshot {
  id: number;
  kind: 'stream' | 'object';
  /** Canonical dictionary/object text (/Length values neutralized on streams) */
  head: string;
  /** Inflated stream text, tokenized one instruction per line (streams only) */
  instructions: string[];
}

export interface PdfSnapshot {
  objects: PdfObjectSnapshot[];
}

const LENGTH_KEY = /\/Length\s+\d+/g;

function canonicalHead(value: unknown, isStream: boolean): string {
  let text = '';
  if (value instanceof PDFDict || value instanceof PDFArray) {
    text = value.toString();
  } else if (value !== undefined && value !== null) {
    text = String(value);
  }
  // Normalize whitespace runs to single spaces and trim for stable diffs
  text = text.replace(/\s+/g, ' ').trim();
  if (isStream) text = text.replace(LENGTH_KEY, '/Length *');
  return text;
}

function inflateIfNeeded(raw: PDFRawStream): Uint8Array {
  // pdf-lib's own decoder handles /FlateDecode with its bundled inflate, so
  // the harness needs no Node zlib import and no dependency additions.
  return decodePDFRawStream(raw).decode();
}

/**
 * Tokenize a decompressed content stream into one line per instruction:
 * operands joined by single spaces, then the operator token. Strings, hex
 * strings, names, and array delimiters are kept intact as single tokens so
 * comparison can distinguish color operands (exact) from coordinates
 * (1-ULP-tolerant) and dash arrays (exact inside [ ]).
 */
export function tokenizeContentStream(streamText: string): string[] {
  const instructions: string[] = [];
  let operands: string[] = [];
  let i = 0;
  const n = streamText.length;
  let arrayDepth = 0;

  const isDelimiter = (ch: string) =>
    ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f' ||
    ch === '(' || ch === ')' || ch === '<' || ch === '>' || ch === '[' ||
    ch === ']' || ch === '{' || ch === '}' || ch === '/' || ch === '%';

  while (i < n) {
    const ch = streamText[i];
    if (ch === '\r' || ch === '\n' || ch === ' ' || ch === '\t' || ch === '\f') {
      i += 1;
      continue;
    }
    if (ch === '%') {
      while (i < n && streamText[i] !== '\n' && streamText[i] !== '\r') i += 1;
      continue;
    }
    if (ch === '(') {
      // Literal string: keep the full token including nested parens/escapes
      let depth = 1;
      let j = i + 1;
      while (j < n && depth > 0) {
        const c = streamText[j];
        if (c === '\\') j += 1;
        else if (c === '(') depth += 1;
        else if (c === ')') depth -= 1;
        j += 1;
      }
      operands.push(streamText.slice(i, j));
      i = j;
      continue;
    }
    if (ch === '[' || ch === ']' || ch === '{' || ch === '}') {
      operands.push(ch);
      if (ch === '[' || ch === '{') arrayDepth += 1;
      else arrayDepth = Math.max(0, arrayDepth - 1);
      i += 1;
      continue;
    }
    if (ch === '<' && streamText[i + 1] === '<') {
      // Inline dict — treat the whole <<...>> span as a single token
      let depth = 1;
      let j = i + 2;
      while (j < n && depth > 0) {
        if (streamText[j] === '<' && streamText[j + 1] === '<') {
          depth += 1;
          j += 2;
        } else if (streamText[j] === '>' && streamText[j + 1] === '>') {
          depth -= 1;
          j += 2;
        } else {
          j += 1;
        }
      }
      operands.push(streamText.slice(i, j));
      i = j;
      continue;
    }
    if (ch === '<') {
      const close = streamText.indexOf('>', i);
      if (close === -1) throw new Error('unterminated hex string in content stream');
      operands.push(streamText.slice(i, close + 1));
      i = close + 1;
      continue;
    }
    if (ch === '/') {
      // PDF name token: `/` plus everything up to the next delimiter
      let j = i + 1;
      while (j < n && !isDelimiter(streamText[j])) j += 1;
      operands.push(streamText.slice(i, j));
      i = j;
      continue;
    }
    // Regular token: read until a delimiter
    let j = i;
    while (j < n && !isDelimiter(streamText[j])) j += 1;
    const token = streamText.slice(i, j);
    i = j;
    if (token.length === 0) continue;
    // An operator token is alphabetic-only (PDF content streams: operators
    // like m, l, c, re, Tf, Td, Tj, RG, w, d). Everything else is an operand.
    if (arrayDepth === 0 && /^[a-zA-Z'"]+$/.test(token)) {
      instructions.push([...operands, token].join(' '));
      operands = [];
    } else {
      operands.push(token);
    }
  }
  if (operands.length > 0) instructions.push(operands.join(' '));
  return instructions;
}

export async function snapshotPdf(bytes: Uint8Array): Promise<PdfSnapshot> {
  const pdfDoc = await PDFDocument.load(bytes, { updateMetadata: false });
  return snapshotFromContext(pdfDoc.context);
}

export function snapshotFromContext(context: PDFContext): PdfSnapshot {
  const objects: PdfObjectSnapshot[] = [];
  for (let id = 1; id <= context.largestObjectNumber; id += 1) {
    const value = context.lookup(PDFRef.of(id));
    if (value === undefined) continue;
    if (value instanceof PDFRawStream) {
      const inflated = inflateIfNeeded(value);
      const text = new TextDecoder('latin1').decode(inflated);
      objects.push({
        id,
        kind: 'stream',
        head: canonicalHead(value.dict, true),
        instructions: tokenizeContentStream(text),
      });
    } else {
      objects.push({
        id,
        kind: 'object',
        head: canonicalHead(value, false),
        instructions: [],
      });
    }
  }
  return { objects };
}

export function renderSnapshot(snapshot: PdfSnapshot): string {
  const lines: string[] = ['# ZeroSheet PDF golden snapshot v1'];
  for (const obj of snapshot.objects) {
    lines.push(`OBJ ${obj.id} ${obj.kind} ${obj.head}`);
    for (const instr of obj.instructions) lines.push(`  ${instr}`);
  }
  return lines.join('\n') + '\n';
}

/** 1 ULP at the magnitude of `value` (relative double precision bound) */
function ulp(value: number): number {
  if (!Number.isFinite(value)) return Infinity;
  if (value === 0) return Number.MIN_VALUE;
  const exponent = Math.floor(Math.log2(Math.abs(value)));
  return 2 ** (exponent - 52);
}

/**
 * Sanctioned numeric drift, in ULP, between a coordinate computed as a
 * point-space sum and the same coordinate computed inch-first then scaled by
 * 72. Measured (not guessed) by the inch-first precheck across the whole
 * fixture matrix: single ULP is too tight — chained multiply-adds in point
 * space vs inch space observed up to 2 ULP, so the bound is set at 4 ULP
 * with measured headroom. Anything a real geometry change would move is
 * orders of magnitude larger than this.
 */
export const COORD_ULP_TOLERANCE = 4;

const COLOR_OPERATORS = new Set(['rg', 'RG', 'k', 'K', 'sc', 'SC', 'scn', 'SCN']);
const NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/**
 * Compare two instruction lines. Returns the mismatch description, or null
 * when the lines match under the sanctioned tolerance rules.
 */
export function compareInstruction(refLine: string, curLine: string): string | null {
  if (refLine === curLine) return null;
  const refTokens = refLine.trim().split(' ');
  const curTokens = curLine.trim().split(' ');
  if (refTokens.length !== curTokens.length) {
    return `token count ${refTokens.length} -> ${curTokens.length}`;
  }
  const refOp = refTokens[refTokens.length - 1];
  const curOp = curTokens[curTokens.length - 1];
  if (refOp !== curOp) return `operator ${refOp} -> ${curOp}`;
  let depth = 0;
  for (let t = 0; t < refTokens.length; t += 1) {
    const a = refTokens[t];
    const b = curTokens[t];
    if (a === '[') depth += 1;
    if (a === ']') depth -= 1;
    if (a === b) continue;
    const aNum = NUMBER_RE.test(a);
    const bNum = NUMBER_RE.test(b);
    if (aNum && bNum && depth === 0 && !COLOR_OPERATORS.has(curOp)) {
      const af = Number(a);
      const bf = Number(b);
      if (
        Math.abs(af - bf) <=
        COORD_ULP_TOLERANCE * ulp(Math.max(Math.abs(af), Math.abs(bf)))
      ) {
        continue; // within the sanctioned inch-conversion drift bound
      }
    }
    return `token ${t}: ${a} -> ${b} (exact mismatch)`;
  }
  return null;
}

export interface SnapshotDiff {
  /** First mismatch found, or null when the snapshots match */
  mismatch: string | null;
}

export function diffSnapshots(ref: PdfSnapshot, cur: PdfSnapshot): SnapshotDiff {
  if (ref.objects.length !== cur.objects.length) {
    return { mismatch: `object count ${ref.objects.length} -> ${cur.objects.length}` };
  }
  for (let i = 0; i < ref.objects.length; i += 1) {
    const a = ref.objects[i];
    const b = cur.objects[i];
    if (a.id !== b.id || a.kind !== b.kind) {
      return { mismatch: `object ${i}: ${a.id}/${a.kind} -> ${b.id}/${b.kind}` };
    }
    if (a.head !== b.head) {
      return { mismatch: `object ${a.id} head: ${JSON.stringify(a.head)} -> ${JSON.stringify(b.head)}` };
    }
    if (a.instructions.length !== b.instructions.length) {
      return {
        mismatch: `object ${a.id} instruction count ${a.instructions.length} -> ${b.instructions.length}`,
      };
    }
    for (let k = 0; k < a.instructions.length; k += 1) {
      const lineDiff = compareInstruction(a.instructions[k], b.instructions[k]);
      if (lineDiff) {
        return { mismatch: `object ${a.id} line ${k}: ${lineDiff}\n  ref: ${a.instructions[k]}\n  cur: ${b.instructions[k]}` };
      }
    }
  }
  return { mismatch: null };
}

/** Parse a rendered snapshot text back into the object/instruction structure */
export function parseSnapshot(text: string): PdfSnapshot {
  const lines = text.split('\n').filter((l) => l.length > 0 && !l.startsWith('# '));
  const objects: PdfObjectSnapshot[] = [];
  for (const line of lines) {
    if (line.startsWith('  ')) {
      if (objects.length === 0) throw new Error('snapshot line before any OBJ header');
      objects[objects.length - 1].instructions.push(line.slice(2));
    } else if (line.startsWith('OBJ ')) {
      const firstSpace = line.indexOf(' ');
      const rest = line.slice(firstSpace + 1);
      const spaceAfterId = rest.indexOf(' ');
      const id = Number(rest.slice(0, spaceAfterId));
      const kindPart = rest.slice(spaceAfterId + 1);
      const spaceAfterKind = kindPart.indexOf(' ');
      const kind = kindPart.slice(0, spaceAfterKind) as 'stream' | 'object';
      objects.push({ id, kind, head: kindPart.slice(spaceAfterKind + 1), instructions: [] });
    } else {
      throw new Error(`unrecognized snapshot line: ${JSON.stringify(line)}`);
    }
  }
  return { objects };
}
