---
name: capacitor-upgrade
description: "Move the plugin to a new Capacitor major version (e.g. 8 → 9): maintenance branch, dependencies, Gradle/AGP/SDK levels, test app, major version bump. Use when the SUMARiS app (or a user) needs the plugin on a newer Capacitor."
---

# Capacitor major upgrade (N → N+1)

Do it only when the consuming app moves too: the plugin major version follows Capacitor (`branching` skill).

1. **Maintenance branch**: from an up-to-date `main`, create and push `v<N>.x`
   (`git push origin main:v<N>.x`). It keeps the `<N>.x.y` line alive (npm dist-tag `cap<N>`).
2. Branch `chore/capacitor-<N+1>` from `main`.
3. Read the official guide `https://capacitorjs.com/docs/updating/<N+1>-0` and the **plugin** guide
   `https://capacitorjs.com/docs/updating/plugins/<N+1>-0` (Gradle, AGP, Java, `compileSdk`/`minSdk`, removed APIs).
   Compare with a freshly generated plugin: `npm init @capacitor/plugin@latest /tmp/ref-plugin` and diff its
   `android/build.gradle`, `android/gradle/wrapper/gradle-wrapper.properties`, `package.json`, `rollup.config.mjs`,
   `tsconfig.json` with ours. Also look at how Capawesome upgraded `@capacitor-mlkit/document-scanner`
   (`upstream-mlkit-sync` skill): its first `<N+1>.0.0` release shows the needed Android changes.
4. Update:
   - `package.json`: `@capacitor/android|core` devDependencies `^<N+1>.0.0`, peer `>=<N+1>.0.0 <<N+2>.0.0`,
     version `<N+1>.0.0`;
   - `android/build.gradle`: AGP `classpath`, default `compileSdk`/`minSdk`/`targetSdk`, Java version,
     androidx defaults (take the values of the generated reference plugin);
   - `android/gradle/wrapper/gradle-wrapper.properties`;
   - iOS: `Package.swift` (`capacitor-swift-pm` `from: "<N+1>.0.0"`, `platforms: [.iOS(...)]`) and the podspec
     `ios.deployment_target` (take the values of the generated reference plugin), then `npm run typecheck:ios`;
   - `example-app/package.json` (`^<N+1>.0.0`), then regenerate its platform: `rm -rf example-app/android`,
     `npm install`, `npx cap add android`, re-apply `appId`/`appName`, `opencvVersion` in `variables.gradle`,
     camera permission (compare with git history of `example-app/android`).
5. Run the full definition of done (`common.md`): build, lint, `npm test`, `./gradlew clean build test`,
   `connectedAndroidTest`, `npm run typecheck:ios` (+ `verify:ios` on macOS), test app APK on an emulator, ML Kit path
   on a real device, VisionKit path on an iPhone.
6. `CHANGELOG.md`: "BREAKING: requires Capacitor <N+1>". Pull request to `main`; release `<N+1>.0.0` (`release`).
7. Update the README "Supported Capacitor versions" table (version, dist-tag, requirements: JDK, minSdk,
   compileSdk, iOS), and the `AGENTS.md` / `common.md` / `branching` tables (current Capacitor version, branches).
