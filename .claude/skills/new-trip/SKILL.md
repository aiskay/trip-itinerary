---
name: new-trip
description: 新しい旅のしおりを trips/<repo>/<slug>/ に作る、または既存の旅のデータを大きく書き換えるときに使う。目的地・日程・タイムゾーン・通貨を確かめ、データ、アクセント色、写真、クレジットをそろえる。
---

# 新しい旅を追加する

CLAUDE.md と docs/content-and-data.md のルールに従う。とくに「確かめていない情報を事実として書かない」「予約番号や個人情報を載せない」を守る。

## 1. 聞くこと

足りないものだけを、まとめて聞く。

- 目的地（国・都市）と日程（出発日・帰着日）
- 旅のしおりの名前（表紙の写真の上に大きく出す。12 字以内が目安）
- 同行者の人数と、しおりを誰に見せるか（公開範囲の判断に使う）
- 手元にある確定情報: 航空券（便名・時刻・空港・ターミナル）、宿（名前・住所・チェックイン/アウト）、予約済みのツアー
  - 予約確認書を貼ってもらう場合は、予約番号・氏名・電話・メールを書き写さないと伝える
- 写真: 自分で撮ったものを使うか、Wikimedia Commons から探すか
- 宿の位置を地図に出してよいか（同行者以外も開ける URL なので、出したくなければ宿に `coords` を書かない）
- 一緒に作る相手と、どの旅のリポジトリに入れるか（下の「2. 置き場所を決める」）

## 2. 置き場所を決める

実際の旅は、このリポジトリ（公開）には入れない。一緒に作る相手のまとまりごとの Private リポジトリ（`aiskay/trip-<名前>`）を `trips/<名前>/` に clone して、その中に置く。GitHub の閲覧権はリポジトリ単位なので、同じリポジトリの旅は、そのリポジトリの全員に見える。

- 既にある旅のリポジトリ（`trips/` の下の、`examples` 以外のフォルダ）と、その相手で足りるかをユーザーに聞く。
- 相手が違うなら、新しいリポジトリを作る。`trips/examples/` を `trips/<名前>/` に写して `sample/` を消し、README の冒頭を直す（trips/examples/README.md「雛形として使う」）。`git init` のあと、`gh repo create aiskay/trip-<名前> --private --source=. --push` は、実行してよいかをユーザーに確かめてから行う。同行者の招待はユーザーが行う。
- 架空のデータで試すだけなら、`trips/examples/<slug>/` に置き、`sample: true` にする（公開リポジトリに入る）。

## 3. フォルダを作る

```
trips/<repo>/<slug>/
  trip.ts       # trips/examples/sample/trip.ts を手本に、構造だけをまねる（中身は写さない）
  theme.css     # --trip-accent / --trip-accent-wash / --trip-on-accent の 3 つ
  images/       # 長辺 1920px 程度の元画像
  deploy.jsonc  # 公開するときだけ（docs/deploy-cloudflare-drop.md「GitHub から自動で公開する」）
```

- `<slug>` は半角英小文字とハイフン（例: `uyuni`、`kyoto-2027`）。すべてのリポジトリで重ならないようにする（重なると `vp run` が止まる）。
- 型は `import type { Trip } from "@shiori/types/trip";` で読む（フォルダの深さに関係なく使える）。
- `trips/<repo>/` は gitignore されているので、Grep や Glob では見つからない。パスを直接指定して読む。

## 4. アクセント色を決める

frontend-design スキルを使い、旅先の素材・文化・風景から 1 色を選ぶ。

- 由来を theme.css のコメントに書く。
- **青・緑・紫の系統から選ぶ。** 宿泊は珊瑚、観光と食事は琥珀なので、赤・橙・黄を選ぶと移動と区別がつかない。
- 文字にも使うので、白地・`ground`（#f2f3f5）・`mist`（#f4f5f7）の上で、コントラストを 4.5:1 以上にする: `vp run contrast "#rrggbb"`、`vp run contrast "#rrggbb" "#f2f3f5"`、`vp run contrast "#rrggbb" "#f4f5f7"`
- 地図の線と表紙の夜の色にも使う。色付きの地図の背景（水の青、森の緑、砂色）の上で見分けられる色にする。
- `--trip-accent-wash` は、アクセント色を白に 90% ほど混ぜた淡い色にする。
- ダークモード用に、同じ色相で明るくした 3 色も `@media screen and (prefers-color-scheme: dark)` に書く。カード（paper #2c2e34）と mist（#373a41）の上で 4.5:1 以上にする（docs/design-system.md「旅ごとのアクセント色」）。
- 避ける色: クリーム地とテラコッタ、蛍光の緑、紺と赤と白だけの配色（docs/design-system.md「旅ごとのアクセント色」）。
- 訪れる国ごとに、`trip.ts` の `countries` に国旗の形と色を書き、各日に `country` を書く（docs/content-and-data.md「国（countries）」）。
- 表紙の旅の名前は 2 行: `title` がタイトル（旅の目的地が分かる名前）、`region` がその下のサブタイトル。サブタイトルは地域名を並べるだけでなく、旅を表す短い一言にしてよい（例「天空の鏡から、天使の街へ」）。どちらも 1 行に収まる短さにする。

## 5. データを入れる

- ユーザーが渡した情報と、出典で確かめた情報だけを書く。
- 推測で埋めた値、出典を確かめていない値には `unconfirmed: true` を付ける。
- 予定の見出しと移動の `label` は、docs/content-and-data.md「予定と移動の書き方」の型にそろえる。
- 予定ごとに現地時間で書く。日付のタイムゾーンと違う場所では、予定に `timeZone` を書く。
- 移動（`kind: "move"`）は予定の間に入れ、手段と所要時間（分）を書く。
- 通貨が `src/lib/money.ts` の `CURRENCIES` になければ、記号と名前を足す。

## 6. 地図の座標

docs/content-and-data.md「地図の座標」に従う。

- 座標は `[経度, 緯度]` の順。OpenStreetMap で場所を開き、URL や「この場所」から読む。推測した座標を書かない。
- 見どころは `place.coords`、駅や集合場所のような場所のない予定は `at`、宿は `stays[].coords` に書く。
- フライトの両端は `airports`（IATA コード → 座標）に書けば、予定に座標を書かなくてよい。
- `mapAreas` に、旅全体と都市ごとの範囲（南西と北東の 2 点）を足す。1 日の範囲が自動で合わないときだけ、`days[].mapArea` で指定する。
- 書いたら `vp run dev <slug>` の地図画面で、点が正しい場所にあり、線が日ごとにつながっているかを見る。

## 7. 写真

- 自分の写真、または Wikimedia Commons の CC0 / CC BY / パブリックドメインだけを使う（SA・NC・ND は使わない）。
- `credits` に作品名・作者・ライセンス・URL・改変内容を書く。
- 表紙（`cover`）と見どころ（`place.photo`）の `alt` に、写っているものを具体的に書く。

## 8. 確かめる

```bash
vp run dev <slug>        # 目で確かめる
vp check
vp run typecheck         # gitignore された旅のリポジトリの trip.ts は vp check では検査されないため
vp run e2e <slug>
vp run check-dist <slug>
```

旅のリポジトリでの commit と push は、ユーザーに確かめてから行う。main に push すると、その CI が公開まで行う（Secrets を登録済みの場合）。

最後に `/review-trip` で見た目のレビューを 2 周以上行う。報告では、`unconfirmed` の件数と、確かめていない項目の一覧を出す。
