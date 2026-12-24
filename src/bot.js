export const BOT_CONFIGS = {
  easy: {
    key: 'easy',
    label: 'Łatwy',
    subtitle: 'Spokojny',
    stepDelayMs: 980,
    forgetChance: 0.2,
    burnChance: 0.5,
    tracksPlayerDiscardTakes: false,
    smartJackSteal: false,
    dutchMaxPoints: 4,
    allowUnknownDutch: false,
    unknownCardEstimate: 6.8,
  },
  medium: {
    key: 'medium',
    label: 'Średni',
    subtitle: 'Klasyczny',
    stepDelayMs: 880,
    forgetChance: 0.04,
    burnChance: 0.9,
    tracksPlayerDiscardTakes: false,
    smartJackSteal: false,
    dutchMaxPoints: 6,
    allowUnknownDutch: false,
    unknownCardEstimate: 6.5,
  },
  hard: {
    key: 'hard',
    label: 'Trudny',
    subtitle: 'Taktyk',
    stepDelayMs: 800,
    forgetChance: 0,
    burnChance: 1.0,
    tracksPlayerDiscardTakes: true,
    smartJackSteal: true,
    dutchMaxPoints: 7,
    allowUnknownDutch: true,
    unknownCardEstimate: 6.2,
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

/**
 * Honest memory-driven AI for Dutch.
 * Supports arbitrary initial card counts (4, 5, 6, 8), splicing when cards are burned,
 * and Chaos Mode (using Jack even after player calls DUTCH!).
 */
export class DutchBot {
  constructor(difficulty = 'medium', rng = Math.random) {
    this.rng = rng;
    this.setDifficulty(difficulty);
    this.ownMemory = new Map(); // slotIndex -> Card
    this.playerMemory = new Map(); // slotIndex -> Card
    this.initialPeekedBotIndices = [];
  }

  setDifficulty(difficulty) {
    this.difficulty = BOT_CONFIGS[difficulty] ? difficulty : 'medium';
    this.cfg = BOT_CONFIGS[this.difficulty];
  }

  /**
   * Bot picks 2 random distinct cards from its dealt row to peek at the start of the round.
   */
  initRoundMemory(game) {
    this.ownMemory.clear();
    this.playerMemory.clear();
    this.initialPeekedBotIndices = [];

    const botSlots = game.slots.bot || [];
    const indices = botSlots.map((_, idx) => idx);
    // Shuffle indices to choose 2 distinct cards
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
    } else if (event.type === 'player_burn_fail') {
      if (this.cfg.tracksPlayerDiscardTakes && event.wrongCard) {
        this.playerMemory.set(event.slotIndex, event.wrongCard);
      }
      if (event.penaltySlotIndex !== null && event.penaltySlotIndex !== undefined) {
        this.playerMemory.delete(event.penaltySlotIndex);
      }
    } else if (event.type === 'player_swap_discard') {
      if (this.cfg.tracksPlayerDiscardTakes && event.takenCard) {
        this.playerMemory.set(event.slotIndex, event.takenCard);
      } else {
        this.playerMemory.delete(event.slotIndex);
      }
    } else if (event.type === 'player_swap_deck') {
      this.playerMemory.delete(event.slotIndex);
    } else if (event.type === 'jack_swap') {
      const { playerIndex, botIndex } = event;
      const knownPlayerCard = this.playerMemory.get(playerIndex) || null;
      const knownBotCard = this.ownMemory.get(botIndex) || null;

      if (knownPlayerCard) this.ownMemory.set(botIndex, knownPlayerCard);
      else this.ownMemory.delete(botIndex);

      if (knownBotCard) this.playerMemory.set(playerIndex, knownBotCard);
      else this.playerMemory.delete(playerIndex);
    }
  }

  applyMemoryDecay(game) {
    for (const idx of [...this.ownMemory.keys()]) {
      if (!game.slots.bot[idx]) this.ownMemory.delete(idx);
    }
    for (const idx of [...this.playerMemory.keys()]) {
      if (!game.slots.player[idx]) this.playerMemory.delete(idx);
    }

    if (this.cfg.forgetChance <= 0 || this.ownMemory.size <= 1) return;
    if (this.rng() < this.cfg.forgetChance) {
      const keys = [...this.ownMemory.keys()];
      const dropKey = keys[Math.floor(this.rng() * keys.length)];
      this.ownMemory.delete(dropKey);
    }
  }

  estimateOwnScore(game) {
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
      estimatedTotal: knownSum + unknownCount * this.cfg.unknownCardEstimate,
    };
  }

  estimatePlayerScore(game) {
    const active = game.getActiveIndices('player');
    let knownSum = 0;
    let unknownCount = 0;
    for (const idx of active) {
      const mem = this.playerMemory.get(idx);
      if (mem) knownSum += mem.points;
      else unknownCount += 1;
    }
    return {
      activeCount: active.length,
      knownSum,
      unknownCount,
      estimatedTotal: knownSum + unknownCount * Math.max(3.3, 5.8 - game.turnNumber * 0.13),
    };
  }

  decideNextStep(game) {
    if (game.phase !== 'playing' || game.turn !== 'bot') return null;

    if (game.subphase === 'choose') {
      this.applyMemoryDecay(game);

      // 1) Burn matching card if known!
      const topDiscard = game.getTopDiscard();
      if (topDiscard && this.rng() <= this.cfg.burnChance) {
        const active = game.getActiveIndices('bot');
        for (const idx of active) {
          const known = this.ownMemory.get(idx);
          if (known && known.rank === topDiscard.rank) {
            return { type: 'burn', slotIndex: idx };
          }
        }
      }

      // 2) Consider calling "DUTCH!" (scale threshold modestly with starting cardCount)
      if (game.dutchCaller === null && game.turnNumber >= Math.max(3, game.cardCount - 1)) {
        const own = this.estimateOwnScore(game);
        const opp = this.estimatePlayerScore(game);
        const cardScaleBonus = Math.max(0, game.cardCount - 4) * 1.5;
        const lateBonus = Math.max(0, Math.floor((game.turnNumber - (16 + game.cardCount * 2)) / 5));
        const maxCallPts = this.cfg.dutchMaxPoints + cardScaleBonus + lateBonus;

        const allKnownLow =
          own.unknownCount === 0 &&
          own.knownSum <= maxCallPts &&
          own.knownSum + 0.8 <= opp.estimatedTotal + lateBonus * 0.5;

        const oneUnknownUltraLow =
          this.cfg.allowUnknownDutch &&
          own.unknownCount === 1 &&
          own.knownSum <= 1 + Math.min(2, lateBonus) &&
          own.activeCount <= Math.max(3, game.cardCount - 1) &&
          own.estimatedTotal + 1.2 <= opp.estimatedTotal;

        if (allKnownLow || oneUnknownUltraLow) {
          return { type: 'call_dutch' };
        }
      }

      // 3) Take from discard pile if valuable
      if (topDiscard) {
        const target = this.pickBestSlotToReplace(game, topDiscard.points, { fromDiscard: true });
        if (target !== null) {
          return { type: 'take_discard_swap', slotIndex: target };
        }
      }

      // 4) Otherwise draw from stockpile
      return { type: 'draw_deck' };
    }

    if (game.subphase === 'drawn_deck' && game.drawnCard) {
      const card = game.drawnCard;
      const canUseQueen = card.power === 'peek' && !(game.dutchCaller !== null && game.finalTurnPending);
      const canUseJack = card.power === 'swap' && game.isJackAllowedNow();

      if (canUseQueen || canUseJack) {
        return { type: 'discard_drawn' };
      }

      const target = this.pickBestSlotToReplace(game, card.points, { fromDiscard: false });
      if (target !== null) {
        return { type: 'swap_drawn', slotIndex: target };
      }
      return { type: 'discard_drawn' };
    }

    if (game.subphase === 'power_queen') {
      return this.decideQueenAction(game);
    }

    if (game.subphase === 'power_jack') {
      return this.decideJackAction(game);
    }

    return { type: 'skip_power' };
  }

  pickBestSlotToReplace(game, incomingPoints, { fromDiscard = false } = {}) {
    const active = game.getActiveIndices('bot');
    if (active.length === 0) return null;

    const isFinalChance = game.dutchCaller === 'player';

    let worstKnownIdx = null;
    let worstKnownPts = -1;
    const unknownIndices = [];

    for (const idx of active) {
      const mem = this.ownMemory.get(idx);
      if (mem) {
        if (mem.points > worstKnownPts) {
          worstKnownPts = mem.points;
          worstKnownIdx = idx;
        }
      } else {
        unknownIndices.push(idx);
      }
    }

    if (fromDiscard && incomingPoints > 4) {
      if (incomingPoints === 5 && worstKnownPts >= 11) {
        return worstKnownIdx;
      }
      return null;
    }

    const requiredGain = fromDiscard ? 3 : 1;

    if (worstKnownIdx !== null && worstKnownPts >= 9 && worstKnownPts - incomingPoints >= requiredGain) {
      return worstKnownIdx;
    }

    if (unknownIndices.length > 0) {
      const unknownThreshold = fromDiscard ? 3 : isFinalChance ? 5 : 4;
      if (incomingPoints <= unknownThreshold) {
        return unknownIndices[Math.floor(this.rng() * unknownIndices.length)];
      }
    }

    if (worstKnownIdx !== null && worstKnownPts - incomingPoints >= requiredGain) {
      return worstKnownIdx;
    }

    return null;
  }

  decideQueenAction(game) {
    const ownActive = game.getActiveIndices('bot');
    const ownUnknown = ownActive.filter((idx) => !this.ownMemory.has(idx));
    if (ownUnknown.length > 0) {
      return { type: 'queen_peek', targetSide: 'bot', targetIndex: ownUnknown[0] };
    }

    const playerActive = game.getActiveIndices('player');
    const playerUnknown = playerActive.filter((idx) => !this.playerMemory.has(idx));
    if (playerUnknown.length > 0 && this.difficulty !== 'easy') {
      const idx = playerUnknown[Math.floor(this.rng() * playerUnknown.length)];
      return { type: 'queen_peek', targetSide: 'player', targetIndex: idx };
    }

    if (ownActive.length > 0) {
      return { type: 'queen_peek', targetSide: 'bot', targetIndex: ownActive[0] };
    }
    return { type: 'skip_power' };
  }

  decideJackAction(game) {
    const ownActive = game.getActiveIndices('bot');
    const playerActive = game.getActiveIndices('player');
    if (ownActive.length === 0 || playerActive.length === 0 || !game.isJackAllowedNow()) {
      return { type: 'skip_power' };
    }

    const chaosFinalRaid = game.chaosMode && game.dutchCaller === 'player';

    let giveIdx = null;
    let giveEstPts = -1;
    for (const idx of ownActive) {
      const mem = this.ownMemory.get(idx);
      const pts = mem ? mem.points : this.cfg.unknownCardEstimate;
      if (pts > giveEstPts) {
        giveEstPts = pts;
        giveIdx = idx;
      }
    }

    let takeIdx = null;
    let takeEstPts = Infinity;
    for (const idx of playerActive) {
      const mem = this.cfg.smartJackSteal ? this.playerMemory.get(idx) : null;
      // If player called DUTCH in Chaos Mode, their unknown cards are likely very low (~1.8 pts)!
      const fallbackPts = chaosFinalRaid ? 1.8 : 4.8;
      const pts = mem ? mem.points : fallbackPts;
      if (pts < takeEstPts) {
        takeEstPts = pts;
        takeIdx = idx;
      }
    }

    const minGive = chaosFinalRaid ? 4.5 : 6.1;
    if (giveIdx !== null && takeIdx !== null && giveEstPts >= minGive && giveEstPts - takeEstPts >= 2.0) {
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
