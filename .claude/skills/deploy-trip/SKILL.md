---
name: deploy-trip
description: 旅のしおりを Cloudflare Drop で公開する準備をする。ビルド、テスト、公開前チェックを行い、ドラッグする手順を案内する。
disable-model-invocation: true
---

# Cloudflare Drop で公開する

手順の詳細と前提は docs/deploy-cloudflare-drop.md。公開は外部への公開なので、実行してよいかを必ずユーザーに確かめる。

## 1. 確かめる

```bash
vp run e2e <slug>
vp run check-dist <slug>
```

- エラーがあれば直す。直せないものは、理由をユーザーに伝える。
- 「注意」（要確認の残り、`sample: true` のまま）は一覧にしてユーザーに見せ、公開してよいかを聞く。
- trips/<slug>/trip.ts を読み、予約番号・氏名・連絡先が入っていないことを目でも確かめる。

## 2. 公開の手順を案内する

既定ではユーザーが自分で行う。

1. https://www.cloudflare.com/drop/ を開く。
2. `dist/<slug>/` フォルダをドラッグする（`dist/` ごとではない）。
3. 出た URL をスマートフォンで開いて確かめる。
4. 残すなら、60 分以内に Claim する。Claim の URL は他人に渡さない。

## 3. CLI で公開する場合

ユーザーが CLI での公開をはっきり頼んだときだけ実行する。

```bash
vp dlx wrangler@latest deploy ./dist/<slug> --name <slug> --temporary --compatibility-date <今日の日付>
```

- 出力された公開 URL と Claim の URL をユーザーに伝える。Claim の URL は機密で、60 分で失効することも伝える。
- wrangler がサインイン済みなら `--temporary` を付けない。

## 3b. 費用を全員で共有する場合（Workers）

ユーザーが費用の共有をはっきり望み、Workers での公開を頼んだときだけ実行する。手順は docs/deploy-cloudflare-drop.md「費用を全員で共有する」。

- `wrangler.jsonc` の `name` と `assets.directory` が旅に合っているか確かめる。
- サインイン済みのアカウントが要る。サインインの操作はユーザーに頼む。

## 4. 記録する

公開した日付、URL（ユーザーが記録を望む場合だけ）、更新の手順で分かったことを docs/deploy-cloudflare-drop.md の「更新（未検証）」に書き足す。
