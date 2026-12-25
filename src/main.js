import { sound } from './audio.js?v=6';
import { BOT_CONFIGS, DutchBot } from './bot.js?v=6';
import { ALLOWED_CARD_COUNTS, DutchGame } from './game.js?v=6';
import { DutchUI } from './ui.js?v=6';

const POST_MOVE_BURN_WINDOW_MS = 2250;
const FINAL_BURN_WINDOW_MS = 3600;

class DutchApp {
  constructor() {
    this.difficulty = this.loadPref('dutch_diff', 'medium');
    this.matchFormat = this.loadPref('dutch_format', 'single');
    const savedCount = Number(this.loadPref('dutch_count', '4'));
    this.cardCount = ALLOWED_CARD_COUNTS.includes(savedCount) ? savedCount : 4;
    this.chaosMode = this.loadPref('dutch_chaos', 'off') === 'on';

    this.game = new DutchGame({
      difficulty: this.difficulty,
      matchFormat: this.matchFormat,
      cardCount: this.cardCount,
      chaosMode: this.chaosMode,
    });
    this.bot = new DutchBot(this.difficulty);
    this.botTimer = null;
    this.postMoveTimer = null;
    this.finalBurnTimer = null;
    this.endModalTimer = null;
    this.nextStarter = 'player';

    this.ui = new DutchUI({
      onFinishInitialPeek: () => this.handleFinishInitialPeek(),
      onFinishFinalBurn: () => this.finishFinalBurnImmediately(),
      onDrawDeckClick: () => this.handlePlayerDrawDeck(),
      onPickupDiscardClick: () => this.handlePlayerPickupDiscard(),
      onCancelHeldDiscard: () => this.handleCancelHeldDiscard(),
      onDiscardDrawnClick: (fromRect) => this.handlePlayerDiscardDrawn(fromRect),
      onSlotClick: (side, idx) => this.handleSlotClick(side, idx),
      onSwapDrawnWithSlot: (idx, fromRect) => this.handlePlayerSwapDrawn(idx, fromRect),
      onSwapDiscardWithSlot: (idx, fromRect) => this.handlePlayerSwapFromDiscard(idx, fromRect),
      onBurnSlot: (idx, fromRect) => this.handlePlayerBurn(idx, fromRect),
      onBurnDragStart: () => this.pauseTimersDuringBurnDrag(),
      onBurnDragCancel: () => this.resumeTimersAfterBurnDragCancel(),
      onConfirmQueenPeek: () => this.handleConfirmQueenPeek(),
      onSkipPower: () => this.handleSkipPower(),
    });

    this.bindControls();
    this.syncMenuSelections();
    this.ui.updateSoundIcon(sound.enabled);
    this.refreshBestScoreLabel();

    this.game.startNewMatch({
      difficulty: this.difficulty,
      matchFormat: this.matchFormat,
      cardCount: this.cardCount,
      chaosMode: this.chaosMode,
      starter: 'player',
    });
    this.bot.initRoundMemory(this.game);
    this.ui.render(this.game);
    this.ui.showStartModal();
  }

  loadPref(key, fallback) {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  savePref(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      // Ignore storage errors
    }
  }

  bestKey(diff = this.difficulty, count = this.cardCount) {
    return `dutch_best_${diff}_${count}`;
  }

  getBestScore(diff = this.difficulty, count = this.cardCount) {
    try {
      const raw = localStorage.getItem(this.bestKey(diff, count));
      if (raw === null) return null;
      const num = Number(raw);
      return Number.isFinite(num) ? num : null;
    } catch {
      return null;
    }
  }

  recordBestScore(pts, diff = this.difficulty, count = this.cardCount) {
    const prev = this.getBestScore(diff, count);
    if (prev === null || pts < prev) {
      this.savePref(this.bestKey(diff, count), String(pts));
      return pts;
    }
    return prev;
  }

  refreshBestScoreLabel() {
    const diffCfg = BOT_CONFIGS[this.difficulty] || BOT_CONFIGS.medium;
    this.ui.updateBestScoreDisplay(
      this.getBestScore(this.difficulty, this.cardCount),
      diffCfg.label,
      this.cardCount
    );
  }

  syncMenuSelections() {
    document.querySelectorAll('#start-count-grid .diff-btn').forEach((btn) => {
      btn.classList.toggle('selected', Number(btn.dataset.count) === this.cardCount);
    });
    document.querySelectorAll('#start-difficulty-grid .diff-btn').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.diff === this.difficulty);
    });
    document.querySelectorAll('#start-chaos-grid .diff-btn').forEach((btn) => {
      const isChaosBtn = btn.dataset.chaos === 'on';
      btn.classList.toggle('selected', isChaosBtn === this.chaosMode);
    });
    document.querySelectorAll('#start-format-grid .diff-btn').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.format === this.matchFormat);
    });
  }

  bindControls() {
    document.querySelectorAll('#start-count-grid .diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = Number(btn.dataset.count) || 4;
        this.cardCount = ALLOWED_CARD_COUNTS.includes(next) ? next : 4;
        this.savePref('dutch_count', String(this.cardCount));
        this.syncMenuSelections();
        this.refreshBestScoreLabel();
        sound.draw();
      });
    });

    document.querySelectorAll('#start-difficulty-grid .diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.difficulty = btn.dataset.diff || 'medium';
        this.savePref('dutch_diff', this.difficulty);
        this.syncMenuSelections();
        this.refreshBestScoreLabel();
        sound.draw();
      });
    });

    document.querySelectorAll('#start-chaos-grid .diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.chaosMode = btn.dataset.chaos === 'on';
        this.savePref('dutch_chaos', this.chaosMode ? 'on' : 'off');
        this.syncMenuSelections();
        sound.draw();
      });
    });

    document.querySelectorAll('#start-format-grid .diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.matchFormat = btn.dataset.format || 'single';
        this.savePref('dutch_format', this.matchFormat);
        this.syncMenuSelections();
        sound.draw();
      });
    });

    document.getElementById('btn-play')?.addEventListener('click', () => {
      this.startFreshMatch();
    });

    // Topbar
    this.ui.el.btnSound.addEventListener('click', () => {
      const enabled = sound.toggle();
      this.ui.updateSoundIcon(enabled);
      if (enabled) sound.draw();
    });

    this.ui.el.btnRules.addEventListener('click', () => this.ui.showRulesModal());
    document.getElementById('btn-close-rules')?.addEventListener('click', () => {
      this.ui.hideRulesModal();
    });
    document.getElementById('btn-resume-rules')?.addEventListener('click', () => {
      this.ui.hideRulesModal();
    });

    this.ui.el.btnRestart.addEventListener('click', () => {
      this.clearTimers();
      this.ui.clearAnimations();
      this.refreshBestScoreLabel();
      this.ui.showStartModal();
    });

    // Table Corner Buttons
    this.ui.el.btnCallDutch.addEventListener('click', () => this.handlePlayerCallDutch());
    this.ui.el.btnShowSummary.addEventListener('click', () => {
      this.ui.showEndModal(this.game, this.getBestScore());
    });

    // End Modal
    this.ui.el.btnNextRound.addEventListener('click', () => {
      this.ui.hideEndModal();
      if (this.game.matchFormat === 'match50' && !this.game.matchOver) {
        this.startNextRoundInMatch();
      } else {
        this.startFreshMatch();
      }
    });

    document.getElementById('btn-peek-board')?.addEventListener('click', () => {
      this.ui.hideEndModal();
    });

    document.getElementById('btn-back-menu')?.addEventListener('click', () => {
      this.ui.hideEndModal();
      this.refreshBestScoreLabel();
      this.ui.showStartModal();
    });

    window.addEventListener('keydown', (e) => this.handleKeyDown(e));
  }

  clearTimers() {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.postMoveTimer) {
      clearTimeout(this.postMoveTimer);
      this.postMoveTimer = null;
    }
    if (this.finalBurnTimer) {
      clearTimeout(this.finalBurnTimer);
      this.finalBurnTimer = null;
    }
    if (this.endModalTimer) {
      clearTimeout(this.endModalTimer);
      this.endModalTimer = null;
    }
  }

  /**
   * Pauses post-move / final-burn / bot timer the instant the player grabs a card to drag-burn it,
   * so the turn or round NEVER closes while the player is dragging a card to the center!
   */
  pauseTimersDuringBurnDrag() {
    if (this.postMoveTimer) {
      clearTimeout(this.postMoveTimer);
      this.postMoveTimer = null;
    }
    if (this.finalBurnTimer) {
      clearTimeout(this.finalBurnTimer);
      this.finalBurnTimer = null;
    }
    if (this.botTimer && this.game.turn === 'bot' && this.game.subphase === 'choose') {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  resumeTimersAfterBurnDragCancel() {
    if (this.game.phase !== 'playing') return;
    if (this.game.turn === 'player' && this.game.subphase === 'final_burn') {
      this.scheduleFinalBurnEnd(1800);
    } else if (this.game.turn === 'player' && this.game.subphase === 'post_move') {
      this.schedulePostMoveEnd(1200);
    } else if (this.game.turn === 'bot' && !this.botTimer) {
      this.scheduleBotStep(750);
    }
  }

  scheduleFinalBurnEnd(delayMs = FINAL_BURN_WINDOW_MS) {
    if (this.finalBurnTimer) clearTimeout(this.finalBurnTimer);
    this.finalBurnTimer = setTimeout(() => {
      this.finalBurnTimer = null;
      if (this.ui.isDraggingBurnCard()) {
        this.scheduleFinalBurnEnd(650);
        return;
      }
      if (this.game.phase === 'playing' && this.game.subphase === 'final_burn') {
        if (this.tryBotReactiveFinalBurn()) {
          return;
        }
        const res = this.game.finishFinalBurn();
        this.ui.render(this.game);
        if (res.roundEnded) this.onRoundFinished();
      }
    }, delayMs);
  }

  tryBotReactiveFinalBurn() {
    const botSlot = this.bot.findReactiveFinalBurnSlot(this.game);
    if (botSlot === null || botSlot === undefined) return false;

    const slotRect = this.ui.getRect(this.ui.getSlotElement('bot', botSlot));
    const card = this.game.slots.bot[botSlot];
    const { res } = this.bot.executeStep(this.game, { type: 'burn', slotIndex: botSlot });
    if (!res?.ok || !res.matched) return false;

    const dur = 620;
    this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
    this.ui.render(this.game);
    this.ui.animate3DFlight({
      from: slotRect,
      to: this.ui.el.discardPileMount,
      card,
      backColor: 'blue',
      startFace: 'back',
      endFace: 'front',
      durationMs: dur,
      arcY: 28,
      peakScale: 1.24,
      isBot: true,
    });
    sound.burnSuccess();

    if (this.game.phase === 'round_over' || res.roundEnded) {
      setTimeout(() => this.onRoundFinished(), dur);
      return true;
    }
    if (this.game.turn === 'bot') {
      // Bot triggered Q or J power via its final burn!
      const cfg = BOT_CONFIGS[this.game.difficulty] || BOT_CONFIGS.medium;
      this.scheduleBotStep(Math.max(cfg.stepDelayMs, dur + 220));
      return true;
    }
    // Give player another short window in case the bot's newly burned card matches one of theirs!
    this.scheduleFinalBurnEnd(2400);
    return true;
  }

  finishFinalBurnImmediately() {
    if (this.game.phase !== 'playing' || this.game.subphase !== 'final_burn') return;
    if (this.finalBurnTimer) {
      clearTimeout(this.finalBurnTimer);
      this.finalBurnTimer = null;
    }
    if (this.tryBotReactiveFinalBurn()) {
      return;
    }
    const res = this.game.finishFinalBurn();
    this.ui.render(this.game);
    if (res.roundEnded) this.onRoundFinished();
  }

  schedulePostMoveEnd(delayMs = POST_MOVE_BURN_WINDOW_MS) {
    if (this.postMoveTimer) clearTimeout(this.postMoveTimer);
    this.postMoveTimer = setTimeout(() => {
      this.postMoveTimer = null;
      if (this.ui.isDraggingBurnCard()) {
        // Player is actively dragging a card to burn -> wait!
        this.schedulePostMoveEnd(600);
        return;
      }
      if (this.game.phase === 'playing' && this.game.turn === 'player' && this.game.subphase === 'post_move') {
        const res = this.game.endPostMove();
        this.ui.render(this.game);
        this.afterStateTransition(res, 0);
      }
    }, delayMs);
  }

  finishPostMoveImmediately() {
    if (this.game.phase !== 'playing' || this.game.subphase !== 'post_move') return;
    if (this.postMoveTimer) {
      clearTimeout(this.postMoveTimer);
      this.postMoveTimer = null;
    }
    const res = this.game.endPostMove();
    this.ui.render(this.game);
    this.afterStateTransition(res, 0);
  }

  startFreshMatch() {
    this.clearTimers();
    this.ui.clearAnimations();
    this.ui.hideStartModal();
    this.ui.hideEndModal();

    this.bot.setDifficulty(this.difficulty);
    this.nextStarter = 'player';
    this.game.startNewMatch({
      difficulty: this.difficulty,
      matchFormat: this.matchFormat,
      cardCount: this.cardCount,
      chaosMode: this.chaosMode,
      starter: this.nextStarter,
    });
    this.bot.initRoundMemory(this.game);
    sound.deal();
    this.ui.render(this.game);
    this.ui.animateInitialDeal(this.game);
  }

  startNextRoundInMatch() {
    this.clearTimers();
    this.ui.clearAnimations();
    this.nextStarter = this.nextStarter === 'player' ? 'bot' : 'player';
    this.game.startRound({ starter: this.nextStarter });
    this.bot.initRoundMemory(this.game);
    sound.deal();
    this.ui.render(this.game);
    this.ui.animateInitialDeal(this.game);
  }

  /* =====================================================
     Player Actions
     ===================================================== */
  handleFinishInitialPeek() {
    if (!this.game.canFinishInitialPeek()) return;
    const res = this.game.finishInitialPeek();
    if (!res.ok) return;
    sound.hideCards();
    this.ui.render(this.game);
    this.afterStateTransition();
  }

  handlePlayerDrawDeck() {
    if (this.game.phase !== 'playing' || this.game.turn !== 'player') return;
    const deckRect = this.ui.getRect(this.ui.el.drawPileBtn);
    const res = this.game.drawFromDeck('player');
    if (!res.ok) return;

    if (res.reshuffled) {
      this.ui.showToast('Przetasowano talię');
    }
    sound.draw();

    if (res.deckExhausted) {
      this.ui.render(this.game);
      this.onRoundFinished();
      return;
    }

    const dur = 500;
    this.ui.markArriving('held', dur - 25, () => this.ui.render(this.game));
    this.ui.render(this.game);
    this.ui.animate3DFlight({
      from: deckRect,
      to: this.ui.el.heldCardMount,
      card: res.card,
      backColor: 'green',
      startFace: 'back',
      endFace: 'front',
      durationMs: dur,
      arcY: -36,
      peakScale: 1.15,
    });
  }

  handlePlayerPickupDiscard() {
    if (this.game.phase !== 'playing' || this.game.turn !== 'player') return;
    const discRect = this.ui.getRect(this.ui.el.discardPileMount);
    const res = this.game.pickupFromDiscard('player');
    if (!res.ok) return;

    sound.draw();
    if (res.active && res.card) {
      const dur = 440;
      this.ui.markArriving('held', dur - 25, () => this.ui.render(this.game));
      this.ui.render(this.game);
      this.ui.animate3DFlight({
        from: discRect,
        to: this.ui.el.heldCardMount,
        card: res.card,
        backColor: 'red',
        startFace: 'front',
        endFace: 'front',
        durationMs: dur,
        arcY: -28,
        peakScale: 1.12,
      });
    } else {
      this.ui.render(this.game);
    }
  }

  handleCancelHeldDiscard() {
    if (
      this.game.phase !== 'playing' ||
      this.game.turn !== 'player' ||
      this.game.subphase !== 'take_discard'
    ) {
      return;
    }
    const card = this.game.heldDiscardCard;
    const heldRect = this.ui.getRect(this.ui.el.heldCardMount);
    const res = this.game.cancelTakeDiscard('player');
    if (!res.ok) return;

    sound.hideCards();
    const dur = 380;
    this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
    this.ui.render(this.game);
    if (card && heldRect) {
      this.ui.animate3DFlight({
        from: heldRect,
        to: this.ui.el.discardPileMount,
        card,
        startFace: 'front',
        endFace: 'front',
        durationMs: dur,
        arcY: -20,
        peakScale: 1.08,
      });
    }
  }

  handlePlayerDiscardDrawn(fromRect = null) {
    if (
      this.game.phase !== 'playing' ||
      this.game.turn !== 'player' ||
      this.game.subphase !== 'drawn_deck'
    ) {
      return;
    }
    const card = this.game.drawnCard;
    const originRect = fromRect || this.ui.getRect(this.ui.el.heldCardMount);
    const res = this.game.discardDrawn('player');
    if (!res.ok) return;

    const dur = 450;
    this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
    this.ui.render(this.game);
    this.ui.animate3DFlight({
      from: originRect,
      to: this.ui.el.discardPileMount,
      card,
      startFace: 'front',
      endFace: 'front',
      durationMs: dur,
      arcY: -28,
      peakScale: 1.12,
    });

    if (res.powerTriggered) {
      sound.powerTrigger();
    } else {
      if (res.jackBlockedByDutch) {
        this.ui.showToast('DUTCH chroni karty przed Waletem');
      }
      sound.discard();
    }

    this.afterStateTransition(res, dur);
  }

  handlePlayerSwapDrawn(slotIndex, fromRect = null) {
    if (
      this.game.phase !== 'playing' ||
      this.game.turn !== 'player' ||
      this.game.subphase !== 'drawn_deck'
    ) {
      return;
    }
    const slotEl = this.ui.getSlotElement('player', slotIndex);
    const slotRect = this.ui.getRect(slotEl);
    const heldOrigin = fromRect || this.ui.getRect(this.ui.el.heldCardMount);
    const placedCard = this.game.drawnCard;
    const oldCard = this.game.slots.player[slotIndex];
    if (!oldCard || !placedCard) return;

    const res = this.game.swapDrawnWithSlot('player', slotIndex);
    if (!res.ok) return;

    this.bot.observePlayerEvent({ type: 'player_swap_deck', slotIndex });

    const dur = 540;
    this.ui.markArriving(`player:${slotIndex}`, dur - 25, () => {
      this.ui.flashSlot('player', slotIndex, 'flash-gold');
      this.ui.render(this.game);
    });
    this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
    this.ui.render(this.game);

    this.ui.animate3DFlight({
      from: heldOrigin,
      to: slotRect,
      card: placedCard,
      backColor: 'red',
      startFace: 'front',
      endFace: 'back',
      durationMs: dur,
      arcY: -26,
      peakScale: 1.12,
    });
    this.ui.animate3DFlight({
      from: slotRect,
      to: this.ui.el.discardPileMount,
      card: oldCard,
      backColor: 'red',
      startFace: 'back',
      endFace: 'front',
      durationMs: dur,
      arcY: -44,
      peakScale: 1.2,
    });

    if (res.powerTriggered) {
      sound.powerTrigger();
    } else {
      if (res.jackBlockedByDutch) {
        this.ui.showToast('DUTCH chroni karty przed Waletem');
      }
      sound.swapPlayer();
    }

    this.afterStateTransition(res, dur);
  }

  handlePlayerSwapFromDiscard(slotIndex, fromRect = null) {
    if (this.game.phase !== 'playing' || this.game.turn !== 'player') return;
    const slotEl = this.ui.getSlotElement('player', slotIndex);
    const slotRect = this.ui.getRect(slotEl);
    const originRect =
      fromRect ||
      (this.game.subphase === 'take_discard'
        ? this.ui.getRect(this.ui.el.heldCardMount)
        : this.ui.getRect(this.ui.el.discardPileMount));
    const taken =
      this.game.subphase === 'take_discard'
        ? this.game.heldDiscardCard
        : this.game.getTopDiscard();
    const oldCard = this.game.slots.player[slotIndex];
    if (!oldCard || !taken) return;

    const res = this.game.swapDiscardWithSlot('player', slotIndex);
    if (!res.ok) return;

    this.bot.observePlayerEvent({
      type: 'player_swap_discard',
      slotIndex,
      takenCard: res.takenCard,
    });

    const dur = 540;
    this.ui.markArriving(`player:${slotIndex}`, dur - 25, () => {
      this.ui.flashSlot('player', slotIndex, 'flash-gold');
      this.ui.render(this.game);
    });
    this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
    this.ui.render(this.game);

    this.ui.animate3DFlight({
      from: originRect,
      to: slotRect,
      card: taken,
      backColor: 'red',
      startFace: 'front',
      endFace: 'back',
      durationMs: dur,
      arcY: -26,
      peakScale: 1.14,
    });

    this.ui.animate3DFlight({
      from: slotRect,
      to: this.ui.el.discardPileMount,
      card: oldCard,
      backColor: 'red',
      startFace: 'back',
      endFace: 'front',
      durationMs: dur,
      arcY: -44,
      peakScale: 1.2,
    });

    if (res.powerTriggered) {
      sound.powerTrigger();
    } else {
      if (res.jackBlockedByDutch) {
        this.ui.showToast('DUTCH chroni karty przed Waletem');
      }
      sound.swapPlayer();
    }
    this.afterStateTransition(res, dur);
  }

  handlePlayerBurn(slotIndex, fromRect = null) {
    const slotEl = this.ui.getSlotElement('player', slotIndex);
    const originRect = fromRect || this.ui.getRect(slotEl);
    const deckRect = this.ui.getRect(this.ui.el.drawPileBtn);
    const res = this.game.burnCard('player', slotIndex);
    if (!res.ok) {
      this.resumeTimersAfterBurnDragCancel();
      return;
    }

    if (res.matched) {
      this.bot.observePlayerEvent({ type: 'player_burn_success', slotIndex });
      const dur = 480;
      this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
      this.ui.render(this.game);
      this.ui.animate3DFlight({
        from: originRect,
        to: this.ui.el.discardPileMount,
        card: res.burnedCard,
        backColor: 'red',
        startFace: 'back',
        endFace: 'front',
        durationMs: dur,
        arcY: -36,
        peakScale: 1.2,
      });
      sound.burnSuccess();

      if (res.roundEnded) {
        this.clearTimers();
        setTimeout(() => this.onRoundFinished(), dur);
        return;
      }

      // If burning a Q or J activated its special power, pause timers so player can use the power!
      if (res.powerTriggered) {
        this.clearTimers();
        sound.powerTrigger();
        return;
      }
      if (res.jackBlockedByDutch) {
        this.ui.showToast('DUTCH chroni karty przed Waletem');
      }

      // Reset window if burning right after own move or during final-burn window!
      if (this.game.turn === 'player' && this.game.subphase === 'final_burn') {
        this.scheduleFinalBurnEnd(2800);
      } else if (this.game.turn === 'player' && this.game.subphase === 'post_move') {
        this.schedulePostMoveEnd(POST_MOVE_BURN_WINDOW_MS);
      } else if (this.game.turn === 'bot' && !this.botTimer) {
        this.scheduleBotStep(900);
      }
    } else {
      this.bot.observePlayerEvent({
        type: 'player_burn_fail',
        slotIndex,
        wrongCard: res.wrongCard,
        penaltySlotIndex: res.penaltySlotIndex,
      });
      sound.penalty();

      const penDur = 560;
      if (res.penaltySlotIndex !== null) {
        this.ui.markArriving(`player:${res.penaltySlotIndex}`, penDur - 25, () => {
          this.ui.flashSlot('player', res.penaltySlotIndex, 'flash-penalty', 820);
          this.ui.render(this.game);
        });
      }

      this.ui.showToast('Pomyłka — +1 karta karna', 1900);
      this.ui.showTemporaryWrongReveal('player', slotIndex, res.wrongCard, 1300, () => {
        this.ui.render(this.game);
      });
      this.ui.render(this.game);

      if (res.penaltySlotIndex !== null) {
        const penEl = this.ui.getSlotElement('player', res.penaltySlotIndex);
        if (penEl) {
          this.ui.animate3DFlight({
            from: deckRect,
            to: penEl,
            backColor: 'red',
            startFace: 'back',
            endFace: 'back',
            durationMs: penDur,
            arcY: -30,
            peakScale: 1.15,
          });
        }
      }

      if (this.game.turn === 'player' && this.game.subphase === 'final_burn') {
        this.scheduleFinalBurnEnd(2500);
      } else if (this.game.turn === 'player' && this.game.subphase === 'post_move') {
        this.schedulePostMoveEnd(1800);
      } else if (this.game.turn === 'bot' && !this.botTimer) {
        this.scheduleBotStep(1300);
      }
    }
  }

  handlePlayerCallDutch() {
    if (this.game.phase !== 'playing' || this.game.turn !== 'player') return;
    const res = this.game.callDutch('player');
    if (!res.ok) return;

    sound.dutchSlam();
    this.ui.triggerDutchSlam('player', this.game.chaosMode);
    this.ui.render(this.game);
    this.scheduleBotStep(1450);
  }

  handleSlotClick(side, idx) {
    if (this.game.phase === 'peek') {
      if (side !== 'player') return;
      const res = this.game.selectInitialPeekCard(idx);
      if (res.ok) {
        sound.peek();
        this.ui.render(this.game);
      }
      return;
    }

    if (this.game.phase !== 'playing' || this.game.turn !== 'player') return;
    const sub = this.game.subphase;

    if (side === 'player' && sub === 'drawn_deck') {
      this.handlePlayerSwapDrawn(idx);
      return;
    }

    if (side === 'player' && sub === 'take_discard') {
      this.handlePlayerSwapFromDiscard(idx);
      return;
    }

    // Dedicated Queen Peek Animation (`Q`): lifts card from slot to magnified center view!
    if (sub === 'power_queen') {
      const res = this.game.useQueenPeek('player', side, idx, { autoAdvance: false });
      if (res.ok) {
        sound.peek();
        this.ui.render(this.game);
        this.ui.animatePlayerQueenOpen(side, idx, res.card);
      }
      return;
    }

    // Dedicated Jack Orbit Swap Animation (`J`): wide curved 3D swap!
    if (sub === 'power_jack') {
      const prevSel = { ...this.game.jackSelection };
      const pIdxPreview = side === 'player' ? idx : prevSel.playerIndex;
      const bIdxPreview = side === 'bot' ? idx : prevSel.botIndex;
      const pElBefore =
        pIdxPreview !== null ? this.ui.getSlotElement('player', pIdxPreview) : null;
      const bElBefore = bIdxPreview !== null ? this.ui.getSlotElement('bot', bIdxPreview) : null;
      const pRect = this.ui.getRect(pElBefore);
      const bRect = this.ui.getRect(bElBefore);

      const res = this.game.selectJackSlot(side, idx);
      if (!res.ok) return;

      if (res.completedSwap) {
        const pIdx = res.playerIndex;
        const bIdx = res.botIndex;
        const dur = 1280;

        this.ui.markArriving(`player:${pIdx}`, dur - 25, () => {
          this.ui.flashSlot('player', pIdx, 'flash-gold', 780);
          this.ui.render(this.game);
        });
        this.ui.markArriving(`bot:${bIdx}`, dur - 25, () => {
          this.ui.flashSlot('bot', bIdx, 'flash-blue', 780);
          this.ui.render(this.game);
        });
        this.ui.render(this.game);

        this.ui.animateJackSwap(pRect, bRect, { isBot: false });

        this.bot.observePlayerEvent({
          type: 'jack_swap',
          playerIndex: pIdx,
          botIndex: bIdx,
        });
        sound.blindSwap();
        this.afterStateTransition(res, dur);
      } else {
        sound.draw();
        this.ui.render(this.game);
      }
    }
  }

  handleConfirmQueenPeek() {
    if (this.game.subphase !== 'power_queen_view') return;
    const res = this.game.confirmQueenPeek('player');
    if (!res.ok) return;
    sound.hideCards();

    const dur = this.ui.animatePlayerQueenClose(res.viewed, () => {
      this.ui.flashSlot(res.viewed.side, res.viewed.index, 'flash-gold', 560);
      this.ui.render(this.game);
    });
    this.ui.render(this.game);
    this.afterStateTransition(res, dur);
  }

  handleSkipPower() {
    const res = this.game.skipPower('player');
    if (!res.ok) return;
    sound.hideCards();
    this.ui.render(this.game);
    this.afterStateTransition(res);
  }

  /* =====================================================
     Turn Transitions, Post-Move Burn Window & Bot Execution
     ===================================================== */
  afterStateTransition(res = {}, extraAnimWaitMs = 0) {
    if (this.game.phase === 'round_over' || res.roundEnded) {
      setTimeout(() => this.onRoundFinished(), Math.max(0, extraAnimWaitMs));
      return;
    }

    if (
      this.game.phase === 'playing' &&
      (this.game.subphase === 'final_burn' || res.finalBurnWindow)
    ) {
      this.scheduleFinalBurnEnd(FINAL_BURN_WINDOW_MS + Math.round(extraAnimWaitMs * 0.75));
      return;
    }

    if (
      this.game.phase === 'playing' &&
      this.game.turn === 'player' &&
      (this.game.subphase === 'post_move' || res.postMoveWindow)
    ) {
      this.schedulePostMoveEnd(POST_MOVE_BURN_WINDOW_MS + Math.round(extraAnimWaitMs * 0.65));
      return;
    }

    if (this.game.phase === 'playing' && this.game.turn === 'bot') {
      const cfg = BOT_CONFIGS[this.game.difficulty] || BOT_CONFIGS.medium;
      this.scheduleBotStep(cfg.stepDelayMs + Math.round(extraAnimWaitMs * 0.6));
    }
  }

  scheduleBotStep(delayMs = 880) {
    if (this.botTimer) clearTimeout(this.botTimer);
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.ui.isDraggingBurnCard()) {
        this.scheduleBotStep(600);
        return;
      }
      this.runBotStep();
    }, delayMs);
  }

  runBotStep() {
    if (this.game.phase !== 'playing' || this.game.turn !== 'bot') return;

    const step = this.bot.decideNextStep(this.game);
    if (!step) return;

    const cfg = BOT_CONFIGS[this.game.difficulty] || BOT_CONFIGS.medium;

    if (step.type === 'burn') {
      const slotRect = this.ui.getRect(this.ui.getSlotElement('bot', step.slotIndex));
      const card = this.game.slots.bot[step.slotIndex];
      const { res } = this.bot.executeStep(this.game, step);
      const dur = 640;

      if (res.ok && res.matched) {
        this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
        this.ui.render(this.game);
        this.ui.animate3DFlight({
          from: slotRect,
          to: this.ui.el.discardPileMount,
          card,
          backColor: 'blue',
          startFace: 'back',
          endFace: 'front',
          durationMs: dur,
          arcY: 28,
          peakScale: 1.24,
          isBot: true,
        });
        sound.burnSuccess();
      } else {
        this.ui.render(this.game);
      }

      if (this.game.phase === 'round_over') {
        setTimeout(() => this.onRoundFinished(), dur);
      } else {
        this.scheduleBotStep(cfg.stepDelayMs + 280);
      }
      return;
    }

    if (step.type === 'call_dutch') {
      this.bot.executeStep(this.game, step);
      sound.dutchSlam();
      this.ui.triggerDutchSlam('bot', this.game.chaosMode);
      this.ui.render(this.game);
      return;
    }

    if (step.type === 'take_discard_swap') {
      const taken = this.game.getTopDiscard();
      const oldCard = this.game.slots.bot[step.slotIndex];
      const discRect = this.ui.getRect(this.ui.el.discardPileMount);
      const slotRect = this.ui.getRect(this.ui.getSlotElement('bot', step.slotIndex));
      const { res } = this.bot.executeStep(this.game, step);
      const dur = 680;

      this.ui.markArriving(`bot:${step.slotIndex}`, dur - 25, () => {
        this.ui.flashSlot('bot', step.slotIndex, 'flash-blue', 760);
        this.ui.render(this.game);
      });
      this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
      this.ui.render(this.game);

      this.ui.animate3DFlight({
        from: discRect,
        to: slotRect,
        card: taken,
        backColor: 'blue',
        startFace: 'front',
        endFace: 'back',
        durationMs: dur,
        arcY: -34,
        peakScale: 1.22,
        isBot: true,
      });
      this.ui.animate3DFlight({
        from: slotRect,
        to: this.ui.el.discardPileMount,
        card: oldCard,
        backColor: 'blue',
        startFace: 'back',
        endFace: 'front',
        durationMs: dur,
        arcY: 28,
        peakScale: 1.22,
        isBot: true,
      });

      sound.botMove();
      this.afterBotAction(res, cfg, dur);
      return;
    }

    if (step.type === 'draw_deck') {
      const deckRect = this.ui.getRect(this.ui.el.drawPileBtn);
      const { res } = this.bot.executeStep(this.game, step);
      sound.botMove();

      if (res.deckExhausted) {
        this.ui.render(this.game);
        this.onRoundFinished();
        return;
      }

      const dur = 520;
      this.ui.markArriving('held', dur - 25, () => this.ui.render(this.game));
      this.ui.render(this.game);
      this.ui.animate3DFlight({
        from: deckRect,
        to: this.ui.el.heldCardMount,
        backColor: 'blue',
        startFace: 'back',
        endFace: 'back',
        durationMs: dur,
        arcY: -30,
        peakScale: 1.16,
        isBot: true,
      });
      this.scheduleBotStep(cfg.stepDelayMs + 240);
      return;
    }

    if (step.type === 'swap_drawn') {
      const heldRect = this.ui.getRect(this.ui.el.heldCardMount);
      const slotRect = this.ui.getRect(this.ui.getSlotElement('bot', step.slotIndex));
      const oldCard = this.game.slots.bot[step.slotIndex];
      const { res } = this.bot.executeStep(this.game, step);
      const dur = 680;

      this.ui.markArriving(`bot:${step.slotIndex}`, dur - 25, () => {
        this.ui.flashSlot('bot', step.slotIndex, 'flash-blue', 760);
        this.ui.render(this.game);
      });
      this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
      this.ui.render(this.game);

      this.ui.animate3DFlight({
        from: heldRect,
        to: slotRect,
        backColor: 'blue',
        startFace: 'back',
        endFace: 'back',
        durationMs: dur,
        arcY: -28,
        peakScale: 1.18,
        isBot: true,
      });
      this.ui.animate3DFlight({
        from: slotRect,
        to: this.ui.el.discardPileMount,
        card: oldCard,
        backColor: 'blue',
        startFace: 'back',
        endFace: 'front',
        durationMs: dur,
        arcY: 26,
        peakScale: 1.22,
        isBot: true,
      });

      sound.botMove();
      this.afterBotAction(res, cfg, dur);
      return;
    }

    if (step.type === 'discard_drawn') {
      const card = this.game.drawnCard;
      const heldRect = this.ui.getRect(this.ui.el.heldCardMount);
      const { res } = this.bot.executeStep(this.game, step);
      const dur = 580;

      this.ui.markArriving('discard', dur - 25, () => this.ui.render(this.game));
      this.ui.render(this.game);
      this.ui.animate3DFlight({
        from: heldRect,
        to: this.ui.el.discardPileMount,
        card,
        backColor: 'blue',
        startFace: 'back',
        endFace: 'front',
        durationMs: dur,
        arcY: -34,
        peakScale: 1.2,
        isBot: true,
      });

      sound.discard();
      this.afterBotAction(res, cfg, dur);
      return;
    }

    // Dedicated Bot Queen Peek Animation (`Q`): lifts & tilts card toward bot with eye beacon!
    if (step.type === 'queen_peek') {
      const { res } = this.bot.executeStep(this.game, step);
      sound.peek();
      const dur = this.ui.animateBotQueenPeek(step.targetSide, step.targetIndex, () => {
        this.ui.render(this.game);
      });
      this.ui.render(this.game);
      this.afterBotAction(res, cfg, dur);
      return;
    }

    // Dedicated Bot Jack Swap Animation (`J`): wide curved 3D orbit swap!
    if (step.type === 'jack_swap') {
      const pRect = this.ui.getRect(this.ui.getSlotElement('player', step.playerIndex));
      const bRect = this.ui.getRect(this.ui.getSlotElement('bot', step.botIndex));
      const { res } = this.bot.executeStep(this.game, step);
      const dur = 1280;

      this.ui.markArriving(`player:${step.playerIndex}`, dur - 25, () => {
        this.ui.flashSlot('player', step.playerIndex, 'flash-gold', 850);
        this.ui.render(this.game);
      });
      this.ui.markArriving(`bot:${step.botIndex}`, dur - 25, () => {
        this.ui.flashSlot('bot', step.botIndex, 'flash-blue', 850);
        this.ui.render(this.game);
      });
      this.ui.render(this.game);

      this.ui.animateJackSwap(pRect, bRect, { isBot: true });
      sound.blindSwap();
      this.afterBotAction(res, cfg, dur);
      return;
    }

    if (step.type === 'end_post_move') {
      const { res } = this.bot.executeStep(this.game, step);
      this.ui.render(this.game);
      this.afterStateTransition(res, 0);
      return;
    }

    if (step.type === 'skip_power') {
      const { res } = this.bot.executeStep(this.game, step);
      this.ui.render(this.game);
      this.afterBotAction(res, cfg, 200);
    }
  }

  afterBotAction(res, cfg, animMs = 0) {
    if (this.game.phase === 'round_over' || res?.roundEnded) {
      setTimeout(() => this.onRoundFinished(), Math.max(250, animMs));
      return;
    }
    if (this.game.turn === 'bot') {
      // If bot is in `post_move` and has NO follow-up burn combo, pass turn immediately once animation lands!
      if (this.game.subphase === 'final_burn') {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.finishFinalBurnImmediately();
      }
      return;
    }

    if (this.game.subphase === 'post_move') {
        const peekNext = this.bot.decideNextStep(this.game);
        if (peekNext?.type === 'end_post_move') {
          this.scheduleBotStep(Math.max(80, animMs + 40));
          return;
        }
        // Bot HAS a post-move burn combo! Give a crisp beat after landing so player sees the combo!
        this.scheduleBotStep(Math.max(640, animMs + 220));
        return;
      }
      this.scheduleBotStep(Math.max(cfg.stepDelayMs, animMs + 220));
    }
  }

  onRoundFinished() {
    this.clearTimers();
    const res = this.game.lastRoundResult;
    if (!res) return;

    let bestPts = this.getBestScore();
    if (res.roundWinner === 'player') {
      bestPts = this.recordBestScore(res.playerRaw);
      sound.win();
    } else if (res.roundWinner === 'bot') {
      sound.lose();
    } else {
      sound.peek();
    }

    this.ui.render(this.game);

    this.endModalTimer = setTimeout(() => {
      this.endModalTimer = null;
      if (this.game.phase === 'round_over') {
        this.ui.showEndModal(this.game, bestPts);
      }
    }, 1550);
  }

  /* =====================================================
     Keyboard Shortcuts (quiet, optional for desktop)
     ===================================================== */
  handleKeyDown(e) {
    if (!this.ui.el.rulesOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        this.ui.hideRulesModal();
      }
      return;
    }

    if (!this.ui.el.startOverlay.classList.contains('hidden')) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.startFreshMatch();
      }
      return;
    }

    if (!this.ui.el.endOverlay.classList.contains('hidden')) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.ui.el.btnNextRound.click();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.ui.hideEndModal();
      }
      return;
    }

    if (this.game.phase === 'peek') {
      if ((e.key === ' ' || e.key === 'Enter') && this.game.canFinishInitialPeek()) {
        e.preventDefault();
        this.handleFinishInitialPeek();
      } else if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (idx < this.game.slots.player.length) {
          e.preventDefault();
          this.handleSlotClick('player', idx);
        }
      }
      return;
    }

    if (this.game.phase === 'round_over') {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.ui.showEndModal(this.game, this.getBestScore());
      }
      return;
    }

    if (this.game.phase !== 'playing' || this.game.turn !== 'player') return;

    if (this.game.subphase === 'final_burn') {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.finishFinalBurnImmediately();
      }
      return;
    }

    if (this.game.subphase === 'post_move') {
      if (e.key === ' ') {
        e.preventDefault();
        this.finishPostMoveImmediately();
      }
      return;
    }

    const key = e.key.toLowerCase();

    if (key >= '1' && key <= '9') {
      const idx = Number(key) - 1;
      if (idx < this.game.slots.player.length && this.game.slots.player[idx]) {
        e.preventDefault();
        this.handleSlotClick('player', idx);
      }
      return;
    }

    if (key === 'd') {
      e.preventDefault();
      this.handlePlayerDrawDeck();
      return;
    }

    if (key === 'c') {
      e.preventDefault();
      this.handlePlayerCallDutch();
      return;
    }

    if (e.key === ' ') {
      e.preventDefault();
      if (this.game.subphase === 'drawn_deck') {
        this.handlePlayerDiscardDrawn();
      } else if (this.game.subphase === 'power_queen_view') {
        this.handleConfirmQueenPeek();
      } else if (this.game.subphase === 'choose') {
        this.handlePlayerDrawDeck();
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.game.subphase === 'power_queen_view') {
        this.handleConfirmQueenPeek();
      } else if (this.game.subphase === 'take_discard') {
        this.handleCancelHeldDiscard();
      } else if (
        this.game.subphase === 'power_queen' ||
        this.game.subphase === 'power_jack'
      ) {
        this.handleSkipPower();
      }
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.dutchApp = new DutchApp();
});
