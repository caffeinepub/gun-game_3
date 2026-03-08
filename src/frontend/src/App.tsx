import React, { useRef, useEffect, useState, useCallback } from "react";
import { useActor } from "./hooks/useActor";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Player {
  x: number;
  y: number;
  size: number;
  speed: number;
  angle: number; // facing direction (radians)
}

interface Bullet {
  x: number;
  y: number;
  dx: number;
  dy: number;
  size: number;
  life: number;
}

interface Enemy {
  x: number;
  y: number;
  size: number;
  speed: number;
  hp: number;
  maxHp: number;
}

interface Particle {
  x: number;
  y: number;
  dx: number;
  dy: number;
  alpha: number;
  color: string;
  size: number;
}

type KeyMap = { [key: string]: boolean | undefined };

interface GameState {
  player: Player;
  bullets: Bullet[];
  enemies: Enemy[];
  particles: Particle[];
  keys: KeyMap;
  mouseX: number;
  mouseY: number;
  kills: number;
  gunLevel: number;
  isOver: boolean;
  frameCount: number;
}

function isKeyDown(keys: KeyMap, key: string): boolean {
  return keys[key] === true;
}

interface ScoreEntry {
  playerName: string;
  score: bigint;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const CANVAS_W = 800;
const CANVAS_H = 600;
const PLAYER_SIZE = 18;
const PLAYER_SPEED = 4;
const BULLET_SPEED_BASE = 7;
const ENEMY_BASE_SPEED = 1;
const ENEMY_SPEED_SCALE = 0.25;
const ENEMY_SIZE = 15;
const KILLS_PER_LEVEL = 5;
const SPAWN_CHANCE = 0.022;
const MAX_BULLETS = 80;
const MAX_ENEMIES = 60;

// ─── Canvas drawing helpers ───────────────────────────────────────────────────

function drawGrid(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.03)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= CANVAS_W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_H);
    ctx.stroke();
  }
  for (let y = 0; y <= CANVAS_H; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_W, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, p: Player) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  // Body glow
  const bodyGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, p.size * 1.8);
  bodyGlow.addColorStop(0, "rgba(30,144,255,0.35)");
  bodyGlow.addColorStop(1, "rgba(30,144,255,0)");
  ctx.fillStyle = bodyGlow;
  ctx.fillRect(-p.size * 1.8, -p.size * 1.8, p.size * 3.6, p.size * 3.6);

  // Main body
  ctx.fillStyle = "#1e8fff";
  ctx.strokeStyle = "#5ab8ff";
  ctx.lineWidth = 2;
  ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
  ctx.strokeRect(-p.size / 2, -p.size / 2, p.size, p.size);

  // Gun barrel
  ctx.fillStyle = "#8ecfff";
  ctx.fillRect(4, -3, p.size * 0.85, 6);

  // Eye
  ctx.fillStyle = "#ffec55";
  ctx.beginPath();
  ctx.arc(3, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBullet(ctx: CanvasRenderingContext2D, b: Bullet) {
  ctx.save();
  // Glow
  const glow = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 10);
  glow.addColorStop(0, "rgba(255,236,85,0.8)");
  glow.addColorStop(1, "rgba(255,180,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(b.x, b.y, 10, 0, Math.PI * 2);
  ctx.fill();

  // Core
  ctx.fillStyle = "#ffec55";
  ctx.shadowColor = "#ffec55";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  px: number,
  py: number,
) {
  const angle = Math.atan2(py - e.y, px - e.x);
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(angle);

  // Body glow
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, e.size * 2);
  glow.addColorStop(0, "rgba(220,40,40,0.4)");
  glow.addColorStop(1, "rgba(220,40,40,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(-e.size * 2, -e.size * 2, e.size * 4, e.size * 4);

  // Main body
  ctx.fillStyle = "#dc2828";
  ctx.strokeStyle = "#ff5555";
  ctx.lineWidth = 1.5;
  ctx.fillRect(-e.size / 2, -e.size / 2, e.size, e.size);
  ctx.strokeRect(-e.size / 2, -e.size / 2, e.size, e.size);

  // Spike
  ctx.fillStyle = "#ff5555";
  ctx.beginPath();
  ctx.moveTo(e.size / 2, 0);
  ctx.lineTo(e.size, -4);
  ctx.lineTo(e.size, 4);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // HP bar (always upright)
  if (e.hp < e.maxHp) {
    const bw = e.size * 2;
    const bx = e.x - bw / 2;
    const by = e.y - e.size - 7;
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(bx, by, bw, 3);
    ctx.fillStyle = "#ff4040";
    ctx.fillRect(bx, by, bw * (e.hp / e.maxHp), 3);
  }
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle) {
  ctx.save();
  ctx.globalAlpha = p.alpha;
  ctx.fillStyle = p.color;
  ctx.shadowColor = p.color;
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHUDCanvas(ctx: CanvasRenderingContext2D) {
  // Bottom info bar
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, CANVAS_H - 32, CANVAS_W, 32);

  ctx.font = "bold 13px 'JetBrains Mono', monospace";
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.textAlign = "center";
  ctx.fillText("WASD to move  ·  CLICK to shoot", CANVAS_W / 2, CANVAS_H - 11);
  ctx.restore();
}

// ─── Spawn helpers ────────────────────────────────────────────────────────────

function spawnEnemy(gunLevel: number): Enemy {
  const side = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;
  if (side === 0) {
    x = Math.random() * CANVAS_W;
    y = -25;
  } else if (side === 1) {
    x = CANVAS_W + 25;
    y = Math.random() * CANVAS_H;
  } else if (side === 2) {
    x = Math.random() * CANVAS_W;
    y = CANVAS_H + 25;
  } else {
    x = -25;
    y = Math.random() * CANVAS_H;
  }

  const speed = ENEMY_BASE_SPEED + gunLevel * ENEMY_SPEED_SCALE;
  return { x, y, size: ENEMY_SIZE, speed, hp: 1, maxHp: 1 };
}

function spawnExplosion(
  particles: Particle[],
  x: number,
  y: number,
  color: string,
) {
  const count = 8 + Math.floor(Math.random() * 6);
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const speed = 1.5 + Math.random() * 2.5;
    particles.push({
      x,
      y,
      dx: Math.cos(angle) * speed,
      dy: Math.sin(angle) * speed,
      alpha: 1,
      color,
      size: 1.5 + Math.random() * 2.5,
    });
  }
}

// ─── Initial game state factory ───────────────────────────────────────────────

function makeInitialState(): GameState {
  return {
    player: {
      x: CANVAS_W / 2,
      y: CANVAS_H / 2,
      size: PLAYER_SIZE,
      speed: PLAYER_SPEED,
      angle: 0,
    },
    bullets: [],
    enemies: [],
    particles: [],
    keys: {},
    mouseX: CANVAS_W / 2,
    mouseY: CANVAS_H / 2,
    kills: 0,
    gunLevel: 1,
    isOver: false,
    frameCount: 0,
  };
}

// ─── App Component ────────────────────────────────────────────────────────────

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(makeInitialState());
  const rafRef = useRef<number>(0);
  const isRunningRef = useRef(false);

  // React state (UI overlays)
  const [displayKills, setDisplayKills] = useState(0);
  const [displayGunLevel, setDisplayGunLevel] = useState(1);
  const [gameOver, setGameOver] = useState(false);
  const [finalKills, setFinalKills] = useState(0);
  const [finalLevel, setFinalLevel] = useState(1);

  const { actor } = useActor();

  // Leaderboard
  const [playerName, setPlayerName] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [leaderboard, setLeaderboard] = useState<ScoreEntry[]>([]);
  const [loadingLB, setLoadingLB] = useState(false);

  // ── Load leaderboard ──────────────────────────────────────────────────────

  const loadLeaderboard = useCallback(async () => {
    if (!actor) return;
    setLoadingLB(true);
    try {
      const scores = await actor.getTopScores();
      setLeaderboard(scores as ScoreEntry[]);
    } catch {
      // silent — leaderboard may be empty
    } finally {
      setLoadingLB(false);
    }
  }, [actor]);

  // ── Submit score ─────────────────────────────────────────────────────────

  const handleSubmitScore = useCallback(async () => {
    const name = playerName.trim();
    if (!name || submitting || submitted || !actor) return;
    setSubmitting(true);
    try {
      await actor.submitScore(name, BigInt(finalKills));
      setSubmitted(true);
      await loadLeaderboard();
    } catch {
      // show nothing; user can try again
    } finally {
      setSubmitting(false);
    }
  }, [playerName, submitting, submitted, finalKills, loadLeaderboard, actor]);

  // ── Trigger game over ─────────────────────────────────────────────────────

  const triggerGameOver = useCallback(
    (kills: number, gunLevel: number) => {
      isRunningRef.current = false;
      cancelAnimationFrame(rafRef.current);
      setFinalKills(kills);
      setFinalLevel(gunLevel);
      setGameOver(true);
      setSubmitted(false);
      setPlayerName("");
      loadLeaderboard();
    },
    [loadLeaderboard],
  );

  // ── Fire weapon ───────────────────────────────────────────────────────────

  const fireWeapon = useCallback((angle: number) => {
    const gs = stateRef.current;
    if (gs.bullets.length >= MAX_BULLETS) return;

    const bSpeed = gs.gunLevel >= 2 ? BULLET_SPEED_BASE + 2 : BULLET_SPEED_BASE;
    const { x, y } = gs.player;

    gs.bullets.push({
      x,
      y,
      dx: Math.cos(angle) * bSpeed,
      dy: Math.sin(angle) * bSpeed,
      size: 4,
      life: 120,
    });

    if (gs.gunLevel >= 3) {
      const spread = 0.2 + (gs.gunLevel - 3) * 0.05;
      gs.bullets.push({
        x,
        y,
        dx: Math.cos(angle + spread) * bSpeed,
        dy: Math.sin(angle + spread) * bSpeed,
        size: 3.5,
        life: 120,
      });
      gs.bullets.push({
        x,
        y,
        dx: Math.cos(angle - spread) * bSpeed,
        dy: Math.sin(angle - spread) * bSpeed,
        size: 3.5,
        life: 120,
      });
    }
  }, []);

  // ── Main game loop ────────────────────────────────────────────────────────

  const gameLoop = useCallback(() => {
    if (!isRunningRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const gs = stateRef.current;
    gs.frameCount++;

    // ── Player movement ──────────────────────────────────────────────────
    const { player: p, keys } = gs;
    if (isKeyDown(keys, "w") || isKeyDown(keys, "arrowup"))
      p.y = Math.max(p.size / 2, p.y - p.speed);
    if (isKeyDown(keys, "s") || isKeyDown(keys, "arrowdown"))
      p.y = Math.min(CANVAS_H - p.size / 2, p.y + p.speed);
    if (isKeyDown(keys, "a") || isKeyDown(keys, "arrowleft"))
      p.x = Math.max(p.size / 2, p.x - p.speed);
    if (isKeyDown(keys, "d") || isKeyDown(keys, "arrowright"))
      p.x = Math.min(CANVAS_W - p.size / 2, p.x + p.speed);

    // Face mouse
    p.angle = Math.atan2(gs.mouseY - p.y, gs.mouseX - p.x);

    // ── Bullets ──────────────────────────────────────────────────────────
    for (let i = gs.bullets.length - 1; i >= 0; i--) {
      const b = gs.bullets[i];
      b.x += b.dx;
      b.y += b.dy;
      b.life--;
      if (
        b.life <= 0 ||
        b.x < -10 ||
        b.x > CANVAS_W + 10 ||
        b.y < -10 ||
        b.y > CANVAS_H + 10
      ) {
        gs.bullets.splice(i, 1);
      }
    }

    // ── Enemies ──────────────────────────────────────────────────────────
    for (let i = gs.enemies.length - 1; i >= 0; i--) {
      const en = gs.enemies[i];
      const ang = Math.atan2(p.y - en.y, p.x - en.x);
      en.x += Math.cos(ang) * en.speed;
      en.y += Math.sin(ang) * en.speed;

      // Bullet-enemy collision
      for (let bi = gs.bullets.length - 1; bi >= 0; bi--) {
        const b = gs.bullets[bi];
        if (Math.hypot(en.x - b.x, en.y - b.y) < en.size + b.size) {
          en.hp--;
          gs.bullets.splice(bi, 1);
          if (en.hp <= 0) {
            spawnExplosion(gs.particles, en.x, en.y, "#ff5555");
            gs.enemies.splice(i, 1);
            gs.kills++;
            if (gs.kills % KILLS_PER_LEVEL === 0) {
              gs.gunLevel++;
            }
            break;
          }
        }
      }
    }

    // ── Player-enemy collision (game over check) ──────────────────────
    for (const en of gs.enemies) {
      if (Math.hypot(p.x - en.x, p.y - en.y) < p.size * 0.9 + en.size * 0.9) {
        spawnExplosion(gs.particles, p.x, p.y, "#5ab8ff");
        triggerGameOver(gs.kills, gs.gunLevel);
        // Still render the last frame
        break;
      }
    }

    // ── Spawn enemies ─────────────────────────────────────────────────
    if (gs.enemies.length < MAX_ENEMIES && Math.random() < SPAWN_CHANCE) {
      gs.enemies.push(spawnEnemy(gs.gunLevel));
    }

    // ── Particles ────────────────────────────────────────────────────
    for (let i = gs.particles.length - 1; i >= 0; i--) {
      const pt = gs.particles[i];
      pt.x += pt.dx;
      pt.y += pt.dy;
      pt.dx *= 0.88;
      pt.dy *= 0.88;
      pt.alpha -= 0.035;
      if (pt.alpha <= 0) gs.particles.splice(i, 1);
    }

    // ── Render ───────────────────────────────────────────────────────
    // Background
    ctx.fillStyle = "#1a1c24";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    drawGrid(ctx);

    // Vignette
    const vignette = ctx.createRadialGradient(
      CANVAS_W / 2,
      CANVAS_H / 2,
      200,
      CANVAS_W / 2,
      CANVAS_H / 2,
      500,
    );
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Particles (behind everything)
    for (const pt of gs.particles) drawParticle(ctx, pt);

    // Enemies
    for (const en of gs.enemies) drawEnemy(ctx, en, p.x, p.y);

    // Bullets
    for (const b of gs.bullets) drawBullet(ctx, b);

    // Player
    drawPlayer(ctx, p);

    // HUD
    drawHUDCanvas(ctx);

    // Update React state for HUD display (every frame is fine at 60fps)
    setDisplayKills(gs.kills);
    setDisplayGunLevel(gs.gunLevel);

    rafRef.current = requestAnimationFrame(gameLoop);
  }, [triggerGameOver]);

  // ── Start game ────────────────────────────────────────────────────────────

  const startGame = useCallback(() => {
    stateRef.current = makeInitialState();
    setDisplayKills(0);
    setDisplayGunLevel(1);
    setGameOver(false);

    isRunningRef.current = true;
    rafRef.current = requestAnimationFrame(gameLoop);
  }, [gameLoop]);

  // ── Effect: mount / input ─────────────────────────────────────────────────

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Keyboard
    const onKeyDown = (e: KeyboardEvent) => {
      stateRef.current.keys[e.key.toLowerCase()] = true;
      // Prevent page scroll on arrow/space
      if (
        ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(
          e.key.toLowerCase(),
        )
      ) {
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      stateRef.current.keys[e.key.toLowerCase()] = false;
    };

    // Mouse move (track over canvas)
    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = CANVAS_W / rect.width;
      const scaleY = CANVAS_H / rect.height;
      stateRef.current.mouseX = (e.clientX - rect.left) * scaleX;
      stateRef.current.mouseY = (e.clientY - rect.top) * scaleY;
    };

    // Click to fire
    const onCanvasClick = (e: MouseEvent) => {
      if (!isRunningRef.current) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = CANVAS_W / rect.width;
      const scaleY = CANVAS_H / rect.height;
      const mx = (e.clientX - rect.left) * scaleX;
      const my = (e.clientY - rect.top) * scaleY;
      const { x, y } = stateRef.current.player;
      fireWeapon(Math.atan2(my - y, mx - x));
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("click", onCanvasClick);

    // Start immediately
    startGame();

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("click", onCanvasClick);
      isRunningRef.current = false;
      cancelAnimationFrame(rafRef.current);
    };
  }, [fireWeapon, startGame]);

  // ── Restart ───────────────────────────────────────────────────────────────

  const handleRestart = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    startGame();
  }, [startGame]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-between"
      style={{
        background:
          "linear-gradient(160deg, #0d0f16 0%, #121520 50%, #0a0c12 100%)",
      }}
    >
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <header
        className="w-full flex items-center justify-center py-4 px-6"
        style={{ borderBottom: "1px solid rgba(255,180,0,0.12)" }}
      >
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(255,180,0,0.8)]" />
          <h1
            className="text-2xl font-black tracking-widest uppercase game-glow-amber"
            style={{
              color: "#ffb800",
              fontFamily: "Bricolage Grotesque, sans-serif",
              letterSpacing: "0.22em",
            }}
          >
            GUN GAME
          </h1>
          <div className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(255,180,0,0.8)]" />
        </div>
      </header>

      {/* ── Main Game Area ───────────────────────────────────────────────── */}
      <main className="flex flex-col items-center gap-0 w-full px-4">
        {/* HUD above canvas */}
        <div
          className="flex items-stretch justify-between w-full max-w-[800px] hud-panel"
          style={{ borderBottom: "none", borderRadius: "4px 4px 0 0" }}
        >
          {/* Gun Level */}
          <div
            className="flex flex-col items-center justify-center px-6 py-2"
            style={{ borderRight: "1px solid rgba(255,180,0,0.2)" }}
          >
            <span
              className="text-xs font-semibold tracking-[0.2em] uppercase game-mono"
              style={{ color: "rgba(255,200,80,0.6)" }}
            >
              GUN LVL
            </span>
            <span
              className="text-4xl font-black leading-none game-mono game-glow-amber"
              style={{ color: "#ffb800" }}
            >
              {displayGunLevel}
            </span>
          </div>

          {/* Center — weapon name */}
          <div className="flex flex-col items-center justify-center flex-1 px-4 py-2">
            <span
              className="text-xs tracking-[0.3em] uppercase game-mono"
              style={{ color: "rgba(255,255,255,0.3)" }}
            >
              {displayGunLevel === 1
                ? "STANDARD ISSUE"
                : displayGunLevel === 2
                  ? "RAPID FIRE"
                  : displayGunLevel === 3
                    ? "SPREAD SHOT"
                    : `LV${displayGunLevel} DESTROYER`}
            </span>
            <div className="flex gap-1 mt-1">
              {["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9", "p10"]
                .slice(0, Math.min(displayGunLevel, 10))
                .map((pid, i) => (
                  <div
                    key={pid}
                    className="w-3 h-1.5 rounded-sm"
                    style={{
                      background:
                        i < displayGunLevel
                          ? "#ffb800"
                          : "rgba(255,180,0,0.15)",
                    }}
                  />
                ))}
            </div>
          </div>

          {/* Kill count */}
          <div
            className="flex flex-col items-center justify-center px-6 py-2"
            style={{ borderLeft: "1px solid rgba(255,180,0,0.2)" }}
          >
            <span
              className="text-xs font-semibold tracking-[0.2em] uppercase game-mono"
              style={{ color: "rgba(255,100,80,0.6)" }}
            >
              KILLS
            </span>
            <span
              className="text-4xl font-black leading-none game-mono"
              style={{
                color: "#ff5555",
                textShadow: "0 0 12px rgba(255,85,85,0.7)",
              }}
            >
              {displayKills}
            </span>
          </div>
        </div>

        {/* Canvas wrapper */}
        <div
          className="relative w-full max-w-[800px]"
          style={{
            border: "1px solid rgba(255,180,0,0.18)",
            borderTop: "none",
          }}
        >
          <canvas
            ref={canvasRef}
            id="gameCanvas"
            width={CANVAS_W}
            height={CANVAS_H}
            data-ocid="game.canvas_target"
            className="block w-full cursor-crosshair"
            style={{ imageRendering: "crisp-edges" }}
          />

          {/* Scanlines overlay */}
          <div className="absolute inset-0 game-scanlines pointer-events-none" />

          {/* ── Game Over Overlay ───────────────────────────────────────── */}
          {gameOver && (
            <div
              className="absolute inset-0 flex items-center justify-center overlay-appear"
              style={{
                background: "rgba(10,12,18,0.88)",
                backdropFilter: "blur(3px)",
              }}
            >
              <div
                className="w-full max-w-md mx-4 rounded-sm overflow-hidden"
                style={{
                  border: "1px solid rgba(255,85,85,0.4)",
                  background:
                    "linear-gradient(160deg, #1a1c24 0%, #14161e 100%)",
                }}
              >
                {/* Game Over header */}
                <div
                  className="px-6 py-4 text-center"
                  style={{
                    borderBottom: "1px solid rgba(255,85,85,0.3)",
                    background: "rgba(255,50,50,0.08)",
                  }}
                >
                  <div
                    className="text-xs tracking-[0.4em] uppercase game-mono mb-1"
                    style={{ color: "rgba(255,85,85,0.6)" }}
                  >
                    MISSION FAILED
                  </div>
                  <h2
                    className="text-3xl font-black tracking-wider game-glow-red uppercase"
                    style={{
                      fontFamily: "Bricolage Grotesque, sans-serif",
                      color: "#ff5555",
                    }}
                  >
                    GAME OVER
                  </h2>
                </div>

                {/* Stats */}
                <div
                  className="flex divide-x px-6 py-4"
                  style={{
                    borderBottom: "1px solid rgba(255,255,255,0.08)",
                    borderColor: "rgba(255,255,255,0.08)",
                  }}
                >
                  <div className="flex-1 text-center pr-4">
                    <div
                      className="text-xs tracking-widest uppercase game-mono mb-1"
                      style={{ color: "rgba(255,85,85,0.5)" }}
                    >
                      KILLS
                    </div>
                    <div
                      className="text-3xl font-black game-mono"
                      style={{ color: "#ff5555" }}
                    >
                      {finalKills}
                    </div>
                  </div>
                  <div className="flex-1 text-center pl-4">
                    <div
                      className="text-xs tracking-widest uppercase game-mono mb-1"
                      style={{ color: "rgba(255,180,0,0.5)" }}
                    >
                      MAX LVL
                    </div>
                    <div
                      className="text-3xl font-black game-mono"
                      style={{ color: "#ffb800" }}
                    >
                      {finalLevel}
                    </div>
                  </div>
                </div>

                {/* Score submission */}
                <div
                  className="px-6 py-4"
                  style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}
                >
                  {!submitted ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Enter name…"
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSubmitScore();
                        }}
                        maxLength={20}
                        data-ocid="game.name_input"
                        className="flex-1 px-3 py-2 text-sm rounded-sm outline-none game-mono"
                        style={{
                          background: "rgba(255,255,255,0.06)",
                          border: "1px solid rgba(255,180,0,0.3)",
                          color: "#fff",
                          caretColor: "#ffb800",
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleSubmitScore}
                        disabled={submitting || !playerName.trim()}
                        data-ocid="game.submit_button"
                        className="btn-game px-4 py-2 text-sm rounded-sm disabled:opacity-40"
                        style={{
                          background: submitting
                            ? "rgba(255,180,0,0.4)"
                            : "rgba(255,180,0,0.85)",
                          color: "#0d0f16",
                          fontWeight: 800,
                          minWidth: "80px",
                        }}
                      >
                        {submitting ? "…" : "SUBMIT"}
                      </button>
                    </div>
                  ) : (
                    <div
                      className="text-center text-sm game-mono py-1"
                      style={{ color: "rgba(255,180,0,0.8)" }}
                    >
                      ✓ Score recorded
                    </div>
                  )}
                </div>

                {/* Leaderboard */}
                <div
                  className="px-6 py-4"
                  style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}
                >
                  <div
                    className="text-xs tracking-[0.3em] uppercase game-mono mb-3"
                    style={{ color: "rgba(255,255,255,0.35)" }}
                  >
                    TOP SCORES
                  </div>
                  {loadingLB ? (
                    <div
                      className="text-center py-2 game-mono text-xs"
                      style={{ color: "rgba(255,255,255,0.3)" }}
                      data-ocid="game.leaderboard_table"
                    >
                      Loading…
                    </div>
                  ) : leaderboard.length === 0 ? (
                    <div
                      className="text-center py-2 game-mono text-xs"
                      style={{ color: "rgba(255,255,255,0.3)" }}
                      data-ocid="game.leaderboard_table"
                    >
                      No scores yet — be the first!
                    </div>
                  ) : (
                    <table
                      className="w-full text-sm game-mono"
                      data-ocid="game.leaderboard_table"
                    >
                      <thead>
                        <tr style={{ color: "rgba(255,255,255,0.3)" }}>
                          <th className="text-left text-xs py-1 font-normal tracking-widest">
                            #
                          </th>
                          <th className="text-left text-xs py-1 font-normal tracking-widest">
                            PLAYER
                          </th>
                          <th className="text-right text-xs py-1 font-normal tracking-widest">
                            KILLS
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {leaderboard.slice(0, 10).map((entry, i) => (
                          <tr
                            key={entry.playerName || `lb-rank-${String(i + 1)}`}
                            style={{
                              color:
                                i === 0
                                  ? "#ffb800"
                                  : i < 3
                                    ? "rgba(255,200,80,0.75)"
                                    : "rgba(255,255,255,0.6)",
                              borderTop: "1px solid rgba(255,255,255,0.05)",
                            }}
                          >
                            <td
                              className="py-1 pr-3 text-xs"
                              style={{
                                color:
                                  i === 0 ? "#ffb800" : "rgba(255,255,255,0.3)",
                              }}
                            >
                              {i === 0 ? "★" : i + 1}
                            </td>
                            <td className="py-1 truncate max-w-[140px]">
                              {entry.playerName}
                            </td>
                            <td className="py-1 text-right font-bold">
                              {entry.score.toString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Restart */}
                <div className="px-6 py-4">
                  <button
                    type="button"
                    onClick={handleRestart}
                    data-ocid="game.restart_button"
                    className="btn-game w-full py-3 rounded-sm text-base"
                    style={{
                      background:
                        "linear-gradient(135deg, rgba(255,85,85,0.15), rgba(255,85,85,0.08))",
                      border: "1px solid rgba(255,85,85,0.4)",
                      color: "#ff5555",
                      letterSpacing: "0.2em",
                    }}
                  >
                    ↺ PLAY AGAIN
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Controls hint below canvas */}
        <div
          className="flex items-center justify-center gap-6 w-full max-w-[800px] py-2 px-4 hud-panel"
          style={{ borderTop: "none", borderRadius: "0 0 4px 4px" }}
        >
          {[
            { key: "WASD", desc: "Move" },
            { key: "CLICK", desc: "Shoot" },
            { key: "LVL UP", desc: "Every 5 kills" },
          ].map(({ key, desc }) => (
            <div key={key} className="flex items-center gap-1.5">
              <span
                className="game-mono text-xs px-2 py-0.5 rounded-sm font-bold"
                style={{
                  background: "rgba(255,180,0,0.12)",
                  border: "1px solid rgba(255,180,0,0.25)",
                  color: "#ffb800",
                }}
              >
                {key}
              </span>
              <span
                className="text-xs"
                style={{ color: "rgba(255,255,255,0.35)" }}
              >
                {desc}
              </span>
            </div>
          ))}
        </div>
      </main>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="w-full text-center py-3 px-4">
        <p
          className="text-xs game-mono"
          style={{ color: "rgba(255,255,255,0.18)" }}
        >
          © {new Date().getFullYear()}.{" "}
          <a
            href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline transition-colors"
            style={{ color: "rgba(255,180,0,0.4)" }}
          >
            Built with ♥ using caffeine.ai
          </a>
        </p>
      </footer>
    </div>
  );
}
