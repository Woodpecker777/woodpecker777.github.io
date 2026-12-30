/* Egypt Travel Guide — shared page helpers (API build, no local storage of app data) */
window.ETG = (function () {
  "use strict";

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }

  /* dates follow the app language: Arabic keeps Arabic-Indic digits, English and French use Latin */
  function locale() { return (window.MARAFI_LANG && MARAFI_LANG.get() !== "ar") ? "en-GB" : "ar-EG"; }
  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try { return d.toLocaleString(locale(), { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return d.toISOString().slice(0, 16).replace("T", " "); }
  }
  function fmtShort(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try { return d.toLocaleDateString(locale(), { year: "numeric", month: "short", day: "numeric" }); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }

  function cachedName() { try { return localStorage.getItem("etg_username") || ""; } catch (e) { return ""; } }
  function setName(u) {
    try { u ? localStorage.setItem("etg_username", u) : localStorage.removeItem("etg_username"); } catch (e) {}
  }
  function hasSession() { return !!(window.ETGAPI && ETGAPI.session()); }
  /* Kept for callers, but no decision depends on the user agent any more:
     whether we are in Pi Browser is decided by whether the SDK loads. */
  function looksLikePiBrowser() { return !!(window.Pi && window.Pi.init); }

  /* Every failure from init or authenticate ends up here and is shown on screen,
     in Arabic and English, with the raw code so it can be screenshotted. */
  function loginError(err) {
    var code = (err && err.message) || "unknown";
    var ar, en;
    if (code === "sdk-timeout" || code === "sdk-error" || code === "no-pi-sdk") {
      ar = "مش قادرين نحمّل مكتبة باي. اتأكد إنك فاتح التطبيق جوه متصفح باي وإن النت شغال.";
      en = "Could not load the Pi library. Open the app inside Pi Browser and check the connection.";
    } else if (code === "init-timeout" || code === "init-threw") {
      ar = "مكتبة باي اتحملت بس التحضير فشل. جرّب تقفل التطبيق وتفتحه تاني.";
      en = "The Pi library loaded but init failed. Close and reopen the app.";
    } else if (code === "auth-timeout") {
      ar = "باي ماردش على طلب الدخول. جرّب تقفل التطبيق وتفتحه تاني.";
      en = "Pi did not answer the sign-in request. Close and reopen the app.";
    } else if (code === "auth-threw") {
      ar = "باي رفض طلب الدخول.";
      en = "Pi rejected the sign-in request.";
    } else if (code === "no-access-token") {
      ar = "باي رجع من غير توكن دخول.";
      en = "Pi returned no access token.";
    } else if (code === "invalid_pi_token") {
      ar = "باي مش قادر يتأكد من حسابك.";
      en = "Pi could not verify your account.";
    } else if (code === "unauthorized" || code === "HTTP 401") {
      ar = "السيرفر رفض الجلسة. جرّب تاني.";
      en = "The server rejected the session. Try again.";
    } else {
      ar = "حصل خطأ أثناء الدخول.";
      en = "Something failed during sign-in.";
    }
    return ar + "\n" + en + "\n(" + code + ")";
  }

  function login() {
    return ETGAPI.login().then(function (out) {
      setName((out && out.user && out.user.username) || "");
      return out;
    });
  }

  function logout() {
    setName("");
    return ETGAPI.logout().then(function () { location.reload(); });
  }

  /* Photos are compressed on the phone before they are uploaded: long edge at most
     1600px, then the JPEG quality steps down until the file fits under 300 KB, which
     is the limit the Worker enforces as well. */
  function compressImage(file, cb) {
    var maxEdge = 1600, limit = 300 * 1024;
    var img = new Image();
    var url = URL.createObjectURL(file);
    img.onload = function () {
      URL.revokeObjectURL(url);
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      if (!w || !h) { cb(new Error("read-failed")); return; }
      var scale = Math.min(1, maxEdge / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement("canvas");
      canvas.width = cw; canvas.height = ch;
      canvas.getContext("2d").drawImage(img, 0, 0, cw, ch);
      var q = 0.85;
      (function attempt() {
        canvas.toBlob(function (blob) {
          if (!blob) { cb(new Error("compress-failed")); return; }
          if (blob.size <= limit || q <= 0.4) { cb(null, blob); return; }
          q -= 0.1;
          attempt();
        }, "image/jpeg", q);
      })();
    };
    img.onerror = function () { URL.revokeObjectURL(url); cb(new Error("read-failed")); };
    img.src = url;
  }

  function mountHeader() {
    var u = cachedName();
    var who = $("who");
    if (who) { who.textContent = u || ""; who.hidden = !u; }
    var btn = $("authBtn");
    if (btn) {
      var narrow = (window.innerWidth || 999) < 520;
      btn.textContent = u ? "خروج" : (narrow ? "دخول" : "دخول بحساب باي");
      btn.onclick = function () {
        if (u) { logout(); return; }
        btn.disabled = true;
        login().then(function () { location.reload(); })
          .catch(function (e) { btn.disabled = false; var m = loginError(e); if (m) alert(m); });
      };
    }
  }

  /* Shows the login card. Used when there is no session, and when the server says
     the stored one is no longer valid. */
  function showLoginCard() {
    var card = $("loginCard");
    var loading = $("loading");
    if (loading) loading.hidden = true;
    if (card) {
      card.hidden = false;
      var b = $("loginBtn");
      if (b) {
        b.onclick = function () {
          var n = $("loginNote");
          b.disabled = true;
          if (n) { n.className = "note"; n.textContent = "بنسجّل دخول… / Signing in…"; }
          var slow = setTimeout(function () {
            if (n && n.textContent === "بنسجّل دخول… / Signing in…") {
              n.textContent = "باي لسه بيرد… استنى شوية. / Waiting for Pi…";
            }
          }, 6000);
          login().then(function () {
            clearTimeout(slow);
            if (n) n.textContent = "تم الدخول. بنحمّل الصفحة… / Signed in. Loading…";
            location.reload();
          }).catch(function (e) {
            clearTimeout(slow);
            b.disabled = false;
            if (n) { n.className = "note alert-text"; n.textContent = loginError(e); }
          });
        };
      }
      var n0 = $("loginNote");
      if (n0) n0.textContent = "بنطلب اسم المستخدم بس، ومفيش باسورد.";
    }
  }

  /* One verification path, shared by requireLogin and by any page that guards only
     part of itself (p.html's message box). Always asks the server. */
  function verifySession() {
    return ETGAPI.ensureFresh().then(function () { return ETGAPI.me(); });
  }

  /* Shown when the server could not answer. The token is kept: a 5xx is not proof
     that the session is gone, and clearing it would log the visitor out for nothing. */
  function showRetry(onReady) {
    var card = $("loginCard");
    var loading = $("loading");
    if (loading) loading.hidden = true;
    if (!card) return;
    card.hidden = false;
    var n = $("loginNote");
    if (n) {
      n.className = "note alert-text";
      n.textContent = "مش قادرين نتأكد من الجلسة دلوقتي. جرّب تاني.\nCould not check your session just now. Try again.";
    }
    var b = $("loginBtn");
    if (b) {
      b.textContent = "إعادة المحاولة / Retry";
      b.disabled = false;
      b.onclick = function () { b.disabled = true; requireLogin(onReady); };
    }
  }

  /* Shows a login card when there is no session; calls onReady when there is one.
     The session is verified with the server first: a token left in this browser
     after it was revoked or expired must not paint a signed-in page, and a token
     that could not be checked is not thrown away. */
  function requireLogin(onReady) {
    if (!hasSession()) {
      showLoginCard();
      return false;
    }
    verifySession()
      .then(function (out) {
        if (out && out.user) setName(out.user.username || "");
        mountHeader();
        onReady();
      }, function (err) {
        if (err && (err.status === 401 || err.status === 409 || err.code === "session-rotated")) {
          setName("");
          mountHeader();
          showLoginCard();
          return;
        }
        /* The server could not be reached, or could not answer: keep the token and
           offer a retry instead of faking a logout. */
        showRetry(onReady);
      });
    return true;
  }

  return {
    $: $, esc: esc, fmtDate: fmtDate, fmtShort: fmtShort,
    cachedName: cachedName, setName: setName, hasSession: hasSession,
    looksLikePiBrowser: looksLikePiBrowser, login: login, logout: logout, loginError: loginError,
    mountHeader: mountHeader, requireLogin: requireLogin, verifySession: verifySession, compressImage: compressImage,
    showLoginCard: showLoginCard, showRetry: showRetry
  };
})();

