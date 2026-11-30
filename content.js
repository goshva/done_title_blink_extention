(() => {
  'use strict';

  /* ================= настройки ================= */
  const BTN_SELECTOR      = 'button[class*="group/scroll-to-bottom"]';
  const ALERT_TITLE       = '🔔 Новое сообщение';
  const BLINK_MS          = 700;   // период моргания
  const POLL_MS           = 300;   // частота проверки кнопки
  const STOP_WHEN_FOCUSED = false; // true — не моргать, если вкладка активна
  /* ============================================ */

  let baseTitle  = document.title || '';
  let blinkTimer = null;
  let flipped    = false;
  let lastActive = null;
  let weWrote    = false;
  let titleEl    = null;

  function writeTitle(t) {
    if (document.title === t) return;
    weWrote = true;
    document.title = t;
  }

  function bindTitle() {
    const el = document.querySelector('title');
    if (!el || el === titleEl) return;
    titleEl = el;
    new MutationObserver(() => {
      if (weWrote) { weWrote = false; return; }
      baseTitle = document.title;
    }).observe(el, { childList: true, subtree: true, characterData: true });
  }

  function startBlink() {
    if (blinkTimer) return;
    baseTitle = document.title;
    flipped = false;
    blinkTimer = setInterval(() => {
      flipped = !flipped;
      writeTitle(flipped ? ALERT_TITLE : baseTitle);
    }, BLINK_MS);
  }

  function stopBlink() {
    if (!blinkTimer) return;
    clearInterval(blinkTimer);
    blinkTimer = null;
    flipped = false;
    writeTitle(baseTitle);
  }

  function isActive(btn) {
    if (!btn || !btn.isConnected) return false;
    if (btn.getAttribute('aria-hidden') === 'true') return false;

    const cls = btn.getAttribute('class') || '';
    if (cls.includes('pointer-events-none')) return false;
    if (/(^|\s)opacity-0(\s|$)/.test(cls)) return false;

    const cs = getComputedStyle(btn);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (parseFloat(cs.opacity) === 0) return false;

    return true;
  }

  function tick() {
    bindTitle();
    const btn = document.querySelector(BTN_SELECTOR);
    const active = isActive(btn) && !(STOP_WHEN_FOCUSED && document.hasFocus());

    if (active !== lastActive) {
      lastActive = active;
      if (active) startBlink();
      else stopBlink();
    }
  }

  setInterval(tick, POLL_MS);
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('focus', tick);
  tick();
})();
