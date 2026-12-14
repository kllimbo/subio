# Subio · Подписки / Subscription Tracker

## Обновление 1.0.1

Для обновления сохраняйте прежний проект Netlify, домен, параметры OneSignal и переменные окружения. После публикации запустите **npm run test:published** и проверьте повторный запуск с прежней иконки на iPhone. Подробности в [инструкции](docs/TESTING.md).

## Автоматическое тестирование

Для новой копии выполните **npm ci**, затем **npm run test:install**. Полный локальный запуск доступен через **Проверить Subio.cmd** или **npm run release:check**. Быстрая проверка логики выполняется командой **npm run test:quick**. Откройте reports/latest.html для просмотра последнего отчёта. [Все команды и диагностика](docs/TESTING.md).

## Разработка

Требуются Node.js от 22.13 и npm. Для проверок нужен Chrome. При первом запуске установите зависимости командой **npm ci**. Используйте адрес, который напечатал Vite.

| Команда | Назначение |
| --- | --- |
| npm run dev | Разработка на этом компьютере без регистрации фонового обработчика приложения |
| npm run preview | Локальный просмотр рабочей сборки с офлайн-режимом |
| npm run build:staging | Промежуточная сборка в dist-staging |
| npm run build | Рабочая сборка в dist |
| npm run check | Проверка кода, типов, форматирования, семь групп тестов и контроль рабочей сборки |
| npm run smoke | Запуск трёх режимов в Chrome с заблокированными внешними запросами |

Настройки окружения описаны в [.env.example](.env.example). Переменные VITE_ попадают в браузер. Для разработки и staging без VITE_ONESIGNAL_APP_ID подключение SDK отключено. Для production сохранён прежний публичный идентификатор по умолчанию. При замене согласуйте VITE_ONESIGNAL_APP_ID с ONESIGNAL_APP_ID на сервере. ONESIGNAL_REST_API_KEY храните только в серверном окружении. SUBIO_ORIGIN задаёт адрес приложения для сервера. При смене VITE_RATES_URL проверьте разрешённые адреса в netlify.toml.

Для переноса проекта нужны исходники вместе с netlify/functions, config и файлами сборки. Папка dist содержит только клиент. Локальный Vite не запускает функции Netlify. Для обновления установленной версии сохраните исходный адрес сайта и пути обоих обработчиков.

[Архитектура](docs/ARCHITECTURE.md) · [Ревью](docs/CODE_REVIEW.md) · [Проверки](docs/TESTING.md) · [Планы](docs/ROADMAP.md) · [Отложено](docs/DEFERRED.md) · [Изменения](CHANGELOG.md)

**Все подписки, даты продления и ежемесячные расходы — в одном месте.**

## Русский

«Подписки» — компактное веб-приложение для личного учёта подписок и регулярных платежей. Добавляйте сервисы, следите за датами продления и смотрите общую месячную сумму в выбранной валюте.

Приложение работает как PWA — веб-приложение, которое можно добавить на главный экран телефона. Сейчас оно не требует регистрации: подписки и настройки хранятся на устройстве.

### Возможности

- Список подписок с названием, ценой, статусом, периодичностью и датой следующего продления.
- Одна общая месячная сумма в выбранной валюте: рублях, долларах или евро.
- Пересчёт периодических платежей к месячной сумме и обновление курсов USD/RUB и EUR/RUB через интернет. Последний курс и дата сохраняются на устройстве, а без сети курс можно задать вручную.
- Поиск, фильтрация и сортировка подписок по дате продления с сохранением выбранного режима.
- Статусы «Действующая», «Пробная», «Отменена» и «Завершена». Отменённые и завершённые подписки не увеличивают регулярную месячную сумму.
- Напоминания о ближайших и просроченных списаниях внутри приложения и через браузерные уведомления при его открытии.
- Автоматический перенос даты по периодичности или ручное подтверждение продления. Автоматический перенос обновляет только расписание и не подтверждает оплату.
- Автоматическая отправка пробной подписки в архив после окончания пробного периода, если её статус не изменён.
- Архив подписок с возможностью восстановления и окончательного удаления.
- Каталог из 164 встроенных сервисов и возможность добавлять, изменять и удалять собственные шаблоны.
- Автозаполнение названия и сайта сервиса при создании подписки.
- Встроенные значки для каталога и значки сайтов для пользовательских сервисов. Для собственных сервисов можно загрузить личный значок: он используется сразу, хранится на этом устройстве и включается в резервную копию.
- Настройки отображаемых полей, расположения кнопки добавления и прозрачности нижней панели.
- Экспорт и импорт резервной копии подписок, настроек и пользовательского каталога.

### Хранение данных и приватность

Подписки, каталог и настройки хранятся в IndexedDB в браузере без регистрации. При первом запуске приложение переносит данные из localStorage. Вкладки одного браузера и профиля получают изменения друг друга. Между устройствами синхронизации нет.

Удалённые записи хранятся 30 дней в разделе «Архив → Недавно удалённые». Они исключены из расчётов и расписания напоминаний. Удаление записи не отменяет подписку у поставщика. Корзина не включается в JSON. Очистка хранилища сайта удаляет локальные данные и ключ устройства. Сначала отключите напоминания при наличии сети и экспортируйте копию. Файл JSON содержит личные данные без шифрования. В нём нет ключа устройства.

При включённых push сервер Netlify получает идентификаторы устройства, пользователя OneSignal и подписки, хеш токена, расписание и тексты напоминаний. При подключении сервер сверяет подписку через OneSignal. В обычном режиме текст содержит название сервиса и для платежей сумму. Включите «Скрывать детали push», чтобы отправлять общий текст. Изменение применяется после успешной синхронизации. Уже переданные уведомления отозвать нельзя. Комментарии в расписание не входят.

OneSignal получает идентификатор подписки и текст при отправке. Netlify очищает историю отправок старше 30 дней ежедневно. После синхронизации отключения удаляются задания, идентификатор подписки и история отправок. Для проверки прав остаются идентификатор устройства, хеш его ключа и время изменения. Если синхронизация не завершилась, на сервере может оставаться предыдущее расписание. Перед очисткой данных проверьте статус в настройках. При большой очереди первыми сохраняются ближайшие события. Открывайте приложение для пополнения очереди.

При загрузке интернет-значка браузер обращается к внешнему сервису значков, передавая адрес сайта сервиса. Курс валют запрашивается отдельно у внешнего API. Названия подписок, цены и комментарии в эти запросы не включаются.

После первой загрузки через HTTPS оболочка приложения и встроенные значки кэшируются. Данные о курсе валют загружаются отдельно; без сети используется последний сохранённый курс.

Изображения находятся в `public/icons`. Укажите имя файла в поле `icon` записи в `src/catalog/services.json`. Сборка создаёт список значков автоматически.

### Установка на iPhone

1. Откройте сайт приложения в Safari.
2. Нажмите «Поделиться» и выберите «На экран Домой».
3. Запустите приложение с появившегося значка.

Для установки PWA и работы офлайн-кэша сайт должен быть опубликован по HTTPS. Приложение пока не является отдельной iOS-программой из App Store.

### Локальный запуск

Нужен установленный Node.js. В PowerShell из папки проекта выполните:

~~~powershell
npm ci
npm run preview
~~~

Затем откройте в браузере адрес http://127.0.0.1:4173/.

### В разработке

- Регистрация и синхронизация подписок между устройствами.
- Реальная доставка локальных или Web Push-уведомлений.
- Виджет ближайших списаний для iPhone.
- Отдельная нативная версия для iOS.

## English

**Your subscriptions, renewal dates, and monthly costs — in one place.**

Subscriptions is a compact web app for tracking personal subscriptions and recurring payments. Add services, keep an eye on renewal dates, and see your estimated monthly total in the currency you choose.

The app is a PWA — a web app that can be added to a phone’s Home Screen. No account is required at this stage; subscriptions and settings are stored on the device.

### Features

- A subscription list with each service’s name, price, status, billing interval, and next renewal date.
- One monthly total in the selected currency: Russian rubles, US dollars, or euros.
- Recurring payments converted to a monthly estimate, with USD/RUB and EUR/RUB exchange rates refreshed online. The latest rates are saved on the device, and rates can also be entered manually offline.
- Search, filtering, and sorting by renewal date with saved filter and sort preferences.
- Active, trial, cancelled, and completed statuses. Cancelled and completed subscriptions are excluded from the monthly recurring total.
- In-app reminders and browser notifications on app launch for upcoming and overdue charges.
- Automatic date rollover based on the billing interval or manual renewal confirmation. Automatic rollover updates the schedule only; it does not confirm that a payment was made.
- Trial subscriptions are automatically archived after the trial ends if their status has not been changed.
- An archive where subscriptions can be restored or permanently deleted.
- A catalog of 164 built-in services, plus the ability to add, edit, and remove custom service templates.
- Service name and website suggestions when creating a subscription.
- Bundled local icons for the built-in catalog and website icons for custom services. You can optionally upload a personal icon for a custom service; it is used directly, stored on this device, and included in backups.
- Settings for visible fields, add-button placement, and bottom navigation transparency.
- Export and import of subscriptions, settings, and the custom service catalog.

### Data and privacy

Subscriptions, settings and the catalog are stored in IndexedDB after migration from localStorage. Tabs in the same browser profile share changes. There is no account or cross-device sync.

Deleted entries remain in Archive → Recently deleted for 30 days. They are excluded from totals, reminder schedules and JSON exports. Deleting an entry does not cancel service with the provider. Clearing site storage removes local data and the device key. Disable reminders online and export a backup first. The JSON file contains unencrypted personal data and excludes the device key.

With push enabled, Netlify receives device, OneSignal user and subscription IDs, a token hash, reminder times and texts. The server verifies the subscription through OneSignal. OneSignal receives the subscription ID and message when sending. Messages normally include service names and payment amounts. Enable “Hide push details” for generic messages. Changes take effect after successful sync. Previously sent messages cannot be recalled. Comments are excluded.

Netlify prunes delivery records older than 30 days daily. Disabling reminders clears the queue, subscription ID and receipts after successful sync. The device ID, key hash and update time remain for authorization. A failed sync can leave previous reminders active. Check the status before clearing storage. Large queues prioritize upcoming events. Reopen the app to refill them.

When loading an online icon, the browser contacts an external icon service and sends the service website URL. Exchange rates are requested separately from an external API. Subscription names, prices, and comments are not included in these requests.

After the first HTTPS visit, the app shell and built-in icons are cached. Exchange-rate data is fetched separately; the latest saved rate is used when the device is offline.

Store icons in `public/icons` and specify the filename in the `icon` field in `src/catalog/services.json`. The build generates the offline manifest.

### Add to iPhone Home Screen

1. Open the app website in Safari.
2. Tap Share, then choose Add to Home Screen.
3. Launch the app from its new Home Screen icon.

The website must be hosted over HTTPS for PWA installation and offline caching. The app is not yet a standalone iOS app distributed through the App Store.

### Run locally

Node.js must be installed. In PowerShell, from the project folder, run:

~~~powershell
npm ci
npm run preview
~~~

Then open http://127.0.0.1:4173/ in a browser.

### Planned

- Account registration and subscription sync across devices.
- Actual local or Web Push notification delivery.
- An iPhone widget for upcoming charges.
- A standalone native iOS app.
