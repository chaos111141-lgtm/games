/* =========================================================
   net.js — غرف PeerJS
   المضيف (host) هو اللي بيحكم اللعبة، والضيف (guest) بيبعت حركات.
   السيرفر: PeerJS cloud العام (0.peerjs.com) — من غير تسجيل.
   ========================================================= */

const ID_PREFIX = 'ghub1';
// من غير O و I و L (عشان مش تتلخبط مع 0 و 1)، وفي المقابل 0 و 1 مسموحين
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ01';
export const CODE_LENGTH = 5;

export function randomCode(len = CODE_LENGTH) {
  const bytes = new Uint8Array(len);
  if (globalThis.crypto && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

export function normalizeCode(raw) {
  // نحوّل الحروف المتلخبطة: O→0، I/L→1، ونشيل أي حاجة مش من الأبجدية
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return cleaned.split('').filter((c) => CODE_ALPHABET.includes(c)).join('').slice(0, CODE_LENGTH);
}

export function isValidCode(code) {
  return typeof code === 'string'
    && code.length === CODE_LENGTH
    && code.split('').every((c) => CODE_ALPHABET.includes(c));
}

export function peerIdFor(gameId, code) {
  return `${ID_PREFIX}-${gameId}-${String(code).toLowerCase()}`;
}

/** حالة الغرفة على الواجهة */
export class Net {
  /**
   * @param {{gameId:string, code:string, role:'host'|'guest', name?:string}} opts
   */
  constructor(opts) {
    this.gameId = opts.gameId;
    this.code = opts.code;
    this.role = opts.role;
    this.name = opts.name || '';
    this.peer = null;
    this.conn = null;
    this.closed = false;
    this._listeners = new Map();
    this._attempts = 0;
    this._retryTimer = null;
    this._failed = false;
  }

  on(evt, fn) {
    if (!this._listeners.has(evt)) this._listeners.set(evt, []);
    this._listeners.get(evt).push(fn);
    return this;
  }

  _emit(evt, ...args) {
    const list = this._listeners.get(evt);
    if (!list) return;
    for (const fn of list) {
      try { fn(...args); } catch (err) { console.error('[net]', evt, err); }
    }
  }

  get connected() {
    return !!(this.conn && this.conn.open);
  }

  start() {
    if (this.role === 'host') this._startHost();
    else this._startGuest();
    return this;
  }

  /* ------------------------- host ------------------------- */

  _startHost() {
    const id = peerIdFor(this.gameId, this.code);
    const peer = new Peer(id, { debug: 0 });
    this.peer = peer;

    peer.on('open', () => this._emit('ready', id));

    peer.on('connection', (conn) => {
      // الغرفة لاعبين بس: لو في حد موجود، نرفض التالت بلطف
      if (this.conn && this.conn.open) {
        const reject = () => {
          try { conn.send({ t: 'full' }); } catch (e) { /* ignore */ }
          setTimeout(() => { try { conn.close(); } catch (e) { /* ignore */ } }, 800);
        };
        if (conn.open) reject(); else conn.on('open', reject);
        return;
      }

      this.conn = conn;

      conn.on('open', () => {
        // لو حد تاني اتصل في نفس اللحظة وخد مكانه، نرفض القديم
        if (this.conn !== conn) {
          try { conn.send({ t: 'full' }); } catch (e) { /* ignore */ }
          setTimeout(() => { try { conn.close(); } catch (e) { /* ignore */ } }, 600);
          return;
        }
        this._emit('peer-open');
        this.send({ t: 'welcome', role: 'host', code: this.code, game: this.gameId });
      });
      conn.on('data', (data) => this._emit('data', data));
      conn.on('close', () => {
        if (this.conn !== conn) return;
        this.conn = null;
        this._emit('peer-close');
      });
      conn.on('error', (err) => this._emit('peer-error', err));
    });

    peer.on('error', (err) => {
      const type = err && err.type;
      if (type === 'unavailable-id') this._emit('code-taken');
      else if (type === 'peer-unavailable') { /* الضيف اللي جرّب ومش موجود — نتجاهل */ }
      else this._emit('error', err);
    });

    peer.on('disconnected', () => {
      if (this.closed) return;
      try { peer.reconnect(); } catch (e) { /* ignore */ }
    });
  }

  /* ------------------------- guest ------------------------ */

  _startGuest() {
    const peer = new Peer({ debug: 0 });
    this.peer = peer;

    peer.on('open', () => {
      this._emit('ready', peer.id);
      this._connect();
    });

    peer.on('error', (err) => {
      const type = err && err.type;
      if (type === 'peer-unavailable') this._onUnavailable();
      else if (type === 'network' || type === 'server-error') this._emit('net-error', err);
      else if (type === 'unavailable-id') { /* id عشوائي — مش متوقع */ }
      else this._emit('error', err);
    });

    peer.on('disconnected', () => {
      if (this.closed) return;
      try { peer.reconnect(); } catch (e) { /* ignore */ }
    });
  }

  _onUnavailable() {
    // PeerJS بيقول peer-unavailable لما مفيش حد مسجل بالكود ده،
    // وساعتها بيقفل الاتصال بالسيرفر — فإعادة المحاولة على نفس الكائن ملهاش فايدة.
    if (this.closed || this._failed) return;
    this._failed = true;
    this._emit('unavailable');
  }

  _connect() {
    if (this.closed || this._failed || !this.peer) return;
    const target = peerIdFor(this.gameId, this.code);
    let conn;
    try {
      conn = this.peer.connect(target, { reliable: true, serialization: 'json' });
    } catch (err) {
      this._emit('error', err);
      return;
    }
    this.conn = conn;
    this._attempts += 1;

    const openTimer = setTimeout(() => {
      if (!conn.open && !this._failed && !this.closed) {
        try { conn.close(); } catch (e) { /* ignore */ }
        this._emit('timeout');
      }
    }, 14000);

    conn.on('open', () => {
      clearTimeout(openTimer);
      this._attempts = 0;
      this._emit('peer-open');
      this.send({ t: 'hello', name: this.name });
    });
    conn.on('data', (data) => this._emit('data', data));
    conn.on('close', () => {
      clearTimeout(openTimer);
      if (this.conn !== conn) return;
      this.conn = null;
      this._emit('peer-close');
    });
    conn.on('error', (err) => {
      clearTimeout(openTimer);
      this._emit('peer-error', err);
    });
  }

  /** محاولة رجوع بعد قطع الاتصال (الضيف) */
  reconnect() {
    if (this.closed) return;
    this._attempts = 0;
    this._failed = false;
    if (!this.peer || this.peer.destroyed) {
      this._startGuest();
      return;
    }
    if (this.peer.disconnected) {
      try { this.peer.reconnect(); } catch (e) { /* ignore */ }
    }
    this._connect();
  }

  send(msg) {
    if (this.conn && this.conn.open) {
      try { this.conn.send(msg); return true; } catch (e) { return false; }
    }
    return false;
  }

  destroy() {
    this.closed = true;
    clearTimeout(this._retryTimer);
    try { if (this.conn) this.conn.close(); } catch (e) { /* ignore */ }
    try { if (this.peer) this.peer.destroy(); } catch (e) { /* ignore */ }
    this.conn = null;
    this.peer = null;
  }
}
