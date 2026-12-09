# 旅のしおりのデータ

このリポジトリには、旅のしおりの中身（旅程・写真・色）だけが入っています。画面の作りは公開リポジトリの [aiskay/trip-itinerary](https://github.com/aiskay/trip-itinerary) にあり、ここの旅と組み合わせて、しおりのサイトができます。

```
<slug>/            旅ごとのフォルダ（例: sample）
  trip.ts          旅程のデータ
  paths.ts         地図に描く道筋（ある旅だけ）
  theme.css        しおりの差し色
  images/          写真
  deploy.jsonc     公開先の設定（公開する旅だけ）
design-log.md      旅ごとに見た目を確かめた記録
.github/workflows/ 変更を確かめて公開する仕組み
```

## GitHub の画面で直す

開発の道具は要りません。ブラウザだけで直せます。

1. 直したいファイル（例: `sample/trip.ts`）を開き、右上の鉛筆のアイコンを押す。
2. 書き換えたら、右上の「Commit changes...」を押す。
3. 直した内容を一言で書き（例: 「2 日目の昼食の時刻を直す」）、どちらかを選んで確定する。
   - 「Commit directly to the main branch」: すぐに確かめて、問題がなければ公開する。小さな直しはこちら。
   - 「Create a new branch ... and start a pull request」: 確かめるだけで、公開はしない。大きな直しや、ほかの人に見てほしいときはこちら。見てもらったら「Merge pull request」で公開する。

写真を足すときは、`<slug>/images/` を開いて「Add file」→「Upload files」を使います。写真は `trip.ts` にも書く必要があり、作者やライセンスの書き方に決まりがあるので、足したら持ち主に知らせてください。

## 書いてはいけないもの

しおりの URL は、知っている人なら誰でも開けます。次のものは書かないでください。書くと、確かめる段階で止まります。

- 予約番号・確認番号、氏名、旅券番号、電話番号、メールアドレス

分からないことは、推測で書かずに `unconfirmed: true` を付けると、しおりに「要確認」と出ます。

## 確かめた結果を見る

保存すると、数分で自動の確認が終わります。リポジトリのトップや、直したファイルの履歴に出る印で結果が分かります。

- 緑の ✓: 問題なし。main に入れた変更は、続けて公開まで済んでいる。
- 赤の ✗: どこかに問題がある。印を押して「Details」を開くと、ファイル名と行番号が出る（例: `sample/trip.ts(120,5): error ...`）。直し方が分からなければ、持ち主に知らせる。失敗すると、GitHub からメールも届く。

画面の作り（aiskay/trip-itinerary）が新しくなったときは、上の「Actions」→「しおりの確認と公開」→「Run workflow」で公開し直せます。

## 雛形として使う（持ち主向け）

このフォルダは、aiskay/trip-itinerary の `trips/examples/` にある雛形です。共有する相手のまとまりごとに、Private リポジトリを 1 つ作ります（GitHub の閲覧権はリポジトリ単位のため）。

1. `trips/examples/` を `trips/<名前>/` に写し、`sample/` を消して、旅のフォルダを置く。
2. この README の冒頭を、そのリポジトリに合わせて直す。
3. `trips/<名前>/` で `git init` し、`gh repo create aiskay/trip-<名前> --private --source=. --push` で作る。
4. 公開する旅には `deploy.jsonc` を置き、Secrets と Variables を登録する（aiskay/trip-itinerary の docs/deploy-cloudflare-drop.md「GitHub から自動で公開する」）。
5. 「Settings」→「Collaborators」から同行者を招待する。
