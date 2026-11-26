// Babbler – learning progress, stored on this device only (localStorage).
//
// Spaced repetition like Anki (SM-2): every card has its own interval and "ease".
// After each answer you rate how well you knew it:
//   1 Nochmal – forgotten: the card starts over and comes back in this session
//   2 Schwer  – knew it with effort: the interval grows only a little, ease drops
//   3 Gut     – knew it: the interval grows by the card's ease (about × 2.5)
//   4 Leicht  – knew it at once: the interval grows faster, ease rises
// Hard cards (low ease) therefore come back more often than easy ones – for each card separately.
// Cards that were never shown have no entry yet and count as "neu".
// What a "card" is (word or sentence, which direction) is defined in cards.js.
//
// Every entry also keeps the old "box" (0–5, derived from the interval), so older app
// versions and older backups keep working with the same data.

const STORAGE_KEY = "babbler-progress-v1";
const DAILY_KEY = "babbler-daily-v1";
const OLD_BOX_DAYS = [0, 1, 3, 7, 14, 30];  // interval of each box of the old system
const LEARNED_BOX = 3;   // box 3 = interval of a week or more → the card counts as "sicher"
const START_EASE = 2.5;
const MIN_EASE = 1.3;
const MAX_INTERVAL = 365;
const LEECH_LAPSES = 4;  // forgotten this often after it was known → "schwierig"
const GRADE = { again: 1, hard: 2, good: 3, easy: 4 };

// Shape: { "<card key>": { box, due, ivl, ease, reps, lapses, last }, ... }
let progress = loadProgress();

function loadProgress() {
  let data = {};
  try {
    data = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (err) {
    return {};  // storage blocked or broken → start fresh, the app still works
  }
  // Entries from the old box system get an interval and ease that match their box.
  for (const entry of Object.values(data)) {
    if (entry.ease === undefined) {
      entry.ivl = OLD_BOX_DAYS[entry.box] || 0;
      entry.ease = START_EASE;
      entry.reps = entry.box;
      entry.lapses = 0;
      entry.last = addDays(entry.due, -entry.ivl);
    }
  }
  return data;
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (err) {
    console.warn("Fortschritt konnte nicht gespeichert werden", err);
  }
}

// ---------- Dates ("YYYY-MM-DD" in local time; strings of this form sort correctly) ----------

function formatDate(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function parseDate(text) {
  const [y, m, d] = text.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function dateString(daysFromToday) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return formatDate(d);
}

function addDays(text, days) {
  const d = parseDate(text);
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

function daysBetween(from, to) {
  return Math.round((parseDate(to) - parseDate(from)) / 86400000);
}

// ---------- Reading ----------

// The old box (0–5) from an interval – used by the rest of the app ("sicher" = box 3+).
function boxFromInterval(ivl) {
  if (ivl <= 0) return 0;
  let box = 1;
  for (let b = 1; b < OLD_BOX_DAYS.length; b++) if (ivl >= OLD_BOX_DAYS[b]) box = b;
  return box;
}

// Box of a card, or -1 if it was never practised.
function boxOf(key) {
  const entry = progress[key];
  return entry ? entry.box : -1;
}

// "neu", "faellig" (due today or earlier), "spaeter" (practised, not due yet)
function cardStatus(key) {
  const entry = progress[key];
  if (!entry) return "neu";
  return entry.due <= dateString(0) ? "faellig" : "spaeter";
}

// Forgotten again and again after it was known → shown as "schwierig" on the Fortschritt page.
function isLeech(key) {
  const entry = progress[key];
  return Boolean(entry && entry.lapses >= LEECH_LAPSES);
}

// ---------- Scheduling ----------

// The next state of a card after rating it – without saving (also used for the button labels).
function nextState(key, grade) {
  const today = dateString(0);
  const old = progress[key];
  const e = old
    ? Object.assign({}, old)
    : { ivl: 0, ease: START_EASE, reps: 0, lapses: 0, last: today };
  const elapsed = old ? Math.max(daysBetween(e.last, today), 0) : 0;

  if (grade === GRADE.again) {
    if (e.ivl > 0) e.lapses++;
    e.ease = Math.max(MIN_EASE, e.ease - 0.2);
    e.ivl = 0;
  } else if (e.ivl === 0) {
    // New or just forgotten: first step out of "learning"
    e.ivl = grade === GRADE.easy ? 4 : 1;
    if (grade === GRADE.hard) e.ease = Math.max(MIN_EASE, e.ease - 0.15);
  } else if (elapsed < e.ivl) {
    // Practised before it was due (extra practice): grow only from the time that really passed
    // (same day = 0 days → the interval stays as it is)
    const grown = Math.round(elapsed * e.ease * (grade === GRADE.easy ? 1.3 : 1));
    if (grade !== GRADE.hard) e.ivl = Math.max(e.ivl, grown);
  } else {
    const late = elapsed - e.ivl;  // answering right although it was overdue counts a bit extra
    if (grade === GRADE.hard) {
      e.ivl = Math.max(e.ivl + 1, Math.round(e.ivl * 1.2));
      e.ease = Math.max(MIN_EASE, e.ease - 0.15);
    } else if (grade === GRADE.good) {
      e.ivl = Math.max(e.ivl + 1, Math.round((e.ivl + late / 2) * e.ease));
      // Slowly win back ease lost to earlier mistakes, so a card is not "hard" forever
      if (e.ease < START_EASE) e.ease = Math.min(START_EASE, e.ease + 0.05);
    } else {
      e.ivl = Math.max(e.ivl + 1, Math.round((e.ivl + late) * e.ease * 1.3));
      e.ease += 0.15;
    }
    // A little randomness, so cards learned together do not always come back together
    if (e.ivl >= 4) e.ivl = Math.round(e.ivl * (0.95 + Math.random() * 0.1));
  }
  e.ivl = Math.min(e.ivl, MAX_INTERVAL);
  e.ease = Math.round(e.ease * 100) / 100;
  e.reps++;
  e.last = today;
  e.due = addDays(today, e.ivl);
  e.box = boxFromInterval(e.ivl);
  return e;
}

// Record one rating (1–4) and save immediately.
function review(key, grade) {
  if (!progress[key] && isLimitedKey(key)) countNewCard();
  progress[key] = nextState(key, grade);
  saveProgress();
}

// For tasks that are only right or wrong (quiz, grammar, gaps): right = "Gut", wrong = "Nochmal".
function recordAnswer(key, knewIt) {
  review(key, knewIt ? GRADE.good : GRADE.again);
}

// "gleich", "1 T", "4 T", "3 Wo", "2 Mon" – how long until the card comes back.
function intervalLabel(ivl) {
  if (ivl <= 0) return "gleich";
  if (ivl < 14) return ivl + " T";
  if (ivl < 60) return Math.round(ivl / 7) + " Wo";
  if (ivl < 365) return Math.round(ivl / 30) + " Mon";
  return "1 J";
}

// ---------- New cards per day (like Anki's daily limit) ----------

const NEW_PER_DAY_DEFAULT = 20;

function loadDaily() {
  let daily = null;
  try {
    daily = JSON.parse(localStorage.getItem(DAILY_KEY));
  } catch (err) {
    // fall through
  }
  if (!daily) daily = { limit: NEW_PER_DAY_DEFAULT };
  if (daily.date !== dateString(0)) Object.assign(daily, { date: dateString(0), introduced: 0, extra: 0 });
  return daily;
}

function saveDaily(daily) {
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(daily));
  } catch (err) {
    // not saved – the app still works
  }
}

// First sight of a word or sentence (Italian → German) – the cards the daily limit counts.
// Word keys are the plain Italian text, sentence keys start with "satz|it-de|" (cards.js).
function isLimitedKey(key) {
  return !key.includes("|") || key.startsWith("satz|it-de|");
}

function countNewCard() {
  const daily = loadDaily();
  daily.introduced++;
  saveDaily(daily);
}

// How many new words may still come today.
function newCardsLeftToday() {
  const daily = loadDaily();
  return Math.max(daily.limit + daily.extra - daily.introduced, 0);
}

function newCardsPerDay() {
  return loadDaily().limit;
}

function setNewCardsPerDay(limit) {
  const daily = loadDaily();
  daily.limit = limit;
  saveDaily(daily);
}

// "Mehr neue Wörter" on the start screen: allow some extra new words today.
function addExtraNewCards(count) {
  const daily = loadDaily();
  daily.extra += count;
  saveDaily(daily);
}

// ---------- Choosing cards ----------

// Budget for first-time words and sentences in the session being built (set by app.js);
// pickRound takes new items only while there is budget left. Other cards (grammar,
// conversations, listening …) are not limited.
let newBudget = Infinity;

const LIMITED_KINDS = new Set(["wort", "satz"]);

// Pick the cards for the next round, most important first:
// 1. due cards (most overdue first, then hardest), 2. new cards (see below),
// 3. if nothing else is left: the cards that are due soonest (extra practice).
function pickRound(cards, size) {
  const due = [], fresh = [], later = [];
  for (const card of cards) {
    const status = cardStatus(card.key);
    if (status === "faellig") due.push(card);
    else if (status === "neu") fresh.push(card);
    else later.push(card);
  }
  const byDue = (a, b) => progress[a.key].due.localeCompare(progress[b.key].due);
  due.sort((a, b) => byDue(a, b) || progress[a.key].ease - progress[b.key].ease);
  later.sort(byDue);

  const picked = due.slice(0, size);
  for (const card of mixNewCards(fresh)) {
    if (picked.length >= size) break;
    const limited = LIMITED_KINDS.has(card.kind) && card.dir !== "de-it";
    if (limited && newBudget <= 0) continue;
    if (limited) newBudget--;
    picked.push(card);
  }
  for (const card of later) {
    if (picked.length >= size) break;
    picked.push(card);
  }
  return picked;
}

// New cards come in two queues: items seen for the first time, and German→Italian cards of
// items you already recognise. Each queue is sorted (lowest Stufe and level first, most useful
// first) and they are merged 2 : 1 – so recalling old words never blocks new ones, and the
// other way round.
function mixNewCards(fresh) {
  const order = (a, b) => (a.stufe || 1) - (b.stufe || 1) || a.level - b.level || a.rank - b.rank;
  const firstTime = fresh.filter((card) => card.dir !== "de-it").sort(order);
  const reverse = fresh.filter((card) => card.dir === "de-it").sort(order);
  const mixed = [];
  while (firstTime.length || reverse.length) {
    mixed.push(...firstTime.splice(0, 2), ...reverse.splice(0, 1));
  }
  return mixed;
}

// ---------- Overview numbers (start screen, Fortschritt page) ----------

// Word and sentence cards (both directions) – the ones every session works through.
// Grammar exercises, drills and listening are drawn a few at a time and not counted here.
function isVocabKey(key) {
  return !key.includes("|") || key.startsWith("wort|") || key.startsWith("satz|");
}

// How many word and sentence cards are due today, and on each of the next days.
function dueForecast(days) {
  const today = dateString(0);
  const counts = new Array(days).fill(0);
  for (const [key, entry] of Object.entries(progress)) {
    if (!isVocabKey(key)) continue;
    const inDays = Math.max(daysBetween(today, entry.due), 0);
    if (inDays < days) counts[inDays]++;
  }
  return counts;
}

function resetProgress() {
  progress = {};
  saveProgress();
  try {
    localStorage.removeItem(DAILY_KEY);
  } catch (err) {
    // ignore
  }
}
