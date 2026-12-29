# SpritePress

Open dist/index.html in a WebGL 2 browser, or serve dist as static files. No server-side renderer or account is required for the local copy. Drag a model onto the page or use Import model. Orbit by dragging and set Roll with the slider. Choose the output resolution and Export PNG.

GLB and glTF must be self-contained and uncompressed. OBJ and STL load geometry only. Static mesh previews use Three.js lighting. FBX imports can use embedded images or accompanying PNG, JPEG, WebP, BMP and TGA files. Select one FBX with its matching images or add them later via Textures. Names are matched without folder paths or case. The Textures dialog also lets you assign a base color image per material when UVs exist. Custom shaders and layered materials may look different. There is a 50 MB total limit and a two-million-triangle limit. Files never need to leave the device.

## Batch icon export

Use Node.js 24, pnpm 11 and an installed Edge or Chrome with WebGL 2. Run `pnpm install --frozen-lockfile` once from the project directory. The CLI runs the website's Three.js renderer in a separate, offline browser process. It never needs the public site.

```powershell
node cli.js "./models" --recursive --sizes 32,64,96 --out "./icons"
node cli.js "./models/key.fbx" --textures "./maps" --pitch 15 --yaw -25 --roll 35 --light warm --outline-width 3
node cli.js "./models" -r -s 256 --style smooth --outline none --background f0e5c9
node cli.js --help
```

By default, the CLI exports a 96 px transparent pixel art PNG with studio lighting and a dark outline. A file named `key.fbx` becomes `icons/key-96.png`. For a folder, the default output is its `icons` subfolder. For a single model it is the `icons` folder next to the file. The optional `--out` path is relative to the working directory. Recursive exports preserve subfolders.

- Choose sizes from 32, 64, 96, 128, 256 and 512. Separate multiple sizes with commas. The folder scan skips hidden directories, node_modules, linked directories and the output folder.
- Choose `pixel` or `smooth` for style and `studio`, `warm` or `cool` for lighting. Angles are whole degrees from −180 to 180 and zoom is a whole percentage from 20 to 300. Values above 100 may crop the icon. Use six-digit hex colors, `--outline none` or `--background transparent`.
- Set the Outline slider or pass `--outline-width 3` to draw a three-pixel outline. Width is measured in final PNG pixels from 1 to 8, with a default of 1. Both pixel art and smooth styles use the same setting. Automatic framing makes room on small icons at 100% zoom. Use `--outline none` to disable the effect.
- Existing PNGs are skipped unless you specify `--overwrite`. The CLI stops before rendering if two inputs would generate the same output path. A failed model is reported and the batch continues. Any failure sets a nonzero exit code.
- For separate FBX images the search order is the model's `.fbm` directory, the model's own directory, its `textures` subfolder, then the optional `--textures` directory. The first matching filename wins, ignoring case. Missing referenced textures fail that model so a batch cannot silently produce untextured icons.
- If the automatic browser search fails, use `--browser "path/to/browser"` to select an installed Chromium-compatible executable.

### Per-model settings

Pass `--config angles.json` to override options for individual files. Use the exact path relative to the input directory, with forward slashes. For a single file use the basename. An FBX `maps` object overrides the base color texture by zero-based material number in the site's Textures list. Image values are filenames in the search folders.

```json
{
  "items/key.fbx": { "roll": 35, "yaw": -8, "maps": { "0": "brass.png" } },
  "bell.glb": { "pitch": -12, "light": "warm", "outline": "321b19", "outlineWidth": 3 }
}
```

## Development

Use Node 24 and pnpm. Run pnpm install and pnpm run build. Run `node check.js` for loader checks and `pnpm run test:cli` to compare a CLI export with the built website and exercise batch behavior. Publish only dist. Third-party license files are in dist.

To test the FBX importer, generate temporary fixtures in the project directory with `blender -b --factory-startup --disable-autoexec -P fbx-fixtures.py`, then run `node check-fbx.js`. This compares the original PNG bytes for both embedded and separate textures and checks missing and replaced images. The CLI integration check uses a separate temporary directory.
