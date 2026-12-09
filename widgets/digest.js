const host = window.CanvasTTYPlugin;
const $ = (id) => document.getElementById(id);
const COPY = {
  ru: {
    title: "Telegram-выжимка", all: "Все каналы", unavailable: "недоступен", summary: "Выжимка",
    busy: "Делаю выжимку…", none: "Новых постов нет", media: "(медиа без текста)",
    kept: "посты сохранены, выжимка будет при следующем запуске", settings: "Открыть настройки",
    news: (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "новый" : "новых"}`, digestAt: "выжимка", loading: "Загрузка…",
    "no-channels": "Каналов пока нет", "fetch-failed": "Не удалось загрузить каналы — проверьте сеть",
    fresh: "Выжимки ещё нет — нажмите «Обновить»", "agent-missing": (p) => `${p} не найден в PATH`,
    "agent-failed": (p, d) => `Агент завершился с ошибкой${d ? `: ${d}` : ""}`, "agent-bad-reply": "Агент вернул неверный ответ",
    down: "Сервис плагина не запущен", downHint: "Настройки → Агенты → Нативный код расширений",
    "channels-missing": "Каналы не найдены или закрыты — проверьте имена", cancelled: "Выжимка отменена",
    fetching: (c, i, n) => `Загружаю @${c} (${i}/${n})…`, agent: "Агент пишет выжимку…", cancel: "Отмена", retry: "Повторить",
    reasons: { missing: ["не найден", "Канал не найден или закрыт", "Проверьте имя в настройках"],
      network: ["нет связи", "Не удалось загрузить канал — проверьте сеть"], empty: ["нет постов", "В канале нет публичных постов"] },
    kinds: { photo: "Фото", video: "Видео", file: "Файл", poll: "Опрос" }, album: (n) => `Альбом · ${n}`,
  },
  en: {
    title: "Telegram digest", all: "All channels", unavailable: "unavailable", summary: "Digest",
    busy: "Making the digest…", none: "No new posts", media: "(media without text)",
    kept: "posts kept, the digest will be made on the next run", settings: "Open settings",
    news: (n) => `${n} new`, digestAt: "digest", loading: "Loading…",
    "no-channels": "No channels yet", "fetch-failed": "Could not load the channels — check the network",
    fresh: "No digest yet — press Refresh", "agent-missing": (p) => `${p} not found in PATH`,
    "agent-failed": (p, d) => `The agent failed${d ? `: ${d}` : ""}`, "agent-bad-reply": "The agent returned an invalid reply",
    down: "The plugin service is not running", downHint: "Settings → Agents → Native extension code",
    "channels-missing": "Channels not found or private — check the names", cancelled: "Digest cancelled",
    fetching: (c, i, n) => `Loading @${c} (${i}/${n})…`, agent: "The agent is writing the digest…", cancel: "Cancel", retry: "Retry",
    reasons: { missing: ["not found", "Channel not found or private", "Check the name in the settings"],
      network: ["no connection", "Could not load the channel — check the network"], empty: ["no posts", "The channel has no public posts"] },
    kinds: { photo: "Photo", video: "Video", file: "File", poll: "Poll" }, album: (n) => `Album · ${n}`,
  },
};
const PROVIDERS = { claude: "Claude", codex: "Codex" };
const MEDIA_ICONS = { photo: "image", video: "video", file: "file", poll: "poll" };
const FIX_IN_SETTINGS = new Set(["no-channels", "agent-missing", "channels-missing"]);
let locale = "en";
let status = null; // last Status, or "down" when the service is unreachable
let selected = null; // channel name, null = all channels
const t = () => COPY[locale] ?? COPY.en;

const hhmm = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const firstLine = (text) => (text || "").split("\n").find((l) => l.trim()) ?? "";
const postText = (p) => p.text || t().media;
const mediaLabel = (m) => (m.count ? t().album(m.count) : `${t().kinds[m.kind] ?? m.kind}${m.duration ? ` ${m.duration}` : ""}`);
const reasonText = (c, i) => t().reasons[c.reason]?.[i] ?? (i < 2 ? t().unavailable : null);
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const hue = (name) => [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 5;

function el(tag, cls, text, parent) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  if (parent) parent.append(node);
  return node;
}

function errorText(error, provider) {
  const fn = t()[error.code];
  if (typeof fn === "function") return fn(PROVIDERS[provider] ?? provider, error.detail);
  return fn ?? error.code;
}

function bubble(feed, heading, text, cls) {
  const b = el("div", `bubble ${cls ?? ""}`, null, feed);
  if (heading) el("h4", null, heading, b);
  if (text != null) el("p", null, text, b);
  return b;
}

function stateBox(feed, text, hint, err) {
  const box = el("div", `state${err ? " state--err" : ""}`, text, feed);
  if (hint) el("small", null, hint, box);
  return box;
}

function actions(box, ...kinds) {
  for (const kind of kinds) {
    const btn = el("button", null, t()[kind], box);
    btn.type = "button";
    btn.addEventListener("click", { retry: run, settings: () => host.canvas.open("settings"), cancel }[kind]);
  }
}

function errorBox(feed, error, provider, hint, busy) {
  const box = stateBox(feed, errorText(error, provider), hint, error.code !== "cancelled");
  if (!busy) actions(box, FIX_IN_SETTINGS.has(error.code) ? "settings" : "retry");
}

function busyBox(feed) {
  const box = stateBox(feed, null);
  const label = el("span", null, null);
  box.replaceChildren(spinner(), " ", label);
  if (status.state === "summarizing") {
    label.id = "elapsed";
    tickElapsed();
    actions(box, "cancel");
  } else {
    const p = status.progress;
    label.textContent = p ? t().fetching(p.channel, p.index, p.total) : t().busy;
  }
}

function tickElapsed() {
  const label = $("elapsed");
  if (label) label.textContent = status.since ? `${t().agent} ${mmss(Date.now() - Date.parse(status.since))}` : t().agent;
}

function mediaBlock(p, parent) {
  const m = p.media;
  const badge = el("span", "badge");
  badge.append(icon(MEDIA_ICONS[m.kind] ?? "image"), ` ${mediaLabel(m)}`);
  if (!m.thumb?.startsWith("https://")) { parent.append(badge); return; }
  const btn = el("button", "media", null, parent);
  btn.type = "button";
  btn.setAttribute("aria-label", `${mediaLabel(m)} — t.me`);
  const img = el("img", null, null, btn);
  img.alt = "";
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  img.addEventListener("error", () => btn.replaceWith(badge));
  img.src = m.thumb;
  if (m.kind === "video") el("span", "play", null, btn).append(icon("play"));
  btn.append(badge);
  btn.addEventListener("click", () => openPost(p));
}

function renderSide(digest) {
  const chats = $("chats");
  chats.replaceChildren();
  const add = (key, ava, name, sub, count, off) => {
    const b = el("button", `chat${selected === key ? " chat--on" : ""}`, null, chats);
    b.type = "button";
    b.addEventListener("click", () => { selected = key; render(); });
    el("span", `ava ava--${key === null ? 0 : hue(key)}`, ava, b);
    el("b", null, name, b);
    el("span", off ? "cnt cnt--off" : "cnt", count, b);
    el("small", null, sub, b);
  };
  if (!digest) return;
  const total = digest.channels.reduce((n, c) => n + c.posts.length, 0);
  add(null, "∑", t().all, `${t().news(total)} · ${hhmm(digest.createdAt)}`, String(total));
  for (const c of digest.channels) {
    const newest = c.posts.at(-1);
    add(c.name, c.name[0].toUpperCase(), `@${c.name}`,
      c.unavailable ? reasonText(c, 0) : newest ? `${hhmm(newest.time)} ${firstLine(newest.text) || (newest.media ? mediaLabel(newest.media) : "")}` : "",
      c.unavailable ? "!" : String(c.posts.length), c.unavailable);
  }
}

function render() {
  $("title").textContent = t().title;
  const labels = locale === "ru" ? ["Обновить", "Настройки"] : ["Refresh", "Settings"];
  for (const [id, label] of [["refresh", labels[0]], ["settings", labels[1]]]) { $(id).setAttribute("aria-label", label); $(id).title = label; }
  const feed = $("feed");
  feed.replaceChildren();
  const busy = status && status !== "down" && (status.state === "fetching" || status.state === "summarizing");
  $("refresh").disabled = !status || status === "down" ? false : busy;
  $("head-meta").textContent = "";

  if (status === null) { $("head-name").textContent = ""; renderSide(null); stateBox(feed, t().loading); return; }
  if (status === "down") {
    $("head-name").textContent = t().title;
    renderSide(null);
    stateBox(feed, t().down, t().downHint);
    return;
  }
  const digest = status.digest;
  renderSide(digest);
  if (!digest && status.state === "idle" && !status.error) { // saved channels may exist: say nothing the service did not report
    $("head-name").textContent = t().title;
    stateBox(feed, t().fresh);
    return;
  }
  const empty = status.error?.code === "no-channels" || (digest && !digest.channels.length && !digest.error);
  if (empty) {
    $("head-name").textContent = t().title;
    actions(stateBox(feed, t()["no-channels"]), "settings");
    return;
  }
  if (!digest) { // first run in progress, or an error before any digest exists
    $("head-name").textContent = t().title;
    if (busy) busyBox(feed);
    if (status.error) errorBox(feed, status.error, null, null, busy);
    return;
  }
  const channel = digest.channels.find((c) => c.name === selected);
  if (selected !== null && !channel) selected = null;
  const posts = channel ? channel.posts : [];
  $("head-name").textContent = channel ? `@${channel.name}` : t().all;
  const total = digest.channels.reduce((n, c) => n + c.posts.length, 0);
  $("head-meta").textContent = [t().news(channel ? posts.length : total),
    `${t().digestAt} ${hhmm(digest.createdAt)}`, PROVIDERS[digest.provider] ?? digest.provider].join(" · ");

  if (busy) busyBox(feed);
  const error = digest.error ?? (status.error?.code !== "no-channels" ? status.error : undefined);
  // only a digest-level error keeps the posts for the next run; a run-level one shows the previous digest
  if (error) errorBox(feed, error, digest.provider, digest.error && (posts.length || !channel) ? t().kept : null, busy);

  const summary = channel ? channel.summary : digest.all;
  if (summary) bubble(feed, t().summary, summary, "bubble--sum");
  if (channel) {
    if (channel.unavailable) {
      const box = stateBox(feed, reasonText(channel, 1), reasonText(channel, 2), channel.reason !== "empty");
      if (!busy && channel.reason === "missing") actions(box, "settings");
      else if (!busy && channel.reason === "network") actions(box, "retry");
    } else if (!posts.length) stateBox(feed, t().none);
    for (const p of posts) {
      const b = bubble(feed, null, null);
      if (p.media) mediaBlock(p, b);
      if (p.text || !p.media) el("p", null, postText(p), b);
      const meta = el("div", "meta", null, b);
      el("span", null, hhmm(p.time), meta);
      const open = el("button", null, "t.me ", meta);
      open.append(icon("external"));
      open.type = "button";
      open.addEventListener("click", () => openPost(p));
    }
  } else if (digest.all === "" && !error) stateBox(feed, t().none);
}

function spinner() {
  const s = icon("refresh");
  s.classList.add("spin");
  return s;
}

const setStatus = (s) => { status = s; render(); };
const load = () => host.service.request("digest", "status").then(setStatus, () => setStatus("down"));
const run = () => host.service.request("digest", "run").then(load, () => setStatus("down"));
const cancel = () => host.service.request("digest", "cancel").catch(() => setStatus("down"));
const openPost = (p) => host.request("external.open", { url: p.url }).catch(() => {});

$("refresh").append(icon("refresh"));
$("settings").append(icon("settings"));
$("refresh").addEventListener("click", run);
$("settings").addEventListener("click", () => host.canvas.open("settings"));
host.service.onEvent(({ event, data }) => { if (event === "state") setStatus(data); });
host.onContext((context) => {
  locale = context.appearance.locale;
  document.documentElement.dataset.palette = context.appearance.palette;
  render();
});
setInterval(tickElapsed, 1000);
load();
