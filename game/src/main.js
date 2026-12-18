// Ashen Ascent — a deck-building card roguelike.
// Climb a 10-floor burning tower with one of three heroes. Energy-based creature
// battles with telegraphed enemy intents, a 1-of-3 draft after every victory,
// branching paths (battle / elite / rest / forge / purge / shrine / shop / event),
// 52 cards, 16 relics, two multi-phase bosses, and an endless mode after victory.
// Plain static ES module: no library, no network, original inline-SVG art and
// synthesized WebAudio music + SFX. Deterministic runs via ?seed=.
// v4: layered scene art on every card (sky, tower silhouette, embers), plain-word
// intent tags ("hits YOU for 3"), glowing READY creatures, a step-numbered first-
// battle coach, a draft recommendation that reads your deck curve, and a hover
// inspect panel with keyword glossaries on every card.

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
const BOT = params.get('bot') === '1';
let SEED = parseInt(params.get('seed') || '0', 10) || 0;
if (!SEED) SEED = (Math.random() * 1e9) | 0;
let rngState = SEED >>> 0;
function rnd() { // mulberry32
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (n) => (rnd() * n) | 0;
const pick = (arr) => arr[ri(arr.length)];
function shuffled(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function sampleN(arr, n) { return shuffled(arr).slice(0, n); }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- data
const HEROES = [
  { id: 'knight', name: 'Ember Knight', hp: 30, face: 'knight', hue: '#e25822',
    power: { name: 'Ember Strike', kind: 'dmg1', text: 'Deal 1 damage to any target' },
    blurb: 'Balanced blades and burn. Starter deck: imps, hounds, guards, a golem.',
    starter: ['ember-imp', 'ember-imp', 'ember-imp', 'cinder-hound', 'cinder-hound', 'ash-guard', 'ash-guard', 'spark-bolt', 'kindling', 'stone-golem'] },
  { id: 'oracle', name: 'Tide Oracle', hp: 30, face: 'oracle', hue: '#57a7ff',
    power: { name: 'Scry the Deep', kind: 'draw1', text: 'Draw 1 card' },
    blurb: 'Card advantage and freeze. Starter deck: serpents, stuns, a Pyre Blast.',
    starter: ['tide-serpent', 'tide-serpent', 'ember-imp', 'ember-imp', 'frost-shard', 'frost-shard', 'spark-bolt', 'ash-guard', 'kindling', 'pyre-blast'] },
  { id: 'warden', name: 'Thorn Warden', hp: 33, face: 'warden', hue: '#4ade80',
    power: { name: 'Grow Briar', kind: 'briar', text: 'Summon a 0/3 Briar with Guard and Thorns' },
    blurb: 'Walls that bite back. Starter deck: guards, briars, growth, mending.',
    starter: ['ash-guard', 'ash-guard', 'briar-pup', 'briar-pup', 'shellback', 'ember-imp', 'ember-imp', 'ironbark', 'mending-light', 'stone-golem'] },
];

// kw: guard rush venom ward lifesteal thorns frenzy; fx kinds resolved in castSpell / onPlay.
const CARDS = [
  // ---- commons (20) ----
  { id: 'ember-imp', name: 'Ember Imp', cost: 1, type: 'creature', atk: 2, hp: 1, rarity: 'common', icon: 'flame', hue: '#e25822', text: 'Quick, loud, flammable.', flavor: 'It giggles as it burns.' },
  { id: 'cinder-hound', name: 'Cinder Hound', cost: 2, type: 'creature', atk: 3, hp: 2, rarity: 'common', icon: 'hound', hue: '#b45309', text: 'It fetches only ashes.', flavor: 'Good boy. Mostly.' },
  { id: 'ash-guard', name: 'Ash Guard', cost: 2, type: 'creature', atk: 1, hp: 4, rarity: 'common', icon: 'shield', hue: '#78716c', kw: ['guard'], text: '<b>Guard.</b>', flavor: 'The wall remembers every fire.' },
  { id: 'kindling', name: 'Kindling', cost: 0, type: 'spell', rarity: 'common', icon: 'flame', hue: '#e8b64c', fx: 'energy', amt: 1, text: 'Gain <b>1 energy</b> this turn.', flavor: 'Small sticks, big fires.' },
  { id: 'spark-bolt', name: 'Spark Bolt', cost: 1, type: 'spell', rarity: 'common', icon: 'bolt', hue: '#e8b64c', fx: 'dmgAny', amt: 2, text: 'Deal <b>2 damage</b> to any target.', flavor: 'A crackle, then silence.' },
  { id: 'stone-golem', name: 'Stone Golem', cost: 3, type: 'creature', atk: 3, hp: 5, rarity: 'common', icon: 'golem', hue: '#a8a29e', text: 'Slow. Certain. Heavy.', flavor: 'It was a mountain once.' },
  { id: 'briar-pup', name: 'Briar Pup', cost: 2, type: 'creature', atk: 2, hp: 3, rarity: 'common', icon: 'thorn', hue: '#65a30d', kw: ['thorns'], thorns: 1, text: '<b>Thorns 1.</b>', flavor: 'Petting it is a commitment.' },
  { id: 'tide-serpent', name: 'Tide Serpent', cost: 3, type: 'creature', atk: 3, hp: 2, rarity: 'common', icon: 'wave', hue: '#38bdf8', kw: ['ward'], text: '<b>Ward.</b>', flavor: 'Scales like wet glass.' },
  { id: 'blood-acolyte', name: 'Blood Acolyte', cost: 2, type: 'creature', atk: 3, hp: 2, rarity: 'common', icon: 'drop', hue: '#e5484d', kw: ['lifesteal'], text: '<b>Lifesteal.</b>', flavor: 'Every cut is a prayer answered.' },
  { id: 'ember-whelp', name: 'Ember Whelp', cost: 2, type: 'creature', atk: 2, hp: 3, rarity: 'common', icon: 'dragon', hue: '#f97316', onDeath: 'whelp', text: 'On death: deal <b>1</b> to the enemy hero.', flavor: 'It dreams of dragonfire.' },
  { id: 'grave-rat', name: 'Grave Rat', cost: 1, type: 'creature', atk: 1, hp: 2, rarity: 'common', icon: 'rat', hue: '#a16207', onDeath: 'draw1', text: 'On death: <b>draw 1</b> card.', flavor: 'It hoards secrets and crumbs.' },
  { id: 'frost-shard', name: 'Frost Shard', cost: 1, type: 'spell', rarity: 'common', icon: 'snow', hue: '#7dd3fc', fx: 'dmgStun', amt: 1, text: 'Deal <b>1 damage</b> to a creature and <b>Stun</b> it.', flavor: 'Cold enough to stop a heart.' },
  { id: 'mending-light', name: 'Mending Light', cost: 2, type: 'spell', rarity: 'common', icon: 'sun', hue: '#fde68a', fx: 'heal', amt: 5, text: 'Heal your hero <b>5</b>.', flavor: 'Warmth, borrowed from dawn.' },
  { id: 'ironbark', name: 'Ironbark', cost: 2, type: 'spell', rarity: 'common', icon: 'leaf', hue: '#4ade80', fx: 'buff', atk: 0, hp: 3, kw: ['guard'], text: 'Give a creature <b>+0/+3</b> and <b>Guard</b>.', flavor: 'Bark that rings like a bell.' },
  { id: 'rally-banner', name: 'Rally Banner', cost: 2, type: 'spell', rarity: 'common', icon: 'banner', hue: '#e8b64c', fx: 'rally', amt: 1, text: 'Your creatures gain <b>+1 Attack</b>.', flavor: 'The cloth is ash; the cry is not.' },
  { id: 'chain-spark', name: 'Chain Spark', cost: 2, type: 'spell', rarity: 'common', icon: 'bolt', hue: '#facc15', fx: 'chain', amt: 2, text: 'Deal <b>2</b> to a creature and <b>1</b> to its hero.', flavor: 'Lightning hates travelling alone.' },
  { id: 'ashen-archer', name: 'Ashen Archer', cost: 3, type: 'creature', atk: 3, hp: 3, rarity: 'common', icon: 'bow', hue: '#d97706', onPlay: 'ping1', text: 'On play: deal <b>1 damage</b> to any target.', flavor: 'She aims by the smell of smoke.' },
  { id: 'shellback', name: 'Shellback', cost: 3, type: 'creature', atk: 2, hp: 5, rarity: 'common', icon: 'shell', hue: '#2dd4bf', kw: ['guard'], text: '<b>Guard.</b>', flavor: 'A fortress with opinions.' },
  { id: 'pyre-adept', name: 'Pyre Adept', cost: 3, type: 'creature', atk: 2, hp: 4, rarity: 'common', icon: 'flame', hue: '#fb923c', aura: 'spellpower', text: 'Your spells deal <b>+1 damage</b>.', flavor: 'He feeds the fire his doubts.' },
  { id: 'venomfang', name: 'Venomfang', cost: 3, type: 'creature', atk: 2, hp: 3, rarity: 'common', icon: 'fang', hue: '#a3e635', kw: ['venom'], text: '<b>Venom</b> (+2 damage to creatures).', flavor: 'One bite, two funerals.' },
  // ---- rares (16) ----
  { id: 'phoenix-herald', name: 'Phoenix Herald', cost: 4, type: 'creature', atk: 4, hp: 3, rarity: 'rare', icon: 'phoenix', hue: '#f97316', onDeath: 'phoenix', text: 'On death: deal <b>2 damage</b> to all enemy creatures.', flavor: 'Its last word is a blaze.' },
  { id: 'soul-swap', name: 'Soul Swap', cost: 2, type: 'spell', rarity: 'rare', icon: 'swap', hue: '#b26bff', fx: 'swap', text: "Swap a creature's <b>Attack and Health</b>.", flavor: 'Trade places with your reflection.' },
  { id: 'mirror-wisp', name: 'Mirror Wisp', cost: 3, type: 'creature', atk: 1, hp: 1, rarity: 'rare', icon: 'mirror', hue: '#c4b5fd', onPlay: 'mirror', text: 'On play: <b>copy</b> the stats of your strongest other creature.', flavor: 'It only knows how to be you.' },
  { id: 'frost-nova', name: 'Frost Nova', cost: 3, type: 'spell', rarity: 'rare', icon: 'snow', hue: '#7dd3fc', fx: 'aoeStun', amt: 1, text: 'Deal <b>1 damage</b> to all enemy creatures and <b>Stun</b> them.', flavor: 'Winter arrives all at once.' },
  { id: 'storm-djinn', name: 'Storm Djinn', cost: 4, type: 'creature', atk: 3, hp: 3, rarity: 'rare', icon: 'bolt', hue: '#60a5fa', onPlay: 'djinn', text: 'On play: deal <b>2</b> to an enemy creature and <b>1</b> to its hero.', flavor: 'It grants wishes in thunder.' },
  { id: 'lifedrinker', name: 'Lifedrinker', cost: 4, type: 'creature', atk: 3, hp: 4, rarity: 'rare', icon: 'drop', hue: '#be123c', kw: ['lifesteal'], text: '<b>Lifesteal.</b>', flavor: 'It toasts with every wound.' },
  { id: 'blood-pact', name: 'Blood Pact', cost: 1, type: 'spell', rarity: 'rare', icon: 'drop', hue: '#e5484d', fx: 'sacrifice', text: '<b>Sacrifice</b> a creature: draw <b>2</b> cards and gain <b>1 energy</b>.', flavor: 'The price is always someone.' },
  { id: 'phoenix-recall', name: 'Phoenix Recall', cost: 3, type: 'spell', rarity: 'rare', icon: 'phoenix', hue: '#fb923c', fx: 'recall', text: 'Return your <b>strongest fallen creature</b> from discard to hand.', flavor: 'Ash remembers the shape of wings.' },
  { id: 'emberplate', name: 'Emberplate', cost: 2, type: 'spell', rarity: 'rare', icon: 'shield', hue: '#f59e0b', fx: 'armor', amt: 4, text: 'Gain <b>4 Armor</b>.', flavor: 'Forged from a fallen gate.' },
  { id: 'frenzy-boar', name: 'Frenzy Boar', cost: 3, type: 'creature', atk: 2, hp: 3, rarity: 'rare', icon: 'boar', hue: '#b45309', kw: ['frenzy'], text: '<b>Frenzy</b> (+1 Attack after attacking).', flavor: 'It gets angrier, professionally.' },
  { id: 'aegis-of-ash', name: 'Aegis of Ash', cost: 2, type: 'spell', rarity: 'rare', icon: 'shield', hue: '#57a7ff', fx: 'wardAll', text: 'Give all your creatures <b>Ward</b>.', flavor: 'A held breath, made solid.' },
  { id: 'chain-lightning', name: 'Chain Lightning', cost: 4, type: 'spell', rarity: 'rare', icon: 'bolt', hue: '#facc15', fx: 'chainBig', amt: 3, text: 'Deal <b>3</b> to a creature, then <b>2</b> to another enemy creature.', flavor: 'The storm keeps receipts.' },
  { id: 'soul-harvest', name: 'Soul Harvest', cost: 3, type: 'spell', rarity: 'rare', icon: 'scythe', hue: '#a78bfa', fx: 'harvest', amt: 3, exhaust: true, text: 'Deal <b>3</b> to a creature. If it dies, draw <b>1</b>. <b>Exhaust.</b>', flavor: 'The field is always ripe.' },
  { id: 'pyre-blast', name: 'Pyre Blast', cost: 3, type: 'spell', rarity: 'rare', icon: 'flame', hue: '#e25822', fx: 'aoe', amt: 2, text: 'Deal <b>2 damage</b> to all enemy creatures.', flavor: 'The pyre answers back.' },
  { id: 'swift-rider', name: 'Swift Rider', cost: 3, type: 'creature', atk: 3, hp: 2, rarity: 'rare', icon: 'rider', hue: '#38bdf8', kw: ['rush'], text: '<b>Rush.</b>', flavor: 'Hooves on burning stairs.' },
  { id: 'thorn-sentinel', name: 'Thorn Sentinel', cost: 4, type: 'creature', atk: 2, hp: 6, rarity: 'rare', icon: 'thorn', hue: '#65a30d', kw: ['guard', 'thorns'], thorns: 2, text: '<b>Guard. Thorns 2.</b>', flavor: 'It has never blinked.' },
  // ---- epics (10) ----
  { id: 'thorn-titan', name: 'Thorn Titan', cost: 5, type: 'creature', atk: 3, hp: 8, rarity: 'epic', icon: 'thorn', hue: '#4ade80', kw: ['guard', 'thorns'], thorns: 2, text: '<b>Guard. Thorns 2.</b>', flavor: 'A hedge that learned war.' },
  { id: 'frenzy-berserker', name: 'Frenzy Berserker', cost: 4, type: 'creature', atk: 3, hp: 4, rarity: 'epic', icon: 'axe', hue: '#dc2626', kw: ['frenzy', 'rush'], text: '<b>Rush. Frenzy.</b>', flavor: 'Diplomacy was never offered.' },
  { id: 'crown-of-embers', name: 'Crown of Embers', cost: 5, type: 'spell', rarity: 'epic', icon: 'crown', hue: '#ffb02e', fx: 'crown', amt: 2, text: 'Deal <b>2</b> to all enemy creatures and gain <b>3 Armor</b>.', flavor: 'It fits whoever survives.' },
  { id: 'phoenix-eternal', name: 'Phoenix Eternal', cost: 6, type: 'creature', atk: 5, hp: 5, rarity: 'epic', icon: 'phoenix', hue: '#f97316', onDeath: 'rebirth', text: 'On death: summon a <b>3/3 Phoenix Ash</b>.', flavor: 'Death is a revolving door.' },
  { id: 'void-reaper', name: 'Void Reaper', cost: 5, type: 'creature', atk: 5, hp: 4, rarity: 'epic', icon: 'scythe', hue: '#8b5cf6', kw: ['lifesteal'], onPlay: 'reap', text: '<b>Lifesteal.</b> On play: deal <b>2</b> to a creature.', flavor: 'It collects what fires leave.' },
  { id: 'grand-recall', name: 'Grand Recall', cost: 4, type: 'spell', rarity: 'epic', icon: 'phoenix', hue: '#fb923c', fx: 'recall2', exhaust: true, text: 'Return your <b>two strongest fallen creatures</b> to hand. <b>Exhaust.</b>', flavor: 'The ash gives back, twice.' },
  { id: 'mirror-duelist-card', name: 'Mirror Duelist', cost: 4, type: 'creature', atk: 2, hp: 2, rarity: 'epic', icon: 'mirror', hue: '#c4b5fd', onPlay: 'mirrorAny', text: 'On play: <b>copy</b> the stats of the strongest creature on the board.', flavor: 'En garde, yourself.' },
  { id: 'stasis-field', name: 'Stasis Field', cost: 4, type: 'spell', rarity: 'epic', icon: 'snow', hue: '#7dd3fc', fx: 'stasis', exhaust: true, text: '<b>Stun</b> all enemy creatures and draw <b>1</b>. <b>Exhaust.</b>', flavor: 'Time holds its breath.' },
  { id: 'blood-tithe', name: 'Blood Tithe', cost: 2, type: 'spell', rarity: 'epic', icon: 'drop', hue: '#be123c', fx: 'tithe', text: 'Lose <b>3 HP</b>: draw <b>3</b> cards and gain <b>1 energy</b>.', flavor: 'The tower accepts all currencies.' },
  { id: 'war-golem', name: 'War Golem', cost: 6, type: 'creature', atk: 6, hp: 7, rarity: 'epic', icon: 'golem', hue: '#a8a29e', kw: ['guard'], text: '<b>Guard.</b>', flavor: 'Built to end arguments.' },
  // ---- legendaries (4) ----
  { id: 'frost-dragon', name: 'Frost Dragon', cost: 6, type: 'creature', atk: 6, hp: 6, rarity: 'legendary', icon: 'dragon', hue: '#7dd3fc', kw: ['rush'], onPlay: 'frostNovaPlay', text: '<b>Rush.</b> On play: <b>Stun</b> all enemy creatures.', flavor: 'Its shadow snows.' },
  { id: 'world-serpent', name: 'World Serpent', cost: 7, type: 'creature', atk: 7, hp: 7, rarity: 'legendary', icon: 'wave', hue: '#2dd4bf', kw: ['ward', 'lifesteal'], text: '<b>Ward. Lifesteal.</b>', flavor: 'The tower is its spine.' },
  { id: 'ashen-avatar', name: 'Ashen Avatar', cost: 6, type: 'creature', atk: 6, hp: 5, rarity: 'legendary', icon: 'flame', hue: '#e25822', kw: ['frenzy', 'thorns'], thorns: 1, text: '<b>Frenzy. Thorns 1.</b>', flavor: 'The tower, wearing a body.' },
  { id: 'tide-leviathan', name: 'Tide Leviathan', cost: 6, type: 'creature', atk: 5, hp: 7, rarity: 'legendary', icon: 'wave', hue: '#38bdf8', onPlay: 'draw2', text: 'On play: <b>draw 2</b> cards.', flavor: 'It surfaces with the tide of war.' },
  // ---- curses (2, added by events; never drafted) ----
  { id: 'ashen-curse', name: 'Ashen Curse', cost: 0, type: 'spell', rarity: 'curse', icon: 'skull', hue: '#6b21a8', fx: 'curseBurn', exhaust: true, text: '<b>Curse.</b> Play: lose <b>2 HP</b>. <b>Exhaust.</b>', flavor: 'It whispers your name backwards.' },
  { id: 'hollow-curse', name: 'Hollow Curse', cost: 1, type: 'spell', rarity: 'curse', icon: 'skull', hue: '#7e22ce', fx: 'curseHollow', exhaust: true, text: '<b>Curse.</b> Play: lose <b>1 energy</b> next turn. <b>Exhaust.</b>', flavor: 'An empty room where luck lived.' },
];
const TOKENS = {
  'briar-token': { id: 'briar-token', name: 'Briar', cost: 0, type: 'creature', atk: 0, hp: 3, rarity: 'common', icon: 'thorn', hue: '#65a30d', kw: ['guard', 'thorns'], thorns: 1, text: '<b>Guard. Thorns 1.</b>', flavor: '' },
  'phoenix-ash': { id: 'phoenix-ash', name: 'Phoenix Ash', cost: 0, type: 'creature', atk: 3, hp: 3, rarity: 'rare', icon: 'phoenix', hue: '#f97316', text: 'Born from a burning.', flavor: '' },
};
const CARD = Object.fromEntries([...CARDS, ...Object.values(TOKENS)].map((c) => [c.id, c]));
const DRAFT_POOL = CARDS.filter((c) => c.rarity !== 'curse');

const RELICS = [
  { id: 'ember-heart', name: 'Ember Heart', icon: '❤', text: '+4 max HP', apply: (r) => { r.maxHp += 4; r.hp += 4; } },
  { id: 'war-drum', name: 'War Drum', icon: '🥁', text: '+1 Attack with 3+ creatures', aura: 'drum' },
  { id: 'ember-purse', name: 'Ember Purse', icon: '👛', text: '+50% embers', aura: 'purse' },
  { id: 'tide-pearl', name: 'Tide Pearl', icon: '🦪', text: '+1 opening draw', aura: 'pearl' },
  { id: 'ember-hourglass', name: 'Ember Hourglass', icon: '⌛', text: 'hero power twice per turn', aura: 'hourglass' },
  { id: 'iron-charm', name: 'Iron Charm', icon: '🛡', text: '+2 Armor each battle', aura: 'charm' },
  { id: 'phoenix-feather', name: 'Phoenix Feather', icon: '🪶', text: 'revive once at 10 HP', aura: 'feather' },
  { id: 'cinder-lens', name: 'Cinder Lens', icon: '🔍', text: 'spells deal +1 damage', aura: 'lens' },
  { id: 'thorn-crown', name: 'Thorn Crown', icon: '👑', text: 'attackers of your hero take 1', aura: 'crown' },
  { id: 'golden-idol', name: 'Golden Idol', icon: '🗿', text: '+10 embers from elites', aura: 'idol' },
  { id: 'swift-boots', name: 'Swift Boots', icon: '🥾', text: 'first creature each battle has Rush', aura: 'boots' },
  { id: 'blood-vial', name: 'Blood Vial', icon: '🧪', text: 'heal 1 when your creature dies', aura: 'vial' },
  { id: 'frost-sigil', name: 'Frost Sigil', icon: '❄', text: 'first enemy creature starts Stunned', aura: 'sigil' },
  { id: 'greedy-glove', name: 'Greedy Glove', icon: '🧤', text: 'shop prices −20%', aura: 'glove' },
  { id: 'ashen-tome', name: 'Ashen Tome', icon: '📖', text: 'drafts offer 4 cards', aura: 'tome' },
  { id: 'second-wind', name: 'Second Wind', icon: '🌬', text: 'heal 2 at battle start if below half HP', aura: 'wind' },
];
const RELIC = Object.fromEntries(RELICS.map((r) => [r.id, r]));

const FOES = [
  { id: 'cinder-rat', name: 'Cinder Ratcatcher', sub: 'ratcatcher', hp: 12, face: 'rat', hue: '#a16207', deck: ['grave-rat', 'grave-rat', 'ember-imp', 'ember-imp', 'cinder-hound', 'spark-bolt', 'grave-rat', 'ember-imp', 'cinder-hound', 'spark-bolt'] },
  { id: 'ash-priest', name: 'Ash Priest', sub: 'pyre cultist', hp: 14, face: 'priest', hue: '#e25822', deck: ['ember-imp', 'pyre-adept', 'spark-bolt', 'ember-whelp', 'pyre-adept', 'chain-spark', 'ember-imp', 'spark-bolt', 'ember-whelp', 'cinder-hound'] },
  { id: 'tide-witch', name: 'Tide Witch', sub: 'deep caller', hp: 15, face: 'witch', hue: '#38bdf8', deck: ['tide-serpent', 'frost-shard', 'tide-serpent', 'spark-bolt', 'frost-shard', 'ember-imp', 'tide-serpent', 'shellback', 'spark-bolt', 'frost-shard'] },
  { id: 'bramble-keeper', name: 'Bramble Keeper', sub: 'thorn tender', hp: 16, face: 'warden', hue: '#65a30d', deck: ['briar-pup', 'ash-guard', 'briar-pup', 'shellback', 'ironbark', 'briar-pup', 'stone-golem', 'ash-guard', 'ironbark', 'briar-pup'] },
  { id: 'blood-chaplain', name: 'Blood Chaplain', sub: 'crimson choir', hp: 17, face: 'priest', hue: '#be123c', deck: ['blood-acolyte', 'blood-acolyte', 'lifedrinker', 'spark-bolt', 'blood-acolyte', 'cinder-hound', 'lifedrinker', 'spark-bolt', 'blood-acolyte', 'ember-imp'] },
  { id: 'golem-smith', name: 'Golem Smith', sub: 'anvil priest', hp: 18, face: 'golem', hue: '#a8a29e', deck: ['stone-golem', 'ash-guard', 'stone-golem', 'shellback', 'rally-banner', 'stone-golem', 'ash-guard', 'spark-bolt', 'stone-golem', 'shellback'] },
  { id: 'storm-herald', name: 'Storm Herald', sub: 'chain lightning', hp: 20, face: 'storm', hue: '#60a5fa', elite: true, deck: ['storm-djinn', 'chain-spark', 'tide-serpent', 'chain-lightning', 'storm-djinn', 'spark-bolt', 'ember-whelp', 'chain-spark', 'swift-rider', 'storm-djinn'] },
  { id: 'mirror-duelist', name: 'Mirror Duelist', sub: 'copies your strongest', hp: 18, face: 'mirror', hue: '#c4b5fd', elite: true, mirrorStart: true, deck: ['mirror-wisp', 'swift-rider', 'soul-swap', 'mirror-wisp', 'spark-bolt', 'frenzy-boar', 'mirror-wisp', 'swift-rider', 'spark-bolt', 'soul-swap'] },
  { id: 'thorn-halls', name: 'Thorn Matriarch', sub: 'hedge queen', hp: 18, face: 'warden', hue: '#4ade80', deck: ['thorn-sentinel', 'briar-pup', 'thorn-titan', 'ironbark', 'thorn-sentinel', 'briar-pup', 'stone-golem', 'thorn-sentinel', 'rally-banner', 'briar-pup'] },
  { id: 'gilded-tomb', name: 'Gilded Revenant', sub: 'tomb warden', hp: 19, face: 'skull', hue: '#e8b64c', deck: ['grave-rat', 'void-reaper', 'phoenix-herald', 'soul-harvest', 'grave-rat', 'blood-acolyte', 'void-reaper', 'spark-bolt', 'phoenix-herald', 'grave-rat'] },
  { id: 'pyre-ramparts', name: 'Pyre Captain', sub: 'rampart burner', hp: 20, face: 'knight', hue: '#f97316', deck: ['frenzy-boar', 'phoenix-herald', 'pyre-blast', 'frenzy-berserker', 'ember-whelp', 'frenzy-boar', 'phoenix-herald', 'spark-bolt', 'frenzy-berserker', 'pyre-adept'] },
  { id: 'ash-wyrm', name: 'Ash Wyrm', sub: 'old dragon', hp: 21, face: 'dragon', hue: '#e25822', deck: ['ember-whelp', 'phoenix-eternal', 'pyre-blast', 'ember-whelp', 'phoenix-herald', 'frenzy-boar', 'phoenix-eternal', 'spark-bolt', 'ember-whelp', 'phoenix-herald'] },
  { id: 'hollow-saint', name: 'The Hollow Saint', sub: 'boss · floor 5', hp: 22, face: 'saint', hue: '#fde68a', boss: 'saint', deck: ['ash-guard', 'mending-light', 'phoenix-herald', 'shellback', 'aegis-of-ash', 'ash-guard', 'ember-imp', 'spark-bolt', 'ash-guard', 'mending-light'] },
  { id: 'ashen-sovereign', name: 'The Ashen Sovereign', sub: 'final boss', hp: 34, face: 'crown', hue: '#ffb02e', boss: 'sovereign', deck: ['frenzy-berserker', 'phoenix-herald', 'crown-of-embers', 'lifedrinker', 'frenzy-boar', 'phoenix-herald', 'pyre-blast', 'ember-whelp', 'frenzy-boar', 'cinder-hound'] },
  { id: 'ember-witch', name: 'Ember Witch', sub: 'cinder hexer', hp: 16, face: 'witch', hue: '#fb923c', deck: ['pyre-adept', 'ember-imp', 'chain-spark', 'pyre-adept', 'spark-bolt', 'ember-whelp', 'chain-spark', 'ember-imp', 'pyre-adept', 'spark-bolt'] },
  { id: 'frost-revenant', name: 'Frost Revenant', sub: 'cold grave', hp: 19, face: 'skull', hue: '#7dd3fc', deck: ['frost-shard', 'tide-serpent', 'frost-nova', 'grave-rat', 'tide-serpent', 'frost-shard', 'shellback', 'frost-nova', 'grave-rat', 'spark-bolt'] },
];
const FOE = Object.fromEntries(FOES.map((f) => [f.id, f]));
const FLOOR_NAMES = ['The Cinder Gate', 'Tide & Stars', 'The Bramble Court', 'The Blood Chapel', 'The Hollow Saint', 'Thorn Halls', 'The Gilded Tomb', 'Storm Ramparts', 'Pyre Ramparts', 'The Ashen Throne'];

const EVENTS = [
  { id: 'wishing-well', icon: '⛲', title: 'The Wishing Well', text: 'A well of black water glitters with drowned coins. The tower is listening.', options: [
    { label: 'Toss 10 embers', sub: 'Fate decides: mend 8 HP or gain a relic', can: (r) => r.embers >= 10, go: (r) => { r.embers -= 10; if (rnd() < 0.5) { healRun(8); return 'The water warms. You mend 8 HP.'; } const rel = grantRandomRelic(); if (rel) return `A relic rises from the deep: ${rel.name}!`; r.embers += 10; return 'The well gives back your coin. (+10 embers)'; } },
    { label: 'Drink deeply', sub: 'Heal 5 HP, gain an Ashen Curse', go: (r) => { healRun(5); r.deck.push({ id: 'ashen-curse', up: 0 }); return 'Sweet, then bitter. +5 HP, and an Ashen Curse joins your deck.'; } },
    { label: 'Walk away', sub: 'Nothing happens', go: () => 'You leave the well to its secrets.' } ] },
  { id: 'gambling-imp', icon: '🎲', title: 'The Gambling Imp', text: '“Double or nothing, climber!” The imp rattles a cup of bone dice.', options: [
    { label: 'Bet 15 embers', sub: '50%: win 35 embers', can: (r) => r.embers >= 15, go: (r) => { r.embers -= 15; if (rnd() < 0.5) { r.embers += 35; return 'The imp shrieks. +35 embers!'; } return 'The imp cackles and pockets your stake.'; } },
    { label: 'Bet your blood', sub: 'Lose 4 HP: gain 25 embers', can: (r) => r.hp > 5, go: (r) => { r.hp -= 4; r.embers += 25; return 'A prick of the thumb. −4 HP, +25 embers.'; } },
    { label: 'Refuse', sub: 'Nothing happens', go: () => 'The imp shrugs and vanishes in a puff of soot.' } ] },
  { id: 'cursed-fountain', icon: '🩸', title: 'The Cursed Fountain', text: 'Crimson water bubbles up through cracked marble. It smells of iron and roses.', options: [
    { label: 'Bathe in it', sub: 'Heal 10 HP, gain a Hollow Curse', go: (r) => { healRun(10); r.deck.push({ id: 'hollow-curse', up: 0 }); return 'Your wounds close. A Hollow Curse seeps into your deck.'; } },
    { label: 'Fill a flask', sub: 'Gain 12 embers from a grateful ghost', go: (r) => { r.embers += 12; return 'A ghost pays for the company. +12 embers.'; } },
    { label: 'Leave it be', sub: 'Nothing happens', go: () => 'Some water should stay undrunk.' } ] },
  { id: 'starving-dragon', icon: '🐉', title: 'The Starving Dragon', text: 'A young dragon, ribs showing, guards a hoard it cannot eat. It watches your pack hungrily.', options: [
    { label: 'Feed it a card', sub: 'Lose a random card, gain a relic', can: (r) => r.deck.length > 8, go: (r) => { const i = ri(r.deck.length); const lost = CARD[r.deck[i].id].name; r.deck.splice(i, 1); const rel = grantRandomRelic(); return `It eats your ${lost} and belches up ${rel ? rel.name : 'a warm stone'}.`; } },
    { label: 'Feed it embers', sub: 'Pay 12 embers, heal 6 HP', can: (r) => r.embers >= 12, go: (r) => { r.embers -= 12; healRun(6); return 'It purrs like a furnace. +6 HP.'; } },
    { label: 'Back away slowly', sub: 'Nothing happens', go: () => 'The dragon sighs and curls around its hoard.' } ] },
  { id: 'old-forge', icon: '⚒', title: 'The Abandoned Forge', text: 'The coals are still warm. A hammer hangs where its smith left it, mid-swing.', options: [
    { label: 'Forge an upgrade', sub: 'A random creature gains +1/+1', go: (r) => { const cs = r.deck.filter((d) => CARD[d.id].type === 'creature' && !d.up); if (!cs.length) return 'Nothing here needs your hammer.'; const c = pick(cs); c.up = 1; return `Your ${CARD[c.id].name} is reforged (+1/+1).`; } },
    { label: 'Melt down scrap', sub: 'Gain 14 embers', go: (r) => { r.embers += 14; return 'Scrap becomes coin. +14 embers.'; } },
    { label: 'Rest by the coals', sub: 'Heal 5 HP', go: () => { healRun(5); return 'Warmth seeps into your bones. +5 HP.'; } } ] },
  { id: 'mirror-shrine', icon: '🪞', title: 'The Mirror Shrine', text: 'Your reflection smiles a half-second too late. It offers a trade.', options: [
    { label: 'Trade reflections', sub: 'Duplicate a random card in your deck', go: (r) => { const c = pick(r.deck); r.deck.push({ id: c.id, up: c.up }); return `Your ${CARD[c.id].name} now has a twin.`; } },
    { label: 'Shatter the mirror', sub: 'Gain 18 embers, lose 3 HP', can: (r) => r.hp > 4, go: (r) => { r.hp -= 3; r.embers += 18; return 'Seven years of luck, sold. +18 embers, −3 HP.'; } },
    { label: 'Bow and leave', sub: 'Heal 3 HP', go: () => { healRun(3); return 'Your reflection bows back. +3 HP.'; } } ] },
  { id: 'wandering-bard', icon: '🎵', title: 'The Wandering Bard', text: 'A bard with a lute of bone offers a song about your climb — for a price, or for company.', options: [
    { label: 'Pay 8 embers for the song', sub: 'Draft a rare-or-better card', can: (r) => r.embers >= 8, go: (r) => { r.embers -= 8; return 'The song teaches you a new trick…'; }, draft: true },
    { label: 'Share your fire', sub: 'Heal 4 HP', go: () => { healRun(4); return 'Stories until the coals die. +4 HP.'; } },
    { label: 'Move on', sub: 'Nothing happens', go: () => 'The bard plays you out, kindly.' } ] },
  { id: 'ash-altar', icon: '🕯', title: 'The Ash Altar', text: 'An altar of packed ash. Offerings of old climbers line its steps: teeth, rings, a child’s shoe.', options: [
    { label: 'Offer 6 HP', sub: 'Gain a relic', can: (r) => r.hp > 7, go: (r) => { r.hp -= 6; const rel = grantRandomRelic(); if (rel) return `The ash accepts. You receive ${rel.name}.`; healRun(6); return 'The ash accepts, and gives warmth. +6 HP back.'; } },
    { label: 'Purge a curse', sub: 'Remove a curse card, or gain 10 embers', go: (r) => { const i = r.deck.findIndex((d) => CARD[d.id].rarity === 'curse'); if (i >= 0) { const n = CARD[r.deck[i].id].name; r.deck.splice(i, 1); return `The ${n} burns away.`; } r.embers += 10; return 'No curse to purge; the altar leaves 10 embers.'; } },
    { label: 'Leave an ember', sub: 'Pay 5 embers, heal 4 HP', can: (r) => r.embers >= 5, go: (r) => { r.embers -= 5; healRun(4); return 'A small kindness, returned. +4 HP.'; } } ] },
];

const KEYWORD_GLOSS = {
  guard: '<b>Guard</b> — must be attacked first.',
  rush: '<b>Rush</b> — attacks the turn it is played.',
  venom: '<b>Venom</b> — +2 damage to creatures.',
  ward: '<b>Ward</b> — negates the first damage taken.',
  lifesteal: '<b>Lifesteal</b> — damage dealt heals its hero.',
  thorns: '<b>Thorns</b> — attackers take damage back.',
  frenzy: '<b>Frenzy</b> — gains +1 Attack after attacking.',
  stun: '<b>Stun</b> — skips its next attack.',
  armor: '<b>Armor</b> — absorbs hero damage before HP.',
  exhaust: '<b>Exhaust</b> — leaves the battle after use.',
  curse: '<b>Curse</b> — a burden card added by events.',
  swap: '<b>Swap</b> — exchanges Attack and Health.',
  recall: '<b>Recall</b> — returns fallen creatures to hand.',
  mirror: '<b>Mirror</b> — copies another creature’s stats.',
  sacrifice: '<b>Sacrifice</b> — destroy your own creature for value.',
  chain: '<b>Chain</b> — lightning leaps to a second target.',
};

// ---------------------------------------------------------------- audio
let AC = null, muted = false, musicTimer = null, musicStep = 0;
function audio() {
  if (AC) return AC;
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; }
  if (AC) startMusic();
  return AC;
}
function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (muted || SHOT) return;
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  play: () => tone(520, 0.09, 'triangle', 0.1, 160),
  hit: () => tone(160, 0.12, 'square', 0.09, -80),
  hurt: () => tone(110, 0.16, 'sawtooth', 0.09, -40),
  die: () => tone(300, 0.25, 'triangle', 0.1, -220),
  heal: () => { tone(660, 0.12, 'sine', 0.08); tone(880, 0.14, 'sine', 0.07, 0, 0.08); },
  coin: () => { tone(990, 0.07, 'square', 0.06); tone(1320, 0.1, 'square', 0.05, 0, 0.06); },
  power: () => tone(440, 0.18, 'triangle', 0.1, 330),
  turn: () => tone(392, 0.1, 'sine', 0.07),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, 0, i * 0.12)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.26, 'triangle', 0.1, 0, i * 0.14)),
  select: () => tone(700, 0.05, 'sine', 0.05),
};
function startMusic() {
  if (musicTimer || SHOT) return;
  const scale = [220, 261.6, 293.7, 329.6, 392, 440, 523.3];
  const pattern = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 2, 1];
  musicTimer = setInterval(() => {
    if (muted || !AC || AC.state !== 'running') return;
    const n = pattern[musicStep % pattern.length];
    tone(scale[n] / 2, 0.5, 'triangle', 0.028);
    if (musicStep % 2 === 0) tone(scale[n], 0.34, 'sine', 0.02);
    musicStep++;
  }, 420);
}

// ---------------------------------------------------------------- art (inline SVG)
const ICONS = {
  flame: '<path d="M50 6 Q68 30 65 52 Q62 74 50 82 Q38 74 35 52 Q32 30 50 6Z" fill="H"/><path d="M50 34 Q58 46 56 58 Q54 68 50 71 Q46 68 44 58 Q42 46 50 34Z" fill="#ffd98a"/>',
  bolt: '<path d="M56 4 L26 54 L46 54 L38 96 L74 42 L52 42Z" fill="H"/>',
  wave: '<path d="M6 38 Q24 20 42 38 T78 38 T114 38" stroke="H" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M6 66 Q24 48 42 66 T78 66 T114 66" stroke="H" stroke-width="9" fill="none" stroke-linecap="round" opacity=".65"/>',
  shield: '<path d="M50 6 L84 16 V46 Q84 78 50 94 Q16 78 16 46 V16Z" fill="H"/><path d="M50 16 L74 23 V46 Q74 70 50 83 Q26 70 26 46 V23Z" fill="#00000033"/>',
  thorn: '<path d="M50 94 Q46 50 50 8" stroke="H" stroke-width="7" fill="none"/><path d="M49 60 L26 44 L48 40Z" fill="H"/><path d="M51 44 L76 28 L52 26Z" fill="H"/><path d="M49 78 L28 66 L48 60Z" fill="H"/>',
  drop: '<path d="M50 6 Q74 40 74 62 Q74 88 50 90 Q26 88 26 62 Q26 40 50 6Z" fill="H"/>',
  dragon: '<path d="M50 12 L62 34 L92 22 L76 48 L88 72 L60 62 L50 88 L40 62 L12 72 L24 48 L8 22 L38 34Z" fill="H"/><circle cx="42" cy="46" r="4" fill="#241a12"/><circle cx="58" cy="46" r="4" fill="#241a12"/>',
  phoenix: '<path d="M50 88 Q30 70 22 40 Q36 48 42 40 Q40 22 50 8 Q60 22 58 40 Q64 48 78 40 Q70 70 50 88Z" fill="H"/><circle cx="50" cy="52" r="6" fill="#ffd98a"/>',
  snow: '<g stroke="H" stroke-width="7" stroke-linecap="round"><path d="M50 8 V92"/><path d="M14 29 L86 71"/><path d="M86 29 L14 71"/></g><circle cx="50" cy="50" r="7" fill="H"/>',
  sun: '<circle cx="50" cy="50" r="17" fill="H"/><g stroke="H" stroke-width="6" stroke-linecap="round"><path d="M50 8 V24"/><path d="M50 76 V92"/><path d="M8 50 H24"/><path d="M76 50 H92"/><path d="M20 20 L31 31"/><path d="M69 69 L80 80"/><path d="M80 20 L69 31"/><path d="M31 69 L20 80"/></g>',
  leaf: '<path d="M82 14 Q30 18 20 62 Q16 84 30 84 Q72 82 82 14Z" fill="H"/><path d="M28 78 Q48 48 76 24" stroke="#241a12" stroke-width="4" fill="none" opacity=".4"/>',
  banner: '<path d="M30 6 V94" stroke="#8a5a2b" stroke-width="6"/><path d="M30 12 H84 L72 30 L84 48 H30Z" fill="H"/>',
  golem: '<rect x="24" y="26" width="52" height="52" rx="9" fill="H"/><rect x="36" y="8" width="28" height="22" rx="5" fill="H"/><circle cx="43" cy="19" r="3.5" fill="#241a12"/><circle cx="57" cy="19" r="3.5" fill="#241a12"/><path d="M34 44 H66" stroke="#241a12" stroke-width="4" opacity=".35"/>',
  rat: '<ellipse cx="50" cy="58" rx="30" ry="20" fill="H"/><circle cx="76" cy="48" r="12" fill="H"/><circle cx="72" cy="36" r="6" fill="H"/><path d="M22 62 Q6 70 8 84" stroke="H" stroke-width="5" fill="none"/><circle cx="80" cy="46" r="2.6" fill="#241a12"/>',
  hound: '<path d="M18 70 L30 38 L46 44 L58 22 L70 40 L86 36 L78 58 L84 74 L66 66 L50 76 L34 66Z" fill="H"/><circle cx="62" cy="44" r="3" fill="#241a12"/>',
  bow: '<path d="M30 8 Q66 50 30 92" stroke="H" stroke-width="7" fill="none"/><path d="M30 8 L30 92" stroke="#e7e5e4" stroke-width="3"/><path d="M28 50 H86" stroke="H" stroke-width="5"/><path d="M86 50 L72 42 V58Z" fill="H"/>',
  shell: '<path d="M12 74 Q16 26 50 22 Q84 26 88 74Z" fill="H"/><path d="M50 24 V74 M30 32 Q34 54 32 74 M70 32 Q66 54 68 74" stroke="#241a12" stroke-width="4" fill="none" opacity=".3"/>',
  fang: '<path d="M28 8 Q34 52 50 88 Q40 40 44 8Z" fill="H"/><path d="M60 8 Q64 40 56 66 Q72 40 76 8Z" fill="H" opacity=".75"/>',
  swap: '<path d="M24 36 Q50 16 76 36" stroke="H" stroke-width="7" fill="none"/><path d="M76 22 V40 H58" stroke="H" stroke-width="7" fill="none"/><path d="M76 64 Q50 84 24 64" stroke="H" stroke-width="7" fill="none"/><path d="M24 78 V60 H42" stroke="H" stroke-width="7" fill="none"/>',
  mirror: '<rect x="26" y="8" width="48" height="70" rx="22" fill="H"/><rect x="34" y="16" width="32" height="54" rx="16" fill="#e0f2fe" opacity=".55"/><path d="M50 78 V92" stroke="H" stroke-width="7"/>',
  boar: '<ellipse cx="50" cy="56" rx="32" ry="22" fill="H"/><path d="M24 44 L12 30 L30 32Z" fill="H"/><path d="M76 44 L88 30 L70 32Z" fill="H"/><circle cx="42" cy="52" r="3.4" fill="#241a12"/><circle cx="58" cy="52" r="3.4" fill="#241a12"/><ellipse cx="50" cy="66" rx="9" ry="6" fill="#241a12" opacity=".35"/>',
  scythe: '<path d="M64 90 Q60 44 30 14 Q66 22 82 52 Q70 40 58 42 Q66 62 64 90Z" fill="H"/><path d="M60 92 L44 40" stroke="#8a5a2b" stroke-width="6"/>',
  crown: '<path d="M12 72 L18 30 L38 52 L50 22 L62 52 L82 30 L88 72Z" fill="H"/><rect x="12" y="74" width="76" height="9" rx="3" fill="H"/><circle cx="50" cy="58" r="6" fill="#e5484d"/>',
  axe: '<path d="M38 94 L62 30" stroke="#8a5a2b" stroke-width="7"/><path d="M56 10 Q92 18 88 52 Q70 40 56 44Z" fill="H"/>',
  rider: '<path d="M14 66 Q30 40 52 42 L66 22 L76 40 Q90 48 84 64 L70 58 L64 80 L52 62 L34 78 L30 60Z" fill="H"/>',
  skull: '<path d="M50 8 Q82 8 82 42 Q82 62 68 70 V86 H32 V70 Q18 62 18 42 Q18 8 50 8Z" fill="H"/><circle cx="36" cy="44" r="7" fill="#241a12"/><circle cx="64" cy="44" r="7" fill="#241a12"/><path d="M50 52 L45 64 H55Z" fill="#241a12"/>',
};
function artSVG(card) {
  const hue = card.hue || '#e8b64c';
  const body = (ICONS[card.icon] || ICONS.flame).replaceAll('"H"', `"${hue}"`);
  // Deterministic per-card scene: gradient sky, a moon, tower + ridge silhouettes,
  // a ground line and drifting embers, so every card reads as a small painting.
  let h = 0; for (const ch of card.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const mx = 18 + (h % 60), my = 14 + (h % 18);
  const embers = Array.from({ length: 7 }, (_, i) => {
    const ex = (h >> (i * 3)) % 92 + 4, ey = (h >> (i * 2 + 1)) % 78 + 10;
    return `<circle cx="${ex}" cy="${ey}" r="${0.9 + (i % 3) * 0.5}" fill="#ffb02e" opacity="${0.35 + (i % 3) * 0.2}"/>`;
  }).join('');
  const gid = `g${h.toString(36)}`;
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">`
    + `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2138"/><stop offset=".62" stop-color="#2a1a2e"/><stop offset="1" stop-color="#1d1220"/></linearGradient></defs>`
    + `<rect width="100" height="100" fill="url(#${gid})"/>`
    + `<circle cx="${mx}" cy="${my}" r="9" fill="${hue}" opacity=".3"/><circle cx="${mx}" cy="${my}" r="5" fill="#fde68a" opacity=".5"/>`
    + `<path d="M0 78 L22 58 L40 72 L62 54 L82 70 L100 60 V100 H0Z" fill="#171019" opacity=".75"/>`
    + `<path d="M84 100 V44 L88 34 L92 44 V100Z" fill="#0d0810" opacity=".85"/><rect x="87" y="52" width="3" height="4" fill="#ffb02e" opacity=".9"/>`
    + `<circle cx="50" cy="52" r="33" fill="${hue}" opacity=".17"/><ellipse cx="50" cy="86" rx="26" ry="5" fill="#000" opacity=".35"/>`
    + `<g transform="translate(50 52) scale(.86) translate(-50 -50)">${body}</g>${embers}</svg>`;
}
function faceSVG(face, hue) {
  const bg = `<rect width="100" height="100" fill="#241627"/><circle cx="50" cy="50" r="36" fill="${hue}" opacity=".22"/>`;
  const faces = {
    knight: '<path d="M50 10 L72 22 V52 Q72 76 50 88 Q28 76 28 52 V22Z" fill="#cbd5e1"/><path d="M50 10 V88" stroke="#64748b" stroke-width="5"/><rect x="36" y="42" width="28" height="6" rx="3" fill="#241a12"/><path d="M50 10 Q62 2 70 8 Q58 10 50 16Z" fill="#e25822"/>',
    oracle: '<path d="M50 12 Q78 30 74 58 Q70 84 50 88 Q30 84 26 58 Q22 30 50 12Z" fill="#7dd3fc"/><ellipse cx="50" cy="50" rx="17" ry="11" fill="#f8fafc"/><circle cx="50" cy="50" r="6.5" fill="#0369a1"/><circle cx="50" cy="50" r="2.6" fill="#0c4a6e"/>',
    warden: '<path d="M18 44 Q20 16 50 14 Q80 16 82 44 Q80 78 50 86 Q20 78 18 44Z" fill="#4ade80"/><circle cx="36" cy="46" r="5" fill="#14532d"/><circle cx="64" cy="46" r="5" fill="#14532d"/><path d="M36 66 Q50 76 64 66" stroke="#14532d" stroke-width="5" fill="none"/><path d="M50 14 Q44 4 34 6 Q42 12 50 14Z" fill="#65a30d"/>',
    rat: '<ellipse cx="50" cy="58" rx="28" ry="19" fill="#d6d3d1"/><circle cx="72" cy="46" r="11" fill="#d6d3d1"/><circle cx="68" cy="34" r="6" fill="#d6d3d1"/><circle cx="76" cy="44" r="2.6" fill="#241a12"/><path d="M24 64 Q8 72 10 86" stroke="#d6d3d1" stroke-width="5" fill="none"/>',
    priest: '<path d="M50 8 L64 30 H36Z" fill="#fde68a"/><circle cx="50" cy="52" r="20" fill="#f5d0a9"/><path d="M30 52 Q28 86 50 90 Q72 86 70 52 Q60 64 50 64 Q40 64 30 52Z" fill="#7c2d12"/><circle cx="43" cy="48" r="3" fill="#241a12"/><circle cx="57" cy="48" r="3" fill="#241a12"/>',
    witch: '<path d="M14 38 L50 8 L86 38 Q50 28 14 38Z" fill="#312e81"/><circle cx="50" cy="58" r="18" fill="#f5d0a9"/><circle cx="43" cy="56" r="3" fill="#241a12"/><circle cx="57" cy="56" r="3" fill="#241a12"/><path d="M42 68 Q50 63 58 68" stroke="#241a12" stroke-width="3.4" fill="none"/>',
    golem: '<rect x="26" y="28" width="48" height="50" rx="9" fill="#a8a29e"/><rect x="37" y="10" width="26" height="21" rx="5" fill="#a8a29e"/><circle cx="44" cy="20" r="3.2" fill="#241a12"/><circle cx="56" cy="20" r="3.2" fill="#241a12"/>',
    storm: '<path d="M56 6 L28 52 L47 52 L40 94 L74 42 L53 42Z" fill="#93c5fd"/><circle cx="50" cy="50" r="30" fill="none" stroke="#60a5fa" stroke-width="3" opacity=".5"/>',
    mirror: '<rect x="28" y="10" width="44" height="66" rx="20" fill="#c4b5fd"/><rect x="36" y="18" width="28" height="50" rx="14" fill="#ede9fe" opacity=".7"/><circle cx="44" cy="42" r="3" fill="#4c1d95"/><circle cx="56" cy="42" r="3" fill="#4c1d95"/>',
    skull: '<path d="M50 10 Q80 10 80 42 Q80 60 67 68 V84 H33 V68 Q20 60 20 42 Q20 10 50 10Z" fill="#e7e5e4"/><circle cx="37" cy="44" r="6.5" fill="#241a12"/><circle cx="63" cy="44" r="6.5" fill="#241a12"/>',
    dragon: '<path d="M50 14 L61 34 L90 24 L75 48 L86 70 L59 61 L50 86 L41 61 L14 70 L25 48 L10 24 L39 34Z" fill="#f97316"/><circle cx="42" cy="46" r="3.6" fill="#241a12"/><circle cx="58" cy="46" r="3.6" fill="#241a12"/>',
    saint: '<circle cx="50" cy="26" r="15" fill="none" stroke="#fde68a" stroke-width="5"/><circle cx="50" cy="56" r="19" fill="#f5d0a9"/><circle cx="43" cy="53" r="3" fill="#241a12"/><circle cx="57" cy="53" r="3" fill="#241a12"/><path d="M40 68 Q50 63 60 68" stroke="#241a12" stroke-width="3.4" fill="none"/>',
    crown: '<path d="M14 70 L20 30 L39 51 L50 22 L61 51 L80 30 L86 70Z" fill="#ffb02e"/><rect x="14" y="72" width="72" height="9" rx="3" fill="#ffb02e"/><circle cx="50" cy="57" r="6" fill="#e5484d"/>',
  };
  return `<svg viewBox="0 0 100 100">${bg}${faces[face] || faces.knight}</svg>`;
}
function backSVG() {
  return '<svg viewBox="0 0 100 100"><path d="M50 12 Q66 34 63 54 Q60 72 50 79 Q40 72 37 54 Q34 34 50 12Z" fill="#ff7a29"/></svg>';
}

// ---------------------------------------------------------------- state
let uid = 1;
let selHero = clamp(parseInt(params.get('hero') || '0', 10) || 0, 0, 2), selDiff = ['story', 'normal', 'ashen'].includes(params.get('diff')) ? params.get('diff') : 'normal';
let run = null;   // {hero, diff, hp, maxHp, embers, deck:[{id,up}], relics:[], floor, endless, stats, mvp:{}, path:[], featherUsed, seenCoach}
let B = null;     // battle state
let screen = 'title';
let focusIdx = 0, targetMode = null, busy = false;
let draftCtx = null, nodeCtx = null, pendingDraftAfterEvent = false;
const DIFF = { story: { foeHp: 0.7, foeAtk: 0, bonusHp: 5, label: 'Story' }, normal: { foeHp: 1, foeAtk: 0, bonusHp: 0, label: 'Normal' }, ashen: { foeHp: 1.18, foeAtk: 1, bonusHp: 0, label: 'Ashen' } };

function meta() {
  try { return JSON.parse(localStorage.getItem('ashen-meta') || '{}'); } catch { return {}; }
}
function saveMeta(m) { try { localStorage.setItem('ashen-meta', JSON.stringify(m)); } catch { /* offline */ } }
function hasRelic(id) { return run && run.relics.includes(id); }
function healRun(n) { if (!run) return; run.hp = clamp(run.hp + n, 0, run.maxHp); if (B) B.php = run.hp; }
function grantRandomRelic() {
  const pool = RELICS.filter((r) => !run.relics.includes(r.id));
  if (!pool.length) return null;
  const r = pick(pool); run.relics.push(r.id); if (r.apply) r.apply(run);
  return r;
}
function newRun() {
  const hero = HEROES[selHero], d = DIFF[selDiff];
  run = {
    hero, diff: selDiff, hp: hero.hp + d.bonusHp, maxHp: hero.hp + d.bonusHp, embers: 0,
    deck: hero.starter.map((id) => ({ id, up: 0 })), relics: [], floor: 1, endless: false,
    stats: { floors: 0, battles: 0, elites: 0, drafted: 0, damage: 0, embersEarned: 0, turns: 0, played: 0, powers: 0 },
    mvp: {}, path: [], featherUsed: false, won: false,
  };
  const m = meta(); m.runs = (m.runs || 0) + 1; saveMeta(m);
  showMap();
}
function deckCurveHTML() {
  const byCost = [0, 0, 0, 0, 0, 0, 0]; let creatures = 0, spells = 0, total = 0;
  for (const d of run.deck) { const c = CARD[d.id]; byCost[clamp(c.cost, 0, 6)]++; total += c.cost; if (c.type === 'creature') creatures++; else spells++; }
  const max = Math.max(1, ...byCost);
  const cols = byCost.map((n, i) => `<div class="col"><span class="cn">${n || ''}</span><div class="bar" style="height:${4 + (n / max) * 30}px"></div><span class="cc">${i}${i === 6 ? '+' : ''}⚡</span></div>`).join('');
  return `<div style="font-size:11px;letter-spacing:2px;color:var(--dim)">YOUR DECK CURVE</div><div class="curve">${cols}</div><div style="font-size:12px;color:var(--dim)">${creatures} creatures · ${spells} spells · avg cost ${(total / Math.max(1, run.deck.length)).toFixed(1)}</div>`;
}
function towerHTML(currentFloor) {
  let html = '';
  for (let f = 1; f <= 10; f++) {
    const boss = f === 5 || f === 10;
    const done = f < currentFloor, now = f === currentFloor;
    html += `<div class="floor ${done ? 'done' : ''} ${now ? 'now' : ''} ${boss ? 'boss' : ''}"><span class="fnum">${done ? '✓' : f}</span><span>${FLOOR_NAMES[f - 1]}<small>${boss ? 'BOSS' : done ? 'cleared' : now ? 'you are here' : 'above'}</small></span></div>`;
  }
  if (run && run.endless) html += `<div class="floor now"><span class="fnum">∞</span><span>The Endless Ash<small>floor ${run.floor}</small></span></div>`;
  return html;
}
function relicRowHTML() {
  if (!run || !run.relics.length) return '';
  return run.relics.map((id) => { const r = RELIC[id]; return `<span class="relic" title="${esc(r.text)}">${r.icon} <b>${esc(r.name)}</b> — ${esc(r.text)}</span>`; }).join('');
}

// ---------------------------------------------------------------- battle engine
function mkCreature(cardId, side, up = 0) {
  const c = CARD[cardId];
  const kw = new Set(c.kw || []);
  return {
    uid: uid++, cardId, side, name: c.name, atk: c.atk + (up ? 1 : 0), hp: c.hp + (up ? 1 : 0), maxhp: c.hp + (up ? 1 : 0),
    kw, thorns: c.thorns || 0, ward: kw.has('ward'), stunned: false, ready: kw.has('rush'), sick: !kw.has('rush'),
    up, intent: null,
  };
}
function spellBonus(side) {
  let b = 0;
  const board = side === 'p' ? B.pboard : B.eboard;
  for (const cr of board) if (CARD[cr.cardId].aura === 'spellpower') b++;
  if (side === 'p' && hasRelic('cinder-lens')) b++;
  return b;
}
function effAtk(cr) {
  let a = cr.atk;
  if (cr.side === 'p' && hasRelic('war-drum') && B.pboard.length >= 3) a++;
  if (cr.side === 'e' && B && B.enraged) a++;
  return a;
}
function log(msg) {
  B.logHist.unshift(B.logCur); B.logCur = msg;
  B.logHist = B.logHist.filter(Boolean).slice(0, 2);
  renderLog();
}
function renderLog() {
  $('blog').innerHTML = B.logCur || '';
  $('bloghist').innerHTML = B.logHist.join(' · ');
  $('status').textContent = (B.logCur || '').replace(/<[^>]+>/g, '');
}
function floatNum(el, text, color) {
  if (!el || SHOT) return;
  const r = el.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'floatnum'; d.textContent = text; d.style.color = color;
  d.style.left = `${r.left + r.width / 2 - 14}px`; d.style.top = `${r.top - 6}px`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 1000);
}
function burst(x, y, color, n = 14) {
  if (SHOT) return;
  const cv = $('fx'), ctx = cv.getContext('2d');
  const parts = [];
  for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 4 - 1, life: 1 });
  let t0 = performance.now();
  (function step(t) {
    const dt = Math.min(32, t - t0); t0 = t;
    ctx.clearRect(0, 0, cv.width, cv.height);
    let alive = false;
    for (const p of parts) {
      p.x += p.vx * dt / 16; p.y += p.vy * dt / 16; p.vy += 0.12 * dt / 16; p.life -= dt / 500;
      if (p.life > 0) { alive = true; ctx.globalAlpha = p.life; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    if (alive) requestAnimationFrame(step); else ctx.clearRect(0, 0, cv.width, cv.height);
  })(t0);
}
function shakeEl(el) { if (!el || SHOT) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
function screenshake() { if (SHOT) return; const a = $('app'); a.classList.remove('screenshake'); void a.offsetWidth; a.classList.add('screenshake'); }

function damageHero(side, amt, sourceCardId) {
  if (amt <= 0 || B.over) return 0;
  let dealt = amt;
  if (side === 'p') {
    const absorbed = Math.min(B.parmor, dealt); B.parmor -= absorbed; dealt -= absorbed;
    B.php -= dealt; run.hp = B.php;
    if (dealt > 0) { sfx.hurt(); shakeEl($('phero')); }
    if (B.php <= 0) {
      if (hasRelic('phoenix-feather') && !run.featherUsed) {
        run.featherUsed = true; B.php = 10; run.hp = 10;
        log('🪶 The <b>Phoenix Feather</b> burns — you rise at 10 HP!');
        sfx.heal();
      } else { endBattle(false); return dealt; }
    }
  } else {
    const absorbed = Math.min(B.earmor, dealt); B.earmor -= absorbed; dealt -= absorbed;
    B.ehp -= dealt;
    if (sourceCardId) { run.stats.damage += dealt; run.mvp[sourceCardId] = (run.mvp[sourceCardId] || 0) + dealt; }
    if (dealt > 0) { sfx.hit(); shakeEl($('ehero')); }
    checkBossPhase();
    if (B.ehp <= 0) { endBattle(true); return dealt; }
  }
  return dealt;
}
function healHero(side, amt) {
  if (side === 'p') { B.php = clamp(B.php + amt, 0, run.maxHp); run.hp = B.php; } else B.ehp = clamp(B.ehp + amt, 0, B.emax);
  sfx.heal();
}
function damageCreature(cr, amt, sourceCardId) {
  if (!cr || amt <= 0 || B.over) return 0;
  if (cr.ward) { cr.ward = false; log(`🛡 <b>${esc(cr.name)}</b>'s Ward negates the damage!`); renderBattle(); return 0; }
  cr.hp -= amt;
  if (sourceCardId && cr.side === 'e') { run.stats.damage += amt; run.mvp[sourceCardId] = (run.mvp[sourceCardId] || 0) + amt; }
  sfx.hit();
  const el = document.querySelector(`[data-uid="${cr.uid}"]`);
  floatNum(el, `-${amt}`, '#ff8a8e'); shakeEl(el);
  if (el) { const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, '#ff7a29'); }
  if (cr.hp <= 0) killCreature(cr);
  return amt;
}
function killCreature(cr) {
  const board = cr.side === 'p' ? B.pboard : B.eboard;
  const i = board.indexOf(cr); if (i < 0) return;
  board.splice(i, 1);
  sfx.die();
  log(`💀 <b>${esc(cr.name)}</b> falls.`);
  if (cr.side === 'p') {
    B.discard.push({ id: cr.cardId, up: cr.up });
    if (hasRelic('blood-vial')) healHero('p', 1);
  } else B.ediscard.push({ id: cr.cardId, up: 0 });
  const c = CARD[cr.cardId];
  const foeSide = cr.side === 'p' ? 'e' : 'p';
  const foeBoard = cr.side === 'p' ? B.eboard : B.pboard;
  if (c.onDeath === 'phoenix') { for (const t of foeBoard.slice()) damageCreature(t, 2, cr.cardId); }
  else if (c.onDeath === 'whelp') damageHero(foeSide, 1, cr.cardId);
  else if (c.onDeath === 'draw1' && cr.side === 'p') drawCards(1);
  else if (c.onDeath === 'rebirth') summon(cr.side, 'phoenix-ash', 0, true);
}
function summon(side, cardId, up = 0, readyNow = false) {
  const board = side === 'p' ? B.pboard : B.eboard;
  if (board.length >= 4) return null;
  const cr = mkCreature(cardId, side, up);
  if (side === 'p' && hasRelic('swift-boots') && !B.bootsUsed) { B.bootsUsed = true; cr.ready = true; cr.sick = false; }
  if (readyNow) { cr.ready = true; cr.sick = false; }
  board.push(cr);
  if (side === 'e' && hasRelic('frost-sigil') && !B.sigilUsed) { B.sigilUsed = true; cr.stunned = true; }
  return cr;
}
function drawCards(n) {
  for (let i = 0; i < n; i++) {
    if (!B.deck.length) { if (!B.discard.length) return; B.deck = shuffled(B.discard); B.discard = []; log('♻ Your discard shuffles back into your deck.'); }
    if (B.hand.length < 10) B.hand.push(B.deck.pop());
  }
}
function foeDraw(n) {
  for (let i = 0; i < n; i++) {
    if (!B.edeck.length) { if (!B.ediscard.length) return; B.edeck = shuffled(B.ediscard); B.ediscard = []; }
    B.ehand.push(B.edeck.pop());
  }
}
function guardsOf(side) { return (side === 'p' ? B.pboard : B.eboard).filter((c) => c.kw.has('guard')); }
function computeIntents() {
  for (const cr of B.eboard) {
    if (cr.stunned) { cr.intent = { kind: 'stun', text: '❄ stunned' }; continue; }
    if (cr.sick) { cr.intent = { kind: 'idle', text: '… charging' }; continue; }
    const g = guardsOf('p');
    const short = (n) => esc(n.split(' ').pop());
    if (g.length) { const t = g.slice().sort((a, b) => a.hp - b.hp)[0]; cr.intent = { kind: 'attack', target: t.uid, text: `⚔ ${effAtk(cr)} dmg → ${short(t.name)}` }; continue; }
    // Brutes hunt creatures they can kill; others go for the hero.
    const killable = B.pboard.filter((c) => c.hp <= effAtk(cr) + (cr.kw.has('venom') ? 2 : 0));
    if (killable.length && cr.atk >= 4) {
      const t = killable.slice().sort((a, b) => b.atk - a.atk)[0];
      cr.intent = { kind: 'attack', target: t.uid, text: `⚔ ${effAtk(cr)} dmg → ${short(t.name)}` };
    } else cr.intent = { kind: 'attack', target: 'hero', text: `⚔ ${effAtk(cr)} dmg → YOU` };
  }
}
function incomingDamage() {
  let sum = 0;
  for (const cr of B.eboard) if (cr.intent && cr.intent.kind === 'attack' && cr.intent.target === 'hero') sum += effAtk(cr);
  return sum;
}
function lethalNow() {
  let dmg = 0;
  for (const cr of B.pboard) if (cr.ready && !cr.stunned) dmg += effAtk(cr);
  for (const h of B.hand) { const c = CARD[h.id]; if (c.fx === 'dmgAny' && c.cost <= B.energy) dmg += c.amt + spellBonus('p'); }
  if (run.hero.power.kind === 'dmg1' && B.energy >= 2 && B.powerLeft > 0) dmg += 1;
  return dmg >= B.ehp + B.earmor && B.ehp > 0;
}
function attackCreature(attacker, target) {
  // target: creature or 'hero'
  attacker.ready = false;
  const aEl = document.querySelector(`[data-uid="${attacker.uid}"]`);
  if (aEl && !SHOT) { aEl.classList.add(attacker.side === 'p' ? 'lunge' : 'lungedown'); }
  const venomBonus = attacker.kw.has('venom') && target !== 'hero' ? 2 : 0;
  const dmg = effAtk(attacker) + venomBonus;
  let dealtToHero = 0;
  if (target === 'hero') {
    dealtToHero = damageHero(attacker.side === 'p' ? 'e' : 'p', dmg, attacker.side === 'p' ? attacker.cardId : null);
    if (attacker.side === 'e' && hasRelic('thorn-crown') && dealtToHero > 0) damageCreature(attacker, 1, null);
  } else {
    const back = effAtk(target);
    damageCreature(target, dmg, attacker.side === 'p' ? attacker.cardId : null);
    if (target.hp > 0 || true) damageCreature(attacker, back, target.side === 'p' ? target.cardId : null);
    if (target.thorns > 0) damageCreature(attacker, target.thorns, target.side === 'p' ? target.cardId : null);
    if (attacker.thorns > 0 && target.hp > 0) damageCreature(target, attacker.thorns, attacker.side === 'p' ? attacker.cardId : null);
  }
  if (attacker.kw.has('lifesteal') && attacker.hp > 0) {
    const healed = target === 'hero' ? dealtToHero : dmg;
    if (healed > 0) { healHero(attacker.side, healed); log(`🩸 <b>${esc(attacker.name)}</b> drinks deep (+${healed} HP).`); }
  }
  if (attacker.kw.has('frenzy') && attacker.hp > 0) { attacker.atk++; log(`🔥 <b>${esc(attacker.name)}</b>'s Frenzy grows (+1 Attack).`); }
  computeIntents();
}
function checkBossPhase() {
  if (!B.foe.boss || B.over) return;
  const frac = B.ehp / B.emax;
  if (B.foe.boss === 'saint') {
    if (frac <= 0.66 && B.phase < 1) {
      B.phase = 1; B.earmor += 3; healHero('e', 3); summon('e', 'ash-guard', 0, true);
      log('✨ <b>The Hollow Saint</b> raises a halo: +3 Armor, heals 3, summons an Ash Guard!');
      banner('Halo Rising', 'The Saint grows brighter — and harder to kill.');
    } else if (frac <= 0.33 && B.phase < 2) {
      B.phase = 2; summon('e', 'phoenix-herald', 0, true);
      log('🕯 <b>The Hollow Saint</b> calls its choir: a Phoenix Herald joins!');
      banner('The Choir Answers', 'The Saint is desperate now.');
    }
  } else if (B.foe.boss === 'sovereign') {
    if (frac <= 0.5 && B.phase < 1) {
      B.phase = 1; B.enraged = true;
      log('👑 <b>The Ashen Sovereign</b> ENRAGES: its creatures gain +1 Attack!');
      banner('Sovereign Enrage', 'The crown burns brighter.');
      screenshake();
    } else if (frac <= 0.25 && B.phase < 2) {
      B.phase = 2;
      log('☄ <b>Crownfall!</b> The Sovereign deals 2 to all your creatures and summons a Phoenix Herald!');
      banner('Crownfall', 'The throne itself strikes.');
      for (const t of B.pboard.slice()) damageCreature(t, 2, null);
      summon('e', 'phoenix-herald', 0, false);
      screenshake();
    }
  }
}
function banner(title, sub) {
  if (SHOT || BOT) return;
  const b = $('banner'); b.innerHTML = `${esc(title)}<small>${esc(sub)}</small>`; b.classList.remove('hidden');
  setTimeout(() => b.classList.add('hidden'), 1600);
}
function turnBanner(text) {
  if (SHOT || BOT) return;
  const b = $('turnbanner'); b.textContent = text; b.classList.remove('hidden');
  setTimeout(() => b.classList.add('hidden'), 900);
}

// ---------------------------------------------------------------- playing cards
function needsTarget(c) {
  if (c.type === 'creature') return c.onPlay === 'ping1' || c.onPlay === 'reap' || c.onPlay === 'djinn';
  return ['dmgAny', 'dmgStun', 'buff', 'swap', 'chain', 'chainBig', 'harvest', 'sacrifice'].includes(c.fx);
}
function validTargets(c, side) {
  const mine = side === 'p' ? B.pboard : B.eboard;
  const theirs = side === 'p' ? B.eboard : B.pboard;
  if (c.fx === 'buff' || c.fx === 'sacrifice') return mine.map((x) => x.uid);
  if (c.fx === 'swap') return [...mine, ...theirs].map((x) => x.uid);
  if (c.fx === 'dmgAny' || c.onPlay === 'ping1') return [...theirs.map((x) => x.uid), 'hero'];
  return theirs.map((x) => x.uid);
}
function findCreature(uidv) { return B.pboard.find((c) => c.uid === uidv) || B.eboard.find((c) => c.uid === uidv); }
function castSpell(c, side, target, sourceId) {
  const foe = side === 'p' ? 'e' : 'p';
  const foeBoard = side === 'p' ? B.eboard : B.pboard;
  const myBoard = side === 'p' ? B.pboard : B.eboard;
  const bonus = spellBonus(side);
  const dmg = (n) => n + bonus;
  const t = target === 'hero' ? 'hero' : findCreature(target);
  switch (c.fx) {
    case 'energy': if (side === 'p') B.energy += c.amt; else B.eenergy += c.amt; break;
    case 'dmgAny': if (t === 'hero') damageHero(foe, dmg(c.amt), sourceId); else if (t) damageCreature(t, dmg(c.amt), sourceId); break;
    case 'dmgStun': if (t && t !== 'hero') { damageCreature(t, dmg(c.amt), sourceId); if (t.hp > 0) { t.stunned = true; log(`❄ <b>${esc(t.name)}</b> is Stunned!`); } } break;
    case 'heal': healHero(side, c.amt); break;
    case 'armor': if (side === 'p') B.parmor += c.amt; else B.earmor += c.amt; break;
    case 'buff': if (t && t !== 'hero') { t.atk += c.atk; t.hp += c.hp; t.maxhp += c.hp; (c.kw || []).forEach((k) => t.kw.add(k)); } break;
    case 'rally': for (const cr of myBoard) cr.atk += c.amt; break;
    case 'chain': if (t && t !== 'hero') { damageCreature(t, dmg(c.amt), sourceId); damageHero(foe, 1, sourceId); } break;
    case 'chainBig': if (t && t !== 'hero') { damageCreature(t, dmg(c.amt), sourceId); const others = foeBoard.filter((x) => x !== t && x.hp > 0); if (others.length) damageCreature(pick(others), dmg(2), sourceId); } break;
    case 'aoe': for (const x of foeBoard.slice()) damageCreature(x, dmg(c.amt), sourceId); break;
    case 'aoeStun': for (const x of foeBoard.slice()) { damageCreature(x, dmg(c.amt), sourceId); if (x.hp > 0) x.stunned = true; } log('❄ The enemy line freezes solid!'); break;
    case 'crown': for (const x of foeBoard.slice()) damageCreature(x, dmg(c.amt), sourceId); if (side === 'p') B.parmor += 3; else B.earmor += 3; break;
    case 'swap': if (t && t !== 'hero') { const a = t.atk; t.atk = t.hp; t.hp = a; t.maxhp = Math.max(t.maxhp, t.hp); log(`🔀 <b>${esc(t.name)}</b> becomes a ${t.atk}/${t.hp}!`); if (t.hp <= 0) killCreature(t); } break;
    case 'wardAll': for (const cr of myBoard) cr.ward = true; break;
    case 'harvest': if (t && t !== 'hero') { const before = t.hp; damageCreature(t, dmg(c.amt), sourceId); if (before > 0 && t.hp <= 0 && side === 'p') drawCards(1); } break;
    case 'sacrifice': if (t && t !== 'hero') { log(`🩸 You sacrifice <b>${esc(t.name)}</b>.`); t.hp = 0; killCreature(t); if (side === 'p') { drawCards(2); B.energy += 1; } } break;
    case 'recall': case 'recall2': {
      if (side !== 'p') break;
      const n = c.fx === 'recall2' ? 2 : 1;
      const fallen = B.discard.filter((d) => CARD[d.id].type === 'creature').sort((a, b) => (CARD[b.id].atk + CARD[b.id].hp) - (CARD[a.id].atk + CARD[a.id].hp));
      if (!fallen.length) { log('🪶 The ash is empty — nothing to recall.'); break; }
      for (let i = 0; i < Math.min(n, fallen.length); i++) {
        const d = fallen[i]; B.discard.splice(B.discard.indexOf(d), 1); B.hand.push(d);
        log(`🪶 <b>${esc(CARD[d.id].name)}</b> returns from the ash!`);
      }
      break;
    }
    case 'stasis': for (const x of foeBoard) x.stunned = true; if (side === 'p') drawCards(1); log('❄ Time stops for the enemy line!'); break;
    case 'tithe': if (side === 'p') { damageHero('p', 3, null); if (!B.over) { drawCards(3); B.energy += 1; } } break;
    case 'curseBurn': if (side === 'p') damageHero('p', 2, null); break;
    case 'curseHollow': if (side === 'p') B.energyDebt += 1; break;
  }
  computeIntents();
}
function resolveOnPlay(cr, target) {
  const c = CARD[cr.cardId];
  const foeBoard = cr.side === 'p' ? B.eboard : B.pboard;
  const myBoard = cr.side === 'p' ? B.pboard : B.eboard;
  switch (c.onPlay) {
    case 'ping1': { const t = target === 'hero' ? 'hero' : findCreature(target); if (t === 'hero') damageHero(cr.side === 'p' ? 'e' : 'p', 1, cr.cardId); else if (t) damageCreature(t, 1, cr.cardId); break; }
    case 'reap': { const t = findCreature(target); if (t) damageCreature(t, 2, cr.cardId); break; }
    case 'djinn': { const t = findCreature(target); if (t) { damageCreature(t, 2, cr.cardId); damageHero(cr.side === 'p' ? 'e' : 'p', 1, cr.cardId); } break; }
    case 'mirror': { const others = myBoard.filter((x) => x !== cr); if (others.length) { const s = others.slice().sort((a, b) => (effAtk(b) + b.hp) - (effAtk(a) + a.hp))[0]; cr.atk = effAtk(s); cr.hp = s.hp; cr.maxhp = s.hp; log(`🪞 <b>Mirror Wisp</b> copies <b>${esc(s.name)}</b> (${cr.atk}/${cr.hp})!`); } break; }
    case 'mirrorAny': { const all = [...B.pboard, ...B.eboard].filter((x) => x !== cr); if (all.length) { const s = all.slice().sort((a, b) => (effAtk(b) + b.hp) - (effAtk(a) + a.hp))[0]; cr.atk = effAtk(s); cr.hp = s.hp; cr.maxhp = s.hp; log(`🪞 <b>Mirror Duelist</b> copies <b>${esc(s.name)}</b> (${cr.atk}/${cr.hp})!`); } break; }
    case 'frostNovaPlay': for (const x of foeBoard) x.stunned = true; log('🐉 The Frost Dragon’s shadow snows — the enemy line is Stunned!'); break;
    case 'draw2': if (cr.side === 'p') drawCards(2); else foeDraw(2); break;
  }
  computeIntents();
}
function playFromHand(idx, target) {
  if (busy || B.over || B.enemyTurn) return false;
  const h = B.hand[idx]; if (!h) return false;
  const c = CARD[h.id];
  if (c.cost > B.energy) { log(`⚡ Not enough energy for <b>${esc(c.name)}</b> (needs ${c.cost}).`); return false; }
  if (c.type === 'creature' && B.pboard.length >= 4) { log('🃏 Your board is full (4 creatures).'); return false; }
  if (needsTarget(c)) {
    const valid = validTargets(c, 'p');
    if (!valid.length) { log(`🎯 <b>${esc(c.name)}</b> has no valid target.`); return false; }
    if (target === undefined) { targetMode = { kind: 'card', idx, valid }; renderBattle(); return true; }
    if (!valid.includes(target)) return false;
  }
  B.energy -= c.cost;
  B.hand.splice(idx, 1);
  B.mulligan = false;
  run.stats.played++;
  sfx.play();
  log(`🃏 You play <b>${esc(c.name)}</b>.`);
  if (c.type === 'creature') {
    const cr = summon('p', h.id, h.up);
    if (cr) resolveOnPlay(cr, target);
  } else {
    castSpell(c, 'p', target, h.id);
    if (!c.exhaust) B.discard.push(h);
  }
  targetMode = null;
  computeIntents();
  renderBattle();
  return true;
}
function usePower(target) {
  if (busy || B.over || B.enemyTurn) return false;
  if (B.powerLeft <= 0 || B.energy < 2) return false;
  const p = run.hero.power;
  if (p.kind === 'dmg1' && target === undefined) {
    targetMode = { kind: 'power', valid: [...B.eboard.map((x) => x.uid), 'hero'] };
    renderBattle(); return true;
  }
  if (p.kind === 'briar' && B.pboard.length >= 4) { log('🌿 No room for a Briar — your board is full.'); return false; }
  B.energy -= 2; B.powerLeft--; run.stats.powers++;
  sfx.power();
  log(`⚡ <b>${esc(p.name)}</b>!`);
  if (p.kind === 'dmg1') { if (target === 'hero') damageHero('e', 1, null); else { const t = findCreature(target); if (t) damageCreature(t, 1, null); } }
  else if (p.kind === 'draw1') drawCards(1);
  else if (p.kind === 'briar') summon('p', 'briar-token', 0);
  targetMode = null;
  computeIntents();
  renderBattle();
  return true;
}
function doAttack(attackerUid, target) {
  if (busy || B.over || B.enemyTurn) return false;
  const a = B.pboard.find((c) => c.uid === attackerUid);
  if (!a || !a.ready || a.stunned) return false;
  const g = guardsOf('e');
  if (target === 'hero' && g.length) { log(`🛡 <b>${esc(g[0].name)}</b> has Guard — you must attack it first!`); return false; }
  if (target !== 'hero') {
    const t = B.eboard.find((c) => c.uid === target);
    if (!t) return false;
    if (g.length && !t.kw.has('guard')) { log(`🛡 <b>${esc(g[0].name)}</b> has Guard — attack it first!`); return false; }
    log(`⚔ <b>${esc(a.name)}</b> attacks <b>${esc(t.name)}</b>!`);
    attackCreature(a, t);
  } else {
    log(`⚔ <b>${esc(a.name)}</b> strikes the enemy hero!`);
    attackCreature(a, 'hero');
  }
  targetMode = null;
  renderBattle();
  return true;
}
function startPlayerTurn(first) {
  B.turn++;
  run.stats.turns++;
  B.maxEnergy = clamp(2 + B.turn, 3, 6);
  B.energy = B.maxEnergy - (B.energyDebt || 0); B.energyDebt = 0;
  B.powerLeft = hasRelic('ember-hourglass') ? 2 : 1;
  for (const cr of B.pboard) { if (cr.stunned) { cr.stunned = false; cr.ready = false; } else cr.ready = true; cr.sick = false; }
  if (!first) drawCards(1);
  B.enemyTurn = false;
  computeIntents();
  turnBanner(`Your turn ${B.turn}`);
  sfx.turn();
  renderBattle();
}
function endTurn() {
  if (busy || B.over || B.enemyTurn) return;
  targetMode = null;
  B.enemyTurn = true;
  renderBattle();
  const delay = BOT || SHOT ? 30 : 650;
  setTimeout(enemyTurn, delay);
}
function enemyTurn() {
  if (B.over) return;
  turnBanner('Enemy turn');
  B.eenergy = clamp(1 + B.turn, 2, 5);
  foeDraw(1);
  // Boss powers
  if (B.foe.boss === 'saint' && B.turn % 3 === 0) { healHero('e', 2); log('✨ The Hollow Saint’s halo mends it (+2 HP).'); }
  if (B.foe.boss === 'sovereign' && B.phase >= 1) { damageHero('p', 1, null); log('👑 The Sovereign’s crown burns you for 1.'); if (B.over) return; }
  // Play cards: creatures first (highest cost), then spells.
  let guard = 0;
  while (guard++ < 8 && !B.over) {
    const playable = B.ehand.map((h, i) => ({ h, i, c: CARD[h.id] })).filter(({ c }) => c.cost <= B.eenergy && !(c.type === 'creature' && B.eboard.length >= 4) && c.rarity !== 'curse');
    if (!playable.length) break;
    playable.sort((a, b) => (b.c.type === 'creature') - (a.c.type === 'creature') || b.c.cost - a.c.cost);
    const { h, i, c } = playable[0];
    B.eenergy -= c.cost; B.ehand.splice(i, 1);
    log(`🃏 <b>${esc(B.foe.name)}</b> plays <b>${esc(c.name)}</b>.`);
    sfx.play();
    if (c.type === 'creature') {
      const cr = summon('e', h.id, 0);
      if (cr) {
        let tgt;
        if (needsTarget(c)) { const v = validTargets(c, 'e'); tgt = v.includes('hero') && rnd() < 0.4 ? 'hero' : v[0]; }
        resolveOnPlay(cr, tgt);
      }
    } else {
      let tgt;
      if (needsTarget(c)) {
        const v = validTargets(c, 'e');
        if (!v.length) { B.ediscard.push(h); continue; }
        if (c.fx === 'dmgAny') tgt = B.php <= c.amt ? 'hero' : (v.find((x) => x !== 'hero') ?? 'hero');
        else tgt = v[0];
      }
      castSpell(c, 'e', tgt, null);
      if (!c.exhaust) B.ediscard.push(h);
    }
    if (B.over) return;
  }
  // Attacks follow intents (recomputed live so Guard changes apply).
  computeIntents();
  for (const cr of B.eboard.slice()) {
    if (B.over) return;
    if (cr.stunned) { cr.stunned = false; log(`❄ <b>${esc(cr.name)}</b> is Stunned and skips its attack.`); continue; }
    if (cr.sick || !cr.intent || cr.intent.kind !== 'attack') continue;
    let target = cr.intent.target;
    const g = guardsOf('p');
    if (g.length && (target === 'hero' || !(findCreature(target) || {}).kw?.has('guard'))) target = g[0].uid;
    if (target === 'hero') { log(`⚔ <b>${esc(cr.name)}</b> hits YOU for ${effAtk(cr)}!`); attackCreature(cr, 'hero'); }
    else { const t = findCreature(target); if (t && t.side === 'p') { log(`⚔ <b>${esc(cr.name)}</b> attacks <b>${esc(t.name)}</b>.`); attackCreature(cr, t); } }
    if (B.over) return;
  }
  for (const cr of B.eboard) { cr.sick = false; cr.ready = true; }
  computeIntents();
  renderBattle();
  setTimeout(() => startPlayerTurn(false), BOT || SHOT ? 30 : 450);
}
function foeForFloor(floor, kind) {
  if (floor === 5) return FOE['hollow-saint'];
  if (floor === 10) return FOE['ashen-sovereign'];
  if (run.endless && floor % 5 === 0) return FOE['ashen-sovereign'];
  const elites = FOES.filter((f) => f.elite);
  const normals = FOES.filter((f) => !f.elite && !f.boss);
  if (kind === 'elite') return pick(elites);
  const band = normals.filter((f) => Math.abs(f.hp - (10 + floor * 1.6)) <= 4);
  return pick(band.length ? band : normals);
}
function startBattle(kind) {
  const foe = foeForFloor(run.floor, kind);
  const d = DIFF[run.diff];
  const endlessScale = run.endless ? 1 + (run.floor - 10) * 0.06 : 1;
  const ehp = Math.round(foe.hp * d.foeHp * endlessScale);
  B = {
    foe, kind, php: run.hp, parmor: hasRelic('iron-charm') ? 2 : 0,
    ehp, emax: ehp, earmor: 0, enraged: false, phase: 0,
    pboard: [], eboard: [], hand: [], deck: shuffled(run.deck.map((x) => ({ ...x }))), discard: [],
    ehand: [], edeck: shuffled(foe.deck.map((id) => ({ id, up: 0 }))), ediscard: [],
    energy: 3, maxEnergy: 3, eenergy: 3, energyDebt: 0, powerLeft: 1, turn: 0,
    mulligan: true, over: false, enemyTurn: false, bootsUsed: false, sigilUsed: false,
    logCur: '', logHist: [],
  };
  if (hasRelic('second-wind') && run.hp < run.maxHp / 2) { healHero('p', 2); }
  drawCards(5 + (hasRelic('tide-pearl') ? 1 : 0));
  foeDraw(3);
  if (foe.mirrorStart && run.deck.length) {
    const best = run.deck.filter((x) => CARD[x.id].type === 'creature').sort((a, b) => (CARD[b.id].atk + CARD[b.id].hp) - (CARD[a.id].atk + CARD[a.id].hp))[0];
    if (best) { const cr = summon('e', 'mirror-wisp', 0); if (cr) { cr.atk = CARD[best.id].atk; cr.hp = CARD[best.id].hp; cr.maxhp = CARD[best.id].hp; } }
  }
  run.path.push(kind === 'boss' ? '👑' : kind === 'elite' ? '💀' : '⚔');
  showScreen('battle');
  log(`⚔ Floor ${run.floor}: <b>${esc(foe.name)}</b> (${ehp} HP) blocks the stairs!`);
  banner(foe.name, foe.boss ? 'A boss of the tower.' : foe.elite ? 'An elite foe!' : `Floor ${run.floor} — ${FLOOR_NAMES[clamp(run.floor, 1, 10) - 1]}`);
  startPlayerTurn(true);
}
function endBattle(won) {
  if (B.over) return;
  B.over = true;
  renderBattle();
  const finish = () => {
    if (won) {
      run.stats.battles++;
      if (B.kind === 'elite') run.stats.elites++;
      run.stats.floors = Math.max(run.stats.floors, run.endless ? run.floor : run.floor);
      const base = B.foe.boss ? 47 : B.kind === 'elite' ? 25 : 12 + ri(7);
      let gain = Math.round(base * (hasRelic('ember-purse') ? 1.5 : 1)) + (B.kind === 'elite' && hasRelic('golden-idol') ? 10 : 0);
      run.embers += gain; run.stats.embersEarned += gain;
      healRun(3);
      sfx.coin(); sfx.win();
      if (run.floor === 10 && !run.endless) { run.won = true; showEnd(true); return; }
      showDraft(gain);
    } else {
      sfx.lose();
      showEnd(false);
    }
  };
  setTimeout(finish, BOT || SHOT ? 40 : 900);
}

// ---------------------------------------------------------------- rendering
const SCREENS = ['title', 'map', 'battle', 'draft', 'node', 'end'];
function showScreen(name) {
  screen = name;
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
  renderHeader();
}
function renderHeader() {
  if (run) {
    $('hpill').innerHTML = `❤ <b>${run.hp}</b>/${run.maxHp}`;
    $('fpill').innerHTML = run.endless ? `Floor <b>${run.floor}</b> ∞` : `Floor <b>${run.floor}/10</b>`;
    $('epill').innerHTML = `🪙 <b>${run.embers}</b> embers`;
    $('dpill').innerHTML = `Deck <b>${run.deck.length}</b>`;
  } else {
    $('hpill').innerHTML = '❤ <b>30</b>/30'; $('fpill').innerHTML = 'Floor <b>—</b>';
    $('epill').innerHTML = '🪙 <b>0</b> embers'; $('dpill').innerHTML = 'Deck <b>10</b>';
  }
  $('mutebtn').textContent = muted ? 'Sound: off (M)' : 'Sound: on (M)';
}
function kwTags(c) {
  const tags = [];
  const kw = c.kw || [];
  if (kw.includes('guard')) tags.push('GUARD');
  if (kw.includes('rush')) tags.push('RUSH');
  if (kw.includes('venom')) tags.push('VENOM');
  if (kw.includes('ward')) tags.push('WARD');
  if (kw.includes('lifesteal')) tags.push('LIFESTEAL');
  if (kw.includes('thorns')) tags.push(`THORNS ${c.thorns || 1}`);
  if (kw.includes('frenzy')) tags.push('FRENZY');
  if (c.exhaust) tags.push('EXHAUST');
  return tags;
}
function cardHTML(c, opts = {}) {
  const tags = kwTags(c).map((t) => `<i>${t}</i>`).join('');
  const stats = c.type === 'creature'
    ? `<span class="atk">${opts.atk ?? c.atk}</span><span class="hp ${opts.hurt ? 'hurt' : ''}">${opts.hp ?? c.hp}</span>` : '';
  return `<span class="cost">${c.cost}</span><span class="cname">${esc(c.name)}${opts.up ? ' ✦' : ''}</span>
    <span class="art">${artSVG(c)}</span><span class="kw">${tags}</span>
    <span class="ctext">${c.text}</span><span class="ctype">${c.rarity} ${c.type}</span>${stats}`;
}
function boardCardEl(cr) {
  const c = CARD[cr.cardId];
  const el = document.createElement('button');
  el.className = `card r-${c.rarity}` + (cr.stunned ? ' stunned' : '');
  el.dataset.uid = cr.uid;
  el.innerHTML = cardHTML(c, { atk: effAtk(cr), hp: cr.hp, hurt: cr.hp < cr.maxhp, up: cr.up });
  if (cr.ward) el.innerHTML += '<span class="wardpip">🛡</span>';
  if (cr.stunned) el.innerHTML += '<span class="stunpip">❄</span>';
  if (cr.side === 'e' && cr.intent) {
    const cls = cr.intent.kind === 'stun' ? 'stun' : cr.intent.kind === 'idle' ? 'idle' : '';
    el.innerHTML += `<span class="intent ${cls}">${cr.intent.text}</span>`;
  }
  if (cr.side === 'p' && cr.ready && !cr.stunned && !B.enemyTurn && !B.over) {
    el.classList.add('playable', 'readyglow');
    el.innerHTML += '<span class="readypip">▶ READY</span>';
  }
  if (targetMode && targetMode.valid.includes(cr.uid)) el.classList.add('targetable');
  if (targetMode && targetMode.kind === 'attack' && targetMode.uid === cr.uid) el.classList.add('selected');
  el.addEventListener('click', () => onBoardClick(cr));
  el.addEventListener('mouseenter', () => showInspect(c, cr));
  el.addEventListener('mouseleave', hideInspect);
  return el;
}
function handCardEl(h, idx) {
  const c = CARD[h.id];
  const el = document.createElement('button');
  const afford = c.cost <= B.energy && !B.enemyTurn && !B.over;
  el.className = `card r-${c.rarity}` + (afford ? ' playable' : ' unaffordable') + (idx === focusIdx ? ' focused' : '');
  if (targetMode && targetMode.kind === 'card' && targetMode.idx === idx) el.classList.add('selected');
  el.innerHTML = cardHTML(c, { atk: c.type === 'creature' ? c.atk + (h.up ? 1 : 0) : undefined, hp: c.type === 'creature' ? c.hp + (h.up ? 1 : 0) : undefined, up: h.up });
  el.addEventListener('click', () => { focusIdx = idx; playFromHand(idx); });
  el.addEventListener('mouseenter', () => showInspect(c));
  el.addEventListener('mouseleave', hideInspect);
  return el;
}
function showInspect(c, cr) {
  const box = $('inspect');
  const gloss = [];
  const words = [...(c.kw || []), c.exhaust ? 'exhaust' : '', c.rarity === 'curse' ? 'curse' : '', c.fx === 'swap' ? 'swap' : '', c.fx?.startsWith('recall') ? 'recall' : '', c.onPlay?.startsWith('mirror') ? 'mirror' : '', c.fx === 'sacrifice' ? 'sacrifice' : '', c.fx?.startsWith('chain') ? 'chain' : '', c.fx === 'armor' || c.fx === 'crown' ? 'armor' : '', c.fx === 'dmgStun' || c.fx === 'aoeStun' || c.fx === 'stasis' ? 'stun' : ''].filter(Boolean);
  for (const w of [...new Set(words)]) if (KEYWORD_GLOSS[w]) gloss.push(KEYWORD_GLOSS[w]);
  box.innerHTML = `<h3>${esc(c.name)}</h3><div class="imeta">${c.rarity} ${c.type} · ${c.cost}⚡${c.type === 'creature' ? ` · ${cr ? effAtk(cr) : c.atk}/${cr ? cr.hp : c.hp}` : ''}</div><p>${c.text}</p>${c.flavor ? `<p style="font-style:italic;color:var(--dim)">${esc(c.flavor)}</p>` : ''}${gloss.length ? `<div class="gloss">${gloss.join('<br>')}</div>` : ''}`;
  box.classList.remove('hidden');
}
function hideInspect() { $('inspect').classList.add('hidden'); }
function renderBattle() {
  if (!B) return;
  renderHeader();
  $('eface').innerHTML = faceSVG(B.foe.face, B.foe.hue);
  $('ename').textContent = B.foe.name;
  $('esub').textContent = B.foe.sub;
  $('ehpbar').style.width = `${clamp(B.ehp / B.emax * 100, 0, 100)}%`;
  $('ehpnum').textContent = `❤ ${Math.max(0, B.ehp)}/${B.emax}${B.earmor ? ` · 🛡${B.earmor}` : ''} · deck ${B.edeck.length}`;
  $('ehero').querySelector('.lethal')?.remove();
  if (lethalNow()) { const s = document.createElement('span'); s.className = 'lethal'; s.textContent = '☠ LETHAL'; $('ehero').appendChild(s); }
  $('ehero').classList.toggle('targetable', !!(targetMode && targetMode.valid.includes('hero')));
  $('ehands').innerHTML = B.ehand.map(() => `<span class="card back">${backSVG()}</span>`).join('');
  $('pface').innerHTML = faceSVG(run.hero.face, run.hero.hue);
  $('pname').textContent = `You, the ${run.hero.name}`;
  $('psub').textContent = `floor ${run.floor} · ${B.kind}${run.relics.length ? ' · ' + run.relics.map((id) => RELIC[id].icon).join(' ') : ''}`;
  $('phpbar').style.width = `${clamp(B.php / run.maxHp * 100, 0, 100)}%`;
  $('phpnum').textContent = `❤ ${Math.max(0, B.php)}/${run.maxHp}${B.parmor ? ` · 🛡${B.parmor}` : ''} · deck ${B.deck.length} · discard ${B.discard.length}`;
  const eb = $('eboard'); eb.innerHTML = '';
  for (const cr of B.eboard) eb.appendChild(boardCardEl(cr));
  for (let i = B.eboard.length; i < 4; i++) { const s = document.createElement('div'); s.className = 'slot'; s.textContent = '·'; eb.appendChild(s); }
  const pb = $('pboard'); pb.innerHTML = '';
  for (const cr of B.pboard) pb.appendChild(boardCardEl(cr));
  for (let i = B.pboard.length; i < 4; i++) { const s = document.createElement('div'); s.className = 'slot'; s.textContent = '·'; pb.appendChild(s); }
  $('vstext').textContent = B.over ? '⚔ battle over ⚔' : B.enemyTurn ? '⚔ enemy turn ⚔' : `⚔ turn ${B.turn} — your move ⚔`;
  const orbs = [];
  for (let i = 0; i < B.maxEnergy; i++) orbs.push(`<span class="orb ${i < B.energy ? 'on' : ''}"></span>`);
  $('energybox').innerHTML = `⚡ ${orbs.join('')} <b>${B.energy}</b>`;
  const pb2 = $('powerbtn');
  pb2.textContent = `⚡2 ${run.hero.power.name}${hasRelic('ember-hourglass') && B.powerLeft > 0 ? ` (${B.powerLeft} left)` : ''}`;
  pb2.title = run.hero.power.text;
  pb2.disabled = B.energy < 2 || B.powerLeft <= 0 || B.enemyTurn || B.over;
  const inc = incomingDamage();
  const pill = $('incomingpill');
  if (inc > 0 && !B.over) {
    pill.classList.remove('hidden');
    pill.textContent = `⚠ Incoming ${inc}${B.parmor ? ` (armor absorbs ${Math.min(B.parmor, inc)})` : ''}`;
  } else pill.classList.add('hidden');
  $('mullbtn').classList.toggle('hidden', !(B.mulligan && B.turn === 1 && !B.over));
  $('endbtn').disabled = B.enemyTurn || B.over;
  const hand = $('hand'); hand.innerHTML = '';
  B.hand.forEach((h, i) => hand.appendChild(handCardEl(h, i)));
  renderLog();
  renderCoach();
}
function renderCoach() {
  const coach = $('coach');
  if (!B || B.over) { coach.classList.add('hidden'); return; }
  let tip = '';
  if (SHOT === 'battle') tip = '💡 Coach: Phoenix is selected and can finish the Herald — click a glowing target, or freeze the board with <b>Frost Nova</b> first.';
  else if (run.stats.battles > 0 || run.floor > 1) { coach.classList.add('hidden'); return; }
  else if (B.mulligan) tip = '👋 <b>Step 1 of 3 — your hand.</b> Happy with these cards? You may <b>mulligan</b> once for a fresh hand, or just play.';
  else if (B.pboard.length === 0) tip = '👋 <b>Step 2 of 3 — play cards.</b> Click a card in your hand to play it. The ⚡ orbs are your energy; the gem on each card is its cost.';
  else if (B.pboard.some((c) => c.ready)) tip = '👋 <b>Step 3 of 3 — attack.</b> A glowing ▶ READY creature can strike: click it, then click a target. The red tags above enemies show their next move!';
  else tip = '👋 Nothing left to play? Press <b>End turn (E)</b> — but check the ⚠ Incoming warning: that is the damage heading your way.';
  coach.innerHTML = `${tip} <button id="coachx">Got it</button>`;
  coach.classList.remove('hidden');
  $('coachx').addEventListener('click', () => { coach.classList.add('hidden'); run.coachOff = true; });
  if (run.coachOff && SHOT !== 'battle') coach.classList.add('hidden');
}
function onBoardClick(cr) {
  if (busy || B.over || B.enemyTurn) return;
  if (targetMode) {
    if (!targetMode.valid.includes(cr.uid)) { log('🎯 That is not a valid target.'); return; }
    if (targetMode.kind === 'card') playFromHand(targetMode.idx, cr.uid);
    else if (targetMode.kind === 'power') usePower(cr.uid);
    else if (targetMode.kind === 'attack') doAttack(targetMode.uid, cr.uid);
    return;
  }
  if (cr.side === 'p') {
    if (!cr.ready || cr.stunned) { log(`💤 <b>${esc(cr.name)}</b> ${cr.stunned ? 'is Stunned' : 'needs a turn before attacking'}.`); return; }
    const g = guardsOf('e');
    const valid = g.length ? g.map((x) => x.uid) : [...B.eboard.map((x) => x.uid), 'hero'];
    targetMode = { kind: 'attack', uid: cr.uid, valid };
    sfx.select();
    log(`⚔ <b>${esc(cr.name)}</b> readies — choose a target${g.length ? ' (Guard first!)' : ''}.`);
    renderBattle();
  }
}

// ---------------------------------------------------------------- map & nodes
function showMap() {
  showScreen('map');
  const f = run.floor;
  $('maptitle').textContent = run.endless ? `The Endless Ash — Floor ${f}` : `Floor ${f}: ${FLOOR_NAMES[clamp(f, 1, 10) - 1]}`;
  $('mapsub').textContent = run.endless ? 'The ash deepens. How far can you climb?' : f === 5 ? 'The Hollow Saint waits above.' : f === 10 ? 'The Ashen Sovereign awaits. End this.' : 'Choose your path upward.';
  $('tower').innerHTML = towerHTML(f);
  $('maprelics').innerHTML = relicRowHTML();
  $('decklist').classList.add('hidden');
  const choices = $('choices'); choices.innerHTML = '';
  const nodes = genNodes(f);
  for (const n of nodes) {
    const b = document.createElement('button');
    b.className = 'nodebtn'; b.dataset.node = n.kind;
    b.innerHTML = `<span class="nic">${n.icon}</span><span><b>${n.title}</b><small>${n.sub}</small></span>`;
    b.addEventListener('click', () => enterNode(n.kind));
    choices.appendChild(b);
  }
}
function genNodes(f) {
  if (!run.endless && (f === 5 || f === 10)) {
    return [{ kind: 'boss', icon: '👑', title: f === 5 ? 'Face the Hollow Saint' : 'Face the Ashen Sovereign', sub: f === 5 ? 'Boss · halo heal, armor, summons' : 'Final boss · enrage, then Crownfall' }];
  }
  const pool = [
    { kind: 'battle', icon: '⚔', title: 'Battle', sub: 'A foe blocks the stairs · draft + embers', w: 5 },
    { kind: 'elite', icon: '💀', title: 'Elite', sub: 'A stronger foe · rarer draft, more embers', w: 2 },
    { kind: 'rest', icon: '🛌', title: 'Rest', sub: 'Heal 12, forge an upgrade, or purge a card', w: 2 },
    { kind: 'shrine', icon: '🔮', title: 'Shrine', sub: 'Choose a relic or a rare draft', w: 1.4 },
    { kind: 'shop', icon: '🛒', title: 'Shop', sub: 'Spend embers on cards, healing, purging', w: 1.6 },
    { kind: 'event', icon: '❓', title: 'Event', sub: 'A strange encounter · risk and reward', w: 2 },
  ];
  const chosen = [];
  const guaranteedRest = f === 4 || f === 9 || (run.endless && f % 3 === 0);
  const wpick = () => {
    const total = pool.reduce((s, p) => s + p.w, 0); let x = rnd() * total;
    for (const p of pool) { x -= p.w; if (x <= 0) return p; }
    return pool[0];
  };
  if (guaranteedRest) chosen.push(pool.find((p) => p.kind === 'rest'));
  chosen.push(pool[0]);
  while (chosen.length < 3) { const p = wpick(); if (!chosen.includes(p)) chosen.push(p); }
  return chosen.slice(0, 3);
}
function advanceFloor() { run.floor++; showMap(); }
function enterNode(kind) {
  sfx.select();
  if (kind === 'battle' || kind === 'elite' || kind === 'boss') { startBattle(kind); return; }
  run.path.push({ rest: '🛌', shrine: '🔮', shop: '🛒', event: '❓' }[kind] || '·');
  if (kind === 'rest') showRest();
  else if (kind === 'shrine') showShrine();
  else if (kind === 'shop') showShop();
  else if (kind === 'event') showEvent();
}
function nodeScreen(title, sub, bodyHTML) {
  showScreen('node');
  $('nodetitle').textContent = title;
  $('nodesub').innerHTML = sub;
  $('nodebody').innerHTML = bodyHTML;
}
function continueBtn(label = 'Climb onward ↑') {
  return `<div style="margin-top:14px"><button class="bigbtn" id="nodecont">${label}</button></div>`;
}
function wireContinue(fn) { $('nodecont').addEventListener('click', fn || advanceFloor); }
function showRest() {
  nodeScreen('Rest — a quiet landing', 'The tower lets you breathe. Choose one:', `
    <div class="choices" style="max-width:560px;margin:0 auto">
      <button class="nodebtn" id="restheal"><span class="nic">🛌</span><span><b>Rest</b><small>Heal 12 HP (now ${run.hp}/${run.maxHp})</small></span></button>
      <button class="nodebtn" id="restforge"><span class="nic">⚒</span><span><b>Forge</b><small>Upgrade a creature card (+1/+1 forever)</small></span></button>
      <button class="nodebtn" id="restpurge"><span class="nic">🔥</span><span><b>Purge</b><small>Remove a card from your deck forever</small></span></button>
    </div>`);
  $('restheal').addEventListener('click', () => { healRun(12); sfx.heal(); nodeScreen('Rested', `You mend your wounds. HP now <b>${run.hp}/${run.maxHp}</b>.`, continueBtn()); wireContinue(); renderHeader(); });
  $('restforge').addEventListener('click', () => pickDeckCard('Forge — choose a creature to upgrade (+1/+1)', (d) => CARD[d.id].type === 'creature' && !d.up, (d) => { d.up = 1; nodeScreen('Forged!', `<b>${esc(CARD[d.id].name)}</b> is now ${CARD[d.id].atk + 1}/${CARD[d.id].hp + 1}.`, continueBtn()); wireContinue(); }));
  $('restpurge').addEventListener('click', () => pickDeckCard('Purge — choose a card to remove forever', () => true, (d, i) => { run.deck.splice(i, 1); nodeScreen('Purged', `<b>${esc(CARD[d.id].name)}</b> burns away. Deck: ${run.deck.length} cards.`, continueBtn()); wireContinue(); renderHeader(); }));
}
function pickDeckCard(title, filter, onPick) {
  const items = run.deck.map((d, i) => ({ d, i })).filter(({ d }) => filter(d));
  if (!items.length) { nodeScreen(title, 'No eligible cards.', continueBtn()); wireContinue(); return; }
  nodeScreen(title, 'Click a card:', `<div class="draftrow">${items.map(({ d, i }) => `<button class="card r-${CARD[d.id].rarity}" data-pick="${i}">${cardHTML(CARD[d.id], { atk: CARD[d.id].type === 'creature' ? CARD[d.id].atk + (d.up ? 1 : 0) : undefined, hp: CARD[d.id].type === 'creature' ? CARD[d.id].hp + (d.up ? 1 : 0) : undefined, up: d.up })}</button>`).join('')}</div>`);
  $('nodebody').querySelectorAll('[data-pick]').forEach((el) => el.addEventListener('click', () => { const i = +el.dataset.pick; onPick(run.deck[i], i); }));
}
function showShrine() {
  const relics = sampleN(RELICS.filter((r) => !run.relics.includes(r.id)), 2);
  nodeScreen('Shrine of Embers', 'The shrine offers power — relic or knowledge:', `
    <div class="choices" style="max-width:560px;margin:0 auto">
      ${relics.map((r, i) => `<button class="nodebtn" data-relic="${i}"><span class="nic">${r.icon}</span><span><b>${esc(r.name)}</b><small>${esc(r.text)}</small></span></button>`).join('')}
      <button class="nodebtn" id="shrinedraft"><span class="nic">🃏</span><span><b>Rare draft</b><small>Choose 1 of 3 rare-or-better cards</small></span></button>
    </div>`);
  $('nodebody').querySelectorAll('[data-relic]').forEach((el) => el.addEventListener('click', () => {
    const r = relics[+el.dataset.relic]; run.relics.push(r.id); if (r.apply) r.apply(run);
    sfx.coin(); nodeScreen('Blessed', `You receive <b>${r.icon} ${esc(r.name)}</b> — ${esc(r.text)}.`, continueBtn()); wireContinue(); renderHeader();
  }));
  $('shrinedraft').addEventListener('click', () => showDraft(0, { rareOnly: true, fromNode: true }));
}
function shopPrice(c) { const base = { common: 12, rare: 22, epic: 38, legendary: 60 }[c.rarity] || 20; return Math.round(base * (hasRelic('greedy-glove') ? 0.8 : 1)); }
function showShop() {
  const offers = sampleN(DRAFT_POOL, 3);
  const render = () => {
    nodeScreen('The Ember Shop', `You have <b>🪙 ${run.embers} embers</b>. The shopkeeper’s eyes gleam.`, `
      <div class="draftrow">${offers.map((c, i) => `<div><button class="card r-${c.rarity}" data-buy="${i}" ${run.embers < shopPrice(c) ? 'disabled style="filter:grayscale(.6) brightness(.7)"' : ''}>${cardHTML(c)}</button><div class="price">🪙 ${shopPrice(c)}</div></div>`).join('')}</div>
      <div><button class="ghostbtn" id="shopheal" ${run.embers < 10 ? 'disabled' : ''}>🩹 Heal 8 HP — 10 embers</button>
      <button class="ghostbtn" id="shoppurge" ${run.embers < 15 ? 'disabled' : ''}>🔥 Purge a card — 15 embers</button></div>
      ${continueBtn('Leave the shop ↑')}`);
    $('nodebody').querySelectorAll('[data-buy]').forEach((el) => el.addEventListener('click', () => {
      const c = offers[+el.dataset.buy]; const price = shopPrice(c);
      if (run.embers < price) return;
      run.embers -= price; run.deck.push({ id: c.id, up: 0 }); run.stats.drafted++;
      offers.splice(+el.dataset.buy, 1); sfx.coin(); render(); renderHeader();
    }));
    $('shopheal').addEventListener('click', () => { if (run.embers >= 10) { run.embers -= 10; healRun(8); sfx.heal(); render(); renderHeader(); } });
    $('shoppurge').addEventListener('click', () => { if (run.embers >= 15) { run.embers -= 15; pickDeckCard('Shop purge — choose a card to remove', () => true, (d, i) => { run.deck.splice(i, 1); render(); renderHeader(); }); } });
    wireContinue();
  };
  render();
}
function showEvent() {
  const ev = pick(EVENTS);
  nodeScreen(`${ev.icon} ${ev.title}`, '', `<p class="evtext">${esc(ev.text)}</p>
    <div class="choices" style="max-width:560px;margin:0 auto">
      ${ev.options.map((o, i) => `<button class="nodebtn" data-ev="${i}" ${o.can && !o.can(run) ? 'disabled' : ''}><span class="nic">${ev.icon}</span><span><b>${esc(o.label)}</b><small>${esc(o.sub)}</small></span></button>`).join('')}
    </div>`);
  $('nodebody').querySelectorAll('[data-ev]').forEach((el) => el.addEventListener('click', () => {
    const o = ev.options[+el.dataset.ev];
    const result = o.go(run);
    sfx.coin(); renderHeader();
    if (o.draft) { pendingDraftAfterEvent = true; showDraft(0, { rareOnly: true, fromNode: true, note: result }); return; }
    nodeScreen(`${ev.icon} ${ev.title}`, '', `<p class="evtext">${esc(result)}</p>${continueBtn()}`);
    wireContinue();
  }));
}

// ---------------------------------------------------------------- draft
function draftOffers(rareOnly) {
  const n = hasRelic('ashen-tome') ? 4 : 3;
  const roll = () => {
    const x = rnd();
    const tier = rareOnly ? (x < 0.55 ? 'rare' : x < 0.85 ? 'epic' : 'legendary')
      : B && B.foe.boss ? (x < 0.4 ? 'rare' : x < 0.8 ? 'epic' : 'legendary')
      : B && B.kind === 'elite' ? (x < 0.45 ? 'common' : x < 0.8 ? 'rare' : x < 0.95 ? 'epic' : 'legendary')
      : (x < 0.52 ? 'common' : x < 0.84 ? 'rare' : x < 0.96 ? 'epic' : 'legendary');
    return pick(DRAFT_POOL.filter((c) => c.rarity === tier));
  };
  const out = [];
  while (out.length < n) { const c = roll(); if (!out.includes(c)) out.push(c); }
  return out;
}
function showDraft(embersGained, opts = {}) {
  draftCtx = { rerolled: false, fromNode: !!opts.fromNode, rareOnly: !!opts.rareOnly, offers: draftOffers(opts.rareOnly) };
  showScreen('draft');
  const boss = B && B.foe.boss;
  $('drafttitle').textContent = opts.fromNode ? 'A gift of knowledge' : boss ? 'Boss spoils!' : B && B.kind === 'elite' ? 'Elite spoils!' : 'Spoils of battle';
  $('draftsub').innerHTML = opts.note ? esc(opts.note) : `Floor ${run.floor} cleared — ${esc(B ? B.foe.name : '')} is ash. +${embersGained} embers (🪙 ${run.embers}). Winning mended 3 HP. Choose 1 card to add to your deck — forever.`;
  $('drafttower').innerHTML = towerHTML(run.floor);
  $('draftrelic').innerHTML = relicRowHTML();
  renderDraftOffers();
}
function draftRecommendation() {
  // Reads the current deck curve: prefer rarer cards, and costs your deck is short on.
  const byCost = [0, 0, 0, 0, 0, 0, 0]; let creatures = 0;
  for (const d of run.deck) { byCost[clamp(CARD[d.id].cost, 0, 6)]++; if (CARD[d.id].type === 'creature') creatures++; }
  const w = { common: 1, rare: 2, epic: 3, legendary: 4 };
  let best = 0, bestScore = -1, reason = '';
  draftCtx.offers.forEach((c, i) => {
    const gap = Math.max(...byCost) - byCost[clamp(c.cost, 0, 6)];
    let score = w[c.rarity] * 2 + gap * 0.7 + (c.type === 'creature' && creatures < run.deck.length * 0.6 ? 0.6 : 0);
    if (score > bestScore) {
      bestScore = score; best = i;
      reason = gap >= 3 ? `fills your thin ${c.cost}⚡ slot` : c.rarity === 'legendary' || c.rarity === 'epic' ? `${c.rarity} power spike` : 'best fit for your curve';
    }
  });
  return { idx: best, reason };
}
function renderDraftOffers() {
  const rec = draftRecommendation();
  $('draftrow').innerHTML = draftCtx.offers.map((c, i) => `<span class="recwrap"><button class="card r-${c.rarity}" data-draft="${i}">${cardHTML(c)}</button>${i === rec.idx ? `<span class="recbadge">★ Recommended — ${esc(rec.reason)}</span>` : ''}</span>`).join('');
  $('draftcurve').innerHTML = deckCurveHTML();
  const rb = $('rerollbtn');
  rb.disabled = draftCtx.rerolled || run.embers < 5;
  rb.textContent = draftCtx.rerolled ? '🎲 Rerolled' : '🎲 Reroll offers — 5 embers (once)';
  $('draftrow').querySelectorAll('[data-draft]').forEach((el) => {
    el.addEventListener('click', () => {
      const c = draftCtx.offers[+el.dataset.draft];
      run.deck.push({ id: c.id, up: 0 }); run.stats.drafted++;
      sfx.coin();
      afterDraft();
    });
    el.addEventListener('mouseenter', () => showInspect(draftCtx.offers[+el.dataset.draft]));
    el.addEventListener('mouseleave', hideInspect);
  });
  renderHeader();
}
function afterDraft() {
  hideInspect();
  if (draftCtx.fromNode) advanceFloor();
  else advanceFloor();
}

// ---------------------------------------------------------------- end screens
function gradeFor(won) {
  if (!won) return '✝';
  const score = run.hp / run.maxHp * 60 + Math.max(0, 40 - run.stats.turns * 0.3);
  return score >= 78 ? 'S' : score >= 62 ? 'A' : score >= 46 ? 'B' : 'C';
}
function statGridHTML(s) {
  const cells = [
    [s.floors, 'Floors cleared'], [s.battles, 'Battles won'], [s.elites, 'Elites beaten'],
    [s.drafted, 'Cards drafted'], [s.damage, 'Damage dealt'], [s.embersEarned, 'Embers earned'],
    [s.turns, 'Turns taken'], [s.played, 'Cards played'], [s.powers, 'Hero powers used'],
  ];
  return cells.map(([v, l]) => `<div><b>${v}</b>${l}</div>`).join('');
}
function deckChipsHTML(deck) {
  return deck.map((d) => `<span class="deckchip r-${CARD[d.id].rarity}">${esc(CARD[d.id].name)}${d.up ? ' ✦' : ''}</span>`).join('');
}
function mvpHTML() {
  const entries = Object.entries(run.mvp).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return '';
  const [id, dmg] = entries[0];
  return `⭐ MVP card: ${esc(CARD[id].name)} — ${dmg} damage dealt this run`;
}
function showEnd(won) {
  showScreen('end');
  const m = meta();
  if (won) { m.victories = (m.victories || 0) + 1; const g = gradeFor(true); if (!m.bestGrade || g < m.bestGrade) m.bestGrade = g; }
  if (run.endless) m.endlessBest = Math.max(m.endlessBest || 0, run.floor);
  saveMeta(m);
  $('endtitle').textContent = won ? '👑 Champion of the Ashen Tower' : 'The Tower Keeps You';
  $('endgrade').textContent = gradeFor(won);
  $('endsub').textContent = won
    ? 'The Ashen Sovereign crumbles to cinders. Ten floors climbed — the crown is yours.'
    : `You fell on floor ${run.floor} of 10. The tower keeps your deck… but the next climber starts fresh.`;
  $('endstats').innerHTML = statGridHTML(run.stats);
  $('endmvp').innerHTML = mvpHTML();
  $('enddeck').innerHTML = deckChipsHTML(run.deck);
  $('endpath').textContent = `Your path: ${run.path.join(' → ')}`;
  $('endlessbtn').classList.toggle('hidden', !won);
  $('status').textContent = won ? 'Victory! Champion of the Ashen Tower.' : 'Defeat. The Tower Keeps You.';
  if (BOT) { document.title = won ? 'BOTWIN' : 'BOTLOSS'; }
}

// ---------------------------------------------------------------- title & input
function renderTitle() {
  $('herorow').innerHTML = HEROES.map((h, i) => `
    <button class="herocard ${i === selHero ? 'on' : ''}" data-hero="${i}">
      <span class="hface">${faceSVG(h.face, h.hue)}</span>
      <span><b class="hn">${esc(h.name)}</b>
      <span class="hp2">⚡2 ${esc(h.power.name)}: ${esc(h.power.text)} · ❤ ${h.hp}</span>
      <span class="hd">${esc(h.blurb)}</span></span>
    </button>`).join('');
  $('herorow').querySelectorAll('[data-hero]').forEach((el) => el.addEventListener('click', () => { selHero = +el.dataset.hero; sfx.select(); renderTitle(); }));
  document.querySelectorAll('.diffbtn').forEach((el) => {
    el.classList.toggle('on', el.dataset.diff === selDiff);
    el.onclick = () => { selDiff = el.dataset.diff; sfx.select(); renderTitle(); };
  });
  const m = SHOT === 'title' ? { runs: 7, victories: 2, bestGrade: 'A', endlessBest: 13 } : meta();
  $('metaline').textContent = m.runs ? `🏆 Runs ${m.runs} · Victories ${m.victories || 0}${m.bestGrade ? ` · Best grade ${m.bestGrade}` : ''}${m.endlessBest ? ` · Endless best: floor ${m.endlessBest}` : ''}` : 'Your first climb awaits. The tower is patient.';
}
function kbTargets() {
  if (!B) return [];
  if (targetMode) return targetMode.valid;
  return B.hand.map((_, i) => i);
}
let kbIdx = 0;
document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'h') { $('help').classList.toggle('hidden'); return; }
  if (k === 'm') { muted = !muted; renderHeader(); return; }
  if (k === 'r') { showScreen('title'); renderTitle(); return; }
  if (screen !== 'battle' || !B) {
    if (k === 'enter' && screen === 'title') { audio(); newRun(); }
    return;
  }
  if (k === 'escape') { targetMode = null; $('help').classList.add('hidden'); renderBattle(); return; }
  if (k === 'e') { endTurn(); return; }
  if (k === 'p') { usePower(); return; }
  if (/^[1-8]$/.test(k)) { const i = +k - 1; if (B.hand[i]) { focusIdx = i; playFromHand(i); } return; }
  if (k === 'arrowleft' || k === 'arrowright') {
    const list = kbTargets(); if (!list.length) return;
    kbIdx = (kbIdx + (k === 'arrowright' ? 1 : -1) + list.length) % list.length;
    if (!targetMode) focusIdx = list[kbIdx];
    else {
      document.querySelectorAll('.card.targetable,.hero.targetable').forEach((el) => el.classList.remove('focused'));
      const t = list[kbIdx];
      const el = t === 'hero' ? $('ehero') : document.querySelector(`[data-uid="${t}"]`);
      if (el) el.classList.add('focused');
    }
    sfx.select(); if (!targetMode) renderBattle();
    return;
  }
  if (k === 'enter') {
    if (targetMode) {
      const t = kbTargets()[kbIdx];
      if (targetMode.kind === 'card') playFromHand(targetMode.idx, t);
      else if (targetMode.kind === 'power') usePower(t);
      else if (targetMode.kind === 'attack') doAttack(targetMode.uid, t);
    } else if (B.hand[focusIdx]) playFromHand(focusIdx);
  }
});
$('startbtn').addEventListener('click', () => { audio(); newRun(); });
$('helpbtn').addEventListener('click', () => $('help').classList.toggle('hidden'));
$('helpclose').addEventListener('click', () => $('help').classList.add('hidden'));
$('mutebtn').addEventListener('click', () => { muted = !muted; renderHeader(); });
$('restartbtn').addEventListener('click', () => { showScreen('title'); renderTitle(); });
$('endbtn').addEventListener('click', endTurn);
$('powerbtn').addEventListener('click', () => usePower());
$('mullbtn').addEventListener('click', () => {
  if (!B || !B.mulligan) return;
  B.deck.push(...B.hand); B.hand = []; B.deck = shuffled(B.deck);
  drawCards(5 + (hasRelic('tide-pearl') ? 1 : 0));
  B.mulligan = false;
  log('🎲 You mulligan — a fresh hand from the ash.');
  renderBattle();
});
$('ehero').addEventListener('click', () => {
  if (!targetMode || !targetMode.valid.includes('hero')) return;
  if (targetMode.kind === 'card') playFromHand(targetMode.idx, 'hero');
  else if (targetMode.kind === 'power') usePower('hero');
  else if (targetMode.kind === 'attack') doAttack(targetMode.uid, 'hero');
});
$('rerollbtn').addEventListener('click', () => {
  if (!draftCtx || draftCtx.rerolled || run.embers < 5) return;
  run.embers -= 5; draftCtx.rerolled = true;
  draftCtx.offers = draftOffers(draftCtx.rareOnly);
  sfx.coin(); renderDraftOffers();
});
$('skipbtn').addEventListener('click', () => { healRun(4); sfx.heal(); afterDraft(); });
$('deckbtn').addEventListener('click', () => {
  const dl = $('decklist');
  dl.innerHTML = deckChipsHTML(run.deck);
  dl.classList.toggle('hidden');
});
$('againbtn').addEventListener('click', () => { showScreen('title'); renderTitle(); });
$('endlessbtn').addEventListener('click', () => {
  run.endless = true; run.won = false;
  healRun(10);
  showMap();
});
document.addEventListener('pointerdown', () => { if (!SHOT) audio(); }, { once: true });

// ---------------------------------------------------------------- ambience
function sizeCanvases() {
  for (const id of ['embers', 'fx']) { const cv = $(id); cv.width = innerWidth; cv.height = innerHeight; }
}
addEventListener('resize', sizeCanvases);
sizeCanvases();
(function emberLoop() {
  const cv = $('embers'), ctx = cv.getContext('2d');
  const parts = Array.from({ length: SHOT ? 0 : 42 }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: 1 + Math.random() * 2.4, s: 0.25 + Math.random() * 0.7, w: Math.random() * 7 }));
  (function step(t) {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of parts) {
      p.y -= p.s; p.x += Math.sin(t / 900 + p.w) * 0.3;
      if (p.y < -6) { p.y = cv.height + 6; p.x = Math.random() * cv.width; }
      ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t / 700 + p.w));
      ctx.fillStyle = '#ff9a3d'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(step);
  })(0);
})();

// ---------------------------------------------------------------- shot staging
function stageRun(over = {}) {
  selHero = 0; selDiff = 'normal';
  run = {
    hero: HEROES[0], diff: 'normal', hp: 30, maxHp: 30, embers: 0,
    deck: HEROES[0].starter.map((id) => ({ id, up: 0 })), relics: [], floor: 1, endless: false,
    stats: { floors: 0, battles: 0, elites: 0, drafted: 0, damage: 0, embersEarned: 0, turns: 0, played: 0, powers: 0 },
    mvp: {}, path: [], featherUsed: false, won: false, ...over,
  };
}
function stageBattle() {
  stageRun({ hp: 24, maxHp: 34, embers: 23, floor: 6, relics: ['ember-heart', 'blood-vial', 'frost-sigil'],
    deck: ['ember-imp', 'ember-imp', 'ember-imp', 'cinder-hound', 'cinder-hound', 'ash-guard', 'ash-guard', 'spark-bolt', 'kindling', 'stone-golem', 'phoenix-herald', 'blood-acolyte', 'frost-nova', 'soul-swap', 'mirror-wisp', 'frost-dragon'].map((id) => ({ id, up: 0 })) });
  run.stats.battles = 5; run.stats.turns = 31;
  B = {
    foe: FOE['storm-herald'], kind: 'elite', php: 24, parmor: 4, ehp: 8, emax: 22, earmor: 0, enraged: false, phase: 0,
    pboard: [], eboard: [], hand: [], deck: shuffled(run.deck.map((x) => ({ ...x }))), discard: [],
    ehand: [{ id: 'spark-bolt', up: 0 }, { id: 'storm-djinn', up: 0 }, { id: 'chain-spark', up: 0 }],
    edeck: Array.from({ length: 6 }, () => ({ id: 'spark-bolt', up: 0 })), ediscard: [],
    energy: 5, maxEnergy: 5, eenergy: 5, energyDebt: 0, powerLeft: 1, turn: 4,
    mulligan: false, over: false, enemyTurn: false, bootsUsed: true, sigilUsed: true, logCur: '', logHist: [],
  };
  const djinn = summon('e', 'storm-djinn', 0, true);
  const serpent = summon('e', 'tide-serpent', 0, true); serpent.stunned = true;
  summon('e', 'ember-whelp', 0, true);
  const phoenix = summon('p', 'phoenix-herald', 0, true); phoenix.atk = 5; phoenix.hp = 4; phoenix.maxhp = 4;
  summon('p', 'blood-acolyte', 0, true);
  summon('p', 'stone-golem', 0, true);
  B.hand = ['frost-dragon', 'frost-nova', 'soul-swap', 'mirror-wisp', 'spark-bolt'].map((id) => ({ id, up: 0 }));
  B.deck = B.deck.slice(0, 11);
  computeIntents();
  B.logCur = 'The Djinn and the Whelp both plan to hit <b>you</b> — ⚠ <b>Incoming 5</b> counts it, and the serpent is <b>stunned</b>. Your Phoenix shows <b>LETHAL</b>: strike now, or freeze everything with Frost Nova first?';
  B.logHist = ['Turn 4 — 5 energy. Play, attack, then end your turn.', 'Storm Herald plays Storm Djinn.', 'You cast Aegis of Ash.'];
  showScreen('battle');
  // Stage the decision: Phoenix selected, legal targets glowing, Frost Dragon inspected.
  targetMode = { kind: 'attack', uid: phoenix.uid, valid: [...B.eboard.map((x) => x.uid), 'hero'] };
  renderBattle();
  showInspect(CARD['frost-dragon']);
}
function stageDraft() {
  stageRun({ hp: 21, maxHp: 34, embers: 41, floor: 5, relics: ['ember-heart', 'war-drum', 'ember-purse'],
    deck: ['ember-imp', 'ember-imp', 'ember-imp', 'cinder-hound', 'cinder-hound', 'ash-guard', 'ash-guard', 'spark-bolt', 'kindling', 'stone-golem', 'phoenix-herald', 'blood-acolyte', 'frost-nova', 'mirror-wisp', 'ember-whelp', 'ashen-archer'].map((id) => ({ id, up: 0 })) });
  B = { foe: FOE['hollow-saint'], kind: 'boss', over: true, pboard: [], eboard: [], hand: [], deck: [], discard: [], ehand: [], edeck: [], ediscard: [], logCur: '', logHist: [] };
  showDraft(47);
  draftCtx.offers = [CARD['frost-dragon'], CARD['thorn-titan'], CARD['phoenix-herald']];
  $('draftsub').innerHTML = 'Floor 5 cleared — The Hollow Saint is ash. +47 embers (🪙 41). Choose 1 card to add to your deck — forever.';
  renderDraftOffers();
  $('draftsub').innerHTML = 'Floor 5 cleared — The Hollow Saint is ash. +47 embers (🪙 41). Choose 1 card to add to your deck — forever.';
}
function stageEnd(won) {
  stageRun({ hp: won ? 24 : 0, maxHp: 34, embers: 63, floor: won ? 10 : 7,
    deck: ['ember-imp', 'ember-imp', 'ember-imp', 'cinder-hound', 'cinder-hound', 'ash-guard', 'ash-guard', 'spark-bolt', 'kindling', 'stone-golem', 'phoenix-herald', 'frost-dragon', 'thorn-titan', 'crown-of-embers', 'frost-nova', 'blood-acolyte', 'phoenix-eternal', 'frenzy-berserker', 'mirror-wisp'].map((id) => ({ id, up: 0 })),
    stats: won ? { floors: 10, battles: 13, elites: 3, drafted: 11, damage: 312, embersEarned: 187, turns: 64, played: 96, powers: 21 }
               : { floors: 6, battles: 9, elites: 2, drafted: 8, damage: 201, embersEarned: 124, turns: 47, played: 71, powers: 15 },
    mvp: won ? { 'frost-dragon': 58 } : { 'phoenix-herald': 44 },
    path: won ? ['⚔', '🛒', '💀', '👑', '❓', '⚔', '🛌', '💀', '🔮', '👑'] : ['⚔', '🛒', '💀', '👑', '❓', '⚔', '🛌'] });
  showEnd(won);
}
function stageEndings() {
  stageEnd(true);
  const winStats = { floors: 10, battles: 13, elites: 3, drafted: 11, damage: 312, embersEarned: 187, turns: 64, played: 96, powers: 21 };
  const lossStats = { floors: 6, battles: 9, elites: 2, drafted: 8, damage: 201, embersEarned: 124, turns: 47, played: 71, powers: 15 };
  const winDeck = run.deck;
  const lossDeck = ['ember-imp', 'ember-imp', 'ember-imp', 'cinder-hound', 'cinder-hound', 'ash-guard', 'ash-guard', 'spark-bolt', 'kindling', 'stone-golem', 'phoenix-herald', 'thorn-titan', 'frost-nova', 'blood-acolyte', 'frenzy-berserker', 'mirror-wisp'].map((id) => ({ id, up: 0 }));
  const panel = document.querySelector('#end .panel');
  panel.innerHTML = `
    <h2>Two endings, one tower</h2>
    <p class="sub">Win the crown — or fall trying. Full run stats either way, then climb again (or enter the Endless Ash).</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;text-align:center">
      <div style="border:1.5px solid #e8b64c77;border-radius:13px;padding:14px;background:#00000033">
        <div style="font-size:19px;color:#fde68a;font-weight:bold">👑 Champion of the Ashen Tower</div>
        <div class="grade" style="font-size:52px">S</div>
        <p class="sub">The Ashen Sovereign crumbles to cinders. Ten floors climbed — the crown is yours.</p>
        <div class="statgrid">${statGridHTML(winStats)}</div>
        <div style="font-size:13px;color:#f3d9a4">⭐ MVP card: Frost Dragon — 58 damage dealt this run</div>
        <div style="font-size:12px;color:var(--dim);margin-top:6px">FINAL DECK</div>
        <div class="decklist">${deckChipsHTML(winDeck)}</div>
        <div style="font-size:12px;color:var(--dim)">Your path: ⚔ → 🛒 → 💀 → 👑 → ❓ → ⚔ → 🛌 → 💀 → 🔮 → 👑</div>
      </div>
      <div style="border:1.5px solid #e5484d77;border-radius:13px;padding:14px;background:#00000033">
        <div style="font-size:19px;color:#fda4af;font-weight:bold">The Tower Keeps You</div>
        <div class="grade" style="font-size:52px;color:#e5484d;text-shadow:0 0 34px #e5484daa">✝</div>
        <p class="sub">You fell on floor 7 of 10. The tower keeps your deck… but the next climber starts fresh.</p>
        <div class="statgrid">${statGridHTML(lossStats)}</div>
        <div style="font-size:13px;color:#f3d9a4">⭐ MVP card: Phoenix Herald — 44 damage dealt this run</div>
        <div style="font-size:12px;color:var(--dim);margin-top:6px">FINAL DECK</div>
        <div class="decklist">${deckChipsHTML(lossDeck)}</div>
        <div style="font-size:12px;color:var(--dim)">Your path: ⚔ → 🛒 → 💀 → 👑 → ❓ → ⚔ → 🛌</div>
      </div>
    </div>
    <div style="margin-top:14px"><button class="bigbtn" id="againbtn2">Ascend again</button> <button class="ghostbtn" id="endlessbtn2">♾ Enter the Endless Ash</button></div>`;
  $('againbtn2').addEventListener('click', () => { showScreen('title'); renderTitle(); });
  $('endlessbtn2').addEventListener('click', () => { run.endless = true; healRun(10); showMap(); });
}

// ---------------------------------------------------------------- bot (headless verification)
function botTargetFor(c) {
  const v = validTargets(c, 'p');
  if (!v.length) return undefined;
  const creatures = v.filter((x) => x !== 'hero').map(findCreature).filter(Boolean);
  if (c.fx === 'buff') { const mine = B.pboard.slice().sort((a, b) => b.hp - a.hp)[0]; return mine ? mine.uid : v[0]; }
  if (c.fx === 'sacrifice') { const w = B.pboard.slice().sort((a, b) => (a.atk + a.hp) - (b.atk + b.hp))[0]; return w ? w.uid : v[0]; }
  if (c.fx === 'swap') {
    const foe = B.eboard.filter((x) => x.hp > effAtk(x)).sort((a, b) => b.hp - a.hp)[0];
    if (foe) return foe.uid;
    const mine = B.pboard.filter((x) => effAtk(x) > x.hp && x.hp >= 3)[0];
    return mine ? mine.uid : v[0];
  }
  if (c.fx === 'dmgAny' || c.onPlay === 'ping1') {
    const amt = (c.amt || 1) + spellBonus('p');
    if (B.ehp + B.earmor <= amt) return 'hero';
    const kill = creatures.filter((x) => x.hp <= amt).sort((a, b) => b.atk - a.atk)[0];
    if (kill) return kill.uid;
    const big = creatures.filter((x) => effAtk(x) >= 4).sort((a, b) => b.atk - a.atk)[0];
    if (big) return big.uid;
    return 'hero';
  }
  const strong = creatures.sort((a, b) => b.atk - a.atk)[0];
  return strong ? strong.uid : v[0];
}
function botBattleStep() {
  if (B.over || B.enemyTurn) return;
  if (B.mulligan) {
    if (!B.hand.some((h) => CARD[h.id].cost <= 2)) { $('mullbtn').click(); return; }
    B.mulligan = false;
  }
  // Play cards: highest cost first, spells when useful.
  const order = B.hand.map((h, i) => ({ h, i, c: CARD[h.id] })).sort((a, b) => {
    const ga = (a.c.kw || []).includes('guard') && incomingDamage() >= 4 ? 2 : 0;
    const gb = (b.c.kw || []).includes('guard') && incomingDamage() >= 4 ? 2 : 0;
    return (b.c.cost + gb) - (a.c.cost + ga);
  });
  for (const { i, c } of order) {
    if (c.cost > B.energy) continue;
    if (c.type === 'creature' && B.pboard.length >= 4) continue;
    if (c.rarity === 'curse') { if (B.energy >= c.cost && run.hp > 8) { playFromHand(i); return; } continue; }
    if (c.fx === 'heal' && B.php > run.maxHp - 6) continue;
    if ((c.fx === 'aoe' || c.fx === 'aoeStun' || c.fx === 'crown' || c.fx === 'stasis') && B.eboard.length === 0) continue;
    if ((c.fx === 'recall' || c.fx === 'recall2') && !B.discard.some((d) => CARD[d.id].type === 'creature')) continue;
    if (c.fx === 'sacrifice' && B.pboard.length === 0) continue;
    if (c.fx === 'tithe' && B.php <= 6) continue;
    const tgt = needsTarget(c) ? botTargetFor(c) : undefined;
    if (needsTarget(c) && tgt === undefined) continue;
    if (playFromHand(i, tgt)) return;
  }
  // Hero power
  if (B.energy >= 2 && B.powerLeft > 0) {
    const p = run.hero.power;
    if (p.kind === 'dmg1') {
      const kill = B.eboard.filter((x) => x.hp <= 1)[0];
      usePower(kill ? kill.uid : 'hero'); return;
    }
    if (p.kind === 'draw1' && B.hand.length <= 5) { usePower(); return; }
    if (p.kind === 'briar' && B.pboard.length < 4) { usePower(); return; }
  }
  // Attacks
  for (const cr of B.pboard.slice()) {
    if (!cr.ready || cr.stunned || B.over) continue;
    const g = guardsOf('e');
    if (g.length) { doAttack(cr.uid, g[0].uid); return; }
    if (lethalNow() || B.eboard.length === 0) { doAttack(cr.uid, 'hero'); return; }
    const killable = B.eboard.filter((x) => x.hp <= effAtk(cr) + (cr.kw.has('venom') ? 2 : 0));
    const goodTrade = killable.filter((x) => effAtk(x) < cr.hp || x.atk >= 3).sort((a, b) => b.atk - a.atk)[0];
    if (goodTrade) { doAttack(cr.uid, goodTrade.uid); return; }
    const enemyAtk = B.eboard.reduce((s, x) => s + effAtk(x), 0);
    const biggest = B.eboard.slice().sort((a, b) => effAtk(b) - effAtk(a))[0];
    if (biggest && enemyAtk >= 5 && cr.atk >= 2) { doAttack(cr.uid, biggest.uid); return; }
    if (biggest && B.php <= 12 && effAtk(biggest) >= 3) { doAttack(cr.uid, biggest.uid); return; }
    doAttack(cr.uid, 'hero'); return;
  }
  endTurn();
}
function botStep() {
  if (screen === 'title') { newRun(); return; }
  if (screen === 'map') {
    const btns = [...document.querySelectorAll('#choices .nodebtn')];
    if (!btns.length) return;
    const byKind = (k) => btns.find((b) => b.dataset.node === k);
    if (byKind('boss')) byKind('boss').click();
    else if (run.hp < run.maxHp * 0.55 && byKind('rest')) byKind('rest').click();
    else if (byKind('shrine') && run.relics.length < 3) byKind('shrine').click();
    else if (byKind('shop') && run.embers >= 25) byKind('shop').click();
    else if (byKind('elite') && run.hp > run.maxHp * 0.7 && rnd() < 0.4) byKind('elite').click();
    else if (byKind('battle')) byKind('battle').click();
    else btns[0].click();
    return;
  }
  if (screen === 'battle') { botBattleStep(); return; }
  if (screen === 'draft') {
    const w = { common: 1, rare: 2, epic: 3, legendary: 4 };
    const best = draftCtx.offers.map((c, i) => ({ c, i })).sort((a, b) => (w[b.c.rarity] + b.c.cost * 0.2 + (b.c.type === 'creature' ? 0.5 : 0)) - (w[a.c.rarity] + a.c.cost * 0.2 + (a.c.type === 'creature' ? 0.5 : 0)))[0];
    document.querySelector(`[data-draft="${best.i}"]`)?.click();
    return;
  }
  if (screen === 'node') {
    const cont = $('nodecont');
    const pickBtn = document.querySelector('[data-pick]');
    const evBtn = document.querySelector('[data-ev]:not([disabled])');
    const heal = $('restheal');
    if (heal && run.hp < run.maxHp * 0.7) { heal.click(); return; }
    if (pickBtn) { pickBtn.click(); return; }
    if (evBtn) { evBtn.click(); return; }
    const anyBtn = document.querySelector('#nodebody .nodebtn:not([disabled])');
    if (anyBtn) { anyBtn.click(); return; }
    if (cont) cont.click();
    return;
  }
  if (screen === 'end') { clearInterval(botTimer); }
}
let botTimer = null;
let botSteps = 0;
function startBot() {
  botTimer = setInterval(() => {
    if (++botSteps > 4000) { document.title = 'BOTSTUCK'; clearInterval(botTimer); return; }
    try { botStep(); } catch (err) { document.title = 'BOTERROR'; $('status').textContent = String(err && err.stack || err); clearInterval(botTimer); }
  }, 90);
}
window.addEventListener('error', (e) => { if (BOT) { document.title = 'BOTERROR'; const s = $('status'); if (s) s.textContent = String(e.message || e.error || 'error'); } });

// ---------------------------------------------------------------- init
renderTitle();
renderHeader();
if (SHOT === 'title') { showScreen('title'); renderTitle(); }
else if (SHOT === 'battle') stageBattle();
else if (SHOT === 'draft') stageDraft();
else if (SHOT === 'victory') stageEnd(true);
else if (SHOT === 'loss') stageEnd(false);
else if (SHOT === 'endings') stageEndings();
else if (BOT) { showScreen('title'); startBot(); }
else showScreen('title');
window.__ashen = { get run() { return run; }, get B() { return B; }, get screen() { return screen; } };
