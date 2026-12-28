#!/usr/bin/env node
/* ЛОВЧИЙ (LOVCHII) — официальный сайт артиста.
   Node stdlib only: статика проекта + API + админка (роли), БЕЗ внешних зависимостей.
   Запуск: node server.js   (порт 8903, или PORT env)
   Данные: data/state.json (создаётся при первом запуске из сида ниже).
*/
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..'); // handler лежит в api/_lib/, корень проекта — двумя уровнями выше
const IS_VERCEL = !!process.env.VERCEL;
const DATA_DIR = IS_VERCEL ? '/tmp/lovchii-data' : path.join(ROOT, 'data');
const STATE_PATH = path.join(DATA_DIR, 'state.json');
const UPLOAD_DIR = IS_VERCEL ? '/tmp/lovchii-uploads' : path.join(ROOT, 'assets', 'uploads');
const PORT = process.env.PORT ? Number(process.env.PORT) : 8903;

/* ---------------- seed ---------------- */
function seedState() {
  const mkUser = (id, email, pass, role, name) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(pass, salt, 64).toString('hex');
    return { id, email, name, role, salt, hash, createdAt: nowISO() };
  };
  return {
    // Единственный готовый аккаунт — владелец. Стабильный ID: подписанный токен входа
    // остаётся валиден между cold start serverless-инстансов (Vercel).
    users: [
      mkUser('u-owner', 'owner@lovchii.ru', process.env.LV_OWNER_PASS || 'owner2026', 'owner', 'Владелец'),
    ],
    settings: {
      artistName: 'ЛОВЧИЙ',
      artistLatin: 'LOVCHII',
      tagline: 'Рэп. Сцена. Живой звук.',
      heroPhoto: '/assets/img/spb-vest.jpg',
      aboutText: 'ЛОВЧИЙ — рэп-артист из андерграунда.\n\nОфициальные площадки: Instagram и ВКонтакте — ссылки ниже. Свежий релиз «YAMAGUCHII» уже доступен на сайте в разделе «Музыка».\n\nПо вопросам концертов, фестивалей и сотрудничества — форма «Сотрудничество».',
      socials: {
        instagram: 'https://www.instagram.com/ilovchii/',
        vk: 'https://vk.ru/zzkent',
        telegram: '', youtube: '', tiktok: '',
      },
      platforms: { yandex: '', vkMusic: '', apple: '', spotify: '', youtubeMusic: '' },
      contacts: {
        bookingEmail: '', bookingPhone: '', pressEmail: '', supportEmail: '', supportPhone: '',
      },
      merchUrl: '',
      texts: { socialsNote: '', pressLead: '', subscribeLead: '', helpLead: '', merchText: '', faq: '' },
      pressLinks: [], // {title,url}
      ticketOperatorName: 'билетного оператора',
    },
    concerts: [],
    releases: [
      {
        id: 'rel-yamaguchii', title: 'YAMAGUCHII', type: 'single', isNew: true, date: '',
        coverUrl: '/assets/img/yamaguchi-cover.jpg',
        desc: 'Свежий релиз. Слушайте прямо здесь — или переходите на официальные площадки.',
        platforms: {},
        tracks: [{ title: 'YAMAGUCHII', audioUrl: '/assets/audio/yamaguchii.m4a', duration: '3:04' }],
      },
      {
        id: 'rel-iskatel', title: 'Искатель', type: 'single', isNew: false, date: '',
        coverUrl: '/assets/img/desert.jpg', desc: '',
        platforms: {},
        tracks: [{ title: 'Искатель', audioUrl: '/assets/audio/iskatel.m4a', duration: '2:57' }],
      },
      {
        id: 'rel-zarifmuy', title: 'Зарифмуй', type: 'single', isNew: false, date: '', feat: 'Niggitos',
        coverUrl: '/assets/img/stage2.jpg', desc: 'Совместная работа Lovchii × Niggitos.',
        platforms: {},
        tracks: [{ title: 'Зарифмуй', audioUrl: '/assets/audio/zarifmuy.m4a', duration: '3:50' }],
      },
    ],
    videos: [],
    gallery: [
      { id: 'gal-0', url: '/assets/img/spb-vest.jpg', caption: 'Набережная Невы. Васильевский остров', category: 'Портреты', date: '' },
      { id: 'gal-1', url: '/assets/img/spb-jacket.jpg', caption: '«Припарковался» — дом Зингера, 23 сентября 2025', category: 'Портреты', date: '2025-09-23' },
      { id: 'gal-2', url: '/assets/img/stage2.jpg', caption: 'Февраль 2024', category: 'Жизнь', date: '2024-02-25' },
      { id: 'gal-3', url: '/assets/img/amphi.jpg', caption: 'Salaam — Конаклы, Анталья. 25 октября 2022', category: 'Жизнь', date: '2022-10-25' },
      { id: 'gal-4', url: '/assets/img/pinkcar.jpg', caption: '«Копьё совсем розовый» — 20 октября 2022', category: 'Жизнь', date: '2022-10-20' },
      { id: 'gal-5', url: '/assets/img/pool.jpg', caption: '«Подсушиться что-ли» — Шарм-эль-Шейх, 8 февраля 2022', category: 'Жизнь', date: '2022-02-08' },
      { id: 'gal-6', url: '/assets/img/desert.jpg', caption: '«Это не мистер Кредо…» — Safari Sharm, 10 января 2022', category: 'Жизнь', date: '2022-01-10' },
    ],
    news: [
      {
        id: 'news-yamaguchii', tag: 'Релиз', date: '', title: 'YAMAGUCHII — новый трек',
        lead: 'Свежий релиз ЛОВЧЕГО уже на всех площадках — и прямо здесь, на сайте.',
        body: 'Слушайте «YAMAGUCHII» в разделе «Музыка»: плеер на сайте или переход на официальные площадки.\n\nЭто первый звук который вы слышите на официальном сайте артиста — включайте и делитесь.',
        imageUrl: '/assets/img/yamaguchi-cover.jpg',
      },
    ],
    messages: [],       // заявки сотрудничества / формы
    subscribers: [],    // подписки на концерты/новости
    ticketRequests: [], // заявки перед переходом к оператору
    audit: [],
  };
}

/* ---------------- utils ---------------- */
function uid() { return crypto.randomBytes(8).toString('hex'); }
function nowISO() { return new Date().toISOString(); }
function randInt(max) { return crypto.randomInt(max); }
function token() { return crypto.randomBytes(24).toString('hex'); }

for (const d of [DATA_DIR, UPLOAD_DIR]) { try { fs.mkdirSync(d, { recursive: true }); } catch (e) { /* read-only ФС на serverless */ } }

let saveTimer = null;
let state;
if (fs.existsSync(STATE_PATH)) {
  try { state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')); }
  catch { state = seedState(); save(); }
} else { state = seedState(); save(); }
// мягкая миграция: дополнить отсутствующие поля сида, не трогая данные
function migrateState() {
  const s = seedState();
  for (const k of Object.keys(s)) if (!(k in state)) state[k] = s[k];
  for (const k of Object.keys(s.settings)) if (!(k in state.settings)) state.settings[k] = s.settings[k];
  if (!Array.isArray(state.users) || !state.users.length) state.users = s.users;
  // только владелец: старые готовые аккаунты больше не нужны
  state.users = state.users.filter(u => !['admin@lovchii.ru', 'manager@lovchii.ru', 'editor@lovchii.ru'].includes(String(u.email || '').toLowerCase()));
}
migrateState();

/* ---------------- постоянное хранение в Redis (Vercel KV / Upstash) ----------------
   Если заданы KV_REST_API_URL+TOKEN (или UPSTASH_*), состояние хранится в Redis:
   релизы/новости/видео/настройки, добавленные в кабинете, видны всем посетителям
   и не теряются между serverless-инстансами. Без переменных — прежний режим (файл /tmp). */
const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const REDIS_KEY = process.env.LOVCHII_REDIS_KEY || process.env.STATE_REDIS_KEY || 'lovchii:state:v1'; // для второго сайта на этой же базе задать свой ключ, напр. site2:state:v1
const redisOn = !!(REDIS_URL && REDIS_TOKEN);
let redisLoaded = false;
let redisInitPromise = null;
async function redisCmd(args) {
  const res = await fetch(REDIS_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + REDIS_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('redis ' + res.status + ': ' + (j.error || ''));
  return j.result;
}
function ensureRedisLoaded() {
  if (!redisOn) return Promise.resolve(false);
  if (!redisInitPromise) {
    redisInitPromise = (async () => {
      try {
        const raw = await redisCmd(['GET', REDIS_KEY]);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.settings && Array.isArray(parsed.users)) { state = parsed; migrateState(); }
        }
        redisLoaded = true;
        if (!raw) await redisCmd(['SET', REDIS_KEY, JSON.stringify(state)]);
        return true;
      } catch (e) {
        console.error('redis load failed', e);
        redisInitPromise = null;
        return false;
      }
    })();
  }
  return redisInitPromise;
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const tmp = STATE_PATH + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
      fs.renameSync(tmp, STATE_PATH);
    } catch (e) { /* /tmp недоступен — состояние живёт в памяти (как на Vercel без БД) */ }
    if (redisOn && redisLoaded) {
      redisCmd(['SET', REDIS_KEY, JSON.stringify(state)]).catch(e => console.error('redis save failed', e));
    }
  }, 30);
}
function audit(user, action, details) {
  state.audit.unshift({ id: uid(), user: user ? (user.email + ' (' + user.role + ')') : 'guest', action, details: String(details || '').slice(0, 300), at: nowISO() });
  state.audit = state.audit.slice(0, 500);
}
function publicUser(u) { return u ? { id: u.id, email: u.email, name: u.name, role: u.role } : null; }
function verifyPass(user, pass) {
  if (!user || typeof pass !== 'string') return false;
  const h = crypto.scryptSync(pass, user.salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(h), Buffer.from(user.hash));
}

/* ---------------- sessions (cookie + bearer) ---------------- */
/* Подписанный токен (stateless): работает и на serverless (Vercel), где in-memory Map теряется при cold start. */
const AUTH_SECRET = process.env.LV_AUTH_SECRET || process.env.AUTH_SECRET || 'lovchii-change-me-in-production';
function makeToken(userId) {
  const payload = Buffer.from(String(userId)).toString('base64url') + '.' + (Date.now() + 30 * 24 * 3600 * 1000);
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('hex');
  return payload + '.' + sig;
}
function verifyToken(tok) {
  if (!tok || typeof tok !== 'string') return null;
  const parts = tok.split('.');
  if (parts.length !== 3) return null;
  const payload = parts[0] + '.' + parts[1];
  const exp = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('hex');
  const sig = Buffer.from(parts[2]), expBuf = Buffer.from(exp);
  if (sig.length !== expBuf.length || !crypto.timingSafeEqual(sig, expBuf)) return null;
  if (Number(parts[1]) < Date.now()) return null;
  try { return Buffer.from(parts[0], 'base64url').toString('utf8'); } catch (e) { return null; }
}
function getSession(req) {
  let tok = '';
  const cookies = (req.headers.cookie || '').split(';').map(s2 => s2.trim());
  for (const c of cookies) if (c.startsWith('lv_session=')) tok = c.slice('lv_session='.length);
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) tok = auth.slice(7);
  const userId = verifyToken(tok);
  if (!userId) return null;
  return state.users.find(u => u.id === userId) || null;
}
function setSession(res, user) {
  const t = makeToken(user.id);
  res.setHeader('Set-Cookie', `lv_session=${t}; Path=/; Max-Age=${30 * 24 * 3600}; HttpOnly; SameSite=Lax`);
  return t;
}
function dropSession(req, res) {
  res.setHeader('Set-Cookie', 'lv_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
}

/* ---------------- http helpers ---------------- */
function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req, limit = 2_000_000) {
  if (req._presetBody !== undefined) return Promise.resolve(req._presetBody); // Vercel уже распарсил JSON
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { resolve({}); }
    });
    req.on('error', reject);
  });
}
const ipHits = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const arr = (ipHits.get(key) || []).filter(t => now - t < windowMs);
  arr.push(now); ipHits.set(key, arr);
  return arr.length <= max;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function cleanStr(v, max = 5000) { return String(v ?? '').trim().slice(0, max); }
function cleanArr(v) { return Array.isArray(v) ? v : []; }

/* роли: owner > admin > manager/editor (по направлениям) */
const PERMS = {
  owner:   ['concerts', 'content', 'inbox', 'settings', 'users', 'media'],
  admin:   ['concerts', 'content', 'inbox', 'settings', 'media'],
  manager: ['concerts', 'inbox', 'media'],
  editor:  ['content', 'media'],
};
function can(user, perm) { return !!user && (PERMS[user.role] || []).includes(perm); }

/* ---------------- публичные данные ---------------- */
function publicSite() {
  const st = state.settings;
  return {
    settings: {
      artistName: st.artistName, artistLatin: st.artistLatin, tagline: st.tagline,
      heroPhoto: st.heroPhoto || '', aboutText: st.aboutText || '',
      socials: st.socials || {}, platforms: st.platforms || {},
      contacts: st.contacts || {}, merchUrl: st.merchUrl || '', texts: st.texts || {},
      pressLinks: cleanArr(st.pressLinks), ticketOperatorName: st.ticketOperatorName || 'билетного оператора',
    },
    concerts: state.concerts,
    releases: state.releases,
    videos: state.videos,
    gallery: state.gallery,
    news: state.news,
  };
}
function nextConcert() {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const ups = state.concerts.filter(c => ['soon', 'onsale', 'low'].includes(c.status) && c.dateISO && new Date(c.dateISO) >= now)
    .sort((a, b) => new Date(a.dateISO) - new Date(b.dateISO));
  return ups[0] || null;
}

/* ---------------- валидация/санитизация входных сущностей ---------------- */
function sanitizeConcert(c, prev = {}) {
  const statuses = ['soon', 'onsale', 'low', 'soldout', 'done', 'postponed', 'cancelled'];
  return {
    id: prev.id || uid(),
    city: cleanStr(c.city, 120), dateISO: cleanStr(c.dateISO, 40), time: cleanStr(c.time, 40),
    venue: cleanStr(c.venue, 200), address: cleanStr(c.address, 300),
    posterUrl: cleanStr(c.posterUrl, 600), desc: cleanStr(c.desc, 5000),
    ageLimit: cleanStr(c.ageLimit, 20), rules: cleanStr(c.rules, 3000),
    mapUrl: cleanStr(c.mapUrl, 600), ticketUrl: cleanStr(c.ticketUrl, 600),
    feePercent: Number(c.feePercent) || 0,
    status: statuses.includes(c.status) ? c.status : (prev.status || 'soon'),
    categories: cleanArr(c.categories).map((x, i) => ({
      id: x.id || uid() + i, name: cleanStr(x.name, 120),
      price: Number(x.price) || 0, desc: cleanStr(x.desc, 300),
    })).filter(x => x.name),
    createdAt: prev.createdAt || nowISO(), updatedAt: nowISO(),
  };
}
function sanitizeRelease(r, prev = {}) {
  return {
    id: prev.id || uid(), title: cleanStr(r.title, 300), type: cleanStr(r.type, 40) || 'single',
    isNew: !!r.isNew, date: cleanStr(r.date, 40), feat: cleanStr(r.feat, 120),
    coverUrl: cleanStr(r.coverUrl, 600), desc: cleanStr(r.desc, 5000),
    platforms: (r.platforms && typeof r.platforms === 'object') ? r.platforms : {},
    tracks: cleanArr(r.tracks).map(t => ({
      title: cleanStr(t.title, 300), audioUrl: cleanStr(t.audioUrl, 600), duration: cleanStr(t.duration, 40),
    })).filter(t => t.title || t.audioUrl),
    createdAt: prev.createdAt || nowISO(), updatedAt: nowISO(),
  };
}
function sanitizeNews(n, prev = {}) {
  return {
    id: prev.id || uid(), tag: cleanStr(n.tag, 80), date: cleanStr(n.date, 40),
    title: cleanStr(n.title, 300), lead: cleanStr(n.lead, 600),
    body: cleanStr(n.body, 20000), imageUrl: cleanStr(n.imageUrl, 600),
    createdAt: prev.createdAt || nowISO(), updatedAt: nowISO(),
  };
}
function sanitizeVideo(v, prev = {}) {
  return {
    id: prev.id || uid(), title: cleanStr(v.title, 300), kind: cleanStr(v.kind, 60) || 'clip',
    youtubeId: cleanStr(v.youtubeId, 120), fileUrl: cleanStr(v.fileUrl, 600),
    posterUrl: cleanStr(v.posterUrl, 600), date: cleanStr(v.date, 40), desc: cleanStr(v.desc, 2000),
    createdAt: prev.createdAt || nowISO(), updatedAt: nowISO(),
  };
}
function sanitizeGalleryItem(g, prev = {}) {
  return {
    id: prev.id || uid(), url: cleanStr(g.url, 800), caption: cleanStr(g.caption, 500),
    category: cleanStr(g.category, 80) || 'Жизнь', date: cleanStr(g.date, 40),
    createdAt: prev.createdAt || nowISO(),
  };
}

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const method = req.method;
  const p = url.pathname;

  // --- публичные формы (POST, нужен заголовок приложения) ---
  if (method === 'POST' && ['/api/subscribe', '/api/messages', '/api/ticket-requests'].includes(p)) {
    if (req.headers['x-lv-app'] !== '1') return sendJSON(res, 403, { error: 'forbidden' });
    const body = await readBody(req, 200_000);
    if (body.website) return sendJSON(res, 200, { ok: true }); // honeypot
    if (p === '/api/subscribe') {
      const contact = cleanStr(body.contact, 200);
      if (!contact || contact.length < 3) return sendJSON(res, 400, { error: 'Укажите телефон или e-mail.' });
      if (state.subscribers.some(s => s.contact.toLowerCase() === contact.toLowerCase()))
        return sendJSON(res, 200, { ok: true, already: true, message: 'Вы уже подписаны — новые даты не пропустите.' });
      state.subscribers.unshift({ id: uid(), contact, city: cleanStr(body.city, 120), kind: cleanStr(body.kind, 60) || 'concerts', createdAt: nowISO() });
      save(); return sendJSON(res, 201, { ok: true, message: 'Подписка оформлена. Как только появятся новые даты — сообщим.' });
    }
    if (p === '/api/messages') {
      const name = cleanStr(body.name, 150), contact = cleanStr(body.contact, 250);
      if (!name || !contact) return sendJSON(res, 400, { error: 'Заполните имя и контакт для связи.' });
      if (body.consent !== true) return sendJSON(res, 400, { error: 'Нужно согласие на обработку данных.' });
      state.messages.unshift({
        id: uid(), type: cleanStr(body.type, 80) || 'general', name, company: cleanStr(body.company, 200),
        city: cleanStr(body.city, 120), date: cleanStr(body.date, 80), format: cleanStr(body.format, 120),
        contact, text: cleanStr(body.text, 5000), fileNote: cleanStr(body.fileNote, 300),
        status: 'new', createdAt: nowISO(),
      });
      save(); return sendJSON(res, 201, { ok: true, message: 'Заявка отправлена. Мы ответим на указанный контакт.' });
    }
    // ticket-requests
    const concert = state.concerts.find(c => c.id === body.concertId);
    if (!concert) return sendJSON(res, 404, { error: 'Мероприятие не найдено.' });
    const cat = (concert.categories || []).find(x => x.id === body.categoryId) || (concert.categories || [])[0];
    const qty = Math.min(10, Math.max(1, Number(body.qty) || 1));
    const name = cleanStr(body.name, 150), contact = cleanStr(body.contact, 250);
    if (!name || !contact) return sendJSON(res, 400, { error: 'Заполните имя и контакт.' });
    if (body.consent !== true) return sendJSON(res, 400, { error: 'Нужно согласие на обработку данных.' });
    const price = cat ? Number(cat.price) || 0 : 0;
    const fee = concert.feePercent ? Math.round(price * qty * concert.feePercent / 100 * 100) / 100 : 0;
    const rec = {
      id: uid(), concertId: concert.id, city: concert.city, dateISO: concert.dateISO,
      categoryId: cat ? cat.id : '', categoryName: cat ? cat.name : '', qty, price,
      fee, total: Math.round((price * qty + fee) * 100) / 100,
      name, contact, status: 'new', createdAt: nowISO(),
    };
    state.ticketRequests.unshift(rec);
    save();
    return sendJSON(res, 201, { ok: true, message: 'Заявка создана. Завершите покупку у билетного оператора — кнопка ниже.', request: rec, operatorUrl: concert.ticketUrl || '' });
  }

  const upMatch = p.match(/^\/api\/uploads\/([\w.\-]+)$/);
  if (method === 'GET' && upMatch) {
    const fp = path.join(UPLOAD_DIR, path.basename(upMatch[1]));
    fs.stat(fp, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); return res.end('not found'); }
      const ext = path.extname(fp).toLowerCase();
      const type = MIME[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' });
      fs.createReadStream(fp).pipe(res);
    });
    return;
  }

  if (method === 'GET' && p === '/api/site') {
    return sendJSON(res, 200, { ...publicSite(), nextConcert: nextConcert() });
  }

  // --- auth ---
  if (method === 'POST' && p === '/api/auth/login') {
    if (req.headers['x-lv-app'] !== '1') return sendJSON(res, 403, { error: 'forbidden' });
    if (!rateLimit('login:' + (req.socket.remoteAddress || ''), 8, 5 * 60 * 1000))
      return sendJSON(res, 429, { error: 'Слишком много попыток. Попробуйте через несколько минут.' });
    const body = await readBody(req, 50_000);
    const user = state.users.find(u => u.email.toLowerCase() === cleanStr(body.email, 200).toLowerCase());
    if (!user || !verifyPass(user, body.password)) return sendJSON(res, 401, { error: 'Неверный логин или пароль.' });
    const t = setSession(res, user);
    audit(user, 'login', '');
    return sendJSON(res, 200, { ok: true, user: publicUser(user), token: t });
  }
  if (method === 'POST' && p === '/api/auth/logout') {
    dropSession(req, res);
    return sendJSON(res, 200, { ok: true });
  }
  if (method === 'GET' && p === '/api/auth/me') {
    const u = getSession(req);
    return sendJSON(res, 200, { user: publicUser(u) });
  }

  // --- admin ---
  if (p.startsWith('/api/admin/')) {
    // колбэк о завершении загрузки от Vercel Blob приходит без нашей сессии —
    // подлинность проверяет handleUpload по подписи x-vercel-signature
    const isBlobCallback = p === '/api/admin/blob-token' && !!req.headers['x-vercel-signature'];
    const user = isBlobCallback ? null : getSession(req);
    if (!user && !isBlobCallback) return sendJSON(res, 401, { error: 'Требуется вход.' });
    if (method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE') {
      // blob-token запрашивает SDK из браузера без нашего заголовка — там авторизация по cookie-сессии выше
      if (req.headers['x-lv-app'] !== '1' && p !== '/api/admin/blob-token') return sendJSON(res, 403, { error: 'forbidden' });
    }
    const sub = p.slice('/api/admin/'.length);

    // прямая загрузка файлов из браузера в Vercel Blob (обход лимита ~4,5 МБ у serverless)
    if (method === 'GET' && sub === 'blob-status') {
      return sendJSON(res, 200, { enabled: !!process.env.BLOB_READ_WRITE_TOKEN });
    }
    if (method === 'POST' && sub === 'blob-token') {
      const body = await readBody(req, 200_000);
      // токен выдаём только авторизованным; колбэк upload-completed проверяем по подписи внутри handleUpload
      if (body.type === 'blob.generate-client-token' && !can(user, 'media')) return sendJSON(res, 403, { error: 'Нет доступа.' });
      if (!process.env.BLOB_READ_WRITE_TOKEN) return sendJSON(res, 501, { error: 'Blob не подключён: создайте Blob store в Vercel (Storage → Blob) и подключите к проекту.' });
      let handleUpload;
      try { ({ handleUpload } = require('@vercel/blob/client')); }
      catch (e) { return sendJSON(res, 501, { error: 'Пакет @vercel/blob не установлен (нужен npm install).' }); }
      try {
        const result = await handleUpload({
          body,
          request: new Request('http://localhost/api/admin/blob-token', { method: 'POST', headers: { 'content-type': 'application/json', 'x-vercel-signature': req.headers['x-vercel-signature'] || '' }, body: JSON.stringify(body || {}) }),
          onBeforeGenerateToken: async pathname => {
            if (!can(user, 'media')) throw new Error('Нет доступа.');
            if (!String(pathname).startsWith('uploads/')) throw new Error('Недопустимый путь файла.');
            return {
              allowedContentTypes: ['image/png', 'image/jpeg', 'image/webp', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm', 'video/mp4', 'video/webm'],
              maximumSizeInBytes: 500 * 1024 * 1024,
              tokenPayload: JSON.stringify({ userId: user.id }),
            };
          },
          onUploadCompleted: async () => { /* файл уже в Blob, ссылка приходит клиенту сразу */ },
        });
        if (result && typeof result.text === 'function' && typeof result.status === 'number') {
          const t = await result.text();
          res.writeHead(result.status, { 'Content-Type': 'application/json' });
          return res.end(t);
        }
        return sendJSON(res, 200, result);
      } catch (e) {
        console.error('blob-token', e);
        return sendJSON(res, 403, { error: (e && e.message) || 'Не удалось подготовить загрузку.' });
      }
    }

    if (method === 'GET' && sub === 'dashboard') {
      return sendJSON(res, 200, {
        counts: {
          concerts: state.concerts.length, releases: state.releases.length, news: state.news.length,
          videos: state.videos.length, gallery: state.gallery.length,
          messagesNew: state.messages.filter(m => m.status === 'new').length,
          subs: state.subscribers.length, ticketNew: state.ticketRequests.filter(x => x.status === 'new').length,
        },
        user: publicUser(user),
      });
    }

    if (method === 'GET' && sub === 'inbox') {
      if (!can(user, 'inbox')) return sendJSON(res, 403, { error: 'Нет доступа.' });
      return sendJSON(res, 200, { messages: state.messages, subscribers: state.subscribers, ticketRequests: state.ticketRequests });
    }
    if (method === 'PATCH' && /^inbox\/(messages|tickets)\/([\w]+)$/.test(sub)) {
      if (!can(user, 'inbox')) return sendJSON(res, 403, { error: 'Нет доступа.' });
      const [, kind, id] = sub.match(/^inbox\/(messages|tickets)\/([\w]+)$/);
      const body = await readBody(req, 50_000);
      const list = kind === 'messages' ? state.messages : state.ticketRequests;
      const rec = list.find(x => x.id === id);
      if (!rec) return sendJSON(res, 404, { error: 'Не найдено.' });
      if (['new', 'inwork', 'done', 'cancelled'].includes(body.status)) rec.status = body.status;
      audit(user, 'inbox.status', kind + '/' + id + ' -> ' + rec.status);
      save(); return sendJSON(res, 200, { ok: true, rec });
    }

    if (method === 'GET' && sub === 'settings') {
      if (!can(user, 'settings')) return sendJSON(res, 403, { error: 'Нет доступа.' });
      return sendJSON(res, 200, { settings: state.settings });
    }
    if (method === 'PUT' && sub === 'settings') {
      if (!can(user, 'settings')) return sendJSON(res, 403, { error: 'Нет доступа.' });
      const body = await readBody(req, 200_000);
      const s = body.settings || {};
      const cur = state.settings;
      cur.artistName = cleanStr(s.artistName, 120) || cur.artistName;
      cur.artistLatin = cleanStr(s.artistLatin, 120) || cur.artistLatin;
      const has = k => Object.prototype.hasOwnProperty.call(s, k);
      if (has('tagline')) cur.tagline = cleanStr(s.tagline, 300);
      if (has('heroPhoto')) cur.heroPhoto = cleanStr(s.heroPhoto, 600);
      if (has('aboutText')) cur.aboutText = cleanStr(s.aboutText, 20000);
      if (s.socials && typeof s.socials === 'object') cur.socials = { instagram: cleanStr(s.socials.instagram ?? cur.socials.instagram, 400), vk: cleanStr(s.socials.vk ?? cur.socials.vk, 400), telegram: cleanStr(s.socials.telegram ?? cur.socials.telegram, 400), youtube: cleanStr(s.socials.youtube ?? cur.socials.youtube, 400), tiktok: cleanStr(s.socials.tiktok ?? cur.socials.tiktok, 400) };
      if (s.platforms && typeof s.platforms === 'object') cur.platforms = { yandex: cleanStr(s.platforms.yandex ?? cur.platforms.yandex, 400), vkMusic: cleanStr(s.platforms.vkMusic ?? cur.platforms.vkMusic, 400), apple: cleanStr(s.platforms.apple ?? cur.platforms.apple, 400), spotify: cleanStr(s.platforms.spotify ?? cur.platforms.spotify, 400), youtubeMusic: cleanStr(s.platforms.youtubeMusic ?? cur.platforms.youtubeMusic, 400) };
      if (s.contacts && typeof s.contacts === 'object') cur.contacts = { bookingEmail: cleanStr(s.contacts.bookingEmail ?? cur.contacts.bookingEmail, 250), bookingPhone: cleanStr(s.contacts.bookingPhone ?? cur.contacts.bookingPhone, 250), pressEmail: cleanStr(s.contacts.pressEmail ?? cur.contacts.pressEmail, 250), supportEmail: cleanStr(s.contacts.supportEmail ?? cur.contacts.supportEmail, 250), supportPhone: cleanStr(s.contacts.supportPhone ?? cur.contacts.supportPhone, 250) };
      if (has('merchUrl')) cur.merchUrl = cleanStr(s.merchUrl, 600);
      if (s.texts && typeof s.texts === 'object') {
        const tx = s.texts, ct = cur.texts || {};
        cur.texts = {
          socialsNote: cleanStr(tx.socialsNote ?? ct.socialsNote ?? '', 2000), pressLead: cleanStr(tx.pressLead ?? ct.pressLead ?? '', 3000),
          subscribeLead: cleanStr(tx.subscribeLead ?? ct.subscribeLead ?? '', 2000), helpLead: cleanStr(tx.helpLead ?? ct.helpLead ?? '', 3000),
          merchText: cleanStr(tx.merchText ?? ct.merchText ?? '', 2000), faq: cleanStr(tx.faq ?? ct.faq ?? '', 20000),
        };
      }
      cur.ticketOperatorName = cleanStr(s.ticketOperatorName, 200) || cur.ticketOperatorName || 'билетного оператора';
      if (Array.isArray(s.pressLinks)) cur.pressLinks = s.pressLinks.map(x => ({ title: cleanStr(x.title, 200), url: cleanStr(x.url, 600) })).filter(x => x.url);
      audit(user, 'settings.update', '');
      save(); return sendJSON(res, 200, { ok: true, settings: cur });
    }

    // загрузка медиа (base64 JSON): картинки / аудио / видео — проверка magic bytes
    if (method === 'POST' && sub === 'upload') {
      if (!can(user, 'media')) return sendJSON(res, 403, { error: 'Нет доступа.' });
      const body = await readBody(req, 95_000_000);
      const m = /^data:([\w.+-]+\/[\w.+-]+);base64,(.+)$/.exec(body.data || '');
      if (!m) return sendJSON(res, 400, { error: 'Нужен файл (картинка, аудио или видео).' });
      const mime = m[1].toLowerCase();
      const buf = Buffer.from(m[2], 'base64');
      if (!buf.length) return sendJSON(res, 400, { error: 'Пустой файл.' });
      const hex = n => buf.subarray(0, n).toString('hex');
      const tag = (o, n) => buf.subarray(o, o + n).toString('latin1');
      let ext = null;
      if (mime === 'image/png' && hex(4) === '89504e47') ext = 'png';
      else if (mime === 'image/jpeg' && hex(2) === 'ffd8') ext = 'jpg';
      else if (mime === 'image/webp' && tag(0, 4) === 'RIFF' && tag(8, 4) === 'WEBP') ext = 'webp';
      else if (mime === 'audio/mpeg' && (tag(0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0))) ext = 'mp3';
      else if ((mime === 'audio/wav' || mime === 'audio/wave' || mime === 'audio/x-wav') && tag(0, 4) === 'RIFF' && tag(8, 4) === 'WAVE') ext = 'wav';
      else if (mime === 'audio/ogg' && tag(0, 4) === 'OggS') ext = 'ogg';
      else if ((mime === 'audio/mp4' || mime === 'audio/x-m4a' || mime === 'audio/m4a') && tag(4, 4) === 'ftyp') ext = 'm4a';
      else if (mime === 'video/mp4' && tag(4, 4) === 'ftyp') ext = 'mp4';
      else if ((mime === 'video/webm' || mime === 'audio/webm') && hex(4) === '1a45dfa3') ext = 'webm';
      if (!ext) return sendJSON(res, 400, { error: 'Файл не похож на картинку, аудио или видео.' });
      const name = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 20) + '.' + ext;
      try { fs.writeFileSync(path.join(UPLOAD_DIR, name), buf); }
      catch (e) { return sendJSON(res, 500, { error: 'Не удалось сохранить файл.' }); }
      audit(user, 'upload', name);
      return sendJSON(res, 201, { ok: true, url: '/assets/uploads/' + name, ext });
    }

    // пользователи (только owner)
    if (sub === 'users' && method === 'GET') {
      if (!can(user, 'users')) return sendJSON(res, 403, { error: 'Нет доступа.' });
      return sendJSON(res, 200, { users: state.users.map(publicUser) });
    }
    if (sub === 'users' && method === 'POST') {
      if (!can(user, 'users')) return sendJSON(res, 403, { error: 'Нет доступа.' });
      const body = await readBody(req, 50_000);
      const email = cleanStr(body.email, 200).toLowerCase(), pass = cleanStr(body.password, 200);
      const role = ['owner', 'admin', 'manager', 'editor'].includes(body.role) ? body.role : 'editor';
      if (!email.includes('@') || pass.length < 6) return sendJSON(res, 400, { error: 'E-mail и пароль (от 6 символов).' });
      if (state.users.some(u => u.email.toLowerCase() === email)) return sendJSON(res, 409, { error: 'Такой пользователь уже есть.' });
      const salt = crypto.randomBytes(16).toString('hex');
      const nu = { id: uid(), email, name: cleanStr(body.name, 150) || email, role, salt, hash: crypto.scryptSync(pass, salt, 64).toString('hex'), createdAt: nowISO() };
      state.users.push(nu); audit(user, 'user.create', email + ' ' + role); save();
      return sendJSON(res, 201, { ok: true, user: publicUser(nu) });
    }
    const um = sub.match(/^users\/([\w]+)$/);
    if (um && method === 'DELETE') {
      if (!can(user, 'users')) return sendJSON(res, 403, { error: 'Нет доступа.' });
      const target = state.users.find(u => u.id === um[1]);
      if (!target) return sendJSON(res, 404, { error: 'Не найдено.' });
      if (target.id === user.id) return sendJSON(res, 400, { error: 'Нельзя удалить себя.' });
      if (target.role === 'owner' && state.users.filter(u => u.role === 'owner').length <= 1)
        return sendJSON(res, 400, { error: 'Должен остаться хотя бы один владелец.' });
      state.users = state.users.filter(u => u.id !== target.id);
      audit(user, 'user.delete', target.email); save();
      return sendJSON(res, 200, { ok: true });
    }

    // CRUD сущностей
    const ENT = {
      concerts: { perm: 'concerts', san: sanitizeConcert },
      releases: { perm: 'content', san: sanitizeRelease },
      news: { perm: 'content', san: sanitizeNews },
      videos: { perm: 'content', san: sanitizeVideo },
      gallery: { perm: 'content', san: sanitizeGalleryItem },
    };
    const entMatch = sub.match(/^(concerts|releases|news|videos|gallery)(?:\/([\w]+))?$/);
    if (entMatch) {
      const [, kind, id] = entMatch;
      const cfg = ENT[kind];
      if (!can(user, cfg.perm)) return sendJSON(res, 403, { error: 'Нет доступа.' });
      const list = state[kind];
      if (method === 'GET' && !id) return sendJSON(res, 200, { items: list });
      if (method === 'POST' && !id) {
        const body = await readBody(req, 500_000);
        const item = cfg.san(body.item || body);
        list.unshift(item); audit(user, kind + '.create', item.title || item.city || item.caption || item.id);
        save(); return sendJSON(res, 201, { ok: true, item });
      }
      const idx = list.findIndex(x => x.id === id);
      if (idx < 0) return sendJSON(res, 404, { error: 'Не найдено.' });
      if (method === 'PATCH') {
        const body = await readBody(req, 500_000);
        list[idx] = cfg.san(body.item || body, list[idx]);
        audit(user, kind + '.update', id); save();
        return sendJSON(res, 200, { ok: true, item: list[idx] });
      }
      if (method === 'DELETE') {
        list.splice(idx, 1); audit(user, kind + '.delete', id); save();
        return sendJSON(res, 200, { ok: true });
      }
    }
    return sendJSON(res, 404, { error: 'admin route not found' });
  }

  return sendJSON(res, 404, { error: 'not found' });
}

/* ---------------- статика (с Range для аудио) ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.webm': 'video/webm',
};
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const filePath = path.normalize(path.join(ROOT, rel));
  if (!filePath.startsWith(ROOT) || rel.startsWith('/data') || rel === '/server.js') {
    res.writeHead(404); return res.end('not found');
  }
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('not found'); }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const range = req.headers.range;
    if (range && (ext === '.m4a' || ext === '.mp3' || ext === '.wav' || ext === '.ogg' || ext === '.mp4')) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(parseInt(m[2], 10), st.size - 1) : st.size - 1;
        res.writeHead(206, {
          'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`,
          'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1,
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': (ext === '.html' || ext === '.js' || ext === '.css') ? 'no-cache' : 'public, max-age=86400' });
    fs.createReadStream(filePath).pipe(res);
  });
}

/* ---------------- server / serverless handler ---------------- */
async function handleRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) { await ensureRedisLoaded(); await api(req, res, url); }
    else serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJSON(res, 500, { error: 'server error' });
  }
}
const server = http.createServer(handleRequest);
if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LOVCHII: http://localhost:${PORT}  (owner owner@lovchii.ru / ${process.env.LV_OWNER_PASS || 'owner2026'})`);
  });
}
module.exports = handleRequest;
module.exports.handleRequest = handleRequest;
module.exports.server = server;
