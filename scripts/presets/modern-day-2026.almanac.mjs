/*! Open Historia — every country's figures in July 2026 © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Where every country of the 2026 scenario begins (modern-day-2026.data.mjs): its
// rankings, and the sheet of statistics a country gets when it is first looked
// at (runtime/almanac.js says how the game uses it). One line a country:
//
//   name | people, millions | economy, billions of dollars a year | growth % |
//   inflation % | unemployment % | public debt, % of the economy | budget balance, % |
//   agriculture % | industry % (services are the rest) | stability | reputation |
//   sovereignty | food autonomy | energy autonomy | economic independence |
//   internal security | capital | continent | currency | government | leader
//
// People, economy, growth, prices, work, debt and budget: IMF, World Economic
// Outlook, for 2026. What each sector makes, energy, and the work the IMF does not
// report: World Bank, World Development Indicators (CC BY 4.0), latest year. For
// states neither reports on (North Korea, Cuba, the unrecognised ones) they are
// rounded estimates. The seven marks out of 100 are a judgement, for a game to
// start from. Leaders are those who governed on 15 July 2026.
const LINES = `
Abkhazia|0.24|0.6|1|8|20|30|-3|12|18|35|12|24|48|40|13|35|Sukhumi|AS|Russian ruble|Presidential republic|Badra Gunba
Afghanistan|43.84|19.71|1.5|3.6|13.4|7.6|-0.5|36|15|22|8|72|36|50|41|25|Kabul|AS|Afghani|Theocratic emirate|Hibatullah Akhundzada
Albania|2.346|32.77|3.5|3.2|8.7|49.7|-2|17|26|62|52|86|68|71|47|64|Tirana|EU|Lek|Parliamentary republic|Edi Rama
Algeria|48.03|331.9|3.8|6.2|11.6|51.8|-9.1|15|37|55|45|86|48|98|59|55|Algiers|AF|Algerian dinar|Semi-presidential republic|Abdelmadjid Tebboune
Andorra|0.091|4.916|1.9|4|1.5|27.8|2.2|1|14|88|60|70|36|18|33|90|Andorra la Vella|EU|Euro|Parliamentary co-principality|Xavier Espot Zamora
Angola|40.58|157.3|4.4|10.6|14.1|51.5|-4.7|26|28|45|42|86|48|98|54|50|Luanda|AF|Kwanza|Presidential republic|João Lourenço
Antigua and Barbuda|0.106|2.391|2.4|3.6|9|66.8|-1|2|20|72|52|86|24|22|34|78|St. John's|NA|East Caribbean dollar|Parliamentary monarchy|Gaston Browne
Argentina|47.95|768.2|2.1|32.5|7.6|69.3|0.4|6|27|56|55|84|98|98|56|61|Buenos Aires|SA|Argentine peso|Federal presidential republic|Javier Milei
Armenia|3.093|32.97|5.5|4.6|12.8|48.1|-4|8|24|58|54|68|48|24|43|58|Yerevan|AS|Armenian dram|Parliamentary republic|Nikol Pashinyan
Australia|28.08|2111|1.9|3.9|4.4|52.6|-3.2|2|25|85|80|88|98|98|69|83|Canberra|OC|Australian dollar|Federal parliamentary monarchy|Anthony Albanese
Austria|9.205|616.9|0.6|3.1|5.7|82.4|-4.2|1|27|82|74|86|84|44|61|79|Vienna|EU|Euro|Federal parliamentary republic|Christian Stocker
Azerbaijan|10.5|89.18|1.7|5.8|5.3|16.5|3.7|7|44|62|45|86|68|98|52|63|Baku|AS|Azerbaijani manat|Presidential republic|Ilham Aliyev
Bahamas|0.417|18.28|2.5|3.8|9.3|70.2|-0.2|1|11|72|58|86|24|22|44|77|Nassau|NA|Bahamian dollar|Parliamentary monarchy|Philip Davis
Bahrain|1.635|46.02|-11.3|2.2|5.6|162.8|-11.4|0|43|60|50|62|12|98|33|60|Manama|AS|Bahraini dinar|Constitutional monarchy|Hamad bin Isa Al Khalifa
Bangladesh|175.4|506.4|3.6|8.7|3.8|40.5|-2.8|12|35|44|46|86|76|52|60|46|Dhaka|AS|Taka|Parliamentary republic|Tarique Rahman
Barbados|0.292|8.256|1.8|2.6|7.3|93.8|-0.7|2|14|76|58|86|24|22|37|81|Bridgetown|NA|Barbadian dollar|Parliamentary republic|Mia Mottley
Belarus|9.037|108.1|1.9|5.1|2.5|31.1|0.4|8|36|52|18|46|84|29|43|56|Minsk|EU|Belarusian ruble|Presidential republic|Alexander Lukashenko
Belgium|11.93|772.7|0.7|3.8|6.2|109.8|-5.3|1|21|74|72|86|68|11|59|72|Brussels|EU|Euro|Federal parliamentary monarchy|Bart De Wever
Belize|0.426|3.444|1.9|3.5|2|64.6|-3|9|16|60|50|86|76|42|36|68|Belmopan|NA|Belize dollar|Parliamentary monarchy|Johnny Briceño
Benin|15.23|27.41|7|0.8|1.6|58.1|-3.3|27|20|54|50|86|68|56|47|56|Porto-Novo|AF|West African CFA franc|Presidential republic|Romuald Wadagni
Bhutan|0.792|3.909|7|5.6|3.2|116.2|-0.4|14|36|80|64|66|48|90|25|84|Thimphu|AS|Ngultrum|Constitutional monarchy|Tshering Tobgay
Bolivia|12.75|53.84|-3|12.7|4.5|100.2|-9.2|9|33|40|44|84|84|98|43|49|Sucre|SA|Boliviano|Presidential republic|Rodrigo Paz
Bosnia and Herzegovina|3.436|37.26|2.3|5|12.2|31.4|-4.2|5|27|46|44|52|68|72|39|51|Sarajevo|EU|Convertible mark|Federal parliamentary republic|Borjana Krišto
Botswana|2.584|22.13|4.4|7.2|24.5|40.3|-6.9|2|30|76|62|86|36|75|44|79|Gaborone|AF|Pula|Parliamentary republic|Duma Boko
Brazil|214.1|2655|2.2|4.4|6.2|97|-8.1|7|23|58|60|92|94|98|68|58|Brasília|SA|Brazilian real|Federal presidential republic|Luiz Inácio Lula da Silva
Brunei|0.465|18.87|1.9|0.8|4.7|1.3|-12.7|1|59|82|55|86|24|98|45|86|Bandar Seri Begawan|AS|Brunei dollar|Absolute monarchy|Hassanal Bolkiah
Bulgaria|6.37|146.5|2.6|4.9|3.4|32.9|-5.4|3|24|56|56|86|94|57|55|62|Sofia|EU|Euro|Parliamentary republic|Rumen Radev
Burkina Faso|24.63|32.41|4.4|2.1|3.5|51|-3.8|22|33|20|25|56|68|68|40|26|Ouagadougou|AF|West African CFA franc|Military junta|Ibrahim Traoré
Burundi|14.9|7.606|3.6|10.5|0.9|40.4|-3.5|38|19|32|28|86|48|84|38|37|Gitega|AF|Burundian franc|Presidential republic|Évariste Ndayishimiye
Cambodia|18.05|54.18|3|5.6|0.3|25.1|-2.9|17|46|50|42|66|84|33|44|59|Phnom Penh|AS|Riel|Constitutional monarchy|Hun Manet
Cameroon|30.65|64.81|3.2|3.4|3.6|40.1|-2.2|20|25|36|38|86|68|98|51|36|Yaoundé|AF|Central African CFA franc|Presidential republic|Paul Biya
Canada|41.43|2490|1.1|2.8|6.5|115.6|-2.5|2|29|80|78|86|98|98|64|80|Ottawa|NA|Canadian dollar|Federal parliamentary monarchy|Mark Carney
Cape Verde|0.517|3.389|5|1.2|8.5|109.9|-2|6|13|76|62|86|24|22|31|78|Praia|AF|Cape Verdean escudo|Semi-presidential republic|Francisco Carvalho
Central African Republic|5.699|5.079|2.7|3.5|6.3|43.5|-3.5|21|25|18|20|34|36|80|25|25|Bangui|AF|Central African CFA franc|Presidential republic|Faustin-Archange Touadéra
Chad|19.49|25.24|4.5|-0.7|1.1|31.1|0|40|27|28|28|62|48|98|41|32|N'Djamena|AF|Central African CFA franc|Presidential republic|Mahamat Déby
Chile|20.15|402.2|0.6|3.7|9.5|42.8|-2|4|35|68|66|89|76|38|61|68|Santiago|SA|Chilean peso|Presidential republic|José Antonio Kast
China|1402|21550|4.5|1|5.1|104.4|-8|7|36|72|52|97|84|76|80|70|Beijing|AS|Renminbi|One-party socialist republic|Xi Jinping
Colombia|53.4|572.7|2.2|6|9|59.5|-6.9|11|24|48|50|86|76|98|62|48|Bogotá|SA|Colombian peso|Presidential republic|Gustavo Petro
Comoros|0.93|1.728|2.9|4|3.8|34.7|-3.1|37|12|48|42|86|36|22|32|53|Moroni|AF|Comorian franc|Federal presidential republic|Azali Assoumani
Cook Islands|0.02|0.4|3|3|3|38|1|3|8|80|55|50|24|22|20|80|Avarua|OC|New Zealand dollar|Parliamentary monarchy|Mark Brown
Costa Rica|5.416|115.3|3.3|-0.8|7|61.8|-3.7|4|22|74|66|86|76|41|55|79|San José|NA|Costa Rican colón|Presidential republic|Laura Fernández
Croatia|3.882|115.9|2.2|4.5|4.5|56.3|-2.9|3|24|72|64|86|76|37|54|74|Zagreb|EU|Euro|Parliamentary republic|Andrej Plenković
Cuba|9.7|60|-7|15|2|120|-11|2|24|24|30|66|48|24|36|43|Havana|NA|Cuban peso|One-party socialist republic|Miguel Díaz-Canel
Cyprus|0.996|44.29|2.9|3.7|4|51.4|2.3|1|12|70|60|66|48|4|44|71|Nicosia|EU|Euro|Presidential republic|Nikos Christodoulides
Czech Republic|10.8|428|1.8|2.1|3|45.8|-2.7|2|31|76|68|86|84|60|61|79|Prague|EU|Czech koruna|Parliamentary republic|Andrej Babiš
DR Congo|110|122.3|5.2|4.3|4.4|23.7|-2.7|9|41|22|30|42|48|98|43|25|Kinshasa|AF|Congolese franc|Semi-presidential republic|Félix Tshisekedi
Denmark|6.037|499.4|3.7|1.8|3|26.4|1.2|1|28|88|84|86|90|60|62|85|Copenhagen|EU|Danish krone|Parliamentary monarchy|Mette Frederiksen
Djibouti|1.069|4.87|5.6|2.3|26|28.7|-1.6|3|21|56|46|62|12|20|32|56|Djibouti|AF|Djiboutian franc|Presidential republic|Ismaïl Omar Guelleh
Dominica|0.076|0.788|3.1|2.7|10|99.7|-0.6|15|17|72|52|86|36|22|26|76|Roseau|NA|East Caribbean dollar|Parliamentary republic|Roosevelt Skerrit
Dominican Republic|10.97|145.4|4.6|5.1|5.3|57.2|-3.6|5|31|64|54|86|68|6|55|69|Santo Domingo|NA|Dominican peso|Presidential republic|Luis Abinader
East Timor|1.427|2.17|4|2.1|1.6|13.9|-55.9|20|10|60|52|86|36|82|34|67|Dili|AS|US dollar|Semi-presidential republic|Xanana Gusmão
Ecuador|18.24|138.2|2.7|2|3.1|54.5|-2.8|11|28|40|46|76|84|98|53|46|Quito|SA|US dollar|Presidential republic|Daniel Noboa
Egypt|110.1|442.9|5.1|13.3|7.3|84|-11.4|17|33|52|48|86|48|74|57|51|Cairo|AF|Egyptian pound|Presidential republic|Abdel Fattah el-Sisi
El Salvador|6.43|39.38|4.5|2.7|4.3|85|-2.3|5|28|66|46|76|48|38|44|67|San Salvador|NA|US dollar|Presidential republic|Nayib Bukele
Equatorial Guinea|1.683|14.28|-1.7|3.3|8.3|32.9|-0.6|3|41|42|22|70|24|98|39|50|Malabo|AF|Central African CFA franc|Presidential republic|Teodoro Obiang
Eritrea|3.6|2.6|3|5|6|210|-4|18|24|38|12|86|36|65|24|45|Asmara|AF|Nakfa|One-party presidential republic|Isaias Afwerki
Estonia|1.368|51.03|2.1|3|6.8|27.5|-4.3|2|23|78|72|86|84|94|50|79|Tallinn|EU|Euro|Parliamentary republic|Kristen Michal
Ethiopia|135.5|127.1|9.2|11.7|3.3|40.7|-2|34|29|30|38|86|68|90|52|31|Addis Ababa|AF|Birr|Federal parliamentary republic|Abiy Ahmed
Fiji|0.934|6.568|1.9|4.2|5|78.9|-5.5|16|19|64|56|86|68|34|38|72|Suva|OC|Fijian dollar|Parliamentary republic|Sitiveni Rabuka
Finland|5.628|338.6|1.7|2.4|10.2|90.6|-4.2|3|26|84|80|86|76|66|57|83|Helsinki|EU|Euro|Parliamentary republic|Petteri Orpo
France|69.08|3554|0.4|2.4|8.4|118.5|-5.4|2|19|56|72|92|94|54|67|59|Paris|EU|Euro|Semi-presidential republic|Emmanuel Macron
Gabon|2.356|25.99|3|0.8|20.2|83.7|-10.4|7|50|50|42|70|36|98|41|57|Libreville|AF|Central African CFA franc|Presidential republic|Brice Oligui Nguema
Gambia|2.93|3.018|5.1|7|6.5|67.4|0|25|18|56|50|86|48|56|34|60|Banjul|AF|Dalasi|Presidential republic|Adama Barrow
Georgia|3.926|44.11|7.2|5.4|13.9|33.1|-1.7|6|22|44|42|62|48|19|42|49|Tbilisi|AS|Lari|Parliamentary republic|Irakli Kobakhidze
Germany|83.28|5471|1.3|2.7|4|64.6|-4.3|1|28|68|76|86|84|30|74|69|Berlin|EU|Euro|Federal parliamentary republic|Friedrich Merz
Ghana|35.7|128.6|5.7|4.8|3|51.7|-2.2|23|31|62|58|86|76|98|54|64|Accra|AF|Cedi|Presidential republic|John Mahama
Greece|10.36|304.6|1.8|4.2|8|136|0.3|4|18|66|62|86|76|6|51|68|Athens|EU|Euro|Parliamentary republic|Kyriakos Mitsotakis
Grenada|0.117|1.554|3.9|1.7|11|66.8|-11.1|4|19|74|54|86|36|22|32|79|St. George's|NA|East Caribbean dollar|Parliamentary monarchy|Dickon Mitchell
Guatemala|18.95|132.3|4|3|2.6|27.5|-2.6|10|23|48|44|86|68|60|55|54|Guatemala City|NA|Quetzal|Presidential republic|Bernardo Arévalo
Guinea|16.2|45.31|7.2|6.3|5.2|34.8|-3.7|34|40|40|34|86|48|72|48|45|Conakry|AF|Guinean franc|Presidential republic|Mamadi Doumbouya
Guinea-Bissau|2.06|2.944|4.7|2.5|2.7|73.9|-4|43|16|22|24|54|48|76|27|36|Bissau|AF|West African CFA franc|Military junta|Horta Inta-A
Guyana|1.046|40.34|22.3|4.1|12|25.3|-5.9|8|77|66|56|86|84|98|48|67|Georgetown|SA|Guyanese dollar|Presidential republic|Irfaan Ali
Haiti|12.72|39.39|-1.7|21.5|14.9|10.5|-0.6|16|28|8|20|20|24|70|27|21|Port-au-Prince|NA|Gourde|Transitional government|Alix Didier Fils-Aimé
Honduras|11.19|40.97|3.3|5.6|7.1|44|-1|14|26|42|40|70|68|38|44|48|Tegucigalpa|NA|Lempira|Presidential republic|Nasry Asfura
Hong Kong|7.545|455.2|3.8|1.9|3.8|14.1|-4.4|0|7|70|52|10|12|4|42|74|Hong Kong|AS|Hong Kong dollar|Special administrative region of China|John Lee
Hungary|9.536|265.9|1.9|1.9|4.5|78.7|-7.3|3|27|64|54|86|94|51|58|68|Budapest|EU|Forint|Parliamentary republic|Péter Magyar
Iceland|0.398|42.77|1.4|5.6|4.8|54.6|-1.4|4|22|90|80|86|36|80|48|90|Reykjavík|EU|Icelandic króna|Parliamentary republic|Kristrún Frostadóttir
India|1477|4060|7|5|5|83.1|-7.5|18|28|62|58|94|90|64|72|59|New Delhi|AS|Indian rupee|Federal parliamentary republic|Narendra Modi
Indonesia|287.2|1480|5.1|3.3|4.7|41.7|-2.9|14|40|62|58|91|76|98|68|58|Jakarta|AS|Rupiah|Presidential republic|Prabowo Subianto
Iran|87.93|311.9|-7.6|78.6|9.2|39.1|-7.1|11|38|24|10|84|76|98|47|29|Tehran|AS|Iranian rial|Theocratic republic|Mojtaba Khamenei
Iraq|46.64|245.2|-16|3.5|15.5|71.1|-15.1|3|45|36|38|58|48|98|51|35|Baghdad|AS|Iraqi dinar|Federal parliamentary republic|Ali al-Zaidi
Ireland|5.554|710|-1|3.4|5|33.5|1.4|1|40|84|78|86|84|13|63|82|Dublin|EU|Euro|Parliamentary republic|Micheál Martin
Israel|10.31|747|4.5|1.8|3.1|68.8|-5.8|1|19|48|30|88|48|95|65|49|Jerusalem|AS|New shekel|Parliamentary republic|Benjamin Netanyahu
Italy|58.88|2702|0.8|3.3|5.6|137.9|-2.9|2|25|66|68|86|76|21|62|69|Rome|EU|Euro|Parliamentary republic|Giorgia Meloni
Ivory Coast|33.84|110.4|6|2.2|2.3|57.8|-3.8|18|26|60|54|86|76|88|54|57|Yamoussoukro|AF|West African CFA franc|Presidential republic|Alassane Ouattara
Jamaica|2.756|23.91|0|5.9|3.4|64.3|-4.9|10|19|60|56|86|36|4|45|66|Kingston|NA|Jamaican dollar|Parliamentary monarchy|Andrew Holness
Japan|122.7|4342|0.7|2|2.5|199.4|-1.4|1|27|82|78|85|36|13|63|84|Tokyo|AS|Yen|Parliamentary monarchy|Sanae Takaichi
Jordan|11.59|64.88|2.7|2.5|21.3|82.5|-6.1|6|31|58|56|68|24|18|45|59|Amman|AS|Jordanian dinar|Constitutional monarchy|Abdullah II
Kazakhstan|20.61|397.9|4.4|10.3|4.6|23.8|-1|4|35|66|52|86|94|98|59|64|Astana|AS|Tenge|Presidential republic|Kassym-Jomart Tokayev
Kenya|54.27|151.2|4.5|6|5.4|72.9|-6.6|25|17|46|52|86|48|78|54|46|Nairobi|AF|Kenyan shilling|Presidential republic|William Ruto
Kiribati|0.131|0.402|3|4.5|9|7.7|-16.7|26|11|70|50|70|24|22|25|77|Tarawa|OC|Australian dollar|Presidential republic|Taneti Maamau
Kosovo|1.59|14.15|3.5|6.8|10|18.1|-2.4|8|28|50|46|52|68|72|34|55|Pristina|EU|Euro|Parliamentary republic|Albin Kurti
Kuwait|5.078|146.9|-16.7|2.2|2.2|26.6|15.8|0|47|58|50|74|12|98|52|64|Kuwait City|AS|Kuwaiti dinar|Constitutional monarchy|Mishal Al-Ahmad Al-Jaber Al-Sabah
Kyrgyzstan|7.372|26.69|9|12.7|4|34|2.3|9|31|54|42|68|76|59|39|59|Bishkek|AS|Kyrgyz som|Presidential republic|Sadyr Japarov
Laos|7.889|18.39|4.5|9.2|1.2|79.8|1.3|19|33|56|40|62|76|98|36|64|Vientiane|AS|Kip|One-party socialist republic|Thongloun Sisoulith
Latvia|1.857|53.16|2.3|3.6|6.7|47|-3.2|5|21|72|68|86|90|69|50|75|Riga|EU|Euro|Parliamentary republic|Andris Kulbergs
Lebanon|5.849|34.49|4|14.6|11|139.4|3.3|4|2|22|34|38|24|11|24|31|Beirut|AS|Lebanese pound|Parliamentary republic|Joseph Aoun
Lesotho|2.39|3.102|1.1|4.6|16.3|47.5|1.4|8|31|50|46|62|36|62|29|56|Maseru|AF|Loti|Parliamentary monarchy|Sam Matekane
Liberia|5.854|5.715|5.5|5.9|2.9|54|-1.4|34|25|54|46|86|36|74|38|58|Monrovia|AF|Liberian dollar|Presidential republic|Joseph Boakai
Libya|7.535|56.95|3.3|14.1|18.8|125.2|-22.5|2|43|24|24|36|36|98|28|28|Tripoli|AF|Libyan dinar|Transitional government|Abdul Hamid Dbeibeh
Liechtenstein|0.042|9.592|1|0.7|2.3|0.5|3|0|40|94|66|74|36|20|39|93|Vaduz|EU|Swiss franc|Constitutional monarchy|Brigitte Haas
Lithuania|2.898|104.7|2.7|5.4|6.8|44.7|-2.3|3|25|74|70|86|90|31|53|77|Vilnius|EU|Euro|Semi-presidential republic|Gitanas Nausėda
Luxembourg|0.696|108.3|1.1|3|6.4|28.5|-2|0|10|90|76|86|48|4|54|89|Luxembourg|EU|Euro|Parliamentary monarchy|Luc Frieden
Macao|0.709|54.66|3.3|1.8|1.7|0|8.4|0|7|82|50|8|12|22|31|83|Macao|AS|Pataca|Special administrative region of China|Sam Hou Fai
Macedonia|1.805|21.24|3.5|4|11.5|53.8|-5|6|28|60|52|86|76|34|45|65|Skopje|EU|Macedonian denar|Parliamentary republic|Hristijan Mickoski
Madagascar|32.32|20.98|3.8|8.4|3|49.8|-4.5|23|24|28|36|86|48|86|44|39|Antananarivo|AF|Ariary|Military transitional government|Michael Randrianirina
Malawi|24.75|18.31|2.6|21.9|5.1|78|-8.6|37|16|42|44|86|68|78|39|50|Lilongwe|AF|Malawian kwacha|Presidential republic|Peter Mutharika
Malaysia|34.23|547.1|5.2|2.2|3|69.2|-3.5|8|36|68|60|86|76|92|62|69|Kuala Lumpur|AS|Ringgit|Federal parliamentary monarchy|Anwar Ibrahim
Maldives|0.418|8.148|1|4|4.5|130.7|-11.9|5|11|58|48|86|12|22|32|62|Malé|AS|Rufiyaa|Presidential republic|Mohamed Muizzu
Mali|26|34.91|5.5|3|2.8|39.7|-2.8|35|27|12|18|48|68|62|38|16|Bamako|AF|West African CFA franc|Military junta|Assimi Goïta
Malta|0.585|30.51|4.2|2.4|3|46.4|-2.7|1|11|74|60|86|36|4|47|78|Valletta|EU|Euro|Parliamentary republic|Robert Abela
Marshall Islands|0.037|0.338|3|8.6|6|13.9|-6.1|18|17|74|50|52|24|22|19|81|Majuro|OC|US dollar|Presidential republic|Hilda Heine
Mauritania|4.732|14.26|4.4|8|10.3|38.3|0|22|34|52|46|86|48|55|42|53|Nouakchott|AF|Ouguiya|Presidential republic|Mohamed Ould Ghazouani
Mauritius|1.239|16.94|2.7|4.7|6|87.6|-4.1|5|18|76|62|86|36|22|41|78|Port Louis|AF|Mauritian rupee|Parliamentary republic|Navin Ramgoolam
Mexico|134.4|2176|1.5|3.8|2.8|62.1|-4.2|4|33|50|54|82|68|73|68|52|Mexico City|NA|Mexican peso|Federal presidential republic|Claudia Sheinbaum
Micronesia|0.076|0.531|1.4|3.2|6|7.7|0.1|31|6|72|50|52|24|22|21|80|Palikir|OC|US dollar|Federal republic|Wesley Simina
Moldova|2.34|22.22|1.5|7.4|3.8|41.8|-5|9|20|52|54|64|84|15|39|57|Chișinău|EU|Moldovan leu|Parliamentary republic|Maia Sandu
Mongolia|3.633|31.13|6.2|11|5|44.1|-2.5|10|41|62|56|86|68|98|45|67|Ulaanbaatar|AS|Tögrög|Semi-presidential republic|Ukhnaagiin Khürelsükh
Montenegro|0.624|10.12|3|3.5|13.6|66.8|-3.6|4|14|60|54|86|68|66|41|65|Podgorica|EU|Euro|Parliamentary republic|Milojko Spajić
Morocco|38.05|195.6|4.5|0.9|12.2|66.6|-3.9|12|28|62|56|86|68|6|57|60|Rabat|AF|Moroccan dirham|Constitutional monarchy|Mohammed VI
Mozambique|36.83|24.77|1|5.6|6.6|91|-3.3|29|25|30|36|66|48|98|38|33|Maputo|AF|Metical|Presidential republic|Daniel Chapo
Myanmar|55.19|83.17|2|20|3|53.3|-5|27|36|10|10|46|90|98|38|17|Naypyidaw|AS|Kyat|Military-backed republic|Min Aung Hlaing
Nagorno-Karabakh|0.01|0.01|0|8|30|0|0|15|15|10|10|2|24|10|7|10|Stepanakert|AS|Armenian dram|Dissolved republic|Samvel Shahramanyan
Namibia|3.124|17.94|2|4.1|19.3|67.5|-5.8|8|32|70|60|86|48|38|44|73|Windhoek|AF|Namibian dollar|Presidential republic|Netumbo Nandi-Ndaitwah
Nauru|0.012|0.196|2.1|5.7|18|2.6|14.5|3|20|64|40|58|12|22|22|73|Yaren|OC|Australian dollar|Parliamentary republic|David Adeang
Nepal|29.6|45.59|3.6|3.1|10.5|49.4|-1.5|25|14|44|48|86|68|72|49|50|Kathmandu|AS|Nepalese rupee|Federal parliamentary republic|Balendra Shah
Netherlands|18.13|1424|1.5|2.9|4|45.4|-2.7|2|20|76|78|86|76|12|67|77|Amsterdam|EU|Euro|Parliamentary monarchy|Rob Jetten
New Zealand|5.356|273.4|2|4.1|5.4|57.1|-4.1|4|21|84|80|86|98|65|58|85|Wellington|OC|New Zealand dollar|Parliamentary monarchy|Christopher Luxon
Nicaragua|6.808|25.4|3.8|3.5|3.1|31.7|2.3|16|33|50|14|72|76|53|42|56|Managua|NA|Córdoba|Presidential republic|Daniel Ortega
Niger|30.2|23.37|7|-1.9|0.4|46.3|-3.4|47|19|22|22|56|48|98|39|27|Niamey|AF|West African CFA franc|Military junta|Abdourahamane Tiani
Nigeria|242.6|386.7|4.2|15.6|3.1|34.6|-3.3|24|17|36|44|86|68|98|57|36|Abuja|AF|Naira|Federal presidential republic|Bola Tinubu
North Korea|26.6|30|2.5|8|5|10|-1|22|33|60|4|88|48|78|46|63|Pyongyang|AS|North Korean won|One-party socialist republic|Kim Jong Un
Northern Cyprus|0.4|5|3|42|6|120|-6|7|18|58|16|18|36|6|6|58|North Nicosia|EU|Turkish lira|Semi-presidential republic|Tufan Erhürman
Norway|5.658|651.7|1.5|3.2|4.6|40|13.5|2|38|90|84|86|48|98|63|88|Oslo|EU|Norwegian krone|Parliamentary monarchy|Jonas Gahr Støre
Oman|5.414|121.4|4.1|3.2|3.3|31.1|6|3|51|72|62|86|24|98|54|74|Muscat|AS|Omani rial|Absolute monarchy|Haitham bin Tariq
Pakistan|245.1|450.1|3.6|7.1|6.9|69.8|-2.6|24|21|38|42|86|84|70|60|35|Islamabad|AS|Pakistani rupee|Federal parliamentary republic|Shehbaz Sharif
Palau|0.017|0.373|4.3|1.7|2|53.8|0.1|3|16|80|54|52|24|22|21|83|Ngerulmud|OC|US dollar|Presidential republic|Surangel Whipps Jr.
Palestine|5.737|17.17|4.3|10.5|24.4|55.9|-0.6|7|20|8|40|14|24|10|24|18|Ramallah|AS|New shekel|Semi-presidential republic|Mahmoud Abbas
Panama|4.621|96.47|5|1.8|9.1|56.4|-3.4|3|26|60|52|70|48|4|49|64|Panama City|NA|Balboa|Presidential republic|José Raúl Mulino
Papua New Guinea|10.62|36.3|3.1|4.8|2.6|46.8|-1.1|18|41|40|42|86|68|96|48|46|Port Moresby|OC|Kina|Parliamentary monarchy|James Marape
Paraguay|6.46|64|4.5|3.1|4.7|36.6|-3.1|13|35|62|52|86|98|83|51|64|Asunción|SA|Guaraní|Presidential republic|Santiago Peña
Peru|34.75|399.6|3|3.8|5|28.6|-1.5|8|38|40|50|86|76|84|60|47|Lima|SA|Sol|Presidential republic|José María Balcázar
Philippines|115.1|501.7|3.4|5.6|5.4|60.5|-4.2|9|27|54|54|86|68|42|61|53|Manila|AS|Philippine peso|Presidential republic|Ferdinand Marcos Jr.
Poland|36.33|1133|3.4|3.2|3.2|66.6|-7.2|3|29|72|68|86|90|53|66|74|Warsaw|EU|Złoty|Parliamentary republic|Donald Tusk
Portugal|10.78|375.2|2.1|3.2|5.9|85.1|0|2|21|74|72|86|68|26|58|76|Lisbon|EU|Euro|Semi-presidential republic|Luís Montenegro
Qatar|3.191|203|-15.6|3.6|0.1|46.4|-2.8|0|55|66|58|76|12|98|54|73|Doha|AS|Qatari riyal|Absolute monarchy|Tamim bin Hamad Al Thani
Republic of the Congo|6.668|19.11|3.5|4|19.9|80.5|5.2|10|36|44|32|86|36|98|43|49|Brazzaville|AF|Central African CFA franc|Presidential republic|Denis Sassou Nguesso
Romania|19|470.1|-0.5|8.2|6.5|62.6|-6.2|3|30|50|58|86|90|70|60|58|Bucharest|EU|Romanian leu|Semi-presidential republic|Nicușor Dan
Russia|143.4|2861|0.9|6.1|2.2|19.3|-3.2|3|32|58|14|92|94|98|71|54|Moscow|EU|Russian ruble|Federal semi-presidential republic|Vladimir Putin
Rwanda|14.47|18.67|7.4|12.3|11.4|63.4|-3.6|21|23|62|36|86|76|88|42|64|Kigali|AF|Rwandan franc|Presidential republic|Paul Kagame
Saint Kitts and Nevis|0.052|1.147|1.8|3.6|5|65.1|-9|2|23|76|50|86|24|22|30|80|Basseterre|NA|East Caribbean dollar|Federal parliamentary monarchy|Terrance Drew
Saint Lucia|0.183|2.757|1.2|2.9|9.5|78.1|-3.1|2|13|74|52|86|36|22|34|79|Castries|NA|East Caribbean dollar|Parliamentary monarchy|Philip J. Pierre
Saint Vincent and the Grenadines|0.111|1.27|2.3|2.7|18|111.6|-9.2|4|16|72|50|86|36|22|25|78|Kingstown|NA|East Caribbean dollar|Parliamentary monarchy|Godwin Friday
Samoa|0.214|1.347|0.4|1.4|5|18.6|4|10|11|80|56|86|68|34|31|84|Apia|OC|Tālā|Parliamentary republic|La'auli Leuatea Schmidt
San Marino|0.034|2.434|1.3|2.8|4.4|56.8|-0.1|0|39|88|56|74|36|8|31|89|San Marino|EU|Euro|Parliamentary republic|The Captains Regent
Saudi Arabia|36.73|1343|-3.3|1.9|3.2|35.4|-6.5|3|45|70|52|86|36|98|67|68|Riyadh|AS|Saudi riyal|Absolute monarchy|Mohammed bin Salman
Senegal|19.17|37.08|6.7|1.4|2.7|127.7|-6.4|17|28|58|58|86|48|24|41|60|Dakar|AF|West African CFA franc|Presidential republic|Bassirou Diomaye Faye
Serbia|6.493|111.2|3.3|3.1|8.6|42.9|-3.4|4|26|44|44|78|90|59|52|50|Belgrade|EU|Serbian dinar|Parliamentary republic|Aleksandar Vučić
Seychelles|0.124|2.366|1|0.9|2.6|52.7|-1.9|3|17|72|58|86|24|22|34|78|Victoria|AF|Seychellois rupee|Presidential republic|Patrick Herminie
Sierra Leone|9.002|8.52|4|13.8|3.2|50.1|-2.9|31|27|50|46|86|48|76|38|54|Freetown|AF|Leone|Presidential republic|Julius Maada Bio
Singapore|6.121|667.9|5|2.3|2.1|166.4|3.7|0|24|92|78|86|12|4|53|91|Singapore|AS|Singapore dollar|Parliamentary republic|Lawrence Wong
Slovakia|5.409|167.1|0.8|3.6|5.8|62.2|-4.6|2|31|58|56|86|76|47|56|66|Bratislava|EU|Euro|Parliamentary republic|Robert Fico
Slovenia|2.135|88.87|3.2|3.5|3.9|63.5|-2.9|2|32|74|70|86|68|54|53|77|Ljubljana|EU|Euro|Parliamentary republic|Janez Janša
Solomon Islands|0.813|1.866|2.7|5.1|1.4|32.1|-3.9|30|23|52|46|86|48|52|32|63|Honiara|OC|Solomon Islands dollar|Parliamentary monarchy|Jeremiah Manele
Somalia|17.44|14.82|2.3|6.3|19|8|-0.9|58|8|14|24|32|24|84|29|19|Mogadishu|AF|Somali shilling|Federal parliamentary republic|Hassan Sheikh Mohamud
Somaliland|6.2|5|3|5|22|10|-1|30|12|56|30|52|24|78|29|56|Hargeisa|AF|Somaliland shilling|Presidential republic|Abdirahman Mohamed Abdullahi
South Africa|63.86|489.1|1|4.4|33.2|78|-4.4|3|26|46|52|86|84|98|60|51|Pretoria|AF|Rand|Parliamentary republic|Cyril Ramaphosa
South Korea|51.62|2246|3.3|2.7|2.8|47.3|-1.3|2|37|68|72|86|36|17|70|73|Seoul|AS|South Korean won|Presidential republic|Lee Jae Myung
South Ossetia|0.05|0.1|0|8|20|20|-4|12|15|38|8|10|48|8|9|38|Tskhinvali|AS|Russian ruble|Presidential republic|Alan Gagloev
South Sudan|12.44|7.983|10.5|27.6|12.4|43.2|-0.3|10|33|8|16|42|24|98|23|20|Juba|AF|South Sudanese pound|Transitional presidential republic|Salva Kiir
Spain|49.94|2085|2.5|3.7|9.8|97.6|-2.4|3|22|60|68|86|84|22|65|63|Madrid|EU|Euro|Parliamentary monarchy|Pedro Sánchez
Sri Lanka|21.86|110.7|4|5.3|3.9|95.2|-4.2|9|29|56|50|86|76|40|50|60|Sri Jayawardenepura Kotte|AS|Sri Lankan rupee|Presidential republic|Anura Kumara Dissanayake
Sudan|51.73|30.86|7|41.3|59.5|334.4|-3.9|29|34|4|12|42|36|85|17|14|Khartoum|AF|Sudanese pound|Military junta|Abdel Fattah al-Burhan
Suriname|0.667|5.981|4|10.5|9|85.1|-5|6|40|56|48|86|76|86|35|64|Paramaribo|SA|Surinamese dollar|Presidential republic|Jennifer Geerlings-Simons
Swaziland|1.268|6.054|3.7|2.9|34.2|52.5|-6|8|37|48|34|68|68|83|34|51|Mbabane|AF|Lilangeni|Absolute monarchy|Mswati III
Sweden|10.76|745.1|2.5|1.1|8.5|35.1|-2.5|2|23|82|80|86|76|72|64|81|Stockholm|EU|Swedish krona|Parliamentary monarchy|Ulf Kristersson
Switzerland|9.124|1136|1.9|0.7|3|38.3|-0.2|1|26|94|84|92|48|52|68|90|Bern|EU|Swiss franc|Federal directorial republic|Guy Parmelin
Syria|25.6|24|5|20|13|120|-5|30|20|24|30|44|48|58|25|48|Damascus|AS|Syrian pound|Transitional government|Ahmed al-Sharaa
São Tomé and Príncipe|0.245|1.123|0.4|11|9.1|55.9|-1.4|13|2|62|52|86|36|44|28|67|São Tomé|AF|Dobra|Semi-presidential republic|Carlos Vila Nova
Taiwan|23.2|1020|10.7|2|3.4|21.1|0.3|1|38|78|68|62|48|6|60|78|Taipei|AS|New Taiwan dollar|Semi-presidential republic|Lai Ching-te
Tajikistan|10.53|21.11|7.3|4.1|6.9|18.3|-2.5|25|35|52|34|66|48|68|40|55|Dushanbe|AS|Somoni|Presidential republic|Emomali Rahmon
Tanzania|72.56|96.18|6|4|1.6|48.1|-2.6|26|31|42|38|86|76|85|53|48|Dodoma|AF|Tanzanian shilling|Presidential republic|Samia Suluhu Hassan
Thailand|71.56|599.1|2.1|2.1|1|67.2|-3.3|9|31|48|52|86|94|43|63|51|Bangkok|AS|Baht|Constitutional monarchy|Anutin Charnvirakul
Togo|8.878|13.14|5|1.1|2|64.7|-3.4|23|22|50|42|86|68|82|43|50|Lomé|AF|West African CFA franc|Parliamentary republic|Faure Gnassingbé
Tonga|0.099|0.727|1.8|3.8|2|24|4.1|23|18|78|54|86|68|22|29|82|Nukuʻalofa|OC|Paʻanga|Constitutional monarchy|Lord Fakafānua
Transnistria|0.45|0.9|-4|12|8|60|-6|9|34|38|8|20|76|12|11|38|Tiraspol|EU|Transnistrian ruble|Presidential republic|Vadim Krasnoselsky
Trinidad and Tobago|1.442|26.82|0.2|0.8|4.4|84.6|-4.2|1|38|58|52|86|24|98|45|64|Port of Spain|NA|Trinidad and Tobago dollar|Parliamentary republic|Kamla Persad-Bissessar
Tunisia|12.41|62.74|2.4|5.5|15.2|86.1|-8.6|11|23|46|44|86|48|34|48|49|Tunis|AF|Tunisian dinar|Presidential republic|Kais Saied
Turkey|86.25|1818|2.7|31.2|8.2|22.5|-3.1|6|27|52|50|90|84|30|62|51|Ankara|AS|Turkish lira|Presidential republic|Recep Tayyip Erdoğan
Turkmenistan|6.753|83|2.4|5.6|4.3|2.9|0.5|13|37|60|18|80|68|98|50|64|Ashgabat|AS|Turkmenistan manat|Presidential republic|Serdar Berdimuhamedow
Uganda|49.71|72.24|6.2|4.2|2.7|55.1|-5.8|28|26|50|40|86|76|90|51|50|Kampala|AF|Ugandan shilling|Presidential republic|Yoweri Museveni
Ukraine|32.42|229.4|1|8.9|10.2|111.8|-11.3|9|21|44|66|58|94|77|44|50|Kyiv|EU|Hryvnia|Semi-presidential republic|Volodymyr Zelenskyy
United Arab Emirates|11.57|661|-3.9|4.5|2.2|32.8|1.5|1|41|74|60|84|12|98|62|76|Abu Dhabi|AS|UAE dirham|Federal absolute monarchy|Mohamed bin Zayed Al Nahyan
United Kingdom|69.85|4268|1.3|3.3|5.3|102|-3.8|1|18|64|74|92|68|58|70|67|London|EU|Pound sterling|Parliamentary monarchy|Keir Starmer
United States|342.8|32640|2.3|3.6|4.2|126.8|-8.5|1|18|56|58|98|98|96|79|58|Washington, D.C.|NA|US dollar|Federal presidential republic|Donald Trump
Uruguay|3.481|95.16|1.3|4|7.5|67.7|-4.1|7|19|80|72|89|98|62|53|83|Montevideo|SA|Uruguayan peso|Presidential republic|Yamandú Orsi
Uzbekistan|38.94|178.2|7.8|6.9|4.3|27.6|-1.2|17|34|64|48|86|84|72|55|65|Tashkent|AS|Uzbek sum|Presidential republic|Shavkat Mirziyoyev
Vanuatu|0.342|1.386|3.5|2.8|5.1|36.6|0.2|28|11|66|54|86|68|42|31|73|Port Vila|OC|Vatu|Parliamentary republic|Jotham Napat
Venezuela|28.52|124.2|5|467.9|6|150|-4.5|6|38|28|22|36|36|96|21|32|Caracas|SA|Bolívar|Federal presidential republic|Delcy Rodríguez
Vietnam|103.1|542.1|8.4|4.7|2.1|28.3|-0.8|13|41|74|58|87|90|52|62|71|Hanoi|AS|Đồng|One-party socialist republic|Tô Lâm
Western Sahara|0.6|0.9|2|3|30|0|0|20|20|30|30|14|24|10|11|30|Tifariti|AF|Sahrawi peseta|One-party republic|Brahim Ghali
Yemen|41.8|18|-1.5|5|17|75|-0.4|29|27|4|14|24|24|28|28|11|Sana'a|AS|Yemeni rial|Transitional government|Rashad al-Alimi
Zambia|22.52|42.38|5.6|8|5.9|82.1|-5.4|5|36|56|54|86|76|87|46|59|Lusaka|AF|Zambian kwacha|Presidential republic|Hakainde Hichilema
Zimbabwe|17.73|65.92|5|4|9.3|33.5|2|12|41|38|28|86|48|85|51|43|Harare|AF|Zimbabwe Gold|Presidential republic|Emmerson Mnangagwa
`;
// Lands the map draws apart from the country that holds them: people in millions,
// economy in billions of dollars. Their people are not in the country's figure above.
const LANDS = "Greenland .057 3.6|Faroe Islands .055 4.1|Aland Islands .031 1.5|French Polynesia .28 6.5|Martinique .35 10.5|Montserrat .0044 .08|New Caledonia .27 9|Wallis and Futuna .011 .2|French Guiana .29 6|Guadeloupe .38 11|Saint Barthelemy .011 .8|Saint Pierre and Miquelon .0056 .26|French Southern Territories .0002 .002|Mayotte .33 4|Reunion .89 27|Cayman Islands .085 7.5|Bonaire, Sint Eustatius and Saba .031 .9|Svalbard and Jan Mayen .0026 .1|American Samoa .046 .87|Tokelau .0026 .02|Tuvalu .0097 .065|Isle of Man .084 8|Guernsey .064 4.7|Jersey .104 8.5|Bermuda .064 9.2|Turks and Caicos Islands .051 2|Akrotiri and Dhekelia .018 .3|Saint Helena, Ascension and Tris .0053 .04|Puerto Rico 3.18 133|Anguilla .016 .5|British Virgin Islands .039 1.7|Virgin Islands, U.S. .085 4.8|Guam .169 7.2|Northern Mariana Islands .044 .95|United States Minor Outlying Islands .0003 .002";
const CONTINENTS = { AF: "Africa", AS: "Asia", EU: "Europe", NA: "North America", OC: "Oceania", SA: "South America" };
// Dollars to the euros the game counts in, in the middle of 2026.
const EURO = 0.86;
const countries = Object.fromEntries(LINES.trim().split("\n").map((line) => {
  const [name, people, economy, ...rest] = line.split("|");
  const [growth, inflation, unemployment, debt, balance, agriculture, industry, stability, reputation, sovereignty, food, energy, independence, security] = rest.slice(0, 14).map(Number);
  const [capital, continent, currency, government, leader] = rest.slice(14);
  return [name, {
    population: Math.round(Number(people) * 1e6), gdp: Math.round(Number(economy) * EURO * 1e9), growth, inflation, unemployment, debt, balance, agriculture, industry,
    stability, reputation, sovereignty, food, energy, independence, security, capital, continent: CONTINENTS[continent], currency, government, leader,
  }];
}));
export const almanac = { ...countries, ...Object.fromEntries(LANDS.split("|").map((land) => {
  const [, name, people, economy] = /^(.*) (\S+) (\S+)$/.exec(land);
  return [name, { population: Math.round(Number(people) * 1e6), gdp: Math.round(Number(economy) * EURO * 1e9) }];
})) };
export const lands = LANDS.split("|").map((land) => /^(.*) \S+ \S+$/.exec(land)[1]);
