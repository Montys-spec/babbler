// Talk-IT – drills built from the existing data, so there is always fresh material:
//   { type: "artikel", card, options }  – which article? "___ libro" → il / lo / la / l'
//   { type: "mehrzahl", card, options } – the plural of a noun you know
//   { type: "verb", card, options }     – the right verb form: "noi ___ (parlare)" → parliamo,
//                                          or the Perfekt: "Ieri Giulia ___ (andare)" → è andata
//   { type: "satzbau", card, tiles }    – build a sentence from its words in the right order
// They are shown on the quiz screen (quiz.js). Each drill is a card with its own progress, so
// spaced repetition decides what comes back. Only material you have met is used: nouns and
// sentences you know, verbs of grammar units you have reached.

const VERBS_FILE = "data/verbs.json";
const PERSONS = ["io", "tu", "lui", "noi", "voi", "loro"];
const SATZBAU_MAX_WORDS = 9;

let verbs = [];

// ---------- Cards ----------

function drillCard(kind, item, id, extra) {
  return Object.assign(
    { kind: kind, item: item, dir: "it-de", key: kind + "|" + id, level: item.level || 1, rank: item.rank || 1, stufe: item.stufe || 1 },
    extra
  );
}

// ---------- Artikel ----------

const SINGULAR_ARTICLES = ["il", "lo", "la", "l'"];
const PLURAL_ARTICLES = ["i", "gli", "le"];

// "il libro" → { article: "il", noun: "libro" }; "l'acqua" → { article: "l'", noun: "acqua" }
function splitArticle(text) {
  const match = text.match(/^(il|lo|la|i|gli|le) (.+)$/) || text.match(/^(l')(.+)$/);
  return match ? { article: match[1], noun: match[2] } : null;
}

function articleWhy(article, item) {
  const lReplaced = item.g === "f" ? "statt la" : item.g === "mf" ? "statt lo/la" : "statt lo";
  const reasons = {
    il: "Männlich, beginnt mit einem Konsonanten → il.",
    lo: "Männlich, beginnt mit s + Konsonant, z, gn, ps oder y → lo.",
    la: "Weiblich, beginnt mit einem Konsonanten → la.",
    "l'": "Beginnt mit einem Vokal → l' (" + lReplaced + ").",
    i: "Männliche Mehrzahl (Einzahl il) → i.",
    gli: "Männliche Mehrzahl vor Vokal, s + Konsonant, z … → gli.",
    le: "Weibliche Mehrzahl → le.",
  };
  return reasons[article];
}

function artikelCards(nouns) {
  return nouns
    .filter((w) => w.g && splitArticle(w.it) && !/[(/,]/.test(w.it))
    .map((w) => drillCard("artikel", w, w.it, { rule: "artikel" }));
}

function makeArtikelTask(card) {
  const { article } = splitArticle(card.item.it);
  const options = PLURAL_ARTICLES.includes(article) ? PLURAL_ARTICLES : SINGULAR_ARTICLES;
  return { type: "artikel", card: card, options: options.slice() };
}

// ---------- Mehrzahl ----------

function mehrzahlCards(nouns) {
  return nouns
    .filter((w) => w.pl && !/[(/,]/.test(w.it + w.pl) && splitArticle(w.it) && splitArticle(w.pl) && w.pl !== w.it)
    .map((w) => drillCard("mehrzahl", w, w.it, { rule: "mehrzahl" }));
}

// Three choices: the right plural, the same with the wrong article, and the singular form with
// the plural article (or, for words that do not change, a German-style "-s").
// Every wrong option differs from the right one, so exactly one answer fits.
function makeMehrzahlTask(card) {
  const item = card.item;
  const plural = splitArticle(item.pl);
  const singular = splitArticle(item.it);
  const glue = (article, noun) => (article === "l'" ? "l'" + noun : article + " " + noun);
  const otherArticle = PLURAL_ARTICLES.find((a) => a !== plural.article && (a === "le") === (plural.article === "le"))
    || PLURAL_ARTICLES.find((a) => a !== plural.article);
  const wrong = [glue(otherArticle, plural.noun)];
  wrong.push(plural.noun === singular.noun
    ? glue(plural.article, singular.noun + "s")
    : glue(plural.article, singular.noun));
  const options = [item.pl].concat(wrong.filter((w) => w !== item.pl));
  return { type: "mehrzahl", card: card, options: shuffle([...new Set(options)]) };
}

function pluralWhy(item) {
  const sg = splitArticle(item.it).noun;
  const pl = splitArticle(item.pl).noun;
  if (sg === pl) return "Wörter mit Akzent am Ende, Kurzwörter und Fremdwörter bleiben gleich.";
  if (sg.endsWith("o") && pl.endsWith("i")) return "-o → -i.";
  if (sg.endsWith("a") && pl.endsWith("e")) return "-a → -e.";
  if (sg.endsWith("e") && pl.endsWith("i")) return "-e → -i (männlich und weiblich).";
  if (sg.endsWith("a") && pl.endsWith("i")) return "Männliche Wörter auf -a: -a → -i.";
  return "Unregelmäßige Mehrzahl – am besten so merken.";
}

// ---------- Verbs ----------

function prepareVerbs(list) {
  verbs = list;
}

// Verbs of the grammar units you have reached (the current unit included).
function unlockedVerbUnits() {
  const current = currentUnitIndex();
  const last = current < 0 ? grammarUnits.length - 1 : current;
  return new Set(grammarUnits.slice(0, last + 1).map((unit) => unit.id));
}

function verbCards() {
  const units = unlockedVerbUnits();
  const cards = [];
  for (const verb of verbs) {
    if (!units.has(verb.unit)) continue;
    PERSONS.forEach((person, i) => {
      cards.push(drillCard("verb", verb, "praesens|" + verb.it + "|" + person, {
        tense: "praesens", person: i, rule: "verbform",
      }));
    });
    if (verb.aux && units.has(verb.aux === "essere" ? "perfekt-essere" : "perfekt-avere")) {
      for (const subject of perfectSubjects(verb)) {
        cards.push(drillCard("verb", verb, "perfekt|" + verb.it + "|" + subject.name, {
          tense: "perfekt", subject: subject, rule: "hilfsverb",
        }));
      }
    }
  }
  return cards;
}

// Verb drills specifically matching one grammar unit (for "Dieses Thema üben").
function verbCardsForUnit(unitId) {
  const cards = [];
  for (const verb of verbs) {
    if (verb.unit === unitId) {
      PERSONS.forEach((person, i) => {
        cards.push(drillCard("verb", verb, "praesens|" + verb.it + "|" + person, {
          tense: "praesens", person: i, rule: "verbform",
        }));
      });
    }
    if ((unitId === "perfekt-essere" && verb.aux === "essere") || (unitId === "perfekt-avere" && verb.aux === "avere")) {
      for (const subject of perfectSubjects(verb)) {
        cards.push(drillCard("verb", verb, "perfekt|" + verb.it + "|" + subject.name, {
          tense: "perfekt", subject: subject, rule: "hilfsverb",
        }));
      }
    }
  }
  return cards;
}

// With essere the participle agrees with the subject, so those subjects have a clear gender.
function perfectSubjects(verb) {
  if (verb.aux === "essere") {
    return [
      { name: "Marco", aux: "è", ending: "o" },
      { name: "Giulia", aux: "è", ending: "a" },
      { name: "Marco e Luca", aux: "sono", ending: "i" },
      { name: "Giulia e Anna", aux: "sono", ending: "e" },
    ];
  }
  const avere = ["ho", "hai", "ha", "abbiamo", "avete", "hanno"];
  return PERSONS.map((name, i) => ({ name: name, aux: avere[i], ending: "o" }));
}

const ESSERE = ["sono", "sei", "è", "siamo", "siete", "sono"];
const AVERE = ["ho", "hai", "ha", "abbiamo", "avete", "hanno"];

function participle(verb, ending) {
  return verb.pp.slice(0, -1) + ending;
}

// Builds prompt, answer and 3 options. Present: the other forms of the same verb (each fits a
// different person). Perfekt: wrong auxiliary, or wrong ending of the participle.
function makeVerbTask(card) {
  const verb = card.item;
  if (card.tense === "praesens") {
    const i = card.person;
    const subject = i === 2 ? (Math.random() < 0.5 ? "lui" : "lei") : PERSONS[i];
    const answer = verb.present[i];
    const others = shuffle([...new Set(verb.present.filter((form) => form !== answer))]).slice(0, 2);
    return {
      type: "verb", card: card, answer: answer, options: shuffle([answer].concat(others)),
      before: subject + " ", after: "", hint: verb.it + " – " + verb.de + " · Präsens",
      why: "Präsens von " + verb.it + ": " + PERSONS.map((p, k) => p + " " + verb.present[k]).join(", ") + ".",
    };
  }
  const s = card.subject;
  const answer = s.aux + " " + participle(verb, s.ending);
  let wrong;
  if (verb.aux === "essere") {
    const index = s.aux === "è" ? 2 : 5;
    wrong = [AVERE[index] + " " + verb.pp, s.aux + " " + participle(verb, s.ending === "o" ? "a" : s.ending === "a" ? "o" : s.ending === "i" ? "e" : "i")];
  } else {
    const index = PERSONS.indexOf(s.name);
    wrong = [ESSERE[index] + " " + participle(verb, index >= 3 ? "i" : "o"), s.aux + " " + verb.it];
  }
  const why = verb.aux === "essere"
    ? verb.it + " bildet das Perfekt mit essere – das Partizip passt sich an: " + answer + "."
    : verb.it + " bildet das Perfekt mit avere – das Partizip bleibt auf -o: " + answer + ".";
  return {
    type: "verb", card: card, answer: answer, options: shuffle([answer].concat(wrong.filter((w) => w !== answer))),
    before: "Ieri " + s.name + " ", after: ".", hint: verb.it + " – " + verb.de + " · Perfekt", why: why,
  };
}

// ---------- Satzbau ----------

function satzbauCards(sentences) {
  return sentences
    .filter((s) => s.it.split(" ").length >= 4 && s.it.split(" ").length <= SATZBAU_MAX_WORDS)
    .map((s) => drillCard("satzbau", s, s.it, { rule: s.rule }));
}

function cleanTileWord(w) {
  return w.replace(/,+$/, "");
}

// The words of the sentence, shuffled (never in the right order already). Final . ? ! and
// trailing commas on tiles are stripped so punctuation does not leak word position.
// Up to two words from the sentence's faulty version join as extra decoy tiles.
function makeSatzbauTask(card) {
  const sentence = card.item;
  const end = (sentence.it.match(/[.?!…]+$/) || [""])[0];
  const body = sentence.it.slice(0, sentence.it.length - end.length);
  const wordList = body.split(" ").map(cleanTileWord).filter(Boolean);
  const answer = wordList.join(" ");
  const wrongWords = (sentence.wrong || "").replace(/[.?!…]+$/, "").split(" ").map(cleanTileWord).filter(Boolean);
  const extra = wrongWords.filter((w) => w && !wordList.includes(w)).slice(0, 2);
  const lowerWords = new Set(wordList.map((w) => w.toLowerCase()));
  const caseSensitive = extra.some((d) => lowerWords.has(d.toLowerCase()));
  let tiles = shuffle(wordList.concat(extra));
  for (let i = 0; i < 5 && tiles.join(" ") === answer; i++) tiles = shuffle(tiles);
  return {
    type: "satzbau",
    card: card,
    tiles: tiles,
    answer: answer,
    end: end,
    hasDecoys: extra.length > 0,
    caseSensitive: caseSensitive,
  };
}

function checkSatzbau(built, task) {
  if (task.caseSensitive) {
    return normalizeAnswerCaseSensitive(built) === normalizeAnswerCaseSensitive(task.answer);
  }
  return normalizeAnswer(built) === normalizeAnswer(task.answer);
}

// ---------- Showing and checking drills (on the quiz screen, see quiz.js) ----------

// The prompt with a visible blank: "noi [ ___ ] ." – filled in after answering.
function promptWithBlank(before, after) {
  const prompt = $("quiz-prompt");
  prompt.textContent = "";
  prompt.lang = "it";
  const blank = element("span", "gap", "\u00a0".repeat(6));  // non-breaking spaces keep it visible
  blank.id = "quiz-blank";
  const afterSpan = element("span", "", after || "");
  afterSpan.id = "quiz-after";
  prompt.append(before, blank, afterSpan);
}

function showDrill(task) {
  const card = task.card;
  const item = card.item;
  $("quiz-prompt").className = "quiz-prompt";
  if (task.type === "artikel") {
    const { article, noun } = splitArticle(item.it);
    $("quiz-label").textContent = "Artikel · Welcher Artikel passt?";
    promptWithBlank("", " " + noun);
    $("quiz-hint").textContent = item.de;
    task.answer = article;
  } else if (task.type === "mehrzahl") {
    $("quiz-label").textContent = "Mehrzahl · Wie heißt die Mehrzahl?";
    setItalian($("quiz-prompt"), item);
    $("quiz-hint").textContent = item.de + " → ?";
    task.answer = item.pl;
  } else {
    $("quiz-label").textContent = card.tense === "perfekt" ? "Verben · Perfekt" : "Verben · Präsens";
    promptWithBlank(task.before, task.after);
    $("quiz-hint").textContent = task.hint;
  }
  for (const option of task.options) {
    const button = addOption(option, (picked) => answerDrill(option === task.answer, picked));
    button.lang = "it";
    button.dataset.right = option === task.answer ? "1" : "";
  }
}

const DRILL_RULES = { artikel: "artikel", mehrzahl: "mehrzahl" };

function answerDrill(right, picked) {
  const task = quizTask;
  const card = task.card;
  markOptions(picked);
  recordAnswer(card.key, right);
  const rule = DRILL_RULES[task.type] || (card.tense === "perfekt" ? "hilfsverb" : "verbform");
  recordRule(rule, right);

  let answer, note, toSpeak, missedBold;
  if (task.type === "artikel") {
    $("quiz-blank").textContent = task.answer;
    if (task.answer === "l'" && $("quiz-after")) {
      $("quiz-after").textContent = $("quiz-after").textContent.replace(/^\s+/, "");
    }
    answer = element("span");
    setItalian(answer, card.item);
    note = articleWhy(task.answer, card.item);
    toSpeak = card.item.it;
    missedBold = card.item.it;
  } else if (task.type === "mehrzahl") {
    answer = element("span", "", card.item.pl);
    note = pluralWhy(card.item);
    toSpeak = card.item.pl;
    missedBold = card.item.it + " → " + card.item.pl;
  } else {
    $("quiz-blank").textContent = task.answer;
    answer = task.before + task.answer + task.after;
    note = task.why;
    toSpeak = answer;
    missedBold = answer;
  }
  if (!right && typeof missedDrills !== "undefined") {
    missedDrills.push({ bold: missedBold, rest: note });
  }
  if ($("quiz-blank")) $("quiz-blank").classList.add(right ? "ok" : "bad");
  showQuizFeedback(right, answer, note, toSpeak);
}

// Satzbau: tap the words in the right order; tap a placed word to put it back.
function showSatzbau(task) {
  const sentence = task.card.item;
  $("quiz-label").textContent = (sentence.cat ? sentence.cat + " · " : "") + "Satz bauen";
  $("quiz-prompt").className = "quiz-prompt long";
  $("quiz-prompt").lang = "de";
  $("quiz-prompt").textContent = sentence.de;
  $("quiz-hint").textContent = task.hasDecoys
    ? "Tippe die Wörter in der richtigen Reihenfolge an – nicht alle gehören dazu."
    : "Tippe die Wörter in der richtigen Reihenfolge an.";

  const line = element("div", "tile-line");
  line.dataset.end = task.end;
  const pool = element("div", "tile-pool");
  for (const word of task.tiles) {
    const tile = element("button", "tile", word);
    tile.type = "button";
    tile.lang = "it";
    tile.addEventListener("click", () => {
      if (quizAnswered) return;
      (tile.parentElement === pool ? line : pool).append(tile);
      $("btn-quiz").disabled = line.children.length === 0;
    });
    pool.append(tile);
  }
  $("quiz-options").append(line, pool);
  $("btn-quiz").textContent = "Prüfen";
  $("btn-quiz").disabled = true;
  $("btn-quiz").classList.remove("hidden");
}

function answerSatzbau() {
  const task = quizTask;
  const card = task.card;
  const line = document.querySelector(".tile-line");
  const built = [...line.children].map((tile) => tile.textContent).join(" ");
  const right = checkSatzbau(built, task);
  for (const tile of document.querySelectorAll(".tile")) tile.disabled = true;
  line.classList.add(right ? "ok" : "bad");
  recordAnswer(card.key, right);
  if (card.item.rule) recordRule(card.item.rule, right);
  if (!right && typeof missedDrills !== "undefined") {
    missedDrills.push({
      bold: card.item.it,
      rest: card.item.why || card.item.de,
    });
  }
  const wrongNote = "Deine Lösung: " + built + task.end + (card.item.why ? " · " + card.item.why : "");
  showQuizFeedback(right, card.item.it, right ? card.item.de : wrongNote, card.item.it);
}
