/* Alpine Desk language picker (globe button). One control, used by the live app and by every static resort page.
   - Remembers the choice in localStorage 'alpinedesk.lang' (shared with the app).
   - AlpineLang.mount(hostElement,{cls,onChange}) builds the button + menu. The app passes onChange to re-render.
   - Static pages mount the control and translate their content through i18n/static-pages.js. */
(function () {
  'use strict';
  var KEY = 'alpinedesk.lang';
  /* V5.12: the one table of app languages. Adding a language = one row here + one dictionary file i18n.<code>.js
     (+ its column in i18n/copy-data.js and i18n/static-pages.js). Nothing else in the code names a language.
     code, native name, short label, Intl locale, navigator.language pattern, decimal mark, 24 h clock, no-break space
     before units, short weekdays (Sun first) and months, compass letters N E S W, word for "Language", optional font stack. */
  var LANGUAGES = window.AlpineLanguages = [
    { code: 'en', name: 'English', short: 'EN', locale: 'en-CA', match: '^en', decimal: '.', clock24: false, unitNbsp: false,
      wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], mon: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], compass: { N: 'N', E: 'E', S: 'S', W: 'W' }, label: 'Language' },
    { code: 'nb', name: 'Norsk bokmål', short: 'NB', locale: 'nb-NO', match: '^(nb|no|nn)\\b', decimal: ',', clock24: true, unitNbsp: true,
      wd: ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'], mon: ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'], compass: { N: 'N', E: 'Ø', S: 'S', W: 'V' }, label: 'Språk' },
    { code: 'sv', name: 'Svenska', short: 'SV', locale: 'sv-SE', match: '^sv\\b', decimal: ',', clock24: true, unitNbsp: true,
      wd: ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'], mon: ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'], compass: { N: 'N', E: 'O', S: 'S', W: 'V' }, label: 'Språk' },
    { code: 'fi', name: 'Suomi', short: 'FI', locale: 'fi-FI', match: '^fi\\b', decimal: ',', clock24: true, unitNbsp: true,
      wd: ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'], mon: ['tammi', 'helmi', 'maalis', 'huhti', 'touko', 'kesä', 'heinä', 'elo', 'syys', 'loka', 'marras', 'joulu'], compass: { N: 'P', E: 'I', S: 'E', W: 'L' }, label: 'Kieli' },
    /* V5.16: Japanese. Compass letters compose the way Japanese names directions: NNW → 北北西, NE → 北東. */
    { code: 'ja', name: '日本語', short: 'JA', locale: 'ja-JP', match: '^ja\\b', decimal: '.', clock24: true, unitNbsp: false,
      wd: ['日', '月', '火', '水', '木', '金', '土'], mon: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'], compass: { N: '北', E: '東', S: '南', W: '西' }, label: '言語', dayFirst: true },
    /* V5.17: French and Spanish. Standard European formats: decimal comma, 24-hour clock, no-break space before units, O for west (Ouest, Oeste). */
    { code: 'fr', name: 'Français', short: 'FR', locale: 'fr-FR', match: '^fr\\b', decimal: ',', clock24: true, unitNbsp: true,
      wd: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], mon: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], compass: { N: 'N', E: 'E', S: 'S', W: 'O' }, label: 'Langue' },
    { code: 'es', name: 'Español', short: 'ES', locale: 'es-ES', match: '^es\\b', decimal: ',', clock24: true, unitNbsp: true,
      wd: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], mon: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'], compass: { N: 'N', E: 'E', S: 'S', W: 'O' }, label: 'Idioma' }
  ];
  var LANGS = LANGUAGES.map(function (L) { return [L.code, L.name, L.short]; });
  var LABEL = {}; LANGUAGES.forEach(function (L) { LABEL[L.code] = L.label; });
  function valid(l) { for (var i = 0; i < LANGS.length; i++) if (LANGS[i][0] === l) return true; return false; }
  function get() {
    if (selected) return selected;
    try { var q = new URLSearchParams(location.search).get('lang'); if (valid(q)) { try { localStorage.setItem(KEY, q) } catch (e) { } return q } } catch (e) { }
    try { var s = localStorage.getItem(KEY); if (valid(s)) return s } catch (e) { }
    try { var n = (navigator.language || '').toLowerCase(); for (var i = 1; i < LANGUAGES.length; i++) if (new RegExp(LANGUAGES[i].match).test(n)) return LANGUAGES[i].code } catch (e) { }
    return 'en';
  }
  var selected = null;
  function set(l) {
    if (!valid(l)) return;
    selected = l;
    try { localStorage.setItem(KEY, l); } catch (e) { }
    try {
      var url = new URL(location.href);
      url.searchParams.set('lang', l);
      history.replaceState(history.state, '', url);
    } catch (e) { }
    document.documentElement.lang = l;
  }
  function css() {
    if (document.getElementById('lp-css')) return;
    var st = document.createElement('style'); st.id = 'lp-css';
    st.textContent = '.lp{position:relative;display:inline-block}' +
      '.lp-btn{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:13px;line-height:1;cursor:pointer;color:var(--ink,inherit);background:var(--btn-bg,var(--surface,transparent));border:1px solid var(--btn-line,var(--line,currentColor));border-radius:9px;padding:6px 10px;min-height:36px}' +
      '.lp-btn{transition:scale .16s var(--ease-out,cubic-bezier(0.23,1,0.32,1))}.lp-btn:active{scale:.97}.lp-item:active{opacity:.65}' +
      '@media (hover:hover) and (pointer:fine){.lp-btn:hover{background:var(--btn-hover,var(--surface2,transparent))}}' +
      '.lp-btn:focus-visible,.lp-item:focus-visible{outline:2px solid var(--accent,currentColor);outline-offset:2px}' +
      '.lp-btn svg{width:16px;height:16px;flex:none}.lp-code{font-weight:600;letter-spacing:.04em}' +
      '.lp-menu{position:absolute;z-index:60;top:calc(100% + 6px);right:0;min-width:176px;margin:0;padding:4px;list-style:none;background:var(--surface,Canvas);color:var(--ink,CanvasText);border:1px solid var(--line,currentColor);border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.22)}' +
      '.lp-menu[hidden]{display:none}.lp-menu.left{right:auto;left:0;transform-origin:top left}' +
      /* grows from its button; closes at once. Browsers without @starting-style just show it */
      '.lp-menu{transform-origin:top right;transition:opacity .15s var(--ease-out,cubic-bezier(0.23,1,0.32,1)),transform .15s var(--ease-out,cubic-bezier(0.23,1,0.32,1))}@starting-style{.lp-menu{opacity:0;transform:scale(.97)}}' +
      '@media (prefers-reduced-motion:reduce){.lp-menu{transition-property:opacity}@starting-style{.lp-menu{transform:none}}}' +
      '.lp-item{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;font:inherit;font-size:14px;text-align:left;cursor:pointer;color:inherit;background:transparent;border:0;border-radius:7px;padding:9px 10px;min-height:40px}' +
      '@media (hover:hover) and (pointer:fine){.lp-item:hover{background:var(--surface2,rgba(127,127,127,.15))}}.lp-item[aria-checked="true"]{font-weight:600;color:var(--accent,inherit)}.lp-tick{width:14px;height:14px;flex:none;visibility:hidden}.lp-item[aria-checked="true"] .lp-tick{visibility:visible}' +
      '.lp-static{margin-left:12px}@media (max-width:520px){.lp-static{margin-left:auto}}';
    document.head.appendChild(st);
  }
  var GLOBE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/></svg>';
  var TICK = '<svg class="lp-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var instances = [];
  function mount(host, opts) {
    opts = opts || {}; css();
    var cur = get(), wrap = document.createElement('span'); wrap.className = 'lp' + (opts.cls2 ? ' ' + opts.cls2 : '');
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'lp-btn' + (opts.cls ? ' ' + opts.cls : '');
    btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('translate', 'no');
    var menu = document.createElement('ul'); menu.className = 'lp-menu'; menu.hidden = true; menu.setAttribute('role', 'menu');
    LANGS.forEach(function (L) {
      var li = document.createElement('li'); li.setAttribute('role', 'none');
      var b = document.createElement('button'); b.type = 'button'; b.className = 'lp-item'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('lang', L[0]); b.setAttribute('data-l', L[0]);
      b.innerHTML = '<span>' + L[1] + '</span>' + TICK; li.appendChild(b); menu.appendChild(li);
    });
    wrap.appendChild(btn); wrap.appendChild(menu); host.appendChild(wrap);
    function paint() {
      cur = get(); var code = '';
      LANGS.forEach(function (L) { if (L[0] === cur) code = L[2] });
      btn.innerHTML = GLOBE + '<span class="lp-code">' + code + '</span>';
      btn.setAttribute('aria-label', LABEL[cur] + ': ' + code);
      btn.title = LABEL[cur];
      [].forEach.call(menu.querySelectorAll('.lp-item'), function (b) { b.setAttribute('aria-checked', b.getAttribute('data-l') === cur ? 'true' : 'false') });
    }
    function open() {
      menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); menu.classList.remove('left');
      if (wrap.getBoundingClientRect().right - menu.offsetWidth < 8) menu.classList.add('left');   /* not the menu's own box: that is still scaled down here */
      var on = menu.querySelector('[aria-checked="true"]') || menu.querySelector('.lp-item'); on && on.focus();
    }
    function close(refocus) { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (refocus) btn.focus(); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); menu.hidden ? open() : close(false); });
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('.lp-item'); if (!b) return; e.stopPropagation();
      var l = b.getAttribute('data-l'); close(true);
      if (l === get()) return;
      set(l); instances.forEach(function (i) { i.paint() });
      if (window.track) track.event('lang/' + l);
      if (opts.onChange) opts.onChange(l);
    });
    menu.addEventListener('keydown', function (e) {
      var items = [].slice.call(menu.querySelectorAll('.lp-item')), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus() }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i + items.length - 1) % items.length].focus() }
      else if (e.key === 'Home') { e.preventDefault(); items[0].focus() }
      else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus() }
      else if (e.key === 'Escape') { e.preventDefault(); close(true) }
      else if (e.key === 'Tab') close(false);
    });
    document.addEventListener('click', function (e) { if (!menu.hidden && !wrap.contains(e.target)) close(false) });
    var inst = { paint: paint }; instances.push(inst); paint(); return inst;
  }
  window.AlpineLang = { langs: LANGS, get: get, set: set, mount: mount };
})();
