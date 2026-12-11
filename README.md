# Подписки / Subscription Tracker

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

Подписки и пользовательский каталог хранятся в браузере на устройстве. Приложение не требует аккаунта и не отправляет список подписок на сервер. Автоматическая синхронизация между устройствами пока не реализована.

При загрузке интернет-значка браузер обращается к внешнему сервису значков, передавая адрес сайта сервиса. Курс валют запрашивается отдельно у внешнего API. Названия подписок, цены и комментарии в эти запросы не включаются.

После первой загрузки через HTTPS оболочка приложения и встроенные значки кэшируются. Данные о курсе валют загружаются отдельно; без сети используется последний сохранённый курс.

Файлы резервных значков лежат в папке `icons`, а их список для офлайн-кэша — в `icons/manifest.json`. Новое изображение нужно добавить в этот список. Если имя файла не совпадает с названием сервиса, соответствие задаётся в `LOCAL_ICON_ALIASES` в `app.js`.

### Установка на iPhone

1. Откройте сайт приложения в Safari.
2. Нажмите «Поделиться» и выберите «На экран Домой».
3. Запустите приложение с появившегося значка.

Для установки PWA и работы офлайн-кэша сайт должен быть опубликован по HTTPS. Приложение пока не является отдельной iOS-программой из App Store.

### Локальный запуск

Нужен установленный Node.js. В PowerShell из папки проекта выполните:

~~~powershell
node preview-server.js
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

Subscriptions and the custom service catalog are stored in the browser on the device. The app does not require an account and does not send the subscription list to an app server. Automatic sync between devices is not available yet.

When loading an online icon, the browser contacts an external icon service and sends the service website URL. Exchange rates are requested separately from an external API. Subscription names, prices, and comments are not included in these requests.

After the first HTTPS visit, the app shell and built-in icons are cached. Exchange-rate data is fetched separately; the latest saved rate is used when the device is offline.

Fallback icon files live in `icons`; `icons/manifest.json` lists the files that should be cached for offline use. Add new image filenames there. If a filename differs from its service name, define the alias in `LOCAL_ICON_ALIASES` in `app.js`.

### Add to iPhone Home Screen

1. Open the app website in Safari.
2. Tap Share, then choose Add to Home Screen.
3. Launch the app from its new Home Screen icon.

The website must be hosted over HTTPS for PWA installation and offline caching. The app is not yet a standalone iOS app distributed through the App Store.

### Run locally

Node.js must be installed. In PowerShell, from the project folder, run:

~~~powershell
node preview-server.js
~~~

Then open http://127.0.0.1:4173/ in a browser.

### Planned

- Account registration and subscription sync across devices.
- Actual local or Web Push notification delivery.
- An iPhone widget for upcoming charges.
- A standalone native iOS app.
