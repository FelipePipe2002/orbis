/*! Orbis — finding a nonempty project view, AGPL-3.0-or-later (see LICENSE). */
import { filterProjects, isProjectClosed } from "../../runtime/projects.js";

// Keep the player's chosen owner and status whenever clearing the search is
// enough. If the only items are closed, a plain “show Foreign” can land on
// another empty list. Every offered destination must contain something.
export const projectRecovery = (projects, { owner, playerCountry, showClosed }) => {
    if (!projects.length) return null;
    const owned = filterProjects(projects, { owner, playerCountry });
    const inView = project => isProjectClosed(project) === showClosed;
    if (owned.some(inView)) return { owner, showClosed, label: "Clear search and tags" };
    const nextClosed = owned.length ? !showClosed : projects.some(inView) ? showClosed : !showClosed;
    return {
        owner: owned.length ? owner : "all",
        showClosed: nextClosed,
        label: nextClosed ? "Show closed projects" : "Show running projects",
    };
};
