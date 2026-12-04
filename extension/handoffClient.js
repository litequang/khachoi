export function connectHandoffs({onUpdate,enabled,visible}){
 let port=null,pingTimer=null,retryTimer=null,stopped=false;
 const ping=()=>{try{port?.postMessage({type:'ping',visible:visible(),focused:document.hasFocus()});}catch{}};
 function disconnect(){clearInterval(pingTimer);pingTimer=null;const old=port;port=null;try{old?.disconnect();}catch{}}
 function refresh(){
  if(stopped)return;
  if(!enabled()){disconnect();onUpdate(null,false);return;}
  if(port){ping();return;}
  try{
   const next=chrome.runtime.connect({name:'khachoi-handoff'});port=next;
   next.onMessage.addListener(m=>{if(port!==next||m?.type!=='handoff')return;const shown=onUpdate(m.summary,m.animate===true,m.status,m.errorCode);if(m.deliveryId&&shown===true)try{next.postMessage({type:'shown',deliveryId:m.deliveryId});}catch{}});
   next.onDisconnect.addListener(()=>{if(port!==next)return;port=null;onUpdate(null,false,'connecting');clearInterval(pingTimer);pingTimer=null;clearTimeout(retryTimer);retryTimer=setTimeout(refresh,3000);});
   ping();pingTimer=setInterval(ping,20000);
  }catch{clearTimeout(retryTimer);retryTimer=setTimeout(refresh,5000);}
 }
 return {refresh,seen(keys){try{port?.postMessage({type:'seen',keys});}catch{}},stop(){stopped=true;disconnect();clearTimeout(retryTimer);}};
}
