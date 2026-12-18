// Ashen Ascent — an original deck-building card roguelike.
// Climb an 8-floor burning tower: energy-based creature battles against a foe
// with its own hand and board, a 1-of-3 card draft after every battle, relics,
// rest/forge/shrine path choices, and two phase bosses. Your HP and deck
// persist for the whole run. Fully offline static files, mouse + keyboard,
// original art (inline SVG), original synthesized sound (WebAudio, no files).
// Deterministic: all randomness flows from a seeded PRNG (mulberry32), so
// ?seed=N replays a run exactly; ?shot= stages screenshots.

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
let sfx = () => {}; // replaced by the audio engine in part 2

// ---------------- card & content data ----------------
// kw: Guard (must be attacked first), Rush (attacks at once), Venom (+2 dmg
// to creatures), Ward (first damage negated). onPlay/death effects by key.
const CARDS = {
  imp:     { name: 'Ember Imp', cost: 1, type: 'creature', atk: 2, hp: 1, rarity: 'common', art: 'imp', text: 'A spark with teeth.' },
  hound:   { name: 'Cinder Hound', cost: 2, type: 'creature', atk: 3, hp: 2, rarity: 'common', art: 'hound', kw: ['Rush'], text: '<b>Rush.</b> It smells weakness.' },
  ashguard:{ name: 'Ash Guard', cost: 2, type: 'creature', atk: 1, hp: 4, rarity: 'common', art: 'knight', kw: ['Guard'], text: '<b>Guard.</b> The wall that stayed.' },
  bolt:    { name: 'Spark Bolt', cost: 1, type: 'spell', rarity: 'common', art: 'bolt', target: 'any', dmg: 2, text: 'Deal <b>2 damage</b> to any target.' },
  kindle:  { name: 'Kindling', cost: 0, type: 'spell', rarity: 'common', art: 'flame', draw: 1, text: 'Draw <b>1 card</b>.' },
  golem:   { name: 'Stone Golem', cost: 3, type: 'creature', atk: 2, hp: 5, rarity: 'common', art: 'golem', text: 'Slow. Certain. Heavy.' },
  sprite:  { name: 'Venom Sprite', cost: 1, type: 'creature', atk: 1, hp: 1, rarity: 'common', art: 'sprite', kw: ['Venom'], text: '<b>Venom</b> (+2 damage to creatures).' },
  archer:  { name: 'Star Archer', cost: 2, type: 'creature', atk: 2, hp: 2, rarity: 'common', art: 'archer', onPlay: { dmg: 1, target: 'any' }, text: 'On play: deal <b>1 damage</b> to any target.' },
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
  storm:   { name: 'Storm Caller', cost: 4, type: 'creature', atk: 3, hp: 4, rarity: 'epic', art: 'storm', onPlay: { dmg: 2, target: 'any' }, text: 'On play: deal <b>2 damage</b> to any target.' },
  dawn:    { name: 'Second Dawn', cost: 3, type: 'spell', rarity: 'epic', art: 'dawn', heal: 6, draw: 1, text: 'Restore <b>6 HP</b>. Draw <b>1 card</b>.' },
  matriarch:{ name: 'Swarm Matriarch', cost: 4, type: 'creature', atk: 2, hp: 4, rarity: 'epic', art: 'matriarch', onPlay: { summon: ['token', 'token'] }, text: 'On play: summon two <b>1/1 Cinder Sprites</b>.' },
  dragon:  { name: 'Ashen Dragon', cost: 6, type: 'creature', atk: 7, hp: 7, rarity: 'legendary', art: 'dragon', kw: ['Rush'], text: '<b>Rush.</b> The tower remembers wings.' },
  crown:   { name: 'Crown of Embers', cost: 4, type: 'spell', rarity: 'legendary', art: 'crown', buffAll: [2, 2], draw: 1, text: 'Your creatures gain <b>+2/+2</b>. Draw <b>1 card</b>.' },
  eternal: { name: 'Phoenix Eternal', cost: 5, type: 'creature', atk: 5, hp: 5, rarity: 'legendary', art: 'eternal', death: { heroDmg: 3 }, text: 'On death: deal <b>3 damage</b> to the enemy hero.' },
  token:   { name: 'Cinder Sprite', cost: 1, type: 'creature', atk: 1, hp: 1, rarity: 'common', art: 'sprite', text: 'Summoned.' },
  acolyte: { name: 'Hollow Acolyte', cost: 2, type: 'creature', atk: 1, hp: 3, rarity: 'common', art: 'acolyte', onPlay: { healHero: 2 }, text: 'On play: restore <b>2 HP</b> to its hero.' },
  hexbolt: { name: 'Hex Bolt', cost: 2, type: 'spell', rarity: 'common', art: 'bolt', target: 'any', dmg: 3, text: 'Deal <b>3 damage</b> to any target.' },
};
const STARTER = ['imp', 'imp', 'imp', 'hound', 'hound', 'ashguard', 'ashguard', 'bolt', 'kindle', 'golem'];
const DRAFT_POOL = ['sprite', 'archer', 'whelp', 'mend', 'banner', 'shieldb', 'hound', 'golem', 'bolt',
  'phoenix', 'serpent', 'oracle', 'dancer', 'blast', 'surge', 'titan', 'storm', 'dawn', 'matriarch',
  'dragon', 'crown', 'eternal'];
const RARITY_W = { common: 55, rare: 30, epic: 11, legendary: 4 };

const RELICS = {
  heart: { name: 'Ember Heart', icon: '❤', text: '+4 max HP, heal 4 now' },
  boots: { name: 'Swift Boots', icon: '🥾', text: 'Your first creature each battle has Rush' },
  pockets: { name: 'Deep Pockets', icon: '🎒', text: '+1 energy on your first turn' },
  thorn: { name: 'Thorn Mail', icon: '🌵', text: 'Creatures attacking your hero take 1' },
  wind: { name: 'Second Wind', icon: '🍃', text: 'Heal 2 HP after each battle' },
  drum: { name: 'War Drum', icon: '🥁', text: 'Your creatures have +1 Attack while you control 3+' },
  feather: { name: 'Phoenix Feather', icon: '🪶', text: 'Revive once at 10 HP instead of falling' },
  coin: { name: 'Lucky Coin', icon: '🪙', text: 'Drafts offer 4 cards' },
};

const ENEMIES = {
  pip:    { name: 'Pip, Cinder Rascal', sub: 'floor 1 · aggro', hp: 15, style: 'aggro', face: 'rascal', deck: ['imp','whelp','imp','kindle','whelp','bolt','imp','hound','kindle','whelp'] },
  mira:   { name: 'Mira, Tide Hexer', sub: 'control', hp: 20, style: 'control', face: 'hexer', deck: ['serpent','sprite','hexbolt','archer','serpent','sprite','golem','hexbolt','oracle','whelp'] },
  bramble:{ name: 'Bramble Warden', sub: 'guardian', hp: 22, style: 'control', face: 'warden', deck: ['ashguard','shieldb','golem','ashguard','whelp','golem','banner','shieldb','archer','kindle'] },
  nyx:    { name: 'Nyx, Star Cutpurse', sub: 'rush', hp: 19, style: 'aggro', face: 'cutpurse', deck: ['dancer','hound','imp','sprite','dancer','bolt','imp','hound','surge','whelp'] },
  veska:  { name: 'Veska, Swarm Queen', sub: 'elite · summoner', hp: 27, style: 'control', face: 'queen', deck: ['matriarch','sprite','whelp','matriarch','sprite','archer','banner','hound','sprite','hexbolt'] },
  corvin: { name: 'Ser Corvin, Ash Knight', sub: 'elite · balanced', hp: 29, style: 'boss', face: 'knight', deck: ['ashguard','phoenix','golem','banner','serpent','hexbolt','hound','shieldb','dancer','golem'] },
  thorns: { name: 'Mother of Thorns', sub: 'venom', hp: 30, style: 'control', face: 'mother', deck: ['sprite','dancer','serpent','sprite','blast','dancer','golem','hexbolt','sprite','oracle'] },
  revenant:{ name: 'The Gilded Revenant', sub: 'warded', hp: 32, style: 'boss', face: 'revenant', deck: ['serpent','shieldb','phoenix','serpent','storm','golem','hexbolt','shieldb','oracle','blast'] },
  pyre:   { name: 'Captain Pyre', sub: 'burn', hp: 30, style: 'aggro', face: 'captain', deck: ['phoenix','hound','blast','imp','dancer','bolt','hound','phoenix','surge','whelp'] },
  saint:  { name: 'The Hollow Saint', sub: 'BOSS · floor 4', hp: 35, style: 'boss', face: 'saint', boss: 'saint', deck: ['acolyte','ashguard','serpent','acolyte','golem','hexbolt','shieldb','oracle','acolyte','banner','serpent','golem'] },
  sovereign:{ name: 'The Ashen Sovereign', sub: 'FINAL BOSS · floor 8', hp: 47, style: 'boss', face: 'sovereign', boss: 'sovereign', deck: ['phoenix','titan','dragon','ashguard','storm','blast','serpent','hexbolt','dancer','golem','eternal','banner'] },
};
const FLOOR_ENEMIES = { 1: ['pip'], 2: ['mira', 'nyx'], 3: ['bramble', 'mira'], 4: ['saint'], 5: ['thorns', 'pyre'], 6: ['revenant', 'thorns'], 7: ['pyre', 'revenant'], 8: ['sovereign'] };
const ELITE_ENEMIES = { 2: 'veska', 3: 'corvin', 5: 'veska', 6: 'corvin', 7: 'veska' };
const DIFF = { story: { hpMul: 0.8, atkBonus: 0 }, normal: { hpMul: 1, atkBonus: 0 }, ashen: { hpMul: 1.25, atkBonus: 1 } };

// ---------------- inline SVG art (original, flat & bold) ----------------
const ART_BG = { imp: '#4a1f1f', hound: '#3d2417', knight: '#2c2f3a', bolt: '#3a2f10', flame: '#43200f', golem: '#2e2a26',
  sprite: '#1f3320', archer: '#232044', whelp: '#43200f', heal: '#173322', banner: '#3a1f2e', shield: '#2c2f3a',
  phoenix: '#4a2410', serpent: '#12333d', oracle: '#241a44', dancer: '#33182e', blast: '#4a1f1f', surge: '#43200f',
  titan: '#1c3319', storm: '#1d2440', dawn: '#3d2c10', matriarch: '#33182e', dragon: '#33141f', crown: '#3d2c10',
  eternal: '#4a2410', acolyte: '#2a2a33' };
function artSVG(key) {
  const c = { o: '#ff7a29', g: '#e8b64c', r: '#e5484d', b: '#57a7ff', gr: '#4ade80', p: '#b26bff', w: '#fff6e0', d: '#241a12' };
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
  };
  return `<svg viewBox="0 0 100 80" aria-hidden="true"><rect width="100" height="80" fill="${ART_BG[key] || '#2e1d33'}"/>${A[key] || A.flame}</svg>`;
}
function faceSVG(key) {
  const eye = (x, y, col) => `<circle cx="${x}" cy="${y}" r="3.2" fill="${col}"/>`;
  const F = {
    knight: `<rect width="100" height="100" fill="#2c2f3a"/><path d="M50 12 L70 24 L70 54 Q70 76 50 88 Q30 76 30 54 L30 24Z" fill="#9aa3b5"/><rect x="38" y="42" width="24" height="6" rx="3" fill="#171019"/><path d="M50 12 L50 34" stroke="#e5484d" stroke-width="5"/>${eye(44,45,'#ffb02e')}${eye(56,45,'#ffb02e')}`,
    rascal: `<rect width="100" height="100" fill="#4a1f1f"/><circle cx="50" cy="52" r="26" fill="#e25822"/><path d="M30 36 L20 16 L40 28Z" fill="#e8b64c"/><path d="M70 36 L80 16 L60 28Z" fill="#e8b64c"/>${eye(41,48,'#fff')}${eye(59,48,'#fff')}<path d="M40 64 Q50 72 60 64" stroke="#fff" stroke-width="3" fill="none"/>`,
    hexer: `<rect width="100" height="100" fill="#12333d"/><path d="M50 6 Q78 26 74 60 L66 94 L34 94 L26 60 Q22 26 50 6Z" fill="#1d5a6b"/><circle cx="50" cy="44" r="17" fill="#cfe8dd"/>${eye(44,42,'#57a7ff')}${eye(56,42,'#57a7ff')}<path d="M44 56 Q50 52 56 56" stroke="#1d5a6b" stroke-width="3" fill="none"/>`,
    warden: `<rect width="100" height="100" fill="#1c3319"/><circle cx="50" cy="46" r="24" fill="#4ade80"/><circle cx="32" cy="34" r="12" fill="#3f9e4d"/><circle cx="68" cy="34" r="12" fill="#3f9e4d"/>${eye(42,44,'#171019')}${eye(58,44,'#171019')}<path d="M42 60 Q50 66 58 60" stroke="#171019" stroke-width="3" fill="none"/>`,
    cutpurse: `<rect width="100" height="100" fill="#241a44"/><path d="M50 8 Q74 22 72 52 L64 92 L36 92 L28 52 Q26 22 50 8Z" fill="#3b2a6b"/><circle cx="50" cy="42" r="16" fill="#e8dcc8"/><rect x="34" y="34" width="32" height="9" rx="4" fill="#171019"/>${eye(43,38,'#e8b64c')}${eye(57,38,'#e8b64c')}`,
    queen: `<rect width="100" height="100" fill="#33182e"/><circle cx="50" cy="50" r="25" fill="#b26bff"/><path d="M32 32 L24 14 L42 24Z" fill="#e8b64c"/><path d="M68 32 L76 14 L58 24Z" fill="#e8b64c"/>${eye(42,47,'#fff')}${eye(58,47,'#fff')}<circle cx="50" cy="62" r="4" fill="#e5484d"/>`,
    mother: `<rect width="100" height="100" fill="#1f3320"/><circle cx="50" cy="48" r="24" fill="#8fce6e"/><path d="M28 30 Q14 20 12 34 M72 30 Q86 20 88 34" stroke="#4ade80" stroke-width="5" fill="none"/>${eye(42,45,'#b26bff')}${eye(58,45,'#b26bff')}<path d="M42 62 L47 68 L50 62 L53 68 L58 62" fill="#fff"/>`,
    revenant: `<rect width="100" height="100" fill="#2a2410"/><circle cx="50" cy="50" r="24" fill="#e8dcc8"/><circle cx="41" cy="46" r="5" fill="#171019"/><circle cx="59" cy="46" r="5" fill="#171019"/>${eye(41,46,'#57a7ff')}${eye(59,46,'#57a7ff')}<path d="M40 66 L60 66 M45 66 L45 72 M52 66 L52 72 M58 66 L58 72" stroke="#171019" stroke-width="2.4"/><path d="M28 30 L36 16 L46 26 L50 12 L54 26 L64 16 L72 30Z" fill="#e8b64c"/>`,
    captain: `<rect width="100" height="100" fill="#43200f"/><circle cx="50" cy="52" r="24" fill="#c97b4a"/><path d="M26 40 Q50 18 74 40 L74 30 Q50 8 26 30Z" fill="#e25822"/>${eye(42,50,'#171019')}${eye(58,50,'#171019')}<path d="M38 68 Q50 60 62 68" stroke="#171019" stroke-width="4" fill="none"/>`,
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
const atkOf = (cr, side) => {
  let a = defOf(cr.inst).atk + cr.inst.atkMod + (cr.buffAtk || 0);
  const board = side === 'you' ? B.pBoard : B.eBoard;
  if (side === 'you' && R.relics.includes('drum') && board.length >= 3) a += 1;
  if (side === 'foe' && B.enraged) a += 1;
  if (side === 'foe') a += DIFF[R.diff].atkBonus && (B.nodeType === 'elite' || B.enemy.boss) ? DIFF[R.diff].atkBonus : 0;
  return a;
};
const maxHpOf = (inst) => defOf(inst).hp + inst.hpMod;

function newRun() {
  rng = mulberry32(seed);
  R = { hp: 30, maxHp: 30, deck: STARTER.map(mkInst), relics: [], floor: 0, diff: diffKey,
    stats: { battles: 0, elites: 0, dmgDealt: 0, dmgTaken: 0, drafted: 0, turns: 0, rests: 0 },
    featherUsed: false, over: false, path: [] };
  showScreen('map');
  nextFloor();
}

function floorChoices(floor) {
  if (floor === 4 || floor === 8) return [{ type: 'boss', enemy: FLOOR_ENEMIES[floor][0] }];
  const opts = [{ type: 'battle', enemy: pick(FLOOR_ENEMIES[floor]) }];
  const roll = rng();
  if (floor >= 2 && ELITE_ENEMIES[floor] && roll < 0.45) opts.push({ type: 'elite', enemy: ELITE_ENEMIES[floor] });
  else if (roll < 0.7) opts.push({ type: 'rest' });
  else opts.push({ type: 'shrine' });
  return shuffle(opts);
}

function nextFloor() {
  R.floor++;
  if (R.floor > 8) { endRun(true); return; }
  R.choices = floorChoices(R.floor);
  renderMap();
}

function renderMap() {
  showScreen('map');
  $('maptitle').textContent = R.floor === 8 ? 'The Sovereign Awaits' : 'The Burning Tower';
  $('mapsub').textContent = `Floor ${R.floor} of 8 — choose your path upward. HP ${R.hp}/${R.maxHp} · Deck ${R.deck.length} cards`;
  renderTower($('tower'));
  const ch = $('choices'); ch.innerHTML = '';
  const meta = {
    battle: ['⚔', 'Battle', (o) => `Fight ${ENEMIES[o.enemy].name}. Win a card draft.`],
    elite: ['💀', 'Elite Battle', (o) => `${ENEMIES[o.enemy].name} — harder, but drafts run rarer.`],
    rest: ['🛏', 'Rest', () => 'Heal 8 HP, or forge a permanent card upgrade.'],
    shrine: ['🔮', 'Shrine', () => 'Claim a relic, or draft from rare cards.'],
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
  const names = { 1: 'The Cinder Gate', 2: 'Tide & Stars', 3: 'The Bramble Court', 4: 'The Hollow Saint', 5: 'Thorn Halls', 6: 'The Gilded Tomb', 7: 'Pyre Ramparts', 8: 'The Ashen Throne' };
  for (let f = 1; f <= 8; f++) {
    const d = document.createElement('div');
    d.className = 'floor' + (f < R.floor ? ' done' : '') + (f === R.floor ? ' now' : '') + (f === 4 || f === 8 ? ' boss' : '');
    d.innerHTML = `<span class="fnum">${f < R.floor ? '✓' : f}</span><span>${names[f]}<small>${f === 4 || f === 8 ? 'BOSS' : f < R.floor ? 'cleared' : f === R.floor ? 'you are here' : 'above'}</small></span>`;
    el.appendChild(d);
  }
}

function renderRelics(el) {
  el.innerHTML = R.relics.length ? R.relics.map((r) => `<span class="relic">${RELICS[r].icon} <b>${RELICS[r].name}</b> — ${RELICS[r].text}</span>`).join('') : '<span class="relic">No relics yet — shrines grant them.</span>';
}
function renderDeckList(el) {
  el.innerHTML = R.deck.map((i) => `<span class="deckchip r-${defOf(i).rarity}">${defOf(i).name}${i.atkMod || i.hpMod ? ` +${i.atkMod}/+${i.hpMod}` : ''}${i.costMod ? ` (${costOf(i)}⚡)` : ''}</span>`).join('');
}
function updateHeader() {
  if (!R) return;
  $('hpill').innerHTML = `❤ <b>${R.hp}</b>/${R.maxHp}`;
  $('fpill').innerHTML = `Floor <b>${Math.min(R.floor, 8)}</b>/8`;
  $('dpill').innerHTML = `Deck <b>${R.deck.length}</b>`;
}

function chooseNode(o) {
  R.path.push(o.type);
  if (o.type === 'battle' || o.type === 'elite' || o.type === 'boss') startBattle(o.enemy, o.type);
  else if (o.type === 'rest') showRest();
  else if (o.type === 'shrine') showShrine();
}

// ---------------- battle ----------------
function startBattle(enemyKey, nodeType) {
  const ed = ENEMIES[enemyKey];
  const hp = Math.round(ed.hp * DIFF[R.diff].hpMul);
  B = {
    enemy: { ...ed, key: enemyKey, hp, maxHp: hp },
    nodeType, turn: 0, energy: 0, maxEnergy: 0,
    pDeck: shuffle([...R.deck]), pHand: [], pDiscard: [], pBoard: [],
    eDeck: shuffle(ed.deck.map(mkInst)), eHand: [], eBoard: [],
    selectedAttacker: null, targeting: null, focusIdx: -1, busy: true,
    playedFirstCreature: false, enraged: false, over: false, log: '',
  };
  R.stats.battles++;
  if (nodeType === 'elite') R.stats.elites++;
  showScreen('battle');
  $('eface').innerHTML = faceSVG(ed.face);
  $('pface').innerHTML = faceSVG('knight');
  $('ename').textContent = ed.name;
  $('esub').textContent = ed.sub;
  for (let i = 0; i < 5; i++) drawCard('you', true);
  for (let i = 0; i < 4; i++) drawCard('foe', true);
  blog(`<b>${ed.name}</b> blocks the stair. ${ed.boss ? 'This is a boss — watch for summons and enrage.' : 'Reduce their HP to 0.'}`);
  sfx('battle');
  renderBattle();
  setTimeout(() => playerTurnStart(true), FAST ? 60 : 650);
}

function drawCard(side, silent) {
  const deck = side === 'you' ? B.pDeck : B.eDeck;
  const hand = side === 'you' ? B.pHand : B.eHand;
  if (deck.length === 0) {
    if (side === 'you' && B.pDiscard.length) { B.pDeck = shuffle(B.pDiscard); B.pDiscard = []; }
    else return null;
  }
  if (hand.length >= 8) return null;
  const c = deck.pop();
  hand.push(c);
  if (!silent) sfx('draw');
  return c;
}

function energyForTurn(turn) { return Math.min(3 + Math.floor((turn - 1) / 2), 6); }

function playerTurnStart(first) {
  if (!B || B.over) return;
  B.turn++;
  R.stats.turns++;
  B.maxEnergy = energyForTurn(B.turn) + (first && R.relics.includes('pockets') ? 1 : 0);
  B.energy = B.maxEnergy;
  B.playedFirstCreature = false;
  for (const cr of B.pBoard) cr.ready = true;
  if (!first) drawCard('you');
  B.busy = false;
  blog(`Turn ${B.turn} — <b>${B.energy} energy</b>. Play cards, attack, then end your turn.`);
  renderBattle();
}

function summon(side, inst, opts = {}) {
  const board = side === 'you' ? B.pBoard : B.eBoard;
  if (board.length >= 4) return null;
  const cr = { inst, hp: maxHpOf(inst), ready: !!opts.rush || (defOf(inst).kw || []).includes('Rush'),
    wardUsed: false, buffAtk: 0, buffHp: 0, justPlayed: true };
  if (side === 'you' && !B.playedFirstCreature && R.relics.includes('boots')) cr.ready = true;
  board.push(cr);
  return cr;
}

function boardOf(side) { return side === 'you' ? B.pBoard : B.eBoard; }
function guardsOf(side) { return boardOf(side).filter((c) => (defOf(c.inst).kw || []).includes('Guard')); }

function validTargetsForAttack() {
  const g = guardsOf('foe');
  return g.length ? g.map((c) => ({ side: 'foe', cr: c })) : [...B.eBoard.map((c) => ({ side: 'foe', cr: c })), { side: 'foe', hero: true }];
}
function validTargetsAny() {
  return [{ side: 'foe', hero: true }, { side: 'you', hero: true },
    ...B.eBoard.map((c) => ({ side: 'foe', cr: c })), ...B.pBoard.map((c) => ({ side: 'you', cr: c }))];
}

async function playFromHand(idx) {
  if (!B || B.busy || B.over) return;
  const inst = B.pHand[idx];
  if (!inst || costOf(inst) > B.energy) return;
  const d = defOf(inst);
  if (d.type === 'creature' && B.pBoard.length >= 4) { blog('Your board is full (4 creatures).'); return; }
  if (d.type === 'spell' && d.target === 'any') {
    B.targeting = { kind: 'spell', idx };
    blog(`Choose a target for <b>${d.name}</b> (${d.dmg} damage).`);
    renderBattle();
    return;
  }
  await commitPlay(idx, null);
}

async function commitPlay(idx, target) {
  const inst = B.pHand[idx];
  const d = defOf(inst);
  B.busy = true;
  B.energy -= costOf(inst);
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
    B.pDiscard.push(inst);
    blog(`You cast <b>${d.name}</b>.`);
    renderBattle();
    await resolveSpell('you', d, target);
  }
  B.busy = false;
  renderBattle();
  checkBattleEnd();
}

async function resolveOnPlay(side, cr, op, presetTarget) {
  if (op.draw) { drawCard(side); renderBattle(); await wait(200); }
  if (op.summon) { for (const t of op.summon) summon(side, mkInst(t)); renderBattle(); await wait(260); }
  if (op.healHero) { await healHero(side, op.healHero); }
  if (op.dmg) {
    if (side === 'you' && !presetTarget) {
      B.targeting = { kind: 'onplay', dmg: op.dmg };
      blog(`<b>${defOf(cr.inst).name}</b> strikes — choose a target (${op.dmg} damage).`);
      B.busy = false;
      renderBattle();
      return;
    }
    await damageTarget(presetTarget || aiPickDamageTarget(side, op.dmg), op.dmg, side);
  }
}

async function resolveSpell(side, d, target) {
  if (d.dmg) await damageTarget(target || aiPickDamageTarget(side, d.dmg), d.dmg, side);
  if (d.aoeEnemy) {
    const foes = [...boardOf(side === 'you' ? 'foe' : 'you')];
    for (const cr of foes) await damageCreature(side === 'you' ? 'foe' : 'you', cr, d.aoeEnemy, side);
  }
  if (d.heal) await healHero(side, d.heal);
  if (d.draw) { drawCard(side); renderBattle(); await wait(200); }
  if (d.energy && side === 'you') { B.energy += d.energy; sfx('surge'); renderBattle(); await wait(200); }
  if (d.buffAll) {
    for (const cr of boardOf(side)) { cr.buffAtk += d.buffAll[0]; cr.buffHp += d.buffAll[1]; cr.hp += d.buffAll[1]; }
    sfx('buff'); renderBattle(); await wait(280);
  }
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

async function damageTarget(t, n, fromSide) {
  if (!t) return;
  if (t.hero) {
    if (t.side === 'you') { R.hp -= n; R.stats.dmgTaken += n; floatNum($('phero'), `-${n}`, '#e5484d'); shakeEl($('phero')); }
    else { B.enemy.hp -= n; R.stats.dmgDealt += n; floatNum($('ehero'), `-${n}`, '#ffb02e'); shakeEl($('ehero')); }
    sfx('hit');
    renderBattle();
    await wait(340);
    await maybeEnrage();
  } else {
    await damageCreature(t.side, t.cr, n, fromSide);
  }
}

async function damageCreature(side, cr, n, fromSide) {
  const kw = defOf(cr.inst).kw || [];
  if (kw.includes('Ward') && !cr.wardUsed) {
    cr.wardUsed = true;
    floatNum(elForTarget({ side, cr }), 'WARD', '#57a7ff');
    sfx('ward');
    renderBattle(); await wait(300);
    return;
  }
  cr.hp -= n;
  floatNum(elForTarget({ side, cr }), `-${n}`, side === 'you' ? '#e5484d' : '#ffb02e');
  sfx('hit');
  renderBattle();
  shakeEl(elForTarget({ side, cr }));
  await wait(320);
  if (cr.hp <= 0) await killCreature(side, cr, fromSide);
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
  renderBattle();
  const death = defOf(cr.inst).death;
  if (death) {
    if (death.aoeEnemy) {
      const foes = [...boardOf(side === 'you' ? 'foe' : 'you')];
      for (const f of foes) await damageCreature(side === 'you' ? 'foe' : 'you', f, death.aoeEnemy, side);
    }
    if (death.heroDmg) await damageTarget({ side: side === 'you' ? 'foe' : 'you', hero: true }, death.heroDmg, side);
  }
}

async function maybeEnrage() {
  if (B.enemy.boss === 'sovereign' && !B.enraged && B.enemy.hp > 0 && B.enemy.hp <= B.enemy.maxHp / 2) {
    B.enraged = true;
    showBanner('The Sovereign ENRAGES!', 'Its creatures gain +1 Attack — and guards answer the call.');
    sfx('enrage');
    summon('foe', mkInst('ashguard')); summon('foe', mkInst('ashguard'));
    renderBattle();
    await wait(600);
  }
}

async function attack(attacker, target) {
  B.busy = true;
  B.selectedAttacker = null;
  const aEl = elForTarget({ side: 'you', cr: attacker });
  if (aEl) aEl.classList.add('lunge');
  sfx('attack');
  await wait(300);
  const kw = defOf(attacker.inst).kw || [];
  let dmg = atkOf(attacker, 'you');
  if (target.cr && kw.includes('Venom')) dmg += 2;
  attacker.ready = false;
  if (target.hero) {
    await damageTarget(target, dmg, 'you');
  } else {
    const def = target.cr;
    const back = atkOf(def, 'foe');
    await damageCreature('foe', def, dmg, 'you');
    if (B.pBoard.includes(attacker)) await damageCreature('you', attacker, back, 'foe');
  }
  B.busy = false;
  renderBattle();
  checkBattleEnd();
}

function aiPickDamageTarget(side, dmg) {
  // enemy AI picks: kill a creature if possible, else face (or heal-target logic elsewhere)
  const mine = boardOf('you');
  const killable = mine.filter((c) => c.hp <= dmg && atkOf(c, 'you') >= 2);
  if (killable.length) return { side: 'you', cr: killable.sort((a, b) => atkOf(b, 'you') - atkOf(a, 'you'))[0] };
  return { side: 'you', hero: true };
}

async function enemyTurn() {
  if (!B || B.over) return;
  B.busy = true;
  blog(`<b>${B.enemy.name}</b> takes their turn…`);
  renderBattle();
  await wait(500);
  // boss summons
  if (B.enemy.boss === 'saint' && B.turn % 2 === 0 && B.eBoard.length < 4) {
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
  // play cards: creatures by cost desc, then spells
  let guard = 0;
  while (guard++ < 8) {
    const playable = B.eHand.map((inst, i) => ({ inst, i })).filter(({ inst }) => costOf(inst) <= energy);
    if (!playable.length) break;
    const creatures = playable.filter(({ inst }) => defOf(inst).type === 'creature' && B.eBoard.length < 4)
      .sort((a, b) => costOf(b.inst) - costOf(a.inst));
    const spells = playable.filter(({ inst }) => defOf(inst).type === 'spell');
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
      await resolveSpell('foe', d, d.target === 'any' ? aiPickDamageTarget('foe', d.dmg) : null);
    }
    if (checkBattleEnd()) return;
  }
  // attacks
  for (const cr of [...B.eBoard]) {
    if (B.over) return;
    if (!B.eBoard.includes(cr) || !cr.ready) continue;
    const g = guardsOf('you');
    let target;
    if (g.length) target = { side: 'you', cr: g.sort((a, b) => a.hp - b.hp)[0] };
    else {
      const style = B.enemy.style;
      const trades = B.pBoard.filter((c) => atkOf(cr, 'foe') >= c.hp && (atkOf(c, 'you') >= 2 || cr.hp > atkOf(c, 'you')));
      if (style === 'aggro') target = { side: 'you', hero: true };
      else if (style === 'boss' && R.hp <= 9) target = { side: 'you', hero: true };
      else if (trades.length) target = { side: 'you', cr: trades.sort((a, b) => atkOf(b, 'you') - atkOf(a, 'you'))[0] };
      else target = { side: 'you', hero: true };
    }
    const el = elForTarget({ side: 'foe', cr });
    if (el) el.classList.add('lungedown');
    sfx('attack');
    await wait(300);
    cr.ready = false;
    const kw = defOf(cr.inst).kw || [];
    let dmg = atkOf(cr, 'foe');
    if (target.cr && kw.includes('Venom')) dmg += 2;
    if (target.hero) {
      await damageTarget(target, dmg, 'foe');
      if (R.relics.includes('thorn') && B.eBoard.includes(cr)) await damageCreature('foe', cr, 1, 'you');
    } else {
      const back = atkOf(target.cr, 'you');
      await damageCreature('you', target.cr, dmg, 'foe');
      if (B.eBoard.includes(cr)) await damageCreature('foe', cr, back, 'you');
    }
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
    showBanner(`${B.enemy.name} falls!`, B.enemy.boss === 'sovereign' ? 'The tower is yours.' : 'Draft your spoils…');
    if (R.relics.includes('wind')) R.hp = Math.min(R.maxHp, R.hp + 2);
    setTimeout(() => { hideBanner(); if (B.enemy.boss === 'sovereign') endRun(true); else showDraft(); }, FAST ? 200 : 1500);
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

// ---------------- draft / rest / shrine / end ----------------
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

function showDraft() {
  showScreen('draft');
  const elite = B.nodeType === 'elite' || B.enemy.boss;
  const n = R.relics.includes('coin') ? 4 : 3;
  const offers = draftOffers(n, elite ? 'rare' : null);
  $('drafttitle').textContent = B.enemy.boss ? 'Boss spoils!' : 'Spoils of battle';
  $('draftsub').textContent = `Floor ${R.floor} cleared — ${B.enemy.name} is ash. Choose 1 card to add to your deck, forever.`;
  $('draftrelic').innerHTML = '';
  renderTower($('drafttower'));
  const row = $('draftrow'); row.innerHTML = '';
  for (const id of offers) {
    const el = cardEl(mkInst(id), {});
    el.addEventListener('click', () => {
      R.deck.push(mkInst(id));
      R.stats.drafted++;
      sfx('draft');
      showBanner('Drafted!', `${CARDS[id].name} joins your deck (${R.deck.length} cards).`);
      setTimeout(() => { hideBanner(); nextFloor(); }, FAST ? 120 : 900);
    });
    row.appendChild(el);
  }
  $('skipbtn').onclick = () => {
    R.hp = Math.min(R.maxHp, R.hp + 2);
    sfx('heal');
    nextFloor();
  };
  updateHeader();
}

function showRest() {
  showScreen('node');
  $('nodetitle').textContent = '🛏 A Quiet Landing';
  $('nodesub').textContent = `Floor ${R.floor} — the tower breathes. HP ${R.hp}/${R.maxHp}.`;
  const body = $('nodebody'); body.innerHTML = '';
  const row = document.createElement('div');
  row.className = 'draftrow';
  const heal = document.createElement('button');
  heal.className = 'nodebtn'; heal.style.minWidth = '240px';
  heal.innerHTML = `<span class="nic">❤</span><span><b>Rest</b><small>Heal 8 HP (now ${R.hp}/${R.maxHp})</small></span>`;
  heal.addEventListener('click', () => { R.hp = Math.min(R.maxHp, R.hp + 8); R.stats.rests++; sfx('heal'); nextFloor(); });
  const forge = document.createElement('button');
  forge.className = 'nodebtn'; forge.style.minWidth = '240px';
  forge.innerHTML = `<span class="nic">🔨</span><span><b>Forge</b><small>Upgrade a card forever: creature +1/+1, spell −1 cost</small></span>`;
  forge.addEventListener('click', showForge);
  row.append(heal, forge);
  body.appendChild(row);
  updateHeader();
}

function showForge() {
  $('nodetitle').textContent = '🔨 The Forge';
  $('nodesub').textContent = 'Choose a card to upgrade permanently.';
  const body = $('nodebody'); body.innerHTML = '';
  const row = document.createElement('div'); row.className = 'draftrow';
  const cands = shuffle([...R.deck]).slice(0, 3);
  for (const inst of cands) {
    const preview = { ...inst };
    if (defOf(inst).type === 'creature') { preview.atkMod++; preview.hpMod++; } else preview.costMod--;
    const el = cardEl(preview, {});
    el.title = 'Upgraded version';
    el.addEventListener('click', () => {
      if (defOf(inst).type === 'creature') { inst.atkMod++; inst.hpMod++; } else inst.costMod--;
      sfx('forge');
      showBanner('Forged!', `${defOf(inst).name} is permanently stronger.`);
      setTimeout(() => { hideBanner(); nextFloor(); }, FAST ? 120 : 900);
    });
    row.appendChild(el);
  }
  body.appendChild(row);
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
      if (rid === 'heart') { R.maxHp += 4; R.hp = Math.min(R.maxHp, R.hp + 4); }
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
    for (const id of draftOffers(3, 'rare')) {
      const el = cardEl(mkInst(id), {});
      el.addEventListener('click', () => { R.deck.push(mkInst(id)); R.stats.drafted++; sfx('draft'); nextFloor(); });
      r2.appendChild(el);
    }
    body.appendChild(r2);
  });
  row.appendChild(d);
  body.appendChild(row);
  updateHeader();
}

function endRun(won) {
  R.over = true;
  showScreen('end');
  const s = R.stats;
  let grade = '—';
  if (won) grade = R.hp >= 22 && s.turns <= 60 ? 'S' : R.hp >= 14 ? 'A' : R.hp >= 7 ? 'B' : 'C';
  $('endtitle').textContent = won ? '👑 Champion of the Ashen Tower' : 'The Tower Keeps You';
  $('endgrade').textContent = won ? grade : '✝';
  $('endgrade').style.color = won ? '' : '#e5484d';
  $('endsub').textContent = won
    ? 'The Ashen Sovereign crumbles to cinders. Eight floors climbed, a deck forged in fire — the crown is yours.'
    : `You fell on floor ${R.floor} of 8. The tower keeps your deck… but the next climber starts fresh.`;
  $('endstats').innerHTML = [
    ['Floors cleared', won ? 8 : R.floor - 1], ['Battles won', s.battles], ['Elites beaten', s.elites],
    ['Cards drafted', s.drafted], ['Damage dealt', s.dmgDealt], ['HP remaining', Math.max(0, R.hp)],
  ].map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('');
  renderDeckList($('enddeck'));
  updateHeader();
}

// ---------------- rendering ----------------
function cardEl(inst, opts = {}) {
  const d = defOf(inst);
  const el = document.createElement('div');
  el.className = 'card r-' + d.rarity + (opts.cls ? ' ' + opts.cls : '');
  el.dataset.uid = inst.uid;
  const kw = (d.kw || []).map((k) => `<i>${k.toUpperCase()}</i>`).join('');
  const stats = d.type === 'creature'
    ? `<span class="atk">${opts.atk != null ? opts.atk : d.atk + inst.atkMod}</span><span class="hp${opts.hurt ? ' hurt' : ''}">${opts.hp != null ? opts.hp : maxHpOf(inst)}</span>` : '';
  el.innerHTML = `<span class="cost">${costOf(inst)}</span><span class="cname">${d.name}</span>` +
    `<span class="art">${artSVG(d.art)}</span><span class="ctext">${d.text}</span>` +
    `<span class="ctype">${d.rarity} ${d.type}</span>${stats}` +
    (kw ? `<span class="kw">${kw}</span>` : '') +
    (opts.ward ? '<span class="wardpip">🛡</span>' : '');
  el.setAttribute('aria-label', `${d.name}, cost ${costOf(inst)}${d.type === 'creature' ? `, ${d.atk + inst.atkMod} attack, ${maxHpOf(inst)} health` : ''}`);
  return el;
}

function blog(html) { $('blog').innerHTML = html; $('status').textContent = html.replace(/<[^>]+>/g, ''); }

function renderBattle() {
  if (!B) return;
  // heroes
  $('ehpbar').style.width = Math.max(0, (B.enemy.hp / B.enemy.maxHp) * 100) + '%';
  $('ehpnum').textContent = `❤ ${Math.max(0, B.enemy.hp)}/${B.enemy.maxHp} · deck ${B.eDeck.length}`;
  $('phpbar').style.width = Math.max(0, (R.hp / R.maxHp) * 100) + '%';
  $('phpnum').textContent = `❤ ${Math.max(0, R.hp)}/${R.maxHp} · deck ${B.pDeck.length} · discard ${B.pDiscard.length}`;
  $('psub').textContent = `floor ${R.floor} · ${B.nodeType}${R.relics.length ? ' · ' + R.relics.map((r) => RELICS[r].icon).join(' ') : ''}`;
  $('vstext').textContent = B.busy ? '⚔ clash ⚔' : `⚔ turn ${B.turn} — your move ⚔`;
  // enemy hand (face down)
  const eh = $('ehands'); eh.innerHTML = '';
  B.eHand.forEach(() => { const d = document.createElement('div'); d.className = 'card back'; d.innerHTML = BACK_SVG; eh.appendChild(d); });
  // boards
  renderBoard($('eboard'), 'foe');
  renderBoard($('pboard'), 'you');
  // targeting highlights on heroes
  const targets = currentTargets();
  $('ehero').classList.toggle('targetable', targets.some((t) => t.hero && t.side === 'foe'));
  $('phero').classList.toggle('targetable', targets.some((t) => t.hero && t.side === 'you'));
  // hand
  const hand = $('hand'); hand.innerHTML = '';
  B.pHand.forEach((inst, i) => {
    const afford = costOf(inst) <= B.energy && !B.busy && !B.over;
    const el = cardEl(inst, { cls: (afford ? 'playable' : 'unaffordable') + ' dealt' + (i === B.focusIdx ? ' focused' : '') });
    el.style.animationDelay = (i * 50) + 'ms';
    el.addEventListener('click', () => onHandClick(i));
    hand.appendChild(el);
  });
  // energy + end turn
  $('energybox').innerHTML = '⚡ ' + Array.from({ length: Math.max(B.maxEnergy, B.energy) }, (_, i) => `<span class="orb${i < B.energy ? ' on' : ''}"></span>`).join('') + ` <b>${B.energy}</b>`;
  $('endbtn').disabled = B.busy || B.over;
  updateHeader();
}

function renderBoard(el, side) {
  el.innerHTML = '';
  const board = boardOf(side);
  const targets = currentTargets();
  board.forEach((cr) => {
    const isTarget = targets.some((t) => t.cr === cr);
    const isAttacker = B.selectedAttacker === cr;
    const canAttack = side === 'you' && cr.ready && atkOf(cr, 'you') > 0 && !B.busy && !B.over;
    const cel = cardEl(cr.inst, {
      atk: atkOf(cr, side), hp: cr.hp, hurt: cr.hp < maxHpOf(cr.inst) + (cr.buffHp || 0),
      ward: (defOf(cr.inst).kw || []).includes('Ward') && !cr.wardUsed,
      cls: (isTarget ? 'targetable' : '') + (isAttacker ? ' selected' : '') + (canAttack ? ' playable' : ''),
    });
    cel.addEventListener('click', () => onBoardClick(side, cr));
    el.appendChild(cel);
  });
  for (let i = board.length; i < 4; i++) {
    const s = document.createElement('div'); s.className = 'slot'; s.textContent = '·'; el.appendChild(s);
  }
}

function currentTargets() {
  if (!B || B.busy || B.over) return [];
  if (B.targeting) return validTargetsAny();
  if (B.selectedAttacker) return validTargetsForAttack();
  return [];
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

let bannerTimer = null;
function showBanner(title, sub) {
  const b = $('banner');
  b.innerHTML = `${title}<small>${sub}</small>`;
  b.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(hideBanner, FAST ? 60000 : 1800);
}
function hideBanner() { $('banner').classList.add('hidden'); }

function showScreen(name) {
  for (const s of ['title', 'map', 'battle', 'draft', 'node', 'end']) $(s).classList.toggle('hidden', s !== name);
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
    if (B.selectedAttacker) blog(`<b>${defOf(cr.inst).name}</b> ready — choose a target${guardsOf('foe').length ? ' (Guard first!)' : ''}.`);
    renderBattle();
  }
}

async function confirmTarget(t) {
  if (B.targeting) {
    const tg = B.targeting;
    if (tg.kind === 'spell') { await commitPlay(tg.idx, t); return; }
    if (tg.kind === 'onplay') {
      B.targeting = null;
      B.busy = true;
      await damageTarget(t, tg.dmg, 'you');
      B.busy = false;
      renderBattle();
      checkBattleEnd();
      return;
    }
  }
  if (B.selectedAttacker) await attack(B.selectedAttacker, t);
}

$('ehero').addEventListener('click', async () => { const t = currentTargets().find((x) => x.hero && x.side === 'foe'); if (t) await confirmTarget(t); });
$('phero').addEventListener('click', async () => { const t = currentTargets().find((x) => x.hero && x.side === 'you'); if (t) await confirmTarget(t); });
$('endbtn').addEventListener('click', () => { if (B && !B.busy && !B.over) { B.selectedAttacker = null; B.targeting = null; enemyTurn(); } });
$('startbtn').addEventListener('click', () => { sfx('start'); newRun(); });
$('againbtn').addEventListener('click', () => { seed++; newRun(); });
$('restartbtn').addEventListener('click', () => { seed++; newRun(); });
$('helpbtn').addEventListener('click', () => $('help').classList.remove('hidden'));
$('helpclose').addEventListener('click', () => $('help').classList.add('hidden'));
$('deckbtn').addEventListener('click', () => $('decklist').classList.toggle('hidden'));
document.querySelectorAll('#diffrow .diffbtn').forEach((b) => b.addEventListener('click', () => {
  diffKey = b.dataset.diff;
  document.querySelectorAll('#diffrow .diffbtn').forEach((x) => x.classList.toggle('on', x === b));
}));

document.addEventListener('keydown', async (e) => {
  if (e.key === 'h' || e.key === 'H') { $('help').classList.toggle('hidden'); return; }
  if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
  if (e.key === 'r' || e.key === 'R') { seed++; newRun(); return; }
  if (!B || B.busy || B.over || $('battle').classList.contains('hidden')) return;
  if (e.key === 'e' || e.key === 'E') { $('endbtn').click(); return; }
  if (e.key === 'Escape') { B.targeting = null; B.selectedAttacker = null; renderBattle(); return; }
  const targets = currentTargets();
  if (targets.length && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Enter')) {
    e.preventDefault();
    if (e.key === 'Enter') { await confirmTarget(targets[B.targetIdx || 0]); return; }
    B.targetIdx = ((B.targetIdx || 0) + (e.key === 'ArrowRight' ? 1 : -1) + targets.length) % targets.length;
    const t = targets[B.targetIdx];
    blog(`Target: <b>${t.hero ? (t.side === 'foe' ? B.enemy.name : 'your hero') : defOf(t.cr.inst).name}</b> — Enter to confirm.`);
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
let actx = null, muted = false, ambientNodes = null;
function ensureAudio() {
  if (actx || muted) return;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    // gentle ambient pad: two detuned triangles through a slow filter LFO
    const g = actx.createGain(); g.gain.value = 0.035;
    const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const o1 = actx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = 110;
    const o2 = actx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 164.8;
    const lfo = actx.createOscillator(); lfo.frequency.value = 0.07;
    const lg = actx.createGain(); lg.gain.value = 120;
    lfo.connect(lg); lg.connect(f.frequency);
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(actx.destination);
    o1.start(); o2.start(); lfo.start();
    ambientNodes = { g };
  } catch { actx = null; }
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
  }
};
function toggleMute() {
  muted = !muted;
  $('mutebtn').textContent = muted ? 'Sound: off (M)' : 'Sound: on (M)';
  if (ambientNodes) ambientNodes.g.gain.value = muted ? 0 : 0.035;
  if (!muted) ensureAudio();
}
$('mutebtn').addEventListener('click', toggleMute);
document.addEventListener('pointerdown', () => ensureAudio(), { once: true });

// ---------------- ember particle backdrop ----------------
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

// ---------------- screenshot staging (?shot=title|battle|draft|victory|loss) ----------------
function stageShot() {
  if (!SHOT) return;
  const st = document.createElement('style');
  st.textContent = '.card.dealt{animation:none!important}';
  document.head.appendChild(st);
  if (SHOT === 'title') return;
  seed = 7;
  newRun();
  if (SHOT === 'battle') {
    // Floor 5 elite vs Veska: a rich mid-battle — your Phoenix is selected to
    // attack, her warded serpent just took a hit, a legendary dragon waits in hand.
    R.floor = 5; R.hp = 24; R.maxHp = 34;
    R.relics = ['heart', 'drum', 'boots'];
    R.deck = [...STARTER.map(mkInst), mkInst('phoenix'), mkInst('dancer'), mkInst('dragon'), mkInst('blast'), mkInst('serpent')];
    startBattle('veska', 'elite');
    B.turn = 3; B.busy = false;
    B.enemy.hp = 17;
    B.pBoard = [];
    const ph = summon('you', mkInst('phoenix')); ph.ready = true;
    summon('you', mkInst('ashguard'));
    const dn = summon('you', mkInst('dancer')); dn.ready = true;
    B.eBoard = [];
    const sp = summon('foe', mkInst('serpent')); sp.hp = 1; sp.wardUsed = true;
    summon('foe', mkInst('whelp'));
    B.pHand = [mkInst('dragon'), mkInst('bolt'), mkInst('surge'), mkInst('golem'), mkInst('mend')];
    B.eHand = [mkInst('sprite'), mkInst('sprite'), mkInst('archer')];
    B.energy = 5; B.maxEnergy = 5;
    B.selectedAttacker = ph;
    const pose = () => {
      B.turn = 4; B.energy = 5; B.maxEnergy = 5; B.selectedAttacker = ph; B.busy = false;
      blog('Your <b>Phoenix Herald</b> is ready to strike — her warded serpent is at 1 HP. Finish it, or go for the Queen?');
      renderBattle();
      floatNum(elForTarget({ side: 'foe', cr: sp }), '-3', '#ffb02e');
    };
    pose();
    setTimeout(pose, 480); // re-pose after the auto first-turn and mid-float for the camera
    return;
  }
  if (SHOT === 'draft') {
    R.floor = 4; R.hp = 21; R.maxHp = 34;
    R.relics = ['heart', 'drum'];
    R.deck = [...STARTER.map(mkInst), mkInst('phoenix'), mkInst('dancer'), mkInst('blast'), mkInst('serpent'), mkInst('oracle')];
    R.stats.drafted = 5;
    startBattle('saint', 'boss');
    B.over = true; B.enemy.hp = 0; B.nodeType = 'boss';
    showDraft();
    // compose the exact offer for a strong cover: legendary + epic + rare
    const row = $('draftrow'); row.innerHTML = '';
    for (const id of ['dragon', 'titan', 'phoenix']) {
      const el = cardEl(mkInst(id), {});
      el.addEventListener('click', () => { R.deck.push(mkInst(id)); nextFloor(); });
      row.appendChild(el);
    }
    $('draftrelic').innerHTML = '<span class="relic">❤ <b>Ember Heart</b> — +4 max HP</span><span class="relic">🥁 <b>War Drum</b> — +1 Attack with 3+ creatures</span>';
    return;
  }
  if (SHOT === 'victory' || SHOT === 'loss') {
    R.hp = SHOT === 'victory' ? 24 : 0;
    R.maxHp = 34; R.floor = SHOT === 'victory' ? 8 : 6;
    R.relics = ['heart', 'drum', 'feather'];
    R.deck = [...STARTER.map(mkInst), mkInst('phoenix'), mkInst('dancer'), mkInst('dragon'), mkInst('titan'), mkInst('crown'), mkInst('blast'), mkInst('serpent'), mkInst('eternal')];
    R.stats = { battles: 9, elites: 2, dmgDealt: 214, dmgTaken: 96, drafted: 9, turns: 52, rests: 1 };
    endRun(SHOT === 'victory');
    return;
  }
}
window.__game = { get screen() { return this._s; }, set screen(v) { this._s = v; }, get R() { return R; }, get B() { return B; },
  debugWinBattle() { if (B) { B.enemy.hp = 0; checkBattleEnd(); } },
  debugLose() { if (B) { R.featherUsed = true; R.hp = 0; checkBattleEnd(); } } };
stageShot();
