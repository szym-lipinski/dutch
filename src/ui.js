import { BOT_CONFIGS } from './bot.js';
import { MATCH_TARGET_POINTS } from './game.js';

export class DutchUI {
  constructor(handlers) {
    this.handlers = handlers;
    this.el = {
      board: document.getElementById('board'),
      tableSurface: document.getElementById('table-surface'),
      fxLayer: document.getElementById('fx-layer'),
      dutchBanner: document.getElementById('dutch-banner'),
      dutchBannerSub: document.getElementById('dutch-banner-sub'),
      confetti: document.getElementById('confetti-layer'),

      chaosTopbarBadge: document.getElementById('chaos-topbar-badge'),
      pillPlayer: document.getElementById('pill-player'),
      pillBot: document.getElementById('pill-bot'),
      playerScore: document.getElementById('player-score'),
      botScore: document.getElementById('bot-score'),
      turnIndicator: document.getElementById('turn-indicator'),

      botDiffBadge: document.getElementById('bot-difficulty-badge'),
      botDutchTag: document.getElementById('bot-dutch-tag'),
      playerDutchTag: document.getElementById('player-dutch-tag'),
      botStatus: document.getElementById('bot-status'),
      botSlots: document.getElementById('bot-slots'),
      playerSlots: document.getElementById('player-slots'),

      tableCaption: document.getElementById('table-caption'),
      toast: document.getElementById('toast-banner'),

      stageCallout: document.getElementById('stage-callout'),
      stageCalloutTitle: document.getElementById('stage-callout-title'),
      stageCalloutSub: document.getElementById('stage-callout-sub'),
      stageCalloutActions: document.getElementById('stage-callout-actions'),

      centerPiles: document.getElementById('center-piles'),
      drawPileBtn: document.getElementById('draw-pile-btn'),
      drawCountBadge: document.getElementById('draw-count-badge'),
      drawPileCaption: document.getElementById('draw-pile-caption'),

      discardDropZone: document.getElementById('discard-drop-zone'),
      discardPileMount: document.getElementById('discard-pile-mount'),
      discardPileCaption: document.getElementById('discard-pile-caption'),
      burnDropHint: document.getElementById('burn-drop-hint'),

      heldCardStage: document.getElementById('held-card-stage'),
      heldEyebrow: document.getElementById('held-eyebrow'),
      heldCardMount: document.getElementById('held-card-mount'),
      heldDesc: document.getElementById('held-desc'),
      heldActions: document.getElementById('held-actions'),

      actionPrompt: document.getElementById('action-prompt'),
      btnPeekReady: document.getElementById('btn-peek-ready'),
      btnCallDutch: document.getElementById('btn-call-dutch'),
      btnShowSummary: document.getElementById('btn-show-summary'),

      btnSound: document.getElementById('btn-sound'),
      btnRules: document.getElementById('btn-rules'),
      btnRestart: document.getElementById('btn-restart'),

      startOverlay: document.getElementById('start-overlay'),
      bestScoreLabel: document.getElementById('best-score-label'),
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
    };

    this.toastTimer = null;
    this.bannerTimer = null;
    this.slotFlashes = new Map(); // "side:index" -> className
    this.arrivingKeys = new Set(); // "player:0", "bot:2", "held", "discard"
    this.arrivingTimers = new Map();
    this.tempWrongReveal = null; // { side, index, card }
    this.pointerDrag = null;
    this.suppressClickUntil = 0;

    this.el.drawPileBtn.addEventListener('click', () => this.handlers.onDrawDeckClick());

    window.addEventListener('pointermove', (e) => this.handlePointerMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    window.addEventListener('pointercancel', (e) => this.handlePointerCancel(e));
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

  showToast(message, durationMs = 2300) {
    this.el.toast.textContent = message;
    this.el.toast.classList.add('visible');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.remove('visible');
    }, durationMs);
  }

  setBotStatus(message) {
    this.el.botStatus.textContent = message;
  }

  flashSlot(side, index, className = 'flash-gold', durationMs = 680) {
    const key = `${side}:${index}`;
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

  showTemporaryWrongReveal(side, index, card, durationMs = 1350, onDone = null) {
    this.tempWrongReveal = { side, index, card };
    setTimeout(() => {
      if (
        this.tempWrongReveal &&
        this.tempWrongReveal.side === side &&
        this.tempWrongReveal.index === index
      ) {
        this.tempWrongReveal = null;
        if (onDone) onDone();
      }
    }, durationMs);
  }

  /* =====================================================
     Unified Drag & Drop:
     1) Dragging YOUR face-down card onto the center table / discard pile -> Burn!
     2) Dragging HELD card (or top discard card) onto YOUR face-down slot -> Swap!
     3) Dragging HELD deck card onto discard pile -> Discard!
     ===================================================== */
  startCardDrag(e, dragMeta, sourceEl) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!e.isPrimary) return;
    this.cleanupDrag();
    const rect = sourceEl.getBoundingClientRect();
    this.pointerDrag = {
      pointerId: e.pointerId,
      ...dragMeta, // { sourceType: 'held_deck' | 'held_discard' | 'discard' | 'player_burn', card, slotIndex }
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
    // Generous drop target: anywhere inside the center table surface or discard pile!
    const rt = this.el.tableSurface.getBoundingClientRect();
    return x >= rt.left && x <= rt.right && y >= rt.top && y <= rt.bottom;
  }

  isOverDiscardPile(x, y) {
    const r = this.el.discardPileMount.getBoundingClientRect();
    const pad = 18;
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
          : this.createPlayingCard(d.card, { showPoints: true });
      ghost.classList.add('drag-ghost-card');
      ghost.style.width = `${d.width}px`;
      ghost.style.height = `${d.height}px`;
      this.el.fxLayer.appendChild(ghost);
      d.ghostEl = ghost;

      if (d.sourceType === 'player_burn' && d.sourceEl) {
        d.sourceEl.classList.add('is-being-dragged');
        this.el.discardDropZone.classList.add('is-burn-target');
        this.el.burnDropHint.classList.remove('hidden');
      }
    }

    if (e.cancelable) e.preventDefault();

    if (d.ghostEl) {
      const gx = e.clientX - d.offsetX;
      const gy = e.clientY - d.offsetY;
      d.ghostEl.style.transform = `translate3d(${gx}px, ${gy}px, 0) scale(1.07) rotate(3deg)`;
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

    if (!wasActive) return;

    this.suppressClickUntil = Date.now() + 280;

    if (sourceType === 'player_burn' && dropOnCenter) {
      this.handlers.onBurnSlot(draggedOwnSlot, dropRect);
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
    this.suppressClickUntil = Date.now() + 240;
    this.cleanupDrag();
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
    this.el.burnDropHint.classList.add('hidden');
    this.syncDropHighlights();
  }

  /* =====================================================
     Prominent 3D Card Flight & Deal Animations (Item 5!)
     ===================================================== */
  getSlotElement(side, index) {
    const container = side === 'player' ? this.el.playerSlots : this.el.botSlots;
    return container.querySelector(`[data-slot-box="${side}:${index}"]`);
  }

  getRect(elOrRect) {
    if (!elOrRect) return null;
    if (typeof elOrRect.getBoundingClientRect === 'function') {
      return elOrRect.getBoundingClientRect();
    }
    return elOrRect;
  }

  /**
   * High-visibility 3D flight with mid-air flip (`back` <-> `front`), arched trajectory,
   * scale lift at apex, and destination-reveal timing.
   */
  animate3DFlight({
    from,
    to,
    card = null,
    backColor = 'green', // 'red' | 'blue' | 'green'
    startFace = 'back', // 'back' | 'front'
    endFace = 'back', // 'back' | 'front'
    durationMs = 580,
    delayMs = 0,
    arcY = -36,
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
      frontFace.appendChild(this.createPlayingCard(card, { showPoints: true, disabled: true }));
    } else {
      frontFace.appendChild(this.createFaceDownCard(backColor, { interactive: false }));
    }

    inner.append(backFace, frontFace);
    wrap.appendChild(inner);
    this.el.fxLayer.appendChild(wrap);

    const scaleX = r2.width / r1.width;
    const scaleY = r2.height / r1.height;
    const midX = (r1.left + r2.left) / 2;
    const midY = (r1.top + r2.top) / 2 + arcY;
    const midScaleX = ((1 + scaleX) / 2) * peakScale;
    const midScaleY = ((1 + scaleY) / 2) * peakScale;
    const tiltDeg = r2.left >= r1.left ? 5 : -5;

    const anim = wrap.animate(
      [
        {
          transform: `translate3d(${r1.left}px, ${r1.top}px, 0) scale(1, 1) rotate(0deg)`,
          opacity: 1,
        },
        {
          transform: `translate3d(${midX}px, ${midY}px, 0) scale(${midScaleX}, ${midScaleY}) rotate(${tiltDeg}deg)`,
          opacity: 1,
          offset: 0.46,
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
   * Staggered dealing animation from the center deck to all player & bot slots at round start!
   */
  animateInitialDeal(game) {
    if (this.prefersReducedMotion()) return;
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

    // Render once with arriving masks applied, then launch flights to exact slot rects!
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

  triggerDutchSlam(caller = 'player', chaosMode = false) {
    if (this.el.dutchBanner) {
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      this.el.dutchBanner.classList.remove('hidden', 'is-active', 'is-bot');
      if (caller === 'bot') {
        this.el.dutchBanner.classList.add('is-bot');
        this.el.dutchBannerSub.textContent = chaosMode
          ? '🔥 CHAOS · TWOJA OSTATNIA TURA (WALET DZIAŁA!)'
          : 'BOT ZAWOŁAŁ · TWOJA OSTATNIA TURA!';
      } else {
        this.el.dutchBannerSub.textContent = chaosMode
          ? '🔥 CHAOS · OSTATNIA TURA BOTA (BEZ BLOKADY WALETA!)'
          : 'ZAWOŁAŁEŚ · OSTATNIA TURA BOTA!';
      }
      void this.el.dutchBanner.offsetWidth;
      this.el.dutchBanner.classList.add('is-active');
      this.bannerTimer = setTimeout(() => {
        this.el.dutchBanner.classList.add('hidden');
        this.el.dutchBanner.classList.remove('is-active', 'is-bot');
        this.bannerTimer = null;
      }, 1950);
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

    btn.setAttribute('aria-label', `${card.rank} ${card.suitLabel} (${card.points} pkt)`);

    btn.innerHTML = `
      <span class="card-corner top">
        <span class="card-rank">${card.rank}</span>
        <span class="card-suit-sm">${card.symbol}</span>
      </span>
      <span class="card-center">
        <span class="card-suit-lg">${card.symbol}</span>
      </span>
      <span class="card-corner bottom">
        <span class="card-rank">${card.rank}</span>
        <span class="card-suit-sm">${card.symbol}</span>
      </span>
    `;

    if (opts.showPoints !== false) {
      const pill = document.createElement('span');
      pill.className = 'card-pts-pill';
      if (card.points === 0) pill.classList.add('pts-zero');
      else if (card.points >= 11) pill.classList.add('pts-high');

      let label = `${card.points} pkt`;
      if (opts.showPowerHint && card.power === 'peek') label = '12 pkt · Podgląd';
      else if (opts.showPowerHint && card.power === 'swap') label = '11 pkt · Zamiana';
      else if (card.points === 0) label = '0 pkt ★';

      pill.textContent = label;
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

    const emblem = color === 'red' ? '♥' : color === 'blue' ? '♠' : '♦';
    btn.innerHTML = `<span class="facedown-emblem">${emblem}</span>`;
    return btn;
  }

  /* =====================================================
     Full Board Render
     ===================================================== */
  render(game) {
    const maxSlotsNow = Math.max(
      game.cardCount,
      game.slots.player.length,
      game.slots.bot.length
    );
    document.body.dataset.cardCount = maxSlotsNow >= 7 ? '8' : maxSlotsNow >= 5 ? '6' : '4';

    const diffCfg = BOT_CONFIGS[game.difficulty] || BOT_CONFIGS.medium;
    this.el.botDiffBadge.textContent = diffCfg.label;
    this.el.chaosTopbarBadge.classList.toggle('hidden', !game.chaosMode);

    // Scoreboard pills
    if (game.phase === 'round_over') {
      const pPts = game.getRawPoints('player');
      const bPts = game.getRawPoints('bot');
      this.el.playerScore.textContent =
        game.matchFormat === 'match50'
          ? `${pPts} pkt (Σ ${game.matchScores.player})`
          : `${pPts} pkt`;
      this.el.botScore.textContent =
        game.matchFormat === 'match50'
          ? `${bPts} pkt (Σ ${game.matchScores.bot})`
          : `${bPts} pkt`;
    } else if (game.matchFormat === 'match50') {
      this.el.playerScore.textContent = `${game.matchScores.player}/${MATCH_TARGET_POINTS} pkt`;
      this.el.botScore.textContent = `${game.matchScores.bot}/${MATCH_TARGET_POINTS} pkt`;
    } else {
      const pCount = game.getActiveCardCount('player');
      const bCount = game.getActiveCardCount('bot');
      this.el.playerScore.textContent = `${pCount} ${this.pluralCards(pCount)}`;
      this.el.botScore.textContent = `${bCount} ${this.pluralCards(bCount)}`;
    }

    this.el.pillPlayer.classList.toggle(
      'is-active-turn',
      game.phase === 'playing' && game.turn === 'player'
    );
    this.el.pillBot.classList.toggle(
      'is-active-turn',
      game.phase === 'playing' && game.turn === 'bot'
    );

    // Dutch lock / Chaos tags
    const lockText = game.chaosMode ? '🔥 DUTCH! (bez ochrony)' : '🔒 DUTCH!';
    this.el.playerDutchTag.textContent = lockText;
    this.el.botDutchTag.textContent = lockText;
    this.el.playerDutchTag.classList.toggle('is-chaos-open', game.chaosMode);
    this.el.botDutchTag.classList.toggle('is-chaos-open', game.chaosMode);
    this.el.playerDutchTag.classList.toggle('hidden', game.dutchCaller !== 'player');
    this.el.botDutchTag.classList.toggle('hidden', game.dutchCaller !== 'bot');

    if (game.phase === 'peek') {
      this.el.turnIndicator.textContent = `Odkryj 2 karty (${game.initialPeekIndices.length}/2)`;
      this.el.turnIndicator.classList.remove('is-dutch-alert');
    } else if (game.phase === 'round_over') {
      this.el.turnIndicator.textContent = 'Odkrycie kart';
      this.el.turnIndicator.classList.remove('is-dutch-alert');
    } else if (game.dutchCaller !== null) {
      this.el.turnIndicator.textContent =
        game.turn === 'player' ? 'Twoja ostatnia tura!' : 'Ostatnia tura bota!';
      this.el.turnIndicator.classList.add('is-dutch-alert');
    } else {
      this.el.turnIndicator.textContent = game.turn === 'player' ? 'Twoja tura' : 'Tura bota';
      this.el.turnIndicator.classList.remove('is-dutch-alert');
    }

    const modeSuffix = game.chaosMode ? ' · 🔥 Chaos' : '';
    const formatTag =
      game.matchFormat === 'match50' ? ` · Mecz do ${MATCH_TARGET_POINTS} pkt` : '';
    this.el.tableCaption.textContent = `Stół · Runda ${Math.max(1, game.roundNumber)}${modeSuffix}${formatTag}`;

    this.renderStageCallout(game);
    this.renderSideSlots(game, 'bot');
    this.renderSideSlots(game, 'player');
    this.renderCenterAndHeld(game);
    this.renderActionBar(game);
  }

  /**
   * Prominent callout banner for:
   * - Initial 2-card selection (`phase === 'peek'`)
   * - Queen (`Możesz podejrzeć jedną kartę`)
   * - Jack (`Możesz zamienić jedną swoją kartę z kartą przeciwnika` -> step-by-step!)
   */
  renderStageCallout(game) {
    this.el.stageCalloutActions.innerHTML = '';

    if (game.phase === 'peek') {
      const count = game.initialPeekIndices.length;
      const needed = Math.min(2, game.slots.player.length);
      this.el.stageCallout.classList.remove('hidden');
      if (count < needed) {
        this.el.stageCalloutTitle.textContent =
          count === 0
            ? 'Wybierz 2 swoje karty, które chcesz odkryć na start'
            : 'Wybierz jeszcze 1 swoją kartę do odkrycia';
        this.el.stageCalloutSub.textContent = `Kliknij dowolną ze swoich zakrytych kart poniżej (${count}/${needed})`;
      } else {
        this.el.stageCalloutTitle.textContent = 'Zapamiętaj swoje 2 odkryte karty';
        this.el.stageCalloutSub.textContent = 'Gdy będziesz gotowy, zakryj je i rozpocznij grę';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-gold btn-sm';
        btn.innerHTML = `Gotowe — zakryj i graj! <span class="kbd">Spacja</span>`;
        btn.addEventListener('click', () => this.handlers.onFinishInitialPeek());
        this.el.stageCalloutActions.appendChild(btn);
      }
      return;
    }

    if (game.phase === 'playing' && game.turn === 'player') {
      if (game.subphase === 'power_queen') {
        this.el.stageCallout.classList.remove('hidden');
        this.el.stageCalloutTitle.textContent = '👁 Możesz podejrzeć jedną kartę';
        this.el.stageCalloutSub.textContent =
          'Kliknij jedną dowolną zakrytą kartę (swoją lub przeciwnika)';
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn btn-ghost btn-sm';
        skip.textContent = 'Pomiń';
        skip.addEventListener('click', () => this.handlers.onSkipPower());
        this.el.stageCalloutActions.appendChild(skip);
        return;
      }

      if (game.subphase === 'power_queen_view') {
        this.el.stageCallout.classList.remove('hidden');
        const t = game.peekedQueenTarget;
        const who =
          t?.side === 'player'
            ? `Twoja karta #${t.index + 1}`
            : `Karta przeciwnika #${(t?.index ?? 0) + 1}`;
        this.el.stageCalloutTitle.textContent = `👁 Podglądasz: ${who}`;
        this.el.stageCalloutSub.textContent = 'Zapamiętaj tę kartę i kliknij Gotowe';
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'btn btn-gold btn-sm';
        okBtn.innerHTML = `Gotowe <span class="kbd">Spacja</span>`;
        okBtn.addEventListener('click', () => this.handlers.onConfirmQueenPeek());
        this.el.stageCalloutActions.appendChild(okBtn);
        return;
      }

      if (game.subphase === 'power_jack') {
        this.el.stageCallout.classList.remove('hidden');
        const pSel = game.jackSelection.playerIndex;
        const bSel = game.jackSelection.botIndex;

        if (pSel === null && bSel === null) {
          this.el.stageCalloutTitle.textContent = '⇄ Możesz zamienić dwie karty w ciemno';
          this.el.stageCalloutSub.textContent =
            'Krok 1: wybierz jedną swoją zakrytą kartę (albo kartę przeciwnika)';
        } else if (pSel !== null && bSel === null) {
          this.el.stageCalloutTitle.textContent = `⇄ Wybrano Twoją kartę #${pSel + 1} — teraz wybierz jedną kartę przeciwnika`;
          this.el.stageCalloutSub.textContent =
            'Kliknij zakrytą kartę u góry, aby zamienić je miejscami';
        } else if (pSel === null && bSel !== null) {
          this.el.stageCalloutTitle.textContent = `⇄ Wybrano kartę bota #${bSel + 1} — teraz wybierz jedną swoją kartę`;
          this.el.stageCalloutSub.textContent =
            'Kliknij swoją zakrytą kartę u dołu, aby zamienić je miejscami';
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

  renderSideSlots(game, side) {
    const container = side === 'player' ? this.el.playerSlots : this.el.botSlots;
    container.innerHTML = '';

    const list = game.slots[side] || [];
    const isPlayer = side === 'player';
    const myTurn = game.phase === 'playing' && game.turn === 'player';
    const neededInitial = Math.min(2, game.slots.player.length);

    list.forEach((card, idx) => {
      if (!card) return;

      const slotKey = `${side}:${idx}`;
      const box = document.createElement('div');
      box.className = 'card-slot';
      box.dataset.slotBox = slotKey;
      if (this.arrivingKeys.has(slotKey)) {
        box.classList.add('is-arriving');
      }
      if (isPlayer) {
        box.dataset.playerSlot = String(idx);
      }

      const numBadge = document.createElement('span');
      numBadge.className = 'slot-index-badge';
      numBadge.textContent = String(idx + 1);
      box.appendChild(numBadge);

      const flashClass = this.slotFlashes.get(slotKey) || null;

      // Should this card be shown face-up right now?
      const isChosenInitialPeek =
        isPlayer && game.phase === 'peek' && game.initialPeekIndices.includes(idx);
      const isQueenPeeked =
        game.phase === 'playing' &&
        game.subphase === 'power_queen_view' &&
        game.peekedQueenTarget?.side === side &&
        game.peekedQueenTarget?.index === idx;
      const isWrongReveal =
        this.tempWrongReveal?.side === side && this.tempWrongReveal?.index === idx;
      const isRoundOver = game.phase === 'round_over';

      if (isChosenInitialPeek || isQueenPeeked || isWrongReveal || isRoundOver) {
        const cardEl = this.createPlayingCard(card, {
          peeked: isChosenInitialPeek || isQueenPeeked,
          wrongReveal: isWrongReveal,
          flashClass,
          showPoints: true,
          disabled: true,
        });
        box.appendChild(cardEl);
        container.appendChild(box);
        return;
      }

      // Face-down states:
      let interactive = false;
      let draggableBurn = false;
      let powerTarget = false;
      let selectedJack = false;
      let tagLabel = '';

      if (isPlayer && game.phase === 'peek' && game.initialPeekIndices.length < neededInitial) {
        interactive = true;
        powerTarget = true;
        tagLabel = 'Odkryj';
      } else if (myTurn) {
        if (isPlayer && game.subphase === 'choose' && game.getTopDiscard()) {
          // Player can drag their own face-down card to center to burn!
          draggableBurn = true;
          interactive = true;
        } else if (isPlayer && (game.subphase === 'drawn_deck' || game.subphase === 'take_discard')) {
          interactive = true;
          tagLabel = 'Wymień';
        } else if (game.subphase === 'power_queen') {
          interactive = true;
          powerTarget = true;
          tagLabel = '👁 Podejrzyj';
        } else if (game.subphase === 'power_jack') {
          const pSel = game.jackSelection.playerIndex;
          const bSel = game.jackSelection.botIndex;
          selectedJack = isPlayer ? pSel === idx : bSel === idx;

          // Guide selection clearly: highlight remaining side once one side is chosen!
          const needsThisSide =
            (pSel === null && bSel === null) ||
            (isPlayer && pSel === null) ||
            (!isPlayer && bSel === null);

          interactive = true;
          powerTarget = needsThisSide && !selectedJack;
          if (selectedJack) tagLabel = 'Wybrana ⇄';
          else if (needsThisSide) tagLabel = '⇄ Wybierz';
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
      backEl.setAttribute(
        'aria-label',
        isPlayer ? `Twoja zakryta karta #${idx + 1}` : `Zakryta karta bota #${idx + 1}`
      );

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

      if (tagLabel) {
        const tag = document.createElement('span');
        tag.className = 'slot-action-tag';
        tag.textContent = tagLabel;
        box.appendChild(tag);
      }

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

    // 1) Stockpile (Talia)
    const canDrawDeck =
      game.phase === 'playing' && game.turn === 'player' && game.subphase === 'choose';
    this.el.drawPileBtn.disabled = !canDrawDeck;
    this.el.drawPileBtn.classList.toggle('is-invited', canDrawDeck);
    this.el.drawCountBadge.textContent = String(game.drawPile.length);
    this.el.drawPileCaption.textContent = canDrawDeck ? 'Dobierz z talii (D)' : 'Talia';

    // 2) Discard Pile
    this.el.discardPileMount.innerHTML = '';
    const topDiscard = game.getTopDiscard();
    if (!topDiscard) {
      const ph = document.createElement('div');
      ph.className = 'drawn-placeholder';
      ph.innerHTML = `<span>Stos pusty</span>`;
      this.el.discardPileMount.appendChild(ph);
      this.el.discardPileCaption.textContent = 'Odrzucone';
    } else {
      if (game.discardPile.length > 1) {
        const under = document.createElement('div');
        under.className = 'discard-underlay';
        this.el.discardPileMount.appendChild(under);
      }

      const canPickupDiscard =
        game.phase === 'playing' && game.turn === 'player' && game.subphase === 'choose';
      const canClickDiscardToDropDeckCard =
        game.phase === 'playing' && game.turn === 'player' && game.subphase === 'drawn_deck';

      const topEl = this.createPlayingCard(topDiscard, {
        showPoints: true,
        disabled: !canPickupDiscard && !canClickDiscardToDropDeckCard,
      });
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
        this.el.discardPileCaption.textContent = 'Weź do ręki / zrzuć parę';
      } else if (canClickDiscardToDropDeckCard) {
        topEl.classList.add('is-clickable');
        topEl.addEventListener('click', () => {
          if (Date.now() < this.suppressClickUntil) return;
          this.handlers.onDiscardDrawnClick();
        });
        this.el.discardPileCaption.textContent = 'Kliknij, aby tu odrzucić';
      } else {
        this.el.discardPileCaption.textContent = `Odrzucone (${game.discardPile.length})`;
      }

      this.el.discardPileMount.appendChild(topEl);
    }

    // 3) Foreground "In-Hand" Held Card Stage (Item 7!)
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
      this.el.heldEyebrow.textContent = '🤖 Bot trzyma dobraną kartę';
      const botCardEl = this.createFaceDownCard('blue', { interactive: false });
      if (this.arrivingKeys.has('held')) botCardEl.classList.add('is-arriving-card');
      this.el.heldCardMount.appendChild(botCardEl);
      this.el.heldDesc.textContent = 'Zastanawia się, czy wymienić ją ze swoim układem…';
      return;
    }

    // Player is holding a card in hand!
    this.el.heldCardStage.classList.remove('is-bot-holding');
    const fromDeck = game.subphase === 'drawn_deck';
    this.el.heldEyebrow.textContent = fromDeck
      ? '✋ Trzymasz w ręku (z talii)'
      : '✋ Trzymasz w ręku (ze stosu)';

    const cardEl = this.createPlayingCard(heldCard, {
      showPoints: true,
      showPowerHint: fromDeck,
    });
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
        (heldCard.power === 'peek' && !(game.dutchCaller !== null && game.finalTurnPending)) ||
        (heldCard.power === 'swap' && game.isJackAllowedNow());

      this.el.heldDesc.textContent =
        'Przeciągnij lub kliknij jedną ze swoich kart u dołu, aby ją wymienić.';

      const dropBtn = document.createElement('button');
      dropBtn.type = 'button';
      dropBtn.className = triggersPower ? 'btn btn-gold btn-sm' : 'btn btn-accent btn-sm';
      if (triggersPower) {
        const pLabel = heldCard.power === 'peek' ? '👁 Podgląd' : '⇄ Zamiana';
        dropBtn.innerHTML = `Odrzuć i użyj mocy (${pLabel}) <span class="kbd">Spacja</span>`;
      } else {
        dropBtn.innerHTML = `Odrzuć na środek <span class="kbd">Spacja</span>`;
      }
      dropBtn.addEventListener('click', () => this.handlers.onDiscardDrawnClick());
      this.el.heldActions.appendChild(dropBtn);
    } else {
      this.el.heldDesc.textContent =
        'Wziąłeś kartę ze stosu odrzuconych — wskaż swoją kartę u dołu, na którą chcesz ją wymienić.';

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'btn btn-ghost btn-sm';
      backBtn.innerHTML = `Odłóż z powrotem <span class="kbd">Esc</span>`;
      backBtn.addEventListener('click', () => this.handlers.onCancelHeldDiscard());
      this.el.heldActions.appendChild(backBtn);
    }
  }

  renderActionBar(game) {
    this.el.btnPeekReady.classList.add('hidden');
    this.el.btnCallDutch.classList.add('hidden');
    this.el.btnShowSummary.classList.add('hidden');

    if (game.phase === 'peek') {
      const count = game.initialPeekIndices.length;
      const needed = Math.min(2, game.slots.player.length);
      if (count < needed) {
        this.el.actionPrompt.innerHTML = `Odkryj <strong>${needed - count}</strong> ze swoich zakrytych kart na dole (${count}/${needed})`;
      } else {
        this.el.actionPrompt.innerHTML =
          'Zapamiętaj wybrane 2 karty i kliknij <strong>Gotowe — zakryj i graj!</strong>';
        this.el.btnPeekReady.classList.remove('hidden');
      }
      return;
    }

    if (game.phase === 'round_over') {
      const res = game.lastRoundResult;
      const pPts = res ? res.playerRaw : game.getRawPoints('player');
      const bPts = res ? res.botRaw : game.getRawPoints('bot');
      this.el.actionPrompt.innerHTML = `Karty odkryte! Ty: <strong>${pPts} pkt</strong> · Bot: <strong>${bPts} pkt</strong>`;
      this.el.btnShowSummary.classList.remove('hidden');
      return;
    }

    if (game.turn === 'bot') {
      if (game.dutchCaller === 'player') {
        this.el.actionPrompt.textContent = game.chaosMode
          ? '🔥 Chaos: ostatnia tura bota — uwaga, Walet nadal działa!'
          : 'Ostatnia tura bota (Twoje karty są chronione przed Waletem)…';
      } else {
        this.el.actionPrompt.textContent = 'Tura bota — śledź uważnie ruchy kart na stole…';
      }
      return;
    }

    // Player's turn
    if (game.subphase === 'choose') {
      if (game.dutchCaller === null) {
        this.el.btnCallDutch.classList.remove('hidden');
      }
      if (game.dutchCaller === 'bot') {
        this.el.actionPrompt.innerHTML =
          '<strong>Ostatnia tura!</strong> Dobierz kartę, weź ze stosu albo przeciągnij swoją parę na środek.';
      } else {
        this.el.actionPrompt.innerHTML =
          'Twoja tura: <strong>dobierz kartę</strong>, <strong>przeciągnij swoją kartę na środek</strong> by zrzucić parę, albo zawołaj <strong>DUTCH!</strong>';
      }
      return;
    }

    if (game.subphase === 'drawn_deck' || game.subphase === 'take_discard') {
      this.el.actionPrompt.innerHTML =
        'Masz kartę <strong>w ręku</strong> — kliknij swoją zakrytą kartę u dołu (lub przeciągnij), aby wymienić.';
      return;
    }

    if (
      game.subphase === 'power_queen' ||
      game.subphase === 'power_queen_view' ||
      game.subphase === 'power_jack'
    ) {
      this.el.actionPrompt.innerHTML = 'Wykorzystaj aktywną <strong>moc karty specjalnej</strong> powyżej.';
    }
  }

  pluralCards(n) {
    if (n === 1) return 'karta';
    if (n >= 2 && n <= 4) return 'karty';
    return 'kart';
  }

  /* =====================================================
     Modals
     ===================================================== */
  updateBestScoreDisplay(bestPts, diffLabel, cardCount) {
    if (bestPts !== null && bestPts !== undefined) {
      this.el.bestScoreLabel.textContent = `Najlepszy wynik (${diffLabel}, ${cardCount} kart): ${bestPts} pkt`;
    } else {
      this.el.bestScoreLabel.textContent = 'Gra turowa (bez presji czasu) · Tryb Online w kolejnym kroku';
    }
  }

  showStartModal() {
    this.el.startOverlay.classList.remove('hidden');
    this.el.endOverlay.classList.add('hidden');
    this.el.rulesOverlay.classList.add('hidden');
  }

  hideStartModal() {
    this.el.startOverlay.classList.add('hidden');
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

    const isMatch = res.matchFormat === 'match50';
    const finalWinner = isMatch && res.matchOver ? res.matchWinner : res.roundWinner;

    if (isMatch && res.matchOver) {
      if (finalWinner === 'player') {
        this.el.endEmoji.textContent = '♛';
        this.el.endTitle.textContent = 'Wygrałeś cały mecz!';
        this.el.endSubtitle.textContent = `Pokonałeś bota (${diffCfg.label}) wynikiem ${res.matchScores.player} : ${res.matchScores.bot} pkt!`;
        this.launchConfetti();
      } else if (finalWinner === 'bot') {
        this.el.endEmoji.textContent = '♠';
        this.el.endTitle.textContent = 'Bot wygrywa mecz!';
        this.el.endSubtitle.textContent = `Mecz zakończony wynikiem ${res.matchScores.player} : ${res.matchScores.bot} pkt. Czas na rewanż!`;
      } else {
        this.el.endEmoji.textContent = '♦';
        this.el.endTitle.textContent = 'Remis w meczu!';
        this.el.endSubtitle.textContent = `Oboje zakończyliście z wynikiem ${res.matchScores.player} pkt.`;
      }
    } else {
      if (res.roundWinner === 'player') {
        this.el.endEmoji.textContent = '♛';
        this.el.endTitle.textContent = isMatch ? `Runda ${res.roundNumber} dla Ciebie!` : 'Wygrałeś!';
        let note = `Masz mniej punktów od bota (${diffCfg.label})!`;
        if (res.endReason === 'empty_hand' && res.actor === 'player') {
          note = 'Zrzuciłeś wszystkie swoje karty do zera — perfekcyjne rozdanie!';
        } else if (res.failedDutchSide === 'bot') {
          note = 'Bot wywołał nieudany DUTCH — przebiłeś jego wynik!';
        } else if (res.dutchCaller === 'player') {
          note = 'Udane wywołanie DUTCH!';
        }
        this.el.endSubtitle.textContent = note;
        if (!isMatch) this.launchConfetti();
      } else if (res.roundWinner === 'bot') {
        this.el.endEmoji.textContent = '♠';
        this.el.endTitle.textContent = isMatch ? `Runda ${res.roundNumber} dla bota` : 'Bot wygrał!';
        let note = `Bot (${diffCfg.label}) zebrał w tym rozdaniu mniej punktów.`;
        if (res.failedDutchSide === 'player') {
          note = isMatch
            ? 'Nieudany DUTCH — bot miał mniej punktów (+5 pkt kary w meczu).'
            : 'Nieudany DUTCH — bot miał mniej punktów!';
        } else if (res.dutchCaller === 'bot') {
          note = 'Bot trafił z wywołaniem DUTCH!';
        }
        this.el.endSubtitle.textContent = note;
      } else {
        this.el.endEmoji.textContent = '♦';
        this.el.endTitle.textContent = 'Remis w rozdaniu!';
        this.el.endSubtitle.textContent = `Oboje macie dokładnie po ${res.playerAdded} pkt.`;
      }
    }

    this.el.revealSummary.innerHTML = '';
    this.el.revealSummary.appendChild(this.buildRevealRow('Twoje karty', game.slots.player));
    this.el.revealSummary.appendChild(this.buildRevealRow('Karty bota', game.slots.bot));

    this.el.statPLabel.textContent = res.playerPenalty > 0 ? 'Twoje pkt (+5 kara)' : 'Twoje punkty';
    this.el.statPPts.textContent = `${res.playerAdded} pkt`;
    this.el.statBLabel.textContent = res.botPenalty > 0 ? 'Punkty bota (+5 kara)' : 'Punkty bota';
    this.el.statBPts.textContent = `${res.botAdded} pkt`;
    this.el.statBurns.textContent = `${game.stats.playerBurns} / ${game.stats.playerPenalties}`;

    if (isMatch) {
      this.el.statMatchLabel.textContent = `Suma meczu (do ${MATCH_TARGET_POINTS})`;
      this.el.statMatch.textContent = `${res.matchScores.player} : ${res.matchScores.bot}`;
    } else {
      this.el.statMatchLabel.textContent = 'Twój rekord';
      this.el.statMatch.textContent =
        bestPts !== null && bestPts !== undefined ? `${bestPts} pkt` : '—';
    }

    if (isMatch && !res.matchOver) {
      this.el.btnNextRound.textContent = `Rozdaj rundę ${res.roundNumber + 1}!`;
    } else {
      this.el.btnNextRound.textContent = 'Tak, zagraj rewanż!';
    }

    this.el.endOverlay.classList.remove('hidden');
  }

  buildRevealRow(title, slots) {
    const row = document.createElement('div');
    row.className = 'reveal-hand-row';

    const who = document.createElement('span');
    who.className = 'reveal-hand-who';
    who.textContent = title;
    row.appendChild(who);

    const wrap = document.createElement('div');
    wrap.className = 'reveal-mini-cards';

    const active = (slots || []).filter(Boolean);
    if (active.length === 0) {
      const zero = document.createElement('span');
      zero.className = 'reveal-mini-empty';
      zero.textContent = 'Brak kart (0 pkt!)';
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
