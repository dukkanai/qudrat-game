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
    "dune_high": "e98070c76b9ad84ab6e1107f42be5b52f9368b67e1b2cf1a764c9fd7e8108d18",
    "dune_land": "e0fd861f0d0e09ef4ce902c192081beeb83c2f621d749e978df5c985ee127f23",
    "dune_low": "b8c251b4227246bd93ebc4d521d525f29ff18325519945f04ef297c41bdcb028",
    "dune_sand": "e55ec534d5524bd175159aa6e28c4b747d5df1e7845c48a86ea39dd094948fb8",
    "boutique_gain": "f5580d19abab0134807bc319b33aaefbc42376067c042224a51fc1dbe27d8e95",
    "boutique_idle0": "a0fb947d9b0aab5210ba84797f6c88e309c7ba3d861bb4f1dea5dbd5edd4742b",
    "boutique_idle1": "4fa4d2f014d97084f031b3a8fce291c81c51f17cc233dd6e9f97fa4888128079",
    "boutique_idle2": "006f40d92a70b000935355a3567afcca01d3afac62712e9613ff146d3b8fcebf",
    "boutique_miss": "c13d897e6d394fadddfe8b5eae8354209677667ff65d089b19eabeaba8bd35cc",
    "boutique_move": "d3d96b88afd07d060de86058647941c0cf177e94a8bb05de1689675d72a791f9",
    "boutique_slide": "66ad0f98d5a1ed0b27ea157d0f2e69d9f84a701592b04909533533ac2480fbba",
    "boutique_special": "0f9f9635e0fc17d2160ce3e8ff768b8f8201948c2f5f3db5192a20048162c63f",
    "boutique_start": "69dfca3be95ecc580e8648090dc4384d277b990761096c73c339269b7f690e3f",
    "boutique_win": "7e5149e76fb5e4b018f0f8479f50b0048bb5192f9cabae8d7684c46f04258247",
    "kite_gain": "5f52e355e3408f26d4588ac7edafa58d68eacbcbdfdd13da8415a81334967141",
    "kite_idle0": "a56c68318b7ed62d797baad9aef9c4bbf6fc11a81e032744d825f82f4a1cc0a4",
    "kite_idle1": "6385bc8540487ae539f3358b406b7da4c5a3856bb72c77ee183536def7e8e242",
    "kite_idle2": "fa1490bf6846feee7db864c952ebc8f6ef0637807503e10eaad753e8ea65371a",
    "kite_loss": "e2117d4ed31b8649f0e606ccce99cbc917fe00d4b446d3dccc1d3cce3e9ad9d5",
    "kite_miss": "d4ccc6d5d15aedce992546f01df557f818d596bcd171b20ef368b8ae44503719",
    "kite_move": "000219a06271fe0566cb75732a7af85722d562932806d92009e0bfd1bda78ed9",
    "kite_slide": "fe388f808923f871b89b0239728463c746c89530959f09826d20dd307d509eea",
    "kite_special": "e58d6161309bd485f4fbc00832ce9834f35646437f9ff9d444bf98d6b9d2d270",
    "kite_start": "1250947ee8e5d78529bfbc8660d935e9e6214670417152b49a6344d7052017ba",
    "kite_win": "b710b4b8b8726cbc228311f27c0ebb1036a9f70aef61c41bb134e160201b0872",
    "main_gain": "29b245f7135820a4be48a18446380aa56d06c4921522e962e7f33a61106a578e",
    "main_idle0": "0705bd28ed86d770cc114558d833d2feb64ccf67228c0d37c7aeb74abfc51688",
    "main_idle1": "3b69b3564b10907fa6a539c6de57bae40973ee17fdd034cb0db0ce26a9022ef3",
    "main_idle2": "41d17393dee56e89e2b1581cb4d4ec241750637fa449b293161d2e11363f5d45",
    "main_loss": "6bcd1d7aa1c3f10be777b67880367108ec9edce515ed33d5c6a56bf000200df9",
    "main_move": "264ced77aac1570119e49d5c47e465fbe3bf3b27adf7f488ef44e69dfd2de4d3",
    "main_special": "1c794e366cf17ad602a761cc512a98d7986ecec90a42f09878cec17c814511c4",
    "main_win": "936135819b063327d43788a6c8bd8c9a1442f723b52701a1d8a6ce0a968970ba",
    "mistakes_gain": "671e86aab82861bd0f32df84b16000d3924ecda486e873e3c2885606690e318e",
    "mistakes_idle0": "deae5bd6e2613a4253978a6916c49304cc206b0be7a524adb8641e6ff9b46ce9",
    "mistakes_idle1": "06b7ee2df313bbbf2e3d7081d0c9de972451ad7b730e135286998628facc7b6e",
    "mistakes_idle2": "7f33f5c50f32065a488934b212cfcf022d2496655bfe7e4de6f4c519409def13",
    "mistakes_loss": "7bab82160de12c4d034be014ada97146cc2b3dfe43c79b9e5a4981ca4968e533",
    "mistakes_move": "7d2cbc750239a48625922c7abff5635116e27cec87e69505b02a6895bcebfacf",
    "mistakes_special": "6d77e8dd42b9414ac566e62730da63ade71f5f7400a45e24883aebfd8ddd865e",
    "mistakes_win": "efd50adeeebeb80f0e7349cb0e3ec30373c7712ba38678b2b6f577091a9c974f",
    "skill_gain": "42fd781c54603c7af788c274ff374070f0d415eed48b405df709593cb9d588c0",
    "skill_idle0": "ac534625f119c676f556b033619d718910ef502c53afe61d0d31cfe1749011c5",
    "skill_idle1": "dbafc7ee5b9ed57d3ecbcd2377ac38e317714c379468ad55f5910ea95661f80b",
    "skill_idle2": "2e81dd27e116d261f0dc18d4182c052d04ebfd4ebec28584cf157caf1e9eb999",
    "skill_loss": "c68b729bb5f29a3db976576709a0cd349bef6d6b3bb35c9d9ac1f405921d5784",
    "skill_move": "261d4f8fe4b5d4f6c9d27be716f6aa8b2287ebf8a420e0ee1b75080847ed2488",
    "skill_special": "47a4afcdfcece4e68e173e736277ce81148b399c664abe34b1933a8ca24b5941",
    "skill_win": "94705d6d33b4b3cbdb4e8eeff74dc6e100b4e2ffa76916d5c68de265bb565cd9",
    "snake_gain": "a24b4e0ab1d919e17295eabf1408e60f9b20669baaa4f819b955d9bd51270220",
    "snake_idle0": "6704728d2d7f9099103f885b2c2a4715504a1c5b4c23eeeb3bdde91ca9a3b703",
    "snake_idle1": "3a75287fdfc682f2bb2f1faf22bd9bf73947897e8954caeed633bcacbbff9d2b",
    "snake_idle2": "07ec3fa3ff8027f2cd95aa5244dc32aac4ec136b528c3905febdb739ef39ea74",
    "snake_miss": "2f442840bc4dc71dd22ecc4c6caf155e45d5e02355ce13669ed8b8f93262fb30",
    "snake_move": "3884a426a40031432b0a9cd194fb296b73ecd90e0a3f70a525b230328114bba4",
    "snake_slide": "5b90b758a5b7d02939ec8bb51aede2fdc02b491d959a82409163448c9d8a526e",
    "snake_special": "e79af7efd8933f9b9bbd1edd9dea8015ca396066426288a7afc5e38bd96214eb",
    "snake_start": "13fa8022e64af9621b3757e58f0d239fc5217204cd896358da8e41a3b188ded3",
    "snake_win": "16dfc239f13db0060852f3d2567eb2319ac58d75bb4140201f251aaae8ecdfce",
    "tower_gain": "e62bd5d5ae8259aad9c5d36d28ffd17a8f4de7a47224214b67413f1fcd5b16ee",
    "tower_idle0": "1489ff1d20a8cae95deb4479204acb3371d32cf751344fa9ad76516555884753",
    "tower_idle1": "c2815e9252fea34c12eaf62861d0b6a2902e634351146d006bb5aeff82a8fcd6",
    "tower_idle2": "265a6e5a59be1b30be8598318292910950ca647a239b6e9001f18b0566b1b0fa",
    "tower_loss": "c44fb3a93a9d7180949283b2f5cad5b67d7a252f118bf9cc1eb2e56fd72d3b2a",
    "tower_miss": "889be75a9de8d79c397eb98275abbe82033ba5d056a2a74b7ed01c6b197bcf66",
    "tower_move": "5e5d676edea587bded4c3a8f25161798892b9ccc50399330b0be748d6a87e81f",
    "tower_slide": "a4fe584bae27f9e881acd31d237019b59204f897bf5a901a9799e55502c82def",
    "tower_special": "049ebdaf9ea03f9a2c6e873377453e2a98f6dbc7c0bfe5b9fa990af2b53d89d7",
    "tower_start": "e9174035e427f033063fa5144a25a3a3df9243da65540320d83a83c7ff03469f",
    "tower_win": "de831d8c0f09024478588b749ae778716ae91dda8c1048ac1baeae0efa573f4c",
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
