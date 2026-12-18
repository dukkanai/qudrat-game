"""Build and check the unsigned iPhone device app. No signing, export or upload."""
import json
import os
from pathlib import Path
import plistlib
import runpy
import subprocess
import tempfile

import check_package as gate

APP_ID = "com.qudratgame.app"

def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)

def prepare():
    gate.source()  # Require the original tracked-file, dependency and privacy gate first.
    config = Path("app.json")
    original = config.read_bytes()
    old_id = gate.APP
    try:
        data = json.loads(original)
        data["expo"]["ios"]["bundleIdentifier"] = APP_ID
        config.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        gate.APP = APP_ID
        import sys
        argv = sys.argv[:]
        try:
            sys.argv = ["ci/prepare.py", "ios"]
            runpy.run_path("ci/prepare.py")
        finally:
            sys.argv = argv
    finally:
        gate.APP = old_id
        config.write_bytes(original)

def verify(path):
    gate.require(path.is_dir() and path.suffix == ".app" and not path.is_symlink(),
                 "Expected one unsigned device app")
    for item in path.rglob("*"):
        gate.check_name(item.relative_to(path).as_posix())
        gate.require(not item.is_symlink(), "Unexpected link in device build")
        if not item.is_dir():
            gate.local_file(item)
    info = plistlib.loads((path / "Info.plist").read_bytes())
    gate.require(info["CFBundleIdentifier"] == APP_ID
                 and info["DTPlatformName"] == "iphoneos"
                 and info["CFBundleVersion"] == "1"
                 and not any("UsageDescription" in k for k in info)
                 and not info.get("UIBackgroundModes")
                 and not info.get("NSAppTransportSecurity", {}).get("NSAllowsArbitraryLoads")
                 and (path / "main.jsbundle").is_file(), "Unexpected app metadata or permissions")
    exe = info["CFBundleExecutable"]
    gate.require(Path(exe).name == exe and (path / exe).is_file(),
                 "Invalid executable name")
    binary = str((path / exe).resolve())
    arch = subprocess.check_output(["xcrun", "lipo", "-archs", binary], text=True, timeout=60)
    cmds = subprocess.check_output(["xcrun", "otool", "-l", binary], timeout=60)
    gate.require(arch.strip() == "arm64" and b"LC_BUILD_VERSION" in cmds
                 and b"LC_CODE_SIGNATURE" not in cmds, "Device binary target or signature mismatch")

def main():
    os.environ.update(CI="1", EXPO_OFFLINE="1", EXPO_NO_TELEMETRY="1",
                      EXPO_NO_DOTENV="1", COCOAPODS_DISABLE_STATS="true")
    prepare()
    run("pod", "install", cwd="ios")
    project, = Path("ios").glob("*.xcodeproj")
    out = Path(tempfile.mkdtemp(prefix="qudrat-device-", dir=os.environ["RUNNER_TEMP"]))
    run("xcodebuild", "-workspace", str(project.with_suffix(".xcworkspace")),
        "-scheme", project.stem, "-configuration", "Release", "-sdk", "iphoneos",
        "-destination", "generic/platform=iOS", "-derivedDataPath", str(out),
        "-jobs", "3", "CODE_SIGNING_ALLOWED=NO", "CODE_SIGNING_REQUIRED=NO",
        "CODE_SIGN_IDENTITY=", "DEVELOPMENT_TEAM=", "AD_HOC_CODE_SIGNING_ALLOWED=NO",
        "OTHER_LDFLAGS=$(inherited) -Wl,-no_adhoc_codesign", "build")
    app, = (out / "Build/Products/Release-iphoneos").glob("*.app")
    verify(app)
    print("Verified unsigned iPhone app:", APP_ID)

if __name__ == "__main__":
    main()
