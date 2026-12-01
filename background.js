const PREFIX = '[ChatGPT Done Blinker SW 2.4.0]';
const OFFSCREEN_PATH = 'offscreen.html';
const STORAGE_KEY = 'lastAnswer';

function log(...args) {
  console.log(PREFIX, ...args);
}

async function setRedBadge(show) {
  if (show) {
    await chrome.action.setBadgeBackgroundColor({ color: '#E53935' });
    await chrome.action.setBadgeText({ text: '●' });
  } else {
    await chrome.action.setBadgeText({ text: '' });
  }
}

async function ensureOffscreen() {
  const url = chrome.runtime.getURL(OFFSCREEN_PATH);
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [url]
  });
  if (contexts.length) return;

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: ['CLIPBOARD'],
    justification: 'Copy last ChatGPT answer on extension icon click.'
  });
}

async function copyText(text) {
  await ensureOffscreen();
  const result = await chrome.runtime.sendMessage({
    target: 'offscreen',
    type: 'COPY_TEXT',
    text
  });
  if (!result?.ok) {
    throw new Error(result?.error || 'Offscreen copy failed');
  }
  return result;
}

// ——— Сообщения от content-script ———
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'CONTENT_SCRIPT_READY') {
    log('Content script connected:', message.payload?.url);
    sendResponse({ ok: true });
    return false;
  }

  if (message?.type === 'CHATGPT_ANSWER_READY') {
    (async () => {
      const p = message.payload || {};
      const text = String(p.text || '').trim();
      if (!text) {
        sendResponse({ ok: false, error: 'Пустой текст' });
        return;
      }

      await chrome.storage.local.set({
        [STORAGE_KEY]: {
          text,
          title: p.title || 'ChatGPT',
          url: p.url || '',
          createdAt: Date.now()
        }
      });

      await setRedBadge(true);
      log('Answer stored, red badge set. Length:', text.length);
      sendResponse({ ok: true });
    })().catch(err => {
      log('ERROR:', err);
      sendResponse({ ok: false, error: err.message });
    });
    return true;
  }

  return false;
});

// ——— Клик по иконке расширения ———
chrome.action.onClicked.addListener(async () => {
  try {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    const item = data[STORAGE_KEY];

    if (!item?.text) {
      log('No stored answer');
      await chrome.action.setBadgeBackgroundColor({ color: '#757575' });
      await chrome.action.setBadgeText({ text: '!' });
      setTimeout(() => setRedBadge(false), 1500);
      return;
    }

    const result = await copyText(item.text);
    log('Copied to clipboard:', result.length, 'chars');

    // Успех — убираем красный кружок
    await setRedBadge(false);

  } catch (err) {
    log('CLIPBOARD ERROR:', err);
    // При ошибке оставляем/возвращаем красный кружок
    await setRedBadge(true);
  }
});

chrome.runtime.onInstalled.addListener(details => {
  log('Installed/updated:', details.reason);
  setRedBadge(false);
});