// Hamyar: Browser Adapter Layer
// This is the only module that touches chrome.* / browser.*.
// Every other module talks to the browser through these helpers.

const memory = new Map();

function detect() {
  const b = globalThis.browser;
  if (b && b.runtime && b.runtime.id && b.storage && b.storage.local) {
    return { api: b, promises: true, engine: 'firefox' };
  }
  const c = globalThis.chrome;
  if (c && c.runtime && c.runtime.id && c.storage && c.storage.local) {
    return { api: c, promises: false, engine: 'chromium' };
  }
  return null;
}

/** True when the page runs inside an extension (chrome-extension:// or moz-extension://). */
export function hasExtensionApi() {
  return detect() !== null;
}

/** 'firefox' | 'chromium' | 'web' (plain preview page). */
export function browserEngine() {
  const env = detect();
  return env ? env.engine : 'web';
}

function chromeCall(env, start) {
  return new Promise((resolve, reject) => {
    start(env.api, (result) => {
      const err = env.api.runtime && env.api.runtime.lastError;
      if (err) reject(new Error(err.message || 'browser api error'));
      else resolve(result);
    });
  });
}

export async function storageRead(key) {
  const env = detect();
  if (env) {
    const res = env.promises
      ? await env.api.storage.local.get(key)
      : await chromeCall(env, (api, done) => api.storage.local.get(key, done));
    return res ? res[key] : undefined;
  }
  try {
    if (globalThis.localStorage) {
      const raw = globalThis.localStorage.getItem(key);
      return raw === null ? undefined : JSON.parse(raw);
    }
  } catch {
    /* localStorage can be blocked (private mode, file://): use memory instead */
  }
  return memory.has(key) ? structuredClone(memory.get(key)) : undefined;
}

export async function storageWrite(key, value) {
  const env = detect();
  if (env) {
    if (env.promises) await env.api.storage.local.set({ [key]: value });
    else await chromeCall(env, (api, done) => api.storage.local.set({ [key]: value }, done));
    return;
  }
  try {
    if (globalThis.localStorage) {
      globalThis.localStorage.setItem(key, JSON.stringify(value));
      return;
    }
  } catch {
    /* quota or blocked storage: fall back to memory */
  }
  memory.set(key, structuredClone(value));
}

export async function storageDelete(key) {
  const env = detect();
  if (env) {
    if (env.promises) await env.api.storage.local.remove(key);
    else await chromeCall(env, (api, done) => api.storage.local.remove(key, done));
    return;
  }
  try {
    if (globalThis.localStorage) {
      globalThis.localStorage.removeItem(key);
      return;
    }
  } catch {
    /* ignore */
  }
  memory.delete(key);
}
