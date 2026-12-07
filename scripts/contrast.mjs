#!/usr/bin/env node
// WCAG contrast ratio. Usage: vp run contrast "#a3174b" ["#ffffff"]
const HEX = /^#[0-9a-f]{6}$/i;
const [fg, bg = "#ffffff"] = process.argv.slice(2);
if (!HEX.test(fg ?? "") || !HEX.test(bg)) {
  console.error('Usage: vp run contrast "#rrggbb" ["#rrggbb"]');
  process.exit(1);
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function verdict(ratio) {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "大きな文字のみ AA";
  return "不足";
}

const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
const ratio = (hi + 0.05) / (lo + 0.05);
console.log(`${fg} / ${bg}: ${ratio.toFixed(2)}:1 (${verdict(ratio)})`);
process.exit(ratio >= 4.5 ? 0 : 1);
