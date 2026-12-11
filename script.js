"use strict";

const moods = [
  { emoji: "😞", label: "Very low", tint: "#f8e5f0", fill: "#b66e9a" },
  { emoji: "🙁", label: "Low", tint: "#fcebdc", fill: "#bd8056" },
  { emoji: "😐", label: "Neutral", tint: "#faf0d7", fill: "#a68532" },
  { emoji: "🙂", label: "Good", tint: "#e5f2e7", fill: "#619b73" },
  { emoji: "😄", label: "Very good", tint: "#eee6fb", fill: "#9b73c6" },
];
const storageKey = "moodly.entries";
const themeKey = "moodly.theme";
const deviceTheme = matchMedia("(prefers-color-scheme: dark)");
const today = new Date();
const todayKey = dateKey(today);
const fullDate = new Intl.DateTimeFormat("en", { dateStyle: "full" });
const chartDate = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const monthName = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });
const byId = (id) => document.getElementById(id);
const homeEntry = byId("home-entry");
const calendarEntry = byId("calendar-entry");
const calendarGrid = byId("calendar-grid");
let month = new Date(today.getFullYear(), today.getMonth(), 1);
const currentMonthKey = dateKey(month);
let statisticsMonth = new Date(month);
let monthOnly = false;
let themePreference = savedTheme();
let trend = null;
let selectedDate = todayKey;
let entries = {};
const formSnapshots = new WeakMap();

function dateKey(date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function parseDate(key) {
  return new Date(key + "T12:00:00");
}

function validMood(value) {
  return Number.isInteger(value) && value >= 1 && value <= moods.length;
}

function readEntries() {
  const raw = localStorage.getItem(storageKey);
  const data = raw === null ? {} : JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid mood history");
  }
  for (const [key, entry] of Object.entries(data)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || dateKey(parseDate(key)) !== key ||
        !entry || entry.date !== key || !validMood(entry.mood) ||
        (entry.note !== undefined && (typeof entry.note !== "string" || entry.note.length > 200))) {
      throw new Error("Invalid mood entry");
    }
  }
  return data;
}

class EntryConflictError extends Error {}

function sameEntry(first, second) {
  return first?.mood === second?.mood && first?.note === second?.note;
}

function loadEntries() {
  const alert = byId("storage-error");
  try {
    entries = readEntries();
    alert.textContent = "";
    return true;
  } catch {
    alert.textContent = "Mood history could not be read. The stored data was left untouched.";
    return false;
  }
}

async function writeEntry(key, original, replacement) {
  function commit() {
    const updated = readEntries();
    const current = updated[key];
    if (!sameEntry(current, original)) {
      throw new EntryConflictError();
    }
    if (replacement) updated[key] = replacement;
    else delete updated[key];
    localStorage.setItem(storageKey, JSON.stringify(updated));
    entries = updated;
    byId("storage-error").textContent = "";
  }

  // Serialize writes between tabs on browsers that support Web Locks.
  if (navigator.locks) await navigator.locks.request(storageKey, commit);
  else commit();
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function action(label, className, handler) {
  const button = element("button", className, label);
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

function emoji(mood) {
  const icon = element("span", "emoji", mood.emoji);
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

function announce(message) {
  byId("announcement").textContent = message;
}

function showForm(container, key, entry) {
  const form = byId("form-template").content.firstElementChild.cloneNode(true);
  const heading = form.querySelector(".form-heading");
  heading.textContent = entry ? "Edit check-in" : "How are you feeling today?";
  formSnapshots.set(form, entry);
  const date = form.querySelector(".form-date");
  date.textContent = fullDate.format(parseDate(key));
  date.hidden = !entry;

  const options = form.querySelector(".mood-options");
  moods.forEach((mood, index) => {
    const label = element("label", "mood-choice");
    label.style.setProperty("--tint", mood.tint);
    const radio = element("input", "visually-hidden");
    radio.type = "radio";
    radio.name = "mood";
    radio.value = String(index + 1);
    radio.checked = entry?.mood === index + 1;
    label.append(radio, emoji(mood), element("span", "mood-label", mood.label));
    radio.addEventListener("change", () => {
      if (radio.checked) {
        options.querySelectorAll("input").forEach((choice) => choice.removeAttribute("aria-invalid"));
        if (error.dataset.validation) error.textContent = "";
      }
    });
    options.append(label);
  });

  const note = form.querySelector("textarea");
  const counter = form.querySelector(".counter");
  const error = form.querySelector(".form-error");
  note.value = entry?.note ?? "";
  const updateCounter = () => { counter.textContent = note.value.length + " / 200"; };
  updateCounter();
  note.addEventListener("input", updateCounter);

  const cancel = form.querySelector(".cancel");
  cancel.hidden = !entry;
  cancel.addEventListener("click", () => {
    loadEntries();
    refresh(container);
    (container.querySelector("button, input") ?? container.querySelector("h2"))?.focus();
  });
  const save = form.querySelector(".primary");
  if (entry) save.textContent = "Save changes";

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    const mood = Number(new FormData(form).get("mood"));
    if (!validMood(mood) || note.value.length > 200) {
      error.textContent = validMood(mood) ? "Keep your note to 200 characters or fewer." : "Choose a mood before saving.";
      error.dataset.validation = "true";
      const invalid = validMood(mood) ? note : options.querySelector("input");
      invalid.setAttribute("aria-invalid", "true");
      invalid.focus();
      return;
    }
    const record = { date: key, mood };
    if (note.value.trim()) record.note = note.value;
    save.disabled = true;
    cancel.disabled = true;
    try {
      await writeEntry(key, entry, record);
    } catch (failure) {
      delete error.dataset.validation;
      if (failure instanceof EntryConflictError) {
        markConflict(form);
        if (loadEntries()) refresh();
      } else {
        error.textContent = "Could not save this entry. Check browser storage and try again.";
      }
      return;
    } finally {
      save.disabled = false;
      cancel.disabled = false;
    }
    refresh(form.isConnected ? container : null);
    if (!container.closest("section").hidden && (container.contains(document.activeElement) || document.activeElement === document.body)) {
      container.querySelector("button")?.focus();
    }
    announce(entry ? "Changes saved." : "Check-in saved.");
  });

  container.replaceChildren(form);
  if (entry) form.querySelector("input:checked").focus();
}

function markConflict(form) {
  const error = form.querySelector(".form-error");
  delete error.dataset.validation;
  error.textContent = "This entry changed in another tab. Your draft is still here. Discard it to see the latest saved entry.";
  const cancel = form.querySelector(".cancel");
  cancel.textContent = "Discard draft";
  cancel.hidden = false;
}

function renderEntry(container, key) {
  const entry = entries[key];
  if (!entry && container === homeEntry) {
    showForm(container, key);
    return;
  }

  const heading = element("h2", "", container === homeEntry ? "Today’s check-in" : fullDate.format(parseDate(key)));
  heading.tabIndex = -1;
  container.replaceChildren(heading);
  if (!entry) {
    container.append(element("p", "empty", "No mood recorded for this date."));
    return;
  }

  const mood = moods[entry.mood - 1];
  const summary = element("p", "summary-mood");
  summary.append(emoji(mood), mood.label);
  container.append(summary);
  if (entry.note) container.append(element("p", "saved-note", entry.note));

  const error = element("p", "error");
  error.setAttribute("role", "alert");
  const actions = element("div", "actions");
  actions.append(
    action("Edit", "secondary", () => showForm(container, key, entry)),
    action("Delete", "danger", async (event) => {
      if (!window.confirm("Delete the mood entry for " + fullDate.format(parseDate(key)) + "?")) return;
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await writeEntry(key, entry);
      } catch (failure) {
        if (failure instanceof EntryConflictError && loadEntries()) {
          refresh();
          announce("This entry changed in another tab. Nothing was deleted.");
        } else {
          error.textContent = "Could not delete this entry. Check browser storage and try again.";
        }
        return;
      } finally {
        button.disabled = false;
      }
      refresh();
      if (container === homeEntry) container.querySelector("input").focus();
      else calendarGrid.querySelector('[aria-pressed="true"]')?.focus();
      announce("Entry deleted.");
    }),
  );
  container.append(error, actions);
}

function renderCalendar() {
  byId("month").textContent = monthName.format(month);
  byId("next").disabled = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();

  const cells = document.createDocumentFragment();
  for (const day of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) {
    cells.append(element("span", "weekday", day));
  }
  for (let offset = 0; offset < month.getDay(); offset++) {
    const empty = element("span");
    empty.setAttribute("aria-hidden", "true");
    cells.append(empty);
  }

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  for (let day = 1; day <= lastDay; day++) {
    const date = new Date(year, monthIndex, day);
    const key = dateKey(date);
    const mood = moods[entries[key]?.mood - 1];
    const cell = action(String(day), "day", () => {
      calendarGrid.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
      selectedDate = key;
      cell.setAttribute("aria-pressed", "true");
      renderEntry(calendarEntry, key);
    });
    cell.dataset.date = key;
    cell.firstChild.replaceWith(element("span", "day-number", String(day)));
    cell.setAttribute("aria-label", fullDate.format(date) + ", " + (mood?.label ?? "no mood recorded"));
    cell.setAttribute("aria-pressed", String(key === selectedDate));
    if (key === todayKey) cell.setAttribute("aria-current", "date");
    if (mood) {
      cell.classList.add("logged");
      cell.style.setProperty("--tint", mood.tint);
      cell.append(emoji(mood));
    }
    cells.append(cell);
  }
  const focusedDate = calendarGrid.contains(document.activeElement) ? document.activeElement.dataset.date : null;
  calendarGrid.replaceChildren(cells);
  if (focusedDate) calendarGrid.querySelector('[data-date="' + focusedDate + '"]')?.focus();
}

function changeMonth(offset) {
  month = new Date(month.getFullYear(), month.getMonth() + offset, 1);
  const isCurrentMonth = month.getMonth() === today.getMonth() && month.getFullYear() === today.getFullYear();
  selectedDate = isCurrentMonth ? todayKey : dateKey(month);
  renderCalendar();
  renderEntry(calendarEntry, selectedDate);
  if (byId("next").disabled && offset > 0) byId("previous").focus();
}

function savedTheme() {
  try {
    const value = localStorage.getItem(themeKey);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function applyTheme() {
  const dark = (themePreference ?? (deviceTheme.matches ? "dark" : "light")) === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const toggle = byId("theme-toggle");
  const actionLabel = dark ? "Switch to light mode" : "Switch to dark mode";
  toggle.setAttribute("aria-label", actionLabel);
  toggle.title = actionLabel;
  toggle.querySelector(".theme-icon").textContent = dark ? "☀" : "☾";
  toggle.querySelector(".theme-label").textContent = dark ? "Light mode" : "Dark mode";
  requestAnimationFrame(drawTrend);
}

function toggleTheme() {
  themePreference = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme();
  try {
    localStorage.setItem(themeKey, themePreference);
  } catch {
    announce("Theme changed for this session. Your browser could not save the preference.");
  }
}

function calendarDay(key) {
  // Convert the local date label into a day number without DST-dependent elapsed hours.
  return Date.parse(key + "T00:00:00Z") / 86400000;
}

function renderStreaks(history) {
  let previous = -Infinity;
  let run = 0;
  let longest = 0;
  const todayDay = calendarDay(todayKey);
  for (const entry of history) {
    const day = calendarDay(entry.date);
    if (day > todayDay) break;
    run = day === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  const current = previous >= todayDay - 1 ? run : 0;
  setStreakCount("current-streak", current);
  setStreakCount("longest-streak", longest);
}

function setStreakCount(id, total) {
  const metric = byId(id);
  metric.querySelector("strong").textContent = total;
  metric.querySelector("span").textContent = total === 1 ? "day" : "days";
}

function changeStatisticsMonth(offset) {
  const nextMonth = new Date(statisticsMonth.getFullYear(), statisticsMonth.getMonth() + offset, 1);
  if (dateKey(nextMonth) > currentMonthKey) return;
  statisticsMonth = nextMonth;
  renderStatistics();
  if (offset > 0 && byId("stats-next").disabled) byId("stats-previous").focus();
}

function renderTrend(history, range, periodName) {
  const figure = byId("trend-figure");
  figure.hidden = history.length === 0;
  const description = byId("trend-description");
  if (!history.length) {
    trend = null;
    description.textContent = range
      ? "There are no recorded moods to plot this month."
      : "Your mood trend will appear after your first check-in.";
    byId("trend-data").replaceChildren();
    byId("trend-dates").replaceChildren();
    return;
  }

  description.textContent = history.length === 1
    ? "One mood is recorded in this period. More entries will show how your mood changes over time."
    : "Each point is a recorded mood. Gaps show days without entries.";

  const first = range?.first ?? history[0].date;
  const last = range?.last ?? history.at(-1).date;
  trend = {
    start: calendarDay(first),
    end: calendarDay(last),
    points: history.map(({ date, mood }) => ({ day: calendarDay(date), mood })),
  };

  const dates = first === last ? [first] : [first, last];
  byId("trend-dates").replaceChildren(...dates.map((date) => element("span", "", chartDate.format(parseDate(date)))));
  byId("trend-caption").textContent = "Recorded moods — " + periodName;
  byId("trend-data").replaceChildren(...history.map(({ date, mood }) => {
    const row = element("tr");
    const day = element("th", "", fullDate.format(parseDate(date)));
    day.scope = "row";
    row.append(day, element("td", "", moods[mood - 1].label));
    return row;
  }));
  drawTrend();
}

function drawTrend() {
  if (!trend) return;
  const canvas = byId("trend-canvas");
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const context = canvas.getContext("2d");
  if (!context) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);

  const palette = getComputedStyle(canvas);
  const x = (day) => trend.end === trend.start ? width / 2
    : 6 + ((day - trend.start) / (trend.end - trend.start)) * (width - 12);
  const y = (mood) => (5.5 - mood) * height / moods.length;

  context.strokeStyle = palette.getPropertyValue("--chart-grid").trim();
  context.lineWidth = 1;
  context.beginPath();
  for (let mood = 1; mood <= moods.length; mood++) {
    context.moveTo(0, y(mood));
    context.lineTo(width, y(mood));
  }
  context.stroke();

  const accent = palette.getPropertyValue("--purple").trim();
  context.strokeStyle = accent;
  context.lineWidth = 2;
  context.beginPath();
  let previous = -Infinity;
  for (const point of trend.points) {
    // Start a fresh segment after every unlogged day.
    if (point.day === previous + 1) context.lineTo(x(point.day), y(point.mood));
    else context.moveTo(x(point.day), y(point.mood));
    previous = point.day;
  }
  context.stroke();

  context.fillStyle = accent;
  for (const point of trend.points) {
    context.beginPath();
    context.arc(x(point.day), y(point.mood), 4, 0, 2 * Math.PI);
    context.fill();
  }
}

function renderStatistics(allEntries = Object.values(entries).sort((a, b) => a.date.localeCompare(b.date))) {
  const first = dateKey(statisticsMonth);
  const last = dateKey(new Date(statisticsMonth.getFullYear(), statisticsMonth.getMonth() + 1, 0));
  const range = monthOnly ? { first, last } : null;
  const periodName = monthOnly ? monthName.format(statisticsMonth) : "All Time";
  const history = monthOnly ? allEntries.filter(({ date }) => date >= first && date <= last) : allEntries;
  byId("statistics-month").hidden = !monthOnly;
  byId("stats-next").disabled = first >= currentMonthKey;
  byId("stats-month-title").textContent = periodName;
  const counts = moods.map(() => 0);
  for (const entry of history) counts[entry.mood - 1]++;
  byId("day-total").textContent = history.length;
  byId("day-label").textContent = history.length === 1 ? "day logged" : "days logged";
  const empty = byId("stats-empty");
  empty.hidden = history.length > 0;
  empty.textContent = monthOnly
    ? "No moods were recorded this month. Try another month or All Time."
    : "No moods have been recorded yet. Start with a check-in on Home.";

  const rows = moods.map((mood, index) => {
    const row = element("li", "stat-row");
    const label = element("span");
    label.append(emoji(mood), " " + mood.label);
    const bar = element("div", "bar");
    bar.setAttribute("aria-hidden", "true");
    const fill = element("span");
    fill.style.width = (history.length ? counts[index] / history.length * 100 : 0) + "%";
    fill.style.setProperty("--fill", mood.fill);
    bar.append(fill);
    row.append(label, bar, element("strong", "stat-count", counts[index]));
    return row;
  });
  byId("mood-stats").replaceChildren(...rows);
  renderTrend(history, range, periodName);
}

function refreshEntry(container, key, completedForm) {
  const form = container.querySelector("form");
  if (form && container !== completedForm) {
    const original = formSnapshots.get(form);
    const hasDraft = original || form.querySelector("input:checked") || form.querySelector("textarea").value;
    if (hasDraft) {
      if (!sameEntry(entries[key], original)) markConflict(form);
      return;
    }
  }
  const focused = container.contains(document.activeElement) ? document.activeElement : null;
  const wasDelete = focused?.classList.contains("danger");
  renderEntry(container, key);
  if (focused) {
    const replacement = container.querySelector(wasDelete ? ".danger" : "button, input");
    (replacement ?? container.querySelector("button, input, h2"))?.focus();
  }
}

function refresh(completedForm = null) {
  refreshEntry(homeEntry, todayKey, completedForm);
  renderCalendar();
  refreshEntry(calendarEntry, selectedDate, completedForm);
  const history = Object.values(entries).sort((a, b) => a.date.localeCompare(b.date));
  renderStreaks(history);
  renderStatistics(history);
}

function navigate(event) {
  const views = ["home", "calendar", "statistics"];
  const requested = location.hash.slice(1);
  const active = views.includes(requested) ? requested : "home";
  for (const view of views) {
    byId(view).hidden = view !== active;
    const link = document.querySelector('nav a[href="#' + view + '"]');
    if (view === active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (active === "statistics") drawTrend();
  if (event) byId(active + "-title").focus();
}

byId("today").dateTime = todayKey;
byId("today").textContent = fullDate.format(today);
byId("previous").addEventListener("click", () => changeMonth(-1));
byId("next").addEventListener("click", () => changeMonth(1));
window.addEventListener("hashchange", navigate);
byId("theme-toggle").addEventListener("click", toggleTheme);
function followDeviceTheme() {
  if (!themePreference) applyTheme();
}
if (deviceTheme.addEventListener) deviceTheme.addEventListener("change", followDeviceTheme);
else deviceTheme.addListener?.(followDeviceTheme);
applyTheme();
for (const radio of document.querySelectorAll('input[name="statistics-period"]')) {
  radio.addEventListener("change", () => {
    monthOnly = radio.value === "monthly";
    renderStatistics();
  });
}
byId("stats-previous").addEventListener("click", () => changeStatisticsMonth(-1));
byId("stats-next").addEventListener("click", () => changeStatisticsMonth(1));
for (const mood of [...moods].reverse()) {
  const label = element("li");
  label.append(emoji(mood), element("span", "", mood.label));
  byId("trend-moods").append(label);
}
if (typeof ResizeObserver === "function") {
  new ResizeObserver(drawTrend).observe(byId("trend-canvas"));
} else {
  window.addEventListener("resize", drawTrend);
}

document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  byId("main-content").focus();
});
window.addEventListener("storage", (event) => {
  if (event.storageArea !== localStorage) return;
  if (event.key === themeKey || event.key === null) {
    themePreference = savedTheme();
    applyTheme();
  }
  if (event.key !== storageKey && event.key !== null) return;
  if (loadEntries()) {
    refresh();
    announce("Mood history updated from another tab.");
  }
});

loadEntries();
refresh();
navigate();