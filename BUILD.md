# Build and release guide

Yume targets Android with Expo SDK 58, React Native 0.88 and React 19.3.0. Read the [exact SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/) before changing Expo APIs or native configuration. Use Node 22.13 or newer and the committed npm lockfile.

## Project and signing

| Setting            | Source and value                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| Expo owner/project | [app.json](app.json): `@hemant.shrma.3004/yume`, project `e61e3321-7ddb-466a-b323-afe516d8d229` |
| Android identity   | `com.yume.app`, app version `1.0.0`, local version code `108`                                     |
| Version policy     | [eas.json](eas.json): local versions, `autoIncrement: false` in both profiles                   |
| Preview            | Internal installable APK, `arm64-v8a` only                                                      |
| Production         | Android App Bundle; store submission is a separate action                                       |

The [October account setup record](docs/reports/EAS_ACCOUNT_SETUP_2026_10_23.md) documents the signing key approved for the earlier EAS project. Verify the configured project's Android signing key before distributing an APK upgrade. If the key differs from the installed APK's key, export a backup before uninstalling, then restore it after installing the new build. Preserve a secure offline keystore backup and keep keys, passwords, access tokens and credentials.json out of Git.

The highest code an earlier `com.yume.app` build carried was 107 (28 September 2026), so 108 is the first that installs over any of them. Raise it by hand before each later release. Do not reset versioning or credentials merely because an account or username was recreated.

## Install and validate

```sh
npm ci
npm run typecheck
npm run lint
npm run check:cycles
npm run format:check
npm test -- --runInBand
npm run test:security
npm run test:perf
npx expo install --check
npx expo-doctor@1.21.6 # pinned as in CI: 1.21.7 crashes on start
node scripts/auditGate.js
npx expo export --platform android
```

Type checking includes unused locals/parameters. Markdown is excluded by the repository's default Prettier ignore file; format edited Markdown explicitly with an empty ignore file or Prettier's API. Historical reports and generated coverage CSV snapshots retain their own dates/results.

The audit gate rejects high/critical advisories and currently exempts none. The lockfile uses the compatible patched node-forge 1.4.3 build dependency. `overrides` pins `domutils` 4.1.2, the patched release, under `react-native-svg` (22 December 2026): only its `react-native-svg/css` entry loads it, which Yume does not import, so none of it is in the app. Before using `react-native-svg/css`, check that its `css-select` works with that version, and drop the pin once `react-native-svg` asks for a patched one. A passing gate does not mean zero lower-severity advisories. Keep Expo-compatible native versions together rather than independently installing every package's latest release. See [security boundaries](SECURITY.md) and [current verification](docs/reports/REPOSITORY_REAUDIT_2026_10_25.md).

## Native checks

On Windows, use a regular local `node_modules` directory. A junction to another checkout can cause Expo's file search to loop during Android package refactoring. Check with `Get-Item node_modules | Select-Object LinkType, Target`. If it is a junction, move the junction aside before installing from the lockfile with `npm ci`. Leave the target checkout intact.

The native check also verifies that MainActivity accepts single `text/plain` shares for Wishlist. Verify cold and warm launches on Android using the [device checklist](docs/RELEASE_DEVICE_CHECKS.md).

```sh
npx expo prebuild --platform android --no-install
npm run check:native
```

Prebuild writes the ignored Android project and can change the package.json `android` script to `expo run:android`; retain the repository's intended development script. `check:native` checks the generated launcher aliases, enabled MainActivity, shortcuts, deep-link scheme, backup/storage policy and local icon-module autolinking. It also checks theme-specific splash styles/images, direct resource references for release shrinking, and launch-theme selection before Expo installs the splash. It does not compile Kotlin/Java or install the app. Launcher/splash changes require a new native APK; see the [startup corrections](docs/reports/STARTUP_FIXES_2026_10_25.md).

[app.config.js](app.config.js) blocks Internet permission when `EAS_BUILD_PROFILE` is set; local development retains Metro connectivity. Set the matching profile when inspecting release configuration, and inspect permissions on the actual APK/AAB after native changes. Automatic Android backup and unused broad storage/photo permissions are disabled. Git and EAS independently exclude `.env*`, credentials.json, private/signing files and local attachments; ignore rules cannot remove already tracked secrets.

Keep the WorkManager/Room R8 rules in app.json. They retain constructors used reflectively by the widget library and fixed the previously observed release-only startup crash. A future release crash needs its actual logcat evidence before changing those rules. The [SDK upgrade record](docs/reports/SDK_58_UPGRADE_2026_10_21.md) contains earlier compatibility decisions.

## Build artifacts

```sh
npx eas-cli whoami
npx eas-cli project:info
npx eas-cli build --platform android --profile preview
# For an approved store candidate:
npx eas-cli build --platform android --profile production
```

Use the [configured EAS project](https://expo.dev/accounts/hemant.shrma.3004/projects/yume). Download/install only after the EAS build succeeds. Preview is limited to compatible ARM64 phones; it is not a universal APK. Local native builds additionally require the Android SDK and JDK required by the generated Gradle project.

## GitHub CI and EAS

[CI](.github/workflows/ci.yml) runs static, regression, security, Expo and Android export/prebuild checks. The large-ledger performance fixture is report-only because shared-runner timings vary. [EAS Build](.github/workflows/eas-build.yml) queues a preview build after a successful main-branch push and checks out the commit that CI validated. It does not submit to the Play Store; a successful queueing workflow does not mean the remote APK build has finished.

The repository's `EXPO_TOKEN` secret must authorize the configured project. Local EAS login does not update that secret. The workflow checks project access before submitting a build. Use its `verify_only: true` manual input for an access check without queueing a build. The [23 October setup record](docs/reports/EAS_ACCOUNT_SETUP_2026_10_23.md) retains its then-unverified token status; the later [workflow at 71f80c9](https://github.com/hemuush/yume/actions/runs/40149655675) successfully checked access and queued its build.

Actions are pinned to commits and workflows use read-only repository permissions. Review staged files and exclude personal backups, signing files and tokens before pushing. Never put secrets into client-visible `EXPO_PUBLIC_*` configuration.

## GitHub APK build

[APK Build](.github/workflows/apk-build.yml) builds the preview APK on GitHub's runners, beside EAS, with no Expo account or token. It runs after CI passes on main, or from Actions > APK Build > Run workflow. It applies the preview profile's settings (arm64-v8a, no Internet permission). Download the APK from the run's Artifacts, kept for 30 days.

Without signing secrets the APK is signed with Android's public debug key and named `yume-test-<commit>`. It is for testing only: it cannot be installed over an app signed with another key.

To sign it with the release key, download the keystore from EAS with `npx eas-cli credentials` (Android > preview > credentials.json > Download). This writes credentials.json and the keystore file, both of which must stay out of Git. Then add these under the repository's Settings > Secrets and variables > Actions:

| Secret                      | Value                                   |
| --------------------------- | --------------------------------------- |
| `ANDROID_KEYSTORE_BASE64`   | The keystore file, encoded as base64    |
| `ANDROID_KEYSTORE_PASSWORD` | `keystorePassword` from credentials.json |
| `ANDROID_KEY_ALIAS`         | `keyAlias` from credentials.json         |
| `ANDROID_KEY_PASSWORD`      | `keyPassword` from credentials.json      |

## Android acceptance

Use [release device checks](docs/RELEASE_DEVICE_CHECKS.md) with copied data and record the artifact, device and OS. Check cold start/upgrade, authentication/capture, Add and sheets with the keyboard, back gestures, 200% text/TalkBack, realistic scrolling/motion, widgets/launcher changes, notification delivery, print/share and restore/revoked-folder failures. A JavaScript bundle, native-config check or earlier APK does not establish acceptance for a newer revision. Leave unperformed checks open.
