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
- Тесты: `pytest` (SQLite in-memory, 38 тестов).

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
| GET/PATCH | `/api/admin/student-applications[/{id}]` | admin | Студенческие заявки |

Админские запросы: заголовок `Authorization: Bearer <token>`.

## Что важно знать фронтенду

1. **Статус наличия.** В `/api/availability` у каждой записи два статуса:
   `availability_status` — что записали, `effective_status` — **что показывать пользователю**.
   Если запись старше `AVAILABILITY_STALE_DAYS` (по умолчанию 7) — `effective_status = "unknown"`, `is_stale = true`
   → показывать «Требует повторной проверки». «В наличии» без свежей даты не показываем (ТЗ §7).
2. В каталоге и карточке `availability_status` — сводный по аптекам (только свежие записи), `pharmacies_in_stock` — сколько аптек подтвердили наличие.
3. **Демо-данные:** у лекарств и аптек есть `is_demo`. Если `true` — показывать плашку «Демонстрационные данные».
4. `registration_status` заполняется только вместе с `source_note` — показывать его только когда он не `null`.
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
