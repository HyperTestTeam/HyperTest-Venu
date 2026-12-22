// Framework-independent lifecycle so StrictMode shares initialization and stale work cannot commit.
const configuredTimeout = Number(import.meta.env?.VITE_AUTH_VERIFICATION_TIMEOUT_MS);
export const AUTH_RESTORE_TIMEOUT_MS = Number.isFinite(configuredTimeout) && configuredTimeout >= 8000 && configuredTimeout <= 30000 ? configuredTimeout : 10_000;
export function createAuthLifecycle({ read, write, clear, validate, resetCaches = () => {}, onValidated = () => {}, changed = () => {}, validationTimeoutMs = AUTH_RESTORE_TIMEOUT_MS }) {
  const initial = read();
  let state = { status: initial.token || initial.refreshToken ? 'INITIALIZING' : 'UNAUTHENTICATED', profile: null };
  let generation = 0;
  let pending = null;
  let controller = null;
  let lastValidatedAt = 0;
  const listeners = new Set();
  const publish = next => { state = next; listeners.forEach(fn => fn()); };
  function end(status = 'UNAUTHENTICATED', broadcast = true) {
    generation += 1;
    controller?.abort();
    pending = null;
    clear();
    resetCaches();
    publish({ status, profile: null });
    if (broadcast) changed('logout');
  }
  function restore({ force = false, background, minimumAgeMs = 0, initializationReason = state.initializationReason } = {}) {
    if (pending) return pending;
    if (!force && state.status !== 'INITIALIZING') return Promise.resolve(state);
    const credentials = read();
    const confirmed = Boolean(state.profile && state.email === credentials.email);
    if (confirmed && minimumAgeMs > 0 && Date.now() - lastValidatedAt < minimumAgeMs) return Promise.resolve(state);
    const keepMounted = confirmed && background !== false;
    if (!credentials.token && !credentials.refreshToken) {
      publish({ status: 'UNAUTHENTICATED', profile: null });
      return Promise.resolve(state);
    }
    const id = ++generation;
    const activeController = new AbortController();
    controller = activeController;
    let deadline;
    if (!keepMounted) publish({ status: 'INITIALIZING', profile: null, initializationReason });
    const timeout = new Promise((_, reject) => {
      deadline = setTimeout(() => { reject(new Error('Session validation timed out. Please retry.')); activeController.abort(); }, validationTimeoutMs);
    });
    const cancelled = new Promise((_, reject) => activeController.signal.addEventListener('abort', () => reject(new Error('Session validation cancelled.')), { once: true }));
    const work = Promise.race([Promise.resolve().then(() => validate(credentials, { signal: activeController.signal })), timeout, cancelled]).then(profile => {
      if (id !== generation) return state;
      if (!profile || typeof profile !== 'object' || !profile.email
        || profile.email.trim().toLowerCase() !== credentials.email.trim().toLowerCase()) {
        throw new Error('Session profile could not be verified.');
      }
      onValidated(credentials, profile);
      lastValidatedAt = Date.now();
      publish({ status: 'AUTHENTICATED', profile, ...read() });
      return state;
    }).catch(error => {
      if (id !== generation) return state;
      if (error?.response?.status === 401) end('UNAUTHENTICATED');
      else if (keepMounted) publish({ ...state, status: 'AUTHENTICATED', validationError: error.message || 'Session validation is temporarily unavailable.' });
      else publish({ status: 'TEMPORARILY_UNAVAILABLE', profile: null, initializationReason });
      return state;
    }).finally(() => { clearTimeout(deadline); if (pending === work) pending = null; if (controller === activeController) controller = null; });
    pending = work;
    return work;
  }
  async function signIn(data, email = '', beforeValidation = () => {}) {
    if (!data?.access_token && !data?.token) throw new Error('Authentication token was not received.');
    end('INITIALIZING', false);
    try { write({ ...data, token: data.access_token || data.token, email: (data.email || data.user?.email || email).trim().toLowerCase(),
      name: data.user?.full_name || data.user?.first_name || '' }); }
    catch (error) { end('UNAUTHENTICATED', false); throw error; }
    beforeValidation();
    return restore({ force: true, initializationReason: 'sign-in' });
  }
  return { getSnapshot: () => state, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    restore, signIn, end,
    supersede: status => { generation += 1; controller?.abort(); pending = null; publish({ status, profile: null }); },
    transition: status => publish({ ...state, ...(status === 'AUTHENTICATED' ? read() : {}), status,
      ...(status === 'TEMPORARILY_UNAVAILABLE' ? { profile: null } : {}) }) };
}
