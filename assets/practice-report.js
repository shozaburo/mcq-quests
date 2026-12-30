/* 実践報告。エージェント編64 / PCスキル64 は、画像を保存せずAIが画面を確認する。
   practiceAiCheck が false のときだけ、PR #37 の提出待ち経路に戻す。
   クイズのクリアと実践報告は別。提出だけでは経験値を足さない。 */
(function(){
  'use strict';

  var API_FALLBACK = 'https://script.google.com/macros/s/AKfycbzIpwPd49mlcRpuPa43fdg9P4n8mN2wEXFy2IcbrM87r5E90VjTHg1nhzVHn2b2Wxro/exec';
  var statusCache = {};
  var statusWaiters = [];
  var statusLoading = false;

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }

  function cfg(){ return window.MCQ_CONFIG || {}; }
  function apiUrl(){ return cfg().questApiUrl || API_FALLBACK; }
  function aiOn(){ return cfg().practiceAiCheck !== false; }

  function checkUrl(){
    if(cfg().practiceCheckUrl) return cfg().practiceCheckUrl;
    return '../../api/practice-check.php';
  }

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

  function cacheKey(goalId, qid){ return (goalId || '') + ':' + (qid || ''); }

  function pendingKey(goalId, qid){
    return 'mcq_practice_pending_' + (goalId || 'x') + '_' + qid;
  }
  function readPending(goalId, qid){
    try{ return JSON.parse(localStorage.getItem(pendingKey(goalId, qid)) || 'null'); }catch(e){ return null; }
  }
  function writePending(goalId, qid, row){
    try{ localStorage.setItem(pendingKey(goalId, qid), JSON.stringify(row)); }catch(e){}
  }

  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function formatLocal(d){
    if(!d || isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function makeDate(y, mo, d, h, mi, s){
    var dt = new Date(y, mo - 1, d, h, mi, s || 0);
    if(dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function parseFilenameTime(name){
    name = String(name || '');
    var m;
    m = name.match(/(?:Screenshot|スクリーンショット|スクリーンショット)[ _-]*(\d{4})-(\d{2})-(\d{2})[ _T-]+(?:at[ _-]+)?(\d{2})[.\-:](\d{2})[.\-:](\d{2})/i);
    if(m) return makeDate(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);
    m = name.match(/スクリーンショット[ _-]*(\d{4})-(\d{2})-(\d{2})[ _-]+(\d{2})(\d{2})(\d{2})/);
    if(m) return makeDate(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);
    m = name.match(/Screenshot[ _-]*(\d{4})(\d{2})(\d{2})[-_]?(\d{2})(\d{2})(\d{2})/i);
    if(m) return makeDate(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);
    m = name.match(/(\d{4})(\d{2})(\d{2})[_-](\d{2})(\d{2})(\d{2})/);
    if(m) return makeDate(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);
    m = name.match(/(\d{4})-(\d{2})-(\d{2})[ _](\d{2})[.\-:](\d{2})[.\-:](\d{2})/);
    if(m) return makeDate(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);
    return null;
  }

  function parseExifDate(str){
    var m = String(str || '').match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if(!m) m = String(str || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if(!m) return null;
    return makeDate(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6]);
  }

  function readJpegExif(buf){
    var v = new DataView(buf);
    if(v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return null;
    var off = 2;
    while(off + 4 < v.byteLength){
      if(v.getUint8(off) !== 0xFF) break;
      var marker = v.getUint8(off + 1);
      var size = v.getUint16(off + 2);
      if(marker === 0xE1 && off + 10 < v.byteLength){
        var start = off + 4;
        if(v.getUint32(start) === 0x45786966){
          return readTiffDate(v, start + 6);
        }
      }
      if(marker === 0xDA) break;
      off += 2 + size;
    }
    return null;
  }

  function readTiffDate(v, tiff){
    if(tiff + 8 > v.byteLength) return null;
    var le = v.getUint16(tiff) === 0x4949;
    function u16(o){ return le ? v.getUint16(o, true) : v.getUint16(o); }
    function u32(o){ return le ? v.getUint32(o, true) : v.getUint32(o); }
    var ifd = tiff + u32(tiff + 4);
    function readIfd(at){
      if(at + 2 > v.byteLength) return {};
      var n = u16(at), out = {}, i, entry, tag, type, count, valOff;
      for(i = 0; i < n; i++){
        entry = at + 2 + i * 12;
        if(entry + 12 > v.byteLength) break;
        tag = u16(entry); type = u16(entry + 2); count = u32(entry + 4);
        valOff = entry + 8;
        if(type === 2){
          var strOff = count > 4 ? tiff + u32(valOff) : valOff;
          var s = '', c, p;
          for(p = 0; p < count && strOff + p < v.byteLength; p++){
            c = v.getUint8(strOff + p);
            if(!c) break;
            s += String.fromCharCode(c);
          }
          out[tag] = s;
        }else if(tag === 0x8769 || tag === 0x8825){
          out[tag] = u32(valOff);
        }
      }
      return out;
    }
    var ifd0 = readIfd(ifd);
    var exif = ifd0[0x8769] ? readIfd(tiff + ifd0[0x8769]) : {};
    return parseExifDate(exif[0x9003] || exif[0x9004] || ifd0[0x0132] || '');
  }

  function readPngTime(buf){
    var v = new DataView(buf);
    if(v.byteLength < 8 || v.getUint32(0) !== 0x89504E47) return null;
    var off = 8;
    while(off + 12 <= v.byteLength){
      var len = v.getUint32(off);
      var type = String.fromCharCode(v.getUint8(off+4), v.getUint8(off+5), v.getUint8(off+6), v.getUint8(off+7));
      var dataOff = off + 8;
      if(type === 'tIME' && len >= 7 && dataOff + 7 <= v.byteLength){
        return makeDate(v.getUint16(dataOff), v.getUint8(dataOff+2), v.getUint8(dataOff+3), v.getUint8(dataOff+4), v.getUint8(dataOff+5), v.getUint8(dataOff+6));
      }
      if((type === 'tEXt' || type === 'iTXt') && dataOff + len <= v.byteLength){
        var raw = '';
        for(var i = 0; i < len; i++) raw += String.fromCharCode(v.getUint8(dataOff + i));
        var hit = raw.match(/(?:Creation Time|date:create|XML:com.adobe.xmp)[^\d]*(\d{4}[:\-]\d{2}[:\-]\d{2}[ T]\d{2}:\d{2}:\d{2})/i);
        if(hit){
          var parsed = parseExifDate(hit[1].replace(/-/g, ':').replace('T', ' '));
          if(!parsed) parsed = parseExifDate(hit[1]);
          if(parsed) return parsed;
        }
      }
      if(type === 'eXIf' && dataOff + len <= v.byteLength){
        var slice = buf.slice(dataOff, dataOff + len);
        var dt = readTiffDate(new DataView(slice), 0);
        if(dt) return dt;
      }
      if(type === 'IEND') break;
      off += 12 + len;
    }
    return null;
  }

  function readMetaTime(file){
    return new Promise(function(resolve){
      var fr = new FileReader();
      fr.onerror = function(){ resolve(null); };
      fr.onload = function(){
        try{
          var buf = fr.result;
          var dt = readJpegExif(buf) || readPngTime(buf);
          resolve(dt);
        }catch(e){ resolve(null); }
      };
      fr.readAsArrayBuffer(file);
    });
  }

  function detectCapture(file, fromPaste){
    if(fromPaste){
      return Promise.resolve({ captureTime:'', captureTimeSource:'paste' });
    }
    var fromName = parseFilenameTime(file && file.name);
    if(fromName){
      return Promise.resolve({ captureTime: formatLocal(fromName), captureTimeSource:'filename' });
    }
    return readMetaTime(file).then(function(fromMeta){
      if(fromMeta) return { captureTime: formatLocal(fromMeta), captureTimeSource:'exif' };
      if(file && file.lastModified){
        return { captureTime: new Date(file.lastModified).toISOString(), captureTimeSource:'lastModified' };
      }
      return { captureTime:'', captureTimeSource:'unknown' };
    });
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

  function postJson(url, body){
    return fetch(url, {
      method:'POST',
      headers:{'Content-Type':'application/json;charset=UTF-8'},
      body: JSON.stringify(body)
    }).then(function(r){ return r.json(); });
  }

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

  function rememberStatus(goalId, qid, row){
    statusCache[cacheKey(goalId, qid)] = row || null;
  }

  function refreshStatus(done){
    var mem = member();
    var goalId = cfg().goalId || '';
    if(!aiOn() || !mem.token || (goalId !== 'agent64' && goalId !== 'pc64')){
      if(done) done();
      return;
    }
    if(done) statusWaiters.push(done);
    if(statusLoading) return;
    statusLoading = true;
    postJson(checkUrl(), { action:'status', token: mem.token, goalId: goalId }).then(function(res){
      var squares = (res && res.squares) || {};
      Object.keys(squares).forEach(function(qid){
        rememberStatus(goalId, qid, squares[qid]);
      });
    }).catch(function(){}).then(function(){
      statusLoading = false;
      var q = statusWaiters; statusWaiters = [];
      q.forEach(function(fn){ try{ fn(); }catch(e){} });
    });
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
    if(aiOn()){
      html += '<div class="mcq-pr-ai"><b>送る前に知っておいてほしいこと</b><br>'
        + 'スクリーンショットはAIが、このマスの内容と合っているかを確認します。画像そのものは、このサイトのサーバーには保存しません。確認のため、画面の内容を短い文章にした記録だけを残します。'
        + 'クイズのクリアと、実践報告による達成は別です。</div>';
    }else{
      html += '<p class="mcq-pr-split">クイズのクリアと、実践報告による達成は別です。提出しただけでは実践達成になりません。確認が終わるまで「提出済み・確認待ち」です。</p>';
    }
    return html;
  }

  function stateHtml(row){
    if(!row || !row.status) return '';
    var label = row.statusLabel || '';
    var cls = 'mcq-pr-pending';
    var body = '';
    if(row.status === 'verified' || row.status === 'pending' && !aiOn()){
      if(row.status === 'verified'){
        cls = 'mcq-pr-ok';
        label = '確認済み';
        body = 'このマスの実践報告は確認済みです。クイズのクリア記録とは別に扱います。';
      }
    }
    if(row.status === 'lecturer_review'){
      cls = 'mcq-pr-wait';
      label = '講師確認待ち';
      body = '課題の画面とは違う可能性があるため、講師が文章の記録を見て確認します。画像は残していません。';
    }
    if(row.status === 'resubmit'){
      cls = 'mcq-pr-retry';
      label = '要再提出';
      body = 'もう一度、このマスの実践が分かるスクリーンショットを送ってください。';
    }
    if(row.status === 'checking'){
      cls = 'mcq-pr-wait';
      label = '確認中';
      body = 'AIが画面を確認しています。しばらくお待ちください。';
    }
    if(row.status === 'pending' && !aiOn()){
      label = '提出済み・確認待ち';
      body = '実践報告を受け付けました。講師の確認が終わるまで、実践達成にはしていません。クイズのクリア記録はそのまま残ります。';
    }
    if(!label) return '';
    return '<div class="' + cls + '" role="status">'
      + '<h3>' + esc(label) + '</h3>'
      + '<p class="mcq-pr-meta">' + esc(body) + '</p>'
      + (row.reason ? '<p class="mcq-pr-meta">理由：' + esc(row.reason) + '</p>' : '')
      + '</div>';
  }

  function currentStatus(goalId, qid){
    if(aiOn()) return statusCache[cacheKey(goalId, qid)] || null;
    var pending = readPending(goalId, qid);
    if(pending && pending.status === 'pending') return { status:'pending', statusLabel:'提出済み・確認待ち', reason:'' };
    return null;
  }

  function bindDrop(container, onImage){
    var drop = container.querySelector('#mcqPrDrop');
    var file = container.querySelector('#mcqPrFile');
    var thumb = container.querySelector('#mcqPrThumb');
    var info = container.querySelector('#mcqPrInfo');
    var pendingImg = null;

    function takeFile(f, fromPaste){
      if(!f || !/^image\//.test(f.type || '')){
        info.textContent = '画像ファイルを選んでください。';
        return;
      }
      info.textContent = '画像を確認する準備をしています…';
      detectCapture(f, !!fromPaste).then(function(meta){
        return compressImage(f).then(function(dataUrl){
          pendingImg = { dataUrl: dataUrl, captureTime: meta.captureTime, captureTimeSource: meta.captureTimeSource };
          thumb.src = dataUrl;
          thumb.style.display = 'block';
          drop.style.display = 'none';
          info.textContent = '添付しました。機密が写っていないか、もう一度確認してください。';
          onImage(pendingImg);
        });
      }).catch(function(){
        pendingImg = null;
        onImage(null);
        info.textContent = 'この画像は読み込めませんでした。別の画像を試してください。';
      });
    }

    drop.onclick = function(){ file.click(); };
    drop.onkeydown = function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); file.click(); } };
    file.onchange = function(){ takeFile(this.files && this.files[0], false); };
    ['dragenter','dragover'].forEach(function(ev){
      drop.addEventListener(ev, function(e){ e.preventDefault(); });
    });
    drop.addEventListener('drop', function(e){
      e.preventDefault();
      var dt = e.dataTransfer;
      if(dt && dt.files && dt.files[0]) takeFile(dt.files[0], false);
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
          if(f){ e.preventDefault(); takeFile(f, true); return; }
        }
      }
    };
    document.addEventListener('paste', onPaste);
  }

  function renderAi(container, guide, confidential, onBack){
    var mem = member();
    var goalId = cfg().goalId || '';
    var current = currentStatus(goalId, guide.qid);
    var pendingImg = null;
    var locked = current && (current.status === 'verified' || current.status === 'lecturer_review');

    var html = '<div class="mcq-pr">';
    html += '<h2>実践報告</h2>';
    html += guideHtml(guide, confidential);
    html += '<div id="mcqPrState">' + stateHtml(current) + '</div>';
    if(!mem.token){
      html += '<div class="mcq-pr-login">実践報告は、既存コースと同じ受講者トークンで送ります。マイページのリンクから入ると自動でログインされます。いまは未ログインのため、まだ提出できません。</div>';
    }
    if(!locked){
      html += '<label>スクリーンショット</label>';
      html += '<div class="mcq-pr-drop" id="mcqPrDrop" tabindex="0" role="button">'
        + '<strong>タップして写真・スクショを選ぶ</strong>'
        + '<span>パソコンなら Ctrl+V（Macは⌘+V）で貼り付け、ドラッグ＆ドロップもできます。機密が写る部分は隠してから選んでください。</span>'
        + '<input type="file" id="mcqPrFile" accept="image/*" hidden>'
        + '</div>';
      html += '<img class="mcq-pr-thumb" id="mcqPrThumb" alt="添付したスクリーンショット" style="display:none">';
    }
    html += '<div class="mcq-pr-status" id="mcqPrInfo"></div>';
    html += '<div class="mcq-pr-actions">';
    if(!locked) html += '<button type="button" class="mcq-pr-submit" id="mcqPrSubmit">この画面で実践報告する</button>';
    if(onBack) html += '<button type="button" class="mcq-pr-back" id="mcqPrBack">戻る</button>';
    html += '</div></div>';
    container.innerHTML = html;

    if(!locked){
      bindDrop(container, function(img){ pendingImg = img; });
    }
    if(container.querySelector('#mcqPrBack')){
      container.querySelector('#mcqPrBack').onclick = function(){ onBack(); };
    }
    var submit = container.querySelector('#mcqPrSubmit');
    var info = container.querySelector('#mcqPrInfo');
    if(submit){
      submit.onclick = function(){
        mem = member();
        if(!mem.token){
          info.textContent = '受講者用リンクからログインして提出してください。現在は未提出です。';
          return;
        }
        if(!pendingImg){
          info.textContent = 'このマスの実践が分かるスクリーンショットを1枚つけてください。機密が写る部分は隠してください。';
          return;
        }
        submit.disabled = true;
        submit.textContent = '確認中…';
        container.querySelector('#mcqPrState').innerHTML = stateHtml({ status:'checking' });
        postJson(checkUrl(), {
          action: 'check',
          token: mem.token,
          goalId: goalId,
          qid: guide.qid,
          imageBase64: pendingImg.dataUrl,
          captureTime: pendingImg.captureTime || '',
          captureTimeSource: pendingImg.captureTimeSource || 'unknown'
        }).then(function(res){
          pendingImg = null;
          if(res && res.retryLater){
            submit.disabled = false;
            submit.textContent = 'この画面で実践報告する';
            container.querySelector('#mcqPrState').innerHTML = '';
            info.textContent = res.error || 'いまは自動確認ができません。時間をおいて、もう一度送ってください。';
            return;
          }
          if(!res || res.ok !== true){
            throw new Error((res && (res.error || res.message)) || 'check_failed');
          }
          var row = { status: res.status, statusLabel: res.statusLabel, reason: res.reason || '' };
          rememberStatus(goalId, guide.qid, row);
          renderAi(container, guide, confidential, onBack);
        }).catch(function(err){
          submit.disabled = false;
          submit.textContent = 'この画面で実践報告する';
          container.querySelector('#mcqPrState').innerHTML = stateHtml(currentStatus(goalId, guide.qid));
          info.textContent = '送信できませんでした。実践達成にはしていません。' + (err && err.message ? '（' + err.message + '）' : '');
        });
      };
    }

    refreshStatus(function(){
      var latest = currentStatus(goalId, guide.qid);
      var before = current ? current.status : '';
      var after = latest ? latest.status : '';
      if(before !== after && container.querySelector('#mcqPrState') && !(container.querySelector('#mcqPrSubmit') && container.querySelector('#mcqPrSubmit').disabled)){
        renderAi(container, guide, confidential, onBack);
      }else if(container.querySelector('#mcqPrState') && latest){
        container.querySelector('#mcqPrState').innerHTML = stateHtml(latest);
      }
    });
  }

  function renderLegacy(container, guide, confidential, onBack){
    var mem = member();
    var goalId = cfg().goalId || '';
    var pending = readPending(goalId, guide.qid);
    var pendingImg = null;
    var html = '<div class="mcq-pr">';
    html += '<h2>実践報告</h2>';
    html += guideHtml(guide, confidential);
    if(pending && pending.status === 'pending') html += stateHtml({ status:'pending' });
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
    bindDrop(container, function(img){
      pendingImg = img ? { dataUrl: img.dataUrl, name: 'evidence.jpg' } : null;
    });
    if(container.querySelector('#mcqPrBack')){
      container.querySelector('#mcqPrBack').onclick = function(){ onBack(); };
    }
    var submit = container.querySelector('#mcqPrSubmit');
    var info = container.querySelector('#mcqPrInfo');
    submit.onclick = function(){
      var text = (container.querySelector('#mcqPrText').value || '').trim();
      var url = (container.querySelector('#mcqPrUrl').value || '').trim();
      mem = member();
      if(!mem.token){ info.textContent = '受講者用リンクからログインして提出してください。現在は未提出です。'; return; }
      if(!text){ info.textContent = '実践した内容を書いてください。'; return; }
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
        if(!res || res.ok !== true) throw new Error((res && (res.error || res.message)) || 'report_failed');
        var row = { status:'pending', at: new Date().toISOString(), qid: guide.qid, goalId: goalId, goalName: cfg().goalName || '' };
        writePending(goalId, guide.qid, row);
        container.innerHTML = '<div class="mcq-pr">' + stateHtml({ status:'pending' })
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

  function render(container, guide, confidential, onBack){
    if(!container || !guide) return;
    if(aiOn()) renderAi(container, guide, confidential, onBack);
    else renderLegacy(container, guide, confidential, onBack);
  }

  function statusLabel(goalId, qid){
    var row = currentStatus(goalId, qid);
    if(!row || !row.status) return '';
    if(row.statusLabel) return row.statusLabel;
    if(row.status === 'verified') return '確認済み';
    if(row.status === 'lecturer_review') return '講師確認待ち';
    if(row.status === 'resubmit') return '要再提出';
    if(row.status === 'pending') return '提出済み・確認待ち';
    return '';
  }

  window.MCQPracticeReport = {
    render: render,
    statusLabel: statusLabel,
    refreshStatus: refreshStatus,
    member: member
  };

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', function(){ refreshStatus(); });
  }else{
    refreshStatus();
  }
})();
