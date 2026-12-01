# HPH Vision

HPH Vision is organized as a TypeScript monorepo using **pnpm workspaces** and **Turborepo**. The repository contains a React Native mobile application, a shared React Native library, TypeScript core/mobile packages, a FastAPI service, and a shared Python backend library.

The Android pilot measures which letter sizes each eye can read and lets
clinicians repeat the same test with a known trial correction. The exam works
offline and shares observations for clinician review.
See the [vision screening research](docs/plans/vision-screening-mvp.md) for the
earlier prototype and refraction research.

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

For Android handset testing, open [GitHub Releases](https://github.com/opencarestack/hph-vision/releases)
and download the APK from an **Android test build** prerelease. CI publishes
an APK for each successful build on `main`. The APK includes the JavaScript
bundle and uses the project's test signing key.

The home screen footer shows the installed build's version and short commit
ID. The calendar version uses the commit's UTC date and time as
`YYYYMMDDHHmm`, for example `202612011425`. The APK filename and prerelease
title show the same version and commit ID, which distinguishes builds from
the same minute. Android uses the CI run number to order APK updates.

To test a pull request, open **Checks → Android test APK → Build and verify
APK**. The Actions summary identifies the build and links to its signed APK
ZIP. Sign in to download it, then extract and install the APK.

**Start phone-only study** opens the experimental Android far-point workflow.
The front camera measures eye-to-phone distance while the patient identifies
rotating targets. See the [study design and validation plan](docs/plans/phone-myopia-study.md)
for the measurement limits and the positive-power research path.

For solo use, complete the safety questions and choose **Enable camera and
voice** before removing your glasses. The first target aims for 60 cm and
can start between 54 and 66 cm. The study finishes each distance
announcement before using a newer camera reading. Once it sets the starting
distance, the camera pauses and the letter keeps the same size for that set
of questions. Keep the phone at about the same distance. The app opens the
microphone after each question and a short pause. Say **start**, **right**, **down**, **left**, **up**,
**cannot tell**, or **skip eye** as appropriate. At the end it reads the
results and waits for **done**. Voice input uses the installed on-device
English (US) recognizer on Android 12 or later. A local English
text-to-speech voice provides spoken guidance. Touch controls are available
if microphone permission or either speech service is unavailable.

In **Start exam**, complete the safety questions, measure 2 m from the eye to
the display, and adjust the on-screen bar to 50 mm with a ruler. Choose the
correction worn for the first chart. Ask the patient to read each letter aloud
and record correct or incorrect. The chart uses five distinct letters at each
size and reports the smallest tested size with at least three correct answers.
Test the two eyes separately.

Use **Check a trial lens** to record the lens in the trial frame and repeat the
chart with a fresh letter sequence. The optional **Red–green check** records
which side looks sharper with the last tested correction when the letters are
readable at the required size. That comparison does not recommend a lens
change. This is a prototype chart with nominal logMAR sizes. Compare the
handset results with a calibrated clinical chart before field use.

**Share result** opens the Android share sheet with the current encounter.
**Done** clears it. See the [letter assets and license](packages/mobile/src/features/trial-lens-exam/optotypes/README.md).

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
