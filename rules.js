// Talk-IT – which grammar rules you get right or wrong, stored on this device only.
// Every gap sentence, drill and "Fehler finden" sentence has a "rule" tag, e.g.
// "artikel", "angleichung", "verbform", "hilfsverb", "praeposition", "mehrzahl",
// "schreibung", "wortwahl". Recent answers weigh more strongly (EMA) so newly mastered
// rules recover quickly while fresh mistakes get extra practice right away.

const RULES_KEY = "babbler-rules-v1";
const RULE_EMA_ALPHA = 0.25;

// Shape: { "artikel": { seen: 12, missed: 4, ema?: 0.31 }, … }
let ruleStats = loadRuleStats();

function loadRuleStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(RULES_KEY));
    if (saved && typeof saved === "object" && !Array.isArray(saved)) return saved;
  } catch (err) {
    // ignore
  }
  return {};
}

function recordRule(rule, right) {
  if (!rule) return;
  const stats = ruleStats[rule] || { seen: 0, missed: 0 };
  if (stats.ema === undefined) {
    stats.ema = stats.seen > 0 ? (stats.missed + 1) / (stats.seen + 2) : 0.5;
  }
  stats.seen++;
  if (!right) stats.missed++;
  const outcome = right ? 0 : 1;
  stats.ema = Math.round((stats.ema * (1 - RULE_EMA_ALPHA) + outcome * RULE_EMA_ALPHA) * 1000) / 1000;
  ruleStats[rule] = stats;
  try {
    localStorage.setItem(RULES_KEY, JSON.stringify(ruleStats));
  } catch (err) {
    // not saved – the app still works
  }
}

// German names, for the hint on "Fehler finden" and the Fortschritt page
const RULE_NAMES = {
  artikel: "Artikel",
  angleichung: "Endungen anpassen",
  verbform: "Verbformen",
  hilfsverb: "essere oder avere",
  praeposition: "Präpositionen",
  mehrzahl: "Mehrzahl",
  schreibung: "Rechtschreibung & Akzente",
  wortwahl: "Wortwahl",
};

// Recency-weighted weakness (0 … 1). Unseen rules count as 0.5; older stored entries
// without `ema` fall back seamlessly to the smoothed historical ratio.
function ruleWeakness(rule) {
  const stats = ruleStats[rule];
  if (!stats || !stats.seen) return 0.5;
  if (typeof stats.ema === "number" && !Number.isNaN(stats.ema)) return stats.ema;
  return (stats.missed + 1) / (stats.seen + 2);
}

// Picking weight: a weak rule comes up to 8× as often as a mastered one.
function ruleWeight(rule) {
  return 0.5 + 3.5 * ruleWeakness(rule);
}

// Pick `count` items from `pool` (non-mutating), weighting weak rules higher.
// Optional `getRule` extracts the rule key from each item (default: `item.rule`).
function takeByRule(pool, count, getRule) {
  const ruleOf = getRule || ((item) => item.rule);
  const items = pool.slice();
  const picked = [];
  while (picked.length < count && items.length) {
    let total = 0;
    for (let i = 0; i < items.length; i++) total += ruleWeight(ruleOf(items[i]));
    let roll = Math.random() * total;
    let index = items.length - 1;
    for (let i = 0; i < items.length; i++) {
      roll -= ruleWeight(ruleOf(items[i]));
      if (roll < 0) {
        index = i;
        break;
      }
    }
    picked.push(items[index]);
    items[index] = items[items.length - 1];
    items.pop();
  }
  return picked;
}

// The rule you currently miss most – only once there is enough data (3+ answers)
// and it still goes wrong often. Returns its German name or "".
function weakestRuleName() {
  let worst = "";
  let worstValue = 0.45;
  for (const rule of Object.keys(ruleStats)) {
    if (ruleStats[rule].seen >= 3 && ruleWeakness(rule) > worstValue) {
      worst = rule;
      worstValue = ruleWeakness(rule);
    }
  }
  return RULE_NAMES[worst] || "";
}

// Practised rules sorted from weakest to strongest, for the Fortschritt page.
function ruleSummary() {
  return Object.keys(ruleStats)
    .filter((rule) => RULE_NAMES[rule] && ruleStats[rule].seen >= 1)
    .map((rule) => {
      const stats = ruleStats[rule];
      const weakness = ruleWeakness(rule);
      return {
        rule: rule,
        name: RULE_NAMES[rule],
        seen: stats.seen,
        missed: stats.missed,
        weakness: weakness,
        strength: Math.max(0, Math.min(100, Math.round((1 - weakness) * 100))),
      };
    })
    .sort((a, b) => b.weakness - a.weakness || b.seen - a.seen);
}

function resetRuleStats() {
  ruleStats = {};
  try {
    localStorage.removeItem(RULES_KEY);
  } catch (err) {
    // ignore
  }
}
