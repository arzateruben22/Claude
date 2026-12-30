/* The business core: text to QR code.

   Used for gift cards, prepaid codes and member passes, on the customer's
   screen and in print. Written from ISO/IEC 18004: byte mode (UTF-8), error
   correction level M, versions 1 to 10. That holds up to 213 bytes, more than
   any link the core makes.

     CoreQR.matrix(text) -> rows of booleans, true = dark. No quiet zone.
     CoreQR.path(text)   -> { size, d }. An SVG path for a square of `size`
                            units. The quiet zone is already inside it.
     CoreQR.svg(text, { title }) -> an SVG element. Browser only.

   Pure apart from svg(). A text that does not fit throws an Error. */
(function (root) {
  "use strict";

  const QUIET = 4; // light modules around the symbol. Scanners need them.
  const SVG_NS = "http://www.w3.org/2000/svg";

  /* Level M, versions 1 to 10 (ISO 18004 tables 9 and E.1).
     ec: error correction bytes in each block. blocks: data bytes of each block.
     align: the rows and columns where alignment patterns are centred. */
  const VERSIONS = [
    { ec: 10, blocks: [16], align: [] },
    { ec: 16, blocks: [28], align: [6, 18] },
    { ec: 26, blocks: [44], align: [6, 22] },
    { ec: 18, blocks: [32, 32], align: [6, 26] },
    { ec: 24, blocks: [43, 43], align: [6, 30] },
    { ec: 16, blocks: [27, 27, 27, 27], align: [6, 34] },
    { ec: 18, blocks: [31, 31, 31, 31], align: [6, 22, 38] },
    { ec: 22, blocks: [38, 38, 39, 39], align: [6, 24, 42] },
    { ec: 22, blocks: [36, 36, 36, 37, 37], align: [6, 26, 46] },
    { ec: 26, blocks: [43, 43, 43, 43, 44], align: [6, 28, 50] }
  ];

  /* The eight masks (table 10). A module flips where its mask is true. */
  const MASKS = [
    (row, col) => (row + col) % 2 === 0,
    (row) => row % 2 === 0,
    (row, col) => col % 3 === 0,
    (row, col) => (row + col) % 3 === 0,
    (row, col) => (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0,
    (row, col) => ((row * col) % 2) + ((row * col) % 3) === 0,
    (row, col) => (((row * col) % 2) + ((row * col) % 3)) % 2 === 0,
    (row, col) => (((row + col) % 2) + ((row * col) % 3)) % 2 === 0
  ];

  /* ---------- arithmetic in GF(256), for the error correction ---------- */

  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function fillTables() {
    let x = 1;
    for (let i = 0; i < 255; i += 1) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
  })();

  function multiply(a, b) {
    return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
  }

  /* The generator polynomial of a degree, without its leading 1. */
  function generator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i += 1) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j += 1) {
        next[j] ^= poly[j];
        next[j + 1] ^= multiply(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly.slice(1);
  }

  /* The remainder of the data divided by the generator: the correction bytes. */
  function correction(data, poly) {
    const rest = new Array(poly.length).fill(0);
    for (const byte of data) {
      const factor = byte ^ rest.shift();
      rest.push(0);
      for (let i = 0; i < poly.length; i += 1) rest[i] ^= multiply(poly[i], factor);
    }
    return rest;
  }

  /* ---------- text to bytes ---------- */

  function sum(list) {
    return list.reduce((total, n) => total + n, 0);
  }

  /* Bits used by the length of the text: 8 up to version 9, 16 from version 10. */
  function lengthBits(version) {
    return version < 10 ? 8 : 16;
  }

  function chooseVersion(byteCount) {
    for (let version = 1; version <= VERSIONS.length; version += 1) {
      const room = sum(VERSIONS[version - 1].blocks) * 8;
      if (4 + lengthBits(version) + byteCount * 8 <= room) return version;
    }
    throw new Error("CoreQR: the text is too long for a QR code (213 bytes at most).");
  }

  /* Mode, length, text, end mark, then padding up to the size of the version. */
  function dataBytes(bytes, version) {
    const room = sum(VERSIONS[version - 1].blocks);
    const bits = [];
    const push = (value, count) => {
      for (let i = count - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
    };
    push(4, 4); // byte mode
    push(bytes.length, lengthBits(version));
    for (const byte of bytes) push(byte, 8);
    push(0, Math.min(4, room * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const out = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
      out.push(byte);
    }
    for (let pad = 0xec; out.length < room; pad ^= 0xec ^ 0x11) out.push(pad);
    return out;
  }

  /* Split into blocks, add the correction bytes, and take one byte of each block in turn. */
  function codewords(data, version) {
    const spec = VERSIONS[version - 1];
    const poly = generator(spec.ec);
    const blocks = [];
    let at = 0;
    for (const size of spec.blocks) {
      const part = data.slice(at, at + size);
      blocks.push({ data: part, ec: correction(part, poly) });
      at += size;
    }
    const out = [];
    const longest = Math.max.apply(null, spec.blocks);
    for (let i = 0; i < longest; i += 1) {
      for (const block of blocks) {
        if (i < block.data.length) out.push(block.data[i]);
      }
    }
    for (let i = 0; i < spec.ec; i += 1) {
      for (const block of blocks) out.push(block.ec[i]);
    }
    return out;
  }

  /* ---------- drawing ---------- */

  /* cells: the modules. fixed: true where a pattern lives, so data and masks stay off it. */
  function emptyGrid(size) {
    const cells = [];
    const fixed = [];
    for (let row = 0; row < size; row += 1) {
      cells.push(new Array(size).fill(false));
      fixed.push(new Array(size).fill(false));
    }
    return { size, cells, fixed };
  }

  function setFixed(grid, row, col, dark) {
    grid.cells[row][col] = dark;
    grid.fixed[row][col] = true;
  }

  /* A finder pattern with its light border, by its centre. */
  function drawFinder(grid, centreRow, centreCol) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const row = centreRow + dy;
        const col = centreCol + dx;
        if (row < 0 || col < 0 || row >= grid.size || col >= grid.size) continue;
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        setFixed(grid, row, col, ring !== 2 && ring !== 4);
      }
    }
  }

  function drawAlignment(grid, version) {
    const centres = VERSIONS[version - 1].align;
    const last = centres.length - 1;
    centres.forEach((row, i) => {
      centres.forEach((col, j) => {
        // The three corners that already hold a finder pattern have none.
        if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
        for (let dy = -2; dy <= 2; dy += 1) {
          for (let dx = -2; dx <= 2; dx += 1) {
            setFixed(grid, row + dy, col + dx, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      });
    });
  }

  function bit(value, i) {
    return ((value >>> i) & 1) === 1;
  }

  /* Which level and mask were used: 5 bits, 10 correction bits, written twice (7.9). */
  function drawFormat(grid, mask) {
    const data = mask; // level M is 00, so only the mask is left of the five bits
    let rest = data;
    for (let i = 0; i < 10; i += 1) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const bits = ((data << 10) | rest) ^ 0x5412;
    const size = grid.size;

    for (let i = 0; i <= 5; i += 1) setFixed(grid, i, 8, bit(bits, i));
    setFixed(grid, 7, 8, bit(bits, 6));
    setFixed(grid, 8, 8, bit(bits, 7));
    setFixed(grid, 8, 7, bit(bits, 8));
    for (let i = 9; i < 15; i += 1) setFixed(grid, 8, 14 - i, bit(bits, i));

    for (let i = 0; i < 8; i += 1) setFixed(grid, 8, size - 1 - i, bit(bits, i));
    for (let i = 8; i < 15; i += 1) setFixed(grid, size - 15 + i, 8, bit(bits, i));
    setFixed(grid, size - 8, 8, true); // always dark
  }

  /* From version 7 the symbol says its version, in two places (7.10). */
  function drawVersion(grid, version) {
    if (version < 7) return;
    let rest = version;
    for (let i = 0; i < 12; i += 1) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const bits = (version << 12) | rest;
    for (let i = 0; i < 18; i += 1) {
      const far = grid.size - 11 + (i % 3);
      const near = Math.floor(i / 3);
      setFixed(grid, near, far, bit(bits, i));
      setFixed(grid, far, near, bit(bits, i));
    }
  }

  function drawPatterns(grid, version) {
    const size = grid.size;
    for (let i = 0; i < size; i += 1) {
      setFixed(grid, 6, i, i % 2 === 0);
      setFixed(grid, i, 6, i % 2 === 0);
    }
    drawFinder(grid, 3, 3);
    drawFinder(grid, 3, size - 4);
    drawFinder(grid, size - 4, 3);
    drawAlignment(grid, version);
    drawFormat(grid, 0); // holds the place. The real one is drawn once the mask is known.
    drawVersion(grid, version);
  }

  /* The data goes in two-wide columns from the bottom right, up and down in turn, around the patterns. */
  function drawData(grid, bytes) {
    const size = grid.size;
    let at = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5; // the vertical timing line has a column to itself
      for (let step = 0; step < size; step += 1) {
        const row = upward ? size - 1 - step : step;
        for (let col = right; col >= right - 1; col -= 1) {
          if (grid.fixed[row][col]) continue;
          // A few modules may be left over at the end. They stay light before the mask.
          grid.cells[row][col] = at < bytes.length * 8 && bit(bytes[at >>> 3], 7 - (at & 7));
          at += 1;
        }
      }
      upward = !upward;
    }
  }

  function masked(grid, mask) {
    const cells = grid.cells.map((line, row) => line.map((dark, col) => {
      return !grid.fixed[row][col] && MASKS[mask](row, col) ? !dark : dark;
    }));
    const out = { size: grid.size, cells, fixed: grid.fixed.map((line) => line.slice()) };
    drawFormat(out, mask);
    return out;
  }

  /* ---------- scoring the masks (7.8.3) ---------- */

  const LOOKS_LIKE_A_FINDER = ["10111010000", "00001011101"];

  /* Runs of five or more in one line, and stretches that could be read as a finder pattern. */
  function scoreLine(line) {
    let score = 0;
    let run = 0;
    let last = "";
    for (const ch of line) {
      run = ch === last ? run + 1 : 1;
      last = ch;
      if (run === 5) score += 3;
      else if (run > 5) score += 1;
    }
    for (const pattern of LOOKS_LIKE_A_FINDER) {
      for (let at = line.indexOf(pattern); at !== -1; at = line.indexOf(pattern, at + 1)) score += 40;
    }
    return score;
  }

  function penalty(cells) {
    const size = cells.length;
    let score = 0;
    let dark = 0;
    for (let i = 0; i < size; i += 1) {
      let across = "";
      let down = "";
      for (let j = 0; j < size; j += 1) {
        across += cells[i][j] ? "1" : "0";
        down += cells[j][i] ? "1" : "0";
        if (cells[i][j]) dark += 1;
      }
      score += scoreLine(across) + scoreLine(down);
    }
    for (let row = 0; row < size - 1; row += 1) {
      for (let col = 0; col < size - 1; col += 1) {
        const one = cells[row][col];
        if (one === cells[row][col + 1] && one === cells[row + 1][col] && one === cells[row + 1][col + 1]) score += 3;
      }
    }
    // Ten points for every full 5% away from half dark.
    const percent = (dark * 100) / (size * size);
    return score + Math.floor(Math.abs(percent - 50) / 5) * 10;
  }

  /* ---------- what the rest of the core calls ---------- */

  function matrix(text) {
    if (typeof text !== "string" || text.length === 0) throw new Error("CoreQR: there is no text to draw.");
    const bytes = new TextEncoder().encode(text);
    const version = chooseVersion(bytes.length);
    const grid = emptyGrid(17 + 4 * version);
    drawPatterns(grid, version);
    drawData(grid, codewords(dataBytes(bytes, version), version));

    let best = null;
    let lowest = Infinity;
    for (let mask = 0; mask < MASKS.length; mask += 1) {
      const candidate = masked(grid, mask).cells;
      const score = penalty(candidate);
      if (score < lowest) {
        lowest = score;
        best = candidate;
      }
    }
    return best;
  }

  /* One rectangle for each run of dark modules in a row. */
  function path(text) {
    const cells = matrix(text);
    let d = "";
    cells.forEach((line, row) => {
      let start = -1;
      for (let col = 0; col <= line.length; col += 1) {
        const dark = col < line.length && line[col];
        if (dark && start < 0) start = col;
        if (!dark && start >= 0) {
          d += "M" + (start + QUIET) + " " + (row + QUIET) + "h" + (col - start) + "v1h-" + (col - start) + "z";
          start = -1;
        }
      }
    });
    return { size: cells.length + QUIET * 2, d };
  }

  function svg(text, opts) {
    const doc = root.document;
    if (!doc || typeof doc.createElementNS !== "function") throw new Error("CoreQR.svg needs a page. Use CoreQR.path instead.");
    const title = (opts && opts.title) || "QR code";
    const drawn = path(text);
    const make = (name, attributes) => {
      const el = doc.createElementNS(SVG_NS, name);
      Object.keys(attributes).forEach((key) => el.setAttribute(key, attributes[key]));
      return el;
    };
    const box = make("svg", {
      viewBox: "0 0 " + drawn.size + " " + drawn.size, role: "img", "aria-label": title, "shape-rendering": "crispEdges"
    });
    const name = make("title", {});
    name.textContent = title;
    box.appendChild(name);
    // Scanners need dark on light, so the ground comes with the code whatever the page behind it is.
    box.appendChild(make("rect", { width: String(drawn.size), height: String(drawn.size), fill: "#ffffff" }));
    box.appendChild(make("path", { d: drawn.d, fill: "#000000" }));
    return box;
  }

  root.CoreQR = { matrix, path, svg };
})(typeof globalThis !== "undefined" ? globalThis : this);
