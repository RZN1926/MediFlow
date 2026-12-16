# Medicine Access — Backend (MVP)

FastAPI + SQLAlchemy 2 + Pydantic v2 + JWT. База: PostgreSQL (для локальной разработки можно SQLite).
Реализует разделы 6–9 ТЗ: каталог, поиск, аптеки, наличие с датой подтверждения, запросы пациентов, админка, студенческие заявки.

## Быстрый старт

### Вариант 1 — Docker (Postgres + API)
```bash
cp .env.example .env        # поменяйте SECRET_KEY и ADMIN_PASSWORD
docker compose up --build
docker compose exec api python -m app.seed      # демо-данные (по желанию)
```

### Вариант 2 — локально
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # для SQLite: DATABASE_URL=sqlite:///./medicine_access.db
uvicorn app.main:app --reload
python -m app.seed          # демо-данные; --reset пересоздаёт их
```

- Swagger: http://localhost:8000/docs  (кнопка **Authorize**: логин = email админа)
- Админ создаётся автоматически при старте из `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
- Тесты: `pytest` (SQLite in-memory, 53 теста).

## Эндпоинты

| Метод | URL | Доступ | Назначение |
|---|---|---|---|
| GET | `/api/medicines?q=&dosage_form=&page=&page_size=` | публично | Каталог, поиск, пагинация (`{items,total,page,page_size}`) |
| GET | `/api/medicines/search?q=&limit=` | публично | Быстрый поиск (подсказки), массив |
| GET | `/api/medicines/{id}` | публично | Карточка |
| GET | `/api/pharmacies?region=&verified=&with_coordinates=` | публично | Аптеки / точки для карты |
| GET | `/api/availability?medicine_id=` | публично | Наличие по аптекам |
| POST | `/api/requests` | публично | Запрос на поиск лекарства → 201, статус `new` |
| POST | `/api/student-applications` | публично | Заявка студента |
| GET | `/api/regions` | публично | Список регионов для формы |
| POST | `/api/auth/login` | — | JSON `{email,password}` → `{access_token}` |
| POST | `/api/auth/token` | — | То же, form-data (для Swagger Authorize) |
| GET | `/api/auth/me` | admin | Текущий пользователь |
| GET | `/api/admin/requests?status=&region=&q=&page=` | admin | Список запросов |
| PATCH | `/api/admin/requests/{id}` | admin | `{"status": "..."}` |
| POST/PATCH | `/api/admin/medicines[/{id}]` | admin | Добавить / изменить лекарство |
| POST/PATCH | `/api/admin/pharmacies[/{id}]` | admin | Добавить / изменить аптеку |
| POST | `/api/admin/availability` | admin | Upsert наличия (201 создано / 200 обновлено) |
| POST | `/api/admin/import/pharmacies?dry_run=` | admin | Загрузка аптек из CSV (по умолчанию `dry_run=true` — только проверка) |
| POST | `/api/admin/import/availability?dry_run=` | admin | Загрузка наличия из CSV (то же) |
| GET/PATCH | `/api/admin/student-applications[/{id}]` | admin | Студенческие заявки |

Админские запросы: заголовок `Authorization: Bearer <token>`.

## Импорт каталога из государственного реестра (ndb.med.kg)

```bash
docker compose up -d --build                                              # пересобрать образ с импортёром
docker compose exec api python -m app.importers.ndb --limit 200 --dry-run # проба: скачать и показать, в базу не писать
docker compose exec api python -m app.importers.ndb --limit 200           # проба с записью
docker compose exec api python -m app.importers.ndb                       # полный импорт (~5000 строк, несколько минут)
```
- Из реестра берутся: торговое название, МНН, форма, производитель, номер РУ, статус. **Дозировки в реестре нет** — `strength` остаётся `null`.
- Одинаковые строки реестра (разные внутренние id при тех же названии/МНН/форме/производителе/РУ) сворачиваются в одну запись.
- Импорт идемпотентен: повторный запуск обновляет записи. Поля, которые правились вручную (`strength`, `description`), не перезаписываются.
- Статус из реестра («Действует» и т.п.) сохраняется как есть в `registration_status`; записи не отбрасываются. В конце импорт печатает, какие статусы встретились.
- Запросы идут по одному с паузой (`--delay`, по умолчанию 1 с). Можно прервать Ctrl+C — загруженное сохранится.
- Для импортированных записей `registration_status` заполнен, `source_note` содержит адрес реестра и дату загрузки.
- Перед публичным запуском сверьте условия использования данных реестра (ТЗ §13).

### Обновление существующей базы
Колонки `manufacturer`, `registration_number`, `registry_key` в уже созданные таблицы сами не добавятся (нет Alembic). Либо `docker compose down -v` (сотрёт данные) и поднять заново, либо:
```sql
ALTER TABLE medicines ADD COLUMN manufacturer VARCHAR(300);
ALTER TABLE medicines ADD COLUMN registration_number VARCHAR(100);
ALTER TABLE medicines ADD COLUMN registry_key VARCHAR(40) UNIQUE;
CREATE INDEX ix_medicines_registration_number ON medicines (registration_number);
```
Для поля `source` в наличии (CSV-импорт):
```sql
ALTER TABLE inventory ADD COLUMN source VARCHAR(200);
```
Выполнить: `docker compose exec db psql -U medicine -d medicine_access -c "<команда>"`.

## Импорт аптек и наличия из CSV

Шаблоны: `templates/pharmacies.csv`, `templates/availability.csv` (UTF-8; разделитель `,` или `;` — как сохранит Excel).
Описание колонок — в начале `app/importers/inventory_csv.py`.

**Через Swagger (проще всего):** `POST /api/admin/import/pharmacies` → выбрать файл → Execute. По умолчанию `dry_run=true`: покажет, что будет создано и какие строки с ошибками, но ничего не запишет. Всё устраивает — повторить с `dry_run=false`. Сначала аптеки, потом наличие.

**Через консоль:**
```bash
docker compose cp pharmacies.csv api:/app/pharmacies.csv
docker compose exec api python -m app.importers.inventory_csv pharmacies pharmacies.csv --dry-run
docker compose exec api python -m app.importers.inventory_csv availability availability.csv --report report.csv
```
- `source` в наличии **обязателен** («звонок», «визит», «фид аптеки») — виден в `GET /api/availability`.
- Препарат указывается названием, номером РУ или `medicine_id`. Если в реестре несколько записей с одним названием, строка не записывается, а в отчёте перечислены кандидаты (id, форма, производитель, РУ) — подставьте нужный `medicine_id` и загрузите снова.
- Повторная загрузка обновляет записи, дублей не будет. Корректные строки записываются, даже если другие с ошибками.

## Демо-данные

`python -m app.seed --purge` удаляет только записи с `is_demo=true` и наличие, связанное с ними. Реальные записи и запросы пациентов не трогаются (`--reset` теперь тоже безопасен: пересоздаёт только демо).

## Что важно знать фронтенду

1. **Статус наличия.** В `/api/availability` у каждой записи два статуса:
   `availability_status` — что записали, `effective_status` — **что показывать пользователю**.
   Поле `source` — как подтверждено (звонок, визит…); `null` у старых записей.
   Если запись старше `AVAILABILITY_STALE_DAYS` (по умолчанию 7) — `effective_status = "unknown"`, `is_stale = true`
   → показывать «Требует повторной проверки». «В наличии» без свежей даты не показываем (ТЗ §7).
2. В каталоге и карточке `availability_status` — сводный по аптекам (только свежие записи), `pharmacies_in_stock` — сколько аптек подтвердили наличие.
3. **Демо-данные:** у лекарств и аптек есть `is_demo`. Если `true` — показывать плашку «Демонстрационные данные».
4. `registration_status` заполняется только вместе с `source_note` — показывать его только когда он не `null`. Для лекарств из реестра также приходят `manufacturer` и `registration_number`; `strength` у них может быть `null` (в реестре дозировки нет).
5. **Форма запроса** (`POST /api/requests`): `requested_quantity` 1–10000, `region`, `contact_phone` (9–15 цифр, телефон нормализуется),
   `comment` ≤ 1000, и `medicine_name` **или** `medicine_id`. Лекарства может не быть в каталоге — тогда шлём только `medicine_name`.
   Ошибки валидации — 422 со списком полей (`detail[].loc`, `detail[].msg`).
6. Публичный ответ на создание запроса не возвращает телефон — только `id`, `status`, `created_at`.
7. CORS: адреса фронтенда в `CORS_ORIGINS`.

## Статусы
- Наличие: `in_stock`, `out_of_stock`, `on_request`, `unknown`
- Запросы: `new`, `under_review`, `found`, `not_available`, `closed`
- Студ. заявки: `new`, `under_review`, `accepted`, `rejected`

## Соответствие приёмке (ТЗ §9)
AC-02…AC-08 покрыты автотестами в `tests/test_api.py`; AC-10 — поле `is_demo`; AC-01, AC-09 — на стороне фронтенда.

## Известные ограничения MVP
- Таблицы создаются через `create_all` — для продакшена подключить Alembic.
- Нет rate limiting на логин и на `POST /api/requests` (защита от спама) — добавить на nginx или через slowapi.
- Нет политики хранения/удаления персональных данных (телефоны в запросах) — нужен срок хранения и процедура удаления (ТЗ §8).
- Кабинет аптеки и регистрация пациентов не реализованы (роли `pharmacy`/`patient` заложены в модель).
- Тесты прогонялись на SQLite; на PostgreSQL проверьте запуск через docker compose.
- Перед публичным запуском нужны HTTPS, политика конфиденциальности и юридическая проверка (ТЗ §13).

## ИИ-ассистент (чат на сайте)

Плавающий чат ищет лекарства и аптеки по данным сервиса и даёт справку **только по полям карточки препарата**
(без диагнозов, назначений и дозировок). Наличие он сообщает со статусом, датой проверки и источником.

Включается переменными окружения (без `LLM_API_KEY` чат выключен, виджет на сайте не показывается):

| Переменная | Значение |
|---|---|
| `LLM_PROVIDER` | `anthropic` (Claude, по умолчанию) или `openai` (любой OpenAI-совместимый API, например Qwen у провайдера) |
| `LLM_API_KEY` | ключ провайдера |
| `LLM_MODEL` | для `anthropic` по умолчанию `claude-haiku-5-5`; для `openai` обязательна |
| `LLM_BASE_URL` | только для `openai`: адрес API, например `https://.../v1` |
| `CHAT_RATE_LIMIT_REQUESTS` / `CHAT_RATE_LIMIT_WINDOW_SECONDS` | лимит на один IP (по умолчанию 20 за 600 с) |
| `CHAT_DAILY_LIMIT` | всего запросов в сутки (по умолчанию 500), защита бюджета |

Эндпоинты: `GET /api/chat/status`, `POST /api/chat` (`{"messages": [{"role": "user", "content": "..."}]}`).
