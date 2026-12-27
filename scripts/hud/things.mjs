// The store's pictures of everything that is not a gun: public/textures/hud/things.webp, HollowStore.PICTURES in that order,
// four cells of 384x168 to a row. Run it again when one of them changes or is added:
//   node scripts/hud/things.mjs      (needs Playwright's Chromium and python3 with Pillow and numpy)
import { createRequire } from 'node:module';
import { photograph } from './guns.mjs';
const { PICTURES } = createRequire(import.meta.url)('../../public/store.js');
await photograph('things.html', PICTURES, 'things.webp');
