// Offline only. Reuse the application's spoken mathematics and existing audio script format.
const fs = require("node:fs"),
  ts = require("typescript"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const read = (p) => fs.readFileSync(p, "utf8"),
  json = (p) => JSON.parse(read(p));
const write = process.argv.includes("--write");
function output(p, o) {
  const text = JSON.stringify(o, null, 2) + "\n";
  if (write) fs.writeFileSync(p, text);
  else assert.equal(read(p) === text, true, "Stale " + p);
}
function load(p) {
  const m = {};
  const js = ts.transpileModule(read(p + ".ts"), {
    compilerOptions: { module: 1, target: 9 },
  }).outputText;
  new Function("exports", "require", js)(m, (path) => {
    assert.equal(path, "./reading");
    return reading;
  });
  return m;
}
const reading = load("reading"),
  { say } = load("arithmetic");
const sha = (o) =>
  crypto.createHash("sha256").update(JSON.stringify(o)).digest("hex");
const verified = {
  ...json("formats/verified.json"),
  ...json("formats/levelsVerified.json"),
};
const baseline = json("bank.json").slice(0, 688);
const bank = json("bank.json").slice(0, 600),
  original = new Map(bank.map((q) => [q.id, q]));
const restrict = (p) =>
  Object.fromEntries(Object.entries(json(p)).filter(([k]) => original.has(k)));
const pins = restrict("reviewed.json"),
  coaching = restrict("coaching.json");
assert.equal(
  sha([bank, coaching, pins]),
  "ba8fb9f375de73b63a251f9769f8e00ea121cda848e7ba969482b461486e3f1d",
);
function ar(s) {
  return s
    .replace(/(?<=\d)\.(?=\d)/g, "٫")
    .replace(/[0-9]/g, (n) => "٠١٢٣٤٥٦٧٨٩"[n])
    .replace(/%/g, "٪");
}
const arabize = (x) =>
  typeof x === "string" ? ar(x) : Array.isArray(x) ? x.map(arabize) : x;
const describe = (x) =>
  typeof x === "string" && x !== "؟" && x !== "س" ? x : say(x);
const compare = [
  "الكمية الأولى أكبر",
  "الكمية الثانية أكبر",
  "الكميتان متساويتان",
  "المعطيات غير كافية",
];
const counts = {};
for (const q of bank)
  counts[q.lesson] = Math.max(counts[q.lesson] || 0, Number(q.id.slice(3)));
for (const group of [
  "text",
  "math",
  "data",
  "geo",
  "levelsTables",
  "levelsMath",
  "levelsData",
  "levelsGeo",
]) {
  if (group === "levelsTables") {
    assert.equal(
      sha([bank, coaching, pins]),
      "f51a203cecf8dd0306c18b1a9b35c178832740034147d99293fb270c92035204",
    );
    assert.deepEqual(bank, baseline);
    for (const q of baseline) original.set(q.id, q);
  }
  const lines = read("formats/" + group + ".txt")
    .trim()
    .split("\n");
  assert.equal(lines.length, verified[group].length);
  for (const [j, line] of lines.entries()) {
    const fields = line.trim().split("|");
    if (group.startsWith("levels")) {
      assert.equal(fields.length, 17, line);
      assert.ok(fields.pop().trim().length >= 15, line);
    }
    assert.equal(fields.length, 16, line);
    const [
      code,
      l,
      base,
      title,
      prompt,
      raw,
      answers,
      correct,
      h1,
      h2,
      h3,
      solution,
      ...reasons
    ] = fields;
    assert.match(correct, /^[0-3]$/);
    assert.equal(Number(correct), verified[group][j], group + " " + (j + 1));
    const lesson = original.get(base).lesson;
    const id = base.slice(0, 3) + String(++counts[lesson]).padStart(2, "0");
    const info = raw ? JSON.parse(raw) : [];
    const format = { code, base, alt: "" };
    const comparing = code.endsWith("c");
    if (!Array.isArray(info)) {
      for (const k of ["alt", "pair", "labels", "rows"])
        if (info[k]) info[k] = arabize(info[k]);
      format.panel = info;
      format.alt = info.alt;
    }
    const terms = Array.isArray(info) ? arabize(info) : info.pair || [];
    if (comparing) assert.equal(terms.length, 2);
    if (terms.length) {
      format.terms = terms;
      const desc = terms.map(
        (x, i) =>
          (comparing
            ? i === 0
              ? "الكمية الأولى، "
              : "الكمية الثانية، "
            : "") + describe(x),
      );
      format.alt = [format.alt, desc.join(comparing ? ". " : "، ثم ") + "."]
        .filter(Boolean)
        .join(" ");
    }
    const formulas = answers.startsWith("[");
    const options = comparing
      ? compare
      : formulas
        ? JSON.parse(answers)
        : answers.split("~").map(ar);
    assert.equal(options.length, 4);
    // Fixed authoring-time permutation. Comparative and image labels have an intrinsic order.
    const order = [0, 1, 2, 3];
    if (!comparing && !info.graphicOptions)
      order.sort((a, b) => sha([id, a]).localeCompare(sha([id, b])));
    if (formulas) format.options = order.map((i) => options[i]);
    const choices = order.map((i) => describe(options[i]));
    assert.equal(new Set(choices).size, 4, id);
    const q = {
      id,
      version: 1,
      lesson,
      level: Number(l),
      skill: ar(title),
      prompt: ar(prompt),
      choices,
      answer: order.indexOf(Number(correct)),
      explanations: order.map((i) => ar(reasons[i])),
      format,
    };
    assert.equal(q.choices[q.answer], describe(options[verified[group][j]]));
    const hint = [h1, h2, h3].map(ar).join("\n"),
      worked = ar(solution);
    bank.push(q);
    coaching[id] = { hint, worked };
    pins[id] = sha([q, hint, worked, ""]);
  }
}
assert.equal(new Set(bank.map((q) => q.id)).size, bank.length);
assert.equal(new Set(bank.map((q) => q.prompt)).size, bank.length);
const previous = json("reviewed.json");
assert.deepEqual(pins, previous, "Independent review required");
assert.equal(
  sha(pins),
  "0a55442671a4e1780d5c9f389e1f5d1ef780c073100862d4331caf13e45225e6",
  "Independent review required",
);
output("bank.json", bank);
output("coaching.json", coaching);
output("reviewed.json", pins);
output("audio/v1/scripts.json", bank.map(reading.narration));
console.log(bank.length, "questions,", Object.keys(pins).length, "pins");
