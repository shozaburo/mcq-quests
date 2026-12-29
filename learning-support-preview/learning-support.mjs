import {adaptPublicCatalog,COURSE_NAMES,todayInTokyo} from './catalog-adapter.mjs?v=20261230-current-catalog-v1';
import {recommend} from './recommendations.mjs?v=20261230-current-catalog-v1';
import {loadInstructorIndex} from './teacher-adapter.mjs?v=20261230-current-catalog-v1';
const sheetUrl=new URL('./assets/reika-spritesheet-v2.png',import.meta.url).href;
const staticUrl=new URL('./assets/reika-static.png',import.meta.url).href;
function el(tag,text='',className='') {const n=document.createElement(tag);n.textContent=text;if(className)n.className=className;return n;}
function link(url,text){const a=el('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function labeled(text,node){const label=el('label',text);label.append(node);return label;}
function courseSelect(){const s=el('select');s.append(new Option('5コースすべて',''));for(const [k,v]of Object.entries(COURSE_NAMES))s.append(new Option(v,k));return s;}
export function mountLearningSupport(root,{catalog,history=null,today=todayInTokyo(),instructorProvider=null,view='learner'}={}) {
  root.replaceChildren();root.classList.add('mcq-support');
  let data;try{data=adaptPublicCatalog(catalog);}catch{root.append(el('p','教材データを確認できません。担当者による形式の確認が必要です。','mcq-error'));return {destroy(){root.replaceChildren();}};}
  let destroyed=false,animationTimer,expiryTimer,abort,requestId=0,teacherCatalog=null;
  const teacherView=view==='teacher';
  root.classList.toggle('mcq-teacher-view',teacherView);
  const mq=window.matchMedia('(prefers-reduced-motion: reduce)');
  const notice=el('p',data.status==='migration-candidate'?'移行候補の教材データです。公開前の確認が必要です。':'公開版の教材データです。','mcq-notice');root.append(notice);
  const learner=el('section','','mcq-section');learner.setAttribute('aria-label','学習のおすすめ');
  const intro=el('div','','mcq-intro'),copy=el('div');copy.append(el('p','LEARNING CONCIERGE','mcq-eyebrow'),el('h2','次の一歩を、ひとつずつ。'),el('p','目的と朝活の予定から、今取り組める教材を最大3件ご案内します。','mcq-muted'));
  const reika=el('aside','','mcq-reika');reika.setAttribute('aria-label','大塚麗夏の案内');
  const sprite=el('span','','mcq-sprite');sprite.setAttribute('aria-hidden','true');sprite.hidden=true;sprite.style.backgroundImage=`url("${sheetUrl}")`;
  const still=el('img','','mcq-still');still.src=staticUrl;still.alt='';still.width=96;still.height=104;
  const reikaName=el('p','大塚麗夏','mcq-reika-name'),play=el('button','動きを見る'),close=el('button','閉じる');close.setAttribute('aria-label','麗夏の表示を閉じる');
  reika.append(still,sprite,reikaName,play,close);intro.append(copy,reika);learner.append(intro);
  let atlasFailed=false;const atlas=new Image();atlas.src=sheetUrl;atlas.onerror=()=>{atlasFailed=true;stop();play.disabled=true;play.textContent='静止表示';};
  function stop(){clearInterval(animationTimer);animationTimer=null;sprite.style.backgroundPosition='0px 0px';sprite.hidden=true;still.hidden=false;play.textContent=mq.matches||atlasFailed?'静止表示':'動きを見る';}
  function animate(){stop();if(mq.matches||document.hidden||atlasFailed)return;let frame=0;still.hidden=true;sprite.hidden=false;play.textContent='動きを止める';sprite.style.backgroundPosition='0px -312px';animationTimer=setInterval(()=>{frame++;if(frame>=12){stop();return;}sprite.style.backgroundPosition=`${-(frame%4)*96}px -312px`;},200);}
  play.onclick=()=>animationTimer?stop():animate();
  const reappear=el('button','麗夏を表示','mcq-reappear');reappear.hidden=true;copy.append(reappear);
  close.onclick=()=>{stop();reika.hidden=true;reappear.hidden=false;reappear.focus();};
  reappear.onclick=()=>{reika.hidden=false;reappear.hidden=true;close.focus();};
  function motion(){stop();play.disabled=mq.matches||atlasFailed;play.textContent=mq.matches||atlasFailed?'静止表示':'動きを見る';}
  function visibility(){if(document.hidden){stop();clearTeacher('教材一覧を再確認してください。');}}
  mq.addEventListener('change',motion);document.addEventListener('visibilitychange',visibility);motion();
  const form=el('form','','mcq-controls'),purpose=el('input'),course=courseSelect();purpose.type='search';purpose.placeholder='例：議事録、スプレッドシート';purpose.maxLength=100;
  const submit=el('button','おすすめを更新','mcq-primary');submit.type='submit';form.append(labeled('学びたいこと',purpose),labeled('コース',course),submit);learner.append(form);
  const context=el('p','','mcq-muted'),cards=el('div','','mcq-cards');cards.setAttribute('aria-live','polite');learner.append(context,cards);
  function renderRecommendations(){const result=recommend(data,{today,purpose:purpose.value,goalId:course.value,history});context.textContent=result.historyUsed?'確認済みの本人履歴を使っています。クリア済みのマスは除外します。':'本人履歴は使っていません。目的・予定と前提マスのない教材から選んでいます。';cards.replaceChildren();
    for(const {lesson:l,reason} of result.items){const card=el('article','','mcq-card'),meta=el('div','','mcq-card-meta');meta.append(el('span',COURSE_NAMES[l.goalId],'mcq-pill'),el('span',`${l.goalId} ${l.qid}`));card.append(meta,el('h3',l.title),el('p',l.objective,'mcq-objective'),el('p',reason,'mcq-reason'));if(l.nextMorningDate&&l.nextMorningDate>=today)card.append(el('p','次回朝活 '+l.nextMorningDate,'mcq-date'));card.append(link(l.lessonUrl,'教材を開く ↗'));cards.append(card);}
    if(!result.items.length)cards.append(el('p','今の条件で案内できる確認済み教材はありません。目的やコースを変更するか、講師へ確認してください。','mcq-empty'));
  }
  form.onsubmit=e=>{e.preventDefault();renderRecommendations();};renderRecommendations();root.append(learner);
  const index=el('section','','mcq-section');index.setAttribute('aria-label','講師用教材索引');index.append(el('p','TEACHER INDEX','mcq-eyebrow'),el('h2','授業の教材を探す'),el('p','コース・マス・単元名から検索できます。公開教材の一覧と、講師権限の確認を分けています。','mcq-muted'));
  const status=el('p','','mcq-access');status.setAttribute('role','status');const access=el('button','講師権限を確認'),clear=el('button','講師表示を終了');clear.hidden=true;
  if(!teacherView)index.append(status,access,clear);
  const courseTabs=el('div','','mcq-course-tabs');courseTabs.setAttribute('aria-label','コース別に教材を表示');
  const tabButtons=[];
  if(teacherView){for(const [goal,name]of [['','すべて'],...Object.entries(COURSE_NAMES)]){const b=el('button',`${name} · ${data.lessons.filter(l=>!goal||l.goalId===goal).length}マス`);b.type='button';b.setAttribute('aria-pressed',goal?'false':'true');b.onclick=()=>{indexCourse.value=goal;page=0;renderIndex();};tabButtons.push([goal,b]);courseTabs.append(b);}index.append(el('p','限定教材の権限は未接続です。公開データの単元一覧を閲覧できます。','mcq-muted'),courseTabs);}
  const filters=el('div','','mcq-controls'),query=el('input'),indexCourse=courseSelect(),review=el('select');query.type='search';query.placeholder='例：θ C5、議事録';review.append(new Option('確認状態すべて',''),new Option('内容確認済み','verified'),new Option('内容未確認','unreviewed'),new Option('要再確認','needs-review'));filters.append(labeled('教材を検索',query),labeled('コース',indexCourse),labeled('確認状態',review));index.append(filters);
  const count=el('p','','mcq-muted'),rows=el('div','','mcq-index');count.setAttribute('aria-live','polite');index.append(count,rows);root.append(index);
  let page=0;const pageSize=16,nav=el('nav','','mcq-pagination'),prev=el('button','前の16件'),next=el('button','次の16件');nav.setAttribute('aria-label','教材一覧のページ');nav.append(prev,next);if(teacherView)index.append(nav);
  prev.onclick=()=>{page=Math.max(0,page-1);renderIndex();count.scrollIntoView({block:'start'});};next.onclick=()=>{page++;renderIndex();count.scrollIntoView({block:'start'});};
  function renderIndex(){const current=teacherCatalog??data,terms=query.value.trim().toLocaleLowerCase('ja').split(/\s+/).filter(Boolean);const result=current.lessons.filter(l=>(!indexCourse.value||l.goalId===indexCourse.value)&&(!review.value||l.reviewStatus===review.value)&&terms.every(t=>(`${l.goalId} ${l.qid} ${l.title} ${l.objective}`).toLocaleLowerCase('ja').includes(t)));rows.replaceChildren();page=Math.min(page,Math.max(0,Math.ceil(result.length/pageSize)-1));const shown=teacherView?result.slice(page*pageSize,(page+1)*pageSize):result;count.textContent=`${result.length}件・${teacherCatalog?'認証後に取得した公開教材':'公開教材のみ'}${teacherView&&result.length?' / '+(page*pageSize+1)+'〜'+(page*pageSize+shown.length)+'件を表示':''}`;
    for(const [goal,b]of tabButtons)b.setAttribute('aria-pressed',String(indexCourse.value===goal));prev.disabled=page===0;next.disabled=(page+1)*pageSize>=result.length;nav.hidden=!teacherView||result.length<=pageSize;
    for(const l of shown){const row=el('article','','mcq-index-row'),head=el('div');head.append(el('span',`${COURSE_NAMES[l.goalId]} / ${l.goalId} ${l.qid}`,'mcq-muted'),el('h3',l.title),el('p',l.objective,'mcq-objective'));const materials=el('div','','mcq-materials');for(const m of l.materials)materials.append(link(m.url,m.label||m.kind));if(!l.materials.length)materials.append(el('span','公開承認済みの素材なし · 素材アクセス未確認','mcq-muted'));if(teacherView&&l.lessonUrl)materials.append(link(l.lessonUrl,'単元ページ（アクセス未確認）↗'));const state=el('span',{'verified':'内容確認済み','unreviewed':'内容未確認','needs-review':'要再確認'}[l.reviewStatus],'mcq-pill '+(l.reviewStatus==='verified'?'mcq-verified':'mcq-pending'));row.append(head,state,materials);rows.append(row);}
    if(!result.length)rows.append(el('p','条件に合う教材がありません。','mcq-empty'));
  }
  function clearTeacher(message){requestId++;abort?.abort();clearTimeout(expiryTimer);teacherCatalog=null;clear.hidden=true;status.textContent=message||(instructorProvider?'講師情報は取得していません。サーバー側で閲覧権限を確認します。':'講師権限は未接続です。限定教材・解答は取得していません。');access.disabled=!instructorProvider;renderIndex();}
  access.onclick=async()=>{clearTeacher('権限を確認しています…');const id=requestId;abort=new AbortController();access.disabled=true;clear.hidden=false;try{const result=await loadInstructorIndex(instructorProvider,{signal:abort.signal});if(destroyed||id!==requestId)return;if(result.status!=='authorized'){clearTeacher(result.status==='expired'?'権限確認が期限切れです。':'閲覧が許可されませんでした。公開教材のみ表示します。');return;}teacherCatalog=result.catalog;status.textContent='サーバー側の権限確認結果を受信しました。現在の実装は公開教材のみ対応しています。';clear.hidden=false;access.disabled=false;expiryTimer=setTimeout(()=>clearTeacher('権限確認が期限切れです。再確認してください。'),Math.min(result.expiresAt-Date.now(),2147483647));renderIndex();}catch(e){if(id===requestId&&!destroyed)clearTeacher('権限を確認できませんでした。公開教材のみ表示します。');}};
  clear.onclick=()=>clearTeacher();const resetIndex=()=>{page=0;renderIndex();};query.oninput=resetIndex;indexCourse.onchange=resetIndex;review.onchange=resetIndex;clearTeacher();
  if(teacherView){root.classList.add('mcq-teacher-view');const learnerDetails=el('details','','mcq-section mcq-secondary'),summary=el('summary','学習者向けおすすめ・麗夏の表示を見る');learnerDetails.append(summary,learner);const permissions=el('details','','mcq-permissions');permissions.append(el('summary','講師限定教材の接続状況'),status,access,clear);index.append(permissions);root.append(learnerDetails);}
  return {setHistory(value){history=value;renderRecommendations();},destroy(){destroyed=true;abort?.abort();clearTimeout(expiryTimer);stop();mq.removeEventListener('change',motion);document.removeEventListener('visibilitychange',visibility);root.replaceChildren();}};
}

