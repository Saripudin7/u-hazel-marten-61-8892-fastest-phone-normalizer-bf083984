[![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984.svg)](https://make.fun/c/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![Rank](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/Saripudin7/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/rank.svg)](https://make.fun/c/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![Reward](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/Saripudin7/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/reward.svg)](https://make.fun/c/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)

# Fastest Phone Normalizer

Node 22 program that normalizes messy international phone numbers to
E.164 form (or `INVALID`), one output line per input line, following the
seven steps and 46-calling-code table in the competition rules.

`main.ts` is a one-line import of `main.mjs` (avoiding per-start
type-stripping cost). The implementation makes a single pass over the
input bytes with no per-line strings: digits collect into a reused
scratch array, calling codes resolve through packed `Int32Array`
lookup tables, invalid lines skip straight to the line end, and answers
are written into a preallocated output buffer.

## Run

```sh
MAKEFUN_INPUT_DIR=/input MAKEFUN_OUTPUT_DIR=/output node main.ts
```

It reads the only file in the input directory (`<id>.in`) and writes
`<id>.out` in the output directory, defaulting to `/input` and
`/output`. Only Node.js built-in modules, no network, byte-identical
output on every run.
