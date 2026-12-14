// C:/Users/shari/AppData/Local/Temp/pzforensics/node_modules/highgain/dist/index.js
var l = /* @__PURE__ */ Symbol("transfer");
function M(e, r) {
  return {
    type: l,
    value: e,
    transfer: r ? Array.isArray(r) ? r : [r] : [e]
  };
}
function p(e) {
  return !!(e && typeof e == "object" && Reflect.get(e, "type") === l);
}
function h(e = "default") {
  return {
    createTx(r) {
      const f = /* @__PURE__ */ new Map(), n2 = r ?? self;
      return n2.addEventListener("message", (u2) => {
        const { data: o } = u2;
        if (o.channelName !== e)
          return;
        const { id: a2, result: s, error: t } = o, c = f.get(a2);
        c && (t ? c.reject(t) : c.resolve(s), f.delete(a2));
      }), new Proxy(
        {},
        {
          get(u2, o) {
            return (...a2) => {
              const s = g(), t = [], c = [];
              return a2.forEach((i) => {
                p(i) ? (t.push(i.value), c.push(...i.transfer)) : t.push(i);
              }), n2.postMessage(
                { method: o, args: t, id: s, channelName: e },
                { transfer: c }
              ), new Promise((i, y) => {
                f.set(s, { resolve: i, reject: y });
              });
            };
          }
        }
      );
    },
    rx(r, f) {
      const n2 = f ?? self;
      n2.addEventListener("message", async (d) => {
        const { data: u2 } = d;
        if (u2.channelName !== e)
          return;
        const { method: o, args: a2, id: s } = u2;
        try {
          const t = await r[o](...a2);
          p(t) ? n2.postMessage(
            { result: t.value, id: s, channelName: e },
            { transfer: t.transfer }
          ) : n2.postMessage({ result: t, id: s, channelName: e });
        } catch (t) {
          n2.postMessage({ error: t, id: s, channelName: e });
        }
      });
    }
  };
}
function g() {
  return new Array(4).fill(0).map(() => Math.floor(Math.random() * Number.MAX_SAFE_INTEGER).toString(16)).join("-");
}

// C:/Users/shari/AppData/Local/Temp/pzforensics/node_modules/ts-deepmerge/esm/index.js
var isObject = (obj) => {
  if (typeof obj === "object" && obj !== null) {
    if (typeof Object.getPrototypeOf === "function") {
      const prototype = Object.getPrototypeOf(obj);
      return prototype === Object.prototype || prototype === null;
    }
    return Object.prototype.toString.call(obj) === "[object Object]";
  }
  return false;
};
var UNSAFE_KEYS = /* @__PURE__ */ new Set([
  "__proto__",
  "constructor",
  "prototype",
  "toString",
  "valueOf",
  "hasOwnProperty",
  "isPrototypeOf",
  "propertyIsEnumerable",
  "toLocaleString"
]);
var merge = (...objects) => objects.reduce((result, current) => {
  if (current === void 0) {
    return result;
  }
  if (Array.isArray(current)) {
    throw new TypeError("Arguments provided to ts-deepmerge must be objects, not arrays.");
  }
  Object.keys(current).forEach((key) => {
    if (UNSAFE_KEYS.has(key)) {
      return;
    }
    if (Array.isArray(result[key]) && Array.isArray(current[key])) {
      result[key] = merge.options.mergeArrays ? merge.options.uniqueArrayItems ? Array.from(new Set(result[key].concat(current[key]))) : [...result[key], ...current[key]] : current[key];
    } else if (isObject(result[key]) && isObject(current[key])) {
      result[key] = merge(result[key], current[key]);
    } else if (!isObject(result[key]) && isObject(current[key])) {
      result[key] = merge(current[key], void 0);
    } else {
      result[key] = current[key] === void 0 ? merge.options.allowUndefinedOverrides ? current[key] : result[key] : current[key];
    }
  });
  return result;
}, {});
var defaultOptions = {
  allowUndefinedOverrides: true,
  mergeArrays: true,
  uniqueArrayItems: true
};
merge.options = defaultOptions;
merge.withOptions = (options, ...objects) => {
  merge.options = Object.assign(Object.assign({}, defaultOptions), options);
  const result = merge(...objects);
  merge.options = defaultOptions;
  return result;
};

// C:/Users/shari/AppData/Local/Temp/pzforensics/node_modules/@contentauth/c2pa-utilities/dist/fetchWithRetry.js
var DEFAULT_MAX_RESPONSE_BYTES = 1 * 1024 * 1024;
var DEFAULT_MAX_RETRIES = 2;
var DEFAULT_INITIAL_RETRY_DELAY_MS = 200;
var DEFAULT_MAX_RETRY_DELAY_MS = 2e3;
var DEFAULT_MAX_RETRY_AFTER_MS = 3e4;
function defaultIsRetryableStatus(status) {
  return status === 429 || status >= 500;
}
function validateFetchWithRetryOptions(options) {
  const keys = [
    "maxResponseBytes",
    "maxRetries",
    "initialRetryDelayMs",
    "maxRetryDelayMs",
    "maxRetryAfterMs"
  ];
  for (const key of keys) {
    const value = options?.[key];
    if (value !== void 0 && (!Number.isFinite(value) || value < 0)) {
      throw new Error(`${key} must be a non-negative finite number`);
    }
  }
  if (options?.maxRetries !== void 0 && !Number.isSafeInteger(options.maxRetries)) {
    throw new Error("maxRetries must be a non-negative safe integer");
  }
}
function isAbortError(error) {
  return error instanceof Error && error.name === "AbortError";
}
function getAbortReason(signal) {
  return signal.reason ?? new DOMException("The operation was aborted", "AbortError");
}
function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw getAbortReason(signal);
  }
}
function waitForRetry(delayMs, signal) {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (signal) {
        reject(getAbortReason(signal));
      }
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
    }
  });
}
function calculateBackoffMs(attempt, initialDelayMs, maxDelayMs) {
  const backoff = Math.min(initialDelayMs * 2 ** attempt, maxDelayMs);
  const jitter = Math.floor(Math.random() * 200);
  return Math.min(backoff + jitter, maxDelayMs);
}
function parseRetryAfterMs(value) {
  if (!value) {
    return null;
  }
  const seconds = Number(value);
  if (!Number.isNaN(seconds)) {
    return seconds * 1e3;
  }
  const dateMs = Date.parse(value);
  if (Number.isNaN(dateMs)) {
    return null;
  }
  return dateMs - Date.now();
}
function assertValidUrl(input) {
  try {
    new URL(input);
  } catch {
    throw new Error(`Invalid URL: ${input}`);
  }
}
async function fetchWithRetryRaw(input, init, options) {
  assertValidUrl(input);
  validateFetchWithRetryOptions(options);
  const maxRetries = options?.maxRetries ?? DEFAULT_MAX_RETRIES;
  const initialRetryDelayMs = options?.initialRetryDelayMs ?? DEFAULT_INITIAL_RETRY_DELAY_MS;
  const maxRetryDelayMs = options?.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS;
  const maxRetryAfterMs = options?.maxRetryAfterMs ?? DEFAULT_MAX_RETRY_AFTER_MS;
  const isRetryableStatus = options?.isRetryableStatus ?? defaultIsRetryableStatus;
  const isRetryableError = options?.isRetryableError ?? (() => true);
  const fetchFn = options?.fetch ?? fetch;
  const signal = init?.signal && options?.signal && init.signal !== options.signal ? AbortSignal.any([init.signal, options.signal]) : init?.signal ?? options?.signal;
  const requestInit = signal ? { ...init, signal } : init;
  const backoff = (attempt) => calculateBackoffMs(attempt, initialRetryDelayMs, maxRetryDelayMs);
  for (let attempt = 0; ; attempt++) {
    throwIfAborted(signal);
    let res;
    try {
      res = await fetchFn(input, requestInit);
    } catch (e) {
      if (signal?.aborted) {
        throw getAbortReason(signal);
      }
      if (!isAbortError(e) && isRetryableError(e) && attempt < maxRetries) {
        await waitForRetry(backoff(attempt), signal);
        continue;
      }
      const message = e instanceof Error ? e.message : String(e);
      throw new Error(`Network error fetching ${input}: ${message}`, {
        cause: e
      });
    }
    throwIfAborted(signal);
    if (!res.ok) {
      const retryable = isRetryableStatus(res.status);
      if (retryable) {
        const retryAfterMs = parseRetryAfterMs(res.headers.get("retry-after"));
        if (retryAfterMs !== null) {
          if (retryAfterMs > maxRetryAfterMs) {
            throw new Error(`Failed to fetch ${input}: server requested a Retry-After delay of ${Math.ceil(retryAfterMs / 1e3)}s, which exceeds the maximum allowed delay of ${maxRetryAfterMs / 1e3}s`);
          }
          if (attempt < maxRetries) {
            await waitForRetry(Math.max(retryAfterMs, 0), signal);
            continue;
          }
          throw new Error(`Failed to fetch ${input}: ${res.status} ${res.statusText}`);
        }
        if (attempt < maxRetries) {
          await waitForRetry(backoff(attempt), signal);
          continue;
        }
      }
      throw new Error(`Failed to fetch ${input}: ${res.status} ${res.statusText}`);
    }
    return res;
  }
}
async function fetchWithRetry(url, options) {
  const maxResponseBytes = options?.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
  const res = await fetchWithRetryRaw(url, void 0, options);
  const contentLengthHeader = res.headers.get("content-length");
  if (contentLengthHeader !== null && Number(contentLengthHeader) > maxResponseBytes) {
    throw new Error(`Response from ${url} is too large. Max size is ${maxResponseBytes} bytes.`);
  }
  const text = await res.text();
  if (text.length > maxResponseBytes) {
    throw new Error(`Response from ${url} is too large. Max size is ${maxResponseBytes} bytes.`);
  }
  return text;
}

// C:/Users/shari/AppData/Local/Temp/pzforensics/node_modules/@contentauth/c2pa-utilities/dist/caseConversion.js
function snakeCaseify(object) {
  const formattedObject = Object.entries(object).reduce((formattedObject2, [key, val]) => {
    formattedObject2[snakeCase(key)] = snakeCaseifyValue(val);
    return formattedObject2;
  }, {});
  return formattedObject;
}
function snakeCaseifyValue(val) {
  if (Array.isArray(val)) {
    return val.map(snakeCaseifyValue);
  }
  if (typeof val === "object" && val !== null) {
    return snakeCaseify(val);
  }
  return val;
}
function snakeCase(str) {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

// C:/Users/shari/AppData/Local/Temp/pzforensics/node_modules/@contentauth/c2pa-utilities/dist/settings.js
var DEFAULT_SETTINGS = Object.freeze({
  builder: Object.freeze({
    generateC2paArchive: true
  })
});
function withDefaultSettings(settings) {
  return merge(DEFAULT_SETTINGS, settings ?? {});
}
async function resolveSettings(settings, options) {
  const finalSettings = withDefaultSettings(settings);
  const resolvePromises = [];
  if (finalSettings.trust) {
    resolvePromises.push(resolveTrustSettings(finalSettings.trust, options));
  }
  if (finalSettings.tsaTrust) {
    Object.assign(finalSettings, createTsaTrustSettings(finalSettings.tsaTrust));
    resolvePromises.push(resolveTrustSettings(finalSettings.tsaTrust, options));
  }
  if (finalSettings.cawgTrust) {
    resolvePromises.push(resolveTrustSettings(finalSettings.cawgTrust, options));
  }
  await Promise.all(resolvePromises);
  return JSON.stringify(snakeCaseify(toWireSettings(finalSettings)));
}
function toWireSettings(settings) {
  const { trust, tsaTrust, cawgTrust, ...rest } = {
    ...settings,
    ...settings.tsaTrust && createTsaTrustSettings(settings.tsaTrust)
  };
  const anchors = [
    ...buildTrustAnchorEntries(trust, "manifest"),
    ...buildTrustAnchorEntries(tsaTrust, "tsa"),
    // Trusted ICA issuers are read from cawg entries only.
    ...buildTrustAnchorEntries(cawgTrust, "cawg", cawgTrust?.trustedIcaIssuers)
  ];
  const wireSettings = rest;
  if (anchors.length > 0 || trust?.trustConfig) {
    wireSettings.trust = {
      ...anchors.length > 0 ? { anchors } : {},
      ...trust?.trustConfig ? { trustConfig: trust.trustConfig } : {}
    };
  }
  return wireSettings;
}
function buildTrustAnchorEntries(settings, kind, trustedIcaIssuers) {
  if (!settings || settings.verifyTrustList === false) {
    return [];
  }
  const trustConfig = settings.trustConfig;
  const allowedList = settings.allowedList;
  const issuers = trustedIcaIssuers?.length ? trustedIcaIssuers : void 0;
  const entryFields = {
    trustKind: kind,
    ...trustConfig ? { trustConfig } : {},
    ...allowedList ? { allowedList } : {},
    ...issuers ? { trustedIcaIssuers: issuers } : {}
  };
  const entries = [];
  if (settings.userAnchors) {
    entries.push({
      trustAnchors: settings.userAnchors,
      trustUri: `${kind}_user_anchors`,
      ...entryFields
    });
  }
  if (settings.trustAnchors) {
    entries.push({
      trustAnchors: settings.trustAnchors,
      trustUri: `${kind}_system_anchors`,
      ...entryFields
    });
  }
  const hasAnchors = Boolean(settings.userAnchors || settings.trustAnchors);
  if (!hasAnchors && (allowedList || issuers)) {
    entries.push({
      trustAnchors: "",
      trustUri: `${kind}_ica_issuers`,
      trustKind: kind,
      ...allowedList ? { allowedList } : {},
      ...issuers ? { trustedIcaIssuers: issuers } : {}
    });
  }
  return entries;
}
function createTsaTrustSettings(trustConfig) {
  const { userAnchors, trustAnchors, verifyTrustList } = trustConfig;
  return {
    tsaTrust: {
      ...userAnchors !== void 0 ? { userAnchors } : {},
      ...trustAnchors !== void 0 ? { trustAnchors } : {},
      ...verifyTrustList !== void 0 ? { verifyTrustList } : {}
    }
  };
}
var TRUST_SETTINGS_KEYS = [
  "userAnchors",
  "trustAnchors",
  "trustConfig",
  "allowedList"
];
var inFlightTrustFetches = /* @__PURE__ */ new Map();
var TRUST_FETCH_TIMEOUT_MS = 3e4;
var functionIds = /* @__PURE__ */ new WeakMap();
var nextFunctionId = 0;
function getFunctionId(fn, defaultId) {
  if (!fn) {
    return defaultId;
  }
  let id = functionIds.get(fn);
  if (id === void 0) {
    id = ++nextFunctionId;
    functionIds.set(fn, id);
  }
  return String(id);
}
function getTrustFetchKey(url, options) {
  const fetchPolicy = [
    options?.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES,
    options?.maxRetries ?? DEFAULT_MAX_RETRIES,
    options?.initialRetryDelayMs ?? DEFAULT_INITIAL_RETRY_DELAY_MS,
    options?.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS,
    options?.maxRetryAfterMs ?? DEFAULT_MAX_RETRY_AFTER_MS,
    options?.requireHttps ?? false,
    getFunctionId(options?.isRetryableStatus, "default-status"),
    getFunctionId(options?.isRetryableError, "default-error"),
    getFunctionId(options?.signal, "no-signal"),
    getFunctionId(globalThis.fetch, "global-fetch")
  ];
  return JSON.stringify([url, ...fetchPolicy]);
}
function fetchTrustResource(url, options) {
  validateFetchWithRetryOptions(options);
  const { deduplicateInFlight = true, requireHttps = false } = options ?? {};
  const parsedUrl = new URL(url);
  if (requireHttps && parsedUrl.protocol !== "https:") {
    return Promise.reject(new Error(`Trust resource URL must use HTTPS: ${url}`));
  }
  if (options?.fetch || !deduplicateInFlight) {
    return executeTrustFetch(url, options);
  }
  const requestKey = getTrustFetchKey(url, options);
  const existing = inFlightTrustFetches.get(requestKey);
  if (existing) {
    return existing;
  }
  const request = executeTrustFetch(url, options);
  inFlightTrustFetches.set(requestKey, request);
  const clearRequest = () => {
    if (inFlightTrustFetches.get(requestKey) === request) {
      inFlightTrustFetches.delete(requestKey);
    }
  };
  void request.then(clearRequest, clearRequest);
  return request;
}
async function executeTrustFetch(url, options) {
  const controller = new AbortController();
  const fetchFn = options?.fetch ?? globalThis.fetch;
  const externalSignal = options?.signal;
  const requestSignal = externalSignal ? AbortSignal.any([controller.signal, externalSignal]) : controller.signal;
  let timer;
  let removeAbortListener;
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => {
      const error = new DOMException(`Trust resource fetch timed out after ${TRUST_FETCH_TIMEOUT_MS} ms: ${url}`, "TimeoutError");
      controller.abort(error);
      reject(error);
    }, TRUST_FETCH_TIMEOUT_MS);
  });
  const externalAbort = externalSignal ? new Promise((_resolve, reject) => {
    const onAbort = () => {
      reject(externalSignal.reason ?? new DOMException("The operation was aborted", "AbortError"));
    };
    if (externalSignal.aborted) {
      onAbort();
    } else {
      externalSignal.addEventListener("abort", onAbort, { once: true });
      removeAbortListener = () => externalSignal.removeEventListener("abort", onAbort);
    }
  }) : void 0;
  try {
    const request = fetchWithRetry(url, {
      ...options,
      fetch: (input, init) => {
        const requestInit = { ...init };
        if (options?.requireHttps) {
          requestInit.redirect = "error";
        }
        return fetchFn(input, requestInit);
      },
      signal: requestSignal
    });
    return await Promise.race(externalAbort ? [request, timeout, externalAbort] : [request, timeout]);
  } finally {
    clearTimeout(timer);
    removeAbortListener?.();
  }
}
async function resolveTrustSettings(settings, options) {
  const shouldValidateKey = (key) => ["userAnchors", "trustAnchors"].includes(key);
  const containsCerts = (content) => content.includes("-----BEGIN CERTIFICATE-----");
  const isUrl = (str) => str.startsWith("http");
  try {
    const promises = Object.entries(settings).filter(([key]) => TRUST_SETTINGS_KEYS.includes(key)).map(async ([key, val]) => {
      if (val && typeof val === "object" && Array.isArray(val)) {
        const promises2 = val.map(async (val2) => {
          if (typeof val2 !== "string") {
            throw new Error("Expected a string value for array item");
          }
          const text = await fetchTrustResource(val2, options);
          if (shouldValidateKey(key) && !containsCerts(text)) {
            throw new Error(`Error parsing PEM file at: ${val2}`);
          }
          return text;
        });
        const result = await Promise.all(promises2);
        const combined = result.join("");
        settings[key] = combined;
      } else if (val && typeof val === "string" && isUrl(val)) {
        const text = await fetchTrustResource(val, options);
        if (shouldValidateKey(key) && !containsCerts(text)) {
          throw new Error(`Error parsing PEM file at: ${val}`);
        }
        settings[key] = text;
      } else {
        return val;
      }
    });
    await Promise.all(promises);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const error = new Error(`Failed to resolve trust settings. ${message}`, {
      cause: e
    });
    if ((e instanceof Error || e instanceof DOMException) && e.name === "TimeoutError") {
      error.name = "TimeoutError";
    }
    throw error;
  }
}

// C:/Users/shari/AppData/Local/Temp/pzforensics/node_modules/@contentauth/c2pa-utilities/dist/context.js
var Context = class {
  _settings;
  _sdkConfig;
  _options;
  _jsonPromise;
  /**
   * @param settings Core SDK settings.
   * @param sdkConfig JavaScript SDK configuration.
   * @param options JavaScript SDK behavior options, including trust-resource fetching controls.
   */
  constructor(settings, sdkConfig, options) {
    this._settings = settings;
    this._sdkConfig = sdkConfig;
    this._options = options;
  }
  /**
   * The SDK config currently attached to this `Context`, if any.
   *
   * To derive a new `Context` with a different SDK config, construct one with
   * `new Context(settings, sdkConfig)`.
   */
  get sdkConfig() {
    return this._sdkConfig;
  }
  /**
   * The settings currently attached to this `Context`, if any.
   *
   * To derive a new `Context` with different settings, construct one with `new Context(settings)`.
   * To combine this `Context`'s settings with more settings, merge them with {@link mergeSettings}
   * first and pass the single, merged result to the constructor.
   */
  get settings() {
    return this._settings;
  }
  /**
   * Resolves this `Context`'s settings (fetching any embedded trust-anchor URLs) and serializes
   * the result for consumption by the WASM/native boundary. A successful result is memoized, so
   * resolution of this Context's settings only happens once. If different fetch-with-retry
   * options need to be provided after resolution succeeds, callers should create a separate
   * `Context` with the desired options.
   *
   * A failed resolution is not memoized: the next call to `toJson()` tries again from scratch,
   * so a transient failure (e.g. a network error while fetching a trust-anchor URL) doesn't
   * permanently break this `Context`.
   *
   * @param options Optional configurations for trust-resource fetching. These override the
   * corresponding options attached to this Context. Explicit `undefined` resets an option to
   * its SDK default; omitted properties retain the Context's option. This does not clear core
   * settings or a memoized successful result. Only consulted on the first call, or the first
   * call after a previous failure.
   * @returns A JSON-serialized string of the resolved settings.
   */
  toJson(options) {
    const trustFetchOptions = {
      ...this._options?.trustFetch,
      ...options
    };
    this._jsonPromise ??= resolveSettings(this.settings, trustFetchOptions).catch((error) => {
      this._jsonPromise = void 0;
      throw error;
    });
    return this._jsonPromise;
  }
};

// C:/Users/shari/AppData/Local/Temp/pzforensics/node_modules/@contentauth/c2pa-utilities/dist/assetSize.js
var DEFAULT_MAX_SIZE_IN_BYTES = 10 ** 9;
function resolveMaxSizeInBytes(maxSizeInBytes) {
  return Number.isFinite(maxSizeInBytes) && maxSizeInBytes > 0 ? maxSizeInBytes : DEFAULT_MAX_SIZE_IN_BYTES;
}
function resolveConfiguredMaxSizeInBytes(sdkConfig, defaultMaxSizeInBytes) {
  const maxSizeInBytes = sdkConfig?.maxSizeInBytes ?? defaultMaxSizeInBytes;
  if (!Number.isFinite(maxSizeInBytes) || maxSizeInBytes <= 0) {
    throw new RangeError(`maxSizeInBytes must be a finite, positive number. Received: ${maxSizeInBytes}.`);
  }
  return maxSizeInBytes;
}
var AssetTooLargeError = class extends Error {
  /**
   * @param sizeInBytes Size of the asset, in bytes.
   * @param maxSizeInBytes Maximum allowed size, in bytes. `0` (or any other
   * non-finite/negative value) resolves to {@link DEFAULT_MAX_SIZE_IN_BYTES}.
   */
  constructor(sizeInBytes, maxSizeInBytes) {
    const resolvedMaxSizeInBytes = resolveMaxSizeInBytes(maxSizeInBytes);
    super(`The provided asset was too large. Size: ${sizeInBytes} bytes. Maximum: ${resolvedMaxSizeInBytes}.`);
    this.name = "AssetTooLargeError";
  }
};
function validateAssetSize(sizeInBytes, maxSizeInBytes) {
  if (!Number.isFinite(sizeInBytes) || sizeInBytes < 0) {
    throw new RangeError(`sizeInBytes must be a finite, non-negative number. Received: ${sizeInBytes}.`);
  }
  if (!Number.isFinite(maxSizeInBytes) || maxSizeInBytes < 0) {
    throw new RangeError(`maxSizeInBytes must be a finite, non-negative number. Received: ${maxSizeInBytes}.`);
  }
  const resolvedMaxSizeInBytes = resolveMaxSizeInBytes(maxSizeInBytes);
  if (sizeInBytes > resolvedMaxSizeInBytes) {
    throw new AssetTooLargeError(sizeInBytes, resolvedMaxSizeInBytes);
  }
}

// C:/Users/shari/AppData/Local/Temp/pzforensics/node_modules/@contentauth/c2pa-web/dist/builder-D78ulkM4.js
var z = (r) => {
  throw TypeError(r);
};
var T = (r, e, t) => e.has(r) || z("Cannot " + t);
var n = (r, e, t) => (T(r, e, "read from private field"), t ? t.call(r) : e.get(r));
var A = (r, e, t) => e.has(r) ? z("Cannot add the same private member more than once") : e instanceof WeakSet ? e.add(r) : e.set(r, t);
var v = (r, e, t, o) => (T(r, e, "write to private field"), o ? o.call(r, t) : e.set(r, t), t);
var Y = 16;
var O = "context-missing";
var { createTx: Z, rx: ce } = h();
var { createTx: ue, rx: K } = h("worker");
var G = '(function(){"use strict";class p{static __wrap(e){const t=Object.create(p.prototype);return t.__wbg_ptr=e,J.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,J.unregister(this),e}free(){const e=this.__destroy_into_raw();_.__wbg_wasmbuilder_free(e,0)}addAction(e){const t=_.wasmbuilder_addAction(this.__wbg_ptr,e);if(t[1])throw d(t[0])}addAssertion(e,t){const n=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),o=a,i=_.wasmbuilder_addAssertion(this.__wbg_ptr,n,o,t);if(i[1])throw d(i[0])}addIngredientFromBlob(e,t,n){const o=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),i=a,s=u(t,_.__wbindgen_malloc,_.__wbindgen_realloc),c=a;return _.wasmbuilder_addIngredientFromBlob(this.__wbg_ptr,o,i,s,c,n)}addIngredient(e){const t=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),n=a,o=_.wasmbuilder_addIngredient(this.__wbg_ptr,t,n);if(o[1])throw d(o[0])}addRedaction(e,t){const n=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),o=a,i=_.wasmbuilder_addRedaction(this.__wbg_ptr,n,o,t);if(i[1])throw d(i[0])}addResourceFromBlob(e,t){const n=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),o=a,i=_.wasmbuilder_addResourceFromBlob(this.__wbg_ptr,n,o,t);if(i[1])throw d(i[0])}filterActionsAndIngredientsAt(e,t){const n=W(e,_.__wbindgen_malloc),o=a,i=W(t,_.__wbindgen_malloc),s=a,c=_.wasmbuilder_filterActionsAndIngredientsAt(this.__wbg_ptr,n,o,i,s);if(c[1])throw d(c[0])}filterActionsAt(e){const t=W(e,_.__wbindgen_malloc),n=a,o=_.wasmbuilder_filterActionsAt(this.__wbg_ptr,t,n);if(o[1])throw d(o[0])}filterIngredientsAt(e){const t=W(e,_.__wbindgen_malloc),n=a,o=_.wasmbuilder_filterIngredientsAt(this.__wbg_ptr,t,n);if(o[1])throw d(o[0])}static fromArchiveWithContext(e,t){T(t,v);const n=_.wasmbuilder_fromArchiveWithContext(e,t.__wbg_ptr);if(n[2])throw d(n[1]);return p.__wrap(n[0])}static fromArchive(e,t){var n=w(t)?0:u(t,_.__wbindgen_malloc,_.__wbindgen_realloc),o=a;const i=_.wasmbuilder_fromArchive(e,n,o);if(i[2])throw d(i[1]);return p.__wrap(i[0])}static fromJsonWithContext(e,t){const n=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),o=a;T(t,v);const i=_.wasmbuilder_fromJsonWithContext(n,o,t.__wbg_ptr);if(i[2])throw d(i[1]);return p.__wrap(i[0])}static fromJson(e,t){const n=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),o=a;var i=w(t)?0:u(t,_.__wbindgen_malloc,_.__wbindgen_realloc),s=a;const c=_.wasmbuilder_fromJson(n,o,i,s);if(c[2])throw d(c[1]);return p.__wrap(c[0])}getDefinition(){const e=_.wasmbuilder_getDefinition(this.__wbg_ptr);if(e[2])throw d(e[1]);return d(e[0])}static newWithContext(e){T(e,v);const t=_.wasmbuilder_newWithContext(e.__wbg_ptr);if(t[2])throw d(t[1]);return p.__wrap(t[0])}static new(e){var t=w(e)?0:u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),n=a;const o=_.wasmbuilder_new(t,n);if(o[2])throw d(o[1]);return p.__wrap(o[0])}setIntent(e){const t=_.wasmbuilder_setIntent(this.__wbg_ptr,e);if(t[1])throw d(t[0])}setNoEmbed(e){_.wasmbuilder_setNoEmbed(this.__wbg_ptr,e)}setRemoteUrl(e){const t=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),n=a;_.wasmbuilder_setRemoteUrl(this.__wbg_ptr,t,n)}setThumbnailFromBlob(e,t){const n=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),o=a,i=_.wasmbuilder_setThumbnailFromBlob(this.__wbg_ptr,n,o,t);if(i[1])throw d(i[0])}signAndGetManifestBytes(e,t,n,o){const i=u(n,_.__wbindgen_malloc,_.__wbindgen_realloc),s=a;return _.wasmbuilder_signAndGetManifestBytes(this.__wbg_ptr,e,t,i,s,o)}sign(e,t,n,o){const i=u(n,_.__wbindgen_malloc,_.__wbindgen_realloc),s=a;return _.wasmbuilder_sign(this.__wbg_ptr,e,t,i,s,o)}toArchive(){const e=_.wasmbuilder_toArchive(this.__wbg_ptr);if(e[2])throw d(e[1]);return d(e[0])}updateActionsAt(e){const t=_.wasmbuilder_updateActionsAt(this.__wbg_ptr,e);if(t[1])throw d(t[0])}updateAssertionsAt(e,t){const n=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),o=a,i=_.wasmbuilder_updateAssertionsAt(this.__wbg_ptr,n,o,t);if(i[1])throw d(i[0])}updateManifestProperty(e,t){const n=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),o=a,i=_.wasmbuilder_updateManifestProperty(this.__wbg_ptr,n,o,t);if(i[1])throw d(i[0])}}Symbol.dispose&&(p.prototype[Symbol.dispose]=p.prototype.free);class v{__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,D.unregister(this),e}free(){const e=this.__destroy_into_raw();_.__wbg_wasmcontext_free(e,0)}constructor(e){var t=w(e)?0:u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),n=a;const o=_.wasmcontext_new(t,n);if(o[2])throw d(o[1]);return this.__wbg_ptr=o[0],D.register(this,this.__wbg_ptr,this),this}}Symbol.dispose&&(v.prototype[Symbol.dispose]=v.prototype.free);class S{static __wrap(e){const t=Object.create(S.prototype);return t.__wbg_ptr=e,L.register(t,t.__wbg_ptr,t),t}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,L.unregister(this),e}free(){const e=this.__destroy_into_raw();_.__wbg_wasmreader_free(e,0)}activeLabel(){const e=_.wasmreader_activeLabel(this.__wbg_ptr);let t;return e[0]!==0&&(t=y(e[0],e[1]),_.__wbindgen_free(e[0],e[1]*1,1)),t}activeManifest(){const e=_.wasmreader_activeManifest(this.__wbg_ptr);if(e[2])throw d(e[1]);return d(e[0])}crJson(){let e,t;try{const n=_.wasmreader_crJson(this.__wbg_ptr);return e=n[0],t=n[1],y(n[0],n[1])}finally{_.__wbindgen_free(e,t,1)}}static fromBlobFragmentWithContext(e,t,n,o){const i=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),s=a;return T(o,v),_.wasmreader_fromBlobFragmentWithContext(i,s,t,n,o.__wbg_ptr)}static fromBlobFragment(e,t,n,o){const i=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),s=a;var c=w(o)?0:u(o,_.__wbindgen_malloc,_.__wbindgen_realloc),f=a;return _.wasmreader_fromBlobFragment(i,s,t,n,c,f)}static fromBlobWithContext(e,t,n){const o=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),i=a;return T(n,v),_.wasmreader_fromBlobWithContext(o,i,t,n.__wbg_ptr)}static fromBlob(e,t,n){const o=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),i=a;var s=w(n)?0:u(n,_.__wbindgen_malloc,_.__wbindgen_realloc),c=a;return _.wasmreader_fromBlob(o,i,t,s,c)}static fromBytes(e,t,n){const o=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),i=a,s=oe(t,_.__wbindgen_malloc),c=a;var f=w(n)?0:u(n,_.__wbindgen_malloc,_.__wbindgen_realloc),g=a;return _.wasmreader_fromBytes(o,i,s,c,f,g)}json(){let e,t;try{const n=_.wasmreader_json(this.__wbg_ptr);return e=n[0],t=n[1],y(n[0],n[1])}finally{_.__wbindgen_free(e,t,1)}}manifestStore(){const e=_.wasmreader_manifestStore(this.__wbg_ptr);if(e[2])throw d(e[1]);return d(e[0])}resourceToBytes(e){const t=u(e,_.__wbindgen_malloc,_.__wbindgen_realloc),n=a,o=_.wasmreader_resourceToBytes(this.__wbg_ptr,t,n);if(o[2])throw d(o[1]);return d(o[0])}}Symbol.dispose&&(S.prototype[Symbol.dispose]=S.prototype.free);function Y(r){const e=_.encodeSignerPayload(r);if(e[3])throw d(e[2]);var t=A(e[0],e[1]).slice();return _.__wbindgen_free(e[0],e[1]*1,1),t}function K(){return{__proto__:null,"./c2pa_bg.js":{__proto__:null,__wbg_Error_30c8987f7c2ed4e2:function(e,t){return Error(y(e,t))},__wbg_Number_14af1003b8dd5ead:function(e){return Number(e)},__wbg_String_8564e559799eccda:function(e,t){const n=String(t),o=u(n,_.__wbindgen_malloc,_.__wbindgen_realloc),i=a;m().setInt32(e+4,i,!0),m().setInt32(e+0,o,!0)},__wbg___wbindgen_bigint_get_as_i64_a2383202b9353e4c:function(e,t){const n=t,o=typeof n=="bigint"?n:void 0;m().setBigInt64(e+8,w(o)?BigInt(0):o,!0),m().setInt32(e+0,!w(o),!0)},__wbg___wbindgen_boolean_get_5b446f51afd21013:function(e){const t=e,n=typeof t=="boolean"?t:void 0;return w(n)?16777215:n?1:0},__wbg___wbindgen_debug_string_4687d8d8c2017d52:function(e,t){const n=N(t),o=u(n,_.__wbindgen_malloc,_.__wbindgen_realloc),i=a;m().setInt32(e+4,i,!0),m().setInt32(e+0,o,!0)},__wbg___wbindgen_in_92f62ee1427d9e49:function(e,t){return e in t},__wbg___wbindgen_is_bigint_b123553bed3bb382:function(e){return typeof e=="bigint"},__wbg___wbindgen_is_function_1f9d30630b8b1d3d:function(e){return typeof e=="function"},__wbg___wbindgen_is_null_e343b7d08827ba72:function(e){return e===null},__wbg___wbindgen_is_object_3c45d4f2dde4e749:function(e){const t=e;return typeof t=="object"&&t!==null},__wbg___wbindgen_is_string_90b56bc79aad6f6c:function(e){return typeof e=="string"},__wbg___wbindgen_is_undefined_8865fb403f8fe9d8:function(e){return e===void 0},__wbg___wbindgen_jsval_eq_02babf21faa37971:function(e,t){return e===t},__wbg___wbindgen_jsval_loose_eq_677f21e468d6b461:function(e,t){return e==t},__wbg___wbindgen_number_get_2e0e7dee9f701a71:function(e,t){const n=t,o=typeof n=="number"?n:void 0;m().setFloat64(e+8,w(o)?0:o,!0),m().setInt32(e+0,!w(o),!0)},__wbg___wbindgen_string_get_0380ccaa2f57f0d9:function(e,t){const n=t,o=typeof n=="string"?n:void 0;var i=w(o)?0:u(o,_.__wbindgen_malloc,_.__wbindgen_realloc),s=a;m().setInt32(e+4,s,!0),m().setInt32(e+0,i,!0)},__wbg___wbindgen_throw_41e9ee4f547fc59a:function(e,t){throw new Error(y(e,t))},__wbg__wbg_cb_unref_dcc1a90847f04c41:function(e){e._wbg_cb_unref()},__wbg_abort_334e7f918b7c5047:function(e,t){e.abort(t)},__wbg_abort_f78b99d80248bacb:function(e){e.abort()},__wbg_append_1938ed58fb5613b8:function(){return l(function(e,t,n,o,i){e.append(y(t,n),y(o,i))},arguments)},__wbg_arrayBuffer_f07be74819944ea2:function(){return l(function(e){return e.arrayBuffer()},arguments)},__wbg_byteLength_9f985b8373f1f3fe:function(e){return e.byteLength},__wbg_call_187d372bd5fdd4aa:function(){return l(function(e,t,n){return e.call(t,n)},arguments)},__wbg_call_6137034ef55c9d0f:function(){return l(function(e,t){return e.call(t)},arguments)},__wbg_clearTimeout_6b8d9a38b9263d65:function(e){return clearTimeout(e)},__wbg_crypto_38df2bab126b63dc:function(e){return e.crypto},__wbg_done_b41a1d26cdb37fb6:function(e){return e.done},__wbg_entries_fb6397112b1de25f:function(e){return Object.entries(e)},__wbg_error_757e9472f8410341:function(e,t){let n,o;try{n=e,o=t,console.error(y(e,t))}finally{_.__wbindgen_free(n,o,1)}},__wbg_fetch_9dad4fe911207b37:function(e){return fetch(e)},__wbg_fetch_efc64baf325b084d:function(e,t){return e.fetch(t)},__wbg_from_296ca31f8d0f1c52:function(e){return Array.from(e)},__wbg_getRandomValues_436a51d0629d84e1:function(){return l(function(e,t){globalThis.crypto.getRandomValues(A(e,t))},arguments)},__wbg_getRandomValues_a608c4436c19407a:function(){return l(function(e,t){globalThis.crypto.getRandomValues(A(e,t))},arguments)},__wbg_getRandomValues_a678b7300e8ed57f:function(){return l(function(e,t){globalThis.crypto.getRandomValues(A(e,t))},arguments)},__wbg_getRandomValues_c44a50d8cfdaebeb:function(){return l(function(e,t){e.getRandomValues(t)},arguments)},__wbg_getTime_f5a55efff2585d5d:function(e){return e.getTime()},__wbg_get_31af05bd4842a84f:function(){return l(function(e,t){return Reflect.get(e,t)},arguments)},__wbg_get_658f6698067d9515:function(){return l(function(e,t){return Reflect.get(e,t)},arguments)},__wbg_get_6c896e0571ddae51:function(e,t){return e[t>>>0]},__wbg_get_unchecked_288889d017702237:function(e,t){return e[t>>>0]},__wbg_get_with_ref_key_6412cf3094599694:function(e,t){return e[t]},__wbg_has_5d6706e5209576c1:function(){return l(function(e,t){return Reflect.has(e,t)},arguments)},__wbg_headers_eba93595f8944c2f:function(e){return e.headers},__wbg_instanceof_ArrayBuffer_a99f175873e5d9b8:function(e){let t;try{t=e instanceof ArrayBuffer}catch{t=!1}return t},__wbg_instanceof_Map_b2611749102d7ba3:function(e){let t;try{t=e instanceof Map}catch{t=!1}return t},__wbg_instanceof_Promise_e1dc6893aa1ece28:function(e){let t;try{t=e instanceof Promise}catch{t=!1}return t},__wbg_instanceof_Response_b8758567269c30b2:function(e){let t;try{t=e instanceof Response}catch{t=!1}return t},__wbg_instanceof_Uint8Array_828cef2aaacafc31:function(e){let t;try{t=e instanceof Uint8Array}catch{t=!1}return t},__wbg_isArray_e15a2ff68ffdbef2:function(e){return Array.isArray(e)},__wbg_isSafeInteger_717808ad6a54bd9e:function(e){return Number.isSafeInteger(e)},__wbg_iterator_e3c31c892080e444:function(){return Symbol.iterator},__wbg_length_7f3c00c40364105e:function(e){return e.length},__wbg_length_d4bdea10311bd9cf:function(e){return e.length},__wbg_msCrypto_bd5a034af96bcba6:function(e){return e.msCrypto},__wbg_new_0_72d020f0c63443d4:function(){return new Date},__wbg_new_1dbf7428bba60a42:function(e){return new Uint8Array(e)},__wbg_new_227d7c05414eb861:function(){return new Error},__wbg_new_28744009d011f847:function(){return new Map},__wbg_new_2e41357094e99294:function(){return l(function(){return new AbortController},arguments)},__wbg_new_617a8cdb8bb1130e:function(){return new Object},__wbg_new_83ca405eae412a62:function(){return l(function(){return new Headers},arguments)},__wbg_new_9ffe4dece67ce9fc:function(){return l(function(){return new FileReaderSync},arguments)},__wbg_new_ee2291f50781bf1d:function(){return new Array},__wbg_new_from_slice_9a868026ffa4208a:function(e,t){return new Uint8Array(A(e,t))},__wbg_new_typed_b01cb72a8af741a3:function(e,t){try{var n={a:e,b:t},o=(s,c)=>{const f=n.a;n.a=0;try{return ee(f,n.b,s,c)}finally{n.a=f}};return new Promise(o)}finally{n.a=0}},__wbg_new_with_length_3da0ad195f6f63ba:function(e){return new Uint8Array(e>>>0)},__wbg_new_with_str_and_init_4618dee4e950224f:function(){return l(function(e,t,n){return new Request(y(e,t),n)},arguments)},__wbg_next_33784799010f1bbe:function(e){return e.next},__wbg_next_f4aac29c42af995c:function(){return l(function(e){return e.next()},arguments)},__wbg_node_84ea875411254db1:function(e){return e.node},__wbg_now_aa4ccb83129e9e55:function(){return Date.now()},__wbg_now_e7c6795a7f81e10f:function(e){return e.now()},__wbg_performance_3fcf6e32a7e1ed0a:function(e){return e.performance},__wbg_process_44c7a14e11e9f69e:function(e){return e.process},__wbg_prototypesetcall_bc27214492979395:function(e,t,n){Uint8Array.prototype.set.call(A(e,t),n)},__wbg_queueMicrotask_9833f9a49df95a49:function(e){return e.queueMicrotask},__wbg_queueMicrotask_a72f977e97f23c5f:function(e){queueMicrotask(e)},__wbg_randomFillSync_6c25eac9869eb53c:function(){return l(function(e,t){e.randomFillSync(t)},arguments)},__wbg_readAsArrayBuffer_14bc98cc9cdf7c0b:function(){return l(function(e,t){return e.readAsArrayBuffer(t)},arguments)},__wbg_require_b4edbdcf3e2a1ef0:function(){return l(function(){return module.require},arguments)},__wbg_resolve_0076e10020304ede:function(e){return Promise.resolve(e)},__wbg_setTimeout_f757f00851f76c42:function(e,t){return setTimeout(e,t)},__wbg_set_575d3ddb70fe831d:function(e,t,n){e.set(A(t,n))},__wbg_set_6ae97e73113c4f0b:function(e,t,n){return e.set(t,n)},__wbg_set_6be42768c690e380:function(e,t,n){e[t]=n},__wbg_set_bea140a88be9b277:function(e,t,n){e[t>>>0]=n},__wbg_set_body_1fb0f1008bfc7df6:function(e,t){e.body=t},__wbg_set_cache_7507c4cc5938ccc7:function(e,t){e.cache=te[t]},__wbg_set_credentials_e0dcce31ca532b7d:function(e,t){e.credentials=ne[t]},__wbg_set_headers_40ad33dcf016613f:function(e,t){e.headers=t},__wbg_set_method_dcb32343247ec427:function(e,t,n){e.method=y(t,n)},__wbg_set_mode_74e772635acb96ec:function(e,t){e.mode=re[t]},__wbg_set_signal_2dbd377604627f26:function(e,t){e.signal=t},__wbg_signal_e5a49a2d9c65b7f6:function(e){return e.signal},__wbg_size_8f1c0b1a1fbb3810:function(e){return e.size},__wbg_slice_afd8274aed4149c0:function(){return l(function(e,t,n){return e.slice(t,n)},arguments)},__wbg_stack_3b0d974bbf31e44f:function(e,t){const n=t.stack,o=u(n,_.__wbindgen_malloc,_.__wbindgen_realloc),i=a;m().setInt32(e+4,i,!0),m().setInt32(e+0,o,!0)},__wbg_static_accessor_GLOBAL_266715b9d96ba635:function(){const e=typeof global>"u"?null:global;return w(e)?0:B(e)},__wbg_static_accessor_GLOBAL_THIS_10fb7dc1ae063179:function(){const e=typeof globalThis>"u"?null:globalThis;return w(e)?0:B(e)},__wbg_static_accessor_SELF_0b583911f537483a:function(){const e=typeof self>"u"?null:self;return w(e)?0:B(e)},__wbg_static_accessor_WINDOW_d7f903d1508cbdc4:function(){const e=typeof window>"u"?null:window;return w(e)?0:B(e)},__wbg_status_ce0a98d3c57125f3:function(e){return e.status},__wbg_stringify_52ff602c1cc4fbb6:function(){return l(function(e){return JSON.stringify(e)},arguments)},__wbg_subarray_002b94d5e13d1411:function(e,t,n){return e.subarray(t>>>0,n>>>0)},__wbg_then_c949d5a25a4e78f8:function(e,t,n){return e.then(t,n)},__wbg_then_e71170d78fcf8954:function(e,t){return e.then(t)},__wbg_url_8e28edeab4cd6bed:function(e,t){const n=t.url,o=u(n,_.__wbindgen_malloc,_.__wbindgen_realloc),i=a;m().setInt32(e+4,i,!0),m().setInt32(e+0,o,!0)},__wbg_valueOf_6abcff09c8156bb6:function(e){return e.valueOf()},__wbg_value_f3c585ee8f5ba40c:function(e){return e.value},__wbg_versions_276b2795b1c6a219:function(e){return e.versions},__wbg_wasmreader_new:function(e){return S.__wrap(e)},__wbindgen_generic_0000000000000001:function(e,t){return P(e,t,Z)},__wbindgen_generic_0000000000000002:function(e,t){return P(e,t,Q)},__wbindgen_generic_0000000000000003:function(e){return e},__wbindgen_generic_0000000000000004:function(e){return e},__wbindgen_generic_0000000000000005:function(e,t){return A(e,t)},__wbindgen_generic_0000000000000006:function(e,t){return y(e,t)},__wbindgen_generic_0000000000000007:function(e){return BigInt.asUintN(64,e)},__wbindgen_generic_0000000000000008:function(e,t){var n=A(e,t).slice();return _.__wbindgen_free(e,t*1,1),n},__wbindgen_init_externref_table:function(){const e=_.__wbindgen_externrefs,t=e.grow(4);e.set(0,void 0),e.set(t+0,void 0),e.set(t+1,null),e.set(t+2,!0),e.set(t+3,!1)}}}}function Q(r,e){_.wasm_bindgen_749495e350e70745___convert__closures_____invoke_______true_(r,e)}function Z(r,e,t){const n=_.wasm_bindgen_749495e350e70745___convert__closures_____invoke___wasm_bindgen_749495e350e70745___JsValue__core_6a51abefd5362b2___result__Result_____wasm_bindgen_749495e350e70745___JsError___true_(r,e,t);if(n[1])throw d(n[0])}function ee(r,e,t,n){_.wasm_bindgen_749495e350e70745___convert__closures_____invoke___js_sys_a6a8441767b3b579___Function_fn_wasm_bindgen_749495e350e70745___JsValue_____wasm_bindgen_749495e350e70745___sys__Undefined___js_sys_a6a8441767b3b579___Function_fn_wasm_bindgen_749495e350e70745___JsValue_____wasm_bindgen_749495e350e70745___sys__Undefined_______true_(r,e,t,n)}const te=["default","no-store","reload","no-cache","force-cache","only-if-cached"],ne=["omit","same-origin","include"],re=["same-origin","no-cors","cors","navigate"],J=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(r=>_.__wbg_wasmbuilder_free(r,1)),D=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(r=>_.__wbg_wasmcontext_free(r,1)),L=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(r=>_.__wbg_wasmreader_free(r,1));typeof FinalizationRegistry>"u"||new FinalizationRegistry(r=>_.__wbg_wasmsigner_free(r,1));function B(r){const e=_.__externref_table_alloc();return _.__wbindgen_externrefs.set(e,r),e}function T(r,e){if(!(r instanceof e))throw new Error(`expected instance of ${e.name}`)}const V=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(r=>_.__wbindgen_destroy_closure(r.a,r.b));function N(r){const e=typeof r;if(e=="number"||e=="boolean"||r==null)return`${r}`;if(e=="string")return`"${r}"`;if(e=="symbol"){const o=r.description;return o==null?"Symbol":`Symbol(${o})`}if(e=="function"){const o=r.name;return typeof o=="string"&&o.length>0?`Function(${o})`:"Function"}if(Array.isArray(r)){const o=r.length;let i="[";o>0&&(i+=N(r[0]));for(let s=1;s<o;s++)i+=", "+N(r[s]);return i+="]",i}const t=/\\[object ([^\\]]+)\\]/.exec(toString.call(r));let n;if(t&&t.length>1)n=t[1];else return toString.call(r);if(n=="Object")try{return"Object("+JSON.stringify(r)+")"}catch{return"Object"}return r instanceof Error?`${r.name}: ${r.message}\n${r.stack}`:n}function A(r,e){return r=r>>>0,R().subarray(r/1,r/1+e)}let I=null;function m(){return(I===null||I.buffer.detached===!0||I.buffer.detached===void 0&&I.buffer!==_.memory.buffer)&&(I=new DataView(_.memory.buffer)),I}function y(r,e){return se(r>>>0,e)}let x=null;function _e(){return(x===null||x.byteLength===0)&&(x=new Uint32Array(_.memory.buffer)),x}let j=null;function R(){return(j===null||j.byteLength===0)&&(j=new Uint8Array(_.memory.buffer)),j}function l(r,e){try{return r.apply(this,e)}catch(t){const n=B(t);_.__wbindgen_exn_store(n)}}function w(r){return r==null}function P(r,e,t){const n={a:r,b:e,cnt:1},o=(...i)=>{n.cnt++;const s=n.a;n.a=0;try{return t(s,n.b,...i)}finally{n.a=s,o._wbg_cb_unref()}};return o._wbg_cb_unref=()=>{--n.cnt===0&&(_.__wbindgen_destroy_closure(n.a,n.b),n.a=0,V.unregister(n))},V.register(o,n,n),o}function W(r,e){const t=e(r.length*4,4)>>>0;return _e().set(r,t/4),a=r.length,t}function oe(r,e){const t=e(r.length*1,1)>>>0;return R().set(r,t/1),a=r.length,t}function u(r,e,t){if(t===void 0){const c=E.encode(r),f=e(c.length,1)>>>0;return R().subarray(f,f+c.length).set(c),a=c.length,f}let n=r.length,o=e(n,1)>>>0;const i=R();let s=0;for(;s<n;s++){const c=r.charCodeAt(s);if(c>127)break;i[o+s]=c}if(s!==n){s!==0&&(r=r.slice(s)),o=t(o,n,n=s+r.length*3,1)>>>0;const c=R().subarray(o+s,o+n),f=E.encodeInto(r,c);s+=f.written,o=t(o,n,s,1)>>>0}return a=s,o}function d(r){const e=_.__wbindgen_externrefs.get(r);return _.__externref_table_dealloc(r),e}let z=new TextDecoder("utf-8",{ignoreBOM:!0,fatal:!0});z.decode();const ie=2146435072;let k=0;function se(r,e){return k+=e,k>=ie&&(z=new TextDecoder("utf-8",{ignoreBOM:!0,fatal:!0}),z.decode(),k=e),z.decode(R().subarray(r,r+e))}const E=new TextEncoder;"encodeInto"in E||(E.encodeInto=function(r,e){const t=E.encode(r);return e.set(t),{read:r.length,written:t.length}});let a=0,_;function ce(r,e){return _=r.exports,I=null,x=null,j=null,_.__wbindgen_start(),_}function ae(r){if(_!==void 0)return _;r!==void 0&&(Object.getPrototypeOf(r)===Object.prototype?{module:r}=r:console.warn("using deprecated parameters for `initSync()`; pass a single object instead"));const e=K();r instanceof WebAssembly.Module||(r=new WebAssembly.Module(r));const t=new WebAssembly.Instance(r,e);return ce(t)}function q(){let r=0;const e=new Map;return{add(t){const n=r++;return e.set(n,t),n},get(t){const n=e.get(t);if(!n)throw new Error("Attempted to use an object that has been freed");return n},remove(t){return e.delete(t)}}}const G=Symbol("transfer");function F(r,e){return{type:G,value:r,transfer:e?Array.isArray(e)?e:[e]:[r]}}function $(r){return!!(r&&typeof r=="object"&&Reflect.get(r,"type")===G)}function H(r="default"){return{createTx(e){const t=new Map,n=e??self;return n.addEventListener("message",o=>{const{data:i}=o;if(i.channelName!==r)return;const{id:s,result:c,error:f}=i,g=t.get(s);g&&(f?g.reject(f):g.resolve(c),t.delete(s))}),new Proxy({},{get(o,i){return(...s)=>{const c=ue(),f=[],g=[];return s.forEach(M=>{$(M)?(f.push(M.value),g.push(...M.transfer)):f.push(M)}),n.postMessage({method:i,args:f,id:c,channelName:r},{transfer:g}),new Promise((M,pe)=>{t.set(c,{resolve:M,reject:pe})})}}})},rx(e,t){const n=t??self;n.addEventListener("message",async o=>{const{data:i}=o;if(i.channelName!==r)return;const{method:s,args:c,id:f}=i;try{const g=await e[s](...c);$(g)?n.postMessage({result:g.value,id:f,channelName:r},{transfer:g.transfer}):n.postMessage({result:g,id:f,channelName:r})}catch(g){n.postMessage({error:g,id:f,channelName:r})}})}}}function ue(){return new Array(4).fill(0).map(()=>Math.floor(Math.random()*Number.MAX_SAFE_INTEGER).toString(16)).join("-")}const de=16,fe="context-missing",{rx:be}=H(),{createTx:le}=H("worker");function ge(r){if(!(r!=null&&r.manifests))return r;const e=r.manifests,t=Object.assign(Object.create(null),e),n=Object.getPrototypeOf(e);return n!==null&&n!==Object.prototype&&(t.__proto__=n),r.manifests=t,r}const h=q(),b=q(),C=new Map,U=le();function we(r){const e=C.get(r.id);if(e!==void 0)return e;if(r.json!==void 0){const t=new v(r.json);if(C.size===de){const n=C.entries().next().value;if(n!==void 0){const[o,i]=n;i.free(),C.delete(o)}}return C.set(r.id,t),t}}async function O(r,e){const t=we(r);if(t===void 0)return fe;try{return await e(t)}finally{r.json!==void 0&&await U.context_registered(r.id)}}function X(r){return r.map(e=>({sigType:e.sigType,reserveSize:e.reserveSize,referencedAssertions:e.referencedAssertions,roles:e.roles,sign:async t=>{const n=t.referencedAssertions.map(i=>i.hash.buffer);return await U.cawgSign(e.requestId,F(t,n))}}))}be(me({async initWorker(r){ae({module:r})},encodeSignerPayload(r){const e=Y(r);return F(e,e.buffer)},async reader_fromBlob(r,e,t){return O(t,async n=>h.add(await S.fromBlobWithContext(r,e,n)))},async reader_fromBlobFragment(r,e,t,n){return O(n,async o=>h.add(await S.fromBlobFragmentWithContext(r,e,t,o)))},reader_activeLabel(r){return h.get(r).activeLabel()??null},reader_manifestStore(r){const e=h.get(r);return ge(e.manifestStore())},reader_activeManifest(r){return h.get(r).activeManifest()},reader_json(r){return h.get(r).json()},reader_crJson(r){return h.get(r).crJson()},reader_resourceToBytes(r,e){const n=h.get(r).resourceToBytes(e);return F(n,n.buffer)},reader_free(r){h.get(r).free(),h.remove(r)},async builder_new(r){return O(r,e=>b.add(p.newWithContext(e)))},async builder_fromJson(r,e){return O(e,t=>b.add(p.fromJsonWithContext(r,t)))},async builder_fromArchive(r,e){return O(e,t=>b.add(p.fromArchiveWithContext(r,t)))},builder_setIntent(r,e){b.get(r).setIntent(e)},builder_addAction(r,e){b.get(r).addAction(e)},builder_addAssertion(r,e,t){b.get(r).addAssertion(e,t)},builder_updateAssertionsAt(r,e,t){b.get(r).updateAssertionsAt(e,t)},builder_addRedaction(r,e,t){b.get(r).addRedaction(e,t)},builder_filterActionsAt(r,e){b.get(r).filterActionsAt(Uint32Array.from(e))},builder_updateActionsAt(r,e){b.get(r).updateActionsAt(e)},builder_filterIngredientsAt(r,e){b.get(r).filterIngredientsAt(Uint32Array.from(e))},builder_filterActionsAndIngredientsAt(r,e,t){b.get(r).filterActionsAndIngredientsAt(Uint32Array.from(e),Uint32Array.from(t))},builder_setRemoteUrl(r,e){b.get(r).setRemoteUrl(e)},builder_setNoEmbed(r,e){b.get(r).setNoEmbed(e)},builder_updateManifestProperty(r,e,t){b.get(r).updateManifestProperty(e,t)},builder_setThumbnailFromBlob(r,e,t){b.get(r).setThumbnailFromBlob(e,t)},builder_addIngredient(r,e){b.get(r).addIngredient(e)},async builder_addIngredientFromBlob(r,e,t,n){await b.get(r).addIngredientFromBlob(e,t,n)},builder_addResourceFromBlob(r,e,t){b.get(r).addResourceFromBlob(e,t)},builder_getDefinition(r){return b.get(r).getDefinition()},builder_toArchive(r){const t=b.get(r).toArchive();return F(t,t.buffer)},async builder_sign(r,e,t,n,o,i){const c=await b.get(r).sign({reserveSize:t.reserveSize,alg:t.alg,sign:async f=>await U.sign(e,F(f,f.buffer),t.reserveSize)},X(n),o,i);return F(c,c.buffer)},async builder_signAndGetManifestBytes(r,e,t,n,o,i){const s=b.get(r),{manifest:c,asset:f}=await s.signAndGetManifestBytes({reserveSize:t.reserveSize,alg:t.alg,sign:async g=>await U.sign(e,F(g,g.buffer),t.reserveSize)},X(n),o,i);return F({manifest:c,asset:f},[c.buffer,f.buffer])},builder_free(r){b.get(r).free(),b.remove(r)}}));function me(r){const e={};for(const[t,n]of Object.entries(r))e[t]=async(...o)=>{try{return await n(...o)}catch(i){throw typeof i=="string"?new Error(i):i}};return e}})();\n';
var U = typeof self < "u" && self.Blob && new Blob([G], { type: "text/javascript;charset=utf-8" });
function Q(r) {
  let e;
  try {
    if (e = U && (self.URL || self.webkitURL).createObjectURL(U), !e) throw "";
    const t = new Worker(e, {
      name: r == null ? void 0 : r.name
    });
    return t.addEventListener("error", () => {
      (self.URL || self.webkitURL).revokeObjectURL(e);
    }), t;
  } catch {
    return new Worker(
      "data:text/javascript;charset=utf-8," + encodeURIComponent(G),
      {
        name: r == null ? void 0 : r.name
      }
    );
  } finally {
    e && (self.URL || self.webkitURL).revokeObjectURL(e);
  }
}
function ee(r) {
  if (r.protocol !== "https:")
    throw new Error(
      `Worker source URL must use https, but got ${r.protocol}`
    );
  return r.toString();
}
async function te(r) {
  const { wasm: e, workerSrc: t } = r;
  let o = 0, i = 0;
  const _ = t ? new Worker(ee(t), { type: "module" }) : new Q(), c = Z(_), s = /* @__PURE__ */ new Map(), d = /* @__PURE__ */ new Map(), l2 = /* @__PURE__ */ new Map();
  K(
    {
      context_registered: (b) => {
        for (const f of s.values())
          if (f.id === b) {
            f.registered = true;
            break;
          }
      },
      sign: async (b, f, h2) => {
        const g2 = d.get(b);
        if (d.delete(b), !g2)
          throw new Error("No signer registered for request");
        const p2 = await g2(f, h2);
        return M(p2, p2.buffer);
      },
      // Reverse-RPC handler for a CAWG credential holder's `sign`, mirroring
      // `sign` above: the callback was registered on the main thread by
      // `Builder.sign`/`signAndGetManifestBytes` (see
      // `registerCredentialHolderReceiver`) and is looked up and run here,
      // never inside the worker.
      cawgSign: async (b, f) => {
        const h2 = l2.get(b);
        if (l2.delete(b), !h2)
          throw new Error("No credential holder registered for request");
        const g2 = await h2(f);
        return M(g2, g2.buffer);
      }
    },
    _
  );
  function y(b) {
    const f = o++;
    return d.set(f, b), f;
  }
  function F(b) {
    const f = o++;
    return l2.set(f, b), f;
  }
  function H(b) {
    const f = s.get(b);
    if (f !== void 0)
      return f.registered ? { id: f.id } : { id: f.id, json: b };
    if (s.size === Y) {
      const g2 = s.keys().next().value;
      g2 !== void 0 && s.delete(g2);
    }
    if (!Number.isSafeInteger(i))
      throw new Error("Worker context ID space exhausted");
    const h2 = i++;
    return s.set(b, { id: h2, registered: false }), { id: h2, json: b };
  }
  async function X(b, f) {
    const h2 = this.context(b), g2 = await f(h2);
    if (g2 !== O)
      return g2;
    const p2 = await f({ id: h2.id, json: b });
    if (p2 === O)
      throw new Error("Worker did not register the supplied context settings");
    return p2;
  }
  return await c.initWorker(e), {
    tx: c,
    context: H,
    withContext: X,
    registerSignReceiver: y,
    registerCredentialHolderReceiver: F,
    terminate: () => {
      s.clear(), _.terminate();
    }
  };
}
typeof FinalizationRegistry > "u" || new FinalizationRegistry((r) => R.__wbg_wasmbuilder_free(r, 1));
typeof FinalizationRegistry > "u" || new FinalizationRegistry((r) => R.__wbg_wasmcontext_free(r, 1));
typeof FinalizationRegistry > "u" || new FinalizationRegistry((r) => R.__wbg_wasmreader_free(r, 1));
typeof FinalizationRegistry > "u" || new FinalizationRegistry((r) => R.__wbg_wasmsigner_free(r, 1));
typeof FinalizationRegistry > "u" || new FinalizationRegistry((r) => R.__wbindgen_destroy_closure(r.a, r.b));
var ne = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
ne.decode();
var j = new TextEncoder();
"encodeInto" in j || (j.encodeInto = function(r, e) {
  const t = j.encode(r);
  return e.set(t), {
    read: r.length,
    written: t.length
  };
});
var R;
var re = "sha512-ZeY41njKBqdN5baaEqpNkqdUBFnmbFNeoFdV/t8gSTrA1QwdionUUc0qFcb/tcYBya30kL0jcwphkI5vViUU8A==";
async function de(r) {
  const { wasmSrc: e, workerSrc: t } = r, o = typeof e == "string" ? await ie(e) : e, i = await te({ wasm: o, workerSrc: t });
  return {
    worker: i,
    dispose: i.terminate
  };
}
async function ie(r) {
  const e = await fetch(r, { integrity: re });
  return await WebAssembly.compileStreaming(e);
}
var W = 10 ** 9;
var k = new FinalizationRegistry(
  async ({ worker: r, id: e }) => {
    await r.tx.reader_free(e);
  }
);
var w;
var m;
var B = class B2 {
  constructor(e, t) {
    A(this, w);
    A(this, m);
    v(this, w, e), v(this, m, t);
  }
  /**
   * Create a {@link Reader} from an asset's format and a blob of its bytes.
   *
   * @param c2pa The `C2pa` instance (from {@link createC2pa}) to create this reader on.
   * @param format Asset format (MIME type or extension), typically `blob.type`. If omitted
   * or empty, the native library will attempt to detect the format from the asset's bytes instead.
   * Always provide the format if known, and only omit this when the caller has no way to determine
   * the asset's format otherwise.
   * @param blob Blob of asset bytes.
   * @param context Optional `Context` configuring this reader's behavior.
   * @returns A {@link Reader} object or null if no C2PA metadata was found.
   * @throws If the asset is too large, or if the `Context` sets an invalid `maxSizeInBytes`.
   */
  static async fromBlob(e, t, o, i = new Context()) {
    validateAssetSize(
      o.size,
      resolveConfiguredMaxSizeInBytes(i.sdkConfig, W)
    );
    try {
      const _ = await i.toJson(), { worker: c } = e, s = await c.withContext(
        _,
        (l2) => c.tx.reader_fromBlob(t ?? "", o, l2)
      ), d = new B2(c, s);
      return k.register(d, { worker: c, id: s }, d), d;
    } catch (_) {
      return J(_);
    }
  }
  /**
   * Create a {@link Reader} from an initial fragment and a subsequent fragment.
   *
   * @param c2pa The `C2pa` instance (from {@link createC2pa}) to create this reader on.
   * @param format Asset format (MIME type or extension). Unlike {@link fromBlob}, fragmented
   * assets cannot be auto-detected from their bytes, so a format must be supplied.
   * @param init Blob of initial fragment bytes.
   * @param fragment Blob of fragment bytes.
   * @param context Optional `Context` configuring this reader's behavior.
   * @returns A {@link Reader} object or null if no C2PA metadata was found.
   * @throws If the asset is too large, or if the `Context` sets an invalid `maxSizeInBytes`.
   */
  static async fromBlobFragment(e, t, o, i, _ = new Context()) {
    const c = resolveConfiguredMaxSizeInBytes(
      _.sdkConfig,
      W
    );
    validateAssetSize(o.size, c), validateAssetSize(i.size, c);
    try {
      const s = await _.toJson(), { worker: d } = e, l2 = await d.withContext(
        s,
        (F) => d.tx.reader_fromBlobFragment(t, o, i, F)
      ), y = new B2(d, l2);
      return k.register(y, { worker: d, id: l2 }, y), y;
    } catch (s) {
      return J(s);
    }
  }
  /**
   * @returns The label of the active manifest.
   */
  async activeLabel() {
    return await n(this, w).tx.reader_activeLabel(n(this, m));
  }
  /**
   * @returns The asset's full {@link ManifestStore} containing all its manifests, validation statuses, and the URI of the active manifest.
   */
  async manifestStore() {
    return await n(this, w).tx.reader_manifestStore(n(this, m));
  }
  /**
   * @returns The asset's active {@link Manifest}.
   */
  async activeManifest() {
    return await n(this, w).tx.reader_activeManifest(n(this, m));
  }
  /**
   * @returns The asset's full {@link ManifestStore}.
   *
   * @deprecated Use {@link manifestStore} instead.
   */
  async json() {
    const e = await n(this, w).tx.reader_json(n(this, m));
    return JSON.parse(e);
  }
  /**
   * @returns The asset's manifest store as crJSON.
   */
  async crJson() {
    const e = await n(this, w).tx.reader_crJson(n(this, m));
    return JSON.parse(e);
  }
  /**
   * Resolves a URI reference to a binary object (e.g. a thumbnail) in the resource store.
   *
   * @param uri URI of the binary object to resolve.
   * @returns A Uint8Array of the resource's bytes.
   *
   * @example Retrieving a thumbnail from the resource store:
   * ```
   * const reader = await Reader.fromBlob(c2pa, blob.type, blob);
   * const activeManifest = await reader.activeManifest();
   * const thumbnailBuffer = await reader.resourceToBytes(activeManifest.thumbnail!.identifier);
   * ```
   */
  async resourceToBytes(e) {
    return await n(this, w).tx.reader_resourceToBytes(n(this, m), e);
  }
  /**
   * Dispose of this Reader, freeing the memory it occupied and preventing further use.
   * Call this whenever the Reader is no longer needed.
   */
  async free() {
    k.unregister(this), await n(this, w).tx.reader_free(n(this, m));
  }
};
w = /* @__PURE__ */ new WeakMap(), m = /* @__PURE__ */ new WeakMap();
var N = B;
function J(r) {
  if (r instanceof Error && r.message === "C2pa(JumbfNotFound)")
    return null;
  throw r;
}
var S = new FinalizationRegistry(
  ({ worker: r, id: e }) => {
    r.tx.builder_free(e);
  }
);
var a;
var u;
a = /* @__PURE__ */ new WeakMap(), u = /* @__PURE__ */ new WeakMap();
export {
  Context,
  N as Reader,
  de as createC2pa
};
