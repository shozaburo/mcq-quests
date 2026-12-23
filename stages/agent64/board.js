/* エージェント編64 トップ画面：進捗・称号・XP・表示切替（9×9マンダラ ↔ エリア別リスト） */
(function(){
  'use strict';
  var G = window.AGENT64_GAME;
  if(!G) return;
  var CELLS_DATA = null;

  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}

  function applyBoardState(st){
    var cells = st.data.cells || {};
    var titleEl = document.getElementById('curTitle');
    var xpEl = document.getElementById('curXp');
    var doneEl = document.getElementById('doneCnt');
    var barEl = document.getElementById('progBar');
    var pctEl = document.getElementById('progPct');
    var hintEl = document.getElementById('nextTitleHint');
    var pct = Math.round((st.doneCount / st.total) * 100);

    if(titleEl) titleEl.textContent = st.title.name;
    if(xpEl) xpEl.textContent = String(st.xp);
    if(doneEl) doneEl.textContent = String(st.doneCount);
    if(barEl) barEl.style.width = pct + '%';
    if(pctEl) pctEl.textContent = pct + '%';
    if(hintEl){
      if(st.nextTitle){
        var rem = Math.max(0, st.nextTitle.min - st.doneCount);
        hintEl.textContent = '次の称号「' + st.nextTitle.name + '」まで あと' + rem + 'マス';
      }else{
        hintEl.textContent = '🎉 全64マス制覇おめでとうございます！';
      }
    }

    // Update 9x9 mandala cells
    var links = document.querySelectorAll('#grid a.qcell');
    for(var i = 0; i < links.length; i++){
      var a = links[i];
      var qidEl = a.querySelector('.qid');
      var id = qidEl ? qidEl.textContent.trim() : '';
      var done = !!(cells[id] && cells[id].done);
      a.classList.toggle('done', done);
      var goEl = a.querySelector('.go');
      if(goEl) goEl.textContent = done ? '✓ クリア' : '▶ ひらく';
    }

    // Update area center gates (A..H)
    var gates = document.querySelectorAll('#grid .gate');
    for(var g = 0; g < gates.length; g++){
      var gate = gates[g];
      var gid = gate.querySelector('.astamp');
      var area = gid ? gid.textContent.trim().charAt(0) : '';
      if(!/^[A-H]$/.test(area)) continue;
      var cnt = st.areaDone[area] || 0;
      var hp = gate.querySelector('.hptx');
      if(hp){
        hp.textContent = cnt === 8 ? '8 / 8 ★' : (cnt + ' / 8');
      }
      gate.classList.toggle('area-done', cnt === 8);
    }

    // Update Reika's CTA button to first un-cleared cell in A1..H8 order
    var nextBtn = document.getElementById('rkNextBtn');
    if(nextBtn){
      var nextId = null;
      for(var ai = 0; ai < G.areas.length && !nextId; ai++){
        for(var n = 1; n <= 8; n++){
          var cid = G.areas[ai] + n;
          if(!(cells[cid] && cells[cid].done)){ nextId = cid; break; }
        }
      }
      if(nextId){
        nextBtn.href = 'quest.html?id=' + nextId;
        nextBtn.textContent = (st.doneCount > 0 ? '次は ' + nextId + ' をはじめる →' : 'A1 をはじめる →');
      }else{
        nextBtn.href = 'quest.html?id=H8';
        nextBtn.textContent = '全64マス制覇！H8をふりかえる →';
      }
    }
  }

  function renderAreaList(st){
    var box = document.getElementById('areaList');
    if(!box || !CELLS_DATA) return;
    var cells = st.data.cells || {};
    var html = '';
    for(var ai = 0; ai < G.areas.length; ai++){
      var area = G.areas[ai];
      var first = CELLS_DATA.cells[area + '1'];
      var areaName = first ? first.areaName : area;
      var cnt = st.areaDone[area] || 0;
      html += '<section class="alist-sec' + (cnt === 8 ? ' done' : '') + '">';
      html += '<div class="alist-hd"><span class="alist-badge">' + area + '</span><h2>' + esc(areaName) + '</h2><span class="alist-cnt">' + cnt + ' / 8' + (cnt === 8 ? ' ★' : '') + '</span></div>';
      html += '<div class="alist-grid">';
      for(var n = 1; n <= 8; n++){
        var id = area + n;
        var c = CELLS_DATA.cells[id];
        if(!c) continue;
        var cs = cells[id] || {};
        var done = !!cs.done;
        var qinfo = (typeof cs.quizBest === 'number' && cs.quizBest > 0) ? ('クイズ ' + cs.quizBest + '/5') : '';
        html += '<div class="alist-item' + (done ? ' done' : '') + '">';
        html += '<a class="alist-link" href="quest.html?id=' + id + '">';
        html += '<span class="alist-id">' + id + '</span>';
        html += '<span class="alist-nm">' + esc(c.short) + '</span>';
        if(qinfo) html += '<span class="alist-meta">' + qinfo + (cs.perfect ? ' ★' : '') + '</span>';
        html += '</a>';
        html += '<button type="button" class="alist-chk' + (done ? ' on' : '') + '" data-id="' + id + '" aria-pressed="' + (done ? 'true' : 'false') + '" title="クリア状態を切り替え">' + (done ? '✓ できた' : 'できた！') + '</button>';
        html += '</div>';
      }
      html += '</div></section>';
    }
    box.innerHTML = html;
    var btns = box.querySelectorAll('.alist-chk');
    for(var b = 0; b < btns.length; b++){
      btns[b].onclick = function(){
        var id = this.getAttribute('data-id');
        var nextSt = G.toggleDone(id);
        applyBoardState(nextSt);
        renderAreaList(nextSt);
      };
    }
  }

  function applyView(view){
    var isList = (view === 'list');
    var bs = document.querySelector('.board-scroll');
    var al = document.getElementById('areaList');
    var bBoard = document.getElementById('btnBoard');
    var bList = document.getElementById('btnList');
    if(bs) bs.hidden = isList;
    if(al) al.hidden = !isList;
    if(bBoard){ bBoard.classList.toggle('on', !isList); bBoard.setAttribute('aria-pressed', String(!isList)); }
    if(bList){ bList.classList.toggle('on', isList); bList.setAttribute('aria-pressed', String(isList)); }
    G.setView(isList ? 'list' : 'board');
    if(isList && !CELLS_DATA){
      var box = document.getElementById('areaList');
      if(box) box.innerHTML = '<p class="alist-loading">読み込み中...</p>';
      fetch('data/cells.json', { cache: 'no-store' })
        .then(function(r){ if(!r.ok) throw new Error('cells'); return r.json(); })
        .then(function(d){ CELLS_DATA = d; renderAreaList(G.calc()); })
        .catch(function(){ if(box) box.innerHTML = '<p class="alist-loading">一覧を読み込めませんでした。ページを再読み込みしてください。</p>'; });
    }else if(isList && CELLS_DATA){
      renderAreaList(G.calc());
    }
  }

  var initSt = G.calc();
  applyBoardState(initSt);

  var bBoard = document.getElementById('btnBoard');
  var bList = document.getElementById('btnList');
  if(bBoard) bBoard.onclick = function(){ applyView('board'); };
  if(bList) bList.onclick = function(){ applyView('list'); };

  applyView(initSt.data.view);
})();
