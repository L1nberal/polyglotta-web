# OG image fonts: subset recipe

The social share image (`src/app/[locale]/opengraph-image.tsx`, rendered by
`src/features/og/render-og.tsx`) draws text with `next/og` (Satori), which cannot
use system fonts and accepts only static `ttf`, `otf` or `woff` files within a
500 KB bundle. The four `*-sub.ttf` files here are static instances of Noto Sans
and Noto Sans SC (SIL Open Font License 1.1) subset to the glyphs the OG strings
use. They are read on the server only and are never sent to a browser, so the
pages keep system fonts (D-10).

The licence texts are committed beside the fonts: `OFL-NotoSans.txt` and
`OFL-NotoSansSC.txt`.

## Source (pinned)

google/fonts commit `3be84ecb1cb6f259e6766badc72d86fcb28f5232` (main at the time
of subsetting, 2026-12-01):

- https://raw.githubusercontent.com/google/fonts/3be84ecb1cb6f259e6766badc72d86fcb28f5232/ofl/notosans/NotoSans%5Bwdth,wght%5D.ttf
- https://raw.githubusercontent.com/google/fonts/3be84ecb1cb6f259e6766badc72d86fcb28f5232/ofl/notosans/OFL.txt
- https://raw.githubusercontent.com/google/fonts/3be84ecb1cb6f259e6766badc72d86fcb28f5232/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf
- https://raw.githubusercontent.com/google/fonts/3be84ecb1cb6f259e6766badc72d86fcb28f5232/ofl/notosanssc/OFL.txt

## Tool

`fonttools==4.69.1` (PyPI), installed in a throwaway venv OUTSIDE the repo. It is
not a repo dependency. Never commit the venv or the variable source fonts.

## Commands

Run from a scratch directory outside the repo that holds the two variable fonts
as `NotoSans-VF.ttf` and `NotoSansSC-VF.ttf`. `OUT` is this directory and
`GLYPHS` is `og-glyphs.txt` beside this file.

```bash
python3 -m venv venv && venv/bin/pip install fonttools==4.69.1
for w in 400 600; do
  venv/bin/fonttools varLib.instancer NotoSans-VF.ttf wght=$w wdth=100 -o NotoSans-$w-inst.ttf
  venv/bin/pyftsubset NotoSans-$w-inst.ttf --text-file=$GLYPHS \
    --unicodes="U+0020-007E,U+00C0-00FF,U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01B0,U+0300-0301,U+0303,U+0309,U+0323,U+1EA0-1EF9,U+2013-2014,U+2018-201D,U+2026,U+00A9" \
    --layout-features='*' --no-hinting --desubroutinize --output-file=$OUT/NotoSans-$w-sub.ttf
  venv/bin/fonttools varLib.instancer NotoSansSC-VF.ttf wght=$w -o NotoSansSC-$w-inst.ttf
  venv/bin/pyftsubset NotoSansSC-$w-inst.ttf --text-file=$GLYPHS --unicodes="U+0020-007E" \
    --layout-features='*' --no-hinting --desubroutinize --output-file=$OUT/NotoSansSC-$w-sub.ttf
done
```

`og-glyphs.txt` is the exact text used for subsetting: every OG string of the
three catalogs (brand, hero headline, first sentence of the tagline, alt text,
the three language pills), NFC, one block per locale. Noto Sans supplies Latin
and Vietnamese; Noto Sans SC supplies the Han characters and full-width
punctuation (the image uses `fontFamily: "Noto Sans, Noto Sans SC"`).

## Output sha256

```
0c67409dd01c23aaf7df63f588603d129733ac4881e7e498d8c7b177ea6e8482  NotoSans-400-sub.ttf
a8dc48b2bf0fe46d8ad2f01fd830d5a1a67d93e4aaf2ce8c0d8ae939cc9a9e51  NotoSans-600-sub.ttf
6aae7178828367cb680c7e1e947b59f3cfa2566ce86da08dfa5ebd547c6a1cc7  NotoSansSC-400-sub.ttf
fc337d70eb85b2d401831776f81d483a9114ae76371d0bf6d07917674cae240f  NotoSansSC-600-sub.ttf
```

Total size 255,312 bytes for the four files (budget: under 400,000, enforced by
`tests/og-image.test.tsx`; hard cap 500 KB for the whole ImageResponse bundle).

## Rule: regenerate whenever an OG string gains a new character

The subsets are frozen to today's strings. A copy change that adds a Han
character or a Vietnamese form not in `og-glyphs.txt` renders as a silent tofu
box (Satori does not error). Regenerate `og-glyphs.txt` and the four fonts with
the commands above whenever an OG string gains a new character;
`tests/og-image.test.tsx` fails until you do.

2026-12-06 (plan 06-50, G-06-4): `og-glyphs.txt` was rewritten for the approved
landing copy and the four fonts were regenerated from the pinned source above
(fonttools 4.69.1, source sha256 `NotoSans[wdth,wght].ttf` bfb7bb69...6b3d and
`NotoSansSC[wght].ttf` a3041811...f0da). New characters outside the previous
coverage, all Han (Noto Sans SC): 在 U+5728, 语 U+8BED, 境 U+5883, 单 U+5355,
， U+FF0C, 从 U+4ECE, 开 U+5F00, 始 U+59CB, 学 U+5B66, 起 U+8D77. A fontTools
cmap check over all 80 distinct characters of `og-glyphs.txt` found every one in
Noto Sans or Noto Sans SC at both weights.

---

# Baloo 2 (display font, D-23)

`Baloo2-600-sub.ttf` is the heading face of the visual refresh (plan 06-12,
G-06-1). It is loaded in the browser through the Next.js local font loader
(`src/app/[locale]/fonts.ts`, the only file that imports the Next.js font loaders), which self-hosts it
under `/_next/static/media`: no browser request ever reaches a Google host.
Unlike the OG fonts above, this file IS sent to browsers, so it is a static
weight-600 instance subset to Latin and Vietnamese only (59,876 bytes, well
inside the 80 KB preloaded-font budget). Chinese headings fall through to the
system stack per glyph. The licence text is committed beside it as
`OFL-Baloo2.txt` (SIL Open Font License 1.1, "Copyright 2019 The Baloo 2 Project
Authors").

The developer chose this local delivery over the Google font loader ("approved-local")
so builds need no network access.

## Source (pinned)

google/fonts commit `38f49ace70adb7c6cfa5953562eba3fd59a01cb7` (head of main at
the time of subsetting, 2026-12-02):

- https://raw.githubusercontent.com/google/fonts/38f49ace70adb7c6cfa5953562eba3fd59a01cb7/ofl/baloo2/Baloo2%5Bwght%5D.ttf
- https://raw.githubusercontent.com/google/fonts/38f49ace70adb7c6cfa5953562eba3fd59a01cb7/ofl/baloo2/OFL.txt

Input sha256 (variable source, never committed):

```
d47a6852548059b1db49a1319d06d499d546c3fa2237cf9eee9c43c8abb025c2  Baloo2[wght].ttf
ad09b05dc8bc678c9daf7c4c5f7ef1f55e5726127f4330b2e98e40b9dffcb860  OFL.txt
```

## Tool

`fonttools==4.69.1` (PyPI), in a throwaway venv OUTSIDE the repo (same tool as the
OG fonts). Not a repo dependency. The result is a TTF, so no `brotli` package is
needed. Never commit the venv or the variable source font.

## Commands

Run from a scratch directory outside the repo that holds the variable font as
`Baloo2-VF.ttf`.

```bash
python3 -m venv venv && venv/bin/pip install fonttools==4.69.1
venv/bin/python -m fontTools varLib.instancer Baloo2-VF.ttf wght=600 -o Baloo2-600-inst.ttf
venv/bin/python -m fontTools.subset Baloo2-600-inst.ttf \
  --unicodes="U+0020-007E,U+00A0-00FF,U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01B0,U+0300-0301,U+0303,U+0309,U+0323,U+1EA0-1EF9,U+2013-2014,U+2018-201D,U+2026,U+20AB" \
  --layout-features='*' --no-hinting --desubroutinize --output-file=Baloo2-600-sub.ttf
```

(The GPOS "OTLOffsetOverflowError" lines fonttools prints while saving are its
own automatic repair and are not an error.)

## Output sha256

```
028443ec23a8aae4850cc8f4ff098c8d16c5e491da4bfa481abe275878f19ce3  Baloo2-600-sub.ttf
ad09b05dc8bc678c9daf7c4c5f7ef1f55e5726127f4330b2e98e40b9dffcb860  OFL-Baloo2.txt
```

## Rule: regenerate when a heading gains a character outside the subset

Every heading string of the `landing` namespace in Latin or Vietnamese is
covered today. A heading that gains a character outside the ranges above falls
back to the system stack for that glyph (no tofu, since `--font-heading` ends in
the system stack). Regenerate with the commands above and a wider `--unicodes`
list if that matters.
