/* Vercel serverless entry (единственная функция).
   vercel.json rewrite: /api/:path* -> /api/index.js?path=:path*
   Здесь восстанавливаем оригинальный путь и тело (Vercel пред-парсит JSON в req.body). */
'use strict';
const handleRequest = require('./_lib/handler.js');

module.exports = async (req, res) => {
  try {
    let url = req.url || '/api/';
    const u = new URL(url, 'http://localhost');
    if (req.query && req.query.path) {
      const p = String(req.query.path).replace(/^\/+/, '').replace(/^api\//, '');
      u.pathname = '/api/' + p;
    } else if (u.pathname === '/api/index.js' || u.pathname === '/api/index') {
      u.pathname = '/api/';
    }
    u.searchParams.delete('path');
    u.searchParams.delete('slug');
    const qs = u.searchParams.toString();
    req.url = u.pathname + (qs ? '?' + qs : '');
    if (req.body && typeof req.body === 'object') {
      req._presetBody = req.body;
    } else if (typeof req.body === 'string' && req.body) {
      try { req._presetBody = JSON.parse(req.body); } catch (e) { /* не JSON */ }
    }
  } catch (e) { /* оставляем req.url как есть */ }
  return handleRequest(req, res);
};
