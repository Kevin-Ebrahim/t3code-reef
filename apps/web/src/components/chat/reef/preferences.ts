import * as Schema from "effect/Schema";
import {
  readLocalStorageValue,
  subscribeLocalStorageKey,
  useLocalStorage,
} from "~/hooks/useLocalStorage";

const KEY = "t3code:reef:v1";
export const MAX_LIGHT = 150;
export const MAX_MINNOWS = 96;
export const lightingModes = ["off", "glint", "depth", "caustics"] as const;
const preferences = Schema.Struct({
  lighting: Schema.Literals(lightingModes),
  intensity: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: MAX_LIGHT })),
  minnows: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: MAX_MINNOWS })),
  wakes: Schema.Boolean,
  shoal: Schema.Boolean,
});
export type ReefPreferences = typeof preferences.Type;
export const reefDefaults: ReefPreferences = {
  lighting: "glint",
  intensity: 65,
  minnows: 84,
  wakes: true,
  shoal: true,
};

export function useReefPreferences() {
  return useLocalStorage(KEY, reefDefaults, preferences);
}

export function readReefPreferences() {
  return readLocalStorageValue(KEY, reefDefaults, preferences);
}

export function subscribeReefPreferences(update: (value: ReefPreferences) => void) {
  return subscribeLocalStorageKey(KEY, () => update(readReefPreferences()));
}
