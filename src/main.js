import { sound } from './audio.js?v=8';
import { BOT_CONFIGS, DutchBot } from './bot.js?v=8';
import { ChatUI } from './chat.js?v=8';
import { ALLOWED_CARD_COUNTS, DutchGame } from './game.js?v=8';
import {
  cardFromId,
  DutchOnlineController,
  saveFirebaseConfigOverride,
  toArr,
} from './online.js?v=8';
import { DutchUI } from './ui.js?v=8';

const POST_MOVE_BURN_WINDOW_MS = 2300;
const FINAL_BURN_WINDOW_MS = 3800;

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
    this.hostFinalBurnSafetyTimer = null;
    this.endModalTimer = null;
    this.nextStarter = 'player';

    // Online ephemeral UI state
    this.lastOnlineSeq = null;
    this.prevOnlinePhase = null;
    this.onlineJackFirstPick = null;
    this.activeOnlineQueenView = null;
    this.pendingMyOriginRect = null;

    this.ui = new DutchUI({
      onFinishInitialPeek: () => this.handleFinishInitialPeek(),
      onFinishFinalBurn: () => this.finishFinalBurnImmediately(),
      onDrawDeckClick: () => this.handlePlayerDrawDeck(),
      onPickupDiscardClick: () => this.handlePlayerPickupDiscard(),
      onCancelHeldDiscard: () => this.handleCancelHeldDiscard(),
      onDiscardDrawnClick: (fromRect) => this.handlePlayerDiscardDrawn(fromRect),
      onSlotClick: (sideOrSeat, idx) => this.handleSlotClick(sideOrSeat, idx),
      onSwapDrawnWithSlot: (idx, fromRect) => this.handlePlayerSwapDrawn(idx, fromRect),
      onSwapDiscardWithSlot: (idx, fromRect) => this.handlePlayerSwapFromDiscard(idx, fromRect),
      onBurnSlot: (idx, fromRect) => this.handlePlayerBurn(idx, fromRect),
      onBurnDragStart: () => this.pauseTimersDuringBurnDrag(),
      onBurnDragCancel: () => this.resumeTimersAfterBurnDragCancel(),
      onConfirmQueenPeek: () => this.handleConfirmQueenPeek(),
      onSkipPower: () => this.handleSkipPower(),
    });

    this.chat = new ChatUI({
      onSend: (text) => this.online.sendChat(text),
      onIncoming: () => sound.peek(),
    });

    this.online = new DutchOnlineController({
      onEntryModalChange: (payload) => this.ui.setOnlineEntryModal(payload),
      onRoomUpdate: (meta) => this.handleOnlineRoomUpdate(meta),
      onStateSnapshot: (state) => this.handleOnlineStateSnapshot(state),
      onToast: (msg) => this.ui.showToast(msg, 2400),
      onLeaveToMenu: () => this.handleOnlineLeftToMenu(),
      onChatMessage: (msg) => this.chat.addMessage(msg),
      onChatReset: () => this.chat.reset(),
    });

    this.bindControls();
    this.syncNicknameInputs(this.online.nick);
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
    this.ui.showStartModal('mode');

    this.checkUrlRoomInvite();
  }

  checkUrlRoomInvite() {
    try {
      const params = new URLSearchParams(window.location.search);
      const roomCode = (params.get('room') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (roomCode.length >= 3 && roomCode.length <= 8) {
        if (this.ui.el.lobbyCodeInput) {
          this.ui.el.lobbyCodeInput.value = roomCode;
        }
        this.online.openEntryModal(
          `Zaproszenie do pokoju ${roomCode} — wpisz swój nick i kliknij „Dołącz”!`
        );
      }
    } catch {
      // Ignore URL parsing errors
    }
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

  syncNicknameInputs(val) {
    if (this.ui.el.startNickInput && this.ui.el.startNickInput.value !== val) {
      this.ui.el.startNickInput.value = val;
    }
    if (this.ui.el.lobbyNickInput && this.ui.el.lobbyNickInput.value !== val) {
      this.ui.el.lobbyNickInput.value = val;
    }
  }

  commitNicknameFromInput(inputEl) {
    if (!inputEl) return;
    const saved = this.online.setNickname(inputEl.value);
    this.syncNicknameInputs(saved);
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

  async copyTextToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        return true;
      } catch {
        return false;
      }
    }
  }

  bindControls() {
    // Nickname synchronization
    [this.ui.el.startNickInput, this.ui.el.lobbyNickInput].forEach((inp) => {
      inp?.addEventListener('change', () => this.commitNicknameFromInput(inp));
      inp?.addEventListener('blur', () => this.commitNicknameFromInput(inp));
    });

    // Main Start Menu: Bot vs Online Multiplayer (2–4 players)
    document.getElementById('btn-mode-bot')?.addEventListener('click', () => {
      this.commitNicknameFromInput(this.ui.el.startNickInput);
      sound.draw();
      this.ui.setStartSubpanel('bot');
    });

    document.getElementById('btn-bot-back')?.addEventListener('click', () => {
      sound.hideCards();
      this.ui.setStartSubpanel('mode');
    });

    document.getElementById('btn-mode-online')?.addEventListener('click', () => {
      this.commitNicknameFromInput(this.ui.el.startNickInput);
      sound.draw();
      this.online.openEntryModal();
    });

    // Online Entry Modal controls
    document.getElementById('btn-online-back')?.addEventListener('click', () => {
      this.commitNicknameFromInput(this.ui.el.lobbyNickInput);
      sound.hideCards();
      this.ui.showStartModal('mode');
    });

    document.getElementById('btn-toggle-firebase-cfg')?.addEventListener('click', () => {
      this.ui.el.firebaseSetupBox?.classList.toggle('hidden');
    });

    document.getElementById('btn-save-firebase')?.addEventListener('click', () => {
      const raw = this.ui.el.firebaseConfigInput?.value || '';
      const ok = saveFirebaseConfigOverride(raw);
      if (ok) {
        this.online.db = null;
        this.online.sdk = null;
        this.ui.el.firebaseSetupBox?.classList.add('hidden');
        this.ui.el.lobbyStatus.textContent =
          '✅ Zapisano konfigurację Firebase! Możesz teraz utworzyć pokój lub dołączyć kodem.';
        sound.burnSuccess();
      } else {
        this.ui.el.lobbyStatus.textContent =
          '⚠️ Wklej pełny obiekt firebaseConfig zawierający apiKey, databaseURL oraz projectId.';
        sound.penalty();
      }
    });

    document.getElementById('btn-create-room')?.addEventListener('click', async () => {
      this.commitNicknameFromInput(this.ui.el.lobbyNickInput);
      this.ui.el.lobbyStatus.textContent = 'Tworzenie prywatnego pokoju…';
      await this.online.createPrivateRoom({
        cardCount: this.cardCount,
        chaosMode: this.chaosMode,
        matchFormat: this.matchFormat,
      });
    });

    document.getElementById('lobby-join-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      this.commitNicknameFromInput(this.ui.el.lobbyNickInput);
      const code = this.ui.el.lobbyCodeInput?.value || '';
      this.ui.el.lobbyStatus.textContent = 'Łączenie z pokojem…';
      await this.online.joinPrivateRoom(code);
    });

    // Private Room Waiting Lobby controls
    document.getElementById('waiting-room-code-btn')?.addEventListener('click', async () => {
      if (!this.online.room) return;
      await this.copyTextToClipboard(this.online.room);
      const el = this.ui.el.waitingRoomCode;
      if (el) {
        el.textContent = 'SKOPIOWANO!';
        setTimeout(() => {
          if (this.online.room) el.textContent = this.online.room;
        }, 1100);
      }
      sound.draw();
    });

    document.getElementById('btn-copy-room-link')?.addEventListener('click', async (e) => {
      if (!this.online.room) return;
      const base = `${window.location.origin}${window.location.pathname}`;
      const url = `${base}?room=${this.online.room}`;
      await this.copyTextToClipboard(url);
      const btn = e.currentTarget;
      if (btn) {
        const prev = btn.textContent;
        btn.textContent = 'Skopiowano link!';
        setTimeout(() => {
          btn.textContent = prev;
        }, 1300);
      }
      sound.draw();
    });

    this.ui.el.roomCodePill?.addEventListener('click', async () => {
      if (!this.online.room) return;
      await this.copyTextToClipboard(this.online.room);
      this.ui.showToast(`Skopiowano kod pokoju: ${this.online.room}`);
      sound.draw();
    });

    // Waiting Room Host Settings
    document.querySelectorAll('#room-count-grid .diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.online.isHost()) return;
        const count = Number(btn.dataset.count) || 4;
        this.online.updateSettings({ cardCount: count });
        sound.draw();
      });
    });

    document.querySelectorAll('#room-chaos-grid .diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.online.isHost()) return;
        this.online.updateSettings({ chaosMode: btn.dataset.chaos === 'on' });
        sound.draw();
      });
    });

    document.querySelectorAll('#room-format-grid .diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.online.isHost()) return;
        this.online.updateSettings({ matchFormat: btn.dataset.format || 'single' });
        sound.draw();
      });
    });

    this.ui.el.btnHostStart?.addEventListener('click', async () => {
      if (!this.online.isHost()) return;
      await this.online.hostStartGame({ newMatch: true });
    });

    document.getElementById('btn-leave-waiting')?.addEventListener('click', async () => {
      await this.online.leaveRoom();
    });

    this.ui.el.btnLeaveOnline?.addEventListener('click', async () => {
      await this.online.leaveRoom();
    });

    // Singleplayer Bot Setup Controls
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
      if (this.online.active) return;
      this.clearTimers();
      this.ui.clearAnimations();
      this.refreshBestScoreLabel();
      this.ui.showStartModal('bot');
    });

    // Table Corner Buttons
    this.ui.el.btnCallDutch.addEventListener('click', () => this.handlePlayerCallDutch());
    this.ui.el.btnShowSummary.addEventListener('click', () => {
      if (this.online.active && this.online.latestState) {
        this.ui.showOnlineEndModal(this.online.latestState, this.getOnlineRoomMeta());
      } else {
        this.ui.showEndModal(this.game, this.getBestScore());
      }
    });

    // End Modal
    this.ui.el.btnNextRound.addEventListener('click', async () => {
      if (this.online.active) {
        if (!this.online.isHost()) return;
        const st = this.online.latestState;
        const nextInMatch =
          st?.result?.matchFormat === 'match50' && !st?.result?.matchOver;
        await this.online.hostStartGame({ newMatch: !nextInMatch });
        return;
      }

      this.ui.hideEndModal();
      if (this.game.matchFormat === 'match50' && !this.game.matchOver) {
        this.startNextRoundInMatch();
      } else {
        this.startFreshMatch();
      }
    });

    this.ui.el.btnReturnRoomLobby?.addEventListener('click', async () => {
      if (this.online.active && this.online.isHost()) {
        await this.online.hostReturnToLobby();
      }
    });

    document.getElementById('btn-peek-board')?.addEventListener('click', () => {
      this.ui.hideEndModal();
    });

    document.getElementById('btn-back-menu')?.addEventListener('click', async () => {
      this.ui.hideEndModal();
      if (this.online.active) {
        await this.online.leaveRoom();
        return;
      }
      this.refreshBestScoreLabel();
      this.ui.showStartModal('mode');
    });

    window.addEventListener('keydown', (e) => this.handleKeyDown(e));
  }

  /* =====================================================
     Online Room & Snapshot Coordination (2–4 Players)
     ===================================================== */
  getOnlineRoomMeta() {
    return {
      active: this.online.active,
      room: this.online.room,
      me: this.online.me,
      hostSeat: this.online.hostSeat,
      isHost: this.online.isHost(),
      presentSeats: [...this.online.presentSeats],
      playerNames: { ...this.online.playerNames },
      settings: { ...this.online.roomSettings },
      state: this.online.latestState,
    };
  }

  renderOnlineNow() {
    if (!this.online.active || !this.online.latestState) return;
    this.ui.renderOnline(this.online.latestState, this.getOnlineRoomMeta(), {
      jackFirstPick: this.onlineJackFirstPick,
    });
  }

  handleOnlineRoomUpdate(meta) {
    this.chat.setAvailable(Boolean(meta.active));
    if (!meta.active) return;

    if (!meta.state || meta.state.status === 'lobby') {
      this.ui.renderWaitingRoom(meta);
    } else if (meta.state.status === 'active') {
      this.renderOnlineNow();
      if (!this.ui.el.endOverlay.classList.contains('hidden') && meta.state.phase === 'round_over') {
        this.ui.showOnlineEndModal(meta.state, meta);
      }
    }
  }

  handleOnlineLeftToMenu() {
    this.clearTimers();
    this.ui.clearAnimations();
    this.chat.setAvailable(false);
    this.lastOnlineSeq = null;
    this.prevOnlinePhase = null;
    this.onlineJackFirstPick = null;
    this.activeOnlineQueenView = null;
    this.pendingMyOriginRect = null;

    this.ui.render(this.game);
    this.refreshBestScoreLabel();
    this.ui.showStartModal('mode');
  }

  handleOnlineStateSnapshot(state) {
    const roomMeta = this.getOnlineRoomMeta();
    this.chat.setAvailable(Boolean(this.online.active));

    if (!state || state.status === 'lobby') {
      this.clearTimers();
      this.ui.clearAnimations();
      this.lastOnlineSeq = null;
      this.prevOnlinePhase = null;
      this.onlineJackFirstPick = null;
      this.activeOnlineQueenView = null;
      this.ui.renderWaitingRoom({ ...roomMeta, state });
      return;
    }

    this.ui.el.roomWaitingOverlay.classList.add('hidden');
    this.ui.hideStartModal();
    this.ui.setOnlineEntryModal({ open: false });

    if (state.subphase !== 'power_jack') {
      this.onlineJackFirstPick = null;
    }
    if (state.phase !== 'round_over') {
      this.ui.hideEndModal();
    }

    const prevPhase = this.prevOnlinePhase;
    this.prevOnlinePhase = state.phase;

    const prevSlotRects = this.ui.getAllSlotRects();
    const prevHeldRect = this.ui.getRect(this.ui.el.heldCardMount);
    const deckRect = this.ui.getRect(this.ui.el.drawPileBtn);
    const discRect = this.ui.getRect(this.ui.el.discardPileMount);

    const evt = state.evt || null;
    const seq = Number(evt?.seq) || 0;
    const isNewEvent =
      this.lastOnlineSeq !== null ? seq !== this.lastOnlineSeq : evt?.type === 'deal';
    this.lastOnlineSeq = seq;

    if (!isNewEvent || !evt) {
      if (state.subphase !== 'power_queen_view') {
        this.activeOnlineQueenView = null;
        this.ui.el.queenPeekOverlay.classList.add('hidden');
      }
      this.renderOnlineNow();
      this.syncOnlineTimers(state, prevPhase, false);
      return;
    }

    const actor = Number(evt.actor) || 0;
    const isMe = actor === roomMeta.me;
    const seatOrder = toArr(state.seatOrder).map(Number);

    switch (evt.type) {
      case 'deal': {
        this.clearTimers();
        this.ui.clearAnimations();
        this.ui.hideEndModal();
        sound.deal();
        const starter = Number(state.starterSeat) || Number(state.turn);
        const starterText =
          starter === roomMeta.me
            ? 'Ty zaczynasz!'
            : `Zaczyna ${this.online.getDisplayName(starter)}!`;
        this.ui.showToast(`🎲 Wylosowano: ${starterText}`, 2800);
        this.ui.animateInitialDealOnline(state, roomMeta, () => this.renderOnlineNow());
        break;
      }

      case 'peek_done': {
        sound.hideCards();
        const starter = Number(state.turn);
        this.ui.showToast(
          starter === roomMeta.me
            ? '🎲 Twoja pierwsza tura!'
            : `🎲 Pierwsza tura: ${this.online.getDisplayName(starter)}`,
          2400
        );
        this.renderOnlineNow();
        break;
      }

      case 'draw_deck': {
        if (evt.reshuffled) {
          this.ui.showToast('Przetasowano talię');
        }
        if (isMe) sound.draw();
        else sound.botMove();
        const dur = 500;
        this.ui.markArriving('held', dur - 25, () => this.renderOnlineNow());
        this.renderOnlineNow();
        this.ui.animate3DFlight({
          from: deckRect,
          to: this.ui.el.heldCardMount,
          card: isMe ? cardFromId(evt.cardId) : null,
          backColor: isMe
            ? 'green'
            : this.ui.getOnlineDeckColor(actor, roomMeta.me, seatOrder),
          startFace: 'back',
          endFace: isMe ? 'front' : 'back',
          durationMs: dur,
          arcY: -32,
          peakScale: 1.15,
          isBot: !isMe,
        });
        break;
      }

      case 'pickup_discard': {
        if (isMe) sound.draw();
        else sound.botMove();
        const dur = 440;
        this.ui.markArriving('held', dur - 25, () => this.renderOnlineNow());
        this.renderOnlineNow();
        this.ui.animate3DFlight({
          from: discRect,
          to: this.ui.el.heldCardMount,
          card: cardFromId(evt.cardId),
          startFace: 'front',
          endFace: 'front',
          durationMs: dur,
          arcY: -26,
          peakScale: 1.12,
          isBot: !isMe,
        });
        break;
      }

      case 'cancel_discard': {
        sound.hideCards();
        const dur = 380;
        this.ui.markArriving('discard', dur - 25, () => this.renderOnlineNow());
        this.renderOnlineNow();
        if (evt.cardId && prevHeldRect && prevHeldRect.width > 0) {
          this.ui.animate3DFlight({
            from: prevHeldRect,
            to: this.ui.el.discardPileMount,
            card: cardFromId(evt.cardId),
            startFace: 'front',
            endFace: 'front',
            durationMs: dur,
            arcY: -20,
            peakScale: 1.08,
          });
        }
        break;
      }

      case 'discard_drawn': {
        const origin =
          (isMe && this.pendingMyOriginRect) ||
          (prevHeldRect && prevHeldRect.width > 0 ? prevHeldRect : deckRect);
        this.pendingMyOriginRect = null;
        const dur = 460;
        this.ui.markArriving('discard', dur - 25, () => this.renderOnlineNow());
        this.renderOnlineNow();
        this.ui.animate3DFlight({
          from: origin,
          to: this.ui.el.discardPileMount,
          card: cardFromId(evt.cardId),
          backColor: this.ui.getOnlineDeckColor(actor, roomMeta.me, seatOrder),
          startFace: isMe ? 'front' : 'back',
          endFace: 'front',
          durationMs: dur,
          arcY: -28,
          peakScale: 1.14,
          isBot: !isMe,
        });
        if (evt.powerTriggered) {
          sound.powerTrigger();
        } else {
          if (isMe && evt.jackBlockedByDutch) {
            this.ui.showToast('DUTCH chroni karty przed Waletem');
          }
          sound.discard();
        }
        break;
      }

      case 'swap_deck':
      case 'swap_discard': {
        const fromDiscard = evt.type === 'swap_discard';
        const slotKey = `${actor}:${evt.slotIndex}`;
        const origin =
          (isMe && this.pendingMyOriginRect) ||
          (prevHeldRect && prevHeldRect.width > 0
            ? prevHeldRect
            : fromDiscard
              ? discRect
              : deckRect);
        this.pendingMyOriginRect = null;
        const actorColor = this.ui.getOnlineDeckColor(actor, roomMeta.me, seatOrder);
        const dur = 560;

        this.ui.markArriving(slotKey, dur - 25, () => {
          this.ui.flashSlot(actor, evt.slotIndex, isMe ? 'flash-gold' : 'flash-blue');
          this.renderOnlineNow();
        });
        this.ui.markArriving('discard', dur - 25, () => this.renderOnlineNow());
        this.renderOnlineNow();

        const slotRect =
          prevSlotRects.get(slotKey) ||
          this.ui.getRect(this.ui.getSlotElement(actor, evt.slotIndex));
        const incomingCard = fromDiscard
          ? cardFromId(evt.takenId)
          : isMe
            ? cardFromId(evt.placedId)
            : null;

        if (slotRect) {
          this.ui.animate3DFlight({
            from: origin,
            to: slotRect,
            card: incomingCard,
            backColor: actorColor,
            startFace: incomingCard ? 'front' : 'back',
            endFace: 'back',
            durationMs: dur,
            arcY: -26,
            peakScale: 1.14,
            isBot: !isMe,
          });
          this.ui.animate3DFlight({
            from: slotRect,
            to: this.ui.el.discardPileMount,
            card: cardFromId(evt.discardedId),
            backColor: actorColor,
            startFace: 'back',
            endFace: 'front',
            durationMs: dur,
            arcY: isMe ? -42 : 26,
            peakScale: 1.2,
            isBot: !isMe,
          });
        }

        if (evt.powerTriggered) {
          sound.powerTrigger();
        } else {
          if (isMe && evt.jackBlockedByDutch) {
            this.ui.showToast('DUTCH chroni karty przed Waletem');
          }
          if (isMe) sound.swapPlayer();
          else sound.botMove();
        }
        break;
      }

      case 'burn_ok': {
        const origin =
          (isMe && this.pendingMyOriginRect) ||
          prevSlotRects.get(`${actor}:${evt.slotIndex}`);
        this.pendingMyOriginRect = null;
        const actorColor = this.ui.getOnlineDeckColor(actor, roomMeta.me, seatOrder);
        const dur = 500;

        this.ui.markArriving('discard', dur - 25, () => this.renderOnlineNow());
        this.renderOnlineNow();

        if (origin) {
          this.ui.animate3DFlight({
            from: origin,
            to: this.ui.el.discardPileMount,
            card: cardFromId(evt.cardId),
            backColor: actorColor,
            startFace: 'back',
            endFace: 'front',
            durationMs: dur,
            arcY: isMe ? -36 : 28,
            peakScale: 1.22,
            isBot: !isMe,
          });
        }

        if (evt.powerTriggered) sound.powerTrigger();
        else sound.burnSuccess();
        if (isMe && evt.jackBlockedByDutch) {
          this.ui.showToast('DUTCH chroni karty przed Waletem');
        }
        break;
      }

      case 'burn_fail': {
        this.pendingMyOriginRect = null;
        const actorColor = this.ui.getOnlineDeckColor(actor, roomMeta.me, seatOrder);
        sound.penalty();
        const penDur = 560;
        if (evt.penaltySlotIndex !== null && evt.penaltySlotIndex !== undefined) {
          this.ui.markArriving(`${actor}:${evt.penaltySlotIndex}`, penDur - 25, () => {
            this.ui.flashSlot(actor, evt.penaltySlotIndex, 'flash-penalty', 820);
            this.renderOnlineNow();
          });
        }
        this.ui.showToast(
          isMe
            ? 'Pomyłka — +1 karta karna'
            : `${this.online.getDisplayName(actor)}: pomyłka (+1 karta)`,
          2000
        );
        const wrongCard = cardFromId(evt.wrongCardId);
        if (wrongCard) {
          this.ui.showTemporaryWrongReveal(actor, evt.slotIndex, wrongCard, 1300, () =>
            this.renderOnlineNow()
          );
        }
        this.renderOnlineNow();
        if (evt.penaltySlotIndex !== null && evt.penaltySlotIndex !== undefined) {
          const penEl = this.ui.getSlotElement(actor, evt.penaltySlotIndex);
          if (penEl) {
            this.ui.animate3DFlight({
              from: deckRect,
              to: penEl,
              backColor: actorColor,
              startFace: 'back',
              endFace: 'back',
              durationMs: penDur,
              arcY: isMe ? -30 : 20,
              peakScale: 1.15,
              isBot: !isMe,
            });
          }
        }
        break;
      }

      case 'queen_peek': {
        const tSeat = Number(evt.targetSeat);
        const tIdx = Number(evt.targetIndex);
        const tColor = this.ui.getOnlineDeckColor(tSeat, roomMeta.me, seatOrder);
        sound.peek();
        this.renderOnlineNow();
        if (isMe) {
          const cid = toArr(state.hands?.[tSeat])[tIdx];
          const card = cardFromId(cid);
          if (card) {
            this.activeOnlineQueenView = {
              side: tSeat,
              index: tIdx,
              card,
              color: tColor,
            };
            this.ui.animatePlayerQueenOpen(tSeat, tIdx, card, tColor);
          }
        } else {
          this.ui.animateBotQueenPeek(
            tSeat,
            tIdx,
            () => this.renderOnlineNow(),
            tColor,
            tSeat === roomMeta.me
          );
        }
        break;
      }

      case 'queen_done': {
        if (isMe && this.activeOnlineQueenView) {
          sound.hideCards();
          const viewed = this.activeOnlineQueenView;
          this.activeOnlineQueenView = null;
          this.ui.animatePlayerQueenClose(
            viewed,
            () => {
              this.ui.flashSlot(viewed.side, viewed.index, 'flash-gold', 560);
              this.renderOnlineNow();
            },
            viewed.color
          );
        } else {
          this.ui.el.queenPeekOverlay.classList.add('hidden');
        }
        this.renderOnlineNow();
        break;
      }

      case 'jack_swap': {
        const sA = Number(evt.seatA);
        const iA = Number(evt.indexA);
        const sB = Number(evt.seatB);
        const iB = Number(evt.indexB);
        const cA = this.ui.getOnlineDeckColor(sA, roomMeta.me, seatOrder);
        const cB = this.ui.getOnlineDeckColor(sB, roomMeta.me, seatOrder);
        const dur = 1280;

        this.ui.markArriving(`${sA}:${iA}`, dur - 25, () => {
          this.ui.flashSlot(sA, iA, sA === roomMeta.me ? 'flash-gold' : 'flash-blue', 820);
          this.renderOnlineNow();
        });
        this.ui.markArriving(`${sB}:${iB}`, dur - 25, () => {
          this.ui.flashSlot(sB, iB, sB === roomMeta.me ? 'flash-gold' : 'flash-blue', 820);
          this.renderOnlineNow();
        });
        this.renderOnlineNow();

        const rA =
          prevSlotRects.get(`${sA}:${iA}`) ||
          this.ui.getRect(this.ui.getSlotElement(sA, iA));
        const rB =
          prevSlotRects.get(`${sB}:${iB}`) ||
          this.ui.getRect(this.ui.getSlotElement(sB, iB));

        this.ui.animateJackSwap(rA, rB, {
          colorA: cA,
          colorB: cB,
          isBot: !isMe,
        });
        sound.blindSwap();
        break;
      }

      case 'call_dutch': {
        sound.dutchSlam();
        const sub = isMe
          ? state.chaosMode
            ? '🔥 CHAOS · OSTATNIA KOLEJKA RYWALI'
            : 'OSTATNIA KOLEJKA RYWALI'
          : `${this.online.getDisplayName(actor).toUpperCase()} WOŁA DUTCH!${
              state.chaosMode ? ' · 🔥 CHAOS' : ''
            }`;
        this.ui.triggerDutchSlam(isMe ? 'player' : 'bot', Boolean(state.chaosMode), sub);
        this.renderOnlineNow();
        break;
      }

      default: {
        if (state.subphase !== 'power_queen_view') {
          this.activeOnlineQueenView = null;
          this.ui.el.queenPeekOverlay.classList.add('hidden');
        }
        this.renderOnlineNow();
        break;
      }
    }

    this.syncOnlineTimers(state, prevPhase, evt.type === 'burn_ok');
  }

  syncOnlineTimers(state, prevPhase = null, resetBurnWindow = false) {
    if (!this.online.active || !state) return;

    const me = this.online.me;

    if (state.phase === 'round_over') {
      this.clearGameplayTimersOnly();
      if (prevPhase !== 'round_over') {
        this.onOnlineRoundFinished(state);
      }
      return;
    }

    // 1) Post-move burn window for local player
    const inMyPostMove =
      state.phase === 'playing' &&
      Number(state.turn) === me &&
      state.subphase === 'post_move';

    if (inMyPostMove) {
      if (resetBurnWindow || (!this.postMoveTimer && !this.ui.isDraggingBurnCard())) {
        this.scheduleOnlinePostMoveEnd(POST_MOVE_BURN_WINDOW_MS);
      }
    } else if (this.postMoveTimer) {
      clearTimeout(this.postMoveTimer);
      this.postMoveTimer = null;
    }

    // 2) Shared final_burn window after final turn of the round
    const inFinalBurn = state.phase === 'playing' && state.subphase === 'final_burn';
    if (inFinalBurn) {
      if (!state.finalBurnReady?.[me]) {
        if (resetBurnWindow || (!this.finalBurnTimer && !this.ui.isDraggingBurnCard())) {
          this.scheduleOnlineFinalBurnVote(4200);
        }
      } else if (this.finalBurnTimer) {
        clearTimeout(this.finalBurnTimer);
        this.finalBurnTimer = null;
      }

      if (this.online.isHost()) {
        if (resetBurnWindow || !this.hostFinalBurnSafetyTimer) {
          if (this.hostFinalBurnSafetyTimer) clearTimeout(this.hostFinalBurnSafetyTimer);
          this.hostFinalBurnSafetyTimer = setTimeout(() => {
            this.hostFinalBurnSafetyTimer = null;
            if (
              this.online.active &&
              this.online.isHost() &&
              this.online.latestState?.phase === 'playing' &&
              this.online.latestState?.subphase === 'final_burn'
            ) {
              this.online.voteOrFinishFinalBurn({ forceFinish: true });
            }
          }, 7600);
        }
      }
    } else {
      if (this.finalBurnTimer) {
        clearTimeout(this.finalBurnTimer);
        this.finalBurnTimer = null;
      }
      if (this.hostFinalBurnSafetyTimer) {
        clearTimeout(this.hostFinalBurnSafetyTimer);
        this.hostFinalBurnSafetyTimer = null;
      }
    }
  }

  scheduleOnlinePostMoveEnd(delayMs = POST_MOVE_BURN_WINDOW_MS) {
    if (this.postMoveTimer) clearTimeout(this.postMoveTimer);
    this.postMoveTimer = setTimeout(() => {
      this.postMoveTimer = null;
      if (!this.online.active) return;
      if (this.ui.isDraggingBurnCard()) {
        this.scheduleOnlinePostMoveEnd(650);
        return;
      }
      const st = this.online.latestState;
      if (
        st &&
        st.phase === 'playing' &&
        Number(st.turn) === this.online.me &&
        st.subphase === 'post_move'
      ) {
        this.online.endPostMove();
      }
    }, delayMs);
  }

  scheduleOnlineFinalBurnVote(delayMs = 4200) {
    if (this.finalBurnTimer) clearTimeout(this.finalBurnTimer);
    this.finalBurnTimer = setTimeout(() => {
      this.finalBurnTimer = null;
      if (!this.online.active) return;
      if (this.ui.isDraggingBurnCard()) {
        this.scheduleOnlineFinalBurnVote(700);
        return;
      }
      const st = this.online.latestState;
      if (st && st.phase === 'playing' && st.subphase === 'final_burn') {
        this.online.voteOrFinishFinalBurn({ forceFinish: false });
      }
    }, delayMs);
  }

  onOnlineRoundFinished(state) {
    const res = state?.result;
    if (!res) return;
    const winners = toArr(
      res.matchFormat === 'match50' && res.matchOver ? res.matchWinners : res.roundWinners
    ).map(Number);

    if (winners.includes(this.online.me)) {
      sound.win();
    } else {
      sound.lose();
    }

    if (this.endModalTimer) clearTimeout(this.endModalTimer);
    this.endModalTimer = setTimeout(() => {
      this.endModalTimer = null;
      if (this.online.active && this.online.latestState?.phase === 'round_over') {
        this.ui.showOnlineEndModal(this.online.latestState, this.getOnlineRoomMeta());
      }
    }, 1550);
  }

  /* =====================================================
     Timers & Drag Pause
     ===================================================== */
  clearGameplayTimersOnly() {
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
    if (this.hostFinalBurnSafetyTimer) {
      clearTimeout(this.hostFinalBurnSafetyTimer);
      this.hostFinalBurnSafetyTimer = null;
    }
  }

  clearTimers() {
    this.clearGameplayTimersOnly();
    if (this.endModalTimer) {
      clearTimeout(this.endModalTimer);
      this.endModalTimer = null;
    }
  }

  pauseTimersDuringBurnDrag() {
    if (this.postMoveTimer) {
      clearTimeout(this.postMoveTimer);
      this.postMoveTimer = null;
    }
    if (this.finalBurnTimer) {
      clearTimeout(this.finalBurnTimer);
      this.finalBurnTimer = null;
    }
    if (!this.online.active && this.botTimer && this.game.turn === 'bot' && this.game.subphase === 'choose') {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  resumeTimersAfterBurnDragCancel() {
    if (this.online.active) {
      this.syncOnlineTimers(this.online.latestState);
      return;
    }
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
      const cfg = BOT_CONFIGS[this.game.difficulty] || BOT_CONFIGS.medium;
      this.scheduleBotStep(Math.max(cfg.stepDelayMs, dur + 220));
      return true;
    }
    this.scheduleFinalBurnEnd(2400);
    return true;
  }

  async finishFinalBurnImmediately() {
    if (this.online.active) {
      if (this.finalBurnTimer) {
        clearTimeout(this.finalBurnTimer);
        this.finalBurnTimer = null;
      }
      await this.online.voteOrFinishFinalBurn({ forceFinish: false });
      return;
    }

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
        this.schedulePostMoveEnd(600);
        return;
      }
      if (
        this.game.phase === 'playing' &&
        this.game.turn === 'player' &&
        this.game.subphase === 'post_move'
      ) {
        const res = this.game.endPostMove();
        this.ui.render(this.game);
        this.afterStateTransition(res, 0);
      }
    }, delayMs);
  }

  async finishPostMoveImmediately() {
    if (this.online.active) {
      if (this.postMoveTimer) {
        clearTimeout(this.postMoveTimer);
        this.postMoveTimer = null;
      }
      await this.online.endPostMove();
      return;
    }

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
    // Randomize starting player in singleplayer too!
    this.nextStarter = Math.random() < 0.5 ? 'player' : 'bot';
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
     Player Actions (Unified Online + Singleplayer)
     ===================================================== */
  async handleFinishInitialPeek() {
    if (this.online.active) {
      sound.hideCards();
      await this.online.confirmInitialPeekReady();
      return;
    }

    if (!this.game.canFinishInitialPeek()) return;
    const res = this.game.finishInitialPeek();
    if (!res.ok) return;
    sound.hideCards();
    this.ui.render(this.game);
    this.afterStateTransition();
  }

  async handlePlayerDrawDeck() {
    if (this.online.active) {
      await this.online.drawFromDeck();
      return;
    }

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

  async handlePlayerPickupDiscard() {
    if (this.online.active) {
      await this.online.pickupFromDiscard();
      return;
    }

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

  async handleCancelHeldDiscard() {
    if (this.online.active) {
      await this.online.cancelTakeDiscard();
      return;
    }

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

  async handlePlayerDiscardDrawn(fromRect = null) {
    if (this.online.active) {
      this.pendingMyOriginRect = fromRect;
      await this.online.discardDrawn();
      return;
    }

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

  async handlePlayerSwapDrawn(slotIndex, fromRect = null) {
    if (this.online.active) {
      this.pendingMyOriginRect = fromRect;
      await this.online.swapDrawnWithSlot(slotIndex);
      return;
    }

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

  async handlePlayerSwapFromDiscard(slotIndex, fromRect = null) {
    if (this.online.active) {
      this.pendingMyOriginRect = fromRect;
      await this.online.swapDiscardWithSlot(slotIndex);
      return;
    }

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

  async handlePlayerBurn(slotIndex, fromRect = null) {
    if (this.online.active) {
      const disc = toArr(this.online.latestState?.discard);
      const topRank = disc.length > 0 ? cardFromId(disc[disc.length - 1])?.rank : null;
      this.pendingMyOriginRect = fromRect;
      const res = await this.online.burnCard(slotIndex, topRank);
      if (!res.ok || res.staleTopChanged) {
        this.pendingMyOriginRect = null;
        if (res.staleTopChanged) {
          this.ui.showToast('Stos zmienił się ułamek sekundy wcześniej!');
        }
        this.syncOnlineTimers(this.online.latestState);
      }
      return;
    }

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

      if (res.powerTriggered) {
        this.clearTimers();
        sound.powerTrigger();
        return;
      }
      if (res.jackBlockedByDutch) {
        this.ui.showToast('DUTCH chroni karty przed Waletem');
      }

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

  async handlePlayerCallDutch() {
    if (this.online.active) {
      await this.online.callDutch();
      return;
    }

    if (this.game.phase !== 'playing' || this.game.turn !== 'player') return;
    const res = this.game.callDutch('player');
    if (!res.ok) return;

    sound.dutchSlam();
    this.ui.triggerDutchSlam('player', this.game.chaosMode);
    this.ui.render(this.game);
    this.scheduleBotStep(1450);
  }

  async handleSlotClick(sideOrSeat, idx) {
    if (this.online.active) {
      const st = this.online.latestState;
      if (!st) return;
      const me = this.online.me;
      const seat = Number(sideOrSeat);

      if (st.phase === 'peek') {
        if (seat !== me || st.peekReady?.[me]) return;
        const r = await this.online.selectInitialPeekCard(idx);
        if (r.ok) sound.peek();
        return;
      }

      if (st.phase !== 'playing' || Number(st.turn) !== me) return;

      if (seat === me && st.subphase === 'drawn_deck') {
        await this.handlePlayerSwapDrawn(idx);
        return;
      }
      if (seat === me && st.subphase === 'take_discard') {
        await this.handlePlayerSwapFromDiscard(idx);
        return;
      }
      if (st.subphase === 'power_queen') {
        await this.online.useQueenPeek(seat, idx);
        return;
      }
      if (st.subphase === 'power_jack') {
        if (!st.chaosMode && Number(st.dutchCaller) === seat) return;
        const prev = this.onlineJackFirstPick;
        if (!prev) {
          this.onlineJackFirstPick = { seat, index: idx };
          sound.draw();
          this.renderOnlineNow();
          return;
        }
        if (prev.seat === seat && prev.index === idx) {
          this.onlineJackFirstPick = null;
          sound.hideCards();
          this.renderOnlineNow();
          return;
        }
        if (prev.seat === seat) {
          this.onlineJackFirstPick = { seat, index: idx };
          sound.draw();
          this.renderOnlineNow();
          return;
        }
        this.onlineJackFirstPick = null;
        await this.online.useJackSwap(prev.seat, prev.index, seat, idx);
      }
      return;
    }

    const side = sideOrSeat;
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

    if (sub === 'power_queen') {
      const res = this.game.useQueenPeek('player', side, idx, { autoAdvance: false });
      if (res.ok) {
        sound.peek();
        this.ui.render(this.game);
        this.ui.animatePlayerQueenOpen(side, idx, res.card);
      }
      return;
    }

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

  async handleConfirmQueenPeek() {
    if (this.online.active) {
      await this.online.confirmQueenPeek();
      return;
    }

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

  async handleSkipPower() {
    if (this.online.active) {
      this.onlineJackFirstPick = null;
      await this.online.skipPower();
      return;
    }

    const res = this.game.skipPower('player');
    if (!res.ok) return;
    sound.hideCards();
    this.ui.render(this.game);
    this.afterStateTransition(res);
  }

  /* =====================================================
     Singleplayer Turn Transitions & Bot Execution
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
      if (this.online.active) return;
      if (this.ui.isDraggingBurnCard()) {
        this.scheduleBotStep(600);
        return;
      }
      this.runBotStep();
    }, delayMs);
  }

  runBotStep() {
    if (this.online.active || this.game.phase !== 'playing' || this.game.turn !== 'bot') return;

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
      if (this.game.subphase === 'post_move') {
        const peekNext = this.bot.decideNextStep(this.game);
        if (peekNext?.type === 'end_post_move') {
          this.scheduleBotStep(Math.max(80, animMs + 40));
          return;
        }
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
      if (!this.online.active && this.game.phase === 'round_over') {
        this.ui.showEndModal(this.game, bestPts);
      }
    }, 1550);
  }

  /* =====================================================
     Keyboard Shortcuts (including Enter for Chat when Online)
     ===================================================== */
  handleKeyDown(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      return;
    }

    if (!this.ui.el.rulesOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        this.ui.hideRulesModal();
      }
      return;
    }

    if (
      !this.ui.el.onlineEntryOverlay.classList.contains('hidden') ||
      !this.ui.el.roomWaitingOverlay.classList.contains('hidden')
    ) {
      if (e.key === 'Enter' && this.online.active && !this.chat.isOpen()) {
        e.preventDefault();
        this.chat.open();
      }
      return;
    }

    if (!this.ui.el.startOverlay.classList.contains('hidden')) {
      if (
        (e.key === 'Enter' || e.key === ' ') &&
        !this.ui.el.menuBot.classList.contains('hidden')
      ) {
        e.preventDefault();
        this.startFreshMatch();
      }
      return;
    }

    if (!this.ui.el.endOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.ui.hideEndModal();
      } else if (e.key === 'Enter' && this.online.active && !this.chat.isOpen()) {
        e.preventDefault();
        this.chat.open();
      } else if ((e.key === 'Enter' || e.key === ' ') && !this.online.active) {
        e.preventDefault();
        this.ui.el.btnNextRound.click();
      }
      return;
    }

    if (this.online.active) {
      if (e.key === 'Enter' && !this.chat.isOpen()) {
        e.preventDefault();
        this.chat.open();
        return;
      }
      const st = this.online.latestState;
      if (!st) return;
      if (e.key === 'Escape') {
        if (this.chat.isOpen()) {
          e.preventDefault();
          this.chat.close();
        } else if (st.subphase === 'power_queen_view' && Number(st.turn) === this.online.me) {
          e.preventDefault();
          this.handleConfirmQueenPeek();
        } else if (st.subphase === 'take_discard' && Number(st.turn) === this.online.me) {
          e.preventDefault();
          this.handleCancelHeldDiscard();
        }
      }
      return;
    }

    // Singleplayer keyboard shortcuts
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
