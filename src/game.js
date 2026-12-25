export const SUITS = [
  { key: 'spades', symbol: '♠', label: 'pik', color: 'dark' },
  { key: 'hearts', symbol: '♥', label: 'kier', color: 'red' },
  { key: 'diamonds', symbol: '♦', label: 'karo', color: 'red' },
  { key: 'clubs', symbol: '♣', label: 'trefl', color: 'dark' },
];

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const ALLOWED_CARD_COUNTS = [4, 5, 6, 8];
export const FAILED_DUTCH_PENALTY = 5;
export const MATCH_TARGET_POINTS = 50;

export function getCardPoints(rank, color) {
  if (rank === 'K') return color === 'red' ? 0 : 13;
  if (rank === 'A') return 1;
  if (rank === 'J') return 11;
  if (rank === 'Q') return 12;
  return Number(rank);
}

export function getCardPower(rank) {
  if (rank === 'Q') return 'peek';
  if (rank === 'J') return 'swap';
  return null;
}

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${rank}_${suit.key}`,
        rank,
        suit: suit.key,
        symbol: suit.symbol,
        suitLabel: suit.label,
        color: suit.color,
        points: getCardPoints(rank, suit.color),
        power: getCardPower(rank),
      });
    }
  }
  return deck;
}

export function shuffle(array, rng = Math.random) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function otherSide(side) {
  return side === 'player' ? 'bot' : 'player';
}

export class DutchGame {
  constructor({
    difficulty = 'medium',
    matchFormat = 'single',
    cardCount = 4,
    chaosMode = false,
    rng = Math.random,
  } = {}) {
    this.difficulty = difficulty;
    this.matchFormat = matchFormat; // 'single' | 'match50'
    this.cardCount = ALLOWED_CARD_COUNTS.includes(Number(cardCount)) ? Number(cardCount) : 4;
    this.chaosMode = Boolean(chaosMode);
    this.rng = rng;

    this.roundNumber = 0;
    this.matchScores = { player: 0, bot: 0 };
    this.matchOver = false;
    this.matchWinner = null;

    this.resetRoundState();
  }

  resetRoundState() {
    this.phase = 'idle'; // 'idle' | 'peek' | 'playing' | 'round_over'
    this.turn = 'player'; // 'player' | 'bot'
    // subphase:
    // 'choose' | 'drawn_deck' | 'take_discard' | 'power_queen' | 'power_queen_view' | 'power_jack' | 'post_move' | 'final_burn'
    this.subphase = 'choose';
    this.slots = {
      player: [],
      bot: [],
    };
    this.initialPeekIndices = [];
    this.drawPile = [];
    this.discardPile = [];
    this.drawnCard = null;
    this.heldDiscardCard = null;

    this.dutchCaller = null; // null | 'player' | 'bot'
    this.finalTurnPending = false;

    this.peekedQueenTarget = null; // { side, index, card }
    this.jackSelection = { playerIndex: null, botIndex: null };
    // Saved state when a power is triggered mid-phase via `burnCard` (so turn/subphase resumes cleanly!)
    this.powerResumeState = null;

    this.turnNumber = 1;
    this.stats = {
      playerSwaps: 0,
      playerBurns: 0,
      playerPenalties: 0,
    };
    this.lastRoundResult = null;
  }

  startNewMatch({
    difficulty = this.difficulty,
    matchFormat = this.matchFormat,
    cardCount = this.cardCount,
    chaosMode = this.chaosMode,
    starter = 'player',
  } = {}) {
    this.difficulty = difficulty;
    this.matchFormat = matchFormat;
    this.cardCount = ALLOWED_CARD_COUNTS.includes(Number(cardCount)) ? Number(cardCount) : 4;
    this.chaosMode = Boolean(chaosMode);
    this.roundNumber = 0;
    this.matchScores = { player: 0, bot: 0 };
    this.matchOver = false;
    this.matchWinner = null;
    return this.startRound({ starter });
  }

  startRound({ starter = 'player' } = {}) {
    this.resetRoundState();
    this.roundNumber += 1;

    const n = this.cardCount;
    const deck = shuffle(createDeck(), this.rng);
    this.slots.player = deck.slice(0, n);
    this.slots.bot = deck.slice(n, n * 2);
    this.discardPile = [deck[n * 2]];
    this.drawPile = deck.slice(n * 2 + 1);

    this.turn = starter;
    this.phase = 'peek';
    this.subphase = 'choose';
    return this;
  }

  selectInitialPeekCard(slotIndex) {
    if (this.phase !== 'peek') return { ok: false, reason: 'not_peek_phase' };
    if (slotIndex < 0 || slotIndex >= this.slots.player.length) {
      return { ok: false, reason: 'out_of_range' };
    }
    if (this.initialPeekIndices.includes(slotIndex)) {
      return { ok: false, reason: 'already_peeked' };
    }
    if (this.initialPeekIndices.length >= 2) {
      return { ok: false, reason: 'limit_reached' };
    }

    this.initialPeekIndices.push(slotIndex);
    return {
      ok: true,
      slotIndex,
      card: this.slots.player[slotIndex],
      peekedCount: this.initialPeekIndices.length,
      readyToStart: this.initialPeekIndices.length >= Math.min(2, this.slots.player.length),
    };
  }

  canFinishInitialPeek() {
    const needed = Math.min(2, this.slots.player.length);
    return this.phase === 'peek' && this.initialPeekIndices.length >= needed;
  }

  finishInitialPeek() {
    if (!this.canFinishInitialPeek()) {
      return { ok: false, reason: 'pick_two_cards_first' };
    }
    this.phase = 'playing';
    this.subphase = 'choose';
    return { ok: true, turn: this.turn };
  }

  getTopDiscard() {
    if (this.discardPile.length === 0) return null;
    return this.discardPile[this.discardPile.length - 1];
  }

  getRecentDiscards(maxCount = 4) {
    if (this.discardPile.length === 0) return [];
    return this.discardPile.slice(-maxCount);
  }

  getHeldCard() {
    if (this.subphase === 'drawn_deck') return this.drawnCard;
    if (this.subphase === 'take_discard') return this.heldDiscardCard;
    return null;
  }

  getActiveIndices(side) {
    const list = this.slots[side] || [];
    const res = [];
    for (let i = 0; i < list.length; i++) {
      if (list[i]) res.push(i);
    }
    return res;
  }

  getActiveCardCount(side) {
    return (this.slots[side] || []).length;
  }

  getRawPoints(side) {
    let sum = 0;
    for (const card of this.slots[side] || []) {
      if (card) sum += card.points;
    }
    return sum;
  }

  isJackAllowedNow() {
    if (this.getActiveCardCount('player') === 0 || this.getActiveCardCount('bot') === 0) {
      return false;
    }
    if (this.dutchCaller !== null && !this.chaosMode) {
      return false;
    }
    return true;
  }

  canPlayerDragBurnNow() {
    if (this.phase !== 'playing') return false;
    if (!this.getTopDiscard()) return false;
    if (this.slots.player.length === 0) return false;
    if (this.turn === 'player') {
      return (
        this.subphase === 'choose' ||
        this.subphase === 'post_move' ||
        this.subphase === 'final_burn'
      );
    }
    // During bot's turn, allow player to burn onto the open discard pile while bot isn't mid-power
    return this.subphase === 'choose' || this.subphase === 'drawn_deck';
  }

  ensureDrawPile() {
    if (this.drawPile.length > 0) return true;
    if (this.discardPile.length <= 1) return false;

    const top = this.discardPile[this.discardPile.length - 1];
    const recyclable = this.discardPile.slice(0, -1);
    this.drawPile = shuffle(recyclable, this.rng);
    this.discardPile = [top];
    return this.drawPile.length > 0;
  }

  drawOneFromDeck() {
    if (!this.ensureDrawPile()) return null;
    return this.drawPile.pop();
  }

  givePenaltyCard(side) {
    const card = this.drawOneFromDeck();
    if (!card) return null;
    this.slots[side].push(card);
    return { card, index: this.slots[side].length - 1 };
  }

  /**
   * Central power activation whenever ANY move throws a Queen (`Q`) or Jack (`J`)
   * onto the center discard pile (deck discard, deck swap, discard swap, OR pair burn!).
   */
  activateDiscardedCardPower(side, discardedCard, resumeState = null) {
    if (!discardedCard || !discardedCard.power) {
      return { triggered: null, jackBlockedByDutch: false };
    }

    if (discardedCard.power === 'peek') {
      const hasTargets =
        this.getActiveCardCount('player') + this.getActiveCardCount('bot') > 0;
      if (hasTargets) {
        this.powerResumeState = resumeState;
        this.turn = side;
        this.subphase = 'power_queen';
        this.peekedQueenTarget = null;
        return { triggered: 'peek', jackBlockedByDutch: false };
      }
    }

    if (discardedCard.power === 'swap') {
      if (this.isJackAllowedNow()) {
        this.powerResumeState = resumeState;
        this.turn = side;
        this.subphase = 'power_jack';
        this.jackSelection = { playerIndex: null, botIndex: null };
        return { triggered: 'swap', jackBlockedByDutch: false };
      }
      if (this.dutchCaller !== null && !this.chaosMode) {
        return { triggered: null, jackBlockedByDutch: true };
      }
    }

    return { triggered: null, jackBlockedByDutch: false };
  }

  /**
   * Completes power resolution: either resumes a paused state (when power came from `burnCard`)
   * or completes the turn's main move (when power came from a swap/discard).
   */
  finishPowerResolution(side) {
    if (this.powerResumeState) {
      const resume = this.powerResumeState;
      this.powerResumeState = null;
      this.turn = resume.turn;
      this.subphase = resume.subphase;
      this.peekedQueenTarget = null;
      this.jackSelection = { playerIndex: null, botIndex: null };
      return {
        roundEnded: false,
        resumedFromBurn: true,
        postMoveWindow: resume.turn === 'player' && resume.subphase === 'post_move',
        finalBurnWindow: resume.subphase === 'final_burn',
        nextTurn: this.turn,
      };
    }
    return this.completeMainMove(side);
  }

  /**
   * Burn / throw a matching card onto the center discard pile.
   * If the thrown card is a Queen (`Q`) or Jack (`J`) and the round didn't end at 0 cards,
   * its special power activates!
   */
  burnCard(side, slotIndex) {
    if (this.phase !== 'playing') {
      return { ok: false, reason: 'not_playing' };
    }
    if (side === 'player') {
      if (this.turn === 'player' && this.subphase === 'take_discard' && this.heldDiscardCard) {
        this.cancelTakeDiscard('player');
      }
      if (!this.canPlayerDragBurnNow()) {
        return { ok: false, reason: 'invalid_subphase' };
      }
    } else {
      if (
        this.turn !== 'bot' &&
        !(this.subphase === 'final_burn' && (this.dutchCaller !== 'bot' || this.chaosMode))
      ) {
        return { ok: false, reason: 'not_bot_turn' };
      }
      if (
        this.turn === 'bot' &&
        this.subphase !== 'choose' &&
        this.subphase !== 'post_move'
      ) {
        return { ok: false, reason: 'not_bot_turn' };
      }
    }

    const topDiscard = this.getTopDiscard();
    if (!topDiscard) {
      return { ok: false, reason: 'no_discard' };
    }
    const card = this.slots[side]?.[slotIndex] || null;
    if (!card) {
      return { ok: false, reason: 'empty_slot' };
    }

    const prevTurn = this.turn;
    const prevSubphase = this.subphase;

    if (card.rank === topDiscard.rank) {
      this.slots[side].splice(slotIndex, 1);
      this.discardPile.push(card);
      if (side === 'player') this.stats.playerBurns += 1;

      if (this.slots[side].length === 0) {
        this.finishRound('empty_hand', side);
        return {
          ok: true,
          matched: true,
          burnedCard: card,
          slotIndex,
          powerTriggered: null,
          roundEnded: true,
        };
      }

      const pwr = this.activateDiscardedCardPower(side, card, {
        turn: prevTurn,
        subphase: prevSubphase,
      });

      return {
        ok: true,
        matched: true,
        burnedCard: card,
        slotIndex,
        powerTriggered: pwr.triggered,
        jackBlockedByDutch: pwr.jackBlockedByDutch,
        roundEnded: false,
      };
    }

    if (side === 'player') this.stats.playerPenalties += 1;
    const penalty = this.givePenaltyCard(side);
    return {
      ok: true,
      matched: false,
      wrongCard: card,
      targetRank: topDiscard.rank,
      slotIndex,
      penaltySlotIndex: penalty ? penalty.index : null,
      penaltyCard: penalty ? penalty.card : null,
    };
  }

  pickupFromDiscard(side = 'player') {
    if (this.phase !== 'playing' || this.turn !== side) {
      return { ok: false, reason: 'not_your_turn' };
    }
    if (this.subphase === 'take_discard' && this.heldDiscardCard) {
      return this.cancelTakeDiscard(side);
    }
    if (this.subphase !== 'choose') {
      return { ok: false, reason: 'invalid_subphase' };
    }
    const top = this.getTopDiscard();
    if (!top) return { ok: false, reason: 'no_discard' };

    this.heldDiscardCard = this.discardPile.pop();
    this.subphase = 'take_discard';
    return { ok: true, active: true, card: this.heldDiscardCard };
  }

  cancelTakeDiscard(side = 'player') {
    if (this.phase !== 'playing' || this.turn !== side || this.subphase !== 'take_discard') {
      return { ok: false };
    }
    if (this.heldDiscardCard) {
      this.discardPile.push(this.heldDiscardCard);
      this.heldDiscardCard = null;
    }
    this.subphase = 'choose';
    return { ok: true, active: false };
  }

  callDutch(side) {
    if (this.phase !== 'playing' || this.turn !== side) {
      return { ok: false, reason: 'not_your_turn' };
    }
    if (this.subphase === 'take_discard' && this.heldDiscardCard) {
      this.cancelTakeDiscard(side);
    }
    if (this.subphase !== 'choose') {
      return { ok: false, reason: 'already_drew' };
    }
    if (this.dutchCaller !== null) {
      return { ok: false, reason: 'already_called' };
    }

    this.dutchCaller = side;
    this.finalTurnPending = true;
    this.subphase = 'choose';
    this.turn = otherSide(side);
    this.turnNumber += 1;
    return { ok: true, caller: side, nextTurn: this.turn };
  }

  drawFromDeck(side) {
    if (this.phase !== 'playing' || this.turn !== side) {
      return { ok: false, reason: 'not_your_turn' };
    }
    if (this.subphase === 'take_discard' && this.heldDiscardCard) {
      this.cancelTakeDiscard(side);
    }
    if (this.subphase !== 'choose') {
      return { ok: false, reason: 'invalid_subphase' };
    }

    const reshuffled = this.drawPile.length === 0 && this.discardPile.length > 1;
    const card = this.drawOneFromDeck();
    if (!card) {
      this.finishRound('deck_exhausted');
      return { ok: true, deckExhausted: true };
    }

    this.drawnCard = card;
    this.subphase = 'drawn_deck';
    return { ok: true, card, reshuffled };
  }

  swapDrawnWithSlot(side, slotIndex) {
    if (this.phase !== 'playing' || this.turn !== side || this.subphase !== 'drawn_deck') {
      return { ok: false, reason: 'invalid_state' };
    }
    const oldCard = this.slots[side]?.[slotIndex] || null;
    if (!oldCard || !this.drawnCard) {
      return { ok: false, reason: 'empty_slot' };
    }

    const placedCard = this.drawnCard;
    this.drawnCard = null;
    this.slots[side][slotIndex] = placedCard;
    this.discardPile.push(oldCard);
    if (side === 'player') this.stats.playerSwaps += 1;

    return this.afterTurnCardDiscarded(side, oldCard, {
      action: 'swap_deck',
      slotIndex,
      placedCard,
      discardedCard: oldCard,
    });
  }

  discardDrawn(side) {
    if (this.phase !== 'playing' || this.turn !== side || this.subphase !== 'drawn_deck') {
      return { ok: false, reason: 'invalid_state' };
    }
    if (!this.drawnCard) {
      return { ok: false, reason: 'no_drawn_card' };
    }

    const discarded = this.drawnCard;
    this.drawnCard = null;
    this.discardPile.push(discarded);

    return this.afterTurnCardDiscarded(side, discarded, {
      action: 'discard_drawn',
      discardedCard: discarded,
    });
  }

  /**
   * Taking a card from the discard pile and swapping out `oldCard` onto the discard pile
   * ALSO activates `oldCard`'s power if `oldCard` is a Queen (`Q`) or Jack (`J`)!
   */
  swapDiscardWithSlot(side, slotIndex) {
    if (this.phase !== 'playing' || this.turn !== side) {
      return { ok: false, reason: 'not_your_turn' };
    }
    if (this.subphase !== 'choose' && this.subphase !== 'take_discard') {
      return { ok: false, reason: 'invalid_subphase' };
    }

    const oldCard = this.slots[side]?.[slotIndex] || null;
    if (!oldCard) {
      return { ok: false, reason: 'invalid_target' };
    }

    let takenCard = null;
    if (this.subphase === 'take_discard' && this.heldDiscardCard) {
      takenCard = this.heldDiscardCard;
      this.heldDiscardCard = null;
    } else {
      takenCard = this.getTopDiscard();
      if (!takenCard) return { ok: false, reason: 'no_discard' };
      this.discardPile.pop();
    }

    this.slots[side][slotIndex] = takenCard;
    this.discardPile.push(oldCard);
    if (side === 'player') this.stats.playerSwaps += 1;

    return this.afterTurnCardDiscarded(side, oldCard, {
      action: 'swap_discard',
      slotIndex,
      takenCard,
      discardedCard: oldCard,
    });
  }

  afterTurnCardDiscarded(side, discardedCard, payload) {
    const pwr = this.activateDiscardedCardPower(side, discardedCard, null);
    if (pwr.triggered) {
      return {
        ok: true,
        ...payload,
        powerTriggered: pwr.triggered,
        jackBlockedByDutch: false,
        roundEnded: false,
      };
    }

    const endRes = this.completeMainMove(side);
    return {
      ok: true,
      ...payload,
      powerTriggered: null,
      jackBlockedByDutch: pwr.jackBlockedByDutch,
      ...endRes,
    };
  }

  completeMainMove(side) {
    if (side === 'player' && this.dutchCaller !== null && this.finalTurnPending) {
      return this.enterFinalBurnOrFinish();
    }
    if (this.getTopDiscard() && this.slots[side]?.length > 0) {
      this.subphase = 'post_move';
      this.peekedQueenTarget = null;
      this.jackSelection = { playerIndex: null, botIndex: null };
      return { roundEnded: false, postMoveWindow: true, nextTurn: side };
    }
    return this.advanceTurn();
  }

  enterFinalBurnOrFinish() {
    this.finalTurnPending = false;
    this.peekedQueenTarget = null;
    this.jackSelection = { playerIndex: null, botIndex: null };
    if (this.getTopDiscard() && this.slots.player.length > 0) {
      this.turn = 'player';
      this.subphase = 'final_burn';
      return { roundEnded: false, finalBurnWindow: true, nextTurn: 'player' };
    }
    this.finishRound('dutch', this.dutchCaller);
    return { roundEnded: true, result: this.lastRoundResult };
  }

  finishFinalBurn() {
    if (this.phase !== 'playing' || this.subphase !== 'final_burn') {
      return { ok: false };
    }
    this.finishRound('dutch', this.dutchCaller);
    return { ok: true, roundEnded: true, result: this.lastRoundResult };
  }

  endPostMove(side = this.turn) {
    if (this.phase !== 'playing') return { ok: false };
    if (this.turn !== side || this.subphase !== 'post_move') {
      return { ok: false };
    }
    return { ok: true, ...this.advanceTurn() };
  }

  useQueenPeek(side, targetSide, targetIndex, { autoAdvance = false } = {}) {
    if (this.phase !== 'playing' || this.turn !== side || this.subphase !== 'power_queen') {
      return { ok: false, reason: 'invalid_state' };
    }
    const card = this.slots[targetSide]?.[targetIndex] || null;
    if (!card) {
      return { ok: false, reason: 'empty_slot' };
    }

    if (autoAdvance) {
      const endRes = this.finishPowerResolution(side);
      return {
        ok: true,
        targetSide,
        targetIndex,
        card,
        ...endRes,
      };
    }

    this.peekedQueenTarget = { side: targetSide, index: targetIndex, card };
    this.subphase = 'power_queen_view';
    return {
      ok: true,
      targetSide,
      targetIndex,
      card,
      viewing: true,
    };
  }

  confirmQueenPeek(side = 'player') {
    if (this.phase !== 'playing' || this.turn !== side || this.subphase !== 'power_queen_view') {
      return { ok: false, reason: 'invalid_state' };
    }
    const viewed = this.peekedQueenTarget;
    this.peekedQueenTarget = null;
    const endRes = this.finishPowerResolution(side);
    return { ok: true, viewed, ...endRes };
  }

  useJackSwap(side, playerIndex, botIndex) {
    if (this.phase !== 'playing' || this.turn !== side || this.subphase !== 'power_jack') {
      return { ok: false, reason: 'invalid_state' };
    }
    if (!this.isJackAllowedNow()) {
      return { ok: false, reason: 'dutch_locked' };
    }
    const pCard = this.slots.player?.[playerIndex] || null;
    const bCard = this.slots.bot?.[botIndex] || null;
    if (!pCard || !bCard) {
      return { ok: false, reason: 'empty_slot' };
    }

    this.slots.player[playerIndex] = bCard;
    this.slots.bot[botIndex] = pCard;
    this.jackSelection = { playerIndex: null, botIndex: null };

    const endRes = this.finishPowerResolution(side);
    return {
      ok: true,
      playerIndex,
      botIndex,
      ...endRes,
    };
  }

  selectJackSlot(targetSide, slotIndex) {
    if (this.phase !== 'playing' || this.turn !== 'player' || this.subphase !== 'power_jack') {
      return { ok: false };
    }
    if (!this.slots[targetSide]?.[slotIndex]) {
      return { ok: false };
    }
    if (targetSide === 'player') {
      this.jackSelection.playerIndex =
        this.jackSelection.playerIndex === slotIndex ? null : slotIndex;
    } else {
      this.jackSelection.botIndex =
        this.jackSelection.botIndex === slotIndex ? null : slotIndex;
    }

    if (this.jackSelection.playerIndex !== null && this.jackSelection.botIndex !== null) {
      const pIdx = this.jackSelection.playerIndex;
      const bIdx = this.jackSelection.botIndex;
      return {
        ...this.useJackSwap('player', pIdx, bIdx),
        completedSwap: true,
      };
    }

    return { ok: true, completedSwap: false, selection: { ...this.jackSelection } };
  }

  skipPower(side) {
    if (this.phase !== 'playing' || this.turn !== side) {
      return { ok: false, reason: 'not_your_turn' };
    }
    if (
      this.subphase !== 'power_queen' &&
      this.subphase !== 'power_queen_view' &&
      this.subphase !== 'power_jack'
    ) {
      return { ok: false, reason: 'no_active_power' };
    }
    this.peekedQueenTarget = null;
    this.jackSelection = { playerIndex: null, botIndex: null };
    const endRes = this.finishPowerResolution(side);
    return { ok: true, skipped: true, ...endRes };
  }

  advanceTurn() {
    this.powerResumeState = null;
    if (this.heldDiscardCard) {
      this.discardPile.push(this.heldDiscardCard);
      this.heldDiscardCard = null;
    }
    this.subphase = 'choose';
    this.peekedQueenTarget = null;
    this.jackSelection = { playerIndex: null, botIndex: null };

    if (this.dutchCaller !== null && this.finalTurnPending) {
      return this.enterFinalBurnOrFinish();
    }

    if (this.drawPile.length === 0 && this.discardPile.length <= 1) {
      this.finishRound('deck_exhausted');
      return { roundEnded: true, result: this.lastRoundResult };
    }

    this.turn = otherSide(this.turn);
    this.turnNumber += 1;
    return { roundEnded: false, nextTurn: this.turn };
  }

  finishRound(endReason = 'dutch', actor = null) {
    this.powerResumeState = null;
    if (this.heldDiscardCard) {
      this.discardPile.push(this.heldDiscardCard);
      this.heldDiscardCard = null;
    }
    this.phase = 'round_over';
    this.subphase = 'choose';
    this.drawnCard = null;
    this.peekedQueenTarget = null;

    const playerRaw = this.getRawPoints('player');
    const botRaw = this.getRawPoints('bot');

    let playerPenalty = 0;
    let botPenalty = 0;
    let failedDutchSide = null;

    if (this.dutchCaller === 'player' && botRaw < playerRaw) {
      failedDutchSide = 'player';
      if (this.matchFormat === 'match50') playerPenalty = FAILED_DUTCH_PENALTY;
    } else if (this.dutchCaller === 'bot' && playerRaw < botRaw) {
      failedDutchSide = 'bot';
      if (this.matchFormat === 'match50') botPenalty = FAILED_DUTCH_PENALTY;
    }

    const playerAdded = playerRaw + playerPenalty;
    const botAdded = botRaw + botPenalty;

    let roundWinner = 'tie';
    if (playerAdded < botAdded) roundWinner = 'player';
    else if (botAdded < playerAdded) roundWinner = 'bot';

    this.matchScores.player += playerAdded;
    this.matchScores.bot += botAdded;

    if (this.matchFormat === 'single') {
      this.matchOver = true;
      this.matchWinner = roundWinner;
    } else if (
      this.matchScores.player >= MATCH_TARGET_POINTS ||
      this.matchScores.bot >= MATCH_TARGET_POINTS
    ) {
      this.matchOver = true;
      if (this.matchScores.player < this.matchScores.bot) this.matchWinner = 'player';
      else if (this.matchScores.bot < this.matchScores.player) this.matchWinner = 'bot';
      else this.matchWinner = 'tie';
    }

    this.lastRoundResult = {
      roundNumber: this.roundNumber,
      endReason,
      actor,
      dutchCaller: this.dutchCaller,
      chaosMode: this.chaosMode,
      failedDutchSide,
      playerRaw,
      botRaw,
      playerPenalty,
      botPenalty,
      playerAdded,
      botAdded,
      roundWinner,
      matchFormat: this.matchFormat,
      matchScores: { ...this.matchScores },
      matchOver: this.matchOver,
      matchWinner: this.matchWinner,
    };

    return this.lastRoundResult;
  }
}
