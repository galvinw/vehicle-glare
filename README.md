# Mirror Lab

[Open the simulator](https://galvinw.github.io/vehicle-glare/)

Explore which parts of a following vehicle reach a driver's eye through three mirrors. Compare the reflected headlamp illuminance in lux with the estimated loss of forward contrast. Click **Reflected at eye** to inspect the contributions from each lamp and mirror.

**This is a numerical model for comparisons.** It has not been calibrated against a particular vehicle, headlamp or driver. It cannot determine whether someone will be blinded or certify that a driving setup is safe.

## View the cars in 3D

Open [3D orbit](https://galvinw.github.io/vehicle-glare/?view=orbit) or [Driver](https://galvinw.github.io/vehicle-glare/?view=driver). The camera bar also offers Top, Left, Right, Front and Rear. On smaller screens use the camera menu. WebGL 2 is required for 3D. The original overhead view and the three optical previews work without it.

- Drag to turn the camera. Pinch, scroll or use the zoom buttons. With the scene focused, use arrow keys, plus, minus and Home.
- Choose **Both cars** to frame the gap. Select a mirror to inspect the colored boundary of its field. In **Layers**, enable **See through body** to follow the gold paths through the cabin to the eye.
- In **Driver**, select any mirror to face it. **Face road** looks through the windshield. Moving the camera never adjusts the physical eye or changes the reference gaze for the contrast calculation. **Top** restores the draggable plan and slice controls.

[Open the 3D orbit view](https://galvinw.github.io/vehicle-glare/?view=orbit) to inspect the sedan’s curved roof, SUV’s rear quarter windows and pickup’s separate cab and open bed. The three procedural bodies use different spline profiles, wheel positions and front and rear trim. The glass, wheel arches and panels meet along shared body contours. The dusk highlights are a rendering effect. These shapes are design approximations based on the reference envelopes and have not been checked against factory CAD.

The models use the vehicle dimensions, eye position, mirror pivots, lamp coordinates and reflected rays in metres. The driver camera maps each ray-traced image onto a sampled flat or spherical surface. Exterior views use colored rims for identification. Body styling, dashboard, mounts, city, lighting and shadows are illustrative. Optical clipping uses the openings and solids in model.js and trace.js. The near guardrail and an intervening car may be hidden when inspecting a single vehicle.

The field boundary connects open cells of a 48 × 24 mirror grid, split by exit window and clipped to the ground or a finite display distance. It shows potential coverage, including space beyond the following car. The three mirror previews use first-hit visibility. The 3D road glow uses ground illuminance from available photometric samples. Use Top to inspect unsupported beam angles and blind spots.

## Optimize mirrors

Select **Optimize** beside **Mirrors**. Click a row to preview all three reflections, check the coverage strips and compare the result against **Current**. **Apply angles** changes only swivel and tilt. **Limit both** can also adjust simulated night dimming with your permission. **Undo** restores the previous angles and dimming settings. Run the search again after moving either the eye or the following vehicle.

- **Fewest blind spots** maximizes the number of unique visible points across three lanes at the selected map height. A tie favors better rear coverage.
- **Low glare** minimizes total reflected illuminance at the modeled eye for the current headlight positions and beam settings. It must retain at least the selected fraction of the best sampled rear score (95% by default) without increasing the overall count of blind points from the current settings. Ties favor rear coverage, then fewer blind points. A more demanding rear target can require more light at the eye. The option is unavailable if no tested combination satisfies both constraints with known photometry.
- **Limit both** seeks lower light at your eye and lower total reflected light at the mirrors. It enforces the same coverage constraints as Low glare and rejects any increase in either light reading. It scores the two percentage reductions equally. A zero starting value must remain zero. The search compares combinations of the sampled mirror positions and checks the chosen total on a finer grid before offering a result. Missing baseline measurements or an infeasible coverage target can leave this option unavailable.
- **Allow night dimming** makes the configured night setting available only to Limit both. Where it lowers reflected light, the search uses that setting. It keeps existing dimming enabled. The preview labels affected mirrors and the apply button tells you when dimming will change. Dimming also reduces image brightness. The coverage percentages measure geometry only.
- **Best rear view** maximizes sampled coverage in the center lane at three heights. A tie favors fewer blind points. Check both side strips because this goal can sacrifice adjacent-lane coverage.

The blind-spot score uses 360 equally weighted points. Five positions span each lane from −1.2 m to +1.2 m relative to its center, at 1 m longitudinal intervals from 0.5 to 24.5 m behind the vehicle center. The middle lane begins at 3.5 m. The rear score uses 330 points in the middle lane, at 4 to 25 m behind, across the same five lateral offsets at heights of 0.75, 1.10 and 1.40 m. Each point counts once if any mirror can see it through the modeled openings. These are potential fields of view. The previews separately trace the actual following vehicle. A sample percentage is neither a continuous area measurement nor a guarantee of detecting a vehicle.

The search runs locally in a worker with an in-page fallback. It starts from the current angles, the parked alignment and a grid spanning ±25° swivel and ±15° tilt. It refines promising settings to 0.1°, removes positions dominated in both coverage and light exposure and compares combinations across the three mirrors. The result is the best found among sampled positions. Small changes to headlight height, spacing or eye position can invalidate a zero reading.

## Left-seat setup

Open **Left-seat setup** to preview changes before applying them. For a parked car, center the rear window from the normal driving position. Lean toward the left window for the left mirror and toward the center of the car for the right mirror. Use a sliver of your own car at the inside edge as a starting cue. Return to the driving position to check the handoff. Always check blind spots directly before changing lanes. See [NHTSA’s visual guide](https://www.nhtsa.gov/sites/nhtsa.gov/files/blindzoneglaremirrormethod.pdf) and the [Ontario driver handbook](https://www.ontario.ca/document/official-mto-drivers-handbook/getting-ready-drive).

Drag the glass in two dimensions or use the arrows. The pivot remains fixed. The distant image scale is the local horizontal angular scale at the center relative to a tangent plane mirror at the same mount and viewpoint. Convex glass usually makes distant objects look smaller. Set the glass type to match your vehicle. The default model uses two convex side mirrors and a plane interior mirror as an example. These do not represent every vehicle.

**Match visual cue** aims the interior center ray at the center of the modeled rear opening. For a side mirror, it aims for 3% bodywork along the centerline in the leaned posture and a center ray 3° below horizontal when seated. The modeled left lean puts the eye 10 cm from the window. These are simulation choices, not prescribed real-world percentages or angles.

**Check** tests a straight pass in each adjacent lane, 3.6 m from the vehicle centerline. The target moves from 25 m behind to alongside at 0.25 m intervals. A 37 × 19 ray grid per mirror checks the vehicle solids. The strips count any detected portion. They do not measure whether a driver recognizes the vehicle. Use the slider to inspect the full-resolution images at each distance. A small boundary fragment may appear differently in the sampled strip.

**Fit both sides for coverage** starts from a centered rearview and the side tilt cues. For each side it scans −23° to +23° in 0.5° increments around the simulated zero. It ranks candidates first by positions seen in either mirror, then by overlap capped at three positions, then by coverage of the point 1 m above the passing car’s center, then by lower calculated side reflection in the original scene, then by proximity to the visual cue. It cannot guarantee continuous coverage or zero glare in other scenes. The settings are for this geometry only. Use night dimming where available to attenuate reflections without removing the rear view.

## Try these experiments

1. Start with the sedan at 10 m center-to-center spacing. Compare both beams, then enable night dimming on the rearview mirror. Dimming changes the reflected light without changing the geometry.
2. Drag the orange car into the next lane and pull alongside. Change the height of the map section. An edge or roof may still appear even when the point over the car's center is hidden.
3. Adjust the driver eye position. The mirrors stay fixed until you rotate them. Select the mirror type and adjust the curvature radius. **Mirror properties** changes the glass dimensions and reflectance.
4. Set a darker forward background under **Contrast settings**. The same reflected illuminance then reduces contrast by a larger fraction.

The arrow keys move the orange car with the road focused. Positive lateral offset is to the driver's right. The white car faces right on wide screens and up on phones. Distance measures longitudinal center-to-center spacing, with a collision clearance. Reset restores all inputs.

## Physics

Distances are in metres. The axes are right, rearward and up. The vehicle pose and light inputs describe a static scene. Numerical values come from the optical model. Screen colors and the plan-view sprites are illustrations.

### Vehicle references and assumptions

Select Sedan, SUV or Pickup independently for either vehicle. **Specs** lists the source, the assumed class averages and calculated distances. All dimensions below are in metres, rounded to the nearest millimetre for display.

| Preset and source | Length | Body width | Height | Outside span with mirrors |
|---|---:|---:|---:|---:|
| [Tesla Model 3 RWD](https://www.tesla.com/ownersmanual/model3/en_us/GUID-56562137-FC31-4110-A13C-9A9FC6657BF0.html) | 4.720 | 1.850 | 1.440 | 2.089 |
| [2025 Ford Explorer Active](https://www.fromtheroad.ford.com/content/dam/fordmediasite/us/en/library/2025/specs/2025-Ford-Explorer-Technical-Specs.pdf#page=2) | 5.047 | 2.004 | 1.768 | 2.268 |
| [2025 Ford F-150 Lightning](https://www.fromtheroad.ford.com/content/dam/fordmediasite/us/en/library/2025/specs/2025-Ford-F-150-Lightning-Technical-Specifications.pdf#page=2) (Ford preproduction estimates) | 5.911 | 2.032 | 1.994 | 2.438 |

The optical positions are historical class averages. Sedan uses passenger car averages. SUV and Pickup use the light truck averages.

- [UMTRI-2003-18, tables 3–4](https://deepblue.lib.umich.edu/bitstream/handle/2027.42/55185/UMTRI-2003-18.pdf#page=23) gives eye height (1.084 / 1.400 m), side glass center height (0.939 / 1.183 m) and forward distance from the eye to the side mirrors (0.553 / 0.595 m).
- [UMTRI-2005-25, table 11](https://deepblue.lib.umich.edu/bitstream/handle/2027.42/57449/99205.pdf?sequence=1#page=17) supplies interior mirror height (1.19 / 1.48 m) and lamp height (0.66 / 0.89 m).

The side pivot lies halfway from the body edge to the housing tip. Center spacing is the average of body width and outside span. The eye starts 0.38 m left of center and 0.23 m behind the vehicle midpoint. The interior mirror sits ahead of the midpoint by 12% of vehicle length for Sedan, 14% for SUV and 15% for Pickup. These estimates keep the stock glass inside each shaped windshield. Earlier versions used a common 22.5% mount that extended outside the cabin. This correction changes interior field of view and predicted glare. The displayed eye distances are Euclidean distances to glass centers. Lamp spacing is 75% of body width rounded to a centimetre. Cabin dimensions, apertures, trim and the side obstruction plane at 46% of body width from the center are approximations. These example profiles do not reproduce a specific trim’s glass or beam optics. Switching the primary vehicle resets eye height. Switching the following vehicle resets lamp height. The minimum separation adjusts for both bodies.

### Mirror and vehicle geometry

Choose **Convex** for outward curvature, **Wide angle** for a stronger convex preset or **Concave** for an experimental inward curve. Switching to concave keeps the current unsigned radius for comparison. The cross-section illustrates how rays parallel to the optical axis reflect. The diagram exaggerates curvature and deflection for legibility. The comparison uses the same mount, central normal, dimensions, eye, lamps and reflectance for the active glass and a tangent plane.

The physical aperture is cut into a plane or spherical cap. The side mirrors use a rounded rectangle with (2u/W)⁶ + (2v/H)⁶ ≤ 1 in local glass coordinates. The interior aperture is rectangular. The fixed 288 × 185 side and 464 × 131 center preview grids span the entire selected width and height. A dimension change moves sample points in metres without resizing the frame. Nonstandard proportions can stretch the image in the fixed preview. Use **Driver** to see the true proportions on the mounted glass.

The default side and rear apertures are 195 × 125 mm and 255 × 72 mm. Convex and wide-angle presets start at radii of 1.35 m and 0.78 m. The neutral normal bisects the directions from the glass center to a reference eye and to the target direction (16° outward for the sides, straight rearward inside, 3° down). Yaw and tilt rotate the actual normal. Changing eye position leaves the glass fixed.

For each mirror point P with unit surface normal n, let e point from P to the eye. The reflected unit direction toward the scene is

    d = 2 (e · n) n − e

The [specular reflection law](https://pbr-book.org/3ed-2018/Reflection_Models/Specular_Reflection_and_Transmission) drives both the map and the mirror previews. The previews trace rays from the eye through the aperture toward the emitting rectangles, roadway and guardrails. For the following vehicle, the browser samples a rendering of the same 3D body used in orbit view. A flat mirror uses the reflected eye position. Convex mirrors use a paraxial virtual viewpoint for the paint and trim. Concave mirrors use the pivot because a unique virtual viewpoint may not exist. Both reproject with the individual surface rays and approximate body depth. Near edges and at very close range, fine details may shift. A simplified solid supplies the depth estimate, the setup visibility checks and fallback shading when WebGL or a usable projection is unavailable. Headlight brightness, coverage and eye exposure remain independent of cosmetic shading. They display the surface coordinates of the glass, with illustrative material colors. The initial side mirrors are turned slightly inward so the inner edges show the white vehicle. Rays hitting the car render the painted body, window and trim. The visible strip narrows and disappears as the glass swivels outward. Extreme tilt can show the headliner, seats, sky or pavement. Swiveling the interior mirror toward a door can reveal the street through that side window. The aperture map keeps separate bands for the rear window and each side opening, so pillars remain opaque. The scenery, upholstery and secondary reflections in the side glass are contextual shading, excluded from the lux integral.

The plan shows the empty-road visibility of points at a selected height. The target is overlaid for comparison. The program cuts the reflected rays at longitudinal stations 0.10 m apart and refines the horizontal boundaries with the inverse optical solution. Red hatching means a point is outside all three mirror fields behind the eye. The car center warning uses an independent point test. Neither tests direct sight or a head turn. Extremely narrow or disconnected sections, grazing intersections and subpixel fragments may be missed by sampling.

The reflected light calculation uses the reverse problem. For a plane, the virtual eye and emitter determine the specular point. For a convex sphere, the solver bisects the visible arc in the plane of the eye, sphere center and source until the tangential components cancel. Rays outside the glass or blocked by the side window, body, rear aperture or deck are rejected. The geometry uses simplified openings and one effective eye.

For a concave sphere the center lies in front of the reflecting face. Its local normal points inward. On the great circle in the plane of eye, sphere center and source, the reflection condition becomes a quartic in the tangent of the half angle. The solver isolates roots within the cap and checks facing, aperture and occlusion. Visibility needs one admissible root. The plan view checks each segment across the glass to retain height crossings when the image folds.

### Light sources

[UMTRI-2001-19, Tables 6 and 8](https://deepblue.lib.umich.edu/bitstream/handle/2027.42/49446/UMTRI-2001-19.pdf) provides the source photometry. The calculation uses the U.S. sales-weighted median intensity in candela at each reported direction for model-year 2000 tungsten-halogen left lamps tested at 12.8 V. The same distribution is assigned to both lamps. These medians do not describe a particular model or a modern LED lamp.

Each table has 25 rows from −5° to +7° elevation by 0.5°, and 45 horizontal directions from −45° to +45° with finer sampling near the axis. The measured horizontal asymmetry is preserved. Aim rotates the photometric frame. The program interpolates bilinearly inside this grid. It never extrapolates a missing value as darkness. An unsupported visible sample makes the affected total **Unknown**. Off and blocked paths contribute zero. Aggregated data cannot resolve sharp individual beam cutoffs.

For each mirror pixel that hits an emitting aperture, the display uses directional candela divided by projected area and multiplied by glass reflectance and window transmission. The visible luminance mask for each lamp drives a soft halo using three Gaussian widths in apparent angle. The exposure, halo widths and color are illustrative. They do not enter the illuminance or contrast calculation. The exterior camera uses a separate lamp marker with extra glow in measured directions.

The orange car has two 160 × 70 mm uniformly emitting apertures spaced according to its selected profile. Each is in the forward-facing plane of the car. The far-field distribution is divided equally among area samples. This is an assumed near-field representation, since spatially resolved luminance measurements are unavailable. For flat and convex glass the initial grid is 24 × 12 per lamp per mirror, refined to 48 × 24 for detected partial clipping. A perimeter check looks for narrow slivers when the initial grid is entirely open or blocked. Disagreement triggers 96 × 48 sampling. An illuminated perimeter hit with no resolved interior samples is marked unknown. Even this finite grid may miss very small features.

### Light reaching the eye

For the flat and convex lamp calculation, let a be the distance from eye to glass, b the distance from glass to emitter, R the sphere radius, c the cosine of incidence and g the cosine between the apparent source and the straight-ahead gaze. The differential spreading factor accounts for the change in reflected solid angle with curvature. In the tangential and sagittal directions the second derivatives of optical path length are k c² + q and k + q respectively.

    k = 1/a + 1/b
    q = 2c/R
    S = c² / [a² b² (k + q) (k c² + q)]
    E_sample = (I / sample_count) × S × max(0, g) × reflectance × transmittance

For concave glass, the code integrates finite source radiance over the apparent solid angle of the glass, avoiding a singular point-source formula at a focus. A 12 × 8 grid is adaptively subdivided, with boundary triangles clipped against the lamp edges. Each patch contributes lamp luminance times reflectance, transmission, the patch’s projected solid angle at the eye and the forward gaze cosine. This includes multiple images. Small or grazing images remain subject to numerical sampling error. The audit shows the fraction of projected glass area for concave mirrors and the fraction of lamp area for flat and convex mirrors.

One mirror reflection and one window transmission are assumed. The default reflectances are 80% by day and 4% when dimmed. The window transmittance is 80%. All are user-adjustable and treated as spectrally neutral. The lux reading sums both lamps through all mirrors, including simultaneous paths. For a plane R tends to infinity and S becomes 1/(a+b)². See the [CIE photometric distance law](https://cie.co.at/eilv/912) and [projected solid angle](https://pbr-book.org/3ed-2018/Color_and_Radiometry/Working_with_Radiometric_Integrals).

The **amber plan layer** is separate from the eye measurement. It shows direct illuminance on a rear-facing vertical detector at the chosen map height, using the point-source cosine law and an opaque vehicle footprint. It is an empty-road probe with a simplified shadow. Its brightness scales with log(1 + lux). Violet dots mark directions outside the table. Hover over the road to read lux. The mirror paths use the finite sources and actual modeled apertures, independently of the display layer.

### Total reflected light

Enable **Layers → Mirror reflections** to inspect the light across each glass surface. Choose **At eye** to group the same light samples used by the exposure calculation into 36 × 16 cells. Each cell displays its lux contribution on a logarithmic scale up to 0.1 lx. The sum is the per-mirror eye reading. Under **At glass**, the three maps show reflected luminous exitance sampled on a 36 × 16 mirror grid with 10 × 6 samples per lamp. Each cell uses a fixed log scale from black at zero through amber to white at 100 lm/m². Violet flags missing beam data. The per-mirror lumen reading integrates over actual curved surface area and reports unknown if the beam data is incomplete. The top view highlights the mounts and exterior 3D views apply the map to the glass. Driver view keeps the optical images. **Headlight paths** shows paths to the modeled eye separately.

**Eye (lx)** measures illuminance at the simulated driver’s eye. **Total (lm)** measures luminous flux leaving all three glass surfaces in all directions from the modeled headlights. Changing the eye position can change the first without affecting the second. A lower total alone cannot establish a reduction in glare at any specific location. The model does not evaluate another driver’s eyes.

Each unblocked lamp sample contributes its directional intensity divided by the sample count and squared distance, multiplied by the incidence cosine, surface area, and mirror reflectance. Interior glass receives the additional window transmission factor on the incoming segment. Exterior glass is directly illuminated. The surface integral includes the curved-area correction for spherical mirrors. The search uses 18 × 8 glass samples with 6 × 3 samples per lamp. The comparison table and the light details use 36 × 16 glass samples with 10 × 6 samples per lamp. The combined mode excludes unknown readings and checks against both the coarse and fine starting totals. Small differences can be sensitive to sampling near occlusion boundaries. Dimming is modeled as a change in effective reflectance, without a second image or mechanical prism shift.

### Forward contrast

The optional interpretation of the optical power uses the empirical [CIE 146 general disability glare equation](https://www.cie.co.at/publications/cie-collection-glare-2002), also shown in [Uchida et al., slide 29](https://cormusa.org/wp-content/uploads/2018/11/2012_2.4_Uchida_CORM_2012_Mesopic_luminance.pdf#page=29). For each visible sample, θ is the angle in degrees from straight ahead to the reflecting point. A is the reference age and p the eye pigmentation factor. The kernel is used only for 0.1° < θ < 100°.

    K = 10/θ³ + (5/θ² + 0.1p/θ) × [1 + (A/62.5)⁴] + 0.0025p
    L_veil = sum(E_sample × K)                            [cd/m²]
    fractional loss of Weber contrast = L_veil / (L_background + L_veil)

The contrast result follows from adding the same veiling luminance to an object and its background. Defaults are age 40, pigmentation factor 0.5, and background luminance 1 cd/m². These are adjustable reference inputs. The percentage is a relative reduction of contrast, never a probability of blindness. The model omits adaptation over time, individual detection thresholds, discomfort, gaze changes, other glare sources, weather, detailed cabin geometry, internal scattering in dirty glass, multiple reflections and direct headlamp visibility.

## Verification and development

Open index.html directly or serve the repository with `python3 -m http.server 8000`. GitHub Pages serves main at the root. There is no build step or third-party runtime request.

Run `node --test test.cjs` with Node 22 or newer. Checks include measured anchor values, missing data, the analytic plane-mirror limit, an independent finite-difference solid-angle Jacobian for curved mirrors, aperture clipping, reciprocity, proportionality, numerical integration convergence, contrast conversion, 2,205 geometry configurations, 90,720 sampled map point comparisons, all four image edges in 45 swivel and tilt combinations, camera framing, mirror surface geometry and lamp brightness changes. These check software consistency. Experimental validation would require actual vehicle geometry, beam maps or source luminance, measured glass properties and a lux meter at the eye position.

- **photometry.js** contains numerical median candela samples and angular coordinates.
- **model.js** solves optical paths, photometry and contrast.
- **optimize.js**, **solve-worker.js** and **solver-ui.js** search angle sets and compare coverage, eye illuminance and reflected flux.
- **fit.js** implements parked eye positions, the visual cue and the lane sweep.
- **trace.js** traces mirror images, map cross sections and incident light.
- **scene.js**, **art.js** and **app.js** render the scene and connect inputs.

- **reflection.js** projects the following vehicle into the mirror previews.
- **vehicles.js** builds the procedural car interiors, exteriors and roadway.
- **spatial.js** renders camera views, sampled glass, field boundaries and light paths.

The checked-in WebGL bundle uses [Three.js r180](vendor/three-LICENSE.txt). To regenerate only that dependency in a clean checkout, run

```sh
npm install --no-save --no-package-lock three@0.180.0 esbuild@0.25.12
npx esbuild vendor/entry.mjs --bundle --minify --format=iife --global-name=Engine --outfile=vendor/engine.js
```

Inter is bundled under the [SIL Open Font License](Inter-LICENSE.txt).
