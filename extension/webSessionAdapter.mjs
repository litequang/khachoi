import {initializeApp,deleteApp} from 'firebase/app';
import {initializeAuth,inMemoryPersistence,updateCurrentUser,getIdTokenResult,reload} from 'firebase/auth/web-extension';
import {getFirestore,doc,getDoc} from 'firebase/firestore/lite';
import {UserImpl} from '@firebase/auth/internal';

// Firebase has no public User.fromJSON API. Keep this single SDK compatibility
// boundary pinned and emulator-tested. No persistence keys or SDK state are
// modified. Refresh with Firebase's server before trusting the supplied UID.
export async function validateWebSession(app,session,{configureAuth=()=>{},configureDb=()=>{}}={}){
 if(!session||typeof session.uid!=='string'||!session.uid||session.uid.length>128||typeof session.refreshToken!=='string'||session.refreshToken.length<16||session.refreshToken.length>16384)throw Error('Phiên web không hợp lệ.');
 const temporary=initializeApp(app.options,'web-session-'+crypto.randomUUID());
 try{
  const auth=initializeAuth(temporary,{persistence:inMemoryPersistence});configureAuth(auth);
  await auth.authStateReady();
  const user=UserImpl._fromJSON(auth,{uid:session.uid,emailVerified:false,isAnonymous:false,providerData:[],stsTokenManager:{refreshToken:session.refreshToken,accessToken:null,expirationTime:0}});
  const {claims}=await getIdTokenResult(user,true);
  if(claims.sub!==session.uid||claims.aud!==app.options.projectId||claims.iss!==`https://securetoken.google.com/${app.options.projectId}`)throw Error('Phiên web không thuộc tài khoản hoặc dự án này.');
  await reload(user);
  await updateCurrentUser(auth,user);
  const db=getFirestore(temporary);configureDb(db);
  const data=(await getDoc(doc(db,'users',user.uid))).data();
  if(data?.active!==true||!['SALE','DESIGNER','ADMIN'].includes(data.role))throw Error('Tài khoản chưa hoạt động hoặc chưa được cấp quyền.');
  return {user,profile:{...data,uid:user.uid,displayName:data.displayName||data.name||data.username||''}};
 }finally{await deleteApp(temporary);}
}
