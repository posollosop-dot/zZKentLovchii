/* Vercel serverless entry: все /api/* сюда (catch-all).
   Восстанавливает оригинальный URL из slug и отдаёт ядру. */
'use strict';
const handleRequest = require('./_lib/handler.js');

module.exports = async (req, res) => {
  let url = req.url || '/api/';
  const slug = req.query && req.query.slug;
  if (slug) {
    const parts = Array.isArray(slug) ? slug : [slug];
    try {
      const u = new URL(url, 'http://localhost');
      u.pathname = '/api/' + parts.map(encodeURIComponent).join('/');
      u.searchParams.delete('slug');
      url = u.pathname + u.search;
    } catch (e) { /* оставляем req.url как есть */ }
  }
  req.url = url;
  return handleRequest(req, res);
};
