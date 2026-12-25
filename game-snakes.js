/* =========================================================
   snakes.js — سلم وثعبان
   100 خانة، زهر، سلالم وثعابين قياسية.
   الحالة: { pos:[0,0], turn:0|1, winner:null|0|1, last:{player,roll,from,to,kind}|null }
   kind: move | blocked | ladder | snake
   ========================================================= */

const LADDERS = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
const SNAKES = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };

const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export default {
  id: 'snakes',
  name: 'سلم وثعبان',
  tagline: '100 خانة · زهر · سلالم وثعابين',
  icon: 'ic-snake',
  actionLabel: 'ارمي الزهر',

  newState() {
    return { pos: [0, 0], turn: 0, winner: null, last: null, rolls: 0 };
  },

  act(state, action, player) {
    if (!action || action.type !== 'roll') return null;
    if (state.winner !== null) return null;
    if (state.turn !== player) return null;

    const roll = 1 + Math.floor(Math.random() * 6);
    const from = state.pos[player];
    let to = from + roll;
    let kind = 'move';

    if (to > 100) {
      to = from;
      kind = 'blocked';
    } else if (LADDERS[to]) {
      to = LADDERS[to];
      kind = 'ladder';
    } else if (SNAKES[to]) {
      to = SNAKES[to];
      kind = 'snake';
    }

    const pos = state.pos.slice();
    pos[player] = to;
    const winner = to === 100 ? player : null;

    return {
      state: {
        pos,
        turn: winner === null ? 1 - player : state.turn,
        winner,
        last: { player, roll, from, to, kind },
        rolls: (state.rolls || 0) + 1,
      },
    };
  },

  turn(state) {
    return state.winner === null ? state.turn : null;
  },

  result(state) {
    if (state.winner === null) return null;
    return { winner: state.winner, text: 'وصل 100' };
  },

  mount(el, ctx) {
    el.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'sl-wrap';

    const top = document.createElement('div');
    top.className = 'sl-top';

    const dice = document.createElement('div');
    dice.className = 'sl-dice';
    dice.setAttribute('aria-hidden', 'true');
    const pips = [];
    for (let i = 0; i < 9; i++) {
      const pip = document.createElement('i');
      dice.appendChild(pip);
      pips.push(pip);
    }

    const log = document.createElement('div');
    log.className = 'sl-log';
    log.textContent = 'دوس «ارمي الزهر» لما يكون دورك.';

    top.append(log, dice);

    const board = document.createElement('div');
    board.className = 'sl-board';

    /** خانة رقم → العنصر */
    const cellEls = new Map();

    // 10 صفوف من فوق لتحت: الصف 9 (81-90) في الأول… والصف 0 (1-10) في الآخر.
    // الصفحة RTL، فترتيب العناصر في الـ DOM بيمشي من اليمين للشمال.
    for (let row = 9; row >= 0; row--) {
      const rowEl = document.createElement('div');
      rowEl.className = 'sl-row';
      const base = row * 10;
      const nums = [];
      for (let c = 1; c <= 10; c++) nums.push(base + c);
      // الصف الزوجي: 1 على اليمين → ترتيب تصاعدي في RTL
      // الصف الفردي: 11 على الشمال → ترتيب تنازلي في RTL
      if (row % 2 === 1) nums.reverse();

      for (const n of nums) {
        const cell = document.createElement('div');
        cell.className = 'sl-cell';
        if ((row + n) % 2 === 0) cell.classList.add('is-alt');
        if (LADDERS[n]) cell.classList.add('is-ladder-start');
        if (SNAKES[n]) cell.classList.add('is-snake-start');
        if (n === 100) cell.classList.add('is-100');

        const label = document.createElement('span');
        label.textContent = String(n);
        cell.appendChild(label);

        if (LADDERS[n]) cell.title = `سلم: ${n} → ${LADDERS[n]}`;
        if (SNAKES[n]) cell.title = `ثعبان: ${n} → ${SNAKES[n]}`;

        const tokens = document.createElement('div');
        tokens.className = 'sl-tokens';
        cell.appendChild(tokens);

        cellEls.set(n, cell);
        rowEl.appendChild(cell);
      }
      board.appendChild(rowEl);
    }

    wrap.append(top, board);
    el.appendChild(wrap);

    const tokenEls = [0, 1].map((i) => {
      const t = document.createElement('div');
      t.className = `sl-token t${i}`;
      return t;
    });

    let lastRollShown = null;
    let lastPos = [-1, -1];
    let rolling = false;

    function paintDice(value) {
      const on = new Set(PIPS[value] || []);
      for (let i = 0; i < 9; i++) pips[i].classList.toggle('on', on.has(i));
    }

    function placeTokens(state, animate) {
      for (const el of cellEls.values()) {
        el.querySelector('.sl-tokens').innerHTML = '';
        el.classList.remove('is-hit');
      }
      for (let p = 0; p < 2; p++) {
        const n = state.pos[p];
        if (!n) continue;
        const cell = cellEls.get(n);
        if (!cell) continue;
        const holder = cell.querySelector('.sl-tokens');
        holder.appendChild(tokenEls[p]);
        const moved = animate && lastPos[p] !== n;
        tokenEls[p].classList.toggle('is-hop', moved);
        if (n === state.last?.to && state.last?.player === p) cell.classList.add('is-hit');
      }
      lastPos = state.pos.slice();
    }

    function describe(state, c) {
      const L = state.last;
      if (!L) return 'دوس «ارمي الزهر» لما يكون دورك.';
      const mine = L.player === c.me;
      const who = mine ? 'انت' : (c.oppName || 'خصمك');
      const base = `<b>${who}</b> ${mine ? 'رميت' : 'رمى'} <b>${L.roll}</b>`;
      if (L.kind === 'blocked') return `${base} — بس محتاج رقم مظبوط توصل 100، فضل مكانه.`;
      if (L.kind === 'ladder') return `${base} وطلع سلم من ${L.from + L.roll} لـ <b>${L.to}</b>`;
      if (L.kind === 'snake') return `${base} ونزل بثعبان من ${L.from + L.roll} لـ <b>${L.to}</b>`;
      return `${base} ووصل لخانة <b>${L.to}</b>`;
    }

    function update(state, c) {
      const animate = state.rolls !== lastRollShown;
      if (animate && state.last) {
        const val = state.last.roll;
        if (val !== lastRollShown || true) {
          rolling = true;
          dice.classList.remove('is-rolling');
          void dice.offsetWidth;
          dice.classList.add('is-rolling');
          // دوران سريع للشكل قبل ما يثبت على الرقم
          let ticks = 0;
          const spin = setInterval(() => {
            paintDice(1 + Math.floor(Math.random() * 6));
            if (++ticks >= 5) {
              clearInterval(spin);
              paintDice(val);
              rolling = false;
            }
          }, 55);
          setTimeout(() => dice.classList.remove('is-rolling'), 420);
        }
      } else if (lastRollShown === null) {
        paintDice(state.last ? state.last.roll : 1);
      }
      lastRollShown = state.rolls;

      placeTokens(state, animate);
      log.innerHTML = describe(state, c);
      void rolling;
    }

    return {
      update,
      destroy() { el.innerHTML = ''; },
    };
  },
};
