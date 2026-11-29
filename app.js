// Talk-IT – start screen, building a session, loading the lesson data.
// Loaded last: the session itself lives in round.js, "Fehler finden" in spot.js,
// grammar in grammar.js.

// Vocabulary in three Stufen, one file each: 1 = basics, 2 = everyday, 3 = specialist.
const VOCAB_FILES = ["data/vocab.json", "data/vocab-2.json", "data/vocab-3.json"];
const SENTENCES_FILE = "data/sentences.json";
const GAPS_FILE = "data/gaps.json";
const CORE_FILE = "data/core.json";  // the most important everyday words, in learning order

let words = [];       // all vocab files together; each word gets "stufe" (1–3) when loading
let sentences = [];   // from data/sentences.json
let gaps = [];        // from data/gaps.json
let topicStufe = {};  // topic → the Stufe it starts in (sentences and gaps follow their topic)
let topicNames = [];  // filled when the data has loaded

// Pre-built lookup indexes (built once at load for O(1) runtime lookups)
let wordsByDe = new Map();
let wordsByCat = new Map();
let wordExampleMap = new Map();

function buildIndexes() {
  wordsByDe = new Map();
  wordsByCat = new Map();
  for (const w of words) {
    let deList = wordsByDe.get(w.de);
    if (!deList) {
      deList = [];
      wordsByDe.set(w.de, deList);
    }
    deList.push(w);

    let catList = wordsByCat.get(w.cat);
    if (!catList) {
      catList = [];
      wordsByCat.set(w.cat, catList);
    }
    catList.push(w);
  }

  // Build word → matching example sentence map once from data/sentences.json
  // Prefer shorter level 1–2 sentences so the card back stays calm and readable.
  wordExampleMap = new Map();
  const sortedSents = sentences.slice().sort((a, b) => a.level - b.level || a.it.length - b.it.length);
  const tokenToSentence = new Map();
  for (const s of sortedSents) {
    const tokens = normalizeAnswer(s.it).split(/\s+/);
    for (const tok of tokens) {
      const clean = tok.replace(/^(l'|un'|dell'|all'|nell'|sull'|dall'|c'|d')/, "");
      if (clean.length >= 3 && !tokenToSentence.has(clean)) tokenToSentence.set(clean, s);
      if (tok.length >= 3 && !tokenToSentence.has(tok)) tokenToSentence.set(tok, s);
    }
  }
  for (const w of words) {
    const bare = normalizeAnswer(w.it.replace(ARTICLE_START, ""));
    if (!bare || bare.includes(" ")) continue;
    const match = tokenToSentence.get(bare);
    if (match) wordExampleMap.set(w.it, match);
  }
}

function exampleForWord(word) {
  return (word && wordExampleMap.get(word.it)) || null;
}

// The items to practise. A topic you pick yourself is fully open (all Stufen).
// With "Alle Themen", only items up to your open Stufe – plus anything already started.
function practiceItems(list, kind) {
  if (settings.topic !== "alle") return list.filter((item) => item.cat === settings.topic);
  const open = unlockedStufe(words);
  return list.filter((item) => item.stufe <= open || itemStarted(kind, item));
}

// Key set for the active focus topic (used to make today-due & forecast topic-consistent).
function focusKeySet(focusWords, focusSentences) {
  if (settings.topic === "alle") return null;
  const set = new Set();
  for (const w of focusWords) {
    set.add(cardKey("wort", w, "it-de"));
    set.add(cardKey("wort", w, "de-it"));
  }
  for (const s of focusSentences) {
    set.add(cardKey("satz", s, "it-de"));
    set.add(cardKey("satz", s, "de-it"));
  }
  return set;
}

// ---------- Heute (start screen) ----------

// The calm progress line: your Niveau (level.js) and what is missing for the next one.
// Tapping it opens the Fortschritt tab (stats.js).
function showLevel(info) {
  const data = info || levelInfo();
  $("level-title").textContent = "Niveau " + data.level + " · " + data.name;
  $("level-hint").textContent = levelHintText(data);
  $("level-bar").style.width = levelShare(data) * 100 + "%";
}

// The line under the button: which sections a session has at this Niveau.
function sessionSummary(info) {
  const data = info || levelInfo();
  const plan = SESSION_PLANS[data.level - 1];
  const names = ["Vokabeln", "Check"];
  if (plan.hoeren.length && CAN_SPEAK) names.push("Hören");
  if (data.known >= SENTENCES_FROM_WORDS) names.push("Sätze");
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
function showToday(info) {
  const data = info || levelInfo();
  const plan = SESSION_PLANS[data.level - 1];
  const focusWords = practiceItems(words, "wort");
  const focusSentences = practiceItems(sentences, "satz");
  const filterKeys = focusKeySet(focusWords, focusSentences);
  const forecast = dueForecast(2, filterKeys);
  const dueToday = forecast[0];
  const dueTomorrow = forecast[1];
  const dueWords = buildCards("wort", focusWords).filter((c) => cardStatus(c.key) === "faellig").length;
  const unseen = focusWords.filter((w) => !itemStarted("wort", w)).length;
  const newLeft = Math.min(newCardsLeftToday(), unseen, newWordsPerSession(plan, dueWords, data.known));
  const tasks = Math.min(dueWords, REVIEW_MAX) + newLeft + 10;

  $("home-date").textContent = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
  $("home-greet").textContent = greeting();
  $("today-due").textContent = dueToday;
  $("today-new").textContent = newLeft;
  $("today-min").textContent = "~" + Math.max(3, Math.round((tasks * 12) / 60));
  const allDone = dueToday === 0 && newLeft === 0;
  $("btn-start").textContent = allDone ? "Freiwillig üben" : "Lernen";
  $("session-summary").textContent = sessionSummary(data);
  $("error").classList.add("hidden");

  const limitReached = newCardsLeftToday() === 0 && unseen > 0;
  const catchingUp = !limitReached && dueWords > 20;
  $("today-note").classList.toggle("hidden", !limitReached && !allDone && !catchingUp);
  $("today-note-text").textContent = allDone
    ? "Für heute ist alles erledigt. Morgen sind " + dueTomorrow + " Karten fällig."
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
  const info = levelInfo();  // compute once per render instead of 4–5×
  showToday(info);
  showLevel(info);
  showLeechEntry();
  showTopicPicker(false);
  showScreen("start");
}

// ---------- Mehr (settings) ----------

function populateVoicePicker() {
  const select = $("voice-select");
  const warning = $("voice-warning");
  const panel = $("audio-settings-panel");
  if (!select || !panel) return;
  if (!CAN_SPEAK) {
    panel.classList.add("hidden");
    return;
  }
  panel.classList.remove("hidden");
  const voices = italianVoices();
  select.innerHTML = "";
  const autoOpt = document.createElement("option");
  autoOpt.value = "";
  autoOpt.textContent = voices.length ? "Automatisch (" + voices[0].name + ")" : "Automatisch (Systemstimme)";
  select.append(autoOpt);
  for (const v of voices) {
    const opt = document.createElement("option");
    opt.value = v.voiceURI;
    opt.textContent = v.name + (v.localService ? "" : " (online)");
    select.append(opt);
  }
  select.value = settings.voice || "";
  if (select.value !== (settings.voice || "")) select.value = "";
  if (warning) {
    warning.classList.toggle("hidden", !hasVoicesLoaded() || voices.length > 0);
  }
}

function showSettings() {
  const limit = String(newCardsPerDay());
  for (const button of $("new-per-day").children) {
    button.setAttribute("aria-checked", String(button.dataset.value === limit));
  }
  populateVoicePicker();
  if ($("toggle-autospeak")) $("toggle-autospeak").checked = Boolean(settings.autoSpeak);
  showScreen("settings");
}

function topicLabel(topic) {
  return topic === "alle" ? "Alle Themen" : topic;
}

// Closed: one row "Fokus · <current> ⌄". Open: the list of all topics below it.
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
    row.type = "button";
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
      showToday();  // sync due/new counts, time estimate, and note immediately
    });
    list.append(row);
  }
}

// ---------- Building a round ----------

// The app decides what comes next – you just press "Lernen".
// Like Anki, what is due comes first; then new material, then the other kinds of exercise.
// Sections in a fixed order, each with one kind of task:
//   Wiederholen → Neue Wörter → Vokabel-Check → Hören → Sätze → Grammatik → Sprechen → Fehler finden
const GRAMMAR_EXERCISES = 4;  // + 1 gap sentence of the topic + verb drills
const TOPIC_GAPS = 1;
const REVIEW_MAX = 15;        // due word cards per session; more wait for the next session

// How many new words the next session brings: fewer the more words are due, so the pile of
// reviews cannot keep growing. (The daily limit in progress.js applies on top.)
function newWordsPerSession(plan, dueWordCount, knownCount) {
  const known = knownCount !== undefined ? knownCount : knownWordCount();
  const max = plan.vokabeln + (known >= SENTENCES_FROM_WORDS ? 0 : plan.saetze);
  if (dueWordCount > 40) return 1;
  if (dueWordCount > 20) return 3;
  return Math.max(3, max - Math.floor(dueWordCount / 4));
}

function startPractice() {
  const info = levelInfo();
  const plan = SESSION_PLANS[info.level - 1];
  const today = dateString(0);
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
  // Drills and gaps: only due or new ones – weighted by rule weakness so weak rules get more practice
  const takeDueOrNewWeighted = (cards, n, getRule) => {
    const eligible = cards.filter(
      (c) => cardStatus(c.key) !== "spaeter" && !used.has(c.key) && !(c.kind === "wort" && usedWords.has(c.item))
    );
    const dueEl = eligible.filter((c) => cardStatus(c.key) === "faellig");
    const freshEl = eligible.filter((c) => cardStatus(c.key) === "neu");
    const picked = takeByRule(dueEl, n, getRule);
    if (picked.length < n) picked.push(...takeByRule(freshEl, n - picked.length, getRule));
    for (const c of picked) {
      used.add(c.key);
      if (c.kind === "wort") usedWords.add(c.item);
    }
    return picked;
  };
  const takeDueOrNew = (cards, n) => take(cards.filter((c) => cardStatus(c.key) !== "spaeter"), n);
  const due = (card) => cardStatus(card.key) === "faellig";
  const fresh = (card) => cardStatus(card.key) === "neu";

  // Words: due ones first; the more there are, the fewer new words (keeps sessions short)
  const sentencesOpen = info.known >= SENTENCES_FROM_WORDS;
  const allWordCards = buildCards("wort", topicWords);
  const dueWords = allWordCards.filter(due);
  const reviewCards = take(dueWords, REVIEW_MAX);
  // Many reviews waiting → fewer new words, so the pile cannot keep growing
  const newCards = take(allWordCards.filter(fresh), newWordsPerSession(plan, dueWords.length, info.known));

  // Vokabel-Check: typing (German → Italian, only for words you recognise), choice, and
  // article / plural drills of nouns you know
  const known = topicWords.filter((w) => itemPractised("wort", w));
  const typingCards = take(allWordCards.filter((c) => c.dir === "de-it" && !fresh(c)), Math.min(plan.typing, plan.check));
  const formCards = [];
  if (rules.has("artikel")) formCards.push(...takeDueOrNew(artikelCards(known), plan.formen));
  if (rules.has("mehrzahl")) formCards.push(...takeDueOrNew(mehrzahlCards(known), plan.formen));
  const choiceCount = Math.max(plan.check - typingCards.length - formCards.length, 1);
  // Prefer previously learned words (last !== today) so brand-new words aren't double-tested right away;
  // fall back to other known cards, and on Day 1 to today's new cards (protected from false lapses in progress.js).
  const priorKnownCards = allWordCards.filter((c) => !fresh(c) && progress[c.key] && progress[c.key].last !== today);
  const choiceCards = take(priorKnownCards, choiceCount);
  if (choiceCards.length < choiceCount) {
    choiceCards.push(...take(allWordCards.filter((c) => !fresh(c)), choiceCount - choiceCards.length));
  }
  for (const card of shuffle(newCards)) {
    if (choiceCards.length >= choiceCount) break;
    if (card.dir === "it-de") choiceCards.push(card);
  }
  const checkTasks = shuffle(
    choiceCards.map((card) => makeChoiceTask(card, topicWords, words))
      .concat(typingCards.map((card) => ({ type: "tippen", card: card })))
      .concat(formCards.map((card) => (card.kind === "artikel" ? makeArtikelTask(card) : makeMehrzahlTask(card))))
  );

  const listeningTasks = makeListeningTasks(plan.hoeren, topicWords, topicSentences);

  // Sentences: cards, then building known sentences from their words
  const sentenceCards = sentencesOpen ? take(buildCards("satz", topicSentences), plan.saetze) : [];
  const knownSentences = topicSentences.filter((s) => s.level <= plan.satzLevel && itemPractised("satz", s));
  const satzbauTasks = takeDueOrNew(satzbauCards(knownSentences), plan.satzbau).map(makeSatzbauTask);

  // Grammar: the current unit, verb forms you have reached (weighted by rule weakness),
  // plus one topic gap (weighted by rule weakness) – only of a mistake type you have learned.
  const grammar = grammarForSession(GRAMMAR_EXERCISES);
  const verbTasks = takeDueOrNewWeighted(shuffle(verbCards()), plan.verben, (c) => c.rule).map(makeVerbTask);
  const fairGaps = practiceItems(gaps, "luecke").filter((g) => rules.has(g.rule) && g.level <= plan.satzLevel);
  const topicGaps = takeDueOrNewWeighted(gapCards(fairGaps, topicSentences), TOPIC_GAPS, (c) => c.item.rule);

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
// Deduplicated per Italian word so it-de and de-it of the same word are never listed twice.
function leechCards() {
  const byWord = new Map();
  for (const card of buildCards("wort", words)) {
    if (!isLeech(card.key)) continue;
    const existing = byWord.get(card.item.it);
    if (!existing || (progress[card.key].lapses > progress[existing.key].lapses)) {
      byWord.set(card.item.it, card);
    }
  }
  return [...byWord.values()];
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
    let vocabLists, grammarData, dialogueData, coreWords, verbData;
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

    buildIndexes();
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

if (typeof document !== "undefined" && $("btn-start")) {
  for (const button of $("new-per-day").children) {
    button.addEventListener("click", () => {
      setNewCardsPerDay(Number(button.dataset.value));
      showSettings();
    });
  }

  if ($("voice-select")) {
    $("voice-select").addEventListener("change", (e) => {
      settings.voice = e.target.value;
      saveSettings();
    });
  }
  if ($("btn-voice-test")) {
    $("btn-voice-test").addEventListener("click", () => speak("Buongiorno! Come stai?"));
  }
  if ($("toggle-autospeak")) {
    $("toggle-autospeak").addEventListener("change", (e) => {
      settings.autoSpeak = e.target.checked;
      saveSettings();
    });
  }
  if (typeof onVoicesReady === "function") {
    onVoicesReady(() => {
      if (currentScreen === "settings") populateVoicePicker();
    });
  }

  $("topic-toggle").addEventListener("click", () => {
    showTopicPicker($("topic-list").classList.contains("hidden"));
  });

  document.addEventListener("keydown", (e) => {
    if (isModifiedKey(e)) return;
    if (e.key === "Escape" && !$("topic-list").classList.contains("hidden")) {
      showTopicPicker(false);
    }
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
  $("btn-quit").addEventListener("click", quitSession);
  $("btn-spot-quit").addEventListener("click", quitSession);
  $("btn-quiz-quit").addEventListener("click", quitSession);
  $("btn-intro-quit").addEventListener("click", quitSession);
  $("btn-reset").addEventListener("click", () => {
    if (confirm("Gesamten Lernfortschritt, Einstellungen und Eselsbrücken auf diesem Gerät löschen?")) {
      resetProgress();
      resetRuleStats();
      resetJourney();
      resetIntros();
      resetSettings();
      resetNotes();
      showStart();
    }
  });

  // Offline support for the iPhone app (sw.js). Browsers only allow it over https or on localhost.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Offline-Modus nicht verfügbar", err));
  }

  init();
}
