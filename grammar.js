// Talk-IT – grammar: short explanations and exercises (data/grammar.json).
//
// The topics ("units") are learned in linear order (1 → 19). A unit counts as done once 70 %
// of its exercises – at most 10 – were answered right at least once; then the next unit becomes
// the current one. Each session brings exercises of the current unit plus up to 2 due exercises
// from earlier units so earlier grammar stays fresh.
// The "Grammatik" screen highlights the current unit at the top and shows a clean 1 → 19 list
// with simple filter pills (Alle · Offen · Geschafft).

const GRAMMAR_FILE = "data/grammar.json";
const UNIT_DONE_SHARE = 0.7;
const UNIT_DONE_MAX = 10;   // big units do not need more than 10 known exercises

let grammarUnits = [];
let activeGrammarUnit = null;
let grammarFilter = "alle";  // "alle" | "offen" | "geschafft"

// Called once after loading: give every exercise what the gap screen and progress need.
function prepareGrammar(units) {
  grammarUnits = units;
  for (const unit of units) {
    unit.exercises.forEach((exercise, i) => {
      exercise.cat = "Grammatik · " + unit.title;  // label on the task screen
      exercise.rule = exercise.rule || unit.rule;   // for the rule memory (rules.js)
      exercise.rank = i + 1;
      exercise.unitId = unit.id;
    });
  }
}

// An exercise as a card, so progress.js can pick it (due first, then new).
function exerciseCard(exercise) {
  return {
    kind: "gram",
    item: exercise,
    key: "gram|" + exercise.unitId + "|" + exercise.text,
    level: 1,
    rank: exercise.rank,
  };
}

function unitCards(unit) {
  return unit.exercises.map(exerciseCard);
}

// Answered right at least once – also if it was forgotten again later (progress.js).
function everKnown(key) {
  return boxOf(key) >= 1 || (progress[key] && progress[key].lapses > 0);
}

function unitProgress(unit) {
  const cards = unitCards(unit);
  const needed = Math.min(Math.ceil(cards.length * UNIT_DONE_SHARE), UNIT_DONE_MAX);
  const done = cards.filter((card) => everKnown(card.key)).length;
  return { done: done, needed: needed, total: cards.length, finished: done >= needed };
}

function unitDone(unit) {
  return unitProgress(unit).finished;
}

// The unit to work on: the first one that is not done yet (or -1 when all are done).
function currentUnitIndex() {
  return grammarUnits.findIndex((unit) => !unitDone(unit));
}

// The grammar part of a session: `count` exercises of the current unit – new ones first,
// one due exercise of the unit if there is one, plus up to 2 due exercises from earlier units
// (keeping at least 2 slots for the current unit). When all units are done, a random unit repeats.
function grammarForSession(count) {
  let index = currentUnitIndex();
  const allDone = index < 0;
  if (allDone) index = randomInt(0, grammarUnits.length - 1);
  const unit = grammarUnits[index];
  const all = unitCards(unit);
  let cards;
  if (allDone) {
    cards = pickRound(all, count);
  } else {
    const due = all.filter((card) => cardStatus(card.key) === "faellig");
    const fresh = all.filter((card) => cardStatus(card.key) === "neu");
    cards = pickRound(due, Math.min(due.length, 1)).concat(fresh.slice(0, count));
    if (cards.length < count) {
      const taken = new Set(cards);
      cards = cards.concat(pickRound(all.filter((c) => !taken.has(c)), count - cards.length));
    }
    cards = cards.slice(0, count);
  }

  const earlierDue = grammarUnits
    .slice(0, index)
    .flatMap(unitCards)
    .filter((card) => cardStatus(card.key) === "faellig")
    .sort((a, b) => progress[a.key].due.localeCompare(progress[b.key].due));

  const earlierSlots = !allDone && cards.length > 2 ? Math.min(earlierDue.length, 2, cards.length - 2) : 0;
  for (let i = 0; i < earlierSlots; i++) {
    cards[cards.length - 1 - i] = earlierDue[i];
  }

  return { unit: unit, index: index, allDone: allDone, cards: shuffle(cards) };
}

// Focused short practice round for a single grammar unit (launched from the Grammatik tab).
function practiseGrammarUnit(unit) {
  if (!unit) return;
  const exercises = pickRound(unitCards(unit), 6).map((card) => ({ type: "luecke", card: card }));
  const unitVerbs = typeof verbCardsForUnit === "function"
    ? pickRound(shuffle(verbCardsForUnit(unit.id)), 2).map(makeVerbTask)
    : [];
  const tasks = shuffle(exercises.concat(unitVerbs));
  if (!tasks.length) return;
  playRound(tasks.map((task) => Object.assign(task, { sectionName: "Grammatik · " + unit.title })), [
    { name: "Grammatik · " + unit.title, done: 0, total: tasks.length },
  ]);
}

// ---------- Explanation (used in the session and on the Grammatik screen) ----------

// Title, short text, table and tips of a unit.
function renderExplanation(container, unit) {
  container.innerHTML = "";
  container.append(element("h3", "explanation-title", unit.title));
  container.append(element("p", "explanation-intro", unit.intro));

  if (unit.table) {
    // Scrolls sideways if needed; tables with many columns get a compact style ("wide").
    const wrap = element("div", "explanation-table" + (unit.table.head.length > 3 ? " wide" : ""));
    const table = document.createElement("table");
    const headRow = document.createElement("tr");
    for (const cell of unit.table.head) headRow.append(element("th", "", cell));
    table.append(headRow);
    for (const row of unit.table.rows) {
      const tr = document.createElement("tr");
      row.forEach((cell, i) => tr.append(element(i === 0 ? "th" : "td", "", cell)));
      table.append(tr);
    }
    wrap.append(table);
    container.append(wrap);
  }

  if (unit.tips && unit.tips.length) {
    const list = element("ul", "explanation-tips");
    for (const tip of unit.tips) list.append(element("li", "", tip));
    container.append(list);
  }
}

// ---------- Grammatik screen: Hero card + linear 1→19 list with filter pills ----------

// "3 von 19 Themen geschafft" for the header subtitle
function grammarStatusText() {
  const doneCount = grammarUnits.filter(unitDone).length;
  if (doneCount >= grammarUnits.length && grammarUnits.length > 0) {
    return "Alle " + grammarUnits.length + " Themen geschafft";
  }
  return doneCount + " von " + grammarUnits.length + " Themen geschafft";
}

function renderGrammarHero(current) {
  const hero = $("grammar-hero");
  if (!hero) return;
  hero.innerHTML = "";

  if (current < 0) {
    hero.append(
      element("p", "field-label", "Abgeschlossen"),
      element("h3", "grammar-hero-title", "Alle " + grammarUnits.length + " Themen geschafft")
    );
    const randomBtn = element("button", "btn btn-primary", "Zufällig üben");
    randomBtn.type = "button";
    randomBtn.addEventListener("click", () => {
      if (grammarUnits.length) practiseGrammarUnit(grammarUnits[randomInt(0, grammarUnits.length - 1)]);
    });
    hero.append(randomBtn);
    return;
  }

  const unit = grammarUnits[current];
  const prog = unitProgress(unit);
  hero.append(
    element("p", "field-label", "Aktuelles Thema · " + (current + 1) + " / " + grammarUnits.length),
    element("h3", "grammar-hero-title", unit.title)
  );

  const barWrap = element("div", "grammar-hero-prog");
  const bar = element("span", "bar");
  const fill = element("span", "bar-fill");
  fill.style.width = Math.min(prog.done / prog.needed, 1) * 100 + "%";
  bar.append(fill);
  barWrap.append(bar, element("span", "grammar-hero-meta", Math.min(prog.done, prog.needed) + " / " + prog.needed + " geübt"));
  hero.append(barWrap);

  const actions = element("div", "grammar-hero-actions");
  const explainBtn = element("button", "btn btn-ghost", "Erklärung");
  explainBtn.type = "button";
  explainBtn.addEventListener("click", () => showGrammarDetail(unit));
  const practiceBtn = element("button", "btn btn-primary", "Üben");
  practiceBtn.type = "button";
  practiceBtn.addEventListener("click", () => practiseGrammarUnit(unit));
  actions.append(explainBtn, practiceBtn);
  hero.append(actions);
}

function updateGrammarFilterChips() {
  const bar = $("grammar-filters");
  if (!bar) return;
  for (const btn of bar.querySelectorAll(".vocab-chip")) {
    const active = btn.dataset.filter === grammarFilter;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
}

function renderGrammarRows(current) {
  const list = $("grammar-list");
  list.innerHTML = "";
  let shown = 0;

  grammarUnits.forEach((unit, i) => {
    const prog = unitProgress(unit);
    if (grammarFilter === "offen" && prog.finished) return;
    if (grammarFilter === "geschafft" && !prog.finished) return;
    shown++;

    const row = element("button", "grammar-row" + (i === current ? " is-current" : ""));
    row.type = "button";
    row.append(element("span", "grammar-number", String(i + 1)));
    row.append(element("span", "grammar-title", unit.title));

    let statusText = "";
    let statusClass = "grammar-status";
    if (prog.finished) {
      statusText = "✓";
    } else if (i === current) {
      statusText = "●";
      statusClass += " current";
    } else if (prog.done > 0) {
      statusText = prog.done + "/" + prog.needed;
      statusClass += " partial";
    }
    row.append(element("span", statusClass, statusText));
    row.addEventListener("click", () => showGrammarDetail(unit));
    list.append(row);
  });

  if (shown === 0) {
    list.append(element("p", "stats-note vocab-empty",
      grammarFilter === "geschafft" ? "Noch keine Themen abgeschlossen." : "Alle Themen sind geschafft."));
  }
}

function showGrammarList() {
  activeGrammarUnit = null;
  const current = currentUnitIndex();
  $("grammar-current").textContent = grammarStatusText();
  renderGrammarHero(current);
  updateGrammarFilterChips();
  renderGrammarRows(current);
  $("grammar-overview").classList.remove("hidden");
  $("grammar-detail").classList.add("hidden");
  showScreen("grammar");
}

function showGrammarDetail(unit) {
  activeGrammarUnit = unit;
  const prog = unitProgress(unit);
  const progressEl = $("grammar-detail-progress");
  if (progressEl) {
    progressEl.textContent = prog.finished
      ? "✓ Thema geschafft · " + Math.min(prog.done, prog.needed) + " / " + prog.needed + " Aufgaben geübt"
      : prog.done + " / " + prog.needed + " Aufgaben geübt";
  }
  renderExplanation($("grammar-detail-body"), unit);
  $("grammar-overview").classList.add("hidden");
  $("grammar-detail").classList.remove("hidden");
  window.scrollTo(0, 0);
}

if (typeof document !== "undefined" && $("btn-grammar-back")) {
  $("btn-grammar-back").addEventListener("click", showGrammarList);
  if ($("btn-grammar-practice")) {
    $("btn-grammar-practice").addEventListener("click", () => practiseGrammarUnit(activeGrammarUnit));
  }
  if ($("grammar-filters")) {
    for (const btn of $("grammar-filters").querySelectorAll(".vocab-chip")) {
      btn.addEventListener("click", () => {
        grammarFilter = btn.dataset.filter;
        updateGrammarFilterChips();
        renderGrammarRows(currentUnitIndex());
      });
    }
  }
}
