import { $, esc } from './dom.js';
import { translateText, translate } from '../locales/translate.js';

let toastTimer;
function confirmDialog(title, message, action, callback, cancelLabel = 'Отмена') {
  $('#dialog-root').innerHTML =
    '<div class="dialog-backdrop"><div class="dialog" role="dialog" aria-modal="true"><h3>' +
    esc(translateText(title)) +
    '</h3><p>' +
    esc(translateText(message)) +
    '</p><div class="dialog-actions"><button type="button" class="cancel">' +
    esc(translateText(cancelLabel)) +
    '</button><button type="button" class="confirm">' +
    esc(translateText(action)) +
    '</button></div></div></div>';
  $('#dialog-root .cancel').onclick = () => ($('#dialog-root').innerHTML = '');
  $('#dialog-root .confirm').onclick = () => {
    $('#dialog-root').innerHTML = '';
    callback();
  };
  $('#dialog-root .dialog-backdrop').onclick = (e) => {
    if (e.target.classList.contains('dialog-backdrop')) $('#dialog-root').innerHTML = '';
  };
  $('#dialog-root .cancel').focus();
}

function notice(message, { duration = 3000, label, action } = {}) {
  const el = $('#toast');
  clearTimeout(toastTimer);
  el.replaceChildren(document.createTextNode(translateText(message)));
  const close = () => {
    clearTimeout(toastTimer);
    el.classList.remove('show');
    el.replaceChildren();
  };
  if (action || !duration) {
    const button = document.createElement('button');
    button.textContent = label || translate('close');
    button.onclick = () => {
      close();
      action?.();
    };
    el.append(button);
  }
  el.classList.add('show');
  if (duration) toastTimer = setTimeout(close, duration);
}
function toast(message) {
  const critical = /память браузера|Данные повреждены|Storage damaged/.test(message);
  const warning =
    /ошиб|не удалось|проверьте|укажите|введите|недоступ|не сохрани|некоррект|невозможно/i.test(message);
  notice(message, {
    duration: critical
      ? 0
      : warning
        ? 5000
        : /сохранён|сохранен|добавлен|обновлён|восстановлен/i.test(message)
          ? 2000
          : 3000,
  });
}
function retryNotice(message, action) {
  notice(message, { duration: 5000, label: translate('retry'), action });
}

export { toast, retryNotice, notice, confirmDialog };
