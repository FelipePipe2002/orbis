/*! Open Historia — picking a model from a local server's own list © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A local server (Local AI Studio, Ollama, LM Studio) knows the names of its
// models, and a player should not have to type one. Shown under the Model field
// in Settings and in the start-of-game setup, for an address on the player's
// own machine or network only: a hosted gateway is not asked anything until a
// call is made. The Model field stays, since a server may not list its models.
import React, { useEffect, useId, useState } from "react";
import { endpointIsLocal } from "../AI/localEndpoint.js";

// The address and key are saved on every keystroke; ask once typing stops.
const TYPING_PAUSE_MS = 600;

const failureText = (error) => (error?.status === 401 || error?.status === 403
  ? "The server refused the API key. Check the key in the server's settings."
  : "Could not get the model list. Check that the server is running and the address is right.");

export const ServerModelPicker = ({ endpoint = "", apiKey = "", value = "", onChange, styles = {} }) => {
  const id = useId();
  const [round, setRound] = useState(0);
  const [found, setFound] = useState({ state: "loading", models: [], message: "" });
  const local = endpointIsLocal(endpoint);

  useEffect(() => {
    if (!local) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setFound({ state: "loading", models: [], message: "" });
      try {
        // Loaded when needed: the AI stack stays out of this screen's bundle.
        const { listServerChatModels } = await import("../AI/main.jsx");
        const models = await listServerChatModels({ endpoint, apiKey, signal: controller.signal });
        if (!controller.signal.aborted) setFound({ state: "ready", models, message: models.length ? "" : "The server lists no chat models." });
      } catch (error) {
        if (!controller.signal.aborted) setFound({ state: "failed", models: [], message: failureText(error) });
      }
    }, TYPING_PAUSE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [local, endpoint, apiKey, round]);

  if (!local) return null;
  const { state, models, message } = found;
  const listed = models.some((model) => model.id === value);
  return (
    <div style={styles.field} data-server-models={state}>
      <label htmlFor={id} style={styles.label}>Models on this server</label>
      <div style={{ display: "flex", gap: "0.4rem" }}>
        <select
          id={id}
          value={listed ? value : ""}
          disabled={!models.length}
          onChange={(event) => onChange(event.target.value)}
          style={{ ...styles.input, cursor: models.length ? "pointer" : "default", flex: 1, minWidth: 0 }}
        >
          <option value="" disabled style={{ color: "var(--orb-text)" }}>{state === "loading" ? "Looking for models…" : "Choose a model"}</option>
          {models.map((model) => (
            <option key={model.id} value={model.id} data-no-translate style={{ color: "var(--orb-text)" }}>{model.loaded ? `${model.id} ●` : model.id}</option>
          ))}
        </select>
        <button type="button" className="oh-tap-row" onClick={() => setRound((current) => current + 1)} style={{ ...styles.button, flexShrink: 0 }}>Refresh</button>
      </div>
      {(message || models.some((model) => model.loaded)) && (
        <div role="status" style={styles.helper}>{message || "The model marked ● is loaded now."}</div>
      )}
    </div>
  );
};

export default ServerModelPicker;
