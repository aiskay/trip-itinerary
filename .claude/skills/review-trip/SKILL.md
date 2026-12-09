---
name: review-trip
description: 旅のしおりの見た目と使い勝手を、実際のブラウザのスクリーンショットで検証して直すときに使う。4 つの幅・旅行中の状態・印刷を撮り、プロのデザイナーの目で問題を挙げ、直して撮り直すことを最低 2 周くり返す。
---

# 見た目と使い勝手のレビュー

`<slug>` を省いたら `sample` を対象にする。ブラウザ操作は `playwright-cli` を使う（Playwright MCP は使えない）。

## 1. 撮る

```bash
vp run e2e <slug>
```

- `artifacts/{360,390,768,1440}-{plan,map,bookings,info}.png`（ページ全体）と `artifacts/print.pdf` ができる。
- 地図の背景は OpenFreeMap から取るので、通信できる状態で撮る。
- テストが落ちたら、先にそれを直す。

旅行中の状態（今日の日、「いま」の位置、次の予定）は、時計を固定して撮る:

```bash
vp run preview <slug>   # 別のシェルで、またはバックグラウンドで
playwright-cli -s=review open http://localhost:4173/
playwright-cli -s=review resize 390 844
playwright-cli -s=review run-code "async page => { await page.clock.setFixedTime(new Date('<旅行中の日付>T15:00:00Z')); await page.reload(); }"
playwright-cli -s=review screenshot --filename=artifacts/review/<周>-390-today.png
playwright-cli -s=review close
```

キーボード操作（Tab と矢印キー、フォーカスの見え方）と `set-reduced-motion reduce` も確かめる。

## 2. 見る

画像は Read で開いて目で見る。PDF は 1〜2 ページ目を見る。

書体は自前で配信している（IBM Plex Sans JP と Archivo）ので、この環境でも実機と同じ字形で見える。地図の文字だけは、端末の日本語フォントで描かれる。

## 3. 問題を挙げる

プロの UI/UX デザイナーとして、次の観点で具体的に書く（「〇〇が△△なので××」の形）。

- 最初の画面: 旅行中に、今日の次の予定がスクロールせずに分かるか。
- 情報の階層: 時刻・場所・移動が見分けられるか。いちばん大事なものがいちばん目立つか。
- 読みやすさ: 文字の大きさ、コントラスト、行長、日本語の折り返し、字下げのずれ。
- 一貫性: 余白がトークンどおりか、そろえる線がそろっているか、同じ種類の情報が同じ形か。
- 操作: タップ領域、固定要素との重なり、切り替えたあとのスクロール位置、行き止まり。
- AI にありがちな既定デザインになっていないか（docs/design-system.md「使わないもの」）。
- 文章: 不要な英語、宣伝文句、同じリンクのくり返し、和語の不自然な言い換え。予定の見出しが docs/content-and-data.md の型にそろっているか。
- 地図: 全行程と各都市で、点と線が枠に収まり、文字が切れたり重なったりしていないか。線の種類（飛行機・地上・徒歩）が凡例と合っているか。一覧の予定を押すと、吹き出しが出て地図が動くか。
- 印刷: 紙で意味のないもの（ボタン、残り日数）が出ていないか。

## 4. 直して撮り直す

- 直したら 1. から撮り直す。最低 2 周。問題がなくなるか、残りが好みの範囲になるまで続ける。
- 直すときも CLAUDE.md のトークンと禁止事項を守る（トークンにない余白や色を足さない）。

## 5. 記録する

日付・対象・周ごとの「問題 → 直し方」の表と、次の旅へのメモを、記録の先頭に足す。記録先は旅の置き場所で決まる。

- 実際の旅（`trips/<repo>/<slug>/`、Private）: その旅のリポジトリの `trips/<repo>/design-log.md`。旅の名前・場所・日程が入るため、公開する `docs/design-log.md` には書かない。
- どの旅にも当てはまること（UI の直し、データの書き方、レビューの手順の教訓）: `docs/design-log.md` にも、旅の名前を出さずに書く。
- `trips/examples/` の架空の旅や UI だけのレビュー: `docs/design-log.md`。

最終報告には、検証した幅と状態、直したこと、残った課題、検証していないこと（実機、Drop 上での表示など）を書く。
