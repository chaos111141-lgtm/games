/* =========================================================
   xo.js — تيك تاك تو
   الحالة: { cells:[9], turn:0|1, winner:null|0|1|'draw', line:[..]|null }
   ========================================================= */

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

const SVG_X = `<svg viewBox="0 0 48 48" aria-hidden="true">
  <path class="x-line" d="M13 13L35 35" fill="none" stroke="#8fb6ff" stroke-width="5.5" stroke-linecap="round"/>
  <path class="x-line" d="M35 13L13 35" fill="none" stroke="#8fb6ff" stroke-width="5.5" stroke-linecap="round"/>
</svg>`;

const SVG_O = `<svg viewBox="0 0 48 48" aria-hidden="true">
  <circle class="o-line" cx="24" cy="24" r="12.5" fill="none" stroke="#e8c583" stroke-width="5" stroke-linecap="round" transform="rotate(-90 24 24)"/>
</svg>`;

export default {
  id: 'xo',
  name: 'تيك تاك تو',
  tagline: 'تلاتة على التوالي · أسرع لعبة',
  icon: 'ic-xo',
  actionLabel: 'العب تاني',

  newState() {
    return { cells: Array(9).fill(null), turn: 0, winner: null, line: null, moves: 0 };
  },

  /** على المضيف فقط: تطبيق حركة لاعب (0 أو 1) */
  act(state, action, player) {
    if (!action || action.type !== 'move') return null;
    if (state.winner !== null) return null;
    if (state.turn !== player) return null;
    const i = Number(action.i);
    if (!Number.isInteger(i) || i < 0 || i > 8) return null;
    if (state.cells[i]) return null;

    const cells = state.cells.slice();
    cells[i] = player === 0 ? 'x' : 'o';

    let winner = null;
    let line = null;
    for (const L of LINES) {
      const [a, b, c] = L;
      if (cells[a] && cells[a] === cells[b] && cells[b] === cells[c]) {
        winner = player;
        line = L;
        break;
      }
    }
    const moves = state.moves + 1;
    if (winner === null && moves === 9) winner = 'draw';

    return {
      state: {
        cells,
        turn: winner === null ? 1 - player : state.turn,
        winner,
        line,
        moves,
      },
    };
  },

  turn(state) {
    return state.winner === null ? state.turn : null;
  },

  result(state) {
    if (state.winner === null) return null;
    if (state.winner === 'draw') return { winner: 'draw', text: 'اللوحة اتملت' };
    return { winner: state.winner, text: 'خط 3' };
  },

  mount(el, ctx) {
    el.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'xo-wrap';

    const board = document.createElement('div');
    board.className = 'xo-board';
    board.setAttribute('role', 'grid');

    const buttons = [];
    for (let i = 0; i < 9; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'xo-cell';
      b.dataset.i = String(i);
      b.setAttribute('aria-label', `خانة ${i + 1}`);
      b.addEventListener('click', () => {
        if (!b.classList.contains('is-playable')) return;
        ctx.send({ type: 'move', i });
      });
      buttons.push(b);
      board.appendChild(b);
    }

    const score = document.createElement('div');
    score.className = 'xo-score';
    score.innerHTML = `
      <span class="sc"><b style="color:#8fb6ff">X</b> انت</span>
      <span class="sc"><b style="color:#e8c583">O</b> خصمك</span>`;

    wrap.append(board, score);
    el.appendChild(wrap);

    const paints = new Array(9).fill(null);

    function update(state, c) {
      const myMark = c.me === 0 ? 'x' : 'o';
      const playable = state.winner === null && state.turn === c.me;

      for (let i = 0; i < 9; i++) {
        const cell = buttons[i];
        const v = state.cells[i];

        if (v !== paints[i]) {
          if (v) {
            cell.innerHTML = `<span class="mark-in">${v === 'x' ? SVG_X : SVG_O}</span>`;
          } else {
            cell.innerHTML = '';
          }
          paints[i] = v;
        }

        const isWin = state.line && state.line.includes(i);
        cell.classList.toggle('is-win', !!isWin);
        cell.classList.toggle('is-playable', playable && !v);
        cell.disabled = !(playable && !v);
        cell.setAttribute('aria-label', `خانة ${i + 1}${v ? (v === 'x' ? ' — X' : ' — O') : ''}`);
      }

      // لو انا O، نخلي اللوحة تبان من ناحية اللاعب الأول؟ مش مهم في XO
      void myMark;
    }

    return {
      update,
      destroy() { el.innerHTML = ''; },
    };
  },
};
