const PREFIX = '[ChatGPT Done Blinker SW 2.3.2]';
const OFFSCREEN_PATH = 'offscreen.html';

function log(...args) { console.log(PREFIX, ...args); }

function createNotification(id, title, message) {
  return new Promise((resolve, reject) => {
    chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title,
      message,
      priority: 2,
      requireInteraction: true
    }, createdId => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(createdId);
    });
  });
}

async function saveAndNotify(text, title, url, kind = 'answer') {
  if (!text || !String(text).trim()) throw new Error('Пустой текст ответа');
  const id = `chatgpt-${kind}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  await chrome.storage.local.set({
    [id]: { text: String(text), title: String(title || 'ChatGPT'), url: String(url || ''), createdAt: Date.now() }
  });
  await createNotification(
    id,
    kind === 'test' ? 'Тест ChatGPT Done Blinker' : 'ChatGPT: ответ готов',
    kind === 'test' ? 'Нажми сюда: тестовая строка должна попасть в буфер обмена.' :
      'Нажми, чтобы скопировать полный ответ в буфер обмена.'
  );
  log('Notification created:', id, 'stored text length:', String(text).length, 'kind:', kind);
  return id;
}

chrome.runtime.onInstalled.addListener(details => log('Installed/updated:', details.reason));
chrome.runtime.onStartup.addListener(() => log('Service worker started'));

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'CONTENT_SCRIPT_READY') {
    log('Content script connected:', message.payload?.url, 'tab:', sender.tab?.id);
    sendResponse({ ok: true, serviceWorker: 'ready' });
    return false;
  }

  if (message?.type === 'CHATGPT_ANSWER_READY') {
    (async () => {
      const p = message.payload || {};
      const id = await saveAndNotify(p.text, p.title, p.url, 'answer');
      sendResponse({ ok: true, notificationId: id });
    })().catch(error => {
      log('ERROR handling CHATGPT_ANSWER_READY:', error);
      sendResponse({ ok: false, error: error.message });
    });
    return true;
  }

  if (message?.type === 'DIAGNOSTIC_TEST_NOTIFICATION') {
    (async () => {
      const text = 'ПРОВЕРКА БУФЕРА ОБМЕНА: ChatGPT Done Blinker 2.3.2';
      const id = await saveAndNotify(text, 'Диагностика расширения', '', 'test');
      sendResponse({ ok: true, notificationId: id, textLength: text.length });
    })().catch(error => {
      log('ERROR creating diagnostic notification:', error);
      sendResponse({ ok: false, error: error.message });
    });
    return true;
  }
  return false;
});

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
    justification: 'Copy the full ChatGPT answer after the user clicks its notification.'
  });
}

chrome.notifications.onClicked.addListener(async id => {
  log('Notification clicked:', id);
  try {
    const stored = await chrome.storage.local.get(id);
    const item = stored[id];
    if (!item?.text) throw new Error('Текст для этого уведомления не найден в хранилище');

    await ensureOffscreen();
    const result = await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'COPY_TEXT',
      text: item.text
    });
    if (!result?.ok) throw new Error(result?.error || 'Offscreen copy failed');

    log('Clipboard write confirmed:', result);
    await chrome.notifications.update(id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: 'Ответ скопирован',
      message: `В буфере обмена: ${result.length} символов`,
      priority: 1,
      requireInteraction: false
    });
  } catch (error) {
    log('CLIPBOARD ERROR:', error);
    await chrome.notifications.update(id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: 'Ошибка копирования',
      message: String(error.message || error).slice(0, 200),
      priority: 2,
      requireInteraction: true
    });
  }
});

chrome.notifications.onButtonClicked.addListener((id, buttonIndex) => log('Notification button clicked:', id, buttonIndex));
chrome.notifications.onClosed.addListener((id, byUser) => log('Notification closed:', id, 'byUser:', byUser));