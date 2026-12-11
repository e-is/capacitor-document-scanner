---
name: release
description: "Release the plugin with scripts/release.sh: version (major = Capacitor), CHANGELOG, checks, npm publication of @sumaris-net/capacitor-document-scanner (dist-tags cap<N> and latest), git tag x.y.z, GitHub release. Use when asked to release or publish the plugin."
---

# Release

Always ask the user before tagging, pushing or publishing (public npm package, public GitHub repository).

## Before

1. On the release branch (`main`, or `v<N>.x` for an older major, see `branching`), up to date with `origin`,
   clean working tree.
2. Definition of done (`common.md`) green, including what the script cannot run: `cd android && ./gradlew clean build
   test` (JDK 21) and `connectedAndroidTest` on an emulator, `npm run typecheck:ios` (and `npm run verify:ios` on
   macOS), `npm run test:browser` (also `BROWSER=webkit`).
3. `CHANGELOG.md`: move "Unreleased" to `## <x.y.z> (<YYYY-MM-DD>)` (mention ML Kit upstream syncs and OpenCV
   changes). The version in `package.json` may also be set by hand: the script accepts it.
4. Public content check (see `common.md`, "Public repository"): no personal data in new images or docs.

## Run

```bash
scripts/release.sh <x.y.z> ["<description>"] --dry-run   # build, lint, tests, package check, npm publish --dry-run
scripts/release.sh <x.y.z> ["<description>"]             # for real (asks for confirmation; -y to skip)
```

Secrets in `.local/env.sh` (git-ignored, never committed): `NPM_TOKEN` (or `npm login`), `GITHUB_TOKEN` (GitHub
release; skipped when missing). Needs `jq` for the GitHub release.

What it does (adapted from e-is/capacitor-bluetooth-serial):

- refuses: a wrong branch for the major, a `v<N>.x` branch not yet at major N, a major change on `main` without the
  `v<previous>.x` branch, uncommitted changes, a branch behind `origin`, an existing tag or npm version;
- `npm version` (keeps `package-lock.json` in sync), `npm ci`, build, lint, tests, **package content check** (native
  code, `wasm/opencv.js`, podspec, `Package.swift`, docs; nothing from `test/` nor `example-app/`);
- `npm publish --access public --tag cap<N>` (pre-releases `x.y.z-alphaN|betaN|rcN`: tag `alpha|beta|rc`), plus the
  `latest` dist-tag when it is the highest version;
- commit `Release <x.y.z>` (only the release files, never `git commit -a`), annotated tag `x.y.z`, **atomic push**
  of the branch and the tag;
- GitHub release (generated notes, pre-release flag, `make_latest`);
- on a maintenance branch, prints the merge-forward command.

## After

- In the SUMARiS app: bump the dependency (`^<x.y.z>`), `npx cap sync`, check `opencvVersion` is still aligned
  (see the `app-integration` skill).
