# SpritePress

Open dist/index.html in a WebGL 2 browser, or serve dist as static files. No server-side renderer or account is required for the local copy. Drag a model onto the page or use Import model. Orbit by dragging and set Roll with the slider. Choose the output resolution and Export PNG.

GLB and glTF must be self-contained and uncompressed. OBJ and STL load geometry only. Static mesh previews use Three.js lighting. FBX imports can use embedded images or accompanying PNG, JPEG, WebP, BMP and TGA files. Select one FBX with its matching images or add them later via Textures. Names are matched without folder paths or case. The Textures dialog also lets you assign a base color image per material when UVs exist. Custom shaders and layered materials may look different. There is a 50 MB total limit and a two-million-triangle limit. Files never need to leave the device.

## Development

Use Node 24 and pnpm. Run pnpm install and pnpm run build. Run node check.js for loader checks. Publish only dist. Third-party license files are in dist.

To test the FBX importer, generate temporary fixtures in the project directory with `blender -b --factory-startup --disable-autoexec -P fbx-fixtures.py`, then run `node check-fbx.js`. This compares the original PNG bytes for both embedded and separate textures and checks missing and replaced images. Browser rendering is a separate check.
