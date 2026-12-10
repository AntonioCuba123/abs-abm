# README GIFs

Maintainer tooling; it is not part of the npm package and the tool itself does not need it.

- `gather.js` runs the engine and writes the real numbers the animations use (crowd decisions at every price, sweeps, spreads, survey, markets).
- `make_gifs.py` draws every scene and runs real CLI commands for the terminal scenes.
- `specs/how-it-works.json` is the flow diagram, rendered with [SeeCode](https://github.com/Aryanutkarsh/seecode) (MIT): `seecode render specs/how-it-works.json` then `seecode export <html> --formats gif`, and scaled to 800 px wide.

```bash
pip install pillow imageio-ffmpeg
python tools/gifs/make_gifs.py docs            # all scenes
python tools/gifs/make_gifs.py docs sweep fixed-cost   # only some
```

Needs the Windows fonts Georgia, Segoe UI, Consolas, Segoe UI Symbol and Segoe UI Emoji. The look follows SeeCode's dark skin. Unseeded runs in the "reproducible" scene differ on every build, on purpose.
