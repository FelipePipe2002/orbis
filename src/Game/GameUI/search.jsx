/*! Open Historia — portions (mobile search layout) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { Button, Field, Icon, Meta, Panel, Row, Tag } from "./orbis/parts.jsx";
import React, { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { reduceMotionEnabled } from "../../runtime/mapSettings.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { APP_HEIGHT, SAFE_BOTTOM, SAFE_LEFT, SAFE_RIGHT, useTouchPrimary } from "../../runtime/mobileUi.js";
import { useBackToClose } from "../../runtime/backToClose.js";
import { useWorldState } from "../Map/useWorldState.js";
import { dismissFeaturePopup, focusFeature } from "../Selection/Features.jsx";
import { focusUnit } from "../Selection/Units.jsx";
import { dismissRegionPopup } from "../Selection/Regions.jsx";
import { getUnits, subscribeUnits } from "../Map/unitsController.js";
import {
  buildLocalPlaceEntries,
  dedupeGeocodedPlaces,
  formatGeocodedPlace,
  geocodedPlaceFraming,
  geocodedPlaceKind,
  getWorldPlaceIndex,
  rankGeocodedPlaces,
  searchLocalPlaces,
  subscribeWorldPlaceIndex,
} from "../../runtime/placeSearch.js";
import { DOCK_BOTTOM_REM, DOCK_BUTTON_BOTTOM, DOCK_HEIGHT_REM, DOCK_LEFT_REM, useDockGeometry } from "./hudDock.js";

// A small magnifier beside the launcher dock, not a fifth launcher: smaller
// than the dock's buttons and sitting on the same baseline as their bottoms.
// Open on a phone it becomes a full-width bar, and a finger needs the extra
// height there. On any touch screen the magnifier itself is finger-sized too,
// still smaller than the launchers.
const COMPACT_SIZE = "2.4rem";
const TOUCH_SIZE = "2.75rem";
const PHONE_BAR_SIZE = "3rem";

// Photon, not Nominatim: the OSM foundation's Nominatim policy forbids client-side autocomplete outright, and it shows, since it answers "berl" with an office block in Brussels. Photon is the same data, indexed for search as you type.
const SEARCH_ENDPOINT = "https://photon.komoot.io/api/";
const SEARCH_RESULT_CACHE = new Map();
const SEARCH_RESULT_CACHE_MOST = 100;
const SEARCH_DEBOUNCE_MS = 300;
const REMOTE_FETCH_LIMIT = 10;

const buildSearchParams = (query, limit) =>
  new URLSearchParams({
    q: query,
    limit: String(limit),
    lang: "en",
  });

const fetchPlaces = async (query, limit, { signal } = {}) => {
  const trimmedQuery = query.trim();
  const cacheKey = `${trimmedQuery.toLowerCase()}::${limit}`;
  if (SEARCH_RESULT_CACHE.has(cacheKey)) {
    return SEARCH_RESULT_CACHE.get(cacheKey);
  }

  const response = await fetch(`${SEARCH_ENDPOINT}?${buildSearchParams(trimmedQuery, limit)}`, { signal });
  if (!response.ok) {
    throw new Error(`Search failed: HTTP ${response.status}`);
  }
  const data = await response.json();
  const results = rankGeocodedPlaces(dedupeGeocodedPlaces(data?.features)).slice(0, limit);
  SEARCH_RESULT_CACHE.set(cacheKey, results);
  if (SEARCH_RESULT_CACHE.size > SEARCH_RESULT_CACHE_MOST) SEARCH_RESULT_CACHE.delete(SEARCH_RESULT_CACHE.keys().next().value);
  return results;
};

const ICON_GLOBE = <Icon name="globe" />;
const ICON_CITY = <Icon name="city" />;
const ICON_PIN = <Icon name="pin" />;
const ICON_REGION = <Icon name="map" />;

const KIND_ICON = {
  country: ICON_GLOBE,
  region: ICON_REGION,
  settlement: ICON_CITY,
};

// The world's own places outrank the geocoder's and are worth a closer camera.
const FAMILY_ICON = { settlement: ICON_CITY, polity: ICON_GLOBE, group: ICON_REGION };
const LOCAL_RESULT_LIMIT = 4;
const SUGGESTION_LIMIT = 7;
const LOCAL_ZOOM = 7;
const POLITY_ZOOM = 4;
const GROUP_ZOOM = 5;
const NO_LOCAL_PLACES = [];
const NO_REMOTE_RESULTS = { query: "", results: [] };

const remoteEntry = (feature) => {
  const { primary, region } = formatGeocodedPlace(feature);
  const framing = geocodedPlaceFraming(feature);
  const properties = feature.properties ?? {};
  return {
    key: `osm:${properties.osm_type}${properties.osm_id}:${framing.lng},${framing.lat}`,
    local: false,
    icon: KIND_ICON[geocodedPlaceKind(feature)] ?? ICON_PIN,
    primary,
    region,
    ...framing,
  };
};

const localEntry = (place) => ({
  key: place.key,
  local: true,
  icon: FAMILY_ICON[place.family] ?? ICON_PIN,
  primary: place.name,
  region: place.detail,
  lng: place.lng,
  lat: place.lat,
  zoom: place.source === "polity" ? POLITY_ZOOM : place.source === "group" ? GROUP_ZOOM : LOCAL_ZOOM,
  payload: place.payload,
  lookup: place.lookup,
});

// `besideWarRoom`: the war room's button is standing beside the dock (main.jsx),
// so Search begins beyond it. (Not on a phone, where that button is above the dock.)
const Search = memo(({ mapRef, besideWarRoom = false }) => {
  const isMobile = useIsMobile();
  // As wide as the launchers the game shows (Rostra can be switched off).
  const dock = useDockGeometry();
  const isTouch = useTouchPrimary();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(null);
  const [remote, setRemote] = useState(NO_REMOTE_RESULTS);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const { markers, cityRenames, polityOverrides, groups, fictionalWorld } = useWorldState();
  const placeIndex = useSyncExternalStore(subscribeWorldPlaceIndex, getWorldPlaceIndex, getWorldPlaceIndex);
  // The units as the map shows them, a turn's unrevealed ones hidden (unitsController.js).
  const units = useSyncExternalStore(subscribeUnits, getUnits, getUnits);
  const inputRef = useRef(null);
  const toggleRef = useRef(null);
  const resultsRef = useRef(null);
  const debounceRef = useRef(null);
  const searchAbortRef = useRef(null);

  useEffect(() => {
    if (expanded && inputRef.current) {
      inputRef.current.focus();
    }
  }, [expanded]);

  useEffect(() => {
    // A fictional world has no real places: asking the geocoder for "Valyria"
    // only buries the world's own places under towns in Iowa and Ontario.
    if (fictionalWorld || !query.trim() || query.length < 2) {
      clearTimeout(debounceRef.current);
      searchAbortRef.current?.abort();
      setRemote(NO_REMOTE_RESULTS);
      setSelectedIndex(-1);
      return undefined;
    }

    clearTimeout(debounceRef.current);
    searchAbortRef.current?.abort();

    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      searchAbortRef.current = controller;

      try {
        const results = await fetchPlaces(query, REMOTE_FETCH_LIMIT, { signal: controller.signal });
        if (searchAbortRef.current !== controller) return;
        setRemote({ query: query.trim(), results });
        setSelectedIndex(-1);
      } catch (error) {
        if (controller.signal.aborted) return;
        setRemote({ query: query.trim(), results: [] });
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(debounceRef.current);
      searchAbortRef.current?.abort();
    };
  }, [query, fictionalWorld]);

  // All in memory already, so no network and no debounce, and only while the bar is open.
  const localPlaces = useMemo(
    () => (expanded
      ? buildLocalPlaceEntries({
        cities: placeIndex.cities,
        polities: placeIndex.polities,
        markers,
        cityRenames,
        polityOverrides,
        groups: placeIndex.groups,
        groupRecords: groups,
        units,
      })
      : NO_LOCAL_PLACES),
    [expanded, placeIndex, markers, cityRenames, polityOverrides, groups, units],
  );

  const suggestions = useMemo(() => {
    const typed = query.trim();
    // Same two-character floor the geocoder gets: one letter matches half a world.
    const local = typed.length < 2
      ? []
      : searchLocalPlaces(localPlaces, query, LOCAL_RESULT_LIMIT).map(localEntry);
    const named = new Set(local.map((entry) => entry.primary.toLowerCase()));

    // A geocoder round trip lands well after the keystroke that asked for it. Results for a prefix of what is typed are on their way to being right and stay, dimmed; anything else answers a search that is no longer on screen.
    const answered = remote.query.toLowerCase();
    const stale = answered !== typed.toLowerCase();
    const usable = answered && (!stale || typed.toLowerCase().startsWith(answered));

    const geocoded = usable
      ? remote.results
        .map((suggestion) => ({ ...remoteEntry(suggestion), stale }))
        .filter((entry) => !named.has(entry.primary.toLowerCase()))
      : [];

    return [...local, ...geocoded].slice(0, SUGGESTION_LIMIT);
  }, [localPlaces, query, remote]);

  const close = () => {
    clearTimeout(debounceRef.current);
    searchAbortRef.current?.abort();
    setExpanded(false);
    toggleRef.current?.focus();
    setQuery("");
    setStatus(null);
    setRemote(NO_REMOTE_RESULTS);
    setSelectedIndex(-1);
  };

  // On a phone, Back closes the open search rather than leaving the game.
  useBackToClose(expanded, close);

  const flyToEntry = async (entry) => {
    if (!entry) return;

    // A renamed stock place carries only its new name; the geocoder knows the old one.
    if (!Number.isFinite(entry.lng) || !Number.isFinite(entry.lat)) {
      await flyToQuery(entry.lookup || entry.primary);
      return;
    }

    const map = mapRef?.current;
    if (map && entry.bounds) {
      map.fitBounds(entry.bounds, { padding: 80, duration: reduceMotionEnabled() ? 0 : 1800, essential: true });
    } else if (map) {
      map.flyTo({
        center: [entry.lng, entry.lat],
        zoom: entry.zoom,
        duration: reduceMotionEnabled() ? 0 : 1800,
        essential: true,
      });
    }

    // The popup tracks the camera, so it can open before the flight lands. A
    // unit's card takes over from any other, as a click on the unit would.
    if (entry.payload?.source === "unit") {
      dismissRegionPopup();
      dismissFeaturePopup();
      focusUnit(entry.payload);
    } else if (entry.payload) {
      focusFeature(entry.payload);
    }

    close();
  };

  const flyToQuery = async (place) => {
    setStatus("loading");
    setRemote(NO_REMOTE_RESULTS);

    try {
      const [result] = await fetchPlaces(place, REMOTE_FETCH_LIMIT);
      if (!result) {
        setStatus("error");
        return;
      }

      await flyToEntry(remoteEntry(result));
    } catch {
      setStatus("error");
    }
  };

  const handleKeyDown = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      close();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((index) => Math.min(index + 1, suggestions.length - 1));
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((index) => Math.max(index - 1, -1));
      return;
    }

    if (event.key === "Enter") {
      commit();
    }
  };

  // Enter takes the highlighted row, else the top one, but never a row still answering an older query.
  const commit = () => {
    const highlighted = selectedIndex >= 0 ? suggestions[selectedIndex] : null;
    const target = highlighted ?? (suggestions[0]?.stale ? null : suggestions[0]);
    if (target) {
      void flyToEntry(target);
    } else if (query.trim()) {
      void flyToQuery(query.trim());
    }
  };

  const hasSuggestions = expanded && suggestions.length > 0;
  useEffect(() => {
    if (selectedIndex >= 0) resultsRef.current?.children[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const phoneBar = expanded && isMobile;
  const size = phoneBar ? PHONE_BAR_SIZE : isMobile ? "3.2rem" : isTouch ? TOUCH_SIZE : COMPACT_SIZE;
  // Up from the home indicator and in from a notch, with the dock (0 elsewhere).
  const bottom = `calc(${phoneBar ? `${DOCK_BOTTOM_REM + DOCK_HEIGHT_REM + 0.5}rem` : isMobile ? `${DOCK_BOTTOM_REM + (DOCK_HEIGHT_REM - 3.2) / 2}rem` : DOCK_BUTTON_BOTTOM} + ${SAFE_BOTTOM})`;

  const beside = besideWarRoom && !isMobile ? dock.besideWarRoomLeft : dock.besideDockLeft;
  const left = phoneBar ? `${DOCK_LEFT_REM}rem` : isMobile ? `min(${beside}, 100vw - 10rem)` : beside;
  const width = isMobile ? `calc(100vw - 1rem - ${SAFE_LEFT} - ${SAFE_RIGHT})` : "19rem";

  return (
    <Panel className="orb-search" role="search" style={{
      bottom, left: `calc(${left} + ${SAFE_LEFT})`, height: size, width: expanded ? width : size,
    }}>
      <Button quiet ref={toggleRef} className="oh-tap"
        onClick={() => {
          if (expanded) return close();
          setExpanded(true);
          // Keep the field mounted so focus happens during the tap on iOS.
          if (isTouch) inputRef.current?.focus();
        }}
        aria-expanded={expanded}
        aria-label={expanded ? "Close search" : "Search place"}
        title={expanded ? "Close" : "Search place"}
        style={{ width: size }}>
        <Icon name={expanded ? "close" : "search"} />
      </Button>

      <Field ref={inputRef} className="oh-tap-row" value={query}
        tabIndex={expanded ? 0 : -1} aria-hidden={!expanded} aria-label="Search place"
        aria-invalid={status === "error"} aria-busy={status === "loading"}
        style={expanded ? undefined : { position: "absolute", width: 1, padding: 0, opacity: 0, pointerEvents: "none" }}
        onChange={event => {
          setQuery(event.target.value);
          setStatus(null);
          setSelectedIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        placeholder={status === "error" ? "Place not found..." : "Search place..."} />

      {expanded && (
        <Button quiet className="oh-tap" onClick={commit} aria-label="Go" title="Go" disabled={!query.trim()}>
          <Icon name={status === "loading" ? "time" : "go"} />
        </Button>
      )}
      {hasSuggestions && (
        <Panel ref={resultsRef} className="orb-results" style={{
          bottom: `calc(${size} + 6px)`,
          maxHeight: `calc(${APP_HEIGHT} - ${bottom} - ${size} - 1rem)`,
        }}>
          {suggestions.map((suggestion, index) => (
            <Row key={suggestion.key} current={index === selectedIndex} disabled={suggestion.stale}
              onClick={() => void flyToEntry(suggestion)}
              onMouseDown={event => event.preventDefault()}
              onFocus={() => setSelectedIndex(index)}
              onMouseEnter={() => setSelectedIndex(index)}>
              {suggestion.icon}
              <span data-no-translate>{suggestion.primary}
                {suggestion.region && <Meta>{suggestion.region}</Meta>}
              </span>
              {suggestion.local && <Tag>In world</Tag>}
            </Row>
          ))}
        </Panel>
      )}
    </Panel>
  );
});

export { Search };
