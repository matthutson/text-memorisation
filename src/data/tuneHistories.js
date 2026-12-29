// First drafts of where tunes come from. Each is written from the entry it
// links to in The Fiddler's Companion, Andrew Kuntz's reference work on fiddle
// tunes, and names the collector or book that entry relies on where it matters.
// None of it is more certain than that. As with songs, they show as drafts, and
// only to the admin, until approved in the app.
//
// `session` is the tune's number at thesession.org, which is how every copy of
// it here is found, whatever each collection calls it. `ids` are songs here
// that have no such number.
const companion = (page) => [{ title: "The Fiddler's Companion, Andrew Kuntz", url: `https://www.ibiblio.org/fiddlers/${page}.htm` }];

const HISTORIES = [
  {
    session: [55], page: 'KEN_KEY',
    summary: 'An Irish double jig, and one of the first many people learn at sessions.',
    earliest: 'Probably George Petrie’s collection of the 1850s, as “Tear the Callies”.',
    otherNames: 'The Castle Jig; Kerrigan’s; The Kincora Jig; The Mountaineers’ March.',
    recordings: 'Michael Coleman, on a 78 as “Kerrigan’s Jig”.'
  },
  {
    session: [108], page: 'OP_OZ',
    summary: 'An Irish double jig. Francis O’Neill had it from Patrick “Big Pat” O’Mahony, a flute player from West Clare who was a police patrolman in Chicago. Jack Campin considers it one of many relatives of a Lowland Scots spinning song, “The Rock and the Wee Pickle Tow”.',
    earliest: 'Collected by George Petrie in the middle of the 19th century, as “Bucks of Ahasnagh”.',
    otherNames: 'Banks of Ahasnagh; Bucks of Ahasnagh; Over the Sea; The Portroe.'
  },
  {
    session: [9], page: 'BAN_BARM',
    summary: 'An Irish double jig, usually in three parts. It is also the air to “Máire Ní Eidhin”, a poem by Raftery, the blind poet of Connacht. O’Neill had his version from a player named Cronin, and thought it much better than Petrie’s.',
    earliest: 'P. W. Joyce’s Ancient Irish Music, 1873, as “The Bag of Meal”, according to Breandán Breathnach.',
    otherNames: 'The Bag of Meal; The Little Bag of Meal; Humours of Mullinafauna; Nancy Hines; Máire Ní Eidhin.'
  },
  {
    session: [64], page: 'MAID',
    summary: 'An Irish reel, and one of the most common at sessions now. James Morrison’s recording did a lot to spread it.',
    earliest: 'Ryan’s Mammoth Collection, 1883, as “Indy’s Favorite” and “Judy’s Reel”.',
    otherNames: 'Judy’s Reel; Indy’s Favorite; The Barmaid; The Bartender; The Green Mountain; The Maid Behind the Counter.',
    recordings: 'James Murphy on accordion (1920), thought to be the first use of today’s name; John Kimmel (1920), as “The Bartender”; James Morrison.'
  },
  {
    session: [106], page: 'SW_SY',
    summary: 'A jig played in Ireland, Britain and North America. The swallowtail may be the coat dancing masters wore, which would fit its other name, “The Dancing Master”. Samuel Bayard put it in a large family of tunes he called “Welcome Home”.',
    earliest: 'Ken Perlman dates it to the middle of the 19th century.',
    otherNames: 'The Dancing Master; Dromey’s Fancy; Swallow’s Nest.',
    travelled: 'It is often used for sword dancing in Northumbria, and fifers and fiddlers in Pennsylvania were playing it in the 1940s to 1960s.'
  },
  {
    session: [19], page: 'CON_CONWAY',
    summary: 'An Irish double jig named for Connacht, one of the old provinces of Ireland. It moves between D major in the first part and B minor in the second.',
    otherNames: 'The Kilfinane Jig is among a long list; many other names have been given to it.',
    travelled: 'English rapper sword dancers use it, along with “The Blackthorn Stick” and “The Tenpenny Bit”.'
  },
  {
    session: [73], page: 'MUR_MUT',
    summary: 'An Irish reel in three parts. It was probably made from “Belhelvie House”, a strathspey by the Scottish composer William Marshall, which the Gows renamed “The North Bridge of Edinburgh”.',
    otherNames: 'The Buckeen; Cameron House; The New Bridge of Erin; The Old Grey Gander.'
  },
  {
    session: [5], page: 'BLAIR_BLEW',
    summary: 'An Irish double jig named for the pilgrimage to kiss the Blarney Stone in County Cork. Its key sits somewhere between D and G, and players disagree about how to accompany it.',
    earliest: 'Printed from Petrie’s collection as “The Parish Girl”, with a note that it was taken down about 1800 by Daniel McHourigan.',
    otherNames: 'The Parish Girl; Paddy O’Brien’s Jig.',
    travelled: 'It became widely popular in the 1970s.'
  },
  {
    session: [49], page: 'HAR',
    summary: 'A hornpipe known across Ireland, Britain and America. Irish players often pair it with “The Boys of Bluehill”.',
    otherNames: 'Cincinnati Hornpipe; Cork Hornpipe; Dundee Hornpipe; Kildare Fancy; Zig-Zag Clog.',
    travelled: 'In Ohio, and among anyone who learned it from Ryan’s Mammoth Collection, it is the “Cincinnati Hornpipe”.'
  },
  {
    session: [60], page: 'LIAM_LITE',
    summary: 'An Irish double jig in A minor. O’Neill printed it as “The Miller of Glanmire”.',
    otherNames: 'The Miller of Glanmire; Ballinasloe Fair; Killaloe Boat; Ryan’s Favourite.'
  },
  {
    session: [52], page: 'KIC_KISI',
    summary: 'An Irish slip jig with as many as five or six parts, drifting between E minor and G. “The Bottle of Wine” is a song to the same tune, which Breathnach collected from P. O’Loughlin at Miltown Malbay, County Clare.',
    earliest: 'O’Neill printed it in 1903. P. W. Joyce printed one in 1909 as a hop jig without a name.',
    otherNames: 'The Bottle of Wine.'
  },
  {
    session: [12], page: 'CIA_CNU',
    summary: 'An Irish double jig named for the cliffs on the coast of County Clare. O’Neill learned it from the West Clare flute player Patrick “Big Pat” O’Mahony. His setting is in G, and some way from the A minor one played now.',
    otherNames: 'The Last of the Lot.'
  },
  {
    session: [74], page: 'MART_MATI',
    summary: 'Most sources call this reel Scottish, though it is now played most in Ireland.',
    earliest: 'Robert Ross’s Choice Collection of Scots Reels, Edinburgh, 1780, as “The Mason Laddie”. Alexander McGlashan also printed it in the 18th century, as “The Isla Reel” and “Braes of Glenorchy”.',
    otherNames: 'The Mason’s Cap; The Mason Laddie; The Isla Reel; Carton’s Reel; Gallagher’s Reel.',
    travelled: 'It is played in Ireland, England, Shetland, Canada and America, where “Jack of Diamonds” and “Wake Up Susan” are related.'
  },
  {
    session: [651], page: 'BOY_BOZ',
    summary: 'A hornpipe that is a staple of Irish sessions. O’Neill said it was new to the Irish musicians of Chicago when he heard it from George West, a gifted fiddler of about seventeen who did not own a fiddle.',
    otherNames: 'The Beaux of Oak Hill; The Lads of North Tyne; The Two Sisters; Silver Lake.',
    travelled: 'American fiddlers who did not get it from Irish players know it as “The Beaux of Oak Hill”.',
    recordings: 'Tommy Dandurand, Chicago (1927), as “Beau of Oak Hill”.'
  },
  {
    session: [197], page: 'STA',
    summary: 'An Irish reel in A minor. “Star” here means a beautiful woman. O’Neill learned it from James O’Brien, a piper from County Mayo who came to Chicago in 1876.',
    earliest: 'No later than the 1870s: it was among the first reels learned as a boy by the piper William Hanafin of County Kerry, born in 1875.',
    otherNames: 'Bright Star of Munster; Birds in the Bushes; The Eight O’Clock Train.'
  },
  {
    session: [72], page: 'MER_MIC',
    summary: 'An Irish reel with many names on both sides of the Atlantic, several of them about the railways and the police.',
    otherNames: 'Paddy on the Railroad; The Corkonian; The Peeler’s Jacket; The Boys of the Lake; The Shepherd in the Gap.',
    recordings: 'Michael Coleman (1921), as the second tune of a set called “The Boys of the Lough”.'
  },
  {
    session: [92], page: 'IP_IZ',
    summary: 'Perhaps the best-known Irish jig, though it may not have begun in Ireland. Samuel Bayard thought it grew from “Dargason”, an English country dance tune. James Fuld disagreed, and believed the two arose separately.',
    earliest: '“Dargason” was printed in Ravenscroft’s Pammelia in 1609, and in Playford’s Dancing Master from 1651.',
    otherNames: 'Corporal Casey; Dargason; Sedany; Country Courtship; The Scheme.'
  },
  {
    session: [2], page: 'BUA_BUI',
    summary: 'An Irish reel in five parts, named for Oranmore on Galway Bay. It is a well-known test piece for pipers, and is often kept for the end of the night. Séamus Ennis thought it the best of the Irish reels, and said nothing could follow it.',
    otherNames: 'The Hearty Bucks; The Bucks of Cranmore.',
    recordings: 'The piper Liam Walsh of Waterford (London, 1933).'
  },
  {
    session: [750], page: 'FIA_FILLY',
    summary: 'An Irish slip jig. O’Neill was the first to print it with this name.',
    earliest: 'George Petrie’s Ancient Music of Ireland, 1855, under an Irish title meaning the splashing of the churn.',
    otherNames: 'The Old Dutch Churn; The Splashing of the Churn; The Humours of Bottle Hill; Two in a Gig.'
  },
  {
    session: [566], ids: ['oldtime-0214', 'oldtime-0216'], page: 'REA_RED',
    summary: 'Irish to begin with, and a song before it was a dance tune. The name translates the Irish “Giolla Rua”, usually taken to be a real bandit, known in English as Gilderoy.',
    otherNames: 'The Little Beggarman; Gilderoy; An Maidrín Rua; The Old Soldier with a Wooden Leg.',
    travelled: 'It was common in Britain and Ireland as “The Little Beggarman”, and is a reel or breakdown in North America.'
  },
  {
    session: [582], page: 'HAS_HAZ',
    summary: 'A jig used for country dances, morris dances and quadrilles across Britain, Ireland and North America. Eloise Linscott considered it Gaelic in origin.',
    earliest: 'Sung as “Come, Haste to the Wedding” in The Elopement, a pantomime staged in London in 1767.',
    otherNames: 'Rural Felicity; The Small Pin Cushion; Perry’s Victory; Carrickfergus; A Trip to the Gargle.',
    travelled: 'Appalachian fiddlers seldom played jigs, but this was one of the ones they did.'
  },
  {
    session: [1356], page: 'SO_SOR',
    summary: 'One of the most widely played fiddle tunes there is, found across Europe and North America. The name has been taken to mean a soldier’s pay, or morphine, which is what a verse sung by the Skillet Lickers in the 1920s is about.',
    earliest: 'James Aird’s collection of 1778 has the version that became standard.',
    otherNames: 'The King’s Head; The King’s Hornpipe; Payday in the Army; Love Somebody; French Four.',
    recordings: 'The Skillet Lickers, Georgia (1920s).'
  },
  {
    session: [2549], page: 'FLOW_FLYN',
    summary: 'A Scottish tune from the Lowlands. Nathaniel Gow and others credited it to James Oswald, who first printed it as a song, “My Love’s Bonny When She Smiles on Me”.',
    earliest: 'James Oswald’s Curious Collection of Scots Tunes, about 1742. It has had its present name since 1749, when the Universal Magazine printed it.',
    otherNames: 'My Love’s Bonny When She Smiles on Me; Flowers of Donnybrook; Old Virginia.',
    travelled: 'It is a reel or hornpipe in Ireland, a morris tune in England, and widely played in North America.'
  },
  {
    session: [872], ids: ['oldtime-0121'], page: 'FISH_FIVE',
    summary: 'A hornpipe that most likely began as a written piece in 18th-century England. It is usually credited to a composer named Fischer or Fishar, though writers do not agree on which one.',
    otherNames: 'Egg Hornpipe; Lord Howe’s Hornpipe; Peckhover Walk; Wigs on the Green; Blacksmith’s Hornpipe.',
    travelled: 'In America it became a breakdown, played in D, G or A depending on the region. Older printed versions are often in F.'
  },
  {
    session: [259], page: 'DEV_DHU',
    summary: 'A Scottish reel from about 1790, “The Deil Among the Tailors”. The “Dream” name is mostly American.',
    otherNames: 'The Devil Among the Tailors; Satan’s Nightmare.',
    travelled: 'In America it is thought of as a Northern tune, and was common at dances in Orange County, New York, in the 1930s. It also reached Scandinavia.'
  },
  {
    session: [105], page: 'SW_SY',
    summary: 'An Irish reel. In Donegal the name is said to mean the swallowtail coats dancing masters wore. Danny O’Donnell remembered it as very popular for a particular dance in the Rosses.',
    otherNames: 'The Swallowtail Reel; McKenna’s Reel; The Queen’s Wedding; Molloy’s Night Cap.'
  },
  {
    session: [593], page: 'ROC',
    summary: 'An Irish slip jig that was also made into a song. Breandán Breathnach placed the rocky road near Clonmel. O’Neill said it had a dance of its own.',
    earliest: 'The song was sold on broadsides in the 19th century. The tune was on the list the piper Philip Goodman took to the Feis Ceoil in Belfast in 1898.',
    otherNames: 'Black Burke; Black Rock; The Rocky Road.'
  },
  {
    session: [86], page: 'RAK_RAN',
    summary: 'An Irish reel that Breandán Breathnach and others think began in Scotland as “Caber Féidh”, meaning the deer’s antlers.',
    earliest: 'Robert Bremner’s second collection of Scots reels, 1768, as “Caper Fey”.',
    otherNames: 'Caber Féidh; Caper Fey; The Castle Street Reel; Glastertown’s Downfall.'
  },
  {
    session: [454], page: 'GIB_GIV',
    summary: 'A harp piece by Ruaidhrí Dall Ó Catháin, a blind harper from Ulster who worked mostly in Scotland. It is now often played as a waltz.',
    earliest: 'Edward Bunting’s collection of 1840 says it was composed in 1603.',
    otherNames: 'Tabhair Dom Do Lámh; Da Mihi Manum.'
  },
  {
    session: [114], page: 'TE',
    summary: 'A reel shared by Irish and American players.',
    earliest: 'Ryan’s Mammoth Collection, 1883, which has it twice.',
    otherNames: 'The Teetotaler’s Reel; Six Hand Reel; Rocky Road to Denver.',
    recordings: 'Joseph Samuels (1919), the earliest American recording Guthrie Meade found.'
  },
  {
    session: [790], page: 'PLANXTY_PLYM',
    summary: 'Composed by the blind harper Turlough O’Carolan (1670 to 1738) for his patron Colonel John Irwin of Tanrego House, County Sligo.',
    earliest: 'Donal O’Sullivan placed it around 1713, because the words mention Irwin’s service in Flanders.',
    otherNames: 'Colonel John Irwin.',
    travelled: 'It is played as a waltz in New England.'
  },
  {
    session: [957], page: 'FACE_FAO',
    summary: 'Composed by the blind harper Turlough O’Carolan (1670 to 1738) for Frances Power, daughter of his patrons David and Elizabeth Power of Coorheen, Loughrea, County Galway. She married Richard Trench in 1732, which is where its other name comes from.',
    earliest: 'Before 1728.',
    otherNames: 'Fanny Poer; Mrs Trench; Madame Trench.'
  },
  {
    session: [788], page: 'CAR_CASU',
    summary: 'Often called the most famous piece by the blind harper Turlough O’Carolan (1670 to 1738). He made it for Elizabeth Power of Coorheen, County Galway, the mother of Fanny Power. Edward Bunting heard it as an imitation of Corelli.',
    earliest: 'Bunting discusses it in the preface to his collection of 1796.',
    otherNames: 'Mrs Power; Mrs Poer.'
  },
  {
    ids: ['oldtime-0069'], page: 'AR',
    summary: 'One of the most famous American fiddle tunes. It goes with a comic sketch between a traveller and a man playing his fiddle outside a cabin, and nobody knows who wrote either.',
    earliest: 'Parts of the sketch were going round in the 1820s and 1830s. It was joined to the tune in minstrel shows not long after.'
  },
  {
    ids: ['oldtime-0068'], page: 'AN_AP',
    summary: 'An old-time song and breakdown from Virginia. Most players today have it from the playing of J. W. “Babe” Spangler of Patrick County, or from Franklin George of West Virginia.',
    otherNames: '“Little Betty Brown” is a related tune.',
    recordings: 'Uncle Eck Dunford (Victor, 1928).'
  },
  {
    ids: ['oldtime-0003', 'oldtime-0078'], page: 'BILL_BINS',
    summary: 'An old-time breakdown. The West Virginia fiddler French Carpenter said the older players he knew treated it and “Bonaparte’s Retreat” as companions, and played them together.',
    otherNames: 'Billy in the Lowland. Several different tunes share this name.'
  },
  {
    ids: ['oldtime-0104'], page: 'CRA_CRON',
    summary: 'An old-time and bluegrass breakdown, played most in the Appalachians. “Cripple” may mean a rocky shallow in a stream, or a thicket in swampy ground: both are recorded American meanings.',
    earliest: 'Probably not much before 1900. Alan Jabbour found that the oldest Appalachian fiddlers could remember first hearing it.',
    otherNames: 'Going Up Cripple Creek; Shootin’ Creek; Brushy Fork; Red Creek.'
  },
  {
    session: [602], ids: ['oldtime-0277'], page: 'WHI_WHZ',
    summary: 'A Canadian tune now played everywhere in America. It is often credited to the Manitoba fiddler Andy de Jarlis, but his own book claims only the arrangement. It is a favourite of Métis dancers in Western Canada.',
    earliest: 'Andy de Jarlis, Canadian Fiddle Tunes from Red River Valley, 1957.',
    travelled: 'Paul Gifford thinks it reached the United States through an LP by Lloyd Sexsmith, More Fiddle Favorites.'
  },
  {
    session: [397], page: 'LAR',
    summary: 'An Irish double jig in four parts. Willie Clancy had it from his mother, Ellen Killeen, who sang and played the concertina in Ennistymon. The flute player Kevin Henry said it was played at American wakes, held before someone emigrated.',
    otherNames: 'The House in the Glen.',
    recordings: 'James Morrison, who set it beside “The Wandering Minstrel”. The two are still often played together.'
  },
  {
    session: [84], page: 'RAK_RAN',
    summary: 'An Irish jig. O’Neill believed it came from an old march, “Get Up Early”, which Edward Bunting took down at Westport, County Mayo, in 1802.',
    earliest: 'Levey’s Dance Music of Ireland, 1858, where it is only “A Jig”.',
    otherNames: 'The Barndoor Jig; Arthur McBride; The Galbally Farmer; Get Up Early.'
  },
  {
    session: [85], page: 'RAK_RAN',
    summary: 'An Irish polka or reel named for the young men who came to Mallow, County Cork, when it was a spa town in the 18th century.',
    earliest: 'Burk Thumoth’s collection, 1745, as “Rakes of Marlow”.',
    otherNames: 'Rakes of London; Rigs o’ Marlow; Romping Molly.',
    travelled: 'It is used by morris dancers in the north-west of England, and is played from Maine to Michigan.'
  },
  {
    session: [702], page: 'BLACK',
    summary: 'An Irish jig that players elsewhere have taken up. Samuel Bayard thought it typically Irish and probably not very old. Walking sticks are cut from blackthorn, which is hard and close-grained.',
    otherNames: 'The Humours of Bantry; The Boys of Bockhill.',
    travelled: 'English rapper sword dancers use it, along with “The Tenpenny Bit” and “The Connaughtman’s Rambles”.'
  },
  {
    session: [101], page: 'SMA_SNY',
    summary: 'A jig in the common stock of Irish, English, Shetland and American players. The British sources are the oldest found so far.',
    earliest: 'John Fife’s manuscript, written between 1780 and 1804. Probably first printed in Cahusac’s country dances for 1809, London.',
    otherNames: 'Roaring Jelly.'
  },
  {
    session: [13], page: 'CHER_CHURN',
    summary: 'An Irish hornpipe named for Francis O’Neill, Chicago’s chief of police and the collector behind O’Neill’s Music of Ireland. He got it from Edward Cronin, a fiddler from County Tipperary, who had no name for it and called it after him.',
    earliest: 'O’Neill’s Music of Ireland, 1903.',
    otherNames: 'Chief O’Neill’s Fancy; The Flowers of Ardigne.'
  },
  {
    session: [605], page: 'GREET_GRUM',
    summary: 'A Scottish reel. John Glen credited it to James Greig, who taught dancing in Ayrshire.',
    earliest: 'Neil Stewart’s collection, 1761.',
    otherNames: 'Craig’s Pipes; Connolly’s Reel. “The Foxhunter’s Reel” is related.',
    travelled: 'It is often played with the fiddle tuned AEAE, in Scotland and on Cape Breton. On Whalsay in Shetland it was one of the tunes for bedding the bride.'
  },
  {
    session: [388], page: 'DRO_DRUM',
    summary: 'A slip jig played in Ireland, Scotland and England. There are two versions, and the newer one is often called “New Drops of Brandy”.',
    earliest: 'The title is in the Drummond Castle manuscript, written by David Young in 1734.',
    travelled: 'It is in the English manuscripts of John Moore and William Vickers, and on Henry Robson’s list of Northumbrian tunes from about 1800.'
  },
  {
    session: [142], page: 'BOY_BOZ',
    summary: 'A Scottish reel that became an Irish one. It was written as “The Perthshire Hunt” by Miss Stirling of Ardoch, for the Perthshire Hunt Ball.',
    otherNames: 'The Perth Hunt; The Perthshire Hunt; Niel Gow’s Reel; Molly Maguire.',
    travelled: 'P. W. Joyce remembered it from his childhood in Limerick in the 1840s.',
    recordings: 'The piper Patsy Touhey, on a cylinder of about 1910.'
  },
  {
    ids: ['oldtime-0114', 'oldtime-0115'], page: 'DUN_DYING',
    summary: 'A hornpipe that became a standard for American fiddlers, usually played as a reel or breakdown.',
    travelled: 'It was common at dances in Orange County, New York, in the 1930s, and in Patrick County, Virginia, before banjo and fiddle tunes took over.',
    recordings: 'Recorded from Ozark fiddlers by Vance Randolph for the Library of Congress in the early 1940s.'
  },
  {
    ids: ['oldtime-0222'], page: 'RI_RJ',
    summary: 'A hornpipe named for John Bill Ricketts, who ran circuses in America in the 1790s and danced hornpipes on the back of a galloping horse. His Philadelphia circus burned down in December 1799.',
    earliest: 'Alexander McGlashan’s Collection of Scots Measures, Edinburgh, 1781, noted as danced by Aldridge, an Irish-born dancer. The tune is older than the name.',
    otherNames: 'The Manchester Hornpipe; The New College Hornpipe; Raker’s Hornpipe.'
  },
  {
    ids: ['oldtime-0117'], page: 'EIB_EMY',
    summary: 'A Southern fiddle tune named for the date in 1815 when Andrew Jackson’s army won the Battle of New Orleans. It was first called “Jackson’s Victory”, and is said to have been renamed when he fell out of favour.',
    otherNames: 'Jackson’s Victory.'
  },
  {
    ids: ['oldtime-0008'], page: 'FORK_FOT',
    summary: 'An old-time breakdown. Two parts are usual now, but older players had more: Ed Haley of Kentucky played five. Jeff Titon thinks records helped to settle it into the short form.',
    otherNames: 'Forked Buck; Forked-Horn Deer; Hounds in the Horn.'
  },
  {
    session: [7], ids: ['oldtime-0058'], page: 'BOH_BONIN',
    summary: 'A march related to several others from Ireland and Scotland, including the Scottish “Caledonian March”. Barry Callaghan says the core of it was a military march in the Peninsular War, but gives no source.',
    otherNames: 'Bruce’s March; Sherman’s March; The Star of Bethlehem; Ranahan’s March.',
    travelled: 'Samuel Bayard found it common in western Pennsylvania under several names.'
  },
  {
    session: [271], page: 'BRANCH_BRIDE',
    summary: 'An Irish march named for the high king Brian Boru. George Sigerson heard Norse influence in it, but W. H. Grattan Flood did not believe it was anywhere near that old. The harper Patrick Byrne, who died in 1863, played it.',
    earliest: 'The Dublin Monthly Magazine, 1842, as “The March of Brian Borumha”.',
    otherNames: 'Brian Borouhme; The Piper’s March.'
  },
  {
    session: [1133], page: 'OA_OG',
    summary: 'A jig found all over Britain, Ireland and New England. It has been credited to the English composer George Macfarren and to the piper Jackson, but Samuel Bayard ruled out the first and doubted the second.',
    earliest: 'An Irish manuscript of 1790. Bayard doubted it was older than the 1780s.'
  },
  {
    session: [424], page: 'FACE_FAO',
    summary: 'A Scottish reel by Nathaniel Gow, written as the first of a pair with “The Fairies Advance”. It was written for the Fife Hunt Ball of 1802, according to Breathnach, who gives the composer as Niel Gow.',
    earliest: 'The Gows’ fifth collection, 1809, as “Largo’s Fairy Dance”.',
    otherNames: 'Largo’s Fairy Dance.'
  },
  {
    session: [109], page: 'TE',
    summary: 'An Irish double jig. A “bit” was a coin, as in fourpenny bit.',
    otherNames: 'The Three Little Drummers is a similar tune.',
    travelled: 'It is played for contra dances in New England, and for rapper sword dancing in England.'
  },
  {
    ids: ['oldtime-0170'], page: 'LEA_LEG',
    summary: 'An old-time breakdown thought to come from the Scottish reel “Lord MacDonald”, usually with its two parts the other way round. Leather breeches was also a name for green beans dried in the pod.',
    otherNames: 'Leather Britches; Lord MacDonald’s Reel.'
  },
  {
    session: [1080], page: 'FARG_FAY',
    summary: 'The jig “The Top of Cork Road”, better known by the song Alfred Perceval Graves wrote to it. His priest was Father Michael Walsh of Sneem, County Kerry, who loved Irish music and is credited with 27 pieces in Petrie’s collection.',
    earliest: 'As “The Yorkshire Lasses”, in English collections of 1781 and 1789. The song was published in 1874.',
    otherNames: 'The Top of Cork Road; The Yorkshire Lasses; The Rollicking Irishman; To Drink with the Devil.'
  },
  {
    session: [98], ids: ['oldtime-0236'], page: 'SALLY_SALV',
    summary: 'An Irish reel, and a different tune from the song “Down by the Salley Gardens”. A sally garden is a willow plot, kept to supply rods for baskets.'
  },
  {
    session: [560], page: 'TA',
    summary: 'A reel thought to be Scottish, named for Tarbolton in Ayrshire, where Robert Burns took dancing classes and became a Freemason.',
    otherNames: 'Tarbolton Lodge; Hatton Burn; Paddy in the Cornfield.',
    recordings: 'Michael Coleman (1934), as the first tune of a famous set.'
  },
  {
    session: [76], page: 'MY_MZ',
    summary: 'An Irish double jig. O’Neill had it from Abram Sweetman Beamish, who came from the next parish to his own in County Cork. One story, unconfirmed, is that it was called “My Darling in Bed” until O’Neill tidied up the title.',
    earliest: 'O’Neill’s Music of Ireland, 1903.'
  },
  {
    session: [380], page: 'JENN',
    summary: 'A Scottish reel that Irish players took up. O’Neill admired the way the piper Patsy Touhey played it.',
    earliest: 'Robert Bremner’s collection of Scots reels, 1757, according to O’Neill.'
  },
  {
    session: [1118], page: 'HIGH',
    summary: 'A Scottish reel named for West Linton in the Borders, on the main road for driving Highland cattle to market in England. That road was also called the Thieves’ Road.',
    otherNames: 'Jenny’s Gone to Linton; Cuddle in a Boasie, in Shetland.'
  },
  {
    session: [1638], page: 'TA',
    summary: 'An Irish jig. The name is a mishearing of “An tAthair”, the Irish for Father, so it is about a priest and not anyone in tatters.',
    earliest: 'P. J. McCall’s poem “The Dance at Marley”, dated 1861, mentions the title.',
    otherNames: 'Father Jack Walsh; Tatter Jack Welch.'
  },
  {
    session: [828], page: 'MORN_MOT',
    summary: 'An Irish reel that George Petrie thought might be Scottish. There are related tunes in Shetland and on Cape Breton. The Morning Star is also a river in County Limerick.',
    otherNames: 'Belles of Omagh; The Green Fields of Eire.'
  },
  {
    ids: ['oldtime-0217', 'oldtime-0254', 'oldtime-0255'], page: 'REA_RED',
    summary: 'Written by Kerry Mills in the early days of Tin Pan Alley, during a craze for songs on Native American themes. Woody Guthrie set “Union Maid” to it.',
    earliest: 'Published in 1907.'
  },
  {
    ids: ['oldtime-0211'], page: 'RAA_RAJ',
    summary: 'A tune played all over North America, and of unknown origin. It is missing from older collections, so it is probably not much more than a century old.',
    earliest: 'Said to have been played by Texas fiddlers between 1900 and 1910, but there is no firm evidence.',
    otherNames: 'Ragged Annie; Raggedy Ann; Bugs in the Taters.'
  }
];

const written = HISTORIES.map(({ session = [], ids = [], page, ...words }) => ({ session, ids, origins: { ...words, sources: companion(page) } }));
export const HISTORY_BY_SESSION = Object.fromEntries(written.flatMap(({ session, origins }) => session.map(id => [id, origins])));
export const HISTORY_BY_ID = Object.fromEntries(written.flatMap(({ ids, origins }) => ids.map(id => [id, origins])));
export const HISTORY_COUNT = HISTORIES.length;
