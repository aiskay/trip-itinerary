---
name: new-trip
description: 新しい旅のしおりを trips/<slug>/ に作る、または既存の旅のデータを大きく書き換えるときに使う。目的地・日程・タイムゾーン・通貨を確かめ、データ、アクセント色、写真、クレジットをそろえる。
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

## 2. フォルダを作る

```
trips/<slug>/
  trip.ts      # trips/sample/trip.ts を手本に、構造だけをまねる（中身は写さない）
  theme.css    # --trip-accent / --trip-accent-wash / --trip-on-accent の 3 つ
  images/      # 長辺 1920px 程度の元画像
```

- `<slug>` は半角英小文字とハイフン（例: `uyuni`、`kyoto-2027`）。
- 架空のデータで試すときだけ `sample: true` にする。

## 3. アクセント色を決める

frontend-design スキルを使い、旅先の素材・文化・風景から 1 色を選ぶ。

- 由来を theme.css のコメントに書く。
- 文字にも使うので、白地・`ground`（#e9edf1）・`mist`（#f2f4f7）の上で、コントラストを 4.5:1 以上にする: `vp run contrast "#rrggbb"`、`vp run contrast "#rrggbb" "#e9edf1"`、`vp run contrast "#rrggbb" "#f2f4f7"`
- 地図の線にも使う。地図の背景（淡い灰色と水色）の上で見分けられる色にする。
- `--trip-accent-wash` は、アクセント色を白に 90% ほど混ぜた淡い色にする。
- ダークモード用に、同じ色相で明るくした 3 色も `@media screen and (prefers-color-scheme: dark)` に書く。券（paper #2e3644）と mist（#394252）の上で 4.5:1 以上にする（docs/design-system.md「ダークモード」）。
- 避ける色: クリーム地とテラコッタ、蛍光の緑、紫のグラデーション、紺と赤と白だけの配色（docs/design-system.md「使わないもの」）。
- 訪れる国ごとに、`trip.ts` の `countries` にインクの色（国旗の色から、白・ground・mist の上で 4.5:1 以上）と国旗の形を書き、各日に `country` を書く（docs/content-and-data.md「国（countries）」）。

## 4. データを入れる

- ユーザーが渡した情報と、出典で確かめた情報だけを書く。
- 推測で埋めた値、出典を確かめていない値には `unconfirmed: true` を付ける。
- 予定の見出しと移動の `label` は、docs/content-and-data.md「予定と移動の書き方」の型にそろえる。
- 予定ごとに現地時間で書く。日付のタイムゾーンと違う場所では、予定に `timeZone` を書く。
- 移動（`kind: "move"`）は予定の間に入れ、手段と所要時間（分）を書く。
- 通貨が `src/lib/money.ts` の `CURRENCIES` になければ、記号と名前を足す。

## 5. 地図の座標

docs/content-and-data.md「地図の座標」に従う。

- 座標は `[経度, 緯度]` の順。OpenStreetMap で場所を開き、URL や「この場所」から読む。推測した座標を書かない。
- 見どころは `place.coords`、駅や集合場所のような場所のない予定は `at`、宿は `stays[].coords` に書く。
- フライトの両端は `airports`（IATA コード → 座標）に書けば、予定に座標を書かなくてよい。
- `mapAreas` に、旅全体と都市ごとの範囲（南西と北東の 2 点）を足す。1 日の範囲が自動で合わないときだけ、`days[].mapArea` で指定する。
- 書いたら `vp run dev <slug>` の地図画面で、点が正しい場所にあり、線が日ごとにつながっているかを見る。

## 6. 写真

- 自分の写真、または Wikimedia Commons の CC0 / CC BY / パブリックドメインだけを使う（SA・NC・ND は使わない）。
- `credits` に作品名・作者・ライセンス・URL・改変内容を書く。
- 表紙（`cover`）と見どころ（`place.photo`）の `alt` に、写っているものを具体的に書く。

## 7. 確かめる

```bash
vp run dev <slug>        # 目で確かめる
vp check
vp run e2e <slug>
vp run check-dist <slug>
```

最後に `/review-trip` で見た目のレビューを 2 周以上行う。報告では、`unconfirmed` の件数と、確かめていない項目の一覧を出す。
