/* =========================================================
   app.js — جيمز هَب
   واجهة + غرف + تنسيق اللعبة
   ========================================================= */

import xo from './game-xo.js';
import snakes from './game-snakes.js';
import chess from './game-chess.js';
import { Net, randomCode, normalizeCode, isValidCode, CODE_LENGTH } from './net.js';

const GAMES = { xo, snakes, chess };
const GAME_LIST = [xo, snakes, chess];
const NAME_KEY = 'ghub:name';

const $ = (id) => document.getElementById(id);

const el = {
  screens: {
    home: $('screen-home'),
    setup: $('screen-setup'),
    wait: $('screen-wait'),
    game: $('screen-game'),
  },
  gameGrid: $('game-grid'),
  setupIcon: $('setup-icon'),
  setupTitle: $('setup-title'),
  setupSub: $('setup-sub'),
  nameInput: $('name-input'),
  codeInput: $('code-input'),
  btnCreate: $('btn-create'),
  btnJoin: $('btn-join'),
  btnBack: $('btn-back'),
  setupHint: $('setup-hint'),
  roomCode: $('room-code'),
  btnCopy: $('btn-copy'),
  btnShare: $('btn-share'),
  sharePreview: $('share-preview'),
  waitStatus: $('wait-status'),
  waitGame: $('wait-game'),
  btnCancel: $('btn-cancel'),
  players: $('players'),
  turnText: $('turn-text'),
  stage: $('game-stage'),
  actions: $('game-actions'),
  banner: $('banner'),
  btnLeave: $('btn-leave'),
  modal: $('modal'),
  modalIcon: $('modal-icon'),
  modalTitle: $('modal-title'),
  modalText: $('modal-text'),
  modalActions: $('modal-actions'),
  toasts: $('toasts'),
};

let fatal = false; // اتقالت رسالة نهائية، منعرضش رسالة تانية فوقها

const S = {
  game: null,
  net: null,
  role: null,
  code: null,
  myName: '',
  oppName: '',
  state: null,
  me: 0,
  view: null,
  rematch: { mine: false, theirs: false },
  reconnecting: false,
  inGame: false,
};

/* =========================================================
   أدوات صغيرة
   ========================================================= */

function cleanName(raw) {
  return String(raw || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 16);
}

function myName() {
  return cleanName(el.nameInput.value) || 'لاعب';
}

function show(which) {
  for (const [key, node] of Object.entries(el.screens)) {
    node.classList.toggle('is-active', key === which);
  }
  window.scrollTo(0, 0);
}

function toast(text, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' is-bad' : '');
  t.textContent = text;
  el.toasts.appendChild(t);
  setTimeout(() => {
    t.classList.add('is-out');
    setTimeout(() => t.remove(), 320);
  }, 2400);
}

function showBanner(text, bad) {
  el.banner.textContent = text;
  el.banner.classList.toggle('is-bad', !!bad);
  el.banner.hidden = false;
}

function hideBanner() {
  el.banner.hidden = true;
}

let modalDismissible = false;

function showModal({ icon = '!', title, text, actions = [], dismissible = false }) {
  el.modalIcon.textContent = icon;
  el.modalTitle.textContent = title;
  el.modalText.textContent = text;
  el.modalActions.innerHTML = '';
  modalDismissible = dismissible;

  for (const a of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn ' + (a.primary ? 'btn-primary' : a.ghost ? 'btn-ghost' : 'btn-quiet');
    btn.textContent = a.label;
    btn.addEventListener('click', () => {
      closeModal();
      if (a.onClick) a.onClick();
    });
    el.modalActions.appendChild(btn);
  }
  el.modal.hidden = false;
}

function closeModal() {
  el.modal.hidden = true;
  modalDismissible = false;
}

el.modal.addEventListener('click', (e) => {
  if (e.target === el.modal && modalDismissible) closeModal();
});

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fallthrough */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) {
    return false;
  }
}

/* =========================================================
   الشاشة الرئيسية
   ========================================================= */

function buildHome() {
  el.gameGrid.innerHTML = '';
  for (const g of GAME_LIST) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'game-card';
    card.innerHTML = `
      <span class="gc-icon"><svg aria-hidden="true"><use href="#${g.icon}"/></svg></span>
      <span class="gc-body">
        <span class="gc-name">${g.name}</span>
        <span class="gc-tag">${g.tagline}</span>
      </span>
      <span class="gc-go"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
    card.addEventListener('click', () => openSetup(g));
    el.gameGrid.appendChild(card);
  }
}

function openSetup(g, code) {
  S.game = g;
  el.setupIcon.innerHTML = `<svg aria-hidden="true"><use href="#${g.icon}"/></svg>`;
  el.setupTitle.textContent = g.name;
  el.setupSub.textContent = g.tagline;
  el.nameInput.value = localStorage.getItem(NAME_KEY) || '';
  el.codeInput.value = code || '';
  el.setupHint.textContent = 'الكود 5 حروف وأرقام، هتلاقيه مع اللي عمل الغرفة.';
  el.setupHint.classList.remove('is-bad');
  show('setup');
  if (!el.nameInput.value) el.nameInput.focus();
  else if (code) el.btnJoin.focus();
}

el.btnBack.addEventListener('click', () => {
  teardown();
  show('home');
});

el.nameInput.addEventListener('input', () => {
  localStorage.setItem(NAME_KEY, cleanName(el.nameInput.value));
});

el.codeInput.addEventListener('input', () => {
  const v = el.codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
  el.codeInput.value = v;
});

el.codeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') el.btnJoin.click();
});

el.btnCreate.addEventListener('click', () => {
  localStorage.setItem(NAME_KEY, myName());
  createRoom();
});

el.btnJoin.addEventListener('click', () => {
  localStorage.setItem(NAME_KEY, myName());
  const raw = el.codeInput.value;
  const code = normalizeCode(raw);
  if (!isValidCode(code)) {
    el.setupHint.textContent = 'الكود لازم يكون 5 حروف أو أرقام.';
    el.setupHint.classList.add('is-bad');
    el.codeInput.focus();
    return;
  }
  joinRoom(code);
});

/* =========================================================
   إنشاء غرفة
   ========================================================= */

let createAttempts = 0;

function createRoom() {
  teardown();
  S.role = 'host';
  S.me = 0;
  S.code = randomCode();
  S.myName = myName();
  S.oppName = 'خصمك';
  S.state = S.game.newState();
  S.rematch = { mine: false, theirs: false };
  S.inGame = false;

  startHostNet();
  show('wait');
  renderWait();
}

function startHostNet() {
  const net = new Net({ gameId: S.game.id, code: S.code, role: 'host', name: S.myName });
  S.net = net;

  net.on('ready', () => {
    createAttempts = 0;
    el.waitStatus.innerHTML = '<span class="pulse"></span> مستني خصمك يدخل…';
  });

  net.on('code-taken', () => {
    // الكود مستخدم — نجيب كود تاني
    createAttempts += 1;
    if (createAttempts > 6) {
      showModal({
        icon: '!',
        title: 'مش قادر أعمل غرفة',
        text: 'الكودات بتتصادم. جرب تاني بعد شوية.',
        actions: [{ label: 'الرئيسية', primary: true, onClick: () => { teardown(); show('home'); } }],
      });
      return;
    }
    net.destroy();
    S.code = randomCode();
    renderWait();
    startHostNet();
  });

  net.on('peer-open', () => {
    hideBanner();
    el.waitStatus.innerHTML = '<span class="pulse"></span> خصمك دخل، بجهز اللوحة…';
  });

  net.on('data', onHostData);

  net.on('peer-close', () => {
    if (!S.inGame) return;
    S.oppName = S.oppName || 'خصمك';
    showBanner('خصمك خرج من الغرفة. لو رجع بنفس الكود هيكمل من مكانه.', true);
    renderAll();
  });

  net.on('error', (err) => {
    console.warn('[host error]', err);
    if (!S.inGame) {
      el.waitStatus.innerHTML = '<span class="pulse" style="background:#e3796f"></span> فيه مشكلة في الاتصال…';
    }
  });

  net.start();
}

function renderWait() {
  el.roomCode.textContent = S.code || '-----';
  el.waitGame.textContent = `${S.game.name} · ابعت الكود لصاحبك`;
  const link = shareLink();
  el.sharePreview.textContent = shareLine(link);
  el.waitStatus.innerHTML = '<span class="pulse"></span> مستني خصمك يدخل…';
  el.btnCopy.classList.remove('is-done');
  el.btnCopy.querySelector('span').textContent = 'نسخ';
}

function shareLink() {
  const base = location.origin + location.pathname;
  return `${base}?g=${encodeURIComponent(S.game.id)}&r=${encodeURIComponent(S.code)}`;
}

function shareLine(link) {
  return `تعالى نلعب ${S.game.name} على جيمز هَب 🎮\nكود الغرفة: ${S.code}\n${link}`;
}

el.btnCopy.addEventListener('click', async () => {
  const ok = await copyText(shareLine(shareLink()));
  if (ok) {
    el.btnCopy.classList.add('is-done');
    el.btnCopy.querySelector('span').textContent = 'اتنسخ';
    toast('الكود اتنسخ ✓');
    setTimeout(() => {
      el.btnCopy.classList.remove('is-done');
      el.btnCopy.querySelector('span').textContent = 'نسخ';
    }, 2200);
  } else {
    toast('مش قادر أنسخ، اكتب الكود بإيدك', true);
  }
});

el.btnShare.addEventListener('click', async () => {
  const text = shareLine(shareLink());
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (e) { /* المستخدم قفل الشير */ }
  }
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener');
});

el.btnCancel.addEventListener('click', () => {
  teardown();
  show('home');
});

/* =========================================================
   الدخول لغرفة
   ========================================================= */

function joinRoom(code) {
  teardown();
  S.role = 'guest';
  S.me = 1;
  S.code = code;
  S.myName = myName();
  S.oppName = 'خصمك';
  S.state = null;
  S.rematch = { mine: false, theirs: false };
  S.inGame = false;

  el.roomCode.textContent = code;
  el.waitGame.textContent = `${S.game.name} · بندخل الغرفة`;
  el.sharePreview.textContent = '';
  el.btnCopy.style.display = 'none';
  el.btnShare.style.display = 'none';
  el.waitStatus.innerHTML = '<span class="pulse"></span> بندخل الغرفة…';
  show('wait');

  startGuestNet();
}

function startGuestNet() {
  const net = new Net({ gameId: S.game.id, code: S.code, role: 'guest', name: S.myName });
  S.net = net;

  net.on('ready', () => {
    el.waitStatus.innerHTML = '<span class="pulse"></span> بندخل الغرفة…';
  });

  net.on('retrying', () => {
    el.waitStatus.innerHTML = '<span class="pulse"></span> بدور على الغرفة…';
  });

  net.on('peer-open', () => {
    S.reconnecting = false;
    if (S.inGame) hideBanner();
  });

  net.on('data', onGuestData);

  net.on('unavailable', () => {
    if (fatal) return;
    fatal = true;
    if (S.inGame || S.reconnecting) {
      S.reconnecting = false;
      showModal({
        icon: '!',
        title: 'الغرفة اتقفلت',
        text: 'صاحب الغرفة خرج أو قفلها. اطلب منه يعمل غرفة جديدة.',
        actions: [{ label: 'الرئيسية', primary: true, onClick: () => { teardown(); show('home'); } }],
      });
      return;
    }
    showModal({
      icon: '!',
      title: 'الكود غلط',
      text: 'مفيش غرفة بالكود ده. اتأكد من الكود تاني — 5 حروف أو أرقام.',
      actions: [
        { label: 'أكتب الكود تاني', primary: true, onClick: () => { teardown(); openSetup(S.game, S.code); } },
        { label: 'الرئيسية', ghost: true, onClick: () => { teardown(); show('home'); } },
      ],
    });
  });

  net.on('timeout', () => {
    if (S.inGame || S.reconnecting) { tryReconnect(); return; }
    if (fatal) return;
    fatal = true;
    showModal({
      icon: '!',
      title: 'مش قادر أوصل',
      text: 'الاتصال بالغرفة واخد وقت. اتأكد من النت وجرب تاني.',
      actions: [
        { label: 'جرب تاني', primary: true, onClick: () => joinRoom(S.code) },
        { label: 'الرئيسية', ghost: true, onClick: () => { teardown(); show('home'); } },
      ],
    });
  });

  net.on('peer-close', () => {
    if (!S.inGame) return;
    tryReconnect();
  });

  net.on('net-error', () => {
    if (!S.inGame) el.waitStatus.innerHTML = '<span class="pulse" style="background:#e3796f"></span> النت قطع… بنحاول';
  });

  net.on('error', (err) => console.warn('[guest error]', err));

  net.start();
}

/* =========================================================
   إعادة الاتصال
   ========================================================= */

let reconnectAttempts = 0;
let reconnectTimer = null;

function tryReconnect() {
  if (S.reconnecting) return;
  S.reconnecting = true;
  reconnectAttempts = 0;
  showBanner('الاتصال قطع… بحاول أرجع للغرفة.', true);
  renderAll();

  const attempt = () => {
    if (!S.inGame) return;
    reconnectAttempts += 1;
    if (reconnectAttempts > 5) {
      S.reconnecting = false;
      showModal({
        icon: '!',
        title: 'الاتصال قطع',
        text: 'جربت أرجع 5 مرات ومش قادر. لو صاحبك لسه في الغرفة، جرب تاني بعد شوية.',
        actions: [
          { label: 'جرب تاني', primary: true, onClick: () => { S.reconnecting = false; tryReconnect(); } },
          { label: 'الرئيسية', ghost: true, onClick: () => { teardown(); show('home'); } },
        ],
      });
      return;
    }
    if (S.net) S.net.reconnect();
    reconnectTimer = setTimeout(() => {
      if (S.net && S.net.connected) {
        S.reconnecting = false;
        hideBanner();
        toast('رجعت للغرفة ✓');
        renderAll();
      } else {
        attempt();
      }
    }, 2600);
  };

  attempt();
}

/* =========================================================
   رسائل الشبكة
   ========================================================= */

function onHostData(msg) {
  if (!msg || typeof msg !== 'object') return;
  switch (msg.t) {
    case 'hello': {
      S.oppName = cleanName(msg.name) || 'خصمك';
      S.net.send({ t: 'names', host: S.myName, guest: S.oppName });
      if (!S.inGame) enterGame();
      else renderAll();
      pushState();
      break;
    }
    case 'action': {
      applyAction(msg.action, 1);
      break;
    }
    case 'rematch': {
      S.rematch.theirs = true;
      if (S.rematch.mine) doRematch();
      else {
        showBanner('خصمك عايز يلعب تاني — دوس «العب تاني».');
        renderAll();
      }
      break;
    }
    case 'bye': {
      showBanner('خصمك خرج من الغرفة.', true);
      renderAll();
      break;
    }
    default:
      break;
  }
}

function onGuestData(msg) {
  if (!msg || typeof msg !== 'object') return;
  switch (msg.t) {
    case 'welcome': {
      if (!msg.state) return;
      S.state = msg.state;
      S.me = 1;
      S.oppName = S.oppName || 'خصمك';
      S.rematch = { mine: false, theirs: false };
      if (!S.inGame) enterGame();
      else renderAll();
      break;
    }
    case 'names': {
      S.oppName = cleanName(msg.host) || 'خصمك';
      renderAll();
      break;
    }
    case 'state': {
      S.state = msg.state;
      if (msg.reset) S.rematch = { mine: false, theirs: false };
      if (!S.inGame) enterGame();
      else renderAll();
      break;
    }
    case 'full': {
      if (fatal) return;
      fatal = true;
      S.inGame = false;
      showModal({
        icon: '!',
        title: 'الغرفة مليانة',
        text: 'الغرفة فيها لاعبين خلاص — اللعب هنا اتنين بس. اطلب من صاحبك يعمل غرفة جديدة.',
        actions: [{ label: 'الرئيسية', primary: true, onClick: () => { teardown(); show('home'); } }],
      });
      break;
    }
    case 'rematch': {
      S.rematch.theirs = true;
      showBanner('خصمك عايز يلعب تاني — دوس «العب تاني».');
      renderAll();
      break;
    }
    case 'bye': {
      showBanner('صاحب الغرفة خرج.', true);
      renderAll();
      break;
    }
    default:
      break;
  }
}

/* =========================================================
   اللعبة
   ========================================================= */

function enterGame() {
  S.inGame = true;
  hideBanner();
  show('game');
  if (!S.view) {
    S.view = S.game.mount(el.stage, {
      me: S.me,
      send: (action) => doAction(action),
      oppName: S.oppName,
    });
  }
  renderAll();
}

function pushState() {
  if (!S.net) return;
  S.net.send({ t: 'state', state: S.state });
}

function doAction(action) {
  if (S.role === 'host') {
    applyAction(action, 0);
  } else {
    S.net.send({ t: 'action', action });
  }
}

function applyAction(action, player) {
  const res = S.game.act(S.state, action, player);
  if (!res) {
    // حركة مرفوضة: لو اللاعب المحلي، نعيد الرسم بس
    renderAll();
    return;
  }
  S.state = res.state;
  S.rematch = S.rematch;
  renderAll();
  pushState();
}

function isMyTurn() {
  return S.game.turn(S.state) === S.me;
}

function resultOf() {
  return S.game.result(S.state);
}

function renderPlayers() {
  const turn = S.game.turn(S.state);
  const you = S.myName || 'انت';
  const opp = S.oppName || 'خصمك';
  el.players.innerHTML = `
    <span class="player ${turn === S.me ? 'is-turn' : ''}">
      <span class="p-dot"></span><span>${escapeHtml(you)}</span>
    </span>
    <span class="vs">ضد</span>
    <span class="player ${turn !== null && turn !== S.me ? 'is-turn' : ''}">
      <span class="p-dot"></span><span>${escapeHtml(opp)}</span>
    </span>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderTurn() {
  const res = resultOf();
  const turn = S.game.turn(S.state);
  const pill = el.turnText;

  pill.classList.remove('is-waiting', 'is-over');

  if (res) {
    const won = res.winner === S.me;
    const why = res.text ? ` · ${res.text}` : '';
    pill.textContent = res.winner === 'draw' ? `تعادل${why}` : won ? `كسبت${why}` : `خصمك كسب${why}`;
    pill.classList.add('is-over');
    return;
  }
  if (!S.net || !S.net.connected) {
    pill.textContent = 'مستني الاتصال…';
    pill.classList.add('is-waiting');
    return;
  }
  if (turn === S.me) {
    pill.textContent = 'دورك';
  } else {
    pill.textContent = `دور ${S.oppName || 'خصمك'}`;
    pill.classList.add('is-waiting');
  }
}

function rematchLabel() {
  if (S.rematch.mine) return 'مستني موافقة خصمك…';
  return 'العب تاني';
}

function renderActions() {
  const g = S.game;
  const res = resultOf();
  const connected = S.net && S.net.connected;
  el.actions.innerHTML = '';

  const addBtn = (label, cls, onClick, disabled) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ' + cls;
    b.textContent = label;
    b.disabled = !!disabled;
    b.addEventListener('click', onClick);
    el.actions.appendChild(b);
    return b;
  };

  if (g.id === 'snakes' && !res) {
    addBtn('ارمي الزهر', 'btn-primary', () => doAction({ type: 'roll' }), !isMyTurn() || !connected);
  }

  if (g.id === 'chess' && !res) {
    const row = document.createElement('div');
    row.className = 'btn-row';
    el.actions.appendChild(row);
    const resign = document.createElement('button');
    resign.type = 'button';
    resign.className = 'btn btn-ghost btn-sm';
    resign.textContent = 'استسلم';
    resign.disabled = !connected;
    resign.addEventListener('click', confirmResign);
    row.appendChild(resign);
  }

  if (res) {
    addBtn(rematchLabel(), 'btn-primary', onRematch, !connected || S.rematch.mine);
  }
}

function confirmResign() {
  showModal({
    icon: '♚',
    title: 'تستسلم؟',
    text: 'الاستسلام بيسلّم المباراة لخصمك على طول.',
    actions: [
      { label: 'أيوة، استسلم', primary: true, onClick: () => doAction({ type: 'resign' }) },
      { label: 'لأ، أكمل', ghost: true },
    ],
  });
}

function onRematch() {
  S.rematch.mine = true;
  if (S.role === 'host' && S.rematch.theirs) {
    doRematch();
    return;
  }
  S.net.send({ t: 'rematch' });
  if (S.role === 'host' && S.rematch.theirs) doRematch();
  else {
    showBanner('طلبك وصل — مستني موافقة خصمك.');
    renderAll();
  }
}

function doRematch() {
  if (S.role !== 'host') return;
  S.state = S.game.newState();
  S.rematch = { mine: false, theirs: false };
  hideBanner();
  renderAll();
  S.net.send({ t: 'state', state: S.state, reset: true });
}

function renderAll() {
  if (!S.state || !S.view) return;
  renderPlayers();
  renderTurn();
  renderActions();
  S.view.update(S.state, { me: S.me, oppName: S.oppName, send: doAction });
}

el.btnLeave.addEventListener('click', () => {
  const inMatch = S.state && !resultOf();
  const leave = () => {
    if (S.net) S.net.send({ t: 'bye' });
    teardown();
    show('home');
  };
  if (inMatch) {
    showModal({
      icon: '!',
      title: 'تخرج من المباراة؟',
      text: 'لو خرجت، المباراة هتقف عند خصمك.',
      actions: [
        { label: 'أيوة، اخرج', primary: true, onClick: leave },
        { label: 'لأ، أكمل', ghost: true },
      ],
    });
  } else {
    leave();
  }
});

/* =========================================================
   تنظيف
   ========================================================= */

function teardown() {
  fatal = false;
  clearTimeout(reconnectTimer);
  S.reconnecting = false;
  if (S.net) { S.net.destroy(); S.net = null; }
  if (S.view) { try { S.view.destroy(); } catch (e) { /* ignore */ } S.view = null; }
  el.stage.innerHTML = '';
  el.actions.innerHTML = '';
  hideBanner();
  closeModal();
  S.inGame = false;
  S.state = null;
  S.role = null;
  S.rematch = { mine: false, theirs: false };
  el.btnCopy.style.display = '';
  el.btnShare.style.display = '';
}

window.addEventListener('pagehide', () => {
  if (S.net) S.net.send({ t: 'bye' });
});

/* =========================================================
   الإقلاع
   ========================================================= */

function bootFromUrl() {
  const params = new URLSearchParams(location.search);
  let gid = params.get('g');
  let code = params.get('r');

  // دعم الشكل القديم: #g=xo&r=ABCDE
  if ((!gid || !code) && location.hash.length > 1) {
    const hp = new URLSearchParams(location.hash.slice(1));
    gid = gid || hp.get('g');
    code = code || hp.get('r');
  }

  const game = gid && GAMES[gid];
  const clean = normalizeCode(code || '');

  if (game) {
    const saved = localStorage.getItem(NAME_KEY);
    if (isValidCode(clean) && saved) {
      S.myName = saved;
      openSetup(game, clean);
      joinRoom(clean);
      return true;
    }
    openSetup(game, isValidCode(clean) ? clean : '');
    return true;
  }
  return false;
}

buildHome();
if (!bootFromUrl()) show('home');

// للاختبار الآلي: نكشف الحالة
window.__hub = { S, GAMES };
