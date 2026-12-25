/*! Open Historia — whether the game's own sound effects are on © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { MAP_SETTING_KEYS, getMapSettingDefaultOn } from "./mapSettings.js";

export const soundEffectsEnabled = () => getMapSettingDefaultOn(MAP_SETTING_KEYS.soundEffects);
