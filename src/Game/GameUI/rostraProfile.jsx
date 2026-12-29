/*! Open Historia — a profile on Rostra © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// "Your post should be your profile with you, stats like followers and things
// like that" (a player, 2026-12-23). One screen for everybody who posts: the
// player's person, with what won them followers and who would pay them; the
// leader of a country, with how many are behind the government; anybody else.

import React, { useMemo, useState } from "react";

import { almanacFigure } from "../../runtime/almanac.js";
import { bundledFlagUrl } from "../../runtime/countryFlags.js";
import { useFollowersEnabled } from "../../runtime/gameFeatures.js";
import { fameOf, followersOfRole } from "../../runtime/fame.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { mutateWorldState } from "../../runtime/gameState.js";
import { governmentStanding } from "../../runtime/homePolitics.js";
import { hash, moneyText, normalizePerson, splitWords, whatTheyAre } from "../../runtime/person.js";
import { compactCount, repliesTo } from "../../runtime/socialFeed.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import "./rostraProfile.css";

export const RANK_TOLD = Object.freeze({ unknown: "Hardly anybody knows you", local: "Known in your circle", known: "A known name", famous: "Famous", star: "A star" });

const PictureIcon = ({ size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4.5" width="18" height="15" rx="2.5" /><circle cx="8.5" cy="10" r="1.6" /><path d="M4 17l5-4.5 3.5 3L16 12l4.5 4.5" />
  </svg>
);
export { PictureIcon };

// A post of a person's: what they write, and what their picture shows. A word to the storyteller is not for the public.
export const PostWords = ({ text }) => {
  const parts = splitWords(text);
  const said = parts.filter(({ kind }) => kind === "says").map((part) => part.text).join(" ");
  const shown = parts.filter(({ kind }) => kind === "does");
  if (!said && !shown.length) return text;
  return <>{said}{shown.map((part) => <figure key={part.text} className="oh-picture"><PictureIcon /><figcaption>{part.text}</figcaption></figure>)}</>;
};

const FIRST_ANSWERS = 3;
export const Thread = ({ feed, id, canPost, onQuote, onAuthor }) => {
  const [all, setAll] = useState(false);
  const answers = useMemo(() => repliesTo(feed, id), [feed, id]);
  if (!answers.length) return null;
  return (
    <div className="oh-thread" aria-label="Answers">
      {(all ? answers : answers.slice(0, FIRST_ANSWERS)).map((post) => (
        <article key={post.id}>
          <div><button type="button" className="oh-author" onClick={() => onAuthor(post)}><b data-no-translate>{post.author}</b></button><small data-no-translate>{post.role}</small></div>
          <p data-no-translate>{post.text}</p>
          <button type="button" disabled={!canPost} onClick={() => onQuote(post)}>Reply</button>
        </article>
      ))}
      {!all && answers.length > FIRST_ANSWERS && <button type="button" onClick={() => setAll(true)}>Show all answers</button>}
    </div>
  );
};

// How their following has gone, one point for each change.
const Following = ({ person }) => {
  const { fame } = person;
  if (!fame.length) return null;
  const points = [fame[0].to - fame[0].by, ...fame.map((entry) => entry.to)];
  const [low, high] = [Math.min(...points), Math.max(...points)];
  const line = points.map((value, index) => `${(index / Math.max(1, points.length - 1)) * 100},${36 - ((value - low) / Math.max(1, high - low)) * 32}`).join(" ");
  return (
    <section className="oh-profile-part">
      <h4>What moved your followers</h4>
      {points.length > 2 && <svg className="oh-profile-line" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><polyline points={line} /></svg>}
      <ul>
        {fame.slice(-4).reverse().map((entry, index) => (
          <li key={`${entry.date}-${index}`}><b data-no-translate className={entry.by < 0 ? "is-down" : ""}>{entry.by > 0 ? "+" : "−"}{compactCount(Math.abs(entry.by))}</b><span data-no-translate title={entry.about}>{entry.about}</span><small data-no-translate>{formatGameDateReadable(entry.date, "D MMM")}</small></li>
        ))}
      </ul>
    </section>
  );
};

// A brand that would pay them for a post.
export const PaidOffer = ({ person, canPost, onWrite }) => {
  if (!person?.offer) return null;
  const { who, wants, sum, until } = person.offer;
  const refuse = () => mutateWorldState((world) => (world?.person ? { ...world, person: { ...world.person, offer: null } } : null)).catch((failure) => console.warn("[social] the offer could not be put away.", failure));
  return (
    <div className="oh-profile-offer" data-rostra-offer={who}>
      <p><b data-no-translate>{who}</b>{" "}<span>offers you</span>{" "}<b data-no-translate>{moneyText(sum, person.money.unit)}</b>{" "}<span>for a paid post.</span></p>
      <p data-no-translate>{wants}</p>
      <small><span>Until</span>{" "}<span data-no-translate>{formatGameDateReadable(until, "D MMMM") || until}</span></small>
      <div><button type="button" className="is-main" disabled={!canPost} onClick={() => onWrite(person.offer)}>Write it</button><button type="button" disabled={!canPost} onClick={refuse}>No, thanks</button></div>
    </div>
  );
};

// About how many follow the leader of a country: of its people, the more the more are behind the government.
const leaderFollowers = (world, country, name, date) => {
  const people = Number(almanacFigure(world, country, "population", date)) || 20000000;
  const { voters } = governmentStanding(world, country);
  return Math.round((people * (0.03 + ((voters ?? 40) / 100) * 0.12) * (0.7 + 0.6 * hash(name))) / 1000) * 1000;
};

const wholeWorld = (world) => world ?? null;
// `who`: { author, role, country, mine }. `life`: the world's person, where the player is one.
export const ProfileView = ({ who, life, date, posts, face, flagUrl, canPost, renderPost, onBack, onWrite }) => {
  const world = useRuntimeState("world", wholeWorld);
  const person = useMemo(() => (who.mine && life ? normalizePerson(life) : null), [who.mine, life]);
  const knows = useMemo(() => (!who.mine && life ? normalizePerson(life)?.people.find((one) => one.name === who.author) ?? null : null), [who.mine, who.author, life]);
  const leads = who.mine && !person;
  const tracked = useFollowersEnabled();
  const followers = !tracked ? 0 : person ? person.followers : leads ? leaderFollowers(world, who.country, who.author, date) : followersOfRole(who.role, hash(who.author));
  const likes = posts.reduce((all, post) => all + (post.reach?.likes ?? 0), 0);
  const standing = leads ? governmentStanding(world, who.country).voters : null;
  const near = person ? person.people.filter((one) => one.feels >= 40) : [];
  const began = person?.diary.find((entry) => entry.kind === "start")?.date;
  return (
    <div className="oh-profile" data-rostra-profile={who.author}>
      <div className="oh-profile-banner">{flagUrl && <img src={bundledFlagUrl(flagUrl)} alt="" />}{onBack && <button type="button" className="oh-profile-back" onClick={onBack}>Back</button>}</div>
      <div className="oh-profile-who">
        <div className="oh-profile-face"><span>{face}</span>{tracked && person && <span className="oh-profile-rank">{RANK_TOLD[fameOf(followers)]}</span>}</div>
        <h3 data-no-translate>{who.author}</h3>
        <p className="oh-profile-role" data-no-translate>{[who.role, who.country !== who.author ? who.country : ""].filter(Boolean).join(" · ")}</p>
        {person?.about && <p className="oh-profile-bio" data-no-translate>{person.about.length > 180 ? `${person.about.slice(0, 180).trimEnd()}…` : person.about}</p>}
        {knows && <p className="oh-profile-bio"><span>You know them:</span>{" "}<span data-no-translate>{whatTheyAre(knows)}</span></p>}
        {person && <div className="oh-profile-where">{person.place?.name && <span data-no-translate>{person.place.name}</span>}{began && <span><span>Here since</span>{" "}<span data-no-translate>{formatGameDateReadable(began, "MMMM YYYY")}</span></span>}</div>}
        <dl>
          {tracked && <div><dt>followers</dt><dd data-no-translate title={followers.toLocaleString("en-US")}>{compactCount(followers)}</dd></div>}
          {tracked && person && <div><dt>following</dt><dd data-no-translate>{person.people.length + 20 + Math.floor(hash(person.name) * 180)}</dd></div>}
          <div><dt>posts</dt><dd data-no-translate>{posts.length}</dd></div>
          {person && <div><dt>likes</dt><dd data-no-translate>{compactCount(likes)}</dd></div>}
          {standing !== null && standing !== undefined && <div><dt>behind your government</dt><dd data-no-translate>{standing}%</dd></div>}
        </dl>
        {tracked && near.length > 0 && <p className="oh-profile-by"><span>Followed by people you know:</span>{" "}<span data-no-translate>{near.slice(0, 3).map((one) => one.name).join(", ")}{near.length > 3 ? ` +${near.length - 3}` : ""}</span></p>}
      </div>
      {tracked && person && <PaidOffer person={person} canPost={canPost} onWrite={onWrite} />}
      {tracked && person && <Following person={person} />}
      {posts.length ? posts.map(renderPost) : <p className="oh-profile-none">{who.mine ? "You have not posted yet." : "Nothing posted lately."}</p>}
    </div>
  );
};
