# SG Study（アプリ本体）

情報セキュリティマネジメント試験の個人用学習アプリです。ブラウザで動き、ホーム画面に追加してアプリとして使えます（PWA）。

- このリポジトリには **画面とプログラムだけ** を置きます（公開）。
- 教材データと学習記録は、非公開リポジトリ `sg-study-data` に置きます。初回起動時にGitHubのトークンを入力して接続します。

## ファイル

| ファイル | 役割 |
|---|---|
| `index.html` / `style.css` / `app.js` | アプリ本体 |
| `sw.js` | オフライン用（アプリを端末に保存する仕組み） |
| `manifest.webmanifest` / `icons/` | ホーム画面に追加したときの名前とアイコン |
| `tools/check.mjs` | 教材の書き間違いを調べるスクリプト（`node tools/check.mjs ../sg-study-data`） |
| `tests/` | 自動テスト（`sh tests/all.sh`。Playwrightが必要） |
| `tools/build-offline.mjs` | スタンドアロン版（1ファイルのHTML）をPCで作るスクリプト |

## スタンドアロン版をPCで作る

```
node tools/build-offline.mjs ../sg-study-data
```

`../sg-study-data/dist/SG-Study-offline.html` ができます。アプリの「設定」からも作れます。

## 変更するときの手順

1. 直したら `sh tests/all.sh` を動かし、すべて `ALL OK` になることを確かめる。
2. `app.js` の `APP_VERSION` と `sw.js` の `CACHE` の番号を上げる。
3. mainブランチに送ると、1〜2分でGitHub Pagesに反映される。
