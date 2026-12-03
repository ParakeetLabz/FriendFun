// Boggle Blitz MP — 4x4 Multiplayer Word Hunt + LexiBot Solo AI.
import {
  requireSession, getCoins, addCoins, awardXp,
  updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges,
} from '../auth.js';
import { sfx as coreSfx, haptic, hapticPattern } from '../core/audio.js?v=20261125221000';

// Safe audio wrapper so even a cached core/audio.js never throws and breaks gameplay
const sfx = {
  get muted() { return Boolean(coreSfx?.muted); },
  unlock: () => coreSfx?.unlock?.(),
  toggleMute: () => coreSfx?.toggleMute?.() ?? false,
  win: () => coreSfx?.win?.(),
  levelUp: () => coreSfx?.levelUp?.(),
  tileSelect: (step = 0) => (coreSfx?.tileSelect ? coreSfx.tileSelect(step) : coreSfx?.click?.()),
  tileUndo: (step = 0) => (coreSfx?.tileUndo ? coreSfx.tileUndo(step) : coreSfx?.click?.()),
  wordValid: (len = 3, streak = 1) => (coreSfx?.wordValid ? coreSfx.wordValid(len, streak) : coreSfx?.coin?.(streak)),
  wordLong: (len = 5, streak = 1) => (coreSfx?.wordLong ? coreSfx.wordLong(len, streak) : coreSfx?.coin?.(Math.min(8, len))),
  wordDuplicate: () => (coreSfx?.wordDuplicate ? coreSfx.wordDuplicate() : coreSfx?.error?.()),
  wordInvalid: () => (coreSfx?.wordInvalid ? coreSfx.wordInvalid() : coreSfx?.error?.()),
  comboUp: (streak = 2) => (coreSfx?.comboUp ? coreSfx.comboUp(streak) : coreSfx?.comboStep?.(streak)),
  timerTick: (rem = 10) => (coreSfx?.timerTick ? coreSfx.timerTick(rem) : coreSfx?.hover?.()),
  diceRoll: () => (coreSfx?.diceRoll ? coreSfx.diceRoll() : coreSfx?.click?.()),
};
import { burstConfetti, flashEdgeVignette } from '../core/vfx2d.js';
import { createMultiplayer } from '../core/multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession() || { username: 'guest', displayName: 'Guest' };
recordWorldPlayed(session.username, 'boggle', 'Boggle Blitz MP', 'boggle.html');
completeStarterStep(session.username, 'play_game');

const $ = (id) => document.getElementById(id);
const escapeHtml = (str) => String(str ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[c]));

const BOGGLE_DICE = [
  'AAEEGN', 'ABBJOO', 'ACHOPS', 'AFFKPS',
  'AOOTTW', 'CIMOTU', 'DEILRX', 'DELRVY',
  'DISTTY', 'EEGHNW', 'EEINSU', 'EHRTVW',
  'EIOSST', 'ELRTTY', 'HIMNUQ', 'HLNNRZ',
];

// Compact built-in 3-8 letter English dictionary (~1,500+ common words)
const RAW_WORDS = (
  'ace act add age ago aid aim air ale all ally alp and ant any ape apt arc are ark arm art ash ask ate awe axe ' +
  'bad bag bah bam ban bar bat bay bed bee beg bet bib bid big bin bit boa bob bod bog boo bop bow box boy bra bud bug bum bun bus but buy bye ' +
  'cab cad cam can cap car cat caw cob cod cog con coo cop cot cow cox coy cry cub cud cue cup cur cut ' +
  'dab dad dam dan dap day deb den dew dib did die dig dim din dip doe dog don dot dry dub dud due dug duh dun duo dye ' +
  'ear eat ebb eco eel egg ego eke eld elf elk ell elm emu end eon era ere erg err eve ewe eye ' +
  'fab fad fan far fat fax fay fed fee fen few fez fib fig fin fir fit fix flu fly fob foe fog for fox fro fry fun fur ' +
  'gab gad gag gal gam gap gas gat gay gee gel gem get gig gin gip git gnu gob god goo got gum gun gut guy gym ' +
  'had hag hah ham hap has hat hay hem hen her hew hex hey hid hie him hip his hit hob hod hoe hog hon hop hot how hoy hub hue hug huh hum hun hut ' +
  'ice icy ids ilk ill imp ink inn ion ire irk its ivy ' +
  'jab jag jam jar jaw jay jet jib jig job joe jog jot joy jug jut ' +
  'keg ken key kid kin kip kit koi ' +
  'lab lac lad lag lam lap law lax lay lea led lee leg let leu lev lex ley lid lie lip lit lob log loo lop lot low lox lug luv lye ' +
  'mac mad mag man map mar mat maw max may med meg men met mew mid mig mil mix mob mod mom moo mop mow mud mug mum ' +
  'nab nag nap nay neb nee net new nib nil nip nit nob nod nog nom noo nor not now nth nub nun nut ' +
  'oaf oak oar oat odd ode off oft ohm oil old ole one opt orb ore our out ova owe owl own ' +
  'pad pal pam pan pap par pat paw pay pea peg pen pep per pet pew phi pic pie pig pin pip pit ply pod poi pol pop pot pow pro pry pub pud pug pun pup pur pus put ' +
  'qua ' +
  'rad rag rah ram ran rap rat raw ray reb red ree ref reg rem rep res ret rev rex rho rib rid rig rim rip rob rod roe rom roo rot row rub rue rug rum run rut rye ' +
  'sab sac sad sag sal sap sat saw sax say sea sec see set sew she shy sib sic sin sip sir sis sit six ski sky sly sob sod sol son sop sot sow sox soy spa spy sty sub sud sue sum sun sup ' +
  'tab tad tag tam tan tap tar tat tau tax tea ted tee ten the thy tic tie til tin tip toe tog tom ton too top tor tot tow toy try tub tug tun two ' +
  'ugh uke urn use ' +
  'van vat vee vet vex via vie vim vow ' +
  'wad wag wan war was wat wax way web wed wee wet who why wig win wit woe wok won woo wow wry ' +
  'yak yam yap yaw yay yea yen yep yes yet yew yip yon you yow yum yup ' +
  'zag zap zed zee zen zig zip zit zoo ' +
  // 4-letter words
  'able ache acid acre acts aged ages aide aids aims airs airy ajar akin also alto amid ammo anew ante anti apex arch area aria army arts arty ashy atom atop aunt aura auto avid away awed awry axis ' +
  'baby back bade bags bail bait bake bald bale ball balm band bane bang bank bare bark barn base bash bask bass bath bats bawl bead beak beam bean bear beat beck beds beef been beep beer bees beet bell belt bend bent berg berm best beta bets bias bide bids bike bile bill bind bird bite bits blab blah bled blew blip blob bloc blog blot blow blue blur boar boat bodes body bogey boil bold bole bolt bomb bond bone bony book boom boon boor boot bore born boss both bout bowl bows boxy brad brag bran brat bray bred brew brie brig brim brow buck buds buff bugs bulb bulk bull bump bums bung bunk buns bunt buoy burn burp burr bury bush busk buss bust busy buts buys buzz byte ' +
  'cabs cade cafe cage cagy cake calf call calm came camp cams cane cans cant cape caps card care carp cars cart case cash cask cast cats cave caws cede cell cent chat chef chew chic chin chip chit chop chow chug chum cite city clad clam clan clap claw clay clef clip clod clog clop clot club clue coal coat coax cobb cobs code cods coed coil coin cold cole colt coma comb come cone conk conn cons cook cool coop coot cope cops copy cord core cork corm corn cost cosy cote cots coup cove cowl cows cozy crab crag cram cran craw crew crib crop crow crud crux cube cubs cuds cues cuff cull cult cups curb curd cure curl curs curt cusp cuss cute cuts cyan cyst ' +
  'dabs dace dada dado dads daff daft dais dale dame damp dams dang dank dare dark darn dart dash data date daub dawn days daze dead deaf deal dean dear debt deck deed deem deep deer deft defy deli dell demo dens dent deny desk dewy dial dice died dies diet digs dill dime dims dine ding dink dino dint dips dire dirk dirt disc dish disk dive dock docs dodo doer does doge dogs dole doll dolt dome done dong doom door dopy dork dorm dose dote doth dots dour dove down doze drab drag dram drat draw dray drew drip drop drug drum dual dubs duck duct dude duds duel duet duff duke dull duly dumb dump dune dung dunk duns duos dupe dusk dust duty dyad dyed dyer dyes ' +
  'each earl earn ears ease east easy eats eave ebbs echo ecru eddy edge edgy edit eels eggs egos ekes elan elds elfs elks ells elms else emir emit emus ends envy eons epic eras ergo errs erst etch euro even ever eves evil ewes exam exec exit expo eyed eyes ' +
  'face fact fade fads fail fain fair fake fall fame fang fans fare farm faro fast fate fats faun fawn faze fear feat feed feel fees feet fell felt fend fern fest fete feud fiat fibs fief fife figs file fill film filo filt find fine fink fins fire firm firs fish fist fits five fixt fizz flab flag flak flam flan flap flat flaw flax flay flea fled flee flew flex flip flit floe flog flop flow flub flue flux foam fobs foci foes fogs fogy foil fold folk fond font food fool foot ford fore fork form fort foul four fowl foxy fray free fret frig frog from frow frug fuds fuel full fume fums fund funk funs furl furs fury fuse fuss fuzz ' +
  'gabs gads gaff gaga gage gags gain gait gala gale gall gals game gams gamy gang gape gaps garb gash gasp gate gats gaud gave gawk gawp gaze gear geed geek gees geld gels gelt gems gene gent germ gets ghee gibe gibs gift gigs gild gill gilt gimp gins gips gird girl girt gist give glad glee glen glib glim glob glom glop glow glue glug glum glut gnat gnaw gnus goad goal goat gobs gods goer goes gold golf gone gong good goof goon goop goos gore gory gosh goth gout gown grab grad gram gran gray grew grey grid grig grim grin grip grit grog grok groom grow grub gruel gruff grum guano guff guild guile guilt guise gulf gull gulp gums gunk guns guru gush gust guts guys gyms gyro ' +
  'hack hade hads hags haha hail hair hake hale half hall halo halt hams hand hang hank haps hard hare hark harm harp hart hash hasp hast hate hath hats haul have hawk haws hays haze hazy head heal heap hear heat heed heel heft heir held helm help heme hemp hems hens herb herd here hero hers hewn hews hick hide hied hies high hike hill hilt hims hind hint hips hire hisn hiss hist hits hive hoar hoax hobs hock hods hoed hoer hoes hogs hold hole holm holo holp holt holy home hone honk hood hoof hook hoop hoot hope hops horn hose host hots hour hove howl hows hubs huck hued hues huff huge hugs hula hulk hull hums hung hunk huns hunt hurl hurt hush husk huts hymn hype hypo ' +
  'iamb ibex iced icon idea ides idle idly idol idyl iglu ilia ilks ills imam imps inch info inks inky inns into ions iota iris irks iron isle isms itch item ' +
  'jabs jack jade jags jail jake jamb jams jane jape jars jaws jays jazz jean jeep jeer jeez jell jerk jest jets jibe jibs jiff jigs jilt jinx jive jobs jock joey jogs john join joke joky jolt josh jota jots jowl joys judo jugs juice juju juke july jump june junk jury just jute juts ' +
  'kale kame kami kart keek keel keen keep kegs kelp kelt kemp kens kept kerb kerf kern keys khan kick kids kill kiln kilo kilt kind king kins kips kirk kiss kist kite kith kits kiwi knee knew knit knob knop knot know koan kohl kois kola koph koto ' +
  'labs lace lack lacs lade lads lady lags laic laid lain lair lake lakh lama lamb lame lamp lams land lane lang lank laps lard lark lars lash lass last late lath lats laud lava lave laws lays laze lazy lead leaf leak leal lean leap lear leas leed leek leer lees leet left legs leis leku lend lens lent less lest lets levy liar lias libs lice lich lick lido lids lied lief lien lier lies lieu life lift like lilt lily limb lime limn limo limp limy line ling link linn lino lins lint liny lion lips lira lire lisp list lite lits live load loaf loam loan lobe lobo lobs loch lock loco lode lods loft loge logo logs logy loin loll lone long look loom loon loop loos loot lope lops lord lore lorn lory lose loss lost loth lots loud loup lour lout love lows luau lube luce luck luff luge lugs lull lulu lump lums luna lune lung lunk lunt lurch lure lurk lush lute lutz luve luxe lyes lynx lyre ' +
  'mace mach mack macs made mads mage magi mags maid mail maim main make mako male mall malm malt mama mana mand mane mano mans many maps mara marc mare mark marl mars mart mash mask mass mast mate math mats maul maut mawr maws maxi maxy maya mayo maze mazy mead meal mean meat meek meet mega megs meld mell melt meme memo mems mend mens menu meow mere merk mesa mesh mess meta mete mewl mews mho mica mice mics midi mids mien miff migs mike mild mile milk mill milo mils milt mime mind mine ming mini mink mino mint minx mire miri mirk miry mise miso miss mist mite mitt mixt moan moat mobs mock mode modi mods moil moke mola mold mole moll molt moly mome momi moms monk mono mons mony mood mool moon moor moos moot mope mops mopy mora more morn mort moss most mote moth mots mott mould moue moun move mown mows much muck muds muff mugs mule mull mumm mump mums mung muni muns muons mura mure murk muse mush musk muss must mute muts mutt myna myth ' +
  'nabs nade nags naif nail name nans naoi naos nape naps narc nard nark nary nave navy nays neap near neat nebby nebs neck need neem neep negs nene neon nerd ness nest nets nett neuk neum neve newt next nibs nice nick nide nidi nigh nill nils nims nine nipa nips nisi nite nits nixy node nodi nods noel noes nogg nogs noir noise nole noll nolo noma nome noms nona none nong noon nope norm nose nosy note noun nous nova nows nowt nubs nuke null numb nuns nurd nurl nuts ' +
  'oafs oaks oaky oars oast oath oats obas obes obey obia obis obit oboe obol ocas odas odds odea odes odic odor odyl offs ogam ogee ogle ogre ohed ohms oiks oils oily oink okas okay okeh okes okra olds oldy olea oleo oles olio olla omen omer omit once oner ones only onos onto onus onyx oohs oomp oons oont oose oosy oots ooze oozy opah opal oped open opes opts opus orad oral orbs orby orca orcs ordo ores orle orra orts oryx orzo osar oses ossa otic otto ouch ouds ouph ours oust outs ouze ouzo oval oven over ovum owed owes owls owns owse oxen oxes oxid oxim oyer oyes oyez ' +
  'pace pack pacs pact pacy pads page paid paik pail pain pair pale pall palm palp pals paly pams pane pang pans pant papa paps para pard pare park parr pars part pase pash pass past pate path pats paty pave pawl pawn paws pays peak peal pean pear peas peat pech peck pecs peds peed peek peel peen peep peer pees pegs pehs pein peke pela pele pelf pell pelt pend pene peni penk pens pent peon pepo peps pere peri perk perm perp pert peso pest pets pews pfft pfui phat phew phis phiz phoh phon phot phut pial pian pias pica pice pick pics pied pier pies pigs pika pike piki pila pile pili pill pily pima pina pine ping pink pins pint piny pion pipe pips pipy pirn pish piso pita pith pits pity pixy plan plat play plea pleb pled plew plex plie plod plop plot plow ploy plug plum plus pock poco pods poem poet pogy pois poke poky pole poll polo pols poly pome pomo pomp poms pond pone pong pons pony pood poof pooh pook pool poon poor poos poot pope pops pore pork port pose posh post posy pots pouf pour pout pows pram prao prau pray pree prem prep prex prey prie prig prim proa prob prod prof prog prom prop pros prow prys psis psst ptui pubs puce puck puds puff pugh pugs puja puke pula pule puli pulk pull pulp puls pulu puly puma pump puna pung punk puns punt puny pupa pups pupu pure puri purl purr purs push puss puts putt putz pyas pyes pyic pyin pyre pyro ' +
  'quad quag quai quay quey quid quin quip quit quiz quod ' +
  'race rack racy rads raff raga rage ragg rags raia raid rail rain rais raja rake raki raku rale rami ramp rams rand rang rani rank rant raps rapt rare rase rash rasp rate rath rato rats rave raws raya rays raze razz read real ream reap rear rebs reck recs redd rede redo reds reed reef reek reel rees refs reft regs reif rein reis rems rend rent repo repp reps resh rest rete rets revv revs rhea rhos rhus rial rias ribs rice rich rick ride rids rife riff rifs rift rigs rile rill rime rims rimy rind ring rink rins riot ripe rips rise risk rite ritz road roam roan roar robe robs rock rode rods roes roil role rolf roll rome romp roms rood roof rook room root rope ropy rose rosy rota rote roti rotl roto rots roue roul roup rout roux rove rows rube rubs ruby ruck rudd rude rued ruer rues ruff ruga rugs ruin rule ruly rump rums rune rung runs runt ruse rush rusk rust ruth ruts ryas ryes ryke rynd ryot ' +
  'sabe sabs sack sacs sade sadi safe saga sage sago sags sagy said sail sain sair sake saki sale sall salp sals salt same samp sand sane sang sank sans saps sard sari sark sarn sash sass sate sati saul save sawn saws says scab scad scam scan scar scop scot scow scry scud scup scut seal seam sean sear seas seat secs sect seed seek seel seem seen seep seer sees sego segs seif seis self sell sels seme semi send sene sent sept sera sere serf sers seta sets sett sewn sews shad shah sham shaw shay shea shed shes shew shim shin ship shiv shmo shod shoe shog shoo shop shot show shri shul shun shut shwa sial sibb sibs sice sick sics side sidh sift sigh sign sika sike sild silk sill silo silt sima simp sims sine sing sinh sink sins sipe sips sire siri sirs site sith sits size sizy skas skat skee skeg skep skew skid skie skim skin skip skis skit skua slab slam slap slat slaw slay sled slew slid slim slip slit sloe slog slop slot slow slub slue slug slum slur smew smit smog smug snag snap snaw sned snib snip snit snob snog snow snub snug snye soak soap soar sobs soca sock soda sods sofa soft soil soja soke sola sold sole soli solo sols soma some soms sone song sons sook soon soot soph sops sora sorb sord sore sori sorn sort soth sots souk soul soup sour sous sout sowf sown sows soya soys spae spam span spar spas spat spaw spay spec sped spew spica spik spin spit spiv spot spry spud spue spun spur sris stab stag star stat staw stay stem step stet stew stey stir stoa stob stop stot stow stub stud stum stun stye suba subs such sudd suds suer sues suet sugh suit sukh suks sulk sulu sumo sump sums sung sunk sunn suns supe sups suqs sura surd sure surf suss swab swag swam swan swap swat sway swig swim swob swop swot swum sybo syce syke syli sync syne syph ' +
  'tabs tabu tace tach tack taco tact tads tael tags tahr tail tain tait take tala talc tale tali talk tall tame tamp tams tang tank tans taos tapa tape taps tare tarn taro tarp tars tart task tass tate tats taus taut tavs taws taxa taxi teak teal team tear teas teat tech teds tedy teed teek teel teem teen tees teff tegh tegs tela tele tell tels temp tend tens tent tepa term tern test teth tets tews text thae than that thaw thee them then thew they thin thio thir this thou thro thru thud thug thus tick tics tide tidy tied tier ties tiff tike tiki tile till tils tilt time tine ting tins tint tiny tipi tips tire tirl tiro titi tivy toad toby tods tody toea toed toes toff toft tofu toga togs toil toit toke tola told tole toll tolt tolu tomb tome toms tone tong tons tony took tool toom toon toot tope toph topi topo tops tora torc tore tori torn toro torr tors tort tory tosh toss tost tote tots tour tout town tows towy toyo toys trad tram trap tray tree tref trek tres tret trey trig trim trio trip trod trog trop trot trow troy true trug tsar tsks tuba tube tubs tuck tufa tuff tuft tugs tuis tule tump tuna tune tung tuns turf turk turn tush tusk tuts tutu twae twas twee twig twin twit twos tyee tyer tyes tyin tyke tyne type typo typp typy tyre tyro tzar ' +
  'udos ughs ukes ulan ulna ulus ulva umbo umps unai unau unbe unci unco unde undo undy unit unto upas upby updo upon urbs urds urea urge uric urns urps ursa urus used user uses utas utes utis ' +
  'vacs vagi vail vain vair vale vamp vane vang vans vara vars vary vasa vase vast vats vatu vaus vavv vaws veal veep veer vees vega veil vein vela veld vele vell vena vend vent vera verb vert very vest veto vets vext viae vial vias vibe vica vice vide vids vied vier vies view viga vigs vile vill vims vina vine vino vins viny viol vire virl visa vise vita vite viva vive vivo vlei voes void vole volt vote vows vrow vugg vugh vugs vuln ' +
  'wabs wack wade wadi wads wady waes waff waft wage wags waif wail wain wair wait wake wale walk wall waly wame wand wane wans want wany waps ward ware wark warm warn warp wars wart wary wash wasm wasp wast wats watt wauk waul waur wave wavy wawl waws waxy ways weak weal wean wear webs weds week weel ween weep weer wees weet weft weir weka weld well welt wend wens went wept were wert west wets wham whap what whee when whet whew whey whid whig whim whin whip whir whit whiz whoa whom whop whot whow whup whys wice wich wick wide wife wigs wild wile will wilt wily wimp wind wine wing wink wino wins winy wipe wire wiry wise wish wisp wiss wist wite with wits wive woad wock woed woes wofs wogs woke woks wold wolf womb wonk wons wont wood woof wool woon woos woot word wore work worm worn wort wost wots wove wows wrap wren writ wych wyes wyle wynd wynn wyns wyte ' +
  'xyst ' +
  'yack yaff yagi yags yahs yaks yald yams yang yank yaps yard yare yarn yaud yaup yawl yawn yawp yaws yawy yays yeah yean year yeas yech yede yeed yegg yeld yelk yell yelp yens yeps yerd yerk yesk yest yeti yett yeuk yews yill yins yipe yips yird yirk yirr yite ylem ylke yobs yock yode yodh yods yoga yogh yogi yoke yoks yold yolk yond yoni yont yoof yoop yore york youk your yous yowe yowl yows yuan yuca yuch yuck yuga yuks yule yups yurt yutz ywis ' +
  'zags zany zaps zarf zeal zebu zeds zees zein zeks zels zeps zerk zero zest zeta zigs zill zinc zine zing zins zips ziti zits zizz zobo zoea zoic zona zone zonk zoom zoon zoos zori zouk zyme ' +
  // 5-8 letter kid-friendly words
  'about above actor acute admit adopt adult after again agent agree ahead alarm album alert alike alive allow alone along alter among anger angle angry apart apple apply arena argue arise array aside asset audio audit avoid award aware ' +
  'badge badly baker bases basic basis beach began begin begun being below bench billy birth black blame blind block blood board boost booth bound brain brand bread break breed brief bring broad broke brown build built buyer ' +
  'cable calif carry catch cause chain chair chart chase cheap check chest chief child china chose civil claim class clean clear click clock close coach coast could count court cover craft crash cream crime cross crowd crown curve cycle ' +
  'daily dance dated dealt death debut delay depth doing doubt dozen draft drama drawn dream dress drink drive drove dying ' +
  'eager early earth eight elite empty enemy enjoy enter entry equal error event every exact exist extra ' +
  'faith false fault fiber field fifth fifty fight final first fixed flash fleet floor fluid focus force forth forty forum found frame frank fraud fresh front fruit fully funny ' +
  'giant given glass globe going grace grade grand grant grass great green gross group grown guard guess guest guide ' +
  'happy harry heart heavy hence henry horse hotel house human ' +
  'ideal image index inner input issue ' +
  'japan jimmy joint jones judge ' +
  'known ' +
  'label large laser later laugh layer learn lease least leave legal level lewis light limit links lives local logic loose lower lucky lunch ' +
  'lying magic major maker march maria match maybe mayor meant media metal might minor minus mixed model money month moral motor mount mouse mouth movie music ' +
  'needs never newly night north noted novel nurse ' +
  'occur ocean offer often order other ought ' +
  'paint panel paper party peace peter phase phone photo piece pilot pitch place plain plane plant plate point pound power press price pride prime print prior prize proof proud prove ' +
  'queen quick quiet quite ' +
  'radio raise range rapid ratio reach react ready refer right rival river robin roger roman rough round route royal rural ' +
  'scale scene scope score sense serve seven shall shape share sharp sheet shelf shell shift shirt shock shoot short shown sight since sixth sixty sized skill sleep slide small smart smile smith smoke solid solve sorry sound south space spare speak speed spend spent split spoke sport staff stage stake stand start state steam steel stick still stock stone stood store storm story strip stuck study stuff style sugar suite super sweet ' +
  'table taken taste taxes teach teeth terry texas thank theft their theme there these thick thing think third those three threw throw tight times tired title today topic total touch tough tower track trade train treat trend trial tried tries truck truly trust truth twice ' +
  'under undue union unity until upper upset urban usage usual ' +
  'valid value video virus visit vital voice ' +
  'waste watch water wheel where which while white whole whose woman women world worry worse worst worth would wound write wrong wrote ' +
  'yield young youth ' +
  'arcade avatar badges blocks boggle bounce bricks bright bubble castle champion cheese clouds cookie cosmic dragon dreams energy escape galaxy gamer gaming garden gentle ghosts golden heroes hidden island jungle knight legend master meteor mighty monkey monster mystic nature nebula ninja orange palace panda pirate planet player portal potion puzzle quest rabbit racing rainbow rocket royale runner shadow shield silver skyward soccer sparkle spirit sprint stars summer sunset superblock switch target temple thunder tiger treasure trophy turbo unicorn victory voxel wizard wonder ' +
  'amazing awesome balance balloon banana battle beacon bicycle blanket blossom boulder bowling brave breeze bridge brother building butterfly calendar campfire candle canyon captain capture careful carnival cartoon cavern ceiling center century cereal certain challenge chapter charger chatter checker chicken chimney chocolate circle circus citizen classic climber coaster collect combine comfort command compass compete complete concert confirm connect conquer contest control corner cottage courage cousin cracker crater crayon create creature cricket crystal curious cushion custom ' +
  'dancing danger darling dashblox daylight dazzle decide declare defeat defend delight deliver dentist desert design desire dessert destroy detail detect develop diamond digital dinner dinosaur direct discover display distance dolphin drawer dreaming dresser driver droplet drummer duckling dungeon ' +
  'eastern eclipse editor educate effect effort eighth either elderberry electric element elephant elevator emerald emotion emperor empower enable endless engine enjoyer enough ensure entire equalled evening everyone example excite excuse exercise expand expect expert explain explore express extend extreme ' +
  'factory falcon family famous fantastic farmer fashion fastest feather feature feeling fellow festival fiction fifteen fighter figure filter finale finger finish firefly fishing fitness fixture flamingo flicker flight flipper flower flutter flying folder follow football forest forever forget forgive formal former fortune forward fossil fountain fourteen freedom freezer Friday friendly frighten frisbee frosting frozen funnel ' +
  'gadget gallery gallop gamble gameboy garlic gather gazebo general generous genius giantess giraffe glacier gladden glasses glider glitter global gloomy glorious glowing gobble goblin goldfish golfer goodbye gopher gorgeous gossip govern graceful grader grammar grandly grandma grandpa granite granted graphic grateful gravity greatly greedy greeny greeting gridiron griffin grillers grinder grizzly grocery grounder groupie growing growler grumble guarder guessing guidance guitar gumball gunner ' +
  'habitat hacker haddock haircut halfback hallway hammer hamster handful handle hanger happen happily harbor harder hardly harmony harvest hatchet haunted haven hazard header health healthy hearing hearty heater heaven heavily height helmet helper helpful herald hermit heroic herself higher highly hiking hilltop himself history hockey holder holiday hollow honest honeybee hooray hopper horizon horror hospital hostel hotter hottest hourly houseboat however huddle hugger humanly humble humor hundred hunger hungry hunter hurdle hurrah hurry husband ' +
  'iceberg icicle idealist identify ignite ignore iguana illegal illness illusion imagine imitate immense impact impair impart impatient implant imply import impose impress improve impulse incident include income increase indeed indoor induce infant infect infer infinite inflame inflate inflict inform infuse ingest inhabit inhale inherit initial inject injure inland inlet innocent inquiry insect insert inside insist inspect inspire install instant instead instinct instruct insure intact intake intend intense intent interact interest interior internal invent invest invite involve inward ironclad islander itemize ' +
  'jacket jackal jaguar jailer jamboree jangle January jarful jasmine javelin jazzy jealous jellybean jersey jester jewel jigsaw jingle jittery jobless jockey jogger joiner joining jointly joker jolly journal journey joyful joystick jubilee juggle juicer juicy July jumble jumbo jumper jumping junction junior juniper junket jurist juror justice justify jutting ' +
  'kayak keeper kennel kernel ketchup kettle keyboard keyhole keynote keypad keystone kickball kicker kickoff kidnap kidney killer kilobyte kiloton kimchi kinder kindly kindness kingly kingdom kingpin kipper kitchen kitten kitty knead kneecap kneel knife knock knoll knotty knowable knowing knowledge knuckle koala krypton kudos ' +
  'labeler laboring ladder ladle ladybug lagoon lambda lament lampoon lancer landing landmark landscape language lantern laptop larger largest larkspur laserbeam lasting lately latent latest lather latitude latter lattice laugher laughter launch laundry laurel lavish lawful lawyer layering layout leader leading leaflet league leaked leaner leapfrog learned learner learning leasing leather lecture ledger leeway legacy legalize legion leisure lemony lemonade lender length lengthen lenient lensman leopard lesser lessen lesson lethal letter lettuce leveler levered levity liable liaison liberal liberty library license lichen licker lidless lifebelt lifeboat lifeless lifelike lifeline lifelong lifetime lifted lifter ligament lightbeam lighten lighter lightly lightness lightning likable likely liken likewise lilac limber limeade limiters limited limiting limpness linchpin lineage linear linen linger linguist lining linked linker linseed lintel lioness lionize lipped lipstick liquid listen lister listing literal literary literate lithe litter little livable lively liven liveried lizard loader loading loafing loaner loathe lobbyist lobster locate location locker locket locking locust lodging loftily lofty logger logical logician logistic logjam loiter lolled lollipop loner lonely lonesome longbow longer longest longing looker lookout looming loony looped looser loosen looted looter loping lordly lordship lorgnette lorraine loser losing lotion lottery loudly lounge louse lousy lovable lovably lovely lover loving lowly loyalist loyalty lubber lucidly luckier luckiest luckily ludicrous luggage lukewarm lullaby lumber lumbar lumen luminary luminous lumpish lumpy lunacy lunar lunatic lunchbox luncheon lungful lunker lupine lurcher lured lurer luridly lurking luscious lushly luster luxury lyingly lymph lynchpin lyrical lyricist ' +
  'games trees books words hands homes times faces names hopes notes rooms doors cars bikes lines boys girls birds stones rocks hills lakes roads towns cities songs moves likes loves lives makes takes gives comes looks finds tells shows hears feels walks talks runs jumps reads writes draws sings dances smiles laughs helps works grows knows thinks brings keeps holds turns starts stops opens closes played playing players faster slower higher lower bigger smaller older newer shorter stronger warmer colder cleaner closer sooner earlier better ' +
  // M-Z 5-8+ letter everyday vocabulary & common inflections
  'machine magnet mailbox mainly making mammal manage manner manual marble margin market marvel master matter mature meadow meaning measure medial medium melody member memory mental mentor merchant mercy merely merge merit message metallic method metric middle mighty migrate million mimic mineral mingle minimal minimum minority minute miracle mirror mischief misery mission mistake mixture mobile modern modest modify module moment Monday monkey monster monthly morning mortal mostly mother motion motive motoring mountain mousey mouthful movable movement muffin muffler multiple multiply mumble mummy murder muscle museum music musical musty mutate mutter mutual mystery mythic ' +
  'namely napkin narrow nation native nature nearby nearly neatest nebula nectar needed needle neglect neighbor neither nephew nervous nestle network neutral newest nicely nickel nimble ninety ninthly noble nobody nodding noise noisy nomad noodle normal northly notable notably notice notify notion novel novice nowhere nuclear nugget number numeral numerous nursemaid nursery nurture nutmeg nutrient ' +
  'object oblige obscure observe obtain obvious occasion occupy occur oceanic october oddity offend offerer office officer official offset oftenest olive olympic omega onward opaque opener openly operate opinion opponent oppose optic optimal option oracle orange orbit orchard orderer orderly ordinary organ organic orient origin ornament orphan other otherwise otter ounce outcome outdoor outer outfit outing outlet outline output outrage outside ovally ovenware overact overall overcast overcome overdo overdue overflow overjoy overlap overly overnight oversee overtake overtime overview owner ' +
  'pacific package packet paddle padlock pageboy pageant painful painter painting pairer palace palette pallet palmtop pamphlet pancake panda panelist panic pansy panther pantry papered parade parcel pardon parent parish parker parlor parrot partial partner passage passing passion passive passport password pastry pasture patcher patent pathway patient patrol patron pattern pause paved pavement pavilion payable payment peaceful peachier peanut pearly pebble pecan pedal peddle peekaboo peeler pelican pellet penalty pencil pendant pending penguin pennies people pepper percent perfect perform perfume perhaps period perish permit person persuade petal petite petition phantom phase phaser phoenix phonebook photoed phrase physical piano picket pickle picnic picture pieced piercer pigeon piglet pilgrim pillar pillow pilotage pimpernel pineapple pinpoint pioneer pipeline pirate pistol piston pitcher pitiful pivot pixel pizza ' +
  'placed placement places placid plague plainest plainer plainly planet planner planted planter plastic plateau platform platter playful playing pleased pleasure pledge plenty pliers plight plodder ploppers plotter plowing plugged plumber plummet plumpness plunger plural pluses plushly pocketed podium poems poetess poetic poetry pointed pointer pointless poison pokey polarize police policy polish polite pollen pollute poloists polygon polymer pompom ponder ponders ponies pontoon poodle poorer poorest popcorn poplar popular porchway porgy porous portal porter portion portrait portray poseur position positive possess possible postal poster posture potato potent potion pottage potter pottery pouching poultry pounce pounder pouring powder powerboat powerful practice praise prankster prawn prayer preach precede precise predict prefer prefix prepare present preserve preside pressers pressure pretend pretty prevail prevent preview previous pricey prideful priest primary primate primer prince princess principal principle printed printer printout priority prism prison privacy private prize winner problem proceed process proclaim procure produce product profile profit program progress project prolong promise promote prompt pronged pronoun proofed proper property prophet propose prospect protect protein protest prouder proudest proven proverb provide province provost prowl prowler prudent prune prying psalm pseudo psyche public publish puddle puffin puller pulley pullover pulse pumice pummel pumpkin puncher punctual puncture punish puppet puppy purchase purebred purely purest purify purple purpose purse pursue pursuit pushcart pusher pushing puzzle puzzled puzzler ' +
  'quackery quadrangle quadrant qualify quality quantity quarrel quarry quarter quartet quartz quaver queenly quench query quested question quicken quicker quickest quickly quieted quieter quietest quietly quill quilted quilter quintet quirky quiver quizzed quizzical quota quote quoted quotes ' +
  'rabbit rabble raccoon racetrack races radar radial radiant radiate radical radish radius raffle rafter ragged ragtime raiding railcar railing railroad railway rainbow raindrop rainfall rainy raise raised raiser raisin rallying ramble rambler rampage rampart rancher random ranger ranking ransom rapidest rapidly rapport rapture rarely rascal rashly raspberry ratchet rather rating ratio ration rattle rattler ravage raven ravenous ravine rawest rawhide rayless razor reach reached reaches react reacted reaction reactive reactor reader readily reading ready realest reality realize really realm ream reapply rearms reason reasoned rebel rebuild recall recede receipt receive recent recess recipe recite reckon reclaim recline recognize recoil collect record recorded recorder recover recruit redact redeem reduce reedier reedy reefers reeked reeking reeled refer referred refine reflect reform refrain refresh refuge refund refuse regain regard regime region register regress regret regular reignite reinject reject rejoice rejoin relate related relation relative relax relaxed relay release relent reliable relief relieve religion relish reload rely remain remainder remark remedy remember remind reminder remit remnant remote remove rename render renew renown rental repair repeat repel repent replace replay reply report reported reporter repose represent repress reprint reproach reproduce reptile republic request require rescue research resemble resent reserve reside resign resist resolve resort resource respect respond response restate restful resting restore restrain restrict result resume retail retain retell rethink retire retort retract retreat retrieve return reveal revenge revenue revere reverse revert review revise revive revoke revolt reward rewind rewrite rhythm ribbon richard richer richest riddle rider ridge rifle rigged righted rightful rightly rigid rigor rimless ringer rinse rioter ripen ripper ripple risen rising risky ritual rivaled rivalry rivera riverbank riverbed riverside roadbed roadmap roadside roadway roamer roaring roasted toaster robber robbery robin robotize robust rockery rocket rocking rocky rodent rodeo rogue roller rolling roman romance romantic roofed rooftop rookie roomy rooster rooted ropeway rosary rosebud rosemary roster rosy rotate rotation rotten rotunda rougher roughly roundel rounder roundest roundup route routed router routine rover rowing royalist royalty rubber rubbish rubble ruby rudder rudely rugged ruined ruinous ruler ruling rumble rumbling rumor runner running runway rupture rural rushers rushing russet rustic rustle rutted ' +
  'sabbath saber sable sabotage sackful sacred saddle sadness safari safely safest safety saffron sagely sagger sailed sailor saintly salad salary salable salient saline saliva sallow salmon salon saloon salsa salted salty salute salvage salvation same sample sampler sanctum sandal sandbox sandier sandy sanely sanity sapling sapphire sarcasm sardine sashay sassy satan satchel satin satire satisfy saturate Saturday sauce saucer saucy sauna saunter sausage savage savanna saved saver saving savior savor savory sawbuck sawdust sawmill sawyer saxon saying scabbed scald scale scaled scales scallop scalp scamper scan scanned scanner scanty scape scarab scarce scarcely scare scared scarecrow scarf scarlet scatter scene scenic scent scheme scholar school schooner science scissor scoff scold scoop scooter scope scorch score scored scorer scorn scorpion scotch scour scout scowl scramble scrap scrape scratch scrawl scream screech screen screw scribble scribe script scroll scrub scruff scrunch sculptor sculpture scythe seabird seafood seagull sealers sealing seamy seaport search searched searcher season seasonal seated seating seawall seaweed second secondly secret secrete section sector secular secure security sedan sedate seduce seeable seeding seeing seeker seeking seemly seesaw segment seize seldom select self selfish seller selling semantic semester semi senate senator sender senior sense sensed senses sensor sensory sentence separate sequel sequence serene serial series serious sermon serpent servant serve served server service session settle settled settler seven seventh seventy several severe severely sewer sewing shabby shack shade shaded shades shadow shadowy shady shafted shaggy shaker shaking shallow shameless shampoo shamrock shanty shape shaped shaper shapes share shared sharer shares shark sharp sharpen sharper sharpest shatter shave shaved shaver shaving shawl shear shears sheath shedder sheen sheepish sheer sheeted shelf shellac shelter shelve shepherd sheriff shield shift shifted shifter shifty shimmer shinier shiny shipper shipping shirk shirted shiver shock shocked shocker shoddy shoelace shoemaker shooter shooting shopped shopper shopping shorebird shoreline shorty shortly shorten shorter shortest shotgun should shoulder shout shouted shouter shove shoved shovel shover showbiz showcase showered showing showman shown showoff showy shrank shredder shrewd shriek shrill shrimp shrine shrink shroud shrub shrug shrunk shudder shuffle shuffler shunned shunt shutter shuttle shyly sibling sickened sicker sickest sickly sickness sidecar sidelong sideline sideshow sidestep sidewalk sideways siding siege sierra siesta sifter sighed sightly signal signed signer signet signify silence silent silica silicon silkier silky sillier silliest silly silver silvery similar simple simpler simplest simply simulate since sincere sinew sinful singed singer singing single singly singular sinister sinker sinner siphon siren sister sitcom sited sitting situate sixfold sixteen sixth sixty sizable sizeup sizzle skate skated skater skates skating sketch sketchy skewed skewer skiable skidder skillet skillful skimmer skimpy skinned skinny skipjack skipper skipping skirmish skirted skittish skulked skullcap skunk skydiver skyhook skylight skyline skyward slacker slacken slalom slammed slander slang slanted slapstick slasher slate slated slather slaughter slave slayer sledding sleeker sleekest sleeper sleepy sleet sleeve sleigh slender slept slice sliced slicer slicker slickest slide slider sliding slighter slightest slightly slimier slimline slimmer slimmest slimy slinger slinky slipper slippery slit slither sliver slobber slogan sloped sloping sloppy slot slotted slouch slough slovenly slower slowest slowly sludgy slugger sluggish sluice slumber slumped slung slunk slurp slurry slushy slyly smack smaller smallest smarted smarter smartest smasher smear smelliest smelly smelt smelter smile smiled smiles smirked smitten smock smoggy smoked smoker smokey smoking smooth smoother smoothest smother smudge smudgy smugly smuggler smuggle snacked snacks snaffle snagged snail snake snaked snakes snappy snapshot snared snarl snatch snazzy sneak sneaker sneaking sneaky sneer sneeze snicker snide sniffed sniffer sniffle snippy sniper snippet snobbery snobby snooze snore snorkel snort snouted snowballed snowbird snowbound snowdrop snowfall snowplow snowy snubbed snuck snuff snuggle soaked soaker soapy soared soaring sobbed soberly soccer social society socked socket soda sodium sofa soften softer softest softly soggy soiled solace solar soldered soldier sole solely solemn solicit solid solidify soloed soloist solution solve solved solver somber somebody someday somehow someone something sometime somewhat somewhere sonata songbird sonnet sonny sooner soonest soothe soother soothing sooty sopping soprano sorbet sordid sorely sorrel sorrow sorrowful sorry sorted sorter sorting sought soul soulful sounder soundest soundly soupier soupy source sourced sourly sourness south southern souvenir sovereign sowed sower spacebar spaced spaces spade spaniel spank spanner spare spared sparer sparkler sparkle sparked sparrow sparse spasm spatter spawn speak speaker speaking spearhead special species specify specimen specked speckle specs spectacle spectrum speech speeder speedway speedy speller spelling spend spender spending spent sphere sphinx spice spiced spices spicy spider spigot spiked spiky spilled spiller spinage spinach spinal spindle spine spiny spiral spire spirit spirited spiteful splash splashy splatter splay splendid splendor splice splinter split splitter splurge spoil spoiled spoiler spoke spoken spokesman sponge spongy sponsor spoofed spooky spooled spoonful sporty spotlight spouse spouted sprain sprang sprawl spray sprayed sprayer spread spreader spree sprig springer springy sprinkle sprint sprinter sprite sprocket sprout spruce sprung spryest spudded spumed spunky spurge spurned spurt sputter spyglass squad squall squander square squared squarer squares squash squashy squat squatter squawk squeak squeaky squeal squeamish squeeze squeegee squelch squid squint squire squirm squirrel squirt squishy stable stacked stacker stadium staffed stagger stagnant stain stained stainer stair stairway stake staked stale stalest stalker stall stallion stalwart stammer stamp stamped stamper stance standee standing standout standpoint stanza staple stapler starlight starlit starred starring starter starting startle startup starve state stated stately states static station statue stature status staunch stayed stays steadier steady steak steal stealth steam steamed steamer steamy steed steel steely steepen steeper steepest steeple steerage steered stemless stencil stepfather stepmother stepped stepper stepping stereo sterile sterling sternly stewed stickler sticky stiffen stiffer stiffest stifle stigma stillest stilly stilts timbered timely timer times timetable timidly tinder tingle tingly tinker tinkle tinsel tinted tipper tiptoe tiptop tirade tiredly tireless tiresome tissue titan title titled titles toadstool toasted toaster tobacco toddler toffee together toggle toilet token tolerate tollgate tomato tombstone tomorrow tonal tonearm tongue tonic tonight tonnage tonsil toolbox toolkit toothache toothed toothy topcoat topic topaz topple topside topsoil torch tore torment tornado torpedo torrent tortoise tossup total totaled totally totem totter touchy toughen tougher toughest tourney touted toward towards towel towered towhead townie township toxics trace traced tracer traces track tracked tracker tracks tractor trade traded trader trades traffic tragedy trail trailed trailer trailing train trained trainer training trait traitor tramcar trample trance tranquil transact transfer transform transit translate transmit transpire transport trapper trashy trauma travel traveled traveler traverse trawler trayful treadle treasure treat treated treaty treble treehouse treeless trekker trellis tremble tremor trench trend trendy trespass trial triangle tribal tribe tribute trickery tricky tricycle trident tried trier tries trifle trigger trill trilogy trimly trimmed trimmer trinity trinket trio tripped tripper tripping triumph trivia trivial trolley trombone troop trooper trophy tropical trouble troubled trough troupe trouser trout trowel truant truce trucked trucker trudged truest truly trump trumpet trundle trunk trust trusted trustee trusty truth truthful tryout tshirt tubular tucked tucker Tuesday tugboat tuition tulip tumble tumbler tummy tumor tundra tuned tuner tunic tunnel turban turbine turbo turf turkey turmoil turnip turnout turnover turnpike turret turtle tusker tutor tuxedo twang tweak tweed tween tweet twelve twentieth twenty twice twiddle twiggy twilight twin twinge twinkle twirl twist twisted twister twitch twitchy twitter twofer twofold tycoon typhoon typical typify typing tyrant ' +
  'udder ugly ulcer ultimate umber umbrella umpire unable unarm unarmed unary unasked unaware unbend unbind unborn unbox unbroken unbuckle unburden unbutton uncanny unchain uncivil unclasp uncle unclean unclear uncloak uncoil uncommon uncork uncouple uncover uncross uncut underact undergo underlie underline undoing undone undress undue unduly unearned uneasy uneven unfair unfasten unfeel unfit unfold unforced unframed unfurl ungodly unguided unhappy unharmed unhealthy unheard unhinge unholy unhook unicorn uniform unify union unique unit unite united unity universe unjust unkind unknown unlace unlatch unlawful unleash unless unlike unlikely unload unlock unlucky unmade unmask unmixed unmoved unnamed unpack unpaid unpaved unplug unripe unroll unruly unsafe unsaid unscathed unseen unsettle unshaken unsigned unskilled unsolved unsound unspoiled unspoken unstable unsteady unstuck untamed untangle untested untidy untie until untimely untold untamed untried untrue unused unusual unveil unwanted unwell unwind unwise unwrap unwritten unyoke unzip upbeat update upgrade upheaval uphill uphold upkeep upland uplift upload upon upper upright uproar uproot upset upshot upside upstage upstairs upstart upstream uptake uptown upward uranium urban urchin urge urged urgent usable usage useful user usual usually usurp utensil utility utilize utmost utopia utter utterly ' +
  'vacant vacate vacation vaccine vacuum vagabond vagrant vaguely vainly valiant valid validate valley valor valuable value valued values valve vampire vandal vanilla vanish vanity vanquish vantage vaporize variable variant variety various varnish varsity vary vastly vault vaulted vaulter vector veer vegan vehicle veil veiled vein velocity velvet velour vendor veneer venom vent vented venture venue verb verbal verdict verify vermin vernal versatile verse version versus vertex vertical very vessel vestige veteran vetoed vexed viable viaduct vial vibrant vibrate vicar vice vicinity vicious victim victor victory video viewed viewer viewing vigil vigilant vigor viking vilely village villain vim vinegar vineyard vintage vinyl violate violent violet violin viper viral virgin virtual virtue virus visa visage visible visibly vision visit visited visitor visor vista visual vital vitamin vivid vividly vixen vocal vocalist vocation vodka vogue voice voiced voices voided volatile volcano volley voltage volume volumes volunteer vomit voodoo vortex vote voted voter votes vouch voucher vow vowel voyage voyager vulgar vulture ' +
  'waddle waded wader wafer waffle wagged waggle wagon waist waited waiter waiting waitress waive waken walked walker walking wallet wallop wallow walnut walrus waltz wander wandered wanderer wane wanted wanting wanton warble warded warden wardrobe warfare warehouse warm warmed warmer warmest warmly warmth warned warning warp warped warrant warrior wary washed washer washing waspish waste wasted waster wasteful watch watched watcher watchful watching water watered waterfall waterfront watery wave waved waver waves waving waxed waxen wayfarer waylay wayside wayward weaker weakest weakly wealth wealthy weapon wear wearable wearer weary weasel weather weave weaved weaver webby wedded wedding wedge wedged wedlock Wednesday weeded weedy weekend weekly weepers weeping weigh weighed weight weighty weirdo welcome welcomed welcomes weld welded welder welfare welling welter western wettest whack whacked whaler wharf whatever wheat wheel wheeled wheeler wheeze whelp whenever whereas whereby wherein whereof whereon wherever whether whey which whiff whimper whimsy whine whined whinny whipper whippet whirled whirlpool whisk whisker whiskey whisper whistle whistler white whiten whiter whitest whittle whizzed whoever whole wholly whom whoop whoosh wicked wicker wicket widely widen wider widest widow width wield wiggled wiggle wildcat wilder wildest wildlife wildly willful willing willow wimpy wince winded window windpipe windshield windsock windy winged winger winked winker winner winning winter wintry wiped wiper wire wired wireless wiring wiry wisdom wisely wiser wisest wishful wishing wisp wispy wistful witch witchery withal withdraw wither withheld withhold within without witness wittier wittiest witty wizard wobble wobbly woeful woken wolfish womanly wombat wonder wondered wonderful wonted wooden woodsy woodwind woody woofer wooing woolen wooly worded wording wordless wordy work worked worker working workman workout workshop world worldly wormy worn worried worrier worry worse worsen worship worst worth worthy wouldst wound wounded wove woven wrack wrangle wrap wrapped wrapper wrath wreak wreath wreck wrecked wrecker wrench wrest wrestle wrestler wretch wriggle wring wringer wrinkle wrinkly wrist writ write writer writes writhe writing written wronged wrongful wrongly wrote wrought wryly ' +
  'friend father spring breakfast coffee burger tennis basket shining smiling laughing talking helping taking giving coming looking finding telling drawing sleeping thinking stopping opening closing liking living moving turning keeping holding bringing ' +
  'stars clouds dreams sparks flashes tracks trains bakes baked baker jumps jumped jumping jumper paints painted painter storms walks walked walker talks talked talker smiles smiled laughs laughed plays cards boards tiles letters planets rockets castles dragons wizards pirates monsters gardens flowers friends fathers mothers sisters brothers rivers bridges towers streets markets windows mirrors shadows secrets numbers circles squares angles corners tables chairs apples oranges cookies puzzles quests heroes badges shields swords arrows nights mornings winters summers springs autumns oceans valleys islands forests jungles deserts canyons ' +
  'xenon xerox xylem yachted yachting yanked yapping yardage yardarm yarn yawned yawning yearly yearn yearned yeast yeasty yelled yelling yellow yellowed yellower yellowy yeoman yesman yesterday yield yielded yielding yodel yodeled yoga yogi yogurt yokel yonder young younger youngest youngster your yours yourself youth youthful yowl yowled yucca yuletide yummy ' +
  'zany zapper zealot zealous zebra zenith zephyr zeroed zeroes zesty zigzag zigzagged zinced zinger zinnia zippered zippy zodiac zombie zoned zoning zoo zookeeper zoomed zooming zucchini '


  ).trim().split(/\s+/);

const DICT = new Set(RAW_WORDS.map((w) => w.toUpperCase()));

// Build prefix Trie once for <1ms full-board solving & quality guarantees
const TRIE = {};
for (const w of DICT) {
  let node = TRIE;
  for (let i = 0; i < w.length; i++) {
    const ch = w[i];
    if (!node[ch]) node[ch] = {};
    node = node[ch];
  }
  node.$ = w;
}

const SCORE_TABLE = [0, 0, 0, 1, 3, 6, 10, 15, 22, 22, 22];
function scoreWord(word) {
  return SCORE_TABLE[Math.min(10, word.length)] || 22;
}

const MODES = {
  blitz: { label: '⚡ 60s Blitz', seconds: 60 },
  classic: { label: '⏳ 90s Classic', seconds: 90 },
  zen: { label: '🧘 Zen', seconds: 0 },
  daily: { label: '📅 Daily', seconds: 75 },
};

let currentMode = 'blitz';
let board = [];
let rotation = 0; // 0, 1, 2, 3 (90-degree visual/logical views)
let roundId = 1;
let roundEndsAt = 0;
let roundActive = false;
let selectedPath = []; // array of board indices [0..15]
let isDragging = false;
let dragMoved = false;
let dragPointerId = null;
let dragStartX = 0;
let dragStartY = 0;
let dragDownIdx = -1;
let dragDownWasLast = false;
let dragPointerPos = null; // { x, y } relative to gridWrapEl for live rubber-band line
let lastDragActionAt = 0;
let myScore = 0;
let myWords = [];
let sessionCoins = 0;
let botScore = 0;
let botWords = [];
let botQueue = [];
let nextBotTime = 0;
let remoteScores = new Map(); // clientId -> { name, score, words }
let lastBroadcastRoundId = 0;
let boardSolutions = new Map(); // word -> path[]
let boardMaxScore = 0;
let bonusTileIdx = -1;
let hintsRemaining = 3;
let activeHintWord = null;
let streakCount = 0;
let streakExpiresAt = 0;
const STREAK_WINDOW_MS = 9500;

function seededRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6D2B79F5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getDailySeed() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function neighborsOf(idx) {
  const r = Math.floor(idx / 4);
  const c = idx % 4;
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 4 && nc >= 0 && nc < 4) out.push(nr * 4 + nc);
    }
  }
  return out;
}

const NEIGHBORS = Array.from({ length: 16 }, (_, i) => neighborsOf(i));

function isAdjacent(a, b) {
  const ra = Math.floor(a / 4), ca = a % 4;
  const rb = Math.floor(b / 4), cb = b % 4;
  return Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1 && a !== b;
}

function solveBoard(b) {
  const solutions = new Map();
  const used = new Array(16).fill(false);
  const path = [];

  function dfs(idx, node) {
    const tile = b[idx];
    let cur = node;
    for (let i = 0; i < tile.length; i++) {
      cur = cur[tile[i]];
      if (!cur) return;
    }
    used[idx] = true;
    path.push(idx);
    if (cur.$ && !solutions.has(cur.$)) {
      solutions.set(cur.$, [...path]);
    }
    for (const n of NEIGHBORS[idx]) {
      if (!used[n]) dfs(n, cur);
    }
    used[idx] = false;
    path.pop();
  }

  for (let i = 0; i < 16; i++) {
    dfs(i, TRIE);
  }
  return solutions;
}

function rollRawBoard(rng = Math.random) {
  const arr = [...BOGGLE_DICE];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.map((die) => {
    const ch = die[Math.floor(rng() * die.length)];
    return ch === 'Q' ? 'QU' : ch;
  });
}

function isGoodBoard(b, solutions) {
  let vowels = 0;
  const distinctVowels = new Set();
  for (const t of b) {
    if ('AEIOU'.includes(t)) {
      vowels++;
      distinctVowels.add(t);
    }
  }
  if (vowels < 5 || vowels > 7 || distinctVowels.size < 3) return false;
  if (solutions.size < 22) return false;
  let long4 = 0;
  let long5 = 0;
  for (const w of solutions.keys()) {
    if (w.length >= 4) long4++;
    if (w.length >= 5) long5++;
  }
  return long4 >= 8 && long5 >= 2;
}

function rollBoard(mode = currentMode) {
  const rng = mode === 'daily' ? seededRng(`boggle-daily-${getDailySeed()}`) : Math.random;
  let bestBoard = null;
  let bestSolutions = null;
  let bestCount = -1;
  for (let attempt = 0; attempt < 28; attempt++) {
    const candidate = rollRawBoard(rng);
    const sols = solveBoard(candidate);
    if (isGoodBoard(candidate, sols)) {
      return candidate;
    }
    if (sols.size > bestCount) {
      bestCount = sols.size;
      bestBoard = candidate;
      bestSolutions = sols;
    }
  }
  return bestBoard || rollRawBoard(rng);
}

function findWordPath(word, b = board, preferredPrefix = null) {
  const target = word.toUpperCase();
  const used = new Array(16).fill(false);
  const path = [];
  function dfs(idx, pos) {
    const tile = b[idx];
    if (!target.startsWith(tile, pos)) return false;
    used[idx] = true;
    path.push(idx);
    const nextPos = pos + tile.length;
    if (nextPos === target.length) return true;
    for (const n of NEIGHBORS[idx]) {
      if (!used[n] && dfs(n, nextPos)) return true;
    }
    used[idx] = false;
    path.pop();
    return false;
  }
  if (preferredPrefix && preferredPrefix.length > 0 && b === board) {
    let pos = 0;
    let validPrefix = true;
    for (const idx of preferredPrefix) {
      if (!target.startsWith(b[idx], pos)) { validPrefix = false; break; }
      used[idx] = true;
      path.push(idx);
      pos += b[idx].length;
    }
    if (validPrefix) {
      if (pos === target.length) return [...path];
      const last = path[path.length - 1];
      for (const n of NEIGHBORS[last]) {
        if (!used[n] && dfs(n, pos)) return [...path];
      }
    }
    used.fill(false);
    path.length = 0;
  }
  for (let i = 0; i < 16; i++) {
    if (dfs(i, 0)) return [...path];
  }
  return null;
}

function findBotWords(solutions) {
  const all = [...solutions.keys()].filter((w) => w.length >= 3 && w.length <= 7);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, 12);
}

// Rotated display mapping so Shuffle View rotates the 4x4 grid cleanly without breaking paths
function displayToBoardIdx(dispIdx) {
  let r = Math.floor(dispIdx / 4);
  let c = dispIdx % 4;
  for (let i = 0; i < rotation; i++) {
    const nr = 3 - c;
    const nc = r;
    r = nr;
    c = nc;
  }
  return r * 4 + c;
}

const gridWrapEl = $('boggle-grid-wrap');
const pathSvgEl = $('boggle-path-svg');
const fxLayerEl = $('boggle-fx-layer');
const boardCardEl = document.querySelector('.boggle-board-card');
const gridEl = $('boggle-grid');
const curWordEl = $('current-word');
const feedbackEl = $('word-feedback');
const scoreEl = $('hud-score');
const timerEl = $('hud-timer');
const coinsEl = $('hud-coins');
const roundEl = $('hud-round');
const foundListEl = $('found-words-list');
const yourWordsBadgeEl = $('your-words-badge');
const boardFoundCountEl = $('board-found-count');
const boardRankEl = $('board-rank');
const scoreboardEl = $('mp-scoreboard');
const feedEl = $('mp-feed');
const modalEl = $('round-modal');
const modalTitleEl = $('round-title');
const modalTrophyEl = $('round-trophy');
const modalSummaryEl = $('round-summary');
const masteryBarFillEl = $('mastery-bar-fill');
const modalBoardPreviewEl = $('modal-board-preview');
const missedWordsListEl = $('missed-words-list');
const missedDefineEl = $('missed-define-link');
const streakBadgeEl = $('streak-badge');
const streakLabelEl = $('streak-label');
const streakBarFillEl = $('streak-bar-fill');
const pbScoreEl = $('pb-score');
const pbLongestEl = $('pb-longest');
const pbLexiconEl = $('pb-lexicon');

let mp = null;

function getPB() {
  try {
    const raw = localStorage.getItem(`bv_boggle_pb_${session.username}`);
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      bestScore: Number(parsed?.bestScore) || 0,
      longestWord: String(parsed?.longestWord || ''),
      bestWords: Number(parsed?.bestWords) || 0,
    };
  } catch {
    return { bestScore: 0, longestWord: '', bestWords: 0 };
  }
}

function savePB(pb) {
  try {
    localStorage.setItem(`bv_boggle_pb_${session.username}`, JSON.stringify(pb));
  } catch { /* ignore */ }
}

function getLexicon() {
  try {
    const raw = localStorage.getItem(`bv_boggle_lexicon_${session.username}`);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function recordLexiconWord(word) {
  const lex = getLexicon();
  if (lex.has(word)) return false;
  lex.add(word);
  try {
    localStorage.setItem(`bv_boggle_lexicon_${session.username}`, JSON.stringify([...lex]));
  } catch { /* ignore */ }
  return true;
}

function renderPB() {
  const pb = getPB();
  const lexCount = getLexicon().size;
  if (pbScoreEl) pbScoreEl.textContent = `Best: ${pb.bestScore} pts`;
  if (pbLongestEl) pbLongestEl.textContent = `Longest: ${pb.longestWord || '—'}`;
  if (pbLexiconEl) pbLexiconEl.textContent = `📖 Wordbook: ${lexCount}`;
}

function isHost() {
  if (!mp || !mp.room?.clientId) return true;
  const myId = mp.room.clientId;
  for (const r of mp.remotes.values()) {
    if (r.clientId && r.clientId < myId) return false;
  }
  return true;
}

function setFeedback(msg, kind = 'info') {
  if (!feedbackEl) return;
  feedbackEl.textContent = msg;
  feedbackEl.style.color = kind === 'ok' ? '#4ade80' : kind === 'err' ? '#f87171' : '#cbd5e1';
}

function addFeed(msg) {
  if (!feedEl) return;
  const li = document.createElement('div');
  li.className = 'mp-feed-item';
  li.textContent = msg;
  feedEl.prepend(li);
  while (feedEl.children.length > 14) feedEl.lastChild.remove();
}

function triggerAnim(el, cls, delayMs = 0) {
  if (!el) return;
  el.style.setProperty('--tile-delay', `${delayMs}ms`);
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

gridEl?.addEventListener('animationend', (e) => {
  const tile = e.target.closest?.('.boggle-tile');
  if (!tile) return;
  tile.classList.remove('tile-pop', 'tile-valid', 'tile-dup', 'tile-shake');
  tile.style.removeProperty('--tile-delay');
});

function getRankLabel(score, maxScore) {
  if (maxScore <= 0) return 'Word Scout';
  const pct = score / maxScore;
  if (pct >= 0.65) return '👑 Boggle Genius';
  if (pct >= 0.40) return '🌟 Word Master';
  if (pct >= 0.20) return '✨ Wordsmith';
  if (score > 0) return '🔎 Word Finder';
  return 'Word Scout';
}

function renderBoardProgress() {
  const total = boardSolutions.size;
  const longFound = myWords.filter((w) => w.length >= 4).length;
  if (boardFoundCountEl) {
    boardFoundCountEl.textContent = `Words: ${myWords.length} / ${total} • 4+: ${longFound}`;
  }
  if (boardRankEl) {
    boardRankEl.textContent = getRankLabel(myScore, boardMaxScore);
  }
  if (yourWordsBadgeEl) {
    const c3 = myWords.filter((w) => w.length === 3).length;
    const c4 = myWords.filter((w) => w.length === 4).length;
    const c5 = myWords.filter((w) => w.length >= 5).length;
    yourWordsBadgeEl.textContent = myWords.length ? `${myWords.length} (${c3}·${c4}·${c5}+)` : '0';
  }
}

function renderStreak(bumped = false) {
  if (!streakBadgeEl) return;
  const now = Date.now();
  if (streakCount < 2 || now > streakExpiresAt) {
    if (now > streakExpiresAt) streakCount = 0;
    streakBadgeEl.hidden = true;
    streakBadgeEl.classList.remove('tier-hot', 'tier-blazing');
    return;
  }
  streakBadgeEl.hidden = false;
  if (streakLabelEl) streakLabelEl.textContent = `🔥 x${streakCount}`;
  streakBadgeEl.classList.toggle('tier-hot', streakCount >= 3 && streakCount < 5);
  streakBadgeEl.classList.toggle('tier-blazing', streakCount >= 5);
  if (streakBarFillEl) {
    const pct = Math.max(0, Math.min(1, (streakExpiresAt - now) / STREAK_WINDOW_MS));
    streakBarFillEl.style.transform = `scaleX(${pct.toFixed(3)})`;
  }
  if (bumped) triggerAnim(streakBadgeEl, 'bump');
}

function spawnScorePopup(pathIndices, text, subText = '', isLong = false) {
  if (!fxLayerEl || !gridWrapEl || !gridEl) return;
  const wrapRect = gridWrapEl.getBoundingClientRect();
  let x = wrapRect.width * 0.5 || 150;
  let y = wrapRect.height * 0.35 || 100;

  const anchorIdx = pathIndices.length ? pathIndices[pathIndices.length - 1] : -1;
  const tile = anchorIdx !== -1 ? gridEl.querySelector(`.boggle-tile[data-idx="${anchorIdx}"]`) : null;
  if (tile && wrapRect.width) {
    const r = tile.getBoundingClientRect();
    x = r.left - wrapRect.left + r.width * 0.5;
    y = r.top - wrapRect.top + r.height * 0.3;
  }

  const pop = document.createElement('div');
  pop.className = 'boggle-float-popup' + (isLong ? ' tier-long' : '');
  pop.style.left = `${x.toFixed(1)}px`;
  pop.style.top = `${y.toFixed(1)}px`;
  pop.innerHTML = `${escapeHtml(text)}${subText ? `<small>${escapeHtml(subText)}</small>` : ''}`;
  fxLayerEl.appendChild(pop);
  pop.addEventListener('animationend', () => pop.remove(), { once: true });
  setTimeout(() => pop.remove(), 950);
}

function updatePathSVG() {
  if (!pathSvgEl || !gridWrapEl || !gridEl) return;
  if (selectedPath.length === 0) {
    pathSvgEl.innerHTML = '';
    return;
  }
  const wrapRect = gridWrapEl.getBoundingClientRect?.();
  if (!wrapRect || !wrapRect.width || !wrapRect.height) return;

  const pts = [];
  for (const idx of selectedPath) {
    const tile = gridEl.querySelector(`.boggle-tile[data-idx="${idx}"]`);
    if (!tile || !tile.getBoundingClientRect) continue;
    const r = tile.getBoundingClientRect();
    pts.push({
      x: r.left - wrapRect.left + r.width * 0.5,
      y: r.top - wrapRect.top + r.height * 0.5,
    });
  }
  if (!pts.length) {
    pathSvgEl.innerHTML = '';
    return;
  }

  const wordLen = selectedPath.map((i) => board[i]).join('').length;
  const tierCls = wordLen >= 5 ? 'tier-long' : wordLen >= 3 ? 'tier-ready' : '';
  const pathPts = [...pts];
  if (isDragging && dragMoved && dragPointerPos) {
    pathPts.push(dragPointerPos);
  }
  const d = pathPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];

  pathSvgEl.setAttribute('viewBox', `0 0 ${wrapRect.width.toFixed(1)} ${wrapRect.height.toFixed(1)}`);
  pathSvgEl.innerHTML =
    `<path class="boggle-path-line ${tierCls}" d="${d}" />` +
    `<circle class="boggle-path-node" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="6" />`;
}

function renderGrid(animateRoll = false) {
  if (!gridEl) return;
  gridEl.innerHTML = '';
  const lastSel = selectedPath.length ? selectedPath[selectedPath.length - 1] : -1;
  for (let disp = 0; disp < 16; disp++) {
    const idx = displayToBoardIdx(disp);
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.setAttribute('role', 'gridcell');
    const letter = board[idx] || '?';
    tile.setAttribute('aria-label', `Letter ${letter}`);
    const isSel = selectedPath.includes(idx);
    tile.className = 'boggle-tile' + (isSel ? ' selected' : '') + (idx === bonusTileIdx ? ' bonus-2x' : '') + (animateRoll ? ' dice-roll' : '');
    if (animateRoll) {
      tile.style.setProperty('--roll-delay', `${disp * 18}ms`);
      tile.style.setProperty('--roll-rot', `${((disp % 5) - 2) * 3}deg`);
    }
    if (lastSel === idx) {
      tile.classList.add('last');
    } else if (lastSel !== -1 && !isSel && isAdjacent(lastSel, idx)) {
      tile.classList.add('boggle-next-valid');
    }
    tile.dataset.idx = String(idx);
    tile.textContent = letter;

    tile.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!roundActive) return;
      sfx.unlock();
      try { tile.releasePointerCapture?.(e.pointerId); } catch {}
      isDragging = true;
      dragMoved = false;
      dragPointerId = e.pointerId ?? null;
      dragStartX = e.clientX ?? 0;
      dragStartY = e.clientY ?? 0;
      dragDownIdx = idx;
      dragPointerPos = null;
      lastDragActionAt = Date.now();

      const last = selectedPath.length ? selectedPath[selectedPath.length - 1] : -1;
      dragDownWasLast = selectedPath.length > 0 && idx === last;
      if (dragDownWasLast) {
        // Defer deselection until pointerup if user didn't drag, so dragging from `last` works seamlessly
        return;
      }
      if (selectedPath.length > 0 && idx !== selectedPath[selectedPath.length - 2] && !isAdjacent(last, idx)) {
        // Pressing on a non-adjacent tile starts a fresh word cleanly
        selectedPath = [];
      }
      toggleOrSelectTile(idx, false);
    });

    gridEl.appendChild(tile);
  }
}

function handleDragPoint(clientX, clientY) {
  if (gridWrapEl?.getBoundingClientRect) {
    const wr = gridWrapEl.getBoundingClientRect();
    if (wr.width > 0 && wr.height > 0) {
      dragPointerPos = {
        x: Math.max(0, Math.min(wr.width, clientX - wr.left)),
        y: Math.max(0, Math.min(wr.height, clientY - wr.top)),
      };
    }
  }

  let tile = null;
  const el = document.elementFromPoint(clientX, clientY);
  const directTile = el?.closest?.('.boggle-tile');
  if (directTile && gridEl.contains(directTile)) {
    tile = directTile;
  } else if (gridEl?.querySelectorAll) {
    // Bridge the 10px gap by finding the closest tile center within hit radius
    let bestDist = Infinity;
    for (const candidate of gridEl.querySelectorAll('.boggle-tile')) {
      const r = candidate.getBoundingClientRect?.();
      if (!r || r.width <= 0) continue;
      const d = Math.hypot(clientX - (r.left + r.width * 0.5), clientY - (r.top + r.height * 0.5));
      if (d < bestDist) {
        bestDist = d;
        tile = candidate;
      }
    }
  }
  if (!tile) {
    updatePathSVG();
    return;
  }

  const idx = Number(tile.dataset.idx);
  if (!Number.isInteger(idx)) return;

  if (tile.getBoundingClientRect) {
    const r = tile.getBoundingClientRect();
    if (r.width > 0) {
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      const last = selectedPath.length ? selectedPath[selectedPath.length - 1] : -1;
      const isDiag = last !== -1 &&
        Math.abs(Math.floor(last / 4) - Math.floor(idx / 4)) === 1 &&
        Math.abs((last % 4) - (idx % 4)) === 1;
      const maxRadius = r.width * (isDiag ? 0.41 : 0.49);
      if (Math.hypot(clientX - cx, clientY - cy) > maxRadius) {
        updatePathSVG();
        return;
      }
    }
  }

  const now = Date.now();
  // Allow backtracking during drag (with brief cooldown to prevent edge oscillation)
  if (selectedPath.length >= 2 && idx === selectedPath[selectedPath.length - 2]) {
    if (now - lastDragActionAt > 75) {
      selectedPath.pop();
      lastDragActionAt = now;
      dragMoved = true;
      sfx.tileUndo(selectedPath.length);
      updateWordDisplay();
    } else {
      updatePathSVG();
    }
    return;
  }
  if (toggleOrSelectTile(idx, true)) {
    dragMoved = true;
    lastDragActionAt = now;
  } else {
    updatePathSVG();
  }
}

if (gridEl) {
  gridEl.addEventListener('touchstart', (e) => {
    if (e.target?.closest?.('.boggle-tile')) e.preventDefault();
  }, { passive: false });
  gridEl.addEventListener('touchmove', (e) => {
    if (isDragging && roundActive) e.preventDefault();
  }, { passive: false });
}

window.addEventListener('pointermove', (e) => {
  if (!isDragging || !roundActive) return;
  if (dragPointerId !== null && e.pointerId !== undefined && e.pointerId !== dragPointerId) return;
  const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
  const list = events && events.length ? events : [e];
  for (const pt of list) {
    const cx = pt.clientX ?? 0;
    const cy = pt.clientY ?? 0;
    if (!dragMoved) {
      if (Math.hypot(cx - dragStartX, cy - dragStartY) < 8) continue;
      dragMoved = true;
      dragDownWasLast = false;
    }
    handleDragPoint(cx, cy);
  }
});

function finishPointerDrag(e) {
  if (!isDragging) return;
  if (dragPointerId !== null && e?.pointerId !== undefined && e.pointerId !== dragPointerId) return;
  const shouldSubmit = dragMoved;
  const shouldPopLast = !dragMoved && dragDownWasLast && selectedPath.length > 0 && selectedPath[selectedPath.length - 1] === dragDownIdx;
  isDragging = false;
  dragMoved = false;
  dragPointerId = null;
  dragDownIdx = -1;
  dragDownWasLast = false;
  dragPointerPos = null;
  if (shouldPopLast && roundActive) {
    selectedPath.pop();
    sfx.tileUndo(selectedPath.length);
    updateWordDisplay();
    return;
  }
  updatePathSVG();
  const wordLen = selectedPath.map((i) => board[i]).join('').length;
  if (shouldSubmit && roundActive && wordLen >= 3) submitWord();
}

window.addEventListener('pointerup', finishPointerDrag);
window.addEventListener('pointercancel', finishPointerDrag);
window.addEventListener('resize', updatePathSVG);

function toggleOrSelectTile(idx, dragOnly) {
  if (selectedPath.length === 0) {
    selectedPath.push(idx);
    sfx.tileSelect(0);
    const tileEl = gridEl?.querySelector(`.boggle-tile[data-idx="${idx}"]`);
    triggerAnim(tileEl, 'tile-pop');
    updateWordDisplay();
    return true;
  }
  const last = selectedPath[selectedPath.length - 1];
  if (!dragOnly && idx === last) {
    selectedPath.pop();
    sfx.tileUndo(selectedPath.length);
    updateWordDisplay();
    return false;
  }
  if (!dragOnly && selectedPath.length >= 2 && idx === selectedPath[selectedPath.length - 2]) {
    selectedPath.pop();
    sfx.tileUndo(selectedPath.length);
    updateWordDisplay();
    return false;
  }
  if (selectedPath.includes(idx)) return false;
  if (isAdjacent(last, idx)) {
    selectedPath.push(idx);
    sfx.tileSelect(selectedPath.length - 1);
    const tileEl = gridEl?.querySelector(`.boggle-tile[data-idx="${idx}"]`);
    triggerAnim(tileEl, 'tile-pop');
    updateWordDisplay();
    return true;
  }
  return false;
}

function updateWordDisplay() {
  const word = selectedPath.map((i) => board[i]).join('');
  if (curWordEl) {
    curWordEl.textContent = word || 'TAP OR DRAG';
    curWordEl.classList.toggle('ready', word.length >= 3);
  }
  if (word.length >= 3 && roundActive) {
    const potBase = scoreWord(word);
    const potBonus = bonusTileIdx !== -1 && word.length >= 4 && selectedPath.includes(bonusTileIdx);
    const potPts = potBonus ? potBase * 2 : potBase;
    setFeedback(`+${potPts} ${potPts === 1 ? 'pt' : 'pts'}${potBonus ? ' (✨ 2× Tile!)' : ''} — keep going or Submit!`, 'info');
  }
  if (!gridEl) return;
  const lastIdx = selectedPath.length ? selectedPath[selectedPath.length - 1] : -1;
  gridEl.querySelectorAll('.boggle-tile').forEach((tile) => {
    const idx = Number(tile.dataset.idx);
    const isSel = selectedPath.includes(idx);
    tile.classList.toggle('selected', isSel);
    tile.classList.toggle('last', idx === lastIdx);
    tile.classList.toggle('boggle-next-valid', lastIdx !== -1 && !isSel && isAdjacent(lastIdx, idx));
    tile.classList.remove('hint-start');
  });
  updatePathSVG();
}

function renderScoreboard() {
  if (!scoreboardEl) return;
  const rows = [
    { name: `${session.displayName || session.username} (You)`, score: myScore, me: true },
  ];
  if (mp && mp.remotes.size > 0) {
    for (const r of mp.remotes.values()) {
      const st = remoteScores.get(r.clientId);
      rows.push({
        name: r.displayName || r.username || 'Player',
        score: st ? st.score : 0,
        me: false,
      });
    }
  } else {
    rows.push({ name: '🤖 LexiBot (AI)', score: botScore, me: false });
  }
  rows.sort((a, b) => b.score - a.score);
  scoreboardEl.innerHTML = rows.map((r, i) => `
    <div class="mp-score-row${r.me ? ' me' : ''}">
      <span>#${i + 1} ${escapeHtml(r.name)}</span>
      <strong>${Number(r.score) || 0} pts</strong>
    </div>
  `).join('');
}

function renderHUD() {
  if (scoreEl) scoreEl.textContent = String(myScore);
  if (coinsEl) coinsEl.textContent = getCoins(session.username).toLocaleString();
  if (roundEl) roundEl.textContent = `Round ${roundId}`;
  renderScoreboard();
  renderBoardProgress();
  renderPB();
}

function submitWord() {
  if (!roundActive) return;
  const submittedPath = [...selectedPath];
  const word = submittedPath.map((i) => board[i]).join('').toUpperCase();
  selectedPath = [];
  updateWordDisplay();

  const animatePathTiles = (cls, staggerMs = 0) => {
    submittedPath.forEach((idx, i) => {
      const t = gridEl?.querySelector(`.boggle-tile[data-idx="${idx}"]`);
      triggerAnim(t, cls, i * staggerMs);
    });
  };

  if (word.length < 3) {
    sfx.wordInvalid();
    hapticPattern('hit');
    animatePathTiles('tile-shake');
    triggerAnim(curWordEl, 'preview-shake');
    setFeedback('Words must be at least 3 letters!', 'err');
    return;
  }
  if (myWords.includes(word)) {
    sfx.wordDuplicate();
    hapticPattern('tap');
    animatePathTiles('tile-dup');
    setFeedback(`Already found ${word}!`, 'err');
    return;
  }
  if (!DICT.has(word)) {
    sfx.wordInvalid();
    hapticPattern('hit');
    animatePathTiles('tile-shake');
    triggerAnim(curWordEl, 'preview-shake');
    streakCount = 0;
    streakExpiresAt = 0;
    renderStreak();
    setFeedback(`${word} is not in the dictionary.`, 'err');
    return;
  }

  const now = Date.now();
  streakCount = (streakCount > 0 && now <= streakExpiresAt) ? streakCount + 1 : 1;
  streakExpiresAt = now + STREAK_WINDOW_MS;

  const basePts = scoreWord(word);
  const usedBonus = bonusTileIdx !== -1 && word.length >= 4 && submittedPath.includes(bonusTileIdx);
  const pts = usedBonus ? basePts * 2 : basePts;
  const streakBonusDb = streakCount >= 2 ? Math.min(6, streakCount - 1) : 0;
  const coinGain = pts * 2 + streakBonusDb;
  myScore += pts;
  myWords.unshift(word);
  sessionCoins += coinGain;
  addCoins(session.username, coinGain);
  updateChallengeProgress(session.username, 'coins', coinGain);

  // Time bonus for 5+ letter words in timed modes
  let timeBonusText = '';
  if (MODES[currentMode]?.seconds > 0 && word.length >= 5 && roundEndsAt > now) {
    const bonusMs = word.length >= 6 ? 4000 : 3000;
    roundEndsAt += bonusMs;
    timeBonusText = ` +${bonusMs / 1000}s`;
  }

  if (word.length >= 5) {
    sfx.wordLong(word.length, streakCount);
  } else {
    sfx.wordValid(word.length, streakCount);
  }
  if (streakCount >= 3 && (streakCount === 3 || streakCount % 2 === 1)) {
    sfx.comboUp(streakCount);
  }
  hapticPattern(streakCount >= 3 || pts >= 5 ? 'combo' : 'collect');

  const isNewWord = recordLexiconWord(word);
  animatePathTiles('tile-valid', 35);
  const sub = [
    isNewWord ? '📖 NEW!' : '',
    usedBonus ? '✨ 2× Tile' : '',
    streakCount >= 2 ? `🔥 x${streakCount}` : '',
    `+${coinGain} DB`,
    timeBonusText.trim(),
  ].filter(Boolean).join(' • ');
  spawnScorePopup(submittedPath, `+${pts} ${pts === 1 ? 'pt' : 'pts'}`, sub, usedBonus || word.length >= 5 || streakCount >= 4);

  if (pts >= 5 || streakCount >= 4) flashEdgeVignette('combo', 0.45);
  if (word.length >= 6) burstConfetti(curWordEl, { count: 14, spread: 90 });
  renderStreak(true);

  const milestone = [5, 10, 15, 20, 30].includes(myWords.length);
  if (word.length >= 7) {
    setFeedback(`🌟 MASTERPIECE! ${word} (+${pts} pts, +${coinGain} DB${timeBonusText})`, 'ok');
  } else if (milestone) {
    setFeedback(`🔥 ${myWords.length} WORDS FOUND! +${pts} pts (${word})`, 'ok');
    burstConfetti(scoreEl, { count: 16, spread: 100 });
  } else {
    setFeedback(`+${pts} ${pts === 1 ? 'pt' : 'pts'}! ${word} (+${coinGain} DB${timeBonusText})`, 'ok');
  }

  if (foundListEl) {
    const chip = document.createElement('span');
    chip.className = 'found-word-chip' + (word.length >= 5 ? ' long' : '');
    chip.textContent = `${word} +${pts}`;
    foundListEl.prepend(chip);
  }

  mp?.sendEvent?.('boggle_word', {
    roundId,
    word,
    pts,
    score: myScore,
    displayName: session.displayName || session.username,
  });
  addFeed(`You found ${word} (+${pts} ${pts === 1 ? 'pt' : 'pts'})`);
  renderHUD();
}

function updateTimerDisplay() {
  if (!timerEl) return;
  const secs = MODES[currentMode]?.seconds || 0;
  if (secs <= 0) {
    timerEl.textContent = '🧘 Zen';
    timerEl.classList.remove('urgent', 'urgent-critical');
    boardCardEl?.classList.remove('urgent');
    return;
  }
  const rem = Math.max(0, Math.ceil((roundEndsAt - Date.now()) / 1000));
  const m = Math.floor(rem / 60);
  const s = String(rem % 60).padStart(2, '0');
  timerEl.textContent = `⏱️ ${m}:${s}`;
}

function startRound(newBoard, newRoundId, endsAt, broadcast = false) {
  board = newBoard || rollBoard(currentMode);
  boardSolutions = solveBoard(board);
  boardMaxScore = 0;
  const tileFreq = new Array(16).fill(0);
  for (const [w, path] of boardSolutions.entries()) {
    boardMaxScore += scoreWord(w);
    if (w.length >= 4) {
      for (const idx of path) tileFreq[idx]++;
    }
  }
  // Pick a deterministic golden 2x tile that participates in 4+ letter words
  let bestTile = 5;
  let bestFreq = -1;
  for (let i = 0; i < 16; i++) {
    if (tileFreq[i] > bestFreq) {
      bestFreq = tileFreq[i];
      bestTile = i;
    }
  }
  bonusTileIdx = bestFreq > 0 ? bestTile : -1;

  roundId = newRoundId || (roundId + 1);
  const modeSecs = MODES[currentMode]?.seconds || 0;
  roundEndsAt = endsAt || (modeSecs > 0 ? Date.now() + modeSecs * 1000 : 0);
  if (broadcast || !isHost()) lastBroadcastRoundId = roundId;
  roundActive = true;
  selectedPath = [];
  myScore = 0;
  myWords = [];
  sessionCoins = 0;
  botScore = 0;
  botWords = [];
  botQueue = findBotWords(boardSolutions);
  nextBotTime = Date.now() + 5500;
  remoteScores.clear();
  streakCount = 0;
  streakExpiresAt = 0;
  hintsRemaining = 3;
  activeHintWord = null;
  lastTickSec = -1;

  timerEl?.classList.remove('urgent', 'urgent-critical');
  boardCardEl?.classList.remove('urgent');
  if (foundListEl) foundListEl.innerHTML = '';
  if (feedEl) feedEl.innerHTML = '';
  if (modalEl) modalEl.hidden = true;

  const hintBtn = $('btn-hint');
  if (hintBtn) {
    hintBtn.disabled = false;
    hintBtn.textContent = `💡 Hint (${hintsRemaining})`;
  }
  const longCount = [...boardSolutions.keys()].filter((w) => w.length >= 4).length;
  setFeedback(`Board ready: ${boardSolutions.size} words (${longCount} with 4+ letters)!`, 'info');
  renderGrid(true);
  updateWordDisplay();
  updateTimerDisplay();
  renderStreak();
  renderHUD();

  if (broadcast && mp) {
    mp.sendEvent('boggle_round', { board, roundId, endsAt: roundEndsAt, mode: currentMode });
  }
}

function renderModalReview() {
  if (!modalBoardPreviewEl || !missedWordsListEl) return;
  modalBoardPreviewEl.innerHTML = '';
  for (let disp = 0; disp < 16; disp++) {
    const idx = displayToBoardIdx(disp);
    const cell = document.createElement('div');
    cell.className = 'modal-mini-tile';
    cell.dataset.idx = String(idx);
    cell.textContent = board[idx] || '?';
    modalBoardPreviewEl.appendChild(cell);
  }

  const missed = [...boardSolutions.keys()]
    .filter((w) => !myWords.includes(w))
    .sort((a, b) => b.length - a.length || a.localeCompare(b))
    .slice(0, 24);

  missedWordsListEl.innerHTML = '';
  if (!missed.length) {
    if (missedDefineEl) missedDefineEl.hidden = true;
    missedWordsListEl.innerHTML = '<span style="color:#4ade80;font-size:0.84rem;">You found every word on the board!</span>';
    return;
  }

  const updateDefineLink = (w) => {
    if (!missedDefineEl) return;
    missedDefineEl.href = `https://www.merriam-webster.com/dictionary/${encodeURIComponent(w.toLowerCase())}`;
    missedDefineEl.textContent = `📖 Look up "${w}" →`;
    missedDefineEl.hidden = false;
  };

  const highlightPath = (path) => {
    modalBoardPreviewEl.querySelectorAll('.modal-mini-tile').forEach((cell) => {
      const idx = Number(cell.dataset.idx);
      cell.classList.toggle('hl', path.includes(idx));
      cell.classList.toggle('hl-start', path[0] === idx);
    });
  };

  missed.forEach((w, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'missed-word-btn' + (w.length >= 5 ? ' long' : '') + (i === 0 ? ' active' : '');
    btn.textContent = `${w} (${scoreWord(w)})`;
    btn.onclick = () => {
      missedWordsListEl.querySelectorAll('.missed-word-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const p = boardSolutions.get(w) || [];
      highlightPath(p);
      updateDefineLink(w);
      sfx.tileSelect(Math.min(6, w.length - 3));
    };
    missedWordsListEl.appendChild(btn);
  });
  highlightPath(boardSolutions.get(missed[0]) || []);
  updateDefineLink(missed[0]);
}

function endRound() {
  if (!roundActive) return;
  roundActive = false;
  timerEl?.classList.remove('urgent', 'urgent-critical');
  boardCardEl?.classList.remove('urgent');

  const hasMp = mp && mp.remotes.size > 0;
  const beatBot = hasMp ? myScore > 0 : (myScore > 0 && myScore >= botScore);
  if (beatBot) {
    sfx.win();
    hapticPattern('win');
    flashEdgeVignette('win', 0.8);
    burstConfetti(scoreEl);
  } else {
    sfx.wordInvalid();
  }

  const pb = getPB();
  const longestThisRound = myWords.reduce((best, w) => (w.length > best.length ? w : best), '');
  const isNewBest = myScore > 0 && myScore > pb.bestScore;
  if (myScore > pb.bestScore) pb.bestScore = myScore;
  if (longestThisRound.length > pb.longestWord.length) pb.longestWord = longestThisRound;
  if (myWords.length > pb.bestWords) pb.bestWords = myWords.length;
  savePB(pb);

  const bonusDb = myScore > 0 ? Math.max(10, Math.round(myScore * 1.5)) : 5;
  const xpGain = Math.min(60, 10 + myScore * 2);
  addCoins(session.username, bonusDb);
  updateChallengeProgress(session.username, 'coins', bonusDb);
  const xpRes = awardXp(session.username, xpGain);
  if (xpRes?.leveledUp) sfx.levelUp();
  checkAutoBadges(session.username, { firstWin: beatBot });
  submitLeaderboardScore('boggle', myScore, null, session);

  if (modalTrophyEl) modalTrophyEl.textContent = isNewBest ? '🌟' : beatBot ? '🏆' : '🔤';
  if (modalTitleEl) {
    modalTitleEl.textContent = isNewBest
      ? '🌟 New Personal Best!'
      : beatBot ? '🏆 Round Complete — You Win!' : '⏱️ Round Complete!';
  }
  if (modalSummaryEl) {
    const oppText = hasMp
      ? `Score: ${myScore} pts`
      : `You: ${myScore} pts vs LexiBot: ${botScore} pts`;
    const rank = getRankLabel(myScore, boardMaxScore);
    const pct = boardMaxScore > 0 ? Math.min(100, Math.round((myScore / boardMaxScore) * 100)) : 0;
    const bestFound = longestThisRound ? ` • Best: ${longestThisRound}` : '';
    modalSummaryEl.textContent = `${oppText} • ${rank} (${pct}%) • ${myWords.length}/${boardSolutions.size} words${bestFound} • +${bonusDb + sessionCoins} DB & +${xpGain} XP`;
    if (masteryBarFillEl) masteryBarFillEl.style.width = `${pct}%`;
  }
  renderModalReview();
  if (modalEl) modalEl.hidden = false;
  renderHUD();
}

const muteBtn = $('btn-mute');
function syncMuteBtn() {
  if (!muteBtn) return;
  muteBtn.textContent = sfx.muted ? '🔇' : '🔊';
  muteBtn.title = sfx.muted ? 'Unmute Sound' : 'Mute Sound';
}
syncMuteBtn();
if (muteBtn) {
  muteBtn.onclick = () => {
    sfx.unlock();
    const muted = sfx.toggleMute();
    syncMuteBtn();
    setFeedback(muted ? '🔇 Audio Muted' : '🔊 Audio Unmuted', 'info');
  };
}

// Mode selector
const modesEl = $('boggle-modes');
if (modesEl) {
  modesEl.querySelectorAll('.mode-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.unlock();
      const mode = btn.dataset.mode;
      if (!MODES[mode] || mode === currentMode) return;
      currentMode = mode;
      modesEl.querySelectorAll('.mode-pill').forEach((b) => b.classList.toggle('active', b === btn));
      sfx.tileSelect(2);
      startRound(rollBoard(currentMode), roundId + 1, null, isHost());
      btn.blur?.();
    });
  });
}

// Wire buttons & keyboard
if ($('btn-submit-word')) {
  $('btn-submit-word').onclick = (e) => { sfx.unlock(); submitWord(); e.currentTarget.blur?.(); };
}
if (curWordEl) {
  curWordEl.onclick = () => {
    sfx.unlock();
    if (roundActive && selectedPath.map((i) => board[i]).join('').length >= 3) submitWord();
  };
}
if ($('btn-clear-word')) {
  $('btn-clear-word').onclick = (e) => {
    sfx.unlock();
    selectedPath = [];
    sfx.tileUndo(0);
    updateWordDisplay();
    e.currentTarget.blur?.();
  };
}
if ($('btn-shuffle-view')) {
  $('btn-shuffle-view').onclick = (e) => {
    sfx.unlock();
    rotation = (rotation + 1) % 4;
    sfx.tileSelect(1);
    renderGrid();
    updateWordDisplay();
    e.currentTarget.blur?.();
  };
}
if ($('btn-reroll')) {
  $('btn-reroll').onclick = (e) => {
    sfx.unlock();
    sfx.diceRoll?.();
    if (currentMode === 'daily') {
      currentMode = 'blitz';
      modesEl?.querySelectorAll('.mode-pill').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'blitz'));
    }
    startRound(rollBoard(currentMode), roundId + 1, null, isHost());
    e.currentTarget.blur?.();
  };
}

let lastTickSec = -1;
if ($('btn-hint')) {
  $('btn-hint').onclick = (e) => {
    sfx.unlock();
    e.currentTarget.blur?.();
    if (!roundActive || hintsRemaining <= 0) return;

    // Pick an unfound 5-7 letter word first, then 4+, then 3+
    const candidates = [...boardSolutions.keys()].filter((w) => !myWords.includes(w));
    const longCands = candidates.filter((w) => w.length >= 5);
    const midCands = candidates.filter((w) => w.length === 4);
    const pool = longCands.length ? longCands : midCands.length ? midCands : candidates;

    if (!pool.length) {
      sfx.wordInvalid();
      setFeedback('You found all words on this board!', 'ok');
      return;
    }

    const hintWord = activeHintWord && !myWords.includes(activeHintWord)
      ? activeHintWord
      : pool[Math.floor(Math.random() * pool.length)];
    const hintPath = boardSolutions.get(hintWord);
    if (!hintPath) return;

    hintsRemaining--;
    const hintBtn = $('btn-hint');
    if (hintBtn) {
      hintBtn.disabled = hintsRemaining <= 0;
      hintBtn.textContent = hintsRemaining > 0 ? `💡 Hint (${hintsRemaining})` : '💡 Used';
    }

    if (activeHintWord === hintWord) {
      // Second tap on same hint reveals full path
      selectedPath = [...hintPath];
      activeHintWord = null;
      sfx.tileSelect(3);
      updateWordDisplay();
      setFeedback(`💡 Full hint: ${hintWord}!`, 'ok');
    } else {
      // First tap highlights starting tile + gives length clue
      activeHintWord = hintWord;
      selectedPath = [hintPath[0]];
      updateWordDisplay();
      const startTile = gridEl?.querySelector(`.boggle-tile[data-idx="${hintPath[0]}"]`);
      startTile?.classList.add('hint-start');
      sfx.tileSelect(2);
      setFeedback(`💡 Clue: ${hintWord.length}-letter word starting with ${board[hintPath[0]]}`, 'ok');
    }
    haptic(10);
  };
}

if ($('btn-new-round')) {
  $('btn-new-round').onclick = () => {
    sfx.unlock();
    sfx.tileSelect(2);
    startRound(rollBoard(currentMode), roundId + 1, null, isHost());
  };
}

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  sfx.unlock();

  if (!roundActive) {
    if (e.key === 'Enter' && modalEl && !modalEl.hidden) {
      e.preventDefault();
      startRound(rollBoard(currentMode), roundId + 1, null, isHost());
    }
    return;
  }
  if (e.key === ' ' && e.target?.tagName !== 'BUTTON') {
    e.preventDefault();
    rotation = (rotation + 1) % 4;
    sfx.tileSelect(1);
    renderGrid();
    updateWordDisplay();
    return;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    submitWord();
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    if (selectedPath.length) {
      selectedPath.pop();
      sfx.tileUndo(selectedPath.length);
      updateWordDisplay();
    }
  } else if (e.key === 'Escape') {
    e.preventDefault();
    selectedPath = [];
    sfx.tileUndo(0);
    updateWordDisplay();
  } else if (/^[a-zA-Z]$/.test(e.key)) {
    const ch = e.key.toUpperCase();
    const token = ch === 'Q' ? 'QU' : ch;
    const lastIdx = selectedPath.length ? selectedPath[selectedPath.length - 1] : -1;
    // Handle 'U' right after 'QU' tile naturally
    if (lastIdx !== -1 && ch === 'U' && board[lastIdx] === 'QU') {
      const hasAdjU = NEIGHBORS[lastIdx].some((n) => !selectedPath.includes(n) && board[n] === 'U');
      if (!hasAdjU) return;
    }
    const curWord = selectedPath.map((i) => board[i]).join('') + token;
    const path = findWordPath(curWord, board, selectedPath);
    if (path) {
      selectedPath = path;
      sfx.tileSelect(selectedPath.length - 1);
      updateWordDisplay();
    }
  }
});

// Multiplayer Room
mp = createMultiplayer({
  roomId: 'boggle-arena',
  scene: null,
  session,
  onConnected() {
    if (isHost() && lastBroadcastRoundId !== roundId) {
      lastBroadcastRoundId = roundId;
      mp.sendEvent('boggle_round', { board, roundId, endsAt: roundEndsAt, mode: currentMode });
    }
  },
  onPlayersChange() {
    renderScoreboard();
  },
  onEvent(payload) {
    if (payload.type === 'boggle_round' && Array.isArray(payload.data?.board)) {
      const incomingRound = Number(payload.data.roundId) || roundId + 1;
      // Only sync if incoming round is newer, or we haven't scored on round 1 yet
      if (incomingRound > roundId || (incomingRound === roundId && myWords.length === 0 && payload.clientId !== mp?.room?.clientId)) {
        if (payload.data.mode && MODES[payload.data.mode]) {
          currentMode = payload.data.mode;
          modesEl?.querySelectorAll('.mode-pill').forEach((b) => b.classList.toggle('active', b.dataset.mode === currentMode));
        }
        startRound(payload.data.board, incomingRound, payload.data.endsAt, false);
      }
    } else if (payload.type === 'boggle_word' && payload.data) {
      if (payload.data.roundId && payload.data.roundId !== roundId) return;
      const { word, pts, score, displayName } = payload.data;
      remoteScores.set(payload.clientId, { name: displayName || payload.username || 'Player', score: score || 0 });
      addFeed(`🔥 ${displayName || 'Player'} found ${word} (+${pts} ${pts === 1 ? 'pt' : 'pts'})`);
      renderScoreboard();
    }
  },
});

// Start initial round & loop
startRound(rollBoard(currentMode), 1, null, false);

setInterval(() => {
  if (!roundActive) return;
  const now = Date.now();
  renderStreak();

  const modeSecs = MODES[currentMode]?.seconds || 0;
  if (modeSecs > 0) {
    const rem = Math.max(0, Math.ceil((roundEndsAt - now) / 1000));
    updateTimerDisplay();
    const isUrgent = rem > 0 && rem <= 10;
    timerEl?.classList.toggle('urgent', isUrgent);
    timerEl?.classList.toggle('urgent-critical', rem > 0 && rem <= 3);
    boardCardEl?.classList.toggle('urgent', isUrgent);

    if (isUrgent && rem !== lastTickSec) {
      lastTickSec = rem;
      sfx.timerTick(rem);
      if (rem <= 3) flashEdgeVignette('danger', 0.35);
    }

    if (rem <= 0) {
      endRound();
      return;
    }
  }

  // Solo AI LexiBot
  if ((!mp || mp.remotes.size === 0) && botQueue.length && now >= nextBotTime) {
    const w = botQueue.shift();
    if (w && !botWords.includes(w)) {
      const pts = scoreWord(w);
      botWords.push(w);
      botScore += pts;
      addFeed(`🤖 LexiBot found ${w} (+${pts} ${pts === 1 ? 'pt' : 'pts'})`);
      renderScoreboard();
    }
    nextBotTime = now + 6500 + Math.random() * 5000;
  }

  mp?.update?.(0.25, { x: 0, y: 0, z: 0 }, 0, 'idle', 0, myWords.length, myScore);
}, 250);
