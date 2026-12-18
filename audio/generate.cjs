const fs = require("node:fs");
const path = require("node:path");
const { narration } = require("../reading.ts");
fs.writeFileSync(
  path.join(__dirname, "v1/scripts.json"),
  JSON.stringify(require("../bank.json").map(narration), null, 2) + "\n",
);
