// Compatible with the integration thread's consultation-client/chat.php contract.
// Same-origin endpoint only. Never embed a secret or connect a remote endpoint silently.
export function createConsultationProvider({endpoint,expectedSnapshot,fetcher=fetch,origin=location.origin}={}){
  if(typeof endpoint!=='string'||!endpoint||typeof expectedSnapshot!=='string'||!expectedSnapshot)throw new Error('相談の接続先と教材台帳版を指定してください');
  const url=new URL(endpoint,origin);
  if(url.origin!==origin||!['http:','https:'].includes(url.protocol))throw new Error('相談は同一サイトの接続先が必要です');
  let csrf;
  return async ({messages,signal})=>{
    if(!csrf){const prepared=await fetcher(url.href,{cache:'no-store',credentials:'same-origin',signal});if(!prepared.ok)throw new Error('相談回答は未接続です');const info=await prepared.json();if(!info.ready||typeof info.csrf!=='string'||!info.csrf)throw new Error('相談回答は準備中です');csrf=info.csrf;}
    const recent=messages.slice(-10).map(m=>({role:m.role,content:m.content.slice(0,1600)}));while(recent.reduce((n,m)=>n+m.content.length,0)>6800&&recent.length>1)recent.shift();
    const response=await fetcher(url.href,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-mcq-csrf':csrf},body:JSON.stringify({messages:recent,catalogSnapshot:expectedSnapshot}),signal});
    const result=await response.json();if(!response.ok)throw new Error('相談回答を取得できません');
    if(typeof result.reply!=='string'||!Array.isArray(result.suggestions)||result.catalogSnapshot!==expectedSnapshot)throw new Error('回答の教材台帳版が一致しません');
    return {source:'ai',reply:result.reply,model:typeof result.model==='string'?result.model:null,references:result.suggestions.map(({goalId,qid})=>({goalId,qid}))};
  };
}
