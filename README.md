# D&D-платформа

Основа проекта на Django. Модели и миграции находятся в приложениях `accounts` и `game`.

## Главная страница

Интерактивная заставка на React и Three.js находится в `frontend/`. Три острова и их описания служат демонстрационным наполнением. При недоступном WebGL открывается каталог.

Для работы только с интерфейсом нужен Node.js 24. Выполни из корня репозитория и открой адрес, который напечатает Vite.

```powershell
cd frontend
npm ci
npm run dev
```

`npm run build` собирает страницу в `frontend/dist/`. Локальный сервер Django отдаёт эту сборку по адресу `http://127.0.0.1:8000/`. Docker собирает фронтенд автоматически.

Вход в профиль использует существующие учётные записи Django. Для первой локальной учётной записи можно выполнить `docker compose exec web python manage.py createsuperuser`. Для проверки входа через Vite нужен запущенный Django на порту 8000.

Фон `frontend/src/assets/clouds.webp` создан встроенным ImageGen.

На острове «Последний прилив» используется [Sea House](https://sketchfab.com/3d-models/sea-house-bc4782005e9646fb9e6e18df61bfd28d) от Alena Shek по лицензии [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Для карты удалён фон диорамы, упрощена геометрия, сжаты текстуры и изменена прозрачность материалов. Модель развёрнута фасадом к камере и подогнана по масштабу.

Локальный пример «Последний оплот» использует адаптацию [The Last Stronghold](https://sketchfab.com/3d-models/the-last-stronghold-animated-6b4ac951cefb43a791b2bd084b53a201) от Conrad Justin с лицензией [Sketchfab Standard](https://sketchfab.com/licenses). Compose читает файл `data/local-models/stronghold.glb` из локальной папки. При выборе острова включается анимация. Если файла нет, карта показывает временную крепость.

Левый остров «Пекарь и мост» использует адаптацию [Baker and the Bridge](https://sketchfab.com/3d-models/baker-and-the-bridge-da3f6e7b85ed44b7aa8bb5571e365abc) от Conrad Justin с той же лицензией. Compose читает её из `data/local-models/baker-and-the-bridge.glb`. Геометрия упрощена, текстуры сжаты с сохранением прозрачности.

<details>
<summary>Промпт для фона</summary>

Create a cinematic 16:9 dark fantasy videogame landing screen BACKGROUND IMAGE ONLY. No text, no logos, no lettering. The viewer is suspended inside an immense bank of slate black and desaturated blue-green storm clouds, dreamlike photographed volumetric atmosphere, with a very faint icy jade / pale mint glow in the middle-right suggesting a hidden opening through the mist. Absolutely no islands, land, characters, buildings or recognizable objects. Clouds crop into foreground on right, across bottom and top; dense cloud billows outlined with subtle teal edging, sensitive chiaroscuro with lighter silver-teal only around the inner edges toward center-right. Intentionally very dark and low contrast in the left half and the middle so pale webpage text laid over it will read. Palette almost black #080d10, dark teal, cool sage, no saturated blue or violet. Film still, realistic soft fine grain, dramatic depth, polished seamless broad composition.

</details>

## Docker

Для локальной разработки запусти из корня репозитория.

```powershell
docker compose up --build
```

Compose поднимает PostgreSQL 17, дожидается готовности БД и применяет миграции Django. PostgreSQL и загруженные файлы хранятся в отдельных томах. Сервер разработки слушает `127.0.0.1:8000`. Для изменения порта задай `DND_WEB_PORT`. Параметры БД можно переопределить через `POSTGRES_DB`, `POSTGRES_USER` и `POSTGRES_PASSWORD` до создания тома.

```powershell
docker compose exec web python manage.py test
```

## Проверка без Docker

Установи зависимости в виртуальное окружение Python 3.12 или новее. При отсутствии `POSTGRES_HOST` Django использует SQLite.

```powershell
python -m pip install -r requirements.txt
New-Item -ItemType Directory -Path data -Force | Out-Null
python manage.py migrate
python manage.py test
```

Локальный файл Django создаётся по пути `data/django.sqlite3`. Ранний файл `data/dnd.sqlite` остаётся на диске отдельно, если ранее был создан. В исходной локальной базе на момент перехода были только схема и справочник навыков.

## Модели

| Модели | Назначение |
| --- | --- |
| `CustomUser` | Учетная запись Django с отображаемым именем. |
| `Adventure` | Сюжет, аннотация, время публикации и ссылка на обзорную модель. Для каталога используй `Adventure.objects.published()`. |
| `Party`, `PartyPlayer` | Сюжет партии, один ведущий, список игроков и код приглашения. Используй `party.join(user)` для вступления. |
| `Character` | Владелец, описание игрока, черновик листа, боевые показатели, внешность, личность и монеты. `character.assign_to_party(membership)` привязывает лист к партии владельца. При удалении записи игрока лист сохраняется. |
| Модели листа | Классы и уровни, шесть характеристик, 18 навыков, спасброски, владения и языки, атаки, снаряжение и сокровища, особенности, заметки, заклинания и ячейки. Скорость хранится в футах, рост в сантиметрах, вес в килограммах. |
| `ModelAsset` | Исходный GLB/glTF, отдельный GLB для превью, статус, ошибка и отчёт обработки. Та же модель данных используется для обзора приключения и аватара персонажа. |

Методы моделей рассчитывают модификаторы характеристик и бонусы спасбросков и навыков. Для бонусов предусмотрены ручные значения. Проверки принадлежности листа игроку и пересечения ролей используют методы и валидацию Django. Для прямых записей через ORM вызывай `full_clean()` перед сохранением.

Для подключения сжатия ориентиром служат `projects/native_compression.py` и `native/glb_compressor/` в соседнем `django-boilerplate`. Текущая версия охватывает хранение данных и миграции.
