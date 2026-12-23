function getDocument(environment) {
  return environment.document ?? globalThis.document;
}

function getNavigator(environment) {
  return environment.navigator ?? globalThis.navigator;
}

export function copyWithExecCommand(text, documentRef = globalThis.document) {
  if (typeof text !== 'string' || !text || !documentRef?.body || typeof documentRef.execCommand !== 'function') {
    return false;
  }

  let textarea;
  let appended = false;
  let copied = false;
  const activeElement = documentRef.activeElement;
  try {
    textarea = documentRef.createElement('textarea');
    textarea.value = text;
    textarea.readOnly = true;
    textarea.tabIndex = -1;
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    documentRef.body.appendChild(textarea);
    appended = true;
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    copied = documentRef.execCommand('copy') === true;
  } catch {
    copied = false;
  } finally {
    if (appended) textarea.parentNode?.removeChild(textarea);
    try {
      activeElement?.focus();
    } catch {
      // Some browser controls cannot be focused after removal.
    }
  }

  return copied;
}

export function copyTextImmediately(text, environment = {}) {
  if (typeof text !== 'string' || !text) return Promise.resolve(false);

  const clipboard = getNavigator(environment)?.clipboard;
  if (typeof clipboard?.writeText !== 'function') {
    return Promise.resolve(copyWithExecCommand(text, getDocument(environment)));
  }

  let writePromise;
  try {
    writePromise = clipboard.writeText(text);
  } catch {
    return Promise.resolve(copyWithExecCommand(text, getDocument(environment)));
  }

  return Promise.resolve(writePromise).then(
    () => true,
    () => copyWithExecCommand(text, getDocument(environment)),
  );
}

export function beginPromiseBackedClipboardWrite(environment = {}) {
  const navigatorRef = getNavigator(environment);
  const clipboard = navigatorRef?.clipboard;
  const ClipboardItemConstructor = Object.prototype.hasOwnProperty.call(environment, 'ClipboardItem')
    ? environment.ClipboardItem
    : globalThis.ClipboardItem;
  const BlobConstructor = Object.prototype.hasOwnProperty.call(environment, 'Blob')
    ? environment.Blob
    : globalThis.Blob;

  if (
    typeof clipboard?.write !== 'function'
    || typeof ClipboardItemConstructor !== 'function'
    || typeof BlobConstructor !== 'function'
  ) {
    return null;
  }

  let resolvePayload;
  let rejectPayload;
  let settled = false;
  const payload = new Promise((resolve, reject) => {
    resolvePayload = resolve;
    rejectPayload = reject;
  });
  const blob = payload.then(value => new BlobConstructor([value], { type: 'text/plain' }));
  blob.catch(() => {});

  let writePromise;
  try {
    const item = new ClipboardItemConstructor({ 'text/plain': blob });
    writePromise = Promise.resolve(clipboard.write([item])).then(value => value !== false);
  } catch {
    rejectPayload(new Error('Clipboard write could not be started.'));
    return null;
  }
  writePromise.catch(() => {});

  return {
    promise: writePromise,
    resolve(text) {
      if (settled) return;
      settled = true;
      resolvePayload(text);
    },
    reject(error) {
      if (settled) return;
      settled = true;
      rejectPayload(error);
    },
  };
}

async function copyPreparedLink(preparation, pendingWrite, copyTextOverride, environment, isCurrent) {
  let linkState;
  try {
    linkState = await preparation;
  } catch {
    pendingWrite?.reject(new Error('Affiliate link preparation failed.'));
    return { status: 'prepare-failed', linkState: null, url: '' };
  }

  if (linkState?.status !== 'ready' || typeof linkState.url !== 'string' || !linkState.url) {
    pendingWrite?.reject(new Error('Affiliate link is unavailable.'));
    return { status: 'prepare-failed', linkState, url: '' };
  }
  if (typeof isCurrent === 'function' && !isCurrent()) {
    pendingWrite?.reject(new Error('Affiliate link context changed before copying.'));
    return { status: 'cancelled', linkState, url: '' };
  }

  let text;
  try {
    text = typeof copyTextOverride === 'function' ? copyTextOverride(linkState) : linkState.url;
  } catch {
    pendingWrite?.reject(new Error('Copy text could not be prepared.'));
    return { status: 'prepare-failed', linkState, url: '' };
  }

  if (typeof text !== 'string' || !text) {
    pendingWrite?.reject(new Error('Copy text is empty.'));
    return { status: 'prepare-failed', linkState, url: '' };
  }

  let copied = false;
  if (pendingWrite) {
    pendingWrite.resolve(text);
    try {
      copied = await pendingWrite.promise;
    } catch {
      copied = await copyTextImmediately(text, environment);
    }
    if (!copied) copied = await copyTextImmediately(text, environment);
  } else {
    copied = await copyTextImmediately(text, environment);
  }

  return { status: copied ? 'copied' : 'copy-failed', linkState, url: text };
}

export function copyAffiliateLink({
  linkState,
  onEnsurePrepared,
  copyTextOverride,
  environment = {},
  isCurrent,
} = {}) {
  if (linkState?.status === 'ready' && typeof linkState.url === 'string' && linkState.url) {
    let text;
    try {
      text = typeof copyTextOverride === 'function' ? copyTextOverride(linkState) : linkState.url;
    } catch {
      return Promise.resolve({ status: 'copy-failed', linkState, url: '' });
    }
    if (typeof text !== 'string' || !text) {
      return Promise.resolve({ status: 'copy-failed', linkState, url: '' });
    }

    const writePromise = copyTextImmediately(text, environment);
    return writePromise.then(copied => ({
      status: copied ? 'copied' : 'copy-failed',
      linkState,
      url: text,
    }));
  }

  if (typeof onEnsurePrepared !== 'function') {
    return Promise.resolve({ status: 'prepare-failed', linkState, url: '' });
  }

  const pendingWrite = beginPromiseBackedClipboardWrite(environment);
  let preparation;
  try {
    preparation = Promise.resolve(onEnsurePrepared());
  } catch (error) {
    preparation = Promise.reject(error);
  }

  return copyPreparedLink(preparation, pendingWrite, copyTextOverride, environment, isCurrent);
}
