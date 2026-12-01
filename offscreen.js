const PREFIX = '[ChatGPT Done Blinker Offscreen 2.4.0]';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== 'offscreen' || message?.type !== 'COPY_TEXT') return false;

  (async () => {
    const text = String(message.text || '');
    if (!text) throw new Error('Получен пустой текст');

    // 1. Пробуем современный Clipboard API
    try {
      await navigator.clipboard.writeText(text);
      console.log(PREFIX, 'Copied with Clipboard API:', text.length);
      return { ok: true, method: 'clipboard-api', length: text.length };
    } catch (apiError) {
      // Не логируем как ошибку — просто переходим на fallback
    }

    // 2. Fallback через execCommand
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.cssText = 'position:fixed;left:-10000px;top:0;opacity:0;';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const ok = document.execCommand('copy');
    textarea.remove();

    if (!ok) {
      throw new Error('Не удалось записать текст в буфер обмена');
    }

    console.log(PREFIX, 'Copied with execCommand:', text.length);
    return { ok: true, method: 'execCommand', length: text.length };
  })()
    .then(sendResponse)
    .catch(error => {
      console.error(PREFIX, error);
      sendResponse({ ok: false, error: error.message });
    });

  return true;
});