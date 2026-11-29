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
// same session (listening tasks come back as listening tasks, never as visual flashcards).

const RELEARN_GAP = 4;     // a forgotten card comes back after this many tasks …
const RELEARN_MAX = 2;     // … at most this often per session
const INTRO_SHOWN_KEY = "babbler-intros-v1";
const INTRO_TIMES = 3;     // a section's title screen is shown the first 3 times, then only its name

let tasks = [];         // the tasks of the current session (including the section title screens)
let taskIndex = 0;      // index of the current task
let solved = 0;         // tasks done right so far (repeats of forgotten cards not counted)
let sectionScores = []; // [{ name, done, total }] for the result screen
let missedCards = [];   // word/sentence/listening cards answered wrong
let missedSpots = [];   // "Fehler finden" sentences that were judged wrongly
let missedGaps = [];    // gap sentences answered wrong
let missedDrills = [];  // missed artikel, mehrzahl, verb, satzbau tasks ({ bold, rest })
let relearnCount = new Map();  // card key → how often it was brought back this session
let revealed = false;   // has the hidden side of the current card been shown?
let levelAtStart = 1;   // to notice when a new Niveau was reached (level.js)
let currentPreviews = null;  // cached SM-2 states for grades 1–4 of the revealed card
let lastCardUndo = null;     // 1-step Undo snapshot for the previous flashcard rating
let inSession = false;

// The swipe gesture: left = "Nochmal", right = "Gut". answer() runs once the card has flown out.
const swiper = typeof document !== "undefined" && $("card")
  ? makeSwipeable($("card"), {
      canSwipe: () => revealed && !isNoteEditorOpen(),
      onSwipe: (direction, grade) => answer(grade || (direction === "right" ? GRADE.good : GRADE.again)),
    })
  : null;

function isNoteEditorOpen() {
  const form = $("card-note-form");
  return Boolean(form && !form.classList.contains("hidden"));
}

function playRound(list, initialSections) {
  if (!list || !list.length) {
    inSession = false;
    showEmptySessionNotice();
    return;
  }
  tasks = list;
  taskIndex = 0;
  solved = 0;
  sectionScores = initialSections || [];
  missedCards = [];
  missedSpots = [];
  missedGaps = [];
  missedDrills = [];
  relearnCount = new Map();
  currentPreviews = null;
  lastCardUndo = null;
  inSession = true;
  levelAtStart = currentLevel();
  showTask();
}

function showEmptySessionNotice() {
  if (typeof showStart === "function") showStart();
  const err = $("error");
  if (err) {
    err.textContent = "Für dieses Thema gibt es gerade keine offenen Aufgaben. Wähle „Alle Themen“ oder füge neue Wörter hinzu.";
    err.classList.remove("hidden");
  }
}

// How often each section's title screen was shown already (stored on the device).
function introsShown() {
  try {
    return JSON.parse(localStorage.getItem(INTRO_SHOWN_KEY)) || {};
  } catch (err) {
    return {};
  }
}

function resetIntros() {
  try {
    localStorage.removeItem(INTRO_SHOWN_KEY);
  } catch (err) {
    // ignore
  }
}

// A session made of sections: [{ name, text, unit?, tasks }]. A section gets a title screen
// while it is still new to you; the grammar section shows the explanation of a new unit
// the first two times (it stays readable in the Grammatik tab).
function playSections(sections) {
  const nonEmpty = (sections || []).filter((s) => s.tasks && s.tasks.length);
  if (!nonEmpty.length) {
    showEmptySessionNotice();
    return;
  }
  const shown = introsShown();
  const list = [];
  nonEmpty.forEach((section, i) => {
    const id = section.unit ? "unit:" + section.unit.id : section.name;
    if ((shown[id] || 0) < (section.unit ? 2 : INTRO_TIMES)) {
      list.push({ type: "intro", section: section, step: i + 1, steps: nonEmpty.length });
      shown[id] = (shown[id] || 0) + 1;
    }
    for (const task of section.tasks) list.push(Object.assign(task, { sectionName: section.name }));
  });
  try {
    localStorage.setItem(INTRO_SHOWN_KEY, JSON.stringify(shown));
  } catch (err) {
    // not saved – title screens just keep showing
  }
  const scores = nonEmpty.map((section) => ({ name: section.name, done: 0, total: section.tasks.length }));
  playRound(list, scores);
}

// Play only these cards again (used by "Fehler wiederholen" and "Schwierige üben").
function playCards(cards, name) {
  if (!cards || !cards.length) {
    showEmptySessionNotice();
    return;
  }
  playRound(shuffle(cards).map((card) => ({ type: "card", card: card, sectionName: name || "Wiederholen" })));
}

// Quit a running session, asking for confirmation if progress has been made.
function quitSession() {
  if (typeof stopSpeaking === "function") stopSpeaking();
  if (swiper) swiper.cancel();
  if (inSession && solved > 0 && currentScreen !== "done") {
    if (!confirm("Runde wirklich beenden? Dein bisheriger Fortschritt in dieser Runde ist gespeichert.")) {
      if (swiper && currentScreen === "card") swiper.reset();
      return;
    }
  }
  inSession = false;
  lastCardUndo = null;
  if (typeof showStart === "function") showStart();
}

// Update only the active screen's counter, section name and progress bar (avoids touching hidden screens).
// Section title screens do not count as tasks.
function updateProgress(screenName) {
  const targetScreen = $("screen-" + (screenName || currentScreen));
  if (!targetScreen) return;
  const real = tasks.filter((task) => task.type !== "intro");
  const total = real.length;
  const before = tasks.slice(0, taskIndex).filter((task) => task.type !== "intro").length;
  const text = total ? Math.min(before + 1, total) + " / " + total : "0 / 0";
  const width = total ? (before / total) * 100 + "%" : "0%";
  const task = tasks[taskIndex];
  const section = task ? (task.retry ? "Nochmal" : task.sectionName || "") : "";
  const counterEl = targetScreen.querySelector(".counter");
  const barEl = targetScreen.querySelector(".progress-bar");
  const sectionEl = targetScreen.querySelector(".topbar-section");
  if (counterEl) counterEl.textContent = text;
  if (barEl) barEl.style.width = width;
  if (sectionEl) sectionEl.textContent = section;
}

function updateUndoVisibility() {
  const canUndo = Boolean(lastCardUndo);
  if ($("btn-undo")) $("btn-undo").classList.toggle("hidden", !canUndo);
  if ($("btn-done-undo")) $("btn-done-undo").classList.toggle("hidden", !canUndo);
}

function showTask() {
  if (typeof stopSpeaking === "function") stopSpeaking();
  const task = tasks[taskIndex];
  if (!task) {
    showRoundResult();
    return;
  }
  if (task.type === "intro") {
    showScreen("intro");
    updateProgress("intro");
    showIntro(task);
  } else if (task.type === "card") {
    showScreen("card");
    updateProgress("card");
    showCard(task.card);
    updateUndoVisibility();
  } else if (task.type === "spot") {
    lastCardUndo = null;
    showScreen("spot");
    updateProgress("spot");
    showSpotTask(task.entries);
  } else {
    lastCardUndo = null;
    showScreen("quiz");
    updateProgress("quiz");
    showQuizTask(task);
  }
}

// Called by every task type when it is finished (done = true / false; null for a title screen).
function finishTask(done) {
  const task = tasks[taskIndex];
  if (task && done && !task.retry) {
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
// Listening cards ("hoeren") replay as listening/dictation tasks – never as visual flashcards.
// Returns the insertion index (or -1 if not inserted) so 1-step Undo can cleanly remove it.
function relearnLater(card, sourceTask) {
  if (!card) return -1;
  const isListening = card.kind === "hoeren";
  if (!isListening && !LIMITED_KINDS.has(card.kind)) return -1;
  const count = relearnCount.get(card.key) || 0;
  if (count >= RELEARN_MAX) return -1;
  relearnCount.set(card.key, count + 1);
  let end = taskIndex + 1;
  while (end < tasks.length && tasks[end].type !== "intro") end++;  // end of this section
  const at = Math.min(taskIndex + 1 + RELEARN_GAP, end);
  const sectionName = tasks[taskIndex] ? tasks[taskIndex].sectionName : "";
  if (isListening && sourceTask) {
    const retryTask = Object.assign({}, sourceTask, { retry: true, sectionName: sectionName });
    if (sourceTask.options) retryTask.options = shuffle(sourceTask.options);
    tasks.splice(at, 0, retryTask);
  } else {
    tasks.splice(at, 0, { type: "card", card: card, retry: true, sectionName: sectionName });
  }
  return at;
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

// ---------- Flashcards ----------

function currentCardSpeakText() {
  const task = tasks[taskIndex];
  if (!task || !task.card) return "";
  const card = task.card;
  return card.kind === "sprechen" && !revealed ? card.item.q : card.item.it;
}

function canSpeakCurrentCard() {
  const task = tasks[taskIndex];
  if (!task || !task.card) return false;
  return task.card.dir !== "de-it" || revealed;
}

const RATE_BUTTONS = typeof document !== "undefined" ? [...document.querySelectorAll(".rate")] : [];

function setAnswerButtonsActive(active) {
  const box = $("answer-buttons");
  if (!box) return;
  box.classList.toggle("inactive", !active);
  box.inert = !active;
  for (const button of RATE_BUTTONS) button.disabled = !active;
}

function renderCardNote(it) {
  const box = $("card-note-box");
  const textEl = $("card-note-text");
  const toggleBtn = $("btn-card-note");
  const form = $("card-note-form");
  if (!box || !textEl || !toggleBtn || !form) return;
  form.classList.add("hidden");
  if (!it) {
    box.classList.add("hidden");
    return;
  }
  box.classList.remove("hidden");
  const saved = noteOf(it);
  textEl.textContent = saved ? "Eselsbrücke: " + saved : "";
  toggleBtn.textContent = saved ? "Bearbeiten" : "+ Eselsbrücke";
}

// Fill the card, hidden side still covered. The fade animations are switched off while the
// card is refilled – otherwise the new answer would be visible for a moment, fading out.
function showCard(card) {
  revealed = false;
  currentPreviews = null;
  const cardEl = $("card");
  cardEl.classList.add("no-anim");
  cardEl.classList.remove("revealed");
  const isNew = boxOf(card.key) < 0;
  const task = tasks[taskIndex];
  $("card-badge").textContent = task.retry ? "Nochmal" : isNew ? "Neu" : "";
  $("card-badge").className = "card-badge" + (task.retry ? " retry" : isNew ? " new" : "");

  const exampleEl = $("card-example");
  if (exampleEl) exampleEl.innerHTML = "";

  if (card.kind === "sprechen") {
    showSpeakingCard(card);
    renderCardNote("");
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

    // Contextual example sentence from data/sentences.json for vocabulary words
    if (exampleEl && card.kind === "wort" && typeof exampleForWord === "function") {
      const ex = exampleForWord(card.item);
      if (ex) {
        const itLine = element("span", "card-example-it", "„" + ex.it + "“");
        itLine.lang = "it";
        const deLine = element("span", "card-example-de", ex.de);
        exampleEl.append(itLine, deLine);
      }
    }
    renderCardNote(card.kind === "wort" ? card.item.it : "");
  }
  cardEl.classList.toggle("long", card.kind !== "wort");  // smaller text for sentences
  cardEl.classList.toggle("italian-hidden", card.dir === "de-it");
  setAnswerButtonsActive(false);

  if (swiper) {
    swiper.reset(() => cardEl.classList.remove("no-anim"));
  } else {
    cardEl.classList.remove("no-anim");
  }

  if (card.kind !== "sprechen" && card.dir === "it-de" && settings.autoSpeak) {
    speak(card.item.it);
  }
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

// Uncover the hidden side and show the rating buttons with deterministic intervals.
function reveal() {
  if (revealed) return;
  const task = tasks[taskIndex];
  if (!task || !task.card) return;
  revealed = true;
  const card = task.card;
  const today = dateString(0);
  currentPreviews = previewStates(card.key, today);
  for (const button of RATE_BUTTONS) {
    const grade = Number(button.dataset.grade);
    const waitDays = Math.max(0, daysBetween(today, currentPreviews[grade].due));
    button.querySelector(".rate-ivl").textContent = intervalLabel(waitDays);
  }
  $("card").classList.add("revealed");
  setAnswerButtonsActive(true);
  if (settings.autoSpeak) {
    if (card.kind === "sprechen") speak(card.item.answers[0]);
    else if (card.dir === "de-it") speak(card.item.it);
  }
}

// Save the exact previewed rating and move on; "Nochmal" brings the card back later in this session.
function answer(grade) {
  if (!inSession) return;
  const task = tasks[taskIndex];
  if (!task || !task.card) return;
  const card = task.card;
  const scoreEntry = sectionScores.find((s) => s.name === task.sectionName) || null;
  const undoSnap = {
    taskIndex: taskIndex,
    cardSnapshot: snapshotCard(card.key),
    solved: solved,
    journeySteps: journey.steps,
    scoreEntry: scoreEntry,
    scoreDone: scoreEntry ? scoreEntry.done : 0,
    missedLen: missedCards.length,
    relearnKey: card.key,
    relearnVal: relearnCount.get(card.key) || 0,
    insertedAt: -1,
  };

  const chosen = currentPreviews ? currentPreviews[grade] : null;
  review(card.key, grade, chosen);
  if (grade === GRADE.again) {
    if (!task.retry) missedCards.push(card);
    undoSnap.insertedAt = relearnLater(card, task);
  }
  lastCardUndo = undoSnap;
  finishTask(grade !== GRADE.again);
}

// 1-step Undo: restores card progress, counters, Etappe step, and re-shows the previous card.
function undoLastCard() {
  if (swiper) swiper.cancel();
  if (!lastCardUndo) return;
  const snap = lastCardUndo;
  lastCardUndo = null;
  if (snap.insertedAt >= 0 && snap.insertedAt < tasks.length) {
    tasks.splice(snap.insertedAt, 1);
  }
  restoreCardSnapshot(snap.cardSnapshot);
  solved = snap.solved;
  journey.steps = snap.journeySteps;
  saveJourney(journey);
  if (snap.scoreEntry) snap.scoreEntry.done = snap.scoreDone;
  missedCards.length = snap.missedLen;
  if (snap.relearnVal === 0) relearnCount.delete(snap.relearnKey);
  else relearnCount.set(snap.relearnKey, snap.relearnVal);
  taskIndex = snap.taskIndex;
  inSession = true;
  showTask();
}

function rate(grade) {
  if (!revealed || isNoteEditorOpen()) return;
  if (swiper) swiper.fly(grade === GRADE.again ? "left" : "right", grade);
  else answer(grade);
}

// ---------- Result ----------

function showRoundResult() {
  inSession = false;
  if (typeof stopSpeaking === "function") stopSpeaking();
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
  const level = info.level;
  $("level-up").classList.toggle("hidden", level <= levelAtStart);
  if (level > levelAtStart) {
    const step = LEVELS[level - 1];
    $("level-up").textContent =
      "Niveau " + level + " erreicht: " + step.name + (step.unlocks ? " · neu: " + step.unlocks : "");
  }

  // Everything that went wrong: missed cards, drills, gaps, and misjudged "Fehler finden" sentences.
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
  for (const drill of missedDrills) addItem(drill.bold, drill.rest);
  for (const gap of missedGaps) addItem(gapSolved(gap), gap.why);
  for (const entry of missedSpots) {
    addItem(entry.sentence.it, entry.wrong ? entry.sentence.why : "Dieser Satz war richtig.");
  }

  const anyMissed = missedCards.length + missedDrills.length + missedGaps.length + missedSpots.length > 0;
  $("missed-box").classList.toggle("hidden", !anyMissed);
  const repeatableCards = missedCards.filter((c) => c.kind !== "hoeren");
  $("btn-repeat").classList.toggle("hidden", repeatableCards.length === 0);
  $("btn-repeat").textContent = "Fehler nochmal üben (" + repeatableCards.length + ")";
  updateUndoVisibility();
  showScreen("done");
}

// ---------- Wiring ----------

if (typeof document !== "undefined" && $("card")) {
  // Audio buttons (🐢 slow + 🔊 normal) in the card's corner
  const audioBox = element("div", "card-audio");
  audioBox.append(
    makeSpeakButton(currentCardSpeakText, 0.65),
    makeSpeakButton(currentCardSpeakText)
  );
  $("card").append(audioBox);

  // Prevent note box interactions from triggering card flip / swipe
  const noteBox = $("card-note-box");
  if (noteBox) {
    noteBox.addEventListener("pointerdown", (e) => e.stopPropagation());
    noteBox.addEventListener("click", (e) => e.stopPropagation());
  }
  if ($("btn-card-note")) {
    $("btn-card-note").addEventListener("click", () => {
      const task = tasks[taskIndex];
      if (!task || !task.card) return;
      const form = $("card-note-form");
      const input = $("card-note-input");
      const opening = form.classList.contains("hidden");
      form.classList.toggle("hidden", !opening);
      if (opening) {
        input.value = noteOf(task.card.item.it);
        input.focus();
      }
    });
  }
  if ($("card-note-form")) {
    $("card-note-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const task = tasks[taskIndex];
      if (!task || !task.card) return;
      setNote(task.card.item.it, $("card-note-input").value);
      renderCardNote(task.card.item.it);
    });
  }

  $("btn-intro").addEventListener("click", leaveIntro);
  $("card").addEventListener("click", reveal);
  for (const button of RATE_BUTTONS) {
    button.addEventListener("click", () => rate(Number(button.dataset.grade)));
  }
  if ($("btn-undo")) $("btn-undo").addEventListener("click", undoLastCard);
  if ($("btn-done-undo")) $("btn-done-undo").addEventListener("click", undoLastCard);
  $("btn-repeat").addEventListener("click", () => {
    playCards(missedCards.filter((c) => c.kind !== "hoeren"), "Fehler üben");
  });

  // Consolidated desktop keyboard shortcuts for intro, card, and done screens.
  document.addEventListener("keydown", (e) => {
    if (isModifiedKey(e)) return;

    // Escape closes inline note editor if open
    if (e.key === "Escape" && isNoteEditorOpen()) {
      e.preventDefault();
      $("card-note-form").classList.add("hidden");
      return;
    }
    if (isTypingTarget(document.activeElement)) return;
    const onControl = isInteractiveControl(document.activeElement);

    if (!$("screen-intro").classList.contains("hidden") && !onControl && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      leaveIntro();
      return;
    }

    if (!$("screen-done").classList.contains("hidden") && (e.key === "z" || e.key === "Z") && lastCardUndo) {
      e.preventDefault();
      undoLastCard();
      return;
    }

    if ($("screen-card").classList.contains("hidden")) return;

    if ((e.key === "z" || e.key === "Z") && lastCardUndo) {
      e.preventDefault();
      undoLastCard();
    } else if ((e.key === "r" || e.key === "R") && canSpeakCurrentCard()) {
      e.preventDefault();
      speak(currentCardSpeakText());
    } else if ((e.key === "s" || e.key === "S") && canSpeakCurrentCard()) {
      e.preventDefault();
      speak(currentCardSpeakText(), 0.65);
    } else if (!revealed && !onControl && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      reveal();
    } else if (revealed && e.key >= "1" && e.key <= "4") {
      rate(Number(e.key));
    } else if (revealed && (e.key === "ArrowRight" || (!onControl && (e.key === " " || e.key === "Enter")))) {
      e.preventDefault();
      rate(GRADE.good);
    } else if (revealed && e.key === "ArrowLeft") {
      rate(GRADE.again);
    }
  });
}
