// Set library: a set builds static scenery into a scene from a params object (defaults merged with per-shot overrides).
import type * as THREE from "three";
import plazaDefaults from "../../../params/plaza_defaults.json";
import { Registry } from "../core/registry";
import { buildTabletPlaza, type TabletPlazaParams } from "./tabletPlaza";
import aerialDefaults from "../../../params/aerial_defaults.json";
import { buildAerialKingdoms, type AerialParams } from "./aerialKingdoms";
import { buildTownStreet, FIRE_STREET, WATER_STREET, type TownStreetParams } from "./townStreet";
import { vfx, type Vfx } from "../vfx";
import { buildCourtyard, FIRE_COURTYARD, WATER_COURTYARD, type CourtyardParams } from "./courtyard";
import { buildVolcano, VOLCANO_DEFAULTS, type VolcanoParams } from "./volcano";
import { buildKitchen, KITCHEN_DEFAULTS, type KitchenParams } from "./kitchen";
import { buildNightField, NIGHT_FIELD_DEFAULTS, type NightFieldParams } from "./nightField";

/** a set may return effects it placed itself (e.g. flames on its fire bowls); the shot updates them every frame */
export type SetBuilder = (scene: THREE.Scene, params: Record<string, unknown>, seed: number) => void | Vfx[];
export const sets = new Registry<SetBuilder>("set");

sets.add("tabletPlaza", (scene, p) => buildTabletPlaza(scene, { ...(plazaDefaults as unknown as TabletPlazaParams), ...p }));
sets.add("nightField", (scene, p) => {
  const q = p as Partial<NightFieldParams>;
  buildNightField(scene, { ground: { ...NIGHT_FIELD_DEFAULTS.ground, ...q.ground }, houses: { ...NIGHT_FIELD_DEFAULTS.houses, ...q.houses }, canal: q.canal });
});
sets.add("aerialKingdoms", (scene, p) => buildAerialKingdoms(scene, { ...(aerialDefaults as unknown as AerialParams), ...p }));

const street = (base: TownStreetParams): SetBuilder => (scene, p, seed) => {
  const q = p as Partial<TownStreetParams> & { flames?: boolean };
  const params: TownStreetParams = {
    seed: q.seed ?? base.seed, ground: { ...base.ground, ...q.ground }, houses: { ...base.houses, ...q.houses },
    kerb: q.kerb === null ? null : base.kerb ? { ...base.kerb, ...q.kerb } : q.kerb ?? null,
    bowls: q.bowls === null ? null : base.bowls ? { ...base.bowls, ...q.bowls } : q.bowls ?? null,
  };
  const { bowlSpots } = buildTownStreet(scene, params);
  if (q.flames === false) return;
  return bowlSpots.map((pos, i) => {
    const f = vfx.get("flame")({ pos, size: 1.5 * (params.bowls?.scale ?? 1), light: i < 3 ? 9 : 0 }, seed + i * 17); // only the nearest bowls carry a light
    scene.add(f.object);
    return f;
  });
};
sets.add("fireStreet", street(FIRE_STREET));
sets.add("waterStreet", street(WATER_STREET));
sets.add("kitchen", (scene, p) => {
  const q = p as Partial<KitchenParams>;
  buildKitchen(scene, { ...KITCHEN_DEFAULTS, ...q, window: { ...KITCHEN_DEFAULTS.window, ...q.window }, table: q.table === null ? null : { ...KITCHEN_DEFAULTS.table!, ...q.table } });
});
sets.add("fireCourtyard", (scene, p, seed) => buildCourtyard(scene, { ...FIRE_COURTYARD, ...(p as Partial<CourtyardParams>) }, seed));
sets.add("waterCourtyard", (scene, p, seed) => buildCourtyard(scene, { ...WATER_COURTYARD, ...(p as Partial<CourtyardParams>) }, seed));
sets.add("volcano", (scene, p, seed) => {
  const q = p as Partial<VolcanoParams>;
  return buildVolcano(scene, { ...VOLCANO_DEFAULTS, ...q, houses: q.houses === null ? null : { ...VOLCANO_DEFAULTS.houses!, ...q.houses } }, seed);
});

import {borough} from "./borough";
sets.add("borough",(scene,p)=>borough(scene,p) as Vfx[]);

// Story places ("In This Town" everyday locations). Params are documented on each builder in storyPlaces.ts;
// common ones: time (day|dusk|night|rain), signText, subText, accent, wall, roof, lit, rain, seed.
// Builders apply their own defaults, so setParams only needs the overrides a shot wants.
import {
  buildBedroom, buildBusStopNight, buildChurchHall, buildClassroom, buildHospitalCorridor,
  buildPlayground, buildSchoolGate, buildShopStreet,
  type BedroomParams, type BusStopParams, type ChurchHallParams, type ClassroomParams,
  type HospitalParams, type PlaygroundParams, type SchoolGateParams, type ShopStreetParams,
} from "./storyPlaces";
sets.add("busStopNight", (scene, p, seed) => buildBusStopNight(scene, p as BusStopParams, seed));
sets.add("schoolGate", (scene, p, seed) => buildSchoolGate(scene, p as SchoolGateParams, seed));
sets.add("classroom", (scene, p, seed) => buildClassroom(scene, p as ClassroomParams, seed));
sets.add("bedroom", (scene, p, seed) => buildBedroom(scene, p as BedroomParams, seed));
sets.add("shopStreet", (scene, p, seed) => buildShopStreet(scene, p as ShopStreetParams, seed));
sets.add("hospitalCorridor", (scene, p, seed) => buildHospitalCorridor(scene, p as HospitalParams, seed));
sets.add("playground", (scene, p, seed) => buildPlayground(scene, p as PlaygroundParams, seed));
sets.add("churchHall", (scene, p, seed) => buildChurchHall(scene, p as ChurchHallParams, seed));
