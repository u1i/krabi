# Bioluminescent Bay

A realtime WebGL2 / Three.js ocean inspired by the Krabi / Andaman coast — Phra Nang and Railay style limestone karsts, a Ko Tapu style leaning sea stack and white sandbars over turquoise shallows, with golden-hour sun glitter and Maldives-style bioluminescence.

## Run

```bash
cd /home/uli/K/ocean
npm install
npm run dev
```

Open the local URL Vite prints (default `http://localhost:5173`).

For a production build:

```bash
npm run build
npm run preview
```

## Controls

- **Fly tour** (or key `T`): starts a first-person aerial tour along a ~3.2 km closed spline loop — skimming low over the water past the leaning Ko Tapu sea stack, around the Phra Nang-style twin monolith, past the white sandbar and the wooden pier. No aircraft model is rendered. Press **Stop tour**, **Esc**, or drag the scene to hand camera control straight back to you (OrbitControls resumes smoothly along your current line of sight).
- **Tune ▴**: expands the bottom pill dock to reveal sliders and camera options.
- **Drag** to orbit, **scroll** to zoom.
- **Preset buttons** (or keys `1`–`4`): Golden Hour, Ember Sunset, Maldives Lagoon, Bioluminescence.
- **Sliders**: Sun height (-14° to 55°), Bioluminescence intensity, Swell height, Drift breeze (animation speed).
- **`V`** or **Viewpoint**: cycle curated camera viewpoints.
- **`H`**: hide/show UI (or the corner button).
- **URL parameters**: `?preset=night`, `?preset=golden&hud=0` (clean postcard framing), `?view=lagoon`.

## Rendering highlights

- **Gerstner wave spectrum** (10 directional components with deep-water dispersion `ω = √(gk)`) on a camera-centered radial grid snapped to world metres (no vertex swimming).
- **Planar reflections** via a mirrored virtual camera with oblique near-plane clipping, distorted by surface normals, with analytic sky fallback at screen edges.
- **Custom water shading**: Schlick Fresnel, shallow-lagoon absorption around island footprints, backlit subsurface scattering on wave crests, multi-lobe Blinn-Phong sun glitter and moon shimmer, shoreline foam, and bioluminescent plankton filaments with twinkling point sparkles.
- **Procedural atmosphere**: shared GLSL sky palette (golden hour, fiery sunset, day, moonlit night), domain-warped cumulus clouds with sunlit linings, starfield, and aerial-perspective inscattering shared by the ocean and rock shaders so horizon haze blends seamlessly.
- **Krabi coastline geology**: sparse, spacious Andaman formations (`src/karsts.js`) modeled on reference photos — Phra Nang-style blocky twin monoliths, a Ko Tapu-style inverted leaning sea stack, sheer coastal cliff escarpments with jagged multi-peak ridges, and a curved white sandbar — using superellipse planforms, vertical joint fractures, multi-scale simplex crags, pale grey limestone with rust/seep streaks, lush forest crowns and turquoise sandbar shallows with caustics.
- **Tour safety**: flight path verified against actual generated rock meshes (`node scripts/check-tour-clearance.mjs`) with an additional runtime soft push-out safety net.
- **Props, boats & post-processing**: wooden pier with pilings, hut and dusk lanterns, anchored sailboats bobbing on the swell, and **six traditional Thai rowboats** on looping water routes — teak hulls with painted gunwale stripes, high curved prows with fluttering sashes, bamboo canopy roofs, long-tail stern shafts, and rowers in conical straw hats sweeping oars that dip and lift rhythmically. Boats make Kelvin V-wakes and oar-dip rings in the water shader that glow with bioluminescent plankton at night. HDR bloom, ACES filmic tone mapping and vignette.
