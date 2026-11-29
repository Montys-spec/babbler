// Talk-IT – the Fortschritt page: calm, scannable overview with collapsible details.
// Default view stays short (~1.5 iPhone screens): Overview, Difficult Words (if any),
// Next 7 Days, and compact expandable sections for topics, rules, and extra totals.

const STUFE_NAMES = { 1: "Stufe 1 · Grundwortschatz", 2: "Stufe 2 · Alltag", 3: "Stufe 3 · Fachwortschatz" };
const LEECH_PREVIEW_COUNT = 5;

function showStats() {
  const body = $("stats-body");
  body.innerHTML = "";
  const info = levelInfo();
  const practisedWords = words.filter((w) => itemPractised("wort", w)).length;
  const learnedWords = words.filter((w) => itemLearned("wort", w)).length;
  const sentencesPractised = sentences.filter((s) => itemPractised("satz", s)).length;

  body.append(overviewCard(info, practisedWords, sentencesPractised));
  const leeches = leechCard();
  if (leeches) body.append(leeches);
  body.append(forecastCard());
  body.append(topicsDetailsCard(practisedWords, learnedWords));
  const rules = rulesDetailsCard();
  if (rules) body.append(rules);
  body.append(moreStatsDetailsCard(sentencesPractised));
  showScreen("stats");
}

function statsCard(title) {
  const card = element("section", "stats-card");
  card.append(element("h3", "stats-title", title));
  return card;
}

// Collapsible detail card (closed by default) with title + optional right-side summary value.
function detailsCard(title, metaText) {
  const details = element("details", "stats-card stats-details");
  const summary = element("summary", "stats-summary");
  summary.append(element("span", "stats-summary-title", title));
  const right = element("span", "stats-summary-right");
  if (metaText) right.append(element("span", "stats-num", metaText));
  const chev = element("span", "chevron");
  chev.setAttribute("aria-hidden", "true");
  right.append(chev);
  summary.append(right);
  details.append(summary);
  const content = element("div", "stats-details-body");
  details.append(content);
  return { details, content };
}

// A thin bar; `parts` are shares from 0 to 1, drawn on top of each other
// (e.g. "gekonnt" in light green and "sicher" in full green on top).
function statsBar(parts) {
  const bar = element("span", "bar bar-thin stats-bar");
  parts.forEach((share, i) => {
    const fill = element("span", i === 0 && parts.length > 1 ? "bar-fill bar-fill-soft" : "bar-fill");
    fill.style.width = Math.min(Math.max(share, 0), 1) * 100 + "%";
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

// ---------- Top Overview Card: Niveau, 3-tile glance, Vocab Browser, collapsible 5-level route ----------

function overviewCard(info, practisedWords, sentencesPractised) {
  const data = info || levelInfo();
  const card = statsCard("Übersicht");
  card.append(element("p", "stats-lead", "Niveau " + data.level + " · " + data.name));

  if (data.next) {
    card.append(
      statsRow("Wörter bis Niveau " + data.next.level, data.next.words.have, data.next.words.need),
      statsRow("Grammatik bis Niveau " + data.next.level, data.next.grammar.have, data.next.grammar.need),
      element("p", "stats-note", "Niveau " + data.next.level + " bringt: " + data.next.unlocks)
    );
  } else {
    card.append(element("p", "stats-note", "Höchstes Niveau erreicht – alle Übungsarten sind offen."));
  }

  // Calm 3-tile glance: Wörter, Grammatik, Sätze
  const tiles = element("div", "stats-tiles");
  const glance = [
    [String(practisedWords), "Wörter"],
    [data.grammar + " / " + grammarUnits.length, "Grammatik"],
    [String(sentencesPractised), "Sätze"],
  ];
  for (const [value, label] of glance) {
    const tile = element("div", "stats-tile");
    tile.append(element("span", "stats-tile-num", value), element("span", "stats-tile-label", label));
    tiles.append(tile);
  }
  card.append(tiles);

  if (typeof showVocabBrowser === "function") {
    const browseBtn = element("button", "btn btn-ghost", "Wörterbuch & Suche (" + words.length + ")");
    browseBtn.type = "button";
    browseBtn.addEventListener("click", () => showVocabBrowser());
    card.append(browseBtn);
  }

  // Full 5-step Niveau route tucked neatly inside a closed collapsible toggle
  const levelsToggle = element("details", "stats-details stats-details-inline");
  const summary = element("summary", "stats-summary");
  summary.append(element("span", "stats-summary-title", "Alle 5 Niveaus"));
  const chev = element("span", "chevron");
  chev.setAttribute("aria-hidden", "true");
  summary.append(chev);
  levelsToggle.append(summary);

  const route = element("ol", "level-route");
  LEVELS.forEach((step, i) => {
    const number = i + 1;
    const state = number < data.level ? "done" : number === data.level ? "current" : "ahead";
    const item = element("li", "level-step " + state);
    item.append(element("span", "level-step-mark", state === "done" ? "✓" : String(number)));
    const text = element("span", "level-step-text");
    text.append(element("span", "level-step-name", step.name));
    const need = i === 0 ? "Start" : step.words + " Wörter · " + step.grammar + " Grammatik-Themen";
    text.append(element("span", "level-step-need", need + (step.unlocks ? " · neu: " + step.unlocks : "")));
    item.append(text);
    route.append(item);
  });
  levelsToggle.append(route);
  card.append(levelsToggle);
  return card;
}

// ---------- Schwierige Wörter: at most 5 compact rows by default + "Alle N anzeigen" ----------

function buildLeechRow(c) {
  const row = element("li", "leech-row");
  const top = element("div", "leech-row-top");
  const it = element("span");
  setItalian(it, c.item);
  it.lang = "it";
  top.append(it, element("span", "leech-de", c.item.de));
  row.append(top);

  const noteLine = element("div", "leech-note-row");
  const saved = noteOf(c.item.it);
  const noteText = element("span", "leech-note", saved ? "Eselsbrücke: " + saved : "");
  const editBtn = element("button", "link-btn leech-note-btn", saved ? "Bearbeiten" : "+ Eselsbrücke");
  editBtn.type = "button";
  const form = element("form", "note-editor hidden");
  const input = document.createElement("input");
  input.type = "text";
  input.className = "note-input";
  input.maxLength = 180;
  input.placeholder = "Kurze Eselsbrücke …";
  const saveBtn = element("button", "btn btn-ghost note-save", "OK");
  saveBtn.type = "submit";
  form.append(input, saveBtn);

  editBtn.addEventListener("click", () => {
    const open = form.classList.contains("hidden");
    form.classList.toggle("hidden", !open);
    if (open) {
      input.value = noteOf(c.item.it);
      input.focus();
    }
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    setNote(c.item.it, input.value);
    const updated = noteOf(c.item.it);
    noteText.textContent = updated ? "Eselsbrücke: " + updated : "";
    editBtn.textContent = updated ? "Bearbeiten" : "+ Eselsbrücke";
    form.classList.add("hidden");
  });

  noteLine.append(noteText, editBtn);
  row.append(noteLine, form);
  return row;
}

function leechCard() {
  const cards = leechCards();
  if (!cards.length) return null;
  const card = statsCard("Schwierige Wörter");
  const list = element("ul", "leech-list");
  let expanded = false;

  const renderRows = () => {
    list.innerHTML = "";
    const visible = expanded ? cards : cards.slice(0, LEECH_PREVIEW_COUNT);
    for (const c of visible) list.append(buildLeechRow(c));
  };
  renderRows();
  card.append(list);

  if (cards.length > LEECH_PREVIEW_COUNT) {
    const moreBtn = element("button", "link-btn stats-link", "Alle " + cards.length + " anzeigen");
    moreBtn.type = "button";
    moreBtn.addEventListener("click", () => {
      expanded = !expanded;
      moreBtn.textContent = expanded ? "Weniger anzeigen" : "Alle " + cards.length + " anzeigen";
      renderRows();
    });
    card.append(moreBtn);
  }

  const button = element("button", "btn btn-ghost", "Diese Wörter üben (" + cards.length + ")");
  button.type = "button";
  button.addEventListener("click", practiseLeeches);
  card.append(button);
  return card;
}

// ---------- Nächste 7 Tage: clean 7-day bar chart with concise subtitle ----------

function forecastCard() {
  const card = statsCard("Nächste 7 Tage");
  card.append(element("p", "stats-sub", "Fällige Karten pro Tag"));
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
  card.append(chart);
  return card;
}

// ---------- Collapsible Detail 1: Wörter nach Thema (O(N) via wordsByCat) ----------

function topicsDetailsCard(practisedWords, learnedWords) {
  const { details, content } = detailsCard("Wörter nach Thema", practisedWords + " / " + words.length);

  const tiles = element("div", "stats-tiles");
  for (const [value, label] of [[practisedWords, "gekonnt"], [learnedWords, "sicher"], [words.length, "insgesamt"]]) {
    const tile = element("div", "stats-tile");
    tile.append(element("span", "stats-tile-num", String(value)), element("span", "stats-tile-label", label));
    tiles.append(tile);
  }
  content.append(
    tiles,
    element("p", "stats-note", "Im Balken: hell = gekonnt, kräftig = sicher (Abstand ≥ 1 Woche).")
  );

  let lastStufe = 0;
  for (const topic of topicNames) {
    const stufe = topicStufe[topic] || 1;
    if (stufe !== lastStufe) {
      content.append(element("h4", "stats-group", STUFE_NAMES[stufe] || "Stufe " + stufe));
      lastStufe = stufe;
    }
    const list = (typeof wordsByCat !== "undefined" && wordsByCat.get(topic)) || words.filter((w) => w.cat === topic);
    const topicPractised = list.filter((w) => itemPractised("wort", w)).length;
    const topicLearned = list.filter((w) => itemLearned("wort", w)).length;
    const row = element("div", "stats-row stats-topic");
    const head = element("div", "stats-row-head");
    head.append(element("span", "", topic), element("span", "stats-num", topicPractised + " / " + list.length));
    row.append(head, statsBar([list.length ? topicPractised / list.length : 0, list.length ? topicLearned / list.length : 0]));
    content.append(row);
  }
  return details;
}

// ---------- Collapsible Detail 2: Regel-Überblick (only when rule data exists) ----------

function rulesDetailsCard() {
  if (typeof ruleSummary !== "function") return null;
  const list = ruleSummary();
  if (!list.length) return null;
  const weak = weakestRuleName();
  const { details, content } = detailsCard("Regel-Überblick", weak || list.length + " Regeln");

  content.append(
    element("p", "stats-note", weak
      ? "Schwerpunkt: " + weak + ". Schwächere Regeln kommen automatisch etwas öfter dran."
      : "Trefferquote deiner letzten Antworten je Regel.")
  );
  for (const r of list) {
    const row = element("div", "stats-row rule-row");
    const head = element("div", "stats-row-head");
    head.append(element("span", "", r.name), element("span", "stats-num", r.strength + " %"));
    row.append(head, statsBar([r.strength / 100]));
    content.append(row);
  }
  return details;
}

// ---------- Collapsible Detail 3: Weitere Zahlen ----------

function moreStatsDetailsCard(sentencesPractised) {
  const etappe = etappeInfo();
  const dialoguesDone = dialogues.filter(dialogueDone).length;
  const { details, content } = detailsCard("Weitere Zahlen", "Etappe " + etappe.number);

  const list = element("dl", "stats-list");
  const add = (label, value) => list.append(element("dt", "", label), element("dd", "stats-num", value));
  add("Gelöste Aufgaben", String(journey.steps));
  add("Etappe " + etappe.number, etappe.done + " / " + etappe.size);
  add("Sätze gekonnt", sentencesPractised + " / " + sentences.length);
  add("Gespräche geschafft", dialoguesDone + " / " + dialogues.length);
  content.append(list);
  return details;
}

if (typeof document !== "undefined" && $("btn-progress")) {
  $("btn-progress").addEventListener("click", showStats);
}
