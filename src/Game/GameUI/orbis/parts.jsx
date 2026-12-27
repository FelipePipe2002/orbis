/*! Orbis — shared plates, reading surfaces and controls, AGPL-3.0-or-later (see LICENSE). */
import React from "react";
import "./parts.css";

const classes = (...names) => names.filter(Boolean).join(" ");

// Keep the component's native element and forward everything, including
// refs, data attributes, drag handles and accessible names.
const part = (tag, name) => {
  function Part({ as: Element = tag, className, ...props }) {
    return <Element className={classes(name, className)} {...props} />;
  }
  Part.displayName = name;
  return Part;
};

export const Body = part("div", "orb-body");
export const Scroll = part("div", "orb-scroll");
export const Section = part("section", "orb-section");
export const Label = part("h3", "orb-label");
export const Meta = part("span", "orb-meta");
export const Figure = part("span", "orb-figure");
export const Paper = part("article", "orb-paper");
export const Prose = part("div", "orb-prose");
export const Day = part("div", "orb-day");
export const DateMargin = part("time", "orb-date");
export const Write = part("textarea", "orb-write");
export const Field = part("input", "orb-field");
export const Tabs = part("div", "orb-tabs");

export function Cut() {
  return (
    <div className="orb-cut" aria-hidden="true">
      {[0, 1, 2, 3].map(index => (
        <svg key={index} viewBox="0 0 24 24">
          <path d="M2 10 10 2M2 10v3.5M10 2h3.5" />
          <path d="M4.5 14.5 14.5 4.5" opacity=".42" />
          <path d="M6 3.4 8.6 6 6 8.6 3.4 6z" fill="currentColor" stroke="none" opacity=".8" />
        </svg>
      ))}
    </div>
  );
}

export function Panel({ as: Element = "div", engraved = false, className, children, ...props }) {
  return (
    <Element className={classes("orb-panel", className)} {...props}>
      {engraved && <Cut />}
      {children}
    </Element>
  );
}

export function Head({ title, hint, icon, children, className, ...props }) {
  return (
    <header title={hint} className={classes("orb-head", className)} {...props}>
      {icon && <Icon name={icon} />}
      <h2>{title}</h2>
      {children}
    </header>
  );
}

export function Button({ quiet, risk, primary, className, ...props }) {
  return <button type="button" className={classes(primary ? "orb-act" : "orb-button", quiet && "is-quiet", risk && "is-risk", className)} {...props} />;
}

export function Tab({ selected, role = "tab", ...props }) {
  return <button type="button" role={role} className="orb-tab" aria-selected={role === "tab" ? selected : undefined} {...props} />;
}

export function Row({ current, className, ...props }) {
  return <button type="button" className={classes("orb-row", className)} aria-current={current} {...props} />;
}

export function Tag({ tone, className, ...props }) {
  return <span className={classes("orb-tag", tone && "is-" + tone, className)} {...props} />;
}

export function Letter({ name, large, children, className, ...props }) {
  return <span data-no-translate aria-hidden="true" className={classes("orb-letter", large && "is-large", className)} {...props}>
    {children ?? Array.from(String(name ?? "").trim())[0]?.toUpperCase()}
  </span>;
}

// The caller supplies a zero-based position in the actual sequence. A scale
// with no known steps would suggest progress the game cannot measure.
export function Scale({ count, current, children }) {
  if (!(count > 0)) return null;
  return (
    <div>
      <div className="orb-scale" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => <i key={i} className={i < current ? "is-past" : i === current ? "is-now" : undefined} />)}
      </div>
      {children && <div className="orb-scale-names">{children}</div>}
    </div>
  );
}

export function Said({ mine, name, children }) {
  return <div className={classes("orb-said", mine && "is-mine")}><b>{name}</b><p>{children}</p></div>;
}

const paths = {
  edit: <path d="m4 15 12-12 5 5-12 12-6 1ZM13 6l5 5M4 15l5 5" />,
  play: <path d="m6 4 13 8-13 8Z" />,
  refresh: <path d="M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5m-4 5a8 8 0 0 0 14 4l3-3m0 5v-5h-5" />,
  copy: <path d="M8 8h12v13H8zM15 5V3H3v13h2" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9v1" /></>,
  settings: <path d="M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8Zm6 6h4v4h-4ZM6 16h4v4H6Z" />,
  console: <path d="M3 4h18v16H3ZM6 8l4 4-4 4m6 0h6" />,
  privacy: <path d="M12 2l8 3v6q0 7-8 11-8-4-8-11V5Zm-4 9 3 3 5-6" />,
  alert: <path d="M12 3 2 21h20ZM12 9v5m0 3v.5" />,
  help: <path d="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 2.83c-.8.29-1 1-1 2.17m0 3h.01" />,
  trash: <path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7" />,
  bell: <path d="M5 11a7 7 0 1 1 14 0v4l2 3H3l2-3ZM10 21h4M12 4V2" />,
  sound: <path d="M3 9h4l6-5v16l-6-5H3Zm14-1q3 4 0 8m3-11q5 7 0 14" />,
  mute: <path d="M3 9h4l6-5v16l-6-5H3Zm14 0 5 6m0-6-5 6" />,
  flag: <path d="M5 22V3m0 1q4-3 8 0t7 0v10q-3 3-7 0t-8 0" />,
  up: <path d="m5 15 7-7 7 7" />,
  down: <path d="m5 9 7 7 7-7" />,
  close: <path d="M5 5l14 14M19 5 5 19" />,
  back: <path d="m15 5-7 7 7 7" />,
  next: <path d="m9 5 7 7-7 7" />,
  go: <path d="M3 12h18m-7-7 7 7-7 7" />,
  menu: <path d="M3 5h18M3 12h18M3 19h18" />,
  home: <path d="m2 11 10-9 10 9M5 9v12h5v-7h4v7h5V9" />,
  person: <path d="M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0" />,
  map: <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15" />,
  globe: <path d="M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM2 12h20M12 2q-9 10 0 20 9-10 0-20Z" />,
  search: <path d="M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6" />,
  pin: <path d="M19 10q0 4-7 12Q5 14 5 10a7 7 0 1 1 14 0ZM14 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z" />,
  city: <path d="M3 9h18v12H3ZM8 9V4h8v5m-7 0v12m6-12v12M3 14h18" />,
  book: <path d="M3 4q5-2 9 1 4-3 9-1v16q-5-2-9 1-4-3-9-1ZM12 5v16" />,
  chat: <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4ZM8 9h8M8 13h5" />,
  orders: <path d="m17 3 4 4-12 12-6 2 2-6ZM5 15l4 4M14 6l4 4M13 21h8" />,
  news: <path d="M5 21h14q2 0 2-2V3H7v16q0 2-2 2t-2-2V8h4M10 7h8M10 11h3v4h-3ZM16 11h2m-2 4h2" />,
  social: <path d="M2 9h6l13-6v16L8 13H2ZM8 9v4M4 13l2 7h4l-2-7" />,
  swords: <path d="m3 3 4 1 12 15M4 7l-1-4m18 0-4 1L5 19M20 7l1-4M4 14l6 6m4 0 6-6" />,
  time: <path d="M5 3h14M5 21h14M7 3v4l10 10v4M17 3v4L7 17v4" />,
  undo: <path d="M3 9h11a6 6 0 0 1 0 12h-3M8 4 3 9l5 5" />,
  check: <path d="m4 13 5 5L20 6" />,
};

export function Icon({ name, className }) {
  return <svg className={classes("orb-icon", className)} viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}
