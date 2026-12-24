// Helion's own tileable surfaces, beside the twelve every world shares (scripts/plain/kit.mjs TILE), and how many metres
// one repeat covers. Made by scripts/helion/surfaces.mjs into public/textures/helion/<name>/.
export const TILE = Object.freeze({
  marble: 3,        // ivory marble, grey-gold veins, worn dull by salt water: temples, paving edges, plinths, statues
  plaster: 3,       // white lime plaster, flaking off pale rubble, tide marks: the tenements
  glyph: 4,         // marble cut with rows of sun signs, an inch deep: friezes, the walls that rise and sink
  verdigris: 2,     // old bronze gone green, dark brown where it is worn: the machines, doors, domes
  gold: 1.5,        // gold leaf over red clay, half of it gone: suns, crowns, the lens ring
  salt: 2.5,        // salt crust, needles and blisters: whatever the sea touched
  coral: 2,         // dead coral, bone white, full of small cups
  hull: 2.4         // tarred ship's planks, black, crusted with barnacles (the planks run along u)
});
// How much of a metal a surface is: a little, since there is no bright world to mirror here.
export const METAL = Object.freeze({ verdigris: .25, gold: .5 });
