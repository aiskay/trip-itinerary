#!/usr/bin/env node
// Pre-publish check for one trip. Usage: vp run check-dist <slug>
// Exits 1 when something must be fixed before dropping dist/<slug>/ on Cloudflare Drop.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { distDir, rel, tripDir } from "./trips.mjs";

const slug = process.argv[2];
if (!slug) {
  console.error("Usage: vp run check-dist <slug>");
  process.exit(1);
}

const dist = distDir(slug);
const dir = tripDir(slug);
const errors = [];
const warnings = [];

// Cloudflare does not publish Drop limits. These are the figures third-party write-ups
// report (2026-07); keep under them until official numbers exist.
const MAX_FILES = 1000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

/**
 * Files in the trip folder that the build can put on the page as text: trip.ts and whatever it
 * imports (paths.ts, theme.css, data split into modules). Photos are re-encoded without their
 * metadata, and deploy.jsonc only configures the Worker, so neither is read here.
 */
const PAGE_SOURCE = /\.(?:[cm]?[jt]sx?|json|css)$/;

// Things that must never be published (docs/content-and-data.md).
const PRIVATE = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/, "メールアドレス"],
  [/\+\d[\d\s()-]{7,}\d|\b0\d{1,4}-\d{1,4}-\d{3,4}\b/, "電話番号"],
  [/\b[A-Z]{2}\d{7}\b/, "旅券番号"],
  [/予約番号|確認番号|パスポート番号|旅券番号|PNR|confirmation/i, "予約番号などの語"],
  // Not a colour such as #2F4FD8.
  [/(?<!#)\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6}\b/, "6 桁の予約コードらしい文字列"],
];

/**
 * Images a trip can put in dist/. Photos imported with ?photo are re-encoded without their
 * metadata; an image imported any other way is copied as it is, with where and when it was taken.
 */
const IMAGE = /\.(?:jpe?g|png|webp|avif|heic|heif)$/i;

/**
 * EXIF (GPS, camera, time), XMP or IPTC left in an image, found by walking its container rather
 * than searching the bytes, so compressed pixels never look like metadata.
 */
function imageMetadata(bytes) {
  const ascii = (start, length) => bytes.toString("latin1", start, start + length);
  // JPEG: APP1 holds EXIF and XMP, APP13 holds IPTC. The segments end where the pixels start.
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let at = 2; at + 4 <= bytes.length && bytes[at] === 0xff;) {
      const marker = bytes[at + 1];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0xff) {
        at += 1;
        continue;
      }
      if (marker === 0xe1 && ascii(at + 4, 6) === "Exif\0\0") return "EXIF";
      if (marker === 0xe1 && ascii(at + 4, 20) === "http://ns.adobe.com/") return "XMP";
      if (marker === 0xed) return "IPTC";
      at += 2 + bytes.readUInt16BE(at + 2);
    }
    return undefined;
  }
  // PNG: chunks up to IEND.
  if (ascii(1, 3) === "PNG") {
    for (let at = 8; at + 8 <= bytes.length;) {
      const type = ascii(at + 4, 4);
      if (type === "eXIf") return "EXIF";
      if (/^[itz]TXt$/.test(type) && ascii(at + 8, 17) === "XML:com.adobe.xmp") return "XMP";
      if (type === "IEND") break;
      at += 12 + bytes.readUInt32BE(at);
    }
    return undefined;
  }
  // WebP: RIFF chunks.
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    for (let at = 12; at + 8 <= bytes.length;) {
      const type = ascii(at, 4);
      if (type === "EXIF") return "EXIF";
      if (type === "XMP ") return "XMP";
      const size = bytes.readUInt32LE(at + 4);
      at += 8 + size + (size % 2);
    }
    return undefined;
  }
  // AVIF and HEIF: metadata is an item listed in the meta box; the pixels are in mdat.
  if (ascii(4, 4) === "ftyp") {
    for (let at = 0; at + 8 <= bytes.length;) {
      let size = bytes.readUInt32BE(at);
      if (size === 1 && at + 16 <= bytes.length) size = Number(bytes.readBigUInt64BE(at + 8));
      if (size === 0) size = bytes.length - at;
      if (size < 8) break;
      if (ascii(at + 4, 4) === "meta") {
        const meta = ascii(at, size);
        if (meta.includes("Exif")) return "EXIF";
        if (meta.includes("application/rdf+xml")) return "XMP";
        break;
      }
      at += size;
    }
  }
  return undefined;
}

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
  for (const file of files.filter((f) => IMAGE.test(f))) {
    const kind = imageMetadata(readFileSync(file));
    if (kind) {
      errors.push(
        `撮影場所などの情報（${kind}）が残っている画像: ${relative(dist, file)}。写真は ?photo を付けて読み込む`,
      );
    }
  }
}

if (!dir) {
  errors.push(`trips/<repo>/${slug}/trip.ts がない`);
} else {
  const sources = walk(dir).filter(
    (file) =>
      PAGE_SOURCE.test(file) &&
      !relative(dir, file)
        .split(sep)
        .some((part) => part.startsWith(".")),
  );
  let unconfirmed = 0;
  let sample = false;
  for (const file of sources) {
    const text = readFileSync(file, "utf8");
    const lines = text.split("\n");
    for (const [pattern, label] of PRIVATE) {
      lines.forEach((line, i) => {
        if (pattern.test(line) && !line.trim().startsWith("//")) {
          errors.push(`${label}の疑い: ${rel(file)}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    unconfirmed += (text.match(/unconfirmed:\s*true/g) ?? []).length;
    if (/sample:\s*true/.test(text)) sample = true;
  }
  console.log(`個人情報を探したファイル: ${sources.map((f) => relative(dir, f)).join("、")}`);
  if (unconfirmed > 0) warnings.push(`「要確認」が ${unconfirmed} 件残っている`);
  if (sample) warnings.push("sample: true（サンプル表示）のまま");
}

for (const w of warnings) console.log(`注意: ${w}`);
for (const e of errors) console.error(`エラー: ${e}`);
if (errors.length > 0) process.exit(1);
console.log(`dist/${slug}/ は公開前チェックを通過した`);
