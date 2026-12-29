// How commonly a tune is played at sessions, most to least. This replaced the
// new / learning / learned marks; those are still on the songs, just not shown.
export const COMMONNESS = [
  { id: 'standard', label: 'Standard', bars: 5, hint: 'Heard at most sessions, so a good one to have' },
  { id: 'common', label: 'Common', bars: 4, hint: 'Comes up often' },
  { id: 'familiar', label: 'Familiar', bars: 3, hint: 'Turns up now and then' },
  { id: 'niche', label: 'Niche', bars: 2, hint: 'A few people may join you' },
  { id: 'rare', label: 'Rare', bars: 1, hint: 'A chance to bring something new' }
];

/** "Don’t Think Twice" and "Dont think twice" are the same song */
export const titleKey = (title = '') => title
  .normalize('NFKD')
  .toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9 ]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

// A first go, by judgement rather than by counting. A rating given in the app
// always comes before the one here.
const FIRST_GO = {
  standard: [
    'All the Good Times are Good Times are Past and Gone', 'Banks of the Ohio', 'Blue Moon of Kentucky',
    'Bury me Beneath the Weeping WIllow', "I'll fly Away", 'John Henry', 'Nine Pound Hammer',
    'Roll in my Sweet Babies Arms', 'Take Me Home, Country Roads', 'The Water Is Wide', 'Wayfaring Stranger',
    "Amazing Grace", "Angel Band", "Boil Them Cabbage Down", "Cripple Creek", "Fair And Tender Ladies",
    "In The Pines", "Little Maggie", "Long Journey Home", "Man Of Constant Sorrow", "Old Joe Clark",
    "Poor Wayfaring Stranger", "Rocky Top", "Salty Dog Blues", "Shady Grove", "Sitting On Top Of The World",
    "Swing Low Sweet Chariot", "Wabash Cannonball", "When The Saints Go Marching In", "Wildwood Flower",
    "Will The Circle Be Unbroken", "Worried Man Blues"
  ],
  common: [
    "Ain't Nobody Gonna Miss Me When I'm Gone", 'Angel From Montgomery', 'Black is The Colour Of My True Loves Hair',
    'Blue Eyes Crying In the Rain', 'Come All Ye Fair and Tender Ladies', 'Don’t Think Twice',
    'Down By The Salley Gardens', 'Down in The Willow Garden', 'Freeborn Man', 'Friend of The Devil',
    'How Can I Keep From Singing', 'Key to The Highway', 'My little Georgia Rose', 'Old Home Place', 'Peggy Gordon',
    'She Moved Through The Fair', 'The Rising of the Moon', 'The Wind That Shakes Barley',
    "Ain't Gonna Work Tomorrow", "Are You Washed In The Blood", "Careless Love", "Columbus Stockade Blues",
    "Dark Hollow", "Darling Corey", "Don't This Road Look Rough And Rocky", "East Virginia Blues",
    "Foggy Mountain Top", "Footprints In The Snow", "Going Down That Road Feeling Bad", "Goodnight, Irene",
    "High On A Mountain", "Hot Corn, Cold Corn", "I Am A Pilgrim", "Jesse James", "John Hardy", "Mama Don't 'Low",
    "My Home's Across The Smoky Mountains", "New River Train", "Pallet On Your Floor", "Pig In A Pen",
    "Pretty Polly", "Rain And Snow", "Rank Stranger To Me", "Reuben's Train", "Roll On Buddy", "Tom Dooley",
    "Way Downtown", "White House Blues", "Working On A Building", "Wreck Of The Old 97",
    "This World Is Not My Home", "If I Lose", "Don't You Hear Jerusalem Moan"
  ],
  familiar: [
    'Beeswing', 'Big Iron', 'Blue Virgina Blues', 'Blues Run the Game', 'Carolina in My Mind', 'Church Street Blues',
    'Clay Pigeons', 'Fire & Rain', "Free Fallin'", 'Gentle On My Mind', 'Ginseng Sullivan', 'Girl From the North Country',
    'Hares on The Mountain', 'Heart of Gold', 'Help me Make It Through the Night', 'Homeward Bound',
    'John Barley Corn (must die)', 'May You Never', 'Simple Gifts', 'Spencer The Rover', 'Sweet Baby James',
    'The Lonesome River', 'Witchita Lineman', 'Willie O Winsbury',
    "A Beautiful Life", "Battle of New Orleans", "Bound To Ride", "Children Go Where I Send Thee", "Crying Holy",
    "Daniel Prayed", "Do Lord", "Dooley", "Down The Road", "Drifting Too Far From The Shore", "Glendale Train",
    "Green Pastures", "He Will Set Your Fields On Fire", "He's Got The Whole World",
    "I Ain't Broke (But I'm Badly Bent)", "I Never Will Marry", "Katy Daley", "Life Is Like A Mountain Railway",
    "Little Bessie", "Midnight On The Stormy Deep", "Milwaukee Here I Come", "Ole Slewfoot", "Panama Red",
    "Precious Memories", "Rider", "Roving Gambler", "Silver Dagger", "Sweet Sunny South", "Talk About Suffering",
    "Tennessee Stud", "There's More Pretty Girls Than One", "Think Of What You've Done", "Turn Your Radio On",
    "Uncloudy Day", "Were You There", "When The Golden Leaves Begin To Fall", "When The Roll Is Called Up Yonder",
    "Where The Soul Never Dies", "Every Time You Say Goodbye", "Take Me In Your Lifeboat", "A Good Woman's Love",
    "Roses In The Snow", "Old Train"
  ],
  niche: [
    'Crying', 'Cushie Butterfield', 'For Your Love', 'How Long Have I Been Waiting for You',
    'Let the Mermaids Flirt With Me', 'Never Going Back Again', 'Place To Be', 'Simple Twist of Fate',
    'Sir Patrick Spens (Child 58)', 'Tam Lin (Child 39)', 'The Lambton Worm', 'The Lark in The Clear Air',
    'The Low Low Lands of Holland', 'Walk on Boy',
    "Angels Rejoice", "Born To Be With You", "Dry Run Creek", "Find Me Out On A Mountain Top",
    "Get In Line Brother", "Gone At Last", "Hallelujah I'm Ready", "Hobo Song",
    "I'll Remember You, Love, In My Prayers", "Jacob's Vision", "Jordan", "Last Train From Poor Valley",
    "Little White Church", "Lord, I'm Coming Home", "Memories Of Mother And Dad", "Methodist Pie", "Midnight Flyer",
    "Model Church", "Moonlight Midnight", "One Way Track", "Roll Muddy River", "Satan's Jewel Crown",
    "Singing All Day And Dinner On The Ground", "Some Day", "The Bluebirds Are Singing For Me",
    "The Legend Of The Rebel Soldier", "Train, Train"
  ],
  rare: [
    'Be Good Or Be Gone', 'Firewalking', 'Michigan', 'Sleeping Dogs', 'Sugar We’re Going Down', 'Undertow',
    "Dancing With The Angels", "God Moves In A Wind Storm", "He Said If I Be Lifted Up", "It Won't Work This Time",
    "Kneel Down And Pray Up", "Knockin' On Your Door", "Like A Train", "Lost & I'll Never Find The Way",
    "Midnight Train", "Troubles Up And Down The Road", "When The Storm Is Over", "When You Go Walking",
    "Whither Thou Go"
  ]
};

const byTitle = Object.fromEntries(
  Object.entries(FIRST_GO).flatMap(([level, titles]) => titles.map(title => [titleKey(title), level]))
);

/** The song's level, or null when nobody has rated it yet */
export const commonnessOf = (song) =>
  COMMONNESS.find(level => level.id === (song?.commonness || byTitle[titleKey(song?.title)])) || null;
