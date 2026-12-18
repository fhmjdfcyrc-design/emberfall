// ===== EMBERFALL — audio (original chiptunes + sfx) =====
const Snd = (() => {
  let ac = null, master = null, musicGain = null, sfxGain = null;
  let musicOn = true, current = null, timer = null, nextTime = 0, step = [0, 0], pos = [0, 0];
  const NOTE = { C:0, 'C#':1, D:2, 'D#':3, E:4, F:5, 'F#':6, G:7, 'G#':8, A:9, 'A#':10, B:11 };
  const freq = n => { const m = n.match(/^([A-G]#?)(\d)$/); if (!m) return 0; return 440 * Math.pow(2, (NOTE[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
  const parse = s => s.trim().split(/\s+/).filter(t => t !== '|').map(t => { const [n, d] = t.split(':'); return [n === 'R' ? 0 : freq(n), +d]; });
  const rep = (s, n) => Array(n).fill(s).join(' ');
  const TRACKS = {
    title:{ tempo:0.2, lead:"C5:4 G4:4 A4:4 E4:4 F4:4 C4:4 F4:4 G4:4", bass:"C3:2 G3:2 C4:2 G3:2 A2:2 E3:2 A3:2 E3:2 F2:2 C3:2 F3:2 C3:2 G2:2 D3:2 G3:2 D3:2", wave:'triangle' },
    over:{ tempo:0.135, lead:"E4:2 G4:2 C5:3 B4:1 A4:2 G4:2 E4:4 F4:2 A4:2 D5:3 C5:1 B4:2 A4:2 G4:4 E4:2 G4:2 C5:3 D5:1 E5:2 D5:2 C5:2 A4:2 G4:2 A4:2 B4:2 D5:2 C5:8", bass:"C3:4 G3:4 C3:4 G3:4 F3:4 C4:4 G3:4 D3:4 C3:4 G3:4 A3:4 E3:4 G3:4 G3:4 C3:8" },
    dungeon:{ tempo:0.17, lead:"A4:2 R:1 C5:1 E5:2 D5:2 C5:2 B4:2 A4:4 G4:2 R:1 B4:1 D5:2 C5:2 B4:2 G4:2 A4:4 F4:2 A4:2 C5:2 F5:2 E5:3 D5:1 C5:2 B4:2 A4:4 E4:4 A4:8", bass:"A2:2 A2:2 E3:2 A2:2 A2:2 A2:2 E3:2 A2:2 G2:2 G2:2 D3:2 G2:2 G2:2 G2:2 D3:2 G2:2 F2:2 F2:2 C3:2 F2:2 E2:2 E2:2 B2:2 E2:2 A2:2 A2:2 E3:2 A2:2 A2:4 R:4" },
    boss:{ tempo:0.11, lead:"E5:1 E5:1 R:1 E5:1 G5:1 E5:1 D5:1 B4:1 E5:1 E5:1 R:1 E5:1 A5:1 G5:1 F#5:1 D5:1 C5:1 C5:1 R:1 C5:1 E5:1 C5:1 B4:1 G4:1 B4:2 D#5:2 F#5:2 B5:2", bass: rep("E2:1 E3:1", 8) + ' ' + rep("C2:1 C3:1", 4) + ' ' + rep("B1:1 B2:1", 4) },
    ending:{ tempo:0.115, lead:"E4:2 G4:2 C5:3 B4:1 A4:2 G4:2 E4:4 F4:2 A4:2 D5:3 C5:1 B4:2 A4:2 G4:4 E4:2 G4:2 C5:3 D5:1 E5:2 D5:2 C5:2 A4:2 G4:2 A4:2 B4:2 D5:2 C5:8", bass:"C3:4 G3:4 C3:4 G3:4 F3:4 C4:4 G3:4 D3:4 C3:4 G3:4 A3:4 E3:4 G3:4 G3:4 C3:8", wave:'triangle' },
  };
  for (const k in TRACKS) { TRACKS[k].l = parse(TRACKS[k].lead); TRACKS[k].b = parse(TRACKS[k].bass); }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    musicGain = ac.createGain(); musicGain.gain.value = 0.32; musicGain.connect(master);
    sfxGain = ac.createGain(); sfxGain.gain.value = 0.6; sfxGain.connect(master);
    if (current) { const c = current; current = null; play(c); }
  }
  function tone(f, t, dur, type, vol, dest, slide) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }
  let noiseBuf = null;
  function noise(t, dur, vol, hp) {
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = hp || 1200;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t); s.stop(t + dur + 0.02);
  }
  function sched() {
    if (!ac || !current) return;
    const T = TRACKS[current];
    while (nextTime < ac.currentTime + 0.15) {
      // advance in eighth-note ticks
      for (let v = 0; v < 2; v++) {
        const seq = v ? T.b : T.l;
        if (step[v] <= 0) {
          const [f, d] = seq[pos[v]];
          if (f && musicOn) tone(f, nextTime, d * T.tempo * 0.92, v ? 'triangle' : (T.wave || 'square'), v ? 0.5 : 0.18, musicGain);
          step[v] = d; pos[v] = (pos[v] + 1) % seq.length;
        }
        step[v]--;
      }
      nextTime += T.tempo;
    }
  }
  function play(name) {
    if (current === name) return;
    current = name; step = [0, 0]; pos = [0, 0];
    if (!ac) return;
    nextTime = ac.currentTime + 0.05;
    if (!timer) timer = setInterval(sched, 30);
  }
  function stop() { current = null; }
  const SFX = {
    sword: t => { noise(t, 0.09, 0.35, 2600); tone(900, t, 0.08, 'square', 0.06, sfxGain, 300); },
    beam: t => { tone(600, t, 0.2, 'square', 0.08, sfxGain, 1400); },
    hit: t => { tone(220, t, 0.08, 'square', 0.18, sfxGain, 90); noise(t, 0.06, 0.25, 800); },
    kill: t => { noise(t, 0.25, 0.4, 500); tone(300, t, 0.2, 'square', 0.1, sfxGain, 60); },
    hurt: t => { tone(180, t, 0.18, 'sawtooth', 0.18, sfxGain, 70); },
    gem: t => { tone(1320, t, 0.06, 'square', 0.1, sfxGain); tone(1760, t + 0.06, 0.12, 'square', 0.1, sfxGain); },
    heart: t => { [880, 1100, 1320].forEach((f, i) => tone(f, t + i * 0.05, 0.08, 'square', 0.09, sfxGain)); },
    key: t => { [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, t + i * 0.06, 0.1, 'square', 0.09, sfxGain)); },
    fanfare: t => { [[523, 0], [659, .15], [784, .3], [1046, .45]].forEach(([f, d]) => tone(f, t + d, d === .45 ? 0.6 : 0.15, 'square', 0.12, sfxGain)); },
    secret: t => { [784, 740, 622, 440, 415, 659, 831, 1046].forEach((f, i) => tone(f, t + i * 0.09, 0.12, 'square', 0.09, sfxGain)); },
    door: t => { tone(120, t, 0.25, 'square', 0.15, sfxGain, 60); noise(t, 0.2, 0.2, 300); },
    bomb: t => { noise(t, 0.6, 0.8, 200); tone(90, t, 0.5, 'sawtooth', 0.2, sfxGain, 30); },
    place: t => { tone(300, t, 0.06, 'square', 0.1, sfxGain, 200); },
    flame: t => { noise(t, 0.3, 0.3, 900); tone(200, t, 0.2, 'sawtooth', 0.05, sfxGain, 500); },
    charm: t => { tone(500, t, 0.25, 'triangle', 0.15, sfxGain, 1200); },
    text: t => { tone(1400, t, 0.02, 'square', 0.04, sfxGain); },
    low: t => { tone(1600, t, 0.06, 'square', 0.04, sfxGain); },
    die: t => { [523, 494, 466, 440, 415, 392].forEach((f, i) => tone(f, t + i * 0.12, 0.14, 'square', 0.12, sfxGain)); },
    boss: t => { tone(80, t, 0.6, 'sawtooth', 0.25, sfxGain, 40); noise(t, 0.6, 0.4, 300); },
    shatter: t => { noise(t, 0.4, 0.4, 3000); tone(1800, t, 0.3, 'square', 0.06, sfxGain, 600); },
    menu: t => { tone(1000, t, 0.04, 'square', 0.08, sfxGain); },
    buy: t => { tone(1046, t, 0.06, 'square', 0.1, sfxGain); tone(1568, t + 0.07, 0.15, 'square', 0.1, sfxGain); },
    push: t => { noise(t, 0.3, 0.25, 250); },
    lighthouse: t => { [262, 330, 392, 523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.12, 0.5, 'triangle', 0.15, sfxGain)); },
  };
  function sfx(name) { if (!ac) return; const f = SFX[name]; if (f) f(ac.currentTime + 0.005); }
  function toggleMusic() { musicOn = !musicOn; return musicOn; }
  return { init, play, stop, sfx, toggleMusic, get musicOn() { return musicOn; } };
})();
