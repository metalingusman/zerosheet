/**
 * Normalized structural serializer for the preview golden references.
 *
 * The live preview is rendered server-side with `renderToStaticMarkup`
 * (the test environment is `node`, so there is no DOM), and this module
 * turns that markup into a stable, human-reviewable text form:
 *
 *  - grouping containers (`<g>`) are transparent — only their children are
 *    emitted, so an interpreter may wrap operations in its own nesting;
 *  - attributes are sorted by name, so serialization order never matters;
 *  - whitespace collapses; text content is attached to its element;
 *  - every other element (rect, line, circle, polygon, text, and the
 *    app-chrome banner's div/span/svg/path) appears once, in document
 *    order, as one line.
 *
 * Any visual or textual difference changes at least one line; incidental
 * wrapper structure does not.
 */

/** Containers that contribute nothing observable — flattened away */
const TRANSPARENT_CONTAINERS = new Set(['g']);

// Matches opening, self-closing, and closing tags in one pass
const TAG_RE =
  /<(\/)?([a-zA-Z][\w:-]*)((?:\s+[a-zA-Z_:][\w:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/)?>/g;
const ATTR_RE = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;

interface ParsedElement {
  tag: string;
  attrs: Map<string, string>;
  children: (ParsedElement | string)[];
}

export function parseMarkup(markup: string): ParsedElement[] {
  const roots: ParsedElement[] = [];
  const stack: ParsedElement[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  TAG_RE.lastIndex = 0;

  const push = (node: ParsedElement | string) => {
    if (stack.length === 0) {
      if (typeof node !== 'string') roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
  };

  while ((match = TAG_RE.exec(markup)) !== null) {
    const textBefore = markup.slice(cursor, match.index);
    if (textBefore.trim().length > 0) push(textBefore);
    cursor = TAG_RE.lastIndex;

    const [, closing, tag, attrText, selfClosing] = match;
    if (closing) {
      // Pop up to and including the matching open tag
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const attrs = new Map<string, string>();
    let attrMatch: RegExpExecArray | null;
    ATTR_RE.lastIndex = 0;
    while ((attrMatch = ATTR_RE.exec(attrText)) !== null) {
      attrs.set(attrMatch[1], attrMatch[2] ?? attrMatch[3] ?? '');
    }
    const element: ParsedElement = { tag, attrs, children: [] };
    push(element);
    if (selfClosing !== '/') stack.push(element);
  }
  const trailing = markup.slice(cursor);
  if (trailing.trim().length > 0) push(trailing);
  return roots;
}

export function serializePreview(markup: string): string {
  const tree = parseMarkup(markup);
  const lines: string[] = [];
  const walk = (nodes: (ParsedElement | string)[]) => {
    for (const node of nodes) {
      if (typeof node === 'string') continue; // text attaches to its element below
      if (TRANSPARENT_CONTAINERS.has(node.tag)) {
        walk(node.children);
        continue;
      }
      const attrPairs = [...node.attrs.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([k, v]) => `${k}=${normalizeText(v)}`);
      const ownText = node.children
        .filter((c): c is string => typeof c === 'string')
        .map(normalizeText)
        .join(' ');
      const childElements = node.children.filter(
        (c): c is ParsedElement => typeof c !== 'string',
      );
      const line =
        childElements.length === 0 && ownText.length > 0
          ? `${node.tag} ${attrPairs.join(' ')} | "${ownText}"`.trimEnd()
          : `${node.tag} ${attrPairs.join(' ')}`.trimEnd();
      lines.push(line);
      walk(childElements);
    }
  };
  walk(tree);
  return lines.join('\n') + '\n';
}

function normalizeText(text: string): string {
  return text
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}
