# Telegram Digest

## Русский

Плагин CanvasTTY: виджет HOME с выжимкой свежих постов из публичных Telegram-каналов. Посты забирает сервис плагина, выжимку делает ваш локальный агент (Claude или Codex).

**Требования:** установленный и авторизованный `claude` или `codex` в PATH.

**Установка:** Настройки → Плагины → установить по адресу `https://github.com/tab11pm/canvastty-telegram-digest`.

**Доверие:** Настройки → Агенты → Нативный код расширений — разрешите код плагина.

**Виджет:** Оформление → Состав HOME, добавьте «Telegram Digest» под часами, размер 12 × 4.

**Настройки:** каналы, инструкция для агента, выбор агента и расписание (ежедневный запуск) — в окне «Telegram Digest settings».

> Codex работает в режиме «только чтение»: текст постов может заставить его прочитать ваши файлы и вывести их в выжимку. Сети у него нет.

**Ограничения:** только публичные каналы с веб-превью; не больше 20 каналов; инструкция до 500 символов; при первом запуске берутся посты за последние 24 часа, не больше 10 на канал.

**Разработка:** `npm test`

## English

A CanvasTTY plugin: a HOME widget with a digest of recent posts from public Telegram channels. The plugin service fetches the posts; your local agent (Claude or Codex) writes the summary.

**Requirements:** `claude` or `codex` installed, logged in and on PATH.

**Install:** Settings → Plugins → install from `https://github.com/tab11pm/canvastty-telegram-digest`.

**Trust:** Settings → Agents → Native extension code — allow the plugin code.

**Widget:** Appearance → HOME layout, add "Telegram Digest" under the clock at 12 × 4.

**Settings:** channels, agent instruction, agent choice and schedule (daily run) are in the "Telegram Digest settings" window.

> Codex runs read-only: post text can make it read your files and print them into the digest. It has no network.

**Limits:** public channels with web preview only; at most 20 channels; instruction up to 500 characters; the first run takes posts from the last 24 h, at most 10 per channel.

**Development:** `npm test`
