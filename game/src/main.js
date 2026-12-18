// Emberfall Duels — an original trick-taking card duel against Kael, the Ember Sage.
// 36-card deck (4 suits x ranks 1-9), 7-card rounds, rotating trump, 2 flares per
// round (+3 strength), 3 racing contracts per round, first to 120 points wins.
// Deterministic: all randomness flows from a seeded PRNG (mulberry32) so ?seed=
// replays a match exactly, which the screenshot modes (?shot=) rely on.

const SUITS = [
  { id: 'ember', name: 'Ember', glyph: '🔥' },
  { id: 'tide', name: 'Tide', glyph: '💧' },
  { id: 'grove', name: 'Grove', glyph: '🌿' },
  { id: 'star', name: 'Star', glyph: '✦' },
];
const TARGET = 120;
const HAND_SIZE = 7;
const FLARES_PER_ROUND = 2;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let seed = Number(params.get('seed')) || 20261218;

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
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = rand(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

const $ = (id) => document.getElementById(id);
const els = {
  pscore: $('pscore'), ascore: $('ascore'), pbar: $('pbar'), abar: $('abar'),
  phand: $('phand'), ahand: $('ahand'), contracts: $('contracts'),
  slotYou: $('slot-you'), slotFoe: $('slot-foe'), trickinfo: $('trickinfo'),
  message: $('message'), playbtn: $('playbtn'), flarebtn: $('flarebtn'),
  trumpbadge: $('trumpbadge'), pflares: $('pflares'), aflares: $('aflares'),
  title: $('title'), help: $('help'), end: $('end'), banner: $('banner'), status: $('status'),
};

const CONTRACT_POOL = [
  { id: 'streak2', title: 'Twin Flames', text: 'Win 2 tricks in a row', bonus: 7 },
  { id: 'capture9', title: 'Nine Hunter', text: 'Capture a 9 in a trick you win', bonus: 6 },
  { id: 'winwith1', title: 'Spark Triumph', text: 'Win a trick with a 1', bonus: 10 },
  { id: 'threetricks', title: 'Table Master', text: 'Win 3 tricks this round', bonus: 8 },
  { id: 'lasttrick', title: 'Last Ember', text: 'Win the final trick', bonus: 6 },
  { id: 'suitset', title: 'Suit Collector', text: 'Collect 4 cards of one suit in tricks won', bonus: 8 },
  { id: 'trumpwin', title: 'Trump Caller', text: 'Win a trick with a trump card', bonus: 5 },
  { id: 'bigtrick', title: 'Heavy Haul', text: 'Win a trick worth 15+ points', bonus: 7 },
];

let G = null; // game state

function newMatch() {
  rng = mulberry32(seed);
  G = {
    pScore: 0, aScore: 0, round: 0, leader: 'you',
    stats: { pTricks: 0, aTricks: 0, pContracts: 0, aContracts: 0, pFlaresUsed: 0, aFlaresUsed: 0 },
    over: false,
  };
  startRound();
}

function buildDeck() {
  const deck = [];
  for (const s of SUITS) for (let r = 1; r <= 9; r++) deck.push({ suit: s.id, rank: r });
  return shuffle(deck);
}

function startRound() {
  G.round++;
  const deck = buildDeck();
  G.pHand = sortHand(deck.slice(0, HAND_SIZE));
  G.aHand = sortHand(deck.slice(HAND_SIZE, HAND_SIZE * 2));
  G.trump = SUITS[rand(4)].id;
  G.pFlares = FLARES_PER_ROUND;
  G.aFlares = FLARES_PER_ROUND;
  G.trick = { you: null, foe: null, youFlare: false, foeFlare: false };
  G.turn = G.leader;
  G.tricksPlayed = 0;
  G.streak = { who: null, n: 0 };
  G.captured = { you: [], foe: [] };
  G.roundTricks = { you: 0, foe: 0 };
  G.contracts = shuffle([...CONTRACT_POOL]).slice(0, 3).map((c) => ({ ...c, claimedBy: null }));
  G.selected = -1;
  G.flareOn = false;
  G.busy = false;
  render(`Round ${G.round} — trump is ${suitOf(G.trump).glyph} ${suitOf(G.trump).name}. ${G.leader === 'you' ? 'You lead.' : 'Kael leads.'}`);
  if (G.turn === 'foe') setTimeout(aiLead, SHOT ? 60 : 750);
}

function sortHand(hand) {
  const order = Object.fromEntries(SUITS.map((s, i) => [s.id, i]));
  return hand.sort((a, b) => order[a.suit] - order[b.suit] || a.rank - b.rank);
}
const suitOf = (id) => SUITS.find((s) => s.id === id);
const effRank = (card, flare) => card.rank + (flare ? 3 : 0);

function legalMoves(hand, ledSuit) {
  if (!ledSuit) return hand.map((_, i) => i);
  const follow = hand.map((c, i) => (c.suit === ledSuit ? i : -1)).filter((i) => i >= 0);
  return follow.length ? follow : hand.map((_, i) => i);
}

function trickWinner(leadCard, leadFlare, followCard, followFlare) {
  const leadEff = effRank(leadCard, leadFlare);
  const folEff = effRank(followCard, followFlare);
  const leadTrump = leadCard.suit === G.trump;
  const folTrump = followCard.suit === G.trump;
  if (folTrump && !leadTrump) return 'follower';
  if (leadTrump && !folTrump) return 'leader';
  if (followCard.suit === leadCard.suit) return folEff > leadEff ? 'follower' : 'leader';
  return 'leader';
}

function playCard(who, index, flare) {
  const hand = who === 'you' ? G.pHand : G.aHand;
  const card = hand.splice(index, 1)[0];
  if (who === 'you') { G.trick.you = card; G.trick.youFlare = flare; if (flare) { G.pFlares--; G.stats.pFlaresUsed++; } }
  else { G.trick.foe = card; G.trick.foeFlare = flare; if (flare) { G.aFlares--; G.stats.aFlaresUsed++; } }
  G.selected = -1; G.flareOn = false;
  render();
  if (G.trick.you && G.trick.foe) { G.busy = true; setTimeout(resolveTrick, SHOT ? 60 : 950); }
  else if (who === 'you') { G.turn = 'foe'; setTimeout(aiFollow, SHOT ? 60 : 700); }
  else { G.turn = 'you'; render('Kael led. Your move — follow suit if you can.'); }
}

function resolveTrick() {
  const leader = G.leader;
  const leadCard = leader === 'you' ? G.trick.you : G.trick.foe;
  const leadFlare = leader === 'you' ? G.trick.youFlare : G.trick.foeFlare;
  const folCard = leader === 'you' ? G.trick.foe : G.trick.you;
  const folFlare = leader === 'you' ? G.trick.foeFlare : G.trick.youFlare;
  const res = trickWinner(leadCard, leadFlare, folCard, folFlare);
  const winner = res === 'leader' ? leader : (leader === 'you' ? 'foe' : 'you');
  const points = leadCard.rank + folCard.rank;
  if (winner === 'you') { G.pScore += points; G.stats.pTricks++; } else { G.aScore += points; G.stats.aTricks++; }
  G.roundTricks[winner]++;
  G.captured[winner].push(leadCard, folCard);
  if (G.streak.who === winner) G.streak.n++; else G.streak = { who: winner, n: 1 };
  G.tricksPlayed++;
  const winCard = winner === 'you' ? G.trick.you : G.trick.foe;
  const winFlare = winner === 'you' ? G.trick.youFlare : G.trick.foeFlare;
  claimContracts(winner, { winCard, winFlare, points, leadCard, folCard });
  const name = winner === 'you' ? 'You win' : 'Kael wins';
  G.leader = winner;
  G.trick = { you: null, foe: null, youFlare: false, foeFlare: false };
  G.busy = false;
  if (G.pHand.length === 0) { endRound(`${name} the trick (+${points}).`); return; }
  G.turn = winner;
  render(`${name} the trick (+${points} pts). ${winner === 'you' ? 'You lead next.' : 'Kael leads next.'}`);
  if (winner === 'foe') setTimeout(aiLead, SHOT ? 60 : 800);
}

function claimContracts(winner, ctx) {
  for (const c of G.contracts) {
    if (c.claimedBy) continue;
    let met = false;
    if (c.id === 'streak2') met = G.streak.who === winner && G.streak.n >= 2;
    else if (c.id === 'capture9') met = ctx.leadCard.rank === 9 || ctx.folCard.rank === 9;
    else if (c.id === 'winwith1') met = ctx.winCard.rank === 1;
    else if (c.id === 'threetricks') met = G.roundTricks[winner] >= 3;
    else if (c.id === 'lasttrick') met = G.tricksPlayed === HAND_SIZE;
    else if (c.id === 'suitset') {
      const counts = {};
      for (const card of G.captured[winner]) counts[card.suit] = (counts[card.suit] || 0) + 1;
      met = Object.values(counts).some((n) => n >= 4);
    } else if (c.id === 'trumpwin') met = ctx.winCard.suit === G.trump;
    else if (c.id === 'bigtrick') met = ctx.points >= 15;
    if (met) {
      c.claimedBy = winner;
      if (winner === 'you') { G.pScore += c.bonus; G.stats.pContracts++; } else { G.aScore += c.bonus; G.stats.aContracts++; }
      showBanner(`${winner === 'you' ? 'Contract claimed!' : 'Kael claims a contract'}`, `${c.title} · +${c.bonus} pts`);
    }
  }
}

function endRound(prefix) {
  if (G.pScore >= TARGET || G.aScore >= TARGET) { endMatch(); return; }
  showBanner(`Round ${G.round} over`, `${prefix} Score — You ${G.pScore} · Kael ${G.aScore}. First to ${TARGET}.`);
  G.leader = G.leader === 'you' ? 'foe' : 'you';
  setTimeout(() => { if (!G.over) startRound(); }, SHOT ? 80 : 2100);
  render(prefix);
}

function endMatch() {
  G.over = true;
  const won = G.pScore > G.aScore;
  $('endtitle').textContent = won ? '🏆 Victory!' : 'Defeat';
  $('endsub').textContent = won
    ? 'The embers bow to you. Kael nods, impressed — “A worthy duel.”'
    : 'Kael banks the last ember. “Again,” he says, “when your spark is stronger.”';
  $('endstats').innerHTML =
    `Final score — <b>You ${G.pScore}</b> · <b>Kael ${G.aScore}</b> · ${G.round} rounds<br>` +
    `Tricks won: you ${G.stats.pTricks} · Kael ${G.stats.aTricks} — Contracts: you ${G.stats.pContracts} · Kael ${G.stats.aContracts} — Flares spent: you ${G.stats.pFlaresUsed} · Kael ${G.stats.aFlaresUsed}`;
  els.end.classList.remove('hidden');
  render(won ? 'Victory!' : 'Defeat.');
}

// ---------- Kael, the Ember Sage (heuristic AI) ----------
function aiLead() {
  if (!G || G.over || G.busy) return;
  const hand = G.aHand;
  let best = 0, bestScore = -1e9;
  hand.forEach((card, i) => {
    let s = card.rank * 2 + rng() * 2;
    if (card.suit === G.trump) s += card.rank >= 7 ? 6 : -4; // keep low trumps, lead high ones late
    if (card.rank === 1 && card.suit === G.trump) s += 4; // a trump 1 can steal Spark Triumph
    else if (card.rank === 1) s += 1.5; // off-suit 1s are cheap probes
    if (G.tricksPlayed >= 5) s += card.rank; // press late
    if (G.aScore + 20 >= TARGET) s += card.rank * 0.8; // Kael smells the finish line
    if (s > bestScore) { bestScore = s; best = i; }
  });
  const card = hand[best];
  const flare = G.aFlares > 0 && card.rank >= 6 && card.rank <= 8 && rng() < 0.35;
  playCard('foe', best, flare);
}

function aiFollow() {
  if (!G || G.over || G.busy) return;
  const led = G.trick.you;
  const legal = legalMoves(G.aHand, led.suit);
  const trickValue = led.rank;
  let choice = legal[0], useFlare = false, bestScore = -1e9;
  for (const i of legal) {
    const card = G.aHand[i];
    for (const flare of [false, true]) {
      if (flare && G.aFlares === 0) continue;
      const wins = trickWinner(led, G.trick.youFlare, card, flare) === 'follower';
      let s = rng() * 1.5;
      if (wins) s += 10 + trickValue + card.rank * 0.4 - (flare ? 4 : 0) - card.rank * 0.25;
      else s += -card.rank * 0.6 - (card.suit === G.trump ? 5 : 0); // shed cheap, keep trumps
      if (card.rank === 9 && wins) s += 3;
      if (card.rank === 1 && wins) s += 5;
      if (s > bestScore) { bestScore = s; choice = i; useFlare = flare; }
    }
  }
  playCard('foe', choice, useFlare);
}

// ---------- rendering ----------
function cardEl(card, opts = {}) {
  const d = document.createElement('div');
  d.className = 'card' + (opts.cls ? ' ' + opts.cls : '');
  d.dataset.suit = card.suit;
  if (card.suit === G.trump) d.classList.add('trump');
  const s = suitOf(card.suit);
  d.innerHTML = `<span class="corner tl">${card.rank}<small>${s.glyph}</small></span>` +
    `<span class="pip">${s.glyph}</span><span class="suitname">${s.name}</span>` +
    `<span class="corner br">${card.rank}<small>${s.glyph}</small></span>` +
    (opts.flare ? '<span class="flaretag">🔥 +3</span>' : '');
  d.setAttribute('aria-label', `${card.rank} of ${s.name}${card.suit === G.trump ? ' (trump)' : ''}`);
  return d;
}

function render(message) {
  if (!G) return;
  els.pscore.textContent = G.pScore;
  els.ascore.textContent = G.aScore;
  els.pbar.style.width = Math.min(100, (G.pScore / TARGET) * 100) + '%';
  els.abar.style.width = Math.min(100, (G.aScore / TARGET) * 100) + '%';
  els.trumpbadge.innerHTML = `Round ${G.round} · Trump: <b>${suitOf(G.trump).glyph} ${suitOf(G.trump).name}</b> · First to ${TARGET}`;
  els.pflares.textContent = '🔥'.repeat(G.pFlares) || '—';
  els.aflares.textContent = '🔥'.repeat(G.aFlares) || '—';

  els.contracts.innerHTML = '';
  for (const c of G.contracts) {
    const d = document.createElement('div');
    d.className = 'contract' + (c.claimedBy ? ' done' : '');
    d.innerHTML = `<span class="bonus">+${c.bonus}</span><h3>${c.title}</h3><p>${c.text}</p>` +
      (c.claimedBy ? `<span class="stamp ${c.claimedBy === 'you' ? 'you' : 'foe'}">${c.claimedBy === 'you' ? 'YOURS ✓' : "KAEL'S"}</span>` : '');
    els.contracts.appendChild(d);
  }

  els.ahand.innerHTML = '';
  G.aHand.forEach((_, i) => {
    const d = document.createElement('div');
    d.className = 'card back dealt';
    d.style.animationDelay = (i * 60) + 'ms';
    d.innerHTML = '<span class="pip">🔥</span>';
    els.ahand.appendChild(d);
  });

  const ledSuit = G.trick.foe ? G.trick.foe.suit : null;
  const myTurn = G.turn === 'you' && !G.busy && !G.over;
  const legal = myTurn ? legalMoves(G.pHand, ledSuit) : [];
  els.phand.innerHTML = '';
  G.pHand.forEach((card, i) => {
    const playable = legal.includes(i);
    const el = cardEl(card, { cls: (playable ? 'playable' : 'dim') + ' dealt' + (i === G.selected ? ' selected' : ''), flare: i === G.selected && G.flareOn });
    el.style.animationDelay = (i * 60) + 'ms';
    if (playable) el.addEventListener('click', () => { G.selected = i; render(); });
    els.phand.appendChild(el);
  });

  els.slotYou.innerHTML = G.trick.you ? '' : 'YOU';
  if (G.trick.you) els.slotYou.appendChild(cardEl(G.trick.you, { flare: G.trick.youFlare }));
  els.slotFoe.innerHTML = G.trick.foe ? '' : 'KAEL';
  if (G.trick.foe) els.slotFoe.appendChild(cardEl(G.trick.foe, { flare: G.trick.foeFlare }));

  if (G.trick.you && G.trick.foe) {
    const pts = G.trick.you.rank + G.trick.foe.rank;
    els.trickinfo.textContent = `Trick worth ${pts} points…`;
  } else if (G.trick.foe) {
    els.trickinfo.textContent = `Kael led the ${G.trick.foe.rank} of ${suitOf(G.trick.foe.suit).name}${G.trick.foeFlare ? ' with a flare (+3)' : ''}.`;
  } else if (G.trick.you) {
    els.trickinfo.textContent = 'Kael is thinking…';
  } else {
    els.trickinfo.textContent = `Trick ${G.tricksPlayed + 1} of ${HAND_SIZE} · tricks this round — you ${G.roundTricks.you} · Kael ${G.roundTricks.foe}`;
  }

  els.playbtn.disabled = !(myTurn && G.selected >= 0);
  els.playbtn.textContent = G.selected >= 0 && G.pHand[G.selected]
    ? `Play ${G.pHand[G.selected].rank} of ${suitOf(G.pHand[G.selected].suit).name}${G.flareOn ? ' + 🔥' : ''}` : 'Play card';
  els.flarebtn.classList.toggle('on', G.flareOn);
  els.flarebtn.disabled = !(myTurn && G.pFlares > 0);
  els.flarebtn.textContent = `🔥 Flare +3 (F) · ${G.pFlares} left`;
  if (message) { els.message.textContent = message; els.status.textContent = message; }
}

let bannerTimer = null;
function showBanner(title, sub) {
  els.banner.innerHTML = `${title}<small>${sub}</small>`;
  els.banner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => els.banner.classList.add('hidden'), SHOT ? 60000 : 1900);
}

// ---------- input ----------
els.playbtn.addEventListener('click', () => {
  if (G && G.turn === 'you' && G.selected >= 0 && !G.busy) playCard('you', G.selected, G.flareOn);
});
els.flarebtn.addEventListener('click', () => { if (G && G.pFlares > 0) { G.flareOn = !G.flareOn; render(); } });
$('startbtn').addEventListener('click', () => { els.title.classList.add('hidden'); newMatch(); });
$('helpbtn').addEventListener('click', () => els.help.classList.remove('hidden'));
$('helpclose').addEventListener('click', () => els.help.classList.add('hidden'));
$('restartbtn').addEventListener('click', restart);
$('againbtn').addEventListener('click', () => { els.end.classList.add('hidden'); seed++; newMatch(); });
function restart() { els.end.classList.add('hidden'); els.title.classList.add('hidden'); seed++; newMatch(); }

document.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') { els.help.classList.toggle('hidden'); return; }
  if (e.key === 'r' || e.key === 'R') { restart(); return; }
  if (!G || G.over || G.turn !== 'you' || G.busy) return;
  const ledSuit = G.trick.foe ? G.trick.foe.suit : null;
  const legal = legalMoves(G.pHand, ledSuit);
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    let idx = legal.indexOf(G.selected);
    idx = idx < 0 ? (dir > 0 ? 0 : legal.length - 1) : (idx + dir + legal.length) % legal.length;
    G.selected = legal[idx];
    render();
  } else if (e.key === 'Enter' && G.selected >= 0) {
    playCard('you', G.selected, G.flareOn);
  } else if ((e.key === 'f' || e.key === 'F') && G.pFlares > 0) {
    G.flareOn = !G.flareOn; render();
  }
});

// ---------- screenshot staging (?shot=start|play|contract|end&seed=N) ----------
function stageShot() {
  if (!SHOT) return;
  // freeze deal-in animations so screenshots show the settled table
  const st = document.createElement('style');
  st.textContent = '.card.dealt{animation:none!important}';
  document.head.appendChild(st);
  if (SHOT === 'start') return; // title screen stays up
  els.title.classList.add('hidden');
  newMatch();
  if (SHOT === 'end') {
    G.pScore = 112; G.aScore = 98;
    G.stats = { pTricks: 15, aTricks: 12, pContracts: 4, aContracts: 2, pFlaresUsed: 5, aFlaresUsed: 4 };
    G.round = 4;
    // last trick of the match: your flared trump 7 (10) captures Kael's trump 9;
    // Kael is out of flares, so the trick — and the duel — is yours (112+16=128).
    G.trump = 'ember';
    G.pHand = [{ suit: 'ember', rank: 7 }];
    G.aHand = [{ suit: 'ember', rank: 9 }];
    G.pFlares = 1; G.aFlares = 0;
    G.tricksPlayed = HAND_SIZE - 1;
    G.leader = 'you'; G.turn = 'you';
    G.contracts[0].claimedBy = 'you'; G.contracts[1].claimedBy = 'foe';
    render('Final trick — your flared trump takes the 9!');
    playCard('you', 0, true);
    return;
  }
  // play / contract: a composed mid-round decision — Kael just led the 9 of Tide,
  // you hold the 6 of Tide plus a flare (6+3 ties… no: 9 wins ties as leader,
  // so the real answer is your Star trump 4, or flare the 6 to threaten the
  // Heavy Haul contract). Scores and contracts show a close, live round.
  G.round = 2;
  G.trump = 'star';
  G.pScore = 41; G.aScore = 36;
  G.pHand = [
    { suit: 'ember', rank: 8 }, { suit: 'tide', rank: 6 }, { suit: 'tide', rank: 2 },
    { suit: 'grove', rank: 5 }, { suit: 'star', rank: 4 }, { suit: 'star', rank: 1 },
  ];
  G.aHand = [
    { suit: 'ember', rank: 3 }, { suit: 'tide', rank: 7 }, { suit: 'grove', rank: 9 },
    { suit: 'grove', rank: 2 }, { suit: 'star', rank: 8 },
  ];
  G.pFlares = 2; G.aFlares = 1;
  G.tricksPlayed = 2;
  G.roundTricks = { you: 1, foe: 1 };
  G.contracts = [
    { ...CONTRACT_POOL[4], claimedBy: null },
    { ...CONTRACT_POOL[1], claimedBy: SHOT === 'contract' ? 'you' : null },
    { ...CONTRACT_POOL[7], claimedBy: null },
  ];
  G.leader = 'foe'; G.turn = 'foe';
  G.trick = { you: null, foe: { suit: 'tide', rank: 9 }, youFlare: false, foeFlare: false };
  G.turn = 'you';
  G.selected = 1; // the 6 of Tide
  G.flareOn = true;
  if (SHOT === 'contract') {
    G.pScore += CONTRACT_POOL[1].bonus;
    showBanner('Contract claimed!', 'Nine Hunter · +6 pts');
    render('You captured a 9 last trick — contract claimed! Now Kael leads the 9 of Tide…');
  } else {
    render('Kael led the 9 of Tide. Flare your 6, trump in with Star, or duck?');
  }
}

stageShot();
