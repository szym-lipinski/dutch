import { createDeck } from './game.js?v=6';

const FULL_REFERENCE_DECK = createDeck();

export const BOT_CONFIGS = {
  easy: {
    key: 'easy',
    label: 'Łatwy',
    subtitle: 'Spokojny',
    stepDelayMs: 920,
    forgetChance: 0.1,
    burnChance: 0.72,
    postMoveBurnChance: 0.65,
    selfBurnCombo: true,
    powerChainSwap: true,
    cardCounting: false,
    defensiveDiscard: false,
    trackPlayerDiscardMaxPts: 3,
    trackPlayerSwappedSlots: false,
    smartJackSteal: false,
    maxUnknownReplaceDeckBase: 4,
    maxUnknownReplaceDiscard: 3,
    dutchLeadRequired: 2.6,
    dutchMaxPointsPerCard: 1.75,
    allowTightOneUnknownDutch: false,
    fallbackUnknownPts: 6.54,
  },
  medium: {
    key: 'medium',
    label: 'Średni',
    subtitle: 'Mocny',
    stepDelayMs: 820,
    forgetChance: 0.02,
    burnChance: 0.96,
    postMoveBurnChance: 0.95,
    selfBurnCombo: true,
    powerChainSwap: true,
    cardCounting: true,
    defensiveDiscard: false,
    trackPlayerDiscardMaxPts: 6,
    trackPlayerSwappedSlots: true,
    smartJackSteal: true,
    maxUnknownReplaceDeckBase: 5,
    maxUnknownReplaceDiscard: 4,
    dutchLeadRequired: 1.9,
    dutchMaxPointsPerCard: 2.3,
    allowTightOneUnknownDutch: false,
    fallbackUnknownPts: 6.54,
  },
  hard: {
    key: 'hard',
    label: 'Trudny',
    subtitle: 'Arcymistrz',
    stepDelayMs: 760,
    forgetChance: 0,
    burnChance: 1.0,
    postMoveBurnChance: 1.0,
    selfBurnCombo: true,
    powerChainSwap: true,
    cardCounting: true,
    defensiveDiscard: true,
    trackPlayerDiscardMaxPts: 13,
    trackPlayerSwappedSlots: true,
    smartJackSteal: true,
    maxUnknownReplaceDeckBase: 5,
    maxUnknownReplaceDiscard: 4,
    dutchLeadRequired: 1.55,
    dutchMaxPointsPerCard: 2.3,
    allowTightOneUnknownDutch: true,
    fallbackUnknownPts: 6.54,
  },
};

function shiftMapAfterSplice(map, removedIndex) {
  const next = new Map();
  for (const [idx, val] of map.entries()) {
    if (idx < removedIndex) next.set(idx, val);
    else if (idx > removedIndex) next.set(idx - 1, val);
  }
  map.clear();
  for (const [k, v] of next.entries()) map.set(k, v);
}

function shiftSetAfterSplice(set, removedIndex) {
  const next = new Set();
  for (const idx of set.values()) {
    if (idx < removedIndex) next.add(idx);
    else if (idx > removedIndex) next.add(idx - 1);
  }
  set.clear();
  for (const idx of next.values()) set.add(idx);
}

/**
 * Grandmaster-level, 100% honest tactical AI for Dutch.
 * Uses only legitimately observed cards, full unseen-deck card counting, multi-burn & self-burn combos,
 * Q/J power-extraction swaps from both deck and discard, surgical Jack double-swings, and realistic
 * opponent final-turn projection when timing DUTCH calls.
 */
export class DutchBot {
  constructor(difficulty = 'medium', rng = Math.random) {
    this.rng = rng;
    this.setDifficulty(difficulty);
    this.ownMemory = new Map(); // slotIndex -> Card
    this.playerMemory = new Map(); // slotIndex -> Card
    this.playerDeckSwappedSlots = new Set();
    this.initialPeekedBotIndices = [];
  }

  setDifficulty(difficulty) {
    this.difficulty = BOT_CONFIGS[difficulty] ? difficulty : 'medium';
    this.cfg = BOT_CONFIGS[this.difficulty];
  }

  initRoundMemory(game) {
    this.ownMemory.clear();
    this.playerMemory.clear();
    this.playerDeckSwappedSlots.clear();
    this.initialPeekedBotIndices = [];

    const botSlots = game.slots.bot || [];
    const indices = botSlots.map((_, idx) => idx);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const chosen = indices.slice(0, Math.min(2, indices.length)).sort((a, b) => a - b);
    this.initialPeekedBotIndices = chosen;
    for (const idx of chosen) {
      if (botSlots[idx]) this.ownMemory.set(idx, botSlots[idx]);
    }
  }

  observePlayerEvent(event) {
    if (!event) return;

    if (event.type === 'player_burn_success') {
      shiftMapAfterSplice(this.playerMemory, event.slotIndex);
      shiftSetAfterSplice(this.playerDeckSwappedSlots, event.slotIndex);
    } else if (event.type === 'player_burn_fail') {
      if (
        event.wrongCard &&
        event.wrongCard.points <= this.cfg.trackPlayerDiscardMaxPts
      ) {
        this.playerMemory.set(event.slotIndex, event.wrongCard);
      }
      if (event.penaltySlotIndex !== null && event.penaltySlotIndex !== undefined) {
        this.playerMemory.delete(event.penaltySlotIndex);
        this.playerDeckSwappedSlots.delete(event.penaltySlotIndex);
      }
    } else if (event.type === 'player_swap_discard') {
      this.playerDeckSwappedSlots.delete(event.slotIndex);
      if (
        event.takenCard &&
        event.takenCard.points <= this.cfg.trackPlayerDiscardMaxPts
      ) {
        this.playerMemory.set(event.slotIndex, event.takenCard);
      } else {
        this.playerMemory.delete(event.slotIndex);
      }
    } else if (event.type === 'player_swap_deck') {
      this.playerMemory.delete(event.slotIndex);
      if (this.cfg.trackPlayerSwappedSlots) {
        this.playerDeckSwappedSlots.add(event.slotIndex);
      }
    } else if (event.type === 'jack_swap') {
      const { playerIndex, botIndex } = event;
      const knownPlayerCard = this.playerMemory.get(playerIndex) || null;
      const knownBotCard = this.ownMemory.get(botIndex) || null;

      if (knownPlayerCard) this.ownMemory.set(botIndex, knownPlayerCard);
      else this.ownMemory.delete(botIndex);

      if (knownBotCard) this.playerMemory.set(playerIndex, knownBotCard);
      else this.playerMemory.delete(playerIndex);

      this.playerDeckSwappedSlots.delete(playerIndex);
    }
  }

  applyMemoryDecay(game) {
    for (const idx of [...this.ownMemory.keys()]) {
      if (!game.slots.bot[idx]) this.ownMemory.delete(idx);
    }
    for (const idx of [...this.playerMemory.keys()]) {
      if (!game.slots.player[idx]) this.playerMemory.delete(idx);
    }
    for (const idx of [...this.playerDeckSwappedSlots.values()]) {
      if (!game.slots.player[idx]) this.playerDeckSwappedSlots.delete(idx);
    }

    if (this.cfg.forgetChance <= 0 || this.ownMemory.size <= 1) return;
    if (this.rng() < this.cfg.forgetChance) {
      const keys = [...this.ownMemory.keys()];
      const dropKey = keys[Math.floor(this.rng() * keys.length)];
      this.ownMemory.delete(dropKey);
    }
  }

  analyzeUnseenPool(game) {
    if (!this.cfg.cardCounting) {
      return {
        expectedUnknownPts: this.cfg.fallbackUnknownPts,
        seenRankCounts: new Map(),
        playerKnownRanks: new Set(),
      };
    }

    const seenIds = new Set();
    const seenRankCounts = new Map();
    const markSeen = (card) => {
      if (!card || seenIds.has(card.id)) return;
      seenIds.add(card.id);
      seenRankCounts.set(card.rank, (seenRankCounts.get(card.rank) || 0) + 1);
    };

    for (const c of game.discardPile) markSeen(c);
    if (game.drawnCard && game.turn === 'bot') markSeen(game.drawnCard);
    for (const c of this.ownMemory.values()) markSeen(c);
    for (const c of this.playerMemory.values()) markSeen(c);

    let unseenSum = 0;
    let unseenCount = 0;
    for (const c of FULL_REFERENCE_DECK) {
      if (!seenIds.has(c.id)) {
        unseenSum += c.points;
        unseenCount += 1;
      }
    }

    const playerKnownRanks = new Set();
    for (const c of this.playerMemory.values()) {
      if (c) playerKnownRanks.add(c.rank);
    }

    return {
      expectedUnknownPts:
        unseenCount > 0 ? unseenSum / unseenCount : this.cfg.fallbackUnknownPts,
      seenRankCounts,
      playerKnownRanks,
    };
  }

  estimateOwnScore(game, pool) {
    const active = game.getActiveIndices('bot');
    let knownSum = 0;
    let unknownCount = 0;
    for (const idx of active) {
      const mem = this.ownMemory.get(idx);
      if (mem) knownSum += mem.points;
      else unknownCount += 1;
    }
    return {
      activeCount: active.length,
      knownSum,
      unknownCount,
      estimatedTotal: knownSum + unknownCount * pool.expectedUnknownPts,
    };
  }

  estimatePlayerScore(game, pool) {
    const active = game.getActiveIndices('player');
    const slotEstimates = [];
    let knownSum = 0;
    let unknownCount = 0;

    const swappedEst = Math.min(2.75, pool.expectedUnknownPts * 0.45);
    const untouchedEst = Math.max(4.7, pool.expectedUnknownPts - Math.min(1.1, game.turnNumber * 0.05));

    for (const idx of active) {
      const mem = this.playerMemory.get(idx);
      if (mem) {
        knownSum += mem.points;
        slotEstimates.push(mem.points);
      } else {
        unknownCount += 1;
        if (this.cfg.trackPlayerSwappedSlots && this.playerDeckSwappedSlots.has(idx)) {
          slotEstimates.push(swappedEst);
        } else {
          slotEstimates.push(untouchedEst);
        }
      }
    }

    const currentExpected = slotEstimates.reduce((a, b) => a + b, 0);

    // Model what the player can realistically achieve in their 1 final turn:
    // On 1 random draw (or taking topDiscard if low!), player replaces their single worst slot ~60% of the time
    // with an average ~3.1-pt improvement (or burns a card ~12% of the time).
    let projectedAfterFinalTurn = currentExpected;
    if (slotEstimates.length > 0) {
      const worstPlayerSlot = Math.max(...slotEstimates);
      const topD = game.getTopDiscard();
      const guaranteedDiscardOption = topD ? topD.points : 99;
      const expectedIncomingOnFinalTurn = Math.min(guaranteedDiscardOption, 3.6);
      const singleTurnImprovement = Math.max(1.2, (worstPlayerSlot - expectedIncomingOnFinalTurn) * 0.72);
      projectedAfterFinalTurn = Math.max(0, currentExpected - singleTurnImprovement);
    }

    return {
      activeCount: active.length,
      knownSum,
      unknownCount,
      estimatedTotal: currentExpected,
      projectedAfterFinalTurn,
    };
  }

  countKnownOwnRank(game, rank, excludeIdx = -1) {
    let count = 0;
    for (const idx of game.getActiveIndices('bot')) {
      if (idx === excludeIdx) continue;
      const mem = this.ownMemory.get(idx);
      if (mem && mem.rank === rank) count += 1;
    }
    return count;
  }

  findKnownMatchingSlot(game, rank) {
    for (const idx of game.getActiveIndices('bot')) {
      const mem = this.ownMemory.get(idx);
      if (mem && mem.rank === rank) return idx;
    }
    return null;
  }

  evaluateSlotReplacement(game, slotIndex, incomingCard, { fromDiscard = false, pool }) {
    const isFinalChance = game.dutchCaller === 'player';
    const incomingPts = incomingCard.points;
    const knownOld = this.ownMemory.get(slotIndex) || null;
    const ownUnknownTotal = game
      .getActiveIndices('bot')
      .filter((i) => !this.ownMemory.has(i)).length;

    let baseOldValue = knownOld ? knownOld.points : pool.expectedUnknownPts;

    if (!knownOld) {
      // Only accept a 5 into an unknown slot when we still have >= 3 unknown slots (e.g. 6/8-card game) or on final turn!
      const deckUnknownCap =
        ownUnknownTotal >= 3
          ? this.cfg.maxUnknownReplaceDeckBase + 1
          : this.cfg.maxUnknownReplaceDeckBase;
      const maxUnknownAccept = fromDiscard
        ? ownUnknownTotal >= 3
          ? this.cfg.maxUnknownReplaceDiscard
          : Math.min(3, this.cfg.maxUnknownReplaceDiscard)
        : isFinalChance
        ? Math.max(5, Math.floor(pool.expectedUnknownPts))
        : deckUnknownCap;

      if (incomingPts > maxUnknownAccept) {
        return -999;
      }

      // Discovery bonus: turning an unknown slot into a known low card unlocks burns,
      // lets us call DUTCH confidently, and ~15% of the time flips out a hidden Q/J for a bonus power!
      const discoveryBonus = isFinalChance ? 0.45 : fromDiscard ? 1.25 : 1.85;
      baseOldValue += discoveryBonus;
    } else {
      // When replacing a KNOWN card, don't waste a turn on a tiny 1-pt upgrade like 5->4 unless incoming <= 2
      // (or unless throwing knownOld triggers a self-burn combo or Q/J power!).
      const hasCombo =
        (this.cfg.selfBurnCombo && this.countKnownOwnRank(game, knownOld.rank, slotIndex) > 0) ||
        (this.cfg.powerChainSwap && Boolean(knownOld.power));
      if (!isFinalChance && !hasCombo && incomingPts >= 3 && knownOld.points - incomingPts < 2) {
        return -999;
      }
    }

    let netGain = baseOldValue - incomingPts;

    if (knownOld) {
      // 1) SELF-BURN COMBO: Throwing `knownOld` onto discard lets bot IMMEDIATELY burn any other known copy of `knownOld.rank`!
      if (this.cfg.selfBurnCombo) {
        const extraCopies = this.countKnownOwnRank(game, knownOld.rank, slotIndex);
        if (extraCopies > 0) {
          netGain += extraCopies * (knownOld.points + 3.4);
          if (knownOld.power) netGain += 2.8;
        }
      }

      // 2) POWER-CHAIN BONUS: Throwing a known Q or J from our hand triggers its power (from BOTH deck AND discard swaps!)
      if (this.cfg.powerChainSwap && knownOld.power) {
        const samePowerFromDiscard = fromDiscard && incomingCard.power === knownOld.power;
        if (!samePowerFromDiscard) {
          if (knownOld.power === 'peek') {
            const otherUnknowns = game
              .getActiveIndices('bot')
              .filter((i) => i !== slotIndex && !this.ownMemory.has(i)).length;
            netGain += otherUnknowns > 0 ? 4.5 : 2.1;
          } else if (knownOld.power === 'swap' && game.isJackAllowedNow()) {
            netGain += 4.8;
          }
        }
      }

      // 3) DEFENSIVE DISCARDING: Don't feed the player a rank we know they hold!
      if (this.cfg.defensiveDiscard && !isFinalChance) {
        if (pool.playerKnownRanks.has(knownOld.rank)) {
          netGain -= 4.8;
        } else {
          const deadCopies = pool.seenRankCounts.get(knownOld.rank) || 0;
          netGain += deadCopies * 0.42;
        }
      }
    }

    return netGain;
  }

  pickBestSlotToReplace(game, incomingCard, { fromDiscard = false, pool }) {
    const active = game.getActiveIndices('bot');
    if (active.length === 0) return null;

    const minRequiredGain = fromDiscard ? 2.5 : 1.0;

    let bestIdx = null;
    let bestScore = -999;

    for (const idx of active) {
      const score = this.evaluateSlotReplacement(game, idx, incomingCard, {
        fromDiscard,
        pool,
      });
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }

    if (bestIdx !== null && bestScore >= minRequiredGain) {
      return bestIdx;
    }
    return null;
  }

  shouldCallDutchNow(game, pool) {
    if (game.dutchCaller !== null) return false;
    if (game.turnNumber < 2) return false;

    const own = this.estimateOwnScore(game, pool);
    const opp = this.estimatePlayerScore(game, pool);

    // 0, 1, or 2 total points with 0 unknowns is an instant killer DUTCH call!
    if (own.unknownCount === 0 && own.knownSum <= 2) {
      return true;
    }

    const lateUrgency = Math.max(0, (game.turnNumber - (13 + game.cardCount * 1.8)) * 0.35);
    const maxComfortPts =
      Math.round(Math.max(4, own.activeCount * this.cfg.dutchMaxPointsPerCard)) +
      Math.floor(lateUrgency);

    if (own.unknownCount === 0) {
      if (
        own.knownSum <= maxComfortPts &&
        own.knownSum + this.cfg.dutchLeadRequired <= opp.projectedAfterFinalTurn + lateUrgency * 0.4
      ) {
        return true;
      }
    }

    // Tight 1-unknown call ONLY when holding <= 2 cards and known card is 0 pts (e.g. [0, ?] vs 4+ player cards!)
    if (
      this.cfg.allowTightOneUnknownDutch &&
      own.unknownCount === 1 &&
      own.activeCount <= 2 &&
      own.knownSum === 0 &&
      opp.activeCount >= 3 &&
      own.estimatedTotal + this.cfg.dutchLeadRequired + 1.5 <= opp.projectedAfterFinalTurn
    ) {
      return true;
    }

    return false;
  }

  /**
   * Checks if bot has a reactive burn during `final_burn` (when player finished their final move
   * onto a rank the bot knows it holds, and bot's hand isn't locked!).
   */
  findReactiveFinalBurnSlot(game) {
    if (game.phase !== 'playing' || game.subphase !== 'final_burn') return null;
    if (game.dutchCaller === 'bot' && !game.chaosMode) return null;
    if (this.rng() > this.cfg.postMoveBurnChance) return null;
    const topDiscard = game.getTopDiscard();
    if (!topDiscard) return null;
    return this.findKnownMatchingSlot(game, topDiscard.rank);
  }

  decideNextStep(game) {
    if (game.phase !== 'playing' || game.turn !== 'bot') return null;

    if (game.subphase === 'post_move') {
      const topDiscard = game.getTopDiscard();
      if (topDiscard && this.rng() <= this.cfg.postMoveBurnChance) {
        const matchIdx = this.findKnownMatchingSlot(game, topDiscard.rank);
        if (matchIdx !== null) {
          return { type: 'burn', slotIndex: matchIdx };
        }
      }
      return { type: 'end_post_move' };
    }

    const pool = this.analyzeUnseenPool(game);

    if (game.subphase === 'choose') {
      this.applyMemoryDecay(game);

      const topDiscard = game.getTopDiscard();
      if (topDiscard && this.rng() <= this.cfg.burnChance) {
        const matchIdx = this.findKnownMatchingSlot(game, topDiscard.rank);
        if (matchIdx !== null) {
          return { type: 'burn', slotIndex: matchIdx };
        }
      }

      if (this.shouldCallDutchNow(game, pool)) {
        return { type: 'call_dutch' };
      }

      if (topDiscard) {
        const target = this.pickBestSlotToReplace(game, topDiscard, {
          fromDiscard: true,
          pool,
        });
        if (target !== null) {
          return { type: 'take_discard_swap', slotIndex: target };
        }
      }

      return { type: 'draw_deck' };
    }

    if (game.subphase === 'drawn_deck' && game.drawnCard) {
      const card = game.drawnCard;

      // Self-burn combo: discard drawn rank `R` so we immediately burn our known `R` in `post_move`!
      if (this.cfg.selfBurnCombo && card.points >= 1) {
        const matchingOwnIdx = this.findKnownMatchingSlot(game, card.rank);
        if (matchingOwnIdx !== null) {
          if (card.points >= 2 || game.getActiveCardCount('bot') <= 3) {
            return { type: 'discard_drawn' };
          }
        }
      }

      const canUseQueen = card.power === 'peek';
      const canUseJack = card.power === 'swap' && game.isJackAllowedNow();
      if (canUseQueen || canUseJack) {
        return { type: 'discard_drawn' };
      }

      const target = this.pickBestSlotToReplace(game, card, {
        fromDiscard: false,
        pool,
      });
      if (target !== null) {
        return { type: 'swap_drawn', slotIndex: target };
      }
      return { type: 'discard_drawn' };
    }

    if (game.subphase === 'power_queen') {
      return this.decideQueenAction(game);
    }

    if (game.subphase === 'power_jack') {
      return this.decideJackAction(game, pool);
    }

    return { type: 'skip_power' };
  }

  decideQueenAction(game) {
    const ownActive = game.getActiveIndices('bot');
    const ownUnknown = ownActive.filter((idx) => !this.ownMemory.has(idx));
    if (ownUnknown.length > 0) {
      const idx = ownUnknown[Math.floor(this.rng() * ownUnknown.length)];
      return { type: 'queen_peek', targetSide: 'bot', targetIndex: idx };
    }

    const playerActive = game.getActiveIndices('player');
    const playerUnknown = playerActive.filter((idx) => !this.playerMemory.has(idx));
    if (playerUnknown.length > 0 && this.difficulty !== 'easy') {
      const swappedUnknown = playerUnknown.filter((idx) =>
        this.playerDeckSwappedSlots.has(idx)
      );
      const poolToPick = swappedUnknown.length > 0 ? swappedUnknown : playerUnknown;
      const idx = poolToPick[Math.floor(this.rng() * poolToPick.length)];
      return { type: 'queen_peek', targetSide: 'player', targetIndex: idx };
    }

    if (ownActive.length > 0) {
      return { type: 'queen_peek', targetSide: 'bot', targetIndex: ownActive[0] };
    }
    return { type: 'skip_power' };
  }

  decideJackAction(game, pool) {
    const ownActive = game.getActiveIndices('bot');
    const playerActive = game.getActiveIndices('player');
    if (ownActive.length === 0 || playerActive.length === 0 || !game.isJackAllowedNow()) {
      return { type: 'skip_power' };
    }

    const chaosFinalRaid = game.chaosMode && game.dutchCaller === 'player';
    const topDiscardRank = game.getTopDiscard()?.rank || null;

    let giveIdx = null;
    let giveScore = -999;

    for (const idx of ownActive) {
      const mem = this.ownMemory.get(idx);
      if (mem && this.cfg.selfBurnCombo && mem.rank === topDiscardRank && ownActive.length > 1) {
        continue;
      }
      const pts = mem ? mem.points : pool.expectedUnknownPts;
      const certaintyBonus = mem && mem.points >= 8 ? 0.65 : 0;
      const candidateScore = pts + certaintyBonus;
      if (candidateScore > giveScore) {
        giveScore = candidateScore;
        giveIdx = idx;
      }
    }

    if (giveIdx === null) giveIdx = ownActive[0];
    const giveMem = this.ownMemory.get(giveIdx);
    const giveEstPts = giveMem ? giveMem.points : pool.expectedUnknownPts;

    let takeIdx = null;
    let takeEstPts = Infinity;
    for (const idx of playerActive) {
      const mem = this.cfg.smartJackSteal ? this.playerMemory.get(idx) : null;
      let pts;
      if (mem) {
        pts = mem.points;
      } else if (chaosFinalRaid) {
        pts = this.playerDeckSwappedSlots.has(idx) ? 1.1 : 2.0;
      } else if (this.cfg.trackPlayerSwappedSlots && this.playerDeckSwappedSlots.has(idx)) {
        pts = 2.5;
      } else {
        pts = Math.max(4.5, pool.expectedUnknownPts - 0.7);
      }

      if (pts < takeEstPts) {
        takeEstPts = pts;
        takeIdx = idx;
      }
    }

    const minNetSingleSideGain = chaosFinalRaid ? 1.2 : 1.5;

    if (
      giveIdx !== null &&
      takeIdx !== null &&
      giveEstPts - takeEstPts >= minNetSingleSideGain
    ) {
      return { type: 'jack_swap', playerIndex: takeIdx, botIndex: giveIdx };
    }

    return { type: 'skip_power' };
  }

  executeStep(game, step) {
    if (!step) return null;

    if (step.type === 'burn') {
      const res = game.burnCard('bot', step.slotIndex);
      if (res.ok && res.matched) {
        shiftMapAfterSplice(this.ownMemory, step.slotIndex);
      }
      return { step, res };
    }

    if (step.type === 'end_post_move') {
      const res = game.endPostMove('bot');
      return { step, res };
    }

    if (step.type === 'call_dutch') {
      const res = game.callDutch('bot');
      return { step, res };
    }

    if (step.type === 'take_discard_swap') {
      const topBefore = game.getTopDiscard();
      const res = game.swapDiscardWithSlot('bot', step.slotIndex);
      if (res.ok && topBefore) {
        this.ownMemory.set(step.slotIndex, topBefore);
      }
      return { step, res };
    }

    if (step.type === 'draw_deck') {
      const res = game.drawFromDeck('bot');
      return { step, res };
    }

    if (step.type === 'swap_drawn') {
      const drawnBefore = game.drawnCard;
      const res = game.swapDrawnWithSlot('bot', step.slotIndex);
      if (res.ok && drawnBefore) {
        this.ownMemory.set(step.slotIndex, drawnBefore);
      }
      return { step, res };
    }

    if (step.type === 'discard_drawn') {
      const res = game.discardDrawn('bot');
      return { step, res };
    }

    if (step.type === 'queen_peek') {
      const res = game.useQueenPeek('bot', step.targetSide, step.targetIndex, {
        autoAdvance: true,
      });
      if (res.ok && res.card) {
        if (step.targetSide === 'bot') {
          this.ownMemory.set(step.targetIndex, res.card);
        } else {
          this.playerMemory.set(step.targetIndex, res.card);
        }
      }
      return { step, res };
    }

    if (step.type === 'jack_swap') {
      const res = game.useJackSwap('bot', step.playerIndex, step.botIndex);
      if (res.ok) {
        this.observePlayerEvent({
          type: 'jack_swap',
          playerIndex: step.playerIndex,
          botIndex: step.botIndex,
        });
      }
      return { step, res };
    }

    if (step.type === 'skip_power') {
      const res = game.skipPower('bot');
      return { step, res };
    }

    return null;
  }
}
