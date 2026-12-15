/* 共通エンジンの操作はそのまま使い、試作2マスの教材リンクと表示文言を補う。 */
(function(){
  'use strict';
  var id = window.PAGE.questId;
  var lesson = (window.MCQ_URLS[id] || {}).trial;
  var action = document.getElementById('action');
  if(!lesson || !action) return;
  action.classList.add('trial-lesson');

  function lessonLink(path, text){
    var link = document.createElement('a');
    link.className = 'btn btn-ghost';
    link.href = path;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = text;
    return link;
  }

  function avatarLink(){
    var avatar = document.createElement('a');
    avatar.href = 'index.html?skipintro=1&trialAvatar=' + id + '#evolveBtn';
    avatar.textContent = 'アバター進化を開く';
    return avatar;
  }

  function syncLabels(){
    var go = action.querySelector('#go');
    if(go && !action.querySelector('.trial-rewards')){
      go.textContent = '教材へ進む';
      var rewards = document.createElement('details');
      rewards.className = 'trial-rewards';
      var summary = document.createElement('summary');
      summary.textContent = '称号とアバター進化';
      var note = document.createElement('p');
      note.textContent = '獲得した称号は報告結果に表示されます。';
      rewards.append(summary, note, avatarLink());
      action.appendChild(rewards);
    }

    var watched = action.querySelector('#watched');
    if(watched) watched.textContent = '解説・クイズへ';

    var startQuiz = action.querySelector('#aWatched');
    if(startQuiz && !action.querySelector('.trial-explanation')){
      var link = lessonLink(lesson.explanation, '解説を読む');
      link.classList.add('trial-explanation');
      startQuiz.before(link);
      startQuiz.textContent = window.MCQ_QUESTS[id].quiz.length + '問クイズへ';
    }

    var practiceNext = action.querySelector('#practiceNext');
    if(practiceNext) practiceNext.textContent = 'クイズにも挑戦する';

    var backVideo = action.querySelector('#backVideo');
    if(backVideo) backVideo.textContent = '教材に戻る';

    var submit = action.querySelector('#submit');
    if(submit && !submit.disabled){
      var note = document.createElement('p');
      note.textContent = '試作表示です。報告や画像の送信は現在停止中です。';
      if(action.querySelector('#rDrop')){
        submit.before(lessonLink(lesson.exercise, '演習と提出条件を見る'));
      }
      submit.before(note);
      submit.disabled = true;
      var toPractice = action.querySelector('#toPractice');
      if(toPractice) toPractice.classList.replace('btn-primary', 'btn-ghost');
    }

    var again = action.querySelector('#again');
    if(again && !action.querySelector('.trial-avatar')){
      var avatar = avatarLink();
      avatar.className = 'btn btn-ghost trial-avatar';
      again.before(avatar);
    }
  }

  // 古い動画へのエラー時フォールバックを、準備中の枠だけ止める。
  action.addEventListener('error', function(event){
    if(event.target.id === 'qVideo') event.stopPropagation();
  }, true);

  new MutationObserver(syncLabels).observe(action, {childList:true});
  syncLabels();
})();
