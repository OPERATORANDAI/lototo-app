import { test } from 'node:test';
import assert from 'node:assert/strict';
import { XmlError, decodeXml, descendants, parseXml } from '../src/core/xml.js';
import { dexpiFixtures, readFixture } from './helpers/dexpi.js';

const refusal = (fn) => {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof XmlError, error.message);
    return { code: error.code, params: error.params };
  }
  assert.fail('expected an XmlError');
};
const utf8 = (text) => new TextEncoder().encode(text);

test('elements, attributes, text, CDATA, comments and processing instructions', () => {
  const root = parseXml(`<?xml version="1.0" encoding="UTF-8"?>
<!-- comment -->
<PlantModel a="1" b='two &amp; &lt;3&gt;'>
  <?pi data?>
  <Item ID="X-1"/>
  <Text>caf&#233; &#x2713; <![CDATA[<raw> & ]]></Text>
  <!-- inside -->
</PlantModel>
`);
  assert.equal(root.name, 'PlantModel');
  assert.deepEqual({ ...root.attributes }, { a: '1', b: 'two & <3>' });
  assert.equal(Object.getPrototypeOf(root.attributes), null, 'attribute names cannot reach the prototype');
  assert.deepEqual(root.children.map((c) => c.name), ['Item', 'Text']);
  assert.equal(root.children[0].attributes.ID, 'X-1');
  assert.equal(root.children[0].line, 5);
  assert.equal(root.children[1].text, 'café ✓ <raw> & ');
  assert.deepEqual([...descendants(root)].map((n) => n.name), ['Item', 'Text']);
});

test('decoding: UTF-8 with or without byte order mark, UTF-16 with byte order mark', () => {
  assert.equal(parseXml(decodeXml(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8('<a>é</a>')]))).text, 'é');
  const utf16 = new Uint8Array([0xff, 0xfe, ...[...'<a>é</a>'].flatMap((c) => [c.charCodeAt(0), 0])]);
  assert.equal(parseXml(decodeXml(utf16)).text, 'é');
  assert.equal(decodeXml(utf8("<?xml version='1.0' encoding='utf-8'?><a/>")).length > 0, true);
});

test('another encoding or broken UTF-8 is refused, never guessed', () => {
  assert.deepEqual(refusal(() => decodeXml(utf8('<?xml version="1.0" encoding="ISO-8859-1"?><a/>'))), {
    code: 'encoding', params: { encoding: 'iso-8859-1' },
  });
  assert.equal(refusal(() => decodeXml(new Uint8Array([0x3c, 0x61, 0x3e, 0xc3, 0x28, 0x3c, 0x2f, 0x61, 0x3e]))).code, 'encoding');
});

test('a document type declaration is refused: no entity expansion, no external entities', () => {
  const laughs = '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;">]><lolz>&lol2;</lolz>';
  assert.equal(refusal(() => parseXml(laughs)).code, 'doctype');
  const external = '<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>';
  assert.equal(refusal(() => parseXml(external)).code, 'doctype');
  assert.equal(refusal(() => parseXml('<a>&x;</a>')).code, 'unknownEntity');
});

test('XML that is not well-formed is refused with the reason, line and column', () => {
  const cases = [
    ['', 'noRoot'],
    ['   ', 'noRoot'],
    ['text', 'textOutsideRoot'],
    ['<a/><b/>', 'secondRoot'],
    ['<a/>text', 'textOutsideRoot'],
    ['<a>', 'unclosed'],
    ['<a></b>', 'mismatchedTag'],
    ['<a x="1" x="2"/>', 'duplicateAttribute'],
    ['<a x="<"/>', 'badTag'],
    ['<a x=1/>', 'badTag'],
    ['<a>&amp</a>', 'badReference'],
    ['<a>&#0;</a>', 'badCharacterReference'],
    ['<a>]]></a>', 'cdataEndInText'],
    ['<a><!-- x -- y --></a>', 'doubleHyphenInComment'],
    ['<a><!-- open</a>', 'unclosedComment'],
    ['<a><![CDATA[open</a>', 'unclosedCdata'],
    ['<a><!ELEMENT b ANY></a>', 'declarationInContent'],
    ['<1a/>', 'badName'],
  ];
  for (const [text, code] of cases) assert.equal(refusal(() => parseXml(text)).code, code, text);
  const mismatched = refusal(() => parseXml('<PlantModel>\n  <Equipment>\n  </Nozzle>\n</PlantModel>'));
  assert.deepEqual(mismatched.params, { expected: 'Equipment', found: 'Nozzle', line: 2, at: { line: 3, column: 3 } });
});

test('every official DEXPI example file is well-formed XML', () => {
  const files = dexpiFixtures();
  assert.ok(files.length >= 45, `${files.length} fixtures`);
  for (const file of files) {
    const root = parseXml(decodeXml(readFixture(file)));
    assert.ok(['PlantModel', 'Model'].includes(root.name), file);
  }
});
