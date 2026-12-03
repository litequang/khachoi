import React,{useState} from 'react';
import {collection,doc,documentId,getDocFromServer,getDocsFromServer,query,orderBy,limit,startAfter,writeBatch,deleteField,serverTimestamp} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {useAuth} from '../lib/auth';
import {conversationMetadata} from '../lib/conversation.mjs';
const PAGE=150;
export function ConversationMigration({disabled=false}:{disabled?:boolean}) {
  const {user}=useAuth();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [progress,setProgress]=useState<any>(null);
  const marker=doc(db,'system','conversationIndexV1');
  const run=async(reset=false)=>{
    if(busy||disabled||user?.role!=='ADMIN')return;
    if(!window.confirm(reset?'Bắt đầu lại từ đầu? Chỉ ghi metadata thiếu/sai; không xóa task.':'Quét tối đa 150 task và cập nhật metadata thiếu/sai? Hãy chạy sau khi toàn bộ web app đã cập nhật, không phục hồi backup đồng thời.'))return;
    setBusy(true);setMessage('');
    try{
      const prior=(await getDocFromServer(marker)).data()||{};
      if(prior.complete&&!reset){setProgress(prior);setMessage('Đã hoàn thành.');return;}
      const cursor=reset?null:prior.cursor;
      const q=query(collection(db,'tasks'),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(PAGE));
      const snap=await getDocsFromServer(q);
      const batch=writeBatch(db);let changed=0;
      for(const d of snap.docs){
        const data=d.data();const meta=conversationMetadata(data);
        if(meta){
          if(Object.entries(meta).some(([key,value])=>data[key]!==value)){
            // Retain valid numeric sort timestamp on already-indexed new tasks.
            const patch={...meta,conversationSortMs:Number.isFinite(data.conversationSortMs)&&data.conversationKey===meta.conversationKey?data.conversationSortMs:meta.conversationSortMs};
            if(Object.entries(patch).some(([key,value])=>data[key]!==value)){batch.update(d.ref,patch);changed++;}
          }
        }else if(['conversationKey','conversationId','tenant','source','conversationSortMs'].some(key=>key in data)){
          batch.update(d.ref,{conversationKey:deleteField(),conversationId:deleteField(),tenant:deleteField(),source:deleteField(),conversationSortMs:deleteField()});changed++;
        }
      }
      const next={cursor:snap.docs.at(-1)?.id||cursor||null,scanned:(reset?0:prior.scanned||0)+snap.size,changed:(reset?0:prior.changed||0)+changed,complete:snap.size<PAGE};
      batch.set(marker,{...next,updatedAt:serverTimestamp()});
      await batch.commit();setProgress(next);setMessage(next.complete?'Hoàn tất chuẩn hóa.':'Đã lưu tiến độ. Bấm tiếp tục để chạy lô sau.');
    }catch(e){setMessage('Chưa hoàn tất: '+(e instanceof Error?e.message:String(e)));}
    finally{setBusy(false);}
  };
  if(user?.role!=='ADMIN')return null;
  return <section className="p-4 border border-gray-200 rounded-lg space-y-3">
    <h4 className="font-semibold text-sm">Chuẩn hóa hội thoại Sapo (một lần)</h4>
    <p className="text-xs text-gray-600">Chạy từng lô tối đa 150 task. Chỉ cập nhật metadata, giữ nguyên link và trạng thái. Mỗi lô phát sinh lượt đọc và ghi cho task cần sửa. Không chạy trên hai máy đồng thời.</p>
    {progress&&<p className="text-xs">Đã quét {progress.scanned} · Cập nhật {progress.changed} · {progress.complete?'Hoàn tất':'Chưa hoàn tất'}</p>}
    <div className="flex gap-2 flex-wrap"><button disabled={busy||disabled} onClick={()=>void run()} className="px-3 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50 text-sm">{busy?'Đang xử lý…':'Tiếp tục chuẩn hóa'}</button><button disabled={busy||disabled} onClick={()=>void run(true)} className="px-3 py-2 border rounded-lg text-sm disabled:opacity-50">Quét lại từ đầu</button></div>
    {message&&<p role="status" className="text-xs">{message}</p>}
  </section>;
}
