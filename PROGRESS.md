# Kaizou-Scratch 作業ログ / 再開ガイド

> このファイルは「次回チャットで続きをやる」ための記録です。チャット履歴が無くても、これを読めば現状と再開手順がわかります。

最終更新: 2026-06-10（**本番を Cloudflare Pages に全面移行**＋埋め込み修正）

---

## 0. 【最新・最重要】本番は Cloudflare Pages に移行済み（2026-06-10）

> 以前は「自宅PCで `node server.js` + `cloudflared tunnel`」で公開していたが、**本番は Cloudflare Pages に全面移行**した（**無料・カード不要・PC不要・24時間稼働**）。`server.js` はローカル開発用として残置。

- **公開URL**: https://kaizou-scratch.pages.dev
- **デプロイ用フォルダ**: `C:\Users\enu33\Desktop\kaizou-cf`（メイン本体とは別フォルダ）
  - デプロイ: `cd C:\Users\enu33\Desktop\kaizou-cf` → `wrangler.cmd pages deploy`
  - ⚠️ wrangler は **`.cmd` 付き**で呼ぶ（`wrangler.cmd`）＝ PowerShell の ExecutionPolicy 回避
  - `public/` = `web/public` をルート＋ `scratch-gui/build` を `editor/` に配置（`.map`除外、`home.html`を`index.html`にもコピー）
  - `functions/` = API（Pages Functions）
- **構成図**:
  ```
  Cloudflare Pages (project: kaizou-scratch)
  ├── /            → web/public（home/login/explore/mystuff…）
  ├── /editor/     → エディタ（gui.js等、ブリッジ込み）
  ├── /api/*       → Pages Functions（server.jsのAPIを移植）
  ├── /projects/:id・/projects/:id/embed → 関数で静的HTMLを返す（クリーンURL罠の対策）
  ├── D1 (kaizou-db) → users / projects(メタ) / fonts(メタ)
  └── KV            → sb3本体・サムネpng・フォント実体（キー sb3: / thumb: / font:）
  ```
- **バックエンド移植のキモ**:
  - `server.js`(Express) → `functions/api/{auth,projects,fonts}/*.js`(Workers)
  - パスワード: bcrypt → **PBKDF2(Web Crypto)**（WorkersのCPU 10ms制限でbcryptは落ちる）
  - セッション: express-session → **署名Cookie(HMAC-SHA256)**。秘密鍵は `wrangler.cmd pages secret put SESSION_SECRET`
  - ストレージ: ファイル(`data/`) → **D1**(メタ) + **KV**(バイナリ)
  - フロントのAPI呼び出しは全部相対パス `/api/...`＝**同一オリジンなのでフロント無改変でそのまま動いた**
- **Cloudflare固有の罠（ハマった所・再発注意）**:
  1. **クリーンURL自動リダイレクト**: Pagesは `/foo.html` を `/foo` に自動301/308する。
     - `/projects/:id` を `_redirects` で `project.html` に書く → `/project.html`→`/project` に飛ばされ **idが消える(not found)**。→ `functions/projects/[id]/index.js` が `fetch('/project')` で静的HTMLを返す方式（URL保持）で解決。embedも同様に `functions/projects/[id]/embed.js`。
     - `/editor/player.html` も308で `/editor/player` に飛び **ハッシュ(#sb3url)が不安定化**。→ `embed.html`/`project.html` から `.html`無しの `/editor/player` に直接リンクして解決。
  2. **クリーンURL化で別の所が壊れる連鎖**: ブリッジの `isPlayerHtml` 判定が `/(^|\/)player\.html$/` だったので `/editor/player`(.html無し)で **false** になり「See inside非表示」も「ハッシュからの作品読込」も停止。→ 正規表現を `/(^|\/)player(\.html)?$/` に修正（`web/public/js/kaizou-editor-bridge.js` 12行目）。
  3. **未ログイン/未共有の混同**: 保存直後に作品ページが not-found に見えるのは大抵 (a)Cookieが旧鍵 (b)未共有作品を他人/ログアウトで見てる、が原因。非公開作品はオーナー以外 "not shared" で正しく弾かれる仕様。
  4. **キャッシュ301**: 旧デプロイの301がブラウザに焼き付くと修正後も古い挙動。`?v=2` 付与かシークレットで回避。
- **ソース公開(AGPL §13)**: https://github.com/yamaguchitarou492-dot/kaizou-scratch-source （本体＋`cloudflare/`にFunctions。`data/`・秘密は除外）。ビルド版ミラー: github `kaizou-scratch`(Pages)。
- ⚠️ メイン直下に `.gitignore` 追加済み（`data/`・`node_modules/`・`.session-secret` 等を除外）。

---

## 1. このプロジェクトは何か

`C:\Users\enu33\Desktop\kaizou-scratch` — **Scratch 3.0 をフォークした改造版**。
コンセプト: 子供向けに「Scratch のブロックだけで Web ページ(HTML/CSS)が作れる」教育ツール。

ベース技術:
- **scratch-gui** 本家 v5.3.0（AGPL-3.0）をフォーク
- **scratch-vm は TurboWarp版 v2.1.46（MPL-2.0）に差し替え**（JITコンパイラで高速化）
- フロントに自作の Web アプリ（Express）+ Cloudflare Quick Tunnel で公開

---

## 2. これまでにやったこと（時系列）

1. **HTML/CSS 拡張機能を作成**
   - `kaizou-extensions/scratch3_html/index.js` と `scratch3_css/index.js`（ソースの正本）
   - ブロックで HTML/CSS を組み立て→プレビュー→ダウンロード
   - 多言語対応: 日本語 / English / 中文（エディタの言語に連動してブロック名が変わる）
2. **GUI にHTML/CSSタブを追加**（拡張をロードした時だけ出る）
   - `scratch-gui/src/components/gui/gui.jsx`（Tab/TabPanel追加）
   - `scratch-gui/src/components/kaizou-html-tab/`, `kaizou-css-tab/`（タブ本体）
   - `scratch-gui/src/reducers/kaizou-extensions.js`（状態管理）, `editor-tab.js`（HTML_TAB_INDEX=3, CSS_TAB_INDEX=4）
   - `scratch-gui/src/containers/gui.jsx`（VMイベント購読）
3. **サンプルプロジェクト生成**: `scripts/build-sample-sb3.js` → `sample-page.sb3` + `sample-page.html`
4. **フルWebアプリ化**（アカウント/ホーム/見る/マイ作品/共有/ローディング）
   - `server.js`（Express + bcrypt + express-session）, `web/public/*.html`, `web/public/css/site.css`, `web/public/js/site.js`
   - データ保存: `data/users.json`, `data/projects.json`, `data/projects/*.sb3`, `data/thumbnails/`
   - ログイン無しでも編集OK（SB3ローカル保存/読込）、サーバー保存と共有のみ要ログイン
5. **エディタ↔Webアプリ連携**: `web/public/js/kaizou-editor-bridge.js`
   - 「Kaizou に保存」ボタン、本家の「共有する/プロジェクトページを見る/マイ作品(フォルダ)」ボタンの乗っ取り、ローディング、ターボ設定
6. **TurboWarp化**: scratch-vm を TurboWarp版に差し替え（JITコンパイラ `src/compiler/`）
   - 付随で worker-loader/gdxfor のビルドエラーを回避（後述）
7. **軽量化**: `compression`(gzip) でエディタ配信 26MB→約6MB、ハッシュ付きアセットを長期キャッシュ
8. **ターボモードは OFF がデフォルト**（JITコンパイラは ON のまま）。URLで切替可。
9. **拡張ブロックのフライアウト重なりバグを修正**（最重要・下記参照）
10. **フォントのアップロード機能**（サーバー保存・共有・SHA-256重複排除・2MB上限）
    - サーバー: `server.js` の `/api/fonts`（POST=アップロード／GET=一覧／`:hash`=配信）。保存先 `data/fonts/` ＋ `data/fonts.json`
    - **ペイントエディタのテキストツールのフォント一覧に「＋新規フォント」ボタン**を追加 → アップロードでその場の一覧に追加され、ペイントキャンバスで描画（`scratch-paint` のフォントドロップダウン改造）
    - 共有部品（FontFace登録 ＋ base64マップ構築 ＋ Scratch風「キャット✕」エラーポップアップ）は `web/public/js/kaizou-editor-bridge.js` の `window.kaizouFonts` 経由
    - **ステージ（緑の旗）・コスチュームのサムネイルでも自作フォント描画OK**: `scratch-svg-renderer` の `font-inliner`（src）を改造し、`const FONTS = getFonts()` を `Object.assign({}, getFonts(), window.KAIZOU_FONT_FACES)` に。ブリッジが各フォントを base64 化した @font-face を `window.KAIZOU_FONT_FACES` に格納（起動時＋アップロード時）。SVGは`<img>`ラスタライズなので外部URL不可→base64 inlineが必須。
    - 改造ファイル（webpackは**dist/webではなくsrc**をbundleする点に注意。`scratch-vm`配下にネストコピーもある）: `scratch-svg-renderer/src/font-inliner.js`（top-level と `scratch-vm/node_modules/...` の両方）。`npm install`で消える→`scripts/install-kaizou-extensions.js` が冪等パッチで復元。
    - ⚠️ 残課題①: **他環境への sb3 ポータビリティ**。コスチュームSVGは font-family 名のみ保持（フォント実体は非同梱）。このサーバー上で開けば `/api/fonts` から再取得して描画されるが、別のScratchで開くと代替フォント。完全対応は sb3 に AssetType.Font で同梱が必要。
    - ⚠️ 残課題②: 初回ロード時、base64生成が間に合わずステージが一瞬代替フォントになる場合あり（コスチューム編集／再描画で反映）。

### --- 2026-06-10 セッションの追加分（11〜17） ---

11. **エディタのログイン/アカウントUIを実機化**（旧ダミーの scratch-cat チップを復活）
    - `kaizou-editor-bridge.js`：右上アカウントチップを `/api/auth/me` で判定。未ログイン=「ログイン▾(ログイン/新規登録)」、ログイン中=「ユーザー名▾(マイ作品/ログアウト)」。`[class*="menu-bar_account-info-group_"]` に注入＋1秒poll再マウント。「Kaizouに保存」ボタンも同グループにインライン配置（旧fixed版は重なるため）。

12. **Webアプリのヘッダーをエディタのメニューバー風に作り替え**（全ページ共通 `kzRenderHeader`）
    - `web/public/js/site.js`（ヘッダーHTML）, `css/site.css`（`.kz-header`等を高さ48px/紫#855CD6/hover黒15%/`.kz-mb-item`に）。エディタのロゴ・アイコンを `web/public/img/` にコピー（`scratch-logo.svg`, `icon--file/see-community/about.svg`）。
    - **ロゴを赤に＋「Kaizou」追加**：`web/public/img/scratch-logo-red.svg`（文字#FF5247）＋ Scratchワードマーク書体 `Scratch.ttf`（@font-face名 `ScratchFont`）で「Kaizou」を赤表示。`css/site.css` に @font-face。

13. **カラーモード 2D/3D/ダーク**（デフォルト2D・全てブリッジ・リビルド不要）
    - メニューバーに `<select id="kz-mode-select">` 注入、localStorage `kz-color-mode`、`<html>` に `kz-mode-3d`/`kz-mode-dark` クラス、`installModeStyles()` の注入CSSで切替（早期適用でちらつき無し）。
    - 3D = `html.kz-mode-3d .blocklyBlockCanvas > .blocklyDraggable` にグループ多重 drop-shadow（パス/テキストは触らず＝実行/置換グローと衝突しない・色と文字は鮮明、入れ子の影の重なり回避にトップレベル限定）。
    - ダーク = `.blocklySvg`/`.blocklyFlyoutBackground`/`.blocklyToolboxDiv`/`[class*="menu-bar_menu-bar_"]`/`[class*="gui_blocks-wrapper_"]` 等を `!important` 上書き（GUIのクラスはハッシュ付き＝部分一致で当てる）。

14. **エディタ離脱時に自動保存**（ブリッジ `autoSaveCurrent`/`autoSaveThenGo`/`ensureProjectSaved`）
    - マイ作品/共有/「プロジェクトページを見る」を押すと、現在のVM状態を保存（**既存=上書き／新規=作成**）してから遷移。アドレスバー直打ち・タブ閉じは非同期保存不可で非対応。

15. **SESSION_SECRET を永続化**（`server.js`）→ `data/.session-secret` に保存。**再起動してもログアウトされない**（以前は毎起動ランダム→全セッション無効化していた＝「保存したのに見えない／猫」の一因）。

16. **【最重要・難航】プロジェクトページ/プレイヤーが「猫（デフォルト）」になる問題を修正**
    - 症状: `/projects/<id>` のプレイヤーが、保存した作品ではなくデフォルトの猫を表示（旗を押しても初期状態）。**保存sb3は正常**（中身を直接検証済み・データ消失なし）。
    - 真の原因: プレイヤーの **`HashParserHOC`（`src/lib/hash-parser-hoc.jsx`）が、デフォルトプロジェクト読込開始時に `history.pushState` で `location.hash` を消去**する。ブリッジは遅延実行（VM準備後）でハッシュを読むため**既に空**→ `loadFromHashURL` が一度も起動せず猫のまま（Consoleに `[kaizou-load]` が出ないのが決定打だった）。
    - 修正（`kaizou-editor-bridge.js`）:
      1. **ハッシュをスクリプト先頭（消される前）で捕捉**＝`initialHashUrl`（ブリッジは player.js より先に実行される）。
      2. 読込完了イベントは **`vm.runtime.on('PROJECT_LOADED')`**（`vm.on` ではない！`scratch-vm/src/engine/runtime.js` が emit）。
      3. デフォルト猫が割り込む度に自分のsb3を上書き再読込（上限8回）＝レース対策。
      4. `whenFontsReady()` でフォント登録完了を待ってから読込（カスタムフォントのコスチューム化け対策）。
    - 診断ログ `[kaizou-load] …` を残置（必要なら後で消す）。

17. **埋め込み(embed)機能**
    - `web/public/embed.html`（新規）＋ `server.js` の `pages` に `/projects/:id/embed` → `/editor/player.html?embed=1#<sb3url>` にリダイレクト。
    - `?embed=1` のときブリッジが「See inside」ボタンを隠す＝クリーンなプレイヤー。
    - `web/public/project.html`：プレイヤーをembedモードに切替＋「埋め込みコード」ボタン追加（`location.origin` で公開URLを自動取得）。

---

## 3. 直近で直したバグ（重要）— 拡張を入れるとブロックが重なる

### 症状
HTML/CSS 拡張を追加すると、変数(リスト)カテゴリのブロックが全部 y=0 に重なって表示崩れ。

### 真の原因
**TurboWarp の VM × 本家 scratch-blocks の不整合**。
TW VM は全拡張ブロックに Blockly拡張 `from_extension` / `default_extension_colors` を付与する（`node_modules/scratch-vm/src/engine/runtime.js` 内 `_convertForScratchBlocks`）。
でも本家 scratch-blocks は `scratch_extension` しか登録しておらず、`from_extension` が無い。
→ フライアウト描画時に `Extension "from_extension" not found` で例外 → `Flyout.show` が中断 → 全ブロックが y=0 に積み上がる。

### 修正（適用済み）
`scratch-gui/src/lib/blocks.js` で、欠けている2つの Blockly拡張を no-op 登録した。
（ブロックの色・アイコンは別経路で設定済みなので no-op で十分）

```js
// ScratchBlocks = require('scratch-blocks') の直後に追加済み
ensureExtension('from_extension');
ensureExtension('default_extension_colors');
```

> ⚠️ この登録を消すとバグ再発する。`npm install` で scratch-vm が本家に戻った場合も要注意。

### 補足（失敗した過去の試み）
- `window.Blockly.getMainWorkspace()` を使う案 → **window.Blockly は scratch-gui に存在しない**ので空振りだった
- `?nojit=1`（JIT無効化）→ レイアウトとは無関係で効果なし
- フライアウト reflow / emit遅延 → 症状対処で根治せず（でも害はないので残置）

---

## 4. ディレクトリ構成（要点）

```
kaizou-scratch/
├── PROGRESS.md                  ← このファイル
├── README.md / LICENSE / THIRD_PARTY_LICENSES.md
├── server.js                    ← Express Webサーバー（ポート8601）
├── package.json                 ← express, bcryptjs, compression 等
├── data/                        ← ユーザー/プロジェクトのデータ（gitに入れない想定）
│   ├── users.json  projects.json  fonts.json  .session-secret
│   ├── projects/*.sb3  thumbnails/*.png  fonts/<sha256>.<ext>
├── web/public/                  ← Webアプリのフロント（静的、再ビルド不要）
│   ├── home/explore/mystuff/login/register/project/create/embed.html
│   ├── css/site.css  js/site.js
│   ├── js/kaizou-editor-bridge.js ← ★巨大。保存/読込/アカウント/フォント/カラーモード/自動保存/埋め込み 全部入り
│   ├── img/ ← scratch-logo(.svg/-red.svg), icon--*.svg, Scratch.ttf
├── kaizou-extensions/           ← HTML/CSS拡張のソース正本
│   ├── scratch3_html/index.js  scratch3_css/index.js
├── kaizou-paint/                ← scratch-paint改造の正本（フォントドロップダウン）。npm install後に再注入
│   ├── containers/font-dropdown.jsx  components/font-dropdown/*
├── scripts/
│   ├── install-kaizou-extensions.js   ← npm install後の再注入
│   └── build-sample-sb3.js
├── tw-scratch-vm/               ← TurboWarp scratch-vm のclone（差し替え元）
└── scratch-gui/                 ← 本体（フォーク）
    ├── build/                   ← ビルド成果物（server.jsが配信）
    ├── src/lib/blocks.js        ← ★from_extension登録の修正あり
    ├── src/components/gui/gui.jsx, kaizou-html-tab/, kaizou-css-tab/
    ├── src/containers/gui.jsx, blocks.jsx
    ├── src/reducers/kaizou-extensions.js, editor-tab.js
    └── node_modules/scratch-vm/ ← TurboWarp版に差し替え済み（src/compiler/あり）
```

---

## 5. 起動・公開手順（次回これをやる）

```powershell
# 1. サーバー起動（ポート8601）
cd C:\Users\enu33\Desktop\kaizou-scratch
node server.js

# 2. 別ターミナルで Cloudflare トンネル公開（ログイン不要・ランダムURL）
cloudflared tunnel --url http://localhost:8601
#   → https://xxxx.trycloudflare.com が出力される。これが公開URL。
```

- ローカル: http://localhost:8601/  / エディタ直: http://localhost:8601/editor/
- 公開URLは起動の度に変わる。

### コードを変えた時
- **web/public/ や scratch-gui/build/ の変更 → サーバー再起動不要**（Express staticが毎回読む。ブラウザを Ctrl+Shift+R でOK）
- **scratch-gui/src/ や node_modules/scratch-vm の変更 → 要リビルド**:
  ```powershell
  cd C:\Users\enu33\Desktop\kaizou-scratch\scratch-gui
  npm run build           # 約11秒。失敗時は rm -rf node_modules/.cache してから
  ```
- **server.js 変更時のみ** サーバー再起動（後述の作法で server.js のプロセスだけ止める）

---

## 6. 既知の注意点・ハマりどころ

- **`npm install` を scratch-gui で再実行すると**、node_modules/scratch-vm が本家 v5 に戻り、HTML/CSS拡張も from_extension対応も消える。**さらに node_modules/scratch-paint のフォントドロップダウン改造（新規フォント機能）も消える。**
  → 復旧: `node scripts/install-kaizou-extensions.js` を実行（VM拡張＋scratch-paintフォント改造＋scratch-svg-rendererのフォントinlinerパッチを再適用）、`src/lib/blocks.js` の from_extension 登録が残っているか確認、その後リビルド。
- **react / react-dom は scratch-gui の package.json に明示追加済み**（peerDependency だけだとビルドで「react not found」になる）。
- **TurboWarp依存**（`@turbowarp/json` `@turbowarp/jszip` `@turbowarp/nanolog` `@turbowarp/scratch-svg-renderer` `worker-loader`）が scratch-gui/node_modules に必要。
- **worker-loader v1 × webpack5 非互換** → `extension-manager.js` で iframe sandbox に倒す改変済み。`tw-iframe-extension-worker.js` をスタブ化済み。
- **gdxfor 拡張は無効化**（`@vernier/godirect` の exports が webpack5 と非互換）。`extension-manager.js` でコメントアウト。
- ビルドログ/Consoleに出る `Missing message: gui.extension.html.name` や `fetch-worker SyntaxError`（`/chunks/fetch-worker….js` が `/editor/` 配下でなくroot要求→SPAフォールバックのHTMLが返る）、propType(`showBranding`)・React lifecycle警告は**動作に無害**。
- **node プロセスの止め方**: cloudflared 稼働中なので `Stop-Process node` で全部殺すのは禁止。`Get-CimInstance Win32_Process` でコマンドラインが `server.js` のPIDだけ `Stop-Process -Id <pid>`。
- ⚠️ **Claude の preview ツール（`mcp__Claude_Preview__preview_start/stop`）は使わない**。`autoPort` で別 `node server.js` を起動し、停止時に同名 `node server.js`（本番の8601も）を巻き添えで kill する。動作確認は `Invoke-WebRequest`(HTTP)＋ブラウザ手動＋Console共有で。
- ⚠️ **プレイヤー(player.html)の罠**: `HashParserHOC` が `#(\d+)` の数字IDしか読まず、それ以外だとデフォルト猫を読込＋`history.pushState`で**ハッシュ消去**。ブリッジでプロジェクトを読ませるには「ハッシュ早期捕捉＋`vm.runtime.on('PROJECT_LOADED')`で猫を上書き再読込」が必須（上記2-16）。
- **保存sb3の多くは「デフォルト空プロジェクト(~41908B/0ブロック)」**＝ユーザーが編集せず保存した分。テキスト/カスタムフォントのコスチューム等の実データはちゃんと保存される（`.NET ZipFile`で project.json のblock数を数えて確認可能）。
- **scratch-svg-renderer は3コピー**（top-level / `@turbowarp/...` / `scratch-vm/node_modules/...`）。webpackは `browser` フィールドの dist/web ではなく **src の font-inliner.js** を bundle する。フォントinlinerパッチは top-level src と vm配下 src の両方に必要（install スクリプトが両方当てる）。

---

## 7. 今後やれそうなこと（アイデア / TODO候補）

- [ ] 拡張名の i18n 警告を消す（`gui.extension.html.name` 等の翻訳を追加）
- [ ] `fetch-worker` の 404/SyntaxError をちゃんと配信して消す
- [ ] LibraryItem の propType 警告（id を number に）
- [ ] 共有プロジェクトのサムネイル自動生成の確認
- [ ] 固定URLで公開したい場合は Cloudflare named tunnel（要アカウント）
- [ ] HTML/CSS ブロックの種類を増やす（フォーム、テーブル、Flexbox等）
- [ ] スマホ表示の最適化

---

## 8. 一言サマリ（超圧縮版）

> Scratch-gui(本家v5.3) + TurboWarp scratch-vm(v2.1.46) のフォーク。HTML/CSS拡張＋専用タブ、多言語、Webアプリ(アカウント/保存/共有)、Cloudflareトンネル公開。
> 拡張ブロックの重なりバグは `src/lib/blocks.js` の `from_extension` 登録で解決済み。
> 2026-06-10 追加: フォントアップロード(ペイント新規フォント＋ステージ描画)、エディタ風ヘッダー+赤Kaizouロゴ、2D/3D/ダークモード、自動保存、SESSION_SECRET永続化、**プレイヤー猫バグ修正(ハッシュ早期捕捉)**、埋め込み機能。詳細は §2 の 10〜17。
> 起動: `node server.js` → `cloudflared tunnel --url http://localhost:8601`。
> ⚠️ preview ツールは使わない（server.js巻き添えkill）。ブロック改造の多くは `kaizou-editor-bridge.js`(web/public, 再ビルド不要)。
