# 旅のしおり

旅行中にスマートフォンで見る、旅のしおりのサイトを作る仕組み。旅程・地図・予約・費用を、通信がなくても開ける 1 枚の静的なページにする。デザインと部品はすべての旅で共有し、旅ごとに変えるのはデータ・差し色・写真だけ。

- 画面: 旅程（日付の路線図とチケット型のタイムライン）、地図（MapLibre、背景は OpenFreeMap）、予約、情報、見どころのガイド
- 一度開けば通信なしで見られる（Service Worker）。印刷すると 1 日 1 ページになる
- 公開先は Cloudflare。静的ファイルだけなら Cloudflare Drop、費用やバウチャーを同行者と共有するなら Workers + Durable Object

架空の旅（`trips/examples/sample`、東京からリマ・ウユニ・クスコを回る 15 日間）で動きを確かめられる。

## 使い方

ツールチェーンは [Vite+](https://viteplus.dev)（`vp`）。

```bash
vp install
vp run dev sample          # 開発サーバー
vp run build sample        # dist/sample/ に出力する
vp run e2e sample          # Playwright（4 つの幅・操作・オフライン・印刷）
vp run check-dist sample   # 公開前チェック
vp check                   # 整形・lint・型検査
```

## 旅のデータの置き場所

旅は `trips/<リポジトリ>/<slug>/` に置く。slug はすべての旅で重ならないようにし、コマンドでは slug だけを指定する。

```
trips/
  examples/          このリポジトリに入っている例（架空の旅）。旅のリポジトリの雛形も兼ねる
    sample/
  <名前>/            実際の旅。それぞれ別の Private リポジトリを clone して置く（.gitignore で除外）
    <slug>/
```

実際の旅には日程や宿が入るので、このリポジトリには入れず、一緒に作る相手のまとまりごとに Private リポジトリを分ける。作り方は [trips/examples/README.md](trips/examples/README.md)、公開の手順は [docs/deploy-cloudflare-drop.md](docs/deploy-cloudflare-drop.md)。

## 文書

- [CLAUDE.md](CLAUDE.md): 作業のルールの要約
- [docs/design-system.md](docs/design-system.md): デザイン
- [docs/ux-guidelines.md](docs/ux-guidelines.md): UX とアクセシビリティ
- [docs/content-and-data.md](docs/content-and-data.md): データと文章
- [docs/design-log.md](docs/design-log.md): 決めた経緯

## ライセンス

コードは [MIT License](LICENSE)。

`trips/examples/sample/images/` の写真は、それぞれの作者のライセンス（CC BY 2.0 / 3.0 / 4.0、CC0、パブリックドメイン）に従う。出典・作者・ライセンス・改変の内容は `trips/examples/sample/trip.ts` の `credits` にあり、しおりでは各写真のそばに表示する。地図のデータは © OpenStreetMap contributors。
