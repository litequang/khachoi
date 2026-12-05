import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
const require=createRequire(import.meta.url);
// The session adapter is isolated and pinned to @firebase/auth 1.13.6. Resolve
// its extension build, never its popup/remote-script browser implementation.
export const authSessionAlias={'@firebase/auth/internal':resolve(dirname(require.resolve('@firebase/auth/package.json')),'dist/web-extension-esm/internal.js')};
