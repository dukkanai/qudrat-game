"""Offline checks for tracked source, unsigned APK and iOS simulator app."""
import sys
import hashlib

import json
import os
from pathlib import Path, PurePosixPath
import plistlib
import re
import shutil
import stat
import subprocess
import xml.etree.ElementTree as ET
import zipfile

APP = "local.qudrat.solo"
SECRET = re.compile(
    rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|"
    rb"(?:gh[pousr]_|github_pat_|npm_|sk-(?:proj-)?|sk_live_|rk_live_)[a-zA-Z0-9_-]{20,}|"
    rb"AKIA[A-Z0-9]{16}|AIza[\w-]{35}|"
    rb"(?i:(?:api[_-]?key|client[_-]?secret|_authToken|password|access_token)"
    rb"[\"']?\s*[:=]\s*[\"']?[a-zA-Z0-9_+/.-]{12,})"
)
FORBIDDEN = re.compile(
    r"(^|/)(?:\.env[^/]*|\.git|\.ssh|\.aws|id_(?:rsa|ed25519)|"
    r"credentials(?:\.json)?|secrets?(?:\.json)?|google-services\.json|"
    r"GoogleService-Info\.plist|_CodeSignature)(/|$)|"
    r"\.(key|pem|p8|p12|pfx|mobileprovision|keystore|jks|kdbx|ipa|aab|apk|zip|"
    r"map|sqlite3?|db|m4a|mp3|wav|bak|log)$|^META-INF/[^/]+\.(rsa|dsa|ec|sf)$", re.I
)
INTERNAL = re.compile(
    r"(^|/)(?:\.github|\.codex|\.npmrc|__tests__|node_modules|curriculum|formats|FORMAT_MATRIX\.csv|SOURCE_MATRIX\.csv|coaching\.json|reviewed\.json|legacySkills\.json|lessons\.json|bank\.json|"
    r"package-lock\.json|scripts\.json|[^/]+\.test\.[jt]sx?)(/|$)", re.I
)


def require(ok, reason):
    if not ok:
        raise SystemExit(reason)


def check_name(name, packaged=True):
    path = PurePosixPath(name)
    require(not path.is_absolute() and ".." not in path.parts and "\\" not in name
            and not FORBIDDEN.search(name), "ملف محظور أو مسار غير صالح")
    require(not packaged or not INTERNAL.search(name), "ملف تطوير داخل الحزمة")


def scan(stream):
    tail = b""
    while block := stream.read(1024 * 1024):
        data = tail + block
        require(not SECRET.search(data), "مؤشر سر محتمل، حُجب المحتوى")
        tail = data[-512:]


def local_file(path):
    require(not path.is_symlink() and path.is_file(), "ملف غير عادي")
    with path.open("rb") as stream:
        scan(stream)


EFFECTS = {
    "correct": "54189a2cc761c5dcbe5a069eafa206679986aa9ca3e90514c9f6f352e656e74e",
    "loss": "0c04273f73035fcd613191607a51b89b77d50511284067e01301c764de540e73",
    "win": "db48b3326c37f00664896adb67ef6665272d6a214c6dd0f59cd758ac05f5706f",
    "wrong": "7d1b5a7695f118a52ba3e5d3a4b92f98bbe4fe046ed1e4eb7a22c91f0787f8cc",
}
BLOCKED = {"INTERNET", "VIBRATE", "RECORD_AUDIO", "READ_EXTERNAL_STORAGE",
           "WRITE_EXTERNAL_STORAGE", "SYSTEM_ALERT_WINDOW", "MODIFY_AUDIO_SETTINGS",
           "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_MICROPHONE", "FOREGROUND_SERVICE_MEDIA_PLAYBACK",
           "POST_NOTIFICATIONS", "ACCESS_NETWORK_STATE", "WAKE_LOCK"}


def expected_effects(platform):
    prefix = {"source": "audio/effects/", "ios": "assets/audio/effects/",
              "android": "res/raw/audio_effects_"}[platform]
    return {prefix + name + ".wav": digest for name, digest in EFFECTS.items()}


def check_stream(name, stream, remaining, packaged=True):
    if name in remaining:
        data = stream.read(24001)
        require(len(data) <= 24000 and hashlib.sha256(data).hexdigest() == remaining[name],
                "مؤثر صوتي غير مطابق")
        del remaining[name]
    else:
        check_name(name, packaged)
        scan(stream)


def check_files(root, names, platform):
    remaining = expected_effects(platform)
    count = 0
    for name in names:
        if name not in remaining:
            check_name(name, packaged=platform != "source")
        item = root / name
        require(not item.is_symlink(), "رابط في التطبيق")
        if platform != "source" and item.is_dir():
            continue
        require(item.is_file(), "ملف غير عادي")
        with item.open("rb") as stream:
            check_stream(name, stream, remaining, platform != "source")
        count += 1
    require(not remaining, "مؤثرات صوتية ناقصة")
    return count


def check_ios_files(path):
    return check_files(path, (p.relative_to(path).as_posix() for p in path.rglob("*")), "ios")


def source():
    tracked = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
    check_files(Path("."), filter(None, tracked), "source")
    config = json.loads(Path("app.json").read_text())["expo"]
    android = config["android"]
    require(android["package"] == config["ios"]["bundleIdentifier"] == APP
            and android["allowBackup"] is False and config["updates"]["enabled"] is False,
            "إعدادات التطبيق غير متوقعة")
    require({"android.permission." + p for p in BLOCKED} <= set(android["blockedPermissions"])
            and not android.get("permissions"), "حظر الأذونات غير مكتمل")
    require(config["plugins"] == [["expo-audio", {
        "microphonePermission": False, "recordAudioAndroid": False,
        "enableBackgroundRecording": False, "enableBackgroundPlayback": False}]]
        and all(value is False for value in config["plugins"][0][1].values()),
        "إعدادات الصوت غير مطابقة")
    lock = json.loads(Path("package-lock.json").read_text())["packages"]
    for name, entry in lock.items():
        if name:
            require(re.fullmatch(r"https://registry\.npmjs\.org/[\w./@+-]+\.tgz", entry["resolved"])
                    and re.fullmatch(r"sha512-[A-Za-z0-9+/]{86}==", entry["integrity"]),
                    "مصدر اعتماد أو بصمة غير متوقعة")
    print("tracked", len(tracked) - 1, "npm", len(lock) - 1)


def manifest(data):
    ns = "{http://schemas.android.com/apk/res/android}"
    root = ET.fromstring(data)
    app = root.find("application")
    require(root.get("package") == APP and app is not None
            and app.get(ns + "allowBackup") == "false"
            and app.get(ns + "debuggable", "false") == "false"
            and app.get(ns + "usesCleartextTraffic", "false") == "false",
            "إعداد حماية أندرويد غير مطابق")
    permissions = {child.get(ns + "name") for child in root
                   if child.tag.startswith("uses-permission")}
    allowed = {APP + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"}
    require(permissions <= allowed, "إذن أندرويد غير متوقع")
    print("permissions", sorted(permissions))


def android(path):
    with zipfile.ZipFile(path) as apk:
        names = apk.namelist()
        require(len(names) == len(set(names)) and "assets/index.android.bundle" in names
                and "classes.dex" in names and "AndroidManifest.xml" in names,
                "محتويات حزمة أندرويد غير مطابقة")
        # APK v2/v3 signing blocks end immediately before the ZIP central directory.
        with path.open("rb") as raw:
            raw.seek(apk.start_dir - 16)
            require(raw.read(16) != b"APK Sig Block 42", "كتلة توقيع أندرويد")
        remaining = expected_effects("android")
        for entry in apk.infolist():
            require(not stat.S_ISLNK(entry.external_attr >> 16), "رابط في الحزمة")
            with apk.open(entry) as stream:
                check_stream(entry.filename, stream, remaining)
        require(not remaining, "مؤثرات صوتية ناقصة")
    analyzer = shutil.which("apkanalyzer") or str(
        Path(os.environ["ANDROID_HOME"]) / "cmdline-tools/latest/bin/apkanalyzer")
    manifest(subprocess.check_output([analyzer, "manifest", "print", str(path.resolve())],
                                     timeout=90))
    print("APK files", len(names))


def ios(path):
    require(path.suffix == ".app" and not path.is_symlink(), "مسار المحاكي غير صالح")
    files = check_ios_files(path)
    plist = plistlib.loads((path / "Info.plist").read_bytes())
    require(plist["CFBundleIdentifier"] == APP and plist["DTPlatformName"] == "iphonesimulator"
            and not any("UsageDescription" in key for key in plist)
            and not plist.get("UIBackgroundModes")
            and not plist.get("NSAppTransportSecurity", {}).get("NSAllowsArbitraryLoads")
            and (path / "main.jsbundle").is_file(), "إعداد المحاكي أو الأذونات غير مطابق")
    exe = plist["CFBundleExecutable"]
    require(Path(exe).name == exe and (path / exe).is_file(), "اسم التطبيق غير صالح")
    commands = subprocess.check_output(
        ["xcrun", "otool", "-arch", "all", "-l", str((path / exe).resolve())], timeout=60)
    require(b"LC_BUILD_VERSION" in commands and b"LC_CODE_SIGNATURE" not in commands,
            "الملف التنفيذي للمحاكي غير مطابق أو موقّع")
    print("iOS files", files)


if __name__ == "__main__":
    if sys.argv[1:] == ["source"]:
        source()
    elif len(sys.argv) == 3 and sys.argv[1] in ("android", "ios"):
        {"android": android, "ios": ios}[sys.argv[1]](Path(sys.argv[2]))
    else:
        sys.exit("source | android PATH.apk | ios PATH.app")
