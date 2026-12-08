// Five Letters — guess the hidden 5-letter word in 6 tries. Green = right spot, gold = in the word, gray = not in it.
import { game2d, block, rr, text, PAL, shade, pick } from '../vr2d.js?v=1';
// ---- b03 visual FX helpers (local copy per game) ----
const FX = { parts: [], shake: 0, pops: [] };
function fxBg(G, ctx, t, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, G.W * 0.3, G.H);
  g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
  const rg = ctx.createRadialGradient(G.W / 2, G.H * 0.08, 10, G.W / 2, G.H * 0.08, Math.max(G.W, G.H) * 0.7);
  rg.addColorStop(0, 'rgba(255,255,255,.10)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, G.W, G.H);
  for (let i = 0; i < 14; i++) { // drifting voxel cubes
    const s = 8 + (i * 7) % 18, x = ((i * 137.5 + t * (6 + i % 5)) % (G.W + 60)) - 30, y = ((i * 89.3 + t * (4 + i % 3) * (i % 2 ? 1 : -1)) % (G.H + 60) + G.H + 60) % (G.H + 60) - 30;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.3 + i); ctx.globalAlpha = 0.07; ctx.fillStyle = '#fff'; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function fxPlate(ctx, x, y, w, h, c, r = 14) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = shade(c, 0.55); rr(ctx, x, y, w, h, r); ctx.fill(); ctx.restore();
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(c, 1.25)); g.addColorStop(1, c);
  ctx.fillStyle = g; rr(ctx, x, y, w, h - 6, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1.5; rr(ctx, x + 1, y + 1, w - 2, h - 8, r); ctx.stroke();
}
function fxBurst(x, y, color, n = 14, sp = 160) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random()); FX.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, life: 0.5 + Math.random() * 0.5, t: 0, s: 3 + Math.random() * 5, c: color, r: Math.random() * 6 }); }
}
function fxPop(x, y, s, color) { FX.pops.push({ x, y, s, c: color, t: 0 }); }
function fxUpdate(dt) {
  for (const p of FX.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.vx *= 0.98; p.r += dt * 8; }
  FX.parts = FX.parts.filter(p => p.t < p.life);
  for (const p of FX.pops) p.t += dt; FX.pops = FX.pops.filter(p => p.t < 0.6);
  FX.shake = Math.max(0, FX.shake - dt * 3);
}
function fxShakeBegin(ctx) { if (FX.shake > 0) { const m = FX.shake * 8; ctx.save(); ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m); return true; } return false; }
function fxDraw(ctx) {
  for (const p of FX.pops) { const k = p.t / 0.6; ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.c; ctx.lineWidth = 4 * (1 - k) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (0.5 + k), 0, 7); ctx.stroke(); }
  for (const p of FX.parts) { ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.3); ctx.restore(); }
  ctx.globalAlpha = 1;
}
function fxConfetti(G, n = 70) { const C = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffd23f', '#ff7a1a', '#21d4c4', '#ff4f9a', '#b05cff']; for (let i = 0; i < n; i++) FX.parts.push({ x: Math.random() * G.W, y: G.top - Math.random() * 60, vx: (Math.random() - 0.5) * 80, vy: 60 + Math.random() * 120, life: 1.6 + Math.random(), t: 0, s: 5 + Math.random() * 5, c: C[i % C.length], r: Math.random() * 6 }); }
// ---- end FX ----
const WL = {"A": "about above actor acute adapt admit adopt adult after again agent agree ahead alarm album alert alien align alike alive allow alone along alter amber amuse angel anger angle angry ankle apart apple apply arena argue arise armor aroma arrow aside asset audio avoid awake award aware awful bacon badge baker basic basin batch beach beard beast begin being belly bench berry birth black blade blame blank blast blaze blend bless blind block bloom blown board boast bonus boost booth brain brake brand brass brave bread break breed brick bride brief bring brisk broad broke brook broom brown brush buddy build built bunch burst cabin cable camel candy cargo carry catch cause cedar chain chair chalk charm chart chase cheap check cheek cheer chess chest chick chief child chill choir chord chunk civic claim clamp clash class clean clear clerk click cliff climb cling clock close cloth cloud clown coach coast cobra cocoa coral couch count court cover crane crash crate crawl crazy cream crisp crowd crown crude crumb crush curve cycle daily dance dealt debut decay delay depth diary dizzy dodge donor doubt dough draft drain drama drawn dream dress dried drift drill drink drive drown eager eagle early earth easel eaten elbow elder elect empty enemy enjoy enter entry equal error essay event every exact exist extra fable faint fairy faith false fancy feast fence ferry fever fiber field fifth fight final flame flash fleet flesh float flock flood floor flour fluid flute focus foggy force forge forth forty forum found frame fresh fried frost fruit fudge fully funny gauge ghost giant given glass gleam globe glove grace grade grain grand grant grape graph grasp grass grave gravy great greed green greet grief grill grind groan group grove guard guess guest guide habit happy harsh haste haunt heart heavy hedge hello hobby honey honor horse hotel house human humor hurry ideal image index inner input irony issue ivory jelly jewel joint judge juice jumbo kayak knife knock label laser later laugh layer learn lemon level lever light limit linen liver lobby local lodge logic loose lucky lunar lunch magic major maker mango manor maple march marsh match mayor medal melon mercy merit metal meter midst might minor minus mirth model moist money month moose moral motor mount mouse mouth movie muddy music naive nasty nerve never night ninja noble noise north novel nurse ocean offer often olive onion opera orbit order organ other otter ought outer owner paint panda panel panic paper party pasta patch pause peace peach pearl pedal penny perch phase phone photo piano piece pilot pinch pitch pixel pizza place plain plane plant plate plaza plead pluck plumb plume plush point polar porch pound power press price pride prime print prize proof proud prove puppy purse quack queen quest quick quiet quilt quota quote radar radio raise rally ranch range rapid raven reach react ready realm rebel relax reply ridge rifle right rigid rival river roast robin robot rocky rough round route royal rumor rural salad sauce scale scarf scene scent scoop scope score scout scrap screw sense serve seven shade shake shall shape share shark sharp sheep sheet shelf shell shift shine shirt shock shore short shout shrub sight silly since skate skill skirt skull slate sleep slice slide slope small smart smell smile smoke snack snake sneak solar solid solve sound south space spare spark speak speed spend spice spike spill spine spoon sport spray squad stack staff stage stair stake stamp stand stare start state steam steel steep stick still stock stone stool storm story stove straw strip stuck study style sugar sunny super swamp swarm sweep sweet swift swing sword table taste teach teeth thank theme thick thing think third thorn three throw thumb tiger tight timer toast today token topic torch total touch tough tower toxic trace track trade trail train treat trend trial tribe trick truck truly trunk trust truth tulip tutor twist ultra uncle under union unity until upper upset urban usual valid value vapor vault video vigor viral visit vital vivid vocal voice wagon waste watch water whale wheat wheel while whirl white whole width witch woman world worry worth would wound wrist write yacht yearn yield young youth zebra", "E": "abbey abide abort abyss acorn acrid added adieu adobe aegis afoot agile aging aglow aisle alley allot alloy aloft aloud alpha altar amass amiss ample amply angst anime annex anvil apron aptly ardor armed ashen asked askew atlas attic audit augur avail avert axiom azure bagel baggy baked balls balmy bands banjo barge barns baron based basil basis baste baton bawdy bayou beads beams beans bears beats beefy beeps beget beige belch belie bells belts bevel bible bicep biker bikes bills bingo birch birds bison bites bitty bland blare bleak bleat bleed blink bliss bloat blobs blogs blond blood blues bluff blunt blurb blurt blush boats bogus bolts bombs bones boney bongo books boots booty borax bored bossy bough bound bowls boxer boxes brace braid bravo brawl brawn briar bribe brine brink briny broth brunt brute bucks buggy bugle bulbs bulge bulky bulls bully bumps bumpy bunks bunny burly buses bushy butts buyer cache cacti cadet cakes calls camps canal canny canoe caper carat cards cared cares carol carts cases caste cater caves cells chafe champ chant chaos chard chars chats cheat chefs chewy chili chime china chips chirp choke chops chore chose cider cigar cinch cites civil clams clang clank claps clasp claws clays cleat cleft clink clips cloak clove clubs clues clump coats codes coins colas comes comet comic cones cooks cools cords corny costs cough could coupe coven cower crabs crack craft cramp crank crass crave creak creed creek creep crept cress crest crews cribs crick cried cries crimp croak crock crony crook croon crops cross crust cubes cubic cumin cured curly curry cutie cyber daddy dados dairy daisy dandy dared dated dates deals decal decks decoy decry deity delta delve demon denim dense dents desks devil diced dices dicey digit dimes diner dines dingy dirty disco ditch ditto ditty diver dives docks doggy doing dolls dolly domes donut doors dorky dorms dowdy dowel downy dowry dozed dozen drags drank drape drawl draws dread dregs drool droop drops dross drove druid drums dryer ducks duels dukes dumps dunce dunes dusky dusty duvet dwarf dwell eclat edges edict eerie egret eight eject elite elope elude elves email ember emcee emoji enact ended endow ensue envoy epics epoch equip erase erode erupt ethic evade evils evoke exalt exams excel exert exits expel extol exult faced faces facet facts fades fails fakes falls farms fasts fatty fault fauna feeds feels feign feint fends feral ferns fetch fetid fiend fiery fifty files filet fills filly films filmy filth finch finds fines fired fires firms first fishy fists fixed fixes fizzy flags flail flair flake flaky flank flaps flare flask flats fleck flick flier flies fling flint flips flirt flops floss flown flows fluff fluke flung flunk flush foamy folds folks folly fonts foods fools foray forgo forks foxes foyer frail frank fraud freak freed fries frisk fritz frock frogs frond front froze frump fumes funds fungi funky furry fussy fuzzy gaily gains gamer games gamma gates gaudy gaunt gauze gawky gears gecko geeks geeky genie genre giddy gifts girls girth gives gizmo gland glare glaze glide glint gloat gloom glory gloss glows glued glyph gnash gnome goals goats godly going golem goner goody gooey goofy goose gorge gouge gourd grabs grail grams grate grime grimy grins gripe grips groom grope gross growl grown grows gruel gruff grunt guava guild guile guilt guise gulch gully gulps gumbo gummy gusto gusts gusty gutsy hairs hairy halls halve hands handy hangs hardy harpy hasty hatch hated hates haven havoc hawks hazel heads heady heals heaps heard heats heels heist helix helps hence herbs herds heron hides hiker hikes hills hilly hinge hints hippo hired hitch hoard hoist holds holes holly homer homes honks hooks hoops hoped hopes horns hosts hound hours hovel hover howdy howls hulks humid humph hunch hunts hurts husky hyena hyper icing icons ideas idiom idler idols igloo inane inlet irate itchy items jacks jails jaunt jazzy jeans jerky jiffy joins jokes jolly joust juicy jumps jumpy junky juror karma kebab keeps khaki kicks kills kinds kings kiosk kites kitty knack knead kneel knees knelt knobs knoll knots knows koala kudos laced lakes lamps lands lanes lanky lapel lapse large larva lasso lasts latch latte lawns leads leafy leaks leaky leaps leapt lease leash least leave ledge leech lefty legal leggy lemur libel licks lifts liked likes lilac limbo limbs lined lines lingo links lions lipid lists liter lithe lived lives llama loads loafs loamy loans locks lofty logos looks loops loopy lords lorry loser loses lotus lousy loved lover loves lower lowly loyal lumps lumpy lunge lungs lurch lying lyric macaw macho madam mafia makes males mamma mange mania manly mares marks marry masks mason mates matey maths mauve maxim maybe meals mealy means meant meats mecca media medic meets merge merry messy midge miles milks mimic mince minds mined mines minty miser missy mixed mixer mixes mocha modal modem mogul molar molds moldy moles mommy monks moods moody moons moped mossy motel motif motto mound mourn moved mover moves mower mucky mulch mules mummy munch mural murky mushy musty myrrh nails named names nanny natal naval navel necks needs needy neigh nerdy nests newer newly nicer niche niece nifty ninth nobly nodes noisy nomad notch noted notes nudge nutty nylon nymph oaken oasis occur odder offal oiled ombre omega onset opens optic orate ounce outdo ovary ovate ovens overt owned oxide ozone packs paddy pagan pages pains pairs palms palsy pansy pants papal parka parks parry parts paste paths patio patsy patty paved peaks pecan peeks penal pence perks perky pesky petal petty phony picks picky piety piggy piled piles pills pines pings pinks pinky pints pious piper pipes pique pithy pivot plaid plank plans plays pleat plied plier plots plugs plump plums plunk poach poems poets poked poker poles polka polls ponds pooch pools poppy posed poses posse posts potty pouch pours pouty prank prawn preen prick prior prism privy probe prone prong props prose prowl proxy prude prune psalm pudgy puffy pulls pulpy pulse pumps punch pupil puree purge pushy putty quail quake qualm quart quash quasi quell query queue quirk quite rabbi rabid racer races racks rafts raged rails rains rainy rajah ramen ranks rarer raspy rated rates ratio ratty rayon razor reads rearm rebar rebus recap recur reedy refer regal rehab reign relay remit remix renal renew repay repel rerun resin retch retro retry revel rhino rhyme rider rides rings rinse riots ripen riper risen risks risky roach roads robes rocks rodeo rogue roles rolls roman roofs rooms roomy roost roots ropes roses rotor rouge rover rowdy rower ruddy ruder rugby ruins ruled ruler rules rumba rupee rusty sadly safer sails saint sales salon salsa salty salve sandy sassy satin satyr saucy sauna saute saved saves savor savvy scald scalp scaly scamp scant scare scary scold scone scoot scorn scour scowl scram scrub scuba seals seams seats sedan seeds seedy seeks seems seize sells sends sepia serum setup sever sewer shack shady shaft shaky shale shame shank shard shave shawl shear sheen sheik shied shiny ships shire shirk shoal shoes shone shook shoot shops shots shove shown shows shrew shrug shuck shunt shush sides siege sieve sigma signs silky silty sinew singe sings sinks siren sixth sixty sized sizes skier skies skimp skins skips skulk skunk slack slain slams slang slant slaps slash sleek sleet slept slick slime slimy sling slink slips slosh sloth slots slows slump slung slunk slurp slush slyly smack smash smear smelt smirk smite smith smock smoky snail snaps snare snarl sneer snide sniff snipe snoop snore snort snout snowy snuck snuff soapy sober socks sofas soggy songs sonic sooth sooty sorry sorts souls soupy spade spank spasm spawn spear speck spell spelt spent spicy spied spiel spies spiky spilt spiny spire spite splat split spoil spoke spoof spook spool spore spots spout spree sprig spunk spurn spurt squat squib squid stain stale stalk stall stank stark stars stash stays stead steak steal steed steer stems steps stern stiff sting stink stint stoic stoke stole stomp stony stood stoop stops store stork stout strap stray strut stuff stump stung stunk stunt suave suite suits sulky sully sumac surer surge surly sushi swami swans swaps swear sweat swell swept swill swims swine swirl swoon swoop swore sworn swung synod syrup tabby taboo tacit tacky tacos taffy tails taint taken taker takes tales talks tally talon tamed tamer tango tangy tanks taper tapes tapir tardy tarot tasks tasty taunt tawny teams tears teary tease teddy teens tells tempo tends tenet tenor tense tenth tents tepid terms terse tests testy texts theft their there these thief thigh thong those threw thump thyme tiara tibia tidal tilde tiles times timid tipsy tired titan tithe title toads toddy tones tongs tools tooth topaz torso totem tours tousy towel towns toxin trait tramp traps trash trawl trays tread trees tried tries trims trips trite troll troop trope trout trove truce tryst tubby tuber tubes tummy tumor tuned tunes tunic turbo turns twang tweed tweet twerp twice twigs twine twins twirl tying typed types udder ulcer umbra unarm unbox uncut undid undue unfed unfit unify unite unlit unmet untie unwed unzip urged usage users usher using utter vague valet valor valve vases vegan veins venom venue verbs verge verse vicar views vigil villa vinyl viola viper virus visor vista vogue voter vouch vowel wacky wafer wager wages waist waits waken walks walls waltz wands wants waved waves waxed weary weave wedge weeds weedy weeks weigh weird wells whack wharf whelp where which whiff whine whiny whips whisk whose widen wider widow wield wilds wimpy wince winch winds windy wines wings winks wiped wiper wires wiser wispy witty wives woken women woods woody wooly woozy words wordy works worms wormy worse worst woven wrath wreak wreck wrest wring wrong wrote wrung yards yawns years yeast yells yours yummy zesty zippy zones"};
const ANS = WL.A.split(' '), VALID = new Set(ANS.concat(WL.E.split(' ')));
const C = { g: '#3fbf57', y: '#e8b52a', x: '#363a4e', none: '#2a3360', key: '#6f7cc0' };
const ROWS = ['qwertyuiop', 'asdfghjkl?', '>zxcvbnm<'];
let hintUsed = false, G5, answer, rows, curRow, cur, marks, keyState, reveal, shakeT, msg, msgT, streak, score, doneT, outcome, lay, used, pops;
function judge(guess, ans) {
  const res = Array(5).fill('x'), left = {};
  for (let i = 0; i < 5; i++) { if (guess[i] === ans[i]) res[i] = 'g'; else left[ans[i]] = (left[ans[i]] || 0) + 1; }
  for (let i = 0; i < 5; i++) if (res[i] !== 'g' && left[guess[i]]) { res[i] = 'y'; left[guess[i]]--; }
  return res;
}
const rank = { none: 0, x: 1, y: 2, g: 3 };
function newWord() {
  const pool = ANS.filter(w => !used.includes(w)); answer = pick(pool.length ? pool : ANS); used.push(answer);
  rows = Array(6).fill(''); marks = Array(6).fill(null); curRow = 0; cur = ''; keyState = {}; reveal = null; doneT = 0; outcome = null; pops = Array(30).fill(0); hintUsed = false;
  dbg();
}
const dbg = () => { window.__dbg = { row: curRow, cur, streak, score, len: answer.length, marks: marks.filter(Boolean).length, a: answer.split('').reverse().join(''), rev: !!reveal || !!doneT }; };
function say(s) { msg = s; msgT = 1.4; }
function typeKey(G, k) {
  if (reveal || doneT) return;
  if (k === '<') { if (cur) G.fx.sfx('step'); cur = cur.slice(0, -1); dbg(); return; }
  if (k === '>') { enter(G); return; }
  if (k === '?') { hint(G); return; }
  if (cur.length < 5 && /^[a-z]$/.test(k)) { cur += k; pops[curRow * 5 + cur.length - 1] = 1; G.fx.sfx('tap'); dbg(); }
}
function hint(G) {
  if (hintUsed) { say('One hint per word'); return; }
  const known = new Set(); for (let r = 0; r < 6; r++) if (marks[r]) marks[r].forEach((m, i) => { if (m === 'g') known.add(i); });
  const open = [0, 1, 2, 3, 4].filter(i => !known.has(i)); if (!open.length) return;
  const i = pick(open), ch = answer[i]; hintUsed = true; keyState[ch] = 'g';
  say('Hint: letter ' + (i + 1) + ' is ' + ch.toUpperCase() + '  (-15)'); G.fx.sfx('power'); dbg();
}
function enter(G) {
  if (cur.length < 5) { shakeT = 0.4; say('Not enough letters'); G.fx.sfx('hurt'); return; }
  if (!VALID.has(cur)) { shakeT = 0.4; say('Not in word list'); G.fx.sfx('hurt'); G.fx.buzz(60); return; }
  G.fx.sfx('select');
  rows[curRow] = cur; marks[curRow] = judge(cur, answer); reveal = { row: curRow, t: 0 }; cur = ''; dbg();
}
function finishReveal(G) {
  const r = reveal.row, m = marks[r], g = rows[r]; reveal = null;
  for (let i = 0; i < 5; i++) { const k = g[i]; if (rank[m[i]] > rank[keyState[k] || 'none']) keyState[k] = m[i]; }
  if (m.every(x => x === 'g')) {
    streak++; let pts = (7 - (r + 1)) * 20 + 20 - (hintUsed ? 15 : 0); if (streak % 3 === 0) { pts += 50; G.fx.toast('Streak bonus +50!'); G.fx.sfx('power'); G.fx.flash('#3fbf57', 0.25); } score += pts;
    G.fx.sfx('coin'); if (streak > 1) G.fx.combo(streak); G.setScore(score, score + ' · streak ' + streak);
    say(['Genius!', 'Brilliant!', 'Great!', 'Nice!', 'Phew!', 'Close one!'][r] + '  +' + pts); outcome = 'win'; doneT = 0.001;
    if (lay) for (let i = 0; i < 5; i++) fxBurst(lay.x0 + i * lay.step + lay.s / 2, lay.y0 + r * lay.step + lay.s / 2, C.g, 10, 160);
    fxConfetti(G, 50);
  } else if (r === 5) { outcome = 'lose'; doneT = 0.001; FX.shake = 0.6; G.fx.sfx('hurt'); msg = 'The word was ' + answer.toUpperCase(); msgT = 9; }
  else curRow++;
  dbg();
}
let fxLast = 0;
game2d({
  id: 'fiveletters', title: 'Five Letters',
  howto: 'Guess the hidden 5-letter word in 6 tries. <b style="color:#3fbf57">Green</b> = right letter, right spot. <b style="color:#e8b52a">Gold</b> = in the word, wrong spot. Gray = not in it. Solve words in a row to build your streak — one miss ends the run. Type or tap the keys.',
  start(G) { streak = 0; score = 0; used = []; msg = ''; msgT = 0; shakeT = 0; newWord(); G.setScore(0, '0 · streak 0'); },
  init(G) {
    G5 = G;
    // Capture-phase typing so letters like R (restart) and M (mute) type instead of triggering shell shortcuts while playing.
    addEventListener('keydown', e => {
      if (G.state !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
      let k = null;
      if (e.key === 'Enter') k = '>'; else if (e.key === 'Backspace') k = '<'; else if (e.key === '?' || e.code === 'Digit1') k = '?'; else if (/^[a-zA-Z]$/.test(e.key)) k = e.key.toLowerCase();
      if (!k) return; e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat && k !== '<') return;
      const kk = lay && lay.keys.find(q => q.c === k); if (kk) kk.p = 1;
      typeKey(G, k);
    }, true);
    G.onTap((x, y) => {
      if (!lay) return;
      for (const k of lay.keys) if (x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) { k.p = 1; typeKey(G, k.c); return; }
    });
  },
  useR: true,
  keys: 'Type [A] - [Z] · [Backspace] delete · [Enter] guess · [1] / [?] hint (one per word)',
  update(G, dt) {
    if (msgT > 0) msgT -= dt; if (shakeT > 0) shakeT -= dt;
    for (let i = 0; i < 30; i++) pops[i] = Math.max(0, pops[i] - dt * 6);
    if (lay) for (const k of lay.keys) if (k.p) k.p = Math.max(0, k.p - dt * 6);
    if (reveal) { reveal.t += dt; if (reveal.t > 5 * 0.22 + 0.25) finishReveal(G); }
    if (doneT) {
      doneT += dt;
      dbg();
      if (outcome === 'win' && doneT > 1.8) newWord();
      else if (outcome === 'lose' && doneT > 2.2) G.over(score, streak + ' word streak — it was ' + answer.toUpperCase());
    }
  },
  draw(G, ctx, t) {
    const dtf = Math.min(0.05, Math.max(0, t - fxLast)); fxLast = t; fxUpdate(dtf);
    fxBg(G, ctx, t, '#151a33', '#0d2a2a');
    if (!rows) return;
    const sh = fxShakeBegin(ctx);
    // keyboard layout first (bottom)
    const kw = Math.min(44, (G.W - 20) / 10 - 5), kh = Math.min(58, kw * 1.35), kg = 5, kbH = kh * 3 + kg * 2;
    const ky0 = G.H - kbH - 26;
    const s = Math.min(64, (ky0 - G.top - 40) / 6 - 7, (G.W - 60) / 5 - 7), step = s + 7, bw = step * 5 - 7, x0 = (G.W - bw) / 2;
    const y0 = G.top + 14 + Math.max(0, (ky0 - G.top - 30 - step * 6) / 2);
    const keys = [];
    ROWS.forEach((row, ri) => {
      const wide = kw * 1.5, tot = row.split('').reduce((a, c) => a + (c === '<' || c === '>' ? wide : kw) + kg, -kg);
      let x = (G.W - tot) / 2;
      for (const c of row) { const w = c === '<' || c === '>' ? wide : kw; const old = lay && lay.keys.find(k => k.c === c); keys.push({ c, x, y: ky0 + ri * (kh + kg), w, h: kh, p: old ? old.p : 0 }); x += w + kg; }
    });
    lay = { x0, y0, s, step, keys }; window.__lay = lay;
    // board
    for (let r = 0; r < 6; r++) {
      const sx = r === curRow && shakeT > 0 ? Math.sin(shakeT * 60) * 8 * shakeT / 0.4 : 0;
      for (let i = 0; i < 5; i++) {
        let ch = r === curRow && !reveal && !marks[r] ? cur[i] : rows[r][i];
        let m = marks[r] && marks[r][i];
        let fy = 1; // flip scale
        if (reveal && reveal.row === r) {
          const lt = reveal.t - i * 0.22;
          if (lt < 0) m = null; else if (lt < 0.25) { fy = Math.abs(Math.cos(lt / 0.25 * Math.PI)); if (lt < 0.125) m = null; } else fy = 1;
        }
        const bounce = outcome === 'win' && marks[r] && marks[r].every(x => x === 'g') ? Math.max(0, Math.sin((doneT - i * 0.1) * 9)) * 10 * Math.max(0, 1 - doneT) : 0;
        const pp = pops[r * 5 + i] || 0, sc = 1 + pp * 0.12;
        const w = s * sc, h = s * sc * fy, x = x0 + i * step + sx + (s - w) / 2, y = y0 + r * step + (s - h) / 2 - bounce;
        if (m) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3; block(ctx, x, y, w, h, C[m], 9); ctx.restore(); }
        else { ctx.fillStyle = 'rgba(10,14,32,.55)'; rr(ctx, x, y, w, h, 9); ctx.fill(); ctx.strokeStyle = ch ? '#8d98c8' : '#323c6a'; ctx.lineWidth = 2; rr(ctx, x + 1, y + 1, w - 2, h - 2, 9); ctx.stroke(); }
        if (ch && fy > 0.2) { ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(1, fy); text(ctx, ch.toUpperCase(), 0, 0, s * 0.55, '#fff', 'center', 900); ctx.restore(); }
      }
    }
    // keys
    for (const k of keys) {
      const st = keyState[k.c], col = st ? C[st] : C.key, d = k.p * 3;
      block(ctx, k.x, k.y + d, k.w, k.h - d, col, 8);
      const lab = k.c === '<' ? '⌫' : k.c === '>' ? 'ENTER' : k.c === '?' ? 'HINT' : k.c.toUpperCase();
      if (k.c === '?' && hintUsed) ctx.globalAlpha = 0.4; text(ctx, lab, k.x + k.w / 2, k.y + d + (k.h - d) / 2 - 2, k.c === '>' || k.c === '?' ? Math.min(13, kw * 0.3) : Math.min(20, kw * 0.48), '#fff', 'center', 800); ctx.globalAlpha = 1;
    }
    if (msgT > 0) {
      ctx.globalAlpha = Math.min(1, msgT * 4); ctx.font = '800 16px system-ui'; const tw = ctx.measureText(msg).width + 36;
      block(ctx, G.W / 2 - tw / 2, y0 + step * 2.5 - 24, tw, 48, outcome === 'lose' ? '#e53950' : '#f4f1ff', 12);
      text(ctx, msg, G.W / 2, y0 + step * 2.5 - 2, 16, outcome === 'lose' ? '#fff' : '#1a1a33', 'center', 900); ctx.globalAlpha = 1;
    }
    fxDraw(ctx);
    if (sh) ctx.restore();
  },
});
