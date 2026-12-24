/**
 * Default country data – rounded, approximate present-day (2025) baseline.
 * One row per country, pipe separated:
 * atlasName|code|display|capital|region|pop(M)|gdp($bn)|trend%|debt%GDP|unemp%|infl%|gov|defence%GDP|active(k)|nuclear|resources|energy mix fossil,nuclear,hydro,wind,solar|persona
 * gov: P parliamentary, R presidential, M constitutional monarchy, O one-party, A absolute monarchy, J military junta
 * resources: o oil, g gas, c coal, i iron, u uranium, r rare earths, l lithium, m base metals, d gold/diamonds, a farmland, t timber
 * persona: H hegemon, M militarist, T trader, D diplomat, I isolationist, E industrialist, S survivor
 */
const RAW = `
United States of America|USA|United States|Washington, D.C.|NA|341|29200|2.1|122|4.1|2.9|R|3.4|1320|1|ogcimra|59,18,6,10,7|H
Canada|CAN||Ottawa|NA|41|2240|1.7|108|6.4|2.4|P|1.4|68|0|ogumat|18,14,59,7,2|D
Mexico|MEX||Mexico City|NA|131|1850|1.6|50|2.8|4.5|R|0.6|287|0|omda|75,3,7,7,8|T
Guatemala|GTM||Guatemala City|CA|18|113|3.4|27|2.3|3.1|R|0.4|21|0|am|40,0,45,5,10|S
Belize|BLZ||Belmopan|CA|0.42|3.3|2.5|60|6|2.8|M|1.2|2|0|at|45,0,50,0,5|S
Honduras|HND||Tegucigalpa|CA|10.8|37|3.5|45|6|4.7|R|1.3|16|0|at|45,0,32,8,15|S
El Salvador|SLV||San Salvador|CA|6.3|35|2.6|88|3|1.5|R|1.2|26|0|a|30,0,45,3,22|S
Nicaragua|NIC||Managua|CA|7|20|3.5|44|3.5|4.8|O|0.6|12|0|ad|45,0,25,18,12|I
Costa Rica|CRI||San José|CA|5.2|95|3.6|60|7|0.5|R|0.5|9|0|at|3,0,74,14,9|D
Panama|PAN||Panama City|CA|4.5|87|3.7|60|8|1|R|0.9|20|0|m|30,0,55,6,9|T
Cuba|CUB||Havana|CA|10.9|60|-0.5|95|2|28|O|2.5|49|0|m|94,0,1,1,4|S
Haiti|HTI||Port-au-Prince|CA|11.7|25|-1.2|15|15|26|R|0.2|2|0|a|85,0,13,0,2|S
Dominican Rep.|DOM|Dominican Republic|Santo Domingo|CA|11.4|125|4.6|59|5.5|3.4|R|0.7|56|0|da|78,0,6,6,10|T
Jamaica|JAM||Kingston|CA|2.8|20|1.6|68|4|5.4|M|1.4|6|0|ma|86,0,3,6,5|S
Bahamas|BHS|The Bahamas|Nassau|CA|0.4|15|1.9|76|9|1|M|0.7|2|0||97,0,0,0,3|T
Barbados|BRB||Bridgetown|CA|0.28|7|2.5|103|7|2|P|0.6|1|0||92,0,0,0,8|D
Trinidad and Tobago|TTO||Port of Spain|CA|1.5|27|1.6|65|4.5|1|P|0.8|4.5|0|og|99,0,0,0,1|T
Colombia|COL||Bogotá|SA|53|420|2.5|61|9.6|5.2|R|3|269|0|ocda|30,0,62,2,6|D
Venezuela|VEN||Caracas|SA|28|105|2.2|155|6|60|O|0.7|109|0|ogid|22,0,77,1,0|S
Guyana|GUY||Georgetown|SA|0.83|26|12|26|10|3.5|R|0.7|4|0|odt|95,0,0,0,5|S
Suriname|SUR||Paramaribo|SA|0.63|4.7|3|88|8|10|P|1.1|2|0|dot|45,0,52,0,3|S
Ecuador|ECU||Quito|SA|18|124|2|54|3.8|1.6|R|2.2|40|0|oma|22,0,75,1,2|S
Peru|PER||Lima|SA|34|290|2.8|33|6|2|R|1|81|0|mda|42,0,48,6,4|T
Bolivia|BOL||Sucre|SA|12.4|49|1.5|93|3|12|R|1.3|34|0|glm|60,0,30,4,6|S
Brazil|BRA||Brasília|SA|212|2180|2.4|87|6.8|4.6|R|1.1|366|0|oiamru|10,2,60,16,12|D
Paraguay|PRY||Asunción|SA|6.9|45|3.9|45|6|3.8|R|0.8|14|0|a|0,0,99,0,1|T
Uruguay|URY||Montevideo|SA|3.4|81|2.3|65|8|5|R|2|21|0|a|8,0,48,38,6|D
Argentina|ARG||Buenos Aires|SA|46|630|2.8|83|7|38|R|0.5|72|0|galm|55,7,19,14,5|D
Chile|CHL||Santiago|SA|19.8|330|2.3|42|8.5|4.2|R|1.5|68|0|mlt|32,0,30,14,24|T
United Kingdom|GBR||London|EU|68.5|3640|1.3|101|4.4|3|M|2.3|144|1|og|36,14,3,38,9|H
Ireland|IRL||Dublin|EU|5.4|577|3|41|4.3|1.9|P|0.2|7.5|0|a|50,0,3,42,5|T
France|FRA||Paris|EU|68.4|3160|1.1|113|7.4|1.9|R|2.1|202|1|a|8,66,12,9,5|H
Spain|ESP||Madrid|EU|48.8|1720|2.2|102|11.2|2.6|M|1.4|122|0|am|24,20,13,23,20|D
Portugal|PRT||Lisbon|EU|10.6|308|2|95|6.4|2.4|P|1.6|24|0|lt|24,0,30,32,14|D
Germany|DEU||Berlin|EU|83.5|4660|0.8|64|3.5|2.2|P|2.1|180|0|c|40,0,5,36,19|T
Netherlands|NLD||Amsterdam|EU|18|1230|1.3|43|3.7|3.2|M|2|34|0|g|46,3,1,31,19|T
Belgium|BEL||Brussels|EU|11.8|665|1.1|105|5.8|2.9|M|1.3|23|0||28,42,1,18,11|D
Luxembourg|LUX||Luxembourg|EU|0.68|93|1.8|26|6|2.1|M|1.2|1|0||20,0,40,24,16|T
Switzerland|CHE||Bern|EU|9|937|1.3|38|2.7|0.9|P|0.7|20|0||2,33,56,1,8|T
Austria|AUT||Vienna|EU|9.2|522|1|81|5.2|2.9|P|0.9|16|0|t|18,0,61,12,9|D
Italy|ITA||Rome|EU|59|2370|0.8|135|6.6|1.6|P|1.5|162|0||56,0,17,10,17|D
Malta|MLT||Valletta|EU|0.56|25|3.8|48|3|2.2|P|0.6|2|0||88,0,0,0,12|T
Greece|GRC||Athens|EU|10.4|257|2.1|154|9.8|2.8|P|3.1|132|0|c|45,0,9,24,22|D
Cyprus|CYP||Nicosia|EU|0.95|36|3|65|4.9|2|R|1.8|12|0|g|78,0,0,5,17|T
Denmark|DNK||Copenhagen|EU|6|430|1.9|29|2.8|2|M|2.4|16|0||17,0,0,70,13|D
Norway|NOR||Oslo|EU|5.6|484|1.6|43|4|2.6|M|2.2|25|0|ogit|1,0,89,10,0|D
Sweden|SWE||Stockholm|EU|10.6|610|1.7|34|8.4|2|M|2.2|25|0|itrm|2,29,40,26,3|D
Finland|FIN||Helsinki|EU|5.6|300|1.2|82|8.4|1.3|P|2.4|24|0|tm|8,40,18,32,2|D
Iceland|ISL||Reykjavík|EU|0.39|33|2.3|60|3.5|4.6|P|0.2|0.3|0||0,0,99,1,0|D
Estonia|EST||Tallinn|EE|1.37|43|2|24|7.6|4|P|3.4|7.7|0|t|48,0,1,26,25|S
Latvia|LVA||Riga|EE|1.87|44|2.1|47|6.9|3|P|3.2|7.9|0|t|28,0,52,6,14|S
Lithuania|LTU||Vilnius|EE|2.9|85|2.6|38|7|2.7|R|3|19|0|t|18,0,10,48,24|S
Poland|POL||Warsaw|EE|37.6|915|3.1|55|2.9|3.8|P|4.1|216|0|cma|62,0,2,18,18|M
Czechia|CZE||Prague|EE|10.9|345|1.9|44|2.7|2.4|P|2|28|0|c|44,42,5,1,8|E
Slovakia|SVK||Bratislava|EE|5.4|141|1.8|59|5.4|3.6|P|2|17|0||18,62,15,0,5|S
Hungary|HUN||Budapest|EE|9.6|223|1.8|74|4.4|4.4|P|2.1|32|0|a|28,44,1,2,25|I
Slovenia|SVN||Ljubljana|EE|2.1|73|2.2|67|3.5|2|P|1.3|6.4|0|t|24,36,32,0,8|D
Croatia|HRV||Zagreb|EE|3.9|93|2.9|58|5|3|P|1.8|14|0|t|34,0,46,14,6|D
Bosnia and Herz.|BIH|Bosnia and Herzegovina|Sarajevo|EE|3.2|28|2.7|33|12.6|2|P|0.8|10.5|0|c|60,0,34,3,3|S
Serbia|SRB||Belgrade|EE|6.6|82|3.5|47|8.6|4.5|P|2.4|28|0|cml|66,0,28,3,3|I
Montenegro|MNE||Podgorica|EE|0.62|8|3|61|13|3|P|1.8|2.4|0|c|45,0,46,7,2|S
Kosovo|XKX||Pristina|EE|1.6|11|3.9|17|11|2|P|1.5|5|0|c|91,0,3,5,1|S
Albania|ALB||Tirana|EE|2.7|27|3.5|54|10.7|2.2|P|2|7|0|m|0,0,96,0,4|S
Macedonia|MKD|North Macedonia|Skopje|EE|1.8|17|2.7|55|12.4|3.5|P|2|8|0|m|66,0,20,4,10|S
Bulgaria|BGR||Sofia|EE|6.4|112|2.7|24|4.2|3|P|2.2|37|0|cm|38,40,9,4,9|S
Romania|ROU||Bucharest|EE|19|383|2.4|55|5.4|5.4|P|2.3|70|0|oga|32,20,29,12,7|S
Moldova|MDA||Chișinău|EE|2.4|18|2.5|37|4|6|P|0.6|5|0|a|82,0,5,6,7|S
Ukraine|UKR||Kyiv|EE|37.9|190|2.5|92|12|11|R|9|880|0|aicu|24,55,8,5,8|S
Belarus|BLR||Minsk|EE|9.1|76|2.2|41|3|5.5|O|1.9|48|0|at|64,35,1,0,0|I
Russia|RUS||Moscow|EE|144|2160|1.6|20|2.4|8.4|R|6.8|1130|1|ogcimurdat|62,19,17,1,1|H
Turkey|TUR|Türkiye|Ankara|ME|85.5|1320|3.2|26|8.7|42|R|2.1|355|0|cam|56,0,21,11,12|M
Georgia|GEO||Tbilisi|ME|3.7|34|5.2|36|13|2.5|P|1.8|21|0|m|21,0,78,1,0|S
Armenia|ARM||Yerevan|ME|3|26|4.8|50|13|2|P|5.5|43|0|md|38,30,22,0,10|S
Azerbaijan|AZE||Baku|ME|10.2|74|2.9|22|5.4|4.5|R|5|64|0|og|89,0,7,0,4|M
Iran|IRN||Tehran|ME|90|434|1.8|37|8|35|O|2.1|610|0|ogmc|91,2,6,0,1|M
Iraq|IRQ||Baghdad|ME|45|270|2.5|45|15|3|P|2.4|193|0|og|97,0,2,0,1|S
Syria|SYR||Damascus|ME|24|22|2|95|20|40|R|3|100|0|og|94,0,5,0,1|S
Lebanon|LBN||Beirut|ME|5.8|28|1.5|165|12|45|P|2.5|60|0||62,0,6,0,32|S
Israel|ISR||Jerusalem|ME|9.9|540|3.2|68|3.1|3.2|P|8.4|170|1|g|88,0,0,1,11|M
Palestine|PSE||Ramallah|ME|5.4|12|1.5|55|35|15|P|1|15|0|a|80,0,0,0,20|S
Jordan|JOR||Amman|ME|11.5|53|2.6|92|21|1.8|A|4.7|100|0||77,0,0,10,13|D
Saudi Arabia|SAU||Riyadh|ME|35|1090|3|30|3.5|2|A|7.1|257|0|ogm|98,0,0,0,2|H
Yemen|YEM||Sana'a|ME|40|19|1|75|17|28|J|4|40|0|og|82,0,0,0,18|S
Oman|OMN||Muscat|ME|5.1|109|2.5|35|3.2|1|A|5.6|43|0|og|95,0,0,1,4|D
United Arab Emirates|ARE||Abu Dhabi|ME|10.9|537|4|32|2|2.1|A|4|63|0|og|67,23,0,0,10|T
Qatar|QAT||Doha|ME|3|218|2.6|41|0.2|1.2|A|5|17|0|go|94,0,0,0,6|D
Bahrain|BHR||Manama|ME|1.6|47|2.8|128|1.2|1|A|3.1|8|0|og|99,0,0,0,1|T
Kuwait|KWT||Kuwait City|ME|4.9|161|2.2|7|2.1|2.7|A|4.8|18|0|og|99,0,0,0,1|T
Kazakhstan|KAZ||Astana|CS|20.4|288|4.2|24|4.6|8.6|R|0.7|39|0|ogcumi|85,0,8,4,3|T
Uzbekistan|UZB||Tashkent|CS|36.8|115|5.6|37|5.5|9.5|R|2.7|48|0|gudm|82,0,9,2,7|E
Turkmenistan|TKM||Ashgabat|CS|7.5|64|2.6|5|4.2|6|O|1.8|36|0|g|99,0,0,0,1|I
Kyrgyzstan|KGZ||Bishkek|CS|7.2|17|5|37|4|6|R|1.5|11|0|d|12,0,88,0,0|S
Tajikistan|TJK||Dushanbe|CS|10.6|14|6|28|7|4|R|1.8|9|0|dm|6,0,94,0,0|S
Afghanistan|AFG||Kabul|SAS|42.6|17|1.8|8|14|2|O|2.5|170|0|lmr|16,0,76,0,8|I
Pakistan|PAK||Islamabad|SAS|251|375|2.8|70|5.5|8|P|2.4|660|1|cga|46,17,25,3,9|M
India|IND||New Delhi|SAS|1451|3910|6.3|82|4.9|4.4|P|1.9|1475|1|ciram|74,3,9,5,9|H
Nepal|NPL||Kathmandu|SAS|29.7|43|4.5|48|10.7|5|P|1|97|0||0,0,98,0,2|S
Bhutan|BTN||Thimphu|SAS|0.79|3.2|5|110|3.5|3|M|0.8|7|0|t|0,0,100,0,0|I
Bangladesh|BGD||Dhaka|SAS|173|450|5|40|4.7|9.5|P|1|171|0|ga|96,0,1,0,3|E
Sri Lanka|LKA||Colombo|SAS|21.9|99|3|100|4.7|2|R|1.6|255|0|a|44,0,37,5,14|S
Maldives|MDV||Malé|SAS|0.53|7|4.7|122|4|2|R|1.8|4|0||90,0,0,0,10|T
China|CHN||Beijing|EAS|1409|18750|4.6|88|5.1|0.8|O|1.7|2035|1|crilma|60,5,13,11,11|H
Mongolia|MNG||Ulaanbaatar|EAS|3.5|24|5|45|5.4|8|P|0.7|9.7|0|cmdr|89,0,1,7,3|T
North Korea|PRK||Pyongyang|EAS|26.5|28|0.8|20|4|8|O|15|1280|1|cir|40,0,58,0,2|I
South Korea|KOR||Seoul|EAS|51.7|1710|2|53|2.8|2.1|R|2.6|500|0||59,31,1,1,8|E
Japan|JPN||Tokyo|EAS|124|4030|0.8|235|2.5|2.8|M|1.6|247|0||68,9,9,2,12|T
Taiwan|TWN||Taipei|EAS|23.4|795|2.7|28|3.4|2|R|2.4|169|0||84,4,2,4,6|E
Myanmar|MMR||Naypyidaw|SEA|54.5|74|1|62|3|26|J|3.8|150|0|grdt|55,0,43,0,2|S
Thailand|THA||Bangkok|SEA|71.7|526|2.4|64|1|0.9|M|1.1|361|0|ga|82,0,8,3,7|T
Laos|LAO||Vientiane|SEA|7.8|16|4.2|108|1.2|15|O|0.3|29|0|mt|22,0,77,0,1|S
Cambodia|KHM||Phnom Penh|SEA|17.6|46|5.6|26|0.3|2|O|2|124|0|a|48,0,43,0,9|S
Vietnam|VNM||Hanoi|SEA|101|476|6.2|34|2.1|3.5|O|1.9|450|0|croa|57,0,28,5,10|E
Malaysia|MYS||Kuala Lumpur|SEA|35.6|420|4.4|69|3.2|2|M|1|113|0|ogt|80,0,17,0,3|T
Singapore|SGP||Singapore|SEA|6|547|2.4|50|2|1.8|P|2.8|51|0||95,0,0,0,5|T
Brunei|BRN||Bandar Seri Begawan|SEA|0.46|15|2.5|3|5|1|A|3|7|0|og|99,0,0,0,1|T
Indonesia|IDN||Jakarta|SEA|283|1400|5|40|4.9|2.4|R|0.8|405|0|cgmat|81,0,7,0,12|D
Philippines|PHL||Manila|SEA|116|462|5.8|58|4.3|3|R|1.3|146|0|mca|78,0,10,3,9|D
Timor-Leste|TLS||Dili|SEA|1.4|2|3|15|2|2|P|2|2|0|og|99,0,0,0,1|S
Papua New Guinea|PNG||Port Moresby|OC|10.6|32|4|52|2.7|4|M|0.4|4|0|gmdt|68,0,28,0,4|S
Australia|AUS||Canberra|OC|27.2|1750|2.1|50|4.1|2.7|M|2|59|0|cigurlmda|64,0,6,13,17|D
New Zealand|NZL||Wellington|OC|5.3|257|2.1|47|5|2.3|M|1.1|9|0|at|14,0,77,8,1|D
Fiji|FJI||Suva|OC|0.93|6|3.2|80|4.5|3|P|1.5|4|0|dt|38,0,57,0,5|D
Solomon Is.|SLB|Solomon Islands|Honiara|OC|0.82|1.7|2.8|24|1.5|4|M|0.3|1|0|t|94,0,0,0,6|S
Vanuatu|VUT||Port Vila|OC|0.33|1.2|2|45|5|3|P|0.3|0.5|0|a|72,0,10,5,13|S
Morocco|MAR||Rabat|NF|38|155|3.6|70|13|1.5|M|3.8|196|0|m|76,0,3,17,4|T
Algeria|DZA||Algiers|NF|46.8|265|3|46|11.5|4|R|8|139|0|og|99,0,0,0,1|M
Tunisia|TUN||Tunis|NF|12.3|53|1.6|83|16|6.5|R|2.4|36|0|m|94,0,0,2,4|S
Libya|LBY||Tripoli|NF|7.4|47|3|75|18|2.5|J|4|32|0|og|100,0,0,0,0|S
Egypt|EGY||Cairo|NF|116|390|4|90|6.8|15|R|1.1|439|0|ogm|88,0,6,3,3|M
Sudan|SDN||Khartoum|NF|50|36|0.5|250|30|100|J|2|104|0|do|40,0,59,0,1|S
Mauritania|MRT||Nouakchott|WAF|5.2|11|4.6|43|10|2.5|R|2.4|16|0|idg|70,0,8,12,10|S
Mali|MLI||Bamako|WAF|24.5|27|4.2|50|3|3|J|4|21|0|d|58,0,36,0,6|S
Niger|NER||Niamey|WAF|27|20|6|47|1|5|J|2|33|0|uo|90,0,0,0,10|S
Chad|TCD||N'Djamena|WAF|20.3|20|3|32|1.5|4|J|3|33|0|o|94,0,0,1,5|S
Burkina Faso|BFA||Ouagadougou|WAF|23.5|23|4|56|5|3|J|4.7|18|0|d|66,0,9,0,25|S
Senegal|SEN||Dakar|WAF|18.5|33|6|110|3|1.5|R|1.6|14|0|gm|70,0,6,12,12|D
Gambia|GMB|The Gambia|Banjul|WAF|2.8|2.5|5.5|73|6.5|8|R|0.7|4|0|a|95,0,0,0,5|S
Guinea-Bissau|GNB||Bissau|WAF|2.2|2.1|4.8|80|3|4|R|1.5|4|0|a|96,0,0,0,4|S
Guinea|GIN||Conakry|WAF|14.8|25|5.5|42|5|5|J|2|10|0|mid|25,0,74,0,1|S
Sierra Leone|SLE||Freetown|WAF|8.6|7.5|4.5|45|3|12|R|0.6|9|0|idm|28,0,65,0,7|S
Liberia|LBR||Monrovia|WAF|5.6|4.8|5|57|3|7|R|0.4|2|0|it|42,0,55,0,3|S
Côte d'Ivoire|CIV||Yamoussoukro|WAF|32|87|6.3|59|2.4|2.5|R|0.8|27|0|aod|70,0,28,0,2|T
Ghana|GHA||Accra|WAF|34.4|83|4.8|70|3|14|R|0.4|16|0|doa|63,0,36,0,1|D
Togo|TGO||Lomé|WAF|9.5|10|5.3|70|2|2.5|R|2.2|13|0|m|72,0,14,0,14|S
Benin|BEN||Porto-Novo|WAF|14.5|21|6.2|53|1.7|2|R|0.7|12|0|a|94,0,0,0,6|S
Nigeria|NGA||Abuja|WAF|233|190|3.2|39|5|22|R|0.7|143|0|ogac|76,0,23,0,1|H
Cabo Verde|CPV||Praia|WAF|0.52|2.8|4.8|109|10|2|P|0.5|1.2|0||80,0,0,15,5|D
Cameroon|CMR||Yaoundé|CAF|29|53|3.7|43|3.6|4|R|1|40|0|oat|37,0,62,0,1|S
Central African Rep.|CAF|Central African Republic|Bangui|CAF|5.3|2.8|1.8|61|6|3|R|1.8|11|0|du|2,0,96,0,2|S
Eq. Guinea|GNQ|Equatorial Guinea|Malabo|CAF|1.9|12.8|-1|36|8.5|3.5|R|1.3|1.5|0|og|68,0,32,0,0|S
Gabon|GAB||Libreville|CAF|2.5|21|2.6|73|20|1.5|J|1.6|6.7|0|omt|54,0,45,0,1|S
Congo|COG|Republic of the Congo|Brazzaville|CAF|6.3|15|2.4|93|20|3.5|R|1.8|10|0|ogt|76,0,24,0,0|S
Dem. Rep. Congo|COD|DR Congo|Kinshasa|CAF|109|72|5.2|22|4.5|12|R|1|166|0|mdrt|1,0,98,0,1|S
Angola|AGO||Luanda|CAF|38|102|2.8|62|14|22|R|1.2|107|0|odm|26,0,71,0,3|M
Ethiopia|ETH||Addis Ababa|EAF|132|145|6.6|35|3.5|15|P|0.8|503|0|da|1,0,94,4,1|M
Eritrea|ERI||Asmara|EAF|3.5|2.5|2.8|210|6|5|O|8|302|0|dm|90,0,0,1,9|I
Djibouti|DJI||Djibouti|EAF|1.2|4.3|5|68|26|2|R|3.5|10|0||60,0,0,35,5|T
Somalia|SOM||Mogadishu|EAF|19|12|3.9|7|19|4|P|2.5|20|0||85,0,0,3,12|S
Kenya|KEN||Nairobi|EAF|56|121|4.9|68|5.4|4|R|1|24|0|a|10,0,70,16,4|D
Uganda|UGA||Kampala|EAF|50|56|6.2|51|2.8|3.5|R|2|46|0|oda|3,0,94,0,3|M
Rwanda|RWA||Kigali|EAF|14.3|14|7|70|12|5|R|1.4|33|0|mr|43,0,52,0,5|M
Burundi|BDI||Gitega|EAF|14|4|3.5|45|1|20|R|3|31|0|r|30,0,64,0,6|S
S. Sudan|SSD|South Sudan|Juba|EAF|11.9|5.5|2|55|12|60|J|3|90|0|o|97,0,0,0,3|S
Tanzania|TZA||Dodoma|EAF|68|79|5.8|47|2.6|3.2|R|1.2|27|0|dga|55,0,44,0,1|D
Zambia|ZMB||Lusaka|SAF|21|26|4.6|112|6|15|R|1.3|15|0|m|12,0,84,0,4|D
Malawi|MWI||Lilongwe|SAF|21.6|11|2.5|82|5|28|R|0.7|11|0|a|5,0,85,0,10|S
Mozambique|MOZ||Maputo|SAF|34.6|22|3.5|97|3.6|4|R|1.8|11|0|gcm|22,0,77,0,1|S
Zimbabwe|ZWE||Harare|SAF|16.6|44|3|70|8.5|30|R|0.6|29|0|dlc|40,0,58,0,2|I
Botswana|BWA||Gaborone|SAF|2.5|19|3|28|23|3|R|2.8|9|0|dc|98,0,0,0,2|D
Namibia|NAM||Windhoek|SAF|3|13.4|3.4|63|19|4|R|2.8|13|0|udm|4,0,72,1,23|D
South Africa|ZAF||Pretoria|SAF|64|400|1.2|76|32|3.5|P|0.7|69|0|cdmiu|80,5,1,5,9|H
Lesotho|LSO||Maseru|SAF|2.3|2.3|1.8|59|16|6|M|1.4|2|0|d|1,0,98,0,1|S
eSwatini|SWZ|Eswatini|Mbabane|SAF|1.24|4.9|3|40|35|4|A|1.6|3|0|t|30,0,65,0,5|I
Madagascar|MDG||Antananarivo|SAF|32|17.5|4|52|3|8|R|0.6|13.5|0|mr|57,0,38,0,5|S
Mauritius|MUS||Port Louis|SAF|1.26|15|3.4|82|6|3.5|P|0.2|2.5|0||80,0,4,1,15|T
Comoros|COM||Moroni|SAF|0.87|1.5|3.4|34|5|4|R|0.5|1|0||96,0,0,0,4|S
Seychelles|SYC||Victoria|SAF|0.13|2.2|3.5|58|3|1.5|R|1.3|0.4|0||84,0,0,5,11|T
`;

export const GOV_CODES = { P: 'parliamentary', R: 'presidential', M: 'constitutional', O: 'oneparty', A: 'absolute', J: 'junta' };
export const PERSONA_CODES = { H: 'hegemon', M: 'militarist', T: 'trader', D: 'diplomat', I: 'isolationist', E: 'industrialist', S: 'survivor' };

export const REGIONS = {
  NA: 'North America', CA: 'Central America & Caribbean', SA: 'South America', EU: 'Western Europe', EE: 'Eastern Europe',
  ME: 'Middle East', CS: 'Central Asia', SAS: 'South Asia', EAS: 'East Asia', SEA: 'Southeast Asia', OC: 'Oceania',
  NF: 'North Africa', WAF: 'West Africa', CAF: 'Central Africa', EAF: 'East Africa', SAF: 'Southern Africa',
};

export const RESOURCES = {
  o: 'Oil', g: 'Natural gas', c: 'Coal', i: 'Iron ore', u: 'Uranium', r: 'Rare earths', l: 'Lithium',
  m: 'Base metals', d: 'Gold & gems', a: 'Farmland', t: 'Timber',
};

export const COUNTRIES = RAW.trim().split('\n').map((line) => {
  const f = line.split('|');
  if (f.length !== 18) throw new Error(`Malformed country row: ${line}`);
  return {
    atlas: f[0], id: f[1], name: f[2] || f[0], capital: f[3], region: f[4],
    pop: +f[5], gdp: +f[6], trend: +f[7], debt: +f[8], unemp: +f[9], infl: +f[10],
    gov: GOV_CODES[f[11]], def: +f[12], active: +f[13], nuclear: f[14] === '1',
    resources: f[15].split(''), mix: f[16].split(',').map(Number), persona: PERSONA_CODES[f[17]],
  };
});

/** International organisations that exist at the start of a campaign. */
export const ORGS = [
  { id: 'NATO', name: 'North Atlantic Treaty Organization', type: 'alliance', members: 'USA CAN GBR FRA DEU ITA ESP PRT NLD BEL LUX DNK NOR SWE FIN ISL EST LVA LTU POL CZE SVK HUN SVN HRV MNE ALB MKD BGR ROU GRC TUR' },
  { id: 'CSTO', name: 'Collective Security Treaty', type: 'alliance', members: 'RUS BLR KAZ KGZ TJK' },
  { id: 'EU', name: 'European Union', type: 'union', members: 'FRA DEU ITA ESP PRT NLD BEL LUX IRL AUT DNK SWE FIN EST LVA LTU POL CZE SVK HUN SVN HRV BGR ROU GRC CYP MLT' },
  { id: 'ASEAN', name: 'ASEAN Free Trade Area', type: 'trade', members: 'IDN MYS SGP THA VNM PHL KHM LAO MMR BRN' },
  { id: 'MERCOSUR', name: 'Mercosur', type: 'trade', members: 'BRA ARG URY PRY BOL' },
  { id: 'USMCA', name: 'North American Trade Agreement', type: 'trade', members: 'USA CAN MEX' },
  { id: 'GCC', name: 'Gulf Cooperation Council', type: 'union', members: 'SAU ARE QAT KWT BHR OMN' },
  { id: 'EAEU', name: 'Eurasian Economic Union', type: 'trade', members: 'RUS BLR KAZ KGZ ARM' },
  { id: 'ECOWAS', name: 'West African Economic Community', type: 'trade', members: 'NGA GHA CIV SEN BEN TGO SLE LBR GIN GMB GNB CPV' },
  { id: 'EAC', name: 'East African Community', type: 'trade', members: 'KEN TZA UGA RWA BDI SSD COD SOM' },
  { id: 'SADC', name: 'Southern African Development Community', type: 'trade', members: 'ZAF BWA NAM LSO SWZ ZMB ZWE MOZ MWI AGO MDG MUS SYC COM' },
].map((o) => ({ ...o, members: o.members.split(' ') }));

/** Bilateral defence pacts in force at the start. */
export const PACTS = 'USA-JPN USA-KOR USA-AUS USA-PHL CHN-PRK USA-NZL AUS-NZL TUR-AZE RUS-PRK'.split(' ').map((p) => p.split('-'));

/** Extra starting affinity / tension on top of the computed baseline (–100…100). */
export const TENSIONS = {
  'RUS-UKR': -92, 'IRN-ISR': -88, 'PRK-KOR': -85, 'IND-PAK': -72, 'CHN-TWN': -78, 'ARM-AZE': -62, 'USA-RUS': -62, 'USA-IRN': -76, 'USA-PRK': -78,
  'USA-CHN': -42, 'JPN-PRK': -72, 'CHN-IND': -32, 'CHN-JPN': -34, 'SAU-IRN': -38, 'SRB-XKX': -72, 'GRC-TUR': -28, 'CYP-TUR': -58, 'MAR-DZA': -58,
  'ETH-ERI': -48, 'ETH-EGY': -38, 'SDN-SSD': -40, 'ISR-SYR': -58, 'ISR-LBN': -55, 'ISR-PSE': -82, 'RWA-COD': -62, 'VEN-GUY': -62, 'USA-VEN': -52, 'USA-CUB': -55,
  'GBR-RUS': -62, 'FRA-RUS': -48, 'DEU-RUS': -46, 'POL-RUS': -68, 'EST-RUS': -66, 'LVA-RUS': -66, 'LTU-RUS': -66, 'FIN-RUS': -54, 'SWE-RUS': -50, 'GEO-RUS': -46,
  'CHN-PHL': -36, 'CHN-VNM': -14, 'AFG-PAK': -40, 'YEM-SAU': -48, 'ARG-GBR': -12, 'USA-AFG': -48, 'CHN-AUS': -10, 'MDA-RUS': -45, 'SOM-ETH': -34, 'THA-KHM': -36,
  'RUS-CHN': 46, 'RUS-BLR': 78, 'RUS-IRN': 42, 'RUS-PRK': 48, 'CHN-PAK': 58, 'CHN-PRK': 48, 'USA-ISR': 66, 'USA-GBR': 74, 'USA-CAN': 48, 'USA-JPN': 66, 'USA-KOR': 60,
  'USA-AUS': 70, 'AUS-NZL': 84, 'FRA-DEU': 68, 'TUR-AZE': 76, 'IND-RUS': 34, 'USA-TWN': 48, 'USA-IND': 24, 'USA-SAU': 34, 'IND-BTN': 64, 'IND-FRA': 40,
  'CUB-VEN': 62, 'RUS-VEN': 42, 'CHN-IRN': 34, 'USA-UKR': 34, 'POL-UKR': 48, 'GBR-UKR': 58, 'BRA-ARG': 24, 'ARE-SAU': 48, 'EGY-SAU': 44, 'RUS-SRB': 44, 'CHN-SRB': 40,
};
