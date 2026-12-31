/* エージェント編64 統一版 全64マス（既存64スキルと同じ形式・ナビは大塚麗夏・進捗/称号/XP対応） 2026-12-23 */
(function(){
  'use strict';
  var A1_SLIDES=["A1 アカウントとアプリを整える","AIはあなたのアカウントで動く","2段階認証は2つ目の鍵","仕事と個人を分けると事故を防げる","公式アプリでPCとスマホをそろえる","3つの道具での違い","アカウントの土台を整え、次のマスへ"];
  var A1_CHAPTERS=[
    ['0:00','はじめに','AIを安全に使うための土台づくりは、手順を1つずつ踏めばシンプル'],
    ['0:42','今回の流れ','なぜ今 → 守る・分ける・そろえる → 3つのAIでの違い → まとめと次の手順'],
    ['1:07','1. なぜ今、設定が必要か','今のAIはあなたのアカウントで動く。乗っ取られるとメール・機密資料・お客様の情報まで被害が広がる'],
    ['2:34','2. 2段階認証で守る','パスワードに加えて2つ目の確認を設定し、不正に入られにくくする'],
    ['3:51','3. 仕事と個人を分ける','アカウント、ブラウザのプロファイル、仕事の資料の置き場所を分ける'],
    ['4:59','4. 公式アプリでそろえる','公式のダウンロードページから入れ、PCとスマホに同じアカウントでログインする'],
    ['5:42','5. 3つのAIでの違い','やることは同じ。違うのは設定の場所とアプリの入れ方'],
    ['6:52','6. まとめと次の手順','3つの柱の復習。詳しい練習は使う道具のコースで']
  ];
  var ID=(new URLSearchParams(location.search).get('id')||'A1').toUpperCase();
  if(!/^[A-H][1-8]$/.test(ID)) ID='A1';
  var QN=['第一問','第二問','第三問','第四問','第五問'];
  var DIR={google:'google64',claude:'claude64',chatgpt:'chatgpt64'};
  var COURSE_LABEL={google:'Gemini編',claude:'Claude編',chatgpt:'ChatGPT編'};
  var COURSE_ORDER=['google','claude','chatgpt'];
  var IMG='assets/chara/';
  var G=window.AGENT64_GAME||null;
  var C=null, QUIZ=[], SLIDES=(window.AGENT64_SLIDES&&window.AGENT64_SLIDES[ID])?window.AGENT64_SLIDES[ID].slice():[], MEDIA={video:false,poster:false,pdf:false,png:0};
  var action, card, img, dlg;
  var slideIdx=0, qi=0, answers=[], picked=null, quizSet=null;

  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function pad(n){return (n<10?'0':'')+n;}
  function courseMeta(P){
    if(!P || P.type!=='links' || !P.cards) return {count:0,names:'',btnLabel:'実践の手順へ',titleLabel:'④ 実践：練習の手順',flowNote:''};
    var seen={}, list=[];
    P.cards.forEach(function(p){ if(p.course && !seen[p.course]){ seen[p.course]=true; } });
    COURSE_ORDER.forEach(function(k){ if(seen[k]) list.push(COURSE_LABEL[k]); });
    var count=list.length, names=list.join('・');
    if(count===3){
      return {
        count:3, names:names,
        btnLabel:'詳しい手順へ（3コースのリンク）',
        titleLabel:'④ 実践：3コースの詳しい手順へ',
        flowNote:' 実践は、'+names+'の該当するマスで行います。'
      };
    }
    return {
      count:count, names:names,
      btnLabel: names ? ('対応コースの詳しい手順へ（'+names+'）') : '詳しい手順へ',
      titleLabel: names ? ('④ 実践：対応コースの詳しい手順へ（'+names+'）') : '④ 実践：詳しい手順へ',
      flowNote: names ? (' 実践は、'+names+'の該当するマスで行います。') : ''
    };
  }
  function updateDoneBadge(){
    var head=document.querySelector('.head');
    if(!head || !G) return;
    var st=G.calc(), done=!!(st.data.cells[ID] && st.data.cells[ID].done);
    var el=document.getElementById('qDonePill');
    if(done){
      if(!el){
        el=document.createElement('span');
        el.id='qDonePill';
        el.className='done-pill';
        el.textContent='✓ クリア済';
        head.appendChild(el);
      }
    }else if(el){
      el.remove();
    }
  }
  function detectMedia(){
    return fetch('data/media.json',{cache:'no-store'}).then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; }).then(function(d){
      var m=(d && d.media && d.media[ID]) || (ID==='A1' ? {video:true,poster:true,pdf:true,slides:7} : {video:false,poster:false,pdf:false,slides:0});
      MEDIA.video=!!m.video; MEDIA.poster=!!m.poster; MEDIA.pdf=!!m.pdf; MEDIA.png=+m.slides||0;
      if(ID==='A1' && !SLIDES.length) SLIDES=A1_SLIDES;
      if(SLIDES.length && MEDIA.png && SLIDES.length!==MEDIA.png) SLIDES=[];
    });
  }
  function setGuide(imgName,text){
    img.src=IMG+imgName; img.alt='大塚麗夏';
    dlg.innerHTML=text;
  }
  var STEPNO={intro:0,video:1,slides:2,quiz:3,result:4,practice:5,report:5};
  function practiceGuide(){
    var guides=window.AGENT64_PRACTICE_GUIDES||{};
    return guides[ID]||{qid:ID,title:(C&&C.short)||ID,goal:(C&&C.goal)||'',items:(C&&C.review)||[],steps:[],related:[]};
  }
  function reportStatusText(){
    if(!window.MCQPracticeReport) return '';
    return window.MCQPracticeReport.statusLabel((window.MCQ_CONFIG||{}).goalId||'agent64', ID);
  }
  function reportEntryHtml(){
    var st=reportStatusText();
    return '<button class="btn btn-blue" id="toReport">実践報告'+(st?'（'+esc(st)+'）':'')+'</button>'
      +'<p class="course-rewards" style="font-size:.78rem;line-height:1.7;margin:8px 0 0">クイズのクリアと実践報告は別です。提出だけでは実践達成になりません。</p>';
  }
  function setStepper(step){
    var n=STEPNO[step], dots=document.querySelectorAll('#stepper .dot');
    for(var k=0;k<dots.length;k++){ dots[k].className='dot'+(k+1<n?' done':(k+1===n?' on':'')); }
  }
  function go(step,hash){
    render(step);
    try{ history.replaceState(null,'',location.pathname+location.search+(hash||'')); }catch(e){}
    card.scrollTop=0; window.scrollTo(0,0);
  }
  function pendingBox(kind){
    return '<div class="pending" role="status"><p class="pending-ttl">'+kind+'準備中</p><p>動画・スライド準備中（クイズと実践は先行体験できます）</p></div>';
  }
  function viewIntro(){
    setGuide('sq_reika_cheer.jpg', C.lines.intro);
    var cm=courseMeta(C.practice);
    var flow;
    if(MEDIA.video || MEDIA.png){
      flow='① 動画'+' → ② スライド'+(MEDIA.png?'（'+MEDIA.png+'枚）':'')+' → ③ クイズ（5問）→ ④ 結果 → ⑤ '+(C.practice.type==='steps'?'自分で練習する手順':'お使いの道具の詳しい手順へ')+'。';
    }else{
      flow='① 動画 → ② スライド → ③ クイズ（5問）→ ④ 結果 → ⑤ '+(C.practice.type==='steps'?'自分で練習する手順':'お使いの道具の詳しい手順へ')+'。このマスの動画とスライドは準備中です。クイズと実践は先行して体験できます。';
    }
    action.innerHTML='<div class="fade"><div class="goalbox"><b>このマスのゴール：</b>'+esc(C.goal)+'</div>'
      +'<button class="btn btn-primary" id="go">教材へ進む</button>'
      +'<button class="btn btn-ghost" id="toPractice">⚡ '+esc(cm.btnLabel)+'</button>'
      +reportEntryHtml()
      +'<details class="course-rewards"><summary>このマスの流れ</summary><p>'+esc(flow)+esc(cm.flowNote)+'</p></details></div>';
    document.getElementById('go').onclick=function(){go('video');};
    document.getElementById('toPractice').onclick=function(){go('practice','#practice');};
    document.getElementById('toReport').onclick=function(){go('report','#report');};
  }
  function viewVideo(){
    if(G && MEDIA.video){ G.markCell(ID,{video:true}); }
    setGuide('sq_reika_normal.jpg', MEDIA.video ? C.lines.video : 'このマスの動画は準備中よ。下の「スライド・解説へ」を押して、先へ進みましょう。クイズと実践は、いま体験できるわ。');
    var body;
    if(MEDIA.video){
      var poster=MEDIA.poster?' poster="video/'+ID+'-poster.jpg"':'';
      var ch='';
      if(ID==='A1'){
        var rows=A1_CHAPTERS.map(function(c){return '<tr><td>'+c[0]+'</td><td><strong>'+esc(c[1])+'</strong><br>'+esc(c[2])+'</td></tr>';}).join('');
        ch='<details class="chapters"><summary>動画の流れ（チャプター）を見る　8分22秒</summary><table>'+rows+'</table></details>';
      }
      body='<video id="qVideo" controls playsinline preload="metadata"'+poster+' aria-label="'+ID+' '+esc(C.short)+' の講義動画" style="display:block;width:100%;aspect-ratio:16/9;max-height:62vh;height:auto;border-radius:12px;background:#000;margin-bottom:4px" src="video/'+ID+'.mp4">お使いのブラウザでは動画を再生できません。<a href="video/'+ID+'.mp4">動画ファイルを開く</a></video>'+ch;
    }else{
      body=pendingBox('動画・スライド');
    }
    action.innerHTML='<div class="fade">'+body
      +'<button class="btn btn-primary" id="watched">スライド・解説へ</button>'
      +'<button class="btn btn-ghost" id="backIntro">はじめに戻る</button></div>';
    document.getElementById('watched').onclick=function(){go('slides');};
    document.getElementById('backIntro').onclick=function(){go('intro');};
  }
  function viewSlides(){
    var n=MEDIA.png;
    if(G && n){ G.markCell(ID,{slide:true}); }
    setGuide('sq_reika_normal.jpg', n ? C.lines.slides : 'このマスのスライドは準備中よ。下のボタンから、クイズへ進みましょう。');
    var body;
    if(n){
      var tb=''; for(var k=0;k<n;k++){ tb+='<button type="button" data-k="'+k+'" aria-label="'+(k+1)+'枚目"><img src="slide/'+ID+'-'+pad(k+1)+'.png" alt=""></button>'; }
      var pdfLink=MEDIA.pdf?'<a class="pdf" href="slide/'+ID+'.pdf" target="_blank" rel="noopener">📄 PDFで開く</a>':'';
      body='<div class="viewer" id="viewer">'
        +'<div class="stage-box"><img id="slideImg" src="slide/'+ID+'-01.png" alt="スライド 1枚目"><div class="tap prev" id="tapPrev" title="前のスライド"></div><div class="tap next" id="tapNext" title="次のスライド"></div></div>'
        +'<div class="vbar"><button type="button" id="prevBtn">← 前へ</button><span class="vcount" id="slideCount">1 / '+n+'</span><span class="vtitle" id="slideTitle"></span><button type="button" id="nextBtn">次へ →</button>'+pdfLink+'</div>'
        +'<div class="thumbs" id="thumbs">'+tb+'</div></div>';
    }else{
      body=pendingBox('スライド');
    }
    action.innerHTML='<div class="fade">'+body
      +'<button class="btn btn-primary" id="aQuiz">📝 理解度クイズ（5問）へ進む</button>'
      +'<button class="btn btn-ghost" id="aSkip">⚡ クイズをとばして'+(C.practice.type==='steps'?'実践の手順へ':'詳しい手順へ')+'</button>'
      +'<button class="btn btn-ghost" id="backVideo">動画に戻る</button></div>';
    document.getElementById('aQuiz').onclick=function(){ startQuiz(QUIZ.map(function(_,k){return k;})); };
    document.getElementById('aSkip').onclick=function(){go('practice','#practice');};
    document.getElementById('backVideo').onclick=function(){go('video');};
    if(!n) return;
    var thumbs=document.getElementById('thumbs');
    function show(k){
      slideIdx=Math.max(0,Math.min(n-1,k));
      var si=document.getElementById('slideImg');
      var t=SLIDES[slideIdx]||((slideIdx+1)+'枚目');
      si.src='slide/'+ID+'-'+pad(slideIdx+1)+'.png'; si.alt='スライド '+(slideIdx+1)+'枚目：'+t;
      document.getElementById('slideCount').textContent=(slideIdx+1)+' / '+n;
      document.getElementById('slideTitle').textContent=SLIDES[slideIdx]||'';
      document.getElementById('prevBtn').disabled=(slideIdx===0); document.getElementById('nextBtn').disabled=(slideIdx===n-1);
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
    show(slideIdx);
  }
  function startQuiz(set){ quizSet=set; qi=0; answers=set.map(function(){return null;}); go('quiz'); }
  function viewQuiz(){
    if(!quizSet){ quizSet=QUIZ.map(function(_,k){return k;}); qi=0; answers=quizSet.map(function(){return null;}); }
    setGuide('sq_reika_think.jpg', C.lines.quiz);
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
      setGuide(ok?'sq_reika_joy.jpg':'sq_reika_think.jpg', ok?'正解よ！　よく分かっているわね。':'おしい！　解説を読んで、もう一度確かめてみましょう。');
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
    var xpRows='', titleBanner='';
    if(G){
      var before=G.calc();
      var isFull=(total===QUIZ.length);
      var after=G.markCell(ID,{
        quizBest: isFull ? r : Math.max((before.data.cells[ID]&&before.data.cells[ID].quizBest)||0, r),
        perfect: isFull && r===total,
        done: true
      });
      updateDoneBadge();
      var gain=after.xp-before.xp;
      xpRows='<div class="rrow"><span>✨ 経験値</span><span>'+after.xp+' XP'+(gain>0?' <em class="xp-gain">（+'+gain+' XP）</em>':'')+'</span></div>'
        +'<div class="rrow"><span>🏅 現在の称号</span><span>'+esc(after.title.name)+'（'+after.doneCount+' / 64）</span></div>';
      if(after.titleIdx>before.titleIdx){
        titleBanner='<div class="title-up"><b>🎉 新しい称号を獲得！「'+esc(after.title.name)+'」</b><p>'+esc(after.title.praise)+'</p></div>';
      }
    }
    if(r===total) setGuide('sq_reika_cheer.jpg', C.lines.resultPerfect);
    else setGuide('sq_reika_normal.jpg', total+'問中 '+r+'問正解よ。まちがえたところは下にまとめておいたわ。見直したら、その問題だけ解き直してみましょう。');
    var w=wrong.map(function(x){var k=x[0],q=QUIZ[k];return '<div class="witem"><b>'+QN[k]+'　'+esc(q.q)+'</b><div class="wa">✕ あなた：'+(x[1]===null?'（未回答）':(x[1]+1)+'. '+esc(q.choices[x[1]]))+'</div><div class="wc">◯ 正解　：'+(q.answer+1)+'. '+esc(q.choices[q.answer])+'</div><div class="we">💡 '+esc(q.explain)+'</div></div>';}).join('');
    action.innerHTML='<div class="fade"><div class="score-wrap"><p class="score-big">'+r+' / '+total+'</p></div>'
      +titleBanner
      +'<div class="resultbox"><b>📈 きみの成果</b><div class="rrow"><span>🎯 クイズ正解</span><span>'+r+' / '+total+'</span></div>'+xpRows+'</div>'
      +(wrong.length?'<div class="wrongbox"><b>📝 ここが分かれ目（'+wrong.length+'問）</b>'+w+'</div>':'')
      +(wrong.length?'<button class="btn btn-blue" id="redoWrong">🎯 まちがえた'+wrong.length+'問だけ解き直す</button>':'')
      +'<button class="btn btn-ghost" id="redoAll">はじめから挑む</button>'
      +'<button class="btn btn-primary" id="toPractice2">'+(C.practice.type==='steps'?'実践の手順へ':'詳しい手順へ')+' →</button>'
      +reportEntryHtml()
      +'<button class="btn btn-ghost" id="backMat">教材に戻る</button></div>';
    if(wrong.length) document.getElementById('redoWrong').onclick=function(){ startQuiz(wrong.map(function(x){return x[0];})); };
    document.getElementById('redoAll').onclick=function(){ startQuiz(QUIZ.map(function(_,k){return k;})); };
    document.getElementById('toPractice2').onclick=function(){ go('practice','#practice'); };
    document.getElementById('toReport').onclick=function(){ go('report','#report'); };
    document.getElementById('backMat').onclick=function(){ slideIdx=0; go('slides'); };
  }
  function viewReport(){
    setGuide('sq_reika_normal.jpg', 'このマスの実践が分かるスクリーンショットを送ってね。AIが画面を確認するよ。画像は保存しないけど、画面の内容を文章にした記録は残すわ。クイズに受かったことと、実践の達成は別よ。機密が写るところは、隠してから出してね。');
    action.innerHTML='<div class="fade" id="practiceReport"></div>';
    if(window.MCQPracticeReport){
      window.MCQPracticeReport.render(
        document.getElementById('practiceReport'),
        practiceGuide(),
        window.AGENT64_PRACTICE_CONFIDENTIAL||'',
        function(){ go('practice','#practice'); }
      );
    }else{
      action.innerHTML='<p>実践報告の画面を読み込めませんでした。ページを再読み込みしてください。</p>';
    }
  }
  function viewPractice(){
    if(G){ G.markCell(ID,{done:true}); updateDoneBadge(); }
    setGuide('sq_reika_cheer.jpg', C.lines.practice);
    var P=C.practice, cm=courseMeta(P), body='', memo='';
    if(P.type==='links'){
      var h=P.cards.map(function(p){
        return '<div class="link"><span class="cbadge '+p.course+'">'+p.badge+'</span><h3>'+esc(p.name)+'</h3><div class="acts">'
          +'<a class="btn btn-primary" href="https://re-gi.jp/mcq-site/stages/'+DIR[p.course]+'/quest.html?id='+p.id+'&from=agent-'+ID+'" target="_blank" rel="noopener">詳しい手順を開く（別タブ）</a>'
          +'<a class="btn btn-ghost" href="demo-dest.html?course='+p.course+'&id='+p.id+'&from=agent-'+ID+'">戻り方デモ</a></div>'
          +'<details class="cardmemo"><summary>この手順で練習すること</summary><p>'+esc(p.desc)+'</p></details></div>';
      }).join('');
      body='<div class="ptitle">'+esc(cm.titleLabel)+'</div>'
        +'<div class="links">'+h+'</div>';
      memo='<details class="memo"><summary><strong>戻り方について（比較メモ）</strong></summary>'
        +'<p>「詳しい手順を開く（別タブ）」は、今の本番コースページを別タブで開きます。読み終わったら、このタブに戻ってください。</p>'
        +'<p>「戻り方デモ」は、同じタブで移動したときに、移動先の画面の上に「← エージェント編 '+ID+' に戻る」が出て、押すとこの場所に戻れるかを試すためのものです。本番コース側には、この戻りバーはまだ入れていません。</p>'
        +'<table><tr><th></th><th>同じタブ＋上部の戻りバー（おすすめ案）</th><th>別タブで開く</th></tr>'
        +'<tr><td>戻り方</td><td>画面上部にいつも「← エージェント編 '+ID+' に戻る」が出るので、迷わず戻れる</td><td>元のタブに切り替える必要がある。スマホではタブが増えて迷いやすい</td></tr>'
        +'<tr><td>戻る場所</td><td>「詳しい手順へ」の位置にそのまま戻る</td><td>元のタブの位置は保たれるが、どのタブか探す手間がある</td></tr>'
        +'<tr><td>コース側の変更</td><td>リンク元がエージェント編のときだけ戻りバーを出す小さな追加が必要</td><td>コース側は変えなくてよい</td></tr></table></details>';
    }else{
      body='<div class="ptitle">④ 実践：練習の手順</div>'
        +'<details class="memo pstepsbox" open><summary><strong>練習の手順（'+P.steps.length+'つ）を見る</strong></summary><ol class="psteps">'+P.steps.map(function(s){return '<li>'+esc(s)+'</li>';}).join('')+'</ol></details>';
    }
    var nx=C.next;
    var nextHtml = nx ? (nx.id===ID ? '' : '<li><strong>次の'+nx.id+'へ</strong>：'+esc(nx.name)+'　<a class="btn btn-ghost btn-small" href="quest.html?id='+nx.id+'">'+nx.id+' をはじめる →</a></li>')
                      : '<li><strong>64マスの終わり</strong>：学んだことを、自分の仕事で少しずつ使っていきましょう。</li>';
    var review='<details class="review memo"><summary><b>ふりかえり'+(nx?' → '+nx.id+'へ':'')+'</b></summary><ol><li><strong>確認リストを見直す</strong>：'+esc(C.review.join('・'))+'</li><li><strong>できたことを書き残す</strong>：どの道具で、どこまでできたか</li>'+nextHtml+'</ol></details>';
    var doneBar='';
    if(G){
      var st=G.calc(), isDone=!!(st.data.cells[ID] && st.data.cells[ID].done);
      doneBar='<div class="done-toggle-bar"><button type="button" class="done-toggle'+(isDone?' on':'')+'" id="toggleDoneBtn" aria-pressed="'+(isDone?'true':'false')+'">'+(isDone?'✓ このマスはクリア済み（タップで解除）':'☐ このマスを「できた！」にする')+'</button><span class="done-meta">'+st.xp+' XP ｜ '+esc(st.title.name)+'</span></div>';
    }
    action.innerHTML='<div class="fade" id="practice">'+body+memo+review+doneBar
      +reportEntryHtml()
      +'<button class="btn btn-ghost" id="backQuiz">クイズの結果に戻る</button>'
      +'<a class="btn btn-ghost" href="index.html">🗾 エージェント編64 の一覧へ</a></div>';
    document.getElementById('toReport').onclick=function(){ go('report','#report'); };
    document.getElementById('backQuiz').onclick=function(){ if(quizSet && answers.length && answers.every(function(a){return a!==null;})) go('result'); else go('slides'); };
    var tbtn=document.getElementById('toggleDoneBtn');
    if(tbtn && G){
      tbtn.onclick=function(){
        var nextSt=G.toggleDone(ID);
        updateDoneBadge();
        var d=!!(nextSt.data.cells[ID] && nextSt.data.cells[ID].done);
        tbtn.classList.toggle('on', d);
        tbtn.setAttribute('aria-pressed', d?'true':'false');
        tbtn.textContent=d?'✓ このマスはクリア済み（タップで解除）':'☐ このマスを「できた！」にする';
        var dm=document.querySelector('.done-meta');
        if(dm) dm.textContent=nextSt.xp+' XP ｜ '+nextSt.title.name;
      };
    }
  }
  function render(step){
    setStepper(step);
    ({intro:viewIntro,video:viewVideo,slides:viewSlides,quiz:viewQuiz,result:viewResult,practice:viewPractice,report:viewReport})[step]();
  }
  function start(){
    action=document.getElementById('action'); card=action.parentNode;
    img=document.getElementById('charaImg'); dlg=document.getElementById('dlgText');
    document.getElementById('qBadge').textContent=ID;
    document.getElementById('qName').textContent=C.short;
    document.title=ID+' '+C.short+' | エージェント編64 | みんなのAI実践塾';
    QUIZ=C.quiz;
    updateDoneBadge();
    detectMedia().then(function(){
      var h=(location.hash||'').replace('#','');
      if(h==='report') render('report');
      else if(h==='practice') render('practice');
      else if(h==='slides') render('slides');
      else if(h==='video') render('video');
      else if(h==='quiz'){ quizSet=QUIZ.map(function(_,k){return k;}); qi=0; answers=quizSet.map(function(){return null;}); render('quiz'); }
      else render('intro');
    });
  }
  fetch('data/cells.json',{cache:'no-store'}).then(function(r){ if(!r.ok) throw new Error('cells'); return r.json(); }).then(function(d){
    C=d.cells[ID];
    if(!C){ ID='A1'; C=d.cells.A1; }
    start();
  }).catch(function(){
    document.getElementById('action').innerHTML='<p>データを読み込めませんでした。ページを再読み込みしてください。</p>';
  });
})();
