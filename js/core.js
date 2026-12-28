/* ЛОВЧИЙ — ядро: Modal Manager v2 (стек, история, фокус), API, утилиты. */
(function () {
  'use strict';
  const RR = window.RR = window.RR || {};

  /* ---------------- helpers ---------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  RR.$ = $; RR.$$ = $$; RR.esc = esc;
  RR.money = n => {
    const v = Number(n) || 0;
    return v.toLocaleString('ru-RU', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' ₽';
  };
  const MONTHS_RU = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  const MONTHS_NOM = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  RR.fmtDate = iso => {
    if (!iso) return '';
    const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
    if (isNaN(d)) return iso;
    return d.getDate() + ' ' + MONTHS_RU[d.getMonth()] + ' ' + d.getFullYear();
  };
  RR.fmtDateShort = iso => {
    if (!iso) return '';
    const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
    if (isNaN(d)) return iso;
    return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0');
  };
  RR.monthNom = iso => { const d = new Date((iso || '') + 'T00:00:00'); return isNaN(d) ? '' : MONTHS_NOM[d.getMonth()]; };

  let toastTimer = null;
  RR.toast = (msg, isErr) => {
    const t = $('#toast');
    t.textContent = msg; t.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = ''; }, 3600);
  };

  /* ---------------- API ---------------- */
  RR.api = async (path, opts = {}) => {
    const method = (opts.method || 'GET').toUpperCase();
    const headers = { 'Content-Type': 'application/json' };
    if (method !== 'GET') headers['x-lv-app'] = '1';
    if (opts.token) headers['Authorization'] = 'Bearer ' + opts.token;
    const res = await fetch(path, { method, headers, credentials: 'same-origin', body: opts.body ? JSON.stringify(opts.body) : undefined });
    let data = null;
    try { data = await res.json(); } catch (e) { /* пустой ответ */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || ('HTTP ' + res.status));
      err.status = res.status; err.data = data;
      throw err;
    }
    return data;
  };
  let siteCache = null;
  RR.getSite = (force) => {
    if (!siteCache || force) siteCache = RR.api('/api/site').then(d => { RR.state = d; return d; }).catch(e => {
      // API временно недоступно — показываем встроенный снимок (музыка/галерея/новости не пустеют)
      if (!RR.state && window.LOV_SEED) { RR.state = window.LOV_SEED; return window.LOV_SEED; }
      siteCache = null;
      throw e;
    });
    return siteCache;
  };
  RR.refreshSite = () => RR.getSite(true);

  /* ============================================================
     MODAL MANAGER v2
     Тиры: compact / medium / large / full
     Стек до 8 окон, вложенность, Browser History (#/seg/seg...),
     Escape/backdrop = closeTopUI, крестик = closeAllUI,
     lock=true — окно нельзя закрыть фоном/Escape (формы покупки).
     ============================================================ */
  const stack = [];
  let expectPops = 0;
  let suppressHash = null;
  let closingAll = 0;

  RR.Modal = {
    stack,
    top: () => stack[stack.length - 1] || null,
    isOpen: () => stack.length > 0,
    segs: () => stack.map(w => w.seg).filter(Boolean),
    segOfHash: () => {
      const h = location.hash.replace(/^#\/?/, '');
      return h ? h.split('/').filter(Boolean) : [];
    },
  };

  function hashMatchesStack() {
    const hs = RR.Modal.segOfHash();
    const ss = RR.Modal.segs();
    return hs.length === ss.length && hs.every((s, i) => s === ss[i]);
  }
  function pushHistory() {
    const segs = RR.Modal.segs();
    const h = '#/' + segs.join('/');
    if (location.hash !== h) history.pushState({ lv: segs.length }, '', h);
  }

  function focusables(win) {
    return $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', win.bodyEl)
      .filter(el => !el.disabled && el.offsetParent !== null);
  }

  RR.Modal.open = function (opts) {
    if (stack.length >= 8) { RR.toast('Открыто слишком много окон'); return null; }
    if (opts.id) {
      const ex = stack.find(w => w.id === opts.id);
      if (ex) { ex.root.scrollIntoView(); return ex; }
    }
    const tier = opts.tier || 'medium';
    const root = document.createElement('div');
    root.className = 'mp-root tier-' + tier;
    root.innerHTML =
      '<div class="mp-backdrop"></div>' +
      '<div class="mp-stack"><div class="mp-window' + (stack.length ? ' is-child' : '') + '">' +
      '<div class="mp-sheet" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || '') + '">' +
      '<div class="mp-head"></div>' +
      '<div class="mp-body" tabindex="-1"></div>' +
      '<div class="mp-foot"></div>' +
      '</div></div></div>';
    const winEl = $('.mp-window', root);
    const sheet = $('.mp-sheet', root);
    const head = $('.mp-head', root);
    const bodyEl = $('.mp-body', root);
    const footEl = $('.mp-foot', root);

    const backBtn = document.createElement('button');
    backBtn.className = 'mp-back'; backBtn.type = 'button';
    backBtn.innerHTML = '‹ Назад';
    backBtn.addEventListener('click', () => RR.Modal.closeTopUI());
    head.appendChild(backBtn);

    const titleEl = document.createElement('div');
    titleEl.className = 'mp-title'; titleEl.textContent = opts.title || '';
    head.appendChild(titleEl);

    const xBtn = document.createElement('button');
    xBtn.className = 'mp-x'; xBtn.type = 'button'; xBtn.setAttribute('aria-label', 'Закрыть'); xBtn.innerHTML = '✕';
    xBtn.addEventListener('click', () => RR.Modal.closeAllUI());
    head.appendChild(xBtn);

    const backdrop = $('.mp-backdrop', root);
    backdrop.addEventListener('click', () => RR.Modal.closeTopUI());

    if (typeof opts.content === 'string') bodyEl.innerHTML = opts.content;
    else if (opts.content) bodyEl.appendChild(opts.content);
    if (opts.footer) {
      if (typeof opts.footer === 'string') footEl.innerHTML = opts.footer;
      else footEl.appendChild(opts.footer);
    } else footEl.style.display = 'none';

    sheet.addEventListener('keydown', e => {
      if (e.key !== 'Tab') return;
      const f = focusables({ bodyEl }).filter(el => el !== xBtn && el !== backBtn);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    document.getElementById('modal-root').appendChild(root);
    document.body.style.overflow = 'hidden';

    const win = {
      id: opts.id || null, seg: opts.seg || null, tier, lock: !!opts.lock,
      root, winEl, sheet, headEl: head, bodyEl, footEl, titleEl,
      onClose: opts.onClose || null, data: opts.data || {},
      setTitle: t => { titleEl.textContent = t; sheet.setAttribute('aria-label', t); },
      close: () => RR.Modal.closeTopUI(),
      closeAll: () => RR.Modal.closeAllUI(),
    };
    stack.push(win);
    if (opts.seg && !opts.fromRoute) pushHistory();

    if (opts.onOpen) { try { opts.onOpen(win); } catch (e) { console.error(e); } }
    // фокус: первое поле ввода или тело окна
    requestAnimationFrame(() => {
      const f = focusables(win);
      const input = f.find(el => /INPUT|TEXTAREA|SELECT/.test(el.tagName));
      (input || bodyEl).focus({ preventScroll: true });
    });
    return win;
  };

  function domCloseTop() {
    const win = stack.pop();
    if (!win) return null;
    win.winEl.classList.add('leaving');
    setTimeout(() => {
      win.root.remove();
      if (!stack.length) document.body.style.overflow = '';
    }, 230);
    if (win.onClose) { try { win.onClose(win); } catch (e) { console.error(e); } }
    // вернуть фокус в предыдущее окно
    const prev = RR.Modal.top();
    if (prev) requestAnimationFrame(() => {
      const f = focusables(prev);
      (f[0] || prev.bodyEl).focus({ preventScroll: true });
    });
    return win;
  }

  RR.Modal.closeTopUI = function () {
    const top = RR.Modal.top();
    if (!top) return;
    if (top.lock) { RR.toast('Завершите действие или нажмите ✕, чтобы отменить'); return; }
    if (top.seg && hashMatchesStack() && stack.length > 0) {
      expectPops++; closingAll = Math.max(0, closingAll - 1);
      history.back();
      // подстраховка, если popstate не придёт
      setTimeout(() => { if (expectPops > 0 && RR.Modal.top() === top) { expectPops--; domCloseTop(); } }, 600);
    } else {
      domCloseTop();
    }
  };

  RR.Modal.closeAllUI = function () {
    const top = RR.Modal.top();
    if (!top) return;
    if (top.lock && stack.length === 1) { RR.toast('Завершите действие или отмените кнопкой'); return; }
    const depth = stack.length;
    const curHash = location.hash;
    if (hashMatchesStack() && depth > 0 && RR.Modal.segOfHash().length === depth) {
      closingAll = depth; expectPops = depth;
      try { history.go(-depth); } catch (e) { /* fallback ниже */ }
      setTimeout(() => {
        if (stack.length) { // popstate не сработал полностью — закрываем вручную
          while (stack.length) domCloseTop();
          expectPops = 0; closingAll = 0;
        }
      }, 900);
    } else {
      suppressHash = curHash;
      while (stack.length) domCloseTop();
      history.replaceState({ lv: 0 }, '', '#/');
    }
  };

  /* маршрутизация по хэшу */
  RR.Route = {};
  function reconcile() {
    const want = RR.Modal.segOfHash();
    const have = RR.Modal.segs();
    // общий префикс
    let common = 0;
    while (common < want.length && common < have.length && want[common] === have[common]) common++;
    // закрыть лишнее сверху
    while (stack.length > common) domCloseTop();
    // открыть недостающее
    for (let i = common; i < want.length; i++) {
      const seg = want[i];
      const [name, param] = seg.split(/-(.*)/s).length > 1 && seg.includes('-') && !RR.Route[seg]
        ? [seg.slice(0, seg.indexOf('-')), seg.slice(seg.indexOf('-') + 1)]
        : [seg, undefined];
      const handler = RR.Route[seg] || RR.Route[name];
      if (handler) {
        handler(param, seg);
      } else {
        console.warn('No route for', seg);
        break;
      }
    }
    if (!want.length) while (stack.length) domCloseTop();
  }
  RR.Modal.reconcile = reconcile;

  window.addEventListener('popstate', () => {
    if (expectPops > 0) {
      expectPops--;
      if (closingAll > 0) {
        // history.go(-n) даёт один popstate — закрываем все окна сразу
        closingAll = 0; expectPops = 0;
        while (stack.length) domCloseTop();
      } else {
        domCloseTop();
      }
      return;
    }
    if (suppressHash && location.hash === suppressHash) { suppressHash = null; return; }
    reconcile();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && stack.length) { e.preventDefault(); RR.Modal.closeTopUI(); }
  });

  /* гостевая навигация: клики [data-goto] */
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-goto]');
    if (g) {
      const key = g.getAttribute('data-goto');
      const param = g.getAttribute('data-param') || '';
      const seg = param ? key + '-' + param : key;
      if (RR.Route[key]) RR.Route[key](param || undefined, seg, { fromClick: true });
      return;
    }
    const home = e.target.closest('[data-home]');
    if (home) {
      RR.Modal.closeAllUI();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
})();
