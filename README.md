# 3D Heart And ECG Simulator

**How a heartbeat becomes an ECG.** A 3D heart you can turn, slow down, cut open and rewire, with the trace worked out live from the wave moving through it.

### [Open The 3D Heart And ECG Simulator](https://mannp09.github.io/3d-heart-ecg-simulator/)

![A 3D heart with the electrical wave lighting up the ventricles, beside the ECG it produces](preview.png)

Most ECG simulators play back a drawing of each rhythm. This one has no drawings. It has a heart made of about 14,000 small cubes of muscle, a wave that spreads through them, and a sum. Block a wire and the trace changes because the wave had to go another way.

For learning only. It is a simplified model, not a medical device, and not medical advice.

## What You Can Do

- **Watch one beat slowly.** At a quarter or a twentieth of real speed you can see the atria fire, the AV node wait, and the ventricles light up from the inside. Tap anywhere on the trace to take the heart to that moment.
- **Look from twelve leads.** Pick any limb or chest lead, or drag the blue arrow around the heart. Bundle branch blocks show V1 and V6 together, which is how they are read. The white arrow is the heart's electricity right now, and its shadow on the lead is the height of the trace.
- **Slice it with ultrasound.** Pick one of the 28 standard views a doctor takes from inside the esophagus or stomach. The solid heart is cut where the beam goes, and the flat picture beside it shows the same cut as gray ultrasound or in color. Point at one and the same spot is marked in the other. Turn the angle and the probe yourself. Beside them, one panel reads the view the way it is read in practice: what to look at and in what order, what to measure and where normal ends, how the finding is written in a report, and how to get the view. Press a step and the structure lights up in both pictures.
- **Break the wiring.** Tap the SA node, AV node, His bundle or either bundle branch, and slow it or block it. The name of the rhythm follows from what comes out.
- **Go through thirteen rhythms.** Normal, fast and slow sinus, first-degree block, both kinds of second-degree block (Mobitz I, also called Wenckebach, and Mobitz II), complete block, left and right bundle branch block, an early ventricular beat, atrial fibrillation, ventricular tachycardia and ventricular fibrillation.
- **Meet six small goals.** Catch the pause in the AV node, turn the trace upside down, drop a beat without blocking anything.
- **Take the quiz.** Name the rhythm, and the answer marks the evidence on the strip, measured from that strip.
- **Share it.** The address holds the rhythm, rate, wiring, lead and view, with the ultrasound view too.

## How It Works

**The shape.** Chambers are ellipsoids and vessels are tubes, blended as signed distance fields and turned into triangles with surface nets. The cutaway is the same shape minus its insides, cut on the plane through all four chambers.

**The wave.** The muscle is a grid of 2.5 mm cubes. Arrival times come from Dijkstra's algorithm over 26 neighbors: 1.1 m/s in the atria, 0.55 m/s in ventricular muscle, 1.6 m/s along the fast inner layer that stands in for the Purkinje net. The branching fibers on screen are the shortest paths from that same map.

**The wiring.** Each part has a delay and a rest time. The AV node takes longer the less it has recovered:

```
delay = shortest + tired * exp(-(time since last beat - rest) / fade)
```

That one line gives first-degree block at 66 beats a minute and Mobitz I at 80, with the same slow node. Mobitz II is a different fault: the His bundle loses single beats without warning. Which beats it loses is the one thing here that is set by hand. Backup pacemakers in the junction and the ventricles step in when nothing has reached them for long enough.

**The ECG.** Every cube has a voltage that switches on, holds, and lets go. The heart's electric arrow is the sum of each voltage times the direction that cube faces, which cancels everywhere except at the surface of the muscle. A limb lead is that arrow measured along one direction, so I + III = II at every sample. The chest leads are rebuilt from the same arrow with the [table published by Dower and others in 1980](https://pubmed.ncbi.nlm.nih.gov/6993081/), turned 18° to match how this heart sits. The T wave points up because the outside of the wall recovers first.

**Fibrillation.** There is no map to follow. Each cube fires when a neighbor does, unless it is still resting. Patchy rest times break the waves and the pieces keep each other going.

![The heart cut along its long axis, beside the same cut as an ultrasound picture with its labels](ultrasound.png)

**The ultrasound.** A second, finer heart names every chamber, vessel, valve leaflet and wall. It is worked out once as a block of about 1.2 million distances, so the graphics card can cut it at any angle and at once. The probe has a place, a turn, a bend and an angle, the way a real one does, and the flat picture is simply what that plane goes through. Edges that face the beam echo brighter. The labels are read from the cut, not typed in for each view, and the tests check that every view really passes through what its card says is there. Both hearts keep the same beat, so an irregular rhythm is irregular here too.

The views, their names, angles and contents follow the [2013 guideline on transesophageal echo by Hahn and others](https://doi.org/10.1016/j.echo.2013.07.009) from the American Society of Echocardiography and the Society of Cardiovascular Anesthesiologists. Normal values and grades come from the American Society of Echocardiography guidelines on [chamber size](https://doi.org/10.1016/j.echo.2014.10.003), [valve leaks](https://doi.org/10.1016/j.echo.2017.01.007) and [aortic stenosis](https://doi.org/10.1016/j.echo.2017.02.009), and each one links to its source on the page. The words and every picture here are this project's own.

### Against Published Ranges

| Measure | This heart, 72 a minute | Published |
|---|---|---|
| P wave | 97 ms | under 120 ms |
| PR interval | 162 ms | 120 to 200 ms |
| QRS | 91 ms | 60 to 100 ms |
| QT, corrected | 383 ms | up to about 440 ms in men, 460 in women |
| QRS axis | 8° | −30° to 90° |
| QRS, left or right bundle blocked | 127 and 128 ms | 120 ms or more |

Sources: [University of Utah ECG Learning Center](https://ecg.utah.edu/lesson/3), [MSD Manual on bundle branch block](https://www.msdmanuals.com/professional/cardiovascular-disorders/specific-cardiac-arrhythmias/bundle-branch-block-and-fascicular-block), [CV Physiology on conduction speeds](https://cvphysiology.com/arrhythmias/a003), [Durrer and others, 1970](https://doi.org/10.1161/01.CIR.41.6.899), [Ramanathan and others, 2006](https://pmc.ncbi.nlm.nih.gov/articles/PMC1458874).

### What It Leaves Out

The heart is built from simple solids, not a scan. The body around it is treated as even and endless, and the chest leads come from a general table, so they are close, not exact. Muscle conducts the same in every direction. Speeds, delays and recovery times were chosen within a few times of published values and then adjusted so the healthy heart lands in the normal ranges, and two numbers set the height of the trace in millivolts. Backup and early beats do not travel up into the atria.

The ultrasound shows shape and motion only: no blood flow, no shadows from bone or air, and no disease. Valves open and close with the squeeze, not with pressure. The probe was placed to get each cut on this heart, so its depth is not a guide for a real patient.

## Files

```
src/core/      the model: no page, no clock, no randomness that is not seeded
src/content/   rhythms, words, challenges and published ranges
src/view/      everything that draws or listens
src/main.js    connects them
```

| File | Job |
|---|---|
| [`src/core/anatomy.js`](src/core/anatomy.js) | Chambers, vessels, coronaries, the cut, and how a beat moves them |
| [`src/core/surface.js`](src/core/surface.js) | Distance fields to triangles |
| [`src/core/tissue.js`](src/core/tissue.js) | The muscle as cubes with neighbors |
| [`src/core/conduction.js`](src/core/conduction.js) | Arrival times for a wave from any start |
| [`src/core/rhythm.js`](src/core/rhythm.js) | The wiring: delays, rest times, backups |
| [`src/core/wavelets.js`](src/core/wavelets.js) | Fibrillation |
| [`src/core/strip.js`](src/core/strip.js) | The ECG, summed from the muscle |
| [`src/core/measure.js`](src/core/measure.js), [`naming.js`](src/core/naming.js), [`evidence.js`](src/core/evidence.js) | Intervals, names and the marks on a strip |
| [`src/view/heart.js`](src/view/heart.js), [`materials.js`](src/view/materials.js), [`field.js`](src/view/field.js) | The heart on stage and how it lights up |
| [`src/view/overlay.js`](src/view/overlay.js) | The leads around the heart and the electric arrow |
| [`src/core/chambers.js`](src/core/chambers.js), [`leaflets.js`](src/core/leaflets.js) | The finer heart: named chambers, vessels, walls and valves |
| [`src/core/probe.js`](src/core/probe.js), [`section.js`](src/core/section.js) | Where the probe points, and what the cut goes through |
| [`src/core/volume.js`](src/core/volume.js) | That heart as a block of distances |
| [`src/content/views.js`](src/content/views.js) | The 28 views and their words |
| [`src/view/scan.js`](src/view/scan.js), [`scanner.js`](src/view/scanner.js), [`scan-look.js`](src/view/scan-look.js) | The two linked pictures |
| [`src/view/sheet.js`](src/view/sheet.js) | The reading panel |
| [`src/view/trace.js`](src/view/trace.js) | The paper and the line |

Plain JavaScript modules and [three.js](vendor/three/LICENSE), kept in the repository. No build step, and the page asks for nothing from other sites.

## Run It

```sh
git clone https://github.com/mannp09/3d-heart-ecg-simulator.git
cd 3d-heart-ecg-simulator
npx serve .
```

Any static server works. Opening the file directly does not, because browsers block modules from `file://`.

```sh
npm test
```

The tests need Node 22 or newer and nothing else. They hold the healthy heart to the published ranges, check Einthoven's law on every rhythm, compare the ECG with a direct sum over every cube, confirm that each rhythm shows the signs its description claims, make sure every challenge can be met, and cut the heart in all 28 ultrasound views to check what each one shows.

## License

[MIT](LICENSE) © Mann Patel. three.js is under the [MIT License](vendor/three/LICENSE). The Manrope typeface is under the [SIL Open Font License](fonts/OFL.txt).
