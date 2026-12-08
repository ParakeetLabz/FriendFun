// Dustfall Trail — story dialogue, voices and endings.
// Original story for VoxelRush. Hero: Cole "Dusty" Reed, a drifter mail-rider.
// A dusty trail town's water wagon never arrived.

export const VOICES = { cole:{pitch:0.7,rate:0.85,label:'Cole'}, ada:{pitch:1.0,rate:0.95,label:'Ada'}, merchant:{pitch:1.4,rate:1.25,label:'Merchant Marlowe'}, kid:{pitch:1.6,rate:1.1,label:'Pip'}, hoarder:{pitch:0.6,rate:0.8,label:'Hoarder Hobb'}, rosa:{pitch:1.1,rate:1.0,label:'Rosa'}, sam:{pitch:0.85,rate:0.9,label:'Sam'}, narrator:{pitch:0.9,rate:0.95,label:'Narrator'} };

// Reactions: short lines that open a scene when the player's earlier
// choices earned them. Keyed "chapter-dialogueKey". A rule fires when
// the named save flag is set (or >= min). They make choices echo
// through later chapters without changing any ending condition.
export const REACTIONS = {
  '3-intro': [
    { flag: 'trustAda', min: 1, who: 'ada', text: 'Cole, you helped my ranch animals when it counted. I am glad you are riding with us today.' },
  ],
  '4-mid': [
    { flag: 'trustMerchant', min: 1, who: 'merchant', text: 'You helped my shop back in town, rider, so today my planks are a gift. A gift! Do not tell anyone.' },
    { flag: 'trustAda', min: 1, who: 'ada', text: 'You chose the ranch over the shop, Cole. Marlowe still grumbles about it. Grumbles, and helps anyway.' },
  ],
  '6-end': [
    { flag: 'braveRide', who: 'kid', text: 'You rode straight through that storm for me, Mister Cole! I tell everyone! I tell the bell!' },
    { flag: 'calmGuide', who: 'kid', text: 'Your voice led me home through the storm, Mister Cole. I practice my loud voice every day now!' },
    { flag: 'trustHoarder', who: 'hoarder', text: 'Cole, I poured the first cup at the feast. Me! Hobb! And everyone said thank you!' },
  ],
};

// Chatter: short optional lines when Cole talks to a townsfolk who is
// not part of the current task. The engine cycles through them.
export const CHATTER = {
  ada: [
    { who: 'ada', text: 'The ranch hands say the well sounds happier already.' },
    { who: 'ada', text: 'Keep your hat on, rider. Dustfall wind steals hats.' },
    { who: 'ada', text: 'When I was sheriff, I once chased a runaway pig for three miles. True story.' },
  ],
  merchant: [
    { who: 'merchant', text: 'Psst. For you, rider, a discount. Five percent. Do not tell Ada.' },
    { who: 'merchant', text: 'My shop has everything! Except water. And customers. But mostly everything!' },
    { who: 'merchant', text: 'A mail-rider! Do you deliver to the canyon? I have a cousin there. He owes me money.' },
  ],
  rosa: [
    { who: 'rosa', text: 'Lemonade later, Cole! Today we celebrate. Tomorrow we celebrate too.' },
    { who: 'rosa', text: 'My cafe pie is famous. The secret is love. And cinnamon. Mostly cinnamon.' },
    { who: 'rosa', text: 'You look hungry, rider. Sit a spell. The chairs are free, the stories are free.' },
  ],
  kid: [
    { who: 'kid', text: 'Mister Cole! When I grow up I want to be a mail-rider! Or a storm-rider! Or both!' },
    { who: 'kid', text: 'I can whistle now! Listen! ... Okay, I am still learning.' },
    { who: 'kid', text: 'Did you know Comet is the fastest horse in Dustfall? I measured. With my eyes.' },
  ],
  hoarder: [
    { who: 'hoarder', text: 'I have one barrel left. Just one. And it is MY barrel. The town has the rest!' },
    { who: 'hoarder', text: 'Rosa saved me the sunny seat. Me! I have never had a sunny seat before!' },
    { who: 'hoarder', text: 'Pip asked me to teach him barrel-stacking. I am a teacher now. A teacher!' },
  ],
  sam: [
    { who: 'sam', text: 'Mornin, rider. Fences hold. Bridge holds. All good.' },
    { who: 'sam', text: 'I fixed three fences this morning. Three! Quiet work is still work.' },
    { who: 'sam', text: 'Comet looks well-fed. Good horse. Best horse in Dustfall, maybe.' },
  ],
};

export const DIALOGUES = {
  1: [
    { who:"narrator", text:"The sun sinks low over Dustfall Trail, painting the dust gold." },
    { who:"narrator", text:"Cole Reed rides in slow, mailbag bouncing, horse Comet snorting at the dust." },
    { who:"cole", text:"Easy, Comet. That is the third town this week with no water barrel out front." },
    { who:"cole", text:"I have ridden through deserts, but I have never seen a town this thirsty." },
    { who:"ada", text:"Hold up, rider! You are new here, and new folks answer to me first." },
    { who:"cole", text:"Yes, ma'am. Cole Reed, mail-rider. I bring letters, not trouble." },
    { who:"ada", text:"I am Ada. I used to be sheriff here. Now I run the ranch and most of the town." },
    { who:"ada", text:"Most folks call me Ada. The stubborn ones call me Sheriff Ada anyway." },
    { who:"cole", text:"Sheriff Ada it is, then. Pleased to meet you. Your town looks mighty dry." },
    { who:"ada", text:"You noticed fast. Our water wagon never arrived. Three days now, not a drop." },
    { who:"cole", text:"Three days? That wagon should have rolled in Monday, rain or shine." },
    { who:"ada", text:"The well is low, the creek is dust, and my ranch hands are sharing one canteen." },
    { who:"rosa", text:"Ada! Tell him about the wagon! And tell him I still have lemonade, somehow." },
    { who:"ada", text:"That is Rosa. She runs the cafe and somehow never runs out of cheer." },
    { who:"rosa", text:"Welcome to Dustfall, Cole! Stay for supper. We share what little we have." },
    { who:"cole", text:"Supper sounds wonderful. My mailbag is full of letters, but my stomach is full of trail dust." },
    { who:"rosa", text:"Then you are in luck! My lemonade is famous from here to the canyon. Well. It was, when we had water." },
    { who:"cole", text:"That is kind of you. A mail-rider learns fast: a town that shares is a good town." },
    { who:"ada", text:"We look after each other here. But looking after each other will not fill a well." },
    { who:"cole", text:"Then I will look into that missing wagon. Mail-riders follow trails. It is what we do." },
    { who:"ada", text:"You would do that? You just rode in. Most riders would ride right back out." },
    { who:"cole", text:"Comet and I do not leave a puzzle unsolved. Or a town thirsty, if we can help it." },
    { who:"narrator", text:"Ada smiles for the first time all day. Dustfall Trail has a new rider on its side." },
    { who:"ada", text:"Then rest up, Cole Reed. Tomorrow we start at the dry well. Bring your hat." },
    { who:"narrator", text:"Comet stamps a hoof, ready. Somewhere west, the last light turns the mesas pink." },
    { who:"cole", text:"I never ride without it. See you at sunrise, Sheriff Ada." }
  ],
  2: [
    { who:"narrator", text:"Morning comes hot and bright. The well stands in the town square, dry as bone." },
    { who:"ada", text:"Here it is, Cole. Our well. It used to sing when you dropped the bucket." },
    { who:"ada", text:"Now it just echoes. Even the echo sounds thirsty." },
    { who:"cole", text:"I can see the water line, way down low. Something is blocking the flow, maybe." },
    { who:"merchant", text:"Ah, the mail-rider! Marlowe, merchant, at your service! I have a proposal!" },
    { who:"merchant", text:"My shop has bottled water, priced fairly! Well, fairly for a very dry week!" },
    { who:"ada", text:"Marlowe, your prices went up three times since Monday. That is not fair, that is steep." },
    { who:"merchant", text:"Supply and demand, dear Ada! I am a businessman, not a rain cloud!" },
    { who:"ada", text:"Your shop has three barrels in the back, Marlowe. I counted them myself yesterday." },
    { who:"merchant", text:"Three? Ah. Well. Two and a half. One has a small leak. A very small leak." },
    { who:"rosa", text:"Cole, the ranch animals need water today, and so do the folks on Marlowe Street." },
    { who:"ada", text:"We have one spare barrel left. Ada needs it for the ranch, Marlowe wants it for his shop." },
    { who:"ada", text:"Cole, you are the new eyes here. Who should get our help first today?" },
    { who:"ada", text:"Help me haul water to the ranch animals, or help Marlowe sort his shop supplies?", choices:[ {label:"Help Ada and the ranch animals", set:{trustAda:1}, after:{who:"ada", text:"The ranch animals will drink tonight because of you, Cole. That is a kindness I will not forget."}}, {label:"Help Merchant Marlowe and his shop", set:{trustMerchant:1}, after:{who:"merchant", text:"A wise head for business! Marlowe remembers his friends, rider. You will see. I always remember!"}} ] },
    { who:"narrator", text:"Cole nods, rolls up his sleeves, and gets to work. The town watches and remembers." },
    { who:"cole", text:"One barrel will not fix the well, but hard work and a kind word go a long way." },
    { who:"ada", text:"Thank you, Cole. You did not have to choose, but you chose to help. That counts." },
    { who:"merchant", text:"Hmph! Well! A choice is a choice. I shall remember this, rider. I always do!" },
    { who:"rosa", text:"While you worked, I asked around. Old Pip saw the water wagon head north, not west." },
    { who:"cole", text:"North? The wagon route goes west. Why would it turn north toward the dry hills?" },
    { who:"ada", text:"That is the question. North is where the old bridge is. And the dust storms." },
    { who:"kid", text:"Mister Cole! Mister Cole! I saw wagon tracks! Big ones, going past the schoolhouse!" },
    { who:"kid", text:"I was supposed to be in school, but the tracks were right there! Right there, Mister Cole!" },
    { who:"cole", text:"Good eye, Pip! A mail-rider never ignores a sharp-eyed kid. Lead the way tomorrow." },
    { who:"narrator", text:"The sun climbs higher. The well stays dry, but the town has a clue at last." },
    { who:"ada", text:"Rest tonight, Cole. Tomorrow we follow those tracks north. It will not be easy." },
    { who:"cole", text:"Easy never delivered the mail on time. See you at dawn, Sheriff Ada." }
  ],
  3: [
    { who:"narrator", text:"Dawn breaks grey and wild. Wind howls down from the hills, carrying dust." },
    { who:"ada", text:"A dust storm is coming, Cole. We should wait it out. The trail will be blind." },
    { who:"kid", text:"Wait! Pip is gone! He ran off to follow the wagon tracks, all by himself!" },
    { who:"rosa", text:"Oh no. Little Pip took his pony and a lunch pail. He wanted to help find the water." },
    { who:"cole", text:"That brave, stubborn kid. He cannot be far. Comet, we ride. Now." },
    { who:"ada", text:"Cole, the storm will swallow the trail! Even my best riders stay home in this!" },
    { who:"cole", text:"A kid is out there alone, Ada. Mail-riders do not leave folks behind. Ever." },
    { who:"ada", text:"Then I am coming too. Two riders, two ropes, and one very loud whistle." },
    { who:"narrator", text:"They ride into the wall of dust. The wind tugs at their hats and coats." },
    { who:"ada", text:"Keep your eyes on my lantern, Cole! If we lose sight of each other, whistle twice!" },
    { who:"cole", text:"And if the wind takes the whistle? Then I will whistle louder, Sheriff!" },
    { who:"cole", text:"Pip! Pip! Shout if you can hear me! Follow the sound of my voice!" },
    { who:"kid", text:"Mister Cole? I am here! My pony got scared and ran off! I am by the big rock!" },
    { who:"ada", text:"I hear him! By the split rock, left of the trail! Hold on, Pip, we are coming!" },
    { who:"cole", text:"Pip, stay right there! I am tying a rope to Comet. Grab it when it reaches you!", choices:[ {label:"Ride straight to Pip through the storm", set:{helpedKid:1, braveRide:1}, after:{who:"kid", text:"You rode right through the storm to get me! That was the bravest thing I ever saw!"}}, {label:"Call out and guide Pip to walk to you", set:{helpedKid:1, calmGuide:1}, after:{who:"kid", text:"Your voice was like a lantern in all that dust. I just followed it home!"}} ] },
    { who:"narrator", text:"Cole keeps his voice calm and steady, so Pip knows exactly where to go." },
    { who:"kid", text:"I got it! I got the rope! You found me! You really found me!" },
    { who:"cole", text:"Of course I did, partner. You were brave to stay put and shout. That saved us time." },
    { who:"ada", text:"You did well, Pip. And you, Cole. I have ridden in storms for years. That was fine riding." },
    { who:"kid", text:"Did you see the wagon tracks? They go to the broken bridge, past the hills!" },
    { who:"kid", text:"I counted them, too. Two big wheels, one wobbly wheel. The wobbly one squeaks!" },
    { who:"cole", text:"You remembered the tracks even in a storm? Pip, you would make a fine mail-rider." },
    { who:"rosa", text:"You are all back! Soup is on, blankets are warm, and Pip is a hero of Dustfall!" },
    { who:"narrator", text:"As the storm fades, the trail north lies clear. The broken bridge waits ahead." },
    { who:"ada", text:"Tomorrow, the bridge. If the wagon crossed it, we will find out how." },
    { who:"cole", text:"Then tomorrow we fix what we can, and follow what we cannot. Goodnight, Pip." }
  ],
  4: [
    { who:"narrator", text:"The storm has passed. The trail north leads to a creek, and a broken bridge." },
    { who:"ada", text:"There it is. The old bridge. Half the planks are gone, and the rest wobble." },
    { who:"cole", text:"No wagon could cross this. It would tip straight into the creek bed." },
    { who:"merchant", text:"I followed you! I mean, I happened to be passing! With my cart of spare parts!" },
    { who:"merchant", text:"Rope, planks, nails, and one very fine hammer! All for sale, of course!" },
    { who:"ada", text:"Marlowe, we need those parts. Name a fair price this time, and mean it." },
    { who:"merchant", text:"For the bridge? For the town? Hmm. Today, just today, I will trade, not sell." },
    { who:"rosa", text:"I brought lunch and lemonade! Bridge builders need lunch. It is a rule." },
    { who:"kid", text:"I found a plank! And another! And a bucket of nails under the old signpost!" },
    { who:"cole", text:"Great hunting, Pip! Now, how do we put this bridge back together, strong and safe?" },
    { who:"narrator", text:"Cole lays the planks out like a puzzle. Long ones first, then short ones to fill the gaps." },
    { who:"sam", text:"That wobble is the middle plank. Step light, Cole. The creek bed is a long way down." },
    { who:"cole", text:"Mail-riders test every bridge with one boot first. It is in the handbook. Probably." },
    { who:"ada", text:"That plank goes there, see? The notches match. You have a builder's eye, Cole." },
    { who:"cole", text:"Mail bags taught me: heavy things low, neat things tight, and always test the middle." },
    { who:"kid", text:"Can I hammer one nail? Just one? I promise to aim at the nail, not my thumb." },
    { who:"ada", text:"One nail, Pip. With my help. Slow and steady wins the bridge." },
    { who:"narrator", text:"Hammer, rope, plank, nail. Bit by bit, the broken bridge becomes a bridge again." },
    { who:"merchant", text:"I must admit, it looks sturdy. My cart could cross that. My very fine cart." },
    { who:"cole", text:"Let us test it first. Comet, easy now. One step, then another. Steady, girl." },
    { who:"ada", text:"It holds! Cole, you and Pip and Marlowe rebuilt a bridge before lunch!" },
    { who:"rosa", text:"And look! Wagon tracks, fresh ones, crossing here toward the old mill hills!" },
    { who:"cole", text:"The wagon came this way after all. Someone drove it north on purpose." },
    { who:"ada", text:"And the drips stop just past the bridge. Whoever drove it did not want to be followed." },
    { who:"narrator", text:"Across the bridge, a faint trail of drips glints in the sun. The clues are adding up." },
    { who:"ada", text:"Tomorrow we follow the drips. Someone in those hills knows where our water went." }
  ],
  5: [
    { who:"narrator", text:"The drip trail winds up into the hills, past dry grass and quiet old fences." },
    { who:"cole", text:"These drips stop at that cabin. Smoke from the chimney, barrels stacked high." },
    { who:"ada", text:"That is Hobb's place. Hobb the hoarder. He keeps everything, and shares nothing." },
    { who:"hoarder", text:"Who is there? Go away! My barrels! My beautiful, wonderful, watery barrels!" },
    { who:"cole", text:"Easy, friend. I am Cole Reed, mail-rider. We are just here to talk, not to take." },
    { who:"hoarder", text:"Talk? Nobody talks to Hobb. They point, they laugh, and they walk away." },
    { who:"ada", text:"Hobb, the town's water wagon is here. Dustfall has been dry for days because of it." },
    { who:"hoarder", text:"The wagon driver left it! He said the bridge was broken, so he left it with me!" },
    { who:"rosa", text:"Hobb, did the driver really leave it? Or did you offer him shiny coins to leave it?" },
    { who:"hoarder", text:"Maybe a few coins. Maybe I was scared. If I have water, nobody can leave me dry." },
    { who:"hoarder", text:"When I was small, the creek by my house dried up. I promised myself: never thirsty again." },
    { who:"rosa", text:"Oh, Hobb. Nobody told us that. You were not greedy. You were frightened." },
    { who:"cole", text:"Hobb, I understand being scared. But a whole town is thirsty. Can we fix this together?" },
    { who:"hoarder", text:"Together? Nobody ever said together to me before. What does together mean?" },
    { who:"ada", text:"It means you help us bring the water home, and the town helps you feel safe." },
    { who:"hoarder", text:"You would do that? For Hobb? I have so many barrels. Too many, if I am honest.", choices:[ {label:"Talk Hobb down kindly and invite him to town", set:{trustHoarder:1, savedWater:1}, after:{who:"hoarder", text:"Together. I like that word. I will say it every day at Rosa's cafe!"}}, {label:"Outsmart Hobb with a fair trade for the water", set:{savedWater:1}, after:{who:"hoarder", text:"A fair trade, then! One barrel stays with Hobb, and the rest rolls home. Deal!"}} ] },
    { who:"narrator", text:"Cole listens first, then speaks kindly. Hobb's shoulders drop, just a little." },
    { who:"cole", text:"Hobb, keep one barrel for yourself, so you never feel dry. Share the rest, and be our friend." },
    { who:"hoarder", text:"One barrel for me, the rest for Dustfall? And I can come to Rosa's cafe?" },
    { who:"rosa", text:"You can come every day, Hobb. First lemonade is on me. Second one too." },
    { who:"kid", text:"Mister Hobb, will you teach me how you stack barrels so high? That is amazing!" },
    { who:"hoarder", text:"Teach you? Me? Well, yes! Yes, I can teach you! Nobody ever asked me that!" },
    { who:"ada", text:"Then it is settled. We hitch the wagon, load the barrels, and roll home together." },
    { who:"hoarder", text:"Wait! Take the blue barrel, too. It is my best one. It does not leak, not even a little." },
    { who:"narrator", text:"The water wagon creaks back to life, full and heavy, ready for the ride home." },
    { who:"cole", text:"Hobb, ride with us. Dustfall is about to learn your name for the right reasons." }
  ],
  6: [
    { who:"narrator", text:"The wagon rolls home at sunset, water sloshing gently, the town cheering ahead." },
    { who:"rosa", text:"They are back! The water wagon is back! Dustfall, come out and see!" },
    { who:"ada", text:"Look at that crowd! The whole town came out. Even Marlowe closed his shop early." },
    { who:"merchant", text:"I brought cups! Free cups! Today, water is on the house! Well, on the wagon!" },
    { who:"merchant", text:"Do not get used to it! Tomorrow the cups cost one smile. Two smiles for the big cups." },
    { who:"kid", text:"Mister Cole! You did it! You found our water! Can I ring the town bell?" },
    { who:"cole", text:"Ring it loud, Pip! Three rings: one for the town, one for the trail, one for friends." },
    { who:"hoarder", text:"I am nervous. What if they do not like me? What if they only like my barrels?" },
    { who:"ada", text:"Hobb, you brought the water home with us. That is what they will remember." },
    { who:"rosa", text:"Hobb, sit by me at supper. I saved you the sunny seat, and the biggest slice of pie." },
    { who:"cole", text:"Ada, the well will fill again, the ranch will drink, and the town can breathe." },
    { who:"ada", text:"You did more than find water, Cole. You reminded us how to look after each other." },
    { who:"cole", text:"That is the thing about trails, Ada. They always lead home, if you follow them right." },
    { who:"ada", text:"So, mail-rider. The road calls, I know. But Dustfall could use a rider like you.", choices:[ {label:"Stay a while and help Dustfall grow", set:{trustAda:1, stayAWhile:1}, after:{who:"ada", text:"Stay a while? Then Dustfall just got itself a mail-rider. The ranch has a spare room, Cole."}}, {label:"Ride on, but promise to return", set:{trustAda:1, promiseReturn:1}, after:{who:"cole", text:"I will ride every trail back to this town. Count on it, Sheriff Ada."}} ] },
    { who:"narrator", text:"Cole smiles, tips his hat, and looks at the town glowing in the sunset." },
    { who:"cole", text:"Wherever I ride next, Dustfall rides with me. In my mailbag, and in my heart." },
    { who:"ada", text:"Then ride safe, Cole Reed. The trail will keep a light on for you, always." },
    { who:"kid", text:"Goodbye, Mister Cole! I will practice my riding! And my shouting! And my hammering!" },
    { who:"hoarder", text:"Goodbye, Cole. Thank you for saying together. I will not forget it." },
    { who:"rosa", text:"Come back soon! The lemonade will be cold, and the pie will be warm!" },
    { who:"merchant", text:"And my shop will be open! Fair prices, I promise! Mostly fair!" },
    { who:"narrator", text:"Cole rides out as the stars come up, Comet's hooves soft on the dusty trail home." },
    { who:"narrator", text:"Somewhere behind him, the town bell rings three times. Cole counts them, and smiles." },
    { who:"cole", text:"Dustfall Trail, you were worth every dusty mile. See you down the road, friends." }
  ]
};

export const ENDINGS = [
  { id: 'trail-hero', title: 'Trail Hero', hint: 'Earn Ada\u2019s full trust, rescue Pip and save the water.' },
  { id: 'friend-of-the-town', title: 'Friend of the Town', hint: 'Help Pip and make a true friend in Dustfall.' },
  { id: 'lone-rider', title: 'Lone Rider', hint: 'Finish the trail without the other endings\u2019 trust.' },
];

export function endingFor(S) {
  const s = S || {};
  const trustAda = s.trustAda || 0;
  const trustMerchant = s.trustMerchant || 0;
  const helpedKid = !!s.helpedKid;
  const savedWater = !!s.savedWater;
  if (trustAda >= 2 && helpedKid && savedWater) {
    return {
      id: 'trail-hero',
      title: "Trail Hero",
      text: "Cole saved the water, rescued Pip, and earned Ada's full trust. Dustfall throws a sunset feast in his honour, and Hobb pours the first cup. Cole rides on a hero, knowing the town will never be thirsty and alone again.",
      tone: "hero"
    };
  }
  if ((trustAda >= 1 || trustMerchant >= 1) && helpedKid) {
    return {
      id: 'friend-of-the-town',
      title: "Friend of the Town",
      text: "Cole helped Pip and made a true friend in Dustfall, even if not every puzzle went perfectly. The town waves him off with full canteens and warm goodbyes. He leaves as a friend, and friends always come back.",
      tone: "warm"
    };
  }
  return {
    id: 'lone-rider',
    title: "Lone Rider",
    text: "Cole rides on alone, as mail-riders often do, but Dustfall is better than he found it. The well is fuller, the bridge is stronger, and the town remembers his kindness. Somewhere down the trail, another town will need him next.",
    tone: "gentle"
  };
}
