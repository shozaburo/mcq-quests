/* 共通エンジンの操作はそのまま使い、コースの教材リンクと表示文言を補う。 */
(function(){
  'use strict';
  var id = window.PAGE.questId;
  var lesson = (window.MCQ_URLS[id] || {}).lesson;
  var action = document.getElementById('action');
  if(!lesson || !action) return;
  action.classList.add('course-lesson');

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
    avatar.href = 'index.html?skipintro=1#evolveBtn';
    avatar.textContent = 'アバター進化を開く';
    return avatar;
  }

  function syncLabels(){
    var go = action.querySelector('#go');
    if(go && !action.querySelector('.course-rewards')){
      go.textContent = '教材へ進む';
      var rewards = document.createElement('details');
      rewards.className = 'course-rewards';
      var summary = document.createElement('summary');
      summary.textContent = '称号とアバター進化';
      var note = document.createElement('p');
      note.textContent = '獲得した称号は報告結果に表示されます。';
      rewards.append(summary, note, avatarLink());
      action.appendChild(rewards);
    }

    var watched = action.querySelector('#watched');
    if(watched) watched.textContent = 'スライド・解説へ';

    var startQuiz = action.querySelector('#aWatched');
    if(startQuiz && !action.querySelector('.course-explanation')){
      var link = lessonLink(lesson.explanation, '解説を読む');
      link.classList.add('course-explanation');
      startQuiz.before(link);
      startQuiz.textContent = window.MCQ_QUESTS[id].quiz.length + '問クイズへ';
    }

    var practiceNext = action.querySelector('#practiceNext');
    if(practiceNext) practiceNext.textContent = 'クイズにも挑戦する';

    var backVideo = action.querySelector('#backVideo');
    if(backVideo) backVideo.textContent = '教材に戻る';

    var again = action.querySelector('#again');
    if(again && !action.querySelector('.course-avatar')){
      var avatar = avatarLink();
      avatar.className = 'btn btn-ghost course-avatar';
      again.before(avatar);
    }
  }

  new MutationObserver(syncLabels).observe(action, {childList:true});
  syncLabels();
})();
