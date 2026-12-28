/* ЛОВЧИЙ — загрузка приложения. */
(function () {
  'use strict';
  const RR = window.RR;
  document.getElementById('year').textContent = new Date().getFullYear();

  (async function boot() {
    try {
      await RR.getSite();
      RR.applySite();
    } catch (e) {
      console.error('site load failed', e);
      const hn = document.getElementById('hero-next');
      if (hn) hn.innerHTML = '<button class="next-soon" data-goto="subscribe">Новые даты скоро</button>';
    }
    try { await RR.fetchMe(); } catch (e) { /* гость */ }
    // глубокие ссылки: открыть маршруты из хэша после загрузки данных
    if (location.hash && location.hash.length > 2) {
      setTimeout(() => RR.Modal.reconcile(), 60);
    }
  })();
})();
