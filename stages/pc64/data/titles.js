/* T0238e PC基礎スキル64 称号と経験値（ゲーム側データ）。教材データ（map.html の const D、data/quiz.js）とは分けて持つ。
   2026-12-11 塾長OK（16:38〜16:40）。教材開発担当。
   chapter：その章の8マスを全部見たらもらえる（公開中の章だけ有効）。final：公開中の全章クリア＋全マス★。 */
window.PC64_GAME = {
 "xp": {"seen": 10, "quiz": 5, "star": 10, "chapter": 50},
 "titles": [
  {"name": "パソコンはじめまして", "start": true, "img": "sq_reika_normal.jpg", "praise": "ようこそ！ここから、いっしょに始めましょう。"},
  {"name": "電源ポチッと卒業", "chapter": "A", "img": "sq_reika_cheer.jpg", "praise": "第1章クリア！パソコンの基本、もうばっちりね。"},
  {"name": "指が勝手に動く人", "chapter": "B", "img": "sq_reika_cheer.jpg", "praise": "第2章クリア！文字を打つ手が速くなったわね。"},
  {"name": "探しものゼロの人", "chapter": "C", "img": "sq_reika_cheer.jpg", "praise": "第3章クリア！もうファイルを探して迷わないわ。"},
  {"name": "孫に教えられる人", "chapter": "D", "img": "sq_reika_cheer.jpg", "praise": "第4章クリア！ネットもスマホも、人に教えられるくらいよ。"},
  {"name": "パスワード金庫番", "chapter": "E", "img": "sq_reika_cheer.jpg", "praise": "第5章クリア！大事なアカウントをしっかり守れるわね。"},
  {"name": "詐欺のほうが逃げ出す人", "chapter": "F", "img": "sq_reika_cheer.jpg", "praise": "第6章クリア！あやしい話にも、もうだまされないわ。"},
  {"name": "写真を二度となくさない人", "chapter": "G", "img": "sq_reika_cheer.jpg", "praise": "第7章クリア！大切なデータを守る準備ができたわね。"},
  {"name": "AIを手なずけた人", "chapter": "H", "img": "sq_reika_cheer.jpg", "praise": "第8章クリア！AIを安心して使えるようになったわね。"},
  {"name": "みんなが頼るパソコン博士", "final": true, "img": "sq_reika_cheer.jpg", "praise": "全部クリア！今日からあなたが、みんなのパソコン博士よ。"}
 ]
};
