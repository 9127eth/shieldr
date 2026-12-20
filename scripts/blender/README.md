# Orbital 3D

Run `npm run dev`. SHIELDR opens in **Orbital 3D** on a first visit. **High Fidelity** and **16-Bit** both return to Classic. The browser remembers the view separately from the Classic style. A browser without WebGL 2 can still play Classic.

## Source art

Open [hangar.blend](hangar.blend) to inspect the 14 named meshes. The hangar layout separates them for editing. The runtime export uses the mesh origins, with +X forward and +Z up. The Paint vertex attribute carries surface color and uses alpha below 0.5 for luminous panels.

The game ships the GLB and both maps in `public/assets/orbital/`. Playing and building only need these exported files. To regenerate them, run the following from the repository root with dependencies installed. The fleet script also replaces the editable hangar, so save any hand edits under another name first.

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
"$BLENDER" --background --factory-startup --python-exit-code 1 --python scripts/blender/fleet.py
"$BLENDER" --background --factory-startup --python-exit-code 1 --python scripts/blender/sky.py
```

Tested with Blender 5.3.1. The sky generator uses Blender's bundled NumPy and the project's Sharp package. The planet map stores elevation, clouds and city lights in RGB. The browser lights the planet and rotates the clouds independently.

Phaser owns game coordinates, hit detection, timing, scores, input, UI and sprite effects. The dynamically imported Three.js view draws the models beneath that canvas using the same positions and clock. Run `npm test` to exercise both Classic styles and Orbital 3D.
