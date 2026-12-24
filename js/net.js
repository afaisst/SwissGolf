// SwissGolf – playing together on the same Wi-Fi, part 1: the connection to the host helper (multiplayer/host.pl) and
// the lobby on the front page. Part 2, what happens during the round, is js/netgame.js (loaded with the 3D engine).
//
// Everybody walks and drives on their own computer. One browser is "in control" at any time (room.ctl) – normally the one of
// the player whose turn it is: only there the ball can be hit. See multiplayer/host.pl for the messages.
'use strict';

const NET = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const COLS = { red: '#d52b1e', blue: '#1f6fd6', yellow: '#f2c230', purple: '#8a3fd1' };
  const TEES = { m: [['yellow', 'Yellow'], ['white', 'White']], f: [['red', 'Red'], ['blue', 'Blue']] };
  let helper = null, room = null, es = null, last = null, offline = false, sig = '', leaving = false, startedRid = 0, notice = '', seats = null;

  // this browser tab's secret seat number (kept when the page is reloaded)
  const id = (() => {
    const mk = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
    try { const v = sessionStorage.getItem('swissgolf.seat') || mk(); sessionStorage.setItem('swissgolf.seat', v); return v; } catch (e) { return mk(); }
  })();
  // who I am in the lobby (starts with the first player of the normal start page)
  const mine = (() => { try {
    const v = JSON.parse(localStorage.getItem('swissgolf.netme')) || (JSON.parse(localStorage.getItem('swissgolf.players')) || [])[0]; if (v) return v;
  } catch (e) { } return { name: '', color: 'red', sex: 'm', tee: 'yellow' }; })();
  const saveMine = () => { try { localStorage.setItem('swissgolf.netme', JSON.stringify(mine)); } catch (e) { } };

  /* ---------- connection ---------- */
  let queue = [], busy = false;
  function send(type, ...parts) {
    if (!helper) return;
    if (type === 'f' && queue.length > 40) return;                     // the network is behind: skip pictures, never turns
    queue.push(parts.length ? type + '\t' + parts.join('\t') : type); pump();
  }
  async function pump() {
    if (busy || !queue.length) return;
    busy = true; const lines = queue; queue = [];
    const ab = new AbortController(), t = setTimeout(() => ab.abort(), 8000);
    try { await fetch('/mp/send?id=' + id, { method: 'POST', headers: { 'X-SwissGolf': '1' }, body: lines.join('\n'), signal: ab.signal }); }
    catch (e) { queue = lines.filter(l => l[0] !== 'f' && l[0] !== 'p').concat(queue); await new Promise(r => setTimeout(r, 700)); }
    clearTimeout(t); busy = false; if (queue.length) pump();
  }
  const game2 = () => typeof NETG !== 'undefined' ? NETG : null;
  function connect() {
    if (es) es.close();
    es = new EventSource('/mp/events?id=' + id);
    const on = (type, fn) => es.addEventListener(type, e => { let d; try { d = JSON.parse(e.data); } catch (er) { return; } fn(d); });
    es.onopen = () => { offline = false; render(); };
    es.onerror = () => { offline = true; render(); if (es.readyState === 2) setTimeout(connect, 2000); };
    on('room', d => {
      if (room && d.phase === 'play' && d.rid === room.rid && d.n < room.n) { d.ctl = room.ctl; d.n = room.n; }       // sent before our last turn arrived
      room = d; roomChanged();
    });
    on('s', d => { if (d.st) last = d; else if (last) Object.assign(last, d); if (d.seats) seats = d.seats; if (room) { room.ctl = d.ctl; room.n = d.n; } game2()?.recv('s', d); });
    on('c', d => { if (last) Object.assign(last, d); if (room) { room.ctl = d.ctl; room.n = d.n; } game2()?.recv('c', d); });
    on('g', d => { seats = d; game2()?.recv('g', d); });
    for (const k of ['f', 'e', 'q', 'v']) on(k, d => game2()?.recv(k, d));
    on('no', d => { notice = d === 'full' ? 'The game is full – four players at most.' : 'A round is being played. Wait until it is over, or enter the name you had to take your place again.'; sig = ''; render(); });
    on('saved', d => game2()?.recv('saved', d));
    on('dup', () => { es.close(); es = null; helper = null; notice = 'This game is open in another tab.'; sig = ''; render(); });
  }
  setInterval(() => { if (room && room.you) send('p'); }, 5000);
  addEventListener('pagehide', () => { if (es) es.close(); });

  const me = () => room && room.players.find(p => p.pid === room.you) || null;
  const isHost = () => !!room && !!room.you && room.host === room.you;
  // same rule as control_for() in host.pl
  function controlFor(i) {
    const p = room.players[i]; if (!p || p.online) return p ? p.pid : 0;
    const h = room.players.find(q => q.pid === room.host && q.online) || room.players.find(q => q.online); return h ? h.pid : p.pid;
  }
  function roomChanged() {
    if (room.phase === 'lobby') { leaving = false; if (!room.you && game2()?.on()) notice = 'The host program was restarted. The host can continue the round under “Saved rounds”.'; last = seats = null; startedRid = 0; }
    else if (me()?.online && !leaving && startedRid !== room.rid) {                // the host teed off (or this page was reloaded during the round)
      startedRid = room.rid;
      const s = room.setup;
      menu.startNet(s.course, { net: true, hole: +s.hole || 1, weather: s.weather, wind: s.wind, teeTime: +s.teeTime || 600,
        players: room.players.map((p, i) => ({ name: p.name, color: p.color, sex: p.sex, tee: p.tee, cart: p.cart || i + 1, clubRef: p.clubRef, clubM: p.clubM, clubF: p.clubF })) });
    }
    game2()?.recv('room', room);
    render();
  }
  // (the cart chosen for network rounds is kept apart from the one of the normal start page, where cart 1 is the default for everybody)
  const sendMe = () => send('j', JSON.stringify({ ...mine, cart: mine.netCart }));
  function join() { leaving = false; notice = ''; saveMine(); sendMe(); }
  function leave() { leaving = true; startedRid = 0; send('l'); }

  /* ---------- rounds saved on the host computer ---------- */
  const relPar = (course, scores) => {                                     // 'E', '+3' … or '' before the first hole is done
    const H = SWISSGOLF.courses[course]?.holes || {}, n = Object.keys(scores || {}).filter(k => scores[k]); if (!n.length) return '';
    const d = n.reduce((a, k) => a + scores[k] - (H[k]?.par || 0), 0); return d === 0 ? 'E' : d > 0 ? '+' + d : String(d);
  };
  const saveHead = v => `<b>${esc(SWISSGOLF.courses[v.course]?.name || v.course)}</b><small><span>Hole ${+v.hole}</span> · <span translate="no">${esc(new Date(v.date * 1000).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' }))}</span></small>`;
  function saveList() {
    if (!room.saves) return '';
    return '<h4>Saved rounds</h4>' + room.saves.map(v => `<div class="nsave"><div>${saveHead(v)}
      <small>${v.players.map(q => `<span style="color:${COLS[q.color] || '#fff'}">●</span> ${esc(q.name)} ${relPar(v.course, q.scores)}`).join(' &nbsp;')}</small></div>
      <button data-load="${esc(v.id)}">Continue</button><button data-del="${esc(v.id)}" title="Delete">×</button></div>`).join('');
  }
  // a saved round has been picked: everybody says who they are (the right name is recognised by itself)
  function loadPanel(p, host) {
    const v = room.load, by = i => room.players.find(q => q.seat === i), free = v.players.filter((q, i) => !by(i));
    return `<h4>Continue a saved round</h4><div class="nsave"><div>${saveHead(v)}</div></div>
      ${v.players.map((q, i) => { const w = by(i), r = relPar(v.course, q.scores); return `<div class="np"><i style="background:${COLS[q.color] || '#fff'}"></i><b>${esc(q.name)}</b>${r ? `<em>${r}</em>` : ''}
        ${w ? `<span>${w.pid === room.you ? 'you' : 'is here'}</span>` : `<button class="nthat" data-seat="${i}">That's me</button>`}</div>`; }).join('')}
      ${!p || p.seat === undefined ? '<p class="nwait">Which player are you?</p>' : host ? `<button class="big" data-a="go">Continue round</button>${free.length ? '<p class="hint">Those who are not here wait until they join. You can play a shot for them when it is their turn.</p>' : ''}` : '<p class="nwait">Waiting for the host to continue the round…</p>'}
      ${host ? '<button class="nlink" data-load="">Start a new round instead</button>' : p ? '<button class="nlink" data-a="leave">Leave</button>' : ''}`;
  }

  /* ---------- front page: "Wi-Fi game" ---------- */
  function sel(name, opts, val) { return `<select data-f="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`; }
  function setup() {                                                       // what the host has chosen, with defaults
    const s = Object.assign({}, room.setup), S = menu.store, ids = SWISSGOLF.registry.map(r => r.id).filter(i => SWISSGOLF.courses[i]);
    if (!ids.includes(s.course)) s.course = ids.includes(S.get('course', '')) ? S.get('course', '') : ids[0];
    const holes = Object.keys(SWISSGOLF.courses[s.course]?.holes || { 1: 1 }).map(Number);
    if (!holes.includes(+s.hole)) s.hole = holes[0];
    s.weather = s.weather || S.get('weather', 'fair'); s.wind = s.wind || S.get('wind', 'medium'); s.teeTime = s.teeTime || +S.get('teetime', 600) || 600;
    return s;
  }
  function render() {
    const box = $('netBody'); if (!box || $('menu').classList.contains('hidden')) return;
    const s = JSON.stringify([helper, room && { ...room, ctl: 0, n: 0 }, offline, notice, mine]); if (s === sig) return; sig = s;
    const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.f : null;
    if (!helper) { box.innerHTML = howTo(); return; }
    if (!room) { box.innerHTML = '<p class="hint">Connecting…</p>'; return; }
    const url = 'http://' + (room.addr[0] || location.hostname) + ':' + room.port, p = me(), playing = room.phase === 'play', host = isHost();
    const list = room.players.map(q => `<div class="np ${q.online ? '' : 'away'}"><i style="background:${COLS[q.color]}"></i><b>${esc(q.name)}</b>${q.pid === room.you ? '<em>you</em>' : ''}${q.pid === room.host ? '<em>host</em>' : ''}${q.online ? '' : '<em>away</em>'}<span>Cart ${q.cart}</span>
      ${host && !playing && q.pid !== room.you ? `<button data-kick="${q.pid}" title="Remove player">−</button>` : ''}</div>`).join('') || '<p class="hint">Nobody has joined yet.</p>';
    let right = '';
    const away = playing ? room.players.filter(q => !q.online) : [];
    if (room.load && !playing) right = loadPanel(p, host);
    else if (!p && playing) right = `<h4>A round is being played</h4>${away.length ? '<p>Take your place again:</p>' + away.map(q => `<div class="np"><i style="background:${COLS[q.color]}"></i><b>${esc(q.name)}</b><button class="nthat" data-back="${q.pid}">That's me</button></div>`).join('') : '<p class="hint">Nobody is missing. Wait until the round is over.</p>'}`;
    else if (!p) right = `<h4>Join the game</h4>${meForm()}<button class="big" data-a="join">Join</button>`;
    else if (playing) right = `<h4>A round is being played</h4><button class="big" data-a="join">Back to the round</button>${host ? '<button class="nlink" data-a="end">End the round for everybody</button><p class="hint">It stays saved, so you can continue it later.</p>' : ''}`;
    else if (host) right = `<h4>Your player</h4>${meForm()}<h4>Round</h4>${hostForm()}<button class="big" data-a="go" ${room.players.length < 2 ? 'disabled' : ''}>${room.players.length < 2 ? 'Waiting for players…' : 'Tee off'}</button><button class="nlink" data-a="leave">Leave</button>`;
    else right = `<h4>Your player</h4>${meForm()}<p class="nwait">Waiting for the host to tee off…</p><button class="nlink" data-a="leave">Leave</button>`;
    box.innerHTML = `${offline ? '<p class="nwarn">No connection to the host computer – trying again…</p>' : ''}${notice ? `<p class="nwarn">${notice}</p>` : ''}
      <div class="round-grid"><div><h4>Other computers open this address</h4><div class="naddr" translate="no">${esc(url)}</div>
      <p class="hint">In any browser on the same Wi-Fi. There is nothing to install.</p>
      <h4>Players</h4>${list}${room.load ? '' : saveList()}</div><div>${right}</div></div>`;
    wire(box); if (focus) box.querySelector(`[data-f="${focus}"]`)?.focus();
  }
  function meForm() {
    if (!TEES[mine.sex === 'f' ? 'f' : 'm'].some(t => t[0] === mine.tee)) mine.tee = TEES[mine.sex === 'f' ? 'f' : 'm'][0][0];
    const taken = room.players.filter(q => q.pid !== room.you).map(q => q.color), cur = me()?.color || mine.color, f = +mine.clubF || 1;
    return `<div class="nme"><input data-f="name" maxlength="6" placeholder="NAME" spellcheck="false" value="${esc(mine.name)}">
      <div class="pl-cols">${Object.entries(COLS).map(([c, css]) => `<button class="pl-col ${c === cur ? 'sel' : ''}" data-col="${c}" style="--c:${css}" title="${c}" ${taken.includes(c) ? 'disabled' : ''}></button>`).join('')}</div>
      <div class="pl-sex"><button data-sex="m" class="${mine.sex !== 'f' ? 'sel' : ''}" title="male">♂</button><button data-sex="f" class="${mine.sex === 'f' ? 'sel' : ''}" title="female">♀</button></div></div>
      <div class="row2"><div><label>Tee</label>${sel('tee', TEES[mine.sex === 'f' ? 'f' : 'm'], mine.tee)}</div><div><label>Club distances</label><button class="nclub" data-a="club">${Math.round(f * 100)} %</button></div></div>
      <label>Golf cart</label>${cartSel()}<p class="hint">Two players on the same cart share it.</p>`;
  }
  function cartSel() {                                                     // carts 1–4 with who is in them, two players at most
    const inCart = c => room.players.filter(q => q.pid !== room.you && q.cart === c);
    const cur = me()?.cart || [mine.netCart, 1, 2, 3, 4].find((c, i) => c && inCart(c).length < (i ? 1 : 2));
    return `<select data-f="cart">${[1, 2, 3, 4].map(c => { const w = inCart(c), full = w.length > 1;
      return `<option value="${c}" ${c === cur ? 'selected' : ''} ${full ? 'disabled' : ''}>Cart ${c}${w.length ? ' · ' + w.map(q => esc(q.name)).join(', ') : ''}${full ? ' (full)' : ''}</option>`; }).join('')}</select>`;
  }
  function hostForm() {
    const s = setup(), holes = SWISSGOLF.courses[s.course]?.holes || {}, opts = i => [...$(i).options].map(o => [o.value, o.dataset.en || o.textContent]);
    return `<label>Course</label>${sel('course', SWISSGOLF.registry.filter(r => SWISSGOLF.courses[r.id]).map(r => [r.id, SWISSGOLF.courses[r.id].name]), s.course)}
      <div class="row2"><div><label>Start at</label>${sel('hole', Object.keys(holes).map(n => [n, `Hole ${n}`]), s.hole)}</div><div><label>Tee time</label>${sel('teeTime', opts('todSel'), s.teeTime)}</div></div>
      <div class="row2"><div><label>Weather</label>${sel('weather', opts('weatherSel'), s.weather)}</div><div><label>Wind</label>${sel('wind', opts('windSel'), s.wind)}</div></div>`;
  }
  function wire(box) {
    const changed = () => { saveMine(); if (me()) sendMe(); sig = ''; render(); };
    const nm = box.querySelector('[data-f="name"]');
    if (nm) {
      nm.oninput = () => { nm.value = nm.value.replace(/[^\p{L}\p{N} .\-]/gu, '').slice(0, 6); mine.name = nm.value.toUpperCase(); saveMine(); };
      nm.onchange = () => { if (me()) changed(); };
      nm.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { if (me()) nm.blur(); else join(); } };
    }
    box.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { mine.color = b.dataset.col; changed(); });
    box.querySelectorAll('[data-sex]').forEach(b => b.onclick = () => { mine.sex = b.dataset.sex; changed(); });
    box.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => send('k', b.dataset.kick));
    box.querySelectorAll('[data-load]').forEach(b => b.onclick = () => { if (!me()) join(); send('load', b.dataset.load); });
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (b.classList.contains('sure')) { if (!me()) join(); send('x', b.dataset.del); } else { b.classList.add('sure'); b.textContent = 'Delete?'; setTimeout(() => { b.classList.remove('sure'); b.textContent = '×'; }, 4000); } });
    const joinAs = name => { leaving = false; notice = ''; send('j', JSON.stringify({ ...mine, name, cart: mine.netCart })); };
    box.querySelectorAll('[data-seat]').forEach(b => b.onclick = () => { if (!me()) joinAs(room.load.players[b.dataset.seat].name); send('a', b.dataset.seat); });
    box.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { const q = room.players.find(q => q.pid === +b.dataset.back); if (q) joinAs(q.name); });
    box.querySelectorAll('select[data-f]').forEach(x => x.onchange = () => {
      if (x.dataset.f === 'tee') { mine.tee = x.value; changed(); return; }
      if (x.dataset.f === 'cart') { mine.netCart = +x.value; changed(); return; }
      const s = setup(); s[x.dataset.f] = x.value; send('u', JSON.stringify(s));
    });
    const act = { join, leave: () => { leave(); }, end: () => { if (confirmTwice(box)) send('end'); }, club: () => menu.clubPopup(mine, changed), go: () => { if (!room.load) send('u', JSON.stringify(setup())); send('go'); } };
    box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { act[b.dataset.a](); });
  }
  let endT = 0;                                                            // "End the round": ask once more on the button itself
  function confirmTwice(box) {
    if (performance.now() - endT < 4000) return true; endT = performance.now();
    const b = box.querySelector('[data-a="end"]'); if (b) b.textContent = 'Press again to end the round'; return false;
  }
  function howTo() {
    // (the published page is https, the host program and a local copy are not)
    const web = location.protocol === 'https:', zip = 'https://github.com/afaisst/SwissGolf/archive/refs/heads/main.zip';
    return `${notice ? `<p class="nwarn">${notice}</p>` : ''}${web ? '<p class="nwarn">On this web page only “One computer” works. For a Wi-Fi game, one of you downloads the game and hosts it.</p>' : ''}<p>Up to four people play together, each on their own computer in the same Wi-Fi. One computer is the host:</p>
      <ol class="nhow">${web ? `<li><a href="${zip}">Download the game</a> on the host computer (Mac, Windows or Linux) and unpack it.</li>` : ''}
      <li>In the SwissGolf folder on the host computer, double-click <b translate="no">start_wifi_game.command</b> (Mac, Linux) or <b translate="no">start_wifi_game.bat</b> (Windows). The game opens in the browser.</li>
      <li>The others open the address it shows in their browser. They need no files and no internet.</li>
      <li>Everybody picks a name, and the host tees off.</li></ol>
      ${web ? '<p class="hint">If macOS blocks the file the first time, allow it in System Settings → Privacy & Security → Open Anyway.</p>' : ''}
      <p class="hint">If Windows asks about the firewall, click “Allow access”, otherwise the others cannot connect.</p>
      <p class="hint">The host computer has to stay on during the round. Some guest and office networks do not let computers reach each other; a phone hotspot works as well.</p>`;
  }

  // called when the front page is ready
  async function init(quiet) {
    $('mNet').onclick = () => { menu.pane('paneNet'); sig = ''; render(); };
    if (/^https?:$/.test(location.protocol)) {
      try { const r = await fetch('/mp/info'); const d = r.ok ? await r.json() : null; if (d && d.swissgolf) helper = d; } catch (e) { }
    }
    render();
    if (!helper) return;
    if (!quiet) menu.pane('paneNet');
    connect();
  }
  return { init, send, render: () => { sig = ''; render(); }, leave, controlFor, isHost, me,
    get room() { return room; }, get last() { return last; }, set last(v) { last = v; }, get seats() { return seats; }, get offline() { return offline; } };
})();
