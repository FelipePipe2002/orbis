/*! Orbis — in-game help, AGPL-3.0-or-later (see LICENSE). */
import { createContext, useContext } from "react";
import { Button, Icon } from "./orbis/parts.jsx";

export const GuideContext = createContext(null);
// A walkthrough shows a real panel without making it the player's active
// screen. Passive previews must not prepare missing data or advance play.
export const GuidePreview = createContext(null);

// A few of the panels are also embedded outside a game. Only an actual
// game can open the guide and take the player to the panel it describes.
export function GuideButton({ topic = "actions" }) {
    const open = useContext(GuideContext);
    return open && (
        <Button quiet className="oh-tap orb-help" title="How to play" aria-label="How to play"
            data-guide-control="shared-help" aria-haspopup="dialog" onClick={() => open(topic)}>
            <Icon name="help" />
        </Button>
    );
}
