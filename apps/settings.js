const host = window.CanvasTTYPlugin;
const $ = (id) => document.getElementById(id);
const COPY = {
  ru: {
    channels: "Каналы", agent: "Агент", schedule: "Расписание", instruction: "Инструкция",
    channel: "Имя канала", add: "Добавить", remove: "Убрать", daily: "ежедневно в", time: "Время",
    save: "Сохранить", loadFailed: "Не удалось загрузить настройки", saved: "Сохранено", bad: "Имя канала: латиница, цифры и _, от 5 до 32 символов.",
    hint: "Codex работает в режиме «только чтение»: текст постов может заставить его прочитать ваши файлы и вывести их в выжимку. Сети у него нет.",
    defaultInstruction: "Кратко, по-русски, до 3 пунктов на канал.",
  },
  en: {
    channels: "Channels", agent: "Agent", schedule: "Schedule", instruction: "Instruction",
    channel: "Channel name", add: "Add", remove: "Remove", daily: "daily at", time: "Time",
    save: "Save", loadFailed: "Could not load the settings", saved: "Saved", bad: "Channel name: Latin letters, digits and _, 5 to 32 characters.",
    hint: "Codex runs read-only: post text can make it read your files and print them into the digest. It has no network.",
    defaultInstruction: "Briefly, in English, up to 3 bullet points per channel.",
  },
};
const MAX_CHANNELS = 20;
let locale = "en";
let channels = [];
let instructionTouched = false;
let savedTimer = null;
let loadFailed = false; // Save stays disabled until the stored settings were read, so a failed load cannot overwrite them
const t = () => COPY[locale] ?? COPY.en;

// Duplicates normalizeChannel from services/digest.mjs: the service re-validates, surfaces cannot import service code.
const normalizeChannel = (input) => {
  const name = input.trim().replace(/\/+$/, "").replace(/^(?:https?:\/\/)?t\.me\/(?:s\/)?/i, "").replace(/^@/, "");
  return /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(name) ? name : null;
};

function renderChannels() {
  $("list").replaceChildren(...channels.map((name) => {
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = `@${name}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "remove";
    btn.append(icon("close"));
    btn.title = btn.ariaLabel = `${t().remove} @${name}`;
    btn.addEventListener("click", () => {
      channels = channels.filter((c) => c !== name);
      renderChannels();
    });
    li.append(label, btn);
    return li;
  }));
  $("add").disabled = channels.length >= MAX_CHANNELS;
}

function renderCopy() {
  const c = t();
  $("h-channels").textContent = c.channels;
  $("h-agent").textContent = c.agent;
  $("h-schedule").textContent = c.schedule;
  $("h-instruction").textContent = c.instruction;
  $("l-channel").textContent = c.channel;
  $("l-daily").textContent = c.daily;
  $("l-time").textContent = c.time;
  $("add").textContent = c.add;
  $("save").textContent = c.save;
  $("hint").textContent = c.hint;
  renderChannels();
  if (loadFailed) $("error").textContent = c.loadFailed;
}

function addChannel() {
  const name = normalizeChannel($("channel").value);
  if (!name) {
    $("error").textContent = t().bad;
    return;
  }
  $("error").textContent = "";
  if (!channels.some((c) => c.toLowerCase() === name.toLowerCase()) && channels.length < MAX_CHANNELS) {
    channels.push(name);
    renderChannels();
  }
  $("channel").value = "";
}

function showSaved() {
  const btn = $("save");
  btn.classList.remove("saved");
  void btn.offsetWidth; // restart the animation on a repeated save
  btn.classList.add("saved");
  btn.replaceChildren(icon("check"), document.createTextNode(t().saved));
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => { btn.classList.remove("saved"); btn.textContent = t().save; }, 2000);
}

const showHint = () => { $("hint").hidden = document.querySelector('input[name="provider"]:checked')?.value !== "codex"; };

host.onContext(({ appearance }) => {
  locale = appearance.locale === "ru" ? "ru" : "en";
  document.documentElement.dataset.palette = appearance.palette;
  document.documentElement.lang = locale;
  renderCopy();
  if (!instructionTouched) $("instruction").value = t().defaultInstruction;
});

$("add").addEventListener("click", addChannel);
$("channel").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); addChannel(); }
});
$("channel").addEventListener("input", () => { $("error").textContent = ""; });
$("instruction").addEventListener("input", () => { instructionTouched = true; });
for (const r of document.querySelectorAll('input[name="provider"]')) r.addEventListener("change", showHint);

// The host frame is sandboxed without allow-forms, so a form submit never fires.
$("save").addEventListener("click", async () => {
  if ($("save").disabled) return;
  const settings = {
    channels,
    provider: document.querySelector('input[name="provider"]:checked').value,
    schedule: { enabled: $("enabled").checked, time: $("time").value || "09:00" },
    instruction: $("instruction").value.trim().slice(0, 500) || t().defaultInstruction,
  };
  try {
    await host.storage.set("settings", settings);
    $("status").textContent = "";
    showSaved();
  } catch (error) {
    $("status").textContent = error instanceof Error ? error.message : String(error);
  }
});

// Classic script (no top-level await).
host.storage.get("settings").then((saved) => {
  $("save").disabled = false;
  if (saved && typeof saved === "object") {
    channels = (Array.isArray(saved.channels) ? saved.channels : []).filter((c) => typeof c === "string").slice(0, MAX_CHANNELS);
    if (typeof saved.instruction === "string" && saved.instruction) {
      $("instruction").value = saved.instruction;
      instructionTouched = true;
    }
  }
  document.querySelector(`input[name="provider"][value="${saved?.provider === "codex" ? "codex" : "claude"}"]`).checked = true;
  $("enabled").checked = saved?.schedule?.enabled === true;
  $("time").value = /^([01]\d|2[0-3]):[0-5]\d$/.test(saved?.schedule?.time) ? saved.schedule.time : "09:00";
  showHint();
  renderChannels();
}, () => { loadFailed = true; $("error").textContent = t().loadFailed; });
