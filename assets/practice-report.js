/* 実践報告の入口。Claude編・Google編と同じ questApiUrl / トークン / saveEvidence / report を使う。
   新しい台帳・フォーム・採点は作らない。提出だけでは実践達成にしない。 */
(function(){
  'use strict';

  var API_FALLBACK = 'https://script.google.com/macros/s/AKfycbzIpwPd49mlcRpuPa43fdg9P4n8mN2wEXFy2IcbrM87r5E90VjTHg1nhzVHn2b2Wxro/exec';

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }

  function cfg(){ return window.MCQ_CONFIG || {}; }

  function apiUrl(){ return cfg().questApiUrl || API_FALLBACK; }

  function member(){
    var m = { id:'', name:'', token:'' };
    try{
      var p = new URLSearchParams(location.search);
      if(p.get('token')) m.token = p.get('token').trim();
      if(p.get('member')) m.id = p.get('member').trim();
      if(p.get('name')) m.name = p.get('name').trim();
      m.token = m.token || localStorage.getItem('mcq_member_token') || '';
      if(m.token) localStorage.setItem('mcq_member_token', m.token);
      var saved = JSON.parse(localStorage.getItem('mcq_member') || '{}');
      m.id = m.id || saved.id || '';
      m.name = m.name || saved.name || '';
    }catch(e){}
    return m;
  }

  function pendingKey(goalId, qid){
    return 'mcq_practice_pending_' + (goalId || 'x') + '_' + qid;
  }

  function readPending(goalId, qid){
    try{ return JSON.parse(localStorage.getItem(pendingKey(goalId, qid)) || 'null'); }catch(e){ return null; }
  }

  function writePending(goalId, qid, row){
    try{ localStorage.setItem(pendingKey(goalId, qid), JSON.stringify(row)); }catch(e){}
  }

  function compressImage(file){
    return new Promise(function(resolve, reject){
      var fr = new FileReader();
      fr.onerror = function(){ reject(new Error('read error')); };
      fr.onload = function(){
        var img = new Image();
        img.onerror = function(){ reject(new Error('not an image')); };
        img.onload = function(){
          var MAX = 1600, w = img.width, h = img.height;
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

  /* engine.js と同じ action=saveEvidence / imageBase64 */
  function uploadEvidence(dataUrl, filename, qid, mem){
    return fetch(apiUrl(), {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=UTF-8'},
      body: JSON.stringify({
        action:'saveEvidence',
        token: mem.token || '',
        goalId: cfg().goalId || '',
        qid: qid,
        memberName: mem.name || '',
        filename: filename || 'evidence.jpg',
        imageBase64: dataUrl
      })
    }).then(function(r){ return r.json(); });
  }

  /* engine.js と同じ action=report。実践達成にしないため pct=0 / step=evidence_pending。
     Google編の証跡提出と同じく、確認前に125%へはしない。 */
  function postPendingReport(qid, practice, evidence, mem){
    var body = new URLSearchParams({
      action:'report',
      token: mem.token,
      goalId: cfg().goalId || '',
      qid: qid,
      pct: '0',
      step: 'evidence_pending',
      note: practice || '',
      evidenceUrl: evidence || '',
      miss: '0',
      timeSec: '0',
      route: ''
    });
    return fetch(apiUrl(), {
      method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
      body: body.toString()
    }).then(function(r){ return r.json(); });
  }

  function guideHtml(guide, confidential){
    var html = '';
    html += '<p class="mcq-pr-meta"><b>講座名：</b>' + esc(cfg().goalName || '') + '　<b>教材番号：</b>' + esc(guide.qid) + '</p>';
    html += '<p class="mcq-pr-meta"><b>' + esc(guide.title || '') + '</b></p>';
    if(guide.goal) html += '<div class="mcq-pr-goal"><b>このマスで実践すること</b><br>' + esc(guide.goal) + '</div>';
    if(guide.items && guide.items.length){
      html += '<p class="mcq-pr-meta"><b>報告に含める確認</b></p><ul>' + guide.items.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    }
    if(guide.steps && guide.steps.length){
      html += '<p class="mcq-pr-meta"><b>教材にある練習の手順</b></p><ol>' + guide.steps.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>';
    }
    if(guide.related && guide.related.length){
      html += '<p class="mcq-pr-meta"><b>このマスが案内している関連手順</b></p><ul>' + guide.related.map(function(x){
        return '<li>' + esc(x.name || '') + (x.desc ? '：' + esc(x.desc) : '') + '</li>';
      }).join('') + '</ul>';
    }
    html += '<div class="mcq-pr-hide"><b>機密情報の扱い</b><br>' + esc(confidential || '') + '</div>';
    html += '<p class="mcq-pr-split">クイズのクリアと、実践報告による達成は別です。提出しただけでは実践達成になりません。確認が終わるまで「提出済み・確認待ち」です。</p>';
    return html;
  }

  function pendingHtml(row){
    return '<div class="mcq-pr-pending" role="status">'
      + '<h3>提出済み・確認待ち</h3>'
      + '<p class="mcq-pr-meta">実践報告を受け付けました。講師の確認が終わるまで、実践達成にはしていません。クイズのクリア記録はそのまま残ります。</p>'
      + (row && row.at ? '<p class="mcq-pr-meta">提出時刻：' + esc(row.at) + '</p>' : '')
      + '</div>';
  }

  function render(container, guide, confidential, onBack){
    if(!container || !guide) return;
    var mem = member();
    var goalId = cfg().goalId || '';
    var pending = readPending(goalId, guide.qid);
    var pendingImg = null;

    var html = '<div class="mcq-pr">';
    html += '<h2>実践報告</h2>';
    html += guideHtml(guide, confidential);
    if(pending && pending.status === 'pending') html += pendingHtml(pending);
    if(!mem.token){
      html += '<div class="mcq-pr-login">実践報告は、既存コースと同じ受講者トークンで送ります。マイページのリンクから入ると自動でログインされます。いまは未ログインのため、まだ提出できません。</div>';
    }
    html += '<label for="mcqPrText">実践した内容</label>';
    html += '<textarea id="mcqPrText" placeholder="このマスで実際に行ったことを書いてください"></textarea>';
    html += '<label>証拠（スクリーンショット）</label>';
    html += '<div class="mcq-pr-drop" id="mcqPrDrop" tabindex="0" role="button">'
      + '<strong>タップして写真・スクショを選ぶ</strong>'
      + '<span>パソコンなら Ctrl+V（Macは⌘+V）で貼り付け、ドラッグ＆ドロップもできます。機密が写る部分は隠してから選んでください。</span>'
      + '<input type="file" id="mcqPrFile" accept="image/*" hidden>'
      + '</div>';
    html += '<img class="mcq-pr-thumb" id="mcqPrThumb" alt="添付した証拠画像" style="display:none">';
    html += '<div class="mcq-pr-status" id="mcqPrInfo"></div>';
    html += '<details><summary>URLで出したい人はこちら（画像を付けたなら不要）</summary>';
    html += '<input type="url" id="mcqPrUrl" placeholder="https://...">';
    html += '</details>';
    html += '<div class="mcq-pr-actions">';
    html += '<button type="button" class="mcq-pr-submit" id="mcqPrSubmit">この内容で実践報告する</button>';
    if(onBack) html += '<button type="button" class="mcq-pr-back" id="mcqPrBack">戻る</button>';
    html += '</div></div>';
    container.innerHTML = html;

    var drop = container.querySelector('#mcqPrDrop');
    var file = container.querySelector('#mcqPrFile');
    var thumb = container.querySelector('#mcqPrThumb');
    var info = container.querySelector('#mcqPrInfo');
    var submit = container.querySelector('#mcqPrSubmit');

    function takeFile(f){
      if(!f || !/^image\//.test(f.type || '')){
        info.textContent = '画像ファイルを選んでください。';
        return;
      }
      info.textContent = '画像を縮小中…';
      compressImage(f).then(function(dataUrl){
        pendingImg = { dataUrl: dataUrl, name: (f.name || 'evidence.jpg').replace(/\.[^.]+$/, '') + '.jpg' };
        thumb.src = dataUrl;
        thumb.style.display = 'block';
        drop.style.display = 'none';
        info.textContent = '添付しました。機密が写っていないか、もう一度確認してください。';
      }).catch(function(){
        pendingImg = null;
        info.textContent = 'この画像は読み込めませんでした。別の画像を試すか、URLで出してください。';
      });
    }

    drop.onclick = function(){ file.click(); };
    drop.onkeydown = function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); file.click(); } };
    file.onchange = function(){ takeFile(this.files && this.files[0]); };
    ['dragenter','dragover'].forEach(function(ev){
      drop.addEventListener(ev, function(e){ e.preventDefault(); });
    });
    drop.addEventListener('drop', function(e){
      e.preventDefault();
      var dt = e.dataTransfer;
      if(dt && dt.files && dt.files[0]) takeFile(dt.files[0]);
    });
    var onPaste = function(e){
      if(!document.body.contains(drop)){
        document.removeEventListener('paste', onPaste);
        return;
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

    if(container.querySelector('#mcqPrBack')){
      container.querySelector('#mcqPrBack').onclick = function(){ onBack(); };
    }

    submit.onclick = function(){
      var text = (container.querySelector('#mcqPrText').value || '').trim();
      var url = (container.querySelector('#mcqPrUrl').value || '').trim();
      mem = member();
      if(!mem.token){
        info.textContent = '受講者用リンクからログインして提出してください。現在は未提出です。';
        return;
      }
      if(!text){
        info.textContent = '実践した内容を書いてください。';
        return;
      }
      if(!pendingImg && !/^https?:\/\/.+/.test(url)){
        info.textContent = '証拠のスクリーンショットを1枚つけるか、URLを入れてください。機密が写る部分は隠してください。';
        return;
      }
      submit.disabled = true;
      submit.textContent = pendingImg ? '画像をアップロード中…' : '送信中…';
      var note = (cfg().goalName || '') + ' ' + guide.qid + ' ' + (guide.title || '') + '\n' + text;
      var pre = Promise.resolve(url);
      if(pendingImg){
        pre = uploadEvidence(pendingImg.dataUrl, pendingImg.name, guide.qid, mem).then(function(j){
          if(j && j.ok && j.url) return url ? (url + ' ' + j.url) : j.url;
          throw new Error('evidence_upload_failed');
        });
      }
      pre.then(function(ev){
        submit.textContent = '送信中…';
        return postPendingReport(guide.qid, note, ev, mem);
      }).then(function(res){
        if(!res || res.ok !== true){
          throw new Error((res && (res.error || res.message)) || 'report_failed');
        }
        var row = { status:'pending', at: new Date().toISOString(), qid: guide.qid, goalId: goalId, goalName: cfg().goalName || '' };
        writePending(goalId, guide.qid, row);
        container.innerHTML = '<div class="mcq-pr">' + pendingHtml(row)
          + '<p class="mcq-pr-split">クイズのクリアとは別に扱います。提出だけで実践達成にはしていません。</p>'
          + (onBack ? '<div class="mcq-pr-actions"><button type="button" class="mcq-pr-back" id="mcqPrBack">戻る</button></div>' : '')
          + '</div>';
        if(onBack && container.querySelector('#mcqPrBack')) container.querySelector('#mcqPrBack').onclick = function(){ onBack(); };
      }).catch(function(err){
        submit.disabled = false;
        submit.textContent = 'この内容で実践報告する';
        info.textContent = '送信できませんでした。実践達成にはしていません。' + (err && err.message ? '（' + err.message + '）' : '');
      });
    };
  }

  function statusLabel(goalId, qid){
    var row = readPending(goalId, qid);
    return (row && row.status === 'pending') ? '提出済み・確認待ち' : '';
  }

  window.MCQPracticeReport = {
    render: render,
    statusLabel: statusLabel,
    member: member
  };
})();
