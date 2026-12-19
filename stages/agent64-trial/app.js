/* エージェント編64 A1モック v2（既存64スキルと同じ形式・ナビは大塚麗夏） */
(function(){
  'use strict';
  var SLIDES=["A1 アカウントとアプリを整える","AIはあなたのアカウントで動く","2段階認証は2つ目の鍵","仕事と個人を分けると事故を防げる","公式アプリでPCとスマホをそろえる","3つの道具での違い","アカウントの土台を整え、次のマスへ"];
  var CHAPTERS=[
    ['0:00','はじめに','AIを安全に使うための土台づくりは、手順を1つずつ踏めばシンプル'],
    ['0:42','今回の流れ','なぜ今 → 守る・分ける・そろえる → 3つのAIでの違い → まとめと次の手順'],
    ['1:07','1. なぜ今、設定が必要か','今のAIはあなたのアカウントで動く。乗っ取られるとメール・機密資料・お客様の情報まで被害が広がる'],
    ['2:34','2. 2段階認証で守る','パスワードに加えて2つ目の確認を設定し、不正に入られにくくする'],
    ['3:51','3. 仕事と個人を分ける','アカウント、ブラウザのプロファイル、仕事の資料の置き場所を分ける'],
    ['4:59','4. 公式アプリでそろえる','公式のダウンロードページから入れ、PCとスマホに同じアカウントでログインする'],
    ['5:42','5. 3つのAIでの違い','やることは同じ。違うのは設定の場所とアプリの入れ方'],
    ['6:52','6. まとめと次の手順','3つの柱の復習。詳しい練習は使う道具のコースで']
  ];
  var QUIZ=[
    {q:"AIに仕事を任せる前に、アカウントでまず設定しておきたいものはどれ？",choices:["2段階認証","画面の色","通知音","表示する言語"],answer:0,explain:"AIはあなたのアカウントでメールや資料に触れます。パスワードが漏れても入られないよう、まず2段階認証で守ります。"},
    {q:"仕事用と個人用のアカウントが混ざっていると、起きやすいことはどれ？",choices:["AIの答えが速くなる","AIが違う資料を読んだり、違う相手に送ったりする","料金が安くなる","スマホの電池が長持ちする"],answer:1,explain:"混ざっていると、AIが見てはいけない資料を読んだり、違う相手に送ったりする事故につながります。"},
    {q:"1つのブラウザで仕事用と個人用を行き来していて、違うアカウントで開いてしまう。根本から防ぐ方法はどれ？",choices:["開くたびに手で切り替える","個人用アカウントを消す","ブラウザのプロファイルを用途ごとに分ける","毎回ログアウトする"],answer:2,explain:"プロファイルごとに部屋を分ければ、別のアカウントで開く事故がそもそも起きにくくなります。"},
    {q:"AIのアプリを入れる入口として正しいのはどれ？",choices:["検索結果のいちばん上の広告","知り合いから送られてきたインストーラー","紹介ブログのリンク","公式のダウンロードページや公式のアプリストア"],answer:3,explain:"偽物のアプリを避けるため、必ず公式の入口から入れます。"},
    {q:"PCとスマホで同じ会話や設定を使いたい。どうすればよい？",choices:["同じアカウントでログインする","端末ごとに別のアカウントを作る","会話をメールで転送する","スマホではログインしない"],answer:0,explain:"同じアカウントでログインすれば、PC・スマホ・ウェブで会話と設定がそろいます。1通送って確かめましょう。"}
  ];
  var QN=['第一問','第二問','第三問','第四問','第五問'];
  var P=[
    {course:'google',id:'A1',badge:'Gemini編',name:'Gemini編 A1　アカウントの整理と2段階認証によるセキュリティ強化',desc:'2段階認証を設定して、アカウントを守る手順を練習します。'},
    {course:'google',id:'A2',badge:'Gemini編',name:'Gemini編 A2　Chromeプロファイル活用による複数アカウントの切り替え',desc:'ブラウザのプロファイルで、仕事用と個人用を分けて使う手順です。'},
    {course:'claude',id:'A1',badge:'Claude編',name:'Claude編 A1　Claudeアプリ導入（インストール＋ログイン）',desc:'公式ページからClaudeアプリを入れて、ログインする手順です。'},
    {course:'chatgpt',id:'A1',badge:'ChatGPT編',name:'ChatGPT編 A1　アカウント作成と3つのモードの使い分け',desc:'アカウントを作る部分の手順を使います。'},
    {course:'chatgpt',id:'E2',badge:'ChatGPT編',name:'ChatGPT編 E2　デスクトップアプリ導入とワークスペース作成',desc:'PCにデスクトップアプリを入れる手順を確認します。'}
  ];
  var DIR={google:'google64',claude:'claude64',chatgpt:'chatgpt64'};
  var IMG='assets/chara/';
  var LINES={
    intro:['sq_reika_cheer.jpg','ようこそ、A1「アカウントとアプリを整える」へ。AIに仕事を任せる前に、アカウントを<b>守る・分ける・そろえる</b>のがこのマスのゴールよ。「教材へ進む」を押して、いっしょに始めましょう。'],
    video:['sq_reika_normal.jpg','まず動画を見て、アカウントを整える流れをつかみましょう。見終わったら「スライド・解説へ」を押してね。'],
    slides:['sq_reika_normal.jpg','次はスライドよ。動画の要点がここにまとまっているわ。ページを送って見直したら、クイズへ進みましょう。'],
    quiz:['sq_reika_think.jpg','ここまでの内容を、クイズで確かめてみましょう。答えを選ぶと、その場で正解と解説が出るわ。'],
    result:['',''],
    practice:['sq_reika_cheer.jpg','おつかれさま！　やり方は道具ごとに少しずつ違うの。お使いの道具のコースを1つ選んで、詳しい手順で練習してみましょう。']
  };
  var STEPNO={intro:0,video:1,slides:2,quiz:3,result:4,practice:5};
  var action=document.getElementById('action'), card=action.parentNode;
  var img=document.getElementById('charaImg'), dlg=document.getElementById('dlgText');
  var slideIdx=0, qi=0, answers=[], picked=null, quizSet=null;

  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function pad(n){return (n<10?'0':'')+n;}
  function setGuide(step,imgName,text){
    var l=LINES[step];
    img.src=IMG+(imgName||l[0]); img.alt='大塚麗夏';
    dlg.innerHTML=text||l[1];
  }
  function setStepper(step){
    var n=STEPNO[step], dots=document.querySelectorAll('#stepper .dot');
    for(var k=0;k<dots.length;k++){ dots[k].className='dot'+(k+1<n?' done':(k+1===n?' on':'')); }
  }
  function go(step,hash){
    render(step);
    try{ history.replaceState(null,'',location.pathname+location.search+(hash||'')); }catch(e){}
    card.scrollTop=0;
  }

  function viewIntro(){
    setGuide('intro');
    action.innerHTML='<div class="fade"><div class="goalbox"><b>このマスのゴール：</b>AIに仕事を任せる前に、アカウントを「守る・分ける・そろえる」</div>'
      +'<button class="btn btn-primary" id="go">教材へ進む</button>'
      +'<button class="btn btn-ghost" id="toPractice">⚡ 詳しい手順へ（3コースのリンク）</button>'
      +'<details class="course-rewards"><summary>このマスの流れ</summary><p>① 動画（8分22秒）→ ② スライド（7枚）→ ③ クイズ（5問）→ ④ 結果 → ⑤ お使いの道具の詳しい手順へ。実践は、Gemini編・Claude編・ChatGPT編の該当するマスで行います。</p></details></div>';
    document.getElementById('go').onclick=function(){go('video');};
    document.getElementById('toPractice').onclick=function(){go('practice','#practice');};
  }
  function viewVideo(){
    setGuide('video');
    var rows=CHAPTERS.map(function(c){return '<tr><td>'+c[0]+'</td><td><strong>'+esc(c[1])+'</strong><br>'+esc(c[2])+'</td></tr>';}).join('');
    action.innerHTML='<div class="fade"><video id="qVideo" controls playsinline preload="metadata" poster="video/A1-poster.jpg" aria-label="A1 アカウントとアプリを整える の講義動画（8分22秒）" style="display:block;width:100%;aspect-ratio:16/9;max-height:62vh;height:auto;border-radius:12px;background:#000;margin-bottom:4px" src="video/A1.mp4">お使いのブラウザでは動画を再生できません。<a href="video/A1.mp4">動画ファイルを開く</a></video>'
      +'<details class="chapters"><summary>動画の流れ（チャプター）を見る　8分22秒</summary><table>'+rows+'</table></details>'
      +'<button class="btn btn-primary" id="watched">スライド・解説へ</button></div>';
    document.getElementById('watched').onclick=function(){go('slides');};
  }
  function viewSlides(){
    setGuide('slides');
    var th=SLIDES.map(function(t,k){return '<button type="button" data-k="'+k+'" aria-label="'+(k+1)+'枚目：'+esc(t)+'"><img src="slide/A1-'+pad(k+1)+'.png" alt="" loading="lazy"><span>'+(k+1)+'</span></button>';}).join('');
    action.innerHTML='<div class="fade"><div style="font-size:.82rem;color:var(--muted);margin-bottom:6px;line-height:1.7">📑 <b>スライド資料</b>（この回の要点。ページ送りできます）　<span id="slideCount" aria-live="polite"></span></div>'
      +'<div class="viewer" id="viewer"><img id="slideImg" src="slide/A1-01.png" alt="" width="2800" height="1575">'
      +'<button class="tap prev" id="tapPrev" type="button" aria-label="前のスライド"></button><button class="tap next" id="tapNext" type="button" aria-label="次のスライド"></button></div>'
      +'<div class="slidebar"><button class="btn btn-ghost" id="prevBtn" type="button">← 前へ</button><button class="btn btn-blue" id="nextBtn" type="button">次へ →</button></div>'
      +'<div class="slidetitle" id="slideTitle"></div>'
      +'<div class="thumbs" id="thumbs" aria-label="スライドのサムネイル">'+th+'</div>'
      +'<a class="btn btn-ghost" href="slide/A1.pdf" target="_blank" rel="noopener">🔍 スライドを別タブで大きく見る（PDF）</a>'
      +'<p class="hint">スマホでは左右にスワイプしてもめくれます。文字が小さいときは「PDF」で大きく見られます。</p>'
      +'<button class="btn btn-primary" id="aWatched">5問クイズへ</button>'
      +'<button class="btn btn-ghost" id="aSkip">クイズを飛ばして詳しい手順へ</button>'
      +'<button class="btn btn-ghost" id="backVideo">動画に戻る</button></div>';
    var thumbs=document.getElementById('thumbs');
    function show(k){
      slideIdx=Math.max(0,Math.min(SLIDES.length-1,k));
      var si=document.getElementById('slideImg');
      si.src='slide/A1-'+pad(slideIdx+1)+'.png'; si.alt='スライド '+(slideIdx+1)+'枚目：'+SLIDES[slideIdx];
      document.getElementById('slideCount').textContent=(slideIdx+1)+' / '+SLIDES.length;
      document.getElementById('slideTitle').textContent=SLIDES[slideIdx];
      document.getElementById('prevBtn').disabled=(slideIdx===0); document.getElementById('nextBtn').disabled=(slideIdx===SLIDES.length-1);
      Array.prototype.forEach.call(thumbs.children,function(b,k2){b.setAttribute('aria-current',k2===slideIdx?'true':'false');});
      var cur=thumbs.children[slideIdx]; if(cur&&cur.scrollIntoView){try{cur.scrollIntoView({block:'nearest',inline:'nearest'});}catch(e){}}
    }
    document.getElementById('prevBtn').onclick=function(){show(slideIdx-1);};
    document.getElementById('nextBtn').onclick=function(){show(slideIdx+1);};
    document.getElementById('tapPrev').onclick=function(){show(slideIdx-1);};
    document.getElementById('tapNext').onclick=function(){show(slideIdx+1);};
    Array.prototype.forEach.call(thumbs.children,function(b){b.onclick=function(){show(+b.getAttribute('data-k'));};});
    var v=document.getElementById('viewer'), sx=null, sy=null;
    v.addEventListener('touchstart',function(e){ if(e.touches.length===1){sx=e.touches[0].clientX; sy=e.touches[0].clientY;} },{passive:true});
    v.addEventListener('touchend',function(e){ if(sx===null)return; var t=e.changedTouches[0], dx=t.clientX-sx, dy=t.clientY-sy; sx=null;
      if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.2){ if(dx<0) show(slideIdx+1); else show(slideIdx-1); } },{passive:true});
    document.getElementById('aWatched').onclick=function(){ startQuiz(QUIZ.map(function(_,k){return k;})); };
    document.getElementById('aSkip').onclick=function(){go('practice','#practice');};
    document.getElementById('backVideo').onclick=function(){go('video');};
    show(slideIdx);
  }
  function startQuiz(set){ quizSet=set; qi=0; answers=set.map(function(){return null;}); go('quiz'); }
  function viewQuiz(){
    if(!quizSet){ quizSet=QUIZ.map(function(_,k){return k;}); qi=0; answers=quizSet.map(function(){return null;}); }
    setGuide('quiz');
    picked=null;
    var k=quizSet[qi], q=QUIZ[k];
    var ch=q.choices.map(function(c,j){return '<div class="choice" data-ci="'+j+'" role="button" tabindex="0"><span class="num">'+(j+1)+'</span><span class="ctx">'+esc(c)+'</span><span class="mark"></span></div>';}).join('');
    action.innerHTML='<div class="fade"><div class="qcount">問題 '+(qi+1)+' / '+quizSet.length+'</div>'
      +'<div class="qtext"><span style="color:var(--chara)">'+QN[k]+'</span>　'+esc(q.q)+'</div>'+ch
      +'<div id="qExplain" style="display:none"></div>'
      +'<button class="btn btn-primary" id="nextQ" disabled>'+(qi+1<quizSet.length?'次の問いへ →':'結果を見る →')+'</button></div>';
    var choices=action.querySelectorAll('.choice');
    function pick(j){
      if(picked!==null)return; picked=j; answers[qi]=j;
      var ok=j===q.answer;
      Array.prototype.forEach.call(choices,function(c,j2){
        c.classList.add('answered');
        if(j2===q.answer){c.classList.add('correct'); c.querySelector('.mark').textContent='◯';}
        else if(j2===j){c.classList.add('wrong'); c.querySelector('.mark').textContent='✕';}
      });
      var ex=document.getElementById('qExplain');
      ex.style.cssText='display:block;border-radius:10px;padding:10px 13px;margin-top:10px;font-size:.88rem;line-height:1.75;'+(ok?'background:rgba(102,187,106,.14);border:1.5px solid rgba(102,187,106,.55);':'background:rgba(239,83,80,.10);border:1.5px solid rgba(239,83,80,.5);');
      ex.innerHTML='<b>'+(ok?'◯ 正解！':'✕ おしい！')+'</b>　'+esc(q.explain);
      setGuide('quiz', ok?'sq_reika_joy.jpg':'sq_reika_think.jpg', ok?'正解よ！　よく分かっているわね。':'おしい！　解説を読んで、もう一度確かめてみましょう。');
      var nb=document.getElementById('nextQ'); nb.disabled=false;
    }
    Array.prototype.forEach.call(choices,function(c){
      c.onclick=function(){pick(+c.getAttribute('data-ci'));};
      c.onkeydown=function(e){ if(e.key==='Enter'||e.key===' '){e.preventDefault(); pick(+c.getAttribute('data-ci'));} };
    });
    document.getElementById('nextQ').onclick=function(){
      if(picked===null)return;
      if(qi+1<quizSet.length){ qi++; viewQuiz(); card.scrollTop=0; } else { go('result'); }
    };
  }
  function viewResult(){
    var right=[], wrong=[];
    quizSet.forEach(function(k,n){ if(answers[n]===QUIZ[k].answer) right.push(k); else wrong.push([k,answers[n]]); });
    var total=quizSet.length, r=right.length;
    if(r===total) setGuide('result','sq_reika_cheer.jpg','全問正解よ！　すばらしいわ。アカウントの土台づくり、しっかり分かっているわね。次は、お使いの道具の詳しい手順へ進みましょう。');
    else setGuide('result','sq_reika_normal.jpg',total+'問中 '+r+'問正解よ。まちがえたところは下にまとめておいたわ。見直したら、その問題だけ解き直してみましょう。');
    var w=wrong.map(function(x){var k=x[0],q=QUIZ[k];return '<div class="witem"><b>'+QN[k]+'　'+esc(q.q)+'</b><div class="wa">✕ あなた：'+(x[1]===null?'（未回答）':(x[1]+1)+'. '+esc(q.choices[x[1]]))+'</div><div class="wc">◯ 正解　：'+(q.answer+1)+'. '+esc(q.choices[q.answer])+'</div><div class="we">💡 '+esc(q.explain)+'</div></div>';}).join('');
    action.innerHTML='<div class="fade"><div class="score-wrap"><p class="score-big">'+r+' / '+total+'</p></div>'
      +'<div class="resultbox"><b>📈 きみの成果</b><div class="rrow"><span>🎯 クイズ正解</span><span>'+r+' / '+total+'</span></div></div>'
      +(wrong.length?'<div class="wrongbox"><b>📝 ここが分かれ目（'+wrong.length+'問）</b>'+w+'</div>':'')
      +(wrong.length?'<button class="btn btn-blue" id="redoWrong">🎯 まちがえた'+wrong.length+'問だけ解き直す</button>':'')
      +'<button class="btn btn-ghost" id="redoAll">はじめから挑む</button>'
      +'<button class="btn btn-primary" id="toPractice2">詳しい手順へ →</button>'
      +'<button class="btn btn-ghost" id="backMat">教材に戻る</button></div>';
    if(wrong.length) document.getElementById('redoWrong').onclick=function(){ startQuiz(wrong.map(function(x){return x[0];})); };
    document.getElementById('redoAll').onclick=function(){ startQuiz(QUIZ.map(function(_,k){return k;})); };
    document.getElementById('toPractice2').onclick=function(){ go('practice','#practice'); };
    document.getElementById('backMat').onclick=function(){ slideIdx=0; go('slides'); };
  }
  function viewPractice(){
    setGuide('practice');
    var h=P.map(function(p){
      return '<div class="link"><span class="cbadge '+p.course+'">'+p.badge+'</span><h3>'+esc(p.name)+'</h3><p>'+esc(p.desc)+'</p><div class="acts">'
        +'<a class="btn btn-ghost" href="demo-dest.html?course='+p.course+'&id='+p.id+'&from=agent-A1">戻り導線デモで試す</a>'
        +'<a class="btn btn-ghost" href="https://re-gi.jp/mcq-site/stages/'+DIR[p.course]+'/quest.html?id='+p.id+'&from=agent-A1" target="_blank" rel="noopener">実際のコースページを開く（別タブ）</a></div></div>';
    }).join('');
    action.innerHTML='<div class="fade" id="practice"><div class="ptitle">④ 実践：3コースの詳しい手順へ</div>'
      +'<p class="plead">「戻り導線デモで試す」で同じタブのまま移動すると、移動先の画面の上に「← エージェント編 A1 に戻る」が出て、押すとこの場所に戻れます。</p>'
      +'<div class="links">'+h+'</div>'
      +'<details class="memo"><summary><strong>なぜこのリンク方式か（比較メモ）</strong></summary><table>'
      +'<tr><th></th><th>同じタブ＋上部の戻りバー（おすすめ案）</th><th>別タブで開く</th></tr>'
      +'<tr><td>戻り方</td><td>画面上部にいつも「← エージェント編 A1 に戻る」が出るので、迷わず戻れる</td><td>元のタブに切り替える必要がある。スマホではタブが増えて迷いやすい</td></tr>'
      +'<tr><td>戻る場所</td><td>「詳しい手順へ」の位置にそのまま戻る</td><td>元のタブの位置は保たれるが、どのタブか探す手間がある</td></tr>'
      +'<tr><td>コース側の変更</td><td>リンク元がエージェント編のときだけ戻りバーを出す小さな追加が必要</td><td>コース側は変えなくてよい</td></tr></table>'
      +'<p class="hint">このモックでは、「戻り導線デモで試す」が同じタブ＋戻りバーの体験、「実際のコースページを開く（別タブ）」が今の本番コースページを別タブで開く動きです。本番コース側には戻りバーはまだ入れていません。</p></details>'
      +'<div class="review"><b>ふりかえり → A2へ</b><ol><li><strong>確認リストを見直す</strong>：2段階認証・仕事と個人を分ける・公式アプリ・同じアカウントでログイン・1通送って確かめる</li><li><strong>できたことを書き残す</strong>：どの道具で、どのアカウントを分け、どの端末に入れたか</li><li><strong>次のA2へ</strong>：初期設定と「考える深さ」の使い分け（このモックではA1のみ）</li></ol></div>'
      +'<button class="btn btn-ghost" id="backQuiz">クイズの結果に戻る</button>'
      +'<a class="btn btn-ghost" href="index.html">🗾 エージェント編64 の一覧（モック）へ</a></div>';
    document.getElementById('backQuiz').onclick=function(){ if(quizSet && answers.length && answers.every(function(a){return a!==null;})) go('result'); else go('slides'); };
  }
  function render(step){
    setStepper(step);
    ({intro:viewIntro,video:viewVideo,slides:viewSlides,quiz:viewQuiz,result:viewResult,practice:viewPractice})[step]();
  }
  var h=(location.hash||'').replace('#','');
  if(h==='practice') render('practice');
  else if(h==='slides') render('slides');
  else if(h==='video') render('video');
  else if(h==='quiz'){ quizSet=QUIZ.map(function(_,k){return k;}); qi=0; answers=quizSet.map(function(){return null;}); render('quiz'); }
  else render('intro');
})();
