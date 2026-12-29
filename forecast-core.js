/* Alpine Desk: the forecast rules, in one place. No text and no page elements, only numbers and dictionary keys.
   Used by the app (index.html), by the forecast on the resort pages (forecast-page.js) and, in Node, by the scheduled refresh (tools/refresh_forecasts.mjs),
   so a verdict is always worked out the same way. Every function here came out of index.html unchanged in V5.40; tools/dev/test-core.mjs compares the two.
   why: [{k: dictionary key, n: cm of new snow for why.fresh}]; wind.k is a dictionary key too. low = lowHill(bands). */
(function(root){
'use strict';
var API='https://api.open-meteo.com/v1/forecast',D2R=Math.PI/180;
function isNum(v){return typeof v==='number'&&isFinite(v)}
function clamp(v,a,b){return Math.min(b,Math.max(a,v))}
function pct(sorted,p){if(!sorted.length)return NaN;var x=(sorted.length-1)*p,lo=Math.floor(x),hi=Math.ceil(x);return sorted[lo]+(sorted[hi]-sorted[lo])*(x-lo)}
function median(arr){var s=arr.slice().sort(function(a,b){return a-b});return pct(s,.5)}
function snowFrac(t){if(!isNum(t))return 0;return t<=0?1:t>=2?0:(2-t)/2}
/* share of precipitation that falls as snow at a given height: snow level = freezing level minus 300 m, with a +/-150 m transition */
function snowShare(elev,fl,t){if(isNum(fl)&&isNum(elev)){return clamp((elev-(fl-450))/300,0,1)}return snowFrac(t)}   /* V5.39: the snow level may lie below sea level, so a hill at 60 m in deep cold gets all its snow */
function icy(c){return c===56||c===57||c===66||c===67}   /* the model's own codes for freezing drizzle and freezing rain */

/* ---------- which model ---------- */
var MODEL_ID={ecmwf:'ecmwf_ifs025',gfs:'gfs_global',gem:'gem_global',icon:'icon_global',jma:'jma_seamless'};
function placeCC(p){return String(p.cc||p.country_code||'').toUpperCase()}
var APAC_CC={AU:'oc',NZ:'oc',KR:'asia',CN:'asia',KZ:'asia',KG:'asia',UZ:'asia',TJ:'asia',MN:'asia',IN:'asia',PK:'asia',IR:'asia',LB:'asia',IL:'asia'};
function apacPlace(p){return !!(p&&!p.eu&&(p.apac||APAC_CC[p.cc]||p.cc==='RU'&&p.lon>60))}   /* Japan keeps its own region */
function europePlace(p){return !!(p&&!apacPlace(p)&&(p.eu||/^(NO|SE|FI)$/.test(p.cc||'')||(root.AlpineEuropeCountries||{})[p.cc]))}
/* V5.37: JMA's 5 km model also covers Korea, north-east China and the far south-east of Russia, so it is offered there too */
var JMA_BOX=[120,22.4,150,47.6];
function jmaCovers(p){return !!p&&(p.cc==='JP'||apacPlace(p)&&p.lon>=JMA_BOX[0]&&p.lon<=JMA_BOX[2]&&p.lat>=JMA_BOX[1]&&p.lat<=JMA_BOX[3])}
/* V5.28: the model follows the place. A country whose weather service has a model here uses that one. Anywhere else uses the model whose home area
   [west, south, east, north] is closest; ECMWF is Europe's, so it covers every European country without its own. A model picked by hand is kept
   for that country only ('alpinedesk.models', {country: model}). The older app-wide choice is no longer read: it would win over the place everywhere. */
var MODEL_OWN={CA:'gem',US:'gfs',JP:'jma',DE:'icon'};
var MODEL_HOME={ecmwf:[-25,34,45,72],gem:[-141,49,-52,72],gfs:[-125,25,-67,49]};
function homeKm(p,b){   /* great-circle distance to the nearest point of a home area; 0 inside it */
  var la=Math.max(b[1],Math.min(b[3],p.lat)),dw=((b[0]-p.lon)%360+540)%360-180,de=((p.lon-b[2])%360+540)%360-180,inside=p.lon>=b[0]&&p.lon<=b[2];
  var dl=inside?0:Math.min(Math.abs(dw),Math.abs(de)),c=Math.sin(p.lat*D2R)*Math.sin(la*D2R)+Math.cos(p.lat*D2R)*Math.cos(la*D2R)*Math.cos(dl*D2R);
  return 6371*Math.acos(Math.max(-1,Math.min(1,c)));
}
function modelFor(p){
  var own=MODEL_OWN[placeCC(p)];if(own)return own;if(europePlace(p))return 'ecmwf';if(jmaCovers(p))return 'jma';
  return Object.keys(MODEL_HOME).map(function(k){return {k:k,d:homeKm(p,MODEL_HOME[k])}}).sort(function(a,b){return a.d-b.d})[0].k;
}

/* ---------- seasons ---------- */
var SEASON_JP=[11,5],SEASON_BY_ID={'jp-mount-gassan-ski-resort':[4,7]};
function seasonOf(p){return p&&(p.season||SEASON_BY_ID[p.id]||(p.cc==='JP'?SEASON_JP:null))||null}
function openIn(p,month){var s=seasonOf(p);return !s||(s[0]<=s[1]?month>=s[0]&&month<=s[1]:month>=s[0]||month<=s[1])}
function openOn(p,date){return openIn(p,+String(date).slice(5,7))}

/* ---------- the request and its answer ---------- */
var HOURLY='temperature_2m,apparent_temperature,precipitation,snowfall,weather_code,wind_speed_10m,wind_gusts_10m,freezing_level_height,wind_speed_850hPa,wind_direction_850hPa,geopotential_height_850hPa,wind_speed_700hPa,wind_direction_700hPa,geopotential_height_700hPa,cloud_cover_low,cloud_cover,visibility,wind_speed_800hPa,wind_direction_800hPa,geopotential_height_800hPa,temperature_925hPa,temperature_850hPa,temperature_700hPa,geopotential_height_925hPa';
var DAILY='weather_code,sunrise,sunset,uv_index_max';
var CURRENT='temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,pressure_msl,relative_humidity_2m';
/* GeoJSON points use longitude first. A single-band hill always uses its terrain point. */
function bandPoint(p,b){
  var pair=p.bands.length>1&&(b===p.bands[0]?p.basePoint:b===p.bands[p.bands.length-1]?p.summitPoint:null);
  return pair&&isNum(pair[0])&&isNum(pair[1])?pair:[p.lon,p.lat];
}
function detUrl(p,b){
  var q=new URLSearchParams({latitude:bandPoint(p,b)[1],longitude:bandPoint(p,b)[0],elevation:b.elev,hourly:HOURLY,daily:DAILY,current:CURRENT,timezone:p.timezone||'auto',forecast_days:'10',past_days:'1',wind_speed_unit:'kmh'});
  if(arguments.length>2&&arguments[2])q.set('models',arguments[2]);
  return API+'?'+q.toString();
}
/* V5.8: ECMWF and GEM publish no freezing level, so it is worked out from that same model's temperatures at 925, 850 and 700 hPa (about 800, 1,500 and 3,000 m):
   find where the temperature crosses 0 degrees, or step down or up at 6.5 degrees per km past the last level. Checked on 168 hours at Whistler against GFS and ICON, which do publish one:
   median difference 39 m (GFS) and 83 m (ICON). Used only when the model has no freezing level of its own, and always labelled as an estimate. */
function flFromLevels(L){
  L=L.filter(function(x){return isNum(x[0])&&isNum(x[1])}).sort(function(a,b){return a[0]-b[0]});
  if(!L.length)return null;
  if(L[0][1]<=0)return Math.max(0,L[0][0]+L[0][1]/0.0065);
  for(var i=0;i<L.length-1;i++){var a=L[i],b=L[i+1];if(a[1]>0&&b[1]<=0)return a[0]+a[1]/(a[1]-b[1])*(b[0]-a[0])}
  var t=L[L.length-1];return t[0]+t[1]/0.0065;
}
/* V5.18: Open-Meteo stamps every hour with ONE fixed UTC offset for the whole answer (checked on the archive API for
   8 Mar 2026 and 2 Nov 2025 in America/Vancouver: 24 stamps a day, no gap and no repeat). After a daylight-saving switch the
   stamps are then an hour off the resort's clock. wallTimes() gives each stamp's real local time in the resort's zone, so a
   window like "4 pm the day before to 4 pm" is 23 or 25 hours long on those days instead of 24. On every other day it equals
   the stamp. If the zone name does not fit the offset at either end of the series, the stamps are used as they are. */
function wallTimes(time,off,tz){
  if(!time||!time.length||!tz||/^(GMT|UTC)$/i.test(tz)||typeof Intl!=='object')return time;
  try{
    var f=new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
    var at=function(ms){var o={};f.formatToParts(new Date(ms)).forEach(function(x){o[x.type]=x.value});return o.year+'-'+o.month+'-'+o.day+'T'+(o.hour==='24'?'00':o.hour)+':00'};
    var inst=function(t){return Date.parse(t+':00Z')-off*1000};
    var fits=function(t){return at(inst(t))===t.slice(0,13)+':00'};
    if(!fits(time[0])&&!fits(time[time.length-1]))return time;
    return time.map(function(t){return at(inst(t))});
  }catch(e){return time}
}
function prep(raw,band){
  var h=raw.hourly,c=raw.current||{},flEst=false;
  if(!h||!Array.isArray(h.time)||!h.time.length)throw new Error("Forecast response has no hourly time series");
  var key=(c.time||h.time[Math.min(24,h.time.length-1)]||'').slice(0,13);
  var i=-1;for(var k=0;k<h.time.length;k++){if(h.time[k].slice(0,13)===key){i=k;break}}
  if(i<0)i=Math.min(24,h.time.length-1);
  if(!(h.freezing_level_height||[]).some(isNum)&&(h.temperature_850hPa||[]).some(isNum)){
    var est=h.time.map(function(_,k){return flFromLevels([[(h.geopotential_height_925hPa||[])[k],(h.temperature_925hPa||[])[k]],[(h.geopotential_height_850hPa||[])[k],(h.temperature_850hPa||[])[k]],[(h.geopotential_height_700hPa||[])[k],(h.temperature_700hPa||[])[k]]])});
    if(est.some(isNum)){h=Object.assign({},h,{freezing_level_height:est.map(function(v){return isNum(v)?Math.round(v):null})});flEst=true}
  }
  var prec=h.precipitation||[],temp=h.temperature_2m||[],sn=h.snowfall||[];
  var wall=wallTimes(h.time,raw.utc_offset_seconds||0,raw.timezone);
  var flh=h.freezing_level_height||[],wcs=h.weather_code||[],r101=h.time.map(function(_,k){var p=prec[k],f=flh[k],t=temp[k];if(isNum(p)&&icy(wcs[k]))return 0;   /* V5.39: freezing rain is never snow */
    return isNum(p)&&(isNum(f)||isNum(t))?p*snowShare(band.elev,isNum(f)?f:null,isNum(t)?t:null):null});
  function sum(arr,a,b){var s=0,n=0,lo=Math.max(0,a),hi=Math.min(arr.length,b),expected=Math.max(0,hi-lo);for(var k=lo;k<hi;k++){if(isNum(arr[k])){s+=arr[k];n++}}return expected&&n===expected?s:null}
  var today=wall[i].slice(0,10),k0=0;
  for(var q=0;q<h.time.length;q++){if(wall[q].slice(0,10)===today){k0=q;break}}
  var dm={},dd=raw.daily||{};
  (dd.time||[]).forEach(function(t,j){dm[t]={code:(dd.weather_code||[])[j],sr:(dd.sunrise||[])[j],ss:(dd.sunset||[])[j],uv:(dd.uv_index_max||[])[j]}});
  var days=[],d=null;
  for(var m=k0;m<h.time.length;m++){
    var dt=wall[m].slice(0,10);
    if(!d||d.date!==dt){d={date:dt,prec:0,snowWE:0,rainWE:0,model:0,gust:null,tmax:null,tmin:null,n:0,nPrec:0,nSnow:0,nModel:0,flSum:0,flN:0,flMin:1e9,flMax:-1e9};days.push(d)}
    var fz=(h.freezing_level_height||[])[m];
    if(isNum(fz)){d.flSum+=fz;d.flN++;d.flMin=Math.min(d.flMin,fz);d.flMax=Math.max(d.flMax,fz)}
    if(isNum((h.wind_gusts_10m||[])[m]))d.gust=d.gust==null?h.wind_gusts_10m[m]:Math.max(d.gust,h.wind_gusts_10m[m]);
    if(isNum(temp[m])){d.tmax=d.tmax==null?temp[m]:Math.max(d.tmax,temp[m]);d.tmin=d.tmin==null?temp[m]:Math.min(d.tmin,temp[m])}
    d.n++;
  }
  /* V5.12: every rain and snow total in the app is for one window, the ski day: 4 pm the day before to 4 pm (24 hours ending when lifts close, so overnight snow counts).
     An hour is stamped with its end, so hours stamped 17:00 to 23:00 belong to the next ski day. Temperatures, gusts and the freezing level stay on calendar days. */
  var byD={};days.forEach(function(x){byD[x.date]=x});
  for(var m2=Math.max(0,k0-7);m2<h.time.length;m2++){
    var dq=byD[skiDateOf(wall[m2])];if(!dq)continue;
    var fz2=(h.freezing_level_height||[])[m2],p2=isNum(prec[m2])?prec[m2]:null,f2=snowShare(band.elev,isNum(fz2)?fz2:null,isNum(temp[m2])?temp[m2]:null);
    if(p2!=null){dq.prec+=p2;dq.nPrec++;if(isNum(fz2)||isNum(temp[m2])){dq.snowWE+=p2*f2;dq.rainWE+=p2*(1-f2);dq.nSnow++}}
    if(isNum(sn[m2])){dq.model+=sn[m2];dq.nModel++}
  }
  days.forEach(function(x){var e=dm[x.date]||{};x.code=e.code;x.sr=e.sr;x.ss=e.ss;x.uv=e.uv;x.flAvg=x.flN?x.flSum/x.flN:null});
  var fl=(h.freezing_level_height||[])[i];
  return {raw:raw,band:band,i:i,h:h,c:c,r101:r101,days:days,flEst:flEst,wall:wall,
    past24:sum(r101,i-24,i),next24:sum(r101,i,i+24),next120:sum(r101,i,i+120),
    mPast24:sum(sn,i-24,i),mNext24:sum(sn,i,i+24),mNext120:sum(sn,i,i+120),
    prec24:sum(prec,i,i+24),fl:fl,snowLine:isNum(fl)?Math.max(0,fl-300):null};
}
function hv(D,name,k){var a=D.h[name];return a&&isNum(a[k])?a[k]:null}
/* 10:1 snow in the next n hours at this height, counted like prep's next24; null when an hour is missing */
function snowNext(D,n){var s=0;if(D.i+n>D.r101.length)return null;for(var k=D.i;k<D.i+n;k++){if(!isNum(D.r101[k]))return null;s+=D.r101[k]}return s}

/* ---------- the ski day and the call ---------- */
/* V5.39: the wind near 1,950 m says nothing about lifts on a hill that ends a kilometre lower: there only the gusts at the hill count */
function lowHill(bands){var t=bands&&bands.length?bands[bands.length-1].elev:null;return isNum(t)&&t<900}
function ridgeW(D,k,low){if(low)return null;var s=hv(D,'wind_speed_800hPa',k);return s==null?hv(D,'wind_speed_850hPa',k):s}
/* a rule of thumb, not the resort's lift criteria: g = surface gust, r = free-air wind near the ridge, both km/h.
   Exposed ridges blow harder than the free air beside them: on 10 Nov 2026 the model had about 40 km/h at 800 hPa while the resort's page showed 77 km/h at Whistler Peak. So the free-air thresholds sit well below the gust thresholds. */
var WRISK=[{c:'ok',n:0},{c:'mid',n:1},{c:'warn',n:2},{c:'bad',n:3}];   /* labels come from the dictionary: 'wind.'+n */
function windRisk(g,r){var ng=isNum(g),nr=isNum(r);if(!ng&&!nr)return {k:'wind.na',c:'mid',n:0};var a=!ng?0:g>=80?3:g>=60?2:g>=40?1:0,b=!nr?0:r>=50?3:r>=35?2:r>=22?1:0,o=WRISK[Math.max(a,b)];return {k:'wind.'+o.n,c:o.c,n:o.n,available:(ng?1:0)+(nr?1:0)}}
/* V5.18: the ski day and the snow windows, in resort time. Change them here. Hours are stamped with their end, so the hour 9 to 10 am is stamped 10:00. */
var SKI_HRS={from:9,to:16};       /* ski hours, 9 am to 4 pm (the header says "Ski hours, 9 am to 4 pm") */
var SNOW_WIN={eve:16,wake:10};    /* overnight window: from 4 pm the day before to 10 am, the powder you wake up to */
/* Pick your day's three windows: [from-hour, from the day before?, to-hour] */
var PICK_WINS={day:[SNOW_WIN.eve,true,SKI_HRS.to],night:[SNOW_WIN.eve,true,SNOW_WIN.wake],ski:[SKI_HRS.from,false,SKI_HRS.to]};
function hoursOf(D,date,h0,h1){var t=D.wall||D.h.time,o=[];for(var k=0;k<t.length;k++){if(t[k].slice(0,10)===date){var h=+t[k].slice(11,13);if(h>=h0&&h<=h1)o.push(k)}}return o}
function addDay(date,n){return new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7)-1,+date.slice(8,10)+n)).toISOString().slice(0,10)}
/* V5.12: the ski day an hour belongs to (hours are stamped with their end; 17:00 to 23:00 count toward tomorrow) */
function skiDateOf(t){return +t.slice(11,13)>=SNOW_WIN.eve+1?addDay(t.slice(0,10),1):t.slice(0,10)}
/* V5.18: 10:1 snow in one of Pick your day's windows for the ski day 'date': the hours whose real end time is after the start and at
   or before the end. It sums what exists and says when it is partial (the window starts before the data or runs past it, or hours are missing). */
function pad2(n){return (n<10?'0':'')+n}
function winSnow(D,date,win){
  var w=PICK_WINS[win]||PICK_WINS.day,t=D.wall||D.h.time,a=(w[1]?addDay(date,-1):date)+'T'+pad2(w[0])+':00',a1=(w[1]?addDay(date,-1):date)+'T'+pad2(w[0]+1)+':00',b=date+'T'+pad2(w[2])+':00';
  var ks=[],s=0,n=0;for(var k=0;k<t.length;k++){if(t[k]>a&&t[k]<=b){ks.push(k);if(isNum(D.r101[k])){s+=D.r101[k];n++}}}
  var covered=t.length&&t[0]<=a1&&t[t.length-1]>=b;
  return {v:n?s:null,n:n,ks:ks,partial:n>0&&(!covered||n<ks.length),from:a,to:b};
}
/* one ski day (9 am to 4 pm, resort time) at this band: totals, the snow that fell overnight before it, wind, cloud, and a transparent score */
function skiDay(D,date,win,low){
  var sum=hoursOf(D,date,SKI_HRS.from+1,SKI_HRS.to),ins=hoursOf(D,date,SKI_HRS.from,SKI_HRS.to),night=hoursOf(D,addDay(date,-1),SNOW_WIN.eve+1,23).concat(hoursOf(D,date,0,SKI_HRS.from));
  if(ins.length<6)return null;
  var h=D.h,o={date:date,snow:0,rain:0,prec:0,night:0,gust:null,ridge:null,tmin:null,tmax:null,cloud:null,vis:null,sl:[],fl:[]},cs=0,cn=0,precN=0,splitN=0,snowN=0,nightN=0,ice=0,gN=0,rN=0,tN=0,vN=0,flN=0,wetN=0;
  sum.forEach(function(k){var p=h.precipitation[k],sn=D.r101[k],f=hv(D,'freezing_level_height',k);if(isNum(p)){o.prec+=p;precN++;if(p>0.05)wetN++;if(icy(hv(D,'weather_code',k)))ice+=p}if(isNum(sn)){o.snow+=sn;snowN++;if(isNum(p)){o.rain+=Math.max(0,p-sn);splitN++}}if(f!=null&&isNum(p)&&p>0.05)o.sl.push(Math.max(0,f-300))});
  night.forEach(function(k){if(isNum(D.r101[k])){o.night+=D.r101[k];nightN++}});
  ins.forEach(function(k){
    var g=hv(D,'wind_gusts_10m',k),r=ridgeW(D,k,low),t=hv(D,'temperature_2m',k),c=hv(D,'cloud_cover_low',k),v=hv(D,'visibility',k),f=hv(D,'freezing_level_height',k);
    if(g!=null){gN++;if(o.gust==null||g>o.gust)o.gust=g}
    if(r!=null){rN++;if(o.ridge==null||r>o.ridge)o.ridge=r}
    if(t!=null){tN++;o.tmin=o.tmin==null?t:Math.min(o.tmin,t);o.tmax=o.tmax==null?t:Math.max(o.tmax,t)}
    if(c!=null){cs+=c;cn++}
    if(v!=null){vN++;if(o.vis==null||v<o.vis)o.vis=v}
    if(f!=null){flN++;o.fl.push(f)}
  });
  var ts=0,tn=0;ins.forEach(function(k){var v=hv(D,'cloud_cover',k);if(v!=null){ts+=v;tn++}});o.sky=tn===ins.length&&tn?ts/tn:null;
  o.cloud=cn===ins.length&&cn?cs/cn:null;o.precAvailable=precN===sum.length&&precN>0;o.splitAvailable=splitN===sum.length&&splitN>0;o.fresh=snowN===sum.length&&nightN===night.length&&snowN&&nightN?o.night+o.snow:null;o.snow=snowN===sum.length&&snowN?o.snow:null;o.night=nightN===night.length&&nightN?o.night:null;o.rain=o.splitAvailable?o.rain:null;o.prec=o.precAvailable?o.prec:null;
  if(gN!==ins.length)o.gust=null;if(rN!==ins.length)o.ridge=null;
  if(tN!==ins.length){o.tmin=null;o.tmax=null}if(vN!==ins.length)o.vis=null;if(flN!==ins.length)o.fl=[];if(wetN!==o.sl.length)o.sl=[];
  o.slMid=o.sl.length?median(o.sl):null;o.flLo=o.fl.length?Math.min.apply(null,o.fl):null;o.flHi=o.fl.length?Math.max.apply(null,o.fl):null;
  o.wind=windRisk(o.gust,o.ridge);
  /* V5.18: Pick your day can score another window; the default (4 pm to 4 pm) keeps the totals above. Either way an incomplete window
     shows what exists, marked partial, instead of a blank. The grade below is scored from this same number, so it never contradicts the tile. */
  o.win=PICK_WINS[win]?win:'day';
  if(o.win!=='day'||!isNum(o.fresh)){var ws=winSnow(D,date,o.win);if(o.win!=='day'||ws.partial){o.fresh=ws.v;o.partial=ws.partial}}
  var pts=0,why=[];
  if(!isNum(o.fresh))why.push({k:'why.no_snow_est'});else if(o.fresh>=20){pts+=3;why.push({k:'why.fresh',n:o.fresh})}else if(o.fresh>=10){pts+=2;why.push({k:'why.fresh',n:o.fresh})}else if(o.fresh>=3){pts+=1;why.push({k:'why.fresh',n:o.fresh})}
  if(isNum(o.rain)){if(o.rain>=3){pts-=3;why.push({k:'why.rain'})}else if(o.rain>=0.5){pts-=1;why.push({k:'why.some_rain'})}}
  o.ice=ice>=0.2;if(o.ice){if(!(o.rain>=3))pts-=isNum(o.rain)&&o.rain>=0.5?2:3;why=why.filter(function(x){return x.k!=='why.some_rain'&&x.k!=='why.rain'});why.push({k:'why.ice'})}   /* V5.39 */
  if(o.wind.n===3){pts-=2;why.push({k:'why.strong_wind'})}else if(o.wind.n===2){pts-=1;why.push({k:'why.windy'})}
  if(isNum(o.cloud)){if(o.cloud>=80){pts-=1;why.push({k:'why.low_cloud'})}else if(o.cloud<=30&&isNum(o.prec)&&o.prec<0.5){pts+=1;why.push({k:'why.clear'})}}
  /* Blue Bird: a clear sky (under about a quarter cloud), light wind and a dry ski day. Blue Bird Powder Day: the same, after 10 cm or more of fresh snow. Rules of thumb from one model. */
  var clearSky=isNum(o.sky)?o.sky<=25:(isNum(o.cloud)&&o.cloud<=15);
  o.bb=(isNum(o.prec)&&o.prec<0.5&&o.wind.n<=1&&clearSky&&pts>=1)?(isNum(o.fresh)&&o.fresh>=10&&(!isNum(o.rain)||o.rain<0.5)?2:1):0;
  if(o.bb){why=why.filter(function(x){return x.k!=='why.clear'});why.push({k:o.bb===2?'why.bbpd':'why.bb'});if(o.bb===2)pts+=1}
  if(!why.length)why.push({k:isNum(o.prec)?(o.prec<0.5?'why.dry':'why.light_prec'):'why.incomplete'});
  o.pts=pts;o.why=why;
  /* V5.12: four grades, each with its own colour: Go now, Worth it, Maybe, Skip it. Blue Bird is a badge on top of the grade, not a grade. */
  o.g=o.bb===2||pts>=3?'go':pts>=1?'worth':pts>=-1?'maybe':'skip';
  return o;
}
/* the next n ski days; today counts until 3 pm resort time */
function skiDays(D,n,win,low){
  var tw=D.wall||D.h.time,hour=+tw[D.i].slice(11,13),today=tw[D.i].slice(0,10),start=hour<15?0:1,out=[];
  for(var j=start;out.length<n&&j<start+n+1;j++){var x=skiDay(D,addDay(today,j),win,low);if(!x)break;x.rel=j;out.push(x)}
  return out;
}

root.AlpineCore={isNum:isNum,clamp:clamp,pct:pct,median:median,snowFrac:snowFrac,snowShare:snowShare,icy:icy,MODEL_ID:MODEL_ID,placeCC:placeCC,APAC_CC:APAC_CC,apacPlace:apacPlace,europePlace:europePlace,JMA_BOX:JMA_BOX,jmaCovers:jmaCovers,MODEL_OWN:MODEL_OWN,MODEL_HOME:MODEL_HOME,homeKm:homeKm,modelFor:modelFor,seasonOf:seasonOf,openIn:openIn,openOn:openOn,HOURLY:HOURLY,DAILY:DAILY,CURRENT:CURRENT,bandPoint:bandPoint,detUrl:detUrl,flFromLevels:flFromLevels,wallTimes:wallTimes,prep:prep,hv:hv,snowNext:snowNext,lowHill:lowHill,ridgeW:ridgeW,windRisk:windRisk,SKI_HRS:SKI_HRS,SNOW_WIN:SNOW_WIN,PICK_WINS:PICK_WINS,hoursOf:hoursOf,addDay:addDay,skiDateOf:skiDateOf,pad2:pad2,winSnow:winSnow,skiDay:skiDay,skiDays:skiDays};
})(typeof window!=='undefined'?window:globalThis);
