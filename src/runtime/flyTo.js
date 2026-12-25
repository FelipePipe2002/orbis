/*! Open Historia — the map goes where somebody points © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A panel that has no map of its own asks for it by an event: { lng, lat }. Whoever holds the map (App.jsx) listens.
export const FLY_TO = "oh:fly-to";
const LEAST_ZOOM = 5.2;
const PANEL = 460;
export const flyTo = (map, { lng, lat } = {}) => {
  if (!map?.flyTo || !Number.isFinite(lng) || !Number.isFinite(lat)) return false;
  // (Beside the panel, not under it; on a phone the panel is all there is.)
  const wide = (map.getContainer?.()?.clientWidth ?? 0) > PANEL * 2;
  map.flyTo({ center: [lng, lat], zoom: Math.max(LEAST_ZOOM, map.getZoom?.() ?? 0), offset: wide ? [PANEL / 2, 0] : [0, 0], duration: 1800 });
  return true;
};
