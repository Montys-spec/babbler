// Talk-IT – the Fortschritt page: everything about your progress in one place.
// The start screen only shows one calm line (app.js); this page has the details:
// the way through the five Niveaus, words per topic, grammar, and how much you have practised.
// Only reads progress – nothing here changes it.

const STUFE_NAMES = { 1: "Stufe 1 · Grundwortschatz", 2: "Stufe 2 · Alltag", 3: "Stufe 3 · Fachwortschatz" };

function showStats() {
  const body = $("stats-body");
  body.innerHTML = "";
  body.append(levelCard(), forecastCard());
  const leeches = leechCard();
  if (leeches) body.append(leeches);
  body.append(wordsCard(), grammarCard(), practiceCard());
  showScreen("stats");
}

function statsCard(title) {
  const card = element("section", "stats-card");
  card.append(element("h3", "stats-title", title));
  return card;
}

// A thin bar; `parts` are shares from 0 to 1, drawn on top of each other
// (e.g. "gekonnt" in light green and "sicher" in full green on top).
function statsBar(parts) {
  const bar = element("span", "bar bar-thin stats-bar");
  parts.forEach((share, i) => {
    const fill = element("span", i === 0 && parts.length > 1 ? "bar-fill bar-fill-soft" : "bar-fill");
    fill.style.width = Math.min(share, 1) * 100 + "%";
    bar.append(fill);
  });
  return bar;
}

// "Wörter          34 / 80" with a bar underneath
function statsRow(label, have, need) {
  const row = element("div", "stats-row");
  const head = element("div", "stats-row-head");
  head.append(element("span", "", label), element("span", "stats-num", have + " / " + need));
  row.append(head, statsBar([need ? have / need : 0]));
  return row;
}

// ---------- Niveau: the way to the next one, and the whole route ----------

function levelCard() {
  const info = levelInfo();
  const card = statsCard("Niveau");
  card.append(element("p", "stats-lead", "Niveau " + info.level + " · " + info.name));

  if (info.next) {
    card.append(
      statsRow("Wörter", info.next.words.have, info.next.words.need),
      statsRow("Grammatik-Themen", info.next.grammar.have, info.next.grammar.need),
      element("p", "stats-note", "Niveau " + info.next.level + " bringt: " + info.next.unlocks)
    );
  } else {
    card.append(element("p", "stats-note", "Höchstes Niveau erreicht – alle Übungsarten sind offen."));
  }

  // The five Niveaus as a short route: ✓ reached, ● where you are, the rest still ahead
  const route = element("ol", "level-route");
  LEVELS.forEach((step, i) => {
    const number = i + 1;
    const state = number < info.level ? "done" : number === info.level ? "current" : "ahead";
    const item = element("li", "level-step " + state);
    item.append(element("span", "level-step-mark", state === "done" ? "✓" : String(number)));
    const text = element("span", "level-step-text");
    text.append(element("span", "level-step-name", step.name));
    const need = i === 0 ? "Start" : step.words + " Wörter · " + step.grammar + " Grammatik-Themen";
    text.append(element("span", "level-step-need", need + (step.unlocks ? " · neu: " + step.unlocks : "")));
    item.append(text);
    route.append(item);
  });
  card.append(route);
  return card;
}

// ---------- Wiederholungen: what comes back in the next 7 days ----------

function forecastCard() {
  const card = statsCard("Wiederholungen");
  const counts = dueForecast(7);
  const max = Math.max(...counts, 1);
  const chart = element("div", "forecast");
  counts.forEach((count, i) => {
    const day = element("div", "forecast-day" + (i === 0 ? " is-today" : ""));
    const column = element("span", "forecast-col");
    column.style.height = Math.max((count / max) * 80, 4) + "px";
    const date = new Date();
    date.setDate(date.getDate() + i);
    const label = i === 0 ? "heute" : date.toLocaleDateString("de-DE", { weekday: "short" }).replace(".", "");
    day.append(element("span", "forecast-num", String(count)), column, element("span", "forecast-label", label));
    chart.append(day);
  });
  card.append(
    chart,
    element("p", "stats-note",
      "So viele Karten sind an den nächsten Tagen fällig. Was du leicht fandest, kommt seltener – " +
      "was du schwer fandest, öfter.")
  );
  return card;
}

// ---------- Schwierige Wörter: forgotten again and again ----------

function leechCard() {
  const cards = leechCards();
  if (!cards.length) return null;
  const card = statsCard("Schwierige Wörter");
  const list = element("ul", "leech-list");
  for (const c of cards.slice(0, 12)) {
    const row = element("li");
    const it = element("span");
    setItalian(it, c.item);
    it.lang = "it";
    row.append(it, element("span", "leech-de", c.item.de));
    list.append(row);
  }
  const button = element("button", "btn btn-ghost", "Diese Wörter üben (" + cards.length + ")");
  button.addEventListener("click", practiseLeeches);
  card.append(
    element("p", "stats-note", "Diese Wörter hast du schon oft wieder vergessen. Eine Eselsbrücke hilft – oder eine kurze Extra-Runde."),
    list,
    button
  );
  return card;
}

// ---------- Wörter: totals and every topic ----------

function wordsCard() {
  const card = statsCard("Wörter");
  const practised = words.filter((w) => itemPractised("wort", w)).length;
  const learned = words.filter((w) => itemLearned("wort", w)).length;

  const tiles = element("div", "stats-tiles");
  for (const [value, label] of [[practised, "gekonnt"], [learned, "sicher"], [words.length, "insgesamt"]]) {
    const tile = element("div", "stats-tile");
    tile.append(element("span", "stats-tile-num", String(value)), element("span", "stats-tile-label", label));
    tiles.append(tile);
  }
  card.append(
    tiles,
    element("p", "stats-note",
      "Gekonnt: mindestens einmal richtig. Sicher: kommt erst in einer Woche oder später wieder. " +
      "Im Balken: hell = gekonnt, kräftig = sicher.")
  );

  // Topics grouped by the Stufe they start in (same order as in the topic picker)
  let lastStufe = 0;
  for (const topic of topicNames) {
    const stufe = topicStufe[topic] || 1;
    if (stufe !== lastStufe) {
      card.append(element("h4", "stats-group", STUFE_NAMES[stufe] || "Stufe " + stufe));
      lastStufe = stufe;
    }
    const list = words.filter((w) => w.cat === topic);
    const topicPractised = list.filter((w) => itemPractised("wort", w)).length;
    const topicLearned = list.filter((w) => itemLearned("wort", w)).length;
    const row = element("div", "stats-row stats-topic");
    const head = element("div", "stats-row-head");
    head.append(element("span", "", topic), element("span", "stats-num", topicPractised + " / " + list.length));
    row.append(head, statsBar([topicPractised / list.length, topicLearned / list.length]));
    card.append(row);
  }
  return card;
}

// ---------- Grammatik ----------

function grammarCard() {
  const card = statsCard("Grammatik");
  card.append(
    statsRow("Themen geschafft", finishedGrammarCount(), grammarUnits.length),
    element("p", "stats-note", grammarStatusText())
  );
  const link = element("button", "link-btn stats-link", "Alle Erklärungen ansehen");
  link.addEventListener("click", showGrammarList);
  card.append(link);
  return card;
}

// ---------- Geübt: tasks, Etappe, sentences, conversations ----------

function practiceCard() {
  const card = statsCard("Geübt");
  const etappe = etappeInfo();
  const sentencesPractised = sentences.filter((s) => itemPractised("satz", s)).length;
  const dialoguesDone = dialogues.filter(dialogueDone).length;

  const list = element("dl", "stats-list");
  const add = (label, value) => list.append(element("dt", "", label), element("dd", "stats-num", value));
  add("Gelöste Aufgaben", String(journey.steps));
  add("Etappe " + etappe.number, etappe.done + " / " + etappe.size);
  add("Sätze gekonnt", sentencesPractised + " / " + sentences.length);
  add("Gespräche geschafft", dialoguesDone + " / " + dialogues.length);
  card.append(list);
  return card;
}

$("btn-progress").addEventListener("click", showStats);
