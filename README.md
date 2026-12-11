# Digital DJ v07 Alpha 2 — Phase 4.2 Transition Recommendation

Run on macOS (stop previous server first):

```bash
cd ~/Desktop/DigitalDJController_v07_Alpha2 && python3 -m http.server 8007
```

Open http://localhost:8007/?v=07a2. Load both decks and click Guided · preview. Select A → B or B → A; Recalculate plan updates the snapshot. Track analysis opens the Phase 4.1 preview. All performance controls, waveform rendering, audio engine and mapping are retained.

The new pure `coach-recommendation.js` module proposes a beat-aligned crossfade, not automatic mixing. It uses the outgoing deck's current effective tempo (excluding temporary bend), estimated or edited beat grids, source durations and relative RMS energy. The incoming tempo must fit ±16%. It searches the next 45 wall-clock seconds after a preparation margin and the first 60 source seconds (at most the first half) of the incoming track. It tries 16, 8, then 4 beats, favors audible, relatively restrained windows, and reserves two beats at the outgoing end. A playing outgoing deck requires at least eight seconds of preparation time; if paused, prepare before playback. These are heuristic choices, not musical phrase identification. Plan times are source positions; transition duration is wall-clock time. No audio controls change. Recalculate after changing transport/grid/tempo or missing a planned time. No plan is provided for missing analysis, invalid grid, silence, out-of-range tempo, active scratch/loop/cue preview, incoming playback, or inadequate overlap. The plan is deliberately limited to a single beginner crossfade workflow; no key, downbeat, vocal, or phrase analysis and no reliable assessment of musical compatibility. Low periodicity is flagged when available. Real-time guidance and feedback are future phases.

Validation: `node test-coach-recommendation.js` checks deterministic output, grid alignment, duration bounds, both directions, changed tempo, preparation margin, 16-to-8-beat fallback and unavailable states. Chromium direct-source tests loaded both included beat fixtures, produced 100.01 BPM target, −9.11% incoming tempo, 16 beats/9.60 s; verified both directions, read-only plan, analysis navigation, incoming-playing rejection, playback toggles and four viewports, with no page errors. Browser module/worker HTTP loading, AudioWorklet, real-music musical suitability and human usability are not verified. Preview is a temporary developer interface, not final Guided Mode.

DJ workflow reference: https://manual.mixxx.org/2.5/en/chapters/djing_with_mixxx.html (beatmatching, correct grids and monitoring).

## Previous Alpha 1 notes (historical)

# Digital DJ v07 Alpha 1 — Phase 4.1 Track Analysis Enhancement

## Current release

Run from Desktop: `cd ~/Desktop/DigitalDJController_v07_Alpha1 && python3 -m http.server 8007` and open `http://localhost:8007/?v=07a1`. Stop the old server first. Performance mode retains the R12 layout, keyboard bindings, audio engine, and waveform controls. The only visible change in Performance mode is the enabled Guided preview entry.

Load tracks as usual, then click **Guided · preview**. This opens a temporary, read-only analysis drawer; close it to continue performing. This is not the final Guided Mode interface. The drawer reports current beatgrid estimates, duration, track RMS/peak dBFS, relative smoothed energy, and significant sustained energy rises/falls. The chart is relative to each track's 95th-percentile smoothed energy and clips the displayed range to 36 dB; effectively silent tracks are shown at the bottom. Analysis uses 0.25-second RMS frames (bounded frame count), about two seconds of smoothing, and compares adjacent four-second windows for changes of at least 6 dB. These are heuristics, not calibrated loudness, semantic song-structure labels, downbeats, harmonic keys, or recommendations. The original BPM and grid algorithm is unchanged. Files remain local. The existing waveform Worker now also returns energy metadata; fallback runs on the main thread if necessary.

The `test-tracks/EnergyTest_32s.wav` fixture is an original synthetic signal with a 20 dB rise at 12 seconds and fall at 24 seconds; it has no intended rhythmic beatgrid. Use low volume. Existing 100/110 BPM synthetic beat fixtures remain.

Validation: Node syntax checks, synthetic rise/fall, silence and anti-phase stereo RMS, worker-handler messages and seven transferable buffers. Chromium direct-source tests decoded the fixtures, showed both correct energy-change times, updated analysis after replacing a track, displayed the 100.01 and 110.03 BPM estimates for both beat fixtures, played/paused both decks by keyboard, cycled all five views, switched waveform mode, and fit four standard viewports without page overflow or runtime errors. The environment blocks localhost navigation, so browser testing used the analysis fallback and injected sources. Actual module-worker HTTP loading, sustained analysis performance on real songs, acoustic quality and AudioWorklet remain unverified. No automated mixing or transition recommendations are implemented. The preview's right drawer is temporary; final guidance UI will be designed separately to preserve controller geometry.

## Historical v06 release notes (not current run instructions)

# Digital DJ Controller v06 — Phase 3.4 Integration (R8)

Integrated the approved Phase 3.3 R3 interface and key mapping with the Phase 2 v05 Web Audio engine. The original engine, analysis, worker, and transport worklet files are unchanged. Keep v05 and the standalone interaction prototype as backups.

## Run on macOS

Extract the ZIP, put `DigitalDJController_v06_R8` on your Desktop, and run in Terminal:

```sh
cd ~/Desktop/DigitalDJController_v06_R8 && python3 -m http.server 8007
```

If another server is running, stop it with Control+C first. Open http://localhost:8007/?v=R8 in Chrome. Confirm the tab title is Digital DJ · v06 R8. Use the server, not a direct file:// URL: modules, Worker and AudioWorklet need a suitable origin. Start with low master volume. Load an audio track in each deck. `test-tracks/` contains two original 16-second synthetic beat signals (100 and 110 BPM) for functional tests, not polished music. You can also use your previous test tracks. Audio files are decoded locally, not uploaded to a service. The `samples/` directory contains the original v05 test samples.

## Default mappings (same as Phase 3.3 R3)

| Control | A | B |
| --- | --- | --- |
| Cue | A | J |
| Play/Pause | Z | M |
| Jog position nudge | S / D | K / L |
| Channel fader up / down | F / V | G / B |
| Low EQ decrease / increase | Q / W | O / P |
| Pads 1–4 | 1–4 | 7–0 |

Crossfader: Left / Right arrow. All other previously available custom mappings remain. Use Keyboard mapping to edit or restore defaults. File-origin saved mappings may not transfer to localhost; import a JSON mapping export if desired. Changing the server port also changes the storage origin.

## Implemented integration

Track decoding, overview waveform peaks, time-aligned two-/four-second zoomed waveforms, estimated beatgrid, manual grid editing, one-shot sync, real clock and peak meters, transport, cue and hot cue, loop, jog bend and seek, mixer, sampler, FX, master/cue/split/separate routing, and key mappings. Scratch and Key Lock use the original v05 AudioWorklet; when unavailable, normal playback remains available and the UI reports the limitation. The rotation marker is based on track time (180 degrees per source second, a chosen visual scale), not a physical turntable RPM standard. Reset session reloads the controller and clears track state, not stored mapping configuration.

## Test record and limitations

JavaScript syntax validated. Chromium integration tested by injecting the actual project scripts with imports resolved inline because browser navigation to localhost was blocked in the test environment. Web Audio decoding and playback, generated beat estimates (~100.01 and 110.03 BPM), one-shot sync, real analyser output, loop, cue hold, hot cue, EQ gain, simultaneous channel fader gain changes, crossfader position, FX sends, PFL/cue-only routing, and sample decoding/triggering were exercised. No page errors observed in these tests. This is not a full HTTP/module/Worker/AudioWorklet integration test; the analysis main-thread fallback was used. Actual acoustic output, Key Lock and Scratch in the integrated browser, storage across reloads on localhost, hardware-specific split/separate output, long tracks, and sustained performance require local verification. Real-world BPM/beatgrid accuracy and other Phase 5 evaluation remain pending. Waveform and phase displays are approximations using estimated grids, not ground-truth beat alignment. No new DJ coach feature in this release.

## R2 — Layout and usability refinement

- Fit workspace to the available CSS viewport rather than fixed desktop dimensions. Checked at 1200×740, 1440×768, 1280×800, 1512×820, 1440×900 and 1627×923. Narrower than 1050 px or shorter than 740 px uses scrollable fallback; no guarantee for every custom label combination. Shorter windows reduce the jog diameter, knobs and fader travel; maximize the browser for larger controls.
- Transport keys enlarged; all keyboard badges increased in contrast/readability. Existing mappings unchanged. Duplicate FX, grid and monitoring links removed from bottom toolbar; corresponding deck, mixer and audio settings buttons retained.
- Beat alignment: switch 4 s / 2 s, shared NOW reference and stronger estimated beatgrid lines. When both decks are playing, base BPM difference is checked first, then the nearest signed beat phase of B relative to A. Hints show the actual B nudge binding, with Shift for finer correction. A green aligned state means estimated offset within 12 ms, not a guarantee of audible alignment; no downbeat/phrase detection is claimed.
- Track overview: complete track timeline with clickable seek, numbered hot cue positions, temporary cue triangle, and loop shading.
- Outer jog: lower pointer bend sensitivity, faster release decay, Shift fine bend (mouse ±1.2%, keyboard ±1%) and fine seek. Ordinary keyboard pitch bend remains ±4%. Scratch behavior unchanged.
- R2 tested with real synthetic WAV files, grid estimate, sync, signed phase changes after nudge, zoom and cue marker display. Regression exercised loop, temporary cue, hot cue, keyboard EQ and dual faders, PFL, FX and sampler. No page errors observed in these tests. HTTP/module/AudioWorklet and acoustic output remain unverified in this test environment.

## R3 changes
Removed permanent utility/status rows; Sampler is in the header, reset in Audio settings. 8/4/2 second alignment view; real time scale unchanged. Default S/D and K/L now directly nudge source position by 10 ms of playback time (Shift: 2 ms); hold repeats after 300 ms at 125 ms intervals. Existing binding IDs retain their key assignments but now perform position nudges. Optional separate pitch bend actions are unbound. During playback direct seeks may cause short audio discontinuities; listening verification is required. Mouse scratch and pitch bend unchanged. Audio engine unchanged. Small windows can scroll rather than clip controls.

## R4 layout correction
Removed automatic empty margin above channel faders. Fader and meter stretch together to use remaining channel height. Jog diameter expands to its allocated grid row; pad group fills available lower-deck width without increasing row height. Audio engine, controller logic, keyboard mappings and waveform behavior unchanged.


### R5 layout correction
Bounded pad group with even spacing, transport and tempo grouped around pads. Channel travel capped at 164 px; larger viewports prioritize rotary controls rather than longer faders. Mixer width 340 px at desktop widths. No JS/audio changes from R4. Four viewport layout checks performed with injected local project scripts (normal local navigation blocked).

### R6 mixer spacing
Redistributes leftover channel height among the five rotary rows, preserving the R5 control dimensions and deck layout. Adds clearance above the crossfader cap. Layout checked in Chromium at 1627x923, 1440x900, 1512x820 and 1200x740 using injected project scripts. Audio/controller JS unchanged; no new audio regression run.


## R7
Separated transport, pads and tempo with responsive group gaps (24/20/14 px). No audio or interaction changes. Run `python3 -m http.server 8007` from this folder, then open http://localhost:8007/; tab title Digital DJ · v06 R7. Layout measured using Chromium with module sources loaded directly (localhost access blocked in test environment).

## R8 — Deck geometry
The pad group remains horizontally centered, with two equal flexible side columns. Each transport button center and the tempo rail axis are centered between its adjacent pad-group edge and outer deck edge (within 0.5 CSS px across four tested viewport sizes). Transport button diameter is bounded by side space and existing responsive limits. Pad size and spacing remain bounded. Mixer and all JS/audio files are unchanged. Added an inline favicon. Use port 8007 with the new URL query ?v=R8; stop the previous server first. Chromium layout checks used direct module loading, not a full HTTP/audio regression test.


## R9 — Mixer spacing refinement
Run from Desktop: `cd ~/Desktop/DigitalDJController_v06_R9 && python3 -m http.server 8007` then visit `http://localhost:8007/?v=R9`.
Master clearance, FX/PFL spacing and crossfader title clearance improved. Channel knob sizes adapt to available height: 60/56/52/46 px at tested 1627x923/1440x900/1512x820/1200x740. Fader travel and deck layout unchanged. All JS files unchanged. Chromium injected-module render tests, no runtime errors; no audio regression test in this revision. No custom favicon included.


## R11 — View selection and deck clearance
Default 12 s; cycle 12 → 16 → 8 → 4 → 2 → 12 s. Versioned controller script URL prevents reuse of the earlier cached script. Additional deck-core bottom padding reduced by 3 CSS px at each height breakpoint. No changes to audio processing, waveform analysis, keyboard mapping or mixer. Run `cd ~/Desktop/DigitalDJController_v06_R11 && python3 -m http.server 8007`, then open `http://localhost:8007/?v=R11`.

## v06 R12 — Waveform refinement

Run `python3 -m http.server 8007` in this directory, then open `http://localhost:8007/?v=R12`. The page title and module cache-busting query identify R12. All R11 controller geometry and keyboard bindings are retained.

- Beat Alignment defaults to 12 seconds; the existing cycle is 12 → 16 → 8 → 4 → 2 → 12 seconds.
- Click **Deck colors / 3-band** in the alignment header to switch the detail waveform. Deck colors displays peak amplitude; 3-band displays approximate band content (coral: low, green: mid, blue: high), retaining the original deck-specific beat markers. The full-track overview remains deck-colored.
- `waveform-analysis.js` calculates peak envelopes from decoded PCM at nominal 2.5 ms intervals, limited to 480,000 bins per track. Three approximate band envelopes use 180 Hz and 2.5 kHz filter boundaries. These are display estimates, not live EQ output or an FFT spectrum. `waveform-worker.js` calculates them off the main thread when available; synchronous analysis is a fallback. The audio engine and beat-detection algorithm are unchanged.
- The detail view uses a high-DPI canvas with a density limited by CSS width and source envelope resolution; the existing SVG beat/cue/loop overlays remain. The frame loop targets roughly 60 Hz and skips unchanged frames. This changes display smoothness, not playback speed. No additional vertical UI rows.
- Validation: JavaScript syntax checks; band dominance for synthesized 60 Hz / 1 kHz / 8 kHz tones; worker message and transferable-buffer test in Node; Chromium direct-source rendering, both test tracks decoded, two display modes and all five time views exercised, two decks played, approximately 61 canvas updates/second per deck over a one-second measurement in mono mode, zero page errors. No viewport overflow at 1627×923, 1440×900, 1512×820, 1200×740. Environment blocks localhost, so browser testing used direct source injection and waveform-analysis fallback. Real HTTP worker loading, long-session performance on real music, and AudioWorklet listening tests remain to be verified locally.

## v07 Alpha 3 — Phase 4.3 Real-time Guidance

Run `python3 -m http.server 8007` from this project folder and open `http://localhost:8007/?v=07a3`. Load two tracks, select **Guided · preview**, choose the transition direction, and click **Start live guidance** after the plan appears. The plan is recalculated at the moment guidance starts. Exit guidance at any time; exiting does not change the audio or control values.

- `coach-guidance.js` implements a read-only state machine driven by current audio-engine positions, playback state, grid, track load version, tempo, level and crossfader values. It guides preparation, tempo matching, incoming cue position, outgoing playback, timed incoming entry, estimated beat alignment, crossfade trajectory and pausing the outgoing deck. The countdown uses source position and playback rate; it is not an independent wall-clock timer. Already-satisfied preparation steps can be skipped.
- The initial tolerances are experimental: tempo difference ≤0.15 BPM, incoming cue error ≤45 ms (source time), entry tolerance up to half a beat or 300 ms, alignment ≤35 ms before starting the fade. Large phase drift during fade produces a correction prompt. These values are not validated musical quality thresholds. Crossfader target is a control-position trajectory, not a linear loudness curve.
- Missed/early entry, changed tracks or beatgrids, changed outgoing tempo, active loop/scratch/cue preview, invalid levels/monitoring, and certain playback interruptions invalidate the plan. Replan is manual; no controls are changed automatically. Completion indicates observed transport/control state, not acoustic quality. The formal feedback/assessment module and finished Guided UI are deferred to 4.4/4.5.
- The temporary live preview strip is present only in an active session. It adds vertical space and may require scrolling; Performance mode retains the Alpha 2 layout. Final Guided layout is deferred to Phase 4.5. Audio engine, recommendation, waveform analysis, and existing control mappings are unchanged.
- Tests: `node test-coach-guidance.js` and `node test-coach-recommendation.js`; Chromium injected-source test with the actual 100/110 BPM synthetic WAVs, real Web Audio playback, control setters and keyboard playback events, live countdown, timed entry, fade and completion, exit, and four original Performance viewports; no observed page errors. Browser HTTP/Worker/AudioWorklet loading, real-track recommendation quality and audible transition quality remain unverified. The automated fade test uses scripted control inputs; the production guidance module itself never applies them.

## v07 Alpha 4 — Phase 4.4 Interactive Feedback

Run `python3 -m http.server 8007` from this folder and open `http://localhost:8007/?v=07a4`. Start live guidance as before. The temporary guidance strip adds a correction line. At completion or invalidation, **Practice feedback** opens a report; the most recent report can also be opened from the recommendation drawer after exiting guidance (until starting a new session or refreshing). Exit does not change audio controls. Reports are session-local, not persisted.

- `coach-feedback.js` observes the same snapshot as the guidance engine, with no audio/control writes. Crossfader trajectory deviation beyond ±15 percentage points and estimated phase deviation beyond ±60 ms produce supplemental corrections after roughly 0.35 seconds of continuous sampled deviation. The existing alignment instruction still responds immediately. Gaps above 250 ms are excluded from assessment. The report records the observed incoming playback timing (not exact button timing), fraction of sampled fade time within the phase tolerance, fraction of sampled target time within the crossfader tolerance, and targeted practice advice. Insufficient data is explicitly reported; interrupted and exited sessions are distinct from completed transitions. The thresholds are provisional teaching parameters, not acoustic-quality standards. Phase and trajectory percentages are not combined into a score.
- Recovery suggestions are advisory. They do not automatically seek, pause, restore controls or replan. The production Performance layout, Audio Engine, recommendation algorithm, guidance state machine and mappings are unchanged. The live preview strip and report drawer remain temporary pending Phase 4.5.
- Validation: `node test-coach-feedback.js`, `node test-coach-guidance.js`, `node test-coach-recommendation.js`; Chromium direct-source test with both synthetic WAVs decoded, complete guided crossfade using scripted control inputs and real playback clock, completed report, exit, report reopening and four Performance viewport checks. No observed page errors. Browser-native HTTP/Worker/AudioWorklet loading and actual musical quality remain unverified; feedback on intentional mistakes was tested in the isolated module, not a human listening trial.

## v07 Alpha 5 — Phase 4.5.1 Spotlight integration

Run `python3 -m http.server 8007` from the project folder and open `http://localhost:8007/?v=07a5`. Load two tracks (the two BeatTest WAVs are included), click **Guided**, choose direction, then **Start guided practice**. Keep the outgoing deck paused until the coach asks you to play it. Follow the green highlighted controls and local card. Use **Exit guided mode** at any time; playback and control values are preserved. The practice feedback report is also available from the Guided plan drawer after exiting (until a new session or refresh).

- Only the existing beat-aligned crossfade curriculum is included. No additional techniques, no automatic mixing, and no changes to the audio engine, recommendation algorithm, guidance state machine or feedback thresholds. No permanent additional row or resizing of the Performance controls.
- `coach-spotlight.js` and `coach-spotlight.css` provide a fixed non-blocking SVG mask, contextual card, control highlights and target markers, including a dynamic crossfader target in either direction. The mask permits pointer input; the card itself occupies its own region. Keyboard mappings remain in effect, and instructional play/jog key labels use the active mapping. The placement algorithm prefers positions near the active control and penalizes overlap with the visible target rectangles. Very small or scrolled viewports can be crowded; desktop layout is the supported target. Other controls remain operable where they are not covered by the card. At completion or interruption, the card offers a new plan, feedback and exit.
- Preparation instructions now highlight the specific outstanding prerequisite (crossfader, channel level, master volume or monitor setting). Tempo, incoming position, playback, entry timing, phase correction, fade and finish each get contextual guidance. Satisfied steps can be skipped. Practice feedback is observational; no acoustic quality score. Timing windows and tolerances are still provisional.
- Validation: Node syntax checks and the three existing independent coach unit tests passed. Chromium direct-source test decoded both supplied WAV files, exercised real crossfader mouse input, scripted precise tempo/cue and crossfade values, real keyboard play events and Web Audio clock, complete guided transition and report, and exit with unchanged workspace geometry. Tempo card non-overlap and viewport bounds checked at 1627×923, 1440×900, 1512×820, 1200×740. No observed page errors. Real HTTP module/Worker/AudioWorklet loading and human beginner usability on actual music remain unverified. This is the first integrated UI, not final acceptance.

## v07 Alpha 6 — Phase 4.5.2 / 4.5.4 Beginner guidance and workflow validation

**First practice:** run `python3 -m http.server 8007` here and open `http://localhost:8007/?v=07a6`. Load `test-tracks/Practice_100BPM.wav` on Deck A and `test-tracks/Practice_110BPM.wav` on Deck B. These original synthetic 36-second practice files repeat the existing 12-second beat-test sections (whole beat counts at both tempos). They are not commercial music or evidence of musical transition quality. Leave both tracks paused, click Guided, select A → B, and click Start guided practice. Follow the contextual cards without referring to a separate DJ tutorial. Begin at a comfortable listening volume. Headphones are optional for this visual practice; without independent/split cue monitoring, the incoming track cannot be heard in the master while the crossfader is isolated to the outgoing deck. Exit guided mode at any time without automatically changing controls or playback.

- Curriculum remains one beat-aligned crossfade. The plan drawer presents the start action before the optional detailed plan. Local cards give explicit slider directions, Shift fine-drag instructions, cue offset and correction direction, mapped nudge keys, and crossfader direction. The placement layer retains a valid prior position when numeric content changes. Performance layout, audio engine, waveforms and keyboard mapping are unchanged.
- Planner prefers at least six wall-clock seconds of lead time (eight for an already-playing outgoing deck), falling back to a shorter window when necessary and warning the learner. The first practice tracks permit 16-beat fades. An armed SYNC is rejected before planning or invalidates a running plan, so manual timing cannot be silently overridden by an earlier sync request. The guidance engine allows up to 0.75 s of post-window grace if the tracks remain playing; no automatic control writes. All timing thresholds are still provisional.
- Validation: all JS syntax checks and three Node unit tests passed, including new lead-time, armed-sync and end-grace regression cases. Chromium direct-source integration using the 36-second practice WAVs completed A → B at 1512×820 and B → A at 1200×740. Automated browser mouse and keyboard events (no direct control setter calls) exercised crossfader isolation, tempo click/fine drag, deliberately imprecise overview click followed by nudge keys, play countdown, deliberately late entry followed by manual phase correction, mouse drag along the computed target, pause of outgoing deck and report. Checked card bounds/non-overlap at observed stages in both runs; tempo additionally at 1627×923 and 1440×900. No observed page errors. Browser navigation to localhost was attempted but blocked by administrator policy; native HTTP module/Worker/AudioWorklet behavior is not validated. No human beginner test or commercial-track listening trial has yet been conducted. Phase 4.5.5 user acceptance remains open.

## v07 Alpha 7 — Action-driven guided practice

Based on Alpha 6 user testing: the original planned crossfade deadline could expire while the learner was still figuring out beat alignment. This release separates the entry target, alignment practice, readiness, and actual fade schedule. No changes to the audio engine, Performance layout, or supported mixing techniques.

- Both decks remain paused while preparing and reading the new beatmatching briefing; acknowledge the briefing with **I'm ready**. If the outgoing deck is already playing during setup, guidance asks the user to pause it.
- Missing an entry beat schedules another countdown when there is sufficient music left. Entry timing remains an observed feedback metric, not a hard pass/fail deadline.
- Align Beats no longer uses the old outgoingEnd deadline. Keep the outgoing deck audible, correct the incoming beat position manually, and reach the estimated ±35 ms alignment tolerance. If the crossfader moves prematurely, guidance asks the user to return it instead of terminating.
- **Beats aligned** confirms successful alignment. **Ready to blend** starts a fresh 16-, 8-, or 4-beat fade based on actual remaining time of both tracks (bounded by the original recommended beat count). The old plan's end is not used for the fade clock. If alignment drifts before readiness, guidance returns to alignment.
- A late fade can still finish while enough music remains. If one track runs out of usable time, guided recovery asks the user to pause the tracks, restore the crossfader, reposition the outgoing track, and choose Try again. No audio controls are changed automatically. Invalid track/grid/transport changes may still require a new plan. Timing recommendations remain heuristic; no phrase or harmonic analysis is claimed.

Verification: `node test-coach-guidance.js`, `node test-coach-feedback.js`, `node test-coach-recommendation.js` passed. Chromium direct-source browser test loaded the included 36 s practice tracks, performed mouse setup and keyboard entry, waited until after the previous planned end (16.20 s), confirmed Align Beats persisted at outgoing position 16.61 s, manually nudged to alignment with keyboard events, clicked Ready to blend, and completed a fresh 16-beat fade (18.17–27.77 s) and pause using real Web Audio playback timing. No page errors observed in that run. Browser direct navigation to localhost was blocked by the environment; browser smoke/integration tests used inlined module sources and did not verify native Worker/AudioWorklet loading or actual audio quality. Reverse direction and track-end guided recovery verified in independent state-machine tests, not an end-to-end browser run. Local manual usability validation remains necessary.

Run from the unzipped Alpha7 folder: `python3 -m http.server 8007`, then open `http://localhost:8007/?v=07a7`.

## v07 Alpha 8 — Live demonstration + continuous practice

**First run:** `python3 -m http.server 8007` from this directory, then open `http://localhost:8007/?v=07a8`. Choose **Guided → Watch demo first**. This explicitly replaces the contents of both decks with the included 144-second synthetic practice tracks, resets the mix settings, and preserves the master volume. The demonstration uses actual audio playback and controls (not video). It shows preparation, BPM matching, incoming start point, entry, phase correction, crossfade, and finish. Pause/resume, replay the current step, skip to practice, or exit via the header. At completion select **Start practice** to reset the same tracks and mixer for a manual A → B exercise. Alternatively choose **Load practice tracks** or load your own tracks and choose **Start practice directly** (supports either direction). The demonstration is A → B with bundled practice audio only.

- Practice is action-driven: no independent briefing or readiness button, a brief automatic countdown after phase alignment, and a new fade window calculated from remaining track time. The alignment stage has no fixed deadline. Scratch pauses normal playback while held; the coach waits for release and reevaluates position rather than interrupting the plan. Other disruptive transport changes can still require guided recovery or a new plan. Directional jog-ring arrows, a live phase meter, and a common ±35 ms estimated-grid tolerance for the alignment step and top status make the goal explicit. Fade-phase feedback retains a separate ±60 ms correction threshold to avoid excessive interruptions during a blend. These are teaching tolerances, not measured audio quality. The bundled tracks are extended repeats of the original synthetic material, not commercial songs. Performance geometry and audio engine are unchanged. Demo alone performs automatic control changes; practice does not.
- Validation: syntax checks and three independent Node regression tests passed. Chromium direct-source integration decoded both bundled WAVs, exercised demo pause/replay, ran all seven live demo stages, and entered practice with reset controls. A separate A → B manual-practice browser test used actual mouse and keyboard events, including an outer-ring jog gesture and phase nudges, automatic countdown, manual crossfade, outgoing pause and completion. No page errors were observed in these runs. Scratch hold/release and reverse-direction guidance were tested in the independent state machine, not in a native AudioWorklet browser session. Local HTTP browser navigation was blocked by the environment; the browser test used bundled JS sources and supplied the actual WAV bytes via a test fetch shim. Native module/Worker/AudioWorklet loading, real music listening quality, and human usability are not verified. The final minor demo copy and monitoring reset changes were syntax-checked after the browser run. No new mixing techniques are introduced.

## v07 Alpha 9 — user-selected demonstration music

Supersedes the bundled-learning-music instructions from Alpha 8. Load an audio file into each deck and wait for analysis. Guided → **Watch demo first · A → B** uses the current two recordings without fetching or replacing them; it resets their playback positions, tempo and mix settings, retaining master volume. The demo planner reserves extra audio for the correction explanation and requires each recording to be at least 45 seconds long, compatible BPM and usable analysis. At completion or on Skip to practice, the same recordings are reset and used for manual practice. Start practice directly uses the loaded pair and selected direction. The synthetic WAVs in test-tracks are developer fixtures only, no longer selected by any Guided UI entry. No commercial recordings are distributed.

Validated: all three existing Node test suites, demo planner unit tests (missing/short/incompatible, positive/negative/zero tempo correction, safe duration margins and input immutability), Chromium inline-source integration with user-named WAV uploads (missing tracks disabled; upward tempo explanation; same loaded filenames before demo and after skip-to-practice; no runtime errors). The full seven-step run with commercial songs and native HTTP modules/AudioWorklet has not been tested for this release.


## Alpha 10 — practice cue target
During the guided cue step only, clicking within 10 CSS pixels of the highlighted overview marker seeks to the exact recommended cue. Other overview clicks and Performance mode retain ordinary seeking. Step 4 explicitly distinguishes starting the outgoing deck from starting the incoming deck. Demo and audio engine are unchanged.
