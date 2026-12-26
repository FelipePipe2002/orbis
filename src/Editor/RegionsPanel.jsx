/*!
 * Open Historia Map Editor
 * Copyright (c) 2026 Nicholas Krol - AGPL-3.0-or-later (see LICENSE).
 */

// Searchable region list. Matches by name / id / owner, and by the owner's
// display name and aliases (regionSearch.js); clicking a row selects the region
// and zooms to it. Backed by the OL source via the map API.

import { useEffect, useMemo, useState } from "react";
import Panel from "./Panel.jsx";
import Icon from "./Icon.jsx";
import { inputStyle } from "./editorStyles.js";
import { polityDisplayName } from "./regionSearch.js";

const RegionsPanel = ({ api, polities, selection, setSelection, onClose }) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const selectedSet = useMemo(() => new Set(selection), [selection]);

  useEffect(() => {
    if (!api) return;
    setResults(api.queryRegions(query, 300, { polities }));
  }, [api, polities, query, selection]);

  return (
    <Panel title="Regions" icon="list" onClose={onClose} width={330}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <Icon name="search" size={15} style={{ opacity: 0.6 }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, code, owner…"
          style={{ ...inputStyle, padding: "6px 8px" }}
          autoFocus
        />
      </div>
      <div style={{ fontSize: "var(--orb-small)", color: "var(--orb-muted)" }}>
        {results.length}{results.length >= 300 ? "+" : ""} shown
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
        {results.map((r) => {
          const active = selectedSet.has(r.id);
          return (
            <button
              key={r.id}
              onClick={() => {
                setSelection([r.id]);
                api?.zoomToRegion(r.id);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                textAlign: "start",
                padding: "6px 8px",
                borderRadius: "var(--orb-radius-in)",
                border: active ? "1px solid var(--orb-line)" : "1px solid transparent",
                background: active ? "var(--orb-sunken)" : "var(--orb-raised)",
                color: "var(--orb-text)",
                cursor: "pointer",
              }}
            >
              <span style={{ flex: 1, overflow: "hidden" }}>
                <div style={{ fontSize: "var(--orb-base)", fontWeight: 600, whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }}>
                  {r.name || r.id}
                </div>
                <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>
                  {r.id} · {polityDisplayName(polities, r.owner) || "unowned"}
                </div>
              </span>
            </button>
          );
        })}
      </div>
    </Panel>
  );
};

export default RegionsPanel;
