/*! Open Historia — where the player's person is © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// "it would be good to have a point in the map on where is our character, because
// if he moves that point should too" (a player, 2026-12-23). One pin, with their
// first letter, at world.person.place (runtime/person.js); it travels when they
// do, and opens their panel.
import React, { useEffect, useRef, useState } from "react";
import { Marker, useMap } from "react-map-gl/maplibre";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import "./personMarker.css";

export const FIND_PERSON = "oh:find-person";
export const OPEN_PERSON = "oh:open-person";
const TRAVEL_MS = 2600;
const selectPlace = (world) => world?.person?.place ?? null;
const selectName = (world) => world?.person?.name ?? "";
const still = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

const PersonMarker = () => {
  const { current: map } = useMap();
  const place = useRuntimeState("world", selectPlace);
  const name = useRuntimeState("world", selectName) ?? "";
  const [at, setAt] = useState(null);
  const shown = useRef(null);
  const [lng, lat] = [place?.lng, place?.lat];

  // From where they were to where they are, along the way.
  useEffect(() => {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) { shown.current = null; setAt(null); return undefined; }
    const from = shown.current;
    const to = { lng, lat };
    if (!from || still() || (from.lng === lng && from.lat === lat)) { shown.current = to; setAt(to); return undefined; }
    const began = performance.now();
    let frame = 0;
    const step = (now) => {
      const done = Math.min(1, (now - began) / TRAVEL_MS);
      const eased = 1 - (1 - done) ** 4;
      const here = { lng: from.lng + (to.lng - from.lng) * eased, lat: from.lat + (to.lat - from.lat) * eased };
      shown.current = here;
      setAt(here);
      if (done < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    map?.flyTo?.({ center: [lng, lat], zoom: Math.max(map.getZoom?.() ?? 5, 5), duration: TRAVEL_MS });
    return () => cancelAnimationFrame(frame);
  }, [lng, lat, map]);

  useEffect(() => {
    const find = () => { if (Number.isFinite(lng) && Number.isFinite(lat)) map?.flyTo?.({ center: [lng, lat], zoom: Math.max(map.getZoom?.() ?? 6, 6) }); };
    window.addEventListener(FIND_PERSON, find);
    return () => window.removeEventListener(FIND_PERSON, find);
  }, [lng, lat, map]);

  if (!at || !name) return null;
  return (
    <Marker longitude={at.lng} latitude={at.lat} anchor="bottom">
      <button type="button" className="oh-person-pin" data-person-pin="" title={[name, place?.name].filter(Boolean).join(", ")} aria-label={[name, place?.name].filter(Boolean).join(", ")} onClick={(event) => { event.stopPropagation(); window.dispatchEvent(new CustomEvent(OPEN_PERSON)); }}>
        <span aria-hidden="true" data-no-translate>{Array.from(name)[0]}</span>
      </button>
    </Marker>
  );
};

export default PersonMarker;
