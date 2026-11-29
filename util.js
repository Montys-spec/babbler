// Talk-IT – small helpers and device settings used by all other scripts. Loaded first.

// Shortcut for finding elements by their id in index.html
const $ = (id) => document.getElementById(id);

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

const SCREENS = ["start", "grammar", "stats", "settings", "vocab", "intro", "card", "spot", "quiz", "done"];
const TAB_SCREENS = ["start", "grammar", "stats", "settings"];  // the tab bar shows only on these

let currentScreen = "start";

// Show one screen and hide all others; the tab bar only outside a session.
function showScreen(name) {
  currentScreen = name;
  for (const screen of SCREENS) {
    const el = $("screen-" + screen);
    if (el) el.classList.toggle("hidden", screen !== name);
  }
  const hasTabs = TAB_SCREENS.includes(name);
  document.body.classList.toggle("with-tabs", hasTabs);
  for (const tab of document.querySelectorAll(".tab")) {
    const active = tab.dataset.screen === name;
    tab.classList.toggle("active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  if (hasTabs && typeof stopSpeaking === "function") stopSpeaking();
  window.scrollTo(0, 0);
}

// Ignore browser/OS shortcut combos (Cmd+1..4, Ctrl+R, Alt+…) in keyboard listeners.
function isModifiedKey(e) {
  return Boolean(e.metaKey || e.ctrlKey || e.altKey);
}

function isTypingTarget(el) {
  return Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable));
}

// True when a button, link, or interactive control (other than the flashcard itself)
// currently has focus, so global Enter/Space shortcuts do not hijack native activation.
function isInteractiveControl(el) {
  if (!el || el.id === "card") return false;
  const tag = el.tagName;
  if (tag === "BUTTON" || tag === "A" || tag === "SUMMARY") return true;
  const role = typeof el.getAttribute === "function" ? el.getAttribute("role") : null;
  return role === "button" || role === "option" || role === "radio" || role === "tab";
}

// ---------- Device settings (topic focus, preferred Italian voice, auto-speak) ----------

const SETTINGS_KEY = "babbler-settings-v1";

function loadSettings() {
  const defaults = { topic: "alle", voice: "", autoSpeak: false };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      return Object.assign(defaults, saved);
    }
  } catch (err) {
    // fall through
  }
  return defaults;
}

let settings = loadSettings();

function saveSettings() {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        topic: settings.topic,
        voice: settings.voice || "",
        autoSpeak: Boolean(settings.autoSpeak),
      })
    );
  } catch (err) {
    // not saved – the app still works, it just forgets the choice
  }
}

function resetSettings() {
  settings = { topic: "alle", voice: "", autoSpeak: false };
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch (err) {
    // ignore
  }
}

// A random whole number from min to max (both included).
function randomInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

// Returns a shuffled copy of the list (Fisher–Yates shuffle).
function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
