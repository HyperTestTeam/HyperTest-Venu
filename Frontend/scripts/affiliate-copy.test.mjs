import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beginPromiseBackedClipboardWrite,
  copyAffiliateLink,
  copyTextImmediately,
} from '../src/Pages/Dashboard/affiliate-links/clipboard.js';

const affiliateUrl = 'https://zaylope.in/r/ZP-MEM-000015/Ats1lDOBil5B?product=ZAYLO-1797341089534-45';

class FakeClipboardItem {
  constructor(data) {
    this.data = data;
  }

  getType(type) {
    return Promise.resolve(this.data[type]);
  }
}

function createDocument(execCommandResult) {
  const body = {
    appendChild(element) {
      element.parentNode = body;
    },
    removeChild(element) {
      element.parentNode = null;
    },
  };
  const textarea = {
    style: {},
    setAttribute() {},
    focus() {},
    select() {},
    setSelectionRange() {},
  };

  return {
    body,
    activeElement: null,
    createElement: () => textarea,
    execCommand: command => command === 'copy' && execCommandResult,
  };
}

test('cached affiliate URL starts clipboard write synchronously and preserves its referral data', async () => {
  const calls = [];
  let ensureCalls = 0;
  const operation = copyAffiliateLink({
    linkState: { status: 'ready', url: affiliateUrl, linkId: 7 },
    onEnsurePrepared: () => { ensureCalls += 1; },
    environment: {
      navigator: {
        clipboard: {
          writeText(text) {
            calls.push(text);
            return Promise.resolve();
          },
        },
      },
    },
  });

  assert.deepEqual(calls, [affiliateUrl]);
  assert.equal(ensureCalls, 0);
  assert.deepEqual(await operation, {
    status: 'copied',
    linkState: { status: 'ready', url: affiliateUrl, linkId: 7 },
    url: affiliateUrl,
  });
});

test('uncached link starts promise-backed clipboard write before awaiting preparation', async () => {
  let resolvePreparation;
  const calls = [];
  let copiedText = '';
  let userActivation = true;
  const operation = copyAffiliateLink({
    linkState: { status: 'idle' },
    onEnsurePrepared() {
      calls.push(['prepare', userActivation]);
      userActivation = false;
      return new Promise(resolve => { resolvePreparation = resolve; });
    },
    environment: {
      navigator: {
        clipboard: {
          write(items) {
            calls.push(['clipboard.write', userActivation]);
            return items[0].getType('text/plain').then(blob => blob.text()).then(text => {
              copiedText = text;
            });
          },
        },
      },
      ClipboardItem: FakeClipboardItem,
    },
  });

  assert.deepEqual(calls, [['clipboard.write', true], ['prepare', true]]);
  resolvePreparation({ status: 'ready', url: affiliateUrl, linkId: 8 });
  assert.equal((await operation).status, 'copied');
  assert.equal(copiedText, affiliateUrl);
});

test('promise-backed write is skipped when clipboard write or ClipboardItem is unavailable', () => {
  assert.equal(beginPromiseBackedClipboardWrite({ navigator: { clipboard: {} } }), null);
  assert.equal(beginPromiseBackedClipboardWrite({
    navigator: { clipboard: { write() {} } },
    ClipboardItem: null,
  }), null);
});

test('execCommand fallback confirms copy only when the browser reports success', async () => {
  const success = await copyTextImmediately(affiliateUrl, {
    navigator: { clipboard: { writeText: async () => { throw new Error('Permission denied'); } } },
    document: createDocument(true),
  });
  const denied = await copyTextImmediately(affiliateUrl, {
    navigator: { clipboard: { writeText: async () => { throw new Error('Permission denied'); } } },
    document: createDocument(false),
  });

  assert.equal(success, true);
  assert.equal(denied, false);
});

test('clipboard denial returns manual-copy data without reporting a copy as successful', async () => {
  const result = await copyAffiliateLink({
    linkState: { status: 'ready', url: affiliateUrl, linkId: 9 },
    environment: {
      navigator: {
        clipboard: {
          writeText: async () => { throw new Error('Permission denied'); },
        },
      },
      document: createDocument(false),
    },
  });

  assert.equal(result.status, 'copy-failed');
  assert.equal(result.url, affiliateUrl);
});

test('affiliate API failure rejects pending clipboard data and never reports copy success', async () => {
  let copiedText = '';
  const result = await copyAffiliateLink({
    linkState: { status: 'idle' },
    onEnsurePrepared: async () => { throw new Error('Offline'); },
    environment: {
      navigator: {
        clipboard: {
          write(items) {
            return items[0].getType('text/plain').then(blob => blob.text()).then(text => {
              copiedText = text;
            });
          },
        },
      },
      ClipboardItem: FakeClipboardItem,
    },
  });

  assert.equal(result.status, 'prepare-failed');
  assert.equal(copiedText, '');
});

test('slow link preparation uses clipboard fallback when promised writes are unsupported', async () => {
  const calls = [];
  const result = await copyAffiliateLink({
    linkState: { status: 'idle' },
    onEnsurePrepared: async () => {
      calls.push('prepared');
      return { status: 'ready', url: affiliateUrl };
    },
    environment: {
      navigator: {
        clipboard: {
          writeText(text) {
            calls.push(text);
            return Promise.resolve();
          },
        },
      },
      ClipboardItem: null,
    },
  });

  assert.deepEqual(calls, ['prepared', affiliateUrl]);
  assert.equal(result.status, 'copied');
});
