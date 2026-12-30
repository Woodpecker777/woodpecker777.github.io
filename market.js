/* The market list, shared by the market page and by a country page.
 *
 * One renderer for both, so a country page shows exactly what the market shows
 * (the same cards, the same city filter, the same type filter, the same search)
 * with the country fixed. Egypt is not a special case in here: it is simply the
 * country every existing provider belongs to.
 *
 *   ETGMARKET.mount({ ... element ids ... , country: "EG" })
 *
 * Leave `country` empty on the market page: it then offers the country picker
 * and browses every approved provider until a country is chosen.
 */
window.ETGMARKET = (function () {
  "use strict";

  var C = window.ETGCOUNTRIES;

  function $(id) { return id ? document.getElementById(id) : null; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function countryOf(p) { return C.normalise(p.country || C.DEFAULT_COUNTRY); }
  function countryName(p) { return C.name(countryOf(p)); }

  function mount(o) {
    o = o || {};
    var cardsBox = $(o.cardsId);
    var countEl = $(o.countId);
    var emptyEl = $(o.emptyId);
    var loadingEl = $(o.loadingId);
    var qEl = $(o.qId);
    var cityEl = $(o.cityId);
    var cityChipsBox = $(o.cityChipsId);
    var typeChipsBox = $(o.chipsId);
    var countryEl = $(o.countrySelectId);
    var countryLink = $(o.countryLinkId);

    var fixed = o.country ? C.normalise(o.country) : "";
    var all = [];
    var country = fixed;
    var type = "all";
    var city = "";
    var q = "";

    /* Providers inside the current country choice. */
    function scope() {
      if (!country) return all;
      return all.filter(function (p) { return countryOf(p) === country; });
    }

    function matches(p) {
      if (type !== "all" && p.type !== type) return false;
      if (city && p.city !== city) return false;
      if (q) {
        var hay = [p.name, p.city, p.type, countryName(p)].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }

    function render() {
      if (!cardsBox) return;
      cardsBox.textContent = "";
      var items = scope().filter(matches);
      if (countEl) {
        countEl.textContent = items.length === 0
          ? ""
          : (window.MARAFI_LANG ? MARAFI_LANG.plural("providers", items.length) : items.length + " مزودين");
      }
      if (emptyEl) {
        emptyEl.hidden = items.length !== 0;
        emptyEl.textContent = (items.length === 0 && scope().length > 0)
          ? "مفيش نتايج مطابقة للفلتر أو البحث."
          : "لسه مفيش مزودين منشورين. أول ما صاحب الدليل يوافق على حد، هتلاقيه هنا.";
      }

      items.forEach(function (p) {
        var a = el("a", "pcard");
        a.href = "p.html?id=" + encodeURIComponent(p.username);
        if (p.photos && p.photos.length) {
          var ph = el("img", "pcard-photo");
          ph.loading = "lazy";
          ph.alt = "";
          ph.src = ETGAPI.imgUrl(p.photos[0].key, "published");
          a.appendChild(ph);
        }
        var top = el("div", "pcard-top");
        top.appendChild(el("div", "pcard-name", p.name || "مزود خدمة"));
        if (p.type) top.appendChild(el("span", "tag", window.MARAFI_LANG ? MARAFI_LANG.t(p.type) : p.type));
        a.appendChild(top);

        var bits = [];
        if (o.showCountry) bits.push(countryName(p));
        if (p.city) bits.push(p.city);
        if (p.price_pi) bits.push(p.price_pi + " π");
        a.appendChild(el("div", "pcard-meta", bits.join(" · ")));

        if (p.description) a.appendChild(el("p", "pcard-desc", p.description));
        a.appendChild(el("div", "pcard-foot", "التفاصيل ›"));
        cardsBox.appendChild(a);
      });
    }

    function chips() {
      if (!typeChipsBox) return;
      typeChipsBox.textContent = "";
      var seen = [];
      scope().forEach(function (p) { if (p.type && seen.indexOf(p.type) === -1) seen.push(p.type); });
      if (type !== "all" && seen.indexOf(type) === -1) type = "all";
      ["all"].concat(seen).forEach(function (t) {
        var b = el("button", "chip", t === "all" ? (window.MARAFI_LANG ? MARAFI_LANG.t("الكل") : "الكل") : (window.MARAFI_LANG ? MARAFI_LANG.t(t) : t));
        b.type = "button";
        b.setAttribute("aria-pressed", type === t ? "true" : "false");
        b.onclick = function () { type = t; chips(); render(); };
        typeChipsBox.appendChild(b);
      });
    }

    /* The cities of whatever is in scope: the country's cities on a country
       page, every city on the market until a country is picked. */
    function cities() {
      var seen = {};
      scope().forEach(function (p) { if (p.city) seen[p.city] = 1; });
      var list = Object.keys(seen).sort();
      if (city && list.indexOf(city) === -1) city = "";

      if (cityEl) {
        cityEl.textContent = "";
        var allOpt = el("option", null, "كل المدن");
        allOpt.value = "";
        cityEl.appendChild(allOpt);
        list.forEach(function (c) {
          var op = el("option", null, c);
          op.value = c;
          cityEl.appendChild(op);
        });
        cityEl.value = city;
        cityEl.onchange = function () { city = cityEl.value; if (cityChipsBox) cities(); render(); };
      }

      if (cityChipsBox) {
        cityChipsBox.textContent = "";
        var allChip = el("button", "chip", "كل المدن");
        allChip.type = "button";
        allChip.setAttribute("aria-pressed", city === "" ? "true" : "false");
        allChip.onclick = function () { city = ""; cities(); render(); };
        cityChipsBox.appendChild(allChip);
        list.forEach(function (c) {
          var b = el("button", "chip", c);
          b.type = "button";
          b.setAttribute("aria-pressed", city === c ? "true" : "false");
          b.onclick = function () { city = c; cities(); render(); };
          cityChipsBox.appendChild(b);
        });
      }
    }

    function paintCountryLink() {
      if (!countryLink) return;
      if (country) {
        countryLink.hidden = false;
        countryLink.href = "country.html?c=" + encodeURIComponent(country);
        countryLink.textContent = window.MARAFI_LANG ? MARAFI_LANG.t("صفحة {name} ›", {name: C.name(country)}) : ("صفحة " + C.name(country) + " ›");
      } else {
        countryLink.hidden = true;
      }
    }

    /* The picker lists the countries that actually have approved providers,
       with their counts, so a visitor never lands on an empty country. */
    function countries(rows) {
      if (!countryEl) return;
      countryEl.textContent = "";
      var allOpt = el("option", null, "كل الدول");
      allOpt.value = "";
      countryEl.appendChild(allOpt);
      (rows || []).forEach(function (r) {
        var op = el("option", null, C.name(r.code) + " (" + r.providers + ")");
        op.value = r.code;
        countryEl.appendChild(op);
      });
      if (country && !(rows || []).some(function (r) { return r.code === country; })) {
        var op = el("option", null, C.name(country));
        op.value = country;
        countryEl.appendChild(op);
      }
      countryEl.value = country;
      countryEl.onchange = function () {
        country = countryEl.value;
        type = "all";
        city = "";
        paintCountryLink();
        chips();
        cities();
        render();
        if (o.onCountry) o.onCountry(country);
      };
      paintCountryLink();
    }

    function load() {
      var providersCall = ETGAPI.providers(fixed || "");
      var countriesCall = (!fixed && ETGAPI.countries) ? ETGAPI.countries() : null;
      var both = countriesCall
        ? Promise.all([providersCall, countriesCall.catch(function () { return { countries: [] }; })])
        : providersCall.then(function (d) { return [d, null]; });

      both.then(function (res) {
        var d = res[0] || {};
        all = (d.providers || []).slice();
        all.sort(function (a, b) {
          return String(b.updated_at || "").localeCompare(String(a.updated_at || ""));
        });
        if (loadingEl) loadingEl.hidden = true;
        if (res[1]) countries(res[1].countries || []);
        chips();
        cities();
        render();
        if (o.onLoad) o.onLoad(scope(), all);
      }).catch(function () {
        if (loadingEl) {
          loadingEl.hidden = false;
          loadingEl.textContent = "مش عارفين نحمّل السوق دلوقتي. حاول تحدّث الصفحة.";
        }
      });
    }

    if (qEl) {
      qEl.oninput = function () { q = qEl.value.trim().toLowerCase(); render(); };
    }

    load();
    return { reload: load };
  }

  return { mount: mount };
})();

