(() => {
  'use strict';
  if (window.__chatgptDoneBlinker240) return;
  window.__chatgptDoneBlinker240 = true;

  const PREFIX = '[ChatGPT Done Blinker 2.4.0]';
  const ALERT_TITLE = '🔔 ChatGPT готов!';
  const POLL_MS = 250;
  const COMPLETION_DELAY_MS = 1200;
  const STOP_SELECTORS = [
    'button[aria-label="Остановить"]',
    'button[aria-label*="Остановить"]',
    'button[aria-label="Stop generating"]',
    'button[aria-label*="Stop generating"]',
    'button[aria-label="Stop streaming"]',
    'button[aria-label*="Stop streaming"]',
    'button[data-testid="stop-button"]'
  ];

  let baseTitle = document.title || 'ChatGPT';
  let blinkTimer = null;
  let blinkPhase = false;
  let generationSeen = false;
  let missingSince = null;
  let lastFingerprint = '';
  let destroyed = false;

  const log = (...args) => {
    if (!destroyed) console.log(PREFIX, ...args);
  };

  // Проверка, что расширение ещё живо
  function isContextValid() {
    try {
      return !!(chrome.runtime && chrome.runtime.id);
    } catch (e) {
      return false;
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (blinkTimer) {
      clearInterval(blinkTimer);
      blinkTimer = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    document.title = baseTitle;
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden' &&
      Number(s.opacity) !== 0 && el.getClientRects().length > 0;
  }

  function findStopButton() {
    for (const selector of STOP_SELECTORS) {
      const match = [...document.querySelectorAll(selector)].find(visible);
      if (match) return match;
    }
    return [...document.querySelectorAll('button[aria-label], [role="button"][aria-label]')]
      .find(el => /остановить|stop generating|stop streaming/i.test(el.getAttribute('aria-label') || '') && visible(el)) || null;
  }

  function extractAnswer() {
    const bodies = [
      ...document.querySelectorAll(
        'main [data-chatgpt-search-unit-key$=":assistant"] [data-response-body]'
      )
    ];

    for (let i = bodies.length - 1; i >= 0; i--) {
      const clone = bodies[i].cloneNode(true);
      clone.querySelectorAll(
        'button, [role="button"], [aria-hidden="true"], .sr-only, [data-testid*="copy"]'
      ).forEach(el => el.remove());

      const value = (clone.innerText || clone.textContent || '')
        .replace(/\u00a0/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (value) return value;
    }

    // Fallback для старых DOM
    const legacyMessages = [
      ...document.querySelectorAll('[data-message-author-role="assistant"]')
    ];
    for (let i = legacyMessages.length - 1; i >= 0; i--) {
      const root = legacyMessages[i];
      const body = root.querySelector(
        '.markdown, [class*="markdown"], [data-message-content]'
      ) || root;
      const clone = body.cloneNode(true);
      clone.querySelectorAll(
        'button, [role="button"], [aria-hidden="true"], .sr-only, [data-testid*="copy"]'
      ).forEach(el => el.remove());

      const value = (clone.innerText || clone.textContent || '')
        .replace(/\u00a0/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (value) return value;
    }

    return '';
  }

  function blink() {
    if (blinkTimer || destroyed) return;
    baseTitle = document.title || baseTitle;
    blinkTimer = setInterval(() => {
      if (destroyed || !isContextValid()) {
        destroy();
        return;
      }
      blinkPhase = !blinkPhase;
      document.title = blinkPhase ? ALERT_TITLE : baseTitle;
    }, 700);
  }

  function stopBlink() {
    if (blinkTimer) clearInterval(blinkTimer);
    blinkTimer = null;
    blinkPhase = false;
    document.title = baseTitle;
  }

  function sendReady() {
    if (destroyed || !isContextValid()) {
      destroy();
      return;
    }

    const answer = extractAnswer();
    log('Generation ended. Extracted characters:', answer.length);
    if (!answer) {
      log('ERROR: answer text is empty');
      return;
    }

    const fingerprint = answer.slice(-600);
    if (fingerprint === lastFingerprint) {
      log('Duplicate answer skipped.');
      return;
    }
    lastFingerprint = fingerprint;

    try {
      chrome.runtime.sendMessage({
        type: 'CHATGPT_ANSWER_READY',
        payload: {
          text: answer,
          title: 'ChatGPT: ответ готов',
          url: location.href,
          timestamp: Date.now()
        }
      }, response => {
        if (chrome.runtime.lastError) {
          // Контекст умер — тихо выходим
          destroy();
          return;
        }
        log('Service worker response:', response);
      });
    } catch (e) {
      destroy();
    }
  }

  function tick() {
    if (destroyed || !isContextValid()) {
      destroy();
      return;
    }

    const stop = findStopButton();
    if (stop) {
      missingSince = null;
      if (!generationSeen) {
        generationSeen = true;
        stopBlink();
        log('Generation detected');
      }
      return;
    }

    if (!generationSeen) return;

    if (missingSince === null) {
      missingSince = Date.now();
      return;
    }

    if (Date.now() - missingSince < COMPLETION_DELAY_MS) return;

    generationSeen = false;
    missingSince = null;
    sendReady();
    blink();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) stopBlink();
  });
  window.addEventListener('focus', stopBlink);

  // Первичный handshake
  try {
    chrome.runtime.sendMessage({
      type: 'CONTENT_SCRIPT_READY',
      payload: { url: location.href, title: document.title }
    }, response => {
      if (chrome.runtime.lastError) {
        destroy();
        return;
      }
      log('Content script connected:', response);
    });
  } catch (e) {
    destroy();
  }

  let pollTimer = setInterval(tick, POLL_MS);
  tick();
  log('Initialized');
})();