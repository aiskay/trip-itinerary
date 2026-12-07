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

## 閲覧者を限る

Claim したあとなら、Cloudflare のダッシュボードで「Make your site private」から Cloudflare Access のポリシーを付けられる（同行者のメールアドレスだけを許可する、など）。手順は Cloudflare の画面に従う。

## 公開前の最終確認

- [ ] `check-dist` がエラーなし。予約番号や氏名が入っていないことを目でも確かめた。
- [ ] 「要確認」の残りを確かめた。
- [ ] すべての写真の右下に、作者とライセンスが出ている。
- [ ] スマートフォンの実機で、今日の日の表示、地図の画面、地図リンク、機内モードでの再読み込みを確かめた。
- [ ] 宿の位置を地図に出してよいか、同行者と確かめた。
