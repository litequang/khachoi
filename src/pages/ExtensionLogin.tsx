import {useEffect,useState} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import {auth,firebaseConfig,isFirebaseConfigured} from '../lib/firebase';
import {extensionSessionName,WEB_SESSION_TYPE,webSessionOrigins} from '../lib/extensionSessionConfig.mjs';

// Dedicated top-level page: first-party Firebase persistence, no iframe, chat
// access, task listeners, token in URL, window.postMessage or automatic export.
export function ExtensionLogin(){
 const [account,setAccount]=useState<string|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[error,setError]=useState('');
 const params=new URLSearchParams(location.hash.slice(1)),request=params.get('request'),extension=params.get('extension');
 const runtime=(globalThis as any).chrome?.runtime;
 const targetName=extensionSessionName(extension);
 const valid=isFirebaseConfigured&&!!targetName&&/^[a-f0-9-]{72}$/.test(request||'')&&webSessionOrigins(firebaseConfig.projectId).includes(location.origin);
 useEffect(()=>{if(!isFirebaseConfigured){setReady(true);return;}return onAuthStateChanged(auth,u=>{setAccount(u?.email||u?.uid||null);setReady(true);});},[]);
 async function connect(){
  if(!valid||busy||done)return;
  setBusy(true);setError('');
  try{
   await auth.authStateReady();const user=auth.currentUser;
   if(!user)throw Error('Hãy đăng nhập web Khách Ơi ở tab khác, rồi quay lại trang này.');
   if(!runtime?.sendMessage)throw Error('Chưa thấy extension được yêu cầu. Cập nhật/nạp lại bản mới rồi bấm kết nối từ extension.');
   await user.getIdToken();
   if(auth.currentUser!==user)throw Error('Tài khoản web đã thay đổi. Thử lại.');
   const response:any=await new Promise((resolve,reject)=>{
    runtime.sendMessage(extension,{type:WEB_SESSION_TYPE,request,projectId:firebaseConfig.projectId,session:{uid:user.uid,refreshToken:user.refreshToken}},(result:any)=>{
     if(runtime.lastError){reject(Error('Không kết nối được extension. Hãy mở yêu cầu mới từ extension.'));return;}
     resolve(result);
    });
   });
   if(!response?.ok||response.uid!==user.uid)throw Error(response?.error||'Chưa kết nối được tài khoản.');
   setDone(true);history.replaceState(null,'',location.pathname+location.search);
  }catch(e:any){setError(e.message||'Không kết nối được tài khoản.');}finally{setBusy(false);}
 }
 return <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6"><section className="w-full max-w-md rounded-2xl bg-white shadow-lg p-7 space-y-4">
  <h1 className="text-xl font-bold text-slate-900">Kết nối {targetName||'extension'}</h1>
  {done?<p role="status" className="text-green-700">Đã kết nối tài khoản. Bạn có thể đóng tab này và mở lại extension trên Sapo.</p>:<>
   <p className="text-slate-600">Cho phép {targetName||'extension'} sử dụng tài khoản Khách Ơi đang đăng nhập trên web trong trình duyệt này.</p>
   {ready&&<p className="font-semibold break-all">{account||'Bạn chưa đăng nhập web Khách Ơi.'}</p>}
   {!valid?<p role="alert" className="text-red-600">Yêu cầu không hợp lệ. Hãy bấm “Dùng tài khoản trên web” từ extension.</p>:<>
    {!account&&ready&&<a href="/login" target="_blank" rel="noreferrer" className="block text-blue-700 underline">Mở web để đăng nhập</a>}
    <button onClick={connect} disabled={!ready||!account||busy} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-white font-semibold disabled:opacity-50">{busy?'Đang kết nối…':'Dùng tài khoản này'}</button>
   </>}
   {error&&<p role="alert" className="text-red-600">{error}</p>}
  </>}
 </section></main>;
}
