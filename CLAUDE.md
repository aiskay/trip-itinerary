# 旅のしおり

Cloudflare（Drop か Workers）で公開する旅のしおり（静的サイト）の本体。GitHub の aiskay/trip-itinerary（**Public**）。
デザインと部品はすべての旅で共有する。旅ごとに変えるのは、データ・アクセント色・写真だけ。
実際の旅のデータはこのリポジトリに入れず、Private の旅のリポジトリに置く（下の「旅のリポジトリ」）。

## 返答の言語

ユーザーへの返答は日本語で書く（技術用語やコマンド名は英語のままでよい）。

## 最優先

1. 旅行中にスマートフォンで「次に何を・どこで・どう移動するか」へ 1〜2 タップで届くこと。見た目の美しさはその次。
2. 確かめていない旅行情報を、事実として書かない。分からない値は `unconfirmed: true` を付けて「要確認」と表示する。
3. 予約番号・氏名・旅券番号・電話番号・メールアドレスを載せない。公開した URL は誰でも開ける（noindex は検索避けにすぎない）。

## コマンド

```bash
vp install
vp run dev <slug>         # 開発サーバー（例: vp run dev sample）
vp run build <slug>       # dist/<slug>/ に出力する。Drop するときはこのフォルダ
vp run preview <slug>     # dist/<slug>/ を http://localhost:4173 で配信
vp run e2e <slug>         # build のあと Playwright（4 つの幅・操作・オフライン・印刷）
vp run check-dist <slug>  # 公開前チェック（ファイル数、noindex、個人情報らしき文字列、写真の撮影情報、要確認の残り）
vp run deploy <slug>      # build・check-dist のあと Workers に公開する（deploy.jsonc が要る。--dry-run で確かめるだけ）
vp check                  # 整形・lint・型検査（gitignore された旅のリポジトリは対象外）
vp run typecheck          # 旅のリポジトリを含めた型検査（tsc）
```

- ツールチェーンは Vite+（`vp`）。npm・npx・pnpm を直接使わない。
- ブラウザでの確認は `playwright-cli` を使う。Playwright MCP は使えない。
- `<slug>` を省くと `sample` になる。

## 構成

```
src/                 全旅で共有する UI
  types/trip.ts      旅程データの型（UI はこの型だけを読む）
  lib/               時刻・タイムゾーン、通貨、地図の点と線（geo.ts）、ハッシュによる画面状態
  components/        表紙、日付のタブ、タイムライン（種類の札・カード・レール）、地図の画面、予約、情報、表示切替
    map/             地図（MapLibre）と背景の配色。地図を開いたときだけ読み込む
  styles/            tokens.css（デザイントークン）, base.css, print.css
trips/<repo>/<slug>/ 旅ごとのフォルダ（下の「旅のリポジトリ」）
  trip.ts            旅程データ（satisfies Trip。型は "@shiori/types/trip" から読む）
  theme.css          アクセント色（--trip-accent など 3 つだけ）
  images/            元の写真（ビルド時に AVIF と JPEG に変換）
  deploy.jsonc       公開先（Worker の名前、workers_dev、routes、Access の vars）。公開する旅だけ
trips/examples/      公開する架空の旅（sample）。旅のリポジトリの雛形（README、.github/workflows/deploy.yml）を兼ねる
plugins/             Vite プラグイン（Service Worker 生成、WOFF2 だけにする）。sw-template.js が地図タイルも残す
scripts/             trips.mjs（旅を探す）、trip.mjs（旅の切り替え）、check-dist.mjs（公開前チェック）、deploy.mjs（Workers への公開）
worker/              費用とバウチャー・QR を全員で共有するための Worker（Durable Object、Access の確認は access.ts）。wrangler.jsonc（全部の旅に共通の設定）と deploy.jsonc を重ねて公開する
.github/workflows/   このリポジトリの CI（sample で vp check・typecheck・build・check-dist）
tests/               Playwright。どの旅にもそのまま使える
docs/                デザイン・UX・データ・公開手順の詳しいルール
dist/<slug>/         ビルド結果。Cloudflare Drop にはこのフォルダをドラッグする
```

旅の追加は `/new-trip`、見た目の検証は `/review-trip`、公開は `/deploy-trip`（ユーザーが呼ぶ）。

## 旅のリポジトリ

- 実際の旅（日程・宿・費用が入る）は、このリポジトリに commit しない。一緒に作る相手のまとまりごとに Private リポジトリ `aiskay/trip-<名前>` を作り、`trips/<名前>/` に clone する（例: aiskay/trip-plans → `trips/plans/`）。`.gitignore` は `trips/*` と `!trips/examples/`。
- GitHub の閲覧権はリポジトリ単位。同じリポジトリの旅は、そのリポジトリの同行者全員に見える。相手が違う旅は別のリポジトリにする。
- slug はすべてのリポジトリで重ならないようにする（`scripts/trips.mjs` が重なりを見つけると止まる）。
- 旅のリポジトリは gitignore されているので、Grep や Glob では見つからない。`trips/<名前>/<slug>/trip.ts` のようにパスを直接指定して読む。`vp check` も検査しないので、型は `vp run typecheck` で確かめる。
- 同行者は git や開発環境を使わず、GitHub の画面で旅のデータだけを直す。旅のリポジトリの CI（`trips/examples/.github/workflows/deploy.yml` を写したもの）が、変更のたびに typecheck・build・check-dist を行い、main への変更なら `deploy.jsonc` のある旅を Workers に公開する。Cloudflare のトークンは、ユーザーがその旅のリポジトリの Secrets に登録する。
- 実際の旅の名前・場所・日程を、このリポジトリのファイル（docs/design-log.md を含む）に書かない。旅の記録は旅のリポジトリの `design-log.md` に書く。
- commit の author は GitHub の noreply アドレス（リポジトリごとの `user.email`）。個人のメールアドレスで commit しない。

## デザイン

詳しくは [docs/design-system.md](docs/design-system.md)。決めた経緯は [docs/design-log.md](docs/design-log.md)。

- コンセプトは「写真の表紙と、色の札のタイムライン」（2026-12-10 に作り直した）。表紙は写真が夜の色に溶け、その暗がりに旅の名前（タイトルとサブタイトルの 2 行）と今日の情報が載る。予定は白いカードに種類の札（グラデーションの角丸と白いアイコン）と太い時刻。左のレールが済み・次・先を示す。日付は上に固定する横のタブ。地図は全画面と下のシート。スタンプ・路線図・チケット、駅の案内板風はやめた（後者はユーザーが却下）。
- 色は 3 つだけ（地図の背景と国旗は数えない）: 旅の色＝操作と移動、珊瑚＝宿泊、琥珀＝観光と食事（「要確認」も同系統）。種類はデータから推定し（`src/lib/category.ts`）、`[data-cat]` が色を決める。
- 色は `src/styles/tokens.css` のトークンだけを使う（種類の色と表紙の夜の色は `base.css`）。Tailwind の既定パレットは消してあるので、`bg-blue-500` などは効かない。
- 旅ごとに変えてよい色は `trips/<repo>/<slug>/theme.css` の `--trip-accent` / `--trip-accent-wash` / `--trip-on-accent` の 3 つだけ。**青・緑・紫の系統から選ぶ**（赤・橙・黄は宿泊や観光の色とぶつかる）。文字に使うので、白・`ground`・`mist` の上でコントラストを 4.5:1 以上にする。
- 国旗（`trip.countries` の `flag`、国内の旅は `emblem`）は各日の見出しの地名の右だけに出す。テーマの色には数えない。`Country.ink` は使わない。
- ダークモードは端末の設定に従う（印刷はライトのまま）。地は暗く、カードは明るめにして浮かせる。トークンの値を入れ替えるだけなので、部品には色を直書きしない。theme.css にもダーク用の 3 色を書く。
- 余白は 4・8・12・16・24・32・48・64px（`p-1` `p-2` `p-3` `p-4` `p-6` `p-8` `p-12` `p-16`）だけ。`p-5` などは生成されない。
- 書体は 2 つで、どちらも自前で配信する。和文は IBM Plex Sans JP（400 / 700、`palt` で詰める）、数字と欧文は Archivo（`.num`、`:lang(en)`）。端末の書体に頼らない。
- 影は浮いているもの（下部ナビ、シート、地図の操作とピン、吹き出し）だけ。カードは地の色との差で見せる。グラデーションは 4 か所だけ（表紙の暗がり、種類の札、カードに溶け込む写真、地図のピン）。写真の溶かし方は短い曲線にし、白いもやを作らない。すりガラスは使わない。
- 地図は平面（メルカトル）で、背景は色付き。地球儀にしない。
- 日本人に分かる短い英語を見出しとラベルに使う（Day 2、Today、Next、Now、Local time、Flights、Hotels、Packing list、Costs、Total、地図の見方の Route / Daily。`lang="en"` を付ける）。下部ナビ・操作・状態・中身は日本語。全部大文字のラベル、中黒（・）でつないだ付帯情報、`→` を付けたリンク文字は使わない。
- 自動で動くのは 2 つだけ。ページを開いたときに表紙の写真と旅の名前が 1 回落ち着く、日を開いたときにカードが順に浮かぶ。ほかの動きは操作（日や画面の切り替え、予約へのジャンプ、持ち物のチェック、地図の選択など）に応えるもので、短く終わる。`prefers-reduced-motion` と印刷では止める。
- デザインを大きく変えるときは、本実装の前に静的なモック（`artifacts/mockup/`、gitignore 済み）の PNG を見せて OK をもらう。

## UX とアクセシビリティ

詳しくは [docs/ux-guidelines.md](docs/ux-guidelines.md)。

- モバイルファースト。360 / 390 / 768 / 1440px で崩れないこと。
- 本文 15px、補足でも 12px 以上（一画面の情報量を優先する）。例外は写真の出典だけで、11px（`text-2xs`）の薄い文字にする。重要な情報（時刻、場所、料金）を小さい文字や薄い色にしない。
- タップ領域は 44×44px 以上（`min-h-tap`。見た目を小さくするときは `.hit` で押せる範囲だけ広げる）。
- 状態を色やアイコンだけで伝えない（「要確認」「今日」「いま」は文字で出す）。
- 時刻はその土地の現地時間。予定ごとにタイムゾーンを持たせ、日付の地域と違う予定には時間帯の名前を添える。
- 表示状態は URL ハッシュに持つ（`#plan/3`、`#map/all`（旅のルート）、`#map/peru-bolivia`（地域のルート）、`#map/cusco/5`（日ごとの予定）、`#bookings/aa168`、`#info`）。
- 一度開けば通信なしでも旅程を見られる（Service Worker）。地図は、一度見た範囲だけ通信なしで出る。印刷すると全日程が 1 日 1 ページで出る。

## データと文章

詳しくは [docs/content-and-data.md](docs/content-and-data.md)。

- 文章は日本語の平叙文で短く書く。宣伝文句、抽象的なキャッチコピー、不要な英語を書かない。定着したカタカナ語と熟語を中心にし（ホテル、チェックイン、出発、到着、確認）、和語の言い換えで不自然にしない。データも画面の文言も、です・ます調を使わず、体言止めか「〜する」にそろえる。
- 例外は表紙のサブタイトル（`trip.region`）だけ。地域名を並べるだけでなく、旅を表す短い一言にしてよい（ユーザーの指定。例「天空の鏡から、天使の街へ」）。
- 予定の見出しは型にそろえる（「羽田空港を出発」「リマ空港に到着」「〇〇ホテルにチェックイン」）。型の一覧は docs/content-and-data.md。
- 営業時間・料金・入国条件などは、出典で確かめてから書く。確かめていなければ `unconfirmed: true` にする。
- 見どころには `description` と `highlights`（そこで見るもの・やることを 2〜3 項目）を書く。実在の施設には、開けることを確かめた公式サイトを `website` に、空港は `airportWebsites` に書く。
- 写真はライセンスが明確なもの（自分で撮ったもの、CC0、CC BY、パブリックドメイン）だけを使い、`credits` に出典・作者・ライセンス・改変内容を書く。出典は各写真のそばに出す（情報画面に一覧を作らない）。

## 実装ルール

- データ（`trips/`）と UI（`src/`）を分ける。旅に固有の文言や値をコンポーネントに書かない。
- 静的サイトのまま保つ。ルーター、サーバー、外部 CDN を入れない。Drop は静的ファイルしか置けず、`_headers` や SPA 用の設定も公式に案内されていないため、それらに頼らない。
- 例外は費用とバウチャー・QR の共有だけ（ユーザーの指定）。`worker/index.ts` が `/api/costs` と `/api/vouchers` を受け、Durable Object に置く。バウチャーは Cloudflare Access のサインインを Worker が確かめたときだけ扱い、確かめられなければ 403 を返す（各端末に保存する）。Worker のない公開先（Drop）では、自動で端末保存に切り替わる。API を足すときも、Worker なしで壊れないようにする。
- 外部への通信は、地図の背景タイル（OpenFreeMap、キー不要）と、同じ公開先の `/api/costs`・`/api/vouchers` だけ。ほかの外部サービスを足すときはユーザーに確認する。
- 地図の点と線はデータの座標（`coords`・`at`・`airports`）から作る。実行時に住所を検索しない。
- `base: './'` なので、アセットは相対パスで解決される。ルート相対パス（`/foo.png`）を書かない。
- 写真は `import photo from "./images/x.jpg?photo"` で読み込む（480 / 800 / 1200px の AVIF と JPEG が作られ、撮影場所などの情報は消える）。表紙以外は遅延読み込みする。
- 依存パッケージを増やす前に、ユーザーに確認する。
- 秘密情報（API キー、`.env`）をコミットしない。

## 作業の流れ

1. 旅の目的・同行者・利用場面を確かめる（`/new-trip`）。
2. デザインを変えるときは frontend-design スキルを使う。案を 3 つ出して 1 つ選び、トークンを決め、AI にありがちな既定デザインと照らし合わせてから実装する。
3. 実装する。
4. `/review-trip` で 4 つの幅のスクリーンショットを撮り、プロのデザイナーの目で問題を挙げ、直して撮り直す。最低 2 周する。結果は docs/design-log.md に書く。
5. 完了の定義を満たしたら、残った課題と未検証の項目を明示して報告する。

## 完了の定義

- `vp check` と `vp run typecheck` がエラーなし。
- `vp run e2e <slug>` が全件通る（横スクロールなし、コンソールエラーなし、タップ領域、キーボード操作、今日の日程、オフライン、印刷、reduced motion）。
- `vp run check-dist <slug>` が通る。
- 360 / 390 / 768 / 1440px のスクリーンショットを目で確認し、文字切れや要素の重なりがない。ビジュアルレビューを最低 2 周する。
- 未検証の項目（実機、Drop 上の表示など）は、報告ではっきり書く。
