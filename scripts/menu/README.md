# The scene behind the menus

`public/menuscene.js` draws `public/textures/menu/`: a photograph of The Eclipse without its dead (`plate`), and the dead cut
out of it at two distances (`far`, `near`), for wide (`L-`) and upright (`V-`) screens. To take them again:

1. Start a QA server (`node scripts/qa-server.js`) and `node scripts/menu/lab.cjs` (Playwright; `QA_URL` and `CHROME` if they are not the usual ones). Wait for `ready`.
2. `python3 scripts/menu/capture.py <folder>`: who stands where is in this file. Needs Pillow.
3. `python3 scripts/menu/grade.py <folder>`: darkens the figures, lights their edges from the sun, throws their shadows, writes
   the WebPs and prints the boxes. Copy the boxes into `VIEWS` in `menuscene.js`. Needs Pillow, NumPy and SciPy.

The level pictures (`level-*.webp`, 400x225) are cut from screenshots of the levels on high quality.
`?menufx=1` keeps the scene alive on a software renderer; without it such a machine gets the still picture.
