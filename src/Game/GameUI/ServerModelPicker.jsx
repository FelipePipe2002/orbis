/*! Open Historia — picking a model from a local server's own list © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A local server (Local AI Studio, Ollama, LM Studio) knows the names of its
// models, and a player should not have to type one. Shown under the Model field
// in Settings and in the start-of-game setup. Only local endpoints load
// automatically. Z.ai lists models only on an explicit request with a key.
import React, { useEffect, useId, useRef, useState } from "react";
import { endpointIsLocal } from "../AI/localEndpoint.js";
import { ZAI_KEYS_URL } from "../AI/providerConfig.js";

export const ZaiKeyHelp = ({ style }) => (
  <div style={style}>
    <div>Use a Z.ai Standard API key. Requests use your API balance. GLM-5.3-Flash always thinks, even when reasoning is off.</div>
    <a href={ZAI_KEYS_URL} target="_blank" rel="noopener noreferrer" style={{ color: "var(--orb-brass-lit)" }}>
      Get a Standard API key from Z.ai ↗
    </a>
  </div>
);

// The address and key are saved on every keystroke; ask once typing stops.
const TYPING_PAUSE_MS = 600;

const failureText = (error) => (error?.status === 401 || error?.status === 403
  ? "The server refused the API key. Check the key in the server's settings."
  : "Could not get the model list. Check that the server is running and the address is right.");

const idle = { state: "idle", models: [], message: "" };
const loading = { state: "loading", models: [], message: "" };
const loadModels = async (options, setFound) => {
  const { signal } = options;
  setFound(loading);
  try {
    const { listServerChatModels } = await import("../AI/main.jsx");
    if (signal.aborted) return;
    const models = await listServerChatModels(options);
    if (!signal.aborted) setFound({ state: "ready", models, message: models.length ? "" : "The server lists no chat models." });
  } catch (error) {
    if (!signal.aborted) setFound({ state: "failed", models: [], message: error?.zaiNetwork ? error.message : failureText(error) });
  }
};

export const ServerModelPicker = ({ provider = "openai-compatible", endpoint = "", apiKey = "", value = "", onChange, styles = {} }) => {
  const id = useId();
  const [round, setRound] = useState(0);
  const zai = provider === "zai";
  const [found, setFound] = useState(zai ? idle : loading);
  // The model list belongs to the account that requested it. A key edit
  // hides the previous list immediately and aborts any request in flight.
  const [requestedKey, setRequestedKey] = useState("");
  if (zai && requestedKey && requestedKey !== apiKey) {
    setRequestedKey("");
    setFound(idle);
  }
  const local = !zai && endpointIsLocal(endpoint);
  const pending = useRef(null);

  useEffect(() => {
    if (zai) return () => pending.current?.abort();
    if (!local) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => loadModels({ endpoint, apiKey, signal: controller.signal }, setFound), TYPING_PAUSE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [local, zai, endpoint, apiKey, round]);

  if (!local && !zai) return null;
  const { state, models, message } = found;
  const listed = models.some((model) => model.id === value);
  const refresh = () => {
    if (!zai) return setRound(current => current + 1);
    if (!apiKey.trim()) return;
    setRequestedKey(apiKey);
    pending.current?.abort();
    pending.current = new AbortController();
    void loadModels({ provider, apiKey, signal: pending.current.signal }, setFound);
  };
  if (zai && state === "idle") return (
    <div style={styles.field} data-server-models={state}>
      <button type="button" className="oh-tap-row" onClick={refresh} style={styles.button} disabled={!apiKey.trim()}>Load models from Z.ai</button>
    </div>
  );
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
        <button type="button" className="oh-tap-row" onClick={refresh} disabled={zai && (!apiKey.trim() || state === "loading")} style={{ ...styles.button, flexShrink: 0 }}>Refresh</button>
      </div>
      {local && state === "ready" && models.length > 0 && value?.trim() && !listed && (
        <div role="status" style={styles.helper}>This server does not list the saved model. Choose a model above or refresh after installing it.</div>
      )}
      {(message || models.some((model) => model.loaded)) && (
        <div role="status" style={styles.helper}>{message || "The model marked ● is loaded now."}</div>
      )}
    </div>
  );
};

export default ServerModelPicker;
