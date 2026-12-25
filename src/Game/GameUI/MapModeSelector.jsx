/*! Open Historia — Map Mode Selector & Legend © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { ModeSwitch } from "./orbis/Frame.jsx";
import React, { memo, useState } from "react";
import { MAP_SETTING_KEYS, setMapSettingValue, useMapSettingValue } from "../../runtime/mapSettings.js";
import { DIPLO_COLORS } from "../../runtime/diplomaticStance.js";

const DEFAULT_DOCK_STYLE = { right: "0.5rem" };

const LEGEND_ITEMS = [
  { label: "You", color: DIPLO_COLORS.player },
  { label: "Puppets", color: DIPLO_COLORS.puppet },
  { label: "Allies", color: DIPLO_COLORS.ally },
  { label: "Friendly / Trade", color: DIPLO_COLORS.friendly },
  { label: "Hostile", color: DIPLO_COLORS.hostile },
  { label: "At War", color: DIPLO_COLORS.enemy },
  { label: "Neutral", color: DIPLO_COLORS.neutral },
];

export const MapModeSelector = memo(function MapModeSelector({ dockStyle = DEFAULT_DOCK_STYLE }) {
  const isMobile = useIsMobile();
  const mapMode = useMapSettingValue(MAP_SETTING_KEYS.mapMode, "political");
  const [showLegend, setShowLegend] = useState(true);
  return (
    <ModeSwitch
      dockStyle={dockStyle}
      isMobile={isMobile}
      isDiplo={mapMode === "diplomatic"}
      setMode={mode => setMapSettingValue(MAP_SETTING_KEYS.mapMode, mode)}
      showLegend={showLegend}
      setShowLegend={setShowLegend}
      items={LEGEND_ITEMS}
    />
  );
});

export default MapModeSelector;
