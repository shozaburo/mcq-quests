# エージェント編64・PCスキル64 実践報告の入口

日付: 2026-12-29

## 依頼

既存学習サイトのエージェント編64とPCスキル64の全128マスに、実践報告の入口を追加する。
Claude編・ChatGPT編・Gemini編の既存の仕組みを再利用し、新しい台帳・データベース・報告システムは作らない。

## 既存の実践報告

- 保存先は共通の GAS `questApiUrl`
- ログインは URL の `token` または `localStorage.mcq_member_token`
- 画像は `action=saveEvidence`（`imageBase64`）
- 報告は `action=report`（`goalId`, `qid`, `pct`, `step`, `note`, `evidenceUrl`）
- Claude編 `goalId=γ`、Google編 `goalId=β`、ChatGPT編 `goalId=θ`
- `reportFormUrl` は ChatGPT編の設定欄にあるが、現行値は空。Claude編・Google編は画像添付方式
- Google編の一部マスは、提出直後に `pct=0` / `step=evidence_pending` とし、確認前に125%達成へしない

## 今回の扱い

- エージェント編64: `goalId=agent64`、講座名 `エージェント編64`
- PCスキル64: `goalId=pc64`、講座名 `PCスキル64`
- 送信内容に講座名と教材番号を含める
- 提出時は `pct=0` / `step=evidence_pending`。画面は「提出済み・確認待ち」
- クイズのクリア記録、経験値、称号、既存コースの採点は変更しない
- GAS 本体は変更していない。読み取りの `action=board` は未知の goalId でも空の盤を返した。書き込みの受理は本番へ送っていないため未確認

## 本番との照合

- `stages/agent64/app.js` など、動画以外の取得できたファイルは `agent64-prod-20261223` と一致
- HTML 3件の差は、サーバーが入れるアクセス解析タグだけ
- `.htaccess` と `refresh_media.py` は本番 HTTPS が 403 のため、同ブランチの内容を採用
- 動画 mp4 は本番にあるが、既存方針どおり Git には置かない
- トップ `index.html` は本番のエージェント編リンクと学習サポートの版に合わせた
- `stages/pc64/map.html` は本番の 2026-12-24 個別リンク用スクリプトを取り込んだ
- `learning-support-preview/` の静的ファイル、`assets/school-footer.js`、`assets/quest-recordings.js` を本番から回収した
- `catalog-current.php` と `chat.php` は実行結果だけが返り、ソースは回収できていない

## AI確認（2026-12-30）

画像は保存せず、判定と画面の文章記録だけを残す方式に変えました。詳細は `docs/実践報告_AI確認_設定と戻し方.md` を見てください。

## 反映

- Xserver への公開は手動ワークフローのみ。`main` へのマージだけでは本番 Xserver は更新されない
- `main` への push で GitHub Pages は自動更新される
- この変更は PR のみ。マージも本番反映もしない
