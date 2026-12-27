# Additional parties for the 15 July 2026 start

[The legislative groups](../scripts/presets/modern-day-2026.legislatures.mjs) use the country names and principal heads of government in the 2026 scenario’s almanac. New scenario builds include these profiles.

The list covers 78 named parties or legislative groups. The `role`, colours, ideology families and subideologies are game design choices. The available categories simplify shifting alliances. An opposition label means a named group is outside the modelled governing bloc. It cannot predict any vote. Blank leadership data is deliberately omitted. Party leaders or caucus chairs can differ from a country's prime minister. Except for Brazil, no future election dates are set.

Each `support.basis` identifies the measure. Proxy figures are 100 × represented seats ÷ full chamber size, rounded to one decimal. Keep shares and seats unallocated where the evidence does not support a party assignment. Do not rescale these lists to 100 or present them all as polling. A seat proxy can distort simulated voting strength, particularly under a majoritarian system.

| Country | Source date for seats | Named seats | Modelled governing bloc | Support basis |
|---|---|---:|---:|---|
| France | 15 July 2026 | 544/577 | 163 | Seat share |
| Italy | 15 July 2026 | 378/400 | 235 | 8–13 July 2026 poll |
| Brazil | 15 July 2026 | 512/513 | 98 | Seat share |
| India | April–early July 2026 | 475/543 | 280 | Seat share |
| Japan | 8 February 2026 | 460/465 | 352 | 2026 proportional vote |
| Mexico | 22 April 2026 | 499/500 | 364 | 2024 proportional vote |
| Canada | Changes through 7 July 2026 | 338/343 | 172 | June 2026 poll |
| Poland | 15 July 2026 | 448/460 | 239 | 6–8 July 2026 poll |

## France

The [Assemblée nationale division 8279](https://www.assemblee-nationale.fr/dyn/17/scrutins/8279) gives 122 RN, 91 EPR, 71 LFI-NFP, 68 SOC, 48 DR, 38 ECOS, 37 DEM, 35 HOR, 17 GDR and 17 UDR, in addition to 23 LIOT and 10 unattached members. The latter two are left outside the party model. These figures are group sizes, including absentees. EPR, DEM and HOR form the scenario’s minority bloc, supported by their [voting affinity](https://datan.fr/groupes/legislature-17/epr). Group affiliation should not be read as formal party membership. Cabinet appointments alone are weak evidence of a party commitment, as [the dispute around the appointment of an LR minister](https://www.lemonde.fr/politique/article/2026/02/27/lecornu-iii-a-peine-nomme-ministre-jean-didier-berger-menace-d-etre-suspendu-par-les-republicains_6668530_823448.html) illustrates.

The executive follows [President Macron](https://www.elysee.fr/emmanuel-macron) and [Prime Minister Lecornu’s government](https://www.info.gouv.fr/actualite/la-nouvelle-composition-du-gouvernement-de-sebastien-lecornu). The two group leaders are [Gabriel Attal](https://www.assemblee-nationale.fr/dyn/deputes/PA722190/fonctions) and [Marine Le Pen](https://questions.assemblee-nationale.fr/dyn/deputes/PA720614/fonctions?archive=oui). Using group seat shares avoids assigning a joint electoral alliance’s vote to several separate caucuses.

## Italy

For [Chamber session 690](https://www.camera.it/leg19/410?idSeduta=690&tipo=votazioni), the figures count each deputy in the member table of [Openparlamento’s first division](https://parlamento19.openpolis.it/votazioni/vs19_690_001), including those absent, and exclude the summary rows. FdI 117, PD-IDP 68, Lega 57, FI-PPE 53, M5S 48, Azione 10, AVS 10, Noi Moderati 8, Italia Viva 7 and the mixed group 22 sum to 400. The mixed group is omitted. The [Chamber’s own abbreviation list](https://documenti.camera.it/leg19/resoconti/assemblea/html/sed0690/gruppi_parlamentari.htm) explains the longer parliamentary labels. Treating a multi-party group as its main party is a simplification.

The [SWG poll for La7](https://tg.la7.it/sondaggi/sondaggio-politico-lunedi-13-luglio-come-andrebbe-votasse-oggi-13-07-2026-259730/amp) and [numerical results and bloc breakdown](https://quifinanza.it/politica/sondaggi-politici-15-luglio-2026/1008215/amp/) support FdI 27.2, PD 21.3, M5S 12.9, FI 7.7, AVS 6.4, Lega 5.4, Azione 3.5, IV 2.5 and NM 1.1. The centre-right governing bloc is FdI, Lega, FI and NM. Other polling choices such as Futuro Nazionale have no separate group in the division. The executive and party names follow [the Italian presidency](https://www.quirinale.it/it/notizie/mattarella-parigi-per-parata-militare-occasione-festa-nazionale-francese), [FdI’s executive](https://www.fratelli-italia.it/esecutivo-nazionale-2/) and [the Democratic Party’s June notice](https://partitodemocratico.it/pd-il-3-giugno-conferenza-stampa-con-schlein-su-proposta-per-garantire-il-diritto-a-restare-dei-giovani/).

## Brazil

The roster uses the [Chamber’s date-filtered public API](https://dadosabertos.camara.leg.br/api/v2/deputados?dataInicio=2026-07-15&dataFim=2026-07-15&itens=100). The count uses `siglaPartido` across all six pages. It returned **512** records for a 513-seat chamber. That discrepancy is left unresolved. The selected counts are PL 97, PT 64, PSB 17, PCdoB 11 and PV 6. The [Chamber’s API documentation](https://dadosabertos.camara.leg.br/swagger/api.html?tab=staticfile) and [DIAP’s account of the 2026 party changes](https://www.diap.org.br/index.php/noticias/agencia-diap/92895-diap-104-parlamentares-mudam-de-partido-na-janela-partidaria) give context for using a dated roster.

PT leads the [federation with PCdoB and PV](https://www.tse.jus.br/partidos/federacoes-registradas-no-tse/brasil-da-esperanca-fe-brasil). PSB is included through [the Lula–Alckmin ticket](https://sintse.tse.jus.br/documentos/2022/Set/21/diario-da-justica-eletronico-tse/lista-de-candidatas-e-candidatos-aos-cargos-de-presidente-e-vice-presidente-da-republica-eleicoes-20#page=2). PL is represented in [the Chamber’s opposition leadership](https://www.camara.leg.br/deputados/220574/biografia). Leaders follow [PT’s own account](https://pt.org.br/edinho-somos-um-povo-soberano-e-nos-decidimos-o-futuro-da-nossa-nacao/) and [the electoral court’s PL register](https://www.tse.jus.br/partidos/partidos-registrados-no-tse/partido-da-republica). The [electoral court calendar](https://www.tse.jus.br/eleicoes/cde-2026) fixes the 4 October first round.

The other 317 identified seats are included by party using the [electoral court’s registry](https://www.tse.jus.br/partidos/partidos-registrados-no-tse). They are União Brasil 52, PSD 48, PP 46, Republicanos 42, MDB 38, Podemos 27, PSDB 18, PSOL 13, PDT 10, Novo 5, Avante 5, Solidariedade 4, Rede 3, PRD 3, Cidadania 2 and Missão 1. These 16 records omit role, ideology and leader where classifications were not verified for this date. Membership of a party is known, so there is no invented independent bloc. The one missing roster position remains unassigned.

The governing core of 98 represents only the selected electoral allies. Do not infer that other parties oppose the president or that every ally approves each bill. The full records preserve the unknown alignments when loaded.

## India

The [Indian government’s 2024 returns](https://newindiasamachar.pib.gov.in/WriteReadData/Magazine/2024/Jun/M202406161.pdf#page=11) and [PRS parliamentary profile](https://prsindia.org/parliamenttrack/vital-stats/profile-of-the-18th-lok-sabha) give the elected chamber size and baseline. The [16 April count by party](https://www.livemint.com/news/india/nda-dont-have-numbers-in-lok-sabha-to-push-women-s-reservation-delimitation-bills-number-game-explained/amp-11776344709904.html) and [2 July NDA account](https://indianexpress.com/article/political-pulse/how-close-is-bjp-to-two-thirds-majority-in-parliament-the-numbers-decoded-10766727/) underpin BJP 240, TDP 16, JD(U) 12, Shiv Sena 7, LJP(RV) 5, Congress 99, SP 37, Trinamool 28, DMK 22 and Shiv Sena (UBT) 9. The first five represent the largest NDA components in the scenario. Smaller allies are omitted.

The 15 July cutoff matters. Six Shiv Sena (UBT) members sought to join the Shinde group, but [the Speaker confirmed the merger on 18 July](https://indianexpress.com/article/political-pulse/speaker-om-birla-approves-6-shiv-sena-ubt-mps-merger-eknath-shinde-uddhav-thackeray-10792778/). That later report also distinguishes the Trinamool split from the official membership. The scenario retains the earlier formal parties and adds no later realignment. The resulting seat shares can overstate cohesion. This is a reconstruction from reporting, without a certified 15 July roll.

The executive is [President Murmu](https://www.presidentofindia.gov.in/profile) and Prime Minister Modi. Party leads follow [the BJP’s March publication](https://library.bjp.org/jspui/bitstream/123456789/3344/1/BJYM%20Magazine_March_2026.pdf#page=3) and [Congress’s June report](https://inc.in/congress-sandesh/national/nationwide-campaign-against-price-rise-unemployment-paper-leaks-electoral-manipulation).

## Japan

The National University of Singapore’s [election study, appendix 1](https://research.nus.edu.sg/eai/wp-content/uploads/2026/03/EAI-Background-Brief-No.-1882-Takaichi-Sanaes-Historic-Landslide-Victory.pdf#page=16) gives February seat totals and the separate proportional votes. The selected seat counts are LDP 316, Japan Innovation 36, CRA 49, DPP 28, Sanseito 15, Team Mirai 11, JCP 4 and Reiwa 1. The [Japanese election summary](https://www.nippon.com/ja/articles/-/10396) accounts for one additional small-party seat and four independents. This is the election allocation, with no adjustment for subsequent parliamentary group changes.

The executive follows [Emperor Naruhito](https://www.kunaicho.go.jp/en/learn/about/history/history01.html) and [Sanae Takaichi](https://www.jimin.jp/english/profile/profiles/202299.html). The LDP and Japan Innovation grouping follows the same NUS study. The opposition alliance is represented by [Junya Ogawa after the election](https://cdp-japan.jp/news/20260217_0095).

## Mexico

The [22 April Chamber vote, total row](https://gaceta.diputados.gob.mx/Gaceta/Votaciones/66/tabla2or2-59.php3) shows Morena 253, PAN 70, PVEM 62, PT 49, PRI 37, Movimiento Ciudadano 28 and one independent. Support comes from the [INE federal deputy proportional table, page 6](https://repositoriodocumental.ine.mx/xmlui/bitstream/handle/123456789/176804/INE-ACRT-30-2024.pdf#page=6), a percentage of all ballots including invalid ones in the denominator. The earlier presidential and Senate tables are different contests. This mixes a dated legislative breakdown with 2024 party votes.

The [May presidential briefing](https://www.gob.mx/presidencia/articulos/version-estenografica-conferencia-de-prensa-de-la-presidenta-claudia-sheinbaum-pardo-del-04-de-mayo-de-2026) identifies President Sheinbaum and the Morena leadership change. The [PAN executive](https://pan.org.mx/conocenos/equipo) lists Jorge Romero Herrera. PVEM and PT are modelled as electoral allies, who [can oppose government reforms](https://www.jornada.com.mx/2026/03/04/politica/007n2pol).

## Canada

The [official 2025 result](https://elections.ca/content.aspx?dir=rep%2Foff%2Fsta_ge45&document=p2&lang=e&section=res) gave Liberal 169, Conservative 144, Bloc 22, NDP 7 and Green 1. The estimate applies only [the parliamentary changes through 7 July](https://politicalrecord.ca/house/ledger/). Four Conservative members and one NDP member moved to the Liberals. The three Liberal losses earlier in 2026 were filled by Liberal by-election wins in April. Two Liberals and one Conservative then resigned by the cutoff. An NDP member and a Bloc member moved to independent status, with the latter subsequently resigning. The resulting 172/139/21/5/1 leaves one independent and four vacancies. The [House service record](https://www.ourcommons.ca/members/en/nathaniel-erskine-smith%2888687%29/roles) and [Elections Canada vacancy notice](https://www.elections.ca/content.aspx?dir=pre&document=jul0826&lang=e&section=med) corroborate the final Liberal departure. This calculation was not cross-checked against every individual House service record.

[Léger’s 24 June poll](https://leger360.com/in-the-news-federal-polling-june-2026/) gives 48/34/6/6/4 among decided voters. The executive uses [the Canadian Crown](https://www.canada.ca/en/canadian-heritage/services/crown-canada/about.html) and [Liberal leader Mark Carney](https://liberal.ca/meet-mark-carney/). The opposition lead is [Pierre Poilievre](https://www.conservative.ca/pierre-poilievre/).

## Poland

The [15 July Sejm quorum roll, membership column](https://www.sejm.gov.pl/sejm10.nsf/agent.xsp?NrGlosowania=5&NrKadencji=10&NrPosiedzenia=62&symbol=glosowania) gives PiS 186, KO 156, PSL-TD 32, Lewica 21, Konfederacja 16, Centrum 15, Polska 2050 15, Demokracja 4, Razem 4, Konfederacja KP 3 and eight unaffiliated deputies. The search index supplied the roll. The direct Sejm view requested human verification. The scenario omits Demokracja and unattached deputies. The [CBOS July survey published 10 July](https://cbos.pl/PL/publikacje/flashe_tekst.php?nr=25/2026) gives 19.1/25.1/3.6/5.3/15.2/0.1/1.1/4.1/8.2 for the nine included groups in the order above. It includes undecided respondents. PSL and Nowa Lewica are mapped to their caucuses.

KO leads with PSL, Lewica, Polska 2050 and Centrum. [The February split and the new caucus’s pledge to Tusk](https://notesfrompoland.com/2026/02/18/polish-junior-ruling-party-splits-amid-fallout-from-leadership-election/) support keeping the two centrist groups separate. The president and opposition leader follow [the presidency’s account of the 2025 inauguration](https://www.president.pl/news/the-first-year-in-office-of-president-karol-nawrocki%2C124379) and [reporting on the PiS leader](https://notesfrompoland.com/2026/05/26/president-appoints-new-chief-justice-of-polish-supreme-court/).
