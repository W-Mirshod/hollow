// The Folded Town's own surfaces (textures/town/<name>/, made by surfaces.mjs) beside the plain's stone, bark, iron, cloth
// and earth: metres one repeat covers, and how much of a metal each is. brick, slate and planks are the town's own too, under
// the plain's names and at the plain's two metres a repeat: courses of 74 mm, slates of 250 x 200, boards of 143 mm along v.
export const TILE = {
  render: 3,      // pebbledash and painted render, rain-streaked: walls of half the town; tint gives it its colour
  concrete: 3,    // shuttered concrete, spalled: flats, kerbs, the waterworks, tunnels
  paint: 1.6,     // gloss paint on wood and sheet metal, chipped: doors, frames, cars, benches. Near white: tint it
  paper: 1.2,     // wallpaper printed with sprigs between stripes, near neutral: tint it, room by room. Not for posters,
                  // hoardings, newspapers or skin: the sprigs show. Take paint (flat, dry with age) or cloth for those
  lino: 1.2,      // small glazed tiles and lino in rows: bathrooms, the clinic, the chip shop
  glass: 2,       // old window glass at night: near black, smooth, wet, a little wavy
  hedge: 1.4,     // dense small leaves: hedges, ivy, crowns of trees
  carpet: 1.4     // worn woven stuff: carpets, sofas, curtains, bus seats; near neutral: tint it
};
export const METAL = {};
