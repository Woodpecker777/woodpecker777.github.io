/* The country dimension of the marketplace.
 *
 * A provider belongs to one country (ISO 3166-1 alpha-2, stored as `country`
 * on the provider record), and the market can be browsed country by country.
 * The app started in Egypt, so a record with no country counts as Egypt.
 *
 * Country names are not hard-coded here: they come from the browser's own
 * locale data (Intl.DisplayNames), which is why there is no second copy of
 * 250 names to keep in step, and why the Arabic spelling matches the phone.
 */
window.ETGCOUNTRIES = (function () {
  "use strict";

  var DEFAULT_COUNTRY = "EG";

  var CODES = (
    "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ " +
    "CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR " +
    "GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP " +
    "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT " +
    "MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW " +
    "SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG " +
    "UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW"
  ).split(" ");

  var display = {};

  function names(locale) {
    try {
      if (typeof Intl !== "undefined" && Intl.DisplayNames) {
        return new Intl.DisplayNames([locale], { type: "region" });
      }
    } catch (e) {}
    return null;
  }

  /* The Arabic name, falling back to the English one, then to the code, so a
     provider is never shown as a blank. */
  function name(code) {
    var c = String(code || "").toUpperCase();
    if (!c) return "";
    if (display[c] != null) return display[c];
    var out = c;
    var ar = names("ar");
    if (ar) {
      try {
        var v = ar.of(c);
        if (v && v !== c) out = v;
      } catch (e) {}
    }
    if (out === c) {
      var en = names("en");
      if (en) {
        try {
          var w = en.of(c);
          if (w && w !== c) out = w;
        } catch (e) {}
      }
    }
    display[c] = out;
    return out;
  }

  var sorted = null;

  /* Every country, Arabic name first, in the order a person would scan it. */
  function all() {
    if (sorted) return sorted;
    var list = CODES.map(function (c) { return { code: c, name: name(c) }; });
    try {
      list.sort(function (a, b) { return a.name.localeCompare(b.name, "ar"); });
    } catch (e) {
      list.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
    }
    sorted = list;
    return sorted;
  }

  function has(code) {
    return CODES.indexOf(String(code || "").toUpperCase()) !== -1;
  }

  function normalise(code) {
    var c = String(code || "").trim().toUpperCase();
    return has(c) ? c : DEFAULT_COUNTRY;
  }

  return {
    DEFAULT_COUNTRY: DEFAULT_COUNTRY,
    codes: function () { return CODES.slice(); },
    name: name,
    all: all,
    has: has,
    normalise: normalise
  };
})();
