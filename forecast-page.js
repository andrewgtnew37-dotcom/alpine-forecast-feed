/* Alpine Desk: the forecast on a resort page (/resorts/<id>/).
   view(): the numbers on the page, worked out by forecast-core.js. html() and line(): those numbers as HTML, in one language and unit system.
   The scheduled refresh (tools/refresh_forecasts.mjs) runs the same functions in Node and writes the result into the page, so it is there without scripts.
   In the browser start() draws it again in the reader's language and units, then with the newest forecast. It uses the app's own saved answers (same
   addresses, same IndexedDB store) and the reader's own model and elevation, so the page and the app show the same call.
   Texts: i18n/forecast-page.js, written by tools/build_resort_pages.mjs from the app's dictionaries. */
(function(root){
'use strict';
var C=root.AlpineCore,isNum=C.isNum;
var HOURS=[24,72,168];
/* p: a place from data/forecast/places.json. raws: Open-Meteo's answer for each of its heights. saved: when they were fetched (ms). */
function view(p,raws,saved,model,band){
  var S=raws.map(function(r,i){return C.prep(r,p.bands[i])}),bi=C.clamp(isNum(band)?band:1,0,S.length-1),top=S.length-1,low=C.lowHill(p.bands);
  var x=C.skiDays(S[bi],1,'day',low)[0]||null,hi=x&&C.skiDay(S[top],x.date,'day',low),better=null;
  if(x&&bi<top&&hi&&hi.pts>x.pts+1)better=hi.g;
  return {saved:saved,off:raws[0].utc_offset_seconds||0,model:model,band:bi,
    day:x&&{date:x.date,open:C.openOn(p,x.date),g:x.g,bb:x.bb,why:x.why,better:better,prec:x.prec,fresh:isNum(x.night)&&isNum(x.snow)?[x.fresh,x.night,x.snow]:null,
      line:isNum(x.flLo)?[Math.max(0,x.flLo-300),Math.max(0,x.flHi-300)]:null,gust:hi?hi.gust:null,wind:hi?hi.wind.k:'wind.na'},
    snow:S.map(function(D){return HOURS.map(function(n){return C.snowNext(D,n)})})};
}
/* good enough to replace what is on the page? The 7-day column alone may be empty: some models end sooner. */
function complete(v){
  var d=v&&v.day;
  return !!(d&&d.why.length&&!d.why.some(function(w){return w.k==='why.incomplete'||w.k==='why.no_snow_est'||w.k==='why.fresh'&&!isNum(w.n)})&&d.line&&isNum(d.prec)&&isNum(d.gust)&&v.snow.every(function(r){return isNum(r[0])&&isNum(r[1])}));
}

/* ---------- words and numbers, by the same rules as the app ---------- */
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function cap(s){s=String(s);return s.charAt(0).toUpperCase()+s.slice(1)}
/* L: a row of the language table in lang-picker.js; dict: that language's texts, en: the English ones */
function words(L,dict,en,imperial){
  var eu=!!L.clock24;
  function t(k,v){var s=dict&&dict[k]!=null?dict[k]:en[k];if(s==null)throw new Error('no text for '+k);if(v)s=s.replace(/\{(\w+)\}/g,function(m,x){return v[x]!=null?v[x]:m});return L.unitNbsp?s.replace(/(\d) (?=(?:cm|km\/h|m|%)(?![\wæøåäöÆØÅÄÖ]))/g,'$1\u00a0'):s}
  function num(x){return x<0.05?'0':x<10?x.toFixed(1).replace('.',L.decimal||'.'):String(Math.round(x))}
  return {t:t,imp:imperial,uS:imperial?'in':'cm',uV:imperial?'mph':'km/h',
    snow:function(v){return isNum(v)?num(imperial?v/2.54:v):'–'},
    speed:function(v){return String(Math.round(imperial?v/1.609344:v))},
    height:function(v){return Number(imperial?Math.round(v*3.28084/10)*10:Math.round(v)).toLocaleString(L.locale)+(eu?'\u00a0':' ')+(imperial?'ft':'m')},
    date:function(d){return cap(new Intl.DateTimeFormat(L.locale,{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z')))},
    stamp:function(ms,off){   /* resort time, whatever the reader's clock says */
      var d=new Date(ms+off*1000),day=new Intl.DateTimeFormat(L.locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(d);
      var o=eu?{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'}:{hour:'numeric',minute:'2-digit',hourCycle:'h12',timeZone:'UTC'};
      return day+(L.code==='ja'?' ':', ')+new Intl.DateTimeFormat(L.locale,o).formatToParts(d).map(function(x){return x.type==='dayPeriod'?x.value.replace(/\./g,'').toLowerCase():x.value}).join('').replace(/\s+/g,'\u00a0')},
    zone:function(off){var a=Math.abs(off)/60,m=a%60;return t('tz.resort')+' UTC'+(off<0?'\u2212':'+')+Math.floor(a/60)+(m?':'+(m<10?'0':'')+m:'')}};
}
function lineText(v,W){var a=Math.round(v.day.line[0]/50)*50,b=Math.round(v.day.line[1]/50)*50;return {a:a,b:b,text:a===b?W.t('page.line_one',{a:W.height(a)}):W.t('page.line_range',{a:W.height(a),b:W.height(b)})}}
var MODEL={ecmwf:'ECMWF',gfs:'GFS',gem:'GEM',icon:'ICON',jma:'JMA'};
function html(p,v,W,failed){
  var t=W.t,d=v.day,B=p.bands,b=B[v.band],top=B[B.length-1],bn=function(x){return t('band.'+x.name)},at=function(x){return esc(bn(x))+' '+W.height(x.elev)},ter=p.terrain;
  var o='<h2 id="fc-h">'+esc(t('page.q'))+'</h2>';
  if(d){
    o+='<p class="fc-when"><b>'+esc(W.date(d.date))+'</b>'+(d.open?' · '+esc(t('time.ski_hours'))+' · '+at(b):'')+'</p>';
    if(!d.open)o+='<p class="fc-call vd-closed"><b>'+esc(t('season.closed'))+'</b></p>';
    else{
      var why=cap(d.why.map(function(w){return t(w.k,w.k==='why.fresh'?{n:W.snow(w.n),u:W.uS}:null)}).join(', '))+'.';
      o+='<p class="fc-call vd-'+d.g+'"><b>'+esc(t('grade.'+d.g))+'</b>'+(d.bb?' <span class="fc-bb">'+esc(t(d.bb===2?'verdict.bbpd':'verdict.bb'))+'</span>':'')+' <span class="fc-why">'+esc(why)+(d.better?' '+esc(t('call.better',{band:bn(top),h:W.height(top.elev),verdict:t('grade.'+d.better).toLowerCase()}).trim()):'')+'</span></p>';
      if(d.fresh&&d.fresh[0]>=0.5)o+='<p class="fc-by">'+esc(t('snow.about',{fresh:W.snow(d.fresh[0]),night:W.snow(d.fresh[1]),snow:W.snow(d.fresh[2]),u:W.uS}))+'</p>';
    }
  }
  o+='<div class="fc-snow"><table><caption>'+esc(t('page.snow'))+' ('+W.uS+')</caption><thead><tr><th scope="col">'+esc(t('ctl.elevation'))+'</th><th scope="col">'+esc(t('page.hours',{n:24}))+'</th><th scope="col">'+esc(t('page.hours',{n:72}))+'</th><th scope="col">'+esc(t('week.title'))+'</th></tr></thead><tbody>'+
    B.map(function(x,i){return '<tr><th scope="row">'+esc(bn(x))+' <small>'+W.height(x.elev)+'</small></th>'+v.snow[i].map(function(s){return '<td>'+W.snow(s)+'</td>'}).join('')+'</tr>'}).reverse().join('')+'</tbody></table></div>';
  if(d&&d.line){
    var L=lineText(v,W),wet=isNum(d.prec)&&d.prec>=0.5,tag=!wet?'':L.b<B[0].elev?t(ter?'rain.tag_to_run':'rain.tag_to_base'):L.a>top.elev?t(ter?'rain.tag_above_terrain':'rain.tag_above_summit'):'';
    o+='<dl class="fc-facts"><div><dt>'+esc(t('page.line'))+'</dt><dd>'+esc(cap(L.text))+(tag?'. '+esc(tag):'')+'</dd></div>';
    o+='<div><dt>'+(top.name==='Summit'?esc(t('page.wind')):esc(t('call.row.wind'))+' · '+at(top))+'</dt><dd>'+esc(isNum(d.gust)?t('page.gust',{g:W.speed(d.gust),u:W.uV})+'. '+t(d.wind):t('wind.na'))+'</dd></div></dl>';
  }
  return o+'<p class="fc-updated"><time datetime="'+new Date(v.saved).toISOString()+'">'+esc(t('page.updated',{time:W.stamp(v.saved,v.off),zone:W.zone(v.off)}))+'</time> · '+MODEL[v.model]+' · '+esc(t('hero.kicker'))+'</p>'+(failed?'<p class="fc-stale" role="status">'+esc(t('page.stale'))+'</p>':'');
}
/* the snow line on the elevation strip: a band from the lowest to the highest snow line of the ski day. s: {top,bot,max,labels} of the drawing */
function line(v,W,s){
  if(!v.day||!v.day.line)return '';
  var L=lineText(v,W),y=function(m){return s.bot-(s.bot-s.top)*Math.min(m,s.max)/s.max},a=y(L.b),b=y(L.a);
  var free=function(ty){return ty>s.top+8&&s.labels.every(function(l){return ty<l-22||ty-13>l+18})},ty=[a-6,b+16].filter(free)[0];
  return '<rect class="sl-band" x="44" width="176" y="'+(b-a<3?(a+b)/2-1.5:a).toFixed(1)+'" height="'+Math.max(3,b-a).toFixed(1)+'"/>'+(ty===undefined?'':'<text class="sl-t" x="220" y="'+ty.toFixed(1)+'" text-anchor="end">'+esc(W.t('page.line'))+'</text>');
}
root.AlpineForecastPage={view:view,complete:complete,words:words,html:html,line:line};
if(typeof document==='undefined')return;

/* ---------- in the browser ---------- */
var FRESH=30*60000;   /* the app reuses an answer for 30 minutes too (readJSON in index.html) */
function pref(k){try{return JSON.parse(localStorage.getItem('alpinedesk.'+k))||{}}catch(e){return {}}}
var db=null;
function store(){return db||(db=new Promise(function(ok){try{var q=indexedDB.open('alpinedesk-cache',1);q.onupgradeneeded=function(){q.result.createObjectStore('r')};q.onsuccess=function(){ok(q.result)};q.onerror=q.onblocked=function(){ok(null)}}catch(e){ok(null)}}))}
function read(url){return store().then(function(d){return d&&new Promise(function(ok){try{var q=d.transaction('r').objectStore('r').get(url);q.onsuccess=function(){ok(q.result||null)};q.onerror=function(){ok(null)}}catch(e){ok(null)}})})}
function keep(url,rec){store().then(function(d){if(d)try{d.transaction('r','readwrite').objectStore('r').put(rec,url)}catch(e){}})}
function get(url){
  return read(url).then(function(c){
    if(c&&c.body&&c.body.hourly&&Date.now()-c.t<FRESH)return c;
    return fetch(url).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(function(j){var rec={t:Date.now(),body:j};keep(url,rec);return rec});
  });
}
function start(){
  var box=document.getElementById('forecast'),data=document.getElementById('fc-data');if(!box||!data)return;
  var D=JSON.parse(data.textContent),p=D.place,v=D.view,failed=false,svg=document.querySelector('.strip svg'),slot=svg&&svg.querySelector('.sl');
  function draw(){
    if(!v)return;
    var texts=root.AlpineForecastText,code=root.AlpineLang?AlpineLang.get():'en',L=(root.AlpineLanguages||[]).filter(function(x){return x.code===code})[0];if(!L)return;
    var W=words(L,texts[code],texts.en,pref('prefs').units==='imperial');
    box.innerHTML=html(p,v,W,failed);
    if(slot)slot.innerHTML=line(v,W,{top:+svg.dataset.top,bot:+svg.dataset.bot,max:+svg.dataset.max,labels:svg.dataset.labels.split(',').map(Number)});
  }
  root.AlpineForecastPage.draw=draw;draw();   /* static-pages.js calls draw() when the language changes */
  var pick=pref('models')[p.cc],model=C.MODEL_ID[pick]&&(pick!=='jma'||C.jmaCovers(p))?pick:p.model,band=pref('sel').band;
  Promise.all(p.bands.map(function(b){return get(C.detUrl(p,b,C.MODEL_ID[model]))})).then(function(r){
    var n=view(p,r.map(function(x){return x.body}),Math.min.apply(null,r.map(function(x){return x.t})),model,band);
    if(!n.day)throw new Error('incomplete');
    v=n;failed=false;draw();
  }).catch(function(e){failed=true;draw();console.warn('[Alpine Desk] live forecast: '+(e&&e.message))});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})(typeof window!=='undefined'?window:globalThis);
