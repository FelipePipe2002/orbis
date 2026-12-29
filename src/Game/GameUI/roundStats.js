/*! Orbis — changes on the player's sheets, AGPL-3.0-or-later (see LICENSE). */
import { livesInWorld, stageTold } from "../../runtime/lifeWorld.js";
import { formatMilitaryPower, militaryProfile } from "../../runtime/militaryPower.js";
import { isActiveFeatureEnabled } from "../../runtime/activeFeatures.js";
import { livesAsPerson, moneyText, normalizePerson, sharedNews } from "../../runtime/person.js";
import { resolvePolityIdentity } from "../../runtime/polityIdentity.js";
import { intelligenceOf } from "../../runtime/spycraft.js";
import { DEFAULT_STAT_INDEX_ROWS, flattenStatSheetRows, readCustomStatNumber } from "../../runtime/statIndexDefinitions.js";
import { formatCustomStatValue } from "./customStatFormatting.js";
import { visibleRecord } from "./roundRows.js";
import { lifeProperty } from "./lifeProperty.js";
import { styleLabel } from "../../runtime/storyStyle.js";

const score = value => `${Math.max(0, Math.min(100, Math.round(value)))}/100`;
const percent = value => `${Math.round(value * 10) / 10}%`;
const amount = value => Math.round(value).toLocaleString("en-US");
const euros = value => "€" + amount(value);

// Only fields on Myself. A person's private facts, hidden outcome, archive,
// others' intentions and others' skills must never reach the comparison.
function personal({ game, world }, add) {
    const person = normalizePerson({
        ...world.person,
        ...Object.fromEntries(["sheet", "skills", "people", "lost", "times"].map(key => [
            key, Array.isArray(world.person[key]) ? world.person[key].filter(visibleRecord) : [],
        ])),
    });
    if (!person) return;
    add("Name", person.name);
    add("Age", person.age || "");
    add("Work", person.work);
    add("Where you are", person.place?.name || person.town);
    if (!person.ready) return;
    const { money } = person;
    add("In hand", moneyText(money.inHand, money.unit));
    add("Pay a month", moneyText(money.pay, money.unit));
    add("Home, food and bills", moneyText(money.costs, money.unit));
    add("Health", score(person.health));
    add("Mood", score(person.mood));
    add("Story style", styleLabel(person));
    if (isActiveFeatureEnabled("followers")) add("Know your name", amount(person.followers));
    add("School", stageTold(livesInWorld(world), person.entered, game.gameDate));
    add("Where you live now", person.term?.lives || person.term?.town);
    add("Home", person.lives);
    add("What weighs on you", person.trouble);
    for (const { key, value } of person.sheet ?? []) add(key, value, "sheet/" + key);
    for (const { label, items } of lifeProperty(person)) {
        for (const value of items) add(label, value, "property/" + label + "/" + value);
    }
    for (const [name, value] of Object.entries(person.gauges ?? {})) add(name, score(value), "gauge/" + name);
    for (const cup of person.standings ?? []) {
        add(cup.name, `${cup.side} ${cup.won} – ${cup.lost} ${cup.other}${cup.final ? " · Final" : ""}`, "standing/" + cup.id);
    }
    const practice = { some: "Now and then", daily: "Every day", all: "Day and night" };
    for (const skill of person.skills) {
        add(`Skills · ${skill.name}`, [score(Math.floor(skill.value)), skill.lesson && "School lessons", practice[skill.practice]].filter(Boolean).join(" · "));
    }
    const levels = ["", "People talk of it", "It has changed your days", "Life is upside down"];
    for (const time of person.times) add(time.name, levels[time.level], "times/" + time.id);
    for (const one of person.people) {
        const { name, feels, moment } = one;
        add(`People you know · ${name}`, score(feels));
        if (visibleRecord(moment)) add(name, [moment.date, moment.kind, moment.text].join(" · "), "moment/" + name);
        const news = sharedNews(one).map(entry => [entry.date, entry.text].filter(Boolean).join(" · "));
        if (news.length) add(name, news.join("\n"), "news/" + name);
    }
    for (const { name, date } of person.lost ?? []) add(`Those you have lost · ${name}`, date);
}

function national({ game, world }, definition, add) {
    const country = game.country;
    if (!country) return;
    const key = world.countryStats?.[country] ? country : resolvePolityIdentity(country, world, {
        allowUnknown: true, requireActive: false, allowCoreMatch: true, allowStockBase: true,
    })?.resolved || country;
    const sheet = world.countryStats?.[key];
    const { power, figures } = militaryProfile(world, key);
    add("Military power", formatMilitaryPower(power, "en-US"));
    add("War weariness", score(figures.weariness));
    if (figures.resources != null) add("War resources", score(figures.resources));
    add("Intelligence service", score(intelligenceOf(world, key)));
    // A missing scenario definition cannot tell us which custom keys the
    // player can see. Never fall back to showing raw keys or other countries.
    if (!visibleRecord(sheet) || definition === null || (!definition && sheet.customStats)) return;
    const number = (label, input, format, id) => {
        const value = readCustomStatNumber(input);
        if (value !== null) add(label, format(value), id);
    };
    if (definition?.custom) {
        // Normalization drops visibility flags. Exclude private rows first.
        const sections = (definition.sections ?? []).filter(visibleRecord).map(section => ({
            ...section, stats: (section.stats ?? []).filter(visibleRecord),
        }));
        if (!sections.some(section => section.stats.length)) return;
        for (const stat of flattenStatSheetRows({ ...definition, sections })) {
            if (stat.key === "intelligenceService") continue; // Stats shows the live value above.
            number(stat.label, sheet.customStats?.[stat.key], stat.kind === "index" ? score
                : value => formatCustomStatValue(stat, value, { locale: "en-US" }), "custom/" + stat.key);
        }
        return;
    }
    number("National stability", sheet.stability, score);
    number("Total population", sheet.population?.total, amount);
    const economy = sheet.economy ?? {};
    number("GDP", economy.gdp, euros);
    number("GDP/capita", economy.gdpPerCapita, euros);
    number("GDP growth", economy.gdpGrowth, percent);
    number("Inflation", economy.inflation, percent);
    number("Unemployment", economy.unemployment, percent);
    number("Public debt", economy.publicDebt, percent);
    number("Budget balance", economy.budgetBalance, percent);
    for (const { key, label } of DEFAULT_STAT_INDEX_ROWS) number(label, sheet.indices?.[key], score);
}

function visibleStats(state, definition) {
    const rows = new Map();
    const add = (label, value, id = label) => {
        if (value !== "" && value != null) rows.set(id, { label, value: String(value) });
    };
    if (livesAsPerson(state.world)) personal(state, add);
    else national(state, definition, add);
    return rows;
}

// Use the same direction for a turn's results and for previewing a return.
// Compare displayed values, so rounding or reordering a list is not a change.
export function roundStatChanges(fromState, toState, definition) {
    const from = visibleStats(fromState, definition);
    const to = visibleStats(toState, definition);
    const changes = [];
    for (const id of new Set([...from.keys(), ...to.keys()])) {
        const before = from.get(id)?.value ?? "—";
        const after = to.get(id)?.value ?? "—";
        if (before !== after) changes.push({ label: (to.get(id) ?? from.get(id)).label, before, after });
    }
    return changes;
}
