/* ============================================================
   Claude編64：アバター進化の促し（ゲーム側）判定の参考実装 v1  2026-12-13
   置き場所（本番）：stages/claude64/data/charscripts/evolve_logic.js（evolve.js のあとに読む）
   これは「参考実装」。Codex は、engine.js・index.html の実際のコードに合わせて直してよい（動きは第5-7節のとおり）。
   ES5。localStorage が使えなくても例外を出さない（促しが出ないだけ）。
   ============================================================ */
(function(root){
  var KEY_SEEN = 'claude64_evolve_seen_v1';         // 最後に進化させたときの材料の控え
  var KEY_PROMPTED = 'claude64_evolve_prompted_v1'; // もう促した場面（同じ促しを2回出さない）
  var RANK_NAMES = ['見習い','一人前','歴戦','覇者級'];
  var AREAS = 'ABCDEFGH'.split('');

  function store(){ try{ return root.localStorage; }catch(e){ return null; } }
  function load(key){ try{ var s = store(); var v = s && JSON.parse(s.getItem(key) || 'null'); return (v && typeof v === 'object') ? v : null; }catch(e){ return null; } }
  function save(key, v){ try{ var s = store(); if(s) s.setItem(key, JSON.stringify(v)); }catch(e){} }
  function available(){
    try{
      var s = store();
      if(!s) return false;
      var seen = JSON.parse(s.getItem(KEY_SEEN) || 'null');
      var prompted = JSON.parse(s.getItem(KEY_PROMPTED) || 'null');
      return (!seen || seen.v === 1 && Array.isArray(seen.souvenirs)) &&
        (!prompted || prompted.v === 1 && Array.isArray(prompted.souvenirs) &&
          Array.isArray(prompted.ranks) && Array.isArray(prompted.areas));
    }catch(e){ return false; }
  }
  function rankOf(score){ score = Number(score) || 0; return score >= 3000 ? 3 : score >= 1500 ? 2 : score >= 500 ? 1 : 0; }
  function jstDate(ms){ return new Date((ms == null ? Date.now() : ms) + 9 * 3600 * 1000).toISOString().slice(0, 10); }
  function fill(t, o){ return String(t || '').replace(/\{(memberName|rewardName)\}/g, function(_, k){ return (o && o[k]) || ''; }); }
  function uniq(a){ var o = {}, r = []; for(var i = 0; i < a.length; i++){ if(a[i] && !o[a[i]]){ o[a[i]] = 1; r.push(a[i]); } } return r; }

  /* 紋章の数：エリアの8マスをすべて100%以上で報告した数（mcq_cleared_<goalId> から）。
     ※ボードの bossHp().defeated（チーム累積400%）とは別の数え方。サーバーの evolve がどちらを使うかは「塾長に確認」（第5-7節）。 */
  function crestCount(cleared){
    var n = 0, a = cleared || [];
    for(var i = 0; i < AREAS.length; i++){
      var ok = true;
      for(var k = 1; k <= 8; k++){ if(a.indexOf(AREAS[i] + k) < 0){ ok = false; break; } }
      if(ok) n++;
    }
    return n;
  }
  /* いまの材料。お土産は最大10個（進化に使われる数）。names は rewardName の配列（me の rewards の順）。 */
  function materialsNow(o){
    return { crest: crestCount(o.cleared), souvenirs: uniq(o.rewardNames || []).slice(0, 10), rank: rankOf(o.score) };
  }
  /* 最後の進化からの差。seen がなければ全部が新しい材料。 */
  function diff(now, seen){
    seen = seen || {};
    var had = {}, i, s = seen.souvenirs || [];
    for(i = 0; i < s.length; i++) had[s[i]] = 1;
    var fresh = [];
    for(i = 0; i < now.souvenirs.length; i++) if(!had[now.souvenirs[i]]) fresh.push(now.souvenirs[i]);
    return { crest: Math.max(0, now.crest - (seen.crest || 0)), souvenir: fresh.length, souvenirNames: fresh,
             rank: now.rank > (seen.rank || 0) };
  }
  function hasNew(d){ return !!(d && (d.crest > 0 || d.souvenir > 0 || d.rank)); }
  function badgeText(d, common){
    var p = [], bp = common.badgeParts;
    if(d.crest > 0) p.push(bp.crest.replace('{n}', d.crest));
    if(d.souvenir > 0) p.push(bp.souvenir.replace('{n}', d.souvenir));
    if(d.rank) p.push(bp.rank);
    return common.badge.replace('{parts}', p.join('・'));
  }
  /* 進化が成功したとき：控えを今の材料に更新する（促しの記録は消さない） */
  function markEvolved(now){
    var prev = load(KEY_SEEN) || {}, today = jstDate(), t = prev.today || {};
    var n = (t.date === today ? t.n : 0) + 1;
    save(KEY_SEEN, { v: 1, at: new Date().toISOString(), crest: now.crest, souvenirs: now.souvenirs, rank: now.rank,
                     count: (prev.count || 0) + 1, today: { date: today, n: n } });
  }
  function todayCount(){ var s = load(KEY_SEEN); return (s && s.today && s.today.date === jstDate()) ? s.today.n : 0; }
  /* サーバーの「1日3回まで」の返事かどうか。実際の返事の形は未確認（第5-7節「塾長に確認」）。 */
  function isLimitReply(j){
    if(j && j.ok) return false;
    var m = j ? [j.message, j.error].filter(Boolean).join(' ') : '';
    return /3回|三回|３回|1日|１日|一日|上限|limit/i.test(m) || (!(j && j.ok) && todayCount() >= 3);
  }

  /* クエストの報告完了画面で出す促しを決める。出した促しは prompted に記録する（同じ促しを2回出さない）。
     o: { area, rewards:[{rewardName}], knownNames:[me のキャッシュにあったお土産名], scoreBefore, scoreAfter,
          freshAreaClear(この報告で初めて8マスそろった), justFinishedArea, titleAward, evolveSay, memberName }
     戻り: { lines:[{scene,text,name?,yomi?}], showButton } */
  function pickScenes(EVO, o){
    var out = { lines: [], showButton: false };
    if(!EVO || !EVO[o.area] || !available()) return out;
    var L = EVO[o.area], pr = load(KEY_PROMPTED) || { v: 1, souvenirs: [], ranks: [], areas: [] };
    pr.souvenirs = pr.souvenirs || []; pr.ranks = pr.ranks || []; pr.areas = pr.areas || [];
    var seen = load(KEY_SEEN) || {}, seenS = seen.souvenirs || [], known = o.knownNames || [];
    var who = { memberName: o.memberName };

    // 場面1：新しい種類のお土産（持っていなかった・まだ促していないものだけ。最大1つ）
    var rw = o.rewards || [], i, pick = '';
    for(i = 0; i < rw.length && !pick; i++){
      var nm = rw[i] && rw[i].rewardName;
      if(nm && known.indexOf(nm) < 0 && seenS.indexOf(nm) < 0 && pr.souvenirs.indexOf(nm) < 0) pick = nm;
    }
    if(pick){
      var v = pr.souvenirs.length % L.souvenir.length;
      out.lines.push({ scene: 'souvenir', text: fill(L.souvenir[v], { rewardName: pick, memberName: o.memberName }) });
      pr.souvenirs.push(pick);
    }
    // 場面2：風格が上がった（500・1500・3000をまたいだとき。いちばん高い段の1行だけ）
    var rb = rankOf(o.scoreBefore), ra = rankOf(o.scoreAfter);
    if(ra > rb && ra > (seen.rank || 0) && pr.ranks.indexOf(ra) < 0){
      out.lines.push({ scene: 'rank', text: fill(L.rankUp[String(ra)], who) });
      for(var r = rb + 1; r <= ra; r++) if(pr.ranks.indexOf(r) < 0) pr.ranks.push(r);
    }
    // 場面3：エリア完走（称号 → 紋章 → 既存の進化の一言。初めて8マスそろったときだけ紋章を渡す）
    if(o.justFinishedArea){
      if(o.titleAward) out.lines.push({ scene: 'title', text: fill(o.titleAward.say, who), name: o.titleAward.name, yomi: o.titleAward.yomi });
      if(o.freshAreaClear && pr.areas.indexOf(o.area) < 0){
        out.lines.push({ scene: 'crest', text: fill(L.crestGive, who) });
        pr.areas.push(o.area);
      }
      if(o.evolveSay) out.lines.push({ scene: 'evolveSay', text: fill(o.evolveSay, who) });
    }
    save(KEY_PROMPTED, pr);
    // ボタン：場面1・2・紋章を渡したときは必ず。完走の繰り返し（再報告）のときは、未使用の材料があるときだけ
    var strong = false;
    for(i = 0; i < out.lines.length; i++) if(out.lines[i].scene !== 'title' && out.lines[i].scene !== 'evolveSay') strong = true;
    out.showButton = strong;
    return out;
  }
  /* 最後に報告したエリア（上限の返事のキャラクターを選ぶのに使う） */
  function setLastArea(a){ var pr = load(KEY_PROMPTED) || { v: 1, souvenirs: [], ranks: [], areas: [] }; pr.lastArea = a; save(KEY_PROMPTED, pr); }
  function limitLine(EVO){
    var pr = load(KEY_PROMPTED) || {}, a = (pr.lastArea && EVO[pr.lastArea]) ? pr.lastArea : 'A';
    return { character: EVO[a].character, text: EVO[a].limit, area: a };
  }

  root.MCQ_EVOLVE = { KEY_SEEN: KEY_SEEN, KEY_PROMPTED: KEY_PROMPTED, RANK_NAMES: RANK_NAMES, rankOf: rankOf, crestCount: crestCount,
    materialsNow: materialsNow, diff: diff, hasNew: hasNew, badgeText: badgeText, markEvolved: markEvolved, todayCount: todayCount,
    isLimitReply: isLimitReply, available: available, pickScenes: pickScenes, setLastArea: setLastArea, limitLine: limitLine, load: load, save: save };
})(typeof window !== 'undefined' ? window : globalThis);
