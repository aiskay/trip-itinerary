#!/usr/bin/env node
// Pre-publish check for one trip. Usage: vp run check-dist <slug>
// Exits 1 when something must be fixed before dropping dist/<slug>/ on Cloudflare Drop.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const slug = process.argv[2];
if (!slug) {
  console.error("Usage: vp run check-dist <slug>");
  process.exit(1);
}

const dist = join(ROOT, "dist", slug);
const source = join(ROOT, "trips", slug, "trip.ts");
const errors = [];
const warnings = [];

// Cloudflare does not publish Drop limits. These are the figures third-party write-ups
// report (2026-07); keep under them until official numbers exist.
const MAX_FILES = 1000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

if (!existsSync(join(dist, "index.html"))) {
  errors.push(`dist/${slug}/index.html がない。先に vp run build ${slug} を実行する`);
} else {
  const files = walk(dist);
  const sizes = files.map((file) => ({ file, bytes: statSync(file).size }));
  const total = sizes.reduce((sum, s) => sum + s.bytes, 0);
  const largest = sizes.toSorted((a, b) => b.bytes - a.bytes)[0];

  console.log(`ファイル数 ${files.length} / 合計 ${(total / 1024 / 1024).toFixed(1)} MiB`);
  console.log(
    `最大のファイル ${relative(dist, largest.file)} (${(largest.bytes / 1024).toFixed(0)} KiB)`,
  );

  if (files.length > MAX_FILES) errors.push(`ファイル数が ${MAX_FILES} を超えている`);
  if (largest.bytes > MAX_FILE_BYTES) errors.push(`25 MiB を超えるファイルがある`);

  const html = readFileSync(join(dist, "index.html"), "utf8");
  if (!/<meta name="robots" content="noindex/.test(html)) errors.push("noindex の meta がない");
  if (!existsSync(join(dist, "robots.txt"))) errors.push("robots.txt がない");
  if (!existsSync(join(dist, "sw.js"))) warnings.push("sw.js がない（オフラインで開けない）");
  if (files.some((f) => /\.(map|env)$|\.env\./.test(f))) {
    errors.push("ソースマップか .env が dist に入っている");
  }
}

if (!existsSync(source)) {
  errors.push(`trips/${slug}/trip.ts がない`);
} else {
  const text = readFileSync(source, "utf8");
  // Things that must never be published (docs/content-and-data.md).
  const patterns = [
    [/[\w.+-]+@[\w-]+\.[\w.-]+/, "メールアドレス"],
    [/\+\d[\d\s()-]{7,}\d|\b0\d{1,4}-\d{1,4}-\d{3,4}\b/, "電話番号"],
    [/\b[A-Z]{2}\d{7}\b/, "旅券番号"],
    [/予約番号|確認番号|パスポート番号|旅券番号|PNR|confirmation/i, "予約番号などの語"],
    [/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6}\b/, "6 桁の予約コードらしい文字列"],
  ];
  const lines = text.split("\n");
  for (const [pattern, label] of patterns) {
    lines.forEach((line, i) => {
      if (pattern.test(line) && !line.trim().startsWith("//")) {
        errors.push(`${label}の疑い: trips/${slug}/trip.ts:${i + 1}: ${line.trim()}`);
      }
    });
  }

  const unconfirmed = (text.match(/unconfirmed:\s*true/g) ?? []).length;
  if (unconfirmed > 0) warnings.push(`「要確認」が ${unconfirmed} 件残っている`);
  if (/sample:\s*true/.test(text)) warnings.push("sample: true（サンプル表示）のまま");
}

for (const w of warnings) console.log(`注意: ${w}`);
for (const e of errors) console.error(`エラー: ${e}`);
if (errors.length > 0) process.exit(1);
console.log(`dist/${slug}/ は公開前チェックを通過した`);
