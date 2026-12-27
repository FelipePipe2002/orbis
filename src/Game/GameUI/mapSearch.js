/*! Orbis — choosing a place on the map, AGPL-3.0-or-later (see LICENSE). */
import { searchLocalPlaces } from "../../runtime/placeSearch.js";

const located = place => Number.isFinite(place.lng) && Number.isFinite(place.lat);
const LOCAL_LIMIT = 4;
const TOTAL_LIMIT = 7;
const NO_MATCH = "No match. Try a shorter name or another spelling.";

// Keep keyboard, pointer and Go on the same set of answers. A country
// renamed on the stock map may need its former name looked up online.
// Never take that path on a fictional map, even on an explicit Enter.
export const mapSearchRows = (places, query, remote, localOnly, toLocalRow) => {
  const name = query.trim();
  if (name.length < 2) return [];
  const local = searchLocalPlaces(localOnly ? places.filter(located) : places, name, LOCAL_LIMIT).map(toLocalRow);
  if (localOnly || remote.query.toLowerCase() !== name.toLowerCase()) return local;
  const names = new Set(local.map(row => row.primary.toLowerCase()));
  const online = remote.results.filter(row => !names.has(row.primary.toLowerCase()));
  return [...local, ...online].slice(0, TOTAL_LIMIT);
};

export const mapSearchHint = ({ query, status, count, localOnly, answered }) => {
  if (query.trim().length < 2) return "Type at least two characters. Try a city, country or unit.";
  if (status === "offline") return "Online search is unavailable. Try again.";
  if (status === "missing") return NO_MATCH;
  if (status === "loading") return "Finding the place on the map…";
  if (count) return "";
  if (!localOnly && !answered) return "Searching…";
  return NO_MATCH;
};

// Only the last request may move the camera or report failure. A player
// might have already closed Search or selected an in-world match.
export const createMapLookup = fetchRows => {
  let active;
  const cancel = () => active?.abort();
  const run = async (query, receive, fail) => {
    cancel();
    const controller = new AbortController();
    active = controller;
    const { signal } = controller;
    let rows;
    try {
      rows = await fetchRows(query, signal);
    } catch {
      if (!signal.aborted) fail();
      return;
    }
    if (!signal.aborted) receive(rows.filter(located));
  };
  return { cancel, run };
};
