const button = document.getElementById('test');
const status = document.getElementById('status');
button.addEventListener('click', () => {
  button.disabled = true;
  status.textContent = 'Отправляю запрос в Service Worker...';
  chrome.runtime.sendMessage({ type: 'DIAGNOSTIC_TEST_NOTIFICATION' }, response => {
    const error = chrome.runtime.lastError;
    button.disabled = false;
    if (error) {
      status.textContent = 'Ошибка связи с Service Worker: ' + error.message;
      return;
    }
    status.textContent = response?.ok
      ? 'Уведомление создано. ID: ' + response.notificationId + '\nНажми на уведомление и проверь Ctrl+V в Блокноте.'
      : 'Ошибка: ' + (response?.error || 'нет ответа');
  });
});