# Landing video (Remotion)

Maintainer tooling; it is **not** part of the npm package and the tool itself does not need it.

- `gather.js` runs the engine (`sweepPrices`, `sweepRates`) and writes `src/data.json`: every number in the video is real.
- `src/Video.jsx` has the five scenes (problem, cafe, the assumption moves the best price, loan rate, command), 40 s at 30 fps, 1280x720.
- Colors follow `site/index.html`. Fonts are the system stack (Segoe UI / Consolas on Windows), so rendering on another OS uses that OS's fonts.

```bash
cd tools/video
npm install                 # Remotion + React (about 250 MB; the first render also downloads a headless Chrome)
npm run studio              # preview and scrub
npm run render              # gather + render to out/abs-abm-es-40s.mp4
cp out/abs-abm-es-40s.mp4 ../../site/
```

The subtitles (`site/abs-abm-es-40s.vtt`) are written by hand; if you change a scene, change its cue. The scene boundaries are 0-5-15-25-35-40 s.

Licence: Remotion has its own licence (free for individuals and small teams, paid conditions for larger companies). Check the current terms before using it commercially.
