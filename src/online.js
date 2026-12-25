import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js?v=8';
import {
  ALLOWED_CARD_COUNTS,
  createDeck,
  FAILED_DUTCH_PENALTY,
  MATCH_TARGET_POINTS,
  shuffle,
} from './game.js?v=8';

const FIREBASE_APP_URL = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
const FIREBASE_DB_URL = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';

const STALE_MS = 30 * 60 * 1000;
const NICK_STORAGE_KEY = 'dutch_nick';
const CONFIG_OVERRIDE_KEY = 'dutch_firebase_config';
export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 2;

const MASTER_DECK = createDeck();
const CARD_BY_ID = new Map(MASTER_DECK.map((c) => [c.id, c]));

export function cardFromId(id) {
  if (!id) return null;
  const base = CARD_BY_ID.get(id);
  return base ? { ...base } : null;
}

export function toArr(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  return Object.keys(val)
    .sort((a, b) => Number(a) - Number(b))
    .map((k) => val[k])
    .filter((v) => v !== undefined && v !== null);
}

export function cleanNickname(value) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

export function loadSavedNickname() {
  try {
    return cleanNickname(localStorage.getItem(NICK_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function saveNickname(nick) {
  const cleaned = cleanNickname(nick);
  try {
    localStorage.setItem(NICK_STORAGE_KEY, cleaned);
  } catch {
    // Ignore
  }
  return cleaned;
}

/**
 * Parses either JSON (`{"apiKey":"..."}`) OR a raw JS snippet pasted straight
 * from Firebase Console (`const firebaseConfig = { apiKey: "...", ... };`).
 */
export function parseFirebaseConfigInput(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;

  try {
    const parsed = JSON.parse(text);
    if (isFirebaseConfigured(parsed)) return parsed;
  } catch {
    // Fall back to JS object literal key extraction
  }

  const keys = [
    'apiKey',
    'authDomain',
    'databaseURL',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
  ];
  const extracted = {};
  for (const key of keys) {
    const rx = new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`);
    const m = text.match(rx);
    if (m) extracted[key] = m[1].trim();
  }
  return isFirebaseConfigured(extracted) ? extracted : null;
}

export function getEffectiveFirebaseConfig() {
  if (isFirebaseConfigured(firebaseConfig)) {
    return firebaseConfig;
  }
  try {
    const raw = localStorage.getItem(CONFIG_OVERRIDE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isFirebaseConfigured(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return firebaseConfig;
}

export function saveFirebaseConfigOverride(rawOrObj) {
  const cfg =
    typeof rawOrObj === 'string' ? parseFirebaseConfigInput(rawOrObj) : rawOrObj;
  if (!isFirebaseConfigured(cfg)) return false;
  try {
    localStorage.setItem(CONFIG_OVERRIDE_KEY, JSON.stringify(cfg));
    return true;
  } catch {
    return false;
  }
}

function randomRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function nextClockwiseSeat(seatOrder, currentSeat) {
  const arr = toArr(seatOrder).map(Number);
  if (arr.length === 0) return currentSeat;
  const idx = arr.indexOf(Number(currentSeat));
  if (idx === -1) return arr[0];
  return arr[(idx + 1) % arr.length];
}

function isJackAllowedOnline(st, actorSeat) {
  const seats = toArr(st.seatOrder).map(Number);
  const myHand = toArr(st.hands?.[actorSeat]);
  if (myHand.length === 0) return false;

  const unlockedWithCards = seats.filter((s) => {
    if (toArr(st.hands?.[s]).length === 0) return false;
    if (!st.chaosMode && st.dutchCaller && Number(st.dutchCaller) === s) return false;
    return true;
  });

  // Need at least 2 distinct unlocked seats holding >= 1 card!
  return unlockedWithCards.length >= 2;
}

function activateOnlinePower(st, actorSeat, cardId, resumeState = null) {
  const card = cardFromId(cardId);
  if (!card || !card.power) {
    return { triggered: null, jackBlockedByDutch: false };
  }

  const seats = toArr(st.seatOrder).map(Number);

  if (card.power === 'peek') {
    const totalCards = seats.reduce((acc, s) => acc + toArr(st.hands?.[s]).length, 0);
    if (totalCards > 0) {
      st.powerResume = resumeState || null;
      st.turn = actorSeat;
      st.subphase = 'power_queen';
      st.queenTarget = null;
      return { triggered: 'peek', jackBlockedByDutch: false };
    }
  }

  if (card.power === 'swap') {
    if (isJackAllowedOnline(st, actorSeat)) {
      st.powerResume = resumeState || null;
      st.turn = actorSeat;
      st.subphase = 'power_jack';
      return { triggered: 'swap', jackBlockedByDutch: false };
    }
    if (st.dutchCaller && !st.chaosMode) {
      return { triggered: null, jackBlockedByDutch: true };
    }
  }

  return { triggered: null, jackBlockedByDutch: false };
}

function enterOnlineFinalBurnOrFinish(st) {
  st.finalTurnsQueue = [];
  st.queenTarget = null;
  const seats = toArr(st.seatOrder).map(Number);
  const anyCardsLeft = seats.some((s) => toArr(st.hands?.[s]).length > 0);
  const discard = toArr(st.discard);

  if (discard.length > 0 && anyCardsLeft) {
    st.subphase = 'final_burn';
    st.finalBurnReady = {};
    return 'final_burn';
  }
  finishOnlineRound(st, 'dutch', st.dutchCaller || 0);
  return 'round_over';
}

function advanceOnlineTurn(st) {
  st.powerResume = null;
  if (st.heldDiscardCard) {
    const disc = toArr(st.discard);
    disc.push(st.heldDiscardCard);
    st.discard = disc;
    st.heldDiscardCard = null;
  }
  st.drawnCard = null;
  st.queenTarget = null;

  const deck = toArr(st.deck);
  const discard = toArr(st.discard);

  if (st.dutchCaller) {
    const queue = toArr(st.finalTurnsQueue).map(Number);
    if (queue.length > 0) {
      st.turn = queue.shift();
      st.finalTurnsQueue = queue;
      st.subphase = 'choose';
      st.turnNumber = (Number(st.turnNumber) || 1) + 1;
      return 'next_final_turn';
    }
    return enterOnlineFinalBurnOrFinish(st);
  }

  if (deck.length === 0 && discard.length <= 1) {
    finishOnlineRound(st, 'deck_exhausted', 0);
    return 'round_over';
  }

  st.turn = nextClockwiseSeat(st.seatOrder, st.turn);
  st.subphase = 'choose';
  st.turnNumber = (Number(st.turnNumber) || 1) + 1;
  return 'next_turn';
}

function completeOnlineMainMove(st, actorSeat) {
  const discard = toArr(st.discard);
  const myHand = toArr(st.hands?.[actorSeat]);

  // If this was the very last player's final turn after DUTCH, jump straight to shared `final_burn`!
  if (st.dutchCaller && toArr(st.finalTurnsQueue).length === 0) {
    return enterOnlineFinalBurnOrFinish(st);
  }

  if (discard.length > 0 && myHand.length > 0) {
    st.turn = actorSeat;
    st.subphase = 'post_move';
    st.queenTarget = null;
    return 'post_move';
  }

  return advanceOnlineTurn(st);
}

function finishOnlinePower(st, actorSeat) {
  if (st.powerResume) {
    const resume = st.powerResume;
    st.powerResume = null;
    st.turn = resume.turn;
    st.subphase = resume.subphase;
    st.queenTarget = null;
    return 'resumed';
  }
  return completeOnlineMainMove(st, actorSeat);
}

function finishOnlineRound(st, endReason = 'dutch', actorSeat = 0) {
  st.powerResume = null;
  if (st.heldDiscardCard) {
    const disc = toArr(st.discard);
    disc.push(st.heldDiscardCard);
    st.discard = disc;
    st.heldDiscardCard = null;
  }
  st.drawnCard = null;
  st.queenTarget = null;
  st.phase = 'round_over';
  st.subphase = 'choose';

  const seats = toArr(st.seatOrder).map(Number);
  const rawPoints = {};
  for (const s of seats) {
    const hand = toArr(st.hands?.[s]);
    rawPoints[s] = hand.reduce((sum, id) => sum + (cardFromId(id)?.points ?? 0), 0);
  }

  const caller = st.dutchCaller ? Number(st.dutchCaller) : 0;
  let failedDutchSeat = 0;
  if (caller && seats.includes(caller)) {
    const callerPts = rawPoints[caller];
    const beaten = seats.some((s) => s !== caller && rawPoints[s] < callerPts);
    if (beaten) failedDutchSeat = caller;
  }

  const penalties = {};
  const addedPoints = {};
  const matchScores = { ...(st.matchScores || {}) };

  for (const s of seats) {
    const pen =
      failedDutchSeat === s && st.matchFormat === 'match50' ? FAILED_DUTCH_PENALTY : 0;
    penalties[s] = pen;
    addedPoints[s] = rawPoints[s] + pen;
    matchScores[s] = (Number(matchScores[s]) || 0) + addedPoints[s];
  }

  const minRoundPts = Math.min(...seats.map((s) => addedPoints[s]));
  const roundWinners = seats.filter((s) => addedPoints[s] === minRoundPts);

  let matchOver = false;
  let matchWinners = [];
  if (st.matchFormat === 'single') {
    matchOver = true;
    matchWinners = roundWinners;
  } else if (seats.some((s) => matchScores[s] >= MATCH_TARGET_POINTS)) {
    matchOver = true;
    const minMatch = Math.min(...seats.map((s) => matchScores[s]));
    matchWinners = seats.filter((s) => matchScores[s] === minMatch);
  }

  st.matchScores = matchScores;
  st.result = {
    roundNumber: Number(st.round) || 1,
    endReason,
    actorSeat: Number(actorSeat) || 0,
    dutchCaller: caller,
    failedDutchSeat,
    rawPoints,
    penalties,
    addedPoints,
    roundWinners,
    matchFormat: st.matchFormat || 'single',
    matchScores,
    matchOver,
    matchWinners,
  };
}

function buildDealtRoundState({
  seatOrder,
  settings,
  round,
  matchScores,
  starterSeat,
  prevSeq = 0,
  actorSeat = 1,
}) {
  const count = ALLOWED_CARD_COUNTS.includes(Number(settings?.cardCount))
    ? Number(settings.cardCount)
    : 4;
  const chaosMode = Boolean(settings?.chaosMode);
  const matchFormat = settings?.matchFormat === 'match50' ? 'match50' : 'single';

  const shuffledIds = shuffle(
    MASTER_DECK.map((c) => c.id),
    Math.random
  );

  let cursor = 0;
  const hands = {};
  const stats = {};
  for (const s of seatOrder) {
    hands[s] = shuffledIds.slice(cursor, cursor + count);
    cursor += count;
    stats[s] = { burns: 0, penalties: 0, swaps: 0 };
  }
  const discard = [shuffledIds[cursor]];
  const deck = shuffledIds.slice(cursor + 1);

  const cleanScores = {};
  for (const s of seatOrder) {
    cleanScores[s] = Number(matchScores?.[s]) || 0;
  }

  return {
    status: 'active',
    round,
    seatOrder,
    cardCount: count,
    chaosMode,
    matchFormat,
    starterSeat,
    phase: 'peek',
    turn: starterSeat,
    subphase: 'choose',
    turnNumber: 1,
    hands,
    deck,
    discard,
    drawnCard: null,
    heldDiscardCard: null,
    peekIndices: {},
    peekReady: {},
    finalBurnReady: {},
    dutchCaller: 0,
    finalTurnsQueue: [],
    queenTarget: null,
    powerResume: null,
    stats,
    matchScores: cleanScores,
    result: null,
    evt: {
      seq: prevSeq + 1,
      type: 'deal',
      actor: actorSeat,
      starter: starterSeat,
    },
  };
}

export class DutchOnlineController {
  constructor(callbacks = {}) {
    this.callbacks = {
      onEntryModalChange: callbacks.onEntryModalChange || (() => {}),
      onRoomUpdate: callbacks.onRoomUpdate || (() => {}),
      onStateSnapshot: callbacks.onStateSnapshot || (() => {}),
      onToast: callbacks.onToast || (() => {}),
      onLeaveToMenu: callbacks.onLeaveToMenu || (() => {}),
      onChatMessage: callbacks.onChatMessage || (() => {}),
      onChatReset: callbacks.onChatReset || (() => {}),
    };

    this.sdk = null;
    this.db = null;
    this.serverOffset = 0;
    this.unsubServerOffset = null;

    this.active = false;
    this.room = null;
    this.me = 0; // 1..4
    this.hostSeat = 1;
    this.rawHost = 1;
    this.presentSeats = [];
    this.playerNames = {};
    this.roomSettings = {
      cardCount: 4,
      chaosMode: false,
      matchFormat: 'single',
    };
    this.latestState = null;
    this.nick = loadSavedNickname();

    this.unsubPlayers = null;
    this.unsubNames = null;
    this.unsubHost = null;
    this.unsubSettings = null;
    this.unsubState = null;
    this.unsubChat = null;
  }

  isConfigured() {
    return isFirebaseConfigured(getEffectiveFirebaseConfig());
  }

  isHost() {
    return this.active && this.me > 0 && this.me === this.hostSeat;
  }

  serverNow() {
    return Date.now() + this.serverOffset;
  }

  setNickname(nick) {
    this.nick = saveNickname(nick);
    if (this.active && this.room && this.me && this.db && this.sdk) {
      this.publishName(this.room, this.me, this.nick);
    }
    return this.nick;
  }

  getDisplayName(seat) {
    const s = Number(seat);
    const custom = cleanNickname(this.playerNames[s]);
    return custom || `Gracz ${s}`;
  }

  getMyName() {
    return this.nick || this.getDisplayName(this.me || 1);
  }

  openEntryModal(status = '') {
    const needsConfig = !this.isConfigured();
    this.callbacks.onEntryModalChange({
      open: true,
      needsConfig,
      status:
        status ||
        (needsConfig
          ? 'Wklej konfigurację swojego projektu Firebase poniżej, aby włączyć pokoje online (2–4 graczy).'
          : 'Utwórz prywatny pokój jako host albo wpisz 4-znakowy kod od znajomego.'),
    });
  }

  async ensureDatabase() {
    if (this.db && this.sdk) return true;

    const cfg = getEffectiveFirebaseConfig();
    if (!isFirebaseConfigured(cfg)) {
      this.openEntryModal();
      return false;
    }

    try {
      const [appMod, dbMod] = await Promise.all([
        import(FIREBASE_APP_URL),
        import(FIREBASE_DB_URL),
      ]);
      const existing = appMod.getApps();
      const app = existing.length ? existing[0] : appMod.initializeApp(cfg);
      this.db = dbMod.getDatabase(app);
      this.sdk = dbMod;

      if (!this.unsubServerOffset) {
        this.unsubServerOffset = dbMod.onValue(
          dbMod.ref(this.db, '.info/serverTimeOffset'),
          (snap) => {
            this.serverOffset = snap.val() || 0;
          }
        );
      }
      return true;
    } catch (err) {
      console.error('Firebase init failed:', err);
      this.callbacks.onEntryModalChange({
        open: true,
        needsConfig: true,
        status: 'Nie udało się połączyć z Firebase. Sprawdź poprawność databaseURL i apiKey.',
      });
      return false;
    }
  }

  touch(code = this.room) {
    if (!this.db || !this.sdk || !code) return;
    const { ref, set, serverTimestamp } = this.sdk;
    set(ref(this.db, `rooms/${code}/lastActive`), serverTimestamp()).catch(() => {});
  }

  async cleanupStaleRooms() {
    if (!this.db || !this.sdk) return;
    const { ref, query, orderByChild, endAt, limitToFirst, get, remove } = this.sdk;
    try {
      const q = query(
        ref(this.db, 'rooms'),
        orderByChild('lastActive'),
        endAt(this.serverNow() - STALE_MS),
        limitToFirst(12)
      );
      const snap = await get(q);
      snap.forEach((child) => {
        if (!child.val()?.players) {
          remove(child.ref).catch(() => {});
        }
      });
    } catch {
      // Optional index cleanup
    }
  }

  publishName(code, seat, nick) {
    if (!this.db || !this.sdk || !code || !seat) return;
    const { ref, set, onDisconnect } = this.sdk;
    const nameRef = ref(this.db, `rooms/${code}/names/${seat}`);
    onDisconnect(nameRef).remove().catch(() => {});
    set(nameRef, cleanNickname(nick) || `Gracz ${seat}`).catch(() => {});
  }

  recomputeHostSeat() {
    if (this.presentSeats.length === 0) {
      this.hostSeat = this.rawHost || 1;
      return;
    }
    if (this.presentSeats.includes(Number(this.rawHost))) {
      this.hostSeat = Number(this.rawHost);
    } else {
      this.hostSeat = Math.min(...this.presentSeats);
    }
  }

  emitRoomUpdate() {
    this.recomputeHostSeat();
    this.callbacks.onRoomUpdate({
      active: this.active,
      room: this.room,
      me: this.me,
      hostSeat: this.hostSeat,
      isHost: this.isHost(),
      presentSeats: [...this.presentSeats],
      playerNames: { ...this.playerNames },
      settings: { ...this.roomSettings },
      state: this.latestState,
    });
  }

  /* =====================================================
     Create & Join Private Room (2–4 Players)
     ===================================================== */
  async createPrivateRoom(initialSettings = {}) {
    if (this.active) return;
    const ready = await this.ensureDatabase();
    if (!ready) return;

    this.cleanupStaleRooms();
    const code = randomRoomCode();
    const res = await this.joinRoom(code, { creating: true, initialSettings });
    if (!res.ok) {
      this.openEntryModal(res.error || 'Nie udało się utworzyć pokoju.');
    }
  }

  async joinPrivateRoom(rawCode) {
    if (this.active) return;
    const code = String(rawCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (code.length < 3 || code.length > 8) {
      this.openEntryModal('Wpisz poprawny 4-znakowy kod pokoju.');
      return;
    }

    const ready = await this.ensureDatabase();
    if (!ready) return;

    const { ref, get } = this.sdk;
    const snap = await get(ref(this.db, `rooms/${code}`));
    const roomVal = snap.val();
    if (!roomVal || !roomVal.players) {
      this.openEntryModal(`Pokój o kodzie ${code} nie istnieje lub został zamknięty.`);
      return;
    }
    if (
      roomVal.state &&
      (roomVal.state.phase === 'peek' || roomVal.state.phase === 'playing')
    ) {
      this.openEntryModal('Rozgrywka w tym pokoju już trwa — poczekaj na koniec rozdania.');
      return;
    }

    const res = await this.joinRoom(code, { creating: false });
    if (!res.ok) {
      this.openEntryModal(res.error || 'Ten pokój jest już pełny (maks. 4 graczy).');
    }
  }

  async joinRoom(code, { creating = false, initialSettings = {} } = {}) {
    const { ref, set, onValue, onDisconnect, runTransaction, query, limitToLast, onChildAdded } =
      this.sdk;

    let claimed = 0;
    try {
      await runTransaction(ref(this.db, `rooms/${code}/players`), (cur) => {
        const next = cur ? { ...cur } : {};
        for (let s = 1; s <= MAX_PLAYERS; s++) {
          if (!next[s]) {
            claimed = s;
            next[s] = true;
            return next;
          }
        }
        claimed = 0;
        return; // Room full (4/4)
      });
    } catch (err) {
      console.warn('Seat claim failed:', err);
      return { ok: false, error: 'Błąd połączenia z bazą Firebase.' };
    }

    if (!claimed) {
      return { ok: false, error: 'Ten pokój jest już pełny (4/4 graczy).' };
    }

    onDisconnect(ref(this.db, `rooms/${code}/players/${claimed}`)).remove().catch(() => {});

    this.active = true;
    this.room = code;
    this.me = claimed;
    this.rawHost = creating ? claimed : 1;
    this.presentSeats = [claimed];
    this.playerNames = {};
    this.latestState = null;

    this.touch(code);
    this.publishName(code, claimed, this.nick);

    if (creating) {
      const cleanSettings = {
        cardCount: ALLOWED_CARD_COUNTS.includes(Number(initialSettings.cardCount))
          ? Number(initialSettings.cardCount)
          : 4,
        chaosMode: Boolean(initialSettings.chaosMode),
        matchFormat: initialSettings.matchFormat === 'match50' ? 'match50' : 'single',
      };
      this.roomSettings = cleanSettings;
      await set(ref(this.db, `rooms/${code}/host`), claimed).catch(() => {});
      await set(ref(this.db, `rooms/${code}/settings`), cleanSettings).catch(() => {});
      await set(ref(this.db, `rooms/${code}/state`), {
        status: 'lobby',
        round: 0,
      }).catch(() => {});
    }

    this.callbacks.onEntryModalChange({ open: false, needsConfig: false, status: '' });

    // Watch host
    this.unsubHost = onValue(ref(this.db, `rooms/${code}/host`), (snap) => {
      if (this.room !== code || !this.active) return;
      this.rawHost = Number(snap.val()) || 1;
      this.emitRoomUpdate();
    });

    // Watch room settings
    this.unsubSettings = onValue(ref(this.db, `rooms/${code}/settings`), (snap) => {
      if (this.room !== code || !this.active) return;
      const val = snap.val();
      if (val) {
        this.roomSettings = {
          cardCount: ALLOWED_CARD_COUNTS.includes(Number(val.cardCount))
            ? Number(val.cardCount)
            : 4,
          chaosMode: Boolean(val.chaosMode),
          matchFormat: val.matchFormat === 'match50' ? 'match50' : 'single',
        };
        this.emitRoomUpdate();
      }
    });

    // Watch player names
    this.unsubNames = onValue(ref(this.db, `rooms/${code}/names`), (snap) => {
      if (this.room !== code || !this.active) return;
      const raw = snap.val() || {};
      const next = {};
      for (let s = 1; s <= MAX_PLAYERS; s++) {
        if (raw[s]) next[s] = cleanNickname(raw[s]);
      }
      this.playerNames = next;
      this.emitRoomUpdate();
    });

    // Watch connected seats (1..4)
    this.unsubPlayers = onValue(ref(this.db, `rooms/${code}/players`), (snap) => {
      if (this.room !== code || !this.active) return;
      const raw = snap.val() || {};
      const list = [];
      for (let s = 1; s <= MAX_PLAYERS; s++) {
        if (raw[s]) list.push(s);
      }
      this.presentSeats = list;
      this.recomputeHostSeat();

      // If original host left, persist the new host seat so everyone agrees
      if (this.isHost() && this.rawHost !== this.me) {
        set(ref(this.db, `rooms/${code}/host`), this.me).catch(() => {});
      }

      this.emitRoomUpdate();
      this.healDisconnectedTurnIfNeeded();
    });

    // Watch chat
    this.callbacks.onChatReset();
    this.unsubChat = onChildAdded(
      query(ref(this.db, `rooms/${code}/chat`), limitToLast(50)),
      (snap) => {
        if (this.room !== code || !this.active) return;
        const m = snap.val();
        if (!m || typeof m.t !== 'string') return;
        const seat = Number(m.s) || 0;
        this.callbacks.onChatMessage({
          id: snap.key,
          seat,
          name: cleanNickname(m.n) || `Gracz ${seat || '?'}`,
          text: m.t.slice(0, 140),
          ts: typeof m.ts === 'number' ? m.ts : Date.now(),
          mine: seat === this.me,
        });
      }
    );

    // Watch live game state
    this.unsubState = onValue(ref(this.db, `rooms/${code}/state`), (snap) => {
      if (this.room !== code || !this.active) return;
      const state = snap.val();
      if (!state) return;
      this.latestState = state;
      this.emitRoomUpdate();
      this.callbacks.onStateSnapshot(state);
      this.healDisconnectedTurnIfNeeded();
    });

    return { ok: true, seat: claimed };
  }

  async leaveRoom() {
    const code = this.room;
    const seat = this.me;

    if (this.unsubHost) this.unsubHost();
    if (this.unsubSettings) this.unsubSettings();
    if (this.unsubNames) this.unsubNames();
    if (this.unsubPlayers) this.unsubPlayers();
    if (this.unsubChat) this.unsubChat();
    if (this.unsubState) this.unsubState();

    this.unsubHost = null;
    this.unsubSettings = null;
    this.unsubNames = null;
    this.unsubPlayers = null;
    this.unsubChat = null;
    this.unsubState = null;

    this.active = false;
    this.room = null;
    this.me = 0;
    this.presentSeats = [];
    this.latestState = null;

    if (code && seat && this.db && this.sdk) {
      const { ref, remove, get } = this.sdk;
      onDisconnectSafeCancel(this.sdk, this.db, code, seat);
      await remove(ref(this.db, `rooms/${code}/players/${seat}`)).catch(() => {});
      await remove(ref(this.db, `rooms/${code}/names/${seat}`)).catch(() => {});
      try {
        const snap = await get(ref(this.db, `rooms/${code}/players`));
        if (!snap.val()) {
          await remove(ref(this.db, `rooms/${code}`)).catch(() => {});
        }
      } catch {
        // Ignore
      }
    }

    this.callbacks.onChatReset();
    this.callbacks.onLeaveToMenu();
  }

  async sendChat(rawText) {
    const text = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!text || !this.active || !this.room || !this.db || !this.sdk) return false;
    const { ref, push, serverTimestamp } = this.sdk;
    try {
      await push(ref(this.db, `rooms/${this.room}/chat`), {
        s: this.me,
        n: this.getMyName(),
        t: text,
        ts: serverTimestamp(),
      });
      this.touch();
      return true;
    } catch {
      this.callbacks.onToast('Nie udało się wysłać wiadomości.');
      return false;
    }
  }

  /* =====================================================
     Host Controls: Settings, Start Game (Random Starter!), Return to Room Lobby
     ===================================================== */
  async updateSettings(partial) {
    if (!this.isHost() || !this.room || !this.db || !this.sdk) return;
    const next = {
      ...this.roomSettings,
      ...partial,
    };
    if (!ALLOWED_CARD_COUNTS.includes(Number(next.cardCount))) next.cardCount = 4;
    next.chaosMode = Boolean(next.chaosMode);
    next.matchFormat = next.matchFormat === 'match50' ? 'match50' : 'single';

    this.roomSettings = next;
    const { ref, set } = this.sdk;
    await set(ref(this.db, `rooms/${this.room}/settings`), next).catch(() => {});
    this.touch();
  }

  async hostStartGame({ newMatch = true } = {}) {
    if (!this.isHost() || !this.room || !this.db || !this.sdk) return false;
    const seats = [...this.presentSeats].sort((a, b) => a - b);
    if (seats.length < MIN_PLAYERS) {
      this.callbacks.onToast('Potrzeba co najmniej 2 graczy w pokoju, aby rozpocząć!');
      return false;
    }

    // Random starting player ("zaczyna wylosowana osoba")!
    const randomStarter = seats[Math.floor(Math.random() * seats.length)];
    const { ref, runTransaction } = this.sdk;

    await runTransaction(ref(this.db, `rooms/${this.room}/state`), (cur) => {
      const prevSeq = Number(cur?.evt?.seq) || 0;
      const round = newMatch ? 1 : (Number(cur?.round) || 0) + 1;
      const prevScores = newMatch ? {} : cur?.matchScores || {};
      return buildDealtRoundState({
        seatOrder: seats,
        settings: this.roomSettings,
        round,
        matchScores: prevScores,
        starterSeat: randomStarter,
        prevSeq,
        actorSeat: this.me,
      });
    });

    this.touch();
    return true;
  }

  async hostReturnToLobby() {
    if (!this.isHost() || !this.room || !this.db || !this.sdk) return;
    const { ref, set } = this.sdk;
    await set(ref(this.db, `rooms/${this.room}/state`), {
      status: 'lobby',
      round: 0,
    }).catch(() => {});
    this.touch();
  }

  /**
   * If a player disconnects mid-round, the Host gracefully unblocks `peek`, `turn`, or `final_burn`
   * so remaining players never freeze!
   */
  async healDisconnectedTurnIfNeeded() {
    if (!this.isHost() || !this.latestState || !this.room) return;
    const st = this.latestState;
    if (st.status !== 'active') return;

    const present = new Set(this.presentSeats);
    const activeSeats = toArr(st.seatOrder).map(Number);
    const liveSeats = activeSeats.filter((s) => present.has(s));

    if (liveSeats.length < MIN_PLAYERS && st.phase !== 'round_over') {
      // Only 1 player left in room -> end round gracefully
      await this.mutateState((cur) => {
        if (cur.phase === 'round_over') return;
        finishOnlineRound(cur, 'opponent_left', this.me);
        cur.evt = { seq: (Number(cur.evt?.seq) || 0) + 1, type: 'round_over', actor: this.me };
        return cur;
      });
      return;
    }

    if (st.phase === 'peek') {
      const allLiveReady =
        liveSeats.length >= MIN_PLAYERS &&
        liveSeats.every((s) => Boolean(st.peekReady?.[s]));
      if (allLiveReady) {
        await this.mutateState((cur) => {
          if (cur.phase !== 'peek') return;
          cur.phase = 'playing';
          cur.subphase = 'choose';
          if (!present.has(Number(cur.turn))) {
            cur.turn = liveSeats[0];
          }
          cur.evt = {
            seq: (Number(cur.evt?.seq) || 0) + 1,
            type: 'peek_done',
            starter: cur.turn,
          };
          return cur;
        });
      }
      return;
    }

    if (st.phase === 'playing' && st.subphase !== 'final_burn' && !present.has(Number(st.turn))) {
      await this.mutateState((cur) => {
        if (cur.phase !== 'playing' || present.has(Number(cur.turn))) return;
        cur.seatOrder = toArr(cur.seatOrder)
          .map(Number)
          .filter((s) => present.has(s));
        cur.finalTurnsQueue = toArr(cur.finalTurnsQueue)
          .map(Number)
          .filter((s) => present.has(s));
        advanceOnlineTurn(cur);
        cur.evt = { seq: (Number(cur.evt?.seq) || 0) + 1, type: 'turn_skip', actor: this.me };
        return cur;
      });
    }
  }

  /* =====================================================
     Atomic Gameplay Mutations (`runTransaction`)
     ===================================================== */
  async mutateState(mutator) {
    if (!this.active || !this.room || !this.db || !this.sdk) return { ok: false };
    const { ref, runTransaction } = this.sdk;
    let meta = { ok: false };
    try {
      await runTransaction(ref(this.db, `rooms/${this.room}/state`), (cur) => {
        if (!cur) return cur;
        const copy = structuredClone(cur);
        const out = mutator(copy, (m) => {
          meta = { ok: true, ...m };
        });
        if (!out) return; // Abort cleanly
        return out;
      });
      if (meta.ok) this.touch();
      return meta;
    } catch (err) {
      console.warn('Online transaction failed:', err);
      return { ok: false };
    }
  }

  async selectInitialPeekCard(slotIndex) {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'peek') return;
      const myHand = toArr(st.hands?.[me]);
      if (slotIndex < 0 || slotIndex >= myHand.length) return;
      const peeked = toArr(st.peekIndices?.[me]).map(Number);
      if (peeked.includes(slotIndex) || peeked.length >= 2) return;
      peeked.push(slotIndex);
      st.peekIndices = { ...(st.peekIndices || {}), [me]: peeked };
      ok({ peekedCount: peeked.length });
      return st;
    });
  }

  async confirmInitialPeekReady() {
    const me = this.me;
    const presentSet = new Set(this.presentSeats);
    return this.mutateState((st, ok) => {
      if (st.phase !== 'peek') return;
      const myHand = toArr(st.hands?.[me]);
      const peeked = toArr(st.peekIndices?.[me]);
      if (peeked.length < Math.min(2, myHand.length)) return;

      st.peekReady = { ...(st.peekReady || {}), [me]: true };
      const activeSeats = toArr(st.seatOrder)
        .map(Number)
        .filter((s) => presentSet.has(s));

      const everyoneReady = activeSeats.every((s) => Boolean(st.peekReady[s]));
      if (everyoneReady) {
        st.phase = 'playing';
        st.subphase = 'choose';
        if (!activeSeats.includes(Number(st.turn))) {
          st.turn = activeSeats[0];
        }
        st.evt = {
          seq: (Number(st.evt?.seq) || 0) + 1,
          type: 'peek_done',
          actor: me,
          starter: st.turn,
        };
      }
      ok({ everyoneReady });
      return st;
    });
  }

  async drawFromDeck() {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || Number(st.turn) !== me || st.subphase !== 'choose') return;

      let deck = toArr(st.deck);
      let discard = toArr(st.discard);
      let reshuffled = false;

      if (deck.length === 0 && discard.length > 1) {
        const top = discard[discard.length - 1];
        deck = shuffle(discard.slice(0, -1), Math.random);
        discard = [top];
        reshuffled = true;
      }

      if (deck.length === 0) {
        finishOnlineRound(st, 'deck_exhausted', me);
        st.evt = { seq: (Number(st.evt?.seq) || 0) + 1, type: 'round_over', actor: me };
        ok({ deckExhausted: true });
        return st;
      }

      const drawnId = deck.pop();
      st.deck = deck;
      st.discard = discard;
      st.drawnCard = drawnId;
      st.subphase = 'drawn_deck';
      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'draw_deck',
        actor: me,
        cardId: drawnId,
        reshuffled,
      };
      ok({ cardId: drawnId, reshuffled });
      return st;
    });
  }

  async pickupFromDiscard() {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || Number(st.turn) !== me) return;
      if (st.subphase === 'take_discard' && st.heldDiscardCard) {
        const disc = toArr(st.discard);
        disc.push(st.heldDiscardCard);
        st.discard = disc;
        st.heldDiscardCard = null;
        st.subphase = 'choose';
        st.evt = { seq: (Number(st.evt?.seq) || 0) + 1, type: 'cancel_discard', actor: me };
        ok({ active: false });
        return st;
      }
      if (st.subphase !== 'choose') return;
      const disc = toArr(st.discard);
      if (disc.length === 0) return;
      const cardId = disc.pop();
      st.discard = disc;
      st.heldDiscardCard = cardId;
      st.subphase = 'take_discard';
      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'pickup_discard',
        actor: me,
        cardId,
      };
      ok({ active: true, cardId });
      return st;
    });
  }

  async cancelTakeDiscard() {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (
        st.phase !== 'playing' ||
        Number(st.turn) !== me ||
        st.subphase !== 'take_discard' ||
        !st.heldDiscardCard
      ) {
        return;
      }
      const cardId = st.heldDiscardCard;
      const disc = toArr(st.discard);
      disc.push(cardId);
      st.discard = disc;
      st.heldDiscardCard = null;
      st.subphase = 'choose';
      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'cancel_discard',
        actor: me,
        cardId,
      };
      ok({});
      return st;
    });
  }

  async discardDrawn() {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (
        st.phase !== 'playing' ||
        Number(st.turn) !== me ||
        st.subphase !== 'drawn_deck' ||
        !st.drawnCard
      ) {
        return;
      }
      const cardId = st.drawnCard;
      st.drawnCard = null;
      const disc = toArr(st.discard);
      disc.push(cardId);
      st.discard = disc;

      const pwr = activateOnlinePower(st, me, cardId, null);
      if (!pwr.triggered) {
        completeOnlineMainMove(st, me);
      }

      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'discard_drawn',
        actor: me,
        cardId,
        powerTriggered: pwr.triggered,
        jackBlockedByDutch: pwr.jackBlockedByDutch,
      };
      ok({ cardId, powerTriggered: pwr.triggered, jackBlockedByDutch: pwr.jackBlockedByDutch });
      return st;
    });
  }

  async swapDrawnWithSlot(slotIndex) {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (
        st.phase !== 'playing' ||
        Number(st.turn) !== me ||
        st.subphase !== 'drawn_deck' ||
        !st.drawnCard
      ) {
        return;
      }
      const myHand = toArr(st.hands?.[me]);
      if (slotIndex < 0 || slotIndex >= myHand.length) return;

      const placedId = st.drawnCard;
      const oldId = myHand[slotIndex];
      st.drawnCard = null;
      myHand[slotIndex] = placedId;
      st.hands = { ...(st.hands || {}), [me]: myHand };

      const disc = toArr(st.discard);
      disc.push(oldId);
      st.discard = disc;

      const curStats = st.stats?.[me] || { burns: 0, penalties: 0, swaps: 0 };
      st.stats = {
        ...(st.stats || {}),
        [me]: { ...curStats, swaps: (Number(curStats.swaps) || 0) + 1 },
      };

      const pwr = activateOnlinePower(st, me, oldId, null);
      if (!pwr.triggered) {
        completeOnlineMainMove(st, me);
      }

      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'swap_deck',
        actor: me,
        slotIndex,
        placedId,
        discardedId: oldId,
        powerTriggered: pwr.triggered,
        jackBlockedByDutch: pwr.jackBlockedByDutch,
      };
      ok({
        slotIndex,
        placedId,
        discardedId: oldId,
        powerTriggered: pwr.triggered,
        jackBlockedByDutch: pwr.jackBlockedByDutch,
      });
      return st;
    });
  }

  async swapDiscardWithSlot(slotIndex) {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || Number(st.turn) !== me) return;
      if (st.subphase !== 'choose' && st.subphase !== 'take_discard') return;

      const myHand = toArr(st.hands?.[me]);
      if (slotIndex < 0 || slotIndex >= myHand.length) return;

      let disc = toArr(st.discard);
      let takenId = null;
      if (st.subphase === 'take_discard' && st.heldDiscardCard) {
        takenId = st.heldDiscardCard;
        st.heldDiscardCard = null;
      } else {
        if (disc.length === 0) return;
        takenId = disc.pop();
      }

      const oldId = myHand[slotIndex];
      myHand[slotIndex] = takenId;
      st.hands = { ...(st.hands || {}), [me]: myHand };
      disc.push(oldId);
      st.discard = disc;

      const curStats = st.stats?.[me] || { burns: 0, penalties: 0, swaps: 0 };
      st.stats = {
        ...(st.stats || {}),
        [me]: { ...curStats, swaps: (Number(curStats.swaps) || 0) + 1 },
      };

      const pwr = activateOnlinePower(st, me, oldId, null);
      if (!pwr.triggered) {
        completeOnlineMainMove(st, me);
      }

      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'swap_discard',
        actor: me,
        slotIndex,
        takenId,
        discardedId: oldId,
        powerTriggered: pwr.triggered,
        jackBlockedByDutch: pwr.jackBlockedByDutch,
      };
      ok({
        slotIndex,
        takenId,
        discardedId: oldId,
        powerTriggered: pwr.triggered,
        jackBlockedByDutch: pwr.jackBlockedByDutch,
      });
      return st;
    });
  }

  async burnCard(slotIndex, expectedTopRank = null) {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing') return;
      // Don't interrupt another player's active Q/J selection
      if (
        st.subphase === 'power_queen' ||
        st.subphase === 'power_queen_view' ||
        st.subphase === 'power_jack'
      ) {
        return;
      }
      if (Number(st.turn) === me && (st.subphase === 'drawn_deck' || st.subphase === 'take_discard')) {
        return;
      }

      let disc = toArr(st.discard);
      if (disc.length === 0) return;
      const topCard = cardFromId(disc[disc.length - 1]);
      if (!topCard) return;

      const myHand = toArr(st.hands?.[me]);
      if (slotIndex < 0 || slotIndex >= myHand.length) return;
      const myCardId = myHand[slotIndex];
      const myCard = cardFromId(myCardId);
      if (!myCard) return;

      // Latency guard: if someone else changed the discard rank milliseconds before our drop,
      // and our card matched the previous top rank, abort without an unfair lag penalty!
      if (
        expectedTopRank &&
        topCard.rank !== expectedTopRank &&
        myCard.rank === expectedTopRank
      ) {
        ok({ staleTopChanged: true });
        return;
      }

      const prevTurn = Number(st.turn);
      const prevSubphase = st.subphase;
      const curStats = st.stats?.[me] || { burns: 0, penalties: 0, swaps: 0 };

      if (myCard.rank === topCard.rank) {
        if (prevSubphase === 'final_burn') {
          st.finalBurnReady = {};
        }
        myHand.splice(slotIndex, 1);
        st.hands = { ...(st.hands || {}), [me]: myHand };
        disc.push(myCardId);
        st.discard = disc;
        st.stats = {
          ...(st.stats || {}),
          [me]: { ...curStats, burns: (Number(curStats.burns) || 0) + 1 },
        };

        if (myHand.length === 0) {
          finishOnlineRound(st, 'empty_hand', me);
          st.evt = {
            seq: (Number(st.evt?.seq) || 0) + 1,
            type: 'burn_ok',
            actor: me,
            slotIndex,
            cardId: myCardId,
            roundEnded: true,
          };
          ok({ matched: true, cardId: myCardId, roundEnded: true });
          return st;
        }

        const pwr = activateOnlinePower(st, me, myCardId, {
          turn: prevTurn,
          subphase: prevSubphase,
        });

        st.evt = {
          seq: (Number(st.evt?.seq) || 0) + 1,
          type: 'burn_ok',
          actor: me,
          slotIndex,
          cardId: myCardId,
          powerTriggered: pwr.triggered,
          jackBlockedByDutch: pwr.jackBlockedByDutch,
          roundEnded: false,
        };
        ok({
          matched: true,
          cardId: myCardId,
          powerTriggered: pwr.triggered,
          jackBlockedByDutch: pwr.jackBlockedByDutch,
          roundEnded: false,
        });
        return st;
      }

      // Genuine mismatch -> +1 penalty card
      let deck = toArr(st.deck);
      if (deck.length === 0 && disc.length > 1) {
        const top = disc[disc.length - 1];
        deck = shuffle(disc.slice(0, -1), Math.random);
        disc = [top];
      }
      let penaltyIdx = null;
      if (deck.length > 0) {
        const penId = deck.pop();
        myHand.push(penId);
        penaltyIdx = myHand.length - 1;
      }
      st.deck = deck;
      st.discard = disc;
      st.hands = { ...(st.hands || {}), [me]: myHand };
      st.stats = {
        ...(st.stats || {}),
        [me]: { ...curStats, penalties: (Number(curStats.penalties) || 0) + 1 },
      };

      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'burn_fail',
        actor: me,
        slotIndex,
        wrongCardId: myCardId,
        penaltySlotIndex: penaltyIdx,
      };
      ok({ matched: false, wrongCardId: myCardId, penaltySlotIndex: penaltyIdx });
      return st;
    });
  }

  async useQueenPeek(targetSeat, targetIndex) {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || Number(st.turn) !== me || st.subphase !== 'power_queen') {
        return;
      }
      const hand = toArr(st.hands?.[targetSeat]);
      if (targetIndex < 0 || targetIndex >= hand.length) return;
      const cardId = hand[targetIndex];
      st.subphase = 'power_queen_view';
      st.queenTarget = { actor: me, targetSeat: Number(targetSeat), targetIndex };
      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'queen_peek',
        actor: me,
        targetSeat: Number(targetSeat),
        targetIndex,
      };
      ok({ cardId });
      return st;
    });
  }

  async confirmQueenPeek() {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || Number(st.turn) !== me || st.subphase !== 'power_queen_view') {
        return;
      }
      const viewed = st.queenTarget;
      finishOnlinePower(st, me);
      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'queen_done',
        actor: me,
        targetSeat: viewed?.targetSeat || me,
        targetIndex: viewed?.targetIndex ?? 0,
      };
      ok({ viewed });
      return st;
    });
  }

  async useJackSwap(seatA, indexA, seatB, indexB) {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || Number(st.turn) !== me || st.subphase !== 'power_jack') {
        return;
      }
      const sA = Number(seatA);
      const sB = Number(seatB);
      if (sA === sB) return;
      if (!st.chaosMode && st.dutchCaller && (sA === Number(st.dutchCaller) || sB === Number(st.dutchCaller))) {
        return;
      }
      const handA = toArr(st.hands?.[sA]);
      const handB = toArr(st.hands?.[sB]);
      if (indexA < 0 || indexA >= handA.length || indexB < 0 || indexB >= handB.length) {
        return;
      }

      const tmp = handA[indexA];
      handA[indexA] = handB[indexB];
      handB[indexB] = tmp;
      st.hands = {
        ...(st.hands || {}),
        [sA]: handA,
        [sB]: handB,
      };

      finishOnlinePower(st, me);
      st.evt = {
        seq: (Number(st.evt?.seq) || 0) + 1,
        type: 'jack_swap',
        actor: me,
        seatA: sA,
        indexA,
        seatB: sB,
        indexB,
      };
      ok({ seatA: sA, indexA, seatB: sB, indexB });
      return st;
    });
  }

  async skipPower() {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || Number(st.turn) !== me) return;
      if (
        st.subphase !== 'power_queen' &&
        st.subphase !== 'power_queen_view' &&
        st.subphase !== 'power_jack'
      ) {
        return;
      }
      finishOnlinePower(st, me);
      st.evt = { seq: (Number(st.evt?.seq) || 0) + 1, type: 'skip_power', actor: me };
      ok({});
      return st;
    });
  }

  async callDutch() {
    const me = this.me;
    const presentSet = new Set(this.presentSeats);
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || Number(st.turn) !== me || st.subphase !== 'choose') return;
      if (st.dutchCaller) return;

      const seats = toArr(st.seatOrder)
        .map(Number)
        .filter((s) => presentSet.has(s));
      const myIdx = seats.indexOf(me);
      const queue = [];
      for (let offset = 1; offset < seats.length; offset++) {
        queue.push(seats[(myIdx + offset) % seats.length]);
      }

      st.dutchCaller = me;
      if (queue.length > 0) {
        st.turn = queue.shift();
        st.finalTurnsQueue = queue;
        st.subphase = 'choose';
        st.turnNumber = (Number(st.turnNumber) || 1) + 1;
      } else {
        enterOnlineFinalBurnOrFinish(st);
      }

      st.evt = { seq: (Number(st.evt?.seq) || 0) + 1, type: 'call_dutch', actor: me };
      ok({});
      return st;
    });
  }

  async endPostMove() {
    const me = this.me;
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || Number(st.turn) !== me || st.subphase !== 'post_move') return;
      advanceOnlineTurn(st);
      st.evt = { seq: (Number(st.evt?.seq) || 0) + 1, type: 'end_post_move', actor: me };
      ok({});
      return st;
    });
  }

  async voteOrFinishFinalBurn({ forceFinish = false } = {}) {
    const me = this.me;
    const presentSet = new Set(this.presentSeats);
    return this.mutateState((st, ok) => {
      if (st.phase !== 'playing' || st.subphase !== 'final_burn') return;

      st.finalBurnReady = { ...(st.finalBurnReady || {}), [me]: true };
      const liveSeats = toArr(st.seatOrder)
        .map(Number)
        .filter((s) => presentSet.has(s));
      const allVoted = liveSeats.every((s) => Boolean(st.finalBurnReady[s]));

      if (forceFinish || allVoted) {
        finishOnlineRound(st, 'dutch', st.dutchCaller || 0);
        st.evt = { seq: (Number(st.evt?.seq) || 0) + 1, type: 'round_over', actor: me };
        ok({ finished: true });
        return st;
      }

      ok({ finished: false });
      return st;
    });
  }
}

function onDisconnectSafeCancel(sdk, db, code, seat) {
  try {
    sdk.onDisconnect(sdk.ref(db, `rooms/${code}/players/${seat}`)).cancel().catch(() => {});
    sdk.onDisconnect(sdk.ref(db, `rooms/${code}/names/${seat}`)).cancel().catch(() => {});
  } catch {
    // Ignore
  }
}
