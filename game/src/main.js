// Ashen Ascent — an original deck-building card roguelike.
// Climb a 10-floor burning tower with one of three heroes (each with a hero
// power and its own starter deck): energy-based creature battles against foes
// whose next moves are telegraphed as intent tags, a 1-of-3 card draft after
// every victory, embers to spend in shops, branching paths (battle / elite /
// rest / forge / purge / shrine / shop / event), curses, relics, two
// multi-phase bosses, and an endless mode after victory. HP, deck, embers
// and relics persist for the whole run. Fully offline static files, mouse +
// keyboard, original art (inline SVG), original synthesized sound and music
// (WebAudio, no files). Deterministic: all randomness flows from a seeded
// PRNG (mulberry32), so ?seed=N replays a run exactly; ?shot= stages
// screenshots.

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let seed = Number(params.get('seed')) || 20261218;
const FAST = !!SHOT;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(seed);
const rand = (n) => Math.floor(rng() * n);
const pick = (arr) => arr[rand(arr.length)];
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = rand(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const wait = (ms) => new Promise((r) => setTimeout(r, FAST ? Math.min(ms, 70) : ms));
const $ = (id) => document.getElementById(id);
let sfx = () => {}; // replaced by the audio engine below

// ---------------- heroes ----------------
const HEROES = {
  knight: { name: 'Ember Knight', face: 'knight', hp: 30,
    power: { name: 'Ember Strike', cost: 2, kind: 'dmg', desc: 'Deal 1 damage to any target' },
    blurb: 'Balanced blades and burn. Starter deck: imps, hounds, guards, a golem.',
    starter: ['imp', 'imp', 'imp', 'hound', 'hound', 'ashguard', 'ashguard', 'bolt', 'kindle', 'golem'] },
  oracle: { name: 'Tide Oracle', face: 'oraclehero', hp: 30,
    power: { name: 'Scry the Deep', cost: 1, kind: 'draw', desc: 'Draw 1 card' },
    blurb: 'Card advantage and frost. Starter deck: serpents, stuns, a Pyre Blast.',
    starter: ['frostimp', 'frostimp', 'serpent', 'oracle', 'hexbolt', 'aegis', 'whelp', 'blast', 'archer', 'hound'] },
  warden: { name: 'Thorn Warden', face: 'wardenhero', hp: 33,
    power: { name: 'Grow Briar', cost: 2, kind: 'briar', desc: 'Summon a 0/3 Briar with Guard and Thorns' },
    blurb: 'Walls that bite back. Starter deck: guards, briars, growth, mending.',
    starter: ['ashguard', 'ashguard', 'shieldb', 'briarbeast', 'growth', 'growth', 'mend', 'whelp', 'golem', 'bolt'] },
};
let heroKey = 'knight';

// ---------------- card & content data ----------------
// Keywords: Guard (must be attacked first), Rush (attacks at once), Venom
// (+2 dmg to creatures), Ward (first damage negated), Lifesteal (damage
// dealt heals its hero), Thorns (attackers take damage back), Frenzy (+1
// Attack after attacking). Stun is a status: the creature skips its next
// attack. Effects by key: dmg/target, aoeEnemy, stun/stunAll, chain,
// buffOne/debuffAtk, armor, sacrifice, draw, heal, energy, loseHp, exhaust.
const CARDS = {
  imp:     { name: 'Ember Imp', cost: 1, type: 'creature', atk: 2, hp: 1, rarity: 'common', art: 'imp', text: 'A spark with teeth.' },
  hound:   { name: 'Cinder Hound', cost: 2, type: 'creature', atk: 3, hp: 2, rarity: 'common', art: 'hound', kw: ['Rush'], text: '<b>Rush.</b> It smells weakness.' },
  ashguard:{ name: 'Ash Guard', cost: 2, type: 'creature', atk: 1, hp: 4, rarity: 'common', art: 'knight', kw: ['Guard'], text: '<b>Guard.</b> The wall that stayed.' },
  bolt:    { name: 'Spark Bolt', cost: 1, type: 'spell', rarity: 'common', art: 'bolt', target: 'any', dmg: 2, text: 'Deal <b>2 damage</b> to any target.' },
  kindle:  { name: 'Kindling', cost: 0, type: 'spell', rarity: 'common', art: 'flame', draw: 1, text: 'Draw <b>1 card</b>.' },
  golem:   { name: 'Stone Golem', cost: 3, type: 'creature', atk: 2, hp: 5, rarity: 'common', art: 'golem', text: 'Slow. Certain. Heavy.' },
  sprite:  { name: 'Venom Sprite', cost: 1, type: 'creature', atk: 1, hp: 1, rarity: 'common', art: 'sprite', kw: ['Venom'], text: '<b>Venom</b> (+2 damage to creatures).' },
  archer:  { name: 'Star Archer', cost: 2, type: 'creature', atk: 2, hp: 2, rarity: 'common', art: 'archer', onPlay: { dmg: 1 }, text: 'On play: deal <b>1 damage</b> to any target.' },
  whelp:   { name: 'Ember Whelp', cost: 2, type: 'creature', atk: 2, hp: 3, rarity: 'common', art: 'whelp', text: 'It dreams of dragonfire.' },
  mend:    { name: 'Mending Light', cost: 1, type: 'spell', rarity: 'common', art: 'heal', heal: 4, text: 'Restore <b>4 HP</b> to your hero.' },
  banner:  { name: 'War Banner', cost: 2, type: 'spell', rarity: 'common', art: 'banner', buffAll: [1, 1], text: 'Your creatures gain <b>+1/+1</b>.' },
  shieldb: { name: 'Shieldbearer', cost: 3, type: 'creature', atk: 0, hp: 6, rarity: 'common', art: 'shield', kw: ['Guard', 'Ward'], text: '<b>Guard. Ward.</b>' },
  phoenix: { name: 'Phoenix Herald', cost: 4, type: 'creature', atk: 4, hp: 3, rarity: 'rare', art: 'phoenix', death: { aoeEnemy: 2 }, text: 'On death: deal <b>2 damage</b> to all enemy creatures.' },
  serpent: { name: 'Tide Serpent', cost: 3, type: 'creature', atk: 3, hp: 4, rarity: 'rare', art: 'serpent', kw: ['Ward'], text: '<b>Ward.</b> Scales like wet glass.' },
  oracle:  { name: 'Star Oracle', cost: 2, type: 'creature', atk: 1, hp: 3, rarity: 'rare', art: 'oracle', onPlay: { draw: 1 }, text: 'On play: draw <b>1 card</b>.' },
  dancer:  { name: 'Blade Dancer', cost: 3, type: 'creature', atk: 3, hp: 2, rarity: 'rare', art: 'dancer', kw: ['Rush', 'Venom'], text: '<b>Rush. Venom.</b>' },
  blast:   { name: 'Pyre Blast', cost: 3, type: 'spell', rarity: 'rare', art: 'blast', aoeEnemy: 3, text: 'Deal <b>3 damage</b> to all enemy creatures.' },
  surge:   { name: 'Ember Surge', cost: 1, type: 'spell', rarity: 'rare', art: 'surge', energy: 2, text: 'Gain <b>2 energy</b> this turn.' },
  titan:   { name: 'Grove Titan', cost: 5, type: 'creature', atk: 5, hp: 7, rarity: 'epic', art: 'titan', kw: ['Guard'], text: '<b>Guard.</b> The forest, standing up.' },
  storm:   { name: 'Storm Caller', cost: 4, type: 'creature', atk: 3, hp: 4, rarity: 'epic', art: 'storm', onPlay: { dmg: 2 }, text: 'On play: deal <b>2 damage</b> to any target.' },
  dawn:    { name: 'Second Dawn', cost: 3, type: 'spell', rarity: 'epic', art: 'dawn', heal: 6, draw: 1, text: 'Restore <b>6 HP</b>. Draw <b>1 card</b>.' },
  matriarch:{ name: 'Swarm Matriarch', cost: 4, type: 'creature', atk: 2, hp: 4, rarity: 'epic', art: 'matriarch', onPlay: { summon: ['token', 'token'] }, text: 'On play: summon two <b>1/1 Cinder Sprites</b>.' },
  dragon:  { name: 'Ashen Dragon', cost: 6, type: 'creature', atk: 7, hp: 7, rarity: 'legendary', art: 'dragon', kw: ['Rush'], text: '<b>Rush.</b> The tower remembers wings.' },
  crown:   { name: 'Crown of Embers', cost: 4, type: 'spell', rarity: 'legendary', art: 'crown', buffAll: [2, 2], draw: 1, text: 'Your creatures gain <b>+2/+2</b>. Draw <b>1 card</b>.' },
  eternal: { name: 'Phoenix Eternal', cost: 5, type: 'creature', atk: 5, hp: 5, rarity: 'legendary', art: 'eternal', death: { heroDmg: 3 }, text: 'On death: deal <b>3 damage</b> to the enemy hero.' },
  token:   { name: 'Cinder Sprite', cost: 1, type: 'creature', atk: 1, hp: 1, rarity: 'common', art: 'sprite', text: 'Summoned.' },
  acolyte: { name: 'Hollow Acolyte', cost: 2, type: 'creature', atk: 1, hp: 3, rarity: 'common', art: 'acolyte', onPlay: { healHero: 2 }, text: 'On play: restore <b>2 HP</b> to its hero.' },
  hexbolt: { name: 'Hex Bolt', cost: 2, type: 'spell', rarity: 'common', art: 'bolt', target: 'any', dmg: 3, text: 'Deal <b>3 damage</b> to any target.' },
  // --- new in v3 ---
  frostimp:{ name: 'Frost Imp', cost: 1, type: 'creature', atk: 1, hp: 2, rarity: 'common', art: 'frost', onPlay: { stun: true }, text: 'On play: <b>Stun</b> an enemy creature.' },
  bloodacolyte:{ name: 'Blood Acolyte', cost: 2, type: 'creature', atk: 2, hp: 2, rarity: 'common', art: 'blood', kw: ['Lifesteal'], text: '<b>Lifesteal.</b> Every cut is a prayer answered.' },
  emberward:{ name: 'Ember Warden', cost: 2, type: 'creature', atk: 1, hp: 4, rarity: 'common', art: 'aegis', kw: ['Guard'], onPlay: { armor: 3 }, text: '<b>Guard.</b> On play: gain <b>3 Armor</b>.' },
  growth:  { name: 'Wild Growth', cost: 1, type: 'spell', rarity: 'common', art: 'growth', target: 'friendlyCreature', buffOne: [2, 2], text: 'A friendly creature gains <b>+2/+2</b>.' },
  wither:  { name: 'Wither', cost: 1, type: 'spell', rarity: 'common', art: 'wither', target: 'enemyCreature', debuffAtk: 2, text: 'An enemy creature loses <b>2 Attack</b>.' },
  aegis:   { name: 'Aegis of Ash', cost: 1, type: 'spell', rarity: 'common', art: 'aegis', armor: 4, draw: 1, text: 'Gain <b>4 Armor</b>. Draw <b>1 card</b>.' },
  briarbeast:{ name: 'Briar Beast', cost: 3, type: 'creature', atk: 2, hp: 4, rarity: 'rare', art: 'briar', thorns: 1, text: '<b>Thorns 1.</b> It bites the hand that strikes it.' },
  berserker:{ name: 'Frenzy Berserker', cost: 3, type: 'creature', atk: 3, hp: 3, rarity: 'rare', art: 'berserk', kw: ['Frenzy'], text: '<b>Frenzy.</b> Gains +1 Attack after attacking.' },
  tidecaller:{ name: 'Tide Caller', cost: 3, type: 'creature', atk: 2, hp: 3, rarity: 'rare', art: 'tide', onPlay: { draw: 1, energy: 1 }, text: 'On play: draw <b>1 card</b>, gain <b>1 energy</b>.' },
  chainbolt:{ name: 'Chain Bolt', cost: 2, type: 'spell', rarity: 'rare', art: 'chain', target: 'enemyCreature', chain: [2, 1], text: 'Deal <b>2 damage</b> to an enemy creature and <b>1</b> to its hero.' },
  soultithe:{ name: 'Soul Tithe', cost: 2, type: 'spell', rarity: 'rare', art: 'drain', target: 'any', dmg: 2, heal: 2, text: 'Deal <b>2 damage</b>. Restore <b>2 HP</b> to your hero.' },
  pyreoffering:{ name: 'Pyre Offering', cost: 1, type: 'spell', rarity: 'rare', art: 'blast', target: 'friendlyCreature', sacrifice: { heroDmg: 3, draw: 1 }, text: 'Destroy a friendly creature: deal <b>3 damage</b> to the enemy hero, draw <b>1</b>.' },
  deepstudy:{ name: 'Deep Study', cost: 2, type: 'spell', rarity: 'rare', art: 'tome', draw: 2, exhaust: true, text: 'Draw <b>2 cards</b>. <b>Exhaust.</b>' },
  briarward:{ name: 'Briar Ward', cost: 2, type: 'spell', rarity: 'rare', art: 'briar', buffAll: [0, 2], thornsAll: 1, text: 'Your creatures gain <b>+0/+2</b> and <b>Thorns 1</b>.' },
  gloomstalker:{ name: 'Gloom Stalker', cost: 4, type: 'creature', atk: 4, hp: 2, rarity: 'rare', art: 'gloom', kw: ['Venom', 'Lifesteal'], text: '<b>Venom. Lifesteal.</b>' },
  frostnova:{ name: 'Frost Nova', cost: 3, type: 'spell', rarity: 'epic', art: 'nova', aoeEnemy: 1, stunAll: true, text: 'Deal <b>1 damage</b> to all enemy creatures and <b>Stun</b> them.' },
  stormdjinn:{ name: 'Storm Djinn', cost: 4, type: 'creature', atk: 3, hp: 3, rarity: 'epic', art: 'djinn', onPlay: { chain: [2, 1] }, text: 'On play: deal <b>2 damage</b> to an enemy creature and <b>1</b> to its hero.' },
  oathblade:{ name: 'Oathblade Revenant', cost: 3, type: 'creature', atk: 4, hp: 3, rarity: 'epic', art: 'oath', kw: ['Rush', 'Lifesteal'], text: '<b>Rush. Lifesteal.</b> It still keeps its vow.' },
  thorntitan:{ name: 'Thorn Titan', cost: 5, type: 'creature', atk: 3, hp: 8, rarity: 'epic', art: 'thorntitan', kw: ['Guard'], thorns: 2, text: '<b>Guard. Thorns 2.</b>' },
  bloodpact:{ name: 'Blood Pact', cost: 0, type: 'spell', rarity: 'epic', art: 'pact', loseHp: 3, draw: 3, exhaust: true, text: 'Lose <b>3 HP</b>. Draw <b>3 cards</b>. <b>Exhaust.</b>' },
  avalanche:{ name: 'Avalanche', cost: 4, type: 'spell', rarity: 'epic', art: 'nova', aoeEnemy: 2, stunAll: true, exhaust: true, text: 'Deal <b>2 damage</b> to all enemy creatures and <b>Stun</b> them. <b>Exhaust.</b>' },
  frostdragon:{ name: 'Frost Dragon', cost: 6, type: 'creature', atk: 6, hp: 6, rarity: 'legendary', art: 'frostdragon', kw: ['Rush'], onPlay: { stunAll: true }, text: '<b>Rush.</b> On play: <b>Stun</b> all enemy creatures.' },
  embernova:{ name: 'Ember Nova', cost: 5, type: 'spell', rarity: 'legendary', art: 'blast', aoeEnemy: 4, draw: 1, exhaust: true, text: 'Deal <b>4 damage</b> to all enemy creatures. Draw <b>1</b>. <b>Exhaust.</b>' },
  curse:   { name: 'Ashen Curse', cost: 1, type: 'spell', rarity: 'curse', art: 'curse', exhaust: true, text: '<b>Exhaust.</b> It whispers. Play it to be rid of it — for this battle.' },
  briar:   { name: 'Briar', cost: 1, type: 'creature', atk: 0, hp: 3, rarity: 'common', art: 'briar', kw: ['Guard'], thorns: 1, text: '<b>Guard. Thorns 1.</b> Summoned.' },
  shade:   { name: 'Mirror Shade', cost: 3, type: 'creature', atk: 2, hp: 2, rarity: 'rare', art: 'shade', text: 'It wears your strongest shape.' },
  wyrm:    { name: 'Crownfall Wyrm', cost: 4, type: 'creature', atk: 4, hp: 3, rarity: 'epic', art: 'whelp', kw: ['Rush'], text: '<b>Rush.</b> Summoned by the Sovereign.' },
  // --- new in v3.1 (this build) ---
  mirrorwisp:{ name: 'Mirror Wisp', cost: 3, type: 'creature', atk: 1, hp: 1, rarity: 'rare', art: 'shade', onPlay: { mirror: true }, text: 'On play: <b>copy</b> the stats of your strongest other creature.' },
  soulswap:{ name: 'Soul Swap', cost: 2, type: 'spell', rarity: 'rare', art: 'swap', target: 'creature', swap: true, text: '<b>Swap</b> a creature\'s Attack and Health.' },
  recall:  { name: 'Phoenix Recall', cost: 2, type: 'spell', rarity: 'epic', art: 'recall', recall: true, exhaust: true, text: 'Return your strongest fallen creature from your discard to your hand. <b>Exhaust.</b>' },
};
const DRAFT_POOL = ['sprite', 'archer', 'whelp', 'mend', 'banner', 'shieldb', 'hound', 'golem', 'bolt',
  'frostimp', 'bloodacolyte', 'emberward', 'growth', 'wither', 'aegis', 'hexbolt', 'kindle', 'ashguard', 'imp',
  'phoenix', 'serpent', 'oracle', 'dancer', 'blast', 'surge', 'briarbeast', 'berserker', 'tidecaller',
  'chainbolt', 'soultithe', 'pyreoffering', 'deepstudy', 'briarward', 'gloomstalker', 'mirrorwisp', 'soulswap',
  'titan', 'storm', 'dawn', 'matriarch', 'frostnova', 'stormdjinn', 'oathblade', 'thorntitan', 'bloodpact', 'avalanche', 'recall',
  'dragon', 'crown', 'eternal', 'frostdragon', 'embernova'];
const RARITY_W = { common: 55, rare: 30, epic: 11, legendary: 4 };
const GLOSSARY = {
  Guard: 'must be attacked before other targets', Rush: 'can attack the turn it is played',
  Venom: '+2 damage to creatures', Ward: 'negates the first damage it takes',
  Lifesteal: 'damage it deals heals its hero', Thorns: 'attackers take damage back',
  Frenzy: 'gains +1 Attack after attacking', Stun: 'skips its next attack',
  Armor: 'absorbs hero damage before HP', Exhaust: 'leaves the battle after use',
  Swap: 'exchanges a creature\'s Attack and Health', Recall: 'returns a fallen creature from discard to hand',
  Mirror: 'copies another creature\'s Attack and Health',
};

const RELICS = {
  heart: { name: 'Ember Heart', icon: '❤', text: '+4 max HP, heal 4 now' },
  boots: { name: 'Swift Boots', icon: '🥾', text: 'Your first creature each battle has Rush' },
  pockets: { name: 'Deep Pockets', icon: '🎒', text: '+1 energy on your first turn' },
  thorn: { name: 'Thorn Mail', icon: '🌵', text: 'Creatures attacking your hero take 1' },
  wind: { name: 'Second Wind', icon: '🍃', text: 'Heal 3 HP after each battle' },
  drum: { name: 'War Drum', icon: '🥁', text: 'Your creatures have +1 Attack while you control 3+' },
  feather: { name: 'Phoenix Feather', icon: '🪶', text: 'Revive once at 10 HP instead of falling' },
  coin: { name: 'Lucky Coin', icon: '🪙', text: 'Drafts offer 4 cards' },
  frostsigil: { name: 'Frost Sigil', icon: '❄', text: 'The first enemy creature each battle enters Stunned' },
  chalice: { name: 'Blood Chalice', icon: '🍷', text: 'Your Lifesteal heals +1 more' },
  seal: { name: 'Merchant Seal', icon: '🧾', text: 'Shop prices are 30% lower' },
  standard: { name: 'War Standard', icon: '🚩', text: 'Your hero power costs 1 less energy' },
  purse: { name: 'Ember Purse', icon: '👛', text: 'Earn 50% more embers from battles' },
  mirror: { name: 'Mirror Shard', icon: '🪞', text: 'The first card you play each battle costs 0' },
  tidepearl: { name: 'Tide Pearl', icon: '🐚', text: 'Draw 1 extra card at the start of each battle' },
  hourglass: { name: 'Ember Hourglass', icon: '⏳', text: 'Your hero power can be used twice per turn' },
};

const ENEMIES = {
  pip:    { name: 'Pip, Cinder Rascal', sub: 'aggro', hp: 14, style: 'aggro', face: 'rascal', deck: ['imp','whelp','imp','kindle','whelp','bolt','imp','kindle','whelp','hound'] },
  mira:   { name: 'Mira, Tide Hexer', sub: 'control', hp: 18, style: 'control', face: 'hexer', deck: ['serpent','sprite','hexbolt','archer','serpent','sprite','golem','hexbolt','oracle','whelp'] },
  bramble:{ name: 'Bramble Warden', sub: 'guardian', hp: 20, style: 'control', face: 'warden', deck: ['ashguard','shieldb','golem','ashguard','whelp','golem','banner','shieldb','archer','kindle'] },
  nyx:    { name: 'Nyx, Star Cutpurse', sub: 'rush', hp: 17, style: 'aggro', face: 'cutpurse', deck: ['dancer','hound','imp','sprite','dancer','bolt','imp','hound','surge','whelp'] },
  sleet:  { name: 'Sleet Witch', sub: 'frost · stun', hp: 18, style: 'control', face: 'sleet', deck: ['frostimp','serpent','hexbolt','frostimp','oracle','golem','frostnova','archer','kindle','serpent'] },
  cantor: { name: 'Blood Cantor', sub: 'lifesteal · sacrifice', hp: 20, style: 'control', face: 'cantor', deck: ['bloodacolyte','imp','bloodacolyte','pyreoffering','whelp','hexbolt','imp','bloodacolyte','mend','golem'] },
  veska:  { name: 'Veska, Swarm Queen', sub: 'elite · summoner', hp: 25, style: 'control', face: 'queen', deck: ['matriarch','sprite','whelp','matriarch','sprite','archer','banner','hound','sprite','hexbolt'] },
  corvin: { name: 'Ser Corvin, Ash Knight', sub: 'elite · balanced', hp: 27, style: 'boss', face: 'knight', deck: ['ashguard','phoenix','golem','banner','serpent','hexbolt','hound','shieldb','dancer','golem'] },
  duelist:{ name: 'The Mirror Duelist', sub: 'elite · mirrors your best', hp: 24, style: 'boss', face: 'duelist', mirror: true, deck: ['dancer','archer','growth','serpent','dancer','hexbolt','oracle','growth','hound','banner'] },
  thorns: { name: 'Mother of Thorns', sub: 'venom', hp: 23, style: 'control', face: 'mother', deck: ['sprite','dancer','serpent','sprite','blast','dancer','golem','hexbolt','sprite','oracle'] },
  herald: { name: 'Storm Herald', sub: 'chain lightning', hp: 22, style: 'aggro', face: 'herald', deck: ['stormdjinn','chainbolt','dancer','surge','storm','chainbolt','hound','oracle','stormdjinn','bolt'] },
  revenant:{ name: 'The Gilded Revenant', sub: 'warded', hp: 27, style: 'boss', face: 'revenant', deck: ['serpent','shieldb','phoenix','serpent','storm','golem','hexbolt','shieldb','oracle','blast'] },
  pyre:   { name: 'Captain Pyre', sub: 'burn', hp: 25, style: 'aggro', face: 'captain', deck: ['phoenix','hound','blast','imp','dancer','bolt','hound','phoenix','surge','whelp'] },
  hulk:   { name: 'Briar Hulk', sub: 'elite · thorns', hp: 31, style: 'boss', face: 'hulk', deck: ['briarbeast','ashguard','briarbeast','shieldb','banner','golem','briarward','briarbeast','hexbolt','thorntitan'] },
  saint:  { name: 'The Hollow Saint', sub: 'BOSS · floor 5', hp: 26, style: 'boss', face: 'saint', boss: 'saint', deck: ['acolyte','ashguard','serpent','acolyte','golem','hexbolt','whelp','oracle','acolyte','banner','serpent','golem'] },
  sovereign:{ name: 'The Ashen Sovereign', sub: 'FINAL BOSS · floor 10', hp: 34, style: 'boss', face: 'sovereign', boss: 'sovereign', deck: ['phoenix','titan','dancer','ashguard','storm','blast','serpent','hexbolt','dancer','golem','archer','banner','oracle'] },
};
const FLOOR_ENEMIES = { 1: ['pip'], 2: ['mira', 'nyx'], 3: ['bramble', 'sleet'], 4: ['cantor', 'nyx'], 5: ['saint'],
  6: ['thorns', 'herald'], 7: ['revenant', 'pyre'], 8: ['cantor', 'herald'], 9: ['revenant', 'pyre'], 10: ['sovereign'] };
const ELITE_ENEMIES = { 2: 'veska', 3: 'corvin', 4: 'duelist', 6: 'hulk', 7: 'veska', 8: 'duelist', 9: 'corvin' };
const FLOOR_NAMES = { 1: 'The Cinder Gate', 2: 'Tide & Stars', 3: 'The Bramble Court', 4: 'The Blood Chapel', 5: 'The Hollow Saint',
  6: 'Thorn Halls', 7: 'The Gilded Tomb', 8: 'Storm Ramparts', 9: 'Pyre Ramparts', 10: 'The Ashen Throne' };
const DIFF = { story: { hpMul: 0.7, atkBonus: 0 }, normal: { hpMul: 1, atkBonus: 0 }, ashen: { hpMul: 1.25, atkBonus: 1 } };
const MAX_FLOOR = 10;

// ---------------- inline SVG art (original, flat & bold) ----------------
const ART_BG = { imp: '#4a1f1f', hound: '#3d2417', knight: '#2c2f3a', bolt: '#3a2f10', flame: '#43200f', golem: '#2e2a26',
  sprite: '#1f3320', archer: '#232044', whelp: '#43200f', heal: '#173322', banner: '#3a1f2e', shield: '#2c2f3a',
  phoenix: '#4a2410', serpent: '#12333d', oracle: '#241a44', dancer: '#33182e', blast: '#4a1f1f', surge: '#43200f',
  titan: '#1c3319', storm: '#1d2440', dawn: '#3d2c10', matriarch: '#33182e', dragon: '#33141f', crown: '#3d2c10',
  eternal: '#4a2410', acolyte: '#2a2a33', frost: '#12303d', blood: '#3d1220', aegis: '#2c2f3a', growth: '#173322',
  wither: '#241a33', briar: '#1c3319', berserk: '#4a1f1f', tide: '#12333d', chain: '#1d2440', drain: '#3d1220',
  tome: '#241a44', gloom: '#1a1a2e', nova: '#12303d', djinn: '#1d2440', oath: '#2a2410', thorntitan: '#1c3319',
  pact: '#3d1220', frostdragon: '#12303d', curse: '#2a1033', shade: '#23232e', swap: '#241a44', recall: '#4a2410' };
function artSVG(key) {
  const c = { o: '#ff7a29', g: '#e8b64c', r: '#e5484d', b: '#57a7ff', gr: '#4ade80', p: '#b26bff', w: '#fff6e0', d: '#241a12', ice: '#bae6fd' };
  const A = {
    imp: `<path d="M28 30 L20 12 L36 24 Z" fill="${c.o}"/><path d="M72 30 L80 12 L64 24 Z" fill="${c.o}"/><circle cx="50" cy="46" r="22" fill="${c.r}"/><circle cx="42" cy="42" r="4" fill="${c.w}"/><circle cx="58" cy="42" r="4" fill="${c.w}"/><path d="M40 56 Q50 64 60 56" stroke="${c.w}" stroke-width="3" fill="none"/><path d="M44 60 L47 66 L50 60 L53 66 L56 60" fill="${c.w}"/>`,
    hound: `<ellipse cx="50" cy="48" rx="26" ry="16" fill="${c.o}"/><circle cx="72" cy="38" r="11" fill="${c.o}"/><path d="M66 30 L60 18 L72 24 Z" fill="${c.d}"/><circle cx="75" cy="36" r="2.5" fill="${c.d}"/><path d="M26 42 Q12 34 14 22" stroke="${c.g}" stroke-width="5" fill="none"/><path d="M38 62 L36 72 M60 62 L62 72" stroke="${c.d}" stroke-width="5"/>`,
    knight: `<path d="M50 10 L66 20 L66 46 Q66 62 50 72 Q34 62 34 46 L34 20 Z" fill="#8a93a6"/><rect x="40" y="32" width="20" height="5" rx="2" fill="${c.d}"/><path d="M50 12 L50 30" stroke="${c.r}" stroke-width="4"/><circle cx="50" cy="50" r="6" fill="${c.g}"/>`,
    bolt: `<path d="M56 6 L30 44 L46 44 L40 74 L72 34 L54 34 Z" fill="${c.g}" stroke="${c.o}" stroke-width="2"/>`,
    flame: `<path d="M50 8 Q64 30 62 46 Q60 64 50 70 Q40 64 38 46 Q36 30 50 8Z" fill="${c.o}"/><path d="M50 34 Q58 44 56 54 Q54 62 50 64 Q46 62 44 54 Q42 44 50 34Z" fill="${c.g}"/>`,
    golem: `<rect x="30" y="26" width="40" height="34" rx="8" fill="#7a7268"/><rect x="38" y="12" width="24" height="18" rx="5" fill="#8a8175"/><circle cx="45" cy="21" r="3" fill="${c.g}"/><circle cx="55" cy="21" r="3" fill="${c.g}"/><rect x="18" y="30" width="12" height="26" rx="5" fill="#6b6359"/><rect x="70" y="30" width="12" height="26" rx="5" fill="#6b6359"/><path d="M38 44 L48 52 L44 60" stroke="${c.d}" stroke-width="2.5" fill="none"/>`,
    sprite: `<circle cx="50" cy="44" r="13" fill="${c.gr}"/><path d="M38 36 Q20 24 16 34 Q26 44 38 44Z" fill="${c.b}" opacity=".8"/><path d="M62 36 Q80 24 84 34 Q74 44 62 44Z" fill="${c.b}" opacity=".8"/><circle cx="46" cy="42" r="2.4" fill="${c.d}"/><circle cx="54" cy="42" r="2.4" fill="${c.d}"/><path d="M50 56 Q54 64 50 70 Q46 64 50 56Z" fill="${c.p}"/>`,
    archer: `<path d="M36 12 Q18 40 36 68" stroke="${c.g}" stroke-width="5" fill="none"/><path d="M36 12 L36 68" stroke="${c.w}" stroke-width="1.6"/><path d="M36 40 L72 40" stroke="${c.w}" stroke-width="3"/><path d="M72 40 L60 33 L63 40 L60 47Z" fill="${c.b}"/><circle cx="52" cy="22" r="4" fill="${c.b}"/>`,
    whelp: `<circle cx="50" cy="46" r="19" fill="${c.o}"/><path d="M34 34 L26 20 L42 28Z" fill="${c.g}"/><path d="M66 34 L74 20 L58 28Z" fill="${c.g}"/><circle cx="43" cy="43" r="3.4" fill="${c.d}"/><circle cx="57" cy="43" r="3.4" fill="${c.d}"/><ellipse cx="50" cy="55" rx="7" ry="5" fill="#ffb02e"/><path d="M70 52 Q84 46 82 34" stroke="${c.o}" stroke-width="5" fill="none"/>`,
    heal: `<path d="M50 12 Q66 32 64 50 Q62 66 50 70 Q38 66 36 50 Q34 32 50 12Z" fill="${c.gr}"/><path d="M50 30 L50 58 M38 44 L62 44" stroke="${c.w}" stroke-width="6" stroke-linecap="round"/>`,
    banner: `<rect x="28" y="8" width="5" height="64" fill="#8a6a3c"/><path d="M33 12 L74 18 L66 30 L74 42 L33 46Z" fill="${c.r}"/><path d="M48 22 L52 30 L48 38 L44 30Z" fill="${c.g}"/>`,
    shield: `<path d="M50 8 L72 16 L72 42 Q72 62 50 72 Q28 62 28 42 L28 16Z" fill="#8a93a6" stroke="${c.g}" stroke-width="3"/><path d="M50 18 L50 62 M36 30 L64 30" stroke="${c.b}" stroke-width="4"/>`,
    phoenix: `<path d="M50 66 Q30 50 34 30 Q22 36 16 26 Q30 22 36 12 Q44 24 50 30 Q56 24 64 12 Q70 22 84 26 Q78 36 66 30 Q70 50 50 66Z" fill="${c.o}"/><circle cx="50" cy="40" r="7" fill="${c.g}"/><circle cx="48" cy="39" r="1.8" fill="${c.d}"/>`,
    serpent: `<path d="M24 62 Q24 36 48 34 Q72 32 72 18" stroke="${c.b}" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="73" cy="17" r="8" fill="${c.b}"/><circle cx="75" cy="15" r="2" fill="${c.w}"/><path d="M30 58 Q50 50 66 58" stroke="${c.w}" stroke-width="2.4" fill="none" opacity=".6"/>`,
    oracle: `<path d="M14 40 Q50 12 86 40 Q50 68 14 40Z" fill="${c.w}"/><circle cx="50" cy="40" r="13" fill="${c.p}"/><circle cx="50" cy="40" r="6" fill="${c.d}"/><path d="M50 8 L53 16 L50 13 L47 16Z" fill="${c.g}"/>`,
    dancer: `<circle cx="50" cy="26" r="9" fill="${c.p}"/><path d="M50 35 L42 56 M50 35 L60 54" stroke="${c.p}" stroke-width="5" stroke-linecap="round"/><path d="M42 40 L22 26 M58 40 L80 24" stroke="${c.w}" stroke-width="3.4"/><path d="M22 26 L16 16 M80 24 L88 14" stroke="${c.g}" stroke-width="3"/>`,
    blast: `<circle cx="50" cy="42" r="17" fill="${c.g}"/><path d="M50 8 L56 24 M78 20 L66 32 M86 48 L70 48 M74 70 L62 58 M26 70 L38 58 M14 48 L30 48 M22 20 L34 32" stroke="${c.o}" stroke-width="5" stroke-linecap="round"/>`,
    surge: `<path d="M50 70 Q34 52 40 34 Q28 40 30 24 Q42 26 48 12 Q52 24 62 28 Q56 34 60 44 Q64 60 50 70Z" fill="${c.o}"/><path d="M58 8 L46 30 L56 30 L50 46 L66 24 L56 24Z" fill="${c.g}"/>`,
    titan: `<rect x="42" y="34" width="16" height="30" rx="5" fill="#5b4632"/><circle cx="50" cy="24" r="17" fill="${c.gr}"/><circle cx="34" cy="30" r="11" fill="#3f9e4d"/><circle cx="66" cy="30" r="11" fill="#3f9e4d"/><circle cx="45" cy="24" r="2.4" fill="${c.d}"/><circle cx="55" cy="24" r="2.4" fill="${c.d}"/><path d="M36 44 L24 56 M64 44 L76 56" stroke="#5b4632" stroke-width="6" stroke-linecap="round"/>`,
    storm: `<ellipse cx="50" cy="32" rx="24" ry="13" fill="#8a93a6"/><ellipse cx="36" cy="38" rx="15" ry="10" fill="#6b7280"/><path d="M52 42 L40 60 L50 60 L44 74 L62 54 L52 54Z" fill="${c.g}"/>`,
    dawn: `<circle cx="50" cy="46" r="15" fill="${c.g}"/><path d="M14 62 L86 62" stroke="${c.o}" stroke-width="5"/><path d="M50 16 L50 24 M24 26 L30 33 M76 26 L70 33" stroke="${c.g}" stroke-width="4" stroke-linecap="round"/>`,
    matriarch: `<circle cx="50" cy="36" r="15" fill="${c.p}"/><path d="M36 26 L28 12 L42 20Z" fill="${c.g}"/><path d="M64 26 L72 12 L58 20Z" fill="${c.g}"/><circle cx="44" cy="34" r="3" fill="${c.w}"/><circle cx="56" cy="34" r="3" fill="${c.w}"/><circle cx="30" cy="60" r="7" fill="${c.p}" opacity=".7"/><circle cx="70" cy="60" r="7" fill="${c.p}" opacity=".7"/><circle cx="50" cy="64" r="6" fill="${c.p}" opacity=".85"/>`,
    dragon: `<path d="M50 62 Q34 48 38 30 Q24 30 14 16 Q34 16 44 26 Q48 14 58 10 Q56 22 62 28 Q76 20 88 24 Q76 34 66 38 Q68 54 50 62Z" fill="${c.r}"/><circle cx="52" cy="34" r="5" fill="${c.g}"/><path d="M44 56 Q50 62 58 56" stroke="${c.w}" stroke-width="2.6" fill="none"/>`,
    crown: `<path d="M22 56 L28 26 L42 42 L50 20 L58 42 L72 26 L78 56Z" fill="${c.g}" stroke="${c.o}" stroke-width="2"/><rect x="22" y="56" width="56" height="8" rx="3" fill="#c9932f"/><circle cx="50" cy="48" r="5" fill="${c.r}"/>`,
    eternal: `<path d="M50 68 Q28 50 34 26 Q20 34 14 20 Q32 18 40 6 Q46 20 50 26 Q54 20 60 6 Q68 18 86 20 Q80 34 66 26 Q72 50 50 68Z" fill="${c.g}"/><circle cx="50" cy="38" r="8" fill="${c.o}"/><circle cx="47" cy="37" r="2" fill="${c.w}"/>`,
    acolyte: `<path d="M50 8 Q68 20 66 44 L62 72 L38 72 L34 44 Q32 20 50 8Z" fill="#4b4b58"/><circle cx="50" cy="32" r="11" fill="#d8cfc0"/><circle cx="46" cy="31" r="2" fill="${c.d}"/><circle cx="54" cy="31" r="2" fill="${c.d}"/>`,
    frost: `<circle cx="50" cy="46" r="20" fill="${c.ice}"/><path d="M32 32 L24 14 L40 24Z" fill="${c.b}"/><path d="M68 32 L76 14 L60 24Z" fill="${c.b}"/><circle cx="43" cy="43" r="3.4" fill="${c.d}"/><circle cx="57" cy="43" r="3.4" fill="${c.d}"/><path d="M50 6 L50 18 M44 10 L56 16 M56 10 L44 16" stroke="${c.ice}" stroke-width="2.6"/>`,
    blood: `<path d="M50 8 Q68 20 66 44 L62 72 L38 72 L34 44 Q32 20 50 8Z" fill="#6b1226"/><circle cx="50" cy="32" r="11" fill="#e8cfc8"/><circle cx="46" cy="31" r="2.2" fill="${c.r}"/><circle cx="54" cy="31" r="2.2" fill="${c.r}"/><path d="M50 46 Q56 54 50 62 Q44 54 50 46Z" fill="${c.r}"/>`,
    aegis: `<path d="M50 6 L74 14 L74 40 Q74 62 50 74 Q26 62 26 40 L26 14Z" fill="#8a93a6" stroke="${c.g}" stroke-width="3"/><path d="M50 16 L62 24 L62 40 Q62 54 50 62 Q38 54 38 40 L38 24Z" fill="${c.b}" opacity=".55"/><path d="M50 26 L50 52 M38 38 L62 38" stroke="${c.w}" stroke-width="4"/>`,
    growth: `<path d="M50 72 Q48 44 50 26" stroke="${c.gr}" stroke-width="6" fill="none"/><path d="M50 40 Q32 40 24 24 Q42 22 50 34Z" fill="${c.gr}"/><path d="M50 32 Q68 32 76 16 Q58 14 50 26Z" fill="#3f9e4d"/><circle cx="50" cy="20" r="6" fill="${c.g}"/>`,
    wither: `<path d="M50 72 Q46 48 52 30 Q44 34 36 26 Q46 20 48 10 Q56 20 64 22 Q56 28 54 40 Q58 58 50 72Z" fill="#7c6a9e"/><circle cx="40" cy="56" r="5" fill="#5b4a7a"/><circle cx="62" cy="50" r="4" fill="#5b4a7a"/>`,
    briar: `<circle cx="50" cy="44" r="18" fill="#3f9e4d"/><path d="M34 32 L26 16 L42 26Z" fill="${c.d}"/><path d="M66 32 L74 16 L58 26Z" fill="${c.d}"/><path d="M30 48 L16 44 M70 48 L84 44 M38 60 L30 70 M62 60 L70 70" stroke="${c.d}" stroke-width="4"/><circle cx="44" cy="42" r="3" fill="${c.g}"/><circle cx="56" cy="42" r="3" fill="${c.g}"/><path d="M42 54 L47 60 L50 54 L53 60 L58 54" fill="${c.w}"/>`,
    berserk: `<circle cx="50" cy="36" r="16" fill="${c.r}"/><path d="M36 26 L26 10 L42 20Z" fill="${c.d}"/><path d="M64 26 L74 10 L58 20Z" fill="${c.d}"/><circle cx="44" cy="34" r="3" fill="${c.w}"/><circle cx="56" cy="34" r="3" fill="${c.w}"/><path d="M40 48 L46 54 L50 48 L54 54 L60 48" fill="${c.w}"/><path d="M30 60 L20 74 M70 60 L80 74" stroke="${c.o}" stroke-width="6" stroke-linecap="round"/>`,
    tide: `<path d="M12 52 Q26 38 40 52 Q54 66 68 52 Q80 40 90 48" stroke="${c.b}" stroke-width="6" fill="none"/><path d="M12 34 Q26 22 40 34 Q54 46 68 34" stroke="${c.ice}" stroke-width="5" fill="none"/><circle cx="72" cy="20" r="7" fill="${c.b}"/><circle cx="74" cy="18" r="2" fill="${c.w}"/>`,
    chain: `<path d="M44 6 L28 36 L40 36 L34 58 L58 30 L46 30Z" fill="${c.g}"/><path d="M62 22 L52 42 L60 42 L56 58 L74 38 L65 38Z" fill="${c.b}"/>`,
    drain: `<path d="M50 10 Q64 28 62 44 Q60 60 50 66 Q40 60 38 44 Q36 28 50 10Z" fill="${c.r}"/><path d="M50 30 L50 56 M40 42 L60 42" stroke="${c.w}" stroke-width="5" stroke-linecap="round"/><path d="M26 22 Q20 30 26 36 M74 22 Q80 30 74 36" stroke="${c.p}" stroke-width="3" fill="none"/>`,
    tome: `<path d="M26 14 L50 20 L74 14 L74 62 L50 68 L26 62Z" fill="#5b21b6"/><path d="M50 20 L50 68" stroke="${c.g}" stroke-width="3"/><path d="M34 28 L44 31 M34 38 L44 41 M56 31 L66 28 M56 41 L66 38" stroke="${c.w}" stroke-width="2.4"/><circle cx="50" cy="44" r="5" fill="${c.g}"/>`,
    gloom: `<path d="M50 8 Q74 22 72 52 L64 74 L36 74 L28 52 Q26 22 50 8Z" fill="#2e2a4a"/><circle cx="50" cy="38" r="14" fill="#4a4468"/><circle cx="45" cy="36" r="2.6" fill="${c.gr}"/><circle cx="55" cy="36" r="2.6" fill="${c.gr}"/><path d="M36 58 L28 70 M64 58 L72 70" stroke="${c.gr}" stroke-width="3.4"/>`,
    nova: `<circle cx="50" cy="42" r="14" fill="${c.ice}"/><path d="M50 6 L50 24 M50 60 L50 76 M14 42 L32 42 M68 42 L86 42 M24 16 L37 29 M63 55 L76 68 M76 16 L63 29 M37 55 L24 68" stroke="${c.b}" stroke-width="4.4" stroke-linecap="round"/>`,
    djinn: `<path d="M50 66 Q38 52 46 40 Q34 42 32 28 Q44 30 48 18 Q56 26 62 24 Q58 34 62 42 Q66 58 50 66Z" fill="${c.b}"/><circle cx="50" cy="34" r="6" fill="${c.ice}"/><path d="M60 10 L50 24 L58 24 L52 36 L66 20 L58 20Z" fill="${c.g}"/>`,
    oath: `<path d="M50 8 L64 16 L64 44 Q64 60 50 70 Q36 60 36 44 L36 16Z" fill="#8a8175"/><rect x="41" y="30" width="18" height="5" rx="2" fill="${c.d}"/><path d="M50 40 L50 64 M42 48 L58 48" stroke="${c.r}" stroke-width="4"/><circle cx="44" cy="33" r="2.4" fill="${c.r}"/><circle cx="56" cy="33" r="2.4" fill="${c.r}"/>`,
    thorntitan: `<rect x="40" y="36" width="20" height="30" rx="6" fill="#5b4632"/><circle cx="50" cy="26" r="18" fill="#3f9e4d"/><path d="M34 16 L28 4 L42 12Z" fill="${c.d}"/><path d="M66 16 L72 4 L58 12Z" fill="${c.d}"/><path d="M30 44 L16 38 M70 44 L84 38 M36 60 L24 70 M64 60 L76 70" stroke="${c.d}" stroke-width="5"/><circle cx="44" cy="25" r="2.6" fill="${c.g}"/><circle cx="56" cy="25" r="2.6" fill="${c.g}"/>`,
    pact: `<path d="M24 62 L28 22 L44 38 L50 16 L56 38 L72 22 L76 62Z" fill="#6b1226" stroke="${c.r}" stroke-width="2"/><path d="M50 44 Q58 54 50 64 Q42 54 50 44Z" fill="${c.r}"/><path d="M30 70 L70 70" stroke="${c.g}" stroke-width="3"/>`,
    frostdragon: `<path d="M50 62 Q34 48 38 30 Q24 30 14 16 Q34 16 44 26 Q48 14 58 10 Q56 22 62 28 Q76 20 88 24 Q76 34 66 38 Q68 54 50 62Z" fill="${c.ice}"/><circle cx="52" cy="34" r="5" fill="${c.b}"/><path d="M44 56 Q50 62 58 56" stroke="${c.w}" stroke-width="2.6" fill="none"/><path d="M20 60 L26 66 M80 60 L74 66" stroke="${c.b}" stroke-width="3"/>`,
    curse: `<path d="M50 12 Q66 30 64 48 Q62 64 50 70 Q38 64 36 48 Q34 30 50 12Z" fill="#6b21a8"/><circle cx="44" cy="42" r="3.4" fill="${c.w}"/><circle cx="56" cy="42" r="3.4" fill="${c.w}"/><path d="M42 58 Q50 52 58 58" stroke="${c.w}" stroke-width="3" fill="none"/>`,
    shade: `<path d="M50 10 Q72 24 70 50 L62 72 L38 72 L30 50 Q28 24 50 10Z" fill="#3d3d4d"/><circle cx="50" cy="38" r="13" fill="#23232e"/><circle cx="45" cy="36" r="2.6" fill="${c.ice}"/><circle cx="55" cy="36" r="2.6" fill="${c.ice}"/><path d="M42 52 Q50 58 58 52" stroke="${c.ice}" stroke-width="2.6" fill="none"/>`,
    swap: `<path d="M26 30 Q44 16 62 26" stroke="${c.g}" stroke-width="5" fill="none"/><path d="M62 26 L52 22 L56 34Z" fill="${c.g}"/><path d="M74 52 Q56 66 38 56" stroke="${c.b}" stroke-width="5" fill="none"/><path d="M38 56 L48 60 L44 48Z" fill="${c.b}"/><circle cx="28" cy="28" r="7" fill="${c.r}"/><circle cx="72" cy="54" r="7" fill="${c.gr}"/>`,
    recall: `<path d="M50 68 Q28 50 34 26 Q20 34 14 20 Q32 18 40 6 Q46 20 50 26 Q54 20 60 6 Q68 18 86 20 Q80 34 66 26 Q72 50 50 68Z" fill="${c.o}"/><circle cx="50" cy="38" r="8" fill="${c.g}"/><path d="M50 52 L50 66 M42 60 L50 68 L58 60" stroke="${c.w}" stroke-width="3.4" fill="none"/>`,
  };
  return `<svg viewBox="0 0 100 80" aria-hidden="true"><rect width="100" height="80" fill="${ART_BG[key] || '#2e1d33'}"/>${A[key] || A.flame}</svg>`;
}
function faceSVG(key) {
  const eye = (x, y, col) => `<circle cx="${x}" cy="${y}" r="3.2" fill="${col}"/>`;
  const F = {
    knight: `<rect width="100" height="100" fill="#2c2f3a"/><path d="M50 12 L70 24 L70 54 Q70 76 50 88 Q30 76 30 54 L30 24Z" fill="#9aa3b5"/><rect x="38" y="42" width="24" height="6" rx="3" fill="#171019"/><path d="M50 12 L50 34" stroke="#e5484d" stroke-width="5"/>${eye(44,45,'#ffb02e')}${eye(56,45,'#ffb02e')}`,
    oraclehero: `<rect width="100" height="100" fill="#12333d"/><path d="M50 6 Q78 26 74 60 L66 94 L34 94 L26 60 Q22 26 50 6Z" fill="#1d5a6b"/><circle cx="50" cy="44" r="17" fill="#cfe8dd"/>${eye(44,42,'#57a7ff')}${eye(56,42,'#57a7ff')}<path d="M50 12 L53 20 L50 17 L47 20Z" fill="#e8b64c"/><path d="M44 58 Q50 54 56 58" stroke="#1d5a6b" stroke-width="3" fill="none"/>`,
    wardenhero: `<rect width="100" height="100" fill="#1c3319"/><circle cx="50" cy="46" r="24" fill="#4ade80"/><circle cx="32" cy="34" r="12" fill="#3f9e4d"/><circle cx="68" cy="34" r="12" fill="#3f9e4d"/><path d="M28 30 Q14 20 12 34 M72 30 Q86 20 88 34" stroke="#4ade80" stroke-width="5" fill="none"/>${eye(42,44,'#171019')}${eye(58,44,'#171019')}<path d="M42 60 Q50 66 58 60" stroke="#171019" stroke-width="3" fill="none"/>`,
    rascal: `<rect width="100" height="100" fill="#4a1f1f"/><circle cx="50" cy="52" r="26" fill="#e25822"/><path d="M30 36 L20 16 L40 28Z" fill="#e8b64c"/><path d="M70 36 L80 16 L60 28Z" fill="#e8b64c"/>${eye(41,48,'#fff')}${eye(59,48,'#fff')}<path d="M40 64 Q50 72 60 64" stroke="#fff" stroke-width="3" fill="none"/>`,
    hexer: `<rect width="100" height="100" fill="#12333d"/><path d="M50 6 Q78 26 74 60 L66 94 L34 94 L26 60 Q22 26 50 6Z" fill="#1d5a6b"/><circle cx="50" cy="44" r="17" fill="#cfe8dd"/>${eye(44,42,'#57a7ff')}${eye(56,42,'#57a7ff')}<path d="M44 56 Q50 52 56 56" stroke="#1d5a6b" stroke-width="3" fill="none"/>`,
    warden: `<rect width="100" height="100" fill="#1c3319"/><circle cx="50" cy="46" r="24" fill="#4ade80"/><circle cx="32" cy="34" r="12" fill="#3f9e4d"/><circle cx="68" cy="34" r="12" fill="#3f9e4d"/>${eye(42,44,'#171019')}${eye(58,44,'#171019')}<path d="M42 60 Q50 66 58 60" stroke="#171019" stroke-width="3" fill="none"/>`,
    cutpurse: `<rect width="100" height="100" fill="#241a44"/><path d="M50 8 Q74 22 72 52 L64 92 L36 92 L28 52 Q26 22 50 8Z" fill="#3b2a6b"/><circle cx="50" cy="42" r="16" fill="#e8dcc8"/><rect x="34" y="34" width="32" height="9" rx="4" fill="#171019"/>${eye(43,38,'#e8b64c')}${eye(57,38,'#e8b64c')}`,
    sleet: `<rect width="100" height="100" fill="#12303d"/><path d="M50 6 Q78 26 74 60 L66 94 L34 94 L26 60 Q22 26 50 6Z" fill="#2a5a7a"/><circle cx="50" cy="44" r="17" fill="#e0f2fe"/>${eye(44,42,'#0369a1')}${eye(56,42,'#0369a1')}<path d="M50 10 L50 22 M44 13 L56 19 M56 13 L44 19" stroke="#bae6fd" stroke-width="2.6"/><path d="M44 58 L56 58" stroke="#0369a1" stroke-width="3"/>`,
    cantor: `<rect width="100" height="100" fill="#3d1220"/><path d="M50 6 Q78 26 74 60 L66 94 L34 94 L26 60 Q22 26 50 6Z" fill="#6b1226"/><circle cx="50" cy="44" r="17" fill="#e8cfc8"/>${eye(44,42,'#e5484d')}${eye(56,42,'#e5484d')}<ellipse cx="50" cy="56" rx="4" ry="6" fill="#6b1226"/>`,
    queen: `<rect width="100" height="100" fill="#33182e"/><circle cx="50" cy="50" r="25" fill="#b26bff"/><path d="M32 32 L24 14 L42 24Z" fill="#e8b64c"/><path d="M68 32 L76 14 L58 24Z" fill="#e8b64c"/>${eye(42,47,'#fff')}${eye(58,47,'#fff')}<circle cx="50" cy="62" r="4" fill="#e5484d"/>`,
    duelist: `<rect width="100" height="100" fill="#23232e"/><path d="M50 10 Q72 24 70 50 L62 88 L38 88 L30 50 Q28 24 50 10Z" fill="#3d3d4d"/><circle cx="50" cy="42" r="16" fill="#23232e"/>${eye(44,40,'#bae6fd')}${eye(56,40,'#bae6fd')}<path d="M42 56 Q50 62 58 56" stroke="#bae6fd" stroke-width="2.6" fill="none"/><path d="M50 14 L50 28" stroke="#bae6fd" stroke-width="2.4"/>`,
    mother: `<rect width="100" height="100" fill="#1f3320"/><circle cx="50" cy="48" r="24" fill="#8fce6e"/><path d="M28 30 Q14 20 12 34 M72 30 Q86 20 88 34" stroke="#4ade80" stroke-width="5" fill="none"/>${eye(42,45,'#b26bff')}${eye(58,45,'#b26bff')}<path d="M42 62 L47 68 L50 62 L53 68 L58 62" fill="#fff"/>`,
    herald: `<rect width="100" height="100" fill="#1d2440"/><path d="M50 8 Q74 22 72 52 L64 92 L36 92 L28 52 Q26 22 50 8Z" fill="#2a3a6b"/><circle cx="50" cy="42" r="16" fill="#dbeafe"/>${eye(44,40,'#1d4ed8')}${eye(56,40,'#1d4ed8')}<path d="M54 12 L44 28 L52 28 L47 40 L60 24 L52 24Z" fill="#e8b64c"/>`,
    revenant: `<rect width="100" height="100" fill="#2a2410"/><circle cx="50" cy="50" r="24" fill="#e8dcc8"/><circle cx="41" cy="46" r="5" fill="#171019"/><circle cx="59" cy="46" r="5" fill="#171019"/>${eye(41,46,'#57a7ff')}${eye(59,46,'#57a7ff')}<path d="M40 66 L60 66 M45 66 L45 72 M52 66 L52 72 M58 66 L58 72" stroke="#171019" stroke-width="2.4"/><path d="M28 30 L36 16 L46 26 L50 12 L54 26 L64 16 L72 30Z" fill="#e8b64c"/>`,
    captain: `<rect width="100" height="100" fill="#43200f"/><circle cx="50" cy="52" r="24" fill="#c97b4a"/><path d="M26 40 Q50 18 74 40 L74 30 Q50 8 26 30Z" fill="#e25822"/>${eye(42,50,'#171019')}${eye(58,50,'#171019')}<path d="M38 68 Q50 60 62 68" stroke="#171019" stroke-width="4" fill="none"/>`,
    hulk: `<rect width="100" height="100" fill="#1c3319"/><circle cx="50" cy="50" r="27" fill="#3f9e4d"/><path d="M30 32 L20 14 L40 24Z" fill="#241a12"/><path d="M70 32 L80 14 L60 24Z" fill="#241a12"/><path d="M24 52 L10 46 M76 52 L90 46" stroke="#241a12" stroke-width="6"/>${eye(42,47,'#e8b64c')}${eye(58,47,'#e8b64c')}<path d="M40 64 L46 70 L50 64 L54 70 L60 64" fill="#fff"/>`,
    saint: `<rect width="100" height="100" fill="#23232e"/><path d="M50 4 Q80 20 76 56 L68 96 L32 96 L24 56 Q20 20 50 4Z" fill="#3d3d4d"/><circle cx="50" cy="40" r="16" fill="#e8e2d4"/><circle cx="44" cy="38" r="2.6" fill="#171019"/><circle cx="56" cy="38" r="2.6" fill="#171019"/><ellipse cx="50" cy="52" rx="4" ry="6" fill="#171019"/><circle cx="50" cy="16" r="7" fill="none" stroke="#e8b64c" stroke-width="3"/>`,
    sovereign: `<rect width="100" height="100" fill="#33141f"/><path d="M24 34 L32 12 L44 26 L50 8 L56 26 L68 12 L76 34Z" fill="#e8b64c"/><circle cx="50" cy="56" r="24" fill="#5a2436"/>${eye(42,52,'#ffb02e')}${eye(58,52,'#ffb02e')}<path d="M40 70 Q50 64 60 70" stroke="#ffb02e" stroke-width="3" fill="none"/><path d="M34 40 L42 46 M66 40 L58 46" stroke="#ffb02e" stroke-width="3"/>`,
  };
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${F[key] || F.knight}</svg>`;
}
const BACK_SVG = `<svg viewBox="0 0 100 80" aria-hidden="true"><path d="M50 10 Q64 32 62 48 Q60 64 50 70 Q40 64 38 48 Q36 32 50 10Z" fill="#e8b64c"/><circle cx="50" cy="46" r="7" fill="#e25822"/></svg>`;

// ---------------- run state ----------------
let R = null; // run
let B = null; // battle
let diffKey = 'normal';
let uidSeq = 1;
const mkInst = (def) => ({ uid: uidSeq++, def, atkMod: 0, hpMod: 0, costMod: 0 });
const defOf = (inst) => CARDS[inst.def];
const costOf = (inst) => Math.max(0, defOf(inst).cost + inst.costMod);
const maxHpOf = (inst) => defOf(inst).hp + inst.hpMod;
const kwOf = (cr) => defOf(cr.inst).kw || [];
const thornsOf = (cr) => (defOf(cr.inst).thorns || 0) + (cr.thornsBuff || 0);
function atkOf(cr, side) {
  if (cr.atkOverride != null) return cr.atkOverride + (cr.buffAtk || 0);
  let a = defOf(cr.inst).atk + cr.inst.atkMod + (cr.buffAtk || 0);
  const board = side === 'you' ? B.pBoard : B.eBoard;
  if (side === 'you' && R.relics.includes('drum') && board.length >= 3) a += 1;
  if (side === 'foe' && B.enraged) a += 1;
  if (side === 'foe') a += B.foeAtkBonus || 0;
  return Math.max(0, a);
}
const powerCost = () => Math.max(0, HEROES[R.hero].power.cost - (R.relics.includes('standard') ? 1 : 0));

function newRun() {
  rng = mulberry32(seed);
  const hero = HEROES[heroKey];
  const storyBonus = diffKey === 'story' ? 5 : 0;
  R = { hp: hero.hp + storyBonus, maxHp: hero.hp + storyBonus, hero: heroKey, deck: hero.starter.map(mkInst), relics: [], floor: 0,
    diff: diffKey, embers: 12, endless: false, wonOnce: false, seenEvents: [],
    stats: { battles: 0, elites: 0, dmgDealt: 0, dmgTaken: 0, drafted: 0, turns: 0, rests: 0, embersEarned: 0, powers: 0, cardsPlayed: 0 },
    dmgByCard: {}, featherUsed: false, over: false, path: [], coachStep: null, metaCounted: false };
  showScreen('map');
  nextFloor();
}

function floorChoices(floor) {
  if (floor === 5 || floor === 10) return [{ type: 'boss', enemy: FLOOR_ENEMIES[floor][0] }];
  if (R.endless) {
    const pool = ['pip', 'mira', 'nyx', 'sleet', 'cantor', 'thorns', 'herald', 'revenant', 'pyre'];
    const opts = [{ type: 'battle', enemy: pick(pool) }, { type: 'elite', enemy: pick(['veska', 'corvin', 'duelist', 'hulk']) }];
    if (rng() < 0.5) opts.push({ type: pick(['rest', 'shop', 'shrine']) });
    return shuffle(opts);
  }
  const opts = [{ type: 'battle', enemy: pick(FLOOR_ENEMIES[floor]) }];
  const second = () => {
    const roll = rng();
    if (floor >= 2 && ELITE_ENEMIES[floor] && roll < 0.30) return { type: 'elite', enemy: ELITE_ENEMIES[floor] };
    if (roll < 0.50) return { type: 'rest' };
    if (roll < 0.65) return { type: 'shrine' };
    if (roll < 0.82) return { type: 'shop' };
    return { type: 'event' };
  };
  opts.push(second());
  if (floor >= 4 && rng() < 0.35) {
    const third = { type: pick(['rest', 'shrine', 'shop', 'event']) };
    if (!opts.some((o) => o.type === third.type)) opts.push(third);
  }
  // Fair landings before bosses: floor 4 always offers a way to recover or
  // power up, and floor 9 always has a Rest before the Sovereign.
  if (floor === 4 && !opts.some((o) => ['rest', 'shrine', 'shop'].includes(o.type))) opts.push({ type: 'rest' });
  if (floor === 9 && !opts.some((o) => o.type === 'rest')) opts.push({ type: 'rest' });
  return shuffle(opts);
}

function nextFloor() {
  R.floor++;
  if (R.floor > MAX_FLOOR && !R.endless) { endRun(true); return; }
  R.choices = floorChoices(R.floor);
  renderMap();
}

function renderMap() {
  showScreen('map');
  $('maptitle').textContent = R.endless ? `The Endless Ash — Floor ${R.floor}` : R.floor === 10 ? 'The Sovereign Awaits' : 'The Burning Tower';
  $('mapsub').textContent = `${R.endless ? `Endless floor ${R.floor}` : `Floor ${R.floor} of ${MAX_FLOOR}`} — choose your path upward. HP ${R.hp}/${R.maxHp} · Deck ${R.deck.length} cards · 🪙 ${R.embers} embers` +
    (R.floor === 1 && R.stats.battles === 0 ? '  New climber? Start with the Battle — every win drafts a card and makes you stronger.' : '') +
    (R.floor === 4 ? '  The Hollow Saint waits on floor 5 — rest, forge or shop now if you need strength.' : '') +
    (R.floor === 9 ? '  The Ashen Sovereign waits on floor 10 — spend your embers, forge your best card.' : '');
  renderTower($('tower'));
  const ch = $('choices'); ch.innerHTML = '';
  const meta = {
    battle: ['⚔', 'Battle', (o) => `Fight ${ENEMIES[o.enemy].name}. Win a draft and embers.`],
    elite: ['💀', 'Elite Battle', (o) => `${ENEMIES[o.enemy].name} — harder, but drafts run rarer and embers richer.`],
    rest: ['🛏', 'Rest', () => 'Heal 12 HP, forge a permanent upgrade, or purge a card from your deck.'],
    shrine: ['🔮', 'Shrine', () => 'Claim a relic, or draft from rare cards.'],
    shop: ['🛒', 'Ember Shop', () => `Spend embers (you have ${R.embers}): buy cards, a relic, healing, or a card removal.`],
    event: ['❓', 'Mystery', () => 'Something waits in the ash. A choice — with consequences.'],
    boss: ['👑', 'Boss Battle', (o) => `${ENEMIES[o.enemy].name}. No way around.`],
  };
  for (const o of R.choices) {
    const [icon, title, desc] = meta[o.type];
    const b = document.createElement('button');
    b.className = 'nodebtn';
    b.innerHTML = `<span class="nic">${icon}</span><span><b>${title}</b><small>${desc(o)}</small></span>`;
    b.addEventListener('click', () => chooseNode(o));
    ch.appendChild(b);
  }
  renderRelics($('maprelics'));
  renderDeckList($('decklist'));
  updateHeader();
}

function renderTower(el) {
  if (!el) return;
  el.innerHTML = '';
  for (let f = 1; f <= MAX_FLOOR; f++) {
    const d = document.createElement('div');
    d.className = 'floor' + (f < R.floor ? ' done' : '') + (f === R.floor ? ' now' : '') + (f === 5 || f === 10 ? ' boss' : '');
    d.innerHTML = `<span class="fnum">${f < R.floor ? '✓' : f}</span><span>${FLOOR_NAMES[f]}<small>${f === 5 || f === 10 ? 'BOSS' : f < R.floor ? 'cleared' : f === R.floor ? 'you are here' : 'above'}</small></span>`;
    el.appendChild(d);
  }
  if (R.endless) {
    const d = document.createElement('div');
    d.className = 'floor now';
    d.innerHTML = `<span class="fnum">♾</span><span>The Endless Ash<small>floor ${R.floor} — how deep can you go?</small></span>`;
    el.appendChild(d);
  }
}

function renderRelics(el) {
  el.innerHTML = R.relics.length ? R.relics.map((r) => `<span class="relic">${RELICS[r].icon} <b>${RELICS[r].name}</b> — ${RELICS[r].text}</span>`).join('') : '<span class="relic">No relics yet — shrines, shops and events grant them.</span>';
}
function renderDeckList(el) {
  el.innerHTML = R.deck.map((i) => `<span class="deckchip r-${defOf(i).rarity}">${defOf(i).name}${i.atkMod || i.hpMod ? ` +${i.atkMod}/+${i.hpMod}` : ''}${i.costMod ? ` (${costOf(i)}⚡)` : ''}</span>`).join('');
}
function updateHeader() {
  if (!R) return;
  $('hpill').innerHTML = `❤ <b>${R.hp}</b>/${R.maxHp}`;
  $('fpill').innerHTML = R.endless ? `Floor <b>${R.floor}</b> ♾` : `Floor <b>${Math.min(R.floor, MAX_FLOOR)}</b>/${MAX_FLOOR}`;
  $('epill').innerHTML = `🪙 <b>${R.embers}</b> embers`;
  $('dpill').innerHTML = `Deck <b>${R.deck.length}</b>`;
}

function chooseNode(o) {
  R.path.push(o.type);
  if (o.type === 'battle' || o.type === 'elite' || o.type === 'boss') startBattle(o.enemy, o.type);
  else if (o.type === 'rest') showRest();
  else if (o.type === 'shrine') showShrine();
  else if (o.type === 'shop') showShop();
  else if (o.type === 'event') showEvent();
}

// ---------------- battle ----------------
function startBattle(enemyKey, nodeType) {
  const ed = ENEMIES[enemyKey];
  let hpMul = DIFF[R.diff].hpMul;
  let foeAtkBonus = (DIFF[R.diff].atkBonus && (nodeType === 'elite' || ed.boss)) ? DIFF[R.diff].atkBonus : 0;
  if (R.endless) { hpMul *= 1 + 0.12 * (R.floor - MAX_FLOOR); foeAtkBonus += Math.floor((R.floor - MAX_FLOOR) / 2); }
  const hp = Math.round(ed.hp * hpMul);
  B = {
    enemy: { ...ed, key: enemyKey, hp, maxHp: hp },
    nodeType, turn: 0, energy: 0, maxEnergy: 0,
    pDeck: shuffle([...R.deck]), pHand: [], pDiscard: [], pExhaust: [], pBoard: [],
    eDeck: shuffle(ed.deck.map(mkInst)), eHand: [], eBoard: [],
    selectedAttacker: null, targeting: null, focusIdx: -1, targetIdx: 0, busy: true,
    playedFirstCreature: false, playedFirstCard: false, enraged: false, over: false, log: '',
    pArmor: 0, eArmor: 0, powerLeft: R.relics.includes('hourglass') ? 2 : 1, mulligan: true, foeAtkBonus,
    bossPhase: 0, history: [], firstEnemySummoned: false,
  };
  R.stats.battles++;
  if (nodeType === 'elite') R.stats.elites++;
  showScreen('battle');
  $('eface').innerHTML = faceSVG(ed.face);
  $('pface').innerHTML = faceSVG(HEROES[R.hero].face);
  $('pname').textContent = `You, the ${HEROES[R.hero].name}`;
  $('ename').textContent = ed.name;
  $('esub').textContent = ed.sub;
  for (let i = 0; i < 5; i++) drawCard('you', true);
  if (R.relics.includes('tidepearl')) drawCard('you', true);
  for (let i = 0; i < 4; i++) drawCard('foe', true);
  if (ed.mirror) {
    const creatures = R.deck.filter((i) => defOf(i).type === 'creature');
    if (creatures.length) {
      const best = creatures.sort((a, b) => (costOf(b) - costOf(a)) || ((defOf(b).atk + defOf(b).hp) - (defOf(a).atk + defOf(a).hp)))[0];
      const shade = summon('foe', mkInst('shade'));
      if (shade) {
        shade.atkOverride = defOf(best).atk + best.atkMod;
        shade.hp = maxHpOf(best); shade.maxHp = maxHpOf(best);
        shade.mirrorOf = defOf(best).name;
      }
    }
  }
  blog(`<b>${ed.name}</b> blocks the stair. ${ed.boss ? 'A boss — watch for phase changes as it weakens.' : ed.mirror ? `Its Mirror Shade wears the shape of your strongest creature.` : 'Reduce their HP to 0. Red tags will show their plans.'}`);
  sfx('battle');
  coachStart();
  renderBattle();
  setTimeout(() => playerTurnStart(true), FAST ? 60 : 650);
}

function drawCard(side, silent) {
  let deck = side === 'you' ? B.pDeck : B.eDeck;
  const hand = side === 'you' ? B.pHand : B.eHand;
  if (deck.length === 0) {
    if (side === 'you' && B.pDiscard.length) { B.pDeck = shuffle(B.pDiscard); B.pDiscard = []; deck = B.pDeck; }
    else return null;
  }
  if (hand.length >= 8) return null;
  const c = deck.pop();
  hand.push(c);
  if (!silent) sfx('draw');
  return c;
}
function drawN(side, n) { for (let i = 0; i < n; i++) drawCard(side); }

function energyForTurn(turn) { return Math.min(3 + Math.floor((turn - 1) / 2), 6); }

function playerTurnStart(first) {
  if (!B || B.over) return;
  B.turn++;
  R.stats.turns++;
  B.maxEnergy = energyForTurn(B.turn) + (first && R.relics.includes('pockets') ? 1 : 0);
  B.energy = B.maxEnergy;
  B.playedFirstCreature = false;
  B.powerLeft = R.relics.includes('hourglass') ? 2 : 1;
  for (const cr of B.pBoard) cr.ready = true;
  if (!first) { drawCard('you'); B.mulligan = false; }
  declareIntents();
  B.busy = false;
  showTurnBanner(`YOUR TURN — ${B.turn}`);
  blog(`Turn ${B.turn} — <b>${B.energy} energy</b>. Play cards, use your hero power, attack, then end your turn.`);
  renderBattle();
}

function summon(side, inst, opts = {}) {
  const board = side === 'you' ? B.pBoard : B.eBoard;
  if (board.length >= 4) return null;
  const cr = { inst, hp: maxHpOf(inst), maxHp: maxHpOf(inst), ready: !!opts.rush || kwOf({ inst }).includes('Rush'),
    wardUsed: false, buffAtk: 0, buffHp: 0, thornsBuff: 0, stunned: false, justPlayed: true, intent: null, atkOverride: null };
  if (side === 'you' && !B.playedFirstCreature && R.relics.includes('boots')) cr.ready = true;
  if (side === 'foe' && !B.firstEnemySummoned) {
    B.firstEnemySummoned = true;
    if (R.relics.includes('frostsigil')) cr.stunned = true;
  }
  board.push(cr);
  return cr;
}

function boardOf(side) { return side === 'you' ? B.pBoard : B.eBoard; }
function guardsOf(side) { return boardOf(side).filter((c) => kwOf(c).includes('Guard')); }

// Enemy intent: what each ready enemy creature will do on its turn, given
// the current board. Re-declared at your turn start and whenever the board
// changes under it (a Guard appears, a target dies, a stun lands).
function declareIntents() {
  if (!B) return;
  for (const cr of B.eBoard) {
    if (cr.stunned) { cr.intent = { kind: 'stun' }; continue; }
    if (!cr.ready || atkOf(cr, 'foe') <= 0) { cr.intent = { kind: 'idle' }; continue; }
    cr.intent = aiChooseAttackTarget(cr);
  }
}
function aiChooseAttackTarget(cr) {
  const g = guardsOf('you');
  if (g.length) return { kind: 'cr', cr: [...g].sort((a, b) => a.hp - b.hp)[0] };
  const style = B.enemy.style;
  const dmg = atkOf(cr, 'foe') + (kwOf(cr).includes('Venom') ? 2 : 0);
  const trades = B.pBoard.filter((c) => dmg >= c.hp && (atkOf(c, 'you') >= 2 || cr.hp > atkOf(c, 'you')));
  if (style === 'aggro') {
    const bigThreat = B.pBoard.filter((c) => dmg >= c.hp && atkOf(c, 'you') >= 4).sort((a, b) => atkOf(b, 'you') - atkOf(a, 'you'))[0];
    if (bigThreat) return { kind: 'cr', cr: bigThreat };
    return { kind: 'hero' };
  }
  if (style === 'boss' && R.hp + B.pArmor <= 9) return { kind: 'hero' };
  if (trades.length) return { kind: 'cr', cr: [...trades].sort((a, b) => atkOf(b, 'you') - atkOf(a, 'you'))[0] };
  return { kind: 'hero' };
}

function validTargetsForAttack() {
  const g = guardsOf('foe');
  return g.length ? g.map((c) => ({ side: 'foe', cr: c })) : [...B.eBoard.map((c) => ({ side: 'foe', cr: c })), { side: 'foe', hero: true }];
}
function validTargetsAny() {
  return [{ side: 'foe', hero: true }, { side: 'you', hero: true },
    ...B.eBoard.map((c) => ({ side: 'foe', cr: c })), ...B.pBoard.map((c) => ({ side: 'you', cr: c }))];
}
function validTargetsFor(tkind) {
  if (tkind === 'any') return validTargetsAny();
  if (tkind === 'enemyCreature') return B.eBoard.map((c) => ({ side: 'foe', cr: c }));
  if (tkind === 'friendlyCreature') return B.pBoard.map((c) => ({ side: 'you', cr: c }));
  if (tkind === 'creature') return [...B.eBoard.map((c) => ({ side: 'foe', cr: c })), ...B.pBoard.map((c) => ({ side: 'you', cr: c }))];
  return validTargetsForAttack();
}
const TARGET_HINT = {
  any: 'any target', enemyCreature: 'an enemy creature', friendlyCreature: 'a friendly creature', creature: 'a creature',
};

function effCost(inst) {
  if (R.relics.includes('mirror') && !B.playedFirstCard) return 0;
  return costOf(inst);
}

async function playFromHand(idx) {
  if (!B || B.busy || B.over) return;
  const inst = B.pHand[idx];
  if (!inst || effCost(inst) > B.energy) return;
  const d = defOf(inst);
  if (d.type === 'creature' && B.pBoard.length >= 4) { blog('Your board is full (4 creatures).'); return; }
  if (d.type === 'spell' && d.target) {
    if (!validTargetsFor(d.target).length) { blog(`<b>${d.name}</b> has no valid target right now.`); return; }
    B.targeting = { kind: 'spell', idx, tkind: d.target };
    B.targetIdx = 0;
    blog(`Choose ${TARGET_HINT[d.target]} for <b>${d.name}</b>.`);
    renderBattle();
    return;
  }
  await commitPlay(idx, null);
}

async function commitPlay(idx, target) {
  const inst = B.pHand[idx];
  const d = defOf(inst);
  B.busy = true;
  B.energy -= effCost(inst);
  B.playedFirstCard = true;
  B.mulligan = false;
  R.stats.cardsPlayed++;
  B.pHand.splice(idx, 1);
  B.targeting = null;
  sfx('play');
  if (d.type === 'creature') {
    const cr = summon('you', inst);
    B.playedFirstCreature = true;
    blog(`You play <b>${d.name}</b> (${atkOf(cr, 'you')}/${cr.hp}).`);
    renderBattle();
    await wait(320);
    if (d.onPlay) await resolveOnPlay('you', cr, d.onPlay, target);
  } else {
    if (d.exhaust) B.pExhaust.push(inst); else B.pDiscard.push(inst);
    blog(`You cast <b>${d.name}</b>.`);
    renderBattle();
    await resolveSpell('you', inst.def, d, target);
  }
  declareIntents();
  B.busy = false;
  coachAdvance('play');
  renderBattle();
  checkBattleEnd();
}

async function resolveOnPlay(side, cr, op, presetTarget) {
  if (op.mirror) {
    const others = boardOf(side).filter((c) => c !== cr);
    if (others.length) {
      const best = [...others].sort((a, b) => (atkOf(b, side) + b.maxHp) - (atkOf(a, side) + a.maxHp))[0];
      cr.atkOverride = atkOf(best, side);
      cr.hp = best.maxHp; cr.maxHp = best.maxHp;
      blog(`<b>${defOf(cr.inst).name}</b> mirrors <b>${defOf(best.inst).name}</b> — now ${cr.atkOverride}/${cr.maxHp}.`);
      sfx('buff'); renderBattle(); await wait(300);
    } else {
      blog(`<b>${defOf(cr.inst).name}</b> finds nothing to mirror — a humble 1/1.`);
    }
  }
  if (op.draw) { drawN(side, op.draw); renderBattle(); await wait(200); }
  if (op.energy && side === 'you') { B.energy += op.energy; sfx('surge'); renderBattle(); await wait(180); }
  if (op.summon) { for (const t of op.summon) summon(side, mkInst(t)); sfx('summon'); renderBattle(); await wait(260); }
  if (op.healHero) await healHero(side, op.healHero);
  if (op.armor) await gainArmor(side, op.armor);
  if (op.stunAll) {
    const foes = [...boardOf(side === 'you' ? 'foe' : 'you')];
    for (const f of foes) stunCreature(side === 'you' ? 'foe' : 'you', f);
    if (foes.length) { sfx('stun'); renderBattle(); await wait(300); }
  }
  if (op.stun) {
    if (side === 'you' && !presetTarget) {
      if (!B.eBoard.length) { blog('No enemy creature to stun.'); return; }
      B.targeting = { kind: 'onplay-stun', tkind: 'enemyCreature' };
      B.targetIdx = 0;
      blog(`<b>${defOf(cr.inst).name}</b> chills the air — choose an enemy creature to <b>Stun</b>.`);
      B.busy = false;
      renderBattle();
      return;
    }
    const t = presetTarget || aiPickStunTarget();
    if (t && t.cr) { stunCreature(t.side, t.cr); sfx('stun'); renderBattle(); await wait(300); }
  }
  if (op.chain) {
    if (side === 'you' && !presetTarget) {
      if (!B.eBoard.length) { blog('No enemy creature for the chain to strike.'); return; }
      B.targeting = { kind: 'onplay-chain', chain: op.chain, tkind: 'enemyCreature', srcDef: cr.inst.def };
      B.targetIdx = 0;
      blog(`<b>${defOf(cr.inst).name}</b> crackles — choose an enemy creature (${op.chain[0]} damage, ${op.chain[1]} to its hero).`);
      B.busy = false;
      renderBattle();
      return;
    }
    await resolveChain(side, presetTarget || aiPickDamageTarget(side, op.chain[0], true), op.chain, cr.inst.def);
  }
  if (op.dmg) {
    if (side === 'you' && !presetTarget) {
      B.targeting = { kind: 'onplay', dmg: op.dmg, tkind: 'any', srcDef: cr.inst.def };
      B.targetIdx = 0;
      blog(`<b>${defOf(cr.inst).name}</b> strikes — choose a target (${op.dmg} damage).`);
      B.busy = false;
      renderBattle();
      return;
    }
    await damageTarget(presetTarget || aiPickDamageTarget(side, op.dmg), op.dmg, side, cr);
  }
}

async function resolveSpell(side, defKey, d, target) {
  const src = { inst: { def: defKey } };
  if (d.loseHp) {
    if (side === 'you') { R.hp -= d.loseHp; R.stats.dmgTaken += d.loseHp; floatNum($('phero'), `-${d.loseHp}`, '#b26bff'); }
    else B.enemy.hp -= d.loseHp;
    sfx('hit'); renderBattle(); await wait(280);
  }
  if (d.sacrifice && target && target.cr) {
    const victim = target.cr;
    blog(`${side === 'you' ? 'You sacrifice' : B.enemy.name + ' sacrifices'} <b>${defOf(victim.inst).name}</b> to the pyre.`);
    await killCreature(target.side, victim, side);
    await damageTarget({ side: side === 'you' ? 'foe' : 'you', hero: true }, d.sacrifice.heroDmg, side, src);
    if (d.sacrifice.draw) { drawN(side, d.sacrifice.draw); renderBattle(); await wait(200); }
  }
  if (d.swap && target && target.cr) {
    const cr = target.cr;
    const oldAtk = atkOf(cr, target.side), oldHp = cr.hp;
    cr.atkOverride = oldHp - (cr.buffAtk || 0);
    cr.hp = Math.max(1, oldAtk); cr.maxHp = Math.max(1, oldAtk);
    floatNum(elForTarget(target), `${oldAtk}/${oldHp} → ${atkOf(cr, target.side)}/${cr.hp}`, '#b26bff');
    blog(`<b>${defOf(cr.inst).name}</b> swaps soul and sinew: now <b>${atkOf(cr, target.side)}/${cr.hp}</b>.`);
    sfx('wither'); declareIntents(); renderBattle(); await wait(300);
  }
  if (d.recall && side === 'you') {
    const fallen = B.pDiscard.filter((i) => defOf(i).type === 'creature');
    if (fallen.length) {
      const best = [...fallen].sort((a, b) => (costOf(b) - costOf(a)) || ((defOf(b).atk + defOf(b).hp) - (defOf(a).atk + defOf(a).hp)))[0];
      B.pDiscard.splice(B.pDiscard.indexOf(best), 1);
      if (B.pHand.length < 8) { B.pHand.push(best); blog(`<b>${defOf(best).name}</b> returns from the ashes to your hand.`); }
      else { B.pDiscard.push(best); blog('Your hand is full — the fallen stay fallen.'); }
    } else {
      blog('No fallen creature waits in your discard.');
    }
    sfx('revive'); renderBattle(); await wait(280);
  }
  if (d.dmg) await damageTarget(target || aiPickDamageTarget(side, d.dmg), d.dmg, side, src);
  if (d.chain) await resolveChain(side, target || aiPickDamageTarget(side, d.chain[0], true), d.chain, defKey);
  if (d.buffOne && target && target.cr) {
    target.cr.buffAtk += d.buffOne[0]; target.cr.buffHp += d.buffOne[1];
    target.cr.hp += d.buffOne[1]; target.cr.maxHp += d.buffOne[1];
    floatNum(elForTarget(target), `+${d.buffOne[0]}/+${d.buffOne[1]}`, '#4ade80');
    sfx('buff'); renderBattle(); await wait(280);
  }
  if (d.debuffAtk && target && target.cr) {
    target.cr.buffAtk -= d.debuffAtk;
    floatNum(elForTarget(target), `-${d.debuffAtk} ATK`, '#b26bff');
    sfx('wither'); declareIntents(); renderBattle(); await wait(280);
  }
  if (d.aoeEnemy) {
    const foes = [...boardOf(side === 'you' ? 'foe' : 'you')];
    for (const cr of foes) await damageCreature(side === 'you' ? 'foe' : 'you', cr, d.aoeEnemy, side, src);
  }
  if (d.stunAll) {
    const foes = [...boardOf(side === 'you' ? 'foe' : 'you')];
    for (const f of foes) stunCreature(side === 'you' ? 'foe' : 'you', f);
    if (foes.length) { sfx('stun'); declareIntents(); renderBattle(); await wait(300); }
  }
  if (d.armor) await gainArmor(side, d.armor);
  if (d.heal) await healHero(side, d.heal);
  if (d.draw) { drawN(side, d.draw); renderBattle(); await wait(200); }
  if (d.energy && side === 'you') { B.energy += d.energy; sfx('surge'); renderBattle(); await wait(200); }
  if (d.buffAll || d.thornsAll) {
    for (const cr of boardOf(side)) {
      if (d.buffAll) { cr.buffAtk += d.buffAll[0]; cr.buffHp += d.buffAll[1]; cr.hp += d.buffAll[1]; cr.maxHp += d.buffAll[1]; }
      if (d.thornsAll) cr.thornsBuff += d.thornsAll;
    }
    sfx('buff'); renderBattle(); await wait(280);
  }
}

async function resolveChain(side, target, chain, srcDef) {
  if (!target || !target.cr) return;
  const src = { inst: { def: srcDef } };
  await damageCreature(target.side, target.cr, chain[0], side, src);
  await damageTarget({ side: target.side, hero: true }, chain[1], side, src);
}

function stunCreature(side, cr) {
  cr.stunned = true;
  floatNum(elForTarget({ side, cr }), '❄ STUN', '#7dd3fc');
  declareIntents();
}

async function gainArmor(side, n) {
  if (side === 'you') { B.pArmor += n; floatNum($('phero'), `🛡+${n}`, '#57a7ff'); }
  else { B.eArmor += n; floatNum($('ehero'), `🛡+${n}`, '#57a7ff'); }
  sfx('ward'); renderBattle(); await wait(260);
}

async function healHero(side, n) {
  if (side === 'you') { R.hp = Math.min(R.maxHp, R.hp + n); floatNum($('phero'), `+${n}`, '#4ade80'); }
  else { B.enemy.hp = Math.min(B.enemy.maxHp, B.enemy.hp + n); floatNum($('ehero'), `+${n}`, '#4ade80'); }
  sfx('heal'); renderBattle(); await wait(280);
}

function elForTarget(t) {
  if (t.hero) return t.side === 'you' ? $('phero') : $('ehero');
  return document.querySelector(`[data-uid="${t.cr.inst.uid}"]`);
}

function noteDamage(fromSide, src, applied) {
  if (fromSide === 'you' && src && src.inst) {
    R.dmgByCard[src.inst.def] = (R.dmgByCard[src.inst.def] || 0) + applied;
  }
}
async function lifestealHeal(fromSide, src, applied) {
  if (!src || !src.inst || applied <= 0) return;
  if (!(CARDS[src.inst.def].kw || []).includes('Lifesteal')) return;
  const bonus = fromSide === 'you' && R.relics.includes('chalice') ? 1 : 0;
  await healHero(fromSide, applied + bonus);
}

async function damageTarget(t, n, fromSide, src) {
  if (!t || n <= 0) return;
  if (t.hero) {
    let remaining = n;
    if (t.side === 'you') {
      const absorbed = Math.min(B.pArmor, remaining); B.pArmor -= absorbed; remaining -= absorbed;
      R.hp -= remaining; R.stats.dmgTaken += remaining;
      floatNum($('phero'), absorbed ? `🛡-${absorbed}` : `-${remaining}`, absorbed && !remaining ? '#57a7ff' : '#e5484d');
      shakeEl($('phero')); if (remaining >= 5) screenShake();
      burstAt($('phero'), '#e5484d');
    } else {
      const absorbed = Math.min(B.eArmor, remaining); B.eArmor -= absorbed; remaining -= absorbed;
      B.enemy.hp -= remaining; R.stats.dmgDealt += remaining;
      floatNum($('ehero'), absorbed ? `🛡-${absorbed}` : `-${remaining}`, absorbed && !remaining ? '#57a7ff' : '#ffb02e');
      shakeEl($('ehero')); if (remaining >= 5) screenShake();
      burstAt($('ehero'), '#ffb02e');
    }
    noteDamage(fromSide, src, remaining);
    sfx('hit');
    renderBattle();
    await wait(340);
    await lifestealHeal(fromSide, src, remaining);
    await maybeBossPhase();
  } else {
    await damageCreature(t.side, t.cr, n, fromSide, src);
  }
}

async function damageCreature(side, cr, n, fromSide, src) {
  if (!boardOf(side).includes(cr)) return 0;
  if (kwOf(cr).includes('Ward') && !cr.wardUsed) {
    cr.wardUsed = true;
    floatNum(elForTarget({ side, cr }), 'WARD', '#57a7ff');
    sfx('ward');
    renderBattle(); await wait(300);
    return 0;
  }
  cr.hp -= n;
  floatNum(elForTarget({ side, cr }), `-${n}`, side === 'you' ? '#e5484d' : '#ffb02e');
  burstAt(elForTarget({ side, cr }), side === 'you' ? '#e5484d' : '#ffb02e');
  sfx('hit');
  noteDamage(fromSide, src, n);
  renderBattle();
  shakeEl(elForTarget({ side, cr }));
  await wait(320);
  await lifestealHeal(fromSide, src, n);
  if (cr.hp <= 0) await killCreature(side, cr, fromSide);
  return n;
}

async function killCreature(side, cr, fromSide) {
  const el = elForTarget({ side, cr });
  if (el) el.classList.add('die');
  sfx('death');
  await wait(380);
  const board = boardOf(side);
  const i = board.indexOf(cr);
  if (i >= 0) board.splice(i, 1);
  if (side === 'you') B.pDiscard.push(cr.inst);
  declareIntents();
  renderBattle();
  const death = defOf(cr.inst).death;
  if (death) {
    const src = { inst: cr.inst };
    if (death.aoeEnemy) {
      const foes = [...boardOf(side === 'you' ? 'foe' : 'you')];
      for (const f of foes) await damageCreature(side === 'you' ? 'foe' : 'you', f, death.aoeEnemy, side, src);
    }
    if (death.heroDmg) await damageTarget({ side: side === 'you' ? 'foe' : 'you', hero: true }, death.heroDmg, side, src);
  }
}

async function maybeBossPhase() {
  const boss = B.enemy.boss;
  if (!boss || B.enemy.hp <= 0) return;
  const frac = B.enemy.hp / B.enemy.maxHp;
  if (boss === 'saint' && B.bossPhase < 1 && frac <= 0.5) {
    B.bossPhase = 1;
    showBanner("The Saint's Halo flares!", 'It heals, gains armor, and calls another acolyte.');
    sfx('enrage');
    await healHero('foe', 3);
    await gainArmor('foe', 3);
    summon('foe', mkInst('acolyte'));
    declareIntents(); renderBattle();
    await wait(600);
  }
  if (boss === 'sovereign' && B.bossPhase < 1 && frac <= 0.66) {
    B.bossPhase = 1;
    B.enraged = true;
    showBanner('The Sovereign ENRAGES!', 'Its creatures gain +1 Attack — and guards answer the call.');
    sfx('enrage');
    summon('foe', mkInst('ashguard')); summon('foe', mkInst('ashguard'));
    declareIntents(); renderBattle();
    await wait(600);
  }
  if (boss === 'sovereign' && B.bossPhase < 2 && frac <= 0.33) {
    B.bossPhase = 2;
    showBanner('CROWNFALL!', 'A wyrm descends, the Sovereign armors itself, and its court swells with power.');
    sfx('enrage');
    summon('foe', mkInst('wyrm'));
    await gainArmor('foe', 2);
    for (const cr of B.eBoard) { cr.buffAtk += 1; }
    declareIntents(); renderBattle();
    await wait(600);
  }
}

async function attack(attacker, target) {
  B.busy = true;
  B.mulligan = false;
  B.selectedAttacker = null;
  const aEl = elForTarget({ side: 'you', cr: attacker });
  if (aEl) aEl.classList.add('lunge');
  sfx('attack');
  await wait(300);
  const kw = kwOf(attacker);
  let dmg = atkOf(attacker, 'you');
  if (target.cr && kw.includes('Venom')) dmg += 2;
  attacker.ready = false;
  if (target.hero) {
    await damageTarget(target, dmg, 'you', attacker);
  } else {
    const def = target.cr;
    const back = atkOf(def, 'foe');
    const th = thornsOf(def);
    await damageCreature('foe', def, dmg, 'you', attacker);
    if (B.pBoard.includes(attacker)) {
      if (back > 0) await damageCreature('you', attacker, back, 'foe', def);
      if (th > 0 && B.pBoard.includes(attacker)) await damageCreature('you', attacker, th, 'foe', def);
    }
  }
  if (kw.includes('Frenzy') && B.pBoard.includes(attacker)) { attacker.buffAtk += 1; floatNum(elForTarget({ side: 'you', cr: attacker }), '+1 ATK', '#ffb02e'); }
  declareIntents();
  B.busy = false;
  coachAdvance('attack');
  renderBattle();
  checkBattleEnd();
}

async function useHeroPower() {
  if (!B || B.busy || B.over || B.powerLeft <= 0) return;
  const cost = powerCost();
  if (B.energy < cost) return;
  const power = HEROES[R.hero].power;
  if (power.kind === 'dmg') {
    B.targeting = { kind: 'power', dmg: 1, tkind: 'any' };
    B.targetIdx = 0;
    blog(`<b>${power.name}</b> — choose a target (1 damage).`);
    renderBattle();
    return;
  }
  B.busy = true;
  B.energy -= cost;
  B.powerLeft--;
  B.mulligan = false;
  R.stats.powers++;
  sfx('power');
  if (power.kind === 'draw') { drawCard('you'); blog(`<b>${power.name}</b> — you draw a card.`); }
  if (power.kind === 'briar') {
    if (B.pBoard.length >= 4) { blog('Your board is full — no room for a Briar.'); B.energy += cost; B.powerLeft++; B.busy = false; renderBattle(); return; }
    summon('you', mkInst('briar'));
    blog(`<b>${power.name}</b> — a Briar sprouts, thorns first.`);
  }
  declareIntents();
  B.busy = false;
  coachAdvance('power');
  renderBattle();
}

function aiPickDamageTarget(side, dmg, creatureOnly) {
  const mine = boardOf('you');
  const killable = mine.filter((c) => c.hp <= dmg && atkOf(c, 'you') >= 2);
  if (killable.length) return { side: 'you', cr: [...killable].sort((a, b) => atkOf(b, 'you') - atkOf(a, 'you'))[0] };
  if (creatureOnly) {
    if (!mine.length) return null;
    return { side: 'you', cr: [...mine].sort((a, b) => atkOf(b, 'you') - atkOf(a, 'you'))[0] };
  }
  return { side: 'you', hero: true };
}
function aiPickStunTarget() {
  const ready = B.pBoard.filter((c) => c.ready && atkOf(c, 'you') > 0);
  const pool = ready.length ? ready : B.pBoard;
  if (!pool.length) return null;
  return { side: 'you', cr: [...pool].sort((a, b) => atkOf(b, 'you') - atkOf(a, 'you'))[0] };
}
function aiSpellUseful(inst) {
  const d = defOf(inst);
  if (d.sacrifice) return B.eBoard.some((c) => atkOf(c, 'foe') <= 2 || c.hp <= 2);
  if (d.buffOne) return B.eBoard.length > 0;
  if (d.debuffAtk) return B.pBoard.some((c) => atkOf(c, 'you') >= 2);
  if (d.stunAll || d.aoeEnemy) return B.pBoard.length > 0;
  if (d.chain) return B.pBoard.length > 0;
  if (d.loseHp) return B.eHand.length <= 3 && B.enemy.hp > 10;
  if (d.heal && !d.dmg) return B.enemy.hp < B.enemy.maxHp - 3;
  return true;
}

async function enemyTurn() {
  if (!B || B.over) return;
  B.busy = true;
  B.mulligan = false;
  showTurnBanner(`${B.enemy.name.toUpperCase()} — ENEMY TURN`);
  blog(`<b>${B.enemy.name}</b> takes their turn…`);
  renderBattle();
  await wait(500);
  if (B.enemy.boss === 'saint' && B.turn % 3 === 0 && B.eBoard.length < 4) {
    summon('foe', mkInst('acolyte'));
    blog('The Hollow Saint calls another acolyte.');
    sfx('summon'); renderBattle(); await wait(450);
  }
  if (B.enemy.boss === 'sovereign' && B.turn === 3 && B.eBoard.length < 4) {
    summon('foe', mkInst('ashguard'));
    blog('The Sovereign summons an Ash Guard.');
    sfx('summon'); renderBattle(); await wait(450);
  }
  drawCard('foe');
  let energy = energyForTurn(B.turn);
  let guard = 0;
  while (guard++ < 8) {
    const playable = B.eHand.map((inst, i) => ({ inst, i })).filter(({ inst }) => costOf(inst) <= energy);
    if (!playable.length) break;
    const creatures = playable.filter(({ inst }) => defOf(inst).type === 'creature' && B.eBoard.length < 4)
      .sort((a, b) => costOf(b.inst) - costOf(a.inst));
    const spells = playable.filter(({ inst }) => defOf(inst).type === 'spell' && aiSpellUseful(inst));
    let choice = creatures[0] || spells[0];
    if (!choice) break;
    const inst = choice.inst, d = defOf(inst);
    energy -= costOf(inst);
    B.eHand.splice(choice.i, 1);
    sfx('play');
    if (d.type === 'creature') {
      const cr = summon('foe', inst);
      blog(`${B.enemy.name} plays <b>${d.name}</b>.`);
      renderBattle(); await wait(380);
      if (d.onPlay) await resolveOnPlay('foe', cr, d.onPlay, null);
    } else {
      blog(`${B.enemy.name} casts <b>${d.name}</b>.`);
      renderBattle(); await wait(300);
      let target = null;
      if (d.target === 'any') target = aiPickDamageTarget('foe', d.dmg);
      else if (d.target === 'enemyCreature') target = aiPickDamageTarget('foe', (d.chain || [2])[0], true);
      else if (d.target === 'friendlyCreature') {
        if (d.sacrifice) {
          const weak = [...B.eBoard].sort((a, b) => (atkOf(a, 'foe') + a.hp) - (atkOf(b, 'foe') + b.hp))[0];
          target = weak ? { side: 'foe', cr: weak } : null;
        } else if (d.buffOne) {
          const strong = [...B.eBoard].sort((a, b) => atkOf(b, 'foe') - atkOf(a, 'foe'))[0];
          target = strong ? { side: 'foe', cr: strong } : null;
        }
      } else if (d.target === 'creature') target = aiPickDamageTarget('foe', 2, true);
      if (d.debuffAtk) target = aiPickDamageTarget('foe', 0, true);
      await resolveSpell('foe', inst.def, d, target);
    }
    declareIntents();
    if (checkBattleEnd()) return;
  }
  // attacks, following declared intents
  for (const cr of [...B.eBoard]) {
    if (B.over) return;
    if (!B.eBoard.includes(cr)) continue;
    if (cr.stunned) {
      cr.stunned = false;
      floatNum(elForTarget({ side: 'foe', cr }), '❄', '#7dd3fc');
      blog(`<b>${defOf(cr.inst).name}</b> is stunned and cannot attack.`);
      renderBattle(); await wait(340);
      continue;
    }
    if (!cr.ready || atkOf(cr, 'foe') <= 0) continue;
    let target;
    const intent = cr.intent;
    const g = guardsOf('you');
    if (g.length) target = { side: 'you', cr: [...g].sort((a, b) => a.hp - b.hp)[0] };
    else if (intent && intent.kind === 'cr' && B.pBoard.includes(intent.cr)) target = { side: 'you', cr: intent.cr };
    else target = { side: 'you', hero: true };
    const el = elForTarget({ side: 'foe', cr });
    if (el) el.classList.add('lungedown');
    sfx('attack');
    await wait(300);
    cr.ready = false;
    const kw = kwOf(cr);
    let dmg = atkOf(cr, 'foe');
    if (target.cr && kw.includes('Venom')) dmg += 2;
    if (target.hero) {
      await damageTarget(target, dmg, 'foe', cr);
      if (R.relics.includes('thorn') && B.eBoard.includes(cr)) await damageCreature('foe', cr, 1, 'you', null);
    } else {
      const back = atkOf(target.cr, 'you');
      const th = thornsOf(target.cr);
      await damageCreature('you', target.cr, dmg, 'foe', cr);
      if (B.eBoard.includes(cr)) {
        if (back > 0) await damageCreature('foe', cr, back, 'you', target.cr);
        if (th > 0 && B.eBoard.includes(cr)) await damageCreature('foe', cr, th, 'you', target.cr);
      }
    }
    if (kw.includes('Frenzy') && B.eBoard.includes(cr)) cr.buffAtk += 1;
    if (checkBattleEnd()) return;
    renderBattle();
    await wait(240);
  }
  for (const cr of B.eBoard) cr.ready = true;
  renderBattle();
  await wait(300);
  playerTurnStart(false);
}

function checkBattleEnd() {
  if (!B || B.over) return false;
  if (B.enemy.hp <= 0) {
    B.over = true;
    sfx('victory');
    let gain = 8 + R.floor + (B.nodeType === 'elite' ? 12 : 0) + (B.enemy.boss ? 30 : 0);
    if (R.relics.includes('purse')) gain = Math.floor(gain * 1.5);
    R.embers += gain;
    R.stats.embersEarned += gain;
    B.embersGained = gain;
    showBanner(`${B.enemy.name} falls!`, B.enemy.boss === 'sovereign' ? 'The tower is yours.' : `+${gain} embers. Draft your spoils…`);
    R.hp = Math.min(R.maxHp, R.hp + 3);
    if (R.relics.includes('wind')) R.hp = Math.min(R.maxHp, R.hp + 3);
    if (B.nodeType === 'elite' || B.enemy.boss) R.hp = Math.min(R.maxHp, R.hp + 3);
    if (R.diff === 'story') R.hp = Math.min(R.maxHp, R.hp + 3);
    const sovereignDown = B.enemy.boss === 'sovereign';
    setTimeout(() => { hideBanner(); if (sovereignDown && !R.endless) endRun(true); else if (sovereignDown) endRun(true); else showDraft(); }, FAST ? 200 : 1500);
    renderBattle();
    return true;
  }
  if (R.hp <= 0) {
    if (R.relics.includes('feather') && !R.featherUsed) {
      R.featherUsed = true;
      R.hp = 10;
      showBanner('The Phoenix Feather burns!', 'You rise again at 10 HP.');
      sfx('revive');
      setTimeout(hideBanner, 1600);
      renderBattle();
      return false;
    }
    B.over = true;
    sfx('defeat');
    setTimeout(() => endRun(false), FAST ? 150 : 1100);
    renderBattle();
    return true;
  }
  return false;
}

// ---------------- draft / rest / shrine / shop / events / end ----------------
function draftOffers(n, minRarity) {
  const order = { common: 0, rare: 1, epic: 2, legendary: 3 };
  const offers = [];
  let guard = 0;
  while (offers.length < n && guard++ < 60) {
    let pool = DRAFT_POOL;
    if (minRarity) pool = pool.filter((id) => order[CARDS[id].rarity] >= order[minRarity]);
    else {
      const roll = rng() * 100;
      const want = roll < RARITY_W.common ? 'common' : roll < RARITY_W.common + RARITY_W.rare ? 'rare' : roll < RARITY_W.common + RARITY_W.rare + RARITY_W.epic ? 'epic' : 'legendary';
      pool = pool.filter((id) => CARDS[id].rarity === want);
    }
    const id = pick(pool);
    if (!offers.includes(id)) offers.push(id);
  }
  return offers;
}

function renderCurve(el) {
  const counts = {};
  let creatures = 0, spells = 0, costSum = 0;
  for (const i of R.deck) {
    const c = Math.min(costOf(i), 6);
    counts[c] = (counts[c] || 0) + 1;
    costSum += costOf(i);
    if (defOf(i).type === 'creature') creatures++; else spells++;
  }
  const max = Math.max(1, ...Object.values(counts));
  let html = '<div style="font-size:11.5px;color:var(--dim);letter-spacing:1px">YOUR DECK CURVE</div><div class="curve">';
  for (let c = 0; c <= 6; c++) {
    const n = counts[c] || 0;
    html += `<span class="col"><span class="bar" style="height:${3 + (n / max) * 26}px"></span>${c === 6 ? '6+' : c}⚡·${n}</span>`;
  }
  html += `</div><div style="font-size:12px;color:var(--dim)">${creatures} creatures · ${spells} spells · avg cost ${(costSum / R.deck.length).toFixed(1)}</div>`;
  el.innerHTML = html;
}

function showDraft() {
  showScreen('draft');
  const elite = B.nodeType === 'elite' || B.enemy.boss;
  const n = R.relics.includes('coin') ? 4 : 3;
  const offers = draftOffers(n, elite ? 'rare' : null);
  $('drafttitle').textContent = B.enemy.boss ? 'Boss spoils!' : 'Spoils of battle';
  $('draftsub').textContent = `Floor ${R.floor} cleared — ${B.enemy.name} is ash. +${B.embersGained || 0} embers (🪙 ${R.embers}). Choose 1 card to add to your deck, forever.`;
  $('draftrelic').innerHTML = '';
  renderTower($('drafttower'));
  renderCurve($('draftcurve'));
  const row = $('draftrow');
  let draftDone = false;
  let rerolled = false;
  const renderOffers = (offers) => {
    row.innerHTML = '';
    for (const id of offers) {
      const el = cardEl(mkInst(id), {});
      el.addEventListener('click', () => {
        if (draftDone) return;
        draftDone = true;
        R.deck.push(mkInst(id));
        R.stats.drafted++;
        sfx('draft');
        showBanner('Drafted!', `${CARDS[id].name} joins your deck (${R.deck.length} cards).`);
        setTimeout(() => { hideBanner(); nextFloor(); }, FAST ? 120 : 900);
      });
      row.appendChild(el);
    }
  };
  renderOffers(offers);
  const rb = $('rerollbtn');
  if (rb) {
    rb.disabled = R.embers < 5;
    rb.textContent = '🎲 Reroll offers — 5 embers (once)';
    rb.onclick = () => {
      if (draftDone || rerolled || R.embers < 5) return;
      rerolled = true;
      R.embers -= 5;
      sfx('coin');
      renderOffers(draftOffers(n, elite ? 'rare' : null));
      rb.disabled = true;
      rb.textContent = '🎲 Rerolled';
      $('draftsub').textContent = `Floor ${R.floor} cleared — ${B.enemy.name} is ash. +${B.embersGained || 0} embers (🪙 ${R.embers}). Fresh offers — choose 1 card, forever.`;
      updateHeader();
    };
  }
  $('skipbtn').onclick = () => {
    if (draftDone) return;
    draftDone = true;
    R.hp = Math.min(R.maxHp, R.hp + 4);
    sfx('heal');
    nextFloor();
  };
  updateHeader();
}

function healRun(n) { R.hp = Math.min(R.maxHp, R.hp + n); }
function removeFromDeck(inst) {
  const i = R.deck.indexOf(inst);
  if (i >= 0) R.deck.splice(i, 1);
}
function upgradeInst(inst) {
  if (defOf(inst).type === 'creature') { inst.atkMod++; inst.hpMod++; } else inst.costMod--;
}
function gainRandomRelic() {
  const avail = Object.keys(RELICS).filter((r) => !R.relics.includes(r));
  if (!avail.length) return null;
  const rid = pick(avail);
  R.relics.push(rid);
  if (rid === 'heart') { R.maxHp += 4; healRun(4); }
  return rid;
}

function showCardPicker(title, sub, onPick, opts = {}) {
  showScreen('node');
  $('nodetitle').textContent = title;
  $('nodesub').textContent = sub;
  const body = $('nodebody'); body.innerHTML = '';
  const pool = R.deck.filter(opts.filter || (() => true));
  if (!pool.length) {
    body.innerHTML = '<p class="evtext">No card in your deck fits.</p>';
  } else {
    const row = document.createElement('div'); row.className = 'draftrow';
    let picked = false;
    for (const inst of pool) {
      const shown = opts.preview ? opts.preview(inst) : inst;
      const el = cardEl(shown, {});
      el.addEventListener('click', () => { if (picked) return; picked = true; onPick(inst); });
      row.appendChild(el);
    }
    body.appendChild(row);
  }
  if (opts.onCancel) {
    const b = document.createElement('button');
    b.className = 'ghostbtn'; b.textContent = opts.cancelLabel || 'Back';
    b.addEventListener('click', opts.onCancel);
    body.appendChild(b);
  }
  updateHeader();
}

function showRest() {
  showScreen('node');
  $('nodetitle').textContent = '🛏 A Quiet Landing';
  $('nodesub').textContent = `Floor ${R.floor} — the tower breathes. HP ${R.hp}/${R.maxHp} · Deck ${R.deck.length} cards.`;
  const body = $('nodebody'); body.innerHTML = '';
  const row = document.createElement('div');
  row.className = 'draftrow';
  const mk = (icon, title, desc, fn, disabled) => {
    const b = document.createElement('button');
    b.className = 'nodebtn'; b.style.minWidth = '240px'; b.disabled = !!disabled;
    b.innerHTML = `<span class="nic">${icon}</span><span><b>${title}</b><small>${desc}</small></span>`;
    b.addEventListener('click', fn);
    row.appendChild(b);
  };
  mk('❤', 'Rest', `Heal 12 HP (now ${R.hp}/${R.maxHp})`, () => { healRun(12); R.stats.rests++; sfx('heal'); nextFloor(); });
  mk('🔨', 'Forge', 'Upgrade a card forever: creature +1/+1, spell −1 cost', () => {
    showCardPicker('🔨 The Forge', 'Choose a card to upgrade permanently (shown upgraded).', (inst) => {
      upgradeInst(inst);
      sfx('forge');
      showBanner('Forged!', `${defOf(inst).name} is permanently stronger.`);
      setTimeout(() => { hideBanner(); nextFloor(); }, FAST ? 120 : 900);
    }, { preview: (inst) => { const p = { ...inst }; if (defOf(inst).type === 'creature') { p.atkMod++; p.hpMod++; } else p.costMod--; return p; }, onCancel: showRest });
  });
  mk('🗑', 'Purge', 'Remove a card from your deck — thinner decks draw their best cards more often', () => {
    showCardPicker('🗑 Purge', 'Choose a card to remove from your deck forever.', (inst) => {
      removeFromDeck(inst);
      sfx('wither');
      showBanner('Purged!', `${defOf(inst).name} is gone. Your deck is ${R.deck.length} cards.`);
      setTimeout(() => { hideBanner(); nextFloor(); }, FAST ? 120 : 900);
    }, { onCancel: showRest });
  }, R.deck.length <= 5);
  body.appendChild(row);
  updateHeader();
}

function showShrine() {
  showScreen('node');
  $('nodetitle').textContent = '🔮 Shrine of Embers';
  $('nodesub').textContent = `Floor ${R.floor} — old gods, older prices. Choose one blessing.`;
  const body = $('nodebody'); body.innerHTML = '';
  const row = document.createElement('div'); row.className = 'draftrow';
  const avail = Object.keys(RELICS).filter((r) => !R.relics.includes(r));
  if (avail.length) {
    const rid = pick(avail);
    const b = document.createElement('button');
    b.className = 'nodebtn'; b.style.minWidth = '250px';
    b.innerHTML = `<span class="nic">${RELICS[rid].icon}</span><span><b>${RELICS[rid].name}</b><small>Relic — ${RELICS[rid].text}</small></span>`;
    b.addEventListener('click', () => {
      R.relics.push(rid);
      if (rid === 'heart') { R.maxHp += 4; healRun(4); }
      sfx('relic');
      showBanner('Relic claimed!', `${RELICS[rid].name} — ${RELICS[rid].text}`);
      setTimeout(() => { hideBanner(); nextFloor(); }, FAST ? 120 : 1100);
    });
    row.appendChild(b);
  }
  const d = document.createElement('button');
  d.className = 'nodebtn'; d.style.minWidth = '250px';
  d.innerHTML = `<span class="nic">🃏</span><span><b>Rare Draft</b><small>Choose 1 of 3 rare-or-better cards</small></span>`;
  d.addEventListener('click', () => {
    $('nodetitle').textContent = '🔮 The Shrine Offers';
    $('nodesub').textContent = 'Choose 1 card.';
    body.innerHTML = '';
    const r2 = document.createElement('div'); r2.className = 'draftrow';
    let shrineDone = false;
    for (const id of draftOffers(3, 'rare')) {
      const el = cardEl(mkInst(id), {});
      el.addEventListener('click', () => { if (shrineDone) return; shrineDone = true; R.deck.push(mkInst(id)); R.stats.drafted++; sfx('draft'); nextFloor(); });
      r2.appendChild(el);
    }
    body.appendChild(r2);
  });
  row.appendChild(d);
  body.appendChild(row);
  updateHeader();
}

function shopPrice(base) { return R.relics.includes('seal') ? Math.floor(base * 0.7) : base; }
function showShop() {
  const priceByRarity = { common: 10, rare: 16, epic: 24, legendary: 34 };
  const S = {
    cards: draftOffers(3, null).map((id) => ({ id, price: shopPrice(priceByRarity[CARDS[id].rarity]), bought: false })),
    relicId: (() => { const a = Object.keys(RELICS).filter((r) => !R.relics.includes(r)); return a.length ? pick(a) : null; })(),
    removed: false,
  };
  const render = () => {
    showScreen('node');
    $('nodetitle').textContent = '🛒 The Ember Shop';
    $('nodesub').textContent = `Floor ${R.floor} — "Embers for wonders, climber." You have 🪙 ${R.embers} · HP ${R.hp}/${R.maxHp}`;
    const body = $('nodebody'); body.innerHTML = '';
    const row = document.createElement('div'); row.className = 'draftrow';
    for (const item of S.cards) {
      const wrap = document.createElement('div');
      const el = cardEl(mkInst(item.id), {});
      if (item.bought) el.style.opacity = '.35';
      el.addEventListener('click', () => {
        if (item.bought || R.embers < item.price) return;
        R.embers -= item.price; item.bought = true;
        R.deck.push(mkInst(item.id)); R.stats.drafted++;
        sfx('coin'); render();
      });
      const p = document.createElement('div'); p.className = 'price';
      p.textContent = item.bought ? 'SOLD' : `🪙 ${item.price}`;
      wrap.append(el, p);
      row.appendChild(wrap);
    }
    body.appendChild(row);
    const row2 = document.createElement('div'); row2.className = 'draftrow';
    const mkBtn = (html, fn, disabled) => {
      const b = document.createElement('button');
      b.className = 'nodebtn'; b.style.minWidth = '230px'; b.disabled = !!disabled;
      b.innerHTML = html;
      b.addEventListener('click', fn);
      row2.appendChild(b);
    };
    if (S.relicId) {
      const price = shopPrice(30);
      mkBtn(`<span class="nic">${RELICS[S.relicId].icon}</span><span><b>${RELICS[S.relicId].name}</b><small>Relic — ${RELICS[S.relicId].text} · 🪙 ${price}</small></span>`, () => {
        if (R.embers < price) return;
        R.embers -= price;
        R.relics.push(S.relicId);
        if (S.relicId === 'heart') { R.maxHp += 4; healRun(4); }
        S.relicId = null;
        sfx('relic'); render();
      }, R.embers < price);
    }
    const healPrice = shopPrice(8);
    mkBtn(`<span class="nic">❤</span><span><b>Ember Tonic</b><small>Heal 6 HP · 🪙 ${healPrice}</small></span>`, () => {
      if (R.embers < healPrice) return;
      R.embers -= healPrice; healRun(6); sfx('heal'); render();
    }, R.embers < healPrice || R.hp >= R.maxHp);
    const rmPrice = shopPrice(15);
    mkBtn(`<span class="nic">🗑</span><span><b>Card Removal</b><small>Remove a card from your deck · 🪙 ${rmPrice}</small></span>`, () => {
      if (R.embers < rmPrice || S.removed) return;
      showCardPicker('🛒 Card Removal', 'Choose a card to remove from your deck.', (inst) => {
        R.embers -= rmPrice; S.removed = true;
        removeFromDeck(inst);
        sfx('coin'); render();
      }, { onCancel: render });
    }, R.embers < rmPrice || S.removed || R.deck.length <= 5);
    body.appendChild(row2);
    const leave = document.createElement('button');
    leave.className = 'bigbtn'; leave.textContent = 'Leave the shop';
    leave.addEventListener('click', () => nextFloor());
    body.appendChild(leave);
    updateHeader();
  };
  render();
}

const EVENTS = [
  { id: 'fountain', icon: '⛲', title: 'The Cursed Fountain', text: 'Black water bubbles in a basin of bone. It smells of iron and old coins. Your reflection drinks before you do.',
    choices: [
      { label: 'Drink deep', desc: 'Heal 10 HP — but an Ashen Curse joins your deck', run() { healRun(10); R.deck.push(mkInst('curse')); return 'The water is sweet. Something cold settles into your pack… an Ashen Curse.'; } },
      { label: 'Bottle the water', desc: 'Gain an Aegis of Ash card', run() { R.deck.push(mkInst('aegis')); return 'You cork the black water. It sloshes like armor.'; } },
      { label: 'Walk away', desc: 'Nothing happens', run() { return 'The fountain keeps its secrets.'; } } ] },
  { id: 'imp', icon: '😈', title: 'The Gambling Imp', text: '"Five drops of blood, climber! Heads, a relic. Tails, a purse of embers. The imp never loses — but you might win."',
    choices: [
      { label: 'Take the wager', desc: 'Lose 5 HP: 50% a relic, 50% 25 embers', run() { R.hp -= 5; if (rng() < 0.5) { const r = gainRandomRelic(); if (r) return `Heads! The imp grudgingly produces the ${RELICS[r].name}.`; R.embers += 25; return 'Heads — but you own every relic there is. The imp pays 25 embers instead.'; } R.embers += 25; return 'Tails! The imp cackles and tosses you 25 embers.'; } },
      { label: 'Refuse', desc: 'Heal 2 HP — prudence is its own reward', run() { healRun(2); return 'The imp shrugs and vanishes in a puff of soot.'; } } ] },
  { id: 'knight', icon: '⚔', title: 'The Fallen Knight', text: 'A knight in ash-grey armor lies still, an oathblade across his chest. His purse glints. The tower is quiet.',
    choices: [
      { label: 'Take the Oathblade', desc: 'Gain Oathblade Revenant; lose 3 max HP', run() { R.deck.push(mkInst('oathblade')); R.maxHp -= 3; R.hp = Math.min(R.hp, R.maxHp); return 'The blade is heavier than it looks. It remembers its vow — and so, now, do you.'; } },
      { label: 'Bury him', desc: 'Heal 5 HP', run() { healRun(5); return 'You stack the stones yourself. The tower feels, briefly, kind.'; } },
      { label: 'Take his purse', desc: 'Gain 18 embers', run() { R.embers += 18; return '18 embers. He would have wanted you to climb.'; } } ] },
  { id: 'storm', icon: '🌩', title: 'Ember Storm', text: 'A wall of burning wind rolls across the landing. The cards in your pack flutter — eager, or afraid.',
    choices: [
      { label: 'Ride the storm', desc: 'Lose 6 HP; gain 2 random cards', run() { R.hp -= 6; const a = pick(DRAFT_POOL), b = pick(DRAFT_POOL); R.deck.push(mkInst(a), mkInst(b)); return `The storm throws ${CARDS[a].name} and ${CARDS[b].name} into your pack — and you into a wall.`; } },
      { label: 'Channel it', desc: 'Upgrade a random card permanently', run() { const inst = pick(R.deck); upgradeInst(inst); return `Lightning kisses your ${defOf(inst).name}. It will never be the same.`; } },
      { label: 'Shelter', desc: 'Heal 3 HP', run() { healRun(3); return 'You wait out the storm behind a broken statue.'; } } ] },
  { id: 'mirror', icon: '🪞', title: 'The Mirror Pool', text: 'A pool of liquid silver shows your deck reflected — every card twice as bright, twice as tempting.',
    choices: [
      { label: 'Duplicate a card', desc: 'Choose a card: add a copy to your deck', picker: { title: '🪞 The Mirror Pool', sub: 'Choose a card to duplicate.', onPick(inst) { R.deck.push({ uid: uidSeq++, def: inst.def, atkMod: inst.atkMod, hpMod: inst.hpMod, costMod: inst.costMod }); return `The pool gives back a second ${defOf(inst).name}.`; } } },
      { label: 'Shatter the reflection', desc: 'Remove a card; heal 4 HP', picker: { title: '🪞 The Mirror Pool', sub: 'Choose a card to shatter out of your deck.', onPick(inst) { removeFromDeck(inst); healRun(4); return `The ${defOf(inst).name} dissolves into silver mist.`; } } },
      { label: 'Leave it be', desc: 'Nothing happens', run() { return 'Some reflections are best left alone.'; } } ] },
  { id: 'dragon', icon: '🐉', title: 'The Starving Dragon', text: 'A dragon no bigger than a dog blocks the stair, ribs showing. It eyes your pack. It eyes your cards.',
    choices: [
      { label: 'Feed it a card', desc: 'Remove a card from your deck; gain a relic', picker: { title: '🐉 The Starving Dragon', sub: 'Choose a card to feed the dragon.', onPick(inst) { removeFromDeck(inst); const r = gainRandomRelic(); if (r) return `It devours the ${defOf(inst).name} and coughs up the ${RELICS[r].name}.`; R.embers += 20; return `It devours the ${defOf(inst).name} and belches 20 embers.`; } } },
      { label: 'Offer embers', desc: 'Pay 15 embers; gain a random rare-or-better card', can: () => R.embers >= 15, run() { R.embers -= 15; const id = draftOffers(1, 'rare')[0]; R.deck.push(mkInst(id)); return `It trades you a ${CARDS[id].name} from its tiny hoard.`; } },
      { label: 'Flee', desc: 'Lose 3 HP', run() { R.hp -= 3; return 'It nips your heel as you squeeze past.'; } } ] },
  { id: 'library', icon: '📚', title: 'The Ashen Library', text: 'Shelves of books that survived the burning — mostly. One tome whispers in a voice like turning pages.',
    choices: [
      { label: 'Study the whispering tome', desc: 'Gain Deep Study', run() { R.deck.push(mkInst('deepstudy')); return 'The tome teaches you to read faster than fear.'; } },
      { label: 'Burn a curse', desc: 'Remove an Ashen Curse if you carry one; gain 10 embers', run() { const c = R.deck.find((i) => i.def === 'curse'); R.embers += 10; if (c) { removeFromDeck(c); return 'The curse burns blue, then is gone. 10 embers remain.'; } return 'No curse to burn — but the librarian\'s ghost tips you 10 embers anyway.'; } },
      { label: 'Rest among the shelves', desc: 'Heal 4 HP', run() { healRun(4); return 'You nap between histories of the tower. It helps.'; } } ] },
  { id: 'well', icon: '🪣', title: 'The Wishing Well', text: 'A well of black glass, ringed with old coins. A voice from below: "One wish, climber. Choose what you truly want."',
    choices: [
      { label: 'Wish for strength', desc: 'Choose a card: upgrade it twice', picker: { title: '🪣 The Wishing Well', sub: 'Choose a card to upgrade twice, permanently.', onPick(inst) { upgradeInst(inst); upgradeInst(inst); return `The well hums. Your ${defOf(inst).name} comes back twice as strong.`; } } },
      { label: 'Wish for fortune', desc: 'Pay 12 embers: gain a random relic', can: () => R.embers >= 12, run() { R.embers -= 12; const r = gainRandomRelic(); if (r) return `Coins rain upward. The ${RELICS[r].name} lands in your hands.`; R.embers += 30; return 'You own every relic there is — the well returns 30 embers instead.'; } },
      { label: 'Wish for life', desc: 'Heal 8 HP; lose 6 embers', run() { healRun(8); R.embers = Math.max(0, R.embers - 6); return 'Warm water, warm bones. Some of your embers quietly vanish.'; } } ] },
];

function showEvent() {
  let pool = EVENTS.filter((e) => !R.seenEvents.includes(e.id));
  if (!pool.length) { R.seenEvents = []; pool = EVENTS; }
  const ev = pick(pool);
  R.seenEvents.push(ev.id);
  showScreen('node');
  $('nodetitle').textContent = `${ev.icon} ${ev.title}`;
  $('nodesub').textContent = `Floor ${R.floor} — an event. HP ${R.hp}/${R.maxHp} · 🪙 ${R.embers}`;
  const body = $('nodebody'); body.innerHTML = '';
  const p = document.createElement('p'); p.className = 'evtext'; p.textContent = ev.text;
  body.appendChild(p);
  const row = document.createElement('div'); row.className = 'draftrow';
  const finish = (resultText) => {
    sfx('event');
    body.innerHTML = '';
    const rp = document.createElement('p'); rp.className = 'evtext'; rp.textContent = resultText;
    body.appendChild(rp);
    const cont = document.createElement('button');
    cont.className = 'bigbtn'; cont.textContent = 'Climb on';
    cont.addEventListener('click', () => {
      if (R.hp <= 0) {
        if (R.relics.includes('feather') && !R.featherUsed) { R.featherUsed = true; R.hp = 10; showBanner('The Phoenix Feather burns!', 'You rise again at 10 HP.'); setTimeout(() => { hideBanner(); nextFloor(); }, 1200); return; }
        endRun(false); return;
      }
      nextFloor();
    });
    body.appendChild(cont);
    updateHeader();
  };
  for (const ch of ev.choices) {
    const b = document.createElement('button');
    b.className = 'nodebtn'; b.style.minWidth = '250px';
    b.disabled = ch.can ? !ch.can() : false;
    b.innerHTML = `<span><b>${ch.label}</b><small>${ch.desc}</small></span>`;
    b.addEventListener('click', () => {
      if (ch.picker) {
        showCardPicker(ch.picker.title, ch.picker.sub, (inst) => finish(ch.picker.onPick(inst)), { onCancel: () => showEventResume(ev, finish) });
      } else {
        finish(ch.run());
      }
    });
    row.appendChild(b);
  }
  body.appendChild(row);
  updateHeader();
}
function showEventResume(ev, finish) {
  // re-render the same event after backing out of a card picker
  R.seenEvents = R.seenEvents.filter((id) => id !== ev.id);
  showEvent();
}

function endRun(won) {
  R.over = true;
  if (won) R.wonOnce = true;
  showScreen('end');
  const s = R.stats;
  let grade = '—';
  if (won) grade = R.hp >= 20 && s.turns <= 75 ? 'S' : R.hp >= 13 ? 'A' : R.hp >= 7 ? 'B' : 'C';
  $('endtitle').textContent = won ? '👑 Champion of the Ashen Tower' : R.endless ? 'The Endless Ash Claims You' : 'The Tower Keeps You';
  $('endgrade').textContent = won ? grade : R.endless ? String(R.floor) : '✝';
  $('endgrade').style.color = won ? '' : '#e5484d';
  $('endsub').textContent = won
    ? 'The Ashen Sovereign crumbles to cinders. Ten floors climbed, a deck forged in fire — the crown is yours. The Endless Ash awaits, if you dare.'
    : R.endless
      ? `You fell on endless floor ${R.floor}. The tower keeps your deck… but the next climber starts fresh.`
      : `You fell on floor ${R.floor} of ${MAX_FLOOR}. The tower keeps your deck… but the next climber starts fresh.`;
  $('endstats').innerHTML = [
    ['Floors cleared', won ? MAX_FLOOR : R.floor - 1], ['Battles won', s.battles], ['Elites beaten', s.elites],
    ['Cards drafted', s.drafted], ['Damage dealt', s.dmgDealt], ['Embers earned', s.embersEarned],
    ['Turns taken', s.turns], ['Cards played', s.cardsPlayed], ['Hero powers used', s.powers],
  ].map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('');
  const mvp = Object.entries(R.dmgByCard).sort((a, b) => b[1] - a[1])[0];
  $('endmvp').textContent = mvp ? `⭐ MVP card: ${CARDS[mvp[0]].name} — ${mvp[1]} damage dealt this run` : '';
  renderDeckList($('enddeck'));
  const icons = { battle: '⚔', elite: '💀', boss: '👑', rest: '🛏', shrine: '🔮', shop: '🛒', event: '❓' };
  $('endpath').textContent = 'Your path: ' + R.path.map((p) => icons[p] || p).join(' → ');
  $('endlessbtn').classList.toggle('hidden', !won || R.endless);
  // meta (localStorage)
  const meta = loadMeta();
  if (!R.metaCounted) { meta.runs++; if (won) meta.wins++; R.metaCounted = true; }
  if (won) { const order = { S: 4, A: 3, B: 2, C: 1 }; if (!meta.bestGrade || order[grade] > order[meta.bestGrade]) meta.bestGrade = grade; }
  if (R.endless) meta.endlessBest = Math.max(meta.endlessBest || 0, R.floor);
  saveMeta(meta);
  refreshMetaLine();
  updateHeader();
}

// ---------------- meta (localStorage) ----------------
function loadMeta() {
  try { return JSON.parse(localStorage.getItem('aa_meta')) || { runs: 0, wins: 0, bestGrade: '', endlessBest: 0 }; }
  catch { return { runs: 0, wins: 0, bestGrade: '', endlessBest: 0 }; }
}
function saveMeta(m) { try { localStorage.setItem('aa_meta', JSON.stringify(m)); } catch { /* private mode */ } }
function refreshMetaLine() {
  const m = loadMeta();
  $('metaline').textContent = m.runs
    ? `🏆 Runs ${m.runs} · Victories ${m.wins}${m.bestGrade ? ` · Best grade ${m.bestGrade}` : ''}${m.endlessBest ? ` · Endless best: floor ${m.endlessBest}` : ''}`
    : 'No runs yet — the tower awaits its first climber.';
}

// ---------------- coach (first battle) ----------------
function coachStart() {
  if (SHOT || !R || R.stats.battles !== 1) { if (R) R.coachStep = null; return; }
  let done = false;
  try { done = !!localStorage.getItem('aa_coached'); } catch { done = false; }
  R.coachStep = done ? null : 0;
}
function coachAdvance(event) {
  if (!R || R.coachStep == null) return;
  if (event === 'play' && R.coachStep === 0) R.coachStep = 1;
  else if (event === 'attack' && R.coachStep === 1) R.coachStep = 2;
  else if (event === 'power' && R.coachStep === 2) R.coachStep = 3;
  else if (event === 'endturn') { coachDone(); return; }
  renderCoach();
}
function coachDone() {
  if (R) R.coachStep = null;
  try { localStorage.setItem('aa_coached', '1'); } catch { /* ignore */ }
  renderCoach();
}
function renderCoach() {
  const el = $('coach');
  if (!R || R.coachStep == null || !B) { el.classList.add('hidden'); return; }
  const texts = [
    '👋 New here? Click a card in your hand to play it — the number in the corner is its energy cost.',
    'Now click one of your ready creatures (it glows), then an enemy target. Red tags show what enemies will do next.',
    `Try your hero power — ${HEROES[R.hero].power.name} — then press End Turn.`,
    'Last tip: hover any card to inspect it. Red intent tags never lie. Good luck, climber!',
  ];
  el.innerHTML = `${texts[Math.min(R.coachStep, 3)]}<button id="coachskip">Skip tips</button>`;
  el.classList.remove('hidden');
  $('coachskip').addEventListener('click', coachDone);
}

// ---------------- rendering ----------------
function cardEl(inst, opts = {}) {
  const d = defOf(inst);
  const el = document.createElement('div');
  el.className = 'card r-' + d.rarity + (opts.cls ? ' ' + opts.cls : '');
  el.dataset.uid = inst.uid;
  const cost = opts.cost != null ? opts.cost : costOf(inst);
  const kwLabels = [...(d.kw || []), ...(d.thorns ? [`Thorns ${d.thorns}`] : [])];
  const kw = kwLabels.map((k) => `<i>${k.toUpperCase()}</i>`).join('');
  const stats = d.type === 'creature'
    ? `<span class="atk">${opts.atk != null ? opts.atk : d.atk + inst.atkMod}</span><span class="hp${opts.hurt ? ' hurt' : ''}">${opts.hp != null ? opts.hp : maxHpOf(inst)}</span>` : '';
  el.innerHTML = `<span class="cost">${cost}</span><span class="cname">${d.name}</span>` +
    `<span class="art">${artSVG(d.art)}</span><span class="ctext">${d.text}</span>` +
    `<span class="ctype">${d.rarity} ${d.type}</span>${stats}` +
    (kw ? `<span class="kw">${kw}</span>` : '') +
    (opts.ward ? '<span class="wardpip">🛡</span>' : '') +
    (opts.stunned ? '<span class="stunpip">❄</span>' : '') +
    (opts.intentHtml || '');
  el.setAttribute('aria-label', `${d.name}, cost ${cost}${d.type === 'creature' ? `, ${d.atk + inst.atkMod} attack, ${maxHpOf(inst)} health` : ''}`);
  el.addEventListener('mouseenter', () => showInspect(inst, opts.cr));
  el.addEventListener('mouseleave', hideInspect);
  return el;
}

function showInspect(inst, cr) {
  const d = defOf(inst);
  const el = $('inspect');
  const stats = d.type === 'creature'
    ? ` · ${cr ? atkOf(cr, cr.side || 'you') : d.atk + inst.atkMod} ATK / ${cr ? cr.hp : maxHpOf(inst)} HP` : '';
  const gloss = [];
  for (const k of d.kw || []) if (GLOSSARY[k]) gloss.push(`<b>${k}</b> — ${GLOSSARY[k]}`);
  if (d.thorns || (cr && thornsOf(cr))) gloss.push(`<b>Thorns</b> — ${GLOSSARY.Thorns}`);
  if (d.exhaust) gloss.push(`<b>Exhaust</b> — ${GLOSSARY.Exhaust}`);
  if (d.armor || (d.onPlay && d.onPlay.armor)) gloss.push(`<b>Armor</b> — ${GLOSSARY.Armor}`);
  if (d.stunAll || (d.onPlay && (d.onPlay.stun || d.onPlay.stunAll))) gloss.push(`<b>Stun</b> — ${GLOSSARY.Stun}`);
  if (d.swap) gloss.push(`<b>Swap</b> — ${GLOSSARY.Swap}`);
  if (d.recall) gloss.push(`<b>Recall</b> — ${GLOSSARY.Recall}`);
  if (d.onPlay && d.onPlay.mirror) gloss.push(`<b>Mirror</b> — ${GLOSSARY.Mirror}`);
  el.innerHTML = `<h3>${d.name}</h3><div class="imeta">${costOf(inst)} energy · ${d.rarity} ${d.type}${stats}</div>` +
    `<p>${d.text}</p>` + (gloss.length ? `<div class="gloss">${gloss.join('<br>')}</div>` : '');
  el.classList.remove('hidden');
}
function hideInspect() { $('inspect').classList.add('hidden'); }

function blog(html) {
  $('blog').innerHTML = html;
  $('status').textContent = html.replace(/<[^>]+>/g, '');
  if (B) {
    B.history.push(html.replace(/<[^>]+>/g, ''));
    if (B.history.length > 14) B.history.shift();
    const prev = B.history.slice(0, -1).slice(-3);
    $('bloghist').innerHTML = prev.join('<br>');
  }
}

function incomingDamage() {
  let dmg = 0;
  for (const cr of B.eBoard) if (cr.intent && cr.intent.kind === 'hero') dmg += atkOf(cr, 'foe');
  return dmg;
}

function lethalDamage() {
  let dmg = 0;
  for (const cr of B.pBoard) if (cr.ready) dmg += atkOf(cr, 'you');
  let energy = B.energy;
  const spells = B.pHand.filter((i) => defOf(i).type === 'spell' && defOf(i).dmg && defOf(i).target === 'any')
    .sort((a, b) => defOf(b).dmg - defOf(a).dmg);
  for (const s of spells) if (effCost(s) <= energy) { dmg += defOf(s).dmg; energy -= effCost(s); }
  if (HEROES[R.hero].power.kind === 'dmg' && B.powerLeft > 0 && energy >= powerCost()) dmg += 1;
  return dmg;
}

function renderBattle() {
  if (!B) return;
  $('ehpbar').style.width = Math.max(0, (B.enemy.hp / B.enemy.maxHp) * 100) + '%';
  $('ehpnum').textContent = `❤ ${Math.max(0, B.enemy.hp)}/${B.enemy.maxHp}${B.eArmor ? ` · 🛡${B.eArmor}` : ''} · deck ${B.eDeck.length}`;
  $('phpbar').style.width = Math.max(0, (R.hp / R.maxHp) * 100) + '%';
  $('phpnum').textContent = `❤ ${Math.max(0, R.hp)}/${R.maxHp}${B.pArmor ? ` · 🛡${B.pArmor}` : ''} · deck ${B.pDeck.length} · discard ${B.pDiscard.length}${B.pExhaust.length ? ` · exhausted ${B.pExhaust.length}` : ''}`;
  $('psub').textContent = `floor ${R.floor} · ${B.nodeType}${R.relics.length ? ' · ' + R.relics.map((r) => RELICS[r].icon).join(' ') : ''}`;
  $('vstext').textContent = B.busy ? '⚔ clash ⚔' : `⚔ turn ${B.turn} — your move ⚔`;
  const eh = $('ehands'); eh.innerHTML = '';
  B.eHand.forEach(() => { const d = document.createElement('div'); d.className = 'card back'; d.innerHTML = BACK_SVG; eh.appendChild(d); });
  renderBoard($('eboard'), 'foe');
  renderBoard($('pboard'), 'you');
  const targets = currentTargets();
  $('ehero').classList.toggle('targetable', targets.some((t) => t.hero && t.side === 'foe'));
  $('phero').classList.toggle('targetable', targets.some((t) => t.hero && t.side === 'you'));
  // lethal indicator
  const old = $('ehero').querySelector('.lethal');
  if (old) old.remove();
  if (!B.busy && !B.over && B.enemy.hp > 0 && lethalDamage() >= B.enemy.hp + B.eArmor) {
    const chip = document.createElement('span');
    chip.className = 'lethal'; chip.textContent = '☠ LETHAL';
    $('ehero').appendChild(chip);
  }
  const hand = $('hand'); hand.innerHTML = '';
  if (B.focusIdx >= B.pHand.length) B.focusIdx = B.pHand.length - 1;
  B.pHand.forEach((inst, i) => {
    const afford = effCost(inst) <= B.energy && !B.busy && !B.over;
    const el = cardEl(inst, { cost: effCost(inst), cls: (afford ? 'playable' : 'unaffordable') + ' dealt' + (i === B.focusIdx ? ' focused' : '') });
    el.style.animationDelay = (i * 50) + 'ms';
    el.addEventListener('click', () => onHandClick(i));
    hand.appendChild(el);
  });
  $('energybox').innerHTML = '⚡ ' + Array.from({ length: Math.max(B.maxEnergy, B.energy) }, (_, i) => `<span class="orb${i < B.energy ? ' on' : ''}"></span>`).join('') + ` <b>${B.energy}</b>`;
  const power = HEROES[R.hero].power;
  const pb = $('powerbtn');
  pb.textContent = `⚡${powerCost()} ${power.name}${B.powerLeft <= 0 ? ' (used)' : R.relics.includes('hourglass') ? ` ×${B.powerLeft}` : ''}`;
  pb.title = `${power.desc} — ${R.relics.includes('hourglass') ? 'twice' : 'once'} per turn (P)`;
  pb.disabled = B.busy || B.over || B.powerLeft <= 0 || B.energy < powerCost();
  $('mullbtn').classList.toggle('hidden', !(B.mulligan && B.turn === 1 && !B.busy && !B.over));
  const inc = incomingDamage();
  const incEl = $('incomingpill');
  if (incEl) {
    incEl.classList.toggle('hidden', !(inc > 0 && !B.over));
    if (inc > 0) incEl.innerHTML = `⚠ Incoming <b>${inc}</b>${B.pArmor ? ` (armor absorbs ${Math.min(B.pArmor, inc)})` : ''}${inc - B.pArmor >= R.hp ? ' — <b>LETHAL next turn!</b>' : ''}`;
  }
  $('endbtn').disabled = B.busy || B.over;
  renderCoach();
  updateHeader();
}

function intentHtml(cr) {
  const it = cr.intent;
  if (!it) return '';
  if (it.kind === 'stun') return '<span class="intent stun">❄ stunned</span>';
  if (it.kind === 'idle') return '<span class="intent idle">💤 not ready</span>';
  const dmg = atkOf(cr, 'foe') + (it.kind === 'cr' && kwOf(cr).includes('Venom') ? 2 : 0);
  if (it.kind === 'hero') return `<span class="intent">⚔ ${dmg} → YOU</span>`;
  return `<span class="intent">⚔ ${dmg} → ${defOf(it.cr.inst).name}</span>`;
}

function renderBoard(el, side) {
  el.innerHTML = '';
  const board = boardOf(side);
  const targets = currentTargets();
  board.forEach((cr) => {
    cr.side = side;
    const isTarget = targets.some((t) => t.cr === cr);
    const kbT = targets[B.targetIdx || 0];
    const isKb = !!kbT && kbT.cr === cr;
    const isAttacker = B.selectedAttacker === cr;
    const canAttack = side === 'you' && cr.ready && atkOf(cr, 'you') > 0 && !B.busy && !B.over;
    const cel = cardEl(cr.inst, {
      cr, atk: atkOf(cr, side), hp: cr.hp, hurt: cr.hp < cr.maxHp,
      ward: kwOf(cr).includes('Ward') && !cr.wardUsed,
      stunned: cr.stunned,
      intentHtml: side === 'foe' ? intentHtml(cr) : '',
      cls: (isTarget ? 'targetable' : '') + (isAttacker || isKb ? ' selected' : '') + (canAttack ? ' playable' : '') + (cr.stunned ? ' stunned' : ''),
    });
    cel.addEventListener('click', () => onBoardClick(side, cr));
    if (isTarget) cel.addEventListener('mouseenter', () => previewFor({ side, cr }));
    el.appendChild(cel);
  });
  for (let i = board.length; i < 4; i++) {
    const s = document.createElement('div'); s.className = 'slot'; s.textContent = '·'; el.appendChild(s);
  }
}

function currentTargets() {
  if (!B || B.busy || B.over) return [];
  if (B.targeting) return validTargetsFor(B.targeting.tkind || 'any');
  if (B.selectedAttacker) return validTargetsForAttack();
  return [];
}

function previewFor(t) {
  if (!B || B.busy) return;
  const tname = t.hero ? (t.side === 'foe' ? B.enemy.name : 'your hero') : defOf(t.cr.inst).name;
  if (B.selectedAttacker) {
    const att = B.selectedAttacker;
    const kw = kwOf(att);
    let dmg = atkOf(att, 'you');
    if (t.cr && kw.includes('Venom')) dmg += 2;
    if (t.hero) {
      const lethal = dmg >= B.enemy.hp + B.eArmor;
      blog(`<b>${defOf(att.inst).name}</b> hits <b>${tname}</b> for <b>${dmg}</b>${B.eArmor ? ` (${B.eArmor} absorbed by armor)` : ''}${lethal ? ' — <b>LETHAL!</b>' : ''}. Click to attack.`);
    } else {
      const def = t.cr;
      const back = atkOf(def, 'foe');
      const th = thornsOf(def);
      const wardNote = kwOf(def).includes('Ward') && !def.wardUsed ? ' Ward negates the hit!' : '';
      const defDies = !wardNote && dmg >= def.hp;
      const attDies = back + th >= att.hp;
      blog(`<b>${defOf(att.inst).name}</b> (${dmg}) vs <b>${tname}</b> (${back}/${def.hp}): ${defDies ? `${tname} dies` : `${tname} survives at ${def.hp - dmg} HP`}${attDies ? `, ${defOf(att.inst).name} dies to the ${back} back${th ? ` + ${th} thorns` : ''}` : `, ${defOf(att.inst).name} takes ${back}${th ? ` + ${th} thorns` : ''}`}.${wardNote} Click to attack.`);
    }
    return;
  }
  if (B.targeting) {
    const tg = B.targeting;
    if (tg.kind === 'power') { blog(`<b>${HEROES[R.hero].power.name}</b> deals 1 to <b>${tname}</b>. Click to confirm.`); return; }
    if (tg.kind === 'onplay') { blog(`Deal <b>${tg.dmg}</b> to <b>${tname}</b>. Click to confirm.`); return; }
    if (tg.kind === 'onplay-stun') { blog(`<b>Stun</b> ${tname} — it will skip its next attack. Click to confirm.`); return; }
    if (tg.kind === 'onplay-chain') { blog(`Deal <b>${tg.chain[0]}</b> to ${tname} and <b>${tg.chain[1]}</b> to its hero. Click to confirm.`); return; }
    if (tg.kind === 'spell') {
      const d = defOf(B.pHand[tg.idx]);
      let txt = `<b>${d.name}</b> → <b>${tname}</b>`;
      if (d.dmg) txt += `: ${d.dmg} damage${t.cr && d.dmg >= t.cr.hp ? ' — it dies' : ''}`;
      if (d.chain) txt += `: ${d.chain[0]} damage and ${d.chain[1]} to its hero`;
      if (d.buffOne) txt += `: +${d.buffOne[0]}/+${d.buffOne[1]}`;
      if (d.debuffAtk) txt += `: −${d.debuffAtk} Attack`;
      if (d.sacrifice) txt += `: sacrificed for ${d.sacrifice.heroDmg} hero damage`;
      if (d.swap && t.cr) txt += `: becomes ${t.cr.hp}/${Math.max(1, atkOf(t.cr, t.side))}`;
      blog(txt + '. Click to confirm.');
    }
  }
}

function floatNum(el, text, color) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const s = document.createElement('span');
  s.className = 'floatnum';
  s.textContent = text;
  s.style.left = (r.left + r.width / 2 - 14) + 'px';
  s.style.top = (r.top + 6) + 'px';
  s.style.color = color;
  document.body.appendChild(s);
  setTimeout(() => s.remove(), 1050);
}
function shakeEl(el) { if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } }
function screenShake() {
  const app = $('app');
  app.classList.remove('screenshake'); void app.offsetWidth; app.classList.add('screenshake');
  setTimeout(() => app.classList.remove('screenshake'), 360);
}

let bannerTimer = null;
function showBanner(title, sub) {
  const b = $('banner');
  b.innerHTML = `${title}<small>${sub}</small>`;
  b.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(hideBanner, FAST ? 60000 : 1800);
}
function hideBanner() { $('banner').classList.add('hidden'); }
let turnBannerTimer = null;
function showTurnBanner(text) {
  if (FAST) return;
  const b = $('turnbanner');
  b.textContent = text;
  b.classList.remove('hidden');
  clearTimeout(turnBannerTimer);
  turnBannerTimer = setTimeout(() => b.classList.add('hidden'), 950);
}

function showScreen(name) {
  for (const s of ['title', 'map', 'battle', 'draft', 'node', 'end']) $(s).classList.toggle('hidden', s !== name);
  hideInspect();
  window.__game.screen = name;
}

// ---------------- input ----------------
async function onHandClick(i) {
  if (!B || B.busy || B.over) return;
  if (B.targeting) { B.targeting = null; renderBattle(); return; }
  B.selectedAttacker = null;
  B.focusIdx = i;
  await playFromHand(i);
}

async function onBoardClick(side, cr) {
  if (!B || B.busy || B.over) return;
  const targets = currentTargets();
  const t = targets.find((x) => x.cr === cr);
  if (t) { await confirmTarget(t); return; }
  if (side === 'you' && cr.ready && atkOf(cr, 'you') > 0) {
    B.selectedAttacker = B.selectedAttacker === cr ? null : cr;
    B.targetIdx = 0;
    if (B.selectedAttacker) blog(`<b>${defOf(cr.inst).name}</b> ready — choose a target${guardsOf('foe').length ? ' (Guard first!)' : ''}. Hover a target to preview the trade.`);
    renderBattle();
  }
}

async function confirmTarget(t) {
  if (B.targeting) {
    const tg = B.targeting;
    if (tg.kind === 'spell') { await commitPlay(tg.idx, t); return; }
    B.targeting = null;
    B.busy = true;
    if (tg.kind === 'power') {
      B.energy -= powerCost();
      B.powerLeft--;
      B.mulligan = false;
      R.stats.powers++;
      sfx('power');
      await damageTarget(t, tg.dmg, 'you', null);
      B.busy = false;
      coachAdvance('power');
      declareIntents(); renderBattle(); checkBattleEnd();
      return;
    }
    if (tg.kind === 'onplay') {
      await damageTarget(t, tg.dmg, 'you', { inst: { def: tg.srcDef } });
    } else if (tg.kind === 'onplay-stun') {
      stunCreature(t.side, t.cr); sfx('stun');
    } else if (tg.kind === 'onplay-chain') {
      await resolveChain('you', t, tg.chain, tg.srcDef);
    }
    B.busy = false;
    declareIntents(); renderBattle(); checkBattleEnd();
    return;
  }
  if (B.selectedAttacker) await attack(B.selectedAttacker, t);
}

$('ehero').addEventListener('click', async () => { const t = currentTargets().find((x) => x.hero && x.side === 'foe'); if (t) await confirmTarget(t); });
$('phero').addEventListener('click', async () => { const t = currentTargets().find((x) => x.hero && x.side === 'you'); if (t) await confirmTarget(t); });
$('ehero').addEventListener('mouseenter', () => { const t = currentTargets().find((x) => x.hero && x.side === 'foe'); if (t) previewFor(t); });
$('phero').addEventListener('mouseenter', () => { const t = currentTargets().find((x) => x.hero && x.side === 'you'); if (t) previewFor(t); });
$('endbtn').addEventListener('click', () => { if (B && !B.busy && !B.over) { B.selectedAttacker = null; B.targeting = null; coachAdvance('endturn'); enemyTurn(); } });
$('powerbtn').addEventListener('click', () => useHeroPower());
$('mullbtn').addEventListener('click', () => {
  if (!B || !B.mulligan || B.busy) return;
  B.pDeck.push(...B.pHand);
  B.pHand = [];
  shuffle(B.pDeck);
  for (let i = 0; i < 5; i++) drawCard('you', true);
  B.mulligan = false;
  sfx('draw');
  blog('You mulligan — a fresh opening hand.');
  renderBattle();
});
$('startbtn').addEventListener('click', () => { sfx('start'); newRun(); });
$('againbtn').addEventListener('click', () => { seed++; showScreen('title'); refreshMetaLine(); });
$('endlessbtn').addEventListener('click', () => { R.endless = true; R.over = false; nextFloor(); });
$('restartbtn').addEventListener('click', () => { seed++; showScreen('title'); refreshMetaLine(); });
$('helpbtn').addEventListener('click', () => $('help').classList.remove('hidden'));
$('helpclose').addEventListener('click', () => $('help').classList.add('hidden'));
$('deckbtn').addEventListener('click', () => $('decklist').classList.toggle('hidden'));
document.querySelectorAll('#diffrow .diffbtn').forEach((b) => b.addEventListener('click', () => {
  diffKey = b.dataset.diff;
  document.querySelectorAll('#diffrow .diffbtn').forEach((x) => x.classList.toggle('on', x === b));
}));

function buildHeroRow() {
  const row = $('herorow');
  row.innerHTML = '';
  for (const [key, h] of Object.entries(HEROES)) {
    const b = document.createElement('button');
    b.className = 'herocard' + (key === heroKey ? ' on' : '');
    b.dataset.hero = key;
    b.innerHTML = `<span class="hface">${faceSVG(h.face)}</span><span><b class="hn">${h.name}</b>` +
      `<span class="hp2">⚡${h.power.cost} ${h.power.name}: ${h.power.desc} · ❤ ${h.hp}</span>` +
      `<span class="hd">${h.blurb}</span></span>`;
    b.addEventListener('click', () => {
      heroKey = key;
      row.querySelectorAll('.herocard').forEach((x) => x.classList.toggle('on', x.dataset.hero === key));
      sfx('draft');
    });
    row.appendChild(b);
  }
}

document.addEventListener('keydown', async (e) => {
  if (e.key === 'h' || e.key === 'H') { $('help').classList.toggle('hidden'); return; }
  if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
  if (e.key === 'r' || e.key === 'R') { seed++; showScreen('title'); refreshMetaLine(); return; }
  if (!B || B.busy || B.over || $('battle').classList.contains('hidden')) return;
  if (e.key === 'e' || e.key === 'E') { $('endbtn').click(); return; }
  if (e.key === 'p' || e.key === 'P') { await useHeroPower(); return; }
  if (e.key === 'Escape') { B.targeting = null; B.selectedAttacker = null; renderBattle(); return; }
  const targets = currentTargets();
  if (targets.length && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Enter')) {
    e.preventDefault();
    if (e.key === 'Enter') { await confirmTarget(targets[B.targetIdx || 0]); return; }
    B.targetIdx = ((B.targetIdx || 0) + (e.key === 'ArrowRight' ? 1 : -1) + targets.length) % targets.length;
    previewFor(targets[B.targetIdx]);
    renderBattle();
    return;
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    const n = B.pHand.length;
    if (!n) return;
    B.focusIdx = B.focusIdx < 0 ? 0 : (B.focusIdx + (e.key === 'ArrowRight' ? 1 : -1) + n) % n;
    renderBattle();
  } else if (e.key === 'Enter' && B.focusIdx >= 0) {
    await playFromHand(B.focusIdx);
  } else if (/^[1-8]$/.test(e.key)) {
    const i = Number(e.key) - 1;
    if (i < B.pHand.length) await playFromHand(i);
  }
});

// ---------------- audio: original WebAudio synthesis (no files) ----------------
let actx = null, muted = false, ambientNodes = null, musicTimer = null, musicStep = 0;
function ensureAudio() {
  if (actx || muted) return;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const g = actx.createGain(); g.gain.value = 0.032;
    const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const o1 = actx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = 110;
    const o2 = actx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 164.8;
    const lfo = actx.createOscillator(); lfo.frequency.value = 0.07;
    const lg = actx.createGain(); lg.gain.value = 120;
    lfo.connect(lg); lg.connect(f.frequency);
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(actx.destination);
    o1.start(); o2.start(); lfo.start();
    ambientNodes = { g };
    startMusic();
  } catch { actx = null; }
}
function startMusic() {
  if (musicTimer) return;
  const roots = [110, 87.31, 130.81, 98]; // A2 F2 C3 G2
  const chords = [[0, 3, 7, 12], [0, 4, 7, 12], [0, 4, 7, 12], [0, 4, 7, 11]];
  const arp = [0, 1, 2, 3, 2, 1, 2, 3];
  musicTimer = setInterval(() => {
    if (!actx || muted || actx.state !== 'running') return;
    const bar = Math.floor(musicStep / 8) % 4;
    const s = musicStep % 8;
    const root = roots[bar];
    if (s === 0) tone(root, 1.6, 'triangle', 0.055);
    const semi = chords[bar][arp[s]];
    tone(root * 2 * Math.pow(2, semi / 12), 0.42, 'sine', 0.032);
    if (B && !$('battle').classList.contains('hidden') && s % 2 === 0) {
      tone(root * 3 * Math.pow(2, chords[bar][(arp[s] + 2) % 4] / 12), 0.3, 'triangle', 0.016);
    }
    musicStep++;
  }, 470);
}
function tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slide = 0) {
  if (!actx || muted) return;
  const t = actx.currentTime + when;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(actx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noiseHit(dur = 0.12, vol = 0.12, freq = 900) {
  if (!actx || muted) return;
  const t = actx.currentTime;
  const len = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = actx.createBufferSource(); src.buffer = buf;
  const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = actx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(actx.destination);
  src.start(t);
}
sfx = (name) => {
  ensureAudio();
  if (!actx || muted) return;
  if (actx.state === 'suspended') actx.resume();
  switch (name) {
    case 'play': noiseHit(0.09, 0.1, 1400); tone(320, 0.08, 'triangle', 0.08); break;
    case 'draw': noiseHit(0.06, 0.06, 2000); break;
    case 'attack': noiseHit(0.14, 0.14, 500); tone(140, 0.12, 'square', 0.07, 0, -60); break;
    case 'hit': tone(180, 0.14, 'sawtooth', 0.1, 0, -90); noiseHit(0.08, 0.08, 700); break;
    case 'death': tone(300, 0.35, 'sawtooth', 0.09, 0, -240); break;
    case 'heal': tone(523, 0.16, 'sine', 0.1); tone(784, 0.22, 'sine', 0.09, 0.09); break;
    case 'ward': tone(880, 0.14, 'sine', 0.1); tone(1175, 0.18, 'sine', 0.07, 0.05); break;
    case 'buff': tone(392, 0.12, 'triangle', 0.1); tone(587, 0.16, 'triangle', 0.1, 0.07); break;
    case 'surge': tone(440, 0.2, 'sawtooth', 0.06, 0, 330); break;
    case 'summon': tone(262, 0.2, 'triangle', 0.1); tone(392, 0.24, 'triangle', 0.09, 0.08); break;
    case 'battle': tone(196, 0.3, 'sawtooth', 0.08); tone(294, 0.3, 'sawtooth', 0.06, 0.1); break;
    case 'draft': [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'sine', 0.1, i * 0.07)); break;
    case 'relic': [392, 523, 659, 784].forEach((f, i) => tone(f, 0.24, 'triangle', 0.1, i * 0.08)); break;
    case 'forge': noiseHit(0.1, 0.14, 2600); tone(1200, 0.2, 'square', 0.05, 0.02); break;
    case 'enrage': tone(110, 0.5, 'sawtooth', 0.13, 0, 90); noiseHit(0.3, 0.1, 300); break;
    case 'revive': [330, 440, 660, 880].forEach((f, i) => tone(f, 0.26, 'sine', 0.1, i * 0.09)); break;
    case 'victory': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.12, i * 0.11)); break;
    case 'defeat': [330, 262, 196, 131].forEach((f, i) => tone(f, 0.4, 'triangle', 0.11, i * 0.16)); break;
    case 'start': tone(440, 0.16, 'triangle', 0.1); tone(660, 0.2, 'triangle', 0.09, 0.08); break;
    case 'power': tone(392, 0.14, 'triangle', 0.1); tone(523, 0.14, 'triangle', 0.1, 0.06); tone(784, 0.2, 'triangle', 0.1, 0.12); break;
    case 'stun': tone(1568, 0.18, 'sine', 0.08, 0, -500); noiseHit(0.08, 0.05, 3200); break;
    case 'wither': tone(440, 0.3, 'sawtooth', 0.07, 0, -260); break;
    case 'coin': tone(988, 0.1, 'square', 0.06); tone(1319, 0.16, 'square', 0.06, 0.07); break;
    case 'event': [440, 523, 659, 523].forEach((f, i) => tone(f, 0.2, 'sine', 0.09, i * 0.09)); break;
  }
};
function toggleMute() {
  muted = !muted;
  $('mutebtn').textContent = muted ? 'Sound: off (M)' : 'Sound: on (M)';
  if (ambientNodes) ambientNodes.g.gain.value = muted ? 0 : 0.032;
  if (!muted) ensureAudio();
}
$('mutebtn').addEventListener('click', toggleMute);
document.addEventListener('pointerdown', () => ensureAudio(), { once: true });

// ---------------- ember backdrop + hit particles ----------------
(function embers() {
  const cv = $('embers'), ctx = cv.getContext('2d');
  let W, H, parts = [];
  const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
  resize(); addEventListener('resize', resize);
  const spawn = () => ({ x: Math.random() * W, y: H + 6, r: 0.8 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.8, sway: Math.random() * 6.28, hue: 18 + Math.random() * 26 });
  for (let i = 0; i < 55; i++) { const p = spawn(); p.y = Math.random() * H; parts.push(p); }
  (function frame() {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.y -= p.v; p.sway += 0.012; p.x += Math.sin(p.sway) * 0.35;
      if (p.y < -8) Object.assign(p, spawn());
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, 6.29);
      ctx.fillStyle = `hsla(${p.hue},95%,60%,${0.25 + 0.35 * Math.abs(Math.sin(p.sway * 2))})`;
      ctx.shadowColor = '#ff7a29'; ctx.shadowBlur = 6;
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    requestAnimationFrame(frame);
  })();
})();

const fxParts = [];
let fxRunning = false;
function burstAt(el, color) {
  if (!el || FAST) return;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 3.2;
    fxParts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 1, color, r: 1.5 + Math.random() * 2.5 });
  }
  if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxFrame); }
}
function fxFrame() {
  const cv = $('fx'), ctx = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  ctx.clearRect(0, 0, cv.width, cv.height);
  for (let i = fxParts.length - 1; i >= 0; i--) {
    const p = fxParts[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.08; p.life -= 0.03;
    if (p.life <= 0) { fxParts.splice(i, 1); continue; }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * p.life, 0, 6.29);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.life;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (fxParts.length) requestAnimationFrame(fxFrame);
  else { fxRunning = false; ctx.clearRect(0, 0, cv.width, cv.height); }
}

// ---------------- screenshot staging (?shot=title|battle|draft|victory|loss) ----------------
function stageShot() {
  buildHeroRow();
  refreshMetaLine();
  window.__game.screen = 'title';
  if (!SHOT) return;
  const st = document.createElement('style');
  st.textContent = '.card.dealt{animation:none!important}';
  document.head.appendChild(st);
  if (SHOT === 'title') {
    $('metaline').textContent = '🏆 Runs 7 · Victories 2 · Best grade A · Endless best: floor 13';
    return;
  }
  seed = 7;
  newRun();
  if (SHOT === 'battle') {
    // Floor 6 elite vs the Storm Herald: intents telegraphed, a stunned
    // serpent, armor up, hero power ready — and LETHAL on the table.
    R.floor = 6; R.hp = 24; R.maxHp = 34; R.embers = 23;
    R.relics = ['heart', 'drum', 'frostsigil'];
    R.deck = [...HEROES.knight.starter.map(mkInst), mkInst('phoenix'), mkInst('bloodacolyte'), mkInst('frostdragon'), mkInst('frostnova'), mkInst('aegis'), mkInst('berserker')];
    startBattle('herald', 'elite');
    const pose = () => {
      B.turn = 4; B.busy = false; B.mulligan = false;
      B.enemy.hp = 8;
      B.pArmor = 4; B.eArmor = 0;
      B.pBoard = [];
      const ph = summon('you', mkInst('phoenix')); ph.ready = true; ph.hp = 4; ph.maxHp = 4;
      const ba = summon('you', mkInst('bloodacolyte')); ba.ready = true;
      summon('you', mkInst('golem'));
      B.eBoard = [];
      const dj = summon('foe', mkInst('stormdjinn')); dj.ready = true;
      const sp = summon('foe', mkInst('serpent')); sp.hp = 2; sp.ready = true; sp.stunned = true;
      const wh = summon('foe', mkInst('whelp')); wh.ready = true;
      B.pHand = [mkInst('frostdragon'), mkInst('frostnova'), mkInst('soulswap'), mkInst('mirrorwisp'), mkInst('bolt')];
      B.eHand = [mkInst('chainbolt'), mkInst('dancer'), mkInst('surge')];
      B.energy = 5; B.maxEnergy = 5; B.powerLeft = 1;
      B.selectedAttacker = ph;
      B.history = ['Turn 4 — 5 energy. Play cards, use your hero power, attack, then end your turn.', 'Storm Herald plays Storm Djinn.', 'You cast Aegis of Ash.'];
      declareIntents();
      blog('The Djinn and the Whelp both plan to hit <b>you</b> — the <b>⚠ Incoming 5</b> warning counts it, and the serpent is <b>stunned</b>. Your Phoenix shows <b>LETHAL</b>: strike now, Soul Swap the Whelp into a 3/2, or freeze everything with Frost Nova first?');
      renderBattle();
      floatNum(elForTarget({ side: 'foe', cr: sp }), '❄ STUN', '#7dd3fc');
    };
    pose();
    setTimeout(pose, 480);
    return;
  }
  if (SHOT === 'draft') {
    R.floor = 5; R.hp = 21; R.maxHp = 34; R.embers = 41;
    R.relics = ['heart', 'drum', 'purse'];
    R.deck = [...HEROES.knight.starter.map(mkInst), mkInst('phoenix'), mkInst('dancer'), mkInst('frostnova'), mkInst('serpent'), mkInst('oracle'), mkInst('bloodacolyte')];
    R.stats.drafted = 5;
    startBattle('saint', 'boss');
    B.over = true; B.enemy.hp = 0; B.nodeType = 'boss'; B.embersGained = 47;
    showDraft();
    const row = $('draftrow'); row.innerHTML = '';
    for (const id of ['frostdragon', 'thorntitan', 'phoenix']) {
      const el = cardEl(mkInst(id), {});
      el.addEventListener('click', () => { R.deck.push(mkInst(id)); nextFloor(); });
      row.appendChild(el);
    }
    $('draftrelic').innerHTML = '<span class="relic">❤ <b>Ember Heart</b> — +4 max HP</span><span class="relic">🥁 <b>War Drum</b> — +1 Attack with 3+ creatures</span><span class="relic">👛 <b>Ember Purse</b> — +50% embers</span>';
    return;
  }
  if (SHOT === 'victory' || SHOT === 'loss' || SHOT === 'endings') {
    R.hp = SHOT === 'loss' ? 0 : 24;
    R.maxHp = 34; R.floor = SHOT === 'loss' ? 7 : 10; R.embers = 63;
    R.relics = ['heart', 'drum', 'feather', 'frostsigil'];
    R.deck = [...HEROES.knight.starter.map(mkInst), mkInst('phoenix'), mkInst('frostdragon'), mkInst('thorntitan'), mkInst('crown'), mkInst('frostnova'), mkInst('bloodacolyte'), mkInst('eternal'), mkInst('berserker'), mkInst('mirrorwisp')];
    R.stats = { battles: 13, elites: 3, dmgDealt: 312, dmgTaken: 118, drafted: 11, turns: 64, rests: 2, embersEarned: 187, powers: 21, cardsPlayed: 96 };
    R.dmgByCard = { frostdragon: 58, phoenix: 44, hound: 31 };
    R.path = ['battle', 'shop', 'elite', 'boss', 'event', 'battle', 'rest', 'elite', 'shrine', 'boss'];
    endRun(SHOT !== 'loss');
    if (SHOT === 'endings') {
      // One frame, both endings: the win screen and the loss screen side by
      // side, each with its grade, run stats, MVP, final deck and path.
      const chips = R.deck.map((i) => `<span class="deckchip r-${defOf(i).rarity}">${defOf(i).name}</span>`).join('');
      const lossChips = R.deck.filter((i) => !['crown', 'eternal', 'frostdragon'].includes(i.def)).map((i) => `<span class="deckchip r-${defOf(i).rarity}">${defOf(i).name}</span>`).join('');
      const icons = { battle: '⚔', elite: '💀', boss: '👑', rest: '🛏', shrine: '🔮', shop: '🛒', event: '❓' };
      const path = R.path.map((p) => icons[p] || p).join(' → ');
      const lossPath = R.path.slice(0, 7).map((p) => icons[p] || p).join(' → ');
      const col = (won) => {
        const s = won ? R.stats : { battles: 9, elites: 2, drafted: 8, dmgDealt: 201, embersEarned: 124, turns: 47, cardsPlayed: 71, powers: 15 };
        const stats = [
          ['Floors cleared', won ? 10 : 6], ['Battles won', s.battles], ['Elites beaten', s.elites],
          ['Cards drafted', s.drafted], ['Damage dealt', s.dmgDealt], ['Embers earned', s.embersEarned],
          ['Turns taken', s.turns], ['Cards played', s.cardsPlayed], ['Hero powers used', s.powers],
        ].map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('');
        return `<div style="flex:1;background:#00000055;border:1.5px solid ${won ? '#e8b64c88' : '#e5484d88'};border-radius:13px;padding:14px 16px;text-align:center">` +
          `<div style="font-size:21px;color:${won ? 'var(--gold)' : '#ff8a8e'};font-weight:bold">${won ? '👑 Champion of the Ashen Tower' : 'The Tower Keeps You'}</div>` +
          `<div class="grade" style="font-size:58px;${won ? '' : 'color:#e5484d'}">${won ? 'S' : '✝'}</div>` +
          `<p class="sub" style="margin-bottom:4px">${won ? 'The Ashen Sovereign crumbles to cinders. Ten floors climbed — the crown is yours.' : 'You fell on floor 7 of 10. The tower keeps your deck… but the next climber starts fresh.'}</p>` +
          `<div class="statgrid">${stats}</div>` +
          `<div style="font-size:13.5px;color:#f3d9a4;margin-bottom:6px">${won ? '⭐ MVP card: Frost Dragon — 58 damage dealt this run' : '⭐ MVP card: Phoenix Herald — 44 damage dealt this run'}</div>` +
          `<div style="font-size:12px;color:var(--dim)">FINAL DECK</div><div class="decklist">${won ? chips : lossChips}</div>` +
          `<div style="font-size:12px;color:var(--dim)">Your path: ${won ? path : lossPath}</div></div>`;
      };
      const panel = document.querySelector('#end .panel');
      panel.style.maxWidth = '1200px';
      panel.innerHTML = `<h2>Two endings, one tower</h2><p class="sub">Win the crown — or fall trying. Full run stats either way, then climb again (or enter the Endless Ash).</p>` +
        `<div style="display:flex;gap:16px;align-items:stretch">${col(true)}${col(false)}</div>` +
        `<div style="margin-top:12px"><button class="bigbtn" id="againbtn2">Ascend again</button> <button class="ghostbtn" id="endlessbtn2">♾ Enter the Endless Ash</button></div>`;
      $('againbtn2').addEventListener('click', () => { seed++; showScreen('title'); refreshMetaLine(); });
      $('endlessbtn2').addEventListener('click', () => { R.endless = true; R.over = false; R.floor = MAX_FLOOR; nextFloor(); });
    }
    return;
  }
}
window.__game = { get screen() { return this._s; }, set screen(v) { this._s = v; }, get R() { return R; }, get B() { return B; },
  debugWinBattle() { if (B) { B.enemy.hp = 0; checkBattleEnd(); } },
  debugLose() { if (B) { R.featherUsed = true; R.hp = 0; checkBattleEnd(); } },
  state() {
    return { screen: this._s, floor: R ? R.floor : null, hp: R ? R.hp : null, embers: R ? R.embers : null,
      battle: B ? { turn: B.turn, energy: B.energy, enemyHp: B.enemy.hp, over: B.over, busy: B.busy,
        targeting: !!B.targeting, selected: !!B.selectedAttacker,
        pHand: B.pHand.map((i) => i.def),
        pBoard: B.pBoard.map((c) => ({ def: c.inst.def, uid: c.inst.uid, hp: c.hp, ready: c.ready, atk: atkOf(c, 'you') })),
        eBoard: B.eBoard.map((c) => ({ def: c.inst.def, uid: c.inst.uid, hp: c.hp, ready: c.ready, atk: atkOf(c, 'foe'), intent: c.intent ? c.intent.kind : null })) } : null };
  } };
stageShot();
