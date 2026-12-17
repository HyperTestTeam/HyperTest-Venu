// Private, short-lived memory cache. Identity includes the current session token;
// nothing is persisted to localStorage and another account cannot reuse it.
export function createAccountResources(get, now = Date.now) {
  const permissionFields = ['email', 'email_verified', 'mobile_number', 'mobile_verified', 'membership_id', 'membership_status', 'membership_type'];
  const resultFor = (entry, promise, authoritative) => authoritative ? promise.then(() => entry.serverData) : promise;
  let identity = '';
  let sessionEpoch = 0;
  let revision = 0;
  const entries = new Map();

  function abortEntry(entry) {
    if (entry?.controller && typeof entry.controller.abort === 'function') {
      try {
        entry.controller.abort();
      } catch {
        /* Ignore abort failures. */
      }
    }
  }

  function clearAll() {
    sessionEpoch += 1;
    for (const entry of entries.values()) {
      abortEntry(entry);
    }
    entries.clear();
  }

  function select(key) {
    if (key !== identity) {
      clearAll();
      identity = key;
    }
  }

  function isFresh(entry, ttlMs = 60000) {
    return Boolean(entry && entry.data !== undefined && entry.savedAt != null && now() - entry.savedAt < ttlMs);
  }

  return {
    peek(key, endpoint, { allowIncomplete = true } = {}) {
      select(key);
      const entry = entries.get(endpoint);
      if (!isFresh(entry)) return undefined;
      if (!allowIncomplete && entry.incomplete) return undefined;
      return entry.data;
    },
    getMeta(key, endpoint) {
      select(key);
      const entry = entries.get(endpoint);
      if (!entry) return null;
      return {
        fresh: isFresh(entry),
        incomplete: Boolean(entry.incomplete),
        fromServer: Boolean(entry.fromServer),
        inFlight: Boolean(entry.promise),
      };
    },
    load(key, endpoint, email, { force = false, validateCompleteness = null, merge = null, requestConfig, authoritative = false } = {}) {
      select(key);
      const existing = entries.get(endpoint);
      if (existing?.promise) {
        if (authoritative) existing.authoritative = true;
        return resultFor(existing, existing.promise, authoritative);
      }

      const fresh = isFresh(existing);
      const needsRevalidation = Boolean(existing?.incomplete && existing?.fromServer !== true);
      if (!force && fresh && !needsRevalidation) {
        return Promise.resolve(existing.data);
      }

      const epochAtStart = sessionEpoch;
      const revisionAtStart = existing?.revision ?? revision;
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const cancel = () => controller?.abort();
      if (requestConfig?.signal?.aborted) cancel();
      else requestConfig?.signal?.addEventListener('abort', cancel, { once: true });
      const entry = {
        data: existing?.data,
        savedAt: existing?.savedAt,
        incomplete: Boolean(existing?.incomplete),
        fromServer: Boolean(existing?.fromServer),
        revision: revisionAtStart,
        authoritative,
        controller,
        promise: null,
      };

      let rawPromise;
      try {
        rawPromise = Promise.resolve(get(endpoint, { ...requestConfig, ...(controller ? { signal: controller.signal } : {}) }));
      } catch (syncError) {
        rawPromise = Promise.reject(syncError);
      }

      const requestPromise = rawPromise
        .then(response => {
          const data = response?.data;
          if (epochAtStart !== sessionEpoch || identity !== key || entries.get(endpoint) !== entry) {
            return data;
          }

          if (endpoint.endsWith('my-account/') && data?.email && email && data.email.trim().toLowerCase() !== email.trim().toLowerCase()) {
            throw new Error('The returned profile does not match your signed-in account. Please sign in again.');
          }

          if (data == null || typeof data !== 'object' || Array.isArray(data)) {
            throw new Error('Account response was empty or invalid.');
          }

          let resolvedData = data;
          if (typeof merge === 'function' && entry.data && typeof entry.data === 'object') {
            const mutatedDuringFlight = (entry.revision ?? 0) > revisionAtStart;
            resolvedData = mutatedDuringFlight
              ? merge(data, entry.data, { source: 'client_over_server' })
              : merge(entry.data, data, { source: 'server' });
          }
          entry.serverData = data;
          if (entry.authoritative) {
            resolvedData = { ...resolvedData };
            for (const field of permissionFields) {
              if (Object.hasOwn(data, field)) resolvedData[field] = data[field];
              else delete resolvedData[field];
            }
          }

          const incomplete = typeof validateCompleteness === 'function' ? !validateCompleteness(resolvedData) : false;
          entry.data = resolvedData;
          entry.savedAt = now();
          entry.incomplete = incomplete;
          entry.fromServer = true;
          entry.promise = null;
          entry.controller = null;
          return resolvedData;
        })
        .catch(error => {
          if (epochAtStart === sessionEpoch && identity === key && entries.get(endpoint) === entry) {
            if (entry.data !== undefined && entry.savedAt != null) {
              entry.promise = null;
              entry.controller = null;
            } else {
              entries.delete(endpoint);
            }
          }
          throw error;
        }).finally(() => requestConfig?.signal?.removeEventListener('abort', cancel));

      entry.promise = requestPromise;
      entries.set(endpoint, entry);
      return resultFor(entry, requestPromise, authoritative);
    },
    update(key, endpoint, data, { complete = true, merge = null } = {}) {
      select(key);
      revision += 1;
      const existing = entries.get(endpoint);
      const nextData = typeof merge === 'function' && existing?.data && typeof existing.data === 'object'
        ? merge(existing.data, data)
        : data;
      if (existing && existing.promise) {
        existing.data = nextData;
        existing.savedAt = now();
        existing.incomplete = !complete;
        existing.revision = revision;
      } else {
        entries.set(endpoint, {
          data: nextData,
          savedAt: now(),
          incomplete: !complete,
          fromServer: Boolean(existing?.fromServer),
          revision,
          promise: null,
          controller: null,
        });
      }
    },
    clear() {
      clearAll();
      identity = '';
    },
  };
}
