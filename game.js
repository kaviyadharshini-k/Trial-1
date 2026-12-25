/**
 * Fresnel Carillon — Phase 1: Project Foundation
 * A mysterious coastal lighthouse action-puzzle game built around
 * tuned bells, musical chords, and Fresnel light beams.
 */

(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const muteBtn = document.getElementById("mute-btn");
  const resetBtn = document.getElementById("reset-btn");
  const stateBadge = document.getElementById("state-badge");
  const bellBadge = document.getElementById("bell-badge");
  const puzzleSlotsEl = document.getElementById("puzzle-slots");
  const puzzleTimerEl = document.getElementById("puzzle-timer");
  const puzzleBannerEl = document.getElementById("puzzle-banner");

  // Logical coordinate system (scales smoothly with CSS aspect ratio)
  const WORLD = {
    width: 1280,
    height: 720,
    gravity: 1650,
    groundY: 575,
  };

  // --- Main Game State ---
  const game = {
    state: "PLAYING", // MENU | PLAYING | PAUSED
    time: 0,
    lastFrame: 0,
    muted: false,
    audioCtx: null,
    masterGain: null,
    activeBellVoices: {},
    selectedBellIndex: 0,
    beamAngle: 0,
    stars: [],
    clouds: [],
    birds: [],
    motes: [],
    mist: [],
    ripples: [],
    bellParticles: [],
  };

  // --- Musical Chord Puzzle State (C Major: C4, E4, G4 within 4 seconds) ---
  const puzzle = {
    name: "C Major",
    target: ["C4", "E4", "G4"],
    windowSeconds: 4.0,
    activated: [],
    timeLeft: 4.0,
    active: false,
    solved: false,
    bannerTimer: 0,
  };

  // --- Input State ---
  const input = {
    left: false,
    right: false,
    jumpHeld: false,
    jumpBuffer: 0,
    interactPressed: false,
  };

  // --- Level Geometry (coastal stone terrace & cliff path) ---
  const platforms = [
    { x: 0, y: WORLD.groundY, w: 1280, h: 145, type: "cliff" },
    { x: 360, y: 495, w: 170, h: 22, type: "stone" },
    { x: 590, y: 430, w: 150, h: 22, type: "stone" },
    { x: 800, y: 495, w: 160, h: 22, type: "stone" },
  ];

  // --- Tuned Lighthouse Bells (5-note foundation for musical chord puzzles) ---
  const bells = [
    { id: "bell-c", key: "1", label: "C4", freq: 261.63, x: 290, y: 528, r: 16, ring: 0, lastRing: 0, color: "#f5c975" },
    { id: "bell-d", key: "2", label: "D4", freq: 293.66, x: 445, y: 448, r: 16, ring: 0, lastRing: 0, color: "#f4a261" },
    { id: "bell-e", key: "3", label: "E4", freq: 329.63, x: 665, y: 383, r: 16, ring: 0, lastRing: 0, color: "#7ce8d8" },
    { id: "bell-g", key: "4", label: "G4", freq: 392.0,  x: 880, y: 448, r: 16, ring: 0, lastRing: 0, color: "#a5c4ff" },
    { id: "bell-b", key: "5", label: "B4", freq: 493.88, x: 1005, y: 528, r: 16, ring: 0, lastRing: 0, color: "#d8a8ff" },
  ];

  // --- Player Character (The Lighthouse Keeper) ---
  const player = {
    x: 240,
    y: WORLD.groundY - 58,
    w: 32,
    h: 58,
    vx: 0,
    vy: 0,
    speed: 320,
    accelGround: 2400,
    decelGround: 2600,
    accelAir: 1500,
    decelAir: 650,
    jumpForce: 660,
    maxFallSpeed: 980,
    onGround: false,
    wasOnGround: false,
    coyoteTimer: 0,
    facing: 1, // 1 right, -1 left
    walkPhase: 0,
    bobOffset: 0,
    scaleX: 1,
    scaleY: 1,
    scarfWave: 0,
    dust: [],
  };

  function initEnvironment() {
    game.stars = Array.from({ length: 85 }, (_, i) => ({
      x: (i * 197.3) % WORLD.width,
      y: (i * 89.7) % (WORLD.height * 0.52),
      size: 0.8 + (i % 3) * 0.7,
      twinkleSpeed: 1.2 + (i % 5) * 0.45,
      phase: i * 0.9,
    }));

    game.mist = Array.from({ length: 6 }, (_, i) => ({
      x: i * 260,
      y: 500 + (i % 3) * 24,
      w: 340 + (i % 2) * 120,
      h: 48,
      speed: 14 + (i % 3) * 6,
      alpha: 0.08 + (i % 2) * 0.05,
    }));

    game.clouds = Array.from({ length: 5 }, (_, i) => ({
      x: i * 310 + 60,
      y: 95 + (i % 3) * 48,
      w: 220 + (i % 2) * 90,
      h: 34 + (i % 3) * 10,
      speed: 6 + (i % 3) * 3,
      alpha: 0.1 + (i % 2) * 0.05,
    }));

    game.birds = Array.from({ length: 4 }, (_, i) => ({
      x: 200 + i * 290,
      y: 165 + (i % 2) * 55,
      speed: 22 + (i % 3) * 8,
      wingPhase: i * 1.4,
      scale: 0.75 + (i % 2) * 0.25,
    }));

    game.motes = Array.from({ length: 24 }, (_, i) => ({
      x: (i * 173) % WORLD.width,
      y: 260 + (i * 97) % 300,
      r: 1.1 + (i % 3) * 0.65,
      speedY: -5 - (i % 4) * 2.5,
      drift: (i % 2 === 0 ? 1 : -1) * (6 + (i % 3) * 3),
      phase: i * 0.8,
    }));
  }

  function resetPlayer() {
    player.x = 240;
    player.y = WORLD.groundY - player.h;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.wasOnGround = true;
    player.coyoteTimer = 0.12;
    player.facing = 1;
    player.scaleX = 1;
    player.scaleY = 1;
    player.dust = [];
  }

  function spawnDust(x, y, count = 5) {
    for (let i = 0; i < count; i++) {
      player.dust.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - 2,
        vx: (Math.random() - 0.5) * 85,
        vy: -18 - Math.random() * 45,
        r: 2.5 + Math.random() * 3,
        life: 0.32 + Math.random() * 0.2,
        maxLife: 0.5,
      });
    }
  }

  // --- Web Audio Bell Chime with clean voice management ---
  function ensureAudio() {
    if (!game.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      game.audioCtx = new AudioContext();
      game.masterGain = game.audioCtx.createGain();
      game.masterGain.gain.setValueAtTime(0.65, game.audioCtx.currentTime);
      game.masterGain.connect(game.audioCtx.destination);
    }
    if (game.audioCtx.state === "suspended") {
      game.audioCtx.resume();
    }
    return game.audioCtx;
  }

  function updateBellBadge() {
    const b = bells[game.selectedBellIndex];
    if (bellBadge && b) {
      bellBadge.textContent = `Bell: ${b.label} (${b.freq.toFixed(2)} Hz)`;
    }
  }

  function playBellTone(bell) {
    if (game.muted) return;
    const ctxAudio = ensureAudio();
    if (!ctxAudio) return;

    const now = ctxAudio.currentTime;

    // Fade out any previous voice for this same bell to prevent harsh overlap
    const prev = game.activeBellVoices[bell.id];
    if (prev) {
      try {
        prev.gain.gain.cancelScheduledValues(now);
        prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), now);
        prev.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        prev.osc.stop(now + 0.07);
        prev.overtone.stop(now + 0.07);
      } catch (_) {
        // Voice already stopped
      }
    }

    const osc = ctxAudio.createOscillator();
    const overtone = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    const overtoneGain = ctxAudio.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(bell.freq, now);

    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(bell.freq * 2.0, now);
    overtoneGain.gain.setValueAtTime(0.16, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.28, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.85);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(game.masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.9);
    overtone.stop(now + 1.9);

    game.activeBellVoices[bell.id] = { osc, overtone, gain };
  }

  function updatePuzzleHUD() {
    if (puzzleSlotsEl) {
      const slots = puzzle.target.map((n) => (puzzle.activated.includes(n) ? n : "_"));
      puzzleSlotsEl.textContent = `[ ${slots.join(" · ")} ]`;
    }
    if (puzzleTimerEl) {
      puzzleTimerEl.textContent = puzzle.solved
        ? "DONE"
        : `${puzzle.timeLeft.toFixed(1)}s`;
    }
  }

  function showPuzzleBanner(text, type, duration = 2.6) {
    if (!puzzleBannerEl) return;
    puzzleBannerEl.textContent = text;
    puzzleBannerEl.className = `puzzle-banner show ${type}`;
    puzzle.bannerTimer = duration;
  }

  function resetPuzzleAttempt(keepSolved = false) {
    if (keepSolved && puzzle.solved) return;
    puzzle.activated = [];
    puzzle.timeLeft = puzzle.windowSeconds;
    puzzle.active = false;
    puzzle.solved = false;
    updatePuzzleHUD();
  }

  function playErrorTone() {
    if (game.muted) return;
    const ctxAudio = ensureAudio();
    if (!ctxAudio) return;
    const now = ctxAudio.currentTime;
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(128, now + 0.25);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.32);
    osc.connect(gain);
    gain.connect(game.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  function playChordSuccess() {
    if (game.muted) return;
    const ctxAudio = ensureAudio();
    if (!ctxAudio) return;
    const now = ctxAudio.currentTime;
    [261.63, 329.63, 392.0, 523.25].forEach((freq, i) => {
      const osc = ctxAudio.createOscillator();
      const gain = ctxAudio.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.001, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.06 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.1);
      osc.connect(gain);
      gain.connect(game.masterGain);
      osc.start(now + i * 0.06);
      osc.stop(now + 2.2);
    });
  }

  function registerBellForPuzzle(bell) {
    if (puzzle.solved) return;

    // Start the 4-second chord window on the first bell rung
    if (!puzzle.active) {
      puzzle.active = true;
      puzzle.timeLeft = puzzle.windowSeconds;
    }

    if (!puzzle.target.includes(bell.label)) {
      showPuzzleBanner(`Wrong note (${bell.label}) — try C4, E4, G4!`, "error", 2.2);
      playErrorTone();
      resetPuzzleAttempt();
      return;
    }

    if (!puzzle.activated.includes(bell.label)) {
      puzzle.activated.push(bell.label);
    }

    updatePuzzleHUD();

    if (puzzle.activated.length === puzzle.target.length) {
      puzzle.solved = true;
      puzzle.active = false;
      showPuzzleBanner("C Major Chord Complete! The lighthouse resonates!", "success", 3.5);
      playChordSuccess();
      for (const b of bells) {
        if (puzzle.target.includes(b.label)) {
          b.ring = 1;
          game.ripples.push({
            x: b.x,
            y: b.y,
            r: b.r,
            maxR: 185,
            alpha: 1,
            color: "#5fd1c9",
          });
        }
      }
      updatePuzzleHUD();
    }
  }

  function ringBell(bell, index) {
    const nowMs = performance.now();
    if (nowMs - bell.lastRing < 180) return; // Anti-spam cooldown
    bell.lastRing = nowMs;

    if (typeof index === "number") {
      game.selectedBellIndex = index;
      updateBellBadge();
    }

    bell.ring = 1;
    playBellTone(bell);
    registerBellForPuzzle(bell);
    game.ripples.push({
      x: bell.x,
      y: bell.y,
      r: bell.r,
      maxR: 135,
      alpha: 0.9,
      color: bell.color,
    });
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.25;
      game.bellParticles.push({
        x: bell.x,
        y: bell.y,
        vx: Math.cos(angle) * (50 + Math.random() * 55),
        vy: Math.sin(angle) * (50 + Math.random() * 55) - 20,
        life: 0.75 + Math.random() * 0.35,
        maxLife: 1.0,
        color: bell.color,
      });
    }
  }

  // --- Input Listeners ---
  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
      e.preventDefault();
    }
    if (code === "ArrowLeft" || code === "KeyA") input.left = true;
    if (code === "ArrowRight" || code === "KeyD") input.right = true;
    if (code === "ArrowUp" || code === "KeyW" || code === "Space") {
      if (!e.repeat) input.jumpBuffer = 0.12;
      input.jumpHeld = true;
    }
    if (code === "KeyE") input.interactPressed = true;
    // Number keys 1-5 select & activate individual bells
    if (["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"].includes(code)) {
      const idx = parseInt(code.slice(5), 10) - 1;
      if (bells[idx]) ringBell(bells[idx], idx);
    }
  });

  window.addEventListener("keyup", (e) => {
    const code = e.code;
    if (code === "ArrowLeft" || code === "KeyA") input.left = false;
    if (code === "ArrowRight" || code === "KeyD") input.right = false;
    if (code === "ArrowUp" || code === "KeyW" || code === "Space") {
      input.jumpHeld = false;
      // Variable jump height: soften upward velocity on early release
      if (player.vy < -240) player.vy *= 0.55;
    }
  });

  muteBtn.addEventListener("click", () => {
    game.muted = !game.muted;
    muteBtn.textContent = game.muted ? "Sound: Off" : "Sound: On";
  });

  resetBtn.addEventListener("click", () => {
    resetPlayer();
  });

  // --- Update Loop ---
  function update(dt) {
    game.time += dt;
    game.beamAngle = Math.sin(game.time * 0.42) * 0.28;

    // Update drifting mist
    for (const m of game.mist) {
      m.x += m.speed * dt;
      if (m.x - m.w > WORLD.width) m.x = -m.w;
    }

    // Update atmospheric clouds, distant seabirds, and glowing coastal motes
    for (const c of game.clouds) {
      c.x += c.speed * dt;
      if (c.x - c.w > WORLD.width) c.x = -c.w;
    }
    for (const b of game.birds) {
      b.x += b.speed * dt;
      b.wingPhase += dt * 4.5;
      if (b.x > WORLD.width + 40) b.x = -40;
    }
    for (const mo of game.motes) {
      mo.y += mo.speedY * dt;
      mo.x += Math.sin(game.time * 0.9 + mo.phase) * mo.drift * dt;
      if (mo.y < 180) {
        mo.y = WORLD.groundY - 10;
        mo.x = Math.random() * WORLD.width;
      }
    }

    // Player horizontal movement with smooth acceleration & friction
    let moveDir = 0;
    if (input.left) moveDir -= 1;
    if (input.right) moveDir += 1;

    const targetVx = moveDir * player.speed;
    const accel = player.onGround
      ? moveDir !== 0 ? player.accelGround : player.decelGround
      : moveDir !== 0 ? player.accelAir : player.decelAir;

    if (player.vx < targetVx) {
      player.vx = Math.min(targetVx, player.vx + accel * dt);
    } else if (player.vx > targetVx) {
      player.vx = Math.max(targetVx, player.vx - accel * dt);
    }

    if (moveDir !== 0) {
      player.facing = moveDir;
      if (player.onGround) {
        player.walkPhase += dt * (8 + Math.abs(player.vx) / 70);
      }
    } else {
      player.walkPhase *= 0.82;
    }
    player.bobOffset = Math.sin(game.time * 2.8) * 1.6;
    player.scarfWave += dt * (4 + Math.abs(player.vx) * 0.025);

    // Coyote time & jump buffer
    if (player.onGround) {
      player.coyoteTimer = 0.12;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }
    if (input.jumpBuffer > 0) {
      input.jumpBuffer = Math.max(0, input.jumpBuffer - dt);
    }

    if (input.jumpBuffer > 0 && player.coyoteTimer > 0) {
      player.vy = -player.jumpForce;
      player.onGround = false;
      player.coyoteTimer = 0;
      input.jumpBuffer = 0;
      player.scaleX = 0.82;
      player.scaleY = 1.18;
      spawnDust(player.x + player.w / 2, player.y + player.h, 5);
    }

    // Interact with nearest bell or currently selected bell
    if (input.interactPressed) {
      const px = player.x + player.w / 2;
      const py = player.y + player.h / 2;
      let closestIdx = -1;
      let bestDist = 115;
      bells.forEach((bell, idx) => {
        const d = Math.hypot(bell.x - px, bell.y - py);
        if (d < bestDist) {
          bestDist = d;
          closestIdx = idx;
        }
      });
      if (closestIdx >= 0) {
        ringBell(bells[closestIdx], closestIdx);
      } else {
        ringBell(bells[game.selectedBellIndex], game.selectedBellIndex);
      }
    }
    input.interactPressed = false;

    // Gravity & position integration (with gentle apex feel & capped fall speed)
    const prevBottom = player.y + player.h;
    const gravityScale = !player.onGround && Math.abs(player.vy) < 110 ? 0.85 : 1.0;
    player.vy = Math.min(player.maxFallSpeed, player.vy + WORLD.gravity * gravityScale * dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep within screen boundaries
    if (player.x < 12) {
      player.x = 12;
      player.vx = 0;
    }
    if (player.x + player.w > WORLD.width - 12) {
      player.x = WORLD.width - 12 - player.w;
      player.vx = 0;
    }

    // Platform collisions (top-surface landing)
    player.wasOnGround = player.onGround;
    player.onGround = false;
    for (const p of platforms) {
      const overlapX = player.x + player.w > p.x + 4 && player.x < p.x + p.w - 4;
      const landing =
        player.vy >= 0 &&
        prevBottom <= p.y + 12 &&
        player.y + player.h >= p.y;
      if (overlapX && landing) {
        const impact = player.vy;
        player.y = p.y - player.h;
        player.vy = 0;
        player.onGround = true;
        if (!player.wasOnGround && impact > 220) {
          player.scaleX = 1.18;
          player.scaleY = 0.84;
          spawnDust(player.x + player.w / 2, p.y, 6);
        }
      }
    }

    // Relax squash-and-stretch back to neutral
    player.scaleX += (1 - player.scaleX) * Math.min(1, dt * 14);
    player.scaleY += (1 - player.scaleY) * Math.min(1, dt * 14);

    // Update footstep/landing dust
    for (let i = player.dust.length - 1; i >= 0; i--) {
      const d = player.dust[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 90 * dt;
      d.life -= dt;
      if (d.life <= 0) player.dust.splice(i, 1);
    }

    // Bells decay
    for (const bell of bells) {
      if (bell.ring > 0) bell.ring = Math.max(0, bell.ring - dt * 1.4);
    }

    // Musical chord puzzle 4-second countdown & banner fade
    if (puzzle.active && !puzzle.solved) {
      puzzle.timeLeft -= dt;
      if (puzzle.timeLeft <= 0) {
        showPuzzleBanner("Time expired! Try the C Major chord again.", "error", 2.2);
        playErrorTone();
        resetPuzzleAttempt();
      } else {
        updatePuzzleHUD();
      }
    }
    if (puzzle.bannerTimer > 0) {
      puzzle.bannerTimer -= dt;
      if (puzzle.bannerTimer <= 0 && puzzleBannerEl) {
        puzzleBannerEl.classList.remove("show");
      }
    }

    // Acoustic ripples
    for (let i = game.ripples.length - 1; i >= 0; i--) {
      const r = game.ripples[i];
      r.r += 165 * dt;
      r.alpha = Math.max(0, 1 - r.r / r.maxR);
      if (r.r >= r.maxR) game.ripples.splice(i, 1);
    }

    // Bell spark particles
    for (let i = game.bellParticles.length - 1; i >= 0; i--) {
      const pt = game.bellParticles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 80 * dt;
      pt.life -= dt;
      if (pt.life <= 0) game.bellParticles.splice(i, 1);
    }

    stateBadge.textContent = game.state;
  }

  // --- Rendering ---
  function drawSkyAndMoon() {
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height * 0.72);
    sky.addColorStop(0, "#050b16");
    sky.addColorStop(0.45, "#0d2038");
    sky.addColorStop(0.78, "#1b3a59");
    sky.addColorStop(1, "#35516d");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Subtle twilight horizon glow
    const horizonGlow = ctx.createRadialGradient(1040, 440, 30, 1040, 440, 420);
    horizonGlow.addColorStop(0, "rgba(245, 198, 120, 0.24)");
    horizonGlow.addColorStop(0.5, "rgba(95, 209, 201, 0.08)");
    horizonGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Twinkling stars
    for (const s of game.stars) {
      const twinkle = 0.45 + 0.55 * Math.sin(game.time * s.twinkleSpeed + s.phase);
      ctx.fillStyle = `rgba(235, 244, 255, ${twinkle.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moon with soft halo
    const moonX = 210;
    const moonY = 128;
    const halo = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 110);
    halo.addColorStop(0, "rgba(245, 236, 205, 0.35)");
    halo.addColorStop(1, "rgba(245, 236, 205, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 110, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f4ebd0";
    ctx.beginPath();
    ctx.arc(moonX, moonY, 28, 0, Math.PI * 2);
    ctx.fill();

    // Soft drifting clouds
    for (const c of game.clouds) {
      ctx.save();
      ctx.fillStyle = `rgba(180, 206, 232, ${c.alpha})`;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.5, c.h * 0.55, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - c.w * 0.24, c.y + 6, c.w * 0.3, c.h * 0.42, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + c.w * 0.26, c.y + 8, c.w * 0.28, c.h * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Distant silhouetted seabirds
    ctx.strokeStyle = "rgba(18, 32, 48, 0.72)";
    ctx.lineWidth = 1.6;
    for (const b of game.birds) {
      const flap = Math.sin(b.wingPhase) * 4 * b.scale;
      const span = 8 * b.scale;
      ctx.beginPath();
      ctx.moveTo(b.x - span, b.y + flap);
      ctx.quadraticCurveTo(b.x - span * 0.45, b.y - 3 * b.scale, b.x, b.y);
      ctx.quadraticCurveTo(b.x + span * 0.45, b.y - 3 * b.scale, b.x + span, b.y + flap);
      ctx.stroke();
    }
  }

  function drawDistantMountains() {
    // Far hazy mountain range
    ctx.fillStyle = "#162d44";
    ctx.beginPath();
    ctx.moveTo(0, 462);
    ctx.lineTo(110, 412);
    ctx.lineTo(240, 438);
    ctx.lineTo(390, 382);
    ctx.lineTo(540, 430);
    ctx.lineTo(710, 395);
    ctx.lineTo(860, 440);
    ctx.lineTo(990, 405);
    ctx.lineTo(1150, 435);
    ctx.lineTo(1280, 408);
    ctx.lineTo(1280, 468);
    ctx.lineTo(0, 468);
    ctx.closePath();
    ctx.fill();

    // Closer coastal ridge with subtle mist separation
    ctx.fillStyle = "#102134";
    ctx.beginPath();
    ctx.moveTo(0, 468);
    ctx.lineTo(160, 432);
    ctx.lineTo(310, 452);
    ctx.lineTo(485, 422);
    ctx.lineTo(660, 454);
    ctx.lineTo(830, 430);
    ctx.lineTo(1000, 458);
    ctx.lineTo(1180, 436);
    ctx.lineTo(1280, 456);
    ctx.lineTo(1280, 474);
    ctx.lineTo(0, 474);
    ctx.closePath();
    ctx.fill();
  }

  function drawOcean() {
    const seaTop = 455;
    const seaGrad = ctx.createLinearGradient(0, seaTop, 0, WORLD.groundY);
    seaGrad.addColorStop(0, "#10283d");
    seaGrad.addColorStop(0.5, "#0b1e30");
    seaGrad.addColorStop(1, "#071320");
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, seaTop, WORLD.width, WORLD.groundY - seaTop + 20);

    // Moonlight reflection shimmer on water
    for (let i = 0; i < 10; i++) {
      const y = seaTop + 10 + i * 11;
      const sway = Math.sin(game.time * 1.4 + i) * 18;
      const width = 95 - i * 4;
      ctx.fillStyle = `rgba(244, 235, 208, ${(0.22 - i * 0.016).toFixed(3)})`;
      ctx.fillRect(210 - width / 2 + sway, y, width, 2);
    }

    // Gentle wave crests
    ctx.strokeStyle = "rgba(124, 208, 224, 0.22)";
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      const baseY = seaTop + 18 + row * 28;
      ctx.beginPath();
      for (let x = 0; x <= WORLD.width; x += 24) {
        const y = baseY + Math.sin(x * 0.018 + game.time * (1.1 + row * 0.25) + row) * 4;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Shoreline sea-foam shimmer
    ctx.strokeStyle = "rgba(210, 238, 248, 0.28)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= WORLD.width; x += 20) {
      const y = WORLD.groundY - 4 + Math.sin(x * 0.032 + game.time * 2.2) * 2.5;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function drawLighthouse() {
    const baseX = 1040;
    const baseY = WORLD.groundY;

    // Distant rocky headland behind the tower
    ctx.fillStyle = "#0e1a28";
    ctx.beginPath();
    ctx.moveTo(910, baseY);
    ctx.quadraticCurveTo(960, 495, 1040, 488);
    ctx.quadraticCurveTo(1160, 485, 1280, 520);
    ctx.lineTo(1280, baseY);
    ctx.closePath();
    ctx.fill();

    // Sweeping Fresnel light beam (behind/around lantern)
    const lanternX = baseX;
    const lanternY = 230;
    ctx.save();
    ctx.translate(lanternX, lanternY);
    ctx.rotate(game.beamAngle);

    // Leftward sweeping beam across the stage
    const beamGrad = ctx.createLinearGradient(0, 0, -980, 0);
    beamGrad.addColorStop(0, "rgba(255, 224, 150, 0.42)");
    beamGrad.addColorStop(0.35, "rgba(255, 214, 122, 0.15)");
    beamGrad.addColorStop(1, "rgba(255, 214, 122, 0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(-980, -175);
    ctx.lineTo(-980, 140);
    ctx.lineTo(0, 14);
    ctx.closePath();
    ctx.fill();

    // Faint rightward back-beam
    const backBeam = ctx.createLinearGradient(0, 0, 260, 0);
    backBeam.addColorStop(0, "rgba(255, 224, 150, 0.22)");
    backBeam.addColorStop(1, "rgba(255, 224, 150, 0)");
    ctx.fillStyle = backBeam;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(260, -52);
    ctx.lineTo(260, 52);
    ctx.lineTo(0, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Stone tower silhouette with subtle stripes
    const towerGrad = ctx.createLinearGradient(baseX - 48, 0, baseX + 48, 0);
    towerGrad.addColorStop(0, "#1c2a3a");
    towerGrad.addColorStop(0.55, "#34485c");
    towerGrad.addColorStop(1, "#16212e");
    ctx.fillStyle = towerGrad;
    ctx.beginPath();
    ctx.moveTo(baseX - 48, baseY);
    ctx.lineTo(baseX - 28, 255);
    ctx.lineTo(baseX + 28, 255);
    ctx.lineTo(baseX + 48, baseY);
    ctx.closePath();
    ctx.fill();

    // Painted lighthouse bands
    ctx.fillStyle = "rgba(186, 86, 68, 0.55)";
    ctx.beginPath();
    ctx.moveTo(baseX - 37, 405);
    ctx.lineTo(baseX - 32, 340);
    ctx.lineTo(baseX + 32, 340);
    ctx.lineTo(baseX + 37, 405);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(baseX - 44, 515);
    ctx.lineTo(baseX - 40, 460);
    ctx.lineTo(baseX + 40, 460);
    ctx.lineTo(baseX + 44, 515);
    ctx.closePath();
    ctx.fill();

    // Warm tower windows & arched base doorway
    ctx.fillStyle = "#f5c975";
    ctx.fillRect(baseX - 4, 305, 8, 16);
    ctx.fillRect(baseX - 4, 422, 8, 16);
    ctx.fillStyle = "#182430";
    ctx.beginPath();
    ctx.arc(baseX, WORLD.groundY - 26, 11, Math.PI, 0);
    ctx.lineTo(baseX + 11, WORLD.groundY);
    ctx.lineTo(baseX - 11, WORLD.groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(245, 201, 117, 0.55)";
    ctx.fillRect(baseX - 2, WORLD.groundY - 20, 4, 8);

    // Subtle stone masonry lines
    ctx.strokeStyle = "rgba(10, 18, 28, 0.28)";
    ctx.lineWidth = 1;
    for (let y = 278; y < baseY - 30; y += 28) {
      const halfW = 28 + ((y - 255) / (baseY - 255)) * 20;
      ctx.beginPath();
      ctx.moveTo(baseX - halfW + 2, y);
      ctx.lineTo(baseX + halfW - 2, y);
      ctx.stroke();
    }

    // Gallery railing with balusters & lantern room
    ctx.fillStyle = "#182430";
    ctx.fillRect(baseX - 40, 248, 80, 8);
    ctx.strokeStyle = "#2b3d4f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(baseX - 38, 238);
    ctx.lineTo(baseX + 38, 238);
    for (let rx = -34; rx <= 34; rx += 11) {
      ctx.moveTo(baseX + rx, 238);
      ctx.lineTo(baseX + rx, 248);
    }
    ctx.stroke();

    ctx.fillStyle = "#ffe6a6";
    ctx.fillRect(baseX - 20, 212, 40, 36);
    // Glass pane mullions
    ctx.strokeStyle = "rgba(24, 36, 48, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(baseX - 20, 212, 40, 36);
    ctx.beginPath();
    ctx.moveTo(baseX - 7, 212);
    ctx.lineTo(baseX - 7, 248);
    ctx.moveTo(baseX + 7, 212);
    ctx.lineTo(baseX + 7, 248);
    ctx.stroke();

    // Fresnel lens core glow
    const lensGlow = ctx.createRadialGradient(lanternX, lanternY, 4, lanternX, lanternY, 68);
    lensGlow.addColorStop(0, "rgba(255, 248, 214, 0.95)");
    lensGlow.addColorStop(0.35, "rgba(245, 201, 117, 0.48)");
    lensGlow.addColorStop(1, "rgba(245, 201, 117, 0)");
    ctx.fillStyle = lensGlow;
    ctx.beginPath();
    ctx.arc(lanternX, lanternY, 68, 0, Math.PI * 2);
    ctx.fill();

    // Dome roof & lightning finial
    ctx.fillStyle = "#121c28";
    ctx.beginPath();
    ctx.arc(baseX, 212, 24, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(baseX - 2, 174, 4, 16);
  }

  function drawMist() {
    for (const m of game.mist) {
      const grad = ctx.createRadialGradient(m.x, m.y, 10, m.x, m.y, m.w * 0.5);
      grad.addColorStop(0, `rgba(190, 220, 238, ${m.alpha})`);
      grad.addColorStop(1, "rgba(190, 220, 238, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(m.x - m.w * 0.5, m.y - m.h, m.w, m.h * 2);
    }
  }

  function drawMotes() {
    for (const mo of game.motes) {
      const pulse = 0.25 + 0.45 * Math.sin(game.time * 2.2 + mo.phase);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = "#f7df9d";
      ctx.beginPath();
      ctx.arc(mo.x, mo.y, mo.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlatforms() {
    for (const p of platforms) {
      if (p.type === "cliff") {
        const grad = ctx.createLinearGradient(0, p.y, 0, WORLD.height);
        grad.addColorStop(0, "#243547");
        grad.addColorStop(0.18, "#162230");
        grad.addColorStop(1, "#090f17");
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Coastal stone blocks across the cliff terrace
        ctx.strokeStyle = "rgba(8, 14, 22, 0.42)";
        ctx.lineWidth = 1.5;
        for (let bx = 0; bx < p.w; bx += 64) {
          ctx.beginPath();
          ctx.moveTo(bx, p.y + 6);
          ctx.lineTo(bx, p.y + 34);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(0, p.y + 34);
        ctx.lineTo(p.w, p.y + 34);
        ctx.stroke();

        // Stone rim highlight
        ctx.fillStyle = "#4b627a";
        ctx.fillRect(p.x, p.y, p.w, 6);
        ctx.fillStyle = "rgba(245, 201, 117, 0.2)";
        ctx.fillRect(p.x, p.y, p.w, 2);
      } else {
        // Carved coastal stone ledge with moss tufts & brass trim
        const ledgeGrad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        ledgeGrad.addColorStop(0, "#2a3e52");
        ledgeGrad.addColorStop(1, "#182635");
        ctx.fillStyle = ledgeGrad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        ctx.fillStyle = "#4d6780";
        ctx.fillRect(p.x, p.y, p.w, 4);
        ctx.fillStyle = "rgba(79, 138, 118, 0.48)";
        ctx.fillRect(p.x + 12, p.y + 2, 26, 3);
        ctx.fillRect(p.x + p.w - 42, p.y + 2, 22, 3);

        ctx.strokeStyle = "rgba(245, 201, 117, 0.3)";
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
      }
    }
  }

  function drawBells() {
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;

    bells.forEach((bell, idx) => {
      const dist = Math.hypot(bell.x - px, bell.y - py);
      const isNear = dist < 115;
      const isSelected = idx === game.selectedBellIndex;
      const isActivated = puzzle.activated.includes(bell.label);
      const sway = Math.sin(game.time * 26) * bell.ring * 0.28;

      // Ornate iron & brass belfry post
      ctx.strokeStyle = isSelected ? "rgba(245, 201, 117, 0.75)" : "rgba(180, 198, 214, 0.45)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bell.x, bell.y - 18);
      ctx.lineTo(bell.x, bell.y + 47);
      ctx.stroke();

      // Crossbar cap
      ctx.fillStyle = isSelected ? "#f5c975" : "#4b627a";
      ctx.fillRect(bell.x - 10, bell.y - 19, 20, 4);

      ctx.save();
      ctx.translate(bell.x, bell.y - 12);
      ctx.rotate(sway);

      // Glow when ringing, selected, near, or correctly activated for the chord
      if (bell.ring > 0.02 || isNear || isSelected || isActivated) {
        const g = ctx.createRadialGradient(0, 12, 4, 0, 12, isActivated ? 58 : 48);
        g.addColorStop(0, isActivated ? "#5fd1c9" : bell.color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = Math.max(
          bell.ring * 0.7,
          isActivated ? 0.55 : isNear ? 0.28 : isSelected ? 0.2 : 0
        );
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 12, isActivated ? 58 : 48, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Bell silhouette
      ctx.fillStyle = bell.color;
      ctx.beginPath();
      ctx.moveTo(-11, 22);
      ctx.quadraticCurveTo(-10, 0, 0, 0);
      ctx.quadraticCurveTo(10, 0, 11, 22);
      ctx.lineTo(14, 26);
      ctx.lineTo(-14, 26);
      ctx.closePath();
      ctx.fill();

      // Metallic rim highlight
      ctx.strokeStyle = isSelected ? "#ffffff" : "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = isSelected ? 1.8 : 1;
      ctx.stroke();

      // Clapper
      ctx.fillStyle = "#182230";
      ctx.beginPath();
      ctx.arc(0, 27, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Musical note + key label
      ctx.font = "600 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = isSelected || isNear ? "#ffffff" : "rgba(220, 232, 245, 0.75)";
      ctx.fillText(`[${bell.key}] ${bell.label}`, bell.x, bell.y - 28);
    });
  }

  function drawRipplesAndParticles() {
    for (const r of game.ripples) {
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = r.alpha * 0.75;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const pt of game.bellParticles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer() {
    const cx = player.x + player.w / 2;
    const baseY = player.y + player.h;
    const bob = player.onGround ? player.bobOffset : 0;
    const moving = Math.abs(player.vx) > 8;
    const stride = player.onGround
      ? Math.sin(player.walkPhase) * (moving ? 7 : 0)
      : player.vy < 0 ? 5 : -4;
    const flicker = 0.92 + Math.sin(game.time * 18) * 0.08;

    // Footstep & landing dust puffs
    for (const d of player.dust) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, (d.life / d.maxLife) * 0.45);
      ctx.fillStyle = "#c9dce8";
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ground shadow
    const shadowScale = player.onGround ? 1 : 0.72;
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 1, 16 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Anchor squash-and-stretch at the player's feet
    ctx.save();
    ctx.translate(cx, baseY + bob);
    ctx.scale(player.facing * player.scaleX, player.scaleY);
    ctx.translate(0, -player.h);

    // Flowing coastal scarf trailing behind
    const scarfLift = Math.sin(player.scarfWave) * 3.5;
    const scarfStretch = Math.min(18, Math.abs(player.vx) * 0.045);
    ctx.strokeStyle = "#d9a650";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-6, 19);
    ctx.quadraticCurveTo(
      -15 - scarfStretch * 0.5,
      20 + scarfLift * 0.5,
      -20 - scarfStretch,
      24 + scarfLift - player.vy * 0.012
    );
    ctx.stroke();

    // Legs with boots
    ctx.strokeStyle = "#16202d";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-5, 42);
    ctx.lineTo(-5 + stride, 55);
    ctx.moveTo(5, 42);
    ctx.lineTo(5 - stride, 55);
    ctx.stroke();

    // Keeper's layered fantasy cloak
    const cloakGrad = ctx.createLinearGradient(-16, 18, 16, 46);
    cloakGrad.addColorStop(0, "#315b73");
    cloakGrad.addColorStop(1, "#1e3a4d");
    ctx.fillStyle = cloakGrad;
    ctx.beginPath();
    ctx.moveTo(-12, 18);
    ctx.lineTo(12, 18);
    ctx.lineTo(17, 45);
    ctx.lineTo(-17 - (moving ? 2 : 0), 45);
    ctx.closePath();
    ctx.fill();

    // Subtle brass hem trim & clasp sigil
    ctx.strokeStyle = "rgba(245, 201, 117, 0.72)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-16, 44);
    ctx.lineTo(16, 44);
    ctx.stroke();

    ctx.fillStyle = "#f5c975";
    ctx.fillRect(-10, 16, 20, 4);
    ctx.beginPath();
    ctx.arc(3, 21, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = "#e8d5c0";
    ctx.beginPath();
    ctx.arc(0, 10, 9, 0, Math.PI * 2);
    ctx.fill();

    // Fantasy rain hood / keeper cap
    ctx.fillStyle = "#1b3344";
    ctx.beginPath();
    ctx.arc(-1, 8, 9.8, Math.PI * 0.85, Math.PI * 2.08);
    ctx.lineTo(-11, 14);
    ctx.closePath();
    ctx.fill();

    // Eye
    ctx.fillStyle = "#121a24";
    ctx.beginPath();
    ctx.arc(4, 9.5, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Handheld brass lantern (raises slightly while jumping)
    const lanternX = 18;
    const lanternY = player.onGround ? 30 : 25;
    const glow = ctx.createRadialGradient(lanternX, lanternY, 2, lanternX, lanternY, 58 * flicker);
    glow.addColorStop(0, "rgba(255, 224, 140, 0.58)");
    glow.addColorStop(1, "rgba(255, 224, 140, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lanternX, lanternY, 58 * flicker, 0, Math.PI * 2);
    ctx.fill();

    // Arm holding lantern
    ctx.strokeStyle = "#2b4e63";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(6, 22);
    ctx.lineTo(16, lanternY - 4);
    ctx.stroke();

    ctx.fillStyle = "#ffe59e";
    ctx.fillRect(lanternX - 4, lanternY - 5, 8, 10);
    ctx.strokeStyle = "#8c6525";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(lanternX - 4, lanternY - 5, 8, 10);

    ctx.restore();
  }

  function render() {
    drawSkyAndMoon();
    drawDistantMountains();
    drawOcean();
    drawLighthouse();
    drawMist();
    drawMotes();
    drawPlatforms();
    drawBells();
    drawRipplesAndParticles();
    drawPlayer();
  }

  // --- Main Game Loop ---
  function loop(timestamp) {
    if (!game.lastFrame) game.lastFrame = timestamp;
    const dt = Math.min(0.05, (timestamp - game.lastFrame) / 1000);
    game.lastFrame = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // --- Bootstrap ---
  initEnvironment();
  resetPlayer();
  updateBellBadge();
  updatePuzzleHUD();
  requestAnimationFrame(loop);
})();
