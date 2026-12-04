import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDocFromServer } from 'firebase/firestore';

// Authentication never creates profiles or modifies permissions. Only an admin
// provisions users; a missing/disabled profile must not reactivate itself.
export async function loginWithProfile(auth, db, username, password) {
  const email = `${username.trim().toLowerCase()}@task.local`;
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  try {
    const profile = (await getDocFromServer(doc(db, 'users', user.uid))).data();
    if (profile?.active !== true || !['ADMIN', 'SALE', 'DESIGNER'].includes(profile.role)) {
      throw new Error('Tài khoản chưa được cấp quyền hoặc đã bị khóa. Vui lòng liên hệ quản trị viên.');
    }
    return profile;
  } catch (error) {
    await signOut(auth);
    throw error;
  }
}
