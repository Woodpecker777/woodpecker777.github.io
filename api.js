/**
 * Egypt Travel Guide — browser client for the API Worker.
 *
 * Drop this file next to the pages on deed.page and call ETGAPI.*.
 * It keeps the session token in localStorage and sends it as a Bearer token.
 * No username is ever sent: the server decides who you are from the Pi token.
 *
 * Session life (Phase Two): the token is rotated every 12 hours by ensureFresh(),
 * it expires on the server 7 days after the first sign-in, and logout or a 401
 * deletes it here and on the server. See SESSION-SECURITY.md for why this stays in
 * localStorage instead of a cookie.
 */
window.ETGAPI = (function () {
  "use strict";

  // Set this to the deployed Worker URL, for example:
  //   https://egypt-travel-guide-api.<account>.workers.dev
  var BASE = "https://egypt-travel-guide-api.piwoodpecker777.workers.dev";

  var SESSION_KEY = "etg_session";
  var SESSION_AT_KEY = "etg_session_at";
  var ROTATE_AFTER_MS = 12 * 60 * 60 * 1000;

  function session() {
    try { return localStorage.getItem(SESSION_KEY) || ""; } catch (e) { return ""; }
  }
  function setSession(t, issuedAt) {
    try {
      if (t) {
        localStorage.setItem(SESSION_KEY, t);
        localStorage.setItem(SESSION_AT_KEY, String(issuedAt || Date.now()));
      } else {
        localStorage.removeItem(SESSION_KEY);
        localStorage.removeItem(SESSION_AT_KEY);
      }
    } catch (e) {}
  }
  /* How long ago this browser received the token, in ms. Infinity means unknown,
     which makes ensureFresh() rotate once rather than never. */
  function sessionAge() {
    try {
      var at = Number(localStorage.getItem(SESSION_AT_KEY) || 0);
      return at > 0 ? Math.max(0, Date.now() - at) : Infinity;
    } catch (e) { return Infinity; }
  }

  function api(path, options) {
    options = options || {};
    var headers = { Accept: "application/json" };
    var tok = session();
    if (tok) headers.Authorization = "Bearer " + tok;
    var body;
    if (options.form !== undefined) {
      /* Let the browser set the multipart boundary itself. */
      body = options.form;
    } else if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }
    return fetch(BASE + path, { method: options.method || "GET", headers: headers, body: body })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) {
            var err = new Error((data && data.error) || ("HTTP " + res.status));
            err.status = res.status;
            err.data = data;
            /* A 5xx is the server failing, not the session being refused. The
               caller must keep the token and offer a retry. */
            err.retryable = res.status >= 500;
            if (res.status === 401) setSession("");
            throw err;
          }
          return data;
        });
      });
  }

  var SDK_URL = "https://sdk.minepi.com/pi-sdk.js";
  var SDK_TIMEOUT = 8000;
  var INIT_TIMEOUT = 8000;
  var AUTH_TIMEOUT = 20000;
  var initPromise = null;

  /* Load the Pi SDK for real. No user-agent guessing: if the SDK loads and
     init resolves, we are inside Pi Browser; if not, we say so. */
  function loadSdk() {
    return new Promise(function (resolve, reject) {
      if (window.Pi && window.Pi.init) return resolve(window.Pi);
      var s = document.createElement("script");
      s.src = SDK_URL;
      s.async = true;
      var settled = false;
      var id = setTimeout(function () {
        if (!settled) { settled = true; reject(new Error("sdk-timeout")); }
      }, SDK_TIMEOUT);
      s.onload = function () {
        if (settled) return;
        settled = true; clearTimeout(id);
        if (window.Pi && window.Pi.init) resolve(window.Pi);
        else reject(new Error("no-pi-sdk"));
      };
      s.onerror = function () {
        if (settled) return;
        settled = true; clearTimeout(id);
        reject(new Error("sdk-error"));
      };
      document.head.appendChild(s);
    });
  }

  function withTimeout(promise, ms, code) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var id = setTimeout(function () {
        if (!done) { done = true; reject(new Error(code || "timeout")); }
      }, ms);
      promise.then(
        function (v) { if (!done) { done = true; clearTimeout(id); resolve(v); } },
        function (e) { if (!done) { done = true; clearTimeout(id); reject(e); } }
      );
    });
  }

  function initPi() {
    if (!initPromise) {
      initPromise = loadSdk().then(function (Pi) {
        var initCall;
        try {
          initCall = Pi.init({ version: "2.0", sandbox: false });
        } catch (e) {
          throw new Error("init-threw: " + ((e && e.message) || e));
        }
        return withTimeout(Promise.resolve(initCall), INIT_TIMEOUT, "init-timeout")
          .then(function () { return Pi; });
      });
      initPromise.catch(function () { initPromise = null; });
    }
    return initPromise;
  }

  /* Sign in: Pi gives us an access token, the Worker verifies it with Pi and
     returns a fresh session. A session this browser already holds is sent along
     on purpose, so the Worker can revoke it: that is the session-fixation guard. */
  function piSignIn() {
    return initPi()
      .then(function (Pi) {
        var authCall;
        try {
          authCall = Pi.authenticate(["username"], function () {});
        } catch (e) {
          throw new Error("auth-threw: " + ((e && e.message) || e));
        }
        return withTimeout(Promise.resolve(authCall), AUTH_TIMEOUT, "auth-timeout");
      })
      .then(function (auth) {
        if (!auth || !auth.accessToken) throw new Error("no-access-token");
        return api("/api/session", { method: "POST", body: { accessToken: auth.accessToken } });
      })
      .then(function (out) {
        setSession(out.session, Date.now());
        if (out && out.rotate_after_seconds) ROTATE_AFTER_MS = out.rotate_after_seconds * 1000;
        return out;
      });
  }

  /* Keeps the "already signed in" shortcut, but only while the server still
     accepts the session. A stale token never passes for a live one. */
  function login() {
    if (!session()) return piSignIn();
    return api("/api/me").catch(function () { return null; }).then(function (me) {
      return me || piSignIn();
    });
  }

  /* Rotation: the server deletes the old token and issues a new one with the same
     absolute expiry. A stolen copy stops working as soon as this runs.
     409 means a concurrent refresh already rotated this token, so the session this
     browser holds is dead: clear it and let the caller show the login card. A 5xx
     is the server failing, so the token is kept and the error is marked retryable. */
  function refresh() {
    if (!session()) return Promise.reject(new Error("no-session"));
    return api("/api/session/refresh", { method: "POST" }).then(function (out) {
      if (out && out.session) setSession(out.session, Date.now());
      if (out && out.rotate_after_seconds) ROTATE_AFTER_MS = out.rotate_after_seconds * 1000;
      return out;
    }, function (err) {
      if (err && err.status === 409) {
        setSession("");
        err.code = "session-rotated";
      }
      throw err;
    });
  }

  /* Called on page load: rotate only when the token is old enough to be worth
     rotating. A failed rotation never destroys a session the server still accepts:
     a 5xx is passed back so the page can offer a retry, and anything else leaves the
     current token in place for /api/me to judge. */
  function ensureFresh() {
    if (!session()) return Promise.resolve(null);
    if (sessionAge() < ROTATE_AFTER_MS) return Promise.resolve(null);
    return refresh().then(function (out) { return out; }, function (err) {
      if (err && (err.retryable || err.code === "session-rotated")) throw err;
      return null;
    });
  }

  function logout() {
    return api("/api/session", { method: "DELETE" }).catch(function () {}).then(function () { setSession(""); });
  }

  /* Sign out everywhere: revokes every session of this account, on every device. */
  function revokeAll() {
    return api("/api/sessions", { method: "DELETE" }).catch(function () {}).then(function () { setSession(""); });
  }

  return {
    BASE: BASE,
    api: api,
    login: login, initPi: initPi,
    logout: logout,
    refresh: refresh, ensureFresh: ensureFresh, revokeAll: revokeAll,
    session: session, sessionAge: sessionAge,
    me: function () { return api("/api/me"); },
    providers: function (country) {
      /* One country at a time; no argument keeps the whole market. */
      var q = country ? ("?country=" + encodeURIComponent(country)) : "";
      return api("/api/providers" + q);
    },
    countries: function () { return api("/api/countries"); },
    provider: function (username) { return api("/api/providers/" + encodeURIComponent(username)); },
    saveProvider: function (fields) {
      return api("/api/providers", { method: "POST", body: fields });
    },
    updateProvider: function (fields) {
      return api("/api/providers/mine", { method: "PUT", body: fields });
    },
    deleteProvider: function () { return api("/api/providers/mine", { method: "DELETE" }); },
    adminQueue: function () { return api("/api/admin/queue"); },
    photosMine: function () { return api("/api/photos/mine"); },
    uploadPhoto: function (blob) {
      var fd = new FormData();
      fd.append("photo", blob, "photo.jpg");
      return api("/api/photos", { method: "POST", form: fd });
    },
    movePhoto: function (id, dir) { return api("/api/photos/" + id + "/move", { method: "POST", body: { dir: dir } }); },
    deletePhoto: function (id) { return api("/api/photos/" + id, { method: "DELETE" }); },
    adminPhotos: function () { return api("/api/admin/photos/queue"); },
    decidePhoto: function (id, decision) {
      return api("/api/admin/photos/" + id + "/decision", { method: "POST", body: { decision: decision } });
    },
    imgUrl: function (key, status) {
      var u = BASE + "/img/" + key;
      if (status && status !== "published") {
        var t = session();
        if (t) u += "?t=" + encodeURIComponent(t);
      }
      return u;
    },
    decideProvider: function (id, decision, note, force) {
      return api("/api/admin/providers/" + id + "/decision", { method: "POST", body: { decision: decision, note: note || "", force: !!force } });
    },
    decideDraft: function (userId, decision, note, force) {
      return api("/api/admin/drafts/" + userId + "/decision", { method: "POST", body: { decision: decision, note: note || "", force: !!force } });
    },
    threads: function () { return api("/api/threads"); },
    supportThread: function () { return api("/api/support", { method: "POST" }); },
    ownerAdmins: function () { return api("/api/owner/admins"); },
    appointAdmin: function (username) { return api("/api/owner/admins", { method: "POST", body: { username: username } }); },
    removeAdmin: function (username) { return api("/api/owner/admins/" + encodeURIComponent(username), { method: "DELETE" }); },
    adminActions: function () { return api("/api/admin/actions"); },
    openThread: function (to) { return api("/api/threads", { method: "POST", body: { to: to } }); },
    messages: function (threadId) { return api("/api/threads/" + threadId + "/messages"); },
    send: function (threadId, text) {
      return api("/api/threads/" + threadId + "/messages", { method: "POST", body: { body: text } });
    },
  };
})();
