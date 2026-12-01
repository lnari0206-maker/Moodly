"use strict";

const moods = [
  { emoji: "😞", label: "Very low", tint: "#f8e5f0", fill: "#b66e9a" },
  { emoji: "🙁", label: "Low", tint: "#fcebdc", fill: "#bd8056" },
  { emoji: "😐", label: "Neutral", tint: "#faf0d7", fill: "#a68532" },
  { emoji: "🙂", label: "Good", tint: "#e5f2e7", fill: "#619b73" },
  { emoji: "😄", label: "Very good", tint: "#eee6fb", fill: "#9b73c6" },
];
const storageKey = "moodly.entries";
const today = new Date();
const todayKey = dateKey(today);
const fullDate = new Intl.DateTimeFormat("en", { dateStyle: "full" });
const monthName = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });
const byId = (id) => document.getElementById(id);
const homeEntry = byId("home-entry");
const calendarEntry = byId("calendar-entry");
const calendarGrid = byId("calendar-grid");
let month = new Date(today.getFullYear(), today.getMonth(), 1);
let selectedDate = todayKey;
let entries = {};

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

function writeEntries(change) {
  // Read the latest saved copy before changing a single day.
  const updated = readEntries();
  change(updated);
  localStorage.setItem(storageKey, JSON.stringify(updated));
  entries = updated;
  byId("storage-error").hidden = true;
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
    label.append(radio, emoji(mood), element("span", "", mood.label));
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
    renderEntry(container, key);
    container.querySelector("button")?.focus();
  });
  if (entry) form.querySelector(".primary").textContent = "Save changes";

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const mood = Number(new FormData(form).get("mood"));
    if (!validMood(mood) || note.value.length > 200) {
      error.textContent = validMood(mood) ? "Keep your note to 200 characters or fewer." : "Choose a mood before saving.";
      error.hidden = false;
      (validMood(mood) ? note : options.querySelector("input")).focus();
      return;
    }
    try {
      writeEntries((updated) => {
        if ((entry && !updated[key]) || (!entry && (key !== todayKey || updated[key]))) {
          throw new Error("Entry changed");
        }
        const record = { date: key, mood };
        if (note.value.trim()) record.note = note.value;
        updated[key] = record;
      });
    } catch {
      error.textContent = "Could not save this entry. Check browser storage or reload if the entry changed in another tab.";
      error.hidden = false;
      return;
    }
    refresh();
    container.querySelector("button")?.focus();
    announce(entry ? "Changes saved." : "Check-in saved.");
  });

  container.replaceChildren(form);
  if (entry) form.querySelector("input:checked").focus();
}

function renderEntry(container, key) {
  const entry = entries[key];
  if (!entry && container === homeEntry) {
    showForm(container, key);
    return;
  }

  const heading = element("h2", "", container === homeEntry ? "Today’s check-in" : fullDate.format(parseDate(key)));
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
  error.hidden = true;
  const actions = element("div", "actions");
  actions.append(
    action("Edit", "secondary", () => showForm(container, key, entry)),
    action("Delete", "danger", () => {
      if (!window.confirm("Delete the mood entry for " + fullDate.format(parseDate(key)) + "?")) return;
      try {
        writeEntries((updated) => { delete updated[key]; });
      } catch {
        error.textContent = "Could not delete this entry. Check browser storage and try again.";
        error.hidden = false;
        return;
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
  calendarGrid.replaceChildren(cells);
}

function changeMonth(offset) {
  month = new Date(month.getFullYear(), month.getMonth() + offset, 1);
  const isCurrentMonth = month.getMonth() === today.getMonth() && month.getFullYear() === today.getFullYear();
  selectedDate = isCurrentMonth ? todayKey : dateKey(month);
  renderCalendar();
  renderEntry(calendarEntry, selectedDate);
  if (byId("next").disabled && offset > 0) byId("previous").focus();
}

function renderStatistics() {
  const history = Object.values(entries);
  const counts = moods.map(() => 0);
  for (const entry of history) counts[entry.mood - 1]++;
  byId("day-total").textContent = history.length;
  byId("day-label").textContent = history.length === 1 ? "day logged" : "days logged";
  byId("stats-empty").hidden = history.length > 0;

  const rows = moods.map((mood, index) => {
    const row = element("div", "stat-row");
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
}

function refresh() {
  renderEntry(homeEntry, todayKey);
  renderCalendar();
  renderEntry(calendarEntry, selectedDate);
  renderStatistics();
}

function navigate() {
  const views = ["home", "calendar", "statistics"];
  const requested = location.hash.slice(1);
  const active = views.includes(requested) ? requested : "home";
  for (const view of views) {
    byId(view).hidden = view !== active;
    const link = document.querySelector('nav a[href="#' + view + '"]');
    if (view === active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

byId("today").dateTime = todayKey;
byId("today").textContent = fullDate.format(today);
byId("previous").addEventListener("click", () => changeMonth(-1));
byId("next").addEventListener("click", () => changeMonth(1));
window.addEventListener("hashchange", navigate);

try {
  entries = readEntries();
} catch {
  const error = byId("storage-error");
  error.textContent = "Mood history could not be read. Your saved data has been left untouched.";
  error.hidden = false;
}

refresh();
navigate();