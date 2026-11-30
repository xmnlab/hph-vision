# Mobile vision screening MVP

Build an **assisted, offline distance visual acuity pilot for adults** in the
existing React Native app. An assistant uses one Android phone to show a
Tumbling E at a measured 2 m and records the direction the participant reports.
Test each eye separately with the participant's usual distance correction, if
worn, and record whether it was worn. The pilot answers how well each eye
resolved the symbols under those conditions. An eye care professional can use
refraction to investigate whether glasses could help and what lens power is
appropriate. [National Eye Institute](https://www.nei.nih.gov/eye-health-information/eye-conditions-and-diseases/refractive-errors)

The longer-term refraction goal includes **myopia** (nearsightedness),
**hyperopia** (farsightedness, also called hypermetropia), and **astigmatism**.
Reduced acuity can have several causes, and good distance acuity can coexist
with a refractive error. The pilot's results should describe the measurement
and its conditions. Guidance about changing glasses belongs with a professional
eye exam. [National Eye Institute](https://www.nei.nih.gov/eye-health-information/eye-conditions-and-diseases/refractive-errors)

## Repository review

Reviewed upstream main at
[`5bda778`](https://github.com/opencarestack/hph-vision/commit/5bda7784a61ed60a8e630fc8e8519727172a8a3e).

| Area                  | In the repository                                                                                                                                                                                                                                                                                  | What the first pilot needs                                                                                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App and safety        | The React Native app has onboarding, consent and triage. Its normal route leads through device dimensions and visor assembly before acuity.                                                                                                                                                        | Reuse the shell and triage. Route eligible participants to a measured-distance setup.                                                                                      |
| Acuity                | The app tests the right eye only. It rotates a fixed `fontSize: 132` text E while the trial's logMAR label changes. The library already has geometry and per-eye flow primitives. Its standalone scorer returns the smallest correctly guessed size, even after one correct response at that size. | Render a physically sized symbol at every level. Reuse the trial machinery with a defined multi-response scoring and stopping rule, then capture each eye separately.      |
| Calibration           | The app edits phone body dimensions and carries forward screen dimensions from a generic profile.                                                                                                                                                                                                  | Measure the display's physical scale at the active settings and establish a separate eye-to-screen distance. Both determine the angle the symbol subtends.                 |
| Cardboard and PDF     | The library generates A4 and Letter geometry with 50 mm scale marks. The app sets a 220 mm near distance. Its share stub returns a `memory://` PDF URI.                                                                                                                                            | Use a stable phone position at 2 m. A cardboard stand can be tested as an optional way to hold the phone. The near-eye visor remains useful for attachment research.       |
| Refraction and camera | The comparison screen displays sphere, cylinder and axis deltas as text. The scorer adds selected deltas and puts fixed ranges into a confidence interval field. The camera integration reports unavailable.                                                                                       | Take the refraction route and lens-power fields out of the pilot flow, including reporting. Give each proposed optics or camera method its own validation.                 |
| Results and backend   | The result screen builds a report using hard-coded distance, tilt and lighting inputs. The app already keeps the working session in memory.                                                                                                                                                        | Use recorded setup and completion checks. Build an on-device result screen and keep the pilot session in memory. A FastAPI service and file export can be evaluated later. |

### Source files

[Triage route](../../packages/mobile/src/features/triage/TriageScreen.tsx),
[Acuity screen](../../packages/mobile/src/features/acuity-test/AcuityTestScreen.tsx),
[acuity renderer](../../packages/mobile-lib/src/acuity/rendering.ts),
[acuity scoring](../../packages/mobile-lib/src/acuity/scoring.ts),
[calibration screen](../../packages/mobile/src/features/device-calibration/DeviceCalibrationScreen.tsx),
[template screen](../../packages/mobile/src/features/template-generation/TemplateGenerationScreen.tsx),
[file preview](../../packages/mobile/src/integrations/filesystem/reportFiles.ts),
[refraction screen](../../packages/mobile/src/features/refraction-test/RefractionTestScreen.tsx),
[refraction scoring](../../packages/mobile-lib/src/refraction/scoring.ts),
[camera stub](../../packages/mobile/src/integrations/camera/index.ts),
[results screen](../../packages/mobile/src/features/results/ResultsScreen.tsx).

## Why start with distance acuity

- **There is a tested mobile workflow to learn from.** Peek Acuity was studied
  using an assistant, a smartphone at 2 m, and monocular testing with habitual
  correction if worn. Its mean clinic difference from a 4 m ETDRS chart was
  0.07 logMAR. A systematic review found a wide range of agreement across
  digital tools. HPH Vision needs its own comparison using the exact app,
  device and workflow it intends to release.
  [Peek Acuity study](https://jamanetwork.com/journals/jamaophthalmology/fullarticle/2296911)
  · [Systematic review](https://pmc.ncbi.nlm.nih.gov/articles/PMC8225487/)
- **A close visor changes the test.** The current 220 mm design places the
  display at a near viewing distance and makes optotypes physically smaller.
  A 20/20 E subtends five arcminutes, about 2.91 mm high at 2 m and 0.32 mm
  high at 220 mm. Both the eye's focusing effort and the display's ability to
  draw the strokes matter. A ruler used to check template printing addresses
  a different measurement from on-screen calibration.
  [Optotype geometry](https://www.ncbi.nlm.nih.gov/books/NBK564307/)
  · [React Native PixelRatio](https://reactnative.dev/docs/pixelratio)
- **Refraction needs a measurable optical signal.** NETRA used an optical
  attachment and had participants align patterns on a phone. A study of that
  system found an average shift toward myopia of about 1.25 D without
  cycloplegia, illustrating why the eye's focusing response matters.
  Smartphone photoscreeners also exist. Published GoCheck Kids studies
  evaluated a device-specific photorefraction workflow for pediatric amblyopia
  risk, a distinct use case with its own reference exam and performance
  requirements.
  [NETRA study](https://pubmed.ncbi.nlm.nih.gov/35452206/)
  · [GoCheck Kids study](https://pubmed.ncbi.nlm.nih.gov/30197499/)

## First implementation cycle

Target one physical Android phone, one assisted workflow, and a build we can
exercise in airplane mode. Keep the existing React Native app and
`packages/mobile-lib` as the starting points.

For logMAR value `L`, set the full symbol angle to `5 × 10^L` arcminutes.
Convert the angle to radians and calculate the target height as
`2 × distanceMm × tan(angleRadians / 2)`. Use the measured display scale to
convert that target to layout units. Check the physical rendering at the
smallest supported size before deciding the pilot's test range.

| Order | Deliverable                                                       | Done when                                                                                                                                                                                                                                                                                                                         |
| ----- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Run the existing app on the pilot handset                         | A contributor can install and launch a documented build. Record the handset, OS and display settings.                                                                                                                                                                                                                             |
| 2     | Route an internal pilot from consent and triage to distance setup | A blocking triage outcome ends the test. A cleared session reaches setup directly. Returning or restarting follows the same checks.                                                                                                                                                                                               |
| 3     | Add measured setup                                                | An assistant matches an on-screen reference to a physical ruler, measures 2 m from the tested eye position to the display, and confirms stable positioning and usable lighting. Missing setup blocks the test. A change to test geometry requires recalibration.                                                                  |
| 4     | Render a calibrated Tumbling E                                    | Four directions use the same 5 × 5 geometry. The size calculation converts logMAR and viewing distance to millimeters, then to calibrated display units. Check that every supported size fits and its strokes remain resolved in physical pixels.                                                                                 |
| 5     | Complete a per-eye test with a versioned protocol                 | Right and left eye each get distinct trials. The assistant records direction or “cannot tell” while the other eye is covered without pressure. Define practice, randomization, repeated trials at a size, scoring and stopping before generating a result. A single lucky response cannot establish the threshold.                |
| 6     | Show a plain-language on-device result                            | Show each eye's experimental acuity estimate when the setup and responses support it, plus viewing distance and correction status. Show “could not measure” for invalid or incomplete attempts. Include professional follow-up guidance for vision concerns and keep the refraction prototype outside the pilot route and output. |
| 7     | Run an engineering and usability check                            | Verify symbol size with a physical reference. Exercise both eyes, triage stop, invalid setup, interruption and restart in airplane mode. Record the handset, build, pass/fail, completion time and setup problems.                                                                                                                |

This cycle yields an internal engineering and usability pilot. Before public
screening, freeze the protocol and supported device configuration, have an eye
care professional review the instructions and follow-up wording, and compare
per-eye results and repeat measurements with a calibrated clinical acuity
chart. Prespecify acceptable agreement and the handling of unmeasurable sessions
before collecting comparison data. If a future release issues screening
referrals, validate its referral threshold and report sensitivity, specificity
and the unmeasurable rate in the intended population.
[Repository validation plan](../clinical-validation.md)
· [WHO screening handbook](https://www.who.int/publications-detail-redirect/9789240082458)

### Related work

[acuity UI #30](https://github.com/opencarestack/hph-vision/issues/30),
[scoring #19](https://github.com/opencarestack/hph-vision/issues/19),
[results #36](https://github.com/opencarestack/hph-vision/issues/36),
[engineering tests #44](https://github.com/opencarestack/hph-vision/issues/44).
[Adaptive testing #68](https://github.com/opencarestack/hph-vision/issues/68)
can build on a measured baseline.

## Cardboard attachment and camera follow-up

- **Cardboard:** Reuse the existing
  [template spec](../template-spec.md) and its print-scale check. For a
  distance pilot stand, use one phone size, verify the printed 50 mm mark, and
  test device retention and upright positioning on a table. For the existing
  near-eye visor, complete real PDF export, verify fit and measure the assembled
  eye-to-screen distance before using it in optical experiments.
  [PDF issue #15](https://github.com/opencarestack/hph-vision/issues/15)
  · [Template validation PR #72](https://github.com/opencarestack/hph-vision/pull/72)
- **Camera for setup:** A later experiment can test whether on-device eye/face
  detection helps with position, alignment or distance. Compare it with a
  physical measurement across the supported phone and lighting conditions.
  Keep manual setup available and discard frames after processing.
- **Refraction research:** Choose one candidate method with an optics or eye
  care partner, such as subjective alignment through a calibrated attachment
  or photorefraction with controlled capture. The cardboard can hold the
  phone and optical components in a repeatable position. Start with a bench
  comparison against known optical powers and quantify bias, repeatability
  and failure modes. Agreement with clinician-measured refraction, including
  the effect of accommodation in the target population, is a separate
  milestone before any lens-power result can reach users.
