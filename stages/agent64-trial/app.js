/* エージェント編64 A1モック v1 */
(function(){
  var SLIDES=["A1 アカウントとアプリを整える","AIはあなたのアカウントで動く","2段階認証は2つ目の鍵","仕事と個人を分けると事故を防げる","公式アプリでPCとスマホをそろえる","3つの道具での違い","アカウントの土台を整え、次のマスへ"];
  var i=0, img=document.getElementById('slideImg'), cnt=document.getElementById('slideCount'), ttl=document.getElementById('slideTitle');
  var prev=document.getElementById('prevBtn'), next=document.getElementById('nextBtn'), thumbs=document.getElementById('thumbs');
  function pad(n){return (n<10?'0':'')+n;}
  SLIDES.forEach(function(t,k){
    var b=document.createElement('button'); b.type='button'; b.setAttribute('aria-label',(k+1)+'枚目：'+t);
    var im=document.createElement('img'); im.src='slide/A1-'+pad(k+1)+'.png'; im.alt=''; im.loading='lazy';
    var sp=document.createElement('span'); sp.textContent=(k+1);
    b.appendChild(im); b.appendChild(sp); b.onclick=function(){show(k);}; thumbs.appendChild(b);
  });
  function show(k){
    i=Math.max(0,Math.min(SLIDES.length-1,k));
    img.src='slide/A1-'+pad(i+1)+'.png'; img.alt='スライド '+(i+1)+'枚目：'+SLIDES[i];
    cnt.textContent=(i+1)+' / '+SLIDES.length; ttl.textContent=SLIDES[i];
    prev.disabled=(i===0); next.disabled=(i===SLIDES.length-1);
    Array.prototype.forEach.call(thumbs.children,function(b,k2){b.setAttribute('aria-current',k2===i?'true':'false');});
    var cur=thumbs.children[i]; if(cur&&cur.scrollIntoView){try{cur.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});}catch(e){}}
    [i-1,i+1].forEach(function(k2){ if(k2>=0&&k2<SLIDES.length){var p=new Image(); p.src='slide/A1-'+pad(k2+1)+'.png';} });
  }
  prev.onclick=function(){show(i-1);}; next.onclick=function(){show(i+1);};
  document.getElementById('tapPrev').onclick=function(){show(i-1);};
  document.getElementById('tapNext').onclick=function(){show(i+1);};
  var v=document.getElementById('viewer'), sx=null, sy=null;
  v.addEventListener('touchstart',function(e){ if(e.touches.length===1){sx=e.touches[0].clientX; sy=e.touches[0].clientY;} },{passive:true});
  v.addEventListener('touchend',function(e){ if(sx===null)return; var t=e.changedTouches[0], dx=t.clientX-sx, dy=t.clientY-sy; sx=null;
    if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.2){ if(dx<0) show(i+1); else show(i-1); } },{passive:true});
  document.addEventListener('keydown',function(e){ if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return; var r=document.getElementById('slides').getBoundingClientRect(); if(r.bottom<0||r.top>window.innerHeight)return; if(e.key==='ArrowLeft')show(i-1); else show(i+1); });
  show(0);

  var QUIZ=[
    {q:"AIに仕事を任せる前に、アカウントでまず設定しておきたいものはどれ？",choices:["2段階認証","画面の色","通知音","表示する言語"],answer:0,explain:"AIはあなたのアカウントでメールや資料に触れます。パスワードが漏れても入られないよう、まず2段階認証で守ります。"},
    {q:"仕事用と個人用のアカウントが混ざっていると、起きやすいことはどれ？",choices:["AIの答えが速くなる","AIが違う資料を読んだり、違う相手に送ったりする","料金が安くなる","スマホの電池が長持ちする"],answer:1,explain:"混ざっていると、AIが見てはいけない資料を読んだり、違う相手に送ったりする事故につながります。"},
    {q:"1つのブラウザで仕事用と個人用を行き来していて、違うアカウントで開いてしまう。根本から防ぐ方法はどれ？",choices:["開くたびに手で切り替える","個人用アカウントを消す","ブラウザのプロファイルを用途ごとに分ける","毎回ログアウトする"],answer:2,explain:"プロファイルごとに部屋を分ければ、別のアカウントで開く事故がそもそも起きにくくなります。"},
    {q:"AIのアプリを入れる入口として正しいのはどれ？",choices:["検索結果のいちばん上の広告","知り合いから送られてきたインストーラー","紹介ブログのリンク","公式のダウンロードページや公式のアプリストア"],answer:3,explain:"偽物のアプリを避けるため、必ず公式の入口から入れます。"},
    {q:"PCとスマホで同じ会話や設定を使いたい。どうすればよい？",choices:["同じアカウントでログインする","端末ごとに別のアカウントを作る","会話をメールで転送する","スマホではログインしない"],answer:0,explain:"同じアカウントでログインすれば、PC・スマホ・ウェブで会話と設定がそろいます。1通送って確かめましょう。"}
  ];
  var picked=QUIZ.map(function(){return null;}), box=document.getElementById('quizBox'), score=document.getElementById('scoreText');
  var L='ABCD';
  function renderQuiz(){
    box.innerHTML='';
    QUIZ.forEach(function(q,k){
      var d=document.createElement('div'); d.className='q';
      var t=document.createElement('p'); t.className='qt'; t.textContent='問'+(k+1)+'　'+q.q; d.appendChild(t);
      var c=document.createElement('div'); c.className='choices';
      q.choices.forEach(function(ch,j){
        var b=document.createElement('button'); b.type='button'; b.className='choice';
        var kk=document.createElement('span'); kk.className='k'; kk.textContent=L[j];
        var tx=document.createElement('span'); tx.textContent=ch;
        b.appendChild(kk); b.appendChild(tx);
        var p=picked[k];
        if(p!==null){ b.disabled=true;
          if(j===q.answer){b.classList.add('correct'); var m=document.createElement('span'); m.className='mark'; m.textContent='正解'; b.appendChild(m);}
          else if(j===p){b.classList.add('wrong'); var m2=document.createElement('span'); m2.className='mark'; m2.textContent='あなたの答え'; b.appendChild(m2);}
        }
        b.onclick=function(){ if(picked[k]!==null)return; picked[k]=j; renderQuiz(); var el=box.children[k]; if(el){var f=el.querySelector('.fb'); if(f&&f.scrollIntoView){try{f.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(e){}}} };
        c.appendChild(b);
      });
      d.appendChild(c);
      if(picked[k]!==null){ var ok=picked[k]===q.answer; var f=document.createElement('div'); f.className='fb '+(ok?'ok':'ng');
        var s=document.createElement('strong'); s.textContent=ok?'○ 正解です':'× 不正解です'; f.appendChild(s);
        var ex=document.createElement('span'); ex.className='ex'; ex.textContent='解説：'+q.explain; f.appendChild(ex); d.appendChild(f); }
      box.appendChild(d);
    });
    var done=picked.filter(function(p){return p!==null;}).length, right=picked.filter(function(p,k){return p===QUIZ[k].answer;}).length;
    score.textContent = done<QUIZ.length ? '答えた数 '+done+' / '+QUIZ.length+'　正解 '+right : '結果：'+QUIZ.length+'問中 '+right+'問正解'+(right===QUIZ.length?'　全問正解です！':'');
  }
  document.getElementById('retryBtn').onclick=function(){ picked=QUIZ.map(function(){return null;}); renderQuiz(); };
  renderQuiz();

  var P=[
    {course:'google',id:'A1',badge:'Gemini編',name:'Gemini編 A1　アカウントの整理と2段階認証によるセキュリティ強化',desc:'2段階認証を設定して、アカウントを守る手順を練習します。'},
    {course:'google',id:'A2',badge:'Gemini編',name:'Gemini編 A2　Chromeプロファイル活用による複数アカウントの切り替え',desc:'ブラウザのプロファイルで、仕事用と個人用を分けて使う手順です。'},
    {course:'claude',id:'A1',badge:'Claude編',name:'Claude編 A1　Claudeアプリ導入（インストール＋ログイン）',desc:'公式ページからClaudeアプリを入れて、ログインする手順です。'},
    {course:'chatgpt',id:'A1',badge:'ChatGPT編',name:'ChatGPT編 A1　アカウント作成と3つのモードの使い分け',desc:'アカウントを作る部分の手順を使います。'},
    {course:'chatgpt',id:'E2',badge:'ChatGPT編',name:'ChatGPT編 E2　デスクトップアプリ導入とワークスペース作成',desc:'PCにデスクトップアプリを入れる手順を確認します。'}
  ];
  var DIR={google:'google64',claude:'claude64',chatgpt:'chatgpt64'};
  var links=document.getElementById('links');
  P.forEach(function(p){
    var d=document.createElement('div'); d.className='link';
    var b=document.createElement('span'); b.className='cbadge '+p.course; b.textContent=p.badge; d.appendChild(b);
    var h=document.createElement('h3'); h.textContent=p.name; d.appendChild(h);
    var ds=document.createElement('p'); ds.textContent=p.desc; d.appendChild(ds);
    var a=document.createElement('div'); a.className='acts';
    var m=document.createElement('a'); m.className='btn ghost small'; m.href='demo-dest.html?course='+p.course+'&id='+p.id+'&from=agent-A1'; m.textContent='戻り導線デモで試す';
    var r=document.createElement('a'); r.className='btn ghost small'; r.href='https://re-gi.jp/mcq-site/stages/'+DIR[p.course]+'/quest.html?id='+p.id+'&from=agent-A1'; r.target='_blank'; r.rel='noopener'; r.textContent='実際のコースページを開く（別タブ）';
    a.appendChild(m); a.appendChild(r); d.appendChild(a); links.appendChild(d);
  });
})();
