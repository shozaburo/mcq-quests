# 実践スクショのAI確認　設定と戻し方

対象: いまの公開はエージェント編64（goalId=agent64）だけです。PCスキル64は `practiceReportEnabled` を true にし、サーバー設定の `enabledGoals` に `pc64` を足すと出せます。
日付: 2026-12-31

`main` へはまだ入れていません。Xserver へは 2026-12-31 11:04 JST に、下の10ファイルを出しました。

## 2026-12-31 の Xserver 反映

出したファイル:

- `api/practice-check.php`
- `api/practice-criteria.php`
- `api/practice_check_lib.php`
- `api/review/practice.php`
- `assets/practice-report.js`
- `assets/practice-report.css`
- `stages/agent64/data/config.js`
- `stages/agent64/data/practice-guides.js`
- `stages/agent64/app.js`
- `stages/agent64/quest.html`

あわせて、本番の `stages/agent64/.htaccess` で、`data/config.js` と `data/practice-guides.js` を公開許可に足しました。リポジトリ側も同じ許可に揃えています。

バックアップ: `/home/xs579028/re-gi.jp/.codex-backups/20261231_practice-ai-check/`
戻し方: 同じフォルダの `rollback-command.txt`

## 何をするか

受講者が出したスクリーンショットを、そのマスの講座名・教材番号・題名・ゴール・確認項目と照らします。
画像はサーバーに保存しません。判定のあと、画面の内容を日本語の文章にした記録だけを残します。

- 迷ったとき、一部だけ写っているとき、不確かなときは **確認済み** にします
- 課題と関係ない画面、真っ白な画像など、はっきり違うときだけ講師確認待ちにします
- AIが使えない、鍵がない、応答が壊れているときは、学習者に「時間をおいて再度」と伝え、合格にはしません
- AIは自動では不合格にしません。再提出は講師が文章の記録を見て決めます

Google編の `api/evidence.php`、`api/evidence_lib.php`、`api/review/index.php`、`api/review/.htaccess` は変更していません。

## 画像の扱い

- 送信は JSON の base64 です。一時ファイルにはしません
- ディスク、ログ、キャッシュ、localStorage、GAS の `saveEvidence` には書きません
- 元のファイル名は残しません
- 画像は確認のため Gemini API へ送ります。データの扱いのため、**有料の API 枠** を使ってください
- 学習者には、送る前に「画像は保存しないが、画面の文章要約は残す」と伝えます

撮影時刻は、縮小する前に次の順で決めます。

1. ファイル名の日時（Windows / macOS / iOS / Android、日本語名を含む）
2. EXIF や PNG の撮影情報
3. ファイルの更新日時（目安）

貼り付けた画像は「不明」です。画面に時計が見えれば、それも別に残します。
クライアントから来た時刻は参考情報です。時刻のせいで提出を失敗させません。
提出時刻はサーバーの日本時間です。撮影から提出までの時間も残します。

## 鍵の置き場所

鍵はリポジトリにも、ブラウザにも置きません。

本番の既定:

- 保存領域: `/home/xs579028/mcq-private-practice/`（public_html の外）
- 鍵ファイル: `/home/xs579028/mcq-private-practice/gemini.key`
- または環境変数 `MCQ_GEMINI_API_KEY` / `GEMINI_API_KEY`
- 呼び出し時は URL ではなく `x-goog-api-key` ヘッダーで送ります
- 既定モデルは `gemini-3.5-flash-lite` です。画像を読め、費用を抑えやすい現行の Flash 系です

任意の設定ファイル: `/home/xs579028/mcq-private-practice/config.json`

```json
{
  "geminiModel": "gemini-3.5-flash-lite",
  "mismatchMaxScore": 40,
  "awardPractice": false,
  "rateLimitPerHour": 12,
  "geminiTimeout": 25
}
```

`mismatchMaxScore` は、「はっきり不一致」とみなす点数の上限です。
判定が mismatch で、かつ点数がこの値以下のときだけ講師確認待ちにします。
それ以外は確認済みです。

`awardPractice` を true にすると、確認済みのとき pct=125 / step=practice を送ります。
初期値は false です。このとき pct=0 / step=practice_verified とし、経験値・活動記録・Chat通知は動きません。

## 進捗の記録

既存の「サイト進捗」へ、GAS の `action=report` で書きます。`evidenceUrl` は空です。
note には講座、マス、判定、点数、理由、満たした確認、画面の説明、撮影時刻、提出時刻、経過時間を入れます。
先頭が `=` などで始まるときは、表計算の式にならないよう先頭に `'` を付けます。

GAS には、本人のサイト進捗をマスごとに読み戻す口がありません。
そのため、確認済み・講師確認待ち・要再提出の状態だけを、画像なしの文字記録として public_html の外に置きます。
再読み込み時は、この記録を `api/practice-check.php` の status で読みます。
講師確認待ちの記録だけ、進捗更新用に暗号化したトークンを持ちます。講師が判定したら、その暗号は消します。

## 講師の確認画面

- URL: `/mcq-site/api/review/practice.php`
- Google編と同じ `api/review/.htaccess` の Basic 認証の内側です。この `.htaccess` はリポジトリにあります
- PHP 側でも、認証ユーザーが取れないときは画面を開きません。Xserver の Apache では Basic 認証後に `REMOTE_USER` か `PHP_AUTH_USER` が入る想定です
- 確認待ちだけを新しい順に出します
- 画像は出ません。説明、基準、点数、理由、撮影時刻を見て、確認済みか要再提出かを選びます
- CSRF トークンを使います

## 公開するファイル

Xserver への公開は、手動ワークフロー「Xserverへ公開」だけです。`main` へのマージだけでは Xserver は更新されません。

公開範囲が `all` のとき、`rsync` はリポジトリのほぼ全体を送ります。除外は `.git/`、`.github/`、`.gitignore`、`tools/`、`__pycache__`、動画、`*.md` です。

そのため、次は送られます。

- `api/practice-check.php`
- `api/practice_check_lib.php`
- `api/practice-criteria.php`
- `api/review/practice.php`
- `api/review/.htaccess`（既存。今回は未変更）
- `assets/practice-report.js` / `assets/practice-report.css`
- 各コースの `data/config.js` など

`.htaccess` は除外リストに無いので、送られます。
`tools/` と `*.md` は送られません。テストとこの説明書は本番に上がりません。
`rsync` に `--delete` は無いので、Git に無い本番ファイルは消しません。

鍵、設定、文字記録は public_html の外に、手で置いてください。ワークフローでは置きません。

GitHub Pages は `main` への push で更新されます。Pages は PHP を実行しません。API の本番は Xserver です。

## PHP

コードは PHP 5.6 以降向けです（`??` や型宣言は使っていません）。
この作業環境での自動テストは PHP 8.3 で行いました。Xserver の Web 用 PHP 版は未確認です。
必要な拡張: curl, json, mbstring, openssl, gd（画像の大きさ確認）。

## 従来の提出待ちへ戻す

各コースの `data/config.js` で `practiceAiCheck` を `false` にします。
すると PR #37 と同じ、画像を残す提出待ちに戻ります。

AI確認そのものを止める場合は、上記に加え、公開済みの `api/practice-check.php` を使わないようにします。
Google編の証跡提出はそのままです。

基準データを作り直すとき:

```
node tools/build-practice-criteria.js
```

## 本番前に決めてほしいこと

- Gemini の有料枠と鍵の設置
- `mismatchMaxScore` の値
- 確認済みを将来 125% にするか（`awardPractice`）
- 本番 GAS が `goalId=agent64` / `pc64` の `action=report` を受理するか（未送信のため未確認）
- Xserver の PHP 版
