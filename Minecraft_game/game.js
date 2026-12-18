const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const GROUND_Y = HEIGHT - 70;



// ===== HELPERS =====
function drawCircle(x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

// ===== COLLISION =====
// Returns true when two rectangles overlap.
function isColliding(a, b) {
  return a.x < b.x + b.width &&
     	a.x + a.width > b.x &&
     	a.y < b.y + b.height &&
     	a.y + a.height > b.y;
}

// ===== HIGH SCORE =====
const STORAGE_KEY = 'MobRushHighScore';
 
function loadHighScore() {
  try {
	return Number(localStorage.getItem(STORAGE_KEY)) || 0;
  } catch (error) {
	return 0;   // storage is blocked, so start from zero
  }
}
 
function saveHighScore(value) {
  try {
    localStorage.setItem(STORAGE_KEY, String(value));
  } catch (error) {
	// storage is blocked, so the score is simply not saved
  }
}

function resetHighScore() {
  highScore = 0;
  saveHighScore(highScore);
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
  }
}

// ===== GAME STATE =====
const MAX_HEALTH = 5;
const DIAMONDS_PER_HEALTH = 5;
 
let score = 0;
let highScore = loadHighScore();
let newHighScore = false;
let diamondsCaught = 0;
let playerHealth = MAX_HEALTH;
let level = 1;
let levelTimer = 0;
let bannerTimer = 2;
let gameState = 'title';   // 'title', 'playing', 'paused', 'help' or 'gameover'





// ===== INPUT =====
const keys = {};
const SCROLL_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
 
window.addEventListener('keydown', (event) => {
  keys[event.code] = true;
  // stop the arrow keys and space bar from scrolling the page
  if (SCROLL_KEYS.includes(event.code)) {
    event.preventDefault();
  }
  // one-off key presses (holding a key down does not repeat them)
  if (!event.repeat) {
    handleKeyPress(event.code);
  }
});
 
window.addEventListener('keyup', (event) => {
  keys[event.code] = false;
});
 
// If the player switches to another window or tab, release every key
// and pause the game so nothing gets stuck.
window.addEventListener('blur', () => {
  for (const code in keys) {
	keys[code] = false;
  }
  if (gameState === 'playing') {
	gameState = 'paused';
  }
});



// ===== BACKGROUND =====
const BLOCK = 32;   // one block in screen pixels: 16 texture pixels x 2
const BLOCKS_PER_ROW = Math.ceil(WIDTH / BLOCK);

let cloudX = 100;

function updateBackground(dt) {
  cloudX += 30 * dt;
  if (cloudX > WIDTH + 100) {
    cloudX = -200;
  }
}

// ----- textures (16 x 16, sampled from Minecraft reference images) -----
const GRASS_PALETTE = {
  G: '#6ba845', H: '#86c05a', C: '#539042',            // grass greens
  a: '#593d28', b: '#7a563c', e: '#956d4a', j: '#b8875c', // dirt browns
  s: '#7b7b7a'                                          // stone fleck
};
const GRASS_ROWS = [
  'GGGGGGGGHGGGGGCG',
  'GGHGGaGGGHHGGGGG',
  'HaHGGaGaGHHHaCGa',
  'asaaGaaaGaGabaab',
  'ebejaebbaaasbeab',
  'baeebeaaabbabbbj',
  'jabbsbbjjbjjbebe',
  'jbjjeebbeaeebbee',
  'ebbebebabeebbbab',
  'eeabbaabbbbbjjbe',
  'eebjjbjeajjbeesb',
  'ebbeejbeseebaeba',
  'baebeejbbbbbbbjj',
  'bebbabeebajabjee',
  'ebajbababbbbbbee',
  'bajjbbjabjbabjba'
];
// plain dirt: the bottom of the grass texture wrapped round to the top
const DIRT_ROWS = GRASS_ROWS.slice(12).concat(GRASS_ROWS.slice(4));

// Draw a 16 x 16 texture into its own BLOCK x BLOCK canvas.
function makeTile(rows, palette) {
  const tile = document.createElement('canvas');
  tile.width = BLOCK;
  tile.height = BLOCK;
  const g = tile.getContext('2d');
  const px = BLOCK / 16;
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      g.fillStyle = palette[rows[r][c]];
      g.fillRect(c * px, r * px, px, px);
    }
  }
  return tile;
}

// ----- the scene is drawn once into hidden canvases, then copied each frame -----
let skyLayer = null;
let landLayer = null;

function buildBackground() {
  const grassTile = makeTile(GRASS_ROWS, GRASS_PALETTE);
  const dirtTile = makeTile(DIRT_ROWS, GRASS_PALETTE);


  // ---- sky and sun ----
  skyLayer = document.createElement('canvas');
  skyLayer.width = WIDTH;
  skyLayer.height = HEIGHT;
  let g = skyLayer.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#6fb0ff');
  sky.addColorStop(1, '#d4ebff');
  g.fillStyle = sky;
  g.fillRect(0, 0, WIDTH, GROUND_Y);

  g.shadowColor = 'rgba(255, 240, 150, 0.9)';
  g.shadowBlur = 40;
  g.fillStyle = '#fff3a0';
  g.fillRect(610, 50, 64, 64);
  g.shadowBlur = 0;
  g.fillStyle = '#fffbe0';
  g.fillRect(622, 62, 40, 40);

  // ---- land ----
  landLayer = document.createElement('canvas');
  landLayer.width = WIDTH;
  landLayer.height = HEIGHT;
  g = landLayer.getContext('2d');




  // ground: a row of grass blocks over a row of dirt
  for (let col = 0; col < BLOCKS_PER_ROW; col++) {
    g.drawImage(grassTile, col * BLOCK, GROUND_Y);
    g.drawImage(dirtTile, col * BLOCK, GROUND_Y + BLOCK);
  }
}

// ----- clouds: each X is one square -----
const CLOUD_SHAPE = [
  '.XXXX.',
  'XXXXXX',
  '.XXXX.'
];
const CLOUD_CELL = 30;

function drawCloud(x, y) {
  x = Math.round(x);
  ctx.globalAlpha = 0.92;
  for (let r = 0; r < CLOUD_SHAPE.length; r++) {
    ctx.fillStyle = r === CLOUD_SHAPE.length - 1 ? '#e3ecfa' : '#ffffff';
    for (let c = 0; c < CLOUD_SHAPE[r].length; c++) {
      if (CLOUD_SHAPE[r][c] === 'X') {
        ctx.fillRect(x + c * CLOUD_CELL, y + r * CLOUD_CELL, CLOUD_CELL, CLOUD_CELL);
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawBackground() {
  if (!skyLayer) {
    buildBackground();
  }
  ctx.drawImage(skyLayer, 0, 0);
  drawCloud(cloudX, 70);
  const span = WIDTH + 350;
  drawCloud(((cloudX + 650) % span) - 200, 150);
  ctx.drawImage(landLayer, 0, 0);
}


// ===== PLAYER =====
const player = {
  width: 48,
  height: 96,
  x: WIDTH / 2 - 24,
  y: GROUND_Y - 96,
  vx: 0,
  acceleration: 1600,
  friction: 15,
  maxSpeed: 450
};
 
function movePlayer(dt) {
  let direction = 0;
  if (keys['ArrowLeft'] || keys['KeyA']) {
	direction -= 1;
  }
  if (keys['ArrowRight'] || keys['KeyD']) {
	direction += 1;
  }
 
  // acceleration changes velocity
  player.vx += direction * player.acceleration * dt;
 
  // friction slows the player down when no key is held
  if (direction === 0) {
	player.vx -= player.vx * player.friction * dt;
	if (Math.abs(player.vx) < 5) {
  	player.vx = 0;
	}
  }
 
  // limit the top speed
  player.vx = Math.max(-player.maxSpeed, Math.min(player.maxSpeed, player.vx));
 
  // velocity changes position
  player.x += player.vx * dt;
 
  // stop at the edges
  if (player.x < 0) {
	player.x = 0;
	player.vx = 0;
  }
  if (player.x + player.width > WIDTH) {
	player.x = WIDTH - player.width;
	player.vx = 0;
  }
}
 
const STEVE_SPRITE = {
  colors: {
    H: '#351f0e',   // hair
    B: '#4b210c',   // beard
    s: '#c98f74',   // skin
    n: '#b1785e',   // skin, mid
    d: '#8e5d40',   // skin, dark
    k: '#a36b4b',   // skin, arm shade
    l: '#96725c',   // skin, arm shade
    o: '#8c5846',   // nose
    W: '#ffffff',   // eye white
    P: '#4743a7',   // pupil
    T: '#039db5',   // shirt
    t: '#038ea3',   // shirt, shade
    J: '#4643a7',   // jeans
    j: '#38358b',   // jeans, shade
    G: '#6a6a6b'    // shoes
  },
  rows: [
    '....HHHHHHHH....',
    '....HHHHHHHH....',
    '....HssssssH....',
    '....ssssnsss....',
    '....sWPssPWs....',
    '....dssoossd....',
    '....ddBnnBdd....',
    '....ddBBBBdd....',
    'tTTTttdkddttttTt',
    'TTTttttddtTTTTTt',
    'TTTTTTTttTTTTTTT',
    'tTTtTTTttTTTtTTt',
    'nnnnttTTtTttnnnn',
    'nlnnttTTtTttnlnn',
    'nlnltTTtTTTtnlnl',
    'nnnltTTtTTTtnnnl',
    'nnnlTTTtTTTtnnnl',
    'nnnnttttTTTtnnnn',
    'nnlnJJJJJjTtnnln',
    'lnllJJJJJJjtlnll',
    '....JJJJJJJJ....',
    '....JJJJJJJJ....',
    '....JJJJJJJJ....',
    '....JJJJJJJJ....',
    '....JJJJJJJJ....',
    '....JjjJJjjJ....',
    '....JJJJJJJJ....',
    '....JJJJJJJJ....',
    '....JJJJJJJJ....',
    '....JJJJJJJJ....',
    '....GGGGGGGG....',
    '....GGGGGGGG....'
  ]
};

function drawPlayer() {
  drawSprite(STEVE_SPRITE, player.x, player.y, player.width, player.height, false);
}


// ===== UPDATE =====
function update(dt) {
  updateBackground(dt);
}


// ===== DRAW =====
function draw() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawBackground();
  drawPlayer();
}


// ===== GAME LOOP =====
let lastTime = 0;

function gameLoop(timestamp) {
  // dt = seconds since the last frame, capped at 0.05
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  draw();
  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);




function update(dt) {
  updateBackground(dt);
  movePlayer(dt);
}




// ===== Diamonds =====
const diamonds = [];
let diamondTimer = 0;
const DIAMOND_INTERVAL = 1.2;   // seconds between new diamonds
const GRAVITY = 220;     	// pixels per second, every second 220

function spawnDiamond() {
  const width = 24;    // 12 sprite pixels x 2
  const height = 26;   // 13 sprite pixels x 2
  diamonds.push({
    x: Math.random() * (WIDTH - width),
    y: -height,
    width: width,
    height: height,
    vy: 40 + Math.random() * 60
  });
}

function updateDiamonds(dt) {
  diamondTimer += dt;
  if (diamondTimer >= DIAMOND_INTERVAL) {
	diamondTimer -= DIAMOND_INTERVAL;
    spawnDiamond();
  }

  for (let i = diamonds.length - 1; i >= 0; i--) {
	const diamond = diamonds[i];

	// gravity changes velocity, velocity changes position
	diamond.vy += GRAVITY * dt;
	diamond.y += diamond.vy * dt;

	if (isColliding(diamond, player)) {
  	score += 10;
      diamondsCaught += 1;
  	if (diamondsCaught % DIAMONDS_PER_HEALTH === 0) {
      sounds.playHeart();
        playerHealth = Math.min(MAX_HEALTH, playerHealth + 1);
  	}
  	burst(diamond.x + diamond.width / 2, diamond.y + diamond.height / 2, '#00ffeaff', 10);
  	sounds.catchDiamond();
  	diamonds.splice(i, 1);
	} else if (diamond.y > GROUND_Y) {
      burst(diamond.x + diamond.width / 2, GROUND_Y, '#00ffeaff', 6);
      diamonds.splice(i, 1);
	}
  }
}
 

const DIAMOND_SPRITE = {
  colors: {
    o: '#12727a',   // outline (teal)
    O: '#145f53',   // outline (dark green, right and bottom)
    W: '#ffffff',   // highlight
    L: '#a2fbe8',   // pale aqua
    C: '#4beddb',   // bright aqua
    T: '#20c7b5',   // mid teal
    D: '#1aaaa7',   // shadow teal
    S: '#1d929a'    // deep shadow
  },
  rows: [
    '....oooo....',
    '...oWWWWo...',
    '..oWCCLWTO..',
    '.oWCLLWLCTO.',
    '.oWCWWWWCCO.',
    'oWCWCCLLDTDO',
    'oWCWCLLLSTDO',
    'oWWTLLLCSDDO',
    'oWCCDDDDTTSO',
    '.OCDTTTTDTO.',
    '.OCDTTTTDLO.',
    '..OSCCLLTO..',
    '...OOOOOO...'
  ]
};

function drawDiamonds() {
  for (const diamond of diamonds) {
    drawSprite(DIAMOND_SPRITE, diamond.x, diamond.y, diamond.width, diamond.height, false);
  }
}




// ===== Mobs =====
// Each type of mob is described by data, not by separate code.
const MOB_TYPES = {
    Creeper: {
    width: 30, height: 100, speed: 180, health: 1, points: 5, damage: 1,   //180
    color: '#58a64a'
  },
  Zombie: {
    width: 45, height: 100, speed: 130, health: 1, points: 5, damage: 1,   //130
    color: '#5c8c46'
  },
  Spider: {
    width: 63, height: 30, speed: 110, health: 2, points: 5, damage: 1,     //110
    color: '#3b2f2a', zigzag: true
  },
};

// Pixel-art sprites. Each letter is one pixel, scaled to the mob's width and height.
const MOB_SPRITES = {
  // 8 x 26: head, body, four feet
  Creeper: {
    colors: { G: '#58a64a', g: '#468a3a', d: '#3a7230', k: '#0d0d0d' },
    rows: [
      // head
      'GgGGGdGG',
      'GGgGGGgG',
      'GkkGGkkG',
      'GkkGGkkG',
      'GGGkkGGG',
      'GGkkkkGG',
      'GGkkkkGG',
      'GGkGGkGG',
      // body
      'dGGgGGdG',
      'GgGGGgGG',
      'GGdGGGGg',
      'gGGGdGGG',
      'GGgGGGgG',
      'GdGGgGGG',
      'GGGGGdGG',
      'gGGdGGGg',
      'GGgGGGGG',
      'GGGGgGdG',
      'dGgGGGGG',
      'GGGdGgGG',
      // feet
      'GgGggGGg',
      'GGGggGgG',
      'gGGggGGG',
      'GGgggGGg',
      'GgGggGGG',
      'gggggggg'
    ]
  },

  // 16 x 32: head, arms, shirt, legs
  Zombie: {
    colors: {
      H: '#2f5a23', S: '#5c8c46', s: '#4d8039ff', m: '#2f4a25', E: '#1c1c3c',
      C: '#00a9a9', c: '#029393ff', P: '#3b3f9b', p: '#2e3180', T: '#039db5',   
      t: '#038ea3', z: '#6a6a6b'
    },
    rows: [
      // head (8 wide, centred)
      '....HHHHHHHH....',
      '....SSSSSSSS....',
      '....SSSSSSSS....',
      '....SEESSEES....',
      '....SSSssSSS....',
      '....SSmmmmSS....',
      '....SSmSSmSS....',
      '....SSSSSSSS....',
      // sleeves + shirt
      'tTTTttsSsSttttTt',
      'TTTttttSstTTTTTt',
      'TTTTTTTttTTTTTTT',
      'tTTtTTTttTTTtTTt',
      // bare arms + shirt
      'SSSSttTTtTttSsSS',
      'SSSSttTTtTttSSSS',
      'SSSStTTtTTTtSSSS',
      'SSSSTTTtTTTtSSSS',
      'SSSStTTTtTTTSsSS',
      'SSSSttttTTTtSSSS',
      'SSSsttttTTTtSSSS',
      'ssssttttTTTtssss',
      // legs
      '....PPpPPPpP....',
      '....PPPPPPPP....',
      '....PpPPPPpP....',
      '....PPPPPPPP....',
      '....PPpPPPPP....',
      '....PPPPPPPP....',
      '....PPPpPPPP....',
      '....PPPPPPPP....',
      '....PpPPPPpP....',
      '....zzzzzzzz....',
      '....zzzzzzzz....',
      '....zzzzzzzz....'
    ]
  },

  // 22 x 10: abdomen, head with eight eyes, eight legs
  Spider: {
    colors: {
      B: '#2e2522', b: '#44372f', H: '#3b2f2a', h: '#4d3f37',
      R: '#e01b24', r: '#7a1010', k: '#111111', l: '#1d1613'
    },
    rows: [
      '.....bBBBBBBBBBBb.....',
      'll...BBbBBBBBBbBB...ll',
      '.lll.BBBBBBBBBBBB.lll.',
      '...llbBBBBBBBBBBbll...',
      'l..ll.HhHHHHHHhH.ll..l',
      '.l..llHRRHHHHRRHll..l.',
      '..l.llHrRHRRHRrHll.l..',
      'l.l..lHHHHHHHHHHl..l.l',
      '.l....HHkHHHHkHH....l.',
      'l....................l'
    ]
  }
};

// Draw a sprite stretched to fit (x, y, width, height).
// If flash is true, every pixel is drawn white (used when a mob is hit).
function drawSprite(sprite, x, y, width, height, flash) {
  const rows = sprite.rows.length;
  const cols = sprite.rows[0].length;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const colour = sprite.colors[sprite.rows[r][c]];
      if (!colour) {
        continue;   // '.' is transparent
      }
      const x0 = Math.round(x + (c * width) / cols);
      const x1 = Math.round(x + ((c + 1) * width) / cols);
      const y0 = Math.round(y + (r * height) / rows);
      const y1 = Math.round(y + ((r + 1) * height) / rows);
      ctx.fillStyle = flash ? '#ff0000ff' : colour;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
  }
}

const mobs = [];
let mobsTimer = 0;

// Time between mobs gets shorter as the level rises.
function mobInterval() {
  return Math.max(0.5, 1.6 - (level - 1) * 0.15);
}

// Mobs fall faster as the level rises.
function speedBoost() {
  return 1 + (level - 1) * 0.1;
}

function pickMobType() {
  const options = ['Creeper', 'Zombie'];
  if (level >= 2) {
    options.push('Spider');
  }
  return options[Math.floor(Math.random() * options.length)];
}

function spawnMob(typeName) {
  const name = typeName || pickMobType();
  const type = MOB_TYPES[name];
  const startX = 70 + Math.random() * (WIDTH - type.width - 140);
  mobs.push({
    typeName: name,
    x: startX,
    startX: startX,
    y: -type.height,
    width: type.width,
    height: type.height,
    speed: type.speed * speedBoost(),
    health: type.health,
    maxHealth: type.health,
    points: type.points,
    damage: type.damage,
    color: type.color,
    zigzag: type.zigzag || false,
    age: 0,
    hitFlash: 0
  });
}

function updateMobs(dt) {
  mobsTimer += dt;
  if (mobsTimer >= mobInterval()) {
	mobsTimer = 0;
    spawnMob();
  }

  for (let i = mobs.length - 1; i >= 0; i--) {
	const mob = mobs[i];
	mob.age += dt;
	mob.y += mob.speed * dt;
    mob.hitFlash = Math.max(0, mob.hitFlash - dt);

	if (mob.zigzag) {
  	mob.x = mob.startX + Math.sin(mob.age * 3) * 60;
	}

	if (isColliding(mob, player) || mob.y + mob.height >= GROUND_Y) {
      mobs.splice(i, 1);
      damagePlayer(mob.damage);
	}
  }
}

function drawMobs() {
  for (const mob of mobs) {
    const sprite = MOB_SPRITES[mob.typeName];
    if (sprite) {
      drawSprite(sprite, mob.x, mob.y, mob.width, mob.height, mob.hitFlash > 0);
    } else {
      ctx.fillStyle = mob.hitFlash > 0 ? '#ff0000a0' : mob.color;
      ctx.fillRect(mob.x, mob.y, mob.width, mob.height);
      const middleY = mob.y + mob.height / 2;
      ctx.fillStyle = '#e8a0a0';
      ctx.fillRect(mob.x + mob.width, middleY - 1, mob.width * 0.4, 3);
      drawCircle(mob.x + 8, mob.y + mob.height * 0.3, 3, '#d50000');
    }

    // health bar for mobs that take more than one hit
    if (mob.maxHealth > 1) {
      ctx.fillStyle = '#b71c1c';
      ctx.fillRect(mob.x, mob.y - 8, mob.width, 4);
      ctx.fillStyle = '#66bb6a';
      ctx.fillRect(mob.x, mob.y - 8, mob.width * (mob.health / mob.maxHealth), 4);
    }
  }
}




// ===== Arrows =====
const arrows = [];
let arrowCooldown = 0;
const ARROW_DELAY = 0.3;   // seconds between arrows.  0.3

// Pixel-art arrow: 5 columns x 11 rows at 2px each = 10 x 22 px (same as the hitbox)
const ARROW_PIXEL = 2;
const ARROW_SPRITE = [
  '..F..',
  '.FfF.',
  'FfffF',
  '..S..',
  '..s..',
  '..S..',
  '..s..',
  '..S..',
  '.wSW.',
  'wWsWw',
  '.wSW.'
];
const ARROW_COLORS = {
  F: '#616161',
  f: '#9e9e9e',
  S: '#a0764a',
  s: '#7a5832',
  W: '#f5f5f5',
  w: '#bdbdbd'
};

function fireArrow() {
  arrows.push({
    width: 10,
    height: 22,
    x: player.x + player.width / 2 - 5,
    y: player.y,
    speed: 520
  });
  sounds.fire();
}

function updateArrows(dt) {
  arrowCooldown = Math.max(0, arrowCooldown - dt);
  if (keys['Space'] && arrowCooldown === 0) {
    fireArrow();
    arrowCooldown = ARROW_DELAY;
  }

  for (let i = arrows.length - 1; i >= 0; i--) {
    const arrow = arrows[i];
    arrow.y -= arrow.speed * dt;

    // remove arrows that leave the top of the screen
    if (arrow.y + arrow.height < 0) {
      arrows.splice(i, 1);
      continue;
    }

    // check this arrow against every mob
    for (let j = mobs.length - 1; j >= 0; j--) {
      const mob = mobs[j];
      if (isColliding(arrow, mob)) {
        arrows.splice(i, 1);
        mob.health -= 1;
        mob.hitFlash = 0.1;
        sounds.hitMob();
        if (mob.health <= 0) {
          const centreX = mob.x + mob.width / 2;
          const centreY = mob.y + mob.height / 2;
          burst(centreX, centreY, mob.color, 16);
          score += mob.points;
          mobs.splice(j, 1);
        }
        break;
      }
    }
  }
}

function drawArrows() {
  for (const arrow of arrows) {
    const left = Math.round(arrow.x);
    const top = Math.round(arrow.y);
    for (let row = 0; row < ARROW_SPRITE.length; row++) {
      for (let col = 0; col < ARROW_SPRITE[row].length; col++) {
        const colour = ARROW_COLORS[ARROW_SPRITE[row][col]];
        if (colour) {
          ctx.fillStyle = colour;
          ctx.fillRect(left + col * ARROW_PIXEL, top + row * ARROW_PIXEL, ARROW_PIXEL, ARROW_PIXEL);
        }
      }
    }
  }
}





// ===== PLAYER HEALTH =====
function damagePlayer(amount) {
  playerHealth -= amount;
  shake = 12;
  sounds.damage();
  if (playerHealth <= 0) {
    playerHealth = 0;
	endGame();
  }
}
 

    const health = 10;
const HEART_SPRITE = [
  '.kk...kk.',
  'kRRk.kRRk',
  'kWRRkRRRk',
  'kWRRRRRRk',
  'kRRRRRRrk',
  '.kRRRRrk.',
  '..kRRrk..',
  '...krk...',
  '....k....'
];

const HEART_COLORS = {
  k: '#111111', // Black outline
  R: '#e01b24', // Bright red fill
  r: '#7a1010', // Dark red shading
  W: '#ffffff'  // White pixel shine
};

function drawHealthBar() {
  const heartSpacing = 34;
  const startX = WIDTH - 16 - MAX_HEALTH * heartSpacing;
  const pixelSize = 3; // 9 pixels wide * 3 = 27px total width
  const startY = 14;

  ctx.fillStyle = '#1b3a1f';
  ctx.font = 'bold 16px Arial';
  ctx.textAlign = 'right';
  ctx.fillText('Health', startX - 10, 32);
  ctx.textAlign = 'left';

  for (let i = 0; i < MAX_HEALTH; i++) {
    const x = startX + i * heartSpacing;
    const isFull = i < playerHealth;

    for (let row = 0; row < HEART_SPRITE.length; row++) {
      for (let col = 0; col < HEART_SPRITE[row].length; col++) {
        const char = HEART_SPRITE[row][col];
        if (char === '.') continue; // skip transparent pixels

        // Show full colors if player has this health, otherwise grey it out
        if (isFull) {
          ctx.fillStyle = HEART_COLORS[char];
        } else {
          ctx.fillStyle = char === 'k' ? '#111111' : '#535658';
        }

        ctx.fillRect(x + col * pixelSize, startY + row * pixelSize, pixelSize, pixelSize);
      }
    }
  }
}

// ===== EFFECTS =====
const particles = [];
let shake = 0;   // how far the screen is shaking, in pixels
 
// Throw a small cloud of coloured squares out from a point.
function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
	const angle = Math.random() * Math.PI * 2;
	const speed = 60 + Math.random() * 180;
    particles.push({
  	x: x,
  	y: y,
  	vx: Math.cos(angle) * speed,
  	vy: Math.sin(angle) * speed,
  	life: 0.6,
  	maxLife: 0.6,
  	size: 3 + Math.random() * 3,
  	color: color
	});
  }
}
 
function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
	const p = particles[i];
	p.vy += 400 * dt;   // gravity pulls particles down
	p.x += p.vx * dt;
	p.y += p.vy * dt;
	p.life -= dt;
	if (p.life <= 0) {
      particles.splice(i, 1);
	}
  }
  shake = Math.max(0, shake - 30 * dt);
}
 
function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);   // fade out
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}
 
function applyShake() {
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
}

// ===== SOUND =====
let audioCtx = null;
let muted = false;
 
// Make a short beep with the browser's built-in Web Audio system.
function playSweep(startFreq, endFreq, duration, type, volume) {
  if (muted) {
    return;
  }
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  const oscillator = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  oscillator.type = type || 'triangle';
  oscillator.frequency.setValueAtTime(startFreq, audioCtx.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(endFreq, audioCtx.currentTime + duration);
  gain.gain.setValueAtTime(volume || 0.4, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(audioCtx.destination);
  oscillator.start();
  oscillator.stop(audioCtx.currentTime + duration);
} 
 
const sounds = {
  catchDiamond: () => playSweep(660, 880, 0.12, 'sine'),
  fire: () => playSweep(900, 200, 0.2, 'triangle', 0.35),
  hitMob:   () => playSweep(440, 220, 0.15, 'square'),
  damage:	() => playSweep(100, 150, 0.30, 'square'),
  levelUp:   () => playSweep(880, 960, 0.25, 'triangle'),
  playHeart:  () => playSweep(440, 520, 0.25, 'sine'),
  gameOver:  () => {
    playSweep(220, 300, 0.25, 'triangle');
    setTimeout(() => playSweep(165, 0.45, 'triangle'), 250);
  }
};

// ===== LEVELS =====
const LEVEL_LENGTH = 20;   // seconds per level
 
function updateLevel(dt) {
  levelTimer += dt;
  if (levelTimer >= LEVEL_LENGTH) {
    levelTimer -= LEVEL_LENGTH;
    level += 1;
    bannerTimer = 2;
    sounds.levelUp();
  }
  bannerTimer = Math.max(0, bannerTimer - dt);
}

function drawLevelBanner() {
  if (bannerTimer > 0 && gameState === 'playing') {
    drawCenteredText('Level ' + level, 260, 60, 'rgba(27, 58, 31, 0.85)');
  }
}

// ===== GAME FLOW =====
function resetGame() {
  score = 0;
  newHighScore = false;
  diamondsCaught = 0;
  playerHealth = MAX_HEALTH;
  level = 1;
  levelTimer = 0;
  bannerTimer = 2;
  diamondsCaught = 0;
  mobs.length = 0;
  arrows.length = 0;
  particles.length = 0;
  diamondTimer = 0;
  mobTimer = 0;
  arrowCooldown = 0;
  shake = 0;
  player.x = WIDTH / 2 - player.width / 2;
  player.vx = 0;
  gameState = 'playing';
}
 
function endGame() {
  gameState = 'gameover';
  sounds.gameOver();
  if (score > highScore) {
	highScore = score;
    newHighScore = true;
    saveHighScore(highScore);
  }
}
 
function handleKeyPress(code) {
  if (code === 'KeyM') {
	muted = !muted;
  }
  if (gameState === 'title' && code === 'Enter') {
    resetGame();
  } else if (gameState === 'title' && code === 'KeyH') {
  gameState = 'help';
  } else if (gameState === 'help' && code === 'KeyH') {
  gameState = 'title';
  } else if (gameState === 'playing' && (code === 'KeyP' || code === 'Escape')) {
	gameState = 'paused';
  } else if (gameState === 'paused' && (code === 'KeyP' || code === 'Escape')) {
	gameState = 'playing';
  } else if (gameState === 'gameover' && (code === 'KeyR' || code === 'Enter')) {
    resetGame();
  }
}








// ===== UPDATE =====
function update(dt) {
  updateBackground(dt);
 
  // everything freezes while paused
  if (gameState === 'paused') {
	return;
  }
 
  // effects keep moving on the game over screen
  updateEffects(dt);
 
  if (gameState !== 'playing') {
	return;
  }
 
  movePlayer(dt);
  updateDiamonds(dt);
  updateMobs(dt);
  updateArrows(dt);
  updateLevel(dt);
}





// ===== DRAW =====
function draw() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
 
  // everything inside save() and restore() is affected by the screen shake
  ctx.save();
  applyShake();
  drawBackground();
  drawDiamonds();
  drawMobs();
  drawArrows();
  drawPlayer();
  drawParticles();
  ctx.restore();
 
  drawHUD();
  drawLevelBanner();
  drawScreens();
}







// ===== HUD =====
function drawHUD() {
  ctx.fillStyle = '#1b3a1f';
  ctx.font = 'bold 22px Arial';
  ctx.textAlign = 'left';
  ctx.fillText('Score: ' + score, 16, 34);
 
  ctx.font = 'bold 16px Arial';
  const progress = diamondsCaught % DIAMONDS_PER_HEALTH;
  ctx.fillText('Diamonds: ' + progress + ' / ' + DIAMONDS_PER_HEALTH, 16, 58);
  ctx.fillText('Best: ' + highScore, 16, 80);
 
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px Arial';
  ctx.fillText('Level ' + level, WIDTH / 2, 34);
  ctx.textAlign = 'left';
 
  drawHealthBar();
}





// ===== SCREENS =====
function drawCenteredText(text, y, size, color) {
  ctx.fillStyle = color;
  ctx.font = 'bold ' + size + 'px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(text, WIDTH / 2, y);
  ctx.textAlign = 'left';
}
 
function drawOverlay() {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}
 
function drawScreens() {
  if (gameState === 'title') {
    drawOverlay();
    drawCenteredText('Mob Rush', 150, 56, '#c8e6c9');
    drawCenteredText('Move: Arrow keys or A / D', 260, 22, '#ffffff');
    drawCenteredText('Set a arrow: Space', 293, 22, '#ffffff');
    drawCenteredText('Catch diamonds: every 5 diamonds restore 1 health', 326, 22, '#ffffff');
    drawCenteredText('Pause: P    Mute: M', 359, 22, '#ffffff');
    drawCenteredText('Press ENTER to start', 450, 30, '#ffd54f');
} else if (gameState === 'help') {
    drawOverlay();
    drawCenteredText('Help', 200, 60, '#ffffff');
    drawCenteredText('Fire arrows at the mobs to defeat them and protect the overworld', 290, 24, '#ffffff');
    drawCenteredText('Collect diamonds to regenerate your health', 330, 24, '#ffffff');
    drawCenteredText('Press H to return to title', 400, 30, '#ffd54f');
  } else if (gameState === 'paused') {
    drawOverlay();
    drawCenteredText('Paused', 280, 60, '#ffffff');
    drawCenteredText('Press P to continue', 330, 24, '#ffffff');
  } else if (gameState === 'gameover') {
    drawOverlay();
    drawCenteredText('Game Over', 230, 60, '#ffffff');
    drawCenteredText('Final score: ' + score, 290, 28, '#ffd54f');
	if (newHighScore) {
      drawCenteredText('New high score!', 330, 26, '#a5d6a7');
	} else {
      drawCenteredText('Best: ' + highScore, 330, 22, '#ffffff');
	}
    drawCenteredText('Press R to play again', 390, 24, '#ffffff');
  }
}




