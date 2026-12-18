// Exercise the dependency boundaries used by Expo 55, RN codegen and Jest 29.
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const lock = require("../package-lock.json").packages;

// glob ships bundled matchers too. A clean lock alone does not cover them.
// Compare the TypeScript sources embedded in both published module formats.
function checkEmbeddedMatcher(format) {
  function sourceMap(pkg, file) {
    return JSON.parse(
      fs.readFileSync(
        path.resolve("node_modules", pkg, "dist", format, file + ".js.map"),
        "utf8",
      ),
    );
  }
  const embedded = sourceMap("glob", "index.min");
  const prefix = "/minimatch/src/";
  const paths = embedded.sources.filter((name) => name.includes(prefix));
  assert.deepEqual(paths.map((x) => path.basename(x, ".ts")).sort(), [
    "assert-valid-pattern",
    "escape",
    "index",
    "unescape",
  ]);
  for (const name of paths) {
    const target = path.basename(name);
    const direct = sourceMap("minimatch", path.basename(target, ".ts"));
    const idx = direct.sources.findIndex((s) => s.endsWith("/src/" + target));
    assert(idx >= 0 && direct.sourcesContent[idx]?.length > 0);
    assert(
      embedded.sourcesContent[embedded.sources.indexOf(name)] ===
        direct.sourcesContent[idx],
      "Bundled minimatch differs from the audited lock: " +
        format +
        "/" +
        target,
    );
  }
}
async function smoke() {
  checkEmbeddedMatcher("commonjs");
  checkEmbeddedMatcher("esm");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "solo-tools-"));
  try {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    fs.writeFileSync(path.join(temp, "dot.png"), png);
    const assets = require("metro/private/Assets");
    assert.deepEqual(assets.getAssetSize("png", png, "dot.png"), {
      width: 1,
      height: 1,
    });
    for (const platform of ["android", "ios"]) {
      const asset = await assets.getAssetData(
        path.join(temp, "dot.png"),
        "dot.png",
        [],
        platform,
        "/assets",
      );
      assert.deepEqual([asset.width, asset.height], [1, 1]);
    }
    const expo = createRequire(require.resolve("expo/package.json"));
    const cli = path.dirname(expo.resolve("@expo/cli/package.json"));
    const cliServer = path.join(cli, "build/src/start/server");
    const { PluginSchema, DevToolsPluginOutputSchema } = require(
      path.join(cliServer, "DevToolsPlugin.schema.js"),
    );
    const { createMCPDevToolsExtensionSchema } = require(
      path.join(cliServer, "createMCPDevToolsExtensionSchema.js"),
    );
    const plugin = PluginSchema.parse({
      packageName: "sample",
      packageRoot: temp,
      cliExtensions: {
        entryPoint: "sample",
        description: "local",
        commands: [
          {
            name: "sample",
            title: "sample",
            environments: ["cli"],
            parameters: [{ name: "limit", type: "number" }],
          },
        ],
      },
    });
    const command = createMCPDevToolsExtensionSchema(plugin);
    assert(command.safeParse({ command: "sample", limit: 1 }).success);
    assert(!command.safeParse({ command: "sample", limit: "one" }).success);
    assert(
      DevToolsPluginOutputSchema.safeParse([
        { type: "text", text: "sample", level: "info" },
      ]).success,
    );
    assert.equal(
      typeof require("chromium-edge-launcher").Launcher.getFirstInstallation,
      "function",
    );
    const css = require("postcss");
    assert.equal(css.parse("a{color:red}").first.first.value, "red");
    fs.writeFileSync(path.join(temp, "sample.js"), "");
    const TestExclude = require("test-exclude");
    assert.deepEqual(await new TestExclude({ cwd: temp }).glob(), [
      "sample.js",
    ]);
    for (const [location, item] of Object.entries(lock)) {
      if (!location || !item.dependencies) continue;
      const load = createRequire(path.resolve(location, "package.json"));
      if (item.dependencies.glob) {
        const g = load("glob");
        assert.deepEqual(
          g.sync("*.js", { cwd: temp }),
          ["sample.js"],
          location,
        );
        assert.deepEqual(
          await g.glob("*.js", { cwd: temp }),
          ["sample.js"],
          location,
        );
      }
      if (item.dependencies.minimatch)
        assert(load("minimatch").minimatch("sample.js", "*.js"), location);
    }
    console.log(
      "Metro assets, CLI schemas, launcher API, CSS, Jest and glob consumers OK",
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
smoke().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
