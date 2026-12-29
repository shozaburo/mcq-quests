import {adaptPublicCatalog,COURSE_NAMES} from './catalog-adapter.mjs?v=20261230-current-catalog-v1';
import {getConsultationReply} from './reika-consultation.mjs?v=20261230-current-catalog-v1';
const atlasUrl=new URL('./assets/reika-spritesheet-v2.png',import.meta.url).href;
const staticUrl=new URL('./assets/reika-static.png',import.meta.url).href;
function el(tag,text='',className=''){const n=document.createElement(tag);n.textContent=text;if(className)n.className=className;return n;}
export function mountReikaDrawer({catalog,consultationProvider=null,host=document.body}={}){
  const data=adaptPublicCatalog(catalog);if(host.querySelector('.mcq-reika-rail'))throw new Error('麗夏は1画面に1つだけ配置してください');
  let provider=consultationProvider,hidden=false,paused=true,frame=0,x=0,direction=1,last=0,raf=0,request=0,controller,timeout,busy=false,destroyed=false;
  const messages=[],mq=window.matchMedia('(prefers-reduced-motion: reduce)');
  host.classList.add('mcq-floating-enabled');
  const rail=el('aside','','mcq-reika-rail');rail.setAttribute('aria-label','麗夏への相談');
  const character=el('button','','mcq-walking-character');character.setAttribute('aria-label','大塚麗夏に質問・相談する');character.title='クリックして麗夏に相談';
  const sprite=el('span','','mcq-walk-sprite');sprite.setAttribute('aria-hidden','true');sprite.style.backgroundImage=`url("${atlasUrl}")`;
  const still=el('img');still.src=staticUrl;still.alt='';sprite.append(still);character.append(sprite,el('span','麗夏に相談','mcq-character-label'));
  const controls=el('div','','mcq-rail-controls'),pause=el('button','移動を止める'),hide=el('button','非表示'),show=el('button','麗夏を再表示');show.hidden=true;controls.append(pause,hide,show);rail.append(character,controls);host.append(rail);
  const dialog=el('dialog','','mcq-consultation-drawer');dialog.setAttribute('aria-label','大塚麗夏の質問・相談パネル');
  const header=el('div','','mcq-drawer-header'),close=el('button','閉じる');header.append(el('h2','麗夏に相談'),close);dialog.append(header);
  const status=el('p','','mcq-drawer-status');status.setAttribute('role','status');dialog.append(status);
  const log=el('div','','mcq-chat-log');log.setAttribute('role','log');log.setAttribute('aria-label','質問と回答');log.setAttribute('aria-live','polite');dialog.append(log);
  const examples=el('div','','mcq-question-examples');for(const q of ['エージェント編は何から始める？','PC基礎を学びたい','議事録を学びたい']){const b=el('button',q);b.onclick=()=>{input.value=q;input.focus();};examples.append(b);}dialog.append(examples);
  const form=el('form','','mcq-chat-form'),label=el('label','質問・相談'),input=el('textarea'),send=el('button','相談する'),cancel=el('button','回答を中止');input.rows=3;input.maxLength=1000;input.placeholder='学びたいこと、授業で困っていることなど';label.append(input);send.type='submit';cancel.type='button';cancel.hidden=true;form.append(label,send,cancel);dialog.append(form);host.append(dialog);
  function statusText(){status.textContent=provider?'相談回答の接続があります。リンクは教材台帳から表示します。':'AI回答は未接続です。現在はこのPC内の単元検索で回答します。入力した相談は外部へ送信しません。';}
  function paintStatic(){still.hidden=false;sprite.style.backgroundPosition='0px 0px';}
  function updateControls(){pause.disabled=mq.matches||dialog.open;pause.textContent=mq.matches?'静止表示':paused?'移動を再開':'移動を止める';character.hidden=hidden;pause.hidden=hidden;hide.hidden=hidden;show.hidden=!hidden;}
  function bounds(){return Math.max(0,rail.clientWidth-108);}
  function stop(){cancelAnimationFrame(raf);raf=0;last=0;paintStatic();}
  function tick(time){if(destroyed||hidden||paused||mq.matches||document.hidden||dialog.open){stop();return;}const dt=last?Math.min(50,time-last):0;last=time;x+=direction*dt*.055;if(x>=bounds()){x=bounds();direction=-1;}if(x<=0){x=0;direction=1;}frame=Math.floor(time/140)%8;character.style.transform=`translateX(${x}px)`;still.hidden=true;sprite.style.backgroundPosition=`${-frame*96}px ${direction===1?-104:-208}px`;raf=requestAnimationFrame(tick);}
  function start(){stop();updateControls();if(!destroyed&&!hidden&&!paused&&!mq.matches&&!document.hidden&&!dialog.open)raf=requestAnimationFrame(tick);}
  function resize(){x=Math.min(x,bounds());character.style.transform=`translateX(${x}px)`;}
  function abortReply(){request++;controller?.abort();clearTimeout(timeout);busy=false;send.disabled=false;cancel.hidden=true;}
  function open(){stop();statusText();dialog.showModal();updateControls();input.focus();}
  function closePanel(){abortReply();dialog.close();start();character.focus();}
  character.onclick=open;close.onclick=closePanel;dialog.addEventListener('cancel',e=>{e.preventDefault();closePanel();});
  pause.onclick=()=>{paused=!paused;start();};hide.onclick=()=>{hidden=true;stop();updateControls();show.focus();};show.onclick=()=>{hidden=false;start();character.focus();};cancel.onclick=()=>{abortReply();appendMessage('system','回答を中止しました。');statusText();};
  function appendMessage(role,text){const article=el('article','','mcq-chat-message mcq-chat-'+role);article.append(el('p',role==='user'?'あなた':role==='system'?'接続状況':'麗夏','mcq-chat-speaker'),el('p',text));log.append(article);log.scrollTop=log.scrollHeight;return article;}
  function appendReferences(article,lessons){const list=el('div','','mcq-chat-references');for(const l of lessons){const item=el('article');item.append(el('p',`${COURSE_NAMES[l.goalId]} / ${l.goalId} ${l.qid} · ${l.title}`),el('p',l.reviewStatus==='verified'?'内容確認済み':'内容未確認・候補の単元','mcq-drawer-meta'));if(l.lessonUrl){const a=el('a','単元ページ（アクセス未確認）↗');a.href=l.lessonUrl;a.target='_blank';a.rel='noopener noreferrer';item.append(a);}list.append(item);}article.append(list);log.scrollTop=log.scrollHeight;}
  form.onsubmit=async e=>{e.preventDefault();const q=input.value.trim();if(!q||busy)return;appendMessage('user',q);messages.push({role:'user',content:q});input.value='';busy=true;send.disabled=true;cancel.hidden=false;controller=new AbortController();const id=++request;status.textContent=provider?'回答を待っています…':'PC内の単元を探しています…';timeout=setTimeout(()=>{if(id===request){abortReply();appendMessage('system','回答を取得できませんでした。もう一度お試しください。');statusText();}},30000);
    try{const result=await getConsultationReply(data,messages,provider,{signal:controller.signal});if(id!==request||destroyed)return;const article=appendMessage('assistant',result.reply);article.append(el('p',result.source==='local-search'?'回答方法：ローカル単元検索（AI未接続）':result.source==='ai'?'回答モデル：'+(result.model||'AI'):'回答方法：接続先の担当者','mcq-drawer-meta'));appendReferences(article,result.lessons);messages.push({role:'assistant',content:result.reply});}
    catch(e){if(id===request&&!destroyed)appendMessage('system','相談回答に接続できませんでした。質問を短くして再試行するか、教材一覧で検索してください。');}
    finally{if(id===request&&!destroyed){clearTimeout(timeout);busy=false;send.disabled=false;cancel.hidden=true;statusText();input.focus();}}
  };
  function visibility(){if(document.hidden){stop();abortReply();statusText();}else start();}
  document.addEventListener('visibilitychange',visibility);window.addEventListener('resize',resize);mq.addEventListener('change',start);
  const atlas=new Image();atlas.onerror=()=>{paused=true;stop();updateControls();pause.disabled=true;pause.textContent='静止表示';};atlas.src=atlasUrl;
  statusText();appendMessage('assistant','こんにちは、大塚麗夏です。何を学びたいですか？ 最新の5コース・320スキルの公開教材一覧から、あなたの次の一歩を探します。');start();
  return {setProvider(value){abortReply();provider=typeof value==='function'?value:null;statusText();},destroy(){destroyed=true;abortReply();stop();if(dialog.open)dialog.close();dialog.remove();rail.remove();host.classList.remove('mcq-floating-enabled');document.removeEventListener('visibilitychange',visibility);window.removeEventListener('resize',resize);mq.removeEventListener('change',start);}};
}
