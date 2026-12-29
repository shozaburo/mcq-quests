export function createConsultationClient({endpoint=new URL('./chat.php',import.meta.url).href,fetcher=fetch}={}){
  let csrf;
  return {async send(messages,{signal}={}){
    if(!csrf){const r=await fetcher(endpoint,{cache:'no-store',credentials:'same-origin',signal});if(!r.ok)throw Error('相談の準備ができませんでした。再読み込みしてください。');const c=await r.json();csrf=c.csrf;if(!c.ready)throw Error('AIの接続を準備しています。');}
    const r=await fetcher(endpoint,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-mcq-csrf':csrf},body:JSON.stringify({messages,catalogSnapshot:'latest'}),signal});const result=await r.json();if(!r.ok)throw Error(result.error||'返事を受け取れませんでした。');if(typeof result.reply!=='string'||!Array.isArray(result.suggestions))throw Error('返事を確認できませんでした。');return result;
  },reset(){csrf=null;}};
}
