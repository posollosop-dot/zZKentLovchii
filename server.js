#!/usr/bin/env node
/* ЛОВЧИЙ — локальный запуск: node server.js (порт 8903).
   На Vercel этот файл не используется: там работает api/[...slug].js
   (serverless), а статика отдаётся CDN. Ядро — api/_lib/handler.js. */
'use strict';
const http = require('http');
const handleRequest = require('./api/_lib/handler.js');
const PORT = process.env.PORT ? Number(process.env.PORT) : 8903;
if (require.main === module) {
  http.createServer(handleRequest).listen(PORT, '0.0.0.0', () => {
    console.log(`LOVCHII: http://localhost:${PORT}  (owner owner@lovchii.ru / ${process.env.LV_OWNER_PASS || 'owner2026'})`);
  });
}
module.exports = handleRequest;
