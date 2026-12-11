---
name: release
description: "Release the plugin: version bump (major = Capacitor), CHANGELOG, tag v<version>, npm publication of @sumaris-net/capacitor-document-scanner. Use when asked to release or publish the plugin."
---

# Release

Always ask the user before tagging, pushing or publishing.

1. On the release branch (`main` or `capacitor-<N>`, see `branching`), up to date, clean working tree.
2. Definition of done (`common.md`) fully green: `npm run lint`, `npm run build`, `npm test`,
   `cd android && ./gradlew clean build test` (JDK 21), and on an emulator `./gradlew connectedAndroidTest`.
3. Version (semver, major = Capacitor major): `npm version <x.y.z> --no-git-tag-version`.
4. `CHANGELOG.md`: move "Unreleased" to `## <x.y.z> (<YYYY-MM-DD>)`; mention upstream ML Kit sync and OpenCV
   version changes explicitly.
5. Check the package content: `npm pack --dry-run` must list `dist/`, `android/src/main/`, `android/build.gradle`,
   `wasm/opencv.js`, `LICENSE`, `NOTICE`, `README.md` — and nothing from `test/` or `example-app/`.
6. Commit `chore(release): <x.y.z>`, tag `v<x.y.z>`, push branch and tag (after the user's OK).
7. Publish (after the user's OK): `npm publish --access public` (scope `@sumaris-net`, same npm account as
   `@sumaris-net/ngx-components`).
8. In the SUMARiS app: bump the dependency, `npx cap sync android`, check `opencvVersion` is still aligned.
