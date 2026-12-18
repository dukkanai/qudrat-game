#!/usr/bin/env bash
# Run only in a clean, disposable runner after the source gate.
set -euo pipefail
export CI=1 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1
platform=${1:?choose android or ios}
out=$(mktemp -d "${RUNNER_TEMP:?}/solo.XXXXXXXX")
python3 -B ci/prepare.py "$platform"

case "$platform" in
  android)
    export JAVA_HOME="${JAVA_HOME_17_X64:?}"
    export PATH="$JAVA_HOME/bin:$PATH"
    java -version
    (cd android && bash gradlew --no-daemon --max-workers=2 :app:assembleRelease)
    apk=android/app/build/outputs/apk/release/app-release-unsigned.apk
    test -f "$apk"
    python3 -B ci/check_package.py android "$apk"
    cp "$apk" "$out/solo-unsigned.apk"
    sha256sum "$out/solo-unsigned.apk"
    ;;
  ios)
    export COCOAPODS_DISABLE_STATS=true
    xcodebuild -version
    test "$(xcodebuild -version | awk '/^Xcode / {print int($2)}')" -ge 26
    pod --version
    (cd ios && pod install)
    projects=(ios/*.xcodeproj)
    test "${#projects[@]}" -eq 1
    scheme=$(basename "${projects[0]}" .xcodeproj)
    xcodebuild -workspace "ios/$scheme.xcworkspace" -scheme "$scheme" \
      -configuration Release -sdk iphonesimulator \
      -destination 'generic/platform=iOS Simulator' \
      -derivedDataPath "$out/derived" -jobs 3 \
      CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY= \
      DEVELOPMENT_TEAM= AD_HOC_CODE_SIGNING_ALLOWED=NO \
      "OTHER_LDFLAGS=\$(inherited) -Wl,-no_adhoc_codesign" build
    apps=("$out"/derived/Build/Products/Release-iphonesimulator/*.app)
    test "${#apps[@]}" -eq 1
    python3 -B ci/check_package.py ios "${apps[0]}"
    # Archive only the inspected app tree, never the workspace or DerivedData.
    COPYFILE_DISABLE=1 /usr/bin/tar -czf "$out/simulator.tar.gz" \
      -C "$(dirname "${apps[0]}")" "$(basename "${apps[0]}")"
    shasum -a 256 "$out/simulator.tar.gz" ios/Podfile.lock
    ;;
  *) exit 2 ;;
esac
