# Event Tracker Live

Веб-приложение для интерактивного сопровождения прямых трансляций.

## Запуск

Запустить проект одной командой:

```bash
docker-compose up --build
```

После старта:
- Frontend: `http://localhost:5173`
- Backend (API): `http://localhost:8000`

## Как тестировать эндпоинты

1. Создать событие (админ/тест):

```bash
curl -X POST http://localhost:8000/admin/event ^
  -H "Content-Type: application/json" ^
  -d "{\"event_type\":\"goal\"}"
```

2. Отправить клик пользователя:

```bash
curl -X POST http://localhost:8000/click ^
  -H "Content-Type: application/json" ^
  -d "{\"user_id\":1,\"timestamp\":$(($(date +%s%3N)))}"
```

В PowerShell (если `curl` установлен):

```powershell
$ts = [int64]((Get-Date).ToUniversalTime() - [datetime]'1970-01-01').TotalMilliseconds
curl -Method POST "http://localhost:8000/click" -H "Content-Type: application/json" -Body ("{""user_id"":1,""timestamp"":$ts}")
```

3. Получить лидборд:

```bash
curl http://localhost:8000/leaderboard
```

## Логика начисления

Очки начисляются, если клик попал в окно `±2 секунды` от `actual_time` события.

Формула:
- `points = max(0, 100 - (diff_ms / 10))`

## Примечание про Redis

Redis используется как опциональный быстрый кэш лидборда. Если переменная окружения
`REDIS_URL` не задана, приложение работает только через PostgreSQL.

