import CATALOG from '../catalog/services.json';
import { $, detailsView, formView, esc } from './dom.js';
import { appLanguage, appLocale } from '../locales/format.js';
import { model } from '../core/state.js';
import { svgIcon, catalogLogoMarkup } from './icons.js';
import { returnToPreviousView } from './navigation.js';
import { translateSubtree, translate } from '../locales/translate.js';
import {
  catalogEntries,
  serviceMatches,
  serviceSearchRank,
  displayServiceName,
  normalizeWebUrl,
} from '../catalog/services.js';
import { confirmDialog, toast } from './dialogs.js';
import { save } from '../storage/persistence.js';

function updateCatalogSummary() {
  const el = $('#catalog-summary');
  if (el)
    el.textContent =
      appLanguage() === 'en'
        ? `${CATALOG.length} built in · ${model.user.customCatalog.length} added by you`
        : `${CATALOG.length} встроенных · ${model.user.customCatalog.length} добавлено вами`;
}

function openServiceCatalog() {
  document.body.classList.add('catalog-open');
  $('#main-view').classList.add('hidden');
  $('#archive-view').classList.add('hidden');
  $('#settings-view').classList.add('hidden');
  detailsView.classList.add('hidden');
  formView.classList.add('hidden');
  $('#catalog-view').classList.remove('hidden');
  $('#add-button').classList.add('hidden');
  $('#search-row').classList.add('hidden');
  $('#page-title').textContent = 'Каталог сервисов';
  $('#catalog-view').innerHTML =
    `<div class="catalog-page-head"><button type="button" class="back-button" id="catalog-back">${svgIcon('chevronLeft')}<span>Настройки</span></button><h2>Каталог сервисов</h2></div><p class="muted small catalog-description">Выберите сервис при создании подписки или добавьте свой.</p><div class="search-row catalog-search-row"><input id="catalog-search" type="search" placeholder="Найти сервис"><button type="button" class="outline-button" id="catalog-add">+ Добавить</button></div><div id="catalog-list"></div>`;
  $('#catalog-back').onclick = returnToPreviousView;
  $('#catalog-add').onclick = () => openCatalogEditor();
  $('#catalog-search').oninput = (e) => renderCatalogList(e.target.value);
  renderCatalogList();
  translateSubtree($('#catalog-view'));
}

function renderCatalogList(query = '') {
  const host = $('#catalog-list');
  if (!host) return;
  const q = query.trim();
  const items = catalogEntries()
    .filter((c) => !q || serviceMatches(c, q))
    .sort((a, b) =>
      q
        ? serviceSearchRank(a, q) - serviceSearchRank(b, q)
        : displayServiceName(a).localeCompare(displayServiceName(b), appLocale()),
    );
  const builtins = items.filter((c) => c.builtin),
    custom = items.filter((c) => !c.builtin);
  const rows = (list) =>
    list
      .map(
        (c) =>
          `<div class="catalog-service-row">${catalogLogoMarkup(c)}<div class="catalog-service-copy"><b>${esc(displayServiceName(c))}</b><small>${esc(c.url || 'Сайт не указан')}</small></div>${c.builtin ? '<span class="catalog-built-in">Встроен</span>' : `<div class="catalog-service-actions"><button type="button" class="catalog-action" data-catalog-edit="${esc(c.id)}" aria-label="Изменить ${esc(displayServiceName(c))}">${svgIcon('edit')}</button><button type="button" class="catalog-action remove" data-catalog-remove="${esc(c.id)}" aria-label="Удалить ${esc(displayServiceName(c))}">${svgIcon('close')}</button></div>`}</div>`,
      )
      .join('');
  host.innerHTML = items.length
    ? `${builtins.length ? `<div class="catalog-section-title">${translate('built_in_services')} · ${CATALOG.length}</div><div class="settings-group catalog-service-list">${rows(builtins)}</div>` : ''}${custom.length ? `<div class="catalog-section-title">${translate('added_by_you')} · ${custom.length}</div><div class="settings-group catalog-service-list">${rows(custom)}</div>` : ''}`
    : `<div class="empty-state"><h3>Ничего не найдено</h3><p>Попробуйте другое название или добавьте свой сервис.</p></div>`;
  host
    .querySelectorAll('[data-catalog-edit]')
    .forEach((b) => (b.onclick = () => openCatalogEditor(b.dataset.catalogEdit)));
  host.querySelectorAll('[data-catalog-remove]').forEach(
    (b) =>
      (b.onclick = () => {
        const item = model.user.customCatalog.find((c) => c.id === b.dataset.catalogRemove);
        if (!item) return;
        confirmDialog(
          'Удалить сервис из каталога?',
          `«${esc(item.name)}» исчезнет из подсказок. Уже созданные подписки останутся.`,
          'Удалить',
          async () => {
            const previous = structuredClone(model.snapshot);
            for (const s of model.user.subscriptions) {
              if (s.catalogId === item.id && item.iconData) s.iconData = item.iconData;
            }
            model.user.customCatalog = model.user.customCatalog.filter((c) => c.id !== item.id);
            if (!(await save())) {
              model.snapshot = previous;
              return;
            }
            updateCatalogSummary();
            renderCatalogList($('#catalog-search')?.value || '');
            toast('Сервис удалён из каталога');
          },
        );
      }),
  );
  translateSubtree(host);
}

function imageFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      reject(new Error('Выберите PNG, JPG или WebP изображение'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Исходное изображение должно быть меньше 5 МБ'));
      return;
    }
    const source = URL.createObjectURL(file),
      image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(source);
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const scale = Math.min(128 / image.naturalWidth, 128 / image.naturalHeight);
      const width = Math.round(image.naturalWidth * scale),
        height = Math.round(image.naturalHeight * scale);
      canvas
        .getContext('2d')
        .drawImage(image, Math.round((128 - width) / 2), Math.round((128 - height) / 2), width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Не удалось обработать изображение'));
            return;
          }
          if (blob.size > 100 * 1024) {
            reject(new Error('Значок получился слишком большим, выберите более простой файл'));
            return;
          }
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Не удалось прочитать изображение'));
          reader.readAsDataURL(blob);
        },
        'image/webp',
        0.82,
      );
    };
    image.onerror = () => {
      URL.revokeObjectURL(source);
      reject(new Error('Не удалось открыть изображение'));
    };
    image.src = source;
  });
}

function openCatalogEditor(id = '') {
  const existing = model.user.customCatalog.find((c) => c.id === id);
  const currentIcon = existing?.iconData || '';
  $('#dialog-root').innerHTML =
    `<div class="dialog-backdrop"><form class="dialog catalog-dialog" id="catalog-editor"><h3>${existing ? 'Изменить сервис' : 'Новый сервис'}</h3><label>Название<input id="catalog-name" maxlength="240" maxlength="50" required value="${esc(existing?.name || '')}" placeholder="Например, Кинопоиск"></label><label>Сайт сервиса<input id="catalog-url" maxlength="2048" type="text" value="${esc(existing?.url || '')}" placeholder="https://example.com"></label><div class="catalog-icon-picker"><div class="catalog-icon-preview" id="catalog-icon-preview">${currentIcon ? `<img src="${esc(currentIcon)}" alt="">` : `<span id="catalog-icon-letter">${esc(existing?.logo || '✦')}</span>`}</div><div class="catalog-icon-controls"><b>Значок — по желанию</b><small>Ваше изображение используется как значок сервиса. Без него попробуем загрузить значок сайта.</small><label class="catalog-file-button" for="catalog-icon-file">Выбрать изображение</label><input id="catalog-icon-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><button class="plain-button catalog-clear-icon ${currentIcon ? '' : 'hidden'}" id="catalog-clear-icon" type="button">Убрать свой значок</button></div></div><p>Изображение сохранится в данных приложения на этом устройстве и попадёт в резервную копию.</p><div class="dialog-actions"><button class="cancel" type="button">Отмена</button><button class="confirm" type="submit">Сохранить</button></div></form></div>`;
  const root = $('#dialog-root'),
    form = root.querySelector('#catalog-editor'),
    fileInput = root.querySelector('#catalog-icon-file'),
    preview = root.querySelector('#catalog-icon-preview'),
    clearButton = root.querySelector('#catalog-clear-icon');
  let removeIcon = false;
  translateSubtree(root);
  root.querySelector('.cancel').onclick = () => (root.innerHTML = '');
  root.querySelector('.dialog-backdrop').onclick = (e) => {
    if (e.target.classList.contains('dialog-backdrop')) root.innerHTML = '';
  };
  $('#catalog-name').oninput = () => {
    const letter = root.querySelector('#catalog-icon-letter');
    if (letter && !fileInput.files?.length)
      letter.textContent = $('#catalog-name').value.trim().slice(0, 1).toUpperCase() || '✦';
  };
  fileInput.onchange = () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      fileInput.value = '';
      toast('Выберите PNG, JPG или WebP изображение');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      fileInput.value = '';
      toast('Исходное изображение должно быть меньше 5 МБ');
      return;
    }
    removeIcon = false;
    const source = URL.createObjectURL(file);
    preview.innerHTML = `<img src="${source}" alt="">`;
    preview.querySelector('img').onload = () => URL.revokeObjectURL(source);
    clearButton.classList.remove('hidden');
  };
  clearButton.onclick = () => {
    removeIcon = true;
    fileInput.value = '';
    preview.innerHTML = `<span id="catalog-icon-letter">${esc($('#catalog-name').value.trim().slice(0, 1).toUpperCase() || '✦')}</span>`;
    clearButton.classList.add('hidden');
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#catalog-name').value.trim();
    const rawUrl = $('#catalog-url').value.trim();
    if (!name) {
      toast('Введите название сервиса');
      return;
    }
    const duplicate = catalogEntries().find(
      (c) => c.name.toLowerCase() === name.toLowerCase() && c.id !== id,
    );
    if (duplicate) {
      toast('Такой сервис уже есть в каталоге');
      return;
    }
    let url = '';
    if (rawUrl) {
      url = normalizeWebUrl(rawUrl);
      if (!url || url.length > 2048) {
        toast('Проверьте адрес сайта');
        return;
      }
    }
    let iconData = removeIcon ? '' : currentIcon;
    const file = fileInput.files?.[0];
    if (file) {
      try {
        iconData = await imageFileToDataUrl(file);
      } catch (error) {
        toast(error.message || 'Не удалось сохранить значок');
        return;
      }
    }
    const service = {
      id: id || 'custom-' + crypto.randomUUID(),
      name,
      url,
      logo: name.slice(0, 1).toUpperCase(),
      iconData,
    };
    const previous = structuredClone(model.user.customCatalog);
    if (existing) Object.assign(existing, service);
    else model.user.customCatalog.push(service);
    if (!(await save())) {
      model.user.customCatalog = previous;
      return;
    }
    root.innerHTML = '';
    updateCatalogSummary();
    renderCatalogList($('#catalog-search')?.value || '');
    toast(existing ? 'Сервис обновлён' : 'Сервис добавлен в каталог');
  };
}

export { updateCatalogSummary, openServiceCatalog };
