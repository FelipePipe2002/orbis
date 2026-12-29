/*! Open Historia — shared and per-role models in Settings © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import React, { useEffect, useState } from "react";
import { Icon } from "./orbis/parts.jsx";
import {
  AI_TASK_ROUTING, MODEL_ROLES, connectionDisplayName,
  getTaskPick, localModelServer, setRoleModel,
} from "../AI/providerConfig.js";

const labels = {
  default: "Shared default",
  character: "Character game",
  government: "Government game",
  advisor: "Advisor",
  diplomacy: "Diplomacy",
  scenes: "Scenes",
  gameMaster: "Game Master",
  translation: "Translation",
};

// One effect per local connection. Typing in its editor cancels the previous
// discovery. Neither the status timer nor changing a role refetches the list.
function DiscoverModels({ connection: { id, provider, endpoint, apiKey }, refresh, setResults }) {
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const publish = value => {
      if (!signal.aborted) setResults(previous => ({ ...previous, [id]: value }));
    };
    const timer = setTimeout(async () => {
      try {
        const { listServerModels } = await import("../AI/main.jsx");
        if (!signal.aborted) publish(await listServerModels({ provider, endpoint, apiKey, signal }));
      } catch {
        publish({ failed: true });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
      setResults(previous => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
    };
  }, [id, provider, endpoint, apiKey, refresh, setResults]);
  return null;
}

const sameChoice = (left, right) => left === right || Boolean(left && right && (
  left.entryId ? left.entryId === right.entryId
    : left.model && left.model === right.model && left.connectionId === right.connectionId
));

function ModelSelect({ role, kind, options, value, shared, placeholder, results }) {
  const title = kind === "chat" ? "Chat model" : "Memory model";
  const inherited = role !== "default";
  const rows = [{ choice: null, label: inherited ? "Use shared default" : placeholder }, ...options];
  let index = value ? rows.findIndex(row => sameChoice(value, row.choice)) : 0;
  if (index < 0) {
    // Keep a saved model visible while the server is offline or starting.
    index = rows.push({ choice: value, label: value.model || "Unavailable model" }) - 1;
  }
  const selected = rows[index];
  const { connectionId, model } = selected.choice ?? {};
  const listed = results[connectionId]?.[kind === "chat" ? "chat" : "embeddings"];
  const missing = model && listed && !listed.some(item => item.id === model);
  const effective = index === 0 && inherited ? options.find(row => sameChoice(shared, row.choice))?.label || shared?.model || placeholder : selected.label;
  const severalServers = new Set(options.map(row => row.server).filter(Boolean)).size > 1;
  const text = row => severalServers && row.server ? `${row.label} · ${row.server}` : row.label;
  // Keep the keyboard and mobile picker native. The visible copy can wrap
  // long file names, including suffixes that distinguish two quantizations.
  return <label className="role-choice">
    <span className="role-field">{title}</span>
    <span className="role-picker">
      <select aria-label={`${labels[role]} · ${title}`} title={effective} value={index}
        data-inherit={inherited && index === 0 ? "" : undefined}
        onChange={event => setRoleModel(role, kind, rows[Number(event.target.value)].choice)}>
        {rows.map((row, i) => <option key={i} value={i} data-no-translate={row.server ? "" : undefined}>{text(row)}</option>)}
      </select>
      <span className="role-value" aria-hidden="true">
        <span data-no-translate={selected.server ? "" : undefined}>{text(selected)}</span>
        <Icon name="down" />
      </span>
    </span>
    {missing && <small role="status">This server does not list this model.</small>}
  </label>;
}

export function ModelRoles({ entries, connections, settings, onAdvanced }) {
  const [results, setResults] = useState({});
  const [refresh, setRefresh] = useState(0);
  const [more, setMore] = useState(false);
  const saved = entries.filter(entry => entry.resolved);
  const local = connections.filter(localModelServer);
  const servers = local.map(({ id }) => results[id]);
  const chat = saved.map(entry => ({
    // Match a role selected from discovery even after that same model
    // replaces a removed model in the list. Saving a list pick keeps only its id.
    choice: { entryId: entry.id, connectionId: entry.connectionId, model: entry.resolved.model },
    label: entry.resolved.model || "Server default", server: entry.resolved.connectionName,
  }));
  const embedding = [
    { choice: "auto", label: "Automatic" },
    { choice: "builtin", label: "Built into Orbis" },
  ];
  for (const connection of local) {
    const server = connectionDisplayName(connection);
    const models = results[connection.id];
    const add = (list, model) => list.push({ choice: { connectionId: connection.id, model }, label: model, server });
    for (const { id } of models?.chat ?? []) {
      if (!saved.some(entry => entry.connectionId === connection.id && entry.resolved.model === id)) add(chat, id);
    }
    for (const { id } of models?.embeddings ?? []) add(embedding, id);
  }
  const hasTaskPicks = AI_TASK_ROUTING.some(({ key }) => {
    const id = getTaskPick(key);
    return id && saved.some(entry => entry.id === id);
  });
  if (!saved.length) return <p>Add a model under Models below to start choosing by role.</p>;
  const extra = MODEL_ROLES.slice(4);
  const hasExtra = extra.some(role => settings[role].chat || settings[role].embedding);
  const row = role => <div key={role} className="model-role" data-role={role}>
    <strong>{labels[role]}</strong>
    <ModelSelect role={role} results={results} kind="chat" options={chat} value={settings[role].chat} shared={settings.default.chat}
      placeholder={`First in list · ${chat[0].label}`} />
    {role === "translation" ? <small>Does not use memory</small> :
      <ModelSelect role={role} results={results} kind="embedding" options={role === "default" ? embedding.slice(1) : embedding}
        value={settings[role].embedding} shared={settings.default.embedding} placeholder="Automatic" />}
  </div>;
  return <div className="model-roles">
    {local.map(connection => <DiscoverModels key={connection.id} connection={connection} refresh={refresh} setResults={setResults} />)}
    <div className="model-role role-head" aria-hidden="true"><span>Role</span><span>Chat model</span><span>Memory model</span></div>
    {MODEL_ROLES.slice(0, 4).map(row)}
    {more && extra.map(row)}
    <div className="role-controls">
      <button type="button" aria-expanded={more} className="oh-tap-row" onClick={() => setMore(!more)}>
        {more ? "Fewer roles" : hasExtra ? "More roles with custom settings" : "Diplomacy, scenes and more"}
      </button>
      {local.length > 0 && <button type="button" className="oh-tap-row" onClick={() => setRefresh(round => round + 1)}>Refresh local models</button>}
    </div>
    {local.length > 0 && <div role="status">
      {servers.some(result => !result) ? "Looking for local models…" : servers.some(result => result.failed)
        ? "Could not list all local models. Check the connection and refresh." : ""}
    </div>}
    <p>Memory models use embeddings to find past events and conversations. Automatic uses a supported local model when available or the one built into Orbis.</p>
    {hasTaskPicks && <button type="button" className="oh-tap-row role-picks" onClick={onAdvanced}>
      Per-task choices in Advanced take priority. Review overrides
    </button>}
  </div>;
}
