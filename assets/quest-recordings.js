/* Authenticated, read-only morning recordings for this exact goal and quest. */
(function () {
  'use strict';
  var stages={chatgpt64:'α',google64:'β',claude64:'γ'};
  var stage=(location.pathname.match(/\/stages\/([^/]+)\/quest\.html$/)||[])[1];
  var goal=stages[stage], params=new URLSearchParams(location.search), quest=(params.get('id')||'A1').toUpperCase();
  if(!goal||!/^[A-H][1-8]$/.test(quest)||document.getElementById('quest-recordings'))return;
  var action=document.getElementById('action'); if(!action)return;
  var box=document.createElement('details'); box.id='quest-recordings'; box.setAttribute('aria-label','このクエストの朝活録画');
  var title=document.createElement('summary');title.textContent='朝活の録画・メモ';
  var body=document.createElement('div');body.setAttribute('aria-live','polite');box.append(title,body);action.insertAdjacentElement('afterend',box);
  var css=document.createElement('style');css.textContent='#quest-recordings{margin:10px 0 4px;padding:0;border:0;border-top:1px solid #ffffff24;color:var(--muted,#c1b6a0);font-size:.82rem}#quest-recordings>summary{display:list-item;min-height:44px;padding:12px 4px;box-sizing:border-box;cursor:pointer}#quest-recordings>div{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:0 4px 10px}#quest-recordings a,#quest-recordings button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 12px;border:1px solid #ffffff38;border-radius:8px;background:#ffffff0a;color:inherit;text-decoration:none;font:inherit;box-sizing:border-box}#quest-recordings a:hover,#quest-recordings button:hover{background:#ffffff16}#quest-recordings a:focus-visible,#quest-recordings button:focus-visible,#quest-recordings>summary:focus-visible{outline:2px solid #d6ab62;outline-offset:2px}';document.head.append(css);
  var endpoint='https://script.google.com/macros/s/AKfycbwcWQkVDos5Jky6GCDqZk9ZBbgIz0FqAFmTOAeigLCoPCz6yl_P84GgXbHzGXacmBhp/exec';
  function token(){var tk=params.get('token')||'';if(!tk){try{tk=localStorage.getItem('mcq_member_token')||'';}catch(_){}}return tk;}
  function link(url,label){if(!/^https:\/\/(drive|docs)\.google\.com\//.test(String(url||'')))return;var a=document.createElement('a');a.href=url;a.textContent=label;a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
  function retry(text,keep){if(keep){var message=document.createElement('span');message.textContent=text;body.append(message);}else body.textContent=text;var b=document.createElement('button');b.type='button';b.textContent='再読み込み';b.onclick=load;body.append(b);}
  function load(){
    var tk=token();if(!tk){body.textContent='録画は、いつものマイページからログインして開いてください。';return;}
    body.textContent='録画を確認中…';
    var cb='p16QuestMedia_'+Date.now(), script=document.createElement('script'), finished=false;
    var timer=setTimeout(function(){done(null);},90000);
    function done(data){if(finished)return;finished=true;clearTimeout(timer);script.remove();delete window[cb];
      if(!data||!data.ok){retry(data&&data.error==='access_denied'?'この録画の受講権限を確認できません。':'録画を取得できませんでした。');return;}
      body.replaceChildren();var recordings=0;
      (data.items||[]).forEach(function(item){var date=String(item.date||'').replace(/-/g,'/');(item.recordings||[]).forEach(function(r,i){link(r.url,date+' 録画'+(item.recordings.length>1?' '+(i+1):''));recordings++;});(item.notes||[]).forEach(function(n){link(n.url,date+' メモ');});});
      if(!body.childElementCount)body.textContent=data.partial?'一部の録画を確認できませんでした。':'このクエストの録画はまだ登録されていません。';
      else if(!recordings){var note=document.createElement('span');note.textContent='録画は未登録です';body.append(note);}
      if(data.partial)retry('一部の録画を取得できませんでした。',true);
    }
    window[cb]=done;script.onerror=function(){done(null);};script.referrerPolicy='no-referrer';script.src=endpoint+'?api=questMedia&goal='+encodeURIComponent(goal)+'&quest='+encodeURIComponent(quest)+'&token='+encodeURIComponent(tk)+'&callback='+cb;document.head.append(script);
  }
  load();
})();
