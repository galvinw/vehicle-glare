# Mirror Lab

[Open the simulator](https://galvinw.github.io/vehicle-glare/)

Explore how mirror settings change rear visibility and whether light from a following vehicle can reflect toward the driver's eye. This is an educational model with illustrative dimensions and light levels. It cannot predict temporary blindness, certify vehicle designs or establish safe mirror settings.

## Three experiments

1. Start with the orange car 10 m behind the sedan. Compare low and high beams. Turn on night dimming for the rearview mirror and watch the glare indicator and preview.
2. Drag the orange car one lane to the right and then alongside. Red hatching marks areas behind the driver outside all three mirrors. A warning appears when the orange car's center is outside all views, even if its edge is still visible. Compare flat and wide-angle glass on the right.
3. Move the orange car back 10 m and leave it one lane to the right. Select high beams and try aiming the lights left toward the white car in Headlight settings. Change lamp height and compare the sedan and pickup.

Use the arrow keys with focus on the road or use the position sliders. Distance is longitudinal center-to-center spacing. Positive lateral offset is to the driver's right. The white car faces right on a wide screen and up on a phone. Reset restores the initial scene.

## What the model calculates

- The plan uses a 3.6 m lane width, a fixed left-hand driver position and an illustrative set of vehicle dimensions in metres. The road automatically rescales to show both vehicles. Positions are constrained to avoid overlap.
- Each mirror has a horizontal field determined by the eye-to-mirror distance, apparent mirror width and a curvature term. A 1° change in mirror angle steers the central reflected ray by 2°. The default side views point 16° outward. Flat, convex and wide-angle glass use radii of infinity, 1.35 m and 0.78 m. An effective viewpoint approximates the aperture at close range. The body and rear window constrain the horizontal field.
- Mirror coverage tests the orange car's rectangular footprint. The three preview images are illustrations of the horizontal views with a compressed vertical scale. The background is decorative. The previews and the plan are not calibrated images. Direct vision and head movement are excluded.
- Each lamp is tested against each mirror's horizontal field and approximate vertical field, centered 3° below horizontal. A gold path represents a possible reflection and connects to the mirror center schematically. The model uses a smooth angular beam profile, a relative high-beam multiplier of 3, inverse-square falloff and an optional dimming factor of 0.05. The screen glow is illustrative. No measured photometry is used.
- The meter takes the strongest of the three mirror totals. The breakpoints at 0.035 and 0.45 in arbitrary units are display choices. They have no clinical or regulatory meaning. “No path” only means neither lamp reached the modeled eye through the three mirrors. Road slope, diffuse scatter, actual beam cutoffs, seat and pillar occlusion, ambient light, adaptation and individual vision are outside the model.

[OpenStax on reflection](https://openstax.org/books/physics/pages/16-1-reflection) explains the optical principle. [NHTSA's headlamp research summary](https://www.nhtsa.gov/sites/nhtsa.gov/files/811006.pdf) discusses the distinction between discomfort and disability glare and the effects of lamp height and intensity. [University of Michigan research on variable-reflectance mirrors](https://deepblue.lib.umich.edu/handle/2027.42/1048) provides background on dimming. These sources do not validate the simulator's numerical presets.

## Local use

Open index.html in a browser, or serve the repository root with `python3 -m http.server 8000`. There is no build step, server application, tracking or remote runtime dependency. GitHub Pages serves the root of the main branch.

Run `node --test test.cjs` with Node 22 or newer for the optical and geometry checks. The tests check model behavior, not accuracy against measured vehicles.

- **model.js** contains the geometry, visibility and relative light calculations.
- **art.js** draws the vehicles and supplies drawing helpers.
- **scene.js** renders the road and three schematic perspective views.
- **app.js** connects the controls and handles pointer and keyboard input.

Inter is bundled locally under the SIL Open Font License. See [Inter-LICENSE.txt](Inter-LICENSE.txt).
