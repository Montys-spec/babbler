// Talk-IT – small helpers used by all other scripts. Loaded first.

// Shortcut for finding elements by their id in index.html
const $ = (id) => document.getElementById(id);

const SCREENS = ["start", "grammar", "stats", "settings", "intro", "card", "spot", "quiz", "done"];
const TAB_SCREENS = ["start", "grammar", "stats", "settings"];  // the tab bar shows only on these

// Show one screen and hide all others; the tab bar only outside a session.
function showScreen(name) {
  for (const screen of SCREENS) {
    $("screen-" + screen).classList.toggle("hidden", screen !== name);
  }
  document.body.classList.toggle("with-tabs", TAB_SCREENS.includes(name));
  for (const tab of document.querySelectorAll(".tab")) {
    tab.classList.toggle("active", tab.dataset.screen === name);
  }
  window.scrollTo(0, 0);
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
