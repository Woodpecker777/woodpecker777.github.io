/* The app's name and framing, in one place.
 *
 * The marketplace is no longer Egypt-only, but the name has not been settled
 * yet. So the name stays exactly as it is today and lives here: change
 * nameAr / nameEn below and every page that loads this file follows, without
 * touching the copy of any other page. The country the app started in is
 * homeCountry; everything else about countries lives in countries.js.
 */
window.ETGBRAND = (function () {
  "use strict";

  var BRAND = {
    nameAr: "دليل مصر",
    nameEn: "Egypt Travel Guide",
    homeCountry: "EG"
  };

  /* Paints the header brand and the page title from BRAND. Pages keep their
     existing markup and wording, so nothing moves on screen. */
  function apply() {
    var strong = document.querySelector(".brand-txt strong");
    var small = document.querySelector(".brand-txt small");
    var link = document.querySelector("a.brand");
    if (strong) strong.textContent = BRAND.nameAr;
    if (small) small.textContent = BRAND.nameEn;
    if (link) link.setAttribute("aria-label", BRAND.nameAr);
    if (document.title) {
      document.title = document.title
        .replace("دليل مصر", BRAND.nameAr)
        .replace("Egypt Travel Guide", BRAND.nameEn);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }

  return { BRAND: BRAND, apply: apply };
})();
