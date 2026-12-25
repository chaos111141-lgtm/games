/* =========================================================
   chess.js (اللعبة) — شطرنج بقواعد كاملة
   القواعد من chess.js (نسخة محلية في vendor/) — كاستلنج، إن باسان،
   ترقية، كش، مات، وتعادل.
   الحالة: { fen, lastMove, status, winner, check, ply, san }
   ========================================================= */

import { Chess } from './chess-engine.js';

/* ---------- أشكال القطع (SVG) ---------- */

const PIECE_SVG = {
  p: `<circle cx="50" cy="30" r="12"/><path d="M39 45h22l7 31H32z"/><rect x="26" y="74" width="48" height="11" rx="4.5"/>`,
  r: `<path d="M24 16h11v10h9V16h12v10h9V16h11v22l-8 8v24l8 8v10H24V78l8-8V46l-8-8z"/>`,
  n: `<path d="M22 91H78V79L62 74L66 52L78 44L76 36L64 38L58 26L48 22L46 8L36 20L34 32L40 42L34 52L36 66L30 74L22 79Z"/>`,
  b: `<circle cx="50" cy="17" r="6"/><path d="M50 25c15 9 23 20 23 30 0 9-7 16-16 18H43c-9-2-16-9-16-18 0-10 8-21 23-30z"/><rect x="26" y="77" width="48" height="10" rx="4"/>`,
  q: `<path d="M22 26l6 34h44l6-34-13 15-9-23-9 23z"/><circle cx="22" cy="21" r="5.5"/><circle cx="37" cy="12" r="5.5"/><circle cx="63" cy="12" r="5.5"/><circle cx="78" cy="21" r="5.5"/><rect x="24" y="62" width="52" height="8" rx="3"/><rect x="19" y="74" width="62" height="12" rx="5"/>`,
  k: `<path d="M47 4h6v8h8v6h-8v8h-6v-8h-8v-6h8z"/><path d="M32 40c0-9 8-15 18-15s18 6 18 15c0 5-3 8-7 10 5 4 8 10 8 17H31c0-7 3-13 8-17-4-2-7-5-7-10z"/><rect x="21" y="76" width="58" height="11" rx="5"/>`,
};

function pieceMarkup(type) {
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="currentColor">${PIECE_SVG[type]}</g></svg>`;
}

/* ---------- أدوات ---------- */

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function sqToRC(square, flipped) {
  const file = FILES.indexOf(square[0]);
  const rank = parseInt(square[1], 10);
  const row = flipped ? rank - 1 : 8 - rank;
  const col = flipped ? 7 - file : file;
  return { row, col };
}

function rcToSq(row, col, flipped) {
  const rank = flipped ? row + 1 : 8 - row;
  const file = flipped ? 7 - col : col;
  return FILES[file] + rank;
}

function describeStatus(game, status, moverColor) {
  if (status === 'playing') {
    return game.isCheck() ? 'كش!' : null;
  }
  if (status === 'checkmate') return 'كش مات';
  if (status === 'stalemate') return 'تعادل — الملك محبوس';
  if (status === 'draw-material') return 'تعادل — القطع مش كفاية';
  if (status === 'draw-repetition') return 'تعادل — تكرار الحركات';
  if (status === 'draw-fifty') return 'تعادل — 50 حركة من غير أكل أو بيدق';
  if (status === 'draw') return 'تعادل';
  if (status === 'resigned') return 'استسلام';
  void moverColor;
  return null;
}

/* الحالة العامة: chess.js instance واحدة للصفحة (المضيف بس هو اللي بيحرك) */
let game = null;

export default {
  id: 'chess',
  name: 'شطرنج',
  tagline: 'قواعد كاملة · كش مات · استسلام',
  icon: 'ic-chess',
  actionLabel: 'مباراة جديدة',

  newState() {
    game = new Chess();
    return {
      fen: game.fen(),
      lastMove: null,
      status: 'playing',
      winner: null,
      check: false,
      ply: 0,
      san: null,
    };
  },

  act(state, action, player) {
    if (!game) game = new Chess(state.fen);
    const myColor = player === 0 ? 'w' : 'b';

    if (action && action.type === 'resign') {
      if (state.status !== 'playing') return null;
      return {
        state: {
          ...state,
          status: 'resigned',
          winner: 1 - player,
        },
      };
    }

    if (!action || action.type !== 'move') return null;
    if (state.status !== 'playing') return null;
    if (game.turn() !== myColor) return null;

    // لو اللعبة في الذاكرة مش متزامنة مع الحالة، نعيد بناءها من الـ fen
    if (game.fen() !== state.fen) {
      try { game = new Chess(state.fen); } catch (e) { return null; }
    }

    let move;
    try {
      move = game.move({
        from: action.from,
        to: action.to,
        promotion: action.promotion || 'q',
      });
    } catch (e) {
      return null; // حركة غير قانونية
    }
    if (!move) return null;

    let status = 'playing';
    let winner = null;

    if (game.isCheckmate()) {
      status = 'checkmate';
      winner = player;
    } else if (game.isStalemate()) {
      status = 'stalemate';
    } else if (game.isInsufficientMaterial()) {
      status = 'draw-material';
    } else if (game.isThreefoldRepetition()) {
      status = 'draw-repetition';
    } else if (typeof game.isDrawByFiftyMoves === 'function' && game.isDrawByFiftyMoves()) {
      status = 'draw-fifty';
    } else if (game.isDraw()) {
      status = 'draw';
    }

    return {
      state: {
        fen: game.fen(),
        lastMove: { from: move.from, to: move.to, flags: move.flags },
        status,
        winner,
        check: game.isCheck(),
        ply: game.history().length,
        san: move.san,
      },
    };
  },

  turn(state) {
    if (state.status !== 'playing') return null;
    // الدور من الـ fen: الحرف التاني بعد أول مسافة
    const parts = state.fen.split(' ');
    return parts[1] === 'w' ? 0 : 1;
  },

  result(state) {
    if (state.status === 'playing') return null;
    if (state.winner === 0 || state.winner === 1) {
      return {
        winner: state.winner,
        text: state.status === 'resigned' ? 'استسلام' : 'كش مات',
      };
    }
    return { winner: 'draw', text: describeStatus(new Chess(state.fen), state.status) || 'تعادل' };
  },

  mount(el, ctx) {
    const flipped = ctx.me === 1;
    el.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'ch-wrap';

    const board = document.createElement('div');
    board.className = 'ch-board';

    /** مربع → العنصر */
    const squareEls = new Map();

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = rcToSq(row, col, flipped);
        const file = FILES.indexOf(sq[0]);
        const rank = parseInt(sq[1], 10);
        const sqEl = document.createElement('div');
        sqEl.className = 'ch-sq ' + ((file + rank) % 2 === 1 ? 'dark' : 'light');
        sqEl.dataset.square = sq;
        sqEl.setAttribute('role', 'button');
        sqEl.setAttribute('aria-label', sq);
        sqEl.addEventListener('click', () => onSquare(sq));
        squareEls.set(sq, sqEl);
        board.appendChild(sqEl);
      }
    }

    const coords = document.createElement('div');
    coords.className = 'ch-coords';
    coords.innerHTML = flipped
      ? '<span>h1</span><span>a8</span>'
      : '<span>a1</span><span>h8</span>';

    const captured = document.createElement('div');
    captured.className = 'ch-captured';

    wrap.append(board, coords, captured);
    el.appendChild(wrap);

    /* ---------- حالة الواجهة ---------- */

    let selected = null;
    let legalTargets = new Map(); // square -> isCapture
    let lastState = null;
    let lastCtx = ctx;
    let busy = false;
    let pieceEls = new Map(); // square -> el
    let promoted = null; // {from,to} لو مستنيين اختيار الترقية

    const local = { game: null };

    function localGame(state) {
      if (!local.game || local.game.fen() !== state.fen) {
        try { local.game = new Chess(state.fen); } catch (e) { local.game = null; }
      }
      return local.game;
    }

    function myColor() { return lastCtx.me === 0 ? 'w' : 'b'; }

    function canMoveNow(state) {
      if (state.status !== 'playing') return false;
      if (busy) return false;
      return localGame(state)?.turn() === myColor();
    }

    function onSquare(sq) {
      const state = lastState;
      if (!state) return;

      if (promoted) return; // بنستنى اختيار الترقية

      const g = localGame(state);
      if (!g) return;

      // لو في مربع متحدد وضغطنا على هدف قانوني
      if (selected && legalTargets.has(sq)) {
        const needsPromo = (() => {
          const piece = g.get(selected);
          if (!piece || piece.type !== 'p') return false;
          const lastRank = piece.color === 'w' ? '8' : '1';
          return sq[1] === lastRank;
        })();

        if (needsPromo) {
          openPromotion(selected, sq);
          return;
        }
        sendMove(selected, sq, null);
        return;
      }

      // اختيار قطعة
      const piece = g.get(sq);
      if (piece && piece.color === myColor() && canMoveNow(state)) {
        if (selected === sq) { clearSelection(); return; }
        selected = sq;
        legalTargets = new Map();
        const moves = g.moves({ square: sq, verbose: true });
        for (const m of moves) legalTargets.set(m.to, !!(m.captured || m.flags.includes('e')));
        paint(state);
        return;
      }

      clearSelection();
      paint(state);
    }

    function sendMove(from, to, promotion) {
      clearSelection();
      busy = true;
      ctx.send({ type: 'move', from, to, promotion });
      paint(lastState);
      // لو الرد اتأخر، نفك القفل
      setTimeout(() => { busy = false; if (lastState) paint(lastState); }, 2200);
    }

    function clearSelection() {
      selected = null;
      legalTargets = new Map();
    }

    /* ---------- اختيار الترقية ---------- */

    let promoEl = null;
    function openPromotion(from, to) {
      if (promoEl) return;
      promoEl = document.createElement('div');
      promoEl.className = 'promo-backdrop';
      promoEl.innerHTML = `
        <div class="promo">
          <h4>ترقية البيدق</h4>
          <div class="promo-opts">
            ${['q', 'r', 'b', 'n'].map((t) => `<button class="promo-opt" type="button" data-piece="${t}">${pieceMarkup(t)}</button>`).join('')}
          </div>
        </div>`;
      promoEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-piece]');
        if (btn) {
          const type = btn.dataset.piece;
          closePromotion();
          sendMove(from, to, type);
        } else if (e.target === promoEl) {
          closePromotion();
        }
      });
      document.body.appendChild(promoEl);
      promoted = { from, to };
    }

    function closePromotion() {
      promoted = null;
      if (promoEl) { promoEl.remove(); promoEl = null; }
    }

    /* ---------- الرسم ---------- */

    function paint(state) {
      lastState = state;
      const g = localGame(state);
      const last = state.lastMove;

      // كاستلنج: ننقل الرخ قبل الحلقة عشان يتحرك بأنيميشن
      if (last && last.flags && pieceEls.size) {
        if (last.flags.includes('k') || last.flags.includes('q')) {
          const rank = last.to[1];
          const rookFrom = (last.flags.includes('k') ? 'h' : 'a') + rank;
          const rookTo = (last.flags.includes('k') ? 'f' : 'd') + rank;
          const rookEl = pieceEls.get(rookFrom);
          if (rookEl) {
            pieceEls.delete(rookFrom);
            pieceEls.set(rookTo, rookEl);
          }
        }
      }

      const next = new Map();

      if (g) {
        for (let row = 0; row < 8; row++) {
          for (let col = 0; col < 8; col++) {
            const sq = rcToSq(row, col, flipped);
            const piece = g.get(sq);
            if (!piece) continue;

            const key = piece.color + piece.type;
            let el = null;

            // القطعة اللي اتحركت: ناخد عنصرها من المربع القديم
            if (last && last.to === sq) {
              const prevEl = pieceEls.get(last.from);
              if (prevEl && prevEl.dataset.piece === key) el = prevEl;
            }
            if (!el) {
              const prevEl = pieceEls.get(sq);
              if (prevEl && prevEl.dataset.piece === key) el = prevEl;
            }

            if (!el) {
              el = document.createElement('div');
              el.className = `ch-piece ${piece.color} is-new`;
              el.dataset.piece = key;
              el.innerHTML = pieceMarkup(piece.type);
              setTimeout(() => el.classList.remove('is-new'), 260);
              board.appendChild(el);
            }

            el.dataset.piece = key;
            const { row: r, col: c } = sqToRC(sq, flipped);
            el.style.left = `${c * 12.5}%`;
            el.style.top = `${r * 12.5}%`;
            next.set(sq, el);
          }
        }
      }

      // شيل القطع اللي اتاكلت — بس اللي مش مستخدمة في أي مربع جديد
      const used = new Set(next.values());
      for (const [, el] of pieceEls) {
        if (!used.has(el)) el.remove();
      }
      pieceEls = next;

      // تظليل المربعات
      const kingSq = (() => {
        if (!state.check || !g) return null;
        const color = g.turn();
        for (const [sq, el] of next) {
          if (el.dataset.piece === color + 'k') return sq;
        }
        return null;
      })();

      for (const [sq, sqEl] of squareEls) {
        sqEl.classList.toggle('is-sel', sq === selected);
        sqEl.classList.toggle('is-last', !!(last && (last.from === sq || last.to === sq)));
        sqEl.classList.toggle('is-check', sq === kingSq);

        const oldDot = sqEl.querySelector('.ch-dot');
        if (legalTargets.has(sq)) {
          if (!oldDot) {
            const dot = document.createElement('span');
            dot.className = 'ch-dot' + (legalTargets.get(sq) ? ' is-capture' : '');
            sqEl.appendChild(dot);
          }
        } else if (oldDot) {
          oldDot.remove();
        }
      }

      // القطع المأسورة
      const counts = { w: {}, b: {} };
      for (const [, el] of next) {
        const color = el.dataset.piece[0];
        const type = el.dataset.piece[1];
        counts[color][type] = (counts[color][type] || 0) + 1;
      }
      const initial = { p: 8, n: 2, b: 2, r: 2, q: 1 };
      const taken = [];
      for (const type of ['q', 'r', 'b', 'n', 'p']) {
        const missingW = Math.max(0, initial[type] - (counts.w[type] || 0));
        const missingB = Math.max(0, initial[type] - (counts.b[type] || 0));
        for (let i = 0; i < missingW; i++) taken.push(`<span style="color:#fbf6ec">${pieceMarkup(type)}</span>`);
        for (let i = 0; i < missingB; i++) taken.push(`<span style="color:#9aa0ad">${pieceMarkup(type)}</span>`);
      }
      captured.innerHTML = taken.join('');
      captured.style.flexWrap = 'wrap';
    }

    function update(state, c) {
      lastCtx = c;
      if (state.ply !== lastState?.ply) {
        clearSelection();
        busy = false;
      }
      paint(state);
    }

    return {
      update,
      destroy() {
        closePromotion();
        el.innerHTML = '';
      },
    };
  },
};
