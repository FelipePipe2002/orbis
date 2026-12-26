/*! Open Historia — every update, on a timeline © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// "make it so by clicking the open historia logo in the top left in the main
// menu you can open the history to view a timeline with every update and their
// banner on the time line (including minor ones)" (the owner, 2026-10-15).
//
// Every update in notes.js, newest first, by month along a line: a major one
// as a card in its own colours (its theme's, or its palette's) whose banners
// open whole (UpdateNotice.jsx) with View; a minor one plainly, its lines
// shown where it stands. Opened from the main menu's mark (libraryBar.jsx
// MenuRail); nothing in it is remembered as seen.

import React, { useMemo, useRef, useState } from "react";

import { SAFE_BOTTOM, SAFE_LEFT, SAFE_RIGHT, SAFE_TOP } from "../../../runtime/mobileUi.js";
import { Button, Icon } from "../orbis/parts.jsx";
import { Reader } from "./Reader.jsx";
import { UPDATES } from "./notes.js";
import { formatUpdateDate, noticeDate, useStill, motion } from "./updateKit.jsx";
import { UpdateNotice, chromeOf } from "./UpdateNotice.jsx";

const monthOf = (date) => formatUpdateDate(String(date || "").slice(0, 7), { month: "long", year: "numeric" });

const UpdateCard = ({ update, onView, delay }) => {
  const still = useStill();
  const release = update.kind === "release";
  const major = update.kind === "major" || release;
  const first = release ? { title: update.title, subtitle: update.subtitle, lead: update.lead } : update.banners?.[0] ?? {};
  const chrome = chromeOf({ update, banner: first });
  const accent = release || !major ? "var(--orb-brass)" : chrome.dot.on;
  return (
    <li className="history-entry" style={{ "--edition": accent, ...motion(still, "ohUpdFade", 240, delay) }}>
      <div className="history-stamp">
        <span>{release ? <>Version <span data-no-translate>{update.version}</span></> : major ? <>Major update</> : <>Minor update</>}</span>
        {update.channel === "beta" && <span>First on the beta</span>}
        {update.channel === "alpha" && <span>First on the alpha</span>}
        <time dateTime={update.date}>{noticeDate(update.date)}</time>
      </div>
      <h3>{first.title}{major && first.subtitle && <span> · {first.subtitle}</span>}</h3>
      {major && first.lead && <p>{first.lead}</p>}
      {major ? (
        <footer>
          {!release && update.banners.length > 1 && (
            <span>{update.banners.slice(1).map(banner => banner.title).join(" · ")}</span>
          )}
          <Button onClick={() => onView(update)}>View <Icon name="next" /></Button>
        </footer>
      ) : (
        <ul>
          {update.banners.flatMap(banner => banner.items ?? []).map((item, index) => <li key={index}>{item}</li>)}
        </ul>
      )}
    </li>
  );
};

export const UpdateHistory = ({ onClose, updates = UPDATES }) => {
  const still = useStill();
  const [viewing, setViewing] = useState(null);
  const months = useMemo(() => {
    const groups = [];
    for (const update of updates) {
      const month = monthOf(update.date);
      if (groups.at(-1)?.month !== month) groups.push({ month, updates: [] });
      groups.at(-1).updates.push(update);
    }
    return groups;
  }, [updates]);
  const log = useRef(null);
  const [current, setCurrent] = useState(0);
  const jump = index => {
    const section = log.current?.children[index];
    if (!section) return;
    log.current.scrollTop = section.offsetTop;
    setCurrent(index);
  };
  const syncMonth = event => {
    const list = event.currentTarget;
    const bottom = list.scrollTop + list.clientHeight >= list.scrollHeight - 1;
    const next = Array.from(list.children).findIndex(section => section.offsetTop > list.scrollTop + 2);
    setCurrent(bottom || next < 0 ? list.children.length - 1 : Math.max(0, next - 1));
  };
  let order = 0;
  return (
    <>
      <Reader aria-label="Update history" className="history-book oh-upd-anim" data-oh-no-motion={still ? "" : undefined}
        onClose={onClose} style={{ ...motion(still, "ohUpdFade", 250) }}>
        <header style={{ padding: `calc(.8rem + ${SAFE_TOP}) calc(1rem + ${SAFE_RIGHT}) .8rem calc(1rem + ${SAFE_LEFT})` }}>
          <img alt="" src="/logo.png" />
          <h1>Update history</h1>
          <Button className="oh-tap" aria-label="Close" onClick={onClose}><Icon name="close" /></Button>
        </header>
        <div className="history-index" style={{ paddingInline: `${SAFE_LEFT} ${SAFE_RIGHT}`, paddingBottom: SAFE_BOTTOM, boxSizing: "border-box" }}>
          <nav aria-label="Jump to month">
            {months.map(({ month, updates: entries }, i) => (
              <button key={month} type="button" onClick={() => jump(i)} aria-current={current === i ? "location" : undefined}>
                {month}<span>{entries.length}</span>
              </button>
            ))}
          </nav>
          <select className="orb-field history-jump" aria-label="Jump to month" value={current} onChange={e => jump(Number(e.target.value))}>
            {months.map(({ month }, i) => <option key={month} value={i}>{month}</option>)}
          </select>
          <div className="history-log oh-upd-scroll" tabIndex={0} ref={log} onScroll={syncMonth} style={{ position: "relative" }}>
            {months.map(group => (
              <section key={group.month}>
                <h2>{group.month}</h2>
                <ul className="history-month">
                  {group.updates.map(update => (
                    <UpdateCard delay={Math.min(order++, 8) * 35} key={update.id} onView={setViewing} update={update} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </Reader>
      {viewing && <UpdateNotice onClose={() => setViewing(null)} updates={[viewing]} />}
    </>
  );
};

export default UpdateHistory;
