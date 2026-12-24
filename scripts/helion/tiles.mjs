// Helion's own tileable surfaces, beside the twelve every world shares (scripts/plain/kit.mjs TILE), and how many metres
// one repeat covers. Made by scripts/helion/surfaces.mjs into public/textures/helion/<name>/.
export const TILE = Object.freeze({
  marble: 3,        // ivory marble, grey-gold veins, worn dull by salt water: temples, paving edges, plinths, statues
  plaster: 3,       // white lime plaster, coat over coat, calm: what has fallen off a house and its stains are the house's own
  glyph: 4,         // marble cut with rows of sun signs, an inch deep: friezes, the walls that rise and sink
  verdigris: 2,     // old bronze gone green, dark brown where it is worn: the machines, doors, domes
  gold: 2,          // gold leaf over red clay, a part of it gone: suns, crowns, the lens ring
  salt: 2.5,        // salt crust, needles and blisters: whatever the sea touched
  coral: 2,         // dead coral, bone white, full of small cups
  hull: 3.2         // tarred ship's planks, black, crusted with barnacles (the planks run along u)
});
// How much of a metal a surface is: hardly. There is no bright world to mirror here, and one sees most things from their
// shaded side: what is a metal is black there. The sun's glint on the edge tells bronze from stone well enough.
export const METAL = Object.freeze({ verdigris: .1, gold: .22 });
