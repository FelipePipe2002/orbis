/*! Open Historia — the world on 15 July 2026, as a scenario's data © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Alliances and unions, treaties, relations, wars and open crises as they stood
// on 15 July 2026, for a scenario on the Modern Day map. Data of one scenario:
// the game never reads this file. scripts/presets/enrich-scenario.mjs puts it
// into a scenario's bundle; countries are named as that map names them.
//
// Checked against the news and the organisations' own pages in December 2026.
// Two seats have no answer in the sources and are set as a judgement: Saudi
// Arabia in BRICS (invited, takes part, never formally accepted) is a
// participant, and Armenia in the CSTO (froze its own part in 2024) is suspended.

export const startDate = "2026-07-15";
export { almanac, lands } from "./modern-day-2026.almanac.mjs";
export { legislatures } from "./modern-day-2026.legislatures.mjs";

const seats = (names, more = {}) => names.split(",").map((name) => ({ polity: name.trim(), status: "member", role: "member", ...more }));
const since = (date, names) => seats(names, { sinceDate: date });
const rule = (type, threshold, extra = {}) => ({ votingRule: { type, threshold, quorum: 0.5, abstentionPolicy: "exclude", eligibleStatuses: ["member"], ...extra } });
const consensus = rule("consensus", 1);
const majority = rule("simple-majority", 0.5);

// The five seats change as a cohort. The two outgoing and incoming Western
// European members are paired alphabetically for the game's membership ledger.
// https://research.un.org/en/unmembers/scmembers
// https://www.consilium.europa.eu/en/council-eu/presidency-council-eu/list-of-presidencies-of-the-council-of-the-european-union/
// https://www.gov.uk/government/news/prime-minister-putting-british-values-back-on-the-world-stage-as-he-heads-to-g20-in-miami
// https://www.consilium.europa.eu/en/meetings/international-summit/2026/12/14-15/
const presidency = ["Ireland", "Lithuania", "Greece", "Italy", "Latvia", "Luxembourg", "Netherlands", "Slovakia", "Malta"];
export const rotatingSeats = [
  { institutionId: "group-of-twenty", date: "2026-12-15", kind: "chair", from: "United States", to: "United Kingdom" },
  ...[["Denmark", "Austria"], ["Greece", "Portugal"], ["Pakistan", "Kyrgyzstan"], ["Panama", "Trinidad and Tobago"], ["Somalia", "Zimbabwe"]]
    .map(([from, to]) => ({ institutionId: "united-nations-security-council", date: "2027-01-01", kind: "seat", from, to })),
  ...presidency.slice(1).map((to, i) => ({
    institutionId: "european-union", kind: "chair", from: presidency[i], to,
    date: `${2027 + Math.floor(i / 2)}-${i % 2 ? "07" : "01"}-01`,
  })),
];

export const institutions = [
  { id: "nato", name: "North Atlantic Treaty Organization", shortName: "NATO", aliases: ["OTAN", "North Atlantic Alliance"], kind: "security_alliance", badgeKey: "nato", priority: 100, foundedDate: "1949-04-04", charter: consensus,
    note: "An attack on one is an attack on all. The July 2026 summit in Ankara reaffirmed it and promised Ukraine 70 billion euros for the year, without an American share.",
    members: [...since("1949-04-04", "Belgium, Canada, Denmark, France, Iceland, Italy, Luxembourg, Netherlands, Norway, Portugal, United Kingdom, United States"), ...since("1952-02-18", "Greece, Turkey"), ...since("1955-05-06", "Germany"), ...since("1982-05-30", "Spain"), ...since("1999-03-12", "Czech Republic, Hungary, Poland"),
      ...since("2004-03-29", "Bulgaria, Estonia, Latvia, Lithuania, Romania, Slovakia, Slovenia"), ...since("2009-04-01", "Albania, Croatia"), ...since("2017-06-05", "Montenegro"), ...since("2020-03-27", "Macedonia"), ...since("2023-04-04", "Finland"), ...since("2024-03-07", "Sweden")], leaders: ["United States"] },
  { id: "european-union", name: "European Union", shortName: "EU", kind: "political_union", badgeKey: "eu", priority: 95, foundedDate: "1993-11-01", charter: rule("qualified-majority", 0.55),
    members: [...since("1993-11-01", "Belgium, Denmark, France, Germany, Greece, Italy, Luxembourg, Netherlands, Portugal, Spain"), ...seats("Ireland", { role: "leader", sinceDate: "1993-11-01" }), ...since("1995-01-01", "Austria, Finland, Sweden"), ...since("2004-05-01", "Cyprus, Czech Republic, Estonia, Hungary, Latvia, Lithuania, Malta, Poland, Slovakia, Slovenia"), ...since("2007-01-01", "Bulgaria, Romania"), ...since("2013-07-01", "Croatia"),
      ...seats("Albania, Bosnia and Herzegovina, Georgia, Macedonia, Moldova, Montenegro, Serbia, Turkey, Ukraine", { status: "candidate" })], leaders: ["Germany", "France"] },
  { id: "united-nations-security-council", name: "United Nations Security Council", shortName: "UNSC", aliases: ["UN", "United Nations"], kind: "international_organization", badgeKey: "un", priority: 90, foundedDate: "1945-10-24",
    charter: rule("qualified-majority", 0.6, { vetoPolities: ["China", "France", "Russia", "United Kingdom", "United States"], negativeVoteIsVeto: true }), note: "The Council of 2026: five permanent seats with a veto, ten elected ones.",
    members: [...since("1945-10-24", "China, France, Russia, United Kingdom, United States"), ...since("2025-01-01", "Denmark, Greece, Pakistan, Panama, Somalia"), ...since("2026-01-01", "Bahrain, Colombia, DR Congo, Latvia, Liberia")], leaders: ["China", "France", "Russia", "United Kingdom", "United States"] },
  { id: "collective-security-treaty-organization", name: "Collective Security Treaty Organization", shortName: "CSTO", kind: "security_alliance", badgeKey: "csto", priority: 88, foundedDate: "2002-10-07", charter: consensus, note: "Armenia froze its part in 2024 and says that it may leave.",
    members: [...since("2002-10-07", "Belarus, Kazakhstan, Kyrgyzstan, Russia, Tajikistan"), ...seats("Armenia", { status: "suspended", sinceDate: "2002-10-07" })], leaders: ["Russia"] },
  { id: "alliance-of-sahel-states", name: "Alliance of Sahel States", shortName: "AES", kind: "security_alliance", priority: 60, foundedDate: "2023-09-16", charter: consensus, members: since("2023-09-16", "Mali, Burkina Faso, Niger") },
  { id: "eurasian-economic-union", name: "Eurasian Economic Union", shortName: "EAEU", kind: "economic_union", priority: 66, foundedDate: "2015-01-01", charter: consensus, members: [...since("2015-01-01", "Armenia, Belarus, Kazakhstan, Kyrgyzstan, Russia"), ...seats("Cuba, Iran, Uzbekistan", { status: "observer" })], leaders: ["Russia"] },
  { id: "commonwealth-of-independent-states", name: "Commonwealth of Independent States", shortName: "CIS", kind: "regional_bloc", badgeKey: "cis", priority: 50, foundedDate: "1991-12-08", charter: consensus, members: [...since("1991-12-21", "Armenia, Azerbaijan, Belarus, Kazakhstan, Kyrgyzstan, Russia, Tajikistan, Uzbekistan"), ...seats("Turkmenistan", { status: "associate" })], leaders: ["Russia"] },
  { id: "shanghai-cooperation-organisation", name: "Shanghai Cooperation Organisation", shortName: "SCO", kind: "regional_bloc", badgeKey: "sco", priority: 78, foundedDate: "2001-06-15", charter: consensus,
    members: [...since("2001-06-15", "China, Kazakhstan, Kyrgyzstan, Russia, Tajikistan, Uzbekistan"), ...since("2017-06-09", "India, Pakistan"), ...since("2023-07-04", "Iran"), ...since("2024-07-04", "Belarus")], leaders: ["China", "Russia"] },
  { id: "brics", name: "BRICS", shortName: "BRICS", kind: "consultative_group", badgeKey: "brics", priority: 80, foundedDate: "2009-06-16", charter: consensus, note: "India holds the chair in 2026; the summit is due in New Delhi in September.",
    members: [...since("2009-06-16", "Brazil, China, India, Russia"), ...since("2010-12-24", "South Africa"), ...since("2024-01-01", "Egypt, Ethiopia, Iran, United Arab Emirates"), ...since("2025-01-06", "Indonesia"), ...seats("Saudi Arabia", { status: "participant" })], leaders: ["China", "India"] },
  { id: "group-of-seven", name: "Group of Seven", shortName: "G7", kind: "consultative_group", priority: 82, foundedDate: "1975-11-15", charter: consensus, members: since("1976-06-27", "Canada, France, Germany, Italy, Japan, United Kingdom, United States") },
  { id: "group-of-twenty", name: "Group of Twenty", shortName: "G20", kind: "consultative_group", priority: 72, foundedDate: "1999-09-26", charter: consensus, note: "The United States holds the chair in 2026.",
    members: since("1999-09-26", "Argentina, Australia, Brazil, Canada, China, France, Germany, India, Indonesia, Italy, Japan, Mexico, Russia, Saudi Arabia, South Africa, South Korea, Turkey, United Kingdom, United States").map((seat) => seat.polity === "United States" ? { ...seat, role: "leader" } : seat) },
  { id: "aukus", name: "AUKUS", shortName: "AUKUS", kind: "consultative_group", priority: 64, foundedDate: "2021-09-15", charter: consensus, members: since("2021-09-15", "Australia, United Kingdom, United States"), note: "Nuclear submarines for Australia, and shared military technology." },
  { id: "quad", name: "Quadrilateral Security Dialogue", shortName: "Quad", kind: "consultative_group", priority: 58, foundedDate: "2007-05-25", charter: consensus, members: since("2017-11-12", "Australia, India, Japan, United States") },
  { id: "association-of-southeast-asian-nations", name: "Association of Southeast Asian Nations", shortName: "ASEAN", kind: "regional_bloc", badgeKey: "asean", priority: 76, foundedDate: "1967-08-08", charter: consensus,
    members: [...since("1967-08-08", "Indonesia, Malaysia, Philippines, Singapore, Thailand"), ...since("1984-01-07", "Brunei"), ...since("1995-07-28", "Vietnam"), ...since("1997-07-23", "Laos, Myanmar"), ...since("1999-04-30", "Cambodia"), ...since("2025-10-26", "East Timor")] },
  { id: "cptpp", name: "Comprehensive and Progressive Trans-Pacific Partnership", shortName: "CPTPP", kind: "economic_union", priority: 60, foundedDate: "2018-12-30", charter: consensus, members: [...since("2018-12-30", "Australia, Brunei, Canada, Chile, Japan, Malaysia, Mexico, New Zealand, Peru, Singapore, Vietnam"), ...since("2024-12-15", "United Kingdom")] },
  { id: "united-states-mexico-canada-agreement", name: "United States-Mexico-Canada Agreement", shortName: "USMCA", kind: "economic_union", priority: 62, foundedDate: "2020-07-01", charter: consensus, note: "Its first joint review fell due on 1 July 2026.", members: since("2020-07-01", "Canada, Mexico, United States"), leaders: ["United States"] },
  { id: "mercosur", name: "Southern Common Market", shortName: "Mercosur", aliases: ["Mercosul"], kind: "economic_union", badgeKey: "mercosur", priority: 70, foundedDate: "1991-03-26", charter: consensus, note: "Uruguay took over the presidency on 1 July 2026. The trade agreement with the European Union applies provisionally since 1 May; its quotas are not shared out yet.",
    members: [...since("1991-03-26", "Argentina, Brazil, Paraguay, Uruguay"), ...since("2024-07-08", "Bolivia"), ...seats("Venezuela", { status: "suspended", sinceDate: "2012-07-31" }), ...seats("Chile, Colombia, Ecuador, Guyana, Panama, Peru, Suriname", { status: "associate" })], leaders: ["Brazil", "Argentina"] },
  { id: "pacific-alliance", name: "Pacific Alliance", shortName: "Pacific Alliance", kind: "regional_bloc", priority: 48, foundedDate: "2011-04-28", charter: consensus, members: since("2011-04-28", "Chile, Colombia, Mexico, Peru") },
  { id: "organization-of-american-states", name: "Organization of American States", shortName: "OAS", kind: "international_organization", priority: 56, foundedDate: "1948-04-30", charter: majority,
    members: seats("Antigua and Barbuda, Argentina, Bahamas, Barbados, Belize, Bolivia, Brazil, Canada, Chile, Colombia, Costa Rica, Dominica, Dominican Republic, Ecuador, El Salvador, Grenada, Guatemala, Guyana, Haiti, Honduras, Jamaica, Mexico, Panama, Paraguay, Peru, Saint Kitts and Nevis, Saint Lucia, Saint Vincent and the Grenadines, Suriname, Trinidad and Tobago, United States, Uruguay") },
  { id: "african-union", name: "African Union", shortName: "AU", kind: "political_union", badgeKey: "au", priority: 74, foundedDate: "2002-07-09", charter: rule("two-thirds", 0.667),
    members: [...seats("Algeria, Angola, Benin, Botswana, Burundi, Cameroon, Cape Verde, Central African Republic, Chad, Comoros, DR Congo, Djibouti, Egypt, Equatorial Guinea, Eritrea, Ethiopia, Gabon, Gambia, Ghana, Guinea, Ivory Coast, Kenya, Lesotho, Liberia, Libya, Malawi, Mauritania, Mauritius, Morocco, Mozambique, Namibia, Nigeria, Republic of the Congo, Rwanda, Senegal, Seychelles, Sierra Leone, Somalia, South Africa, South Sudan, Swaziland, São Tomé and Príncipe, Tanzania, Togo, Tunisia, Uganda, Western Sahara, Zambia, Zimbabwe"),
      ...seats("Burkina Faso, Guinea-Bissau, Madagascar, Mali, Niger, Sudan", { status: "suspended" })] },
  { id: "economic-community-of-west-african-states", name: "Economic Community of West African States", shortName: "ECOWAS", kind: "economic_union", priority: 64, foundedDate: "1975-05-28", charter: consensus, note: "Mali, Burkina Faso and Niger left on 29 January 2025.",
    members: [...since("1975-05-28", "Benin, Gambia, Ghana, Guinea, Ivory Coast, Liberia, Nigeria, Senegal, Sierra Leone, Togo"), ...since("1977-01-01", "Cape Verde"), ...seats("Guinea-Bissau", { status: "suspended" })], leaders: ["Nigeria"] },
  { id: "east-african-community", name: "East African Community", shortName: "EAC", kind: "economic_union", priority: 54, foundedDate: "2000-07-07", charter: consensus, members: [...since("2000-07-07", "Kenya, Tanzania, Uganda"), ...since("2007-07-01", "Burundi, Rwanda"), ...since("2016-04-15", "South Sudan"), ...since("2022-07-11", "DR Congo"), ...since("2024-03-04", "Somalia")] },
  { id: "southern-african-development-community", name: "Southern African Development Community", shortName: "SADC", kind: "regional_bloc", priority: 54, foundedDate: "1992-08-17", charter: consensus, members: seats("Angola, Botswana, Comoros, DR Congo, Lesotho, Madagascar, Malawi, Mauritius, Mozambique, Namibia, Seychelles, South Africa, Swaziland, Tanzania, Zambia, Zimbabwe") },
  { id: "gulf-cooperation-council", name: "Gulf Cooperation Council", shortName: "GCC", kind: "regional_bloc", badgeKey: "gcc", priority: 74, foundedDate: "1981-05-25", charter: consensus, members: since("1981-05-25", "Bahrain, Kuwait, Oman, Qatar, Saudi Arabia, United Arab Emirates"), leaders: ["Saudi Arabia"] },
  { id: "league-of-arab-states", name: "League of Arab States", shortName: "Arab League", kind: "international_organization", badgeKey: "arab-league", priority: 68, foundedDate: "1945-03-22", charter: majority,
    members: seats("Algeria, Bahrain, Comoros, Djibouti, Egypt, Iraq, Jordan, Kuwait, Lebanon, Libya, Mauritania, Morocco, Oman, Palestine, Qatar, Saudi Arabia, Somalia, Sudan, Syria, Tunisia, United Arab Emirates, Yemen") },
  { id: "opec", name: "Organization of the Petroleum Exporting Countries", shortName: "OPEC", kind: "consultative_group", badgeKey: "opec", priority: 72, foundedDate: "1960-09-14", charter: consensus, note: "The United Arab Emirates left on 1 May 2026, after 59 years.", members: seats("Algeria, Equatorial Guinea, Gabon, Iran, Iraq, Kuwait, Libya, Nigeria, Republic of the Congo, Saudi Arabia, Venezuela"), leaders: ["Saudi Arabia"] },
  { id: "organization-of-turkic-states", name: "Organization of Turkic States", shortName: "OTS", kind: "consultative_group", priority: 46, foundedDate: "2009-10-03", charter: consensus, members: [...seats("Azerbaijan, Kazakhstan, Kyrgyzstan, Turkey, Uzbekistan"), ...seats("Hungary, Northern Cyprus, Turkmenistan", { status: "observer" })], leaders: ["Turkey"] },
  { id: "visegrad-group", name: "Visegrád Group", shortName: "V4", kind: "consultative_group", badgeKey: "visegrad", priority: 40, foundedDate: "1991-02-15", charter: consensus, members: since("1991-02-15", "Czech Republic, Hungary, Poland, Slovakia") },
];

const treaty = (type, startedDate, title, parties, terms, extra = {}) => ({ type, startedDate, title, parties: parties.split(",").map((name) => name.trim()), terms, status: "active", ...extra });
export const agreements = [
  treaty("guarantee", "1960-01-19", "Treaty of Mutual Cooperation and Security", "United States, Japan", "The United States defends Japan and keeps bases there.", { guarantor: "United States", beneficiary: "Japan" }),
  treaty("mutual_defense", "1953-10-01", "Mutual Defense Treaty between the United States and South Korea", "United States, South Korea", "Each comes to the other's defence in the Pacific; American troops are stationed in South Korea."),
  treaty("mutual_defense", "1951-08-30", "Mutual Defense Treaty between the United States and the Philippines", "United States, Philippines", "Each comes to the other's defence in the Pacific, the South China Sea included."),
  treaty("mutual_defense", "1951-09-01", "ANZUS Treaty", "United States, Australia", "Each acts to meet an attack on the other in the Pacific."),
  treaty("mutual_defense", "1961-07-11", "Sino-North Korean Treaty of Friendship and Mutual Assistance", "China, North Korea", "Each comes to the other's aid if it is attacked."),
  treaty("mutual_defense", "2024-06-19", "Comprehensive Strategic Partnership between Russia and North Korea", "Russia, North Korea", "Each gives the other military help at once if it is attacked. North Korean troops and shells have served Russia's war in Ukraine."),
  treaty("mutual_defense", "2025-09-17", "Strategic Mutual Defence Agreement", "Saudi Arabia, Pakistan", "An attack on one is an attack on both."),
  treaty("alliance", "1999-12-08", "Union State of Russia and Belarus", "Russia, Belarus", "A common defence; Russian tactical nuclear weapons are stationed in Belarus."),
  treaty("alliance", "2014-11-24", "Treaty on Alliance between Russia and Abkhazia", "Russia, Abkhazia", "Russia guards Abkhazia's borders and pays most of its budget."),
  treaty("alliance", "2015-03-18", "Treaty on Alliance between Russia and South Ossetia", "Russia, South Ossetia", "Russia guards South Ossetia's borders and pays most of its budget."),
  treaty("alliance", "2021-06-15", "Shusha Declaration", "Turkey, Azerbaijan", "Each helps the other if a third state threatens it."),
  treaty("friendship_consultation", "2025-01-17", "Comprehensive Strategic Partnership between Russia and Iran", "Russia, Iran", "Neither helps an attacker of the other. It holds no duty to come to its defence."),
  treaty("friendship_consultation", "1971-04-16", "Five Power Defence Arrangements", "Australia, Malaysia, New Zealand, Singapore, United Kingdom", "The five consult if Malaysia or Singapore is attacked."),
  treaty("friendship_consultation", "2020-09-15", "Abraham Accords", "Israel, United Arab Emirates, Bahrain, Morocco, Kazakhstan", "Full diplomatic relations with Israel, under American patronage."),
  treaty("military_cooperation", "2016-09-14", "United States military aid to Israel", "United States, Israel", "38 billion dollars of military aid from 2019 to 2028."),
  treaty("military_cooperation", "1979-04-10", "Taiwan Relations Act", "United States, Taiwan", "The United States sells Taiwan arms to defend itself, and leaves open whether it would fight for it."),
  treaty("military_cooperation", "2025-01-16", "One Hundred Year Partnership", "United Kingdom, Ukraine", "British military support for Ukraine of at least three billion pounds a year."),
  treaty("peace_settlement", "1979-03-26", "Egypt-Israel Peace Treaty", "Egypt, Israel", "Peace, with a Sinai that holds few troops."),
  treaty("peace_settlement", "1994-10-26", "Israel-Jordan Peace Treaty", "Israel, Jordan", "Peace and settled borders."),
  treaty("peace_settlement", "1984-11-29", "Treaty of Peace and Friendship between Argentina and Chile", "Argentina, Chile", "It settled the Beagle Channel and binds both to settle disputes without force."),
  treaty("peace_settlement", "2025-12-04", "Washington Accords", "DR Congo, Rwanda", "Rwanda withdraws its troops and both stop helping armed groups. The M23 did not sign, and the fighting goes on."),
  treaty("other", "1953-07-27", "Korean Armistice Agreement", "North Korea, China, United States", "A ceasefire without a peace."),
  treaty("other", "1991-07-18", "Agreement on the Exclusively Peaceful Use of Nuclear Energy", "Argentina, Brazil", "Each inspects the other's nuclear installations through a common agency."),
  treaty("other", "2025-08-08", "Washington Declaration of Armenia and Azerbaijan", "Armenia, Azerbaijan, United States", "The peace treaty is initialled, and a transit route across southern Armenia is to be built with American capital."),
  treaty("other", "2025-12-27", "Thai-Cambodian Ceasefire", "Thailand, Cambodia", "Troops stay where they stood. The border crossings are closed, and incidents go on."),
  treaty("other", "1960-09-19", "Indus Waters Treaty", "India, Pakistan", "It shares out the rivers of the Indus. India holds it in abeyance since April 2025.", { status: "suspended" }),
  treaty("other", "2026-06-17", "Memorandum of Understanding between the United States and Iran", "United States, Iran", "It was to end the war and reopen the Strait of Hormuz. It fell apart within three weeks.", { status: "suspended" }),
  treaty("trade_economic", "2015-04-20", "China-Pakistan Economic Corridor", "China, Pakistan", "Chinese roads, power plants and a port at Gwadar."),
  treaty("trade_economic", "2025-04-30", "United States-Ukraine Reconstruction Investment Fund", "United States, Ukraine", "A shared fund fed by new Ukrainian mines and wells."),
  treaty("trade_economic", "2026-02-05", "Agreement on Reciprocal Trade between Argentina and the United States", "Argentina, United States", "Both cut hundreds of tariffs."),
  treaty("trade_economic", "2026-05-01", "EU-Mercosur Interim Trade Agreement", "Argentina, Brazil, Paraguay, Uruguay, Germany, France, Italy, Spain, Netherlands, Poland, Portugal, Belgium", "Between all of Mercosur and all of the European Union. It applies provisionally while the European Court of Justice examines it."),
];

// "one other score", by the first country of each line.
const pairs = (text) => text.trim().split("\n").flatMap((line) => { const [one, rest] = line.split(":").map((part) => part.trim()); return rest.split(",").map((entry) => { const [, b, score] = /^\s*(.+?)\s+(-?\d+)\s*$/.exec(entry); return { a: one, b, score: Number(score) }; }); });
export const relations = pairs(`
United States: Russia -35, China -30, United Kingdom 50, Canada 5, France 25, Germany 25, Denmark -5, Mexico 10, Brazil -10, Cuba -85, Iran -95, Israel 80, Saudi Arabia 65, United Arab Emirates 65, Qatar 60, Turkey 45, India 25, Pakistan 40, Japan 65, South Korea 60, Taiwan 45, Philippines 65, North Korea -45, Ukraine 20, Poland 60, Spain -10, Italy 45, South Africa -50, Syria 30, Australia 60, Venezuela 10, Nicaragua -60, Vietnam 25, Egypt 50
Argentina: United States 75, Israel 75, Brazil 15, Paraguay 60, Uruguay 35, Chile 50, Bolivia 30, China 20, United Kingdom 5, Venezuela -25, Iran -65, Italy 60, Ukraine 45, Cuba -45, Spain 0, Peru 30, Mexico -10
Russia: Ukraine -100, Belarus 85, China 70, India 55, Iran 50, North Korea 80, Turkey 20, Germany -75, France -65, United Kingdom -80, Poland -80, Finland -65, Estonia -80, Latvia -80, Lithuania -80, Kazakhstan 45, Armenia -10, Azerbaijan -25, Moldova -60, Serbia 45, Japan -45, Mali 60, Burkina Faso 60, Niger 55, Cuba 45
China: Taiwan -75, Japan -55, Philippines -50, India -5, Pakistan 80, North Korea 55, South Korea 20, Brazil 50, Iran 45, Kazakhstan 55, Cambodia 65, Myanmar 45, Germany 10, Lithuania -30
Israel: Iran -100, Lebanon -60, Syria -35, Turkey -60, Egypt 5, Jordan 5, Saudi Arabia -5, Palestine -95, United Arab Emirates 45, Spain -50, Ireland -50, South Africa -60
Iran: Saudi Arabia -25, United Arab Emirates -55, Bahrain -55, Kuwait -40, Iraq 40
Saudi Arabia: United Arab Emirates -20, Pakistan 80, Egypt 50, Qatar 50, Turkey 40
Turkey: Syria 65, Greece -15, Azerbaijan 85, Cyprus -60, Armenia 5
India: Pakistan -80, Bangladesh -20, Afghanistan 35
Pakistan: Afghanistan -80
South Korea: North Korea -65, Japan 45
Thailand: Cambodia -65
Japan: Australia 65, Philippines 60, North Korea -65
Armenia: Azerbaijan 5
Ethiopia: Eritrea -60, Egypt -50
Sudan: United Arab Emirates -70, Egypt 50, Chad -50
DR Congo: Rwanda -65, Burundi 55
Rwanda: Burundi -60
Algeria: Morocco -65, Mali -55, France -35
France: Germany 65, United Kingdom 55, Ukraine 75, Mali -70, Niger -65, Burkina Faso -65
Mali: Burkina Faso 80, Niger 80
Nigeria: Niger -30
Ukraine: Germany 75, United Kingdom 85, Poland 45, Hungary 0
Serbia: Kosovo -60
Belarus: Poland -60, Lithuania -60
Moldova: Transnistria -50
Georgia: Abkhazia -80, South Ossetia -80
Venezuela: Guyana -50
Brazil: Uruguay 60, Paraguay 35
Chile: Bolivia 5
Ecuador: Colombia -40, Mexico -45
Haiti: Dominican Republic -45
`);

export const wars = [
  { ref: "war-ukraine", title: "Russo-Ukrainian War", status: "active", sideA: ["Russia"], sideB: ["Ukraine"], startedDate: "2022-02-24", note: "A war of attrition in its fifth year. The front hardly moves; both strike cities and energy works far behind it. No talks are in sight.",
    assessment: { pressure: 90, momentum: 60, state: "Russia holds Crimea and most of the Donbas and presses on slowly at great cost, its advance halved in the first half of 2026. Both sides strike each other's cities and power stations, and the Kremlin sees no talks soon." } },
  { ref: "war-iran", title: "Iran War", status: "active", sideA: ["United States", "Israel"], sideB: ["Iran"], startedDate: "2026-02-28", note: "Air and sea war. The understanding of 17 June broke down in July: strikes on southern Iran, attacks on tankers, an American blockade.",
    assessment: { pressure: 90, momentum: 68, state: "The understanding of 17 June has collapsed. American aircraft have struck southern Iran again after drone attacks on tankers, and since mid-July the American navy blockades Iran's ports once more." } },
];

// Who governs, who does not and how the voters lean, where the figures were to be
// had: the seats of July 2026 and the polls of that month (Spain: of the
// spring). Elsewhere the game compiles a country's parties when it is asked to.
const party = (id, name, leader, ideologyFamily, ideology, seats, percent, color, more = {}) => ({ id, name, leader, ideologyFamily, ideology, subideology: ideology, seats, support: { percent }, color, ...more });
const country = (government, ruling, beside, parties) => ({
  government: { ...government, rulingPartyIds: ruling, coalitionPartyIds: beside, rulingParties: ruling.map((id) => parties.find((entry) => entry.id === id).name), coalition: beside.map((id) => parties.find((entry) => entry.id === id).name) },
  parties: parties.map((entry) => ({ ...entry, role: ruling.includes(entry.id) ? "governing" : beside.includes(entry.id) ? "coalition" : "opposition" })), powerBlocs: [],
});
export const politics = {
  // (The PRO votes with the government in Congress; it holds no ministry.)
  Argentina: country({ form: "Federal presidential republic", headOfState: "Javier Milei", legislature: "Chamber of Deputies", legislatureSeats: 257, nextElection: "2027-10-24" }, ["la-libertad-avanza"], ["pro"], [
    party("la-libertad-avanza", "La Libertad Avanza", "Javier Milei", "marketLiberalism", "Libertarianism", 95, 35, "#ffb74d", { shortName: "LLA" }), party("pro", "Propuesta Republicana", "Mauricio Macri", "marketLiberalism", "Liberal Conservatism", 12, 5, "#f2e15a", { shortName: "PRO" }),
    party("fuerza-patria", "Fuerza Patria", "Axel Kicillof", "socialDemocracy", "Left Nationalism", 93, 33, "#5aa9e6", { shortName: "FP" }), party("provincias-unidas", "Provincias Unidas", "Juan Schiaretti", "socialLiberalism", "Centrism", 18, 8, "#e8804a", { shortName: "PU" }),
    party("union-civica-radical", "Unión Cívica Radical", "Leonel Chiarella", "socialLiberalism", "Social Liberalism", 6, 4, "#d0433b", { shortName: "UCR" }), party("frente-de-izquierda", "Frente de Izquierda", "Myriam Bregman", "radicalSocialism", "Broad Communism", 4, 5, "#b3261e", { shortName: "FIT-U" }),
    party("provincial-parties", "Provincial parties", "", "socialLiberalism", "Centrism", 29, 10, "#8d99a6"),
  ]),
  "United States": country({ form: "Federal presidential republic", headOfState: "Donald Trump", legislature: "House of Representatives", legislatureSeats: 435, nextElection: "2026-11-03 (midterm: the House and a third of the Senate)" }, ["republican-party"], [], [
    party("republican-party", "Republican Party", "Donald Trump", "nationalPopulism", "National Conservatism", 220, 44, "#d0433b", { shortName: "GOP" }), party("democratic-party", "Democratic Party", "Hakeem Jeffries", "socialLiberalism", "Social Liberalism", 215, 49, "#3f7fd0"),
  ]),
  "United Kingdom": country({ form: "Parliamentary monarchy", headOfState: "Charles III", headOfGovernment: "Keir Starmer", legislature: "House of Commons", legislatureSeats: 650, nextElection: "2029-08-15 at the latest" }, ["labour"], [], [
    party("labour", "Labour Party", "Keir Starmer", "socialDemocracy", "Social Democracy", 403, 22, "#d0433b", { shortName: "Labour" }), party("conservatives", "Conservative Party", "Kemi Badenoch", "socialConservatism", "Liberal Conservatism", 116, 20, "#3f7fd0"),
    party("reform-uk", "Reform UK", "Nigel Farage", "nationalPopulism", "National Populism", 8, 24, "#12b6cf"), party("liberal-democrats", "Liberal Democrats", "Ed Davey", "socialLiberalism", "Social Liberalism", 72, 12, "#faa61a"),
    party("greens", "Green Party", "Zack Polanski", "radicalSocialism", "Eco-Socialism", 5, 14, "#4caf50"), party("snp", "Scottish National Party", "John Swinney", "socialDemocracy", "Left Nationalism", 9, 3, "#fdf38e", { shortName: "SNP" }),
  ]),
  Germany: country({ form: "Federal parliamentary republic", headOfState: "Frank-Walter Steinmeier", headOfGovernment: "Friedrich Merz", legislature: "Bundestag", legislatureSeats: 630, nextElection: "2029-02-25" }, ["cdu-csu"], ["spd"], [
    party("cdu-csu", "CDU/CSU", "Friedrich Merz", "socialConservatism", "Christian Democracy", 208, 21, "#222222"), party("spd", "Social Democratic Party", "Lars Klingbeil", "socialDemocracy", "Social Democracy", 120, 13, "#d0433b", { shortName: "SPD" }),
    party("afd", "Alternative for Germany", "Alice Weidel", "nationalPopulism", "National Conservatism", 151, 27, "#12a5e0", { shortName: "AfD" }), party("die-gruenen", "Alliance 90/The Greens", "Franziska Brantner", "socialLiberalism", "Progressive Democracy", 85, 13, "#4caf50", { shortName: "Greens" }),
    party("die-linke", "The Left", "Heidi Reichinnek", "socialDemocracy", "Democratic Socialism", 64, 12, "#b0166d"),
  ]),
  Spain: country({ form: "Parliamentary monarchy", headOfState: "Felipe VI", headOfGovernment: "Pedro Sánchez", legislature: "Congress of Deputies", legislatureSeats: 350, nextElection: "2027-08-22 at the latest" }, ["psoe"], ["sumar"], [
    party("psoe", "Spanish Socialist Workers' Party", "Pedro Sánchez", "socialDemocracy", "Social Democracy", 120, 27, "#d0433b", { shortName: "PSOE" }), party("sumar", "Sumar", "Yolanda Díaz", "radicalSocialism", "Eco-Socialism", 27, 6, "#e0457b"),
    party("pp", "People's Party", "Alberto Núñez Feijóo", "socialConservatism", "Christian Democracy", 137, 31, "#3f7fd0", { shortName: "PP" }), party("vox", "Vox", "Santiago Abascal", "nationalPopulism", "National Conservatism", 33, 18, "#63be21"),
    party("junts", "Junts per Catalunya", "Carles Puigdemont", "marketLiberalism", "National Liberalism", 7, 2, "#12c2b0"), party("erc", "Republican Left of Catalonia", "Oriol Junqueras", "socialDemocracy", "Left Nationalism", 7, 2, "#f2c94c", { shortName: "ERC" }),
  ]),
};

// The front as it stands: both sides dug in along a line that hardly moves. As
// many formations as the two have in the field beside each other, Russia with more.
export const fronts = [
  { name: "Ukrainian Front", sides: [["Russia"], ["Ukraine"]], war: true, troops: [70, 60], stance: ["dig in", "dig in"], generals: [[], []] },
];

const crisis = (ref, processKind, title, participants, pressure, momentum, startedDate, state) => ({ ref, processKind, title, participants: participants.split(",").map((name) => name.trim()), pressure, momentum, startedDate, state });
export const crises = [
  crisis("hormuz", "economy", "The Closed Strait of Hormuz", "Iran, Saudi Arabia, United Arab Emirates, Kuwait, Qatar, Iraq", 85, 65, "2026-03-01", "Iran claims the right to decide who passes the Strait of Hormuz. Few tankers dare it, the Gulf's oil and gas pile up behind it, and fuel and fertiliser are dear everywhere."),
  crisis("gaza", "security", "Gaza after the Ceasefire", "Israel, Palestine, Egypt, Qatar", 75, 50, "2025-10-10", "The ceasefire of October 2025 holds in name. Hamas keeps its arms in part of Gaza, Israeli troops hold the rest, and nobody agrees who is to govern it."),
  crisis("lebanon", "security", "Israeli Troops in Southern Lebanon", "Israel, Lebanon, Syria", 75, 55, "2026-03-02", "Israeli forces stay in parts of southern Lebanon and beyond the Golan line. Beirut is torn over disarming Hezbollah, which refuses."),
  crisis("syria", "politics", "Syria's New Order", "Syria, Turkey, Israel", 60, 50, "2024-12-08", "The government of Ahmed al-Sharaa is taking the Kurdish-led forces of the north-east into its army under the deal of January 2026. The Druze south does not trust it, and Turkey and Israel pull in opposite directions."),
  crisis("sudan", "security", "Sudan's Civil War", "Sudan, Chad, Egypt, United Arab Emirates", 85, 55, "2023-04-15", "The army holds Khartoum and the east, the Rapid Support Forces hold Darfur. Millions have fled and famine spreads. Khartoum accuses the Emirates of arming its enemy."),
  crisis("durand", "security", "War along the Durand Line", "Pakistan, Afghanistan", 80, 60, "2026-02-27", "Pakistan bombs camps of the Pakistani Taliban inside Afghanistan, and both armies shell each other across the border. The truce made in March was never a real one."),
  crisis("indus", "diplomacy", "The Waters of the Indus", "India, Pakistan", 70, 40, "2025-04-23", "India has put the Indus treaty aside since the attack at Pahalgam and builds dams upstream. Trade, airspace and embassies stay closed after the clashes of May 2025."),
  crisis("kivu", "security", "The M23 in Eastern Congo", "DR Congo, Rwanda, Burundi", 75, 50, "2025-01-27", "The M23, which Rwanda backs, governs Goma and Bukavu and their mines. The accords of Washington are signed, and the front is where it was."),
  crisis("sahel", "security", "The Jihad in the Sahel", "Mali, Burkina Faso, Niger, Algeria", 72, 55, "2023-09-16", "Fighters linked to al-Qaeda cut Bamako's fuel roads and hold much of the countryside in three states whose officers rule with Russian help."),
  crisis("myanmar", "security", "Myanmar's Civil War", "Myanmar, China, Thailand", 65, 45, "2021-02-01", "After an election without an opposition the generals govern in civilian dress. Ethnic armies hold most of the borders, and China decides which of them get arms."),
  crisis("taiwan", "security", "Pressure on Taiwan", "China, Taiwan, Japan, United States", 72, 50, "2022-08-04", "Chinese ships and aircraft rehearse a blockade of Taiwan several times a year. Japan's government has said that it could not stand aside, and Beijing punishes it with trade."),
  crisis("scs", "security", "The Shoals of the South China Sea", "China, Philippines", 60, 50, "2023-08-05", "Chinese coast guards ram and hose Philippine boats at Scarborough and Second Thomas Shoal."),
  crisis("preah", "security", "The Thai-Cambodian Border", "Thailand, Cambodia", 65, 50, "2025-07-24", "Two short wars in 2025 left the border closed and mined. Nineteen explosions have been counted along it since April, and each side blames the other."),
  crisis("tariffs", "economy", "The Tariff Contest", "United States, China", 68, 55, "2025-02-01", "Tariffs, chips and rare earths are weapons for Washington and Beijing. A truce holds from month to month."),
  crisis("cuba", "economy", "The Oil Blockade of Cuba", "Cuba, United States, Mexico, Russia", 80, 60, "2026-02-01", "Since the United States stops tankers bound for Cuba, the island is without fuel. Its power grid failed again in the first week of July, and hospitals work by generator."),
  crisis("caracas", "politics", "Venezuela after Maduro", "Venezuela, United States, Colombia", 60, 50, "2026-01-03", "Delcy Rodríguez governs as acting president under an oil agreement with Washington. The opposition demands elections, and the army waits."),
  crisis("horn", "security", "Ethiopia's Way to the Sea", "Ethiopia, Eritrea, Egypt", 66, 50, "2023-10-13", "Ethiopia wants the port of Assab back. Both armies stand at the Eritrean border, and Egypt arms Ethiopia's neighbours."),
  crisis("rearm", "diplomacy", "Europe Arms without America", "Germany, France, United Kingdom, Poland, United States", 60, 50, "2025-02-12", "Washington pays nothing more for Ukraine and doubts the alliance aloud. Europe's governments promise five per cent of their output for defence and quarrel about who builds what."),
  crisis("korea", "security", "North Korea's Missiles", "North Korea, South Korea, Japan", 55, 40, "2022-01-05", "Pyongyang, richer and bolder by its pact with Russia, tests longer missiles and calls the South its enemy for good."),
  crisis("yerevan", "diplomacy", "Armenia Turns West", "Armenia, Russia, Azerbaijan", 52, 45, "2024-02-22", "Armenia has frozen its part in Russia's alliance and seeks Brussels and Washington. Its peace with Azerbaijan is initialled, not signed."),
  crisis("quotas", "economy", "Sharing Out the European Quotas", "Argentina, Brazil, Paraguay, Uruguay, France", 45, 50, "2026-05-01", "Mercosur sells to Europe under the new agreement, and its members cannot agree who gets how much of the beef quota. French farmers want the court to stop it all."),
  crisis("greenland", "diplomacy", "Greenland", "United States, Denmark", 45, 40, "2025-01-07", "Washington has more bases in Greenland by a new arrangement with Denmark, and does not hide that it wants the island."),
  crisis("knesset", "politics", "Israel Goes to the Polls", "Israel", 55, 60, "2026-05-20", "The Knesset is about to dissolve, and the election is set for 27 October. Benjamin Netanyahu's coalition trails, and neither camp has a majority."),
  crisis("planalto", "politics", "Brazil's Election", "Brazil", 55, 60, "2026-04-01", "Brazil votes on 4 October. President Lula seeks a fourth term against a right that is united by little but his defeat."),
  crisis("haiti", "security", "Gangs against the Haitian State", "Haiti, Dominican Republic", 60, 45, "2024-02-29", "Gangs hold most of Port-au-Prince. A new international force is arriving slowly, and the Dominican Republic deports Haitians by the thousand."),
  crisis("chainsaw", "politics", "Milei's Second Half", "Argentina", 50, 50, "2025-10-26", "Inflation is far down and industry and wages are weak. President Milei wants labour and tax reforms through Congress before the campaign of 2027, and leans on the United States for dollars."),
];

const event = (date, title, description, tags, ref = "") => ({ id: `prehistory-2026-${date}-${title.toLowerCase().replace(/[^a-z]+/g, "-").slice(0, 24)}`, date, title, description, importance: "major", kind: "world", tags, ...(ref ? { ref } : {}) });
export const events = [
  event("2025-10-10", "Ceasefire in Gaza", "After two years of war Israel and Hamas stopped fighting under an American plan. The living hostages came home. Israeli troops stayed in much of the strip, and who is to govern it was left open.", ["Diplomacy"], "e-gaza"),
  event("2025-12-04", "DR Congo and Rwanda Sign in Washington", "Félix Tshisekedi and Paul Kagame signed the Washington Accords. The M23, which holds Goma and Bukavu, was not a party to them.", ["Diplomacy"], "e-kivu"),
  event("2026-01-03", "American Troops Seize Nicolás Maduro", "An American raid took the Venezuelan president out of Caracas to stand trial for drug trafficking. Vice President Delcy Rodríguez became acting president and made an oil agreement with Washington.", ["Military"], "e-caracas"),
  event("2026-01-30", "Syria's Kurds Join the Army", "The Kurdish-led forces of the north-east agreed to become brigades of the Syrian army. Government troops entered Hasakah in the following days.", ["Politics"], "e-syria"),
  event("2026-02-05", "Argentina and the United States Cut Their Tariffs", "The two governments signed an agreement that cuts hundreds of tariffs. Argentine manufacturers, long protected, warned of closures.", ["Economy"], "e-chainsaw"),
  event("2026-02-27", "Pakistan Bombs Kabul", "After attacks by the Pakistani Taliban, Pakistan's air force struck Kabul and Kandahar. Fighting spread along the whole border.", ["Military"], "e-durand"),
  event("2026-02-28", "Ali Khamenei Killed in Strikes on Iran", "American and Israeli aircraft struck Iran's leadership, nuclear works and missile sites. The Supreme Leader died in Tehran. Iran fired on Israel and the Gulf states and closed the Strait of Hormuz.", ["Military"], "e-iran"),
  event("2026-03-08", "Mojtaba Khamenei Succeeds His Father", "Iran's clerics named the son of the slain Supreme Leader to follow him, in the middle of the war.", ["Politics"], "e-heir"),
  event("2026-04-12", "Viktor Orbán Loses Hungary", "After sixteen years in power Viktor Orbán lost the election to Péter Magyar, who promised to end the quarrel with Brussels.", ["Politics"]),
  event("2026-05-01", "The Emirates Leave OPEC", "The United Arab Emirates left the oil cartel after 59 years, to pump as much as they can once the strait is open. On the same day the trade agreement between the European Union and Mercosur began to apply.", ["Economy"], "e-opec"),
  event("2026-05-16", "Cuba Runs Out of Fuel", "Three months after the United States began to stop tankers bound for the island, Cuba had no oil left. Blackouts lasted for days.", ["Economy"], "e-cuba"),
  event("2026-06-17", "Washington and Tehran Reach an Understanding", "A memorandum was to end the war, lift the American blockade and reopen the Strait of Hormuz. The first tankers passed the next day.", ["Diplomacy"]),
  event("2026-07-01", "Uruguay Takes the Chair of Mercosur", "At a summit that Javier Milei stayed away from, Mercosur opened trade talks with Japan and failed to share out its European quotas.", ["Economy"], "e-quotas"),
  event("2026-07-08", "NATO Meets in Ankara as the Truce with Iran Breaks", "The allies reaffirmed their duty to defend each other and promised Ukraine 70 billion euros, without an American share. The same day American aircraft struck southern Iran after drones had hit three tankers.", ["Diplomacy", "Military"], "e-ankara"),
  event("2026-07-14", "The American Navy Blockades Iran Again", "After more attacks on ships in the Strait of Hormuz the United States restored its blockade of Iran's ports. Oil prices jumped, and mediators in the Gulf tried to save the understanding of June.", ["Military"], "e-blockade"),
];
// Which of them a war or a crisis came from.
export const sources = { "war-iran": ["e-iran", "e-heir", "e-ankara", "e-blockade"], hormuz: ["e-iran", "e-opec", "e-blockade"], gaza: ["e-gaza"], kivu: ["e-kivu"], caracas: ["e-caracas"], syria: ["e-syria"], chainsaw: ["e-chainsaw"], durand: ["e-durand"], cuba: ["e-cuba"], quotas: ["e-opec", "e-quotas"], rearm: ["e-ankara"] };
export const summary = "In July 2026 the war between the United States, Israel and Iran has flared up again and the Strait of Hormuz is all but closed. Russia's war in Ukraine goes on without talks. Europe arms, Washington and Beijing fight with tariffs, and Cuba is without fuel. Alliances that held for decades are doubted, and new ones are made.";

// Passages of the scenario's own briefing that were not so on that day.
export const corrections = [
  ["- Iran's retaliatory closure and disruption of the Strait of Hormuz triggered a severe global energy shock, driving oil prices past $120 per barrel before a fragile ceasefire partially reopened shipping lanes. Global energy and fertilizer prices remain sharply elevated, straining importing economies.",
    "- Iran's closure of the Strait of Hormuz set off a severe energy shock. An understanding of June 17 was to end the war and reopen the strait, but it broke down in early July: American strikes on southern Iran resumed after attacks on tankers, and the American naval blockade of Iran is back since mid-July. Mojtaba Khamenei has succeeded his father. Energy and fertilizer prices remain sharply elevated, straining importing economies."],
  ["- In Israel, Prime Minister Benjamin Netanyahu left office amid political upheaval. The Gaza ceasefire", "- In Israel, Prime Minister Benjamin Netanyahu governs until the election of October 27, 2026, for which the Knesset is about to dissolve. The Gaza ceasefire"],
  ["In Hungary, longtime Prime Minister Viktor Orbán left office following political shifts.", "In Hungary, Péter Magyar ended Viktor Orbán's sixteen years in power in the election of April 2026."],
];
// Of its scripted events: those told twice, those that fix how an election or a
// meeting comes out, and those in which nothing happens.
export const scriptedLeftOut = [/Democrats regaining control/, /trilateral meeting/, /review the fragile Strait of Hormuz ceasefire/, /deepens defense coordination/];
export const scriptedCorrections = [["following the end of the Netanyahu era, ", ""]];
// What each of its scripted events needs to come about (src/runtime/futureEvents.js): with it, the world can
// hasten, delay, turn or prevent the event.
export const scriptedNeeds = [
  [/Andy Burnham assumes office/, "Keir Starmer has announced his resignation and stays only until his party has chosen, and Andy Burnham is alive and Labour's choice."],
  [/Voters across Brazil/, "Brazil is governed by its constitution and at peace, and the vote has not been moved. Lula and Flávio Bolsonaro are the leading candidates."],
  [/Knesset elections/, "Israel has a government that lasts until the vote, no other day has been agreed, and the war leaves people able to vote."],
  [/2026 midterm elections/, "The United States is governed by its constitution. The day is set by law and does not move."],
];
// And what else was to come on 15 July 2026, by law, by agreement or by an election already held.
const planned = (id, date, title, text, needs) => ({ id: `planned-${id}`, date, title, text, textMode: "generated", trigger: { mode: "rules", operator: "all", conditions: [], percent: 100 }, needs });
export const scriptedAdded = [
  planned("peru-inauguration", "2026-07-28", "Keiko Fujimori Is Sworn In as President of Peru", "Keiko Fujimori, who won the run-off of June by a quarter of a point over Roberto Sánchez, is sworn in as President of Peru and succeeds José María Balcázar. She promises to send the army against organised crime, while families of those killed in the protests of 2022 march outside.", "Fujimori is alive and free, her narrow victory has not been annulled, and Peru's Congress can meet."),
  planned("colombia-inauguration", "2026-08-07", "Abelardo de la Espriella Takes Office in Colombia", "Abelardo de la Espriella, the outsider of the right who beat Iván Cepeda by a point in June, is sworn in as President of Colombia in Bogotá and succeeds Gustavo Petro. He announces a hard line against armed groups and a return to close ties with Washington.", "De la Espriella is alive and free, his victory stands, and Petro hands over the office."),
  planned("sweden-vote", "2026-09-13", "Sweden Votes", "Sweden elects its parliament. Ulf Kristersson's government of the right, held up by the Sweden Democrats, stands against the Social Democrats of Magdalena Andersson.", "Sweden is at peace and has not voted earlier. The day is set by law."),
  planned("duma-vote", "2026-09-18", "Russia Votes for Its Duma", "Russia elects the State Duma over three days, with the war in Ukraine in its fifth year and no real opposition on the ballot. United Russia keeps its majority; how many bothered to vote is watched more than who won.", "Vladimir Putin's government is in control of Russia and has not put the vote off."),
  planned("brazil-runoff", "2026-10-25", "Brazil Chooses Its President in a Run-off", "The two candidates who came first on 4 October meet in the run-off for the presidency of Brazil. The winner takes office on 1 January.", "Brazil voted on 4 October and no candidate won more than half of the votes."),
  planned("new-zealand-vote", "2026-11-07", "New Zealand Votes", "New Zealand elects its parliament. Christopher Luxon's coalition of three parties stands against Labour under Chris Hipkins.", "New Zealand has not voted earlier and Luxon's government has lasted until then."),
  planned("cop31", "2026-11-09", "The Climate Conference Opens in Antalya", "The climate conference of the United Nations, COP31, opens in Antalya, with Turkey as its host and Australia leading the negotiations. After a year of war in the Gulf and dear oil, governments quarrel over who pays for the change.", "Turkey is still the host and has not itself gone to war."),
  planned("apec", "2026-11-18", "The Leaders of the Pacific Meet in Shenzhen", "Xi Jinping receives the leaders of APEC in Shenzhen. All eyes are on whether the American president comes, and on what the two say of tariffs and Taiwan.", "China is still the host and has not itself gone to war."),
  planned("g20", "2026-12-14", "The G20 Meets in Miami", "The leaders of the G20 meet at Doral near Miami under the American presidency, which has left South Africa out. Trade, energy and the wars are on the table, and a common declaration is in doubt.", "The United States still holds the presidency of the G20 and has not put the meeting off."),
  planned("brazil-inauguration", "2027-01-01", "Brazil's New Term Begins", "Whoever won the election of October is sworn in as President of Brazil in Brasília for the next four years.", "Brazil has elected a president, who is alive, and the result is accepted."),
  planned("un-secretary-general", "2027-01-01", "The United Nations Has a New Secretary-General", "António Guterres leaves after ten years, and his successor, chosen by the Security Council and the General Assembly, takes office as Secretary-General of the United Nations.", "The five permanent members of the Security Council have agreed on a name, or let one pass."),
  planned("france-first-round", "2027-04-18", "France Votes for a New President", "France holds the first round of its presidential election. Emmanuel Macron may not stand again, and the National Rally leads the polls. The two who come first meet on 2 May.", "Macron has governed until the end of his term, and France is governed by its constitution."),
  planned("france-run-off", "2027-05-02", "France Chooses Its President", "France chooses its president in the run-off between the two who came first on 18 April. The winner takes office within two weeks.", "The first round was held and two candidates went on to the second."),
  planned("kenya-vote", "2027-08-10", "Kenya Votes", "Kenya elects its president and parliament. William Ruto, whom the young have marched against since 2024, asks for a second term.", "Kenya is governed by its constitution and at peace. The day is set by law."),
  planned("spain-vote", "2027-08-22", "Spain Votes at the Last Moment", "Pedro Sánchez has held out to the end of his term, and Spain elects the Cortes on the last day the law allows.", "Sánchez's government has lasted until then and has not called an earlier election."),
];
