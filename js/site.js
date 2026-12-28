/* ЛОВЧИЙ — публичный интерфейс: герой-сцена, все модальные разделы, плеер, билеты. */
(function () {
  'use strict';
  const RR = window.RR;
  const { $, $$, esc } = RR;
  const S = () => RR.state || null;

  const STATUS = {
    soon: ['Скоро', 'status-soon'], onsale: ['В продаже', 'status-onsale'],
    low: ['Мало билетов', 'status-low'], soldout: ['Sold out', 'status-soldout'],
    done: ['Завершён', 'status-done'], postponed: ['Перенесён', 'status-postponed'],
    cancelled: ['Отменён', 'status-cancelled'],
  };
  const statusBadge = st => {
    const [label, cls] = STATUS[st] || STATUS.soon;
    return '<span class="badge ' + cls + '">' + label + '</span>';
  };
  const minPrice = c => (c.categories || []).reduce((m, x) => (x.price && (m === null || x.price < m) ? x.price : m), null);
  const canBuy = c => c.ticketUrl && (c.status === 'onsale' || c.status === 'low' || c.status === 'soon');

  function pulse() { if (window.LovStage) window.LovStage.flash(0.55); }

  RR.share = async (title, text) => {
    const url = location.href;
    if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { /* отменено */ } }
    try { await navigator.clipboard.writeText(url); RR.toast('Ссылка скопирована'); }
    catch (e) { RR.toast('Не удалось скопировать ссылку'); }
  };

  /* ================= HERO / главная ================= */
  RR.applySite = function () {
    const st = S(); if (!st) return;
    const set = st.settings;
    if (set.tagline) $('#hero-tagline').textContent = set.tagline;
    const hp = $('#hero-photo');
    if (set.heroPhoto) hp.style.backgroundImage = 'url("' + set.heroPhoto + '")';
    // ближайший концерт
    const hn = $('#hero-next');
    const nc = st.nextConcert;
    if (nc) {
      const d = new Date(nc.dateISO + 'T00:00:00');
      hn.innerHTML =
        '<button class="next-card" data-open-concert="' + esc(nc.id) + '">' +
        '<span class="next-date"><b>' + (isNaN(d) ? '—' : d.getDate()) + '</b><span>' + (isNaN(d) ? '' : RR.monthNom(nc.dateISO)) + '</span></span>' +
        '<span class="next-info"><span class="nc-city">' + esc(nc.city) + '</span>' +
        '<div class="nc-venue">' + esc(nc.venue || '') + (nc.time ? ' · ' + esc(nc.time) : '') + '</div></span>' +
        '<span class="btn primary sm">Билеты</span></button>';
    } else {
      hn.innerHTML = '<button class="next-soon" data-goto="subscribe">Новые даты скоро — подписаться</button>';
    }
    // полоса актуального
    const strip = $('#now-strip');
    const chips = [];
    const fresh = (st.releases || []).find(r => r.isNew) || (st.releases || [])[0];
    if (fresh) chips.push('<button class="ann-chip" data-goto="music"><span class="ann-tag">Релиз</span><span class="ann-title">' + esc(fresh.title) + ' — слушать</span></button>');
    (st.news || []).slice(0, 2).forEach(n => {
      chips.push('<button class="ann-chip" data-open-news="' + esc(n.id) + '"><span class="ann-tag">' + esc(n.tag || 'Новость') + '</span><span><span class="ann-title">' + esc(n.title) + '</span>' + (n.date ? ' <span class="ann-date">' + esc(RR.fmtDate(n.date)) + '</span>' : '') + '</span></button>');
    });
    strip.innerHTML = chips.join('');
  };

  document.addEventListener('click', e => {
    const oc = e.target.closest('[data-open-concert]');
    if (oc) { openConcert(oc.getAttribute('data-open-concert'), 'concert-' + oc.getAttribute('data-open-concert'), true); return; }
    const on = e.target.closest('[data-open-news]');
    if (on) { openNewsDetail(on.getAttribute('data-open-news'), 'news-' + on.getAttribute('data-open-news'), true); return; }
  });

  /* ================= КОНЦЕРТЫ ================= */
  function concertCard(c) {
    const poster = c.posterUrl
      ? '<div class="cc-poster" style="background-image:url(\'' + esc(c.posterUrl) + '\')"></div>'
      : '<div class="cc-poster"><div class="cc-poster-fallback">Л</div></div>';
    const mp = minPrice(c);
    return '<button class="concert-card" data-open-concert="' + esc(c.id) + '">' + poster +
      '<span class="cc-body"><span class="cc-date">' + esc(RR.fmtDate(c.dateISO)) + (c.time ? ' · ' + esc(c.time) : '') + '</span>' +
      '<span class="cc-city">' + esc(c.city) + '</span>' +
      '<span class="cc-venue">' + esc(c.venue || '') + '</span>' +
      '<span class="cc-foot">' + statusBadge(c.status) +
      (mp !== null ? '<span class="cc-price">от ' + esc(RR.money(mp)) + '</span>' : '') +
      '</span></span></button>';
  }

  function concertsContent() {
    const st = S();
    const all = (st && st.concerts) || [];
    const upcoming = all.filter(c => ['soon', 'onsale', 'low', 'soldout', 'postponed'].includes(c.status))
      .sort((a, b) => new Date(a.dateISO || 0) - new Date(b.dateISO || 0));
    const done = all.filter(c => ['done', 'cancelled'].includes(c.status));
    if (!all.length) {
      return '<div class="empty"><p class="empty-title">Новые даты скоро</p>' +
        '<p>Гастрольный график обновляется. Подпишитесь — и первыми узнайте о концертах и старте продаж.</p>' +
        '<button class="btn primary" data-goto="subscribe">Подписаться на даты</button></div>' +
        '<div class="h-sec">Официальные соцсети</div>' +
        '<button class="btn ghost block" data-goto="socials">Instagram и ВКонтакте</button>';
    }
    let route = '';
    if (upcoming.length > 1) {
      route = '<div class="h-sec">Маршрут тура</div><div class="filter-chips" style="align-items:center">' +
        upcoming.map(c => '<button data-open-concert="' + esc(c.id) + '" style="text-transform:none;letter-spacing:.02em;font-size:14px">' + esc(c.city) + ' · ' + esc(RR.fmtDateShort(c.dateISO)) + '</button>').join('<span style="color:var(--red)">→</span>') +
        '</div>';
    }
    let h = route + '<div class="concert-grid">' + upcoming.map(concertCard).join('') + '</div>';
    if (done.length) h += '<div class="h-sec">Завершённые и отменённые</div><div class="concert-grid">' + done.map(concertCard).join('') + '</div>';
    h += '<p class="muted small" style="margin-top:16px">Оплата билетов проходит на стороне официального оператора. Возврат и обмен — по правилам оператора и площадки.</p>';
    return h;
  }

  function openConcerts(param, seg, fromClick) {
    pulse();
    RR.Modal.open({
      id: 'concerts', seg: fromClick ? seg : 'concerts', tier: 'large', title: 'Концерты',
      content: concertsContent(),
    });
  }

  function openConcert(id, seg, fromClick) {
    const st = S();
    const c = ((st && st.concerts) || []).find(x => x.id === id);
    const body = !c
      ? '<div class="empty"><p class="empty-title">Не найдено</p><p>Это мероприятие недоступно.</p></div>'
      : concertDetailHTML(c);
    RR.Modal.open({
      id: 'concert-' + id, seg: fromClick ? seg : ('concert-' + id), tier: 'large',
      title: c ? (c.city + ' — ' + RR.fmtDateShort(c.dateISO)) : 'Концерт',
      content: body,
      onOpen: win => wireConcertDetail(win, c),
    });
  }

  function concertDetailHTML(c) {
    const mp = minPrice(c);
    const kv = [
      ['Дата', RR.fmtDate(c.dateISO) + (c.time ? ' · ' + esc(c.time) : '')],
      ['Город', esc(c.city)],
      ['Площадка', esc(c.venue || '—')],
      ['Адрес', esc(c.address || '—')],
      ['Возраст', esc(c.ageLimit || '—')],
    ].map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>').join('');
    const cats = (c.categories || []).length
      ? '<div class="h-sec">Категории билетов</div>' + c.categories.map(x =>
          '<div class="cat-card" style="cursor:default"><div><div class="cat-name">' + esc(x.name) + '</div>' +
          (x.desc ? '<div class="cat-desc">' + esc(x.desc) + '</div>' : '') + '</div>' +
          '<div class="cat-price">' + esc(RR.money(x.price)) + '</div></div>').join('')
      : '';
    const buyBtn = canBuy(c)
      ? '<a class="btn primary" href="' + esc(c.ticketUrl) + '" target="_blank" rel="noopener">Купить билет</a>'
      : (c.status === 'soldout' ? '<button class="btn" disabled>Sold out</button>' : '<button class="btn ghost" data-goto="subscribe">Уведомить о датах</button>');
    return (
      (c.posterUrl ? '<div class="concert-detail-hero" style="background-image:url(\'' + esc(c.posterUrl) + '\')"></div>' : '') +
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px">' + statusBadge(c.status) +
      (mp !== null ? '<span class="muted">от <b style="color:#fff">' + esc(RR.money(mp)) + '</b></span>' : '') + '</div>' +
      '<dl class="kv">' + kv + '</dl>' +
      (c.desc ? '<div class="h-sec">О выступлении</div><div class="lead">' + esc(c.desc).split(/\n+/).map(p => '<p>' + p + '</p>').join('') + '</div>' : '') +
      cats +
      (c.rules ? '<div class="h-sec">Правила посещения</div><p class="lead">' + esc(c.rules).split(/\n+/).map(p => '<p>' + p + '</p>').join('') + '</p>' : '') +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:20px">' + buyBtn +
      (canBuy(c) ? '<button class="btn" data-buy="' + esc(c.id) + '">Купить здесь</button>' : '') +
      (c.mapUrl ? '<a class="btn ghost" href="' + esc(c.mapUrl) + '" target="_blank" rel="noopener">Карта площадки</a>' : '') +
      '<button class="btn ghost" data-share-concert>Поделиться</button></div>' +
      '<p class="muted small" style="margin-top:14px">Нажимая «Купить билет», вы перейдёте на страницу официального оператора. Либо оформите заявку здесь кнопкой «Купить здесь» — оплата всё равно у оператора.</p>'
    );
  }

  function wireConcertDetail(win, c) {
    if (!c) return;
    const sh = $('[data-share-concert]', win.bodyEl);
    if (sh) sh.addEventListener('click', () => RR.share('ЛОВЧИЙ — ' + c.city + ', ' + RR.fmtDate(c.dateISO), 'Концерт ЛОВЧЕГО'));
    const buy = $('[data-buy]', win.bodyEl);
    if (buy) buy.addEventListener('click', () => openBuy(c));
  }

  /* ================= ПОКУПКА БИЛЕТОВ (заявка → оператор) ================= */
  function openBuy(c) {
    const st = S();
    const opName = (st.settings.ticketOperatorName || 'билетного оператора');
    let selCat = (c.categories || [])[0] || null;
    let qty = 1;
    const feeFor = (cat, q) => c.feePercent ? Math.round((Number(cat?.price || 0) * q * c.feePercent / 100) * 100) / 100 : 0;

    const foot = document.createElement('div');
    foot.innerHTML = '<button class="btn ghost" id="buy-back">Назад</button><button class="btn primary" id="buy-next">Далее</button>';

    let win;
    win = RR.Modal.open({
      id: 'buy', seg: 'buy-' + c.id, tier: 'large', lock: true,
      title: 'Билеты — ' + c.city,
      content: '<div id="buy-body"></div>', footer: foot,
    });

    const bodyEl = $('#buy-body', win.bodyEl);
    const nextBtn = $('#buy-next', foot);
    const backBtn = $('#buy-back', foot);

    function renderCats() {
      bodyEl.innerHTML =
        '<div class="lead" style="margin-bottom:14px">' + esc(RR.fmtDate(c.dateISO)) + (c.time ? ' · ' + esc(c.time) : '') + ' · ' + esc(c.venue || '') + '</div>' +
        '<div class="h-sec">Категория билета</div>' +
        (c.categories || []).map(x =>
          '<button class="cat-card' + (selCat && x.id === selCat.id ? ' sel' : '') + '" data-cat="' + esc(x.id) + '">' +
          '<div><div class="cat-name">' + esc(x.name) + '</div>' + (x.desc ? '<div class="cat-desc">' + esc(x.desc) + '</div>' : '') + '</div>' +
          '<div class="cat-price">' + esc(RR.money(x.price)) + '</div></button>').join('') +
        '<div class="h-sec">Количество</div>' +
        '<div class="qty-row"><button class="qty-btn" id="q-minus" aria-label="Меньше">−</button><span class="qty-val" id="q-val">' + qty + '</span><button class="qty-btn" id="q-plus" aria-label="Больше">+</button><span class="muted small">макс. 10</span></div>' +
        '<div class="total-box"><span class="t-label">Итого' + (c.feePercent ? ' (включая сервисный сбор ' + c.feePercent + '%)' : '') + '</span><span class="t-val" id="buy-total"></span></div>' +
        '<p class="muted small">Оплата не на этом сайте: после заявки вы перейдёте к оплате у ' + esc(opName) + '.</p>';
      $$('[data-cat]', bodyEl).forEach(b => b.addEventListener('click', () => {
        selCat = (c.categories || []).find(x => x.id === b.getAttribute('data-cat'));
        renderCats();
      }));
      $('#q-minus', bodyEl).addEventListener('click', () => { qty = Math.max(1, qty - 1); renderCats(); });
      $('#q-plus', bodyEl).addEventListener('click', () => { qty = Math.min(10, qty + 1); renderCats(); });
      updateTotal();
    }
    function updateTotal() {
      const el = $('#buy-total', bodyEl);
      if (el && selCat) el.textContent = RR.money(Number(selCat.price || 0) * qty + feeFor(selCat, qty));
    }

    function renderForm() {
      bodyEl.innerHTML =
        '<div class="f-error" id="buy-err"></div>' +
        '<dl class="kv" style="margin-bottom:18px">' +
        '<dt>Мероприятие</dt><dd>' + esc(c.city) + ' · ' + esc(RR.fmtDate(c.dateISO)) + '</dd>' +
        '<dt>Категория</dt><dd>' + esc(selCat ? selCat.name : '—') + '</dd>' +
        '<dt>Количество</dt><dd>' + qty + '</dd>' +
        '<dt>Итого</dt><dd><b>' + esc(RR.money(Number(selCat?.price || 0) * qty + feeFor(selCat, qty))) + '</b></dd></dl>' +
        '<div class="h-sec">Ваши данные</div>' +
        '<div class="f-grid">' +
        '<div class="f-field"><label class="f-label" for="buy-name">Имя</label><input class="f-input" id="buy-name" placeholder="Как к вам обращаться" autocomplete="name"></div>' +
        '<div class="f-field"><label class="f-label" for="buy-contact">Телефон или e-mail</label><input class="f-input" id="buy-contact" placeholder="+7 ___ ___-__-__" autocomplete="tel"></div>' +
        '<div class="f-field full"><label class="f-check"><input type="checkbox" id="buy-consent" checked><span>Соглашаюсь с обработкой персональных данных и передачей заявки билетному оператору.</span></label></div>' +
        '</div>' +
        '<p class="muted small" style="margin-top:12px">Правила возврата билетов устанавливает оператор и площадка — они будут показаны при оплате.</p>';
      nextBtn.textContent = 'Создать заявку и перейти к оплате';
      backBtn.textContent = 'Назад';
    }

    function renderDone(rec, operatorUrl) {
      bodyEl.innerHTML =
        '<div style="text-align:center;padding:14px 6px 4px">' +
        '<div style="font-size:52px;line-height:1">✓</div>' +
        '<div class="h-sec" style="margin-top:10px">Заявка создана</div>' +
        '<p class="lead" style="max-width:520px;margin:0 auto">' + esc(c.city) + ' · ' + esc(rec.categoryName || '') + ' · ' + rec.qty + ' шт · <b style="color:#fff">' + esc(RR.money(rec.total)) + '</b><br>' +
        'Остался один шаг: оплатить на странице ' + esc(opName) + '. Сайт артиста оплату не принимает и билеты не печатает.</p>' +
        (operatorUrl ? '<div style="margin-top:20px"><a class="btn primary lg" href="' + esc(operatorUrl) + '" target="_blank" rel="noopener">Оплатить у оператора</a></div>' : '<p class="muted" style="margin-top:16px">Ссылка оператора будет отправлена на указанный вами контакт.</p>') +
        '</div>';
      nextBtn.textContent = 'Готово';
      backBtn.textContent = 'Закрыть';
    }

    let step = 1;
    backBtn.addEventListener('click', () => {
      if (step === 2) { step = 1; nextBtn.textContent = 'Далее'; renderCats(); }
      else { win.lock = false; RR.Modal.closeTopUI(); }
    });
    nextBtn.addEventListener('click', async () => {
      if (step === 3) { win.lock = false; RR.Modal.closeAllUI(); return; }
      if (step === 1) {
        if (!selCat) { RR.toast('Выберите категорию билета', true); return; }
        step = 2; renderForm(); return;
      }
      const name = $('#buy-name', bodyEl).value.trim();
      const contact = $('#buy-contact', bodyEl).value.trim();
      const consent = $('#buy-consent', bodyEl).checked;
      const errEl = $('#buy-err', bodyEl);
      const showErr = m => { errEl.textContent = m; errEl.classList.add('show'); };
      if (!name || !contact) return showErr('Заполните имя и контакт для связи.');
      if (!consent) return showErr('Нужно согласие на обработку данных.');
      nextBtn.disabled = true; nextBtn.innerHTML = '<span class="spin"></span>';
      try {
        const r = await RR.api('/api/ticket-requests', {
          method: 'POST',
          body: { concertId: c.id, categoryId: selCat.id, qty, name, contact, consent, website: '' },
        });
        step = 3; renderDone(r.request, r.operatorUrl);
      } catch (e) {
        showErr(e.message || 'Не удалось создать заявку. Попробуйте ещё раз.');
      } finally { nextBtn.disabled = false; }
    });

    renderCats();
    return win;
  }

  /* ================= МУЗЫКА + ПЛЕЕР ================= */
  RR.Player = {
    audio: null, queue: [], idx: 0, release: null, playing: false,
    ensure() {
      if (this.audio) return this.audio;
      const a = new Audio();
      a.preload = 'metadata';
      try { const v = Number(localStorage.getItem('lv_vol')); if (isFinite(v) && v >= 0 && v <= 1) a.volume = v; } catch (e) { /* ignore */ }
      a.addEventListener('timeupdate', () => this.syncUI());
      a.addEventListener('loadedmetadata', () => this.syncUI());
      a.addEventListener('ended', () => this.next(true));
      a.addEventListener('play', () => { this.playing = true; markPlaying(); this.syncUI(); });
      a.addEventListener('pause', () => { this.playing = false; markPlaying(); this.syncUI(); });
      this.audio = a;
      return a;
    },
    playRelease(release, trackIdx) {
      // очередь — ВСЕ треки всех релизов, чтобы ⏮/⏭ переключали между релизами
      const rels = sortedReleases((RR.state && RR.state.releases) || [release]);
      const all = [];
      rels.forEach(r => (r.tracks || []).filter(t => t.audioUrl).forEach(t => all.push({ ...t, release: r })));
      const queue = all.length ? all : (release.tracks || []).filter(t => t.audioUrl).map(t => ({ ...t, release }));
      if (!queue.length) { RR.toast('Для этого релиза нет аудиофайла — откройте официальные площадки'); return; }
      const startTrack = (release.tracks || []).filter(t => t.audioUrl)[trackIdx || 0];
      let idx = startTrack ? queue.findIndex(t => t.audioUrl === startTrack.audioUrl && t.release && t.release.id === release.id) : 0;
      if (idx < 0) idx = 0;
      this.queue = queue; this.idx = idx;
      this.release = queue[idx].release || release;
      this.loadCurrent(true);
    },
    loadCurrent(autoplay) {
      const a = this.ensure();
      const tr = this.queue[this.idx];
      if (tr && tr.release) this.release = tr.release;
      a.src = tr.audioUrl;
      renderPlayerBar();
      this.syncUI();
      if (autoplay) a.play().catch(() => { RR.toast('Нажмите ▶, чтобы слушать'); });
    },
    toggle() {
      const a = this.ensure();
      if (!this.queue.length) return;
      if (a.paused) a.play().catch(() => {}); else a.pause();
    },
    next(auto) {
      if (!this.queue.length) return;
      if (this.idx < this.queue.length - 1) { this.idx++; this.loadCurrent(true); }
      else if (auto) { this.playing = false; markPlaying(); this.syncUI(); }
      else { this.idx = 0; this.loadCurrent(true); } // ручное ⏭ в конце — сначала списка
    },
    prev() {
      const a = this.audio;
      if (a && a.currentTime > 3) { a.currentTime = 0; a.play().catch(() => {}); return; }
      if (this.idx > 0) { this.idx--; this.loadCurrent(true); }
      else if (a) { a.currentTime = 0; }
    },
    seek(sec) { const a = this.audio; if (a && a.duration) a.currentTime = Math.min(sec, a.duration); },
    setVolume(v) {
      v = Math.max(0, Math.min(1, v));
      if (this.audio) { this.audio.volume = v; if (v > 0) this.audio.muted = false; }
      try { localStorage.setItem('lv_vol', String(v)); } catch (e) { /* ignore */ }
      this.syncUI();
    },
    current() { return this.queue[this.idx] || null; },
    syncUI() {
      const a = this.audio; if (!a) return;
      const cur = a.currentTime || 0, dur = a.duration || 0;
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      const fmt = s => { if (!isFinite(s) || s < 0) s = 0; const m = Math.floor(s / 60), ss = Math.floor(s % 60); return m + ':' + String(ss).padStart(2, '0'); };
      set('pl-cur', fmt(cur)); set('pl-dur', fmt(dur));
      const range = document.getElementById('pl-range');
      if (range && dur) { range.max = dur; if (document.activeElement !== range) range.value = cur; }
      const btn = document.getElementById('pl-toggle');
      if (btn) btn.innerHTML = this.playing ? '❚❚' : '▶';
      const vol = document.getElementById('pl-vol');
      if (vol && document.activeElement !== vol) vol.value = a.muted ? 0 : a.volume;
      const vIcon = document.getElementById('pl-vol-icon');
      if (vIcon) vIcon.textContent = (a.muted || a.volume === 0) ? '🔇' : (a.volume < 0.5 ? '🔉' : '🔊');
      const eq = document.getElementById('pl-eq');
      if (eq) eq.style.visibility = this.playing ? 'visible' : 'hidden';
    },
  };

  function markPlaying() {
    const p = RR.Player;
    $$('.track-row').forEach(row => {
      const on = p.playing && p.current() && row.getAttribute('data-audio') === p.current().audioUrl;
      row.classList.toggle('playing', on);
      const btn = $('.track-play', row);
      if (btn) btn.innerHTML = on ? '❚❚' : '▶';
    });
  }

  function renderPlayerBar() {
    const p = RR.Player;
    const tr = p.current(); if (!tr) return;
    const root = $('#player-root');
    root.innerHTML =
      '<div class="player-bar">' +
      '<div class="player-top">' +
      '<div class="player-cover" style="background-image:url(\'' + esc(p.release.coverUrl || '') + '\')"></div>' +
      '<div class="player-meta"><div class="player-title">' + esc(tr.title) + '</div>' +
      '<div class="player-sub">ЛОВЧИЙ — ' + esc(p.release.title) + (p.queue.length > 1 ? ' · ' + (p.idx + 1) + '/' + p.queue.length : '') + '</div></div>' +
      '<span class="eq" id="pl-eq"><i></i><i></i><i></i></span>' +
      '<div class="player-btns">' +
      '<button class="pbtn" id="pl-prev" aria-label="Предыдущий трек">⏮</button>' +
      '<button class="pbtn main" id="pl-toggle" aria-label="Играть/пауза">▶</button>' +
      '<button class="pbtn" id="pl-next" aria-label="Следующий трек">⏭</button>' +
      '<span class="player-vol"><button type="button" class="player-vol-icon" id="pl-vol-icon" aria-label="Звук вкл/выкл">🔊</button><input type="range" id="pl-vol" min="0" max="1" step="0.05" value="' + (p.audio?.volume ?? 1) + '" aria-label="Громкость"></span>' +
      '</div></div>' +
      '<input type="range" class="player-range" id="pl-range" min="0" max="100" value="0" aria-label="Позиция">' +
      '<div class="player-times"><span id="pl-cur">0:00</span><span id="pl-dur">' + esc(tr.duration || '') + '</span></div>' +
      '</div>';
    $('#pl-toggle').addEventListener('click', () => p.toggle());
    $('#pl-next').addEventListener('click', () => p.next(false));
    $('#pl-prev').addEventListener('click', () => p.prev());
    $('#pl-range').addEventListener('input', e => p.seek(Number(e.target.value)));
    $('#pl-vol').addEventListener('input', e => p.setVolume(Number(e.target.value)));
    $('#pl-vol-icon').addEventListener('click', () => {
      const a = p.ensure();
      if (a.volume > 0 && !a.muted) { a.muted = true; }
      else { a.muted = false; if (a.volume === 0) p.setVolume(0.8); }
      p.syncUI();
    });
  }

  function platformButtons(platforms) {
    const names = { yandex: 'Яндекс Музыка', vkMusic: 'VK Музыка', apple: 'Apple Music', spotify: 'Spotify', youtubeMusic: 'YouTube Music', youtube: 'YouTube' };
    const items = Object.entries(platforms || {}).filter(([, v]) => v);
    if (!items.length) return '';
    return '<div class="platform-row">' + items.map(([k, v]) =>
      '<a class="plat-btn" href="' + esc(v) + '" target="_blank" rel="noopener">Слушать: ' + (names[k] || k) + '</a>').join('') + '</div>';
  }

  function sortedReleases(list) {
    return [...(list || [])].sort((a, b) => {
      if (!!a.isNew !== !!b.isNew) return a.isNew ? -1 : 1;
      const da = Date.parse(a.date || ''), db = Date.parse(b.date || '');
      if (!isNaN(da) && !isNaN(db) && db !== da) return db - da;
      return 0;
    });
  }

  function openMusic() {
    const st = S();
    const rels = sortedReleases((st && st.releases) || []);
    const body = !rels.length
      ? '<div class="empty"><p class="empty-title">Музыка скоро</p><p>Новые треки появятся здесь. А пока — соцсети артиста.</p><button class="btn primary" data-goto="socials">Соцсети</button></div>'
      : '<div class="h-sec">Релизы</div><div class="release-grid">' + rels.map(r =>
          '<button class="release-card" data-open-release="' + esc(r.id) + '">' +
          (r.isNew ? '<span class="badge red new-flag">Новинка</span>' : '') +
          '<span class="release-cover" style="background-image:url(\'' + esc(r.coverUrl || '') + '\');display:block"></span>' +
          '<span class="release-body" style="display:block"><span class="release-title">' + esc(r.title) + '</span>' +
          '<span class="release-meta" style="display:block">' + esc(r.type === 'album' ? 'Альбом' : r.type === 'ep' ? 'EP' : 'Сингл') +
          (r.feat ? ' · feat. ' + esc(r.feat) : '') + (r.date ? ' · ' + esc(RR.fmtDate(r.date)) : '') + '</span></span></button>').join('') + '</div>' +
        platformButtons([...(st.settings.platforms ? [st.settings.platforms] : [])][0] || {});
    RR.Modal.open({ id: 'music', seg: 'music', tier: 'large', title: 'Музыка', content: body });
    wireReleaseOpeners(RR.Modal.top());
  }

  function wireReleaseOpeners(scope) {
    $$('[data-open-release]', scope ? scope.bodyEl : document).forEach(b => {
      b.addEventListener('click', () => openRelease(b.getAttribute('data-open-release')));
    });
  }

  function openRelease(id, seg, fromClick) {
    const st = S();
    const r = ((st && st.releases) || []).find(x => x.id === id);
    if (!r) return;
    const mergedPlatforms = { ...((st.settings.platforms) || {}), ...(r.platforms || {}) };
    const tracksHTML = (r.tracks || []).map((t, i) =>
      '<button class="track-row" data-track="' + i + '" data-audio="' + esc(t.audioUrl) + '">' +
      '<span class="track-play">' + (RR.Player.current() && RR.Player.current().audioUrl === t.audioUrl && RR.Player.playing ? '❚❚' : '▶') + '</span>' +
      '<span class="track-name">' + esc(t.title) + '</span>' +
      (t.duration ? '<span class="track-dur">' + esc(t.duration) + '</span>' : '') + '</button>').join('');
    const body =
      '<div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:18px">' +
      '<div style="width:min(220px,60vw);aspect-ratio:1;border-radius:18px;background:#171a20 center/cover;border:1px solid var(--line);background-image:url(\'' + esc(r.coverUrl || '') + '\')"></div>' +
      '<div style="flex:1;min-width:220px">' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' + (r.isNew ? '<span class="badge red">Новинка</span>' : '') +
      '<span class="badge grey">' + esc(r.type === 'album' ? 'Альбом' : r.type === 'ep' ? 'EP' : 'Сингл') + '</span></div>' +
      '<h3 style="font-family:var(--font-black);font-size:26px;margin:10px 0 6px;text-transform:uppercase">' + esc(r.title) + '</h3>' +
      '<p class="muted" style="margin:0">' + esc([r.feat ? 'feat. ' + r.feat : '', r.date ? RR.fmtDate(r.date) : ''].filter(Boolean).join(' · ')) + '</p>' +
      (r.desc ? '<p class="lead" style="margin-top:12px">' + esc(r.desc) + '</p>' : '') +
      platformButtons(mergedPlatforms) +
      '<div style="margin-top:14px"><button class="btn ghost sm" data-share-release>Поделиться</button></div>' +
      '</div></div>' +
      '<div class="h-sec">Треки</div>' + (tracksHTML || '<p class="muted">Аудио появится здесь. Пока слушайте на официальных площадках выше.</p>');
    RR.Modal.open({
      id: 'release-' + id, seg: fromClick ? seg : ('release-' + id), tier: 'large',
      title: r.title, content: body,
      onOpen: win => {
        $$('.track-row', win.bodyEl).forEach(row => row.addEventListener('click', () => {
          const i = Number(row.getAttribute('data-track'));
          if (RR.Player.current() && RR.Player.current().audioUrl === row.getAttribute('data-audio') && RR.Player.release?.id === r.id) {
            RR.Player.toggle();
          } else {
            RR.Player.playRelease(r, i);
          }
          setTimeout(markPlaying, 60);
        }));
        const sh = $('[data-share-release]', win.bodyEl);
        if (sh) sh.addEventListener('click', () => RR.share('ЛОВЧИЙ — ' + r.title, 'Слушать: ' + r.title));
        markPlaying();
      },
    });
  }

  /* ================= ВИДЕО ================= */
  const VIDEO_KINDS = { clip: 'Клип', live: 'Live', backstage: 'Backstage', short: 'Shorts', interview: 'Интервью', other: 'Видео' };
  function openVideos() {
    const st = S();
    const vids = (st && st.videos) || [];
    const body = !vids.length
      ? '<div class="empty"><p class="empty-title">Видео скоро</p><p>Клипы и live-записи появятся здесь. Свежие фрагменты — в официальных соцсетях.</p><button class="btn primary" data-goto="socials">Соцсети</button></div>'
      : '<div class="video-grid">' + vids.map(v =>
          '<button class="video-card" data-video="' + esc(v.id) + '"><span class="video-thumb" style="background-image:url(\'' + esc(v.posterUrl || '') + '\');display:block"></span>' +
          '<span class="video-body" style="display:block"><span class="badge outline">' + esc(VIDEO_KINDS[v.kind] || 'Видео') + '</span>' +
          '<div style="font-weight:900;margin-top:8px">' + esc(v.title) + '</div>' +
          (v.date ? '<div class="muted small" style="margin-top:3px">' + esc(RR.fmtDate(v.date)) + '</div>' : '') + '</span></button>').join('') + '</div>';
    const win = RR.Modal.open({ id: 'videos', seg: 'videos', tier: 'large', title: 'Видео и клипы', content: body });
    $$('[data-video]', win.bodyEl).forEach(b => b.addEventListener('click', () => openVideo(b.getAttribute('data-video'))));
  }
  function openVideo(id) {
    const st = S();
    const v = ((st && st.videos) || []).find(x => x.id === id);
    if (!v) return;
    let media = '';
    if (v.youtubeId) media = '<iframe class="video-frame" src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(v.youtubeId) + '?rel=0" title="' + esc(v.title) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
    else if (v.fileUrl) media = '<video class="video-frame" controls playsinline poster="' + esc(v.posterUrl || '') + '" src="' + esc(v.fileUrl) + '"></video>';
    else media = '<div class="video-thumb" style="aspect-ratio:16/9;border-radius:14px;background-image:url(\'' + esc(v.posterUrl || '') + '\')"></div><p class="muted" style="margin-top:12px">Видео скоро появится здесь.</p>';
    RR.Modal.open({
      id: 'video-' + id, seg: 'video-' + id, tier: 'large', title: v.title,
      content: media + (v.desc ? '<p class="lead" style="margin-top:16px">' + esc(v.desc) + '</p>' : ''),
    });
  }

  /* ================= ГАЛЕРЕЯ ================= */
  let galState = { list: [], filtered: [], cat: 'Все', idx: 0 };
  function openGallery(param, seg, fromClick) {
    const st = S();
    const all = (st && st.gallery) || [];
    const cats = ['Все', ...Array.from(new Set(all.map(g => g.category || 'Жизнь')))];
    galState.list = all;
    galState.cat = param && cats.includes(param) ? param : 'Все';
    function render(win) {
      const f = galState.cat === 'Все' ? all : all.filter(g => (g.category || 'Жизнь') === galState.cat);
      galState.filtered = f;
      const bodyEl = win.bodyEl;
      bodyEl.innerHTML =
        '<div class="filter-chips">' + cats.map(c => '<button data-gal-cat="' + esc(c) + '" class="' + (c === galState.cat ? 'on' : '') + '">' + esc(c) + '</button>').join('') + '</div>' +
        (f.length
          ? '<div class="gal-grid">' + f.map((g, i) => '<button class="gal-item" data-gal-idx="' + i + '"><img loading="lazy" src="' + esc(g.url) + '" alt="' + esc(g.caption || 'Фото') + '"></button>').join('') + '</div>'
          : '<div class="empty"><p class="empty-title">Пока пусто</p><p>Фотографии появятся здесь.</p></div>');
      $$('[data-gal-cat]', bodyEl).forEach(b => b.addEventListener('click', () => { galState.cat = b.getAttribute('data-gal-cat'); render(win); }));
      $$('[data-gal-idx]', bodyEl).forEach(b => b.addEventListener('click', () => openLightbox(Number(b.getAttribute('data-gal-idx')))));
    }
    RR.Modal.open({
      id: 'gallery', seg: fromClick ? seg : 'gallery', tier: 'full', title: 'Фотогалерея',
      content: '<div id="gal-root"></div>',
      onOpen: win => {
        const host = $('#gal-root', win.bodyEl);
        const fakeWin = { bodyEl: host };
        render(fakeWin);
        host._render = () => render(fakeWin);
      },
    });
  }
  function openLightbox(idx) {
    galState.idx = idx;
    const f = galState.filtered;
    const item = f[idx]; if (!item) return;
    const win = RR.Modal.open({
      id: 'photo', seg: 'photo-' + idx, tier: 'full', title: 'Фото',
      content:
        '<div class="lightbox">' +
        '<div class="lightbox-img"><img id="lb-img" src="' + esc(item.url) + '" alt="' + esc(item.caption || '') + '"></div>' +
        '<div class="lightbox-bar"><button class="btn ghost" id="lb-prev">‹ Назад</button>' +
        '<div class="lightbox-cap" id="lb-cap">' + esc(item.caption || '') + (item.date ? ' · ' + esc(RR.fmtDate(item.date)) : '') + '</div>' +
        '<span class="muted" id="lb-count"></span>' +
        '<button class="btn ghost" id="lb-next">Вперёд ›</button></div></div>',
      onOpen: w => {
        const nav = d => {
          galState.idx = (galState.idx + d + f.length) % f.length;
          const it = f[galState.idx];
          const img = $('#lb-img', w.bodyEl);
          img.src = it.url; img.alt = it.caption || '';
          $('#lb-cap', w.bodyEl).textContent = (it.caption || '') + (it.date ? ' · ' + RR.fmtDate(it.date) : '');
          $('#lb-count', w.bodyEl).textContent = (galState.idx + 1) + ' / ' + f.length;
          w.seg = 'photo-' + galState.idx;
        };
        $('#lb-prev', w.bodyEl).addEventListener('click', () => nav(-1));
        $('#lb-next', w.bodyEl).addEventListener('click', () => nav(1));
        $('#lb-count', w.bodyEl).textContent = (idx + 1) + ' / ' + f.length;
        let tx = null;
        w.bodyEl.addEventListener('touchstart', e => { tx = e.changedTouches[0].clientX; }, { passive: true });
        w.bodyEl.addEventListener('touchend', e => {
          if (tx === null) return;
          const dx = e.changedTouches[0].clientX - tx;
          if (Math.abs(dx) > 48) nav(dx < 0 ? 1 : -1);
          tx = null;
        }, { passive: true });
        w._lbNav = nav;
      },
    });
    return win;
  }
  document.addEventListener('keydown', e => {
    const top = RR.Modal.top();
    if (top && top.id === 'photo' && top._lbNav) {
      if (e.key === 'ArrowRight') top._lbNav(1);
      if (e.key === 'ArrowLeft') top._lbNav(-1);
    }
  });

  /* ================= ОБ АРТИСТЕ / НОВОСТИ ================= */
  function openAbout() {
    const st = S();
    const set = st.settings;
    const paras = (set.aboutText || '').split(/\n+/).map(p => '<p>' + esc(p) + '</p>').join('');
    const body =
      (set.heroPhoto ? '<img class="article-img" src="' + esc(set.heroPhoto) + '" alt="ЛОВЧИЙ" style="aspect-ratio:16/10;object-fit:cover;object-position:center 25%">' : '') +
      '<div class="article-body">' + paras + '</div>' +
      '<div class="h-sec">Официально</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '<button class="btn primary" data-goto="socials">Соцсети</button>' +
      '<button class="btn" data-goto="music">Музыка</button>' +
      '<button class="btn ghost" data-goto="concerts">Концерты</button></div>';
    RR.Modal.open({ id: 'about', seg: 'about', tier: 'medium', title: 'Об артисте', content: body });
  }

  function openNewsList() {
    const st = S();
    const list = (st && st.news) || [];
    const body = !list.length
      ? '<div class="empty"><p class="empty-title">Новостей пока нет</p><p>Здесь будут релизы, анонсы и объявления.</p></div>'
      : list.map(n =>
          '<button class="news-card" data-open-news="' + esc(n.id) + '"><span class="news-thumb" style="background-image:url(\'' + esc(n.imageUrl || '') + '\')"></span>' +
          '<span><span class="badge outline">' + esc(n.tag || 'Новость') + '</span>' +
          '<div class="news-title">' + esc(n.title) + '</div>' +
          '<div class="news-lead">' + esc(n.lead || '') + '</div>' +
          (n.date ? '<div class="muted small" style="margin-top:3px">' + esc(RR.fmtDate(n.date)) + '</div>' : '') + '</span></button>').join('');
    const win = RR.Modal.open({ id: 'news', seg: 'news', tier: 'medium', title: 'Новости', content: body });
    $$('[data-open-news]', win.bodyEl).forEach(b => b.addEventListener('click', () => openNewsDetail(b.getAttribute('data-open-news'))));
  }

  function openNewsDetail(id, seg, fromClick) {
    const st = S();
    const n = ((st && st.news) || []).find(x => x.id === id);
    if (!n) return;
    const body =
      (n.imageUrl ? '<img class="article-img" src="' + esc(n.imageUrl) + '" alt="">' : '') +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><span class="badge outline">' + esc(n.tag || 'Новость') + '</span>' +
      (n.date ? '<span class="muted small">' + esc(RR.fmtDate(n.date)) + '</span>' : '') + '</div>' +
      '<h3 style="font-family:var(--font-black);font-size:24px;margin:0 0 12px;text-transform:uppercase">' + esc(n.title) + '</h3>' +
      '<div class="article-body">' + esc(n.body || n.lead || '').split(/\n+/).map(p => '<p>' + p + '</p>').join('') + '</div>' +
      '<button class="btn ghost" data-share-news style="margin-top:8px">Поделиться</button>';
    RR.Modal.open({
      id: 'newsitem', seg: fromClick ? seg : ('news-' + id), tier: 'medium', title: 'Новость', content: body,
      onOpen: win => {
        const b = $('[data-share-news]', win.bodyEl);
        if (b) b.addEventListener('click', () => RR.share(n.title, n.lead || ''));
      },
    });
  }

  /* ================= СОЦСЕТИ / КОНТАКТЫ ================= */
  function socialRows() {
    const st = S();
    const soc = st.settings.socials || {};
    const defs = [
      ['instagram', 'Instagram', '@ilovchii', 'IG', ''],
      ['vk', 'ВКонтакте', 'vk.ru/zzkent', 'VK', 'blue'],
      ['telegram', 'Telegram', '', 'TG', 'blue'],
      ['youtube', 'YouTube', '', 'YT', 'dark'],
      ['tiktok', 'TikTok', '', 'TT', 'dark'],
    ];
    return defs.filter(([k]) => soc[k]).map(([k, name, handle, ico, cls]) =>
      '<a class="social-big" href="' + esc(soc[k]) + '" target="_blank" rel="noopener">' +
      '<span class="social-ico ' + cls + '">' + ico + '</span>' +
      '<span><span class="social-name">' + name + '</span><div class="social-handle">' + esc(handle || soc[k]) + '</div></span>' +
      '<span class="social-go">Перейти →</span></a>').join('');
  }
  function openSocials() {
    const st = S();
    const plats = platformButtons(st.settings.platforms || {});
    const body =
      '<div class="h-sec">Официальные страницы</div>' + (socialRows() || '<p class="muted">Ссылки скоро появятся.</p>') +
      (plats ? '<div class="h-sec">Музыка на платформах</div>' + plats : '') +
      '<p class="muted small" style="margin-top:14px">' + esc((st.settings.texts || {}).socialsNote || 'Подписывайтесь — здесь выходят анонсы концертов, клипы и всё новое первым.') + '</p>';
    RR.Modal.open({ id: 'socials', seg: 'socials', tier: 'medium', title: 'Соцсети', content: body });
  }

  function openContacts() {
    const st = S();
    const c = st.settings.contacts || {};
    const rows = [];
    if (c.bookingEmail) rows.push(['Букинг и концерты', c.bookingEmail, 'mailto:' + c.bookingEmail]);
    if (c.bookingPhone) rows.push(['Букинг (телефон)', c.bookingPhone, 'tel:' + c.bookingPhone.replace(/[^+\d]/g, '')]);
    if (c.pressEmail) rows.push(['Пресса', c.pressEmail, 'mailto:' + c.pressEmail]);
    if (c.supportEmail) rows.push(['Поддержка покупателей', c.supportEmail, 'mailto:' + c.supportEmail]);
    if (c.supportPhone) rows.push(['Поддержка (телефон)', c.supportPhone, 'tel:' + c.supportPhone.replace(/[^+\d]/g, '')]);
    const body =
      '<div class="h-sec">Контакты</div>' +
      (rows.length ? rows.map(([t, v, href]) => '<a class="contact-row" href="' + esc(href) + '"><span><b>' + esc(t) + '</b><div class="muted small">' + esc(v) + '</div></span><span class="social-go">→</span></a>').join('')
        : '<p class="lead">Прямые контакты скоро появятся здесь. Для предложений используйте форму сотрудничества — ответим на указанный вами контакт.</p>') +
      '<div class="h-sec">По направлениям</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '<button class="btn primary" data-goto="cooperation">Сотрудничество</button>' +
      '<button class="btn" data-goto="press">Пресса и материалы</button></div>' +
      '<div class="h-sec">Соцсети</div>' + socialRows();
    const win = RR.Modal.open({ id: 'contacts', seg: 'contacts', tier: 'medium', title: 'Контакты', content: body });
    wireGotoIn(win);
  }
  function wireGotoIn(win) {
    $$('[data-goto]', win.bodyEl).forEach(b => b.addEventListener('click', () => {
      const key = b.getAttribute('data-goto');
      const param = b.getAttribute('data-param') || undefined;
      if (RR.Route[key]) RR.Route[key](param, param ? key + '-' + param : key, { fromClick: true });
    }));
  }

  /* ================= СОТРУДНИЧЕСТВО ================= */
  function openCooperation(param, seg, fromClick) {
    const preset = param || '';
    const types = ['Организация концертов', 'Фестиваль', 'Корпоративное выступление', 'Реклама', 'Интервью', 'Пресса', 'Партнёрство', 'Другое'];
    const foot = document.createElement('div');
    foot.innerHTML = '<button class="btn primary" id="coop-send">Отправить заявку</button>';
    const win = RR.Modal.open({
      id: 'cooperation', seg: fromClick ? seg : 'cooperation' + (preset ? '-' + preset : ''),
      tier: 'large', title: 'Сотрудничество', footer: foot,
      content:
        '<div class="f-error" id="coop-err"></div>' +
        '<div class="f-grid">' +
        '<div class="f-field"><label class="f-label">Тип запроса</label><select class="f-select" id="coop-type">' +
        types.map(t => '<option' + (preset && preset.toLowerCase().includes(t.split(' ')[0].toLowerCase()) ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>' +
        '<div class="f-field"><label class="f-label" for="coop-city">Город события</label><input class="f-input" id="coop-city" placeholder="Москва"></div>' +
        '<div class="f-field"><label class="f-label" for="coop-name">Ваше имя *</label><input class="f-input" id="coop-name" autocomplete="name"></div>' +
        '<div class="f-field"><label class="f-label" for="coop-company">Компания / организатор</label><input class="f-input" id="coop-company"></div>' +
        '<div class="f-field"><label class="f-label" for="coop-date">Дата события</label><input class="f-input" id="coop-date" placeholder="ДД.ММ.ГГГГ или диапазон"></div>' +
        '<div class="f-field"><label class="f-label" for="coop-format">Формат</label><select class="f-select" id="coop-format"><option>Концерт</option><option>Фестиваль</option><option>Корпоратив</option><option>Онлайн</option><option>Другое</option></select></div>' +
        '<div class="f-field full"><label class="f-label" for="coop-contact">Контакт для ответа * (телефон или e-mail)</label><input class="f-input" id="coop-contact"></div>' +
        '<div class="f-field full"><label class="f-label" for="coop-text">Опишите предложение</label><textarea class="f-textarea" id="coop-text" placeholder="Площадка, условия, тайминг, бюджет — чем подробнее, тем быстрее ответ."></textarea></div>' +
        '<div class="f-field full"><label class="f-label" for="coop-file">Ссылка на файл или презентацию</label><input class="f-input" id="coop-file" placeholder="https://… (если нужно приложить материалы)"></div>' +
        '<div class="f-field full"><label class="f-check"><input type="checkbox" id="coop-consent" checked><span>Соглашаюсь на обработку персональных данных для связи по этому запросу.</span></label></div>' +
        '<div class="hp-field"><input id="coop-website" tabindex="-1" autocomplete="off"></div>' +
        '</div>',
    });
    const send = $('#coop-send', foot);
    send.addEventListener('click', async () => {
      const v = id => $(id, win.bodyEl).value.trim();
      const err = $('#coop-err', win.bodyEl);
      const name = v('#coop-name'), contact = v('#coop-contact');
      if (!name || !contact) { err.textContent = 'Заполните имя и контакт для ответа.'; err.classList.add('show'); return; }
      if (!$('#coop-consent', win.bodyEl).checked) { err.textContent = 'Нужно согласие на обработку данных.'; err.classList.add('show'); return; }
      send.disabled = true; send.innerHTML = '<span class="spin"></span>';
      try {
        const r = await RR.api('/api/messages', {
          method: 'POST',
          body: {
            type: $('#coop-type', win.bodyEl).value, name, company: v('#coop-company'), city: v('#coop-city'),
            date: v('#coop-date'), format: $('#coop-format', win.bodyEl).value, contact,
            text: v('#coop-text'), fileNote: v('#coop-file'), consent: true, website: v('#coop-website'),
          },
        });
        win.bodyEl.innerHTML = '<div style="text-align:center;padding:26px 10px"><div style="font-size:52px;line-height:1">✓</div>' +
          '<div class="h-sec" style="margin-top:10px">Заявка отправлена</div>' +
          '<p class="lead" style="max-width:480px;margin:0 auto">' + esc(r.message || 'Мы ответим на указанный контакт.') + '</p></div>';
        foot.innerHTML = '<button class="btn primary" id="coop-done">Готово</button>';
        $('#coop-done', foot).addEventListener('click', () => win.closeAll());
      } catch (e) {
        err.textContent = e.message || 'Не удалось отправить. Попробуйте ещё раз.';
        err.classList.add('show');
        send.disabled = false; send.textContent = 'Отправить заявку';
      }
    });
    return win;
  }

  /* ================= ПРЕССА / EPK ================= */
  function openPress() {
    const st = S();
    const set = st.settings;
    const links = (set.pressLinks || []).filter(x => x.url);
    const body =
      '<p class="lead">' + esc((set.texts || {}).pressLead || 'Материалы для прессы и организаторов: фото, логотип, райдер и описание артиста. Файлы ниже — официальные, для публикаций и программ.') + '</p>' +
      (links.length
        ? '<div class="h-sec">Файлы</div>' + links.map(x => '<a class="contact-row" href="' + esc(x.url) + '" target="_blank" rel="noopener"><span><b>' + esc(x.title || 'Материал') + '</b></span><span class="social-go">Открыть →</span></a>').join('')
        : '<div class="empty"><p class="empty-title">Материалы скоро</p><p>Пресс-кит появится здесь в ближайшее время.</p></div>') +
      '<div class="h-sec">Запросить материалы</div>' +
      (set.contacts?.pressEmail ? '<a class="contact-row" href="mailto:' + esc(set.contacts.pressEmail) + '"><span><b>Пресс-контакт</b><div class="muted small">' + esc(set.contacts.pressEmail) + '</div></span><span class="social-go">→</span></a>' : '') +
      '<button class="btn primary" data-goto="cooperation" data-param="pressa">Форма для прессы</button>';
    const win = RR.Modal.open({ id: 'press', seg: 'press', tier: 'medium', title: 'Пресса и организаторам', content: body });
    wireGotoIn(win);
  }

  /* ================= ПОДПИСКА ================= */
  function openSubscribe() {
    const st = S();
    const foot = document.createElement('div');
    foot.innerHTML = '<button class="btn primary" id="sub-send">Подписаться</button>';
    const win = RR.Modal.open({
      id: 'subscribe', seg: 'subscribe', tier: 'compact', title: 'Подписка на даты', footer: foot,
      content:
        '<div class="f-error" id="sub-err"></div>' +
        '<p class="lead" style="margin-top:0">' + esc(((st && st.settings.texts) || {}).subscribeLead || 'Сообщим, когда появятся новые концерты и стартует продажа билетов.') + '</p>' +
        '<div class="f-grid" style="grid-template-columns:1fr">' +
        '<div class="f-field"><label class="f-label" for="sub-contact">Телефон или e-mail *</label><input class="f-input" id="sub-contact" placeholder="+7 ___ ___-__-__ или you@mail.ru"></div>' +
        '<div class="f-field"><label class="f-label" for="sub-city">Ваш город (необязательно)</label><input class="f-input" id="sub-city" placeholder="Чтобы писать только о вашем городе"></div>' +
        '<div class="f-field"><label class="f-label">Что интересует</label><select class="f-select" id="sub-kind"><option value="concerts">Концерты и билеты</option><option value="all">Концерты и новости</option></select></div>' +
        '<div class="hp-field"><input id="sub-website" tabindex="-1" autocomplete="off"></div>' +
        '</div>',
    });
    $('#sub-send', foot).addEventListener('click', async () => {
      const contact = $('#sub-contact', win.bodyEl).value.trim();
      const err = $('#sub-err', win.bodyEl);
      if (contact.length < 3) { err.textContent = 'Укажите телефон или e-mail.'; err.classList.add('show'); return; }
      const btn = $('#sub-send', foot);
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
      try {
        const r = await RR.api('/api/subscribe', {
          method: 'POST',
          body: { contact, city: $('#sub-city', win.bodyEl).value.trim(), kind: $('#sub-kind', win.bodyEl).value, website: $('#sub-website', win.bodyEl).value },
        });
        win.bodyEl.innerHTML = '<div style="text-align:center;padding:14px 4px"><div style="font-size:46px;line-height:1">✓</div>' +
          '<p class="lead" style="margin-top:12px">' + esc(r.message || 'Подписка оформлена.') + '</p></div>';
        foot.innerHTML = '<button class="btn primary" id="sub-done">Готово</button>';
        $('#sub-done', foot).addEventListener('click', () => win.close());
      } catch (e) {
        err.textContent = e.message || 'Не удалось подписаться.'; err.classList.add('show');
        btn.disabled = false; btn.textContent = 'Подписаться';
      }
    });
  }

  /* ================= FAQ / ПОМОЩЬ / МЕРЧ ================= */
  function faqHTML(items) {
    return items.map(([q, a]) =>
      '<div class="faq-item"><button class="faq-q">' + esc(q) + '<span class="fx">+</span></button><div class="faq-a">' + a + '</div></div>').join('');
  }
  function wireFaq(win) {
    $$('.faq-q', win.bodyEl).forEach(btn => btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      const was = item.classList.contains('open');
      $$('.faq-item.open', win.bodyEl).forEach(x => x.classList.remove('open'));
      if (!was) item.classList.add('open');
    }));
  }
  function openFaq() {
    const stF = S();
    const customFaq = (((stF && stF.settings.texts) || {}).faq || '').split(/\n+/).map(l => l.split('|').map(x => x.trim())).filter(x => x.length >= 2 && x[0] && x[1]);
    const items = customFaq.length ? customFaq.map(([q, a]) => [q, esc(a)]) : [
      ['Как купить билет?', 'Откройте «Концерты», выберите город и мероприятие, затем «Купить билет» — откроется официальная страница продаж, либо оформите заявку кнопкой «Купить здесь» и завершите оплату у оператора.'],
      ['Этот сайт принимает оплату?', 'Нет. Сайт артиста не принимает платежи и не продаёт билеты сам — оплата проходит у официального билетного оператора. Мы только помогаем перейти к нужному мероприятию.'],
      ['Как вернуть или обменять билет?', 'Возврат и обмен выполняет билетный оператор по своим правилам и правилам площадки. Сохраняйте чек и номер заказа — они понадобятся для обращения.'],
      ['Что значит статус «Скоро»?', 'Дата объявлена, но продажа ещё не открыта. Отметьте город подпиской — напишем о старте продаж.'],
      ['Что значит «Sold out»?', 'Билеты закончились у оператора. Иногда появляются дополнительные места — следите за обновлениями на странице концерта.'],
      ['Есть ли возрастные ограничения?', 'Указываются в карточке каждого концерта (поле «Возраст»). Для мероприятий 18+ может потребоваться документ.'],
      ['Не могу найти свой город', 'Гастрольный график дополняется. Подпишитесь на даты — когда город появится в расписании, вы узнаете первым.'],
    ];
    const win = RR.Modal.open({ id: 'faq', seg: 'faq', tier: 'medium', title: 'Вопросы о билетах', content: faqHTML(items) });
    wireFaq(win);
  }
  function openHelp() {
    const st = S();
    const c = st.settings.contacts || {};
    const body =
      '<p class="lead">' + esc((st.settings.texts || {}).helpLead || 'Поможем разобраться с покупкой. Учтите: оплата, возврат и электронные билеты находятся у билетного оператора выбранного концерта — для вопросов по заказу нужен его номер заказа.') + '</p>' +
      '<div class="h-sec">Пошагово</div>' +
      '<p class="lead">1. Откройте «Концерты» и выберите мероприятие.<br>2. Нажмите «Купить билет» (страница оператора) или «Купить здесь» (заявка на сайте).<br>3. Завершите оплату у оператора и сохранитеconfirmation — электронный билет придёт от оператора.</p>' +
      '<div class="h-sec">Связаться</div>' +
      (c.supportEmail || c.supportPhone
        ? [(c.supportEmail ? '<a class="contact-row" href="mailto:' + esc(c.supportEmail) + '"><span><b>Поддержка покупателей</b><div class="muted small">' + esc(c.supportEmail) + '</div></span><span class="social-go">→</span></a>' : ''),
           (c.supportPhone ? '<a class="contact-row" href="tel:' + esc(c.supportPhone.replace(/[^+\d]/g, '')) + '"><span><b>Телефон поддержки</b><div class="muted small">' + esc(c.supportPhone) + '</div></span><span class="social-go">→</span></a>' : '')].join('')
        : '<p class="lead">Напишите через форму сотрудничества (тема — билеты) или в официальные соцсети.</p>') +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">' +
      '<button class="btn primary" data-goto="cooperation">Написать нам</button>' +
      '<button class="btn ghost" data-goto="faq">Частые вопросы</button></div>';
    const win = RR.Modal.open({ id: 'help', seg: 'help', tier: 'medium', title: 'Помощь покупателям', content: body });
    wireGotoIn(win);
  }
  function openMerch() {
    const st = S();
    const url = st.settings.merchUrl;
    const body = url
      ? '<div class="empty"><p class="empty-title">Мерч</p><p>' + esc((st.settings.texts || {}).merchText || 'Официальный мерч артиста — на отдельной площадке.') + '</p><a class="btn primary" href="' + esc(url) + '" target="_blank" rel="noopener">Перейти в магазин</a></div>'
      : '<div class="empty"><p class="empty-title">Мерч скоро</p><p>' + esc((st.settings.texts || {}).merchText || 'Официальный мерч появится здесь. Подпишитесь на новости, чтобы не пропустить запуск.') + '</p><button class="btn primary" data-goto="subscribe">Подписаться</button></div>';
    const win = RR.Modal.open({ id: 'merch', seg: 'merch', tier: 'medium', title: 'Мерч', content: body });
    wireGotoIn(win);
  }

  /* ================= маршруты ================= */
  RR.Route['concerts'] = (param, seg, opts) => openConcerts(param, seg, opts && opts.fromClick);
  RR.Route['concert'] = (param, seg, opts) => openConcert(param, seg, opts && opts.fromClick);
  RR.Route['buy'] = param => {
    const st = S();
    const c = ((st && st.concerts) || []).find(x => x.id === param);
    if (c) openBuy(c);
  };
  RR.Route['music'] = () => openMusic();
  RR.Route['release'] = (param, seg, opts) => openRelease(param, seg, opts && opts.fromClick);
  RR.Route['videos'] = () => openVideos();
  RR.Route['video'] = param => openVideo(param);
  RR.Route['gallery'] = (param, seg, opts) => openGallery(param, seg, opts && opts.fromClick);
  RR.Route['photo'] = param => openLightbox(parseInt(param || '0', 10) || 0);
  RR.Route['about'] = () => openAbout();
  RR.Route['news'] = (param, seg, opts) => param ? openNewsDetail(param, seg, opts && opts.fromClick) : openNewsList();
  RR.Route['socials'] = () => openSocials();
  RR.Route['contacts'] = () => openContacts();
  RR.Route['cooperation'] = (param, seg, opts) => openCooperation(param, seg, opts && opts.fromClick);
  RR.Route['press'] = () => openPress();
  RR.Route['subscribe'] = () => openSubscribe();
  RR.Route['faq'] = () => openFaq();
  RR.Route['help'] = () => openHelp();
  RR.Route['merch'] = () => openMerch();

  RR.openConcert = openConcert;
  RR.openNewsDetail = openNewsDetail;
})();
