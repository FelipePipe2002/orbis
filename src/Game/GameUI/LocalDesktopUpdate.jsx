/*! Orbis — updates from the Windows checkout, AGPL-3.0-or-later (see LICENSE). */
import { useEffect, useState } from "react";
import { Button, Icon } from "./orbis/parts.jsx";
import { hasEnteredGame } from "../../runtime/gameEntry.js";

const request = (action) => fetch("/api/app-update/" + action, {
  method: action === "status" ? "GET" : "POST",
  cache: "no-store",
  headers: { "X-Orbis-Local": "1" },
});

// A game remains loaded behind the menu after Exit Game. Its unsent messages
// and other drafts are still there. Only an untouched session can auto-restart.
export default function LocalDesktopUpdate({ gameEntered }) {
  const [state, setState] = useState("idle");
  useEffect(() => {
    let closed = false, timer;
    const poll = async () => {
      try {
        const status = await (await request("status")).json();
        if (!closed) setState(status.local ? status.state : "idle");
      } catch { /* The server is restarting or temporarily unavailable. */ }
      if (!closed) timer = setTimeout(poll, 2500);
    };
    poll();
    return () => { closed = true; clearTimeout(timer); };
  }, []);

  const apply = async (action) => {
    setState("idle");
    try {
      const response = await request(action);
      if (!response.ok && response.status !== 409) setState("error");
    } catch { /* Restart can close the connection before the response arrives. */ }
  };
  useEffect(() => {
    if (state !== "ready" || gameEntered) return;
    let timer;
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (hasEnteredGame()) return;
        if (!/^#\/(games|scenarios)$/.test(location.hash) ||
            document.querySelector('.oh-setup, [role="dialog"], [role="menu"], [aria-busy="true"], :focus:is(input,textarea,select,[contenteditable])')) {
          wait();
          return;
        }
        apply("restart");
      }, 8000);
    };
    const activity = ["pointerdown", "keydown", "input", "wheel"];
    for (const event of activity) window.addEventListener(event, wait, true);
    wait();
    return () => {
      for (const event of activity) window.removeEventListener(event, wait, true);
      clearTimeout(timer);
    };
  }, [state, gameEntered]);

  if (state === "idle") return null;
  return (
    <div role="status" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", padding: "0.65rem 1.6rem",
      background: "var(--orb-raised)", borderBottom: "1px solid var(--orb-line-chosen)", color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)" }}>
      <Icon name="refresh" />
      {state === "building" && <span>Preparing an update in the background. You can keep playing.</span>}
      {state === "restarting" && <span>Restarting Orbis…</span>}
      {state === "error" && <>
        <span>Orbis couldn’t prepare the update. You can keep playing this version.</span>
        <Button onClick={() => apply("download")}>Try again</Button>
      </>}
      {state === "ready" && <>
        <span>{gameEntered ? "Update ready. Save your game before restarting." : "Update ready. Orbis will restart when this menu is idle."}</span>
        <Button onClick={() => {
          if (!hasEnteredGame() || window.confirm("Restart Orbis? Unsaved changes and unsent messages will be lost.")) apply("restart");
        }}>Restart now</Button>
      </>}
    </div>
  );
}
