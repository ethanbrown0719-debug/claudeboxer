// Keeps the career and the player's own boxer with their account when the game is published on claude.ai.
// Anywhere else there is no `claude.use`, nothing here does any work, and progress stays in the browser's storage.

const fights = c => (c ? c.rec[0] + c.rec[1] + c.rec[2] : 0);
const okCar = c => !!c && Array.isArray(c.order) && c.order.includes('me') && Array.isArray(c.rec) && c.rec.length === 4;
const plain = o => JSON.parse(JSON.stringify(o ?? null));

// Which copy of the progress to keep: 'ours' (this browser), 'theirs' (the account) or 'same'.
// Normally the later change wins. A browser that has never been in step with the account is judged by fights
// instead, so a career begun before the account answered cannot replace a longer one.
export function choose(ours, theirs) {
  if (!theirs) return ours.car || ours.made ? 'ours' : 'same';
  if (ours.at === theirs.at) return 'same';
  if (ours.syn) return ours.at > theirs.at ? 'ours' : 'theirs';
  if (!ours.car && !ours.made) return 'theirs';
  const a = fights(ours.car),
    b = fights(theirs.car);
  return a === b ? (ours.at > theirs.at ? 'ours' : 'theirs') : a > b ? 'ours' : 'theirs';
}

export class Cloud {
  constructor(app) {
    this.app = app;
    this.doc = null;
    this.live = false; // true once the account's own copy has been read; nothing is written before that
    this.state = 'off'; // off, wait, on
    this.first = Promise.resolve();
    this.held = null; // a newer copy that arrived in the middle of a fight
  }
  open() {
    if (this.state !== 'off' || typeof window === 'undefined' || typeof window.claude?.use !== 'function') return;
    this.state = 'wait';
    this.first = new Promise(r => (this.answered = r));
    this.connect().catch(() => this.close());
  }
  close() {
    this.live = false;
    this.state = 'closed';
    this.answered?.();
  }
  async connect() {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const id = db && user ? await user.id() : null;
    if (!id) return this.close();
    this.doc = db.doc(`data/users/${id}/progress`);
    this.doc.onSnapshot(
      s => {
        if (s.metadata.fromCache || s.metadata.hasPendingWrites) return; // wait for the store itself
        this.live = true;
        this.state = 'on';
        const d = s.exists ? s.data() : null;
        this.take(d && { car: okCar(d.car) ? plain(d.car) : null, made: plain(d.made), at: +d.at || 0 });
        this.answered();
      },
      () => this.close(),
    );
  }
  take(d) {
    if (this.app.mode !== 'menu') {
      this.held = { d };
      return;
    }
    this.held = null;
    const w = choose(this.app.save, d);
    if (w === 'theirs') this.app.adopt(d);
    else {
      this.app.save.syn = 1;
      if (w === 'ours') this.push();
      else this.app.keep();
    }
  }
  settle() {
    // back at the menu: deal with anything that arrived during the fight
    if (this.held) this.take(this.held.d);
  }
  async push() {
    if (!this.live) return;
    if (this.busy) {
      this.again = true;
      return;
    }
    this.busy = true;
    try {
      do {
        this.again = false;
        await this.send();
      } while (this.again);
      this.app.keep();
    } catch {
      this.close(); // read-only or out of reach: this browser still has everything
    } finally {
      this.busy = false;
    }
  }
  async send(second) {
    const s = this.app.save;
    try {
      await this.doc.set({ car: plain(s.car), made: plain(s.made), at: s.at });
    } catch (e) {
      if (second || e?.code !== 'unavailable') throw e;
      await new Promise(r => setTimeout(r, 1200 + Math.random() * 1800));
      return this.send(true);
    }
  }
}
