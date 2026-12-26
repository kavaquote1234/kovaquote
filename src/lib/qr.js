// Minimal, zero-dependency ISO/IEC 18004 QR Code generator (Byte mode, EC Level M, Versions 1-14).
// Renders a crisp, CSP-safe inline SVG with a single <path> for all dark modules.

import { escapeHtml } from "./security.js";

// GF(256) with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    for (let j = 0; j < ecCount - 1; j++) res[j] = res[j + 1];
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

// EC Level M tables for Versions 1..14:
// [totalDataCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCenters]
const VERSION_TABLE = [
  null,
  [16, 10, 1, 16, 0, 0, []], // v1 (21x21)
  [28, 16, 1, 28, 0, 0, [6, 18]], // v2 (25x25)
  [44, 26, 1, 44, 0, 0, [6, 22]], // v3 (29x29)
  [64, 18, 2, 32, 0, 0, [6, 26]], // v4 (33x33)
  [86, 24, 2, 43, 0, 0, [6, 30]], // v5 (37x37)
  [108, 16, 4, 27, 0, 0, [6, 34]], // v6 (41x41)
  [124, 18, 4, 31, 0, 0, [6, 22, 38]], // v7 (45x45)
  [154, 22, 2, 38, 2, 39, [6, 24, 42]], // v8 (49x49)
  [182, 22, 3, 36, 2, 37, [6, 26, 46]], // v9 (53x53)
  [216, 26, 4, 43, 1, 44, [6, 28, 50]], // v10 (57x57)
  [254, 30, 1, 50, 4, 51, [6, 30, 54]], // v11 (61x61)
  [290, 22, 6, 36, 2, 37, [6, 32, 58]], // v12 (65x65)
  [334, 22, 8, 37, 1, 38, [6, 34, 62]], // v13 (69x69)
  [365, 24, 4, 40, 5, 41, [6, 26, 46, 66]], // v14 (73x73)
];

function chooseVersion(byteLen) {
  for (let v = 1; v < VERSION_TABLE.length; v++) {
    const totalData = VERSION_TABLE[v][0];
    const countBits = v <= 9 ? 8 : 16;
    const overheadBits = 4 + countBits;
    const capacityBytes = Math.floor((totalData * 8 - overheadBits) / 8);
    if (byteLen <= capacityBytes) return v;
  }
  return -1;
}

function buildCodewords(bytes, version) {
  const [totalData, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = VERSION_TABLE[version];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  // Mode indicator: Byte mode = 0100
  pushBits(0b0100, 4);
  // Character count indicator
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  // Data bytes
  for (const b of bytes) pushBits(b, 8);
  // Terminator (up to 4 zero bits)
  const totalBits = totalData * 8;
  const termLen = Math.min(4, totalBits - bits.length);
  pushBits(0, termLen);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataBytes.push(byte);
  }
  // Pad codewords 0xEC, 0x11 alternating
  let padIdx = 0;
  while (dataBytes.length < totalData) {
    dataBytes.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx++;
  }

  // Split into blocks and compute RS EC codewords
  const blocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < g1Blocks; i++) {
    const blk = dataBytes.slice(offset, offset + g1Data);
    offset += g1Data;
    blocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecPerBlock));
  }
  for (let i = 0; i < g2Blocks; i++) {
    const blk = dataBytes.slice(offset, offset + g2Data);
    offset += g2Data;
    blocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecPerBlock));
  }

  // Interleave data codewords then EC codewords
  const result = [];
  const maxDataLen = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of blocks) {
      if (i < blk.length) result.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      result.push(ec[i]);
    }
  }
  return result;
}

function makeMatrix(version) {
  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => new Uint8Array(size));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  const setModule = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    grid[r][c] = dark ? 1 : 0;
    reserved[r][c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (top, left) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark =
          inOuter &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setModule(rr, cc, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setModule(6, i, i % 2 === 0);
    setModule(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = VERSION_TABLE[version][6];
  for (const r of centers) {
    for (const c of centers) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setModule(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Dark module
  setModule(size - 8, 8, true);

  // Reserve format info areas
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = 1;
    reserved[size - 1 - i][8] = 1;
  }

  // Reserve version info areas for v >= 7
  if (version >= 7) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        reserved[i][size - 11 + j] = 1;
        reserved[size - 11 + j][i] = 1;
      }
    }
  }

  return { size, grid, reserved };
}

function placeData(size, grid, reserved, codewords) {
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (reserved[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        grid[r][c] = bit;
      }
    }
    upward = !upward;
  }
}

function maskCondition(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function formatInfoBits(mask) {
  // EC Level M = 00 (2 bits), mask = 3 bits
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function versionInfoBits(version) {
  let rem = version << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 12);
  }
  return (version << 12) | rem;
}

function applyFormatAndVersion(size, grid, version, mask) {
  const fmt = formatInfoBits(mask);
  // Top-left around finder
  for (let i = 0; i <= 5; i++) grid[8][i] = (fmt >>> (14 - i)) & 1;
  grid[8][7] = (fmt >>> 8) & 1;
  grid[8][8] = (fmt >>> 7) & 1;
  grid[7][8] = (fmt >>> 6) & 1;
  for (let i = 0; i <= 5; i++) grid[5 - i][8] = (fmt >>> (5 - i)) & 1;

  // Top-right and bottom-left
  for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = (fmt >>> i) & 1;
  for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = (fmt >>> (14 - i)) & 1;

  if (version >= 7) {
    const ver = versionInfoBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (ver >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      grid[a][b] = bit;
      grid[b][a] = bit;
    }
  }
}

function penaltyScore(size, grid) {
  let score = 0;
  // Rule 1: adjacent modules in row/col
  for (let r = 0; r < size; r++) {
    let runColor = grid[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (grid[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = grid[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = grid[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (grid[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = grid[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        score += 3;
      }
    }
  }
  // Rule 4: dark ratio balance
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) dark += grid[r][c];
  }
  const pct = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export function encodeQrMatrix(text) {
  const raw = String(text || "");
  if (!raw) return null;
  const bytes = new TextEncoder().encode(raw);
  const version = chooseVersion(bytes.length);
  if (version < 1) return null;
  const codewords = buildCodewords(bytes, version);
  const { size, grid: baseGrid, reserved } = makeMatrix(version);
  placeData(size, baseGrid, reserved, codewords);

  let bestGrid = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseGrid.map((row) => new Uint8Array(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && maskCondition(mask, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }
    applyFormatAndVersion(size, candidate, version, mask);
    const sc = penaltyScore(size, candidate);
    if (sc < bestScore) {
      bestScore = sc;
      bestGrid = candidate;
    }
  }
  return { version, size, modules: bestGrid };
}

export function renderQrSvg(text, { label = "Payment QR code", quietZone = 4, className = "pay-qr-svg" } = {}) {
  const qr = encodeQrMatrix(text);
  if (!qr) return "";
  const { size, modules } = qr;
  const total = size + quietZone * 2;
  const parts = [];
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!modules[r][c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < size && modules[r][c]) c++;
      const run = c - start;
      parts.push(`M${start + quietZone} ${r + quietZone}h${run}v1h-${run}z`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="${escapeHtml(label)}" class="${escapeHtml(className)}"><rect width="${total}" height="${total}" fill="#ffffff"/><path fill="#141817" d="${parts.join("")}"/></svg>`;
}
