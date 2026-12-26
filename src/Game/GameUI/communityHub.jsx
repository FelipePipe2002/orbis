/*! Open Historia — Scenario Hub (community tab) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */

// The Community tab of the scenario library: featured/pinned posts get one
// dedicated shelf, while every other scenario lives in a single searchable
// browse grid that can be sorted by installs, likes or recency. Data comes
// from the public
// Scenario Hub — a GitHub
// repo where every issue is a posted scenario — as the hub's own index lists
// it: the posts whose file the hub has checked and released. Bundles import
// from those checked copies, through the server's /api/hub proxy. Publishing
// exports the chosen scenario locally and opens a prefilled hub post where the
// author drags the bundle in.

import "./orbis/community.css";
import { Button, Icon, Paper, Tag } from "./orbis/parts.jsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { APP_HEIGHT, useTouchPrimary } from "../../runtime/mobileUi.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import {
  exportScenarioBundle,
  importScenarioBundle,
  saveScenario,
  useLibraryState,
} from "../../runtime/library.js";
import { enqueueStrings } from "../../runtime/translator.js";
import { DISCORD_URL } from "../../runtime/communityLinks.js";
import { saveBlobToDisk } from "../../runtime/saveFile.js";
import { DiscordMark } from "./communityLogos.jsx";
import {
  dedupeScenarioBundleBackground,
  splitScenarioBundleImage,
  unresolvedBundleBackground,
} from "../../runtime/communityBasemaps.js";
import { splitBundleFiles } from "../../runtime/bundleFiles.js";
import { zipBundle } from "../../runtime/bundleZip.js";
import { SCENARIO_LICENSE_FILE, SCENARIO_LICENSE_TEXT, SCENARIO_LICENSE_URL } from "../../runtime/scenarioLicense.js";
import { sha256Hex } from "../../runtime/basemapLibrary.js";
import { noteMissingBasemapTried } from "../../runtime/missingBasemap.js";
import { listFlags } from "../../runtime/flagLibrary.js";
import {
  HUB_NEW_POST_URL,
  HUB_URL,
  SCENARIO_KEY_LINE,
  downloadHubScenario,
  fetchHubPosts,
  hubCopiesByPostId,
  hubCopyStatus,
} from "../../runtime/hubPosts.js";
import { newPublishKey } from "../../runtime/scenarioSuggestion.js";
import { CommunitySkeleton } from "./menuSkeleton.jsx";
import TiledBasemapOffer from "../Map/TiledBasemapOffer.jsx";
import DetailedMapsInstallOffer from "../Map/DetailedMapsInstallOffer.jsx";
import { detailedMapOffers, lookUpDetailedMaps } from "../Map/detailedMapOffers.js";
import { scenarioMapsOfWorld } from "../../runtime/basemapPick.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { dateRangeBound, startsBetween } from "../../runtime/scenarioDateRange.js";
import { LANGUAGES } from "../../runtime/i18n.js";

const GITHUB_ATTACHMENT_LIMIT = 25 * 1000 * 1000;

// Reading the hub (the post list, a post's bundle, a post's comments) lives in
// src/runtime/hubPosts.js, so the library can use it without this tab. The
// post list, which the translator has always imported from here, stays
// exported.
export { fetchHubPosts };

// How many of a scenario's custom flags are the author's OWN — i.e. worth
// advertising to the hub. A flag installed from the Community tab is already
// posted there, and tagging this scenario with it would list the very same flag
// a second time in the picker's Community tab. Matched by content hash against
// the local flag library (the same hash the library dedupes on). A flag with no
// library record — made before provenance shipped, or arrived inside an imported
// scenario — counts as the author's, so the tag is never wrongly suppressed.
// This only affects the Flags-Count TAG: the flags still travel inside the
// bundle exactly as before, so import is unchanged.
const countPublishableFlags = async (flagsData) => {
  const values = Object.values(flagsData ?? {}).filter(
    (value) => typeof value === "string" && value.startsWith("data:"),
  );
  if (!values.length) return 0;
  let communityHashes;
  try {
    communityHashes = new Set(
      (await listFlags())
        .filter((flag) => flag?.source?.community && flag?.contentHash)
        .map((flag) => flag.contentHash),
    );
  } catch {
    return values.length; // library unreachable: publish as before rather than under-report
  }
  if (!communityHashes.size) return values.length;
  const hashes = await Promise.all(values.map((value) => sha256Hex(value).catch(() => null)));
  return hashes.filter((hash) => !hash || !communityHashes.has(hash)).length;
};

// Never wider than the phone it is on: at 320 px a 19rem card pushed the
// search results sideways off the screen.
const CARD_WIDTH = "min(21rem, calc(100vw - 2rem))";
// Discovery follows the available page rail at every desktop width. auto-fill
// grows from a few readable columns on smaller screens to more columns on wide
// displays instead of stopping at a resolution-specific max width.
const COMMUNITY_GRID_TEMPLATE = "repeat(auto-fill, minmax(min(100%, 16.5rem), 1fr))";
const cardSurface = {
  background: "var(--orb-raised)",
  border: "1px solid var(--orb-line-soft)",
  borderRadius: "var(--orb-radius-in)",
  boxShadow: "var(--orb-shadow)",
  boxSizing: "border-box",
  color: "var(--orb-text)",
  display: "flex",
  flexDirection: "column",
  flex: `0 0 ${CARD_WIDTH}`,
  gap: "0.55rem",
  maxWidth: CARD_WIDTH,
  minWidth: 0,
  padding: "0.9rem",
  width: CARD_WIDTH,
};

const pillButton = {
  alignItems: "center",
  background: "var(--orb-raised)",
  border: "1px solid var(--orb-line-soft)",
  borderRadius: "var(--orb-radius-in)",
  color: "var(--orb-text)",
  cursor: "pointer",
  display: "inline-flex",
  fontSize: "var(--orb-small)",
  fontWeight: 600,
  gap: "0.35rem",
  justifyContent: "center",
  minHeight: "2rem",
  padding: "0 0.85rem",
};

// On a touch screen .oh-tap-row (styles.css) makes a pill a finger's 44 px
// tall, but the pill's inline min-height would beat the class, so there it is
// left out; with a mouse the style is returned untouched.
const touchFit = (style, touch) => (touch ? { ...style, minHeight: undefined } : style);

const rowTitleStyle = {
  color: "var(--orb-text)",
  fontSize: "var(--orb-base)",
  fontWeight: 700,
  letterSpacing: "-0.01em",
  margin: "0 0 0.55rem",
};

const searchInputStyle = {
  background: "var(--orb-raised)",
  border: "1px solid var(--orb-line-soft)",
  borderRadius: "var(--orb-radius-in)",
  color: "var(--orb-text)",
  fontSize: "var(--orb-small)",
  height: "2rem",
  minWidth: "12rem",
  outlineOffset: -1,
  padding: "0 0.9rem",
};

const DEFAULT_SCENARIO_COVER = "/scenario-placeholder.webp";

const handleScenarioCoverError = (event) => {
  const image = event.currentTarget;
  if (image.dataset.scenarioCoverFallback === "true") return;
  image.dataset.scenarioCoverFallback = "true";
  image.src = DEFAULT_SCENARIO_COVER;
};

// Covers can arrive in any source dimensions. The viewport owns the geometry;
// the image only fills/crops inside it and therefore cannot resize a card.
const ScenarioCover = ({ post, borderRadius = "var(--orb-radius-in)", marginBottom }) => (
  <div
    style={{
      aspectRatio: "16 / 9",
      borderRadius,
      flex: "0 0 auto",
      maxWidth: "100%",
      minWidth: 0,
      overflow: "hidden",
      width: "100%",
      ...(marginBottom ? { marginBottom } : {}),
    }}
  >
    <img
      loading="lazy"
      src={post.coverImageUrl || DEFAULT_SCENARIO_COVER}
      alt=""
      onError={handleScenarioCoverError}
      style={{
        display: "block",
        height: "100%",
        maxWidth: "100%",
        objectFit: "cover",
        width: "100%",
      }}
    />
  </div>
);

// What the library already holds of a post (hubCopyStatus), as a small pill.
// "unchecked" is a copy downloaded the old way, from the post's attachment
// before the hub checked its files: it reads as an update too, with its own
// reason, because that is what its card in the Scenarios tab asks for.
const LIBRARY_BADGES = {
  current: { label: "In your library", title: "A copy of this scenario is in your Scenarios tab." },
  update: { label: "Update available", title: "Your copy is older than this post, or its basemap could not be downloaded. Update it from the Scenarios tab." },
  unchecked: { label: "Update available", title: "Your copy was downloaded before the hub started checking its files. Update it from the Scenarios tab." },
  edited: { label: "Edited copy in your library", title: "You changed your copy of this scenario, so it keeps your changes." },
};

const LibraryBadge = ({ status }) => {
  const badge = LIBRARY_BADGES[status];
  if (!badge) return null;
  const update = status === "update" || status === "unchecked";
  return (
    <span
      title={badge.title}
      style={{
        alignSelf: "flex-start",
        background: update ? "var(--orb-good-bg)" : "var(--orb-raised)",
        border: `1px solid ${update ? "var(--orb-line-chosen)" : "var(--orb-line)"}`,
        borderRadius: "var(--orb-radius-in)",
        color: update ? "var(--orb-good)" : "var(--orb-text)",
        fontSize: "var(--orb-meta)",
        fontWeight: 700,
        padding: "0.12rem 0.5rem",
      }}
    >
      {badge.label}
    </span>
  );
};

// The Import button's words. A post the library already holds asks first:
// "Import again", then "Import a second copy" (armed) — another copy is a
// second scenario with its own map files, which is rarely what was meant.
const importLabel = (busy, status, armed) =>
  busy ? "Importing…" : !status ? "Import" : armed ? "Import a second copy" : "Import again";

const PostByline = ({ post }) => (
  <span className="hub-byline">
    {post.avatarUrl && <img src={post.avatarUrl} alt="" loading="lazy" />}
    {post.official && <Tag tone="good" title="Official: posted by a hub maintainer (verified by GitHub, not by the title)">Official</Tag>}
    <span>by <span data-no-translate>{post.author}</span> · {new Date(post.createdAt).toLocaleDateString()}</span>
  </span>
);

const PostCounts = ({ post }) => (
  <div className="hub-counts">
    {post.installs != null && <span>{post.installs} imports</span>}
    <span>{post.upvotes} likes</span>
    <span>{post.comments} comments</span>
  </div>
);

const ScenarioCard = ({ post, busy, onImport, onSelect, status, armed, fillWidth = false }) => (
  <article className="hub-scenario"
    style={{ ...cardSurface, ...(fillWidth ? { flex: "1 1 auto", maxWidth: "none", width: "100%" } : {}) }}>
    <ScenarioCover post={post} />
    <h3>
      <button type="button" data-hub-id={post.id} onClick={() => onSelect(post)}>
        {post.pinned && <Icon name="pin" />} <span data-no-translate>{post.title}</span>
      </button>
    </h3>
    <PostByline post={post} />
    <LibraryBadge status={status} />
    {post.startDate && <span className="hub-date">Start date · {formatGameDateReadable(post.startDate) || post.startDate}</span>}
    <p>{post.description || "No description."}</p>
    <PostCounts post={post} />
    <div className="hub-actions">
      <a className="orb-button is-quiet" href={post.url} target="_blank" rel="noopener noreferrer"
        title="Open the GitHub post to like or comment">Like ↗</a>
      <Button disabled={!post.bundleUrl || busy} onClick={() => onImport(post)}
        title={!post.bundleUrl ? "This post has no scenario file attached" : !status ? "Import into your Scenarios" : armed ? "Click again to import another copy" : "This scenario is already in your library"}>
        {importLabel(busy, status, armed)}
      </Button>
    </div>
  </article>
);

const ScenarioRow = ({ title, posts, busyId, onImport, onSelect, emptyText, layout = "scroll", touch, isMobile, libraryOf, armedId }) => (
  <div style={{ marginBottom: "1.15rem" }}>
    {title ? <div style={rowTitleStyle}>{title}</div> : null}
    {posts.length === 0 ? (
      <div style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", padding: "0.3rem 0 0.6rem" }}>
        {emptyText || "Nothing here yet."}
      </div>
    ) : layout === "grid" ? (
      <div style={{ display: "grid", gap: "0.8rem", gridTemplateColumns: COMMUNITY_GRID_TEMPLATE, paddingBottom: "0.35rem" }}>
        {posts.map((post) => (
          <ScenarioCard key={post.id} post={post} busy={busyId === post.id} onImport={onImport} onSelect={onSelect} touch={touch} isMobile={isMobile} status={libraryOf(post).status} armed={armedId === post.id} fillWidth />
        ))}
      </div>
    ) : (
      <div style={{ alignItems: "stretch", display: "flex", gap: "0.8rem", overflowX: "auto", paddingBottom: "0.35rem", scrollbarWidth: "thin" }}>
        {posts.map((post) => (
          <ScenarioCard key={post.id} post={post} busy={busyId === post.id} onImport={onImport} onSelect={onSelect} touch={touch} isMobile={isMobile} status={libraryOf(post).status} armed={armedId === post.id} />
        ))}
      </div>
    )}
  </div>
);



// Shared by the grid view and ScenarioDetail so the two can't drift out of
// sync in style/wording — each rendered its own copy of this before.
const StatusBanner = ({ notice, error }) => (
  <>
    {notice && (
      <div style={{ background: "var(--orb-good-bg)", border: "1px solid var(--orb-line-chosen)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-good)", fontSize: "var(--orb-base)", marginBottom: "0.9rem", padding: "0.7rem 0.85rem" }}>
        {notice}
      </div>
    )}
    {error && (
      <div style={{ background: "var(--orb-risk-bg)", border: "1px solid var(--orb-risk-line)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-brass-bright)", fontSize: "var(--orb-base)", marginBottom: "0.9rem", padding: "0.7rem 0.85rem" }}>
        {error}
      </div>
    )}
  </>
);

// With a copy already in the library the page plays that copy, and importing
// another is the two-step side button; otherwise it imports, then plays.
const ScenarioDetail = ({ post, busy, onImport, onPlay, onBack, notice, error, library, armed }) => (
  <div className="hub-reader">
    <Button autoFocus onClick={onBack}><Icon name="back" />Back</Button>
    <StatusBanner notice={notice} error={error} />
    <div className="hub-spread">
      <aside>
        <ScenarioCover post={post} />
        <PostByline post={post} />
        <LibraryBadge status={library.status} />
        {post.startDate && <span className="hub-date">Start date · {formatGameDateReadable(post.startDate) || post.startDate}</span>}
        {post.languages?.length ? (
          <div>
            <span>{"Languages:"}</span>{" "}
            <span data-no-translate>{post.languages.map((code) => LANGUAGES.find((entry) => entry.code === code)?.native || code).join(", ")}</span>
          </div>
        ) : null}
        <PostCounts post={post} />
        {library.copy && onPlay ? (
          <Button primary disabled={busy} onClick={() => onPlay(library.copy)}
            title={`Start a new game from “${library.copy.name}” in your Scenarios tab`}>
            Play your copy
          </Button>
        ) : (
          <Button primary disabled={!post.bundleUrl || busy} onClick={() => onImport(post, { play: true })}>
            {busy ? "Importing…" : "Import & Play"}
          </Button>
        )}
        {library.copy && onPlay && (
          <Button disabled={!post.bundleUrl || busy} onClick={() => onImport(post)}
            title={armed ? "Click again to import another copy" : "This scenario is already in your library"}>
            {importLabel(busy, library.status, armed)}
          </Button>
        )}
        <a href={post.url} target="_blank" rel="noopener noreferrer" className="orb-button">
          Like or comment on GitHub ↗
        </a>
      </aside>
      <Paper className="hub-description">
        <h2 data-no-translate>{post.title}</h2>
        <p>{post.fullDescription || post.description || "No description."}</p>
      </Paper>
    </div>
  </div>
);

// A scenario on a detailed map never carries it: it names a map on the official
// list (docs/adr/0006), and players installing it are offered that map. One
// that names the author's own map, not on the list, plays on its basemap.
// The detailed maps among a bundle's scenario's maps (docs/adr/0007).
const detailedMapsOf = (bundle) => scenarioMapsOfWorld(bundle.data?.world || {}).filter((map) => map.kind === "detailed");

const describeScenarioTiledBasemap = (bundle) => {
  const detailed = detailedMapsOf(bundle);
  if (!detailed.length) return "";
  const unlisted = detailed.filter((map) => !map.detailed?.id);
  const offered = detailed.length === 1
    ? " Players installing it are offered its detailed map from the official list, with its size, as part of the install."
    : " Players installing it are offered its detailed maps from the official list, with their sizes, as part of the install.";
  if (!unlisted.length) return offered;
  const names = unlisted.map((map) => map.name).join(", ");
  const notListed = ` Not on the official Open Historia list: ${names}. Players see the drawn map it is shown over instead. To get one added, use Share on it in the Map Editor's Maps window (My Maps → Your detailed maps): the Open Historia team reviews it and adds it to the list.`;
  return (unlisted.length < detailed.length ? offered : "") + notListed;
};

// The last step of installing a scenario on official detailed maps (it may
// name several, docs/adr/0007): what to offer for each, the starting one
// marked, and how many detailed maps the scenario names. A player who has a
// map (any version) downloads nothing; one with an older version than the
// scenario was made on is offered the update.
const installOffersFor = async (bundle) => {
  if (import.meta.env.VITE_OH_WEB) return { offers: [], count: 0 }; // the browser version shows the drawn maps
  const named = detailedMapsOf(bundle);
  return { offers: detailedMapOffers(await lookUpDetailedMaps(named)), count: named.length };
};

// onPlay(scenario) opens the library's country picker for a scenario already
// in the library: "Import & Play" imports and then plays, and a post the
// library holds plays that copy.
const CommunityPanel = ({ fullPage = false, onPlay }) => {
  const { scenarios } = useLibraryState();
  const touch = useTouchPrimary();
  const isMobile = useIsMobile();
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);
  // The last step of installing a scenario on a detailed map the player lacks:
  // { basemap, details }. The download is offered here, with its size, and the
  // library moves on to the Scenarios tab only once it is answered (downloaded,
  // or "Not now"). It sits above both views, so browsing posts meanwhile does
  // not cancel it (docs/adr/0005).
  const [missingMap, setMissingMap] = useState(null);
  const [publishPickerOpen, setPublishPickerOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState(null);
  // The post whose Import button was clicked once while the library already
  // held a copy: the second click imports another (importLabel).
  const [armedId, setArmedId] = useState(null);
  // The prefilled hub post a publish made, kept as a link: the export takes long
  // enough that a browser may block the page it tries to open by itself.
  const [publishPostUrl, setPublishPostUrl] = useState(null);
  // Client-side filter over the already-fetched posts — title, author and
  // description. No extra network calls; the hub is only ever read by load().
  const [searchQuery, setSearchQuery] = useState("");
  const [browseSort, setBrowseSort] = useState("installs");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const fromBound = dateRangeBound(dateFrom);
  const toBound = dateRangeBound(dateTo, { end: true });

  // handleImport is async (network + import can take several seconds); by the
  // time it resolves the user may have navigated to a different post or back
  // to the grid. This ref holds the up-to-date selection so a delayed result
  // can tell whether it still applies, without a stale closure over
  // `selectedPost` from when the import started.
  const selectedPostRef = useRef(null);
  useEffect(() => {
    selectedPostRef.current = selectedPost;
  }, [selectedPost]);

  const clearBanners = () => {
    setNotice(null);
    setError(null);
    setArmedId(null);
    setPublishPostUrl(null);
  };

  // What the library already holds of each post: every import is stamped with
  // hubOrigin.postId, so a card can say "In your library" or "Update
  // available" (runtime/hubPosts.js, shared with the Scenarios tab).
  const copiesByPost = useMemo(() => hubCopiesByPostId(scenarios), [scenarios]);
  const libraryOf = (post) => hubCopyStatus(copiesByPost.get(Number(post?.id)), post);

  // A notice/error from one post (e.g. "Imported X") must not leak into a
  // different post's detail view when the selection changes.
  const previousPost = useRef(null);
  const selectPost = (post) => {
    previousPost.current = post.id;
    setSelectedPost(post);
    clearBanners();
  };

  const backToGrid = () => {
    setSelectedPost(null);
    clearBanners();
    requestAnimationFrame(() => document.querySelector(`[data-hub-id="${Number(previousPost.current)}"]`)?.focus());
  };

  const load = (force) => {
    setError(null);
    fetchHubPosts({ force })
      .then((nextPosts) => {
        setPosts(nextPosts);
        // New uploads appear over time: hand their strings to the translator
        // so only the not-yet-translated ones cost anything.
        enqueueStrings(nextPosts.flatMap((post) => [post.title, post.description]));
      })
      .catch((nextError) => setError(nextError.message));
  };

  useEffect(() => {
    load(false);
  }, []);

  // Search filter. Matches title, desc and author
  const filteredPosts = useMemo(() => {
    if (!posts) return null;
    const query = searchQuery.trim().toLowerCase();
    const dated = fromBound || toBound ? posts.filter((post) => startsBetween(post.startDate, fromBound, toBound)) : posts;
    if (!query) return dated;
    return dated.filter((post) =>
      post.title.toLowerCase().includes(query) ||
      post.author.toLowerCase().includes(query) ||
      post.description.toLowerCase().includes(query),
    );
  }, [posts, searchQuery, fromBound, toBound]);

  // Search bar
  const searchResults = useMemo(() => {
    if (!filteredPosts) return null;
    const query = searchQuery.trim().toLowerCase();
    if (!query) return filteredPosts;
    const countHits = (text) => {
      if (!text) return 0;
      let count = 0;
      let from = 0;
      const lower = text.toLowerCase();
      while (true) {
        const index = lower.indexOf(query, from);
        if (index === -1) break;
        count += 1;
        from = index + query.length;
      }
      return count;
    };
    const weighted = filteredPosts.map((post) => ({
      post,
      // search weight: title > description > author
      score: countHits(post.title) * 5 + countHits(post.description) * 3 + countHits(post.author),
    }));
    weighted.sort((a, b) =>
      b.score - a.score ||
      (b.post.installs ?? -1) - (a.post.installs ?? -1) ||
      b.post.upvotes - a.post.upvotes ||
      b.post.createdAt.localeCompare(a.post.createdAt),
    );
    return weighted.map((entry) => entry.post);
  }, [filteredPosts, searchQuery]);

  // Featured posts get one dedicated shelf. Everything else lives in one
  // browse grid whose ordering changes in place, so popular scenarios do not
  // repeat across three nearly identical leaderboards.
  const rows = useMemo(() => {
    if (!filteredPosts) return null;
    const pinned = filteredPosts.filter((post) => post.pinned);
    const browse = filteredPosts.filter((post) => !post.pinned);
    if (browseSort === "likes") {
      browse.sort((a, b) => b.upvotes - a.upvotes || b.createdAt.localeCompare(a.createdAt));
    } else if (browseSort === "recent") {
      browse.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } else {
      browse.sort((a, b) =>
        (b.installs ?? -1) - (a.installs ?? -1) ||
        b.upvotes - a.upvotes ||
        b.createdAt.localeCompare(a.createdAt));
    }
    return { pinned, browse };
  }, [browseSort, filteredPosts]);

  const handleImport = async (post, { play = false } = {}) => {
    if (!post.bundleUrl || busyId) return;
    if (libraryOf(post).status && armedId !== post.id) {
      setArmedId(post.id);
      return;
    }
    setBusyId(post.id);
    clearBanners();
    try {
      // The checked copy of the post's file, from the hub's releases, stamped
      // with its provenance: which post, which file of it, and which copy was
      // downloaded (hubPosts.js downloadHubScenario). The library's Scenarios
      // tab compares this against the post's CURRENT bundle URL to offer an
      // Update button while the copy is unedited; once the player edits it the
      // link stays, marked edited, so they can suggest their changes back to
      // the post (server/hubProvenance.js).
      // A post already in the library, or imported before and deleted since,
      // is fetched from its uncounted update copy: importing again is not an
      // import (hubPosts.js downloadHubScenario).
      const bundle = await downloadHubScenario({ postId: post.id, bundleUrl: post.bundleUrl, title: post.title, author: post.author, flatMap: post.flatMap, again: Boolean(libraryOf(post).status) });
      // Nothing is reported anywhere: the download of the post's file from the
      // hub's releases, just above, is what counts the import (hubFiles.js).
      const details = await importScenarioBundle(bundle);
      // A scenario on a detailed map offers that map's download right here, with
      // its size and the choice of its basemap, rather than leaving the player
      // to meet it over the map.
      const { offers: mapsToOffer, count: detailedCount } = await installOffersFor(bundle).catch(() => ({ offers: [], count: 0 }));
      // A basemap that just failed to download is not tried again this session
      // (runtime/missingBasemap.js); Import & Play opens the picker next.
      noteMissingBasemapTried(details?.scenario);
      // The user may have navigated to a different post's detail view while
      // this was in flight — don't attribute this result to whatever happens
      // to be on screen now unless it's still this post (or the grid).
      const stillRelevant = !selectedPostRef.current || selectedPostRef.current.id === post.id;
      if (stillRelevant) {
        setNotice(
          `Imported "${details?.scenario?.name ?? post.title}" — it's in your Scenarios tab. ` +
            `Open its GitHub post to like it or leave a comment.`,
        );
        const missingBasemap = unresolvedBundleBackground(bundle);
        if (missingBasemap) {
          setError(`The scenario was imported, but its community basemap could not be downloaded. ${missingBasemap} The game tries again the next time you start it and open the scenario.`);
        }
      }
      // While an earlier install's map offer is still open (perhaps downloading),
      // it keeps the page: moving on now would cancel it, and its answer moves on.
      // This scenario's own map, if any, is then offered over the map instead.
      if (missingMap) return;
      // "Import & Play" goes on to the country picker, which opens over the
      // menu — once the map offer is answered, and unless the player has
      // already moved on to another post.
      const playNext = play && details?.scenario ? details.scenario : null;
      // A scenario with one detailed map, the starting one, keeps the plain
      // offer; one with several lists them.
      if (detailedCount === 1 && mapsToOffer.length === 1 && mapsToOffer[0].starting) setMissingMap({ basemap: mapsToOffer[0], postId: post.id, playNext });
      else if (mapsToOffer.length) setMissingMap({ basemaps: mapsToOffer, postId: post.id, playNext });
      else if (playNext && selectedPostRef.current?.id === post.id) onPlay?.(playNext);
    } catch (nextError) {
      const stillRelevant = !selectedPostRef.current || selectedPostRef.current.id === post.id;
      if (stillRelevant) {
        setError(`Import failed: ${nextError.message}`);
      }
    } finally {
      setBusyId(null);
    }
  };

  // Publish: export the chosen scenario to disk, then open a prefilled hub post
  // where the author drags the downloaded bundle into the description.
  const handlePublish = async (scenario) => {
    setPublishPickerOpen(false);
    clearBanners();
    try {
      const bundle = await exportScenarioBundle(scenario.id);
      // If this scenario's custom basemap is already on the community hub,
      // reference it instead of re-embedding the whole image (smaller bundle).
      const dedup = await dedupeScenarioBundleBackground(bundle).catch(() => ({ referenced: false, needsPublish: false }));
      const split = dedup.referenced ? null : await splitScenarioBundleImage(bundle).catch(() => null);
      // ALWAYS ship a .zip. GitHub issue attachments reject a bare .json, so a
      // scenario with no splittable image — e.g. a geometry-only preset like WWII,
      // whose custom borders live in an embedded regions.geojson, not a basemap —
      // could never actually be dragged into the post: the download looked fine, but
      // the share was impossible. Wrapping scenario.json in a zip makes EVERY scenario
      // attachable. A custom image basemap still rides alongside as a real file
      // (scenario.json + basemap + preview) when there is one, instead of bloating the
      // JSON as a base64 data URL.
      const files = {};
      let extra;
      if (split) {
        delete bundle.assets.backgroundData; // the image now rides in the zip as a real file
        files[split.imageName] = split.imageBytes;
        if (split.previewBytes) files[split.previewName] = split.previewBytes;
        extra =
          " Its custom basemap is bundled inside the .zip, so the scenario is self-contained — just drag the one file." +
          " (To also list the basemap on its own in the community Basemaps tab, open the editor's Basemap picker and choose Share.)";
      } else {
        extra = dedup.referenced
          ? " Its custom basemap was reused from the community hub, so the file stays small."
          : "";
      }
      // The cover rides inside the .zip as its own file (cover.<ext>) so the bundle is
      // complete and browsable on its own. It ALSO downloads separately, because GitHub
      // can't render an image that lives inside a .zip: the author drags that copy into
      // the post, where the hub reads it as the card cover — like a basemap/flag preview.
      // The copy inside the .zip is what import reads, so the .zip stays self-contained.
      let hasCover = false;
      let coverBlob = null;
      let coverDownloadName = "";
      const cover = bundle.assets?.cover;
      if (cover?.mode === "embedded" && cover.data) {
        const ext = /png/i.test(cover.contentType || "") ? "png" : /webp/i.test(cover.contentType || "") ? "webp" : "jpg";
        try {
          coverBlob = await (await fetch(`data:${cover.contentType || "image/jpeg"};base64,${cover.data}`)).blob();
          files[`cover.${ext}`] = new Uint8Array(await coverBlob.arrayBuffer());
          coverDownloadName = `${scenario.id}-cover.${ext}`;
          hasCover = true;
        } catch { /* the cover is a nicety — never block the publish over it */ }
      }
      // The heavy assets ride as real entries rather than as base64 inside
      // scenario.json, which is most of what a shared map weighs
      // (src/runtime/bundleFiles.js).
      const lifted = splitBundleFiles(bundle);
      Object.assign(files, lifted.files);
      files["scenario.json"] = JSON.stringify(lifted.bundle);
      // Said in the file too, for whoever it reaches (scenarioLicense.js).
      files[SCENARIO_LICENSE_FILE] = SCENARIO_LICENSE_TEXT;
      const fileName = `${scenario.id}-scenario.zip`;
      const zipped = await zipBundle(files);
      saveBlobToDisk(zipped, fileName);
      if (coverBlob && coverDownloadName) saveBlobToDisk(coverBlob, coverDownloadName);
      // When the scenario carries a basemap, tag the post with the basemap hash so
      // the community Basemaps browser (which surfaces scenario-carried basemaps) can
      // dedupe it against dedicated posts. When it carries custom flags, tag the
      // count so the flag picker's Community tab surfaces the post as an
      // installable flag pack without downloading every bundle first. Harmless if
      // the scenario form has no such field — GitHub ignores unknown prefills.
      const customFlagCount = await countPublishableFlags(bundle.assets?.flags?.data);
      // The scenario's publish key, written into the post: finding it there is
      // how this install later learns which post is its player's own, and so
      // which posts' comments to read for suggested changes. The same key for
      // every post made of this scenario; the scenario keeps it, until its
      // player unlinks the post. That is for good (server/hubProvenance.js):
      // the record and its key go, so this mints another, and the post made
      // now is followed while the unlinked one is never found again.
      const publishKey = scenario.hubPublished?.key || newPublishKey();
      const technicalLines = [
        ...(split ? [`Basemap-Hash: ${split.hash}`, `Basemap-Kind: ${split.kind}`] : []),
        ...(customFlagCount > 0 ? [`Flags-Count: ${customFlagCount}`] : []),
        `${SCENARIO_KEY_LINE}: ${publishKey}`,
      ];
      const scenarioUrl =
        `${HUB_NEW_POST_URL}&title=${encodeURIComponent(`[Scenario] ${scenario.name}`)}` +
        `&technical=${encodeURIComponent(technicalLines.join("\n"))}`;
      // A browser lets a click open a window only for a moment, and the export
      // above can outlast it (web, Android), so the page may be blocked, and
      // with noopener window.open says nothing either way. Try anyway (the
      // desktop app always opens it), and keep the post as a link the player
      // can click (publishPostUrl).
      window.open(scenarioUrl, "_blank", "noopener");
      extra += describeScenarioTiledBasemap(bundle);
      setPublishPostUrl(scenarioUrl);
      // After the page is open: this write is not worth losing the page over.
      if (!scenario.hubPublished?.key) {
        saveScenario(scenario.id, {
          hubPublished: { ...(scenario.hubPublished ?? {}), key: publishKey, publishedAt: new Date().toISOString() },
        }).catch((nextError) => console.warn("[hub] could not record the publish key:", nextError));
      }
      setNotice(
        `${hasCover ? `"${fileName}" and its cover image were` : `"${fileName}" was`} downloaded. ` +
          (hasCover
            ? "On the GitHub post page, drag both files into the Description box, then submit."
            : "On the GitHub post page, drag that file into the Description box, then submit.") +
          " If that page did not open, use the Open the GitHub post button." +
          `${hasCover ? " The cover image becomes the card's preview in the hub." : ""}${extra}`,
      );
      if (zipped.size > GITHUB_ATTACHMENT_LIMIT) {
        setError(`"${fileName}" is ${(zipped.size / 1e6).toFixed(1)} MB, and GitHub takes files of up to 25 MB, so the post will refuse it. In the map editor select the scenario's most detailed regions, press Simplify, save, and publish again.`);
      }
    } catch (nextError) {
      setError(`Publish failed: ${nextError.message}`);
    }
  };

  const finishInstall = () => {
    const { postId, playNext } = missingMap;
    setMissingMap(null);
    if (playNext && selectedPostRef.current?.id === postId) onPlay?.(playNext);
  };

  return (
    // As the main menu's Community tab (fullPage) the surrounding page owns
    // scrolling; as a floating panel it caps its own height and scrolls itself.
    <div className="hub" style={{ color: "var(--orb-text)", ...(fullPage ? {} : { maxHeight: `calc(${APP_HEIGHT} - 11rem)`, overflowY: "auto", paddingRight: "0.2rem" }) }}>
      {missingMap?.basemaps && (
        <DetailedMapsInstallOffer key={missingMap.postId} offers={missingMap.basemaps} onDone={finishInstall} />
      )}
      {missingMap?.basemap && (
        <TiledBasemapOffer
          key={`${missingMap.basemap.id}@${missingMap.basemap.version}`}
          basemap={missingMap.basemap}
          atInstall
          onDone={finishInstall}
          onDismiss={finishInstall}
        />
      )}
      {selectedPost ? (
        <ScenarioDetail
          post={selectedPost}
          busy={busyId === selectedPost.id}
          onImport={handleImport}
          onPlay={onPlay}
          library={libraryOf(selectedPost)}
          armed={armedId === selectedPost.id}
          onBack={backToGrid}
          notice={notice}
          error={error}
          touch={touch}
        />
      ) : (
        <div style={{ width: "100%" }}>
          {/* The page's help on the left, wrapping in its own room, and its
              controls together on the right: beside the main menu's rail the
              row is narrower, and the controls must not be pushed apart. */}
          <div style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: "0.5rem 1rem", marginBottom: "0.9rem" }}>
            <div style={{ color: "var(--orb-muted)", flex: "1 1 20rem", fontSize: "var(--orb-small)", lineHeight: 1.5, minWidth: 0 }}>
              The Official badge marks scenarios posted by the game team. Open a title to read the full description.
            </div>
            <div className="hub-filter" style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: "0.5rem", justifyContent: "flex-end", marginLeft: "auto" }}>
            <input
              type="text"
              className="oh-tap-row"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search scenarios…"
              aria-label="Search community scenarios"
              style={searchInputStyle}
            />
            <span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", fontWeight: 600 }}>Start date</span>
            <input
              type="text"
              className="oh-tap-row"
              aria-invalid={Boolean(dateFrom && !fromBound)}
              value={dateFrom}
              onChange={(event) => setDateFrom(event.target.value)}
              placeholder="From"
              aria-label="From"
              style={{ ...searchInputStyle, minWidth: 0, width: "6.5rem", borderColor: dateFrom && !fromBound ? "var(--orb-risk-line)" : "var(--orb-line-soft)" }}
            />
            <input
              type="text"
              className="oh-tap-row"
              aria-invalid={Boolean(dateTo && !toBound)}
              value={dateTo}
              onChange={(event) => setDateTo(event.target.value)}
              placeholder="To"
              aria-label="To"
              style={{ ...searchInputStyle, minWidth: 0, width: "6.5rem", borderColor: dateTo && !toBound ? "var(--orb-risk-line)" : "var(--orb-line-soft)" }}
            />
            {((dateFrom && !fromBound) || (dateTo && !toBound)) && <span className="hub-warning" role="alert">Use a year or a date like 1900-01-01.</span>}
            {(dateFrom || dateTo) && (
              <button type="button" className="oh-tap-row" onClick={() => { setDateFrom(""); setDateTo(""); }} style={touchFit(pillButton, touch)}>
                Clear
              </button>
            )}
            <button type="button" className="oh-tap-row" onClick={() => load(true)} style={touchFit(pillButton, touch)}>Refresh</button>
            <button
              type="button"
              className="oh-tap-row"
              onClick={() => setPublishPickerOpen((open) => !open)}
              style={touchFit({ ...pillButton, background: "var(--orb-hover)", borderColor: "var(--orb-line)" }, touch)}
            >
              Publish to Hub
            </button>
            <a href={HUB_URL} target="_blank" rel="noopener noreferrer" className="oh-tap-row" style={touchFit({ ...pillButton, textDecoration: "none" }, touch)}>
              Open Hub ↗
            </a>
                        <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" className="oh-tap-row" style={touchFit({ ...pillButton, fontWeight: 700, gap: "0.45rem", textDecoration: "none" }, touch)}>
              <DiscordMark size="1.05rem" />
              Join the Discord
            </a>
            </div>
          </div>

          <div style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", marginBottom: "0.7rem" }}>
            Scenarios on the Hub are released under CC BY 4.0.
          </div>

          {publishPickerOpen && (
            <div style={{ background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", marginBottom: "0.9rem", padding: "0.8rem" }}>
              <div style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", marginBottom: "0.55rem" }}>
                Pick a scenario to publish. Its bundle downloads to your computer, and a prefilled hub post opens —
                drag the downloaded file into the Description box there and submit.
              </div>
              {/* Said before the scenario is chosen: choosing one is what publishes it. */}
              <div style={{ background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", fontSize: "var(--orb-small)", lineHeight: 1.5, marginBottom: "0.6rem", padding: "0.55rem 0.7rem" }}>
                <div style={{ fontWeight: 700 }}>Everything you publish to the Hub is released under CC BY 4.0.</div>
                <div>Only publish what you made yourself, or what you may share under this licence.</div>
                <a href={SCENARIO_LICENSE_URL} target="_blank" rel="noopener noreferrer" style={{ color: "var(--orb-text)" }}>About CC BY 4.0 ↗</a>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                {scenarios.map((scenario) => (
                  <button key={scenario.id} type="button" className="oh-tap-row" onClick={() => handlePublish(scenario)} style={touchFit(pillButton, touch)}>
                    {scenario.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <StatusBanner notice={notice} error={error} />
          {publishPostUrl && (
            <a href={publishPostUrl} target="_blank" rel="noopener noreferrer" className="oh-tap-row" style={touchFit({ ...pillButton, marginBottom: "0.9rem", textDecoration: "none" }, touch)}>
              Open the GitHub post ↗
            </a>
          )}

          {/* While the hub's list is on its way: its cards' outlines, in the
              browse grid they will fill, never the word "Loading"
              (menuSkeleton.jsx). A screen reader is told in these words. */}
          {!posts && !error && (
            <CommunitySkeleton count={isMobile ? 3 : 8} gridTemplate={COMMUNITY_GRID_TEMPLATE} label="Loading community scenarios…" />
          )}

          {rows && (
            searchQuery.trim() ? (
              <ScenarioRow
                title={`Results (${searchResults.length})`}
                posts={searchResults}
                busyId={busyId}
                onImport={handleImport}
                onSelect={selectPost}
                emptyText="No scenarios match your search."
                layout="grid"
                touch={touch}
                isMobile={isMobile}
                libraryOf={libraryOf}
                armedId={armedId}
              />
            ) : (
              <>
                {rows.pinned.length > 0 && (
                  <ScenarioRow
                    title="Featured"
                    posts={rows.pinned}
                    busyId={busyId}
                    onImport={handleImport}
                    onSelect={selectPost}
                    touch={touch}
                    isMobile={isMobile}
                    libraryOf={libraryOf}
                    armedId={armedId}
                  />
                )}
                <div style={{ alignItems: isMobile ? "stretch" : "flex-end", display: "flex", flexDirection: isMobile ? "column" : "row", gap: "0.7rem", justifyContent: "space-between", margin: "1.4rem 0 0.8rem" }}>
                  <div>
                    <h2 className="hub-title">Browse Community</h2>
                  </div>
                  <div className="orb-tabs" style={{ flexWrap: "wrap" }}>
                    {[['installs', 'Most Installed'], ['likes', 'Most Liked'], ['recent', 'Newest']].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className="orb-tab"
                        aria-pressed={browseSort === value}
                        onClick={() => setBrowseSort(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <ScenarioRow
                  title=""
                  posts={rows.browse}
                  busyId={busyId}
                  onImport={handleImport}
                  onSelect={selectPost}
                  emptyText="No community scenarios in this view."
                  layout="grid"
                  touch={touch}
                  isMobile={isMobile}
                  libraryOf={libraryOf}
                  armedId={armedId}
                />
              </>
            )
          )}
        </div>
      )}
    </div>
  );
};

export default CommunityPanel;
