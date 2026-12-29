// MCQ catalog-contract-v1, isolated from existing globals and history APIs.
export const COURSES = Object.freeze({'θ':'chatgpt64','β':'google64','γ':'claude64','EJ':'agent64','PC':'pc64'});
export const COURSE_NAMES = Object.freeze({'θ':'ChatGPT編','β':'Google編','γ':'Claude編','EJ':'エージェント編','PC':'PC基礎スキル編'});
export const keyOf = ({goalId,qid}) => JSON.stringify([goalId,qid]);
const fields = ['goalId','qid','course','title','objective','lessonUrl','nextMorningDate','reviewStatus','prerequisites','materials'];
function only(obj, keys) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) || Object.keys(obj).some(k=>!keys.includes(k))) throw new Error('公開データ契約外の項目');
}
export function dateValue(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value+'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10)===value ? time : null;
}
export function safeUrl(value) {
  if (typeof value !== 'string' || value !== value.trim()) return null;
  try { const u=new URL(value); return u.protocol==='https:' && !u.username && !u.password ? value : null; } catch {return null;}
}
function validKey(value) {return Object.hasOwn(COURSES,value?.goalId) && /^[A-H][1-8]$/.test(value?.qid);}
export function adaptPublicCatalog(input) {
  only(input,['schemaVersion','status','snapshotHash','generatedAt','lessons']);
  if(input.schemaVersion!=='1.0' || !['migration-candidate','published'].includes(input.status) || typeof input.snapshotHash!=='string' || !input.snapshotHash || !Number.isFinite(Date.parse(input.generatedAt)) || !Array.isArray(input.lessons)) throw new Error('教材台帳の形式が一致しません');
  const seen=new Set();
  const lessons=input.lessons.map(l=>{
    only(l,fields);
    if(!validKey(l) || l.course!==COURSES[l.goalId] || seen.has(keyOf(l))) throw new Error('課題キーの重複またはコース不一致');
    seen.add(keyOf(l));
    if(typeof l.title!=='string' || !l.title || typeof l.objective!=='string' || !['unreviewed','verified','needs-review'].includes(l.reviewStatus)) throw new Error('単元情報が不正');
    if(l.lessonUrl!==null && !safeUrl(l.lessonUrl)) throw new Error('教材リンクが不正');
    if(l.nextMorningDate!==null && dateValue(l.nextMorningDate)===null) throw new Error('朝活日が不正');
    if(!Array.isArray(l.materials)||!Array.isArray(l.prerequisites)) throw new Error('教材・前提関係が不正');
    const prerequisites=l.prerequisites.map(p=>{only(p,['goalId','qid']);if(!validKey(p)||keyOf(p)===keyOf(l))throw new Error('前提キーが不正');return Object.freeze({goalId:p.goalId,qid:p.qid});});
    const materials=l.materials.map(m=>{only(m,['kind','url','label']);if(!safeUrl(m.url)||typeof m.kind!=='string'||typeof m.label!=='string')throw new Error('公開素材が不正');return Object.freeze({kind:m.kind,url:m.url,label:m.label});});
    return Object.freeze({...l,prerequisites:Object.freeze(prerequisites),materials:Object.freeze(materials)});
  });
  return Object.freeze({schemaVersion:input.schemaVersion,status:input.status,snapshotHash:input.snapshotHash,generatedAt:input.generatedAt,lessons:Object.freeze(lessons)});
}
export function todayInTokyo(now=new Date()) {
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value])); return `${p.year}-${p.month}-${p.day}`;
}
