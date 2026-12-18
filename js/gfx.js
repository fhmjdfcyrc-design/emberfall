// ===== EMBERFALL — graphics (procedural pixel art) =====
const G = {};
G.rng = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
G.make = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; fn && fn(g); return c; };
G.sprite = (rows, pal) => G.make(rows[0].length, rows.length, g => {
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const col = pal[r[i]]; if (!col) continue; g.fillStyle = col; g.fillRect(i, j, 1, 1); } });
});
G.flip = c => G.make(c.width, c.height, g => { g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); });
G.rot = (c, q) => G.make(q % 2 ? c.height : c.width, q % 2 ? c.width : c.height, g => {
  g.translate(g.canvas.width / 2, g.canvas.height / 2); g.rotate(q * Math.PI / 2); g.drawImage(c, -c.width / 2, -c.height / 2);
});
G.tint = (c, col) => G.make(c.width, c.height, g => { g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); });
const px = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, w, h); };
G.px = px;
G.disc = (g, c, cx, cy, r) => { for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - y * y))); px(g, c, cx - w, cy + y, w * 2 + 1, 1); } };
G.ell = (g, c, cx, cy, rx, ry) => { for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); px(g, c, cx - w, cy + y, w * 2 + 1, 1); } };

// ---------- Hero: Wren ----------
const HERO_PAL = { k:'#1a1020', s:'#f4bc8c', e:'#1a1020', h:'#7a3b1e', H:'#b8642c', b:'#2f6fd6', B:'#1f4a9a', r:'#e2452b', y:'#e0a830', n:'#5a3a22' };
const HERO_ROWS = {
  down:[[
"................",".....kkkkkk.....","....khhHHhhk....","...khhhhhhhhk...","...khhsssshhk...",
"...ksessssesk...","...kssssssssk...","....krrrrrrk....","...kbrrrrrrbk...","..ksbbbbbbbbsk..",
"..ksbbBBBBbbsk..","...kyyyyyyyyk...","...kbbbbbbbbk...","...kBBBkkBBBk...","...knnk...kk....","...kkk.........."],
[
"................",".....kkkkkk.....","....khhHHhhk....","...khhhhhhhhk...","...khhsssshhk...",
"...ksessssesk...","...kssssssssk...","....krrrrrrk....","...kbrrrrrrbk...","..ksbbbbbbbbsk..",
"..ksbbBBBBbbsk..","...kyyyyyyyyk...","...kbbbbbbbbk...","...kBBBkkBBBk...","....kk...knnk...","..........kkk..."]],
  up:[[
"................",".....kkkkkk.....","....khhhhhhk....","...khhHHhhhhk...","...khhhhhhhhk...",
"...khhhhhhhhk...","...kshhhhhhsk...","....krrrrrrk....","...kbbbbbbrrk...","..ksbbbbbbbrsk..",
"..ksbbbbbbbbsk..","...kyyyyyyyyk...","...kbbbbbbbbk...","...kBBBkkBBBk...","...knnk...kk....","...kkk.........."],
[
"................",".....kkkkkk.....","....khhhhhhk....","...khhHHhhhhk...","...khhhhhhhhk...",
"...khhhhhhhhk...","...kshhhhhhsk...","....krrrrrrk....","...kbbbbbbrrk...","..ksbbbbbbbrsk..",
"..ksbbbbbbbbsk..","...kyyyyyyyyk...","...kbbbbbbbbk...","...kBBBkkBBBk...","....kk...knnk...","..........kkk..."]],
  right:[[
"................","....kkkkkk......","...khhHHhhk.....","..khhhhhhhhk....","..khhhhhsssk....",
"..khhhhssesk....","..kkhhhsssssk...","..rrkrrrrrk.....",".rrkbbbbbbk.....","...kbbbsbbbk....",
"...kbbbsbbbk....","...kyyyyyyyk....","...kbbbbbbbk....","...kBBBkBBBk....","...knnk.knnk....","...kkk..kkk....."],
[
"................","....kkkkkk......","...khhHHhhk.....","..khhhhhhhhk....","..khhhhhsssk....",
"..khhhhssesk....","..kkhhhsssssk...",".r.rkrrrrrk.....","rr.kbbbbbbk.....","...kbbbsbbbk....",
"...kbbbsbbbk....","...kyyyyyyyk....","...kbbbbbbbk....","....kBBBBBk.....","....knnnnk......","....kkkkk......."]],
};
G.hero = {};
for (const pal of ['n', 'w', 'r']) {
  const p = pal === 'n' ? HERO_PAL : pal === 'w' ? { ...HERO_PAL, b:'#ffffff', B:'#c8d8ff', r:'#ffe060', s:'#ffffff', h:'#ffe060', H:'#ffffff' } : { ...HERO_PAL, b:'#d03030', B:'#801818', r:'#ffffff', h:'#300808' };
  const set = {};
  set.down = HERO_ROWS.down.map(r => G.sprite(r, p));
  set.up = HERO_ROWS.up.map(r => G.sprite(r, p));
  set.right = HERO_ROWS.right.map(r => G.sprite(r, p));
  set.left = set.right.map(G.flip);
  G.hero[pal] = set;
}

// ---------- Enemies ----------
const SLIME_ROWS = [
"................","................","................","................","......kkkk......",
"....kkggggkk....","...kgwwggggGk...","..kgwwgggggggk..","..kggeggggegGk..","..kgggggggggGGk.",
".kggggggggggGGk.",".kGgggggggggGGk.",".kGGGGGGGGGGGGk.","..kkkkkkkkkkkk..","................","................"];
const BUG_ROWS = [
"................","......kkkk......","....kkrrrrkk....","...krryyrrrRk...","..krryyrrrrrRk..",
".lkrrrrsrrsrRkl.","..krrsrrrrrrRk..",".lkrrrrrrsrrRkl.","..kRrrrrrrrrRk..",".lkRRrrrrrrRRkl.",
"..kkRRRRRRRRkk..","...kkkmmmmkkk...","....kemmmmek....",".....kkkkkk.....","................","................"];
const BAT_ROWS = [[
"................","................",".k............k.",".kk..........kk.",".kpk...kk...kpk.",
".kppk.kppk.kppk.","..kppkpeepkppk..","...kPkppppkPk...","....k.kPPk.k....",".......kk.......",
"................","................","................","................","................","................"],[
"................","................","................","................","................",
"......kkkk......",".....kpeepk.....","...kkkppppkkk...","..kpppkPPkpppk..",".kppkk.kk.kkppk.",
".kpk........kpk.",".kk..........kk.","................","................","................","................"]];
const CRAB_ROWS = [
"................","................","..kk........kk..",".kcck......kcck.",".kcCck....kcCck.",
"..kcck.kk.kcck..","...kkkwkkwkkk...","....kcekkeck....","..kcccccccccck..","..kccwccccwcck..",
".kcCccccccccCck.",".kCCCCCCCCCCCCk.","..kkCkkkkkkCkk..","..k.k.k..k.k.k..","................","................"];
const KNIGHT_ROWS = [
"................",".....kkkkkk.....","....khhhhhhk....","...khHhhhhHhk...","...khkbbbbkhk...",
"...kkbebbebkk...","....kbbkkbbk....",".....kbbbbk.....","...kkkkbbkkkk...","..kbk.kbbk.kbk..",
"..kbk.kBBk.kbk..","..kk.kbbbbk.kk..",".....kbkkbk.....",".....kbkkbk.....","....kbbk.kbbk...","....kkk...kkk..."];
const KEEPER_ROWS = [
"................",".....kkkkkk.....","....khhhhhhk....","...kkkkkkkkkk...","....kssssssk....",
"....ksekkesk....","....kwwsswwk....","...kcwwwwwwck...","..kccwwwwwwcck..","..kcccwwwwccck..",
".kyccccwwccccsk.",".kyykcccccccck..","..kkcccccccck...","...kCcccccccCk..","...kCCCCCCCCk...","....kkk..kkk...."];
const CAT_ROWS = [
"................","...k........k...","..kok......kok..","..kopk....kpok..","..kookkkkkkook..",
"..kooooooooook..","..koekooookeok..","..kooowppwoook..","...kowwwwwwok...","....kkkkkkkk....",
"...kbbbybbbbk...","..kobbbbbbbbok..","..kobbbbbbbbok..","...kbbbbbbbbk...","...kowk..kwok...","....kk....kk...."];

const pal = (o) => Object.assign({ k:'#1a1020' }, o);
G.ene = {
  slime: G.sprite(SLIME_ROWS, pal({ g:'#5cc85a', G:'#2f8a3a', w:'#e0ffd0', e:'#1a1020' })),
  slimeB: G.sprite(SLIME_ROWS, pal({ g:'#5a9cf0', G:'#2a5aa8', w:'#e0f0ff', e:'#1a1020' })),
  slimeP: G.sprite(SLIME_ROWS, pal({ g:'#b06ae0', G:'#6a2a98', w:'#f4e0ff', e:'#1a1020' })),
  bug: G.sprite(BUG_ROWS, pal({ r:'#d84a3a', R:'#8a2a2a', y:'#ffb070', s:'#fff0d0', l:'#3a2020', m:'#ffe0a0', e:'#1a1020' })),
  frost: G.sprite(BUG_ROWS, pal({ r:'#7ac8f0', R:'#3a78b8', y:'#ffffff', s:'#e8f8ff', l:'#20304a', m:'#c8f0ff', e:'#1a1020' })),
  bat: BAT_ROWS.map(r => G.sprite(r, pal({ p:'#7a4ab0', P:'#4a2070', e:'#ff5050' }))),
  crab: G.sprite(CRAB_ROWS, pal({ c:'#ec6a3c', C:'#a83a20', w:'#ffffff', e:'#1a1020' })),
  knight: G.sprite(KNIGHT_ROWS, pal({ b:'#f0ead8', B:'#b8ae94', h:'#7a8296', H:'#b0b8cc', e:'#ff4030' })),
};
G.ene.bugDirs = { down: G.ene.bug, up: G.rot(G.ene.bug, 2), left: G.rot(G.ene.bug, 1), right: G.rot(G.ene.bug, 3) };
G.ene.frostDirs = { down: G.ene.frost, up: G.rot(G.ene.frost, 2), left: G.rot(G.ene.frost, 1), right: G.rot(G.ene.frost, 3) };
G.npc = {
  keeper: G.sprite(KEEPER_ROWS, pal({ c:'#3a5a9a', C:'#263e6e', s:'#f4bc8c', e:'#1a1020', w:'#f4f4f4', h:'#5a3a2a', y:'#ffd040' })),
  cat: G.sprite(CAT_ROWS, pal({ o:'#f0a040', w:'#ffffff', e:'#40c060', p:'#f08090', b:'#6a3a8a', y:'#ffd040' })),
  hank: G.sprite(CRAB_ROWS, pal({ c:'#c070e0', C:'#7a3a9a', w:'#ffffff', e:'#1a1020' })),
};
G.npc.frog = G.make(16, 16, g => {
  G.ell(g, '#1a1020', 8, 10, 7, 5); G.ell(g, '#4caf50', 8, 10, 6, 4); G.ell(g, '#8be07a', 8, 12, 4, 2);
  G.disc(g, '#1a1020', 4, 5, 3); G.disc(g, '#1a1020', 11, 5, 3); G.disc(g, '#ffffff', 4, 5, 2); G.disc(g, '#ffffff', 11, 5, 2);
  px(g, '#1a1020', 4, 5, 1, 2); px(g, '#1a1020', 11, 5, 1, 2); px(g, '#2a6a2a', 5, 11, 6, 1);
  px(g, '#c040c0', 3, 1, 10, 2); px(g, '#ffd040', 7, 0, 2, 1); // tiny fortune-teller hat band
});
G.npc.yeti = G.make(16, 16, g => {
  G.ell(g, '#1a1020', 8, 9, 7, 7); G.ell(g, '#f2f6ff', 8, 9, 6, 6); G.ell(g, '#c9d8ee', 9, 12, 4, 3);
  G.ell(g, '#8aa0c8', 8, 7, 4, 2); px(g, '#1a1020', 6, 6, 1, 2); px(g, '#1a1020', 10, 6, 1, 2);
  px(g, '#ffffff', 7, 9, 1, 1); px(g, '#ffffff', 9, 9, 1, 1); px(g, '#1a1020', 7, 8, 3, 1);
});
G.npc.miner = G.make(16, 16, g => { // a dusty note on a crate
  px(g, '#1a1020', 2, 7, 12, 8); px(g, '#9a6a3a', 3, 8, 10, 6); px(g, '#6e4420', 3, 10, 10, 1); px(g, '#6e4420', 3, 12, 10, 1);
  px(g, '#f4ead0', 5, 4, 7, 6); px(g, '#8a7a5a', 6, 5, 5, 1); px(g, '#8a7a5a', 6, 7, 4, 1);
});

// ---------- Items & pickups ----------
G.item = {};
G.item.sword = G.make(8, 16, g => { px(g, '#1a1020', 2, 0, 4, 12); px(g, '#e8f0ff', 3, 1, 2, 10); px(g, '#a0b0d0', 4, 2, 1, 9); px(g, '#1a1020', 0, 11, 8, 3); px(g, '#c08a3a', 1, 12, 6, 1); px(g, '#6a4020', 3, 13, 2, 3); });
G.item.bombs = G.make(16, 16, g => { G.disc(g, '#1a1020', 8, 9, 6); G.disc(g, '#3a4a7a', 8, 9, 5); px(g, '#8aa0e0', 5, 6, 2, 2); px(g, '#c08a3a', 7, 1, 2, 3); px(g, '#ffd040', 8, 0, 2, 2); });
G.item.bomb = G.item.bombs;
G.item.flame = G.make(8, 16, g => { px(g, '#1a1020', 2, 3, 4, 13); px(g, '#c0503a', 3, 4, 2, 11); px(g, '#ffd040', 2, 0, 4, 4); px(g, '#ff8030', 3, 1, 2, 2); });
G.item.charm = G.make(16, 16, g => { G.disc(g, '#1a1020', 8, 8, 6); G.disc(g, '#60d0c0', 8, 8, 5); G.disc(g, '#e0fff8', 8, 8, 2); px(g, '#1a1020', 8, 3, 1, 4); px(g, '#1a1020', 3, 8, 4, 1); });
G.item.key = G.make(8, 16, g => { G.disc(g, '#1a1020', 4, 4, 3); G.disc(g, '#ffd040', 4, 4, 2); px(g, '#1a1020', 4, 4, 1, 1); px(g, '#1a1020', 3, 6, 3, 9); px(g, '#ffd040', 4, 7, 1, 7); px(g, '#ffd040', 5, 11, 2, 1); px(g, '#ffd040', 5, 13, 2, 1); });
const HEART = [".kk.kk.", "krrkrrk", "krwrrrk", "krrrrrk", ".krrrk.", "..krk..", "...k..."];
G.item.heart = G.sprite(HEART, { k:'#1a1020', r:'#e83a4a', w:'#ffc0c8' });
G.item.heartc = G.make(16, 16, g => { const h = G.sprite(HEART, { k:'#1a1020', r:'#ff3a5a', w:'#ffffff' }); g.drawImage(h, 0, 0, 7, 7, 1, 1, 14, 14); });
G.item.potion = G.make(8, 16, g => { px(g, '#1a1020', 1, 5, 6, 10); px(g, '#e0405a', 2, 8, 4, 6); px(g, '#ffffff', 2, 6, 4, 2); px(g, '#8a5a3a', 2, 2, 4, 3); px(g, '#ff9aa8', 3, 9, 1, 2); });
G.gem = (col, dark) => G.make(8, 16, g => { const rows = ["...k....", "..kwk...", ".kwcck..", "kwccccck", "kccccdk.", ".kccdk..", "..kdk...", "...k...."]; rows.forEach((r, j) => { for (let i = 0; i < 8; i++) { const ch = r[i]; if (ch === '.') continue; px(g, ch === 'k' ? '#1a1020' : ch === 'w' ? '#ffffff' : ch === 'd' ? dark : col, i, j + 4); } }); });
G.item.gem = G.gem('#40d070', '#1a8a40');
G.item.gem5 = G.gem('#4a8af0', '#2040a0');
G.item.shard = G.make(16, 16, g => {
  const pts = ["......kk........", ".....kyyk.......", "....kyywyk......", "....kyywwyk.....", "...koyyyyyyk....", "...kooyyyyyyk...", "..kroooyyyyyk...", "..krrooooyyyk...", "..krrrooooyk....", "...krrrroook....", "....krrrrok.....", ".....krrrk......", "......krk.......", ".......k........"];
  pts.forEach((r, j) => { for (let i = 0; i < 16; i++) { const ch = r[i]; if (ch === '.') continue; px(g, { k:'#3a1008', y:'#ffe070', w:'#ffffff', o:'#ff9030', r:'#e0402a' }[ch], i, j + 1); } });
});

// ---------- Tiles ----------
const DPAL = {
  d1:{ wall:'#2a6e74', wallL:'#4fa0a4', wallD:'#163e44', floor:'#36525c', floor2:'#2e4852', block:'#3e8a8a', water:'#1e5a8a', waterL:'#4a8ac0' },
  d2:{ wall:'#4e6a2e', wallL:'#7c9a4a', wallD:'#2a3e18', floor:'#5a4a34', floor2:'#4e402c', block:'#6a7a3a', water:'#2a5a5a', waterL:'#5a9a8a' },
  d3:{ wall:'#5a82b8', wallL:'#a4c8ee', wallD:'#304c78', floor:'#a8c4dc', floor2:'#98b4cc', block:'#7aa0cc', water:'#3a78b8', waterL:'#8ac0f0' },
  d4:{ wall:'#4a2e6a', wallL:'#7e5ea8', wallD:'#24143a', floor:'#2e2640', floor2:'#282038', block:'#5a3e7e', water:'#3a2a5a', waterL:'#6a5a9a' },
  cave:{ wall:'#5e3e26', wallL:'#8a6038', wallD:'#341e10', floor:'#1c161c', floor2:'#18121a', block:'#5a3a24', water:'#1e3a5a', waterL:'#4a6a9a' },
};
G.DPAL = DPAL;
function grass(g, r) {
  px(g, '#5aa84e', 0, 0, 16, 16);
  for (let i = 0; i < 7; i++) px(g, '#47903f', r() * 15, r() * 14, 1, 2);
  for (let i = 0; i < 4; i++) px(g, '#7cc866', r() * 16, r() * 16);
}
function speck(g, base, cols, n, r) { px(g, base, 0, 0, 16, 16); for (let i = 0; i < n; i++) px(g, cols[i % cols.length], r() * 16, r() * 16); }
function boulder(g, r, cracked, ground) {
  ground(g, r);
  G.ell(g, 'rgba(0,0,0,0.25)', 8, 13, 7, 2);
  G.disc(g, '#26222e', 8, 8, 7); G.disc(g, '#8a8c9c', 8, 8, 6); G.disc(g, '#a8acbc', 7, 6, 4); px(g, '#d4d8e4', 5, 4, 2, 2);
  px(g, '#6a6c7c', 9, 11, 4, 2); px(g, '#6a6c7c', 12, 8, 2, 3);
  if (cracked) { const c = '#26222e'; px(g, c, 8, 2, 1, 3); px(g, c, 7, 5, 1, 2); px(g, c, 8, 7, 1, 2); px(g, c, 9, 9, 1, 3); px(g, c, 5, 8, 2, 1); px(g, c, 10, 6, 2, 1); }
}
function rockWall(g, r, base, light, dark) {
  px(g, base, 0, 0, 16, 16);
  for (let i = 0; i < 3; i++) { const x = r() * 12 | 0, y = r() * 12 | 0, w = 4 + (r() * 5 | 0), h = 3 + (r() * 3 | 0); px(g, light, x, y, w, 1); px(g, light, x, y, 1, h); px(g, dark, x + 1, y + h, w, 1); px(g, dark, x + w, y + 1, 1, h); }
  for (let i = 0; i < 6; i++) px(g, dark, r() * 16, r() * 16);
}
function drawTile(g, theme, ch, v, f) {
  const r = G.rng(v * 977 + ch.charCodeAt(0) * 131 + 7);
  const D = DPAL[theme];
  if (theme === 'over') {
    switch (ch) {
      case '.': case 'L': grass(g, r); break;
      case ',': grass(g, r);
        for (let i = 0; i < 3; i++) { const x = 2 + r() * 10 | 0, y = 3 + r() * 9 | 0; px(g, '#2f7a32', x, y + 1, 1, 3); px(g, '#3f8f3a', x + 1, y, 1, 4); px(g, '#2f7a32', x + 2, y + 1, 1, 3); }
        for (let i = 0; i < 2; i++) { const x = 1 + r() * 13 | 0, y = 1 + r() * 13 | 0, c = ['#fff6c0', '#ffd0e8', '#ffe060'][r() * 3 | 0]; px(g, c, x, y, 1, 1); px(g, c, x + 1, y + 1); px(g, c, x - 1, y + 1); px(g, c, x, y + 2); px(g, '#e0a020', x, y + 1); }
        break;
      case 'T': grass(g, r);
        G.ell(g, 'rgba(0,0,0,0.22)', 8, 14, 7, 2);
        px(g, '#5a3a1e', 7, 11, 3, 5);
        G.disc(g, '#163a1e', 8, 7, 7); G.disc(g, '#2a7a36', 8, 7, 6); G.disc(g, '#3c9a44', 7, 6, 4); G.disc(g, '#56b452', 6, 5, 2);
        for (let i = 0; i < 5; i++) px(g, '#1f5e2a', 4 + r() * 9, 6 + r() * 6);
        px(g, '#8ad270', 5, 3); break;
      case 'M': rockWall(g, r, '#9b6438', '#c78e56', '#64391c'); break;
      case 'R': boulder(g, r, false, grass); break;
      case 'r': case 'q': boulder(g, r, true, (gg, rr) => (theme === 'over' ? grass(gg, rr) : 0)); break;
      case 'W': {
        px(g, '#2c72cc', 0, 0, 16, 16); px(g, '#2864b8', 0, 8, 16, 8);
        for (let i = 0; i < 4; i++) { const y = (i * 4 + (r() * 3 | 0)) % 16, x = ((r() * 16 | 0) + f * 2) % 16; px(g, '#6fb0f2', x, y, 4, 1); px(g, '#6fb0f2', (x + 8) % 16, (y + 2) % 16, 2, 1); }
        if (f % 2) px(g, '#a8d4ff', (r() * 14 | 0), (r() * 14 | 0)); break; }
      case 's': speck(g, '#e5cc8a', ['#cfb06a', '#f4e2ae', '#d8bc78'], 10, r); break;
      case 'p': speck(g, '#c9a46a', ['#a88450', '#dcc08a'], 8, r); px(g, '#b8925a', r() * 12, r() * 12, 3, 2); break;
      case 'b': px(g, '#2c72cc', 0, 0, 16, 16); px(g, '#4a2a14', 0, 0, 16, 16); for (let x = 0; x < 16; x += 4) { px(g, '#a8703a', x, 0, 3, 16); px(g, '#c88a4a', x, 0, 1, 16); } px(g, '#2a1a0a', 0, 3, 16, 1); px(g, '#2a1a0a', 0, 12, 16, 1); break;
      case 'B': grass(g, r); px(g, 'rgba(0,0,0,0.2)', 0, 12, 16, 4);
        for (let i = 0; i < 9; i++) { const x = r() * 14 | 0, y = r() * 14 | 0, w = 2 + r() * 6 | 0; px(g, '#2e4214', x, y, w, 2); px(g, '#5e7f2a', x, y, w, 1); }
        for (let i = 0; i < 8; i++) px(g, '#e8e4b0', r() * 16, r() * 16);
        for (let i = 0; i < 3; i++) px(g, '#c0305a', r() * 15, r() * 15, 2, 2); break;
      case 'S': speck(g, '#eaf1f9', ['#c9d8ec', '#ffffff', '#d8e4f4'], 10, r); break;
      case 'P': speck(g, '#eaf1f9', ['#c9d8ec', '#ffffff'], 6, r);
        G.ell(g, 'rgba(40,60,100,0.25)', 8, 14, 6, 2); px(g, '#5a3a1e', 7, 12, 2, 4);
        for (let t = 0; t < 3; t++) { const y = 1 + t * 4, w = 2 + t * 2; for (let k = 0; k < 5; k++) px(g, '#163a34', 8 - w - (k >> 1), y + k, (w + (k >> 1)) * 2, 1); for (let k = 0; k < 4; k++) px(g, '#2f6e5c', 8 - w - (k >> 1) + 1, y + k, (w + (k >> 1)) * 2 - 2, 1); px(g, '#ffffff', 8 - w, y + 1, w, 1); px(g, '#ffffff', 7, y, 2, 1); }
        break;
      case 'K': rockWall(g, r, '#3b3350', '#5a4e78', '#221c32'); break;
      case 'k': speck(g, '#5a5270', ['#4a4260', '#6e668a', '#504866'], 12, r); break;
      case 'G': grass(g, r); G.ell(g, 'rgba(0,0,0,0.25)', 8, 14, 6, 2);
        px(g, '#1a1020', 3, 3, 10, 12); px(g, '#1a1020', 4, 2, 8, 1); px(g, '#8a8a9e', 4, 3, 8, 11); px(g, '#a8a8bc', 4, 3, 3, 10); px(g, '#5a5a6e', 7, 5, 2, 7); px(g, '#5a5a6e', 5, 7, 6, 2); px(g, '#4a7a3a', 3, 13, 10, 2); break;
      case 'Y': grass(g, r); G.ell(g, 'rgba(0,0,0,0.25)', 8, 14, 6, 2);
        px(g, '#1a1020', 3, 1, 10, 14); px(g, '#9a9aae', 4, 2, 8, 12); px(g, '#c0c0d0', 4, 2, 3, 12); G.disc(g, '#ffd040', 6, 5, 1); G.disc(g, '#ffd040', 10, 5, 1); px(g, '#1a1020', 6, 5); px(g, '#1a1020', 10, 5); px(g, '#e08030', 8, 7, 1, 2); px(g, '#6a6a7e', 4, 10, 8, 1); px(g, '#6a6a7e', 4, 13, 8, 1); break;
      case 'n': grass(g, r); px(g, '#5a3a1e', 7, 9, 2, 7); px(g, '#1a1020', 1, 2, 14, 9); px(g, '#c08a4a', 2, 3, 12, 7); px(g, '#8a5a2a', 3, 5, 10, 1); px(g, '#8a5a2a', 3, 7, 8, 1); break;
      case 'H': grass(g, r); G.ell(g, 'rgba(0,0,0,0.25)', 8, 15, 8, 1);
        px(g, '#1a1020', 1, 7, 14, 9); px(g, '#ecdcb4', 2, 8, 12, 7); px(g, '#6a4020', 7, 10, 3, 5); px(g, '#ffe080', 3, 9, 3, 3); px(g, '#1a1020', 4, 9, 1, 3);
        for (let y = 0; y < 8; y++) { px(g, '#1a1020', 7 - y - 1, y, 2 * y + 4, 1); px(g, y < 2 ? '#e86a4a' : '#c0503a', 7 - y, y, 2 * y + 2, 1); }
        px(g, '#8a3020', 0, 7, 16, 1); break;
      case 'C': rockWall(g, r, '#9b6438', '#c78e56', '#64391c');
        px(g, '#0a0608', 3, 5, 10, 11); px(g, '#0a0608', 4, 3, 8, 2); px(g, '#0a0608', 5, 2, 6, 1); px(g, '#2a1a12', 3, 4, 1, 12); break;
      case 'D': px(g, '#5e6e6a', 0, 0, 16, 16); px(g, '#7f8e86', 1, 1, 14, 14); px(g, '#0a0608', 3, 4, 10, 12); px(g, '#0a0608', 4, 2, 8, 2); px(g, '#c8a040', 7, 0, 2, 2); break;
      case 'Q': px(g, '#5a6862', 0, 0, 16, 16); for (let y = 0; y < 16; y += 4) for (let x = (y % 8 ? 0 : -4); x < 16; x += 8) { px(g, '#7f8e86', x + 1, y + 1, 6, 2); px(g, '#9aa8a0', x + 1, y + 1, 6, 1); } break;
      case 'X': rockWall(g, r, '#3b3350', '#5a4e78', '#221c32'); break;
      default: grass(g, r);
    }
    return;
  }
  // dungeon / cave themes
  switch (ch) {
    case 'w': case 'x':
      if (theme === 'cave') rockWall(g, r, D.wall, D.wallL, D.wallD);
      else {
        px(g, D.wallD, 0, 0, 16, 16);
        for (let y = 0; y < 16; y += 4) for (let x = (y % 8 ? -4 : 0); x < 16; x += 8) { px(g, D.wall, x + 1, y + 1, 7, 3); px(g, D.wallL, x + 1, y + 1, 7, 1); }
      }
      if (ch === 'x') { const c = '#0a0608'; px(g, c, 6, 3, 1, 3); px(g, c, 7, 6, 1, 3); px(g, c, 8, 9, 2, 1); px(g, c, 9, 10, 1, 3); px(g, c, 5, 8, 2, 1); }
      break;
    case 'd': px(g, '#0a0810', 0, 0, 16, 16); px(g, D.floor2, 0, 0, 16, 1); break;
    case 'l': px(g, D.wallD, 0, 0, 16, 16); px(g, '#1a1020', 1, 1, 14, 14); px(g, '#8a5a2a', 2, 2, 12, 12); px(g, '#6a4020', 2, 5, 12, 1); px(g, '#6a4020', 2, 10, 12, 1); px(g, '#ffd040', 6, 6, 4, 4); px(g, '#1a1020', 7, 7, 2, 2); break;
    case 'z': px(g, '#1a1020', 0, 0, 16, 16); for (let x = 1; x < 16; x += 3) { px(g, '#8a8aa0', x, 0, 2, 16); px(g, '#c0c0d4', x, 0, 1, 16); } px(g, '#5a5a6e', 0, 7, 16, 2); break;
    case '.': case 'P': case 'O': case 'o': case 't': case 'Z': case 'I':
      if (theme === 'cave') { speck(g, D.floor, ['#2a2026', '#120c12'], 8, r); }
      else { px(g, D.floor, 0, 0, 16, 16); px(g, D.floor2, 15, 0, 1, 16); px(g, D.floor2, 0, 15, 16, 1); px(g, D.floor2, 7, 7, 2, 2); }
      if (ch === 'O' || ch === 'P') {
        px(g, '#0a0810', 0, 0, 16, 16); px(g, D.block, 1, 1, 14, 14); px(g, D.wallL, 1, 1, 14, 2); px(g, D.wallL, 1, 1, 2, 14); px(g, D.wallD, 3, 13, 12, 2); px(g, D.wallD, 13, 3, 2, 12);
        if (ch === 'P') { px(g, D.wallL, 6, 6, 4, 4); px(g, D.wallD, 7, 7, 2, 2); }
      }
      if (ch === 'o' || ch === 't') { G.ell(g, 'rgba(0,0,0,0.3)', 8, 14, 6, 2); px(g, '#1a1020', 3, 6, 10, 9); px(g, '#7a7a8e', 4, 7, 8, 7); px(g, '#a8a8bc', 4, 7, 8, 2); px(g, '#2a2030', 5, 7, 6, 2); }
      if (ch === 'Z') { px(g, '#1a1020', 1, 1, 14, 15); px(g, '#6e6e84', 2, 2, 12, 13); px(g, '#9a9ab0', 2, 2, 12, 3); px(g, '#ff4030', 4, 6, 2, 2); px(g, '#ff4030', 10, 6, 2, 2); px(g, '#1a1020', 5, 10, 6, 3); px(g, '#e8e8f0', 5, 10, 1, 1); px(g, '#e8e8f0', 10, 10, 1, 1); }
      if (ch === 'I') { px(g, '#1e4a7a', 0, 0, 16, 16); px(g, '#8fd4f4', 1, 1, 14, 14); px(g, '#c8f0ff', 2, 2, 5, 2); px(g, '#c8f0ff', 2, 2, 2, 6); px(g, '#ffffff', 3, 3, 2, 1); px(g, '#5aaad8', 9, 10, 5, 4); }
      break;
    case 'W': px(g, D.water, 0, 0, 16, 16); for (let i = 0; i < 3; i++) { const y = (i * 5 + (r() * 3 | 0)) % 16, x = ((r() * 16 | 0) + f * 2) % 16; px(g, D.waterL, x, y, 4, 1); } break;
    case 'i': px(g, '#cfe8f8', 0, 0, 16, 16); px(g, '#b8d8ee', 15, 0, 1, 16); px(g, '#b8d8ee', 0, 15, 16, 1);
      for (let k = 0; k < 4; k++) px(g, '#ffffff', 2 + k + (v % 3) * 3, 9 - k, 1, 1); px(g, '#e8f6ff', 10, 3, 3, 1); break;
    default: px(g, D.floor, 0, 0, 16, 16);
  }
}
const tileCache = new Map();
G.tile = (theme, ch, v, f) => {
  const key = theme + ch + (v & 3) + '|' + (ch === 'W' ? f : 0);
  let c = tileCache.get(key);
  if (!c) { c = G.make(16, 16, g => drawTile(g, theme, ch, v & 3, f)); tileCache.set(key, c); }
  return c;
};

// ---------- Fog texture (tileable value noise) ----------
G.fog = G.make(128, 128, g => {
  const N = 8, grid = []; const r = G.rng(42);
  for (let i = 0; i < N * N; i++) grid.push(r());
  const at = (x, y) => grid[((y % N + N) % N) * N + ((x % N + N) % N)];
  const sm = t => t * t * (3 - 2 * t);
  const img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    let v = 0, amp = 0.6, freq = 1;
    for (let o = 0; o < 3; o++) {
      const fx = x / 128 * N * freq, fy = y / 128 * N * freq, ix = Math.floor(fx), iy = Math.floor(fy), tx = sm(fx - ix), ty = sm(fy - iy);
      const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
      v += amp * ((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty); amp *= 0.5; freq *= 2;
    }
    const i = (y * 128 + x) * 4; img.data[i] = 214; img.data[i + 1] = 210; img.data[i + 2] = 232; img.data[i + 3] = Math.max(0, Math.min(255, (v - 0.35) * 420));
  }
  g.putImageData(img, 0, 0);
});
