/* エージェント編64 称号・経験値・進捗管理（ゲーム側データ。教材本文 data/cells.json とは分離）
   記録はこの端末のブラウザのみ（localStorage: agent64_progress_v1）。ログイン不要。 */
(function(){
  'use strict';
  var KEY = 'agent64_progress_v1';
  var AREAS = ['A','B','C','D','E','F','G','H'];
  var XP = { video: 3, slide: 3, quiz: 5, perfect: 30, done: 10, area: 50 };
  var TITLES = [
    { min: 0,  name: 'AI実践はじめの一歩',       img: 'sq_reika_normal.jpg', praise: 'ようこそ！ここから、いっしょに始めましょう。' },
    { min: 1,  name: '最初の1マス達成',          img: 'sq_reika_cheer.jpg',  praise: '最初の1マス、クリアおめでとう！この調子で進みましょう。' },
    { min: 8,  name: 'AIの土台マスター',         img: 'sq_reika_cheer.jpg',  praise: '8マス達成！AIに頼む基本がしっかり身についてきたわね。' },
    { min: 16, name: '整理と共有の達人',         img: 'sq_reika_cheer.jpg',  praise: '16マス達成！ファイルや情報の整え方がぐんと上手になったわ。' },
    { min: 24, name: 'まとめ上手の相棒',         img: 'sq_reika_cheer.jpg',  praise: '24マス達成！長い資料もAIと手早くまとめられるわね。' },
    { min: 32, name: '折り返し突破の探求者',     img: 'sq_reika_cheer.jpg',  praise: '32マス達成！ちょうど半分よ。調べて考える力がついてきたわね。' },
    { min: 40, name: '伝える力のクリエイター',   img: 'sq_reika_cheer.jpg',  praise: '40マス達成！書く・作る仕事がどんどん楽しくなるわね。' },
    { min: 48, name: 'データと予定の司令塔',     img: 'sq_reika_cheer.jpg',  praise: '48マス達成！表や予定の管理もAIに任せられるようになってきたわ。' },
    { min: 56, name: '自動化の仕掛け人',         img: 'sq_reika_cheer.jpg',  praise: '56マス達成！自分専用AIと自動化まで見えてきたわね。あと少しよ！' },
    { min: 64, name: 'エージェント編64 制覇マスター', img: 'sq_reika_cheer.jpg', praise: '全64マス達成！今日からあなたが、AIに仕事を任せる実践マスターよ。' }
  ];

  function load(){
    try{
      var raw = localStorage.getItem(KEY);
      var d = raw ? JSON.parse(raw) : null;
      if(!d || typeof d !== 'object') d = {};
      if(!d.cells || typeof d.cells !== 'object') d.cells = {};
      if(d.view !== 'list') d.view = 'board';
      return d;
    }catch(e){
      return { cells: {}, view: 'board' };
    }
  }
  function save(d){
    try{ localStorage.setItem(KEY, JSON.stringify(d)); }catch(e){}
  }
  function calc(data){
    var d = data || load();
    var cells = d.cells || {};
    var doneCount = 0, xp = 0;
    var areaDone = {};
    for(var a = 0; a < AREAS.length; a++){
      var area = AREAS[a], cnt = 0;
      for(var n = 1; n <= 8; n++){
        var id = area + n;
        var st = cells[id];
        if(!st) continue;
        if(st.video) xp += XP.video;
        if(st.slide) xp += XP.slide;
        if(st.quizBest > 0) xp += Math.min(5, st.quizBest) * XP.quiz;
        if(st.perfect) xp += XP.perfect;
        if(st.done){ doneCount++; cnt++; xp += XP.done; }
      }
      areaDone[area] = cnt;
      if(cnt === 8) xp += XP.area;
    }
    var titleIdx = 0;
    for(var i = 0; i < TITLES.length; i++){
      if(doneCount >= TITLES[i].min) titleIdx = i;
    }
    var nextTitle = (titleIdx + 1 < TITLES.length) ? TITLES[titleIdx + 1] : null;
    return {
      doneCount: doneCount,
      total: 64,
      xp: xp,
      areaDone: areaDone,
      titleIdx: titleIdx,
      title: TITLES[titleIdx],
      nextTitle: nextTitle,
      data: d
    };
  }
  function markCell(id, patch){
    var d = load();
    var cur = d.cells[id] || {};
    if(patch.video) cur.video = true;
    if(patch.slide) cur.slide = true;
    if(typeof patch.quizBest === 'number'){
      cur.quizBest = Math.max(cur.quizBest || 0, patch.quizBest);
    }
    if(patch.perfect) cur.perfect = true;
    if(typeof patch.done === 'boolean') cur.done = patch.done;
    cur.updatedAt = new Date().toISOString();
    d.cells[id] = cur;
    save(d);
    return calc(d);
  }
  function toggleDone(id){
    var d = load();
    var cur = d.cells[id] || {};
    cur.done = !cur.done;
    cur.updatedAt = new Date().toISOString();
    d.cells[id] = cur;
    save(d);
    return calc(d);
  }
  function setView(v){
    var d = load();
    d.view = (v === 'list') ? 'list' : 'board';
    save(d);
  }

  window.AGENT64_GAME = {
    storageKey: KEY,
    xp: XP,
    titles: TITLES,
    areas: AREAS,
    load: load,
    save: save,
    calc: calc,
    markCell: markCell,
    toggleDone: toggleDone,
    setView: setView
  };
})();
