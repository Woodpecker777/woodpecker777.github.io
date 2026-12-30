/* MARAFI shared language control.
   One storage key for the whole app: "eg-lang" (the key the guide page already uses).
   On pages that carry translated strings (the guide), that page's own engine renders them;
   this file only drives the switcher, the stored choice and the shared chrome labels
   (bottom bar + header nav), which come from the same Arabic/English/French words the
   guide already ships. */
(function(){
  var KEY="eg-lang";
  var S={
    ar:{bnHome:"الرئيسية",bnGuide:"الدليل",bnMarket:"استكشف",bnProfile:"حسابي"},
    en:{bnHome:"Home",bnGuide:"Guide",bnMarket:"Market",bnProfile:"Profile"},
    fr:{bnHome:"Accueil",bnGuide:"Guide",bnMarket:"Marché",bnProfile:"Profil"}
  };
  var lang="ar";
  try{var v=localStorage.getItem(KEY); if(v==="ar"||v==="en"||v==="fr") lang=v;}catch(e){}
  function apply(){
    var d=S[lang]||S.ar;
    document.documentElement.setAttribute("lang",lang);
    document.documentElement.setAttribute("data-lang",lang);
    var els=document.querySelectorAll("[data-i18n]");
    for(var i=0;i<els.length;i++){
      var k=els[i].getAttribute("data-i18n");
      if(d[k]) els[i].textContent=d[k];
    }
    var bs=document.querySelectorAll(".lang-opt");
    for(var j=0;j<bs.length;j++){
      bs[j].setAttribute("aria-pressed", bs[j].getAttribute("data-lang")===lang ? "true":"false");
    }
  }
  function set(l){ if(l!=="ar"&&l!=="en"&&l!=="fr") return; lang=l; try{localStorage.setItem(KEY,l);}catch(e){} apply(); }
  window.MARAFI_LANG={get:function(){return lang;},set:set,apply:apply,words:S};
  function wire(){
    var bs=document.querySelectorAll(".lang-opt");
    for(var i=0;i<bs.length;i++){
      bs[i].addEventListener("click",function(){ set(this.getAttribute("data-lang")); });
    }
    apply();
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",wire); else wire();
})();
