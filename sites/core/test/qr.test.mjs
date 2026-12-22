/* Text to QR code (qr.js).

   The pinned hashes were made after 524 texts of 1 to 213 bytes, in all ten
   versions, links with a # part among them, were read back by an independent
   decoder (jsqr) and matched module for module by an independent encoder
   (qrcode). Neither is needed here. If a hash changes on purpose, decode the
   new drawing the same way before pinning it.

   Run: node --test sites/core/test/qr.test.mjs */

import test from "node:test";
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import "../qr.js";

const QR = globalThis.CoreQR;

const LINK = "https://example.com/account.html#m=sample-token-sample-token-sample-token-1234";

/* text, version, SHA-256 of the rows as 0 and 1 with a line break between them. */
const PINNED = [
  ["A", 1, "bc9009ae87ca68f1d256b69eb26362086d73d9f0b95f1e9f3dccae752626c3b6"],
  ["SKY-7K2M-ABCD-EFGH-JKLM", 2, "22608df50c84486a17ec7fcab3f2707a75f511550c3569d4c46b568bae8ac4fc"],
  ["https://example.com/pass.html", 3, "44c3e68cbc299b13fba901ab4c321f185bdbc03f5c05996d4a829ef6c1965359"],
  ["https://example.com/account.html#m=sample-token-sample-token-sample-token-1234", 5, "b818494c9fe1054007372d36b75b283028e278ff9212bcf543fdd6f29f05712e"],
  ["https://www.sample-barbers.example.com/account.html#in=sample-token-sample-token-sample-token-1234", 6, "1840b3b78a1cb564b92be2dae4892a3a2c849291f134ece3c4cbc8d4660341aa"],
  ["Taquería Los Güeros", 2, "acad3a0117e1dee2dc823ae5793fe9ee03abab880add8c1c66a16c2af7cdd637"],
  ["x".repeat(60), 4, "8903ac311430c993d9b007375bfcfe3c8a9735cdafc677760d013660f42b96d5"],
  ["x".repeat(90), 6, "86f8dae373157a75a4251ad6481819fdd80348f3137cd8dff0e2b8920d5902cb"],
  ["x".repeat(120), 7, "b91b7e904d3e58a975798fdfb7444272ea2003b536350a6486d8dd7edd238cfe"],
  ["x".repeat(150), 8, "9782fa7f0642d3e6b22295c01fc9e2fe9a0f19d22af2cf7b3964dcb6a932e44e"],
  ["x".repeat(180), 9, "21e02ceea8d235cf29ba53f809c61e9bca5b25910dfa51ccb01292bb14777f09"],
  ["x".repeat(213), 10, "f8a692e420006d88c10e55f6fb2f048c68ad07db0d7c3f134adf4ff3fc04aae2"]
];

const rowsOf = (matrix) => matrix.map((row) => row.map((dark) => (dark ? "1" : "0")).join(""));

test("the drawings the decoder confirmed have not changed", () => {
  for (const [text, version, hash] of PINNED) {
    const matrix = QR.matrix(text);
    assert.equal(matrix.length, 17 + 4 * version, "size for " + text.slice(0, 40));
    assert.equal(createHash("sha256").update(rowsOf(matrix).join("\n")).digest("hex"), hash, text.slice(0, 40));
  }
  assert.deepEqual([...new Set(PINNED.map((one) => one[1]))].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "every version is pinned");
});

test("the matrix is square, plain true and false, and has its three corners", () => {
  const finder = ["1111111", "1000001", "1011101", "1011101", "1011101", "1000001", "1111111"];
  for (const [text] of PINNED) {
    const matrix = QR.matrix(text);
    const size = matrix.length;
    assert.ok(matrix.every((row) => row.length === size && row.every((dark) => typeof dark === "boolean")));
    const rows = rowsOf(matrix);
    for (const [top, left] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
      assert.deepEqual(rows.slice(top, top + 7).map((row) => row.slice(left, left + 7)), finder);
    }
    assert.equal(matrix[size - 8][8], true, "the module that is always dark");
  }
});

test("the smallest version that fits is used, to the byte", () => {
  // Level M, byte mode: ISO 18004 table 7.
  [14, 26, 42, 62, 84, 106, 122, 152, 180, 213].forEach((most, i) => {
    assert.equal(QR.matrix("x".repeat(most)).length, 21 + 4 * i, most + " bytes");
    if (i < 9) assert.equal(QR.matrix("x".repeat(most + 1)).length, 25 + 4 * i, most + 1 + " bytes");
  });
});

test("a text that does not fit, or is not there, is refused", () => {
  assert.throws(() => QR.matrix("x".repeat(214)), /too long/);
  assert.throws(() => QR.matrix("é".repeat(107)), /too long/, "bytes count, not letters");
  for (const nothing of ["", null, undefined, 7]) assert.throws(() => QR.matrix(nothing), /no text/);
});

test("path: draws exactly the matrix, inside a quiet zone of 4", () => {
  const matrix = QR.matrix(LINK);
  const { size, d } = QR.path(LINK);
  assert.equal(size, matrix.length + 8);
  assert.match(d, /^(M\d+ \d+h\d+v1h-\d+z)+$/);
  const drawn = matrix.map((row) => row.map(() => false));
  for (const [, x, y, width, back] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)) {
    assert.equal(width, back);
    for (let i = 0; i < Number(width); i += 1) drawn[Number(y) - 4][Number(x) - 4 + i] = true;
  }
  assert.deepEqual(drawn, matrix);
});

test("svg: one path on a light ground, with a role and a title set as text", () => {
  assert.throws(() => QR.svg(LINK), /needs a page/);
  const make = (space, name) => ({
    space, name, attributes: {}, children: [], textContent: "",
    setAttribute(key, value) { this.attributes[key] = value; },
    appendChild(child) { this.children.push(child); }
  });
  globalThis.document = { createElementNS: make };
  try {
    const svg = QR.svg(LINK, { title: "Your pass <b>" });
    const { size, d } = QR.path(LINK);
    assert.equal(svg.space, "http://www.w3.org/2000/svg");
    assert.equal(svg.attributes.viewBox, "0 0 " + size + " " + size);
    assert.equal(svg.attributes.role, "img");
    assert.equal(svg.attributes["aria-label"], "Your pass <b>");
    assert.deepEqual(svg.children.map((child) => child.name), ["title", "rect", "path"]);
    assert.equal(svg.children[0].textContent, "Your pass <b>");
    assert.equal(svg.children[2].attributes.d, d);
    assert.equal(QR.svg(LINK).children[0].textContent, "QR code");
  } finally {
    delete globalThis.document;
  }
});
