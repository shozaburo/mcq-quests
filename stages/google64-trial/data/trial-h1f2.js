/* 試作ページと町・盤面に共通する表示情報。 */
(function(){
  'use strict';

  var lessons = Object.assign({
    H1: {
      name: 'タスクで調べ物や作業を任せる',
      task: '公開資料の調査を依頼し、結果と出典を確認する。',
      evidence: '依頼文、調査結果、開いて照合した出典が分かるスクリーンショット。',
      sample: '青葉商事の研修メモ。注意点と出典URLが対応している。',
      steps: ['目的と成果物を指定する', '公開資料の出典を開いて照合する'],
      lines: {
        intro:'調べ物を任せるときは、何を知りたいか先に伝えるのじゃ。',
        video:'動画は準備中じゃ。解説へ進むがよい。',
        archive:'解説を読んで、任せる範囲と出典の確かめ方を学ぶのじゃ。',
        ladder:'公開資料を使って試したら、出典を確かめた画面を残すのじゃ。'
      }
    },
    F2: {
      name: '画像の一部だけを直す・背景を透明にする',
      task: '画像の見出し・色などを1か所直し、変更前後を確認する。',
      evidence: '変更前後を並べ、変更した部分と維持した部分が分かるスクリーンショット。',
      sample: '青葉商事のポスター。見出しが変わり、商品と背景は同じ。',
      steps: ['元の画像を保存する', '変更箇所と残す部分を指定し、結果を見比べる'],
      lines: {
        intro:'今日は画像の一部を直しましょ。残したい部分も先に決めてね。',
        video:'動画は準備中よ。まず解説へ進みましょ。',
        archive:'解説で、直すところと残すところの伝え方を見てみましょ。',
        ladder:'直す前と後を並べて、指定したところが変わったか確かめてね。'
      }
    }
  }, window.MCQ_TRIAL_AREA_A || {}, window.MCQ_TRIAL_AREA_B || {}, window.MCQ_TRIAL_AREA_C || {}, window.MCQ_TRIAL_AREA_D || {}, window.MCQ_TRIAL_AREA_E || {}, window.MCQ_TRIAL_AREA_F || {}, window.MCQ_TRIAL_AREA_G || {}, window.MCQ_TRIAL_AREA_H || {});

  Object.keys(lessons).forEach(function(id){
    var lesson = lessons[id];
    var base = 'study/' + id + '/' + id;
    lesson.explanation = base + '_解説_v1.html';
    lesson.exercise = base + '_演習_v1.html';

    window.MCQ_QUESTS[id] = {name:lesson.name, quiz:(window.MCQ_TRIAL_QUIZ || {})[id]};
    // メディアの試作枠。既存ファイルは盤面から参照しない。
    window.MCQ_URLS[id] = {trial:lesson};
    if(window.MCQ_MISSIONS){
      window.MCQ_MISSIONS[id] = {m125:lesson.task, evidence:lesson.evidence, social:false};
    }
  });

  var page = window.PAGE && lessons[window.PAGE.questId];
  if(page){
    var id = window.PAGE.questId;
    window.MCQ_URLS[id].mp4 = 'data:,';
    var chara = window.MCQ_CHARS[id.charAt(0)];
    chara.lines = Object.assign({}, chara.lines, page.lines);
    var practice = window.MCQ_PRACTICE = window.MCQ_PRACTICE || {};
    practice[id] = {
      goal:page.task, sample:page.sample, steps:page.steps,
      files:[{label:'演習の手順を見る', href:page.exercise}],
      checks:[page.evidence]
    };
  }

  // 試作画面の報告、アバター進化には確認用の同一オリジンだけを使う。
  var avatarPreview = new URLSearchParams(location.search).get('trialAvatar');
  if(page || Object.prototype.hasOwnProperty.call(lessons, avatarPreview)){
    window.MCQ_CONFIG.questApiUrl = new URL('trial-quest-api', location.href).href;
    window.MCQ_CONFIG.logApiUrl = '';
  }
})();
