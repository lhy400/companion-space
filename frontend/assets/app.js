const Hn = `<div class="app booting">
  <div class="boot-loader"><i></i></div>
  <main class="main">
    <section class="view-screen" id="view-chat"></section>
    <section class="view-screen hidden" id="view-grid"></section>
  </main>

  <nav class="tabbar" id="tabbar">
    <button class="tab-btn active" data-tab="chat" type="button"><span class="tab-ico">💬</span><span class="tab-label">聊天</span></button>
    <button class="tab-btn" data-tab="grid" type="button"><span class="tab-ico">🗂</span><span class="tab-label">空间</span></button>
    <button class="tab-btn" data-tab="settings" type="button"><span class="tab-ico">⚙️</span><span class="tab-label">设置</span></button>
  </nav>

  <div class="drawer-back hidden" id="drawer-back"></div>
  <aside class="drawer hidden" id="drawer" aria-label="功能抽屉">
    <div class="drawer-head">
      <button class="ghost small drawer-back-nav hidden" id="drawer-back-nav" type="button">←</button>
      <div class="drawer-title" id="drawer-title">这个家的各个角落</div>
      <button class="ghost small" id="drawer-close" type="button">✕</button>
    </div>
    <nav class="drawer-nav" id="drawer-nav"></nav>
    <div class="drawer-body" id="drawer-body">
      <section class="view-screen hidden" id="view-today"></section>
      <section class="view-screen hidden" id="view-remind"></section>
      <section class="view-screen hidden" id="view-vitals"></section>
      <section class="view-screen hidden" id="view-memory"></section>
      <section class="view-screen hidden" id="view-diary"></section>
      <section class="view-screen hidden" id="view-health"></section>
      <section class="view-screen hidden" id="view-study"></section>
      <section class="view-screen hidden" id="view-anniv"></section>
      <section class="view-screen hidden" id="view-couple"></section>
      <section class="view-screen hidden" id="view-ledger"></section>
      <section class="view-screen hidden" id="view-rules"></section>
      <section class="view-screen hidden" id="view-worldbook"></section>
      <section class="view-screen hidden" id="view-settings"></section>
    </div>
  </aside>
</div>

<div class="modal-back hidden" id="login-modal">
  <div class="modal login-box">
    <h3>进入空间</h3>
    <p class="modal-sub" id="login-hint">请输入密码选择身份进入。</p>
    <form autocomplete="off" onsubmit="return false">
      <div class="form-row">
        <input type="password" id="login-password" placeholder="密码" autocomplete="new-password" name="login-pwd">
      </div>
      <div class="actions">
        <button class="primary" id="login-ok" type="button">进入</button>
      </div>
    </form>
  </div>
</div>

<div class="modal-back hidden" id="form-modal">
  <div class="modal">
    <h3 id="form-title">编辑</h3>
    <div id="form-body"></div>
    <div class="actions">
      <button id="form-cancel">取消</button>
      <button class="primary" id="form-save">保存</button>
    </div>
  </div>
</div>

<div class="modal-back hidden" id="confirm-modal">
  <div class="modal">
    <h3 id="confirm-title">确认操作</h3>
    <p class="modal-sub" id="confirm-text"></p>
    <div class="actions">
      <button id="confirm-cancel">取消</button>
      <button class="primary confirm-danger" id="confirm-ok">确定</button>
    </div>
  </div>
</div>

<div class="modal-back hidden" id="mem-modal">
  <div class="modal mem-detail">
    <button class="mem-detail-close" id="mem-close" type="button" title="关闭">×</button>
    <div class="mem-detail-kicker">A MEMORY IN THEIR WORDS</div>
    <div id="mem-detail-body"></div>
  </div>
</div>

<div class="modal-back hidden" id="prompt-modal">
  <div class="modal">
    <h3 id="prompt-title">输入</h3>
    <div class="form-row">
      <input type="text" id="prompt-input" autocomplete="off" placeholder="名称">
    </div>
    <div class="actions">
      <button id="prompt-cancel">取消</button>
      <button class="primary" id="prompt-ok">确定</button>
    </div>
  </div>
</div>

<div class="modal-back hidden" id="import-modal">
  <div class="modal">
    <h3 id="import-title">导入</h3>
    <p class="modal-sub" id="import-hint"></p>
    <div id="import-body"></div>
    <div class="actions">
      <button id="import-cancel">取消</button>
      <button class="primary" id="import-ok">导入</button>
    </div>
  </div>
</div>

<div class="toast hidden" id="toast"></div>
`, ce = /* @__PURE__ */ new WeakMap();
function Pn() {
  const e = globalThis.crypto;
  if (e === void 0)
    throw new TypeError("Web Crypto is required to create a Fetch request ID");
  if (typeof e.randomUUID == "function")
    return `req-${e.randomUUID()}`;
  const t = new Uint8Array(16);
  e.getRandomValues(t), t[6] = (t[6] ?? 0) & 15 | 64, t[8] = (t[8] ?? 0) & 63 | 128;
  const n = Array.from(t, (a) => a.toString(16).padStart(2, "0"));
  return [
    `req-${n.slice(0, 4).join("")}`,
    n.slice(4, 6).join(""),
    n.slice(6, 8).join(""),
    n.slice(8, 10).join(""),
    n.slice(10).join("")
  ].join("-");
}
class Un extends Error {
  code;
  constructor(t) {
    super({
      AUTH_LOGIN_REQUIRED: "Sign in again to obtain account credentials",
      AUTH_REFRESH_UNCERTAIN: "Refresh outcome is unknown; obtain new credentials before continuing",
      AUTH_PERSIST_FAILED: "New credentials could not be saved",
      AUTH_NOT_READY: "Account authorization is not ready for data requests"
    }[t]), this.name = "TianaAuthError", this.code = t;
  }
}
function wt(e) {
  return e.reason ?? new DOMException("The operation was aborted", "AbortError");
}
function Bn(e, t) {
  return t ? t.aborted ? (e.catch(() => {
  }), Promise.reject(wt(t))) : new Promise((n, a) => {
    const s = () => {
      t.removeEventListener("abort", s), a(wt(t));
    };
    t.addEventListener("abort", s, { once: !0 }), e.then((o) => {
      t.removeEventListener("abort", s), n(o);
    }, (o) => {
      t.removeEventListener("abort", s), a(o);
    });
  }) : e;
}
class qn extends Error {
  code = "TIANA_FETCH_PROTOCOL_ERROR";
  constructor(t) {
    super(t), this.name = "TianaFetchProtocolError";
  }
}
function $(e) {
  return new qn(e);
}
const qt = 1, jn = "/v1/fetch", jt = "application/vnd.tiana.fetch.v1", Yn = "application/json", Yt = "TFQ1", Wn = "TFS1", ct = 10, Me = 65536, Xn = 128, Jn = 256, Vn = 16384, Gn = 16384, De = 16 << 20, lt = 16 << 20, zn = 128, Kn = 6e4, Wt = 65536, ze = {
  ACTIVATION_RESOURCE_PRESSURE: { status: 503, message: "activation resource pressure", retryable: !0, retryAfter: "optional" },
  ACTIVATION_NO_IDLE_POD: { status: 503, message: "activation has no idle pod", retryable: !0, retryAfter: "optional" },
  ACTIVATION_CAPACITY_UNAVAILABLE: { status: 503, message: "activation capacity unavailable", retryable: !0, retryAfter: "optional" },
  FETCH_INVALID_ARGUMENT: {
    status: 400,
    message: "invalid fetch request",
    retryable: !1,
    retryAfter: "forbidden"
  },
  FETCH_AUTH_REQUIRED: {
    status: 401,
    message: "authentication required",
    retryable: !1,
    retryAfter: "forbidden"
  },
  FETCH_ACCESS_DENIED: {
    status: 403,
    message: "access denied",
    retryable: !1,
    retryAfter: "forbidden"
  },
  QUOTA_EXCEEDED: {
    status: 403,
    message: "tenant quota exceeded",
    retryable: !1,
    retryAfter: "forbidden"
  },
  FETCH_ENDPOINT_NOT_FOUND: {
    status: 404,
    message: "endpoint not found",
    retryable: !1,
    retryAfter: "forbidden"
  },
  FETCH_METHOD_NOT_ALLOWED: {
    status: 405,
    message: "method not allowed",
    retryable: !1,
    retryAfter: "forbidden"
  },
  FETCH_REQUEST_TIMEOUT: {
    status: 408,
    message: "fetch request timeout",
    retryable: !0,
    retryAfter: "optional"
  },
  FETCH_PAYLOAD_TOO_LARGE: {
    status: 413,
    message: "fetch payload too large",
    retryable: !1,
    retryAfter: "forbidden"
  },
  FETCH_UNSUPPORTED_MEDIA_TYPE: {
    status: 415,
    message: "unsupported fetch media type",
    retryable: !1,
    retryAfter: "forbidden"
  },
  FETCH_RATE_LIMITED: {
    status: 429,
    message: "fetch rate limit exceeded",
    retryable: !0,
    retryAfter: "required"
  },
  FETCH_INTERNAL: {
    status: 500,
    message: "fetch gateway error",
    retryable: !1,
    retryAfter: "forbidden"
  },
  FETCH_BAD_GATEWAY: {
    status: 502,
    message: "fetch backend failure",
    retryable: !0,
    retryAfter: "optional"
  },
  FETCH_UNAVAILABLE: {
    status: 503,
    message: "fetch temporarily unavailable",
    retryable: !0,
    retryAfter: "optional"
  },
  FETCH_TIMEOUT: {
    status: 504,
    message: "fetch gateway timeout",
    retryable: !0,
    retryAfter: "optional"
  }
}, Qn = new TextEncoder(), Zn = new TextDecoder("utf-8", { fatal: !0 }), Xt = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/, ea = /* @__PURE__ */ new Set([
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS"
]), ta = /* @__PURE__ */ new Set([
  "compute",
  "storage",
  "compute_and_storage"
]), na = /* @__PURE__ */ new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-length",
  "forwarded",
  "via",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-port",
  "x-forwarded-proto",
  "expect"
]);
function Le(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
function Se(e, t, n = []) {
  const a = Object.keys(e), s = /* @__PURE__ */ new Set([...t, ...n]);
  if (t.some((o) => !Object.prototype.hasOwnProperty.call(e, o)) || a.some((o) => !s.has(o)) || a.length < t.length || a.length > t.length + n.length)
    throw $("Fetch JSON fields do not match the v1 contract");
}
function aa(e) {
  return e >= 97 && e <= 122 || e >= 48 && e <= 57 || "!#$%&'*+-.^_`|~".includes(String.fromCharCode(e));
}
function sa(e) {
  return na.has(e) || e.startsWith("proxy-") || e.startsWith("tiana-") || e.startsWith("x-forwarded-");
}
function oa(e, t) {
  if (e.name.length === 0 || e.name.length > Jn)
    throw $("Fetch header name is invalid");
  for (let n = 0; n < e.name.length; n += 1) {
    const a = e.name.charCodeAt(n);
    if (a >= 65 && a <= 90 || !aa(a))
      throw $("Fetch header name is invalid");
  }
  if (sa(e.name) && !(e.name === "content-length" && !t && /^(0|[1-9][0-9]*)$/.test(e.value) && Number(e.value) <= lt))
    throw $("Fetch header is controlled by the Gateway");
  if (e.value.length > Vn || e.value.startsWith(" ") || e.value.startsWith("	") || e.value.endsWith(" ") || e.value.endsWith("	"))
    throw $("Fetch header value is invalid");
  for (let n = 0; n < e.value.length; n += 1) {
    const a = e.value.charCodeAt(n);
    if (a !== 9 && (a < 32 || a > 126))
      throw $("Fetch header value is invalid");
  }
}
function Jt(e, t) {
  if (e.length > Xn)
    throw $("Fetch headers exceed the v1 limit");
  const n = /* @__PURE__ */ new Set();
  for (const a of e)
    if (oa(a, t), t && (a.name === "authorization" || a.name === "content-type") || !t && (a.name === "content-length" || a.name === "content-encoding")) {
      if (n.has(a.name))
        throw $("Fetch request singleton header is duplicated");
      n.add(a.name);
    }
}
function ia(e) {
  if (e.length === 0 || e.length > Gn || !e.startsWith("/") || e.startsWith("//"))
    throw $("Fetch path_query is not a bounded origin-form path");
  for (let t = 0; t < e.length; t += 1) {
    const n = e.charCodeAt(t);
    if (n < 33 || n > 126 || n === 35 || n === 92)
      throw $("Fetch path_query contains an invalid byte");
    if (n === 37) {
      if (t + 2 >= e.length)
        throw $("Fetch path_query has an invalid percent escape");
      const a = e.slice(t + 1, t + 3);
      if (!/^[0-9A-Fa-f]{2}$/.test(a))
        throw $("Fetch path_query has an invalid percent escape");
      const s = Number.parseInt(a, 16);
      if (s < 33 || s === 127 || s === 35 || s === 92)
        throw $("Fetch path_query percent escape is unsafe");
      t += 2;
    }
  }
}
function Vt(e, t) {
  if (e !== null && (!Number.isSafeInteger(e) || e < 0 || e > t))
    throw $("Fetch body_length is invalid");
}
function ra(e) {
  if (e.metadata_version !== qt)
    throw $("Fetch metadata_version is invalid");
  if (!Xt.test(e.request_id))
    throw $("Fetch request_id is invalid");
  if (e.protocol !== void 0 && e.protocol !== "tiana-http")
    throw $("Fetch protocol is invalid");
  if (!ea.has(e.method))
    throw $("Fetch method is invalid");
  if (ia(e.path_query), !Array.isArray(e.headers))
    throw $("Fetch headers must be an array");
  if (Jt(e.headers, !0), Vt(e.body_length, De), (e.method === "GET" || e.method === "HEAD") && e.body_length !== 0)
    throw $("GET and HEAD Fetch requests require body_length 0");
}
function ca(e) {
  if (e.metadata_version !== qt)
    throw $("Fetch metadata_version is invalid");
  if (!Xt.test(e.request_id))
    throw $("Fetch request_id is invalid");
  if (!Number.isInteger(e.status) || e.status < 200 || e.status > 599)
    throw $("Fetch response status is invalid");
  if (e.status_text.length > zn)
    throw $("Fetch response status_text is invalid");
  for (let t = 0; t < e.status_text.length; t += 1) {
    const n = e.status_text.charCodeAt(t);
    if (n < 32 || n > 126)
      throw $("Fetch response status_text is invalid");
  }
  if (!Array.isArray(e.headers))
    throw $("Fetch headers must be an array");
  if (Jt(e.headers, !1), Vt(e.body_length, lt), (e.status === 204 || e.status === 205 || e.status === 304) && e.body_length !== 0)
    throw $("Bodyless Fetch response requires body_length 0");
}
function la(e) {
  return {
    metadata_version: 1,
    request_id: e.request_id,
    ...e.protocol === void 0 ? {} : { protocol: e.protocol },
    method: e.method,
    path_query: e.path_query,
    headers: e.headers.map(({ name: t, value: n }) => ({ name: t, value: n })),
    body_length: e.body_length
  };
}
function da(e) {
  return {
    metadata_version: 1,
    request_id: e.request_id,
    status: e.status,
    status_text: e.status_text,
    headers: e.headers.map(({ name: t, value: n }) => ({ name: t, value: n })),
    body_length: e.body_length
  };
}
function dt(e) {
  const t = JSON.stringify(e);
  if (t === void 0)
    throw $("Fetch metadata cannot be encoded");
  return Qn.encode(t);
}
function Gt(e, t) {
  if (e.byteLength !== t.byteLength)
    return !1;
  for (let n = 0; n < e.byteLength; n += 1)
    if (e[n] !== t[n])
      return !1;
  return !0;
}
function zt(e) {
  let t;
  try {
    t = Zn.decode(e);
  } catch {
    throw $("Fetch metadata is not valid UTF-8");
  }
  try {
    return JSON.parse(t);
  } catch {
    throw $("Fetch metadata is not valid JSON");
  }
}
function ua(e) {
  if (!Array.isArray(e))
    throw $("Fetch headers must be an array");
  return e.map((t) => {
    if (!Le(t))
      throw $("Fetch header must be an object");
    if (Se(t, ["name", "value"]), typeof t.name != "string" || typeof t.value != "string")
      throw $("Fetch header fields must be strings");
    return { name: t.name, value: t.value };
  });
}
function Kt(e) {
  ra(e);
  const t = dt(la(e));
  if (t.byteLength > Me)
    throw $("Fetch metadata exceeds the v1 limit");
  return t;
}
function ma(e) {
  if (e.byteLength > Me)
    throw $("Fetch metadata exceeds the v1 limit");
  const t = zt(e);
  if (!Le(t))
    throw $("Fetch response metadata must be an object");
  if (Se(t, [
    "metadata_version",
    "request_id",
    "status",
    "status_text",
    "headers",
    "body_length"
  ]), t.metadata_version !== 1 || typeof t.request_id != "string" || typeof t.status != "number" || typeof t.status_text != "string" || t.body_length !== null && typeof t.body_length != "number")
    throw $("Fetch response metadata fields are invalid");
  const n = {
    metadata_version: 1,
    request_id: t.request_id,
    status: t.status,
    status_text: t.status_text,
    headers: ua(t.headers),
    body_length: t.body_length
  };
  if (ca(n), !Gt(e, dt(da(n))))
    throw $("Fetch response metadata is not canonical JSON");
  return n;
}
function pa(e) {
  const t = {
    error: {
      code: e.code,
      message: e.message,
      ...e.reason === void 0 ? {} : { reason: e.reason },
      retryable: e.retryable,
      request_not_executed: !0
    }
  };
  return e.retry_after_ms !== void 0 && (t.error.retry_after_ms = e.retry_after_ms), t;
}
function ha(e, t) {
  if (e.byteLength > Wt)
    throw $("Fetch error body exceeds the SDK bound");
  const n = zt(e);
  if (!Le(n))
    throw $("Fetch error response must be an object");
  if (Se(n, ["error"]), !Le(n.error))
    throw $("Fetch error must be an object");
  if (Se(n.error, ["code", "message", "retryable", "request_not_executed"], ["reason", "retry_after_ms"]), typeof n.error.code != "string" || !Object.prototype.hasOwnProperty.call(ze, n.error.code) || typeof n.error.message != "string" || typeof n.error.retryable != "boolean" || n.error.request_not_executed !== !0)
    throw $("Fetch error fields are invalid");
  const a = n.error.code, s = ze[a];
  if (s.status !== t || s.message !== n.error.message || s.retryable !== n.error.retryable)
    throw $("Fetch error tuple does not match the v1 registry");
  const o = n.error.reason;
  if (a === "QUOTA_EXCEEDED") {
    if (typeof o != "string" || !ta.has(o))
      throw $("Fetch quota reason is invalid");
  } else if (o !== void 0)
    throw $("Fetch error reason is only valid for quota errors");
  const i = n.error.retry_after_ms;
  if (i !== void 0 && (typeof i != "number" || !Number.isSafeInteger(i) || i < 1 || i > Kn))
    throw $("Fetch retry_after_ms is invalid");
  if (s.retryAfter === "required" && i === void 0)
    throw $("Fetch error requires retry_after_ms");
  if (s.retryAfter === "forbidden" && i !== void 0)
    throw $("Fetch error forbids retry_after_ms");
  const r = i === void 0 ? {
    code: a,
    message: n.error.message,
    ...o === void 0 ? {} : { reason: o },
    retryable: n.error.retryable
  } : {
    code: a,
    message: n.error.message,
    ...o === void 0 ? {} : { reason: o },
    retryable: n.error.retryable,
    retry_after_ms: i
  }, c = pa(r);
  if (!Gt(e, dt(c)))
    throw $("Fetch error response is not canonical JSON");
  return c;
}
function ya(e) {
  return Object.values(ze).some((t) => t.status === e);
}
const Ke = new Uint8Array(0);
function Qt(e) {
  const t = e.reduce((s, o) => s + o.byteLength, 0), n = new Uint8Array(t);
  let a = 0;
  for (const s of e)
    n.set(s, a), a += s.byteLength;
  return n;
}
function Zt(e, t) {
  if (t.byteLength > Me)
    throw $("Fetch metadata exceeds the v1 limit");
  const n = new Uint8Array(ct);
  for (let s = 0; s < 4; s += 1)
    n[s] = e.charCodeAt(s);
  const a = new DataView(n.buffer, n.byteOffset, n.byteLength);
  return a.setUint16(4, 0, !1), a.setUint32(6, t.byteLength, !1), Qt([n, t]);
}
function fa(e, t) {
  if (e.byteLength !== ct)
    throw $("Fetch frame prefix is truncated");
  for (let s = 0; s < 4; s += 1)
    if (e[s] !== t.charCodeAt(s))
      throw $("Fetch frame magic is invalid");
  const n = new DataView(e.buffer, e.byteOffset, e.byteLength);
  if (n.getUint16(4, !1) !== 0)
    throw $("Fetch frame flags are invalid");
  const a = n.getUint32(6, !1);
  if (a > Me)
    throw $("Fetch metadata exceeds the v1 limit");
  return a;
}
function ba(e, t, n) {
  if (t === null) {
    if (e.byteLength > n)
      throw $("Fetch body exceeds the v1 limit");
    return;
  }
  if (e.byteLength < t)
    throw $("Fetch body is shorter than body_length");
  if (e.byteLength > t)
    throw $("Fetch body has trailing bytes");
}
function va(e, t = Ke) {
  return ba(t, e.body_length, De), Qt([Zt(Yt, Kt(e)), t]);
}
function wa(e, t) {
  if (t.requestId !== void 0 && e.request_id !== t.requestId)
    throw $("Fetch response request_id does not match the request");
  if (t.method === "HEAD" && e.body_length !== 0)
    throw $("HEAD Fetch response requires body_length 0");
}
function Et(e) {
  return e.reason ?? new DOMException("The operation was aborted", "AbortError");
}
function Ea(e, t, n) {
  const a = Zt(Yt, Kt(e)), s = t?.getReader() ?? null;
  let o = 0, i = !1, r;
  const c = () => {
    n.removeEventListener("abort", m);
  }, l = (p, h) => {
    i || (i = !0, c(), s?.cancel(h).catch(() => {
    }), p.error(h));
  }, m = () => {
    r !== void 0 && l(r, Et(n));
  };
  return new ReadableStream({
    start(p) {
      if (r = p, n.aborted) {
        l(p, Et(n));
        return;
      }
      if (n.addEventListener("abort", m, { once: !0 }), p.enqueue(a), s === null) {
        if (e.body_length !== null && e.body_length !== 0) {
          l(p, $("Fetch body is shorter than body_length"));
          return;
        }
        i = !0, c(), p.close();
      }
    },
    async pull(p) {
      if (i || s === null)
        return;
      let h;
      try {
        h = await s.read();
      } catch (_) {
        l(p, _);
        return;
      }
      if (i)
        return;
      if (h.done) {
        if (e.body_length !== null && o !== e.body_length) {
          l(p, $("Fetch body is shorter than body_length"));
          return;
        }
        i = !0, c(), p.close();
        return;
      }
      const d = h.value;
      if (d.byteLength === 0)
        return;
      const f = o + d.byteLength, E = e.body_length ?? De;
      if (f > E) {
        const _ = e.body_length === null ? "Fetch body exceeds the v1 limit" : "Fetch body has trailing bytes";
        l(p, $(_));
        return;
      }
      o = f, p.enqueue(d);
    },
    async cancel(p) {
      i || (i = !0, c(), await s?.cancel(p).catch(() => {
      }));
    }
  });
}
class ga {
  #t;
  #e = Ke;
  constructor(t) {
    this.#t = t.getReader();
  }
  async readExact(t) {
    const n = new Uint8Array(t);
    let a = 0;
    for (; a < t; ) {
      const s = await this.readChunk();
      if (s === null)
        throw $("Fetch frame is truncated");
      const o = Math.min(s.byteLength, t - a);
      n.set(s.subarray(0, o), a), a += o, o < s.byteLength && (this.#e = new Uint8Array(s.subarray(o)));
    }
    return n;
  }
  async readChunk() {
    if (this.#e.byteLength !== 0) {
      const t = this.#e;
      return this.#e = Ke, t;
    }
    for (; ; ) {
      const t = await this.#t.read();
      if (t.done)
        return null;
      if (t.value.byteLength !== 0)
        return t.value;
    }
  }
  async cancel(t) {
    await this.#t.cancel(t).catch(() => {
    });
  }
}
async function ka(e) {
  if (await e.readChunk() !== null) {
    const n = $("Fetch response has forbidden body bytes");
    throw await e.cancel(n), n;
  }
}
function _a(e, t, n) {
  let a = 0, s = !1;
  return new ReadableStream({
    async pull(o) {
      if (s)
        return;
      let i;
      try {
        i = await e.readChunk();
      } catch (l) {
        if (s)
          return;
        s = !0, o.error(l), n.onBodyError?.(l);
        return;
      }
      if (s)
        return;
      if (i === null) {
        if (t !== null && a !== t) {
          s = !0;
          const l = $("Fetch body is shorter than body_length");
          o.error(l), n.onBodyError?.(l);
          return;
        }
        s = !0, o.close(), n.onBodyComplete?.();
        return;
      }
      const r = a + i.byteLength;
      if (r > (t ?? lt)) {
        const l = $(t === null ? "Fetch body exceeds the v1 limit" : "Fetch body has trailing bytes");
        s = !0, await e.cancel(l), o.error(l), n.onBodyError?.(l);
        return;
      }
      a = r, o.enqueue(i);
    },
    async cancel(o) {
      s || (s = !0, await e.cancel(o), n.onBodyCancel?.(o));
    }
  });
}
async function Ta(e, t) {
  const n = new ga(e);
  try {
    const a = await n.readExact(ct), s = fa(a, Wn), o = await n.readExact(s), i = ma(o);
    return wa(i, t), t.method === "HEAD" || i.status === 204 || i.status === 205 || i.status === 304 ? (await ka(n), { metadata: i, body: null }) : {
      metadata: i,
      body: _a(n, i.body_length, t)
    };
  } catch (a) {
    throw await n.cancel(a), a;
  }
}
const La = /^ep-[0-7][0-9a-hjkmnp-tv-z]{25}\.[a-z0-9.-]+$/, Sa = /* @__PURE__ */ new Set([
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS"
]);
function Na(e) {
  let t;
  try {
    t = e instanceof URL ? new URL(e.href) : new URL(e);
  } catch {
    throw new TypeError("Tiana origin must be an absolute HTTPS origin URL");
  }
  if (t.protocol !== "https:" || t.username !== "" || t.password !== "" || t.pathname !== "/" || t.search !== "" || t.hash !== "")
    throw new TypeError("Tiana origin must be an absolute HTTPS origin URL");
  const n = t.hostname.toLowerCase();
  if (!La.test(n))
    throw new TypeError("Tiana origin must contain a valid v1 Endpoint ID and DNS suffix");
  return t.origin;
}
function de(e) {
  return e.reason ?? new DOMException("The operation was aborted", "AbortError");
}
function xa(e) {
  return Array.from(e.headers.entries(), ([t, n]) => ({
    name: t,
    value: n
  }));
}
function $a(e) {
  return e.replace(/%([0-9a-f]{2})/gi, (t, n) => String.fromCharCode(Number.parseInt(n, 16)));
}
function Aa(e, t, n) {
  const a = new URL(e.url);
  if (!Sa.has(e.method))
    throw new TypeError("Tiana Fetch does not support this request method");
  const s = e.method, o = `${a.pathname}${a.search}`, i = xa(e), r = t.toLowerCase();
  if (o.includes(t) || $a(o).includes(t) || i.some(({ name: c, value: l }) => c.includes(r) || l.includes(t)))
    throw $("The outer Tiana Token must not appear in inner Fetch metadata");
  return {
    metadata_version: 1,
    request_id: n,
    method: s,
    path_query: o,
    headers: i,
    body_length: s === "GET" || s === "HEAD" || e.body === null ? 0 : null
  };
}
async function en(e, t) {
  try {
    if (e.headers.get("cache-control") !== "no-store")
      throw $("Fetch outer response is missing Cache-Control: no-store");
    if (e.headers.get("content-type") !== t)
      throw $("Fetch outer response has an invalid Content-Type");
    const n = e.headers.get("content-encoding");
    if (n !== null && n !== "identity")
      throw $("Fetch outer response has an invalid Content-Encoding");
    if (e.redirected)
      throw $("Fetch outer response must not follow redirects");
  } catch (n) {
    throw await e.body?.cancel(n).catch(() => {
    }), n;
  }
}
async function Ca(e, t) {
  if (e === null)
    throw $("Fetch outer response body is missing");
  const n = e.getReader(), a = [];
  let s = 0;
  try {
    for (; ; ) {
      const r = await n.read();
      if (r.done)
        break;
      if (r.value.byteLength !== 0) {
        if (s += r.value.byteLength, s > t)
          throw $("Fetch outer response body exceeds the SDK bound");
        a.push(r.value);
      }
    }
  } catch (r) {
    throw await n.cancel(r).catch(() => {
    }), r;
  }
  const o = new Uint8Array(s);
  let i = 0;
  for (const r of a)
    o.set(r, i), i += r.byteLength;
  return o;
}
async function Ra(e) {
  if (e.signal.aborted)
    throw de(e.signal);
  let t = () => {
  };
  const n = new Promise((a, s) => {
    t = () => s(de(e.signal)), e.signal.addEventListener("abort", t, { once: !0 });
  });
  try {
    const a = new Uint8Array(await Promise.race([e.arrayBuffer(), n]));
    if (e.signal.aborted)
      throw de(e.signal);
    if (a.byteLength > De)
      throw $("Fetch body exceeds the SDK bound");
    return a;
  } finally {
    e.signal.removeEventListener("abort", t);
  }
}
function tn(e, t) {
  try {
    Object.defineProperty(e, "url", {
      configurable: !0,
      enumerable: !1,
      value: t
    });
  } catch {
  }
  return e;
}
async function Oa(e, t) {
  if (!ya(e.status))
    throw await e.body?.cancel().catch(() => {
    }), $("Fetch outer response status is not registered");
  if (await en(e, Yn), e.status === 405 && e.headers.get("allow") !== "POST")
    throw await e.body?.cancel().catch(() => {
    }), $("Fetch 405 response is missing Allow: POST");
  const n = await Ca(e.body, Wt);
  return ha(n, e.status), tn(new Response(new Uint8Array(n), {
    status: e.status,
    statusText: e.statusText,
    headers: new Headers(e.headers)
  }), t);
}
function Ma(e) {
  const t = new Headers();
  for (const { name: n, value: a } of e)
    t.append(n, a);
  return t;
}
async function Da(e, t, n, a, s, o) {
  if (await en(e, jt), e.body === null)
    throw $("Fetch TFS1 response body is missing");
  const i = await Ta(e.body, {
    requestId: n.request_id,
    method: n.method,
    onBodyComplete: a,
    onBodyError: s,
    onBodyCancel: o
  });
  return tn(new Response(i.body, {
    status: i.metadata.status,
    statusText: i.metadata.status_text,
    headers: Ma(i.metadata.headers)
  }), t.url);
}
function Fa(e) {
  if (typeof e != "object" || e === null)
    throw new TypeError("Tiana Fetch options are required");
  if (e.protocol !== void 0 && e.protocol !== "tiana-http")
    throw new TypeError("Unsupported Tiana Fetch protocol");
  const t = e.protocol, n = e.requestBodyMode ?? "stream";
  if (n !== "stream" && n !== "buffered")
    throw new TypeError("requestBodyMode must be either stream or buffered");
  const a = Na(e.origin), s = e.auth, o = e.tianaToken;
  if (s !== void 0 ? o !== void 0 || typeof s?.getAccessToken != "function" : typeof o != "string" || o.length === 0)
    throw new TypeError("Exactly one of tianaToken or auth is required");
  const i = e.fetch ?? globalThis.fetch?.bind(globalThis);
  if (typeof i != "function")
    throw new TypeError("A standards-compatible Fetch implementation is required");
  const r = `${a}${jn}`;
  return async (c, l) => {
    const m = new Request(c, l), p = Pn();
    let h, d;
    const f = (L, b = {}) => {
      d = {
        requestId: p,
        phase: L,
        time: (/* @__PURE__ */ new Date()).toISOString(),
        ...d?.outerStatus !== void 0 ? { outerStatus: d.outerStatus } : {},
        ...d?.innerStatus !== void 0 ? { innerStatus: d.innerStatus } : {},
        ...b
      }, ce.set(m, d), c instanceof Request && ce.set(c, d), h !== void 0 && ce.set(h, d);
      try {
        e.onDiagnostic?.(d);
      } catch {
      }
    }, E = (L) => {
      const b = m.signal.aborted;
      f(b ? "cancelled" : "failed", {
        reason: L instanceof Error ? L.name : typeof L
      }), typeof L == "object" && L !== null && !(L instanceof Un && ce.has(L)) && ce.set(L, d);
    };
    f("request_started");
    let _, A, k;
    try {
      const L = new URL(m.url);
      if (L.origin !== a)
        throw new TypeError("Tiana Fetch request origin does not match the configured origin");
      if (L.hash !== "")
        throw new TypeError("Tiana Fetch request URL must not contain a fragment");
      if (m.signal.aborted)
        throw de(m.signal);
      const b = t === "tiana-http" || n === "buffered" ? await Ra(m) : void 0;
      if (A = s ? await Bn(Promise.resolve().then(() => s.getAccessToken({ signal: m.signal })), m.signal) : o, m.signal.aborted)
        throw de(m.signal);
      if (typeof A != "string" || A.length === 0 || /[\s\x00-\x1f\x7f]/u.test(A))
        throw new TypeError("Invalid access token");
      _ = Aa(m, A, p), b !== void 0 ? (_ = {
        ..._,
        ...t ? { protocol: t } : {},
        body_length: b.byteLength
      }, k = new Uint8Array(va(_, b))) : k = Ea(_, m.body, m.signal);
    } catch (L) {
      throw await m.body?.cancel(L).catch(() => {
      }), E(L), L;
    }
    const N = new Headers();
    N.set("authorization", `Bearer ${A}`), N.set("cache-control", "no-store"), N.set("content-type", jt), N.set("x-request-id", p);
    const v = {
      method: "POST",
      headers: N,
      body: k,
      signal: m.signal,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      ...k instanceof ReadableStream ? { duplex: "half" } : {}
    };
    let w;
    try {
      w = await i(r, v);
    } catch (L) {
      throw k instanceof ReadableStream && await k.cancel(L).catch(() => {
      }), E(L), L;
    }
    try {
      return w.status !== 200 ? (h = await Oa(w, m.url), f("response_started", { outerStatus: w.status }), f("completed"), h) : (h = await Da(w, m, _, () => f("completed"), (L) => E(L), (L) => {
        f("cancelled", { reason: L instanceof Error ? L.name : typeof L });
      }), f("response_started", { outerStatus: w.status, innerStatus: h.status }), h.body === null && f("completed"), h);
    } catch (L) {
      throw E(L), L;
    }
  };
}
const Ia = (e) => e == null || e === "" ? { type: "null" } : Number.isInteger(e) ? { type: "integer", value: String(e) } : typeof e == "number" ? { type: "float", value: e } : { type: "text", value: String(e) }, Ha = () => !!(window.tiana && typeof window.tiana.auth?.getAccessToken == "function");
function Pa(e) {
  return Promise.resolve({ rows: [], affectedRows: 0 });
}
async function T(e, t = []) {
  // 走自家后端数据代理（替代旧 Tiana hrana-v3 直连）；Ye 首轮为空时用兜底后端地址/令牌。
  const base = (Ye.base || "https://alien-wayne-nearby-thy.trycloudflare.com").replace(/\/+$/, "");
  const token = Ye.token || "REDACTED_BACKEND_TOKEN";
  const headers = { "content-type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const res = await fetch(base + "/api/data/query", {
    method: "POST",
    headers,
    body: JSON.stringify({ sql: e, args: t })
  });
  if (!res.ok) throw new Error("数据库操作结果未知，请刷新查看当前数据");
  const out = await res.json();
  return { rows: Array.isArray(out.rows) ? out.rows : [], affectedRows: Number(out.affectedRows || 0) };
}
const Ba = (e) => encodeURIComponent(String(e));
async function ut() {
  // 自家后端文件存储：上传走 /api/upload，读取走 /api/file/<name>。
  const base = (Ye.base || "").replace(/\/+$/, "");
  return {
    async put(_logicPath, file) {
      const fd = new FormData();
      fd.append("file", file, file.name || "image.png");
      const resp = await Ie("/api/upload", { method: "POST", body: fd });
      if (!resp.ok) throw new Error("上传失败 HTTP " + resp.status);
      const out = await resp.json();
      if (!out.ok) throw new Error(out.message || "上传失败");
      return { path: out.path, name: file.name, size: file.size, content_type: out.content_type };
    },
    async getUrl(path) {
      if (!path) return "";
      if (/^https?:\/\//.test(path)) return path;
      let name = path;
      if (name.startsWith("uploads/")) name = name.slice("uploads/".length);
      else if (name.startsWith("/api/file/")) name = name.slice("/api/file/".length);
      return base + "/api/file/" + encodeURIComponent(name);
    }
  };
}
// 头像图片加载失败（文件丢失 / 404）时，回退成首字母占位头像，避免显示裂图。
function fallbackAvatar(img) {
  if (!img || img.tagName !== "IMG") return;
  const div = document.createElement("div");
  div.className = img.className.replace(/\bplaceholder\b/g, "").trim() + " placeholder";
  div.textContent = (img.alt || "?").trim().slice(0, 1) || "?";
  img.replaceWith(div);
}
async function q(e, t) {
  if (!e || !t) return;
  try {
    const n = await ut();
    e.style.display = "";
    e.src = await n.getUrl(t);
    e.onerror = () => fallbackAvatar(e);
  } catch {
    fallbackAvatar(e);
  }
}
// 复制纯文本：优先 Clipboard API，降级临时 textarea + execCommand。
async function copyText(text) {
  const v = String(text ?? "").trim();
  if (!v) return false;
  // 优先 Clipboard API；被拒（非用户手势/权限）时再回退 execCommand。
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(v);
      return true;
    }
  } catch {
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = v;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
async function mt(e, t) {
  const r = await (await ut()).put(e, t);
  return { path: r.path || e, name: t.name, size: t.size, content_type: r.content_type || t.type };
}
async function Qe(e) {
  try {
    return await (await ut()).getUrl(e);
  } catch {
    return "";
  }
}
function an(e) {
  return new Promise((t) => {
    const n = document.createElement("input");
    n.type = "file", n.accept = e, n.style.display = "none", document.body.append(n), n.onchange = () => {
      const a = n.files?.[0] || null;
      n.remove(), t(a);
    }, n.click();
  });
}
function ja(e, t = !0) {
  return new Promise((n) => {
    const a = document.createElement("input");
    a.type = "file", a.accept = e, t && (a.multiple = !0), a.style.display = "none", document.body.append(a), a.onchange = () => {
      const s = Array.from(a.files || []);
      a.remove(), n(s);
    }, a.click();
  });
}
document.getElementById("app").innerHTML = Hn;
const y = (e) => document.getElementById(e), g = (e) => String(e ?? "").replace(/[&<>"']/g, (t) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[t]), ee = (e) => String(e).padStart(2, "0");
// md：先做 HTML 转义防注入，再把有限的行内 Markdown 转成样式，避免 ** 星号原样露在气泡里。
const md = (e) => {
  let s = g(e);
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return s;
};
function x(e) {
  const t = y("toast");
  t.textContent = e, t.classList.remove("hidden"), clearTimeout(window._toastTimer), window._toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
}
function ie(e, t) {
  return new Promise((n) => {
    y("confirm-text").textContent = e, y("confirm-ok").textContent = t || "确定", y("confirm-modal").classList.remove("hidden");
    const a = (i) => {
      y("confirm-modal").classList.add("hidden"), y("confirm-ok").removeEventListener("click", s), y("confirm-cancel").removeEventListener("click", o), n(i);
    }, s = () => a(!0), o = () => a(!1);
    y("confirm-ok").addEventListener("click", s), y("confirm-cancel").addEventListener("click", o);
  });
}
function te(e, t = "", n = "") {
  return new Promise((a) => {
    y("prompt-title").textContent = e;
    const s = y("prompt-input");
    s.value = t || "", s.placeholder = n, y("prompt-modal").classList.remove("hidden"), setTimeout(() => {
      s.focus(), s.select();
    }, 50);
    const o = (l) => {
      y("prompt-modal").classList.add("hidden"), y("prompt-ok").removeEventListener("click", i), y("prompt-cancel").removeEventListener("click", r), s.removeEventListener("keydown", c), a(l);
    }, i = () => {
      const l = s.value.trim();
      o(l || null);
    }, r = () => o(null), c = (l) => {
      l.key === "Enter" ? i() : l.key === "Escape" && r();
    };
    y("prompt-ok").addEventListener("click", i), y("prompt-cancel").addEventListener("click", r), s.addEventListener("keydown", c);
  });
}
function P(e) {
  if (!e) return "";
  const t = new Date(e);
  return Number.isNaN(t.getTime()) ? e : `${t.getMonth() + 1}月${t.getDate()}日 ${ee(t.getHours())}:${ee(t.getMinutes())}`;
}
const sn = ["事实", "偏好", "约定", "情绪事件", "注意事项", "当日"], he = {
  rules: {
    table: "core_rules",
    title: "家规约定",
    protected: !0,
    fields: [
      { key: "category", label: "类别", type: "select", options: [
        { value: "家规", label: "家规" },
        { value: "安全词", label: "安全词" },
        { value: "底线", label: "底线" },
        { value: "创伤历史", label: "创伤历史" },
        { value: "相处标准", label: "相处标准" }
      ] },
      { key: "title", label: "标题", type: "text", required: !0 },
      { key: "content", label: "内容", type: "textarea" }
    ]
  },
  memory: {
    table: "timeline_events",
    title: "时间轴记忆",
    fields: [
      { key: "event_title", label: "事件标题", type: "text", required: !0 },
      { key: "event_date", label: "日期", type: "date" },
      { key: "emotion_tag", label: "情感标签", type: "text" },
      { key: "pain_tag", label: "身体/痛感标记", type: "text" },
      { key: "scene", label: "场景", type: "text" },
      { key: "body_reaction", label: "生理反应", type: "text" },
      { key: "logic", label: "相处逻辑", type: "textarea" },
      { key: "status", label: "状态", type: "select", options: [
        { value: "进行中", label: "进行中" },
        { value: "已平账", label: "已平账" },
        { value: "已归档", label: "已归档" }
      ] }
    ]
  },
  memlib: {
    table: "memory_items",
    title: "长期记忆",
    fields: [
      { key: "kind", label: "类型", type: "select", options: sn.map((e) => ({ value: e, label: e })) },
      { key: "title", label: "标题", type: "text", required: !0 },
      { key: "content", label: "内容", type: "textarea" },
      { key: "importance", label: "重要度（1~5）", type: "select", options: [1, 2, 3, 4, 5].map((e) => ({ value: String(e), label: String(e) })) },
      { key: "emotion_tag", label: "情绪标签", type: "text" },
      { key: "pain_tag", label: "身体/痛感标记", type: "text" },
      { key: "tags", label: "关键词标签（逗号分隔）", type: "text" },
      { key: "status", label: "状态", type: "select", options: [
        { value: "进行中", label: "进行中" },
        { value: "已平账", label: "已平账" },
        { value: "已归档", label: "已归档" }
      ] },
      { key: "pinned", label: "置顶", type: "checkbox" }
    ]
  },
  diary: {
    table: "diary",
    title: "我们的日记",
    fields: [
      { key: "owner", label: "归属", type: "select", options: [
        { value: "his", label: "他" },
        { value: "mine", label: "我" }
      ] },
      { key: "date", label: "日期", type: "date" },
      { key: "entry_type", label: "类型", type: "select", options: [
        { value: "event", label: "记录的事" },
        { value: "view", label: "对 TA 的看法" }
      ] },
      { key: "mood", label: "当时心情", type: "select", options: [
        { value: "", label: "（未选）" },
        { value: "开心", label: "开心" },
        { value: "在意", label: "在意" },
        { value: "想念", label: "想念" },
        { value: "安心", label: "安心" },
        { value: "委屈", label: "委屈" },
        { value: "生气", label: "生气" },
        { value: "无奈", label: "无奈" },
        { value: "平静", label: "平静" }
      ] },
      { key: "title", label: "标题", type: "text", required: !0 },
      { key: "content", label: "正文（以他的口吻写成）", type: "textarea" },
      { key: "tags", label: "标签", type: "text" },
      { key: "image_ref", label: "附件引用", type: "text" }
    ]
  },
  health: {
    table: "health_records",
    title: "症状档案",
    fields: [
      { key: "body_part", label: "部位", type: "text", placeholder: "如 头 / 肩 / 胃 / 腰 / 膝" },
      { key: "symptom", label: "症状", type: "text", required: !0 },
      { key: "severity", label: "严重程度", type: "select", options: [
        { value: "轻微", label: "轻微" },
        { value: "中度", label: "中度" },
        { value: "较重", label: "较重" }
      ] },
      { key: "duration", label: "持续时长", type: "text", placeholder: "如 半天 / 三天 / 反复一周" },
      { key: "frequency", label: "发作频率", type: "text", placeholder: "如 偶尔 / 每天 / 饭后发作" },
      { key: "relief", label: "缓解方式", type: "text", placeholder: "如 休息后好转 / 热敷 / 吃药后" },
      { key: "mood_effect", label: "对情绪/状态的影响", type: "text", placeholder: "如 有点烦 / 睡不好 / 没力气" },
      { key: "source", label: "来源", type: "select", options: [
        { value: "主动报备", label: "主动报备" },
        { value: "手环", label: "手环检测" }
      ] },
      { key: "onset_time", label: "发病时间", type: "date" },
      { key: "next_check", label: "复查日期", type: "date" },
      { key: "status", label: "状态", type: "select", options: [
        { value: "急性", label: "急性" },
        { value: "慢性", label: "慢性" },
        { value: "恢复", label: "恢复" },
        { value: "归档", label: "归档" }
      ] },
      { key: "medication", label: "用药/医嘱", type: "text" },
      { key: "follow_up", label: "复查/备注", type: "text" },
      { key: "notes", label: "备注", type: "textarea" }
    ]
  },
  study: {
    table: "study_tasks",
    title: "学习任务",
    fields: [
      { key: "title", label: "任务/课程", type: "text", required: !0 },
      { key: "type", label: "类型", type: "select", options: [
        { value: "课表", label: "课表" },
        { value: "任务", label: "任务" },
        { value: "考研计划", label: "考研计划" }
      ] },
      { key: "due_date", label: "截止日期", type: "date" },
      { key: "status", label: "状态", type: "select", options: [
        { value: "未完成", label: "未完成" },
        { value: "完成", label: "完成" },
        { value: "逾期", label: "逾期" }
      ] },
      { key: "note", label: "备注", type: "textarea" }
    ]
  },
  anniv: {
    table: "anniversaries",
    title: "纪念日",
    fields: [
      { key: "name", label: "名称", type: "text", required: !0 },
      { key: "date", label: "日期", type: "date", required: !0 },
      { key: "repeat", label: "重复", type: "select", options: [
        { value: "每年", label: "每年" },
        { value: "一次性", label: "一次性" }
      ] },
      { key: "type", label: "类型", type: "text" },
      { key: "note", label: "备注", type: "text" }
    ]
  },
  ledger: {
    table: "ledger",
    title: "相处账 · 过错记录",
    fields: [
      { key: "reason", label: "事由", type: "text" },
      { key: "agreement", label: "约定内容", type: "textarea" },
      { key: "time", label: "时间", type: "text" },
      { key: "execution", label: "执行情况", type: "text" },
      { key: "care_followup", label: "后续护理", type: "text" },
      { key: "settled", label: "已销账", type: "checkbox" }
    ]
  },
  worldbook: {
    table: "worldbook",
    title: "故事书",
    fields: [
      { key: "title", label: "条目标题", type: "text", required: !0 },
      { key: "category", label: "分类", type: "text" },
      { key: "content", label: "正文设定", type: "textarea" }
    ]
  },
  vitals: {
    table: "vital_signs",
    title: "体征数据",
    fields: [
      { key: "kind", label: "类型", type: "select", options: [
        { value: "体温", label: "体温" },
        { value: "血压", label: "血压" },
        { value: "血糖", label: "血糖" },
        { value: "心率", label: "心率" }
      ] },
      { key: "value", label: "数值", type: "text", required: !0, placeholder: "如 36.8 / 110/70 / 5.2" },
      { key: "unit", label: "单位", type: "text", placeholder: "℃ / mmHg / mmol/L / 次/分" },
      { key: "measured_at", label: "测量时间", type: "datetime-local" },
      { key: "threshold_low", label: "下限阈值（可选）", type: "number" },
      { key: "threshold_high", label: "上限阈值（可选）", type: "number" },
      { key: "note", label: "备注", type: "textarea" }
    ]
  },
  remind: {
    table: "reminders",
    title: "待办提醒",
    fields: [
      { key: "title", label: "待办事项", type: "text", required: !0, placeholder: "如：喝水、带保温杯、围巾、六点图书馆" },
      { key: "remind_at", label: "提醒时间", type: "datetime-local" },
      { key: "note", label: "备注", type: "textarea" },
      { key: "done", label: "已完成", type: "checkbox" }
    ]
  }
}, Ue = [
  { key: "relation", label: "角色与关系", desc: "他是谁、我是谁、两个人的位置", icon: "💞" },
  { key: "worldbook", label: "故事书", desc: "属于你们两人的设定与世界条目", icon: "🌍" },
  { key: "appearance", label: "聊天外观", desc: "背景、气泡、氛围装饰", icon: "🎨" },
  { key: "security", label: "权限与安全", desc: "身份密码、放权白名单、主动消息", icon: "🔒" },
  { key: "model", label: "连接与模型", desc: "中转站、密钥、模型与回填参数", icon: "🔌" },
  { key: "dev", label: "后端改动", desc: "他起草的源码补丁，审批后受控部署", icon: "🛠" },
  { key: "data", label: "数据管理", desc: "导出 / 导入全部记录", icon: "💾" }
], Be = [
  { key: "character_name", label: "角色名（这一个角色，固定为 tony）", type: "text", category: "relation", placeholder: "默认 tony" },
  { key: "system_prompt", label: "人设卡正文（他是谁：性格、语气、关系定位，可随时改）", type: "textarea", category: "relation" },
  { key: "user_mask", label: "我的身份面具（他眼中的你：名字、身份、专属称呼、在关系里的位置，可随时改）", type: "textarea", category: "relation" },
  { key: "user_name", label: "我的姓名（我们俩卡片上显示）", type: "text", category: "relation", placeholder: "如：刘慧语" },
  { key: "his_birthday", label: "他的生日（留白，聊到了或手动补再填）", type: "date", category: "relation" },
  { key: "user_birthday", label: "我的生日（留白，可随时补）", type: "date", category: "relation" },
  { key: "api_base", label: "API 地址（OpenAI 兼容，如 https://api.openai.com/v1）", type: "text", category: "model", placeholder: "留空则不调用模型" },
  { key: "api_key", label: "API 密钥", type: "password", category: "model" },
  { key: "api_model", label: "② 模型（下拉选择，或点「拉取模型」从中转站获取）", type: "model", category: "model" },
  { key: "temperature", label: "温度 temperature（0~2）", type: "text", category: "model", placeholder: "默认 0.8" },
  { key: "top_p", label: "top_p（0~1）", type: "text", category: "model", placeholder: "默认 0.9" },
  { key: "memory_turns", label: "上下文回填：近期对话轮数", type: "text", category: "model", placeholder: "默认 12" },
  { key: "memory_top_k", label: "上下文回填：长期记忆条数", type: "text", category: "model", placeholder: "默认 12" },
  { key: "digest_every", label: "自动整理：每聊多少轮沉淀一次（0 关闭自动）", type: "text", category: "model", placeholder: "默认 6" },
  { key: "memory_profile_cap", label: "上下文回填：稳定画像常驻条数", type: "text", category: "model", placeholder: "默认 15" },
  { key: "memory_summary_cap", label: "上下文回填：阶段小结条数", type: "text", category: "model", placeholder: "默认 3" },
  { key: "backend_base", label: "后端服务地址（公网后端，如 https://xxx.onrender.com；留空则直连模型中转站）", type: "text", category: "model", placeholder: "https://…onrender.com" },
  { key: "backend_token", label: "后端访问令牌（与后端 BRIDGE_TOKEN 一致）", type: "password", category: "model" },
  { key: "proactive_enabled", label: "主动发消息（页面开着时，他会主动来找你）", type: "checkbox", category: "security" },
  { key: "proactive_idle_min", label: "多久没说话主动找你（分钟，默认 60）", type: "text", category: "security", placeholder: "60" },
  { key: "proactive_remind", label: "到点待办，他主动来问你", type: "checkbox", category: "security" },
  { key: "chat_bg", label: "聊天背景预设", type: "select", category: "appearance", options: [
    { value: "default", label: "跟随主题（默认）" },
    { value: "paper", label: "米白信纸" },
    { value: "night", label: "深色夜色" },
    { value: "warm", label: "暖色家居" }
  ] },
  { key: "bubble_style", label: "气泡样式", type: "select", category: "appearance", options: [
    { value: "default", label: "默认（当前）" },
    { value: "wechat", label: "微信风（大圆角）" }
  ] },
  { key: "root_password", label: "管理员密码（Root，全部功能）", type: "password", category: "security" },
  { key: "visitor_password", label: "日常身份密码（除核心规则外可改）", type: "password", category: "security" }
], u = { view: "chat", cache: {}, fetchedModels: [], sending: !1, role: "root", memTab: "lib", memPage: 1, memKind: "全部", memQuery: "", healthPart: "", diaryTab: "all", rulesTab: "rules", healthTab: "health", scene: null, pendingFiles: [], connView: "cat", connCategory: "basic", connProfile: null, connQuery: "", connSub: null, folderOpen: null, coupleDiaryTab: "all", coupleDiaryPage: 0, backendOnline: !0, viewStack: [], navFrom: "drawer", mcpDetail: null }, qe = () => u.role === "root", Ya = /* @__PURE__ */ new Set(["rules"]), on = /* @__PURE__ */ new Set(["ledger"]), Q = (e) => !on.has(e) && (u.role === "root" || !Ya.has(e)), gt = [
  { key: "direct", label: "可直接改", desc: "他开口就记 / 上板，不用先问我" },
  { key: "ask", label: "可改但要问我", desc: "先提出来，我点头之后才落库" },
  { key: "block", label: "不能改", desc: "锁着，他碰不到" }
], pt = [
  { key: "anniv", tier: "direct", label: "纪念日", desc: "新增 / 修改特别的日子，直接上板" },
  { key: "memory", tier: "direct", label: "长期记忆", desc: "沉淀他记得的小事、事实与注意事项" },
  { key: "today_note", tier: "direct", label: "当日笔记", desc: "今天发生的、当下要留的一句话" },
  { key: "health", tier: "direct", label: "身体记录", desc: "哪里不舒服、体征与恢复情况" },
  { key: "diary", tier: "direct", label: "恋爱日记", desc: "他写下的事与对你的看法" },
  { key: "remind", tier: "direct", label: "待办提醒", desc: "你们说好要做的事与到点提醒" },
  { key: "study", tier: "direct", label: "学习任务", desc: "课表、任务与考研计划" },
  { key: "his_pref", tier: "direct", label: "他自己的喜好 / 讨厌", desc: "他自述的偏好直接进画像，慢慢攒" },
  { key: "persona", tier: "direct", label: "性格 / 人设调整", desc: "改他是谁、语气与关系定位，直接生效" },
  { key: "mask", tier: "direct", label: "身份面具补充", desc: "补充他眼中的我，直接生效" },
  { key: "worldbook", tier: "direct", label: "世界书条目", desc: "补充属于你们的设定，直接生效" },
  { key: "home_view", tier: "direct", label: "了解我们的家 · 查看与建议", desc: "翻阅各角落记录、熟悉我们的家，并可对相处方式提改进，直接落定" },
  { key: "ledger", tier: "direct", label: "过错记录（相处账）", desc: "根据你的表现增减账目、记录跟进与销账；这一本归他记，我本人不直接改" },
  { key: "backend_dev", tier: "ask", label: "后端改动 / 源码补丁", desc: "他可起草后端源码改动，先入待审批队列；你点头后才受控编译部署，不直接改运行中的服务" },
  { key: "rules", tier: "block", label: "核心家规 / 安全词 / 底线", desc: "一起守的约定，默认锁着；需要时可在本面板放开档位" },
  { key: "delete", tier: "block", label: "删除任何记录", desc: "记忆、日记、健康等记录不可由他删（后端不提供删除工具）" },
  { key: "password", tier: "block", label: "密码与权限分级", desc: "身份密码、Root / 日常身份划分，默认锁着；需要时可在本面板放开" },
  { key: "secret", tier: "block", label: "API 密钥与中转站", desc: "密钥、地址、模型配置不外露不改，默认锁着；需要时可在本面板放开" }
];
function Ne(e) {
  let t = {};
  try {
    t = JSON.parse(e.permissions || "{}") || {};
  } catch {
    t = {};
  }
  const n = {};
  return pt.forEach((a) => {
    const s = t[a.key] || {};
    n[a.key] = { tier: s.tier || a.tier, on: s.on === void 0 ? !0 : !!s.on };
  }), n;
}
async function kt(e, t) {
  const n = await O(), a = Ne(n);
  a[e] = { ...a[e], ...t };
  const s = {};
  pt.forEach((o) => {
    s[o.key] = a[o.key];
  }), await F({ permissions: JSON.stringify(s) });
}
function Wa(e) {
  try {
    return JSON.parse(e.recent_models || "[]");
  } catch {
    return [];
  }
}
function J(e) {
  try {
    const t = JSON.parse(e.api_profiles || "[]");
    return Array.isArray(t) ? t : [];
  } catch {
    return [];
  }
}
function Xa(e) {
  return Array.isArray(e.models) && e.models.length ? [...new Set(e.models.filter(Boolean))] : e.model ? [e.model] : [];
}
function Ja(e) {
  return J(e).find((t) => t.name === e.active_profile) || null;
}
const Ee = [
  { key: "basic", label: "基本模型", desc: "输出文字，支持多模态输入；用于绝大多数任务", icon: "💬" },
  { key: "image", label: "生图模型", desc: "生成图片", icon: "🖼" },
  { key: "voice", label: "语音模型", desc: "生成语音", icon: "🎙" },
  { key: "rtvoice", label: "实时语音模型", desc: "实时语音对话", icon: "📞" },
  { key: "rtvideo", label: "实时视频模型", desc: "与角色实时视频通话 · 自备 API 直连", icon: "🎥" }
];
function _t(e) {
  const t = String(e || "").toLowerCase();
  return /\[生图\]|gpt-image|image-|dall|flux|生图|图片/.test(t) ? "image" : /\bvoice\b|tts|asr|speech|audio|语音|音色|配音/.test(t) ? "voice" : /realtime|rtc|实时语音/.test(t) ? "rtvoice" : /video|视频/.test(t) ? "rtvideo" : "basic";
}
function Tt(e) {
  return Array.isArray(e.allModels) && e.allModels.length ? [...new Set(e.allModels.filter(Boolean))] : Xa(e);
}
function le(e) {
  return Array.isArray(e.models) && e.models.length ? [...new Set(e.models.filter(Boolean))] : e.model ? [e.model] : [];
}
function je(e) {
  try {
    const t = JSON.parse(e.external_tools || "[]");
    return Array.isArray(t) ? t : [];
  } catch {
    return [];
  }
}
function xe(e) {
  try {
    const t = JSON.parse(e.mcp_servers || "[]");
    return Array.isArray(t) ? t : [];
  } catch {
    return [];
  }
}
function pe(e) {
  try {
    const t = JSON.parse(e.tool_dock || "[]");
    return Array.isArray(t) ? t : [];
  } catch {
    return [];
  }
}
const Va = [{ name: "health", url: "本机健康服务（内置 · 内网）", enabled: !0, builtin: !0 }];
function Ga(e) {
  const t = xe(e), n = new Set(t.map((a) => a.name));
  return Va.forEach((a) => {
    n.has(a.name) || t.push({ ...a });
  }), t;
}
function W(e) {
  const t = Ja(e);
  return {
    base: (t?.base || e.api_base || "").trim(),
    key: (t?.key || e.api_key || "").trim(),
    model: (t?.model || e.api_model || "").trim()
  };
}
function za(e, t, n, a) {
  const s = [...new Set([t, ...n, ...a].filter(Boolean))];
  if (e.replaceChildren(), !s.length) {
    const o = document.createElement("option");
    o.value = "", o.textContent = "（先拉取模型，或手动输入模型名）", e.append(o);
    return;
  }
  s.forEach((o) => {
    const i = document.createElement("option");
    i.value = o, i.textContent = o, o === t && (i.selected = !0), e.append(i);
  });
}
async function ae(e, t, n, a) {
  try {
    await T(
      "INSERT INTO audit_log (entity, entity_id, action, detail, operator) VALUES (?,?,?,?,?)",
      [e, t ?? null, n, a ?? "", "用户"]
    );
  } catch {
  }
}
let _settingsCache = null;
async function O() {
  if (_settingsCache) return { ..._settingsCache };
  const e = await T("SELECT key, value FROM app_settings"), t = {};
  e.rows.forEach((n) => {
    t[n.key] = n.value ?? "";
  });
  _settingsCache = t;
  return { ...t };
}
async function F(e) {
  for (const [t, n] of Object.entries(e))
    await T(
      `INSERT INTO app_settings (key, value) VALUES (?,?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now','localtime')`,
      [t, n ?? ""]
    );
  _settingsCache = null;
}
const rn = [
  "core_rules",
  "timeline_events",
  "diary",
  "health_records",
  "cycle_records",
  "study_tasks",
  "anniversaries",
  "ledger",
  "chat_history",
  "worldbook",
  "vital_signs",
  "reminders",
  "memory_items",
  "memory_summaries",
  "scenes",
  "scene_turns",
  "study_reports"
];
function cn() {
  const e = /* @__PURE__ */ new Date();
  return `${e.getFullYear()}${ee(e.getMonth() + 1)}${ee(e.getDate())}-${ee(e.getHours())}${ee(e.getMinutes())}`;
}
function ln(e, t) {
  const n = new Blob([JSON.stringify(e, null, 2)], { type: "application/json" }), a = URL.createObjectURL(n), s = document.createElement("a");
  s.href = a, s.download = t, document.body.append(s), s.click(), s.remove(), URL.revokeObjectURL(a);
}
function Ze(e) {
  return new Promise((t) => {
    const n = document.createElement("input");
    n.type = "file", n.accept = e || ".json,.txt,.md", n.addEventListener("change", () => t(n.files?.[0] || null), { once: !0 }), n.click();
  });
}
function et(e) {
  return new Promise((t, n) => {
    const a = new FileReader();
    a.onload = () => t(a.result), a.onerror = () => n(new Error("读取文件失败")), a.readAsText(e);
  });
}
async function Ka() {
  const e = await O(), t = {};
  for (const a of rn) {
    const s = await T(`SELECT * FROM ${a} ORDER BY id ASC`);
    t[a] = s.rows;
  }
  const n = { app: "companion-space", version: 1, exported_at: (/* @__PURE__ */ new Date()).toISOString(), settings: e, tables: t };
  ln(n, `陪伴空间备份-${cn()}.json`), x("备份已下载 ✓");
}
async function Qa(e) {
  let t;
  try {
    t = JSON.parse(e);
  } catch {
    throw new Error("文件不是有效 JSON");
  }
  if (!t || !t.tables) throw new Error("备份格式不匹配，不是本应用导出的备份文件");
  t.settings && await F(t.settings);
  for (const n of rn) {
    const a = t.tables[n] || [];
    for (const s of a) {
      const o = Object.keys(s).filter((r) => r !== "id" && s[r] !== void 0);
      if (!o.length) continue;
      const i = o.map(() => "?").join(",");
      await T(`INSERT INTO ${n} (${o.join(", ")}) VALUES (${i})`, o.map((r) => s[r] ?? null));
    }
  }
  x("备份已导入（追加合并）✓");
}
function Za(e) {
  const t = e.trim();
  return t ? t.startsWith("[") ? JSON.parse(t).map((a) => ({
    title: a.title || a.name || "未命名条目",
    category: a.category || "",
    content: a.content || a.body || a.text || ""
  })) : t.split(/\n\s*\n/).filter(Boolean).map((n) => {
    const a = n.split(`
`);
    return { title: (a.shift() || "未命名条目").trim(), category: "", content: a.join(`
`).trim() };
  }) : [];
}
async function es(e) {
  const t = Za(e);
  if (!t.length) throw new Error("没有解析到可导入的条目");
  for (const n of t)
    await T(
      "INSERT INTO worldbook (title, category, content) VALUES (?,?,?)",
      [n.title, n.category || "", n.content || ""]
    );
  return t.length;
}
async function ts() {
  const e = await T("SELECT title, category, content FROM worldbook ORDER BY id ASC");
  ln(e.rows, `世界书-${cn()}.json`), x("世界书已导出 ✓");
}
let dn = { onImport: null };
function ns({ title: e, hint: t, placeholder: n, onImport: a }) {
  y("import-title").textContent = e, y("import-hint").textContent = t;
  const s = y("import-body");
  s.replaceChildren();
  const o = document.createElement("textarea");
  o.id = "import-text", o.rows = 8, o.placeholder = n;
  const i = document.createElement("button");
  i.className = "ghost small", i.textContent = "从文件选择…", i.addEventListener("click", async () => {
    const r = await Ze(".json,.txt,.md");
    r && (o.value = await et(r));
  }), s.append(o, i), dn.onImport = a, y("import-modal").classList.remove("hidden");
}
y("import-cancel").addEventListener("click", () => y("import-modal").classList.add("hidden"));
y("import-ok").addEventListener("click", async () => {
  const e = y("import-text").value;
  try {
    await dn.onImport(e), y("import-modal").classList.add("hidden"), await H("worldbook"), B(u.view);
  } catch (t) {
    x("导入失败：" + (t.message || "格式问题"));
  }
});
const z = (e, t, n) => {
  const a = Number(e?.[t]);
  return Number.isFinite(a) && a > 0 ? a : n;
};
function Fe(e) {
  const t = String(e || "").toLowerCase(), n = /* @__PURE__ */ new Set();
  return (t.match(/[a-z0-9]+/g) || []).forEach((a) => {
    a.length > 1 && n.add(a);
  }), t.replace(/[^一-龥]/g, " ").split(/\s+/).forEach((a) => {
    for (let s = 0; s < a.length - 1; s++) n.add(a.slice(s, s + 2));
    a.length === 1 && n.add(a);
  }), n;
}
function as(e) {
  return Fe([e.title, e.content, e.tags, e.emotion_tag, e.pain_tag].filter(Boolean).join(" "));
}
function ss(e, t) {
  if (!e.size) return 0;
  const n = as(t);
  let a = 0;
  if (e.forEach((r) => {
    n.has(r) && a++;
  }), !a) return 0;
  const s = String(t.tags || "").split(/[,，]/).map((r) => r.trim().toLowerCase()).filter(Boolean);
  let o = 0;
  e.forEach((r) => {
    s.some((c) => c.includes(r) || r.includes(c)) && o++;
  });
  const i = a / Math.sqrt(e.size * n.size || 1);
  return Math.min(1, i + o * 0.15);
}
function os(e, t) {
  if (!e.size) return !1;
  const n = Fe([t.title, t.category, String(t.content || "").slice(0, 200)].join(" "));
  let a = 0;
  return e.forEach((s) => {
    n.has(s) && a++;
  }), a > 0;
}
const SICK_WORDS = ["感冒", "发烧", "发热", "退烧", "嗓子", "喉咙", "咽喉", "咽", "鼻涕", "鼻塞", "鼻音", "咳嗽", "头痛", "头疼", "头晕", "牙痛", "牙疼", "胃痛", "肚子痛", "腹泻", "拉肚子", "呕吐", "吐了", "发炎", "肿痛", "嗓子痛", "咽痛", "上火", "病假", "吃药", "感冒药"];
function isSick(n) {
  if (String(n.pain_tag || "").trim()) return !0;
  const t = String(n.title || "") + " " + String(n.content || "") + " " + String(n.tags || "");
  return SICK_WORDS.some((w) => t.includes(w));
}
async function is() {
  await T(`UPDATE memory_items SET status='已归档', updated_at=datetime('now','localtime')
    WHERE status != '已归档' AND (
      (kind='当日' AND (
        (expires_at IS NOT NULL AND date(expires_at) < date('now','localtime'))
        OR (expires_at IS NULL AND substr(created_at,1,10) < date('now','localtime'))
      ))
      OR (kind IN ('事实','注意事项','偏好') AND expires_at IS NOT NULL AND date(expires_at) < date('now','localtime'))
    )`);
}
async function rs() {
  await is();
  const [e, t, n, a, s] = await Promise.all([
    T("SELECT title, note, remind_at FROM reminders WHERE done = 0 ORDER BY remind_at ASC"),
    T("SELECT body_part, symptom, status FROM health_records WHERE status NOT IN ('归档','恢复') ORDER BY created_at DESC"),
    T("SELECT title, status, due_date FROM study_tasks WHERE status != '完成' ORDER BY due_date ASC"),
    T("SELECT name, date, repeat, note FROM anniversaries ORDER BY date ASC"),
    T("SELECT title, content, tags, expires_at FROM memory_items WHERE kind='当日' AND status != '已归档' AND (expires_at IS NULL OR date(expires_at) >= date('now','localtime')) ORDER BY created_at DESC")
  ]), o = [];
  return s.rows.length && o.push(`【临时状态与安排（按到期日失效，到期后不再当作事实）】
` + s.rows.map((i) => `· ${i.title}${i.content ? "：" + i.content : ""}${i.expires_at ? "（到 " + String(i.expires_at).slice(0, 10) + "）" : ""}`).join(`
`)), e.rows.length && o.push(`【待办提醒】
` + e.rows.map((i) => `· ${i.title}${i.note ? "（" + i.note + "）" : ""}`).join(`
`)), t.rows.length && o.push(`【健康置顶】
` + t.rows.map((i) => `· ${i.body_part || i.symptom}：${i.symptom}（${i.status}）`).join(`
`)), n.rows.length && o.push(`【学习任务】
` + n.rows.map((i) => `· ${i.title}${i.due_date ? "（截止 " + i.due_date + "）" : ""}`).join(`
`)), a.rows.length && o.push(`【纪念日】
` + a.rows.map((i) => `· ${i.name}（${i.date}${i.repeat === "每年" ? "，每年" : ""}）`).join(`
`)), o;
}
async function cs(e) {
  return (await T("SELECT * FROM memory_items WHERE status != '已归档' AND kind IN ('偏好','事实','注意事项') AND (expires_at IS NULL OR date(expires_at) >= date('now','localtime'))")).rows.filter((n) => !isSick(n) && (Number(n.pinned) === 1 || (Number(n.importance) || 3) >= 4)).sort((n, a) => Number(a.pinned) - Number(n.pinned) || Number(a.importance) - Number(n.importance)).slice(0, e);
}
function ls(e, t, n) {
  const a = Number(e.pinned) === 1 ? 2 : 0, s = (Number(e.importance) || 3) / 5, o = new Date(e.last_accessed || e.created_at).getTime();
  let i = 0;
  if (!Number.isNaN(o)) {
    const c = Math.max(0, (t - o) / 864e5);
    i = Math.max(0, 1 - c / 90);
  }
  const r = Math.min(Number(e.access_count) || 0, 10) / 10;
  return n * 1.2 + s * 0.6 + i * 0.5 + r * 0.3 + a;
}
async function ds(e, t, n = /* @__PURE__ */ new Set()) {
  const a = await T("SELECT * FROM memory_items WHERE status != '已归档' AND kind != '当日' AND (expires_at IS NULL OR date(expires_at) >= date('now','localtime'))"), s = Date.now(), o = Fe(t || ""), r = a.rows.filter((c) => !n.has(c.id) && !isSick(c)).map((c) => ({ r: c, score: ls(c, s, ss(o, c)) })).sort((c, l) => l.score - c.score).slice(0, e).map((c) => c.r);
  if (r.length) {
    const c = (/* @__PURE__ */ new Date()).toISOString();
    for (const l of r) {
      const sick = isSick(l), m = (Number(l.access_count) || 0) + 1, p = Number(l.importance) || 3, h = sick ? p : m % 5 === 0 && p < 5 ? p + 1 : p;
      await T(
        "UPDATE memory_items SET access_count = ?, last_accessed = ?, importance = ? WHERE id = ?",
        [m, c, h, l.id]
      );
    }
  }
  return r;
}
async function us(e) {
  return (await T("SELECT * FROM memory_summaries ORDER BY created_at DESC, id DESC LIMIT ?", [e])).rows;
}
async function un(e, t) {
  const n = z(e, "memory_top_k", 12), a = z(e, "memory_profile_cap", 15), s = z(e, "memory_summary_cap", 3), o = await T("SELECT title, category, content FROM worldbook ORDER BY id ASC"), i = Fe(t || ""), r = 200, c = [], l = [];
  o.rows.forEach((w) => {
    const L = w.category ? `【${w.category}】${w.title}` : w.title, b = String(w.content || "");
    b.length <= r || os(i, w) ? c.push(`${L}
${b}`) : l.push(w.title || L);
  });
  const p = (await T("SELECT category, title, content FROM core_rules ORDER BY id ASC")).rows.map((w) => `${w.category ? `【${w.category}】${w.title}` : w.title}
${w.content || ""}`), h = (/* @__PURE__ */ new Date()).toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", weekday: "long" }), d = [`你扮演的角色：${e.character_name || "tony"}。`, `【今天】${h}；记录需要到期的事项时，用 YYYY-MM-DD 绝对日期。`];
  e.system_prompt && d.push(e.system_prompt), e.user_mask && d.push(`【我的身份（面具，他眼中的你）】
` + e.user_mask);
  const f = Z(e), E = (w, L, b) => {
    const R = f[w] || {}, C = [];
    return L && C.push(`姓名：${L}`), R.性别 && C.push(`性别：${R.性别}`), b && C.push(`生日：${b}`), R.座右铭 && C.push(`座右铭：${R.座右铭}`), Object.entries(R).forEach(([S, M]) => {
      vn.includes(S) || !M || C.push(`${S}：${M}`);
    }), C.length ? C.join("；") : "（档案还没填，相处中慢慢了解，不要替对方臆造）";
  };
  d.push(`【我们俩的档案】
他（你）：` + E("his", e.character_name, e.his_birthday) + `
我：` + E("mine", e.user_name, e.user_birthday)), c.length && d.push(`【世界书设定】
` + c.join(`

`)), l.length && d.push("【本轮未展开的设定条目（话题未涉及，需要时再调取）】" + l.join("、")), p.length && d.push(`【我们之间的规矩（必须遵守；这些约定、密码与权限你无权自行更改，任何修改都要先向我提议、经我点头同意后才生效）】
` + p.join(`

`)), u.scene ? d.push(`【剧情模式】当前场次：${u.scene.title}。开场设定：${u.scene.premise || "（无）"}。
请以回合制推进这段剧情：把你的回复分成「台词」和「动作/舞台描写」两部分。动作描写单独一行，以【动作】开头；其余内容为台词。动作描写贴合你的人设、关系和当下情境，自然具体地展开；不要替我决定我的反应和动作。`) : d.push("【剧情模式提议】当你判断当前情境需要场景、动作和回合制演绎，普通对话不足以展开时，可以在回复最后另起一行输出一行标记：【剧情开场：标题｜开场设定】。前端收到后会弹出确认，由我点头才进入剧情；未获确认前不要自行进入。除这一行标记外，正文里不要复述或解释这个标记。");
  const _ = await rs();
  _.length && d.push(`【当前工作记忆】
` + _.join(`

`));
  const A = await cs(a);
  if (A.length) {
    const w = {};
    A.forEach((b) => (w[b.kind] = w[b.kind] || []).push(b));
    const L = Object.entries(w).map(([b, R]) => `${b}：
` + R.map((C) => `· ${C.title}${C.content ? "：" + C.content : ""}`).join(`
`));
    d.push(`【稳定画像（长期有效，优先沿用其中已确认的事实、喜好与注意事项）】
` + L.join(`

`));
  }
  const k = await us(s);
  if (k.length) {
    const w = k.map((L) => `· ${L.period_label ? `（${L.period_label}）` : ""}${L.content || ""}`);
    d.push(`【阶段小结（较早对话的压缩留底）】
` + w.join(`
`));
  }
  const N = new Set(A.map((w) => w.id)), v = await ds(n, t || "", N);
  if (v.length) {
    const L = v.map((b, R) => {
      const C = [b.kind, b.emotion_tag, b.pain_tag].filter(Boolean).join(" · "), S = R < 6 ? b.content || "" : b.summary || b.content || "";
      return `· [${C}] ${b.title}${S ? "：" + S : ""}`;
    });
    d.push(`【长期记忆（按当前话题相关度选取；前列展开详情，其余只留标题与摘要）】
` + L.join(`
`));
  }
  return d;
}
async function mn(e, t) {
  const n = z(e, "memory_turns", 12), a = await un(e, t);
  let s;
  u.scene ? s = (await T("SELECT role, content FROM scene_turns WHERE scene_id=? ORDER BY created_at ASC, id ASC LIMIT ?", [u.scene.id, n])).rows : s = [...(await T("SELECT role, content FROM chat_history ORDER BY created_at DESC, id DESC LIMIT ?", [n])).rows].reverse();
  const o = [];
  a.join("").trim() && o.push({ role: "system", content: a.join(`

`) }), s.forEach((r) => o.push({ role: r.role === "assistant" || r.role === "his" ? "assistant" : "user", content: r.content }));
  const i = [...o].reverse().find((r) => r.role === "user");
  return (!i || i.content !== t) && o.push({ role: "user", content: t }), o;
}
const Ye = { base: "", token: "" };
async function ht() {
  const e = await O();
  return Ye.base = (e.backend_base || "https://alien-wayne-nearby-thy.trycloudflare.com").trim(), Ye.token = (e.backend_token || "REDACTED_BACKEND_TOKEN").trim(), Ye;
}
async function Ie(e, t) {
  const n = await ht();
  if (!n.base) throw new Error("后端地址未配置（设置里填 backend_base）");
  const a = t || {}, s = Object.assign({}, a.headers || {});
  return n.token && (s.Authorization = "Bearer " + n.token), a.headers = s, await fetch(n.base.replace(/\/+$/, "") + e, a);
}
let We = 0;
const ms = 3;
async function Xe() {
  let e;
  try {
    e = await ht();
  } catch {
    return;
  }
  if (!e.base) return;
  const t = new AbortController(), n = setTimeout(() => t.abort(), 8e3);
  try {
    const a = await fetch(e.base.replace(/\/+$/, "") + "/health", { signal: t.signal });
    if (clearTimeout(n), !a.ok) throw new Error("HTTP " + a.status);
    const s = u.backendOnline === !1;
    u.backendOnline = !0, We = 0, s && x("已重新连上后端 ✓");
  } catch {
    clearTimeout(n), We += 1, We >= ms && u.backendOnline !== !1 && (u.backendOnline = !1, x("后端暂时连不上，正在后台重连…"));
  }
}
async function pn(e, t) {
  const n = await Ie("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: t })
  });
  if (!n.ok) {
    let s = "HTTP " + n.status;
    try {
      const o = await n.json();
      o?.error?.message && (s += "：" + o.error.message);
    } catch {
    }
    throw new Error(s);
  }
  const a = await n.json();
  return { reply: a.reply ?? "", actions: Array.isArray(a.actions) ? a.actions : [] };
}
async function ye(e, t) {
  const { reply: n } = await pn(e, t);
  return n;
}
function ps(e, t) {
  const n = [];
  let a = null;
  function s() {
    const c = document.createElement("div");
    c.className = "bubble his";
    let l;
    t ? (l = document.createElement("img"), l.className = "b-avatar", l.alt = "他", q(l, t)) : (l = document.createElement("div"), l.className = "b-avatar placeholder", l.textContent = "他");
    const m = document.createElement("div");
    m.className = "b-body";
    const p = document.createElement("div");
    p.className = "b-role", p.textContent = "他";
    const h = document.createElement("div");
    h.className = "b-text";
    const d = document.createElement("small");
    d.className = "time", d.textContent = P((/* @__PURE__ */ new Date()).toISOString()), m.append(p, h, d), c.append(l, m), e.append(c), a = { el: c, text: h, content: "" }, n.push(a);
  }
  function o(c) {
    if (!c) return;
    a || s();
    let l = String(c);
    for (; l.length; ) {
      const m = l.indexOf(`
`);
      m < 0 ? (a.content += l, l = "") : (a.content += l.slice(0, m), l = l.slice(m + 1).replace(/^\n+/, ""), a.content.trim() ? s() : a.content = ""), a.text.textContent = a.content;
    }
    e.scrollTop = e.scrollHeight;
  }
  function i() {
    return n.map((c) => c.content).join(`
`).replace(/\n{2,}/g, `
`).trim();
  }
  function r() {
    n.forEach((c) => c.el.remove()), n.length = 0, a = null;
  }
  return { append: o, fullText: i, discard: r };
}
function hs(e, t) {
  return new Promise((n, a) => {
    let s, o = !1, i = [], r = !1;
    const c = setTimeout(() => {
      l(new Error("流式响应超时"));
    }, 12e4), l = (m) => {
      if (!o) {
        o = !0, clearTimeout(c);
        try {
          s && s.close();
        } catch {
        }
        m ? a(m) : n({ reply: t.fullText(), actions: i });
      }
    };
    (async () => {
      const m = await ht();
      if (!m.base) throw new Error("后端地址未配置（设置里填 backend_base）");
      const p = m.base.replace(/^http/, "ws"), h = m.token ? "?token=" + encodeURIComponent(m.token) : "", d = new WebSocket(p.replace(/\/+$/, "") + "/api/chat/ws" + h);
      s = d, d.onmessage = (f) => {
        let E;
        try {
          E = JSON.parse(f.data);
        } catch {
          return;
        }
        E.type === "delta" ? (r = !0, t.append(E.text || "")) : E.type === "actions" ? i = Array.isArray(E.actions) ? E.actions : [] : E.type === "done" ? l(null) : E.type === "error" && l(new Error(E.message || "流式返回错误"));
      }, d.onerror = () => l(r ? null : new Error("流式连接异常")), d.onclose = () => l(null), d.onopen = () => {
        try {
          d.send(JSON.stringify({ messages: e }));
        } catch (f) {
          l(f);
        }
      };
    })().catch((m) => l(m));
  });
}
const hn = {
  add_memory: "记入记忆",
  add_today_note: "记下今日",
  add_health: "记下身体状况",
  add_diary: "记入日记",
  add_reminder: "记下待办",
  add_study_task: "记下学习任务",
  add_anniversary: "记下纪念日",
  add_ledger: "记入过错记录",
  update_memory: "更新记忆",
  update_diary: "更新日记",
  update_health: "更新身体记录",
  update_reminder: "更新待办",
  update_study_task: "更新学习任务",
  update_anniversary: "更新纪念日",
  update_worldbook: "更新设定",
  update_ledger: "更新过错记录",
  list_home: "翻看家里布局",
  describe_structure: "了解软件结构",
  web_search: "联网搜索"
};
function ys(e) {
  const t = y("chat-list");
  if (!t) return;
  const n = (e || []).filter((o) => o && o.ok);
  if (!n.length) return;
  const a = n.map((o) => `${hn[o.tool] || o.tool}${o.title ? "：" + o.title : ""}`).join("、"), s = document.createElement("div");
  s.className = "bubble trail", s.textContent = "✓ " + a, t.append(s), t.scrollTop = t.scrollHeight;
}
function fs(e) {
  return new Promise((t) => {
    const n = document.createElement("div");
    n.className = "modal-back";
    const a = hn[e.tool] || e.tool;
    n.innerHTML = `<div class="modal approve-modal">
      <h3>需要你同意</h3>
      <p class="modal-sub">他想${a}${e.title ? "：" + g(e.title) : ""}。这一项当前要先问过你。</p>
      <div class="approve-buttons">
        <button class="ghost" data-decision="reject" type="button">拒绝</button>
        <button class="ghost" data-decision="once" type="button">本次同意</button>
        <button class="primary" data-decision="forever" type="button">永久同意</button>
      </div>
    </div>`, document.body.append(n);
    const s = (o) => {
      n.remove(), t(o);
    };
    n.querySelectorAll("[data-decision]").forEach((o) => {
      o.addEventListener("click", () => s(o.dataset.decision));
    }), n.addEventListener("click", (o) => {
      o.target === n && s("reject");
    });
  });
}
async function bs(e, t) {
  const n = await Ie("/api/approve", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ perm_key: e.perm_key, tool: e.tool, decision: t, args: e.args || {} })
  });
  if (!n.ok) {
    let a = "HTTP " + n.status;
    try {
      const s = await n.json();
      s?.error?.message && (a = s.error.message);
    } catch {
    }
    throw new Error(a);
  }
  return n.json();
}
async function vs(e) {
  const t = (e || []).filter((n) => n && n.pending_approval);
  for (const n of t) {
    const a = await fs(n);
    if (a === "reject") {
      x("已拒绝，没有记录");
      continue;
    }
    try {
      const s = await bs(n, a);
      s?.ok ? (x(a === "forever" ? "已永久同意 ✓" : "已本次同意 ✓"), await Pe().catch(() => {
      })) : x("未生效：" + (s?.action?.message || "后端未放行"));
    } catch (s) {
      x("同意操作失败：" + Y(s));
    }
  }
}
async function ws(e, t) {
  const n = await mn(e, t), { reply: a, actions: s } = await pn(e, n);
  return { reply: a || "（接口返回为空）", actions: s };
}
async function Lt(e, t) {
  const n = await un(e, t.topic || "");
  n.push("【当前情境】这一次由你主动开口，不是在回复对方刚发的那句话。" + t.instruction);
  const a = z(e, "memory_turns", 12), s = await T("SELECT role, content FROM chat_history ORDER BY created_at DESC, id DESC LIMIT ?", [a]), o = [{ role: "system", content: n.join(`

`) }];
  return [...s.rows].reverse().forEach((r) => o.push({ role: r.role === "assistant" ? "assistant" : "user", content: r.content })), o.push({ role: "user", content: t.fallbackPrompt }), (await ye(e, o) || "").trim();
}
async function $e(e) {
  await T("INSERT INTO chat_history (role, content) VALUES (?,?)", ["assistant", e]), u.view === "chat" && await U();
}
async function Es() {
  try {
    if (u.sending) return;
    const e = await O();
    if (String(e.proactive_enabled) !== "1") return;
    const t = W(e);
    if (!t.base || !t.model) return;
    if (String(e.proactive_remind) === "1") {
      const l = await T("SELECT * FROM reminders WHERE done = 0 AND proactive_sent = 0 AND remind_at IS NOT NULL AND remind_at != ''"), m = Date.now();
      for (const p of l.rows) {
        const h = new Date(p.remind_at).getTime();
        if (Number.isNaN(h) || h > m) continue;
        await T("UPDATE reminders SET proactive_sent = 1 WHERE id = ?", [p.id]);
        const d = p.title + (p.note ? "（" + p.note + "）" : ""), f = await Lt(e, {
          topic: d,
          instruction: `有一件约定好的事到点了：${d}。你主动来问问进展，简短一两句，符合你的口吻，不罗列规矩、不念条款。`,
          fallbackPrompt: `那件「${d}」到点了，主动来问问做完没有。`
        });
        f && await $e(f);
        return;
      }
    }
    const a = (Number(e.proactive_idle_min) || 60) * 6e4, o = (await T("SELECT created_at FROM chat_history WHERE role = 'user' ORDER BY created_at DESC, id DESC LIMIT 1")).rows[0];
    if (!o) return;
    const i = new Date(o.created_at).getTime();
    if (Number.isNaN(i) || Date.now() - i < a) return;
    const r = Number(e.last_proactive_at) || 0;
    if (Date.now() - r < a) return;
    const c = await Lt(e, {
      topic: "想念",
      instruction: "对方很久没说话，你有点想他/她，主动找个自然的由头搭话；简短一两句，符合你的口吻，不黏人、不啰嗦，不重复最近说过的话。",
      fallbackPrompt: "半天没消息了，主动来找我说点什么。"
    });
    c && (await $e(c), await F({ last_proactive_at: String(Date.now()) }));
  } catch {
  }
}
function V(e) {
  return String(e || "").replace(/[\s，。！？、·：:「」『』“”"'’()（）]/g, "").toLowerCase();
}
function St(e) {
  const t = V(e), n = /* @__PURE__ */ new Set();
  for (let a = 0; a < t.length - 1; a++) n.add(t.slice(a, a + 2));
  return n;
}
function tt(e, t) {
  const n = St(e), a = St(t);
  if (!n.size || !a.size) return 0;
  let s = 0;
  return n.forEach((o) => {
    a.has(o) && s++;
  }), s / Math.max(n.size, a.size);
}
function yn(e) {
  if (!e) return [];
  const t = e.replace(/```json|```/g, "").trim(), n = t.indexOf("["), a = t.lastIndexOf("]");
  if (n >= 0 && a > n)
    try {
      return JSON.parse(t.slice(n, a + 1));
    } catch {
    }
  try {
    const s = JSON.parse(t);
    return Array.isArray(s) ? s : [];
  } catch {
    return [];
  }
}
async function fn(e, t) {
  const n = z(e, "memory_turns", 12), s = [...(await T("SELECT role, content, id FROM chat_history ORDER BY created_at DESC, id DESC LIMIT ?", [n])).rows].reverse().map((h) => `${h.role === "assistant" ? "他" : "我"}：${h.content || ""}`).join(`
`);
  if (!s.trim()) return { added: 0, merged: 0 };
  const i = [
    { role: "system", content: "你是长期记忆整理助手。从下面的陪伴对话里，提炼值得长期记住的信息；忽略寒暄、情绪发泄的措辞本身。【分诊红线】身体不适、生病、症状（感冒/发烧/嗓子痛/咳嗽/头痛等）、吃药就医、当天临时状态与一次性事件，一律不要写进长期记忆——这些由健康记录和当日临时状态承接，本助手不产出此类条目。长期记忆只收：稳定偏好、长期事实、双方约定、情绪主线、对人的稳定了解与性格观察。注意事项只写长期生效的相处规矩，不要把某次生病的医嘱或临时叮嘱写成注意事项。每条给出：kind（事实/偏好/约定/情绪事件/注意事项 之一）、title（简短标题）、content（具体内容）、importance（1~5，5 最重要；单次临时事件不超过 2，只有长期稳定、反复出现、影响关系的才给 4~5）、emotion_tag（情绪标签，可空）、pain_tag（身体/痛感标记，可空）、tags（逗号分隔关键词，可空）。只输出 JSON 数组，不要解释。" },
    { role: "user", content: `对话如下：
` + s }
  ], r = await ye(e, i), c = yn(r);
  if (!c.length) return { added: 0, merged: 0, empty: !0 };
  const l = (await T("SELECT * FROM memory_items")).rows;
  let m = 0, p = 0;
  for (const h of c) {
    const d = String(h.title || "").trim(), f = String(h.content || "").trim();
    if (!d && !f) continue;
    const E = sn.includes(h.kind) ? h.kind : "事实", _ = Math.min(5, Math.max(1, Number(h.importance) || 3)), A = String(h.emotion_tag || "").trim(), k = String(h.pain_tag || "").trim(), N = String(h.tags || "").trim(), v = l.find((w) => V(w.title) === V(d)) || l.find((w) => d && tt(w.title, d) > 0.6);
    v ? (ae("memory_items", v.id, "merge", `旧：${v.content || ""} → 新：${f || ""}`), await T(
      `UPDATE memory_items SET content = ?, importance = ?, emotion_tag = ?, pain_tag = ?, tags = ?,
        updated_at = datetime('now','localtime') WHERE id = ?`,
      [
        f || v.content,
        isSick(v) ? Math.min(_, Number(v.importance) || 3) : Math.max(_, Number(v.importance) || 3),
        A || v.emotion_tag,
        k || v.pain_tag,
        N || v.tags,
        v.id
      ]
    ), p++) : (await T(
      `INSERT INTO memory_items (kind, title, content, importance, emotion_tag, pain_tag, tags, source, source_ref)
        VALUES (?,?,?,?,?,?,?,?,?)`,
      [E, d, f, _, A, k, N, "chat", null]
    ), m++);
  }
  return { added: m, merged: p, empty: !1 };
}
async function bn(e) {
  const t = z(e, "memory_turns", 12), a = [...(await T("SELECT role, content, id FROM chat_history ORDER BY created_at DESC, id DESC LIMIT ?", [t])).rows].reverse().map((h) => `${h.role === "assistant" ? "他" : "我"}：${h.content || ""}`).join(`
`);
  if (!a.trim()) return { health: 0, study: 0, reminder: 0, diary: 0, today: 0 };
  const o = await ye(e, [{ role: "system", content: '你是陪伴空间的记录助手。从下面对话里识别需要归档的事项，只输出 JSON 数组，不要解释。每条形如 {"type":"health|study|reminder|diary|today", ...字段}：health：身体不适/生病/身体状态，字段 body_part, symptom, severity(轻微/中度/较重), duration；study：课表/学习任务，字段 title, due_date(YYYY-MM-DD 可空)；reminder：约定要交办/按时交的事，字段 title, remind_at(YYYY-MM-DDTHH:mm 可空), note；today：当天或一段时期内的临时状态/心情/安排/课表（在有效期内保留，到期归档），字段 title, content, expires_at(YYYY-MM-DD 可空；当天事项留空，跨天或一段时期填段末绝对日期)；长期偏好或事实不要归到 today；diary：两人之间的重要事件，或他对我的观察/看法/了解，字段 entry_type(event=记录的事, view=对我的看法), title, content；日记内容用他的第一人称、贴合角色语气来写。只在确有其事时记录；寒暄、重复的情绪措辞不要记。' }, { role: "user", content: `对话如下：
` + a }]), i = yn(o), r = { health: 0, study: 0, reminder: 0, diary: 0, today: 0 };
  if (!i.length) return r;
  const c = (await T("SELECT title FROM study_tasks")).rows.concat((await T("SELECT title FROM reminders")).rows), l = (await T("SELECT title FROM memory_items WHERE kind='当日'")).rows, m = (h) => c.some((d) => d.title && (V(d.title) === V(h) || tt(d.title, h) > 0.6)), p = (h) => l.some((d) => d.title && (V(d.title) === V(h) || tt(d.title, h) > 0.6));
  for (const h of i)
    try {
      if (h.type === "health") {
        if (!h.symptom) continue;
        await T(
          "INSERT INTO health_records (body_part, symptom, severity, duration, source, status) VALUES (?,?,?,?,?,?)",
          [h.body_part || "", h.symptom, h.severity || "轻微", h.duration || "", "主动报备", "急性"]
        ), r.health++;
      } else if (h.type === "study") {
        if (!h.title || m(h.title)) continue;
        await T(
          "INSERT INTO study_tasks (title, type, status, note) VALUES (?,?,?,?)",
          [h.title, "任务", "未完成", h.note || ""]
        ), r.study++;
      } else if (h.type === "reminder") {
        if (!h.title || m(h.title)) continue;
        await T(
          "INSERT INTO reminders (title, remind_at, note, done) VALUES (?,?,?,?)",
          [h.title, h.remind_at || "", h.note || "", 0]
        ), r.reminder++;
      } else if (h.type === "diary") {
        if (!h.title && !h.content) continue;
        const d = h.entry_type === "view" ? "view" : "event";
        await T(
          "INSERT INTO diary (date, title, content, entry_type) VALUES (?,?,?,?)",
          [(/* @__PURE__ */ new Date()).toISOString().slice(0, 10), h.title || "", h.content || "", d]
        ), r.diary++;
      } else if (h.type === "today") {
        const d = (h.title || "").trim() || (h.content || "").slice(0, 20).trim();
        if (!d || p(d)) continue;
        await T(
          `INSERT INTO memory_items (kind, title, content, importance, tags, source, status, expires_at)
          VALUES ('当日', ?, ?, 2, '当日', 'chat', '进行中', ?)`,
          [d, (h.content || "").trim(), h.expires_at || null]
        ), r.today++;
      }
    } catch {
    }
  return r;
}
async function gs(e) {
  const n = (await T("SELECT role, content, created_at FROM chat_history ORDER BY created_at ASC, id ASC")).rows;
  if (n.length < 4) return { saved: 0 };
  const a = n.map((m) => `${m.role === "assistant" ? "他" : "我"}：${m.content || ""}`).join(`
`), s = n[0].created_at, o = n[n.length - 1].created_at, r = await ye(e, [{ role: "system", content: "你是记忆整理助手。把下面这段陪伴对话压缩成一段阶段小结：保留持续有效的事实、偏好、约定、情绪主线和需要留意的事项，省略寒暄与重复的情绪宣泄；写成连贯的几段话，不要分点罗列，不要输出 JSON。" }, { role: "user", content: `对话如下：
` + a }]), c = String(r || "").trim();
  if (!c) return { saved: 0 };
  const l = `${P(s)} ~ ${P(o)}`;
  return await T("INSERT INTO memory_summaries (period_label, kind, content) VALUES (?,?,?)", [l, "周期小结", c]), ae("memory_summaries", null, "insert", l), { saved: 1 };
}
async function Nt(e) {
  const t = /* @__PURE__ */ new Date(), n = t.toISOString().slice(0, 10), a = e === "周报" ? new Date(t.getTime() - 6 * 864e5) : new Date(t.setHours(0, 0, 0, 0)), s = (await T("SELECT * FROM study_tasks ORDER BY due_date ASC, id ASC")).rows, o = s.filter((d) => d.status !== "完成"), i = s.filter((d) => d.status === "逾期" || d.due_date && d.due_date < n && d.status !== "完成"), r = s.filter((d) => d.status === "完成"), c = e === "周报" ? `${a.toISOString().slice(0, 10)} ~ ${n}` : n, l = s.map((d) => `· ${d.title}｜${d.type}｜${d.status}${d.due_date ? "｜截止 " + d.due_date : ""}${d.note ? "｜备注：" + d.note : ""}`).join(`
`);
  let m = "";
  try {
    const d = await O(), E = await ye(d, [
      { role: "system", content: "你是陪伴空间的记录助手。根据下面学习任务清单，写一段简短的周期学习小结：先点出完成情况，再列出仍未完成/逾期需要跟进的项；只陈述事实，不批评、不评判敷衍与否，贴合亲近的口吻，两三段以内，不要输出 JSON。" },
      { role: "user", content: `周期：${e}（${c}）
任务清单：
${l || "（暂无任务）"}` }
    ]);
    m = String(E || "").trim();
  } catch {
  }
  m || (m = `本周期共 ${s.length} 项学习任务，完成 ${r.length} 项，待跟进 ${o.length} 项（逾期 ${i.length} 项）。` + (o.length ? `
待跟进：
` + o.map((d) => `· ${d.title}（${d.status}）`).join(`
`) : ""));
  const p = JSON.stringify(s.map((d) => ({ id: d.id, title: d.title, status: d.status }))), h = `${e} · ${c}`;
  await T(
    "INSERT INTO study_reports (period_label, kind, title, content, task_refs) VALUES (?,?,?,?,?)",
    [c, e, h, m, p]
  );
  try {
    await T(`INSERT INTO memory_items (kind, title, content, importance, tags, source, status)
      VALUES ('注意事项', ?, ?, 3, '学习报告', 'study-report', '进行中')`, [h, m]);
  } catch {
  }
  return ae("study_reports", null, "insert", h), { title: h, content: m, periodLabel: c };
}
async function ks() {
  try {
    if (u.sending) return;
    const e = await O();
    if (String(e.proactive_enabled) !== "1") return;
    const t = W(e);
    if (!t.base || !t.model) return;
    const n = /* @__PURE__ */ new Date();
    if (n.getHours() < 21) return;
    const a = n.toISOString().slice(0, 10);
    if (!(await T("SELECT id FROM study_reports WHERE kind='日报' AND period_label=? LIMIT 1", [a])).rows.length) {
      await Nt("日报");
      const o = await T("SELECT content FROM study_reports WHERE kind='日报' AND period_label=? ORDER BY id DESC LIMIT 1", [a]);
      o.rows[0] && await $e(`今天的学习小结出来了：
${o.rows[0].content}`);
      return;
    }
    if (n.getDay() === 0) {
      const o = new Date(n.getTime() - 5184e5).toISOString().slice(0, 10);
      if (!(await T("SELECT id FROM study_reports WHERE kind='周报' AND period_label LIKE ? LIMIT 1", [o + "%"])).rows.length) {
        await Nt("周报");
        const r = await T("SELECT content FROM study_reports WHERE kind='周报' ORDER BY id DESC LIMIT 1");
        r.rows[0] && await $e(`这周的学习小结：
${r.rows[0].content}`);
      }
    }
  } catch {
  }
}
async function ge(e, t) {
  const n = e || t ? { base: e || "", key: t || "" } : null, a = n ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(n) } : { method: "GET" }, s = await Ie("/api/models", a);
  if (!s.ok) {
    let r = "HTTP " + s.status;
    try {
      const c = await s.json();
      c.error?.message && (r += "：" + c.error.message);
    } catch {
    }
    throw new Error(r);
  }
  const o = await s.json(), i = (o.data || o.models || []).map((r) => r.id || r.name).filter(Boolean);
  if (!i.length) throw new Error("接口未返回模型列表");
  return i;
}
function Y(e) {
  const t = e?.message || "未知错误";
  return /Failed to fetch|NetworkError|Load failed|CORS|跨域/i.test(t) ? t + "（可能是网络不通或浏览器跨域限制，可检查地址、密钥，或后续加后端代理中转）" : t;
}
async function H(e) {
  const t = he[e], n = e === "ledger" ? "id DESC" : "created_at DESC", a = await T(`SELECT * FROM ${t.table} ORDER BY ${n}`);
  return u.cache[e] = a.rows, a.rows;
}
function ke(e, t) {
  return e?.[t] ?? "";
}
async function _s(e, t) {
  if (!Q(e))
    return x("核心规则仅管理员可修改"), !1;
  const n = he[e], a = {};
  for (const o of n.fields)
    if (o.type === "checkbox" ? a[o.key] = y(`f-${o.key}`).checked ? 1 : 0 : a[o.key] = y(`f-${o.key}`).value.trim() || null, o.required && !a[o.key])
      return x(`请填写「${o.label}」`), !1;
  const s = n.fields.map((o) => o.key);
  if (t?.id) {
    const o = s.map((i) => `${i} = ?`).join(", ");
    await T(`UPDATE ${n.table} SET ${o} WHERE id = ?`, [...s.map((i) => a[i]), t.id]), await ae(n.table, t.id, "update", JSON.stringify(a)), x("已保存 ✓");
  } else {
    const o = s.map(() => "?").join(", ");
    await T(`INSERT INTO ${n.table} (${s.join(", ")}) VALUES (${o})`, s.map((i) => a[i])), await ae(n.table, null, "insert", JSON.stringify(a)), x("已新增 ✓");
  }
  return !0;
}
// 表单增删改后的卡片级局部重排：能定位到当前视图且结构规整的，按记录 id 替换/插入/移除；
// 记忆轨道、学习报告区、日记过滤页、纪念日排序等特殊场景回退整页渲染。
async function mutateRefresh(key, action, recId) {
  // 记忆库 / 记忆轨道：结构与分页特殊，回退整渲染
  if (key === "memlib" || key === "memory") {
    await Pe();
    await B(u.view, { keepScroll: !0 });
    return;
  }
  await H(key);
  // 学习视图含独立报告区，回退整渲染
  if (key === "study") {
    await Os();
    return;
  }
  // 视图归属：health/vitals 同属 health 视图；rules/ledger 同属 rules 视图
  const viewOf = { health: "health", vitals: "health", rules: "rules", ledger: "rules" };
  const target = viewOf[key] || key;
  if (u.view !== target) {
    await B(u.view, { keepScroll: !0 });
    return;
  }
  // 跨子标签（健康：症状/体征；家规：约定/相处账）回退整渲染，避免插到错误标签页
  if (key === "health" && (u.healthTab || "health") === "vitals") { await wn(); return; }
  if (key === "vitals" && (u.healthTab || "health") !== "vitals") { await wn(); return; }
  if (key === "rules" && (u.rulesTab || "rules") === "ledger") { await En(); return; }
  if (key === "ledger" && (u.rulesTab || "rules") !== "ledger") { await En(); return; }
  const list = u.cache[key] || [];
  const boxSel = {
    remind: "#view-remind", health: "#health-child", vitals: "#health-child",
    rules: "#rules-child", ledger: "#rules-child", worldbook: "#view-worldbook",
    diary: "#view-diary", anniv: ".anniv-grid"
  }[key];
  const box = boxSel && document.querySelector(boxSel);
  if (!box) {
    await B(u.view, { keepScroll: !0 });
    return;
  }
  const esc = (id) => CSS.escape(String(id));
  // 删除：局部移除卡片
  if (action === "delete") {
    const old = box.querySelector(`[data-rec-id="${esc(recId)}"]`);
    old && old.remove();
    if (!box.querySelector("[data-rec-id]")) {
      const e = document.createElement("div");
      e.className = "empty";
      e.textContent = "暂无记录。";
      box.append(e);
    }
    return;
  }
  // 取目标记录：编辑按 id 找；新增取缓存首条（H 按最新在前）
  const rec = action === "update" ? list.find((c) => String(c.id) === String(recId)) : list[0];
  if (!rec) {
    await B(u.view, { keepScroll: !0 });
    return;
  }
  // 日记有 tab 过滤、纪念日需按倒数排序：新增回退整渲染；编辑在原位替换
  if (action === "insert" && (key === "diary" || key === "anniv")) {
    if (key === "diary") await gn(); else await Ss();
    return;
  }
  const card = key === "diary" ? diaryCard(rec) : key === "anniv" ? annivCard(rec) : kCard(key, rec);
  const old = box.querySelector(`[data-rec-id="${esc(rec.id)}"]`);
  if (old) old.replaceWith(card);
  else {
    const head = box.querySelector(".list-head");
    head ? head.after(card) : box.prepend(card);
  }
}
async function fe(e, t) {
  if (!Q(e)) {
    x("核心规则仅管理员可删除");
    return;
  }
  const n = he[e];
  await ie("确定删除这条记录吗？删除后不可恢复。", "删除") && (await T(`DELETE FROM ${n.table} WHERE id = ?`, [t.id]), await ae(n.table, t.id, "delete", t.title || t.event_title || t.name || ""), await mutateRefresh(e, "delete", t.id), x("已删除"));
}
let nt = { key: null, record: null, editId: null };
function j(e, t) {
  nt = { key: e, record: t || null, editId: t?.id ?? null };
  const n = he[e];
  y("form-title").textContent = (t ? "编辑" : "新增") + " · " + n.title;
  const a = y("form-body");
  a.replaceChildren();
  for (const s of n.fields) {
    const o = document.createElement("div");
    o.className = "form-row";
    const i = document.createElement("label");
    if (i.textContent = s.label, o.append(i), s.type === "textarea") {
      const r = document.createElement("textarea");
      r.id = `f-${s.key}`, r.rows = 4, r.autocomplete = "off", r.value = ke(t, s.key) ?? "", o.append(r);
    } else if (s.type === "select") {
      const r = document.createElement("select");
      r.id = `f-${s.key}`;
      for (const c of s.options) {
        const l = document.createElement("option");
        l.value = c.value, l.textContent = c.label, String(ke(t, s.key)) === c.value && (l.selected = !0), r.append(l);
      }
      o.append(r);
    } else if (s.type === "checkbox") {
      const r = document.createElement("input");
      r.type = "checkbox", r.id = `f-${s.key}`, r.checked = Number(ke(t, s.key)) === 1, o.append(r);
    } else {
      const r = document.createElement("input");
      r.id = `f-${s.key}`, r.type = ["date", "number", "datetime-local"].includes(s.type) ? s.type : "text", r.autocomplete = "off", r.value = ke(t, s.key) ?? "", o.append(r);
    }
    a.append(o);
  }
  y("form-modal").classList.remove("hidden");
}
y("form-cancel").addEventListener("click", () => y("form-modal").classList.add("hidden"));
y("mem-close").addEventListener("click", Te);
y("form-save").addEventListener("click", async () => {
  const { key: e, editId: t } = nt;
  await _s(e, nt.record) && (y("form-modal").classList.add("hidden"), await mutateRefresh(e, t ? "update" : "insert", t ?? null), t && requestAnimationFrame(() => {
    const a = y("mem-" + t);
    a && a.scrollIntoView({ behavior: "smooth", block: "center" });
  }));
});
function Ts(e, t) {
  const n = [];
  for (const a of t.fields) {
    if (a.type === "checkbox") continue;
    const s = e[a.key];
    s && a.key !== "title" && a.key !== "event_title" && a.key !== "name" && n.push(`${a.label}：${s}`);
  }
  return n.join(" · ");
}
function Ls(e) {
  const t = parseFloat(e.value);
  if (Number.isNaN(t)) return null;
  const n = parseFloat(e.threshold_low), a = parseFloat(e.threshold_high);
  return !Number.isNaN(a) && t > a ? "高于上限" : !Number.isNaN(n) && t < n ? "低于下限" : null;
}
function Je(e) {
  return e.status === "归档" || e.status === "恢复" ? 1 : 0;
}
function Ve(e) {
  return e.status === "遵守中" || !e.status ? 1 : 0;
}
// kCard 生成一张 K 系通用卡片（待办/健康/体征/家规/相处账/学习任务/故事书），带记录 id 供局部增删改复用。
function kCard(e, c) {
  const n = he[e], o = Q(e);
  const l = document.createElement("div");
  const m = e === "health" && Je(c) === 0, p = e === "rules" && Ve(c) === 0;
  l.className = "card collapsible" + (m || p ? " unresolved" : "");
  l.dataset.recId = c.id;
  const h = c.title || c.event_title || c.name || c.symptom || c.reason || (c.kind ? `${c.kind} ${c.value || ""}` : "") || "未命名", d = Ts(c, n);
  let f = "";
  if (c.status && (f = `<span class="badge ${c.status === "归档" || c.status === "恢复" ? "muted" : ""}">${g(c.status)}</span>`), m && (f += '<span class="badge warn">● 未恢复 · 需跟进</span>'), e === "rules") {
    const A = c.status || "遵守中";
    f += `<span class="badge ${A === "已违反" ? "danger" : A === "待留意" ? "warn" : "muted"}">${g(A)}</span>`;
  }
  if (e === "vitals") {
    const A = Ls(c);
    A && (f = `<span class="badge warn">⚠ ${A}</span>`);
  }
  e === "remind" && Number(c.done) === 1 && (f = '<span class="badge muted">已完成</span>');
  l.innerHTML = `
    <div class="card-head">
      <span class="card-head-title"><b>${g(h)}</b>${f}</span>
      <span class="card-detail-toggle">详情 <span class="caret">▾</span></span>
    </div>
    <div class="card-detail">
      <p class="sub">${g(d)}</p>
      <small class="time">${P(c.created_at)}</small>
      <div class="card-ops"></div>
    </div>`;
  l.querySelector(".card-head").addEventListener("click", () => l.classList.toggle("open"));
  const _ = l.querySelector(".card-ops");
  if (e === "remind" && o) {
    const A = document.createElement("button");
    A.className = "ghost small", A.textContent = Number(c.done) === 1 ? "恢复" : "✓ 完成", A.addEventListener("click", async () => {
      const k = Number(c.done) !== 1;
      await T("UPDATE reminders SET done = ? WHERE id = ?", [k ? 1 : 0, c.id]);
      c.done = k ? 1 : 0;
      await H("remind");
      if (k) {
        l.classList.add("tear-off");
        await new Promise((N) => setTimeout(N, 480));
        l.remove();
      } else {
        const head = l.querySelector(".card-head-title");
        head && head.querySelector(".badge")?.remove();
        A.textContent = "✓ 完成";
      }
    }), _.append(A);
  }
  if (e === "rules") {
    const A = { 遵守中: "待留意", 待留意: "已违反", 已违反: "遵守中" }, k = c.status || "遵守中", N = document.createElement("button");
    N.className = "ghost small", N.textContent = "◎ 状态：" + k, N.title = "循环切换家规履约状态（遵守中 → 待留意 → 已违反）", N.addEventListener("click", async (v) => {
      v.stopPropagation();
      const next = A[k] || "待留意";
      await T("UPDATE core_rules SET status = ?, updated_at = datetime('now','localtime') WHERE id = ?", [next, c.id]);
      c.status = next;
      await H("rules");
      const badgeCls = next === "已违反" ? "danger" : next === "待留意" ? "warn" : "muted";
      const head = l.querySelector(".card-head-title");
      head && head.querySelectorAll(".badge").forEach((b) => {
        if (["遵守中", "待留意", "已违反"].includes(b.textContent.trim())) b.remove();
      });
      if (head) {
        const nb = document.createElement("span");
        nb.className = "badge " + badgeCls;
        nb.textContent = next;
        head.append(nb);
      }
      N.textContent = "◎ 状态：" + next;
    }), _.append(N);
  }
  if (o) {
    const A = document.createElement("button");
    A.className = "ghost small", A.dataset.edit = "", A.textContent = "✎ 编辑", A.addEventListener("click", () => j(e, c));
    const k = document.createElement("button");
    k.className = "ghost small danger", k.dataset.del = "", k.textContent = "🗑 删除", k.addEventListener("click", () => fe(e, c)), _.append(A, k);
  }
  return l;
}
async function K(e, t) {
  const n = he[e];
  await H(e);
  const a = u.cache[e] || [], s = typeof t == "string" ? y(t) : t;
  if (!s) return;
  s.replaceChildren();
  const o = Q(e), i = document.createElement("div");
  i.className = "list-head";
  const r = on.has(e) ? '<span class="badge muted">只读 · 由他记录</span>' : "";
  if (i.innerHTML = `<h3>${g(n.title)}</h3>${r}`, s.append(i), o) {
    const c = document.createElement("button");
    c.className = "primary small", c.id = "add-" + e, c.textContent = "＋ 新增", c.addEventListener("click", () => j(e, null)), i.append(c);
  }
  if (e === "worldbook" && o) {
    const c = document.createElement("button");
    c.className = "ghost small", c.textContent = "导入", c.addEventListener("click", () => ns({
      title: "导入故事书",
      hint: '支持 JSON 数组（[{"title","category","content"}]）或纯文本（空行分段，首行为标题）。',
      placeholder: "在此粘贴，或点「从文件选择…」导入 .json / .txt",
      onImport: async (m) => {
        const p = await es(m);
        x(`已导入 ${p} 条故事书 ✓`);
      }
    }));
    const l = document.createElement("button");
    l.className = "ghost small", l.textContent = "导出", l.addEventListener("click", ts), i.append(c, l);
  }
  if (e === "health" && a.sort((c, l) => Je(c) - Je(l)), e === "rules" && a.sort((c, l) => Ve(c) - Ve(l)), !a.length) {
    const c = document.createElement("div");
    c.className = "empty", c.textContent = o ? "还没有记录，点右上角新增第一条。" : e === "ledger" ? "还没有过错记录；这条由他根据你的表现增减，这里只读。" : "暂无记录。", s.append(c);
    return;
  }
  a.forEach((c) => s.append(kCard(e, c)));
}
function Ae(e) {
  const t = He(e.date, e.repeat);
  return t < 0 ? 1e5 + t : t;
}
// annivCard 生成一张纪念日卡片，带记录 id 供局部增删改复用。
function annivCard(i) {
  const n = Q("anniv");
  const r = He(i.date, i.repeat), c = r < 0, l = !c && r <= 3, m = i.repeat === "一次性" ? "一次性" : "每年", p = c ? "已过" : r === 0 ? "今天" : String(r), h = [i.date, m, i.type].filter(Boolean).map(g).join(" · ");
  const d = document.createElement("div");
  d.className = `anniv-card${l ? " soon" : ""}${c ? " past" : ""}`, d.dataset.recId = i.id;
  d.innerHTML = `
    <div class="anniv-count ${r === 0 ? "today" : ""}">
      <span class="num">${g(p)}</span>${c ? "" : '<span class="unit">天</span>'}
    </div>
    <div class="anniv-main">
      <b>${g(i.name)}</b>
      <div class="anniv-meta">${h}</div>
      ${i.note ? `<p class="sub">${g(i.note)}</p>` : ""}
    </div>
    <div class="anniv-ops"></div>`;
  const f = d.querySelector(".anniv-ops");
  if (n) {
    const E = document.createElement("button");
    E.className = "ghost small", E.textContent = "✎", E.addEventListener("click", () => j("anniv", i));
    const _ = document.createElement("button");
    _.className = "ghost small danger", _.textContent = "🗑", _.addEventListener("click", () => fe("anniv", i)), f.append(E, _);
  }
  return d;
}
async function Ss() {
  const e = y("view-anniv");
  e.replaceChildren();
  const t = await H("anniv"), n = Q("anniv"), a = document.createElement("div");
  if (a.className = "list-head", a.innerHTML = '<h3>🎀 倒数日</h3><span class="badge muted">按最近的日子排 · 他提了可以直接加上板</span>', e.append(a), n) {
    const i = document.createElement("button");
    i.className = "primary small", i.textContent = "＋ 新增纪念日", i.addEventListener("click", () => j("anniv", null)), a.append(i);
  }
  if (!t.length) {
    const i = document.createElement("div");
    i.className = "empty", i.textContent = "还没有纪念日，点右上角把第一个特别的日子记下来。", e.append(i);
    return;
  }
  const s = [...t].sort((i, r) => Ae(i) - Ae(r)), o = document.createElement("div");
  o.className = "anniv-grid", s.forEach((i) => o.append(annivCard(i))), e.append(o);
}
async function Ns() {
  const t = (await T("SELECT * FROM memory_items WHERE status != '已归档'")).rows.filter((s) => At(s).includes("他自己")), n = [], a = [];
  return t.forEach((s) => {
    (At(s).some((r) => ["讨厌", "不喜欢", "雷点", "排斥"].includes(r)) ? a : n).push(s);
  }), { likes: n, dislikes: a };
}
function xt(e) {
  const t = String(e || "").split(`
`).map((n) => n.trim()).find(Boolean) || "";
  return t.length > 40 ? t.slice(0, 40) + "…" : t;
}
// openCrop 弹出方形裁剪选区：拖动平移、按钮/滚轮缩放，确认后导出 512×512 PNG File；取消返回 null。
function openCrop(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const S = Math.min(300, Math.floor(window.innerWidth - 56));
      const back = document.createElement("div");
      back.className = "modal-back crop-back";
      back.innerHTML = `
        <div class="modal crop-modal">
          <h3>裁剪头像</h3>
          <p class="modal-sub">拖动调整位置，按钮或滚轮缩放；方形选区将作为头像。</p>
          <div class="crop-stage" style="width:${S}px;height:${S}px">
            <img class="crop-img" alt="头像预览">
            <div class="crop-grid"></div>
          </div>
          <div class="crop-zoom">
            <button type="button" class="ghost small" data-z="-1">－</button>
            <button type="button" class="ghost small" data-z="1">＋</button>
          </div>
          <div class="actions">
            <button type="button" class="ghost" id="crop-cancel">取消</button>
            <button type="button" class="primary" id="crop-ok">使用这张</button>
          </div>
        </div>`;
      document.body.append(back);
      const stage = back.querySelector(".crop-stage");
      const cropImg = back.querySelector(".crop-img");
      cropImg.src = url;
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const cover = Math.max(S / iw, S / ih);
      let scale = cover;
      let offX = (S - iw * scale) / 2;
      let offY = (S - ih * scale) / 2;
      const render = () => {
        cropImg.style.width = iw * scale + "px";
        cropImg.style.height = ih * scale + "px";
        cropImg.style.transform = `translate(${offX}px,${offY}px)`;
      };
      render();
      const zoomCenter = (f) => {
        const old = scale;
        scale = Math.max(cover, Math.min(cover * 4, scale * f));
        const k = scale / old;
        offX = S / 2 - (S / 2 - offX) * k;
        offY = S / 2 - (S / 2 - offY) * k;
        render();
      };
      let dragging = false, lastX = 0, lastY = 0;
      stage.addEventListener("pointerdown", (ev) => {
        dragging = true; lastX = ev.clientX; lastY = ev.clientY;
        try { stage.setPointerCapture(ev.pointerId); } catch {}
      });
      stage.addEventListener("pointermove", (ev) => {
        if (!dragging) return;
        offX += ev.clientX - lastX; offY += ev.clientY - lastY;
        lastX = ev.clientX; lastY = ev.clientY; render();
      });
      const end = () => { dragging = false; };
      stage.addEventListener("pointerup", end);
      stage.addEventListener("pointercancel", end);
      stage.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        zoomCenter(ev.deltaY < 0 ? 1.1 : 0.9);
      }, { passive: false });
      back.querySelectorAll("[data-z]").forEach((b) => {
        b.addEventListener("click", () => zoomCenter(Number(b.dataset.z) > 0 ? 1.15 : 0.87));
      });
      const cleanup = () => { URL.revokeObjectURL(url); back.remove(); };
      back.querySelector("#crop-cancel").addEventListener("click", () => { cleanup(); resolve(null); });
      back.querySelector("#crop-ok").addEventListener("click", () => {
        const out = 512, k = out / S;
        const canvas = document.createElement("canvas");
        canvas.width = out; canvas.height = out;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#12100d"; ctx.fillRect(0, 0, out, out);
        ctx.drawImage(img, offX * k, offY * k, iw * scale * k, ih * scale * k);
        canvas.toBlob((blob) => {
          cleanup();
          if (!blob) { resolve(null); return; }
          resolve(new File([blob], "avatar-crop.png", { type: "image/png" }));
        }, "image/png");
      });
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}
async function at(e) {
  const t = await an("image/*");
  if (!t) return;
  let file = t;
  try {
    const cropped = await openCrop(t);
    if (!cropped) return;
    file = cropped;
    x("上传头像中…");
    const n = file.name.split(".").pop() || "png", a = e === "his" ? "avatar_path" : "user_avatar_path", s = e === "his" ? `avatar/his-${Date.now()}.${n}` : `avatar/my-${Date.now()}.${n}`, i = (await mt(s, file)).path || s;
    await F({ [a]: i }), e === "his" ? window._hisAvatarPath = i : window._myAvatarPath = i, await U(), D(), ne(), x("头像已更新 ✓");
  } catch (n) {
    x("上传失败：" + (n.message || "请重试"));
  }
}
const vn = ["姓名", "性别", "生日", "座右铭"];
function Z(e) {
  let t = {};
  try {
    t = JSON.parse(e.couple_profile || "{}") || {};
  } catch {
    t = {};
  }
  const n = (a) => a && typeof a == "object" && !Array.isArray(a) ? a : {};
  return { his: n(t.his), mine: n(t.mine) };
}
async function Ge(e) {
  await F({ couple_profile: JSON.stringify(e) });
}
async function ne() {
  const e = y("view-couple");
  e.replaceChildren();
  const t = await O(), { likes: n, dislikes: a } = await Ns(), s = Z(t), o = (t.character_name || "tony").trim(), i = (t.user_name || "").trim() || "我", r = (t.his_birthday || "").trim(), c = (t.user_birthday || "").trim(), l = xt(t.system_prompt), m = xt(t.user_mask), p = t.avatar_path || "", h = t.user_avatar_path || "", d = (v, w) => v ? `<img class="couple-avatar" alt="${w}">` : `<div class="couple-avatar placeholder">${g(w.slice(0, 1))}</div>`, f = (v) => v.length ? v.map((w) => `<div class="info-row pref-row"><dd>${g(w.content || w.title || "")}</dd></div>`).join("") : '<div class="info-row pref-row"><dd class="empty">还没记下</dd></div>', E = (v) => {
    const w = v === "his", L = w ? o : i, b = w ? r : c, R = w ? l : m, C = s[v], S = [
      { label: "姓名", value: L, empty: !L, kind: "edit", key: w ? "character_name" : "user_name" },
      { label: "性别", value: C.性别 || "", empty: !C.性别, kind: "prof", field: "性别" },
      { label: "生日", value: b, empty: !b, kind: "edit", key: w ? "his_birthday" : "user_birthday" },
      { label: "座右铭", value: C.座右铭 || "", empty: !C.座右铭, kind: "prof", field: "座右铭" },
      { label: "身份", value: R, empty: !R, kind: "jump" }
    ];
    return Object.entries(C).forEach(([M, I]) => {
      vn.includes(M) || S.push({ label: M, value: I || "", empty: !I, kind: "custom", field: M, del: !0 });
    }), S;
  }, _ = (v) => v.map((w) => {
    const L = w.empty ? '<span class="empty">还没填，点我补</span>' : g(w.value), b = w.kind === "edit" ? `data-edit="${w.key}"` : w.kind === "prof" ? `data-prof="${g(w.field)}"` : 'data-jump="settings"', R = w.del ? `<button class="couple-field-del" data-del="${g(w.field)}" type="button" title="删除这一项">✕</button>` : "";
    return `<div class="info-row ${w.empty ? "info-empty" : ""}"><dt>${g(w.label)}</dt><dd ${b}>${L}</dd>${R}</div>`;
  }).join("");
  e.innerHTML = `
    <div class="hero couple-hero">
      <div class="eyebrow">我们俩</div>
      <h1>${g(o)} 与 ${g(i)}</h1>
      <p class="sub">两个人的位置慢慢补全 · 点头像换头像，点信息直接改，＋可加自定义项</p>
    </div>
    <section class="panel couple-panel">
      <div class="couple-line">
        <div class="couple-node his">
          <button class="couple-avatar-btn" data-avatar="his" type="button" title="更换他的头像">${d(p, o)}</button>
          <dl class="couple-info">${_(E("his"))}</dl>
          <button class="ghost small couple-add-field" data-add="his" type="button">＋ 添加信息</button>
        </div>
        <svg class="couple-link" viewBox="0 0 200 120" aria-hidden="true">
          <path d="M20,60 C60,10 140,10 180,60" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 5"/>
          <text x="100" y="66" text-anchor="middle" class="couple-heart">♡</text>
        </svg>
        <div class="couple-node mine">
          <button class="couple-avatar-btn" data-avatar="mine" type="button" title="更换我的头像">${d(h, i)}</button>
          <dl class="couple-info">${_(E("mine"))}</dl>
          <button class="ghost small couple-add-field" data-add="mine" type="button">＋ 添加信息</button>
        </div>
      </div>
      <div class="couple-prefs">
        <div class="pref-block likes"><div class="pref-title">他喜欢的</div><div class="pref-rows">${f(n)}</div></div>
        <div class="pref-block dislikes"><div class="pref-title">他不喜欢的</div><div class="pref-rows">${f(a)}</div></div>
      </div>
      <div class="couple-diary" id="couple-diary"></div>
    </section>`, e.querySelectorAll("[data-avatar]").forEach((v) => {
    v.addEventListener("click", () => at(v.dataset.avatar === "his" ? "his" : "mine"));
  });
  const A = e.querySelector(".couple-node.his .couple-avatar");
  A && A.tagName === "IMG" && p && q(A, p);
  const k = e.querySelector(".couple-node.mine .couple-avatar");
  k && k.tagName === "IMG" && h && q(k, h);
  const N = async (v, w, L) => {
    const b = await te(w, L || "");
    b !== null && (await F({ [v]: b.trim() }), x("已记下 ✓"), ne());
  };
  e.querySelectorAll("[data-edit]").forEach((v) => {
    v.addEventListener("click", () => {
      const w = v.dataset.edit;
      w === "character_name" ? N("character_name", "他的姓名：", o) : w === "user_name" ? N("user_name", "我的姓名：", i) : w === "his_birthday" ? N("his_birthday", "他的生日（YYYY-MM-DD）：", r) : w === "user_birthday" && N("user_birthday", "我的生日（YYYY-MM-DD）：", c);
    });
  }), e.querySelectorAll("[data-prof]").forEach((v) => {
    v.addEventListener("click", async () => {
      const w = v.dataset.prof, L = v.closest(".couple-node").classList.contains("mine") ? "mine" : "his", b = s[L][w] || "", R = await te(`修改「${w}」：`, b);
      if (R === null) return;
      const C = Z(await O());
      C[L][w] = R.trim(), await Ge(C), x("已记下 ✓"), ne();
    });
  }), e.querySelectorAll("[data-add]").forEach((v) => {
    v.addEventListener("click", async () => {
      const w = v.dataset.add, L = await te("要加的信息叫什么（如：爱好、星座、职业）：", "");
      if (L === null || !L.trim()) return;
      const b = L.trim(), R = Z(await O())[w][b] || "", C = await te(`「${b}」写什么：`, R);
      if (C === null) return;
      const S = Z(await O());
      S[w][b] = C.trim(), await Ge(S), x("已记下 ✓"), ne();
    });
  }), e.querySelectorAll("[data-del]").forEach((v) => {
    v.addEventListener("click", async () => {
      const w = v.dataset.del, L = v.closest(".couple-node").classList.contains("mine") ? "mine" : "his", b = Z(await O());
      delete b[L][w], await Ge(b), x("已删除该项"), ne();
    });
  }), e.querySelectorAll("[data-jump]").forEach((v) => v.addEventListener("click", () => bt("settings", !0))), await st(e.querySelector("#couple-diary"));
}
async function st(e) {
  if (!e) return;
  const t = Q("diary"), n = u.coupleDiaryTab || "all";
  let s = (await T("SELECT * FROM diary ORDER BY date DESC, id DESC")).rows || [];
  n === "mine" ? s = s.filter((d) => d.owner === "mine") : n === "his" && (s = s.filter((d) => d.owner !== "mine"));
  const o = s.length, i = Math.min(u.coupleDiaryPage || 0, Math.max(0, o - 1));
  u.coupleDiaryPage = i;
  const r = s[i], c = [["all", "全部"], ["mine", "我的"], ["his", "TA 的"]].map(([d, f]) => `<button class="diary-tab ${n === d ? "active" : ""}" data-tab="${d}" type="button">${f}</button>`).join("");
  let l;
  if (!o)
    l = '<div class="empty">还没有日记，写下第一条吧。</div>';
  else {
    const d = r.owner === "mine" ? "我" : "TA", f = r.owner === "mine" ? "mine" : "his";
    l = `
      <div class="diary-book">
        <button class="diary-page-btn" data-page="${i - 1}" ${i === 0 ? "disabled" : ""} type="button" aria-label="上一条">‹</button>
        <article class="diary-page">
          <header class="diary-page-head">
            <span class="diary-owner ${f}">${d}</span>
            <span class="diary-date">${g(r.date || "")}</span>
            ${r.mood ? `<span class="diary-mood">${g(r.mood)}</span>` : ""}
          </header>
          <h4>${g(r.title || "（无题）")}</h4>
          <p class="diary-content">${g(r.content || "")}</p>
          <div class="diary-page-ops">
            <button class="ghost small" id="diary-edit" type="button">编辑</button>
            <button class="ghost small danger" id="diary-del" type="button">删除</button>
          </div>
        </article>
        <button class="diary-page-btn" data-page="${i + 1}" ${i >= o - 1 ? "disabled" : ""} type="button" aria-label="下一条">›</button>
      </div>
      <div class="diary-page-count">${i + 1} / ${o}</div>`;
  }
  e.innerHTML = `
    <div class="couple-diary-head">
      <h3>📖 我们的日记</h3>
      ${t ? '<button class="ghost small" id="diary-add" type="button">＋ 写一条</button>' : ""}
    </div>
    <div class="diary-tabs" role="tablist">${c}</div>
    ${l}`, e.querySelectorAll("[data-tab]").forEach((d) => d.addEventListener("click", () => {
    u.coupleDiaryTab = d.dataset.tab, u.coupleDiaryPage = 0, st(e);
  })), e.querySelectorAll("[data-page]").forEach((d) => d.addEventListener("click", () => {
    u.coupleDiaryPage = Number(d.dataset.page), st(e);
  }));
  const m = e.querySelector("#diary-add");
  m && m.addEventListener("click", () => {
    j("diary", null);
    const d = y("f-owner");
    d && (d.value = "mine");
  });
  const p = e.querySelector("#diary-edit");
  p && p.addEventListener("click", () => j("diary", r));
  const h = e.querySelector("#diary-del");
  h && h.addEventListener("click", () => fe("diary", r));
}
function xs(e, t) {
  const [n, a, s] = e.split("-").map(Number), o = /* @__PURE__ */ new Date();
  if (t === "一次性")
    return { date: new Date(n, a - 1, s), annual: !1 };
  let i = new Date(o.getFullYear(), a - 1, s);
  return i < new Date(o.getFullYear(), o.getMonth(), o.getDate()) && (i = new Date(o.getFullYear() + 1, a - 1, s)), { date: i, annual: !0 };
}
function He(e, t) {
  const { date: n } = xs(e, t), a = /* @__PURE__ */ new Date();
  return a.setHours(0, 0, 0, 0), n.setHours(0, 0, 0, 0), Math.round((n - a) / 864e5);
}
const ot = [
  { key: "head", label: "头 / 眼", x: 150, y: 52, match: ["头", "头痛", "额头", "眼", "额", "太阳穴", "晕"] },
  { key: "throat", label: "喉咙 / 颈", x: 150, y: 92, match: ["喉", "嗓", "咽", "颈", "脖子", "甲状腺"] },
  { key: "shoulder", label: "肩", x: 112, y: 116, match: ["肩", "肩膀"] },
  { key: "chest", label: "胸 / 心 / 背", x: 150, y: 130, match: ["胸", "心", "胸口", "胸闷", "乳", "肺", "背"] },
  { key: "belly", label: "胃 / 腹", x: 150, y: 170, match: ["胃", "腹", "肚子", "肠", "肚", "消化", "脐"] },
  { key: "arm", label: "手臂 / 肘", x: 92, y: 156, match: ["臂", "手臂", "胳膊", "肘"] },
  { key: "hand", label: "手 / 腕", x: 84, y: 200, match: ["手", "手腕", "腕", "指"] },
  { key: "waist", label: "腰", x: 150, y: 200, match: ["腰", "后腰"] },
  { key: "leg", label: "大腿 / 胯", x: 128, y: 258, match: ["大腿", "腿", "胯", "髋"] },
  { key: "knee", label: "膝", x: 126, y: 310, match: ["膝", "膝盖", "腿弯"] },
  { key: "foot", label: "脚 / 踝", x: 124, y: 372, match: ["脚", "脚踝", "足", "趾", "跟"] }
];
function $s(e) {
  const t = `${e.body_part || ""} ${e.symptom || ""}`;
  for (const n of ot)
    if (n.match.some((a) => t.includes(a))) return n.key;
  return "";
}
function As(e) {
  return e.severity === "较重" ? "danger" : e.severity === "中度" ? "warn" : "ok";
}
function Cs(e) {
  const t = As(e), n = [
    ["症状", e.symptom],
    ["部位", e.body_part],
    ["持续", e.duration],
    ["频率", e.frequency],
    ["缓解", e.relief],
    ["情绪影响", e.mood_effect],
    ["用药/医嘱", e.medication],
    ["复查", e.next_check || e.follow_up],
    ["备注", e.notes]
  ].filter(([, s]) => s), a = e.medication ? "按医嘱用药，留意复查日期，记录用药后的变化。" : "先记录症状与持续时长；若加重、反复，或影响睡眠和情绪，及时就医。";
  return `<div class="card health-card">
    <div class="card-main">
      <div class="mem-title-row"><b>${g(e.body_part || e.symptom)}</b>
        <span class="badge ${t}">${g(e.severity || "未标级")}</span>
        <span class="badge muted">${g(e.status)}</span></div>
      ${n.map(([s, o]) => `<p class="sub">${s}：${g(o)}</p>`).join("")}
      <p class="sub advice">💡 ${a}</p>
    </div>
  </div>`;
}
async function Rs() {
  await H("health");
  const t = (u.cache.health || []).filter((r) => r.status !== "归档" && r.status !== "恢复"), n = {};
  t.forEach((r) => {
    const c = $s(r);
    c && (n[c] = n[c] || []).push(r);
  });
  const a = document.createElement("section");
  a.className = "panel body-map-panel", a.innerHTML = '<div class="panel-head"><h3>身体图谱</h3><span class="badge muted">彩色点=有未恢复记录 · 点部位看详情</span></div>';
  const s = document.createElementNS(Ct, "svg");
  s.setAttribute("viewBox", "0 0 300 420"), s.setAttribute("class", "body-svg"), s.innerHTML = `
    <g class="body-silhouette">
      <circle cx="150" cy="52" r="22"/>
      <path d="M138 74 L138 90 M162 74 L162 90"/>
      <path d="M120 90 Q120 84 150 84 Q180 84 180 90 L180 186 Q180 200 166 200 L134 200 Q120 200 120 186 Z"/>
      <path d="M120 104 L90 150 L86 196"/>
      <path d="M180 104 L210 150 L214 196"/>
      <path d="M138 200 L128 300 L124 372"/>
      <path d="M162 200 L172 300 L176 372"/>
    </g>`, ot.forEach((r) => {
    const c = n[r.key] || [];
    if (!c.length) return;
    const l = c.some((p) => p.severity === "较重") ? "danger" : c.some((p) => p.severity === "中度") ? "warn" : "ok", m = document.createElementNS(Ct, "g");
    m.setAttribute("class", "body-hotspot"), m.dataset.part = r.key, m.innerHTML = `<circle class="hot-ring" cx="${r.x}" cy="${r.y}" r="13"/>
      <circle class="hot-dot ${l}" cx="${r.x}" cy="${r.y}" r="8"/>
      <text x="${r.x}" y="${r.y + 26}" text-anchor="middle" class="node-label">${g(r.label)}</text>`, m.addEventListener("click", () => {
      u.healthPart = u.healthPart === r.key ? "" : r.key, i();
    }), s.append(m);
  }), a.append(s);
  const o = document.createElement("div");
  o.className = "body-detail";
  const i = () => {
    const r = ot.find((l) => l.key === u.healthPart), c = r ? n[r.key] || [] : t;
    if (!c.length) {
      o.innerHTML = '<div class="empty">当前没有未恢复的身体记录。</div>';
      return;
    }
    o.innerHTML = c.map(Cs).join("");
  };
  return a.append(o), i(), a;
}
async function Os() {
  const e = y("view-study");
  e.replaceChildren(), await K("study", e);
  const t = await T("SELECT * FROM study_reports ORDER BY period_label DESC, id DESC"), n = document.createElement("section");
  n.className = "panel merge-panel";
  const a = document.createElement("div");
  if (a.className = "panel-head", a.innerHTML = '<h3>学习报告</h3><span class="badge muted">日报 / 周报 · 晚间汇总留档</span>', n.append(a), t.rows.length)
    t.rows.forEach((s) => {
      const o = document.createElement("div");
      o.className = "card collapsible", o.innerHTML = `
        <div class="card-head">
          <span class="card-head-title"><b>${g(s.title || s.period_label)}</b><span class="badge ${s.kind === "周报" ? "accent" : "muted"}">${g(s.kind)}</span></span>
          <span class="card-detail-toggle">详情 <span class="caret">▾</span></span>
        </div>
        <div class="card-detail">
          <p class="sub">${g(s.content)}</p>
          <small class="time">${P(s.created_at)}</small>
        </div>`, o.querySelector(".card-head").addEventListener("click", () => o.classList.toggle("open")), n.append(o);
    });
  else {
    const s = document.createElement("div");
    s.className = "empty", s.textContent = "还没有学习报告；晚间会自动汇总当天学习情况，历史日报、周报都在这里回看。", n.append(s);
  }
  e.append(n);
}
async function wn() {
  const e = y("view-health");
  e.replaceChildren();
  const t = u.healthTab || "health";
  e.innerHTML = `<div class="panel merge-panel">
    <div class="panel-head"><h3>身体状况</h3><span class="badge muted">症状档案 · 体温血压等体征</span></div>
    <div class="seg" id="health-tabs">
      <button data-tab="health" class="${t === "health" ? "active" : ""}">症状档案</button>
      <button data-tab="vitals" class="${t === "vitals" ? "active" : ""}">体征数据</button>
    </div>
    <div id="health-child"></div>
  </div>`, e.querySelectorAll("#health-tabs button").forEach((n) => n.addEventListener("click", () => {
    u.healthTab = n.dataset.tab, wn();
  })), t === "vitals" ? await K("vitals", "health-child") : (await K("health", "health-child"), y("health-child").prepend(await Rs()));
}
async function En() {
  const e = y("view-rules");
  e.replaceChildren();
  const t = u.rulesTab || "rules";
  e.innerHTML = `<div class="panel merge-panel">
    <div class="panel-head"><h3>家规与相处账</h3><span class="badge muted">一起守的约定 · 过错与护理记录</span></div>
    <div class="seg" id="rules-tabs">
      <button data-tab="rules" class="${t === "rules" ? "active" : ""}">家规约定</button>
      <button data-tab="ledger" class="${t === "ledger" ? "active" : ""}">相处账 · 过错记录</button>
    </div>
    <div id="rules-child"></div>
  </div>`, e.querySelectorAll("#rules-tabs button").forEach((n) => n.addEventListener("click", () => {
    u.rulesTab = n.dataset.tab, En();
  })), await K(t === "ledger" ? "ledger" : "rules", "rules-child");
}
// diaryCard 生成一张日记卡片，带记录 id 供局部增删改复用。
function diaryCard(c) {
  const o = Q("diary");
  const l = document.createElement("div");
  l.className = "card collapsible diary-card";
  l.dataset.recId = c.id;
  const m = c.entry_type === "view" ? "他对我的看法" : "他记录的事", p = c.mood ? `<span class="badge mood-tag">${g(c.mood)}</span>` : "";
  l.innerHTML = `
    <div class="card-head">
      <span class="card-head-title"><b>${g(c.title)}</b>${p}<span class="badge ${c.entry_type === "view" ? "view-tag" : "event-tag"}">${m}</span></span>
      <span class="card-detail-toggle">详情 <span class="caret">▾</span></span>
    </div>
    <div class="card-detail">
      <div class="diary-meta">
        <span class="diary-sign">— 他</span>
        <small class="time">${c.date || P(c.created_at)}${c.mood ? " · 心情：" + g(c.mood) : ""} · 记下于 ${P(c.created_at)}</small>
      </div>
      ${c.content ? `<p class="diary-body">${g(c.content)}</p>` : ""}
      <div class="card-ops"></div>
    </div>`, l.querySelector(".card-head").addEventListener("click", () => l.classList.toggle("open"));
  const h = l.querySelector(".card-ops");
  if (o) {
    const d = document.createElement("button");
    d.className = "ghost small", d.textContent = "✎ 编辑", d.title = "编辑", d.addEventListener("click", (E) => {
      E.stopPropagation(), j("diary", c);
    });
    const f = document.createElement("button");
    f.className = "ghost small danger", f.textContent = "🗑 删除", f.addEventListener("click", (E) => {
      E.stopPropagation(), fe("diary", c);
    }), h.append(d, f);
  }
  return l;
}
async function gn() {
  const e = y("view-diary");
  e.replaceChildren();
  const n = (await T("SELECT * FROM diary ORDER BY date DESC, id DESC")).rows, a = document.createElement("section");
  a.className = "panel book", a.innerHTML = '<div class="book-head"><h2>我们的日记</h2><span class="badge muted">翻翻他记下的事，和他眼里的你</span></div>';
  const s = document.createElement("div");
  s.className = "seg diary-tabs", s.innerHTML = `<button data-dtab="all" class="${u.diaryTab === "all" ? "active" : ""}">全部</button>
    <button data-dtab="event" class="${u.diaryTab === "event" ? "active" : ""}">他记录的事</button>
    <button data-dtab="view" class="${u.diaryTab === "view" ? "active" : ""}">他对我的看法</button>`, a.append(s), s.querySelectorAll("button").forEach((c) => c.addEventListener("click", () => {
    u.diaryTab = c.dataset.dtab, gn();
  }));
  const o = Q("diary"), i = document.createElement("div");
  if (i.className = "list-head", o) {
    const c = document.createElement("button");
    c.className = "primary small", c.textContent = "＋ 写一条", c.addEventListener("click", () => j("diary", null)), i.append(c);
  }
  a.append(i), e.append(a);
  const r = u.diaryTab === "all" ? n : n.filter((c) => c.entry_type === u.diaryTab);
  if (!r.length) {
    const c = document.createElement("div");
    c.className = "empty", c.textContent = "还没有日记。他记下的事、和他对你的看法，都会慢慢攒在这里。", e.append(c);
    return;
  }
  r.forEach((c) => e.append(diaryCard(c)));
}
async function Ms() {
  const e = y("view-today");
  e.replaceChildren();
  const t = /* @__PURE__ */ new Date(), n = t.getHours() < 6 ? "夜深了" : t.getHours() < 12 ? "早上好" : t.getHours() < 18 ? "下午好" : "晚上好", [a, s, o, i] = await Promise.all([
    H("anniv"),
    H("health"),
    H("study"),
    H("remind")
  ]), r = s.filter((k) => k.status !== "归档" && k.status !== "恢复"), c = o.filter((k) => k.status !== "完成"), l = i.filter((k) => Number(k.done) !== 1), p = (await T("SELECT * FROM core_rules WHERE status IN ('待留意','已违反') ORDER BY id ASC")).rows, h = [...a].sort((k, N) => Ae(k) - Ae(N)), d = h.length ? h.map((k) => {
    const N = He(k.date, k.repeat), v = N >= 0 && N <= 3, w = N === 0 ? "就是今天 ♡" : N > 0 ? `还有 ${N} 天` : "已过";
    return `<div class="row${v ? " soon" : ""}"><b>${g(k.name)}</b><span class="badge${v ? " warn" : ""}">${w}</span></div>`;
  }).join("") : '<div class="empty">还没有纪念日</div>', f = r.length ? r.map((k) => `<div class="row warn"><b>${g(k.body_part || k.symptom)}</b><span class="sub">${g(k.symptom)} · ${g(k.status)}</span></div>`).join("") : '<div class="empty">当前没有未恢复的身体记录</div>', E = c.length ? c.map((k) => `<div class="row"><b>${g(k.title)}</b><span class="badge ${k.status === "逾期" ? "warn" : ""}">${g(k.status)}</span></div>`).join("") : '<div class="empty">今天没有待办任务</div>', _ = l.length ? l.map((k) => {
    const N = k.remind_at && new Date(k.remind_at).getTime() <= Date.now();
    return `<div class="row ${N ? "warn" : ""}"><b>${g(k.title)}</b><span class="badge ${N ? "warn" : ""}">${k.remind_at ? P(k.remind_at) : "无时间"}</span></div>`;
  }).join("") : '<div class="empty">今天没有待办提醒</div>', A = p.length ? `<section class="panel rule-alert">
    <div class="panel-head"><h3>🤝 需留意的家规</h3><span class="badge warn">${p.length} 条待跟进</span></div>
    ${p.map((k) => `<div class="row warn"><b>${g(k.title)}</b><span class="badge ${k.status === "已违反" ? "danger" : "warn"}">${g(k.status)}</span></div>`).join("")}
  </section>` : "";
  e.innerHTML = `
    <div class="hero">
      <div class="eyebrow">${n}</div>
      <h1>欢迎回家</h1>
      <p class="sub">${t.getFullYear()} 年 ${t.getMonth() + 1} 月 ${t.getDate()} 日 · 星期${"日一二三四五六"[t.getDay()]} · 这个家此刻的样子</p>
    </div>
    ${A}
    <div class="bento">
      <section class="panel bento-card fridge"><div class="panel-head"><h3>📌 冰箱贴 · 待办</h3></div>${_}</section>
      <section class="panel bento-card medcorner"><div class="panel-head"><h3>🩺 私人医疗角</h3></div>${f}</section>
      <section class="panel bento-card workbench"><div class="panel-head"><h3>🛠 工作台 · 学习</h3></div>${E}</section>
      <section class="panel bento-card anniv"><div class="panel-head"><h3>🎀 纪念日</h3></div>${d}</section>
    </div>
  `;
}
function Ds(e) {
  if (!e) return [];
  let t;
  try {
    t = JSON.parse(e);
  } catch {
    return [];
  }
  return t ? Array.isArray(t) ? t.filter((n) => n && n.path) : t.path ? [t] : [] : [];
}
function Fs(e, t) {
  (Array.isArray(t) ? t : t ? [t] : []).forEach((a) => {
    if (!a || !a.path) return;
    const s = document.createElement("div");
    if (s.className = "b-attach", a.kind === "image") {
      const o = document.createElement("img");
      o.className = "attach-img", o.alt = a.name || "图片", q(o, a.path), s.append(o);
    } else if (a.kind === "video") {
      const o = document.createElement("video");
      o.className = "attach-video", o.controls = !0, Qe(a.path).then((i) => {
        i && (o.src = i);
      }), s.append(o);
    } else {
      const o = document.createElement("a");
      o.className = "attach-file", o.textContent = "📎 " + (a.name || "附件"), o.target = "_blank", Qe(a.path).then((i) => {
        i && (o.href = i);
      }), s.append(o);
    }
    e.append(s);
  });
}
function Is(e) {
  const t = [], n = String(e || "").split(/\r?\n/);
  let a = [];
  const s = () => {
    const o = a.join(`
`).trim();
    o && t.push({ kind: "speech", text: o }), a = [];
  };
  for (const o of n) {
    const i = o.trim();
    /^\s*【动作】/.test(o) ? (s(), t.push({ kind: "action", text: o.replace(/^\s*【动作】/, "").trim() })) : /^\*[^*]+\*$/.test(i) ? (s(), t.push({ kind: "action", text: i.replace(/^\*|\*$/g, "").trim() })) : a.push(o);
  }
  return s(), t;
}
function Hs(e) {
  const t = String(e || ""), n = /【剧情开场：([^｜|】]+)(?:[｜|]([^】]*))?】/g, a = n.exec(t);
  if (!a) return { clean: t.trim(), proposal: null };
  const s = a[1].trim(), o = (a[2] || "").trim();
  return { clean: t.replace(n, "").replace(/\n{3,}/g, `

`).trim(), proposal: s ? { title: s, premise: o } : null };
}
async function kn() {
  return (await T("SELECT * FROM scenes WHERE status='进行中' ORDER BY id DESC LIMIT 1")).rows[0] || null;
}
async function _n(e) {
  u.scene = e, await U({ forceShell: !0 });
}
async function Tn() {
  u.scene = null, await U({ forceShell: !0 });
}
async function Ps(e, t) {
  await T("INSERT INTO scenes (title, premise, sync_memory) VALUES (?,?,1)", [e, t || ""]);
  const n = await kn();
  await _n(n);
}
function Ln(e = {}) {
  const t = document.createElement("div");
  t.className = "modal-back";
  const n = e.fromAgent ? "他提议进入一段剧情" : "开启一段剧情";
  t.innerHTML = `<div class="modal">
    <h3>${n}</h3>
    ${e.fromAgent ? '<p class="modal-sub">他觉得这段情境用对话难以展开，提议进入剧情模式。标题和设定可以再改，确认后才进入。</p>' : ""}
    <div class="form-row"><label>场次标题</label><input id="scene-title" type="text" placeholder="如：雨夜的阳台" value="${g(e.title || "")}"></div>
    <div class="form-row"><label>开场设定（情境、地点、当下氛围，可留空）</label><textarea id="scene-premise" rows="4" placeholder="他和你现在在哪、正在做什么、气氛如何…">${g(e.premise || "")}</textarea></div>
    <div class="actions">
      <button id="scene-cancel">取消</button>
      <button class="primary" id="scene-ok">进入剧情</button>
    </div></div>`, document.querySelector(".app").append(t);
  const a = () => t.remove();
  t.querySelector("#scene-cancel").addEventListener("click", a), t.querySelector("#scene-ok").addEventListener("click", async () => {
    const s = t.querySelector("#scene-title").value.trim(), o = t.querySelector("#scene-premise").value.trim();
    if (!s) {
      x("给这段剧情起个标题");
      return;
    }
    a(), await Ps(s, o);
  }), setTimeout(() => t.querySelector("#scene-title").focus(), 50);
}
async function Us() {
  if (!u.scene) return;
  const e = u.scene.sync_memory === 1 ? 0 : 1;
  await T("UPDATE scenes SET sync_memory=?, updated_at=datetime('now','localtime') WHERE id=?", [e, u.scene.id]), u.scene = { ...u.scene, sync_memory: e }, await U({ forceShell: !0 });
}
async function Bs() {
  u.scene && (await T("UPDATE scenes SET status='已结束', updated_at=datetime('now','localtime') WHERE id=?", [u.scene.id]), u.scene = null, await U({ forceShell: !0 }));
}
// 判定一条是否为上游/网络失败的兜底气泡（非本人发出、内容含失败标记）。
function isFailMsg(m) {
  if (!m || m.role === "user") return false;
  const c = String(m.content || "");
  return c.includes("Failed to fetch") || c.includes("调用失败") || c.includes("调用出错") || c.includes("网络不通");
}
async function doCopy(text) {
  const ok = await copyText(text);
  x(ok ? "已复制 ✓" : "复制失败，请长按选择文字");
}
// 气泡文本复制：双击 / 右键 / 长按触发，不干扰链接点击与文字选择。
function bindCopy(el, text) {
  if (!el) return;
  let pressTimer = null;
  const clear = () => clearTimeout(pressTimer);
  el.addEventListener("dblclick", (e) => { e.preventDefault(); doCopy(text); });
  el.addEventListener("contextmenu", (e) => { e.preventDefault(); doCopy(text); });
  el.addEventListener("touchstart", () => { pressTimer = setTimeout(() => doCopy(text), 480); }, { passive: true });
  el.addEventListener("touchend", clear);
  el.addEventListener("touchmove", clear);
}
function Sn(e, t, n, a, s) {
  const o = document.createDocumentFragment(), i = e.kind || "speech", r = t ? n : s, c = Ds(e.attachment_ref), l = t ? "我" : i === "action" ? "动作" : "他", m = t ? "我" : a;
  // 失败消息折叠分组：由 U() 聚合后传入 { group:true, items:[...] }。
  if (i === "failgroup") {
    const grp = document.createElement("div");
    grp.className = "bubble his fail-group";
    const items = e.items || [];
    grp.innerHTML = `<div class="b-body"><div class="b-role">他</div><button class="fail-toggle" type="button">⚠ ${items.length} 条发送失败消息，点击展开</button><div class="fail-detail hidden"></div></div>`;
    const detail = grp.querySelector(".fail-detail");
    items.forEach((it) => {
      const d = document.createElement("div");
      d.className = "fail-item";
      d.textContent = String(it.content || "");
      detail.append(d);
    });
    grp.querySelector(".fail-toggle").addEventListener("click", () => {
      const open = detail.classList.toggle("hidden");
      grp.querySelector(".fail-toggle").textContent = open ? `⚠ ${items.length} 条发送失败消息，点击展开` : `⚠ ${items.length} 条发送失败消息，点击收起`;
    });
    o.append(grp);
    return o;
  }
  return (!t && i !== "action" ? String(e.content || "").split(/\n\s*\n|\n/).map((d) => d.trim()).filter(Boolean) : [String(e.content || "").trim()]).forEach((d, f) => {
    const E = document.createElement("div");
    E.className = i === "action" ? "bubble his action" : `bubble ${t ? "mine" : "his"}`;
    const _ = r ? '<img class="b-avatar" alt="' + (t ? "我" : "他") + '">' : `<div class="b-avatar placeholder">${g(m.slice(0, 1))}</div>`, A = d ? `<div class="b-text" data-copy="${g(d)}">${md(d)}</div>` : "", k = f === 0 ? `<small class="time">${P(e.created_at)}</small>` : "";
    E.innerHTML = `${_}<div class="b-body"><div class="b-role">${l}</div>${A}${k}</div>`, f === 0 && c.length && Fs(E.querySelector(".b-body"), c);
    const txt = E.querySelector(".b-text");
    txt && bindCopy(txt, d);
    const N = E.querySelector(".b-avatar");
    N && N.tagName === "IMG" && r && q(N, r), o.append(E);
  }), o;
}
const QUICK_PHRASES = ["今天过得怎么样？", "在干嘛呢？", "我想你了", "今天有什么开心的事吗？", "吃饭了吗？", "早点休息，别太累着"];
function renderPhrases() {
  const box = y("quick-phrases");
  if (!box) return;
  box.replaceChildren();
  QUICK_PHRASES.forEach((ph) => {
    const chip = document.createElement("button");
    chip.className = "phrase-chip";
    chip.type = "button";
    chip.textContent = ph;
    chip.addEventListener("click", () => {
      const ta = y("chat-input");
      if (!ta) return;
      ta.value = ta.value.trim() ? ta.value.trimEnd() + " " + ph : ph;
      Nn(); ue(); ta.focus();
    });
    box.append(chip);
  });
}
function applyChatSearch(kw) {
  const list = y("chat-list");
  if (!list) return;
  const bubbles = list.querySelectorAll(".bubble");
  if (!kw) {
    bubbles.forEach((b) => b.classList.remove("search-hidden", "search-hit"));
    return;
  }
  const q = kw.toLowerCase();
  bubbles.forEach((b) => {
    const text = (b.querySelector(".b-text")?.innerText || b.querySelector(".fail-toggle")?.textContent || "").toLowerCase();
    const hit = text.includes(q);
    b.classList.toggle("search-hidden", !hit);
    b.classList.toggle("search-hit", hit);
  });
}
function Nn() {
  const e = y("chat-input");
  e && (e.style.height = "auto", e.style.height = Math.min(e.scrollHeight, 140) + "px");
}
function ue() {
  const e = y("chat-send"), t = y("chat-input");
  if (!e || !t) return;
  const n = t.value.trim().length > 0;
  e.disabled = u.sending, e.classList.toggle("has-text", n), e.textContent = n ? "✈" : "✧", e.title = n ? "发送" : "让他回复";
}
function qs(e, t) {
  const n = y("chat-list");
  if (!n) return;
  const a = window._myAvatarPath || "", s = { kind: "speech", content: e, attachment_ref: t, created_at: (/* @__PURE__ */ new Date()).toISOString() };
  n.append(Sn(s, !0, a, "", "")), n.scrollTop = n.scrollHeight;
}
async function U(e = {}) {
  const t = y("view-chat"), n = !!e.forceShell;
  let a = y("chat-list"), s;
  if (u.scene ? s = (await T("SELECT * FROM (SELECT * FROM scene_turns WHERE scene_id=? ORDER BY created_at DESC, id DESC LIMIT 120) ORDER BY created_at ASC, id ASC", [u.scene.id])).rows : s = (await T("SELECT * FROM (SELECT * FROM chat_history ORDER BY created_at DESC, id DESC LIMIT 80) ORDER BY created_at ASC, id ASC")).rows, !a || n) {
    const l = u.scene ? `
      <div class="scene-bar">
        <div class="scene-meta">
          <b>${g(u.scene.title)}</b>
          <span class="scene-sync ${u.scene.sync_memory === 1 ? "on" : ""}">${u.scene.sync_memory === 1 ? "记忆已同步日常" : "仅剧情存档"}</span>
        </div>
        <div class="scene-ops">
          <button class="ghost small" id="scene-sync-toggle" type="button">${u.scene.sync_memory === 1 ? "断开同步" : "并入日常记忆"}</button>
          <button class="ghost small" id="scene-exit" type="button">退出剧情</button>
          <button class="ghost small danger" id="scene-end" type="button">结束场次</button>
        </div>
      </div>` : "", p = (await T("SELECT * FROM anniversaries")).rows.map((N) => ({ a: N, dl: He(N.date, N.repeat) })).filter((N) => N.dl >= 0 && N.dl <= 3).sort((N, v) => N.dl - v.dl), h = p.length ? `<div class="anniv-ribbon">${p.map(({ a: N, dl: v }) => `<span class="ribbon-item">♡ ${g(N.name)} · ${v === 0 ? "就是今天" : `还有 ${v} 天`}</span>`).join("")}</div>` : "";
    t.replaceChildren(), t.innerHTML = `
      <section class="panel chat-panel">
        ${h}
        ${l}
        <div class="chat-search"><input id="chat-search" type="search" placeholder="搜索聊天记录…" autocomplete="off"></div>
        <div class="chat-list" id="chat-list"></div>
        <div class="attach-tray hidden" id="attach-tray"></div>
        <div class="attach-panel hidden" id="attach-panel"></div>
        <div class="quick-phrases" id="quick-phrases"></div>
        <div class="chat-input">
          <button class="attach-btn" id="chat-attach" type="button" title="附件 / 剧情">＋</button>
          <textarea id="chat-input" name="chat-input" autocomplete="off" rows="1" placeholder="发消息…" maxlength="2000"></textarea>
          <button class="send-btn" id="chat-send" type="button" aria-label="发送"></button>
        </div>
      </section>`, a = y("chat-list");
    const d = await O(), f = t.querySelector(".chat-panel");
    if (f && (f.dataset.bg = d.chat_bg || "default", f.dataset.bubble = d.bubble_style || "default"), d.bg_image_path) {
      f?.classList.add("has-bg-image");
      const N = t.querySelector(".chat-list");
      try {
        const v = await Qe(d.bg_image_path);
        v && N && (N.style.backgroundImage = `url("${v}")`);
      } catch {
      }
    }
    y("chat-send").addEventListener("click", Js);
    const E = y("chat-input");
    E.addEventListener("keydown", (N) => {
      N.key === "Enter" && !N.shiftKey && (N.preventDefault(), xn());
    }), E.addEventListener("input", () => {
      Nn(), ue();
    }), y("chat-attach").addEventListener("click", js), ue();
    const sb = y("chat-search");
    sb && sb.addEventListener("input", () => applyChatSearch(sb.value.trim()));
    renderPhrases();
    const _ = y("scene-sync-toggle");
    _ && _.addEventListener("click", Us);
    const A = y("scene-exit");
    A && A.addEventListener("click", Tn);
    const k = y("scene-end");
    k && k.addEventListener("click", Bs);
  }
  const i = ((await O()).character_name || "他").trim(), r = window._hisAvatarPath || "", c = window._myAvatarPath || "";
  // 连续相同的失败兜底气泡聚合成一个可展开折叠组，避免刷屏。
  const grouped = [];
  let failBuf = [];
  const flushFail = () => { if (failBuf.length) { grouped.push({ kind: "failgroup", items: failBuf }); failBuf = []; } };
  s.forEach((l) => {
    if (isFailMsg(l)) failBuf.push(l); else { flushFail(); grouped.push(l); }
  });
  flushFail();
  a.replaceChildren(), grouped.forEach((l) => {
    const m = l.role === "user";
    a.append(Sn(l, m, c, i, r));
  });
  if (!s.length) {
    const empty = document.createElement("div");
    empty.className = "chat-empty";
    empty.innerHTML = `<div class="chat-empty-ico">💬</div><div class="chat-empty-title">还没有聊天</div><div class="chat-empty-sub">和 ${g(i)} 说点什么吧，日常、心情或者今天发生的事都可以。</div>`;
    a.append(empty);
  }
  a.scrollTop = a.scrollHeight, be(), ue();
  const sbs = y("chat-search");
  sbs && sbs.value.trim() && applyChatSearch(sbs.value.trim());
}
function it(e) {
  return e.type.startsWith("image/") ? "image" : e.type.startsWith("video/") ? "video" : "file";
}
function $t() {
  const e = y("attach-panel");
  e && e.classList.add("hidden");
}
function js() {
  const e = y("attach-panel");
  if (e) {
    if (!e.classList.contains("hidden")) {
      $t();
      return;
    }
    e.innerHTML = `<div class="attach-grid wechat-grid">
    <button class="panel-item" data-act="media" type="button"><span class="attach-icon">📷</span><span class="attach-label">相册 / 拍摄</span></button>
    <button class="panel-item" data-act="file" type="button"><span class="attach-icon">📄</span><span class="attach-label">发送文件</span></button>
    <button class="panel-item" data-act="scene" type="button"><span class="attach-icon">🎭</span><span class="attach-label">${u.scene ? "退出剧情" : "剧情模式"}</span></button>
  </div>`, e.classList.remove("hidden"), e.querySelectorAll("[data-act]").forEach((t) => {
      t.addEventListener("click", () => {
        const n = t.dataset.act;
        if ($t(), n === "scene") {
          Ys();
          return;
        }
        ja(n === "media" ? "image/*,video/*" : ".pdf,.doc,.docx,.txt,.md,.zip,.csv", !0).then((s) => {
          s && s.length && Ws(s);
        });
      });
    });
  }
}
async function Ys() {
  if (u.scene) {
    await Tn();
    return;
  }
  const e = await kn();
  e ? await _n(e) : Ln();
}
function Ws(e) {
  const t = e;
  u.pendingFiles.push(...t), be();
}
function be() {
  const e = y("attach-tray");
  if (!e) return;
  const t = u.pendingFiles;
  if (!t.length) {
    e.classList.add("hidden"), e.innerHTML = "";
    return;
  }
  e.classList.remove("hidden"), e.innerHTML = "", t.forEach((n, a) => {
    const s = document.createElement("div");
    s.className = "attach-item";
    let o;
    it(n) === "image" ? o = `<img class="attach-thumb" src="${URL.createObjectURL(n)}" alt="">` : it(n) === "video" ? o = '<div class="attach-thumb file-thumb">🎬</div>' : o = '<div class="attach-thumb file-thumb">📎</div>', s.innerHTML = `${o}<span class="attach-name" title="${g(n.name)}">${g(n.name)}</span>
      <button class="attach-remove" data-idx="${a}" type="button" title="移除">×</button>`, e.append(s);
  }), e.querySelectorAll(".attach-remove").forEach((n) => {
    n.addEventListener("click", () => {
      const a = Number(n.dataset.idx);
      u.pendingFiles.splice(a, 1), be();
    });
  });
}
async function Xs() {
  if (!u.pendingFiles.length) return null;
  const e = [];
  for (const t of u.pendingFiles) {
    const n = it(t), a = t.name.replace(/[^\w.\-一-龥]/g, "_"), s = `chat/${Date.now()}-${a}`, o = await mt(s, t);
    e.push({ kind: n, path: o.path || s, name: t.name });
  }
  return u.pendingFiles = [], be(), JSON.stringify(e);
}
function Js() {
  const e = y("chat-input");
  e && (e.value.trim().length > 0 ? xn() : Gs());
}
async function Vs() {
  return (u.scene ? (await T("SELECT role FROM scene_turns WHERE scene_id=? ORDER BY created_at DESC, id DESC LIMIT 1", [u.scene.id])).rows : (await T("SELECT role FROM chat_history ORDER BY created_at DESC, id DESC LIMIT 1")).rows)[0]?.role || "";
}
async function xn() {
  const e = y("chat-input"), t = e.value.trim();
  if (!t && !u.pendingFiles.length || u.sending) return;
  const n = !!u.scene, a = n && u.scene.sync_memory === 1;
  let s = null;
  try {
    s = await Xs();
  } catch (o) {
    x("附件上传失败：" + (o.message || "请重试"));
    return;
  }
  n ? (await T("INSERT INTO scene_turns (scene_id, role, kind, content) VALUES (?,?,?,?)", [u.scene.id, "user", "speech", t]), a && await T("INSERT INTO chat_history (role, content, attachment_ref) VALUES (?,?,?)", ["user", t, s])) : await T("INSERT INTO chat_history (role, content, attachment_ref) VALUES (?,?,?)", ["user", t, s]), t && qs(t, s), e.value = "", Nn(), ue(), be();
}
async function Gs() {
  const e = y("chat-input"), t = y("chat-send");
  if (u.sending) return;
  const n = await Vs();
  if (n === "assistant" || n === "his") {
    x("暂时没有新消息要回");
    return;
  }
  const a = !!u.scene, s = a && u.scene.sync_memory === 1, i = (u.scene ? (await T("SELECT content FROM scene_turns WHERE scene_id=? AND role=? ORDER BY created_at DESC, id DESC LIMIT 1", [u.scene.id, "user"])).rows : (await T("SELECT content FROM chat_history WHERE role=? ORDER BY created_at DESC, id DESC LIMIT 1", ["user"])).rows)[0]?.content || "";
  u.sending = !0, e.disabled = !0, t.disabled = !0;
  const r = y("chat-list"), c = document.createElement("div");
  c.className = "bubble his loading", c.innerHTML = '<div class="b-role">他</div><div class="b-text typing"><span></span><span></span><span></span></div>', r.append(c), r.scrollTop = r.scrollHeight;
  const l = await O();
  let m, p = [];
  if (!W(l).base || !W(l).model)
    m = "（模型接口未配置：先在「设置」里填好 API 地址、密钥和模型名，他才能回复。）", c.remove();
  else {
    let d = null;
    try {
      const f = await mn(l, i);
      d = ps(r, window._hisAvatarPath);
      const E = await hs(f, d);
      m = E.reply || "（接口返回为空）", p = E.actions || [], c.remove();
    } catch {
      d && d.discard();
      try {
        const E = await ws(l, i);
        m = E.reply, p = E.actions || [];
      } catch (E) {
        m = "（调用失败：" + Y(E) + "。可在「设置」里检查地址、密钥和模型。）";
      }
      c.remove();
    }
  }
  let h = null;
  if (!a) {
    const d = Hs(m);
    m = d.clean, h = d.proposal;
  }
  if (a) {
    const d = Is(m);
    for (const f of d)
      await T("INSERT INTO scene_turns (scene_id, role, kind, content) VALUES (?,?,?,?)", [u.scene.id, "his", f.kind, f.text]);
    s && await T("INSERT INTO chat_history (role, content) VALUES (?,?)", ["assistant", m]);
  } else
    await T("INSERT INTO chat_history (role, content) VALUES (?,?)", ["assistant", m]);
  try {
    if (!a || s) {
      const d = Number(l.digest_every), f = Number.isFinite(d) && l.digest_every !== "" ? d : 6;
      if (f > 0) {
        const E = Number((await O()).pending_digest) || 0;
        E + 1 >= f ? (await F({ pending_digest: "0" }), fn(l).then((_) => {
          (_.added || _.merged) && x(`已整理记忆：新增 ${_.added} 条 · 合并 ${_.merged} 条`);
        }).catch(() => {
        }), bn(l).catch(() => {
        })) : await F({ pending_digest: String(E + 1) });
      }
    }
  } catch {
  }
  u.sending = !1, e.value = "", e.disabled = !1, t.disabled = !1, ue(), await U(), await vs(p), ys(p), h && !u.scene && setTimeout(() => Ln({ fromAgent: !0, title: h.title, premise: h.premise }), 200);
}
const _e = { 事实: "#8fb7d9", 偏好: "#d9b26a", 约定: "#9db98a", 情绪事件: "#e0927c", 注意事项: "#b49bd1" };
async function Pe() {
  const e = await T("SELECT * FROM memory_items ORDER BY pinned DESC, importance DESC, created_at DESC");
  return u.cache.memlib = e.rows, e.rows;
}
function At(e) {
  return String(e.tags || "").split(/[,，]/).map((t) => t.trim().toLowerCase()).filter(Boolean);
}
const Ct = "http://www.w3.org/2000/svg";
async function Rt(e) {
  const n = ((await O()).character_name || "他").trim(), a = y("mem-detail-body"), s = _e[e.kind] || "var(--sub)", o = (e.tags || "").split(/[,，]/).map((c) => c.trim()).filter(Boolean), i = [
    e.kind ? `<span class="badge kind" style="color:${s};border-color:${s}">${g(e.kind)}</span>` : "",
    e.emotion_tag ? `<span class="badge warn">${g(e.emotion_tag)}</span>` : "",
    e.pain_tag ? `<span class="badge danger">${g(e.pain_tag)}</span>` : "",
    ...o.map((c) => `<span class="tag mini">${g(c)}</span>`)
  ].join(""), r = [e.date || P(e.created_at)];
  Number(e.pinned) === 1 && r.push("珍藏"), e.updated_at && e.created_at && e.updated_at !== e.created_at && r.push("你已修改"), a.innerHTML = `
    <div class="mem-detail-tags">${i}</div>
    <h3 class="mem-detail-title">${g(e.title)}</h3>
    <div class="mem-detail-sign"><span class="b-avatar placeholder">${g(n.slice(0, 1))}</span><span>${g(n)} 的记忆</span></div>
    ${e.content ? `<p class="mem-detail-text">${g(e.content)}</p>` : '<p class="sub">（没有留下详情）</p>'}
    <div class="mem-detail-meta">${r.map(g).join(" · ")}</div>
    <div class="mem-detail-ops">
      <button class="ghost" id="mem-detail-back" type="button">‹ 返回</button>
      <button class="primary" id="mem-detail-edit" type="button">修改这枚记忆</button>
      <button class="ghost danger" id="mem-detail-del" type="button">删除</button>
    </div>`, y("mem-modal").classList.remove("hidden"), y("mem-detail-back").onclick = Te, y("mem-detail-edit").onclick = () => {
    Te(), j("memlib", e);
  }, y("mem-detail-del").onclick = () => {
    Te(), fe("memlib", e);
  };
}
function Te() {
  const e = y("mem-modal");
  e && e.classList.add("hidden");
}
async function zs() {
  const e = await O();
  if (!W(e).base || !W(e).model) {
    x("模型接口未配置，先在设置里填好 API 地址和模型");
    return;
  }
  x("正在从对话整理记忆…");
  try {
    const t = await fn(e);
    await bn(e), t.empty && !t.added && !t.merged ? x("本轮对话没提炼出可长期记住的内容") : x(`整理完成：新增 ${t.added} 条 · 合并 ${t.merged} 条`), G();
  } catch (t) {
    x("整理失败：" + Y(t));
  }
}
async function Ks() {
  const e = await O();
  if (!W(e).base || !W(e).model) {
    x("模型接口未配置，先在设置里填好 API 地址和模型");
    return;
  }
  x("正在整理阶段小结…");
  try {
    const t = await gs(e);
    x(t.saved ? "阶段小结已生成 ✓" : "对话还太少，先多聊一些再小结"), G();
  } catch (t) {
    x("小结失败：" + Y(t));
  }
}
async function G() {
  const e = y("view-memory");
  e.replaceChildren();
  const t = await Pe(), n = Q("memlib"), a = await O(), s = (a.character_name || "tony").trim(), o = a.avatar_path || window._hisAvatarPath || "", i = document.createElement("section");
  i.className = "panel memory-hero", i.innerHTML = `<div class="memory-hero-kicker">A CONSTELLATION OF US</div>
    <h2>被记住的你</h2>
    <p class="sub">${g(s)} 眼中的珍贵片段 · ${t.length} 枚</p>`, e.append(i);
  const r = document.createElement("div");
  r.className = "mem-filter-bar";
  const c = document.createElement("input");
  c.className = "mem-search", c.type = "search", c.placeholder = "搜标题、内容或标签…", c.value = u.memQuery, c.addEventListener("input", () => {
    u.memQuery = c.value.trim(), u.memPage = 1, G();
  });
  const l = document.createElement("div");
  if (l.className = "mem-chips", ["全部", ...Object.keys(_e)].forEach((v) => {
    const w = document.createElement("button");
    w.type = "button", w.className = "mem-chip" + (u.memKind === v ? " active" : ""), w.textContent = v, w.addEventListener("click", () => {
      u.memKind = v, u.memPage = 1, G();
    }), l.append(w);
  }), r.append(c, l), e.append(r), n) {
    const v = document.createElement("div");
    v.className = "list-head memory-tools";
    const w = document.createElement("button");
    w.className = "primary small", w.textContent = "＋ 新增记忆", w.addEventListener("click", () => j("memlib", null));
    const L = document.createElement("button");
    L.className = "ghost small", L.textContent = "⟳ 整理近期对话", L.addEventListener("click", zs);
    const b = document.createElement("button");
    b.className = "ghost small", b.textContent = "✎ 生成阶段小结", b.addEventListener("click", Ks), v.append(w, L, b), e.append(v);
  }
  const m = u.memQuery.toLowerCase(), p = t.filter((v) => u.memKind !== "全部" && v.kind !== u.memKind ? !1 : m ? [v.title, v.content, v.tags, v.emotion_tag, v.pain_tag].filter(Boolean).join(" ").toLowerCase().includes(m) : !0);
  if (!p.length) {
    const v = document.createElement("div");
    v.className = "empty", v.textContent = t.length ? "没有匹配的记忆，换个分类或关键词试试。" : "还没有记忆。聊过的内容会自动沉淀到这里，也可以手动新增第一条。", e.append(v);
    return;
  }
  const h = 12, d = Math.max(1, Math.ceil(p.length / h));
  u.memPage > d && (u.memPage = d), u.memPage < 1 && (u.memPage = 1);
  const f = p.slice((u.memPage - 1) * h, u.memPage * h), E = document.createElement("div");
  E.className = "mem-orbit";
  const _ = document.createElement("div");
  if (_.className = "orbit-center", _.innerHTML = o ? '<img class="orbit-center-img" alt="' + g(s) + '">' : `<div class="orbit-center-placeholder">${g(s.slice(0, 1))}</div>`, o) {
    const v = _.querySelector(".orbit-center-img");
    v && q(v, o);
  }
  const A = document.createElement("div");
  A.className = "orbit-center-name", A.textContent = s, _.append(A), E.append(_);
  const k = f.length;
  f.forEach((v, w) => {
    const L = w / k * 2 * Math.PI - Math.PI / 2, b = 50 + 37.5 * Math.cos(L), R = 50 + 37.5 * Math.sin(L), C = _e[v.kind] || "var(--sub)", S = document.createElement("button");
    S.type = "button", S.className = "orbit-dot", S.style.left = b + "%", S.style.top = R + "%", S.style.setProperty("--dot-color", C), S.title = v.title || "", S.innerHTML = `<span class="orbit-dot-label">${g((v.title || "").slice(0, 2))}</span>`, S.addEventListener("click", () => Rt(v)), E.append(S);
  }), e.append(E);
  const N = document.createElement("div");
  if (N.className = "mem-manage-list", f.forEach((v) => {
    const w = _e[v.kind] || "var(--sub)", L = document.createElement("button");
    L.type = "button", L.className = "mem-manage-item";
    const b = [v.kind, v.emotion_tag, v.pain_tag].filter(Boolean).join(" · "), R = v.created_at ? " · " + P(v.created_at) : "";
    L.innerHTML = `
      <span class="mem-dot" style="--dot-color:${w}"></span>
      <span class="mem-manage-main">
        <span class="mem-manage-title">${g(v.title || "（无标题）")}</span>
        <span class="mem-manage-meta">${g(b)}${R}</span>
      </span>`, L.addEventListener("click", () => Rt(v)), N.append(L);
  }), e.append(N), d > 1) {
    const v = document.createElement("div");
    v.className = "pager";
    const w = document.createElement("button");
    w.className = "ghost small", w.textContent = "‹ 上一页", w.disabled = u.memPage <= 1, w.addEventListener("click", () => {
      u.memPage--, G();
    });
    const L = document.createElement("span");
    L.className = "pager-info", L.textContent = `${u.memPage} / ${d}`;
    const b = document.createElement("button");
    b.className = "ghost small", b.textContent = "下一页 ›", b.disabled = u.memPage >= d, b.addEventListener("click", () => {
      u.memPage++, G();
    }), v.append(w, L, b), e.append(v);
  }
}
async function Qs(e) {
  const n = (await T("SELECT * FROM persona_proposals WHERE id = ?", [e])).rows[0];
  if (!n) return;
  const s = ((await O()).system_prompt || "") + `
【他提议并经你确认的自我调整】
` + n.proposal + (n.reason ? `
理由：${n.reason}` : "");
  await F({ system_prompt: s }), await T("UPDATE persona_proposals SET status='approved', resolved_at=datetime('now','localtime') WHERE id=?", [e]), x("已采纳并写入人设 ✓"), D();
}
async function Zs(e) {
  await T("UPDATE persona_proposals SET status='rejected', resolved_at=datetime('now','localtime') WHERE id=?", [e]), D();
}
async function eo(e) {
  const t = await T("SELECT * FROM persona_proposals WHERE status = ? ORDER BY created_at DESC", ["pending"]), n = document.createElement("section");
  if (n.className = "panel", n.innerHTML = '<div class="panel-head"><h3>待确认的人设调整</h3><span class="badge muted">他提议改自己的性格 / 设定，需你点头才生效</span></div>', !t.rows.length) {
    const a = document.createElement("div");
    a.className = "empty", a.textContent = "还没有待确认的提议。他若想调整自己，会先放在这里，由你决定要不要写进人设。", n.append(a), e.append(n);
    return;
  }
  t.rows.forEach((a) => {
    const s = document.createElement("div");
    s.className = "card diary-card", s.innerHTML = `<div class="card-main">
      <p class="sub">${g(a.proposal)}</p>
      ${a.reason ? `<p class="sub advice">理由：${g(a.reason)}</p>` : ""}
      <small class="time">${P(a.created_at)}</small>
    </div>`;
    const o = document.createElement("div");
    o.className = "card-ops";
    const i = document.createElement("button");
    i.className = "primary small", i.textContent = "采纳", i.addEventListener("click", () => Qs(a.id));
    const r = document.createElement("button");
    r.className = "ghost small danger", r.textContent = "拒绝", r.addEventListener("click", () => Zs(a.id)), o.append(i, r), s.append(o), n.append(s);
  }), e.append(n);
}
const devStatusMeta = {
  pending: { label: "待审批", cls: "muted" },
  approved: { label: "已批准 · 待部署", cls: "warn" },
  rejected: { label: "已驳回", cls: "danger" },
  applied: { label: "已应用", cls: "ok" },
  failed: { label: "部署失败", cls: "danger" }
};
async function devPanel(e) {
  e.replaceChildren();
  const head = document.createElement("div");
  head.className = "perm-head", head.innerHTML = '<div class="panel-head"><h3>后端改动补丁</h3><span class="badge muted">他起草的源码改动先入队；你点头后才受控编译部署，不会直接改运行中的服务</span></div>';
  e.append(head);
  let list = [];
  try {
    const resp = await Ie("/api/dev/patches", { method: "GET" });
    if (!resp.ok) throw new Error("补丁列表读取失败");
    const out = await resp.json();
    list = out.patches || [];
  } catch (err) {
    const empty = document.createElement("div");
    empty.className = "empty", empty.textContent = "后端暂时连不上，补丁列表加载失败。", e.append(empty);
    return;
  }
  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "empty", empty.textContent = "还没有后端改动补丁。他若想改后端，会先把改动放在这里，由你审批。", e.append(empty);
    return;
  }
  list.forEach((p) => {
    const meta = devStatusMeta[p.status] || { label: p.status, cls: "muted" };
    const card = document.createElement("div");
    card.className = "card diary-card";
    const main = document.createElement("div");
    main.className = "card-main";
    main.innerHTML = `<b>${g(p.title)}</b><p class="sub">目标文件：${g(p.target_file)}</p>${p.description ? `<p class="sub advice">${g(p.description)}</p>` : ""}<small class="time">${P(p.created_at)}</small>`;
    card.append(main);
    const body = document.createElement("div");
    body.className = "dev-patch-body";
    if (p.old_content) body.insertAdjacentHTML("beforeend", `<div class="dev-patch-col"><span class="sub">改动前</span><pre>${g(p.old_content)}</pre></div>`);
    if (p.new_content) body.insertAdjacentHTML("beforeend", `<div class="dev-patch-col"><span class="sub">改动后</span><pre>${g(p.new_content)}</pre></div>`);
    if (p.note) body.insertAdjacentHTML("beforeend", `<p class="sub advice">审批备注：${g(p.note)}</p>`);
    if (p.result) body.insertAdjacentHTML("beforeend", `<p class="sub">部署结果：${g(p.result)}</p>`);
    card.append(body);
    const ops = document.createElement("div");
    ops.className = "card-ops";
    const badge = document.createElement("span");
    badge.className = `badge ${meta.cls}`, badge.textContent = meta.label, ops.append(badge);
    if (p.status === "pending") {
      const ok = document.createElement("button");
      ok.className = "primary small", ok.textContent = "批准并部署", ok.addEventListener("click", () => devDecision(p.id, "approve"));
      const no = document.createElement("button");
      no.className = "ghost small danger", no.textContent = "驳回", no.addEventListener("click", () => devDecision(p.id, "reject"));
      ops.append(ok, no);
    }
    card.append(ops), e.append(card);
  });
}
async function devDecision(id, decision) {
  try {
    const resp = await Ie(`/api/dev/patches/${id}/decision`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision }) });
    const out = await resp.json().catch(() => ({}));
    if (!resp.ok || out.ok === false) throw new Error(out.message || "操作失败");
    x(decision === "approve" ? "已批准，补丁进入待部署" : "已驳回该补丁");
    D();
  } catch (err) {
    x(err.message || "操作失败，请重试");
  }
}
function rt(e, t) {
  e.replaceChildren();
  const n = document.createElement("div");
  n.className = "perm-head", n.innerHTML = '<div class="panel-head"><h3>放权白名单</h3><span class="badge muted">他能改什么 · 三档清单 · 每项可开关、可调档位</span></div><p class="sub">后续新增的功能会自动登记到这份清单里。「可改但要问我」的项目，他先提议、你点头才落库；「不能改」的项目锁着碰不到。</p>', e.append(n), gt.forEach((a) => {
    const s = pt.filter((r) => t[r.key].tier === a.key), o = document.createElement("div");
    o.className = `perm-tier tier-${a.key}`, o.innerHTML = `<div class="perm-tier-head"><b>${a.label}</b><span class="sub">${a.desc}</span></div>`;
    const i = document.createElement("div");
    if (i.className = "perm-items", !s.length) {
      const r = document.createElement("div");
      r.className = "empty", r.textContent = "这一档暂时没有项目。", i.append(r);
    }
    s.forEach((r) => {
      const c = t[r.key], l = document.createElement("div");
      l.className = "perm-item" + (c.on ? "" : " off");
      const m = gt.map((d) => `<option value="${d.key}" ${d.key === c.tier ? "selected" : ""}>${d.label}</option>`).join("");
      l.innerHTML = `
        <label class="perm-switch" title="${c.on ? "收回这项放权" : "放开这项放权"}">
          <input type="checkbox" class="perm-on" ${c.on ? "checked" : ""}>
        </label>
        <div class="perm-info"><b>${g(r.label)}</b><p class="sub">${g(r.desc)}</p></div>
        <select class="perm-tier-sel" title="调整档位">${m}</select>`;
      const p = l.querySelector(".perm-on"), h = l.querySelector(".perm-tier-sel");
      p.addEventListener("change", async () => {
        await kt(r.key, { on: p.checked }), x(p.checked ? `已放开「${r.label}」` : `已收回「${r.label}」`);
        const d = Ne(await O());
        rt(e, d);
      }), h.addEventListener("change", async () => {
        await kt(r.key, { tier: h.value }), x(`「${r.label}」已调整档位 ✓`);
        const d = Ne(await O());
        rt(e, d);
      }), i.append(l);
    }), o.append(i), e.append(o);
  });
}
async function Ot(e, t) {
  const n = await O(), a = J(n), s = a.findIndex((o) => o.name === e);
  s < 0 || (a[s] = t(a[s]), await F({ api_profiles: JSON.stringify(a) }));
}
async function to(e, t) {
  const n = J(t), a = t.active_profile || "", s = (i, r, c) => {
    u.connView = i, r !== void 0 && (u.connCategory = r), c !== void 0 && (u.connProfile = c), D();
  }, o = () => {
    const i = {};
    return Ee.forEach((r) => {
      i[r.key] = 0;
    }), n.forEach((r) => le(r).forEach((c) => {
      const l = _t(c);
      i[l] = (i[l] || 0) + 1;
    })), i;
  };
  if (u.connView === "cat") {
    const i = document.createElement("div");
    i.className = "conn-subhead", i.innerHTML = '<h4>模型接入</h4><span class="sub">选择模型类型，管理对应的中转站与已接入模型</span>', e.append(i);
    const r = o(), c = document.createElement("div");
    c.className = "conn-cat-list", Ee.forEach((l) => {
      const m = document.createElement("button");
      m.type = "button", m.className = "settings-row conn-cat-row", m.innerHTML = `<span class="settings-row-icon">${l.icon}</span>
        <span class="settings-row-main"><span class="settings-row-label">${g(l.label)}</span><span class="settings-row-desc">${g(l.desc)}</span></span>
        <span class="conn-cat-count">${r[l.key] || 0} 个已连接</span>
        <span class="settings-row-arrow">›</span>`, m.addEventListener("click", () => s("list", l.key, null)), c.append(m);
    }), e.append(c);
    return;
  }
  if (u.connView === "list") {
    const i = Ee.find((l) => l.key === u.connCategory) || Ee[0], r = document.createElement("button");
    r.type = "button", r.className = "ghost small conn-back", r.textContent = "‹ 返回模型接入", r.addEventListener("click", () => s("cat")), e.append(r);
    const c = document.createElement("div");
    if (c.className = "conn-detail-title", c.innerHTML = `<h4>${i.icon} ${g(i.label)}</h4>`, e.append(c), i.key === "basic") {
      if (n.length) {
        const m = document.createElement("div");
        m.className = "conn-profile-list", n.forEach((p) => {
          const h = le(p), d = document.createElement("button");
          d.type = "button", d.className = "conn-profile-row" + (p.name === a ? " active" : ""), d.innerHTML = `<span class="conn-profile-name">${g(p.name)}</span>
            <span class="conn-profile-meta">${g(p.base || "")} · ${h.length} 个模型${p.name === a ? " · 使用中" : ""}</span>
            <span class="conn-profile-arrow">›</span>`, d.addEventListener("click", () => s("profile", i.key, p.name)), m.append(d);
        }), e.append(m);
      } else {
        const m = document.createElement("div");
        m.className = "empty", m.textContent = "还没有保存的中转站。点下方「新建 API」填地址、密钥并拉取模型。", e.append(m);
      }
      const l = document.createElement("button");
      l.type = "button", l.className = "primary small conn-new-btn", l.textContent = "＋ 新建 API", l.addEventListener("click", () => s("new", i.key)), e.append(l);
    } else {
      const l = [];
      if (n.forEach((m) => Tt(m).forEach((p) => {
        _t(p) === i.key && l.push({ model: p, profile: m, on: le(m).includes(p) });
      })), l.length) {
        const m = document.createElement("div");
        m.className = "conn-model-list", l.forEach((p) => {
          const h = document.createElement("label");
          h.className = "conn-model-item" + (p.on ? " checked" : ""), h.innerHTML = `<span>${g(p.model)}</span><span class="conn-model-src">${g(p.profile.name)}</span>`, h.addEventListener("click", (d) => {
            d.preventDefault(), s("profile", i.key, p.profile.name);
          }), m.append(h);
        }), e.append(m);
      } else {
        const m = document.createElement("div");
        m.className = "empty", m.textContent = "这个分类下还没有模型。可在基本模型的中转站里拉取后接入，或新建 API。", e.append(m);
      }
    }
    return;
  }
  if (u.connView === "profile") {
    const i = n.find((C) => C.name === u.connProfile);
    if (!i) {
      s("list", u.connCategory);
      return;
    }
    const r = Tt(i);
    let c = le(i), l = u.connQuery || "";
    const m = document.createElement("button");
    m.type = "button", m.className = "ghost small conn-back", m.textContent = "‹ 返回列表", m.addEventListener("click", () => {
      u.connQuery = "", s("list", u.connCategory);
    }), e.append(m);
    const p = document.createElement("div");
    p.className = "conn-detail-title", p.innerHTML = `<h4>${g(i.name)}</h4>${i.name === a ? '<span class="badge accent">使用中</span>' : ""}`, e.append(p);
    const h = document.createElement("div");
    h.className = "conn-info", h.innerHTML = `
      <div class="form-row"><label>名称（可选）</label><input type="text" id="prof-name" value="${g(i.name)}"></div>
      <div class="form-row"><label>服务地址</label><input type="text" id="prof-base" value="${g(i.base || "")}" placeholder="https://…/v1"></div>
      <div class="form-row"><label>API Key</label><input type="password" id="prof-key" value="${g(i.key || "")}" autocomplete="new-password"></div>`, e.append(h);
    const d = document.createElement("div");
    d.className = "conn-model-tool", d.innerHTML = `<input type="text" id="prof-query" placeholder="输入模型名称搜索" value="${g(l)}">
      <span class="conn-model-count">${c.length ? "当前：" + g(c[0]) : "未选模型"}</span>`;
    e.append(d);
    const E = document.createElement("div");
    E.className = "conn-model-list", e.append(E);
    const _ = async (C) => {
      await Ot(i.name, (S) => ({ ...S, ...C }));
    }, A = () => {
      E.replaceChildren();
      const C = r.filter((S) => !l || S.toLowerCase().includes(l.toLowerCase()));
      if (!C.length) {
        const S = document.createElement("p");
        S.className = "sub", S.textContent = r.length ? "没有匹配的模型" : "还没有模型，先点「拉取模型」。", E.append(S);
        return;
      }
      C.forEach((S) => {
        const M = c.includes(S), I = document.createElement("label");
        I.className = "conn-model-item" + (M ? " checked" : ""), I.innerHTML = `<input type="radio" name="prof-model" ${M ? "checked" : ""}> <span>${g(S)}</span>`, I.querySelector("input").addEventListener("change", async (ve) => {
          c = ve.target.checked ? [S] : [];
          await _({ models: c, allModels: r, model: c[0] || "" }), D();
        }), E.append(I);
      });
    };
    A(), h.querySelector("#prof-name").addEventListener("change", async (C) => {
      const S = C.target.value.trim();
      if (!(!S || S === i.name)) {
        if (J(await O()).some((M) => M.name === S)) {
          x("已存在同名中转站");
          return;
        }
        await Ot(i.name, (M) => ({ ...M, name: S })), a === i.name && await F({ active_profile: S }), u.connProfile = S, x("名称已改 ✓"), D();
      }
    }), e.querySelector("#prof-query").addEventListener("input", (C) => {
      u.connQuery = C.target.value, l = C.target.value, A();
    });
    const N = document.createElement("button");
    N.type = "button", N.className = "ghost small", N.textContent = "拉取模型", N.addEventListener("click", async () => {
      const C = e.querySelector("#prof-base").value.trim(), S = e.querySelector("#prof-key").value.trim();
      N.disabled = !0, N.textContent = "拉取中…";
      try {
        const M = await ge(C, S), I = [.../* @__PURE__ */ new Set([...r, ...M])], ve = le(n.find((re) => re.name === i.name) || i).filter((re) => I.includes(re));
        await _({
          base: C,
          key: S,
          allModels: I,
          models: ve,
          model: i.model && I.includes(i.model) ? i.model : ve[0] || I[0] || ""
        }), x(`已拉取 ${M.length} 个模型 ✓`), D();
      } catch (M) {
        x("拉取失败：" + Y(M)), N.disabled = !1, N.textContent = "拉取模型";
      }
    });
    const v = document.createElement("button");
    v.type = "button", v.className = "ghost small", v.textContent = "测试连接", v.addEventListener("click", async () => {
      const C = e.querySelector("#prof-base").value.trim(), S = e.querySelector("#prof-key").value.trim();
      v.disabled = !0, v.textContent = "测试中…";
      try {
        await ge(C, S), x("连接成功 ✓");
      } catch (M) {
        x("连接失败：" + Y(M));
      }
      v.disabled = !1, v.textContent = "测试连接";
    });
    const w = document.createElement("button");
    w.type = "button", w.className = "ghost small", w.textContent = "保存地址 / 密钥", w.addEventListener("click", async () => {
      const C = e.querySelector("#prof-base").value.trim(), S = e.querySelector("#prof-key").value.trim();
      await _({ base: C, key: S }), x("连接信息已保存 ✓"), D();
    });
    const L = document.createElement("div");
    L.className = "actions";
    const b = document.createElement("button");
    b.type = "button", b.className = "ghost small", b.textContent = i.name === a ? "当前使用中" : "设为当前使用", b.disabled = i.name === a, b.addEventListener("click", async () => {
      await F({ active_profile: i.name }), await U(), D();
    });
    const R = document.createElement("button");
    R.type = "button", R.className = "ghost small danger", R.textContent = "删除中转站", R.addEventListener("click", async () => {
      if (!await ie(`确定删除中转站「${i.name}」吗？仅删除配置，不影响聊天记录。`, "删除中转站")) return;
      const S = J(await O()).filter((M) => M.name !== i.name);
      await F({ api_profiles: JSON.stringify(S), active_profile: a === i.name ? "" : a }), x("已删除"), s("list", u.connCategory);
    }), L.append(b, R), e.append(N, v, w, L);
    return;
  }
  if (u.connView === "new") {
    const i = document.createElement("button");
    i.type = "button", i.className = "ghost small conn-back", i.textContent = "‹ 取消，返回列表", i.addEventListener("click", () => s("list", u.connCategory)), e.append(i), e.insertAdjacentHTML("beforeend", `
      <div class="form-row"><label>名称（可选）</label><input type="text" id="new-name" placeholder="如：启明星、橘子汽水"></div>
      <div class="form-row"><label>服务地址</label><input type="text" id="new-base" placeholder="https://…/v1"></div>
      <div class="form-row"><label>API Key</label><input type="password" id="new-key" autocomplete="new-password" placeholder="sk-…"></div>`);
    const r = document.createElement("button");
    r.type = "button", r.className = "ghost small", r.textContent = "拉取模型";
    const c = document.createElement("div");
    c.className = "conn-model-list conn-new-models";
    let l = [], m = [];
    r.addEventListener("click", async () => {
      const d = y("#new-base").value.trim(), f = y("#new-key").value.trim();
      if (!d || !f) {
        x("请先填地址和密钥再拉取模型");
        return;
      }
      r.disabled = !0, r.textContent = "拉取中…";
      try {
        m = await ge(d, f), l = m.slice(0, 1), c.replaceChildren(), m.forEach((E, ix) => {
          const _ = document.createElement("label");
          const on = ix === 0;
          _.className = "conn-model-item" + (on ? " checked" : ""), _.innerHTML = `<input type="radio" name="new-model" ${on ? "checked" : ""}> <span>${g(E)}</span>`, _.querySelector("input").addEventListener("change", (A) => {
            l = A.target.checked ? [E] : [];
          }), c.append(_);
        }), x(`已拉取 ${m.length} 个模型，选择要使用的那一个 ✓`);
      } catch (E) {
        x("拉取失败：" + Y(E));
      } finally {
        r.disabled = !1, r.textContent = "拉取模型";
      }
    });
    const p = document.createElement("button");
    p.type = "button", p.className = "ghost small", p.textContent = "测试连接", p.addEventListener("click", async () => {
      const d = y("#new-base").value.trim(), f = y("#new-key").value.trim();
      p.disabled = !0, p.textContent = "测试中…";
      try {
        await ge(d, f), x("连接成功 ✓");
      } catch (E) {
        x("连接失败：" + Y(E));
      }
      p.disabled = !1, p.textContent = "测试连接";
    }), e.append(r, p, c);
    const h = document.createElement("button");
    h.type = "button", h.className = "primary small", h.textContent = "保存", h.addEventListener("click", async () => {
      const d = y("#new-name").value.trim() || "中转站 " + (J(await O()).length + 1), f = y("#new-base").value.trim(), E = y("#new-key").value.trim();
      if (!f || !E) {
        x("请填写地址和密钥");
        return;
      }
      const _ = await O(), A = J(_);
      if (A.some((k) => k.name === d)) {
        x("已存在同名中转站");
        return;
      }
      A.push({ name: d, base: f, key: E, allModels: m.length ? m : l, models: l, model: l[0] || "" }), await F({ api_profiles: JSON.stringify(A), active_profile: d }), x("新中转站已保存 ✓"), s("list", "basic");
    }), e.append(h), e.insertAdjacentHTML("beforeend", '<p class="sub conn-pull-hint">拉取地址：/v1/models</p>');
  }
}
async function no(e, t) {
  const n = je(t), a = pe(t), s = document.createElement("div");
  s.className = "conn-subhead ext-head", s.innerHTML = '<h4>外部工具 / 外部能力</h4><span class="sub">填一个外部接口地址，后端会把它注册成对话可调用的工具；模型按需调用，结果回填。第一版支持 HTTP 接口（POST JSON）。</span>', e.append(s);
  const o = document.createElement("div");
  if (o.className = "conn-profile-list", n.forEach((p) => {
    const h = document.createElement("div");
    h.className = "conn-profile-row ext-row", h.innerHTML = `<span class="conn-profile-name">${g(p.title || p.name)}</span>
      <span class="conn-profile-meta">${g(p.name)}${p.read_only ? " · 只读" : " · 可写"}</span>
      <span class="conn-profile-meta ext-url">${g(p.url || "")}</span>`;
    const d = document.createElement("label");
    d.className = "ext-readonly dock-toggle";
    const f = document.createElement("input");
    f.type = "checkbox", f.checked = a.includes(p.name), f.addEventListener("change", async () => {
      const N = pe(await O());
      let v;
      f.checked ? v = N.includes(p.name) ? N : [...N, p.name] : v = N.filter((w) => w !== p.name), await F({ tool_dock: JSON.stringify(v) }), x(f.checked ? "已放到空间桌面" : "已从桌面移除"), D();
    });
    const E = document.createElement("span");
    E.className = "dock-label", E.textContent = "桌面", d.append(f, E);
    const _ = document.createElement("div");
    _.className = "ext-ops";
    const A = document.createElement("button");
    A.type = "button", A.className = "ghost small", A.textContent = "编辑", A.addEventListener("click", () => {
      u.extEdit = p.name, u.extOpen = !0, D();
    });
    const k = document.createElement("button");
    k.type = "button", k.className = "ghost small danger", k.textContent = "删除", k.addEventListener("click", async () => {
      if (!await ie(`确定删除外部工具「${p.title || p.name}」吗？`, "删除")) return;
      const v = je(await O()).filter((w) => w.name !== p.name);
      await F({ external_tools: JSON.stringify(v) }), x("外部工具已删除"), D();
    }), _.append(A, k), h.append(d, _), o.append(h);
  }), !n.length) {
    const p = document.createElement("div");
    p.className = "empty", p.textContent = "还没有外部工具。点下方「＋ 添加外部工具」填入接口地址。", o.append(p);
  }
  e.append(o);
  const i = n.find((p) => p.name === u.extEdit) || null;
  if (!u.extOpen) {
    const p = document.createElement("button");
    p.type = "button", p.className = "primary small conn-new-btn", p.textContent = "＋ 添加外部工具", p.addEventListener("click", () => {
      u.extEdit = null, u.extOpen = !0, D();
    }), e.append(p);
    return;
  }
  const r = document.createElement("div");
  r.className = "ext-form", r.innerHTML = `
    <div class="form-row"><label>工具名（英文标识，调用用，如 weather_query）</label><input type="text" id="ext-name" value="${g(i?.name || "")}" placeholder="weather_query" ${i ? "disabled" : ""}></div>
    <div class="form-row"><label>显示名（你看到的称呼）</label><input type="text" id="ext-title" value="${g(i?.title || "")}" placeholder="天气查询"></div>
    <div class="form-row"><label>接口地址 URL（https://…）</label><input type="text" id="ext-url" value="${g(i?.url || "")}" placeholder="https://example.com/tool"></div>
    <div class="form-row"><label>说明（这个工具干什么用，模型据此决定何时调用）</label><textarea id="ext-desc" rows="3">${g(i?.description || "")}</textarea></div>
    <div class="form-row"><label class="ext-readonly"><input type="checkbox" id="ext-readonly" ${i?.read_only ? "checked" : ""}> 只读（只查询不改数据；勾选后调用前不逐次询问）</label></div>`;
  const c = document.createElement("div");
  c.className = "actions";
  const l = document.createElement("button");
  l.type = "button", l.className = "primary small", l.textContent = i ? "保存修改" : "保存新工具";
  const m = document.createElement("button");
  m.type = "button", m.className = "ghost small", m.textContent = "取消", m.addEventListener("click", () => {
    u.extOpen = !1, u.extEdit = null, D();
  }), l.addEventListener("click", async () => {
    const p = y("#ext-name").value.trim().replace(/\s+/g, "_"), h = y("#ext-title").value.trim(), d = y("#ext-url").value.trim(), f = y("#ext-desc").value.trim(), E = y("#ext-readonly").checked;
    if (!p) {
      x("请填写工具名");
      return;
    }
    if (!/^[a-z0-9_]+$/i.test(p)) {
      x("工具名只能用英文、数字和下划线");
      return;
    }
    if (!/^https?:\/\//i.test(d)) {
      x("请填 http:// 或 https:// 开头的接口地址");
      return;
    }
    const _ = je(await O());
    if (!i && _.some((k) => k.name === p)) {
      x("已存在同名工具");
      return;
    }
    const A = i ? _.map((k) => k.name === i.name ? { name: p, title: h, url: d, description: f, read_only: E } : k) : [..._, { name: p, title: h, url: d, description: f, read_only: E }];
    await F({ external_tools: JSON.stringify(A) }), u.extOpen = !1, u.extEdit = null, x("外部工具已保存 ✓"), D();
  }), c.append(l, m), r.append(c), e.append(r);
}
async function ao(e, t) {
  const n = Ga(t);
  if (u.mcpOpen) {
    const o = n.find((m) => m.name === u.mcpEdit) || null, i = document.createElement("div");
    i.className = "ext-form", i.innerHTML = `
      <div class="form-row"><label>服务名称（自己起个称呼，如 手环健康）</label><input type="text" id="mcp-name" value="${g(o?.name || "")}" placeholder="readme_health" ${o ? "disabled" : ""}></div>
      <div class="form-row"><label>MCP 端点 URL（https://…/mcp）</label><input type="text" id="mcp-url" value="${g(o?.url || "")}" placeholder="https://health.example.com/mcp"></div>
      <div class="form-row"><label>只读凭据 / PAT（Bearer 令牌；OAuth 暂未支持）</label><input type="password" id="mcp-token" autocomplete="new-password" value="${g(o?.token || "")}"></div>
      <div class="form-row"><label class="ext-readonly"><input type="checkbox" id="mcp-enabled" ${o ? o.enabled !== !1 : !0}> 启用该服务</label></div>`;
    const r = document.createElement("div");
    r.className = "actions";
    const c = document.createElement("button");
    c.type = "button", c.className = "primary small", c.textContent = o ? "保存修改" : "保存 MCP 服务";
    const l = document.createElement("button");
    l.type = "button", l.className = "ghost small", l.textContent = "取消", l.addEventListener("click", () => {
      u.mcpOpen = !1, u.mcpEdit = null, D();
    }), c.addEventListener("click", async () => {
      const m = y("#mcp-name").value.trim(), p = y("#mcp-url").value.trim(), h = y("#mcp-token").value.trim(), d = y("#mcp-enabled").checked;
      if (!m) {
        x("请填写服务名称");
        return;
      }
      if (!/^[a-z0-9_]+$/i.test(m)) {
        x("名称只能用英文、数字和下划线");
        return;
      }
      if (!/^https?:\/\//i.test(p)) {
        x("请填 http:// 或 https:// 开头的端点地址");
        return;
      }
      const f = xe(await O());
      if (!o && f.some((_) => _.name === m)) {
        x("已存在同名服务");
        return;
      }
      const E = o ? f.map((_) => _.name === o.name ? { name: m, url: p, token: h, enabled: d } : _) : [...f, { name: m, url: p, token: h, enabled: d }];
      await F({ mcp_servers: JSON.stringify(E) }), u.mcpOpen = !1, u.mcpEdit = null, x("MCP 服务已保存 ✓"), D();
    }), r.append(c, l), i.append(r), e.append(i);
    return;
  }
  if (u.mcpDetail) {
    const o = n.find((i) => i.name === u.mcpDetail) || null;
    if (!o) {
      u.mcpDetail = null, D();
      return;
    }
    await so(e, t, o);
    return;
  }
  const a = document.createElement("div");
  if (a.className = "conn-subhead ext-head", a.innerHTML = '<h4>MCP 服务（标准协议）</h4><span class="sub">填现成 MCP 服务的端点地址和只读凭据；后端握手后把它提供的工具接进来。点进单个服务看它的功能和开关。</span>', e.append(a), n.length) {
    const o = document.createElement("div");
    o.className = "group-card", n.forEach((i) => {
      const r = document.createElement("button");
      r.type = "button", r.className = "group-row";
      const c = i.builtin ? "内置 · " : "";
      r.innerHTML = `<span class="group-row-icon">🤖</span>
        <span class="group-row-main"><span class="group-row-label">${g(i.name)}</span><span class="group-row-desc">${c}${i.enabled === !1 ? "已停用" : "已启用"} · ${g(i.url || "")}</span></span>
        <span class="group-row-arrow">›</span>`, r.addEventListener("click", () => {
        u.mcpDetail = i.name, D();
      }), o.append(r);
    }), e.append(o);
  } else {
    const o = document.createElement("div");
    o.className = "empty", o.textContent = "还没有 MCP 服务。点下方「＋ 添加 MCP 服务」填入现成 MCP 端点地址和凭据。", e.append(o);
  }
  const s = document.createElement("button");
  s.type = "button", s.className = "primary small conn-new-btn", s.textContent = "＋ 添加 MCP 服务", s.addEventListener("click", () => {
    u.mcpEdit = null, u.mcpOpen = !0, D();
  }), e.append(s);
}
async function so(e, t, n) {
  const a = document.createElement("button");
  a.type = "button", a.className = "ghost small conn-back", a.textContent = "‹ 返回 MCP 服务", a.addEventListener("click", () => {
    u.mcpDetail = null, D();
  }), e.append(a);
  const s = document.createElement("div");
  s.className = "group-card";
  const o = document.createElement("div");
  o.className = "group-row group-row-static", o.innerHTML = `<span class="group-row-main"><span class="group-row-label">${g(n.name)}</span><span class="group-row-desc">${g(n.url || "")}</span></span>`, s.append(o);
  const i = !!n.builtin, r = document.createElement("label");
  r.className = "group-row ext-readonly", r.innerHTML = `<span class="group-row-main"><span class="group-row-label">${i ? "内置服务" : "启用该服务"}</span><span class="group-row-desc">${i ? "随后端环境启动，凭据由服务器保管" : "停用后对话不再调用它的工具"}</span></span>`;
  const c = document.createElement("input");
  if (c.type = "checkbox", c.checked = n.enabled !== !1, i ? c.disabled = !0 : c.addEventListener("change", async () => {
    const E = xe(await O()).map((_) => _.name === n.name ? { ..._, enabled: c.checked } : _);
    await F({ mcp_servers: JSON.stringify(E) }), x(c.checked ? "已启用 ✓" : "已停用"), D();
  }), r.append(c), s.append(r), e.append(s), !i) {
    const f = document.createElement("div");
    f.className = "actions";
    const E = document.createElement("button");
    E.type = "button", E.className = "ghost small", E.textContent = "编辑配置", E.addEventListener("click", () => {
      u.mcpEdit = n.name, u.mcpOpen = !0, D();
    });
    const _ = document.createElement("button");
    _.type = "button", _.className = "ghost small danger", _.textContent = "删除服务", _.addEventListener("click", async () => {
      if (!await ie(`删除 MCP 服务「${n.name}」吗？`, "删除")) return;
      const k = xe(await O()).filter((N) => N.name !== n.name);
      await F({ mcp_servers: JSON.stringify(k) }), u.mcpDetail = null, x("MCP 服务已删除"), D();
    }), f.append(E, _), e.append(f);
  }
  const l = document.createElement("h4");
  l.className = "conn-subhead", l.innerHTML = '<span class="sub" style="font-size:13px">可用功能</span>', e.append(l);
  const p = (await Rn()).filter((f) => f.source === "mcp" && f.server === n.name);
  if (!p.length) {
    const f = document.createElement("div");
    f.className = "empty", f.textContent = "后端还没握手到该服务的工具清单；服务启用、地址可达后会自动出现在这里。", e.append(f);
    return;
  }
  const h = pe(t), d = document.createElement("div");
  d.className = "group-card", p.forEach((f) => {
    const E = document.createElement("div");
    E.className = "group-row mcp-tool-row";
    const _ = f.read_only ?? f.readOnly;
    E.innerHTML = `<span class="group-row-main"><span class="group-row-label">${g(vt(f))}</span><span class="group-row-desc">${g(f.description || "暂无说明")} · ${_ ? "只读" : "可写"}</span></span>`;
    const A = document.createElement("label");
    A.className = "ext-readonly dock-toggle";
    const k = document.createElement("input");
    k.type = "checkbox", k.checked = h.includes(f.name), k.addEventListener("change", async () => {
      const v = pe(await O());
      let w;
      k.checked ? w = v.includes(f.name) ? v : [...v, f.name] : w = v.filter((L) => L !== f.name), await F({ tool_dock: JSON.stringify(w) }), x(k.checked ? "已放到空间桌面" : "已从桌面移除"), D();
    });
    const N = document.createElement("span");
    N.className = "dock-label", N.textContent = "桌面", A.append(k, N), E.append(A), d.append(E);
  }), e.append(d);
}
async function D() {
  const e = y("view-settings"), t = await O(), n = Ne(t);
  e.replaceChildren();
  const a = document.createElement("section");
  a.className = "panel settings-panel";
  const s = qe() ? "管理员 · 全部功能" : "日常 · 核心规则只读";
  if (a.innerHTML = `<div class="panel-head"><h3>布置与设置</h3><span class="badge ${qe() ? "" : "muted"}">${s}</span></div>
    <p class="sub">配置保存在本应用数据库；先选一个分类，再进去填详细设置。</p>`, !u.settingsGroup) {
    const b = document.createElement("div");
    b.className = "settings-list", Ue.forEach((R) => {
      const C = document.createElement("button");
      C.type = "button", C.className = "settings-row", C.innerHTML = `<span class="settings-row-icon">${R.icon}</span>
        <span class="settings-row-main"><span class="settings-row-label">${g(R.label)}</span><span class="settings-row-desc">${g(R.desc)}</span></span>
        <span class="settings-row-arrow">›</span>`, C.addEventListener("click", () => {
        u.settingsGroup = R.key, R.key === "model" && (u.connView = "cat", u.connProfile = null, u.connQuery = "", u.connSub = null, u.mcpDetail = null), D();
      }), b.append(C);
    }), a.append(b), e.append(a);
    return;
  }
  const o = Ue.find((b) => b.key === u.settingsGroup) || Ue[0], i = document.createElement("div");
  i.className = "settings-detail-head", i.innerHTML = `<button class="ghost small" id="settings-back" type="button">← 返回</button><h3>${g(o.label)}</h3>`, a.append(i);
  const r = document.createElement("div");
  r.className = "settings-pane", a.append(r);
  const c = (b) => {
    const R = document.createElement("div");
    R.className = "form-row";
    const C = document.createElement("label");
    C.textContent = b.label;
    let S;
    if (b.type === "checkbox")
      return S = document.createElement("input"), S.type = "checkbox", S.id = "set-" + b.key, S.checked = String(t[b.key]) === "1", R.append(C, S), R;
    if (b.type === "textarea")
      S = document.createElement("textarea"), S.rows = 5, S.autocomplete = "off";
    else if (b.type === "model") {
      S = document.createElement("select"), S.id = "set-" + b.key, za(S, t[b.key], Wa(t), u.fetchedModels);
      const M = document.createElement("div");
      M.className = "model-row", M.append(S);
      const I = document.createElement("button");
      return I.className = "ghost small", I.id = "fetch-models", I.type = "button", I.textContent = "拉取模型", M.append(I), R.append(C, M), R;
    } else {
      if (b.type === "select")
        return S = document.createElement("select"), S.id = "set-" + b.key, (b.options || []).forEach((M) => {
          const I = document.createElement("option");
          I.value = M.value, I.textContent = M.label, S.append(I);
        }), S.value = t[b.key] || b.options[0].value, R.append(C, S), R;
      S = document.createElement("input"), S.type = b.type === "password" ? "password" : b.type === "date" ? "date" : "text", S.autocomplete = b.type === "password" ? "new-password" : "off";
    }
    return S.id = "set-" + b.key, S.value = t[b.key] ?? "", b.placeholder && (S.placeholder = b.placeholder), R.append(C, S), R;
  };
  if (Be.forEach((b) => {
    b.category !== o.key || o.key === "model" || ["api_base", "api_key", "api_model"].includes(b.key) || (b.key === "root_password" || b.key === "visitor_password") && !qe() || r.append(c(b));
  }), o.key === "relation") {
    const b = document.createElement("div");
    b.className = "form-row avatar-row", b.innerHTML = `<label>他的头像（顶栏与聊天气泡显示）</label>
      <div class="avatar-edit">
        <img id="avatar-preview" class="avatar-preview" alt="他的头像">
        <button class="ghost small" id="avatar-upload" type="button">上传头像</button>
      </div>`;
    const R = document.createElement("div");
    R.className = "form-row avatar-row", R.innerHTML = `<label>我的头像（聊天气泡右侧显示）</label>
      <div class="avatar-edit">
        <img id="my-avatar-preview" class="avatar-preview" alt="我的头像">
        <button class="ghost small" id="my-avatar-upload" type="button">上传头像</button>
      </div>`, r.append(b, R);
    const C = document.createElement("div");
    C.className = "actions", C.innerHTML = '<button class="ghost small" id="persona-file">从文件填人人设卡（.txt / .md）</button>', r.append(C), await eo(r);
  }
  if (o.key === "worldbook") {
    const b = document.createElement("div");
    b.id = "settings-worldbook", r.append(b), await K("worldbook", b);
  }
  if (o.key === "dev") {
    await devPanel(r);
  }
  if (o.key === "model") {
    const b = () => {
      const R = document.createElement("button");
      R.type = "button", R.className = "ghost small conn-back", R.textContent = "‹ 返回连接与模型", R.addEventListener("click", () => {
        u.connSub = null, D();
      }), r.append(R);
    };
    if (u.connSub)
      u.connSub === "models" ? (b(), await to(r, t)) : u.connSub === "ext" ? (b(), await no(r, t)) : u.connSub === "mcp" ? (b(), await ao(r, t)) : u.connSub === "params" && (b(), Be.forEach((R) => {
        R.category === "model" && (["api_base", "api_key", "api_model"].includes(R.key) || r.append(c(R)));
      }));
    else {
      const R = [
        { key: "models", icon: "🔌", label: "模型接入", desc: "中转站、密钥与已接入模型" },
        { key: "ext", icon: "🧩", label: "外部工具", desc: "填 HTTP 接口，注册成对话可调用工具" },
        { key: "mcp", icon: "🤖", label: "MCP 服务", desc: "标准协议端点 + 只读凭据" },
        { key: "params", icon: "⚙️", label: "生成参数与后端", desc: "温度、top_p、回填条数、后端地址令牌" }
      ], C = document.createElement("div");
      C.className = "settings-list", R.forEach((S) => {
        const M = document.createElement("button");
        M.type = "button", M.className = "settings-row", M.innerHTML = `<span class="settings-row-icon">${S.icon}</span>
          <span class="settings-row-main"><span class="settings-row-label">${g(S.label)}</span><span class="settings-row-desc">${g(S.desc)}</span></span>
          <span class="settings-row-arrow">›</span>`, M.addEventListener("click", () => {
          u.connSub = S.key, u.mcpDetail = null, D();
        }), C.append(M);
      }), r.append(C);
    }
  }
  if (o.key === "appearance") {
    const b = document.createElement("div");
    b.className = "form-row avatar-row", b.innerHTML = `<label>聊天背景图（上传后覆盖预设；清除后回到预设背景）</label>
      <div class="avatar-edit">
        <img id="bg-preview" class="avatar-preview bg-preview" alt="背景图预览">
        <button class="ghost small" id="bg-upload" type="button">上传背景图</button>
        <button class="ghost small danger" id="bg-clear" type="button">清除背景图</button>
      </div>`, r.append(b);
  }
  if (o.key === "security" && rt(r, n), o.key === "data") {
    const b = document.createElement("div");
    b.className = "actions", b.innerHTML = `<button class="ghost" id="backup-export">导出全部备份</button>
         <button class="ghost" id="backup-import">导入备份</button>`, r.append(b);
  }
  const l = document.createElement("div");
  l.className = "actions", l.innerHTML = `<button class="primary" id="settings-save">保存配置</button>
       <button class="ghost" id="logout-btn">退出身份</button>`, a.append(l), e.append(a);
  const m = y("settings-back");
  m && m.addEventListener("click", () => {
    u.settingsGroup = null, D();
  });
  const p = y("persona-file");
  p && p.addEventListener("click", async () => {
    const b = await Ze(".txt,.md,.json");
    if (!b) return;
    const R = await et(b);
    y("set-system_prompt").value = R, x("已填入人设卡，检查后点「保存配置」");
  });
  const h = y("avatar-preview");
  h && (t.avatar_path ? q(h, t.avatar_path) : h.style.display = "none");
  const d = y("avatar-upload");
  d && d.addEventListener("click", () => at("his"));
  const f = y("my-avatar-preview");
  f && (t.user_avatar_path ? q(f, t.user_avatar_path) : f.style.display = "none");
  const E = y("my-avatar-upload");
  E && E.addEventListener("click", () => at("mine"));
  const _ = y("bg-preview");
  _ && (t.bg_image_path ? q(_, t.bg_image_path) : _.style.display = "none");
  const A = y("bg-upload");
  A && A.addEventListener("click", async () => {
    const b = await an("image/*");
    if (b)
      try {
        x("上传背景图中…");
        const R = `bg/chat-${Date.now()}.${b.name.split(".").pop() || "png"}`, S = (await mt(R, b)).path || R;
        await F({ bg_image_path: S }), q(_, S), await U(), x("背景图已更新 ✓");
      } catch (R) {
        x("上传失败：" + (R.message || "请重试"));
      }
  });
  const k = y("bg-clear");
  k && k.addEventListener("click", async () => {
    await F({ bg_image_path: "" }), x("已清除背景图，回到预设"), D();
  });
  const N = y("settings-save");
  N && N.addEventListener("click", async () => {
    const b = {};
    Be.forEach((R) => {
      const C = y("set-" + R.key);
      C && (b[R.key] = R.type === "checkbox" ? C.checked ? "1" : "0" : C.value.trim());
    }), await F(b), await U(), x("配置已保存 ✓");
  });
  const v = y("backup-export");
  v && v.addEventListener("click", Ka);
  const w = y("backup-import");
  w && w.addEventListener("click", async () => {
    const b = await Ze(".json");
    if (!b) return;
    const R = await et(b);
    if (await ie("导入为追加合并，不会清空现有记录。确定导入这份备份吗？", "导入"))
      try {
        await Qa(R), await D();
      } catch (S) {
        x("导入失败：" + (S.message || "格式问题"));
      }
  });
  const L = y("logout-btn");
  L && L.addEventListener("click", () => {
    u.role = "root", Fn();
  });
}
const Mt = {
  today: Ms,
  chat: U,
  remind: () => K("remind", "view-remind"),
  memory: G,
  diary: gn,
  health: wn,
  study: Os,
  anniv: Ss,
  couple: ne,
  rules: En,
  worldbook: () => K("worldbook", "view-worldbook"),
  settings: D
}, yt = [
  { label: "今天", items: [
    ["today", "今日", "📌", "今天家里的样子"],
    ["couple", "我们俩", "💞", "两个人的位置与喜好"],
    ["anniv", "纪念日", "🎀", "倒数那些特别的日子"],
    ["remind", "待办提醒", "🗒", "说好要做的事"]
  ] },
  { label: "身体", items: [
    ["health", "身体状况", "🩺", "症状档案与体征数据"]
  ] },
  { label: "学习", items: [
    ["study", "学习任务", "📚", "课表、作业与考研计划"]
  ] },
  { label: "心事与记忆", items: [
    ["memory", "记忆库", "🧠", "他记得的每一件小事"]
  ] },
  { label: "家规与相处", items: [
    ["rules", "家规与相处账", "🤝", "一起守的约定 · 过错记录"]
  ] },
  { label: "这个家", items: [
    ["settings", "设置", "⚙️", "外观、权限与接口配置"]
  ] }
];
yt.flatMap((e) => e.items.map(([t]) => t));
const $n = {};
yt.forEach((e) => e.items.forEach(([t, n]) => {
  $n[t] = n;
}));
const oo = [
  { id: "today", label: "今天" },
  { id: "body", label: "身体" },
  { id: "study", label: "学习" },
  { id: "mind", label: "心事与记忆" },
  { id: "rules", label: "家规与相处" }
], ft = [
  { key: "today", label: "今日", icon: "📌", desc: "今天家里的样子", group: "today" },
  { key: "couple", label: "我们俩", icon: "💞", desc: "两个人的位置与喜好", group: "today" },
  { key: "anniv", label: "纪念日", icon: "🎀", desc: "倒数那些特别的日子", group: "today" },
  { key: "remind", label: "待办提醒", icon: "🗒", desc: "说好要做的事", group: "today" },
  { key: "health", label: "身体状况", icon: "🩺", desc: "症状档案与体征数据", group: "body" },
  { key: "study", label: "学习任务", icon: "📚", desc: "课表、作业与考研计划", group: "study" },
  { key: "memory", label: "记忆库", icon: "🧠", desc: "他记得的每一件小事", group: "mind" },
  { key: "rules", label: "家规与相处账", icon: "🤝", desc: "一起守的约定 · 过错记录", group: "rules" }
], io = new Set(oo.map((e) => e.id));
function se(e) {
  let t = [];
  try {
    t = JSON.parse(e.grid_groups || "[]");
  } catch {
    t = [];
  }
  return Array.isArray(t) ? t : [];
}
function oe(e) {
  let t = {};
  try {
    t = JSON.parse(e.grid_assign || "{}");
  } catch {
    t = {};
  }
  const n = {};
  return Object.entries(t).forEach(([a, s]) => {
    io.has(s) || (n[a] = s);
  }), n;
}
function ro() {
  const e = y("drawer-nav");
  e.replaceChildren(), yt.forEach((t) => {
    const n = document.createElement("div");
    n.className = "drawer-group-label", n.textContent = t.label, e.append(n);
    const a = document.createElement("div");
    a.className = "drawer-group", t.items.forEach(([s, o, i, r]) => {
      const c = document.createElement("button");
      c.dataset.nav = s, c.innerHTML = `<span class="nav-ico">${i}</span><span class="nav-label">${o}</span><span class="nav-desc">${r}</span>`, c.addEventListener("click", () => {
        u.navFrom = "drawer", bt(s, !1);
      }), a.append(c);
    }), e.append(a);
  });
}
function co() {
  y("drawer").classList.remove("hidden"), y("drawer-back").classList.remove("hidden"), document.querySelector(".app")?.classList.add("drawer-open"), requestAnimationFrame(() => {
    y("drawer").classList.add("open"), y("drawer-back").classList.add("open");
  });
}
function Ce() {
  y("drawer").classList.remove("open"), y("drawer-back").classList.remove("open"), document.querySelector(".app")?.classList.remove("drawer-open"), setTimeout(() => {
    y("drawer").classList.add("hidden"), y("drawer-back").classList.add("hidden");
  }, 220);
}
function lo(e) {
  document.querySelectorAll("#drawer-nav button").forEach((t) => {
    t.classList.toggle("active", t.dataset.nav === e);
  });
}
function An() {
  y("drawer").classList.remove("in-view"), y("drawer-title").textContent = "这个家的各个角落", y("drawer-back-nav").classList.add("hidden");
}
function uo(e) {
  y("drawer").classList.add("in-view"), y("drawer-title").textContent = $n[e] || "这个家", y("drawer-back-nav").classList.remove("hidden");
}
function Re() {
  u.viewStack = [];
}
function bt(e, t) {
  return t ? u.viewStack[u.viewStack.length - 1] !== e && u.viewStack.push(e) : u.viewStack = [e], B(e);
}
function mo() {
  Ce(), y("drawer").classList.remove("in-view"), Re(), u.navFrom = "drawer", u.folderOpen = null, u.tab = "grid", document.querySelectorAll(".tab-btn").forEach((e) => e.classList.toggle("active", e.dataset.tab === "grid")), Cn(), y("view-grid").classList.remove("hidden"), X();
}
function po() {
  if (u.viewStack.length > 1) {
    u.viewStack.pop();
    const e = u.viewStack[u.viewStack.length - 1];
    B(e);
  } else
    u.viewStack = [], u.navFrom === "grid" ? mo() : An();
}
function Cn() {
  document.querySelectorAll(".view-screen").forEach((e) => e.classList.add("hidden"));
}
let _catalogCache = null;
async function Rn() {
  if (_catalogCache) return _catalogCache;
  try {
    const e = await Ie("/api/tool-catalog", { method: "GET" });
    if (!e.ok) return [];
    const t = await e.json();
    _catalogCache = Array.isArray(t.tools) ? t.tools : [];
    return _catalogCache;
  } catch {
    return [];
  }
}
function vt(e) {
  if (e.source === "mcp") {
    const t = e.name.split("__");
    return t[t.length - 1] || e.name;
  }
  return e.name;
}
function On(e) {
  return e.source === "mcp" ? "🔗" : "🔌";
}
// 按 MCP 服务分组的中文组名、图标与简介。
const serverMeta = {
  amap: { icon: "🗺️", label: "高德地图 · 出行导航", hint: "搜地点、查驾车/步行/骑行/公交路线、天气与距离" },
  readme_health: { icon: "⌚", label: "手环健康记录", hint: "睡眠、运动、心率等手环数据读取" },
  health: { icon: "🩺", label: "本机健康", hint: "本机健康数据每日汇总" },
  samewindow: { icon: "🌐", label: "共享浏览器", hint: "一起开网页、刷社媒信息流、读帖子" },
  scentfolio: { icon: "🌸", label: "香水调香", hint: "做专属气味配方与手帐" },
  phosphene: { icon: "✅", label: "任务与积分", hint: "待办任务、打卡、奖励与积分" },
  spicy_monopoly: { icon: "🎲", label: "双人桌游", hint: "双人对弈小游戏：先开局，再掷骰走回合" }
};
// 工具尾段名 → 中文友好名。
const toolLabelMap = {
  maps_text_search: "关键词搜地点", maps_around_search: "周边搜索", maps_search_detail: "地点详情",
  maps_geo: "地址→坐标", maps_regeocode: "坐标→地址", maps_weather: "天气", maps_distance: "两地距离",
  maps_direction_driving_by_address: "驾车路线·地址", maps_direction_driving_by_coordinates: "驾车路线·坐标",
  maps_direction_walking_by_address: "步行路线·地址", maps_direction_walking_by_coordinates: "步行路线·坐标",
  maps_bicycling_by_address: "骑行路线·地址", maps_bicycling_by_coordinates: "骑行路线·坐标",
  maps_direction_transit_integrated_by_address: "公交地铁·地址", maps_direction_transit_integrated_by_coordinates: "公交地铁·坐标",
  maps_ip_location: "IP 定位",
  get_health_summary: "每日健康汇总", query_records: "读取健康记录", list_data_types: "健康数据分类",
  describe_data_type: "数据类型说明", list_workouts: "运动记录列表", get_workout: "单次运动详情",
  get_session_data: "睡眠阶段详情", summarize_trends: "趋势统计", aggregate: "数值汇总",
  get_data_coverage: "数据完整度", list_health_connect_record_types: "安卓记录类型",
  shared_browser_lifecycle_status: "浏览器状态", shared_browser_lifecycle_start: "启动共享浏览器",
  shared_browser_lifecycle_stop: "关闭共享浏览器", shared_browser_status: "连接与标签页",
  shared_browser_tabs: "标签页列表", shared_browser_open: "打开网址", shared_browser_select: "切换标签页",
  shared_browser_snapshot: "页面快照", shared_browser_click: "点击元素", shared_browser_type: "输入文字",
  shared_browser_press: "按键/快捷键", shared_browser_close: "关闭标签页", social_feed: "社媒信息流", social_read: "读帖子与评论",
  get_questionnaire: "调香问卷", get_materials: "香水原料 187 味", list_formulas: "已有配方", submit_formula: "生成配方手帐",
  create_task: "新建任务", query_tasks: "进行中任务", manage_task: "编辑/完成任务", query_history: "完成记录与账",
  manage_rewards: "奖励兑换", adjust_points: "加减积分", get_overview: "积分总览",
  monopoly_help: "桌游玩法说明", new_game: "🎮 开局新局", game_info: "查询棋局/商店", roll: "掷骰走回合",
  game_action: "其他对局操作", game_admin: "对局管理"
};
function serverOf(e) {
  if (e.server) return e.server;
  if (e.source === "mcp") { const p = e.name.split("__"); return p[1] || ""; }
  return "";
}
function metaOf(e) {
  return serverMeta[serverOf(e)] || { icon: "🔧", label: serverOf(e) || "其他工具", hint: "" };
}
function toolLabel(e) {
  const k = vt(e);
  if (toolLabelMap[k]) return toolLabelMap[k];
  const d = (e.description || "").trim();
  if (/[一-龥]/.test(d)) { const c = d.split(/[。\n]/)[0].slice(0, 14); if (c) return c; }
  return k;
}
// 这些是 AI 在对话里自动读取/调用的后台能力，不上桌面宫格，人不用点。
const hiddenServers = { health: 1, readme_health: 1, amap: 1, phosphene: 1, scentfolio: 1, samewindow: 1 };
// 点宫格工具：不弹填参表单，直接把意图交给聊天里的 AI，由 AI 追问、填参并调用。
function toolPrompt(e) {
  const name = e.name, label = toolLabel(e);
  if (/new_game|monopoly/i.test(name)) return "我们来玩双人桌游，现在帮我开局。先按规则跟我讲清楚玩法、胜负条件、安全词和规则确认，再问我双方名字、性别、角色、偏好等信息；需要的参数你根据我的回答填，不用我手填表单。";
  return `请调用「${label}」这个工具来完成这件事（工具标识：${name}）。需要了解的信息你在对话里问我，参数你根据我的回答来填，不要让我自己填参数表单。`;
}
async function chatWithTool(e) {
  await fo("chat");
  const input = y("chat-input");
  if (input) input.value = toolPrompt(e);
  await xn();
  await Gs();
}
function ho(e) {
  const t = y("form-modal");
  const meta = metaOf(e);
  y("form-title").textContent = `${meta.icon} ${toolLabel(e)}`;
  const n = y("form-body");
  n.replaceChildren();
  const a = e.source === "mcp" ? "标准 MCP 服务" : "外部 HTTP 工具", s = document.createElement("p");
  s.className = "sub", s.textContent = `来源：${a} · ${meta.label}`;
  const o = document.createElement("p");
  o.className = "sub", o.textContent = e.description || "暂无说明";
  const i = document.createElement("p");
  i.className = "sub muted", i.textContent = "工具名：" + e.name;
  const r = document.createElement("p");
  r.className = "sub";
  const c = e.read_only ?? e.readOnly;
  r.textContent = c ? "只读能力" : "可写能力（调用前需你确认）";
  n.append(s, o, i, r);

  // 解析参数定义，生成填参表单；无参数则提示可直接调用。
  let props = {}, required = [];
  try { const p = e.parameters; if (p && p.properties) { props = p.properties || {}; required = p.required || []; } } catch {}
  const fields = Object.keys(props);
  const inputs = {};
  if (fields.length) {
    const form = document.createElement("div"); form.className = "invoke-form";
    fields.forEach((k) => {
      const def = props[k] || {};
      const row = document.createElement("div"); row.className = "form-row";
      const lb = document.createElement("label");
      lb.textContent = (required.includes(k) ? "* " : "") + (def.description || def.title || k);
      let el;
      if (Array.isArray(def.enum) && def.enum.length) {
        el = document.createElement("select");
        el.innerHTML = `<option value="">请选择…</option>` + def.enum.map((v) => `<option value="${g(String(v))}">${g(String(v))}</option>`).join("");
      } else if (def.type === "number" || def.type === "integer") {
        el = document.createElement("input"); el.type = "number"; el.step = "any";
      } else {
        el = document.createElement("input"); el.type = "text";
      }
      el.dataset.key = k;
      row.append(lb, el); form.append(row); inputs[k] = el;
    });
    n.append(form);
  } else {
    const hint = document.createElement("p"); hint.className = "sub muted"; hint.textContent = "该工具无需参数，可直接调用。"; n.append(hint);
  }

  const res = document.createElement("div"); res.className = "invoke-result sub"; res.style.display = "none"; n.append(res);

  const save = y("form-save"), cancel = y("form-cancel");
  save.textContent = fields.length ? "调用" : "立即调用";
  cancel.onclick = me;
  save.onclick = async () => {
    const args = {};
    for (const k of fields) {
      const el = inputs[k]; const v = el.value.trim();
      if (v === "") continue;
      const def = props[k] || {};
      args[k] = def.type === "number" || def.type === "integer" ? Number(v) : v;
    }
    save.disabled = true; const oldTxt = save.textContent; save.textContent = "调用中…";
    res.style.display = "block"; res.className = "invoke-result sub"; res.textContent = "正在调用…";
    try {
      const resp = await Ie("/api/tool/invoke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: e.name, arguments: args }) });
      const j = await resp.json().catch(() => ({}));
      if (j.ok) {
        res.className = "invoke-result sub ok";
        res.textContent = j.result || j.message || "调用成功";
      } else {
        res.className = "invoke-result sub warn";
        res.textContent = j.message || (j.pending ? "需先批准" : j.blocked ? "已被权限拦截" : "调用失败");
        if (j.result) { const sub = document.createElement("div"); sub.className = "muted"; sub.textContent = j.result; res.appendChild(sub); }
      }
    } catch (err) {
      res.className = "invoke-result sub warn"; res.textContent = "调用失败：" + (err && err.message ? err.message : String(err));
    } finally { save.disabled = false; save.textContent = oldTxt; }
  };
  t.classList.remove("hidden");
}
function Dt(e, t, n) {
  return ft.filter((a) => t[a.key] === n);
}
function yo(e) {
  const t = new Set(Object.values(e));
  return ft.filter((n) => !t.has(e[n.key]));
}
function Mn(e, t) {
  let n = null;
  e._lpFired = !1;
  const a = () => {
    e._lpFired = !1, clearTimeout(n), n = setTimeout(() => {
      e._lpFired = !0, t();
    }, 480);
  }, s = () => {
    clearTimeout(n), n = null;
  };
  e.addEventListener("touchstart", a, { passive: !0 }), e.addEventListener("touchend", s), e.addEventListener("touchmove", s), e.addEventListener("mousedown", a), e.addEventListener("mouseup", s), e.addEventListener("mouseleave", s), e.addEventListener("contextmenu", (o) => {
    o.preventDefault(), e._lpFired = !0, t();
  }), e.addEventListener("click", (o) => {
    e._lpFired && (o.stopPropagation(), o.preventDefault(), e._lpFired = !1);
  }, !0);
}
function Dn(e, t) {
  const n = y("form-modal");
  y("form-title").textContent = e;
  const a = y("form-body");
  a.replaceChildren(), t.forEach((s) => {
    const o = document.createElement("button");
    o.type = "button", o.className = "sheet-item" + (s.danger ? " danger" : ""), o.textContent = s.label, o.addEventListener("click", async () => {
      me(), await s.onClick?.();
    }), a.append(o);
  }), n.classList.remove("hidden"), y("form-save").textContent = "关闭", y("form-save").onclick = me, y("form-cancel").onclick = me;
}
async function Oe(e, t) {
  await F({
    grid_groups: JSON.stringify(e),
    grid_assign: JSON.stringify(t)
  });
}
async function Ft(e, t) {
  const n = await O(), a = se(n), s = oe(n);
  t ? s[e] = t : delete s[e], await Oe(a, s), await X();
}
async function It(e) {
  const t = await O(), n = se(t), s = oe(t)[e.key] || null, o = n.filter((i) => i.id !== s).map((i) => ({ label: `移入「${i.label}」`, onClick: () => Ft(e.key, i.id) }));
  o.push({ label: "新建文件夹…", onClick: async () => {
    const i = await te("文件夹名称", "", "给这个文件夹起个名字");
    if (!i) return;
    const r = await O(), c = se(r), l = oe(r), m = "g" + Date.now();
    c.push({ id: m, label: i }), l[e.key] = m, await Oe(c, l), X();
  } }), s && o.push({ label: "移出文件夹", danger: !0, onClick: () => Ft(e.key, null) }), Dn(`${e.icon} ${e.label}`, o);
}
async function Ht(e) {
  const t = [
    { label: "重命名文件夹", onClick: async () => {
      const n = await te("文件夹名称", e.label);
      if (!n) return;
      const a = await O(), s = se(a).map((o) => o.id === e.id ? { ...o, label: n } : o);
      await Oe(s, oe(a)), X();
    } },
    { label: "删除文件夹（功能回到桌面）", danger: !0, onClick: async () => {
      if (!await ie(`删除文件夹「${e.label}」？里面的功能会回到桌面。`, "删除文件夹")) return;
      const a = await O(), s = se(a).filter((i) => i.id !== e.id), o = oe(a);
      ft.forEach((i) => {
        o[i.key] === e.id && delete o[i.key];
      }), await Oe(s, o), u.folderOpen === e.id && (u.folderOpen = null), X();
    } }
  ];
  Dn(e.label, t);
}
function Pt(e, t, n) {
  const a = document.createElement("button");
  return a.type = "button", a.className = "desk-app", a.innerHTML = `<span class="desk-ico">${e.icon}</span><span class="desk-name">${g(e.label)}</span>`, a.addEventListener("click", t), Mn(a, n), a;
}
async function X() {
  const e = y("view-grid");
  e.replaceChildren();
  const pCatalog = Rn();
  const t = await O(), n = se(t), a = oe(t), s = document.createElement("div");
  s.className = "desk";
  const o = document.createElement("div");
  if (o.className = "grid-head", o.innerHTML = "<h3>空间</h3>", s.append(o), u.folderOpen) {
    const m = n.find((p) => p.id === u.folderOpen);
    if (!m) u.folderOpen = null;
    else {
      const p = Dt(n, a, m.id), h = document.createElement("div");
      h.className = "desk-folder-view";
      const d = document.createElement("div");
      d.className = "desk-folder-head";
      const f = document.createElement("button");
      f.className = "ghost small", f.textContent = "← 返回桌面", f.addEventListener("click", () => {
        u.folderOpen = null, X();
      });
      const E = document.createElement("b");
      E.textContent = m.label;
      const _ = document.createElement("button");
      _.className = "ghost small", _.textContent = "⋯", _.addEventListener("click", () => Ht(m)), d.append(f, E, _), h.append(d);
      const A = document.createElement("div");
      if (A.className = "desk-grid", p.forEach((k) => A.append(Pt(k, () => Ut(k.key), () => It(k)))), !p.length) {
        const k = document.createElement("p");
        k.className = "sub", k.textContent = "文件夹是空的，从桌面长按功能图标放进来。", h.append(k);
      }
      h.append(A), s.append(h), e.append(s);
      return;
    }
  }
  const i = document.createElement("div");
  i.className = "desk-grid", n.forEach((m) => {
    const p = Dt(n, a, m.id), h = document.createElement("button");
    h.type = "button", h.className = "desk-folder";
    const d = p.slice(0, 4).map((f) => `<span class="folder-thumb">${f.icon}</span>`).join("");
    h.innerHTML = `<span class="folder-thumbs">${d || '<span class="folder-thumb">📁</span>'}</span><span class="folder-name">${g(m.label)}</span>`, h.addEventListener("click", () => {
      u.folderOpen = m.id, X();
    }), Mn(h, () => Ht(m)), i.append(h);
  }), yo(a).forEach((m) => {
    i.append(Pt(m, () => Ut(m.key), () => It(m)));
  }), s.append(i);
  const r = await pCatalog, c = pe(t), l0 = c.length ? r.filter((m) => c.includes(m.name)) : r;
  const l = l0.filter((m) => !hiddenServers[serverOf(m)]);
  if (l.length) {
    const grp = {};
    l.forEach((d) => { const k = serverOf(d); (grp[k] = grp[k] || []).push(d); });
    Object.keys(grp).forEach((k) => {
      const meta = metaOf({ server: k });
      const m = document.createElement("div");
      m.className = "grid-group";
      const p = document.createElement("div");
      p.className = "grid-group-title";
      p.innerHTML = `<span class="group-ico">${meta.icon}</span><span class="group-label">${g(meta.label)}</span>${meta.hint ? `<span class="group-hint sub muted">${g(meta.hint)}</span>` : ""}`;
      const h = document.createElement("div");
      h.className = "desk-grid", grp[k].forEach((d) => {
        const f = document.createElement("button");
        f.type = "button", f.className = "desk-app", f.innerHTML = `<span class="desk-ico">${meta.icon}</span><span class="desk-name">${g(toolLabel(d))}</span>`, f.addEventListener("click", () => chatWithTool(d)), h.append(f);
      }), m.append(p, h), s.append(m);
    });
  } else {
    const m = document.createElement("p");
    m.className = "sub", m.textContent = "需要手动触发的工具（比如一起玩的小游戏），在设置的工具详情里勾选「桌面」后出现在这里；后台自动读取的能力不上桌面。", s.append(m);
  }
  e.append(s);
}
async function fo(e) {
  u.tab = e, document.querySelectorAll(".tab-btn").forEach((t) => t.classList.toggle("active", t.dataset.tab === e)), e === "chat" ? (Ce(), await B("chat")) : e === "grid" ? (Ce(), Re(), u.navFrom = "drawer", u.folderOpen = null, Cn(), y("view-grid").classList.remove("hidden"), await X()) : e === "settings" && (Re(), u.navFrom = "drawer", await B("settings"));
}
function Ut(e) {
  u.tab = "grid", u.navFrom = "grid", document.querySelectorAll(".tab-btn").forEach((t) => t.classList.toggle("active", t.dataset.tab === "grid")), bt(e, !1);
}
function me() {
  y("form-modal").classList.add("hidden");
}
async function B(e, t = {}) {
  u.view = e, Object.keys(Mt).forEach((n) => {
    y("view-" + n).classList.toggle("hidden", n !== e);
  }), y("view-grid").classList.add("hidden"), lo(e), e === "chat" ? (Re(), Ce(), An()) : (u.viewStack.length === 0 ? u.viewStack = [e] : u.viewStack[u.viewStack.length - 1] !== e && (u.viewStack[u.viewStack.length - 1] = e), co(), uo(e));
  try {
    await Mt[e]();
  } catch (n) {
    console.error("renderView", e, n);
    const a = y("view-" + e);
    if (a) {
      a.replaceChildren();
      const s = document.createElement("div");
      s.className = "empty", s.textContent = "这一页暂时没打开：" + (n && n.message ? n.message : n), a.append(s);
    }
  }
  if (!t.keepScroll) {
    window.scrollTo({ top: 0 });
    const n = document.querySelector(".main");
    n && (n.scrollTop = 0);
  }
}
document.querySelectorAll(".tab-btn").forEach((e) => {
  e.addEventListener("click", () => fo(e.dataset.tab));
});
y("drawer-close").addEventListener("click", () => B("chat"));
y("drawer-back").addEventListener("click", () => B("chat"));
y("drawer-back-nav").addEventListener("click", () => {
  if (!y("view-settings").classList.contains("hidden")) {
    B("chat");
    return;
  }
  po();
});
async function bo() {
  try {
    const e = await T("SELECT * FROM reminders WHERE done = 0 AND reminded = 0 AND remind_at IS NOT NULL AND remind_at != ''"), t = Date.now();
    for (const n of e.rows) {
      const a = new Date(n.remind_at).getTime();
      !Number.isNaN(a) && a <= t && (await T("UPDATE reminders SET reminded = 1 WHERE id = ?", [n.id]), x("⏰ 提醒：" + n.title));
    }
  } catch {
  }
}
function Fn() {
  return new Promise(async (e) => {
    const t = await O(), n = t.root_password || "", a = t.visitor_password || "", s = y("login-modal");
    window._hisAvatarPath = t.avatar_path || "", window._myAvatarPath = t.user_avatar_path || "";
    if (!n && !a) {
      u.role = "root", s.classList.add("hidden"), e();
      return;
    }
    y("login-hint").textContent = a ? "输入管理员密码进入管理员档，或日常身份密码进入日常档。" : "输入管理员密码进入。", s.classList.remove("hidden");
    const o = y("login-password");
    o.value = "";
    const i = (l) => {
      u.role = l, s.classList.add("hidden"), y("login-ok").removeEventListener("click", r), o.removeEventListener("keydown", c), e();
    }, r = () => {
      const l = o.value;
      if (n && l === n) return i("root");
      if (a && l === a) return i("normal");
      x("密码不正确");
    }, c = (l) => {
      l.key === "Enter" && r();
    };
    y("login-ok").addEventListener("click", r), o.addEventListener("keydown", c);
  });
}
async function vo() {
  await T(`CREATE TABLE IF NOT EXISTS memory_summaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_label TEXT,
    kind TEXT NOT NULL DEFAULT '周期小结',
    content TEXT,
    source_ref INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);
  // 业务表补列由后端 ensureMigration 幂等兜底，前端不再发冗余 ALTER，避免 duplicate column 噪声。
  await T(`CREATE TABLE IF NOT EXISTS persona_proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proposal TEXT NOT NULL,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    resolved_at TEXT
  )`), await T(`CREATE TABLE IF NOT EXISTS scenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    premise TEXT,
    status TEXT NOT NULL DEFAULT '进行中',
    sync_memory INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`), await T(`CREATE TABLE IF NOT EXISTS scene_turns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scene_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'speech',
    content TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`), await T(`CREATE TABLE IF NOT EXISTS study_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_label TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT '日报',
    title TEXT,
    content TEXT NOT NULL,
    task_refs TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);
}
function wo() {
  const e = document.querySelector(".app");
  if (!e) return;
  const t = window.visualViewport;
  let n = t ? t.height : window.innerHeight;
  const a = 120, s = () => {
    const i = t ? t.height : window.innerHeight;
    i && e.classList.toggle("kb-open", n - i > a);
  }, o = () => {
    n = t ? t.height : window.innerHeight, s();
  };
  t && t.addEventListener("resize", s), window.addEventListener("resize", s), window.addEventListener("orientationchange", o), s();
}
async function Eo() {
  try {
    Bt(), setInterval(Bt, 6e4), wo(), await Fn(), ro();
    // 先摘掉启动遮罩露出骨架，聊天数据异步补渲染，避免整表加载阻塞首屏。
    const app = document.querySelector(".app");
    const vc = y("view-chat");
    if (vc && !vc.children.length) vc.innerHTML = '<div class="empty" style="padding:60px 0">加载中…</div>';
    app.classList.remove("booting");
    U().catch((e) => console.error("首屏聊天渲染", e));
    // 自有表建表延后到首屏之后，避免启动期多条建表查询争抢慢隧道与单连接。
    setTimeout(() => vo().catch(() => {
    }), 800);
    // 后台轮询延后到首屏渲染后再启动，避免启动期多条查询争抢后端单连接。
    const startPollers = () => { setInterval(bo, 3e4), setInterval(Es, 3e4), setInterval(ks, 3e4), Xe(), setInterval(Xe, 2e4); };
    setTimeout(startPollers, 1200);
    document.addEventListener("visibilitychange", () => {
      document.visibilityState === "visible" && Xe();
    });
  } catch (e) {
    document.querySelector(".app").classList.remove("booting"), x("数据加载失败，请刷新重试"), console.error(e);
  }
}
function Bt() {
  const e = (/* @__PURE__ */ new Date()).getHours(), t = e >= 6 && e < 18 ? "day" : e >= 18 && e < 23 ? "dusk" : "night";
  document.documentElement.setAttribute("data-daylight", t);
}
Eo();
