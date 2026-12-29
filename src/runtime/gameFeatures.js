/*! Open Historia — the running game's gameplay features © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { useSyncExternalStore } from "react";
import { isFeatureEnabled } from "../../server/gameFeatures.js";
import { getActiveFeatures, subscribeToActiveFeatures } from "./activeFeatures.js";

export * from "./activeFeatures.js";

export {
  FEATURE_DEFINITIONS,
  FEATURE_KEYS,
  featureDefaults,
  isFeatureEnabled,
  normalizeFeatureOverrides,
  normalizeFeatureSettings,
  normalizeScriptedEvents,
  SCRIPTED_EVENT_CONDITION_OPERATORS,
  SCRIPTED_EVENT_CONDITION_TYPES,
  SCRIPTED_EVENT_TRIGGER_MODES,
  resolveFeatures,
  transportMediaOf,
  warsOf,
} from "../../server/gameFeatures.js";

export const useActiveFeatures = () =>
  useSyncExternalStore(subscribeToActiveFeatures, getActiveFeatures, getActiveFeatures);

export const useFollowersEnabled = () => isFeatureEnabled(useActiveFeatures(), "followers");
