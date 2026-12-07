# Cloudflare Drop で公開する

[Cloudflare Drop](https://www.cloudflare.com/drop/) は、静的サイトのフォルダ（または ZIP）をブラウザにドラッグするだけで、`workers.dev` の URL に公開できるサービス（2026 年 7 月開始）。

## 前提（2026-12 時点で確認した内容）

- 置けるのは静的ファイルだけ。フォルダの直下に `index.html` が必要。
- 公開直後は一時的なプレビュー。60 分以内に **Claim**（Cloudflare アカウントでサインインして引き取る）しないと消える。
- Claim すると、自分のアカウントの通常のデプロイになる。独自ドメインの接続や、閲覧者の制限（Cloudflare Access）ができる。
- 公式の案内には、ファイル数・サイズの上限、`_headers` や `_redirects`、SPA の設定についての記載がない。第三者の記事には「1,000 ファイル、1 ファイル 25 MiB」とある。`check-dist` はこの値で確かめる。
- Claim したあとの更新方法（同じ URL に新しい版を出す手順）は、公式に記載がない。下の「更新」は未検証。

このリポジトリは、これらの前提に合わせて作っている。index.html 1 枚、相対パス、ハッシュによる画面状態、サーバー設定なし。

## 外部への通信

公開したしおりが外に通信するのは、地図の背景だけ。

- `https://tiles.openfreemap.org` から、地図のタイルと文字（グリフ）を読む。OpenFreeMap はキーも登録も要らない無料のサービスで、データは OpenStreetMap。帰属表示は地図の右下と情報画面に出している。
- 地図の点と線（旅程の場所と移動）は、しおり自身のデータから描く。通信できなくても出る。
- 一度見た範囲のタイルは Service Worker が端末に残す（`shiori-map`）。出発前に、各都市の地図を一度開いておくと、現地で通信できなくても背景が出る。
- OpenFreeMap が止まっていると、背景は出ず、点と線だけが出る（画面にその旨を表示する）。

## 手順

```bash
vp run build <slug>
vp run e2e <slug>          # 4 つの幅、オフライン、印刷まで確かめる
vp run check-dist <slug>   # エラーが 0 件になるまで直す
```

`check-dist` の「注意」も確かめる。

- 「要確認」が残っている場合: 公開してよい内容かを判断する（残したまま公開すると、画面に「要確認」と出る）。
- `sample: true` のまま: 実際の旅では消す。

ブラウザで公開する:

1. https://www.cloudflare.com/drop/ を開く。
2. `dist/<slug>/` フォルダ（`index.html` が直下にあるフォルダ）をドラッグする。`dist/` ごとではない。
3. 表示された `workers.dev` の URL をスマートフォンで開き、表示・地図の画面・地図リンク・オフライン（機内モードで再読み込み）を確かめる。
4. 残すなら、60 分以内に **Claim** する。Claim の URL は他人に渡さない。

### CLI で公開する（代わりの方法）

Cloudflare の [llms.txt](https://www.cloudflare.com/drop/llms.txt) が案内している方法。サインインしていない状態で使う。

```bash
vp dlx wrangler@latest deploy ./dist/<slug> --name <slug> --temporary --compatibility-date <今日の日付 YYYY-MM-DD>
```

- `wrangler` が 4.102.0 以降であること。
- 公開 URL と Claim の URL（60 分有効、他人に渡さない）が表示される。
- wrangler がすでにサインイン済み（OAuth または `CLOUDFLARE_API_TOKEN`）のときは、`--temporary` を付けずに普通の `wrangler deploy` を使う。

## 更新（未検証）

公式の案内がないため、次のどちらかを試して、結果をこの節に書き足す。

- Claim したアカウントで `wrangler login` したうえで、同じ名前で `vp dlx wrangler@latest deploy ./dist/<slug> --name <slug> --compatibility-date <日付>` を実行する。
- もう一度 Drop して、新しい URL を共有し直す。

Service Worker は、次にページを開いたときに新しい版を取得する（HTML はネットワークを優先し、通信できないときだけ保存した版を使う）。

## 費用を全員で共有する（Workers + Durable Object）

情報の画面の「費用」を同行者全員で共有するには、Drop ではなく Workers として公開する。静的ファイルはそのまま配信し、`/api/costs` だけを `worker/index.ts` が受けて、Durable Object（`CostStore`）に保存する。Drop で公開した場合は、費用は各端末に保存される（壊れはしない）。

- `wrangler.jsonc` の `name` と `assets.directory` を旅に合わせる（例: `shiori-uyuni`、`./dist/uyuni`）。
- サインインしていなければ `--temporary` で一時公開できる（2026-12-08 に確認。Durable Object も使えた）。60 分以内に Claim しないと消える。サインイン済みなら `--temporary` を付けない。

```bash
vp run build <slug>
vp run check-dist <slug>
vp dlx wrangler@latest deploy --temporary     # wrangler.jsonc を読む
```

手元で確かめる（Durable Object は手元に作られる。本番のデータには触れない）:

```bash
vp run build <slug>
vp dlx wrangler@latest dev --port 8787        # http://localhost:8787/#info
```

- URL を知っている人ならだれでも費用を書き換えられる。同行者以外に見せたくないなら、下の Cloudflare Access で閲覧者を限る。
- 最初は KV に置いたが、KV は書いた直後の読み出しでも古い値を返すことがあり（最大 60 秒）、続けて編集すると前の編集が消えた。Durable Object は 1 か所で順に処理するので、続けて・同時に編集しても消えない（手元で 15 件、公開先で 3 件の連続編集を確かめた）。
- ほかの人の変更は、ページを開き直したとき・画面に戻ったとき・通信が戻ったときに読み直す。

## バウチャー・QR を共有する（Cloudflare Access が必須）

バウチャーや QR は見せれば使えてしまうので、Worker は Cloudflare Access のサインイン（`Cf-Access-Jwt-Assertion` の JWT）を署名・宛先・期限まで確かめたときだけ返す。Access を設定していない公開先では 403 を返し、画面は各端末への保存に切り替わる。

1. 一時公開なら、先に Claim して自分のアカウントにする（Access の設定にはアカウントが要る）。
2. ダッシュボードで Worker を開き、workers.dev の経路に Cloudflare Access を有効にする。許可するのは同行者のメールアドレスだけにする。
3. 表示されたチームのドメイン（`https://<team>.cloudflareaccess.com`）とアプリの AUD を、`wrangler.jsonc` の `vars` の `ACCESS_TEAM_DOMAIN` と `ACCESS_AUD` に書いて、もう一度 deploy する（どちらも秘密ではない）。
4. 情報が「バウチャー・QR は同行者全員で共有」に変わったことを、予約の画面の上の説明で確かめる。

- Access を外すと、Worker は 403 を返すようになり、共有のバウチャーは見えなくなる（消えはしない）。
- 手順 2・3 は 2026-12-08 時点で未検証。Access の画面の名前が変わっていたら、この節を直す。
- 手元で共有の動きを試すときだけ、`vp dlx wrangler@latest dev --var ACCESS_DEV_BYPASS:1` を使う（localhost でしか効かない）。

## 閲覧者を限る

Claim したあとなら、Cloudflare のダッシュボードで「Make your site private」から Cloudflare Access のポリシーを付けられる（同行者のメールアドレスだけを許可する、など）。手順は Cloudflare の画面に従う。

## 公開前の最終確認

- [ ] `check-dist` がエラーなし。予約番号や氏名が入っていないことを目でも確かめた。
- [ ] 「要確認」の残りを確かめた。
- [ ] すべての写真の右下に、作者とライセンスが出ている。
- [ ] スマートフォンの実機で、今日の日の表示、地図の画面、地図リンク、機内モードでの再読み込みを確かめた。
- [ ] 宿の位置を地図に出してよいか、同行者と確かめた。
