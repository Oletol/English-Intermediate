# General English · Intermediate

Интерактивная рабочая тетрадь для индивидуальных занятий по общему английскому (уровень Intermediate).
Сайт на GitHub Pages, данные студентов и ключи — в Firebase. Оформление в цветах и с символикой канала
«Чердак» (t.me/engattic), устройство страниц — как в курсе English for Administrators.
Устройство и логика безопасности — в [ARCHITECTURE.md](ARCHITECTURE.md).

## Структура

- `docs/` — публичный сайт: `index.html` (тетрадь студента), `teacher.html` (Teacher's Edition),
  `css/course.css` (стили), `css/fonts.css` и `fonts/` (шрифты Onest, Literata, JetBrains Mono с лицензиями OFL),
  `img/` (логотип «Чердака»), `js/` (код), `data/vocab-levels.json` (уровни слов), `media/u1/` (картинки и аудио юнита),
  `js/vendor/ort/` и `models/whisper-base-en/` (программа, которая превращает запись речи в текст, около 90 МБ).
- `content-private/` — содержание курса с ключами (`course.json`) и сценарии аудио. В репозиторий не попадает
  (строка в `.gitignore`, не удалять).
- `firestore.rules` — правила базы данных (вставляются в консоль Firebase).
- `tests/` — автоматические тесты.

## Настройка Firebase (один раз, около 30 минут)

### Шаг 1. Новый проект
1. Открыть https://console.firebase.google.com и нажать **Create a new Firebase project**.
   Название, например, `english-intermediate`. Google Analytics можно выключить. Тариф Spark (бесплатный).
2. На главной странице проекта нажать значок **`</>`** (Web). Название приложения любое,
   галочку Firebase Hosting **не** ставить. Нажать **Register app**.
3. Скопировать весь фрагмент с `const firebaseConfig = { … }` и прислать Claude
   (или вставить вместо заглушки в `docs/js/firebase-config.js`, строки `apiKey`… `appId`).

### Шаг 2. Вход по почте и паролю
1. Слева **Build**, затем **Authentication**, кнопка **Get started**.
2. Вкладка **Sign-in method**, строка **Email/Password**: включить **только первый** переключатель, **Save**.
3. По желанию: вкладка **Templates**, значок карандаша внизу, язык *Russian* (письма о сбросе пароля будут на русском).

### Шаг 3. База данных
1. **Build**, затем **Firestore Database**, **Create database**.
2. Edition: **Standard**. Регион: `europe-west3 (Frankfurt)`. Режим: **Start in production mode**. **Create**.
3. Вкладка **Rules**: в VS Code открыть `firestore.rules`, Cmd+A, Cmd+C; в консоли выделить всё, Cmd+V, **Publish**.
   Первая строка `rules_version = '2';` — это версия синтаксиса, а не номер наших правил.

### Шаг 4. Аккаунт преподавателя
1. **Authentication**, вкладка **Users**, **Add user**: своя почта и пароль. Скопировать **User UID**.
2. **Firestore Database**, вкладка **Data**, **+ Start collection**. Collection ID: `teachers`, **Next**.
3. Document ID: вставить UID. Поле: `name`, тип `string`, значение — своё имя. **Save**.

### Шаг 5. Публикация на GitHub (VS Code)
1. Открыть папку курса в VS Code (File, Open Folder), слева **Source Control**, кнопка **Initialize Repository**.
2. Ввести сообщение (например, `Start`), **Commit**, затем **Publish Branch**, выбрать **public repository**,
   имя `English-Intermediate`.
3. Перед публикацией проверить, что в списке файлов **нет** `content-private`.

### Шаг 6. GitHub Pages
1. На GitHub в репозитории: **Settings**, слева **Pages**.
2. Source: **Deploy from a branch**, Branch: `main`, папка `/docs`, **Save**.
3. Через 2–3 минуты сайт будет по адресу `https://oletol.github.io/English-Intermediate/`.

### Шаг 7. Разрешить вход с сайта
**Authentication**, вкладка **Settings**, **Authorized domains**, **Add domain**: `oletol.github.io`.

### Шаг 8. Первый запуск
1. Открыть `…/English-Intermediate/teacher.html`, войти.
2. **Groups & students**: создать группу. Для индивидуальных занятий удобно завести отдельную группу
   на каждого студента (например, `Anna`), тогда юниты и результаты открываются каждому отдельно.
   Код группы сообщить студенту — он вводит его при регистрации.
3. **Course content**: **Import**, выбрать `content-private/course.json`.
4. **Access & results**: открыть Unit 1 для группы.

## Как обновлять

- Изменился код или файлы в `docs/`: Source Control, сообщение, **Commit**, **Sync Changes**.
- Изменился `content-private/course.json`: подождать 2–3 минуты после Sync, в Teacher's Edition Cmd+Shift+R,
  **Course content**, выбрать `content-private/course.json`, **Import**.
- Изменился `firestore.rules`: вставить в Firebase, вкладка Rules, **Publish**.
- Студентам: Cmd+Shift+R, чтобы увидеть новое.

## Игра: персонаж, таланты, квесты

- **Включение.** Опубликовать новый `firestore.rules` (вкладка Rules, **Publish**) и отправить сайт на GitHub.
  Пока правила не опубликованы, раздел Hero у студента скрыт, курс работает как раньше. Импортировать `course.json` заново не нужно.
- **Таланты.** Ранг открывается, когда герой дошёл до нужного уровня или студент выполнил нужное число упражнений (засчитываются
  те, где верно не меньше 60%). Ещё нужно очко таланта: одно за уровень и одно за победу в тесте юнита (70%).
- **Темп** рассчитан на 10 и больше юнитов: с 16-го уровня цена уровня не растёт (`levelCost`), обычный студент после Unit 1 на 6-м уровне,
  после Unit 5 на 16-м, после Unit 10 на 26-м. Раздел засчитан, когда проверено 80% его упражнений (`CHAPTER_PART`).
- **Герои.** Их восемь: два эльфа, маги, драконы (Dragonkin) и лисы (Foxfolk). Список разрешённых героев есть и в `firestore.rules`,
  поэтому после добавления героя правила нужно опубликовать заново (вкладка Rules, **Publish**), и только потом отправить сайт на GitHub.
- **Вещи, питомцы, маунты** покупаются: нужен и уровень, и золото. Золота хватает меньше чем на половину вещей. Маунта можно получить
  и за пройденные эпизоды.
- **Обсуждения и устные задания** с отметкой Done засчитываются, когда проверено упражнение перед ними или поставлена дата Done in class.
- **Опыт** приходит только за упражнения, которые проверил преподаватель. Если скрыть результат, опыт за него исчезнет.
- **Teacher's Edition, Heroes:** уровни и слабые места группы, очки за речь, свои квесты, разрешение выбрать персонажа заново.
- **Герой на виду.** В шапке у студента портрет, уровень и полоска опыта (клик открывает My Hero). У каждого раздела иконка таланта,
  под заголовком – сколько осталось до следующего ранга. После проверки студент видит сообщение вроде «+35 XP, 4 more exercises to Rune Craft II»;
  если студента не было на сайте, оно появится при следующем входе (в том же браузере).
- **Строка над упражнением** у студента: какой талант оно развивает, сколько опыта можно получить (после проверки – сколько получено)
  и когда задано на дом (дата Homework set, пока не стоит Done in class).
- **Картинки талантов и наград:** `docs/img/game/talents.webp` (3 в ряд, один ряд на раздел, номер места – `icon` в `game-config.js`),
  `rewards.webp` (щит уровня, ключ, свиток, сундуки) и `coin.webp`.
- **Карта** (My Hero, Map): 12 мест на `map.webp`, по одному на юнит учебника в порядке `order`. Названия мест и координаты полян – `PLACES`.
- **Хранитель юнита** ждёт студента на итоговом тесте; виден на карте и в квестах у теста. Новый хранитель: строка в `GUARDIANS` и картинка `guardian-<юнит>.webp`.
- **Питомцы растут:** взрослыми становятся, когда герой на 5 уровней выше уровня питомца (`PET_GROWS`, `GROWN`).
- **Локации и доспехи:** `scene-*.webp` (маленькие картинки для магазина – `scenes.webp`, порядок как в `SCENES`), `armour-amethyst.webp` и `armour-ember.webp`
  (места деталей на листе – `ARMOUR` в `hero-view.js`).
- **Student view** (кнопка внизу слева в Teacher's Edition): страница глазами студента, выбранного вверху в списке Student.
  Обновляется сразу, ничего не записывает в базу.
- **Названия, цены, уровни и награды** собраны в `docs/js/game-config.js`. Ключи (`key`, `id`) менять нельзя, тексты можно.
- **Новые упражнения** сами попадают в таланты по разделу и названию. Чтобы задать талант вручную, в `course.json` у упражнения
  указать `"skill"` (`vocab`, `grammar`, `reading`, `writing`) и при желании `"branch"` (`phrases`, `forms`, `tenses`, `patterns`, `detail`, `story`).
- Тесты: `node --test tests/game.test.mjs`, `node tests/hero.e2e.mjs`, `node tests/view.e2e.mjs`.

## Разделы Unit 1, обсуждения и кнопка Done

- **Содержание** собирают скрипты `content-private/build/`: `u1_b2_1_vocabulary.py`, `u1_b2_2_vocabulary2.py`, `u1_b2_3_grammar.py`,
  `u1_b2_4_skills.py`, `u1_b2_5_even_options.py`, `discussions.py` (в этом порядке, они меняют `course.json`). После них `check_choices.py`
  проверяет, что варианты в множественном выборе примерно одной длины. Тексты аудио: `u1_b2_scripts.py`, озвучка: `make_audio.py`.
- **После каждого упражнения** стоит блок `{"type": "discussion", "id", "for": "<id упражнения>", "title", "questions": [3–4 вопроса]}`.
  Вопросы без упражнения: `"task": true` вместо `"for"`, у них есть свои даты Done in class и Homework set.
- **Done** нажимает студент, дата хранится в его ответах: `submissions.answers[id] = {done: "2026-12-23"}`. Повторный щелчок отменяет отметку.
  Преподаватель видит отметки под вопросами, в **Analytics** (по студентам и разделам) и в **Student work**.
- **Старые упражнения** (`"old": true`) остаются в файле, чтобы не пропали ответы. Студент видит старое упражнение, только если уже отвечал в нём;
  в баллы и статистику они не входят.
- **Speaking:** блок `{"type": "speaking", "id", "label", "sec", "transcribe": "<id упражнения>"}` – таймер и запись. Звук остаётся в браузере студента,
  Transcribe превращает его в текст на компьютере студента; сохраняется только текст и измерения (`answers._speech`).
- В пропусках: `"choices": [...]` – выбор из списка, `"inline"` – связный текст, где `{{1}}` – место пропуска.
- Тест: `node tests/materials.e2e.mjs`.

## Итоговый тест юнита

- Тест Unit 1 собирает `content-private/build/u1_b2_6_test.py`: 60 вопросов, 75 минут (`minutes`), все проверяются автоматически.
  Открывать: Teacher's Edition, **Tests**, **Open for the group**; потом **Check & show results**. Сценарий записи и ключи: **Details**, «Questions with keys».
- Запись для аудирования кладётся в `docs/media/u1/u1-test-listening.mp3`. Если её нет на сайте, перед открытием теста появится предупреждение.
- В `tests[].exercises` кроме упражнений можно ставить тексты, картинки, `audio` и `teacher-note` (заметку студенты не получают).
- Хранительница юнита на карте в My Hero показывает кнопку к тесту, пока он открыт; 70% и выше – победа.
- Проверка: `node tests/unit-test.e2e.mjs`.

## Даты занятий

Над каждым упражнением в Teacher's Edition есть поля **Done in class** и **Homework set** (для выбранной группы).
«Dates for this page» ставит дату сразу всем упражнениям страницы, у которых её ещё нет. Все даты по дням: **Lesson dates**.
Хранятся в `groups/{gid}.dates[unitId][exId] = { done, set }`; на странице студента не показываются.

## Лимиты бесплатного тарифа

Firestore: 50 000 чтений и 20 000 записей в день, 1 ГБ. Юнит — до 1 МБ текста (картинки лежат отдельно в `docs/media`).
Файлы на GitHub Pages публичны: до 100 МБ на файл, до 1 ГБ на сайт.

## Локальный запуск и тесты

`python3 -m http.server 5055 -d docs`, затем `node tests/ui.e2e.mjs` (Playwright, Firebase подменяется заглушкой).
Тесты правил запускаются на GitHub Actions.

## Лицензии

Программа распознавания речи Whisper base.en (OpenAI, MIT), экспорт sherpa-onnx (Apache 2.0), onnxruntime-web (MIT).
Аудио Unit 1 озвучено программой Kokoro (Apache 2.0).
Шрифты Onest, Literata, JetBrains Mono — SIL Open Font License 1.1 (тексты лицензий в `docs/fonts/<шрифт>/LICENSE`).
