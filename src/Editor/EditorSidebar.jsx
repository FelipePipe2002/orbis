/*!
 * Open Historia Map Editor
 * Copyright (c) 2026 Nicholas Krol - AGPL-3.0-or-later (see LICENSE).
 */

import { useState } from "react";
import Icon from "./Icon.jsx";
import { EDITOR_CARD, EDITOR_NAV, inputStyle, navButton, panelSurface, sectionLabel, toolButton } from "./editorStyles.js";
import { editorBasemapById } from "./basemaps.js";
import { useBackToClose } from "../runtime/backToClose.js";

export const SIDEBAR_WIDTH = 316;

const TOOL_GROUPS = [
  {
    label: "Select",
    tools: [
      { id: "select", icon: "select", label: "Select" },
      { id: "lasso", icon: "lasso", label: "Lasso select (drag to circle regions)", short: "Lasso" },
      { id: "pan", icon: "pan", label: "Pan" },
    ],
  },
  {
    label: "Edit",
    tools: [
      { id: "draw", icon: "split", label: "Draw region (click a border to trace along it)", short: "Draw region" },
      { id: "modify", icon: "modify", label: "Edit vertices (select regions first; snap + undo enabled)", short: "Edit vertices" },
      { id: "border", icon: "merge", label: "Shared border precision (select exactly 2 neighbouring regions)", short: "Shared border" },
      { id: "move", icon: "move", label: "Move" },
      { id: "delete", icon: "trash", label: "Delete (click a region)", short: "Delete region" },
      { id: "dissolve", icon: "eraser", label: "Delete border (merge two regions)", short: "Merge regions" },
      { id: "paint", icon: "paint", label: "Paint polity (click or drag across regions; one stroke = one undo)", short: "Paint country" },
    ],
  },
  {
    label: "On the map",
    tools: [
      { id: "feature", icon: "feature", label: "City tool (click map to add a city, click a city to edit it)", short: "City" },
      { id: "marker", icon: "pin", label: "Map feature tool (click the map to place a base, port, landmark or other feature; click one to edit it)", short: "Feature" },
      { id: "unit", icon: "unit", label: "Unit tool (click the map to place a starting unit, click a unit to edit it)", short: "Unit" },
      { id: "feature-box", icon: "boxSelect", label: "Box-select features (drag a rectangle over cities and features to select them all)", short: "Box select" },
    ],
  },
  {
    // What the scenario draws on its map for war (warGeographyDoc.js). Each draws
    // into a layer of its own and never carves the regions it is drawn over.
    label: "War map",
    tools: [
      { id: "terrain", icon: "mountain", label: "Terrain (draw an area troops cross more slowly; click an outline to pick one)", short: "Terrain" },
      { id: "fortification", icon: "wall", label: "Fortified line (draw a wall troops have to break through; click a line to pick one)", short: "Fortified line" },
      { id: "climate", icon: "climate", label: "Climate zone (draw an area with its own seasons and weather; click an outline to pick one)", short: "Climate zone" },
    ],
  },
];

const TOOLS = TOOL_GROUPS.flatMap((group) => group.tools);

const SAVE = {
  saved: { color: "var(--orb-good)", label: "All saved" },
  dirty: { color: "var(--orb-brass-bright)", label: "Unsaved changes" },
  saving: { color: "var(--orb-brass-bright)", label: "Saving…" },
  error: { color: "var(--orb-risk)", label: "Save failed" },
};

const smallIconButton = (disabled = false) => ({
  ...toolButton(false, disabled),
  minHeight: 28,
  minWidth: 28,
  padding: 0,
  borderRadius: "var(--orb-radius-in)",
});

const NavItem = ({ icon, label, value, count, active, onClick }) => (
  <button type="button" onClick={onClick} aria-pressed={active} style={navButton(active)} title={value ? `${label}: ${value}` : undefined}>
    <Icon name={icon} size={16} style={{ flexShrink: 0, opacity: active ? 1 : 0.8 }} />
    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
    {value && (
      <span style={{ maxWidth: 92, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--orb-muted)", fontSize: "var(--orb-small)", fontWeight: 600 }}>{value}</span>
    )}
    {count !== undefined && count !== null && (
      <span style={{ flexShrink: 0, minWidth: 22, padding: "1px 7px", borderRadius: "var(--orb-radius-in)", background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700, textAlign: "center" }}>
        {count}
      </span>
    )}
  </button>
);

const EditorSidebar = ({
  name,
  onNameChange,
  documents,
  search,
  activeTool,
  onToolChange,
  toolOptions = null,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onFit,
  counts,
  polityCount = 0,
  groupCount = 0,
  clipboardCount = 0,
  suggestionCount = null,
  openPanel,
  onOpenPanel,
  basemap,
  hasCustomBackground,
  onOpenBasemaps,
  detailedMapLabel = "",
  saveStatus,
  saveError = "",
  onRetrySave = null,
  scenarioDirty = false,
  actions = null,
  isMobile = false,
  mobileOpen = false,
  onMobileOpenChange,
  hidden = false,
  onHiddenChange,
  side = "right",
  onSideChange,
}) => {
  const [showPanels, setShowPanels] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useBackToClose(isMobile && mobileOpen, () => onMobileOpenChange?.(false));
  const onRight = side !== "left";
  const save = SAVE[saveStatus] || SAVE.saved;
  const basemapLabel = hasCustomBackground ? "Custom" : editorBasemapById(basemap)?.label || "";
  const tool = TOOLS.find((t) => t.id === activeTool) || null;
  const closeOnPhone = () => {
    if (isMobile) onMobileOpenChange?.(false);
  };
  const pickTool = (id) => {
    onToolChange(id);
    closeOnPhone();
  };
  const open = (panel) => {
    onOpenPanel(panel);
    closeOnPhone();
  };
  const panelGroups = [
    {
      label: "Map",
      items: [
        { id: "regions", icon: "list", label: "Regions", count: counts.regions },
        { id: "polities", icon: "flag", label: "Countries", count: polityCount },
        { id: "groups", icon: "users", label: "Groups", count: groupCount },
        { id: "types", icon: "types", label: "Region Types", count: counts.types },
        { id: "features", icon: "pin", label: "Map features", count: counts.features },
        { id: "units", icon: "unit", label: "Units", count: counts.units ?? 0 },
        { id: "war", icon: "mountain", label: "War map" },
      ],
    },
    {
      label: "View",
      items: [
        { id: "basemap", icon: "map", label: "Basemap", value: basemapLabel, run: () => onOpenBasemaps?.() },
        { id: "detailed", icon: "image", label: "Detailed map", value: detailedMapLabel, run: () => onOpenBasemaps?.() },
        { id: "layers", icon: "layers", label: "Layers" },
        { id: "reference", icon: "image", label: "Reference" },
        { id: "projection", icon: "globe", label: "Projection" },
      ],
    },
    {
      label: "Import",
      items: [
        ...(suggestionCount !== null ? [{ id: "suggestions", icon: "review", label: "Suggested changes", count: suggestionCount }] : []),
        { id: "province-import", icon: "upload", label: "Import Map" },
        { id: "clipboard", icon: "copy", label: "Clipboard", count: clipboardCount },
      ],
    },
  ];

  const sidebar = (
    <aside className="cartography-dock"
      style={{
        position: "fixed",
        top: 0,
        [onRight ? "right" : "left"]: 0,
        bottom: 0,
        width: isMobile ? "min(300px, 88vw)" : SIDEBAR_WIDTH,
        display: "flex",
        flexDirection: "column",
        background: EDITOR_NAV,
        [onRight ? "borderLeft" : "borderRight"]: "1px solid var(--orb-line)",
        boxShadow: isMobile ? "var(--orb-shadow)" : "none",
        color: "var(--orb-text)",
        fontFamily: "var(--orb-body)",
        zIndex: isMobile ? 50 : 34,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "14px 12px 12px", borderBottom: "1px solid var(--orb-line-soft)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, flexShrink: 0, borderRadius: "var(--orb-radius-in)", background: "var(--orb-panel)", border: "1px solid var(--orb-line-soft)" }}>
            <Icon name="map" size={20} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...sectionLabel, fontSize: "var(--orb-meta)", marginBottom: 3 }}>Map name</div>
            <input
              value={name || ""}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Untitled Map"
              style={{ ...inputStyle, padding: "4px 7px", borderRadius: "var(--orb-radius-in)", fontSize: "var(--orb-base)", fontWeight: 700, letterSpacing: "-0.01em" }}
            />
          </div>
          <div style={{ position: "relative", flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setSettingsOpen((was) => !was)}
              title="Settings"
              aria-label="Settings"
              aria-expanded={settingsOpen}
              style={{ ...toolButton(settingsOpen, false), height: 32, minWidth: 32, padding: 0, borderRadius: "var(--orb-radius-in)" }}
            >
              <Icon name="settings" size={16} />
            </button>
            {settingsOpen && (
              <div style={{ ...panelSurface, position: "absolute", top: "calc(100% + 6px)", [onRight ? "right" : "left"]: 0, zIndex: 60, width: 200, padding: 10, display: "flex", flexDirection: "column", gap: 7 }}>
                <span style={{ ...sectionLabel, fontSize: "var(--orb-meta)" }}>Side</span>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                  {[["left", "Left"], ["right", "Right"]].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={(value === "right") === onRight}
                      onClick={() => {
                        onSideChange?.(value);
                        setSettingsOpen(false);
                      }}
                      style={{ ...toolButton((value === "right") === onRight, false), height: 32, fontSize: "var(--orb-small)" }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {documents}
          {search}
        </div>
      </div>

      <div className="cartography-tabs">
        <button type="button" onClick={() => setShowPanels(false)} aria-pressed={!showPanels}>Tools</button>
        <button type="button" onClick={() => setShowPanels(true)} aria-pressed={showPanels}>Panels</button>
      </div>
      <div className="cartography-list" key={String(showPanels)}>
        {!showPanels ? (
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={sectionLabel}>Map tools</span>
            <span style={{ display: "flex", gap: 4 }}>
              <button type="button" title="Undo" aria-label="Undo" disabled={!canUndo} onClick={onUndo} style={smallIconButton(!canUndo)}>
                <Icon name="undo" size={15} />
              </button>
              <button type="button" title="Redo" aria-label="Redo" disabled={!canRedo} onClick={onRedo} style={smallIconButton(!canRedo)}>
                <Icon name="redo" size={15} />
              </button>
              <button type="button" title="Fit to data" aria-label="Fit to data" onClick={onFit} style={smallIconButton()}>
                <Icon name="fit" size={15} />
              </button>
            </span>
          </div>
          {tool && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 11px", borderRadius: "var(--orb-radius-in)", background: EDITOR_CARD, border: "1px solid var(--orb-line-soft)", fontSize: "var(--orb-small)", lineHeight: 1.4 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                <Icon name={tool.icon} size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontWeight: 700, color: "var(--orb-text)" }}>{tool.label}</span>
              </div>
              {toolOptions}
            </div>
          )}
          {TOOL_GROUPS.map((group) => (
            <div key={group.label} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              <span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", fontWeight: 600 }}>{group.label}</span>
              <div className="cartography-tools">
                {group.tools.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.label}
                    aria-label={t.label}
                    aria-pressed={activeTool === t.id}
                    onClick={() => pickTool(t.id)}
                    style={{ ...toolButton(activeTool === t.id, false), minWidth: 0, justifyContent: "flex-start", padding: "6px 8px" }}
                  >
                    <Icon name={t.icon} size={16} style={{ flexShrink: 0 }} />
                    <span>{t.short || t.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
        ) : (
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {panelGroups.map((group) => (
            <div key={group.label} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", fontWeight: 600, marginBottom: 3 }}>{group.label}</span>
              {group.items.map((item) => (
                <NavItem
                  key={item.id}
                  icon={item.icon}
                  label={item.label}
                  value={item.value}
                  count={item.count}
                  active={!item.run && openPanel === item.id}
                  onClick={() => {
                    if (item.run) {
                      item.run();
                      closeOnPhone();
                    } else {
                      open(item.id);
                    }
                  }}
                />
              ))}
            </div>
          ))}
        </section>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 9, padding: "12px", borderTop: "1px solid var(--orb-line-soft)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: "var(--orb-small)" }}>
          {saveStatus === "error" && onRetrySave ? (
            // A failed save says why and is its own Retry: the only other way was
            // the Documents menu's Save now, which nothing pointed to.
            <button
              type="button"
              onClick={onRetrySave}
              title={saveError ? `Save failed: ${saveError}. Click to try again.` : "Save failed. Click to try again."}
              style={{ display: "inline-flex", alignItems: "center", gap: 7, maxWidth: "100%", minWidth: 0, padding: 0, background: "transparent", border: "none", color: "inherit", fontSize: "var(--orb-small)", cursor: "pointer" }}
            >
              <span style={{ flex: "0 0 auto", width: 9, height: 9, borderRadius: "var(--orb-radius-in)", background: save.color }} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textDecoration: "underline" }}>
                {saveError ? `Save failed: ${saveError} — Retry` : "Save failed — Retry"}
              </span>
            </button>
          ) : (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "var(--orb-text)" }}>
              <span style={{ width: 9, height: 9, borderRadius: "var(--orb-radius-in)", background: save.color }} />
              {saveStatus === "saved" && scenarioDirty ? "Draft saved" : save.label}
            </span>
          )}
          {scenarioDirty && (
            <span
              title="The editor document may be autosaved, but these changes have not yet been written into the scenario."
              style={{ marginLeft: "auto", padding: "3px 8px", borderRadius: "var(--orb-radius-in)", border: "1px solid var(--orb-line-chosen)", background: "var(--orb-watch-bg)", color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)", fontWeight: 700 }}
            >
              Scenario unsaved
            </span>
          )}
        </div>
        {actions}
      </div>
    </aside>
  );

  const tab = (
    <button
      type="button"
      onClick={() => onHiddenChange?.(!hidden)}
      title={hidden ? "Show" : "Hide"}
      aria-label={hidden ? "Show" : "Hide"}
      aria-expanded={!hidden}
      style={{
        position: "fixed",
        top: "50%",
        [onRight ? "right" : "left"]: hidden ? 0 : SIDEBAR_WIDTH - 1,
        transform: "translateY(-50%)",
        zIndex: 34,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: 20,
        height: 64,
        padding: 0,
        background: EDITOR_NAV,
        border: "1px solid var(--orb-line-soft)",
        [onRight ? "borderRight" : "borderLeft"]: "none",
        borderRadius: onRight ? "var(--orb-radius-in)" : "var(--orb-radius-in)",
        boxShadow: onRight ? "var(--orb-shadow)" : "var(--orb-shadow)",
        color: "var(--orb-text)",
        cursor: "pointer",
      }}
    >
      <Icon name={hidden === onRight ? "chevronLeft" : "chevronRight"} size={15} />
    </button>
  );

  if (!isMobile) {
    return (
      <>
        {!hidden && sidebar}
        {tab}
      </>
    );
  }
  return (
    <>
      <div style={{ position: "fixed", bottom: 16, [onRight ? "right" : "left"]: 12, zIndex: 40, display: "flex", flexDirection: onRight ? "row-reverse" : "row", gap: 6 }}>
        <button
          type="button"
          onClick={() => onMobileOpenChange?.(true)}
          title="Tools"
          aria-label="Tools"
          style={{ ...panelSurface, display: "flex", alignItems: "center", gap: 6, height: 40, padding: "0 12px", cursor: "pointer" }}
        >
          <Icon name="menu" size={18} />
          {tool && <Icon name={tool.icon} size={17} style={{ opacity: 0.8 }} />}
        </button>
        <button type="button" title="Undo" aria-label="Undo" disabled={!canUndo} onClick={onUndo} style={{ ...smallIconButton(!canUndo), ...panelSurface, height: 40, minWidth: 40, borderRadius: "var(--orb-radius-in)", color: canUndo ? "var(--orb-text)" : "var(--orb-muted)" }}>
          <Icon name="undo" size={17} />
        </button>
        <button type="button" title="Redo" aria-label="Redo" disabled={!canRedo} onClick={onRedo} style={{ ...smallIconButton(!canRedo), ...panelSurface, height: 40, minWidth: 40, borderRadius: "var(--orb-radius-in)", color: canRedo ? "var(--orb-text)" : "var(--orb-muted)" }}>
          <Icon name="redo" size={17} />
        </button>
      </div>
      {mobileOpen && (
        <>
          <div onClick={() => onMobileOpenChange?.(false)} style={{ position: "fixed", inset: 0, background: "var(--orb-sunken)", zIndex: 49 }} />
          {sidebar}
        </>
      )}
    </>
  );
};

export default EditorSidebar;
