// ===== EMBERFALL — engine =====
'use strict';
const SC = 3, W = 256, H = 240, HUD = 64, RW = 256, RH = 176;
const cv = document.getElementById('game');
cv.width = W * SC; cv.height = H * SC;
const ctx = cv.getContext('2d');
const FONT = "'Press Start 2P', ui-monospace, Menlo, monospace";
const light = G.make(RW * SC, RH * SC);
const lg = light.getContext('2d');

// ---------- input ----------
const keys = {}, pressed = {};
const KEYMAP = { ArrowUp:'up', KeyW:'up', ArrowDown:'down', KeyS:'down', ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right',
  KeyZ:'a', KeyJ:'a', Space:'a', KeyX:'b', KeyK:'b', KeyC:'c', KeyL:'c', ShiftLeft:'c', Enter:'start', KeyP:'start', Escape:'start', KeyM:'mute' };
let lastAxis = 'v';
function vkey(k, down) {
  if (down) { Snd.init(); if (!keys[k]) pressed[k] = true; keys[k] = true; if (k === 'up' || k === 'down') lastAxis = 'v'; if (k === 'left' || k === 'right') lastAxis = 'h'; }
  else keys[k] = false;
}
window.vkey = vkey;
addEventListener('keydown', e => { const k = KEYMAP[e.code]; if (!k) return; e.preventDefault(); if (!e.repeat) vkey(k, true); });
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (!k) return; e.preventDefault(); vkey(k, false); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ---------- helpers ----------
const DX = { up:0, down:0, left:-1, right:1 }, DY = { up:-1, down:1, left:0, right:0 };
const DIRS = ['up', 'down', 'left', 'right'];
const OPP = { up:'down', down:'up', left:'right', right:'left' };
const rand = n => Math.floor(Math.random() * n);
const rndDir = () => DIRS[rand(4)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const PHB = { x:3, y:7, w:10, h:9 };      // player feet box (terrain)
const EHB = { x:2, y:2, w:12, h:12 };
const BHB = { x:3, y:3, w:26, h:26 };
const FLOOR = new Set(['.', ',', 's', 'p', 'b', 'S', 'k', 'd', 'i']);
const DOORPOS = { n:[[7, 0], [8, 0]], s:[[7, 10], [8, 10]], w:[[0, 5]], e:[[15, 5]] };
const DIR2D = { up:'n', down:'s', left:'w', right:'e' };

// ---------- state ----------
let state = null, room = null, mode = 'title', T = 0;
let player = null, enemies = [], projs = [], pickups = [], effects = [], bombs = [], npcs = [], fires = [], turrets = [];
let charm = null, portal = null, textBox = null, scroll = null, fade = null, holdItem = null, banner = null, cut = null, ending = null;
let shake = 0, titleSel = 0, introPage = 0, introChars = 0, menuSel = 0, dyingT = 0, msgCool = 0;

function newState() {
  return { hp:6, maxHp:6, gems:0, keys:0, bombs:0, maxBombs:8, items:{ sword:false, bombs:false, flame:false, charm:false }, bItem:null,
    shards:0, lit:false, mods:{}, cleared:{}, taken:{}, bossDead:{}, visited:{}, unlocked:{}, deaths:0, frames:0, won:false,
    respawn:{ area:'over', rx:2, ry:2, x:112, y:96 } };
}
function save() { try { localStorage.setItem('emberfall-save', JSON.stringify(state)); } catch (e) {} }
function loadSave() { try { const s = localStorage.getItem('emberfall-save'); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
let hasSave = !!loadSave();

// ---------- world lookup ----------
const ENTR = {};
for (const k in DUNGEON_AT) {
  const [rx, ry] = k.split(',').map(Number);
  for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) { const c = WORLD[ry * 11 + y][rx * 16 + x]; if (c === 'D' || c === 'X') ENTR[DUNGEON_AT[k]] = { rx, ry, tx:x, ty:y }; }
}
const DGN = {};
function parseD(d) {
  if (DGN[d]) return DGN[d];
  const rooms = {}, links = {};
  DUNGEONS[d].grid.forEach((line, j) => {
    for (let i = 0; i < line.length; i++) {
      const c = line[i]; if (c === '.') continue;
      if (j % 2 === 0 && i % 2 === 0) rooms[(i / 2) + ',' + (j / 2)] = c;
      else if (j % 2 === 0) links[`${(i - 1) / 2},${j / 2}>${(i + 1) / 2},${j / 2}`] = c;
      else if (i % 2 === 0) links[`${i / 2},${(j - 1) / 2}>${i / 2},${(j + 1) / 2}`] = c;
    }
  });
  let start = [0, 0]; for (const k in rooms) if (rooms[k] === 'S') start = k.split(',').map(Number);
  return DGN[d] = { rooms, links, start };
}
function linkFor(d, x, y, dir) {
  let a, b;
  if (dir === 'n') { a = [x, y - 1]; b = [x, y]; } if (dir === 's') { a = [x, y]; b = [x, y + 1]; }
  if (dir === 'w') { a = [x - 1, y]; b = [x, y]; } if (dir === 'e') { a = [x, y]; b = [x + 1, y]; }
  const key = `${a}>${b}`, c = parseD(d).links[key];
  if (!c) return null;
  return { type: c === 'L' ? 'locked' : c === 'X' ? 'bomb' : 'open', id: d + ':' + key };
}

function buildRoom(area, rx, ry) {
  const id = area + ':' + rx + ',' + ry;
  const R = { area, rx, ry, id, tiles:[], doors:{}, theme: area === 'over' ? 'over' : area === 'cave' ? 'cave' : area, isDungeon: /^d\d$/.test(area) };
  if (area === 'over') {
    for (let y = 0; y < 11; y++) R.tiles.push(WORLD[ry * 11 + y].substr(rx * 16, 16).split(''));
  } else if (area === 'cave') {
    R.cave = CAVES[rx + ',' + ry];
    for (let y = 0; y < 11; y++) { const row = []; for (let x = 0; x < 16; x++) row.push(y === 0 || x === 0 || x === 15 || (y === 10 && x !== 7 && x !== 8) ? 'w' : '.'); R.tiles.push(row); }
  } else {
    const P = parseD(area); R.letter = P.rooms[rx + ',' + ry]; R.def = DUNGEONS[area].rooms[R.letter];
    const tpl = TEMPLATES[R.def.t];
    for (let y = 0; y < 11; y++) { const row = []; for (let x = 0; x < 16; x++) row.push(y === 0 || y === 10 || x === 0 || x === 15 ? 'w' : tpl[y - 1][x - 1]); R.tiles.push(row); }
    for (const dir of ['n', 's', 'w', 'e']) {
      let L = linkFor(area, rx, ry, dir);
      if (!L && R.letter === 'S' && dir === 's') L = { type:'exit', id:'exit' };
      if (!L) continue;
      R.doors[dir] = L;
      const open = L.type === 'open' || L.type === 'exit' || state.unlocked[L.id];
      const ch = open ? 'd' : L.type === 'locked' ? 'l' : 'x';
      for (const [tx, ty] of DOORPOS[dir]) R.tiles[ty][tx] = ch;
    }
  }
  const m = state.mods[id];
  if (m) for (const k in m) { const [x, y] = k.split(',').map(Number); R.tiles[y][x] = m[k]; }
  return R;
}
function setTile(x, y, c, persist) {
  room.tiles[y][x] = c;
  if (persist) { (state.mods[room.id] = state.mods[room.id] || {})[x + ',' + y] = c; }
}
function tileAt(R, tx, ty) { return tx < 0 || ty < 0 || tx > 15 || ty > 10 ? null : R.tiles[ty][tx]; }
function tileAtPx(x, y) { return tileAt(room, Math.floor(x / 16), Math.floor(y / 16)); }
function solid(ch, who) {
  if (who === 'fly') return ch === null || 'wlxzd'.includes(ch);
  if (ch === null) return who !== 'player';
  if (FLOOR.has(ch)) return who === 'enemy' && ch === 'd';
  if (who === 'player' && (ch === 'C' || ch === 'D' || (ch === 'X' && state.lit))) return false;
  if (who === 'proj' && (ch === 'W' || ch === 'Z')) return false;
  return true;
}
function rectFree(R, x, y, w, h, who) {
  const x0 = Math.floor(x / 16), x1 = Math.floor((x + w - 0.01) / 16), y0 = Math.floor(y / 16), y1 = Math.floor((y + h - 0.01) / 16);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solid(tileAt(R, tx, ty), who)) return false;
  return true;
}
function moveEnt(e, dx, dy, who, hb) {
  let bx = false, by = false;
  if (dx) { const nx = e.x + dx; if (rectFree(room, nx + hb.x, e.y + hb.y, hb.w, hb.h, who)) e.x = nx; else bx = true; }
  if (dy) { const ny = e.y + dy; if (rectFree(room, e.x + hb.x, ny + hb.y, hb.w, hb.h, who)) e.y = ny; else by = true; }
  return { bx, by };
}
const pBody = () => ({ x:player.x + 3, y:player.y + 3, w:10, h:12 });
const eBody = e => { const hb = e.hb; return { x:e.x + hb.x, y:e.y + hb.y, w:hb.w, h:hb.h }; };

// ---------- text ----------
function wrap(text) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      if ((line + (line ? ' ' : '') + w).length > 28) { out.push(line); line = w; } else line += (line ? ' ' : '') + w;
    }
    out.push(line);
  }
  const pages = []; for (let i = 0; i < out.length; i += 4) pages.push(out.slice(i, i + 4));
  return pages;
}
function say(text, cb) { textBox = { pages:wrap(text), page:0, shown:0, cb }; }
function updateText() {
  const pg = textBox.pages[textBox.page], total = pg.join('').length;
  if (textBox.shown < total) { textBox.shown += keys.a ? 3 : 1; if (T % 3 === 0) Snd.sfx('text'); if (pressed.a) textBox.shown = total; return; }
  if (pressed.a || pressed.start) {
    textBox.page++; textBox.shown = 0;
    if (textBox.page >= textBox.pages.length) { const cb = textBox.cb; textBox = null; cb && cb(); }
  }
}
function showBanner(t) { banner = { text:t, t:150 }; }

// ---------- game flow ----------
function startNew() { state = newState(); mode = 'intro'; introPage = 0; introChars = 0; Snd.play('title'); }
function startGame() {
  room = buildRoom('over', 2, 2);
  player = mkPlayer(112, 96);
  enterRoom();
  fadeIn();
  showBanner('EMBER ISLE');
  room.talk = { msg:"(A voice calls from the cave up the hill...)\n\"Wren! Come quick! Bring nothing, just come!\"", t:50 };
}
function continueGame() {
  state = loadSave(); if (!state) return startNew();
  respawn();
}
function respawn() {
  const r = state.respawn;
  state.hp = Math.min(state.maxHp, Math.max(state.hp, 6));
  if (r.area === 'over') room = buildRoom('over', r.rx, r.ry); else room = buildRoom(r.area, r.rx, r.ry);
  player = mkPlayer(r.x, r.y);
  player.dir = r.area === 'over' ? 'down' : 'up';
  enterRoom(); fadeIn();
  if (room.isDungeon) showBanner(DUNGEONS[room.area].name);
}
function mkPlayer(x, y) { return { x, y, dir:'down', anim:0, atk:0, inv:0, kbx:0, kby:0, kbt:0, vx:0, vy:0, bump:0 }; }
function fadeIn() { fade = { t:20, dur:40, called:true }; mode = 'fade'; }
function fadeTo(mid) { fade = { t:0, dur:40, called:false, mid }; mode = 'fade'; }

function musicFor() {
  if (room.area === 'over') return 'over';
  if (room.area === 'cave') return null;
  if (room.def.boss && !state.bossDead[room.area]) return 'boss';
  return 'dungeon';
}
function enterRoom() {
  state.visited[room.id] = 1;
  enemies = []; projs = []; pickups = []; bombs = []; npcs = []; fires = []; turrets = []; charm = null; portal = null; effects = [];
  room.shut = false;
  const m = musicFor(); if (m) Snd.play(m); else Snd.stop();
  if (room.area === 'over') {
    state.respawn = { area:'over', rx:room.rx, ry:room.ry, x:player.x, y:player.y };
    for (const t of OVER_ENEMIES[room.rx + ',' + room.ry] || []) spawnEnemy(t);
    save();
  } else if (room.area === 'cave') {
    caveEnter();
  } else {
    const d = room.def, cleared = state.cleared[room.id];
    for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) if (room.tiles[y][x] === 'Z') turrets.push({ x:x * 16, y:y * 16, t:60 + rand(90) });
    if (d.boss) {
      if (!state.bossDead[room.area]) { const b = mkEnemy(d.boss, 112, 32); b.spawn = 50; enemies.push(b); }
      else afterBoss(false);
    } else if (!cleared) for (const t of d.e) spawnEnemy(t);
    if (d.key === 'floor' && !state.taken[room.id + ':key']) { const [kx, ky] = d.keyAt || [6.5, 4]; addFixed('key', (kx + 1) * 16 + 4, (ky + 1) * 16, room.id + ':key'); }
    if (cleared) {
      if (d.key === 'clear' && !state.taken[room.id + ':key']) addFixed('key', 124, 80, room.id + ':key');
      if (d.item && !state.taken[room.id + ':item']) addFixed(d.item, 120, 80, room.id + ':item', { pedestal:true });
    }
    room.needsShut = !cleared && (d.shut || d.torch || d.push || (d.boss && !state.bossDead[room.area]));
    if (room.needsShut) room.shutDelay = 8;
    if (d.hint && !state.unlocked[(room.doors.n || {}).id]) room.crackHint = true;
  }
}
function closeShutters() {
  room.shut = true;
  for (const dir in room.doors) { if (room.doors[dir].type === 'exit') continue; for (const [tx, ty] of DOORPOS[dir]) if (room.tiles[ty][tx] === 'd') room.tiles[ty][tx] = 'z'; }
  Snd.sfx('door');
}
function openShutters() {
  room.shut = false;
  for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) if (room.tiles[y][x] === 'z') room.tiles[y][x] = 'd';
  Snd.sfx('door');
}
function checkClear() {
  if (!room.isDungeon || state.cleared[room.id]) return;
  if (room.shutDelay > 0) return;
  if (enemies.length) return;
  const d = room.def;
  if (d.boss) return;
  if (d.torch && room.tiles.some(r => r.includes('o'))) return;
  if (d.push && !room.pushed) return;
  state.cleared[room.id] = 1;
  if (room.shut) openShutters();
  if (d.key === 'clear' && !state.taken[room.id + ':key']) { addFixed('key', 124, 80, room.id + ':key'); Snd.sfx('key'); }
  if (d.item && !state.taken[room.id + ':item']) { addFixed(d.item, 120, 80, room.id + ':item', { pedestal:true }); Snd.sfx('secret'); }
}

// ---------- transitions ----------
function startScroll(dir) {
  const dx = DX[dir], dy = DY[dir];
  if (room.area === 'cave') { if (dir === 'down') return exitCave(); return false; }
  if (room.isDungeon && room.letter === 'S' && dir === 'down') { fadeTo(() => exitDungeon()); return true; }
  const nrx = room.rx + dx, nry = room.ry + dy;
  if (room.area === 'over') { if (nrx < 0 || nry < 0 || nrx >= WORLD_W || nry >= WORLD_H) return false; }
  else if (!parseD(room.area).rooms[nrx + ',' + nry]) return false;
  const nu = buildRoom(room.area, nrx, nry), isD = room.isDungeon;
  let x1 = player.x, y1 = player.y;
  if (dir === 'left') x1 = isD ? 224 : 240; if (dir === 'right') x1 = isD ? 16 : 0;
  if (dir === 'up') y1 = isD ? 144 : 160; if (dir === 'down') y1 = isD ? 16 : 0;
  if (!rectFree(nu, x1 + PHB.x, y1 + PHB.y, PHB.w, PHB.h, 'player')) return false;
  scroll = { dir, dx, dy, t:0, dur: isD ? 34 : 46, old:room, nu, x0:player.x, y0:player.y, x1, y1 };
  projs = []; effects = []; bombs = []; charm = null; fires = [];
  mode = 'scroll';
  return true;
}
function checkEdges(px0, py0) {
  const p = player; let dir = null;
  if (p.x < -4) dir = 'left'; else if (p.x > 244) dir = 'right'; else if (p.y < -6) dir = 'up'; else if (p.y > 164) dir = 'down';
  if (dir && !startScroll(dir)) { p.x = clamp(p.x, -4, 244); p.y = clamp(p.y, -6, 164); if (px0 !== undefined) { p.x = px0; p.y = py0; } }
}
function enterCave() {
  const rx = room.rx, ry = room.ry;
  Snd.sfx('door');
  fadeTo(() => { room = buildRoom('cave', rx, ry); player = mkPlayer(120, 144); player.dir = 'up'; enterRoom(); });
}
function exitCave() {
  const rx = room.rx, ry = room.ry;
  fadeTo(() => {
    room = buildRoom('over', rx, ry);
    let tx = 7, ty = 1;
    for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) if (room.tiles[y][x] === 'C') { tx = x; ty = y; }
    player = mkPlayer(tx * 16, (ty + 1) * 16); player.dir = 'down';
    enterRoom();
  });
  return true;
}
function enterDungeon(d) {
  Snd.sfx('door');
  fadeTo(() => {
    const [sx, sy] = parseD(d).start;
    room = buildRoom(d, sx, sy); player = mkPlayer(120, 144); player.dir = 'up';
    state.respawn = { area:d, rx:sx, ry:sy, x:120, y:144 };
    enterRoom(); save();
    showBanner(DUNGEONS[d].name);
  });
}
function exitDungeon() {
  const e = ENTR[room.area];
  room = buildRoom('over', e.rx, e.ry);
  player = mkPlayer(e.tx * 16, (e.ty + 1) * 16); player.dir = 'down';
  enterRoom();
}

// ---------- caves ----------
function keeperHint() {
  if (state.lit) return "The Fog Tower stands open, north past the pass. End this, Keeper Wren!";
  if (state.shards >= 3) return "All three shards! Climb the hill north of the village and relight the Lighthouse!";
  if (state.shards === 2) return "Fire clears thorns, Wren. The graveyard's north pass leads to Frost Hollow.";
  if (state.shards === 1) return "Cracked rocks block the path east of the Lighthouse. A bomb would clear them, and Thornwood Keep lies beyond.";
  return "The first shard glows in the Sunken Grotto, on the southwest shore. Go on, the beach crabs don't bite. Much.";
}
const FROG_HINTS = [
  "Ribbit. Slash tall grass. Gems like to hide in it.",
  "Cracked boulders hide secrets. Bombs love cracked things.",
  "A hermit crab on the east beach lives behind cracked rocks.",
  "Morgra's fog orbs can be swatted right back at her with your blade!",
  "Hold your blade at full health and it sings. Ember waves fly far.",
  "Bramblemaw and Glacius both hate fire. Ribbit.",
  "Push the strange block in the grotto. Doors like that.",
  "Ice is slippery. Shocking, I know.",
];
function caveEnter() {
  const c = room.cave, k = 'cave:' + c;
  const spr = { keeper:'keeper', shop:'cat', frog:'frog', yeti:'yeti', hank:'hank', miner:'miner', spring:'fairy', stash:'chest' }[c];
  npcs = [{ spr, x:120, y:80 }];
  room.flames = [[64, 80], [176, 80]];
  let msg = '', after = null;
  switch (c) {
    case 'keeper':
      if (!state.items.sword) {
        msg = "Wren! Thank the tides you're up. Morgra the Fog Witch shattered the Ember Flame into three shards.\nTake my old driftwood blade. Bring the shards home and relight the Lighthouse!";
        addFixed('sword', 124, 112, k + ':sword');
      } else msg = keeperHint();
      break;
    case 'shop':
      msg = "Meow! Welcome to Whiskers' Wares. Everything's a bargain. Mostly.";
      if (!state.items.charm) addShop('charm', 64, 60);
      if (state.items.bombs) addShop('bombpack', 120, 15);
      addShop('potion', 176, 25);
      break;
    case 'frog': { const a = rand(FROG_HINTS.length); let b = rand(FROG_HINTS.length); if (b === a) b = (a + 1) % FROG_HINTS.length; msg = "Madame Croak sees all...\n" + FROG_HINTS[a] + "\n" + FROG_HINTS[b]; } break;
    case 'spring': msg = "The Glimmer Spring sparkles around you. You feel completely refreshed!"; after = () => { state.hp = state.maxHp; Snd.sfx('heart'); sparkle(player.x + 8, player.y + 8, '#ffe0ff', 30); }; break;
    case 'stash':
      if (!state.taken[k]) { msg = "ARR! Ye found Pirate Pete's secret stash. Take it, I'm retired."; addFixed('gem50', 124, 112, k); }
      else msg = "Nothing left but sand and a faint smell of pickles.";
      break;
    case 'miner':
      if (!state.taken[k]) { msg = "A note on a crate: 'Spare bomb bag inside. Holds way more boom. -M'"; addFixed('bagup', 124, 112, k); }
      else msg = "Just an empty crate now.";
      break;
    case 'yeti':
      if (!state.taken[k]) { msg = "Brrr! Old Frostbeard rarely gets visitors. Take this. It's warmer than it looks."; addFixed('heartc', 124, 112, k); }
      else msg = "Stay warm, little Keeper.";
      break;
    case 'hank':
      if (!state.taken[k]) { msg = "Name's Hank. I traded my shell for this heart but it doesn't fit. You take it."; addFixed('heartc', 124, 112, k); }
      else msg = "Shell shopping is hard, kid.";
      break;
  }
  room.talk = { msg, after, t:24 };
}

// ---------- pickups ----------
function addFixed(kind, x, y, flag, opt = {}) { pickups.push({ kind, x, y, t:-1, flag, z:0, ...opt }); }
function addShop(kind, x, price) { pickups.push({ kind, x:x - 4, y:112, t:-1, price, z:0 }); }
function dropLoot(x, y) {
  const r = Math.random(); let k = null;
  if (r < 0.26) k = 'gem'; else if (r < 0.32) k = 'gem5';
  else if (r < 0.43) k = state.hp < state.maxHp ? 'heart' : 'gem';
  else if (r < 0.5 && state.items.bombs) k = 'bomb';
  if (k) pickups.push({ kind:k, x:x + 4, y:y + 2, t:480, z:6, vz:-1.5 });
}
const HOLD_KINDS = new Set(['sword', 'bombs', 'flame', 'charm', 'heartc', 'shard', 'bagup', 'gem50']);
function collect(pk) {
  if (pk.price) {
    if (state.gems < pk.price) { if (msgCool <= 0) { say("Meow... you need " + pk.price + " gems for that."); msgCool = 90; } return false; }
    state.gems -= pk.price; Snd.sfx('buy');
  }
  if (pk.flag) state.taken[pk.flag] = 1;
  const s = state;
  switch (pk.kind) {
    case 'gem': s.gems = Math.min(999, s.gems + 1); Snd.sfx('gem'); break;
    case 'gem5': s.gems = Math.min(999, s.gems + 5); Snd.sfx('gem'); break;
    case 'heart': s.hp = Math.min(s.maxHp, s.hp + 2); Snd.sfx('heart'); break;
    case 'bomb': s.bombs = Math.min(s.maxBombs, s.bombs + 4); Snd.sfx('gem'); break;
    case 'bombpack': s.bombs = Math.min(s.maxBombs, s.bombs + 4); say("Four fresh bombs. Mind the whiskers!"); break;
    case 'potion': s.hp = s.maxHp; Snd.sfx('heart'); say("You gulp the berry potion. Full health!"); break;
    case 'key': s.keys++; Snd.sfx('key'); break;
  }
  if (HOLD_KINDS.has(pk.kind)) {
    let msg = '';
    if (pk.kind === 'heartc') { s.maxHp = Math.min(32, s.maxHp + 2); s.hp = s.maxHp; msg = "HEART CONTAINER!\nYour life grows by one heart."; }
    else if (pk.kind === 'shard') {
      s.shards++; msg = `EMBER SHARD ${s.shards} of 3!\nIt hums with a warm, steady light.` + (s.shards === 3 ? "\nReturn to the Lighthouse!" : "\nThe Fog thins a little.");
    } else if (pk.kind === 'gem50') { s.gems = Math.min(999, s.gems + 50); msg = "50 GEMS! Pirate Pete would be proud."; }
    else if (pk.kind === 'bagup') { s.maxBombs = 16; if (s.items.bombs) s.bombs = 16; msg = "BIG BOMB BAG!\nYou can now carry 16 bombs."; }
    else {
      s.items[pk.kind] = true;
      if (pk.kind === 'bombs') { s.bombs = s.maxBombs; }
      if (pk.kind !== 'sword' && !s.bItem) s.bItem = pk.kind;
      msg = ITEM_INFO[pk.kind].text;
    }
    holdItem = { kind:pk.kind, t:70, cb:() => say(msg, () => { if (pk.kind === 'shard' && room.isDungeon) spawnPortal(); save(); }) };
    Snd.sfx('fanfare');
  }
  return true;
}
function spawnPortal() { portal = { x:120, y:136 }; Snd.sfx('secret'); }

// ---------- enemies ----------
const ET = {
  slime:{ hp:1, dmg:1 }, spitter:{ hp:2, dmg:1 }, frostling:{ hp:2, dmg:1 }, bat:{ hp:1, dmg:1, fly:true }, crab:{ hp:2, dmg:1 },
  knight:{ hp:4, dmg:2 }, wisp:{ hp:2, dmg:1, fly:true },
  crabboss:{ hp:10, dmg:2, boss:true }, plantboss:{ hp:14, dmg:2, boss:true, fireWeak:true },
  golemboss:{ hp:16, dmg:2, boss:true, fireWeak:true }, witchboss:{ hp:20, dmg:2, boss:true },
};
function mkEnemy(type, x, y) {
  const d = ET[type];
  const e = { type, x, y, hp:d.hp, maxHp:d.hp, dmg:d.dmg, dir:rndDir(), t:rand(60), spawn:28, inv:0, kbx:0, kby:0, kbt:0, stun:0, vx:0, vy:0, hop:0, shoot:0, sp:0, tsp:0, ang:Math.random() * 6.28, boss:!!d.boss, fly:!!d.fly, hb:d.boss ? BHB : EHB, st:'', alpha:1 };
  if (type === 'witchboss') { e.hb = { x:3, y:4, w:18, h:26 }; e.st = 'appear'; e.t = 40; e.alpha = 0; }
  if (type === 'crabboss') { e.st = 'walk'; e.vx = 1; e.t = 140; e.fire = 80; }
  if (type === 'plantboss') { e.tx = 112; e.ty = 40; e.fire = 90; e.summon = 260; e.mouth = 0; }
  if (type === 'golemboss') { e.vx = 1.3; e.vy = 1.1; e.st = 'move'; e.t = 160; }
  return e;
}
function spawnEnemy(type) {
  const isD = room.isDungeon || room.area === 'cave';
  for (let i = 0; i < 80; i++) {
    const tx = 1 + rand(14), ty = 1 + rand(9), x = tx * 16, y = ty * 16;
    if (Math.hypot(x - player.x, y - player.y) < 56) continue;
    if (!ET[type].fly && !rectFree(room, x + EHB.x, y + EHB.y, EHB.w, EHB.h, 'enemy')) continue;
    if (ET[type].fly && isD && 'wlxzd'.includes(room.tiles[ty][tx])) continue;
    const e = mkEnemy(type, x, y); e.spawn = 20 + rand(30); enemies.push(e); return e;
  }
}
function eproj(kind, x, y, vx, vy, opt = {}) { projs.push({ kind, x, y, vx, vy, r:3, owner:'e', dmg:1, life:240, t:0, block:true, ...opt }); }
function aimAt(x, y, sp) { const dx = player.x + 8 - x, dy = player.y + 9 - y, d = Math.hypot(dx, dy) || 1; return [dx / d * sp, dy / d * sp]; }
function ring(x, y, n, sp, kind, off = 0, opt) { for (let i = 0; i < n; i++) { const a = off + i / n * Math.PI * 2; eproj(kind, x, y, Math.cos(a) * sp, Math.sin(a) * sp, opt); } }

const AI = {
  slime(e) {
    e.t--;
    if (e.hop > 0) { e.hop--; const r = moveEnt(e, e.vx, e.vy, 'enemy', e.hb); if (r.bx || r.by) e.hop = 0; }
    else if (e.t <= 0) { const d = rndDir(); e.vx = DX[d] * 1.3; e.vy = DY[d] * 1.3; e.hop = 16 + rand(16); e.t = e.hop + 30 + rand(50); }
  },
  spitter(e) {
    if (e.shoot > 0) { e.shoot--; if (e.shoot === 0) eproj(e.type === 'frostling' ? 'ice' : 'rock', e.x + 8 + DX[e.dir] * 8, e.y + 8 + DY[e.dir] * 8, DX[e.dir] * 2.2, DY[e.dir] * 2.2); return; }
    e.t--; e.anim = (e.anim || 0) + 1;
    const r = moveEnt(e, DX[e.dir] * 0.6, DY[e.dir] * 0.6, 'enemy', e.hb);
    if (r.bx || r.by || e.t <= 0) { if (e.t <= 0 && Math.random() < 0.45) e.shoot = 24; else e.dir = rndDir(); e.t = 40 + rand(80); }
  },
  bat(e) {
    e.t--; if (e.t <= 0) { e.ang = Math.random() * 6.28; e.tsp = Math.random() < 0.2 ? 0 : 0.8 + Math.random(); e.t = 30 + rand(60); }
    e.sp += (e.tsp - e.sp) * 0.05;
    const r = moveEnt(e, Math.cos(e.ang) * e.sp, Math.sin(e.ang) * e.sp, 'fly', e.hb);
    if (r.bx || r.by) e.ang += Math.PI;
  },
  crab(e) {
    e.t--; const r = moveEnt(e, e.vx, e.vy, 'enemy', e.hb);
    if (r.bx || r.by || e.t <= 0) { if (Math.random() < 0.7) { e.vx = (Math.random() < 0.5 ? -1 : 1) * 1.4; e.vy = 0; } else { e.vx = 0; e.vy = (Math.random() < 0.5 ? -1 : 1) * 0.8; } e.t = 30 + rand(60); }
  },
  knight(e) {
    e.t--;
    if (e.t <= 0) { const dx = player.x - e.x, dy = player.y - e.y; e.dir = Math.random() < 0.7 ? (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')) : rndDir(); e.t = 30 + rand(30); }
    const r = moveEnt(e, DX[e.dir] * 0.65, DY[e.dir] * 0.65, 'enemy', e.hb); if (r.bx || r.by) e.t = 0;
  },
  wisp(e) {
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    e.x = clamp(e.x + dx / d * 0.45, 8, 232); e.y = clamp(e.y + dy / d * 0.45, 8, 152);
  },
  crabboss(e) {
    const lo = 20, hi = 204;
    if (e.st === 'walk') {
      e.x += e.vx; if (e.x < lo || e.x > hi) { e.vx *= -1; e.x = clamp(e.x, lo, hi); }
      if (--e.fire <= 0) { e.fire = 100; const [vx, vy] = aimAt(e.x + 16, e.y + 20, 1.6); const a = Math.atan2(vy, vx); for (const o of [-0.35, 0, 0.35]) eproj('bubble', e.x + 16, e.y + 20, Math.cos(a + o) * 1.6, Math.sin(a + o) * 1.6, { block:false, r:4 }); }
      if (--e.t <= 0) { e.st = 'aim'; e.t = 30; }
    } else if (e.st === 'aim') { e.x += Math.sign(player.x - 8 - e.x) * 1.2; if (--e.t <= 0) { e.st = 'charge'; Snd.sfx('boss'); } }
    else if (e.st === 'charge') { e.y += 3.2; if (e.y >= 122) { e.y = 122; e.st = 'back'; shake = 8; Snd.sfx('bomb'); } }
    else if (e.st === 'back') { e.y -= 1; if (e.y <= 28) { e.y = 28; e.st = 'walk'; e.t = 120 + rand(60); } }
  },
  plantboss(e) {
    const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy);
    if (d < 2) { e.tx = 24 + rand(176); e.ty = 24 + rand(80); } else { e.x += dx / d * 0.5; e.y += dy / d * 0.5; }
    if (e.mouth > 0) e.mouth--;
    if (--e.fire <= 0) { e.fire = e.hp < 7 ? 70 : 100; e.mouth = 24; ring(e.x + 16, e.y + 20, e.hp < 7 ? 10 : 8, 1.5, 'seed', Math.random(), { block:true }); Snd.sfx('flame'); }
    if (--e.summon <= 0) { e.summon = 300; if (enemies.length < 4) { const s = mkEnemy('slime', clamp(e.x + 8, 16, 224), clamp(e.y + 34, 16, 144)); s.spawn = 20; enemies.push(s); } }
  },
  golemboss(e) {
    if (e.st === 'move') {
      e.x += e.vx; e.y += e.vy;
      if (e.x < 18 || e.x > 206) { e.vx *= -1; e.x = clamp(e.x, 18, 206); }
      if (e.y < 18 || e.y > 126) { e.vy *= -1; e.y = clamp(e.y, 18, 126); }
      if (--e.t <= 0) { e.st = 'stomp'; e.t = 50; }
    } else {
      if (e.t === 25) { ring(e.x + 16, e.y + 16, e.hp < 8 ? 12 : 8, 1.8, 'ice', Math.random(), { block:true }); shake = 6; Snd.sfx('shatter'); }
      if (--e.t <= 0) { e.st = 'move'; e.t = 140 + rand(60); const s = e.hp < 8 ? 1.8 : 1.3; e.vx = Math.sign(e.vx || 1) * s; e.vy = Math.sign(e.vy || 1) * s * 0.85; }
    }
  },
  witchboss(e) {
    const p2 = e.hp <= 10;
    e.bob = (e.bob || 0) + 0.06;
    if (e.st === 'appear') { e.alpha = Math.min(1, e.alpha + 1 / 30); if (--e.t <= 0) { e.st = 'cast'; e.t = 90; } }
    else if (e.st === 'cast') {
      if (e.t === 60) { const n = p2 ? 3 : 1; for (let i = 0; i < n; i++) { const [vx, vy] = aimAt(e.x + 12, e.y + 14, 1); const a = Math.atan2(vy, vx) + (i - (n - 1) / 2) * 0.6; eproj('orb', e.x + 12, e.y + 14, Math.cos(a), Math.sin(a), { block:false, r:5, life:420, dmg:2 }); } Snd.sfx('charm'); }
      if (p2 && e.t === 40 && enemies.filter(q => q.type === 'bat').length < 3) { for (let i = 0; i < 2; i++) { const b = mkEnemy('bat', e.x + 4 + i * 12, e.y + 10); b.spawn = 10; enemies.push(b); } }
      if (--e.t <= 0) { e.st = 'vanish'; e.t = 30; }
    } else if (e.st === 'vanish') {
      e.alpha = Math.max(0, e.alpha - 1 / 30);
      if (--e.t <= 0) {
        for (let i = 0; i < 30; i++) { const x = 24 + rand(184), y = 20 + rand(100); if (Math.hypot(x - player.x, y - player.y) > 70) { e.x = x; e.y = y; break; } }
        e.st = 'appear'; e.t = p2 ? 20 : 30;
      }
    }
  },
};
AI.frostling = AI.spitter;

function hurtEnemy(e, dmg, kdir, src) {
  if (e.inv > 0 || e.spawn > 0 || e.dying) return false;
  if (e.type === 'witchboss' && e.alpha < 0.5 && src !== 'orb') return false;
  if (src === 'fire' && ET[e.type].fireWeak) dmg *= 2;
  if (src === 'bomb' && e.boss) dmg = 3;
  if (e.type === 'witchboss' && src === 'sword') dmg = 1;
  e.hp -= dmg; e.inv = e.boss ? 24 : 16;
  Snd.sfx('hit'); sparkle(e.x + e.hb.x + e.hb.w / 2, e.y + e.hb.y + e.hb.h / 2, '#ffffff', 6);
  if (!e.boss && kdir) { e.kbt = 8; e.kbx = DX[kdir] * 2.5; e.kby = DY[kdir] * 2.5; }
  if (e.hp <= 0) killEnemy(e);
  return true;
}
function killEnemy(e) {
  if (e.boss) { e.dying = 110; Snd.sfx('boss'); projs = projs.filter(q => q.owner !== 'e'); enemies = enemies.filter(q => q === e); return; }
  e.dead = true; Snd.sfx('kill');
  puff(e.x + 8, e.y + 8);
  dropLoot(e.x, e.y);
}
function afterBoss(fresh) {
  const d = room.area;
  if (fresh) { state.bossDead[d] = 1; state.cleared[room.id] = 1; openShutters(); Snd.play('dungeon'); save(); }
  if (d === 'd4') { if (fresh) { mode = 'fade'; fade = { t:0, dur:120, called:false, white:true, mid:() => startEnding() }; } return; }
  if (!state.taken[room.id + ':heartc']) addFixed('heartc', 100, 80, room.id + ':heartc');
  if (!state.taken[room.id + ':shard']) addFixed('shard', 140, 78, room.id + ':shard');
  else spawnPortal();
}
function updateEnemies() {
  for (const e of enemies) {
    if (e.spawn > 0) { e.spawn--; continue; }
    if (e.inv > 0) e.inv--;
    if (e.dying) {
      e.dying--;
      if (e.dying % 7 === 0) { boom(e.x + 4 + rand(24), e.y + 4 + rand(24), true); shake = 4; }
      if (e.dying <= 0) { e.dead = true; afterBoss(true); }
      continue;
    }
    if (e.kbt > 0) { e.kbt--; moveEnt(e, e.kbx, e.kby, e.fly ? 'fly' : 'enemy', e.hb); continue; }
    if (e.stun > 0) { e.stun--; continue; }
    AI[e.type](e);
    if (player.inv === 0 && !(e.type === 'witchboss' && e.alpha < 0.5) && overlap(eBody(e), pBody())) hurtPlayer(e.dmg, e.x + 8, e.y + 8);
  }
  enemies = enemies.filter(e => !e.dead);
  for (const t of turrets) {
    if (--t.t <= 0) { t.t = 120 + rand(60); if (Math.hypot(player.x - t.x, player.y - t.y) > 30) { const [vx, vy] = aimAt(t.x + 8, t.y + 8, 1.6); eproj('fireball', t.x + 8, t.y + 8, vx, vy, { block:false, r:4 }); } }
  }
}

// ---------- player ----------
function hurtPlayer(dmg, sx, sy) {
  if (player.inv > 0 || mode !== 'play') return;
  state.hp -= dmg; player.inv = 70; Snd.sfx('hurt'); shake = 4;
  const dx = player.x + 8 - sx, dy = player.y + 8 - sy;
  if (Math.abs(dx) > Math.abs(dy)) { player.kbx = Math.sign(dx) * 3; player.kby = 0; } else { player.kbx = 0; player.kby = Math.sign(dy || 1) * 3; }
  player.kbt = 8; player.atk = 0;
  if (state.hp <= 0) { state.hp = 0; mode = 'dying'; dyingT = 0; Snd.stop(); Snd.sfx('die'); state.deaths++; }
}
function swordBox() {
  const p = player, d = p.dir;
  if (d === 'up') return { x:p.x + 5, y:p.y - 10, w:6, h:14 };
  if (d === 'down') return { x:p.x + 5, y:p.y + 12, w:6, h:14 };
  if (d === 'left') return { x:p.x - 11, y:p.y + 7, w:14, h:6 };
  return { x:p.x + 13, y:p.y + 7, w:14, h:6 };
}
function swordStrike() {
  const sb = swordBox();
  for (const e of enemies) if (!e.dead && overlap(sb, eBody(e))) hurtEnemy(e, 1, player.dir, 'sword');
  for (const q of projs) if (q.kind === 'orb' && q.owner === 'e' && overlap(sb, { x:q.x - 5, y:q.y - 5, w:10, h:10 })) {
    const w = enemies.find(e => e.type === 'witchboss');
    if (w) { const dx = w.x + 12 - q.x, dy = w.y + 14 - q.y, d = Math.hypot(dx, dy) || 1; q.vx = dx / d * 3.2; q.vy = dy / d * 3.2; } else { q.vx = -q.vx * 2; q.vy = -q.vy * 2; }
    q.owner = 'p'; q.reflected = true; q.life = 200; Snd.sfx('beam'); sparkle(q.x, q.y, '#ffe080', 8);
  }
  if (room.area === 'over') {
    const x0 = Math.floor(sb.x / 16), x1 = Math.floor((sb.x + sb.w) / 16), y0 = Math.floor(sb.y / 16), y1 = Math.floor((sb.y + sb.h) / 16);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tileAt(room, tx, ty) === ',') {
      setTile(tx, ty, '.', false); leaves(tx * 16 + 8, ty * 16 + 8);
      if (Math.random() < 0.18) pickups.push({ kind: Math.random() < 0.85 ? 'gem' : 'heart', x:tx * 16 + 4, y:ty * 16 + 2, t:420, z:6, vz:-1.5 });
    }
  }
}
function frontPoint(d) { return { x:player.x + 8 + DX[player.dir] * d, y:player.y + 10 + DY[player.dir] * d }; }
function useItem() {
  const it = state.bItem; if (!it) return;
  if (it === 'bombs') {
    if (state.bombs <= 0 || bombs.length >= 2) return;
    state.bombs--; const c = frontPoint(14); bombs.push({ x:c.x, y:c.y, t:72 }); Snd.sfx('place');
  } else if (it === 'flame') {
    if (projs.filter(q => q.kind === 'flame').length >= 2) return;
    const c = frontPoint(8);
    projs.push({ kind:'flame', x:c.x, y:c.y, vx:DX[player.dir] * 2.6, vy:DY[player.dir] * 2.6, r:4, owner:'p', dmg:2, life:80, t:0 });
    Snd.sfx('flame');
  } else if (it === 'charm') {
    if (charm) return;
    const c = frontPoint(8);
    charm = { x:c.x, y:c.y, vx:DX[player.dir] * 3, vy:DY[player.dir] * 3, out:true, dist:0, carry:[], hit:new Set() }; Snd.sfx('charm');
  }
}
function cycleItem() {
  const owned = ['bombs', 'flame', 'charm'].filter(k => state.items[k]); if (!owned.length) return;
  const i = owned.indexOf(state.bItem); state.bItem = owned[(i + 1) % owned.length]; Snd.sfx('menu');
}
function updatePlayer() {
  const p = player;
  if (p.inv > 0) p.inv--;
  const px0 = p.x, py0 = p.y;
  if (p.kbt > 0) { p.kbt--; moveEnt(p, p.kbx, 0, 'player', PHB); moveEnt(p, 0, p.kby, 'player', PHB); checkEdges(px0, py0); return; }
  if (p.atk > 0) { p.atk--; if (p.atk >= 3 && p.atk <= 13) swordStrike(); return; }
  if (pressed.a && state.items.sword) {
    p.atk = 16; Snd.sfx('sword');
    if (state.hp >= state.maxHp && !projs.some(q => q.kind === 'beam')) { const c = frontPoint(10); projs.push({ kind:'beam', dir:p.dir, x:c.x, y:c.y, vx:DX[p.dir] * 3.4, vy:DY[p.dir] * 3.4, r:4, owner:'p', dmg:1, life:80, t:0 }); Snd.sfx('beam'); }
    swordStrike(); return;
  }
  if (pressed.b) useItem();
  if (pressed.c) cycleItem();
  let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  if (ix && iy) { if (lastAxis === 'h') iy = 0; else ix = 0; }
  const onIce = tileAtPx(p.x + 8, p.y + 12) === 'i';
  if (ix || iy) { p.dir = ix > 0 ? 'right' : ix < 0 ? 'left' : iy > 0 ? 'down' : 'up'; p.anim++; }
  let dx, dy;
  if (onIce) { p.vx = clamp((p.vx + ix * 0.07) * 0.99, -1.8, 1.8); p.vy = clamp((p.vy + iy * 0.07) * 0.99, -1.8, 1.8); dx = p.vx; dy = p.vy; }
  else {
    const sp = 1.3; p.vx = ix * sp; p.vy = iy * sp; dx = p.vx; dy = p.vy;
    if (ix) { const ty = Math.round(p.y / 8) * 8; if (ty !== p.y) moveEnt(p, 0, Math.sign(ty - p.y) * Math.min(1, Math.abs(ty - p.y)), 'player', PHB); }
    if (iy) { const tx = Math.round(p.x / 8) * 8; if (tx !== p.x) moveEnt(p, Math.sign(tx - p.x) * Math.min(1, Math.abs(tx - p.x)), 0, 'player', PHB); }
  }
  const r = moveEnt(p, dx, dy, 'player', PHB);
  if (!onIce) {
    if (ix && r.bx) for (let k = 1; k <= 6; k++) {
      if (rectFree(room, p.x + dx + PHB.x, p.y - k + PHB.y, PHB.w, PHB.h, 'player')) { moveEnt(p, 0, -1, 'player', PHB); break; }
      if (rectFree(room, p.x + dx + PHB.x, p.y + k + PHB.y, PHB.w, PHB.h, 'player')) { moveEnt(p, 0, 1, 'player', PHB); break; }
    }
    if (iy && r.by) for (let k = 1; k <= 6; k++) {
      if (rectFree(room, p.x - k + PHB.x, p.y + dy + PHB.y, PHB.w, PHB.h, 'player')) { moveEnt(p, -1, 0, 'player', PHB); break; }
      if (rectFree(room, p.x + k + PHB.x, p.y + dy + PHB.y, PHB.w, PHB.h, 'player')) { moveEnt(p, 1, 0, 'player', PHB); break; }
    }
  } else { if (r.bx) p.vx = 0; if (r.by) p.vy = 0; }
  const pushing = (ix && r.bx && p.x === px0) || (iy && r.by && p.y === py0);
  p.bump = pushing ? p.bump + 1 : 0;
  if (p.bump === 8) bumpInteract();
  if (p.bump === 22) pushBlock();
  // entrances
  const et = tileAtPx(p.x + 8, p.y + 11);
  if (p.dir === 'up' && (et === 'C' || et === 'D' || et === 'X')) {
    if (et === 'C') return enterCave();
    return enterDungeon(DUNGEON_AT[room.rx + ',' + room.ry]);
  }
  checkEdges(px0, py0);
  // portal
  if (portal && Math.hypot(p.x - portal.x, p.y - portal.y) < 10) { portal = null; Snd.sfx('secret'); fadeTo(() => exitDungeon()); }
}
function facingTile() { const f = frontPoint(10); return { tx:Math.floor(f.x / 16), ty:Math.floor((f.y + 1) / 16) }; }
function bumpInteract() {
  const { tx, ty } = facingTile(), ch = tileAt(room, tx, ty), key = room.rx + ',' + room.ry;
  let done = true;
  if (ch === 'n' && SIGNS[key]) say(SIGNS[key]);
  else if (ch === 'L' && player.dir === 'up') {
    if (state.lit) say("The Ember Flame burns bright. Its beam points north, to the Fog Tower.");
    else if (state.shards >= 3) startRelight();
    else say(`The Great Lighthouse. Its lamp is cold and dark.\nEmber Shards: ${state.shards} of 3`);
  }
  else if (ch === 'X' && !state.lit) say("A wall of swirling fog seals the tower door. Only the Lighthouse's light could clear it.");
  else if (ch === 'H') say(["An empty cottage. The family fled when the Fog rolled in.", "A note on the door: 'Gone fishing. Forever, probably. Fog.'", "Someone left a pie cooling on the sill. It's... fog-flavored."][tx % 3]);
  else if (ch === 'G') say(["Here lies Keeper Tobias. He kept the light for 60 years.", "Here lies Keeper Moss. Loved crabs. Crabs did not love her back.", "Here lies Keeper Ida. 'Mind the lamp, mind the sea.'", "Here lies Keeper Bram's... wait, he's still alive. Wrong grave."][(tx + ty) % 4]);
  else if (ch === 'Y') say("A stone owl. Its painted eyes seem to follow you.");
  else if (ch === 'l') {
    if (state.keys > 0) {
      state.keys--;
      for (const dir in room.doors) if (DOORPOS[dir].some(([x, y]) => x === tx && y === ty)) { state.unlocked[room.doors[dir].id] = 1; for (const [x, y] of DOORPOS[dir]) room.tiles[y][x] = 'd'; }
      Snd.sfx('door');
    } else say("It's locked tight. You need a small key.");
  } else done = false;
  if (done) player.bump = -1e9;
}
function pushBlock() {
  const { tx, ty } = facingTile();
  if (tileAt(room, tx, ty) !== 'P') return;
  const nx = tx + DX[player.dir], ny = ty + DY[player.dir];
  if (tileAt(room, nx, ny) !== '.') return;
  room.tiles[ty][tx] = '.';
  effects.push({ type:'block', x:tx * 16, y:ty * 16, dx:DX[player.dir], dy:DY[player.dir], t:0, tx:nx, ty:ny });
  Snd.sfx('push'); player.bump = -1e9;
}

// ---------- projectiles, bombs, charm, fire ----------
function burnAt(tx, ty) {
  const ch = tileAt(room, tx, ty);
  if (ch === 'B') { ignite(tx, ty); return true; }
  if (ch === 'I') { setTile(tx, ty, '.', true); puff(tx * 16 + 8, ty * 16 + 8, '#c8f0ff'); Snd.sfx('shatter'); return true; }
  if (ch === 'o') { setTile(tx, ty, 't', true); Snd.sfx('flame'); return true; }
  return false;
}
function ignite(tx, ty) {
  if (fires.some(f => f.tx === tx && f.ty === ty)) return;
  fires.push({ tx, ty, t:46 });
}
function updateFires() {
  for (const f of fires) {
    f.t--;
    if (f.t === 26) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (tileAt(room, f.tx + dx, f.ty + dy) === 'B') ignite(f.tx + dx, f.ty + dy);
    if (f.t % 6 === 0) effects.push({ type:'p', x:f.tx * 16 + 4 + rand(8), y:f.ty * 16 + 8, vx:0, vy:-0.6, life:20, col:'#ffb030', s:2 });
    if (f.t <= 0) { setTile(f.tx, f.ty, '.', true); puff(f.tx * 16 + 8, f.ty * 16 + 8, '#555'); if (!fires.some(o => o !== f && o.t > 0)) Snd.sfx('secret'); }
  }
  fires = fires.filter(f => f.t > 0);
}
function updateProjs() {
  const pb = pBody();
  for (const q of projs) {
    q.t++; q.life--;
    if (q.kind === 'orb' && q.owner === 'e') { const [ax, ay] = aimAt(q.x, q.y, 0.05); q.vx += ax; q.vy += ay; const s = Math.hypot(q.vx, q.vy); if (s > 1.3) { q.vx *= 1.3 / s; q.vy *= 1.3 / s; } }
    q.x += q.vx; q.y += q.vy;
    if (q.life <= 0 || q.x < -8 || q.x > 264 || q.y < -8 || q.y > 184) { q.dead = true; continue; }
    if (!(q.kind === 'orb' && !q.reflected) && q.kind !== 'fireball' && q.kind !== 'bubble') {
      const tx = Math.floor(q.x / 16), ty = Math.floor(q.y / 16), ch = tileAt(room, tx, ty);
      if (ch !== null && solid(ch, 'proj')) {
        q.dead = true;
        if (q.kind === 'flame') { burnAt(tx, ty); boom(q.x - DX2(q) * 4, q.y - DY2(q) * 4, false, true); }
        else sparkle(q.x, q.y, q.kind === 'beam' ? '#ffd080' : '#ccc', 5);
        continue;
      }
      if (q.kind === 'flame') { const c2 = tileAtPx(q.x, q.y); if (c2 === 'B') { burnAt(tx, ty); q.dead = true; continue; } }
    }
    const qb = { x:q.x - q.r, y:q.y - q.r, w:q.r * 2, h:q.r * 2 };
    if (q.owner === 'e') {
      if (overlap(qb, pb) && player.inv === 0) {
        q.dead = true;
        const travel = Math.abs(q.vx) > Math.abs(q.vy) ? (q.vx > 0 ? 'right' : 'left') : (q.vy > 0 ? 'down' : 'up');
        if (q.block && player.atk === 0 && player.dir === OPP[travel]) { sparkle(q.x, q.y, '#ffffff', 6); Snd.sfx('hit'); }
        else hurtPlayer(q.dmg, q.x, q.y);
      }
    } else {
      for (const e of enemies) {
        if (e.dead || e.spawn > 0) continue;
        if (!overlap(qb, eBody(e))) continue;
        if (q.reflected) { if (e.type === 'witchboss') { e.inv = 0; e.alpha = Math.max(e.alpha, 0.6); hurtEnemy(e, 3, null, 'orb'); q.dead = true; boom(q.x, q.y, false); } continue; }
        const kd = Math.abs(q.vx) > Math.abs(q.vy) ? (q.vx > 0 ? 'right' : 'left') : (q.vy > 0 ? 'down' : 'up');
        if (hurtEnemy(e, q.dmg, kd, q.kind === 'flame' ? 'fire' : 'beam') || e.inv > 0) { q.dead = true; if (q.kind === 'beam') sparkle(q.x, q.y, '#ffd080', 8); if (q.kind === 'flame') boom(q.x, q.y, false, true); break; }
      }
    }
  }
  projs = projs.filter(q => !q.dead);
}
const DX2 = q => Math.sign(q.vx), DY2 = q => Math.sign(q.vy);
function updateBombs() {
  for (const b of bombs) {
    if (--b.t > 0) continue;
    b.dead = true; explode(b.x, b.y);
  }
  bombs = bombs.filter(b => !b.dead);
}
function explode(x, y) {
  Snd.sfx('bomb'); shake = 10;
  boom(x, y, true);
  for (let i = 0; i < 6; i++) boom(x + Math.cos(i) * 14, y + Math.sin(i) * 14, false);
  for (const e of enemies) { const b = eBody(e); if (Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y) < 30) hurtEnemy(e, 4, null, 'bomb'); }
  let secret = false;
  for (let ty = 0; ty < 11; ty++) for (let tx = 0; tx < 16; tx++) {
    if (Math.hypot(tx * 16 + 8 - x, ty * 16 + 8 - y) > 28) continue;
    const ch = room.tiles[ty][tx];
    if (ch === 'r') { setTile(tx, ty, '.', true); puff(tx * 16 + 8, ty * 16 + 8, '#999'); secret = true; }
    if (ch === 'q') { setTile(tx, ty, 'C', true); puff(tx * 16 + 8, ty * 16 + 8, '#999'); secret = true; }
    if (ch === ',') setTile(tx, ty, '.', false);
    if (ch === 'x') {
      for (const dir in room.doors) if (DOORPOS[dir].some(([a, b]) => a === tx && b === ty)) { state.unlocked[room.doors[dir].id] = 1; for (const [a, b] of DOORPOS[dir]) room.tiles[b][a] = 'd'; }
      secret = true; room.crackHint = false;
    }
  }
  if (secret) setTimeout(() => Snd.sfx('secret'), 250);
}
function updateCharm() {
  if (!charm) return;
  const c = charm;
  if (c.out) {
    c.x += c.vx; c.y += c.vy; c.dist += 3;
    const ch = tileAtPx(c.x, c.y);
    if (c.dist > 84 || (ch !== null && solid(ch, 'proj')) || c.x < 0 || c.x > 256 || c.y < 0 || c.y > 176) c.out = false;
  } else {
    const dx = player.x + 8 - c.x, dy = player.y + 9 - c.y, d = Math.hypot(dx, dy);
    if (d < 6) { for (const pk of c.carry) { pk.carried = false; if (collect(pk)) pk.dead = true; } charm = null; return; }
    c.x += dx / d * 3.6; c.y += dy / d * 3.6;
  }
  const cb = { x:c.x - 5, y:c.y - 5, w:10, h:10 };
  for (const e of enemies) {
    if (e.spawn > 0 || c.hit.has(e) || !overlap(cb, eBody(e))) continue;
    c.hit.add(e); c.out = false;
    if (e.boss) { sparkle(c.x, c.y, '#fff', 4); continue; }
    if (e.maxHp <= 1) hurtEnemy(e, 1, null, 'charm'); else { e.stun = 110; Snd.sfx('hit'); }
  }
  for (const pk of pickups) if (!pk.price && !pk.carried && !pk.dead && pk.kind !== 'shard' && pk.kind !== 'heartc' && overlap(cb, { x:pk.x, y:pk.y, w:8, h:12 })) { pk.carried = true; c.carry.push(pk); }
  for (const pk of c.carry) { pk.x = c.x - 4; pk.y = c.y - 6; }
}
function updatePickups() {
  const pb = pBody();
  for (const pk of pickups) {
    if (pk.vz !== undefined && pk.z > 0) { pk.z += pk.vz; pk.vz += 0.25; if (pk.z <= 0) { pk.z = 0; pk.vz = undefined; } }
    if (pk.t > 0) { pk.t--; if (pk.t === 0) pk.dead = true; }
    if (pk.carried || pk.dead || holdItem) continue;
    const w = pk.kind === 'heartc' || pk.kind === 'shard' || pk.kind === 'bombs' || pk.kind === 'charm' || pk.kind === 'gem50' || pk.kind === 'bagup' || pk.kind === 'bombpack' ? 16 : 8;
    if (overlap(pb, { x:pk.x, y:pk.y, w, h:14 })) { if (collect(pk)) pk.dead = true; }
  }
  pickups = pickups.filter(p => !p.dead);
}

// ---------- effects ----------
function sparkle(x, y, col, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 0.6 + Math.random() * 1.6; effects.push({ type:'p', x, y, vx:Math.cos(a) * s, vy:Math.sin(a) * s, life:14 + rand(10), col, s:1 }); } }
function leaves(x, y) { for (let i = 0; i < 6; i++) effects.push({ type:'p', x:x - 4 + rand(8), y:y - 4 + rand(8), vx:(Math.random() - 0.5) * 1.6, vy:-Math.random() * 1.5, g:0.08, life:24, col: i % 2 ? '#3f8f3a' : '#7cc866', s:2 }); }
function puff(x, y, col = '#e8e0f0') { effects.push({ type:'puff', x, y, t:0, col }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; effects.push({ type:'p', x, y, vx:Math.cos(a) * 1.2, vy:Math.sin(a) * 1.2, life:16, col, s:2 }); } }
function boom(x, y, big, fire) { effects.push({ type:'boom', x, y, t:0, big, fire }); }
function updateEffects() {
  for (const f of effects) {
    if (f.type === 'p') { f.x += f.vx; f.y += f.vy; if (f.g) f.vy += f.g; f.vx *= 0.96; f.vy *= 0.96; if (--f.life <= 0) f.dead = true; }
    else if (f.type === 'block') { f.t++; f.x += f.dx; f.y += f.dy; if (f.t >= 16) { f.dead = true; room.tiles[f.ty][f.tx] = 'O'; room.pushed = true; } }
    else { f.t++; if (f.t > (f.type === 'boom' ? (f.big ? 22 : 16) : 18)) f.dead = true; }
  }
  effects = effects.filter(f => !f.dead);
}

// ---------- relight cutscene & ending ----------
function startRelight() { mode = 'cutscene'; cut = { t:0 }; Snd.stop(); }
function updateCut() {
  cut.t++;
  if (cut.t === 20) Snd.sfx('lighthouse');
  if (cut.t === 70) { state.lit = true; shake = 12; Snd.sfx('bomb'); for (let i = 0; i < 40; i++) sparkle(128, 20, '#ffe070', 1); }
  updateEffects();
  if (cut.t >= 260) {
    mode = 'play'; cut = null; Snd.play('over');
    say("The Ember Flame roars back to life! Its beam cuts through the Fog.\nFar to the north, the seal on the Fog Tower breaks. Morgra awaits.", () => save());
  }
}
function startEnding() { mode = 'ending'; ending = { page:0, chars:0, t:0, credits:false }; state.won = true; save(); Snd.play('ending'); }

// ---------- main update ----------
function updatePlay() {
  if (msgCool > 0) msgCool--;
  if (banner && --banner.t <= 0) banner = null;
  if (textBox) { updateText(); return; }
  if (holdItem) { if (--holdItem.t <= 0) { const cb = holdItem.cb; holdItem = null; cb && cb(); } return; }
  if (pressed.start) { mode = 'pause'; menuSel = 0; Snd.sfx('menu'); return; }
  if (room.talk && --room.talk.t <= 0) { const t = room.talk; room.talk = null; say(t.msg, t.after); return; }
  if (room.shutDelay > 0 && --room.shutDelay === 0 && room.needsShut) closeShutters();
  if (shake > 0) shake--;
  updatePlayer();
  if (mode !== 'play') return;
  updateEnemies(); updateProjs(); updateBombs(); updateCharm(); updatePickups(); updateFires(); updateEffects();
  checkClear();
  if (state.hp <= 2 && T % 48 === 0) Snd.sfx('low');
  state.frames++;
}
function update() {
  T++;
  if (pressed.mute) { const on = Snd.toggleMusic(); banner = { text: on ? 'MUSIC ON' : 'MUSIC OFF', t:60 }; }
  if (fade) {
    fade.t++;
    if (!fade.called && fade.t >= fade.dur / 2) { fade.called = true; fade.mid && fade.mid(); }
    if (fade && fade.t >= fade.dur) { fade = null; if (mode === 'fade') mode = 'play'; }
  }
  switch (mode) {
    case 'title':
      if (pressed.up || pressed.down) { titleSel = hasSave ? 1 - titleSel : 0; Snd.sfx('menu'); }
      if (pressed.a || pressed.start) { Snd.init(); Snd.sfx('menu'); if (titleSel === 1 && hasSave) continueGame(); else startNew(); }
      break;
    case 'intro': {
      const len = INTRO_PAGES[introPage].length;
      if (introChars < len) { introChars += keys.a ? 3 : 1; if (T % 3 === 0) Snd.sfx('text'); if (pressed.a) introChars = len; }
      else if (pressed.a || pressed.start) { introPage++; introChars = 0; if (introPage >= INTRO_PAGES.length) startGame(); }
      if (pressed.start && mode === 'intro') startGame();
      break; }
    case 'play': updatePlay(); break;
    case 'scroll': scroll.t++; if (scroll.t >= scroll.dur) { room = scroll.nu; player.x = scroll.x1; player.y = scroll.y1; scroll = null; mode = 'play'; enterRoom(); } break;
    case 'fade': break;
    case 'dying':
      dyingT++;
      if (dyingT > 110) { mode = 'gameover'; menuSel = 0; }
      break;
    case 'gameover':
      if (pressed.up || pressed.down) { menuSel = 1 - menuSel; Snd.sfx('menu'); }
      if (pressed.a || pressed.start) { save(); if (menuSel === 0) respawn(); else { hasSave = true; mode = 'title'; Snd.play('title'); } }
      break;
    case 'pause': {
      const owned = ['bombs', 'flame', 'charm'].filter(k => state.items[k]);
      if ((pressed.left || pressed.right) && owned.length) { let i = owned.indexOf(state.bItem); i = (i + (pressed.right ? 1 : owned.length - 1)) % owned.length; state.bItem = owned[i]; Snd.sfx('menu'); }
      if (pressed.start || pressed.a) { mode = 'play'; Snd.sfx('menu'); }
      break; }
    case 'cutscene': updateCut(); break;
    case 'ending':
      ending.t++;
      if (!ending.credits) {
        const len = ENDING_PAGES[ending.page].length;
        if (ending.chars < len) { ending.chars += keys.a ? 3 : 1; if (pressed.a) ending.chars = len; }
        else if (pressed.a) { ending.page++; ending.chars = 0; if (ending.page >= ENDING_PAGES.length) { ending.credits = true; ending.t = 0; } }
      } else if (ending.t > 120 && (pressed.a || pressed.start)) { hasSave = true; mode = 'title'; Snd.play('title'); }
      break;
  }
  for (const k in pressed) pressed[k] = false;
}

// =================== RENDERING ===================
function txt(s, x, y, col = '#fff', size = 8, align = 'left', shadow = true) {
  ctx.font = `${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'top';
  if (shadow) { ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillText(s, x + 1, y + 1); }
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
const whiteCache = new WeakMap();
function white(c) { let w = whiteCache.get(c); if (!w) { w = G.tint(c, '#ffffff'); whiteCache.set(c, w); } return w; }
const SWORD = { up:G.item.sword, right:G.rot(G.item.sword, 1), down:G.rot(G.item.sword, 2), left:G.rot(G.item.sword, 3) };

function drawRoom(R, ox, oy) {
  const f = (T >> 4) & 3;
  for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) {
    const ch = R.tiles[y][x], v = (x * 7 + y * 13 + R.rx * 31 + R.ry * 17) & 3;
    ctx.drawImage(G.tile(R.theme, ch, v, f), ox + x * 16, oy + y * 16);
  }
  // shore foam
  if (R.theme === 'over') {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    const ph = (T >> 3) % 4;
    for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) {
      if (R.tiles[y][x] !== 'W') continue;
      const land = (a, b) => { const c = tileAt(R, a, b); return c !== null && c !== 'W' && c !== 'b'; };
      if (land(x, y - 1)) for (let i = 0; i < 16; i += 4) ctx.fillRect(ox + x * 16 + i + (ph & 1), oy + y * 16 + ((i + ph) % 3 === 0 ? 1 : 0), 3, 1);
      if (land(x - 1, y)) ctx.fillRect(ox + x * 16 + (ph & 1), oy + y * 16 + 2, 1, 12);
      if (land(x + 1, y)) ctx.fillRect(ox + x * 16 + 15 - (ph & 1), oy + y * 16 + 2, 1, 12);
      if (land(x, y + 1)) ctx.fillRect(ox + x * 16 + 2, oy + y * 16 + 15 - (ph & 1), 12, 1);
    }
  }
  // lit torches
  for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) if (R.tiles[y][x] === 't') drawFlame(ox + x * 16 + 8, oy + y * 16 + 6, 1);
  if (R.area === 'cave' && R.flames) for (const [fx, fy] of R.flames) { drawBrazier(ox + fx, oy + fy); }
  if (R.area === 'over' && R.rx === 3 && R.ry === 1) drawLighthouse(ox + 112, oy + 64, state.lit || (cut && cut.t > 70));
  if (R.area === 'over' && R.rx === 3 && R.ry === 0) drawTower(ox + 96, oy + 32);
  if (R.crackHint) { ctx.fillStyle = `rgba(255,220,150,${0.15 + 0.1 * Math.sin(T / 10)})`; ctx.fillRect(ox + 112, oy, 32, 3); }
}
function drawFlame(x, y, s) {
  const k = (T >> 2) & 3;
  G.ell(ctx, '#e0402a', x, y + 1, 4 * s, 5 * s);
  G.ell(ctx, '#ff9a30', x, y + 2 - (k & 1), 3 * s, 4 * s);
  G.ell(ctx, '#ffe070', x, y + 3, 2 * s, 2 * s);
  if (k === 2) G.px(ctx, '#ffb030', x - 1, y - 6 * s, 1, 2);
}
function drawBrazier(x, y) {
  G.ell(ctx, 'rgba(0,0,0,0.4)', x, y + 14, 7, 2);
  G.px(ctx, '#1a1020', x - 6, y + 4, 12, 9); G.px(ctx, '#7a7a8e', x - 5, y + 5, 10, 7); G.px(ctx, '#a8a8bc', x - 5, y + 5, 10, 2);
  drawFlame(x, y - 1, 1.4);
}
function drawLighthouse(x, by, lit) {
  // tower body, base at (x .. x+32, by)
  const top = by - 58;
  for (let y = top + 14; y < by; y++) {
    const t = (y - top - 14) / (by - top - 14), w = Math.round(9 + t * 5);
    const band = Math.floor((y - top) / 7) % 2;
    G.px(ctx, '#1a1020', x + 16 - w - 1, y, w * 2 + 2, 1);
    G.px(ctx, band ? '#e8e0d4' : '#d0402e', x + 16 - w, y, w * 2, 1);
    G.px(ctx, band ? '#b8b0a8' : '#9a2a20', x + 16 + w - 4, y, 4, 1);
  }
  G.px(ctx, '#1a1020', x + 12, by - 10, 8, 10); G.px(ctx, '#5a3a22', x + 13, by - 9, 6, 9);
  // gallery & lamp room
  G.px(ctx, '#1a1020', x + 4, top + 12, 24, 3); G.px(ctx, '#3a3a4a', x + 5, top + 13, 22, 1);
  G.px(ctx, '#1a1020', x + 8, top + 2, 16, 11);
  const glass = lit ? ((T >> 3) % 2 ? '#fff4a0' : '#ffe070') : '#4a5a6a';
  G.px(ctx, glass, x + 9, top + 3, 14, 9);
  for (let i = 0; i < 3; i++) G.px(ctx, '#1a1020', x + 12 + i * 4, top + 3, 1, 9);
  G.px(ctx, '#1a1020', x + 9, top - 2, 14, 5); G.px(ctx, '#c0402e', x + 10, top - 1, 12, 3); G.px(ctx, '#1a1020', x + 15, top - 5, 2, 3);
  if (lit) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x + 16, top + 7, 2, x + 16, top + 7, 40);
    g.addColorStop(0, 'rgba(255,230,140,0.55)'); g.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 30, top - 34, 92, 82);
    const a = T / 60;
    ctx.beginPath(); ctx.moveTo(x + 16, top + 7);
    ctx.lineTo(x + 16 + Math.cos(a - 0.12) * 260, top + 7 + Math.sin(a - 0.12) * 120);
    ctx.lineTo(x + 16 + Math.cos(a + 0.12) * 260, top + 7 + Math.sin(a + 0.12) * 120);
    ctx.closePath(); ctx.fillStyle = 'rgba(255,240,170,0.16)'; ctx.fill();
    ctx.restore();
  }
}
function drawTower(x, by) {
  // Fog Tower: purple spire above the X door at (x+8.., by-16)
  for (let y = -40; y < by; y++) {
    const w = 24;
    G.px(ctx, '#140c22', x, y, w * 2, 1);
    const brick = ((y >> 2) + ((y >> 3) % 2)) % 2;
    G.px(ctx, brick ? '#4a2e6a' : '#3e2458', x + 2, y, w * 2 - 4, 1);
  }
  for (let y = -36; y < by - 16; y += 8) for (let i = 0; i < 2; i++) { G.px(ctx, '#1a0a2a', x + 10 + i * 24, y, 4, 5); G.px(ctx, (T >> 4) % 3 === i ? '#c070ff' : '#7a3aaa', x + 11 + i * 24, y + 1, 2, 3); }
  // door arch
  G.px(ctx, '#0a0410', x + 16, by - 16, 16, 16); G.px(ctx, '#0a0410', x + 18, by - 19, 12, 3);
  G.px(ctx, '#7e5ea8', x + 14, by - 18, 2, 18); G.px(ctx, '#7e5ea8', x + 32, by - 18, 2, 18);
  if (!state.lit) {
    ctx.save(); ctx.globalAlpha = 0.85; ctx.imageSmoothingEnabled = true;
    ctx.beginPath(); ctx.rect(x + 14, by - 20, 20, 20); ctx.clip();
    ctx.drawImage(G.fog, (T * 0.7) % 64, 0, 64, 64, x + 10, by - 24, 28, 28);
    ctx.fillStyle = 'rgba(180,140,230,0.35)'; ctx.fillRect(x + 14, by - 20, 20, 20);
    ctx.restore();
  } else { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(160,90,255,${0.15 + 0.08 * Math.sin(T / 12)})`; ctx.fillRect(x + 16, by - 16, 16, 16); ctx.restore(); }
}

function drawPlayerAt(x, y) {
  const p = player; x = Math.round(x); y = Math.round(y);
  G.ell(ctx, 'rgba(0,0,0,0.28)', x + 8, y + 15, 5, 1);
  let set = G.hero.n;
  if (p.inv > 0 && (T >> 2) % 2) set = (T >> 3) % 2 ? G.hero.w : G.hero.r;
  if (holdItem) {
    ctx.drawImage(set.down[0], x, y);
    const spr = itemSprite(holdItem.kind);
    ctx.drawImage(spr, x + 8 - spr.width / 2, y - 16);
    if (holdItem.kind === 'shard') glowAt(x + 8, y - 8, 30, 'rgba(255,190,90,0.5)');
    return;
  }
  const fr = p.atk > 0 ? 0 : (p.anim >> 3) & 1;
  if (p.atk > 0) {
    const ext = p.atk > 13 ? 6 : p.atk < 4 ? 4 : 0, d = p.dir, s = SWORD[d];
    let sx, sy;
    if (d === 'up') { sx = x + 4; sy = y - 12 + ext; } else if (d === 'down') { sx = x + 4; sy = y + 12 - ext; }
    else if (d === 'left') { sx = x - 12 + ext; sy = y + 6; } else { sx = x + 12 - ext; sy = y + 6; }
    if (d === 'up') ctx.drawImage(s, sx, sy);
    ctx.drawImage(set[d][fr], x, y);
    if (d !== 'up') ctx.drawImage(s, sx, sy);
    if (p.atk > 6 && p.atk < 13) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; const sb = swordBox(); ctx.fillRect(sb.x, sb.y, sb.w, sb.h); }
  } else ctx.drawImage(set[p.dir][fr], x, y);
}
function itemSprite(k) {
  if (k === 'heartc') return G.item.heartc;
  if (k === 'gem50') return G.item.gem5;
  if (k === 'bagup' || k === 'bombpack') return G.item.bombs;
  return G.item[k] || G.item.gem;
}
function glowAt(x, y, r, col) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}
function drawEnemy(e) {
  const x = Math.round(e.x), y = Math.round(e.y);
  if (e.spawn > 0) {
    const k = e.spawn % 8 < 4;
    ctx.fillStyle = k ? '#ffffff' : '#c0a0ff';
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + T / 5, r = e.boss ? 14 : 6; ctx.fillRect(x + (e.boss ? 16 : 8) + Math.cos(a) * r - 1, y + (e.boss ? 16 : 8) + Math.sin(a) * r - 1, 2, 2); }
    return;
  }
  const flash = (e.inv > 0 && (T >> 1) % 2) || (e.stun > 0 && (T >> 3) % 2);
  const fly = e.fly;
  if (!e.boss) G.ell(ctx, 'rgba(0,0,0,0.25)', x + 8, y + (fly ? 17 : 14), fly ? 4 : 6, 1);
  const draw = (c, dx = 0, dy = 0, w, h) => { const img = flash ? white(c) : c; if (w) ctx.drawImage(img, x + dx, y + dy, w, h); else ctx.drawImage(img, x + dx, y + dy); };
  switch (e.type) {
    case 'slime': {
      const sq = e.hop > 0 ? Math.sin(e.hop / 4) * 2 : Math.sin(T / 10) * 0.8;
      const spr = room.theme === 'd4' ? G.ene.slimeP : room.theme === 'd3' ? G.ene.slimeB : G.ene.slime;
      draw(spr, -sq / 2, sq, 16 + sq, 16 - sq); break; }
    case 'spitter': draw(G.ene.bugDirs[e.dir], 0, e.shoot > 0 ? (T % 4 < 2 ? -1 : 1) : ((e.anim >> 3) & 1)); break;
    case 'frostling': draw(G.ene.frostDirs[e.dir], 0, e.shoot > 0 ? (T % 4 < 2 ? -1 : 1) : ((e.anim >> 3) & 1)); break;
    case 'bat': draw(G.ene.bat[e.sp > 0.2 ? (T >> 3) & 1 : 1]); break;
    case 'crab': draw((T >> 3) & 1 && (e.vx || e.vy) ? G.flip(G.ene.crab) : G.ene.crab); break;
    case 'knight': draw(G.ene.knight, 0, (T >> 4) & 1); break;
    case 'wisp': drawWisp(x, y, flash); break;
    case 'crabboss': drawCrabBoss(x, y, e, flash); break;
    case 'plantboss': drawPlantBoss(x, y, e, flash); break;
    case 'golemboss': drawGolem(x, y, e, flash); break;
    case 'witchboss': drawWitch(x, y, e, flash); break;
  }
}
// cache crab flip
G.ene.crabF = G.flip(G.ene.crab); G.flip = (orig => c => c === G.ene.crab ? G.ene.crabF : orig(c))(G.flip);

function drawWisp(x, y, flash) {
  ctx.save(); ctx.globalAlpha = 0.7 + 0.3 * Math.sin(T / 6);
  glowAt(x + 8, y + 8, 14, 'rgba(120,200,255,0.4)');
  G.ell(ctx, flash ? '#fff' : '#3a6aff', x + 8, y + 9, 6, 6);
  G.ell(ctx, flash ? '#fff' : '#8ad0ff', x + 8, y + 9, 4, 5);
  const k = (T >> 2) % 3; G.px(ctx, '#8ad0ff', x + 6 + k, y + 1, 2, 3); G.px(ctx, '#3a6aff', x + 9 - k, y + 2, 2, 3);
  G.px(ctx, '#1a1020', x + 5, y + 8, 2, 2); G.px(ctx, '#1a1020', x + 9, y + 8, 2, 2);
  ctx.restore();
}
function drawCrabBoss(x, y, e, fl) {
  const o = '#1a1020', c = fl ? '#ffffff' : '#ec6a3c', d = fl ? '#ffffff' : '#a83a20', lk = (T >> 3) & 1;
  G.ell(ctx, 'rgba(0,0,0,0.3)', x + 16, y + 30, 15, 3);
  for (let i = 0; i < 3; i++) { G.px(ctx, o, x + 2 - i * 2, y + 18 + i * 3 + (lk ^ (i & 1)), 6, 2); G.px(ctx, o, x + 26 + i * 2, y + 18 + i * 3 + (lk ^ (i & 1)), 6, 2); }
  G.ell(ctx, o, x + 16, y + 18, 15, 10); G.ell(ctx, c, x + 16, y + 18, 14, 9); G.ell(ctx, d, x + 16, y + 22, 12, 5); G.ell(ctx, '#ffb080', x + 11, y + 14, 4, 2);
  const cl = e.st === 'charge' || e.st === 'aim' ? -4 : Math.sin(T / 8) * 2;
  for (const s of [-1, 1]) {
    const cx = x + 16 + s * 16, cy = y + 6 + cl;
    G.ell(ctx, o, cx, cy, 7, 6); G.ell(ctx, c, cx, cy, 6, 5); G.px(ctx, o, cx - 1, cy - 6, 2, 5); G.px(ctx, '#ffb080', cx - 3 * s - 1, cy - 3, 2, 2);
  }
  // eyes + captain hat
  for (const s of [-1, 1]) { G.px(ctx, o, x + 16 + s * 5 - 1, y + 2, 3, 7); G.disc(ctx, o, x + 16 + s * 5, y + 3, 3); G.disc(ctx, '#ffffff', x + 16 + s * 5, y + 3, 2); G.px(ctx, o, x + 16 + s * 5, y + 3, 1, 2); }
  G.px(ctx, o, x + 7, y - 4, 18, 4); G.px(ctx, '#2a2a3a', x + 8, y - 3, 16, 2); G.px(ctx, o, x + 11, y - 8, 10, 4); G.px(ctx, '#2a2a3a', x + 12, y - 7, 8, 3); G.px(ctx, '#ffffff', x + 15, y - 6, 2, 2);
  hpBar(x, y - 12, e);
}
function drawPlantBoss(x, y, e, fl) {
  const o = '#1a1020';
  G.ell(ctx, 'rgba(0,0,0,0.3)', x + 16, y + 30, 14, 3);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + Math.sin(T / 20) * 0.2, px2 = x + 16 + Math.cos(a) * 14, py2 = y + 16 + Math.sin(a) * 14; G.ell(ctx, o, px2, py2, 6, 6); G.ell(ctx, fl ? '#fff' : '#9a3ac0', px2, py2, 5, 5); G.px(ctx, '#e070ff', px2 - 1, py2 - 2, 2, 2); }
  G.disc(ctx, o, x + 16, y + 16, 12); G.disc(ctx, fl ? '#fff' : '#4a8a2a', x + 16, y + 16, 11); G.disc(ctx, fl ? '#fff' : '#6aaa3a', x + 13, y + 12, 6);
  for (let i = 0; i < 6; i++) G.px(ctx, '#e8e4b0', x + 8 + (i * 5) % 18, y + 8 + (i * 7) % 16, 1, 2);
  if (e.mouth > 0) { G.ell(ctx, o, x + 16, y + 20, 7, 5); G.ell(ctx, '#c02040', x + 16, y + 20, 6, 4); for (let i = 0; i < 4; i++) G.px(ctx, '#ffffff', x + 11 + i * 3, y + 16, 2, 2); }
  else { G.px(ctx, o, x + 10, y + 20, 12, 2); }
  G.disc(ctx, '#ffe040', x + 11, y + 13, 2); G.disc(ctx, '#ffe040', x + 21, y + 13, 2); G.px(ctx, o, x + 11, y + 12, 1, 3); G.px(ctx, o, x + 21, y + 12, 1, 3);
  hpBar(x, y - 6, e);
}
function drawGolem(x, y, e, fl) {
  const o = '#1a1020', a = fl ? '#fff' : '#9ad8f8', b = fl ? '#fff' : '#5aa0d8', c = '#e8f8ff';
  G.ell(ctx, 'rgba(0,0,0,0.3)', x + 16, y + 31, 15, 3);
  const st = e.st === 'stomp' && e.t > 25 ? -3 : 0;
  G.px(ctx, o, x + 1, y + 8 + st, 8, 16); G.px(ctx, b, x + 2, y + 9 + st, 6, 14); G.px(ctx, o, x + 23, y + 8 + st, 8, 16); G.px(ctx, b, x + 24, y + 9 + st, 6, 14);
  G.px(ctx, o, x + 6, y + 4, 20, 24); G.px(ctx, a, x + 7, y + 5, 18, 22); G.px(ctx, c, x + 8, y + 6, 6, 4); G.px(ctx, b, x + 7, y + 20, 18, 7);
  G.px(ctx, o, x + 9, y, 14, 8); G.px(ctx, a, x + 10, y + 1, 12, 6);
  G.px(ctx, '#ff5050', x + 11, y + 3, 3, 2); G.px(ctx, '#ff5050', x + 18, y + 3, 3, 2);
  G.px(ctx, o, x + 8, y + 28, 6, 4); G.px(ctx, o, x + 18, y + 28, 6, 4);
  for (let i = 0; i < 3; i++) G.px(ctx, c, x + 4 + i * 11, y - 2 + (i % 2) * 2, 2, 4);
  hpBar(x, y - 8, e);
}
function drawWitch(x, y, e, fl) {
  if (e.alpha <= 0.02) return;
  const by = y + Math.sin(e.bob || 0) * 2, o = '#1a1020';
  ctx.save(); ctx.globalAlpha = e.alpha;
  glowAt(x + 12, by + 16, 26, 'rgba(160,80,255,0.35)');
  G.ell(ctx, 'rgba(0,0,0,0.3)', x + 12, y + 31, 9, 2);
  for (let r = 0; r < 18; r++) { const w = 3 + r * 0.5; G.px(ctx, o, x + 12 - w - 1, by + 12 + r, w * 2 + 2, 1); G.px(ctx, fl ? '#fff' : (r % 6 < 1 ? '#5a2a8a' : '#3e1a66'), x + 12 - w, by + 12 + r, w * 2, 1); }
  for (let i = 0; i < 4; i++) G.px(ctx, 'rgba(200,180,240,0.6)', x + 3 + i * 5 + ((T >> 2) + i) % 3, by + 30 + (i % 2), 3, 2);
  G.disc(ctx, o, x + 12, by + 9, 5); G.disc(ctx, fl ? '#fff' : '#9ad08a', x + 12, by + 9, 4);
  G.px(ctx, '#ff40c0', x + 9, by + 8, 2, 2); G.px(ctx, '#ff40c0', x + 13, by + 8, 2, 2); G.px(ctx, o, x + 10, by + 12, 4, 1);
  G.px(ctx, o, x + 3, by + 4, 18, 3); G.px(ctx, '#2a1048', x + 4, by + 5, 16, 1);
  for (let r = 0; r < 10; r++) { const w = Math.max(1, 6 - r * 0.6); G.px(ctx, o, x + 12 - w - 1 + r * 0.4, by + 4 - r, w * 2 + 2, 1); G.px(ctx, '#2a1048', x + 12 - w + r * 0.4, by + 4 - r, w * 2, 1); }
  G.px(ctx, '#c070ff', x + 8, by + 3, 8, 1);
  ctx.restore();
  hpBar(x - 4, y - 10, e);
}
function hpBar(x, y, e) {
  if (e.dying) return;
  G.px(ctx, '#1a1020', x + 2, y, 28, 4); G.px(ctx, '#5a1a2a', x + 3, y + 1, 26, 2); G.px(ctx, '#ff4a5a', x + 3, y + 1, Math.max(0, 26 * e.hp / e.maxHp), 2);
}
function drawProj(q) {
  const x = Math.round(q.x), y = Math.round(q.y), k = (T >> 2) & 1;
  switch (q.kind) {
    case 'rock': G.disc(ctx, '#1a1020', x, y, 3); G.disc(ctx, '#a8a0a0', x, y, 2); G.px(ctx, '#e0d8d8', x - 1, y - 1); break;
    case 'seed': G.disc(ctx, '#1a1020', x, y, 3); G.disc(ctx, '#c0a040', x, y, 2); G.px(ctx, '#6a8a2a', x, y - 3, 1, 2); break;
    case 'ice': G.px(ctx, '#1e4a7a', x - 3, y - 1, 7, 3); G.px(ctx, '#1e4a7a', x - 1, y - 3, 3, 7); G.px(ctx, '#c8f0ff', x - 2, y, 5, 1); G.px(ctx, '#c8f0ff', x, y - 2, 1, 5); break;
    case 'bubble': ctx.strokeStyle = '#e0f4ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.28); ctx.stroke(); G.px(ctx, '#ffffff', x - 2, y - 2, 2, 1); break;
    case 'fireball': glowAt(x, y, 10, 'rgba(255,120,40,0.5)'); G.disc(ctx, k ? '#ff6a20' : '#ffa030', x, y, 3); G.px(ctx, '#ffe070', x - 1, y - 1, 2, 2); break;
    case 'orb': glowAt(x, y, 14, q.reflected ? 'rgba(255,220,100,0.6)' : 'rgba(180,90,255,0.6)'); G.disc(ctx, q.reflected ? '#ffd040' : '#7a2aca', x, y, 4); G.disc(ctx, q.reflected ? '#fff8c0' : '#e0b0ff', x - 1, y - 1, 2); break;
    case 'beam': { const s = SWORD[q.dir]; ctx.drawImage(k ? white(s) : s, x - s.width / 2, y - s.height / 2); break; }
    case 'flame': glowAt(x, y, 14, 'rgba(255,140,40,0.55)'); drawFlame(x, y - 3, 1); break;
  }
}
function drawPickup(pk) {
  if (pk.t > 0 && pk.t < 120 && (T >> 2) % 2) return;
  const bob = pk.t < 0 && !pk.price ? Math.round(Math.sin(T / 15)) : 0;
  const x = Math.round(pk.x), y = Math.round(pk.y - (pk.z || 0)) + bob;
  if (pk.pedestal) { G.px(ctx, '#1a1020', x - 4, pk.y + 12, 24, 6); G.px(ctx, '#a8a8bc', x - 3, pk.y + 13, 22, 4); }
  if (pk.kind === 'shard') glowAt(x + 8, y + 8, 22 + Math.sin(T / 8) * 3, 'rgba(255,170,70,0.55)');
  if (pk.kind === 'heartc') glowAt(x + 8, y + 8, 16, 'rgba(255,90,120,0.35)');
  const spr = pk.kind === 'heart' ? G.item.heart : pk.kind === 'potion' ? G.item.potion : itemSprite(pk.kind);
  if (pk.kind === 'gem' || pk.kind === 'gem5') ctx.drawImage((T >> 3) % 4 === 0 ? white(spr) : spr, x, y);
  else ctx.drawImage(spr, x + (pk.kind === 'heart' ? 1 : 0), y + (pk.kind === 'heart' ? 4 : 0));
  if (pk.price) { ctx.drawImage(G.item.gem, x - 4, y + 16, 8, 16); txt(String(pk.price), x + 5, y + 21, '#fff'); }
}
function drawNpc(n) {
  const x = n.x, y = n.y + Math.round(Math.sin(T / 20));
  G.ell(ctx, 'rgba(0,0,0,0.3)', x + 8, n.y + 15, 6, 1);
  if (n.spr === 'fairy') {
    glowAt(x + 8, y + 6, 24, 'rgba(255,160,230,0.6)');
    G.disc(ctx, '#ffe0f4', x + 8, y + 6, 3); const w = (T >> 2) % 2 ? 6 : 4;
    G.ell(ctx, 'rgba(200,240,255,0.8)', x + 8 - w, y + 4, w - 1, 3); G.ell(ctx, 'rgba(200,240,255,0.8)', x + 8 + w, y + 4, w - 1, 3);
    if (T % 8 === 0) effects.push({ type:'p', x:x + 8 + rand(16) - 8, y:y + 8, vx:0, vy:-0.4, life:30, col:'#ffd0f0', s:1 });
    return;
  }
  if (n.spr === 'chest') { G.px(ctx, '#1a1020', x, y + 4, 16, 12); G.px(ctx, '#9a6a3a', x + 1, y + 5, 14, 10); G.px(ctx, '#ffd040', x + 7, y + 8, 2, 3); G.px(ctx, '#6e4420', x + 1, y + 7, 14, 1); return; }
  ctx.drawImage(G.npc[n.spr], x, y);
}
function drawEffect(f) {
  if (f.type === 'p') { ctx.fillStyle = f.col; ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s); }
  else if (f.type === 'puff') { const r = 3 + f.t * 0.5; ctx.globalAlpha = 1 - f.t / 18; G.disc(ctx, f.col, f.x - 4, f.y - 3, r * 0.6); G.disc(ctx, f.col, f.x + 4, f.y - 2, r * 0.5); G.disc(ctx, f.col, f.x, f.y + 3, r * 0.6); ctx.globalAlpha = 1; }
  else if (f.type === 'boom') {
    const m = f.big ? 22 : 16, p = f.t / m, r = (f.big ? 22 : 10) * Math.sqrt(p);
    ctx.globalAlpha = 1 - p;
    glowAt(f.x, f.y, r * 2, f.fire ? 'rgba(255,120,40,0.6)' : 'rgba(255,200,120,0.6)');
    G.disc(ctx, '#ff6a20', f.x, f.y, Math.round(r)); G.disc(ctx, '#ffd060', f.x, f.y, Math.round(r * 0.6)); if (p < 0.3) G.disc(ctx, '#ffffff', f.x, f.y, Math.round(r * 0.3));
    ctx.globalAlpha = 1;
  } else if (f.type === 'block') { ctx.drawImage(G.tile(room.theme, 'P', 0, 0), Math.round(f.x), Math.round(f.y)); }
}
function drawBomb(b) {
  const x = Math.round(b.x), y = Math.round(b.y), fl = b.t < 24 && (T >> 1) % 2;
  G.ell(ctx, 'rgba(0,0,0,0.3)', x, y + 6, 6, 1);
  ctx.drawImage(fl ? white(G.item.bomb) : G.item.bomb, x - 8, y - 9);
  if (T % 4 === 0) effects.push({ type:'p', x:x + 1, y:y - 9, vx:(Math.random() - 0.5), vy:-0.8, life:10, col:'#ffd040', s:1 });
}
function drawCharm(c) {
  const x = Math.round(c.x), y = Math.round(c.y), a = T / 2;
  glowAt(x, y, 10, 'rgba(120,255,220,0.4)');
  ctx.strokeStyle = '#a0fff0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5, a, a + 4); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 3, a + 2, a + 5); ctx.stroke();
}
function drawFires() {
  for (const f of fires) { glowAt(f.tx * 16 + 8, f.ty * 16 + 8, 18, 'rgba(255,130,40,0.5)'); drawFlame(f.tx * 16 + 5, f.ty * 16 + 7, 1); drawFlame(f.tx * 16 + 11, f.ty * 16 + 5, 1); }
}
function drawPortal() {
  const x = portal.x + 8, y = portal.y + 8;
  glowAt(x, y, 22, 'rgba(255,200,90,0.5)');
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28 + T / 20; G.px(ctx, i % 2 ? '#ffe070' : '#ff9030', x + Math.cos(a) * 9, y + Math.sin(a) * 5, 2, 2); }
  G.ell(ctx, 'rgba(255,240,180,0.6)', x, y, 5, 3);
}

function darkness() {
  return { d1:0.5, d2:0.45, d3:0.25, d4:0.72, cave:0.62 }[room.theme] || 0;
}
function drawLighting() {
  const a = darkness(); if (!a) return;
  lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, light.width, light.height);
  lg.fillStyle = `rgba(6,2,14,${a})`; lg.fillRect(0, 0, light.width, light.height);
  lg.globalCompositeOperation = 'destination-out';
  const L = (x, y, r, s = 1) => { const g = lg.createRadialGradient(x * SC, y * SC, 0, x * SC, y * SC, r * SC); g.addColorStop(0, `rgba(0,0,0,${s})`); g.addColorStop(0.6, `rgba(0,0,0,${s * 0.6})`); g.addColorStop(1, 'rgba(0,0,0,0)'); lg.fillStyle = g; lg.fillRect((x - r) * SC, (y - r) * SC, r * 2 * SC, r * 2 * SC); };
  L(player.x + 8, player.y + 8, 64);
  for (let y = 0; y < 11; y++) for (let x = 0; x < 16; x++) { const c = room.tiles[y][x]; if (c === 't') L(x * 16 + 8, y * 16 + 6, 56 + Math.sin(T / 5 + x) * 3); if (c === 'd' && room.isDungeon) L(x * 16 + 8, y * 16 + 8, 18, 0.5); }
  if (room.flames) for (const [fx, fy] of room.flames) L(fx, fy, 70 + Math.sin(T / 4) * 3);
  for (const q of projs) if (q.kind === 'flame' || q.kind === 'fireball' || q.kind === 'orb' || q.kind === 'beam') L(q.x, q.y, 30, 0.8);
  for (const f of effects) if (f.type === 'boom') L(f.x, f.y, 50, 1 - f.t / 22);
  for (const f of fires) L(f.tx * 16 + 8, f.ty * 16 + 8, 40);
  for (const pk of pickups) if (pk.kind === 'shard') L(pk.x + 8, pk.y + 8, 44);
  for (const e of enemies) if (e.type === 'wisp' || e.type === 'witchboss') L(e.x + 8, e.y + 8, 30, 0.6);
  if (portal) L(portal.x + 8, portal.y + 8, 40);
  if (npcs[0] && npcs[0].spr === 'fairy') L(128, 88, 60);
  ctx.drawImage(light, 0, 0, RW, RH);
}
function fogAlpha() {
  if (room.area !== 'over') return 0;
  let a = [0.5, 0.38, 0.26, 0.16][Math.min(3, state.shards)];
  if (room.rx === 3 && room.ry === 0) a += 0.2;
  if (state.lit) a = cut ? a * Math.max(0, 1 - (cut.t - 70) / 120) : (room.ry === 0 && room.rx === 3 ? 0.12 : 0);
  return Math.max(0, a);
}
function drawFog(a) {
  if (a <= 0) return;
  ctx.save(); ctx.imageSmoothingEnabled = true;
  const o1 = (T * 0.15) % 256, o2 = (T * 0.25) % 256;
  ctx.globalAlpha = a;
  for (let i = -1; i < 2; i++) for (let j = 0; j < 1; j++) ctx.drawImage(G.fog, i * 256 + o1, -20 + Math.sin(T / 200) * 10, 256, 256);
  ctx.globalAlpha = a * 0.7;
  for (let i = -1; i < 2; i++) ctx.drawImage(G.fog, i * 256 - o2 + 256, -60, 256, 256);
  ctx.restore();
}

function drawHUD() {
  const g = ctx.createLinearGradient(0, 0, 0, HUD); g.addColorStop(0, '#120c1c'); g.addColorStop(1, '#1c1428');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, HUD);
  G.px(ctx, '#3a2a4a', 0, HUD - 2, W, 1); G.px(ctx, '#0a0610', 0, HUD - 1, W, 1);
  // map
  const mx = 10, my = 16;
  G.px(ctx, '#3a3248', mx - 1, my - 1, 62, 34); G.px(ctx, '#241c30', mx, my, 60, 32);
  if (room.area === 'over' || room.area === 'cave') {
    txt('EMBER ISLE', mx, 4, '#c8b8e0');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) if (state.visited['over:' + x + ',' + y]) G.px(ctx, '#4a405e', mx + 1 + x * 10, my + 1 + y * 8, 9, 7);
    if (state.shards < 3 || !state.lit) { /* hint dot for next goal */ }
    if ((T >> 4) % 2) G.px(ctx, '#ff9a30', mx + 3 + room.rx * 10, my + 3 + room.ry * 8, 4, 3);
  } else {
    const n = +room.area[1]; txt('LEVEL-' + n, mx, 4, '#c8b8e0');
    const P = parseD(room.area);
    for (const k in P.rooms) { const [x, y] = k.split(',').map(Number); if (state.visited[room.area + ':' + k]) G.px(ctx, P.rooms[k] === 'B' ? '#7a3a4a' : '#4a405e', mx + 6 + x * 16, my + 1 + y * 8, 14, 6); }
    if ((T >> 4) % 2) G.px(ctx, '#ff9a30', mx + 11 + room.rx * 16, my + 3 + room.ry * 8, 4, 3);
  }
  // counters
  ctx.drawImage(G.item.gem, 80, 10, 8, 16); txt('x' + String(state.gems).padStart(3, '0'), 90, 15);
  ctx.drawImage(G.item.key, 80, 25, 8, 16); txt('x' + String(state.keys).padStart(2, '0'), 90, 30);
  ctx.drawImage(G.item.bomb, 78, 40, 12, 12); txt('x' + String(state.bombs).padStart(2, '0'), 90, 44);
  // shards
  for (let i = 0; i < 3; i++) { const have = i < state.shards; ctx.globalAlpha = have ? 1 : 0.25; ctx.drawImage(G.item.shard, 10 + i * 14, 50, 12, 12); ctx.globalAlpha = 1; }
  // item boxes
  const box = (x, label, k) => {
    G.px(ctx, '#5a4a7a', x, 14, 22, 30); G.px(ctx, '#0e0a14', x + 1, 15, 20, 28);
    txt(label, x + 11, 6, '#c8b8e0', 8, 'center');
    if (k) { const s = itemSprite(k); const sw = Math.min(16, s.width), sh = Math.min(16, s.height); ctx.drawImage(s, x + 11 - sw / 2, 21, sw, sh); }
  };
  box(136, 'X', state.bItem); box(162, 'Z', state.items.sword ? 'sword' : null);
  // life
  txt('-LIFE-', 222, 6, '#ff5a6a', 8, 'center');
  for (let i = 0; i < state.maxHp / 2; i++) {
    const x = 192 + (i % 8) * 8, y = 20 + Math.floor(i / 8) * 9, v = state.hp - i * 2;
    ctx.drawImage(G.item.heart, x, y);
    if (v < 2) { ctx.fillStyle = '#2a1424'; ctx.fillRect(x + (v === 1 ? 4 : 1), y + 1, v === 1 ? 2 : 5, 4); ctx.fillRect(x + (v === 1 ? 3 : 2), y + 4, v === 1 ? 2 : 3, 1); }
  }
  if (!Snd.musicOn) txt('M', 248, 54, '#665a7a', 8, 'center', false);
}
function drawTextBox() {
  if (!textBox) return;
  const top = player && player.y > 88 && room.area !== 'cave' ? HUD + 8 : (room && room.area === 'cave' ? HUD + 6 : HUD + RH - 64);
  G.px(ctx, '#0a0610', 8, top, 240, 58); G.px(ctx, '#e8d8b0', 9, top + 1, 238, 56); G.px(ctx, '#1a1226', 11, top + 3, 234, 52);
  let left = textBox.shown; const pg = textBox.pages[textBox.page];
  pg.forEach((line, i) => { const s = line.slice(0, Math.max(0, left)); left -= line.length; txt(s, 18, top + 9 + i * 12, '#f4ead0'); });
  if (textBox.shown >= pg.join('').length && (T >> 4) % 2) txt('▼', 236, top + 46, '#ffb040', 8, 'center', false);
}
function drawGame() {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, HUD, RW, RH); ctx.clip();
  const sx = shake ? (Math.random() - 0.5) * Math.min(6, shake) : 0, sy = shake ? (Math.random() - 0.5) * Math.min(6, shake) : 0;
  ctx.translate(Math.round(sx), HUD + Math.round(sy));
  if (mode === 'scroll') {
    const s = scroll, p = Math.min(1, s.t / s.dur), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const ox = -s.dx * RW * e, oy = -s.dy * RH * e;
    drawRoom(s.old, Math.round(ox), Math.round(oy));
    drawRoom(s.nu, Math.round(ox + s.dx * RW), Math.round(oy + s.dy * RH));
    const px2 = s.x0 + (s.x1 + s.dx * RW - s.x0) * e + ox, py2 = s.y0 + (s.y1 + s.dy * RH - s.y0) * e + oy;
    player.anim++;
    drawPlayerAt(px2, py2);
    if (s.old.area === 'over' && s.nu.area === 'over') drawFog(fogAlpha());
  } else if (room) {
    drawRoom(room, 0, 0);
    if (portal) drawPortal();
    drawFires();
    for (const pk of pickups) drawPickup(pk);
    for (const b of bombs) drawBomb(b);
    const list = [...npcs.map(n => ({ y:n.y, f:() => drawNpc(n) })), ...enemies.map(e => ({ y:e.y + (e.boss ? 16 : 0), f:() => drawEnemy(e) }))];
    if (mode !== 'dying' && mode !== 'gameover') list.push({ y:player.y, f:() => drawPlayerAt(player.x, player.y) });
    list.sort((a, b) => a.y - b.y).forEach(o => o.f());
    for (const q of projs) drawProj(q);
    if (charm) drawCharm(charm);
    for (const f of effects) drawEffect(f);
    drawLighting();
    drawFog(fogAlpha());
    if (mode === 'dying' || mode === 'gameover') drawDeath();
    if (cut) { if (cut.t > 60 && cut.t < 110) { ctx.fillStyle = `rgba(255,240,200,${1 - (cut.t - 60) / 50})`; ctx.fillRect(0, 0, RW, RH); } }
  }
  ctx.restore();
  if (room) drawHUD();
  if (banner) { const a = Math.min(1, banner.t / 30); ctx.globalAlpha = a; G.px(ctx, 'rgba(10,6,16,0.7)', 40, HUD + 70, 176, 22); txt(banner.text, 128, HUD + 77, '#ffd890', 8, 'center'); ctx.globalAlpha = 1; }
  drawTextBox();
  if (mode === 'pause') drawPause();
  if (mode === 'gameover') drawGameOver();
}
function drawDeath() {
  const t = dyingT;
  ctx.fillStyle = `rgba(120,0,20,${Math.min(0.5, t / 120)})`; ctx.fillRect(0, 0, RW, RH);
  const dirs = ['down', 'left', 'up', 'right'];
  const d = mode === 'gameover' ? 'down' : dirs[Math.floor(t / 5) % 4];
  if (t < 90 || mode === 'gameover') ctx.drawImage(G.hero.n[d][0], Math.round(player.x), Math.round(player.y));
}
function drawGameOver() {
  ctx.fillStyle = 'rgba(8,4,14,0.8)'; ctx.fillRect(0, HUD, W, RH);
  txt('GAME OVER', 128, HUD + 50, '#ff5a6a', 16, 'center');
  ['CONTINUE', 'SAVE & QUIT'].forEach((s, i) => txt((menuSel === i ? '> ' : '  ') + s, 80, HUD + 96 + i * 18, menuSel === i ? '#ffd890' : '#a898c0'));
}
function drawPause() {
  ctx.fillStyle = 'rgba(8,4,14,0.92)'; ctx.fillRect(0, HUD, W, RH);
  txt('INVENTORY', 128, HUD + 8, '#ffd890', 8, 'center');
  const owned = ['bombs', 'flame', 'charm'];
  owned.forEach((k, i) => {
    const x = 60 + i * 50, y = HUD + 26;
    G.px(ctx, state.bItem === k ? '#ffb040' : '#4a3a5e', x - 2, y - 2, 28, 28); G.px(ctx, '#140e1c', x, y, 24, 24);
    if (state.items[k]) { const s = itemSprite(k); ctx.drawImage(s, x + 12 - s.width / 2, y + 4); }
  });
  txt(state.bItem ? ITEM_INFO[state.bItem].name : 'NO ITEM YET', 128, HUD + 60, '#e8dcff', 8, 'center');
  txt('< >  choose item for X', 128, HUD + 72, '#8a7aa8', 8, 'center');
  // world map
  const mx = 32, my = HUD + 90;
  txt('MAP', mx, my - 2, '#c8b8e0');
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) {
    const v = state.visited['over:' + x + ',' + y];
    G.px(ctx, v ? '#5a4e70' : '#241c30', mx + x * 14, my + 10 + y * 10, 13, 9);
    const dg = DUNGEON_AT[x + ',' + y];
    if (dg && v) G.px(ctx, state.bossDead[dg] ? '#4ad070' : '#e05a5a', mx + x * 14 + 5, my + 13 + y * 10, 3, 3);
    if (x === 3 && y === 1 && v) G.px(ctx, state.lit ? '#ffe070' : '#888', mx + x * 14 + 5, my + 13 + y * 10, 3, 3);
  }
  if (room.area === 'over' && (T >> 4) % 2) G.px(ctx, '#ff9a30', mx + room.rx * 14 + 2, my + 12 + room.ry * 10, 3, 3);
  txt('SHARDS', 140, my - 2, '#c8b8e0');
  for (let i = 0; i < 3; i++) { ctx.globalAlpha = i < state.shards ? 1 : 0.2; ctx.drawImage(G.item.shard, 140 + i * 20, my + 12); ctx.globalAlpha = 1; }
  txt('Z sword  X item  C swap', 128, HUD + 146, '#8a7aa8', 8, 'center');
  txt('M music  ENTER resume', 128, HUD + 158, '#8a7aa8', 8, 'center');
}

// ---------- title / intro / ending scenes ----------
const STARS = Array.from({ length:70 }, (_, i) => [G.rng(i + 1)() * 256, G.rng(i + 99)() * 130, G.rng(i + 7)()]);
function drawSeaScene(lit, fogA) {
  const g = ctx.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, lit ? '#1a2a5a' : '#0a0818'); g.addColorStop(1, lit ? '#6a5aa0' : '#2a1a3e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 160);
  for (const [x, y, b] of STARS) { const tw = 0.5 + 0.5 * Math.sin(T / 30 + b * 10); ctx.fillStyle = `rgba(255,255,240,${(lit ? 0.9 : 0.5) * tw})`; ctx.fillRect(x, y, b > 0.8 ? 2 : 1, 1); }
  G.disc(ctx, '#f4ecd0', 206, 34, 10); G.disc(ctx, lit ? '#1a2a5a' : '#0a0818', 210, 31, 9);
  // sea
  ctx.fillStyle = lit ? '#1e3a7a' : '#14183a'; ctx.fillRect(0, 160, W, 80);
  for (let i = 0; i < 40; i++) { const y = 164 + (i * 7) % 74, x = ((i * 53 + T * (0.2 + (i % 3) * 0.1)) % 300) - 20; ctx.fillStyle = lit ? 'rgba(160,200,255,0.5)' : 'rgba(120,120,200,0.35)'; ctx.fillRect(x, y, 6 + (i % 4) * 3, 1); }
  // cliff
  ctx.fillStyle = '#1a1226'; ctx.beginPath(); ctx.moveTo(0, 240); ctx.lineTo(0, 150); ctx.lineTo(30, 140); ctx.lineTo(70, 146); ctx.lineTo(100, 168); ctx.lineTo(120, 200); ctx.lineTo(126, 240); ctx.fill();
  ctx.fillStyle = '#2a1e3a'; ctx.fillRect(0, 150, 60, 4);
  drawLighthouse(14, 146, lit);
  if (lit) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,230,140,0.12)'; ctx.fillRect(0, 162, W, 2); ctx.restore(); }
  drawFog(fogA);
}
function drawTitle() {
  drawSeaScene(false, 0.35);
  const fl = 0.85 + 0.15 * Math.sin(T / 12);
  ctx.save();
  ctx.font = `24px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#1a0a10'; ctx.fillText('EMBERFALL', 130, 52);
  const g = ctx.createLinearGradient(0, 48, 0, 74); g.addColorStop(0, '#fff2a0'); g.addColorStop(0.5, '#ffa040'); g.addColorStop(1, '#e0402a');
  ctx.globalAlpha = fl; ctx.fillStyle = g; ctx.fillText('EMBERFALL', 128, 50); ctx.restore();
  txt('THE LAST LIGHTHOUSE', 128, 84, '#d8c8f0', 8, 'center');
  const opts = hasSave ? ['NEW GAME', 'CONTINUE'] : ['NEW GAME'];
  opts.forEach((s, i) => txt((titleSel === i ? '> ' : '  ') + s, 144, 124 + i * 16, titleSel === i ? '#ffd890' : '#9a8ab8'));
  txt('Z / SPACE TO START', 176, 196, (T >> 5) % 2 ? '#ffffff' : '#9a8ab8', 8, 'center');
  txt('ARROWS move  Z sword  X item', 128, 214, '#6a5a88', 8, 'center', false);
  txt('C swap  ENTER pause  M music', 128, 226, '#6a5a88', 8, 'center', false);
}
function drawStoryText(pages, page, chars) {
  const lines = wrap(pages[page])[0] ? wrap(pages[page]).flat() : [];
  G.px(ctx, 'rgba(8,4,14,0.75)', 8, 30, 240, 16 + lines.length * 14);
  let left = chars;
  lines.forEach((l, i) => { txt(l.slice(0, Math.max(0, left)), 16, 38 + i * 14, '#f4ead0'); left -= l.length; });
  if (chars >= pages[page].length && (T >> 4) % 2) txt('▼', 228, 34 + lines.length * 14, '#ffb040', 8, 'center', false);
}
function drawIntro() {
  drawSeaScene(false, 0.55);
  drawStoryText(INTRO_PAGES, introPage, introChars);
  txt('ENTER: skip', 250, 228, '#6a5a88', 8, 'right', false);
}
function drawEnding() {
  drawSeaScene(true, 0);
  if (!ending.credits) drawStoryText(ENDING_PAGES, ending.page, ending.chars);
  else {
    G.px(ctx, 'rgba(8,4,14,0.75)', 24, 24, 208, 126);
    txt('THE END', 128, 34, '#ffd890', 16, 'center');
    const s = Math.floor(state.frames / 60), tm = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    txt('Keeper Wren saved', 128, 62, '#f4ead0', 8, 'center');
    txt('Emberfall Isle!', 128, 74, '#f4ead0', 8, 'center');
    txt('TIME   ' + tm, 52, 96, '#c8b8e0');
    txt('HEARTS ' + state.maxHp / 2, 52, 108, '#c8b8e0');
    txt('FALLS  ' + state.deaths, 52, 120, '#c8b8e0');
    txt('Thanks for playing!', 128, 136, '#ffb040', 8, 'center');
  }
}
function draw() {
  ctx.setTransform(SC, 0, 0, SC, 0, 0); ctx.imageSmoothingEnabled = false;
  if (mode === 'title') drawTitle();
  else if (mode === 'intro') drawIntro();
  else if (mode === 'ending') drawEnding();
  else drawGame();
  if (fade) {
    const a = fade.t < fade.dur / 2 ? fade.t / (fade.dur / 2) : (fade.dur - fade.t) / (fade.dur / 2);
    ctx.fillStyle = fade.white ? `rgba(255,248,230,${clamp(a, 0, 1)})` : `rgba(0,0,0,${clamp(a, 0, 1)})`; ctx.fillRect(0, 0, W, H);
  }
}

// ---------- loop ----------
let acc = 0, last = performance.now();
function loop(now) {
  acc += Math.min(100, now - last); last = now;
  let steps = 0;
  while (acc >= 1000 / 60 && steps < 4) { update(); acc -= 1000 / 60; steps++; }
  if (steps) draw();
  requestAnimationFrame(loop);
}
(document.fonts && document.fonts.load ? document.fonts.load(`8px ${FONT}`).catch(() => {}) : Promise.resolve()).then(() => { Snd.play('title'); requestAnimationFrame(loop); });
