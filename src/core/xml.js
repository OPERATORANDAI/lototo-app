// Small, strict, non-validating XML reader for DEXPI files (CLAUDE.md step 7). The same code runs
// in the browser and in the tests, without dependencies. It reads elements, attributes, text,
// CDATA, comments and processing instructions. A document type declaration is refused: DEXPI does
// not use one, and refusing it rules out entity expansion and external entities. Anything that is
// not well-formed is refused with the reason and the line and column, never half read.

export class XmlError extends Error {
  constructor(code, params = {}) {
    super(`${code} ${JSON.stringify(params)}`);
    this.code = code;
    this.params = params;
  }
}

// Bytes -> text. UTF-8 (with or without byte order mark) and UTF-16 with byte order mark; any
// other encoding named in the XML declaration is refused (XmlError 'encoding').
export function decodeXml(bytes) {
  let encoding = 'utf-8';
  let start = 0;
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3;
  else if (bytes[0] === 0xff && bytes[1] === 0xfe) [encoding, start] = ['utf-16le', 2];
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) [encoding, start] = ['utf-16be', 2];
  let text;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes.subarray(start));
  } catch {
    throw new XmlError('encoding', { encoding });
  }
  const declared = /^<\?xml[^>]*?\sencoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(text)?.[1].toLowerCase();
  const fits = declared === undefined || declared === encoding || (encoding === 'utf-8' && declared === 'utf8')
    || (encoding.startsWith('utf-16') && declared === 'utf-16');
  if (!fits) throw new XmlError('encoding', { encoding: declared });
  return text;
}

// Text -> root element. An element is { name, attributes, children, text, line }: attributes is
// a plain object without prototype, children the child elements in document order, text the
// element's own character data (CDATA included), line the line of its start tag.
export function parseXml(text) {
  return new Parser(text).document();
}

const NAME = '[A-Za-z_:][A-Za-z0-9_:.\\-·À-￿]*';
const NAME_RE = new RegExp(NAME, 'y');
const ATTRIBUTE_RE = new RegExp(`\\s+(${NAME})\\s*=\\s*(?:"([^"<]*)"|'([^'<]*)')`, 'y');
const TEXT_RE = /[^<]+/y;
const SPACE_RE = /\s*/y;
const PREDEFINED = Object.freeze({ lt: '<', gt: '>', amp: '&', apos: "'", quot: '"' });

class Parser {
  constructor(text) {
    this.text = text;
    this.pos = 0;
  }

  document() {
    this.misc();
    if (this.text.startsWith('<!DOCTYPE', this.pos)) this.fail('doctype');
    if (this.text[this.pos] !== '<') this.fail(this.pos >= this.text.length ? 'noRoot' : 'textOutsideRoot');
    const root = this.element();
    this.misc();
    if (this.pos < this.text.length) this.fail(this.text[this.pos] === '<' ? 'secondRoot' : 'textOutsideRoot');
    return root;
  }

  // White space, comments and processing instructions (the XML declaration included).
  misc() {
    for (;;) {
      this.skip(SPACE_RE);
      if (this.text.startsWith('<!--', this.pos)) this.comment();
      else if (this.text.startsWith('<?', this.pos)) this.processingInstruction();
      else return;
    }
  }

  element() {
    const line = this.lineAt(this.pos);
    this.pos++; // '<'
    const name = this.name();
    const attributes = Object.create(null);
    for (;;) {
      ATTRIBUTE_RE.lastIndex = this.pos;
      const match = ATTRIBUTE_RE.exec(this.text);
      if (!match) break;
      if (Object.hasOwn(attributes, match[1])) this.fail('duplicateAttribute', { name: match[1] });
      attributes[match[1]] = this.unescape(match[2] ?? match[3], match.index);
      this.pos = ATTRIBUTE_RE.lastIndex;
    }
    this.skip(SPACE_RE);
    const node = { name, attributes, children: [], text: '', line };
    if (this.text.startsWith('/>', this.pos)) {
      this.pos += 2;
      return node;
    }
    if (this.text[this.pos] !== '>') this.fail('badTag', { name });
    this.pos++;
    this.content(node);
    return node;
  }

  content(node) {
    const parts = [];
    for (;;) {
      if (this.pos >= this.text.length) this.fail('unclosed', { name: node.name, line: node.line });
      if (this.text.startsWith('</', this.pos)) {
        const start = this.pos;
        this.pos += 2;
        const name = this.name();
        if (name !== node.name) this.fail('mismatchedTag', { expected: node.name, found: name, line: node.line }, start);
        this.skip(SPACE_RE);
        if (this.text[this.pos] !== '>') this.fail('badTag', { name });
        this.pos++;
        node.text = parts.join('');
        return;
      }
      if (this.text.startsWith('<!--', this.pos)) this.comment();
      else if (this.text.startsWith('<![CDATA[', this.pos)) parts.push(this.cdata());
      else if (this.text.startsWith('<?', this.pos)) this.processingInstruction();
      else if (this.text.startsWith('<!', this.pos)) this.fail('declarationInContent');
      else if (this.text[this.pos] === '<') node.children.push(this.element());
      else {
        TEXT_RE.lastIndex = this.pos;
        const match = TEXT_RE.exec(this.text);
        if (match[0].includes(']]>')) this.fail('cdataEndInText');
        parts.push(this.unescape(match[0], this.pos));
        this.pos = TEXT_RE.lastIndex;
      }
    }
  }

  comment() {
    const end = this.text.indexOf('-->', this.pos + 4);
    if (end < 0) this.fail('unclosedComment');
    if (this.text.slice(this.pos + 4, end).includes('--')) this.fail('doubleHyphenInComment');
    this.pos = end + 3;
  }

  cdata() {
    const start = this.pos + 9;
    const end = this.text.indexOf(']]>', start);
    if (end < 0) this.fail('unclosedCdata');
    this.pos = end + 3;
    return this.text.slice(start, end);
  }

  processingInstruction() {
    const end = this.text.indexOf('?>', this.pos + 2);
    if (end < 0) this.fail('unclosedProcessingInstruction');
    this.pos = end + 2;
  }

  name() {
    NAME_RE.lastIndex = this.pos;
    const match = NAME_RE.exec(this.text);
    if (!match) this.fail('badName');
    this.pos = NAME_RE.lastIndex;
    return match[0];
  }

  // Character and predefined entity references; any other entity is refused.
  unescape(raw, offset) {
    if (!raw.includes('&')) return raw;
    return raw.replace(/&([^;&]*);?/g, (whole, body, index) => {
      if (!whole.endsWith(';')) this.fail('badReference', {}, offset + index);
      if (Object.hasOwn(PREDEFINED, body)) return PREDEFINED[body];
      const code = /^#x[0-9A-Fa-f]+$/.test(body) ? parseInt(body.slice(2), 16)
        : /^#[0-9]+$/.test(body) ? parseInt(body.slice(1), 10) : null;
      if (code === null) this.fail('unknownEntity', { entity: body }, offset + index);
      if (!isXmlChar(code)) this.fail('badCharacterReference', { reference: body }, offset + index);
      return String.fromCodePoint(code);
    });
  }

  skip(re) {
    re.lastIndex = this.pos;
    re.exec(this.text);
    this.pos = re.lastIndex;
  }

  // 1-based line of an offset: binary search in the offsets of the line breaks.
  lineAt(offset) {
    if (!this.breaks) {
      this.breaks = [];
      for (let i = this.text.indexOf('\n'); i >= 0; i = this.text.indexOf('\n', i + 1)) this.breaks.push(i);
    }
    let [low, high] = [0, this.breaks.length];
    while (low < high) {
      const mid = (low + high) >> 1;
      if (this.breaks[mid] < offset) low = mid + 1;
      else high = mid;
    }
    return low + 1;
  }

  fail(code, params = {}, offset = this.pos) {
    const lineStart = this.text.lastIndexOf('\n', offset - 1) + 1;
    throw new XmlError(code, { ...params, at: { line: this.lineAt(offset), column: offset - lineStart + 1 } });
  }
}

function isXmlChar(code) {
  return code === 0x9 || code === 0xa || code === 0xd || (code >= 0x20 && code <= 0xd7ff)
    || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);
}

// Helpers for reading a parsed tree.
export const childrenNamed = (node, name) => node.children.filter((c) => c.name === name);
export const firstChild = (node, name) => node.children.find((c) => c.name === name) ?? null;

export function* descendants(node) {
  for (const child of node.children) {
    yield child;
    yield* descendants(child);
  }
}
