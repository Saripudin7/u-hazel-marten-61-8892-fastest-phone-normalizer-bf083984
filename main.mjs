// Fastest Phone Normalizer: one pass over the input bytes, no per-line strings.
// Implements the seven steps and the 46-calling-code table from the rules:
// extension tail, allowed characters, international prefix, calling code,
// trunk 0, national length / leading digit, E.164 answer or INVALID.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = readdirSync(inDir)[0];
let buf = readFileSync(inDir + "/" + name);
// Guarantee a final LF so the last line finalizes inside the main loop.
// (The rules say every line ends with LF; this only covers a missing one.)
if (buf.length && buf[buf.length - 1] !== 10) {
  buf = Buffer.concat([buf, Buffer.from([10])]);
}
const len = buf.length;

// Calling-code info packed in one int: code length (bits 0-1), trunk-0 flag
// (bit 2), national-length mask (bit 3+length), Italy flag (bit 15, a
// national number may begin with 0). T2 is indexed by the first two digits;
// -1 means the code has three digits and T3 (first three digits) decides.
// Code 1 is handled separately because its second digit is national.
const T2 = new Int32Array(100);
const T3 = new Int32Array(1000);
const info = (codeLen, trunk, mask, italy = 0) =>
  codeLen | (trunk ? 4 : 0) | (mask << 3) | (italy ? 32768 : 0);
const L = (n) => 1 << n;
T2[20] = info(2, 1, L(8) | L(9) | L(10)); // Egypt
T2[27] = info(2, 1, L(9)); // South Africa
T2[30] = info(2, 0, L(10)); // Greece
T2[31] = info(2, 1, L(9)); // Netherlands
T2[32] = info(2, 1, L(8) | L(9)); // Belgium
T2[33] = info(2, 1, L(9)); // France
T2[34] = info(2, 0, L(9)); // Spain
T2[39] = info(2, 0, L(6) | L(7) | L(8) | L(9) | L(10) | L(11), 1); // Italy
T2[40] = info(2, 1, L(9)); // Romania
T2[41] = info(2, 1, L(9)); // Switzerland
T2[44] = info(2, 1, L(9) | L(10)); // United Kingdom
T2[45] = info(2, 0, L(8)); // Denmark
T2[46] = info(2, 1, L(7) | L(8) | L(9)); // Sweden
T2[47] = info(2, 0, L(8)); // Norway
T2[48] = info(2, 0, L(9)); // Poland
T2[49] = info(2, 1, L(6) | L(7) | L(8) | L(9) | L(10) | L(11)); // Germany
T2[51] = info(2, 1, L(8) | L(9)); // Peru
T2[52] = info(2, 0, L(10)); // Mexico
T2[55] = info(2, 1, L(10) | L(11)); // Brazil
T2[56] = info(2, 0, L(9)); // Chile
T2[60] = info(2, 1, L(8) | L(9) | L(10)); // Malaysia
T2[61] = info(2, 1, L(9)); // Australia
T2[64] = info(2, 1, L(8) | L(9) | L(10)); // New Zealand
T2[65] = info(2, 0, L(8)); // Singapore
T2[66] = info(2, 1, L(8) | L(9)); // Thailand
T2[81] = info(2, 1, L(9) | L(10)); // Japan
T2[82] = info(2, 1, L(8) | L(9) | L(10)); // South Korea
T2[84] = info(2, 1, L(9) | L(10)); // Vietnam
T2[86] = info(2, 1, L(10) | L(11)); // China
T2[90] = info(2, 1, L(10)); // Turkey
T2[91] = info(2, 1, L(10)); // India
T2[92] = info(2, 1, L(9) | L(10)); // Pakistan
T2[94] = info(2, 1, L(9)); // Sri Lanka
T3[212] = info(3, 1, L(9)); // Morocco
T3[234] = info(3, 1, L(8) | L(10)); // Nigeria
T3[254] = info(3, 1, L(9)); // Kenya
T3[351] = info(3, 0, L(9)); // Portugal
T3[353] = info(3, 1, L(7) | L(8) | L(9)); // Ireland
T3[380] = info(3, 1, L(9)); // Ukraine
T3[420] = info(3, 0, L(9)); // Czechia
T3[852] = info(3, 0, L(8)); // Hong Kong
T3[886] = info(3, 1, L(8) | L(9)); // Taiwan
T3[966] = info(3, 1, L(9)); // Saudi Arabia
T3[971] = info(3, 1, L(8) | L(9)); // United Arab Emirates
T3[972] = info(3, 1, L(8) | L(9)); // Israel
for (const p of [21, 23, 25, 35, 38, 42, 85, 88, 96, 97]) T2[p] = -1;

let out = Buffer.allocUnsafe(len * 2 + 1024);
let o = 0;
const dig = new Uint8Array(18); // digit bytes of the current number part
let n = 0; // digit count
let plus = 0;
let bad = 0;

let i = 0;
while (i < len) {
  const c = buf[i];
  if (c >= 48 && c <= 57) {
    // A valid number part holds at most 17 digits (011 + 3-digit code +
    // trunk 0 + 10-digit national, or 011 + 2-digit code + trunk + 11);
    // an 18th digit settles the line as INVALID whatever follows.
    if (n < 18) {
      dig[n++] = c;
      i++;
    } else {
      bad = 1;
      while (buf[i] !== 10) i++;
    }
  } else if (c === 32) {
    i++; // space, the commonest noise
  } else if (c === 10) {
    // End of line: decide and write the answer.
    if (o + 16 > out.length) {
      const bigger = Buffer.allocUnsafe(out.length * 2);
      out.copy(bigger, 0, 0, o);
      out = bigger;
    }
    let start = -1; // index in dig where calling code + national begins
    let nanp = 0;
    if (!bad && n > 0) {
      if (plus) {
        start = 0;
      } else if (dig[0] === 48) {
        if (n >= 2 && dig[1] === 48) start = 2; // 00 prefix
        else if (n >= 3 && dig[1] === 49 && dig[2] === 49) start = 3; // 011
        // any other leading 0: INVALID, start stays -1
      } else if (n === 10 && dig[0] >= 50) {
        nanp = 1; // ten digits, first 2-9: North American national number
      } else {
        start = 0;
      }
    }
    if (nanp) {
      out[o++] = 43; // +
      out[o++] = 49; // 1
      for (let k = 0; k < 10; k++) out[o++] = dig[k];
      out[o++] = 10;
    } else {
      let ok = 0;
      let nat = 0; // index in dig where the national number begins
      let codeEnd = 0; // index in dig just past the calling code
      if (start >= 0) {
        const m = n - start;
        if (dig[start] === 49) {
          // Calling code 1: national number is 10 digits, first 2-9.
          if (m === 11 && dig[start + 1] >= 50) {
            ok = 1;
            codeEnd = start + 1;
            nat = codeEnd;
          }
        } else if (m >= 2) {
          const key2 = (dig[start] - 48) * 10 + (dig[start + 1] - 48);
          let inf = T2[key2];
          if (inf === -1) {
            inf = m >= 3 ? T3[key2 * 10 + (dig[start + 2] - 48)] : 0;
          }
          if (inf > 0) {
            codeEnd = start + (inf & 3);
            nat = codeEnd;
            if ((inf & 4) && nat < n && dig[nat] === 48) nat++; // trunk 0
            const natLen = n - nat;
            if (
              natLen <= 11 &&
              (inf & (1 << (natLen + 3))) !== 0 &&
              (dig[nat] !== 48 || (inf & 32768) !== 0)
            ) {
              ok = 1;
            }
          }
        }
      }
      if (ok) {
        out[o++] = 43; // +
        // Calling code digits, then national digits (trunk 0 already
        // skipped by nat; any prefix digits before start are dropped).
        for (let k = start; k < codeEnd; k++) out[o++] = dig[k];
        for (let k = nat; k < n; k++) out[o++] = dig[k];
        out[o++] = 10;
      } else {
        out[o++] = 73; // I
        out[o++] = 78; // N
        out[o++] = 86; // V
        out[o++] = 65; // A
        out[o++] = 76; // L
        out[o++] = 73; // I
        out[o++] = 68; // D
        out[o++] = 10;
      }
    }
    n = 0;
    plus = 0;
    bad = 0;
    i++;
  } else if (c === 9 || c === 45 || c === 46 || c === 47 || c === 40 || c === 41) {
    i++; // other noise: tab, hyphen, dot, slash, round brackets
  } else if (c === 43) {
    // '+': only one, and no digit before it.
    if (plus || n > 0) {
      bad = 1;
      while (buf[i] !== 10) i++;
    } else {
      plus = 1;
      i++;
    }
  } else if (c === 35 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
    // First letter or '#': the rest of the line must be an extension:
    // marker (x, ext, ext., extension, #), blanks, 1-6 digits, blanks, end.
    let j = i;
    let markerOk = 1;
    if (c === 35 || (c | 32) === 120) {
      j = i + 1; // '#' or 'x'
    } else if (
      (c | 32) === 101 && // e
      (buf[i + 1] | 32) === 120 && // x
      (buf[i + 2] | 32) === 116 // t
    ) {
      if (
        (buf[i + 3] | 32) === 101 && // e
        (buf[i + 4] | 32) === 110 && // n
        (buf[i + 5] | 32) === 115 && // s
        (buf[i + 6] | 32) === 105 && // i
        (buf[i + 7] | 32) === 111 && // o
        (buf[i + 8] | 32) === 110 // n
      ) {
        j = i + 9; // extension
      } else if (buf[i + 3] === 46) {
        j = i + 4; // ext.
      } else {
        j = i + 3; // ext
      }
    } else {
      markerOk = 0;
    }
    if (markerOk) {
      while (buf[j] === 32 || buf[j] === 9) j++;
      let extDigits = 0;
      while (buf[j] >= 48 && buf[j] <= 57) {
        j++;
        extDigits++;
      }
      while (buf[j] === 32 || buf[j] === 9) j++;
      if (buf[j] === 13) j++; // CR of a CR LF line end
      if (extDigits >= 1 && extDigits <= 6 && buf[j] === 10) {
        i = j; // good extension dropped; finalize at the LF
      } else {
        bad = 1;
        i = j;
        while (buf[i] !== 10) i++;
      }
    } else {
      bad = 1;
      while (buf[i] !== 10) i++;
    }
  } else if (c === 13 && buf[i + 1] === 10) {
    i++; // CR of a CR LF line end is not part of the line
  } else {
    bad = 1; // any other character
    while (buf[i] !== 10) i++;
  }
}

writeFileSync(outDir + "/" + name.slice(0, name.length - 3) + ".out", out.subarray(0, o));
