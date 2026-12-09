# Cloudflare で公開する（Drop と Workers）

実際の旅は、旅のリポジトリの CI が Workers に自動で公開する（下の「GitHub から自動で公開する」）。Drop は、静的ファイルだけを試しに出すときに使う。

## Cloudflare Drop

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

- 全部の旅に共通の設定（`main`、Durable Object、migrations）は `wrangler.jsonc`、旅ごとの設定は `trips/<repo>/<slug>/deploy.jsonc` に書く。`vp run deploy <slug>` が 2 つを重ねて `.wrangler/deploy/<slug>.json` に書き出し、build・check-dist のあとで公開する。`wrangler.jsonc` の `name` を旅ごとに書き換えることはしない。
- ふだんは下の「GitHub から自動で公開する」を使う。手元から公開するときは `wrangler login`（または `CLOUDFLARE_API_TOKEN`）でサインインしてから実行する。

```bash
vp run deploy <slug> --dry-run   # 書き出した設定と、wrangler の確認だけ（公開しない）
vp run deploy <slug>
```

- サインインせずに一時公開するときだけ、`vp run build <slug>` と `vp run check-dist <slug>` のあとで `vp dlx wrangler@latest deploy --config .wrangler/deploy/<slug>.json --temporary` を使う（`--dry-run` で先に書き出しておく）。2026-12-08 に確認した時点では Durable Object も使えた。60 分以内に Claim しないと消える。

手元で確かめる（Durable Object は手元に作られる。本番のデータには触れない）:

```bash
vp run build <slug>
vp dlx wrangler@latest dev --port 8787        # http://localhost:8787/#info
```

- URL を知っている人ならだれでも費用を書き換えられる。同行者以外に見せたくないなら、下の Cloudflare Access で閲覧者を限る。
- 最初は KV に置いたが、KV は書いた直後の読み出しでも古い値を返すことがあり（最大 60 秒）、続けて編集すると前の編集が消えた。Durable Object は 1 か所で順に処理するので、続けて・同時に編集しても消えない（手元で 15 件、公開先で 3 件の連続編集を確かめた）。
- ほかの人の変更は、ページを開き直したとき・画面に戻ったとき・通信が戻ったときに読み直す。

## GitHub から自動で公開する

旅のリポジトリ（`aiskay/trip-<名前>`、Private）の CI（`.github/workflows/deploy.yml`、雛形は `trips/examples/`）が、変更のたびに確かめ、main への変更なら公開する。

- PR と main 以外のブランチ: `vp run typecheck` と、旅ごとの `vp run build`・`vp run check-dist` だけ。
- main への push（GitHub の画面で直接 commit したときも含む）と、Actions の「Run workflow」: 確かめたあと、`deploy.jsonc` のある旅ごとに `vp run deploy <slug>` を実行する。
- しおりの本体（このリポジトリ）を直したときは、旅のリポジトリが自動では動かない。旅のリポジトリの「Actions」→「しおりの確認と公開」→「Run workflow」で公開し直す。
- `CLOUDFLARE_API_TOKEN` か `CLOUDFLARE_ACCOUNT_ID` が未登録のあいだは、公開を飛ばしてその旨をログに出す（失敗にはしない）。

### Cloudflare 側の準備（ユーザーが行う）

1. アカウントを作る（Free プランでよい）。2 段階認証を有効にする。
2. Workers & Pages を開き、`<サブドメイン>.workers.dev` の名前を決める。しおりの URL（`<Worker の名前>.<サブドメイン>.workers.dev`）に出るので、本名などは避ける。
3. アカウント ID を控える（秘密ではない）。
4. My Profile → API Tokens → Create Token で、テンプレート「Edit Cloudflare Workers」から作る。Account Resources は自分のアカウントだけにする。Client IP Address Filtering は空にする（GitHub Actions の IP は毎回変わる）。表示されたトークンは一度しか出ない。

### GitHub 側の登録（ユーザーが行う）

```bash
gh secret set CLOUDFLARE_API_TOKEN -R aiskay/trip-<名前>      # トークンは入力欄に貼る
gh variable set CLOUDFLARE_ACCOUNT_ID -R aiskay/trip-<名前> --body "<アカウント ID>"
```

- 同行者は workflow を書き換えられるので、トークンは Workers の権限だけにし、Access などの権限は付けない。

### deploy.jsonc

公開する旅のフォルダ（`trips/<repo>/<slug>/deploy.jsonc`）に置く。書けるのは次のキーだけで、ほかのキーがあると `vp run deploy` が止まる。

```jsonc
{
  // Worker の名前（半角英小文字・数字・ハイフン）。変えると別の Worker になり、共有した費用を引き継がない
  "name": "shiori-<slug>",
  // true: <name>.<サブドメイン>.workers.dev で公開する。false: その URL を閉じる
  "workers_dev": true,
  // 独自ドメインにつなぐときだけ（wrangler の routes と同じ書き方）
  // "routes": [{ "pattern": "shiori.example.com", "custom_domain": true }],
  // Cloudflare Access を設定したら書く（秘密ではない）。下の「バウチャー・QR を共有する」
  "vars": { "ACCESS_TEAM_DOMAIN": "", "ACCESS_AUD": "" },
}
```

- 版ごとのプレビュー URL（`<版>-<name>.<サブドメイン>.workers.dev`）は `workers_dev` とは別の設定（`preview_urls`）なので、`vp run deploy` が常に `false` にする（main の版だけを公開し、閉じたつもりの URL が別に残らないようにするため）。
- 公開をやめるときは `workers_dev` を `false` にして main に入れる。Worker と Durable Object のデータは残る。消すときは、ダッシュボードか `wrangler delete` でユーザーが行う。
- 誰が見られるか（Cloudflare Access）は、このファイルでは決めない。ダッシュボードで旅ごとに 1 回設定し、AUD などをここに書く（ユーザーの選択。CI のトークンに Access の権限を持たせないため）。
- Access を付けないと、URL を知っている人は誰でもしおりを開け、費用も書き換えられる。

## バウチャー・QR を共有する（Cloudflare Access が必須）

バウチャーや QR は見せれば使えてしまうので、Worker は Cloudflare Access のサインイン（`Cf-Access-Jwt-Assertion` の JWT）を署名・宛先・期限まで確かめたときだけ返す。Access を設定していない公開先では 403 を返し、画面は各端末への保存に切り替わる。

1. 一時公開なら、先に Claim して自分のアカウントにする（Access の設定にはアカウントが要る）。
2. ダッシュボードで Worker を開き、workers.dev の経路に Cloudflare Access を有効にする。許可するのは同行者のメールアドレスだけにする。
3. 表示されたチームのドメイン（`https://<team>.cloudflareaccess.com`）とアプリの AUD を、旅の `deploy.jsonc` の `vars` の `ACCESS_TEAM_DOMAIN` と `ACCESS_AUD` に書いて、main に入れる（CI が公開し直す。どちらも秘密ではない）。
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
