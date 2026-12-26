/*! Open Historia — the main menu's skeletons © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// What a page of the main menu shows while what it lists is on its way: the
// outlines of its cards, standing where the cards will be, with a glimmer
// passing over them, and no "Loading" written anywhere on the screen. "when
// loading a menu page, it shouldnt say loading, it should show outlines of
// where all the games/scenarios go with a glimmer animation (like youtube
// loading does)" (the owner, 2026-10-14).
//
// Each outline has the corners, the least height, the padding and the parts of
// the card it stands for: the Games and the Scenarios tabs' cards (GameCard and
// ScenarioCard in libraryBar.jsx) and the Community tab's (ScenarioCard in
// communityHub.jsx, as its browse grid lays it out). The library's outlines
// are handed to its LibraryCollection as children, so they sit in its own grid
// (or a phone's shelf); the other pages' outlines carry their page's grid.
//
// The glimmer is .oh-skeleton in styles.css: a flat band of light carried
// across each card. No gradient (noGradients.test.js), and under reduced
// motion no band at all: the outlines stand still.
//
// Outlines are aria-hidden. What a screen reader is told meanwhile is the
// page's own words, read and not seen (.oh-visually-hidden, role="status").

// The outlines' greys: a card's ground and edge, and the shapes on it (a line
// of text, a button, a picture). Flat, like every surface of the menu.
const GROUND = "var(--orb-panel)";
const EDGE = "1px solid var(--orb-line)";
const INK = "var(--orb-hover)";

// One shape: a line of text (`radius` "6px"), a pill (the default), a field,
// a picture.
const Shape = ({ height = "0.8rem", radius = "var(--orb-radius-in)", style = null, width = "100%" }) => (
  <div style={{ background: INK, borderRadius: radius, height, maxWidth: "100%", width, ...style }} />
);

// A screen reader's line, unseen.
const Unseen = ({ children }) => <span className="oh-visually-hidden">{children}</span>;

export const GameCardSkeleton = () => (
  <div aria-hidden="true" className="oh-skeleton" style={{ background: GROUND, borderBottom: EDGE }}>
    <div className="library-save">
      <Shape height="65px" />
      <Shape height="24px" width="72%" />
      <div className="library-facts">{Array.from({ length: 5 }, (_, i) => <Shape key={i} height="32px" />)}</div>
      <Shape height="34px" width="100px" />
    </div>
  </div>
);

export const ScenarioCardSkeleton = () => (
  <div aria-hidden="true" className="oh-skeleton" style={{ background: GROUND, border: EDGE, borderRadius: "var(--orb-radius)" }}>
    <Shape height="auto" style={{ aspectRatio: "16 / 9" }} />
    <div className="library-copy">
      <Shape width="42%" />
      <Shape height="26px" width="70%" />
      <Shape />
      <Shape width="90%" />
      <Shape height="44px" />
      <Shape height="34px" />
    </div>
  </div>
);

// `count` outlines of the Games tab's cards (kind "game") or the Scenarios
// tab's ("scenario"), for a LibraryCollection to lay out as its own children;
// `width` is a card's width on a phone's shelf (SHELF_CARD_WIDTH).
export const MenuCardSkeletons = ({ count, kind, width }) => {
  const Card = kind === "scenario" ? ScenarioCardSkeleton : GameCardSkeleton;
  return Array.from({ length: count }, (_, index) => <Card key={index} width={width} />);
};

// A post's card in the Community tab's browse grid: its cover (16:9), the
// author's picture with the title and the byline beside it, the description,
// and the counts with the two pills.
export const CommunityCardSkeleton = () => (
  <div
    aria-hidden="true"
    className="oh-skeleton"
    style={{ background: GROUND, border: EDGE, borderRadius: "var(--orb-radius-in)", display: "flex", flexDirection: "column", gap: "0.55rem", minWidth: 0, padding: "0.9rem", width: "100%" }}
  >
    <Shape height="auto" radius="var(--orb-radius-in)" style={{ aspectRatio: "16 / 9" }} />
    <div style={{ alignItems: "center", display: "flex", gap: "0.55rem" }}>
      <Shape height="1.6rem" radius="50%" style={{ flexShrink: 0 }} width="1.6rem" />
      <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: "0.32rem", minWidth: 0 }}>
        <Shape height="0.95rem" radius="var(--orb-radius-in)" width="72%" />
        <Shape height="0.7rem" radius="var(--orb-radius-in)" width="46%" />
      </div>
    </div>
    <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: "0.42rem" }}>
      <Shape height="0.8rem" radius="var(--orb-radius-in)" width="96%" />
      <Shape height="0.8rem" radius="var(--orb-radius-in)" width="70%" />
    </div>
    <div style={{ alignItems: "center", display: "flex", gap: "0.5rem" }}>
      <Shape height="0.76rem" radius="var(--orb-radius-in)" style={{ flexShrink: 0 }} width="2rem" />
      <Shape height="0.76rem" radius="var(--orb-radius-in)" style={{ flexShrink: 0 }} width="2rem" />
      <Shape height="0.76rem" radius="var(--orb-radius-in)" style={{ flexShrink: 0 }} width="2rem" />
      <div style={{ flex: 1 }} />
      <Shape height="1.8rem" style={{ flexShrink: 0 }} width="4.6rem" />
      <Shape height="1.8rem" style={{ flexShrink: 0 }} width="4.2rem" />
    </div>
  </div>
);

// The widths of the Community tab's controls: the search field, Refresh,
// Publish to Hub, Open Hub, Join the Discord.
const COMMUNITY_CONTROLS = ["12rem", "4.6rem", "8.4rem", "6.4rem", "9rem"];

// The Community tab while the hub's list of scenarios is on its way: its
// browse grid's outlines (`gridTemplate`: communityHub.jsx's
// COMMUNITY_GRID_TEMPLATE) and, while the tab's own code is still on its way
// too (`withHeader`), the help, the controls and the licence line above them.
export const CommunitySkeleton = ({ count = 8, gridTemplate, label, withHeader = false }) => (
  <div role="status">
    <Unseen>{label}</Unseen>
    <div aria-hidden="true">
      {withHeader && (
        <>
          <div style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: "0.5rem 1rem", marginBottom: "0.9rem" }}>
            <div style={{ flex: "1 1 20rem", minWidth: 0 }}>
              <Shape height="0.78rem" radius="var(--orb-radius-in)" width="92%" />
              <Shape height="0.78rem" radius="var(--orb-radius-in)" style={{ marginTop: "0.42rem" }} width="58%" />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", justifyContent: "flex-end", marginLeft: "auto" }}>
              {COMMUNITY_CONTROLS.map((width, index) => <Shape key={index} height="2rem" width={width} />)}
            </div>
          </div>
          <Shape height="0.76rem" radius="var(--orb-radius-in)" style={{ marginBottom: "0.7rem" }} width="16rem" />
        </>
      )}
      <div style={{ display: "grid", gap: "0.8rem", gridTemplateColumns: gridTemplate, paddingBottom: "0.35rem" }}>
        {Array.from({ length: count }, (_, index) => <CommunityCardSkeleton key={index} />)}
      </div>
    </div>
  </div>
);
