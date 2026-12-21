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
| `tools/build-offline.mjs` | スタンドアロン版（1ファイルのHTML）をPCで作るスクリプト |

## スタンドアロン版をPCで作る

```
node tools/build-offline.mjs ../sg-study-data
```

`../sg-study-data/dist/SG-Study-offline.html` ができます。アプリの「設定」からも作れます。
