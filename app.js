// Talk-IT – start screen, building a session, loading the lesson data.
// Loaded last: the session itself lives in round.js, "Fehler finden" in spot.js,
// grammar in grammar.js.

// Vocabulary in three Stufen, one file each: 1 = basics, 2 = everyday, 3 = specialist.
const VOCAB_FILES = ["data/vocab.json", "data/vocab-2.json", "data/vocab-3.json"];
const SENTENCES_FILE = "data/sentences.json";
const GAPS_FILE = "data/gaps.json";
const CORE_FILE = "data/core.json";  // the most important everyday words, in learning order
const SETTINGS_KEY = "babbler-settings-v1";

let words = [];       // all vocab files together; each word gets "stufe" (1–3) when loading
let sentences = [];   // from data/sentences.json
let gaps = [];        // from data/gaps.json
let topicStufe = {};  // topic → the Stufe it starts in (sentences and gaps follow their topic)

// The only choice on the start screen: the topic ("alle" or a topic name).
// Remembered on this device.
let settings = loadSettings();

function loadSettings() {
  const defaults = { topic: "alle" };
  try {
    return Object.assign(defaults, JSON.parse(localStorage.getItem(SETTINGS_KEY)));
  } catch (err) {
    return defaults;
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ topic: settings.topic }));
  } catch (err) {
    // not saved – the app still works, it just forgets the choice
  }
}

// The items to practise. A topic you pick yourself is fully open (all Stufen).
// With "Alle Themen", only items up to your open Stufe – plus anything already started.
function practiceItems(list, kind) {
  if (settings.topic !== "alle") return list.filter((item) => item.cat === settings.topic);
  const open = unlockedStufe(words);
  return list.filter((item) => item.stufe <= open || itemStarted(kind, item));
}

// ---------- Heute (start screen) ----------

// The calm progress line: your Niveau (level.js) and what is missing for the next one.
// Tapping it opens the Fortschritt tab (stats.js).
function showLevel() {
  const info = levelInfo();
  $("level-title").textContent = "Niveau " + info.level + " · " + info.name;
  $("level-hint").textContent = levelHintText(info);
  $("level-bar").style.width = levelShare(info) * 100 + "%";
}

// The line under the button: which sections a session has at this Niveau.
function sessionSummary() {
  const plan = sessionPlan();
  const names = ["Vokabeln", "Check"];
  if (plan.hoeren.length && CAN_SPEAK) names.push("Hören");
  if (knownWordCount() >= SENTENCES_FROM_WORDS) names.push("Sätze");
  names.push("Grammatik");
  if (plan.sprechen) names.push("Sprechen");
  if (plan.fehler) names.push("Fehler finden");
  return names.join(" · ");
}

// "Buongiorno!" in the morning, "Buon pomeriggio!" in the afternoon, "Buonasera!" in the evening.
function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "Buonanotte!";
  if (hour < 12) return "Buongiorno!";
  if (hour < 18) return "Buon pomeriggio!";
  return "Buonasera!";
}

// Today's work: due cards, new words still allowed today (and left in the focus topic),
// and a rough time for one session (about 12 seconds per task).
function showToday() {
  const plan = sessionPlan();
  const dueToday = dueForecast(1)[0];
  const focusWords = practiceItems(words, "wort");
  const dueWords = buildCards("wort", focusWords).filter((c) => cardStatus(c.key) === "faellig").length;
  const unseen = focusWords.filter((w) => !itemStarted("wort", w)).length;
  const newLeft = Math.min(newCardsLeftToday(), unseen, newWordsPerSession(plan, dueWords));
  const tasks = Math.min(dueWords, REVIEW_MAX) + newLeft + 10;
  $("home-date").textContent = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
  $("home-greet").textContent = greeting();
  $("today-due").textContent = dueToday;
  $("today-new").textContent = newLeft;
  $("today-min").textContent = "~" + Math.max(3, Math.round((tasks * 12) / 60));
  const allDone = dueToday === 0 && newLeft === 0;
  $("btn-start").textContent = allDone ? "Freiwillig üben" : "Lernen";
  $("session-summary").textContent = sessionSummary();

  const limitReached = newCardsLeftToday() === 0 && unseen > 0;
  const catchingUp = !limitReached && dueWords > 20;
  $("today-note").classList.toggle("hidden", !limitReached && !allDone && !catchingUp);
  $("today-note-text").textContent = allDone
    ? "Für heute ist alles erledigt. Morgen sind " + dueForecast(2)[1] + " Karten fällig."
    : limitReached
      ? "Tageslimit für neue Wörter erreicht."
      : "Viele Wiederholungen offen – erst aufholen, dann kommen wieder mehr neue Wörter. " +
        "Jede Runde nimmt bis zu " + REVIEW_MAX + " davon mit.";
  $("btn-more-new").classList.toggle("hidden", !limitReached);
}

function showLeechEntry() {
  const count = leechCards().length;
  $("btn-leeches").classList.toggle("hidden", count === 0);
  $("leech-title").textContent = count === 1 ? "1 schwieriges Wort" : count + " schwierige Wörter";
}

function showStart() {
  showToday();
  showLevel();
  showLeechEntry();
  showTopicPicker(false);
  showScreen("start");
}

// ---------- Mehr (settings) ----------

function showSettings() {
  const limit = String(newCardsPerDay());
  for (const button of $("new-per-day").children) {
    button.setAttribute("aria-checked", String(button.dataset.value === limit));
  }
  showScreen("settings");
}

for (const button of $("new-per-day").children) {
  button.addEventListener("click", () => {
    setNewCardsPerDay(Number(button.dataset.value));
    showSettings();
  });
}

let topicNames = [];  // filled when the data has loaded

function topicLabel(topic) {
  return topic === "alle" ? "Alle Themen" : topic;
}

// Closed: one row "Thema · <current> ⌄". Open: the list of all topics below it.
function showTopicPicker(open) {
  $("topic-current").textContent = topicLabel(settings.topic);
  $("topic-toggle").setAttribute("aria-expanded", String(open));
  $("topic-toggle").classList.toggle("open", open);
  const list = $("topic-list");
  list.classList.toggle("hidden", !open);
  if (!open) return;

  list.innerHTML = "";
  for (const topic of ["alle"].concat(topicNames)) {
    const row = document.createElement("button");
    row.className = "topic-option";
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", String(topic === settings.topic));
    const label = document.createElement("span");
    label.className = "topic-option-label";
    label.textContent = topicLabel(topic);
    row.append(label);
    // Topics that start in a higher Stufe get a small tag (choosing them opens them right away)
    if (topicStufe[topic] > 1) {
      const tag = document.createElement("span");
      tag.className = "topic-tag";
      tag.textContent = topicStufe[topic] === 3 ? "Fachwortschatz" : "Stufe " + topicStufe[topic];
      row.append(tag);
    }
    row.addEventListener("click", () => {
      settings.topic = topic;
      saveSettings();
      showTopicPicker(false);
    });
    list.append(row);
  }
}

// ---------- Building a round ----------

// The app decides what comes next – you just press "Lernen".
// Like Anki, what is due comes first; then new material, then the other kinds of exercise.
// Sections in a fixed order, each with one kind of task:
//   Wiederholen → Neue Wörter → Vokabel-Check → Hören → Sätze → Grammatik → Sprechen → Fehler finden
// How big each section is – and which sections there are – depends on your Niveau
// (SESSION_PLANS in level.js). New words are limited per day (progress.js). Empty sections
// are left out.
const GRAMMAR_EXERCISES = 4;  // + 1 gap sentence of the topic + verb drills
const TOPIC_GAPS = 1;
const REVIEW_MAX = 15;        // due word cards per session; more wait for the next session

// How many new words the next session brings: fewer the more words are due, so the pile of
// reviews cannot keep growing. (The daily limit in progress.js applies on top.)
function newWordsPerSession(plan, dueWordCount) {
  const max = plan.vokabeln + (knownWordCount() >= SENTENCES_FROM_WORDS ? 0 : plan.saetze);
  if (dueWordCount > 40) return 1;
  if (dueWordCount > 20) return 3;
  return Math.max(3, max - Math.floor(dueWordCount / 4));
}

function startPractice() {
  const plan = sessionPlan();
  newBudget = newCardsLeftToday();
  const topicWords = practiceItems(words, "wort");
  // Sentences up to the level that fits your Niveau (plus any you have already started)
  const topicSentences = practiceItems(sentences, "satz").filter(
    (s) => s.level <= plan.satzLevel || itemStarted("satz", s)
  );
  const rules = coveredRules();
  // Each card only once per session, and each word only in one direction
  const used = new Set();
  const usedWords = new Set();
  const take = (cards, n) => {
    const free = cards.filter((c) => !used.has(c.key) && !(c.kind === "wort" && usedWords.has(c.item)));
    const picked = pickRound(free, n);
    for (const c of picked) {
      used.add(c.key);
      if (c.kind === "wort") usedWords.add(c.item);
    }
    return picked;
  };
  // Drills and gaps: only due or new ones – no extra rounds of the same few items
  const takeDueOrNew = (cards, n) => take(cards.filter((c) => cardStatus(c.key) !== "spaeter"), n);
  const due = (card) => cardStatus(card.key) === "faellig";
  const fresh = (card) => cardStatus(card.key) === "neu";

  // Words: due ones first; the more there are, the fewer new words (keeps sessions short)
  const sentencesOpen = knownWordCount() >= SENTENCES_FROM_WORDS;
  const allWordCards = buildCards("wort", topicWords);
  const dueWords = allWordCards.filter(due);
  const reviewCards = take(dueWords, REVIEW_MAX);
  // Many reviews waiting → fewer new words, so the pile cannot keep growing
  const newCards = take(allWordCards.filter(fresh), newWordsPerSession(plan, dueWords.length));

  // Vokabel-Check: typing (German → Italian, only for words you recognise), choice, and
  // article / plural drills of nouns you know
  const known = topicWords.filter((w) => itemPractised("wort", w));
  const typingCards = take(allWordCards.filter((c) => c.dir === "de-it" && !fresh(c)), Math.min(plan.typing, plan.check));
  const formCards = [];
  if (rules.has("artikel")) formCards.push(...takeDueOrNew(artikelCards(known), plan.formen));
  if (rules.has("mehrzahl")) formCards.push(...takeDueOrNew(mehrzahlCards(known), plan.formen));
  const choiceCount = Math.max(plan.check - typingCards.length - formCards.length, 1);
  // Not enough known words yet (first sessions)? Then check the new words of this session.
  const choiceCards = take(allWordCards.filter((c) => !fresh(c)), choiceCount);
  for (const card of shuffle(newCards)) {
    if (choiceCards.length >= choiceCount) break;
    if (card.dir === "it-de") choiceCards.push(card);
  }
  const checkTasks = shuffle(
    choiceCards.map((card) => makeChoiceTask(card, topicWords))
      .concat(typingCards.map((card) => ({ type: "tippen", card: card })))
      .concat(formCards.map((card) => (card.kind === "artikel" ? makeArtikelTask(card) : makeMehrzahlTask(card))))
  );

  const listeningTasks = makeListeningTasks(plan.hoeren, topicWords, topicSentences);

  // Sentences: cards, then building known sentences from their words
  const sentenceCards = sentencesOpen ? take(buildCards("satz", topicSentences), plan.saetze) : [];
  const knownSentences = topicSentences.filter((s) => s.level <= plan.satzLevel && itemPractised("satz", s));
  const satzbauTasks = takeDueOrNew(satzbauCards(knownSentences), plan.satzbau).map(makeSatzbauTask);

  // Grammar: the current unit, verb forms you have reached, plus one topic gap –
  // only of a mistake type you have learned
  const grammar = grammarForSession(GRAMMAR_EXERCISES);
  const verbTasks = takeDueOrNew(shuffle(verbCards()), plan.verben).map(makeVerbTask);
  const fairGaps = practiceItems(gaps, "luecke").filter((g) => rules.has(g.rule) && g.level <= plan.satzLevel);
  const topicGaps = takeDueOrNew(gapCards(fairGaps, topicSentences), TOPIC_GAPS);

  const speaking = plan.sprechen ? dialogueForSession(plan.sprechen) : null;

  // Sentences already on a card this session are left out of "Fehler finden".
  const onCards = new Set(sentenceCards.map((card) => card.item));
  const spotTasks = plan.fehler
    ? makeSpotTasks(topicSentences.filter((s) => !onCards.has(s)), plan.fehler, rules)
    : [];

  const asCards = (cards) => cards.map((card) => ({ type: "card", card: card }));
  const rateText = "Tippen zum Aufdecken, dann ehrlich bewerten: Nochmal · Schwer · Gut · Leicht. " +
    "Wischen geht auch: links = Nochmal, rechts = Gut.";
  const sections = [
    { name: "Wiederholen", text: "Diese Wörter sind heute fällig. " + rateText, tasks: shuffle(asCards(reviewCards)) },
    { name: "Neue Wörter", text: rateText + " Was du nicht wusstest, kommt gleich nochmal.", tasks: asCards(newCards) },
    {
      name: "Vokabel-Check",
      text: "Übersetzung wählen, Wörter schreiben, Artikel und Mehrzahl – gemischt.",
      tasks: checkTasks,
    },
    {
      name: "Hören",
      text: listeningTasks.some((t) => t.type === "diktat")
        ? "Hör genau hin: Was bedeutet das? Beim Diktat schreibst du auf, was du hörst."
        : "Hör genau hin und wähle, was es bedeutet. Mit 🐢 hörst du es langsamer.",
      tasks: listeningTasks,
    },
    {
      name: "Sätze",
      text: "Ganze Sätze verstehen und selbst bauen.",
      tasks: shuffle(asCards(sentenceCards)).concat(satzbauTasks),
    },
    {
      name: "Grammatik",
      text: grammar.allDone
        ? "Wiederholung · Thema " + (grammar.index + 1) + " von " + grammarUnits.length
        : "Thema " + (grammar.index + 1) + " von " + grammarUnits.length + " · erst lesen, dann üben.",
      unit: grammar.unit,
      tasks: grammar.cards.concat(topicGaps).map((card) => ({ type: "luecke", card: card })).concat(verbTasks),
    },
    {
      name: "Sprechen",
      text: speaking
        ? speaking.dialogue.title + ": " + speaking.dialogue.situation +
          " Antworte laut auf Italienisch, dann tippen und vergleichen."
        : "",
      tasks: speaking ? asCards(speaking.cards) : [],  // in order – it is a conversation
    },
    {
      name: "Fehler finden",
      text: "Welche Sätze enthalten einen Fehler? Tippe sie an und prüfe dann.",
      tasks: spotTasks,
    },
  ];
  newBudget = Infinity;  // the limit only applies while building the session
  playSections(sections.filter((section) => section.tasks.length));
}

// Extra practice of the words you keep forgetting ("schwierig", see progress.js).
function leechCards() {
  return buildCards("wort", words).filter((card) => isLeech(card.key));
}

function practiseLeeches() {
  const cards = leechCards().slice(0, 15);
  if (cards.length) playCards(cards, "Schwierige Wörter");
}

// ---------- Loading ----------

async function loadJson(file) {
  const response = await fetch(file);
  if (!response.ok) throw new Error(file + ": HTTP " + response.status);
  return response.json();
}

// Number the items inside each topic and Stufe (1, 2, 3 …) – the files list the most useful
// first. So when a new Stufe opens, its words are mixed evenly across all topics.
// Returns the topic names in file order.
function addRanks(list) {
  const count = {};
  const topics = [];
  for (const item of list) {
    const group = item.cat + "|" + (item.stufe || 1);
    count[group] = (count[group] || 0) + 1;
    item.rank = count[group];
    if (!topics.includes(item.cat)) topics.push(item.cat);
  }
  return topics;
}

// Core words (data/core.json: sì, no, grazie, io, essere, 1–10 …) come first, in the order
// of that list; all other words follow after them, still mixed across topics.
function putCoreWordsFirst(coreList) {
  const position = new Map(coreList.map((it, i) => [it, i + 1]));
  for (const word of words) {
    word.rank = position.has(word.it) ? position.get(word.it) : coreList.length + word.rank;
  }
}

async function init() {
  $("btn-start").disabled = true;
  try {
    let vocabLists, grammarData, dialogueData, coreWords;
    let verbData;
    [vocabLists, sentences, gaps, grammarData, dialogueData, coreWords, verbData] = await Promise.all([
      Promise.all(VOCAB_FILES.map(loadJson)),
      loadJson(SENTENCES_FILE),
      loadJson(GAPS_FILE),
      loadJson(GRAMMAR_FILE),
      loadJson(DIALOGUES_FILE),
      loadJson(CORE_FILE),
      loadJson(VERBS_FILE),
    ]);
    prepareVerbs(verbData);
    prepareGrammar(grammarData);
    prepareDialogues(dialogueData);
    // File 1 → Stufe 1, file 2 → Stufe 2, …
    words = vocabLists.flatMap((list, i) => list.map((word) => Object.assign(word, { stufe: i + 1 })));
    topicNames = addRanks(words);
    putCoreWordsFirst(coreWords);
    addRanks(sentences);
    addRanks(gaps);

    // A topic belongs to the first Stufe it appears in; its sentences and gaps follow it.
    topicStufe = {};
    for (const word of words) if (!(word.cat in topicStufe)) topicStufe[word.cat] = word.stufe;
    for (const item of sentences.concat(gaps)) item.stufe = topicStufe[item.cat] || 1;
    if (!topicNames.includes(settings.topic)) settings.topic = "alle";
    $("btn-start").disabled = false;
    showStart();
  } catch (err) {
    // Usually happens when index.html is opened directly instead of via start.command.
    $("error").textContent =
      "Die Übungen konnten nicht geladen werden. Bitte die App über start.command starten.";
    $("error").classList.remove("hidden");
    console.error(err);
  }
}

// ---------- Buttons ----------

$("topic-toggle").addEventListener("click", () => {
  showTopicPicker($("topic-list").classList.contains("hidden"));
});

$("btn-start").addEventListener("click", startPractice);
$("btn-more-new").addEventListener("click", () => {
  addExtraNewCards(10);
  showToday();
});
$("btn-leeches").addEventListener("click", practiseLeeches);
$("tab-start").addEventListener("click", showStart);
$("tab-grammar").addEventListener("click", showGrammarList);
$("tab-stats").addEventListener("click", showStats);
$("tab-settings").addEventListener("click", showSettings);
$("btn-again").addEventListener("click", startPractice);
$("btn-home").addEventListener("click", showStart);
$("btn-quit").addEventListener("click", showStart);
$("btn-spot-quit").addEventListener("click", showStart);
$("btn-quiz-quit").addEventListener("click", showStart);
$("btn-intro-quit").addEventListener("click", showStart);
$("btn-reset").addEventListener("click", () => {
  if (confirm("Den gesamten Lernfortschritt löschen?")) {
    resetProgress();
    resetRuleStats();
    resetJourney();
    showStart();
  }
});

// Offline support for the iPhone app (sw.js). Browsers only allow it over https or on localhost.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Offline-Modus nicht verfügbar", err));
}

init();
