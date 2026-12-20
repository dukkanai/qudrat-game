const fs = require("fs"),
  ts = require("typescript"),
  a = require("assert/strict"),
  cp = require("child_process"),
  hash = (x) => require("crypto").createHash("sha256").update(x).digest("hex");
const git = (p) =>
  cp.execFileSync(
    "git",
    ["show", "66f3bb272bf4da5ac1be0c745ea10dfeb362b1aa:" + p],
    { encoding: "utf8" },
  );
function engine(read) {
  const mod = {},
    data = read("bank.json"),
    bank = JSON.parse(data),
    src = read("engine.ts");
  console.log("engine", hash(src), "bank", hash(data));
  new Function(
    "require",
    "exports",
    ts.transpileModule(src, {
      compilerOptions: { module: 1, target: 9, esModuleInterop: true },
    }).outputText,
  )((p) => {
    a.equal(p, "./bank.json");
    return bank;
  }, mod);
  return mod;
}
let seed = 273;
Math.random = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const old = engine(git),
  now = engine((p) => fs.readFileSync(p, "utf8")),
  versions = now.initial().versions;
a.equal(old.bank.length, 30);
for (const q of old.bank)
  a.deepEqual(
    now.bank.find((r) => r.id === q.id),
    q,
  );
const saved = new Set();
let checks = 0,
  older = 0;
function migrate(s) {
  const json = JSON.stringify(s),
    r = now.restore(json),
    expected = old.restore(json);
  if (s.schema === 3) a.deepEqual(s, expected);
  else older++;
  a.deepEqual(r, { ...expected, versions });
  a.deepEqual(now.restore(JSON.stringify(r)), r);
  checks++;
  return r;
}
function legacy(s) {
  for (const schema of [1, 2]) {
    if (schema === 1 && s.game?.mode === "mistakes") continue;
    const r = JSON.parse(JSON.stringify(s));
    r.schema = schema;
    r.best = Math.max(s.best, s.mistakesBest, s.previousBest);
    delete r.mistakesBest;
    delete r.previousBest;
    if (r.game) {
      delete r.game.recordAtStart;
      delete r.game.assisted;
      if (schema === 1) {
        delete r.game.mode;
        delete r.game.won;
      }
    }
    migrate(r);
  }
}
function hit(m, s, offset = 0) {
  const q = m.current(s);
  return m.submit(s, (q.answer + offset) % 4, q.id);
}
const base = old.initial();
migrate(base);
legacy(base);
let rich = old.start(base);
for (let i = 0; i < 7; i++) rich = hit(old, rich);
rich = old.startMistakes(hit(old, rich, 2));
for (let i = 0; i < 11; i++) rich = hit(old, rich);
rich = { ...hit(old, rich, 1), previousBest: 54 };
migrate(rich);
for (let i = 0; i < 6; i++)
  for (const mode of [undefined, 18, 19, 20, "mistakes"]) {
    let s =
      mode === "mistakes"
        ? old.startMistakes(rich)
        : old.start(i % 2 ? rich : base, mode);
    if (s.game.mode === "skill")
      migrate({
        ...s,
        schema: 1,
        game: { ...s.game, ids: s.game.ids.slice(0, 1) },
      });
    while (!s.game.done) {
      const q = old.current(s);
      saved.add(q.id);
      legacy(s);
      for (const assisted of [false, true]) {
        const before = assisted ? old.markHint(s, q.id) : s,
          cur = migrate(before);
        for (let c = 0; c < 4; c++) {
          const after = old.submit(before, c, q.id),
            nowAfter = now.submit(cur, c, q.id);
          a.deepEqual(nowAfter, migrate(after));
          a.equal(now.submit(nowAfter, (c + 1) % 4, q.id), nowAfter);
          if (c !== q.answer)
            a.deepEqual(nowAfter.errors[0], { id: q.id, choice: c });
          if (assisted && q.answer === c)
            a.equal(
              nowAfter.history[q.id].firstSuccess,
              before.history[q.id].firstSuccess,
            );
        }
      }
      s = hit(old, s);
    }
    legacy(s);
  }
a.equal(saved.size, 30);
a.throws(() => now.restore(JSON.stringify({ ...base, versions: "[]" })));
a.throws(() =>
  now.restore(
    JSON.stringify({ ...now.start(now.initial(), 1), versions: base.versions }),
  ),
);
a.throws(() => now.restore(JSON.stringify({ ...rich, best: 101 })));
console.log({ checks, older, oldQuestions: saved.size });
let played = 0,
  won = 0,
  lost = 0;
const covered = new Set();
function round(s, fail) {
  const g = s.game,
    n = g.mode === "skill" ? 5 : 15;
  a.equal(g.ids.length, n);
  a.equal(new Set(g.ids).size, n);
  played++;
  let score = 0;
  for (let i = 0; i < n; i++) {
    let q = now.current(s);
    covered.add(q.id);
    if (n === 5) a.equal(q.lesson, g.lesson);
    else a.equal(q.level, 1 + Math.floor(i / 5));
    if (i % 3 === 2) s = now.markHint(s, q.id);
    const next = hit(now, s, Number(i === fail));
    a.equal(hit(now, s, Number(i === fail)).game.score, next.game.score);
    if (n === 15 && i !== fail) score += [4, 6, 10][Math.floor(i / 5)];
    a.equal(next.game.score, score);
    a.equal(next.best, g.mode === "main" ? Math.max(s.best, score) : s.best);
    a.equal(
      next.mistakesBest,
      g.mode === "mistakes" ? Math.max(s.mistakesBest, score) : s.mistakesBest,
    );
    a.equal(next.previousBest, s.previousBest);
    a.equal(next.game.done, i === fail || i === n - 1);
    a.equal(next.game.won, i !== fail && i === n - 1);
    a.equal(now.submit(next, (q.answer + 1) % 4, q.id), next);
    s = now.restore(JSON.stringify(next));
    a.deepEqual(s, next);
    if (i === fail) {
      lost++;
      a.deepEqual(s.errors[0], { id: q.id, choice: (q.answer + 1) % 4 });
      return s;
    }
  }
  won++;
  a.equal(score, n === 5 ? 0 : 100);
  return s;
}
a.equal(now.startMistakes(base), base);
for (let lesson = 1; lesson <= 35; lesson++) {
  let s = now.initial(),
    ids = new Set();
  const count = now.bank.filter((q) => q.lesson === lesson).length;
  for (let i = 0; i < Math.ceil(count / 5); i++) {
    s = now.start(s, lesson);
    if (i === 0) a.equal(now.current(s).level, 1);
    s.game.ids.forEach((id) => ids.add(id));
    s = round(s, -1);
  }
  a.equal(ids.size, count);
  for (let fail = 0; fail < 5; fail++) round(now.start(s, lesson), fail);
}
a.equal(covered.size, now.bank.length);
for (let fail = -1; fail < 15; fail++) {
  const before = now.initial(),
    s = round(now.start(before), fail);
  const src = s.errors.length ? s : round(now.start(before), 0),
    review = now.startMistakes(src);
  a.ok(review.game.ids.includes(src.errors[0].id));
  round(review, fail);
}
console.log({ played, won, lost, covered: covered.size });

// Use actual save producers. Never construct a pretend "old" save by truncating a new one.
const priorRef = "711a990ed0c7a85720f5ff193e62b5544659fd1c";
const fromPrior = (p) =>
  cp.execFileSync("git", ["show", priorRef + ":" + p], { encoding: "utf8" });
const prior = engine(fromPrior);
a.deepEqual(now.bank.slice(0, 420), prior.bank);
for (const file of ["coaching.json", "reviewed.json", "legacySkills.json"]) {
  const current = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const [key, value] of Object.entries(JSON.parse(fromPrior(file))))
    a.deepEqual(current[key], value);
}
a.deepEqual(
  JSON.parse(fs.readFileSync("audio/v1/scripts.json", "utf8")).slice(0, 420),
  JSON.parse(fromPrior("audio/v1/scripts.json")),
);
const sixRead = (p) =>
  cp.execFileSync(
    "git",
    ["show", "8d79a84306ac93dc9be8ae1ad5bf671e03d2f6ab:" + p],
    { encoding: "utf8" },
  );
const six = engine(sixRead);
a.deepEqual(now.bank.slice(0, 600), six.bank);
for (const name of [
  "reviewed.json",
  "coaching.json",
  "audio/v1/scripts.json",
]) {
  const cur = JSON.parse(fs.readFileSync(name, "utf8"));
  for (const [key, value] of Object.entries(JSON.parse(sixRead(name))))
    a.deepEqual(cur[key], value);
}
const formatRead = (p) =>
  cp.execFileSync(
    "git",
    ["show", "979e10e74d6c57f7defc7c4896c514b787f93a0d:" + p],
    { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
  );
const formats = engine(formatRead);
a.deepEqual(now.bank.slice(0, 688), formats.bank);
for (const name of [
  "reviewed.json",
  "coaching.json",
  "audio/v1/scripts.json",
]) {
  const cur = JSON.parse(fs.readFileSync(name, "utf8"));
  for (const [k, v] of Object.entries(JSON.parse(formatRead(name))))
    a.deepEqual(cur[k], v);
}
const added = new Set(now.bank.slice(688).map((q) => q.id));
let resumed = 0;
for (const producer of [old, prior, six, formats]) {
  for (const mode of [undefined, 18, "mistakes"]) {
    let s = producer.start(producer.initial());
    s = hit(producer, hit(producer, s), 1);
    s =
      mode === "mistakes" ? producer.startMistakes(s) : producer.start(s, mode);
    for (let j = 0; j < 3; j++) s = hit(producer, s);
    s = producer.markHint(s, producer.current(s).id);
    let restored = now.restore(JSON.stringify(s));
    a.deepEqual(restored, { ...s, versions });
    while (!s.game.done) {
      s = hit(producer, s);
      restored = now.restore(JSON.stringify(hit(now, restored)));
      a.deepEqual(restored, { ...s, versions });
    }
    resumed++;
    let main = now.start(restored);
    for (let i = 0; i < 20 && !main.game.ids.some((id) => added.has(id)); i++)
      main = now.start(main);
    a.ok(main.game.ids.some((id) => added.has(id)));
    while (!added.has(now.current(main).id)) main = hit(now, main);
    const id = now.current(main).id;
    const lost = now.restore(JSON.stringify(hit(now, main, 1)));
    a.equal(lost.game.done, true);
    a.equal(lost.errors[0].id, id);
    a.ok(now.startMistakes(lost).game.ids.includes(id));
    const skill = now.start(lost, now.current(lost).lesson, id);
    a.equal(now.current(skill).id, id);
    a.throws(() =>
      now.restore(
        JSON.stringify({ ...skill, versions: producer.initial().versions }),
      ),
    );
  }
}
console.log({ resumed, added: added.size });

// Seeded sampling on fresh installs, independent of the focus selector.
const seen = new Set(),
  totals = [0, 0, 0],
  novel = [0, 0, 0];
const lookup = new Map(now.bank.map((q) => [q.id, q]));
for (let n = 0; n < 1000; n++) {
  const g = now.start(now.initial()).game;
  a.equal(new Set(g.ids).size, 15);
  g.ids.forEach((id, i) => {
    const level = Math.floor(i / 5);
    a.equal(lookup.get(id).level, level + 1);
    totals[level]++;
    if (added.has(id)) {
      novel[level]++;
      seen.add(id);
    }
  });
}
a.deepEqual(seen, added);
for (const id of added) {
  const q = lookup.get(id);
  const skill = now.start(now.initial(), q.lesson, id);
  a.equal(now.current(skill).id, id);
  const missed = now.restore(JSON.stringify(hit(now, skill, 1)));
  const review = now.startMistakes(missed);
  a.equal(review.game.ids[5 * (q.level - 1)], id);
}
console.log({ totals, novel, seen: seen.size });
