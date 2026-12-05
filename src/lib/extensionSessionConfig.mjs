// Public identity, shared by the web bridge and the packaged extension.
export const KHACHOI_EXTENSION_ID = 'mbeejbkbfeielheinnojjiniilgkoifa';
export const WEB_SESSION_PATH = '/extension-login';
export const WEB_SESSION_TYPE = 'KHACHOI_WEB_SESSION_V1';
export const webSessionOrigins = projectId => /^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(projectId || '')
  ? [`https://${projectId}.web.app`, `https://${projectId}.firebaseapp.com`] : [];
