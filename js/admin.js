/* ЛОВЧИЙ — админка: вход, роли, CRUD (концерты/контент), заявки, настройки, команда. */
(function () {
  'use strict';
  const RR = window.RR;
  const { $, $$, esc } = RR;

  const PERMS = {
    owner: ['concerts', 'content', 'inbox', 'settings', 'users', 'media'],
    admin: ['concerts', 'content', 'inbox', 'settings', 'media'],
    manager: ['concerts', 'inbox', 'media'],
    editor: ['content', 'media'],
  };
  const can = p => RR.me && (PERMS[RR.me.role] || []).includes(p);
  const token = () => localStorage.getItem('lv_token') || '';

  async function adm(path, method, body) {
    return RR.api(path, { method: method || 'GET', body, token: token() });
  }

  // Загрузка файла: если подключён Vercel Blob — напрямую браузер->Blob (без лимита 4,5 МБ функции),
  // иначе прежним способом через сервер (локально / маленькие файлы).
  async function uploadMedia(file, folder) {
    let blobEnabled = false;
    try { blobEnabled = !!(await adm('/api/admin/blob-status')).enabled; } catch (e) { /* статус недоступен — легаси */ }
    if (blobEnabled) {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const ctMap = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
      const contentType = ctMap[ext] || file.type || 'application/octet-stream';
      const safe = file.name.replace(/[^\w.\- ]+/g, '-').replace(/\s+/g, '-');
      const pathname = 'uploads/' + folder + '/' + Date.now() + '-' + safe;
      let clientToken = '';
      try {
        const r = await adm('/api/admin/blob-token', 'POST', {
          type: 'blob.generate-client-token',
          payload: { pathname, callbackUrl: location.origin + '/api/admin/blob-token', clientPayload: '', multipart: false },
        });
        clientToken = r.clientToken || '';
      } catch (e) {
        throw new Error('Токен загрузки Blob: ' + (e.message || e));
      }
      if (!clientToken) throw new Error('Токен загрузки Blob: сервер не вернул токен');
      let mod;
      try {
        mod = await import('https://cdn.jsdelivr.net/npm/@vercel/blob@0.23.4/+esm');
      } catch (e) {
        throw new Error('Библиотека Blob (CDN): ' + (e.message || e));
      }
      try {
        const blob = await mod.put(pathname, file, { access: 'public', token: clientToken, contentType });
        return blob.url;
      } catch (e) {
        throw new Error('Загрузка в Blob: ' + (e.message || e));
      }
    }
    if (file.size > 3_200_000) {
      throw new Error('Файл больше ~3 МБ: на Vercel серверная загрузка ограничена ~4,5 МБ. Подключите Blob (Storage → Blob в Vercel) или вставьте прямую ссылку на файл.');
    }
    const data = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    const r = await adm('/api/admin/upload', 'POST', { data });
    return r.url;
  }

  async function fetchMe() {
    try {
      const r = await RR.api('/api/auth/me', token() ? { token: token() } : {});
      RR.me = r.user || null;
    } catch (e) { RR.me = null; }
    refreshAuthBtn();
    return RR.me;
  }
  function refreshAuthBtn() {
    const b = $('[data-act="open-cabinet"]');
    if (b) b.textContent = RR.me ? 'Кабинет' : 'Вход';
  }
  RR.refreshAuthBtn = refreshAuthBtn;
  RR.fetchMe = fetchMe;

  /* ---------------- вход ---------------- */
  function openLogin() {
    const foot = document.createElement('div');
    foot.innerHTML = '<button class="btn primary" id="login-go">Войти</button>';
    const win = RR.Modal.open({
      id: 'login', seg: 'login', tier: 'compact', title: 'Вход в кабинет',
      footer: foot,
      content:
        '<div class="f-error" id="login-err"></div>' +
        '<div class="f-grid" style="grid-template-columns:1fr">' +
        '<div class="f-field"><label class="f-label" for="login-email">E-mail</label><input class="f-input" id="login-email" type="email" autocomplete="username"></div>' +
        '<div class="f-field"><label class="f-label" for="login-pass">Пароль</label><input class="f-input" id="login-pass" type="password" autocomplete="current-password"></div>' +
        '</div>',
    });
    const go = async () => {
      const email = $('#login-email', win.bodyEl).value.trim();
      const password = $('#login-pass', win.bodyEl).value;
      const err = $('#login-err', win.bodyEl);
      const btn = $('#login-go', foot);
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
      try {
        const r = await RR.api('/api/auth/login', { method: 'POST', body: { email, password } });
        localStorage.setItem('lv_token', r.token);
        RR.me = r.user;
        refreshAuthBtn();
        RR.Modal.closeAllUI();
        setTimeout(() => showCabinet('dashboard'), 350);
        RR.toast('С возвращением, ' + (RR.me.name || RR.me.email));
      } catch (e) {
        err.textContent = e.message || 'Не удалось войти.'; err.classList.add('show');
        btn.disabled = false; btn.textContent = 'Войти';
      }
    };
    $('#login-go', foot).addEventListener('click', go);
    $('#login-pass', win.bodyEl).addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  }

  async function ensureLogin() {
    await fetchMe();
    if (RR.me) showCabinet('dashboard');
    else openLogin();
  }

  function exitCabinet() {
    $('#view-cabinet').hidden = true;
    $('#view-site').hidden = false;
    RR.refreshSite();
  }
  async function logout() {
    try { await RR.api('/api/auth/logout', { method: 'POST', token: token() }); } catch (e) { /* ignore */ }
    localStorage.removeItem('lv_token');
    RR.me = null; refreshAuthBtn();
    exitCabinet();
    RR.toast('Вы вышли из кабинета');
  }

  /* ---------------- каркас кабинета ---------------- */
  let cabTab = 'dashboard';
  function tabsDef() {
    const t = [['dashboard', 'Обзор']];
    if (can('concerts')) t.push(['concerts', 'Концерты']);
    if (can('content')) t.push(['content', 'Контент']);
    if (can('inbox')) t.push(['inbox', 'Заявки']);
    if (can('settings')) t.push(['settings', 'Настройки']);
    if (can('users')) t.push(['users', 'Команда']);
    return t;
  }

  async function showCabinet(tab) {
    if (!RR.me) return ensureLogin();
    cabTab = tab || cabTab || 'dashboard';
    RR.Modal.closeAllUI();
    history.replaceState({ lv: 'cabinet' }, '', '#/');
    $('#view-site').hidden = true;
    const view = $('#view-cabinet');
    view.hidden = false;
    view.innerHTML =
      '<div class="cab-shell">' +
      '<div class="cab-head"><h2 class="cab-title">Кабинет артиста</h2>' +
      '<span class="badge outline">' + esc(RR.me.role) + '</span>' +
      '<span class="muted small">' + esc(RR.me.email) + '</span>' +
      '<span style="flex:1"></span>' +
      '<button class="btn ghost sm" id="cab-site">На сайт</button>' +
      '<button class="btn sm" id="cab-logout">Выйти</button></div>' +
      '<div class="cab-tabs">' + tabsDef().map(([k, label]) =>
        '<button data-cab-tab="' + k + '" class="' + (k === cabTab ? 'on' : '') + '">' + label + '</button>').join('') + '</div>' +
      '<div id="cab-body"><div class="skel"></div></div></div>';
    $$('[data-cab-tab]').forEach(b => b.addEventListener('click', () => showCabinet(b.getAttribute('data-cab-tab'))));
    $('#cab-site').addEventListener('click', exitCabinet);
    $('#cab-logout').addEventListener('click', logout);
    await renderCabTab();
    window.scrollTo({ top: 0 });
  }

  async function renderCabTab() {
    const host = $('#cab-body');
    if (!host) return;
    host.innerHTML = '<div class="skel"></div>';
    try {
      if (cabTab === 'dashboard') await renderDashboard(host);
      else if (cabTab === 'concerts') await renderConcerts(host);
      else if (cabTab === 'content') await renderContent(host);
      else if (cabTab === 'inbox') await renderInbox(host);
      else if (cabTab === 'settings') await renderSettings(host);
      else if (cabTab === 'users') await renderUsers(host);
    } catch (e) {
      if (e && e.status === 401) {
        try { localStorage.removeItem('lv_token'); } catch (err) { /* ignore */ }
        RR.me = null; refreshAuthBtn();
        host.innerHTML = '<div class="f-error show">Сессия закончилась. Нажмите кнопку ниже и войдите снова.</div>' +
          '<button class="btn primary" id="cab-relogin" style="margin-top:14px">Войти снова</button>';
        const reloginBtn = $('#cab-relogin', host);
        if (reloginBtn) reloginBtn.addEventListener('click', () => ensureLogin());
        return;
      }
      host.innerHTML = '<div class="f-error show">' + esc(e.message || 'Ошибка загрузки') + '</div>';
    }
  }

  async function renderDashboard(host) {
    const d = await adm('/api/admin/dashboard');
    const c = d.counts;
    const box = (n, label) => '<div class="stat-box"><b>' + n + '</b><span>' + label + '</span></div>';
    host.innerHTML =
      '<div class="stat-grid">' +
      box(c.concerts, 'Концертов') + box(c.releases, 'Релизов') + box(c.news, 'Новостей') +
      box(c.videos, 'Видео') + box(c.gallery, 'Фото') +
      box(c.messagesNew, 'Новых заявок') + box(c.ticketNew, 'Заявок билетов') + box(c.subs, 'Подписок') +
      '</div>' +
      '<div class="cab-card lead"><p style="margin:0">Управление: концерты и статусы продаж, медиа, заявки с форм, подписки и настройки сайта. Все изменения сохраняются в базу сервера и сразу видны на сайте.</p></div>';
  }

  /* ---------------- повторяемые формы ---------------- */
  function field(label, id, value, opts = {}) {
    const ta = opts.ta;
    return '<div class="f-field' + (opts.full ? ' full' : '') + '"><label class="f-label" for="' + id + '">' + label + '</label>' +
      (ta ? '<textarea class="f-textarea" id="' + id + '">' + esc(value || '') + '</textarea>'
          : '<input class="f-input" id="' + id + '" value="' + esc(value || '') + '" type="' + (opts.type || 'text') + '" placeholder="' + esc(opts.ph || '') + '">') +
      (opts.hint ? '<span class="muted small">' + esc(opts.hint) + '</span>' : '') + '</div>';
  }
  function selectField(label, id, options, value) {
    return '<div class="f-field"><label class="f-label" for="' + id + '">' + label + '</label>' +
      '<select class="f-select" id="' + id + '">' + options.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === value ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></div>';
  }
  function uploadZone(id, currentUrl) {
    return '<div class="f-field full"><span class="f-label">Файл (или вставьте URL ниже)</span>' +
      '<label class="upload-zone" for="' + id + '-file">' + (currentUrl ? '<img src="' + esc(currentUrl) + '" alt="">' : '') +
      '<span>Нажмите, чтобы выбрать картинку</span><input type="file" id="' + id + '-file" accept="image/png,image/jpeg,image/webp" hidden></label></div>';
  }
  function wireUpload(win, zoneId, targetInputId) {
    const input = $('#' + zoneId + '-file', win.bodyEl);
    if (!input) return;
    input.addEventListener('change', async () => {
      const file = input.files[0]; if (!file) return;
      try {
        const url = await uploadMedia(file, 'images');
        const inp = $('#' + targetInputId, win.bodyEl);
        if (inp) inp.value = url;
        const zone = input.closest('.upload-zone');
        zone.innerHTML = '<img src="' + esc(url) + '" alt=""><span>Загружено. Нажмите, чтобы заменить</span><input type="file" id="' + zoneId + '-file" accept="image/png,image/jpeg,image/webp" hidden>';
        wireUpload(win, zoneId, targetInputId);
        RR.toast('Картинка загружена');
      } catch (e) { RR.toast(e.message || 'Ошибка загрузки', true); }
    });
  }

  async function editorModal(cfg) {
    const foot = document.createElement('div');
    foot.innerHTML = '<button class="btn ghost" id="ed-cancel">Отмена</button><button class="btn primary" id="ed-save">Сохранить</button>';
    const win = RR.Modal.open({ id: 'editor', tier: cfg.tier || 'large', title: cfg.title, content: cfg.html, footer: foot });
    $('#ed-cancel', foot).addEventListener('click', () => win.close());
    $('#ed-save', foot).addEventListener('click', async () => {
      const btn = $('#ed-save', foot);
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
      try {
        const item = cfg.collect(win);
        if (cfg.id) await adm('/api/admin/' + cfg.kind + '/' + cfg.id, 'PATCH', { item });
        else await adm('/api/admin/' + cfg.kind, 'POST', { item });
        RR.toast('Сохранено');
        win.lock = false; win.close();
        await RR.refreshSite();
        setTimeout(renderCabTab, 300);
      } catch (e) {
        RR.toast(e.message || 'Ошибка сохранения', true);
        btn.disabled = false; btn.textContent = 'Сохранить';
      }
    });
    if (cfg.wire) cfg.wire(win);
    return win;
  }

  async function delItem(kind, id, confirmText) {
    if (!confirm(confirmText || 'Удалить запись?')) return;
    try {
      await adm('/api/admin/' + kind + '/' + id, 'DELETE');
      RR.toast('Удалено');
      await RR.refreshSite();
      renderCabTab();
    } catch (e) { RR.toast(e.message || 'Ошибка удаления', true); }
  }

  /* ---------------- концерты ---------------- */
  async function renderConcerts(host) {
    const r = await adm('/api/admin/concerts');
    const items = r.items || [];
    const rows = items.map(c =>
      '<tr><td>' + (c.posterUrl ? '<img class="thumb-sm" src="' + esc(c.posterUrl) + '">' : '—') + '</td>' +
      '<td><b>' + esc(c.city || '—') + '</b><div class="muted small">' + esc(RR.fmtDate(c.dateISO)) + ' ' + esc(c.time || '') + '</div><div class="muted small">' + esc(c.venue || '') + '</div></td>' +
      '<td>' + esc(c.status) + '</td>' +
      '<td><div class="row-actions"><button class="mini-btn" data-edit-concert="' + esc(c.id) + '">Изменить</button>' +
      '<button class="mini-btn red" data-del-concert="' + esc(c.id) + '">Удалить</button></div></td></tr>').join('');
    host.innerHTML =
      '<div class="cab-card"><div style="display:flex;gap:10px;align-items:center;margin-bottom:14px"><b>Гастроли</b><span style="flex:1"></span>' +
      '<button class="btn primary sm" id="concert-new">+ Концерт</button></div>' +
      (items.length ? '<div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Афиша</th><th>Город / дата</th><th>Статус</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<p class="muted" style="margin:0">Концертов пока нет — на сайте будет состояние «Новые даты скоро».</p>') + '</div>';
    $('#concert-new').addEventListener('click', () => openConcertEditor(null));
    $$('[data-edit-concert]', host).forEach(b => b.addEventListener('click', () => {
      const c = items.find(x => x.id === b.getAttribute('data-edit-concert'));
      openConcertEditor(c);
    }));
    $$('[data-del-concert]', host).forEach(b => b.addEventListener('click', () => delItem('concerts', b.getAttribute('data-del-concert'), 'Удалить концерт?')));
  }

  function openConcertEditor(c) {
    c = c || {};
    const catsInit = (c.categories || []).length ? c.categories : [{ name: '', price: '', desc: '' }];
    const html =
      '<div class="f-grid">' +
      field('Город *', 'ec-city', c.city, { ph: 'Москва' }) +
      field('Дата (ГГГГ-ММ-ДД) *', 'ec-date', (c.dateISO || '').slice(0, 10), { ph: '2026-09-12' }) +
      field('Время', 'ec-time', c.time, { ph: '20:00' }) +
      field('Возраст', 'ec-age', c.ageLimit, { ph: '12+ / 18+' }) +
      field('Площадка', 'ec-venue', c.venue, { full: true }) +
      field('Адрес', 'ec-address', c.address, { full: true }) +
      selectField('Статус', 'ec-status', [['soon', 'Скоро'], ['onsale', 'В продаже'], ['low', 'Мало билетов (по данным оператора)'], ['soldout', 'Sold out'], ['done', 'Завершён'], ['postponed', 'Перенесён'], ['cancelled', 'Отменён']], c.status || 'soon') +
      field('Сервисный сбор, %', 'ec-fee', c.feePercent || '', { ph: '0', hint: 'Показываем только если оператор его берёт' }) +
      field('Ссылка на билеты оператора *', 'ec-ticket', c.ticketUrl, { full: true, ph: 'https://… страница мероприятия у оператора' }) +
      field('Ссылка на карту площадки', 'ec-map', c.mapUrl, { full: true }) +
      uploadZone('ec-poster', c.posterUrl) +
      field('URL афиши', 'ec-poster-url', c.posterUrl, { full: true }) +
      field('Описание', 'ec-desc', c.desc, { ta: true, full: true }) +
      field('Правила посещения', 'ec-rules', c.rules, { ta: true, full: true }) +
      '</div>' +
      '<div class="h-sec">Категории билетов</div><div id="ec-cats"></div>' +
      '<button class="btn ghost sm" id="ec-cat-add" type="button">+ Категория</button>';
    editorModal({
      title: c.id ? 'Редактировать концерт' : 'Новый концерт', id: c.id, kind: 'concerts', html,
      wire(win) {
        const wrap = $('#ec-cats', win.bodyEl);
        const addRow = cat => {
          const d = document.createElement('div');
          d.className = 'f-grid ec-cat-row'; d.style.marginBottom = '10px';
          d.innerHTML =
            '<div class="f-field"><label class="f-label">Название</label><input class="f-input ec-cat-name" value="' + esc(cat.name || '') + '" placeholder="Танцпол / VIP"></div>' +
            '<div class="f-field"><label class="f-label">Цена, ₽</label><input class="f-input ec-cat-price" type="number" min="0" value="' + esc(cat.price ?? '') + '"></div>' +
            '<div class="f-field"><label class="f-label">Описание</label><input class="f-input ec-cat-desc" value="' + esc(cat.desc || '') + '"></div>' +
            '<div class="f-field"><label class="f-label">&nbsp;</label><button class="btn danger sm ec-cat-del" type="button">Убрать</button></div>';
          wrap.appendChild(d);
          $('.ec-cat-del', d).addEventListener('click', () => d.remove());
        };
        catsInit.forEach(addRow);
        $('#ec-cat-add', win.bodyEl).addEventListener('click', () => addRow({}));
        wireUpload(win, 'ec-poster', 'ec-poster-url');
        win._collectCats = () => $$('.ec-cat-row', win.bodyEl).map(r => ({
          id: (r.getAttribute('data-id') || undefined),
          name: $('.ec-cat-name', r).value.trim(),
          price: Number($('.ec-cat-price', r).value) || 0,
          desc: $('.ec-cat-desc', r).value.trim(),
        })).filter(x => x.name);
        // сохранить id существующих категорий
        $$('.ec-cat-row', win.bodyEl).forEach((r, i) => { if (c.categories && c.categories[i]) r.setAttribute('data-id', c.categories[i].id); });
      },
      collect(win) {
        const v = id => $(id, win.bodyEl).value.trim();
        return {
          city: v('#ec-city'), dateISO: v('#ec-date'), time: v('#ec-time'), ageLimit: v('#ec-age'),
          venue: v('#ec-venue'), address: v('#ec-address'), status: $('#ec-status', win.bodyEl).value,
          feePercent: Number(v('#ec-fee')) || 0, ticketUrl: v('#ec-ticket'), mapUrl: v('#ec-map'),
          posterUrl: v('#ec-poster-url'), desc: v('#ec-desc'), rules: v('#ec-rules'),
          categories: win._collectCats ? win._collectCats() : [],
        };
      },
    });
  }

  /* ---------------- контент ---------------- */
  async function renderContent(host) {
    const [nw, rl, vd] = await Promise.all([
      adm('/api/admin/news'), adm('/api/admin/releases'), adm('/api/admin/videos'),
    ]);
    const gal = await adm('/api/admin/gallery');
    const sec = (title, btnId, inner) =>
      '<div class="cab-card"><div style="display:flex;gap:10px;align-items:center;margin-bottom:12px"><b>' + title + '</b><span style="flex:1"></span>' +
      '<button class="btn primary sm" id="' + btnId + '">+ Добавить</button></div>' + inner + '</div>';
    const tbl = (head, rows) => '<div style="overflow-x:auto"><table class="tbl"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    const empty = 'Пока пусто.';

    host.innerHTML =
      sec('Новости', 'news-new', nw.items.length ? tbl('<th></th><th>Заголовок</th><th></th>', nw.items.map(n =>
        '<tr><td>' + (n.imageUrl ? '<img class="thumb-sm" src="' + esc(n.imageUrl) + '">' : '—') + '</td><td><b>' + esc(n.title) + '</b><div class="muted small">' + esc(n.tag || '') + ' ' + esc(RR.fmtDate(n.date)) + '</div></td>' +
        '<td><div class="row-actions"><button class="mini-btn" data-edit-news="' + n.id + '">Изменить</button><button class="mini-btn red" data-del-news="' + n.id + '">Удалить</button></div></td></tr>').join('')) : '<p class="muted" style="margin:0">' + empty + '</p>') +
      sec('Релизы и музыка', 'rel-new', rl.items.length ? tbl('<th></th><th>Релиз</th><th>Треков</th><th></th>', rl.items.map(r =>
        '<tr><td>' + (r.coverUrl ? '<img class="thumb-sm" src="' + esc(r.coverUrl) + '">' : '—') + '</td><td><b>' + esc(r.title) + '</b>' + (r.isNew ? ' <span class="badge red">NEW</span>' : '') + '<div class="muted small">' + esc(r.type) + (r.feat ? ' · feat. ' + esc(r.feat) : '') + '</div></td><td>' + (r.tracks || []).length + '</td>' +
        '<td><div class="row-actions"><button class="mini-btn" data-edit-rel="' + r.id + '">Изменить</button><button class="mini-btn red" data-del-rel="' + r.id + '">Удалить</button></div></td></tr>').join('')) : '<p class="muted" style="margin:0">' + empty + '</p>') +
      sec('Видео', 'vid-new', vd.items.length ? tbl('<th></th><th>Название</th><th></th>', vd.items.map(v =>
        '<tr><td>' + (v.posterUrl ? '<img class="thumb-sm" src="' + esc(v.posterUrl) + '">' : '—') + '</td><td><b>' + esc(v.title) + '</b><div class="muted small">' + esc(v.kind) + '</div></td>' +
        '<td><div class="row-actions"><button class="mini-btn" data-edit-vid="' + v.id + '">Изменить</button><button class="mini-btn red" data-del-vid="' + v.id + '">Удалить</button></div></td></tr>').join('')) : '<p class="muted" style="margin:0">' + empty + '</p>') +
      sec('Фотогалерея', 'gal-new', gal.items.length ? '<div class="gal-grid" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr))">' + gal.items.map(g =>
        '<div><img class="thumb-sm" style="width:100%;height:110px" src="' + esc(g.url) + '"><div class="muted small" style="margin:4px 0">' + esc(g.caption || '') + '</div>' +
        '<div class="row-actions"><button class="mini-btn" data-edit-gal="' + g.id + '">Изменить</button><button class="mini-btn red" data-del-gal="' + g.id + '">Удалить</button></div></div>').join('') + '</div>' : '<p class="muted" style="margin:0">' + empty + '</p>');

    $('#news-new').addEventListener('click', () => openNewsEditor(null));
    $('#rel-new').addEventListener('click', () => openReleaseEditor(null));
    $('#vid-new').addEventListener('click', () => openVideoEditor(null));
    $('#gal-new').addEventListener('click', () => openGalleryEditor(null));
    $$('[data-edit-news]', host).forEach(b => b.addEventListener('click', () => openNewsEditor(nw.items.find(x => x.id === b.getAttribute('data-edit-news')))));
    $$('[data-del-news]', host).forEach(b => b.addEventListener('click', () => delItem('news', b.getAttribute('data-del-news'), 'Удалить новость?')));
    $$('[data-edit-rel]', host).forEach(b => b.addEventListener('click', () => openReleaseEditor(rl.items.find(x => x.id === b.getAttribute('data-edit-rel')))));
    $$('[data-del-rel]', host).forEach(b => b.addEventListener('click', () => delItem('releases', b.getAttribute('data-del-rel'), 'Удалить релиз?')));
    $$('[data-edit-vid]', host).forEach(b => b.addEventListener('click', () => openVideoEditor(vd.items.find(x => x.id === b.getAttribute('data-edit-vid')))));
    $$('[data-del-vid]', host).forEach(b => b.addEventListener('click', () => delItem('videos', b.getAttribute('data-del-vid'), 'Удалить видео?')));
    $$('[data-edit-gal]', host).forEach(b => b.addEventListener('click', () => openGalleryEditor(gal.items.find(x => x.id === b.getAttribute('data-edit-gal')))));
    $$('[data-del-gal]', host).forEach(b => b.addEventListener('click', () => delItem('gallery', b.getAttribute('data-del-gal'), 'Удалить фото?')));
  }

  function openNewsEditor(n) {
    n = n || {};
    editorModal({
      title: n.id ? 'Новость' : 'Новая новость', id: n.id, kind: 'news',
      html: '<div class="f-grid">' +
        field('Заголовок *', 'en-title', n.title, { full: true }) +
        uploadZone('en-img', n.imageUrl) +
        field('Текст (абзацы через пустую строку)', 'en-body', n.body, { ta: true, full: true }) +
        '</div>' +
        '<details class="adv-details"><summary>Дополнительно: тег, дата, лид</summary>' +
        '<div class="f-grid">' +
        field('Тег', 'en-tag', n.tag, { ph: 'Релиз / Концерт / Объявление' }) +
        field('Дата (ГГГГ-ММ-ДД)', 'en-date', (n.date || '').slice(0, 10)) +
        field('Лид (коротко)', 'en-lead', n.lead, { full: true }) +
        field('URL изображения (если не загружаете файл)', 'en-img-url', n.imageUrl, { full: true }) +
        '</div></details>',
      wire: win => wireUpload(win, 'en-img', 'en-img-url'),
      collect: win => {
        const v = id => $(id, win.bodyEl).value.trim();
        return { title: v('#en-title'), tag: v('#en-tag'), date: v('#en-date'), lead: v('#en-lead'), imageUrl: v('#en-img-url'), body: v('#en-body') };
      },
    });
  }

  function cleanFileTitle(name) {
    return String(name || '').replace(/\.[^.]+$/, '').replace(/^\d{10,}[-_ ]+/, '')
      .replace(/_+/g, ' ').replace(/\s*-\s*/g, ' - ').replace(/\s+/g, ' ').trim();
  }
  function probeDuration(file) {
    return new Promise(resolve => {
      try {
        const a = new Audio();
        const u = URL.createObjectURL(file);
        let settled = false;
        const done = v => { if (settled) return; settled = true; try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } resolve(v); };
        a.preload = 'metadata';
        a.onloadedmetadata = () => { const d = a.duration; done(isFinite(d) && d > 0 ? Math.floor(d / 60) + ':' + String(Math.floor(d % 60)).padStart(2, '0') : ''); };
        a.onerror = () => done('');
        a.src = u;
        setTimeout(() => done(''), 8000);
      } catch (e) { resolve(''); }
    });
  }

  function openReleaseEditor(r) {
    r = r || {};
    const tracksInit = (r.tracks || []).length ? r.tracks : [{ title: '', audioUrl: '', duration: '' }];
    const plats = r.platforms || {};
    editorModal({
      title: r.id ? 'Релиз' : 'Новый релиз', id: r.id, kind: 'releases',
      html: '<div class="f-grid">' +
        field('Название релиза', 'er-title', r.title, { full: true, hint: 'Обычно как название трека. При загрузке файла заполнится само.' }) +
        selectField('Тип', 'er-type', [['single', 'Сингл'], ['ep', 'EP'], ['album', 'Альбом'], ['collab', 'Совместная работа']], r.type || 'single') +
        '<div class="f-field"><label class="f-check" style="margin-top:24px"><input type="checkbox" id="er-new"' + (r.isNew ? ' checked' : '') + '><span>Метка «Новинка»</span></label></div>' +
        uploadZone('er-cover', r.coverUrl) +
        '</div>' +
        '<details class="adv-details"><summary>Дополнительно: дата, feat, описание, ссылки на платформы</summary>' +
        '<div class="f-grid">' +
        field('Дата релиза', 'er-date', (r.date || '').slice(0, 10), { ph: 'ГГГГ-ММ-ДД — только если подтверждена' }) +
        field('Feat / совместная работа', 'er-feat', r.feat) +
        field('URL обложки (если не загружаете файл)', 'er-cover-url', r.coverUrl, { full: true }) +
        field('Описание', 'er-desc', r.desc, { ta: true, full: true }) +
        field('Яндекс Музыка (ссылка)', 'er-p-yandex', plats.yandex, { full: true }) +
        field('VK Музыка', 'er-p-vk', plats.vkMusic, { full: true }) +
        field('Apple Music', 'er-p-apple', plats.apple, { full: true }) +
        field('Spotify', 'er-p-spotify', plats.spotify, { full: true }) +
        field('YouTube Music', 'er-p-ytm', plats.youtubeMusic, { full: true }) +
        '</div></details>' +
        '<div class="h-sec">Треки</div><div id="er-tracks"></div>' +
        '<button class="btn ghost sm" id="er-track-add" type="button">+ Трек</button>' +
        '<p class="muted small" style="margin-top:8px">Нажмите «Загрузить аудиофайл» — название и длительность подставятся автоматически.</p>',
      wire(win) {
        const wrap = $('#er-tracks', win.bodyEl);
        const addRow = t => {
          const d = document.createElement('div');
          d.className = 'f-grid er-track-row'; d.style.marginBottom = '10px';
          let fileHint = 'MP3 / M4A / WAV';
          if (t.audioUrl) { try { fileHint = decodeURIComponent(String(t.audioUrl).split('/').pop()); } catch (e) { fileHint = 'файл выбран'; } }
          d.innerHTML =
            '<div class="f-field full"><label class="f-label">Название трека</label><input class="f-input er-t-title" value="' + esc(t.title || '') + '" placeholder="Заполнится из имени файла"></div>' +
            '<input type="hidden" class="er-t-url" value="' + esc(t.audioUrl || '') + '">' +
            '<input type="hidden" class="er-t-dur" value="' + esc(t.duration || '') + '">' +
            '<div class="f-field full"><label class="btn ghost sm" style="cursor:pointer;display:inline-flex">Загрузить аудиофайл<input type="file" class="er-t-file" accept="audio/*,.m4a,.mp3,.wav,.ogg" hidden></label> ' +
            '<span class="muted small er-t-fileinfo">' + esc(fileHint) + '</span> ' +
            '<button class="btn danger sm er-track-del" type="button">Убрать</button></div>';
          wrap.appendChild(d);
          $('.er-track-del', d).addEventListener('click', () => d.remove());
          $('.er-t-file', d).addEventListener('change', async e => {
            const file = e.target.files[0]; if (!file) return;
            try {
              const url = await uploadMedia(file, 'tracks');
              $('.er-t-url', d).value = url;
              const titleInput = $('.er-t-title', d);
              if (!titleInput.value.trim()) titleInput.value = cleanFileTitle(file.name);
              const dur = await probeDuration(file);
              if (dur) $('.er-t-dur', d).value = dur;
              const relTitle = $('#er-title', win.bodyEl);
              if (relTitle && !relTitle.value.trim()) relTitle.value = titleInput.value.trim();
              const info = $('.er-t-fileinfo', d);
              if (info) info.textContent = file.name + (dur ? ' · ' + dur : '');
              RR.toast('Аудио загружено: ' + file.name);
            } catch (err) { RR.toast(err.message || 'Ошибка загрузки', true); }
          });
        };
        tracksInit.forEach(addRow);
        $('#er-track-add', win.bodyEl).addEventListener('click', () => addRow({}));
        wireUpload(win, 'er-cover', 'er-cover-url');
      },
      collect(win) {
        const v = id => $(id, win.bodyEl).value.trim();
        const tracks = $$('.er-track-row', win.bodyEl).map(row => ({
          title: $('.er-t-title', row).value.trim(), duration: $('.er-t-dur', row).value.trim(), audioUrl: $('.er-t-url', row).value.trim(),
        })).filter(x => x.title || x.audioUrl);
        return {
          title: v('#er-title') || (tracks[0] && tracks[0].title) || '', type: $('#er-type', win.bodyEl).value, date: v('#er-date'), feat: v('#er-feat'),
          isNew: $('#er-new', win.bodyEl).checked, coverUrl: v('#er-cover-url'), desc: v('#er-desc'),
          platforms: { yandex: v('#er-p-yandex'), vkMusic: v('#er-p-vk'), apple: v('#er-p-apple'), spotify: v('#er-p-spotify'), youtubeMusic: v('#er-p-ytm') },
          tracks,
        };
      },
    });
  }

  function openVideoEditor(v) {
    v = v || {};
    editorModal({
      title: v.id ? 'Видео' : 'Новое видео', id: v.id, kind: 'videos',
      html: '<div class="f-grid">' +
        field('Название', 'ev-title', v.title, { full: true, hint: 'При загрузке файла заполнится само.' }) +
        selectField('Тип', 'ev-kind', [['clip', 'Клип'], ['live', 'Live'], ['backstage', 'Backstage'], ['short', 'Короткое (вертикальное)'], ['interview', 'Интервью'], ['other', 'Видео']], v.kind || 'clip') +
        field('YouTube ID', 'ev-yt', v.youtubeId, { ph: 'dQw4w9WgXcQ', hint: 'ID из адреса youtube.com/watch?v=…' }) +
        field('Или URL видеофайла', 'ev-file', v.fileUrl, { full: true }) +
        '<div class="f-field full"><label class="btn ghost sm" style="cursor:pointer;display:inline-flex">Загрузить видеофайл<input type="file" id="ev-file-upload" accept="video/*,.mp4,.webm" hidden></label> <span class="muted small">MP4/WebM — или вставьте ссылку выше.</span></div>' +
        uploadZone('ev-poster', v.posterUrl) +
        '</div>' +
        '<details class="adv-details"><summary>Дополнительно: дата, постер по ссылке, описание</summary>' +
        '<div class="f-grid">' +
        field('Дата', 'ev-date', (v.date || '').slice(0, 10)) +
        field('URL постера (если не загружаете файл)', 'ev-poster-url', v.posterUrl, { full: true }) +
        field('Описание', 'ev-desc', v.desc, { ta: true, full: true }) +
        '</div></details>',
      wire(win) {
        wireUpload(win, 'ev-poster', 'ev-poster-url');
        const inp = $('#ev-file-upload', win.bodyEl);
        if (inp) inp.addEventListener('change', async e => {
          const file = e.target.files[0]; if (!file) return;
          try {
            const url = await uploadMedia(file, 'videos');
            const f = $('#ev-file', win.bodyEl); if (f) f.value = url;
            const tInput = $('#ev-title', win.bodyEl);
            if (tInput && !tInput.value.trim()) tInput.value = cleanFileTitle(file.name);
            RR.toast('Видео загружено: ' + file.name);
          } catch (err) { RR.toast(err.message || 'Ошибка загрузки', true); }
        });
      },
      collect: win => {
        const val = id => $(id, win.bodyEl).value.trim();
        return { title: val('#ev-title'), kind: $('#ev-kind', win.bodyEl).value, date: val('#ev-date'), youtubeId: val('#ev-yt'), fileUrl: val('#ev-file'), posterUrl: val('#ev-poster-url'), desc: val('#ev-desc') };
      },
    });
  }

  function openGalleryEditor(g) {
    g = g || {};
    editorModal({
      title: g.id ? 'Фото' : 'Новое фото', id: g.id, kind: 'gallery',
      html: '<div class="f-grid">' +
        uploadZone('eg-url-z', g.url) +
        field('URL фотографии', 'eg-url', g.url, { full: true }) +
        field('Подпись', 'eg-caption', g.caption, { full: true }) +
        field('Категория', 'eg-cat', g.category || 'Жизнь', { ph: 'Концерты / Backstage / Портреты / Студия / Гастроли / Жизнь' }) +
        field('Дата (ГГГГ-ММ-ДД)', 'eg-date', (g.date || '').slice(0, 10)) +
        '</div>',
      wire: win => wireUpload(win, 'eg-url-z', 'eg-url'),
      collect: win => {
        const val = id => $(id, win.bodyEl).value.trim();
        return { url: val('#eg-url'), caption: val('#eg-caption'), category: val('#eg-cat') || 'Жизнь', date: val('#eg-date') };
      },
    });
  }

  /* ---------------- заявки ---------------- */
  async function renderInbox(host) {
    const r = await adm('/api/admin/inbox');
    const stOpts = s => [['new', 'Новая'], ['inwork', 'В работе'], ['done', 'Готово'], ['cancelled', 'Отменена']]
      .map(([v, l]) => '<option value="' + v + '"' + (v === s ? ' selected' : '') + '>' + l + '</option>').join('');
    const msgRows = r.messages.map(m =>
      '<tr><td>' + esc(m.createdAt.slice(0, 10)) + '</td><td><b>' + esc(m.name) + '</b><div class="muted small">' + esc(m.company || '') + '</div></td>' +
      '<td>' + esc(m.type) + '<div class="muted small">' + esc(m.city || '') + ' ' + esc(m.date || '') + ' ' + esc(m.format || '') + '</div><div style="margin-top:4px">' + esc(m.text || '') + '</div>' +
      (m.fileNote ? '<div class="muted small">Файл: ' + esc(m.fileNote) + '</div>' : '') + '</td>' +
      '<td>' + esc(m.contact) + '</td>' +
      '<td><select class="f-select" style="padding:7px 10px" data-status-msg="' + m.id + '">' + stOpts(m.status) + '</select></td></tr>').join('');
    const tickRows = r.ticketRequests.map(t =>
      '<tr><td>' + esc(t.createdAt.slice(0, 10)) + '</td><td><b>' + esc(t.city) + '</b><div class="muted small">' + esc(t.dateISO || '') + '</div></td>' +
      '<td>' + esc(t.categoryName || '—') + ' × ' + t.qty + '<div class="muted small">' + esc(RR.money(t.total)) + '</div></td>' +
      '<td>' + esc(t.name) + '<div class="muted small">' + esc(t.contact) + '</div></td>' +
      '<td><select class="f-select" style="padding:7px 10px" data-status-tick="' + t.id + '">' + stOpts(t.status) + '</select></td></tr>').join('');
    const subRows = r.subscribers.map(s =>
      '<tr><td>' + esc(s.createdAt.slice(0, 10)) + '</td><td>' + esc(s.contact) + '</td><td>' + esc(s.city || '—') + '</td><td>' + esc(s.kind || '') + '</td></tr>').join('');

    host.innerHTML =
      '<div class="cab-card"><b>Сообщения с форм</b>' +
      (r.messages.length ? '<div style="overflow-x:auto;margin-top:12px"><table class="tbl"><thead><tr><th>Дата</th><th>Отправитель</th><th>Запрос</th><th>Контакт</th><th>Статус</th></tr></thead><tbody>' + msgRows + '</tbody></table></div>' : '<p class="muted" style="margin:12px 0 0">Пусто.</p>') + '</div>' +
      '<div class="cab-card"><b>Заявки на билеты</b>' +
      (r.ticketRequests.length ? '<div style="overflow-x:auto;margin-top:12px"><table class="tbl"><thead><tr><th>Дата</th><th>Концерт</th><th>Билеты</th><th>Покупатель</th><th>Статус</th></tr></thead><tbody>' + tickRows + '</tbody></table></div>' : '<p class="muted" style="margin:12px 0 0">Пусто.</p>') + '</div>' +
      '<div class="cab-card"><b>Подписки (' + r.subscribers.length + ')</b>' +
      (r.subscribers.length ? '<div style="overflow-x:auto;margin-top:12px"><table class="tbl"><thead><tr><th>Дата</th><th>Контакт</th><th>Город</th><th>Тип</th></tr></thead><tbody>' + subRows + '</tbody></table></div>' : '<p class="muted" style="margin:12px 0 0">Пусто.</p>') + '</div>';

    const wire = (sel, kind) => $$(sel, host).forEach(s => s.addEventListener('change', async () => {
      try {
        await adm('/api/admin/inbox/' + kind + '/' + s.getAttribute(sel.replace(/[^a-z-]/g, '') ? '' : ''), 'PATCH', {});
      } catch (e) { /* перезапишем ниже корректным вызовом */ }
    }));
    // корректная привязка статусов
    $$('[data-status-msg]', host).forEach(s => s.addEventListener('change', async () => {
      try { await adm('/api/admin/inbox/messages/' + s.getAttribute('data-status-msg'), 'PATCH', { status: s.value }); RR.toast('Статус обновлён'); }
      catch (e) { RR.toast(e.message || 'Ошибка', true); }
    }));
    $$('[data-status-tick]', host).forEach(s => s.addEventListener('change', async () => {
      try { await adm('/api/admin/inbox/tickets/' + s.getAttribute('data-status-tick'), 'PATCH', { status: s.value }); RR.toast('Статус обновлён'); }
      catch (e) { RR.toast(e.message || 'Ошибка', true); }
    }));
  }

  /* ---------------- настройки ---------------- */
  async function renderSettings(host) {
    const r = await adm('/api/admin/settings');
    const s = r.settings;
    const soc = s.socials || {}, plt = s.platforms || {}, con = s.contacts || {};
    host.innerHTML =
      '<form id="set-form" class="cab-card">' +
      '<div class="h-sec">Сайт</div><div class="f-grid">' +
      field('Имя артиста (кириллица)', 'st-name', s.artistName) +
      field('Латинское написание', 'st-latin', s.artistLatin) +
      field('Слоган на главной', 'st-tag', s.tagline, { full: true }) +
      uploadZone('st-hero', s.heroPhoto) +
      field('URL главного фото', 'st-hero-url', s.heroPhoto, { full: true }) +
      field('Текст «Об артисте»', 'st-about', s.aboutText, { ta: true, full: true }) +
      '</div>' +
      '<div class="h-sec">Социальные сети (пустое — кнопка скрыта)</div><div class="f-grid">' +
      field('Instagram', 'st-soc-ig', soc.instagram, { full: true }) +
      field('ВКонтакте', 'st-soc-vk', soc.vk, { full: true }) +
      field('Telegram', 'st-soc-tg', soc.telegram, { full: true }) +
      field('YouTube', 'st-soc-yt', soc.youtube, { full: true }) +
      field('TikTok', 'st-soc-tt', soc.tiktok, { full: true }) +
      '</div>' +
      '<div class="h-sec">Музыкальные платформы</div><div class="f-grid">' +
      field('Яндекс Музыка', 'st-pl-y', plt.yandex, { full: true }) +
      field('VK Музыка', 'st-pl-vk', plt.vkMusic, { full: true }) +
      field('Apple Music', 'st-pl-ap', plt.apple, { full: true }) +
      field('Spotify', 'st-pl-sp', plt.spotify, { full: true }) +
      field('YouTube Music', 'st-pl-ytm', plt.youtubeMusic, { full: true }) +
      '</div>' +
      '<div class="h-sec">Контакты</div><div class="f-grid">' +
      field('Букинг e-mail', 'st-c-be', con.bookingEmail) +
      field('Букинг телефон', 'st-c-bp', con.bookingPhone) +
      field('Пресса e-mail', 'st-c-pe', con.pressEmail) +
      field('Поддержка e-mail', 'st-c-se', con.supportEmail) +
      field('Поддержка телефон', 'st-c-sp', con.supportPhone) +
      field('Название билетного оператора (для текстов)', 'st-op', s.ticketOperatorName, { full: true }) +
      field('URL мерча', 'st-merch', s.merchUrl, { full: true }) +
      '</div>' +
      '<div class="h-sec">Тексты разделов (пусто — стандартный текст)</div><div class="f-grid">' +
      field('Соцсети — строка под ссылками', 'st-t-socials', (s.texts || {}).socialsNote, { ta: true, full: true }) +
      field('Пресса — первый абзац', 'st-t-press', (s.texts || {}).pressLead, { ta: true, full: true }) +
      field('Подписка — первый абзац', 'st-t-subscribe', (s.texts || {}).subscribeLead, { ta: true, full: true }) +
      field('Помощь покупателям — первый абзац', 'st-t-help', (s.texts || {}).helpLead, { ta: true, full: true }) +
      field('Мерч — текст', 'st-t-merch', (s.texts || {}).merchText, { ta: true, full: true }) +
      field('FAQ — каждая строка: Вопрос | Ответ', 'st-t-faq', (s.texts || {}).faq, { ta: true, full: true, hint: 'Пусто — стандартные вопросы о билетах' }) +
      '</div>' +
      '<div class="h-sec">Пресс-материалы (по одной ссылке на строку: Название | URL)</div>' +
      '<div class="f-field"><textarea class="f-textarea" id="st-press">' + esc((s.pressLinks || []).map(x => x.title + ' | ' + x.url).join('\n')) + '</textarea></div>' +
      '<div style="margin-top:16px"><button class="btn primary" type="submit">Сохранить настройки</button></div>' +
      '</form>';
    wireUpload({ bodyEl: host }, 'st-hero', 'st-hero-url');
    $('#set-form').addEventListener('submit', async e => {
      e.preventDefault();
      const v = id => $(id, host).value.trim();
      const pressLinks = v('#st-press').split(/\n+/).map(line => {
        const [title, ...rest] = line.split('|');
        return { title: (title || '').trim(), url: rest.join('|').trim() };
      }).filter(x => x.url);
      try {
        await adm('/api/admin/settings', 'PUT', {
          settings: {
            artistName: v('#st-name'), artistLatin: v('#st-latin'), tagline: v('#st-tag'),
            heroPhoto: v('#st-hero-url'), aboutText: v('#st-about'),
            socials: { instagram: v('#st-soc-ig'), vk: v('#st-soc-vk'), telegram: v('#st-soc-tg'), youtube: v('#st-soc-yt'), tiktok: v('#st-soc-tt') },
            platforms: { yandex: v('#st-pl-y'), vkMusic: v('#st-pl-vk'), apple: v('#st-pl-ap'), spotify: v('#st-pl-sp'), youtubeMusic: v('#st-pl-ytm') },
            contacts: { bookingEmail: v('#st-c-be'), bookingPhone: v('#st-c-bp'), pressEmail: v('#st-c-pe'), supportEmail: v('#st-c-se'), supportPhone: v('#st-c-sp') },
            ticketOperatorName: v('#st-op'), merchUrl: v('#st-merch'), pressLinks,
            texts: { socialsNote: v('#st-t-socials'), pressLead: v('#st-t-press'), subscribeLead: v('#st-t-subscribe'), helpLead: v('#st-t-help'), merchText: v('#st-t-merch'), faq: v('#st-t-faq') },
          },
        });
        RR.toast('Настройки сохранены');
        await RR.refreshSite();
        RR.applySite && RR.applySite();
      } catch (err) { RR.toast(err.message || 'Ошибка сохранения', true); }
    });
  }

  /* ---------------- команда ---------------- */
  async function renderUsers(host) {
    const r = await adm('/api/admin/users');
    const rows = r.users.map(u =>
      '<tr><td><b>' + esc(u.name || '') + '</b><div class="muted small">' + esc(u.email) + '</div></td>' +
      '<td><span class="badge outline">' + esc(u.role) + '</span></td>' +
      '<td><div class="row-actions">' + (u.id !== RR.me.id ? '<button class="mini-btn red" data-del-user="' + u.id + '">Удалить</button>' : '<span class="muted small">вы</span>') + '</div></td></tr>').join('');
    host.innerHTML =
      '<div class="cab-card"><b>Команда (роли)</b>' +
      '<div style="overflow-x:auto;margin-top:12px"><table class="tbl"><thead><tr><th>Пользователь</th><th>Роль</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      '<form id="user-new" class="cab-card"><b>Новый пользователь</b><div class="f-grid" style="margin-top:12px">' +
      field('Имя', 'nu-name', '') + field('E-mail *', 'nu-email', '', { type: 'email' }) +
      field('Пароль * (от 6 символов)', 'nu-pass', '', { type: 'password' }) +
      selectField('Роль', 'nu-role', [['editor', 'Редактор контента'], ['manager', 'Концертный менеджер'], ['admin', 'Администратор'], ['owner', 'Владелец']], 'editor') +
      '</div><div style="margin-top:14px"><button class="btn primary" type="submit">Создать</button></div></form>';
    $$('[data-del-user]', host).forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Удалить пользователя?')) return;
      try { await adm('/api/admin/users/' + b.getAttribute('data-del-user'), 'DELETE'); RR.toast('Удалено'); renderCabTab(); }
      catch (e) { RR.toast(e.message || 'Ошибка', true); }
    }));
    $('#user-new').addEventListener('submit', async e => {
      e.preventDefault();
      const v = id => $(id, host).value.trim();
      try {
        await adm('/api/admin/users', 'POST', { name: v('#nu-name'), email: v('#nu-email'), password: v('#nu-pass'), role: $('#nu-role', host).value });
        RR.toast('Пользователь создан'); renderCabTab();
      } catch (err) { RR.toast(err.message || 'Ошибка', true); }
    });
  }

  /* ---------------- вход по кнопке topbar ---------------- */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act="open-cabinet"]');
    if (b) { e.preventDefault(); ensureLogin(); }
  });

  RR.Admin = { showCabinet, exitCabinet, ensureLogin, renderCabTab };
})();
