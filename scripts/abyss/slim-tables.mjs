// What scripts/plain/slim.mjs asks of this world.
// Surfaces too rare for a layer of their own, and the one that stands in for each.
export const LIKE = { slate: 'stone', wall: 'stone', brick: 'stone', earth: 'rock' };
// Triangles for a part so many metres long.
export const MOST = m => m > 25 ? 2600 : m > 12 ? 2050 : m > 5.5 ? 1350 : m > 3 ? 920 : m > 1.5 ? 700 : m > .7 ? 400 : 240;
// What is met face to face, in a story beat or at every step: so many times that.
export const KEEP = { bone_house: 1.7, bone_tower: 1.4, bone_tomb: 1.4, skull_pillar: 1.6, skull_arch: 1.5, skull_arcade: 1.4, narthex_portal: 1.5, narthex_front: 1.4, narthex_leaf_l: 1.3, narthex_leaf_r: 1.3, altar_ash: 1.4, altar_chains: 1.3, altar_whispers: 1.5, altar_drowned: 1.5, bone_chandelier: 1.3, wax_altar: 1.4, wax_figure_a: 1.3, wax_figure_b: 1.3, wax_figure_c: 1.3,
  chandelier: 1.5, great_bell: 1.6, eye_socket: 1.5, eye_ball: 1.6, throat_maw: 1.5, mouth_tongue: 1.3, mouth_jaw: 1.4, portal_saints: 1.7, conductor: 2.6, organist: 1.8, narthex_dead_l: 1.9, narthex_dead_r: 1.9, narthex_dead_sit: 1.6, giant_king: 1.6, ash_keep: 1.3, belfry_drowned: 1.3, belfry_whispers: 1.2, chains_tower: 1.4, climb_stair: 1.3, tree_hands: 1.6, wax_hand: 1.6, skull_giant: 1.5, skull_wall: 1.4, skull_wall_low: 1.4, skull: 1.3, skull_heap: 1.4, nave_rib: 1.2, tooth_small: 1.1 };
