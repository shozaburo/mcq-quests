import {adaptPublicCatalog,keyOf,dateValue,COURSES} from './catalog-adapter.mjs?v=20261230-current-catalog-v1';
// No model, report body, EXP write, or URL generation occurs here.
export function recommend(input,{today,purpose='',goalId='',history=null}={}) {
  const catalog=adaptPublicCatalog(input), day=dateValue(today);
  if(day===null) throw new Error('日本時間の日付が必要です');
  if(goalId && !Object.hasOwn(COURSES,goalId)) throw new Error('対象外コース');
  if(typeof purpose!=='string') throw new Error('目的が不正');
  const historyUsed=history?.status==='verified' && Array.isArray(history.cleared) && history.cleared.every(p=>Object.hasOwn(COURSES,p?.goalId)&&/^[A-H][1-8]$/.test(p?.qid));
  const cleared=new Set(historyUsed?history.cleared.map(keyOf):[]);
  const terms=purpose.trim().toLocaleLowerCase('ja').split(/\s+/).filter(Boolean);
  const candidates=catalog.lessons.filter(l=>(!goalId||l.goalId===goalId) && l.reviewStatus==='verified' && l.lessonUrl && l.materials.length && !cleared.has(keyOf(l)) && l.prerequisites.every(p=>cleared.has(keyOf(p))));
  const scored=candidates.map(l=>{
    const next=dateValue(l.nextMorningDate), upcoming=next!==null&&next>=day, soon=upcoming&&next-day<=7*86400000;
    const match=terms.some(t=>(l.title+' '+l.objective).toLocaleLowerCase('ja').includes(t));
    return {l,soon,match,next:upcoming?next:Infinity,score:(soon?100:0)+(match?30:0)};
  }).sort((a,b)=>b.score-a.score||a.next-b.next||keyOf(a.l).localeCompare(keyOf(b.l),'en'));
  return {historyUsed,catalogStatus:catalog.status,items:scored.slice(0,3).map(({l,soon,match})=>({lesson:l,reason:soon?'7日以内の朝活に備える教材です。':match?'選んだ目的に関連する教材です。':l.prerequisites.length?'確認できた前提マスを踏まえて進められます。':'前提マスなしで取り組める教材です。'}))};
}
