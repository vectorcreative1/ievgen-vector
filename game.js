(function () {
  const openBtn = document.getElementById('game-open');
  const dialog = document.getElementById('game');
  if (!openBtn || !dialog || !dialog.showModal) return;
  const arena = document.getElementById('game-arena');
  const logosEl = document.getElementById('game-logos');
  const ship = document.getElementById('game-ship');
  const resultEl = document.getElementById('game-result');
  const playBtn = document.getElementById('game-again');
  const closeBtn = document.getElementById('game-close');
  let startTimer = null;

  const RESULT_MESSAGE = 'Which brand will my ideas fly into next?';

  const SHIP_W = 132;
  const SHIP_H = 195;
  const SHIP_BOTTOM = -44;   // the character hangs a little below the window
  const BULLET_W = 30;
  const BULLET_H = 44;
  const FEEDBACK_W = 33;
  const FEEDBACK_H = 32;
  const FEEDBACK_SPEED = 2.4;
  const SHOT_INTERVAL = 900;
  const BULLET_SPEED = 2.6;
  const BULLET_ACCEL = 0.15;
  const PAIN_DURATION = 900;
  const HIT_SHOT_BLOCK = 1200;
  const MARGIN = 14;
  const STEP_DOWN = 9;
  const CHARGE_TIME = 500;   // the bulb first lights up over the head, then flies
  const IDEA_DURATION = 600;
  const BURST_COLORS = ['#fff', '#4aa8ff', '#f3e600'];
  const FEEDBACK_BURST_COLORS = ['#e3151a'];

  // short synthesised sounds, so there is nothing to download
  let audio = null;
  let muted = localStorage.getItem('game-muted') === '1';
  function unlockSound() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audio) audio = new Ctx();
    if (audio.state === 'suspended') audio.resume();
  }
  function tone(type, from, to, length, volume, delay) {
    if (muted || !audio) return;
    const t = audio.currentTime + (delay || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }
  const sfx = {
    light: () => tone('sine', 620, 1240, 0.22, 0.05),
    throw: () => tone('triangle', 320, 780, 0.12, 0.07),
    hit: () => { tone('square', 660, 1320, 0.08, 0.05); tone('sine', 1760, 1760, 0.18, 0.06, 0.06); },
    smash: () => { tone('square', 2200, 900, 0.07, 0.04); tone('triangle', 3100, 1500, 0.1, 0.035, 0.03); },
    block: () => { tone('square', 900, 180, 0.12, 0.07); tone('triangle', 1400, 700, 0.09, 0.05, 0.02); },
    drop: () => tone('square', 420, 110, 0.08, 0.025),
    feedback: () => tone('sawtooth', 240, 120, 0.2, 0.035),
    hurt: () => { tone('sawtooth', 200, 45, 0.4, 0.12); tone('square', 90, 40, 0.25, 0.08); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.28, 0.08, i * 0.13)),
  };

  // background music: an original 8-bit loop, a marching bass with a few high blips on top
  const BASS = [110, 110, 165, 110, 131, 110, 165, 147,   87, 87, 131, 87, 110, 87, 131, 123,
                98, 98, 147, 98, 123, 98, 147, 131,       82, 82, 123, 82, 104, 82, 123, 147];
  const LEAD = [440, 0, 0, 523, 0, 0, 659, 0,   0, 0, 523, 0, 440, 0, 0, 0,
                392, 0, 0, 494, 0, 0, 587, 0,   659, 0, 0, 0, 415, 0, 494, 0];
  let tempo = 0.65;   // the speed of everything: slow at first, faster with every logo gone
  let musicStep = 0;
  let nextNote = 0;
  // notes are placed on the audio clock a moment ahead; the march gets faster as the logos go
  function playMusic(progress) {
    if (muted || !audio) return;
    const now = audio.currentTime;
    if (nextNote < now) nextNote = now;
    const step = 0.29 - 0.07 * progress;
    while (nextNote < now + 0.12) {
      const i = musicStep % BASS.length;
      const wait = nextNote - now;
      tone('square', BASS[i], BASS[i] * 0.98, step * 0.8, 0.03, wait);
      if (LEAD[i]) tone('square', LEAD[i], LEAD[i], step * 0.6, 0.012, wait);
      musicStep++;
      nextNote += step;
    }
  }

  // the night sky behind the game: stars stay where they are and twinkle, now and then a comet passes
  const sky = document.createElement('canvas');
  sky.className = 'g-stars';
  sky.setAttribute('aria-hidden', 'true');
  arena.prepend(sky);
  const skyPen = sky.getContext('2d');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stars = [];
  let skyId = null;
  let comet = null;
  let nextComet = 0;
  function drawComet(ts, w, h) {
    if (!nextComet) nextComet = ts + 1500;
    if (!comet && ts >= nextComet) {
      const x = w * (0.1 + Math.random() * 0.8);
      const speed = 380 + Math.random() * 220;
      comet = { x, y: h * (0.04 + Math.random() * 0.4), vx: (x < w / 2 ? 0.91 : -0.91) * speed, vy: 0.41 * speed, born: ts, life: 1500 + Math.random() * 500 };
    }
    if (!comet) return;
    const age = (ts - comet.born) / comet.life;
    if (age >= 1) {
      comet = null;
      nextComet = ts + 3000 + Math.random() * 5000;
      return;
    }
    const sec = (ts - comet.born) / 1000;
    const x = comet.x + comet.vx * sec;
    const y = comet.y + comet.vy * sec;
    const long = 0.32 * Math.min(1, sec * 3);   // the tail grows out of the head
    const tx = x - comet.vx * long;
    const ty = y - comet.vy * long;
    const fade = Math.sin(Math.PI * age);       // appears and dies away gently
    const tail = skyPen.createLinearGradient(x, y, tx, ty);
    tail.addColorStop(0, `rgba(210,232,255,${0.8 * fade})`);
    tail.addColorStop(1, 'rgba(74,168,255,0)');
    skyPen.globalAlpha = 1;
    skyPen.strokeStyle = tail;
    skyPen.lineWidth = 2;
    skyPen.lineCap = 'round';
    skyPen.beginPath();
    skyPen.moveTo(x, y);
    skyPen.lineTo(tx, ty);
    skyPen.stroke();
    skyPen.globalAlpha = fade;
    skyPen.shadowColor = '#4aa8ff';
    skyPen.shadowBlur = 12;
    skyPen.fillStyle = '#fff';
    skyPen.beginPath();
    skyPen.arc(x, y, 2.2, 0, Math.PI * 2);
    skyPen.fill();
    skyPen.shadowBlur = 0;
    skyPen.globalAlpha = 1;
  }
  function drawStars(ts) {
    const w = arena.clientWidth;
    const h = arena.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (sky.width !== Math.round(w * dpr) || sky.height !== Math.round(h * dpr)) {
      sky.width = Math.round(w * dpr);
      sky.height = Math.round(h * dpr);
      stars = Array.from({ length: Math.round((w * h) / 6000) }, () => (
        { x: Math.random(), y: Math.random(), big: Math.random(), phase: Math.random() * 7 }));
    }
    const t = calm ? 0 : ts / 1000;
    skyPen.setTransform(dpr, 0, 0, dpr, 0, 0);
    skyPen.clearRect(0, 0, w, h);
    skyPen.fillStyle = '#cfe4ff';
    stars.forEach((s) => {
      skyPen.globalAlpha = 0.75 * (0.25 + 0.75 * s.big) * (0.5 + 0.5 * Math.sin(t * (1 + s.big * 2) + s.phase));
      skyPen.beginPath();
      skyPen.arc(s.x * w, s.y * h, 0.5 + s.big * s.big, 0, Math.PI * 2);
      skyPen.fill();
    });
    if (!calm) drawComet(ts, w, h);
    skyId = dialog.open ? requestAnimationFrame(drawStars) : null;
  }

  let logos = [];
  let bullets = [];
  let enemyBullets = [];
  let active = false;
  let formationX = 0;
  let dir = 1;
  let wobbleY = 0;
  let shipX = 0;
  let shipSpeed = 6;
  let wasMoving = false;
  let lastShot = 0;
  let shotBlockedUntil = 0;
  let lastEnemyShot = 0;
  let painTimer = null;
  let ideaTimer = null;
  let animId = null;
  const keys = {};

  function shipW() { return window.innerWidth <= 520 ? 105 : SHIP_W; }
  function shipH() { return window.innerWidth <= 520 ? 156 : SHIP_H; }
  function shipBottom() { return window.innerWidth <= 520 ? -34 : SHIP_BOTTOM; }
  function feedbackW() { return window.innerWidth <= 520 ? 26 : FEEDBACK_W; }
  function feedbackH() { return window.innerWidth <= 520 ? 25 : FEEDBACK_H; }

  function centerShip() {
    shipX = arena.clientWidth / 2 - shipW() / 2;
    ship.style.left = shipX + 'px';
  }
  centerShip();

  function collectLogos() {
    logos = Array.from(logosEl.querySelectorAll('.g-logo')).map((el) => ({
      el,
      alive: true,
    }));
  }

  function resetLogos() {
    logos.forEach((l) => {
      l.alive = true;
      l.el.classList.remove('is-hit');
      l.el.style.transform = '';
    });
  }

  function clearBullets() {
    bullets.forEach((b) => { if (b.el.parentNode) b.el.parentNode.removeChild(b.el); });
    bullets = [];
    enemyBullets.forEach((b) => { if (b.el.parentNode) b.el.parentNode.removeChild(b.el); });
    enemyBullets = [];
  }

  function shipTop() {
    return arena.clientHeight - shipH() - shipBottom();
  }

  function spawnBullet(ts) {
    const el = document.createElement('div');
    el.className = 'g-bullet';
    const x = shipX + shipW() / 2 - BULLET_W / 2;
    const y = shipTop() - BULLET_H + 10;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    arena.appendChild(el);
    el.style.opacity = 0;
    sfx.light();
    bullets.push({ el, x, y, speed: BULLET_SPEED * tempo, born: ts, charging: true });
    triggerIdea();
  }

  function spawnFeedback(logo) {
    const r = baseRect(logo.el);
    const x = r.left + formationX + (r.right - r.left) / 2 - feedbackW() / 2;
    const y = r.bottom + wobbleY;
    const el = document.createElement('div');
    el.className = 'g-feedback';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    arena.appendChild(el);
    enemyBullets.push({ el, x, y });
    sfx.feedback();
  }

  function baseRect(el) {
    return {
      left: el.offsetLeft,
      top: el.offsetTop,
      right: el.offsetLeft + el.offsetWidth,
      bottom: el.offsetTop + el.offsetHeight,
    };
  }

  function spawnBurst(x, y, colors) {
    const palette = colors || BURST_COLORS;
    const count = 10;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'pixel-burst';
      el.style.background = palette[Math.floor(Math.random() * palette.length)];
      const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.6 - 0.3);
      const dist = 26 + Math.random() * 36;
      el.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      el.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      arena.appendChild(el);
      requestAnimationFrame(() => el.classList.add('is-burst'));
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 520);
    }
  }

  function triggerShake() {
    ship.classList.remove('is-hit');
    void ship.offsetWidth;
    ship.classList.add('is-hit');
  }

  function triggerLean(angleDeg) {
    ship.style.setProperty('--lean', angleDeg + 'deg');
    ship.classList.remove('is-leaning');
    void ship.offsetWidth;
    ship.classList.add('is-leaning');
  }

  function triggerPain() {
    ship.classList.add('is-pain');
    clearTimeout(painTimer);
    painTimer = setTimeout(() => ship.classList.remove('is-pain'), PAIN_DURATION);
  }

  function triggerIdea() {
    ship.classList.add('is-idea');
    clearTimeout(ideaTimer);
    ideaTimer = setTimeout(() => ship.classList.remove('is-idea'), IDEA_DURATION);
  }

  function update(ts) {
    if (!active) return;

    if (keys.left) shipX -= shipSpeed;
    if (keys.right) shipX += shipSpeed;
    shipX = Math.max(0, Math.min(arena.clientWidth - shipW(), shipX));
    ship.style.left = shipX + 'px';

    const isMoving = !!(keys.left || keys.right);
    if (isMoving !== wasMoving) {
      triggerLean(keys.right ? -7 : 7);
      wasMoving = isMoving;
    }

    const standing = logos.filter((l) => l.alive);
    if (standing.length) {
      // the fewer logos are left, the faster the rest move
      const pace = 0.45 + 1.75 * (1 - standing.length / logos.length);
      formationX += dir * pace;
      const boxes = standing.map((l) => baseRect(l.el));
      const left = Math.min(...boxes.map((r) => r.left)) + formationX;
      const right = Math.max(...boxes.map((r) => r.right)) + formationX;
      const atLeft = left <= MARGIN && dir < 0;
      const atRight = right >= arena.clientWidth - MARGIN && dir > 0;
      if (atLeft || atRight) {
        dir = atLeft ? 1 : -1;
        // one step down at every turn, but never close enough to crowd the character
        const bottom = Math.max(...boxes.map((r) => r.bottom));
        const room = Math.max(0, shipTop() - 75 - bottom);
        wobbleY = Math.min(room, wobbleY + STEP_DOWN);
      }
    }

    const progress = 1 - standing.length / logos.length;
    tempo = 0.65 + 0.85 * progress;
    playMusic(progress);

    logos.forEach((l) => {
      if (!l.alive) return;
      l.el.style.transform = `translate(${formationX}px, ${wobbleY}px)`;
    });

    if (ts - lastShot > SHOT_INTERVAL / tempo && ts > shotBlockedUntil) {
      spawnBullet(ts);
      lastShot = ts;
    }

    const aliveLogos = logos.filter((l) => l.alive);
    const enemyShotInterval = aliveLogos.length === 1 ? 2000 : aliveLogos.length === 2 ? 1400 : 1500 - 700 * (1 - aliveLogos.length / logos.length);
    if (ts - lastEnemyShot > enemyShotInterval && aliveLogos.length) {
      spawnFeedback(aliveLogos[Math.floor(Math.random() * aliveLogos.length)]);
      lastEnemyShot = ts;
    }

    bullets.forEach((b) => {
      if (b.charging) {
        // it grows above the head and follows the character until it is ready
        const t = Math.min(1, (ts - b.born) * tempo / CHARGE_TIME);
        const grown = 1 - Math.pow(1 - t, 3);
        b.x = shipX + shipW() / 2 - BULLET_W / 2;
        b.y = shipTop() - BULLET_H + 10;
        b.el.style.left = b.x + 'px';
        b.el.style.top = b.y + 'px';
        b.el.style.opacity = grown;
        b.el.style.scale = 0.2 + 0.8 * grown;
        b.charging = t < 1;
        if (!b.charging) {
          sfx.throw();
          b.startY = b.y;
          b.el.style.transformOrigin = '50% 0';   // from here the top of the picture is what hits
        }
        return;
      }
      b.speed += BULLET_ACCEL * tempo * tempo;
      b.y -= b.speed;
      b.el.style.top = b.y + 'px';
      // it gets a little smaller the further up it flies
      b.el.style.scale = 1 - 0.4 * Math.max(0, Math.min(1, (b.startY - b.y) / b.startY));
    });
    enemyBullets.forEach((b) => {
      b.y += FEEDBACK_SPEED * tempo;
      b.el.style.top = b.y + 'px';
    });

    bullets.forEach((b) => {
      if (b.hit || b.charging) return;
      logos.forEach((l) => {
        if (!l.alive) return;
        const r = baseRect(l.el);
        const left = r.left + formationX;
        const right = r.right + formationX;
        const top = r.top + wobbleY;
        const bottom = r.bottom + wobbleY;
        if (
          b.x + BULLET_W > left && b.x < right &&
          b.y < bottom && b.y + BULLET_H > top
        ) {
          l.alive = false;
          l.el.classList.add('is-hit');
          sfx.hit();
          b.hit = true;
          spawnBurst((left + right) / 2, (top + bottom) / 2);
        }
      });
    });

    // a bulb can knock a message out of the air; both are gone
    bullets.forEach((b) => {
      if (b.hit || b.charging) return;
      const m = enemyBullets.find((e) => !e.hit &&
        b.x + BULLET_W > e.x && b.x < e.x + feedbackW() &&
        b.y < e.y + feedbackH() && b.y + BULLET_H > e.y);
      if (!m) return;
      b.hit = true;
      m.hit = true;
      spawnBurst(m.x + feedbackW() / 2, m.y + feedbackH() / 2, ['#fff', '#ff3b3b', '#f3e600']);
      sfx.block();
    });

    // a bulb that misses every brand breaks against the top of the window
    bullets.forEach((b) => {
      if (b.hit || b.charging || b.y > 0) return;
      b.hit = true;
      spawnBurst(b.x + BULLET_W / 2, 6);
      sfx.smash();
    });

    enemyBullets.forEach((b) => {
      if (b.hit) return;
      const sTop = shipTop();
      if (
        b.x + feedbackW() > shipX && b.x < shipX + shipW() &&
        b.y < sTop + shipH() && b.y + feedbackH() > sTop
      ) {
        b.hit = true;
        triggerShake();
        sfx.hurt();
        triggerPain();
        shotBlockedUntil = ts + HIT_SHOT_BLOCK;
        spawnBurst(shipX + shipW() / 2, sTop + shipH() / 2, FEEDBACK_BURST_COLORS);
      }
    });

    // a message that misses the character breaks against the bottom of the window
    enemyBullets.forEach((b) => {
      if (b.hit || b.y + feedbackH() < arena.clientHeight) return;
      b.hit = true;
      spawnBurst(b.x + feedbackW() / 2, arena.clientHeight - 6, ['#ff3b3b', '#e3151a', '#fff']);
      sfx.drop();
    });

    bullets = bullets.filter((b) => {
      if (b.hit || b.y < -40) {
        if (b.el.parentNode) b.el.parentNode.removeChild(b.el);
        return false;
      }
      return true;
    });

    enemyBullets = enemyBullets.filter((b) => {
      if (b.hit || b.y > arena.clientHeight + 10) {
        if (b.el.parentNode) b.el.parentNode.removeChild(b.el);
        return false;
      }
      return true;
    });

    if (logos.every((l) => !l.alive)) {
      finishGame();
      return;
    }

    animId = requestAnimationFrame(update);
  }

  function stopGame() {
    active = false;
    clearTimeout(startTimer);
    if (animId) cancelAnimationFrame(animId);
    animId = null;
    keys.left = keys.right = false;
    clearBullets();
    arena.classList.remove('is-playing');
  }

  function finishGame() {
    stopGame();
    sfx.win();
    resultEl.textContent = RESULT_MESSAGE;
    dialog.classList.add('is-over');
    playBtn.focus();
  }

  function prepare() {
    stopGame();
    dialog.classList.remove('is-over');
    resultEl.textContent = '';
    collectLogos();
    resetLogos();
    centerShip();
    ship.classList.remove('is-pain', 'is-idea');
  }

  function startGame() {
    formationX = 0;
    dir = 1;
    wobbleY = 0;
    wasMoving = false;
    tempo = 0.65;
    musicStep = 0;
    nextNote = 0;
    lastShot = 0;
    shotBlockedUntil = 0;
    lastEnemyShot = 0;
    active = true;
    arena.classList.add('is-playing');
    animId = requestAnimationFrame(update);
  }

  // a short pause first, so the logos can be seen before the shooting starts
  function newRound() {
    prepare();
    startTimer = setTimeout(startGame, 700);
  }

  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.preventDefault();
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  });

  // the two round buttons under the window: hold to move
  [['game-left', 'left'], ['game-right', 'right']].forEach(([id, side]) => {
    const btn = document.getElementById(id);
    const hold = (on) => { keys[side] = on && active; btn.classList.toggle('is-down', on); };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture(e.pointerId); hold(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => btn.addEventListener(type, () => hold(false)));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  openBtn.addEventListener('click', () => {
    unlockSound();
    dialog.showModal();
    document.documentElement.style.overflow = 'hidden';
    cancelAnimationFrame(skyId);
    comet = null;
    nextComet = 0;
    skyId = requestAnimationFrame(drawStars);
    newRound();
  });
  playBtn.addEventListener('click', () => { unlockSound(); newRound(); });
  const soundBtn = document.getElementById('game-sound');
  const showSound = () => {
    soundBtn.classList.toggle('is-off', muted);
    soundBtn.setAttribute('aria-pressed', String(!muted));
  };
  soundBtn.addEventListener('click', () => {
    muted = !muted;
    localStorage.setItem('game-muted', muted ? '1' : '0');
    unlockSound();
    showSound();
    arena.focus();
  });
  showSound();
  closeBtn.addEventListener('click', () => dialog.close());
  // a click on the blurred site around the window closes it too
  dialog.addEventListener('pointerdown', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    stopGame();
    cancelAnimationFrame(skyId);
    document.documentElement.style.overflow = '';
  });
})();
