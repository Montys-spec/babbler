// Talk-IT – Niveau: one overall level (1–5) that makes the sessions harder step by step.
// It is worked out from what you know: words answered right at least once (any direction)
// and finished grammar units. Both thresholds of a Niveau must be reached.
// The Niveau decides which sections a session has and how hard they are (SESSION_PLANS).

const LEVELS = [
  { name: "Einstieg", words: 0, grammar: 0, unlocks: "" },
  { name: "Grundlagen", words: 80, grammar: 2, unlocks: "Hören" },
  { name: "Aufbau", words: 200, grammar: 5, unlocks: "Sprechen" },
  { name: "Fortgeschritten", words: 400, grammar: 9, unlocks: "Diktat" },
  { name: "Sicher", words: 700, grammar: 14, unlocks: "schwierigere Gespräche" },
];

// What a session contains per Niveau (index 0 = Niveau 1). Due words always come first
// (up to REVIEW_MAX in app.js); the numbers below are for the rest.
//   vokabeln:  new words (fewer when many words are due)
//   check:     tasks in the Vokabel-Check, of which typing = typed answers and
//              formen = article and plural drills each (drills.js)
//   hoeren:    listening tasks – "wort" / "satz" = hear and choose the meaning,
//              "diktat-wort" / "diktat-satz" = hear and type it
//   saetze:    sentence cards; satzbau: build a known sentence from its words
//   satzLevel: hardest sentence level used (sentence cards, gaps, Fehler finden)
//   verben:    verb-form drills in the grammar section (verbs of units you have reached)
//   sprechen:  highest conversation level (0 = no speaking yet); one conversation per session
//   fehler:    "Fehler finden" tasks (none at Niveau 1 – there you would only be guessing)
// Always added: Grammatik (3 exercises + 1 topic gap).
const SESSION_PLANS = [
  { vokabeln: 8, check: 4, typing: 1, formen: 1, hoeren: [], saetze: 3, satzbau: 1, satzLevel: 1, verben: 1, sprechen: 0, fehler: 0 },
  { vokabeln: 6, check: 5, typing: 2, formen: 1, hoeren: ["wort", "wort", "wort"], saetze: 2, satzbau: 1, satzLevel: 1, verben: 2, sprechen: 0, fehler: 1 },
  { vokabeln: 5, check: 5, typing: 2, formen: 1, hoeren: ["wort", "satz", "satz"], saetze: 2, satzbau: 2, satzLevel: 2, verben: 2, sprechen: 1, fehler: 1 },
  { vokabeln: 5, check: 5, typing: 3, formen: 1, hoeren: ["satz", "satz", "diktat-wort"], saetze: 2, satzbau: 2, satzLevel: 3, verben: 2, sprechen: 2, fehler: 1 },
  { vokabeln: 5, check: 5, typing: 3, formen: 1, hoeren: ["satz", "diktat-wort", "diktat-satz"], saetze: 2, satzbau: 2, satzLevel: 3, verben: 3, sprechen: 3, fehler: 1 },
];

// Whole sentences only once you know this many words – before that they are guesswork,
// and their slots go to vocabulary instead.
const SENTENCES_FROM_WORDS = 40;

// Mistake types (rule tags) you have already met in grammar: the rules of all finished units
// and the current one. Spelling mistakes are fair from the start; word-choice mistakes
// (idioms like "ho fame") from Niveau 3. "Fehler finden" and gap sentences only use these.
function coveredRules() {
  const rules = new Set(["schreibung"]);
  const current = currentUnitIndex();
  const last = current < 0 ? grammarUnits.length - 1 : current;
  grammarUnits.slice(0, last + 1).forEach((unit) => rules.add(unit.rule));
  if (currentLevel() >= 3) rules.add("wortwahl");
  return rules;
}

function knownWordCount() {
  return words.filter((word) => itemPractised("wort", word)).length;
}

function finishedGrammarCount() {
  return grammarUnits.filter(unitDone).length;
}

function currentLevel() {
  const known = knownWordCount();
  const grammar = finishedGrammarCount();
  let level = 1;
  LEVELS.forEach((step, i) => {
    if (known >= step.words && grammar >= step.grammar) level = i + 1;
  });
  return level;
}

// Current Niveau and the way to the next one (start screen, result screen, Fortschritt page).
// "from" is what the current Niveau needed, so bars can show the way between the two Niveaus.
function levelInfo() {
  const level = currentLevel();
  const now = LEVELS[level - 1];
  const next = LEVELS[level];  // undefined at the highest Niveau
  const known = knownWordCount();
  const grammar = finishedGrammarCount();
  return {
    level: level,
    name: now.name,
    known: known,
    grammar: grammar,
    next: next && {
      level: level + 1,
      unlocks: next.unlocks,
      words: { have: Math.min(known, next.words), need: next.words, from: now.words },
      grammar: { have: Math.min(grammar, next.grammar), need: next.grammar, from: now.grammar },
    },
  };
}

// "Noch 46 Wörter und 1 Grammatik-Thema bis Niveau 2 · neu: Hören"
function levelHintText(info) {
  if (!info.next) return "Höchstes Niveau erreicht";
  const { words: w, grammar: g } = info.next;
  const missing = [];
  if (w.have < w.need) missing.push(w.need - w.have + (w.need - w.have === 1 ? " Wort" : " Wörter"));
  if (g.have < g.need) {
    missing.push(g.need - g.have + (g.need - g.have === 1 ? " Grammatik-Thema" : " Grammatik-Themen"));
  }
  return "Noch " + missing.join(" und ") + " bis Niveau " + info.next.level + " · neu: " + info.next.unlocks;
}

// How far along the way to the next Niveau (0–1): words and grammar count half each.
function levelShare(info) {
  if (!info.next) return 1;
  const part = ({ have, need, from }) => Math.max(have - from, 0) / (need - from);
  return (part(info.next.words) + part(info.next.grammar)) / 2;
}

function sessionPlan() {
  return SESSION_PLANS[currentLevel() - 1];
}
