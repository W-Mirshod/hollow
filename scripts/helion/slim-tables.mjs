// What scripts/plain/slim.mjs makes of Helion's shapes before they are packed: surfaces too rare for a layer of their own
// become the one most like them, and each part's finest level gets what a thing of its size needs, more where one stands
// before it in the story.
export const LIKE = { earth: 'stone', brick: 'stone' };
export const MOST = m => m > 25 ? 3500 : m > 12 ? 2500 : m > 5.5 ? 1450 : m > 3 ? 880 : m > 1.5 ? 640 : m > .7 ? 370 : 240;
export const KEEP = {
  gate_portal: 1.7, arrival_tower: 1.5, helio_tower: 1.5, altar_arm: 1.8, lens_ring: 1.5, helio_dish: 1.8, helio_dish_dull: 1.6, helio_yoke: 1.3, helio_crank: 1.8, helio_block: 1.5, altar_dais: 1.6, altar_table: 2, gate_leaf: 1.5, bell_great: 2.2, bell_frame: 1.4,
  hours_gnomon: 1.6, helios_head: 1.6, helios_hand: 1.5, whale_skin: 1.5, leviathan_head: 1.6, leviathan_jaw: 1.4, fig_giant: 1.6, wheel_slab_a: 1.6, wheel_slab_b: 1.6, wheel_slab_c: 1.6, wonder_idol_face: 1.5, flagship_hull: 1.6, pharos_tower: 1.4, priest_giant: 1.6, idol_half: 1.5, tomb_front: 1.6, king_seated: 1.5,
  lantern_a: 2, lantern_b: 1.8, lantern_post: 1.8, lantern_wall: 1.8, one_awake: 1.6, kneel_a: 1.5, kneel_b: 1.4, kneel_c: 1.5, kneel_d: 1.4, kneel_e: 1.5, kneel_f: 1.4, kneel_g: 1.4, kneel_h: 1.4,
  kneel_row: 1.55, cliff_big: 1.35, dead_seated: 1.7, dead_embrace: 1.45, sphinx_veiled: 1.65, fallen_head: 1.6,     // (their third level is a share of the first: with less it loses the head)
  brine_table: 1.7, temple_rotunda: 1.4, temple_arch: 1.5, colonnade_run: 1.4, wreck_cog: 1.5, steamer_a: 1.4, stall_lanterns: 1.8, stall_jars: 1.6, stall_bones: 1.5, stall_cloth: 1.5, stall_spice: 1.5
};
