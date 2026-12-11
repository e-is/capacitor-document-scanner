---
name: branching
description: "Branch, version and tag naming of the plugin, aligned on the Capacitor major version (main = newest Capacitor, capacitor-<N> = maintenance). Use before creating a branch, choosing the target of a merge request, or deciding a version number."
---

# Branches and versions

## Rule: plugin major = Capacitor major

| Plugin version | Capacitor | Branch |
|----------------|-----------|--------|
| `8.x.y` | 8 | `main` (today) |
| `9.x.y` | 9 | `main` after the Capacitor 9 upgrade; `8.x.y` then continues on `capacitor-8` |

Same convention as Capawesome and Capgo plugins, so users read the compatibility from the version.
`peerDependencies["@capacitor/core"]` is always `>=N.0.0 <N+1.0.0`.

## Long-lived branches

- `main`: the newest supported Capacitor major. Default branch, target of feature merge requests.
- `capacitor-<N>`: maintenance of the previous majors, **created from `main` just before** `main` moves to
  Capacitor N+1 (see the `capacitor-upgrade` skill). Only fixes and small backports; never new APIs.
  Keep at most the majors still used by a SUMARiS app release.

## Short-lived branches

- `feature/<slug>`: new feature (from `main`).
- `fix/<slug>`: bug fix, from the **oldest** branch that needs it; then cherry-pick (`git cherry-pick -x`) to the
  newer ones. A merge request per target branch; name the backport `fix/<slug>-cap<N>`.
- `upstream/mlkit-<version>`: bring an upstream Capawesome change (see `upstream-mlkit-sync`).
- `chore/capacitor-<N+1>`: Capacitor major upgrade (see `capacitor-upgrade`).
- `chore/opencv-<version>`: OpenCV upgrade (see `opencv-upgrade`).
- With a GitLab issue: `feature/<iid>-<slug>` / `fix/<iid>-<slug>`.

Slugs: lowercase, no accents, `-` as separator, short.

## Tags

`v<plugin version>` on the branch that produced it (e.g. `v8.1.0` on `main`, `v8.1.1` on `capacitor-8`).
See the `release` skill.
