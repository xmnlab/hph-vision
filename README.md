# HPH Vision

HPH Vision is organized as a TypeScript monorepo using **pnpm workspaces** and **Turborepo**. The repository contains a React Native mobile application, a shared React Native library, TypeScript core/mobile packages, a FastAPI service, and a shared Python backend library.

The Android pilot guides clinicians through offline trial lens comparisons for
each eye. The app displays the test target, records the patient's responses and
shares clinician-entered observations. See the [vision screening research](docs/plans/vision-screening-mvp.md)
for background on acuity, refraction and candidate phone-only methods.

## Repository Structure

```text
packages/
├── mobile/             React Native application (@hiperhealth/hphvision)
├── mobile-lib/         Shared React Native library (@hiperhealth/hphvision-lib)
├── hphvision-core/     Shared TypeScript core package (@hiperhealth/hphvision-core)
├── hphvision-mobile/   TypeScript mobile package (@hiperhealth/hphvision-mobile)
├── restapi/            FastAPI application
└── api-core/           Shared Python backend library
```

## Monorepo Tooling

This repository uses:

- pnpm Workspaces
- Turborepo
- TypeScript Project References
- Poetry (Python dependency management)

---

# JavaScript Setup

Install JavaScript dependencies from the repository root:

```bash
pnpm install
```

Build all workspace packages:

```bash
pnpm build
```

Run all tests:

```bash
pnpm test
```

Run lint:

```bash
pnpm lint
```

Run TypeScript type checking:

```bash
pnpm typecheck
```

Run all checks:

```bash
pnpm check
```

---

# Mobile Development

For handset testing, download `hph-vision-android.apk` from an Android test
prerelease in [GitHub Releases](https://github.com/opencarestack/hph-vision/releases).
CI publishes an APK for each successful build on `main`. The APK includes the
JavaScript bundle and uses the project's test signing key.

For the clinician-led pilot, use a trial lens set, trial frame, eye cover, and
a ruler. In **Start exam**, complete the safety questions, measure 2 m from the
patient's eye to the display, and size the on-screen reference to 50 mm. Use
the displayed target while switching trial lenses and record the responses for
each eye. Review and share the text result through Android's share sheet.
**Done** clears the encounter. The app calculates no lens powers and stores no
patient records.

To print a reusable cardboard holder, open **Device setup → Cardboard template**,
enter your phone's body dimensions and choose A4 or Letter. Open **Print or save
PDF**, use actual size, and verify the printed 50 mm square before cutting.

Run the development server:

```bash
pnpm mobile:dev
```

Run mobile lint:

```bash
pnpm mobile:lint
```

Android Studio project:

```text
packages/mobile/android
```

Do **not** open the repository root as the Android project.

If Android Studio requests the SDK location, create the untracked file:

```text
packages/mobile/android/local.properties
```

Example:

```properties
sdk.dir=/home/<user>/Android/Sdk
```

---

# Python / FastAPI

Install Python dependencies:

```bash
poetry install
```

Run the API:

```bash
pnpm api:dev
```

Equivalent command:

```bash
poetry run uvicorn hph_vision_api.main:app --app-dir packages/restapi/src --reload
```

Health endpoint:

```text
GET /health
```

---

# Python Commands

Lint:

```bash
pnpm api:lint
```

Format:

```bash
pnpm api:format
```

Tests:

```bash
pnpm api:test
```

---

# Workspace Packages

## @hiperhealth/hphvision-core

Shared TypeScript package used across workspace packages.

Location:

```text
packages/hphvision-core
```

## @hiperhealth/hphvision-mobile

TypeScript mobile package that depends on `@hiperhealth/hphvision-core`.

Location:

```text
packages/hphvision-mobile
```

## @hiperhealth/hphvision

React Native application.

Location:

```text
packages/mobile
```

## @hiperhealth/hphvision-lib

Shared React Native library.

Location:

```text
packages/mobile-lib
```

---

# Development Workflow

Install dependencies:

```bash
pnpm install
```

Run all quality checks:

```bash
pnpm check
```

Build all packages:

```bash
pnpm build
```

---

# Package Managers

JavaScript

- pnpm

Python

- Poetry

---

# CI

The repository CI validates:

- Build
- Lint
- Tests
- Type checking

using pnpm workspaces, Turborepo, Poetry, and Makim.

## License

This project is licensed under the BSD 3-Clause License. See the [LICENSE](LICENSE) file for details.
