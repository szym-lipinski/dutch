import { BOT_CONFIGS } from './bot.js?v=8';
import { MATCH_TARGET_POINTS } from './game.js?v=8';
import { cardFromId, MAX_PLAYERS, MIN_PLAYERS, toArr } from './online.js?v=8';

/**
 * Traditional playing-card pip coordinates [x%, y%, inverted?] for ranks 2–10.
 */
const PIP_LAYOUTS = {
  '2': [
    [50, 18, false],
    [50, 82, true],
  ],
  '3': [
    [50, 17, false],
    [50, 50, false],
    [50, 83, true],
  ],
  '4': [
    [28, 19, false],
    [72, 19, false],
    [28, 81, true],
    [72, 81, true],
  ],
  '5': [
    [28, 19, false],
    [72, 19, false],
    [50, 50, false],
    [28, 81, true],
    [72, 81, true],
  ],
  '6': [
    [28, 18, false],
    [72, 18, false],
    [28, 50, false],
    [72, 50, false],
    [28, 82, true],
    [72, 82, true],
  ],
  '7': [
    [28, 18, false],
    [72, 18, false],
    [50, 34, false],
    [28, 50, false],
    [72, 50, false],
    [28, 82, true],
    [72, 82, true],
  ],
  '8': [
    [28, 18, false],
    [72, 18, false],
    [50, 34, false],
    [28, 50, false],
    [72, 50, false],
    [50, 66, true],
    [28, 82, true],
    [72, 82, true],
  ],
  '9': [
    [28, 16, false],
    [72, 16, false],
    [28, 39, false],
    [72, 39, false],
    [50, 50, false],
    [28, 61, true],
    [72, 61, true],
    [28, 84, true],
    [72, 84, true],
  ],
  '10': [
    [28, 16, false],
    [72, 16, false],
    [50, 27, false],
    [28, 39, false],
    [72, 39, false],
    [28, 61, true],
    [72, 61, true],
    [50, 73, true],
    [28, 84, true],
    [72, 84, true],
  ],
};

const OPPONENT_DECK_COLORS = ['blue', 'purple', 'slate'];

function buildCardBackSVG(color) {
  const palette = {
    green: { stroke: '#ecd08b', fill: '#123825' },
    red: { stroke: '#f6d99a', fill: '#6d1019' },
    blue: { stroke: '#c6dcff', fill: '#132a4f' },
    purple: { stroke: '#e6cbff', fill: '#3d1556' },
    slate: { stroke: '#bceef5', fill: '#103940' },
  };
  const { stroke, fill: fillMedallion } = palette[color] || palette.blue;

  return `
    <svg class="card-back-art" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
      <rect x="6" y="6" width="88" height="128" rx="6" fill="none" stroke="${stroke}" stroke-opacity="0.55" stroke-width="1.3"/>
      <rect x="10" y="10" width="80" height="120" rx="4" fill="none" stroke="${stroke}" stroke-opacity="0.28" stroke-width="0.9"/>
      <g stroke="${stroke}" stroke-opacity="0.22" stroke-width="0.9">
        <path d="M10 30 L30 10 M10 54 L54 10 M10 78 L78 10 M10 102 L90 22 M10 126 L90 46 M30 130 L90 70 M54 130 L90 94 M78 130 L90 118"/>
        <path d="M70 10 L90 30 M46 10 L90 54 M22 10 L90 78 M10 22 L90 102 M10 46 L90 126 M10 70 L70 130 M10 94 L46 130 M10 118 L22 130"/>
      </g>
      <polygon points="50,36 73,70 50,104 27,70" fill="${fillMedallion}" stroke="${stroke}" stroke-opacity="0.72" stroke-width="1.4"/>
      <polygon points="50,44 66,70 50,96 34,70" fill="none" stroke="${stroke}" stroke-opacity="0.42" stroke-width="1"/>
      <circle cx="50" cy="70" r="9.5" fill="#faf6ec" fill-opacity="0.92" stroke="${stroke}" stroke-width="1.2"/>
      <polygon points="50,64 55,70 50,76 45,70" fill="${fillMedallion}"/>
      <circle cx="15" cy="15" r="2" fill="${stroke}" fill-opacity="0.55"/>
      <circle cx="85" cy="15" r="2" fill="${stroke}" fill-opacity="0.55"/>
      <circle cx="15" cy="125" r="2" fill="${stroke}" fill-opacity="0.55"/>
      <circle cx="85" cy="125" r="2" fill="${stroke}" fill-opacity="0.55"/>
    </svg>
  `;
}

function buildCenterArtworkHTML(card) {
  const { rank, symbol, color } = card;
  const mainStroke = color === 'red' ? '#b91c2b' : '#1b2026';
  const accentGold = '#c89b3c';

  if (rank === 'A') {
    return `
      <svg class="ace-emblem-svg" viewBox="0 0 80 100" aria-hidden="true">
        <circle cx="40" cy="50" r="30" fill="none" stroke="${accentGold}" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="3 2.5"/>
        <circle cx="40" cy="50" r="24" fill="none" stroke="${mainStroke}" stroke-opacity="0.22" stroke-width="1"/>
        <text x="40" y="65" font-family="Georgia, serif" font-size="44" text-anchor="middle" fill="${mainStroke}">${symbol}</text>
      </svg>
    `;
  }

  if (rank === 'K') {
    const crownFill = color === 'red' ? '#e3b34c' : '#2a3038';
    const crownGem = color === 'red' ? '#b91c2b' : '#c89b3c';
    return `
      <svg class="court-emblem-svg" viewBox="0 0 80 104" aria-hidden="true">
        <rect x="7" y="8" width="66" height="88" rx="6" fill="none" stroke="${accentGold}" stroke-opacity="0.55" stroke-width="1.3"/>
        <path d="M18 62 L14 36 L29 48 L40 28 L51 48 L66 36 L62 62 Z" fill="${crownFill}" stroke="${mainStroke}" stroke-width="1.8" stroke-linejoin="round"/>
        <rect x="18" y="62" width="44" height="8" rx="2" fill="${crownFill}" stroke="${mainStroke}" stroke-width="1.6"/>
        <circle cx="14" cy="34" r="2.6" fill="${crownGem}"/>
        <circle cx="40" cy="26" r="3.1" fill="${crownGem}"/>
        <circle cx="66" cy="34" r="2.6" fill="${crownGem}"/>
        <circle cx="40" cy="52" r="3.2" fill="#fffdf6"/>
        <text x="40" y="86" font-family="Georgia, serif" font-size="16" font-weight="700" text-anchor="middle" fill="${mainStroke}">${symbol}</text>
      </svg>
    `;
  }

  if (rank === 'Q') {
    return `
      <svg class="court-emblem-svg" viewBox="0 0 80 104" aria-hidden="true">
        <rect x="7" y="8" width="66" height="88" rx="6" fill="none" stroke="${accentGold}" stroke-opacity="0.52" stroke-width="1.3"/>
        <path d="M22 58 L25 38 L34 48 L40 31 L46 48 L55 38 L58 58 Z" fill="none" stroke="${mainStroke}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M20 50 C30 37, 50 37, 60 50 C50 63, 30 63, 20 50 Z" fill="#fffdf7" stroke="${mainStroke}" stroke-width="1.8"/>
        <circle cx="40" cy="50" r="6.5" fill="${accentGold}" stroke="${mainStroke}" stroke-width="1.5"/>
        <circle cx="40" cy="50" r="2.5" fill="${mainStroke}"/>
        <text x="40" y="84" font-family="Georgia, serif" font-size="16" font-weight="700" text-anchor="middle" fill="${mainStroke}">${symbol}</text>
      </svg>
    `;
  }

  if (rank === 'J') {
    return `
      <svg class="court-emblem-svg" viewBox="0 0 80 104" aria-hidden="true">
        <rect x="7" y="8" width="66" height="88" rx="6" fill="none" stroke="${accentGold}" stroke-opacity="0.52" stroke-width="1.3"/>
        <polygon points="40,24 58,50 40,76 22,50" fill="none" stroke="${accentGold}" stroke-width="1.6"/>
        <path d="M24 43 H53 L47 37 M56 57 H27 L33 63" fill="none" stroke="${mainStroke}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="40" y="88" font-family="Georgia, serif" font-size="15" font-weight="700" text-anchor="middle" fill="${mainStroke}">${symbol}</text>
      </svg>
    `;
  }

  const coords = PIP_LAYOUTS[rank];
  if (coords) {
    const pips = coords
      .map(
        ([x, y, inv]) =>
          `<span class="pip${inv ? ' inv' : ''}" style="left:${x}%;top:${y}%">${symbol}</span>`
      )
      .join('');
    return `<div class="pip-grid">${pips}</div>`;
  }

  return `<span class="pip" style="left:50%;top:50%">${symbol}</span>`;
}

export function getClockwiseOpponents(seatOrder, me) {
  const seats = toArr(seatOrder).map(Number);
  if (seats.length === 0) return [];
  const myIdx = seats.indexOf(Number(me));
  if (myIdx === -1) return seats.filter((s) => s !== Number(me));
  const out = [];
  for (let offset = 1; offset < seats.length; offset++) {
    out.push(seats[(myIdx + offset) % seats.length]);
  }
  return out;
}

export class DutchUI {
  constructor(handlers) {
    this.handlers = handlers;
    this.el = {
      board: document.getElementById('board'),
      opponentsZone: document.getElementById('opponents-zone'),
      opponentsGrid: document.getElementById('opponents-grid'),
      playerZone: document.getElementById('player-zone'),
      playerZoneName: document.getElementById('player-zone-name'),
      playerHostBadge: document.getElementById('player-host-badge'),
      tableSurface: document.getElementById('table-surface'),
      fxLayer: document.getElementById('fx-layer'),
      queenPeekOverlay: document.getElementById('queen-peek-overlay'),
      queenPeekMount: document.getElementById('queen-peek-mount'),
      btnQueenClose: document.getElementById('btn-queen-close'),

      dutchBanner: document.getElementById('dutch-banner'),
      dutchBannerSub: document.getElementById('dutch-banner-sub'),
      confetti: document.getElementById('confetti-layer'),

      roomCodePill: document.getElementById('room-code-pill'),
      roomCodeTopVal: document.getElementById('room-code-top-val'),
      chaosTopbarBadge: document.getElementById('chaos-topbar-badge'),
      scoreboard: document.getElementById('scoreboard'),
      turnIndicator: document.getElementById('turn-indicator'),

      playerDutchTag: document.getElementById('player-dutch-tag'),
      playerSlots: document.getElementById('player-slots'),

      toast: document.getElementById('toast-banner'),
      stageCallout: document.getElementById('stage-callout'),
      stageCalloutTitle: document.getElementById('stage-callout-title'),
      stageCalloutActions: document.getElementById('stage-callout-actions'),

      centerPiles: document.getElementById('center-piles'),
      drawPileBtn: document.getElementById('draw-pile-btn'),
      deckTopBack: document.getElementById('deck-top-back'),
      drawCountBadge: document.getElementById('draw-count-badge'),

      discardDropZone: document.getElementById('discard-drop-zone'),
      discardPileMount: document.getElementById('discard-pile-mount'),

      heldCardStage: document.getElementById('held-card-stage'),
      heldCardMount: document.getElementById('held-card-mount'),
      heldActions: document.getElementById('held-actions'),

      btnCallDutch: document.getElementById('btn-call-dutch'),
      btnShowSummary: document.getElementById('btn-show-summary'),

      btnSound: document.getElementById('btn-sound'),
      btnRules: document.getElementById('btn-rules'),
      btnRestart: document.getElementById('btn-restart'),
      btnLeaveOnline: document.getElementById('btn-leave-online'),

      startOverlay: document.getElementById('start-overlay'),
      menuMode: document.getElementById('menu-mode'),
      menuBot: document.getElementById('menu-bot'),
      startNickInput: document.getElementById('start-nick-input'),
      bestScoreLabel: document.getElementById('best-score-label'),

      onlineEntryOverlay: document.getElementById('online-entry-overlay'),
      lobbyNickInput: document.getElementById('lobby-nick-input'),
      lobbyStatus: document.getElementById('lobby-status'),
      firebaseSetupBox: document.getElementById('firebase-setup-box'),
      firebaseConfigInput: document.getElementById('firebase-config-input'),
      lobbyCodeInput: document.getElementById('lobby-code-input'),

      roomWaitingOverlay: document.getElementById('room-waiting-overlay'),
      waitingRoomCode: document.getElementById('waiting-room-code'),
      waitingCountBadge: document.getElementById('waiting-count-badge'),
      waitingPlayersList: document.getElementById('waiting-players-list'),
      waitingSettingsBox: document.getElementById('waiting-settings-box'),
      waitingHostHint: document.getElementById('waiting-host-hint'),
      btnHostStart: document.getElementById('btn-host-start'),
      waitingGuestNote: document.getElementById('waiting-guest-note'),

      rulesOverlay: document.getElementById('rules-overlay'),
      endOverlay: document.getElementById('end-overlay'),
      endEmoji: document.getElementById('end-emoji'),
      endTitle: document.getElementById('end-title'),
      endSubtitle: document.getElementById('end-subtitle'),
      revealSummary: document.getElementById('reveal-summary'),
      statPLabel: document.getElementById('stat-p-label'),
      statPPts: document.getElementById('stat-p-pts'),
      statBLabel: document.getElementById('stat-b-label'),
      statBPts: document.getElementById('stat-b-pts'),
      statBurns: document.getElementById('stat-burns'),
      statMatchLabel: document.getElementById('stat-match-label'),
      statMatch: document.getElementById('stat-match'),
      btnNextRound: document.getElementById('btn-next-round'),
      btnReturnRoomLobby: document.getElementById('btn-return-room-lobby'),
      btnBackMenu: document.getElementById('btn-back-menu'),
    };

    if (this.el.deckTopBack) {
      this.el.deckTopBack.innerHTML = buildCardBackSVG('green');
    }

    this.toastTimer = null;
    this.bannerTimer = null;
    this.slotFlashes = new Map();
    this.arrivingKeys = new Set();
    this.arrivingTimers = new Map();
    this.tempWrongReveal = null;
    this.pointerDrag = null;
    this.suppressClickUntil = 0;

    this.el.drawPileBtn.addEventListener('click', () => this.handlers.onDrawDeckClick());
    this.el.btnQueenClose.addEventListener('click', () => this.handlers.onConfirmQueenPeek());
    this.el.queenPeekOverlay.addEventListener('click', (e) => {
      if (
        e.target === this.el.queenPeekOverlay ||
        e.target.classList.contains('queen-peek-backdrop')
      ) {
        this.handlers.onConfirmQueenPeek();
      }
    });

    window.addEventListener('pointermove', (e) => this.handlePointerMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    window.addEventListener('pointercancel', (e) => this.handlePointerCancel(e));
  }

  getOnlineDeckColor(seat, me, seatOrder) {
    if (Number(seat) === Number(me)) return 'red';
    const opps = getClockwiseOpponents(seatOrder, me);
    const idx = opps.indexOf(Number(seat));
    if (idx === -1) return 'blue';
    return OPPONENT_DECK_COLORS[idx % OPPONENT_DECK_COLORS.length];
  }

  isDraggingBurnCard() {
    return Boolean(this.pointerDrag && this.pointerDrag.sourceType === 'player_burn');
  }

  prefersReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  updateSoundIcon(enabled) {
    this.el.btnSound.innerHTML = enabled
      ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`
      : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;
    this.el.btnSound.title = enabled ? 'Wycisz dźwięk' : 'Włącz dźwięk';
    this.el.btnSound.setAttribute('aria-pressed', enabled ? 'true' : 'false');
  }

  showToast(message, durationMs = 2100) {
    this.el.toast.textContent = message;
    this.el.toast.classList.add('visible');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.remove('visible');
    }, durationMs);
  }

  flashSlot(sideOrSeat, index, className = 'flash-gold', durationMs = 680) {
    const key = `${sideOrSeat}:${index}`;
    this.slotFlashes.set(key, className);
    setTimeout(() => {
      if (this.slotFlashes.get(key) === className) {
        this.slotFlashes.delete(key);
      }
    }, durationMs);
  }

  markArriving(key, durationMs, onLanded = null) {
    if (this.prefersReducedMotion()) {
      if (onLanded) onLanded();
      return;
    }
    if (this.arrivingTimers.has(key)) {
      clearTimeout(this.arrivingTimers.get(key));
    }
    this.arrivingKeys.add(key);
    const tid = setTimeout(() => {
      this.arrivingKeys.delete(key);
      this.arrivingTimers.delete(key);
      if (onLanded) onLanded();
    }, durationMs);
    this.arrivingTimers.set(key, tid);
  }

  showTemporaryWrongReveal(sideOrSeat, index, card, durationMs = 1300, onDone = null) {
    const sKey = String(sideOrSeat);
    this.tempWrongReveal = { side: sKey, index, card };
    setTimeout(() => {
      if (
        this.tempWrongReveal &&
        this.tempWrongReveal.side === sKey &&
        this.tempWrongReveal.index === index
      ) {
        this.tempWrongReveal = null;
        if (onDone) onDone();
      }
    }, durationMs);
  }

  /* =====================================================
     Drag & Drop (including post-move & final_burn drag-to-burn!)
     ===================================================== */
  startCardDrag(e, dragMeta, sourceEl) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!e.isPrimary) return;
    this.cleanupDrag();
    const rect = sourceEl.getBoundingClientRect();
    this.pointerDrag = {
      pointerId: e.pointerId,
      ...dragMeta,
      sourceEl,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      active: false,
      ghostEl: null,
      hoverPlayerSlot: null,
      hoverCenterBurnOrDiscard: false,
    };
    if (dragMeta.sourceType === 'player_burn' && this.handlers.onBurnDragStart) {
      this.handlers.onBurnDragStart();
    }
  }

  findPlayerSlotAtPoint(x, y) {
    const cards = this.el.playerSlots.querySelectorAll('[data-player-slot]');
    const pad = 8;
    let best = null;
    let bestDist = Infinity;
    cards.forEach((el) => {
      const idx = Number(el.dataset.playerSlot);
      const r = el.getBoundingClientRect();
      if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) {
        const dist = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
        if (dist < bestDist) {
          bestDist = dist;
          best = idx;
        }
      }
    });
    return best;
  }

  isOverCenterBurnZone(x, y) {
    const rt = this.el.tableSurface.getBoundingClientRect();
    return x >= rt.left && x <= rt.right && y >= rt.top && y <= rt.bottom;
  }

  isOverDiscardPile(x, y) {
    const r = this.el.discardPileMount.getBoundingClientRect();
    const pad = 22;
    return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  }

  handlePointerMove(e) {
    const d = this.pointerDrag;
    if (!d || e.pointerId !== d.pointerId) return;

    if (!d.active) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 8) return;
      d.active = true;

      const ghost =
        d.sourceType === 'player_burn'
          ? this.createFaceDownCard('red', { interactive: false })
          : this.createPlayingCard(d.card, { showPoints: false });
      ghost.classList.add('drag-ghost-card');
      ghost.style.width = `${d.width}px`;
      ghost.style.height = `${d.height}px`;
      this.el.fxLayer.appendChild(ghost);
      d.ghostEl = ghost;

      if (d.sourceType === 'player_burn' && d.sourceEl) {
        d.sourceEl.classList.add('is-being-dragged');
        this.el.discardDropZone.classList.add('is-burn-target');
      }
    }

    if (e.cancelable) e.preventDefault();

    if (d.ghostEl) {
      const gx = e.clientX - d.offsetX;
      const gy = e.clientY - d.offsetY;
      d.ghostEl.style.transform = `translate3d(${gx}px, ${gy}px, 0) scale(1.08) rotate(3deg)`;
    }

    if (d.sourceType === 'player_burn') {
      d.hoverPlayerSlot = null;
      d.hoverCenterBurnOrDiscard = this.isOverCenterBurnZone(e.clientX, e.clientY);
    } else {
      d.hoverPlayerSlot = this.findPlayerSlotAtPoint(e.clientX, e.clientY);
      d.hoverCenterBurnOrDiscard =
        (d.sourceType === 'held_deck' || d.sourceType === 'held_discard') &&
        d.hoverPlayerSlot === null
          ? this.isOverDiscardPile(e.clientX, e.clientY)
          : false;
    }

    this.syncDropHighlights();
  }

  handlePointerUp(e) {
    const d = this.pointerDrag;
    if (!d || e.pointerId !== d.pointerId) return;

    const wasActive = d.active;
    const { sourceType, slotIndex: draggedOwnSlot } = d;
    const dropRect = d.ghostEl ? d.ghostEl.getBoundingClientRect() : null;

    let targetSlot = null;
    let dropOnCenter = false;

    if (wasActive) {
      if (sourceType === 'player_burn') {
        dropOnCenter =
          this.isOverCenterBurnZone(e.clientX, e.clientY) || d.hoverCenterBurnOrDiscard;
      } else {
        targetSlot = this.findPlayerSlotAtPoint(e.clientX, e.clientY) ?? d.hoverPlayerSlot;
        if (
          targetSlot === null &&
          (sourceType === 'held_deck' || sourceType === 'held_discard')
        ) {
          dropOnCenter =
            this.isOverDiscardPile(e.clientX, e.clientY) || d.hoverCenterBurnOrDiscard;
        }
      }
    }

    this.cleanupDrag();

    if (!wasActive) {
      if (sourceType === 'player_burn' && this.handlers.onBurnDragCancel) {
        this.handlers.onBurnDragCancel();
      }
      return;
    }

    this.suppressClickUntil = Date.now() + 280;

    if (sourceType === 'player_burn') {
      if (dropOnCenter) {
        this.handlers.onBurnSlot(draggedOwnSlot, dropRect);
      } else if (this.handlers.onBurnDragCancel) {
        this.handlers.onBurnDragCancel();
      }
      return;
    }

    if (targetSlot !== null) {
      if (sourceType === 'held_deck') {
        this.handlers.onSwapDrawnWithSlot(targetSlot, dropRect);
      } else if (sourceType === 'held_discard' || sourceType === 'discard') {
        this.handlers.onSwapDiscardWithSlot(targetSlot, dropRect);
      }
      return;
    }

    if (dropOnCenter) {
      if (sourceType === 'held_deck') {
        this.handlers.onDiscardDrawnClick(dropRect);
      } else if (sourceType === 'held_discard') {
        this.handlers.onCancelHeldDiscard();
      }
    }
  }

  handlePointerCancel(e) {
    if (!this.pointerDrag || e.pointerId !== this.pointerDrag.pointerId) return;
    const wasBurn = this.pointerDrag.sourceType === 'player_burn';
    this.suppressClickUntil = Date.now() + 240;
    this.cleanupDrag();
    if (wasBurn && this.handlers.onBurnDragCancel) {
      this.handlers.onBurnDragCancel();
    }
  }

  syncDropHighlights() {
    const d = this.pointerDrag;
    this.el.playerSlots.querySelectorAll('.facedown-card').forEach((btn) => {
      const idx = Number(btn.dataset.slotIndex);
      btn.classList.toggle('is-drop-target', Boolean(d && d.active && d.hoverPlayerSlot === idx));
    });

    const isBurnHover = Boolean(
      d && d.active && d.sourceType === 'player_burn' && d.hoverCenterBurnOrDiscard
    );
    this.el.tableSurface.classList.toggle('is-burn-hover', isBurnHover);
    this.el.discardDropZone.classList.toggle(
      'is-burn-hover',
      Boolean(d && d.active && d.hoverCenterBurnOrDiscard)
    );
  }

  cleanupDrag() {
    if (this.pointerDrag?.ghostEl) {
      this.pointerDrag.ghostEl.remove();
    }
    if (this.pointerDrag?.sourceEl) {
      this.pointerDrag.sourceEl.classList.remove('is-being-dragged');
    }
    this.pointerDrag = null;
    this.el.discardDropZone.classList.remove('is-burn-target', 'is-burn-hover');
    this.el.tableSurface.classList.remove('is-burn-hover');
    this.syncDropHighlights();
  }

  /* =====================================================
     3D Flight Engine + Dedicated Queen & Jack Animations!
     ===================================================== */
  getSlotElement(sideOrSeat, index) {
    return this.el.board?.querySelector(`[data-slot-box="${sideOrSeat}:${index}"]`) || null;
  }

  getAllSlotRects() {
    const map = new Map();
    this.el.board?.querySelectorAll('[data-slot-box]').forEach((el) => {
      map.set(el.dataset.slotBox, el.getBoundingClientRect());
    });
    return map;
  }

  getRect(elOrRect) {
    if (!elOrRect) return null;
    if (typeof elOrRect.getBoundingClientRect === 'function') {
      return elOrRect.getBoundingClientRect();
    }
    return elOrRect;
  }

  animate3DFlight({
    from,
    to,
    card = null,
    backColor = 'green',
    startFace = 'back',
    endFace = 'back',
    durationMs = 560,
    delayMs = 0,
    arcY = -36,
    arcX = 0,
    peakScale = 1.18,
    isBot = false,
  } = {}) {
    if (this.prefersReducedMotion() || !this.el.fxLayer) return;
    const r1 = this.getRect(from);
    const r2 = this.getRect(to);
    if (!r1 || !r2 || r1.width === 0 || r2.width === 0) return;

    const wrap = document.createElement('div');
    wrap.className = 'flight-3d-wrap';
    if (isBot) wrap.classList.add('is-bot-flight');
    wrap.style.width = `${r1.width}px`;
    wrap.style.height = `${r1.height}px`;

    const inner = document.createElement('div');
    inner.className = 'flight-3d-inner';
    if (startFace === 'front' && card) {
      inner.classList.add('is-flipped-front');
    }
    inner.style.transitionDuration = `${Math.round(durationMs * 0.78)}ms`;

    const backFace = document.createElement('div');
    backFace.className = 'flight-3d-face back';
    backFace.appendChild(this.createFaceDownCard(backColor, { interactive: false }));

    const frontFace = document.createElement('div');
    frontFace.className = 'flight-3d-face front';
    if (card) {
      frontFace.appendChild(this.createPlayingCard(card, { showPoints: false, disabled: true }));
    } else {
      frontFace.appendChild(this.createFaceDownCard(backColor, { interactive: false }));
    }

    inner.append(backFace, frontFace);
    wrap.appendChild(inner);
    this.el.fxLayer.appendChild(wrap);

    const scaleX = r2.width / r1.width;
    const scaleY = r2.height / r1.height;
    const midX = (r1.left + r2.left) / 2 + arcX;
    const midY = (r1.top + r2.top) / 2 + arcY;
    const midScaleX = ((1 + scaleX) / 2) * peakScale;
    const midScaleY = ((1 + scaleY) / 2) * peakScale;
    const tiltDeg = arcX !== 0 ? (arcX > 0 ? 11 : -11) : r2.left >= r1.left ? 5 : -5;

    const anim = wrap.animate(
      [
        {
          transform: `translate3d(${r1.left}px, ${r1.top}px, 0) scale(1, 1) rotate(0deg)`,
          opacity: 1,
        },
        {
          transform: `translate3d(${midX}px, ${midY}px, 0) scale(${midScaleX}, ${midScaleY}) rotate(${tiltDeg}deg)`,
          opacity: 1,
          offset: 0.48,
        },
        {
          transform: `translate3d(${r2.left}px, ${r2.top}px, 0) scale(${scaleX}, ${scaleY}) rotate(0deg)`,
          opacity: 1,
        },
      ],
      {
        duration: durationMs,
        delay: delayMs,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'both',
      }
    );

    if (startFace !== endFace && card) {
      setTimeout(() => {
        inner.classList.toggle('is-flipped-front', endFace === 'front');
      }, delayMs + Math.round(durationMs * 0.16));
    }

    anim.onfinish = () => wrap.remove();
    setTimeout(() => wrap.remove(), delayMs + durationMs + 110);
  }

  /**
   * DEDICATED JACK SWAP ANIMATION (`J`):
   * Works between any two players (1v1 or across 2–4 player seats!) using their exact deck colors.
   */
  animateJackSwap(
    rectA,
    rectB,
    { colorA = 'red', colorB = 'blue', isBot = false, onComplete = null } = {}
  ) {
    const totalMs = 1280;
    if (this.prefersReducedMotion() || !rectA || !rectB || !this.el.fxLayer) {
      if (onComplete) setTimeout(onComplete, 50);
      return totalMs;
    }

    const aCenter = { x: rectA.left + rectA.width / 2, y: rectA.top + rectA.height / 2 };
    const bCenter = { x: rectB.left + rectB.width / 2, y: rectB.top + rectB.height / 2 };
    const midX = (aCenter.x + bCenter.x) / 2;
    const midY = (aCenter.y + bCenter.y) / 2;
    const dist = Math.hypot(aCenter.x - bCenter.x, aCenter.y - bCenter.y);
    const orbitSpread = Math.max(85, Math.min(165, dist * 0.32));

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'fx-jack-svg-link');
    const c1x = midX - orbitSpread;
    const c2x = midX + orbitSpread;
    svg.innerHTML = `
      <path d="M ${aCenter.x} ${aCenter.y} Q ${c1x} ${midY} ${bCenter.x} ${bCenter.y}"
            fill="none" stroke="#f0d590" stroke-opacity="0.58" stroke-width="2.5" stroke-dasharray="7 6"/>
      <path d="M ${bCenter.x} ${bCenter.y} Q ${c2x} ${midY} ${aCenter.x} ${aCenter.y}"
            fill="none" stroke="#9ec0f5" stroke-opacity="0.58" stroke-width="2.5" stroke-dasharray="7 6"/>
    `;
    this.el.fxLayer.appendChild(svg);

    const medal = document.createElement('div');
    medal.className = 'fx-jack-medallion';
    medal.style.transform = `translate3d(${midX}px, ${midY}px, 0) scale(0.4)`;
    medal.innerHTML = `
      <svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5 10h18l-4-4"/><path d="M23 18H5l4 4"/>
      </svg>
    `;
    this.el.fxLayer.appendChild(medal);

    medal.animate(
      [
        { transform: `translate3d(${midX}px, ${midY}px, 0) scale(0.3) rotate(-40deg)`, opacity: 0 },
        { transform: `translate3d(${midX}px, ${midY}px, 0) scale(1.12) rotate(0deg)`, opacity: 1, offset: 0.24 },
        { transform: `translate3d(${midX}px, ${midY}px, 0) scale(1) rotate(180deg)`, opacity: 1, offset: 0.8 },
        { transform: `translate3d(${midX}px, ${midY}px, 0) scale(0.4) rotate(210deg)`, opacity: 0 },
      ],
      { duration: totalMs - 80, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
    );

    svg.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0.85, offset: 0.78 }, { opacity: 0 }],
      { duration: totalMs - 60, easing: 'ease-out', fill: 'forwards' }
    );

    const makeOrbitCard = (fromR, toR, color, curveOffsetX, bankDeg) => {
      const cardEl = this.createFaceDownCard(color, { interactive: false });
      cardEl.classList.add('flight-3d-wrap');
      if (isBot) cardEl.classList.add('is-bot-flight');
      cardEl.style.width = `${fromR.width}px`;
      cardEl.style.height = `${fromR.height}px`;
      cardEl.style.boxShadow =
        color === 'red'
          ? '0 24px 48px rgba(0,0,0,0.68), 0 0 0 3px #f0d590, 0 0 28px rgba(240,213,144,0.6)'
          : '0 24px 48px rgba(0,0,0,0.68), 0 0 0 3px #b7d3ff, 0 0 28px rgba(130,178,250,0.6)';
      this.el.fxLayer.appendChild(cardEl);

      const sx = toR.width / fromR.width;
      const sy = toR.height / fromR.height;
      const ctrlX = (fromR.left + toR.left) / 2 + curveOffsetX;
      const ctrlY = (fromR.top + toR.top) / 2;

      const frames = [
        {
          transform: `translate3d(${fromR.left}px, ${fromR.top}px, 0) scale(1, 1) rotate(0deg)`,
          offset: 0,
        },
        {
          transform: `translate3d(${fromR.left}px, ${fromR.top - 14}px, 0) scale(1.14, 1.14) rotate(${bankDeg * 0.35}deg)`,
          offset: 0.22,
        },
      ];

      const steps = 7;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const inv = 1 - t;
        const bx = inv * inv * fromR.left + 2 * inv * t * ctrlX + t * t * toR.left;
        const by = inv * inv * (fromR.top - 14) + 2 * inv * t * ctrlY + t * t * toR.top;
        const scX = (1 - t + t * sx) * (1 + 0.22 * Math.sin(Math.PI * t));
        const scY = (1 - t + t * sy) * (1 + 0.22 * Math.sin(Math.PI * t));
        const rot = bankDeg * Math.sin(Math.PI * t);
        frames.push({
          transform: `translate3d(${bx}px, ${by}px, 0) scale(${scX}, ${scY}) rotate(${rot}deg)`,
          offset: 0.22 + t * 0.72,
        });
      }

      frames.push({
        transform: `translate3d(${toR.left}px, ${toR.top}px, 0) scale(${sx}, ${sy}) rotate(0deg)`,
        offset: 1,
      });

      const anim = cardEl.animate(frames, {
        duration: totalMs,
        easing: 'cubic-bezier(0.25, 0.9, 0.32, 1)',
        fill: 'forwards',
      });
      anim.onfinish = () => cardEl.remove();
      setTimeout(() => cardEl.remove(), totalMs + 100);
    };

    makeOrbitCard(rectA, rectB, colorA, -orbitSpread, -14);
    makeOrbitCard(rectB, rectA, colorB, orbitSpread, 14);

    setTimeout(() => {
      svg.remove();
      medal.remove();
      if (onComplete) onComplete();
    }, totalMs);

    return totalMs;
  }

  animatePlayerQueenOpen(sideOrSeat, index, card, backColor = null) {
    const slotEl = this.getSlotElement(sideOrSeat, index);
    const fromRect = this.getRect(slotEl);
    this.lastQueenOriginRect = fromRect;
    this.lastQueenOriginSide = sideOrSeat;

    this.el.queenPeekMount.innerHTML = '';
    const bigCard = this.createPlayingCard(card, { showPoints: false, disabled: false });
    bigCard.addEventListener('click', () => this.handlers.onConfirmQueenPeek());
    this.el.queenPeekMount.appendChild(bigCard);
    this.el.queenPeekOverlay.classList.remove('hidden');

    if (this.prefersReducedMotion() || !fromRect) return;

    const toRect = this.getRect(this.el.queenPeekMount);
    bigCard.classList.add('is-arriving-card');

    this.spawnEyeBeacon(
      fromRect.left + fromRect.width / 2,
      fromRect.top + fromRect.height / 2,
      false
    );

    const resolvedColor = backColor || (sideOrSeat === 'player' ? 'red' : 'blue');
    const dur = 540;
    this.animate3DFlight({
      from: fromRect,
      to: toRect,
      card,
      backColor: resolvedColor,
      startFace: 'back',
      endFace: 'front',
      durationMs: dur,
      arcY: -32,
      peakScale: 1.08,
    });

    setTimeout(() => {
      bigCard.classList.remove('is-arriving-card');
    }, dur - 25);
  }

  animatePlayerQueenClose(viewed, onLanded = null, backColor = null) {
    const fromRect = this.getRect(this.el.queenPeekMount);
    this.el.queenPeekOverlay.classList.add('hidden');
    this.el.queenPeekMount.innerHTML = '';

    if (!viewed || this.prefersReducedMotion() || !fromRect) {
      if (onLanded) onLanded();
      return 0;
    }

    const slotEl = this.getSlotElement(viewed.side, viewed.index);
    const toRect = this.getRect(slotEl) || this.lastQueenOriginRect;
    if (!toRect) {
      if (onLanded) onLanded();
      return 0;
    }

    const resolvedColor = backColor || (viewed.side === 'player' ? 'red' : 'blue');
    const dur = 480;
    this.markArriving(`${viewed.side}:${viewed.index}`, dur - 25, onLanded);
    this.animate3DFlight({
      from: fromRect,
      to: toRect,
      card: viewed.card,
      backColor: resolvedColor,
      startFace: 'front',
      endFace: 'back',
      durationMs: dur,
      arcY: -20,
      peakScale: 1.04,
    });
    return dur;
  }

  animateBotQueenPeek(targetSideOrSeat, targetIndex, onComplete = null, backColor = null, isMineSlot = false) {
    const totalMs = 1380;
    const slotEl = this.getSlotElement(targetSideOrSeat, targetIndex);
    const r = this.getRect(slotEl);
    if (this.prefersReducedMotion() || !r || !this.el.fxLayer) {
      if (onComplete) setTimeout(onComplete, 120);
      return totalMs;
    }

    const key = `${targetSideOrSeat}:${targetIndex}`;
    this.markArriving(key, totalMs - 30, () => {
      this.flashSlot(targetSideOrSeat, targetIndex, 'flash-blue', 700);
      if (onComplete) onComplete();
    });

    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    this.spawnEyeBeacon(cx, r.top - 10, true, totalMs - 150);

    const glow = document.createElement('div');
    glow.className = 'fx-peek-underlight';
    const gw = r.width * 1.7;
    const gh = r.height * 1.3;
    glow.style.width = `${gw}px`;
    glow.style.height = `${gh}px`;
    this.el.fxLayer.appendChild(glow);

    const liftY = targetSideOrSeat === 'player' || isMineSlot ? -62 : -28;
    glow.animate(
      [
        { transform: `translate3d(${cx - gw / 2}px, ${cy - gh / 2}px, 0) scale(0.5)`, opacity: 0 },
        {
          transform: `translate3d(${cx - gw / 2}px, ${cy - gh / 2 + liftY - 12}px, 0) scale(1.08)`,
          opacity: 1,
          offset: 0.34,
        },
        {
          transform: `translate3d(${cx - gw / 2}px, ${cy - gh / 2 + liftY - 12}px, 0) scale(1.12)`,
          opacity: 0.95,
          offset: 0.72,
        },
        { transform: `translate3d(${cx - gw / 2}px, ${cy - gh / 2}px, 0) scale(0.6)`, opacity: 0 },
      ],
      { duration: totalMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
    );

    const cardColor = backColor || (targetSideOrSeat === 'player' ? 'red' : 'blue');
    const peekCard = this.createFaceDownCard(cardColor, { interactive: false });
    peekCard.classList.add('flight-3d-wrap', 'is-bot-flight');
    peekCard.style.width = `${r.width}px`;
    peekCard.style.height = `${r.height}px`;
    peekCard.style.boxShadow =
      '0 28px 50px rgba(0,0,0,0.7), 0 0 0 3px #b7d3ff, 0 -10px 26px rgba(240,213,144,0.65)';
    this.el.fxLayer.appendChild(peekCard);

    const anim = peekCard.animate(
      [
        {
          transform: `perspective(720px) translate3d(${r.left}px, ${r.top}px, 0) scale(1) rotateX(0deg) rotateZ(0deg)`,
        },
        {
          transform: `perspective(720px) translate3d(${r.left}px, ${r.top + liftY}px, 0) scale(1.24) rotateX(46deg) rotateZ(-3deg)`,
          offset: 0.32,
        },
        {
          transform: `perspective(720px) translate3d(${r.left}px, ${r.top + liftY - 3}px, 0) scale(1.25) rotateX(48deg) rotateZ(2deg)`,
          offset: 0.72,
        },
        {
          transform: `perspective(720px) translate3d(${r.left}px, ${r.top}px, 0) scale(1) rotateX(0deg) rotateZ(0deg)`,
        },
      ],
      {
        duration: totalMs,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }
    );

    anim.onfinish = () => {
      peekCard.remove();
      glow.remove();
    };
    setTimeout(() => {
      peekCard.remove();
      glow.remove();
    }, totalMs + 100);

    return totalMs;
  }

  spawnEyeBeacon(x, y, isBot = false, durationMs = 760) {
    if (!this.el.fxLayer) return;
    const beacon = document.createElement('div');
    beacon.className = `fx-eye-beacon${isBot ? ' is-bot-eye' : ''}`;
    beacon.innerHTML = `
      <svg viewBox="0 0 28 28" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M2.5 14s4.2-7.5 11.5-7.5S25.5 14 25.5 14s-4.2 7.5-11.5 7.5S2.5 14 2.5 14z"/>
        <circle cx="14" cy="14" r="3.6"/>
      </svg>
    `;
    this.el.fxLayer.appendChild(beacon);

    const anim = beacon.animate(
      [
        { transform: `translate3d(${x}px, ${y + 10}px, 0) scale(0.35)`, opacity: 0 },
        { transform: `translate3d(${x}px, ${y - 16}px, 0) scale(1.08)`, opacity: 1, offset: 0.25 },
        { transform: `translate3d(${x}px, ${y - 22}px, 0) scale(1)`, opacity: 0.95, offset: 0.76 },
        { transform: `translate3d(${x}px, ${y - 32}px, 0) scale(0.55)`, opacity: 0 },
      ],
      { duration: durationMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
    );
    anim.onfinish = () => beacon.remove();
    setTimeout(() => beacon.remove(), durationMs + 90);
  }

  animateInitialDeal(game) {
    if (this.prefersReducedMotion()) return;
    this.render(game);
    const deckRect = this.getRect(this.el.drawPileBtn);
    if (!deckRect || deckRect.width === 0) return;

    const count = game.slots.player.length;
    const stepDelay = 52;
    const flightDur = 430;

    for (let i = 0; i < count; i++) {
      const pKey = `player:${i}`;
      const bKey = `bot:${i}`;
      const pDelay = i * stepDelay * 2;
      const bDelay = pDelay + stepDelay;

      this.markArriving(pKey, pDelay + flightDur - 30, () => this.render(game));
      this.markArriving(bKey, bDelay + flightDur - 30, () => this.render(game));
    }

    const discDelay = count * stepDelay * 2 + 40;
    const topD = game.getTopDiscard();
    this.markArriving('discard', discDelay + flightDur - 25, () => this.render(game));

    this.render(game);

    for (let i = 0; i < count; i++) {
      const pEl = this.getSlotElement('player', i);
      const bEl = this.getSlotElement('bot', i);
      const pDelay = i * stepDelay * 2;
      const bDelay = pDelay + stepDelay;

      if (pEl) {
        this.animate3DFlight({
          from: deckRect,
          to: pEl,
          backColor: 'red',
          startFace: 'back',
          endFace: 'back',
          durationMs: flightDur,
          delayMs: pDelay,
          arcY: -22,
          peakScale: 1.08,
        });
      }
      if (bEl) {
        this.animate3DFlight({
          from: deckRect,
          to: bEl,
          backColor: 'blue',
          startFace: 'back',
          endFace: 'back',
          durationMs: flightDur,
          delayMs: bDelay,
          arcY: 18,
          peakScale: 1.08,
          isBot: true,
        });
      }
    }

    if (topD) {
      this.animate3DFlight({
        from: deckRect,
        to: this.el.discardPileMount,
        card: topD,
        backColor: 'green',
        startFace: 'back',
        endFace: 'front',
        durationMs: flightDur,
        delayMs: discDelay,
        arcY: -30,
        peakScale: 1.15,
      });
    }
  }

  animateInitialDealOnline(state, roomMeta, reRender) {
    if (this.prefersReducedMotion()) return;
    reRender();
    const deckRect = this.getRect(this.el.drawPileBtn);
    if (!deckRect || deckRect.width === 0) return;

    const seats = toArr(state.seatOrder).map(Number);
    const count = Number(state.cardCount) || 4;
    const stepDelay = Math.max(28, Math.round(92 / Math.max(2, seats.length)));
    const flightDur = 420;

    let stepIdx = 0;
    for (let i = 0; i < count; i++) {
      for (const s of seats) {
        const key = `${s}:${i}`;
        const delay = stepIdx * stepDelay;
        stepIdx += 1;
        this.markArriving(key, delay + flightDur - 30, reRender);
      }
    }

    const discIds = toArr(state.discard);
    const topD = discIds.length > 0 ? cardFromId(discIds[discIds.length - 1]) : null;
    const discDelay = stepIdx * stepDelay + 40;
    this.markArriving('discard', discDelay + flightDur - 25, reRender);

    reRender();

    let flightIdx = 0;
    for (let i = 0; i < count; i++) {
      for (const s of seats) {
        const el = this.getSlotElement(s, i);
        const delay = flightIdx * stepDelay;
        flightIdx += 1;
        if (el) {
          const deckColor = this.getOnlineDeckColor(s, roomMeta.me, seats);
          this.animate3DFlight({
            from: deckRect,
            to: el,
            backColor: deckColor,
            startFace: 'back',
            endFace: 'back',
            durationMs: flightDur,
            delayMs: delay,
            arcY: s === roomMeta.me ? -22 : 18,
            peakScale: 1.08,
            isBot: s !== roomMeta.me,
          });
        }
      }
    }

    if (topD) {
      this.animate3DFlight({
        from: deckRect,
        to: this.el.discardPileMount,
        card: topD,
        backColor: 'green',
        startFace: 'back',
        endFace: 'front',
        durationMs: flightDur,
        delayMs: discDelay,
        arcY: -30,
        peakScale: 1.15,
      });
    }
  }

  triggerDutchSlam(caller = 'player', chaosMode = false, customSubtitle = null) {
    if (this.el.dutchBanner) {
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      this.el.dutchBanner.classList.remove('hidden', 'is-active', 'is-bot');
      const isOpponent = caller !== 'player';
      if (isOpponent) {
        this.el.dutchBanner.classList.add('is-bot');
      }
      if (customSubtitle) {
        this.el.dutchBannerSub.textContent = customSubtitle;
      } else if (isOpponent) {
        this.el.dutchBannerSub.textContent = chaosMode
          ? '🔥 CHAOS · TWOJA OSTATNIA TURA'
          : 'TWOJA OSTATNIA TURA';
      } else {
        this.el.dutchBannerSub.textContent = chaosMode
          ? '🔥 CHAOS · OSTATNIA TURA BOTA'
          : 'OSTATNIA TURA BOTA';
      }
      void this.el.dutchBanner.offsetWidth;
      this.el.dutchBanner.classList.add('is-active');
      this.bannerTimer = setTimeout(() => {
        this.el.dutchBanner.classList.add('hidden');
        this.el.dutchBanner.classList.remove('is-active', 'is-bot');
        this.bannerTimer = null;
      }, 1900);
    }

    if (this.prefersReducedMotion()) return;

    if (this.el.board?.animate) {
      this.el.board.animate(
        [
          { transform: 'translateY(0px)' },
          { transform: 'translateY(12px)', offset: 0.14 },
          { transform: 'translateY(-6px)', offset: 0.38 },
          { transform: 'translateY(2.5px)', offset: 0.65 },
          { transform: 'translateY(0px)' },
        ],
        { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }

    document
      .querySelectorAll('.card-slot .facedown-card, .card-slot .playing-card, .deck-layers')
      .forEach((el, i) => {
        if (!el.animate) return;
        const lift = 22 + ((i * 9) % 18);
        el.animate(
          [
            { transform: 'translateY(0px)' },
            { transform: `translateY(${-lift}px) rotate(${i % 2 ? 2.5 : -2.5}deg)`, offset: 0.28 },
            { transform: 'translateY(0px)', offset: 0.65 },
            { transform: `translateY(${-lift * 0.24}px)`, offset: 0.82 },
            { transform: 'translateY(0px)' },
          ],
          { duration: 540, delay: i * 14, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      });
  }

  clearAnimations() {
    this.cleanupDrag();
    for (const tid of this.arrivingTimers.values()) clearTimeout(tid);
    this.arrivingTimers.clear();
    this.arrivingKeys.clear();
    this.el.queenPeekOverlay.classList.add('hidden');
    this.el.queenPeekMount.innerHTML = '';
    if (this.bannerTimer) {
      clearTimeout(this.bannerTimer);
      this.bannerTimer = null;
    }
    this.el.dutchBanner?.classList.add('hidden');
    this.el.dutchBanner?.classList.remove('is-active', 'is-bot');
    if (this.el.fxLayer) this.el.fxLayer.innerHTML = '';
  }

  /* =====================================================
     Card DOM Builders
     ===================================================== */
  createPlayingCard(card, opts = {}) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `playing-card ${card.color}`;
    if (card.rank === 'K' && card.color === 'red') btn.classList.add('is-zero-king');
    if (opts.peeked) btn.classList.add('is-peeked');
    if (opts.wrongReveal) btn.classList.add('is-wrong-reveal');
    if (opts.flashClass) btn.classList.add(opts.flashClass);
    if (opts.disabled) btn.disabled = true;

    btn.setAttribute('aria-label', `${card.rank} ${card.suitLabel}`);

    btn.innerHTML = `
      <span class="card-corner top">
        <span class="card-rank">${card.rank}</span>
        <span class="card-suit-sm">${card.symbol}</span>
      </span>
      <span class="card-art-area">
        ${buildCenterArtworkHTML(card)}
      </span>
      <span class="card-corner bottom">
        <span class="card-rank">${card.rank}</span>
        <span class="card-suit-sm">${card.symbol}</span>
      </span>
    `;

    if (opts.showPoints) {
      const pill = document.createElement('span');
      pill.className = 'card-pts-pill';
      if (card.points === 0) pill.classList.add('pts-zero');
      else if (card.points >= 11) pill.classList.add('pts-high');
      pill.textContent = `${card.points} pkt`;
      btn.appendChild(pill);
    }

    return btn;
  }

  createFaceDownCard(color = 'red', opts = {}) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `facedown-card deck-${color}`;
    if (opts.interactive) btn.classList.add('is-interactive');
    else if (!opts.draggableBurn) btn.disabled = true;
    if (opts.draggableBurn) btn.classList.add('is-draggable-burn');
    if (opts.powerTarget) btn.classList.add('is-power-target');
    if (opts.selectedJack) btn.classList.add('is-selected-jack');
    if (opts.flashClass) btn.classList.add(opts.flashClass);

    btn.innerHTML = buildCardBackSVG(color);
    return btn;
  }

  /* =====================================================
     Singleplayer Board Render (1v1 vs Bot)
     ===================================================== */
  render(game) {
    document.body.dataset.oppCount = '1';
    this.el.opponentsGrid.dataset.oppCount = '1';

    const maxSlotsNow = Math.max(
      game.cardCount,
      game.slots.player.length,
      game.slots.bot.length
    );
    document.body.dataset.cardCount = maxSlotsNow >= 7 ? '8' : maxSlotsNow >= 5 ? '6' : '4';

    this.el.roomCodePill.classList.add('hidden');
    this.el.btnLeaveOnline.classList.add('hidden');
    this.el.btnRestart.classList.remove('hidden');
    this.el.playerHostBadge.classList.add('hidden');
    this.el.playerZoneName.textContent = 'Ty';

    const diffCfg = BOT_CONFIGS[game.difficulty] || BOT_CONFIGS.medium;
    this.el.chaosTopbarBadge.classList.toggle('hidden', !game.chaosMode);

    this.el.playerZone.classList.toggle(
      'is-post-move-window',
      game.phase === 'playing' &&
        game.turn === 'player' &&
        (game.subphase === 'post_move' || game.subphase === 'final_burn')
    );

    // Scoreboard
    let pScoreText = '';
    let bScoreText = '';
    if (game.phase === 'round_over') {
      const pPts = game.getRawPoints('player');
      const bPts = game.getRawPoints('bot');
      pScoreText =
        game.matchFormat === 'match50'
          ? `${pPts} pkt (Σ ${game.matchScores.player})`
          : `${pPts} pkt`;
      bScoreText =
        game.matchFormat === 'match50'
          ? `${bPts} pkt (Σ ${game.matchScores.bot})`
          : `${bPts} pkt`;
    } else if (game.matchFormat === 'match50') {
      pScoreText = `${game.matchScores.player}/${MATCH_TARGET_POINTS}`;
      bScoreText = `${game.matchScores.bot}/${MATCH_TARGET_POINTS}`;
    } else {
      pScoreText = `${game.getActiveCardCount('player')}`;
      bScoreText = `${game.getActiveCardCount('bot')}`;
    }

    let turnText = 'Twoja tura';
    let dutchAlert = false;
    if (game.phase === 'peek') {
      turnText = `Start (${game.initialPeekIndices.length}/2)`;
    } else if (game.phase === 'round_over') {
      turnText = 'Koniec rundy';
    } else if (game.subphase === 'final_burn') {
      turnText = 'Ostatni zrzut!';
      dutchAlert = true;
    } else if (game.dutchCaller !== null) {
      turnText = game.turn === 'player' ? 'Twoja ostatnia tura!' : 'Ostatnia tura bota';
      dutchAlert = true;
    } else {
      turnText = game.turn === 'player' ? 'Twoja tura' : 'Tura bota';
    }

    this.renderScoreboardPills(
      [
        {
          label: 'Ty',
          value: pScoreText,
          colorClass: 'score-player',
          active: game.phase === 'playing' && game.turn === 'player',
        },
        {
          label: 'Bot',
          value: bScoreText,
          colorClass: 'score-bot',
          active: game.phase === 'playing' && game.turn === 'bot',
        },
      ],
      turnText,
      dutchAlert
    );

    const lockText = game.chaosMode ? '🔥 DUTCH!' : 'DUTCH!';
    this.el.playerDutchTag.textContent = lockText;
    this.el.playerDutchTag.classList.toggle('is-chaos-open', game.chaosMode);
    this.el.playerDutchTag.classList.toggle('hidden', game.dutchCaller !== 'player');

    // Render single Bot panel in #opponents-grid
    this.el.opponentsGrid.innerHTML = '';
    const botPanel = document.createElement('div');
    botPanel.className = 'opponent-panel';
    if (game.phase === 'playing' && game.turn === 'bot') {
      botPanel.classList.add('is-active-turn');
    }

    const header = document.createElement('div');
    header.className = 'zone-header';
    const title = document.createElement('div');
    title.className = 'zone-title';
    title.innerHTML = `
      <span class="dot dot-bot"></span>
      <span>Bot</span>
      <span class="pill-tag">${diffCfg.label}</span>
    `;
    if (game.dutchCaller === 'bot') {
      const tag = document.createElement('span');
      tag.className = `dutch-lock-tag${game.chaosMode ? ' is-chaos-open' : ''}`;
      tag.textContent = lockText;
      title.appendChild(tag);
    }
    header.appendChild(title);

    const botSlotsRow = document.createElement('div');
    botSlotsRow.className = 'slots-row bot-slots-row';
    botPanel.append(header, botSlotsRow);
    this.el.opponentsGrid.appendChild(botPanel);

    this.renderStageCallout(game);
    this.renderSideSlots(game, 'bot', botSlotsRow);
    this.renderSideSlots(game, 'player', this.el.playerSlots);
    this.renderCenterAndHeld(game);
    this.renderCornerControls(game);
  }

  renderScoreboardPills(pills, turnText, dutchAlert = false) {
    this.el.scoreboard.innerHTML = '';
    if (pills.length === 2) {
      this.el.scoreboard.appendChild(this.createScorePillEl(pills[0]));
      this.el.scoreboard.appendChild(this.createTurnPillEl(turnText, dutchAlert));
      this.el.scoreboard.appendChild(this.createScorePillEl(pills[1]));
      return;
    }

    pills.forEach((p) => this.el.scoreboard.appendChild(this.createScorePillEl(p)));
    this.el.scoreboard.appendChild(this.createTurnPillEl(turnText, dutchAlert));
  }

  createScorePillEl({ label, value, colorClass, active }) {
    const div = document.createElement('div');
    div.className = `score-pill ${colorClass}${active ? ' is-active-turn' : ''}`;
    const sp = document.createElement('span');
    sp.className = 'score-label';
    sp.textContent = label;
    const st = document.createElement('strong');
    st.textContent = value;
    div.append(sp, st);
    return div;
  }

  createTurnPillEl(text, dutchAlert) {
    const div = document.createElement('div');
    div.className = `turn-pill${dutchAlert ? ' is-dutch-alert' : ''}`;
    div.id = 'turn-indicator';
    div.textContent = text;
    return div;
  }

  renderStageCallout(game) {
    this.el.stageCalloutActions.innerHTML = '';

    if (game.phase === 'peek') {
      const count = game.initialPeekIndices.length;
      const needed = Math.min(2, game.slots.player.length);
      this.el.stageCallout.classList.remove('hidden');
      if (count < needed) {
        this.el.stageCalloutTitle.textContent = `Odkryj ${needed - count} ${
          needed - count === 1 ? 'kartę' : 'karty'
        } na start`;
      } else {
        this.el.stageCalloutTitle.textContent = 'Zapamiętaj karty';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-gold btn-sm';
        btn.textContent = 'Graj!';
        btn.addEventListener('click', () => this.handlers.onFinishInitialPeek());
        this.el.stageCalloutActions.appendChild(btn);
      }
      return;
    }

    if (game.phase === 'playing' && game.turn === 'player') {
      if (game.subphase === 'final_burn') {
        this.el.stageCallout.classList.remove('hidden');
        this.el.stageCalloutTitle.textContent = 'Ostatnia chwila na zrzut par';
        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.className = 'btn btn-gold btn-sm';
        doneBtn.textContent = 'Odkryj karty';
        doneBtn.addEventListener('click', () => this.handlers.onFinishFinalBurn());
        this.el.stageCalloutActions.appendChild(doneBtn);
        return;
      }

      if (game.subphase === 'power_queen') {
        this.el.stageCallout.classList.remove('hidden');
        this.el.stageCalloutTitle.textContent = 'Możesz podejrzeć jedną kartę';
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn btn-ghost btn-sm';
        skip.textContent = 'Pomiń';
        skip.addEventListener('click', () => this.handlers.onSkipPower());
        this.el.stageCalloutActions.appendChild(skip);
        return;
      }

      if (game.subphase === 'power_jack') {
        this.el.stageCallout.classList.remove('hidden');
        const pSel = game.jackSelection.playerIndex;
        const bSel = game.jackSelection.botIndex;
        if (pSel === null && bSel === null) {
          this.el.stageCalloutTitle.textContent = 'Wybierz dwie karty do zamiany';
        } else if (pSel !== null && bSel === null) {
          this.el.stageCalloutTitle.textContent = 'Wybierz kartę przeciwnika';
        } else {
          this.el.stageCalloutTitle.textContent = 'Wybierz swoją kartę';
        }
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn btn-ghost btn-sm';
        skip.textContent = 'Pomiń';
        skip.addEventListener('click', () => this.handlers.onSkipPower());
        this.el.stageCalloutActions.appendChild(skip);
        return;
      }
    }

    this.el.stageCallout.classList.add('hidden');
  }

  renderSideSlots(game, side, container) {
    container.innerHTML = '';

    const list = game.slots[side] || [];
    const isPlayer = side === 'player';
    const myTurn = game.phase === 'playing' && game.turn === 'player';
    const neededInitial = Math.min(2, game.slots.player.length);
    const canDragBurnNow = isPlayer && game.canPlayerDragBurnNow();

    list.forEach((card, idx) => {
      if (!card) return;

      const slotKey = `${side}:${idx}`;
      const box = document.createElement('div');
      box.className = 'card-slot';
      box.dataset.slotBox = slotKey;
      if (this.arrivingKeys.has(slotKey)) {
        box.classList.add('is-arriving');
      }
      if (
        game.phase === 'playing' &&
        game.subphase === 'power_queen_view' &&
        game.peekedQueenTarget?.side === side &&
        game.peekedQueenTarget?.index === idx
      ) {
        box.classList.add('is-queen-lifted');
      }
      if (isPlayer) {
        box.dataset.playerSlot = String(idx);
      }

      const flashClass = this.slotFlashes.get(slotKey) || null;

      const isChosenInitialPeek =
        isPlayer && game.phase === 'peek' && game.initialPeekIndices.includes(idx);
      const isWrongReveal =
        this.tempWrongReveal?.side === String(side) && this.tempWrongReveal?.index === idx;
      const isRoundOver = game.phase === 'round_over';

      if (isChosenInitialPeek || isWrongReveal || isRoundOver) {
        const cardEl = this.createPlayingCard(card, {
          peeked: isChosenInitialPeek,
          wrongReveal: isWrongReveal,
          flashClass,
          showPoints: isRoundOver,
          disabled: true,
        });
        box.appendChild(cardEl);
        container.appendChild(box);
        return;
      }

      let interactive = false;
      let draggableBurn = false;
      let powerTarget = false;
      let selectedJack = false;

      if (isPlayer && game.phase === 'peek' && game.initialPeekIndices.length < neededInitial) {
        interactive = true;
        powerTarget = true;
      } else {
        if (canDragBurnNow) {
          draggableBurn = true;
        }
        if (myTurn) {
          if (isPlayer && (game.subphase === 'drawn_deck' || game.subphase === 'take_discard')) {
            interactive = true;
          } else if (game.subphase === 'power_queen') {
            interactive = true;
            powerTarget = true;
          } else if (game.subphase === 'power_jack') {
            const pSel = game.jackSelection.playerIndex;
            const bSel = game.jackSelection.botIndex;
            selectedJack = isPlayer ? pSel === idx : bSel === idx;
            const needsThisSide =
              (pSel === null && bSel === null) ||
              (isPlayer && pSel === null) ||
              (!isPlayer && bSel === null);
            interactive = true;
            powerTarget = needsThisSide && !selectedJack;
          }
        }
      }

      const backEl = this.createFaceDownCard(isPlayer ? 'red' : 'blue', {
        interactive,
        draggableBurn,
        powerTarget,
        selectedJack,
        flashClass,
      });
      backEl.dataset.slotIndex = String(idx);

      if (draggableBurn) {
        backEl.addEventListener('pointerdown', (e) =>
          this.startCardDrag(
            e,
            { sourceType: 'player_burn', card, slotIndex: idx },
            backEl
          )
        );
      }

      if (interactive) {
        backEl.addEventListener('click', () => {
          if (Date.now() < this.suppressClickUntil) return;
          this.handlers.onSlotClick(side, idx);
        });
      }

      box.appendChild(backEl);
      container.appendChild(box);
    });
  }

  renderCenterAndHeld(game) {
    const isPowerActive =
      game.phase === 'playing' &&
      (game.subphase === 'power_queen' ||
        game.subphase === 'power_queen_view' ||
        game.subphase === 'power_jack');

    const heldCard = game.getHeldCard();
    const isHolding =
      game.phase === 'playing' &&
      (game.subphase === 'drawn_deck' || game.subphase === 'take_discard') &&
      Boolean(heldCard);

    this.el.centerPiles.classList.toggle('is-receded', isHolding && game.turn === 'player');
    this.el.centerPiles.classList.toggle('is-dimmed-for-power', isPowerActive);

    const canDrawDeck =
      game.phase === 'playing' && game.turn === 'player' && game.subphase === 'choose';
    this.el.drawPileBtn.disabled = !canDrawDeck;
    this.el.drawPileBtn.classList.toggle('is-invited', canDrawDeck);
    this.el.drawCountBadge.textContent = String(game.drawPile.length);

    this.renderDiscardStack(
      game.getRecentDiscards(4),
      game.phase === 'playing' && game.turn === 'player' && game.subphase === 'choose',
      game.phase === 'playing' && game.turn === 'player' && game.subphase === 'drawn_deck'
    );

    this.el.heldCardMount.innerHTML = '';
    this.el.heldActions.innerHTML = '';

    if (!isHolding) {
      this.el.heldCardStage.classList.add('hidden');
      this.el.heldCardStage.classList.remove('is-bot-holding');
      return;
    }

    this.el.heldCardStage.classList.remove('hidden');

    if (game.turn === 'bot') {
      this.el.heldCardStage.classList.add('is-bot-holding');
      const botCardEl = this.createFaceDownCard('blue', { interactive: false });
      if (this.arrivingKeys.has('held')) botCardEl.classList.add('is-arriving-card');
      this.el.heldCardMount.appendChild(botCardEl);
      return;
    }

    this.el.heldCardStage.classList.remove('is-bot-holding');
    const fromDeck = game.subphase === 'drawn_deck';
    const cardEl = this.createPlayingCard(heldCard, { showPoints: false });
    if (this.arrivingKeys.has('held')) {
      cardEl.classList.add('is-arriving-card');
    }

    cardEl.addEventListener('pointerdown', (e) =>
      this.startCardDrag(
        e,
        { sourceType: fromDeck ? 'held_deck' : 'held_discard', card: heldCard },
        cardEl
      )
    );
    this.el.heldCardMount.appendChild(cardEl);

    if (fromDeck) {
      const triggersPower =
        heldCard.power === 'peek' ||
        (heldCard.power === 'swap' && game.isJackAllowedNow());
      const dropBtn = document.createElement('button');
      dropBtn.type = 'button';
      dropBtn.className = triggersPower ? 'btn btn-gold btn-sm' : 'btn btn-accent btn-sm';
      dropBtn.textContent = 'Odrzuć';
      dropBtn.addEventListener('click', () => this.handlers.onDiscardDrawnClick());
      this.el.heldActions.appendChild(dropBtn);
    } else {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'btn btn-ghost btn-sm';
      backBtn.textContent = 'Odłóż';
      backBtn.addEventListener('click', () => this.handlers.onCancelHeldDiscard());
      this.el.heldActions.appendChild(backBtn);
    }
  }

  renderDiscardStack(recentDiscards, canPickupDiscard, canClickDiscardToDropDeckCard) {
    this.el.discardPileMount.innerHTML = '';
    if (recentDiscards.length === 0) {
      const ph = document.createElement('div');
      ph.className = 'drawn-placeholder';
      this.el.discardPileMount.appendChild(ph);
      return;
    }

    const underAngles = [-8, 5, -3.5];
    const underOffsets = [
      [-4, 3],
      [3, -2],
      [-2, 2],
    ];
    const historyCards = recentDiscards.slice(0, -1);
    historyCards.forEach((hCard, idx) => {
      const hEl = this.createPlayingCard(hCard, { showPoints: false, disabled: true });
      hEl.classList.add('discard-history-card');
      const ang = underAngles[idx % underAngles.length];
      const [ox, oy] = underOffsets[idx % underOffsets.length];
      hEl.style.transform = `translate(${ox}px, ${oy}px) rotate(${ang}deg)`;
      hEl.style.zIndex = String(idx + 1);
      this.el.discardPileMount.appendChild(hEl);
    });

    const topDiscard = recentDiscards[recentDiscards.length - 1];
    const topEl = this.createPlayingCard(topDiscard, {
      showPoints: false,
      disabled: !canPickupDiscard && !canClickDiscardToDropDeckCard,
    });
    topEl.classList.add('is-top-discard');
    if (this.arrivingKeys.has('discard')) {
      topEl.classList.add('is-arriving-card');
    }

    if (canPickupDiscard) {
      topEl.classList.add('is-clickable');
      topEl.addEventListener('pointerdown', (e) =>
        this.startCardDrag(e, { sourceType: 'discard', card: topDiscard }, topEl)
      );
      topEl.addEventListener('click', () => {
        if (Date.now() < this.suppressClickUntil) return;
        this.handlers.onPickupDiscardClick();
      });
    } else if (canClickDiscardToDropDeckCard) {
      topEl.classList.add('is-clickable');
      topEl.addEventListener('click', () => {
        if (Date.now() < this.suppressClickUntil) return;
        this.handlers.onDiscardDrawnClick();
      });
    }

    this.el.discardPileMount.appendChild(topEl);
  }

  renderCornerControls(game) {
    const canCallDutch =
      game.phase === 'playing' &&
      game.turn === 'player' &&
      game.subphase === 'choose' &&
      game.dutchCaller === null;

    this.el.btnCallDutch.classList.toggle('hidden', !canCallDutch);
    this.el.btnShowSummary.classList.toggle('hidden', game.phase !== 'round_over');
  }

  /* =====================================================
     Online 2–4 Player Board Render
     ===================================================== */
  renderOnline(state, roomMeta, localUi = {}) {
    if (!state || state.status !== 'active') return;

    const me = Number(roomMeta.me);
    const seatOrder = toArr(state.seatOrder).map(Number);
    const opponents = getClockwiseOpponents(seatOrder, me);
    const oppCount = Math.max(1, opponents.length);
    document.body.dataset.oppCount = String(oppCount);
    this.el.opponentsGrid.dataset.oppCount = String(oppCount);

    const handLengths = seatOrder.map((s) => toArr(state.hands?.[s]).length);
    const maxSlotsNow = Math.max(Number(state.cardCount) || 4, ...handLengths);
    document.body.dataset.cardCount = maxSlotsNow >= 7 ? '8' : maxSlotsNow >= 5 ? '6' : '4';

    // Topbar online badges
    this.el.roomCodePill.classList.remove('hidden');
    this.el.roomCodeTopVal.textContent = roomMeta.room || '----';
    this.el.btnRestart.classList.add('hidden');
    this.el.btnLeaveOnline.classList.remove('hidden');
    this.el.chaosTopbarBadge.classList.toggle('hidden', !state.chaosMode);

    const getName = (seat) => {
      const custom = roomMeta.playerNames?.[seat];
      return custom || `Gracz ${seat}`;
    };

    const myCustomNick = roomMeta.playerNames?.[me];
    this.el.playerZoneName.textContent = myCustomNick ? `${myCustomNick} (Ty)` : 'Ty';
    this.el.playerHostBadge.classList.toggle('hidden', !roomMeta.isHost);

    const turnSeat = Number(state.turn);
    const myTurn = state.phase === 'playing' && turnSeat === me;
    const callerSeat = Number(state.dutchCaller) || 0;

    this.el.playerZone.classList.toggle(
      'is-post-move-window',
      state.phase === 'playing' &&
        ((myTurn && state.subphase === 'post_move') || state.subphase === 'final_burn')
    );

    // Scoreboard pills for 2–4 players
    const orderedForScore = [me, ...opponents];
    const scorePills = orderedForScore.map((s) => {
      const handIds = toArr(state.hands?.[s]);
      const deckColor = this.getOnlineDeckColor(s, me, seatOrder);
      const colorClass =
        s === me
          ? 'score-player'
          : deckColor === 'purple'
            ? 'score-purple'
            : deckColor === 'slate'
              ? 'score-slate'
              : 'score-bot';

      let val = '';
      if (state.phase === 'round_over') {
        const pts = handIds.reduce((sum, id) => sum + (cardFromId(id)?.points ?? 0), 0);
        const tot = Number(state.matchScores?.[s]) || 0;
        val = state.matchFormat === 'match50' ? `${pts} (Σ ${tot})` : `${pts} pkt`;
      } else if (state.matchFormat === 'match50') {
        val = `${Number(state.matchScores?.[s]) || 0}/${MATCH_TARGET_POINTS}`;
      } else {
        val = `${handIds.length}`;
      }

      return {
        label: s === me ? 'Ty' : getName(s),
        value: val,
        colorClass,
        active: state.phase === 'playing' && turnSeat === s && state.subphase !== 'final_burn',
      };
    });

    const presentSet = new Set(roomMeta.presentSeats || []);
    const liveSeats = seatOrder.filter((s) => presentSet.has(s));

    let turnText = '';
    let dutchAlert = false;
    if (state.phase === 'peek') {
      const readyCount = liveSeats.filter((s) => Boolean(state.peekReady?.[s])).length;
      turnText = `Podgląd (${readyCount}/${liveSeats.length})`;
    } else if (state.phase === 'round_over') {
      turnText = 'Koniec rundy';
    } else if (state.subphase === 'final_burn') {
      turnText = 'Ostatni zrzut!';
      dutchAlert = true;
    } else if (callerSeat > 0) {
      turnText = myTurn ? 'Twoja ostatnia tura!' : `Ostatnia: ${getName(turnSeat)}`;
      dutchAlert = true;
    } else {
      turnText = myTurn ? 'Twoja tura' : `Tura: ${getName(turnSeat)}`;
    }

    this.renderScoreboardPills(scorePills, turnText, dutchAlert);

    const lockText = state.chaosMode ? '🔥 DUTCH!' : 'DUTCH!';
    this.el.playerDutchTag.textContent = lockText;
    this.el.playerDutchTag.classList.toggle('is-chaos-open', Boolean(state.chaosMode));
    this.el.playerDutchTag.classList.toggle('hidden', callerSeat !== me);

    // Stage Callout
    this.renderOnlineStageCallout(state, roomMeta, localUi, liveSeats);

    // Opponents panels (1..3 clockwise)
    this.el.opponentsGrid.innerHTML = '';
    opponents.forEach((oppSeat) => {
      const deckColor = this.getOnlineDeckColor(oppSeat, me, seatOrder);
      const panel = document.createElement('div');
      panel.className = 'opponent-panel';
      if (state.phase === 'playing' && turnSeat === oppSeat && state.subphase !== 'final_burn') {
        panel.classList.add('is-active-turn');
      }
      if (!presentSet.has(oppSeat)) {
        panel.classList.add('is-offline');
      }

      const header = document.createElement('div');
      header.className = 'zone-header';
      const title = document.createElement('div');
      title.className = 'zone-title';

      const dot = document.createElement('span');
      dot.className = `dot dot-${deckColor}`;
      const nameSpan = document.createElement('span');
      nameSpan.textContent = getName(oppSeat);
      title.append(dot, nameSpan);

      if (oppSeat === roomMeta.hostSeat) {
        const hTag = document.createElement('span');
        hTag.className = 'pill-tag pill-host';
        hTag.textContent = '👑';
        title.appendChild(hTag);
      }

      if (state.phase === 'peek' && state.peekReady?.[oppSeat]) {
        const rTag = document.createElement('span');
        rTag.className = 'pill-tag pill-ready';
        rTag.textContent = 'Gotowy ✓';
        title.appendChild(rTag);
      } else if (!presentSet.has(oppSeat)) {
        const offTag = document.createElement('span');
        offTag.className = 'pill-tag';
        offTag.textContent = 'Offline';
        title.appendChild(offTag);
      }

      if (callerSeat === oppSeat) {
        const dTag = document.createElement('span');
        dTag.className = `dutch-lock-tag${state.chaosMode ? ' is-chaos-open' : ''}`;
        dTag.textContent = lockText;
        title.appendChild(dTag);
      }

      header.appendChild(title);
      const slotsRow = document.createElement('div');
      slotsRow.className = 'slots-row bot-slots-row';
      panel.append(header, slotsRow);
      this.el.opponentsGrid.appendChild(panel);

      this.renderOnlineSeatCards(state, roomMeta, localUi, oppSeat, deckColor, slotsRow);
    });

    // Local player cards
    this.renderOnlineSeatCards(state, roomMeta, localUi, me, 'red', this.el.playerSlots);

    // Center piles & floating held card
    this.renderOnlineCenterAndHeld(state, roomMeta, seatOrder);

    // Corner buttons
    const canCallDutch =
      state.phase === 'playing' &&
      myTurn &&
      state.subphase === 'choose' &&
      !callerSeat;
    this.el.btnCallDutch.classList.toggle('hidden', !canCallDutch);
    this.el.btnShowSummary.classList.toggle('hidden', state.phase !== 'round_over');
  }

  renderOnlineStageCallout(state, roomMeta, localUi, liveSeats) {
    this.el.stageCalloutActions.innerHTML = '';
    const me = Number(roomMeta.me);
    const myHand = toArr(state.hands?.[me]);
    const myTurn = state.phase === 'playing' && Number(state.turn) === me;

    if (state.phase === 'peek') {
      this.el.stageCallout.classList.remove('hidden');
      const myPeeked = toArr(state.peekIndices?.[me]);
      const needed = Math.min(2, myHand.length);
      const amReady = Boolean(state.peekReady?.[me]);

      if (amReady) {
        const readyCount = liveSeats.filter((s) => Boolean(state.peekReady?.[s])).length;
        this.el.stageCalloutTitle.textContent = `Czekanie na graczy (${readyCount}/${liveSeats.length})…`;
      } else if (myPeeked.length < needed) {
        const rem = needed - myPeeked.length;
        this.el.stageCalloutTitle.textContent = `Odkryj ${rem} ${rem === 1 ? 'kartę' : 'karty'} na start`;
      } else {
        this.el.stageCalloutTitle.textContent = 'Zapamiętaj karty';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-gold btn-sm';
        btn.textContent = 'Gotowy!';
        btn.addEventListener('click', () => this.handlers.onFinishInitialPeek());
        this.el.stageCalloutActions.appendChild(btn);
      }
      return;
    }

    if (state.phase === 'playing' && state.subphase === 'final_burn') {
      this.el.stageCallout.classList.remove('hidden');
      const voted = Boolean(state.finalBurnReady?.[me]);
      if (voted) {
        const readyCount = liveSeats.filter((s) => Boolean(state.finalBurnReady?.[s])).length;
        this.el.stageCalloutTitle.textContent = `Odsłanianie kart (${readyCount}/${liveSeats.length})…`;
      } else {
        this.el.stageCalloutTitle.textContent = 'Ostatnia chwila na zrzut par';
        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.className = 'btn btn-gold btn-sm';
        doneBtn.textContent = 'Odkryj karty';
        doneBtn.addEventListener('click', () => this.handlers.onFinishFinalBurn());
        this.el.stageCalloutActions.appendChild(doneBtn);
      }
      return;
    }

    if (myTurn) {
      if (state.subphase === 'power_queen') {
        this.el.stageCallout.classList.remove('hidden');
        this.el.stageCalloutTitle.textContent = 'Możesz podejrzeć jedną kartę';
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn btn-ghost btn-sm';
        skip.textContent = 'Pomiń';
        skip.addEventListener('click', () => this.handlers.onSkipPower());
        this.el.stageCalloutActions.appendChild(skip);
        return;
      }

      if (state.subphase === 'power_jack') {
        this.el.stageCallout.classList.remove('hidden');
        const pick = localUi.jackFirstPick;
        if (!pick) {
          this.el.stageCalloutTitle.textContent = 'Wybierz dwie karty do zamiany';
        } else if (pick.seat === me) {
          this.el.stageCalloutTitle.textContent = 'Wybierz kartę innego gracza';
        } else {
          this.el.stageCalloutTitle.textContent = 'Wybierz drugą kartę innego gracza';
        }
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn btn-ghost btn-sm';
        skip.textContent = 'Pomiń';
        skip.addEventListener('click', () => this.handlers.onSkipPower());
        this.el.stageCalloutActions.appendChild(skip);
        return;
      }
    }

    this.el.stageCallout.classList.add('hidden');
  }

  renderOnlineSeatCards(state, roomMeta, localUi, seat, deckColor, container) {
    container.innerHTML = '';
    const me = Number(roomMeta.me);
    const isMe = seat === me;
    const handIds = toArr(state.hands?.[seat]);
    const myTurn = state.phase === 'playing' && Number(state.turn) === me;
    const discIds = toArr(state.discard);
    const powerBusy =
      state.subphase === 'power_queen' ||
      state.subphase === 'power_queen_view' ||
      state.subphase === 'power_jack';
    const meHolding =
      myTurn && (state.subphase === 'drawn_deck' || state.subphase === 'take_discard');
    const canDragBurnNow =
      isMe &&
      state.phase === 'playing' &&
      discIds.length > 0 &&
      handIds.length > 0 &&
      !powerBusy &&
      !meHolding;

    const myPeekIndices = isMe ? toArr(state.peekIndices?.[me]).map(Number) : [];
    const neededInitial = Math.min(2, handIds.length);
    const seatLockedByDutch =
      !state.chaosMode && Number(state.dutchCaller) === seat;

    handIds.forEach((cardId, idx) => {
      const card = cardFromId(cardId);
      if (!card) return;

      const slotKey = `${seat}:${idx}`;
      const box = document.createElement('div');
      box.className = 'card-slot';
      box.dataset.slotBox = slotKey;
      if (this.arrivingKeys.has(slotKey)) {
        box.classList.add('is-arriving');
      }
      if (
        state.phase === 'playing' &&
        state.subphase === 'power_queen_view' &&
        Number(state.queenTarget?.targetSeat) === seat &&
        Number(state.queenTarget?.targetIndex) === idx
      ) {
        box.classList.add('is-queen-lifted');
      }
      if (isMe) {
        box.dataset.playerSlot = String(idx);
      }

      const flashClass = this.slotFlashes.get(slotKey) || null;
      const isChosenInitialPeek =
        isMe && state.phase === 'peek' && !state.peekReady?.[me] && myPeekIndices.includes(idx);
      const isWrongReveal =
        this.tempWrongReveal?.side === String(seat) && this.tempWrongReveal?.index === idx;
      const isRoundOver = state.phase === 'round_over';

      if (isChosenInitialPeek || isWrongReveal || isRoundOver) {
        const cardEl = this.createPlayingCard(card, {
          peeked: isChosenInitialPeek,
          wrongReveal: isWrongReveal,
          flashClass,
          showPoints: isRoundOver,
          disabled: true,
        });
        box.appendChild(cardEl);
        container.appendChild(box);
        return;
      }

      let interactive = false;
      let draggableBurn = false;
      let powerTarget = false;
      let selectedJack = false;

      if (
        isMe &&
        state.phase === 'peek' &&
        !state.peekReady?.[me] &&
        myPeekIndices.length < neededInitial
      ) {
        interactive = true;
        powerTarget = true;
      } else {
        if (canDragBurnNow) {
          draggableBurn = true;
        }
        if (myTurn) {
          if (isMe && (state.subphase === 'drawn_deck' || state.subphase === 'take_discard')) {
            interactive = true;
          } else if (state.subphase === 'power_queen') {
            interactive = true;
            powerTarget = true;
          } else if (state.subphase === 'power_jack' && !seatLockedByDutch) {
            const pick = localUi.jackFirstPick;
            selectedJack = Boolean(pick && pick.seat === seat && pick.index === idx);
            const canPickThisSeat = !pick || pick.seat !== seat || selectedJack;
            if (canPickThisSeat) {
              interactive = true;
              powerTarget = !selectedJack;
            }
          }
        }
      }

      const backEl = this.createFaceDownCard(deckColor, {
        interactive,
        draggableBurn,
        powerTarget,
        selectedJack,
        flashClass,
      });
      backEl.dataset.slotIndex = String(idx);

      if (draggableBurn) {
        backEl.addEventListener('pointerdown', (e) =>
          this.startCardDrag(
            e,
            { sourceType: 'player_burn', card, slotIndex: idx },
            backEl
          )
        );
      }

      if (interactive) {
        backEl.addEventListener('click', () => {
          if (Date.now() < this.suppressClickUntil) return;
          this.handlers.onSlotClick(seat, idx);
        });
      }

      box.appendChild(backEl);
      container.appendChild(box);
    });
  }

  renderOnlineCenterAndHeld(state, roomMeta, seatOrder) {
    const me = Number(roomMeta.me);
    const turnSeat = Number(state.turn);
    const myTurn = state.phase === 'playing' && turnSeat === me;

    const isPowerActive =
      state.phase === 'playing' &&
      (state.subphase === 'power_queen' ||
        state.subphase === 'power_queen_view' ||
        state.subphase === 'power_jack');

    const heldId =
      state.subphase === 'drawn_deck'
        ? state.drawnCard
        : state.subphase === 'take_discard'
          ? state.heldDiscardCard
          : null;
    const heldCard = cardFromId(heldId);
    const isHolding =
      state.phase === 'playing' &&
      (state.subphase === 'drawn_deck' || state.subphase === 'take_discard') &&
      Boolean(heldCard);

    this.el.centerPiles.classList.toggle('is-receded', isHolding && myTurn);
    this.el.centerPiles.classList.toggle('is-dimmed-for-power', isPowerActive);

    const deckIds = toArr(state.deck);
    const discIds = toArr(state.discard);
    const canDrawDeck = myTurn && state.subphase === 'choose';
    this.el.drawPileBtn.disabled = !canDrawDeck;
    this.el.drawPileBtn.classList.toggle('is-invited', canDrawDeck);
    this.el.drawCountBadge.textContent = String(deckIds.length);

    const recentDiscards = discIds
      .slice(-4)
      .map((id) => cardFromId(id))
      .filter(Boolean);
    this.renderDiscardStack(
      recentDiscards,
      myTurn && state.subphase === 'choose',
      myTurn && state.subphase === 'drawn_deck'
    );

    this.el.heldCardMount.innerHTML = '';
    this.el.heldActions.innerHTML = '';

    if (!isHolding) {
      this.el.heldCardStage.classList.add('hidden');
      this.el.heldCardStage.classList.remove('is-bot-holding');
      return;
    }

    this.el.heldCardStage.classList.remove('hidden');

    if (!myTurn) {
      this.el.heldCardStage.classList.add('is-bot-holding');
      // If opponent picked up the face-up discard card, everyone knows it; if drawn from deck, show their deck back!
      const oppEl =
        state.subphase === 'take_discard'
          ? this.createPlayingCard(heldCard, { showPoints: false, disabled: true })
          : this.createFaceDownCard(this.getOnlineDeckColor(turnSeat, me, seatOrder), {
              interactive: false,
            });
      if (this.arrivingKeys.has('held')) oppEl.classList.add('is-arriving-card');
      this.el.heldCardMount.appendChild(oppEl);
      return;
    }

    this.el.heldCardStage.classList.remove('is-bot-holding');
    const fromDeck = state.subphase === 'drawn_deck';
    const cardEl = this.createPlayingCard(heldCard, { showPoints: false });
    if (this.arrivingKeys.has('held')) {
      cardEl.classList.add('is-arriving-card');
    }

    cardEl.addEventListener('pointerdown', (e) =>
      this.startCardDrag(
        e,
        { sourceType: fromDeck ? 'held_deck' : 'held_discard', card: heldCard },
        cardEl
      )
    );
    this.el.heldCardMount.appendChild(cardEl);

    if (fromDeck) {
      const dropBtn = document.createElement('button');
      dropBtn.type = 'button';
      dropBtn.className = heldCard.power ? 'btn btn-gold btn-sm' : 'btn btn-accent btn-sm';
      dropBtn.textContent = 'Odrzuć';
      dropBtn.addEventListener('click', () => this.handlers.onDiscardDrawnClick());
      this.el.heldActions.appendChild(dropBtn);
    } else {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'btn btn-ghost btn-sm';
      backBtn.textContent = 'Odłóż';
      backBtn.addEventListener('click', () => this.handlers.onCancelHeldDiscard());
      this.el.heldActions.appendChild(backBtn);
    }
  }

  /* =====================================================
     Start Menu, Online Entry, Waiting Room & End Modals
     ===================================================== */
  updateBestScoreDisplay(bestPts, diffLabel, cardCount) {
    if (bestPts !== null && bestPts !== undefined) {
      this.el.bestScoreLabel.textContent = `Rekord (${diffLabel}, ${cardCount} kart): ${bestPts} pkt`;
    } else {
      this.el.bestScoreLabel.textContent = '';
    }
  }

  setStartSubpanel(mode = 'mode') {
    const showBot = mode === 'bot';
    this.el.menuMode.classList.toggle('hidden', showBot);
    this.el.menuBot.classList.toggle('hidden', !showBot);
  }

  showStartModal(subpanel = 'mode') {
    this.setStartSubpanel(subpanel);
    this.el.startOverlay.classList.remove('hidden');
    this.el.onlineEntryOverlay.classList.add('hidden');
    this.el.roomWaitingOverlay.classList.add('hidden');
    this.el.endOverlay.classList.add('hidden');
    this.el.rulesOverlay.classList.add('hidden');
  }

  hideStartModal() {
    this.el.startOverlay.classList.add('hidden');
  }

  setOnlineEntryModal({ open, needsConfig = false, status = '' }) {
    if (!open) {
      this.el.onlineEntryOverlay.classList.add('hidden');
      return;
    }
    this.el.startOverlay.classList.add('hidden');
    this.el.roomWaitingOverlay.classList.add('hidden');
    this.el.onlineEntryOverlay.classList.remove('hidden');
    if (status) {
      this.el.lobbyStatus.textContent = status;
    }
    if (needsConfig) {
      this.el.firebaseSetupBox.classList.remove('hidden');
    }
  }

  renderWaitingRoom(roomMeta) {
    if (!roomMeta.active || (roomMeta.state && roomMeta.state.status === 'active')) {
      this.el.roomWaitingOverlay.classList.add('hidden');
      return;
    }

    this.el.startOverlay.classList.add('hidden');
    this.el.onlineEntryOverlay.classList.add('hidden');
    this.el.endOverlay.classList.add('hidden');
    this.el.roomWaitingOverlay.classList.remove('hidden');

    this.el.waitingRoomCode.textContent = roomMeta.room || '----';
    const present = roomMeta.presentSeats || [];
    this.el.waitingCountBadge.textContent = `${present.length} / ${MAX_PLAYERS}`;

    // 4-slot player roster
    this.el.waitingPlayersList.innerHTML = '';
    const dotColors = ['red', 'blue', 'purple', 'slate'];
    for (let s = 1; s <= MAX_PLAYERS; s++) {
      const card = document.createElement('div');
      const occupied = present.includes(s);
      card.className = `waiting-seat-card${occupied ? '' : ' is-empty'}${
        s === roomMeta.me ? ' is-me' : ''
      }`;

      if (occupied) {
        const left = document.createElement('div');
        left.className = 'waiting-seat-left';
        const dot = document.createElement('span');
        const c = s === roomMeta.me ? 'red' : dotColors[s % dotColors.length];
        dot.className = `dot dot-${c === 'red' ? 'player' : c}`;
        const nm = document.createElement('span');
        nm.className = 'waiting-seat-name';
        const rawName = roomMeta.playerNames?.[s] || `Gracz ${s}`;
        nm.textContent = s === roomMeta.me ? `${rawName} (Ty)` : rawName;
        left.append(dot, nm);
        card.appendChild(left);

        if (s === roomMeta.hostSeat) {
          const badge = document.createElement('span');
          badge.className = 'pill-tag pill-host';
          badge.textContent = '👑 Host';
          card.appendChild(badge);
        }
      } else {
        card.textContent = `Miejsce ${s} — wolne…`;
      }

      this.el.waitingPlayersList.appendChild(card);
    }

    // Room settings sync
    const cfg = roomMeta.settings || { cardCount: 4, chaosMode: false, matchFormat: 'single' };
    this.el.waitingSettingsBox.classList.toggle('is-readonly', !roomMeta.isHost);
    this.el.waitingHostHint.textContent = roomMeta.isHost
      ? 'Ty wybierasz zasady stołu'
      : 'Ustawienia wybiera host';

    document.querySelectorAll('#room-count-grid .diff-btn').forEach((btn) => {
      btn.classList.toggle('selected', Number(btn.dataset.count) === Number(cfg.cardCount));
    });
    document.querySelectorAll('#room-chaos-grid .diff-btn').forEach((btn) => {
      const isChaos = btn.dataset.chaos === 'on';
      btn.classList.toggle('selected', isChaos === Boolean(cfg.chaosMode));
    });
    document.querySelectorAll('#room-format-grid .diff-btn').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.format === cfg.matchFormat);
    });

    // Host start button vs Guest waiting note
    if (roomMeta.isHost) {
      this.el.btnHostStart.classList.remove('hidden');
      this.el.waitingGuestNote.classList.add('hidden');
      const enough = present.length >= MIN_PLAYERS;
      this.el.btnHostStart.disabled = !enough;
      this.el.btnHostStart.textContent = enough
        ? `Rozpocznij grę! (${present.length} graczy)`
        : 'Czekanie na min. 2. gracza…';
    } else {
      this.el.btnHostStart.classList.add('hidden');
      this.el.waitingGuestNote.classList.remove('hidden');
    }
  }

  showRulesModal() {
    this.el.rulesOverlay.classList.remove('hidden');
  }

  hideRulesModal() {
    this.el.rulesOverlay.classList.add('hidden');
  }

  showEndModal(game, bestPts) {
    const res = game.lastRoundResult;
    if (!res) return;
    const diffCfg = BOT_CONFIGS[game.difficulty] || BOT_CONFIGS.medium;

    this.el.btnReturnRoomLobby.classList.add('hidden');
    this.el.btnNextRound.disabled = false;
    this.el.btnBackMenu.textContent = 'Menu';

    const isMatch = res.matchFormat === 'match50';
    const finalWinner = isMatch && res.matchOver ? res.matchWinner : res.roundWinner;

    if (isMatch && res.matchOver) {
      if (finalWinner === 'player') {
        this.el.endEmoji.textContent = '♛';
        this.el.endTitle.textContent = 'Wygrałeś mecz!';
        this.el.endSubtitle.textContent = `Wynik końcowy: ${res.matchScores.player} : ${res.matchScores.bot} pkt`;
        this.launchConfetti();
      } else if (finalWinner === 'bot') {
        this.el.endEmoji.textContent = '♠';
        this.el.endTitle.textContent = 'Bot wygrywa mecz!';
        this.el.endSubtitle.textContent = `Wynik końcowy: ${res.matchScores.player} : ${res.matchScores.bot} pkt`;
      } else {
        this.el.endEmoji.textContent = '♦';
        this.el.endTitle.textContent = 'Remis w meczu!';
        this.el.endSubtitle.textContent = `Po ${res.matchScores.player} pkt.`;
      }
    } else {
      if (res.roundWinner === 'player') {
        this.el.endEmoji.textContent = '♛';
        this.el.endTitle.textContent = isMatch ? `Runda ${res.roundNumber} dla Ciebie!` : 'Wygrałeś!';
        let note = `Pokonałeś bota (${diffCfg.label}).`;
        if (res.endReason === 'empty_hand' && res.actor === 'player') {
          note = 'Pozbyłeś się wszystkich kart — 0 pkt!';
        } else if (res.failedDutchSide === 'bot') {
          note = 'Przebiłeś wywołanie DUTCH bota!';
        }
        this.el.endSubtitle.textContent = note;
        if (!isMatch) this.launchConfetti();
      } else if (res.roundWinner === 'bot') {
        this.el.endEmoji.textContent = '♠';
        this.el.endTitle.textContent = isMatch ? `Runda ${res.roundNumber} dla bota` : 'Bot wygrał!';
        this.el.endSubtitle.textContent =
          res.failedDutchSide === 'player'
            ? 'Bot miał mniej punktów po Twoim DUTCH.'
            : `Bot (${diffCfg.label}) miał mniej punktów.`;
      } else {
        this.el.endEmoji.textContent = '♦';
        this.el.endTitle.textContent = 'Remis!';
        this.el.endSubtitle.textContent = `Oboje macie po ${res.playerAdded} pkt.`;
      }
    }

    this.el.revealSummary.innerHTML = '';
    this.el.revealSummary.appendChild(this.buildRevealRow('Ty', game.slots.player));
    this.el.revealSummary.appendChild(this.buildRevealRow('Bot', game.slots.bot));

    this.el.statPLabel.textContent = res.playerPenalty > 0 ? 'Twoje pkt (+5 kara)' : 'Twoje punkty';
    this.el.statPPts.textContent = `${res.playerAdded} pkt`;
    this.el.statBLabel.textContent = res.botPenalty > 0 ? 'Punkty bota (+5 kara)' : 'Punkty bota';
    this.el.statBPts.textContent = `${res.botAdded} pkt`;
    this.el.statBurns.textContent = `${game.stats.playerBurns} / ${game.stats.playerPenalties}`;

    if (isMatch) {
      this.el.statMatchLabel.textContent = `Suma (do ${MATCH_TARGET_POINTS})`;
      this.el.statMatch.textContent = `${res.matchScores.player} : ${res.matchScores.bot}`;
    } else {
      this.el.statMatchLabel.textContent = 'Rekord';
      this.el.statMatch.textContent =
        bestPts !== null && bestPts !== undefined ? `${bestPts} pkt` : '—';
    }

    this.el.btnNextRound.textContent =
      isMatch && !res.matchOver ? `Runda ${res.roundNumber + 1}` : 'Zagraj ponownie';

    this.el.endOverlay.classList.remove('hidden');
  }

  showOnlineEndModal(state, roomMeta) {
    const res = state?.result;
    if (!res) return;

    const me = Number(roomMeta.me);
    const seats = toArr(state.seatOrder).map(Number);
    const getName = (s) => (s === me ? 'Ty' : roomMeta.playerNames?.[s] || `Gracz ${s}`);

    const isMatch = res.matchFormat === 'match50';
    const winners = toArr(isMatch && res.matchOver ? res.matchWinners : res.roundWinners).map(
      Number
    );
    const iWon = winners.includes(me);
    const isTie = winners.length > 1;

    if (iWon) {
      this.el.endEmoji.textContent = '♛';
      this.el.endTitle.textContent =
        isTie
          ? 'Wspólne zwycięstwo!'
          : isMatch && res.matchOver
            ? 'Wygrałeś mecz!'
            : isMatch
              ? `Runda ${res.roundNumber} dla Ciebie!`
              : 'Wygrałeś rozdanie!';
      this.launchConfetti();
    } else {
      const winnerNames = winners.map((s) => roomMeta.playerNames?.[s] || `Gracz ${s}`).join(', ');
      this.el.endEmoji.textContent = '♠';
      this.el.endTitle.textContent =
        isMatch && res.matchOver ? `Mecz wygrywa ${winnerNames}!` : `Wygrywa ${winnerNames}!`;
    }

    if (res.endReason === 'opponent_left') {
      this.el.endSubtitle.textContent = 'Pozostali gracze opuścili pokój.';
    } else if (res.endReason === 'empty_hand') {
      this.el.endSubtitle.textContent = `${getName(res.actorSeat)} pozbył(a) się wszystkich kart (0 pkt)!`;
    } else if (res.failedDutchSeat) {
      this.el.endSubtitle.textContent = `Przebito wywołanie DUTCH gracza: ${getName(res.failedDutchSeat)}!`;
    } else {
      this.el.endSubtitle.textContent = isMatch
        ? `Runda ${res.roundNumber} · Mecz do ${MATCH_TARGET_POINTS} pkt`
        : `Rozdanie na ${seats.length} graczy`;
    }

    // Ranked reveal standings (sorted by round points, or match score when matchOver)
    const sortedSeats = [...seats].sort((a, b) => {
      if (isMatch && res.matchOver) {
        return (Number(res.matchScores?.[a]) || 0) - (Number(res.matchScores?.[b]) || 0);
      }
      return (Number(res.addedPoints?.[a]) || 0) - (Number(res.addedPoints?.[b]) || 0);
    });

    this.el.revealSummary.innerHTML = '';
    sortedSeats.forEach((s, idx) => {
      const cards = toArr(state.hands?.[s])
        .map((id) => cardFromId(id))
        .filter(Boolean);
      const pts = Number(res.addedPoints?.[s]) || 0;
      const pen = Number(res.penalties?.[s]) || 0;
      const tot = Number(res.matchScores?.[s]) || 0;
      const ptsText = isMatch
        ? `${pts} pkt${pen ? ' (+5)' : ''} · Σ ${tot}`
        : `${pts} pkt`;
      const row = this.buildRevealRow(
        `${getName(s)} — ${ptsText}`,
        cards,
        idx + 1,
        winners.includes(s)
      );
      this.el.revealSummary.appendChild(row);
    });

    const myRank = sortedSeats.indexOf(me) + 1;
    const myAdded = Number(res.addedPoints?.[me]) || 0;
    const myStats = state.stats?.[me] || { burns: 0, penalties: 0 };

    this.el.statPLabel.textContent = 'Twoje miejsce';
    this.el.statPPts.textContent = `${myRank}. / ${seats.length}`;
    this.el.statBLabel.textContent = 'Twoje punkty';
    this.el.statBPts.textContent = `${myAdded} pkt`;
    this.el.statBurns.textContent = `${Number(myStats.burns) || 0} / ${Number(myStats.penalties) || 0}`;
    this.el.statMatchLabel.textContent = isMatch ? `Suma (do ${MATCH_TARGET_POINTS})` : 'Pokój';
    this.el.statMatch.textContent = isMatch
      ? `${Number(res.matchScores?.[me]) || 0} pkt`
      : roomMeta.room || '—';

    this.el.btnBackMenu.textContent = 'Opuść pokój';

    if (roomMeta.isHost) {
      this.el.btnNextRound.disabled = false;
      this.el.btnNextRound.textContent =
        isMatch && !res.matchOver
          ? `Rozdaj rundę ${res.roundNumber + 1}!`
          : 'Zagrajcie jeszcze raz!';
      this.el.btnReturnRoomLobby.classList.remove('hidden');
    } else {
      this.el.btnNextRound.disabled = true;
      this.el.btnNextRound.textContent = 'Czekanie na decyzję hosta…';
      this.el.btnReturnRoomLobby.classList.add('hidden');
    }

    this.el.endOverlay.classList.remove('hidden');
  }

  buildRevealRow(title, slots, rankNum = null, isWinner = false) {
    const row = document.createElement('div');
    row.className = 'reveal-hand-row';

    const who = document.createElement('span');
    who.className = 'reveal-hand-who';
    if (rankNum !== null) {
      const badge = document.createElement('span');
      badge.className = `reveal-rank-badge${isWinner ? ' is-winner' : ''}`;
      badge.textContent = `${rankNum}.`;
      who.appendChild(badge);
    }
    who.appendChild(document.createTextNode(title));
    row.appendChild(who);

    const wrap = document.createElement('div');
    wrap.className = 'reveal-mini-cards';

    const active = (slots || []).filter(Boolean);
    if (active.length === 0) {
      const zero = document.createElement('span');
      zero.className = 'reveal-mini-empty';
      zero.textContent = '0 kart (0 pkt!)';
      wrap.appendChild(zero);
    } else {
      for (const c of active) {
        const chip = document.createElement('span');
        chip.className = `reveal-mini-card ${c.color}`;
        chip.textContent = `${c.rank}${c.symbol} (${c.points})`;
        wrap.appendChild(chip);
      }
    }

    row.appendChild(wrap);
    return row;
  }

  hideEndModal() {
    this.el.endOverlay.classList.add('hidden');
  }

  launchConfetti() {
    const colors = ['#ecd08b', '#fdfbf6', '#be1e2d', '#45c486', '#20447c'];
    this.el.confetti.innerHTML = '';
    for (let i = 0; i < 48; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDuration = `${2.2 + Math.random() * 2.1}s`;
      piece.style.animationDelay = `${Math.random() * 0.45}s`;
      piece.style.transform = `rotate(${Math.random() * 360}deg)`;
      this.el.confetti.appendChild(piece);
    }
    setTimeout(() => {
      this.el.confetti.innerHTML = '';
    }, 4800);
  }
}
