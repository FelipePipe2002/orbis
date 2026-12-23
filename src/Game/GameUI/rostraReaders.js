/*! Open Historia — those who read a post of the player's person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The feed itself asks no model for anything: a leader's posts are answered in
// the next time skip. One of the people is the exception: their post is read as
// they write it, one request at most, and none where nobody would answer
// (AI/personPost.js).

import { reactToPost } from "../AI/gameplayLazy.js";

export const letThemRead = (postId) => reactToPost({ postId });
