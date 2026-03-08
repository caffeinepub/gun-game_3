# Gun Game

## Current State
New project. No existing code.

## Requested Changes (Diff)

### Add
- A top-down 2D shooter game built in React using Canvas API
- Player character (blue square) that moves with WASD keys
- Mouse-click shooting: bullets fire toward cursor position
- Red enemy squares that spawn from screen edges and chase the player
- Gun level system: every 5 kills upgrades the gun level
  - Level 1: Single shot
  - Level 2: Faster bullets
  - Level 3+: Triple spread shot
- Enemy speed scales with gun level
- HUD overlay showing current gun level and kill count
- Game over state when an enemy touches the player, with restart button
- High score stored persistently in the backend

### Modify
- N/A

### Remove
- N/A

## Implementation Plan
1. Backend: Store high scores (player name + score) with get/set calls
2. Frontend: Full canvas game loop using requestAnimationFrame
   - Player movement (WASD), boundary clamping
   - Bullet firing on mouse click, spread shot at level 3+
   - Enemy spawning from random edges, homing AI toward player
   - Collision detection (bullet-enemy, enemy-player)
   - Kill counter, gun level progression (every 5 kills)
   - Game over screen with restart and high score submit
   - HUD: gun level, kills, high score display
