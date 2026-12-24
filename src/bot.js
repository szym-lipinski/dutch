import { createDeck } from './game.js?v=5';

const FULL_REFERENCE_DECK = createDeck();

export const BOT_CONFIGS = {
  easy: {
    key: 'easy',
    label: 'Łatwy',
    subtitle: 'Spokojny',
    stepDelayMs: 980,
    forgetChance: 0.25,
    burnChance: 0.42,
    postMoveBurnChance: 0.22,
    selfBurnCombo: false,
    powerChainSwap: false,
    cardCounting: false,
    defensiveDiscard: false,
    trackPlayerDiscardMaxPts: -1, // doesn't track player pickups
    trackPlayerSwappedSlots: false,
    smartJackSteal: false,
    dutchSafetyMargin: 0.4,
    dutchMaxPointsBase: 4,
    allowOneUnknownDutch: false,
    fallbackUnknownPts: 6.7,
  },
  medium: {
    key: 'medium',
    label: 'Średni',
    subtitle: 'Klasyczny',
    stepDelayMs: 860,
    forgetChance: 0.03,
    burnChance: 0.92,
    postMoveBurnChance: 0.88,
    selfBurnCombo: true,
    powerChainSwap: true,
    cardCounting: true,
    defensiveDiscard: false,
    trackPlayerDiscardMaxPts: 3, // remembers when player grabs a 0–3 card from discard
    trackPlayerSwappedSlots: true,
    smartJackSteal: true,
    dutchSafetyMargin: 1.4,
    dutchMaxPointsBase: 6,
    allowOneUnknownDutch: false,
    fallbackUnknownPts: 6.4,
  },
  hard: {
    key: 'hard',
    label: 'Trudny',
    subtitle: 'Taktyk',
    stepDelayMs: 780,
    forgetChance: 0,
    burnChance: 1.0,
    postMoveBurnChance: 1.0,
    selfBurnCombo: true,
    powerChainSwap: true,
    cardCounting: true,
    defensiveDiscard: true,
    trackPlayerDiscardMaxPts: 13, // tracks every visible card player takes or reveals
    trackPlayerSwappedSlots: true,
    smartJackSteal: true,
    dutchSafetyMargin: 2.1,
    dutchMaxPointsBase: 8,
    allowOneUnknownDutch: true,
    fallbackUnknownPts: 6.2,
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
 * Advanced, 100% honest memory & tactical AI for Dutch.
 * Never reads face-down cards directly — uses only legitimately observed information:
 * - Its initial 2 peeked cards at round start
 * - Cards it draws, swaps, or peeks via Queen (`Q`)
 * - Visible discard pile history (card counting of remaining unseen deck distribution!)
 * - Player behavioral signals (which slots the player actively chose to swap into vs left untouched,
 *   cards the player visibly picked up from the discard pile, failed-burn reveals, and Jack swaps!)
 * - Multi-step combos:
 *   1) Post-move burns (throwing a matching card right after its own swap/discard!)
 *   2) Intentional self-burn combos (discarding a drawn rank `R` when holding a known `R` in hand,
 *      or swapping out one duplicate `R` so it can immediately burn its second `R`!)
 *   3) Power-chain swaps (swapping out a known `Q` or `J` from its own hand during a deck draw to trigger bonus powers!)
 *   4) Defensive discarding (avoiding ranks the player is known to hold, preferring dead ranks!)
 */
export class DutchBot {
  constructor(difficulty = 'medium', rng = Math.random) {
    this.rng = rng;
    this.setDifficulty(difficulty);
    this.ownMemory = new Map(); // slotIndex -> Card
    this.playerMemory = new Map(); // slotIndex -> Card
    this.playerDeckSwappedSlots = new Set(); // player slots replaced with a chosen deck card (likely low!)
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
      // Unknown card from deck, but player CHOSE to keep it -> likely a low card!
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

  /**
   * Card-counting helper: computes exact expected point value of an unseen card
   * and counts how many copies of each rank are already visibly accounted for!
   */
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
    let knownSum = 0;
    let swappedUnknownCount = 0;
    let untouchedUnknownCount = 0;

    for (const idx of active) {
      const mem = this.playerMemory.get(idx);
      if (mem) {
        knownSum += mem.points;
      } else if (this.cfg.trackPlayerSwappedSlots && this.playerDeckSwappedSlots.has(idx)) {
        swappedUnknownCount += 1;
      } else {
        untouchedUnknownCount += 1;
      }
    }

    // Cards a player chose to keep from the deck average ~2.5 pts; untouched cards average the unseen pool (~6.3 pts)
    const swappedEst = Math.min(2.7, pool.expectedUnknownPts * 0.45);
    const untouchedEst = Math.max(4.0, pool.expectedUnknownPts - Math.min(1.6, game.turnNumber * 0.06));

    return {
      activeCount: active.length,
      knownSum,
      unknownCount: swappedUnknownCount + untouchedUnknownCount,
      estimatedTotal:
        knownSum + swappedUnknownCount * swappedEst + untouchedUnknownCount * untouchedEst,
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

  /**
   * Scores how beneficial it is to replace `slotIndex` with a card worth `incomingPoints`.
   * Accounts for:
   * - Direct point savings
   * - Self-burn combo bonus! (If throwing `oldCard` onto discard lets bot IMMEDIATELY burn another known copy of `oldCard.rank`!)
   * - Power-chain bonus! (If `fromDeck === true` and `oldCard` is `Q` or `J`, throwing it activates Queen Peek or Jack Swap!)
   * - Defensive discard safety! (Avoid throwing a rank the player is known to hold; prefer ranks mostly dead in discard!)
   */
  evaluateSlotReplacement(game, slotIndex, incomingCard, { fromDiscard = false, pool }) {
    const isFinalChance = game.dutchCaller === 'player';
    const incomingPts = incomingCard.points;
    const knownOld = this.ownMemory.get(slotIndex) || null;

    let baseOldValue = knownOld ? knownOld.points : pool.expectedUnknownPts;

    // Be cautious replacing an unknown slot with a mediocre card (5+) unless it's final turn desperation
    if (!knownOld) {
      const maxAcceptableUnknownReplace = fromDiscard ? 3 : isFinalChance ? 5 : 4;
      if (incomingPts > maxAcceptableUnknownReplace) {
        return -999;
      }
      // Small information-gain bonus for converting an unknown slot into a known low card!
      baseOldValue += isFinalChance ? 0.4 : 1.15;
    }

    let netGain = baseOldValue - incomingPts;

    if (knownOld) {
      // 1) SELF-BURN COMBO: If bot ALSO holds another known card of `knownOld.rank`,
      // throwing `knownOld` onto the discard pile lets bot burn the duplicate immediately in `post_move`!
      if (this.cfg.selfBurnCombo) {
        const extraCopies = this.countKnownOwnRank(game, knownOld.rank, slotIndex);
        if (extraCopies > 0) {
          // Huge gain: we ALSO eliminate `extraCopies * knownOld.points` AND reduce card count!
          netGain += extraCopies * (knownOld.points + 2.6);
        }
      }

      // 2) POWER-CHAIN BONUS: On a deck draw, throwing out a known Q or J from our own hand triggers its power!
      if (!fromDiscard && this.cfg.powerChainSwap) {
        const canTriggerQueen =
          knownOld.power === 'peek' && !(game.dutchCaller !== null && game.finalTurnPending);
        const canTriggerJack = knownOld.power === 'swap' && game.isJackAllowedNow();

        if (canTriggerQueen) {
          const ownUnknowns = game
            .getActiveIndices('bot')
            .filter((i) => i !== slotIndex && !this.ownMemory.has(i)).length;
          netGain += ownUnknowns > 0 ? 3.4 : 1.6;
        } else if (canTriggerJack) {
          netGain += 3.2;
        }
      }

      // 3) DEFENSIVE DISCARDING (Hard):
      // Don't feed the player a rank we KNOW the player holds (they'll drag-burn it!).
      // Prefer throwing ranks that already have 2–3 copies dead in the discard pile!
      if (this.cfg.defensiveDiscard && !isFinalChance) {
        if (pool.playerKnownRanks.has(knownOld.rank)) {
          netGain -= 4.2;
        } else {
          const deadCopies = pool.seenRankCounts.get(knownOld.rank) || 0;
          netGain += deadCopies * 0.35;
        }
      }
    }

    return netGain;
  }

  pickBestSlotToReplace(game, incomingCard, { fromDiscard = false, pool }) {
    const active = game.getActiveIndices('bot');
    if (active.length === 0) return null;

    // Never pick up a mediocre/high card from discard unless it triggers a huge self-burn combo or replaces an 11–13 card
    const minRequiredGain = fromDiscard ? 2.6 : 0.85;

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
    if (game.turnNumber < Math.max(2, game.cardCount - 2)) return false;

    const own = this.estimateOwnScore(game, pool);
    const opp = this.estimatePlayerScore(game, pool);

    // 0 or 1 points with all cards known is almost unbeatable — call immediately!
    if (own.unknownCount === 0 && own.knownSum <= 1) {
      return true;
    }

    const cardScaleBonus = Math.max(0, game.cardCount - 4) * 1.4;
    const lateBonus = Math.max(0, Math.floor((game.turnNumber - (15 + game.cardCount * 2)) / 5));
    const maxCallPts = this.cfg.dutchMaxPointsBase + cardScaleBonus + lateBonus;

    // Case A: Bot knows ALL of its remaining cards
    if (own.unknownCount === 0) {
      if (
        own.knownSum <= maxCallPts &&
        own.knownSum + this.cfg.dutchSafetyMargin <= opp.estimatedTotal + lateBonus * 0.45
      ) {
        return true;
      }
    }

    // Case B (Hard): Bot has 1 unknown card, super low known sum (0–2 pts), fewer or equal cards than player,
    // and strong expected lead over player
    if (
      this.cfg.allowOneUnknownDutch &&
      own.unknownCount === 1 &&
      own.knownSum <= 2 + Math.min(2, lateBonus) &&
      own.activeCount <= opp.activeCount &&
      own.estimatedTotal + this.cfg.dutchSafetyMargin + 1.1 <= opp.estimatedTotal
    ) {
      return true;
    }

    return false;
  }

  decideNextStep(game) {
    if (game.phase !== 'playing' || game.turn !== 'bot') return null;

    // POST-MOVE COMBO PHASE: Right after bot's swap/discard/power, check if bot knows
    // a matching card in its row to immediately burn onto the card now sitting on top of discard!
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

      // 1) Burn any known card matching the current top discard!
      const topDiscard = game.getTopDiscard();
      if (topDiscard && this.rng() <= this.cfg.burnChance) {
        const matchIdx = this.findKnownMatchingSlot(game, topDiscard.rank);
        if (matchIdx !== null) {
          return { type: 'burn', slotIndex: matchIdx };
        }
      }

      // 2) Check if calling "DUTCH!" is optimal right now
      if (this.shouldCallDutchNow(game, pool)) {
        return { type: 'call_dutch' };
      }

      // 3) Evaluate taking the visible top discard card
      if (topDiscard) {
        const target = this.pickBestSlotToReplace(game, topDiscard, {
          fromDiscard: true,
          pool,
        });
        if (target !== null) {
          return { type: 'take_discard_swap', slotIndex: target };
        }
      }

      // 4) Otherwise draw from stockpile
      return { type: 'draw_deck' };
    }

    if (game.subphase === 'drawn_deck' && game.drawnCard) {
      const card = game.drawnCard;

      // TACTICAL COMBO 1: Self-Burn via Discard!
      // If we drew a card of rank `R` (worth >= 2 pts) and we KNOW we already hold rank `R` in our slots,
      // discarding this drawn `R` lets us IMMEDIATELY burn our own `R` in `post_move` — shrinking our hand by 1 card!
      if (this.cfg.selfBurnCombo && card.points >= 2) {
        const matchingOwnIdx = this.findKnownMatchingSlot(game, card.rank);
        if (matchingOwnIdx !== null) {
          return { type: 'discard_drawn' };
        }
      }

      // TACTICAL COMBO 2: Drawn Q or J -> discard to trigger Queen Peek or Jack Blind Swap!
      const canUseQueen =
        card.power === 'peek' && !(game.dutchCaller !== null && game.finalTurnPending);
      const canUseJack = card.power === 'swap' && game.isJackAllowedNow();
      if (canUseQueen || canUseJack) {
        return { type: 'discard_drawn' };
      }

      // Otherwise evaluate best slot replacement (including duplicate-throw combos & Q/J power-chain swaps!)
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
    // Priority 1: Peek bot's own unknown slots so bot has 100% knowledge for burns & calling DUTCH!
    const ownActive = game.getActiveIndices('bot');
    const ownUnknown = ownActive.filter((idx) => !this.ownMemory.has(idx));
    if (ownUnknown.length > 0) {
      const idx = ownUnknown[Math.floor(this.rng() * ownUnknown.length)];
      return { type: 'queen_peek', targetSide: 'bot', targetIndex: idx };
    }

    // Priority 2: Bot knows ALL its own cards -> scout player's cards for Jack steals & Dutch math!
    // Prefer peeking slots the player actively kept from the deck (most likely 0–3 pts!)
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

    // 1) Pick bot's worst slot to give away (highest known points, or unknown slot if all known cards are great!)
    let giveIdx = null;
    let giveEstPts = -1;
    for (const idx of ownActive) {
      const mem = this.ownMemory.get(idx);
      const pts = mem ? mem.points : pool.expectedUnknownPts;
      if (pts > giveEstPts) {
        giveEstPts = pts;
        giveIdx = idx;
      }
    }

    // 2) Pick player's best (lowest-point) slot to steal!
    // Uses exact memory first (e.g. a 0-pt Red King or Ace the player took or bot peeked with Queen),
    // and avoids slots where bot ALREADY dumped a high card!
    // Next prefers slots the player deliberately kept from a deck draw (~2.4 pts), then untouched slots.
    let takeIdx = null;
    let takeEstPts = Infinity;
    for (const idx of playerActive) {
      const mem = this.cfg.smartJackSteal ? this.playerMemory.get(idx) : null;
      let pts;
      if (mem) {
        pts = mem.points;
      } else if (chaosFinalRaid) {
        pts = this.playerDeckSwappedSlots.has(idx) ? 1.2 : 2.1;
      } else if (this.cfg.trackPlayerSwappedSlots && this.playerDeckSwappedSlots.has(idx)) {
        pts = 2.4;
      } else {
        pts = Math.max(4.4, pool.expectedUnknownPts - 0.8);
      }

      if (pts < takeEstPts) {
        takeEstPts = pts;
        takeIdx = idx;
      }
    }

    const minGiveThreshold = chaosFinalRaid ? 4.0 : takeEstPts <= 1 ? 4.5 : 5.8;
    const minNetAdvantage = chaosFinalRaid ? 1.8 : 2.2;

    if (
      giveIdx !== null &&
      takeIdx !== null &&
      giveEstPts >= minGiveThreshold &&
      giveEstPts - takeEstPts >= minNetAdvantage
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
