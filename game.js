document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("game");
  const scoreEl = document.getElementById("score");
  const shotsEl = document.getElementById("shots");
  const statusEl = document.getElementById("status");
  const restartBtn = document.getElementById("restart");
  const nextBubbleEl = document.getElementById("nextBubble");

  if (!canvas || !scoreEl || !shotsEl || !statusEl || !restartBtn || !nextBubbleEl) {
    console.error("Bubble Shooter: required elements not found.");
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("Bubble Shooter: canvas context not available.");
    return;
  }

  const palette = ["#ff7b7b", "#ffd56a", "#7bffb6", "#6ac7ff", "#b27bff", "#ff7bd8"];
  const radius = 18;
  const rowHeight = Math.round(radius * 1.73);
  const cols = 12;
  const rows = 12;
  const offsetX = 60;
  const offsetY = 70;
  const boardWidth = (cols - 1) * radius * 2 + radius;
  const shooter = {
    x: canvas.width / 2,
    y: canvas.height - 80,
    angle: -Math.PI / 2,
  };

  let grid = [];
  let activeBubble = null;
  let nextBubble = null;
  let score = 0;
  let shots = 0;
  let isGameOver = false;
  let isWin = false;
  let aiming = true;

  function createBubble(color, x, y) {
    return { color, x, y, vx: 0, vy: 0, moving: false };
  }

  function resetGame() {
    score = 0;
    shots = 0;
    isGameOver = false;
    isWin = false;
    aiming = true;
    grid = Array.from({ length: rows }, () => Array(cols).fill(null));

    const fillRows = 6;
    for (let row = 0; row < fillRows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (row % 2 === 1 && col === cols - 1) {
          continue;
        }
        const color = palette[Math.floor(Math.random() * palette.length)];
        const { x, y } = positionFromGrid(row, col);
        grid[row][col] = { color, x, y };
      }
    }

    activeBubble = createBubble(randomColor(), shooter.x, shooter.y);
    nextBubble = createBubble(randomColor(), shooter.x, shooter.y);
    updateHUD();
    updateNextBubble();
    statusEl.textContent = "Ready to pop!";
  }

  function randomColor() {
    return palette[Math.floor(Math.random() * palette.length)];
  }

  function positionFromGrid(row, col) {
    const x = offsetX + col * radius * 2 + (row % 2) * radius;
    const y = offsetY + row * rowHeight;
    return { x, y };
  }

  function gridFromPosition(x, y) {
    let row = Math.round((y - offsetY) / rowHeight);
    row = Math.max(0, Math.min(rows - 1, row));
    const rowOffset = (row % 2) * radius;
    let col = Math.round((x - offsetX - rowOffset) / (radius * 2));
    col = Math.max(0, Math.min(cols - 1, col));
    return { row, col };
  }

  function neighbors(row, col) {
    const even = row % 2 === 0;
    const offsets = even
      ? [
          [-1, -1],
          [-1, 0],
          [0, -1],
          [0, 1],
          [1, -1],
          [1, 0],
        ]
      : [
          [-1, 0],
          [-1, 1],
          [0, -1],
          [0, 1],
          [1, 0],
          [1, 1],
        ];
    return offsets
      .map(([dr, dc]) => ({ row: row + dr, col: col + dc }))
      .filter(({ row: r, col: c }) => r >= 0 && r < rows && c >= 0 && c < cols);
  }

  function launchBubble() {
    if (!aiming || isGameOver || isWin) {
      return;
    }
    aiming = false;
    shots += 1;
    const speed = 9;
    activeBubble.vx = Math.cos(shooter.angle) * speed;
    activeBubble.vy = Math.sin(shooter.angle) * speed;
    activeBubble.moving = true;
    updateHUD();
  }

  function updateHUD() {
    scoreEl.textContent = score;
    shotsEl.textContent = shots;
  }

  function updateNextBubble() {
    nextBubbleEl.style.background = nextBubble.color;
  }

  function updateStatus(message) {
    statusEl.textContent = message;
  }

  function snapBubbleToGrid() {
    const { row, col } = gridFromPosition(activeBubble.x, activeBubble.y);
    if (grid[row][col]) {
      const options = neighbors(row, col).filter(({ row: r, col: c }) => !grid[r][c]);
      if (options.length) {
        options.sort((a, b) => a.row - b.row || a.col - b.col);
        activeBubble.x = positionFromGrid(options[0].row, options[0].col).x;
        activeBubble.y = positionFromGrid(options[0].row, options[0].col).y;
        grid[options[0].row][options[0].col] = {
          color: activeBubble.color,
          x: activeBubble.x,
          y: activeBubble.y,
        };
        return { row: options[0].row, col: options[0].col };
      }
    }
    const position = positionFromGrid(row, col);
    activeBubble.x = position.x;
    activeBubble.y = position.y;
    grid[row][col] = { color: activeBubble.color, x: position.x, y: position.y };
    return { row, col };
  }

  function findCluster(startRow, startCol, matchColor = true) {
    const start = grid[startRow][startCol];
    if (!start) return [];
    const color = start.color;
    const visited = new Set();
    const queue = [{ row: startRow, col: startCol }];
    const cluster = [];

    while (queue.length) {
      const current = queue.shift();
      const key = `${current.row},${current.col}`;
      if (visited.has(key)) continue;
      visited.add(key);
      const bubble = grid[current.row][current.col];
      if (!bubble) continue;
      if (matchColor && bubble.color !== color) continue;
      cluster.push(current);
      neighbors(current.row, current.col).forEach((neighbor) => {
        const neighborBubble = grid[neighbor.row][neighbor.col];
        if (!neighborBubble) return;
        if (matchColor && neighborBubble.color !== color) return;
        queue.push(neighbor);
      });
    }
    return cluster;
  }

  function removeCluster(cluster) {
    cluster.forEach(({ row, col }) => {
      grid[row][col] = null;
    });
  }

  function removeFloating() {
    const connected = new Set();
    for (let col = 0; col < cols; col += 1) {
      if (grid[0][col]) {
        findCluster(0, col, false).forEach(({ row, col: c }) => {
          connected.add(`${row},${c}`);
        });
      }
    }
    let removed = 0;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (grid[row][col] && !connected.has(`${row},${col}`)) {
          grid[row][col] = null;
          removed += 1;
        }
      }
    }
    return removed;
  }

  function checkWinLoss() {
    let remaining = 0;
    let danger = false;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (grid[row][col]) {
          remaining += 1;
          if (row >= rows - 2) {
            danger = true;
          }
        }
      }
    }
    if (remaining === 0) {
      isWin = true;
      updateStatus("You cleared the board! 🎉");
    } else if (danger) {
      isGameOver = true;
      updateStatus("The bubbles reached the launcher! Try again.");
    }
  }

  function handleCollision() {
    if (!activeBubble.moving) return;
    if (activeBubble.y <= offsetY) {
      activeBubble.y = offsetY;
      const placed = snapBubbleToGrid();
      resolvePlacement(placed);
      return;
    }

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const bubble = grid[row][col];
        if (!bubble) continue;
        const dx = bubble.x - activeBubble.x;
        const dy = bubble.y - activeBubble.y;
        const distance = Math.hypot(dx, dy);
        if (distance <= radius * 2 - 2) {
          const placed = snapBubbleToGrid();
          resolvePlacement(placed);
          return;
        }
      }
    }
  }

  function resolvePlacement(placed) {
    activeBubble.moving = false;
    const cluster = findCluster(placed.row, placed.col, true);
    if (cluster.length >= 3) {
      removeCluster(cluster);
      const floatingRemoved = removeFloating();
      score += cluster.length * 10 + floatingRemoved * 5;
      updateStatus("Combo pop! Keep it going.");
    } else {
      updateStatus("Aim for matching colors.");
    }
    checkWinLoss();
    activeBubble = nextBubble;
    activeBubble.x = shooter.x;
    activeBubble.y = shooter.y;
    activeBubble.moving = false;
    nextBubble = createBubble(randomColor(), shooter.x, shooter.y);
    updateNextBubble();
    aiming = true;
    updateHUD();
  }

  function updateActiveBubble() {
    if (!activeBubble.moving) return;
    activeBubble.x += activeBubble.vx;
    activeBubble.y += activeBubble.vy;

    if (activeBubble.x <= offsetX - radius) {
      activeBubble.x = offsetX - radius;
      activeBubble.vx *= -1;
    }
    if (activeBubble.x >= offsetX + boardWidth - radius) {
      activeBubble.x = offsetX + boardWidth - radius;
      activeBubble.vx *= -1;
    }
    handleCollision();
  }

  function drawBubble(x, y, color) {
    ctx.beginPath();
    const gradient = ctx.createRadialGradient(x - radius / 3, y - radius / 3, radius / 4, x, y, radius);
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(0.3, color);
    gradient.addColorStop(1, "rgba(0,0,0,0.35)");
    ctx.fillStyle = gradient;
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.stroke();
  }

  function drawBoard() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.strokeRect(offsetX - radius, offsetY - radius, boardWidth + radius * 2, rowHeight * rows + radius);
    ctx.restore();

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const bubble = grid[row][col];
        if (bubble) {
          drawBubble(bubble.x, bubble.y, bubble.color);
        }
      }
    }

    drawBubble(activeBubble.x, activeBubble.y, activeBubble.color);
    drawBubble(shooter.x - 90, shooter.y + 40, nextBubble.color);
  }

  function drawAim() {
    if (!aiming || isGameOver || isWin) return;
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(shooter.x, shooter.y);
    ctx.lineTo(
      shooter.x + Math.cos(shooter.angle) * 160,
      shooter.y + Math.sin(shooter.angle) * 160
    );
    ctx.stroke();
    ctx.restore();
  }

  function gameLoop() {
    updateActiveBubble();
    drawBoard();
    drawAim();
    requestAnimationFrame(gameLoop);
  }

  function handleMouseMove(event) {
    if (isGameOver || isWin) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const dx = x - shooter.x;
    const dy = y - shooter.y;
    let angle = Math.atan2(dy, dx);
    const minAngle = -Math.PI + 0.2;
    const maxAngle = -0.2;
    if (angle < minAngle) angle = minAngle;
    if (angle > maxAngle) angle = maxAngle;
    shooter.angle = angle;
  }

  canvas.addEventListener("mousemove", handleMouseMove);
  canvas.addEventListener("click", launchBubble);
  restartBtn.addEventListener("click", resetGame);

  resetGame();
  gameLoop();
});
