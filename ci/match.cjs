// OSV SEMVER intervals have an inclusive lower bound and a fixed/limit
// exclusive upper bound (last_affected is inclusive).
const semver = require("semver");
const [packages, records] = JSON.parse(
  require("node:fs").readFileSync(0, "utf8"),
);
function matches(version, { type, events }) {
  if (type !== "SEMVER") return null;
  let inRange = false;
  for (const event of events) {
    if (event.introduced !== undefined)
      inRange =
        event.introduced === "0" || semver.gte(version, event.introduced);
    else if (event.fixed || event.limit || event.last_affected) {
      if (
        inRange &&
        (event.last_affected
          ? semver.lte(version, event.last_affected)
          : semver.lt(version, event.fixed || event.limit))
      )
        return true;
      inRange = false;
    } else return null;
  }
  return inRange;
}
const findings = new Set();
for (const [id, name, explicit, ranges, severity] of records) {
  for (const [version, dev] of Object.entries(packages[name])) {
    const results = ranges.map((range) => matches(version, range));
    const hit = explicit.includes(version) || results.includes(true);
    if (!hit && !results.includes(null) && (explicit.length || ranges.length))
      continue;
    if (!/^[A-Za-z0-9-]+$/.test(id)) throw Error("Invalid advisory ID");
    const level = ["LOW", "MODERATE", "HIGH", "CRITICAL"].includes(severity)
      ? severity
      : "UNKNOWN";
    findings.add(
      [name, version, dev ? "dev" : "nondev", id, hit ? level : "REVIEW"].join(
        " ",
      ),
    );
  }
}
console.log([...findings].sort().join("\n"));
console.log("Matches or review required:", findings.size);
if (findings.size) process.exitCode = 1;
