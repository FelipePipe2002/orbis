/*! Open Historia — every country's figures in July 2026, for its rankings © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// One line a country: people in millions, economy in billions of dollars a year,
// growth in per cent, stability and standing in the world out of 100. The first
// three are rounded estimates in the order of the IMF's and the UN's; the last
// two are a judgement, for a ranking to start from. Data of the 2026 scenario
// (modern-day-2026.data.mjs); runtime/almanac.js says how the game uses it.
const LINES = `
Abkhazia|0.24|0.6|1|35|12
Afghanistan|43.8|17|2|22|8
Albania|2.7|29|3.5|62|52
Algeria|47.4|285|3.2|55|45
Andorra|0.08|4|1.8|88|60
Angola|39|115|2.2|45|42
Antigua and Barbuda|0.09|2.5|2.6|72|52
Argentina|46.2|680|3.5|56|55
Armenia|3|27|4.8|58|54
Australia|27.6|1880|2|85|80
Austria|9.2|560|0.8|82|74
Azerbaijan|10.3|79|2.6|62|45
Bahamas|0.4|16|1.9|72|58
Bahrain|1.6|48|2.2|60|50
Bangladesh|175.7|475|4.5|44|46
Barbados|0.28|7.7|2.5|76|58
Belarus|9|76|1.8|52|18
Belgium|11.8|700|1|74|72
Belize|0.42|3.4|2.4|60|50
Benin|14.8|25|6.2|54|50
Bhutan|0.8|3.6|6.5|80|64
Bolivia|12.6|58|0.3|40|44
Bosnia and Herzegovina|3.1|32|2.6|46|44
Botswana|2.6|20|1.5|76|62
Brazil|213|2270|2|58|60
Brunei|0.47|16|2.3|82|55
Bulgaria|6.4|125|2.8|56|56
Burkina Faso|24.1|28|4.2|20|25
Burundi|14.4|7|4|32|28
Cambodia|17.8|49|4.5|50|42
Cameroon|29.9|60|3.8|36|38
Canada|41.6|2320|1.3|80|78
Cape Verde|0.53|3|5|76|62
Central African Republic|5.5|3.3|3|18|20
Chad|21|22|3.5|28|28
Chile|19.9|365|2.2|68|66
China|1408|20200|4.5|72|52
Colombia|53.4|445|2.5|48|50
Comoros|0.88|1.7|3.5|48|42
Cook Islands|0.02|0.4|3|80|55
Costa Rica|5.2|102|3.4|74|66
Croatia|3.8|105|2.8|72|64
Cuba|9.7|60|-7|24|30
Cyprus|1.4|41|2.8|70|60
Czech Republic|10.9|390|2.2|76|68
DR Congo|112.8|85|5.2|22|30
Denmark|6|470|1.9|88|84
Djibouti|1.2|4.6|6|56|46
Dominica|0.07|0.75|4|72|52
Dominican Republic|11.5|132|4.5|64|54
East Timor|1.4|2.1|3.6|60|52
Ecuador|18.3|130|2|40|46
Egypt|118.4|400|4.5|52|48
El Salvador|6.4|37|2.6|66|46
Equatorial Guinea|1.9|13|-1|42|22
Eritrea|3.6|2.6|3|38|12
Estonia|1.4|47|1.6|78|72
Ethiopia|135.5|125|7|30|38
Fiji|0.93|6.3|3|64|56
Finland|5.6|320|1.2|84|80
France|68.7|3450|0.9|56|72
Gabon|2.6|21|2.4|50|42
Gambia|2.8|2.8|5.5|56|50
Georgia|3.7|40|5.5|44|42
Germany|83.6|5200|0.9|68|76
Ghana|35.1|118|4.8|62|58
Greece|10.4|290|2|66|62
Grenada|0.12|1.5|3.2|74|54
Guatemala|18.7|125|3.7|48|44
Guinea|15.1|30|7|40|34
Guinea-Bissau|2.2|2.6|4.8|22|24
Guyana|0.84|30|18|66|56
Haiti|11.9|33|-1.5|8|20
Honduras|11|39|3.5|42|40
Hungary|9.5|245|2.1|64|54
Iceland|0.4|39|2.2|90|80
India|1464|4500|6.3|62|58
Indonesia|286|1520|4.9|62|58
Iran|92|340|-6|24|10
Iraq|47|270|2.8|36|38
Ireland|5.5|730|2.4|84|78
Israel|9.7|640|2.2|48|30
Italy|58.9|2650|0.8|66|68
Ivory Coast|32.7|108|6.3|60|54
Jamaica|2.8|22|1|60|56
Japan|123.1|4450|0.7|82|78
Jordan|11.5|58|2.6|58|56
Kazakhstan|20.8|315|4.8|66|52
Kenya|57.5|142|4.9|46|52
Kiribati|0.14|0.32|3.5|70|50
Kosovo|1.6|12|3.8|50|46
Kuwait|5|155|1.5|58|50
Kyrgyzstan|7.3|22|7|54|42
Laos|7.9|18|3.6|56|40
Latvia|1.8|48|1.8|72|68
Lebanon|5.8|30|2|22|34
Lesotho|2.4|2.3|1|50|46
Liberia|5.7|5.4|5.2|54|46
Libya|7.5|48|4|24|24
Liechtenstein|0.04|9|1.4|94|66
Lithuania|2.9|96|2.6|74|70
Luxembourg|0.68|102|1.6|90|76
Macedonia|1.8|20|3|60|52
Madagascar|32.7|20|3.8|28|36
Malawi|22.2|14|2.4|42|44
Malaysia|35.9|490|4.2|68|60
Maldives|0.53|7.6|4|58|48
Mali|25.2|29|1.5|12|18
Malta|0.57|27|3.8|74|60
Marshall Islands|0.04|0.3|3|74|50
Mauritania|5.3|12|4.2|52|46
Mauritius|1.27|17|3.2|76|62
Mexico|131.9|1900|1.2|50|54
Micronesia|0.11|0.5|1.4|72|50
Moldova|2.4|20|2|52|54
Mongolia|3.5|27|5.5|62|56
Montenegro|0.62|9|3|60|54
Morocco|38.4|190|4.3|62|56
Mozambique|35.6|24|2|30|36
Myanmar|54.9|66|1|10|10
Nagorno-Karabakh|0.01|0.01|0|10|10
Namibia|3.1|15|3.6|70|60
Nauru|0.01|0.17|2|64|40
Nepal|29.6|46|4.5|44|48
Netherlands|18|1380|1.3|76|78
New Zealand|5.3|275|1.8|84|80
Nicaragua|7|21|2.8|50|14
Niger|28|23|6|22|22
Nigeria|237.5|300|4|36|44
North Korea|26.6|30|2.5|60|4
Northern Cyprus|0.4|5|3|58|16
Norway|5.6|530|1.6|90|84
Oman|5.5|110|2.8|72|62
Pakistan|255.2|420|3|38|42
Palau|0.02|0.35|4|80|54
Palestine|5.6|13|-3|8|40
Panama|4.6|94|4|60|52
Papua New Guinea|10.8|33|4.5|40|42
Paraguay|7|52|4.2|62|52
Peru|34.6|330|2.8|40|50
Philippines|116.8|515|5.4|54|54
Poland|37.4|1110|3.3|72|68
Portugal|10.7|360|1.9|74|72
Qatar|3.1|215|1|66|58
Republic of the Congo|6.5|16|2.8|44|32
Romania|19|440|1.2|50|58
Russia|143.9|2350|0.8|58|14
Rwanda|14.6|16|7|62|36
Saint Kitts and Nevis|0.05|1.15|2.4|76|50
Saint Lucia|0.18|2.8|2.2|74|52
Saint Vincent and the Grenadines|0.1|1.3|4|72|50
Samoa|0.22|1.4|2.6|80|56
San Marino|0.03|2.2|1.2|88|56
Saudi Arabia|35.6|1120|3|70|52
Senegal|18.9|39|5.8|58|58
Serbia|6.5|104|3|44|44
Seychelles|0.13|2.3|3.4|72|58
Sierra Leone|8.8|8.5|4.6|50|46
Singapore|6.1|600|2.2|92|78
Slovakia|5.4|160|1|58|56
Slovenia|2.1|82|2.1|74|70
Solomon Islands|0.84|1.9|2.7|52|46
Somalia|19.7|14|3.2|14|24
Somaliland|6.2|5|3|56|30
South Africa|64.7|440|1.3|46|52
South Korea|51.7|1890|1.8|68|72
South Ossetia|0.05|0.1|0|38|8
South Sudan|12.2|5.5|2|8|16
Spain|49.4|1950|2.2|60|68
Sri Lanka|21.8|100|3|56|50
Sudan|51.7|36|1|4|12
Suriname|0.64|4.8|3.5|56|48
Swaziland|1.26|5.4|3.6|48|34
Sweden|10.6|680|2|82|80
Switzerland|9.1|1030|1.2|94|84
Syria|25.6|24|5|24|30
São Tomé and Príncipe|0.24|0.9|3.4|62|52
Taiwan|23.3|910|3.6|78|68
Tajikistan|10.8|18|7|52|34
Tanzania|70.5|90|6|42|38
Thailand|71.6|565|1.7|48|52
Togo|9.7|11|5.4|50|42
Tonga|0.1|0.58|2.4|78|54
Transnistria|0.45|0.9|-4|38|8
Trinidad and Tobago|1.5|27|1.6|58|52
Tunisia|12.3|58|2.1|46|44
Turkey|87.7|1580|3.4|52|50
Turkmenistan|7.6|75|2.3|60|18
Uganda|51.4|67|6.6|50|40
Ukraine|38|220|2|44|66
United Arab Emirates|11.3|570|4|74|60
United Kingdom|69.6|4100|1.2|64|74
United States|347|31800|1.9|56|58
Uruguay|3.4|87|2.2|80|72
Uzbekistan|37.1|150|6.2|64|48
Vanuatu|0.34|1.25|2.8|66|54
Venezuela|28.5|95|5|28|22
Vietnam|101.6|510|6.6|74|58
Western Sahara|0.6|0.9|2|30|30
Yemen|41.8|18|-1|4|14
Zambia|21.9|32|6|56|54
Zimbabwe|17|48|4.6|38|28
`;
// Dollars to the euros the game counts in, in the middle of 2026.
const EURO = 0.86;
export const almanac = Object.fromEntries(LINES.trim().split("\n").map((line) => {
  const [name, people, economy, growth, stability, reputation] = line.split("|");
  return [name, { population: Math.round(Number(people) * 1e6), gdp: Math.round(Number(economy) * EURO * 1e9), growth: Number(growth), stability: Number(stability), reputation: Number(reputation) }];
}));
