---
name: branching
description: "Branch, version and tag naming of the plugin, aligned on the Capacitor major version (main = newest Capacitor, v<N>.x = maintenance), same conventions as the other e-is Capacitor plugins. Use before creating a branch, choosing the target of a pull request, or deciding a version number."
---

# Branches and versions

Same conventions as [e-is/capacitor-bluetooth-serial](https://github.com/e-is/capacitor-bluetooth-serial)
(the other e-is Capacitor plugin), except that `main` replaces its `develop`/`master` pair.

## Rule: plugin major = Capacitor major

| Plugin version | Capacitor | Branch | npm dist-tag |
|----------------|-----------|--------|--------------|
| `8.x.y` | 8 | `main` (today) | `cap8` (+ `latest`) |
| `9.x.y` | 9 | `main` after the Capacitor 9 upgrade; `8.x.y` then continues on `v8.x` | `cap9` (+ `latest`) |

Users read the compatibility from the version, and install with `npm install <package>@cap<N>`.
`peerDependencies["@capacitor/core"]` is always `>=N.0.0 <N+1.0.0`. Keep the README "Supported Capacitor
versions" table up to date.

## Long-lived branches

- `main`: the newest supported Capacitor major. Default branch on GitHub, target of feature pull requests.
- `v<N>.x`: maintenance of an older major, **created from `main` just before** `main` moves to Capacitor N+1
  (`git push origin main:v<N>.x`, see the `capacitor-upgrade` skill; `scripts/release.sh` refuses a major change on
  `main` without it). Only fixes and small backports; never new APIs.

## Fixes: oldest branch first, then merge forward

A fix is made on the **oldest** supported branch that needs it, released from there, then **merged forward**
(`v8.x` → `v9.x` → `main`, keeping the version of the target branch in `package.json`). `scripts/release.sh` prints
the next merge to do.

## Short-lived branches

- `feature/<slug>` (from `main`), `fix/<slug>` (from the oldest branch that needs it).
- With a GitHub issue: `feature/<number>-<slug>`, `fix/<number>-<slug>`.
- `upstream/mlkit-<version>`: bring an upstream Capawesome change (see `upstream-mlkit-sync`).
- `chore/capacitor-<N+1>`: Capacitor major upgrade (see `capacitor-upgrade`).
- `chore/opencv-<version>`: OpenCV upgrade (see `opencv-upgrade`).

Slugs: lowercase, no accents, `-` as separator, short.

## Tags

The bare version, `x.y.z` (e.g. `8.1.0`), annotated, on the branch that produced it: created by
`scripts/release.sh`, also used by the podspec (`:tag => s.version.to_s`). See the `release` skill.
