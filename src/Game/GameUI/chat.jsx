/*! Open Historia — portions (era diplomacy + mobile panel sizing) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { GuidePreview } from "./GuideButton.jsx";
import { DockButton } from "./orbis/Frame.jsx";
import { Dialog } from "./orbis/Dialog.jsx";
import { Report } from "./orbis/Report.jsx";
import { Button, Field, Figure, Icon, Label, Meta, Panel, Row, Scroll, Tab, Tabs, Write } from "./orbis/parts.jsx";
import { MapPanel } from "./orbis/MapPanel.jsx";
import "./conversation.css";
import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { APP_HEIGHT, SAFE_BOTTOM, SAFE_LEFT, SAFE_RIGHT, SAFE_TOP, isTouchPrimary, useCanHover, useTouchPrimary } from "../../runtime/mobileUi.js";
import { isComposerSendKey } from "../../runtime/composerKeys.js";
import { governs } from "../../runtime/leaders.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { useBackToClose } from "../../runtime/backToClose.js";
import { dedupeByName, landHolderNames, pickableCountries } from "../../runtime/countryList.js";
import ReactDOM from "react-dom";
import { sendDiplomaticMessage, startDiplomaticChat, loadDiplomaticHistory } from "../AI/main.jsx";
import { answerPeaceInChat, checkDemandReply, ensureCountryAssessed, noteTalk, processPendingEventOutreach, runChatActionBatch, suggestDiplomaticReply, wordDiplomaticMessage } from "../AI/gameplayLazy.js";
import { CallToArmsCard, PeaceOfferCard, PeaceTermsForm, sendPeaceAnswer } from "./warAndPeace.jsx";
import { describeTerms, warBetween } from "../../runtime/peaceTerms.js";
import { peaceOffersForThread, placePeaceOffers } from "./peacePlacement.js";
import { createPlayerPollEvent, eventsFromLegacyChat, projectChatThread } from "../../runtime/chatThreads.js";
import { openDemandOf, placeDemandCards, playerAnswerEvent, playerDemandEvent } from "../../runtime/demandCheck.js";
import { describeChatCutIn, planChatReveal, randomChatRevealPauseMs } from "../AI/chatActions.js";
import { logForNextStep, startChatReveal } from "./chatReveal.js";
import { campaignChanged } from "../../runtime/campaignGuard.js";
import { assertNoTurnRunning, isChatGenerationLikely, subscribeChatGeneration } from "../AI/simulationStatus.js";
import { guardConversation, holdRoundReturn } from "../AI/roundBarrier.js";
import {
    COLLECTION_FOCI, MAX_ACTIVE_SPIES, OPERATION_INSTRUCTIONS_MAX, OPERATION_KINDS, activeSpies, cancelOperation, deploySpy, expelSpy,
    foreignSpies, intelligenceOf, normalizeIntercepts, normalizeSpies, operationCaptureChance, operationSuccessChance, orderOperation,
    recallSpy, redactExchange, setCoverStory, setSpyFocus, signalClarity, turnSpy,
} from "../../runtime/spycraft.js";
import { isSeal, newSeal, openExchange, openPoliticalAssessment } from "../../runtime/spySeal.js";
import { useActiveFeatures } from "../../runtime/gameFeatures.js";
import { Actions } from "./actions";
// (lifeChat.jsx draws the talks of a person with this file's own parts, exported below: the two import each other,
// and neither uses the other before both are loaded.)
import { LifeChat } from "./lifeChat.jsx";
import { LifeActions } from "./lifeActions.jsx";
import { Social } from "./social.jsx";
import { DOCK_BOTTOM_REM, DOCK_HEIGHT_REM, DOCK_LEFT_REM, useDockGeometry } from "./hudDock.js";
import { documentsReadableBy, isDocumentExchange } from "../../runtime/reportDelivery.js";
import { Presence } from "./presence.jsx";
import StorageProblemNotice from "./storageProblemNotice.jsx";
import { useMainMenuOpen } from "./libraryBar";
import {
    JSON_URLS,
    getNationFlags,
    loadCountryNames as loadCachedCountryNames,
    loadRegionCatalog,
    readJson,
} from "../../runtime/assets.js";
import { bundledFlagUrl, flagImageUrlFromGid } from "../../runtime/countryFlags.js";
import { resolvePolityFlag } from "../../runtime/polityFlags.js";
import { fetchCommunityFlags, loadCommunityFlagDataUrl } from "../../runtime/communityFlags.js";
import { logDebugEvent } from "../../runtime/debugLog.js";
import { getLibraryState } from "../../runtime/library.js";
import { readChatsState, writeChatsState, readWorldState, readWorldStateView, writeWorldState, applyProjectOpsToWorld, viewAsSeen, mergeChatKnowledgeCursors } from "../../runtime/gameState.js";
import { describeRole, livePuppetsFor, puppetKindLabel } from "../../runtime/puppets.js";
import { buildThreadCatchUp } from "../AI/conversationCatchUp.js";
import { spyOperationOps } from "../../runtime/projects.js";
import Markdown, { MarkdownStyleInjector } from "./markdown.jsx";
import { chatTextDirection } from "../../runtime/i18n.js";
import { uiString } from "../../runtime/translator.js";
import { compareGameDates, formatGameDateReadable, normalizeGameDate, parseGameDate } from "../../runtime/gameDates.js";
import { refreshRuntimeState, subscribeRuntime } from "../../runtime/runtimeStore.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { UNSEEN_EVENTS_CHANGED, withoutUnseenChats, withoutUnseenIntercepts, withoutUnseenMessages, withoutUnseenReports } from "../../runtime/unseenEvents.js";
import { GovernmentMind, hasGovernmentMind } from "./governmentMind.jsx";
import { unseenEventIdsFor, useUnseenEventIds } from "./useUnseenEvents.js";
import InstitutionsWorkspace, { Emblem as InstitutionEmblem, Facts as InstitutionFacts, SmallPill as InstitutionPill } from "./InstitutionsWorkspace.jsx";
import { buildInstitutionDiplomacyView } from "../../runtime/institutionalDiplomacyView.js";
import { ensureInstitutionalChannel } from "../../runtime/institutionalChannels.js";
import { commitInstitutionalPlayerMessage } from "../../runtime/institutionalGovernance.js";
import { buildPlayerPoliticalKnowledgeView } from "../../runtime/politicalKnowledge.js";
import { commitInstitutionLifecycleCommand, institutionLifecycleCasesForPolity, institutionLifecycleConversationState, institutionPortfolioForPolity } from "../../runtime/institutionLifecycle.js";
import { buildLifecycleReplyRevealPlan } from "./institutionLifecyclePresentation.js";
import { setOpenConversation } from "../../runtime/openConversation.js";

// Who the player is and when it is: all this panel reads of game.json.
const selectGameIdentity = (game) => ({
    country: game?.country || "",
    gameDate: game?.gameDate || "",
    startDate: game?.startDate || "",
});

// ── Storage ───────────────────────────────────────────────────────────────────

// A chat's id is a string once stored (gameState.js normalizeChatEntry), so a
// new chat is given one from the start, and ids are compared as strings: a
// numeric id from before never matched its stored copy, and every message
// after the first store sync was shown but not saved.
const newChatId = () => `chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const sameChatId = (a, b) => a != null && b != null && String(a) === String(b);

// Whether the save landed: a failed one is said in the panel and kept in
// memory for its Retry.
const saveAllChats = async (chats) => {
    try {
        await writeChatsState(chats);
        return true;
    } catch (err) {
        console.error("Failed to save chats:", err);
        return false;
    }
};

// How far each leader has been shown of its other threads
// (AI/crossChatKnowledge.js), merged into world state (gameState.js
// mergeChatKnowledgeCursors: queued, coalesced and quiet).
const saveChatKnowledgeCursors = async (cursors) => {
    try {
        await mergeChatKnowledgeCursors(cursors);
    } catch (err) { console.error("Failed to save what each leader has been shown:", err); }
};

// null when the read FAILED, never []: an empty list here is taken for the
// player's conversations, and the next save would write it over them.
const loadAllChats = async ({ force = false } = {}) => {
    try {
        return await readChatsState({ force });
    } catch (err) {
        logDebugEvent("diplomacy", "The conversations could not be loaded; nothing is saved until they are.", err, { problem: true });
        return null;
    }
};

// ── What a thread missed ──────────────────────────────────────────────────────

// The moment the player is writing from: the events they have been shown and the
// date of the last of them — while a skip is being revealed, the reveal's front
// (gameState.js viewAsSeen). The player's line is dated there, so the thread's
// next catch-up picks up what the rest of the reveal showed.
const readSeenChatMoment = async (gameDate) => {
    try {
        const [events, world] = await Promise.all([
            readJson(JSON_URLS.events, { defaultValue: [] }),
            readJson(JSON_URLS.world, { defaultValue: {}, clone: false }),
        ]);
        const seen = await viewAsSeen({ world, events, game: { gameDate } });
        return { events: seen.events, date: seen.game?.gameDate || gameDate || "" };
    } catch {
        return { events: [], date: gameDate || "" };
    }
};

// The votes cast in this thread since an AI participant last spoke — the one
// thing the thread's own log knows that the leaders were not there to see.
const votesSinceLastTurn = (chat, player) => {
    const log = Array.isArray(chat?.events) ? chat.events : [];
    if (!log.length) return [];
    const me = String(player ?? "").trim().toLowerCase();
    const lastLeaderLine = log.reduce((at, entry, index) => (
        entry?.kind === "message" && entry.by && entry.by.trim().toLowerCase() !== me ? index : at
    ), -1);
    const { polls } = projectChatThread(log);
    return log.slice(lastLeaderLine + 1)
        .filter((entry) => entry?.kind === "poll_vote_cast")
        .map((entry) => {
            const poll = polls.find((candidate) => candidate.id === entry.pollId);
            const option = poll?.options.find((candidate) => candidate.id === entry.optionId);
            return poll && option ? `${entry.by} voted "${option.label}" on "${poll.question}"` : "";
        })
        .filter(Boolean);
};

// What the world did since this thread last spoke (AI/conversationCatchUp.js):
// nothing for a thread's first line, or when nothing moved and nobody voted.
const buildLeaderCatchUp = (messages, chat, player, moment) => {
    const previous = [...(Array.isArray(messages) ? messages : [])].reverse()
        .find((msg) => (msg.role === "user" || msg.role === "leader") && msg.time);
    if (!previous) return { text: "", label: "" };
    return buildThreadCatchUp({
        previousDate: previous.time,
        currentDate: moment?.date || "",
        events: moment?.events ?? [],
        votesSince: votesSinceLastTurn(chat, player),
        compareDates: compareGameDates,
        formatDate: (value) => formatGameDateReadable(value) || value,
    });
};

// ── PMTiles country loader ────────────────────────────────────────────────────

const loadCountryNames = async () => {
    return loadCachedCountryNames();
};

const countryMatchesIdentity = (country, identity) => {
    const normalizedIdentity = String(identity ?? "").trim().toLowerCase();
    if (!normalizedIdentity) return false;
    return [country?.name, country?.code]
        .some(value => String(value ?? "").trim().toLowerCase() === normalizedIdentity);
};

// Diplomacy is always presented from the player's point of view. A direct
// thread with France should read "France", not "Player Country, France".
// Explicitly renamed threads still win, but the generated fallback only names
// the people on the other side of the table.
const diplomaticCounterparts = (countries, playerCountry) => {
    const list = Array.isArray(countries) ? countries.filter(Boolean) : [];
    const others = list.filter((country) => !countryMatchesIdentity(country, playerCountry));
    return others.length ? others : list;
};

const summarizeDiplomaticParticipants = (countries) => {
    const names = (Array.isArray(countries) ? countries : []).map((country) => String(country?.name || "").trim()).filter(Boolean);
    if (!names.length) return "Unknown participant";
    if (names.length === 1) return names[0];
    if (names.length === 2) return `${names[0]} & ${names[1]}`;
    return `${names[0]}, ${names[1]} + ${names.length - 2}`;
};

// ── Flags ─────────────────────────────────────────────────────────────────────
// Country flags render as images rather than emoji. Resolution order per
// country, the same as the map, the polity badge and the country panel:
//   1. polityFlags.js resolvePolityFlag — the scenario author's flag for the
//      polity (flags.json, by stable key, name or alias), a legacy per-polity
//      flag, an explicit map reference, then the stock flag of the polity's
//      own identity. This is what makes a 1911 Kingdom of Greece or a Russian
//      flag over the Grand Duchy of Finland show up here and not only on the
//      map — the picker used to jump straight to flagcdn for any name that
//      had a modern country code, which is the wrong flag for every
//      historical polity.
//   2. flagcdn.com artwork by code, then by name (countryFlags.js) — the
//      resolver declines when a stock identity is ambiguous (two Chinas, a
//      Pakistan beside an Islamic Republic of Pakistan) and the picker's code
//      still knows which one this tile is.
//   3. the scenario's flags.json by code, then a community-hub flag post.


// "code::name" -> Promise<string|null>. Module-level so every component asking
// about the same country shares one resolution, and the hub/flags.json are
// each fetched once.
const flagUrlCache = new Map();
let communityFlagsPromise = null;
let nationFlagsPromise = null;

const getCommunityFlagPosts = () => {
    if (!communityFlagsPromise) communityFlagsPromise = fetchCommunityFlags().catch(() => []);
    return communityFlagsPromise;
};

// getNationFlags() itself memoizes on the scenario token and is invalidated on
// write (see assets.js), so this wrapper only needs its own promise for the
// duration of one resolveFlagImageUrl batch
const getScenarioFlagMap = () => {
    if (!nationFlagsPromise) nationFlagsPromise = getNationFlags().catch(() => ({}));
    return nationFlagsPromise;
};

const findCommunityFlagPost = (posts, { code, name }) => {
    const normalizedCode = String(code ?? "").trim().toUpperCase();
    const normalizedName = String(name ?? "").trim().toLowerCase();
    return posts.find((post) => {
        if (post.fromScenario || !post.imageUrl) return false;
        // Flag-Polity is the exact name the flag was shared for: compared as is.
        if (post.polity && post.polity === String(name ?? "").trim()) return true;
        if (normalizedCode && post.code && post.code.toUpperCase() === normalizedCode) return true;
        return normalizedName && String(post.title ?? "").trim().toLowerCase() === normalizedName;
    }) ?? null;
};

// The read-only world view: resolvePolityFlag needs the polity records
// (aliases, mapRefs, legacy flags) to find an authored flag by identity.
const getWorldForFlags = () => readWorldStateView().catch(() => ({}));

// Who holds land, read from the map each time a picker opens, so a country
// absorbed a moment ago is already gone from it (countryList.js). Null until
// read, and on any failure: the pickers then list everyone rather than hide a
// country on a guess.
const useLandHolders = (active) => {
    const [state, setState] = useState({ holders: null, world: null });
    useEffect(() => {
        if (!active) return undefined;
        let cancelled = false;
        Promise.all([loadRegionCatalog(), readWorldStateView()])
            .then(([regions, world]) => {
                if (!cancelled) setState({ holders: landHolderNames(regions, world), world });
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [active]);
    return state;
};

const resolveFlagImageUrl = ({ code, name } = {}) => {
    if (!code && !name) return Promise.resolve(null);
    const key = `${code ?? ""}::${name ?? ""}`;
    if (flagUrlCache.has(key)) return flagUrlCache.get(key);

    const promise = Promise.all([getScenarioFlagMap(), getWorldForFlags()])
        .then(([flags, world]) => {
            try {
                const resolved = resolvePolityFlag({ polity: { name, code }, world: world || {}, flags: flags || {} });
                if (resolved?.imageUrl) return resolved.imageUrl;
            } catch {
                /* fall through to the stock artwork */
            }
            const builtIn = flagImageUrlFromGid(code) ?? flagImageUrlFromGid(name);
            if (builtIn) return builtIn;
            const scenarioFlag = code && flags?.[code];
            if (scenarioFlag) return scenarioFlag;
            return getCommunityFlagPosts()
                .then((posts) => {
                    const match = findCommunityFlagPost(posts, { code, name });
                    return match ? loadCommunityFlagDataUrl(match).catch(() => null) : null;
                })
                .catch(() => null);
        })
        .catch(() => flagImageUrlFromGid(code) ?? flagImageUrlFromGid(name) ?? null);

    flagUrlCache.set(key, promise);
    return promise;
};

// Resolved URLs are cached for the session, so they have to be dropped when the
// answer can change: the author saves a flag (assets.js dispatches this on the
// flags write) or another save becomes active (its own flags, its own world).
if (typeof window !== "undefined") {
    const dropFlagCaches = () => {
        flagUrlCache.clear();
        nationFlagsPromise = null;
    };
    window.addEventListener("oh:flags-updated", dropFlagCaches);
    window.addEventListener("oh:active-game-changed", dropFlagCaches);
}

const useCountryFlagUrl = ({ code, name } = {}) => {
    const [url, setUrl] = useState(null);
    useEffect(() => {
        let cancelled = false;
        setUrl(null);
        resolveFlagImageUrl({ code, name }).then((resolved) => { if (!cancelled) setUrl(resolved); });
        return () => { cancelled = true; };
    }, [code, name]);
    return url;
};

const useCountryFlagUrls = (countries) => {
    const depsKey = countries.map(c => `${c.name}:${c.code ?? ""}`).join(",");
    const [urls, setUrls] = useState({});
    useEffect(() => {
        let cancelled = false;
        Promise.all(
            countries.map(({ name, code }) => resolveFlagImageUrl({ code, name }).then((url) => [name, url])),
        ).then((entries) => { if (!cancelled) setUrls(Object.fromEntries(entries)); });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [depsKey]);
    return urls;
};

// Renders the resolved flag image, or the fallback glyph while unresolved/unmatched.
const FlagImg = ({ url, alt = "", size = "1em", width, height }) => {
    const w = width ?? size;
    const h = height ?? size;
    return url ? (
        <img
            src={bundledFlagUrl(url)}
            alt={alt}
            style={{
                width: w, height: h, objectFit: "cover", borderRadius: "var(--orb-radius-in)",
                display: "inline-block", verticalAlign: "middle",
                boxShadow: "var(--orb-shadow)", flexShrink: 0,
            }}
        />
    ) : (
        <span aria-hidden="true" style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            width: w, height: h, verticalAlign: "middle", fontSize: size, flexShrink: 0,
        }}><Icon name="flag" /></span>
    );
};

// ── ThinkingDots ──────────────────────────────────────────────────────────────

const ThinkingDots = ({ label = "Thinking" }) => {
    const [dots, setDots] = useState(0);
    useEffect(() => {
        const iv = setInterval(() => setDots(d => (d + 1) % 4), 500);
        return () => clearInterval(iv);
    }, []);
    return <span style={{ opacity: 0.6 }}>{label}{".".repeat(dots)}&nbsp;</span>;
};

// Cycles 1-3 dots (never empty, unlike ThinkingDots' 0-3) — used where there's
// no room for surrounding words, just the toolbar badge and the list banner
// below signalling "something is being generated" on their own.
const PulsingDots = () => {
    const [dots, setDots] = useState(1);
    useEffect(() => {
        const iv = setInterval(() => setDots(d => (d % 3) + 1), 450);
        return () => clearInterval(iv);
    }, []);
    return <>{".".repeat(dots)}</>;
};

// ── Icons ─────────────────────────────────────────────────────────────────────

const SearchIcon = () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
    </svg>
);

const BackIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 12H5M12 5l-7 7 7 7"/>
    </svg>
);

// Drawn rather than typed, like every other icon here. The list row used the
// U+1F5D1 emoji, which has no colour glyph in Windows' default UI font and falls
// back to a monochrome symbol face; an inline SVG renders the same everywhere and
// matches the stroke weight of its neighbours.
const TrashIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M3 6h18" />
    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
    </svg>
);

export const RetryIcon = () => (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <path d="M21 3v6h-6" />
    </svg>
);

const SendIcon = () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M22 2 11 13" />
    <path d="m22 2-7 20-4-9-9-4Z" />
    </svg>
);

const CopyIcon = () => (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
);

const EditPencilIcon = () => (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    <path d="m15 5 4 4" />
    </svg>
);

// The composer's own words, worded for it (AI/diplomaticWording.js).
export const SparkleIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2L13.5 9.5L21 11L13.5 12.5L12 20L10.5 12.5L3 11L10.5 9.5L12 2Z" />
    </svg>
);

const StopIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
);

const PlusIcon = () => (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
);

// Filled = currently unread (click to mark read, envelope "sealed"); outline =
// currently read (click to mark unread, envelope "opened").
const EnvelopeIcon = ({ filled }) => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3.5 6.5 8.5 6 8.5-6" stroke={filled ? "var(--orb-line-chosen)" : "currentColor"} />
    </svg>
);





// ── Message bubble ────────────────────────────────────────────────────────────

// A binding vote in a conversation (AI/chatActions.js). The AI participants
// vote in the same answer that opens one; the player casts their own, once.
// A poll is a record, not a control panel: there is no closing it and no
// changing a vote, because neither is a thing a government gets to do.
const PollCard = ({ poll, playerCountry, onVote }) => {
    const votes = poll?.votes ?? {};
    const mine = Object.entries(votes).find(([voter]) => voter.toLowerCase() === String(playerCountry ?? "").toLowerCase())?.[1] ?? "";
    const total = Object.keys(votes).length;
    // Who voted for what is each option's tooltip, and a touch screen has no
    // hover to show it: there it is written under the option instead.
    const canHover = useCanHover();
    const isTouch = useTouchPrimary();
    return (
        <div style={{
            background: "var(--orb-hover)",
            border: "1px solid var(--orb-line-chosen)",
            borderRadius: "var(--orb-radius-in)",
            display: "flex",
            flexDirection: "column",
            gap: "0.45rem",
            margin: "0.35rem 0",
            padding: "0.7rem 0.85rem",
        }}>
            <span style={{ fontSize: "var(--orb-meta)", letterSpacing: "0.04em", color: "var(--orb-brass-lit)", textTransform: "uppercase" }}>
                Vote{poll?.openedBy ? ` · called by ${poll.openedBy}` : ""}
            </span>
            <span style={{ fontSize: "var(--orb-base)", fontWeight: 700, lineHeight: 1.35 }}>{poll?.question}</span>
            {(poll?.tally ?? []).map((option) => {
                const chosen = mine === option.id;
                const share = total ? Math.round((option.votes / total) * 100) : 0;
                const voters = Object.entries(votes).filter(([, id]) => id === option.id).map(([voter]) => voter);
                return (
                    <button
                        key={option.id}
                        type="button"
                        className="oh-tap-row talk-poll"
                        disabled={Boolean(mine) || !onVote}
                        onClick={() => onVote?.(option.id)}
                        title={voters.length ? voters.join(", ") : "No vote yet"}
                        style={{
                            // Centred, not stretched, once a thumb-high row is
                            // taller than its text.
                            ...(isTouch ? { alignItems: "center" } : {}),
                            "--share": `${share}%`,
                            border: chosen ? "1px solid var(--orb-line)" : "1px solid var(--orb-line-soft)",
                            borderRadius: "var(--orb-radius-in)",
                            color: "var(--orb-text)",
                            cursor: mine || !onVote ? "default" : "pointer",
                            display: "flex",
                            fontFamily: "inherit",
                            fontSize: "var(--orb-small)",
                            justifyContent: "space-between",
                            padding: "0.4rem 0.6rem",
                            textAlign: "start",
                        }}
                    >
                        <span>
                            {option.label}{chosen && <Icon name="check" />}
                            {!canHover && voters.length > 0 && (
                                <span data-no-translate style={{ color: "var(--orb-muted)", display: "block", fontSize: "var(--orb-meta)", marginTop: "0.15rem" }}>{voters.join(", ")}</span>
                            )}
                        </span>
                        <span data-no-translate style={{ color: "var(--orb-muted)" }}>{option.votes}</span>
                    </button>
                );
            })}
            <span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-meta)" }}>
                {total === 0 ? "Nobody has voted yet" : `${total} vote${total === 1 ? "" : "s"} cast`}
                {mine ? "" : " · your vote is yours to cast"}
            </span>
        </div>
    );
};

const ReactionChip = ({ emoji, members, flagUrlMap }) => {
    const [hovered, setHovered] = useState(false);
    const [pos, setPos] = useState({ x: 0, y: 0 });
    const anchorRef = useRef(null);
    const tooltipRef = useRef(null);
    const names = members.map((member) => member.country);
    // Who reacted is said by this label (the chip shows only flags), and a
    // touch screen has no hover to show it: there a tap shows it, for a few
    // seconds or until the thread scrolls (the label is pinned to the screen,
    // not to the chip).
    const canHover = useCanHover();

    const handleMouseEnter = () => {
        if (anchorRef.current) {
            const rect = anchorRef.current.getBoundingClientRect();
            setPos({ x: rect.left + rect.width / 2, y: rect.top });
        }
        setHovered(true);
    };

    useEffect(() => {
        if (canHover || !hovered) return undefined;
        const hide = () => setHovered(false);
        const timer = setTimeout(hide, 2500);
        window.addEventListener("scroll", hide, true);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("scroll", hide, true);
        };
    }, [canHover, hovered]);

    // Reactions on the player's own lines sit at the right of the thread, and
    // on a phone that is the right edge of the screen: a label centred on the
    // chip ran off it. Measured once drawn and moved back on, before paint.
    useLayoutEffect(() => {
        const tip = tooltipRef.current;
        if (canHover || !hovered || !tip) return;
        const half = tip.offsetWidth / 2;
        const edge = 8;
        tip.style.left = `${Math.min(Math.max(pos.x, edge + half), window.innerWidth - edge - half)}px`;
    }, [canHover, hovered, pos.x]);

    const tooltip = hovered ? ReactDOM.createPortal(
        <div ref={tooltipRef} style={{
            position: "fixed", left: pos.x, top: pos.y - 5, transform: "translate(-50%, -100%)",
            background: "var(--orb-panel)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)",
            boxShadow: "var(--orb-shadow)", padding: ".34rem .48rem", zIndex: 99999, pointerEvents: "none",
            display: "flex", flexDirection: "column", gap: ".2rem", color: "var(--orb-text)", fontSize: "var(--orb-meta)", whiteSpace: "nowrap",
        }}>
            {members.map((member) => (
                <span key={member.country} style={{ display: "inline-flex", alignItems: "center", gap: ".32rem" }}>
                    <FlagImg url={flagUrlMap[member.country] ?? null} alt={member.country} size=".9em" />
                    {member.country}
                </span>
            ))}
        </div>,
        document.body,
    ) : null;

    return (
        <>
        {tooltip}
        <div ref={anchorRef}
            onMouseEnter={canHover ? handleMouseEnter : undefined}
            onMouseLeave={canHover ? () => setHovered(false) : undefined}
            onClick={canHover ? undefined : () => (hovered ? setHovered(false) : handleMouseEnter())}
            title={names.join(", ")} style={{
            minHeight: "1.55rem", padding: ".18rem .42rem", borderRadius: "var(--orb-radius-in)",
            border: "1px solid var(--orb-line-soft)", background: "var(--orb-panel)",
            display: "inline-flex", alignItems: "center", gap: ".28rem", lineHeight: 1, cursor: "default",
            boxShadow: "var(--orb-shadow)",
        }}>
            <span style={{ fontSize: "var(--orb-small)" }}>{emoji}</span>
            {members.length > 1 && <span style={{ fontSize: "var(--orb-meta)", fontWeight: 700, color: "var(--orb-muted)" }}>{members.length}</span>}
            <span style={{ display: "inline-flex", alignItems: "center", marginLeft: members.length > 1 ? ".02rem" : 0 }}>
                {members.slice(0, 3).map((member, index) => (
                    <span key={member.country} style={{ display: "inline-flex", marginLeft: index ? "-.2rem" : 0, zIndex: 3 - index }}>
                        <FlagImg url={flagUrlMap[member.country] ?? null} alt={member.country} width=".78rem" height=".54rem" />
                    </span>
                ))}
            </span>
        </div>
        </>
    );
};

const ReactionStrip = ({ reactions, align = "left" }) => {
    const entries = Object.entries(reactions ?? {})
        .map(([key, value]) => ({ key, country: String(value?.country || key), value }))
        .filter(({ value }) => String(value?.emoji || "").trim());
    const flagUrlMap = useCountryFlagUrls(entries.map(({ country, value }) => ({ name: country, code: value?.code })));
    const groups = [];
    entries.forEach(({ country, value }) => {
        const emoji = String(value?.emoji || "").trim();
        let group = groups.find((candidate) => candidate.emoji === emoji);
        if (!group) {
            group = { emoji, members: [] };
            groups.push(group);
        }
        group.members.push({ country, code: value?.code });
    });
    if (!groups.length) return null;

    return (
        <div data-diplomacy-reactions="multi" style={{
            display: "flex", flexWrap: "wrap", gap: ".28rem", marginTop: ".28rem",
            justifyContent: align === "right" ? "flex-end" : "flex-start",
        }}>
            {groups.map((group) => <ReactionChip key={group.emoji} emoji={group.emoji} members={group.members} flagUrlMap={flagUrlMap} />)}
        </div>
    );
};

// A demand between the player and their own Overlord or Puppet
// (runtime/demandCheck.js, chatThreads.js), drawn like a poll: a card in the
// thread, answered by the side whose move it is, once. Two buttons and your own
// words, the shape of an interactive event's "play it out / let it pass" with an
// angle of your own. It appears only on DEMANDS — every other message from an
// Overlord is just a message.
//
//   the player is the Puppet, the demand open      → Accept · Refuse · an alternative
//   the player is the Puppet, having refused        → the same choice, to think again
//   the player is the Overlord, an alternative on it → Accept it · Reject (optionally revised)
//
// A card sits under the message that made the demand, where the conversation
// reached it, rather than at the foot of the thread.
//
// Only a Refuse costs the Puppet anything, and only once (gameState.js
// chargeRefusals). A refusal is not the end of it: the card stays answerable, so
// a player who thinks better of it agrees to the same demand instead of being
// handed a second one. Rejecting an alternative is demanding again: revised if
// you write something, the original restated if you do not.
const DEMAND_STATUS_TEXT = {
    accepted: "Accepted",
    refused: "Refused",
    settled: "Settled on the alternative",
    superseded: "Replaced by a new demand",
};

const DemandCard = ({ demand, playerCountry, busy = false, onAnswer, onAcceptAlternative, onReject }) => {
    const [text, setText] = useState("");
    const me = String(playerCountry ?? "").trim().toLowerCase();
    const iAmPuppet = String(demand?.target ?? "").trim().toLowerCase() === me;
    const iAmOverlord = String(demand?.by ?? "").trim().toLowerCase() === me;
    const reconsidering = iAmPuppet && demand?.status === "refused";
    const myMovePuppet = iAmPuppet && (demand?.status === "open" || reconsidering);
    const myMoveOverlord = iAmOverlord && demand?.status === "countered";
    const settled = myMovePuppet ? "" : DEMAND_STATUS_TEXT[demand?.status] ?? "";
    const standing = reconsidering ? "Refused" : "";

    const button = (label, onClick, tone = "neutral") => (
        <button
            type="button"
            className="oh-tap-row"
            disabled={busy}
            onClick={onClick}
            style={{
                background: tone === "danger" ? "var(--orb-risk-bg)" : tone === "go" ? "var(--orb-good-bg)" : "var(--orb-raised)",
                border: `1px solid ${tone === "danger" ? "var(--orb-risk-line)" : tone === "go" ? "var(--orb-line-chosen)" : "var(--orb-line-soft)"}`,
                borderRadius: "var(--orb-radius-in)",
                color: "var(--orb-text)",
                cursor: busy ? "default" : "pointer",
                flex: 1,
                fontFamily: "inherit",
                fontSize: "var(--orb-small)",
                fontWeight: 700,
                opacity: busy ? 0.6 : 1,
                padding: "0.4rem 0.6rem",
            }}
        >{label}</button>
    );

    return (
        <div style={{
            background: "var(--orb-watch-bg)",
            border: "1px solid var(--orb-line-chosen)",
            borderRadius: "var(--orb-radius-in)",
            display: "flex",
            flexDirection: "column",
            gap: "0.45rem",
            margin: "0.35rem 0",
            opacity: settled ? 0.7 : 1,
            padding: "0.7rem 0.85rem",
        }}>
            <span style={{ fontSize: "var(--orb-meta)", letterSpacing: "0.04em", color: "var(--orb-brass-bright)", textTransform: "uppercase" }}>
                {iAmOverlord ? `Your demand · of ${demand?.target}` : `Demand · from ${demand?.by}`}
                {settled || standing ? ` · ${settled || standing}` : ""}
            </span>
            <span style={{ fontSize: "var(--orb-base)", fontWeight: 700, lineHeight: 1.35 }}>{demand?.summary}</span>
            {demand?.alternative && (
                <span style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", lineHeight: 1.35 }}>
                    {iAmPuppet ? "You offered instead: " : `${demand?.target} offers instead: `}{demand.alternative}
                </span>
            )}

            {reconsidering && (
                <span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", lineHeight: 1.35 }}>
                    You refused this. You can still change your mind.
                </span>
            )}

            {myMovePuppet && (
                <>
                    <div style={{ display: "flex", gap: "0.4rem" }}>
                        {button(reconsidering ? "Accept after all" : "Accept", () => onAnswer?.("accepted", ""), "go")}
                        {!reconsidering && button("Refuse", () => onAnswer?.("refused", ""), "danger")}
                    </div>
                    <div style={{ display: "flex", gap: "0.4rem" }}>
                        <input
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            placeholder="Or offer an alternative…"
                            disabled={busy}
                            style={{ background: "var(--orb-sunken)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", flex: 1, fontSize: "var(--orb-small)", outline: "none", padding: "0.4rem 0.6rem" }}
                        />
                        {button("Offer", () => { if (text.trim()) { onAnswer?.("alternative", text.trim()); setText(""); } })}
                    </div>
                </>
            )}

            {myMoveOverlord && (
                <>
                    <div style={{ display: "flex", gap: "0.4rem" }}>
                        {button("Accept alternative", () => onAcceptAlternative?.(), "go")}
                        {button("Reject", () => { onReject?.(text.trim()); setText(""); }, "danger")}
                    </div>
                    <input
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                        placeholder="Revise your demand (or leave empty to insist on it)…"
                        disabled={busy}
                        style={{ background: "var(--orb-sunken)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", fontSize: "var(--orb-small)", outline: "none", padding: "0.4rem 0.6rem" }}
                    />
                </>
            )}

            {!settled && !myMovePuppet && !myMoveOverlord && (
                <span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-meta)" }}>
                    {demand?.status === "countered"
                        ? `Waiting for ${demand?.by} to consider the alternative`
                        : `Waiting for ${demand?.target}'s answer`}
                </span>
            )}
        </div>
    );
};

// `face`, `accent` and `children`: somebody who is no country (lifeChat.jsx): what stands for their flag, their
// colour, and their words where they are more than plain text.
export const MessageBubble = ({ msg, onRetry, compact = false, showTime = true, face = null, children = null }) => {
    const isPlayer = msg.role === "user";
    const isError = msg.role === "error";
    const [copied, setCopied] = useState(false);
    const flagUrl = useCountryFlagUrl(isPlayer || isError || face ? {} : { code: msg.code, name: msg.speaker });
    const copyMessage = async () => {
        try {
            if (!navigator.clipboard?.writeText) return;
            await navigator.clipboard.writeText(String(msg.text ?? ""));
            setCopied(true);
            setTimeout(() => setCopied(false), 900);
        } catch { /* the system clipboard can be unavailable */ }
    };
    return (
        <article className="talk-entry" data-compact={compact || undefined} data-mine={isPlayer || undefined} data-error={isError || undefined}>
            <header>
                {!isPlayer && !isError && (face ?? <FlagImg url={flagUrl} alt={msg.speaker} size="1.1rem" />)}
                {isPlayer ? <b>You</b> : isError ? <b>Error</b> : <b data-no-translate={face ? "" : undefined}>{msg.speaker}</b>}
                {isPlayer && msg.catchUpLabel && <Meta title={msg.catchUp || ""}>{msg.catchUpLabel}</Meta>}
                {!isPlayer && showTime && msg.time && <Meta>{formatGameDateReadable(msg.time, "MMM D, YYYY") || msg.time}</Meta>}
                {!isError && (
                    <Button quiet className="talk-copy" data-guide-control="shared-copy" onClick={copyMessage} title={copied ? "Copied" : "Copy message"} aria-label="Copy message">
                        {copied ? <Icon name="check" /> : <CopyIcon />}
                    </Button>
                )}
            </header>
            <div className="talk-words" data-no-translate={isError ? undefined : ""} dir={isPlayer || isError ? undefined : chatTextDirection()}>
                {children ?? (isPlayer ? msg.text : <Markdown className="chat-markdown">{msg.text}</Markdown>)}
            </div>
            <ReactionStrip reactions={msg.reactions} align={isPlayer ? "right" : "left"} />
            {isError && onRetry && <Button onClick={onRetry}><RetryIcon />Retry</Button>}
        </article>
    );
};



const InstitutionRecord = ({ msg }) => {
    const raw = String(msg?.text ?? "").trim();
    if (!raw) return null;
    const established = /institutional channel established\.?$/i.test(raw);
    const text = established ? raw.replace(/\s+institutional channel established\.?$/i, " council opened.") : raw;
    return (
        <div style={{ display: "flex", justifyContent: "center", padding: ".12rem .75rem" }}>
            <div style={{ maxWidth: "76%", display: "inline-flex", alignItems: "center", gap: ".45rem", border: "1px solid var(--orb-line-soft)", background: "var(--orb-raised)", borderRadius: "var(--orb-radius-in)", padding: ".34rem .58rem", color: "var(--orb-muted)", fontSize: "var(--orb-meta)", lineHeight: 1.35 }}>
                <span aria-hidden="true" style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)" }}><Icon name="person" /></span>
                <span style={{ color: "var(--orb-text)", fontSize: "var(--orb-meta)", fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", whiteSpace: "nowrap" }}>Institution record</span>
                <span>{text}</span>
            </div>
        </div>
    );
};

// `label`: "Thinking" while the request is out, "Typing" while a line of the
// table's turn waits to be said.
export const TypingBubble = ({ speaker, code, hint = "", label = "Thinking", face = null }) => {
    const flagUrl = useCountryFlagUrl(face ? {} : { code, name: speaker });
    return (
        <div className="talk-typing" role="status">
            {face ?? <FlagImg url={flagUrl} alt={speaker} size="1.1rem" />}
            <strong data-no-translate={face ? "" : undefined}>{speaker}</strong>
            <span>{label}</span>
            {hint && <Meta>{hint}</Meta>}
        </div>
    );
};

const GroupThinkingBubble = ({ count = 0 }) => (
    <div data-diplomacy-group-thinking="true" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
    <span style={{ fontSize: "var(--orb-small)", color: "var(--orb-muted)", marginBottom: "0.25rem" }}>
        {count > 1 ? `${count} governments` : "Government"}
    </span>
    <div style={{ display: "inline-flex", alignItems: "center", gap: ".55rem", padding: "0.6rem 0.85rem", borderRadius: "var(--orb-radius-in)", backgroundColor: "var(--orb-raised)", fontSize: "var(--orb-small)", color: "var(--orb-muted)" }}>
        <span>Considering the reply</span><ThinkingDots />
    </div>
    </div>
);

const LifecycleThinkingBubble = ({ count = 0 }) => (
    <div data-lifecycle-group-thinking="true" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
    <span style={{ fontSize: "var(--orb-small)", color: "var(--orb-muted)", marginBottom: "0.25rem" }}>
        {count > 1 ? `${count} invited governments` : "Invited government"}
    </span>
    <div style={{ display: "inline-flex", alignItems: "center", gap: ".55rem", padding: "0.6rem 0.85rem", borderRadius: "var(--orb-radius-in)", backgroundColor: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", fontSize: "var(--orb-small)", color: "var(--orb-muted)" }}>
        <span>Considering membership</span><ThinkingDots />
    </div>
    </div>
);

const lifecycleOutcomePresentation = (entry = {}) => {
    const status = String(entry?.status || "pending").trim().toLowerCase();
    if (status === "accepted") return { label: entry?.requestedStatus === "observer" ? "Observer accepted" : "Accepted", tone: "good" };
    if (status === "rejected") return { label: "Declined", tone: "bad" };
    if (status === "pending-approval") return { label: "Awaiting member approval", tone: "live" };
    if (status === "negotiating") return { label: entry?.decision === "delay" ? "Decision delayed" : "Negotiating terms", tone: "neutral" };
    if (status === "resolved") return { label: "Resolved", tone: "good" };
    return { label: "Awaiting response", tone: "neutral" };
};

const LifecycleOutcomePanel = ({ cases = [], institution = null, concluded = false, onViewInstitution = null }) => {
    if (!cases.length) return null;
    return (
        <div data-lifecycle-outcome-panel="true" style={{ marginBottom: ".45rem", padding: ".55rem .62rem", border: `1px solid ${concluded ? "var(--orb-line-chosen)" : "var(--orb-line-soft)"}`, borderRadius: "var(--orb-radius-in)", background: concluded ? "var(--orb-good-bg)" : "var(--orb-raised)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: ".55rem", flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 15rem", minWidth: 0 }}>
                    <div style={{ fontSize: "var(--orb-meta)", fontWeight: 700, color: concluded ? "var(--orb-good)" : "var(--orb-text)" }}>{concluded ? "Membership negotiation concluded" : "Membership responses"}</div>
                    {concluded && institution?.status && <div style={{ marginTop: ".14rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>{institution.name || "Institution"} is now {String(institution.status).replace(/[-_]/g, " ")}.</div>}
                </div>
                {concluded && onViewInstitution && <button type="button" className="oh-tap-row" onClick={onViewInstitution} style={{ border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-raised)", color: "var(--orb-text)", padding: ".28rem .46rem", fontSize: "var(--orb-meta)", fontWeight: 700, cursor: "pointer" }}>View institution →</button>}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: ".3rem", marginTop: ".45rem" }}>
                {cases.map((entry) => {
                    const presentation = lifecycleOutcomePresentation(entry);
                    return <div key={entry.id || entry.polity} style={{ display: "flex", alignItems: "center", gap: ".45rem", minWidth: 0 }}><span style={{ flex: 1, minWidth: 0, fontSize: "var(--orb-meta)", color: "var(--orb-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{entry.polity || "Government"}</span><InstitutionPill tone={presentation.tone}>{presentation.label}</InstitutionPill></div>;
                })}
            </div>
        </div>
    );
};

// The campaign in front of the player, for a write made seconds after the
// turn that produced it (runtime/campaignGuard.js).
const activeCampaignNow = () => String(getLibraryState()?.activeGameId ?? "").trim();

// ── Country selector ──────────────────────────────────────────────────────────

const CountrySelectorModal = ({
    countries, loading, onStart, onCancel,
    title = "Start New Diplomatic Chat",
    subtitle = "Select countries to invite to the conversation",
    selectedLabel = "Selected Countries",
    emptyLabel = "No countries selected yet",
    confirmLabel = (n) => `Chat with ${n} ${n === 1 ? "country" : "countries"}`,
    single = false,
}) => {
    const [search, setSearch]     = React.useState("");
    const [selected, setSelected] = React.useState([]);
    // Deduped before anything is rendered: the tiles and the selection are both
    // keyed by name, so a repeated name collides React keys — the same country
    // appears several times, a search misses what it matched, and clicking one
    // tile marks another selected without highlighting it. countryList.js fixes
    // the source of the duplicates; this makes the picker safe from any source.
    const filtered = useMemo(
        () => dedupeByName(countries).filter(c => c.name.toLowerCase().includes(search.toLowerCase())),
        [countries, search],
    );
    const filteredFlagUrls = useCountryFlagUrls(filtered);
    const selectedFlagUrls = useCountryFlagUrls(selected);
    const isSelectedName = (name) => selected.some(s => s.name === name);
    // single: a spy goes to ONE country, so picking another replaces the pick
    // rather than adding to it, and picking the same one again clears it.
    const toggle = ({ name, code }) => setSelected(prev => prev.some(s => s.name === name)
        ? prev.filter(s => s.name !== name)
        : single ? [{ name, code }] : [...prev, { name, code }]);

    return (
        <Dialog title={title} icon="globe" className="talk-picker" onClose={onCancel} closeLabel="Close">
            <div className="talk-pick-head">
                <Meta>{subtitle}</Meta>
                <Field type="search" autoFocus placeholder="Search countries..." aria-label="Search countries"
                    value={search} onChange={e => setSearch(e.target.value)} />
                <Scroll className="talk-actions">
                    <Label>{selectedLabel}{single ? "" : ` (${selected.length})`}</Label>
                    {!selected.length ? <Meta>{emptyLabel}</Meta> : selected.map(c => (
                        <Button key={c.name} onClick={() => toggle(c)} title={`Remove ${c.name}`}>
                            <FlagImg url={selectedFlagUrls[c.name]} alt="" size="1rem" />{c.name}<Icon name="close" />
                        </Button>
                    ))}
                </Scroll>
            </div>
            <Scroll className="talk-countries">
                {loading && <p>Loading countries…</p>}
                {!loading && !filtered.length && <p>No countries found.</p>}
                {filtered.map(c => (
                    <Row key={c.name} current={isSelectedName(c.name)} aria-pressed={isSelectedName(c.name)} onClick={() => toggle(c)}>
                        <FlagImg url={filteredFlagUrls[c.name] ?? null} alt="" width="1.7rem" height="1.12rem" />
                        <span>{c.name}</span>
                        {isSelectedName(c.name) && <Icon name="check" />}
                    </Row>
                ))}
            </Scroll>
            <div className="talk-pick-foot">
                <Button quiet onClick={onCancel}>Cancel</Button>
                <Button onClick={() => selected.length > 0 && onStart(selected)} disabled={!selected.length}>
                    {confirmLabel(selected.length)}
                </Button>
            </div>
        </Dialog>
    );
};

// ── Conversation view ─────────────────────────────────────────────────────────

// 12rem at the default 16px root, matching the composer's max-height below.
const COMPOSER_MAX_HEIGHT = 192;

// Deleting a chat takes two presses (the list row, the conversation header),
// and the first disarms again when the pointer leaves or the button loses focus,
// so a half-pressed delete never sits waiting to catch a later click. A finger
// does neither dependably: nothing hovers to leave, and iOS Safari never focuses
// a tapped button. On a touch screen the first press disarms itself after a few
// seconds instead, as the advisor's 🗑 does.
const useTouchDisarm = (armed, setArmed) => {
    const canHover = useCanHover();
    useEffect(() => {
        if (canHover || !armed) return undefined;
        const timer = setTimeout(() => setArmed(false), 4000);
        return () => clearTimeout(timer);
    }, [armed, canHover, setArmed]);
};

// Peace in a chat (warAndPeace.jsx): read live from the world, where an answer lands.
const NO_PEACE_ROWS = Object.freeze([]);
const selectPeaceOffers = (world) => (Array.isArray(world?.peaceOffers) ? world.peaceOffers : NO_PEACE_ROWS);
const selectCallsToArms = (world) => (Array.isArray(world?.callsToArms) ? world.callsToArms : NO_PEACE_ROWS);
const selectWars = (world) => (Array.isArray(world?.wars) ? world.wars : NO_PEACE_ROWS);

// `reply`: it is something to say, suggested where nothing was typed, and no other wording for what was.
// `tried`: what the replies suggested so far did, so that the next does something else.
const NO_WORDING = Object.freeze({ busy: false, text: "", error: "", reply: false, tried: [] });

const ConversationView = ({ chat, playerCountry, gameDate, world = {}, onDelete, onBack, onMessagesUpdate, onThreadUpdate, unread = false, onToggleRead, draft = "", onDraftApplied, draftsRef, onInstitutionNavigate, onLifecycleResult, onInstitutionBusinessOpened, embeddedInstitution = false, puppetMarkers = {}, availableCountries = [] }) => {    // Two-step delete, matching the list row. Disarms on blur so a half-pressed
    // delete never sits waiting to catch a later click.
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    useTouchDisarm(confirmingDelete, setConfirmingDelete);
    // A finger is the pointer: the header's buttons and the send button are
    // thumb-sized (the oh-tap classes), and the header trims its own padding
    // so the thread keeps the height it had.
    const isTouch = useTouchPrimary();
    const countries = useMemo(
        () => Array.isArray(chat?.countries)
            ? chat.countries.filter((country) => country && (country.name || country.code))
            : [],
        [chat?.countries],
    );
    const counterparts = useMemo(() => diplomaticCounterparts(countries, playerCountry), [countries, playerCountry]);
    const headerCountries = counterparts.slice(0, 4);
    const headerFlagUrls = useCountryFlagUrls(headerCountries);
    const displayThreadTitle = chat?.title || summarizeDiplomaticParticipants(counterparts);
    // Whom the player is talking to: who governs the other country now (runtime/leaders.js).
    const counterpartLeader = useMemo(() => (counterparts.length === 1 ? governs(world, counterparts[0].name)?.name ?? "" : ""), [world, counterparts]);
    const participantCount = counterparts.length + (playerCountry ? 1 : 0);
    const isGroup = counterparts.length > 1;
    const isInstitutional = Boolean(chat?.institutionId);
    const isLifecycleConversation = Boolean(chat?.lifecycleInstitutionId && chat?.lifecycleCaseIds?.length);
    // A lifecycle accession hearing can carry institutionId so native formal
    // ballots work, while still being a diplomatic negotiation rather than the
    // institution's permanent Council workspace.
    const isInstitutionCouncil = isInstitutional && !isLifecycleConversation;
    // A thread of the advisor's own (source "advisor"), bringing the government's
    // secrets: theirs to read, not a government to write to.
    const isAdvisorDesk = chat?.source === "advisor";
    // Ordinary multi-party diplomacy already has a canonical poll event log;
    // expose it to the human too. Institution Councils use their separate formal
    // governance/ballot system and lifecycle hearings are membership workflows,
    // so neither gets this conversational vote control.
    const canCallChatVote = isGroup && !isInstitutional && !isLifecycleConversation;
    const playerLifecycleCase = useMemo(() => {
        if (!isLifecycleConversation || !playerCountry) return null;
        const wanted = new Set((Array.isArray(chat?.lifecycleCaseIds) ? chat.lifecycleCaseIds : []).map((id) => String(id || "").trim()));
        return institutionLifecycleCasesForPolity(world, playerCountry, { pendingOnly: true })
            .find(({ institution, case: entry }) => (
                String(institution?.id || "").trim() === String(chat?.lifecycleInstitutionId || "").trim()
                && wanted.has(String(entry?.id || "").trim())
                && String(entry?.polity || "").trim().toLowerCase() === String(playerCountry || "").trim().toLowerCase()
                && ["invitation", "founding-invitation"].includes(String(entry?.kind || "").trim().toLowerCase())
            ))?.case || null;
    }, [isLifecycleConversation, chat?.lifecycleInstitutionId, chat?.lifecycleCaseIds, world, playerCountry]);
    const institutionView = useMemo(() => {
        if (!isInstitutional || !chat?.institutionId) return null;
        try {
            return buildInstitutionDiplomacyView({
                world,
                institutionId: chat.institutionId,
                playerCountry,
            });
        } catch {
            return null;
        }
    }, [isInstitutional, chat?.institutionId, world, playerCountry]);
    const institution = institutionView?.institution || null;
    const institutionPendingBallots = Number(institutionView?.playerPendingBallotCount || 0);
    const institutionPendingAmendments = Number(institutionView?.playerPendingAmendmentReviewCount || 0);
    const institutionPendingActions = institutionPendingBallots + institutionPendingAmendments;

    const [messages, setMessages]               = useState(chat.messages ?? []);
    // A letter an event of the skip being revealed delivered waits for the
    // reveal to reach that event (runtime/unseenEvents.js) — on screen and in
    // what the leader is sent. The stored thread keeps it all along.
    const unseen = useUnseenEventIds();
    const [visibleMessageLimit, setVisibleMessageLimit] = useState(CHAT_INITIAL_RENDER_WINDOW);
    const [isLoading, setIsLoading]             = useState(false);
    // Going back unmounts this view. Keep unsent text with its thread, in
    // memory only, separate from the saved messages and the advisor's letters.
    const [playerInput, setPlayerInput] = useState(() => draftsRef?.current.get(String(chat.id)) ?? "");
    useEffect(() => {
        if (!draftsRef) return;
        if (playerInput) draftsRef.current.set(String(chat.id), playerInput);
        else draftsRef.current.delete(String(chat.id));
    }, [chat.id, draftsRef, playerInput]);
    const [pollComposerOpen, setPollComposerOpen] = useState(false);
    const [pollQuestion, setPollQuestion] = useState("");
    const [pollOptionsText, setPollOptionsText] = useState("Yes\nNo\nAbstain");
    const [pollError, setPollError] = useState("");
    const [speakingCountry, setSpeakingCountry] = useState(null);
    const [lifecycleCaseOverrides, setLifecycleCaseOverrides] = useState({});
    const [lifecycleRevealInProgress, setLifecycleRevealInProgress] = useState(false);
    const [stagedLifecycleSpeaker, setStagedLifecycleSpeaker] = useState(null);
    const [isEditingTitle, setIsEditingTitle]   = useState(false);
    const [titleDraft, setTitleDraft]           = useState("");
    const [wording, setWording]                 = useState(NO_WORDING);
    const wordingAbortRef = useRef(null);
    useEffect(() => () => wordingAbortRef.current?.abort(new DOMException("Chat closed.", "AbortError")), []);
    const [showAddMemberModal, setShowAddMemberModal] = useState(false);
    useBackToClose(showAddMemberModal, () => setShowAddMemberModal(false));

    const lifecycleState = useMemo(() => {
        if (!isLifecycleConversation) return { institution: null, cases: [], responseCases: [], awaitingApprovalCases: [], resolvedCases: [], responseComplete: false };
        const base = institutionLifecycleConversationState(world, { institutionId: chat.lifecycleInstitutionId, caseIds: chat.lifecycleCaseIds });
        if (!Object.keys(lifecycleCaseOverrides).length) return base;
        const cases = base.cases.map((entry) => {
            const override = lifecycleCaseOverrides[entry.id];
            if (!override) return entry;
            const baseStatus = String(entry?.status || "pending").toLowerCase();
            return ["pending", "negotiating"].includes(baseStatus) ? override : entry;
        });
        const responseCases = cases.filter((entry) => ["pending", "negotiating"].includes(String(entry?.status || "").toLowerCase()));
        const awaitingApprovalCases = cases.filter((entry) => String(entry?.status || "").toLowerCase() === "pending-approval");
        const resolvedCases = cases.filter((entry) => !["pending", "negotiating", "pending-approval"].includes(String(entry?.status || "").toLowerCase()));
        return { ...base, cases, responseCases, awaitingApprovalCases, resolvedCases, responseComplete: cases.length > 0 && responseCases.length === 0 };
    }, [isLifecycleConversation, world, chat.lifecycleInstitutionId, chat.lifecycleCaseIds, lifecycleCaseOverrides]);
    const lifecycleCanRequestResponse = isLifecycleConversation && !isInstitutional && (lifecycleState.cases.length === 0 || lifecycleState.responseCases.length > 0);
    const lifecycleTerminal = isLifecycleConversation
        && lifecycleState.cases.length > 0
        && lifecycleState.resolvedCases.length === lifecycleState.cases.length
        && !lifecycleRevealInProgress;
    const lifecycleNegotiationConcluded = isLifecycleConversation
        && lifecycleState.cases.length > 0
        && lifecycleState.responseComplete
        && !lifecycleRevealInProgress;
    const lifecycleHasRecordedResponse = lifecycleState.cases.some((entry) => Boolean(entry?.decision) || String(entry?.status || "pending").toLowerCase() !== "pending");

    // What the last batch got wrong, told to the next one (AI/chatActions.js
    // describeChatActionFeedback). Kept on the view: it is about the exchange,
    // not the saved thread.
    const actionFeedbackRef = useRef("");
    const messagesEndRef    = useRef(null);
    const messagesScrollRef = useRef(null);
    const messagesRef       = useRef(chat.messages ?? []);
    const composerRef       = useRef(null);
    const lifecycleRevealTokenRef = useRef(0);
    // A group turn is said a line at a time (AI/chatActions.js planChatReveal):
    // the first at once, each later one after its speaker has been seen typing.
    // The lines still to come are held HERE, not in the thread, until they are
    // shown — so a line the player cuts in on was never said, and nothing has
    // to be taken back out of the saved thread. `typingNext` is who is typing.
    const revealRef = useRef(null);
    const [typingNext, setTypingNext] = useState(null);
    // The thread as last rendered, for a line shown seconds after its turn: a
    // vote the player cast in between is kept under it.
    const chatRef = useRef(chat);
    useEffect(() => { chatRef.current = chat; }, [chat]);

    // A Council turn can be generated by the parent Institutions workspace, not
    // by this ConversationView. The parent owns that canonical channel and can
    // replace it while this embedded view stays mounted. Keep the local message
    // state for ordinary chats and staged local turns, but make an embedded
    // Council CONTROLLED by its canonical `chat.messages` prop for presentation.
    // That removes a stale-local-state seam entirely: a committed background
    // debate is visible on the render that receives the new channel, rather than
    // waiting for an effect (or a tab remount) to copy the transcript into local
    // state. `messagesRef` still follows the shown canonical transcript so a
    // player message sent immediately afterwards continues from exactly what is
    // on screen and never from the pre-debate copy.
    const canonicalEmbeddedMessages = embeddedInstitution
        ? withoutUnseenMessages(chat.messages ?? [], unseen)
        : null;
    const presentedMessages = embeddedInstitution ? canonicalEmbeddedMessages : messages;
    const presentedMessageCount = presentedMessages.length;
    useEffect(() => {
        if (isLoading || lifecycleRevealInProgress || revealRef.current) return;
        const saved = withoutUnseenMessages(chat.messages ?? [], unseen);
        messagesRef.current = saved;
        if (!embeddedInstitution) setMessages(saved);
    }, [chat.messages, embeddedInstitution, isLoading, lifecycleRevealInProgress, unseen]);

    // DEMANDS, in the one-on-one thread between the player and their own
    // Overlord or Puppet (runtime/demandCheck.js). What the other side is to the
    // player, from the same shared rule as the list's markers.
    // A Council or accession table takes the group path even with one AI member
    // (submitPlayerText), where no demand is read, so none is offered there.
    const oneOnOne = !isGroup && !isInstitutional && !isLifecycleConversation;
    const theyAre = oneOnOne ? puppetMarkers[countries[0]?.name]?.theyAre ?? "" : "";
    // The composer offers "make this a demand" only to an Overlord writing to
    // its own Puppet; an Overlord's demands of the player arrive on their own.
    const canDemand = theyAre === "puppet";
    const [makeDemand, setMakeDemand] = useState(false);
    // PEACE, in a chat with a country at war with the player (warAndPeace.jsx):
    // the offers this thread holds (peacePlacement.js), and in a one-on-one
    // thread with the enemy the player's own terms, put from the composer.
    const peaceOffersAll = useRuntimeState("world", selectPeaceOffers);
    const warsAll = useRuntimeState("world", selectWars);
    const peaceCounterpart = oneOnOne && !isAdvisorDesk ? counterparts[0] ?? null : null;
    const peaceWar = peaceCounterpart ? warBetween(warsAll, playerCountry, peaceCounterpart.name) : null;
    const threadOffers = useMemo(() => peaceOffersForThread({
        offers: peaceOffersAll,
        player: playerCountry,
        chatId: String(chat?.id ?? ""),
        messageIds: presentedMessages.map((msg) => String(msg?.id ?? "")),
        counterpart: peaceCounterpart?.name ?? "",
    }), [peaceOffersAll, presentedMessages, playerCountry, chat?.id, peaceCounterpart]);
    // CALLS TO ARMS (runtime/alliances.js): those the ally that was attacked asked of the player in this thread,
    // each under its message (warAndPeace.jsx CallToArmsCard); an open one whose message is not here (asked before
    // calls had messages) waits at the foot of the one-on-one thread with that ally.
    const callsAll = useRuntimeState("world", selectCallsToArms);
    const threadCalls = useMemo(() => {
        const mine = (Array.isArray(callsAll) ? callsAll : []).filter((call) => String(call?.ally ?? "").trim().toLowerCase() === String(playerCountry ?? "").trim().toLowerCase());
        const ids = new Set(presentedMessages.map((msg) => String(msg?.id ?? "")));
        const withAlly = String(peaceCounterpart?.name ?? "").trim().toLowerCase();
        return {
            byMessage: new Map(mine.filter((call) => call.messageId && ids.has(String(call.messageId))).map((call) => [String(call.messageId), call])),
            stranded: mine.filter((call) => call.status === "open" && !(call.messageId && ids.has(String(call.messageId))) && withAlly && String(call.defender ?? "").trim().toLowerCase() === withAlly),
        };
    }, [callsAll, presentedMessages, playerCountry, peaceCounterpart]);
    const myOpenTerms = threadOffers.some((offer) => offer.status === "open" && String(offer.from).trim().toLowerCase() === String(playerCountry ?? "").trim().toLowerCase());
    const canProposePeace = Boolean(peaceWar) && !myOpenTerms;
    const [peaceFormOpen, setPeaceFormOpen] = useState(false);
    const [demandBusy, setDemandBusy] = useState(false);
    const newThreadId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    // Appends events to the thread's log, the way a poll vote is — but read from
    // the thread as LAST RENDERED, never the copy this closure started with: a
    // demand is often appended after a model request, seconds later, and writing
    // the older copy back would drop whatever the thread gained meanwhile.
    const appendThreadEvents = (newEvents) => {
        if (!newEvents?.length) return;
        const current = chatRef.current ?? chat;
        const events = [
            ...(current.events?.length ? current.events : eventsFromLegacyChat({ ...current, messages: messagesRef.current })),
            ...newEvents,
        ];
        const projected = projectChatThread(events);
        onThreadUpdate?.(current.id, {
            events,
            countries: projected.countries,
            title: projected.title,
            polls: projected.polls,
            demands: projected.demands,
        });
    };

    const handleSaveTitle = (nextTitle) => {
        const trimmed = (nextTitle ?? titleDraft).trim();
        setIsEditingTitle(false);
        if (!trimmed || trimmed === displayThreadTitle) return;
        appendThreadEvents([{
            id: newThreadId("title"),
            kind: "title_changed",
            time: gameDate,
            by: playerCountry,
            title: trimmed,
        }]);
    };

    const handleAddMembers = (newSelected) => {
        setShowAddMemberModal(false);
        if (!newSelected?.length) return;
        const joinEvents = newSelected.map((country) => ({
            id: newThreadId("join"),
            kind: "member_joined",
            time: gameDate,
            by: playerCountry,
            member: { name: country.name, code: country.code ?? "" },
        }));
        appendThreadEvents(joinEvents);
    };

    useEffect(() => {
        countries.forEach(({ name, code }) => resolveFlagImageUrl({ code, name }));
    }, [countries]);

    // Grows the composer to fit what is in it, up to the 12rem the stylesheet
    // caps it at — past which it scrolls, since a drafted letter runs to many
    // more lines than that and every one of them has to be reachable. The
    // textarea is rows={1}, so without this a letter would sit in a one-line box.
    const fitComposer = React.useCallback(() => {
        const el = composerRef.current;
        if (!el) return;
        el.style.height = "auto";
        // scrollHeight measures the PADDING box, but styles.css sets
        // `* { box-sizing: border-box }`, so a height of scrollHeight leaves the
        // content 2px short of its own 1px borders. The box then overflows by
        // exactly that, and overflow-y:auto shows a scrollbar on a single line of
        // text. Add the borders back and the bar appears only when it is real.
        const borders = el.offsetHeight - el.clientHeight;
        el.style.height = `${Math.min(el.scrollHeight + borders, COMPOSER_MAX_HEIGHT)}px`;
    }, []);

    // A letter the advisor drafted, arriving in the composer for the player to
    // read over and send. It is only ever text in a box: nothing is sent, and
    // nothing reaches the transcript, until they press the button themselves.
    useEffect(() => {
        if (!draft) return;
        setPlayerInput(draft);
        onDraftApplied?.();
        // After paint, so the textarea holds the new value: put the caret at the
        // end, ready to edit.
        requestAnimationFrame(() => {
            const el = composerRef.current;
            if (!el) return;
            // Not on a touch screen: focus there raises the keyboard, which
            // covers the letter the player is meant to read over first. A tap
            // on the box brings it up when they want to edit.
            if (!isTouchPrimary()) el.focus();
            // Caret at the end, so a stray keystroke appends rather than landing
            // in the middle of the letter — but scrolled to the TOP, because a
            // long letter is there to be read from its opening line.
            el.selectionStart = el.selectionEnd = el.value.length;
            el.scrollTop = 0;
        });
    }, [draft, onDraftApplied]);

    // Covers the changes onInput never sees: a draft arriving, and the box being
    // emptied on send (which would otherwise leave it standing at letter height).
    useEffect(() => { fitComposer(); }, [playerInput, fitComposer]);

    useEffect(() => {
        const saved = chat.messages ?? [];
        // Which thread this is, logged where the switch happens. AI/main.jsx
        // records the messages but holds one module-level history for whichever
        // chat is open, so without this line a log of two threads read one after
        // the other is a single run-on conversation.
        logDebugEvent("diplomacy",
            `Opened chat #${chat.id} with ${countries.map((country) => country.name).join(", ") || "(nobody)"} — ${saved.length} saved message(s).`,
            undefined, { verbose: true });
        // The messages are this thread's. Both render sites key the view on the
        // chat id, so a switch remounts it; this is the second guard, because a
        // view still holding the last thread's lines sends them into this one.
        messagesRef.current = saved;
        setMessages(saved);
        const shown = withoutUnseenMessages(saved, unseen);
        if (shown.length > 0) loadDiplomaticHistory(shown);
        else startDiplomaticChat();
        setVisibleMessageLimit(CHAT_INITIAL_RENDER_WINDOW);
        setLifecycleCaseOverrides({});
        setLifecycleRevealInProgress(false);
        setStagedLifecycleSpeaker(null);
        setPollComposerOpen(false);
        setPollQuestion("");
        setPollOptionsText("Yes\nNo\nAbstain");
        setPollError("");
        setIsEditingTitle(false);
        setTitleDraft("");
        setShowAddMemberModal(false);
        lifecycleRevealTokenRef.current += 1;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chat.id]);

    // The reveal moved on while this thread was open: the leader is sent what
    // the player can now see. Not mid-reply — that exchange is already under way.
    const unseenKey = [...unseen].join("|");
    const unseenKeyAtOpen = useRef(unseenKey);
    useEffect(() => {
        if (unseenKeyAtOpen.current === unseenKey || isLoading) return;
        unseenKeyAtOpen.current = unseenKey;
        const shown = withoutUnseenMessages(messagesRef.current, unseen);
        if (shown.length > 0) loadDiplomaticHistory(shown);
        else startDiplomaticChat();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [unseenKey]);

    // The thread grew outside this view: a Council round run from the
    // Institutions workspace, a committed turn read back from storage. Shown
    // when it holds more than the view does, and never mid-turn or mid-reveal,
    // which write the thread themselves.
    useEffect(() => {
        const incoming = chat.messages ?? [];
        if (incoming === messagesRef.current || incoming.length <= messagesRef.current.length) return;
        if (isLoading || revealRef.current || lifecycleRevealInProgress) return;
        messagesRef.current = incoming;
        setMessages(incoming);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chat.messages]);

        useEffect(() => {
            const scroller = messagesScrollRef.current;
            if (!scroller) return;
            scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
        }, [presentedMessageCount, isLoading, typingNext]);

        const pushMessages = (updated) => {
            messagesRef.current = updated;
            setMessages(updated);
            onMessagesUpdate(chat.id, updated);
        };

        const presentCommittedLifecycleReplies = async (fullMessages, newMessageIds) => {
            const plan = buildLifecycleReplyRevealPlan({ messages: fullMessages, newMessageIds });
            messagesRef.current = fullMessages;
            if (plan.length < 2) {
                setMessages(fullMessages);
                return;
            }
            const token = ++lifecycleRevealTokenRef.current;
            const replyIds = new Set(plan.map((row) => String(row.message?.id || "")));
            const baseMessages = fullMessages.filter((message) => !replyIds.has(String(message?.id || "")));
            setLifecycleRevealInProgress(true);
            setStagedLifecycleSpeaker(null);
            setMessages([...baseMessages, plan[0].message]);
            for (let index = 1; index < plan.length; index += 1) {
                const row = plan[index];
                if (lifecycleRevealTokenRef.current !== token) return;
                setStagedLifecycleSpeaker({ name: row.message?.speaker || "Government", code: row.message?.code || "" });
                await new Promise((resolve) => setTimeout(resolve, row.gapMs));
                if (lifecycleRevealTokenRef.current !== token) return;
                setMessages([...baseMessages, ...plan.slice(0, index + 1).map((entry) => entry.message)]);
            }
            if (lifecycleRevealTokenRef.current !== token) return;
            setMessages(fullMessages);
            setStagedLifecycleSpeaker(null);
            setLifecycleRevealInProgress(false);
        };

        // The panel's copy of a thread's messages, from its log's projection.
        const viewMessagesOf = (projected) => projected.messages.map((message) => ({
            id: message.id,
            role: message.role,
            speaker: message.speaker,
            code: message.code,
            text: message.text,
            time: message.time,
            reactions: message.reactions,
            ...(message.memorySummary ? { memorySummary: message.memorySummary } : {}),
            ...(message.eventId ? { eventId: message.eventId } : {}),
            ...(message.catchUp ? { catchUp: message.catchUp, catchUpLabel: message.catchUpLabel } : {}),
        }));

        // Adds a step of a group turn to its thread: the log, the roster, title
        // and polls, and the panel's messages when that thread is on screen.
        // Nothing is written once the player has switched campaign: the runtime
        // files follow the open campaign, so a late write would land on the one
        // switched to (runtime/campaignGuard.js).
        const addTurnEvents = (reveal, newEvents, { cursors = null, onScreen = true } = {}) => {
            if (campaignChanged(reveal.campaignId, activeCampaignNow())) return false;
            const live = chatRef.current;
            // A committed turn (a Council's, a hearing's) was saved whole with
            // its governance before it came back: a step is only shown. Writing
            // it again would put the thread back to this step, and a cut-in
            // would then erase the committed lines after it.
            if (reveal.committed) {
                reveal.events = [...reveal.events, ...newEvents];
                if (onScreen && String(live?.id) === String(reveal.chatId)) setMessages(viewMessagesOf(projectChatThread(reveal.events)));
                return true;
            }
            const events = [
                ...logForNextStep({ turnLog: reveal.events, wroteAny: reveal.written, chatId: reveal.chatId, liveChatId: live?.id, liveLog: live?.events }),
                ...newEvents,
            ];
            reveal.events = events;
            reveal.written = true;
            const projected = projectChatThread(events);
            const shown = viewMessagesOf(projected);
            if (onScreen && String(live?.id) === String(reveal.chatId)) pushMessages(shown);
            else onMessagesUpdate(reveal.chatId, shown);
            onThreadUpdate?.(reveal.chatId, { events, countries: projected.countries, title: projected.title, polls: projected.polls, demands: projected.demands, ...(cursors ? { cursors } : {}) });
            return true;
        };

        // The rest of a group turn, a line at a time (chatReveal.js): each
        // speaker is seen typing for a fresh 1-3 second pause, then says the line.
        const sayLater = (reveal, steps) => {
            const release = holdRoundReturn();
            revealRef.current = reveal;
            reveal.controller = startChatReveal({
                steps,
                pauseMs: () => randomChatRevealPauseMs(),
                onTyping: (step) => setTypingNext(step
                    ? { speaker: step.speaker, code: countries.find((country) => (country.name || "").toLowerCase() === step.speaker.toLowerCase())?.code || "" }
                    : null),
                onSay: (step) => {
                    if (addTurnEvents(reveal, step.events)) return true;
                    logDebugEvent("diplomacy", `Chat #${reveal.chatId}: the campaign changed while the table was still talking; the rest of the turn was not written.`, undefined, { problem: true });
                    return false;
                },
                onEnd: () => {
                    release();
                    if (revealRef.current === reveal) revealRef.current = null;
                },
            });
        };

        // The player spoke while the table was still talking. What had not been
        // said yet never is — the way Intervene discards the events a skip's
        // reveal has not reached — and the next turn is told whose lines went
        // unsaid (describeChatCutIn).
        const cutIn = () => {
            const reveal = revealRef.current;
            const unsaid = reveal?.controller?.stop() ?? [];
            if (!unsaid.length) return;
            // A committed turn has been said, and saved, in full: the rest of it
            // is shown at once rather than dropped.
            if (reveal.committed) {
                addTurnEvents(reveal, unsaid.flatMap((step) => step.events));
                return;
            }
            const note = describeChatCutIn({ player: playerCountry, steps: unsaid });
            if (note) actionFeedbackRef.current = [actionFeedbackRef.current, note].filter(Boolean).join("\n\n");
            logDebugEvent("diplomacy",
                `${playerCountry || "The player"} cut in on chat #${reveal.chatId}: ${unsaid.length} line(s) of the table's turn were never said.`,
                { unsaid: unsaid.map((step) => step.speaker) }, { verbose: true });
        };

        // Leaving the thread is not cutting in: what the table was still to say
        // is said, all at once, into the thread it belongs to.
        useEffect(() => () => {
            const reveal = revealRef.current;
            const rest = reveal?.controller?.stop() ?? [];
            if (rest.length) addTurnEvents(reveal, rest.flatMap((step) => step.events), { onScreen: false });
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [chat.id]);

        const isPlayerCountry = (country) => countryMatchesIdentity(country, playerCountry);

        const fetchLeaderResponse = guardConversation(async (country, playerMessage) => {
            if (isPlayerCountry(country)) {
                return;
            }
            setIsLoading(true);
            setSpeakingCountry(country);
            // The player's message as stored: the catch-up it was sent with
            // (AI/conversationCatchUp.js), and the moment it was asked from — a
            // reply is dated with its question. A retry finds the same one.
            const asked = [...messagesRef.current].reverse().find((msg) => msg.role === "user" && msg.text === playerMessage);
            const repliedOn = asked?.time || gameDate;
            try {
                const { reply, reaction, memorySummary, peace } = await sendDiplomaticMessage(playerMessage, country.name, countries, { chatId: chat.id, catchUp: asked?.catchUp || "" });
                void noteTalk({ who: country.name, said: playerMessage, reply }).finally(holdRoundReturn());
                // The thread's rolling durable memory rides on the reply that
                // produced it, so a reopened thread, the advisor's one-off sends
                // and the world director read the same continuity. Its id is set
                // here so a demand this reply makes can be attached to it.
                const leaderMessage = {
                    id: newThreadId("msg"),
                    role: "leader", speaker: country.name, code: country.code, text: reply, time: repliedOn,
                    ...(memorySummary ? { memorySummary } : {}),
                };

                if (reaction) {
                    const msgs = [...messagesRef.current];
                    const lastUserIdx = msgs.map(m => m.role).lastIndexOf("user");
                    if (lastUserIdx !== -1) {
                        msgs[lastUserIdx] = {
                            ...msgs[lastUserIdx],
                            reactions: { ...(msgs[lastUserIdx].reactions ?? {}), [country.name]: { emoji: reaction, code: country.code } },
                        };
                    }
                    pushMessages([...msgs, leaderMessage]);
                } else {
                    pushMessages([...messagesRef.current, leaderMessage]);
                }
                // Did this reply make, answer or settle a demand? Only asked in
                // the one-on-one thread between the player and their own Overlord
                // or Puppet — everywhere else checkDemandReply returns at once,
                // without a request. It runs after the reply is shown, so the
                // player is never kept waiting for it; a failure records nothing.
                if (!isGroup && theyAre) {
                    void checkDemandReply({
                        chat: { ...(chatRef.current ?? chat), messages: messagesRef.current },
                        speaker: country.name,
                        reply,
                        answering: playerMessage,
                        messageId: leaderMessage.id,
                        time: repliedOn,
                    })
                        .then((events) => appendThreadEvents(events))
                        .finally(holdRoundReturn())
                        .catch((error) => logDebugEvent("diplomacy", `Demand check on ${country.name}'s reply failed; nothing recorded.`, error));
                }
                // What the leader decided of peace with the player, its reply's
                // hidden PEACE line: carried out by the game, its offer shown on
                // this reply. No request: the line came with the reply.
                if (peace && !isGroup) {
                    void answerPeaceInChat({ speaker: country.name, line: peace, chatId: chat.id, messageId: leaderMessage.id })
                        .finally(holdRoundReturn())
                        .catch((error) => logDebugEvent("diplomacy", `${country.name}'s word on peace could not be carried out.`, error));
                }
            } catch (err) {
                pushMessages([...messagesRef.current, {
                    role: "error", speaker: country.name, code: country.code, text: err.message, time: repliedOn,
                    // Everything handleRetry needs to re-issue this exact turn.
                    // Plain data so it survives a save/reload of the chat.
                    retry: {
                        country: { name: country.name, code: country.code ?? "" },
                        playerMessage,
                    },
                }]);
            } finally {
                setIsLoading(false);
                setSpeakingCountry(null);
            }
        });

        // A GROUP turn in one request (AI/chatActions.js): every AI participant
        // acts in a single answer — who speaks, who only reacts, who brings
        // someone in, who calls a vote — instead of a separate speaker-selection
        // request followed by one request per leader. This is the only group-chat
        // response path; failure is surfaced rather than reviving the old sequence.
        const runGroupTurn = guardConversation(async (text, nextMessages, { lifecycleResponseRequested = false, formalBusinessRequested = false, formalBusinessInteractive = false, institutionDebateRequested = false, institutionProposalId = "", chatOverride = null } = {}) => {
            setIsLoading(true);
            // The player's line, with the catch-up it carries and its moment.
            const asked = nextMessages.at(-1);
            // The campaign this turn belongs to: nothing is written after a switch.
            const campaignId = activeCampaignNow();
            try {
                // Said now, whenever the last line was: an answer asked for months
                // after it (Request response, Ask again) was dated from that line,
                // and the table was not told that time had passed.
                const moment = await readSeenChatMoment(gameDate);
                const now = moment.date || gameDate;
                const catchUp = asked?.role === "user" && asked.time === now
                    ? asked.catchUp || ""
                    : buildLeaderCatchUp(nextMessages, chat, playerCountry, moment).text;
                const outcome = await runChatActionBatch({
                    agentKind: "diplomacy",
                    chat: { ...(chatOverride || chat), messages: nextMessages, actionFeedback: actionFeedbackRef.current },
                    playerMessage: text,
                    playerCountry,
                    catchUp,
                    time: now,
                    lifecycleResponseRequested,
                    formalBusinessRequested,
                    formalBusinessInteractive,
                    institutionDebateRequested,
                    institutionProposalId,
                    expectedGameId: campaignId,
                });
                const newEvents = outcome?.newEvents ?? [];
                const spoken = newEvents.filter((event) => event.kind === "message");
                const lifecycleApplied = Array.isArray(outcome?.lifecycle) && outcome.lifecycle.length > 0;
                // What this batch got wrong goes to the next one even when it
                // produced nothing: that is when it is most needed.
                actionFeedbackRef.current = outcome?.feedback ?? "";
                if (!newEvents.length && !lifecycleApplied) {
                    // Nothing came back to show. Said, with why, rather than
                    // leaving the player's line unanswered: the request is spent.
                    const refused = Array.isArray(outcome?.rejected) ? outcome.rejected.length : 0;
                    const unreachable = outcome?.generation?.source === "fallback";
                    const why = unreachable
                        ? "The AI could not be reached, so nobody at the table answered."
                        : refused === 1 ? "Nobody at the table answered: the AI's action was refused."
                            : refused > 1 ? `Nobody at the table answered: ${refused} of the AI's actions were refused.`
                                : "Nobody at the table chose to answer.";
                    logDebugEvent("diplomacy", `Chat #${chat.id}: the table's turn produced nothing.`, {
                        refused,
                        fallbackReason: unreachable ? outcome.generation.fallbackReason || "" : "",
                    }, { problem: unreachable || refused > 0 });
                    pushMessages([...messagesRef.current, {
                        role: "error", speaker: "System", text: why, time: now,
                        ...(text ? { retry: { group: true, text } } : {}),
                    }]);
                    return false;
                }
                if (lifecycleApplied) {
                    setLifecycleCaseOverrides((previous) => {
                        const next = { ...previous };
                        for (const entry of outcome.lifecycle) {
                            const lifecycleCase = entry?.lifecycleCase;
                            if (lifecycleCase?.id) next[lifecycleCase.id] = lifecycleCase;
                        }
                        return next;
                    });
                }

                // Lifecycle response batches are committed atomically by native institution
                // governance, then only PRESENTED one government at a time. Ordinary group
                // turns keep Beta's staged reveal so the player can cut in before later lines
                // are ever written to the thread.
                if (isLifecycleConversation && lifecycleResponseRequested && outcome.committed === true) {
                    const projected = projectChatThread(outcome.events);
                    const projectedMessages = viewMessagesOf(projected);
                    onThreadUpdate?.(chat.id, {
                        events: outcome.events,
                        countries: projected.countries,
                        title: projected.title,
                        polls: projected.polls,
                        demands: projected.demands,
                        cursors: outcome.cursors,
                        committed: true,
                    });
                    const newMessageIds = spoken.map((event) => event.id).filter(Boolean);
                    await presentCommittedLifecycleReplies(projectedMessages, newMessageIds);
                    const openedVote = outcome.lifecycle
                        ?.map((entry) => entry?.proposal)
                        .find((proposal) => proposal?.id && String(proposal?.status || "").toLowerCase() === "voting");
                    if (openedVote && chat.lifecycleInstitutionId) {
                        void Promise.resolve(onInstitutionBusinessOpened?.({
                            institutionId: chat.lifecycleInstitutionId,
                            proposalId: openedVote.id,
                            kind: "vote",
                            delayMs: randomChatRevealPauseMs(),
                            source: "lifecycle-acceptance",
                        })).catch((error) => logDebugEvent("diplomacy", `Automatic accession ballot failed to start for ${chat.lifecycleInstitutionId}/${openedVote.id}.`, error, { problem: true }));
                    }
                } else {
                    // Any other committed turn is presented the same way: the
                    // thread takes the committed log at once, unsaved again, and
                    // only the screen follows the reveal.
                    const committed = outcome.committed === true;
                    if (committed) {
                        const projected = projectChatThread(outcome.events);
                        onThreadUpdate?.(chat.id, {
                            events: outcome.events,
                            countries: projected.countries,
                            title: projected.title,
                            polls: projected.polls,
                            demands: projected.demands,
                            cursors: outcome.cursors,
                            committed: true,
                        });
                        messagesRef.current = viewMessagesOf(projected);
                    }
                    const [first, ...later] = planChatReveal(newEvents);
                    const reveal = {
                        chatId: chat.id,
                        campaignId,
                        events: outcome.events.slice(0, outcome.events.length - newEvents.length),
                        written: false,
                        committed,
                        controller: null,
                    };
                    if (!addTurnEvents(reveal, first.events, committed ? {} : { cursors: outcome.cursors })) {
                        logDebugEvent("diplomacy", `Chat #${chat.id}: the campaign changed while the table was answering; nothing was written.`, undefined, { problem: true });
                        return true;
                    }
                    if (later.length) sayLater(reveal, later);
                }
                return true;
            } catch (error) {
                const message = error?.message || "The group response could not be generated.";
                logDebugEvent("diplomacy", `The one-request chat turn failed in chat #${chat.id}; no legacy sequential fallback exists.`, error, { problem: true });
                pushMessages([...nextMessages, {
                    role: "error", speaker: "System", text: message, time: asked?.time || gameDate,
                    // A line the player typed is asked again from the bubble,
                    // not typed again: a second copy of it would change what
                    // every leader answers. A hearing's or a Council's own
                    // request has its own button for that.
                    ...(text ? { retry: { group: true, text } } : {}),
                }]);
                return true;
            } finally {
                setIsLoading(false);
                setSpeakingCountry(null);
            }
        });

        // A human-called vote in an ordinary group chat. The poll itself and the
        // line calling it are written into the SAME canonical chat event log as
        // AI-created polls, then the existing one-request group turn lets every
        // AI participant answer/vote. This is conversational diplomacy only; it
        // intentionally cannot mutate institution governance.
        const handlePlayerCreatePoll = async () => {
            if (!canCallChatVote || isLoading) return;
            const options = pollOptionsText
                .split(/\r?\n|,/)
                .map((entry) => entry.trim())
                .filter(Boolean);
            const pollEvent = createPlayerPollEvent({
                player: playerCountry,
                question: pollQuestion,
                options,
                time: gameDate,
                idFor: newThreadId,
            });
            if (!pollEvent) {
                setPollError("Enter a question and at least two distinct options.");
                return;
            }
            setPollError("");
            cutIn();
            const line = `I call a vote: ${pollEvent.question}`;
            const current = chatRef.current ?? chat;
            const existing = current.events?.length
                ? current.events
                : eventsFromLegacyChat({ ...current, messages: messagesRef.current });
            const messageEvent = {
                id: newThreadId("msg"), kind: "message", time: gameDate, by: playerCountry,
                role: "user", text: line,
            };
            const events = [...existing, messageEvent, pollEvent];
            const projected = projectChatThread(events);
            const projectedMessages = viewMessagesOf(projected);
            const updatedChat = {
                ...current,
                events,
                messages: projectedMessages,
                countries: projected.countries,
                title: projected.title,
                polls: projected.polls,
                demands: projected.demands,
            };
            // Keep the in-flight turn on this exact poll-bearing snapshot even
            // before the parent has had a React render to feed it back as props.
            chatRef.current = updatedChat;
            messagesRef.current = projectedMessages;
            setMessages(projectedMessages);
            onThreadUpdate?.(current.id, {
                events, countries: projected.countries, title: projected.title,
                polls: projected.polls, demands: projected.demands,
            });
            setPollComposerOpen(false);
            setPollQuestion("");
            setPollOptionsText("Yes\nNo\nAbstain");
            await runGroupTurn(line, projectedMessages, { chatOverride: updatedChat });
        };

        // The player's own vote. Appended to the thread's log like any other
        // event, and never cast for them by a model (chatActions.js refuses an
        // action whose actor is human-controlled).
        const handlePlayerVote = (poll, optionId) => {
            if (!poll?.id || !optionId) return;
            const already = Object.keys(poll.votes ?? {}).some((voter) => voter.toLowerCase() === String(playerCountry ?? "").toLowerCase());
            if (already) return;
            const events = [
                ...(chat.events?.length ? chat.events : eventsFromLegacyChat({ ...chat, messages: messagesRef.current })),
                { id: `vote-${poll.id}-${playerCountry}`, kind: "poll_vote_cast", time: gameDate, by: playerCountry, pollId: poll.id, optionId },
            ];
            const projected = projectChatThread(events);
            onThreadUpdate?.(chat.id, { events, countries: projected.countries, title: projected.title, polls: projected.polls });
            logDebugEvent("diplomacy", `${playerCountry} voted in chat #${chat.id}.`, { poll: poll.question, optionId }, { verbose: true });
        };

        // The demand card's moves (runtime/demandCheck.js). Each is appended to
        // the thread's log AND said, as a line from the player, so the other side
        // answers it the way it answers anything typed — and that answer is then
        // checked in turn. Only a refusal costs the Puppet anything.
        const answerDemand = async (demand, answer, text = "") => {
            const event = playerAnswerEvent({ demand, player: playerCountry, answer, text, time: gameDate, idFor: newThreadId });
            if (!event) return;
            setDemandBusy(true);
            try {
                appendThreadEvents([event]);
                // A change of mind says so, or the other side reads the
                // acceptance as coming out of nowhere.
                const reconsidered = demand.status === "refused";
                // In the interface's language (the shipped pack's own entries):
                // the player's line, as the player would have typed it.
                const line = answer === "accepted"
                    ? (reconsidered
                        ? uiString("We have reconsidered. We accept: {{summary}}.", { summary: demand.summary })
                        : uiString("We accept: {{summary}}.", { summary: demand.summary }))
                    : answer === "refused" ? uiString("We refuse this demand.")
                        : (reconsidered ? uiString("We have reconsidered. {{text}}", { text }) : text);
                await submitPlayerText(line);
            } finally {
                setDemandBusy(false);
            }
        };

        const acceptAlternative = async (demand) => {
            const event = playerAnswerEvent({ demand, player: playerCountry, answer: "alternative_accepted", time: gameDate, idFor: newThreadId });
            if (!event) return;
            setDemandBusy(true);
            try {
                appendThreadEvents([event]);
                await submitPlayerText(uiString("We accept your alternative: {{alternative}}.", { alternative: demand.alternative }));
            } finally {
                setDemandBusy(false);
            }
        };

        // Rejecting an alternative is demanding again: the player's revision if
        // they wrote one, the original restated if not — "this is the demand".
        const rejectAlternative = async (demand, revised = "") => {
            setDemandBusy(true);
            try {
                await submitPlayerText(revised || uiString("No. The demand stands: {{summary}}.", { summary: demand.summary }), {
                    onSent: ({ messageId, time }) => appendThreadEvents([playerDemandEvent({
                        player: playerCountry,
                        target: demand.target,
                        text: revised,
                        openDemand: demand,
                        messageId,
                        time,
                        idFor: newThreadId,
                    })].filter(Boolean)),
                });
            } finally {
                setDemandBusy(false);
            }
        };

        // The player's terms of peace (PeaceTermsForm): kept with the war first,
        // so the leader's prompt has them, then said in the thread, which asks
        // for the leader's reply as any message does. Resolves "" once they are
        // put, else why not.
        const proposePeaceHere = async (terms) => {
            if (!peaceWar || isLoading) return "no-war";
            const messageId = newThreadId("msg");
            const put = await sendPeaceAnswer("propose", peaceWar.id, terms, { chatId: chat.id, messageId });
            if (!put.ok) return put.error || "That could not be done.";
            setPeaceFormOpen(false);
            await submitPlayerText(uiString("We propose peace on these terms: {{terms}}.", { terms: describeTerms(terms) }), { id: messageId });
            return "";
        };

        // The typed message, worded as a government would word it, or, with the box
        // empty, something to say: shown above the box, and in it only if the player
        // takes it. Never sent from here.
        const proposeWording = async () => {
            const typed = playerInput.trim();
            if (wording.busy) return;
            const reply = !typed;
            const tried = reply && wording.reply ? wording.tried : [];
            const controller = new AbortController();
            wordingAbortRef.current = controller;
            setWording({ busy: true, text: "", error: "", reply, tried });
            try {
                const listeners = isInstitutionCouncil && displayThreadTitle ? [displayThreadTitle] : counterparts.map((country) => country.name);
                const worded = reply
                    ? await suggestDiplomaticReply({ listeners, messages: messagesRef.current, tried, signal: controller.signal })
                    : { text: await wordDiplomaticMessage({ draft: typed, listeners, messages: messagesRef.current, demand: canDemand && makeDemand, signal: controller.signal }) };
                if (wordingAbortRef.current === controller) setWording({ busy: false, text: worded.text, error: "", reply, tried: [...tried, worded.answer].filter(Boolean) });
            } catch (error) {
                if (wordingAbortRef.current === controller) setWording({ busy: false, text: "", error: error?.name === "AbortError" ? "" : error?.message || String(error), reply, tried });
            } finally {
                if (wordingAbortRef.current === controller) wordingAbortRef.current = null;
            }
        };
        const dropWording = () => {
            wordingAbortRef.current?.abort(new DOMException("Wording cancelled.", "AbortError"));
            wordingAbortRef.current = null;
            setWording(NO_WORDING);
        };
        const takeWording = () => {
            setPlayerInput(wording.text);
            setWording(NO_WORDING);
            if (!isTouch) requestAnimationFrame(() => composerRef.current?.focus());
        };

        const handlePlayerSubmit = async () => {
            const text = playerInput.trim();
            if (!text || isLoading) return;
            setPlayerInput("");
            dropWording();
            // "Make this a demand" — only offered to an Overlord writing to its
            // own Puppet, and only for this one message.
            const asDemand = canDemand && makeDemand;
            setMakeDemand(false);
            await submitPlayerText(text, {
                // Rejecting an alternative from the card is demanding again; so is
                // this. Either replaces whatever demand was still in play.
                onSent: asDemand
                    ? ({ messageId, time }) => appendThreadEvents([playerDemandEvent({
                        player: playerCountry,
                        target: countries[0]?.name,
                        text,
                        openDemand: openDemandOf(chatRef.current),
                        messageId,
                        time,
                        idFor: newThreadId,
                    })].filter(Boolean))
                    : null,
            });
        };

        // Sends a line as the player and gets the table's answer: the composer's
        // path, and the demand card's, so a button press is answered exactly as a
        // typed message is. `onSent` runs once the line is on the thread, with its
        // id — which is what a demand made by this line is attached to.
        // `id`: the message's own, when something already points at it (the
        // player's terms of peace, kept with the war, name it).
        const submitPlayerText = guardConversation(async (text, { onSent = null, id = "" } = {}) => {
            if (!text || isLoading) return;
            // Speaking while the table is still talking cuts it off.
            cutIn();
            // What the world did since this thread last spoke, told to the
            // leaders with the player's line and kept on it (AI/conversationCatchUp.js
            // buildThreadCatchUp), dated from the moment the player is looking at.
            const moment = await readSeenChatMoment(gameDate);
            const catchUp = buildLeaderCatchUp(messagesRef.current, chat, playerCountry, moment);
            const messageId = id || newThreadId("msg");
            const nextMessages = [...messagesRef.current, {
                id: messageId, role: "user", speaker: playerCountry, text, time: moment.date || gameDate,
                ...(catchUp.text ? { catchUp: catchUp.text, catchUpLabel: catchUp.label } : {}),
            }];
            pushMessages(nextMessages);
            onSent?.({ messageId, time: moment.date || gameDate });
            // Groups and institution conversations have one canonical response path:
            // runChatActionBatch decides who speaks, reacts, votes or stays silent in
            // the same AI request that writes the turn. There is no legacy sequential
            // group-chat fallback. A one-on-one thread has exactly one AI counterpart,
            // so native code selects it directly and makes only the diplomacy request.
            // An institution's Council is never that, even with one AI member: it
            // has an agenda, a charter and votes, which only the batch can act on.
            if (isGroup || isInstitutional || isLifecycleConversation) {
                await runGroupTurn(text, nextMessages);
                return;
            }
            const counterpart = countries.find((country) => !isPlayerCountry(country));
            if (!counterpart) {
                pushMessages([...nextMessages, { role: "error", speaker: "System", text: "This chat has no valid counterpart.", time: gameDate }]);
                return;
            }
            logDebugEvent("diplomacy",
                `Player sent in chat #${chat.id}; one-on-one counterpart: ${counterpart.name}.`,
                undefined, { verbose: true });
            await fetchLeaderResponse(counterpart, text);
        });

        const handleLifecycleContinue = async () => {
            if (!isLifecycleConversation || isLoading || playerLifecycleCase) return;
            if (!isInstitutional && lifecycleState.cases.length > 0 && lifecycleState.responseCases.length === 0) return;
            await runGroupTurn("", messagesRef.current, { lifecycleResponseRequested: true });
        };

        const handlePlayerLifecycleDecision = guardConversation(async (decision) => {
            if (!playerLifecycleCase || isLoading) return;
            setIsLoading(true);
            try {
                // The case lives in the world a running turn writes back.
                assertNoTurnRunning();
                const result = await commitInstitutionLifecycleCommand({
                    playerCountry,
                    date: gameDate,
                    expectedGameId: String(getLibraryState()?.activeGameId || ""),
                    command: {
                        type: "respond",
                        institutionId: chat.lifecycleInstitutionId,
                        caseId: playerLifecycleCase.id,
                        actorPolity: playerCountry,
                        decision,
                        authority: "player",
                    },
                });
                onLifecycleResult?.(result);
                if (result?.proposal?.id && String(result.proposal.status || "").toLowerCase() === "voting") {
                    void Promise.resolve(onInstitutionBusinessOpened?.({
                        institutionId: chat.lifecycleInstitutionId,
                        proposalId: result.proposal.id,
                        kind: "vote",
                        delayMs: randomChatRevealPauseMs(),
                        source: "lifecycle-acceptance",
                    })).catch((error) => logDebugEvent("diplomacy", `Automatic accession ballot failed to start for ${chat.lifecycleInstitutionId}/${result.proposal.id}.`, error, { problem: true }));
                }
            } catch (error) {
                logDebugEvent("diplomacy", `Player institution lifecycle response failed in chat #${chat.id}.`, error, { problem: true });
                pushMessages([...messagesRef.current, { role: "error", speaker: "System", text: error?.message || "The institution response could not be recorded.", time: gameDate }]);
            } finally {
                setIsLoading(false);
            }
        });

        // Re-sends the message that failed. The error bubble is dropped first so
        // a successful retry leaves the thread reading as if nothing went wrong;
        // a second failure just pushes a fresh one. sendDiplomaticMessage already
        // rolls its own history back on error, so the model sees no duplicate.
        const handleRetry = async (index) => {
            if (isLoading) return;
            const retry = messagesRef.current[index]?.retry;
            if (!retry) return;
            if (retry.group) {
                // The table's turn again, answering the player's line as it
                // stands in the thread: no second copy of it is added.
                logDebugEvent("diplomacy", `Retrying the table's turn in chat #${chat.id}.`, undefined, { verbose: true });
                const rest = messagesRef.current.filter((_, i) => i !== index);
                pushMessages(rest);
                await runGroupTurn(retry.text, rest);
                return;
            }
            logDebugEvent("diplomacy", `Retrying ${retry.country?.name || "a leader"}'s reply in chat #${chat.id}.`, undefined, { verbose: true });
            pushMessages(messagesRef.current.filter((_, i) => i !== index));
            await fetchLeaderResponse(retry.country, retry.playerMessage);
        };

        // The player's line still without an answer. An error and its Retry are
        // not kept with the thread (chatThreads.js), so a chat closed on one
        // opened again with the line hanging and no way to ask but to send it twice.
        const unanswered = !isLoading && messages.at(-1)?.role === "user" && messages.at(-1)?.text ? messages.at(-1) : null;
        const askAgain = async () => {
            if (isLoading || !unanswered) return;
            if (isGroup || isInstitutional || isLifecycleConversation) {
                await runGroupTurn(unanswered.text, messagesRef.current);
                return;
            }
            const counterpart = countries.find((country) => !isPlayerCountry(country));
            if (counterpart) await fetchLeaderResponse(counterpart, unanswered.text);
        };

        // One-request lifecycle turns ask every unresolved government at the table
        // in the same model call. Do not pretend the first roster entry alone is
        // "thinking" while that grouped request is in flight.
        const lifecycleGroupThinking = isLifecycleConversation && isLoading && !speakingCountry && !stagedLifecycleSpeaker && countries.length > 1;
        const ordinaryGroupThinking = isGroup && !isLifecycleConversation && isLoading && !speakingCountry;
        const typingSpeaker = stagedLifecycleSpeaker ?? speakingCountry ?? (!lifecycleGroupThinking && !ordinaryGroupThinking ? countries[0] : null);
        // What the reveal has reached, each with its place in the stored thread
        // (a retry replays the stored message at that index).
        const shownEntries = presentedMessages
            .map((msg, index) => ({ msg, index }))
            .filter(({ msg }) => !unseen.has(String(msg?.eventId ?? "")));
        const visibleEntries = shownEntries.length > visibleMessageLimit
            ? shownEntries.slice(shownEntries.length - visibleMessageLimit)
            : shownEntries;
        const hiddenMessageCount = shownEntries.length - visibleEntries.length;

        // DEMANDS, placed in the conversation rather than under it
        // (runtime/demandCheck.js placeDemandCards).
        const { byMessage: demandsByMessage, stranded: strandedDemands } = placeDemandCards({
            messages: visibleEntries.map(({ msg }) => msg),
            demands: chat.demands,
            isGroup,
        });
        // PEACE: each offer on the message that made it (peacePlacement.js).
        const { byMessage: peaceByMessage, stranded: strandedPeace } = placePeaceOffers({
            offers: threadOffers,
            drawnIds: visibleEntries.map(({ msg }) => String(msg?.id ?? "")),
            waitingIds: presentedMessages.filter((msg) => unseen.has(String(msg?.eventId ?? ""))).map((msg) => String(msg?.id ?? "")),
        });
        const renderPeaceCard = (offer) => <PeaceOfferCard key={offer.id} offer={offer} viewer={playerCountry} />;
        const renderDemandCard = (demand) => (
            <DemandCard
                key={demand.id}
                demand={demand}
                playerCountry={playerCountry}
                busy={demandBusy || isLoading}
                onAnswer={(answer, text) => answerDemand(demand, answer, text)}
                onAcceptAlternative={() => acceptAlternative(demand)}
                onReject={(text) => rejectAlternative(demand, text)}
            />
        );

        return (
            <>
            {isInstitutionCouncil ? (!embeddedInstitution ? (
                <>
                {/* Institutional councils are canonical records and intentionally expose no delete control. */}
                <div style={{ display: "flex", alignItems: "center", gap: ".75rem", padding: ".75rem 1rem", borderBottom: "1px solid var(--orb-line-soft)", flexShrink: 0 }}>
                    <button className="oh-tap" onClick={onBack} aria-label="Back to institution" style={{ background: "none", border: 0, color: "var(--orb-muted)", cursor: "pointer", display: "flex", padding: ".22rem", borderRadius: "var(--orb-radius-in)" }}><BackIcon /></button>
                    {institution && <InstitutionEmblem institution={institution} size={48} />}
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: ".45rem" }}>
                            <strong style={{ fontSize: "var(--orb-base)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{institution?.name || chat.title || "Institution council"}</strong>
                            {institution?.status && <InstitutionPill tone={String(institution.status).toLowerCase() === "active" ? "good" : "neutral"}>{institution.status}</InstitutionPill>}
                        </div>
                        <div style={{ marginTop: ".12rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>
                            {String(institution?.kind || "institution").replace(/[-_]/g, " ")}{institution?.shortName ? ` · ${institution.shortName}` : ""}{institution?.foundedDate ? ` · founded ${institution.foundedDate}` : ""}
                        </div>
                    </div>
                    <button className="oh-tap" onClick={() => onToggleRead?.()} data-guide-control="talk-read" title={unread ? "Mark as read" : "Mark as unread"} aria-label={unread ? "Mark as read" : "Mark as unread"} style={{ display: "flex", alignItems: "center", background: "none", border: "1px solid transparent", cursor: "pointer", color: "var(--orb-brass-lit)", padding: ".3rem", borderRadius: "var(--orb-radius-in)" }}><EnvelopeIcon filled={unread} /></button>
                </div>
                {institutionView && <div style={{ padding: ".55rem 1rem", flexShrink: 0 }}><InstitutionFacts view={institutionView} /></div>}
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: ".15rem", padding: "0 .7rem", borderBottom: "1px solid var(--orb-line-soft)", flexShrink: 0 }}>
                    {[
                        ["council", "Council"],
                        ["agenda", `Agenda${institutionView?.activeProposals?.length ? ` (${institutionView.activeProposals.length})` : ""}`],
                        ["decisions", `Decisions${institutionView?.decisionHistory?.length ? ` (${institutionView.decisionHistory.length})` : ""}`],
                        ["charter", "Charter"],
                        ["members", "Members"],
                        ["documents", "Documents"],
                    ].map(([key, label]) => <button key={key} className="oh-tap-row" onClick={() => key !== "council" && onInstitutionNavigate?.(key)} style={{ border: 0, borderBottom: `2px solid ${key === "council" ? "var(--orb-line-chosen)" : "transparent"}`, background: "transparent", color: key === "council" ? "var(--orb-text)" : "var(--orb-muted)", padding: ".48rem .58rem .56rem", fontSize: "var(--orb-meta)", fontWeight: 700, cursor: key === "council" ? "default" : "pointer" }}>{label}</button>)}
                </div>
                {institutionPendingActions > 0 && <button type="button" className="oh-tap-row" onClick={() => onInstitutionNavigate?.("agenda")} style={{ margin: ".65rem 1rem 0", padding: ".58rem .7rem", display: "flex", alignItems: "center", gap: ".7rem", border: "1px solid var(--orb-risk-line)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-risk-bg)", color: "var(--orb-brass-bright)", cursor: "pointer", textAlign: "start", flexShrink: 0 }}>
                    <span style={{ flex: 1 }}><span style={{ display: "block", fontSize: "var(--orb-meta)", fontWeight: 700, letterSpacing: ".07em", textTransform: "uppercase", color: "var(--orb-brass-bright)" }}>Action required</span><span style={{ display: "block", marginTop: ".12rem", fontSize: "var(--orb-meta)", fontWeight: 700 }}>{institutionPendingBallots ? `${institutionPendingBallots} ballot${institutionPendingBallots === 1 ? "" : "s"} awaiting you` : ""}{institutionPendingBallots && institutionPendingAmendments ? " · " : ""}{institutionPendingAmendments ? `${institutionPendingAmendments} amendment review${institutionPendingAmendments === 1 ? "" : "s"}` : ""}</span></span>
                    <strong style={{ fontSize: "var(--orb-meta)" }}>Review agenda →</strong>
                </button>}
                </>
            ) : null) : (
                <ConversationBar onBack={onBack} backLabel={chat.institutionId ? "Back to institution" : "Back to chats"}
                face={(
                <div style={{ display: "inline-flex", alignItems: "center", minWidth: headerCountries.length > 1 ? "2.5rem" : "1.55rem", paddingRight: headerCountries.length > 1 ? ".2rem" : 0, flexShrink: 0 }}>
                    {headerCountries.map((country, index) => (
                        <span key={`${country.name}-${country.code || index}`} style={{ display: "inline-flex", marginLeft: index ? "-.38rem" : 0, zIndex: headerCountries.length - index }}>
                            <FlagImg url={headerFlagUrls[country.name] ?? null} alt={country.name} width="1.5rem" height="1rem" />
                        </span>
                    ))}
                </div>
                )}
                tools={(
                <>
                {!isInstitutional && !isLifecycleConversation && availableCountries.length > 0 && (
                    <BarTool title="Add country to conversation" data-guide-control="talk-add" onClick={() => setShowAddMemberModal(true)}><PlusIcon /> Add Country</BarTool>
                )}
                <button className="oh-tap" onClick={() => onToggleRead?.()} data-guide-control="talk-read" title={unread ? "Mark as read" : "Mark as unread"} aria-label={unread ? "Mark as read" : "Mark as unread"} style={{ display: "flex", alignItems: "center", background: "none", border: "1px solid transparent", cursor: "pointer", color: "var(--orb-brass-lit)", padding: ".3rem", borderRadius: "var(--orb-radius-in)", lineHeight: 1 }}><EnvelopeIcon filled={unread} /></button>
                <button className="oh-tap" title={confirmingDelete ? "Click again to delete this chat" : "Delete chat"} data-guide-control="talk-delete" aria-label={confirmingDelete ? "Confirm deleting this chat" : "Delete chat"} onClick={() => { if (confirmingDelete) { onDelete?.(); } else { setConfirmingDelete(true); } }} onBlur={() => setConfirmingDelete(false)} style={{ display: "flex", alignItems: "center", gap: ".3rem", background: confirmingDelete ? "var(--orb-risk-bg)" : "none", border: `1px solid ${confirmingDelete ? "var(--orb-risk-line)" : "transparent"}`, cursor: "pointer", color: confirmingDelete ? "var(--orb-risk)" : "var(--orb-risk)", fontSize: "var(--orb-small)", fontWeight: 600, fontFamily: "var(--orb-body)", padding: confirmingDelete ? ".25rem .5rem" : ".3rem", borderRadius: "var(--orb-radius-in)", lineHeight: 1 }}>{confirmingDelete ? "Delete?" : <TrashIcon />}</button>
                </>
                )}>
                    {isEditingTitle ? (
                        <div style={{ display: "flex", alignItems: "center", gap: ".35rem" }}>
                            <input
                                autoFocus
                                value={titleDraft}
                                onChange={(e) => setTitleDraft(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") handleSaveTitle();
                                    else if (e.key === "Escape") { e.stopPropagation(); setIsEditingTitle(false); setTitleDraft(""); }
                                }}
                                onBlur={() => handleSaveTitle()}
                                maxLength={60}
                                style={{ background: "var(--orb-sunken)", border: "1px solid var(--orb-line)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", fontSize: "var(--orb-base)", fontWeight: 700, padding: ".18rem .45rem", width: "100%", maxWidth: "18rem", outline: "none", fontFamily: "var(--orb-body)" }}
                            />
                            <button className="oh-tap-row" onClick={() => handleSaveTitle()} style={{ background: "var(--orb-hover)", border: "1px solid var(--orb-line-chosen)", color: "var(--orb-brass-lit)", borderRadius: "var(--orb-radius-in)", fontSize: "var(--orb-meta)", padding: ".22rem .45rem", cursor: "pointer", fontWeight: 700 }}>Save</button>
                        </div>
                    ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: ".4rem" }}>
                            <div style={{ fontWeight: 700, fontSize: "var(--orb-base)", color: "var(--orb-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayThreadTitle}</div>
                            {!isInstitutional && !isLifecycleConversation && (
                                <button
                                    className="oh-tap"
                                    onClick={() => { setTitleDraft(displayThreadTitle); setIsEditingTitle(true); }}
                                    title="Edit group title"
                                    aria-label="Edit group title"
                                    style={{ background: "none", border: "none", cursor: "pointer", color: "var(--orb-muted)", display: "flex", alignItems: "center", padding: ".15rem", borderRadius: "var(--orb-radius-in)" }}
                                    onMouseEnter={(e) => e.currentTarget.style.color = "var(--orb-text)"}
                                    onMouseLeave={(e) => e.currentTarget.style.color = "var(--orb-muted)"}
                                >
                                    <EditPencilIcon />
                                </button>
                            )}
                        </div>
                    )}
                    <div style={{ marginTop: ".12rem", color: "var(--orb-muted)", fontSize: "var(--orb-meta)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {isLifecycleConversation ? (lifecycleNegotiationConcluded ? "Institution membership negotiation · concluded" : "Institution membership negotiation") : isGroup ? `${participantCount}-party diplomatic channel` : `${counterpartLeader ? `${counterpartLeader} · ` : ""}Direct diplomatic channel`}
                    </div>
                </ConversationBar>
            )}

            <div ref={messagesScrollRef} data-institution-council-scroll={isInstitutionCouncil ? "messages" : undefined} className="talk-log orb-scroll">
            {messages.length === 0 && !isLoading && (
                <p style={{ fontSize: "var(--orb-base)", color: "var(--orb-muted)", fontStyle: "italic", textAlign: "center", marginTop: "2rem" }}>
                {isInstitutionCouncil ? "The council floor is quiet. Address the institution when you are ready." : isLifecycleConversation ? "The accession table is open." : "Begin the diplomatic conversation."}
                </p>
            )}
            {hiddenMessageCount > 0 && (
                <button
                    type="button"
                    className="oh-tap-row"
                    onClick={() => setVisibleMessageLimit((current) => current + CHAT_RENDER_WINDOW_STEP)}
                    style={{
                        alignSelf: "center",
                        background: "var(--orb-raised)",
                        border: "1px solid var(--orb-line-soft)",
                        borderRadius: "var(--orb-radius-in)",
                        color: "var(--orb-muted)",
                        cursor: "pointer",
                        fontSize: "var(--orb-meta)",
                        padding: "0.35rem 0.65rem",
                    }}
                >
                    Show {Math.min(hiddenMessageCount, CHAT_RENDER_WINDOW_STEP)} earlier message{Math.min(hiddenMessageCount, CHAT_RENDER_WINDOW_STEP) === 1 ? "" : "s"} ({hiddenMessageCount} hidden)
                </button>
            )}
            {/* Retry is offered on the last message only: an older error has
                already been answered past, and re-running it would splice a
                reply into the middle of the thread. A date separator opens
                every new game day. */}
            {visibleEntries.map(({ msg, index }, i) => {
                const dateKey = chatDateKey(msg?.time);
                const previous = visibleEntries[i - 1]?.msg;
                const next = visibleEntries[i + 1]?.msg;
                const showDateSeparator = Boolean(dateKey) && (i === 0 || dateKey !== chatDateKey(previous?.time));
                const speakerKey = `${msg?.role || ""}::${String(msg?.speaker || "").trim().toLowerCase()}`;
                const previousKey = `${previous?.role || ""}::${String(previous?.speaker || "").trim().toLowerCase()}`;
                const nextKey = `${next?.role || ""}::${String(next?.speaker || "").trim().toLowerCase()}`;
                const compact = !showDateSeparator && msg?.role !== "system" && speakerKey === previousKey;
                const groupedWithNext = msg?.role !== "system" && speakerKey === nextKey && dateKey === chatDateKey(next?.time);
                return (
                    <React.Fragment key={index}>
                    {showDateSeparator && <ChatDateSeparator value={msg.time} />}
                    {isInstitutional && (msg.role === "system" || String(msg.speaker || "").toLowerCase() === "system")
                        ? <InstitutionRecord msg={msg} />
                        : <MessageBubble msg={msg} compact={compact} showTime={!groupedWithNext}
                            onRetry={msg.retry && !isLoading && index === messages.length - 1 ? () => handleRetry(index) : undefined} />}
                    {(demandsByMessage.get(msg.id) ?? []).map(renderDemandCard)}
                    {(peaceByMessage.get(String(msg.id ?? "")) ?? []).map(renderPeaceCard)}
                    {threadCalls.byMessage.has(String(msg.id ?? "")) ? <CallToArmsCard call={threadCalls.byMessage.get(String(msg.id ?? ""))} viewer={playerCountry} /> : null}
                    </React.Fragment>
                );
            })}
            {unanswered && (
                <div style={{ alignItems: "center", alignSelf: "flex-end", color: "var(--orb-muted)", display: "flex", fontSize: "var(--orb-small)", gap: "0.5rem" }}>
                    <span>No answer yet.</span>
                    <button type="button" className="oh-tap-row" onClick={() => void askAgain()}
                    style={{ alignItems: "center", background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", color: "inherit", cursor: "pointer", display: "flex", fontFamily: "inherit", fontSize: "var(--orb-small)", fontWeight: 600, gap: "0.3rem", padding: "0.3rem 0.6rem" }}>
                    <RetryIcon /> Ask again
                    </button>
                </div>
            )}
            {/* Binding votes opened in this conversation (AI/chatActions.js).
                The AI participants vote in the same answer that opens one; the
                player votes here, and their vote is theirs alone to cast. */}
            {(chat.polls ?? []).map((poll) => (
                <PollCard
                    key={poll.id}
                    poll={poll}
                    playerCountry={playerCountry}
                    onVote={(optionId) => handlePlayerVote(poll, optionId)}
                />
            ))}
            {/* A demand whose message is older than the window, or which was
                never tied to one, still has to be answerable: it sits at the
                foot of the thread rather than nowhere. */}
            {strandedDemands.map(renderDemandCard)}
            {strandedPeace.map(renderPeaceCard)}
            {threadCalls.stranded.map((call) => <CallToArmsCard key={call.id} call={call} viewer={playerCountry} />)}
            {isLoading && lifecycleGroupThinking
                ? <LifecycleThinkingBubble count={lifecycleState.responseCases.length || countries.length} />
                : isLoading && ordinaryGroupThinking
                    ? <GroupThinkingBubble count={countries.length} />
                    : isLoading && typingSpeaker && <TypingBubble speaker={typingSpeaker.name} code={typingSpeaker.code} />}
            {!isLoading && typingNext && (
                <TypingBubble speaker={typingNext.speaker} code={typingNext.code} label="Typing" hint="Send a message now to cut in: what is still to come will not be said." />
            )}
            <div ref={messagesEndRef} />
            </div>

            {lifecycleTerminal ? (                <div data-lifecycle-terminal-history="true" style={{ padding: ".62rem 1rem .76rem", borderTop: "1px solid var(--orb-line-soft)", background: "var(--orb-sunken)", flexShrink: 0 }}>
                    <LifecycleOutcomePanel cases={lifecycleState.cases} institution={lifecycleState.institution} concluded onViewInstitution={onInstitutionNavigate ? () => onInstitutionNavigate("members") : null} />
                </div>
            ) : isAdvisorDesk ? (
                <div data-advisor-desk="true" style={{ padding: ".62rem 1rem .76rem", borderTop: "1px solid var(--orb-line-soft)", background: "var(--orb-sunken)", color: "var(--orb-muted)", fontSize: "var(--orb-meta)", lineHeight: 1.45, flexShrink: 0 }}>
                    Your advisor brings you what your government learns in secret. Act on it with your orders.
                </div>
            ) : !isLoading ? (
                <div data-diplomacy-composer="modern" className="talk-foot">
                {isInstitutionCouncil && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: ".6rem", marginBottom: ".38rem" }}>
                    <span style={{ fontSize: "var(--orb-meta)", fontWeight: 700, letterSpacing: ".07em", color: "var(--orb-muted)", textTransform: "uppercase" }}>Council message</span>
                    <button type="button" className="oh-tap-row" onClick={() => onInstitutionNavigate?.("agenda")} style={{ border: 0, background: "transparent", color: "var(--orb-text)", cursor: "pointer", fontSize: "var(--orb-meta)", fontWeight: 700 }}>Formal business →</button>
                </div>}
                {isLifecycleConversation && !lifecycleRevealInProgress && lifecycleHasRecordedResponse && <LifecycleOutcomePanel cases={lifecycleState.cases} institution={lifecycleState.institution} concluded={lifecycleTerminal || lifecycleNegotiationConcluded} onViewInstitution={onInstitutionNavigate ? () => onInstitutionNavigate("members") : null} />}
                {isLifecycleConversation && !lifecycleTerminal && <div data-institution-lifecycle-negotiation="true" style={{ marginBottom: ".45rem", padding: ".48rem .58rem", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-raised)", display: "flex", alignItems: "center", gap: ".55rem", flexWrap: "wrap" }}>
                    <div style={{ flex: "1 1 18rem", minWidth: 0 }}><div style={{ fontSize: "var(--orb-meta)", fontWeight: 700, color: "var(--orb-text)" }}>{isInstitutional ? "Institution accession hearing" : "Institution membership negotiation"}</div><div style={{ marginTop: ".13rem", fontSize: "var(--orb-meta)", lineHeight: 1.35, color: "var(--orb-muted)" }}>{playerLifecycleCase ? "This invitation requires your government's explicit decision. The AI cannot accept, reject or alter membership for you." : isInstitutional ? "The application is now before the institution's canonical voters. Their positions should follow current PWv2, relations, charter obligations and political fit; native governance records every formal ballot." : "The invited government decides from current PWv2, relations, strategic fit and the institution's charter. A diplomatic invitation is not membership."}</div></div>
                    {playerLifecycleCase ? <div data-player-lifecycle-chat-controls="true" style={{ display: "flex", gap: ".28rem", flexWrap: "wrap" }}>
                        <button type="button" className="oh-tap-row" disabled={isLoading} onClick={() => handlePlayerLifecycleDecision("accept")} style={{ border: "1px solid var(--orb-line-chosen)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-good-bg)", color: "var(--orb-good)", padding: ".3rem .46rem", fontSize: "var(--orb-meta)", fontWeight: 700, cursor: isLoading ? "wait" : "pointer" }}>Accept</button>
                        <button type="button" className="oh-tap-row" disabled={isLoading} onClick={() => handlePlayerLifecycleDecision("seek-observer")} style={{ border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-raised)", color: "var(--orb-text)", padding: ".3rem .46rem", fontSize: "var(--orb-meta)", cursor: isLoading ? "wait" : "pointer" }}>Observer instead</button>
                        <button type="button" className="oh-tap-row" disabled={isLoading} onClick={() => handlePlayerLifecycleDecision("delay")} style={{ border: "1px solid var(--orb-risk-line)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-risk-bg)", color: "var(--orb-brass-bright)", padding: ".3rem .46rem", fontSize: "var(--orb-meta)", cursor: isLoading ? "wait" : "pointer" }}>Later</button>
                        <button type="button" className="oh-tap-row" disabled={isLoading} onClick={() => handlePlayerLifecycleDecision("reject")} style={{ border: "1px solid var(--orb-risk-line)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-risk-bg)", color: "var(--orb-risk)", padding: ".3rem .46rem", fontSize: "var(--orb-meta)", cursor: isLoading ? "wait" : "pointer" }}>Reject</button>
                    </div> : isInstitutional && !lifecycleTerminal ? <button type="button" className="oh-tap-row" disabled={isLoading} onClick={handleLifecycleContinue} style={{ border: "1px solid var(--orb-line)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-raised)", color: "var(--orb-text)", padding: ".3rem .48rem", fontSize: "var(--orb-meta)", fontWeight: 700, cursor: isLoading ? "wait" : "pointer", whiteSpace: "nowrap" }}>Continue hearing →</button> : lifecycleCanRequestResponse ? <button type="button" className="oh-tap-row" disabled={isLoading} onClick={handleLifecycleContinue} style={{ border: "1px solid var(--orb-line)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-raised)", color: "var(--orb-text)", padding: ".3rem .48rem", fontSize: "var(--orb-meta)", fontWeight: 700, cursor: isLoading ? "wait" : "pointer", whiteSpace: "nowrap" }}>Request response →</button> : null}
                </div>}
                {canCallChatVote && pollComposerOpen && <div data-player-chat-poll-composer="true" style={{ marginBottom: ".5rem", padding: ".55rem .62rem", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-raised)" }}>
                    <div style={{ fontSize: "var(--orb-meta)", fontWeight: 700, color: "var(--orb-text)" }}>Call a conversational vote</div>
                    <div style={{ marginTop: ".12rem", fontSize: "var(--orb-meta)", lineHeight: 1.35, color: "var(--orb-muted)" }}>Recorded in this diplomatic thread. This does not create institutional law or a formal institution ballot.</div>
                    <input value={pollQuestion} onChange={(event) => { setPollQuestion(event.target.value); setPollError(""); }} maxLength={500} placeholder="What should this group decide?" style={{ width: "100%", boxSizing: "border-box", marginTop: ".45rem", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-sunken)", color: "var(--orb-text)", padding: ".42rem .5rem", fontSize: "var(--orb-meta)" }} />
                    <textarea value={pollOptionsText} onChange={(event) => { setPollOptionsText(event.target.value); setPollError(""); }} rows={3} maxLength={1200} placeholder={"One option per line\nYes\nNo"} style={{ width: "100%", boxSizing: "border-box", marginTop: ".38rem", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-sunken)", color: "var(--orb-text)", padding: ".42rem .5rem", fontSize: "var(--orb-meta)", fontFamily: "inherit", resize: "vertical" }} />
                    {pollError && <div style={{ marginTop: ".3rem", color: "var(--orb-risk)", fontSize: "var(--orb-meta)" }}>{pollError}</div>}
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: ".35rem", marginTop: ".42rem" }}>
                        <button type="button" className="oh-tap-row" onClick={() => { setPollComposerOpen(false); setPollError(""); }} style={{ border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", background: "transparent", color: "var(--orb-muted)", padding: ".3rem .48rem", fontSize: "var(--orb-meta)", cursor: "pointer" }}>Cancel</button>
                        <button type="button" className="oh-tap-row" onClick={handlePlayerCreatePoll} disabled={isLoading} style={{ border: "1px solid var(--orb-line-chosen)", borderRadius: "var(--orb-radius-in)", background: "var(--orb-hover)", color: "var(--orb-brass-lit)", padding: ".3rem .52rem", fontSize: "var(--orb-meta)", fontWeight: 700, cursor: isLoading ? "wait" : "pointer" }}>Open vote</button>
                    </div>
                </div>}
                {isGroup && !isInstitutional && !isLifecycleConversation && counterparts.length > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: ".35rem", marginBottom: ".45rem", overflowX: "auto", scrollbarWidth: "thin", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)", fontWeight: 700, marginRight: ".1rem" }}>Tag:</span>
                        {counterparts.map((cp) => (
                            <button
                                key={cp.name}
                                type="button"
                                className="oh-tap-row"
                                onClick={() => {
                                    const tagText = `@${cp.name} `;
                                    setPlayerInput((prev) => prev.includes(tagText.trim()) ? prev : (prev ? `${prev} ${tagText}` : tagText));
                                    if (composerRef.current) composerRef.current.focus();
                                }}
                                title={`Direct message to ${cp.name} in this group`}
                                style={{ display: "inline-flex", alignItems: "center", gap: ".22rem", background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", padding: ".18rem .45rem", fontSize: "var(--orb-meta)", color: "var(--orb-text)", cursor: "pointer", fontFamily: "var(--orb-body)" }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = "var(--orb-hover)"; e.currentTarget.style.borderColor = "var(--orb-line-chosen)"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = "var(--orb-raised)"; e.currentTarget.style.borderColor = "var(--orb-line-soft)"; }}
                            >
                                <span style={{ color: "var(--orb-brass-lit)", fontWeight: 700 }}>@</span>
                                <span>{cp.name}</span>
                            </button>
                        ))}
                    </div>
                )}
                {canProposePeace && peaceFormOpen && <PeaceTermsForm viewer={playerCountry} enemy={peaceCounterpart?.name} busy={isLoading} onSend={proposePeaceHere} onCancel={() => setPeaceFormOpen(false)} />}
                {wording.error && <div role="alert" style={{ color: "var(--orb-risk)", fontSize: "var(--orb-small)", lineHeight: 1.45, marginBottom: ".45rem" }}>{wording.reply ? `No reply could be suggested. ${wording.error}` : `Your message was left as you wrote it. ${wording.error}`}</div>}
                {(wording.busy || wording.text) && (
                    <div data-worded-message="" role="status" className="talk-ideas orb-scroll">
                        <div style={{ color: "var(--orb-muted)", fontSize: "var(--orb-meta)", fontWeight: 700 }}>{wording.reply ? (wording.busy ? "Thinking of a reply…" : "A possible reply") : wording.busy ? "Finding the words…" : "Suggested wording"}</div>
                        {wording.text && <div data-no-translate style={{ color: "var(--orb-text)", fontSize: "var(--orb-base)", lineHeight: 1.5, marginTop: ".3rem", maxHeight: isTouch ? "30vh" : "14rem", overflowY: "auto", overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{wording.text}</div>}
                        {wording.text && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: ".4rem", marginTop: ".55rem" }}>
                                <button type="button" className="oh-tap" onClick={takeWording} style={{ background: "var(--orb-raised)", border: "1px solid var(--orb-line-chosen)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: "pointer", fontSize: "var(--orb-small)", fontWeight: 700, minHeight: "2rem", padding: "0 .75rem" }}>Use this</button>
                                <button type="button" className="oh-tap" onClick={proposeWording} style={{ background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: "pointer", fontSize: "var(--orb-small)", fontWeight: 700, minHeight: "2rem", padding: "0 .75rem" }}>Try again</button>
                                <button type="button" className="oh-tap" onClick={dropWording} style={{ background: "transparent", border: "1px solid transparent", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: "pointer", fontSize: "var(--orb-small)", fontWeight: 700, minHeight: "2rem", padding: "0 .75rem" }}>{wording.reply ? "No, thanks" : "Keep mine"}</button>
                            </div>
                        )}
                    </div>
                )}
                <div className="talk-writing">
                    {canProposePeace && (
                        <button type="button" className="oh-tap" onClick={() => setPeaceFormOpen((open) => !open)} aria-pressed={peaceFormOpen} title={`Propose peace to ${peaceCounterpart?.name}`} style={{ background: peaceFormOpen ? "var(--orb-hover)" : "var(--orb-raised)", border: `1px solid ${peaceFormOpen ? "var(--orb-line-chosen)" : "var(--orb-line-soft)"}`, borderRadius: "var(--orb-radius-in)", color: peaceFormOpen ? "var(--orb-brass-lit)" : "var(--orb-text)", cursor: "pointer", flexShrink: 0, fontFamily: "var(--orb-body)", fontSize: "var(--orb-meta)", fontWeight: 700, height: "2.5rem", padding: "0 .62rem" }}>Peace</button>
                    )}
                    {canCallChatVote && (
                        <button type="button" className="oh-tap" onClick={() => { setPollComposerOpen((open) => !open); setPollError(""); }} aria-pressed={pollComposerOpen} title="Call a binding conversational vote in this group chat" style={{ background: pollComposerOpen ? "var(--orb-hover)" : "var(--orb-raised)", border: `1px solid ${pollComposerOpen ? "var(--orb-line-chosen)" : "var(--orb-line-soft)"}`, borderRadius: "var(--orb-radius-in)", color: pollComposerOpen ? "var(--orb-brass-lit)" : "var(--orb-text)", cursor: "pointer", flexShrink: 0, fontFamily: "var(--orb-body)", fontSize: "var(--orb-meta)", fontWeight: 700, height: "2.5rem", padding: "0 .62rem" }}>Vote</button>
                    )}
                    {canDemand && (
                        <button
                        type="button"
                        className="oh-tap"
                        data-guide-control="talk-demand" onClick={() => setMakeDemand((on) => !on)}
                        aria-pressed={makeDemand}
                        title={makeDemand ? "This message is a demand. Click to send it as an ordinary message." : `Make this message a demand of ${countries[0]?.name}`}
                        style={{ background: makeDemand ? "var(--orb-watch-bg)" : "var(--orb-raised)", border: `1px solid ${makeDemand ? "var(--orb-line-chosen)" : "var(--orb-line-soft)"}`, borderRadius: "var(--orb-radius-in)", color: makeDemand ? "var(--orb-brass-bright)" : "var(--orb-text)", cursor: "pointer", flexShrink: 0, fontFamily: "var(--orb-body)", fontSize: "var(--orb-small)", fontWeight: 700, height: "2.5rem", padding: "0 0.6rem" }}
                        ><Icon name="flag" />{makeDemand && "Demand"}</button>
                    )}
                    <Composer
                    boxRef={composerRef}
                    placeholder={canDemand && makeDemand ? `Your demand of ${countries[0]?.name}…` : isInstitutionCouncil ? "Address the council…" : isLifecycleConversation ? "Address the accession table…" : "Send a diplomatic message…"}
                    value={playerInput}
                    onChange={(text) => { setPlayerInput(text); if (wording.error || wording.reply) dropWording(); }}
                    onSend={handlePlayerSubmit}
                    onInput={fitComposer}
                    isTouch={isTouch}
                    council={isInstitutionCouncil}
                    helping={wording.busy}
                    onHelp={wording.busy ? dropWording : proposeWording}
                    helpTitle={wording.busy ? "Stop" : playerInput.trim() ? "Put it in diplomatic words" : "Suggest a reply"}
                    />
                </div>
                {!isTouch && <ComposerNote />}
                </div>
            ) : null}

            <Presence open={showAddMemberModal}>
                <CountrySelectorModal
                    countries={availableCountries.filter((c) => !countries.some((existing) => (existing?.name || "").toLowerCase() === (c?.name || "").toLowerCase()))}
                    title="Add Countries to Chat"
                    subtitle="Select one or more countries to join this diplomatic group"
                    confirmLabel={(n) => `Add ${n} ${n === 1 ? "country" : "countries"}`}
                    onStart={handleAddMembers}
                    onCancel={() => setShowAddMemberModal(false)}
                />
            </Presence>
            </>
        );
};


// ── Conversation date separators ────────────────────────────────────────────

const chatDateKey = (value) => {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    return normalizeGameDate(raw) || raw;
};

export const formatChatDateLabel = (value) => {
    const raw = String(value ?? "").trim();
    if (!raw) return "";

    const parts = parseGameDate(raw);
    // Keep game dates in the campaign calendar, including BC and years
    // before 1000. The browser locale is used only for real timestamps.
    if (parts) return formatGameDateReadable(raw, "D MMMM YYYY");
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime())
        ? raw
        : parsed.toLocaleDateString([], { year: "numeric", month: "long", day: "numeric" });
};

export const ChatDateSeparator = ({ value }) => <Meta as="div" className="talk-date">{formatChatDateLabel(value)}</Meta>;

// A long thread renders its recent tail first; older messages come in on demand.
const CHAT_INITIAL_RENDER_WINDOW = 12;
const CHAT_RENDER_WINDOW_STEP = 40;

// ── Incoming diplomacy notifications ──────────────────────────────────────────
//
// The toolbar already performs a cheap stored-chat poll for its unread badge.
// The notifications reuse THAT SAME watcher for toasts/sound/center updates;
// there is no second polling loop and no AI/network work beyond the existing
// chat-state read.
//
// Message fingerprints intentionally exclude mutable speaker display names. A
// mid-campaign polity rename or identity reconciliation therefore cannot make an
// old message look newly arrived merely because "Austrian Empire" became
// "Austria-Hungary".
const NOTIFICATION_CURSOR_KEY = "oh:chat-notification-cursors-v2";
const NOTIFICATION_SOUND_KEY = "oh:chat-notification-sound-v1";
const MAX_NOTIFICATION_ITEMS = 40;
const ACTIVE_REPLY_GRACE_MS = 15000;

// Shared floating-UI spacing. The toast is anchored immediately LEFT of the
// native top-right date/turn control rather than to a fixed screen corner.
const FLOATING_UI_EDGE_GAP = "0.75rem";

// Event-driven, with a slow safety interval (see the toolbar watcher).
const NOTIFICATION_VISIBLE_POLL_MS = 0; // event-driven; external safety runs on tab return
const NOTIFICATION_HIDDEN_POLL_MS = 0; // event-driven

let activeDiplomaticChatId = "";
let notificationAudioContext = null;
const recentOutgoingByChat = new Map();

// Fingerprint only the immutable-ish tail fields needed to detect an in-place
// replacement. Speaker display names / polity identity metadata are excluded so
// renames and reconciliation cannot make an old message appear newly arrived.
const notificationTailFingerprint = (message) => [
    String(message?.role ?? "").trim(),
    String(message?.time ?? message?.date ?? message?.timestamp ?? "").trim(),
    String(message?.text ?? message?.content ?? message?.message ?? "").trim(),
].join("\u001e");

const notificationCursorForChat = (chat) => {
    const messages = Array.isArray(chat?.messages) ? chat.messages : [];
    return {
        count: messages.length,
        tail: messages.length ? notificationTailFingerprint(messages.at(-1)) : "",
    };
};

const notificationCursorSnapshot = (chats) => Object.fromEntries(
    (Array.isArray(chats) ? chats : []).map((chat) => [
        String(chat?.id ?? ""),
        notificationCursorForChat(chat),
    ]),
);

// One baseline per save: the ids of another save's threads must never be
// read as this save's, whether after an in-app switch or a reload after one.
const notificationCursorStorageKey = () => {
    const gameId = String(getLibraryState()?.activeGameId || "").trim();
    return gameId ? `${NOTIFICATION_CURSOR_KEY}:${gameId}` : NOTIFICATION_CURSOR_KEY;
};

const readNotificationCursors = () => {
    try {
        const raw = localStorage.getItem(notificationCursorStorageKey());
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? parsed
            : null;
    } catch {
        return null;
    }
};

const writeNotificationCursors = (cursors) => {
    try {
        localStorage.setItem(notificationCursorStorageKey(), JSON.stringify(cursors || {}));
    } catch { /* private mode / quota */ }
};

const readNotificationSoundEnabled = () => {
    try {
        const raw = localStorage.getItem(NOTIFICATION_SOUND_KEY);
        return raw == null ? true : raw !== "0";
    } catch {
        return true;
    }
};

const writeNotificationSoundEnabled = (enabled) => {
    try { localStorage.setItem(NOTIFICATION_SOUND_KEY, enabled ? "1" : "0"); } catch { /* noop */ }
};

const ensureNotificationAudioContext = () => {
    if (typeof window === "undefined") return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;

    if (!notificationAudioContext || notificationAudioContext.state === "closed") {
        try {
            notificationAudioContext = new AudioCtor();
        } catch {
            return null;
        }
    }

    if (notificationAudioContext.state === "suspended") {
        notificationAudioContext.resume().catch(() => {});
    }
    return notificationAudioContext;
};

const playDiplomaticNotificationSound = () => {
    const ctx = ensureNotificationAudioContext();
    if (!ctx || ctx.state !== "running") return false;

    try {
        const now = ctx.currentTime;
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, now);
        master.gain.exponentialRampToValueAtTime(0.028, now + 0.008);
        master.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        master.connect(ctx.destination);

        for (const note of [
            { frequency: 740, delay: 0.000, duration: 0.115 },
            { frequency: 988, delay: 0.082, duration: 0.145 },
        ]) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const start = now + note.delay;
            const stop = start + note.duration;

            osc.type = "sine";
            osc.frequency.setValueAtTime(note.frequency, start);
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(0.72, start + 0.006);
            gain.gain.exponentialRampToValueAtTime(0.0001, stop);
            osc.connect(gain);
            gain.connect(master);
            osc.start(start);
            osc.stop(stop + 0.01);
        }
        return true;
    } catch {
        return false;
    }
};

const recordRecentDiplomaticOutgoing = (chatId) => {
    if (chatId == null) return;
    recentOutgoingByChat.set(String(chatId), Date.now());
};

const notificationPreview = (message) => {
    const body = String(message?.text ?? message?.content ?? message?.message ?? "")
        .replace(/\*\*/g, "")
        .replace(/\s+/g, " ")
        .trim();
    if (!body) return "New diplomatic message received.";
    return body.length <= 180 ? body : `${body.slice(0, 177)}…`;
};

const foreignChatSender = (chat, message) =>
    String(message?.speaker || chat?.countries?.[0]?.name || "Diplomatic message").trim();

const isIncomingDiplomaticMessage = (message) => {
    const role = String(message?.role ?? "").trim().toLowerCase();
    return role === "leader" || role === "assistant" || role === "npc";
};


// ── Unread tracking ───────────────────────────────────────────────────────────

// Message totals per chat as of the last time the panel was open. Module-level
// AND persisted because two separate components need the SAME baseline: the
// toolbar's unread badge and the panel's chat list. It used to be a useRef
// inside the toolbar button, so the list could not read it and every remount
// silently reset it.
const SEEN_KEY = "oh:chat-seen";

// null (not {}) when nothing has ever been recorded — the two cases differ: no
// baseline at all means "first run, don't shout about chats that were already
// there", while an empty baseline means every chat really is new.
const readSeen = () => {
    try {
        const raw = localStorage.getItem(SEEN_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch { return null; }
};

const writeSeen = (totals) => {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(totals)); } catch { /* private mode / quota */ }
};

const chatMessageCount = (chat) => chat?.messages?.length ?? 0;
const seenTotals = (list) => Object.fromEntries(list.map((c) => [String(c.id), chatMessageCount(c)]));

// Unread = more messages than when the panel was last open. A chat with no entry
// is unread (that is how a brand-new conversation surfaces) — but only once a
// baseline exists, so a first run doesn't light up every existing chat.
const isChatUnread = (chat, seen) => {
    if (!seen) return false;
    const prev = seen[String(chat.id)];
    return prev === undefined || chatMessageCount(chat) > prev;
};

// ── Ordering & date grouping ──────────────────────────────────────────────────
// Sorted purely by last-message recency (a brand-new, still-empty chat counts
// as the most recent — the player just opened it) rather than pinning unread
// ones to the top: recency already surfaces anything newly active, and this
// way the list reads as one clean timeline instead of two competing orders.
// The unread dot/bold on each row (ChatListItem) is what still marks "new".

// Walks BACKWARD from the last message to the first usable `time` — not just
// the very last message. AI-opened chats used to leave their opener's `time`
// blank (fixed in gameplay.js's foldGeneratedChatsIntoStorage, but that fix
// only stops NEW blanks; every chat already saved with one needs this to
// self-heal), and a one-sided note the player never replied to has no OTHER
// message to fall back on if only the last one were checked.
const chatLastMessageTime = (chat) => {
    const messages = chat.messages ?? [];
    for (let i = messages.length - 1; i >= 0; i -= 1) {
        const raw = messages[i]?.time;
        if (!raw) continue;
        const ms = new Date(raw).getTime();
        if (Number.isFinite(ms)) return ms;
    }
    return null;
};

// The label a chat's row groups under — the in-game date of its most recent
// TIMED message (not the real-world calendar day, which would be meaningless
// against a historical or alt-history timeline). "New" is reserved for a chat
// with literally no messages yet; one with messages but no usable date at all
// (every one blank/unparseable) falls back to "Undated" rather than being
// mistaken for a chat that was just opened. Chats sharing a label render under
// one header, in the order sortChatsByRecency already put them in.
const chatGroupLabel = (chat) => {
    if (!chat.messages?.length) return "New";
    const timed = chat.messages.findLast(message => message?.time && (parseGameDate(message.time) || Number.isFinite(Date.parse(message.time))));
    return timed ? formatChatDateLabel(timed.time) : "Undated";
};

// A brand-new, still-empty chat ("New") and a chat with real messages that
// just happen to carry no usable date ("Undated") both resolve to `null` from
// chatLastMessageTime — but they don't belong in the same spot: "New" is
// current (the player just opened it) and belongs at the top, "Undated" is
// unknown-age history and belongs at the bottom, not floated above chats that
// DO have a real, recent date.
const chatSortKey = (chat) => {
    if (!chat.messages?.length) return "new";
    const ms = chatLastMessageTime(chat);
    return ms === null ? "undated" : ms;
};

const sortChatsByRecency = (list) => [...list].sort((a, b) => {
    const ka = chatSortKey(a);
    const kb = chatSortKey(b);
    if (ka === "new") return kb === "new" ? 0 : -1;
    if (kb === "new") return 1;
    if (ka === "undated") return kb === "undated" ? 0 : 1;
    if (kb === "undated") return -1;
    return kb - ka; // both dated — most recent message first
});

// Clusters an already-ordered list into {label, chats[]} runs — consecutive
// same-label chats become one section rather than repeating the header per row.
const groupChatsByDate = (orderedList) => {
    const groups = [];
    for (const chat of orderedList) {
        const label = chatGroupLabel(chat);
        const current = groups[groups.length - 1];
        if (current && current.label === label) current.chats.push(chat);
        else groups.push({ label, chats: [chat] });
    }
    return groups;
};

export const ChatGroupHeader = ({ label }) => <Label className="talk-group">{label}</Label>;

// Sits above the chat list while isChatGenerationLikely() is true — i.e. while
// the idle poll is actually asking whether a polity would send a note, and only
// then. It is the visible half of "before the chat is generated": a note that's
// about to exist doesn't read as a stuck panel while the player is looking right
// at an empty list. A turn simulation or an advisor exchange no longer trips it;
// those merely COULD produce a chat, and saying so for the length of every jump
// made the indicator meaningless.
const GeneratingBanner = () => (
    <div style={{ alignItems: "center", background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", display: "flex", gap: "0.55rem", padding: "0.6rem 0.8rem" }}>
    <span style={{ flexShrink: 0, fontSize: "var(--orb-read)" }}><Icon name="orders" /></span>
    <span style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 600 }}>
    Diplomacy in progress<PulsingDots /><span style={{ color: "var(--orb-muted)", fontWeight: 400 }}> — a country may be reaching out</span>
    </span>
    </div>
);

// ── Chat list item ────────────────────────────────────────────────────────────

// Which threads are the ones that matter politically: your Overlord, and the
// countries you hold. Deliberately a MARKER on an existing row rather than a
// tab or a panel of its own - being somebody's Puppet is played out through the
// diplomacy the player already uses, and a new screen for it would be one more
// thing to learn for a relationship they can already see.
//
// The answer comes from runtime/puppets.js, like the country panel's and the
// map overlay's, so the three cannot disagree about the player's own empire.
// Worked out once, in ChatPanel, from the runtime store's world (below), and
// handed to the conversation: it follows a world write rather than a poll.
const puppetMarkersFor = (world, player) => {
    // Per counterpart: the label, and what THEY are to the player — the demand
    // card and the composer's "make this a demand" need the relationship
    // itself, not a label to parse.
    const next = {};
    for (const row of livePuppetsFor(world, player || "")) {
        describeRole(row, {
            puppet: () => { next[row.overlord] = { label: "YOUR OVERLORD", theyAre: "overlord" }; },
            overlord: () => { next[row.puppet] = { label: `YOUR ${puppetKindLabel(row.kind).toUpperCase()}`, theyAre: "puppet" }; },
            foreign: () => {},
        });
    }
    return next;
};

// One conversation of the list: who, what it is about, the last words.
export const ThreadRow = ({ guidePrefix, unread = false, onClick, face, title, meta = "", marked = false, preview = "", plain = false, current = false, ...props }) => (
    <Row data-diplomacy-thread-row="modern" data-guide-control={guidePrefix === "life" ? "life-contact" : "talk-contact"} className="talk-person" current={current} onClick={onClick}
        data-unread={unread || undefined} onKeyDown={props.onKeyDown}>
        {face}
        <span className="talk-person-content">
            <strong data-no-translate={plain ? "" : undefined}>{title}</strong>
            {meta && <Meta data-marked={marked || undefined}>{meta}</Meta>}
            {preview && <span className="talk-preview" data-no-translate>{preview}</span>}
        </span>
        {unread && <Icon name="chat" />}
    </Row>
);


const ChatListItem = ({ chat, playerCountry, onClick, onDelete, onToggleRead, unread = false, puppetMarkers = {}, current = false }) => {
    const [confirming, setConfirming] = React.useState(false);
    useTouchDisarm(confirming, setConfirming);

    const counterparts = diplomaticCounterparts(chat?.countries, playerCountry);
    const previewCountries = counterparts.slice(0, 4);
    const flagUrlMap = useCountryFlagUrls(previewCountries);
    const names = chat?.title || summarizeDiplomaticParticipants(counterparts);
    const lastMsg = chat.messages?.at(-1);
    const rawPreview = String(lastMsg?.text || "No messages yet").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
    const preview = rawPreview.slice(0, 96) + (rawPreview.length > 96 ? "…" : "");
    const speaker = lastMsg?.role === "leader" || (lastMsg?.speaker && lastMsg?.role !== "user") ? String(lastMsg?.speaker || "") : "";
    const channelMeta = counterparts.length > 1 ? `${counterparts.length + (playerCountry ? 1 : 0)}-party channel` : "Direct channel";
    const chatMarker = counterparts.map((country) => puppetMarkers[country.name]?.label).find(Boolean) || "";

    return (
        <div className="talk-item" onMouseLeave={() => setConfirming(false)}>
        <ThreadRow current={current} unread={unread} onClick={onClick} title={names} meta={chatMarker || channelMeta} marked={Boolean(chatMarker)}
            preview={<>{speaker && counterparts.length > 1 && <span>{speaker}: </span>}{preview}</>}
            face={(
                <div className="talk-flags">
                {previewCountries.map((country, index) => (
                <span key={`${country.name}-${country.code || index}`}>
                        <FlagImg url={flagUrlMap[country.name] ?? null} alt={country.name} width="1.42rem" height=".96rem" />
                    </span>
                ))}
            </div>
            )}
        />
        <div className="talk-manage">
            <Button quiet onClick={onToggleRead} data-guide-control="talk-read" title={unread ? "Mark as read" : "Mark as unread"} aria-label={unread ? "Mark as read" : "Mark as unread"}>
                <EnvelopeIcon filled={unread} />
            </Button>
            <Button quiet={!confirming} risk={confirming} onBlur={() => setConfirming(false)}
                onClick={() => { if (confirming) onDelete(); else setConfirming(true); }}
                data-guide-control="talk-delete" title={confirming ? "Click again to delete this chat" : "Delete chat"}
                aria-label={confirming ? "Confirm deleting this chat" : "Delete chat"}>
                {confirming ? "Delete?" : <TrashIcon />}
            </Button>
        </div>
        </div>
    );
};


// Conversations and diplomacy share a panel, list, record and writing field.
export const WorkspaceHeader = ({ title, closeLabel, onClose, isOpen, tools, onBack, children }) => {
    // Register both steps together so a link straight into a conversation
    // also goes back to the list before it closes the panel.
    useBackToClose(isOpen, onClose);
    useBackToClose(isOpen && Boolean(onBack), onBack);
    const body = useRef(null);
    const opened = useRef(null);
    useLayoutEffect(() => {
        if (!isOpen) return;
        if (onBack) {
            const row = body.current?.querySelector('.talk-person[aria-current="true"]');
            if (row !== opened.current?.row && row?.matches(":focus-visible")) {
                body.current.querySelector(".talk-back")?.focus({ preventScroll: true });
            }
            opened.current = { row };
        } else if (opened.current) {
            // Opening a thread can remove its row from the Unread filter.
            const { row } = opened.current;
            opened.current = null;
            (row?.isConnected ? row : body.current?.querySelector(".talk-contacts button:enabled"))?.focus();
        }
    }, [isOpen, onBack]);
    const handleKey = event => {
        if (!onBack || event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        event.stopPropagation();
        onBack();
    };
    return (
        <MapPanel title={title} icon="chat" onClose={onClose} closeLabel={closeLabel} isOpen={isOpen} sizeKey="chat" headerTools={tools}
            bodyRef={body} onKeyDown={handleKey}>
            {children}
        </MapPanel>
    );
};

export const FilterPill = ({ guidePrefix, on, onToggle, disabled, children }) => (
    <Button quiet={!on} aria-pressed={on} onClick={onToggle} disabled={disabled} data-guide-control={guidePrefix === "life" ? "life-waiting" : "talk-unread"}>{children}</Button>
);

export const ConversationBar = ({ guidePrefix, backLabel = "Back to chats", onBack, face, children, tools = null }) => (
    <header data-diplomacy-header="modern" className="talk-bar">
        <Button className="talk-back" onClick={onBack} data-guide-control={guidePrefix === "life" ? "life-back-to-chats" : "talk-back"}><Icon name="back" /><span>{backLabel}</span></Button>
        {face}
        <div className="talk-heading">{children}</div>
        <div className="talk-controls">{tools}</div>
    </header>
);

export const BarTool = ({ title, onClick, disabled = false, children, ...rest }) => (
    <Button {...rest} onClick={onClick} disabled={disabled} title={title}>{children}</Button>
);

export const ComposerNote = () => <Meta as="div" className="talk-tip">Enter to send · Shift+Enter for a new line</Meta>;

export const Composer = ({ guidePrefix, boxRef, placeholder, value, onChange, onSend, onInput, isTouch = false, council = false, helping = false, onHelp, helpTitle, helpDisabled = false, disabled = false, maxLength }) => {
    const ready = Boolean(value.trim()) && !disabled;
    return (
        <div className="talk-compose">
            <Write ref={boxRef} data-guide-control={guidePrefix === "life" ? "life-message" : "talk-message"} placeholder={placeholder} aria-label={placeholder}
                rows={1} value={value} maxLength={maxLength} disabled={disabled} enterKeyHint="enter"
                onChange={e => onChange(e.target.value)}
                onKeyDown={e => {
                    if (isComposerSendKey(e, { touch: isTouch })) {
                        e.preventDefault();
                        if (ready) onSend();
                    }
                }}
                onInput={onInput} />
            <div className="talk-send">
                <Button quiet onClick={onHelp} disabled={helpDisabled} title={helpTitle} aria-label={helpTitle} data-guide-control={guidePrefix === "life" ? "life-suggest-message" : helping ? "shared-stop" : "talk-suggest"}>
                    {helping ? <StopIcon /> : <SparkleIcon />}
                </Button>
                <Button aria-label="Send message" title="Send message" onClick={onSend} disabled={!ready} data-guide-control={guidePrefix === "life" ? "life-send" : "talk-send"}>
                    {council && "Send"}<SendIcon />
                </Button>
            </div>
        </div>
    );
};


// ── Main ChatPanel ────────────────────────────────────────────────────────────

// Bridge so the map region popup can request a diplomatic chat with a country —
// and so the advisor can hand one a letter it drafted, which lands in the
// composer for the player to read over and send themselves. Nothing here sends
// anything: `draft` is text in a textarea until the player presses the button.
const _chatOpenSubs = new Set();
export const requestDiplomaticChat = (target, { draft = "" } = {}) => {
    if (!target) return;
    const normalized = typeof target === "string"
        ? { targetType: "private", country: target, name: target }
        : {
            ...target,
            targetType: String(target.targetType || "private").trim().toLowerCase(),
            country: String(target.country || target.name || "").trim(),
            name: String(target.name || target.country || "").trim(),
            institutionId: String(target.institutionId || "").trim(),
            caseId: String(target.caseId || "").trim(),
            threadId: String(target.threadId || "").trim(),
        };
    if (normalized.targetType === "private" && !normalized.name) return;
    if (normalized.targetType === "institution-council" && !normalized.institutionId && !normalized.threadId) return;
    if (normalized.targetType === "institution-lifecycle" && !normalized.threadId && (!normalized.institutionId || !normalized.caseId)) return;
    _chatOpenSubs.forEach((fn) => { try { fn(normalized, draft); } catch { /* noop */ } });
};

// ---- Spy tab ----------------------------------------------------------------
// The player's intelligence service. Plant a spy in a polity and its private
// diplomacy with third parties shows up here as intercepts — redacted word by
// word, with the player's intelligence stat against the target's deciding how
// much survives. The AI moves that stat like reputation (polityChanges), so a
// player who builds the service up reads more of the SAME intercepts: redaction
// is applied at render time, never baked into what was stored.

const spyBtn = (accent) => ({
    padding: "0.35rem 0.6rem", borderRadius: "var(--orb-radius-in)", fontSize: "var(--orb-small)", fontWeight: 600, cursor: "pointer", fontFamily: "var(--orb-body)",
    border: "1px solid " + (accent ? "var(--orb-line)" : "var(--orb-line-soft)"),
    background: accent ? "var(--orb-raised)" : "var(--orb-raised)", color: accent ? "var(--orb-text)" : "var(--orb-text)",
});

const ClarityMeter = ({ clarity }) => {
    const pct = Math.round(clarity * 100);
    return (
        <div title="How much of the intercept your service could decode">
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--orb-meta)", color: "var(--orb-muted)", marginBottom: "0.2rem" }}>
        <span>Signal clarity</span><span data-no-translate style={{ color: "var(--orb-text)", fontWeight: 700 }}>{pct}%</span>
        </div>
        <div style={{ height: "0.3rem", borderRadius: "var(--orb-radius-in)", background: "var(--orb-raised)", overflow: "hidden" }}>
        <div style={{ width: pct + "%", height: "100%", background: "var(--orb-hover)" }} />
        </div>
        </div>
    );
};

const InterceptView = ({ target, exchange, clarity, seal, onBack }) => {
    const [opened, setOpened] = useState(null);
    useEffect(() => {
        let live = true;
        // No seal (a record from before sealing) reads as-is; otherwise open it here
        // and nowhere else. The plaintext lives in this component's state only for
        // as long as the view is on screen.
        (isSeal(seal) ? openExchange(seal, exchange) : Promise.resolve(exchange))
            .then((value) => { if (live) setOpened(value); })
            .catch(() => { if (live) setOpened(exchange); });
        return () => { live = false; };
    }, [exchange, seal]);
    const shown = useMemo(() => redactExchange(opened ?? { ...exchange, messages: [] }, clarity), [opened, exchange, clarity]);
    return (
        <>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", padding: "0.85rem 1rem 0.6rem", borderBottom: "1px solid var(--orb-line-soft)", flexShrink: 0 }}>
        <button className="oh-tap" onClick={onBack} aria-label="Back" style={{ background: "none", border: "none", color: "var(--orb-muted)", cursor: "pointer", padding: "0.2rem", display: "flex" }}><BackIcon /></button>
        <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: "var(--orb-base)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}><Icon name="search" /> {target} ↔ {exchange.counterpart}</div>
        <div style={{ fontSize: "var(--orb-small)", color: "var(--orb-muted)" }}>{exchange.subject}{exchange.date ? " · " + exchange.date : ""}</div>
        </div>
        </div>
        <div style={{ padding: "0.6rem 1rem 0.2rem", flexShrink: 0 }}><ClarityMeter clarity={clarity} /></div>
        <div style={{ flex: 1, overflowY: "auto", scrollbarWidth: "thin", padding: "0.6rem 1rem 1rem", display: "flex", flexDirection: "column", gap: "0.55rem" }}>
        {shown.messages.map((message, index) => {
            const mine = message.speaker === target;
            return (
                <div key={index} style={{ alignSelf: mine ? "flex-start" : "flex-end", maxWidth: "88%" }}>
                <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)", marginBottom: "0.15rem", textAlign: mine ? "start" : "end" }}>{message.speaker}</div>
                <div data-no-translate style={{ padding: "0.55rem 0.75rem", borderRadius: "var(--orb-radius-in)", fontSize: "var(--orb-base)", lineHeight: 1.45, fontFamily: "var(--orb-body)", letterSpacing: "0.01em", userSelect: "none",
                    background: mine ? "var(--orb-raised)" : "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                {message.text}
                </div>
                </div>
            );
        })}
        <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)", fontStyle: "italic", marginTop: "0.4rem", textAlign: "center" }}>
        Improve your intelligence service to decode more of this exchange.
        </div>
        </div>
        </>
    );
};

const IntelligenceFact = ({ label, value, hint, tone }) => (
    <div>
        <dt>{label}</dt>
        <dd>
            <Figure data-tone={tone}>{value}</Figure>
            {hint && <Meta>{hint}</Meta>}
        </dd>
    </div>
);

const intelligenceCapabilityLabel = (value) => {
    const score = Math.max(0, Math.min(100, Number(value) || 0));
    if (score >= 85) return "Advanced";
    if (score >= 70) return "Capable";
    if (score >= 50) return "Limited";
    if (score >= 30) return "Developing";
    return "Minimal";
};

const sourceQualityLabel = (confidence, clarity, hasNetwork) => {
    const label = String(confidence || "").trim();
    if (label) return label;
    if (!hasNetwork) return "None";
    if (clarity >= .72) return "High";
    if (clarity >= .46) return "Moderate";
    return "Low";
};

const networkQualityLabel = (clarity, hasNetwork) => {
    if (!hasNetwork) return "None";
    if (clarity >= .72) return "Strong";
    if (clarity >= .46) return "Moderate";
    return "Limited";
};

const politicalKnowledgeLabel = (knowledge) => {
    if (knowledge?.level === "classified") return "Strong";
    if (knowledge?.level === "assessed") return "Limited";
    return "Public";
};

const diplomaticKnowledgeLabel = (entry, clarity, hasNetwork) => {
    if (!hasNetwork) return "Public";
    const count = Array.isArray(entry?.exchanges) ? entry.exchanges.length : 0;
    if (count >= 3 && clarity >= .6) return "Strong";
    if (count >= 1) return "Limited";
    return "Limited";
};

const officeholderLabel = (holder) => {
    if (!holder) return "";
    if (typeof holder === "string") return holder;
    return String(holder?.name || holder?.id || "").trim();
};

const PublicPoliticalPicture = ({ profile }) => {
    if (!profile) return <div style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)" }}>No structured political profile is currently available.</div>;
    const government = profile.government || {};
    const leader = officeholderLabel(profile.leader || government.headOfState || government.headOfGovernment);
    const descriptors = [profile.politicalSystem?.label || profile.politicalSystem?.type, government.form, government.ideology, ...(profile.tags || [])].filter(Boolean);
    const goals = Array.isArray(profile.goals) ? profile.goals.slice(0, 4) : [];
    return (
        <div style={{ fontSize: "var(--orb-meta)", lineHeight: 1.5, color: "var(--orb-muted)" }}>
            {descriptors.length > 0 && <div>{descriptors.join(", ")}</div>}
            {leader && <div style={{ marginTop: ".2rem", color: "var(--orb-muted)" }}>Leadership: {leader}</div>}
            {government.headOfGovernment && officeholderLabel(government.headOfGovernment) !== leader && (
                <div style={{ color: "var(--orb-muted)" }}>Head of government: {officeholderLabel(government.headOfGovernment)}</div>
            )}
            {goals.length > 0 && <div style={{ marginTop: ".35rem" }}>{goals.map((goal) => <div key={goal}>- {goal}</div>)}</div>}
        </div>
    );
};

const IntelligenceCountryHeader = ({ country, subtitle = "" }) => {
    const flagUrl = useCountryFlagUrl({ code: country?.code, name: country?.name });
    return (
        <div style={{ display: "flex", alignItems: "center", gap: ".65rem", minWidth: 0 }}>
            <div style={{ width: "2.6rem", height: "1.75rem", borderRadius: "var(--orb-radius-in)", overflow: "hidden", background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {flagUrl ? <FlagImg url={flagUrl} alt="" width="100%" height="100%" /> : <span style={{ fontSize: "var(--orb-read)" }}><Icon name="flag" /></span>}
            </div>
            <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: "var(--orb-base)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{country?.name || "Unknown polity"}</div>
                {subtitle && <div style={{ marginTop: ".1rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>{subtitle}</div>}
            </div>
        </div>
    );
};

const IntelligenceAssessmentPanel = ({ assessment }) => {
    if (!assessment) {
        return (
            <div style={{ color: "var(--orb-muted)", fontSize: "var(--orb-meta)", lineHeight: 1.5 }}>
                No private political assessment is available. Only public information is shown.
            </div>
        );
    }
    return (
        <div style={{ fontSize: "var(--orb-meta)", lineHeight: 1.5, color: "var(--orb-muted)" }}>
            {assessment.summary && <div>{assessment.summary}</div>}
            {(assessment.confidence || assessment.source || assessment.gatheredAt) && (
                <div style={{ marginTop: ".35rem", color: "var(--orb-muted)", fontSize: "var(--orb-meta)" }}>
                    {[assessment.confidence && `${assessment.confidence} confidence`, assessment.source, assessment.gatheredAt].filter(Boolean).join(" · ")}
                </div>
            )}
            {Array.isArray(assessment.findings) && assessment.findings.length > 0 && (
                <div style={{ marginTop: ".4rem", display: "flex", flexDirection: "column", gap: ".22rem" }}>
                    {assessment.findings.slice(0, 6).map((finding, index) => (
                        <div key={`${finding.topic || "finding"}-${index}`}>- {finding.topic ? <><strong style={{ color: "var(--orb-text)" }}>{finding.topic}: </strong>{finding.text}</> : finding.text}</div>
                    ))}
                </div>
            )}
        </div>
    );
};


const WorkspaceTabIcon = ({ type, size = 14 }) => {
    const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
    if (type === "institutions") return <svg {...common}><path d="M3 21h18" /><path d="M5 21V10h14v11" /><path d="M4 10 12 4l8 6" /><path d="M8 13v5M12 13v5M16 13v5" /></svg>;
    if (type === "intelligence") return <svg {...common}><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.5" /></svg>;
    return <svg {...common}><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" /><path d="M8 9h8M8 13h5" /></svg>;
};

// Two names for one country, however they are cased or spaced. Outside the
// component: the country list below is memoized on it, and a function made anew
// on every render is a dependency no list can name.
const sameCountry = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

const FOCUS_LABELS = Object.freeze({
    diplomacy: "Diplomacy",
    military: "Military",
    research: "Research and technology",
    economy: "Economic policy",
    politics: "Internal politics",
});

const OPERATION_LABELS = Object.freeze({
    sabotage: "Sabotage",
    recruit: "Recruit",
    assassinate: "Assassinate",
    operation: "Other operation",
});

const OPERATION_PLACEHOLDERS = Object.freeze({
    sabotage: "What to sabotage, e.g. the naval yards at Kiel",
    recruit: "Whom to recruit, e.g. a senior rocket engineer",
    assassinate: "Who is the target",
    operation: "What the agent should do",
});

const successLabel = (chance) => (chance >= 0.7 ? "Good" : chance >= 0.45 ? "Even" : chance >= 0.25 ? "Poor" : "Slim");
const captureLabel = (chance) => (chance >= 0.45 ? "High" : chance >= 0.2 ? "Moderate" : "Low");

const operationOutcomeText = (record) => {
    if (record.outcome === "foiled") return "Failed: the agent reports it could not be done";
    if (!record.caught) return record.outcome === "success" ? "Succeeded, and was never traced" : "Failed, and nobody noticed";
    if (!record.identified) {
        return record.outcome === "success"
            ? "Succeeded, but the agent was caught and died in custody without giving you away"
            : "Failed: the agent was caught and died in custody without giving you away";
    }
    return record.outcome === "success" ? "Succeeded, but the agent was caught and identified" : "Failed: the agent was caught and identified";
};

const operationTone = (record) => {
    if (record.outcome === "success" && !record.caught) return "var(--orb-good)";
    if (record.caught) return "var(--orb-risk)";
    return "var(--orb-muted)";
};

const NetworkOrders = ({ spy, myIntel, targetIntel, draft, onDraft, onFocus, onOrder, onCancel, inputStyle }) => {
    const kind = draft?.kind || "sabotage";
    const text = draft?.text || "";
    const assets = spy.assets?.length ?? 0;
    const success = operationSuccessChance(kind, myIntel, targetIntel, { assets });
    const capture = operationCaptureChance(kind, myIntel, targetIntel, { succeeded: true, assets });
    const selectStyle = { ...inputStyle, width: "auto", flexShrink: 0, cursor: "pointer" };
    return (
        <div style={{ marginTop: ".5rem", paddingTop: ".5rem", borderTop: "1px solid var(--orb-line-soft)", display: "flex", flexDirection: "column", gap: ".42rem" }}>
            <label style={{ display: "flex", alignItems: "center", gap: ".45rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>
                <span style={{ flexShrink: 0 }}>Collect on</span>
                <select value={spy.focus || "diplomacy"} onChange={(e) => onFocus(e.target.value)} style={selectStyle}>
                    {COLLECTION_FOCI.map((focus) => <option key={focus} value={focus}>{FOCUS_LABELS[focus]}</option>)}
                </select>
            </label>
            {assets > 0 && (
                <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>
                    Recruited sources: <span data-no-translate>{spy.assets.map((asset) => asset.who).join(" · ")}</span>
                </div>
            )}
            {spy.mission ? (
                <div style={{ display: "flex", alignItems: "center", gap: ".5rem", padding: ".42rem .5rem", borderRadius: "var(--orb-radius-in)", background: "var(--orb-risk-bg)", border: "1px solid var(--orb-risk-line)" }}>
                    <div style={{ flex: 1, minWidth: 0, fontSize: "var(--orb-meta)", lineHeight: 1.45, color: "var(--orb-text)" }}>
                        <strong style={{ color: "var(--orb-brass-bright)" }}>{OPERATION_LABELS[spy.mission.kind]}</strong>{" — "}<span data-no-translate>{spy.mission.instructions}</span>
                        <div style={{ color: "var(--orb-muted)" }}>Carried out during the next time skip.</div>
                    </div>
                    <button className="oh-tap-row" data-guide-control="intel-cancel" onClick={onCancel} style={spyBtn(false)}>Cancel order</button>
                </div>
            ) : (
                <>
                    <div style={{ display: "flex", gap: ".4rem", alignItems: "center", flexWrap: "wrap" }}>
                        <select aria-label="Operation" value={kind} onChange={(e) => onDraft({ kind: e.target.value, text })} style={selectStyle}>
                            {OPERATION_KINDS.map((option) => <option key={option} value={option}>{OPERATION_LABELS[option]}</option>)}
                        </select>
                        <input
                            value={text}
                            maxLength={OPERATION_INSTRUCTIONS_MAX}
                            onChange={(e) => onDraft({ kind, text: e.target.value })}
                            onKeyDown={(e) => { if (e.key === "Enter" && text.trim()) { e.preventDefault(); onOrder(); } }}
                            placeholder={OPERATION_PLACEHOLDERS[kind]}
                            style={{ ...inputStyle, flex: "1 1 10rem", width: "auto", minWidth: 0 }}
                        />
                        <button className="oh-tap-row" data-guide-control="intel-order" onClick={onOrder} disabled={!text.trim()} style={{ ...spyBtn(true), ...(text.trim() ? {} : { opacity: .45, cursor: "default" }) }}>Give the order</button>
                    </div>
                    <div style={{ display: "flex", gap: ".3rem", flexWrap: "wrap", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>
                        <span>Odds of success:</span><strong style={{ color: "var(--orb-muted)" }}>{successLabel(success)}</strong>
                        <span>·</span>
                        <span>Risk of capture:</span><strong style={{ color: "var(--orb-muted)" }}>{captureLabel(capture)}</strong>
                    </div>
                </>
            )}
        </div>
    );
};

const SpyView = ({ playerCountry, gameDate, countries, loadingCountries, panelOpen = true }) => {
    const world                       = useRuntimeState("world");
    const filedIntercepts             = useRuntimeState("intercepts", normalizeIntercepts);
    const unseen                      = useUnseenEventIds();
    const intercepts                  = useMemo(() => withoutUnseenIntercepts(filedIntercepts, unseen), [filedIntercepts, unseen]);
    const [openedAssessments, setOpenedAssessments] = useState({});
    const [open, setOpen]             = useState(null); // { target, exchange }
    const [choosing, setChoosing]     = useState(false);
    const landHolders = useLandHolders(choosing);
    const [error, setError]           = useState("");
    const [section, setSection]       = useState("overview");
    const [countryQuery, setCountryQuery] = useState("");
    const [selectedCountry, setSelectedCountry] = useState("");
    const [expandedReport, setExpandedReport] = useState("");
    // On a phone, Back closes the target picker before the panel under it
    // (runtime/backToClose.js). Only while the panel shows: a closed panel keeps
    // this view, and its picker, mounted off-screen.
    useBackToClose(panelOpen && choosing, () => setChoosing(false));
    // On a phone the panel is one narrow column: the intelligence grids drop
    // to fewer columns there, and the countries list sits over the dossier.
    const isMobile = useIsMobile();

    useEffect(() => { void refreshRuntimeState(["world", "intercepts"]); }, []);
    useEffect(() => { void ensureCountryAssessed(playerCountry, { reason: "intelligence workspace" }); }, [playerCountry]);

    useEffect(() => {
        let live = true;
        const openAssessments = async () => {
            const next = {};
            for (const [target, entry] of Object.entries(intercepts || {})) {
                let politicalAssessment = entry?.politicalAssessment || null;
                if (politicalAssessment && isSeal(world?.spySeal)) {
                    politicalAssessment = await openPoliticalAssessment(world.spySeal, entry.reportId, politicalAssessment);
                }
                next[target] = { ...entry, ...(politicalAssessment ? { politicalAssessment } : {}) };
            }
            if (live) setOpenedAssessments(next);
        };
        void openAssessments();
        return () => { live = false; };
    }, [intercepts, world?.spySeal]);

    const myIntel = intelligenceOf(world, playerCountry);
    const spies = activeSpies(world).filter((spy) => !spy.owner || spy.owner === playerCountry);
    const foreign = foreignSpies(world, playerCountry);
    const visibleForeign = foreign.filter((spy) => spy.status !== "active");
    const history = normalizeSpies(world?.spies).filter((spy) => (!spy.owner || spy.owner === playerCountry) && (spy.status === "exposed" || spy.status === "dead")).slice(-3);
    const caughtUnknown = normalizeSpies(world?.spies).filter((spy) => sameCountry(spy.target, playerCountry) && spy.status === "dead").slice(-3);
    const operationLog = normalizeSpies(world?.spies)
        .filter((spy) => !spy.owner || spy.owner === playerCountry)
        .flatMap((spy) => (spy.operations || []).map((record) => ({ ...record, target: spy.target, spyId: spy.id })))
        .sort((a, b) => (b.round - a.round) || String(b.date).localeCompare(String(a.date)))
        .slice(0, 8);
    const readableReports = useMemo(() => documentsReadableBy(withoutUnseenReports(world?.reports, unseen), playerCountry).slice(0, 36), [world?.reports, unseen, playerCountry]);
    const [storyDraft, setStoryDraft] = useState({});
    const [orderDraft, setOrderDraft] = useState({});
    const [savedFlash, setSavedFlash] = useState("");

    const countryByName = (name) => countries.find((country) => sameCountry(country.name, name)) || { name };
    const countryRows = useMemo(() => countries
        .filter((country) => !sameCountry(country.name, playerCountry))
        .sort((a, b) => String(a.name).localeCompare(String(b.name))), [countries, playerCountry]);

    useEffect(() => {
        if (selectedCountry && countryRows.some((country) => sameCountry(country.name, selectedCountry))) return;
        const preferred = spies[0]?.target || Object.keys(intercepts || {})[0] || countryRows[0]?.name || "";
        setSelectedCountry(preferred);
    }, [selectedCountry, countryRows, spies, intercepts]);

    // Refused while a turn runs: the turn writes back the world it read, and a
    // deployed, expelled or recalled agent would be undone when it landed. Every
    // caller shows the error.
    const commitSpies = async (next) => {
        assertNoTurnRunning();
        const fresh = await readWorldState({ force: true });
        const committed = { ...fresh, spies: next, spySeal: isSeal(fresh?.spySeal) ? fresh.spySeal : newSeal() };
        const ops = spyOperationOps(next, committed.projects, { date: gameDate, playerPolity: playerCountry });
        const toWrite = ops.length
            ? applyProjectOpsToWorld({ date: gameDate, ops, playerCountry, world: committed }).world
            : committed;
        await writeWorldState(toWrite);
    };

    const handleExpel = async (spy) => {
        setError("");
        try {
            await commitSpies(expelSpy(world, spy.id, { date: gameDate }));
            void ensureCountryAssessed(spy.owner, { reason: "foreign agent expelled" });
        } catch (err) { setError(err?.message || String(err)); }
    };
    const handleTurn = async (spy) => {
        setError("");
        try {
            await commitSpies(turnSpy(world, spy.id, { date: gameDate, coverStory: storyDraft[spy.id] || "" }));
            void ensureCountryAssessed(spy.owner, { reason: "foreign agent turned" });
        } catch (err) { setError(err?.message || String(err)); }
    };
    const handleStory = async (spy) => {
        setError("");
        try {
            await commitSpies(setCoverStory(world, spy.id, storyDraft[spy.id] ?? spy.coverStory));
            setSavedFlash(spy.id);
            setTimeout(() => setSavedFlash((current) => (current === spy.id ? "" : current)), 1800);
        } catch (err) { setError(err?.message || String(err)); }
    };
    const handleDeploy = async (selected) => {
        setChoosing(false); setError("");
        const target = selected?.[0]?.name;
        try {
            await commitSpies(deploySpy(world, target, { date: gameDate, playerPolity: playerCountry }));
            setSelectedCountry(target || "");
            setSection("countries");
            void ensureCountryAssessed(target, { reason: "agent deployed" });
        } catch (err) { setError(err?.message || String(err)); }
    };
    const handleRecall = async (spy) => {
        setError("");
        try {
            await commitSpies(recallSpy(world, spy.id));
        } catch (err) { setError(err?.message || String(err)); }
    };
    const handleFocus = async (spy, focus) => {
        setError("");
        try {
            await commitSpies(setSpyFocus(world, spy.id, focus));
        } catch (err) { setError(err?.message || String(err)); }
    };
    const handleOrder = async (spy) => {
        setError("");
        const draft = orderDraft[spy.id] || {};
        const kind = draft.kind || "sabotage";
        const instructions = String(draft.text || "").trim().slice(0, OPERATION_INSTRUCTIONS_MAX);
        try {
            await commitSpies(orderOperation(world, spy.id, { kind, instructions, date: gameDate }));
            setOrderDraft((current) => ({ ...current, [spy.id]: { kind, text: "" } }));
        } catch (err) { setError(err?.message || String(err)); }
    };
    const handleCancelOrder = async (spy) => {
        setError("");
        try {
            await commitSpies(cancelOperation(world, spy.id));
        } catch (err) { setError(err?.message || String(err)); }
    };

    if (open) {
        const clarity = signalClarity(myIntel, intelligenceOf(world, open.target));
        return <InterceptView target={open.target} exchange={open.exchange} clarity={clarity} seal={world?.spySeal} onBack={() => setOpen(null)} />;
    }

    const candidates = pickableCountries(countryRows, landHolders)
        .filter((country) => !spies.some((spy) => sameCountry(spy.target, country.name)));
    const storyOf = (spy) => (storyDraft[spy.id] !== undefined ? storyDraft[spy.id] : spy.coverStory);
    const inputStyle = { width: "100%", boxSizing: "border-box", padding: "0.45rem 0.6rem", borderRadius: "var(--orb-radius-in)", border: "1px solid var(--orb-line-soft)", background: "var(--orb-sunken)", color: "var(--orb-text)", fontSize: "var(--orb-small)", fontFamily: "var(--orb-body)" };
    const full = spies.length >= MAX_ACTIVE_SPIES;
    const assessedEntries = Object.entries(openedAssessments).filter(([, entry]) => entry?.politicalAssessment);

    const currentReportCount = assessedEntries.length + readableReports.length;
    const warnings = [
        ...visibleForeign.map((spy) => `${spy.owner} has a ${spy.status === "turned" ? "turned" : "detected"} agent inside ${playerCountry}.`),
        ...spies.filter((spy) => spy.suspected).map((spy) => `Source integrity concerns affect the network in ${spy.target}.`),
    ];

    const recentItems = [];
    for (const [target, entry] of assessedEntries) {
        recentItems.push({ kind: "assessment", target, title: `Political assessment: ${target}`, meta: entry.politicalAssessment?.gatheredAt || entry.gatheredAt || "", text: entry.politicalAssessment?.summary || "Political assessment updated." });
    }
    for (const [target, entry] of Object.entries(intercepts || {})) {
        for (const exchange of (entry?.exchanges || []).slice(-1)) {
            recentItems.push({ kind: "intercept", target, exchange, title: `${target} ↔ ${exchange.counterpart}`, meta: exchange.date || "", text: exchange.subject || "Intercepted diplomatic traffic" });
        }
    }
    readableReports.slice(0, 4).forEach((report) => recentItems.push({ kind: "document", report, title: report.title, meta: report.dateline || report.createdDate || "", text: report.from ? `Document from ${report.from}` : "Document on file" }));
    operationLog.slice(0, 3).forEach((record) => recentItems.push({ kind: "operation", title: `${OPERATION_LABELS[record.kind]} · ${record.target}`, meta: record.date || "", text: operationOutcomeText(record) }));
    recentItems.sort((a, b) => String(b.meta || "").localeCompare(String(a.meta || "")));

    const filteredCountries = countryRows.filter((country) => String(country.name || "").toLowerCase().includes(countryQuery.trim().toLowerCase()));
    const selectedCountryRecord = countryByName(selectedCountry || filteredCountries[0]?.name || "");
    const selectedSpy = spies.find((spy) => sameCountry(spy.target, selectedCountryRecord?.name));
    const selectedRawEntry = intercepts[selectedCountryRecord?.name] || Object.entries(intercepts).find(([target]) => sameCountry(target, selectedCountryRecord?.name))?.[1] || null;
    const selectedClarity = selectedSpy ? signalClarity(myIntel, intelligenceOf(world, selectedSpy.target)) : 0;
    const selectedKnowledge = selectedCountryRecord?.name ? buildPlayerPoliticalKnowledgeView(world, selectedCountryRecord.name, { viewerPolity: playerCountry, intercepts: openedAssessments }) : null;
    const selectedAssessment = selectedKnowledge?.intelligence || null;
    const selectedInstitutionPortfolio = selectedCountryRecord?.name
        ? institutionPortfolioForPolity(world, selectedCountryRecord.name, { viewerPolity: playerCountry })
        : [];
    const selectedNetworkLabel = networkQualityLabel(selectedClarity, Boolean(selectedSpy));
    const selectedPoliticalLabel = politicalKnowledgeLabel(selectedKnowledge);
    const selectedDiplomaticLabel = diplomaticKnowledgeLabel(selectedRawEntry, selectedClarity, Boolean(selectedSpy));
    const selectedSourceLabel = sourceQualityLabel(selectedAssessment?.confidence, selectedClarity, Boolean(selectedSpy));

    const panel = { minWidth: 0, borderTop: "1px solid var(--orb-line-soft)" };
    const subhead = { font: "600 var(--orb-small)/1.3 var(--orb-display)", letterSpacing: ".08em", textTransform: "uppercase", color: "var(--orb-brass-lit)" };
    const navItems = [["overview", "Overview"], ["countries", "Countries"], ["operations", "Operations"], ["reports", "Reports"]];

    const renderCounterintelCase = (spy) => (
        <div key={spy.id} style={{ ...panel, padding: ".65rem .7rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: ".55rem" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "var(--orb-small)", fontWeight: 700 }}><Icon name="person" /> {spy.owner}</div>
                    <div style={{ marginTop: ".12rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>
                        {spy.status === "discovered" ? "agent in custody — decide what to do" : `double agent since ${spy.turnedAt || "capture"} — ${spy.owner} still trusts them`}
                    </div>
                </div>
                {spy.status === "discovered" && <button className="oh-tap-row" data-guide-control="intel-expel" onClick={() => handleExpel(spy)} style={spyBtn(false)}>Expel</button>}
                {spy.status === "discovered" && <button className="oh-tap-row" data-guide-control="intel-turn" onClick={() => handleTurn(spy)} style={spyBtn(true)}>{storyOf(spy) ? "Turn & plant story" : "Turn"}</button>}
            </div>
            {spy.status !== "exposed" && (
                <div style={{ marginTop: ".5rem", display: "flex", gap: ".4rem", alignItems: "center" }}>
                    <input value={storyOf(spy)} onChange={(e) => setStoryDraft((draft) => ({ ...draft, [spy.id]: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter" && spy.status === "turned") { e.preventDefault(); handleStory(spy); } }} placeholder={spy.status === "discovered" ? "Cover story to feed them if turned (optional)" : `What your double agent tells ${spy.owner}`} style={inputStyle} />
                    {spy.status === "turned" && (() => {
                        const unchanged = storyOf(spy) === spy.coverStory;
                        const justSaved = savedFlash === spy.id;
                        return <button className="oh-tap-row" onClick={() => handleStory(spy)} disabled={unchanged && !justSaved} style={{ ...spyBtn(true), ...(unchanged && !justSaved ? { opacity: .45, cursor: "default" } : {}) }}>{justSaved ? "Saved ✓" : "Save"}</button>;
                    })()}
                </div>
            )}
        </div>
    );

    return (
        <>
        <Presence open={choosing}>
            <CountrySelectorModal countries={candidates} loading={loadingCountries} onStart={handleDeploy} onCancel={() => setChoosing(false)} single title="Deploy a Network" subtitle="Choose a country for a persistent HUMINT network" selectedLabel="Target" emptyLabel="No target chosen yet" confirmLabel={(n) => (n === 0 ? "Choose a target" : "Deploy the network")} />
        </Presence>
        <div data-intelligence-workspace="restored" style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
            <Tabs role="group" aria-label="Intelligence">
                {navItems.map(([key, label]) => (
                    <Tab role="button" key={key} selected={section === key} aria-pressed={section === key} data-guide-control={"intel-" + key} onClick={() => setSection(key)}>{label}</Tab>
                ))}
            </Tabs>

            {section === "overview" && (
                <div data-intelligence-section="overview" style={{ flex: 1, overflowY: "auto", scrollbarWidth: "thin", padding: ".8rem 1rem", display: "flex", flexDirection: "column", gap: ".75rem" }}>
                    <dl className="intel-facts">
                        <IntelligenceFact label="Service capability" value={intelligenceCapabilityLabel(myIntel)} />
                        <IntelligenceFact label="Active networks" value={spies.length} hint={`${MAX_ACTIVE_SPIES - spies.length} field slots available`} tone="green" />
                        <IntelligenceFact label="Current reports" value={currentReportCount} hint="Assessments and documents" />
                        <IntelligenceFact label="Counterintel alerts" value={visibleForeign.length} hint="Detected or turned foreign agents" tone={visibleForeign.length ? "amber" : "neutral"} />
                    </dl>
                    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "1fr 1fr", gap: ".65rem" }}>
                        <div style={{ ...panel, padding: ".7rem .8rem" }}>
                            <Label>Strategic warnings</Label>
                            <div style={{ marginTop: ".55rem", display: "flex", flexDirection: "column", gap: ".3rem" }}>
                                {warnings.length ? warnings.slice(0, 6).map((warning) => <div key={warning} style={{ fontSize: "var(--orb-meta)", lineHeight: 1.45, color: "var(--orb-muted)" }}>• {warning}</div>) : <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>No immediate intelligence warnings. This does not imply the absence of undiscovered activity.</div>}
                            </div>
                        </div>
                        <div style={{ ...panel, padding: ".7rem .8rem" }}>
                            <Label>Recent intelligence</Label>
                            <div style={{ marginTop: ".45rem", display: "flex", flexDirection: "column", gap: ".38rem" }}>
                                {recentItems.length ? recentItems.slice(0, 4).map((item, index) => (
                                    <button key={`${item.kind}-${item.title}-${index}`} className="oh-tap-row" onClick={() => { if (item.kind === "intercept") setOpen({ target: item.target, exchange: item.exchange }); else if (item.kind === "assessment") { setExpandedReport(`assessment-${item.target}`); setSection("reports"); } else if (item.kind === "operation") setSection("operations"); else { setExpandedReport(item.report?.id || ""); setSection("reports"); } }} style={{ padding: ".42rem .5rem", borderRadius: "var(--orb-radius-in)", border: "1px solid var(--orb-line-soft)", background: "var(--orb-raised)", color: "var(--orb-text)", cursor: "pointer", textAlign: "start", fontFamily: "var(--orb-body)" }}>
                                        <div style={{ display: "flex", gap: ".45rem", alignItems: "baseline" }}><strong style={{ fontSize: "var(--orb-meta)", flex: 1 }}>{item.title}</strong>{item.meta && <span style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>{item.meta}</span>}</div>
                                        <div style={{ marginTop: ".15rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.text}</div>
                                    </button>
                                )) : <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>No private reporting has been collected yet. Deploy a network to begin receiving intelligence.</div>}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {section === "countries" && (
                <div data-intelligence-section="countries" style={{ flex: 1, minHeight: 0, display: "grid", ...(isMobile ? { gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: "minmax(0, 14rem) minmax(0, 1fr)" } : { gridTemplateColumns: "minmax(16rem, .95fr) minmax(0, 1.9fr)" }), gap: ".65rem", padding: ".65rem" }}>
                    <div style={{ ...panel, minHeight: 0, padding: ".55rem", display: "flex", flexDirection: "column" }}>
                        <Field type="search" aria-label="Search countries" value={countryQuery} onChange={(e) => setCountryQuery(e.target.value)} placeholder="Search countries" style={{ marginBottom: ".45rem" }} />
                        <div style={{ flex: 1, overflowY: "auto", scrollbarWidth: "thin", display: "flex", flexDirection: "column", gap: ".25rem" }}>
                            {filteredCountries.map((country) => {
                                const active = sameCountry(country.name, selectedCountryRecord?.name);
                                const network = spies.some((spy) => sameCountry(spy.target, country.name));
                                return (
                                    <Row key={country.name} current={active} className="intel-country" onClick={() => setSelectedCountry(country.name)}>
                                        <span>{country.name}</span>
                                        {network && <span title="Active intelligence network"><WorkspaceTabIcon type="intelligence" size={16} /></span>}
                                    </Row>
                                );
                            })}
                        </div>
                    </div>
                    <div style={{ ...panel, minHeight: 0, padding: ".8rem", overflowY: "auto", scrollbarWidth: "thin" }}>
                        <IntelligenceCountryHeader country={selectedCountryRecord} subtitle={selectedSpy ? `Active network · since ${selectedSpy.deployedAt || "an earlier date"}` : "No active network · public sources only"} />
                        <dl className="intel-facts">
                            <IntelligenceFact label="Network" value={selectedNetworkLabel} tone="neutral" />
                            <IntelligenceFact label="Political" value={selectedPoliticalLabel} tone="neutral" />
                            <IntelligenceFact label="Diplomatic" value={selectedDiplomaticLabel} tone="neutral" />
                            <IntelligenceFact label="Source" value={selectedSourceLabel} tone={selectedSourceLabel === "Low" ? "amber" : selectedSourceLabel === "None" ? "neutral" : "green"} />
                        </dl>
                        {/* What it wants, remembers and is known to hide (runtime/courts.js). */}
                        {hasGovernmentMind(world, selectedCountryRecord?.name) && (
                            <div style={{ ...panel, padding: ".65rem .7rem", marginTop: ".65rem" }}>
                                <div style={subhead}>Its government</div>
                                <GovernmentMind world={world} country={selectedCountryRecord.name} />
                            </div>
                        )}
                        <div style={{ ...panel, padding: ".65rem .7rem", marginTop: ".65rem" }}>
                            <div style={subhead}>Public political picture</div>
                            <div style={{ marginTop: ".42rem" }}><PublicPoliticalPicture profile={selectedKnowledge?.public} /></div>
                        </div>
                        <div style={{ ...panel, padding: ".65rem .7rem", marginTop: ".55rem" }}>
                            <div style={subhead}>Institutional position</div>
                            <div style={{ marginTop: ".42rem", display: "flex", flexDirection: "column", gap: ".3rem" }}>
                                {selectedInstitutionPortfolio.length ? selectedInstitutionPortfolio.slice(0, 10).map(({ institution, member, history, cases }) => (
                                    <div key={institution.id} style={{ display: "flex", alignItems: "center", gap: ".45rem", padding: ".38rem .45rem", borderRadius: "var(--orb-radius-in)", background: "var(--oh-ui-overlay-card)", border: "1px solid var(--orb-line-soft)" }}>
                                        <span style={{ flex: 1, minWidth: 0, fontSize: "var(--orb-meta)", color: "var(--orb-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{institution.name}</span>
                                        <span style={{ fontSize: "var(--orb-meta)", color: member ? "var(--orb-muted)" : "var(--orb-muted)", textTransform: "capitalize" }}>{member ? (member.role || member.status || "member") : "former / historical"}</span>
                                        {cases?.length ? <span style={{ fontSize: "var(--orb-meta)", color: "var(--orb-brass-bright)" }}>{cases.length} pending</span> : null}
                                        {!member && history?.length ? <span style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>{history.at(-1)?.action || "history"}</span> : null}
                                    </div>
                                )) : <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>No current or publicly known institutional record.</div>}
                            </div>
                        </div>
                        <div style={{ ...panel, padding: ".65rem .7rem", marginTop: ".55rem" }}>
                            <div style={subhead}>Intelligence assessment</div>
                            <div style={{ marginTop: ".42rem" }}><IntelligenceAssessmentPanel assessment={selectedAssessment} /></div>
                        </div>
                    </div>
                </div>
            )}

            {section === "operations" && (
                <div data-intelligence-section="operations" style={{ flex: 1, overflowY: "auto", scrollbarWidth: "thin", padding: ".75rem .8rem", display: "flex", flexDirection: "column", gap: ".65rem" }}>
                    <div style={{ ...panel, padding: ".55rem .7rem", background: "var(--orb-raised)", borderColor: "var(--orb-line-soft)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <div><div style={{ fontSize: "var(--orb-small)", fontWeight: 700 }}>Field networks</div><div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>Persistent HUMINT networks also appear as covert Projects.</div></div>
                        <div style={{ fontSize: "var(--orb-small)", fontWeight: 700 }}>{spies.length}/{MAX_ACTIVE_SPIES}</div>
                    </div>
                    {spies.length === 0 ? <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)", padding: ".25rem" }}>No networks are currently in the field.</div> : spies.map((spy) => (
                        <div key={spy.id} style={{ ...panel, padding: ".55rem .7rem" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: ".5rem" }}>
                                <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: "var(--orb-small)", fontWeight: 700 }}>{spy.target}</div><div style={{ marginTop: ".12rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>since {spy.deployedAt || "an earlier date"} · network {networkQualityLabel(signalClarity(myIntel, intelligenceOf(world, spy.target)), true).toLowerCase()}{spy.suspected ? " · source integrity concern" : ""}</div></div>
                                <button className="oh-tap-row" onClick={() => { setSelectedCountry(spy.target); setSection("countries"); }} style={spyBtn(false)}>Dossier</button>
                                <button className="oh-tap-row" data-guide-control="intel-recall" onClick={() => handleRecall(spy)} style={spyBtn(false)}>Recall</button>
                            </div>
                            <NetworkOrders
                                spy={spy}
                                myIntel={myIntel}
                                targetIntel={intelligenceOf(world, spy.target)}
                                draft={orderDraft[spy.id]}
                                onDraft={(next) => setOrderDraft((current) => ({ ...current, [spy.id]: next }))}
                                onFocus={(focus) => handleFocus(spy, focus)}
                                onOrder={() => handleOrder(spy)}
                                onCancel={() => handleCancelOrder(spy)}
                                inputStyle={inputStyle}
                            />
                        </div>
                    ))}
                    {history.length > 0 && (
                        <div style={{ display: "flex", flexDirection: "column", gap: ".2rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)", fontStyle: "italic" }}>
                            {history.map((spy) => (
                                <div key={spy.id}>
                                    {spy.status === "dead"
                                        ? `Agent lost in ${spy.target}${spy.exposedAt ? ` on ${spy.exposedAt}` : ""}: caught, and died in custody without giving you away`
                                        : `Agent expelled by ${spy.target}${spy.exposedAt ? ` on ${spy.exposedAt}` : ""}`}
                                </div>
                            ))}
                        </div>
                    )}
                    <div style={{ ...subhead, marginTop: ".15rem" }}>Operations log</div>
                    {operationLog.length ? operationLog.map((record) => (
                        <div key={`${record.spyId}-${record.id}-${record.round}`} style={{ ...panel, padding: ".5rem .65rem" }}>
                            <div style={{ display: "flex", gap: ".5rem", alignItems: "baseline" }}>
                                <strong style={{ flex: 1, minWidth: 0, fontSize: "var(--orb-meta)" }}>{OPERATION_LABELS[record.kind]} · {record.target}</strong>
                                {record.date && <span style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>{record.date}</span>}
                            </div>
                            {record.instructions && <div data-no-translate style={{ marginTop: ".12rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>{record.instructions}</div>}
                            <div style={{ marginTop: ".18rem", fontSize: "var(--orb-meta)", color: operationTone(record) }}>{operationOutcomeText(record)}</div>
                            {record.result && <div data-no-translate style={{ marginTop: ".28rem", fontSize: "var(--orb-meta)", lineHeight: 1.5, color: "var(--orb-text)" }}>{record.result}</div>}
                        </div>
                    )) : <div style={{ ...panel, padding: ".7rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>No operations have been carried out yet. Give a network an order and it acts during the next time skip.</div>}
                    <div style={{ ...subhead, marginTop: ".15rem" }}>Counterintelligence cases</div>
                    {visibleForeign.length ? visibleForeign.map(renderCounterintelCase) : <div style={{ ...panel, padding: ".7rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>No detected foreign agents currently require action.</div>}
                    {caughtUnknown.map((spy) => (
                        <div key={spy.id} style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)", fontStyle: "italic" }}>
                            {`A foreign agent caught${spy.exposedAt ? ` on ${spy.exposedAt}` : ""} died under interrogation. Who sent them was never learned.`}
                        </div>
                    ))}
                    {error && <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-risk)" }}>{error}</div>}
                    <button className="oh-tap-row" onClick={() => setChoosing(true)} disabled={full} style={{ width: "100%", marginTop: ".1rem", padding: ".65rem", borderRadius: "var(--orb-radius-in)", border: "1px solid var(--orb-line)", background: "var(--orb-raised)", color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700, cursor: full ? "not-allowed" : "pointer", fontFamily: "var(--orb-body)", opacity: full ? .5 : 1 }}><Icon name="person" /> Deploy a network</button>
                </div>
            )}

            {section === "reports" && (
                <div data-intelligence-section="reports" style={{ flex: 1, overflowY: "auto", scrollbarWidth: "thin", padding: ".75rem .85rem", display: "flex", flexDirection: "column", gap: ".7rem" }}>
                    <div style={subhead}>Political assessments</div>
                    {/* (Opened where it lies, as a document is: it used to lead to the country instead of what was reported.) */}
                    {assessedEntries.length ? assessedEntries.map(([target, entry]) => {
                        const key = `assessment-${target}`;
                        const openAssessment = expandedReport === key;
                        return (
                            <div key={key} style={{ ...panel, color: "var(--orb-text)", fontFamily: "var(--orb-body)" }}>
                                <button type="button" className="oh-tap-row" aria-expanded={openAssessment} onClick={() => setExpandedReport(openAssessment ? "" : key)} style={{ background: "none", border: 0, color: "inherit", cursor: "pointer", display: "block", fontFamily: "inherit", padding: ".6rem .7rem", textAlign: "start", width: "100%" }}>
                                    <span style={{ display: "flex", gap: ".5rem", alignItems: "baseline" }}><strong style={{ flex: 1, fontSize: "var(--orb-small)" }}>{target}</strong><span style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>{entry.politicalAssessment?.gatheredAt || entry.gatheredAt || ""}</span></span>
                                    {!openAssessment && <span style={{ display: "block", marginTop: ".2rem", fontSize: "var(--orb-small)", color: "var(--orb-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{entry.politicalAssessment?.summary || "Political assessment on file"}</span>}
                                </button>
                                {openAssessment && (
                                    <div data-open-assessment="" style={{ borderTop: "1px solid var(--orb-line-soft)", padding: ".6rem .7rem .7rem" }}>
                                        <IntelligenceAssessmentPanel assessment={buildPlayerPoliticalKnowledgeView(world, target, { viewerPolity: playerCountry, intercepts: openedAssessments })?.intelligence || entry.politicalAssessment} />
                                        <button type="button" className="oh-tap-row" onClick={() => { setSelectedCountry(target); setSection("countries"); }} style={{ background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: "pointer", fontFamily: "inherit", fontSize: "var(--orb-small)", fontWeight: 700, marginTop: ".6rem", padding: ".4rem .7rem" }}>{`All we know of ${target}`}</button>
                                    </div>
                                )}
                            </div>
                        );
                    }) : <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>No private political assessments are currently on file.</div>}

                    <div style={{ ...subhead, marginTop: ".2rem" }}>Intercepted traffic</div>
                    {Object.values(intercepts).some((entry) => (entry?.exchanges || []).some((exchange) => !isDocumentExchange(exchange))) ? Object.entries(intercepts).flatMap(([target, entry]) => (entry.exchanges || []).filter((exchange) => !isDocumentExchange(exchange)).map((exchange) => (
                        <button key={`${target}-${exchange.id}`} className="oh-tap-row" onClick={() => { setOpen({ target, exchange }); void ensureCountryAssessed(target, { reason: "intercept read" }); }} style={{ ...panel, padding: ".58rem .7rem", display: "flex", alignItems: "center", gap: ".55rem", color: "var(--orb-text)", cursor: "pointer", textAlign: "start", fontFamily: "var(--orb-body)" }}>
                            <span aria-hidden="true" style={{ fontSize: "var(--orb-base)" }}><Icon name={isDocumentExchange(exchange) ? "news" : "social"} /></span>
                            <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: "block", fontSize: "var(--orb-small)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{target} ↔ {exchange.counterpart}</strong><span style={{ display: "block", marginTop: ".1rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{exchange.subject}{exchange.date ? ` · ${exchange.date}` : ""}</span></span>
                        </button>
                    ))) : <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>No intercepted diplomatic traffic is on file.</div>}

                    <div style={{ ...subhead, marginTop: ".2rem" }}>Documents on file</div>
                    {readableReports.length ? readableReports.map((report) => {
                        const openReport = expandedReport === report.id;
                        return (
                            <Report key={report.id} report={report} playerCountry={playerCountry} open={openReport}
                                onToggle={() => setExpandedReport(openReport ? "" : report.id)}>
                                <Markdown bare className="timeline-markdown">{report.body}</Markdown>
                            </Report>
                        );
                    }) : <div style={{ fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>No readable government documents are currently on file.</div>}
                </div>
            )}
        </div>
        </>
    );
};

const ChatPanel = ({ isOpen, onClose, requestedCountry, requestedDraft = "", onConsumeRequest, requestedChatId = "", onConsumeRequestedChat, isGenerating = false }) => {
    // "chats" is the diplomacy the player is party to; "spy" is everyone else's.
    const [view, setView] = useState("chats");
    const [institutionFocusRequest, setInstitutionFocusRequest] = useState(null);
    // The Spy tab exists only where espionage does (the scenario's Features tab,
    // or this game's own override); a view left on it shows the diplomacy list.
    const espionageOn = useActiveFeatures().espionage?.enabled !== false;
    const currentView = view === "spy" && !espionageOn ? "chats" : view;
    const [countries, setCountries]               = useState([]);
    const [loadingCountries, setLoadingCountries] = useState(true);
    const [playerCountry, setPlayerCountry]       = useState("your nation");
    const [gameDate, setGameDate]                 = useState("");
    const [chats, setChats]                       = useState([]);
    // The stored list could not be read: nothing is saved until it is, since
    // the list in hand is not the player's. And whether the last save failed,
    // with the list kept here for the Retry.
    const [chatsLoadFailed, setChatsLoadFailed]   = useState(false);
    const [chatsSaveFailed, setChatsSaveFailed]   = useState(false);
    const [chatsRetrying, setChatsRetrying]       = useState(false);
    const chatsLoadFailedRef = useRef(false);
    chatsLoadFailedRef.current = chatsLoadFailed;
    const chatsRef = useRef(chats);
    chatsRef.current = chats;
    const persistChats = (list) => {
        if (chatsLoadFailedRef.current) return;
        void saveAllChats(list).then((ok) => setChatsSaveFailed(!ok));
    };
    // The list could be read at last (a Retry, or the store's own read): the
    // chats begun meanwhile, kept in memory and unsaved, join it and are saved
    // with it, rather than being replaced by it and lost.
    const adoptRecoveredChats = (saved) => {
        const begun = chatsRef.current.filter((chat) => !saved.some((entry) => sameChatId(entry.id, chat.id)));
        const merged = [...begun, ...saved];
        setChats(merged);
        setChatsLoadFailed(false);
        chatsLoadFailedRef.current = false;
        if (begun.length) persistChats(merged);
    };
    const [activeChat, setActiveChat]             = useState(null);
    const [visibleCouncilChatId, setVisibleCouncilChatId] = useState("");
    const institutionAutomationInFlight = useRef(new Set());
    const [institutionAutomation, setInstitutionAutomation] = useState([]);
    const [showSelector, setShowSelector]         = useState(false);
    // On a phone, Back closes the country picker before the panel under it
    // (runtime/backToClose.js; WorkspaceHeader does the panel). Only while the panel
    // shows: closing the panel leaves the picker as it was, off-screen.
    useBackToClose(isOpen && showSelector, () => setShowSelector(false));
    // A letter the advisor drafted, waiting for the conversation it belongs to to
    // mount. Tied to a chat id so navigating to a DIFFERENT chat never inherits it.
    const [composerDraft, setComposerDraft]       = useState(null);
    const draftsRef = useRef(new Map());
    const [hasLoadedInitialData, setHasLoadedInitialData] = useState(false);
    // The threads as the player has been shown them (runtime/unseenEvents.js): a
    // thread an unseen event opened, or a letter one delivered, arrives when the
    // reveal reaches that event — and only then counts as unread. Only for
    // showing: every write below writes `chats`, the stored threads.
    const unseen = useUnseenEventIds();
    const shownChats = useMemo(() => withoutUnseenChats(chats, unseen), [chats, unseen]);
    const shownVersion = (chat) => (chat ? withoutUnseenChats([chat], unseen)[0] ?? chat : chat);
    const allOpenChats = shownChats.filter((chat) => chat.status !== "closed" && Array.isArray(chat.countries) && chat.countries.length > 0);
    // Formal institution councils have their own first-class workspace. Keep
    // them out of the ordinary Diplomacy list instead of flattening NATO/EU/etc.
    // into ad-hoc country chats, while retaining them in unread tracking.
    const openChats = allOpenChats.filter((chat) => !chat.institutionId || (chat.lifecycleInstitutionId && chat.lifecycleCaseIds?.length));

    // Which chats to flag as unread: seeded from the persisted baseline when the
    // panel OPENS, then only ever added to (arrivals) or cleared per-chat (an
    // actual read) — never wholesale, so a row stays bold until its message is
    // opened. displayOrder freezes at open for a different reason: a background
    // message landing for some OTHER chat must not visibly jump it up the list
    // mid-read. Reopening the panel is what re-sorts.
    const [unreadIds, setUnreadIds] = useState(() => new Set());
    const [displayOrder, setDisplayOrder] = useState([]);
    const snapshotTakenRef = useRef(false);

    // `chats` is only refreshed while the panel is OPEN, so between opens it goes
    // stale — and the toolbar badge polls storage directly, with force. Opening
    // used to snapshot (and write the seen baseline from) that stale list, so a
    // message that had already landed was invisible AND left the baseline behind
    // it: the badge kept saying 1, the list kept showing nothing, and only an
    // open that outlived the 5s poll below caught up. Nothing is decided until
    // the poll's first forced read has landed for this open.
    const [freshSinceOpen, setFreshSinceOpen] = useState(false);

    useEffect(() => {
        if (!isOpen) { snapshotTakenRef.current = false; setFreshSinceOpen(false); return; }
        if (snapshotTakenRef.current || !hasLoadedInitialData || !freshSinceOpen) return;
        snapshotTakenRef.current = true;
        const seen = readSeen();
        if (seen === null) {
            // First look ever: seed the baseline rather than declare every chat
            // that already existed unread. The same seed the toolbar badge does —
            // whichever gets there first wins, and it only ever happens once.
            writeSeen(seenTotals(allOpenChats));
            setUnreadIds(new Set());
        } else {
            setUnreadIds(new Set(allOpenChats.filter((chat) => isChatUnread(chat, seen)).map((chat) => String(chat.id))));
        }
        setDisplayOrder(sortChatsByRecency(openChats).map((chat) => String(chat.id)));
        // Deliberately NOT writing the baseline here. Opening the panel is not
        // reading your mail: seeing a row in a list is not seeing the message.
        // The baseline only advances when a chat is actually opened
        // (setChatReadState, below) or "Mark all read" is clicked, so the badge
        // survives a look at the list and clears only for what was really read.
    }, [isOpen, hasLoadedInitialData, freshSinceOpen, allOpenChats]);

    // A chat that arrives (or gains a message) while the panel sits open still
    // has to show as new — storage is the authority now that the baseline is no
    // longer wiped on open. Union-only, so it never un-flags a row mid-read, and
    // it skips the chat currently on screen, which the effect below marks read.
    useEffect(() => {
        if (!isOpen || !snapshotTakenRef.current) return;
        const seen = readSeen();
        if (!seen) return;
        const activeId = activeChat ? String(activeChat.id) : null;
        const arrived = allOpenChats
            .filter((chat) => String(chat.id) !== activeId && isChatUnread(chat, seen))
            .map((chat) => String(chat.id));
        if (arrived.length === 0) return;
        setUnreadIds((prev) => (arrived.every((id) => prev.has(id)) ? prev : new Set([...prev, ...arrived])));
    }, [isOpen, allOpenChats, activeChat]);

    // Follows the frozen displayOrder — each id's LIVE chat object, so unread
    // status and preview text still update in place — with anything that
    // arrived after the snapshot (an idle-diplomacy note while the panel sat
    // open) prepended rather than silently missing from the list.
    const orderedIds = new Set(displayOrder);
    const orderedChats = [
        ...openChats.filter((chat) => !orderedIds.has(String(chat.id))),
        ...displayOrder.map((id) => openChats.find((chat) => String(chat.id) === id)).filter(Boolean),
    ];

    // Unread filter — resets to off on every fresh open so it never silently
    // hides chats the player forgot they'd filtered down to last time.
    const [showUnreadOnly, setShowUnreadOnly] = useState(false);
    useEffect(() => {
        if (!isOpen) setShowUnreadOnly(false);
    }, [isOpen]);
    const visibleChats = showUnreadOnly
        ? orderedChats.filter((chat) => unreadIds.has(String(chat.id)))
        : orderedChats;
    const groupedChats = groupChatsByDate(visibleChats);

    // Single writer for a chat's read state: updates BOTH the persisted baseline
    // (localStorage, read back on the next panel/toolbar check) and the in-memory
    // `unreadIds` the list is actually rendered from. Writing only the baseline —
    // the old behaviour — left the list row still bold/"new" after being read,
    // because `unreadIds` is a snapshot that nothing else ever mutated; the row
    // only cleared once the panel was closed and reopened, which read as "read
    // doesn't always stick."
    const setChatReadState = (chat, read) => {
        const id = String(chat.id);
        const seen = { ...(readSeen() || {}) };
        if (read) seen[id] = chatMessageCount(chat);
        else delete seen[id]; // absent == unread, same convention isChatUnread already uses
        writeSeen(seen);
        setUnreadIds((prev) => {
            const has = prev.has(id);
            if (has === !read) return prev;
            const next = new Set(prev);
            if (read) next.delete(id); else next.add(id);
            return next;
        });
    };

    // One write instead of N: mostly here as a direct escape hatch if the unread
    // baseline is ever wrong for reasons outside the player's control (a fresh
    // profile/origin with no prior "seen" baseline, a save carried over from
    // somewhere else) — a single click clears it rather than opening every
    // wrongly-flagged chat by hand.
    const markAllRead = () => {
        const seen = { ...(readSeen() || {}) };
        for (const chat of openChats) seen[String(chat.id)] = chatMessageCount(chat);
        writeSeen(seen);
        setUnreadIds(new Set());
    };

    // The id of a chat the player has DELIBERATELY marked unread while reading it
    // — "leave this for later". The auto-mark-read effect below has to stand aside
    // for that, or the gesture is undone by the next message to arrive, which for
    // an open conversation is usually seconds later. Scoped to the chat: leaving
    // it and coming back is a fresh read.
    const [heldUnreadId, setHeldUnreadId] = useState(null);

    // Opening a chat marks it read immediately (list row clears right away, not
    // just in storage). The effect below keeps it marked read for as long as it
    // stays the active chat, so messages that arrive WHILE the player is looking
    // at it (an incoming reply, a background poll merge) don't get left stranded
    // above the last-seen baseline and resurface as unread on the next visit.
    // The list row is the thread as shown; the conversation gets the stored one,
    // which is what it writes back.
    const openChatFromList = (chat) => {
        setActiveChat(chats.find((entry) => sameChatId(entry.id, chat.id)) ?? chat);
        setHeldUnreadId(null);
        setChatReadState(chat, true);
    };

    // The envelope in the conversation header. Marking the open chat unread has to
    // survive the effect below, so it is remembered here as well as written.
    const toggleActiveChatRead = (chat) => {
        const wasUnread = unreadIds.has(String(chat.id));
        setHeldUnreadId(wasUnread ? null : String(chat.id));
        setChatReadState(shownVersion(chat), wasUnread);
    };

    // Read as far as it is shown: a letter still waiting on the reveal is not
    // read yet, and marks the thread new when it arrives.
    const shownActiveCount = shownVersion(activeChat)?.messages?.length ?? 0;
    useEffect(() => {
        if (!activeChat) return;
        if (heldUnreadId === String(activeChat.id)) return;
        setChatReadState(shownVersion(activeChat), true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeChat?.id, shownActiveCount, heldUnreadId]);

    // Leaving a chat ends the hold — the next visit is an ordinary read.
    useEffect(() => {
        if (!activeChat && heldUnreadId) setHeldUnreadId(null);
    }, [activeChat, heldUnreadId]);

    useEffect(() => {
        if (!isOpen || hasLoadedInitialData) return;

        let cancelled = false;
        Promise.all([loadCountryNames(), loadAllChats({ force: true })])
        .then(([countryList, savedChats]) => {
            if (cancelled) return;
            setCountries(countryList);
            setLoadingCountries(false);
            if (savedChats === null) setChatsLoadFailed(true);
            else if (savedChats.length > 0) setChats(savedChats);
            setHasLoadedInitialData(true);
        })
        .catch(() => {
            if (!cancelled) {
                setLoadingCountries(false);
                setHasLoadedInitialData(true);
            }
        });

        return () => { cancelled = true; };
    }, [hasLoadedInitialData, isOpen]);

    // The whole world, so no selector: a selector's output is deep-compared on
    // every world write, and for the whole document that is a full walk.
    const worldDocument = useRuntimeState("world");
    const worldSnapshot = useMemo(() => worldDocument || {}, [worldDocument]);
    const identity = useRuntimeState("game", selectGameIdentity);
    // Who is the player's Overlord or Puppet, for the list's markers and a
    // thread's demands: from the world this panel already holds, so it moves
    // when the world is written.
    const puppetMarkers = useMemo(
        () => puppetMarkersFor(worldSnapshot, identity.country),
        [worldSnapshot, identity.country],
    );
    useEffect(() => {
        if (!isOpen) return;
        if (identity.country) setPlayerCountry(identity.country);
        if (identity.gameDate) setGameDate(identity.gameDate);
    }, [isOpen, identity]);

    // Chats created OUTSIDE this panel — a jump's diplomatic invitations, the
    // idle outreach drip — used to be invisible until a full page reload (the
    // list loaded exactly once). The store publishes the stored list while the
    // panel is open and additions are merged in; the active conversation object
    // is left alone so an in-flight exchange is never clobbered mid-reply.
    useEffect(() => {
        if (!isOpen || !hasLoadedInitialData) return;

        let cancelled = false;
        const sync = (saved) => {
            if (cancelled) return;
            if (!Array.isArray(saved)) { setFreshSinceOpen(true); return; }
            // A list the store read (or was written) is the player's: saving
            // is safe again, and what was begun while it could not be read
            // joins it.
            if (chatsLoadFailedRef.current) {
                adoptRecoveredChats(saved);
                setFreshSinceOpen(true);
                return;
            }
            setChats((prev) => {
                const signature = (list) => list.map((c) => `${c.id}:${c.status}:${c.messages?.length ?? 0}`).join("|");
                if (signature(saved) === signature(prev)) return prev;
                setActiveChat((ac) => {
                    if (!ac) return ac;
                    const updated = saved.find((c) => sameChatId(c.id, ac.id));
                    // Only adopt storage's copy when it has MORE messages (an
                    // outreach note landed); otherwise the in-panel state wins.
                    return updated && (updated.messages?.length ?? 0) > (ac.messages?.length ?? 0) ? updated : ac;
                });
                return saved;
            });
            // Batched with the setChats above, so the snapshot effect first runs
            // against the list this read produced, never the one it replaced.
            setFreshSinceOpen(true);
        };

        const unsubscribe = subscribeRuntime("chat", sync);
        // Opening the panel is when the list has to be current, and a failed
        // read must not wedge it on "waiting for fresh data".
        refreshRuntimeState(["chat"]).finally(() => { if (!cancelled) setFreshSinceOpen(true); });
        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, [isOpen, hasLoadedInitialData]);

    const landHolders = useLandHolders(showSelector);
    const availableCountries = useMemo(
        () => pickableCountries(countries, landHolders).filter(country => !countryMatchesIdentity(country, playerCountry)),
                                       [countries, landHolders, playerCountry]
    );

    // Retry for a list that could not be read: once it is, the chats begun
    // meanwhile (kept in memory, unsaved) join it and are saved with it.
    const retryChatsLoad = async () => {
        setChatsRetrying(true);
        try {
            const saved = await loadAllChats({ force: true });
            if (saved === null) return;
            adoptRecoveredChats(saved);
        } finally {
            setChatsRetrying(false);
        }
    };

    // Retry for a save that failed: the list as it stands now, which holds
    // everything the failed one did.
    const retryChatsSave = async () => {
        setChatsRetrying(true);
        try {
            setChatsSaveFailed(!(await saveAllChats(chatsRef.current)));
        } finally {
            setChatsRetrying(false);
        }
    };

    const handleMessagesUpdate = (chatId, newMessages) => {
        if (newMessages?.at(-1)?.role === "user") recordRecentDiplomaticOutgoing(chatId);
        setChats(prev => {
            const updated = prev.map(c => sameChatId(c.id, chatId) ? { ...c, messages: newMessages } : c);
            persistChats(updated);
            setActiveChat(ac => sameChatId(ac?.id, chatId) ? { ...ac, messages: newMessages } : ac);
            return updated;
        });
    };

    // What the one-request turn changed beyond the messages: the event log
    // itself (the truth of the thread), the roster after a join or a departure,
    // the title, the polls, and each speaker's cross-chat cursors. The cursors
    // live in world state, so they are written there rather than on the chat.
    const handleThreadUpdate = (chatId, { events, countries, title, polls, demands, cursors, committed = false }) => {
        setChats((prev) => {
            const updated = prev.map((c) => (sameChatId(c.id, chatId)
                ? { ...c, events, countries: countries ?? c.countries, title: title || c.title, polls: polls ?? c.polls, demands: demands ?? c.demands }
                : c));
            // Institutional one-request turns are already committed atomically
            // with their legal governance/world/event changes in gameplay.js.
            if (!committed) persistChats(updated);
            setActiveChat((ac) => (sameChatId(ac?.id, chatId) ? updated.find((c) => sameChatId(c.id, chatId)) ?? ac : ac));
            return updated;
        });
        if (!committed && cursors && Object.keys(cursors).length) void saveChatKnowledgeCursors(cursors);
        if (committed) void refreshRuntimeState(["world", "chat", "events"]);
    };

    const adoptInstitutionalResult = (result) => {
        if (Array.isArray(result?.chats)) {
            setChats(result.chats);
        } else if (result?.channel) {
            // Background Council automation does not run through ConversationView,
            // so there is no local thread-update callback to publish the committed
            // channel immediately. Merge the authoritative channel returned by
            // native governance instead of waiting on an asynchronous runtime reread.
            // Otherwise a successful debate can finish, clear its "considering" banner,
            // and still leave the embedded Council showing its pre-request transcript.
            const committedChannel = result.channel;
            setChats((prev) => {
                const channelId = String(committedChannel?.id || "");
                if (!channelId) return prev;
                const index = prev.findIndex((chat) => String(chat?.id || "") === channelId);
                if (index < 0) return [committedChannel, ...prev];
                const next = [...prev];
                next[index] = committedChannel;
                return next;
            });
        }
        if (result?.channel) {
            setHeldUnreadId(null);
            setChatReadState(shownVersion(result.channel), true);
        }
        if (result?.createdChat) {
            setHeldUnreadId(null);
            setChatReadState(shownVersion(result.createdChat), true);
            setView("chats");
            setActiveChat(result.createdChat);
        }
        void refreshRuntimeState(["world", "chat", "events"]);
    };

    const runInstitutionCouncilTurn = async ({
        institutionId = "", proposalId = "", kind = "debate", playerComment = "", delayMs = 0, source = "player",
    } = {}) => {
        const id = String(institutionId || "").trim();
        const proposal = String(proposalId || "").trim();
        const mode = kind === "vote" ? "vote" : kind === "amendment" ? "amendment" : "debate";
        if (!id || !proposal) return null;
        const key = `${id}:${proposal}:${mode}`;
        if (institutionAutomationInFlight.current.has(key)) return null;
        institutionAutomationInFlight.current.add(key);
        // Capture the campaign identity BEFORE any presentation delay. If the
        // player switches saves while an automatic Council round is waiting,
        // every native write below must fail closed against the old game rather
        // than discovering the new game id after the delay and writing into it.
        const expectedGameId = String(getLibraryState()?.activeGameId || "");
        try {
            if (Number(delayMs) > 0) {
                await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, Number(delayMs) || 0)));
            }
            setInstitutionAutomation((current) => [
                ...current.filter((entry) => entry.key !== key),
                { key, institutionId: id, proposalId: proposal, kind: mode },
            ]);
            // Publish the native Council channel immediately. The model may take
            // several seconds to reason, but the institution workspace should
            // already show that formal business is actively being considered.
            // A comment from the player is committed in the same write, since
            // saying it materializes the channel too; without one, a Council
            // that already stands costs no write at all.
            const comment = String(playerComment || "").trim();
            const materialized = comment
                ? await commitInstitutionalPlayerMessage({
                    institutionId: id,
                    playerCountry,
                    text: comment,
                    date: gameDate,
                    expectedGameId,
                })
                : await ensureInstitutionalChannel({
                    institutionId: id,
                    playerCountry,
                    date: gameDate,
                    expectedGameId,
                });
            adoptInstitutionalResult(materialized);
            const result = await runChatActionBatch({
                agentKind: "diplomacy",
                chat: materialized.channel,
                playerMessage: mode === "amendment" ? comment : "",
                playerCountry,
                time: gameDate,
                institutionDebateRequested: mode === "debate",
                institutionProposalId: proposal,
                formalBusinessRequested: mode === "vote",
                formalBusinessInteractive: mode === "vote",
                useCanonicalState: true,
                expectedGameId,
            });
            adoptInstitutionalResult({ ...result, channel: result?.channel || materialized.channel });
            logDebugEvent("diplomacy", `Institution ${mode} round completed for ${id}/${proposal}.`, { source }, { verbose: true });
            return result;
        } catch (error) {
            logDebugEvent("diplomacy", `Institution ${mode} round failed for ${id}/${proposal}.`, error, { problem: true });
            throw error;
        } finally {
            institutionAutomationInFlight.current.delete(key);
            setInstitutionAutomation((current) => current.filter((entry) => entry.key !== key));
        }
    };

    const navigateInstitution = (institutionId, section = "overview") => {
        const id = String(institutionId || "").trim();
        setActiveChat(null);
        setView("institutions");
        if (id) setInstitutionFocusRequest({ institutionId: id, section, nonce: Date.now() });
    };

    const openInstitutionCouncil = (channel, result) => {
        if (result) adoptInstitutionalResult(result);
        const resolvedChannel = result?.channel || channel || null;
        if (resolvedChannel) {
            setHeldUnreadId(null);
            setChatReadState(shownVersion(resolvedChannel), true);
        }
        const institutionId = resolvedChannel?.institutionId;
        setActiveChat(null);
        setView("institutions");
        if (institutionId) setInstitutionFocusRequest({ institutionId: String(institutionId), section: "council", nonce: Date.now() });
    };

    const openInstitutionLifecycleChat = (channel) => {
        if (!channel) return;
        setHeldUnreadId(null);
        setChatReadState(shownVersion(channel), true);
        setView("chats");
        setActiveChat(channel);
    };

    const handleStartChat = (selected) => {
        const newChat = { id: newChatId(), countries: selected, messages: [], status: "open" };
        setChats(prev => { const u = [newChat, ...prev]; persistChats(u); return u; });
        setShowSelector(false);
        setActiveChat(newChat);
    };

    // Deleting hides the thread from the player; it does NOT erase it. gameplay.js
    // feeds closed chats back to the model as concluded-negotiation history, so
    // dropping the record outright would make the AI act as though the talks never
    // happened. Closing also means the next approach from that country opens a
    // FRESH chat instead of reviving this one — closed chats are excluded from the
    // "already talking to them" lookup.
    //
    // This is what the old Archive button did, so there is no separate archive
    // control any more: two buttons that both close a chat only invited the
    // question of which one really deleted it.
    const handleDeleteChat = (id) => {
        draftsRef.current.delete(String(id));
        setChats(prev => {
            const updated = prev.map(chat => sameChatId(chat.id, id) ? { ...chat, status: "closed" } : chat);
            persistChats(updated);
            return updated;
        });
        if (sameChatId(activeChat?.id, id)) setActiveChat(null);
    };

    // Lifecycle invitation/application threads are purpose-built negotiations,
    // not permanent diplomatic channels. Once every linked case is genuinely
    // terminal, leaving the thread closes it automatically so Contacts does not
    // fill up with one-purpose accession conversations. Pending-approval cases
    // stay open because the institution still has formal business to resolve.
    const leaveActiveChat = () => {
        if (!activeChat) return;
        const lifecycleState = activeChat.lifecycleInstitutionId && activeChat.lifecycleCaseIds?.length
            ? institutionLifecycleConversationState(worldSnapshot, {
                institutionId: activeChat.lifecycleInstitutionId,
                caseIds: activeChat.lifecycleCaseIds,
            })
            : null;
        const lifecycleTerminal = Boolean(
            lifecycleState?.cases?.length
            && lifecycleState.resolvedCases?.length === lifecycleState.cases.length
            && lifecycleState.awaitingApprovalCases?.length === 0,
        );
        const institutionId = activeChat.institutionId;
        if (lifecycleTerminal) handleDeleteChat(activeChat.id);
        else setActiveChat(null);
        if (institutionId) navigateInstitution(institutionId, "overview");
        else setView("chats");
    };

    // Open (or reuse) a 1-on-1 chat with a country requested from the region popup
    // or from the advisor, optionally seeding the composer with a drafted letter.
    const consumePending = (request, draftText = "") => {
        setShowSelector(false);
        const targetType = String(request?.targetType || "private").trim().toLowerCase();

        if (targetType === "institution-council" || targetType === "institution-lifecycle") {
            const institutionId = String(request?.institutionId || "").trim().toLowerCase();
            const caseId = String(request?.caseId || "").trim();
            const threadId = String(request?.threadId || "").trim();
            const exact = chats.find((chat) => {
                if (threadId && String(chat?.id || "") === threadId) return true;
                if (targetType === "institution-council") {
                    return String(chat?.institutionId || "").trim().toLowerCase() === institutionId
                        && !(chat?.lifecycleInstitutionId && Array.isArray(chat?.lifecycleCaseIds) && chat.lifecycleCaseIds.length);
                }
                return String(chat?.lifecycleInstitutionId || "").trim().toLowerCase() === institutionId
                    && Array.isArray(chat?.lifecycleCaseIds)
                    && chat.lifecycleCaseIds.some((id) => String(id || "").trim() === caseId);
            });
            if (exact) {
                setHeldUnreadId(null);
                setChatReadState(shownVersion(exact), true);
                if (draftText) setComposerDraft({ chatId: exact.id, text: draftText });
                if (targetType === "institution-council") {
                    setActiveChat(null);
                    setView("institutions");
                    setInstitutionFocusRequest({ institutionId: exact.institutionId, section: "council", nonce: Date.now() });
                } else {
                    setView("chats");
                    setActiveChat(exact);
                }
                return;
            }
            // Never fall through to "whatever chat has the same country". An
            // explicit institution target that cannot be resolved stays explicit.
            if (institutionId) {
                setActiveChat(null);
                setView("institutions");
                setInstitutionFocusRequest({ institutionId: request.institutionId, section: targetType === "institution-council" ? "council" : "members", nonce: Date.now() });
            }
            logDebugEvent("diplomacy", `Advisor draft target could not resolve an exact ${targetType} thread.`, {
                institutionId: request?.institutionId || "",
                caseId: request?.caseId || "",
                threadId,
            }, { problem: true });
            return;
        }

        const country = { name: String(request?.name || request?.country || "").trim(), code: request?.code || "" };
        if (!country.name) return;
        // The advisor knows a polity by name only; the flag and the nation colour
        // both key off the code, so fill it in from the loaded roster rather than
        // opening a chat wearing the fallback white flag.
        const code = country.code
            || countries.find(c => (c?.name || "").toLowerCase() === country.name.toLowerCase())?.code
            || "";
        setChats(prev => {
            const existing = prev.find(
                c => c.status !== "closed"
                    && !c.institutionId
                    && !c.lifecycleInstitutionId
                    && Array.isArray(c.countries)
                    && c.countries.length === 1
                    && (c.countries[0]?.name || "").toLowerCase() === country.name.toLowerCase(),
            );
            if (existing) {
                setView("chats");
                setActiveChat(existing);
                if (draftText) setComposerDraft({ chatId: existing.id, text: draftText });
                return prev;
            }
            const newChat = { id: newChatId(), countries: [{ name: country.name, code }], messages: [], status: "open" };
            const u = [newChat, ...prev];
            persistChats(u);
            setView("chats");
            setActiveChat(newChat);
            if (draftText) setComposerDraft({ chatId: newChat.id, text: draftText });
            return u;
        });
    };

    // Waits for the initial load. A request that arrives while the panel is
    // mounting — which is the NORMAL case, since asking for a chat is what opens
    // the panel in the first place — would otherwise run against an empty `chats`
    // array: it would miss the existing conversation with that country, open a
    // duplicate, and then saveAllChats would persist that one chat as the whole
    // list, taking every other conversation with it. hasLoadedInitialData is set
    // on both the success and failure paths above, so this cannot strand a
    // request forever.
    useEffect(() => {
        if (!isOpen || !requestedCountry || !hasLoadedInitialData) return;
        consumePending(requestedCountry, requestedDraft);
        onConsumeRequest?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, requestedCountry, hasLoadedInitialData]);

    // Notification and toast clicks target an existing thread directly. They
    // never synthesize a new chat just to navigate to diplomacy that exists.
    useEffect(() => {
        if (!isOpen || !requestedChatId || !hasLoadedInitialData) return;
        const target = openChats.find((chat) => String(chat.id) === String(requestedChatId));
        if (target) openChatFromList(target);
        onConsumeRequestedChat?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, requestedChatId, hasLoadedInitialData, chats]);

    // Only the conversation on screen is exposed to the toolbar's incoming-message
    // watcher: a reply landing in this exact thread is being read, never toasted.
    const institutionUnreadCount = allOpenChats.filter((chat) => chat.institutionId && unreadIds.has(String(chat.id))).length;
    const chatUnreadCount = openChats.filter((chat) => unreadIds.has(String(chat.id))).length;

    const activeChatIdForWatcher = activeChat && !activeChat.institutionId
        ? String(activeChat.id)
        : visibleCouncilChatId;
    // The thread on screen is also the one a time skip never puts away among the
    // older conversations (runtime/openConversation.js, AI/chatArchive.js).
    const openConversationId = activeChat && !activeChat.institutionId ? String(activeChat.id) : "";
    useEffect(() => {
        if (isOpen && openConversationId) setOpenConversation(openConversationId);
    }, [isOpen, openConversationId]);
    useEffect(() => {
        activeDiplomaticChatId = isOpen ? activeChatIdForWatcher : "";
        return () => {
            if (activeDiplomaticChatId === activeChatIdForWatcher) activeDiplomaticChatId = "";
        };
    }, [isOpen, activeChatIdForWatcher]);
    const inThread = activeChat && (!activeChat.institutionId || (activeChat.lifecycleInstitutionId && activeChat.lifecycleCaseIds?.length))
        && Array.isArray(activeChat.countries) && activeChat.countries.length > 0;
    const sections = [
        ["chats", "contacts", "Contacts", chatUnreadCount],
        ["institutions", "institutions", "Institutions", institutionUnreadCount],
        ...(espionageOn ? [["spy", "intelligence", "Intelligence", 0]] : []),
    ];
    const tools = !inThread && (
        <Tabs role="group" aria-label="Diplomacy">
            {sections.map(([key, iconType, label, count]) => (
                <Tab role="button" key={key} selected={currentView === key} aria-pressed={currentView === key} data-guide-control={"talk-" + key} onClick={() => setView(key)}>
                    <span className="talk-tab-icon" aria-hidden="true"><WorkspaceTabIcon type={iconType} size={15} /></span>
                    <span>{label}</span>
                    {count > 0 && <span>{count}</span>}
                </Tab>
            ))}
        </Tabs>
    );

    return (
        <WorkspaceHeader title="Diplomacy" closeLabel="Close diplomacy panel" onClose={onClose} isOpen={isOpen} tools={tools}
            onBack={inThread ? leaveActiveChat : null}>
            <MarkdownStyleInjector />
            <div className="talk-workspace">
            {chatsLoadFailed ? (
                <StorageProblemNotice title="Could not load your conversations." detail="Nothing new is saved until they load." onRetry={retryChatsLoad} retrying={chatsRetrying} retryIcon={<RetryIcon />} />
            ) : chatsSaveFailed ? (
                <StorageProblemNotice title="Your latest messages were not saved." detail="They are kept here until a save works." onRetry={retryChatsSave} retrying={chatsRetrying} retryIcon={<RetryIcon />} />
            ) : null}
            <Presence open={showSelector && isOpen}><CountrySelectorModal countries={availableCountries} loading={loadingCountries} onStart={handleStartChat} onCancel={() => setShowSelector(false)} /></Presence>
                {!inThread && currentView === "spy" ? (
                    <SpyView playerCountry={playerCountry} gameDate={gameDate} countries={countries} loadingCountries={loadingCountries} panelOpen={isOpen} />
                 ) : !inThread && currentView === "institutions" ? (
                    <InstitutionsWorkspace
                        panelOpen={isOpen}
                        world={worldSnapshot}
                        playerCountry={playerCountry}
                        gameDate={gameDate}
                        startDate={identity?.startDate || ""}
                        chats={chats}
                        unreadIds={unreadIds}
                        onAdoptResult={adoptInstitutionalResult}
                        onOpenCouncil={openInstitutionCouncil}
                        onOpenLifecycleChat={openInstitutionLifecycleChat}
                        onRequestCouncilTurn={runInstitutionCouncilTurn}
                        councilAutomation={institutionAutomation}
                        onCouncilVisibleChange={setVisibleCouncilChatId}
                        renderCouncil={(channel) => (
                            <ConversationView
                                key={String(channel.id)}
                                chat={channel}
                                puppetMarkers={puppetMarkers}
                                playerCountry={playerCountry}
                                gameDate={gameDate}
                                world={worldSnapshot}
                                onMessagesUpdate={handleMessagesUpdate}
                                onThreadUpdate={handleThreadUpdate}
                                unread={unreadIds.has(String(channel.id))}
                                onToggleRead={() => toggleActiveChatRead(channel)}
                                draft={sameChatId(composerDraft?.chatId, channel.id) ? composerDraft.text : ""}
                                onDraftApplied={() => setComposerDraft(null)}
                                onInstitutionNavigate={(section) => navigateInstitution(channel.institutionId, section)}
                                onLifecycleResult={adoptInstitutionalResult}
                                onInstitutionBusinessOpened={runInstitutionCouncilTurn}
                                embeddedInstitution
                            />
                        )}
                        focusRequest={institutionFocusRequest}
                    />
                ) : (
                    <div className="talk-split" data-picked={Boolean(inThread)}>
                        <nav className="talk-contacts" aria-label="Contacts">
                            <div className="talk-actions">
                                <span data-guide-control="talk-new"><Button onClick={() => setShowSelector(true)}><PlusIcon />Start New Chat</Button></span>
                                {openChats.length > 0 && (
                                    <FilterPill on={showUnreadOnly} onToggle={() => setShowUnreadOnly(v => !v)}>
                                        Unread{unreadIds.size > 0 ? ` (${unreadIds.size})` : ""}
                                    </FilterPill>
                                )}
                                {unreadIds.size > 0 && <Button quiet data-guide-control="talk-all-read" onClick={markAllRead}>Mark all read</Button>}
                            </div>
                            <Scroll>
                                {isGenerating && <GeneratingBanner />}
                                {openChats.length === 0 ? (
                                    <p>No diplomatic conversations yet.</p>
                                ) : visibleChats.length === 0 ? (
                                    <p>No unread chats — you're all caught up.</p>
                                ) : groupedChats.map((group, index) => (
                                    <React.Fragment key={`${group.label}-${group.chats[0]?.id ?? index}`}>
                                        <ChatGroupHeader label={group.label} />
                                                {group.chats.map(chat => <ChatListItem current={inThread && sameChatId(activeChat.id, chat.id)} key={chat.id} chat={chat} playerCountry={playerCountry} puppetMarkers={puppetMarkers} unread={unreadIds.has(String(chat.id))} onClick={() => openChatFromList(chat)} onDelete={() => handleDeleteChat(chat.id)} onToggleRead={() => setChatReadState(chat, unreadIds.has(String(chat.id)))} />)}
                                    </React.Fragment>
                                ))}
                            </Scroll>
                        </nav>
                        {inThread && (
                            <div className="talk-detail">
                <ConversationView key={String(activeChat.id)} chat={activeChat} puppetMarkers={puppetMarkers} playerCountry={playerCountry} gameDate={gameDate} world={worldSnapshot} onDelete={() => handleDeleteChat(activeChat.id)} onBack={leaveActiveChat} onMessagesUpdate={handleMessagesUpdate} onThreadUpdate={handleThreadUpdate}
                unread={unreadIds.has(String(activeChat.id))} onToggleRead={() => toggleActiveChatRead(activeChat)}
                draftsRef={draftsRef} draft={sameChatId(composerDraft?.chatId, activeChat.id) ? composerDraft.text : ""}
                onDraftApplied={() => setComposerDraft(null)}
                availableCountries={availableCountries}
                onInstitutionNavigate={(section) => { const institutionId = activeChat.institutionId || activeChat.lifecycleInstitutionId; if (institutionId) navigateInstitution(institutionId, section); }} onLifecycleResult={adoptInstitutionalResult} onInstitutionBusinessOpened={runInstitutionCouncilTurn} />
                            </div>
                        )}
                    </div>
                )}
            </div>
        </WorkspaceHeader>
    );
};

// ── Chat toolbar button ───────────────────────────────────────────────────────

const Chat = ({ isOpen, onToggle }) => {
    const [hasOpened, setHasOpened] = useState(false);
    const [pendingCountry, setPendingCountry] = useState(null);
    const [pendingDraft, setPendingDraft] = useState("");
    const [unseenCount, setUnseenCount] = useState(0);
    // The bell and the toasts portal to document.body above the main menu's
    // layer, so they would sit on the home screen unless told not to.
    const mainMenuOpen = useMainMenuOpen();
    const [isGenerating, setIsGenerating] = useState(false);
    // Incoming diplomacy notifications: a toast and a chime for a foreign message
    // that lands while the player is not reading that thread, a 🔔 center that
    // keeps them until the panel opens, optional desktop notifications.
    const [pendingChatId, setPendingChatId] = useState("");
    const [notificationItems, setNotificationItems] = useState([]);
    const [toastItems, setToastItems] = useState([]);
    const [notificationCenterOpen, setNotificationCenterOpen] = useState(false);
    const [soundEnabled, setSoundEnabled] = useState(readNotificationSoundEnabled);
    const [desktopPermission, setDesktopPermission] = useState(() =>
        typeof Notification === "undefined" ? "unsupported" : Notification.permission
    );
    const notificationCursorsRef = useRef(null);
    const notificationGameKeyRef = useRef("");
    const notificationPollStatsRef = useRef({ chatsChecked: 0, messagesInspected: 0, changedChats: 0 });
    const toastTimersRef = useRef(new Map());
    const notificationSeqRef = useRef(0);
    const isMobile = useIsMobile();
    const isTouch = useTouchPrimary();
    // On a phone, Back closes the notification list (runtime/backToClose.js).
    // "Open" is what is on screen: the list is not drawn while the panel or
    // the main menu is, even if its flag is still set.
    useBackToClose(
        notificationCenterOpen && notificationItems.length > 0 && !isOpen && !mainMenuOpen,
        () => setNotificationCenterOpen(false),
    );

    // "Someone might be typing": the idle poll rolling for a diplomatic note
    // says when it starts and stops (simulationStatus.js), so the badge and the
    // panel's banner (below) change the moment it does. Subscribed whether or
    // not the panel is open, since the panel's own banner needs it too. This
    // was an 800 ms timer for the whole session, main menu included.
    useEffect(() => {
        setIsGenerating(isChatGenerationLikely());
        return subscribeChatGeneration(setIsGenerating);
    }, []);

    // Event Editor diplomatic reaction scheduler. The queue lives in world.json,
    // so refreshes do not cancel the grace window. Deadline-driven rather than a
    // poll: read once, sleep until the next pending evaluation, then let
    // gameplay.js re-check the event and deliver (or deliberately choose silence)
    // through the normal chat fold.
    useEffect(() => {
        let cancelled = false;
        let timer = null;

        const clear = () => {
            if (timer) clearTimeout(timer);
            timer = null;
        };

        const scheduleFromWorld = async (minimumDelayMs = 0) => {
            if (cancelled) return;
            clear();
            try {
                const world = await readWorldStateView({ force: false });
                const queue = Array.isArray(world?.pendingEventOutreach) ? world.pendingEventOutreach : [];
                if (queue.length === 0) return;

                const now = Date.now();
                const dueTimes = queue
                    .map((entry) => Date.parse(String(entry?.deliverAfter || "")))
                    .filter(Number.isFinite)
                    .sort((a, b) => a - b);
                if (dueTimes.length === 0) return;

                const delay = Math.max(minimumDelayMs, dueTimes[0] - now, 100);
                timer = setTimeout(async () => {
                    if (cancelled) return;
                    const result = await processPendingEventOutreach({ debug: true }).catch((error) => ({
                        reason: "scheduler-error",
                        retryAfterMs: 30000,
                        message: error?.message || String(error),
                    }));
                    if (cancelled) return;
                    const retry = Math.max(0, Number(result?.retryAfterMs) || 0);
                    scheduleFromWorld(retry);
                }, Math.min(delay, 2147483000));
            } catch {
                // A transient world read should not permanently orphan persisted work.
                timer = setTimeout(() => scheduleFromWorld(), 30000);
            }
        };

        const queueChanged = () => scheduleFromWorld();
        const visibilityChanged = () => {
            if (!document.hidden) scheduleFromWorld();
        };

        scheduleFromWorld();
        window.addEventListener("oh:event-outreach-queue-changed", queueChanged);
        window.addEventListener("oh:active-game-changed", queueChanged);
        document.addEventListener("visibilitychange", visibilityChanged);

        return () => {
            cancelled = true;
            clear();
            window.removeEventListener("oh:event-outreach-queue-changed", queueChanged);
            window.removeEventListener("oh:active-game-changed", queueChanged);
            document.removeEventListener("visibilitychange", visibilityChanged);
        };
    }, []);

    useEffect(() => {
        if (isOpen) {
            setHasOpened(true);
            // Opening the panel is where the messages get read; the toasts and
            // the center have done their job.
            setNotificationCenterOpen(false);
            setNotificationItems([]);
            setToastItems([]);
            for (const timer of toastTimersRef.current.values()) clearTimeout(timer);
            toastTimersRef.current.clear();
        }
    }, [isOpen]);

    useEffect(() => {
        const timers = toastTimersRef.current;
        const unlock = () => ensureNotificationAudioContext();
        document.addEventListener("pointerdown", unlock, true);
        document.addEventListener("keydown", unlock, true);
        return () => {
            document.removeEventListener("pointerdown", unlock, true);
            document.removeEventListener("keydown", unlock, true);
            for (const timer of timers.values()) clearTimeout(timer);
            timers.clear();
        };
    }, []);

    const removeToast = (id) => {
        const timer = toastTimersRef.current.get(id);
        if (timer) clearTimeout(timer);
        toastTimersRef.current.delete(id);
        setToastItems((current) => current.filter((item) => item.id !== id));
    };

    const openNotificationChat = (item) => {
        if (!item) return;
        removeToast(item.id);
        if (!item.chatId) return;

        setNotificationItems((current) => current.filter((entry) => entry.id !== item.id));
        setNotificationCenterOpen(false);
        setPendingChatId(String(item.chatId));
        if (!isOpen) onToggle();
    };

    const pushNotification = (chat, message, source = "poll") => {
        const item = {
            id: ++notificationSeqRef.current,
            at: Date.now(),
            source,
            chatId: String(chat?.id ?? ""),
            sender: foreignChatSender(chat, message),
            preview: notificationPreview(message),
            gameDate: String(message?.time ?? ""),
        };

        setNotificationItems((current) => [...current, item].slice(-MAX_NOTIFICATION_ITEMS));
        setToastItems((current) => [...current, item].slice(-4));

        const timer = setTimeout(() => removeToast(item.id), 12000);
        toastTimersRef.current.set(item.id, timer);

        if (soundEnabled) playDiplomaticNotificationSound();

        try {
            if (
                document.hidden &&
                typeof Notification !== "undefined" &&
                Notification.permission === "granted"
            ) {
                const desktop = new Notification(`Orbis — ${item.sender}`, {
                    body: item.preview,
                    tag: `oh-diplomacy-${item.chatId}`,
                    renotify: true,
                });
                desktop.onclick = () => {
                    try { window.focus(); } catch { /* noop */ }
                    openNotificationChat(item);
                    try { desktop.close(); } catch { /* noop */ }
                };
            }
        } catch { /* browser notification failures must never affect diplomacy */ }

        console.info(`[OH native diplomacy] incoming message 🔔 ${item.sender}: ${item.preview}`);
        return item;
    };

    // Combined unread badge + incoming-message watcher, replacing the old
    // 15-second badge poll: event-driven (runtime JSON writes, the jump's chat
    // fold, tab visibility) with a slow safety interval. A check compares only
    // each chat's count and tail fingerprint; history is never rescanned.
    useEffect(() => {
        let cancelled = false;
        const check = async (provided = null, { force = false } = {}) => {
            try {
                const stored = provided ?? await loadAllChats({ force });
                if (cancelled || !Array.isArray(stored)) return;
                // A letter an unseen event delivered announces itself when the
                // reveal reaches that event, not when the turn is written
                // (runtime/unseenEvents.js) — the toast would say what the
                // reveal is about to show.
                const saved = withoutUnseenChats(stored, unseenEventIdsFor(await readWorldStateView().catch(() => null)));

                const open = saved.filter((chat) =>
                    chat.status !== "closed" &&
                    Array.isArray(chat.countries) &&
                    chat.countries.length > 0
                );

                // A baseline taken for another save is no baseline for this one.
                const gameKey = notificationCursorStorageKey();
                if (notificationCursorsRef.current != null && notificationGameKeyRef.current !== gameKey) {
                    notificationCursorsRef.current = null;
                }
                notificationGameKeyRef.current = gameKey;

                // First run: seed ONE cursor per chat.
                // This is O(number of chats), not O(total diplomatic messages), and
                // prevents an upgrade-time avalanche of historical notifications.
                if (notificationCursorsRef.current == null) {
                    notificationCursorsRef.current =
                        readNotificationCursors() || notificationCursorSnapshot(open);

                    // If a persisted cursor set predates a rollback and points beyond
                    // the current save, the per-chat logic below safely resets it.
                    writeNotificationCursors(notificationCursorsRef.current);
                }

                const cursors = notificationCursorsRef.current;
                const now = Date.now();
                let cursorChanged = false;
                let messagesInspected = 0;
                let changedChats = 0;

                for (const chat of open) {
                    const chatId = String(chat?.id ?? "");
                    if (!chatId) continue;

                    const messages = Array.isArray(chat?.messages) ? chat.messages : [];
                    const current = notificationCursorForChat(chat);
                    const previous = cursors[chatId];

                    if (!previous) {
                        // A genuinely new thread normally contains one opening message.
                        // Inspect only this new thread, never the rest of history.
                        changedChats++;
                        for (const message of messages) {
                            messagesInspected++;

                            if (String(message?.role ?? "").trim().toLowerCase() === "user") {
                                recentOutgoingByChat.set(chatId, now);
                                continue;
                            }
                            if (!isIncomingDiplomaticMessage(message)) continue;

                            const currentlyViewing =
                                Boolean(isOpen) && activeDiplomaticChatId === chatId;
                            if (currentlyViewing) continue;

                            pushNotification(chat, message, "new-chat");
                        }

                        cursors[chatId] = current;
                        cursorChanged = true;
                        continue;
                    }

                    if (current.count < Number(previous.count || 0)) {
                        // Save rollback / thread rewrite backwards: reset baseline.
                        // Never reinterpret surviving historical messages as incoming.
                        cursors[chatId] = current;
                        cursorChanged = true;
                        changedChats++;
                        continue;
                    }

                    if (current.count === Number(previous.count || 0)) {
                        // Same count + same tail = the overwhelmingly common idle poll:
                        // O(1) work for this chat.
                        if (current.tail === String(previous.tail || "")) continue;

                        // Same-count replacement/canonicalization is treated as a state
                        // correction, not a new message, specifically to avoid false
                        // alerts from identity repair or message edits.
                        cursors[chatId] = current;
                        cursorChanged = true;
                        changedChats++;
                        continue;
                    }

                    // The thread GREW. Only inspect the appended suffix.
                    changedChats++;
                    const previousCount = Math.max(0, Number(previous.count || 0));
                    const appended = messages.slice(previousCount);

                    for (const message of appended) {
                        messagesInspected++;

                        // Stored order matters: if one check observes both the player's
                        // outbound message and the immediate reply, the outbound message
                        // arms the grace period before the reply is considered.
                        if (String(message?.role ?? "").trim().toLowerCase() === "user") {
                            recentOutgoingByChat.set(chatId, now);
                            continue;
                        }

                        if (!isIncomingDiplomaticMessage(message)) continue;

                        const recentlyOutgoing =
                            now - (recentOutgoingByChat.get(chatId) || 0) <= ACTIVE_REPLY_GRACE_MS;
                        const currentlyViewing =
                            Boolean(isOpen) && activeDiplomaticChatId === chatId;

                        if (recentlyOutgoing || currentlyViewing) {
                            console.debug(
                                "[OH native diplomacy] notification suppressed for active/recent chat:",
                                foreignChatSender(chat, message),
                            );
                            continue;
                        }

                        pushNotification(chat, message, "chat-watch");
                    }

                    cursors[chatId] = current;
                    cursorChanged = true;
                }

                // Remove cursors for threads no longer present/open. This keeps the
                // persisted baseline bounded by current open chat count.
                const liveIds = new Set(open.map((chat) => String(chat?.id ?? "")).filter(Boolean));
                for (const chatId of Object.keys(cursors)) {
                    if (!liveIds.has(chatId)) {
                        delete cursors[chatId];
                        cursorChanged = true;
                    }
                }

                if (cursorChanged) writeNotificationCursors(cursors);

                notificationPollStatsRef.current = {
                    chatsChecked: open.length,
                    messagesInspected,
                    changedChats,
                };

                // Existing badge semantics stay intact: unread count is per thread.
                if (isOpen) {
                    setUnseenCount(0);
                } else {
                    const seen = readSeen();
                    if (seen === null) {
                        writeSeen(seenTotals(open));
                        setUnseenCount(0);
                    } else {
                        setUnseenCount(open.filter((chat) => isChatUnread(chat, seen)).length);
                    }
                }
            } catch {
                // One failed read must not disturb the last good UI state.
            }
        };


        const onRuntimeUpdate = (event) => {
            if (event?.detail?.url !== JSON_URLS.chat) return;
            void check(event?.detail?.value);
        };

        const onExternalChatUpdate = () => {
            void loadAllChats({ force: false }).then((saved) => check(saved)).catch(() => {});
        };

        const onVisibilityChange = () => {
            if (document.hidden) return;
            const run = () => void check(null, { force: true });
            if (typeof window.requestIdleCallback === "function") {
                window.requestIdleCallback(run, { timeout: 2500 });
            } else {
                window.setTimeout(run, 250);
            }
        };

        void check(null, { force: false });
        const safety = setInterval(() => void check(null, { force: false }), 30000);
        document.addEventListener("visibilitychange", onVisibilityChange);
        window.addEventListener("oh:runtime-json-updated", onRuntimeUpdate);
        window.addEventListener("oh:diplomacy-chats-updated", onExternalChatUpdate);
        // A reveal step may uncover a letter the turn delivered.
        window.addEventListener(UNSEEN_EVENTS_CHANGED, onExternalChatUpdate);
        // A save switch is a different set of threads: drop the baseline and the
        // pending toasts, and re-seed from the new save without announcing it.
        const onActiveGameChanged = () => {
            notificationCursorsRef.current = null;
            for (const timer of toastTimersRef.current.values()) clearTimeout(timer);
            toastTimersRef.current.clear();
            setToastItems([]);
            setNotificationItems([]);
            setNotificationCenterOpen(false);
            void check(null, { force: true });
        };
        window.addEventListener("oh:active-game-changed", onActiveGameChanged);

        return () => {
            cancelled = true;
            clearInterval(safety);
            document.removeEventListener("visibilitychange", onVisibilityChange);
            window.removeEventListener("oh:runtime-json-updated", onRuntimeUpdate);
            window.removeEventListener("oh:diplomacy-chats-updated", onExternalChatUpdate);
            window.removeEventListener(UNSEEN_EVENTS_CHANGED, onExternalChatUpdate);
            window.removeEventListener("oh:active-game-changed", onActiveGameChanged);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, soundEnabled]);

    const toggleSound = () => {
        const next = !soundEnabled;
        setSoundEnabled(next);
        writeNotificationSoundEnabled(next);
        if (next) {
            ensureNotificationAudioContext();
            playDiplomaticNotificationSound();
        }
    };

    const enableDesktop = async () => {
        if (typeof Notification === "undefined") {
            setDesktopPermission("unsupported");
            return;
        }
        try {
            const permission = Notification.permission === "default"
                ? await Notification.requestPermission()
                : Notification.permission;
            setDesktopPermission(permission);
        } catch {
            setDesktopPermission("unsupported");
        }
    };

    // A small diagnostic API so the notifications can be exercised from the
    // console without waiting for a foreign message.
    useEffect(() => {
        if (typeof window === "undefined") return undefined;

        window.__OH_DIPLO_NOTIFICATIONS__ = {
            status: () => ({
                unreadChats: unseenCount,
                notificationItems: notificationItems.length,
                soundEnabled,
                desktopPermission:
                    typeof Notification === "undefined"
                        ? "unsupported"
                        : Notification.permission,
                audioState: notificationAudioContext?.state || "not-created",
                pollVisibleMs: NOTIFICATION_VISIBLE_POLL_MS,
                pollHiddenMs: NOTIFICATION_HIDDEN_POLL_MS,
                scanMode: "per-chat-cursor",
                lastPoll: { ...notificationPollStatsRef.current },
            }),
            testSound: () => playDiplomaticNotificationSound(),
            enableDesktop,
            clear: () => {
                for (const timer of toastTimersRef.current.values()) clearTimeout(timer);
                toastTimersRef.current.clear();
                setToastItems([]);
                setNotificationItems([]);
                setNotificationCenterOpen(false);
                return true;
            },
            test: () => pushNotification(
                { id: "", countries: [{ name: "Diplomatic notification test" }] },
                {
                    role: "leader",
                    speaker: "Diplomatic notification test",
                    text: "If you can see this toast and the notification button, diplomacy notifications are working.",
                },
                "manual-test",
            ),
            testExistingChat: async () => {
                const saved = await loadAllChats({ force: true });
                const open = (Array.isArray(saved) ? saved : [])
                    .filter((chat) =>
                        chat.status !== "closed" &&
                        Array.isArray(chat.countries) &&
                        chat.countries.length > 0
                    );
                const chat = sortChatsByRecency(open)[0];

                if (!chat) {
                    return { ok: false, reason: "no-open-chat" };
                }

                const messages = Array.isArray(chat.messages) ? chat.messages : [];
                const incoming = [...messages]
                    .reverse()
                    .find((message) => isIncomingDiplomaticMessage(message));

                const message = incoming || {
                    role: "leader",
                    speaker: chat?.countries?.[0]?.name || "Diplomatic contact",
                    text: "Manual click-through test for this existing diplomatic thread.",
                    time: chatLastMessageTime(chat),
                };

                const item = pushNotification(chat, message, "manual-existing-chat");
                return {
                    ok: true,
                    chatId: String(chat.id),
                    sender: item.sender,
                    preview: item.preview,
                };
            },
        };

        return () => {
            if (window.__OH_DIPLO_NOTIFICATIONS__) {
                delete window.__OH_DIPLO_NOTIFICATIONS__;
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [unseenCount, notificationItems.length, soundEnabled, desktopPermission]);

    useEffect(() => {
        // The one subscription this component holds. A second copy of this effect
        // crept in with the notification watcher and toggled the panel a second
        // time on every request, so the diplomacy button on a country popup opened
        // the chat and closed it again in the same tick.
        const handler = (country, draft) => {
            setPendingCountry(country);
            setPendingDraft(draft || "");
            if (!isOpen) onToggle();
        };
        _chatOpenSubs.add(handler);
        return () => _chatOpenSubs.delete(handler);
    }, [isOpen, onToggle]);
    const notificationPortal = typeof document !== "undefined" && !mainMenuOpen
        ? ReactDOM.createPortal(
            <>
            <div
                style={{
                    position: "fixed",
                    // Clear of the notch: below a status bar the page is drawn
                    // under, and in from the side a phone held sideways has its
                    // notch on. Every inset is 0 where there is nothing to avoid.
                    top: `calc(4.35rem + ${SAFE_TOP})`,
                    left: "auto",
                    // Advisor and Stats share the same resizable right drawer,
                    // and the toasts sit left of it: main.jsx sets this
                    // variable to the drawer's live width while it is open,
                    // and to 0 while it is shut. On a phone the drawer is the
                    // whole screen, with nothing beside it, so there the
                    // offset is left out.
                    right: isMobile
                        ? `calc(0.75rem + ${SAFE_RIGHT})`
                        : `calc(var(--oh-right-drawer-safe-offset, 0px) + 0.75rem + ${SAFE_RIGHT})`,
                    width: `min(23rem, calc(100vw - 2rem - ${SAFE_LEFT} - ${SAFE_RIGHT}))`,
                    zIndex: 10050,
                    pointerEvents: "none",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.55rem",
                }}
            >
                {/* A phone shows the newest toast only. Four stacked covered
                    most of its screen, and caught every tap there, for their
                    twelve seconds; held sideways it had room for two. The 🔔
                    keeps every one. */}
                {!isOpen && (isMobile || isTouch ? toastItems.slice(-1) : toastItems).map((item) => (
                    <div
                        key={item.id}
                        role={item.chatId ? "button" : undefined}
                        tabIndex={item.chatId ? 0 : -1}
                        onClick={() => {
                            if (item.chatId) openNotificationChat(item);
                        }}
                        onKeyDown={(event) => {
                            if (!item.chatId) return;
                            if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                openNotificationChat(item);
                            }
                        }}
                        style={{
                            pointerEvents: "auto",
                            position: "relative",
                            width: "100%",
                            textAlign: "start",
                            border: "1px solid var(--orb-line)",
                            borderRadius: "var(--orb-radius-in)",
                            background: "var(--orb-panel)",
                            backdropFilter: "none",
                            WebkitBackdropFilter: "none",
                            color: "var(--orb-text)",
                            // Room for the ✕, which is thumb-sized on touch.
                            padding: isTouch ? "0.75rem 3.3rem 0.75rem 0.85rem" : "0.75rem 2.35rem 0.75rem 0.85rem",
                            boxShadow: "var(--orb-shadow)",
                            cursor: item.chatId ? "pointer" : "default",
                            fontFamily: "var(--orb-body)",
                        }}
                        title={item.chatId ? "Open diplomatic chat" : "Notification test"}
                    >
                        <button
                            type="button"
                            className="oh-tap"
                            aria-label="Dismiss diplomatic notification"
                            title="Dismiss"
                            onClick={(event) => {
                                event.stopPropagation();
                                removeToast(item.id);
                            }}
                            style={{
                                position: "absolute",
                                top: "0.45rem",
                                right: "0.45rem",
                                width: "1.55rem",
                                height: "1.55rem",
                                borderRadius: "var(--orb-radius-in)",
                                border: "1px solid var(--orb-line-soft)",
                                background: "var(--orb-raised)",
                                color: "var(--orb-text)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                cursor: "pointer",
                                fontSize: "var(--orb-small)",
                                lineHeight: 1,
                                padding: 0,
                            }}
                            onMouseEnter={(event) => {
                                event.currentTarget.style.background = "var(--orb-hover)";
                                event.currentTarget.style.color = "var(--orb-text)";
                            }}
                            onMouseLeave={(event) => {
                                event.currentTarget.style.background = "var(--orb-raised)";
                                event.currentTarget.style.color = "var(--orb-text)";
                            }}
                        >
                        <Icon name="close" />
                        </button>

                        <div style={{ fontSize: "var(--orb-small)", fontWeight: 700, marginBottom: "0.25rem" }}>
                            <Icon name="chat" />{item.sender}
                        </div>
                        <div style={{ fontSize: "var(--orb-small)", lineHeight: 1.35, color: "var(--orb-text)" }}>
                            {item.preview}
                        </div>
                    </div>
                ))}
            </div>

            {notificationItems.length > 0 && !isOpen && (
                <div
                    style={{
                        position: "fixed",
                        // The V2 command dock now owns the bottom-left edge. Keep the
                        // notification center immediately above it instead of colliding
                        // with / disappearing underneath the dock.
                        // In from a notch and up from the home indicator, as the
                        // dock under it is (0 elsewhere).
                        left: `calc(${FLOATING_UI_EDGE_GAP} + ${SAFE_LEFT})`,
                        bottom: `calc(4.55rem + ${SAFE_BOTTOM})`,
                        zIndex: 10050,
                        fontFamily: "var(--orb-body)",
                    }}
                >
                    <Presence open={notificationCenterOpen}>
                        <div
                            style={{
                                position: "absolute",
                                left: 0,
                                bottom: "3rem",
                                // It starts 0.75rem in, so the same 0.75rem is left
                                // at the right: `100vw - 1rem` put it 0.25rem from
                                // the edge of a phone.
                                width: `min(22rem, calc(100vw - 1.5rem - ${SAFE_LEFT} - ${SAFE_RIGHT}))`,
                                // It opens upward from 7.55rem above the bottom (the
                                // bell's 4.55rem, then 3rem), so on a short screen it
                                // may be the rest of it and no more: `- 7rem` ran it
                                // 0.55rem off the top whenever the cap bit (a phone
                                // held sideways, or with its browser bars showing),
                                // and the top of its header with it.
                                maxHeight: isMobile || isTouch
                                    ? `min(27rem, calc(${APP_HEIGHT} - 8rem - ${SAFE_TOP}))`
                                    : `min(27rem, calc(${APP_HEIGHT} - 7rem))`,
                                overflowY: "auto",
                                borderRadius: "var(--orb-radius-in)",
                                border: "1px solid var(--orb-line)",
                                background: "var(--orb-panel)",
                                backdropFilter: "none",
                                WebkitBackdropFilter: "none",
                                boxShadow: "none",
                                color: "var(--orb-text)",
                            }}
                        >
                            <div
                                style={{
                                    position: "sticky",
                                    top: 0,
                                    zIndex: 1,
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "0.45rem",
                                    padding: "0.65rem 0.75rem",
                                    borderBottom: "1px solid var(--orb-line-soft)",
                                    background: "var(--orb-panel)",
                                    backdropFilter: "none",
                                    WebkitBackdropFilter: "none",
                                }}
                            >
                                <strong style={{ flex: 1, fontSize: "var(--orb-small)" }}>
                                    Diplomatic messages ({notificationItems.length})
                                </strong>
                                <button
                                    className="oh-tap"
                                    onClick={toggleSound}
                                    title={soundEnabled ? "Mute diplomacy notification sound" : "Enable diplomacy notification sound"}
                                    aria-label={soundEnabled ? "Mute diplomacy notification sound" : "Enable diplomacy notification sound"}
                                    style={{ border: "none", background: "transparent", color: "var(--orb-text)", cursor: "pointer", fontSize: "var(--orb-base)" }}
                                >
                                    <Icon name={soundEnabled ? "sound" : "mute"} />
                                </button>
                                <button
                                    className="oh-tap-row"
                                    onClick={enableDesktop}
                                    title="Desktop notification permission"
                                    style={{
                                        border: "none",
                                        background: "transparent",
                                        color: desktopPermission === "granted" ? "var(--orb-good)" : "var(--orb-muted)",
                                        cursor: desktopPermission === "unsupported" ? "default" : "pointer",
                                        fontSize: "var(--orb-meta)",
                                    }}
                                >
                                    {desktopPermission === "granted" ? "Desktop ✓" : "Desktop"}
                                </button>
                                <button
                                    className="oh-tap-row"
                                    onClick={() => {
                                        setNotificationItems([]);
                                        setNotificationCenterOpen(false);
                                    }}
                                    style={{ border: "none", background: "transparent", color: "var(--orb-brass-lit)", cursor: "pointer", fontSize: "var(--orb-meta)" }}
                                >
                                    Clear
                                </button>
                            </div>

                            {[...notificationItems].reverse().map((item) => (
                                <button
                                    key={item.id}
                                    onClick={() => openNotificationChat(item)}
                                    disabled={!item.chatId}
                                    style={{
                                        width: "100%",
                                        border: "none",
                                        borderBottom: "1px solid var(--orb-line-soft)",
                                        background: "transparent",
                                        color: "var(--orb-text)",
                                        padding: "0.7rem 0.8rem",
                                        textAlign: "start",
                                        cursor: item.chatId ? "pointer" : "default",
                                        fontFamily: "var(--orb-body)",
                                    }}
                                >
                                    <div style={{ fontSize: "var(--orb-small)", fontWeight: 700 }}>{item.sender}</div>
                                    <div style={{ marginTop: "0.2rem", fontSize: "var(--orb-small)", lineHeight: 1.35, color: "var(--orb-muted)" }}>
                                        {item.preview}
                                    </div>
                                    <div style={{ marginTop: "0.25rem", fontSize: "var(--orb-meta)", color: "var(--orb-muted)" }}>
                                        {item.gameDate ? formatChatDateLabel(item.gameDate) : new Date(item.at).toLocaleTimeString()}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </Presence>

                    <button
                        className="oh-tap"
                        onClick={() => setNotificationCenterOpen((open) => !open)}
                        title="Diplomatic notifications"
                        style={{
                            minWidth: "2.8rem",
                            height: "2.5rem",
                            padding: "0 0.65rem",
                            borderRadius: "var(--orb-radius-in)",
                            border: "1px solid var(--orb-line)",
                            background: "var(--orb-panel)",
                            backdropFilter: "none",
                            WebkitBackdropFilter: "none",
                            color: "var(--orb-text)",
                            boxShadow: "none",
                            cursor: "pointer",
                            fontFamily: "var(--orb-body)",
                            fontWeight: 700,
                            fontSize: "var(--orb-small)",
                        }}
                    >
                        <Icon name="bell" /> {notificationItems.length > 99 ? "99+" : notificationItems.length}
                    </button>
                </div>
            )}
            </>,
            document.body,
        )
        : null;


        return (
            <>
            {notificationPortal}
            {hasOpened && <ChatPanel isOpen={isOpen} onClose={onToggle} requestedCountry={pendingCountry} requestedDraft={pendingDraft} requestedChatId={pendingChatId} onConsumeRequestedChat={() => setPendingChatId("")} onConsumeRequest={() => { setPendingCountry(null); setPendingDraft(""); }} isGenerating={isGenerating} />}
            <DockButton
              title={isGenerating ? "Chat — diplomacy in progress" : "Chat"}
              icon="chat" label="Chat" active={isOpen} onClick={onToggle}
              badge={!isOpen && (isGenerating ? <Icon name="time" /> : unseenCount > 9 ? "9+" : unseenCount)}
            />
            </>
        );
};

// ── Toolbar ───────────────────────────────────────────────────────────────────

const Toolbar = memo(({ onOpenAdvisor, activePanel, onTogglePanel, mapRef, actionsTab = null }) => {
    // Keep the original conversation open underneath a tour. Pretending to
    // close and reopen Diplomacy would clear its unread messages.
    const preview = React.useContext(GuidePreview);
    const ordersOpen = activePanel === "actions" || preview === "actions" || preview === "results";
    // Search and the War Room use the same width, including when Rostra is off.
    const dock = useDockGeometry();
    return (
        <Panel className="orb-tools orb-dock" style={{
          bottom: `calc(${DOCK_BOTTOM_REM}rem + ${SAFE_BOTTOM})`,
          left: `calc(${DOCK_LEFT_REM}rem + ${SAFE_LEFT})`,
          minHeight: `${DOCK_HEIGHT_REM}rem`, width: dock.width,
        }}>
        {dock.life ? (
        <>
        <LifeChat isOpen={activePanel === "chat" || preview === "chat"} onToggle={() => onTogglePanel("chat")} icon="chat" />
        <LifeActions isOpen={ordersOpen} onToggle={() => onTogglePanel("actions")} icon="orders" />
        </>
        ) : (
        <>
        <Chat isOpen={activePanel === "chat"} onToggle={() => onTogglePanel("chat")} />
        {/* Projects & Operations is the Actions panel's second tab (actions.jsx);
            the advisor opens it there with actionsTab. */}
        <Actions onOpenAdvisor={onOpenAdvisor} mapRef={mapRef} requestedTab={actionsTab} isOpen={ordersOpen} onToggle={() => onTogglePanel("actions")} />
        </>
        )}
        {/* Rostra, the social network (social.jsx), in the slot Projects had. */}
        {dock.launchers.includes("social") && <Social isOpen={activePanel === "social"} onToggle={() => onTogglePanel("social")} />}
        </Panel>
    );
});

export { Toolbar };
// The panel alone, for a page that shows it inside its own frame (the Discord
// bot's world page, spikes/discord-bot/panel).
export { ChatPanel };

// The dock's unread badge for such a page: how many open conversations have
// messages the player has not read, by the same baseline the panel keeps
// (SEEN_KEY, isChatUnread). As the dock does, a first look with no baseline at
// all takes what is there as read rather than announcing every old letter.
export const unreadConversationCount = (chats) => {
    const open = (Array.isArray(chats) ? chats : []).filter((chat) =>
        chat?.status !== "closed" && Array.isArray(chat?.countries) && chat.countries.length > 0);
    const seen = readSeen();
    if (seen === null) {
        writeSeen(seenTotals(open));
        return 0;
    }
    return open.filter((chat) => isChatUnread(chat, seen)).length;
};
