# Phone-only refraction study

The Android prototype explores whether a clinician and patient can bracket
the far point of each eye with a phone and without entering lens powers.
The patient responds to a rotating E. The phone measures the viewing distance
and calculates a research range after a farther test fails and a nearer one
passes. The camera study requires a supported handset running Android 7 or
later. The earlier fixed-distance chart remains an acuity check.

## Methods reviewed

- **Front-camera far point.** Luo et al. demonstrated estimation without an
  attachment for myopia. Su et al. used an iris-size distance measurement and
  rescaled the target to a constant visual angle. Their study calibrated the
  camera on an iPhone X. Spherical-equivalent agreement was approximately
  mean difference +0.10 D with a 95% half-width of 0.89 D. This implementation
  uses a different camera and scoring procedure and needs its own validation.
  [Luo et al.](https://doi.org/10.3791/67506) · [Su et al.](https://doi.org/10.3389/fbioe.2025.1678800)
- **Rear-camera photorefraction.** The camera observes light reflected from the
  retina through the pupil. On a specific LG handset, Chun et al. classified
  pediatric photos into seven refractive-error ranges against cycloplegic
  refraction, including plus-power ranges. Reproducing the signal and checking
  agreement on a supported handset would be a separate experiment.
  [Chun et al.](https://doi.org/10.2196/16225)
- **Clinical reference.** An autorefractor analyzes light returned from the eye.
  A pupil response test checks reaction to light. Air-puff tonometry measures
  eye pressure.
  [Autorefractors](https://www.ncbi.nlm.nih.gov/books/NBK580520/) · [National Eye Institute](https://www.nei.nih.gov/eye-health-information/healthy-vision/finding-eye-doctor/get-dilated-eye-exam)

## Prototype measurement

1. Test one eye at a time without optical correction, starting at 60 cm.
   Move to 49, 40, 33, and 27 cm as needed. Hold the camera straight toward
   the eye and wait for a stable estimate within 10% of the target distance.
   At 60 cm, this allows 54 to 66 cm. Each subsequent distance must be closer
   than the previous failed measurement. At the same focal length and image
   resolution, the iris spans about 1.5 times as many pixels at 60 cm as it
   does at 90 cm. Each handset still needs distance and tracking checks.
2. The native module resolves front-camera focal length and maps face landmarks
   to the sensor. The estimate uses a population-average horizontal iris
   diameter, so individual anatomy and camera metadata can bias the distance.
   Frames are processed locally. The app transmits only numerical readings
   between Android and JavaScript and retains no camera frames.
3. At each distance, use the starting estimate to size seven independently
   oriented E targets to a nominal height of five arcminutes. Screen
   density comes from Android display metadata. The camera pauses, and the
   target size and distance estimate stay fixed through all seven answers.
   The participant should keep roughly the same position. Movement after
   the starting measurement adds uncertainty. At least five correct
   answers make a position pass.
4. Convert the nearer passed and farther failed distances in meters to negative
   reciprocal powers. The displayed bracket uses outward quarter-diopter
   rounding to describe the tested distances. It is a geometric bracket with
   unknown clinical uncertainty. There is no numeric result without both sides
   of the bracket. The app leaves positive sphere, cylinder and axis
   unmeasured. A pass at the first distance is inconclusive. Far points
   beyond the starting measurement, including some milder myopia, cannot
   be bracketed by this sequence. The nominal 60 cm target corresponds to
   about −1.67 D in the ideal reciprocal-distance model.

The Android build fetches the pinned [MediaPipe Face Landmarker V1 task](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)
from Google and verifies its SHA-256 before packaging. Camera frames are used
only for landmarks and distance. [Google Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker)
· [Depth from iris](https://research.google/blog/mediapipe-iris-real-time-iris-tracking-depth-estimation/)

The APK includes the [MediaPipe attribution and Apache 2.0 license](../../packages/mobile/android/app/src/main/assets/licenses/MediaPipe.txt).
The study draws the rotating E in code and uses no downloaded chart imagery.

### Voice timing

A positioning announcement samples the current distance once and plays it
in full. Updates during playback are available to the next announcement.
When the app asks a question, it finishes speaking before listening. An
answer from an earlier question is discarded when the study has advanced
to another question or distance. The recognizer can end a listening attempt early when it detects
silence. The app gives another prompt if the same question is still active.

## Before clinical use

On one handset, establish how well camera distance follows a measured
reference with the open eye and the other covered. Verify rendered target
height against a physical measurement at each supported distance. Repeat
the trial across distances and phone positions. With a clinical partner,
prespecify and measure test–retest agreement and the inconclusive rate, then
compare both eyes with clinician-measured refraction in the intended
population. Use data from that comparison to set the supported device and
measurement range. A prescription cannot be derived from the pilot output.
