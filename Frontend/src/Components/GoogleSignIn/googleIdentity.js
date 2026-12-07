let scriptPromise;
let initializedClient;
const handlers = new Map();
let nextId = 0;
let clickedOwner = null;

export function googleButtonWidth(available) {
  return Math.min(400, Math.max(1, Math.floor(available)));
}

export function loadGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    let script = document.querySelector('script[src^="https://accounts.google.com/gsi/client"]');
    const fresh = !script;
    if (!script) { script = document.createElement('script'); script.src = 'https://accounts.google.com/gsi/client'; script.async = true; script.defer = true; }
    script.addEventListener('load', () => window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('Google sign-in could not load.')), { once: true });
    script.addEventListener('error', () => reject(new Error('Google sign-in could not load.')), { once: true });
    if (fresh) document.head.appendChild(script);
  });
  return scriptPromise;
}

export function initializeGoogleIdentity(api, clientId) {
  if (initializedClient) {
    if (initializedClient !== clientId) throw new Error('Google sign-in configuration changed. Please reload the page.');
    return;
  }
  api.initialize({ client_id: clientId, auto_select: false, ux_mode: 'popup', callback: response => {
    const target = clickedOwner ?? [...handlers.keys()].at(-1);
    const handler = handlers.get(target);
    if (!handler) return; // Ignore credentials from a button that has unmounted.
    if (!response?.credential) handler.current.onError?.();
    else handler.current.onSuccess?.({ credential: response.credential, clientId: response.clientId || response.client_id || clientId, select_by: response.select_by });
  } });
  initializedClient = clientId;
}

export function registerGoogleHandler(handler) {
  const id = ++nextId;
  handlers.set(id, handler);
  return { click: () => { clickedOwner = id; }, release: () => { handlers.delete(id); } };
}
