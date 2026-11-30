
(() => {
  'use strict';

  /* =============== SETTINGS =============== */

  const ALERT_TITLE = '🔔 ChatGPT готов!';
  const BLINK_MS = 700;
  const POLL_MS = 300;
  const COMPLETION_DELAY_MS = 1200;

  const DEBUG = true;

  const STOP_SELECTORS = [
    'button[aria-label="Остановить"]',
    'button[aria-label="Stop generating"]',
    'button[aria-label="Stop streaming"]',
    'button[data-testid="stop-button"]'
  ];

  /* ======================================== */

  let baseTitle = document.title || '';
  let lastWrittenTitle = null;

  let blinkTimer = null;
  let flipped = false;

  let generatingSeen = false;
  let missingSince = null;

  let titleEl = null;
  let titleObserver = null;

  function log(...args) {
    if (DEBUG) {
      console.log('[ChatGPT Title Blinker]', ...args);
    }
  }

  // Сохранение актуального заголовка ChatGPT
  function bindTitle() {
    const el = document.querySelector('title');

    if (!el || el === titleEl) return;

    if (titleObserver) {
      titleObserver.disconnect();
    }

    titleEl = el;

    titleObserver = new MutationObserver(() => {
      const current = document.title;

      // Не принимаем собственное изменение заголовка
      // за изменение со стороны ChatGPT.
      if (current === lastWrittenTitle) return;

      baseTitle = current;

      log('Base title updated:', baseTitle);
    });

    titleObserver.observe(el, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  function writeTitle(title) {
    if (document.title === title) return;

    lastWrittenTitle = title;
    document.title = title;
  }

  // Проверка видимости кнопки
  function isVisible(el) {
    if (!el || !el.isConnected) return false;

    const style = getComputedStyle(el);

    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      Number(style.opacity) !== 0 &&
      el.getClientRects().length > 0
    );
  }

  // Обнаружение генерации
  function isGenerating() {
    for (const selector of STOP_SELECTORS) {
      const buttons = document.querySelectorAll(selector);

      if ([...buttons].some(isVisible)) {
        return true;
      }
    }

    // Резервный поиск по aria-label.
    const buttons = document.querySelectorAll(
      'button[aria-label], [role="button"][aria-label]'
    );

    return [...buttons].some(button => {
      const label = button.getAttribute('aria-label') || '';

      return (
        /^(остановить|stop generating|stop streaming)$/i.test(label) &&
        isVisible(button)
      );
    });
  }

  // Запуск мигания
  function startBlink() {
    if (blinkTimer) return;

    baseTitle = document.title || baseTitle;
    flipped = false;

    log('Generation completed. Starting blink.');

    blinkTimer = setInterval(() => {
      flipped = !flipped;

      writeTitle(
        flipped ? ALERT_TITLE : baseTitle
      );
    }, BLINK_MS);
  }

  // Остановка мигания
  function stopBlink() {
    if (!blinkTimer) return;

    clearInterval(blinkTimer);
    blinkTimer = null;

    flipped = false;

    writeTitle(baseTitle);

    log('Blink stopped.');
  }

  // Основной цикл проверки
  function tick() {
    bindTitle();

    const active = isGenerating();

    if (active) {
      missingSince = null;

      if (!generatingSeen) {
        generatingSeen = true;

        stopBlink();

        log('Generation detected.');
      }

      return;
    }

    // Пока не видели генерацию — ничего не делаем.
    if (!generatingSeen) return;

    // Кнопка исчезла: начинаем проверку завершения.
    if (missingSince === null) {
      missingSince = Date.now();
      return;
    }

    // Подтверждаем, что кнопка действительно исчезла.
    if (Date.now() - missingSince < COMPLETION_DELAY_MS) {
      return;
    }

    generatingSeen = false;
    missingSince = null;

    startBlink();
  }

  // При возвращении пользователя прекращаем мигание.
  function handleVisibility() {
    if (!document.hidden) {
      stopBlink();
    }
  }

  function handleFocus() {
    stopBlink();
  }

  // Инициализация
  setInterval(tick, POLL_MS);

  document.addEventListener(
    'visibilitychange',
    handleVisibility
  );

  window.addEventListener('focus', handleFocus);

  tick();

  log('Extension initialized.');

})();
