import {adaptPublicCatalog,keyOf,COURSE_NAMES} from './catalog-adapter.mjs?v=20261230-current-catalog-v1';
export function searchLessons(catalog,question){
  const q=question.trim().toLocaleLowerCase('ja');
  if(!q)return [];
  const keywords=['議事録','メール','スプレッドシート','excel','画像','sns','経費','営業','会議','スキル','notebook','claude','chatgpt','google'].filter(k=>q.includes(k));
  const terms=keywords.length?keywords:q.split(/\s+/).filter(Boolean);
  return catalog.lessons.map(l=>({l,score:terms.reduce((n,t)=>n+(l.title.toLocaleLowerCase('ja').includes(t)?3:0)+(l.objective.toLocaleLowerCase('ja').includes(t)?1:0),0)})).filter(x=>x.score).sort((a,b)=>b.score-a.score||keyOf(a.l).localeCompare(keyOf(b.l),'en')).slice(0,3).map(x=>x.l);
}
// Provider interface is isolated until the integration thread supplies its contract.
// References are keys, never model-generated URLs. No remote call without provider.
export async function getConsultationReply(catalog,messages,provider,{signal}={}){
  const data=adaptPublicCatalog(catalog),question=messages.at(-1)?.content??'';
  if(typeof provider!=='function'){
    const lessons=searchLessons(data,question);
    return {source:'local-search',reply:lessons.length?'単元名と到達目標から関連する候補を探しました。内容とアクセスの確認状態を見ながら、授業の準備にお使いください。':'質問に関連する単元を見つけられませんでした。「議事録」「Excel」「メール」など、学びたいテーマを短く入力すると探せます。',lessons};
  }
  const result=await provider({messages:messages.slice(-10).map(m=>({role:m.role,content:m.content})),signal});
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  if(!result||typeof result.reply!=='string'||!result.reply.trim()||result.reply.length>10000||!Array.isArray(result.references)||!['ai','operator'].includes(result.source))throw new Error('相談回答の形式が不正');
  const byKey=new Map(data.lessons.map(l=>[keyOf(l),l]));
  const lessons=[];for(const ref of result.references){if(!ref||Object.keys(ref).some(k=>!['goalId','qid'].includes(k))||!byKey.has(keyOf(ref)))throw new Error('相談回答の課題キーが不正');if(!lessons.some(l=>keyOf(l)===keyOf(ref)))lessons.push(byKey.get(keyOf(ref)));}
  return {source:result.source,reply:result.reply,model:result.model||null,lessons:lessons.slice(0,3)};
}
