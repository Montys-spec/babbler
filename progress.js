// Talk-IT – learning progress and personal mnemonics, stored on this device only (localStorage).
//
// Spaced repetition like Anki (SM-2): every card has its own interval and "ease".
// After each answer you rate how well you knew it:
//   1 Nochmal – forgotten: the card comes back in this session (mature cards keep partial stability)
//   2 Schwer  – knew it with effort: shorter interval, ease drops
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
const NOTES_KEY = "babbler-notes-v1";
const OLD_BOX_DAYS = [0, 1, 3, 7, 14, 30];  // interval of each box of the old system
const LEARNED_BOX = 3;   // box 3 = interval of a week or more → the card counts as "sicher"
const START_EASE = 2.5;
const MIN_EASE = 1.3;
const MAX_EASE = 3.5;
const MAX_INTERVAL = 365;
const LEECH_LAPSES = 4;  // forgotten this often after it was known → "schwierig"
const LEECH_RECOVER_IVL = 21;    // mastered for 3+ weeks …
const LEECH_RECOVER_STREAK = 3;  // … and 3 right answers in a row → no longer "schwierig"
const GRADE = { again: 1, hard: 2, good: 3, easy: 4 };

// Migrate the 4 grammar exercise keys whose gap spacing was normalized so no progress is lost.
const MIGRATE_KEYS = {
  "gram|artikel|___amico di Marco è simpatico.": "gram|artikel|___ amico di Marco è simpatico.",
  "gram|artikel|Vorrei ___insalata.": "gram|artikel|Vorrei ___ insalata.",
  "gram|artikel|___isola è bellissima.": "gram|artikel|___ isola è bellissima.",
  "gram|praepositionen-artikel|Vengo ___ufficio.": "gram|praepositionen-artikel|Vengo ___ ufficio.",
};

// Shape: { "<card key>": { box, due, ivl, ease, reps, lapses, last, streak?, relearnIvl? }, ... }
let progress = loadProgress();
let dailyCache = null;

function loadProgress() {
  let data = {};
  try {
    data = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (err) {
    return {};  // storage blocked or broken → start fresh, the app still works
  }
  for (const [oldKey, newKey] of Object.entries(MIGRATE_KEYS)) {
    if (data[oldKey] && !data[newKey]) {
      data[newKey] = data[oldKey];
      delete data[oldKey];
    }
  }
  // Entries from the old box system get an interval and ease that match their box.
  for (const entry of Object.values(data)) {
    if (!entry || typeof entry !== "object") continue;
    if (!entry.due || typeof entry.due !== "string") entry.due = dateString(0);
    if (entry.ease === undefined) {
      entry.ivl = OLD_BOX_DAYS[entry.box] || 0;
      entry.ease = START_EASE;
      entry.reps = entry.box || 0;
      entry.lapses = 0;
      entry.last = addDays(entry.due, -entry.ivl);
    }
    if (entry.streak === undefined) entry.streak = entry.ivl > 0 ? Math.min(entry.reps || 1, 3) : 0;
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

// ---------- Personal mnemonics ("Eselsbrücken") ----------

let notes = loadNotes();

function loadNotes() {
  try {
    const saved = JSON.parse(localStorage.getItem(NOTES_KEY));
    if (saved && typeof saved === "object" && !Array.isArray(saved)) return saved;
  } catch (err) {
    // ignore
  }
  return {};
}

function saveNotes() {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  } catch (err) {
    // not saved – the app still works
  }
}

function noteOf(it) {
  return (it && notes[it]) || "";
}

function setNote(it, text) {
  if (!it) return;
  const cleaned = String(text || "").trim().slice(0, 180);
  if (cleaned) notes[it] = cleaned;
  else delete notes[it];
  saveNotes();
}

function resetNotes() {
  notes = {};
  try {
    localStorage.removeItem(NOTES_KEY);
  } catch (err) {
    // ignore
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
// Recovers automatically once mastered (interval ≥ 21 days and 3+ right answers in a row).
function isLeech(key) {
  const entry = progress[key];
  if (!entry || entry.lapses < LEECH_LAPSES) return false;
  if (entry.ivl >= LEECH_RECOVER_IVL && (entry.streak || 0) >= LEECH_RECOVER_STREAK) return false;
  return true;
}

// ---------- Scheduling ----------

// The next state of a card after rating it – without saving (also used for the button labels).
// options: { today?: "YYYY-MM-DD", fuzz?: number }
function nextState(key, grade, options) {
  const opts = options || {};
  const today = opts.today || dateString(0);
  const old = progress[key];
  const e = old
    ? Object.assign({}, old)
    : { ivl: 0, ease: START_EASE, reps: 0, lapses: 0, last: today, streak: 0 };
  const elapsed = old ? Math.max(daysBetween(e.last, today), 0) : 0;
  let customDue = null;

  if (grade === GRADE.again) {
    // Missing a brand-new card on its very first day (e.g. in Vokabel-Check right after
    // Neue Wörter) is initial learning, not a lapse of a learned memory.
    const brandNewToday = Boolean(old && old.last === today && (old.reps || 0) <= 1);
    if (e.ivl > 0 && !brandNewToday) {
      e.lapses++;
      // Soften the lapse cliff: a mature card keeps 25% stability after relearning
      if (e.ivl >= 4) e.relearnIvl = Math.max(2, Math.round(e.ivl * 0.25));
      else delete e.relearnIvl;
    } else if (e.ivl === 0 && e.relearnIvl) {
      const lowered = Math.round(e.relearnIvl * 0.5);
      if (lowered >= 2) e.relearnIvl = lowered;
      else delete e.relearnIvl;
    }
    e.streak = 0;
    e.ease = Math.max(MIN_EASE, e.ease - 0.2);
    e.ivl = 0;
  } else if (e.ivl === 0) {
    // New or relearning: distinct outcomes for Hard (1 T) vs Good (2+ T) vs Easy (4+ T)
    e.streak = (e.streak || 0) + 1;
    if (e.relearnIvl && e.relearnIvl >= 2) {
      if (grade === GRADE.hard) {
        e.ivl = Math.max(1, Math.min(e.relearnIvl - 1, Math.round(e.relearnIvl * 0.5)));
        e.ease = Math.max(MIN_EASE, e.ease - 0.15);
      } else if (grade === GRADE.good) {
        e.ivl = e.relearnIvl;
      } else {
        e.ivl = Math.max(4, Math.round(e.relearnIvl * 1.3));
        e.ease = Math.min(MAX_EASE, e.ease + 0.1);
      }
      delete e.relearnIvl;
    } else {
      if (grade === GRADE.hard) {
        e.ivl = 1;
        e.ease = Math.max(MIN_EASE, e.ease - 0.15);
      } else if (grade === GRADE.good) {
        e.ivl = 2;
      } else {
        e.ivl = 4;
        e.ease = Math.min(MAX_EASE, e.ease + 0.1);
      }
      delete e.relearnIvl;
    }
  } else if (today < e.due) {
    // Practised before it was due (extra practice):
    // Hard must never postpone the due date further out; Good preserves due unless elapsed grew it.
    e.streak = (e.streak || 0) + 1;
    const remaining = Math.max(1, daysBetween(today, e.due));
    if (grade === GRADE.hard) {
      e.ease = Math.max(MIN_EASE, e.ease - 0.1);
      const nextWait = Math.max(1, Math.min(remaining, Math.round(e.ivl * 0.8)));
      e.ivl = Math.min(e.ivl, Math.max(1, elapsed + nextWait));
      customDue = addDays(today, nextWait);
    } else if (grade === GRADE.good) {
      const grown = Math.round(elapsed * e.ease);
      if (grown > e.ivl) {
        e.ivl = grown;
        customDue = addDays(today, e.ivl);
      } else {
        customDue = e.due;
      }
    } else {
      e.ease = Math.min(MAX_EASE, e.ease + 0.1);
      const grown = Math.round(elapsed * e.ease * 1.3);
      if (grown > e.ivl) {
        e.ivl = grown;
        customDue = addDays(today, e.ivl);
      } else {
        const nextWait = Math.max(remaining + 1, Math.round(e.ivl * 1.15));
        e.ivl = Math.max(e.ivl, nextWait);
        customDue = addDays(today, nextWait);
      }
    }
  } else {
    e.streak = (e.streak || 0) + 1;
    const late = Math.max(0, daysBetween(e.due, today));  // answering right although it was overdue counts a bit extra
    const fuzz = opts.fuzz !== undefined ? opts.fuzz : 0.95 + Math.random() * 0.1;
    if (grade === GRADE.hard) {
      e.ivl = Math.max(e.ivl + 1, Math.round(e.ivl * 1.2));
      e.ease = Math.max(MIN_EASE, e.ease - 0.15);
    } else if (grade === GRADE.good) {
      e.ivl = Math.max(e.ivl + 1, Math.round((e.ivl + late / 2) * e.ease));
      // Slowly win back ease lost to earlier mistakes, so a card is not "hard" forever
      if (e.ease < START_EASE) e.ease = Math.min(START_EASE, e.ease + 0.05);
    } else {
      e.ivl = Math.max(e.ivl + 1, Math.round((e.ivl + late) * e.ease * 1.3));
      e.ease = Math.min(MAX_EASE, e.ease + 0.15);
    }
    // A little randomness, so cards learned together do not always come back together
    if (e.ivl >= 4) e.ivl = Math.max(2, Math.round(e.ivl * fuzz));
  }
  e.ivl = Math.min(e.ivl, MAX_INTERVAL);
  e.ease = Math.round(e.ease * 100) / 100;
  e.reps++;
  e.last = today;
  e.due = customDue || addDays(today, e.ivl);
  e.box = boxFromInterval(e.ivl);
  return e;
}

// Compute all 4 rating states once (with one shared fuzz) so displayed button intervals match
// the exact state committed on tap, and Hard <= Good <= Easy stays monotonic.
function previewStates(key, today) {
  const fuzz = 0.95 + Math.random() * 0.1;
  const opts = { today: today || dateString(0), fuzz: fuzz };
  return {
    1: nextState(key, GRADE.again, opts),
    2: nextState(key, GRADE.hard, opts),
    3: nextState(key, GRADE.good, opts),
    4: nextState(key, GRADE.easy, opts),
  };
}

// Record one rating (1–4) and save immediately. If a precomputed preview state is passed,
// commit that exact state so what the user saw on the button is what gets saved.
function review(key, grade, precomputedState) {
  if (!progress[key] && isLimitedKey(key)) countNewCard();
  progress[key] = precomputedState ? Object.assign({}, precomputedState) : nextState(key, grade);
  saveProgress();
}

// For tasks that are only right or wrong (quiz, grammar, gaps): right = "Gut", wrong = "Nochmal".
function recordAnswer(key, knewIt) {
  review(key, knewIt ? GRADE.good : GRADE.again);
}

// Snapshot & restore a single card + daily counter for 1-step Undo.
function snapshotCard(key) {
  return {
    key: key,
    hadEntry: Boolean(progress[key]),
    entry: progress[key] ? Object.assign({}, progress[key]) : null,
    daily: Object.assign({}, loadDaily()),
  };
}

function restoreCardSnapshot(snap) {
  if (!snap) return;
  if (snap.hadEntry && snap.entry) progress[snap.key] = Object.assign({}, snap.entry);
  else delete progress[snap.key];
  saveProgress();
  if (snap.daily) saveDaily(Object.assign({}, snap.daily));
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
  const today = dateString(0);
  if (dailyCache && dailyCache.date === today) return dailyCache;
  let daily = null;
  try {
    daily = JSON.parse(localStorage.getItem(DAILY_KEY));
  } catch (err) {
    // fall through
  }
  if (!daily || typeof daily !== "object") daily = { limit: NEW_PER_DAY_DEFAULT };
  if (daily.date !== today) Object.assign(daily, { date: today, introduced: 0, extra: 0 });
  dailyCache = daily;
  return dailyCache;
}

function saveDaily(daily) {
  dailyCache = daily;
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

// Relative overdue factor: elapsed / interval. Manageable due cards (<= 2×) are interleaved
// 2:1 with heavily overdue cards (> 2×) so returning after a break does not hit a solid wall.
function sortDueCards(due, today) {
  const ratio = (card) => {
    const e = progress[card.key];
    if (!e || e.ivl <= 0) return 0;  // relearning cards first
    return Math.max(0, daysBetween(e.last || e.due, today)) / Math.max(1, e.ivl);
  };
  const cmp = (a, b) =>
    ratio(a) - ratio(b) ||
    progress[a.key].ease - progress[b.key].ease ||
    progress[a.key].due.localeCompare(progress[b.key].due);

  const manageable = [];
  const heavy = [];
  for (const card of due) {
    if (ratio(card) <= 2) manageable.push(card);
    else heavy.push(card);
  }
  manageable.sort(cmp);
  heavy.sort(cmp);

  const ordered = [];
  let i = 0, j = 0;
  while (i < manageable.length || j < heavy.length) {
    if (i < manageable.length) ordered.push(manageable[i++]);
    if (i < manageable.length) ordered.push(manageable[i++]);
    if (j < heavy.length) ordered.push(heavy[j++]);
  }
  return ordered;
}

// Pick the cards for the next round, most important first:
// 1. due cards (interleaved by relative overdue factor), 2. new cards (see below),
// 3. if nothing else is left: the cards that are due soonest (extra practice).
function pickRound(cards, size) {
  const today = dateString(0);
  const due = [], fresh = [], later = [];
  for (const card of cards) {
    const status = cardStatus(card.key);
    if (status === "faellig") due.push(card);
    else if (status === "neu") fresh.push(card);
    else later.push(card);
  }
  const byDue = (a, b) => progress[a.key].due.localeCompare(progress[b.key].due);
  const sortedDue = sortDueCards(due, today);
  later.sort(byDue);

  const picked = sortedDue.slice(0, size);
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
// first) and merged 2 : 1 in O(N) time – so recalling old words never blocks new ones.
function mixNewCards(fresh) {
  const order = (a, b) => (a.stufe || 1) - (b.stufe || 1) || a.level - b.level || a.rank - b.rank;
  const firstTime = fresh.filter((card) => card.dir !== "de-it").sort(order);
  const reverse = fresh.filter((card) => card.dir === "de-it").sort(order);
  const mixed = [];
  let i = 0, j = 0;
  while (i < firstTime.length || j < reverse.length) {
    if (i < firstTime.length) mixed.push(firstTime[i++]);
    if (i < firstTime.length) mixed.push(firstTime[i++]);
    if (j < reverse.length) mixed.push(reverse[j++]);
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
// Optional filterKeys (a Set of card keys) restricts the forecast to the active focus topic.
function dueForecast(days, filterKeys) {
  const today = dateString(0);
  const counts = new Array(days).fill(0);
  for (const [key, entry] of Object.entries(progress)) {
    if (filterKeys ? !filterKeys.has(key) : !isVocabKey(key)) continue;
    const inDays = Math.max(daysBetween(today, entry.due), 0);
    if (inDays < days) counts[inDays]++;
  }
  return counts;
}

function resetProgress() {
  progress = {};
  dailyCache = null;
  saveProgress();
  try {
    localStorage.removeItem(DAILY_KEY);
  } catch (err) {
    // ignore
  }
}
