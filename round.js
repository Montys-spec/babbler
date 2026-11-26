// Talk-IT – a practice session, put together by the app (see startPractice in app.js).
// A session consists of sections ("Wiederholen", "Neue Wörter", …); each section has tasks of
// one kind. A task is one of
//   { type: "intro", … }                – the title screen of a section (not counted as a task)
//   { type: "card", card }              – a flashcard: tap to reveal, then rate 1–4 (or swipe)
//   { type: "spot", entries }           – a "Fehler finden" task (see spot.js)
//   { type: "wahl" | "luecke" | "tippen" | …, … } – a quiz task (see quiz.js and drills.js)
// Every answer is saved right away (see progress.js).
//
// Like Anki's learning steps: a card you did not know comes back a few tasks later in the
// same session (as a flashcard), so you leave the session having recalled it once.

const RELEARN_GAP = 4;     // a forgotten card comes back after this many tasks …
const RELEARN_MAX = 2;     // … at most this often per session
const INTRO_SHOWN_KEY = "babbler-intros-v1";
const INTRO_TIMES = 3;     // a section's title screen is shown the first 3 times, then only its name

let tasks = [];        // the tasks of the current session (including the section title screens)
let taskIndex = 0;     // index of the current task
let solved = 0;        // tasks done right so far (repeats of forgotten cards not counted)
let sectionScores = []; // [{ name, done, total }] for the result screen
let missedCards = [];  // word/sentence cards answered wrong (for "Fehler wiederholen")
let missedSpots = [];  // "Fehler finden" sentences that were judged wrongly
let missedGaps = [];   // gap sentences answered wrong
let relearnCount = new Map();  // card key → how often it was brought back this session
let revealed = false;  // has the hidden side of the current card been shown?
let levelAtStart = 1;  // to notice when a new Niveau was reached (level.js)

// The swipe gesture: left = "Nochmal", right = "Gut". answer() runs once the card has flown out.
const swiper = makeSwipeable($("card"), {
  canSwipe: () => revealed,
  onSwipe: (direction, grade) => answer(grade || (direction === "right" ? GRADE.good : GRADE.again)),
});

function playRound(list) {
  tasks = list;
  taskIndex = 0;
  solved = 0;
  sectionScores = [];
  missedCards = [];
  missedSpots = [];
  missedGaps = [];
  relearnCount = new Map();
  levelAtStart = currentLevel();
  showTask();
}

// How often each section's title screen was shown already (stored on the device).
function introsShown() {
  try {
    return JSON.parse(localStorage.getItem(INTRO_SHOWN_KEY)) || {};
  } catch (err) {
    return {};
  }
}

// A session made of sections: [{ name, text, unit?, tasks }]. A section gets a title screen
// while it is still new to you; the grammar section shows the explanation of a new unit
// the first two times (it stays readable in the Grammatik tab).
function playSections(sections) {
  const shown = introsShown();
  const list = [];
  sections.forEach((section, i) => {
    const id = section.unit ? "unit:" + section.unit.id : section.name;
    if ((shown[id] || 0) < (section.unit ? 2 : INTRO_TIMES)) {
      list.push({ type: "intro", section: section, step: i + 1, steps: sections.length });
      shown[id] = (shown[id] || 0) + 1;
    }
    for (const task of section.tasks) list.push(Object.assign(task, { sectionName: section.name }));
  });
  try {
    localStorage.setItem(INTRO_SHOWN_KEY, JSON.stringify(shown));
  } catch (err) {
    // not saved – title screens just keep showing
  }
  playRound(list);
  sectionScores = sections.map((section) => ({ name: section.name, done: 0, total: section.tasks.length }));
}

// Play only these cards again (used by "Fehler wiederholen" and "Schwierige üben").
function playCards(cards, name) {
  playRound(shuffle(cards).map((card) => ({ type: "card", card: card, sectionName: name || "Wiederholen" })));
}

// Every task screen has its own counter, section name and progress bar; keep them in sync.
// Section title screens do not count as tasks.
function updateProgress() {
  const real = tasks.filter((task) => task.type !== "intro");
  const before = tasks.slice(0, taskIndex).filter((task) => task.type !== "intro").length;
  const text = Math.min(before + 1, real.length) + " / " + real.length;
  const width = (before / real.length) * 100 + "%";
  const task = tasks[taskIndex];
  const section = task ? (task.retry ? "Nochmal" : task.sectionName || "") : "";
  for (const el of document.querySelectorAll(".counter")) el.textContent = text;
  for (const el of document.querySelectorAll(".progress-bar")) el.style.width = width;
  for (const el of document.querySelectorAll(".topbar-section")) el.textContent = section;
}

function showTask() {
  updateProgress();
  const task = tasks[taskIndex];
  if (task.type === "intro") {
    showScreen("intro");
    showIntro(task);
  } else if (task.type === "card") {
    showScreen("card");
    showCard(task.card);
  } else if (task.type === "spot") {
    showScreen("spot");
    showSpotTask(task.entries);
  } else {
    showScreen("quiz");
    showQuizTask(task);
  }
}

// Called by every task type when it is finished (done = true / false; null for a title screen).
function finishTask(done) {
  const task = tasks[taskIndex];
  if (done && !task.retry) {
    solved++;
    addStep();  // one step forward in the current Etappe (journey.js)
    const score = sectionScores.find((s) => s.name === task.sectionName);
    if (score) score.done++;
  }
  taskIndex++;
  if (taskIndex < tasks.length) {
    showTask();
  } else {
    showRoundResult();
  }
}

// A card you did not know comes back a few tasks later, inside the same section.
function relearnLater(card) {
  if (!card || !LIMITED_KINDS.has(card.kind)) return;
  const count = relearnCount.get(card.key) || 0;
  if (count >= RELEARN_MAX) return;
  relearnCount.set(card.key, count + 1);
  let end = taskIndex + 1;
  while (end < tasks.length && tasks[end].type !== "intro") end++;  // end of this section
  const at = Math.min(taskIndex + 1 + RELEARN_GAP, end);
  tasks.splice(at, 0, { type: "card", card: card, retry: true, sectionName: tasks[taskIndex].sectionName });
}

// ---------- Section title screens ----------

// "Abschnitt 2 von 5 · Vokabel-Check" with a one-line explanation of the task type.
// The grammar section shows the explanation of its unit here.
function showIntro(task) {
  const section = task.section;
  $("intro-step").textContent = "Abschnitt " + task.step + " von " + task.steps;
  $("intro-title").textContent = section.name;
  $("intro-text").textContent = section.text;
  const box = $("intro-explanation");
  box.classList.toggle("hidden", !section.unit);
  if (section.unit) renderExplanation(box, section.unit);
  $("btn-intro").textContent = section.unit ? "Übungen starten" : "Los geht's";
}

function leaveIntro() {
  if (tasks[taskIndex] && tasks[taskIndex].type === "intro") finishTask(null);
}

$("btn-intro").addEventListener("click", leaveIntro);
document.addEventListener("keydown", (e) => {
  if ($("screen-intro").classList.contains("hidden") || e.key !== "Enter") return;
  e.preventDefault();
  e.stopImmediatePropagation();  // otherwise the same Enter would also reveal the first card
  leaveIntro();
});

// ---------- Flashcards ----------

// 🔊 in the card's corner, reads the Italian side. On German→Italian cards it only
// appears after revealing (otherwise it would give the answer away) – see style.css.
// On speaking cards it reads the question first and the model answer after revealing.
const cardSpeak = makeSpeakButton(() => {
  const card = tasks[taskIndex].card;
  return card.kind === "sprechen" && !revealed ? card.item.q : card.item.it;
});
cardSpeak.classList.add("card-speak");
$("card").append(cardSpeak);

const RATE_BUTTONS = [...document.querySelectorAll(".rate")];

// Fill the card, hidden side still covered. The fade animations are switched off while the
// card is refilled – otherwise the new answer would be visible for a moment, fading out.
function showCard(card) {
  revealed = false;
  $("card").classList.add("no-anim");
  $("card").classList.remove("revealed");
  const isNew = boxOf(card.key) < 0;
  const task = tasks[taskIndex];
  $("card-badge").textContent = task.retry ? "Nochmal" : isNew ? "Neu" : "";
  $("card-badge").className = "card-badge" + (task.retry ? " retry" : isNew ? " new" : "");
  if (card.kind === "sprechen") {
    showSpeakingCard(card);
  } else {
    // Small line on top, e.g. "Zahlen · Italienisch → Deutsch"
    const direction = card.dir === "it-de" ? "Italienisch → Deutsch" : "Deutsch → Italienisch";
    $("card-cat").textContent = card.item.cat + " · " + direction;
    const italianFace = card.dir === "it-de" ? $("card-front") : $("card-back");
    const germanFace = card.dir === "it-de" ? $("card-back") : $("card-front");
    setItalian(italianFace, card.item);
    germanFace.textContent = card.item.de;
    italianFace.lang = "it";
    germanFace.lang = "de";
    // Plural, shown after revealing (only for nouns that have one)
    $("card-extra").textContent = card.item.pl ? "Mehrzahl: " + card.item.pl : "";
    $("card-hint").textContent = "";
    $("hint-before").textContent = "Tippen zum Aufdecken";
  }
  $("card").classList.toggle("long", card.kind !== "wort");  // smaller text for sentences
  $("card").classList.toggle("italian-hidden", card.dir === "de-it");
  $("answer-buttons").classList.add("inactive");
  swiper.reset();
  void $("card").offsetWidth;  // apply the covered state at once, then allow animations again
  $("card").classList.remove("no-anim");
}

// A conversation turn (speak.js): question + German hint what to say; after tapping
// the model answer, the German meaning of the question and other possible answers.
function showSpeakingCard(card) {
  const turn = card.item;
  $("card-cat").textContent = turn.cat + " · " + turn.step;
  $("card-front").textContent = turn.q;
  $("card-front").lang = "it";
  $("card-hint").textContent = "🗣 " + turn.hint;
  $("card-back").textContent = turn.answers[0];
  $("card-back").lang = "it";
  const others = turn.answers.slice(1);
  $("card-extra").textContent = "„" + turn.qDe + "“" + (others.length ? " · auch: " + others.join(" / ") : "");
  $("hint-before").textContent = "Laut antworten, dann tippen";
  speak(turn.q);
}

// Uncover the hidden side and show the rating buttons with the time until the card returns.
function reveal() {
  if (revealed) return;
  revealed = true;
  const card = tasks[taskIndex].card;
  for (const button of RATE_BUTTONS) {
    const grade = Number(button.dataset.grade);
    button.querySelector(".rate-ivl").textContent = intervalLabel(nextState(card.key, grade).ivl);
  }
  $("card").classList.add("revealed");
  $("answer-buttons").classList.remove("inactive");
}

// Save the rating and move on; "Nochmal" brings the card back later in this session.
function answer(grade) {
  const card = tasks[taskIndex].card;
  review(card.key, grade);
  if (grade === GRADE.again) {
    if (!tasks[taskIndex].retry) missedCards.push(card);
    relearnLater(card);
  }
  finishTask(grade !== GRADE.again);
}

function rate(grade) {
  if (!revealed) return;
  swiper.fly(grade === GRADE.again ? "left" : "right", grade);
}

// ---------- Result ----------

function showRoundResult() {
  updateProgress();
  const total = tasks.filter((task) => task.type !== "intro" && !task.retry).length;
  $("score-num").textContent = solved + " / " + total;
  $("score-label").textContent = "Aufgaben gelöst";
  $("score-ring").style.setProperty("--share", total ? solved / total : 0);

  // How each section went, e.g. "Vokabeln 7 / 8"
  const sectionList = $("section-results");
  sectionList.innerHTML = "";
  for (const score of sectionScores) {
    const row = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = score.name;
    const value = document.createElement("span");
    value.className = "section-score";
    value.textContent = score.done + " / " + score.total;
    row.append(name, value);
    sectionList.append(row);
  }
  sectionList.classList.toggle("hidden", sectionScores.length === 0);

  // When things come back: tomorrow and in the next 7 days
  const forecast = dueForecast(8);
  const week = forecast.slice(1).reduce((a, b) => a + b, 0);
  $("result-forecast").textContent =
    "Morgen fällig: " + forecast[1] + " · in den nächsten 7 Tagen: " + week +
    ". Was du schwer fandest, kommt früher wieder.";

  // The way to the next Niveau after this round (level.js)
  const info = levelInfo();
  $("level-result-text").textContent = "Niveau " + info.level + " · " + levelHintText(info);
  $("level-result-bar").style.width = levelShare(info) * 100 + "%";

  // New Niveau reached during this session? Say what it brings.
  const level = currentLevel();
  $("level-up").classList.toggle("hidden", level <= levelAtStart);
  if (level > levelAtStart) {
    const step = LEVELS[level - 1];
    $("level-up").textContent =
      "Niveau " + level + " erreicht: " + step.name + (step.unlocks ? " · neu: " + step.unlocks : "");
  }

  // Everything that went wrong: missed cards, then gaps, then misjudged "Fehler finden" sentences.
  const list = $("missed-list");
  list.innerHTML = "";
  const addItem = (bold, rest) => {
    const item = document.createElement("li");
    const strong = document.createElement("strong");
    strong.textContent = bold;
    item.append(strong, " – " + rest);
    list.append(item);
  };
  for (const card of missedCards) addItem(card.front, card.back);
  for (const gap of missedGaps) addItem(gapSolved(gap), gap.why);
  for (const entry of missedSpots) {
    addItem(entry.sentence.it, entry.wrong ? entry.sentence.why : "Dieser Satz war richtig.");
  }

  const anyMissed = missedCards.length + missedGaps.length + missedSpots.length > 0;
  $("missed-box").classList.toggle("hidden", !anyMissed);
  $("btn-repeat").classList.toggle("hidden", missedCards.length === 0);
  $("btn-repeat").textContent = "Fehler nochmal üben (" + missedCards.length + ")";
  showScreen("done");
}

// Only treat a click as "reveal" – after revealing, the card is rated instead.
$("card").addEventListener("click", reveal);
for (const button of RATE_BUTTONS) {
  button.addEventListener("click", () => rate(Number(button.dataset.grade)));
}
$("btn-repeat").addEventListener("click", () => playCards(missedCards, "Fehler üben"));

// Keyboard (desktop): Space/Enter reveals; 1–4 rate; ← = Nochmal, → = Gut.
document.addEventListener("keydown", (e) => {
  if ($("screen-card").classList.contains("hidden")) return;
  if (!revealed && (e.key === " " || e.key === "Enter")) {
    e.preventDefault();
    reveal();
  } else if (revealed && e.key >= "1" && e.key <= "4") {
    rate(Number(e.key));
  } else if (revealed && (e.key === "ArrowRight" || e.key === " " || e.key === "Enter")) {
    e.preventDefault();
    rate(GRADE.good);
  } else if (revealed && e.key === "ArrowLeft") {
    rate(GRADE.again);
  }
});
