# MediFlow — поиск лекарств и наличия в аптеках (Кыргызстан)

Демо: **https://162-243-69-176.sslip.io**

![Каталог](docs/catalog.jpg)
![Главная](docs/main.jpg)

MediFlow (проект Medicine Access) помогает найти лекарство в Кыргызстане: поиск по названию и действующему веществу, наличие по аптекам с датой и источником подтверждения, а если препарата нет, можно оставить запрос.

**Что умеет**
- Каталог лекарств (импорт из государственного реестра ndb.med.kg) и список аптек с картой.
- Наличие по аптекам: статус, дата проверки, источник. Записи старше 7 дней показываются как «Требует повторной проверки».
- Запрос на поиск лекарства, если его нет в аптеках. Нужен только телефон, диагноз и документы не спрашиваются.
- ИИ-ассистент в чате: ищет лекарства и аптеки, даёт справку только по данным карточки препарата. Диагнозы, назначения и дозировки не даёт.
- Светлая и тёмная тема, админ-панель (скрыта от посетителей), заявки студентов.

> Данные в демо учебные: аптеки и наличие не являются реальными, на сайте постоянная плашка «Демо».

**Стек:** FastAPI + SQLAlchemy 2 + Pydantic v2 + JWT, PostgreSQL, React 19 + TypeScript + Vite + Tailwind CSS 4, Leaflet/OpenStreetMap, Docker Compose, Caddy (HTTPS), GitHub Actions (автодеплой).

Реализует разделы 5–9 ТЗ: каталог, поиск, аптеки, наличие с датой подтверждения, запросы пациентов, админка, студенческие заявки.

## Структура репозитория

```
app/          бэкенд (FastAPI): routers/, importers/, chat/ (ИИ-ассистент), ratelimit.py, config.py
migrations/   миграции базы (Alembic), alembic.ini в корне
tests/        автотесты бэкенда (pytest)
frontend/     фронтенд (React + Vite), собирается в nginx-контейнер
templates/    шаблоны CSV для импорта аптек и наличия
docker-compose.yml        локальный запуск (db, api, web)
docker-compose.prod.yml   продакшен (db, api, web, caddy)
Caddyfile                 HTTPS и проксирование
.github/workflows/        автодеплой
```

## Быстрый старт

### Вариант 1 — Docker (Postgres + API + сайт)
```bash
cp .env.example .env        # поменяйте SECRET_KEY и ADMIN_PASSWORD
docker compose up --build
docker compose exec api python -m app.seed      # демо-данные (по желанию)
```
- Сайт: http://localhost:3000 (nginx раздаёт сборку фронта и проксирует `/api` на сервис `api`).
- Swagger: http://localhost:3000/docs (в продакшене с `ENVIRONMENT=production` документация отключена).

### Вариант 2 — локально
Бэкенд:
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # для SQLite: DATABASE_URL=sqlite:///./medicine_access.db
python -m app.migrate       # создать или обновить таблицы (миграции Alembic)
uvicorn app.main:app --reload
python -m app.seed          # демо-данные; --reset пересоздаёт их
```
Фронтенд (в другом терминале):
```bash
cd frontend
npm ci
npm run dev                 # http://localhost:5173
```
В режиме разработки Vite проксирует `/api/*` на `http://localhost:8000` (`vite.config.ts`), CORS настраивать не нужно. Другой адрес бэкенда: переменная `VITE_PROXY_TARGET`.

- Swagger: http://localhost:8000/docs (кнопка **Authorize**: логин = email админа).
- Админ создаётся автоматически при старте из `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
- Тесты: `pytest` (SQLite in-memory, 75 тестов); фронтенд: `cd frontend && npm test` (vitest).

## Эндпоинты

| Метод | URL | Доступ | Назначение |
|---|---|---|---|
| GET | `/api/medicines?q=&dosage_form=&region=&page=&page_size=` | публично | Каталог, поиск, пагинация (`{items,total,page,page_size}`). С `region` — только препараты с записями о наличии в аптеках региона, статус считается по ним |
| GET | `/api/medicines/search?q=&limit=` | публично | Быстрый поиск (подсказки), массив |
| GET | `/api/medicines/{id}` | публично | Карточка |
| GET | `/api/pharmacies?region=&verified=&with_coordinates=` | публично | Аптеки / точки для карты |
| GET | `/api/availability?medicine_id=` | публично | Наличие по аптекам |
| POST | `/api/requests` | публично | Запрос на поиск лекарства → 201, статус `new` |
| POST | `/api/student-applications` | публично | Заявка студента |
| GET | `/api/regions` | публично | Список регионов для формы |
| GET | `/api/chat/status` | публично | Включён ли ИИ-ассистент |
| POST | `/api/chat` | публично | Вопрос ассистенту (лимиты по IP и в сутки) |
| POST | `/api/auth/login` | — | JSON `{email,password}` → `{access_token}` (5 попыток за 15 минут) |
| POST | `/api/auth/token` | — | То же, form-data (для Swagger Authorize) |
| GET | `/api/auth/me` | admin | Текущий пользователь |
| GET | `/api/admin/requests?status=&region=&q=&page=` | admin | Список запросов |
| PATCH | `/api/admin/requests/{id}` | admin | `{"status": "..."}` |
| POST/PATCH | `/api/admin/medicines[/{id}]` | admin | Добавить / изменить лекарство |
| POST/PATCH | `/api/admin/pharmacies[/{id}]` | admin | Добавить / изменить аптеку |
| POST | `/api/admin/availability` | admin | Upsert наличия (201 создано / 200 обновлено) |
| POST | `/api/admin/import/pharmacies?dry_run=` | admin | Загрузка аптек из CSV (по умолчанию `dry_run=true`, только проверка) |
| POST | `/api/admin/import/availability?dry_run=` | admin | Загрузка наличия из CSV (то же) |
| GET/PATCH | `/api/admin/student-applications[/{id}]` | admin | Студенческие заявки |

Админские запросы: заголовок `Authorization: Bearer <token>`. Все маршруты `/api/admin/*` защищены JWT.

## Фронтенд

### Страницы

| Путь | Страница |
|---|---|
| `/` | Главная: поиск, «Как это работает», «Не нашли лекарство?», о проекте, контакты |
| `/catalog?q=&form=&region=&page=` | Каталог: поиск, фильтры по региону и форме выпуска, пагинация, состояния загрузки/пусто/ошибка |
| `/medicines/:id?region=` | Карточка: данные препарата, наличие по аптекам с датой проверки, фильтр по региону (из каталога приходит выбранный), карта |
| `/request` | Форма запроса (препарат, количество, регион, телефон, комментарий) с валидацией |
| `/pharmacies` | Список аптек + карта (только аптеки с корректными координатами) |
| `/about` | О проекте, ограничения, партнёрство |
| `/students` | Студенческая программа и форма заявки |
| `/admin/*` | Админ-панель (только для admin): запросы, лекарства, аптеки, наличие, студ. заявки |

### Переменные окружения фронтенда (`frontend/.env.example`)

| Переменная | Назначение |
|---|---|
| `VITE_API_URL` | Адрес API. Пусто — тот же домен (`/api`) |
| `VITE_PROXY_TARGET` | Куда dev-сервер проксирует `/api` (по умолчанию `http://localhost:8000`) |
| `VITE_AVAILABILITY_STALE_DAYS` | Срок актуальности наличия для подсказок в UI (= `AVAILABILITY_STALE_DAYS` бэкенда) |
| `VITE_ADMIN_PATH` | Путь админ-панели (по умолчанию `admin`). Задаётся при сборке |

Сборка: `npm run build` (проверка типов и сборка в `dist/`). Если фронтенд и API на разных доменах, соберите с `VITE_API_URL=https://api.example.kg` и добавьте домен фронтенда в `CORS_ORIGINS` бэкенда. Если на одном домене (nginx, как в Docker), оставьте пустым.

### Админ-панель
Ссылок на админку нет в навигации: они видны только вошедшему администратору. Нестандартный `VITE_ADMIN_PATH` лишь не показывает вход ботам, это не защита (код фронта виден всем). Настоящая защита: JWT на бэкенде для всех `/api/admin/*` и ограничение попыток входа. Сайт не индексируется для админских страниц (`noindex`).

### Как фронтенд следует правилам ТЗ
- **«В наличии» только при свежей записи.** Используются `effective_status` и `is_stale` из `/api/availability`.
- **Демо-данные** (`is_demo = true`) помечены плашкой «ДЕМО»; на сайте постоянный баннер демо-версии; в попапах карты: «вымышленная аптека, препараты здесь не продаются».
- **Статус регистрации** показывается только вместе с источником (`source_note`).
- **Форма запроса** не спрашивает диагноз и документы; валидация совпадает с бэкендом (количество 1–10 000, телефон 9–15 цифр, комментарий ≤ 1000). Ошибки 422 разбираются по полям.
- **Админка** закрыта: токен проверяется через `/api/auth/me`, при 401 автоматический выход.
- Адаптивная вёрстка (телефон / планшет / ПК), видимый фокус, подписи полей, сообщения об ошибках. Светлая и тёмная тема: кнопка в шапке, выбор запоминается, по умолчанию берётся настройка системы.

### Структура `frontend/src`
```
api/         client.ts (axios, токен, разбор ошибок), api.ts (все эндпоинты), types.ts (схемы бэкенда)
auth/        AuthContext, вход администратора
components/  Layout, SearchBar, MedicineCard, PharmacyMap (Leaflet, грузится лениво), ChatWidget, ThemeToggle, ui
lib/         форматирование, статусы, валидация, тема (theme.ts), путь админки (adminPath.ts), хуки
pages/       публичные страницы и admin/
```

## ИИ-ассистент (чат на сайте)

Плавающий чат ищет лекарства и аптеки по данным сервиса и даёт справку **только по полям карточки препарата** (без диагнозов, назначений и дозировок). Наличие сообщает со статусом, датой проверки и источником. При признаках неотложного состояния советует вызвать скорую (103 или 112).

Включается переменными окружения (без `LLM_API_KEY` чат выключен, виджет на сайте не показывается):

| Переменная | Значение |
|---|---|
| `LLM_PROVIDER` | `anthropic` (Claude, по умолчанию) или `openai` (любой OpenAI-совместимый API: Groq, OpenRouter, Qwen и др.) |
| `LLM_API_KEY` | ключ провайдера (только в `.env` на сервере, не в git) |
| `LLM_MODEL` | для `anthropic` по умолчанию `claude-haiku-5-5`; для `openai` обязательна |
| `LLM_BASE_URL` | только для `openai`: адрес API, например `https://api.groq.com/openai/v1` |
| `CHAT_RATE_LIMIT_REQUESTS` / `CHAT_RATE_LIMIT_WINDOW_SECONDS` | лимит на один IP (по умолчанию 20 за 600 с) |
| `CHAT_DAILY_LIMIT` | всего запросов в сутки (по умолчанию 500), защита бюджета |

### Защита запросов пациентов от спама

`POST /api/requests` ограничен по IP, по номеру телефона (номер в любом формате считается одним) и общим суточным лимитом; при превышении API отвечает 429 с `Retry-After`. Невалидные запросы лимит не тратят. На фронтенде: скрытое поле-ловушка для ботов (`website`, заполненное отклоняется сервером), запрет отправки быстрее 3 секунд после открытия формы и блокировка кнопки с обратным отсчётом после 429.

| Переменная | Назначение |
|---|---|
| `REQUEST_RATE_LIMIT_IP` / `REQUEST_RATE_LIMIT_IP_WINDOW_SECONDS` | запросов с одного IP (по умолчанию 5 за 600 с) |
| `REQUEST_RATE_LIMIT_PHONE` / `REQUEST_RATE_LIMIT_PHONE_WINDOW_SECONDS` | запросов на один телефон (по умолчанию 3 за 3600 с) |
| `REQUEST_DAILY_LIMIT` | всего запросов в сутки (по умолчанию 1000) |

В демо используется модель `openai/gpt-oss-120b` через Groq. Бот вызывает два инструмента (поиск лекарств и наличие по аптекам), история диалога хранится на клиенте, сервер не хранит переписку.

## Импорт каталога из государственного реестра (ndb.med.kg)

```bash
docker compose up -d --build                                              # пересобрать образ с импортёром
docker compose exec api python -m app.importers.ndb --limit 200 --dry-run # проба: скачать и показать, в базу не писать
docker compose exec api python -m app.importers.ndb --limit 200           # проба с записью
docker compose exec api python -m app.importers.ndb                       # полный импорт (~5000 строк, несколько минут)
```
- Из реестра берутся: торговое название, МНН, форма, производитель, номер РУ, статус. **Дозировки в реестре нет**, `strength` остаётся `null`.
- Одинаковые строки реестра (разные внутренние id при тех же названии/МНН/форме/производителе/РУ) сворачиваются в одну запись.
- Импорт идемпотентен: повторный запуск обновляет записи. Поля, которые правились вручную (`strength`, `description`), не перезаписываются.
- Статус из реестра («Действует» и т.п.) сохраняется как есть в `registration_status`; записи не отбрасываются.
- Запросы идут по одному с паузой (`--delay`, по умолчанию 1 с). Можно прервать Ctrl+C, загруженное сохранится.
- Для импортированных записей `registration_status` заполнен, `source_note` содержит адрес реестра и дату загрузки.
- Перед публичным запуском сверьте условия использования данных реестра (ТЗ §13).

## Импорт аптек и наличия из CSV

Шаблоны: `templates/pharmacies.csv`, `templates/availability.csv` (UTF-8; разделитель `,` или `;`, как сохранит Excel). Описание колонок: в начале `app/importers/inventory_csv.py`.

**Через Swagger (проще всего):** `POST /api/admin/import/pharmacies` → выбрать файл → Execute. По умолчанию `dry_run=true`: покажет, что будет создано и какие строки с ошибками, но ничего не запишет. Всё устраивает: повторить с `dry_run=false`. Сначала аптеки, потом наличие.

**Через консоль:**
```bash
docker compose cp pharmacies.csv api:/app/pharmacies.csv
docker compose exec api python -m app.importers.inventory_csv pharmacies pharmacies.csv --dry-run
docker compose exec api python -m app.importers.inventory_csv availability availability.csv --report report.csv
```
- `source` в наличии **обязателен** («звонок», «визит», «фид аптеки»), виден в `GET /api/availability`.
- Препарат указывается названием, номером РУ или `medicine_id`. Если в реестре несколько записей с одним названием, строка не записывается, а в отчёте перечислены кандидаты (id, форма, производитель, РУ): подставьте нужный `medicine_id` и загрузите снова.
- Повторная загрузка обновляет записи, дублей не будет. Корректные строки записываются, даже если другие с ошибками.
- Адреса аптек в файле и в базе не должны содержать скрытых символов и переносов строк, иначе аптека не найдётся при импорте наличия.

## Демо-данные

`python -m app.seed --purge` удаляет только записи с `is_demo=true` и наличие, связанное с ними. Реальные записи и запросы пациентов не трогаются (`--reset` тоже безопасен: пересоздаёт только демо).

## Продакшен

- `docker-compose.prod.yml`: `db` (PostgreSQL), `api`, `web` (nginx со сборкой фронта) и `caddy` (HTTPS, Let's Encrypt). Настройки и секреты лежат в `.env` на сервере и в репозиторий не попадают.
- Автодеплой: push в `main` запускает GitHub Actions (`.github/workflows/deploy.yml`), который по SSH обновляет код и пересобирает контейнеры.
- Бэкапы: ночной `pg_dump` по cron в `~/backups` на сервере. Периодически скачивайте свежий дамп к себе.
- `ENVIRONMENT=production` отключает Swagger и OpenAPI-схему.

### Миграции базы (Alembic)
Схему базы ведут миграции в `migrations/versions/`. Контейнер `api` при каждом старте сначала выполняет `python -m app.migrate` (применяет новые миграции), затем запускает uvicorn; если миграция упала, API не стартует, а в `docker compose logs api` видна ошибка. Отдельных команд при деплое не нужно.

- **База, созданная до Alembic** (через `create_all`): при первом старте помечается начальной ревизией `0001` без изменений таблиц и данных. Если в ней не хватает колонок из старых обновлений (`manufacturer`, `registration_number`, `registry_key` у `medicines`, `source` у `inventory`), в логе `api` будет предупреждение «Схема базы расходится с моделями». Тогда добавьте их вручную, как раньше:
  ```sql
  ALTER TABLE medicines ADD COLUMN manufacturer VARCHAR(300);
  ALTER TABLE medicines ADD COLUMN registration_number VARCHAR(100);
  ALTER TABLE medicines ADD COLUMN registry_key VARCHAR(40) UNIQUE;
  CREATE INDEX ix_medicines_registration_number ON medicines (registration_number);
  ALTER TABLE inventory ADD COLUMN source VARCHAR(200);
  ```
  Выполнить: `docker compose exec db psql -U medicine -d medicine_access -c "<команда>"`.
- **Изменили модели** в `app/models.py`: создайте миграцию и проверьте сгенерированный файл (переименования колонок Alembic видит как удаление и добавление):
  ```bash
  alembic revision --autogenerate -m "add pharmacy email"   # нужна запущенная база с текущей схемой
  alembic upgrade head                                     # применить локально
  alembic downgrade -1                                     # откатить последнюю
  ```
- `tests/test_migrations.py` проверяет миграции на SQLite; с `TEST_POSTGRES_URL=postgresql+psycopg://...` (пустая тестовая база) ещё и на PostgreSQL.

## Особенности API (для фронтенда)

1. **Статус наличия.** В `/api/availability` у каждой записи два статуса: `availability_status` (что записали) и `effective_status` (**что показывать пользователю**). Поле `source` показывает, как подтверждено (звонок, визит…); `null` у старых записей. Если запись старше `AVAILABILITY_STALE_DAYS` (по умолчанию 7), `effective_status = "unknown"`, `is_stale = true`. «В наличии» без свежей даты не показываем (ТЗ §7).
2. В каталоге и карточке `availability_status` сводный по аптекам (только свежие записи), `pharmacies_in_stock` показывает, сколько аптек подтвердили наличие.
3. **Демо-данные:** у лекарств и аптек есть `is_demo`. Если `true`, показывается плашка «Демонстрационные данные».
4. `registration_status` заполняется только вместе с `source_note`. Для лекарств из реестра приходят `manufacturer` и `registration_number`; `strength` может быть `null`.
5. **Форма запроса** (`POST /api/requests`): `requested_quantity` 1–10000, `region`, `contact_phone` (9–15 цифр, телефон нормализуется), `comment` ≤ 1000 и `medicine_name` **или** `medicine_id`. Лекарства может не быть в каталоге: тогда шлём только `medicine_name`. Ошибки валидации: 422 со списком полей (`detail[].loc`, `detail[].msg`).
6. Публичный ответ на создание запроса не возвращает телефон, только `id`, `status`, `created_at`.
7. CORS: адреса фронтенда в `CORS_ORIGINS`.

## Статусы
- Наличие: `in_stock`, `out_of_stock`, `on_request`, `unknown`
- Запросы: `new`, `under_review`, `found`, `not_available`, `closed`
- Студ. заявки: `new`, `under_review`, `accepted`, `rejected`

## Соответствие приёмке (ТЗ §9)
AC-02…AC-08 покрыты автотестами в `tests/test_api.py`; AC-10: поле `is_demo` и плашки в интерфейсе; AC-01, AC-09: на стороне фронтенда. Остальные тесты: админка и защита входа, защита запросов от спама, ИИ-ассистент (`tests/test_chat.py`).

## Известные ограничения MVP
- Rate limiting есть на логин и на чат ассистента (в памяти процесса). На `POST /api/requests` (защита от спама) его пока нет: добавить на Caddy/nginx или через slowapi.
- Нет политики хранения и удаления персональных данных (телефоны в запросах): нужен срок хранения и процедура удаления (ТЗ §8).
- Кабинет аптеки и регистрация пациентов не реализованы (роли `pharmacy`/`patient` заложены в модель).
- Кыргызский язык интерфейса пока не добавлен (в ТЗ «желательно»).
- Удаление лекарств и аптек не реализовано: в API нет таких эндпоинтов.
- Справка ассистента ограничена полями карточки препарата: показаний, противопоказаний и дозировок в данных нет.
- Перед публичным запуском нужны политика конфиденциальности и юридическая проверка (ТЗ §13).