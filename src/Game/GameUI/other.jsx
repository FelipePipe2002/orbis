/*! Open Historia — portions (mobile country/date row) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { Tool } from "./orbis/Frame.jsx";
import { Letter } from "./orbis/parts.jsx";
import React, { memo, useEffect, useState } from "react";
import { JSON_URLS, getNationFlags } from "../../runtime/assets.js";
import { isPolityLandless, readWorldState } from "../../runtime/gameState.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { SAFE_BOTTOM } from "../../runtime/mobileUi.js";
import { useCountryDisplayName } from "../../runtime/polityNames.js";
import { bundledFlagUrl, flagImageUrlFromGid } from "../../runtime/countryFlags.js";
import { resolveChosenPolityFlag, resolvePolityFlag } from "../../runtime/polityFlags.js";
import { useLibraryState } from "../../runtime/library.js";

// dockStyle places the standalone badge beside the advisor drawer (main.jsx).
const DEFAULT_DOCK_STYLE = { right: "0.5rem" };

const Other = memo(function Other({ dockStyle = DEFAULT_DOCK_STYLE, active = false, onToggle = null, personName = "" }) {
    const { activeGame } = useLibraryState();
    const activeGameId = String(activeGame?.id || "");
    const activeGameCountry = String(activeGame?.country || "").trim();
    const [country, setCountry] = useState(() => activeGameCountry || null);
    // A LANDLESS player is a stateless actor (a person, a movement, a
    // government-in-exile) whose game.country may still resolve to a real ISO
    // code — but they are NOT that country, so the badge must not borrow its
    // flag. Neutral placeholder instead. Refreshed on the same 5s cadence as the
    // stats pane so gaining/losing all territory flips the badge within a poll.
    const [landless, setLandless] = useState(false);
    const [worldState, setWorldState] = useState(null);
    const [flagCatalog, setFlagCatalog] = useState({});
    const [imageFailed, setImageFailed] = useState(false);
    const isMobile = useIsMobile();
    // The player sees the FULL country name in the tooltip, never the code.
    const displayName = useCountryDisplayName(country);

    useEffect(() => {
        let cancelled = false;
        const liveCountry = { current: activeGameCountry };
        const liveWorld = { current: null };

        // The library store owns which campaign is active. Using cached game.json here
        // meant a campaign switch could leave this one badge stuck on the previous
        // player's polity even while every other UI surface had already moved on.
        if (activeGameCountry) {
            setCountry((current) => current === activeGameCountry ? current : activeGameCountry);
        }
        setWorldState(null);
        setLandless(false);
        setImageFailed(false);

        const apply = () => {
            if (cancelled) return;
            const code = liveCountry.current;
            setCountry((current) => current === code ? current : code);
            if (liveWorld.current) {
                const next = isPolityLandless(liveWorld.current, code);
                setLandless((current) => current === next ? current : next);
            }
        };

        Promise.all([
            // One forced refresh on campaign activation is cheap and prevents the new
            // polity from being paired with the previous campaign's world/flag state.
            readWorldState({ force: true }),
            getNationFlags().catch(() => ({})),
        ])
            .then(([world, flags]) => {
                liveWorld.current = world;
                setWorldState(world || null);
                setFlagCatalog(flags || {});
                apply();
            })
            .catch((err) => {
                if (!cancelled) console.error("Failed to load player badge state:", err);
            });

        const onGameUpdated = (event) => {
            liveCountry.current = event?.detail?.game?.country || liveCountry.current;
            apply();
        };
        const onWorldUpdated = (event) => {
            liveWorld.current = event?.detail?.world || liveWorld.current;
            setWorldState(liveWorld.current || null);
            apply();
        };
        const onRuntimeUpdated = (event) => {
            if (event?.detail?.url === JSON_URLS.flags && event?.detail?.value) {
                setFlagCatalog(event.detail.value);
                setImageFailed(false);
            }
        };

        window.addEventListener("oh:game-updated", onGameUpdated);
        window.addEventListener("oh:world-updated", onWorldUpdated);
        window.addEventListener("oh:runtime-json-updated", onRuntimeUpdated);
        return () => {
            cancelled = true;
            window.removeEventListener("oh:game-updated", onGameUpdated);
            window.removeEventListener("oh:world-updated", onWorldUpdated);
            window.removeEventListener("oh:runtime-json-updated", onRuntimeUpdated);
        };
    }, [activeGameCountry, activeGameId]);

    useEffect(() => {
        setImageFailed(false);
    }, [country]);

    // Hidden on phones, where it would cover the date: there the country name
    // in the date widget opens the drawer (time.jsx).
    if (isMobile || !country) return null;

    // Landless → only a flag chosen for the polity (a new faction's or group's),
    // never the code-derived country flag; without one, fall through to the
    // first letter of its name.
    const flagArgs = {
        polity: { polityKey: country, code: country, name: displayName || country },
        world: worldState || {},
        flags: flagCatalog || {},
    };
    const resolvedFlag = landless ? resolveChosenPolityFlag(flagArgs) : resolvePolityFlag(flagArgs);
    const flagUrl = landless ? resolvedFlag.imageUrl : (resolvedFlag?.imageUrl || flagImageUrlFromGid(country));
    return (
        <Tool
          className="orb-right orb-country"
          label={personName ? "Myself" : "Country"}
          title={personName ? "Myself" : `${displayName} · Open country panel`}
          aria-label={personName ? "Myself" : `Open ${displayName} country panel`}
          aria-expanded={active}
          data-oh-theme-hud=""
          onClick={onToggle}
          style={{ ...dockStyle, bottom: `calc(7.25rem + ${SAFE_BOTTOM})` }}
        >
          <Letter name={personName || displayName || country}>
            {!personName && flagUrl && !imageFailed ? (
              <img src={bundledFlagUrl(flagUrl)} alt={displayName} onError={() => setImageFailed(true)} />
            ) : null}
          </Letter>
        </Tool>
    );
});

export { Other };
