/* ============================================================
   MCQ β Google64 クエストゲームエンジン v3
   前提: window.PAGE({questId}) / MCQ_CONFIG / MCQ_CHARS / MCQ_QUESTS
        （任意）MCQ_URLS[qid]={related, archive, check} / MCQ_MISSIONS
   達成%: 動画25 / アーカイブ50 / クイズ(半分以上75・全問100) / 実践125-200
   v3: トークン認証（本体GAS連携）・討伐演出（EXP/ご褒美/称号）・
       討伐ムービー生成プロンプト（自分のアバター×ボス×実践内容）
   v19: スマホ・サクサク化（背景jpg優先／fixed廃止／動画をaspect-ratio化／
        プライマリボタンを画面下に固定＝親指ゾーン）
   ============================================================ */
(function(){
  'use strict';
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }

  var CFG   = window.MCQ_CONFIG || {};
  var SOFT  = !!CFG.soft;   // v15: やさしい世界観（α等）は「こうげき／討伐」を優しい言葉に
  var PAGE  = window.PAGE || {};
  var QID   = String(PAGE.questId || '').toUpperCase();
  var AREA  = QID.charAt(0);
  var CH    = (window.MCQ_CHARS  || {})[AREA];
  var QUEST = (window.MCQ_QUESTS || {})[QID];
  var IS_CLAUDE64 = CFG.goalId === 'γ' && CFG.goalName === 'Claude編';
  var scripts = IS_CLAUDE64 && window.MCQ_CHAR_SCRIPTS;
  var CHARS = scripts && scripts[QID];
  var URLS  = (window.MCQ_URLS   || {})[QID] || {};
  var PRACTICE = (window.MCQ_PRACTICE || {})[QID] || null;
  var API   = CFG.questApiUrl || '';
  /* Google編固有の改訂を、同じQIDを持つChatGPT編・Claude編へ波及させない。 */
  var IS_GOOGLE64 = CFG.goalId === 'β' && CFG.goalName === 'Google編';
  var IS_GOOGLE64_B_AREA = IS_GOOGLE64 && !URLS.trial && /^B[1-8]$/.test(QID);
  var IS_GOOGLE64_B1 = IS_GOOGLE64_B_AREA && QID === 'B1';
  var IS_GOOGLE64_REVIEWED_EVIDENCE = IS_GOOGLE64 && (QID === 'A8' || /^B[1-8]$/.test(QID));
  var B1_EVIDENCE_API = IS_GOOGLE64_REVIEWED_EVIDENCE
    ? (CFG.reviewEvidenceApiUrl || (IS_GOOGLE64_B1 ? CFG.b1EvidenceApiUrl : '')) : '';
  var AB    = CFG.stageAssetBase || '';   // 背景/BGMを他ステージと共用する時のベース（β2→google64）
  var FORM  = CFG.reportFormUrl || '';    // v18: 実践報告フォーム（画像アップ＋Gemini判定＋Chat通知）。空なら従来どおり

  /* v18: 実践報告フォームURLを、氏名・ゴール・クエスト・達成レベルでプリフィルして開く。
     CFG.reportFormEntry = { name, goalId, questId, questName, level } に各フィールドの
     entry.xxxx を設定するとプリフィルされる（未設定でもフォームは開く＝非破壊）。 */
  function buildFormUrl(pct){
    if(!FORM) return '';
    var e = CFG.reportFormEntry || {};
    var q = [];
    function add(id, val){ if(id) q.push(encodeURIComponent(id) + '=' + encodeURIComponent(val)); }
    try{ add(e.name, memberLabel()); }catch(_){}
    add(e.goalId,   (CFG.goalId || '') + ' ' + (CFG.goalName || ''));
    add(e.questId,  QID);
    add(e.questName, (QUEST && QUEST.name) || QID);
    add(e.level,    pct + '%');
    if(!q.length) return FORM;
    return FORM + (FORM.indexOf('?') >= 0 ? '&' : '?') + 'usp=pp_url&' + q.join('&');
  }

  /* ── v9: 並行ルート（⚡上位プラン / 🆓無料）──
     QUEST.routes = { spark:{t,d,m125,evidence}, free:{t,d,m125,evidence} } がある
     マスだけ有効。選択は MCQTrialStorage（マスごと）＋グローバル既定（mcq_spark_on）。 */
  var ROUTES = (QUEST && QUEST.routes) || null;
  function sparkUser(){ try{ return MCQTrialStorage.getItem('mcq_spark_on') === '1'; }catch(e){ return false; } }
  function routeKey(){ return 'mcq_route_' + (CFG.goalId||'x') + '_' + QID; }
  function currentRoute(){
    if(!ROUTES) return '';
    try{
      var r = MCQTrialStorage.getItem(routeKey());
      if(r === 'spark' || r === 'free') return r;
    }catch(e){}
    return sparkUser() ? 'spark' : 'free';
  }
  function setRoute(r){
    try{
      MCQTrialStorage.setItem(routeKey(), r);
      if(r === 'spark') MCQTrialStorage.setItem('mcq_spark_on', '1');   // 一度⚡を選んだ人は以降⚡が既定
    }catch(e){}
  }

  /* URL解決：クエスト定義優先→シート由来(urls.js)で補完 */
  var videoUrl   = (QUEST && QUEST.videoUrl)   || URLS.related || '';
  var archiveUrl = (QUEST && QUEST.archiveUrl) || URLS.archive || '';

  /* ── 教材の3分類（2026-07 新データモデル）──
     ① digest = 動画概要（短い解説）＝主教材。無ければ「準備中」と正直に出す
     ② slide/info = スライド・要点インフォグラフィック＝主教材
     ③ archives[] = 朝活の生録画（長い）＝復習用。日付付きで別枠に列挙
     旧 drive/archive 単数フィールドは後方互換で残す（他ステージがまだ使う） */
  var digestId  = URLS.digest || URLS.drive || '';       // 動画概要のDriveファイルID
  var slideId   = URLS.slide  || '';                     // スライド（PDF等）
  var notesId   = URLS.notes  || '';                     // その回のGeminiメモ（テキスト解説）
  var docsList  = URLS.docs   || [];                     // 配布資料
  var checkUrl  = URLS.check  || '';                     // 資料の理解度クイズ
  var folderUrl = URLS.folder || URLS.archive || '';     // Driveフォルダ（まとめて見る）
  // アーカイブ生録画：新 archives[] を優先。無ければ旧 archive がDriveの動画IDだった場合のみ拾う
  var archiveList = (URLS.archives && URLS.archives.length) ? URLS.archives.slice() : [];
  /* 新しい回が上。同じ日に2本ある回（前半／後半）は、並び順が運任せだと
     どちらを先に見ればいいのか分からないので、日付が同じならラベル順にする
     （前=U+524D < 後=U+5F8C なので 前半→後半 になる）。 */
  function arcLabelKey(x){ return String((x&&x.label)||'') || '￿'; }  // 無印は最後
  archiveList.sort(function(a,b){
    var d = String(b.date||'').localeCompare(String(a.date||''));
    if (d !== 0) return d;
    var la = arcLabelKey(a), lb = arcLabelKey(b);   // 前半→後半（素の比較）
    return la < lb ? -1 : la > lb ? 1 : 0;
  });
  function driveView(id){ return 'https://drive.google.com/file/d/' + id + '/view'; }
  function jpDate(d){
    var m = String(d||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? (m[1] + '年' + (+m[2]) + '月' + (+m[3]) + '日') : String(d||'');
  }

  /* ── 討伐ムービー用：エリアの舞台と共通スタイル ── */
  var AREA_SCENE = {
    A:'北の雪原。フキの葉と雪の結晶が舞う静寂の野', B:'猛吹雪の秋田の山小屋。囲炉裏の火と和太鼓',
    C:'仙台の杜。木漏れ日と浮遊する枝豆の莢',       D:'高崎のだるま工房。無数のだるまと炎の家紋',
    E:'月夜の鎌倉、古刹の屋根。光る帳簿と数字の羽根', F:'夜の銀座、ネオンの海。光の魚群と音符',
    G:'甲斐の霊峰、山頂の陣。風林火山の軍旗',       H:'福井の恐竜渓谷。地層に光る化石と星空'
  };
  var STYLE_SUFFIX = 'アニメ調セルルック、シネマティック照明、被写界深度、金色×夜紺の配色、日本のファンタジーRPG風、文字や透かしは入れない';

  /* ── メンバー（v3: トークン優先／旧ID・名前も互換） ── */
  function getMember(){
    var m = { id:'', name:'', token:'', avatarUrl:'' };
    try{
      var p = new URLSearchParams(location.search);
      if(p.get('token'))  m.token = p.get('token').trim();
      if(p.get('member')) m.id    = p.get('member').trim();
      if(p.get('name'))   m.name  = p.get('name').trim();
      m.token = m.token || MCQTrialStorage.getItem('mcq_member_token') || '';
      if(m.token) MCQTrialStorage.setItem('mcq_member_token', m.token);
      var saved = JSON.parse(MCQTrialStorage.getItem('mcq_member') || '{}');
      m.id   = m.id   || saved.id   || '';
      m.name = m.name || saved.name || '';
      m.avatarUrl = saved.avatarUrl || '';
      if(m.id || m.name) MCQTrialStorage.setItem('mcq_member', JSON.stringify({id:m.id,name:m.name,avatarUrl:m.avatarUrl}));
    }catch(e){}
    return m;
  }
  var MEMBER = getMember();

  /* ── アセットのベースパス（quests/ から見た assets/） ── */
  var ASSET_BASE = (function(){
    var self = document.querySelector('script[src*="engine.js"]');
    return self ? self.getAttribute('src').replace(/engine\.js.*$/, '') : 'assets/';
  })();

  /* ── エリア背景画像を敷く（このステージ内 bg/{AREA}.jpg → .png の順に試す） ── */
  (function setStageBg(){
    var exts = ['jpg', 'png'], i = 0;   // v19: 軽いjpgを優先（PNGは後方互換）
    function tryNext(){
      if(i >= exts.length) return;      // 無ければ既存グラデのまま
      var url = AB + "bg/" + AREA + "." + exts[i++];
      var img = new Image();
      img.onload = function(){
        document.body.style.backgroundImage =
          "linear-gradient(180deg, rgba(20,14,6,.30) 0%, rgba(20,14,6,.55) 26%, rgba(244,246,251,.0) 40%, var(--bg) 46%), "
          + "url('" + url + "')";
        document.body.style.backgroundSize = "cover, cover";
        document.body.style.backgroundPosition = "center top, center top";
        document.body.style.backgroundRepeat = "no-repeat, no-repeat";
        // v19: fixed はiOSで効かず描画も重いためやめる（サクサク化）
        document.body.style.backgroundAttachment = "scroll, scroll";
      };
      img.onerror = tryNext;
      img.src = url;
    }
    tryNext();
  })();

  /* ── 🏅 スコアHUD（上部固定：アバター/EXP/スコア/順位） ── */
  var QUEST_T0 = Date.now();      // タイム計測開始（ページを開いた瞬間）
  var QUIZ_MISS = 0;              // クイズのミス回数（1ミス=+10分ペナルティ）
  function localScore(){ try{ return Number(MCQTrialStorage.getItem('mcq_score_'+(CFG.goalId||'x')))||0; }catch(e){ return 0; } }
  function addLocalScore(pt){ try{ MCQTrialStorage.setItem('mcq_score_'+(CFG.goalId||'x'), String(localScore()+pt)); }catch(e){} }
  function buildHud(){
    if(document.getElementById('mcqScoreHud')) return;
    var me = null; try{ me = JSON.parse(MCQTrialStorage.getItem('mcq_me_cache')||'null'); }catch(e){}
    var av = (me && me.member && me.member.avatarUrl) || '';
    try{ if(!av) av = MCQTrialStorage.getItem('mcq_avatar_beta') || ''; }catch(e){}
    var exp = (me && me.member && me.member.exp) || 0;
    var d = document.createElement('div');
    d.id = 'mcqScoreHud';
    d.style.cssText = 'position:fixed;top:8px;right:10px;z-index:9997;display:flex;gap:8px;align-items:center;'
      +'background:rgba(20,14,6,.85);border:1px solid rgba(245,197,66,.5);border-radius:999px;'
      +'padding:4px 12px 4px 5px;color:#ffe9c0;font-size:.74rem;font-weight:800;backdrop-filter:blur(3px);';
    d.innerHTML =
      (av ? '<img src="'+esc(av)+'" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:2px solid #f5c542" alt="">'
          : '<span style="font-size:1.1rem;margin-left:4px">🧑</span>')
      + '<span>⭐<span id="hudExp">'+exp+'</span></span>'
      + '<span>🏆<span id="hudScore">'+localScore()+'</span>pt</span>'
      + '<span id="hudRank" style="color:#ffd54f"></span>';
    document.body.appendChild(d);
    // 本番ランキングから自分の順位・スコアを取得（token時のみ）
    if(API && MEMBER.token){
      try{
        fetch(API + '?action=ranking&goalId=' + encodeURIComponent(CFG.goalId||'β') + '&token=' + encodeURIComponent(MEMBER.token))
          .then(function(r){ return r.json(); })
          .then(function(j){
            if(j && j.ok && j.me){
              var sEl = document.getElementById('hudScore'), rEl = document.getElementById('hudRank');
              if(sEl && j.me.score) sEl.textContent = j.me.score;
              if(rEl && j.me.rank) rEl.textContent = '#' + j.me.rank + '位';
              try{ MCQTrialStorage.setItem('mcq_score_'+(CFG.goalId||'x'), String(j.me.score||0)); }catch(e){}
            }
          }).catch(function(){});
      }catch(e){}
    }
  }
  buildHud();

  /* ── いつでもトップへ戻れる固定ボタン ── */
  (function homeBtn(){
    if(document.getElementById('mcqHome')) return;
    var a = document.createElement('a');
    a.id = 'mcqHome'; a.href = '../../index.html?start=1'; a.title = 'トップへ';
    a.textContent = '🏠 トップ';
    a.style.cssText = 'position:fixed;left:10px;top:10px;z-index:9998;background:rgba(255,255,255,.92);'
      + 'color:#9c6f08;font-weight:800;font-size:.8rem;text-decoration:none;border-radius:999px;'
      + 'padding:6px 14px;box-shadow:0 2px 8px rgba(0,0,0,.25);border:1px solid rgba(184,134,11,.4);';
    document.body.appendChild(a);
  })();

  /* ── オーディオ基盤（bgm.js?v=9）を動的ロード → エリアBGM再生 ── */
  (function loadAudio(){
    if(window.MCQBgm){ MCQBgm.play(AREA, AB + 'bgm/'); return; }
    var t = document.createElement('script');
    t.src = ASSET_BASE + 'bgm.js?v=9';
    t.onload = function(){ if(window.MCQBgm) MCQBgm.play(AREA, AB + 'bgm/'); };
    document.head.appendChild(t);
  })();

  /* トークンがあれば本体GASから本人情報を取得（非同期・失敗しても続行） */
  var verifiedMemberId = "";
  function syncMe(){
    if(!API || !MEMBER.token) return;
    try{
      return fetch(API + '?action=me&token=' + encodeURIComponent(MEMBER.token))
        .then(function(r){ return r.json(); })
        .then(function(j){
          if(!j || !j.ok || !j.member) return;
          verifiedMemberId = j.member.memberId || "";
          MEMBER.id = verifiedMemberId || MEMBER.id;
          MEMBER.name = j.member.nick || MEMBER.name;
          MEMBER.avatarUrl = j.member.avatarUrl || '';
          try{
            MCQTrialStorage.setItem('mcq_member', JSON.stringify({id:MEMBER.id,name:MEMBER.name,avatarUrl:MEMBER.avatarUrl}));
            MCQTrialStorage.setItem('mcq_me_cache', JSON.stringify(j));
          }catch(e){}
        }).catch(function(){});
    }catch(e){}
  }
  var meReady = syncMe();

  /* ── DOM骨組み ── */
  var root = $('app');
  root.innerHTML =
    '<div class="app">'
    + '<div class="head"><span class="badge" id="qBadge"></span><h1 id="qName"></h1></div>'
    + '<div class="stepper">'
    /* v30: 1画面1タスクに分解した。
       以前は STEP1 に インフォグラ＋動画＋スライド が同居していて、まとめ（インフォグラ）が
       動画より上にある状態だった。順序を 動画→スライド→クイズ→まとめ獲得 に直し、
       インフォグラフィックは「読む素材」から「クリアで手に入る報酬」に格上げした。 */
    +   '<div class="dot" data-step="1" title="動画25%"></div>'
    +   '<div class="dot" data-step="2" title="スライド50%"></div>'
    +   '<div class="dot" data-step="3" title="クイズ75/100%"></div>'
    +   '<div class="dot" data-step="4" title="まとめを獲得"></div>'
    +   '<div class="dot" data-step="5" title="実践報告"></div>'
    + '</div>'
    + '<div class="stage">'
    +   '<img class="chara" id="charaImg" alt="">'
    +   '<div class="dlg" id="dlg"><div class="nameplate" id="charaName"></div><span id="dlgText"></span><span class="cursor" id="dlgCur">▼</span></div>'
    + '</div>'
    + '<div class="card"><div id="action"></div></div>'
    + '<footer><a href="town.html?a=' + AREA + '">🏘 街にもどる</a>　<a href="map.html">🗾 エリアマップ</a></footer>'
    + '</div>';

  if(!CH || !QUEST){
    $('qBadge').textContent = QID || '??';
    $('qName').textContent  = 'クエスト準備中';
    $('dlgText').textContent = 'このクエストはただいま準備中です。しばらくお待ちください。';
    $('dlgCur').style.display = 'none';
    $('action').innerHTML = '<a class="btn btn-ghost" href="town.html?a=' + AREA + '">🏘 街にもどる</a>';
    return;
  }

  var L = CH.lines;
  function memberLabel(){ return MEMBER.name || '挑戦者'; }
  document.title = QID + ' ' + QUEST.name + ' | みんなのAI実践塾';
  document.documentElement.style.setProperty('--chara', CH.color || '#f57c00');

  $('qBadge').textContent = QID;
  $('qName').textContent  = QUEST.name;

  /* v9: 必要プランバッジ（β2〜のデータにplanがある時だけ表示） */
  var PLAN_BADGE = {
    free:  { t:'🆓 無料でOK',              bg:'#e8f5e9', bd:'#66bb6a', fg:'#2e7d32' },
    pro:   { t:'💎 Google AI Pro',         bg:'#e3f2fd', bd:'#42a5f5', fg:'#1565c0' },
    ultra: { t:'⚡ Google AI Ultra',  bg:'#fff3e0', bd:'#ffa726', fg:'#e65100' },
    ws:    { t:'🏢 Workspace Business+',   bg:'#e0f2f1', bd:'#26a69a', fg:'#00695c' }
  };
  if(QUEST.plan && PLAN_BADGE[QUEST.plan]){
    var pb = PLAN_BADGE[QUEST.plan];
    var pbEl = document.createElement('span');
    pbEl.textContent = pb.t;
    pbEl.style.cssText = 'display:inline-block;margin-left:8px;font-size:.66rem;font-weight:900;'
      + 'background:' + pb.bg + ';border:1.5px solid ' + pb.bd + ';color:' + pb.fg + ';'
      + 'border-radius:999px;padding:2px 10px;vertical-align:middle;white-space:nowrap';
    var qn = $('qName'); if(qn) qn.appendChild(pbEl);
    if(ROUTES){
      var pbNote = document.createElement('span');
      pbNote.textContent = ((ROUTES.free && ROUTES.free.t) || '🆓 無料ルート') + 'あり';
      pbNote.style.cssText = pbEl.style.cssText.replace(pb.bg,'#e8f5e9').replace(pb.bd,'#66bb6a').replace(pb.fg,'#2e7d32');
      qn.appendChild(pbNote);
    }
  }
  $('charaName').innerHTML = esc(CH.name) + '<small>' + esc(CH.title) + '</small>';

  var img = $('charaImg');
  // クエスト画面はセリフ枠と並ぶので「顔アイコン（バストアップ）」で表示。
  //   全身立ち絵は縦に間延びしてバランスが悪いため、ここでは使わない。
  //   優先: CH.img（顔アイコン chara/{AREA}_icon.png）→ 無ければ絵文字。
  img.alt = CH.name;
  function toEmoji(){
    var d = document.createElement('div'); d.className = 'chara-emoji'; d.textContent = CH.emoji || '🧑‍🏫';
    if(img.parentNode) img.replaceWith(d);
  }
  // v17: キャラは常に顔アイコン（正方形バスト）表示。立ち絵はPCでバランスが悪いため使わない。
  if(CH.img){ img.classList.remove('tachie'); img.onerror = toEmoji; img.src = CH.img; }
  else { toEmoji(); }

  // v12: 演出スタイル注入＋なかよし度ゲージ（教官ごとに永続＝一緒に育つ）
  injectFxStyle();
  mountBond();
  setQuestBg();   // v13: このルーム／街の背景を薄く敷く

  /* ── セリフ ── */
  var typing = null;
  function say(text, cb){
    text = String(text || '').replace(/\{memberName\}/g, memberLabel());
    var el = $('dlgText'), cur = $('dlgCur');
    el.textContent = ''; cur.style.display = 'none';
    if(typing) clearInterval(typing);
    var i = 0;
    typing = setInterval(function(){
      i++; el.textContent = text.slice(0, i);
      if(window.MCQBgm && i % 2 === 0) MCQBgm.blip();   // ドラクエ風の喋り音
      if(i >= text.length){ clearInterval(typing); typing = null; cur.style.display = 'inline-block'; if(cb) cb(); }
    }, 10);
    $('dlg').onclick = function(){
      if(typing){ clearInterval(typing); typing = null; el.textContent = text; cur.style.display = 'inline-block'; if(cb) cb(); }
    };
  }
  function setStep(n){
    root.querySelectorAll('.stepper .dot').forEach(function(d){
      var s = Number(d.getAttribute('data-step'));
      d.classList.toggle('on', s === n); d.classList.toggle('done', s < n);
    });
  }
  function render(html){
    var action = $('action');
    action.innerHTML = '<div class="fade">' + html + '</div>';
    if(CHARS) action.parentElement.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  /* 到達済みの最大% */
  var achieved = 0;
  function bump(p){ if(p > achieved) achieved = p; }

  /* ── 報告送信（v3: quest_api優先／旧logApiUrl互換） ── */
  var STEP_OF_AREA = ('ABCDEFGH'.indexOf(AREA) + 1) || '';
  function kindOf(pct){ pct=Number(pct);
    return pct>=125 ? 'practice' : pct>=75 ? 'quiz' : pct>=50 ? 'archive' : 'video'; }

  // 戻り値: Promise<serverResult|null>（quest_api時のみ結果が返る）
  function postReport(pct, practice, evidence, kind, score){
    // ① 本体GAS quest_api（トークン必須・討伐結果が返る）
    if(API && MEMBER.token){
      var body = new URLSearchParams({
        action:'report', token: MEMBER.token, goalId: CFG.goalId || 'β',
        qid: QID, pct: String(pct), step: kind || kindOf(pct),
        note: (practice || '') + (score ? '（クイズ' + score + '）' : ''),
        evidenceUrl: evidence || '',
        miss: String(QUIZ_MISS),
        timeSec: String(Math.round((Date.now() - QUEST_T0) / 1000)),
        route: ROUTES ? currentRoute() : ''
      });
      return fetch(API, {
        method:'POST',
        headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
        body: body.toString()
      }).then(function(r){ return r.json(); }).catch(function(){
        // CORSで読めなくても送信自体は成功していることが多い
        try{
          fetch(API, { method:'POST', mode:'no-cors',
            headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
            body: body.toString() });
        }catch(e){}
        return null;
      });
    }
    // ② 旧：専用ログGAS（fire-and-forget）
    if(CFG.logApiUrl){
      var data = {
        memberId: MEMBER.id, memberName: MEMBER.name, goalId: CFG.goalId || '',
        area: AREA, step: String(STEP_OF_AREA), questId: QID, questName: QUEST.name,
        kind: kind || '', pct: String(pct), score: score || '',
        practice: practice || '', evidence: evidence || '',
        ua: (navigator && navigator.userAgent) ? navigator.userAgent.slice(0,120) : ''
      };
      var params = Object.keys(data).map(function(k){
        return encodeURIComponent(k) + '=' + encodeURIComponent(data[k]);
      }).join('&');
      try{
        fetch(CFG.logApiUrl, {
          method:'POST', mode:'no-cors',
          headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
          body: params
        });
      }catch(e){}
    }
    return Promise.resolve(null);
  }

  /* ── 📷 証拠画像の添付アップロード（v10）──
     CFG.evidenceUpload が true のステージのみ有効。
     画像を端末側で縮小(JPEG/最大1600px)→ GAS quest_api の action=uploadEvidence へ
     text/plain JSONでPOST → マス別アーカイブDriveフォルダに保存され、URLが返る。
     GAS側の対応が必要（α_GAS改修_画像添付_貼り付けコード.md 参照）。未対応でも
     失敗時はURL貼り付けに誘導するだけで壊れない。 */
  function compressImage(file){
    return new Promise(function(resolve, reject){
      var fr = new FileReader();
      fr.onerror = function(){ reject(new Error('read error')); };
      fr.onload = function(){
        var img = new Image();
        img.onerror = function(){ reject(new Error('not an image')); };
        img.onload = function(){
          var MAX = 1600;
          var w = img.width, h = img.height;
          if(w > MAX || h > MAX){
            var r = Math.min(MAX / w, MAX / h);
            w = Math.round(w * r); h = Math.round(h * r);
          }
          var cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(cv.toDataURL('image/jpeg', 0.85));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function uploadEvidence(dataUrl, filename){
    /* v28: GAS側の実装は action='saveEvidence' / パラメータ名 imageBase64。
       ここが 'uploadEvidence' / 'dataUrl' のままだったため、
       画像添付は一度も成立していなかった（サーバーが常に unknown action を返す）。
       GASに合わせて送る。data:〜 のプレフィックスはGAS側で外してくれる。 */
    var endpoint = B1_EVIDENCE_API || API;
    return fetch(endpoint, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=UTF-8'},  // preflight回避（GASはこれで応答が読める）
      body: JSON.stringify({
        action:'saveEvidence', token: MEMBER.token || '', goalId: CFG.goalId || '',
        qid: QID, memberName: MEMBER.name || '', filename: filename || 'evidence.jpg',
        imageBase64: dataUrl
      })
    }).then(function(r){ return r.json(); });
  }

  /* ── メンバー入力欄（トークンも旧IDも無い時のみ） ── */
  function memberFieldsHtml(){
    if(MEMBER.token || (MEMBER.id && MEMBER.name)) return '';
    return '<div class="member-box">'
      + '<div style="font-weight:800;font-size:.9rem">🙋 はじめに名乗ってください（初回のみ）</div>'
      + '<div style="font-size:.78rem;color:var(--muted)">マイページのリンクから入ると自動でログインされます</div>'
      + '<div class="field-label">メンバーID</div>'
      + '<input type="text" id="mId" value="' + esc(MEMBER.id) + '" placeholder="例：M0123">'
      + '<div class="field-label">ニックネーム</div>'
      + '<input type="text" id="mName" value="' + esc(MEMBER.name) + '" placeholder="例：たろう">'
      + '</div>';
  }
  function captureMember(){
    if(MEMBER.token) return true;
    var idEl = $('mId'), nameEl = $('mName');
    if(idEl)   MEMBER.id   = idEl.value.trim();
    if(nameEl) MEMBER.name = nameEl.value.trim();
    if(!MEMBER.id || !MEMBER.name){
      if(idEl && !MEMBER.id){ idEl.style.borderColor = '#ef5350'; idEl.focus(); }
      else if(nameEl){ nameEl.style.borderColor = '#ef5350'; nameEl.focus(); }
      return false;
    }
    try{ MCQTrialStorage.setItem('mcq_member', JSON.stringify(MEMBER)); }catch(e){}
    return true;
  }

  /* ── 継承ムービー生成プロンプト（v35で全面書き直し）─────────────
     塾長指示 2026-08-03:
       ・挑戦者カードの3パワーを設定していれば、それを全面に出す
       ・いまのGeminiは8秒が限界。8秒で成立する構成にする
       ・「みんなで倒した」ではなく、主と融合して型を受け継ぐ見せ方にする
     いちばん高いパワーで技のエフェクトと融合の演出が変わる＝
     自分のカードで映像が変わるので、カードを作る動機になる。 */
  var POWER_FX = {
    omoi: { icon:'💗', label:'思いやり', color:'桜色と乳白色',
            aura:'やわらかな桜の花びらと同心円の波紋が広がり、周囲のものをそっと包む',
            fuse:'二人を包む大きな光の輪ができ、輪の中で背中合わせに立った二人の輪郭がゆっくり溶け合う' },
    hira: { icon:'💡', label:'ひらめき', color:'金色と藍',
            aura:'金色の光の粒が線でつながって星座になり、空中に回路のような紋様が走る',
            fuse:'主の姿が無数の光点にほどけ、その一粒ずつが挑戦者の輪郭を内側から描き直していく' },
    gui:  { icon:'🔥', label:'ぐいぐい', color:'朱色と黒',
            aura:'朱色の炎が渦を巻き、踏み込んだ足元から火の粉の軌跡が一直線に伸びる',
            fuse:'主が炎そのものになって挑戦者の背に回り込み、二人の影がひとつの大きな影として立ち上がる' }
  };
  function battlePrompt(pct, practice, rewardName){
    var card = {};
    try{ card = JSON.parse(MCQTrialStorage.getItem('mcq_card_beta') || '{}'); }catch(e){}
    var heroName  = card.name || MEMBER.name || '挑戦者';
    var heroTitle = card.title ? '『' + card.title + '』' : '';
    var skill     = card.skillName || '学びの一撃';
    var scene     = AREA_SCENE[AREA] || '幻想的な舞台';
    var boss      = CH.name || '主';

    // 3パワー。設定があれば最大のものが映像の主役になる
    var o = Number(card.omoi), h = Number(card.hira), g = Number(card.gui);
    var hasPower = !!(card.name || card.skillName) && (o > 0 || h > 0 || g > 0);
    var key = 'hira';
    if(hasPower){ key = (o >= h && o >= g) ? 'omoi' : (h >= g ? 'hira' : 'gui'); }
    var fx = POWER_FX[key];

    var powerLine = hasPower
      ? '■ 挑戦者の3つの力（カード設定）\n'
        + '  💗 思いやり ' + (o || 0) + ' ／ 💡 ひらめき ' + (h || 0) + ' ／ 🔥 ぐいぐい ' + (g || 0) + '\n'
        + '  いちばん高いのは ' + fx.icon + ' ' + fx.label + '。技の色と融合の見え方はこの力に従う（' + fx.color + 'を基調に）。\n'
      : '■ 挑戦者の3つの力：未設定（🃏挑戦者カードを作ると、あなたの力に合わせて映像が変わります）\n';

    var deedLine = practice
      ? '  挑戦者が実際に成し遂げたこと：「' + practice + '」。この記憶が光の文様となって技に宿る。\n'
      : '';
    var giftLine = rewardName
      ? '主は消える間際に「' + rewardName + '」をそっと置いていく。'
      : '主は満ち足りた笑みだけを残す。';

    return '【継承ムービー】8秒 ／ 参照画像3枚を添付\n'
      + '  ①自分のアバター画像（🃏挑戦者カード）\n'
      + '  ②' + boss + 'の画像\n'
      + '  ③挑戦者カードそのもの（あれば）\n\n'
      + '■ テーマ：討伐ではなく「継承」\n'
      + '  ' + boss + 'は倒される敵ではない。この土地の型を守ってきた主であり、\n'
      + '  挑戦者がその型を受け継げると認めたとき、自ら光になって挑戦者に宿る。\n'
      + '  「勝った／負けた」ではなく「受け渡された」と見えること。\n\n'
      + powerLine
      + deedLine + '\n'
      + '■ 舞台：' + scene + '\n\n'
      + '■ カット割り（8秒厳守・カット数は4つまで）\n'
      + '  0.0–2.0s｜挑戦者カードが宙に浮かび、表面に光が走る。カードから挑戦者' + heroTitle + '「' + heroName + '」（参照画像①）が実体化して着地。\n'
      + '  2.0–4.0s｜正面に' + boss + '（参照画像②）。挑戦者が必殺技『' + skill + '』を構える。' + fx.aura + '。\n'
      + '  4.0–6.0s｜' + boss + 'はよけずに正面で受け、ふっと笑って両腕を開く。' + fx.fuse + '。\n'
      + '  6.0–8.0s｜融合した挑戦者が一歩前に出て立つ。胸にこのエリアの紋章が灯る。' + giftLine + '\n\n'
      + '■ 守ること\n'
      + '  ・8秒に収める。説明的な間を作らない。カメラは1カット1動作。\n'
      + '  ・血や破壊、痛みの表現は入れない。「受け継ぐ」以外の結末にしない。\n'
      + '  ・群衆や他の挑戦者は出さない。主役は' + heroName + 'と' + boss + 'の2人だけ。\n'
      + '  ・' + STYLE_SUFFIX;
  }
  function bossImgUrl(){ return CH.img || ''; }

  /* ── v11: 絆ムービー／絆イラスト（α用・CFG.bondMovie）──
     γの「討伐」ではなく、AIとの関係性がテーマ。
     チャッピーは3年前に突如現れた心の友。頼れる相談相手。
     でも頼り「切って」いないか——主役はAIではなく、対話するあなた自身。
     全体（これまでの学び）と部分（今日のひとつ）と関係性（結ぶ線）を1枚に。
     書き込んだ実践内容（practice）をそのまま作品に織り込む。 */
  function bondPrompts(practice){
    var card = {};
    try{ card = JSON.parse(MCQTrialStorage.getItem('mcq_card_beta') || '{}'); }catch(e){}
    var heroName = card.name || MEMBER.name || '挑戦者';
    var deed = (practice && practice.trim())
      ? practice.trim()
      : '今日のクエスト「' + (QUEST.name || QID) + '」で学んだこと';
    var refs = '（参照画像2枚を添付：①自分の挑戦者カード（アバター）画像 ②' + (CH.name || '先生') + 'の画像）';
    var movie = '【絆ムービー】（8秒）' + refs + '\n\n'
      + '夕方のAIセミナールーム。窓の外に街の灯りがともりはじめる。\n'
      + '挑戦者「' + heroName + '」（参照画像①準拠）が、' + (CH.title || '') + 'の' + (CH.name || '先生') + '（参照画像②準拠）と机をはさんで向かい合い、今日の実践を報告している——「' + deed + '」。\n'
      + '言葉が淡い金色の光の粒になって二人の間を行き交い、挑戦者のノートに小さな星として積もっていく（これまでの学び＝全体の中に、今日のひとつ＝部分が加わる）。\n'
      + (CH.name || '先生') + 'は答えを差し出すのではなく、嬉しそうに耳を立てて聞き、最後にそっと前足を挙げる。挑戦者は自分の足で立ち上がり、扉へ歩き出す。' + (CH.name || '先生') + 'は窓辺で見送り、しっぽを振る。\n'
      + 'テーマ：AIに頼り切るのではなく、対話を通じて自分で考え、自分で歩く「ほどよい距離の友情」。主役はAIではなく人間。\n'
      + '水彩絵本調のアニメーション、あたたかい光、やさしく静かな余韻。文字・ロゴ・実在ブランドは描かない。';
    var image = '【絆イラスト】（1枚）' + refs + '\n\n'
      + '夕暮れのAIセミナールームで、挑戦者「' + heroName + '」（参照画像①準拠）と' + (CH.name || '先生') + '（参照画像②準拠）が机をはさんで語り合っている一場面。\n'
      + '机には今日の実践「' + deed + '」を書いたノートが開かれ、ページから小さな金色の光が立ちのぼる。\n'
      + '二人のまわりには、これまでの学びが星座のように浮かび（全体）、今日の学びがその中でひときわ輝き（部分）、挑戦者と' + (CH.name || '先生') + 'を結ぶやわらかな光の線（関係性）が描かれる。\n'
      + '構図の主役は' + (CH.name || '先生') + 'ではなく挑戦者。' + (CH.name || '先生') + 'は半歩引いた聞き役として描く。\n'
      + '水彩絵本調、あたたかいパステルカラー、やさしい表情。文字・ロゴ・実在ブランドは描かない。';
    return { movie: movie, image: image };
  }

  /* ── v12: クイズ演出（大げさな正解／教官の表情リアクション／なかよし度＝一緒に育つ）──
     ・正解：画面バナー「せいかい！」＋紙吹雪＋教官がぴょんと跳ねて笑顔（😊😆🤩）＋連続コンボ
     ・不正解：画面がゆれ、教官がしょんぼり（😢）
     ・なかよし度：教官（マス）ごとにlocalStorageで永続。正解で伸び、間違うと少し減る。
       満タンで「親友！」。次回訪れても引き継がれる＝教官と一緒に育つ感。
     ・表情の画像差分：characters.js に faces:{happy:'chara/A_happy.png', sad:'…'} を足せば
       自動で顔が差し替わる（無ければ絵文字リアクション＋アニメで表現）。 */
  var FX_COMBO = 0;
  function injectFxStyle(){
    if(document.getElementById('mcqFxStyle')) return;
    var s = document.createElement('style'); s.id = 'mcqFxStyle';
    s.textContent =
      '@keyframes fxBounce{0%{transform:scale(1)}28%{transform:scale(1.2) translateY(-10px)}52%{transform:scale(.94) translateY(0)}72%{transform:scale(1.08)}100%{transform:scale(1)}}'
    + '@keyframes fxSad{0%{transform:rotate(0)}25%{transform:rotate(-7deg) translateY(3px)}55%{transform:rotate(5deg)}100%{transform:rotate(0)}}'
    + '.chara.fx-happy,.chara-emoji.fx-happy{animation:fxBounce .7s;box-shadow:0 0 0 4px rgba(255,213,79,.75),0 0 26px rgba(255,170,60,.8)!important}'
    + '.chara.fx-sad,.chara-emoji.fx-sad{animation:fxSad .6s;filter:grayscale(.45) brightness(.92)}'
    + '.stage{position:relative}'
    + '.fx-face-badge{position:absolute;left:58px;top:-10px;font-size:34px;z-index:6;pointer-events:none;animation:fxPop 1.1s ease-out;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}'
    + '@keyframes fxPop{0%{transform:scale(.2) translateY(10px);opacity:0}25%{transform:scale(1.35) translateY(-10px);opacity:1}70%{opacity:1}100%{transform:scale(1) translateY(-26px);opacity:0}}'
    + '.fx-banner{position:fixed;left:50%;top:32%;transform:translate(-50%,-50%) scale(.5);z-index:99999;text-align:center;pointer-events:none;opacity:0;animation:fxBIn .28s cubic-bezier(.2,1.4,.5,1) forwards}'
    + '.fx-banner.out{animation:fxBOut .4s forwards}'
    + '.fx-banner-main{font-weight:900;font-size:clamp(2.2rem,10vw,3.4rem);color:#fff;-webkit-text-stroke:2.5px #2e9e4f;text-shadow:0 5px 0 rgba(0,0,0,.18),0 8px 20px rgba(0,0,0,.3)}'
    + '.fx-banner.bad .fx-banner-main{-webkit-text-stroke:2.5px #d84343}'
    + '.fx-banner-sub{display:inline-block;margin-top:6px;font-weight:900;font-size:1rem;color:#fff;background:rgba(0,0,0,.32);border-radius:999px;padding:3px 16px}'
    + '@keyframes fxBIn{to{opacity:1;transform:translate(-50%,-50%) scale(1)}}'
    + '@keyframes fxBOut{to{opacity:0;transform:translate(-50%,-50%) scale(1.35)}}'
    + '.fx-confetti{position:fixed;inset:0;pointer-events:none;z-index:99998;overflow:hidden}'
    + '.fx-confetti span{position:absolute;top:-32px;will-change:transform;animation:fxFall 1.7s linear forwards}'
    + '@keyframes fxFall{to{transform:translateY(112vh) rotate(400deg);opacity:.15}}'
    + '.fx-shake{animation:fxShake .5s}'
    + '@keyframes fxShake{0%,100%{transform:translateX(0)}15%{transform:translateX(-9px)}30%{transform:translateX(9px)}45%{transform:translateX(-6px)}60%{transform:translateX(6px)}80%{transform:translateX(-3px)}}'
    + '.choice.correct{border-color:#66bb6a!important;background:#e8f5e9!important;animation:fxCorrect .6s}'
    + '@keyframes fxCorrect{0%{box-shadow:0 0 0 0 rgba(102,187,106,.75)}100%{box-shadow:0 0 0 16px rgba(102,187,106,0)}}'
    + '.choice.correct .mark{color:#2e7d32;font-weight:900;font-size:1.5rem}'
    + '.choice.wrong{border-color:#ef5350!important;background:#ffebee!important}'
    + '.choice.wrong .mark{color:#c62828;font-weight:900;font-size:1.3rem}'
    + '.fx-bond{margin:8px 2px 0}'
    + '.fx-bond-bar{height:9px;border-radius:99px;background:rgba(0,0,0,.13);overflow:hidden}'
    + '.fx-bond-fill{height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#ffd54f,#ff8a65);transition:width .7s cubic-bezier(.2,1,.4,1)}'
    + '.fx-bond-label{font-size:.68rem;font-weight:800;color:var(--chara,#f57c00);margin-top:3px;display:block}'
    + '.fx-bond.full .fx-bond-fill{background:linear-gradient(90deg,#ffd54f,#ff5e8a);box-shadow:0 0 10px rgba(255,138,101,.8)}'
    // v14: 横に広い画面では立ち絵（全身透過）を大きめに＝背景となじませる。狭い画面は角丸アイコン。
    + '@media(min-width:721px) and (min-height:601px){.chara.tachie{width:168px!important;max-height:272px!important}}'
    + '@media(min-width:1000px) and (min-height:601px){.chara.tachie{width:196px!important;max-height:320px!important}}'
    // v19: スマホは「進む」ボタンを画面下（親指ゾーン）に貼り付け＝スクロールせず次へ行ける
    + '@media(max-width:720px){#action .btn-primary{position:sticky;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:30;box-shadow:0 6px 18px rgba(0,0,0,.35)}}'
    // v20: 結果画面ではキャラを大きく見せる（ゲームの楽しさ演出）
    + '.chara.hero{width:132px!important;height:132px!important;max-height:none!important}'
    + '.chara-emoji.hero{font-size:72px!important}';
    document.head.appendChild(s);
  }
  function charaEl(){ return document.getElementById('charaImg') || document.querySelector('.chara-emoji'); }
  /* v20: クイズ中はキャラ・セリフ枠を隠して問題文を主役にする／結果画面ではキャラを大きく */
  function showStage(on){ var st = document.querySelector('.stage'); if(st) st.style.display = on ? '' : 'none'; }
  function stageHero(on){ var el = charaEl(); if(el) el.classList.toggle('hero', !!on); }
  function charaReact(kind){
    var el = charaEl(); if(!el) return;
    el.classList.remove('fx-happy','fx-sad'); void el.offsetWidth;
    el.classList.add(kind === 'happy' ? 'fx-happy' : 'fx-sad');
    // 表情の画像差分があれば一時的に差し替え（無ければ絵文字リアクションのみ）
    var img = document.getElementById('charaImg');
    if(img && CH.faces && CH.faces[kind]){
      var base = CH.img; img.src = CH.faces[kind];
      setTimeout(function(){ img.src = base; }, 1400);
    }
    var badge = document.createElement('div'); badge.className = 'fx-face-badge';
    badge.textContent = kind === 'happy'
      ? (FX_COMBO >= 3 ? '🤩' : (FX_COMBO >= 2 ? '😆' : '😊'))
      : '😢';
    var stage = el.closest('.stage') || el.parentNode;
    if(stage){ stage.appendChild(badge); setTimeout(function(){ badge.remove(); }, 1200); }
  }
  function fxBanner(main, sub, good){
    var o = document.createElement('div'); o.className = 'fx-banner ' + (good ? 'good' : 'bad');
    o.innerHTML = '<div class="fx-banner-main">' + main + '</div>' + (sub ? '<div class="fx-banner-sub">' + sub + '</div>' : '');
    document.body.appendChild(o);
    setTimeout(function(){ o.classList.add('out'); }, 850);
    setTimeout(function(){ o.remove(); }, 1300);
  }
  function fxConfetti(){
    var wrap = document.createElement('div'); wrap.className = 'fx-confetti';
    var em = ['🎉','✨','⭐','💛','🐾','🎊','💫'];
    for(var i=0;i<24;i++){
      var p = document.createElement('span'); p.textContent = em[i % em.length];
      p.style.left = (Math.random()*100) + '%';
      p.style.animationDelay = (Math.random()*0.35) + 's';
      p.style.fontSize = (14 + Math.random()*18) + 'px';
      wrap.appendChild(p);
    }
    document.body.appendChild(wrap);
    setTimeout(function(){ wrap.remove(); }, 2000);
  }
  function bondKey(){ return 'mcq_bond_' + (CFG.goalId || 'x') + '_' + AREA; }
  function getBond(){ try{ var v = parseInt(MCQTrialStorage.getItem(bondKey())||'0',10); return isNaN(v)?0:Math.max(0,Math.min(100,v)); }catch(e){ return 0; } }
  function setBond(v){ v = Math.max(0,Math.min(100,v)); try{ MCQTrialStorage.setItem(bondKey(), String(v)); }catch(e){} renderBond(); return v; }
  function renderBond(){
    var box = document.getElementById('fxBond'); if(!box) return;
    var v = getBond();
    box.classList.toggle('full', v >= 100);
    box.querySelector('.fx-bond-fill').style.width = v + '%';
    box.querySelector('.fx-bond-label').textContent =
      (v >= 100 ? '💛 ' + (CH.name||'先生') + 'と親友になった！' : '💛 ' + (CH.name||'先生') + 'となかよし度 ' + v);
  }
  function mountBond(){
    var stp = document.querySelector('.stepper');
    if(!stp || document.getElementById('fxBond')) { renderBond(); return; }
    var b = document.createElement('div'); b.className = 'fx-bond'; b.id = 'fxBond';
    b.innerHTML = '<div class="fx-bond-bar"><div class="fx-bond-fill"></div></div><span class="fx-bond-label"></span>';
    stp.parentNode.insertBefore(b, stp.nextSibling);
    renderBond();
  }
  function fxCorrect(){
    FX_COMBO++;
    charaReact('happy');
    var sub = FX_COMBO >= 2 ? (FX_COMBO + 'れんぞく正解！') : 'いいね、その調子！';
    fxBanner('せいかい！', sub, true);
    fxConfetti();
    setBond(getBond() + (FX_COMBO >= 3 ? 9 : 6));
    if(window.MCQBgm){ MCQBgm.se('ok'); if(FX_COMBO >= 3) setTimeout(function(){ MCQBgm.se('fanfare'); }, 120); }
  }
  function fxWrong(){
    FX_COMBO = 0;
    charaReact('sad');
    fxBanner('おしい！', 'もういちど かんがえよう', false);
    setBond(Math.max(0, getBond() - 3));
    var app = document.querySelector('.app');
    if(app){ app.classList.add('fx-shake'); setTimeout(function(){ app.classList.remove('fx-shake'); }, 520); }
    if(window.MCQBgm) MCQBgm.se('ng');
  }

  /* v13: クエスト画面本体にも、そのルーム／街の背景を薄く敷く（可読性のため暗めのオーバーレイ）。
     bg/{AREA}.jpg → 無ければ .png を試し、どちらも無ければ単色のまま。 */
  function setQuestBg(){
    var exts = ['jpg', 'png'], i = 0;
    function tryNext(){
      if(i >= exts.length) return;              // 背景画像が無いステージはそのまま
      var url = 'bg/' + AREA + '.' + exts[i++];
      var im = new Image();
      im.onload = function(){
        // SOFT（α等やさしい世界観）は絵本の背景を活かして明るめ。上だけ少し濃く＝ヘッダー白文字の可読性を確保。
        var ov = SOFT
          ? "rgba(20,16,30,.58) 0%, rgba(20,16,30,.34) 34%, rgba(20,16,30,.30) 100%"
          : "rgba(15,12,26,.84), rgba(15,12,26,.92)";
        document.body.style.backgroundImage =
          "linear-gradient(" + ov + "), url('" + url + "')";
        document.body.style.backgroundSize = 'cover';
        document.body.style.backgroundPosition = 'center';
        // v19: fixed はiOSで効かず描画も重いためやめる（サクサク化）
        document.body.style.backgroundAttachment = 'scroll';
        document.body.style.backgroundRepeat = 'no-repeat';
      };
      im.onerror = tryNext;
      im.src = url;
    }
    tryNext();
  }

  /* v14: 画面の横幅でキャラの見せ方を変える（スマホ対応）。
     ・広い画面（≥721px）：全身の立ち絵（透過png）を大きめに＝背景となじむ
     ・狭い画面（スマホ）：正方形の顔アイコンでコンパクトに
     立ち絵が無ければアイコン、アイコンも無ければ絵文字にフォールバック。 */
  function applyCharaResponsive(){
    var img = document.getElementById('charaImg');
    if(!img){ return; }               // すでに絵文字に置換済み
    if(!CH || !CH.img){ toEmoji(); return; }
    img.onerror = function(){
      // 立ち絵の読み込み失敗→アイコン、アイコンも失敗→絵文字
      if(CH.tachie && img.getAttribute('data-cur') === CH.tachie && CH.img){
        img.classList.remove('tachie'); img.setAttribute('data-cur', CH.img); img.src = CH.img;
      } else { toEmoji(); }
    };
    var wide = window.matchMedia('(min-width:721px) and (min-height:601px)').matches;
    var useTachie = wide && !!CH.tachie;
    var want = useTachie ? CH.tachie : CH.img;
    img.classList.toggle('tachie', useTachie);
    if(img.getAttribute('data-cur') !== want){ img.setAttribute('data-cur', want); img.src = want; }
  }

  /* ───────── シーン ───────── */

  /* v9: ルート選択チップ（⚡上位プラン / 🆓無料）。routes を持つマスだけ表示 */
  function routeHtml(){
    if(!ROUTES) return '';
    var cur = currentRoute();
    function chip(key, o){
      var on = (cur === key), spark = (key === 'spark');
      return '<div class="rchip" data-r="' + key + '" style="flex:1;min-width:140px;cursor:pointer;border-radius:12px;padding:9px 11px;'
        + 'border:2px solid ' + (on ? (spark ? '#ffa726' : '#66bb6a') : 'rgba(128,128,128,.35)') + ';'
        + 'background:' + (on ? (spark ? '#fff3e0' : '#e8f5e9') : 'rgba(128,128,128,.06)') + ';opacity:' + (on ? '1' : '.8') + '">'
        + '<b style="font-size:.85rem">' + esc(o.t || (spark ? '⚡ 上位プランのルート' : '🆓 無料ルート')) + (on ? ' ✔' : '') + '</b>'
        + '<div style="font-size:.72rem;color:var(--muted);margin-top:2px;line-height:1.5">' + esc(o.d || '') + '</div></div>';
    }
    return '<div style="margin-bottom:10px">'
      + '<div style="font-weight:900;font-size:.8rem;margin-bottom:5px">🛣 進め方を選ぼう（あとから変更OK・どちらでも100%になれる）</div>'
      + '<div id="routeBox" style="display:flex;gap:8px;flex-wrap:wrap">'
      + chip('free',  ROUTES.free  || {})
      + chip('spark', ROUTES.spark || {})
      + '</div></div>';
  }
  function wireRoute(rerender){
    var box = $('routeBox'); if(!box) return;
    box.querySelectorAll('.rchip').forEach(function(c){
      c.onclick = function(){ setRoute(c.getAttribute('data-r')); if(window.MCQBgm) MCQBgm.se('ok'); rerender(); };
    });
  }

  // 登場（＋2つの入口：順にやる or 実践から報告）
  function sceneIntro(){
    if(IS_GOOGLE64_B_AREA){
      setStep(1);
      say('目的を決め、AIに任せ、人が確かめよう。');
      render('<h2>' + esc(QUEST.name) + '</h2><p>' + esc(PRACTICE.goal) + '</p>'
        + '<button class="btn btn-primary" id="bVideo">🎬 動画で学ぶ</button>'
        + '<button class="btn btn-ghost" id="bLearn">演習へ</button>');
      $('bVideo').onclick = sceneVideo;
      $('bLearn').onclick = scenePractice;
      return;
    }

    setStep(1);
    say(scriptLine(CHARS, 'intro', L.intro));
    var op = CH.openingVideo
      ? '<a class="btn btn-ghost" href="' + esc(CH.openingVideo) + '" target="_blank" rel="noopener">🎬 サイドストーリー（見なくてもOK）</a>' : '';
    render(routeHtml()
      + '<div id="senpai"></div>'
      + '<button class="btn btn-primary" id="go">📖 順番に学ぶ（動画から）</button>'
      + '<button class="btn btn-ghost" id="skip">⚡ もう実践した → 報告だけする</button>'
      + op);
    wireRoute(sceneIntro);
    $('go').onclick = sceneVideo;
    $('skip').onclick = function(){ sceneReport(true); };
    loadSenpai();
  }

  /* 🎖 先輩コメント（このマスを100%以上で報告した人の実践） */
  var senpaiCache = null;
  function loadSenpai(){
    var box = $('senpai');
    if(!box || !API) return;
    function draw(list){
      if(!list || !list.length) return;
      var h = '<div style="background:#fdf9ef;border:1.5px solid #e8d9b0;border-radius:12px;padding:10px 13px;margin-bottom:12px">'
        + '<div style="font-weight:900;font-size:.82rem;color:#9c6f08;margin-bottom:6px">🎖 このクエストの先輩たち</div>';
      list.forEach(function(c){
        h += '<div style="font-size:.82rem;margin-top:4px;line-height:1.6">'
          + '<span class="pct pct-' + (c.pct>=200?'200':c.pct>=150?'150':c.pct>=125?'125':'100') + '">' + c.pct + '%</span> '
          + (c.route === 'spark' ? '<span title="上位プランのルートで達成">⚡</span> ' : '')
          + '<b>' + esc(c.nick) + '</b>' + (c.date ? '<small style="color:var(--muted)">（' + esc(c.date) + '）</small>' : '')
          + '<br><span style="color:#5a5245">「' + esc(c.note) + '」</span></div>';
      });
      h += '</div>';
      var el = $('senpai'); if(el) el.innerHTML = h;
    }
    if(senpaiCache){ draw(senpaiCache); return; }
    try{
      fetch(API + '?action=comments&goalId=' + encodeURIComponent(CFG.goalId||'β') + '&qid=' + QID)
        .then(function(r){ return r.json(); })
        .then(function(j){ if(j && j.ok){ senpaiCache = j.comments || []; draw(senpaiCache); } })
        .catch(function(){});
    }catch(e){}
  }

  // STEP1 動画 25%
  //   優先順位：①ステージ内 video/{QID}.mp4 をページ内再生
  //             ②本番サーバー(re-gi.jp)の同mp4（テスト環境用フォールバック）
  //             ③アーカイブ動画へ直リンク（動画に直で行ける）
  //             ④最後の手段：資料ページ（ラベルで明示）
  //   ※「動画を押したら資料ページが開いて迷う」問題への対策。
  //     mp4が再生できる時は外部ボタンを一切出さない。
  var REMOTE_VIDEO_BASE = (function(){
    try{
      if(location.hostname === 're-gi.jp') return '';   // 本番上ではローカル=本番
      var m = location.pathname.match(/\/stages\/([^\/]+)\//);
      return m ? 'https://re-gi.jp/mcq-site/stages/' + m[1] + '/video/' : '';
    }catch(e){ return ''; }
  })();
  /* スライドPDF・インフォグラ画像も動画と同じ考え方。
     実体は重いので本番サーバーにだけ置き、テストサイト（GitHub Pages）からは本番を見る。 */
  var REMOTE_STAGE_BASE = (function(){
    try{
      if(location.hostname === 're-gi.jp') return '';
      var m = location.pathname.match(/\/stages\/([^\/]+)\//);
      return m ? 'https://re-gi.jp/mcq-site/stages/' + m[1] + '/' : '';
    }catch(e){ return ''; }
  })();
  var REMOTE_SLIDE_BASE = REMOTE_STAGE_BASE ? (REMOTE_STAGE_BASE + 'slide/') : '';
  /* ── スライドHTML（v30でsceneVideoから独立）────────────────
     slide は2通りの書き方を受ける。
       ・DriveファイルID（従来）      → Driveの /preview で埋め込む
       ・PDFのパス/URL（.pdf で終わる）→ そのまま埋め込む（ブラウザ内蔵ビューワー）
     Gemini Notebook から取り出したPDFは自前サーバーに置くので後者。
     相対パスは本番の同じパスへフォールバックする（PDFは重くGitHubに置けないため）。 */
  function slideHtml(){
    if(!slideId) return '';
    var isPdf = /\.pdf(\?.*)?$/i.test(slideId);
    if(URLS.trial && !isPdf) return '';
    var src = URLS.trial ? slideId : !isPdf ? ('https://drive.google.com/file/d/' + slideId + '/preview')
      : /^https?:/i.test(slideId) ? slideId
      : (REMOTE_SLIDE_BASE ? REMOTE_SLIDE_BASE + slideId.replace(/^slide\//, '') : slideId);
    var open = isPdf ? src : driveView(slideId);
    return '<div style="margin:0 0 4px">'
      + '<div style="font-size:.82rem;color:var(--muted);margin-bottom:6px;line-height:1.7">'
      +   (SOFT ? '📑 <b>スライド</b>（この回のポイント。めくって見てね）'
                : '📑 <b>スライド資料</b>（この回の要点。ページ送りできます）') + '</div>'
      + '<iframe id="qSlide" src="' + esc(src) + '" loading="lazy" '
      +   'allow="fullscreen" allowfullscreen title="スライド資料" '
      +   'style="width:100%;aspect-ratio:4/3;height:auto;min-height:280px;max-height:72vh;'
      +   'border:1px solid rgba(255,255,255,.18);border-radius:12px;background:#fff;display:block"></iframe>'
      + '<a class="btn btn-ghost" href="' + esc(open) + '" target="_blank" rel="noopener" style="margin-top:6px">'
      +   (SOFT && !URLS.trial ? '🔍 大きい画面で見る' : '🔍 スライドを別タブで大きく見る') + '</a>'
      + '</div>';
  }

  /* ── 🏆 まとめカード（インフォグラフィック）＝クリアで手に入る報酬 ──
     v30より前は sceneVideo の先頭に出していた。動画を見る前にまとめが見えていて
     順序が逆だったのと、1画面に3つ並んで「1つずつ進む」感が無かったため移した。 */
  var LOOT_KEY = 'mcq_loot_' + (CFG.goalId || 'x');
  function infoId(){ return URLS.info || ''; }
  /* info は2通りの書き方を受ける（slide と同じ考え方）。
       ・DriveファイルID                → Driveのサムネイル/プレビュー
       ・画像のパス/URL（.png .jpg …）  → そのまま表示
     Gemini編は個別ノートから取り出したPNGを自前サーバーに置くので後者。
     相対パスはテストサイトからでも見えるよう本番の同じパスへ寄せる。 */
  function isImgPath(v){ return /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(v); }
  function infoSrc(v, w){
    if(!isImgPath(v)) return 'https://drive.google.com/thumbnail?id=' + v + '&sz=w' + (w || 1600);
    if(/^https?:/i.test(v)) return v;
    return REMOTE_STAGE_BASE ? REMOTE_STAGE_BASE + v : v;
  }
  function infoOpen(v){ return isImgPath(v) ? infoSrc(v) : driveView(v); }
  function getLoot(){ try{ return JSON.parse(MCQTrialStorage.getItem(LOOT_KEY) || '[]') || []; }catch(e){ return []; } }
  function addLoot(qid){
    var a = getLoot();
    if(a.indexOf(qid) < 0){ a.push(qid); try{ MCQTrialStorage.setItem(LOOT_KEY, JSON.stringify(a)); }catch(e){} return true; }
    return false;
  }

  function sceneVideo(){
    setStep(1);
    showStage(true); stageHero(false);
    say(L.video);
    if(URLS.trial && URLS.trial.mediaStatus){
      render('<p class="trial-media-status">動画：' + esc(URLS.trial.mediaStatus) + '</p>'
        + '<button class="btn btn-primary" id="watched">解説・クイズへ</button>');
      $('watched').onclick = function(){ bump(25); sceneSlide(); };
      return;
    }
    // mp4も動画概要も無い時の外部ボタン。
    //   ※ 以前はここでアーカイブ生録画（30〜60分・1GB級）へ飛ばしていたため
    //     「動画を押すといきなり長い録画が始まって分かりにくい」状態だった。
    //     生録画は STEP2 の「📼 この回の録画」に隔離し、ここには出さない。
    var extHtml = videoUrl
      ? '<a class="btn btn-blue" href="' + esc(videoUrl) + '" target="_blank" rel="noopener">🔎 Gemini Notebookで解説を見る</a>'
      : '<button class="btn btn-blue" disabled>▶ 動画概要（準備中）</button>';
    if(!digestId && !videoUrl && archiveList.length){
      extHtml += '<div style="font-size:.8rem;color:var(--muted);margin-top:6px;line-height:1.7">'
        + 'このマスの動画概要はまだ準備中です。次の画面の <b>📼 この回の録画</b>（朝活のライブ）で学べます。</div>';
    }
    /* v30: この画面は動画だけ。スライドは次の画面（sceneSlide）、
       インフォグラフィックは最後の報酬（sceneLoot）に移した。 */
    render(
      '<video id="qVideo" controls playsinline preload="metadata" '
      +   'style="display:none;width:100%;aspect-ratio:16/9;max-height:62vh;height:auto;border-radius:12px;background:#000;margin-bottom:4px"></video>'
      + '<div id="extWrap">' + (URLS.trial ? '' : extHtml) + '</div>'
      + '<button class="btn btn-primary" id="watched">見た！ <span class="pct pct-25">25%</span> → '
      +   (slideId ? 'スライドへ' : '次へ') + '</button>');
    $('watched').onclick = function(){ bump(25); sceneSlide(); };

    // mp4があれば埋め込み再生に切り替え（外部ボタンは隠して迷いをなくす）
    var v = $('qVideo');
    var triedRemote = false;
    v.addEventListener('loadedmetadata', function(){
      v.style.display = 'block';
      var w = $('extWrap'); if(w) w.style.display = 'none';
      if(window.MCQTrack) MCQTrack('video_inline', (CFG.goalId||'?') + ':' + QID);
    });
    v.addEventListener('error', function(){
      if(URLS.trial){
        if(!v.isConnected) return;
        v.remove();
        var message = $('extWrap');
        message.style.display = '';
        message.setAttribute('role', 'status');
        message.textContent = '動画を読み込めませんでした。再読み込みするか、スライド・解説へ進んでください。';
        return;
      }
      if(!triedRemote && (REMOTE_VIDEO_BASE || URLS.mp4)){
        triedRemote = true;
        // urls.js の mp4 が他ステージ相対（../google64/…）なら本番サーバーの同パスへ
        v.src = URLS.mp4
          ? 'https://re-gi.jp/mcq-site/stages/' + String(URLS.mp4).replace(/^(\.\.\/)+/, '')
          : REMOTE_VIDEO_BASE + QID + '.mp4';
        return;
      }
      // mp4がどこにも無い → Google Driveの動画をページ内に埋め込む
      //（資料ページから取得済みの動画。リンク共有=全員閲覧可を確認済み）
      var driveId = digestId;
      if(driveId){
        var ifr = document.createElement('iframe');
        ifr.src = 'https://drive.google.com/file/d/' + driveId + '/preview';
        ifr.setAttribute('allow', 'autoplay; fullscreen');
        ifr.setAttribute('allowfullscreen', '');
        ifr.style.cssText = 'width:100%;aspect-ratio:16/9;height:auto;min-height:220px;border:none;border-radius:12px;background:#000;margin-bottom:4px;display:block';
        v.replaceWith(ifr);
        var w2 = $('extWrap'); if(w2) w2.style.display = 'none';
        if(window.MCQTrack) MCQTrack('video_drive', (CFG.goalId||'?') + ':' + QID);
        return;
      }
      v.remove();   // Drive動画も無ければ外部ボタン（アーカイブ）のまま
    });
    // 動画再生中はBGM・喋り音を止める（音が重なってうるさいのを防ぐ）
    v.addEventListener('play', function(){
      if(window.MCQBgm) MCQBgm.duck();
      if(typing){ clearInterval(typing); typing = null; }   // 喋りアニメも止める
      if(window.MCQTrack) MCQTrack('video_play', (CFG.goalId||'?') + ':' + QID);
    });
    v.addEventListener('pause', function(){ if(window.MCQBgm) MCQBgm.unduck(); });   // 元に戻す
    v.addEventListener('ended', function(){ if(window.MCQBgm){ MCQBgm.unduck(); MCQBgm.se('ok'); } bump(25); });
    v.src = URLS.mp4 || ('video/' + QID + '.mp4');
  }

  // STEP2 アーカイブ 50%
  /* ── STEP2 スライド（v30）──
     動画の次はスライドだけを1画面で。配布資料・元ノートは
     「もっと深掘りしたい人向け」として、スライドの下にたたんで置く。 */
  function sceneSlide(){
    setStep(2);
    /* 口調はキャラごとに違う（チャッピーの「ワン」を全員に喋らせない）。
       characters.js に slide 用のセリフがあればそれを最優先で使う。 */
    say(slideId
      ? (L.slide || (SOFT ? 'つぎはスライド！ 動画の要点がまとまっています。'
                          : '次はスライドだ。動画の要点がここにまとまっている。'))
      : (L.archive || '次は復習教材だ。手を動かすイメージを固めよ。'));
    /* 教材を種別ごとに“見えるように”並べる。
       以前は archive フォルダ1本を「スライド・テキストが入っています」と案内していたが、
       実際に入っているのは朝活の生録画とメモで、スライドは無かった。表記を実物に合わせる。 */
    var h = '';

    // 📝 テキスト解説（その回のGeminiメモ）＝いちばん手軽に復習できる
    if(notesId){
      h += '<a class="btn btn-blue" href="https://docs.google.com/document/d/' + esc(notesId) + '/edit" '
        +   'target="_blank" rel="noopener">📝 テキスト解説を読む（この回のメモ）</a>';
    }

    // 📎 配布資料・関連ドキュメント
    if(docsList.length){
      h += '<div style="font-size:.82rem;color:var(--muted);margin:10px 0 6px;line-height:1.7">📎 この回の配布資料</div>';
      docsList.forEach(function(d){
        if(!d || !d.id) return;
        h += '<a class="btn btn-ghost" href="' + driveView(d.id) + '" target="_blank" rel="noopener" '
          +   'style="text-align:left">📎 ' + esc(d.t || '資料') + '</a>';
      });
    }

    /* 📼 朝活の録画。以前は下の <details>（閉じた状態）の中に入れていたが、
       見出しが「もっと深掘りしたい人へ」だったこともあり、毎朝撮っているのに
       ほとんど開かれていなかった。折りたたみの外に出して、最初から見える所に置く。
       他の深掘り素材（配布資料・元ノート）は今までどおり折りたたみの中。 */
    var arc = '';
    if(archiveList.length){
      arc = '<div style="font-size:.82rem;color:var(--muted);margin:14px 0 6px;line-height:1.7">'
          + '📼 <b>この回の録画</b>（朝活のライブ・30〜60分。話の流れごと見たい人はこちら）</div>';
      archiveList.forEach(function(a){
        if(!a || !a.id) return;
        arc += '<a class="btn btn-ghost" href="' + driveView(a.id) + '" target="_blank" rel="noopener">'
          + '📼 ' + esc(jpDate(a.date)) + 'の回' + (a.label ? '（' + esc(a.label) + '）' : '') + '</a>';
      });
    }

    // 🎯 Gemini Notebook の理解度クイズ（今まで urls.js に入っていたのに画面に出ていなかった）
    if(checkUrl){
      h += '<a class="btn btn-ghost" href="' + esc(checkUrl) + '" target="_blank" rel="noopener">'
        + '🎯 Gemini Notebookの理解度クイズで腕試し</a>';
    }

    // 🔎 このマスの Gemini Notebook（元素材。追加で質問できる）
    if(videoUrl){
      h += '<a class="btn btn-ghost" href="' + esc(videoUrl) + '" target="_blank" rel="noopener">'
        + '🔎 Gemini Notebookで追加質問する（元の資料）</a>';
    }

    // 📁 まとめて開く（Driveフォルダ／講座アーカイブページ）
    if(folderUrl){
      var isDrive = /drive\.google\.com/.test(folderUrl);
      h += '<a class="btn btn-ghost" href="' + esc(folderUrl) + '" target="_blank" rel="noopener">'
        + (isDrive ? '📁 Driveフォルダをまとめて開く' : '📚 アーカイブ・資料のページを開く') + '</a>';
    }

    /* 深掘り素材はスライドの下。中身が無い日は見出しごと出さない
       （「準備中」ボタンだけが残ると、やることが無いのに詰まったように見える） */
    var deep = h
      ? '<details style="margin-top:14px">'
        + '<summary style="cursor:pointer;font-size:.84rem;color:var(--muted);padding:8px 0">'
        +   '📚 もっと深掘りしたい人へ（配布資料・元ノート）</summary>'
        + '<div style="margin-top:8px">' + h + '</div></details>'
      : '';

    var summary = URLS.summaryPage
      ? '<a class="btn btn-blue" href="' + esc(URLS.summaryPage) + '">'
        + '🎬 朝活の要点と切り抜き動画を見る</a>'
      : '';
    var sl = URLS.trial && URLS.trial.mediaStatus
      ? '<p class="trial-media-status">スライド：' + esc(URLS.trial.mediaStatus) + '</p>'
      : slideHtml();
    render((sl || '<button class="btn btn-blue" disabled>📑 スライド（準備中）</button>')
      + summary
      + arc
      + deep
      + claudeStudyLinks()
      + '<button class="btn btn-primary" id="aWatched">見た！ <span class="pct pct-50">50%</span> → '
      + '5問クイズへ' + '</button>'
      + '<button class="btn btn-ghost" id="aSkip">'
      + (PRACTICE ? '🔥 クイズを飛ばして実践へ（125%）' : 'クイズは飛ばして報告する') + '</button>'
      + (IS_GOOGLE64_B_AREA ? '<button class="btn btn-ghost" id="slideBack">動画へ戻る</button>' : ''));
    $('aWatched').onclick = function(){
      bump(50);
      answered = 0; ORDER = null; MISSED = []; startQuizFlow();
    };
    $('aSkip').onclick = function(){ bump(50); PRACTICE ? scenePractice() : sceneReport(false); };
    if(IS_GOOGLE64_B_AREA) $('slideBack').onclick = sceneVideo;
  }
  function claudeStudyLinks(){
    if(!IS_CLAUDE64 || !/^[A-H][1-8]$/.test(QID)) return '';
    var base = 'study/' + QID + '/' + QID;
    var explanation = QID === 'D6' || QID === 'H8' ? 'v2' : 'v1';
    var exercise = QID === 'D6' ? 'v2' : 'v1';
    return '<div>'
      + '<a class="btn btn-ghost" target="_blank" rel="noopener" href="' + base + '_解説_' + explanation + '.html?v=1">📖 解説を読む</a>'
      + '<a class="btn btn-ghost" target="_blank" rel="noopener" href="' + base + '_演習_' + exercise + '.html?v=1">✍ 演習を見る</a>'
      + '</div>';
  }

  /* 旧名。他所から呼ばれても動くように残す */
  function sceneArchive(){ return sceneSlide(); }

  /* ── 対象マスだけの操作練習（2026-10-15研修対応）────────────
     クイズ理解と操作習得を分ける。完了は端末内の自己確認として保存し、
     既存の75/100/125%採点やサーバー報告は変更しない。 */
  function practiceKey(){ return 'mcq_practice_' + (CFG.goalId || 'x') + '_' + QID; }
  function practiceDone(){ try{ return MCQTrialStorage.getItem(practiceKey()) === '1'; }catch(e){ return false; } }
  function listHtml(items, ordered){
    if(!items || !items.length) return '';
    var tag = ordered ? 'ol' : 'ul';
    return '<' + tag + ' style="text-align:left;line-height:1.8;margin:7px 0 12px;padding-left:1.4em">'
      + items.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</' + tag + '>';
  }
  function bPromptHtml(){
    var d=window.MCQ_B_LESSONS[QID];
    var h='<section style="text-align:left;line-height:1.8"><h2>演習</h2>';
    if(QID==='B4') h+='<p>Googleドキュメント右側のGeminiで作成。構成→初稿→文章を選択→Refineで言い換え・短縮→Acceptで反映。</p>';
    h+='<textarea id="bPrompt0" aria-label="演習プロンプト" readonly rows="7" style="box-sizing:border-box;width:100%;max-width:100%;font-size:16px">'+esc(d.prompts.map(function(p){return p[0]+'\n'+p[1];}).join('\n\n'))+'</textarea>'
      + '<button class="btn btn-ghost b-copy" data-i="0" style="color:#17365d;background:#dbeafe;border-color:#1e40af;opacity:1">プロンプトをコピー</button>'
      + '<details><summary>手順・利用条件・完成の確認</summary>';
    if(QID==='B4') h+='<p>有料プラン：Workspace Business Standard以上 または Google AI Pro/Ultra。</p><p>無料アカウントは gemini.google.com の Canvas で同じ手順。</p>';
    h+='<p>'+esc(d.personal)+'</p>';
    if(QID!=='B4') h+='<p>'+esc(d.workspace)+'</p>';
    if(QID==='B1'||QID==='B2'||QID==='B3'||QID==='B8') h+='<p>タスクの利用条件は個人Googleアカウント・18歳以上・履歴オン。利用可能な範囲で単発実行し、未実施の部分は計画として画像に記載します。Workspaceでは通常チャットで代替します。</p>';
    h+=listHtml(d.checks,false)+'<p>完成見本：'+esc(d.evidence)+'</p>';
    if(QID==='B8') h+='<p>'+esc(window.MCQ_B_GEMS)+'</p>';
    h+='<p>個人情報を隠し、文字が読める800×450以上・4MB以下の画像1枚を提出。非公開で保存し、講師承認後に125%。</p>';
    h+='<a href="'+(QID==='B4'?'https://docs.google.com/document/':QID==='B5'||QID==='B6'||QID==='B7'?'https://notebook.google.com/':'https://gemini.google.com/')+'" target="_blank" rel="noopener">演習に使う画面を開く</a>';
    if(QID==='B4') h+='<p><a href="https://support.google.com/docs/answer/13447609" target="_blank" rel="noopener">Google公式手順</a></p>';
    h+='</details></section>';
    return h;
  }
  function wireBPrompts(){
    document.querySelectorAll('.b-copy').forEach(function(btn){ btn.onclick=function(){
      var field=$('bPrompt'+btn.getAttribute('data-i'));
      function fallback(){ field.focus(); field.select(); btn.textContent='選択しました。コピーしてください'; }
      if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(field.value).then(function(){ btn.textContent='コピーしました'; },fallback);
      else fallback();
    }; });
  }

  function scenePractice(){
    setStep(2);
    showStage(true); stageHero(false);
    say(URLS.trial ? L.ladder : 'ここからは操作練習だ。完成見本を先に見て、同じ状態まで手を動かそう。');
    var p = PRACTICE || {}, files = p.files || [], h = '';
    if(IS_GOOGLE64_B_AREA){
      say('プロンプトをコピーして演習し、完成した画面を1枚提出しよう。');
      render(bPromptHtml()
        + '<button class="btn btn-primary" id="practiceReport">写真を提出する</button>'
        + '<button class="btn btn-ghost" id="practiceBack">スライドへ戻る</button>');
      wireBPrompts();
      $('practiceReport').onclick=function(){ sceneReportPractice(true); };
      $('practiceBack').onclick=sceneSlide;
      return;
    }
    h += '<div style="text-align:left;border:1.5px solid var(--gold,#ffd54f);border-radius:12px;padding:13px;background:rgba(255,255,255,.06)">'
      + '<b>🎯 学習目標</b><div style="line-height:1.8;margin:5px 0 12px">' + esc(p.goal || '') + '</div>'
      + '<b>✅ 完成見本</b><div style="line-height:1.8;margin:5px 0 12px">' + esc(p.sample || '') + '</div>'
      + '<b>💡 短い要点</b>' + listHtml(p.points, false)
      + '<b>🖱 操作手順</b>' + listHtml(p.steps, true)
      + '<b>🧪 練習</b><div style="line-height:1.8;margin:5px 0 8px">' + esc(p.exercise || '') + '</div>';
    files.forEach(function(f){
      h += '<a class="btn btn-ghost" href="' + esc(f.href || '#') + '" target="_blank" rel="noopener">'
        + esc(f.label || '練習ファイル') + '</a>';
    });
    h += '<b style="display:block;margin-top:13px">🔎 完成確認</b>' + listHtml(p.checks, false)
      + '<b>🔁 応用・復習</b><div style="line-height:1.8;margin:5px 0">' + esc(p.review || '') + '</div>'
      + ((IS_GOOGLE64_B1 || IS_GOOGLE64_B_AREA)
        ? '<div style="background:#eef5ff;border:1.5px solid #8cb6e8;border-radius:12px;padding:11px 12px;margin-top:12px;font-size:.8rem;line-height:1.75">'
          + '<b>📷 操作習得の証跡</b><br>この画面の自己チェックだけでは完了になりません。「実践を報告する（125%）」から、<b>自分の会話画面</b>のスクリーンショットを提出してください。提出直後は「未判定／判定中」で、画像を付けただけでは合格になりません。'
          + '<div style="margin-top:7px">状態：<b>未提出 → 未判定／判定中 → 確認済み・要再提出・講師確認</b></div></div>'
        : '<div style="font-size:.78rem;color:var(--muted);line-height:1.7;margin-top:10px">この完了チェックは端末内の自己確認です。次のクイズ（理解度）や125%以上の実践報告とは別に扱います。</div>')
      + '</div>';
    if(IS_GOOGLE64_B1 || IS_GOOGLE64_B_AREA){
      h += '<button class="btn btn-primary" id="practiceReport">🔥 実践を報告する（125%）→</button>'
        + '<button class="btn btn-ghost" id="practiceNext">5問クイズにも挑戦する</button>'
        + '<button class="btn btn-ghost" id="practiceBack">スライドへ戻る</button>';
    } else {
      h += '<label class="opt' + (practiceDone() ? ' sel' : '') + '" id="practiceDoneLabel" style="margin-top:12px">'
        + '<input type="checkbox" id="practiceDone"' + (practiceDone() ? ' checked' : '') + '>'
        + '<div><b>練習課題を完成した</b><small>上の完成条件を自分で確認しました</small></div></label>'
        + '<button class="btn btn-primary" id="practiceReport"' + (practiceDone() ? '' : ' disabled') + '>🔥 実践を報告する（125%）→</button>'
        + '<button class="btn btn-ghost" id="practiceNext">5問クイズにも挑戦する</button>'
        + '<button class="btn btn-ghost" id="practiceBack">スライドへ戻る</button>';
    }
    render(h);
    if($('practiceDone')) $('practiceDone').onchange = function(){
        try{ MCQTrialStorage.setItem(practiceKey(), this.checked ? '1' : '0'); }catch(e){}
        $('practiceReport').disabled = !this.checked;
        $('practiceDoneLabel').classList.toggle('sel', this.checked);
      };
    $('practiceReport').onclick = function(){ sceneReportPractice(true); };
    $('practiceNext').onclick = function(){ answered = 0; ORDER = null; MISSED = []; sceneQuiz(0); };
    $('practiceBack').onclick = sceneSlide;
    if(IS_GOOGLE64_B_AREA) wireBPrompts();
  }

  /* ── STEP4 まとめカード獲得（v30・新規）──
     クイズを終えると、このマスのインフォグラフィックが手に入る。
     素材が無いマスはこの画面を出さずに素通りする（「？」のまま盤面に残る）。 */
  function sceneLoot(){
    var id = infoId();
    if(!id) return sceneReport(false);      // まだ作っていないマスは飛ばす
    setStep(4);
    var isNew = addLoot(QID);
    say(isNew
      ? (SOFT ? 'やったねー！このマスのまとめカード、手に入れたワン！'
              : 'よくやった。この回の要点を1枚にまとめた「まとめカード」だ。持っていけ。')
      : (SOFT ? 'もういちど見ていくワン？' : 'すでに手に入れているカードだ。もう一度見ておくか。'));
    if(isNew && typeof celebrate === 'function') celebrate();

    var got = getLoot().length;
    render(
      '<div style="text-align:center;font-weight:900;font-size:1.15rem;margin-bottom:4px;color:var(--gold,#ffd54f)">'
      +   (isNew ? '🏆 まとめカードを手に入れた！' : '📊 まとめカード') + '</div>'
      + '<div style="text-align:center;font-size:.8rem;color:var(--muted);margin-bottom:12px">'
      +   'コレクション ' + got + ' / 64 枚</div>'
      + '<a href="' + esc(infoOpen(id)) + '" target="_blank" rel="noopener" '
      +   'style="display:block;text-decoration:none;margin-bottom:10px" title="タップで拡大">'
      + '<img src="' + esc(infoSrc(id, 1600)) + '" alt="まとめカード" '
      +   'style="width:100%;border-radius:12px;display:block;border:2px solid var(--gold,#ffd54f)" '
      +   'onerror="this.parentNode.style.display=\'none\'">'
      + '<div style="text-align:center;font-size:.75rem;color:#9aa;margin-top:4px">タップで拡大</div></a>'
      /* 9×9マンダラ盤面は index.html。map.html は8つの街の一覧なので間違えないこと */
      + '<a class="btn btn-ghost" href="index.html?skipintro=1">🧩 集めたカードをマンダラ盤面で見る</a>'
      + '<button class="btn btn-primary" id="lootNext">🚀 報告へ進む →</button>');
    $('lootNext').onclick = function(){ sceneReport(false); };
  }

  // STEP3 クイズ（1問ずつ）
  //   v20: クイズ中はキャラ・セリフ枠を隠し、問題文を本文に大きく表示（読みやすさ最優先）。
  //        キャラのリアクション・激励は結果画面（sceneScore）でまとめて行う。
  var answered = 0, quizPct = 0;
  /* v26: 誤答を覚えて「どこで間違えたか」を返す。
     MISSED = [{i, q, picked, answer, choices, explain}]（i は元の問題番号）
     ORDER  = いま出題している問題番号の並び（弱点だけ再挑戦のとき部分集合になる） */
  var MISSED = [];
  var ORDER = null;   // null = 全問。配列 = その番号だけ出す
  function quizOrder(){ return ORDER || QUEST.quiz.map(function(_, i){ return i; }); }
  var KANJI = '一二三四五六七八九十';
  function scriptLine(script, key, fallback){
    return script && typeof script[key] === 'string' && script[key] ? script[key] : fallback;
  }

  function validDiagnosis(d){
    if(!d || !Array.isArray(d.questions) || d.questions.length !== 3 ||
       !Array.isArray(d.bands) || d.bands.length !== 3) return false;
    return d.questions.every(function(q){
      return q && typeof q.q === 'string' && Array.isArray(q.choices) && q.choices.length === 3 &&
        q.choices.every(function(c, i){ return c && typeof c.t === 'string' && c.pt === i; });
    }) && d.bands.every(function(b, i){
      return b && b.min === [0, 3, 5][i] && b.max === [2, 4, 6][i] &&
        ['level', 'start', 'say'].every(function(k){ return typeof b[k] === 'string'; });
    });
  }

  function startQuizFlow(){
    try{
      var diagnosis = CHARS && CHARS.diagnosis;
      if(validDiagnosis(diagnosis)){
        setStep(3);
        showStage(true);
        say(scriptLine(CHARS, 'quizIntro', ''));
        render('<button class="btn btn-primary" id="beginDiagnosis">診断に答える</button>'
          + '<button class="btn btn-ghost" id="skipDiagnosis">診断をとばして5問へ</button>');
        $('beginDiagnosis').onclick = function(){ sceneDiagnosis(diagnosis, 0, 0); };
        $('skipDiagnosis').onclick = function(){ sceneQuiz(0); };
        return;
      }
    }catch(e){}
    sceneQuiz(0);
  }

  function sceneDiagnosis(diagnosis, index, points){
    if(index === diagnosis.questions.length){
      var band = diagnosis.bands.find(function(b){ return points >= b.min && points <= b.max; });
      if(!band) return sceneQuiz(0);
      showStage(true);
      say(band.say);
      render('<div class="choice" style="margin:8px 0"><b>おすすめ：' + esc(band.level)
        + '「' + esc(band.start) + '」</b></div>'
        + '<button class="btn btn-primary" id="startFiveQuiz">5問クイズへ</button>');
      $('startFiveQuiz').onclick = function(){ sceneQuiz(0); };
      return;
    }
    showStage(false);
    var question = diagnosis.questions[index];
    render('<h2>診断 ' + (index + 1) + ' / 3</h2><p>' + esc(question.q) + '</p>'
      + question.choices.map(function(choice, i){
        return '<button class="choice" id="diagChoice' + i + '">' + esc(choice.t) + '</button>';
      }).join(''));
    question.choices.forEach(function(choice, i){
      $('diagChoice' + i).onclick = function(){ sceneDiagnosis(diagnosis, index + 1, points + choice.pt); };
    });
  }

  /* qi は「出題順のインデックス」。実際の問題番号は quizOrder()[qi] */
  function sceneQuiz(qi){
    setStep(3);
    var ORD = quizOrder(), qn = ORD[qi];
    if(qi===0){ FX_COMBO = 0; if(window.MCQTrack) MCQTrack('quiz_start', (CFG.goalId||'?') + ':' + QID); }
    showStage(false); stageHero(false);
    var item = QUEST.quiz[qn];
    var html = '<div class="qcount">問題 ' + (qi+1) + ' / ' + ORD.length + (ORDER ? '（にがて集中）' : '') + '　✨ 正解でなかよし度アップ！</div>'
      + '<div style="font-weight:800;font-size:1.02rem;line-height:1.85;margin:4px 2px 12px">'
      +   '<span style="color:var(--chara,#f57c00)">第' + (KANJI.charAt(qn) || (qn+1)) + '問</span>　' + esc(item.q) + '</div>';
    /* 選択肢に 1〜4 の番号を振る。口頭で「3番だと思う」と言い合えるようにするため。
       データ側には番号を入れない（入れると解説やシャッフルとズレる）。表示のときだけ付ける。 */
    item.choices.forEach(function(c, ci){
      html += '<div class="choice" data-ci="' + ci + '">'
            +   '<span class="num">' + (ci + 1) + '</span>'
            +   '<span class="ctx">' + esc(c) + '</span>'
            +   '<span class="mark"></span></div>';
    });
    html += '<div id="qExplain" style="display:none;border-radius:10px;padding:10px 13px;margin-top:10px;font-size:.88rem;line-height:1.75"></div>'
      + '<button class="btn btn-primary" id="nextQ" disabled>選択肢を選ぼう</button>';
    render(html);

    var picked = null;
    root.querySelectorAll('#action .choice').forEach(function(ch){
      ch.onclick = function(){
        if(picked !== null) return;
        picked = Number(ch.getAttribute('data-ci'));
        var ans = Number(item.answer), ok = (picked === ans);
        root.querySelectorAll('#action .choice').forEach(function(c){
          var ci = Number(c.getAttribute('data-ci'));
          if(ci === ans){ c.classList.add('correct'); c.querySelector('.mark').textContent = '◯'; }
          else if(ci === picked){ c.classList.add('wrong'); c.querySelector('.mark').textContent = '✕'; }
        });
        if(ok){
          answered++; fxCorrect();
          // 一度間違えた問題を解き直して正解したら、弱点リストから外す
          MISSED = MISSED.filter(function(m){ return m.i !== qn; });
        } else {
          QUIZ_MISS++; fxWrong();
          if(!MISSED.some(function(m){ return m.i === qn; })){
            MISSED.push({ i:qn, q:item.q, picked:picked, answer:ans,
                          choices:item.choices, explain:item.explain || '' });
          } else {
            MISSED.forEach(function(m){ if(m.i === qn) m.picked = picked; });
          }
        }
        // 解説は本文にそのまま出す（セリフ枠は使わない＝読みやすい）
        var ex = $('qExplain');
        if(ex){
          ex.style.display = 'block';
          ex.style.background = ok ? 'rgba(102,187,106,.14)' : 'rgba(239,83,80,.12)';
          ex.style.border = '1.5px solid ' + (ok ? 'rgba(102,187,106,.55)' : 'rgba(239,83,80,.5)');
          ex.innerHTML = '<b>' + (ok ? '◯ 正解！' : '✕ ざんねん…') + '</b>　' + esc(item.explain || '');
        }
        var nb = $('nextQ'); nb.removeAttribute('disabled');
        nb.textContent = (qi+1 < ORD.length) ? '次の問いへ →' : 'けっかを見る →';
        nb.onclick = function(){ (qi+1 < ORD.length) ? sceneQuiz(qi+1) : sceneScore(); };
      };
    });
  }

  /* 🎉 満点お祝い：紙吹雪＋ファンファーレ（音OFFでも紙吹雪は出る） */
  function celebrate(){
    if(window.MCQBgm){ MCQBgm.se('fanfare'); setTimeout(function(){ MCQBgm.se('fanfare'); }, 360); }
    try{
      if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99999;overflow:hidden';
      var emo = ['🎉','✨','🎊','🌟','💛'];
      for(var i=0;i<28;i++){
        var s = document.createElement('span');
        s.textContent = emo[i % emo.length];
        var left = Math.random()*100, dur = 1.6 + Math.random()*1.2, delay = Math.random()*0.5, sz = 14 + Math.random()*20;
        s.style.cssText = 'position:absolute;top:-8%;left:'+left+'%;font-size:'+sz+'px;opacity:0;'
          + 'animation:mcqConfetti '+dur+'s ease-in '+delay+'s forwards';
        wrap.appendChild(s);
      }
      if(!document.getElementById('mcqConfettiCss')){
        var st = document.createElement('style'); st.id='mcqConfettiCss';
        st.textContent = '@keyframes mcqConfetti{0%{transform:translateY(0) rotate(0);opacity:0}'
          + '10%{opacity:1}100%{transform:translateY(108vh) rotate(540deg);opacity:0}}';
        document.head.appendChild(st);
      }
      document.body.appendChild(wrap);
      setTimeout(function(){ if(wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 3400);
    }catch(e){}
  }

  function sceneScore(){
    setStep(3);
    // v20: 結果画面はキャラの見せ場。大きく登場して、キャラの口調で称賛/激励する。
    showStage(true); stageHero(true);
    var total = QUEST.quiz.length;
    // v26: 「まだ間違えたままの問題」を基準に採点する。
    //      弱点だけ解き直したときも、全体で何問できているかが正しく出る。
    var c = ORDER ? (total - MISSED.length) : answered;
    if(c < 0) c = 0; if(c > total) c = total;
    // 合格ライン：半分以上=75%、全問=100%
    quizPct = (c === total) ? 100 : (c >= Math.ceil(total/2) ? 75 : 0);
    if(window.MCQTrack) MCQTrack('quiz_score', (CFG.goalId||'?') + ':' + QID + ':' + quizPct);
    var noMiss = (quizPct === 100 && QUIZ_MISS === 0);
    var elapsed = Math.round((Date.now() - QUEST_T0) / 1000);
    var rec = elapsed + QUIZ_MISS * 600;
    function fmt(s){ return Math.floor(s/60) + ':' + ('0' + (s%60)).slice(-2); }
    // キャラのセリフ（characters.js の各キャラ定義＝ゴーレムなら渋い激励、が自動で乗る）
    var line = (quizPct === 100) ? L.score100 : (quizPct === 75) ? L.score75 : L.scoreFail;
    var outro = !SOFT && CHARS && CHARS.outro;
    line = scriptLine(outro, quizPct === 100 ? 'score100' : quizPct === 75 ? 'score75' : 'scoreFail', line);
    if(noMiss) line += SOFT ? ' しかも一度もまちがえずにクリア！すごい！'
      : ' ' + scriptLine(outro, 'noMiss', 'しかも一度のミスもない、完璧なクリアだ。');
    else if(quizPct === 100 && QUIZ_MISS > 0) line += SOFT ? ' 次はノーミスクリアをめざしてみよう！'
      : ' ' + scriptLine(outro, 'clearWithMiss', '次はノーミスの一発クリアを狙うがよい。');
    // v26: まだ落としている問題があるなら「下に何が出ているか」まで言い切る（突き放さない）
    if(MISSED.length){
      var nokori = MISSED.length + '問';
      line += SOFT
        ? ' 残りは' + nokori + '。下に「どこで分かれたか」を出しておいたよ。そこだけ読んで、もう一度その' + nokori + 'に挑もう！'
        : ' ' + scriptLine(outro, 'missed', '落としたのは{nokori}だけじゃ。下に分かれ目を記しておいた。そこを掴んでその{nokori}に挑み直せ——それで抜ける。')
          .replace(/\{nokori\}/g, nokori);
    }
    say(line);
    if(quizPct > 0) bump(quizPct);
    var html = '<div class="score-wrap"><div class="score-big">' + c + ' / ' + total + '</div>';
    if(quizPct > 0) html += '<div class="score-pct">獲得：<span class="pct ' + (quizPct === 100 ? 'pct-100' : 'pct-75') + '">' + quizPct + '%</span></div>';
    html += '</div>';
    // 📈 きみの成果（パラメーターがどう変わったかのフィードバック）
    function row(icon, label, val){
      return '<div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px dashed rgba(128,128,128,.25);font-size:.88rem">'
        + '<span>' + icon + ' ' + label + '</span><b>' + val + '</b></div>';
    }
    html += '<div style="background:rgba(245,197,66,.1);border:1.5px solid rgba(245,197,66,.5);border-radius:12px;padding:10px 14px;margin:8px 0">'
      + '<div style="font-weight:900;font-size:.85rem;margin-bottom:4px">📈 きみの成果</div>'
      + row('🎯', 'クイズ正解', c + ' / ' + total + (quizPct > 0 ? '（' + quizPct + '%達成）' : ''))
      + row('💥', 'ミス', QUIZ_MISS === 0 ? 'なし！' : QUIZ_MISS + '回（記録タイムに +' + QUIZ_MISS*10 + '分）')
      + row('⏱', '記録タイム', fmt(rec) + (QUIZ_MISS > 0 ? '（実測 ' + fmt(elapsed) + '）' : ''))
      + row('💛', CH.name + 'となかよし度', String(getBond()))
      + (noMiss ? '<div style="margin-top:6px;font-weight:900;color:#2e7d32;font-size:.85rem">🏅 ノーミス一発クリア！ 報告時に <b>+50pt</b> ボーナス！</div>' : '')
      + (quizPct > 0 && rec <= 300 ? '<div style="margin-top:4px;font-weight:900;color:#e65100;font-size:.85rem">⚡ スピードクリア！ この速さはランキング上位級！</div>' : '')
      + '<div style="margin-top:6px;font-size:.74rem;color:var(--muted)">ポイントは報告時に加算：100%=100pt／実践125%〜=225pt〜（🏆は右上に反映）</div>'
      + '</div>';

    /* v26: 📝 まちがえた問題だけを振り返る「復習カード」。
       「映像に戻れ」と突き放さず、どこをどう取り違えたかを具体的に見せる。 */
    if(MISSED.length){
      html += '<div style="background:rgba(239,83,80,.08);border:1.5px solid rgba(239,83,80,.45);border-radius:12px;padding:11px 14px;margin:8px 0">'
        + '<div style="font-weight:900;font-size:.88rem;margin-bottom:6px;color:#c62828">📝 ここが分かれ目（'
        + MISSED.length + '問）</div>';
      MISSED.forEach(function(m){
        html += '<div style="padding:8px 0;border-top:1px dashed rgba(128,128,128,.3)">'
          + '<div style="font-weight:800;font-size:.86rem;line-height:1.7">第' + (KANJI.charAt(m.i) || (m.i+1)) + '問　' + esc(m.q) + '</div>'
          + '<div style="font-size:.82rem;line-height:1.8;margin-top:5px">'
          +   '<div style="color:#c62828">✕ あなた：' + (m.picked + 1) + '. ' + esc(m.choices[m.picked] || '') + '</div>'
          +   '<div style="color:#2e7d32">◯ 正解　：' + (m.answer + 1) + '. ' + esc(m.choices[m.answer] || '') + '</div>'
          + '</div>'
          + (m.explain ? '<div style="font-size:.8rem;line-height:1.75;margin-top:5px;color:var(--muted)">💡 ' + esc(m.explain) + '</div>' : '')
          + '</div>';
      });
      html += '</div>';
    }

    if(quizPct > 0){
      html += '<button class="btn btn-primary" id="toReport">' + (IS_GOOGLE64_B_AREA ? '演習へ進む →' : '🚀 報告へ進む →') + '</button>';
      if(MISSED.length) html += '<button class="btn btn-ghost" id="retryWeak">🎯 まちがえた' + MISSED.length + '問だけ解き直す（100%を狙う）</button>';
      html += '<button class="btn btn-ghost" id="retry">はじめから全問やり直す</button>';
    } else {
      if(MISSED.length) html += '<button class="btn btn-primary" id="retryWeak">🎯 まちがえた' + MISSED.length + '問だけ解き直す</button>';
      html += '<button class="btn ' + (MISSED.length ? 'btn-ghost' : 'btn-primary') + '" id="retry">🔥 はじめから挑む</button>'
            + '<button class="btn btn-ghost" id="backVideo">動画を見直す</button>';
    }
    render(html);
    if(quizPct === 100) celebrate();   // 🎉 全問正解でファンファーレ＋紙吹雪
    // v30: 報告の前に「まとめカード獲得」を挟む（素材が無いマスは自動で素通り）
    if($('toReport')) $('toReport').onclick = function(){ stageHero(false); if(IS_GOOGLE64_B_AREA) scenePractice(); else sceneLoot(); };
    // ミス数・タイムは持ち越し（ボーナス狙いの引き直し防止）
    if($('retry')) $('retry').onclick = function(){ stageHero(false); answered = 0; ORDER = null; MISSED = []; sceneQuiz(0); };
    // v26: にがてだけ解き直す（MISSED は正解できたぶんだけ自動で減る）
    if($('retryWeak')) $('retryWeak').onclick = function(){
      stageHero(false);
      ORDER = MISSED.map(function(m){ return m.i; }).sort(function(a,b){ return a-b; });
      sceneQuiz(0);
    };
    if($('backVideo')) $('backVideo').onclick = function(){ stageHero(false); sceneVideo(); };
  }

  /* ── STEP4 報告（v28で2画面に分割）─────────────────────────
     以前は1画面に「学習の到達」も「実践125%以上」も並べていたため、
     まだ実践していない人まで『※証拠必須』の赤字と証拠URL欄を見せられて、
     報告する前に手が止まっていた。
       画面1 sceneReport         … 学習の報告。証拠なしで出せる。
       画面2 sceneReportPractice … 実践の報告（125/150/200%）。証拠が要る。
     fromSkip=true（クイズを飛ばして実践から報告）は画面2へ直行する。 */
  function sceneTrialReport(practice){
    setStep(5);
    showStage(true); stageHero(false);
    say(L.ladder);
    var lesson = URLS.trial;
    var pct = practice ? 125 : (achieved >= 100 ? 100 : achieved >= 75 ? 75 : achieved >= 50 ? 50 : 25);
    var heading = practice ? '実践の報告' : '学習の報告';
    var condition = practice
      ? '<p>' + esc(lesson.task) + '</p><p>提出する画像：' + esc(lesson.evidence) + '</p>'
        + '<p>個人情報や機密情報は画像に含めないでください。提出後に実践内容を確認します。</p>'
        + '<a href="' + esc(lesson.exercise) + '" target="_blank" rel="noopener">演習を読む</a>'
      : '<p>クイズ全問正解で100%。学習の報告に画像は不要です。実践の報告にはスクリーンショットが必要です。</p>';
    render('<h2>' + heading + '</h2>'
      + '<p class="trial-report-guide">試作中のため報告と画像の送信は停止中です。</p>'
      + '<p>' + (practice ? '実践の達成目安' : '今回の学習到達') + ' <strong>' + pct + '%</strong></p>'
      + '<input type="radio" name="lv" value="' + pct + '" checked hidden>'
      + '<details class="trial-report-details"><summary>条件と注意</summary>' + condition + '</details>'
      + '<button class="btn btn-ghost" id="submit" disabled>報告する</button>'
      + (practice ? '<button class="btn btn-primary" id="backBasic">学習の報告に戻る</button>'
                  : '<button class="btn btn-primary" id="toPractice">実践の報告へ（125%）</button>'));
    if(practice) $('backBasic').onclick = function(){ sceneReport(false); };
    else $('toPractice').onclick = function(){ sceneReportPractice(false); };
  }

  function sceneReport(fromSkip){
    if(fromSkip) return sceneReportPractice(true);
    if(URLS.trial) return sceneTrialReport(false);
    setStep(5);
    showStage(true); stageHero(false);
    say(L.ladder);

    // いまの学習到達（動画→アーカイブ→クイズ）を1つだけ提示する。選ばせる必要はない。
    var lv = (achieved >= 100) ? {pct:100, cls:'pct-100', t:'クイズに全問正解した',     d:'確認問題を全問正解'}
           : (achieved >= 75)  ? {pct:75,  cls:'pct-75',  t:'クイズに合格した',         d:'半分以上正解！'}
           : (achieved >= 50)  ? {pct:50,  cls:'pct-50',  t:'動画と解説を見た',         d:'学びの土台ができた'}
           :                     {pct:25,  cls:'pct-25',  t:'動画を見た',               d:'第一歩！'};

    var html = routeHtml() + memberFieldsHtml()
      + '<label class="opt sel" data-need="0" style="cursor:default">'
      +   '<input type="radio" name="lv" value="' + lv.pct + '" checked>'
      +   '<div><b>' + esc(lv.t) + ' <span class="pct ' + lv.cls + '">' + lv.pct + '%</span></b>'
      +   '<small>' + esc(lv.d) + '</small></div></label>'
      + (PRACTICE ? '<div style="font-size:.8rem;line-height:1.7;margin:7px 0;color:var(--muted)">操作練習：<b>'
        + ((IS_GOOGLE64_B1 || IS_GOOGLE64_B_AREA) ? '未判定（証跡提出が必要）' : (practiceDone() ? '自己確認済み' : '未確認'))
        + '</b> ／ 理解度クイズ：<b>' + lv.pct + '%</b></div>' : '')
      + '<div class="field-label">' + (SOFT ? 'きょうの気づき（みんなにも届きます）' : '感想・気づき（チャットにも共有されます）') + '</div>'
      + '<textarea id="rP" rows="2" placeholder="'
      +   (SOFT ? '例：ここが分かってスッキリした／さっそく使ってみたい'
              : '例：ここが理解できた／自分の業務でこう使えそうだ') + '"></textarea>'
      + '<button class="btn btn-green" id="submit">' + (SOFT ? '💛 これで報告する' : '🚀 これで報告する') + '</button>'
      + '<div style="border-top:1px dashed rgba(128,128,128,.35);margin:14px 0 8px;padding-top:10px">'
      +   '<div style="font-size:.84rem;color:var(--muted);line-height:1.7;margin-bottom:6px">'
      +     (SOFT ? 'ならったことを<b>おしごとで使ってみた</b>なら、もう一段うえの報告ができるよ（ポイントも大きい！）'
                  : '学んだことを<b>実際の仕事で使った</b>なら、もう一段上の報告ができます（ポイントも大きい）。') + '</div>'
      +   '<button class="btn btn-primary" id="toPractice">'
      +     (SOFT ? '🌱 やってみたことも報告する（125%〜）→' : '🔥 実践したことも報告する（125%〜）→') + '</button>'
      + '</div>';
    render(html);
    wireRoute(function(){ sceneReport(false); });
    $('toPractice').onclick = function(){ sceneReportPractice(false); };
    if (CFG.disableReporting && !URLS.trial) $('submit').disabled = true;
    $('submit').onclick = function(){
      if (CFG.disableReporting) return;
      if(!captureMember()) return;
      submitReport({ pct: String(lv.pct), practice: $('rP').value.trim(),
                     evidence: '', img: null, btn: $('submit'),
                     label: (SOFT ? '💛 これで報告する' : '🚀 これで報告する') });
    };
  }

  // 画面2：実践の報告（125%以上・証拠が要る）
  function sceneReportPractice(fromSkip){
    if(URLS.trial) return sceneTrialReport(true);
    setStep(5);
    showStage(true); stageHero(false);
    say(IS_GOOGLE64_B_AREA ? '完成した画面を1枚提出しよう。' : L.ladder);
    var reviewedEvidence = IS_GOOGLE64_REVIEWED_EVIDENCE;
    var levels = [];
    // 実践ラダー（この画面は125%以上だけ。すべて証拠が要る）
    // v9: ルート別ミッション（routes[route].m125/evidence があれば上書き）
    var MIS = (window.MCQ_MISSIONS || {})[QID];
    var RT = ROUTES ? (ROUTES[currentRoute()] || {}) : null;
    if(RT && (RT.m125 || RT.evidence)) MIS = Object.assign({}, MIS || {}, RT);
    var routeTag = ROUTES ? (currentRoute() === 'spark' ? '（⚡上位プラン）' : '（🆓無料）') : '';
    levels.push({
      pct:125, cls:'pct-125',
      t:'実践ミッションをやった' + routeTag + (MIS && MIS.social ? ' 🍙' : ''),
      d: MIS ? MIS.m125 : '学んだことを自分の資料・業務で実際に使った',
      needEv:true, social: !!(MIS && MIS.social)
    });
    if(!IS_GOOGLE64_B1 && !IS_GOOGLE64_B_AREA){
      levels.push({pct:150, cls:'pct-150', t:'仲間と勉強会をした', d:'このテーマで仲間に教えた・一緒に学んだ', needEv:true});
      levels.push({pct:200, cls:'pct-200', t:'飛躍的な成果が出た', d:'売上UP・大幅時短・新商品などの大きな成果', needEv:true});
    }

    var html = routeHtml() + memberFieldsHtml();
    html += '<div style="font-size:.85rem;color:var(--muted);margin-bottom:8px;line-height:1.7">'
          + (SOFT
              ? ((fromSkip ? 'クイズはとばして<b>やってみたこと</b>から報告するよ。' : '<b>やってみたこと</b>の報告だよ。')
                 + 'やった様子（スクショや写真）を1枚つけてね。みんなの記録としてのこるよ。')
              : ((fromSkip ? 'クイズを飛ばして<b>実践から</b>報告します。' : '<b>実践の報告</b>です。')
                 + 'やった証拠（スクショなど）を1枚つけてください。みんなの記録として残ります。'))
          + '</div>';
    levels.forEach(function(o, i){
      html += '<label class="opt' + (i===0?' sel':'') + '" data-need="' + (o.needEv?'1':'0') + '">'
            + '<input type="radio" name="lv" value="' + o.pct + '"' + (i===0?' checked':'') + '>'
            + '<div><b>' + esc(o.t) + ' <span class="pct ' + o.cls + '">' + o.pct + '%</span></b>'
            + '<small>' + esc(o.d) + (o.needEv?' <b style="color:#c62828">※証拠必須</b>':'') + '</small></div></label>';
    });
    if(MIS && MIS.social){
      html += '<div style="font-size:.82rem;background:#fff8e1;border:1px dashed #f0c36d;border-radius:10px;padding:8px 12px;margin:2px 0 6px">'
            + '🍙 <b>サンクスUP!の試練</b>：このミッションは仲間を巻き込むと完了。助けてくれた仲間には、ボードの「🍙サンクスUP!」で感謝を送ろう（相手に+3Pt・あなたに+8EXP）。</div>';
    }
    if(IS_GOOGLE64_B1 && !IS_GOOGLE64_B_AREA){
      html += '<div style="background:#eef5ff;border:1.5px solid #8cb6e8;border-radius:12px;padding:11px 12px;margin:8px 0;font-size:.8rem;line-height:1.75">'
        + '<b>📷 B1で提出する画面</b><ol style="margin:5px 0;padding-left:1.5em">'
        + '<li>最初の自然な依頼と、AIの確認質問</li><li>見本を渡したことと、質問への回答</li>'
        + '<li>1回以上の具体的な修正指示</li><li>完成版と、相手名・日時・数字・約束を確認したこと</li></ol>'
        + '文字が読める大きさで、自分の会話画面を撮ってください。完成見本そのもの、不鮮明な画像、必要部分が切れた画像は「要再提出」の対象です。個人情報・機密情報は必ず伏せてください。'
        + '<div style="margin-top:7px"><b>提出状態：</b>画像選択前は未提出。送信後も自動合格せず、判定機能が接続されるまでは未判定のままです。</div></div>';
    }
    var UP = !!(CFG.evidenceUpload && API);   // v10: 画像添付が使えるステージか
    html += '<div class="field-label">' + (reviewedEvidence ? '実践したこと（活動記録に保存）' : '実践したこと・感想（チャットにも共有されます）') + '</div>'
      + '<textarea id="rP" rows="2" placeholder="例：自社の資料で実際に試して、こう活かせた"></textarea>'
      + '<div class="field-label">' + (reviewedEvidence ? '証拠（スクリーンショット画像）' : ('証拠（スクショ' + (UP ? 'の画像添付 or ' : (FORM ? 'の写真 or ' : '・')) + 'URL）')) + '<span id="evReq" style="color:#c62828"></span></div>';
    if(MIS && MIS.evidence){
      html += '<div style="font-size:.8rem;color:var(--muted);margin-top:2px">📎 証拠の例：' + esc(MIS.evidence) + '</div>';
    }
    // v18: 実践報告フォーム（画像アップ＋判定＋チャット通知）への誘導。ゲーム記録は下の「報告する」で残る。
    if(FORM){
      html += '<div style="background:#e8f4ff;border:1.5px solid #90c2f0;border-radius:12px;padding:10px 12px;margin:6px 0">'
            + '<button type="button" class="btn btn-blue" id="openForm" style="width:100%">📷 写真をつけて報告する（フォーム）</button>'
            + '<div style="font-size:.78rem;color:#33608f;margin-top:6px;line-height:1.6">'
            +   '写真つきの報告はこのフォームから送ってね（判定コメントはチャットに届きます）。<br>'
            +   'このゲームの記録・ポイントは、フォームのあと下の「報告する」ボタンで残ります。下のURL欄は使わなくてOK。</div>'
            + '</div>';
    }
    /* v28: 証拠は「画像そのもの」を第一手段にする。
       URLを貼るにはいったんDrive等に上げる必要があり、そこで報告が止まっていた。
       PCは Ctrl+V でスクショを直接貼れる／ドラッグ&ドロップも可、
       スマホはタップでカメラロール（=写真）を選ぶ、が最短経路。 */
    if(UP){
      html += '<div id="rDrop" style="border:2px dashed rgba(128,128,128,.55);border-radius:14px;'
            +   'padding:16px 12px;text-align:center;margin:6px 0 4px;cursor:pointer;transition:.15s">'
            +   '<div style="font-size:1.6rem;line-height:1">📷</div>'
            +   '<div style="font-weight:900;font-size:.92rem;margin-top:4px">'
            +     (SOFT ? 'タップして写真・スクショをえらぶ' : 'タップして写真・スクショを選ぶ') + '</div>'
            +   '<div style="font-size:.78rem;color:var(--muted);margin-top:4px;line-height:1.7">'
            +     (SOFT ? 'パソコンなら <b>Ctrl+V</b>（Macは⌘+V）でスクショをそのまま貼れるよ／ドラッグ＆ドロップもOK'
                        : 'パソコンなら <b>Ctrl+V</b>（Macは⌘+V）でスクショをそのまま貼り付け／ドラッグ＆ドロップもOK') + '</div>'
            +   '<input type="file" id="rImg" accept="image/*" style="display:none">'
            + '</div>'
            + '<div id="rImgPrev" style="display:none;margin:6px 0 4px;text-align:center">'
            +   '<img id="rImgThumb" alt="添付した証拠画像" style="max-width:100%;max-height:34vh;'
            +     'border-radius:12px;border:1px solid rgba(128,128,128,.4);display:block;margin:0 auto">'
            +   '<button type="button" class="btn btn-ghost" id="rImgClear" style="margin-top:6px">'
            +     (SOFT ? '🔄 べつの画像にする' : '🗑 この画像をはずす') + '</button>'
            + '</div>'
            + '<div id="rImgInfo" style="font-size:.8rem;color:var(--muted);text-align:center"></div>'
            + (reviewedEvidence ? '' : '<details style="margin:4px 0 2px"><summary style="font-size:.78rem;color:var(--muted);cursor:pointer">'
              + (SOFT ? 'URLで出したい人はこちら（画像をつけたならいらないよ）'
                      : 'URLで出したい人はこちら（画像を付けたなら不要）') + '</summary>');
    }
    if(!reviewedEvidence) html += '<input type="url" id="rE" placeholder="https://...' + (UP ? '（画像を添付した場合は空欄でOK）' : '（実践報告は必須）') + '">';
    if(UP && !reviewedEvidence) html += '</details>';
    html += '<button class="btn btn-green" id="submit">' + (SOFT ? '💛 この内容で報告する' : '🚀 この内容で報告する') + '</button>'
          + '<button class="btn btn-ghost" id="backBasic">'
          +   (SOFT ? '← まなびの報告にもどる' : '← 学習の報告にもどる') + '</button>';
    if(IS_GOOGLE64_B_AREA){
      if(!MEMBER.token){
        render('<h2>写真を提出する</h2><p>受講者用リンクからログインして提出してください。</p><button class="btn btn-ghost" id="backPractice">演習へ戻る</button>');
        $('backPractice').onclick=scenePractice;
        return;
      }
      var imageStart=html.indexOf('<div id="rDrop"');
      var imageEnd=html.indexOf('<button class="btn btn-green" id="submit">');
      html='<h2>写真を提出する</h2><p>個人情報を隠した操作画面を1枚。非公開で保存し、講師承認後に125%になります。</p>'
        + html.slice(imageStart,imageEnd)
        + '<span id="evReq" hidden></span><button class="btn btn-primary" id="submit">送信</button>'
        + '<button class="btn btn-ghost" id="backBasic">演習へ戻る</button>';
    }
    render(html);
    if($('backBasic')) $('backBasic').onclick = function(){ if(IS_GOOGLE64_B_AREA) scenePractice(); else sceneReport(false); };

    /* v28: 画像の入り口を3つ用意する（選ぶ／貼り付ける／落とす）。
       どれも同じ takeFile() に集約し、端末側で縮小してから保持する（送信は報告時）。 */
    var pendingImg = null;
    if(UP){
      var drop = $('rDrop'), prev = $('rImgPrev'), thumb = $('rImgThumb'), info = $('rImgInfo');

      function takeFile(f){
        if(!f || !/^image\//.test(f.type || '')){
          info.textContent = '⚠ 画像ファイルではないようです。写真かスクリーンショットを選んでください。';
          return;
        }
        info.textContent = '🖼 画像を縮小中…';
        compressImage(f).then(function(dataUrl){
          pendingImg = { dataUrl: dataUrl, name: (f.name || 'evidence.jpg').replace(/\.[^.]+$/, '') + '.jpg' };
          thumb.src = dataUrl;
          prev.style.display = 'block';
          drop.style.display = 'none';
          var kb = Math.round(dataUrl.length * 0.75 / 1024);
          info.textContent = '✅ 添付OK（約' + kb + 'KB）。このまま報告すると一緒に送られます。';
          if(window.MCQTrack) MCQTrack('evidence_attached', (CFG.goalId||'?') + ':' + QID);
        }).catch(function(){
          pendingImg = null;
          info.textContent = '⚠ この画像は読み込めませんでした。別の画像を試すか、URLで出してください。';
        });
      }

      drop.onclick = function(){ $('rImg').click(); };
      $('rImg').onchange = function(){ takeFile(this.files && this.files[0]); };

      $('rImgClear').onclick = function(){
        pendingImg = null; thumb.removeAttribute('src');
        prev.style.display = 'none'; drop.style.display = 'block';
        info.textContent = ''; $('rImg').value = '';
      };

      // ドラッグ＆ドロップ（PC）
      ['dragenter','dragover'].forEach(function(ev){
        drop.addEventListener(ev, function(e){
          e.preventDefault(); e.stopPropagation();
          drop.style.borderColor = '#2e7d32'; drop.style.background = 'rgba(46,125,50,.08)';
        });
      });
      ['dragleave','drop'].forEach(function(ev){
        drop.addEventListener(ev, function(e){
          e.preventDefault(); e.stopPropagation();
          drop.style.borderColor = ''; drop.style.background = '';
        });
      });
      drop.addEventListener('drop', function(e){
        var dt = e.dataTransfer;
        if(dt && dt.files && dt.files.length) takeFile(dt.files[0]);
      });

      /* 貼り付け（PCのスクショが一番よく使われる経路）。
         document に付けるので、URL欄など画面のどこにフォーカスがあっても拾える。
         報告画面を離れたあとも生き残らないよう、要素の生存でガードして自分を外す。 */
      var onPaste = function(e){
        if(!document.body.contains(drop) && !document.body.contains(prev)){
          document.removeEventListener('paste', onPaste); return;
        }
        var items = (e.clipboardData && e.clipboardData.items) || [];
        for(var i = 0; i < items.length; i++){
          if(items[i].kind === 'file' && /^image\//.test(items[i].type)){
            var f = items[i].getAsFile();
            if(f){ e.preventDefault(); takeFile(f); return; }
          }
        }
      };
      document.addEventListener('paste', onPaste);
    }

    function refreshEvReq(){
      var sel = root.querySelector('.opt.sel');
      var need = sel && sel.getAttribute('data-need') === '1';
      $('evReq').textContent = FORM ? '（写真はフォームから）' : (need ? '（必須）' : '（任意）');
    }
    // v18: フォーム誘導ボタン（選択中の達成レベルをプリフィルして開く）
    if(FORM && $('openForm')) $('openForm').onclick = function(){
      var lv = root.querySelector('input[name="lv"]:checked');
      var pct = lv ? lv.value : '125';
      window.open(buildFormUrl(pct), '_blank', 'noopener');
    };
    root.querySelectorAll('#action .opt').forEach(function(op){
      op.onclick = function(){
        root.querySelectorAll('#action .opt').forEach(function(o){ o.classList.remove('sel'); });
        op.classList.add('sel'); op.querySelector('input').checked = true;
        refreshEvReq();
      };
    });
    refreshEvReq();
    wireRoute(function(){ sceneReportPractice(fromSkip); });   // v9: 報告画面でもルート切替可

    if (CFG.disableReporting && !URLS.trial) $('submit').disabled = true;
    $('submit').onclick = function(){
      if (CFG.disableReporting) return;
      if(!captureMember()) return;
      var sel = root.querySelector('.opt.sel');
      var need = sel && sel.getAttribute('data-need') === '1';
      var lv = root.querySelector('input[name="lv"]:checked');
      var pct = lv ? lv.value : '125';
      var practice = $('rP') ? $('rP').value.trim() : '';
      var evidence = $('rE') ? $('rE').value.trim() : '';
      if((IS_GOOGLE64_B1 || IS_GOOGLE64_B_AREA) && !MEMBER.token){
        if($('rImgInfo')) $('rImgInfo').textContent = '⚠ この課題の証跡は受講者用リンクからログインした状態で提出してください。現在は未提出です。';
        return;
      }
      if(reviewedEvidence && !pendingImg){
        if($('rImgInfo')) $('rImgInfo').textContent = '⚠ この実践は画像そのものの提出が必須です。URLや自己申告だけでは完了になりません。';
        if($('rDrop')){ $('rDrop').style.borderColor = '#ef5350'; $('rDrop').scrollIntoView({block:'center', behavior:'smooth'}); }
        return;
      }
      if(reviewedEvidence && !B1_EVIDENCE_API){
        if($('rImgInfo')) $('rImgInfo').textContent = '⚠ 証跡の提出は本番のクエストサイトで行ってください。現在は未提出です。';
        return;
      }
      // 不正抑止：実践125%以上は証拠（画像添付 or URL）必須。
      // ただしフォーム運用時は写真をフォーム側で受けるため、ここでは必須にしない。
      if(need && !FORM && !/^https?:\/\/.+/.test(evidence) && !pendingImg){
        if($('rImgInfo')) $('rImgInfo').textContent = SOFT
          ? '⚠ 写真がまだだよ。上の枠から写真・スクショを1枚えらんでね（URLでもOK）'
          : '⚠ 証拠がまだです。上の枠から写真・スクショを1枚つけてください（URLでも可）。';
        if($('rDrop')){ $('rDrop').style.borderColor = '#ef5350'; $('rDrop').scrollIntoView({block:'center', behavior:'smooth'}); }
        else { $('rE').style.borderColor = '#ef5350'; $('rE').focus(); }
        return;
      }
      submitReport({ pct: pct, practice: practice, evidence: evidence, img: pendingImg,
                     btn: $('submit'), label: (IS_GOOGLE64_B_AREA ? '送信' : SOFT ? '💛 この内容で報告する' : '🚀 この内容で報告する') });
    };
  }

  /* 送信処理は2つの報告画面で共通。
     画像があれば先にアップロードして証拠URLに変換するが、
     アップロードに失敗しても報告そのものは止めない（サーバー未対応でも前に進める）。 */
  function submitReport(o){
    var pct = o.pct, practice = o.practice || '', evidence = o.evidence || '';
    var pendingImg = o.img, btn = o.btn;
    {
      var score = (quizPct > 0) ? (answered + '/' + QUEST.quiz.length) : '';
      btn.disabled = true;
      // v16: 添付画像があれば先にアップロードして証拠URLに変換。
      //   ただしアップロードに失敗しても報告は止めない（サーバー未対応でも前に進める）。
      var imgFailed = false;
      var evidenceResult = null;
      var pre = Promise.resolve(evidence);
      if(pendingImg){
        btn.textContent = '📷 画像をアップロード中…';
        pre = uploadEvidence(pendingImg.dataUrl, pendingImg.name).then(function(j){
          if(B1_EVIDENCE_API && IS_GOOGLE64_REVIEWED_EVIDENCE){
            if(j && j.ok){ evidenceResult = j; return evidence; }
            throw new Error('evidence_judgement_failed');
          }
          if(j && j.ok && j.url) return evidence ? evidence + ' ' + j.url : j.url;
          imgFailed = true;
          if(IS_GOOGLE64_REVIEWED_EVIDENCE && Number(pct) >= 125) throw new Error('evidence_upload_failed');
          return evidence;
        }).catch(function(err){
          imgFailed = true;
          if(IS_GOOGLE64_REVIEWED_EVIDENCE && Number(pct) >= 125) throw err;
          return evidence;
        });
      }
      pre.then(function(ev){
        btn.textContent = '送信中…';
        if(window.MCQTrack){
          MCQTrack('report_sent', (CFG.goalId||'?') + ':' + QID + ':' + pct);
          if(imgFailed) MCQTrack('evidence_upload_fail', (CFG.goalId||'?') + ':' + QID);
        }
        var isReviewedEvidence = IS_GOOGLE64_REVIEWED_EVIDENCE && Number(pct) >= 125;
        var reportPct = isReviewedEvidence ? '0' : pct;
        var reportKind = isReviewedEvidence ? 'evidence_pending' : kindOf(pct);
        if(isReviewedEvidence && B1_EVIDENCE_API){
          if(!evidenceResult || !evidenceResult.ok) throw new Error('evidence_report_failed');
          sceneEvidenceResult(evidenceResult);
          return null;
        }
        return postReport(reportPct, practice, ev, reportKind, score).then(function(res){
          if(isReviewedEvidence){
            if(!res || !res.ok) throw new Error('evidence_report_failed');
            sceneEvidencePending(ev, res);
            return;
          }
          if(imgFailed && res) res.__imgFailed = true;   // 完了画面で軽く知らせる
          else if(imgFailed) res = { __imgFailed: true };
          if(!IS_CLAUDE64 || !CHARS || !res || res.ok !== true || !MEMBER.token){
            sceneDone(pct, practice, res, []);
            return;
          }
          function finish(){
            var update = function(){ return recordClaudeTitles(pct, res); };
            var awards = navigator.locks
              ? navigator.locks.request('mcq_claude64_report_' + verifiedMemberId, update)
              : Promise.resolve(update());
            return awards.catch(function(){ return []; }).then(function(titles){
              sceneDone(pct, practice, res, titles);
            });
          }
          return verifiedMemberId ? finish() : Promise.resolve(meReady).then(finish);
        });
      }).catch(function(){
        // ここに来るのは通信断など。報告自体が送れなかったときだけ再試行を促す。
        btn.disabled = false; btn.textContent = o.label || '報告する';
        if($('rImgInfo')) $('rImgInfo').textContent = (IS_GOOGLE64_B1 && Number(pct) >= 125)
          ? '⚠ 証跡をサーバーへ保存できなかったため、未提出のままです。完了・合格にはしていません。通信環境を確認して再提出してください。'
          : '⚠ 送信に失敗しました。通信環境をご確認のうえ、もう一度お試しください。';
      });
    }
  }

  function sceneEvidencePending(evidenceUrl, res){
    var lecturerReview = !!(res && res.status === 'lecturer_review');
    var heading = lecturerReview ? '提出済み・講師確認待ち' : '提出済み・未判定';
    var description = lecturerReview
      ? esc(res.reason || '画像の基本品質は確認できました。会話内容は講師確認待ちです。')
      : 'スクリーンショットはサーバーへ保存されました。現在この課題には自動判定サービスが接続されていないため、<b>確認済み・合格・125%達成にはしていません</b>。講師または判定機能の確認後に、次のいずれかへ更新します。';
    setStep(5);
    showStage(true); stageHero(false);
    say('証跡は受け付けた。だが、画像を付けただけでは合格ではない。判定結果を待とう。');
    render('<div style="text-align:center;border:2px solid #8cb6e8;border-radius:14px;padding:16px;background:#eef5ff">'
      + '<div style="font-size:2rem">🕒</div><h2 style="font-size:1.12rem;margin:6px 0">' + heading + '</h2>'
      + '<div style="font-size:.86rem;line-height:1.8;text-align:left">' + description + '</div>'
      + (lecturerReview ? '<div style="font-size:.78rem;line-height:1.7;text-align:left;margin-top:8px"><b>この時点では合格・125%達成にはなりません。</b></div>' : '')
      + '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:12px 0;font-size:.78rem">'
      + '<div style="padding:8px;border-radius:9px;background:#fff">✅ 確認済み</div><div style="padding:8px;border-radius:9px;background:#fff">🔁 要再提出</div>'
      + '<div style="padding:8px;border-radius:9px;background:#fff">👩‍🏫 講師確認</div><div style="padding:8px;border-radius:9px;background:#fff">🕒 判定中</div></div>'
      + '<div style="font-size:.76rem;color:#456;line-height:1.7;text-align:left">完成見本そのもの、不鮮明、必要な会話が写っていない場合は要再提出です。クイズ点数とは別に管理します。</div>'
      + '</div><a class="btn btn-primary" href="town.html?a=' + AREA + '" style="margin-top:14px">🏘 街にもどる</a>');
  }

  function sceneEvidenceResult(res){
    if(res.status !== 'resubmit'){
      sceneEvidencePending('', res);
      return;
    }
    setStep(5);
    showStage(true); stageHero(false);
    say('証跡は保存したが、このままでは確認できない。再提出しよう。');
    render('<div style="text-align:center;border:2px solid #e4a43a;border-radius:14px;padding:16px;background:#fff8e8">'
      + '<div style="font-size:2rem">🔁</div><h2 style="font-size:1.12rem;margin:6px 0">要再提出</h2>'
      + '<div style="font-size:.86rem;line-height:1.8;text-align:left">' + esc(res.reason || '画像を確認できませんでした。') + '</div>'
      + '<div style="font-size:.76rem;color:#654;line-height:1.7;text-align:left;margin-top:8px">完成見本ではなく、自分の会話画面で、依頼・確認質問・修正指示・完成版が読める画像を用意してください。</div>'
      + '</div><button class="btn btn-primary" id="retryEvidence" style="margin-top:14px">📷 別の画像で再提出</button>');
    $('retryEvidence').onclick = function(){ sceneReportPractice(false); };
  }

  // v3: 討伐演出（EXP・ご褒美・称号・討伐ムービープロンプト・記録タイム）
  /* ── v18: α用おまけ ──────────────────────────────────
     ④ 各マスクリア → 先生（チャッピー等）のワンポイントアドバイス（動画枠つき）
     ⑤ エリア全クリア（A1〜A8を報告完了）→ 記念写真／記念動画の生成おまけ
        ・なかよし度（getBond）で先生の表情・行動が変わる
        ・書き込んだ感想を呪文に織り込む／card.htmlでカード作成へ誘導
     β/γ は従来どおり（bondMovie フラグでα限定） */
  function clearKey(){ return 'mcq_cleared_' + (CFG.goalId || 'x'); }
  function getCleared(){ try{ return JSON.parse(MCQTrialStorage.getItem(clearKey()) || '[]') || []; }catch(e){ return []; } }
  function recordClear(qid){
    var a = getCleared();
    if(a.indexOf(qid) < 0){ a.push(qid); try{ MCQTrialStorage.setItem(clearKey(), JSON.stringify(a)); }catch(e){} }
  }
  function areaCleared(area){
    var a = getCleared();
    for(var n=1; n<=8; n++){ if(a.indexOf(area + n) < 0) return false; }
    return true;
  }
  function adviceVideoPrompt(text){
    return '【ワンポイントアドバイス動画・8秒】参照画像：' + (CH.name || '先生') + '（' + (CH.title || '') + '）。\n'
      + '現代日本のAIセミナールームで、' + (CH.name || '先生') + 'がカメラ（見ている人）に向かって、'
      + 'かわいい仕草（首をかしげる・前足をちょこんと挙げる）でワンポイントアドバイスをする。\n'
      + 'セリフ：「' + text + '」\n'
      + '水彩絵本調のあたたかいアニメーション、やさしい笑顔、8秒。文字・ロゴ・実在ブランドは描かない。';
  }
  function adviceBlock(){
    var ad = (window.MCQ_ADVICE || {})[QID] || {};
    var text = String(ad.text || L.done.replace('{pct}', achieved)).replace(/\{memberName\}/g, memberLabel());
    var col = CH.color || '#10a37f';
    var h = '<div style="background:#f0faf5;border:1.5px solid #b9e6cf;border-radius:14px;padding:12px 14px;margin-top:12px">'
      + '<div style="display:flex;gap:10px;align-items:flex-start">'
      + (CH.img
          ? '<img src="' + esc(CH.img) + '" alt="" style="width:46px;height:46px;border-radius:50%;object-fit:cover;border:2px solid ' + col + ';flex:none">'
          : '<span style="font-size:2rem;flex:none">' + (CH.emoji || '🐕') + '</span>')
      + '<div><div style="font-weight:900;color:' + col + ';font-size:.82rem;margin-bottom:2px">💡 ' + esc(CH.name || '先生') + 'のワンポイント</div>'
      + '<div style="font-size:.92rem;line-height:1.75">' + esc(text) + '</div></div></div>';
    if(ad.video){
      h += '<video src="' + esc(ad.video) + '" controls playsinline preload="metadata" style="width:100%;border-radius:10px;margin-top:10px;background:#000"></video>';
    }
    h += '</div>';
    return h;
  }
  /* なかよし度で先生の表情・行動を分岐（記念生成の呪文に差し込む） */
  function bondScene(bond){
    var nm = CH.name || '先生';
    if(bond >= 100) return { rel:'親友', face: nm + 'は満面の笑みで、うれしくてたまらない様子。挑戦者にぴょんと飛びついて頬をすり寄せ、ふたりはおそろいのポーズをとる', extra:'まわりに金色の光の粒とちいさなハートがふわりと舞う' };
    if(bond >= 70)  return { rel:'大の仲良し', face: nm + 'はうれしそうに目を細め、しっぽを大きく振って挑戦者にぴったり寄り添う', extra:'やわらかな夕日の光に包まれる' };
    if(bond >= 40)  return { rel:'なかよし', face: nm + 'はにこにこ笑顔で、挑戦者のとなりにちょこんと並ぶ', extra:'あたたかい室内のあかりに照らされる' };
    return { rel:'これからよろしく', face: nm + 'はちょっと照れたように、半歩だけ距離をおいてはにかむ', extra:'静かな夕方のひかりがさしこむ' };
  }
  function memorialPrompts(practice, impression, bond){
    var card = {}; try{ card = JSON.parse(MCQTrialStorage.getItem('mcq_card_beta') || '{}'); }catch(e){}
    var heroName = card.name || MEMBER.name || '挑戦者';
    var nm = CH.name || '先生';
    var bs = bondScene(bond);
    var areaName = (window.MCQ_AREAS && window.MCQ_AREAS[AREA] && window.MCQ_AREAS[AREA].town) || 'このルーム';
    var feel = (impression && impression.trim()) ? impression.trim()
             : ((practice && practice.trim()) ? practice.trim() : 'ここまで学んできたこと');
    var refs = '（参照画像2枚を添付：①自分の挑戦者カード（アバター）画像 ②' + nm + 'の画像）';
    var common = '主役は' + nm + 'ではなく、対話してきた' + heroName + 'さん自身。'
      + 'これは「' + areaName + '」（A1〜A8）を巡り終えた記念。ふたりのなかよし度は「' + bs.rel + '」。\n'
      + heroName + 'さんの今の気持ち：「' + feel + '」が、やさしくにじむ。\n';
    var image = '【記念写真】（1枚画像）' + refs + '\n\n'
      + '現代日本のAIセミナールームで、「' + areaName + '」を巡り終えた記念のツーショット。\n'
      + heroName + '（参照画像①準拠）と' + nm + '（参照画像②準拠）が並んで写る。\n'
      + bs.face + '。' + bs.extra + '。\n'
      + common
      + '水彩絵本調、あたたかいパステルカラー、やさしい表情。文字・ロゴ・実在ブランドは描かない。';
    var movie = '【記念動画】（8秒）' + refs + '\n\n'
      + '夕暮れのAIセミナールーム。「' + areaName + '」を巡り終えた' + heroName + '（参照画像①準拠）と' + nm + '（参照画像②準拠）。\n'
      + bs.face + '。' + bs.extra + '。\n'
      + 'ふたりでカメラのほうを向いて、記念の一枚を撮るように笑い合う。最後に' + nm + 'がちょこんと前足を挙げてポーズ。\n'
      + common
      + '水彩絵本調のあたたかいアニメーション、やさしく静かな余韻、8秒。文字・ロゴ・実在ブランドは描かない。';
    return { image: image, movie: movie, rel: bs.rel };
  }
  function memorialBlock(practice){
    var bond = getBond();
    var mp = memorialPrompts(practice, '', bond);
    var nm = CH.name || '先生';
    return '<div style="background:linear-gradient(160deg,#123a2b,#0f2f4a);color:#eef4ff;border-radius:14px;padding:13px 14px;margin-top:14px">'
      + '<div style="text-align:center;font-size:1.8rem">🎉🏅</div>'
      + '<div style="text-align:center;font-weight:900;font-size:1.05rem;margin:2px 0 6px">' + esc(nm) + 'のルーム、ぜんぶクリア！記念にのこそう</div>'
      + '<div style="font-size:.8rem;opacity:.9;line-height:1.7;margin-bottom:9px">'
      +   'A1〜A8をやりきった、おめでとうワン！🐾 いまの' + esc(nm) + 'は「<b>' + esc(mp.rel) + '</b>」——きみとの<b>なかよし度</b>で、写真の中の表情がちょっと変わるんだ。<br>'
      +   'よかったら、今日の気持ちをひとこと書いてね。その言葉が記念の作品にそっと織り込まれるよ。</div>'
      + '<textarea id="memImp" placeholder="例：最初はこわかったけど、話しかけるのが楽しくなった！" style="width:100%;min-height:56px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;padding:9px 11px;font-family:inherit;font-size:.86rem"></textarea>'
      + '<div style="font-size:.78rem;opacity:.8;margin:9px 0 5px">下の呪文をコピーして、<b>①自分のアバター画像</b>と<b>②' + esc(nm) + 'の画像</b>を添えて生成AIへ。写真・動画、好きな方でどうぞ。</div>'
      + '<div style="font-weight:800;font-size:.78rem;margin-top:6px">🖼 記念写真の呪文（1枚画像）</div>'
      + '<pre id="mpImage" style="white-space:pre-wrap;font-size:.77rem;line-height:1.6;background:#071726;border-radius:8px;padding:10px;max-height:150px;overflow:auto">' + esc(mp.image) + '</pre>'
      + '<div style="font-weight:800;font-size:.78rem;margin-top:8px">🎬 記念動画の呪文（8秒）</div>'
      + '<pre id="mpMovie" style="white-space:pre-wrap;font-size:.77rem;line-height:1.6;background:#071726;border-radius:8px;padding:10px;max-height:150px;overflow:auto">' + esc(mp.movie) + '</pre>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px">'
      +   '<button class="btn btn-primary" id="cpMpImage" style="font-size:.82rem">📋 写真の呪文をコピー</button>'
      +   '<button class="btn btn-primary" id="cpMpMovie" style="font-size:.82rem">📋 動画の呪文をコピー</button>'
      + '</div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'
      +   '<a class="btn btn-ghost" id="dlBoss" href="' + esc(CH.tachie || CH.img || '') + '" download="' + esc(nm) + '.png" style="font-size:.82rem">🐕 ' + esc(nm) + 'の画像をDL</a>'
      +   '<button class="btn btn-ghost" id="dlAvatar" style="font-size:.82rem">🃏 自分のアバター画像をDL</button>'
      +   '<a class="btn btn-ghost" href="../../card.html" target="_blank" rel="noopener" style="font-size:.82rem">🎴 カードを作る／作り直す</a>'
      +   '<a class="btn btn-blue" href="https://gemini.google.com/" target="_blank" rel="noopener" style="font-size:.82rem">🪄 生成AIをひらく</a>'
      + '</div>'
      + '<div style="font-size:.72rem;opacity:.7;margin-top:8px">🎴 まだ自分のカードが無い人は「カードを作る」から先に作って保存してね（アバター画像が呪文に使えるようになるよ）。</div>'
      + '</div>';
  }

  function recordClaudeTitles(pct, res){
    if(!verifiedMemberId) return [];
    try{
      // 同じブラウザーの別会員・別コースの報告を混ぜない。
      var suffix = CFG.goalId + ':' + encodeURIComponent(verifiedMemberId);
      var bestKey = 'mcq_best_pct_' + suffix;
      var best = JSON.parse(MCQTrialStorage.getItem(bestKey) || '{}');
      if(!best || typeof best !== 'object' || Array.isArray(best)) return [];
      var value = Number(pct);
      if(Number.isFinite(value) && value > (Number(best[QID]) || 0)){
        best[QID] = value;
        MCQTrialStorage.setItem(bestKey, JSON.stringify(best));
      }
      var h8 = scripts.H8;
      var entries = h8 && h8.outro && h8.outro.extraTitleAwards;
      if(!Array.isArray(entries)) return [];
      var awardKey = 'mcq_title_awarded_' + suffix;
      var awarded = JSON.parse(MCQTrialStorage.getItem(awardKey) || '[]');
      if(!Array.isArray(awarded)) return [];
      var cleared = getCleared();
      if(value >= 100) cleared = cleared.concat(QID);
      var ids = 'ABCDEFGH'.split('').reduce(function(list, area){
        for(var i = 1; i <= 8; i++) list.push(area + i);
        return list;
      }, []);
      var selected = entries.filter(function(award){
        if(!award || awarded.indexOf(award.key) >= 0) return false;
        if(award.key === 'kurouto') return ids.every(function(id){ return cleared.indexOf(id) >= 0; });
        return award.key === 'kuromaku' && ids.every(function(id){ return Number(best[id]) >= 150; });
      });
      if(selected.length){
        MCQTrialStorage.setItem(awardKey, JSON.stringify(awarded.concat(selected.map(function(award){ return award.key; }))));
      }
      return selected.filter(function(award){ return award.name !== res.title; });
    }catch(e){ return []; }
  }

  function titleSpeech(text){
    return String(text || '').replace(/\{memberName\}/g, function(){ return memberLabel(); });
  }

  function evoPromptHtml(res, scoreBefore, justFinishedArea, freshAreaClear){
    try{
      var evo = window.MCQ_EVOLVE, prompts = window.MCQ_EVOLVE_PROMPTS;
      if(!CHARS || !evo || !prompts || !prompts[AREA] || !evo.available()) return '';
      var cached = JSON.parse(MCQTrialStorage.getItem('mcq_me_cache') || 'null');
      var known = cached && Array.isArray(cached.rewards) ? cached.rewards : [];
      var last = scripts[AREA + '8'];
      var outro = last && last.outro || {};
      evo.setLastArea(AREA);
      var context = {
        area: AREA, rewards: res && res.ok && res.rewards || [],
        knownNames: known.map(function(reward){ return reward.rewardName; }),
        scoreBefore: scoreBefore, scoreAfter: localScore(), justFinishedArea: justFinishedArea,
        freshAreaClear: freshAreaClear, titleAward: outro.titleAward,
        evolveSay: outro.evolveSay, memberName: memberLabel()
      };
      var pick = evo.pickScenes(prompts, context);
      if(!pick.lines.length) return '';
      var button = pick.showButton && (API && MEMBER.token
        ? '<button type="button" class="btn btn-blue" id="claudeEvolve">' + esc(prompts.common.button) + '</button>'
        : '<small>' + esc(prompts.common.needLogin) + '</small>');
      return '<section id="claudeEvolvePrompt" class="choice" style="display:block;margin-top:10px;overflow-wrap:anywhere">'
        + '<b>' + esc(prompts[AREA].character) + '</b>'
        + pick.lines.map(function(line){
          var title = line.scene === 'title' && (!res || res.title !== line.name)
            ? '<strong>👑 称号『' + esc(line.name) + '』（' + esc(line.yomi) + '）</strong><br>' : '';
          return '<p>' + title + esc(line.text) + '</p>';
        }).join('') + (button || '') + '<div id="claudeEvolveStatus" role="status"></div></section>';
    }catch(e){ return ''; }
  }

  function wireClaudeEvolve(res){
    var button = $('claudeEvolve');
    if(!button) return;
    var status = $('claudeEvolveStatus');
    var evo = window.MCQ_EVOLVE, prompts = window.MCQ_EVOLVE_PROMPTS, common = prompts.common;
    button.onclick = async function(){
      if(button.disabled || !confirm(common.confirm)) return;
      button.disabled = true;
      status.textContent = common.working;
      try{
        var body = new URLSearchParams({action:'evolve', token:MEMBER.token});
        var response = await fetch(API, {
          method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
          body:body.toString()
        });
        var result = await response.json();
        if(result && result.ok){
          var cache = null, fresh = null;
          try{ cache = JSON.parse(MCQTrialStorage.getItem('mcq_me_cache') || 'null'); }catch(e){}
          try{
            var me = await fetch(API + '?action=me&token=' + encodeURIComponent(MEMBER.token));
            fresh = await me.json();
          }catch(e){}
          var rewards = fresh && fresh.ok && Array.isArray(fresh.rewards) ? fresh.rewards
            : (cache && Array.isArray(cache.rewards) ? cache.rewards : []).concat(res && res.rewards || []);
          var names = rewards.filter(Boolean).map(function(reward){ return reward.rewardName; });
          evo.markEvolved(evo.materialsNow({cleared:getCleared(), score:localScore(), rewardNames:names}));
          status.textContent = common.done;
          if(typeof result.avatarUrl === 'string' && /^https?:\/\//i.test(result.avatarUrl)){
            var image = document.createElement('img');
            image.src = result.avatarUrl; image.alt = '進化したアバター';
            image.style.cssText = 'display:block;width:96px;height:auto;margin:8px auto';
            status.appendChild(image);
          }
          var link = document.createElement('a');
          link.href = 'index.html'; link.className = 'btn btn-ghost'; link.textContent = common.boardLink;
          status.appendChild(link);
          button.hidden = true;
        }else if(evo.isLimitReply(result)){
          var limit = evo.limitLine(prompts);
          status.textContent = limit.character + '　' + limit.text;
        }else{
          status.textContent = '⚠ ' + (result && (result.message || result.error) || '進化に失敗しました');
        }
      }catch(e){ status.textContent = '⚠ 通信エラー'; }
      finally{ if(!button.hidden) button.disabled = false; }
    };
  }

  function sceneDone(pct, practice, res, extraTitles){
    setStep(5);
    showStage(true); stageHero(false);
    say(L.done.replace('{pct}', pct));

    // 🏅 スコア＆記録タイム計算
    var quizDone = (quizPct > 0);
    var noMiss = quizDone && QUIZ_MISS === 0;
    var basePt = (function(n){ n=Number(n)||0;
      if(n>=200)return 300; if(n>=150)return 250; if(n>=125)return 225;
      if(n>=100)return 100; if(n>=75)return 75; return 0; })(pct);
    var pt = basePt + (noMiss ? 50 : 0);
    var scoreBefore = IS_CLAUDE64 ? localScore() : 0;
    addLocalScore(pt);
    var hudS = document.getElementById('hudScore'); if(hudS) hudS.textContent = localScore();
    var elapsed = Math.round((Date.now() - QUEST_T0) / 1000);
    var rec = elapsed + QUIZ_MISS * 600;
    function fmt(s){ return Math.floor(s/60) + ':' + ('0' + (s%60)).slice(-2); }

    // v9: ⚡上位プランのルートで達成した記録（街ページの⚡表示・照合用）
    var doneRoute = ROUTES ? currentRoute() : '';
    if(doneRoute === 'spark'){
      try{
        var sk = 'mcq_spark_done_' + (CFG.goalId||'x');
        var arr = JSON.parse(MCQTrialStorage.getItem(sk) || '[]');
        if(arr.indexOf(QID) < 0){ arr.push(QID); MCQTrialStorage.setItem(sk, JSON.stringify(arr)); }
      }catch(e){}
    }

    var html = '<div style="text-align:center;font-size:3rem">🎊</div>'
      + '<div style="text-align:center;font-weight:900;font-size:1.3rem;margin:4px 0">' + pct + '% で報告完了！</div>'
      + (doneRoute
        ? '<div style="text-align:center;margin:2px 0"><span style="display:inline-block;border-radius:999px;padding:3px 14px;font-weight:900;font-size:.8rem;'
          + (doneRoute === 'spark'
            ? 'background:#fff3e0;border:1.5px solid #ffa726;color:#e65100">⚡ 上位プランのルートで達成！'
            : 'background:#e8f5e9;border:1.5px solid #66bb6a;color:#2e7d32">🆓 無料ルートで達成！')
          + '</span></div>'
        : '')
      + '<div style="text-align:center;margin:6px 0">'
      +   '<span style="display:inline-block;background:#fff8e1;border:1.5px solid #f0c36d;border-radius:999px;padding:4px 16px;font-weight:900;color:#9c6f08">🏆 +' + pt + 'pt</span>'
      +   (noMiss ? ' <span style="display:inline-block;background:#e8f5e9;border:1.5px solid #66bb6a;border-radius:999px;padding:4px 16px;font-weight:900;color:#2e7d32">⭐ ノーミス達成！ +50pt込</span>' : '')
      + '</div>'
      // v20: 🏆の内訳をきちんとフィードバック（右上のポイントが何で増えたか分かるように）
      + '<div style="text-align:center;font-size:.8rem;color:var(--muted)">内訳：達成' + pct + '% → ' + basePt + 'pt' + (noMiss ? ' ＋ ノーミスボーナス50pt' : '') + '</div>'
      + (quizDone
        ? '<div style="text-align:center;font-size:.85rem;color:var(--muted)">⏱ 記録タイム <b>' + fmt(rec) + '</b>'
          + (QUIZ_MISS > 0 ? '（実測 ' + fmt(elapsed) + ' ＋ ミス' + QUIZ_MISS + '回 ×10分）' : '（ノーミス・実測どおり！）')
          + (QUIZ_MISS === 0 && rec <= 300 ? '<br><b style="color:#e65100">⚡ この速さは見事！マス覇者（最速記録）を狙えるぞ</b>' : '')
          + '</div>'
        : '');

    // 本体GAS連携時の戦果表示
    if(res && res.ok){
      if(res.promoted && res.expGained){
        html += '<div style="text-align:center;font-weight:900;color:#2e7d32;font-size:1.1rem;margin:4px 0">'
              + '✨ 達成！ +' + res.expGained + ' EXP 獲得！</div>';
      }
      if(res.rewards && res.rewards.length){
        res.rewards.forEach(function(rw){
          html += '<div style="display:flex;gap:10px;align-items:center;background:#fff8e1;border:1.5px solid #f0c36d;border-radius:12px;padding:10px 12px;margin:6px 0">'
            + (rw.imageUrl ? '<img src="' + esc(rw.imageUrl) + '" style="width:56px;height:56px;object-fit:cover;border-radius:8px" alt="">' : '<span style="font-size:2rem">🎁</span>')
            + '<div><b>お土産を解放！『' + esc(rw.rewardName) + '』</b>'
            + (rw.prefecture ? '<br><small>' + esc(rw.prefecture) + 'の銘品</small>' : '')
            + '</div></div>';
        });
      }
      if(res.title){
        html += '<div style="text-align:center;font-weight:900;color:#b8860b;margin:6px 0">'
              + '👑 称号獲得！『' + esc(res.title) + '』</div>';
      }
    } else {
      html += '<div style="text-align:center;color:var(--muted);font-size:.9rem">'
        + esc(MEMBER.name ? MEMBER.name + ' さんの活動として記録されました' : 'あなたの活動が記録に加わりました') + '</div>';
    }

    // v16: 画像は保存できなかったが報告は通したとき、そっと知らせる（報告はブロックしない）
    if(res && res.__imgFailed){
      html += '<div style="background:#fff8e1;border:1px solid #f0c36d;border-radius:10px;padding:8px 12px;margin-top:8px;font-size:.78rem;color:#8a6d1a">'
        + '📷 報告は受け付けました。ただし添付画像は今回サーバーに保存できませんでした（管理者の画像保存設定が未完了の可能性）。証拠を残したい場合は、スクショをドライブ等に上げてURLで再報告してください。</div>';
    }

    // v18: 実践報告フォームの写真提出リマインド（未提出でも記録は済んでいる）
    if(FORM && Number(pct) >= 125){
      html += '<div style="background:#e8f4ff;border:1.5px solid #90c2f0;border-radius:12px;padding:10px 12px;margin-top:10px">'
        + '<div style="font-weight:800;color:#33608f;font-size:.86rem;margin-bottom:6px">📷 写真の提出、まだの人はこちらから</div>'
        + '<a class="btn btn-blue" href="' + esc(buildFormUrl(pct)) + '" target="_blank" rel="noopener" style="width:100%">写真をつけて報告フォームへ</a>'
        + '<div style="font-size:.76rem;color:#33608f;margin-top:6px">判定コメントはチャットに届きます。ゲームの記録・ポイントはこの画面で反映ずみです。</div>'
        + '</div>';
    }

    /* ── v35: エンディングは「エリア8マス完走」だけ ──────────────
       これまでは1マス100%のたびに討伐ムービーの呪文とサイドストーリーを出していた。
       毎回フィナーレが来ると「1回目は面白いが、2回目からは邪魔」になる（塾長指摘 2026-08-03）。
       元の仕様どおり、エリアを走り切ったときだけの特別な演出に戻す。
       マスのクリア記録は全ステージで残す（今まではα専用だった）。 */
    var areaBefore = IS_CLAUDE64 && areaCleared(AREA);
    if(Number(pct) >= 100) recordClear(QID);
    var justFinishedArea = areaCleared(AREA);
    if(IS_CLAUDE64){
      html += evoPromptHtml(res, scoreBefore, justFinishedArea, justFinishedArea && !areaBefore);
      extraTitles.forEach(function(award){
        html += '<section class="choice" style="display:block;margin-top:10px;overflow-wrap:anywhere">'
          + '<strong>🎖 やり込み称号『' + esc(award.name) + '』（' + esc(award.yomi) + '）</strong>'
          + '<p>' + esc(titleSpeech(award.say)) + '</p></section>';
      });
    }

    if(CFG.bondMovie){
      // ④ 先生のワンポイントアドバイス（動画があれば動画も）
      html += adviceBlock();
      // ⑤ エリア全マスクリアで記念生成おまけを解放
      if(justFinishedArea) html += memorialBlock(practice);
    } else if(justFinishedArea){
      var rewardName = (res && res.rewards && res.rewards[0]) ? res.rewards[0].rewardName : '';
      var bp = battlePrompt(pct, practice, rewardName);
      html += '<div style="background:#0f1740;color:#eef4ff;border-radius:12px;padding:11px 13px;margin-top:12px">'
        + '<div style="font-weight:900;margin-bottom:6px">🎬 エリア' + AREA + ' 完走！ 継承ムービーを作ろう（あなたが主役！）</div>'
        + '<div style="font-size:.8rem;opacity:.85;margin-bottom:8px">8マスすべてを走り切った人だけの特典です。'
        + esc(CH.name || '主') + 'を倒すのではなく、<b>その型を受け継いで融合する</b>8秒の映像。<br>'
        + '呪文をコピーして動画AIに貼り、<b>①自分のアバター</b>・<b>②' + esc(CH.name || '主') + 'の画像</b>・<b>③挑戦者カード</b>を添付するだけ。'
        + '<br>🃏カードの3つの力を設定していると、<b>いちばん高い力に合わせて技の色と融合の見え方が変わります</b>。</div>'
        + '<pre id="bpText" style="white-space:pre-wrap;font-size:.78rem;line-height:1.6;background:#080d24;border-radius:8px;padding:10px;max-height:180px;overflow:auto">' + esc(bp) + '</pre>'
        + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'
        + '<button class="btn btn-primary" id="cpBp" style="font-size:.85rem">📋 呪文をコピー</button>'
        + '<a class="btn btn-blue" href="https://gemini.google.com/" target="_blank" rel="noopener" style="font-size:.85rem">🪄 Geminiで生成</a>'
        + '<a class="btn btn-ghost" href="' + esc(bossImgUrl()) + '" target="_blank" rel="noopener" style="font-size:.85rem">🖼 ボス画像を開く</a>'
        + '</div></div>';
    } else if(Number(pct) >= 100){
      // 途中のマスは「あと何マスで完走か」だけ静かに出す
      var doneN = 0, cl = getCleared();
      for(var dn = 1; dn <= 8; dn++) if(cl.indexOf(AREA + dn) >= 0) doneN++;
      html += '<div style="text-align:center;font-size:.84rem;color:var(--muted);margin-top:10px">'
        + 'このエリア ' + doneN + ' / 8 マス。'
        + (doneN >= 8 ? '' : '<b>あと' + (8 - doneN) + 'マスで完走です。</b>') + '</div>';
    }

    // 🖼 アバターを本体に登録（ランキング・Chatにも反映）
    var hasLocalAvatar = false;
    try{ hasLocalAvatar = !!MCQTrialStorage.getItem('mcq_avatar_beta'); }catch(e){}
    if(hasLocalAvatar && API && MEMBER.token){
      html += '<button class="btn btn-ghost" id="setAvatar" style="margin-top:10px">🖼 このアバターをランキング・Chatにも登録する</button>';
    }

    /* v35: サイドストーリーもエリア完走時だけ。毎回出すとエンディングの重みが無くなる。 */
    var ed = (CH.endingVideo && justFinishedArea)
      ? '<a class="btn btn-blue" href="' + esc(CH.endingVideo) + '" target="_blank" rel="noopener" style="margin-top:10px">🎬 エリア' + AREA + ' エンディングを見る</a>' : '';
    html += ed
      + '<a class="btn btn-primary" href="town.html?a=' + AREA + '" style="margin-top:14px">🏘 街にもどる（次のクエストへ）</a>'
      + '<a class="btn btn-ghost" href="index.html">🧩 全体マップ（マンダラ盤面）</a>'
      + '<button class="btn btn-ghost" id="again">このクエストを最初から</button>';
    render(html);
    if(IS_CLAUDE64) wireClaudeEvolve(res);

    var setAv = $('setAvatar');
    if(setAv) setAv.onclick = function(){
      setAv.disabled = true; setAv.textContent = '🖼 登録中…';
      var b64 = '';
      try{ b64 = MCQTrialStorage.getItem('mcq_avatar_beta') || ''; }catch(e){}
      var body = new URLSearchParams({ action:'saveAvatar', token: MEMBER.token, imageBase64: b64 });
      fetch(API, { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'}, body: body.toString() })
        .then(function(r){ return r.json(); })
        .then(function(j){
          setAv.textContent = (j && j.ok) ? '✅ 登録しました！ランキングにも反映されます' : '⚠ ' + ((j && j.error) || '登録失敗');
        }).catch(function(){ setAv.textContent = '⚠ 通信エラー'; });
    };
    if($('cpBp')) $('cpBp').onclick = function(){
      var t = $('bpText').textContent;
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function(){
        $('cpBp').textContent = '✅ コピーしました！';
      }).catch(function(){ $('cpBp').textContent = '⚠ 手動で選択してコピーしてください'; });
    };
    // v11: 絆ムービー／イラストのコピー＆アバターDL
    function wireCopy(btnId, preId, label){
      var b = $(btnId); if(!b) return;
      b.onclick = function(){
        var t = $(preId).textContent;
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function(){
          b.textContent = '✅ コピーしました！';
        }).catch(function(){ b.textContent = '⚠ 手動で選択してコピーしてください'; });
      };
    }
    // v18: 記念写真／記念動画のコピー＆感想の呪文への反映
    wireCopy('cpMpImage', 'mpImage');
    wireCopy('cpMpMovie', 'mpMovie');
    var memImp = $('memImp');
    if(memImp) memImp.oninput = function(){
      var mp = memorialPrompts(practice, memImp.value, getBond());
      if($('mpImage')) $('mpImage').textContent = mp.image;
      if($('mpMovie')) $('mpMovie').textContent = mp.movie;
    };
    if($('dlAvatar')) $('dlAvatar').onclick = function(){
      var b64 = '';
      try{ b64 = MCQTrialStorage.getItem('mcq_avatar_beta') || ''; }catch(e){}
      if(!b64){
        $('dlAvatar').textContent = '🎴 まず「カードを作る」でカードを保存してね';
        return;
      }
      var a = document.createElement('a');
      a.href = b64.indexOf('data:') === 0 ? b64 : 'data:image/png;base64,' + b64;
      a.download = 'avatar.png';
      document.body.appendChild(a); a.click(); a.remove();
      $('dlAvatar').textContent = '✅ 保存しました！';
    };
    $('again').onclick = function(){ answered = 0; quizPct = 0; achieved = 0; sceneIntro(); };
  }

  /* 要点ページを見終えた場合だけ、説明を重ねず5問クイズから再開する。 */
  if(new URLSearchParams(location.search).get('start') === 'quiz' && (IS_CLAUDE64 || URLS.summaryPage)){
    achieved = 50; answered = 0; ORDER = null; MISSED = []; sceneQuiz(0);
  } else {
    sceneIntro();
  }
  if(window.MCQTrack) MCQTrack('quest_view', (CFG.goalId||'?') + ':' + QID);
})();
