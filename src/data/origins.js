import { titleKey } from './commonness';

// First drafts of where songs come from, each written from the one article it
// links to, so none of it is more certain than that article. They show as
// drafts, and only to the admin, until approved in the app. Once a song's
// origins have been saved there, that copy is used and the one here is not.
const wiki = (page) => [{ title: `Wikipedia: ${page.replace(/_/g, ' ')}`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page)}` }];

const DRAFTS = [
  {
    songs: ['Banks of the Ohio'],
    summary: 'An American murder ballad from the 19th century, author unknown. It belongs to a family of songs that may go back to British broadsides such as “The Oxford Girl” and “The Berkshire Tragedy”.',
    otherNames: 'Down on the Banks of the Ohio; I’ll Never Be Yours. Roud 157.',
    travelled: 'It reached records through early country music in 1927, then the folk revival, and was a pop hit for Olivia Newton-John in 1971.',
    recordings: 'Grayson and Whitter (1927); the Blue Sky Boys (1936); the Monroe Brothers (1936); Joan Baez (1961).',
    sources: wiki('Banks_of_the_Ohio')
  },
  {
    songs: ['Black is The Colour Of My True Loves Hair'],
    summary: 'A ballad best known from the Appalachian Mountains and thought to have begun in Scotland, partly because the words mention the River Clyde. Two tunes are in use: a traditional one, and one John Jacob Niles wrote by 1941.',
    earliest: 'Collected in 1916 by Cecil Sharp and Maud Karpeles from Mrs Lizzie Roberts, and printed in 1917.',
    otherNames: 'Black Is the Color. Roud 3103.',
    sources: wiki('Black_Is_the_Color_of_My_True_Love\'s_Hair')
  },
  {
    songs: ['Blue Moon of Kentucky'],
    summary: 'A waltz Bill Monroe wrote in 1945. Some hear an earlier Jimmie Rodgers waltz, “Roll Along, Kentucky Moon”, behind it.',
    earliest: 'Played on the Grand Ole Opry on 25 August 1945; recorded in Chicago on 16 September 1946.',
    travelled: 'After Elvis Presley’s faster version caught on, Monroe changed his own arrangement to start slowly and then speed up.',
    recordings: 'Bill Monroe (1946), with Lester Flatt and Earl Scruggs in the band; Elvis Presley.',
    sources: wiki('Blue_Moon_of_Kentucky')
  },
  {
    songs: ['Cushie Butterfield'],
    summary: 'A Tyneside music hall song with words by Geordie Ridley, teasing the sellers of the clay used to whiten doorsteps. The tune is Harry Clifton’s, from “Pretty Polly Perkins of Paddington Green”.',
    earliest: 'Words printed in 1862 in Thomas Allan’s collection of Tyneside songs.',
    travelled: 'Real stone sellers were so annoyed that Ridley is said to have left the area for a while. Many now treat it as Tyneside’s second anthem, after “Blaydon Races”.',
    sources: wiki('Cushie_Butterfield')
  },
  {
    songs: ['Down By The Salley Gardens'],
    summary: 'A poem by W. B. Yeats, written to rebuild an old song from three lines he heard an old woman sing in Ballisodare, County Sligo. That song may have been “The Rambling Boys of Pleasure”. A salley is a willow.',
    earliest: 'Printed in 1889 in The Wanderings of Oisin and Other Poems.',
    otherNames: 'An Old Song Re-Sung (Yeats’s first title); Gort na Saileán.',
    travelled: 'Herbert Hughes set it in 1909 to the traditional air “The Maids of Mourne Shore”.',
    sources: wiki('Down_by_the_Salley_Gardens')
  },
  {
    songs: ['Down in The Willow Garden'],
    summary: 'An Appalachian murder ballad that probably came from Ireland in the 19th century. It is usually sung to the tune “Rosin the Beau”.',
    earliest: 'Edward Bunting noted a song called “Rose Connolly” in Coleraine in 1811. In America it was first noted in 1915, as a song already popular in West Virginia in 1895.',
    otherNames: 'Rose Connelly; Rose Conley. Roud 446.',
    recordings: 'Grayson and Whitter (late 1920s); Wade Mainer and Zeke Morris (1937); Charlie Monroe (1947), who made it popular.',
    sources: wiki('Down_in_the_Willow_Garden')
  },
  {
    songs: ['Hares on The Mountain'],
    summary: 'An English folk song that imagines young women turned into birds, hares and plants. It may be two songs that singers joined together, the other being “The Knife in the Window”.',
    earliest: 'Cecil Sharp collected many versions, including one from John Barnett of Bridgwater, Somerset, in 1906.',
    otherNames: 'Blackbirds and Thrushes; If All the Young Women; Sally My Dear; Crawling and Creeping. Roud 329.',
    travelled: 'Also found with singers in Canada and the United States. Most modern versions follow Shirley Collins.',
    recordings: 'Shirley Collins (1959), and with Davey Graham (1964).',
    sources: wiki('Hares_on_the_Mountain')
  },
  {
    songs: ['How Can I Keep From Singing'],
    summary: 'An American hymn, often wrongly called a Quaker or Shaker song. Robert Lowry, a Baptist minister, wrote the tune; the author of the words is known only as “Pauline T.”',
    earliest: 'Words printed in The New York Observer on 27 August 1868 as “Always Rejoicing”; printed with Lowry’s tune in 1869.',
    otherNames: 'Always Rejoicing; My Life Flows On.',
    travelled: 'Doris Plenn added a verse around 1950 and taught the song to Pete Seeger, whose version spread it through the folk revival. Quakers then took it up.',
    sources: wiki('How_Can_I_Keep_from_Singing?')
  },
  {
    songs: ['I\'ll fly Away'],
    summary: 'A hymn by Albert E. Brumley. The idea came while he was picking cotton and humming an older ballad, apparently “The Prisoner’s Song”.',
    earliest: 'Begun in 1928–29 and published in 1932 in the collection Wonderful Message.',
    otherNames: 'Roud 18437.',
    travelled: 'Called the most recorded gospel song. It is a standard at bluegrass jams and at New Orleans jazz funerals.',
    recordings: 'The Selah Jubilee Singers (1941); the Chuck Wagon Gang (1948).',
    sources: wiki('I\'ll_Fly_Away')
  },
  {
    songs: ['John Barley Corn (must die)'],
    summary: 'An English and Scottish song in which barley is a man who is cut down, beaten and ground, then gets his own back as beer. Links to ancient ritual have been suggested but not shown.',
    earliest: 'A Scottish relative, “Allan-a-Maut”, was written before 1568. The name John Barleycorn first appears on a London broadside of 1624.',
    otherNames: 'Sir John Barleycorn; Allan-a-Maut. Roud 164.',
    travelled: 'Robert Burns’s version of 1782 shaped most of those that came after.',
    recordings: 'William Short of Lincolnshire, recorded by Percy Grainger (1908); Fred Jordan (1960s).',
    sources: wiki('John_Barleycorn')
  },
  {
    songs: ['John Henry'],
    summary: 'A song about a Black American railway worker who drills by hand against a steam drill, wins, and dies. How much is true is debated: Big Bend Tunnel in West Virginia, Lewis Tunnel in Virginia and Coosa Mountain Tunnel in Alabama have all been named as the place.',
    travelled: 'It exists in many versions, and has been retold in stories, plays and novels.',
    sources: wiki('John_Henry_(folklore)')
  },
  {
    songs: ['Key to The Highway'],
    summary: 'A blues standard usually credited to Charlie Segar and Big Bill Broonzy, though Jazz Gillum also claimed it.',
    earliest: 'Recorded by Charlie Segar in 1940, as a twelve-bar blues.',
    travelled: 'Gillum, with Broonzy on guitar, recorded it with eight bars later in 1940. That became the usual form.',
    recordings: 'Jazz Gillum (1940); Big Bill Broonzy (1941); Little Walter (1958); Derek and the Dominos (1970).',
    sources: wiki('Key_to_the_Highway')
  },
  {
    songs: ['Peggy Gordon'],
    summary: 'A love song known in many English-speaking countries. Its earliest printed traces are American, and many later versions were collected in Canada.',
    earliest: 'Song sheets printed in New York and Boston in the 1820s and early 1830s.',
    otherNames: 'Sweet Peggy Gordon; Sweet Maggie Gordon (a stage version, 1880).',
    travelled: 'Collected mainly in Nova Scotia in the 1950s and 1960s, then taken up by Irish and Scottish groups.',
    recordings: 'Alan Mills (1959); the Dubliners (1969); the Corries (1972); Sinéad O’Connor (2002).',
    sources: wiki('Peggy_Gordon')
  },
  {
    songs: ['Roll in my Sweet Babies Arms'],
    summary: 'A traditional American song that seems to have grown out of the cowboy song “My Lula Gal”, itself from a family of bawdy British and Appalachian songs.',
    earliest: 'Recorded by Buster Carter and Preston Young in 1931, with Posey Rorer on fiddle.',
    otherNames: 'Rollin’ in My Sweet Baby’s Arms.',
    recordings: 'Flatt and Scruggs (1951); Buck Owens (1971).',
    sources: wiki('Roll_in_My_Sweet_Baby\'s_Arms')
  },
  {
    songs: ['She Moved Through The Fair'],
    summary: 'An Irish song collected in County Donegal by Padraic Colum and Herbert Hughes. Colum said he kept the last verse of a traditional song and wrote the others himself. Another collector disagreed, having met an old singer with the same words.',
    earliest: 'Printed in 1909 in Hughes’s Irish Country Songs.',
    otherNames: 'Our Wedding Day; My Young Love Said to Me; I Once Had a True Love. Roud 861.',
    travelled: 'Colum added the verse that hints the woman has died too late for the first printing. The tune is in the Mixolydian mode.',
    sources: wiki('She_Moved_Through_the_Fair')
  },
  {
    songs: ['Simple Gifts'],
    summary: 'A Shaker song from Maine, generally credited to Elder Joseph Brackett.',
    earliest: '1848. The first known mention is an advertisement for a Shaker concert that October.',
    travelled: 'Little known outside Shaker communities until Aaron Copland used the tune in Appalachian Spring (1944). Sydney Carter adapted it for “Lord of the Dance” in 1963.',
    sources: wiki('Simple_Gifts')
  },
  {
    songs: ['Sir Patrick Spens (Child 58)'],
    summary: 'A Scottish ballad of a sailor sent to sea in winter by the king. It may be invented, or may recall the drowning of nobles returning from a royal wedding in Norway in 1281, or James VI’s stormy voyage of 1589.',
    earliest: 'Printed in 1765 in Thomas Percy’s Reliques, from two Scottish manuscripts.',
    otherNames: 'Young Patrick Spens. Child 58, Roud 41.',
    travelled: 'Francis James Child gathered about eighteen versions, and none is the definitive one.',
    sources: wiki('Sir_Patrick_Spens')
  },
  {
    songs: ['Tam Lin (Child 39)'],
    summary: 'A ballad from the Scottish Borders. Janet frees Tam Lin from the Queen of the Fairies at Carterhaugh by holding on to him through every shape he is turned into.',
    earliest: 'The tale is named in The Complaynt of Scotland (1549).',
    otherNames: 'Tamlane; Young Tambling; Tomlin. Child 39, Roud 35.',
    travelled: 'Robert Burns reworked it for the Scots Musical Museum (1796). A reel of the same name is also called the Glasgow Reel.',
    sources: wiki('Tam_Lin')
  },
  {
    songs: ['The Lambton Worm'],
    summary: 'A County Durham legend about John Lambton, who pulls a strange creature from the River Wear and comes home from the Crusades to find it grown huge. C. M. Leumane turned it into a song.',
    earliest: 'The song dates from 1867, with its tune from a Tyne pantomime of that year. The legend is older.',
    otherNames: 'Roud 2337.',
    travelled: 'It passed into oral tradition, so the words vary slightly. The song moves the worm from Worm Hill at Fatfield to the larger Penshaw Hill.',
    sources: wiki('Lambton_Worm')
  },
  {
    songs: ['The Rising of the Moon'],
    summary: 'An Irish ballad by John Keegan Casey about the 1798 rebellion, based on the failed rising at Granard, County Longford. It uses the tune of “The Wearing of the Green”.',
    earliest: 'In circulation from about 1865. The first printing is given as 1866 or 1867.',
    travelled: 'Spread on broadsides in the late 19th century, and still often taught in Irish schools.',
    recordings: 'The Clancy Brothers; the Dubliners.',
    sources: wiki('The_Rising_of_the_Moon')
  },
  {
    songs: ['The Water Is Wide'],
    summary: 'A British song that Cecil Sharp put together and named from several older sources in southern England. Its verses may not have started out together.',
    earliest: 'Sharp printed it in 1906. A key ancestor, “Waly, Waly, Gin Love Be Bonny”, was printed in 1724.',
    otherNames: 'O Waly, Waly; The Water Is Deep. Related to “Jamie Douglas” (Child 204, Roud 87).',
    travelled: 'Pete Seeger made it popular in the folk revival. Benjamin Britten also arranged it, and the Irish “Carrickfergus” shares some of its lines.',
    sources: wiki('The_Water_Is_Wide_(song)')
  },
  {
    songs: ['The Wind That Shakes Barley'],
    summary: 'An Irish ballad by the Limerick poet Robert Dwyer Joyce (1836–1883), about a young Wexford rebel in 1798. Rebels often carried barley in their pockets to eat on the march. It is not the reel of the same name.',
    otherNames: 'Roud 2994.',
    travelled: 'It passed into oral tradition with many small changes, and singers often leave out the fourth verse.',
    recordings: 'Sarah Makem.',
    sources: wiki('The_Wind_That_Shakes_the_Barley')
  },
  {
    songs: ['Wayfaring Stranger', 'Poor Wayfaring Stranger'],
    summary: 'An American folk and gospel song, probably from the early 19th century. Where it came from is unclear: a Scottish ballad and a German hymn have both been suggested.',
    earliest: 'Words printed in 1858 in Joseph Bever’s Christian Songster.',
    otherNames: 'I Am a Poor Wayfaring Stranger; Wayfaring Pilgrim; the Libby Prison Hymn. Roud 3339.',
    travelled: 'The prison name comes from a dying Union soldier said to have written the words on a wall there. Burl Ives later made it his signature song.',
    recordings: 'Burl Ives (1944); Joan Baez (1969); Emmylou Harris (1980); Johnny Cash (2000).',
    sources: wiki('The_Wayfaring_Stranger_(song)')
  },
  {
    songs: ['Willie O Winsbury'],
    summary: 'A Scottish ballad in which a king means to hang his daughter’s lover, then sees him and offers him her hand instead. It may echo James V’s courtship of Madeleine de Valois.',
    earliest: 'At least 1775.',
    otherNames: 'Johnnie Barbour; Lord Thomas of Winesberry. Child 100, Roud 64.',
    travelled: 'The tune most people now use belongs to another ballad, “Fause Foodrage” (Child 89). It took hold after Andy Irvine recorded it that way.',
    recordings: 'Sweeney’s Men, sung by Andy Irvine (1968).',
    sources: wiki('Willie_o_Winsbury')
  },
  {
    songs: ['Blue Eyes Crying In the Rain'],
    summary: 'Written by Fred Rose.',
    earliest: 'Recorded by Elton Britt in early 1947, and made better known by Roy Acuff later that year.',
    recordings: 'Hank Williams (1951); Willie Nelson, on Red Headed Stranger (1975), which revived his career.',
    sources: wiki('Blue_Eyes_Crying_in_the_Rain')
  },
  {
    songs: ['Take Me Home, Country Roads'],
    summary: 'Written by Bill Danoff, Taffy Nivert and John Denver. The idea came on a drive along Clopper Road in Maryland, not in West Virginia.',
    earliest: 'Released by John Denver on 12 April 1971.',
    travelled: 'It became one of West Virginia’s official anthems in 2014.',
    sources: wiki('Take_Me_Home,_Country_Roads')
  },
  {
    songs: ['Angel From Montgomery'],
    summary: 'Written by John Prine after a friend suggested another song about old people. He made it about a middle-aged woman who feels older than she is.',
    earliest: 'On his first album, John Prine (1971).',
    sources: wiki('Angel_from_Montgomery')
  },
  {
    songs: ['Don’t Think Twice'],
    summary: 'Written by Bob Dylan in 1962. The start of the tune comes from the traditional “Who’s Gonna Buy Your Chickens When I’m Gone”, which he learned from the folk singer Paul Clayton.',
    earliest: 'Released in 1963 on The Freewheelin’ Bob Dylan.',
    recordings: 'Bob Dylan (1963); Peter, Paul and Mary, who had a top ten hit with it.',
    sources: wiki('Don\'t_Think_Twice,_It\'s_All_Right')
  },
  {
    songs: ['Girl From the North Country'],
    summary: 'Written by Bob Dylan after his first trip to England, in December 1962. Who the girl was is still argued over.',
    earliest: 'Recorded in April 1963 for The Freewheelin’ Bob Dylan.',
    recordings: 'Bob Dylan (1963), and with Johnny Cash on Nashville Skyline (1969).',
    sources: wiki('Girl_from_the_North_Country')
  },
  {
    songs: ['Simple Twist of Fate'],
    summary: 'Written by Bob Dylan, who has kept changing the words in concert ever since.',
    earliest: 'Recorded on 19 September 1974 and released in 1975 on Blood on the Tracks.',
    sources: wiki('Simple_Twist_of_Fate')
  },
  {
    songs: ['Friend of The Devil'],
    summary: 'A Grateful Dead song with music by Jerry Garcia and John Dawson, and words by Robert Hunter.',
    earliest: 'On American Beauty (1970).',
    sources: wiki('Friend_of_the_Devil')
  },
  {
    songs: ['Gentle On My Mind'],
    summary: 'Written by John Hartford after he and his wife saw the film Doctor Zhivago in 1966.',
    earliest: 'Recorded by Hartford and released in 1967 on Earthwords & Music.',
    travelled: 'Glen Campbell’s version followed within weeks, and each of them won two Grammys for it in 1968.',
    recordings: 'John Hartford (1967); Glen Campbell (1967).',
    sources: wiki('Gentle_on_My_Mind')
  },
  {
    songs: ['Witchita Lineman'],
    summary: 'Written by Jimmy Webb when Glen Campbell asked for another song about a place. It came from seeing a lineman up a telephone pole in the Oklahoma panhandle. Webb thought the demo was unfinished.',
    earliest: 'Recorded by Glen Campbell in 1968.',
    sources: wiki('Wichita_Lineman')
  },
  {
    songs: ['Big Iron'],
    summary: 'A Western ballad written by Marty Robbins, about an Arizona Ranger’s duel with an outlaw called Texas Red.',
    earliest: 'On Gunfighter Ballads and Trail Songs (September 1959).',
    travelled: 'It found a new audience through the game Fallout: New Vegas (2010).',
    sources: wiki('Big_Iron')
  },
  {
    songs: ['Church Street Blues'],
    summary: 'Written by Norman Blake. Tony Rice made it the title track of his 1983 album.',
    recordings: 'Tony Rice (1983).',
    sources: wiki('Church_Street_Blues')
  }
];

const byTitle = Object.fromEntries(DRAFTS.flatMap(({ songs, ...origins }) => songs.map(title => [titleKey(title), origins])));

export const ORIGIN_PARTS = [
  { id: 'summary', label: 'Where it comes from', rows: 5 },
  { id: 'earliest', label: 'Earliest known', rows: 2 },
  { id: 'otherNames', label: 'Other names', rows: 2 },
  { id: 'travelled', label: 'How it travelled', rows: 4 },
  { id: 'recordings', label: 'Recordings worth hearing', rows: 3 }
];
const hasWords = (origins) => ORIGIN_PARTS.some(part => origins?.[part.id]);

/**
 * What is written about where a song comes from: the saved words, or a draft.
 * A song can have a place saved and nothing written, which is not a history.
 * The drafts for tunes come with `notes` (see useTuneNotes), once loaded.
 */
export const originsOf = (song, notes = null) => {
  if (hasWords(song?.origins)) return song.origins;
  // Songs go by title; an imported tune of the same name may be another tune
  return (song?.id?.startsWith('text-') && byTitle[titleKey(song.title)]) || notes?.historyOf(song) || null;
};
